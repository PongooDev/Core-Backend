import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { enduranceBadgeRewards } from "../src/events/endurance.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

const agent1320 = "Fortnite/++Fortnite+Release-13.20-CL-13777676 Windows/10.0.17134.1.256.64bit";
const call = (port, method, path, token, body) => send({ host: "127.0.0.1", port, method, path,
  headers: { "User-Agent": agent1320, Authorization: `bearer ${token}`, ...(body && { "Content-Type": "application/json" }) } }, body && JSON.stringify(body));
const post = (port, path, token, body) => call(port, "POST", path, token, body);

const badge = (wave) => ({ templateId: `WorldItem:EnduranceMode_Badge_Wave_${String(wave).padStart(2, "0")}`, count: 1 });

test("an Endurance run gives its zone's packs by the last wave completed", () => {
  assert.deepEqual(enduranceBadgeRewards([badge(1)], "Theater_Start_Outpost11"), [{ templateId: "CardPack:zcp_endurance_t01", quantity: 1 }]);
  assert.deepEqual(enduranceBadgeRewards([badge(12)], "Theater_Hard_Outpost11"), [{ templateId: "CardPack:zcp_endurance_t03", quantity: 3 }]);
  assert.deepEqual(enduranceBadgeRewards([badge(30)], "Theater_Nightmare_Outpost1"), [{ templateId: "CardPack:zcp_endurance_t04", quantity: 6 }]);
  assert.deepEqual(enduranceBadgeRewards([{ templateId: "WorldItem:IronCityMissionBadge03", count: 1 }], "Theater_Start_Outpost11"), []);
  assert.deepEqual(enduranceBadgeRewards([badge(30)], "Theater_Start_Zone1"), []);
  assert.deepEqual(enduranceBadgeRewards(undefined, undefined), []);
});

test("the Endurance packs open: each zone's rewards with gold, and the wave 30 banners", () => {
  inBuild("13777676", () => {
    for (const zone of [1, 2, 3, 4]) {
      const contents = rollContents(`CardPack:zcp_endurance_t0${zone}`);
      assert.ok(contents.length >= 2, `zone ${zone}`);
      assert.equal(contents.find(({ templateId }) => templateId === "AccountResource:eventcurrency_scaling")?.quantity, 10 * zone);
      assert.deepEqual(rollContents(`CardPack:cardpack_endurancewave30banner_theater0${zone}`), [{ templateId: `HomebaseBannerIcon:EnduranceWave30Theater0${zone}`, quantity: 1 }]);
    }
  });
});

test("a mission end pays the owner and a helper once each, and an unknown session pays nothing", async () => {
  const backend = await startBackend();
  try {
    const server = await userLogin(backend.port, "CoreServer1");
    const dedicated = await dedicatedServerToken(backend.port);
    const owner = await userLogin(backend.port, "ShieldOwner");
    const helper = await userLogin(backend.port, "ShieldHelper");
    const info = (await call(backend.port, "GET", "/fortnite/api/game/v2/world/info", owner.token)).body;
    const isShield = ({ missionDifficultyInfo }) => /^Theater_Start_Outpost\d+$/.test(missionDifficultyInfo.rowName);
    const theater = info.missions.find(({ availableMissions }) => availableMissions.some(isShield));
    const mission = theater.availableMissions.find(isShield);
    const zone = { worldId: "", theaterId: theater.theaterId, theaterMissionId: mission.missionGuid, theaterMissionAlertId: "", zoneThemeClass: "" };
    const register = async () => (await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 4, maxPrivatePlayers: 0, buildUniqueId: "595160781", attributes: { ZONEINSTANCEID_s: JSON.stringify(zone), GAMEMODE_s: "FORTPVE" }
    })).body.id;
    const command = (player, name, body) => post(backend.port,
      `/fortnite/api/game/v2/profile/${player.accountId}/dedicated_server/${name}?profileId=campaign&rvn=-1`, dedicated, body);
    const end = (player, sessionId, badges) => command(player, "EndPrimaryMission",
      { advance: [], matchmakingSessionId: sessionId, missionName: "m", missionStatus: "Failed", earnedBadgeData: badges });
    // An automatically opened pack waits as an item until the rewards screen opens it.
    const packs = async (player) => Object.values((await post(backend.port,
      `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=campaign&rvn=-1`, player.token, {})).body.profileChanges[0].profile.items)
      .filter(({ templateId }) => /zcp_endurance_t01$/i.test(templateId)).reduce((total, { quantity }) => total + quantity, 0);

    const first = await register();
    for (const player of [owner, helper]) {
      const ended = await end(player, first, [badge(4), badge(12)]);
      assert.equal(ended.status, 200, JSON.stringify(ended.body).slice(0, 300));
      assert.equal(await packs(player), 3, "the last wave's, once");
      await end(player, first, [badge(12)]);
      await command(player, "StartPrimaryMission", { advance: [], matchmakingSessionId: first, missionName: "m" });
      await end(player, first, [badge(12)]);
      assert.equal(await packs(player), 3, "sent again, and again after a rejoin");
    }
    assert.equal((await end(owner, "no-session", [badge(12)])).status, 200);
    assert.equal(await packs(owner), 3, "an unknown session");
    await end(owner, await register(), [badge(5)]);
    assert.equal(await packs(owner), 4, "the next run");
  } finally {
    backend.close();
  }
});
