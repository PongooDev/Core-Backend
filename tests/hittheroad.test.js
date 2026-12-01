import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { hitTheRoadDaily, hitTheRoadEventQuests, hitTheRoadFlag, hitTheRoadFlagServed, hitTheRoadPhase, hitTheRoadQuests, hitTheRoadTickets,
  hitTheRoadWeekNow, maydayBadgeTickets, refreshHitTheRoadDaily, ticketsPerObjective, trollStashEventLlama } from "../src/events/hittheroad.js";
import { eventQuestLine, removeEndedEventQuests } from "../src/events/quests.js";
import { getQuest } from "../src/gamedata/quests.js";
import { grantBadgeRewards } from "../src/profiles/badges.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer, storefronts } from "../src/store/catalog.js";
import { eventStoreEnds, eventStoreInstanceNow, eventStorefront, weeklyStorefront } from "../src/store/eventstore.js";
import { findMission, worldInfo } from "../src/world/theaters.js";
import { hitTheRoadGenerator, hitTheRoadId, hitTheRoadTag, hitTheRoadZones } from "../src/world/hittheroad.js";

// Hit the Road (10.00, CL-7704164 and CL-7658179; 10.10, CL-7955722; PongooDev/CoreV2#773): its theater, flags, quests and rewards.
const v1000 = "7704164";
const v10000 = "7658179";
const v1010 = "7955722";
const v941 = "7609292";
// Season X's replay from its own first day, so a date is the season's.
const withSeasonX = (run) => {
  configureEvents({ mode: "auto", seasonStarts: { 10: "2019-08-01" } });
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const week1 = new Date("2019-08-03T12:00:00Z");
const week2 = new Date("2019-08-10T12:00:00Z");
const week4 = new Date("2019-08-24T12:00:00Z");
const week10 = new Date("2019-10-05T12:00:00Z");
const ofTheater = (info) => {
  const index = info.theaters.findIndex((theater) => theater.uniqueId === hitTheRoadId);
  return index < 0 ? undefined
    : { theater: info.theaters[index], missions: info.missions[index].availableMissions, alerts: info.missionAlerts[index].availableMissionAlerts };
};

test("Hit the Road is on 10.00's and 10.10's map, and not on 9.41's", () => withSeasonX(() => {
  for (const build of [v1000, v10000, v1010]) inBuild(build, () => assert.ok(ofTheater(worldInfo(week1)), build));
  inBuild(v941, () => assert.equal(ofTheater(worldInfo(week1)), undefined));
}));

test("its theater: Stat.Theater.Mayday, a zone a difficulty with its own zone theme and mission, open to all", () => withSeasonX(() => inBuild(v1000, () => {
  const { theater, missions, alerts } = ofTheater(worldInfo(week1));
  assert.equal(theater.displayName.en, "Hit the Road");
  assert.deepEqual(theater.runtimeInfo.theaterTags.gameplayTags, [{ tagName: hitTheRoadTag }]);
  assert.equal(theater.runtimeInfo.worldMapPinClass, "/Game/Environments/WorldMap/Blueprints/WM_PinMayday.WM_PinMayday_C");
  assert.equal(theater.theaterSlot, 1, "its own backpack, theater1");
  const rows = ["Start_Zone5", "Normal_Zone3", "Normal_Zone5", "Hard_Zone3", "Hard_Zone5", "Nightmare_Zone3", "Nightmare_Zone5", "Endgame_Zone5"]
    .map((row) => `Theater_Mayday_${row}`);
  assert.deepEqual(missions.map((mission) => mission.missionDifficultyInfo.rowName), rows);
  assert.ok(missions.every((mission) => mission.missionGenerator === hitTheRoadGenerator));
  assert.deepEqual(missions.map((mission) => theater.tiles[mission.tileIndex].zoneTheme), rows.map((row) => hitTheRoadZones[row]));
  assert.deepEqual(missions.map((mission) => mission.missionRewards.items.map(({ itemType }) => itemType).join()),
    [1, 2, 3, 4, 5, 6, 7, 8].map((tier) => `CardPack:zcp_mayday_t0${tier}`));
  assert.ok(theater.regions.every((region) => !region.requirements.questDefinition), "power levels, not Storm Shield Defenses");
  assert.equal(theater.regions[3].displayName, "Canny Valley Tier 1 (58+)");
  assert.equal(alerts.length, 0);
  const found = findMission(missions[4].missionGuid, week1);
  assert.equal(found.theaterId, hitTheRoadId);
  assert.equal(found.zoneTheme, hitTheRoadZones.Theater_Mayday_Hard_Zone5);
})));

test("EventFlag.Mayday all season, and each week's escort flag in its week", () => withSeasonX(() => {
  for (const [now, phase] of [[week1, 1], [week2, 2], [week4, 4], [week10, 10]]) {
    assert.equal(hitTheRoadWeekNow(now).phase, phase);
    assert.ok(hitTheRoadFlagServed(hitTheRoadFlag, now));
    for (let other = 1; other <= 10; other++) assert.equal(hitTheRoadFlagServed(hitTheRoadPhase(other), now), other === phase, `${phase}:${other}`);
  }
  for (const build of [v1000, v10000, v1010]) {
    const flags = activeEventFlags(build);
    assert.ok(flags.includes(hitTheRoadFlag), build);
    assert.equal(flags.filter((flag) => flag.startsWith(`${hitTheRoadFlag}.Quests.Phase`)).length, 1, build);
  }
  assert.equal(activeEventFlags(v941).includes(hitTheRoadFlag), false);
  assert.deepEqual(eventCard("hitTheRoad").ranges, [[7658179, 8723043]]);
}));

test("its quests come at quest login while it runs, each weekly escort in its week", () => withSeasonX(() => {
  inBuild(v1000, () => {
    // 10.20's Well-Traveled and Strange Lands are its own (tests/build1020.test.js).
    for (const questId of [...hitTheRoadQuests.filter((id) => !/_trucktravel$|_strangelands$/.test(id)), hitTheRoadDaily]) assert.ok(getQuest(questId), questId);
    assert.ok(hitTheRoadEventQuests(week1).includes("maydayquest_2019_complete_week1"));
    assert.ok(!hitTheRoadEventQuests(week1).includes("maydayquest_2019_complete_week4"));
    assert.ok(hitTheRoadEventQuests(week2).includes("maydayquest_2019_complete_week4"));
    assert.ok(!hitTheRoadEventQuests(week4).some((questId) => questId.includes("_complete_")), "10.00 has no Cloaked Star quest");
    assert.ok(eventQuests().includes("maydayquest_2019_collectcasettes_repeatable"));
    assert.ok(eventQuestLine(hitTheRoadFlag).has(hitTheRoadDaily));
    assert.ok(eventQuestLine(hitTheRoadPhase(2)).has("maydayquest_2019_complete_week4"));
  });
  inBuild(v1010, () => assert.ok(hitTheRoadEventQuests(week4).includes("maydayquest_2019_complete_cloakedstar1")));
  inBuild(v941, () => assert.deepEqual(hitTheRoadEventQuests(week1), []));
}));

test("the daily quest is a new one each UTC day", () => withSeasonX(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-hittheroad-"));
  try {
    inBuild(v1000, () => {
      const store = createProfileStore(dir);
      let session = openSession(store, "road-player");
      refreshHitTheRoadDaily(session, week1);
      const first = findQuestItem(session.profile("profile0").profile, hitTheRoadDaily);
      assert.ok(first);
      refreshHitTheRoadDaily(session, week1);
      assert.equal(findQuestItem(session.profile("profile0").profile, hitTheRoadDaily), first);
      refreshHitTheRoadDaily(session, new Date("2019-08-04T01:00:00Z"));
      const second = findQuestItem(session.profile("profile0").profile, hitTheRoadDaily);
      assert.ok(second && second !== first);
      session.commit();
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}));

test("a Hit the Road Rewards pack holds tickets, Gold, XP and a schematic; objective badges are tickets", () => inBuild(v1000, () => {
  const contents = rollContents("CardPack:zcp_mayday_t04");
  const of = (templateId) => contents.find((item) => item.templateId === templateId)?.quantity;
  assert.equal(of(hitTheRoadTickets), 200);
  assert.equal(of("AccountResource:eventcurrency_scaling"), 200);
  assert.ok(of("AccountResource:heroxp") > 0);
  assert.ok(contents.some(({ templateId }) => templateId.startsWith("Schematic:")), JSON.stringify(contents));
  assert.deepEqual(maydayBadgeTickets("WorldItem:mayday_badge_bridgeout", 1), [{ templateId: hitTheRoadTickets, quantity: ticketsPerObjective }]);
  assert.deepEqual(maydayBadgeTickets("WorldItem:mayday_badge_radiostation", 1), [{ templateId: hitTheRoadTickets, quantity: 2 * ticketsPerObjective }]);
  assert.deepEqual(maydayBadgeTickets("WorldItem:endlessmode_badge_wave_01", 1), []);
  assert.deepEqual(rollContents("CardPack:cardpack_mayday2019_banner_maydayiconnormal").map(({ templateId }) => templateId),
    ["HomebaseBannerIcon:MaydayIconNormal"]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-hittheroad-badges-"));
  try {
    const session = openSession(createProfileStore(dir), "road-badges");
    const granted = grantBadgeRewards(session, [{ templateId: "WorldItem:mayday_badge_pitstop", count: 1 },
      { templateId: "WorldItem:mayday_badge_radiostation", count: 1 }]);
    assert.equal(granted.filter(({ templateId }) => templateId === hitTheRoadTickets).reduce((sum, { quantity }) => sum + quantity, 0), 3 * ticketsPerObjective);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}));

test("an ended week's escort quest leaves the quest log unfinished", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-hittheroad-weeks-"));
  configureEvents({ mode: "custom", customFlags: [hitTheRoadFlag, hitTheRoadPhase(2)] });
  try {
    inBuild(v1000, () => {
      const session = openSession(createProfileStore(dir), "road-weeks");
      session.profile("profile0").addItem("week1", { templateId: "Quest:maydayquest_2019_complete_week1", attributes: { quest_state: "Active" }, quantity: 1 });
      session.profile("profile0").addItem("week2", { templateId: "Quest:maydayquest_2019_complete_week4", attributes: { quest_state: "Active" }, quantity: 1 });
      assert.deepEqual(removeEndedEventQuests(session), ["week1"]);
    });
  } finally {
    configureEvents(null);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Hit the Road Tickets buy the Legendary Troll Stash Llama: 1,000, eight items with a Legendary and a Vacuum Tube schematic", () => withSeasonX(() => {
  inBuild(v1000, () => {
    const offer = findOffer("core_event_mayday2019_llama");
    assert.ok(offer);
    assert.deepEqual([offer.templateId, offer.currencySubType, offer.price], [trollStashEventLlama, hitTheRoadTickets, 1000]);
    const contents = rollContents(trollStashEventLlama);
    assert.ok(contents.length >= 8, JSON.stringify(contents));
    assert.ok(contents.some(({ templateId }) => /vacuumtube(_[a-z]+)?_(vr|sr)_ore_t01$/.test(templateId)), JSON.stringify(contents));
    assert.ok(contents.some(({ templateId }) => /_sr_([a-z0-9]+_)*t01$/.test(templateId)), JSON.stringify(contents));
  });
  inBuild(v941, () => assert.equal(findOffer("core_event_mayday2019_llama"), undefined));
}));

test("Season X's Event Store: Cloaked Star, Thunder Thora on 10.10, the Typewriter and V6 Launcher weeks", () => withSeasonX(() => {
  const entries = (now, name) => storefronts(null, now).find((storefront) => storefront.name === name).catalogEntries
    .map((entry) => [entry.itemGrants[0].templateId, entry.prices[0].finalPrice]);
  inBuild(v1000, () => {
    const event = entries(week1, eventStorefront);
    assert.deepEqual(event, [["Hero:hid_ninja_myth02_sr_t01", 3200]]);
    assert.equal(eventStoreInstanceNow(), "Season10.STWSpecialEventStoreFront");
    assert.ok(eventStoreEnds(week1).stwEventStoreEnd);
    assert.ok(entries(week2, weeklyStorefront).some(([templateId]) => templateId === "Schematic:sid_assault_autodrum_sr_ore_t01"));
    assert.ok(!entries(week1, weeklyStorefront).some(([templateId]) => templateId === "Schematic:sid_assault_autodrum_sr_ore_t01"));
  });
  inBuild(v10000, () => assert.ok(!entries(week2, weeklyStorefront).some(([templateId]) => templateId.includes("autodrum") || templateId.includes("retroscifi"))));
  inBuild(v1010, () => {
    assert.ok(entries(week4, eventStorefront).some(([templateId, price]) => templateId === "Hero:hid_constructor_011_f_v1_roadtrip_sr_t01" && price === 2800));
    assert.ok(entries(week4, weeklyStorefront).some(([templateId]) => templateId === "Schematic:sid_explosive_launcher_ratrod_sr_ore_t01"));
  });
}));

test("Mutant Storm alerts run with Hit the Road and pay Hit the Road Tickets", () => withSeasonX(() => {
  inBuild(v1000, () => {
    const flags = activeEventFlags(v1000);
    assert.ok(flags.includes("EventFlag.ActiveStorms") && flags.includes("EventFlag.PassiveMiniBosses"));
    const info = worldInfo(week1);
    const storms = info.missionAlerts.flatMap(({ availableMissionAlerts }) => availableMissionAlerts).filter(({ categoryName }) => categoryName === "StormCategory");
    assert.ok(storms.length > 0);
    assert.ok(storms.every((alert) => alert.missionAlertRewards.items.some(({ itemType }) => itemType === hitTheRoadTickets)), JSON.stringify(storms[0]));
  });
  assert.equal(activeEventFlags(v941).includes("EventFlag.ActiveStorms"), false);
}));
