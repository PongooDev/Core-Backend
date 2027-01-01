import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DamagedJsonError, readJson, writeJson } from "../json-file.js";
import { log } from "../log.js";
import { dedicatedServerClient } from "./clients.js";

const accessLifetime = 8 * 60 * 60;
const refreshLifetime = 24 * 60 * 60;
// The game's own tokens without an account kept at once, the oldest out first: a game needs one until it has logged in.
const maxClientTokens = 5000;
// An account's logins kept at once, the oldest out first: many more than a player's games, or a host's gameservers on one
// account. One in use stays whatever their number: a running game checks its token every minute, and a gameserver's
// session has a heartbeat every 30 s.
const maxAccountTokens = 100;
const inUseMs = 15 * 60_000;

function newToken() {
  return crypto.randomBytes(16).toString("hex");
}

// Tokens are saved so a running game stays logged in across a backend restart: the client checks its token every
// minute and logs out if the check fails and its refresh token is refused.
export function createTokenStore(dataDir, { maxClients = maxClientTokens, maxPerAccount = maxAccountTokens } = {}) {
  const file = dataDir && path.join(dataDir, "tokens.json");
  const access = new Map();
  const refresh = new Map();
  // account id -> when its game last showed itself (seen), for the party service's absences. In memory only.
  const lastSeen = new Map();
  // access token -> when a request last came with it. In memory only: after a restart every saved one counts as in use.
  const lastUsed = new Map();

  if (file && fs.existsSync(file)) {
    // Only keeps games logged in across a restart, so a damaged file (Core-Launcher #34) costs a login, not the start.
    let saved = {};
    try {
      saved = readJson(file);
    } catch (error) {
      if (!(error instanceof DamagedJsonError)) throw error;
      log("Core", `Ignoring ${file}: ${error.reason}; games logged in before this start log in again`);
    }
    const now = Date.now();
    for (const session of saved.access ?? []) {
      if (session.expiresAt <= now) continue;
      access.set(session.token, session);
      lastUsed.set(session.token, now);
    }
    for (const entry of saved.refresh ?? []) if (entry.expiresAt > now) refresh.set(entry.token, entry);
  }

  function save() {
    if (file) writeJson(file, { access: [...access.values()], refresh: [...refresh.values()] });
  }

  // Tokens past their time, and the game's own without an account over their number; never a gameserver's.
  function dropOld(now) {
    for (const [token, session] of access) if (session.expiresAt <= now) access.delete(token);
    for (const [token, entry] of refresh) if (entry.expiresAt <= now) refresh.delete(token);
    const clients = [...access.values()].filter((session) => !session.accountId && session.clientId !== dedicatedServerClient.id);
    for (const { token } of clients.slice(0, Math.max(0, clients.length - maxClients))) access.delete(token);
    for (const token of lastUsed.keys()) if (!access.has(token)) lastUsed.delete(token);
  }

  // An account's logins over their number, before a new one: never one in use, nor the DedicatedServer client's.
  function dropOldLogins(accountId, now) {
    const inUse = (token) => now - (lastUsed.get(token) ?? -Infinity) < inUseMs;
    for (const [entries, used] of [[access, ({ token }) => inUse(token)], [refresh, (entry) => inUse(entry.access)]]) {
      const own = [...entries.values()].filter((entry) => entry.accountId === accountId && entry.clientId !== dedicatedServerClient.id);
      let over = own.length - (maxPerAccount - 1);
      for (const entry of own) {
        if (over <= 0) break;
        if (used(entry)) continue;
        entries.delete(entry.token);
        over--;
      }
    }
  }

  function issue(clientId, account, grantType, { lifetime = accessLifetime, withRefresh = true } = {}) {
    const now = Date.now();
    const session = {
      token: newToken(),
      clientId,
      accountId: account?.id,
      grantType,
      expiresAt: now + lifetime * 1000
    };
    if (account) dropOldLogins(account.id, now);
    access.set(session.token, session);
    dropOld(now);

    const response = {
      access_token: session.token,
      expires_in: lifetime,
      expires_at: new Date(session.expiresAt).toISOString(),
      token_type: "bearer",
      client_id: clientId
    };

    if (account && withRefresh) {
      const refreshToken = { token: newToken(), clientId, accountId: account.id, access: session.token, expiresAt: now + refreshLifetime * 1000 };
      refresh.set(refreshToken.token, refreshToken);
      Object.assign(response, {
        refresh_token: refreshToken.token,
        refresh_expires: refreshLifetime,
        refresh_expires_at: new Date(refreshToken.expiresAt).toISOString(),
        account_id: account.id
      });
    }

    save();
    return response;
  }

  return {
    issueClient(clientId) {
      return issue(clientId, null, "client_credentials");
    },

    issueUser(clientId, account, grantType) {
      return issue(clientId, account, grantType);
    },

    // An access token alone, without a refresh token, for lifetime seconds: the purchase flow's page cookie
    // (services/fortnite/purchase.js /exchange).
    issueAccess(clientId, account, grantType, lifetime) {
      return issue(clientId, account, grantType, { lifetime, withRefresh: false });
    },

    useRefreshToken(token) {
      const entry = refresh.get(token);
      if (refresh.delete(token)) save();
      return entry && entry.expiresAt > Date.now() ? entry : null;
    },

    kill(current, killType) {
      for (const [token, session] of access) {
        const isCurrent = token === current.token;
        // A token with no account (client_credentials) has no others: the rest are other games' and gameservers'.
        if (current.accountId ? session.accountId !== current.accountId : !isCurrent) continue;
        const sameClient = session.clientId === current.clientId;
        const killed =
          (killType === "OTHERS" && !isCurrent) ||
          (killType === "ALL_ACCOUNT_CLIENT" && sameClient) ||
          ((killType === "OTHERS_ACCOUNT_CLIENT" || killType === "OTHERS_ACCOUNT_CLIENT_SERVICE") && sameClient && !isCurrent);
        if (killed) access.delete(token);
      }
      save();
    },

    // One access token of current's account, or current itself for a token with no account; false when there is none.
    killToken(current, token) {
      const session = access.get(token);
      const ownsIt = session && (token === current.token || (session.accountId && session.accountId === current.accountId));
      if (!ownsIt) return false;
      access.delete(token);
      save();
      return true;
    },

    // Every access and refresh token of an account (the admin panel's kick, ban and delete).
    revokeAccount(accountId) {
      for (const [token, session] of access) if (session.accountId === accountId) access.delete(token);
      for (const [token, entry] of refresh) if (entry.accountId === accountId) refresh.delete(token);
      lastSeen.delete(accountId);
      save();
    },

    // The account's game is running: it made a request (accounts/auth.js), or its gameserver acted for it (services/mcp/profile.js).
    seen(accountId) {
      lastSeen.set(accountId, Date.now());
    },
    lastSeen: (accountId) => lastSeen.get(accountId) ?? null,
    // The accounts with a game's token still good, those saved before this start too.
    signedIn: () => [...new Set([...access.values()].filter((session) => session.accountId && session.clientId !== dedicatedServerClient.id && session.expiresAt > Date.now())
      .map((session) => session.accountId))],
    // The accounts seen since a moment (accounts/online.js).
    seenSince: (since) => [...lastSeen].filter(([, at]) => at >= since).map(([accountId]) => accountId),

    find(token) {
      const session = access.get(token);
      if (!session) return null;
      if (session.expiresAt <= Date.now()) {
        access.delete(token);
        save();
        return null;
      }
      lastUsed.set(token, Date.now());
      return session;
    },

    // What the client reads from GET /account/api/oauth/verify; expires_at is the one field it can't do without.
    verify(session) {
      const response = {
        client_id: session.clientId,
        expires_in: Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)),
        expires_at: new Date(session.expiresAt).toISOString()
      };
      if (session.accountId) response.account_id = session.accountId;
      return response;
    }
  };
}
