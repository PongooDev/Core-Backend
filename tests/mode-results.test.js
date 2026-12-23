import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { resultRulesOf } from "../src/events/ltms.js";
import { grantAthenaQuest } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// What a mode's results count for, by its playlist's own settings (events/ltms.js resultRulesOf).
const v45 = "4166199", v521 = "4288479", v740 = "5046157", v1010 = "7955722", v1040 = "9380822", v1100 = "9603448", v1110 = "9901083", v1261 = "13498980", v1330 = "13884634";
const nothing = { unrecorded: true, rewardless: false, noStats: false };
const everything = { unrecorded: false, rewardless: false, noStats: false };
const noRewards = { unrecorded: false, rewardless: true, noStats: false };

test("each mode counts what its playlist lets it", () => {
  assert.deepEqual(resultRulesOf(35, v45), nothing, "4.5's only mode with the id");
  for (const build of [v45, v521, v740, v1040, v1330]) assert.deepEqual(resultRulesOf(35, build, "playlist_playground"), nothing, `Playground on ${build}`);
  assert.deepEqual(resultRulesOf(997, v1040), noRewards, "10.40's Combine");
  assert.deepEqual(resultRulesOf(6635, v1330, "playlist_battlelab"), noRewards, "Battle Lab");
  assert.deepEqual(resultRulesOf(288, v1330), noRewards, "Party Royale");
  assert.deepEqual(resultRulesOf(1061, v1010), nothing, "the tutorial, switched on before its builds");
  assert.deepEqual(resultRulesOf(323, v1261), { ...everything, noStats: true }, "The Device");
  assert.deepEqual(resultRulesOf(323, v1040), everything, "The End");
  for (const id of [2, 10, 9, 50, 280]) assert.deepEqual(resultRulesOf(id, v1040), everything);
});

test("a mode that shares its id with one of them, or isn't known, loses nothing", () => {
  for (const suffix of ["zebrawallet_a", "beachassault"]) assert.deepEqual(resultRulesOf(35, v1040, `playlist_creative_${suffix}`), everything);
  assert.deepEqual(resultRulesOf(35, v1330, "playlist_playgroundv2"), everything, "Creative");
  // From 7.00 the id alone could be Creative or, on 10.40, Zone Wars.
  for (const build of [v740, v1040, v1330]) assert.deepEqual(resultRulesOf(35, build), everything);
  for (const build of [v1100, v1110]) assert.deepEqual(resultRulesOf(997, build, "playlist_crucible_solo"), everything, "11.x's Combine takes the default quests");
});

test("a 4.5 Playground match that ends in the storm moves no challenge, XP or stat; a Solo match does (CoreV2 #344)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PlaygroundPlayer");
    const agent = `Fortnite/++Fortnite+Release-4.5-CL-${v45} Windows/10.0.19045.1.256.64bit`;
    const as = async (method, path, token, body) => (await send({ host: "127.0.0.1", port: backend.port, method, path,
      headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${token}` } }, body ? JSON.stringify(body) : undefined)).body;
    const athena = async () => (await as("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, player.token, {}))
      .profileChanges[0].profile;
    await athena();
    const session = openSession(createProfileStore(backend.dataDir), player.accountId);
    const itemId = grantAthenaQuest(session.profile("athena"), "athenadailyquest_playerelimination");
    assert.ok(itemId);
    session.commit();
    const eliminations = async () => Object.entries((await athena()).items[itemId].attributes).filter(([name]) => name.startsWith("completion_")).map(([, count]) => count);

    const server = await dedicatedServerToken(backend.port);
    const report = async (playlistId) => (await as("POST", "/fortnite/api/game/v2/battleroyale/recordresults", server, { playlistId, matchId: `match${playlistId}`,
      countWins: true, results: [{ accountId: player.accountId, place: 1, kills: 2, secondsAlive: 3300 }] })).results[0];
    const stats = async () => (await as("GET", `/fortnite/api/stats/accountId/${player.accountId}/bulk/window/alltime`, player.token)) ?? [];
    const before = await athena();
    const playground = await report(35);
    assert.deepEqual([playground.accountId, playground.totalSeasonXpGained], [player.accountId, 0]);
    assert.deepEqual(await eliminations(), [0]);
    assert.equal((await athena()).stats.attributes.xp, before.stats.attributes.xp);
    assert.deepEqual((await stats()).filter(({ value }) => value > 0), []);

    assert.ok((await report(2)).totalSeasonXpGained > 0);
    assert.deepEqual(await eliminations(), [2]);
    assert.notEqual((await stats()).filter(({ value }) => value > 0).length, 0);
  } finally {
    await backend.close();
  }
});

// The matchmaking service's WebSocket, with the ticket in its Authorization header (as tests/matchmaking-service.test.js).
function matchmakingClient(port, authorization) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1", port, path: "/",
      headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"), Authorization: authorization }
    });
    request.on("error", reject);
    request.on("upgrade", (response, socket, head) => {
      const messages = [];
      const waiters = [];
      let buffer = Buffer.alloc(0);
      let closed = false;
      const deliver = (text) => (waiters.length ? waiters.shift()(text) : messages.push(text));
      const receive = (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 2) {
          const opcode = buffer[0] & 0x0f;
          let length = buffer[1] & 0x7f;
          let offset = 2;
          if (length === 126) {
            length = buffer.readUInt16BE(2);
            offset = 4;
          }
          if (buffer.length < offset + length) return;
          const frame = buffer.subarray(offset, offset + length);
          buffer = buffer.subarray(offset + length);
          if (opcode === 0x1) deliver(frame.toString("utf8"));
          if (opcode === 0x8) closed = true;
        }
      };
      receive(head);
      socket.on("data", receive);
      socket.on("close", () => {
        closed = true;
        while (waiters.length) waiters.shift()(null);
      });
      resolve({
        send: (text) => {
          const payload = Buffer.from(text);
          const mask = crypto.randomBytes(4);
          socket.write(Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, Buffer.from(payload.map((byte, index) => byte ^ mask[index % 4]))]));
        },
        next: () => (messages.length ? Promise.resolve(messages.shift()) : closed ? Promise.resolve(null) : new Promise((done) => waiters.push(done))),
        close: () => socket.destroy()
      });
    });
    request.end();
  });
}
const authorizationOf = ({ ticketType, payload, signature }) => `Epic-Signed ${ticketType} ${payload} ${signature}`;
async function nextOf(connection, name) {
  let message;
  do message = JSON.parse(await connection.next()); while (message.name !== name);
  return message;
}

test("on 10.40 a match is Playground by its bucket's playlist; one the backend can't name counts as before", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 100 });
  const connections = [];
  try {
    const as = async (method, path, token, body) => (await send({ host: "127.0.0.1", port: backend.port, method, path,
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-10.40-CL-${v1040} Windows/10.0.19045.1.256.64bit`, "Content-Type": "application/json",
        Authorization: `bearer ${token}` } }, body ? JSON.stringify(body) : undefined)).body;
    const host = await userLogin(backend.port, "Server1040");
    const session = await as("POST", "/fortnite/api/matchmaking/session", host.token, { ownerId: host.accountId, ownerName: "Core", serverName: "Core-1",
      serverAddress: "127.0.0.1", serverPort: 7777, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: v1040, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NAE" } });
    const server = await matchmakingClient(backend.port, authorizationOf(await as("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}`
      + `?bucketIds=${encodeURIComponent(`${v1040}:0:NAE:**`)}&minPlayers=1&maxPlayers=100`, host.token)));
    connections.push(server);
    await nextOf(server, "Registered");
    const [matched, unknown] = [await userLogin(backend.port, "MatchedPlayer"), await userLogin(backend.port, "UnknownPlayer")];
    const client = await matchmakingClient(backend.port, authorizationOf(await as("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${matched.accountId}`
      + `?partyPlayerIds=${matched.accountId}&bucketId=${v1040}:0:NAE:playlist_playground&player.platform=Windows`, matched.token)));
    connections.push(client);
    const { matchId } = (await nextOf(server, "AssignMatch")).payload;
    server.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId, result: "ready" } }));
    await nextOf(client, "Play");

    const token = await dedicatedServerToken(backend.port);
    // As a Core from before the report named its quest context: Zone Wars' would look the same.
    await as("POST", "/fortnite/api/game/v2/battleroyale/recordresults", token, { playlistId: 35, matchId: "playground1040", countWins: true,
      results: [matched, unknown].map(({ accountId }, index) => ({ accountId, place: index + 1, kills: 2, secondsAlive: 900 })) });
    const played = async ({ accountId, token: own }) => Object.keys((await as("GET", `/fortnite/api/statsv2/account/${accountId}`, own)).stats ?? {}).length > 0;
    assert.deepEqual([await played(matched), await played(unknown)], [false, true]);
  } finally {
    for (const connection of connections) connection.close();
    await backend.close();
  }
});
