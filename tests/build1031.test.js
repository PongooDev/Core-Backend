import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { blackMondayCalendarEvent, gothamCity, mysteryCalendarEvent, urgentMission7CalendarEvent, urgentMission8CalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockSlab, configureEvents, lobbySeason10, lteBlackMonday, s10Mystery, s10Oak, season10Phase2, urgentMission1,
  urgentMission7, urgentMission8 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hitTheRoadEventQuests } from "../src/events/hittheroad.js";
import { hasLtm, isHeldLtm } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { blackMonday1031States, blackMondayLootWeights, mystery1030States, pandora1020States, riftZonesStates, urgentMissionsStates } from "../src/events/seasonx.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { contentPage, dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { hasArena } from "../src/tournaments/arena.js";
import { findRealMoneyOffer, isOffered } from "../src/store/currency.js";
import { storefronts } from "../src/store/catalog.js";
import { weeklyStorefront } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 10.31 (CL-8723043, Update v10.31, 18 September 2019) on its own data (gamedata/8723043): Fortnite X Batman's
// Welcome to Gotham City Challenges with the lobby's and shop's "blackmonday" backgrounds, the Gothic Urgent Missions, the
// Batman cosmetics in the Season X shop, the Deciblaster week, and 10.30's Season X features carried on.
const v1031 = "8723043";
const v1030 = "8569414";
const userAgent1031 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.31-CL-8723043";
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
const entries = (now, name) => storefronts(null, now).find((storefront) => storefront.name === name).catalogEntries
  .map((entry) => [entry.itemGrants[0].templateId, entry.prices[0].finalPrice]);
const catwoman = "AthenaCharacter:cid_530_athena_commando_f_blackmonday_1bv6j";
const deciblaster = "Schematic:sid_explosive_boombox_sr_ore_t01";

test("10.31 is CL-8723043 on its own data, Season X's Battle Pass as 10.30's", () => {
  assert.equal(versionOf(v1031), "10.31");
  assert.deepEqual(allowedBuildList(["10.31"]), [v1031]);
  assert.equal(dataBuild(v1031), v1031);
  assert.equal(dataBuild(v1030), v1030, "10.30 keeps its own data");
  assert.equal(releasedOn(v1031), Date.UTC(2019, 8, 18));
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1031, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [10, "BRSeason10", 100]);
  assert.deepEqual(season.bookPaidRewards, inBuild(v1030, athenaSeason).bookPaidRewards, "AthenaSeason10's tiers are 10.30's");
});

test("10.31's cosmetics: Fortnite X Batman's, which 10.30 hasn't", () => {
  for (const id of [catwoman, "AthenaCharacter:cid_528_athena_commando_m_blackmondayhouston_7dgbt",
    "AthenaGlider:glider_id_177_blackmondayfemale_ho3a9", "AthenaMusicPack:musicpack_030_blackmonday_x91zh"]) {
    assert.ok(inBuild(v1031, athenaCosmetics)[id], id);
    assert.equal(inBuild(v1030, athenaCosmetics)[id], undefined, id);
  }
});

test("10.31's Urgent Missions: 10.30's seven and Gothic from 19 to 25 September", () => {
  inBuild(v1031, () => {
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week08.eventName, urgentMission8);
    assert.deepEqual(athenaChallengeBundles().questbundle_br_s10_daily_week08.quests.map(({ unlockValue }) => unlockValue ?? 0), [0, 1, 2, 3, 4, 5, 6]);
  });
  assert.equal(inBuild(v1030, athenaChallengeSchedules).schedule_br_s10_daily_week08, undefined);
  withConfig(seasonX, () => {
    const types = (iso, build = v1031) => typesOf(inBuild(build, () => urgentMissionsStates(at(iso))));
    assert.deepEqual(types("2019-08-02T12:00:00Z"), [urgentMission1, "CalendarEvent_Season10_UrgentMission_1"]);
    assert.deepEqual(types("2019-09-15T12:00:00Z"), [urgentMission7, urgentMission7CalendarEvent]);
    assert.deepEqual(types("2019-09-19T12:00:00Z"), [urgentMission8, urgentMission8CalendarEvent], "Summer Slurp ends as Gothic starts");
    assert.deepEqual(types("2019-09-25T23:00:00Z"), [urgentMission8, urgentMission8CalendarEvent]);
    assert.deepEqual(types("2019-09-26T12:00:00Z"), []);
    assert.deepEqual(types("2019-09-19T12:00:00Z", v1030), [], "10.30 as it was");
    assert.equal(inBuild(v1031, () => eventDaysOf(urgentMission8, at("2019-09-22T12:00:00Z"))), 3);
  });
  assert.deepEqual(season4Flag(urgentMission8).builds, [8723043, 9380822]);
  assert.deepEqual(season4Flag(urgentMission7).builds, [8569414, 9380822]);
  assert.deepEqual(season4Flag(urgentMission1).builds, [7658179, 9380822]);
  assert.deepEqual(eventCard("urgentMissions1031").ranges, [[8723043, 8723043]]);
  assert.deepEqual(eventCard("urgentMissions1030").ranges, [[8569414, 8569414]]);
});

test("10.31's Welcome to Gotham City Challenges: from 21 to 30 September, given at the quest login", () => {
  inBuild(v1031, () => {
    assert.equal(athenaChallengeSchedules().season10_schedule_event_blackmonday.eventName, lteBlackMonday);
    assert.equal(athenaChallengeBundles().questbundle_event_blackmonday.quests.length, 6);
  });
  withConfig(seasonX, () => {
    const types = (iso, build = v1031) => typesOf(inBuild(build, () => blackMonday1031States(at(iso))));
    assert.deepEqual(types("2019-09-20T12:00:00Z"), []);
    assert.deepEqual(types("2019-09-21T12:00:00Z"), [lteBlackMonday, blackMondayCalendarEvent]);
    assert.deepEqual(types("2019-09-30T23:00:00Z"), [lteBlackMonday, blackMondayCalendarEvent]);
    assert.deepEqual(types("2019-10-01T12:00:00Z"), []);
    assert.deepEqual(types("2019-09-21T12:00:00Z", v1030), [], "10.30 hasn't it");
  });
  // The Batman Grapnel Gun and the Explosive Batarang are in the loot on the same days (CoreV2 #1209).
  withConfig(seasonX, () => {
    const rows = (iso, build = v1031) => blackMondayLootWeights(build, at(iso)).map(({ list, item, weight }) => [list, item, weight]);
    assert.deepEqual(rows("2019-09-20T12:00:00Z"), []);
    for (const build of [v1031, "9380822"]) {
      assert.deepEqual(rows("2019-09-21T12:00:00Z", build), ["AthenaConsumables", "AthenaHighConsumables", "AthenaSupplyDropConsumables"]
        .flatMap((list) => ["BadgerBangs", "BadgerGrape"].map((item) => [`WorldList.${list}`, item, 0.3])));
    }
    assert.deepEqual(rows("2019-10-01T12:00:00Z"), []);
    for (const build of [v1030, "9603448"]) assert.deepEqual(rows("2019-09-21T12:00:00Z", build), []);
  });
  assert.deepEqual(season4Flag(lteBlackMonday).builds, [8723043, 9380822]);
  assert.deepEqual(eventCard("blackMonday1031").ranges, [[8723043, 9380822]]);

  // The replay's lap stands at 22 September today.
  const start = new Date(Date.now() - 52 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-gotham1031-"));
  try {
    const items = withConfig({ mode: "auto", seasonStarts: { 10: start } }, () => inBuild(v1031, () => {
      const session = openSession(createProfileStore(dir), "a0310000000000000000000000000001");
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
    }));
    assert.ok(items.includes("challengebundleschedule:season10_schedule_event_blackmonday"),
      JSON.stringify(items.filter((id) => id.startsWith("challengebundleschedule"))));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("10.31 keeps A Meteoric Rise and the Welcome to Pandora Challenges on their dates", () => {
  withConfig(seasonX, () => {
    assert.deepEqual(typesOf(inBuild(v1031, () => mystery1030States(at("2019-09-20T12:00:00Z")))), [s10Mystery, mysteryCalendarEvent]);
    assert.deepEqual(typesOf(inBuild(v1031, () => pandora1020States(at("2019-08-28T12:00:00Z")))), [s10Oak, "CalendarEvent_Season10_Oak"]);
  });
  assert.deepEqual(season4Flag(s10Mystery).builds, [8569414, 9380822]);
  assert.deepEqual(season4Flag(s10Oak).builds, [8456527, 9380822]);
  assert.deepEqual(eventCard("mystery1030").ranges, [[8569414, 9380822]]);
});

test("10.31's lobby and shop backgrounds: Season X's, and blackmonday while the Gotham City challenges run", () => {
  assert.ok(activeEventFlags(v1031).includes(lobbySeason10));
  withConfig(seasonX, () => {
    const stages = (iso, build = v1031) => dynamicBackgroundsFor(build, at(iso)).backgrounds.backgrounds.map(({ key, stage }) => [key, stage]);
    assert.deepEqual(stages("2019-09-20T12:00:00Z"), [["lobby", "seasonx"], ["vault", "seasonx"]]);
    assert.deepEqual(stages("2019-09-22T12:00:00Z"), [["lobby", "blackmonday"], ["vault", "blackmonday"]]);
    assert.deepEqual(stages("2019-10-02T12:00:00Z"), [["lobby", "seasonx"], ["vault", "seasonx"]]);
    assert.deepEqual(stages("2019-09-22T12:00:00Z", v1030), [["lobby", "seasonx"], ["vault", "seasonx"]], "10.30 as it was");
    assert.notEqual(dynamicBackgroundsFor(v1031, at("2019-09-22T12:00:00Z")).lastModified,
      dynamicBackgroundsFor(v1031, at("2019-09-20T12:00:00Z")).lastModified, "the director re-reads the section when the stage changes");
  });
});

test("10.31's Gotham City by its flag's switch: the lobby, the shop, the challenges and the admin card agree (CoreV2 #1197)", async () => {
  const backend = await startBackend();
  try {
    const admin = (urlPath, body) => (body ? post(backend.port, `/admin/api${urlPath}`, undefined, body) : get(backend.port, `/admin/api${urlPath}`));
    const player = await userLogin(backend.port, "Gotham1031");
    const ask = async (path, build = "10.31-CL-8723043", token = player.token) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path,
      headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${build}`, Authorization: `bearer ${token}` } })).body;
    const stages = async (build) => (await ask("/content/api/pages/fortnite-game", build)).dynamicbackgrounds.backgrounds.backgrounds.map(({ stage }) => stage);
    const served = async () => (await ask("/fortnite/api/calendar/v1/timeline")).channels["client-events"].states[0].activeEvents
      .some(({ eventType }) => eventType === lteBlackMonday);
    // The gameserver's DefaultGame.ini; a player's never has the section.
    const server = await userLogin(backend.port, "CoreServer1031");
    const gameIni = async (token) => String(await ask("/fortnite/api/cloudstorage/system/DefaultGame.ini", undefined, token));
    const loot = async () => {
      assert.ok(!(await gameIni()).includes("HotfixedLootWeights"));
      return (await gameIni(server.token)).includes("[HotfixedLootWeights]\r\n"
        + "+Weights=\"/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client;WorldList.AthenaConsumables;BadgerBangs;0.3\"\r\n");
    };
    const tone = async () => (await admin("/events/overview")).body.schedules.find(({ id }) => id === "blackMonday1031").state.tone;
    const flag = (state) => admin("/events/flags", { flag: lteBlackMonday, state });
    const day = 24 * 60 * 60 * 1000;
    const iso = (days) => new Date(Date.now() + days * day).toISOString();
    const expectOn = async (on, message) => {
      assert.deepEqual(await stages(), on ? ["blackmonday", "blackmonday"] : ["seasonx", "seasonx"], `${message}: the backgrounds`);
      assert.equal(await served(), on, `${message}: the calendar`);
      assert.equal(await tone() === "on", on, `${message}: the card`);
      assert.equal(await loot(), on, `${message}: the Batman items in the loot`);
    };
    // The reporter's card: Custom, begun yesterday, ending in nine days.
    await admin("/events/schedule", { event: "blackMonday1031", mode: "custom", startAt: iso(-1), endAt: iso(9) });
    await expectOn(true, "custom times");
    await flag("on");
    await expectOn(true, "custom times, switched On");
    assert.deepEqual(await stages("10.30-CL-8569414"), ["seasonx", "seasonx"], "10.30 as it was");
    assert.deepEqual(await stages("10.40-CL-9380822"), ["seasonx", "default"], "10.40 keeps Epic's section");
    await admin("/events/schedule", { event: "blackMonday1031", mode: "off" });
    await expectOn(true, "the card off, switched On");
    await admin("/events/schedule", { event: "blackMonday1031", mode: "custom", startAt: iso(-1), endAt: iso(9) });
    await flag("off");
    await expectOn(false, "custom times, switched Off");
    await flag("auto");
    await expectOn(true, "custom times, the switch Automatic again");
    await admin("/events/config", { mode: "custom", customFlags: [lteBlackMonday] });
    assert.deepEqual(await stages(), ["blackmonday", "blackmonday"], "the Custom event mode's list");
    assert.deepEqual(await stages("10.30-CL-8569414"), ["seasonx", "seasonx"], "10.30 hasn't the flag");
  } finally {
    await backend.close();
  }
});

test("10.31's map: Gotham City over Tilted Town from 21 September to the season's end", () => {
  withConfig(seasonX, () => {
    const types = (iso, build = v1031) => typesOf(inBuild(build, () => riftZonesStates(at(iso))));
    // Season 6's floating island on its loop from 3 September (RBFI, 10.40's work), beside it.
    assert.deepEqual(types("2019-09-20T12:00:00Z"), ["RBFI"]);
    assert.deepEqual(types("2019-09-21T12:00:00Z").sort(), [gothamCity, "RBFI"].sort());
    assert.deepEqual(types("2019-10-12T12:00:00Z").sort(), [gothamCity, "RBFI"].sort());
    assert.deepEqual(types("2019-09-21T12:00:00Z", v1030), ["RBFI"], "10.30 has the island, not Gotham City");
  });
  assert.deepEqual(eventCard("riftZones1031").ranges, [[8723043, 8723043]]);
});

test("10.31's Block is 10.30's: Seventeen Hundred, then Athena Temple from 18 September", () => {
  assert.equal(blockEventOf(v1031)?.id, "block1030");
  withConfig(seasonX, () => {
    for (const [day, slab] of [["09-17", 1], ["09-18", 2]]) {
      assert.deepEqual(typesOf(inBuild(v1031, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
  assert.deepEqual(eventCard("block1030").ranges, [[8569414, 8723043]]);
});

test("10.31's modes: Season X's run on, the Arena too, and its held playlists are 10.30's", () => {
  for (const id of ["teamRumbleSeasonX", "creative", "playgroundV2", "arsenalSeasonX", "swordFightSeasonXSquads", "swordFightSeasonXDuos",
    "arenaSolo", "arenaTrios"]) {
    assert.equal(hasLtm(id, v1031), true, id);
  }
  assert.equal(hasArena(v1031), true);
  assert.equal(isHeldLtm("fiftyFiftySeason9", v1031), true);
  assert.deepEqual(buildPlaylists[v1031], buildPlaylists[v1030]);
});

test("the Season X shop gives 10.31 Fortnite X Batman's cosmetics, and 10.30 none of them", () => {
  const config = { mode: "fnbr", seasonStarts: { 10: "2019-08-01" } };
  const ids = (build, iso) => {
    const offers = inBuild(build, () => itemShopOffers(at(iso), config));
    return [...offers.BRWeeklyStorefront, ...offers.BRDailyStorefront].map(({ templateId }) => templateId);
  };
  assert.ok(ids(v1031, "2019-09-22T10:00:00Z").includes(catwoman), JSON.stringify(ids(v1031, "2019-09-22T10:00:00Z")));
  assert.equal(ids(v1030, "2019-09-22T10:00:00Z").includes(catwoman), false);
});

test("10.31 offers The Red Strike Pack, both of its cosmetics in its data", () => {
  assert.equal(inBuild(v1031, () => isOffered(findRealMoneyOffer("core_starter_br_s10"))), true);
});

test("Save the World on 10.31: Hit the Road and The Long Road Home run on, the Deciblaster in the Weekly Store", () => {
  const sold = (iso) => entries(at(iso), weeklyStorefront).filter(([templateId]) => templateId === deciblaster);
  withConfig(seasonX, () => {
    inBuild(v1031, () => {
      assert.ok(hitTheRoadEventQuests(at("2019-09-20T12:00:00Z")).includes("maydayquest_2019_complete_cloakedstar2"));
      assert.deepEqual(sold("2019-09-20T12:00:00Z"), [[deciblaster, 2800]]);
      assert.deepEqual(sold("2019-09-27T12:00:00Z"), []);
    });
    assert.deepEqual(inBuild(v1030, () => sold("2019-09-20T12:00:00Z")), [], "10.30 as it was");
  });
  assert.ok(activeEventFlags(v1031).includes(season10Phase2));
  assert.deepEqual(eventCard("hitTheRoad").ranges, [[7658179, 9380822]]);
  assert.deepEqual(eventCard("longRoadHome").ranges, [[8456527, 9380822]]);
});

test("10.31 answers the social ban service, a timeline and a content page", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonX1031");
    const headers = { "User-Agent": userAgent1031, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const ban = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers, path: `/socialban/api/public/v1/${player.accountId}/ban` });
    assert.equal(ban.status, 204);
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason10), JSON.stringify(names));
    const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game", headers });
    assert.equal(page.status, 200);
    assert.ok(page.body.dynamicbackgrounds?.backgrounds.backgrounds[0].stage);
    assert.equal(contentPage(undefined, undefined, v1031).lobby, undefined);
  } finally {
    await backend.close();
  }
});
