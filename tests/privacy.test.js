import { test } from "node:test";
import assert from "node:assert/strict";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #303: 4.5's privacy settings query and update.
const userAgent = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.5-CL-4166199";

const privacy = (port, accountId, token, method = "GET", body) => {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const headers = { "User-Agent": userAgent, Authorization: `bearer ${token}` };
  if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
  return send({ host: "127.0.0.1", port, method, path: `/fortnite/api/game/v2/privacy/account/${accountId}`, headers }, text);
};

test("the privacy settings default to opted in, are set per account and are kept", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PrivacyPlayer");
    const other = await userLogin(backend.port, "PrivacyOther");

    let response = await privacy(backend.port, player.accountId, player.token);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { accountId: player.accountId, optOutOfPublicLeaderboards: false });

    response = await privacy(backend.port, player.accountId, player.token, "POST", { accountId: player.accountId, optOutOfPublicLeaderboards: true });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { accountId: player.accountId, optOutOfPublicLeaderboards: true });

    assert.equal((await privacy(backend.port, player.accountId, player.token)).body.optOutOfPublicLeaderboards, true);
    assert.equal((await privacy(backend.port, other.accountId, other.token)).body.optOutOfPublicLeaderboards, false);

    assert.equal((await privacy(backend.port, other.accountId, player.token, "POST", { optOutOfPublicLeaderboards: false })).status, 403);
    assert.equal((await privacy(backend.port, player.accountId, player.token, "POST", { optOutOfPublicLeaderboards: "yes" })).status, 400);
    assert.equal((await privacy(backend.port, player.accountId, player.token, "POST", {})).body.optOutOfPublicLeaderboards, true);
  } finally {
    backend.close();
  }
});

// The setting did nothing before: an account that turned the public leaderboards off was still on all of them.
test("an account that opted out is on no global leaderboard and in nobody else's cohort, and comes back when it opts in", async () => {
  const backend = await startBackend();
  try {
    const [player, other] = [await userLogin(backend.port, "HiddenAce"), await userLogin(backend.port, "ShownBee")];
    const dedicated = await dedicatedServerToken(backend.port);
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 2, countWins: true,
      results: [player, other].map(({ accountId }) => ({ accountId, place: 1, kills: 3, secondsAlive: 600 })) });
    const wins = "/fortnite/api/leaderboards/type";
    const boards = async () => {
      const global = await post(backend.port, `${wins}/global/stat/br_placetop1_pc_m0_p2/window/alltime?ownertype=1`, other.token);
      const v2 = await get(backend.port, "/fortnite/api/statsv2/leaderboards/br_placetop1_keyboardmouse_m0_playlist_defaultsolo", other.token);
      const cohort = await get(backend.port, `/fortnite/api/game/v2/leaderboards/cohort/${other.accountId}?playlist=pc_m0_p2`, other.token);
      const own = await get(backend.port, `/fortnite/api/game/v2/leaderboards/cohort/${player.accountId}?playlist=pc_m0_p2`, player.token);
      const friends = await post(backend.port, `${wins}/group/stat/br_placetop1_pc_m0_p2/window/alltime?ownertype=1`, other.token, [player.accountId, other.accountId]);
      return [global.body.entries.map(({ accountId }) => accountId), v2.body.entries.map(({ account }) => account), cohort.body.cohortAccounts,
        own.body.cohortAccounts, friends.body.entries.map(({ accountId }) => accountId)].map((ids) => ids.sort());
    };
    const [both, shown] = [[player.accountId, other.accountId].sort(), [other.accountId]];
    assert.deepEqual(await boards(), [both, both, both, both, both]);
    await privacy(backend.port, player.accountId, player.token, "POST", { optOutOfPublicLeaderboards: true });
    // The player still has a cohort of their own, and a board asked for by its accounts (friends) still ranks them.
    assert.deepEqual(await boards(), [shown, shown, shown, both, both]);
    await privacy(backend.port, player.accountId, player.token, "POST", { optOutOfPublicLeaderboards: false });
    assert.deepEqual(await boards(), [both, both, both, both, both]);
  } finally {
    backend.close();
  }
});
