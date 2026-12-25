import { test } from "node:test";
import assert from "node:assert/strict";
import { getBuild } from "../src/builds/detect.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 4.1 on PS4 (++Fortnite+Release-4.1-CL-4052178): the User-Agent its client sends, from a backend's log of unknown routes.
const ps4Agent = "Fortnite/++Fortnite+Release-4.1-CL-4052178 PS4/";
const pcAgent = "Fortnite/++Fortnite+Release-4.1-CL-4053532 Windows/10.0.19045.1.768.64bit";
const buildOf = (agent) => getBuild({ get: () => agent });

test("PS4's 4.1 is answered as PC's; every other changelist is its own", () => {
  assert.equal(buildOf(ps4Agent), "4053532");
  assert.equal(buildOf(pcAgent), "4053532");
  assert.equal(buildOf("Fortnite/++Fortnite+Release-4.0-CL-4039451 Windows/10.0"), "4039451");
  assert.equal(buildOf("curl/8.0"), "unknown");
});

test("PS4's leaderboards, career stats and content page are PC's, the stats under PS4's names", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Ps4Player");
    const dedicated = await dedicatedServerToken(backend.port);
    const ask = async (agent, path, body, token = player.token) => {
      const response = await send({ host: "127.0.0.1", port: backend.port, path, method: body ? "POST" : "GET",
        headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, body && JSON.stringify(body));
      assert.ok(response.status === 200 || response.status === 204, `${path}: ${response.status}`);
      return response.body;
    };
    // The match, from a PC gameserver of 4.1: the boards rank the season of the build asking.
    await ask(pcAgent, "/fortnite/api/game/v2/battleroyale/recordresults",
      { playlistId: 2, results: [{ accountId: player.accountId, place: 1, kills: 6, secondsAlive: 1200 }] }, dedicated);
    const board = (agent, stat) => ask(agent, `/fortnite/api/leaderboards/type/group/stat/${stat}/window/alltime?ownertype=1`, [player.accountId]);
    const kills = await board(ps4Agent, "br_kills_ps4_m0_p2");
    assert.equal(kills.statName, "br_kills_ps4_m0_p2");
    assert.deepEqual(kills.entries, [{ accountId: player.accountId, value: 6, rank: 1 }]);
    assert.deepEqual((await board(pcAgent, "br_kills_pc_m0_p2")).entries, kills.entries);

    const career = `/fortnite/api/stats/accountId/${player.accountId}/bulk/window/alltime`;
    const [ps4, pc] = [await ask(ps4Agent, career), await ask(pcAgent, career)];
    assert.equal(ps4.find(({ name }) => name === "br_kills_ps4_m0_p2").value, 6);
    assert.ok(ps4.every(({ name }) => name.includes("_ps4_")) && pc.every(({ name }) => name.includes("_pc_")));
    assert.deepEqual(ps4.map((stat) => ({ ...stat, name: stat.name.replace("_ps4_", "_pc_") })), pc);

    const page = "/content/api/pages/fortnite-game";
    assert.deepEqual(await ask(ps4Agent, page), await ask(pcAgent, page));
  } finally {
    backend.close();
  }
});
