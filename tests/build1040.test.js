import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard, eventSchedules, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, floatingIsland, overtime1040CalendarEvent, shiftedDatedSchedule, urgentMission10CalendarEvent, urgentMission9CalendarEvent,
  zoneWarsCalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockSlab, configureEvents, lobbySeason10, lteBlackMonday, lteS10Overtime, ltmZebraWallet, s10Mystery, s10Oak,
  season10Phase2, season10Phase3, theEndEvent, theEndKlaxons, theEndLeadUp, theEndLevel, theEndRocket, urgentMission1, urgentMission8,
  urgentMission9, urgentMission10 } from "../src/events/events.js";
import { eventPlaylistLock } from "../src/events/eventplaylists.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hitTheRoadEventQuests } from "../src/events/hittheroad.js";
import { timelessEventQuests } from "../src/events/longroadhome.js";
import { hasLtm, isHeldLtm, ltmEventLock, ltmModes, ltmOn } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { blackMonday1031States, mystery1030States, overtime1040States, pandora1020States, riftZonesStates, urgentMissionsStates,
  zoneWars1040States } from "../src/events/seasonx.js";
import { bigBenNever, lobbySeason10Night, theEndBlackHoleWindow, theEndFlagsNow, theEndPvESection, theEndRuntimeOptions, theEndStates } from "../src/events/theend.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { styleSchedules } from "../src/profiles/challenges.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { createSettingsStore } from "../src/settings/store.js";
import { contentPage, dynamicBackgroundsFor, theEndNewsFor } from "../src/services/content/pages.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { hasArena } from "../src/tournaments/arena.js";
import { findRealMoneyOffer, isOffered } from "../src/store/currency.js";
import { storefronts } from "../src/store/catalog.js";
import { weeklyStorefront } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 10.40 (CL-9380822, Update v10.40, 25 September 2019) on its own data (gamedata/9380822): The End (the countdown,
// the rocket, the klaxons, the event and its playlist), the Ready or not... and Last Stop Urgent Missions, Out of Time, the
// Zone Wars Challenges, the floating island, The Combine, the Staccato Shotto week, Timeless, and Season X's features
// carried on.
const v1040 = "9380822";
const v1031 = "8723043";
const userAgent1040 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.40-CL-9380822";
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
// Season X's replay is 73 days: a real day 73 days on is the same day of the next lap.
const nextLap = (iso) => new Date(Date.parse(iso) + 73 * 24 * 60 * 60 * 1000);
const typesOf = (states) => (states[0]?.events.map(({ eventType }) => eventType) ?? []).sort();
const entries = (now, name) => storefronts(null, now).find((storefront) => storefront.name === name).catalogEntries
  .map((entry) => [entry.itemGrants[0].templateId, entry.prices[0].finalPrice]);
const paradigm = "AthenaCharacter:cid_547_athena_commando_f_meteorwoman";
const staccatoShotto = "Schematic:sid_shotgun_boombox_drum_sr_ore_t01";

test("10.40 is CL-9380822 on its own data, Season X's Battle Pass as 10.31's", () => {
  assert.equal(versionOf(v1040), "10.40");
  assert.deepEqual(allowedBuildList(["10.40"]), [v1040]);
  assert.equal(dataBuild(v1040), v1040);
  assert.equal(dataBuild(v1031), v1031, "10.31 keeps its own data");
  assert.equal(releasedOn(v1040), Date.UTC(2019, 8, 25));
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1040, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [10, "BRSeason10", 100]);
  assert.deepEqual(season.bookPaidRewards, inBuild(v1031, athenaSeason).bookPaidRewards, "AthenaSeason10's tiers are 10.31's");
  assert.ok(season.removedAtSeasonEnd.includes("Token:athena_s10overtime_challenge_token"));
});

test("10.40's cosmetics: The Paradigm, Stoneheart and the Zone Wars outfits, which 10.31 hasn't", () => {
  for (const id of [paradigm, "AthenaCharacter:cid_523_athena_commando_f_cupid", "AthenaCharacter:cid_501_athena_commando_m_frostmystery",
    "AthenaCharacter:cid_542_athena_commando_f_carbidefrostmystery", "AthenaDance:eid_antivisitorprotest"]) {
    assert.ok(inBuild(v1040, athenaCosmetics)[id], id);
    assert.equal(inBuild(v1031, athenaCosmetics)[id], undefined, id);
  }
  assert.equal(styleSchedules.bundleschedule_styles_frostmysterymale, "AthenaCharacter:cid_501_athena_commando_m_frostmystery");
  assert.equal(styleSchedules.bundleschedule_styles_frostmysteryfemale, "AthenaCharacter:cid_542_athena_commando_f_carbidefrostmystery");
});

test("10.40's Urgent Missions: 10.31's eight, Ready or not... and Last Stop", () => {
  inBuild(v1040, () => {
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week09.eventName, urgentMission9);
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week10.eventName, urgentMission10);
    assert.deepEqual(athenaChallengeBundles().questbundle_br_s10_daily_week10.quests.map(({ unlockValue }) => unlockValue ?? 0), [0, 1, 2, 3, 4, 5, 6]);
  });
  withConfig(seasonX, () => {
    const types = (iso, build = v1040) => typesOf(inBuild(build, () => urgentMissionsStates(at(iso))));
    assert.deepEqual(types("2019-08-02T12:00:00Z"), [urgentMission1, "CalendarEvent_Season10_UrgentMission_1"].sort());
    assert.deepEqual(types("2019-09-25T12:00:00Z"), [urgentMission8, "CalendarEvent_Season10_UrgentMission_8"].sort());
    assert.deepEqual(types("2019-09-26T12:00:00Z"), [urgentMission9, urgentMission9CalendarEvent].sort(), "Gothic ends as Ready or not... starts");
    assert.deepEqual(types("2019-10-03T12:00:00Z"), [urgentMission10, urgentMission10CalendarEvent].sort());
    assert.deepEqual(types("2019-10-12T23:00:00Z"), [urgentMission10, urgentMission10CalendarEvent].sort());
    assert.deepEqual(types("2019-09-26T12:00:00Z", v1031), [], "10.31 as it was");
    assert.equal(inBuild(v1040, () => eventDaysOf(urgentMission10, at("2019-10-05T12:00:00Z"))), 2);
  });
  assert.deepEqual(season4Flag(urgentMission10).builds, [9380822, 9380822]);
  assert.deepEqual(season4Flag(urgentMission8).builds, [8723043, 9380822]);
  assert.deepEqual(season4Flag(urgentMission1).builds, [7658179, 9380822]);
  assert.deepEqual(eventCard("urgentMissions1040").ranges, [[9380822, 9380822]]);
  assert.deepEqual(eventCard("urgentMissions1031").ranges, [[8723043, 8723043]]);
});

test("10.40's Out of Time Challenges: from 8 October, a day count for their later quests, given at the quest login", () => {
  inBuild(v1040, () => {
    assert.equal(athenaChallengeSchedules().season10_ot_schedule.eventName, lteS10Overtime);
    const quests = athenaChallengeBundles().questbundle_s10_ot.quests;
    assert.equal(quests.length, 9);
    assert.deepEqual(quests.filter(({ requiresBattlePass }) => requiresBattlePass).map(({ quest }) => quest), ["quest_s10_ot_q01a", "quest_s10_ot_q02a", "quest_s10_ot_q03a"]);
  });
  withConfig(seasonX, () => {
    const types = (iso, build = v1040) => typesOf(inBuild(build, () => overtime1040States(at(iso))));
    assert.deepEqual(types("2019-10-07T12:00:00Z"), []);
    assert.deepEqual(types("2019-10-08T12:00:00Z"), [lteS10Overtime, overtime1040CalendarEvent].sort());
    assert.deepEqual(types("2019-10-12T23:00:00Z"), [lteS10Overtime, overtime1040CalendarEvent].sort());
    assert.deepEqual(types("2019-10-08T12:00:00Z", v1031), [], "10.31 hasn't it");
    assert.equal(inBuild(v1040, () => eventDaysOf(lteS10Overtime, at("2019-10-10T12:00:00Z"))), 2);
  });
  assert.deepEqual(season4Flag(lteS10Overtime).builds, [9380822, 9380822]);
  assert.deepEqual(eventCard("overtime1040").ranges, [[9380822, 9380822]]);

  // The replay's lap stands at 9 October today.
  const start = new Date(Date.now() - 69 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-overtime1040-"));
  try {
    const items = withConfig({ mode: "auto", seasonStarts: { 10: start } }, () => inBuild(v1040, () => {
      const session = openSession(createProfileStore(dir), "a0400000000000000000000000000001");
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
    }));
    assert.ok(items.includes("challengebundleschedule:season10_ot_schedule"), JSON.stringify(items.filter((id) => id.startsWith("challengebundleschedule"))));
    assert.ok(items.includes("quest:quest_br_s10_nightnight_interact"));
    assert.equal(items.includes("quest:quest_s10_ot_q01a"), false, "the Battle Pass's three wait for the pass");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("10.40's Zone Wars Challenges: from 27 September 8 AM ET to 6 October", () => {
  assert.equal(inBuild(v1040, athenaChallengeSchedules).bundleschedule_event_zebrawallet.eventName, ltmZebraWallet);
  withConfig(seasonX, () => {
    const types = (iso) => typesOf(inBuild(v1040, () => zoneWars1040States(at(iso))));
    assert.deepEqual(types("2019-09-27T11:00:00Z"), []);
    assert.deepEqual(types("2019-09-27T12:00:00Z"), [ltmZebraWallet, zoneWarsCalendarEvent].sort());
    assert.deepEqual(types("2019-10-06T23:00:00Z"), [ltmZebraWallet, zoneWarsCalendarEvent].sort());
    assert.deepEqual(types("2019-10-07T00:00:00Z"), []);
  });
  assert.deepEqual(eventCard("zoneWars1040").ranges, [[9380822, 9380822]]);
  // The Zone Wars LTMs are the creators' islands: not served.
  assert.equal(hasLtm("theCombine", v1040), true);
  assert.equal(hasLtm("theCombine", v1031), false);
});

test("10.40 keeps A Meteoric Rise, Welcome to Pandora and Welcome to Gotham City on their dates", () => {
  withConfig(seasonX, () => {
    assert.deepEqual(typesOf(inBuild(v1040, () => mystery1030States(at("2019-09-30T12:00:00Z")))), [s10Mystery, "CalendarEvent_Season10_Mystery"].sort());
    assert.deepEqual(typesOf(inBuild(v1040, () => pandora1020States(at("2019-08-28T12:00:00Z")))), [s10Oak, "CalendarEvent_Season10_Oak"].sort());
    assert.deepEqual(typesOf(inBuild(v1040, () => blackMonday1031States(at("2019-09-28T12:00:00Z")))), [lteBlackMonday, "CalendarEvent_Season10_BlackMonday"].sort());
  });
  assert.deepEqual(season4Flag(s10Mystery).builds, [8569414, 9380822]);
  assert.deepEqual(season4Flag(lteBlackMonday).builds, [8723043, 9380822]);
  assert.deepEqual(eventCard("mystery1030").ranges, [[8569414, 9380822]]);
});

test("10.40's backgrounds: Epic's own section of 25 September, seasonx and the summer vault, whatever the Gotham City challenges", () => {
  assert.ok(activeEventFlags(v1040).includes(lobbySeason10));
  withConfig(seasonX, () => {
    const section = dynamicBackgroundsFor(v1040, at("2019-09-28T12:00:00Z"));
    assert.deepEqual(section.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "seasonx"], ["vault", "default"]]);
    assert.match(section.backgrounds.backgrounds[1].backgroundimage, /T_Background_Summer-2048x1024-37957ac10d82d67eab41c7c87615102307fd9afa\.png$/);
    assert.equal(section.lastModified, "2019-09-25T20:03:58.956Z");
    assert.deepEqual(dynamicBackgroundsFor(v1031, at("2019-09-28T12:00:00Z")).backgrounds.backgrounds.map(({ stage }) => stage),
      ["blackmonday", "blackmonday"], "10.31 as it was");
  });
});

test("10.40's map: the finished rocket to The End's end, and the floating island from 3 September", () => {
  withConfig(seasonX, () => {
    const types = (iso, build = v1040) => typesOf(inBuild(build, () => riftZonesStates(at(iso))));
    assert.deepEqual(types("2019-08-10T12:00:00Z"), [theEndRocket]);
    assert.deepEqual(types("2019-09-03T12:00:00Z"), [floatingIsland, theEndRocket].sort());
    // On the next lap's first day, before The End: the last lap's rocket and island are still up.
    assert.deepEqual(types(nextLap("2019-10-13T17:00:00Z").toISOString()), [floatingIsland, theEndRocket].sort());
    const island = inBuild(v1040, () => riftZonesStates(at("2019-09-24T00:00:00Z")))[0].events.find(({ eventType }) => eventType === floatingIsland);
    assert.deepEqual([island.activeSince, island.activeUntil], ["2019-09-03T00:00:00.000Z", "2019-10-15T00:00:00.000Z"]);
    assert.deepEqual(types("2019-09-10T12:00:00Z", "8569414"), [floatingIsland], "10.30's island");
    assert.deepEqual(types("2019-09-22T12:00:00Z", v1031), ["RBBMS", floatingIsland].sort(), "10.31's Gotham City and island");
  });
  assert.deepEqual(eventCard("riftZones1040").ranges, [[9380822, 9380822]]);
});

test("The End on Epic's dates: the countdown from 5 October, the klaxons from 10 October, the event at 18:00 UTC on 13 October", () => {
  const event = datedEvent("theEnd");
  assert.deepEqual(event.steps.map(({ id }) => id), ["countdown", "klaxons", "level", "event"]);
  withConfig(seasonX, () => {
    const types = (date) => typesOf(inBuild(v1040, () => theEndStates(date)));
    assert.deepEqual(types(at("2019-10-04T12:00:00Z")), []);
    assert.deepEqual(types(at("2019-10-06T12:00:00Z")), [theEndLeadUp]);
    assert.deepEqual(types(at("2019-10-11T12:00:00Z")), [theEndKlaxons, theEndLeadUp].sort());
    // The lap ends at 13 October 00:00: the event is 18 hours into the next lap's first day.
    assert.deepEqual(types(nextLap("2019-10-13T17:45:00Z")), [theEndKlaxons, theEndLeadUp, theEndLevel, lobbySeason10Night].sort());
    assert.deepEqual(types(nextLap("2019-10-13T18:03:00Z")), [theEndEvent, theEndLevel, lobbySeason10Night].sort());
    // Over after its 315 s. Its lobby (LobbyBG_Season10_1, CoreV2 #820) from the level's start (#485) to Chapter 2's day.
    assert.deepEqual(types(nextLap("2019-10-13T18:06:00Z")), [lobbySeason10Night]);
    assert.deepEqual(types(nextLap("2019-10-14T23:59:00Z")), [lobbySeason10Night]);
    assert.deepEqual(types(nextLap("2019-10-15T00:00:01Z")), []);
    const nightAt = inBuild(v1040, () => theEndStates(nextLap("2019-10-13T17:00:00Z"))).find(({ events }) => events.some(({ eventType }) => eventType === lobbySeason10Night));
    assert.equal(nightAt?.validFrom, nextLap("2019-10-13T17:30:00Z").getTime(), "the lobby's level is there before the event");
    const leadUp = inBuild(v1040, () => theEndStates(at("2019-10-06T12:00:00Z")))[0].events.find(({ eventType }) => eventType === theEndLeadUp);
    assert.equal(Date.parse(leadUp.activeUntil) - Date.parse(leadUp.activeSince), (8 * 24) * 3600000, "the eight-day countdown");
    const fight = inBuild(v1040, () => theEndStates(nextLap("2019-10-13T18:01:00Z")))[0].events.find(({ eventType }) => eventType === theEndEvent);
    assert.equal(Date.parse(fight.activeUntil) - Date.parse(fight.activeSince), 315000);
    assert.deepEqual(typesOf(inBuild(v1031, () => theEndStates(at("2019-10-06T12:00:00Z")))), [], "10.31 hasn't it");
  });
  withConfig({ ...seasonX, datedFlags: { theEnd: { mode: "off" } } }, () => {
    assert.deepEqual(inBuild(v1040, () => theEndFlagsNow(at("2019-10-06T12:00:00Z"))), []);
    assert.deepEqual(inBuild(v1040, () => theEndFlagsNow(nextLap("2019-10-14T12:00:00Z"))), []);
  });
  withConfig({ ...seasonX, theEndBlackHole: "off" }, () => {
    assert.deepEqual(typesOf(inBuild(v1040, () => theEndStates(nextLap("2019-10-13T18:03:00Z")))), [theEndEvent, theEndLevel, lobbySeason10Night].sort(),
      "the black hole off: the lobby still plays its part");
  });
  const card = eventCard("theEnd");
  assert.deepEqual(card.ranges, [[9380822, 9380822]]);
  assert.deepEqual(card.flags, ["NN1", "RKT_WRHS_Final", "NNL", "NN0"]);
});

test("The End on the admin's times: Start now plays it then, the steps before it at Epic's spacing", () => {
  const event = datedEvent("theEnd");
  const schedule = shiftedDatedSchedule(event, { startAt: "2026-11-29T23:00:00.000Z" });
  withConfig({ ...seasonX, datedFlags: { theEnd: { mode: "custom", schedule } } }, () => {
    const types = (iso) => typesOf(inBuild(v1040, () => theEndStates(at(iso))));
    assert.deepEqual(types("2026-11-29T22:55:00Z"), [theEndKlaxons, theEndLeadUp, theEndLevel, lobbySeason10Night].sort());
    assert.deepEqual(types("2026-11-29T23:01:00Z"), [theEndEvent, theEndLevel, lobbySeason10Night].sort());
    assert.deepEqual(types("2026-11-30T00:00:00Z"), [lobbySeason10Night], "the black hole's lobby, on the admin's times until turned off");
    // Its playlist alone in the lobby from the level's start to the event's end, and the news leads with it.
    assert.deepEqual(inBuild(v1040, () => eventPlaylistLock(v1040, {}, at("2026-11-29T22:40:00Z")))?.ltm, "theEnd");
    assert.equal(eventPlaylistLock(v1040, {}, at("2026-11-29T22:20:00Z")), null);
    const modes = ltmModes(v1040, { matchmakingModes: { solo: true } }, at("2026-11-29T23:02:00Z"));
    assert.equal(modes.theEnd, true);
    assert.equal(modes.solo, false);
    assert.equal(theEndNewsFor(v1040, at("2026-11-29T12:00:00Z"))?.title, "The End Is Near");
    assert.equal(theEndNewsFor(v1040, at("2026-11-27T12:00:00Z")), null, "not before its last day");
    assert.equal(theEndNewsFor(v1031, at("2026-11-29T12:00:00Z")), null);
    const page = inBuild(v1040, () => contentPage(undefined, undefined, v1040));
    assert.ok(page.battleRoyaleNews.news.messages !== undefined);
  });
});

test("The End's black hole (CoreV2 #810): RockyRidgeMode from the event's end, no mode to play, until the admin turns it off", () => {
  const event = datedEvent("theEnd");
  const schedule = shiftedDatedSchedule(event, { startAt: "2026-11-29T23:00:00.000Z" });
  // On, as the admin turns it on (off by default, Core-Backend #568).
  const custom = { ...seasonX, theEndBlackHole: "on", datedFlags: { theEnd: { mode: "custom", schedule } } };
  withConfig(custom, () => {
    // The defaults before the event's end (315 s after the launch), spelled out so an earlier file's values don't stay
    // (#820); RockyRidgeFlags is what ClientReportPhaseFound saves.
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2026-11-29T22:00:00Z")), ["RockyRidgeMode=", "RockyRidgeFlags=NoBernieNo"]);
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2026-11-29T23:05:00Z")), ["RockyRidgeMode=", "RockyRidgeFlags=NoBernieNo"]);
    assert.equal(theEndBlackHoleWindow(at("2026-11-29T23:05:00Z"), v1040), null);
    // From its end, on the admin's times for good.
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2026-11-29T23:05:30Z")), ["RockyRidgeMode=NoBernieNo", "RockyRidgeFlags=NoBernieNo"]);
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2027-02-01T00:00:00Z")), ["RockyRidgeMode=NoBernieNo", "RockyRidgeFlags=NoBernieNo"]);
    assert.equal(theEndBlackHoleWindow(at("2026-12-10T00:00:00Z"), v1040).until, Infinity);
    assert.deepEqual(theEndRuntimeOptions(v1031, at("2026-11-29T23:30:00Z")), [], "10.31 hasn't it");
    // The lobby offers nothing and matchmaking takes nothing, the event's playlist included.
    const lock = ltmEventLock(v1040, { lockEventPlaylists: false }, at("2026-11-29T23:30:00Z"));
    assert.equal(lock?.blackHole, true);
    assert.equal(lock.ltm, null);
    const modes = ltmModes(v1040, { matchmakingModes: { solo: true, duo: true } }, at("2026-11-29T23:30:00Z"));
    assert.equal(Object.values(modes).some(Boolean), false);
    assert.equal(ltmOn("theEnd", v1040, {}, at("2026-11-29T23:30:00Z")), false);
    const card = eventSchedules({ now: at("2026-11-29T23:30:00Z"), config: custom, dated: { events: [{ id: "theEnd", mode: "custom", steps: [] }] } }).find(({ id }) => id === "theEnd");
    assert.equal(card.blackHole, "on");
    assert.equal(card.state.nowLabel, "the black hole");
  });
  // Off: the frontend's saved preference no longer matches, and the gameserver sends its players to the lobby.
  withConfig({ ...custom, theEndBlackHole: "off" }, () => {
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2026-11-29T23:02:00Z")), ["RockyRidgeMode=", "RockyRidgeFlags=NoBernieNoOff"]);
    // A lobby swallowed in the run saved the value above: another one from the run's end (#485).
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2026-11-29T23:30:00Z")), ["RockyRidgeMode=", `RockyRidgeFlags=NoBernieNoOff${Date.parse("2026-11-29T23:00:00Z") / 1000}`]);
    assert.equal(ltmEventLock(v1040, {}, at("2026-11-29T23:30:00Z")), null);
  });
  // On Epic's dates: to Chapter 2's day (15 October 2019) on the replay, then the season goes on.
  withConfig({ ...seasonX, theEndBlackHole: "on" }, () => {
    assert.deepEqual(theEndRuntimeOptions(v1040, nextLap("2019-10-13T18:04:00Z")), ["RockyRidgeMode=", "RockyRidgeFlags=NoBernieNo"]);
    assert.deepEqual(theEndRuntimeOptions(v1040, nextLap("2019-10-14T12:00:00Z")), ["RockyRidgeMode=NoBernieNo", "RockyRidgeFlags=NoBernieNo"]);
    assert.equal(theEndBlackHoleWindow(nextLap("2019-10-14T12:00:00Z"), v1040).until, nextLap("2019-10-15T00:00:00Z").getTime());
    assert.deepEqual(theEndRuntimeOptions(v1040, nextLap("2019-10-15T00:00:01Z")), ["RockyRidgeMode=", "RockyRidgeFlags=NoBernieNo"]);
  });
  // The admin's switch on the card.
  assert.deepEqual(scheduleEventPatch({ event: "theEnd", blackHole: "off" }), { patch: { theEndBlackHole: "off" } });
  assert.ok(scheduleEventPatch({ event: "theEnd", blackHole: "maybe" }).error);
  assert.ok(scheduleEventPatch({ event: "riftZones1040", blackHole: "off" }).error, "only The End's card has it");
});

test("Save the World's missions end at The End (CoreV2 #985): BigBenPvE is the backend's next event start, not 2019's", async () => {
  const bigBen = (section) => section.split("\r\n").find((line) => line.startsWith("BigBenPvE="));
  const iniDate = (date) => date.toISOString().slice(0, 19).replace(/-/g, ".").replace("T", "-").replace(/:/g, ".");
  const event = datedEvent("theEnd");
  const schedule = shiftedDatedSchedule(event, { startAt: "2026-11-29T23:00:00.000Z" });
  withConfig({ ...seasonX, datedFlags: { theEnd: { mode: "custom", schedule } } }, () => {
    const section = theEndPvESection(v1040, at("2026-11-29T12:00:00Z"));
    assert.ok(section.startsWith("[/Script/FortniteGame.FortGameModePvE]\r\n"));
    // Before and during the event: its start; after it, nothing more to end at.
    assert.equal(bigBen(section), "BigBenPvE=2026.11.29-23.00.00");
    assert.equal(bigBen(theEndPvESection(v1040, at("2026-11-29T23:02:00Z"))), "BigBenPvE=2026.11.29-23.00.00");
    assert.equal(bigBen(theEndPvESection(v1040, at("2026-11-29T23:06:00Z"))), `BigBenPvE=${bigBenNever}`);
  });
  // On Epic's dates: the replay lap's 13 October, 18:00 UTC, then the next lap's once it has passed.
  withConfig(seasonX, () => {
    const lap = iniDate(nextLap("2019-10-13T18:00:00Z"));
    assert.equal(bigBen(theEndPvESection(v1040, nextLap("2019-10-01T00:00:00Z"))), `BigBenPvE=${lap}`);
    const after = bigBen(theEndPvESection(v1040, nextLap("2019-10-14T00:00:00Z")));
    assert.ok(after > `BigBenPvE=${lap}` && after !== `BigBenPvE=${bigBenNever}`, after);
  });
  // The seasonal events off: never.
  withConfig({ mode: "off" }, () => assert.equal(bigBen(theEndPvESection(v1040, at("2026-11-29T12:00:00Z"))), `BigBenPvE=${bigBenNever}`));
  assert.equal(theEndPvESection(v1031, at("2026-11-29T12:00:00Z")), "", "only 10.40 has BigBenPvE");
  // Served in 10.40's DefaultGame.ini hotfix, which the gameserver reads too.
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "BigBen1040");
    const game = async (build, version) => String((await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10`, Authorization: `bearer ${token}` } })).body).split("\r\n");
    const lines = await game(v1040, "10.40");
    const section = lines.indexOf("[/Script/FortniteGame.FortGameModePvE]");
    assert.ok(section >= 0);
    assert.match(lines[section + 1], /^BigBenPvE=\d{4}\.\d{2}\.\d{2}-\d{2}\.\d{2}\.\d{2}$/);
    assert.equal((await game(v1031, "10.31")).includes("[/Script/FortniteGame.FortGameModePvE]"), false);
  } finally {
    await backend.close();
  }
});

test("The End in the lobby (#485): a running lobby hears of a Start now within a minute, its level with it, and keeps it after the event", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "TheEndLobby");
    const timeline = async (build, version) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10`, Authorization: `bearer ${token}` } })).body;
    const minutesGood = ({ channels, currentTime }) => (Date.parse(channels["client-events"].cacheExpire) - Date.parse(currentTime)) / 60000;
    const own = await timeline(v1040, "10.40");
    assert.ok(minutesGood(own) <= 1);
    assert.equal(own.cacheIntervalMins, 5, "the client adds a random part of what is over 5 minutes");
    assert.equal((await timeline(v1031, "10.31")).cacheIntervalMins, 60, "10.31's as it was");
    assert.equal((await timeline("9603448", "11.00")).cacheIntervalMins, 60, "11.00's as it was");
  } finally {
    await backend.close();
  }
  // Start now: the lobby's level comes with NN0 and stays, the same event, through the event's end.
  const start = at("2026-11-29T23:00:00Z");
  withConfig({ ...seasonX, datedFlags: { theEnd: { mode: "custom", schedule: shiftedDatedSchedule(datedEvent("theEnd"), { startAt: start.toISOString() }) } } }, () => {
    const lobbyOf = (part) => part.events.find(({ eventType }) => eventType === lobbySeason10Night);
    const parts = inBuild(v1040, () => theEndStates(start));
    assert.ok(parts[0].events.some(({ eventType, activeSince }) => eventType === theEndEvent && Date.parse(activeSince) === start.getTime()), "the match and the lobby time themselves from NN0's start");
    assert.ok(lobbyOf(parts[0]));
    assert.equal(parts[1].validFrom, start.getTime() + 315000);
    assert.deepEqual(lobbyOf(parts[1]), lobbyOf(parts[0]));
    assert.deepEqual(inBuild(v1031, () => theEndStates(start)), []);
  });
});

test("10.40's The End playlist and The Combine have Epic's tiles; 10.40's Block is Deadly Arena", () => {
  assert.match(epicPlaylistImageOf("Playlist_Music_High", v1040), /10BR_In-Game_Farewell_ModeTile-1024x512/);
  assert.match(epicPlaylistImageOf("Playlist_Crucible_Solo", v1040), /10BR_TheCombine_ModeTile/);
  const tiles = (build) => contentPage(undefined, undefined, build).playlistinformation.playlist_info.playlists.map(({ playlist_name: name }) => name);
  assert.ok(tiles(v1040).includes("Playlist_Music_High"));
  assert.equal(tiles("4834550").includes("Playlist_Music_High"), true, "every build's page lists every LTM's playlist (no build range, owner 2026-12-11)");
  const theEnd = contentPage(undefined, undefined, v1040).playlistinformation.playlist_info.playlists.find(({ playlist_name: name }) => name === "Playlist_Music_High");
  assert.equal(theEnd.violator, "LIVE EVENT!", "Epic's page gives The End's tile its LIVE EVENT! violator");
  assert.equal(theEnd.special_border, "None");
  assert.equal(blockEventOf(v1040)?.id, "block1040");
  withConfig(seasonX, () => {
    assert.deepEqual(typesOf(inBuild(v1040, () => blockStates(at("2019-10-01T00:00:00Z")))), [blockSlab(1)]);
  });
});

test("10.40's modes: Season X's run on, the Arena too, and its held playlists are 10.31's", () => {
  for (const id of ["teamRumbleSeasonX", "creative", "playgroundV2", "arsenalSeasonX", "swordFightSeasonXSquads", "swordFightSeasonXDuos",
    "arenaSolo", "arenaTrios", "theEnd", "theCombine"]) {
    assert.equal(hasLtm(id, v1040), true, id);
  }
  assert.equal(hasLtm("theEnd", v1031), false);
  assert.equal(hasArena(v1040), true);
  assert.equal(isHeldLtm("fiftyFiftySeason9", v1040), true);
  assert.deepEqual(buildPlaylists[v1040], buildPlaylists[v1031]);
});

test("the Season X shop gives 10.40 The Paradigm, and 10.31 none of it", () => {
  const config = { mode: "fnbr", seasonStarts: { 10: "2019-08-01" } };
  const ids = (build, iso) => {
    const offers = inBuild(build, () => itemShopOffers(at(iso), config));
    return [...offers.BRWeeklyStorefront, ...offers.BRDailyStorefront].map(({ templateId }) => templateId);
  };
  assert.ok(ids(v1040, "2019-10-12T10:00:00Z").includes(paradigm), JSON.stringify(ids(v1040, "2019-10-12T10:00:00Z")));
  assert.equal(ids(v1031, "2019-10-12T10:00:00Z").includes(paradigm), false);
});

test("10.40 offers The Red Strike Pack, both of its cosmetics in its data", () => {
  assert.equal(inBuild(v1040, () => isOffered(findRealMoneyOffer("core_starter_br_s10"))), true);
});

test("Save the World on 10.40: Quinn's last week, Timeless, and the Staccato Shotto in the Weekly Store", () => {
  const sold = (iso) => entries(at(iso), weeklyStorefront).filter(([templateId]) => templateId === staccatoShotto);
  withConfig(seasonX, () => {
    inBuild(v1040, () => {
      assert.ok(hitTheRoadEventQuests(at("2019-09-28T12:00:00Z")).includes("maydayquest_2019_complete_quinn3"));
      assert.ok(hitTheRoadEventQuests(at("2019-10-05T12:00:00Z")).includes("maydayquest_2019_complete_beatbot"));
      assert.deepEqual(sold("2019-09-28T12:00:00Z"), [[staccatoShotto, 1680]]);
      assert.deepEqual(sold("2019-10-04T12:00:00Z"), []);
      assert.deepEqual(timelessEventQuests(), ["s10_fetch_quest_b1"]);
      assert.equal(getQuest("s10_fetch_quest_b1").objectives[0].count, 4);
    });
    inBuild(v1031, () => {
      assert.equal(hitTheRoadEventQuests(at("2019-09-28T12:00:00Z")).includes("maydayquest_2019_complete_quinn3"), false, "10.31 hasn't it");
      assert.deepEqual(timelessEventQuests(), []);
      assert.deepEqual(sold("2019-09-28T12:00:00Z"), []);
    });
  });
  assert.ok(activeEventFlags(v1040).includes(season10Phase2));
  assert.ok(activeEventFlags(v1040).includes(season10Phase3));
  assert.equal(activeEventFlags(v1031).includes(season10Phase3), false);
  assert.deepEqual(eventCard("hitTheRoad").ranges, [[7658179, 9380822]]);
  assert.deepEqual(eventCard("timeless").ranges, [[9380822, 9380822]]);
});

test("10.40 answers the social ban service, a timeline with The End's names and a content page", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonX1040");
    const headers = { "User-Agent": userAgent1040, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const ban = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers, path: `/socialban/api/public/v1/${player.accountId}/ban` });
    assert.equal(ban.status, 204);
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason10), JSON.stringify(names));
    assert.ok(names.includes(theEndRocket), JSON.stringify(names));
    const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game", headers });
    assert.equal(page.status, 200);
    assert.equal(page.body.dynamicbackgrounds?.backgrounds.backgrounds[1].stage, "default");
    assert.equal(contentPage(undefined, undefined, v1040).lobby, undefined);
  } finally {
    await backend.close();
  }
});

test("The End's black hole is off by default (Core-Backend #568), turned off once in older settings files, and stays on when turned on again", () => {
  const event = datedEvent("theEnd");
  const schedule = shiftedDatedSchedule(event, { startAt: "2026-11-29T23:00:00.000Z" });
  const custom = { ...seasonX, datedFlags: { theEnd: { mode: "custom", schedule } } };
  withConfig(custom, () => {
    assert.equal(theEndBlackHoleWindow(at("2026-11-29T23:30:00Z"), v1040), null);
    assert.deepEqual(theEndRuntimeOptions(v1040, at("2026-11-29T23:30:00Z")), ["RockyRidgeMode=", `RockyRidgeFlags=NoBernieNoOff${Date.parse("2026-11-29T23:00:00Z") / 1000}`],
      "a player stuck in it gets the lobby: the saved preference no longer matches");
    const card = eventSchedules({ now: at("2026-11-29T23:30:00Z"), config: custom, dated: { events: [{ id: "theEnd", mode: "custom", steps: [] }] } }).find(({ id }) => id === "theEnd");
    assert.equal(card.blackHole, "off");
  });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-568-"));
  try {
    assert.equal(createSettingsStore(dataDir).get().events.theEndBlackHole, "off", "a new install");
    const file = path.join(dataDir, "settings.json");
    fs.writeFileSync(file, JSON.stringify({ events: { mode: "auto", theEndBlackHole: "on" } }));
    const migrated = createSettingsStore(dataDir);
    assert.equal(migrated.get().events.theEndBlackHole, "off", "an older file's on, the old default, is turned off");
    migrated.update({ events: { theEndBlackHole: "on" } });
    assert.equal(createSettingsStore(dataDir).get().events.theEndBlackHole, "on", "the admin's on after that is kept");
    fs.writeFileSync(file, JSON.stringify({ theEndBlackHoleRevision: 1, events: { mode: "auto", theEndBlackHole: "on" } }));
    assert.equal(createSettingsStore(dataDir).get().events.theEndBlackHole, "on");
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
