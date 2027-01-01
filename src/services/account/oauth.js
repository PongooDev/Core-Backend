import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { dedicatedServerClient } from "../../accounts/clients.js";
import { isContactEmailLogin } from "../../accounts/email.js";
import { isOldLauncher, oldLauncherText } from "../../accounts/launchers.js";
import { isServerAccountName, validatePassword, verifyPassword } from "../../accounts/password.js";
import { platformOf } from "../../accounts/platforms.js";
import { allowsBuild, buildName, buildNotAllowed } from "../../builds/allowed.js";
import { ownBuild } from "../../builds/detect.js";
import { sendError } from "../../errors.js";
import { log } from "../../log.js";
import { allowsHosting, defaultHostingIps, hostingHint, requestAddress } from "../../network.js";
import { createFailureTracker } from "../portal/ratelimit.js";
import { banMessage, hardwareHeader, playerBan } from "../../accounts/bans.js";

function basicClient(req) {
  const [scheme, value] = (req.get("authorization") ?? "").split(" ");
  if (scheme?.toLowerCase() !== "basic" || !value) return null;
  const [clientId, ...secret] = Buffer.from(value, "base64").toString("utf8").split(":");
  return clientId ? { clientId, secret: secret.join(":") } : null;
}

// The admin panel's bans (accounts/bans.js, Core-Backend #390): the account's own, its address's or its machine's. A
// banned player can't log in or refresh (their tokens were revoked when the ban was made). Every kind answers Epic's
// account_not_active (🟡 Epic's code for a banned account; it had no IP or hardware bans to copy), with the end of a
// timed ban in the message, which Core's launcher shows.
function refuseBan(res, refusal) {
  sendError(res, 403, "errors.com.epicgames.account.account_not_active", banMessage(refusal));
}

// 🟡 Core's own: the admin panel's Require hardware ID is on and neither this request (Core's launcher's
// X-Core-Hardware-Id) nor an earlier launcher login gave the account a machine id.
function hardwareIdRequired(res, req, who) {
  log("Core", `Refused ${who}'s login from ${requestAddress(req)}: no hardware ID (admin panel, Require hardware ID)`);
  sendError(res, 403, "errors.com.epicgames.account.hardware_id_required",
    "This server requires Core's launcher: log in through an up-to-date Core launcher.");
}

// 🟡 Core's own: a launcher from before 2.0 (accounts/launchers.js). A 403, whose errorMessage those launchers show as it is for every
// account; for one without a password they leave any other status to the game's own login.
function oldLauncher(res, req, who) {
  log("Core", `Refused ${who}'s login from ${requestAddress(req)}: an old Core launcher (admin panel, Require Core Launcher 2.0)`);
  sendError(res, 403, "errors.com.epicgames.account.launcher_outdated", oldLauncherText);
}

// A refused sign-in's reason in the log (Core-Backend #491: the request log has only the 400, and a mobile client's
// refusals couldn't be told apart). The grant, client id and the shape of the login are logged, never the password.
function logRefusal(req, clientId, why) {
  const body = req.body ?? {};
  const login = String(body.username ?? "");
  log("Core", `Refused a sign-in from ${requestAddress(req)}: ${why} (grant_type ${body.grant_type ?? "none"}, client ${clientId}, ${
    body.grant_type === "password" ? `username ${login.includes("@") ? "with an @" : "without an @"}` : "no username"})`);
}

function invalidGrant(res, message) {
  sendError(res, 400, "errors.com.epicgames.account.oauth.invalid_grant", message);
}

// Epic's account service answer for a refresh token it doesn't know (expired, used or never issued). The client's own strings
// hold this errorCode (8.51 exe: errors.com.epicgames.account.auth_token.invalid_refresh_token); a mobile client that sees it
// drops its saved credentials and shows its login (Core-Backend #491) instead of "can't connect to Epic Games services".
function invalidRefreshToken(res, token) {
  const message = `Sorry the refresh token '${token}' is invalid`;
  sendError(res, 400, "errors.com.epicgames.account.auth_token.invalid_refresh_token", message, [token], {
    numericErrorCode: 18036,
    originatingService: "com.epicgames.account.public",
    intent: "prod",
    error_description: message,
    error: "invalid_grant",
  });
}

// A server account (CoreServer{n}, Server{n}, CoreServer-<PC>-{n}) or the DedicatedServer client logs in without a password, and the
// DedicatedServer client's token acts for any player: only for this PC and the Trusted Hosting IPs (Core-Backend #125,
// network.js allowsHosting), by the request's address (requestAddress). The client's id and secret are no proof: they are in
// Core's source and every gameserver's command line.
const hostingAllowed = (req, settings) => allowsHosting(requestAddress(req), settings?.get?.().allowedHostingIps ?? defaultHostingIps);

function notHostingIp(res, req, what) {
  log("Core", `Refused ${what} from ${requestAddress(req)}: ${hostingHint(requestAddress(req))}`);
  sendError(res, 403, "errors.com.epicgames.account.oauth.unauthorized_client",
    `This IP address is not authorized to ${what}. Add it to the admin panel's Trusted Hosting IPs to host from it.`);
}

// The admin panel's allowed builds (Core-Backend #164, builds/allowed.js): a player's login from another build is refused
// (and its refresh), for any build whose patch check (services/fortnite/version.js) let it get this far. The game shows
// "Unable to login to Fortnite servers. Please try again later." Its client token is still given, as the patch check
// needs one to be told HARD_UPDATE, and gameservers (their accounts, the DedicatedServer client) log in from any build.
function refusesBuild(req, res, settings, login) {
  const allowedBuilds = settings?.get?.().allowedBuilds ?? null;
  const changelist = ownBuild(req);
  if (allowsBuild(allowedBuilds, changelist)) return false;
  log("Core", `Refused ${login}'s login on Fortnite ${buildName(changelist)}: not an allowed build (admin panel, Settings)`);
  buildNotAllowed(res, allowedBuilds, changelist);
  return true;
}

// The admin panel's login queue is full (services/fortnite/loginqueue.js, Core-Backend #620) and this game didn't wait in it. 🟡 The code is
// Core's: the game shows its "Unable to login to Fortnite servers. Please try again later." A refresh isn't asked: that game is in already.
function queueFull(res) {
  sendError(res, 403, "errors.com.epicgames.common.server_full", "This server is full. Please try again in a few minutes.");
}

export function oauthRoutes({ accounts, bans, tokens, settings, resetTokens, exchangeCodes, consoles, loginQueue = null }) {
  const router = express.Router();

  // The request's machine: the salted hash of the hardware id Core's launcher sends (accounts/bans.js), or null.
  const requestHardware = (req) => bans?.hardwareHash(req.get(hardwareHeader)) ?? null;
  // The ban a player's request is refused by (null for none), by the account, the request's address and its machine (the
  // request's own, else the one the account last logged in with). account may be null: a login's address and machine
  // are checked before its password.
  const banOf = (req, account) => playerBan({ accounts, bans, account, address: requestAddress(req), hardwareHash: requestHardware(req) });
  const requiresHardware = (req, account) => settings?.get?.().requireHardwareId === true && !requestHardware(req) && !account?.hardware?.hash;
  // A player's request that got through: the address and machine it came from, kept on the account.
  const recordAccess = (req, account) => {
    accounts.recordAccess?.(account, { address: requestAddress(req), hardwareHash: requestHardware(req) });
    accounts.recordPlatform?.(account, platformOf(req, consoles));
  };
  const failureTracker = createFailureTracker({ windowMs: 5 * 60 * 1000, maxFailures: 10 });

  router.post("/account/api/oauth/token", async (req, res) => {
    const client = basicClient(req);
    // Any game client id is accepted; the dedicated server client, whose tokens can act for any player, needs its secret.
    if (!client || (client.clientId === dedicatedServerClient.id && client.secret !== dedicatedServerClient.secret)) {
      return sendError(res, 401, "errors.com.epicgames.account.oauth.invalid_client", "Missing or invalid client credentials");
    }
    const { clientId } = client;

    const body = req.body ?? {};
    switch (body.grant_type) {
      case "client_credentials":
        if (clientId === dedicatedServerClient.id && !hostingAllowed(req, settings)) return notHostingIp(res, req, "take a dedicated server token");
        return res.json(tokens.issueClient(clientId));

      case "password": {
        const login = String(body.username ?? "").trim();
        const displayName = login.split("@")[0].trim();
        if (!displayName) {
          logRefusal(req, clientId, "no username");
          return invalidGrant(res, "A username is required");
        }

        const config = settings?.get?.() ?? {};
        const requirePassword = config.requirePassword ?? true;
        const allowAutoRegistration = config.allowAutoRegistration ?? false;

        // A linked contact email (#120) signs in to its account. Any other name@domain is the name before the @, as before:
        // <name>@core.com is the address the game knows the account by.
        const emailLogin = isContactEmailLogin(login);
        const byEmail = emailLogin ? accounts.findByEmail(login) : null;
        let account = byEmail ?? accounts.findByName(displayName);
        const isServer = !byEmail && isServerAccountName(displayName);

        if (isServer) {
          // Dedicated servers: verify request comes from loopback, dedicatedServerClient, or whitelisted hosting IP
          if (!hostingAllowed(req, settings)) return notHostingIp(res, req, "log in as a dedicated server account");
          if (!account) {
            account = accounts.getOrCreate(displayName);
          }
          // Server accounts bypass password authentication. Only an account ban stops them: IP and hardware bans are
          // players' (a gameserver's address is a Trusted Hosting IP, and it sends no hardware id).
          const serverBan = playerBan({ accounts, account });
          if (serverBan) return refuseBan(res, serverBan);
          accounts.recordLogin(account);
          return res.json(tokens.issueUser(clientId, account, "password"));
        }

        if (refusesBuild(req, res, settings, displayName)) return;

        // A banned address or machine (#390) is refused before any password is checked or account made.
        const earlyBan = banOf(req, null);
        if (earlyBan) {
          log("Core", `Refused ${displayName}'s login from ${requestAddress(req)}: ${bans.describe(earlyBan.ban)}`);
          return refuseBan(res, earlyBan);
        }

        // Before the password is checked, so it never counts as a failed one.
        if (config.requireNewLauncher !== false && isOldLauncher(req, clientId)) return oldLauncher(res, req, displayName);

        // Regular player account: check IP failure tracker
        if (failureTracker.isBlocked(req)) {
          return sendError(res, 429, "errors.com.epicgames.common.throttled",
            "Too many failed password attempts. Please wait a few minutes before trying again.");
        }

        // An email sign-in always needs the account's own password, whatever requirePassword says: an account without one
        // (which a username and the launcher's "Core" reach when passwords aren't required) isn't reachable by its email.
        // Either failure answers the same, so a guess learns nothing about the account.
        if (byEmail && !(account.password && await verifyPassword(String(body.password ?? ""), account.password))) {
          failureTracker.recordFailure(req);
          logRefusal(req, clientId, "an email sign-in's password is wrong or the account has none");
          return sendError(res, 400, "errors.com.epicgames.account.invalid_account_credentials",
            "Your e-mail and/or password are incorrect. Please check them and try again.");
        }

        if (requiresHardware(req, account)) return hardwareIdRequired(res, req, displayName);

        // An address no account has linked never makes an account: it is more likely a mistyped email than a new player.
        if (!account && !emailLogin) {
          const plainPassword = String(body.password ?? "").trim();
          if (requirePassword) {
            const isValidPw = !validatePassword(plainPassword);
            if (allowAutoRegistration && plainPassword && isValidPw) {
              try {
                account = await accounts.createWithPassword(displayName, plainPassword);
              } catch {
                account = null;
              }
            }
          } else if (allowAutoRegistration) {
            account = accounts.getOrCreate(displayName);
          }
        }
        if (!account) {
          logRefusal(req, clientId, "no such account (auto-registration off or refused)");
          return sendError(res, 400, "errors.com.epicgames.account.invalid_account_credentials",
            "Your e-mail and/or password are incorrect, or the account does not exist. Please register on the web portal first.");
        }

        if (account.needsPasswordReset) {
          logRefusal(req, clientId, "the account needs a password reset");
          return sendError(res, 400, "errors.com.epicgames.account.invalid_account_credentials",
            "This account requires a password reset. Please request a Password Reset Link from your host.");
        }

        // Accounts that have a password must always be verified regardless of requirePassword setting (an email sign-in's was, above)
        if (account.password && !byEmail) {
          const plainPassword = String(body.password ?? "").trim();
          const matched = await verifyPassword(plainPassword, account.password);
          if (!matched) {
            failureTracker.recordFailure(req);
            logRefusal(req, clientId, "wrong password");
            return sendError(res, 400, "errors.com.epicgames.account.invalid_account_credentials",
              "Your e-mail and/or password are incorrect. Please check them and try again.");
          }
        } else if (!account.password && requirePassword) {
          // Passwordless accounts are only disallowed when requirePassword is on
          logRefusal(req, clientId, "the account has no password and passwords are required");
          return sendError(res, 400, "errors.com.epicgames.account.invalid_account_credentials",
            "This account does not have a password configured and is admin-managed. Please request a Password Reset Link from your host.");
        }

        failureTracker.clear(req);
        const loginBan = banOf(req, account);
        if (loginBan) return refuseBan(res, loginBan);
        if (loginQueue && !loginQueue.admits(account, requestAddress(req), clientId)) return queueFull(res);
        recordAccess(req, account);
        accounts.recordLogin(account, ownBuild(req));
        return res.json(tokens.issueUser(clientId, account, "password"));
      }

      case "refresh_token": {
        const refreshToken = String(body.refresh_token ?? "");
        const entry = tokens.useRefreshToken(refreshToken);
        const account = entry && accounts.get(entry.accountId);
        if (!account) {
          logRefusal(req, clientId, "the refresh token is unknown or expired");
          return invalidRefreshToken(res, refreshToken);
        }
        if (!isServerAccountName(account.displayName) && refusesBuild(req, res, settings, account.displayName)) return;
        if (isServerAccountName(account.displayName)) {
          const serverBan = playerBan({ accounts, account });
          if (serverBan) return refuseBan(res, serverBan);
        } else {
          const tokenBan = banOf(req, account);
          if (tokenBan) return refuseBan(res, tokenBan);
          if (requiresHardware(req, account)) return hardwareIdRequired(res, req, account.displayName);
          recordAccess(req, account);
          accounts.recordBuild(account, ownBuild(req));
        }
        return res.json(tokens.issueUser(clientId, account, "refresh_token"));
      }

      // An exchange code (GET /account/api/oauth/exchange, below): once, within its five minutes, for its account.
      case "exchange_code": {
        const entry = exchangeCodes?.redeem(String(body.exchange_code ?? ""));
        const account = entry && accounts.get(entry.accountId);
        if (!account) {
          logRefusal(req, clientId, "the exchange code is unknown or expired");
          return sendError(res, 400, "errors.com.epicgames.account.oauth.exchange_code_not_found",
            "Sorry the exchange code you supplied was not found. It is possible that it was no longer valid");
        }
        if (!isServerAccountName(account.displayName) && refusesBuild(req, res, settings, account.displayName)) return;
        if (isServerAccountName(account.displayName)) {
          const serverBan = playerBan({ accounts, account });
          if (serverBan) return refuseBan(res, serverBan);
        } else {
          const tokenBan = banOf(req, account);
          if (tokenBan) return refuseBan(res, tokenBan);
          if (requiresHardware(req, account)) return hardwareIdRequired(res, req, account.displayName);
          if (loginQueue && !loginQueue.admits(account, requestAddress(req), clientId)) return queueFull(res);
          recordAccess(req, account);
          accounts.recordBuild(account, ownBuild(req));
        }
        return res.json(tokens.issueUser(clientId, account, "exchange_code"));
      }

      default:
        logRefusal(req, clientId, "unsupported grant type");
        return sendError(res, 400, "errors.com.epicgames.account.oauth.unsupported_grant_type",
          `Unsupported grant type: ${body.grant_type}`);
    }
  });

  // The client checks its token here every minute; a 401 makes it refresh, and a refused refresh logs it out.
  // A player banned while logged in (#390: an IP or hardware ban made since, or an ended-and-renewed one) fails it: their
  // tokens go, and the refresh the client then tries is refused with the ban. An account ban made in the panel has
  // revoked the tokens already.
  router.get("/account/api/oauth/verify", requireAuth(tokens), (req, res) => {
    const account = req.session.accountId && accounts.get(req.session.accountId);
    if (account && !isServerAccountName(account.displayName) && banOf(req, account)) {
      tokens.revokeAccount(account.id);
      return sendError(res, 401, "errors.com.epicgames.common.oauth.invalid_token", "Invalid or expired access token");
    }
    res.json(tokens.verify(req.session));
  });

  // An exchange code for the token's account (FOnlineIdentityMcp's GenerateExchangeCode, 3.5.1 0x3AB800, which reads
  // code, expiresInSeconds, creatingClientId and consumingClientId, 0x4086B0). The purchase flow asks for one when it
  // can't set its cookie, and opens <Protocol>://<RedirectUrl>/exchange?exchangeCode=<code>&redirectUrl=<its page>
  // (services/fortnite/purchase.js). A client token names no account, so it gets none.
  router.get("/account/api/oauth/exchange", requireAuth(tokens), (req, res) => {
    const account = req.session.accountId && accounts.get(req.session.accountId);
    if (!account) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "An exchange code needs an account's token");
    }
    const exchangeBan = isServerAccountName(account.displayName) ? playerBan({ accounts, account }) : banOf(req, account);
    if (exchangeBan) return refuseBan(res, exchangeBan);
    res.set("Cache-Control", "no-store").json(exchangeCodes.issue(req.session));
  });

  // Every login sends killType=OTHERS_ACCOUNT_CLIENT_SERVICE, which logs a player's older logins out. A gameserver's
  // account is never a player's: several servers can log in to one (a launcher server login without {n}, two hosters
  // on one backend), and a server whose token is killed fails its next minute check and shuts down, kicking its
  // players with "host closed connection" (CoreV2 #280: 3.1 stops its session the moment the check fails). So a server
  // account's login leaves its other servers logged in.
  router.delete("/account/api/oauth/sessions/kill", requireAuth(tokens), (req, res) => {
    const account = req.session.accountId && accounts.get(req.session.accountId);
    if (!account || !isServerAccountName(account.displayName)) tokens.kill(req.session, String(req.query.killType ?? ""));
    res.status(204).end();
  });

  // One auth session: FOnlineIdentityMcp's KillAuthSessions (9.20 0x5CDE90, bKillAuthSessionsOnShutdown) sends
  // DELETE /account/api/oauth/sessions/kill/<its access token> with that token as its bearer when the game shuts down;
  // its completion (0x59F750) only logs the code.
  router.delete("/account/api/oauth/sessions/kill/:token", requireAuth(tokens), (req, res) => {
    if (!tokens.killToken(req.session, req.params.token)) {
      return sendError(res, 404, "errors.com.epicgames.account.auth_token.unknown_oauth_session",
        `Sorry we could not find the auth session '${req.params.token}'`, [req.params.token]);
    }
    res.status(204).end();
  });

  return router;
}
