import { isDedicatedServerToken } from "../../accounts/clients.js";
import { isServerAccountName } from "../../accounts/password.js";
import { log } from "../../log.js";
import { requestAddress } from "../../network.js";

// The admin panel's maintenance (Core-Backend #620): the lightswitch is DOWN for players. The game asks it while it logs in, after the
// account's own login (LoginStep_CheckServiceAvailability), and every five minutes from then on. UOnlineAccountCommon::
// OnQueryServiceStatusComplete (1.7.2 0x7FF7513BBB70, 7.40 0xFFFF8009E3473B50, 16.10 0x7FF7012D27D4) answers DOWN with the login's own
// "{0} servers are currently undergoing maintenance. Please try again later." (ServiceDowntime), logs a player in the lobby out to it, and
// "let[s the] player finish game" in a match. It doesn't show the answer's message; from 7.40 the host's own text replaces
// ServiceDowntime's (services/fortnite/texthotfix.js). A player in a match is told UP anyway, so that no build takes them out.
// Kept with the settings, so a restart in the middle of maintenance doesn't open the doors.
export const maxMaintenanceMessage = 200;
const dayMs = 24 * 60 * 60_000;

// UTC, as the file with the text goes to players in any time zone.
function backAt(until, now) {
  const end = Date.parse(until ?? "");
  if (!(end > now)) return null;
  const [day, time] = new Date(end).toISOString().split("T");
  return `Expected back at ${time.slice(0, 5)} UTC${end - now >= dayMs || day !== new Date(now).toISOString().slice(0, 10) ? ` on ${day}` : ""}.`;
}

export function createMaintenance({ settings, accounts, always, players, kick = () => {} }) {
  const current = () => settings.get().maintenance;
  const on = () => current()?.enabled === true;
  const keptOut = (account, address) => !isServerAccountName(account.displayName) && !always.account(account, address);

  return {
    on,
    // Whether the lightswitch is DOWN for a request. A token without an account (the game before its login) names nobody to keep out.
    downFor(req) {
      if (!on() || isDedicatedServerToken(req.session)) return false;
      const account = req.session?.accountId && accounts.get(req.session.accountId);
      return Boolean(account) && keptOut(account, requestAddress(req)) && (current().endMatches === true || !players.inMatch(account.id));
    },
    // Whether a player still in the lobby may queue: not even one of a build that never asked the lightswitch.
    refusesMatch(account, address) {
      return on() && Boolean(account) && keptOut(account, address);
    },
    message: () => current().message,
    // ServiceDowntime's text while it is on, null where the game's own says all there is.
    text(now = Date.now()) {
      if (!on()) return null;
      const { message, until } = current();
      const end = backAt(until, now);
      return message || end ? [message || "This server is undergoing maintenance.", end].filter(Boolean).join(" ") : null;
    },
    // After the settings changed. With endMatches the players are signed out now, as the panel's kick does.
    changed(before) {
      const now = current();
      if (now.enabled !== before.enabled) log("Core", now.enabled ? "Maintenance on: players can't sign in (admin panel, Settings)" : "Maintenance off");
      if (!now.enabled || !now.endMatches || (before.enabled && before.endMatches)) return;
      for (const id of players.list()) {
        const account = accounts.get(id);
        if (keptOut(account, account.lastAddress)) kick(account);
      }
    }
  };
}
