import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { missionAlertTier } from "../src/gamedata/world.js";
import { alertsRemaining, claimMissionAlertRewards, completeMissionAlert, emptyAlertRecord } from "../src/profiles/alerts.js";
import { trackChanges } from "../src/profiles/changes.js";
import { addMissingStats, defaultStats } from "../src/profiles/defaults.js";
import { worldInfo } from "../src/world/theaters.js";
import { dedicatedServerToken, get, post, startBackend, userLogin } from "./helpers.js";

function memorySession() {
  const trackers = {};
  return {
    profile(profileId) {
      trackers[profileId] ??= trackChanges({ profileId, stats: { attributes: defaultStats(profileId) }, items: {} });
      return trackers[profileId];
    }
  };
}

const now = new Date("2026-10-19T12:00:00Z");
const hours = (count) => new Date(now.getTime() + count * 60 * 60 * 1000);
const alert = (guid) => ({
  missionAlertGuid: guid,
  missionAlertRewards: { tierGroupName: "MissionAlert_Proto_01", items: [{ itemType: "CardPack:zcp_mtx_boost50", quantity: 1 }] }
});
const record = (session) => session.profile("profile0").profile.stats.attributes.mission_alert_redemption_record;

test("alerts sit on missions whose tile and difficulty allow one, a region each, with their tier's rewards", () => {
  const info = worldInfo(now);
  info.missionAlerts.forEach(({ theaterId, availableMissionAlerts }, index) => {
    const data = info.theaters[index];
    const missions = info.missions[index].availableMissions;
    const regions = availableMissionAlerts.map(({ tileIndex }) => data.regions.findIndex((region) => region.tileIndices.includes(tileIndex)));
    assert.equal(new Set(regions).size, regions.length, `${theaterId}: one alert per region`);
    for (const { categoryName, tileIndex, missionAlertRewards, availableUntil } of availableMissionAlerts) {
      const mission = missions.find((candidate) => candidate.tileIndex === tileIndex);
      assert.ok(mission && data.tiles[tileIndex].canBeMissionAlert);
      assert.equal(categoryName, "GeneralCategory");
      assert.equal(missionAlertRewards.tierGroupName, missionAlertTier(mission.missionDifficultyInfo.rowName).lootTierGroup);
      assert.ok(missionAlertRewards.items.some(({ itemType }) => itemType.startsWith("CardPack:zcp_mtx_")));
      assert.equal(availableUntil, "2026-10-19T23:59:59.999Z");
    }
  });
  assert.ok(info.missionAlerts.some(({ availableMissionAlerts }) => availableMissionAlerts.length));
  assert.deepEqual(worldInfo(now).missionAlerts, info.missionAlerts, "the same all day");
});

test("1.7.2 adds the notes' storm alerts and 1.8 one a region (StormLowCategory, the map's storm swirl), on another mission (Core-Backend #91)", () => {
  for (const changelist of ["3700114", "3724489"]) {
    inBuild(changelist, () => {
      const info = worldInfo(now);
      let storms = 0;
      info.missionAlerts.forEach(({ theaterId, availableMissionAlerts }, index) => {
        const data = info.theaters[index];
        const missions = info.missions[index].availableMissions;
        assert.equal(new Set(availableMissionAlerts.map(({ tileIndex }) => tileIndex)).size, availableMissionAlerts.length, `${theaterId}: one alert a mission`);
        const stormCount = availableMissionAlerts.filter(({ categoryName }) => categoryName === "StormLowCategory").length;
        assert.equal(stormCount, (changelist === "3700114" ? [5, 8, 9, 10] : [2, 10, 5, 5])[index] ?? 0, `${changelist} ${theaterId}`);
        for (const category of new Set(availableMissionAlerts.map(({ categoryName }) => categoryName))) {
          if (changelist === "3700114" && category === "StormLowCategory") continue;
          const alerts = availableMissionAlerts.filter(({ categoryName }) => categoryName === category);
          const regions = alerts.map(({ tileIndex }) => data.regions.findIndex((region) => region.tileIndices.includes(tileIndex)));
          assert.equal(new Set(regions).size, regions.length, `${theaterId}: one ${category} alert per region`);
        }
        for (const { categoryName, tileIndex, missionAlertRewards } of availableMissionAlerts) {
          const mission = missions.find((candidate) => candidate.tileIndex === tileIndex);
          const tier = missionAlertTier(mission.missionDifficultyInfo.rowName, categoryName);
          assert.equal(missionAlertRewards.tierGroupName, tier.lootTierGroup, `${changelist} ${categoryName}`);
          if (categoryName !== "StormLowCategory") continue;
          storms++;
          assert.match(tier.lootTierGroup, /^MissionAlert_Storm_T\d\d$/);
          assert.deepEqual(missionAlertRewards.items.map(({ itemType }) => itemType.replace(/_t0\d_/, "_t0N_")), ["CardPack:zcp_reagent_c_t0N_high"]);
        }
      });
      assert.ok(storms >= 4, `${changelist}: ${storms} storm alerts`);
    });
  }
  // The Storm rows wait for EventFlag.FirstStorm, which Core doesn't run; spreading-only rows are never alerts.
  inBuild("3724489", () => {
    assert.equal(missionAlertTier("Theater_Normal_Zone1", "StormCategory"), undefined);
    assert.equal(missionAlertTier("Theater_Normal_Zone1", "StormLowCategory").lootTierGroup, "MissionAlert_Storm_T06");
  });
});

test("three alerts a day: each takes the oldest claim time, a done alert doesn't count twice", () => {
  const session = memorySession();
  assert.equal(alertsRemaining(record(session), now), 3);
  assert.ok(completeMissionAlert(session, "theater", alert("a"), now));
  assert.equal(completeMissionAlert(session, "theater", alert("a"), now), false);
  assert.ok(completeMissionAlert(session, "theater", alert("b"), hours(1)));
  assert.ok(completeMissionAlert(session, "other", alert("c"), hours(2)));
  assert.equal(completeMissionAlert(session, "theater", alert("d"), hours(3)), false);
  assert.equal(alertsRemaining(record(session), hours(3)), 0);
  assert.equal(alertsRemaining(record(session), hours(24)), 1);

  assert.ok(completeMissionAlert(session, "theater", alert("d"), hours(24)));
  const { lastClaimTimes, oldestClaimIndex, lastClaimedGuidPerTheater, pendingMissionAlertRewards } = record(session);
  assert.deepEqual(lastClaimTimes, [hours(24), hours(1), hours(2)].map((date) => date.toISOString()));
  assert.equal(oldestClaimIndex, 1);
  assert.deepEqual(lastClaimedGuidPerTheater, [{ theaterGUID: "other", missionAlertGuid: "c" }, { theaterGUID: "theater", missionAlertGuid: "d" }]);
  assert.equal(pendingMissionAlertRewards.items.length, 4);
});

test("claiming opens the pending rewards and reports them", () => {
  const session = memorySession();
  completeMissionAlert(session, "theater", alert("a"), now);
  const notifications = [];
  claimMissionAlertRewards(session, notifications);
  const [complete] = notifications;
  assert.equal(complete.type, "missionAlertComplete");
  assert.deepEqual(complete.lootGranted.items.map(({ itemType, quantity, itemProfile }) => [itemType, quantity, itemProfile]),
    [["Currency:mtxgiveaway", 50, "profile0"]]);
  const vbucks = session.profile("profile0").profile.items[complete.lootGranted.items[0].itemGuid];
  assert.equal(vbucks.quantity, 50);
  assert.deepEqual(record(session).pendingMissionAlertRewards, { tierGroupName: "", items: [] });

  claimMissionAlertRewards(session, notifications);
  assert.equal(notifications.length, 1, "nothing pending, nothing to report");
});

test("9.00 on: no quota, each alert once, kept until the alert is gone", () => {
  for (const build of ["6337466", "13777676"]) inBuild(build, () => {
    const session = memorySession();
    const until = hours(12).toISOString();
    for (const guid of ["a", "b", "c", "d", "e"]) {
      assert.equal(completeMissionAlert(session, "theater", { ...alert(guid), categoryName: "GeneralCategory", availableUntil: until }, now), true, `${build} ${guid}`);
    }
    assert.equal(completeMissionAlert(session, "theater", { ...alert("a"), categoryName: "GeneralCategory", availableUntil: until }, now), false, "done already");
    assert.equal(record(session).pendingMissionAlertRewards.items.length, 5);
    assert.deepEqual(record(session).claimData[0], { missionAlertId: "a", redemptionDateUtc: now.toISOString(), evictClaimDataAfterUtc: until });
    completeMissionAlert(session, "theater", { ...alert("f"), categoryName: "GeneralCategory", availableUntil: hours(36).toISOString() }, hours(13));
    assert.deepEqual(record(session).claimData.map(({ missionAlertId }) => missionAlertId), ["f"]);
  });
  // A record made on an older build gets the list too.
  const profile = { profileId: "profile0", stats: { attributes: { ...defaultStats("profile0"), mission_alert_redemption_record: { pendingMissionAlertRewards: { tierGroupName: "", items: [] } } } }, items: {} };
  inBuild("13777676", () => addMissingStats(profile));
  assert.deepEqual(profile.stats.attributes.mission_alert_redemption_record.claimData, []);
});

test("records without quota slots get them", () => {
  const profile = { profileId: "profile0", stats: { attributes: { ...defaultStats("profile0"), mission_alert_redemption_record: { ...emptyAlertRecord(), lastClaimTimes: [] } } }, items: {} };
  assert.equal(addMissingStats(profile), true);
  assert.equal(alertsRemaining(profile.stats.attributes.mission_alert_redemption_record, now), 3);
});

test("a won alert mission queues the alert's rewards and ClaimMissionAlertRewards hands them out", async () => {
  const backend = await startBackend();
  try {
    const server = await userLogin(backend.port, "CoreServer1");
    const dedicated = await dedicatedServerToken(backend.port);
    const player = await userLogin(backend.port, "AlertPlayer");
    const route = (kind, name) => `/fortnite/api/game/v2/profile/${player.accountId}/${kind}/${name}?profileId=profile0&rvn=-1`;
    const info = (await get(backend.port, "/fortnite/api/game/v2/world/info", player.token)).body;
    const theater = info.missionAlerts.find(({ availableMissionAlerts }) => availableMissionAlerts.length);
    const [missionAlert] = theater.availableMissionAlerts;
    const mission = info.missions.find(({ theaterId }) => theaterId === theater.theaterId).availableMissions
      .find(({ tileIndex }) => tileIndex === missionAlert.tileIndex);

    const zone = { worldId: "", theaterId: theater.theaterId, theaterMissionId: mission.missionGuid, theaterMissionAlertId: missionAlert.missionAlertGuid, zoneThemeClass: "" };
    const registered = await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 4, maxPrivatePlayers: 0, buildUniqueId: "595160781",
      attributes: { ZONEINSTANCEID_s: JSON.stringify(zone), GAMEMODE_s: "FORTPVE" }
    });
    await post(backend.port, route("dedicated_server", "EndPrimaryMission"), dedicated,
      { matchmakingSessionId: registered.body.id, missionName: "m", missionStatus: "Succeeded", advance: [] });

    const queried = await post(backend.port, route("client", "QueryProfile"), player.token, {});
    const pending = queried.body.profileChanges[0].profile.stats.attributes.mission_alert_redemption_record.pendingMissionAlertRewards;
    assert.deepEqual(pending.items.map(({ itemType }) => itemType), missionAlert.missionAlertRewards.items.map(({ itemType }) => itemType));

    const claimed = await post(backend.port, route("client", "ClaimMissionAlertRewards"), player.token, {});
    assert.equal(claimed.status, 200);
    const [complete] = claimed.body.notifications;
    assert.equal(complete.type, "missionAlertComplete");
    assert.ok(complete.lootGranted.items.some(({ itemType }) => itemType === "Currency:mtxgiveaway"));
  } finally {
    backend.close();
  }
});
