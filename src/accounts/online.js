import { isServerAccountName } from "./password.js";

// The players in the game now: a request from their game in the last minutes (each checks its token every minute and the
// lightswitch every five), its XMPP login, or a place in a live match. Never the gameservers' accounts.
export const seenMs = 3 * 60_000;
export function createOnlinePlayers({ accounts, tokens, xmpp, sessions }) {
  const isPlayer = (id) => {
    const account = accounts.get(id);
    return Boolean(account) && !isServerAccountName(account.displayName);
  };
  return {
    isPlayer,
    inMatch: (accountId) => sessions.findPlayer(accountId).length > 0,
    list(now = Date.now()) {
      const ids = new Set([...tokens.seenSince(now - seenMs), ...xmpp.onlineAccounts().map(({ accountId }) => accountId),
        ...sessions.list().flatMap((session) => [...session.publicPlayers, ...session.privatePlayers])]);
      return new Set([...ids].filter(isPlayer));
    }
  };
}
