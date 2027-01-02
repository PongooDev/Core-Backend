import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { currentBuild } from "../../builds/context.js";
import { getBuild } from "../../builds/detect.js";
import { sendError } from "../../errors.js";
import { createSnapshotWriter, readJson } from "../../json-file.js";
import { log } from "../../log.js";
import { accountUri, channelUri, describeToken } from "../../vivox/tokens.js";

// Epic's party service (/party/api/v1/{namespace}), which OnlineSubsystemMcp's FOnlinePartySystemMcpV2 uses when
// [OnlineSubsystemMcp] bUsePartySystemV2 is set (CheckPartySystemVersion, 8.30 CL-5793395 0x56B180). 8.30's ini sets
// it, so its login creates the player's party here: GET .../user/{id} (FUserSummaryResponse: current, invites, pending,
// pings), then POST .../parties. Without this service that POST got a 404 and the login ended in "Failed To Create
// Party" (UFortniteOnlineAccount::LoginStep_CreatingPartyCreateComplete).
//
// What the client reads (8.30's JSON readers): a party (FPartyInfo 0x485720) needs id, revision, config, members,
// invites, applicants, meta and created_at; its config (0x4851F0) invite_ttl, join_confirmation, joinability and
// max_size; a member (0x484B20) account_id, connections, joined_at, meta, revision and role (CAPTAIN or MEMBER); a
// connection (0x4845F0) id and meta, with connected_at and disconnected_at optional. A join answers {status, party_id}
// (FPartyJoinResponse 0x483D40).
//
// Every change is pushed to the party's members over XMPP as a notification from xmpp-admin whose body is the
// notification (xmpp/service.js notifyRaw), com.epicgames.social.party.notification.v0.<TYPE>; 8.30 reads
// member_state_updated, member_state_removed, captain_id, party_privacy_type, max_number_of_members,
// party_state_updated, party_state_removed, party_state_overrode, inviter_id and invitee_id from them.
//
// Pings (9.10, CL-6573057: FOnlinePartySystemMcpV2's PartyUser requests CreatePing 0x3F8B90, DeletePing 0x3F9280 and
// JoinPartyFromPing 0x3F9F60, new beside 9.01's): POST and DELETE .../user/{accountId}/pings/{fromAccountId}, and POST .../pings/{fromAccountId}/join
// (and GET .../pings/{fromAccountId}/parties by 9.40: GetPingerParties, below),
// a ping being a player's request that another join their party without an invite. Its notification is PING, which 9.01
// already read ({ns, pinger_id, expires}, 9.10 0x566C80, with the pinger's display name), and the user summary lists the
// pings sent to a player. The token's account is the pinger when it creates one, and the joiner when it joins from one:
// either of the URL's two accounts, the other being the one pinged or the pinger.
//
// Intentions (16.30, CL-16163563; not in 16.20's exe): Request to Join, a player asking to be let into another's party. SendIntention
// (PartyIntentions, the strings at 0x7907A10 to 0x7907CF0 of the dump file) is POST .../members/{accountId}/intentions/{fromAccountId}, and
// FIntentionInfo has requester_id, requester_dn, requester_pl, requester_pl_dn, requestee_id, meta, sent_at and expires_at. The one asked
// hears INITIAL_INTENTION, and INTENTION_EXPIRED or INTENTION_CANCELLED once it is over (0x7915300); a second one renews the first's time
// ("already exists. Updating expiry", 0x790F7C0). The answer to one is an ordinary invite, or nothing. It stands for the party config's
// intention_ttl seconds. 🟡 From the strings alone, by the pings' pattern: the POST, that the token's account is the requester, whichever of the URL's two it is, and
// that the one asked hears of its end.
//
// Voice (9.21, CL-6922310, addresses from the image base; not in 9.20 or 9.10): with [VoiceChatManager]
// bObtainJoinTokenFromPartyService, the VoiceChatManager's party channel join (0x711F70, beside createJoinToken's
// 0x7116C0) asks the party system for its Vivox join token instead of the MCP's createJoinToken:
// FOnlinePartySystemMcpV2::GetVoiceChannelConnectionInfo (0x4EE470) runs
// FOnlinePartyAsyncTaskGetVoiceChannelConnectionInfo, whose CreateHttpRequest (0x3F3D30) is POST
// .../parties/{partyId}/members/{accountId}/conferences/connection with {"providers":{"vivox":{}}} (0x3A9880,
// 0x42AEC0). The answer (FConferenceConnectionResponse 0x3DDEE0 -> FConferenceProviders 0x3DE170 -> FVivoxConnection
// 0x3DE840) must have providers.vivox.authorization_token, channel_uri and user_uri, all strings. The manager joins its
// own channel name (FVivoxVoiceChat's sip:confctl-g-<namespace>.p-<name>@<domain>, the name being the party id and a
// suffix) with authorization_token as the credentials; channel_uri and user_uri are only kept. Answered while the
// backend points the build at its Vivox emulator (vivox/service.js servesBuild), with the tokens
// services/fortnite/voice.js gives 8.20+ (account ".<issuer>.<accountId>.", issuer as namespace); otherwise the unknown
// route, as voice.js does.
//
// Disconnect (9.40, CL-7315705, addresses from the image base 0xffff80088db90000; not in 9.30): FOnlinePartySystemMcpV2's
// Tick queues a disconnect for a party whose member lost its connection (0x8E0DB240, "Queueing async task to disconnect
// from party"; also the OnlineParty.DisconnectFromParty command), whose request (0x8DF9AC60, PartyMembers/Disconnect) is
// POST .../parties/{partyId}/members/{accountId}/disconnect with the connection's meta patch {delete, id, override, update}
// (0x8DFD3EF0). The member stays in the party with the connection marked disconnected_at, and the others hear
// MEMBER_DISCONNECTED, which 9.30's and 9.40's notification table already reads.
//
// Offline expiry: a connection's join info carries its own offline_ttl, the seconds the service keeps a member whose connection
// has gone (12.00 CL-11556442, image base 0xffff80088eba0000: FConnectionInfo's reader 0xFFFF80088F222BD0 and writer
// 0xFFFF80088F258890 have id, meta, connected_at, disconnected_at, offline_ttl and yield_leadership; the value is the build's
// [OnlineSubsystemMcp.OnlinePartySystemMcpV2] OfflineTtlSeconds, read at 0xFFFF80088F3AF320). The connection id is the member's
// XMPP address, and Epic's service followed it: a member whose XMPP connection closed (the game quit or crashed) was marked
// disconnected (MEMBER_DISCONNECTED) and, still disconnected offline_ttl seconds later, taken out with MEMBER_EXPIRED (in 12.00's
// notification table). A connection back in time (its XMPP login, or a join on its new connection) is connected again
// (MEMBER_CONNECTED).
//
// Absence (Core-Backend #580): a member who isn't there blocks the captain's Play. 13.20 (RVA 0x268A370, 0x27520A0) starts
// matchmaking only once every member with a game connection has HasPreloadedAthena, which an absent one never sends:
// "Loading content" for ever. The builds' offline_ttl is 1800 seconds (12.61's to 13.20's ini), and a build that sends none
// kept its members for good. 🟡 So a member whose last XMPP connection closed is taken out after absenceGraceMs (its
// offline_ttl when that is shorter), long enough to start a crashed game again. One that gave no offline_ttl is told of as
// before until then, and leaves with MEMBER_LEFT: its build isn't known to read MEMBER_EXPIRED. (45ede2f2 took out a
// 30-second offline_ttl for every build that sends none: too short for a game's restart, and announced to builds that
// never asked for it.) The time starts again with every sign that the member's game still runs (accounts/tokens.js seen): a
// running game checks its token at least once a minute, in a match too (6.00 to 13.20 logs), so one that only lost its XMPP
// connection stays, up to its own offline_ttl.
//
// Parties are kept in the data folder (<data>/party/parties.json), as Epic's service kept them through its own restarts.
// A backend restart closes every XMPP connection, and the client, its XMPP back, rejoins the party it was in (12.00:
// POST .../parties/{id}/members/{own id}/join on the new connection, then MUC Party-{id}); with the party gone it got
// party_not_found and made a new one, so a restart split every party (the live backend's log, 2026-11-24 to 12-09: all 28
// party 404s followed a restart). A restored member has no connection (its XMPP went with the old backend): it is absent
// until its XMPP is back, for restoreGraceMs at most. One whose absence was over before the restart, whose account is gone, or
// who was last seen by a backend that stopped longer than absenceGraceMs ago is out at once. A member taken out for its
// absence may still rejoin the party while it stands, whatever its joinability.

const notificationType = (type) => `com.epicgames.social.party.notification.v0.${type}`;
// A ping's life (Epic's service let one stand an hour).
const pingTtlSeconds = 3600;
const defaultAbsenceGraceMs = 5 * 60_000;
const defaultRestoreGraceMs = 90_000;
// setTimeout runs a longer one at once.
const maxTimerMs = 2 ** 31 - 1;
// The captain's own copy of its party update, after the answer (PATCH parties/:partyId, below).
const captainCopyDelayMs = 1000;
// How often the kept parties say that the backend still runs (alive_at).
const aliveStampMs = 60_000;
// The most invites and pings that stand at once: far above an evening's, so that they can't grow without end.
const maxPartyInvites = 500;
const maxSentInvites = 200;
// The first exe read with INVITE_DECLINED and INVITE_CANCELLED: 9.41 (CL-7609292); 8.51's has neither.
const inviteDeclinedBuild = 7609292;
const maxSentPings = 200;
const maxSentIntentions = 50;
// The first exe with the intentions route (16.20, CL-15987165, has neither it nor its notifications); an older build gets the unknown route.
const intentionsBuild = 16163563;
// An invite's life in seconds, a day at most. The builds send none (8.30's request), so it is nearly always the default below.
const maxInviteTtl = 24 * 3600;
const defaultConfig = { type: "DEFAULT", joinability: "OPEN", discoverability: "ALL", sub_type: "default", max_size: 16,
  invite_ttl: 14400, join_confirmation: false, intention_ttl: 60 };
const configKeys = Object.keys(defaultConfig);

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// Meta is a flat map of strings (the client's urn:epic:...:<name>_<type> keys); anything else is dropped.
function cleanMeta(value) {
  const meta = {};
  if (!isObject(value)) return meta;
  for (const [key, item] of Object.entries(value)) {
    if (["__proto__", "prototype", "constructor"].includes(key)) continue;
    if (["string", "number", "boolean"].includes(typeof item)) meta[key] = String(item);
  }
  return meta;
}

function applyMeta(meta, { update, delete: removed }) {
  const updated = cleanMeta(update);
  const deleted = Array.isArray(removed) ? removed.filter((key) => typeof key === "string") : [];
  for (const key of deleted) delete meta[key];
  Object.assign(meta, updated);
  return { updated, deleted };
}

// The log line of a party or member update (CoreV2 #1247: a member stayed behind when the captain's client never sent the
// update its matchmaking starts on, and the log didn't say what an update held). Field names, and values only of the
// fields below (14.60's FFortPartyRepData, FFortPartyMatchmakingInfo and FFortPartyMemberRepData; 16.30's has the member's in LobbyState,
// CampaignInfo and PlatformData, found by name at any depth), and only a state, a playlist or
// a number: never an id, a name, a key or an address. The session's id is only "set" or "empty".
const loggedValues = new Set(["partystate", "matchmakingstate", "matchmakingresult", "playlistname", "playlistrevision", "buildid",
  "hotfixversion", "partyisjoinedinprogress", "allowjoininprogress", "athenasquadfill", "lobbyconnectionstarted",
  "gamereadiness", "haspreloadedathena", "location"]);
const loggedAsSet = new Set(["primarygamesessionid"]);
const maxLoggedFields = 40;
const plainValue = /^(?:-?\d{1,10}|[A-Za-z][A-Za-z0-9_]{0,63})$/;
const looksLikeId = /[0-9a-f]{16}|\d{11}/i;

function fieldName(key) {
  const name = key.replace(/^Default:/, "").replace(/^urn:epic:/, "");
  return /^[\w:.-]{1,64}$/.test(name) && !looksLikeId.test(name) ? name : "?";
}

function valuesOf(name, value, found = [], depth = 0) {
  const field = name.replace(/_[a-z]+$/i, "").toLowerCase();
  if (isObject(value)) {
    if (depth < 3) for (const [key, item] of Object.entries(value)) valuesOf(key, item, found, depth + 1);
    return found;
  }
  const text = String(value);
  if (loggedAsSet.has(field)) found.push(`${field} ${text ? "set" : "empty"}`);
  else if (loggedValues.has(field)) found.push(`${field} ${!text ? "empty" : plainValue.test(text) && !looksLikeId.test(text) ? text : "?"}`);
  else if (depth === 0 && text.startsWith("{")) {
    try {
      valuesOf(name, JSON.parse(text), found, depth);
    } catch { /* not JSON */ }
  }
  return found;
}

// null when nothing was sent.
export function describeUpdate({ what, leader, members, revision, sentRevision, config = [], updated, deleted }) {
  const list = (keys) => [...keys.slice(0, maxLoggedFields).map(fieldName), ...(keys.length > maxLoggedFields ? [`${keys.length - maxLoggedFields} more`] : [])].join(", ");
  const keys = Object.keys(updated);
  if (!keys.length && !deleted.length && !config.length) return null;
  const values = keys.flatMap((key) => valuesOf(fieldName(key), updated[key])).slice(0, maxLoggedFields);
  return `${what} update by ${leader ? "the leader" : "a member"} (party of ${members}), revision ${revision}${Number.isInteger(sentRevision) ? ` (sent ${sentRevision})` : ""}`
    + `${keys.length ? `; changed: ${list(keys)}` : ""}${deleted.length ? `; removed: ${list(deleted)}` : ""}${config.length ? `; config: ${list(config)}` : ""}`
    + `${values.length ? `; ${values.join(", ")}` : ""}`;
}

function cleanConfig(value, base = defaultConfig) {
  const config = { ...base };
  if (!isObject(value)) return config;
  for (const key of configKeys) {
    if (value[key] === undefined || typeof value[key] !== typeof defaultConfig[key]) continue;
    config[key] = value[key];
  }
  config.max_size = Math.min(16, Math.max(1, Math.trunc(config.max_size)));
  config.invite_ttl = Math.min(maxInviteTtl, Math.max(1, Math.trunc(config.invite_ttl)));
  return config;
}

function partyError(res, status, code, message, vars = []) {
  return sendError(res, status, `errors.com.epicgames.social.party.${code}`, message, vars);
}

// An invite stands until its expires_at (the party's invite_ttl): after that it is neither listed nor a way in.
const inviteStands = (invite) => !(Date.parse(invite.expires_at) <= Date.now());

// A party as kept: its namespace, former members and absences (since when a member has no XMPP connection, or the last sign of
// it since: that isn't kept elsewhere) too, which aren't part of its JSON.
const savedParty = (party, lastSeenOf) => ({ ...party, ns: party.ns, formerMembers: [...party.formerMembers],
  absences: Object.fromEntries([...party.absences].map(([accountId, since]) => [accountId, Math.max(since, lastSeenOf(accountId))])) });
function restoredParty(saved) {
  if (!isObject(saved) || typeof saved.id !== "string" || !Array.isArray(saved.members)) return null;
  const { ns, formerMembers, absences, ...party } = saved;
  Object.defineProperty(party, "ns", { value: typeof ns === "string" ? ns : "Fortnite", enumerable: false });
  Object.defineProperty(party, "formerMembers", { value: new Set(Array.isArray(formerMembers) ? formerMembers : []), enumerable: false });
  Object.defineProperty(party, "absences", { value: new Map(isObject(absences) ? Object.entries(absences).filter(([, at]) => Number.isFinite(at)) : []), enumerable: false });
  return party;
}

// dataDir: where the parties are kept (above); without it (the unit tests') they live in memory only.
export function createPartyStore(dataDir = null) {
  const parties = new Map(); // id -> party
  const pings = new Map(); // pinged account id -> [ping]
  const file = dataDir ? path.join(dataDir, "party", "parties.json") : null;
  let lastAlive = null; // when the backend that kept these parties was last running
  if (file) {
    let saved = null;
    try {
      saved = readJson(file);
    } catch {
      saved = null;
    }
    // A file from before alive_at was last written at the last party change.
    if (saved) lastAlive = Number.isFinite(saved.alive_at) ? saved.alive_at : fs.statSync(file).mtimeMs;
    for (const entry of Array.isArray(saved?.parties) ? saved.parties : []) {
      const party = restoredParty(entry);
      if (party) parties.set(party.id, party);
    }
    for (const ping of Array.isArray(saved?.pings) ? saved.pings : []) {
      if (isObject(ping) && typeof ping.sent_to === "string") pings.set(ping.sent_to, [...(pings.get(ping.sent_to) ?? []), ping]);
    }
  }
  // Invites and pings whose time is up go when the parties are kept.
  const writer = file ? createSnapshotWriter(file, () => {
    for (const party of parties.values()) if (Array.isArray(party.invites)) party.invites = party.invites.filter(inviteStands);
    return { alive_at: Date.now(), parties: [...parties.values()].map((party) => savedParty(party, store.lastSeenOf)), pings: [...pings.keys()].flatMap(livePings) };
  }) : null;
  if (writer) setInterval(() => { if (parties.size) writer.schedule(); }, aliveStampMs).unref();
  const livePings = (accountId) => {
    const live = (pings.get(accountId) ?? []).filter((ping) => Date.parse(ping.expires_at) > Date.now());
    if (live.length) pings.set(accountId, live);
    else pings.delete(accountId);
    return live;
  };
  const store = {
    parties,
    pings,
    lastAlive,
    // When a member's game last showed itself, 0 when it hasn't since the start (partyRoutes, from the token store).
    lastSeenOf: () => 0,
    // After a change: saved a moment later (dataDir).
    changed: () => writer?.schedule(),
    flush: () => writer?.flush(),
    pingsTo: livePings,
    pingsFrom: (pingerId) => [...pings.keys()].flatMap(livePings).filter((ping) => ping.sent_by === pingerId),
    pingFrom: (accountId, pingerId) => livePings(accountId).find((ping) => ping.sent_by === pingerId) ?? null,
    addPing: (ping) => pings.set(ping.sent_to, [...livePings(ping.sent_to).filter((entry) => entry.sent_by !== ping.sent_by), ping]),
    removePing: (accountId, pingerId) => {
      const left = livePings(accountId).filter((ping) => ping.sent_by !== pingerId);
      if (left.length) pings.set(accountId, left);
      else pings.delete(accountId);
    },
    get: (id) => parties.get(id) ?? null,
    of: (accountId) => [...parties.values()].find((party) => party.members.some((member) => member.account_id === accountId)) ?? null,
    invitesFrom: (accountId) => [...parties.values()].flatMap((party) => party.invites.filter((invite) => invite.sent_by === accountId && inviteStands(invite))),
    invitesTo: (accountId) => [...parties.values()].flatMap((party) => party.invites.filter((invite) => invite.sent_to === accountId && inviteStands(invite)))
  };
  return store;
}

export function partyRoutes({ tokens, accounts, xmpp, vivox, parties = createPartyStore(),
  partyAbsenceGraceMs = defaultAbsenceGraceMs, partyRestoreGraceMs = defaultRestoreGraceMs }) {
  const router = express.Router();
  const base = "/party/api/v1/:namespace";
  const now = () => new Date().toISOString();
  const displayName = (accountId) => accounts?.get?.(accountId)?.displayName ?? accountId;
  const captainOf = (party) => party.members.find((member) => member.role === "CAPTAIN");
  // Offline expiry (above): "<party id> <account id>" -> its timer.
  const expiries = new Map();
  // "<party id> <account id>" of the members taken out for their absence: they may rejoin.
  const lostMembers = new Set();
  const expiryKey = (party, accountId) => `${party.id} ${accountId}`;
  const cancelExpiry = (party, accountId) => {
    clearTimeout(expiries.get(expiryKey(party, accountId)));
    expiries.delete(expiryKey(party, accountId));
  };
  const memberOf = (party, accountId) => party.members.find((member) => member.account_id === accountId);

  function notify(party, type, payload, recipients = party.members.map((member) => member.account_id)) {
    const body = { type: notificationType(type), sent: now(), ns: party.ns, party_id: party.id, ...payload };
    for (const accountId of new Set(recipients)) xmpp?.notifyRaw?.(accountId, body);
  }

  // A party's revision counts its captain's updates alone. The client learns it from PARTY_UPDATED, sends the one it has with an
  // update, has that plus 1 once the update succeeded, and drops a PARTY_UPDATED that is no newer (14.60 CL-14786821: OnPartyUpdated
  // 0xFFFF800974898B50, SendPartyConfigUpdate 0xFFFF8009748BDF40, OnUpdatePartyComplete 0xFFFF8009748A0570; 8.51 0xFFFF8008A57099A0,
  // 0xFFFF8008A570F390). The handlers of a join, a leave and a new captain (8.51 and 14.60) and of a member's connection (14.60) are
  // given no revision, so those changes mustn't count: the captain's game would be behind.
  function touched(party) {
    party.updated_at = now();
  }

  function logUpdate(party, accountId, what, revision, body, changes) {
    const line = describeUpdate({ what, leader: captainOf(party)?.account_id === accountId, members: party.members.length, revision,
      sentRevision: body?.revision, ...changes });
    if (line) log("Party", line);
  }

  // The build an invite was sent from, which its receiver's is too. Not kept over a restart.
  const inviteBuilds = new WeakMap();

  // Takes back the invites a member who goes had open, or all of a party that is gone: INVITE_CANCELLED to each one invited, whose
  // client drops that inviter's invites to the party (15.10 CL-15014719 OnPartyInviteCancelled 0x130293E, for the invitee alone).
  // 🟡 When Epic's service sent it isn't known: the client has no request that takes an invite back, so its going is the best guess.
  function cancelInvites(party, inviter) {
    const cancelled = party.invites.filter((invite) => (inviter === null || invite.sent_by === inviter) && inviteStands(invite));
    party.invites = party.invites.filter((invite) => !cancelled.includes(invite));
    for (const invite of cancelled) {
      if (Number(inviteBuilds.get(invite) ?? currentBuild()) >= inviteDeclinedBuild) notify(party, "INVITE_CANCELLED", inviteNotice(invite), [invite.sent_to]);
    }
  }

  // Takes a member out: the others (and the member) hear why; the first one left who is there becomes captain if the captain went,
  // and a party nobody is in is gone.
  function removeMember(party, member, type) {
    cancelExpiry(party, member.account_id);
    const recipients = party.members.map((entry) => entry.account_id);
    party.members = party.members.filter((entry) => entry !== member);
    // Kicked: no longer one of those INVITE_AND_FORMER lets back in.
    if (type === "MEMBER_KICKED") party.formerMembers.delete(member.account_id);
    else party.formerMembers.add(member.account_id);
    party.absences.delete(member.account_id);
    touched(party);
    notify(party, type, { account_id: member.account_id, revision: party.revision, member_state_updated: {} }, recipients);
    cancelInvites(party, party.members.length ? member.account_id : null);
    if (!party.members.length) {
      parties.parties.delete(party.id);
      for (const key of lostMembers) if (key.startsWith(`${party.id} `)) lostMembers.delete(key);
      return;
    }
    if (member.role === "CAPTAIN") {
      const next = party.members.find((entry) => !party.absences.has(entry.account_id)) ?? party.members[0];
      next.role = "CAPTAIN";
      touched(party);
      notify(party, "MEMBER_NEW_CAPTAIN", { account_id: next.account_id, revision: party.revision, member_state_updated: {} });
    }
  }

  function newMember(accountId, joinInfo) {
    const at = now();
    const connection = isObject(joinInfo?.connection) ? joinInfo.connection : {};
    return {
      account_id: accountId,
      meta: cleanMeta(joinInfo?.meta),
      connections: [{
        id: typeof connection.id === "string" ? connection.id : "",
        connected_at: at,
        updated_at: at,
        yield_leadership: connection.yield_leadership === true,
        meta: cleanMeta(connection.meta),
        ...(Number.isInteger(connection.offline_ttl) && connection.offline_ttl >= 0 ? { offline_ttl: connection.offline_ttl } : {})
      }],
      revision: 0,
      updated_at: at,
      joined_at: at,
      role: "MEMBER"
    };
  }

  function joinedNotice(party, member) {
    return {
      account_id: member.account_id,
      account_dn: member.meta["urn:epic:member:dn_s"] ?? displayName(member.account_id),
      connection: member.connections[0],
      revision: party.revision,
      member_state_updated: member.meta,
      joined_at: member.joined_at,
      updated_at: member.updated_at
    };
  }

  // The party and, for member routes, the member, or the error the service gave.
  function findParty(req, res, next) {
    const party = parties.get(req.params.partyId);
    if (!party) return partyError(res, 404, "party_not_found", `Sorry, we couldn't find a party by id ${req.params.partyId}`, [req.params.partyId]);
    req.party = party;
    next();
  }
  const own = (req, res, next) => (req.session.accountId === req.params.accountId ? next()
    : partyError(res, 403, "not_authorized", "This token cannot act for that account"));
  const inParty = (req, res, next) => (memberOf(req.party, req.session.accountId) ? next()
    : partyError(res, 403, "not_a_member", `${req.session.accountId} is not a member of party ${req.party.id}`, [req.session.accountId]));
  const captain = (req, res, next) => (captainOf(req.party)?.account_id === req.session.accountId ? next()
    : partyError(res, 403, "not_leader", `${req.session.accountId} is not the captain of party ${req.party.id}`, [req.session.accountId]));
  const auth = requireAuth(tokens);
  // Invites and pings go to accounts there are.
  const isAccount = (accountId) => !accounts?.get || Boolean(accounts.get(accountId));
  const noAccount = (res, accountId) => sendError(res, 404, "errors.com.epicgames.account.account_not_found", `Sorry, we couldn't find an account for ${accountId}`);
  // 🟡 The limits' error code is Core's: Epic's isn't in the client.
  const tooMany = (res, what) => partyError(res, 429, "too_many_requests", `Too many ${what} are waiting for an answer`);
  const pingFits = (from, to) => Boolean(parties.pingFrom(to, from)) || parties.pingsFrom(from).length < maxSentPings;

  // Every request but a GET may change a party or ping: kept once it is answered.
  router.use(base, (req, res, next) => {
    if (req.method !== "GET") res.on("finish", () => parties.changed?.());
    next();
  });

  router.get(`${base}/user/:accountId`, auth, own, (req, res) => {
    const party = parties.of(req.params.accountId);
    res.json({ current: party ? [party] : [], pending: [], invites: parties.invitesTo(req.params.accountId),
      pings: parties.pingsTo(req.params.accountId) });
  });

  // 10.20's (CL-8456527) PartyUserNotifications PeekCounters: GET /api/v1/{namespace}/user/{accountId}/notifications/
  // undelivered/count (0x43BD50), read as FCountResponse {invites, pings} (0x4260C0: both required), the user's waiting
  // invites and pings.
  router.get(`${base}/user/:accountId/notifications/undelivered/count`, auth, own, (req, res) => {
    res.json({ invites: parties.invitesTo(req.params.accountId).length, pings: parties.pingsTo(req.params.accountId).length });
  });

  router.post(`${base}/parties`, auth, (req, res) => {
    const accountId = req.session.accountId;
    const body = isObject(req.body) ? req.body : {};
    // One party per player: making a new one leaves the old (Epic's answered user_has_party; the client then left it).
    const previous = parties.of(accountId);
    if (previous) removeMember(previous, memberOf(previous, accountId), "MEMBER_LEFT");
    const at = now();
    const member = newMember(accountId, body.join_info);
    member.role = "CAPTAIN";
    const party = {
      id: crypto.randomUUID().replace(/-/g, ""),
      created_at: at,
      updated_at: at,
      config: cleanConfig(body.config),
      members: [member],
      applicants: [],
      meta: cleanMeta(body.meta),
      invites: [],
      revision: 0,
      intentions: []
    };
    Object.defineProperty(party, "ns", { value: req.params.namespace, enumerable: false });
    // Who has left, been kicked or expired: INVITE_AND_FORMER's former members (joinParty).
    Object.defineProperty(party, "formerMembers", { value: new Set(), enumerable: false });
    Object.defineProperty(party, "absences", { value: new Map(), enumerable: false });
    parties.parties.set(party.id, party);
    res.json(party);
  });

  router.get(`${base}/parties/:partyId`, auth, findParty, (req, res) => res.json(req.party));

  // The captain's change to the party: its config and meta (PARTY_UPDATED to everyone in it). The captain's own copy must not be read
  // before the answer: OnPartyUpdated ends with ClearDirty on all the party's data, so what the captain changed since and hasn't sent
  // yet, as a queue started meanwhile, never reached the party and its members stayed in the lobby (CoreV2 #1247). It goes out
  // captainCopyDelayMs after the answer, with the revision the captain's game has by then, so 8.51 and 14.60 drop it: their answer sets
  // the config and fires ConfigChanged itself. Only the party data's DataReceived comes from OnPartyUpdated alone, so a build that
  // doesn't drop the copy still gets it. 🟡 The delay is Core's.
  router.patch(`${base}/parties/:partyId`, auth, findParty, captain, (req, res) => {
    const party = req.party;
    const body = isObject(req.body) ? req.body : {};
    party.config = cleanConfig(body.config, party.config);
    const { updated, deleted } = applyMeta(party.meta, isObject(body.meta) ? body.meta : {});
    party.revision += 1;
    touched(party);
    logUpdate(party, req.session.accountId, "Party", party.revision, body,
      { updated, deleted, config: isObject(body.config) ? configKeys.filter((key) => key in body.config) : [] });
    const captainId = req.session.accountId;
    const notice = {
      captain_id: captainOf(party)?.account_id,
      party_state_updated: updated,
      party_state_removed: deleted,
      party_state_overrode: {},
      party_privacy_type: party.config.joinability,
      party_type: party.config.type,
      party_sub_type: party.config.sub_type,
      max_number_of_members: party.config.max_size,
      invite_ttl_seconds: party.config.invite_ttl,
      created_at: party.created_at,
      updated_at: party.updated_at,
      revision: party.revision
    };
    notify(party, "PARTY_UPDATED", notice, party.members.map((member) => member.account_id).filter((accountId) => accountId !== captainId));
    const copy = { ...notice, revision: Number.isInteger(body.revision) ? body.revision + 1 : party.revision };
    res.on("finish", () => setTimeout(() => {
      if (parties.get(party.id) === party && captainOf(party)?.account_id === captainId) notify(party, "PARTY_UPDATED", copy, [captainId]);
    }, captainCopyDelayMs).unref?.());
    res.status(204).end();
  });

  // A member's own state (outfit, readiness, ...): MEMBER_STATE_UPDATED to everyone in the party.
  router.patch(`${base}/parties/:partyId/members/:accountId/meta`, auth, own, findParty, inParty, (req, res) => {
    const party = req.party;
    const member = memberOf(party, req.params.accountId);
    const { updated, deleted } = applyMeta(member.meta, isObject(req.body) ? req.body : {});
    member.revision += 1;
    member.updated_at = now();
    touched(party);
    logUpdate(party, member.account_id, "Member", member.revision, req.body, { updated, deleted });
    notify(party, "MEMBER_STATE_UPDATED", {
      account_id: member.account_id,
      account_dn: member.meta["urn:epic:member:dn_s"] ?? displayName(member.account_id),
      member_state_updated: updated,
      member_state_removed: deleted,
      joined_at: member.joined_at,
      updated_at: member.updated_at,
      revision: member.revision
    });
    res.status(204).end();
  });

  // A member's connection gone: MEMBER_DISCONNECTED to everyone in the party, and the member's expiry when the connection
  // gave an offline_ttl (above).
  function disconnectMember(party, member, connection, patch) {
    const at = now();
    if (connection) {
      if (patch) applyMeta(connection.meta, patch);
      connection.disconnected_at = at;
      connection.updated_at = at;
    }
    member.revision += 1;
    member.updated_at = at;
    touched(party);
    notify(party, "MEMBER_DISCONNECTED", {
      account_id: member.account_id,
      account_dn: member.meta["urn:epic:member:dn_s"] ?? displayName(member.account_id),
      connection,
      member_state_updated: {},
      joined_at: member.joined_at,
      updated_at: member.updated_at,
      revision: party.revision
    });
    const ttl = connection?.offline_ttl;
    if (Number.isInteger(ttl)) scheduleExpiry(party, member.account_id, ttl * 1000);
  }

  // The member taken out in delayMs if it is still absent or all its connections are still disconnected then.
  function scheduleExpiry(party, accountId, delayMs) {
    cancelExpiry(party, accountId);
    const wait = Math.min(Math.max(0, delayMs), maxTimerMs);
    const timer = setTimeout(() => {
      if (wait < delayMs) return scheduleExpiry(party, accountId, delayMs - wait);
      expiries.delete(expiryKey(party, accountId));
      const current = parties.get(party.id);
      const still = current && memberOf(current, accountId);
      // Seen since it lost its connection: absent from then.
      if (still && current.absences.has(accountId) && lastSeenOf(accountId) > current.absences.get(accountId) && absenceLeft(current, still) > 0) {
        scheduleExpiry(current, accountId, absenceLeft(current, still));
      } else if (still && (current.absences.has(accountId) || still.connections.every((entry) => entry.disconnected_at))) {
        removeAbsent(current, still);
        parties.changed?.();
      }
    }, wait);
    timer.unref?.();
    expiries.set(expiryKey(party, accountId), timer);
  }

  const expiringOf = (member) => member.connections.find((entry) => Number.isInteger(entry.offline_ttl));
  function removeAbsent(party, member) {
    removeMember(party, member, expiringOf(member) ? "MEMBER_EXPIRED" : "MEMBER_LEFT");
    if (party.members.length) lostMembers.add(expiryKey(party, member.account_id));
  }
  const lastSeenOf = (accountId) => tokens?.lastSeen?.(accountId) ?? 0;
  parties.lastSeenOf = lastSeenOf;
  // What is left of an absent member's time: absenceGraceMs from the last sign of it, or its connection's offline_ttl when that
  // ends sooner.
  function absenceLeft(party, member) {
    const expiring = expiringOf(member);
    const expires = expiring ? Date.parse(expiring.disconnected_at) + expiring.offline_ttl * 1000 : NaN;
    const over = Math.max(party.absences.get(member.account_id), lastSeenOf(member.account_id)) + partyAbsenceGraceMs;
    return (Number.isFinite(expires) ? Math.min(over, expires) : over) - Date.now();
  }

  // A member's connection back: MEMBER_CONNECTED to everyone in the party, its expiry off.
  function reconnectMember(party, member, connections) {
    cancelExpiry(party, member.account_id);
    party.absences.delete(member.account_id);
    member.connections = connections;
    member.revision += 1;
    member.updated_at = now();
    touched(party);
    notify(party, "MEMBER_CONNECTED", joinedNotice(party, member));
  }

  // The client's own report of a lost connection (Disconnect, above).
  router.post(`${base}/parties/:partyId/members/:accountId/disconnect`, auth, own, findParty, inParty, (req, res) => {
    const party = req.party;
    const member = memberOf(party, req.params.accountId);
    const body = isObject(req.body) ? req.body : {};
    const connection = member.connections.find((entry) => typeof body.id === "string" && entry.id === body.id) ?? member.connections[0];
    disconnectMember(party, member, connection, body);
    res.status(204).end();
  });

  // The member's XMPP connection, which its party connection is (offline expiry and absence, above): the account's last XMPP
  // connection closing makes it absent and disconnects its connection that gave an offline_ttl, and its XMPP login before the
  // expiry connects it again.
  xmpp?.watchOnline?.((accountId) => {
    const party = parties.of(accountId);
    const member = party && memberOf(party, accountId);
    if (!member) return;
    const expiring = expiringOf(member);
    if (!xmpp.isOnline(accountId)) {
      if (!party.absences.has(accountId)) party.absences.set(accountId, Date.now());
      if (expiring && !expiring.disconnected_at) disconnectMember(party, member, expiring);
      scheduleExpiry(party, accountId, absenceLeft(party, member));
    } else if (!expiring) {
      party.absences.delete(accountId);
      cancelExpiry(party, accountId);
    } else if (expiring.disconnected_at && expiries.has(expiryKey(party, accountId))) {
      const { disconnected_at: _, ...connected } = expiring;
      reconnectMember(party, member, member.connections.map((entry) => (entry === expiring ? { ...connected, updated_at: now() } : entry)));
    }
    parties.changed?.();
  });

  // Parties kept from before a restart (above). A file from before the absences has them as disconnected_at, if at all.
  const startedAt = Date.now();
  for (const party of [...parties.parties.values()]) {
    for (const member of [...party.members]) {
      const id = member.account_id;
      if (xmpp?.isOnline?.(id)) continue;
      if (!Array.isArray(member.connections)) member.connections = [];
      const expiring = expiringOf(member);
      let since = party.absences.get(id) ?? Date.parse(expiring?.disconnected_at);
      if (!Number.isFinite(since)) since = startedAt - (parties.lastAlive ?? startedAt) > partyAbsenceGraceMs ? parties.lastAlive : startedAt;
      party.absences.set(id, since);
      if (absenceLeft(party, member) <= 0 || (accounts?.get && !accounts.get(id))) {
        removeAbsent(party, member);
        continue;
      }
      if (expiring && !expiring.disconnected_at) disconnectMember(party, member, expiring);
      scheduleExpiry(party, id, Math.min(absenceLeft(party, member), partyRestoreGraceMs));
    }
  }
  parties.changed?.();

  // Leaving (one's own account) or a kick (the captain, another member's).
  router.delete(`${base}/parties/:partyId/members/:accountId`, auth, findParty, inParty, (req, res) => {
    const party = req.party;
    const member = memberOf(party, req.params.accountId);
    if (!member) return partyError(res, 404, "member_not_found", `${req.params.accountId} is not in party ${party.id}`, [req.params.accountId]);
    const self = req.params.accountId === req.session.accountId;
    if (!self && captainOf(party)?.account_id !== req.session.accountId) {
      return partyError(res, 403, "not_leader", `${req.session.accountId} is not the captain of party ${party.id}`, [req.session.accountId]);
    }
    removeMember(party, member, self ? "MEMBER_LEFT" : "MEMBER_KICKED");
    res.status(204).end();
  });

  // The token's account joins the party (its join info: connection and meta), or the service's refusal. A ping from one of
  // its members lets the one pinged in as an invite does.
  function joinParty(res, party, accountId, joinInfo, pinged = false) {
    if (!memberOf(party, accountId)) {
      const invited = pinged || lostMembers.has(expiryKey(party, accountId)) || party.invites.some((invite) => invite.sent_to === accountId && inviteStands(invite));
      // The config's joinability (12.00 reads and writes OPEN, INVITE_ONLY and INVITE_AND_FORMER, 0xFFFF80088F227990 and
      // 0xFFFF80088F1F2F80): INVITE_AND_FORMER also lets in anyone who was in the party before.
      const former = party.config.joinability === "INVITE_AND_FORMER" && party.formerMembers.has(accountId);
      if ((party.config.joinability === "INVITE_ONLY" || party.config.joinability === "INVITE_AND_FORMER") && !invited && !former) {
        return partyError(res, 403, "party_join_forbidden", `${accountId} isn't invited to party ${party.id}`, [accountId, party.id]);
      }
      if (party.members.length >= party.config.max_size) {
        return partyError(res, 409, "party_is_full", `Party ${party.id} is full`, [party.id]);
      }
      const previous = parties.of(accountId);
      if (previous) removeMember(previous, memberOf(previous, accountId), "MEMBER_LEFT");
      const member = newMember(accountId, joinInfo);
      party.members.push(member);
      lostMembers.delete(expiryKey(party, accountId));
      party.invites = party.invites.filter((invite) => invite.sent_to !== accountId);
      touched(party);
      notify(party, "MEMBER_JOINED", joinedNotice(party, member));
    } else {
      // A member back after a disconnect (above) joins again on its new connection: MEMBER_CONNECTED. So does one whose new
      // connection (a restarted game's new XMPP address) arrives while the old one still looks connected, as on a build that
      // gives no offline_ttl: kept, the old connection stayed the member's and its game said voice chat was active on
      // another device (Core-Backend #575).
      const member = memberOf(party, accountId);
      const joining = joinInfo?.connection?.id;
      if (member.connections.some((connection) => connection.disconnected_at)
        || (typeof joining === "string" && joining && !member.connections.some((connection) => connection.id === joining))) {
        reconnectMember(party, member, newMember(accountId, joinInfo).connections);
      }
    }
    return res.json({ status: "JOINED", party_id: party.id });
  }

  // The joiner is the token's account. 8.30's JoinParty puts the account whose party it joins through in the URL
  // (its JoinInfo's SourceUserId: .../members/<the inviter or friend>/join, Core-Backend #416), so the URL's account
  // only has to be the joiner or someone already in the party.
  router.post(`${base}/parties/:partyId/members/:accountId/join`, auth, findParty, (req, res) => {
    if (req.params.accountId !== req.session.accountId && !memberOf(req.party, req.params.accountId)) {
      return partyError(res, 403, "not_authorized", "This token cannot act for that account");
    }
    return joinParty(res, req.party, req.session.accountId, req.body);
  });

  // The two accounts of a ping route: the token's and the other, or null when the token is neither.
  const pingPair = (req) => {
    const { accountId, fromAccountId } = req.params;
    const self = req.session.accountId;
    if (self === fromAccountId) return { self, other: accountId };
    if (self === accountId) return { self, other: fromAccountId };
    return null;
  };

  // An intention's other account gets the notice; the requester is the token's account.
  const intentions = new Map(); // "requestee requester" -> {intention, timer}
  function endIntention(namespace, key, type) {
    const held = intentions.get(key);
    if (!held) return;
    clearTimeout(held.timer);
    intentions.delete(key);
    if (type) xmpp?.notifyRaw?.(held.intention.requestee_id, { type: notificationType(type), sent: now(), ns: namespace, ...held.intention });
  }

  const intentionsServed = (req, res, next) => (Number(getBuild(req)) >= intentionsBuild ? next() : next("route"));
  router.post(`${base}/members/:accountId/intentions/:fromAccountId`, intentionsServed, auth, (req, res) => {
    const { namespace } = req.params;
    const pair = pingPair(req);
    const accountId = pair?.other;
    const fromAccountId = pair?.self;
    if (!pair || accountId === fromAccountId) return partyError(res, 403, "not_authorized", "This token cannot act for that account");
    if (!isAccount(accountId)) return noAccount(res, accountId);
    const party = parties.of(accountId);
    if (!party) return partyError(res, 404, "user_has_no_party", `${accountId} has no party to join`, [accountId]);
    const key = `${accountId} ${fromAccountId}`;
    if (!intentions.has(key) && [...intentions.values()].filter(({ intention }) => intention.requester_id === fromAccountId).length >= maxSentIntentions) return tooMany(res, "requests to join");
    endIntention(namespace, key);
    const ttlMs = Math.min(Math.max(Number(party.config.intention_ttl) || defaultConfig.intention_ttl, 1) * 1000, maxTimerMs);
    const at = new Date();
    const meta = cleanMeta(req.body?.meta ?? req.body);
    const own = parties.of(fromAccountId);
    const platform = own ? memberOf(own, fromAccountId).connections.at(-1)?.meta?.["urn:epic:conn:platform_s"] ?? "" : "";
    const intention = { requester_id: fromAccountId, requester_dn: displayName(fromAccountId), requester_pl: platform, requester_pl_dn: displayName(fromAccountId),
      requestee_id: accountId, meta, sent_at: at.toISOString(), expires_at: new Date(at.getTime() + ttlMs).toISOString() };
    const timer = setTimeout(() => endIntention(namespace, key, "INTENTION_EXPIRED"), ttlMs);
    timer.unref?.();
    intentions.set(key, { intention, timer });
    xmpp?.notifyRaw?.(accountId, { type: notificationType("INITIAL_INTENTION"), sent: intention.sent_at, ns: namespace, party_id: party.id, ...intention });
    res.json(intention);
  });

  function sendPing(namespace, from, to, body) {
    const at = new Date();
    const ping = {
      sent_by: from,
      sent_to: to,
      sent_at: at.toISOString(),
      expires_at: new Date(at.getTime() + pingTtlSeconds * 1000).toISOString(),
      meta: cleanMeta(body?.meta ?? body)
    };
    parties.addPing(ping);
    xmpp?.notifyRaw?.(ping.sent_to, { type: notificationType("PING"), sent: ping.sent_at, ns: namespace,
      pinger_id: ping.sent_by, pinger_dn: displayName(ping.sent_by), expires: ping.expires_at, meta: ping.meta });
    return ping;
  }

  // A ping: the token's account asks the other to join its party (PING to the one pinged).
  router.post(`${base}/user/:accountId/pings/:fromAccountId`, auth, (req, res) => {
    const pair = pingPair(req);
    if (!pair || pair.self === pair.other) return partyError(res, 403, "not_authorized", "This token cannot act for that account");
    if (!isAccount(pair.other)) return noAccount(res, pair.other);
    if (!pingFits(pair.self, pair.other)) return tooMany(res, "pings");
    res.json(sendPing(req.params.namespace, pair.self, pair.other, req.body));
  });

  // A ping taken back by its pinger, or dismissed by the one pinged.
  router.delete(`${base}/user/:accountId/pings/:fromAccountId`, auth, (req, res) => {
    const pair = pingPair(req);
    if (!pair) return partyError(res, 403, "not_authorized", "This token cannot act for that account");
    parties.removePing(req.params.accountId, req.params.fromAccountId);
    parties.removePing(req.params.fromAccountId, req.params.accountId);
    res.status(204).end();
  });

  // GetPingerParties (PartyPings; its URL is in 9.40 CL-7315705's and 9.41 CL-7609292's exes, not 9.00's; 9.10-9.30 not
  // checked). QueryPartyJoinabilityByPing, as the one pinged accepts the ping or invite, asks
  // GET .../user/{accountId}/pings/{fromAccountId}/parties with its local user as accountId and the pinger as
  // fromAccountId (9.41 IDB, image base 0xffff800985030000: request 0xFFFF80098543F8E0, task 0xFFFF8009855B0200, its
  // +144 and +360). The answer is a JSON array of parties (FJsonValue TryGetArray, 0xFFFF8009853EC680), each read like
  // GET .../parties/{id}'s; the client picks the one whose urn:epic:cfg:party-type-id meta is its party type (0xFFFF8009855B8D90), else fails the join.
  // Only the one pinged, with a live ping from the pinger, is answered; 🟡 the error codes are Core's choice.
  router.get(`${base}/user/:accountId/pings/:fromAccountId/parties`, auth, own, (req, res) => {
    const { accountId, fromAccountId } = req.params;
    if (!parties.pingFrom(accountId, fromAccountId)) {
      return partyError(res, 404, "ping_not_found", `Sorry, we couldn't find a ping from ${fromAccountId} to ${accountId}`, [fromAccountId, accountId]);
    }
    const party = parties.of(fromAccountId);
    res.json(party ? [party] : []);
  });

  // Joining from a ping: the token's account joins the other's party, whoever pinged whom.
  router.post(`${base}/user/:accountId/pings/:fromAccountId/join`, auth, (req, res) => {
    const pair = pingPair(req);
    if (!pair || pair.self === pair.other) return partyError(res, 403, "not_authorized", "This token cannot act for that account");
    const party = parties.of(pair.other);
    if (!party) return partyError(res, 404, "user_has_no_party", `${pair.other} has no party to join`, [pair.other]);
    const pinged = Boolean(parties.pingFrom(pair.self, pair.other));
    parties.removePing(req.params.accountId, req.params.fromAccountId);
    parties.removePing(req.params.fromAccountId, req.params.accountId);
    return joinParty(res, party, pair.self, req.body, pinged);
  });

  router.post(`${base}/parties/:partyId/members/:accountId/promote`, auth, findParty, captain, (req, res) => {
    const party = req.party;
    const next = memberOf(party, req.params.accountId);
    if (!next) return partyError(res, 404, "member_not_found", `${req.params.accountId} is not in party ${party.id}`, [req.params.accountId]);
    for (const member of party.members) member.role = member === next ? "CAPTAIN" : "MEMBER";
    touched(party);
    notify(party, "MEMBER_NEW_CAPTAIN", { account_id: next.account_id, revision: party.revision, member_state_updated: {} });
    res.status(204).end();
  });

  // Join confirmation is off in the config Core keeps (join_confirmation false), so nobody waits to be confirmed.
  for (const action of ["confirm", "reject"]) {
    router.post(`${base}/parties/:partyId/members/:accountId/${action}`, auth, findParty, captain, (req, res) => res.status(204).end());
  }

  const inviteNotice = (invite) => ({
    inviter_id: invite.sent_by,
    inviter_dn: displayName(invite.sent_by),
    invitee_id: invite.sent_to,
    meta: invite.meta,
    sent_at: invite.sent_at,
    updated_at: invite.updated_at,
    expires_at: invite.expires_at
  });

  // The inviter hears of it as INVITE_DECLINED: their client has no other sign of the answer (15.10 CL-15014719 0x13012D0
  // OnPartyInviteDeclined, for the user who is the inviter alone: the invite's response, denied). It is in 9.41's exe and later
  // ones', not in 8.51's (🟡 9.00 to 9.40 weren't looked at).
  function declineInvites(req, declined) {
    const { party } = req;
    const invites = party.invites.filter((invite) => declined(invite) && inviteStands(invite));
    party.invites = party.invites.filter((invite) => !declined(invite));
    if (Number(getBuild(req)) >= inviteDeclinedBuild) for (const invite of invites) notify(party, "INVITE_DECLINED", inviteNotice(invite), [invite.sent_by]);
  }

  router.post(`${base}/parties/:partyId/invites/:accountId`, auth, findParty, inParty, (req, res) => {
    const party = req.party;
    if (!isAccount(req.params.accountId)) return noAccount(res, req.params.accountId);
    party.invites = party.invites.filter(inviteStands);
    if (!party.invites.some((entry) => entry.sent_to === req.params.accountId)
      && (party.invites.length >= maxPartyInvites || parties.invitesFrom(req.session.accountId).length >= maxSentInvites)) return tooMany(res, "invites");
    const at = new Date();
    const invite = {
      party_id: party.id,
      sent_by: req.session.accountId,
      meta: cleanMeta(req.body),
      sent_to: req.params.accountId,
      sent_at: at.toISOString(),
      updated_at: at.toISOString(),
      expires_at: new Date(at.getTime() + party.config.invite_ttl * 1000).toISOString(),
      status: "SENT"
    };
    party.invites = party.invites.filter((entry) => entry.sent_to !== invite.sent_to);
    party.invites.push(invite);
    inviteBuilds.set(invite, getBuild(req));
    notify(party, "INITIAL_INVITE", { ...inviteNotice(invite), friends_ids: [], members_count: party.members.length }, [invite.sent_to]);
    // 11.11 (CL-10082788) sends its invite and ping as one request, this one with ?sendPing=true (bSendCombinedInvitesAndPings, true
    // in its DefaultEngine.ini; the exe's "sendPing", new beside 11.10's).
    if (String(req.query.sendPing).toLowerCase() === "true" && pingFits(invite.sent_by, invite.sent_to)) sendPing(req.params.namespace, invite.sent_by, invite.sent_to, req.body);
    res.status(204).end();
  });

  const voiceServed = (req, res, next) => (vivox?.servesBuild(getBuild(req)) ? next() : next("route"));
  router.post(`${base}/parties/:partyId/members/:accountId/conferences/connection`, voiceServed, auth, own, findParty, inParty, (req, res) => {
    const { issuer, domain } = vivox.keys;
    const player = `${issuer}.${req.params.accountId}`;
    const channel = `confctl-g-${issuer}.p-${req.party.id}`;
    const token = vivox.keys.mint({ action: "join", player, channel });
    vivox.say(`party service join token for ${req.params.accountId}, party ${req.party.id} (build ${getBuild(req)}): ${describeToken(token)}`);
    res.json({ providers: { vivox: { authorization_token: token, channel_uri: channelUri(channel, domain), user_uri: accountUri(player, domain) } } });
  });

  router.post(`${base}/parties/:partyId/invites/:accountId/decline`, auth, own, findParty, (req, res) => {
    declineInvites(req, (invite) => invite.sent_to === req.params.accountId);
    res.status(204).end();
  });

  // 12.30's DeclineSingleInvite (Core-Backend #564): /api/v1/{namespace}/parties/{partyId}/invites/{accountId}/{fromAccountId}/decline
  // (12.30's exe, beside SendInvite's URL) declines only the invite fromAccountId sent; DeclineInvite above declines them all.
  router.post(`${base}/parties/:partyId/invites/:accountId/:fromAccountId/decline`, auth, own, findParty, (req, res) => {
    declineInvites(req, (invite) => invite.sent_to === req.params.accountId && invite.sent_by === req.params.fromAccountId);
    res.status(204).end();
  });

  return router;
}
