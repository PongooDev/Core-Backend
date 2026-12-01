import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { dustyDepotLab, retailRow, tiltedTown, urgentMission1CalendarEvent, urgentMission3CalendarEvent, urgentMission4CalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockSlab, configureEvents, lobbySeason10, urgentMission1, urgentMission2, urgentMission3, urgentMission4 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hasLtm, isHeldLtm, ltmOn } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { riftZonesStates, urgentMissionsFlagsNow, urgentMissionsStates } from "../src/events/seasonx.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { buildGameData, dataBuild } from "../src/gamedata/read.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 10.10 (CL-7955722, Content Update v10.10, 20 August 2019) on its own data (gamedata/7955722): Season X's
// Missions' Worlds Collide and later weeks, two more Urgent Missions (The Leftovers, Junk Storm), Retail Row's Rift Zone,
// the Block's 10.10 builds, Sword Fight, the Season X shop's later cosmetics and the V6 Launcher. 10.10 split DefaultGameData
// in four and dropped Balance/AthenaGameData; its data reads as 10.00's otherwise.
const v1010 = "7955722";
const v1000 = "7704164";
const v10000 = "7658179";
const userAgent1010 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.10-CL-7955722";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const seasonX = { mode: "auto", seasonStarts: { 10: "2019-08-01" } };
const typesOf = (states) => states[0]?.events.map(({ eventType }) => eventType) ?? [];

test("10.10 is CL-7955722 on its own data, Season X's Battle Pass as 10.00's", () => {
  assert.equal(versionOf(v1010), "10.10");
  assert.deepEqual(allowedBuildList(["10.10"]), [v1010]);
  assert.equal(dataBuild(v1010), v1010);
  assert.equal(dataBuild(v1000), v1000, "10.00 keeps its own data");
  assert.equal(dataBuild(v10000), v1000);
  assert.equal(releasedOn(v1010), Date.UTC(2019, 7, 20));
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1010, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [10, "BRSeason10", 100]);
  assert.deepEqual(season, inBuild(v1000, athenaSeason), "AthenaSeason10 is 10.00's");
  // 10.10 took the fabricator out (no FabricatorData, no DisintegrateItems): no goo values.
  assert.deepEqual(buildGameData(v1010, "fabricator", {}).values, {});
  assert.ok(Object.keys(buildGameData(v1000, "fabricator", {}).values).length > 1000);
});

test("10.10's cosmetics: Major Lazer, the B.R.U.T.E. pair, Gutbomb and Hothouse; 10.00 has none of them", () => {
  for (const [id, name] of [["AthenaCharacter:cid_474_athena_commando_m_lasagna", "Major Lazer"],
    ["AthenaCharacter:cid_494_athena_commando_m_mechpilotshark", "B.R.U.T.E. Navigator"],
    ["AthenaCharacter:cid_505_athena_commando_m_militiamascotburger", "Gutbomb"],
    ["AthenaCharacter:cid_506_athena_commando_m_militiamascottomato", "Hothouse"]]) {
    assert.equal(inBuild(v1010, athenaCosmetics)[id]?.name.trim(), name, id);
  }
  assert.equal(inBuild(v1000, athenaCosmetics)["AthenaCharacter:cid_474_athena_commando_m_lasagna"], undefined);
});

test("Season X's Missions: 10.10 fills in Worlds Collide (Mission 3) and Mission 4", () => {
  inBuild(v1010, () => {
    const bundles = athenaChallengeBundles();
    assert.equal(bundles.missionbundle_s10_03.quests[0].quest, "quest_br_s10_worldscollide_001");
    assert.equal(bundles.missionbundle_s10_03.quests.length, 14);
    assert.deepEqual(athenaChallengeSchedules().season10_mission_schedule, inBuild(v1000, athenaChallengeSchedules).season10_mission_schedule);
  });
  assert.equal(inBuild(v1000, athenaChallengeBundles).missionbundle_s10_03.quests[0].quest, "quest_br_damage_shotgun", "10.00's placeholder");
});

test("10.10's Urgent Missions: 10.00's two, The Leftovers from 15 August and Junk Storm from 22 to 29 August", () => {
  inBuild(v1010, () => {
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week03.eventName, urgentMission3);
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week04.eventName, urgentMission4);
    assert.deepEqual(athenaChallengeBundles().questbundle_br_s10_daily_week04.quests.map(({ unlockValue }) => unlockValue ?? 0), [0, 1, 2, 3, 4, 5, 6]);
  });
  assert.equal(inBuild(v1000, athenaChallengeSchedules).schedule_br_s10_daily_week03, undefined);
  withConfig(seasonX, () => {
    const types = (iso, build = v1010) => typesOf(inBuild(build, () => urgentMissionsStates(at(iso))));
    assert.deepEqual(types("2019-08-02T12:00:00Z"), [urgentMission1, urgentMission1CalendarEvent]);
    assert.deepEqual(types("2019-08-17T12:00:00Z"), [urgentMission3, urgentMission3CalendarEvent]);
    assert.deepEqual(types("2019-08-25T12:00:00Z"), [urgentMission4, urgentMission4CalendarEvent]);
    assert.deepEqual(types("2019-08-31T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-17T12:00:00Z", v1000), [], "10.00 has two");
    assert.equal(inBuild(v1010, () => eventDaysOf(urgentMission3, at("2019-08-18T12:00:00Z"))), 3);
    assert.equal(inBuild(v1010, () => eventDaysOf(urgentMission4, at("2019-08-22T12:00:00Z"))), 0);
    assert.equal(inBuild(v1010, () => eventDaysOf(urgentMission2, at("2019-08-10T12:00:00Z"))), 2);
  });
  withConfig({ ...seasonX, season4Flags: { overrides: { [urgentMission4]: "off" } } }, () => {
    assert.deepEqual(inBuild(v1010, () => urgentMissionsFlagsNow(at("2019-08-25T12:00:00Z"))), [], "switched off, never");
  });
  assert.deepEqual(season4Flag(urgentMission1).builds, [7658179, 9380822]);
  assert.deepEqual(season4Flag(urgentMission3).builds, [7955722, 9380822]);
  assert.deepEqual(eventCard("urgentMissions1010").ranges, [[7955722, 7955722]]);
});

test("10.10's lobby is Season X's", () => {
  assert.ok(activeEventFlags(v1010).includes(lobbySeason10));
  assert.deepEqual(eventCard("seasonXLobby").ranges, [[7658179, 9380822]]);
});

test("10.10's map: the lab's fourth stage and Retail Row's Rift Zone from the lap's first day, no Tilted Town calendar name", () => {
  withConfig(seasonX, () => {
    const types = (iso, build = v1010) => typesOf(inBuild(build, () => riftZonesStates(at(iso)))).sort();
    assert.deepEqual(types("2019-08-01T00:00:00Z"), [dustyDepotLab(4), retailRow].sort(), "10.10 shipped with both");
    assert.deepEqual(types("2019-08-07T12:00:00Z"), [dustyDepotLab(4), retailRow].sort());
    assert.deepEqual(types("2019-08-07T12:00:00Z", v1000), [dustyDepotLab(2), tiltedTown].sort(), "10.00 as it was");
    assert.deepEqual(types("2019-08-20T12:00:00Z"), [dustyDepotLab(4), retailRow].sort());
    assert.deepEqual(types("2019-10-01T12:00:00Z"), [dustyDepotLab(4), retailRow].sort());
    assert.deepEqual(types("2019-08-20T12:00:00Z", v1000), [dustyDepotLab(4), tiltedTown].sort(), "10.00 as it was");
  });
});

test("10.10's Block: Rallred Valley, then Magmatic Metallurgy from 20 August", () => {
  assert.equal(blockEventOf(v1010)?.id, "block1010");
  assert.equal(blockEventOf(v1000)?.id, "block1000");
  withConfig(seasonX, () => {
    for (const [day, slab] of [["08-01", 1], ["08-19", 1], ["08-20", 2], ["10-10", 2]]) {
      assert.deepEqual(typesOf(inBuild(v1010, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
});

test("10.10's modes: 10.00's run on, Sword Fight Duos and Squads by Update v10.10's dates, World Run and Bounty not served", () => {
  for (const id of ["teamRumbleSeasonX", "creative", "playgroundV2", "arsenalSeasonX", "swordFightSeasonXSquads", "swordFightSeasonXDuos"]) {
    assert.equal(hasLtm(id, v1010), true, id);
  }
  assert.equal(hasLtm("swordFightSeasonXSquads", v1000), false);
  assert.equal(ltmOn("swordFightSeasonXSquads", v1010, {}, at("2019-08-16T12:00:00Z")), false, "off by default");
  const dated = { ltmOriginalDates: true };
  for (const id of ["swordFightSeasonXSquads", "swordFightSeasonXDuos"]) {
    assert.equal(ltmOn(id, v1010, dated, at("2019-08-16T12:00:00Z")), true, id);
    assert.equal(ltmOn(id, v1010, dated, at("2019-08-21T12:00:00Z")), false, id);
  }
  assert.equal(ltmOn("arsenalSeasonX", v1010, dated, at("2019-08-10T12:00:00Z")), true);
  assert.equal(isHeldLtm("fiftyFiftySeason9", v1010), true);
  assert.deepEqual(buildPlaylists[v1010], buildPlaylists[v1000]);
});

test("Season X's tiles on 10.10", () => {
  assert.ok(epicPlaylistImageOf("Playlist_DefaultSolo", v1010).includes("10BR_Launch_ModeTiles_Solo"));
});

test("the Season X shop gives 10.10 its later cosmetics, and 10.00 only its own", () => {
  const config = { mode: "fnbr", seasonStarts: { 10: "2019-08-01" } };
  const ids = (build) => {
    const offers = inBuild(build, () => itemShopOffers(at("2019-08-16T10:00:00Z"), config));
    return [...offers.BRWeeklyStorefront, ...offers.BRDailyStorefront].map(({ templateId }) => templateId);
  };
  // 16 August 2019's shop (the wiki's) sold Gutbomb, which only 10.10's data has.
  const gutbomb = "AthenaCharacter:cid_505_athena_commando_m_militiamascotburger";
  assert.ok(ids(v1010).includes(gutbomb), JSON.stringify(ids(v1010)));
  assert.equal(ids(v1000).includes(gutbomb), false);
  assert.ok(ids(v1000).length > 0);
});

test("10.10 answers a timeline with Season X's lobby", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonX1010");
    const headers = { "User-Agent": userAgent1010, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason10), JSON.stringify(names));
  } finally {
    backend.close();
  }
});

test("10.10's DSS checkout names no pid: the server's token holds the island", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Islands1010");
    const headers = { "User-Agent": userAgent1010, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const queried = await send({ host: "127.0.0.1", port: backend.port, method: "POST", headers,
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=creative&rvn=-1` }, "{}");
    const [plotItemId] = Object.entries(queried.body.profileChanges[0].profile.items)
      .find(([, item]) => item.templateId === "CreativePlot:temperate_medium");
    const server = await dedicatedServerToken(backend.port);
    const file = `/api/dss/v1/creative/islands/personal/${player.accountId}/${plotItemId}.island`;
    const raw = (method, url, body) => send({ host: "127.0.0.1", port: backend.port, method, path: url,
      headers: { "User-Agent": userAgent1010, Authorization: `bearer ${server}`, "Content-Type": "application/octet-stream" } }, body);
    // 10.10's DssCheckoutUrl: /api/dss/v1/`app_name/`file_path/checkout?dl=`dl.
    assert.equal((await raw("POST", `${file}/checkout?dl=true`)).status, 204);
    assert.equal((await raw("PUT", `${file}?autolock=false`, "island record")).status, 204, "checked out: the upload is taken");
    assert.equal((await raw("POST", `${file}/checkin`)).status, 204);
  } finally {
    backend.close();
  }
});
