import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { assignmentBucket, bucketKey, bucketMatches, canStartMatch, createMatchmaker, customScopeOf, estimatedWaitSec, fillSquadReservationBuild, assignedSquads, formTeams, isPartyOnlyBucket, namesPlaylist, parseBucket, playlistTeamsOf, queuedPlayersFor, recentWaitMs, serverRegion, showsMatchStart, withRegion } from "../src/matchmaking/service.js";
import { regionGroup, regionList, regionMembers, regionOf, regionsOverlap, servedRegions } from "../src/matchmaking/regions.js";
import { ltms } from "../src/events/ltms.js";
import { rejoinSilenceMs } from "../src/matchmaking/sessions.js";
import { certUserAgent, dedicatedServerToken, del, get, openTunnel, post, send, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";
import { recentLogs } from "../src/log.js";
import { ticketParty } from "../src/services/matchmaking/ticket.js";

// The game client's MatchmakingServiceClient (1.9) as the state machine it is, to check the order of what the service
// sends it. Connecting is taken only in ConnectingToService (0x3BEB160); Waiting in ConnectingToService or QueueFull,
// to WaitingForParty, and in WaitingForParty (0x3BEC3E0); Queued for its own ticket in WaitingForParty or InQueue, to
// InQueue (0x3BEB5E0); SessionAssignment in InQueue, InReadyCheck or InSessionAssignment, to InSessionAssignment
// (0x3BEBEA0); Play only in InSessionAssignment (0x3BEB380). A close with 1000 in InSessionAssignment once Play named a
// session is Finished, and the client joins that session (0x3BEC600). Anything else is an error: out of turn, the
// client's MMS error 6, which the lobby shows as "Issue communicating with Matchmaking Service." (0x753C50).
// Resolves with {state, sessionId, error, seen: the message names and states}.
async function clientFlow(connection, ticketId) {
  let state = "ConnectingToService";
  let sessionId = null;
  const seen = [];
  const accepts = {
    Connecting: { ConnectingToService: "ConnectingToService" },
    Waiting: { ConnectingToService: "WaitingForParty", QueueFull: "WaitingForParty", WaitingForParty: "WaitingForParty" },
    Queued: { WaitingForParty: "InQueue", InQueue: "InQueue" },
    SessionAssignment: { InQueue: "InSessionAssignment", InReadyCheck: "InSessionAssignment", InSessionAssignment: "InSessionAssignment" },
    Play: { InSessionAssignment: "InSessionAssignment" }
  };
  for (;;) {
    const text = await connection.next();
    if (text === null) {
      if (connection.closeCode() === 1000 && state === "InSessionAssignment" && sessionId) return { state: "Finished", sessionId, error: null, seen };
      return { state, sessionId, error: `closed with ${connection.closeCode()} in ${state}`, seen };
    }
    if (text === "pong") continue;
    const { name, payload } = JSON.parse(text);
    const step = name === "StatusUpdate" ? payload.state : name;
    seen.push(step);
    const next = accepts[step]?.[state];
    if (!next) return { state, sessionId, error: `${step} in ${state}`, seen };
    if (step === "Queued" && payload.ticketId !== ticketId) return { state, sessionId, error: `Queued for ticket ${payload.ticketId}`, seen };
    if (step === "Play") sessionId = payload.sessionId;
    state = next;
  }
}

// A player's ticket and connection, with clientFlow following it from the start (party: the party's players).
async function gameClient(backend, player, { party = [player], bucket = "858118782:0:NA:10" } = {}) {
  const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=` +
    `${party.map(({ accountId }) => accountId).join(",")}&bucketId=${bucket}&player.platform=Windows`, player.token);
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  const { ticketId } = JSON.parse(Buffer.from(ticket.body.payload, "base64").toString("utf8"));
  return { connection, flow: clientFlow(connection, ticketId) };
}

// What UFortMatchmakingV2 does with a finished assignment (Athena-Matchmaking-1.7.2.md step 9): finds the session by its
// id, fetches the connection's key and joins it. Each must succeed, or the lobby shows an error.
async function joinAssigned(backend, player, sessionId) {
  const found = await get(backend.port, `/fortnite/api/matchmaking/session/${sessionId}`, player.token);
  assert.equal(found.status, 200);
  assert.equal(found.body.id, sessionId);
  const key = await get(backend.port, `/fortnite/api/game/v2/matchmaking/account/${player.accountId}/session/${sessionId}`, player.token);
  assert.equal(key.status, 200);
  assert.ok(key.body.key);
  assert.equal((await post(backend.port, `/fortnite/api/matchmaking/session/${sessionId}/join`, player.token, {})).status, 204);
  return found.body;
}

test("a bucket names the playlist and region; a server's pattern takes any playlist of its build and region", () => {
  assert.equal(parseBucket("858118782:0:NA:10").playlistId, 10);
  assert.equal(parseBucket("").playlistId, null);
  assert.ok(bucketMatches("858118782:0:NA:*", "858118782:0:NA:10"));
  assert.ok(!bucketMatches("858118782:0:NA:*:*:*", "858118782:0:NA:10"));
  assert.ok(!bucketMatches("858118782:0:EU:*", "858118782:0:NA:10"));
  // 1.8's servers register "<netcl>:0:<region>:**", the rest of the bucket matching anything (#74).
  assert.ok(bucketMatches("1944448041:0:NA:**", "1944448041:0:NA:2"));
  assert.ok(bucketMatches("1944448041:0:NA:**", "1944448041:0:NA:10:1:0"));
  assert.ok(!bucketMatches("1944448041:0:NA:**", "1944448041:0:NA"));
  assert.ok(!bucketMatches("1944448041:0:NA:**", "858118782:0:NA:2"));
});

// CoreV2 #809: a 10.40 server on The Combine's map serves only its playlist, the others exclude it (AFortGameMode's
// PlaylistsToServe and PlaylistsToExclude), against the client's lowercased four fields.
test("a server's served and excluded playlists match the players' playlist field in any case", () => {
  const combine = "9380822:0:NA:playlist_crucible_solo";
  assert.ok(bucketMatches("9380822:0:NA:Playlist_Crucible_Solo:**", combine));
  assert.ok(!bucketMatches("9380822:0:NA:Playlist_Crucible_Solo:**", "9380822:0:NA:playlist_defaultsolo"));
  assert.ok(bucketMatches("*:*:*:Playlist_Crucible_Solo:**", combine));
  assert.ok(!bucketMatches("*:*:*:Playlist_Crucible_Solo:**", "9380822:0:NA:playlist_defaultsolo"));
  assert.ok(bucketMatches("9380822:0:NA:**", combine));
});

// From 4.4 (CL-4117433) the client's bucket names its playlist, lowercased ("%u:%d:%s:%s"; 4.2's and earlier
// "%u:%d:%s:%d"): these are 4.4's, 4.5's and 5.0's own, from their clients' logs.
test("4.4 to 5.0's buckets name the playlist, which resolves to its id; the bucket the server gets is the client's", () => {
  const build45 = 4166199;
  const playground45 = "4148992:0:NAE:playlist_playground";
  assert.deepEqual([parseBucket(playground45, build45).playlistId, parseBucket(playground45).playlistName], [35, "playlist_playground"]);
  assert.equal(parseBucket("4148992:0:NAE:playlist_defaultduo", build45).playlistId, 10);
  assert.equal(parseBucket("4148992:0:NAE:playlist_defaultsolo", build45).playlistId, 2);
  assert.equal(parseBucket("4124989:0:NAE:playlist_defaultduo", 4132537).playlistId, 10);
  assert.equal(parseBucket("4198873:0:EU:playlist_playground", 4204761).playlistId, 35);
  assert.equal(parseBucket("4148992:0:NAE:Playlist_50v50", build45).playlistId, 50);
  // A name Core has no id for keeps its name and no id; a numeric bucket and a server's wildcards read as before.
  assert.deepEqual([parseBucket("4148992:0:NAE:playlist_unknown").playlistId, parseBucket("4148992:0:NAE:playlist_unknown").playlistName],
    [null, "playlist_unknown"]);
  assert.deepEqual([parseBucket("858118782:0:NA:35").playlistId, parseBucket("858118782:0:NA:35").playlistName], [35, null]);
  assert.equal(parseBucket("4148992:0:NAE:*").playlistName, null);
  // Playground plays alone (#299); Duos and Solo have their teams.
  assert.ok(isPartyOnlyBucket(playground45, build45));
  assert.ok(isPartyOnlyBucket("4198873:0:EU:playlist_playground", 4204761));
  assert.ok(!isPartyOnlyBucket("4148992:0:NAE:playlist_defaultduo", build45));
  assert.deepEqual(playlistTeamsOf("4148992:0:NAE:playlist_defaultduo", build45), { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 });
  assert.deepEqual(playlistTeamsOf("4148992:0:NAE:playlist_defaultsolo", build45), { maxTeamCount: 100, maxTeamSize: 1, maxSquadSize: 1 });
  // The servers read the bucket as the client sent it.
  assert.equal(assignmentBucket(withRegion(playground45, "NA"), build45), "Fortnite:Fortnite:4148992:0:NA:playlist_playground");
  assert.notEqual(bucketKey(playground45), bucketKey("4148992:0:NAE:playlist_defaultduo"));
});

test("parties that fill share teams up to the playlist's team size; the others play alone (#78)", () => {
  assert.deepEqual(["858118782:0:NA:2", "858118782:0:NA:10", "858118782:0:NA:9", "1944448041:0:NA:9:1:0", "858118782:0:NA:7", ""]
    .map((bucketId) => playlistTeamsOf(bucketId)?.maxTeamSize ?? null), [1, 2, 4, 4, null, null]);
  const party = (fill, ...players) => ({ players, fill });
  const teams = (size) => ({ maxTeamCount: 100, maxTeamSize: size, maxSquadSize: size });
  // Squads: biggest first, so a solo tops up the three and two duos pair up; No Fill parties stay alone, and so does a
  // solo left with no team that has room.
  assert.deepEqual(formTeams([party(true, "a"), party(true, "b", "c"), party(false, "d"), party(true, "e", "f", "g"), party(true, "h"),
    party(true, "i", "j"), party(false, "k", "l")], teams(4)),
  [[["e", "f", "g"], ["a"]], [["b", "c"], ["i", "j"]], [["k", "l"]], [["d"]], [["h"]]]);
  // Duos pair up two solos that fill; Solo is a team each; an unknown playlist keeps each party a team.
  assert.deepEqual(formTeams([party(true, "a"), party(false, "b"), party(true, "c")], teams(2)), [[["a"], ["c"]], [["b"]]]);
  assert.deepEqual(formTeams([party(true, "a"), party(true, "b")], teams(1)), [[["a"]], [["b"]]]);
  assert.deepEqual(formTeams([party(true, "a"), party(true, "b", "c")], null), [[["a"]], [["b", "c"]]]);
  // A party bigger than a team is split, or the server would have no team with room for its reservation.
  assert.deepEqual(formTeams([party(true, "a", "b", "c"), party(true, "d")], teams(2)), [[["a", "b"]], [["c"], ["d"]]]);
  assert.deepEqual(formTeams([party(false, "a", "b", "c"), party(true, "d")], teams(2)), [[["a", "b"]], [["c"]], [["d"]]]);
});

// CoreV2 #758: from 9.20 (CL-6822798) a squad that parties fill together is one party, so the server's beacon has one
// reservation for it and StartMatchAbandonProcess counts its fill players; No Fill parties and lone parties are unchanged.
test("from 9.20 the parties that fill a squad together are one AssignMatch party", () => {
  assert.equal(fillSquadReservationBuild, 6822798);
  const party = (fill, ...players) => ({ players, fill });
  const squads = { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 };
  const parties = [party(true, "a"), party(true, "b", "c"), party(false, "d"), party(true, "e", "f", "g"), party(true, "h")];
  assert.deepEqual([...formTeams(parties, squads, { teamsAreSquads: false, fillSquadsAsOneParty: true })],
    [[["e", "f", "g", "a"]], [["b", "c", "h"]], [["d"]]]);
  assert.deepEqual([...formTeams(parties, squads, { teamsAreSquads: false })], [[["e", "f", "g"], ["a"]], [["b", "c"], ["h"]], [["d"]]]);
  // Teams of several squads (5 x 20): a fill squad is one party, and match.option.squads counts it as one.
  const fiveByTwenty = { maxTeamCount: 5, maxTeamSize: 20, maxSquadSize: 4 };
  const large = formTeams([party(true, "a"), party(true, "b"), party(false, "c")], fiveByTwenty, { teamsAreSquads: false, fillSquadsAsOneParty: true });
  assert.deepEqual([...large], [[["a", "b"]], [["c"]]]);
  assert.equal(large.squads, "1;1");
});

// CoreV2 #238: from 3.1 AssignMatch's teams[i] is the beacon's team i, its squads in match.option.squads.
test("from 3.1 AssignMatch's teams are the playlist's teams, their squads in match.option.squads", () => {
  const party = (fill, ...players) => ({ players, fill });
  const fiveByTwenty = playlistTeamsOf("3935073:0:NA:22", 3935073);
  assert.deepEqual(fiveByTwenty, { maxTeamCount: 5, maxTeamSize: 20, maxSquadSize: 4 });
  const parties = [party(true, "a", "b", "c"), party(true, "d"), party(false, "e"), party(true, "f", "g"), party(true, "h", "i", "j", "k"),
    party(true, "l"), party(true, "m", "n"), party(true, "o", "p", "q", "r"), party(false, "s")];
  // Before 3.1 the teams' squads take turns (the server puts teams[i] on team i % 5): seven squads in fifteen places, so
  // teams[5] and on would be teams of their own on 3.1's and 3.2's servers.
  const squads = formTeams(parties, fiveByTwenty);
  assert.equal(squads.length, 15);
  assert.equal(squads.squads, undefined);
  // From 3.1 one entry per team, squad by squad, and each team's squads as counts of its parties. The squads are made
  // first, as in squads (CoreV2 #242): a party that fills tops up a squad with room, biggest party first, one that
  // doesn't plays in its own; then the biggest squad first to the team with the fewest players.
  const teams = formTeams(parties, fiveByTwenty, { teamsAreSquads: false });
  assert.deepEqual([...teams], [
    [["h", "i", "j", "k"]],
    [["o", "p", "q", "r"]],
    [["a", "b", "c"], ["d"]],
    [["f", "g"], ["m", "n"]],
    [["e"], ["l"], ["s"]]
  ]);
  assert.equal(teams.squads, "1;1;2;2;1,1,1");
  assert.equal(teams.flat(2).length, parties.flatMap((entry) => entry.players).length);
  // Two solos on Fill share a squad, so a team (#242: they were put on two teams, each alone in a squad); empty teams
  // after the last are left out. Two that don't fill each have a squad, on teams of their own.
  const two = formTeams([party(true, "a"), party(true, "b")], fiveByTwenty, { teamsAreSquads: false });
  assert.deepEqual([...two], [[["a"], ["b"]]]);
  assert.equal(two.squads, "2");
  const alone = formTeams([party(false, "a"), party(false, "b")], fiveByTwenty, { teamsAreSquads: false });
  assert.deepEqual([...alone], [[["a"]], [["b"]]]);
  assert.equal(alone.squads, "1;1");
  // Teams of one squad (solo, duo, squad) need no option.
  const solo = formTeams([party(true, "a"), party(true, "b")], playlistTeamsOf("3935073:0:NA:2", 3935073), { teamsAreSquads: false });
  assert.deepEqual([...solo], [[["a"]], [["b"]]]);
  assert.equal(solo.squads, null);
});

test("the ETA is whole seconds, never a whole minute (the client shows N/A for those), and 0 when unknown", () => {
  assert.deepEqual([0, -5, NaN, 1, 9200, 60000, 59001, 120000].map(estimatedWaitSec), [0, 0, 0, 1, 10, 61, 60 + 1, 121]);
});

test("from 4.5 only a custom key's queue counts its players: the panel shows the count instead of the ETA (#551)", () => {
  // 4.4.0 (CL-4117433) still shows "Players in Queue: {0}" for every queue; 4.5 (CL-4159770) and 12.10 show the ETA
  // unless queuedPlayers > 0 ("Queued players: {0}" from 7.x).
  assert.deepEqual([3700114, 4117433].map((build) => queuedPlayersFor({ build }, 3)), [3, 3]);
  assert.deepEqual([4159770, 11883027].map((build) => queuedPlayersFor({ build }, 3)), [0, 0]);
  assert.deepEqual([4117433, 11883027].map((build) => queuedPlayersFor({ build, customKey: "CoreKey1" }, 3)), [3, 3]);
});

test("a queue's ETA while no match forms is its recent waits, the last ten in the last half hour (#551)", () => {
  const now = 10_000_000;
  assert.equal(recentWaitMs(undefined, now), 0);
  assert.equal(recentWaitMs([], now), 0);
  assert.equal(recentWaitMs([{ at: now - 1000, ms: 20_000 }, { at: now - 500, ms: 40_000 }], now), 30_000);
  // Older than half an hour: forgotten.
  assert.equal(recentWaitMs([{ at: now - 31 * 60_000, ms: 900_000 }, { at: now, ms: 12_000 }], now), 12_000);
  const many = Array.from({ length: 12 }, (_, index) => ({ at: now, ms: index < 2 ? 1_000_000 : 10_000 }));
  assert.equal(recentWaitMs(many, now), 10_000);
});

test("a party's tickets wait for a registered server, which gets the match and sends them all to its session", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  try {
    const leader = await userLogin(backend.port, "MmsLeader");
    const follower = await userLogin(backend.port, "MmsFollower");
    const latecomer = await userLogin(backend.port, "MmsLatecomer");
    const server = await userLogin(backend.port, "CoreServer1");
    const bucket = "858118782:0:NA:10";
    const ticketOf = (player, party) => get(backend.port,
      `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${party}&bucketId=${bucket}&player.platform=Windows`, player.token);
    const party = `${leader.accountId},${follower.accountId}`;

    const ticket = await ticketOf(leader, party);
    assert.equal(ticket.status, 200);
    assert.deepEqual([ticket.body.ticketType, ticket.body.serviceUrl], ["mms-player", `ws://127.0.0.1:${backend.port}`]);
    assert.equal((await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${follower.accountId}?bucketId=${bucket}`, leader.token)).status, 403);

    const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
    const states = [];
    for (let index = 0; index < 3; index++) states.push(JSON.parse(await client.next()));
    assert.deepEqual(states.map(({ name, payload }) => [name, payload.state]),
      [["StatusUpdate", "Connecting"], ["StatusUpdate", "Waiting"], ["StatusUpdate", "Queued"]]);
    assert.deepEqual([states[1].payload.totalPlayers, states[1].payload.connectedPlayers], [2, 2]);
    // The queue counts everyone queued for the bucket (#55): the party of two. With no server free there's no ETA ("N/A").
    assert.equal(states[2].payload.queuedPlayers, 2);
    assert.equal(states[2].payload.estimatedWaitSec, 0);
    // The party waits on Cert (the tests' User-Agent) with no server for it: the launcher may move one over (Core-Launcher #18).
    assert.deepEqual((await get(backend.port, "/core/api/demand")).body, [{ build: "3532353", mode: "battleRoyale", players: 1 }]);
    client.send("ping");
    assert.equal(await client.next(), "pong");
    const followerClient = await matchmakingClient(backend.port, authorizationOf((await ticketOf(follower, party)).body));

    // The gameserver: its session, then its own ticket and connection (-EnableMMS).
    const session = (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "858118782", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
    })).body;
    const patterns = encodeURIComponent("858118782:0:NA:*,858118782:0:NA:*:*:*");
    const serverTicket = await get(backend.port,
      `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${patterns}&minPlayers=1&maxPlayers=100`, server.token);
    assert.equal(serverTicket.status, 200);
    assert.equal((await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=x`, leader.token)).status, 403);
    const gameserver = await matchmakingClient(backend.port, authorizationOf(serverTicket.body));
    assert.equal(JSON.parse(await gameserver.next()).name, "Registered");

    const assign = JSON.parse(await gameserver.next());
    assert.equal(assign.name, "AssignMatch");
    assert.equal(assign.payload.bucketId, bucket);
    assert.deepEqual(assign.payload.teams, [[[leader.accountId, follower.accountId]]]);
    assert.equal(assign.payload.matchOptions["match.option.warmupRequiredPlayerCount"], "1");
    gameserver.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await gameserver.next(), null);

    for (const party of [client, followerClient]) {
      let message;
      do message = JSON.parse(await party.next()); while (message.name !== "Play");
      assert.deepEqual([message.payload.matchId, message.payload.sessionId], [assign.payload.matchId, session.id]);
      // The client joins once the service closes its socket.
      assert.equal(await party.next(), null);
    }
    assert.deepEqual((await get(backend.port, "/core/api/demand")).body, [], "nobody waits once their match has a server");

    // The assigned match holds only its players: a party that queues later waits for the next free server.
    const late = await matchmakingClient(backend.port, authorizationOf((await ticketOf(latecomer, latecomer.accountId)).body));
    for (let index = 0; index < 2; index++) await late.next();
    // With no server free its ETA is the queue's recent wait, the party's before it (#551), not "N/A".
    const lateQueued = JSON.parse(await late.next());
    assert.equal(lateQueued.payload.state, "Queued");
    assert.ok(lateQueued.payload.estimatedWaitSec > 0, `ETA ${lateQueued.payload.estimatedWaitSec}`);
    const nextSession = (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7778,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "858118782", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
    })).body;
    const nextServer = await matchmakingClient(backend.port, authorizationOf((await get(backend.port,
      `/fortnite/api/game/v2/matchmakingservice/ticket/session/${nextSession.id}?bucketIds=${patterns}&minPlayers=1&maxPlayers=100`, server.token)).body));
    assert.equal(JSON.parse(await nextServer.next()).name, "Registered");
    const nextAssign = JSON.parse(await nextServer.next());
    assert.deepEqual(nextAssign.payload.teams, [[[latecomer.accountId]]]);
    nextServer.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: nextAssign.payload.matchId, result: "ready" } }));
    let message;
    const waits = [];
    do {
      message = JSON.parse(await late.next());
      if (message.payload.state === "Queued") waits.push(message.payload.estimatedWaitSec);
    } while (message.name !== "Play");
    assert.equal(message.payload.sessionId, nextSession.id);
    // Once its match forms, the ETA is the rest of the gather time (#56).
    assert.ok(waits.at(-1) > 0, `ETAs ${waits}`);
    late.close();

    // The server asks who has won before when its match is assigned (nobody: the leader, a founder as test accounts are,
    // glides on the Founder's Glider, Core-Backend #84), and records the winners at its end.
    const winners = await post(backend.port, "/fortnite/api/game/v2/battleroyale/winners", server.token, { playlistId: 10, accountIds: [leader.accountId] });
    assert.deepEqual(winners.body, { playlistId: 10, winners: [{ accountId: leader.accountId, umbrellaType: "founder_glider" }] });
    assert.equal((await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordwin", server.token, { playlistId: 10, accountIds: [leader.accountId] })).status, 204);

    const refused = await matchmakingClient(backend.port, authorizationOf({ ...ticket.body, signature: "AAAA" }));
    assert.equal(JSON.parse(await refused.next()).name, "Error");
    assert.equal(await refused.next(), null);
  } finally {
    backend.close();
  }
});

test("behind an https reverse proxy a ticket's serviceUrl is wss:// on the proxy's host (Core #197)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "MmsProxied");
    const ticketOf = (headers) => send({ host: "127.0.0.1", port: backend.port,
      path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?bucketId=858118782:0:NA:2&player.platform=Windows`,
      headers: { "User-Agent": certUserAgent, Authorization: `bearer ${player.token}`, ...headers } });
    const proxied = await ticketOf({ "X-Forwarded-Proto": "https", "X-Forwarded-Host": "core.example.com" });
    assert.equal(proxied.status, 200);
    assert.equal(proxied.body.serviceUrl, "wss://core.example.com");
    assert.equal((await ticketOf({ Host: "core.example.com:5595" })).body.serviceUrl, "ws://core.example.com:5595");
  } finally {
    backend.close();
  }
});

test("12.00's matchmaking connection offers its URL's scheme as the WebSocket protocol and hears it back", async () => {
  const backend = await startBackend();
  try {
    const handshake = (protocol) => new Promise((resolve, reject) => {
      const request = http.request({ host: "127.0.0.1", port: backend.port, path: "/", headers: { Connection: "Upgrade", Upgrade: "websocket",
        "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"),
        Authorization: "Epic-Signed mms-player e30= unsigned", ...(protocol ? { "Sec-WebSocket-Protocol": protocol } : {}) } });
      request.on("error", reject);
      request.on("upgrade", (response, upgraded) => {
        upgraded.destroy();
        resolve(response.headers["sec-websocket-protocol"]);
      });
      request.end();
    });
    assert.equal(await handshake("ws"), "ws");
    assert.equal(await handshake("wss"), "wss");
    // A client that offers none hears none.
    assert.equal(await handshake(null), undefined);
  } finally {
    backend.close();
  }
});

test("12.00's matchmaking WebSocket comes through the -httpproxy's CONNECT tunnel as plain ws:// and is upgraded (Core-Backend #504)", async () => {
  const backend = await startBackend();
  try {
    // libwebsockets' own CONNECT (12.00 0xffff8008956dc170), then the ws:// handshake in the clear through the tunnel.
    const socket = net.connect(backend.port, "127.0.0.1");
    await once(socket, "connect");
    let received = "";
    socket.on("data", (chunk) => (received += chunk.toString("latin1")));
    const until = async (text) => {
      for (let tries = 0; !received.includes(text) && tries < 100; tries++) await new Promise((resolve) => setTimeout(resolve, 20));
      return received.includes(text);
    };
    socket.write(`CONNECT 127.0.0.1:${backend.port} HTTP/1.0\r\nUser-agent: libwebsockets\r\n\r\n`);
    assert.ok(await until("\r\n\r\n"), "the proxy answers the CONNECT");
    assert.match(received, /^HTTP\/1\.1 200/);
    received = "";
    socket.write(["GET / HTTP/1.1", `Host: 127.0.0.1:${backend.port}`, "Upgrade: websocket", "Connection: Upgrade",
      `Sec-WebSocket-Key: ${crypto.randomBytes(16).toString("base64")}`, "Sec-WebSocket-Version: 13", "Sec-WebSocket-Protocol: ws",
      "Authorization: Epic-Signed mms-player e30= unsigned", "", ""].join("\r\n"));
    assert.ok(await until("\r\n\r\n"), "the tunnelled handshake is answered");
    assert.match(received, /^HTTP\/1\.1 101 /);
    assert.match(received, /Sec-WebSocket-Protocol: ws\r\n/);
    socket.destroy();
  } finally {
    backend.close();
  }
});

test("a ticket the -httpproxy carried names the address the connection came in on, not the host the game asked for (Core-Backend #261)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "MmsHttpProxy");
    const path = `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?bucketId=4013257:0:OCE:2&player.platform=Windows`;
    const headers = (host) => ({ Host: host, "User-Agent": certUserAgent, Authorization: `bearer ${player.token}` });
    const direct = `ws://127.0.0.1:${backend.port}`;

    // https://api.example.org through the proxy's CONNECT tunnel: the WebSocket, outside the proxy, couldn't look it up.
    const tunnel = await openTunnel(backend.port, "api.example.org");
    const tunnelled = await send({ createConnection: () => tunnel, path, headers: headers("api.example.org") });
    assert.equal(tunnelled.status, 200);
    assert.equal(tunnelled.body.serviceUrl, direct);
    tunnel.destroy();

    // http:// in absolute form, as the proxy carries plain HTTP.
    const absolute = await send({ host: "127.0.0.1", port: backend.port, path: `http://api.example.org${path}`, headers: headers("api.example.org") });
    assert.equal(absolute.body.serviceUrl, direct);

    // A direct request keeps its Host (CoreRedirect's backend address), and an https reverse proxy its forwarded host.
    const ticketOf = (extra) => send({ host: "127.0.0.1", port: backend.port, path, headers: { ...headers("play.example.com:40123"), ...extra } });
    assert.equal((await ticketOf()).body.serviceUrl, "ws://play.example.com:40123");
    assert.equal((await ticketOf({ "X-Forwarded-Proto": "https", "X-Forwarded-Host": "core.example.com" })).body.serviceUrl, "wss://core.example.com");
  } finally {
    backend.close();
  }
});

test("AssignMatch's teams follow each party leader's Squad Fill choice (#78)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const clients = [];
  try {
    const players = {};
    for (const name of ["Solo", "DuoLeader", "DuoMate", "Lone", "Filler", "PairLeader", "PairMate"]) players[name] = await userLogin(backend.port, `Fill${name}`);
    const server = await userLogin(backend.port, "CoreServer1");
    const bucket = "858118782:0:NA:9";
    const id = (name) => players[name].accountId;
    // The leader's client adds player.option.fillTeam (false only for Squads on No Fill); the other members' don't.
    const queue = async (name, party, fill) => {
      const option = fill === undefined ? "" : `&player.option.fillTeam=${fill}`;
      const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${id(name)}?partyPlayerIds=${party.map(id).join(",")}` +
        `&bucketId=${bucket}&player.platform=Windows${option}`, players[name].token);
      const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      for (let index = 0; index < 3; index++) await client.next();
      clients.push(client);
    };
    await queue("Solo", ["Solo"], true);
    await queue("DuoLeader", ["DuoLeader", "DuoMate"], true);
    await queue("DuoMate", ["DuoLeader", "DuoMate"]);
    await queue("Lone", ["Lone"], false);
    await queue("Filler", ["Filler"], true);
    // A No Fill pair whose other member queues before its leader.
    await queue("PairMate", ["PairLeader", "PairMate"]);
    await queue("PairLeader", ["PairLeader", "PairMate"], false);

    const session = (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "858118782", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
    })).body;
    const gameserver = await matchmakingClient(backend.port, authorizationOf((await get(backend.port,
      `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent("858118782:0:NA:*")}&minPlayers=1&maxPlayers=100`,
      server.token)).body));
    clients.push(gameserver);
    assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
    const assign = JSON.parse(await gameserver.next());
    assert.equal(assign.name, "AssignMatch");
    // The duo takes both solos that fill; the pair and the lone player stay on their own.
    assert.deepEqual(assign.payload.teams, [[[id("DuoLeader"), id("DuoMate")], [id("Solo")], [id("Filler")]],
      [[id("PairLeader"), id("PairMate")]], [[id("Lone")]]]);

    // CoreV2 #233: the warmup answer names the players whose party doesn't fill (a member's ticket without the option
    // follows its leader's), so "Fill players' teams with bots" leaves their teams alone.
    gameserver.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await gameserver.next(), null);
    await settingsOf(backend, { bots: { fillPlayerTeams: true } });
    const token = await dedicatedServerToken(backend.port);
    const bots = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [id("Solo")], secondsLeft: 60 })).body.bots;
    assert.deepEqual([bots.count, bots.teams, [...bots.noFill].sort()], [0, true, [id("Lone"), id("PairLeader"), id("PairMate")].sort()]);
  } finally {
    for (const client of clients) client.close();
    backend.close();
  }
});

test("8.50 and 8.51 Endgame reservations can assign either side while Squads keeps its team order", { timeout: 15000 }, async (t) => {
  let side = 0;
  const draw = t.mock.method(crypto, "randomInt", () => side);
  const queues = [
    ["6058028", "8.50", "playlist_ashton_sm", 0], ["6058028", "8.50", "playlist_ashton_sm", 1],
    ["6165369", "8.51", "playlist_ashton_sm", 0], ["6165369", "8.51", "playlist_ashton_sm", 1],
    ["6165369", "8.51", "playlist_defaultsquad", 1]
  ];
  for (const [build, version, playlist, pickedSide] of queues) {
    side = pickedSide;
    const backend = await startBackend({ matchmakingGatherMs: 100 });
    const clients = [];
    try {
      assert.equal((await post(backend.port, "/admin/api/matchmaking/config", undefined, { modes: { endgame: true } })).status, 200);
      const player = await userLogin(backend.port, "EndgamePlayer");
      const server = await userLogin(backend.port, "CoreServerEndgame");
      const bucket = `${build}:0:NA:${playlist}`;
      const request = (method, url, token, body) => {
        const text = body === undefined ? undefined : JSON.stringify(body);
        const headers = { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${build}`, Authorization: `bearer ${token}` };
        if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
        return send({ host: "127.0.0.1", port: backend.port, method, path: url, headers }, text);
      };
      const ticket = await request("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=${bucket}&player.platform=Windows`, player.token);
      assert.equal(ticket.status, 200);
      clients.push(await matchmakingClient(backend.port, authorizationOf(ticket.body)));
      const session = (await request("POST", "/fortnite/api/matchmaking/session", server.token, {
        ownerId: server.accountId, ownerName: "Core", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
        maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: build, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
      })).body;
      const hostTicket = await request("GET",
        `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${build}:0:NA:**`)}&minPlayers=1&maxPlayers=100`, server.token);
      assert.equal(hostTicket.status, 200);
      const gameserver = await matchmakingClient(backend.port, authorizationOf(hostTicket.body));
      clients.push(gameserver);
      assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
      const assign = JSON.parse(await gameserver.next());
      assert.equal(assign.name, "AssignMatch");
      const hero = playlist === "playlist_ashton_sm" && pickedSide === 1;
      assert.deepEqual(assign.payload.teams, hero ? [[], [[player.accountId]]] : [[[player.accountId]]]);
      if (hero) assert.equal(assign.payload.matchOptionsV2["match.option.squads"], "0;1");
    } finally {
      for (const client of clients) client.close();
      backend.close();
    }
  }
  assert.equal(draw.mock.callCount(), 4);
});

test("preferring the second team for ties only mirrors Endgame's balanced party assignment", () => {
  const parties = [
    { players: ["a", "b", "c"], fill: true },
    { players: ["d", "e"], fill: false },
    { players: ["f"], fill: true },
    { players: ["g"], fill: true }
  ];
  const teams = playlistTeamsOf("6165369:0:NA:playlist_ashton_sm", "6165369");
  const first = formTeams(parties, teams, { teamsAreSquads: false });
  assert.deepEqual(first, Object.assign([[["a", "b", "c"], ["g"]], [["d", "e"], ["f"]]], { squads: "2;1,1" }));
  const second = formTeams(parties, teams, { teamsAreSquads: false, preferLastTeamOnTie: true });
  assert.deepEqual(second, Object.assign([first[1], first[0]], { squads: "1,1;2" }));
  assert.equal(formTeams([{ players: Array(21).fill("a"), fill: false }], teams, {
    teamsAreSquads: false, preferLastTeamOnTie: true
  }), null);
});

// Core-Backend #135: 1.10's 50v50 (playlist 11) is two teams of 50: AssignMatch's teams[i] goes to team i % 2.
test("a 50v50 match's parties are shared out over its two teams, a No Fill party in a squad of its own", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const clients = [];
  try {
    const players = {};
    for (const name of ["Trio1", "Trio2", "Trio3", "Solo", "Lone", "Filler"]) players[name] = await userLogin(backend.port, `Fifty${name}`);
    const server = await userLogin(backend.port, "CoreServer1");
    const bucket = "3790078:0:NA:11";
    const id = (name) => players[name].accountId;
    const queue = async (name, party, fill) => {
      const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${id(name)}?partyPlayerIds=${party.map(id).join(",")}` +
        `&bucketId=${bucket}&player.platform=Windows&player.option.fillTeam=${fill}`, players[name].token);
      const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      for (let index = 0; index < 3; index++) await client.next();
      clients.push(client);
    };
    await queue("Trio1", ["Trio1", "Trio2", "Trio3"], true);
    await queue("Solo", ["Solo"], true);
    await queue("Lone", ["Lone"], false);
    await queue("Filler", ["Filler"], true);

    const session = (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "3790078", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
    })).body;
    const gameserver = await matchmakingClient(backend.port, authorizationOf((await get(backend.port,
      `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent("3790078:0:NA:**")}&minPlayers=1&maxPlayers=100`,
      server.token)).body));
    clients.push(gameserver);
    assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
    const assign = JSON.parse(await gameserver.next());
    assert.equal(assign.name, "AssignMatch");
    // The trio on team 0; the solos on team 1, the two that fill in one squad and the one that doesn't in its own.
    assert.deepEqual(assign.payload.teams, [[[id("Trio1"), id("Trio2"), id("Trio3")]], [[id("Solo")], [id("Filler")]], [], [[id("Lone")]]]);
  } finally {
    for (const client of clients) client.close();
    backend.close();
  }
});

// Core-Backend #153: 1.11's server reads AssignMatch's bucket only with six fields (GameId:AppId:BuildId:Hotfix:
// Region:Playlist); given the players' four it kept playlist -1 and played 50v50 queues as solo matches.
test("a 1.11 server's AssignMatch names 50v50's playlist in its six-field bucket; 1.10's keeps the players' four", async () => {
  assert.equal(assignmentBucket("3807424:0:NA:11", "3807424"), "Fortnite:Fortnite:3807424:0:NA:11");
  // 2.1 (CL-3825894) as 1.11.
  assert.equal(assignmentBucket("3825894:0:NA:11", "3825894"), "Fortnite:Fortnite:3825894:0:NA:11");
  assert.equal(assignmentBucket("3790078:0:NA:11", "3790078"), "3790078:0:NA:11");
  assert.equal(assignmentBucket("858118782:0:NA:2", null), "858118782:0:NA:2");
  const agentOf = (build) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-${build}`;
  const as = (build, port, urlPath, token, method = "GET", body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    const headers = { "User-Agent": agentOf(build), Authorization: `bearer ${token}` };
    if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
    return send({ host: "127.0.0.1", port, method, path: urlPath, headers }, text);
  };
  for (const build of ["3807424", "3790078"]) {
    const backend = await startBackend({ matchmakingGatherMs: 100 });
    const clients = [];
    try {
      const player = await userLogin(backend.port, `Fifty${build}`);
      const server = await userLogin(backend.port, `CoreServer${build}`);
      const bucket = `${build}:0:NA:11`;
      const ticket = await as(build, backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
        `&bucketId=${bucket}&player.platform=Windows&player.option.fillTeam=true`, player.token);
      const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      clients.push(client);
      const session = (await as(build, backend.port, "/fortnite/api/matchmaking/session", server.token, "POST", {
        ownerId: server.accountId, ownerName: "Core", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
        maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: build, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
      })).body;
      const gameserver = await matchmakingClient(backend.port, authorizationOf((await as(build, backend.port,
        `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${build}:0:NA:**`)}&minPlayers=1&maxPlayers=100`,
        server.token)).body));
      clients.push(gameserver);
      assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
      const assign = JSON.parse(await gameserver.next());
      assert.equal(assign.name, "AssignMatch");
      assert.equal(assign.payload.bucketId, build === "3807424" ? `Fortnite:Fortnite:${bucket}` : bucket);
      // 1.11's HandleAssignMatchMessage: PlaylistId is field 5, RegionId field 4.
      const fields = assign.payload.bucketId.split(":");
      assert.equal(Number(fields[build === "3807424" ? 5 : 3]), 11);
      assert.equal(fields[build === "3807424" ? 4 : 2], "NA");
      assert.equal(assign.payload.teams.length, 1);
    } finally {
      for (const client of clients) client.close();
      backend.close();
    }
  }
});

test("regions compare in any spelling: a server's -McpRegion against the client's selected region (#121, #123)", () => {
  // NA-East and NA-West are regions of their own (3.0 on), North America (NA) their group (#123); the hidden regions go
  // where their ping servers are.
  assert.deepEqual(["NA", "nae", "NAW", " naC ", "OH", "EU", "gb", "OCE", "BR", "ASIA", "Test01", "TEST02", "ME", "xx", "NONE", "", undefined, "UND"].map(regionOf),
    ["NA", "NAE", "NAW", "NA", "NAE", "EU", "EU", "OCE", "BR", "ASIA", "ASIA", "ASIA", "ME", "XX", null, null, null, null]);
  assert.deepEqual(["Testtj", "Testsa", "Testou", "Testpf", "Testdi", "USW"].map(regionOf), ["ASIA", "ASIA", "NAW", "EU", "EU", "NAW"]);
  // An NA server (-McpRegion=NA, the launcher's default) takes NA's, NAE's and NAW's players; NAE's and NAW's servers
  // take their own and NA's (an old build's), never each other's.
  assert.ok(bucketMatches("3775276:0:nae:**", "3775276:0:NA:2"));
  assert.ok(bucketMatches("858118782:0:NA:*", "858118782:0:NAW:10"));
  assert.ok(bucketMatches("858118782:0:NA:*", "858118782:0:nae:10"));
  assert.ok(!bucketMatches("858118782:0:NAE:*", "858118782:0:NAW:10"));
  assert.ok(!bucketMatches("858118782:0:NAW:*", "858118782:0:EU:10"));
  assert.ok(regionsOverlap("na", "NAW") && regionsOverlap("OH", "NA") && !regionsOverlap("NAE", "NAW") && !regionsOverlap("NA", "EU"));
  assert.ok(regionsOverlap("NONE", "") && !regionsOverlap("NONE", "NA"));
  assert.deepEqual([regionMembers("NA"), regionMembers("nae"), regionMembers("EU"), regionMembers("NONE")], [["NA", "NAE", "NAW"], ["NAE"], ["EU"], []]);
  assert.deepEqual([regionGroup("NAE"), regionGroup("naw"), regionGroup("NA"), regionGroup("EU")], ["NA", "NA", null, null]);
  assert.ok(!bucketMatches("858118782:0:NA:*", "858118782:0:EU:10"));
  assert.ok(bucketMatches("858118782:0:NA:*", "858118782:0:EU:10", { anyRegion: true }));
  // Any region, but still the same build and number of fields.
  assert.ok(!bucketMatches("858118782:0:NA:*", "1:0:EU:10", { anyRegion: true }));
  assert.ok(!bucketMatches("858118782:0:NA:*:*:*", "858118782:0:EU:10", { anyRegion: true }));
  assert.ok(bucketMatches("858118782:0:NONE:*", "858118782:0:NONE:10"));
  assert.equal(bucketKey("858118782:0:nae:10"), "858118782:0:NAE:10");
  assert.equal(bucketKey("858118782:0:oh:10"), "858118782:0:NAE:10");
  assert.notEqual(bucketKey("858118782:0:NAE:10"), bucketKey("858118782:0:NAW:10"));
  assert.equal(bucketKey("858118782:0:EU:10", { anyRegion: true }), "858118782:0:*:10");
  assert.equal(bucketKey("858118782:0::10"), "858118782:0:NONE:10");
  assert.equal(withRegion("858118782:0:EU:10", "NA"), "858118782:0:NA:10");
  assert.deepEqual([["1:0:NA:*", "1:0:NA:*:*:*"], ["1:0:*:**", "1:0:eu:*"], ["1:0:*:*"], []].map(serverRegion), ["NA", "eu", null, null]);
});

// A Battle Royale gameserver of build 858118782 in a region: its session, then its matchmaking connection, Registered.
async function regionServer(backend, name, region, buckets = `858118782:0:${region}:*,858118782:0:${region}:*:*:*`, excluded = "") {
  const server = await userLogin(backend.port, name);
  const session = (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
    ownerId: server.accountId, ownerName: name, serverName: name, serverAddress: "127.0.0.1", serverPort: 7777,
    maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "858118782", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: region }
  })).body;
  const patterns = encodeURIComponent(buckets);
  const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${patterns}&excludedBucketIds=${encodeURIComponent(excluded)}&minPlayers=1&maxPlayers=100`, server.token);
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  assert.equal(JSON.parse(await connection.next()).name, "Registered");
  return { ...server, session, connection };
}

// A solo player queued for Duos in a region, past Connecting and Waiting.
async function regionPlayer(backend, name, region) {
  const player = await userLogin(backend.port, name);
  const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
    `&bucketId=858118782:0:${region}:10&player.platform=Windows`, player.token);
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  for (let index = 0; index < 2; index++) await connection.next();
  return { ...player, connection };
}

// The next message of a name, skipping the StatusUpdates before it.
async function nextOf(connection, name) {
  let message;
  do message = JSON.parse(await connection.next()); while (message.name !== name);
  return message;
}

// 12.00 on: a server in its warmup connects again with backfill=true and takes only QueuedForBackfill (13.30 0x147ABA0).
test("a server's backfill connection keeps its match and takes no other", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 0, lateJoin: true });
  const connections = [];
  try {
    const server = await regionServer(backend, "CoreServer1", "NA");
    const player = await regionPlayer(backend, "BackfillPlayer1", "NA");
    connections.push(server.connection, player.connection);
    const assign = await nextOf(server.connection, "AssignMatch");
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    await nextOf(player.connection, "Play");
    const report = async () => (await post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", server.token,
      { accountIds: [player.accountId], phase: "Warmup", secondsLeft: 60 })).body;
    assert.deepEqual([(await report()).sessionId, (await report()).open], [server.session.id, true]);

    const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/session/${server.session.id}` +
      `?bucketIds=${encodeURIComponent(assign.payload.bucketId)}&excludedBucketIds=&minPlayers=1&maxPlayers=99&maxSpectators=20&subregionId=&backfill=true`, server.token);
    const backfill = await matchmakingClient(backend.port, authorizationOf(ticket.body));
    connections.push(backfill);
    assert.equal(JSON.parse(await backfill.next()).name, "QueuedForBackfill");
    assert.deepEqual([(await report()).sessionId, (await report()).open], [server.session.id, true]);

    // A later party joins the match by the warmup report, not as a new match on the busy server.
    const late = await regionPlayer(backend, "BackfillPlayer2", "NA");
    connections.push(late.connection);
    assert.equal((await nextOf(late.connection, "Play")).payload.sessionId, server.session.id);
    backfill.close();
    // Its bus gone, its mode is still known: that comes from the match, not from the late joining.
    for (let index = 0; index < 2; index++) {
      const flying = (await post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", server.token,
        { accountIds: [player.accountId], phase: "Aircraft", secondsLeft: 0 })).body;
      assert.deepEqual([flying.sessionId, flying.botsMode?.id], [server.session.id, "duo"]);
    }
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a waiting party isn't put on a server's backfill connection", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 0, lateJoin: false });
  const connections = [];
  try {
    const busy = await regionServer(backend, "CoreServer1", "NA");
    const player = await regionPlayer(backend, "BackfillPlayer1", "NA");
    connections.push(busy.connection, player.connection);
    const assign = await nextOf(busy.connection, "AssignMatch");
    busy.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    await nextOf(player.connection, "Play");
    const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/session/${busy.session.id}` +
      `?bucketIds=${encodeURIComponent(assign.payload.bucketId)}&excludedBucketIds=&minPlayers=1&maxPlayers=99&backfill=true`, busy.token);
    const backfill = await matchmakingClient(backend.port, authorizationOf(ticket.body));
    connections.push(backfill);
    await backfill.next();

    const waiting = await regionPlayer(backend, "BackfillPlayer2", "NA");
    connections.push(waiting.connection);
    const free = await regionServer(backend, "CoreServer2", "NA");
    connections.push(free.connection);
    assert.deepEqual((await nextOf(free.connection, "AssignMatch")).payload.teams, [[[waiting.accountId]]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("players are matched in their own region, and in another when theirs has no server at all (#121)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    const na = await regionServer(backend, "CoreServer1", "NA");
    const eu = await regionServer(backend, "CoreServer2", "EU");
    connections.push(na.connection, eu.connection);

    // Each region's player goes to that region's server, whichever way the region is spelled.
    const american = await regionPlayer(backend, "RegionNA", "nae");
    const european = await regionPlayer(backend, "RegionEU", "EU");
    connections.push(american.connection, european.connection);
    const naAssign = await nextOf(na.connection, "AssignMatch");
    const euAssign = await nextOf(eu.connection, "AssignMatch");
    assert.deepEqual(naAssign.payload.teams, [[[american.accountId]]]);
    assert.deepEqual(euAssign.payload.teams, [[[european.accountId]]]);
    // AssignMatch names the server's own region, which its game mode takes as its MatchmakingRegionId.
    assert.equal(naAssign.payload.bucketId, "858118782:0:NA:10");
    for (const [server, assign] of [[na, naAssign], [eu, euAssign]]) {
      server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    }
    assert.equal((await nextOf(american.connection, "Play")).payload.sessionId, na.session.id);
    assert.equal((await nextOf(european.connection, "Play")).payload.sessionId, eu.session.id);

    // EU's server is in its match and comes back after it, so another European waits for it rather than taking NA's
    // free server.
    const nextNa = await regionServer(backend, "CoreServer3", "NA");
    connections.push(nextNa.connection);
    const waiter = await regionPlayer(backend, "RegionEUWaits", "EU");
    connections.push(waiter.connection);
    const queued = JSON.parse(await waiter.connection.next());
    assert.deepEqual([queued.payload.state, queued.payload.queuedPlayers], ["Queued", 1]);
    // Its ETA is EU's recent wait (#551): the first European's, about the gather time and the second to Play.
    assert.ok(queued.payload.estimatedWaitSec > 0 && queued.payload.estimatedWaitSec <= 5, `ETA ${queued.payload.estimatedWaitSec}`);
    await new Promise((resolve) => setTimeout(resolve, 600));
    // Once EU has no server at all (its match's session ended), the European plays on NA's server, in an NA match.
    assert.equal((await del(backend.port, `/fortnite/api/matchmaking/session/${eu.session.id}`, eu.token)).status, 204);
    const fallback = await nextOf(nextNa.connection, "AssignMatch");
    assert.deepEqual(fallback.payload.teams, [[[waiter.accountId]]]);
    assert.equal(fallback.payload.bucketId, "858118782:0:NA:10");
    nextNa.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: fallback.payload.matchId, result: "ready" } }));
    // While it formed the European heard its queue's state and the time left.
    let message;
    const waits = [];
    do {
      message = JSON.parse(await waiter.connection.next());
      if (message.payload.state === "Queued") waits.push(message.payload.estimatedWaitSec);
    } while (message.payload.state !== "SessionAssignment");
    assert.ok(waits.length > 1 && waits.at(-1) > 0, `ETAs ${waits}`);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a player from a region with no server shares a forming match with that server's region (#121)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 400 });
  const connections = [];
  try {
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const american = await regionPlayer(backend, "ShareNA", "NA");
    const brazilian = await regionPlayer(backend, "ShareBR", "BR");
    connections.push(american.connection, brazilian.connection);
    // The Brazilian counts in the American's queue (a party of one each).
    let message;
    do message = JSON.parse(await brazilian.connection.next()); while (message.payload.state !== "Queued");
    assert.equal(message.payload.queuedPlayers, 2);
    const assign = await nextOf(na.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams, [[[american.accountId], [brazilian.accountId]]]);
    assert.equal(assign.payload.bucketId, "858118782:0:NA:10");
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("with the region fallback off, a player only matches in the region they picked (#123)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200, regionFallback: false });
  const connections = [];
  try {
    const eu = await regionServer(backend, "CoreServer1", "EU");
    connections.push(eu.connection);
    // Brazil has no server: the Brazilian waits for one of Brazil's, with no ETA, rather than playing in Europe.
    const brazilian = await regionPlayer(backend, "StrictBR", "BR");
    connections.push(brazilian.connection);
    const queued = JSON.parse(await brazilian.connection.next());
    assert.deepEqual([queued.payload.state, queued.payload.queuedPlayers, queued.payload.estimatedWaitSec], ["Queued", 1, 0]);
    // Europe's server takes a European, and not the Brazilian with them.
    const european = await regionPlayer(backend, "StrictEU", "EU");
    connections.push(european.connection);
    const assign = await nextOf(eu.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams, [[[european.accountId]]]);
    eu.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(european.connection, "Play")).payload.sessionId, eu.session.id);

    // A Brazilian server takes them.
    const br = await regionServer(backend, "CoreServer2", "BR");
    connections.push(br.connection);
    const brAssign = await nextOf(br.connection, "AssignMatch");
    assert.deepEqual([brAssign.payload.teams, brAssign.payload.bucketId], [[[[brazilian.accountId]]], "858118782:0:BR:10"]);
    br.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: brAssign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(brazilian.connection, "Play")).payload.sessionId, br.session.id);

    // Turned back on (the default), a region with no server falls back again, to any server free.
    await settingsOf(backend, { regionFallback: true });
    const next = await regionServer(backend, "CoreServer3", "EU");
    connections.push(next.connection);
    const asian = await regionPlayer(backend, "FallbackASIA", "ASIA");
    connections.push(asian.connection);
    assert.deepEqual((await nextOf(next.connection, "AssignMatch")).payload.teams, [[[asian.accountId]]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// Core-Backend #142: the admin panel's server regions.
test("a server in one of the server regions takes all of their players; any other server only its own region's (#142)", () => {
  assert.deepEqual(regionList(["eu", "NAW", "EU", "xx", 5, "NONE"]), ["EU", "NAW"]);
  // One region's code, as a string, is that region; anything else is no list at all.
  assert.deepEqual([regionList("gb"), regionList(""), regionList([]), regionList(5), regionList(null)], [["EU"], [], [], undefined, undefined]);
  // NA ticked is all of North America (#123), as when NAE and NAW were NA's spellings.
  assert.deepEqual([...servedRegions("eu", ["EU", "NA"])], ["EU", "NA", "NAE", "NAW"]);
  assert.deepEqual([...servedRegions("NAW", ["EU", "NA"])], ["NAW", "NA", "EU", "NAE"]);
  assert.deepEqual([...servedRegions("OCE", ["EU", "NA"])], ["OCE"]);
  assert.deepEqual([...servedRegions("NA", [])], ["NA", "NAE", "NAW"]);
  assert.deepEqual([...servedRegions("NAE", [])], ["NAE", "NA"]);
  assert.deepEqual([...servedRegions("NONE", ["EU", "NA"])], [null]);
  // NAE ticked is NA-East (and NA's old builds): EU's server takes them, an NAW server isn't among them.
  assert.deepEqual([...servedRegions("EU", ["EU", "NAE"])], ["EU", "NAE", "NA"]);
  assert.deepEqual([...servedRegions("NAW", ["EU", "NAE"])], ["NAW", "NA"]);
  // An NA server with only NAE ticked takes North America's, not EU's: NA isn't ticked.
  assert.deepEqual([...servedRegions("NA", ["NAE", "EU"])], ["NA", "NAE", "NAW"]);
});

test("with EU and NA the server regions, EU's server takes NA's players into its EU matches, within EU's server quotas (#142)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300, regionFallback: false, serverRegions: ["EU", "NA"] });
  const connections = [];
  try {
    const eu = await regionServer(backend, "CoreServer1", "EU");
    connections.push(eu.connection);
    // NA has a server now (EU's): the American and the European share its match, which plays in EU.
    const american = await regionPlayer(backend, "MultiNA", "nae");
    const european = await regionPlayer(backend, "MultiEU", "EU");
    connections.push(american.connection, european.connection);
    const assign = await nextOf(eu.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams, [[[american.accountId], [european.accountId]]]);
    assert.equal(assign.payload.bucketId, "858118782:0:EU:10");
    eu.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(american.connection, "Play")).payload.sessionId, eu.session.id);
    assert.equal((await nextOf(european.connection, "Play")).payload.sessionId, eu.session.id);

    // EU's Duos quota of 1 is full with that match: another EU server waits, and so does the next American.
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { EU: { duo: 1 } } });
    const next = await regionServer(backend, "CoreServer2", "EU");
    connections.push(next.connection);
    const waiter = await regionPlayer(backend, "MultiNAWaits", "NA");
    // OCE isn't a server region and the fallback is off: the Australian waits for an OCE server.
    const australian = await regionPlayer(backend, "MultiOCE", "OCE");
    connections.push(waiter.connection, australian.connection);
    for (const player of [waiter, australian]) {
      const queued = JSON.parse(await player.connection.next());
      assert.deepEqual([queued.payload.state, queued.payload.estimatedWaitSec], ["Queued", 0]);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    // Room for a second EU match: the American gets it, still in EU, and the Australian keeps waiting.
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { EU: { duo: 2 } } });
    const second = await nextOf(next.connection, "AssignMatch");
    assert.deepEqual([second.payload.teams, second.payload.bucketId], [[[[waiter.accountId]]], "858118782:0:EU:10"]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// Core-Backend #123: NA-East and NA-West are regions of their own, North America (NA) the group of both.
test("NA-East and NA-West players play on their own region's servers, NA's take both, and NA's limits count all of North America (#123)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200, regionFallback: false });
  const connections = [];
  try {
    const east = await regionServer(backend, "CoreServer1", "NAE");
    const west = await regionServer(backend, "CoreServer2", "NAW");
    connections.push(east.connection, west.connection);
    // Each player goes to their own region's server, never the other North American one.
    const eastPlayer = await regionPlayer(backend, "EastPlayer", "NAE");
    const westPlayer = await regionPlayer(backend, "WestPlayer", "naw");
    connections.push(eastPlayer.connection, westPlayer.connection);
    const eastAssign = await nextOf(east.connection, "AssignMatch");
    const westAssign = await nextOf(west.connection, "AssignMatch");
    assert.deepEqual([eastAssign.payload.teams, eastAssign.payload.bucketId], [[[[eastPlayer.accountId]]], "858118782:0:NAE:10"]);
    assert.deepEqual([westAssign.payload.teams, westAssign.payload.bucketId], [[[[westPlayer.accountId]]], "858118782:0:NAW:10"]);
    for (const [server, assign] of [[east, eastAssign], [west, westAssign]]) {
      server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    }
    assert.equal((await nextOf(eastPlayer.connection, "Play")).payload.sessionId, east.session.id);
    assert.equal((await nextOf(westPlayer.connection, "Play")).payload.sessionId, west.session.id);
    assert.deepEqual((await get(backend.port, "/admin/api/matchmaking/overview")).body.serverCounts.NA.duo, 2);

    // North America's Duos limit of 2 is full with those two: an NA server (the launcher's default region) waits, and
    // so does an old build's NA player, who may play on any North American server.
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 2 } } });
    const na = await regionServer(backend, "CoreServer3", "NA");
    connections.push(na.connection);
    const oldPlayer = await regionPlayer(backend, "OldNAPlayer", "NA");
    connections.push(oldPlayer.connection);
    const queued = JSON.parse(await oldPlayer.connection.next());
    assert.deepEqual([queued.payload.state, queued.payload.estimatedWaitSec], ["Queued", 0]);
    await new Promise((resolve) => setTimeout(resolve, 600));
    // Room for a third: the NA server takes them, in an NA match.
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 3 } } });
    const naAssign = await nextOf(na.connection, "AssignMatch");
    assert.deepEqual([naAssign.payload.teams, naAssign.payload.bucketId], [[[[oldPlayer.accountId]]], "858118782:0:NA:10"]);
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: naAssign.payload.matchId, result: "ready" } }));

    // NA-East's own limit of 1 is full with the first match: a second NA-East server waits for room, and NA-West's
    // server, though free again, never takes the NA-East player.
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 0 }, NAE: { duo: 1 } } });
    const east2 = await regionServer(backend, "CoreServer4", "NAE");
    const west2 = await regionServer(backend, "CoreServer5", "NAW");
    connections.push(east2.connection, west2.connection);
    const eastWaiter = await regionPlayer(backend, "EastWaiter", "NAE");
    connections.push(eastWaiter.connection);
    const eastQueued = JSON.parse(await eastWaiter.connection.next());
    assert.equal(eastQueued.payload.state, "Queued");
    await new Promise((resolve) => setTimeout(resolve, 600));
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NAE: { duo: 2 } } });
    const east2Assign = await nextOf(east2.connection, "AssignMatch");
    assert.deepEqual([east2Assign.payload.teams, east2Assign.payload.bucketId], [[[[eastWaiter.accountId]]], "858118782:0:NAE:10"]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("the server regions are a setting, kept over a restart, and a single region's code still reads as that region (#142)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-regions-"));
  fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify({ serverRegion: "eu" }));
  let backend = await startBackend({ dataDir });
  try {
    let saved = (await settingsOf(backend)).body;
    assert.deepEqual([saved.serverRegions, saved.serverRegion], [["EU"], undefined]);
    saved = (await settingsOf(backend, { serverRegions: ["NAW", "eu", "nowhere"] })).body;
    assert.deepEqual(saved.serverRegions, ["NAW", "EU"]);
    // Not a list or a region: ignored.
    saved = (await settingsOf(backend, { serverRegions: 5 })).body;
    assert.deepEqual(saved.serverRegions, ["NAW", "EU"]);
    // The matchmaking tab shows and sets them, and its defaults clear them.
    assert.deepEqual((await get(backend.port, "/admin/api/matchmaking/overview")).body.serverRegions, ["NAW", "EU"]);
    assert.deepEqual((await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverRegions: ["OCE", "BR"] })).body.serverRegions, ["OCE", "BR"]);
    backend.close();
    backend = await startBackend({ dataDir });
    assert.deepEqual((await settingsOf(backend)).body.serverRegions, ["OCE", "BR"]);
    // The status route, which needs no login, names them for the launcher's servers (Core-Launcher #8), and no other setting
    // (the commit is the running code's, tests/core-status.test.js).
    const status = (await get(backend.port, "/core/api/status")).body;
    assert.deepEqual(Object.keys(status).sort(), ["commit", "name", "newestBuild", "serverRegions", "version"]);
    assert.deepEqual(status.serverRegions, ["OCE", "BR"]);
    assert.deepEqual((await post(backend.port, "/admin/api/matchmaking/actions/reset-defaults", undefined, {})).body.serverRegions, []);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// Core-Backend #122: the admin panel's matchmaking waits, and late joining during a CoreV2 gameserver's warmup
// (services/matchmaking/warmup.js).
const settingsOf = (backend, body) => (body === undefined ? get(backend.port, "/admin/api/settings") : post(backend.port, "/admin/api/settings", undefined, body));
const reportWarmup = (backend, token, body) => post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", token, body);

// A party queued for Duos in NA, past Connecting and Waiting: one member's ticket (party: the party's players).
async function queueParty(backend, player, party = [player]) {
  const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=` +
    `${party.map(({ accountId }) => accountId).join(",")}&bucketId=858118782:0:NA:10&player.platform=Windows`, player.token);
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  for (let index = 0; index < 2; index++) await connection.next();
  return connection;
}

test("the gather time, warmup, late joining and region fallback are settings, kept over a restart and set from config.json (#122, #123)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-mmwait-"));
  let backend = await startBackend({ dataDir });
  try {
    let saved = (await settingsOf(backend)).body;
    // Today's behaviour: 10 s to gather, a 120 s warmup (CoreV2 #256), no late joining, another region when theirs has
    // no server.
    assert.deepEqual([saved.matchmakingGatherSeconds, saved.warmupSeconds, saved.lateJoin, saved.regionFallback], [10, 120, false, true]);
    saved = (await settingsOf(backend, { matchmakingGatherSeconds: "25", warmupSeconds: 90, lateJoin: true, regionFallback: false })).body;
    assert.deepEqual([saved.matchmakingGatherSeconds, saved.warmupSeconds, saved.lateJoin, saved.regionFallback], [25, 90, true, false]);
    // Out of range, not a whole number or not a switch: ignored.
    saved = (await settingsOf(backend, { matchmakingGatherSeconds: 301, warmupSeconds: 5, lateJoin: "yes", regionFallback: "yes" })).body;
    assert.deepEqual([saved.matchmakingGatherSeconds, saved.warmupSeconds, saved.lateJoin, saved.regionFallback], [25, 90, true, false]);
    saved = (await settingsOf(backend, { matchmakingGatherSeconds: 1.5, warmupSeconds: 1801 })).body;
    assert.deepEqual([saved.matchmakingGatherSeconds, saved.warmupSeconds], [25, 90]);
    backend.close();
    backend = await startBackend({ dataDir });
    saved = (await settingsOf(backend)).body;
    assert.deepEqual([saved.matchmakingGatherSeconds, saved.warmupSeconds, saved.lateJoin, saved.regionFallback], [25, 90, true, false]);
    // A blank warmup is the game's again.
    saved = (await settingsOf(backend, { warmupSeconds: "" })).body;
    assert.equal(saved.warmupSeconds, null);
  } finally {
    backend.close();
  }

  backend = await startBackend({ matchmakingGatherSeconds: 0, warmupSeconds: 45, lateJoin: true, regionFallback: false });
  try {
    const saved = (await settingsOf(backend)).body;
    assert.deepEqual([saved.matchmakingGatherSeconds, saved.warmupSeconds, saved.lateJoin, saved.regionFallback], [0, 45, true, false]);
  } finally {
    backend.close();
  }
});

test("the warmup is 120 s by default, and a saved settings file keeps its own length, the game's too (CoreV2 #256)", async () => {
  // Saved before the default changed: the game's (null) and a length of its own are kept; a file without one, or with
  // one out of range, gets the default.
  for (const [saved, expected] of [[{ warmupSeconds: null }, null], [{ warmupSeconds: 45 }, 45], [{}, 120], [{ warmupSeconds: 5 }, 120]]) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-warmup-default-"));
    fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify({ matchmakingGatherSeconds: 10, ...saved }));
    const backend = await startBackend({ dataDir });
    try {
      assert.equal((await settingsOf(backend)).body.warmupSeconds, expected, JSON.stringify(saved));
    } finally {
      backend.close();
    }
  }
  // A new install has the default; a blank length is the game's.
  const backend = await startBackend({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-warmup-default-")) });
  try {
    assert.equal((await settingsOf(backend)).body.warmupSeconds, 120);
    await settingsOf(backend, { warmupSeconds: null });
    assert.equal((await settingsOf(backend)).body.warmupSeconds, null);
  } finally {
    backend.close();
  }
});

test("a match forms for the panel's gather time, which is the queue's ETA (#122)", async () => {
  const backend = await startBackend();
  const connections = [];
  try {
    await settingsOf(backend, { matchmakingGatherSeconds: 3 });
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const player = await userLogin(backend.port, "GatherPlayer");
    const started = Date.now();
    const connection = await queueParty(backend, player);
    connections.push(connection);
    // 3 s to gather, and 1 s more before Play.
    assert.equal(JSON.parse(await connection.next()).payload.estimatedWaitSec, 4);
    await nextOf(na.connection, "AssignMatch");
    const took = Date.now() - started;
    assert.ok(took >= 2800 && took < 4500, `assigned after ${took} ms`);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("only a gameserver reports its warmup, and hears the warmup time (#122)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "WarmupPlayer");
    assert.equal((await reportWarmup(backend, player.token, { phase: "Setup", accountIds: [] })).status, 403);
    assert.equal((await reportWarmup(backend, undefined, { phase: "Setup" })).status, 401);
    const token = await dedicatedServerToken(backend.port);
    assert.deepEqual((await reportWarmup(backend, token, { phase: "Setup", accountIds: [] })).body,
      { warmupSeconds: 120, lateJoin: false, sessionId: null, open: false, maxPlayers: null, parties: [], squads: [], noFill: [], bots: null, botsMode: null, stormDestructionPercent: 10, resultsOnce: true, progressOnce: true });
    await settingsOf(backend, { warmupSeconds: 300 });
    assert.equal((await reportWarmup(backend, token, { phase: "Setup", accountIds: [] })).body.warmupSeconds, 300);
    await settingsOf(backend, { warmupSeconds: "" });
    assert.equal((await reportWarmup(backend, token, { phase: "Setup", accountIds: [] })).body.warmupSeconds, null);
  } finally {
    backend.close();
  }
});

test("with late joining on, a match in its warmup takes the parties that queue after it (#122)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    const token = await dedicatedServerToken(backend.port);
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const first = await userLogin(backend.port, "LateFirst");
    connections.push(await queueParty(backend, first));
    const assign = await nextOf(na.connection, "AssignMatch");
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await na.connection.next(), null);

    // Off (the default), the server's report opens nothing, and a party that queues waits for a free server.
    let answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([answer.sessionId, answer.open, answer.lateJoin], [na.session.id, false, false]);
    const waiter = await userLogin(backend.port, "LateWaiter");
    const waiting = await queueParty(backend, waiter);
    connections.push(waiting);
    assert.equal(JSON.parse(await waiting.next()).payload.state, "Queued");

    // On, the match opens, and the waiting party is sent to it straight away.
    await settingsOf(backend, { lateJoin: true });
    answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([answer.sessionId, answer.open, answer.maxPlayers], [na.session.id, true, 100]);
    const play = await nextOf(waiting, "Play");
    assert.deepEqual([play.payload.sessionId, play.payload.matchId], [na.session.id, assign.payload.matchId]);

    // A party's members, each with their own ticket, go together, the second even once late joining is off; the report
    // names the parties sent, for the server's teams.
    const leader = await userLogin(backend.port, "LateLeader");
    const mate = await userLogin(backend.port, "LateMate");
    const leaderConnection = await queueParty(backend, leader, [leader, mate]);
    connections.push(leaderConnection);
    assert.equal((await nextOf(leaderConnection, "Play")).payload.sessionId, na.session.id);
    await settingsOf(backend, { lateJoin: false });
    const mateConnection = await queueParty(backend, mate, [leader, mate]);
    connections.push(mateConnection);
    assert.equal((await nextOf(mateConnection, "Play")).payload.sessionId, na.session.id);
    await settingsOf(backend, { lateJoin: true });
    answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId, waiter.accountId], secondsLeft: 50 })).body;
    assert.deepEqual(answer.parties, [[first.accountId], [waiter.accountId], [leader.accountId, mate.accountId]]);
    assert.deepEqual(answer.squads, [[first.accountId]]);

    // Too little of the warmup left to load in: a party waits for a new match.
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId, waiter.accountId, leader.accountId], secondsLeft: 10 });
    const tooLate = await userLogin(backend.port, "LateTooLate");
    const tooLateConnection = await queueParty(backend, tooLate);
    connections.push(tooLateConnection);
    assert.equal(JSON.parse(await tooLateConnection.next()).payload.state, "Queued");
    // Once the bus has left the match takes nobody, even with time reported.
    answer = (await reportWarmup(backend, token, { phase: "Aircraft", accountIds: [first.accountId], secondsLeft: 0 })).body;
    assert.deepEqual([answer.sessionId, answer.open], [na.session.id, false]);
    // The next free server takes the party that waited.
    const next = await regionServer(backend, "CoreServer2", "NA");
    connections.push(next.connection);
    assert.deepEqual((await nextOf(next.connection, "AssignMatch")).payload.teams, [[[tooLate.accountId]]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// Party Royale: no warmup, and its playlist has bAllowJoinInProgress and bSkipWarmup (15.50's Playlist_Papaya, MaxPlayers 48).
test("a running match that is joined in progress takes parties up to its playlist's players, with late joining off", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 0, lateJoin: false });
  const connections = [];
  try {
    const token = await dedicatedServerToken(backend.port);
    const server = await regionServer(backend, "CoreServer1", "NA");
    connections.push(server.connection);
    const [first, second, third, fourth, fifth, mateOne, mateTwo] = await Promise.all(["JipOne", "JipTwo", "JipThree", "JipFour", "JipFive", "JipMateOne", "JipMateTwo"]
      .map((name) => userLogin(backend.port, name)));
    connections.push(await queueParty(backend, first, [first, second]));
    const assign = await nextOf(server.connection, "AssignMatch");
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await server.connection.next(), null);
    const report = async (players, extra = { joinInProgress: true, playlistMaxPlayers: 4 }) => (await reportWarmup(backend, token,
      { phase: "None", accountIds: players.map(({ accountId }) => accountId), secondsLeft: 0, sessionId: server.session.id, ...extra })).body;
    const queue = async (player, party) => {
      const connection = await queueParty(backend, player, party);
      connections.push(connection);
      return connection;
    };
    const joins = async (connection) => assert.equal((await nextOf(connection, "Play")).payload.sessionId, server.session.id);
    const waits = async (connection) => assert.equal(JSON.parse(await connection.next()).payload.state, "Queued");
    // The answer names the parties sent to the match.
    const wasSent = ({ accountId }) => answer.parties.some((party) => party[0] === accountId);

    // A server from before it names no joinInProgress: closed, as any match without a warmup was.
    let answer = await report([first, second], {});
    assert.deepEqual([answer.sessionId, answer.open], [server.session.id, false]);
    const early = await queue(third);
    await waits(early);

    // The playlist takes players: the waiting one goes in. The first two count while they load.
    answer = await report([]);
    assert.deepEqual([answer.open, answer.maxPlayers, answer.lateJoin], [true, 4, false]);
    await joins(early);
    // One place left: a party of two waits together, and one player takes it.
    const pair = await queue(mateOne, [mateOne, mateTwo]);
    await waits(pair);
    await joins(await queue(fourth));
    answer = await report([first, second, third, fourth]);
    assert.deepEqual([wasSent(fourth), wasSent(mateOne)], [true, false]);

    // One leaves: the pair still doesn't fit, a player alone takes the place, and who left has no claim to it.
    await report([second, third, fourth]);
    await joins(await queue(fifth));
    const back = await queue(first);
    await waits(back);
    answer = await report([second, third, fourth]);
    assert.deepEqual([wasSent(fifth), wasSent(mateOne), answer.parties.some((party) => party.length === 1 && party[0] === first.accountId)], [true, false, false]);
    back.close();

    // Two have left: the pair goes in, on one team.
    answer = await report([second, fifth]);
    await joins(pair);
    answer = await report([second, fifth]);
    assert.ok(answer.parties.some((party) => party.length === 2 && party.includes(mateOne.accountId) && party.includes(mateTwo.accountId)));

    // Everybody has left: the match still takes players, those who were in it too.
    await report([second, fifth, mateOne, mateTwo]);
    answer = await report([]);
    assert.deepEqual([answer.sessionId, answer.open], [server.session.id, true]);
    await joins(await queue(third));
    // Its end: nobody more.
    answer = await report([third], {});
    assert.equal(answer.open, false);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a match joined in progress takes no more players than its server, and a Battle Royale one stays closed", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 0, lateJoin: false });
  const connections = [];
  try {
    const token = await dedicatedServerToken(backend.port);
    const server = await regionServer(backend, "CoreServer1", "NA");
    const player = await regionPlayer(backend, "JipRoom", "NA");
    connections.push(server.connection, player.connection);
    const assign = await nextOf(server.connection, "AssignMatch");
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    await nextOf(player.connection, "Play");
    const report = async (body) => (await reportWarmup(backend, token, { phase: "None", accountIds: [player.accountId], secondsLeft: 0, sessionId: server.session.id, ...body })).body;
    for (const phase of ["None", "Warmup", "Aircraft", "SafeZones"]) assert.equal((await report({ phase, secondsLeft: 30 })).open, false, phase);
    assert.equal((await report({ joinInProgress: true })).open, false, "without the playlist's players");
    const answer = await report({ joinInProgress: true, playlistMaxPlayers: 150 });
    assert.deepEqual([answer.open, answer.maxPlayers], [true, 100]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// A lobby party of the party service (services/party/parties.js): its captain's, joined by the others.
async function lobbyParty(backend, [captain, ...others]) {
  const joinInfo = ({ accountId }) => ({ connection: { id: `${accountId}@prod.ol.epicgames.com/V2:Fortnite:WIN::${accountId}`, meta: {} }, meta: {} });
  const party = (await post(backend.port, "/party/api/v1/Fortnite/parties", captain.token, { config: { joinability: "OPEN", max_size: 16 }, join_info: joinInfo(captain), meta: {} })).body;
  for (const other of others) {
    const joined = await post(backend.port, `/party/api/v1/Fortnite/parties/${party.id}/members/${other.accountId}/join`, other.token, joinInfo(other));
    assert.equal(joined.body.status, "JOINED");
  }
}

test("friends in one lobby party are one party in the match, though their tickets name only themselves (Core-Launcher #36)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300, lateJoin: true });
  const connections = [];
  try {
    const token = await dedicatedServerToken(backend.port);
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const [one, two, three, four] = [await userLogin(backend.port, "LobbyOne"), await userLogin(backend.port, "LobbyTwo"),
      await userLogin(backend.port, "LobbyThree"), await userLogin(backend.port, "LobbyFour")];
    await lobbyParty(backend, [one, two]);
    await lobbyParty(backend, [three, four]);
    // Queued together: one party, on one team (Duos).
    connections.push(await queueParty(backend, one), await queueParty(backend, two), await queueParty(backend, three));
    const assign = await nextOf(na.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams, [[[one.accountId, two.accountId]], [[three.accountId]]]);

    // Their friend queues while the match goes to its server, with another one free: they hold for the friend's.
    const other = await regionServer(backend, "CoreServer2", "NA");
    connections.push(other.connection);
    const late = await queueParty(backend, four);
    connections.push(late);
    assert.equal(JSON.parse(await late.next()).payload.state, "Queued");
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await na.connection.next(), null);
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [one.accountId], secondsLeft: 60 });
    assert.equal((await nextOf(late, "Play")).payload.sessionId, na.session.id);
    const answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [one.accountId], secondsLeft: 59 })).body;
    assert.deepEqual(answer.parties, [[one.accountId, two.accountId], [three.accountId, four.accountId]]);
    assert.deepEqual(answer.squads, [[one.accountId, two.accountId], [three.accountId]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("the assigned squads count up across a large team game's teams", () => {
  const parties = [["a", "b", "c", "d"], ["e", "f"], ["g"]].map((players) => ({ players, fill: false }));
  const teams = formTeams(parties, { maxTeamCount: 2, maxTeamSize: 50, maxSquadSize: 4 }, { teamsAreSquads: false });
  assert.deepEqual(assignedSquads(teams), [["a", "b", "c", "d"], ["e", "f"], ["g"]]);
  assert.deepEqual(assignedSquads(formTeams(parties, { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 }, { teamsAreSquads: false })), [["a", "b", "c", "d"], ["e", "f"], ["g"]]);
});

test("a player who queues again goes back to their match during its warmup, and to a new one once its bus has left", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    const token = await dedicatedServerToken(backend.port);
    const first = await regionServer(backend, "CoreServer1", "NA");
    connections.push(first.connection);
    const player = await userLogin(backend.port, "QueuesAgain");
    connections.push(await queueParty(backend, player));
    const assign = await nextOf(first.connection, "AssignMatch");
    first.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await first.connection.next(), null);
    const second = await regionServer(backend, "CoreServer2", "NA");
    connections.push(second.connection);

    // The join failed while the match is in its warmup: the server still has their place.
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [player.accountId], secondsLeft: 60 });
    const again = await queueParty(backend, player);
    connections.push(again);
    assert.equal((await nextOf(again, "Play")).payload.sessionId, first.session.id);

    // allowBackfill is the playlist's, kept with the match for the rejoin check; a report without it leaves it.
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [player.accountId], secondsLeft: 60, allowBackfill: false });
    await reportWarmup(backend, token, { phase: "Aircraft", accountIds: [player.accountId], secondsLeft: 0 });
    const savedMatch = () => JSON.parse(fs.readFileSync(path.join(backend.dataDir, "matchmaking", "sessions.json"), "utf8")).sessions.find(({ id }) => id === first.session.id).match;
    for (let tries = 0; tries < 100 && savedMatch().started !== true; tries++) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual([savedMatch().started, savedMatch().allowBackfill], [true, false]);
    connections.push(await queueParty(backend, player));
    assert.deepEqual((await nextOf(second.connection, "AssignMatch")).payload.teams, [[[player.accountId]]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a match that runs on while the backend restarts still counts under its server limit, and its warmup report finds it", async () => {
  let backend = await startBackend({ matchmakingGatherMs: 200, regionFallback: false });
  const connections = [];
  try {
    const first = await regionServer(backend, "CoreServer1", "NA");
    connections.push(first.connection);
    const player = await userLogin(backend.port, "RunsOn");
    connections.push(await queueParty(backend, player));
    const assign = await nextOf(first.connection, "AssignMatch");
    first.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await first.connection.next(), null);

    backend = await backend.restart();
    const answer = (await reportWarmup(backend, await dedicatedServerToken(backend.port), { phase: "Warmup", accountIds: [player.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([answer.sessionId, answer.maxPlayers], [first.session.id, 100]);
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 1 } } });
    const second = await regionServer(backend, "CoreServer2", "NA");
    connections.push(second.connection);
    const waiter = await userLogin(backend.port, "WaitsForRoom");
    connections.push(await queueParty(backend, waiter));
    let assigned = null;
    const next = nextOf(second.connection, "AssignMatch").then((message) => { assigned = message; });
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal(assigned, null);
    // The match ends: there is room.
    await del(backend.port, `/fortnite/api/matchmaking/session/${first.session.id}`, await dedicatedServerToken(backend.port));
    await next;
    assert.deepEqual(assigned.payload.teams, [[[waiter.accountId]]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a match whose server went while the backend was down holds no place under the server limit, though its session waits for it", async () => {
  let backend = await startBackend({ matchmakingGatherMs: 200, regionFallback: false });
  const connections = [];
  try {
    const first = await regionServer(backend, "CoreServer1", "NA");
    connections.push(first.connection);
    const player = await userLogin(backend.port, "ServerGone");
    connections.push(await queueParty(backend, player));
    const assign = await nextOf(first.connection, "AssignMatch");
    first.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal(await first.connection.next(), null);
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 1 } } });

    backend = await backend.restart({ beforeStart: () => {
      const file = path.join(backend.dataDir, "matchmaking", "sessions.json");
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const session of saved.sessions) session.lastUpdated = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      fs.writeFileSync(file, JSON.stringify(saved));
    } });
    assert.equal((await get(backend.port, `/fortnite/api/matchmaking/session/${first.session.id}`, await dedicatedServerToken(backend.port))).status, 200);
    const second = await regionServer(backend, "CoreServer2", "NA");
    connections.push(second.connection);
    const next = await userLogin(backend.port, "TakesThePlace");
    connections.push(await queueParty(backend, next));
    assert.deepEqual((await nextOf(second.connection, "AssignMatch")).payload.teams, [[[next.accountId]]]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a party sent to a match in its warmup is queued first, which its client needs to take the assignment, then finds and joins the session (#122)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200, lateJoin: true });
  const connections = [];
  try {
    const token = await dedicatedServerToken(backend.port);
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    // The first player is assigned the normal way: queued, then the match forms and the server takes it.
    const first = await userLogin(backend.port, "WarmupFirst");
    const firstClient = await gameClient(backend, first);
    connections.push(firstClient.connection);
    const assign = await nextOf(na.connection, "AssignMatch");
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    const firstFlow = await firstClient.flow;
    assert.deepEqual([firstFlow.state, firstFlow.sessionId, firstFlow.error], ["Finished", na.session.id, null]);
    await joinAssigned(backend, first, na.session.id);

    // The server registers its player and starts its session, and is on its warmup island ("waiting for players 1:26").
    await post(backend.port, `/fortnite/api/matchmaking/session/${na.session.id}/players`, na.token, { publicPlayers: [first.accountId], privatePlayers: [] });
    assert.equal((await post(backend.port, `/fortnite/api/matchmaking/session/${na.session.id}/start`, na.token, {})).status, 204);
    const answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId], secondsLeft: 86 })).body;
    assert.deepEqual([answer.sessionId, answer.open], [na.session.id, true]);

    // A player who queues now is sent straight to it. Without Queued first, SessionAssignment found their client in
    // WaitingForParty: "Error communicating with the matchmaking service".
    const second = await userLogin(backend.port, "WarmupSecond");
    const secondClient = await gameClient(backend, second);
    connections.push(secondClient.connection);
    const secondFlow = await secondClient.flow;
    assert.deepEqual(secondFlow.seen, ["Connecting", "Waiting", "Queued", "SessionAssignment", "Play"]);
    assert.deepEqual([secondFlow.state, secondFlow.sessionId, secondFlow.error], ["Finished", na.session.id, null]);
    const session = await joinAssigned(backend, second, na.session.id);
    assert.equal(session.started, true);

    // A party's members, each with their own ticket: the second follows the first without queueing either.
    const leader = await userLogin(backend.port, "WarmupLeader");
    const mate = await userLogin(backend.port, "WarmupMate");
    const leaderClient = await gameClient(backend, leader, { party: [leader, mate] });
    connections.push(leaderClient.connection);
    assert.equal((await leaderClient.flow).error, null);
    const mateClient = await gameClient(backend, mate, { party: [leader, mate] });
    connections.push(mateClient.connection);
    const mateFlow = await mateClient.flow;
    assert.deepEqual([mateFlow.state, mateFlow.sessionId, mateFlow.error], ["Finished", na.session.id, null]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// A player on a build (its User-Agent's changelist) queued for Duos in NA, past Connecting and Waiting.
async function queueOnBuild(backend, player, changelist) {
  const ticket = await send({ host: "127.0.0.1", port: backend.port,
    path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=858118782:0:NA:10&player.platform=Windows`,
    headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-CL-${changelist}`, Authorization: `bearer ${player.token}` } });
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  for (let index = 0; index < 2; index++) await connection.next();
  return connection;
}

// Queued's match start countdown (#160): [Players Connected, seconds until the match starts].
const startOf = (message) => ["ticket.status.numQueued", "ticket.status.matchStartDelay"].map((key) => message.payload.status[key]);

test("the match start countdown is 1.7.2's to 2.4.2's: 2.5 (CL-3889387) dropped it (#160)", () => {
  for (const build of [3700114, 3790078, 3825894, 3870737, "3870737"]) assert.ok(showsMatchStart(build), build);
  for (const build of [3532353, 3541083, 3889387, 4000000, null, undefined, "unknown"]) assert.ok(!showsMatchStart(build), build);
});

test("1.7.2 to 2.4.2's players in a forming match hear its players and the countdown to its bus; 2.5's, and all with the setting off, the queue (#160)", async () => {
  const backend = await startBackend();
  const connections = [];
  try {
    await settingsOf(backend, { matchmakingGatherSeconds: 5 });
    assert.equal((await settingsOf(backend)).body.matchStartCountdown, true);
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const old = await userLogin(backend.port, "StartOld");
    const newer = await userLogin(backend.port, "StartNewer");
    const oldConnection = await queueOnBuild(backend, old, 3700114);
    connections.push(oldConnection);
    // 5 s to gather and 1 s to Play, 25 s to reach the island (#167), then the early countdown (15 s) once the match's
    // players are in (late joining off).
    let queued = JSON.parse(await oldConnection.next());
    assert.equal(queued.payload.state, "Queued");
    assert.deepEqual(startOf(queued), ["1", "46"]);
    assert.equal(queued.payload.estimatedWaitSec, 6);

    // A 2.5 player joins the match: theirs is the queue as before; the 1.7.2 player's players connected count them.
    const newerConnection = await queueOnBuild(backend, newer, 3889387);
    connections.push(newerConnection);
    const newerQueued = JSON.parse(await newerConnection.next());
    assert.equal(newerQueued.payload.state, "Queued");
    assert.deepEqual(newerQueued.payload.status, {});
    do queued = JSON.parse(await oldConnection.next()); while (startOf(queued)[0] !== "2");
    assert.ok(Number(startOf(queued)[1]) <= 46, startOf(queued)[1]);

    // The panel's buffer (#167): 0 leaves the gather time and the early countdown alone.
    await settingsOf(backend, { matchStartBufferSeconds: 0 });
    assert.equal((await settingsOf(backend)).body.matchStartBufferSeconds, 0);
    do queued = JSON.parse(await oldConnection.next()); while (Number(startOf(queued)[1]) > 21);
    assert.ok(Number(startOf(queued)[1]) >= 15, startOf(queued)[1]);

    // Off, 1.7.2's queue is as before.
    await settingsOf(backend, { matchStartCountdown: false });
    assert.equal((await settingsOf(backend)).body.matchStartCountdown, false);
    do queued = JSON.parse(await oldConnection.next()); while (queued.payload.state === "Queued" && Object.keys(queued.payload.status).length);
    assert.equal(queued.payload.state, "Queued");
    assert.deepEqual(queued.payload.status, {});
    await nextOf(na.connection, "AssignMatch");
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("with player bots on, the countdown runs to the warmup's end, which the gameserver keeps in full for them (CoreV2 #256)", async () => {
  const backend = await startBackend();
  const connections = [];
  try {
    await settingsOf(backend, { matchmakingGatherSeconds: 5, bots: { forcePlayerAIs: true, count: 50 } });
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const player = await userLogin(backend.port, "StartBots");
    const connection = await queueOnBuild(backend, player, 3700114);
    connections.push(connection);
    // 5 s to gather, 1 s to Play, 25 s to reach the island (#167) and the default 120 s warmup, not the early countdown.
    assert.deepEqual(startOf(JSON.parse(await connection.next())), ["1", "151"]);
    // Bots off again: the early countdown (late joining off).
    await settingsOf(backend, { bots: { forcePlayerAIs: false } });
    let queued;
    do queued = JSON.parse(await connection.next()); while (Number(startOf(queued)[1]) > 46);
    assert.ok(Number(startOf(queued)[1]) >= 40, startOf(queued)[1]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a match of a mode the panel has bots off in gets none, whatever playlist its server reports (Core-Backend #352)", async () => {
  const backend = await startBackend();
  const connections = [];
  try {
    await settingsOf(backend, { matchmakingGatherSeconds: 1, bots: { forcePlayerAIs: true, count: 50, modes: { duo: false } } });
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const player = await userLogin(backend.port, "DuoNoBots");
    const connection = await queueOnBuild(backend, player, 3700114);
    connections.push(connection);
    // No bots in Duos: the early countdown (late joining off), not the warmup in full.
    assert.ok(Number(startOf(JSON.parse(await connection.next()))[1]) < 60);
    const assign = await nextOf(na.connection, "AssignMatch");
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    // The match's playlist wins over the one its server reports.
    const token = await dedicatedServerToken(backend.port);
    const answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [player.accountId], secondsLeft: 60, playlistId: 2 })).body;
    assert.deepEqual([answer.bots, answer.botsMode], [null, { id: "duo", enabled: false }]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("with late joining on, the countdown runs to the warmup's end: the panel's length, the game's as reported, or a running warmup's time left (#160)", async () => {
  const backend = await startBackend({ lateJoin: true });
  const connections = [];
  try {
    await settingsOf(backend, { matchmakingGatherSeconds: 3, warmupSeconds: 60 });
    const token = await dedicatedServerToken(backend.port);
    const na = await regionServer(backend, "CoreServer1", "NA");
    connections.push(na.connection);
    const first = await userLogin(backend.port, "StartFirst");
    const firstConnection = await queueOnBuild(backend, first, 3825894);
    connections.push(firstConnection);
    // 3 s to gather, 1 s to Play, 25 s to reach the island (#167) and the panel's 60 s warmup.
    assert.deepEqual(startOf(JSON.parse(await firstConnection.next())), ["1", "89"]);
    // The game's length (no panel length) isn't known until a server reports its warmup: the gather time and the buffer.
    await settingsOf(backend, { warmupSeconds: null });
    let queued;
    do queued = JSON.parse(await firstConnection.next()); while (Number(startOf(queued)[1]) > 29);
    const assign = await nextOf(na.connection, "AssignMatch");
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(firstConnection, "Play")).payload.sessionId, na.session.id);

    // On its island (the game's 90 s warmup, 40 s left): a party that queues now hears the warmup's time left and the
    // match's players, itself among them, before it is sent: the time left is the island's own, with no buffer (#167).
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId], secondsLeft: 90 });
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [first.accountId], secondsLeft: 40 });
    const second = await userLogin(backend.port, "StartSecond");
    const secondConnection = await queueOnBuild(backend, second, 3870737);
    connections.push(secondConnection);
    queued = JSON.parse(await secondConnection.next());
    assert.equal(queued.payload.state, "Queued");
    assert.equal(startOf(queued)[0], "2");
    assert.ok(["39", "40"].includes(startOf(queued)[1]), startOf(queued)[1]);
    assert.equal(JSON.parse(await secondConnection.next()).payload.state, "SessionAssignment");
    assert.equal((await nextOf(secondConnection, "Play")).payload.sessionId, na.session.id);

    // The next match, on the game's length its build's servers reported: 90 s after the gather time and the buffer.
    await reportWarmup(backend, token, { phase: "Aircraft", accountIds: [first.accountId], secondsLeft: 0 });
    const next = await regionServer(backend, "CoreServer2", "NA");
    connections.push(next.connection);
    const third = await userLogin(backend.port, "StartThird");
    const thirdConnection = await queueOnBuild(backend, third, 3790078);
    connections.push(thirdConnection);
    assert.deepEqual(startOf(JSON.parse(await thirdConnection.next())), ["1", "119"]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// Core-Backend #186: the lobby's custom matchmaking key (player.option.customKey), from 2.4.
async function queueWithKey(backend, player, customKey, party = [player]) {
  const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=` +
    `${party.map(({ accountId }) => accountId).join(",")}&bucketId=858118782:0:NA:10&player.platform=Windows` +
    (customKey ? `&player.option.customKey=${encodeURIComponent(customKey)}` : ""), player.token);
  if (ticket.status !== 200) return { ticket };
  return { ticket, connection: await matchmakingClient(backend.port, authorizationOf(ticket.body)) };
}
const allowCustomKeys = (backend, player, allowed = true) => post(backend.port, `/admin/api/accounts/${player.accountId}/custom-matchmaking`, undefined, { allowed });

test("a custom key outside 4 to 16 characters is refused at the ticket, as Epic's service did (#186)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ShortKey");
    for (const key of ["abc", "x".repeat(17)]) {
      const { ticket } = await queueWithKey(backend, player, key);
      assert.equal(ticket.status, 400);
      assert.equal(ticket.body.errorCode, "errors.com.epicgames.fortnite.invalid_custom_match_key");
    }
  } finally {
    backend.close();
  }
});

test("players with the same custom key share a match of their own; a key no allowed player opened is not supported (#186)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 600 });
  const connections = [];
  try {
    const first = await regionServer(backend, "CoreServer1", "NA");
    const second = await regionServer(backend, "CoreServer2", "NA");
    connections.push(first.connection, second.connection);
    const host = await userLogin(backend.port, "KeyHost");
    const guest = await userLogin(backend.port, "KeyGuest");
    const stranger = await userLogin(backend.port, "KeyStranger");
    const publicPlayer = await userLogin(backend.port, "PublicPlayer");

    // Without the permission nobody opens a key: the service closes the connection with the client's error code.
    const early = await queueWithKey(backend, guest, "CoreKey1");
    connections.push(early.connection);
    assert.equal(await early.connection.next(), null);
    assert.deepEqual([early.connection.closeCode(), early.connection.closeReason()], [4000, "match.custom_key_not_supported"]);

    // The admin panel's permission, shown on the player and in the Matchmaking tab.
    const granted = await allowCustomKeys(backend, host);
    assert.equal(granted.body.customMatchmaking, true);
    assert.deepEqual((await get(backend.port, "/admin/api/matchmaking/overview")).body.customMatchmaking.map(({ displayName }) => displayName), ["KeyHost"]);

    const opened = await queueWithKey(backend, host, "CoreKey1");
    const joined = await queueWithKey(backend, guest, "CoreKey1");
    const refused = await queueWithKey(backend, stranger, "OtherKey");
    const unkeyed = await queueWithKey(backend, publicPlayer, null);
    connections.push(opened.connection, joined.connection, refused.connection, unkeyed.connection);
    assert.equal(await refused.connection.next(), null);
    assert.equal(refused.connection.closeReason(), "match.custom_key_not_supported");

    // The keyed match and the public one form on different servers, each with only its own players.
    const assigns = [await nextOf(first.connection, "AssignMatch"), await nextOf(second.connection, "AssignMatch")];
    const keyed = assigns.find((assign) => assign.payload.matchOptions["match.option.customKey"]);
    const open = assigns.find((assign) => !assign.payload.matchOptions["match.option.customKey"]);
    assert.ok(keyed && open);
    assert.equal(keyed.payload.matchOptions["match.option.customKey"], "CoreKey1");
    assert.deepEqual(keyed.payload.teams.flat(2).sort(), [host.accountId, guest.accountId].sort());
    assert.deepEqual(open.payload.teams.flat(2), [publicPlayer.accountId]);

    // Revoked, the player's key is no longer opened.
    assert.equal((await allowCustomKeys(backend, host, false)).body.customMatchmaking, false);
    const after = await queueWithKey(backend, host, "CoreKey2");
    connections.push(after.connection);
    assert.equal(await after.connection.next(), null);
    assert.equal(after.connection.closeReason(), "match.custom_key_not_supported");
  } finally {
    for (const connection of connections) connection?.close();
    backend.close();
  }
});

// A player on a build (its User-Agent's changelist) queued for Duos in NA with a custom key, past Connecting and Waiting.
async function queueWithKeyOn(backend, player, customKey, changelist, { region = "NA", playlist = 10 } = {}) {
  const ticket = await send({ host: "127.0.0.1", port: backend.port, method: "GET",
    path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
      `&bucketId=858118782:0:${region}:${playlist}&player.platform=Windows&player.option.customKey=${customKey}`,
    headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-CL-${changelist}`, Authorization: `bearer ${player.token}` } });
  assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  for (let index = 0; index < 2; index++) await connection.next();
  return connection;
}
const nextQueued = async (connection) => {
  let message;
  do message = JSON.parse(await connection.next()); while (message.payload?.state !== "Queued");
  return message;
};
const startMatchPress = JSON.stringify({ name: "Exec", payload: { command: "p.StartMatch" } });

test("from 3.2 a custom match's host sees Start Match, and the match waits for the press (#186)", async () => {
  assert.ok(!canStartMatch({ customKey: "CoreKey1", customKeyHost: true, build: 3915963 }));
  assert.ok(canStartMatch({ customKey: "CoreKey1", customKeyHost: true, build: 3935073 }));
  assert.ok(!canStartMatch({ customKey: "CoreKey1", customKeyHost: false, build: 4573279 }));
  assert.ok(!canStartMatch({ customKey: null, customKeyHost: true, build: 4573279 }));

  const backend = await startBackend({ matchmakingGatherMs: 300 });
  const connections = [];
  try {
    const na = await regionServer(backend, "StartServer1", "NA");
    connections.push(na.connection);
    const host = await userLogin(backend.port, "StartHost");
    const guest = await userLogin(backend.port, "StartGuest");
    await allowCustomKeys(backend, host);

    // The host's Queued carries canStartMatch, the guest's doesn't; the ETA is N/A (0) while the match waits.
    const hostConnection = await queueWithKeyOn(backend, host, "CoreKey1", 4573279);
    connections.push(hostConnection);
    const hostQueued = await nextQueued(hostConnection);
    assert.equal(hostQueued.payload.status["ticket.status.canStartMatch"], "true");
    assert.equal(hostQueued.payload.estimatedWaitSec, 0);
    const guestConnection = await queueWithKeyOn(backend, guest, "CoreKey1", 4573279);
    connections.push(guestConnection);
    assert.equal((await nextQueued(guestConnection)).payload.status["ticket.status.canStartMatch"], undefined);

    // Well past the gather time nothing is assigned: the server hears nothing.
    const assigned = nextOf(na.connection, "AssignMatch");
    const early = await Promise.race([assigned, new Promise((done) => setTimeout(() => done("none"), 1500))]);
    assert.equal(early, "none");

    // A guest's press does nothing; the host's assigns the match with both players.
    guestConnection.send(startMatchPress);
    await new Promise((done) => setTimeout(done, 500));
    assert.equal(await Promise.race([assigned, new Promise((done) => setTimeout(() => done("none"), 10))]), "none");
    hostConnection.send(startMatchPress);
    const assign = await assigned;
    assert.equal(assign.payload.matchOptions["match.option.customKey"], "CoreKey1");
    assert.deepEqual(assign.payload.teams.flat(2).sort(), [host.accountId, guest.accountId].sort());
    na.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(hostConnection, "Play")).payload.sessionId, na.session.id);
    assert.equal((await nextOf(guestConnection, "Play")).payload.sessionId, na.session.id);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a custom match has one host: the first allowed party to queue with its key; when it leaves the next allowed party hosts (#186)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300 });
  const connections = [];
  try {
    const na = await regionServer(backend, "HostServer1", "NA");
    connections.push(na.connection);
    const first = await userLogin(backend.port, "FirstHost");
    const second = await userLogin(backend.port, "SecondHost");
    await allowCustomKeys(backend, first);
    await allowCustomKeys(backend, second);

    // The first allowed party hosts; the second, allowed too, joins as a player without the button.
    const firstConnection = await queueWithKeyOn(backend, first, "CoreKey1", 4573279);
    connections.push(firstConnection);
    assert.equal((await nextQueued(firstConnection)).payload.status["ticket.status.canStartMatch"], "true");
    const secondConnection = await queueWithKeyOn(backend, second, "CoreKey1", 4573279);
    connections.push(secondConnection);
    assert.equal((await nextQueued(secondConnection)).payload.status["ticket.status.canStartMatch"], undefined);
    assert.equal((await nextQueued(firstConnection)).payload.status["ticket.status.canStartMatch"], "true");

    // The player's press does nothing.
    const assigned = nextOf(na.connection, "AssignMatch");
    secondConnection.send(startMatchPress);
    assert.equal(await Promise.race([assigned, new Promise((done) => setTimeout(() => done("none"), 1000))]), "none");

    // The host leaves: the second party hosts now and hears its button; the gather time doesn't start the match.
    firstConnection.close();
    let queued;
    do queued = await nextQueued(secondConnection); while (queued.payload.status["ticket.status.canStartMatch"] !== "true");
    assert.equal(await Promise.race([assigned, new Promise((done) => setTimeout(() => done("none"), 1000))]), "none");
    secondConnection.send(startMatchPress);
    assert.deepEqual((await assigned).payload.teams.flat(2), [second.accountId]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a custom match is its key's, mode's and region's: allowed players in different regions each host their own (#186)", async () => {
  assert.equal(customScopeOf({ customKey: null, bucketId: "858118782:0:NA:10" }), null);
  assert.equal(customScopeOf({ customKey: "CoreKey1", bucketId: "858118782:0:na:10" }), customScopeOf({ customKey: "CoreKey1", bucketId: "858118782:0:NA:10" }));
  assert.notEqual(customScopeOf({ customKey: "CoreKey1", bucketId: "858118782:0:NA:10" }), customScopeOf({ customKey: "CoreKey1", bucketId: "858118782:0:EU:10" }));
  assert.notEqual(customScopeOf({ customKey: "CoreKey1", bucketId: "858118782:0:NA:10" }), customScopeOf({ customKey: "CoreKey1", bucketId: "858118782:0:NA:2" }));

  const backend = await startBackend({ matchmakingGatherMs: 300 });
  const connections = [];
  try {
    // Only NA has servers: with the region fallback EU's players play on them, which used to put EU's host in NA's match.
    const first = await regionServer(backend, "ScopeServer1", "NA");
    const second = await regionServer(backend, "ScopeServer2", "NA");
    connections.push(first.connection, second.connection);
    const naHost = await userLogin(backend.port, "NaHost");
    const euHost = await userLogin(backend.port, "EuHost");
    const naGuest = await userLogin(backend.port, "NaGuest");
    const euGuest = await userLogin(backend.port, "EuGuest");
    const lost = await userLogin(backend.port, "LostGuest");
    await allowCustomKeys(backend, naHost);
    await allowCustomKeys(backend, euHost);

    // Same key and mode, different regions: each allowed player hosts a match of their own, both with the button.
    const naHostConnection = await queueWithKeyOn(backend, naHost, "CoreKey1", 4573279, { region: "NA" });
    connections.push(naHostConnection);
    assert.equal((await nextQueued(naHostConnection)).payload.status["ticket.status.canStartMatch"], "true");
    const euHostConnection = await queueWithKeyOn(backend, euHost, "CoreKey1", 4573279, { region: "EU" });
    connections.push(euHostConnection);
    assert.equal((await nextQueued(euHostConnection)).payload.status["ticket.status.canStartMatch"], "true");

    // Guests join the match of their own region; in a mode nobody opened the key in, they are refused.
    const naGuestConnection = await queueWithKeyOn(backend, naGuest, "CoreKey1", 4573279, { region: "NA" });
    const euGuestConnection = await queueWithKeyOn(backend, euGuest, "CoreKey1", 4573279, { region: "EU" });
    const lostConnection = await queueWithKeyOn(backend, lost, "CoreKey1", 4573279, { region: "NA", playlist: 2 });
    connections.push(naGuestConnection, euGuestConnection, lostConnection);
    assert.equal(await lostConnection.next(), null);
    assert.equal(lostConnection.closeReason(), "match.custom_key_not_supported");
    assert.equal((await nextQueued(naGuestConnection)).payload.status["ticket.status.canStartMatch"], undefined);
    assert.equal((await nextQueued(euGuestConnection)).payload.status["ticket.status.canStartMatch"], undefined);

    // Each host starts their own match, with their own region's players.
    const assigns = [nextOf(first.connection, "AssignMatch"), nextOf(second.connection, "AssignMatch")];
    naHostConnection.send(startMatchPress);
    euHostConnection.send(startMatchPress);
    const teams = (await Promise.all(assigns)).map((assign) => assign.payload.teams.flat(2).sort());
    const expected = [[naHost.accountId, naGuest.accountId].sort(), [euHost.accountId, euGuest.accountId].sort()];
    assert.deepEqual(teams.sort(), expected.sort());
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a custom match whose host leaves before Start Match goes on after the gather time; before 3.2 the gather time decides (#186)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300 });
  const connections = [];
  try {
    const first = await regionServer(backend, "LeaveServer1", "NA");
    connections.push(first.connection);
    const host = await userLogin(backend.port, "LeaveHost");
    const guest = await userLogin(backend.port, "LeaveGuest");
    await allowCustomKeys(backend, host);
    const hostConnection = await queueWithKeyOn(backend, host, "CoreKey1", 4573279);
    connections.push(hostConnection);
    await nextQueued(hostConnection);
    const guestConnection = await queueWithKeyOn(backend, guest, "CoreKey1", 4573279);
    connections.push(guestConnection);
    await nextQueued(guestConnection);
    hostConnection.close();
    const assign = await nextOf(first.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams.flat(2), [guest.accountId]);

    // 3.1 (CL-3915963) has no Start Match button: no canStartMatch, and the gather time assigns the match.
    const second = await regionServer(backend, "LeaveServer2", "NA");
    connections.push(second.connection);
    const oldHost = await userLogin(backend.port, "OldHost");
    await allowCustomKeys(backend, oldHost);
    const oldConnection = await queueWithKeyOn(backend, oldHost, "CoreKey2", 3915963);
    connections.push(oldConnection);
    assert.deepEqual((await nextQueued(oldConnection)).payload.status, {});
    assert.deepEqual((await nextOf(second.connection, "AssignMatch")).payload.teams.flat(2), [oldHost.accountId]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("the warmup answer carries the player bots to add when Force player AIs or Fill players' teams is on (CoreV2 #233)", async () => {
  const backend = await startBackend();
  try {
    const token = await dedicatedServerToken(backend.port);
    const ask = async () => (await reportWarmup(backend, token, { phase: "Setup", accountIds: [] })).body.bots;
    assert.equal(await ask(), null);
    await settingsOf(backend, { bots: { forcePlayerAIs: true, count: 30, level: 7, startingHealth: 80, startingShield: 20, eliminationsCountForQuests: false, botFightChance: 55 } });
    assert.deepEqual(await ask(), { count: 30, level: 7, health: 80, shield: 20, quests: false, fights: 55, teams: false, noFill: [] });
    // Fill players' teams works without Force player AIs: no bots on teams of their own then.
    await settingsOf(backend, { bots: { fillPlayerTeams: true } });
    assert.deepEqual(await ask(), { count: 30, level: 7, health: 80, shield: 20, quests: false, fights: 55, teams: true, noFill: [] });
    await settingsOf(backend, { bots: { forcePlayerAIs: false } });
    assert.deepEqual(await ask(), { count: 0, level: 7, health: 80, shield: 20, quests: false, fights: 55, teams: true, noFill: [] });
    await settingsOf(backend, { bots: { forcePlayerAIs: true, fillPlayerTeams: false } });
    // On with no bots asked for, and off with a count, send none.
    await settingsOf(backend, { bots: { count: 0 } });
    assert.equal(await ask(), null);
    await settingsOf(backend, { bots: { count: 30, forcePlayerAIs: false } });
    assert.equal(await ask(), null);
  } finally {
    backend.close();
  }
});

// Core-Backend #227: each region's hosting IPs and the custom matchmaking servers. The backend's reverse proxy mode
// stands in for gameservers on other IPs: each request names its server's IP in X-Forwarded-For.
const mmConfig = (backend, body) => post(backend.port, "/admin/api/matchmaking/config", undefined, body);
const behindProxy = (backend, on) => post(backend.port, "/admin/api/network", undefined, { behindProxy: on });
function proxied(backend, method, path, token, ip, body) {
  const headers = { "User-Agent": certUserAgent, Authorization: `bearer ${token}` };
  if (ip) headers["X-Forwarded-For"] = ip;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return send({ host: "127.0.0.1", port: backend.port, method, path, headers }, body === undefined ? undefined : JSON.stringify(body));
}
const sessionBody = (server, name, region) => ({ ownerId: server.accountId, ownerName: name, serverName: name, serverAddress: "127.0.0.1", serverPort: 7777,
  maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "858118782", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: region } });
// A Battle Royale server at ip (none: this PC) in a region, registered with the matchmaking service.
async function serverAt(backend, name, region, ip) {
  const server = await userLogin(backend.port, name);
  const created = await proxied(backend, "POST", "/fortnite/api/matchmaking/session", server.token, ip, sessionBody(server, name, region));
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const patterns = encodeURIComponent(`858118782:0:${region}:*,858118782:0:${region}:*:*:*`);
  const ticket = await proxied(backend, "GET", `/fortnite/api/game/v2/matchmakingservice/ticket/session/${created.body.id}?bucketIds=${patterns}&minPlayers=1&maxPlayers=100`, server.token, ip);
  assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  assert.equal(JSON.parse(await connection.next()).name, "Registered");
  return { ...server, session: created.body, connection };
}

test("a region's hosting IPs: a server from another IP is refused for it, through the proxy only in proxy mode (#227)", async () => {
  const backend = await startBackend();
  try {
    // Anything but IP addresses and CIDR ranges, or an unknown region, is refused.
    assert.equal((await mmConfig(backend, { regionHostingIps: { EU: ["eu.example.com"] } })).status, 400);
    assert.equal((await mmConfig(backend, { regionHostingIps: { MARS: ["203.0.113.0/24"] } })).status, 400);
    assert.equal((await mmConfig(backend, { regionHostingIps: { EU: "203.0.113.0/24" } })).status, 400);
    const saved = await mmConfig(backend, { regionHostingIps: { EU: ["203.0.113.0/24"] } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.regionHostingIps, { EU: ["203.0.113.0/24"] });

    // This PC (127.0.0.1) isn't one of EU's: its EU server is refused, its NA one (no IPs listed) isn't.
    const local = await userLogin(backend.port, "CoreServer1");
    const refused = await proxied(backend, "POST", "/fortnite/api/matchmaking/session", local.token, null, sessionBody(local, "CoreServer1", "gb"));
    assert.equal(refused.status, 403);
    assert.match(refused.body.errorMessage, /can't host for EU/);
    // The header is the client's to write while the backend isn't behind a proxy: it changes nothing.
    assert.equal((await proxied(backend, "POST", "/fortnite/api/matchmaking/session", local.token, "203.0.113.5", sessionBody(local, "CoreServer1", "EU"))).status, 403);
    const na = await proxied(backend, "POST", "/fortnite/api/matchmaking/session", local.token, null, sessionBody(local, "CoreServer1", "NA"));
    assert.equal(na.status, 200);
    // Moved to EU, it is refused too.
    const moved = await proxied(backend, "PUT", `/fortnite/api/matchmaking/session/${na.body.id}`, local.token, null, { attributes: { REGION_s: "EU" } });
    assert.equal(moved.status, 403);

    // Behind a proxy, the IP the proxy names: a Trusted Hosting IP in EU's range hosts for EU, one outside it doesn't.
    assert.equal((await behindProxy(backend, true)).body.behindProxy, true);
    await settingsOf(backend, { allowedHostingIps: ["127.0.0.1", "::1", "203.0.113.5", "198.51.100.9"] });
    const eu = await serverAt(backend, "CoreServer2", "EU", "203.0.113.5");
    eu.connection.close();
    const outsider = await userLogin(backend.port, "CoreServer3");
    assert.equal((await proxied(backend, "POST", "/fortnite/api/matchmaking/session", outsider.token, "198.51.100.9", sessionBody(outsider, "CoreServer3", "EU"))).status, 403);

    // A region's IPs listed after its server registered: its matchmaking ticket is refused.
    await mmConfig(backend, { regionHostingIps: { EU: ["203.0.113.0/24"], NA: ["192.0.2.0/24"] } });
    const patterns = encodeURIComponent("858118782:0:NA:*");
    const ticket = await proxied(backend, "GET", `/fortnite/api/game/v2/matchmakingservice/ticket/session/${na.body.id}?bucketIds=${patterns}&minPlayers=1&maxPlayers=100`, local.token, null);
    assert.equal(ticket.status, 403);
    // Emptied, a region takes any IP again.
    await mmConfig(backend, { regionHostingIps: {} });
    assert.equal((await proxied(backend, "POST", "/fortnite/api/matchmaking/session", outsider.token, "198.51.100.9", sessionBody(outsider, "CoreServer3", "EU"))).status, 200);
  } finally {
    backend.close();
  }
});

// CoreV2 #907: The Combine's free server was passed over for servers taking any playlist, registered before it.
test("a free server registered for the playlist itself comes before those taking any playlist", async () => {
  assert.ok(namesPlaylist("9199180:0:NA:Playlist_Crucible_Solo:**", "9199180:0:NAE:playlist_crucible_solo"));
  for (const pattern of ["9199180:0:NA:**", "9199180:0:NA:*", "9199180:0:NA:*:*:*", "9199180:0:NA:playlist_defaultsolo:**"]) {
    assert.ok(!namesPlaylist(pattern, "9199180:0:NAE:playlist_crucible_solo"), pattern);
  }
  const backend = await startBackend({ matchmakingGatherMs: 100 });
  const connections = [];
  const server = async (name, buckets) => {
    const registered = await regionServer(backend, name, "NA", buckets);
    connections.push(registered.connection);
    return registered;
  };
  const queue = async (name, playlist) => {
    const player = await userLogin(backend.port, name);
    const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
      `&bucketId=858118782:0:NAE:${playlist}&player.platform=Windows`, player.token);
    assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
    connections.push(await matchmakingClient(backend.port, authorizationOf(ticket.body)));
    return player.accountId;
  };
  const assigned = async ({ connection }) => (await nextOf(connection, "AssignMatch")).payload;
  try {
    const first = await server("CoreServer1", "858118782:0:NA:**");
    const second = await server("CoreServer2", "858118782:0:NA:**");
    const duos = await server("CoreServer3", "858118782:0:NA:playlist_defaultduo:**");

    const duo = await queue("DuoPlayer", "playlist_defaultduo");
    assert.deepEqual((await assigned(duos)).teams.flat(2), [duo]);
    // Any other playlist goes to the servers in the order they registered, and the playlist's next player, its server
    // playing, to one taking any.
    const solo = await queue("SoloPlayer", "playlist_defaultsolo");
    assert.deepEqual((await assigned(first)).teams.flat(2), [solo]);
    const next = await queue("NextDuoPlayer", "playlist_defaultduo");
    assert.deepEqual((await assigned(second)).teams.flat(2), [next]);
  } finally {
    for (const connection of connections) connection?.close();
    backend.close();
  }
});

test("custom matchmaking servers take only custom matches, their own first, public servers only with the fallback (#227)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300 });
  const connections = [];
  try {
    await behindProxy(backend, true);
    await settingsOf(backend, { allowedHostingIps: ["127.0.0.1", "::1", "203.0.113.5", "198.51.100.9"] });
    const host = await userLogin(backend.port, "KeptHost");
    await allowCustomKeys(backend, host);
    assert.match((await mmConfig(backend, { customMatchServers: [{ address: "203.0.113.5", keys: ["abc"] }] })).body.errorMessage, /between 4 and 16/);
    assert.match((await mmConfig(backend, { customMatchServers: [{ address: "203.0.113.5", accounts: ["NoSuchPlayer"] }] })).body.errorMessage, /No player named/);
    const saved = await mmConfig(backend, { customMatchServers: [{ address: "203.0.113.5", keys: ["CoreKey1"], accounts: ["KeptHost"] }] });
    assert.deepEqual(saved.body.customMatchServers, [{ address: "203.0.113.5", keys: ["CoreKey1"], accounts: [{ id: host.accountId, displayName: "KeptHost" }] }]);
    assert.equal(saved.body.customMatchFallback, false);

    // The public server registers first, so it comes first in the service's list.
    const open = await serverAt(backend, "CoreServer1", "NA", "198.51.100.9");
    const kept = await serverAt(backend, "CoreServer2", "NA", "203.0.113.5");
    connections.push(open.connection, kept.connection);

    // The custom match goes to its own server, and the public one never does.
    const publicPlayer = await userLogin(backend.port, "OpenPlayer");
    const unkeyed = await queueWithKey(backend, publicPlayer, null);
    connections.push(unkeyed.connection);
    assert.deepEqual((await nextOf(open.connection, "AssignMatch")).payload.teams.flat(2), [publicPlayer.accountId]);
    const keyed = await queueWithKey(backend, host, "CoreKey1");
    connections.push(keyed.connection);
    const assign = await nextOf(kept.connection, "AssignMatch");
    assert.equal(assign.payload.matchOptions["match.option.customKey"], "CoreKey1");
    kept.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(keyed.connection, "Play")).payload.sessionId, kept.session.id);

    // Its server busy, a match of its key waits for it (no fallback), while one of a key with no server of its own takes a
    // public server. The host's other key: the entry takes its matches too (the host is listed), so a second public
    // server is needed to see it.
    const spare = await serverAt(backend, "CoreServer3", "NA", "198.51.100.9");
    connections.push(spare.connection);
    await mmConfig(backend, { customMatchServers: [{ address: "203.0.113.5", keys: ["CoreKey1"] }] });
    // Another host: the first's own ticket would follow its party to its earlier match.
    const second = await userLogin(backend.port, "KeptHost2");
    await allowCustomKeys(backend, second);
    const waiting = await queueWithKey(backend, second, "CoreKey1");
    connections.push(waiting.connection);
    const other = await queueWithKey(backend, host, "OtherKey");
    connections.push(other.connection);
    const otherAssign = await nextOf(spare.connection, "AssignMatch");
    assert.equal(otherAssign.payload.matchOptions["match.option.customKey"], "OtherKey");
    spare.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: otherAssign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(other.connection, "Play")).payload.sessionId, spare.session.id);

    // CoreKey1's match is still waiting; with the fallback on it takes a public server.
    const free = await serverAt(backend, "CoreServer4", "NA", "198.51.100.9");
    connections.push(free.connection);
    const pending = nextOf(free.connection, "AssignMatch");
    const quiet = await Promise.race([pending, new Promise((resolve) => setTimeout(() => resolve(null), 1500))]);
    assert.equal(quiet, null);
    assert.equal((await mmConfig(backend, { customMatchFallback: true })).body.customMatchFallback, true);
    const fallback = await pending;
    assert.equal(fallback.payload.matchOptions["match.option.customKey"], "CoreKey1");
    assert.deepEqual(fallback.payload.teams.flat(2), [second.accountId]);
  } finally {
    for (const connection of connections) connection?.close();
    backend.close();
  }
});

// Core-Backend #282: a tournament event's dedicated servers and its own bots. While Solo Showdown's event runs, its
// matches play only on its servers, which take no other playlist's; the warmup answer gives its matches the event's bots.
const userAgent42 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.2-CL-4072250";
async function queueOn42(backend, player, playlistId) {
  const ticket = await send({ host: "127.0.0.1", port: backend.port, method: "GET",
    path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=858118782:0:NA:${playlistId}&player.platform=Windows`,
    headers: { "User-Agent": userAgent42, Authorization: `bearer ${player.token}` } });
  assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
  return matchmakingClient(backend.port, authorizationOf(ticket.body));
}

test("a tournament event's servers host only its playlist's matches, and its matches play with its own bots (#282)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    await behindProxy(backend, true);
    await settingsOf(backend, { allowedHostingIps: ["127.0.0.1", "::1", "203.0.113.5", "198.51.100.9"] });
    await mmConfig(backend, { modes: { soloShowdown: true } });
    // Anything but IPs or ranges, or a bot count past 100, is refused.
    assert.equal((await post(backend.port, "/admin/api/tournaments", undefined, { servers: ["tourney.example.com"] })).status, 400);
    assert.equal((await post(backend.port, "/admin/api/tournaments", undefined, { bots: { enabled: true, count: 101 } })).status, 400);
    const created = await post(backend.port, "/admin/api/tournaments", undefined, { name: "Showdown", servers: ["203.0.113.5"], bots: { enabled: true, count: 7 } });
    assert.equal(created.status, 201);
    assert.deepEqual([created.body.event.servers, created.body.event.bots], [["203.0.113.5"], { enabled: true, count: 7 }]);
    const eventId = created.body.event.id;

    // A public server, the event's two, then another public one.
    const publicA = await serverAt(backend, "CoreServer1", "NA", "198.51.100.9");
    const kept = await serverAt(backend, "CoreServer2", "NA", "203.0.113.5");
    const kept2 = await serverAt(backend, "CoreServer3", "NA", "203.0.113.5");
    const publicB = await serverAt(backend, "CoreServer4", "NA", "198.51.100.9");
    connections.push(publicA.connection, kept.connection, kept2.connection, publicB.connection);
    const ready = (server, assign) => server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));

    // The Solo Showdown match skips the public server before the event's.
    const showdown = await userLogin(backend.port, "ShowdownPlayer");
    connections.push(await queueOn42(backend, showdown, 51));
    const showdownAssign = await nextOf(kept.connection, "AssignMatch");
    assert.deepEqual(showdownAssign.payload.teams.flat(2), [showdown.accountId]);
    ready(kept, showdownAssign);
    // Solos: the first public server, then the second, past the event's free one.
    const solo1 = await userLogin(backend.port, "SoloOne");
    connections.push(await queueOn42(backend, solo1, 2));
    const solo1Assign = await nextOf(publicA.connection, "AssignMatch");
    ready(publicA, solo1Assign);
    const solo2 = await userLogin(backend.port, "SoloTwo");
    connections.push(await queueOn42(backend, solo2, 2));
    assert.deepEqual((await nextOf(publicB.connection, "AssignMatch")).payload.teams.flat(2), [solo2.accountId]);

    // The event's bots for its match, the Matchmaking tab's (off) for the solo.
    const token = await dedicatedServerToken(backend.port);
    const botsOf = async (player) => (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [player.accountId], secondsLeft: 60 })).body.bots;
    assert.equal((await botsOf(showdown)).count, 7);
    assert.equal(await botsOf(solo1), null);
    // The Matchmaking tab's on and the event's off: the other way round, the tab's level still the solo's.
    await settingsOf(backend, { bots: { forcePlayerAIs: true, count: 30, level: 3 } });
    const off = await post(backend.port, `/admin/api/tournaments/${eventId}/settings`, undefined, { bots: { enabled: false } });
    assert.deepEqual([off.body.event.servers, off.body.event.bots], [["203.0.113.5"], { enabled: false, count: 0 }]);
    assert.equal(await botsOf(showdown), null);
    assert.deepEqual([(await botsOf(solo1)).count, (await botsOf(solo1)).level], [30, 3]);
    // On with its own count, the tab's level; back to the tab's, its count.
    await post(backend.port, `/admin/api/tournaments/${eventId}/settings`, undefined, { bots: { enabled: true, count: 12 } });
    assert.deepEqual([(await botsOf(showdown)).count, (await botsOf(showdown)).level], [12, 3]);
    await post(backend.port, `/admin/api/tournaments/${eventId}/settings`, undefined, { bots: null });
    assert.equal((await botsOf(showdown)).count, 30);
    assert.equal((await post(backend.port, `/admin/api/tournaments/${eventId}/settings`, undefined, { servers: ["nope"] })).status, 400);
    assert.equal((await post(backend.port, "/admin/api/tournaments/nope/settings", undefined, { bots: null })).status, 404);
  } finally {
    for (const connection of connections) connection?.close();
    backend.close();
  }
});

test("an ended event's servers take any match again, and its playlist plays on the normal pool (#282)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    await behindProxy(backend, true);
    await settingsOf(backend, { allowedHostingIps: ["127.0.0.1", "::1", "203.0.113.5", "198.51.100.9"] });
    const created = await post(backend.port, "/admin/api/tournaments", undefined, { servers: ["203.0.113.0/24"] });
    await post(backend.port, `/admin/api/tournaments/${created.body.event.id}/end`, undefined, {});
    const kept = await serverAt(backend, "CoreServer1", "NA", "203.0.113.5");
    connections.push(kept.connection);
    const solo = await userLogin(backend.port, "SoloAfter");
    connections.push(await queueOn42(backend, solo, 2));
    assert.deepEqual((await nextOf(kept.connection, "AssignMatch")).payload.teams.flat(2), [solo.accountId]);
  } finally {
    for (const connection of connections) connection?.close();
    backend.close();
  }
});

// Core-Backend #299: Playground (Playlist_Playground, 35) is its party's alone, as Update v4.50 ran it: a session of its
// own, assigned at once and sized to the party, which no other party joins, forming or in its warmup.
const userAgent45 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.5-CL-4166199";
async function queueOn45(backend, player, party = [player], { playlistId = 35, fill = null, playlist = playlistId } = {}) {
  const ticket = await send({ host: "127.0.0.1", port: backend.port, method: "GET",
    path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${party.map(({ accountId }) => accountId).join(",")}` +
      `&bucketId=858118782:0:NA:${playlist}&player.platform=Windows${fill === null ? "" : `&player.option.fillTeam=${fill}`}`,
    headers: { "User-Agent": userAgent45, Authorization: `bearer ${player.token}` } });
  assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
  const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
  for (let index = 0; index < 2; index++) await connection.next();
  return connection;
}

test("Playground is a match of the party's own: assigned at once, no other party joins it, its warmup closed and sized to the party (#299)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 5000 });
  const connections = [];
  try {
    await settingsOf(backend, { lateJoin: true, bots: { forcePlayerAIs: false, fillPlayerTeams: true } });
    const token = await dedicatedServerToken(backend.port);
    const first = await regionServer(backend, "PlaygroundServer1", "NA");
    connections.push(first.connection);
    const leader = await userLogin(backend.port, "PgLeader");
    const mate = await userLogin(backend.port, "PgMate");
    const started = Date.now();
    // On Fill: from 4.4 a party without player.option.fillTeam plays without fill (#377).
    const leaderConnection = await queueOn45(backend, leader, [leader, mate], { fill: true });
    connections.push(leaderConnection);
    // No gather wait: nobody else would join.
    const assign = await nextOf(first.connection, "AssignMatch");
    assert.ok(Date.now() - started < 3000);
    assert.deepEqual(assign.payload.teams.flat(2), [leader.accountId, mate.accountId]);

    // Another Playground party doesn't join the match while it forms: it waits for a server of its own.
    const solo = await userLogin(backend.port, "PgSolo");
    const soloConnection = await queueOn45(backend, solo);
    connections.push(soloConnection);
    assert.equal(JSON.parse(await soloConnection.next()).payload.state, "Queued");
    const second = await regionServer(backend, "PlaygroundServer2", "NA");
    connections.push(second.connection);
    assert.deepEqual((await nextOf(second.connection, "AssignMatch")).payload.teams.flat(2), [solo.accountId]);

    // The party's other member follows it.
    const mateConnection = await queueOn45(backend, mate, [leader, mate]);
    connections.push(mateConnection);
    first.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(leaderConnection, "Play")).payload.sessionId, first.session.id);
    assert.equal((await nextOf(mateConnection, "Play")).payload.sessionId, first.session.id);

    // In its warmup, with late joining on, the match stays closed, its room the party's, its bots the panel's.
    const answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [leader.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([answer.sessionId, answer.open, answer.lateJoin, answer.maxPlayers, answer.parties], [first.session.id, false, false, 2, []]);
    assert.equal(answer.bots.teams, true);
    assert.deepEqual(answer.bots.noFill, []);
    const late = await userLogin(backend.port, "PgLate");
    const lateConnection = await queueOn45(backend, late);
    connections.push(lateConnection);
    assert.equal(JSON.parse(await lateConnection.next()).payload.state, "Queued");
    await reportWarmup(backend, token, { phase: "Warmup", accountIds: [leader.accountId, mate.accountId], secondsLeft: 50 });
    // Nothing sends it there: within a second it hears no SessionAssignment.
    const heard = await Promise.race([lateConnection.next(), new Promise((done) => setTimeout(() => done("none"), 1000))]);
    assert.ok(heard === "none" || JSON.parse(heard).payload?.state === "Queued", heard);

    // A party playing without fill gets no bot teammates there either.
    const third = await regionServer(backend, "PlaygroundServer3", "NA");
    connections.push(third.connection);
    const lateAssign = await nextOf(third.connection, "AssignMatch");
    assert.deepEqual(lateAssign.payload.teams.flat(2), [late.accountId]);
    const noFill = await userLogin(backend.port, "PgNoFill");
    const noFillConnection = await queueOn45(backend, noFill, [noFill], { fill: false });
    connections.push(noFillConnection);
    const fourth = await regionServer(backend, "PlaygroundServer4", "NA");
    connections.push(fourth.connection);
    const noFillAssign = await nextOf(fourth.connection, "AssignMatch");
    fourth.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: noFillAssign.payload.matchId, result: "ready" } }));
    await nextOf(noFillConnection, "Play");
    const noFillAnswer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [noFill.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([noFillAnswer.open, noFillAnswer.maxPlayers, noFillAnswer.noFill, noFillAnswer.bots.noFill], [false, 1, [noFill.accountId], [noFill.accountId]]);

    // Duos still gather and open in their warmup as before.
    assert.equal((await reportWarmup(backend, token, { phase: "Warmup", accountIds: [], secondsLeft: 60 })).body.lateJoin, true);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// PongooDev/CoreV2#471: 7.00's Creative (Playlist_PlaygroundV2, 35 as Playground) is its party's own too, but its room is the
// playlist's 16 players (friends join in progress from the social panel, not through matchmaking), and it has no bots.
test("7.00's Creative is its party's own match, its room the playlist's 16 players, without the panel's bots (#471)", async () => {
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - 19 * 86_400_000).toISOString().slice(0, 10);
  const backend = await startBackend({ matchmakingGatherMs: 5000, events: { seasonStarts: { 7: start } } });
  const connections = [];
  try {
    await settingsOf(backend, { lateJoin: true, bots: { forcePlayerAIs: true, count: 30, fillPlayerTeams: true } });
    const token = await dedicatedServerToken(backend.port);
    const server = await regionServer(backend, "CreativeServer1", "NA");
    connections.push(server.connection);
    const leader = await userLogin(backend.port, "CrLeader");
    const mate = await userLogin(backend.port, "CrMate");
    const agent700 = "Fortnite/++Fortnite+Release-7.00-CL-4629139 Windows/10.0.19045.1.256.64bit";
    const ticket = await send({ host: "127.0.0.1", port: backend.port, method: "GET",
      path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${leader.accountId}?partyPlayerIds=${leader.accountId},${mate.accountId}` +
        "&bucketId=858118782:0:NA:playlist_playgroundv2&player.platform=Windows",
      headers: { "User-Agent": agent700, Authorization: `bearer ${leader.token}` } });
    assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
    const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
    connections.push(connection);
    const assign = await nextOf(server.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams.flat(2), [leader.accountId, mate.accountId]);
    assert.match(assign.payload.bucketId, /:playlist_playgroundv2$/);
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await nextOf(connection, "Play")).payload.sessionId, server.session.id);
    const answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [leader.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([answer.open, answer.lateJoin, answer.maxPlayers, answer.bots, answer.botsMode], [false, false, 16, null, { id: "creative", enabled: false }]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// Creative on the Battle Royale map (Core-Backend #586, CoreV2's -CoreCreativeBattleRoyaleIsland): its server registers for
// Creative's playlist as one with the hub does, and excludes Battle Lab's.
test("Creative's Battle Royale island server takes the parties whose leader last used that island, the hub's the others", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 5000 });
  const connections = [];
  const creative = "15341163:0:NA:playlist_playgroundv2";
  const papaya = "15341163:0:NA:playlist_papaya:**";
  const startServer = async (name, island) => {
    const server = await regionServer(backend, name, "NA", `${creative}:**`, island ? `${papaya},15341163:0:NA:playlist_battlelab:**` : papaya);
    connections.push(server.connection);
    return server;
  };
  const queue = async (name, lastUsed = null) => {
    const player = await userLogin(backend.port, name);
    if (lastUsed) {
      const profile = { profileId: "creative", accountId: player.accountId, rvn: 1, items: { plot: { templateId: lastUsed, attributes: {}, quantity: 1 } }, stats: { attributes: { last_used_plot: "plot" } } };
      const folder = path.join(backend.dataDir, "accounts", player.accountId, "profiles");
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, "creative.json"), JSON.stringify(profile));
    }
    const ticket = await send({ host: "127.0.0.1", port: backend.port, method: "GET",
      path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=${creative}&player.platform=Windows`,
      headers: { "User-Agent": "Fortnite/++Fortnite+Release-15.30-CL-15341163 Windows/10.0.19045.1.256.64bit", Authorization: `bearer ${player.token}` } });
    assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
    connections.push(await matchmakingClient(backend.port, authorizationOf(ticket.body)));
    return player;
  };
  const takes = async (server, player) => assert.deepEqual((await nextOf(server.connection, "AssignMatch")).payload.teams.flat(2), [player.accountId]);
  try {
    // One kind alone takes everybody: a first visit on the island's server.
    const island1 = await startServer("IslandServer1", true);
    await takes(island1, await queue("FirstVisit"));

    // Both kinds: each player's own, whichever registered first.
    const island2 = await startServer("IslandServer2", true);
    const hub1 = await startServer("HubServer1", false);
    await takes(hub1, await queue("NewPlayer"));
    // The hub's server is in a match: its next player waits for one and doesn't take the island's.
    const grid = await queue("GridPlayer", "CreativePlot:flatgrid_large");
    await takes(island2, await queue("MapPlayer", "CreativePlot:brisland_mega"));
    await takes(await startServer("HubServer2", false), grid);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// CoreV2 #377: from 4.4 the leader's client sends player.option.fillTeam only as "true" (Fill) and leaves it out for
// No Fill, so a 4.4+ party whose tickets don't carry it plays without fill: no bots on its team.
test("a 4.4+ party whose tickets leave out player.option.fillTeam plays without fill; one that sends true fills (#377)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300 });
  const connections = [];
  try {
    await settingsOf(backend, { bots: { forcePlayerAIs: false, fillPlayerTeams: true } });
    const token = await dedicatedServerToken(backend.port);
    const leader = await userLogin(backend.port, "NoFillLeader");
    const mate = await userLogin(backend.port, "NoFillMate");
    const filler = await userLogin(backend.port, "FillLeader");
    connections.push(await queueOn45(backend, leader, [leader, mate], { playlistId: 9 }));
    connections.push(await queueOn45(backend, mate, [leader, mate], { playlistId: 9 }));
    connections.push(await queueOn45(backend, filler, [filler], { playlistId: 9, fill: true }));
    const server = await regionServer(backend, "NoFillServer", "NA");
    connections.push(server.connection);
    const assign = await nextOf(server.connection, "AssignMatch");
    // The No Fill pair keeps its squad to itself; the solo that fills is in one of its own.
    assert.deepEqual(assign.payload.teams.map((team) => team.flat().sort()).sort(),
      [[leader.accountId, mate.accountId].sort(), [filler.accountId]].sort());
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    const answer = (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [leader.accountId], secondsLeft: 60 })).body;
    assert.deepEqual([...answer.bots.noFill].sort(), [leader.accountId, mate.accountId].sort());
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a Playground ticket that names its playlist, as 4.5's client sends it, is the party's alone (#299)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 5000 });
  const connections = [];
  try {
    const first = await regionServer(backend, "NamedPgServer1", "NA");
    connections.push(first.connection);
    const leader = await userLogin(backend.port, "NamedPgLeader");
    const started = Date.now();
    connections.push(await queueOn45(backend, leader, [leader], { playlist: "playlist_playground" }));
    const assign = await nextOf(first.connection, "AssignMatch");
    assert.ok(Date.now() - started < 3000);
    assert.equal(assign.payload.bucketId, "858118782:0:NA:playlist_playground");
    const other = await userLogin(backend.port, "NamedPgOther");
    const otherConnection = await queueOn45(backend, other, [other], { playlist: "playlist_playground" });
    connections.push(otherConnection);
    assert.equal(JSON.parse(await otherConnection.next()).payload.state, "Queued");
    const second = await regionServer(backend, "NamedPgServer2", "NA");
    connections.push(second.connection);
    assert.deepEqual((await nextOf(second.connection, "AssignMatch")).payload.teams.flat(2), [other.accountId]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// Core-Backend #301: 5.0 (UE 4.21, CL-4204761 and CL-4214610) matchmakes as 4.5 does. Its client's ticket bucket is still
// "%u:%d:%s:%s" (<netcl>:<hotfix>:<QoS region>:<playlist>, UFortMatchmakingV2::StartMatchmaking 0xFF0170 in CL-4204761),
// its server's patterns "%u:%d:%s:**" and "%u:%d:%s:%s:**" (0xFC7980), and the MMS messages and Play's matchId, sessionId
// and joinDelaySec (0x6D4130) are 4.5's: a 5.0 player is matched to a 5.0 server of the same netcl, on either changelist.
test("a 5.0 player is matched to a registered 5.0 server on either changelist (#301)", async () => {
  for (const build of ["4204761", "4214610"]) {
    const agent = `game=Fortnite, engine=UE4, build=++Fortnite+Release-5.0-CL-${build}`;
    const as = (port, urlPath, token, method = "GET", body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const headers = { "User-Agent": agent, Authorization: `bearer ${token}` };
      if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
      return send({ host: "127.0.0.1", port, method, path: urlPath, headers }, text);
    };
    const backend = await startBackend({ matchmakingGatherMs: 100 });
    const clients = [];
    try {
      const server = await userLogin(backend.port, `Server${build}`);
      const session = (await as(backend.port, "/fortnite/api/matchmaking/session", server.token, "POST", {
        ownerId: server.accountId, ownerName: "Core", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
        maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: build, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NAE" }
      })).body;
      const gameserver = await matchmakingClient(backend.port, authorizationOf((await as(backend.port,
        `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${build}:0:NAE:**`)}&minPlayers=1&maxPlayers=100`,
        server.token)).body));
      clients.push(gameserver);
      assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
      const player = await userLogin(backend.port, `Solo${build}`);
      const ticket = await as(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
        `&bucketId=${build}:0:nae:2&player.platform=Windows&player.option.fillTeam=true`, player.token);
      assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
      const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      clients.push(client);
      const assign = await nextOf(gameserver, "AssignMatch");
      assert.equal(assign.payload.bucketId, `Fortnite:Fortnite:${build}:0:NAE:2`);
      assert.deepEqual(assign.payload.teams, [[[player.accountId]]]);
      gameserver.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
      const play = await nextOf(client, "Play");
      assert.deepEqual([play.payload.matchId, play.payload.sessionId], [assign.payload.matchId, session.id]);
    } finally {
      for (const client of clients) client.close();
      backend.close();
    }
  }
});

// Core-Backend #314: 5.10's to 5.30's shipped lobbies offer Playground (FrontEndPlaylistData), so it matchmakes by default:
// a 5.30 party's playlist_playground ticket is taken with the admin panel untouched, and the party gets a 5.30 server of its
// own, whose AssignMatch keeps the playlist's name for OnGivenMatchAssignment.
test("5.30's Playground matchmakes by default: the ticket is taken and the party gets a server of its own (#314)", async () => {
  const build = "4305896";
  const agent = `Fortnite/++Fortnite+Release-5.30-CL-${build} Windows/10.0.19045.1.256.64bit`;
  const as = (port, urlPath, token, method = "GET", body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    const headers = { "User-Agent": agent, Authorization: `bearer ${token}` };
    if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
    return send({ host: "127.0.0.1", port, method, path: urlPath, headers }, text);
  };
  const backend = await startBackend({ matchmakingGatherMs: 5000 });
  const clients = [];
  try {
    const server = await userLogin(backend.port, "Server530");
    const session = (await as(backend.port, "/fortnite/api/matchmaking/session", server.token, "POST", {
      ownerId: server.accountId, ownerName: "Core", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: build, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NAE" }
    })).body;
    const gameserver = await matchmakingClient(backend.port, authorizationOf((await as(backend.port,
      `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${build}:0:NAE:**`)}&minPlayers=1&maxPlayers=100`,
      server.token)).body));
    clients.push(gameserver);
    assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
    const leader = await userLogin(backend.port, "Pg530Leader");
    const mate = await userLogin(backend.port, "Pg530Mate");
    const party = `${leader.accountId},${mate.accountId}`;
    const started = Date.now();
    const ticket = await as(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${leader.accountId}?partyPlayerIds=${party}` +
      `&bucketId=${build}:0:NAE:playlist_playground&player.platform=Windows&player.option.fillTeam=false`, leader.token);
    assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
    const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
    clients.push(client);
    const assign = await nextOf(gameserver, "AssignMatch");
    assert.ok(Date.now() - started < 3000, "assigned at once: nobody else joins a Playground match");
    assert.equal(assign.payload.bucketId, `Fortnite:Fortnite:${build}:0:NAE:playlist_playground`);
    assert.deepEqual(assign.payload.teams.flat(2), [leader.accountId, mate.accountId]);
    gameserver.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    const play = await nextOf(client, "Play");
    assert.deepEqual([play.payload.matchId, play.payload.sessionId], [assign.payload.matchId, session.id]);
  } finally {
    for (const client of clients) client.close();
    backend.close();
  }
});

// Core-Backend #388: a Season 7 party that readies up before any server is started waits in the queue: Connecting,
// Waiting and Queued (no ETA while no server is up), and nothing the client would take as the end of its matchmaking.
// The server that registers later takes it at once, and each ticket ends in Play and the close that has the client join
// that session, as for a party that queued after the server did. Each Season 7 build, 7.00 to 7.40.
test("a Season 7 party that queues before any server waits, and is sent to the server that registers later (#388)", async () => {
  for (const [version, build] of [["7.00", "4629139"], ["7.10", "4667333"], ["7.20", "4727874"], ["7.30", "4834550"], ["7.40", "5046157"]]) {
    const agent = `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;
    const as = (port, urlPath, token, method = "GET", body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const headers = { "User-Agent": agent, Authorization: `bearer ${token}` };
      if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
      return send({ host: "127.0.0.1", port, method, path: urlPath, headers }, text);
    };
    const backend = await startBackend({ matchmakingGatherMs: 200 });
    const connections = [];
    try {
      const leader = await userLogin(backend.port, `S7Leader${build}`);
      const mate = await userLogin(backend.port, `S7Mate${build}`);
      const party = `${leader.accountId},${mate.accountId}`;
      const queue = async (player, fill) => {
        const ticket = await as(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${party}` +
          `&bucketId=${build}:0:NAE:playlist_defaultduo&player.platform=Windows${fill ? "&player.option.fillTeam=true" : ""}`, player.token);
        assert.equal(ticket.status, 200, `${version}: ${JSON.stringify(ticket.body)}`);
        const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
        connections.push(connection);
        // In an object: an async function's returned promise would wait for the flow to end.
        return { flow: clientFlow(connection, JSON.parse(Buffer.from(ticket.body.payload, "base64").toString("utf8")).ticketId) };
      };
      const flows = [(await queue(leader, true)).flow, (await queue(mate, false)).flow];
      // Long enough for the queue to be looked at again with no server up (each second): still only Queued.
      await new Promise((resolve) => setTimeout(resolve, 1300));
      assert.deepEqual((await get(backend.port, "/core/api/demand")).body, [{ build, mode: "battleRoyale", players: 2 }], version);

      const server = await userLogin(backend.port, `S7Server${build}`);
      const session = (await as(backend.port, "/fortnite/api/matchmaking/session", server.token, "POST", {
        ownerId: server.accountId, ownerName: "Core", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
        maxPublicPlayers: 120, maxPrivatePlayers: 0, buildUniqueId: build, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" }
      })).body;
      const gameserver = await matchmakingClient(backend.port, authorizationOf((await as(backend.port,
        `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${build}:0:NA:**`)}&minPlayers=1&maxPlayers=120`,
        server.token)).body));
      connections.push(gameserver);
      assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
      const assign = await nextOf(gameserver, "AssignMatch");
      assert.deepEqual(assign.payload.teams.flat(2).sort(), [leader.accountId, mate.accountId].sort(), version);
      gameserver.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
      for (const flow of flows) {
        const { state, sessionId, error, seen } = await flow;
        assert.equal(error, null, `${version}: ${error} (${seen})`);
        assert.deepEqual([state, sessionId], ["Finished", session.id], version);
        assert.deepEqual(seen.slice(0, 3), ["Connecting", "Waiting", "Queued"], version);
        assert.deepEqual(seen.slice(-2), ["SessionAssignment", "Play"], version);
      }
    } finally {
      for (const connection of connections) connection.close();
      backend.close();
    }
  }
});

// #388: a gameserver that went away while it waited for a match (stopped from the launcher, or its process ended) closes
// its TCP connection without a WebSocket close frame. The HTTP server keeps such a socket half-open, so the service used
// to keep the server as a free one until it next wrote to it: the next party to queue, typically one that readied up
// before starting a server, was given that dead server, and once its AssignMatch failed the party was dropped from the
// queue, still queued on its client, and the server started next never got it.
test("a server whose connection drops without a close frame leaves at once: the next party goes to the server started after it (#388)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    const stopped = await regionServer(backend, "CoreServer1", "NA");
    stopped.connection.close();
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual((await get(backend.port, "/core/api/demand")).body, []);

    const player = await userLogin(backend.port, "ReadyFirst");
    const { connection, flow } = await gameClient(backend, player);
    connections.push(connection);
    // Nobody can take it yet: the launcher hears the demand.
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.deepEqual((await get(backend.port, "/core/api/demand")).body, [{ build: "3532353", mode: "battleRoyale", players: 1 }]);

    // The launcher starts the server again, under the same account.
    const started = await regionServer(backend, "CoreServer1", "NA");
    connections.push(started.connection);
    const assign = await nextOf(started.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams, [[[player.accountId]]]);
    started.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    const { state, sessionId, error, seen } = await flow;
    assert.equal(error, null, `${error} (${seen})`);
    assert.deepEqual([state, sessionId], ["Finished", started.session.id]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// #388: a server that leaves the service after its AssignMatch and before answering it (its session restarted, or it
// crashed) doesn't take its players with it. Epic's matchmaker put a failed session assignment's tickets back in the
// queue (UFortPlaylistAthena::bRequeueAfterFailedSessionAssignment): they hear Queued again, still in InQueue, and the
// next server gets them. They used to be dropped from the queue and stayed queued until they cancelled.
test("a match whose server leaves before answering AssignMatch queues again, and the next server gets it (#388)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    const player = await userLogin(backend.port, "RequeueSolo");
    const { connection, flow } = await gameClient(backend, player);
    connections.push(connection);
    const first = await regionServer(backend, "CoreServer1", "NA");
    connections.push(first.connection);
    const assign = await nextOf(first.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams, [[[player.accountId]]]);
    first.connection.close();

    const next = await regionServer(backend, "CoreServer2", "NA");
    connections.push(next.connection);
    const again = await nextOf(next.connection, "AssignMatch");
    assert.notEqual(again.payload.matchId, assign.payload.matchId);
    assert.deepEqual(again.payload.teams, [[[player.accountId]]]);
    next.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: again.payload.matchId, result: "ready" } }));
    const { state, sessionId, error, seen } = await flow;
    assert.equal(error, null, `${error} (${seen})`);
    assert.deepEqual([state, sessionId], ["Finished", next.session.id]);
    assert.ok(seen.filter((step) => step === "Queued").length >= 2, `queued again: ${seen}`);
    await joinAssigned(backend, player, next.session.id);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// #388: once AssignMatch has gone out, the server's match is the parties it names (OnGivenMatchAssignment sets
// MaxPlayerCount to them): a party that queues while the server is answering waits for the next server instead of being
// sent to a match with no room kept for it.
test("a party that queues after its server's AssignMatch went out waits for the next server (#388)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 200 });
  const connections = [];
  try {
    const server = await regionServer(backend, "CoreServer1", "NA");
    connections.push(server.connection);
    const early = await userLogin(backend.port, "EarlySolo");
    const late = await userLogin(backend.port, "LateSolo");
    const first = await gameClient(backend, early);
    connections.push(first.connection);
    const assign = await nextOf(server.connection, "AssignMatch");
    const second = await gameClient(backend, late);
    connections.push(second.connection);
    // Its ticket is in before the answer, and waits for a server.
    assert.deepEqual((await get(backend.port, "/core/api/demand")).body, [{ build: "3532353", mode: "battleRoyale", players: 1 }]);
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    assert.equal((await first.flow).sessionId, server.session.id);

    const next = await regionServer(backend, "CoreServer2", "NA");
    connections.push(next.connection);
    const nextAssign = await nextOf(next.connection, "AssignMatch");
    assert.deepEqual(nextAssign.payload.teams, [[[late.accountId]]]);
    next.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: nextAssign.payload.matchId, result: "ready" } }));
    const { state, sessionId, error } = await second.flow;
    assert.equal(error, null);
    assert.deepEqual([state, sessionId], ["Finished", next.session.id]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// #388: a party's member whose ticket followed its leader's into a forming match isn't dropped when the leader's ticket
// leaves: it queues on by itself and is sent to the match it forms.
test("a party member's ticket stays queued when the ticket it followed into a forming match leaves (#388)", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 1500 });
  const connections = [];
  try {
    const server = await regionServer(backend, "CoreServer1", "NA");
    connections.push(server.connection);
    const leader = await userLogin(backend.port, "LeavingLeader");
    const member = await userLogin(backend.port, "StayingMember");
    const first = await gameClient(backend, leader, { party: [leader, member] });
    connections.push(first.connection);
    const second = await gameClient(backend, member, { party: [leader, member] });
    connections.push(second.connection);
    first.connection.close();

    const assign = await nextOf(server.connection, "AssignMatch");
    assert.deepEqual(assign.payload.teams.flat(2).sort(), [leader.accountId, member.accountId].sort());
    server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
    const { state, sessionId, error, seen } = await second.flow;
    assert.equal(error, null, `${error} (${seen})`);
    assert.deepEqual([state, sessionId], ["Finished", server.session.id]);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

// The same once the match has gone to its server: the server refuses it, or leaves, after the leader's ticket left.
test("a party member's ticket queues on when its leader left and the server then refuses the match, or leaves", async () => {
  for (const refuse of [true, false]) {
    const backend = await startBackend({ matchmakingGatherMs: 200 });
    const connections = [];
    try {
      const server = await regionServer(backend, "CoreServer1", "NA");
      connections.push(server.connection);
      const leader = await userLogin(backend.port, "SentLeader");
      const member = await userLogin(backend.port, "SentMember");
      const first = await gameClient(backend, leader, { party: [leader, member] });
      connections.push(first.connection);
      const second = await gameClient(backend, member, { party: [leader, member] });
      connections.push(second.connection);
      const { payload } = await nextOf(server.connection, "AssignMatch");
      first.connection.close();
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (refuse) server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: payload.matchId, result: "failed" } }));
      else server.connection.close();

      const next = await regionServer(backend, "CoreServer2", "NA");
      connections.push(next.connection);
      const assign = await Promise.race([nextOf(next.connection, "AssignMatch"), new Promise((resolve) => setTimeout(resolve, 3000, null))]);
      assert.ok(assign, "the member's ticket is still queued");
      next.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
      const { state, sessionId, error, seen } = await second.flow;
      assert.equal(error, null, `${error} (${seen})`);
      assert.deepEqual([state, sessionId], ["Finished", next.session.id]);
    } finally {
      for (const connection of connections) connection.close();
      backend.close();
    }
  }
});

// A match was forgotten 2 minutes after it was assigned (how long its party's other tickets follow it), while it was still
// running: the region's server limit let the next one start, and its server's warmup report found no match.
test("a running match counts for its region's server limit, and keeps its warmup answer, until its session ends", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 100, matchmakingPartyMemberMs: 200 });
  const connections = [];
  const assignment = (server, ms) => Promise.race([nextOf(server.connection, "AssignMatch"), new Promise((resolve) => setTimeout(resolve, ms, null))]);
  const ready = (server, { payload }) => server.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: payload.matchId, result: "ready" } }));
  try {
    assert.equal((await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 1 } } })).status, 200);
    const token = await dedicatedServerToken(backend.port);
    const sessionOf = async (player) => (await reportWarmup(backend, token, { phase: "Warmup", accountIds: [player.accountId], secondsLeft: 60 })).body.sessionId;
    const one = await regionServer(backend, "CoreServer1", "NA");
    connections.push(one.connection);
    const player = await regionPlayer(backend, "LimitFirst", "NA");
    connections.push(player.connection);
    ready(one, await assignment(one, 3000));
    await nextOf(player.connection, "Play");
    await new Promise((resolve) => setTimeout(resolve, 300));

    const two = await regionServer(backend, "CoreServer2", "NA");
    connections.push(two.connection);
    const other = await regionPlayer(backend, "LimitSecond", "NA");
    connections.push(other.connection);
    const assigned = assignment(two, 3000);
    assert.equal(await Promise.race([assigned, new Promise((resolve) => setTimeout(resolve, 600, "waits"))]), "waits");
    assert.equal(await sessionOf(player), one.session.id);

    // Its session over, the waiting player's match starts.
    assert.equal((await del(backend.port, `/fortnite/api/matchmaking/session/${one.session.id}`, one.token)).status, 204);
    const next = await assigned;
    assert.ok(next, "the limit has room again");
    ready(two, next);
    await nextOf(other.connection, "Play");
    assert.equal(await sessionOf(other), two.session.id);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});

test("a match counts under its own build's mode, whichever modes share its playlist's id", () => {
  const modeOf = (build, playlist) => {
    const match = { matchId: "m", bucketId: `${build}:0:NAE:${playlist}`, build, assigned: Date.now(), parties: [], players: [], noFill: [] };
    const sessions = { savedMatches: () => [["s", match]], get: () => ({ lastUpdated: new Date().toISOString() }) };
    const matchmaker = createMatchmaker({ sessions, quiet: true });
    return [...ltms.map(({ id }) => id), "solo", "duo", "squad"].filter((mode) => matchmaker.activeServersCount("NAE", mode) > 0);
  };
  for (const [build, playlist, mode] of [
    ["13498980", "playlist_respawn_24", "teamRumbleSeason12"], ["13498980", "playlist_rumble_op", "operationDropzone"],
    ["14211474", "playlist_respawn_24", "teamRumbleSeason14"], ["14211474", "280", "teamRumbleSeason14"],
    ["14312695", "playlist_respawn_24", "teamRumbleSeason14"], ["14312695", "playlist_hightower", "marvelStandoff"],
    ["14113327", "playlist_titanium_duos", "ragsToRichesDuos"], ["14384759", "playlist_titanium_duos", "ragsToRichesDuos"],
    ["14384759", "playlist_hightower_hydro_12v12", "marvelTakeover12"], ["14384759", "playlist_defaultsolo", "solo"],
    // Limits a host could already save, which later seasons' modes of the same id had taken over.
    ["3901517", "26", "steadyStorm"], ["3901517", "27", "solidGold"], ["3901517", "23", "highJump"]
  ]) assert.deepEqual(modeOf(build, playlist), [mode], `${playlist} on ${build}`);
});

// A backend from before saved its matches without their build.
test("a match saved without its build still counts for its region's limit after a restart", () => {
  for (const [build, playlist, mode] of [["14312695", "playlist_respawn_24", "teamRumbleSeason14"], ["13498980", "playlist_respawn_24", "teamRumbleSeason12"],
    ["3901517", "19", "blitz"], ["14312695", "playlist_defaultsolo", "solo"]]) {
    const match = { matchId: "m", bucketId: `${build}:0:NAE:${playlist}`, assigned: Date.now(), parties: [], players: [], noFill: [] };
    const matchmaker = createMatchmaker({ sessions: { savedMatches: () => [["s", match]], get: () => ({ lastUpdated: new Date().toISOString() }) }, quiet: true });
    assert.deepEqual(["NAE", "NA", "EU"].map((region) => matchmaker.activeServersCount(region, mode, build)), [1, 1, 0], `${playlist} on ${build}`);
  }
});

// A server that crashed or lost its connection keeps its session for some minutes; one that registers again with the same
// session is done with its match.
test("a match whose server is silent, or has registered again, leaves its region's server limit", async () => {
  const realNow = Date.now;
  for (const again of [false, true]) {
    const backend = await startBackend({ matchmakingGatherMs: 100 });
    const connections = [];
    const assignment = (connection, ms) => Promise.race([nextOf(connection, "AssignMatch"), new Promise((resolve) => setTimeout(resolve, ms, null))]);
    try {
      assert.equal((await post(backend.port, "/admin/api/matchmaking/config", undefined, { serverLimits: { NA: { duo: 1 } } })).status, 200);
      const one = await regionServer(backend, "CoreServer1", "NA");
      connections.push(one.connection);
      const player = await regionPlayer(backend, "HeldFirst", "NA");
      connections.push(player.connection);
      const { payload } = await assignment(one.connection, 3000);
      one.connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: payload.matchId, result: "ready" } }));
      await nextOf(player.connection, "Play");

      let free;
      if (again) {
        one.connection.close();
        const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/session/${one.session.id}?bucketIds=${encodeURIComponent("858118782:0:NA:*")}&minPlayers=1&maxPlayers=100`, one.token);
        free = await matchmakingClient(backend.port, authorizationOf(ticket.body));
        assert.equal(JSON.parse(await free.next()).name, "Registered");
      } else {
        free = (await regionServer(backend, "CoreServer2", "NA")).connection;
      }
      connections.push(free);
      const other = await regionPlayer(backend, "HeldSecond", "NA");
      connections.push(other.connection);
      const assigned = assignment(free, 4000);
      if (!again) {
        assert.equal(await Promise.race([assigned, new Promise((resolve) => setTimeout(resolve, 1300, "waits"))]), "waits");
        Date.now = () => realNow() + rejoinSilenceMs + 1000;
      }
      const next = await assigned;
      assert.ok(next, again ? "the server's own place is free again" : "a silent server holds no place");
      assert.deepEqual(next.payload.teams, [[[other.accountId]]]);
    } finally {
      Date.now = realNow;
      for (const connection of connections) connection.close();
      backend.close();
    }
  }
});

// From 8.30 a party is the party service's: a ticket's list counts only with that party's players. Earlier builds'
// parties are in XMPP rooms alone, so their lists count as they are.
test("from 8.30 a ticket's party is the party service's, and an earlier build's the one it names", async () => {
  let backend = await startBackend({ matchmakingGatherMs: 5000 });
  const connections = [];
  let read = recentLogs().at(-1)?.seq ?? 0;
  // The lines logged since the last call about players a ticket named in vain.
  const leftOut = () => {
    const lines = recentLogs(read, Infinity);
    read = lines.at(-1)?.seq ?? read;
    return lines.map(({ message }) => message).filter((message) => /names a party of/.test(message));
  };
  try {
    const host = await userLogin(backend.port, "PartyKeyHost");
    const friend = await userLogin(backend.port, "PartyKeyFriend");
    await allowCustomKeys(backend, host);
    const ask = (player, method, urlPath, { build = "12.00-CL-11556442", body } = {}) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers: { "User-Agent": `Fortnite/++Fortnite+Release-${build} Windows/10.0.19045.1.256.64bit`,
        Authorization: `bearer ${player.token}`, ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    // Whether friend's ticket, which names host too, opens the key.
    const opens = async (key, { build, bucket = "11556442:0:NAE:playlist_defaultduo" } = {}) => {
      const ticket = await ask(friend, "GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${friend.accountId}?partyPlayerIds=${friend.accountId},${host.accountId}` +
        `&bucketId=${bucket}&player.platform=Windows&player.option.customKey=${key}`, { build });
      assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
      const connection = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      connections.push(connection);
      for (let index = 0; index < 2; index++) await connection.next();
      return (await connection.next()) !== null;
    };
    assert.equal(await opens("AloneKey1"), false, "in no party");
    assert.deepEqual(leftOut(), ["A ticket from Fortnite 12.00 (CL-11556442) names a party of 2, 1 counted: the rest aren't in the player's party here"]);
    assert.equal(await opens("AloneKey2", { build: "Cert-CL-3532353" }), false, "in no party, by the bucket's build");
    assert.equal(await opens("OlderKey1", { build: "7.40-CL-5046157", bucket: "5046157:0:NAE:playlist_defaultduo" }), true, "an earlier build");
    leftOut();

    const connection = (player) => ({ id: `${player.accountId}@prod.ol.epicgames.com/V2:Fortnite:WIN::1`, meta: {} });
    const created = await ask(host, "POST", "/party/api/v1/Fortnite/parties", { body: { config: { join_confirmation: false, joinability: "OPEN", max_size: 16 },
      join_info: { connection: connection(host), meta: {} }, meta: {} } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const joined = await ask(friend, "POST", `/party/api/v1/Fortnite/parties/${created.body.id}/members/${friend.accountId}/join`, { body: { connection: connection(friend), meta: {} } });
    assert.equal(joined.body.status, "JOINED", JSON.stringify(joined.body));
    assert.equal(await opens("PartyKey1"), true, "in the host's party");
    // A party kept over a backend restart counts before any of its players is back on XMPP.
    backend = await backend.restart();
    assert.equal(await opens("PartyKey2"), true, "after a restart");
    assert.deepEqual(leftOut(), []);
  } finally {
    for (const connection of connections) connection?.close();
    backend.close();
  }
});

test("a ticket's party has each player once and a highest number, the asking player always in it", () => {
  const parties = { of: (id) => (["a", "b"].includes(id) ? { members: [{ account_id: "a" }, { account_id: "b" }] } : null) };
  const party = (named, accountId, build, bucketId = `${build}:0:NAE:playlist_defaultsquad`) => ticketParty(named, { accountId, bucketId, build, parties });
  assert.deepEqual(party(["b", "c", "a", "b"], "a", "5793395"), ["b", "a"]);
  assert.deepEqual(party(["b"], "a", "5793395"), ["a", "b"]);
  assert.deepEqual(party(["a", "c"], "c", "11556442"), ["c"]);
  assert.deepEqual(party([], "a", "11556442"), []);
  assert.deepEqual(party(["a", "c", "c"], "a", "5625478"), ["a", "c"], "8.20's as it is");
  assert.deepEqual(party(["a", "c"], "a", "3532353", "858118782:0:NA:10"), ["a", "c"], "a network checksum is no build");
  assert.equal(party(Array.from({ length: 500 }, (_, index) => `p${index}`), "p0", "3532353").length, 100);
});
