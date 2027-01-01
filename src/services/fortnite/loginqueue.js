import crypto from "node:crypto";
import { dedicatedServerClient } from "../../accounts/clients.js";
import { log } from "../../log.js";
import { isLoopback, unnamedAddress } from "../../network.js";

// The admin panel's login queue (Core-Backend #620). The game's login starts at the waiting room (LoginWaitingRoom), before it signs in to
// an account: GET api/waitingroom, then api/waitingroom?ticket=<ticketId> every retryTime seconds (1.7.2 0x7FF75208F8F0, 7.40
// 0xFFFF8009E095A550, 16.10 0x7FF700ECB860). 204 is the front of the line; a 200 with {ticketId, expectedWait, retryTime, cookie,
// correlationId, roomName} (1.7.2 0x7FF7520D7C10, 16.10 0x7FF7031E538C; whole seconds) is a wait: "Waiting in queue for {0} ...", the
// expectedWait as a time. Any other code is an error the game retries by itself ("Checking Epic services queue... retrying"), so this never
// answers one. The screen has no room for the place in the line.
//
// 🟡 All numbers below and the rules for the order are Core's. The settings survive a restart; the line starts anew with it.
const retrySeconds = 10;
const unheardMs = 45_000;
// Let in by the waiting room: a place is held for this long, and the pass itself is good for as long as the game may skip the room after it was
// let in (UWaitingRoomState's GracePeriodMins, 10).
const placeHeldMs = 2 * 60_000;
const passMs = 10 * 60_000;
// A game refused at its login (one that asked no waiting room) keeps its place in the line this long for its next try.
const refusedKeepsMs = 2 * 60_000;
// A player who was here this recently comes straight back in. Their game is gone when it has been silent for longer than its token check's minute.
const returnMs = 10 * 60_000;
const silentMs = 75_000;
// After a start nobody has been seen yet: the players with a token from before count as here until their games have checked it.
const startMs = 75_000;
// A wait nothing is known about: a place each this often. Then the last places' own pace.
const usualPlaceMs = 60_000;
const paceOf = 10;
const maxWaitSeconds = 3600;
// One address's tickets and the whole line's: more wait without a place in it, so that nobody fills it with tickets of their own.
const maxPerAddress = 20;
const maxTickets = 10_000;
// Addresses that stand for anyone: a proxy's that names nobody, and this PC's, where a plain tunnel ends. Nobody is told by them.
const isShared = (address) => address === unnamedAddress || isLoopback(address);

export function createLoginQueue({ settings, accounts, tokens, xmpp, always, players, maintenance, now = () => Date.now() }) {
  const started = now();
  // id -> { address, heard, keepMs }, in the order they came.
  const line = new Map();
  // { address, at, free }: free ones, of players who get in whether or not there is room, hold no place.
  const passes = [];
  const admitted = new Map();
  let admissions = [];
  const signedInBefore = new Set(tokens.signedIn().filter(players.isPlayer));

  // During maintenance nobody waits in line: the login goes on to the lightswitch, which says so (lightswitch/maintenance.js).
  const on = () => settings.get().loginQueue?.enabled === true && !maintenance?.on();

  function sweep(at) {
    for (const [id, ticket] of line) if (at - ticket.heard > ticket.keepMs) line.delete(id);
    for (let i = passes.length - 1; i >= 0; i--) if (at - passes[i].at > passMs) passes.splice(i, 1);
    for (const [id, since] of admitted) if (at - since > placeHeldMs) admitted.delete(id);
    if (at - started > startMs) signedInBefore.clear();
  }

  function online(at) {
    const ids = players.list(at);
    for (const id of [...admitted.keys(), ...signedInBefore]) if (players.isPlayer(id)) ids.add(id);
    return ids;
  }
  const room = (at) => settings.get().loginQueue.maxPlayers - online(at).size - passes.filter((pass) => !pass.free && at - pass.at <= placeHeldMs).length;
  const place = (id) => [...line.keys()].indexOf(id);

  function letIn(id, at) {
    line.delete(id);
    admissions = [...admissions, at].slice(-paceOf);
  }

  function expectedWait(ahead, at) {
    const paceMs = admissions.length > 1 ? Math.max(1000, (at - admissions[0]) / admissions.length) : usualPlaceMs;
    return Math.min(maxWaitSeconds, Math.max(retrySeconds, Math.ceil((ahead + 1) * paceMs / 1000)));
  }

  // A player who was just here, by their last address: one in the game from the same address isn't the one asking.
  function returning(address, at) {
    return !isShared(address) && tokens.seenSince(at - returnMs).some((id) => {
      if (!players.isPlayer(id) || accounts.get(id).lastAddress !== address || xmpp.isOnline(id)) return false;
      return at - tokens.lastSeen(id) > silentMs || players.inMatch(id);
    });
  }

  return {
    on,
    // The waiting room's answer: null to go on, or what to wait for.
    wait(address, ticketId = null) {
      if (!on()) return null;
      const at = now();
      sweep(at);
      let id = line.has(ticketId) ? ticketId : null;
      if (always.address(address) || returning(address, at)) {
        line.delete(id);
        const held = passes.findIndex((pass) => pass.free && pass.address === address);
        if (held >= 0) passes.splice(held, 1);
        passes.push({ address, at, free: true });
        return null;
      }
      if (!id && line.size < maxTickets && (isShared(address) || [...line.values()].filter((ticket) => ticket.address === address).length < maxPerAddress)) {
        id = crypto.randomUUID();
        line.set(id, { address, heard: at, keepMs: unheardMs });
      }
      const ahead = id ? place(id) : line.size;
      if (id && ahead < room(at)) {
        letIn(id, at);
        passes.push({ address, at });
        return null;
      }
      if (id) line.get(id).heard = at;
      return { ...(id ? { ticketId: id } : {}), expectedWait: expectedWait(ahead, at), retryTime: retrySeconds, roomName: "Fortnite" };
    },

    // Whether an account may sign in now, its password already checked. Core Launcher's own sign-in (the DedicatedServer client) takes no place.
    admits(account, address, clientId) {
      if (!on() || clientId === dedicatedServerClient.id) return true;
      const at = now();
      sweep(at);
      const id = `account ${account.id}`;
      const known = always.account(account, address) || signedInBefore.has(account.id) || at - (tokens.lastSeen(account.id) ?? -Infinity) <= returnMs || admitted.has(account.id);
      // One who gets in anyway leaves the pass that holds a place to the player it was for.
      const pass = passes.findIndex((entry) => entry.address === address && (entry.free || !known));
      if (pass < 0 && !known) {
        if (!line.has(id)) line.set(id, { address, heard: at, keepMs: refusedKeepsMs });
        if (place(id) >= room(at)) {
          line.get(id).heard = at;
          log("Core", `${account.displayName} has to wait to sign in: ${settings.get().loginQueue.maxPlayers} players are online (admin panel, Settings, Login queue)`);
          return false;
        }
        letIn(id, at);
      } else {
        if (pass >= 0) passes.splice(pass, 1);
        line.delete(id);
      }
      admitted.set(account.id, at);
      return true;
    },

    // The admin panel's numbers.
    status() {
      const at = now();
      sweep(at);
      return { enabled: settings.get().loginQueue?.enabled === true, maxPlayers: settings.get().loginQueue.maxPlayers, online: online(at).size, waiting: line.size };
    }
  };
}
