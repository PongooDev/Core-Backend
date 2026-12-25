import { test } from "node:test";
import assert from "node:assert/strict";
import { grantAthenaQuest } from "../src/profiles/athena.js";
import { createSessionStore, sourceOf } from "../src/matchmaking/sessions.js";
import { dedicatedServerClient } from "../src/accounts/clients.js";
import { createPrimaryMissions } from "../src/profiles/missions.js";
import { createHeldScores } from "../src/profiles/scores.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dedicatedServerToken, del, get, post, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";

// Two gameservers of one build with the same players: what each reports is its own match's, by the session and match CoreV2 names
// (matchmaking/sessions.js sourceOf), not the player's latest.
const nextOf = async (connection, name) => {
  let message;
  do message = JSON.parse(await connection.next()); while (message.name !== name);
  return message.payload;
};

async function setup(run) {
  let backend = await startBackend({ matchmakingGatherMs: 100 });
  const connections = [];
  try {
    const connect = async (route, token) => {
      const connection = await matchmakingClient(backend.port, authorizationOf((await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/${route}`, token)).body));
      connections.push(connection);
      return connection;
    };
    const host = async (name) => {
      const server = await userLogin(backend.port, name);
      const { id } = (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, { ownerId: server.accountId, ownerName: name, serverName: name,
        serverAddress: "127.0.0.1", serverPort: 7777, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "858118782", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" } })).body;
      const register = async () => {
        const connection = await connect(`session/${id}?bucketIds=${encodeURIComponent("858118782:0:NA:*")}&minPlayers=1&maxPlayers=100`, server.token);
        await nextOf(connection, "Registered");
        return connection;
      };
      return { id, name, token: server.token, register, close: () => del(backend.port, `/fortnite/api/matchmaking/session/${id}`, server.token) };
    };
    // The player queues, the server registered last takes the match, and they join it.
    const play = async (server, player, customKey) => {
      const connection = await server.register();
      const queue = await connect(`player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=858118782:0:NA:2&player.platform=Windows${customKey ? `&player.option.customKey=${customKey}` : ""}`, player.token);
      const { matchId } = await nextOf(connection, "AssignMatch");
      connection.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId, result: "ready" } }));
      const { sessionId } = await nextOf(queue, "Play");
      assert.equal(sessionId, server.id);
      await get(backend.port, `/fortnite/api/game/v2/matchmaking/account/${player.accountId}/session/${sessionId}`, player.token);
    };
    let dedicated = await dedicatedServerToken(backend.port);
    await run({
      host, play,
      port: () => backend.port,
      dataDir: () => backend.dataDir,
      restart: async () => {
        backend = await backend.restart();
        dedicated = await dedicatedServerToken(backend.port);
      },
      warmup: async (server, player, phase, source) => (await post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", dedicated,
        { phase, accountIds: [player.accountId], playlistId: 2, secondsLeft: 60, ...source })).body,
      result: async (player, source, matchId = source.sessionMatchId) => (await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated,
        { playlistId: 2, matchId, countWins: true, results: [{ accountId: player.accountId, place: 4, kills: 1, secondsAlive: 900 }], ...source })).body.results[0],
      quests: (player, count, query = "", body = {}) => post(backend.port, `/fortnite/api/game/v2/profile/${player.accountId}/dedicated_server/UpdateQuests?profileId=athena&rvn=-1${query}`, dedicated,
        { advance: [{ statName: "daily_athena_loot_chest", count }], ...body })
    });
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
}

test("a player's results and quests count by the match that reports them, on two servers, in the next match and once the server is gone", () => setup(async (t) => {
  const player = await userLogin(t.port(), "TwoMatches");
  await post(t.port(), `/admin/api/accounts/${player.accountId}/custom-matchmaking`, undefined, { allowed: true });
  await post(t.port(), `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, player.token, {});
  const session = openSession(createProfileStore(t.dataDir()), player.accountId);
  const quest = grantAthenaQuest(session.profile("athena"), "athenadailyquest_interacttreasurechest");
  session.commit();
  const chests = async () => (await post(t.port(), `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, player.token, {}))
    .body.profileChanges[0].profile.items[quest].attributes.completion_daily_athena_loot_chest ?? 0;

  const one = await t.host("CoreServer1");
  await t.play(one, player, "CoreKey1");
  const custom = { sessionId: one.id, sessionMatchId: "A".repeat(32) };
  assert.equal((await t.warmup(one, player, "Warmup", custom)).sessionId, one.id);
  await t.warmup(one, player, "Aircraft", custom);

  const two = await t.host("CoreServer2");
  await t.play(two, player, null);
  const open = { sessionId: two.id, sessionMatchId: "B".repeat(32) };
  assert.equal((await t.warmup(two, player, "Warmup", open)).sessionId, two.id);
  await t.warmup(two, player, "Aircraft", open);
  assert.equal((await t.warmup(one, player, "SafeZones", custom)).sessionId, one.id, "each server hears of its own match");

  await t.quests(player, 1, `&sessionId=${one.id}`);
  assert.equal(await chests(), 0, "the custom match they left");
  await t.quests(player, 1, `&sessionId=${two.id}`);
  assert.equal(await chests(), 1);
  assert.equal((await t.result(player, custom)).totalSeasonXpGained, 0);
  const given = await t.result(player, open);
  assert.ok(given.totalSeasonXpGained > 0);
  assert.deepEqual(await t.result(player, open), given, "sent twice, counted once");

  // The first server's next match is public; the custom one's late reports stay custom, over a restart and without the server.
  await t.play(one, player, null);
  const next = { sessionId: one.id, sessionMatchId: "C".repeat(32) };
  await t.warmup(one, player, "Warmup", next);
  assert.equal((await t.result(player, custom, "late-1")).totalSeasonXpGained, 0);
  assert.ok((await t.result(player, next)).totalSeasonXpGained > 0);
  await one.close();
  await t.restart();
  assert.equal((await t.result(player, custom, "late-2")).totalSeasonXpGained, 0, "its server died");
  await t.quests(player, 2, "", { ...custom, sentSecondsAgo: 5 });
  assert.equal(await chests(), 1);
  await t.quests(player, 2, "", { ...next, sentSecondsAgo: 100 });
  assert.equal(await chests(), 3, "the same list from another match is not a repeat");

  // A server from before the ids were sent: the player's match, as before.
  assert.ok((await t.result(player, {}, "old")).totalSeasonXpGained > 0);
}));

test("a session id that was never here is guessed by the player as if none was named, one that is gone is not", () => {
  const sessions = createSessionStore();
  const from = (sessionId, sessionMatchId) => sourceOf(sessions, { session: { clientId: dedicatedServerClient.id }, body: { sessionId, sessionMatchId }, query: {} });
  assert.equal(from("f".repeat(32)), null);
  assert.equal(sessions.firstUnknown("f".repeat(32)), false, "logged once");
  assert.equal(sourceOf(sessions, { session: { clientId: dedicatedServerClient.id }, body: {}, query: { sessionId: ["a", "a"] } }), null);
  const { id } = sessions.create({});
  assert.equal(from(id).session.id, id);
  sessions.noteMatch("m1", { sessionId: id, customKey: "key", started: true });
  sessions.remove(id);
  assert.deepEqual(from(id, "m2"), { session: null, match: null });
  assert.equal(from(id, "m1").match.customKey, "key");
});

test("a mission's held progress is its own server's; without an id it goes with the player's only mission", () => {
  const missions = createPrimaryMissions();
  assert.deepEqual(missions.start("p", "one"), { before: null, unended: [] });
  const first = missions.heldOrStart("p", "one");
  assert.equal(missions.heldOrStart("p"), first, "a server that names no session in its saves");
  const second = missions.heldOrStart("p", "two");
  assert.notEqual(second, first);
  assert.equal(missions.end("p", "one"), first);
  assert.equal(missions.end("p", "one"), null, "the other mission goes on");
  assert.equal(missions.heldOrStart("p", "two"), second);

  // The start on the next server: its own progress from before counts, the left mission's doesn't.
  const left = missions.heldOrStart("p", "three");
  assert.deepEqual(missions.start("p", "two"), { before: second, unended: [left] });
  assert.equal(missions.end("p", "three"), null);

  const old = createPrimaryMissions();
  const held = old.heldOrStart("p");
  assert.equal(old.end("p", "one"), held);
  old.heldOrStart("p", "one");
  old.heldOrStart("p", "two");
  assert.equal(old.abandon("p").length, 2);
  assert.deepEqual(old.abandon("p"), []);
});

test("held XP goes to the server whose EarnScore gave it", () => {
  const scores = createHeldScores();
  const [a, b] = [{ type: "earnScore", baseXPEarned: 1 }, { type: "earnScore", baseXPEarned: 2 }];
  scores.hold("p", [a], "one");
  scores.hold("p", [b], "two");
  assert.deepEqual([scores.hasEarnScore("p", "two"), scores.hasEarnScore("p", "three")], [true, false]);
  assert.deepEqual(scores.take("p", "two"), [b]);
  assert.deepEqual(scores.take("p", "two"), []);
  assert.deepEqual(scores.take("p"), [a], "a server that names no session");
  assert.deepEqual(scores.take("p"), []);
});
