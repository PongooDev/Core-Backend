import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { localHostnames, loopbackAddresses } from "../../admin/local.js";
import { sendError } from "../../errors.js";
import { log } from "../../log.js";
import { isForwarded, requestAddress } from "../../network.js";
import { exportProfile, importProfile, inGame, isPlayerAccount, listBackups, profileSummary, restoreBackup } from "../../profiletransfer/account.js";
import { maxDocumentBytes, profileFormatVersion, ProfileTransferError, refuse } from "../../profiletransfer/format.js";

// 🟡 Core's own: a player's profile moved between two backends by Core-Launcher's Move profile page. The launcher signs in
// as the player (the password grant), and every route acts for that token's own account alone.
//
// On a friend's backend, after its host's yes (admin/profiletransfer.js, profiletransfer/requests.js):
// - GET    <base>                        {formatVersion, maxBytes, account, inGame, summary}: whether this backend can do it
// - POST   <base>/requests               {kind: "retrieve" | "import"} -> {id, key, code, state, expiresAt}
// - GET    <base>/requests/:id           {state, expiresAt}; this and the next three with the key in X-Core-Transfer-Key
// - DELETE <base>/requests/:id           withdraws it
// - GET    <base>/requests/:id/profile   the profile, once, after a yes to "retrieve"
// - POST   <base>/requests/:id/profile   the profile (the body as is), once, after a yes to "import"
// On the player's own backend, from its own PC only:
// - GET    <base>/own                    {account, inGame, summary, backups}
// - GET    <base>/own/profile            the profile
// - POST   <base>/own/profile            a profile in place of the account's, after a backup
// - POST   <base>/own/backups/:backupId/restore
const base = "/core/api/profile-transfer/v1";
const keyHeader = "x-core-transfer-key";

// The uploads, read here and not by the app's JSON parser (app.js).
export const isProfileUpload = (url) => /^\/core\/api\/profile-transfer\/v1\/(own|requests\/[^/]+)\/profile$/.test(url);

const describe = (request) => ({ id: request.id, kind: request.kind, state: request.busy ? "allowed" : request.state, expiresAt: new Date(request.expiresAt).toISOString() });

export function profileTransferRoutes(context) {
  const { tokens, accounts, transferRequests } = context;
  const router = express.Router();
  // Without tokens.seen: these are the launcher's requests, and don't mean the player's game is running (accounts/auth.js).
  router.use(base, requireAuth({ find: (token) => tokens.find(token) }), (req, res, next) => {
    // Only a sign-in with the account's name and password: not a game's, a server's or a client's token.
    const account = req.session.grantType === "password" && req.session.accountId ? accounts.get(req.session.accountId) : null;
    if (!isPlayerAccount(account)) return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Sign in as a player to move your profile");
    req.player = account;
    res.set("Cache-Control", "no-store");
    next();
  });

  const answer = (handler) => async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (!(error instanceof ProfileTransferError)) return next(error);
      if (!res.headersSent) sendError(res, error.status, error.errorCode, error.message);
    }
  };
  const requestOf = (req) => transferRequests.get(req.params.id, req.headers[keyHeader], req.player.id);
  const upload = express.raw({ type: () => true, limit: maxDocumentBytes, inflate: false });

  router.get(base, (req, res) => res.json({ formatVersion: profileFormatVersion, maxBytes: maxDocumentBytes,
    account: req.player.displayName, inGame: inGame(context, req.player.id), summary: profileSummary(context, req.player.id) }));

  router.post(`${base}/requests`, answer((req, res) => {
    const { id, key, code, request } = transferRequests.create({ account: req.player, kind: req.body?.kind, address: requestAddress(req) });
    log("Profile move", `${req.player.displayName} asks to ${request.kind === "retrieve" ? "take their profile to their own backend" : "bring their profile here from their own backend"}. Allow or refuse it in the admin panel, under Play with friends`);
    res.status(201).json({ ...describe(request), id, key, code });
  }));
  router.get(`${base}/requests/:id`, answer((req, res) => res.json(describe(requestOf(req)))));
  router.delete(`${base}/requests/:id`, answer((req, res) => {
    transferRequests.cancel(requestOf(req));
    res.status(204).end();
  }));

  // Used up once the whole profile has left; a connection that breaks before gives the request back.
  router.get(`${base}/requests/:id/profile`, answer((req, res) => {
    const finish = transferRequests.begin(requestOf(req), "retrieve");
    try {
      const { contents } = exportProfile(context, req.player);
      res.on("close", () => finish(res.writableFinished));
      res.type("application/json").send(contents);
    } catch (error) {
      finish(false);
      throw error;
    }
  }));

  // The request is checked before the body is read, so nothing is taken in without the host's yes.
  router.post(`${base}/requests/:id/profile`, answer(async (req, res) => {
    let finish;
    try {
      finish = transferRequests.begin(requestOf(req), "import");
    } catch (error) {
      res.set("Connection", "close");
      throw error;
    }
    let used = false;
    try {
      await body(upload, req, res);
      used = true;
      const { summary, dropped } = await importProfile(context, req.player, req.body);
      res.json({ summary, dropped });
    } catch (error) {
      if (error instanceof ProfileTransferError && error.errorCode.endsWith(".in_game")) used = false;
      throw error;
    } finally {
      finish(used);
    }
  }));

  // The player's own backend: this PC is its host, so the sign-in is enough here and nowhere else.
  router.use(`${base}/own`, (req, res, next) => {
    if (loopbackAddresses.has(req.socket.remoteAddress) && !isForwarded(req) && localHostnames.has(req.hostname?.toLowerCase())) return next();
    res.set("Connection", "close");
    sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Only the PC this backend runs on can do that");
  });
  const own = (account) => ({ account: account.displayName, inGame: inGame(context, account.id), summary: profileSummary(context, account.id), backups: listBackups(context, account.id) });
  router.get(`${base}/own`, answer((req, res) => res.json(own(req.player))));
  router.get(`${base}/own/profile`, answer((req, res) => {
    res.type("application/json").send(exportProfile(context, req.player).contents);
  }));
  router.post(`${base}/own/profile`, answer(async (req, res) => {
    await body(upload, req, res);
    const { summary, dropped } = await importProfile(context, req.player, req.body);
    res.json({ summary, dropped });
  }));
  router.post(`${base}/own/backups/:backupId/restore`, answer((req, res) => {
    restoreBackup(context, req.player, req.params.backupId);
    res.json(own(req.player));
  }));

  return router;
}

// express.raw as a promise: its refusals in this feature's words.
function body(parser, req, res) {
  return new Promise((resolve, reject) => parser(req, res, (error) => {
    if (!error) return resolve();
    if (error.type === "entity.too.large") return reject(refuse(413, "too_large", `A profile can't be more than ${maxDocumentBytes / 1048576} MB`));
    reject(error.status >= 400 && error.status < 500 ? refuse(400, "invalid", "The profile didn't arrive whole") : error);
  }));
}
