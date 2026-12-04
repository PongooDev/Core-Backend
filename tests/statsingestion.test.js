import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { clientToken, dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

// CoreV2 #723: 9.20+ gameservers upload Horde Rush's score and the Crucible's times to the stats ingestion service.
const bestScore = "mash_bestscore_gamepad_m0_playlist_mash_squads";
const courseTime = "crucible_timeoverall_gamepad_m0_playlist_crucible_solo";

test("a gameserver's stats ingestion upload answers 204 and the stats come back through stats v2", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-statsingestion-"));
  let backend = await startBackend({ dataDir });
  try {
    const player = await userLogin(backend.port, "IngestPlayer");
    const friend = await userLogin(backend.port, "IngestFriend");
    const dedicated = await dedicatedServerToken(backend.port);
    const upload = (token, stats) => post(backend.port, "/api/stats/fortnite", token,
      { timestamp: Math.floor(Date.now() / 1000), appId: "fortnite", stats });

    // A player can't upload; the DedicatedServer client can, and an unknown account or a non-number is skipped.
    assert.equal((await upload(player.token, [{ ownerId: player.accountId, stats: { [bestScore]: 99999 } }])).status, 403);
    assert.equal((await upload(dedicated, [
      { ownerId: player.accountId, stats: { [bestScore]: 1200, [courseTime]: 95000, junk: "x" } },
      { ownerId: friend.accountId, stats: { [bestScore]: 800 } },
      { ownerId: "0123456789abcdef0123456789abcdef", stats: { [bestScore]: 5 } }
    ])).status, 204);
    // A worse score keeps the best, and a slower course time the faster one.
    assert.equal((await upload(dedicated, [{ ownerId: player.accountId, stats: { [bestScore]: 300, [courseTime]: 99000 } }])).status, 204);

    backend.close();
    backend = await startBackend({ dataDir });
    const again = await userLogin(backend.port, "IngestPlayer");
    const payload = JSON.stringify({ appId: "fortnite", startDate: 0, endDate: 9223372036854775807,
      owners: [player.accountId, friend.accountId], stats: [bestScore] });
    const query = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/statsv2/query",
      headers: { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-9.21-CL-6922310",
        Authorization: `bearer ${again.token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } }, payload);
    assert.equal(query.status, 200);
    assert.deepEqual(query.body.map(({ accountId, stats }) => ({ accountId, stats })), [
      { accountId: player.accountId, stats: { [bestScore]: 1200 } },
      { accountId: friend.accountId, stats: { [bestScore]: 800 } }
    ]);

    const account = await send({ host: "127.0.0.1", port: backend.port, path: `/fortnite/api/statsv2/account/${player.accountId}`,
      headers: { Authorization: `bearer ${again.token}` } });
    assert.equal(account.body.stats[courseTime], 95000);
    assert.ok(!("junk" in account.body.stats));
  } finally {
    backend.close();
  }
});

// Core-Backend #450: 9.30's ReportLocalPlayerStats goes out with the server's "Client" credential (0x640240), a
// client_credentials token of the game's own client, so the 9.30 host's upload was refused.
test("a gameserver's Client credential and server account upload from a Trusted Hosting IP; a player's token can't", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "IngestClientPlayer");
    const server = await userLogin(backend.port, "CoreServer7");
    const client = await clientToken(backend.port);
    const upload = (token, score) => post(backend.port, "/api/stats/fortnite", token,
      { timestamp: Math.floor(Date.now() / 1000), appId: "fortnite", stats: [{ ownerId: player.accountId, stats: { [bestScore]: score } }] });

    const refused = await upload(player.token, 99999);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.common.missing_permission");
    assert.equal((await upload(client, 2500)).status, 204);
    assert.equal((await upload(server.token, 3100)).status, 204);

    const account = await send({ host: "127.0.0.1", port: backend.port, path: `/fortnite/api/statsv2/account/${player.accountId}`,
      headers: { Authorization: `bearer ${player.token}` } });
    assert.equal(account.body.stats[bestScore], 3100);
  } finally {
    backend.close();
  }
});

// Core-Backend #481: 11.00's (CL-9603448) The Combine uploads each improved course time (UploadStats after
// TriggerCourseFinish), reads the player's 18 times back through statsv2/query when it registers them, and the course's
// global leaderboard asks GET /fortnite/api/statsv2/leaderboards/crucible_timeoverall_<input>_m0_playlist_crucible_solo.
test("The Combine's course times keep each player's fastest and rank the fastest first", async () => {
  const backend = await startBackend();
  try {
    const agent = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.00-CL-9603448";
    const runner = await userLogin(backend.port, "CombineRunner");
    const rival = await userLogin(backend.port, "CombineRival");
    const idle = await userLogin(backend.port, "CombineIdle");
    const dedicated = await dedicatedServerToken(backend.port);
    const overall = "crucible_timeoverall_keyboardmouse_m0_playlist_crucible_solo";
    const zone1 = "crucible_timezone1_keyboardmouse_m0_playlist_crucible_solo";
    const upload = (ownerId, stats) => post(backend.port, "/api/stats/fortnite", dedicated,
      { timestamp: Math.floor(Date.now() / 1000), appId: "fortnite", stats: [{ ownerId, stats }] });

    assert.equal((await upload(runner.accountId, { [overall]: 141250, [zone1]: 30100 })).status, 204);
    assert.equal((await upload(rival.accountId, { [overall]: 98400 })).status, 204);
    // A slower run, and a time of 0, leave the fastest.
    assert.equal((await upload(runner.accountId, { [overall]: 150000, [zone1]: 0 })).status, 204);
    assert.equal((await upload(runner.accountId, { [overall]: 120500 })).status, 204);

    const headers = (token) => ({ "User-Agent": agent, Authorization: `bearer ${token}` });
    const board = await send({ host: "127.0.0.1", port: backend.port, path: `/fortnite/api/statsv2/leaderboards/${overall}`, headers: headers(runner.token) });
    assert.equal(board.status, 200);
    assert.deepEqual(board.body, { entries: [{ account: rival.accountId, value: 98400 }, { account: runner.accountId, value: 120500 }], maxSize: 1000 });

    const payload = JSON.stringify({ appId: "fortnite", startDate: 0, endDate: 9223372036854775807,
      owners: [runner.accountId, idle.accountId], stats: [overall, zone1, "crucible_timezone2_keyboardmouse_m0_playlist_crucible_solo"] });
    const query = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/statsv2/query",
      headers: { ...headers(dedicated), "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } }, payload);
    assert.equal(query.status, 200);
    assert.deepEqual(query.body.map(({ accountId, stats }) => ({ accountId, stats })), [
      { accountId: runner.accountId, stats: { [overall]: 120500, [zone1]: 30100 } },
      { accountId: idle.accountId, stats: {} }
    ]);
  } finally {
    backend.close();
  }
});

// 11.10's (CL-9901083) Halloween Combine uploads and asks its own stats, crucible2_time*: a leaderboard apart from the older course's.
test("11.10's Halloween Combine has its own leaderboard, the fastest first", async () => {
  const backend = await startBackend();
  try {
    const agent = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.10-CL-9901083";
    const runner = await userLogin(backend.port, "SpookyRunner");
    const rival = await userLogin(backend.port, "SpookyRival");
    const dedicated = await dedicatedServerToken(backend.port);
    const overall = "crucible2_timeoverall_keyboardmouse_m0_playlist_crucible_solo";
    const upload = (ownerId, stats) => post(backend.port, "/api/stats/fortnite", dedicated,
      { timestamp: Math.floor(Date.now() / 1000), appId: "fortnite", stats: [{ ownerId, stats }] });
    for (const [owner, time] of [[runner, 141250], [rival, 98400], [runner, 150000], [runner, 120500]]) assert.equal((await upload(owner.accountId, { [overall]: time })).status, 204);
    assert.equal((await upload(rival.accountId, { [overall.replace("crucible2", "crucible")]: 80000 })).status, 204);
    const board = await send({ host: "127.0.0.1", port: backend.port, path: `/fortnite/api/statsv2/leaderboards/${overall}`,
      headers: { "User-Agent": agent, Authorization: `bearer ${runner.token}` } });
    assert.deepEqual(board.body, { entries: [{ account: rival.accountId, value: 98400 }, { account: runner.accountId, value: 120500 }], maxSize: 1000 });
  } finally {
    backend.close();
  }
});
