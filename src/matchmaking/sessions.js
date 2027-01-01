import crypto from "node:crypto";
import path from "node:path";
import { isDedicatedServerToken } from "../accounts/clients.js";
import { buildVersions } from "../builds/detect.js";
import { createSnapshotWriter, readJson } from "../json-file.js";
import { log } from "../log.js";
import { allowsHosting, createNetwork, isLoopback, normalizeAddress, requestAddress } from "../network.js";
import { reservationsOf } from "./custom-servers.js";
import { regionAllowsAddress, regionOf, servedRegions } from "./regions.js";
import { saveTheWorldPlaylist, serverHosts } from "./server-modes.js";

// Every key the client's session parser requires (OnlineSessionJsonMcp, sub_37F59F0): a session missing one is dropped
// with "Unable to read session settings!". buildUniqueId is read as a string.
const settingDefaults = {
  maxPublicPlayers: 0,
  maxPrivatePlayers: 0,
  shouldAdvertise: true,
  allowJoinInProgress: true,
  isDedicated: true,
  usesStats: false,
  allowInvites: false,
  usesPresence: false,
  allowJoinViaPresence: false,
  allowJoinViaPresenceFriendsOnly: false,
  buildUniqueId: "0",
  attributes: {}
};

// openPublicPlayers and openPrivatePlayers aren't taken from the body: they follow the player lists (countOpenSlots).
const sessionFields = ["ownerId", "ownerName", "serverName", "serverAddress", "serverPort", "sortWeight", ...Object.keys(settingDefaults)];

// A session the server stops heartbeating is gone; the client must never be sent to a dead server.
const staleAfterMs = 5 * 60 * 1000;

// The game's rejoin check (CoreV2 #510). After login and on returning to the front end, URejoinCheck asks for the
// sessions the account is registered in (findPlayer); with one, Save the World's lobby offers "Rejoin" ("An existing game
// session was found", rejoining automatically after 30 s) and the client travels to that session's server. So a session
// is offered only while its server is still there and its match still on:
// - its server heartbeats it every HeartbeatInterval ([MCP] OnlineSessionMcp, 30 s unless configured: 7.30 CL-4834550
//   0x627190; the Cert server alike), so one not heard from for two of them and a margin has a server that has stopped:
//   crashed, or closed with its players still registered. Its game port may already be a restarted server's that has no
//   such match ("Can't join game, match isn't ready!"), or nobody's: the client sat on its loading screen until the
//   travel failed and was offered the same session again;
// - a match that has ended (EndInternetSession, the session's stop) isn't rejoined (the client's
//   NoMatchToRejoin_MatchEnded): its players are only still registered until they leave the end screen;
// - a Battle Royale match whose bus has left takes nobody back (busHasLeft).
// Its players leave it when the server unregisters them (they left, or abandoned the rejoin, which the client tells the
// server) or the session ends.
const heartbeatIntervalMs = 30_000;
export const rejoinSilenceMs = 2 * heartbeatIntervalMs + 15_000;

// Whether the session's server turns everyone but spectators away ("Match has started", AFortGameModeAthena::PreLogin, 15.10
// CL-15014719 0x20D9FF0) as its StartAircraftPhase set bBlockingNewPlayers when the bus left. What keeps the flag off:
// - to 6.00 nothing (1.7.2 0x3FFB8B, 5.41 0xC02DC6, 6.00 0xC37296);
// - to 11.31 the session's bAllowJoinInProgress (7.40 0xD5C6D5, 8.51 0xFB8114, 9.41 0x115FD92, 10.40 0x11E4D52, 11.31 0x154E13E);
// - later also the playlist's bAllowBackfill (12.61 0x195AB99, 13.40 0x1ED5819, 14.60 0x207C719, 15.00 0x20796D9, 15.10 0x20EE079),
//   which the gameserver tells with its warmup (allowBackfill, services/matchmaking/warmup.js). Untold, the match is offered.
// 🟡 A party's own match (Creative, Playground) after 6.00 is always offered.
const alwaysBlocksBuild = 4402180;
const lastWithoutBackfillBuild = 10800459;
function busHasLeft({ match, allowJoinInProgress, attributes, hostBuild }) {
  const build = Number(hostBuild);
  if (attributes?.GAMEMODE_s !== battleRoyaleGameMode || match?.started !== true || !build) return false;
  if (build <= alwaysBlocksBuild) return true;
  if (allowJoinInProgress !== false || match.partyOnly) return false;
  return build <= lastWithoutBackfillBuild || match.allowBackfill === false;
}

const compare = {
  EQUAL: (actual, value) => actual === value,
  NOT_EQUAL: (actual, value) => actual !== value,
  GREATER_THAN: (actual, value) => actual > value,
  GREATER_THAN_OR_EQUAL: (actual, value) => actual >= value,
  LESS_THAN: (actual, value) => actual < value,
  LESS_THAN_OR_EQUAL: (actual, value) => actual <= value,
  IN: (actual, value) => Array.isArray(value) && value.includes(actual),
  NOT_IN: (actual, value) => Array.isArray(value) && !value.includes(actual)
};

// DISTANCE is the writer's name for EOnlineComparisonOp::Near (sub_3806070): it orders the results by how close the
// attribute is to the value and drops none. Every search for a session to join in progress sends two: the critical
// mission tile's FindCriticalMission (sub_646BB0) MMLVL_i and NEEDSSORT_i, the gather search's FindGatheringSession
// (sub_6473B0) the same pair, FindJIPSession (sub_6477A0) NEEDSSORT_i, each NEEDSSORT_i with the value INT32_MIN (so
// the session needing the fewest players comes first). A session without the attribute comes after those with it.
const distance = (session, { key, value }) => {
  const actual = session.attributes?.[key];
  return typeof actual === "number" && typeof value === "number" ? Math.abs(actual - value) : Infinity;
};

// The client searches with REGION_s EQUAL its region (GetRegionId, as Battle Royale's bucket: regions.js), the server
// registers REGION_s as its -McpRegion= is spelled; both compare as regions. A region the session's server takes
// (served, the admin panel's server regions: Core-Backend #142) counts as the session's own.
const regionKey = "REGION_s";

// A criterion type the search doesn't know matches nothing, so the search can never find a session: logged once a type.
const unknownTypes = new Set();
function matches(session, { type, key, value }, served = (region) => new Set([region])) {
  if (type === "DISTANCE") return true;
  const test = Object.hasOwn(compare, type) ? compare[type] : null;
  if (!test) {
    if (!unknownTypes.has(type)) {
      unknownTypes.add(type);
      log("Matchmaking", `Unknown matchmaking criterion type ${type} (key ${key}): no session matches it`);
    }
    return false;
  }
  if (key === regionKey) {
    const own = regionOf(session.attributes?.[key]);
    const takes = served(own);
    const asked = (code) => (takes.has(regionOf(code)) ? own : regionOf(code));
    return test(own, Array.isArray(value) ? value.map(asked) : asked(value));
  }
  return test(session.attributes?.[key], value);
}

// Address helpers live with the network settings; normalizeAddress and isLoopback are also used from here.
export { isLoopback, normalizeAddress } from "../network.js";

// "" (the Cert server's create body has no address unless -UseLocalIPs) and "0.0.0.0" (its -UseLocalIPs failure value)
// say nothing about where the server is.
const usable = (address) => address !== "" && address !== "0.0.0.0";

// A session hosted on another PC (Core-Backend #125) keeps the address its connection came from: what the server writes
// is its own idea of its address (127.0.0.1, or a private one behind its router), which nobody else could use.
function apply(session, body) {
  for (const field of sessionFields) {
    if (body?.[field] === undefined) continue;
    if (field === "serverAddress") {
      const address = normalizeAddress(body.serverAddress);
      if (usable(address) && !session.remoteHost) session.serverAddress = address;
    } else {
      session[field] = body[field];
    }
  }
  session.buildUniqueId = String(session.buildUniqueId);
}

// Players come and go only through /{id}/players (RegisterPlayers adds, UnregisterPlayers removes).
const players = (session) => [...session.publicPlayers, ...session.privatePlayers];

// Everyone who has been on the session: the players registered now and every account the connection key was fetched for
// (the client for itself and the server for each player joining), which stays after they unregister.
export const sessionMembers = (session) => [...new Set([...Object.keys(session.keys), ...players(session)])];
const currentPlayers = (session) => players(session).length;

// Where a gameserver's request about its players comes from: {session, match}, or null when it can't be told and is guessed (reportSession).
// CoreV2 names its game session (sessionId: in the body of its own reports, in the query of the game's MCP commands) and, in its own
// reports, the match it plays there (sessionMatchId: a server plays one after another, and a report can come once the next has begun or the
// server is gone). session: the live one, or null once it is gone. match: what is kept of the match (noteMatch), or null. An id the store never
// had says nothing of the match, so it is logged once and guessed as if none was named; one that is gone isn't guessed, as the player's latest
// session is another server's by then. A server's own login (recordwin) names the session it hosts from its PC.
const idIn = (value) => (typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null);
export const sessionIdIn = (req) => idIn(req.body?.sessionId) ?? idIn(req.query?.sessionId);
// The id if it is or was a session of the store's (logged: a gameserver's, once per id, when it never was), else null.
export function knownSessionId(sessions, sessionId, logged = true) {
  if (!sessionId || sessions.known(sessionId)) return sessionId || null;
  if (logged && sessions.firstUnknown(sessionId)) log("Matchmaking", `A gameserver's report names session ${idIn(sessionId) ?? "(malformed)"}, which was never here: its match is told by its players`);
  return null;
}
export const matchIdIn = (req) => idIn(req.body?.sessionMatchId);
export function sourceOf(sessions, req) {
  const own = (sessionId) => {
    const session = sessions.get(sessionId) ?? null;
    return session && (isDedicatedServerToken(req.session) || session.hostAccountId === req.session?.accountId) ? session : null;
  };
  const sessionId = knownSessionId(sessions, sessionIdIn(req), isDedicatedServerToken(req.session));
  if (sessionId) {
    const match = isDedicatedServerToken(req.session) ? sessions.matchNoted(matchIdIn(req)) : null;
    return { session: own(sessionId), match: match?.sessionId === sessionId ? match : null };
  }
  if (!req.session?.accountId) return null;
  const address = normalizeAddress(requestAddress(req));
  const hosted = sessions.hostedBy(req.session.accountId).filter(({ sourceAddress }) => sourceAddress === address);
  return hosted.length === 1 ? { session: hosted[0], match: null } : null;
}

// The session of the match a player's report comes from when the report names none (a CoreV2 from before it did): the one they are
// registered on now, else the one they came to last (joined; their keys stay). Not the one heard
// from last: the server of a match they left goes on heartbeating beside the one they play on now. build: the report's, when it
// names one: a player out of a match can be in another build's by the time their team's result comes.
export function reportSession(sessions, accountId, build = null) {
  const live = sessions?.list?.() ?? [];
  const ofBuild = build ? live.filter((session) => session.hostBuild === String(build) && sessionMembers(session).includes(accountId)) : [];
  const list = ofBuild.length ? ofBuild : live;
  const cameAt = (session) => Date.parse(session.joined?.[accountId] ?? session.lastUpdated);
  const latest = (found) => found.sort((a, b) => cameAt(b) - cameAt(a))[0];
  return latest(list.filter((session) => players(session).includes(accountId))) ?? latest(list.filter((session) => sessionMembers(session).includes(accountId)));
}

// The custom matchmaking key (#186) of the match a player is playing, null for a public match or a player on no session.
// at: when the report was made, for one that is sent again later: a match given its key after that isn't the report's.
// source: sourceOf's, for a report that names its match.
export function customKeyOf(sessions, accountId, at = Date.now(), build = null, source = null) {
  if (source?.match) return source.match.customKey;
  const session = source ? source.session : reportSession(sessions, accountId, build);
  return Date.parse(session?.customKeyAt ?? 0) > at ? null : session?.customKey ?? null;
}

// The build of the match a player's report comes from, when it names none (CoreV2's own, User-Agent "Core V2"): the one their session's
// gameserver named when it made the session (its own client's requests name it).
export const matchBuildOf = (sessions, accountId, source = null) => (source
  ? [source.match?.build, source.session?.hostBuild].find((build) => buildVersions[build])
  : reportSession({ list: () => sessions.list().filter((session) => buildVersions[session.hostBuild]) }, accountId)?.hostBuild);

// Whether a player's match gives no challenge progress, season XP or V-Bucks: a custom matchmaking key's match while the
// admin panel's "Custom matches give no challenge progress or rewards" (settings.customMatchNoRewards) is on, its
// default. Epic's custom matches gave none.
export function rewardlessMatch(sessions, settings, accountId, at = Date.now(), build = null, source = null) {
  return settings?.customMatchNoRewards !== false && customKeyOf(sessions, accountId, at, build, source) !== null;
}

// The open slots follow the lists: each list's maximum less the players in it. The server checks the counts it gets back
// against its own ("OSS: Open slots count mismatch").
function countOpenSlots(session) {
  session.openPublicPlayers = Math.max(0, session.maxPublicPlayers - session.publicPlayers.length);
  session.openPrivatePlayers = Math.max(0, session.maxPrivatePlayers - session.privatePlayers.length);
}

// Game sessions the gameservers register (OnlineSubsystemMcp's /api/matchmaking/session API). dataDir: where they are
// kept (<data>/matchmaking/sessions.json) so a backend restart keeps them, as Epic's service kept its sessions through its
// own restarts. A running server never registers again: it keeps its session id for the rest of its match and sends its
// updates, heartbeats, player changes, stop and end to it (the live backend's log, 2026-11-23 to 12-09: all 243 session
// 404s were sessions created before a restart, each server retrying its full update for the rest of the match). Without
// dataDir (the unit tests') they live in memory only. A session restored from before a restart waits staleAfterMs from the
// restart for its server, which can't heartbeat while the backend is down: until then one silent for longer is in no list,
// and its server's next call brings it back. One whose server stopped while the backend was down goes.
// regionFallback: whether a search for a region with no server searches every region (the admin panel's setting, asked
// each search; Core-Backend #123). serverRegions: the admin panel's
// server regions, asked each search (#142).
// regionHostingIps and customServers (Core-Backend #227): the admin panel's, asked each search. A search finds neither a
// session whose server's IP isn't one of its region's hosting IPs (listed after it registered) nor one on a custom
// matchmaking server, which never takes public players. serverModes (#227, server-modes.js): the admin panel's server game
// modes, asked each search. The search is Save the World's (its missions' FORTEMPTY and FORTPVE sessions; Battle Royale's
// servers take their matches from the matchmaking service), so it finds no session of a server whose game modes leave Save
// the World out, by the IP the session was registered from and its game port. A Battle Royale session (FORTATHENA) is the
// matchmaking service's to place, and stays as it was.
const battleRoyaleGameMode = "FORTATHENA";

// How long a match is kept for its reports (noteMatch): CoreV2 sends one again for 12 hours at most.
const notedMatchMs = 24 * 60 * 60 * 1000;

// A search as the client writes one: criteria are {type, key, value} with a value or a list of values. One that isn't
// finds nothing. Checked before the comparing, since a search that waits for a server is repeated from
// other requests and from a timer.
const isValue = (value) => value === null || typeof value !== "object";
const isCriterion = (entry) => Boolean(entry) && isValue(entry.type) && isValue(entry.key)
  && (Array.isArray(entry.value) ? entry.value.every(isValue) : isValue(entry.value));
const isSearch = (request) => isValue(request?.buildUniqueId) && (request?.excludePlayers === undefined || request.excludePlayers === null
  || (Array.isArray(request.excludePlayers) && request.excludePlayers.every(isValue)))
  && (!Array.isArray(request?.criteria) || request.criteria.every(isCriterion));

const savedMatchesIn = (saved) => (saved?.matches && typeof saved.matches === "object" && !Array.isArray(saved.matches) ? saved.matches : {});

export function createSessionStore({ regionFallback: fallsBack = () => true, serverRegions = () => [], regionHostingIps = () => ({}), customServers = () => [],
  serverModes = () => [], dataDir = null } = {}) {
  const sessions = new Map();
  const file = dataDir ? path.join(dataDir, "matchmaking", "sessions.json") : null;
  const restoredAt = file ? Date.now() : 0;
  let saved = null;
  if (file) {
    try {
      saved = readJson(file);
    } catch {
      saved = null;
    }
    for (const session of Array.isArray(saved?.sessions) ? saved.sessions : []) {
      if (typeof session?.id !== "string" || !Array.isArray(session.publicPlayers) || !Array.isArray(session.privatePlayers)) continue;
      sessions.set(session.id, { ...session, keys: session.keys && typeof session.keys === "object" ? session.keys : {} });
    }
  }
  // Core's: the matches the gameservers play, by the id they give each (sessionMatchId).
  const noted = new Map();
  for (const [matchId, match] of file ? Object.entries(savedMatchesIn(saved)) : []) noted.set(matchId, match);
  // Core's: the sessions that are gone, id -> when, kept as long (known).
  const gone = new Map(file && saved?.gone && typeof saved.gone === "object" ? Object.entries(saved.gone) : []);
  const unknown = new Set();
  const isKept = (at) => Date.now() - Date.parse(at) < notedMatchMs;
  const writer = file ? createSnapshotWriter(file, () => ({ sessions: [...sessions.values()], matches: Object.fromEntries(noted), gone: Object.fromEntries(gone) })) : null;
  const persist = () => writer?.schedule();
  const drop = (id) => {
    if (!sessions.delete(id)) return false;
    for (const [other, at] of gone) if (!isKept(at)) gone.delete(other);
    gone.set(id, new Date().toISOString());
    return true;
  };
  const served = (region) => servedRegions(region, serverRegions());
  const hostsSaveTheWorld = (session) => session.attributes?.GAMEMODE_s === battleRoyaleGameMode
    || serverHosts(session.sourceAddress, session.serverPort, saveTheWorldPlaylist, serverModes());
  const searchable = (session) => regionAllowsAddress(session.attributes?.[regionKey], session.sourceAddress, regionHostingIps())
    && reservationsOf(session.sourceAddress, customServers()).length === 0 && hostsSaveTheWorld(session);
  // Called after every change a search can see (a session made, updated, filled, emptied, started or ended).
  const watchers = new Set();
  const changed = () => {
    persist();
    for (const watcher of [...watchers]) watcher();
  };

  function live() {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (now - Math.max(Date.parse(session.lastUpdated), restoredAt) > staleAfterMs && drop(id)) persist();
    }
    return [...sessions.values()].filter((session) => !session.promised && now - Date.parse(session.lastUpdated) <= staleAfterMs);
  }

  const touch = (session) => { session.lastUpdated = new Date().toISOString(); };
  const join = (session, accountId) => { session.joined = { ...session.joined, [accountId]: new Date().toISOString() }; };

  return {
    // connectionAddress: where the create request came from, the server's address when its body names none.
    // hostAccountId: the account the create request was made with, the gameserver's own (the Cert server's body leaves
    // ownerId empty). remoteHost: the request came from another PC, a Trusted Hosting IP (Core-Backend #125), whose
    // address the session is then handed out with, whatever its body says. build: the changelist the create request's
    // User-Agent names, the gameserver's own build (its OnlineSubsystemMcp's requests name it).
    create(body, connectionAddress = "", hostAccountId = "", { remoteHost = false, build = "" } = {}) {
      const session = {
        id: crypto.randomBytes(16).toString("hex"),
        ownerId: "", ownerName: "", serverName: "", serverAddress: "", serverPort: 0,
        ...structuredClone(settingDefaults),
        openPublicPlayers: 0, openPrivatePlayers: 0, sortWeight: 0,
        publicPlayers: [], privatePlayers: [],
        started: false,
        // Core's: its match has ended (setStarted), so it isn't offered for rejoin (CoreV2 #510).
        ended: false,
        keys: {},
        // Core's: account id -> when the player last came to the session (reportSession).
        joined: {},
        zoneDifficulty: "",
        hostAccountId: String(hostAccountId ?? ""),
        remoteHost: Boolean(remoteHost),
        // Which PC hosts it: "local" for this one, else the other PC's address.
        hostAddress: remoteHost ? normalizeAddress(connectionAddress) : "local",
        // The IP the create request came from, this PC's too (127.0.0.1): what the admin panel's region hosting IPs and
        // custom matchmaking servers are matched against (Core-Backend #227).
        sourceAddress: normalizeAddress(connectionAddress),
        hostBuild: String(build ?? ""),
        // Core's: the custom matchmaking key (#186) of the match the matchmaking service last gave the session, null
        // for a public one (setCustomKey).
        customKey: null,
        // Core's: the match the matchmaking service last gave the session (setMatch), null for none.
        match: null
      };
      // The session its players were already sent to (promiseNext) is the one it makes now: its id, and the keys they fetched.
      const promised = session.hostAccountId ? [...sessions.values()].find((entry) => entry.promised && entry.hostAccountId === session.hostAccountId
        && entry.hostAddress === session.hostAddress && entry.hostBuild === session.hostBuild) : null;
      if (promised) Object.assign(session, { id: promised.id, keys: promised.keys, joined: promised.joined });
      if (session.remoteHost) session.serverAddress = session.hostAddress;
      apply(session, body);
      if (!usable(session.serverAddress)) session.serverAddress = normalizeAddress(connectionAddress);
      countOpenSlots(session);
      touch(session);
      // A gameserver account runs one server on a PC, which hosts one session: one it made there before is from a server
      // that has since exited (the launcher restarts a crashed one under the same account), and must not be matched any
      // more. Another PC's launcher names its servers the same way (CoreServer1, ...): its sessions are its own.
      if (session.hostAccountId) {
        for (const [id, previous] of sessions) {
          if (id !== session.id && previous.hostAccountId === session.hostAccountId && previous.hostAddress === session.hostAddress) drop(id);
        }
      }
      sessions.set(session.id, session);
      changed();
      return session;
    },

    get(id) {
      live();
      return sessions.get(id);
    },

    // Core's: the session a server makes once the match of this one is over, before it has: the same server (address, ports and
    // attributes), with the id its next create gets. Players who queued on the end screen are sent to it while their server restarts
    // (service.js handOver). It is in no list or search until its server has made it.
    promiseNext(id) {
      const session = this.get(id);
      if (!session?.hostAccountId || session.promised) return null;
      const { match, customKeyAt, ...next } = structuredClone(session);
      Object.assign(next, { id: crypto.randomBytes(16).toString("hex"), publicPlayers: [], privatePlayers: [], started: false, ended: false, keys: {}, joined: {},
        zoneDifficulty: "", customKey: null, match: null, promised: true });
      countOpenSlots(next);
      touch(next);
      sessions.set(next.id, next);
      persist();
      return next;
    },

    update(id, body) {
      const session = this.get(id);
      if (!session) return undefined;
      apply(session, body);
      countOpenSlots(session);
      touch(session);
      changed();
      return session;
    },

    // RegisterPlayers {publicPlayers, privatePlayers}: the players joining, by whether they were invited.
    addPlayers(id, body) {
      const session = this.get(id);
      if (!session) return undefined;
      for (const list of ["publicPlayers", "privatePlayers"]) {
        for (const accountId of Array.isArray(body?.[list]) ? body[list].map(String) : []) {
          if (players(session).includes(accountId)) continue;
          session[list].push(accountId);
          join(session, accountId);
        }
      }
      countOpenSlots(session);
      touch(session);
      changed();
      return session;
    },

    // UnregisterPlayers: a JSON array of the players leaving.
    removePlayers(id, accountIds) {
      const session = this.get(id);
      if (!session) return undefined;
      const leaving = new Set((Array.isArray(accountIds) ? accountIds : []).map(String));
      session.publicPlayers = session.publicPlayers.filter((accountId) => !leaving.has(accountId));
      session.privatePlayers = session.privatePlayers.filter((accountId) => !leaving.has(accountId));
      countOpenSlots(session);
      touch(session);
      changed();
      return session;
    },

    list() {
      return live();
    },

    heartbeat(id) {
      const session = this.get(id);
      if (session) {
        touch(session);
        persist();
      }
      return session;
    },

    // Core's: the difficulty row the session's zone is played at, world/validate's reply and then each ModifyMission.
    setZoneDifficulty(id, rowName) {
      const session = this.get(id);
      if (session) {
        session.zoneDifficulty = rowName;
        persist();
      }
      return session;
    },

    // Core's: the custom matchmaking key of the match the session was given (the matchmaking service's AssignMatch), null
    // for a public match. Each match the session is given sets it again.
    setCustomKey(id, customKey) {
      const session = this.get(id);
      if (session) {
        session.customKey = customKey || null;
        session.customKeyAt = new Date().toISOString();
        persist();
      }
      return session;
    },

    // Core's: the match the matchmaking service gave the session, as service.js saves it, kept with the session so the
    // service knows it after a backend restart; null when the session registers again.
    setMatch(id, match) {
      const session = sessions.get(id);
      if (session) {
        session.match = match;
        persist();
      }
      return session;
    },
    // Core's: what a match's reports are counted by (sourceOf), as its server tells of its warmup: {sessionId, build, playlistName,
    // customKey, mmr, room, started}. It stays as it was once the bus has left: the session gets the next match's key and playlist.
    noteMatch(matchId, match) {
      const known = noted.get(matchId);
      if (known?.started) return;
      const next = { ...match, at: known?.at ?? new Date().toISOString() };
      if (known && JSON.stringify(known) === JSON.stringify(next)) return;
      for (const [id, { at }] of noted) if (!isKept(at)) noted.delete(id);
      noted.set(matchId, next);
      persist();
    },
    matchNoted: (matchId) => (matchId ? noted.get(matchId) ?? null : null),
    // Whether a session of that id is here or was in the last day.
    known: (id) => sessions.has(id) || gone.has(id) || [...noted.values()].some(({ sessionId }) => sessionId === id),
    // Whether an id that isn't known is named for the first time (a thousand are remembered).
    firstUnknown(id) {
      if (unknown.has(id) || unknown.size >= 1000) return false;
      unknown.add(id);
      return true;
    },

    // Every saved match, [[session id, match]], those whose server hasn't been heard from since the restart too.
    savedMatches: () => [...sessions].map(([id, session]) => [id, session.match])
      .filter(([, match]) => match && [match.parties, match.players, match.noFill].every(Array.isArray) && typeof match.bucketId === "string"),

    // StartInternetSession and EndInternetSession: a session stopped after it started has ended its match (Core's ended,
    // which the rejoin check reads: rejoinable).
    setStarted(id, started) {
      const session = this.get(id);
      if (session) {
        session.ended = Boolean(session.started && !started);
        session.started = started;
        touch(session);
        changed();
      }
      return session;
    },

    // A session that ends takes its players with it, which the launcher's presence (core/presence.js) waits for.
    remove(id) {
      const removed = drop(id);
      if (removed) changed();
      return removed;
    },

    // Whether a search asks for a region no server of its build is in at all: {region} (null for "NONE"), or null.
    // Such a search leaves its region out, so the player plays in another region instead of finding nothing however
    // long they wait (Core-Backend #121). With the fallback off it never does: the player finds only their region's
    // servers (#123).
    regionFallback(request) {
      if (!fallsBack() || !isSearch(request)) return null;
      const wanted = (Array.isArray(request?.criteria) ? request.criteria : []).find(({ type, key }) => type === "EQUAL" && key === regionKey);
      if (!wanted) return null;
      const region = regionOf(wanted.value);
      const sameBuild = (session) => request?.buildUniqueId === undefined || String(request.buildUniqueId) === session.buildUniqueId;
      return live().some((session) => sameBuild(session) && searchable(session) && served(regionOf(session.attributes?.[regionKey])).has(region)) ? null : { region };
    },

    // matchMakingRequest: {criteria: [{type, key, value}], requireDedicated, maxCurrentPlayers, minCurrentPlayers,
    // openPlayersRequired, excludePlayers, buildUniqueId, maxResults}. Criteria keys are attribute keys like REGION_s.
    search(request) {
      if (!isSearch(request)) return [];
      const excluded = new Set((request?.excludePlayers ?? []).map(String));
      const anyRegion = this.regionFallback(request) !== null;
      const criteria = (Array.isArray(request?.criteria) ? request.criteria : []).filter(({ key }) => !(anyRegion && key === regionKey));
      const nearness = criteria.filter(({ type }) => type === "DISTANCE");
      const results = live().filter((session) => {
        if (request?.requireDedicated && !session.isDedicated) return false;
        if (!searchable(session)) return false;
        // A session its server doesn't advertise is in no search (FOnlineSessionSettings' bShouldAdvertise): one closed to new players
        // (AFortGameModeZone::SetJoinability(false), 15.10 CL-15014719 0x26E0840: this, GATHERABLE and the invite and presence joins)
        // and Battle Royale's, which the matchmaking service places (its settings, 0x2A8EFC0, turn it off; the empty server's and the
        // zone's, 0x2A8F070 and 0x2A8F120, leave it on). The gather and join in progress searches ask for GATHERABLE themselves
        // (0x2DC7709), the others don't. Who was in it, and their party, come by its id (get) or the rejoin check (rejoinable).
        if (session.shouldAdvertise === false) return false;
        if (request?.buildUniqueId !== undefined && String(request.buildUniqueId) !== session.buildUniqueId) return false;
        const current = currentPlayers(session);
        if (Number.isFinite(request?.maxCurrentPlayers) && current > request.maxCurrentPlayers) return false;
        if (Number.isFinite(request?.minCurrentPlayers) && current < request.minCurrentPlayers) return false;
        if (Number.isFinite(request?.openPlayersRequired) && session.openPublicPlayers < request.openPlayersRequired) return false;
        if (players(session).some((id) => excluded.has(id))) return false;
        return criteria.every((criterion) => matches(session, criterion, served));
      });
      // The DISTANCE criteria first, in the order sent; then the most recently heard from: a server that stopped
      // heartbeating may be gone (its session is only dropped after staleAfterMs), and the client joins the first one
      // that takes its reservation.
      const byNearness = (a, b) => {
        for (const criterion of nearness) {
          const [da, db] = [distance(a, criterion), distance(b, criterion)];
          if (da !== db) return da < db ? -1 : 1;
        }
        return 0;
      };
      results.sort((a, b) => byNearness(a, b) || b.sortWeight - a.sortWeight || b.lastUpdated.localeCompare(a.lastUpdated));
      return results.slice(0, Number.isFinite(request?.maxResults) ? request.maxResults : results.length);
    },

    // Writes a change still waiting to be saved (dataDir) now.
    flush() {
      writer?.flush();
    },

    // listener runs after each change a search can see; the returned function stops it.
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },

    // The live sessions a gameserver account created.
    hostedBy(accountId) {
      return accountId ? live().filter((session) => session.hostAccountId === accountId) : [];
    },

    findPlayer(accountId) {
      return live().filter((session) => players(session).includes(accountId));
    },

    // The sessions the rejoin check is offered (findPlayer's answer, CoreV2 #510): the account's, while its server still
    // heartbeats and its match hasn't ended (rejoinSilenceMs). withheld(session, reason) hears each one left out.
    rejoinable(accountId, withheld = () => {}) {
      const now = Date.now();
      return this.findPlayer(accountId).filter((session) => {
        const silentMs = now - Date.parse(session.lastUpdated);
        if (session.ended) withheld(session, "its match has ended");
        else if (busHasLeft(session)) withheld(session, "its bus has left, so its server takes nobody back");
        else if (silentMs > rejoinSilenceMs) withheld(session, `its server hasn't been heard from for ${Math.round(silentMs / 1000)} s`);
        else return true;
        return false;
      });
    },

    // The AES key the client and server encrypt their connection with (FAESHandlerComponent wants 32 bytes).
    key(id, accountId) {
      const session = this.get(id);
      if (!session) return undefined;
      if (!session.keys[accountId]) {
        session.keys[accountId] = crypto.randomBytes(32).toString("base64");
        join(session, accountId);
        persist();
      }
      return session.keys[accountId];
    }
  };
}

// What the client parses (OnlineSessionJsonMcp): the settings, the session info and the open slot counts.
// viewer: the request it goes to. A server on this machine registers as 127.0.0.1 (or a private address), which a
// client on another machine can't reach: it gets an address of this machine it can reach instead (network.js
// serverAddressFor: the address it reached the backend on, or for a player on the internet the configured
// publicAddress or the IP it typed), the server being here.
const defaultNetwork = createNetwork();
// A session hosted on another PC (Core-Backend #125) is handed out with that PC's address as it is: this machine's
// addresses would send the player to the wrong PC.
export function sessionJson(session, viewer, network = defaultNetwork) {
  const { keys, joined, zoneDifficulty, hostAccountId, remoteHost, hostAddress, hostBuild, sourceAddress, customKey, customKeyAt, match, ended, promised, ...json } = session;
  if (!remoteHost) json.serverAddress = network.serverAddressFor(json.serverAddress, viewer);
  return json;
}

// Whether a request may change a session, or take its matchmaking ticket: this PC may change any; another PC only the
// sessions it registered itself, and only while it is still a Trusted Hosting IP. allowedHostingIps: the admin panel's.
// The address is the request's (network.js requestAddress: through the reverse proxy only in proxy mode).
export function managesSession(session, req, allowedHostingIps) {
  const address = requestAddress(req);
  if (isLoopback(address)) return true;
  return Boolean(session?.remoteHost) && session.hostAddress === normalizeAddress(address) && allowsHosting(address, allowedHostingIps);
}

// The launcher's view (Launcher-Plan "Game sessions"): who runs each session, who is in it and what it hosts.
export function sessionSummary(session) {
  return {
    id: session.id,
    ownerId: session.ownerId,
    ownerName: session.ownerName,
    serverName: session.serverName,
    serverAddress: session.serverAddress,
    serverPort: session.serverPort,
    remoteHost: Boolean(session.remoteHost),
    gameMode: session.attributes?.GAMEMODE_s ?? "",
    region: session.attributes?.REGION_s ?? "",
    beaconPort: session.attributes?.BEACONPORT_i ?? 0,
    publicPlayers: [...session.publicPlayers],
    privatePlayers: [...session.privatePlayers],
    currentPlayers: currentPlayers(session),
    maxPlayers: session.maxPublicPlayers + session.maxPrivatePlayers,
    started: session.started,
    lastUpdated: session.lastUpdated
  };
}

