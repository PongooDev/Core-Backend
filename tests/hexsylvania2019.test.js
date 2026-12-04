import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventSchedules, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { eventBookPages, eventQuests } from "../src/events/fortnitemares.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { fortnitemaresLlama2019, hexsylvania2019FlagServed, refreshStormKingDaily, sanitizeHexsylvania2019, season11Fortnitemares2, season11Fortnitemares3,
  season11Fortnitemares4, stormKingDaily, stormKingLandmark } from "../src/events/hexsylvania2019.js";
import { eventQuestLine } from "../src/events/quests.js";
import { getQuest } from "../src/gamedata/quests.js";
import { advanceObjective, claimQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreOffers } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { hauntedHotelRows, hexsylvaniaZones } from "../src/world/hauntedhotel.js";
import { hexsylvaniaId } from "../src/world/hexsylvania.js";
import { stormKingGenerator, stormKingId } from "../src/world/stormking.js";
import { worldInfo } from "../src/world/theaters.js";

// 11.10's (CL-9901083) Save the World Fortnitemares: events/hexsylvania2019.js, world/hauntedhotel.js, world/stormking.js.
const v1110 = "9901083";
const v1101 = "9728272";
const lines = [season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4];
const flags = [...lines, stormKingLandmark];
const withEvents = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
// Season 11's replay standing at a moment of Epic's season.
const withShop = (run) => {
  const start = Date.parse("2026-01-05T00:00:00.000Z");
  configureItemShop({ mode: "fnbr", seasonStarts: { 11: new Date(start).toISOString() } });
  try {
    return run((iso) => new Date(start + Date.parse(iso) - Date.parse("2019-10-15T00:00:00.000Z")));
  } finally {
    configureItemShop(null);
  }
};
const withSession = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-hex2019-"));
  try {
    return inBuild(v1110, () => run(openSession(createProfileStore(dir), "a1110000000000000000000000000002")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("The lines' flags: Wolfy Business and the Storm King from 11.10's start, Bladey Acres and Match Maker on their days", () => withShop((at) => {
  const served = (iso, config = {}) => flags.filter((flag) => hexsylvania2019FlagServed(flag, at(iso), config));
  assert.deepEqual(served("2019-10-29T12:00:00Z"), [season11Fortnitemares2, stormKingLandmark]);
  assert.deepEqual(served("2019-11-06T23:59:00Z"), [season11Fortnitemares2, stormKingLandmark]);
  assert.deepEqual(served("2019-11-07T00:00:00Z"), [season11Fortnitemares2, season11Fortnitemares3, stormKingLandmark]);
  assert.deepEqual(served("2019-11-14T00:00:00Z"), flags);
  assert.deepEqual(served("2019-10-29T12:00:00Z", { hexsylvania2019: "on" }), flags);
  assert.deepEqual(served("2019-11-14T00:00:00Z", { hexsylvania2019: "off" }), []);
}));

test("11.10 and 11.11 run them, and the admin panel switches them", () => {
  withEvents({ mode: "auto", hexsylvania2019: "on" }, () => {
    for (const flag of flags) assert.ok(activeEventFlags(v1110).includes(flag), flag);
    assert.ok(!activeEventFlags(v1101).some((flag) => flags.includes(flag)));
  });
  withEvents({ mode: "off", hexsylvania2019: "on" }, () => assert.deepEqual(activeEventFlags(v1110), []));
  assert.equal(sanitizeHexsylvania2019("ON"), "on");
  assert.equal(sanitizeHexsylvania2019("custom", "off"), "off");
  assert.deepEqual(scheduleEventPatch({ event: "hexsylvania2019", mode: "off" }, {}, new Date()), { patch: { hexsylvania2019: "off" } });
  const card = eventSchedules({ now: new Date(), config: { mode: "auto" }, seasonalEvents: true }).find(({ id }) => id === "hexsylvania2019");
  assert.equal(card.builds, "11.10 – 11.20");
});

test("Each line starts with its first quest and leads through its seven, Therewolf's last a choice of four heroes", () => {
  withEvents({ mode: "auto", hexsylvania2019: "on" }, () => inBuild(v1110, () => {
    for (const questId of ["s11_landmark_quest_e1", "s11_fetch_quest_b1", "s11_destroy_quest_c1", "s11_gathercollect_quest_d1"]) assert.ok(eventQuests().includes(questId), questId);
    for (const flag of lines) assert.equal(eventQuestLine(flag).size, 7, flag);
    assert.deepEqual([...eventQuestLine(stormKingLandmark)], [stormKingDaily]);
    const chain = [];
    for (let questId = "s11_fetch_quest_b1"; questId; questId = getQuest(questId).hiddenRewards?.[0]?.templateId.split(":")[1]) chain.push(questId.split("_").pop());
    assert.deepEqual(chain, ["b1", "b2", "b3", "b4", "b5", "b6", "b7"]);
    assert.deepEqual(getQuest("s11_fetch_quest_b7").selectableRewards.flat().map(({ templateId }) => templateId), ["Hero:hid_outlander_zoneharvesthw_sr_t01",
      "Hero:hid_constructor_basehyperhw_sr_t01", "Hero:hid_commando_gunheadshothw_rs01_sr_t01", "Hero:hid_ninja_starsrainhw_sr_t01"]);
  }));
  withEvents({ mode: "auto", hexsylvania2019: "off" }, () => inBuild(v1110, () => assert.ok(!eventQuests().includes("s11_fetch_quest_b1"))));
});

test("The Storm King's daily quest is given once a UTC day, and a done one waits for its claim", () => withEvents({ mode: "auto" }, () => withSession((session) => {
  const { profile } = session.profile("profile0");
  const held = () => findQuestItem(profile, stormKingDaily);
  refreshStormKingDaily(session, new Date("2026-12-04T10:00:00Z"));
  const first = held();
  assert.ok(first);
  refreshStormKingDaily(session, new Date("2026-12-04T23:00:00Z"));
  assert.equal(held(), first);
  refreshStormKingDaily(session, new Date("2026-12-05T00:00:00Z"));
  const second = held();
  assert.notEqual(second, first);
  profile.items[second].attributes.quest_state = "Completed";
  refreshStormKingDaily(session, new Date("2026-12-06T00:00:00Z"));
  assert.equal(held(), second);
  profile.items[second].attributes.quest_state = "Claimed";
  refreshStormKingDaily(session, new Date("2026-12-06T00:00:00Z"));
  assert.notEqual(held(), second);
})));

test("Hexsylvania has the zones the lines are played in, beside the Haunted Hotel's missions", () => {
  const hexsylvania = (build, config) => withEvents({ mode: "auto", ...config }, () => inBuild(build, () => {
    const info = worldInfo(new Date("2026-12-04T12:00:00Z"));
    const index = info.theaters.findIndex(({ uniqueId }) => uniqueId === hexsylvaniaId);
    return { theater: info.theaters[index], missions: info.missions[index].availableMissions };
  }));
  const { theater, missions } = hexsylvania(v1110, { hexsylvania2019: "on" });
  const hotel = hexsylvania(v1110, { hexsylvania2019: "off" });
  assert.equal(hotel.missions.length, 3 * hauntedHotelRows.length);
  assert.deepEqual(missions.slice(0, hotel.missions.length), hotel.missions, "the hotel's missions are the same ones");
  assert.equal(missions.length, (3 + hexsylvaniaZones.length) * hauntedHotelRows.length);
  const questsOn = (name) => {
    const { zoneThemes } = hexsylvaniaZones.find((zone) => zone.name === name);
    const tiles = theater.tiles.filter(({ zoneTheme }) => zoneThemes.includes(zoneTheme));
    assert.equal(tiles.length, hauntedHotelRows.length, name);
    return tiles[0].linkedQuests.map(({ questDefinition }) => questDefinition.split(".").pop());
  };
  assert.ok(questsOn("Haunted Forest").includes("S11_Fetch_Quest_B1"));
  assert.ok(questsOn("The Swamps").includes("S11_GatherCollect_Quest_B6"));
  assert.ok(questsOn("Shady Acres").includes("S11_Destroy_Quest_C1"));
  assert.ok(!questsOn("The Swamps").includes("S11_Destroy_Quest_C1"), "the axes are only in Shady Acres");
  assert.equal(hexsylvania(v1101, { hexsylvania2019: "on" }).missions.length, 3 * hauntedHotelRows.length, "11.01 keeps the hotel alone");
});

test("The Storm King has a theater of ten power levels on 11.10, with rewards on each", () => {
  const theaterOn = (build, mode) => withEvents({ mode: "auto", hexsylvania2019: mode }, () => inBuild(build, () => {
    const info = worldInfo(new Date("2026-12-04T12:00:00Z"));
    const index = info.theaters.findIndex(({ uniqueId }) => uniqueId === stormKingId);
    return index < 0 ? null : { theater: info.theaters[index], missions: info.missions[index].availableMissions, alerts: info.missionAlerts[index].availableMissionAlerts };
  }));
  const { theater, missions, alerts } = theaterOn(v1110, "dates");
  assert.equal(missions.length, 10);
  assert.deepEqual(alerts, []);
  assert.equal(missions[0].missionDifficultyInfo.rowName, "Theater_Dudebro_Landmark_Normal_Zone1");
  assert.equal(missions.at(-1).missionDifficultyInfo.rowName, "Theater_Dudebro_Landmark_Nightmare_Zone7");
  for (const mission of missions) {
    assert.equal(mission.missionGenerator, stormKingGenerator);
    assert.ok(mission.missionRewards.items.length > 1, mission.missionDifficultyInfo.rowName);
    assert.ok(theater.tiles[mission.tileIndex].linkedQuests.some(({ questDefinition }) => questDefinition.endsWith("StormKing_Daily_Landmark_Bossfight")));
  }
  assert.equal(theaterOn(v1110, "off"), null);
  assert.equal(theaterOn(v1101, "on"), null);
});

test("The Fortnitemares Llama takes the Wild West Llama's place for 500 Candy, with a Black Metal weapon or a Fortnitemares hero, and a survivor", () => {
  withEvents({ mode: "auto" }, () => {
    inBuild(v1110, () => {
      const offer = findOffer("core_event_fortnitemares2019_llama");
      assert.deepEqual([offer.templateId, offer.price, offer.currencySubType], [fortnitemaresLlama2019, 500, "AccountResource:eventcurrency_candy"]);
      assert.equal(findOffer("core_event_wildwest2019_llama"), undefined);
      const seen = new Set();
      for (let roll = 0; roll < 300; roll++) {
        const [limited, survivor] = rollContents(fortnitemaresLlama2019).slice(-2).map(({ templateId }) => templateId);
        assert.match(limited, /^(Schematic:sid_(assault_singleshot|shotgun_burst|sniper|piercing_spear)_blackmetal_(vr|sr)_ore_t01|Hero:hid_\w+hw_(rs01_)?(vr|sr)_t01)$/);
        assert.match(survivor, /^Worker:worker_halloween_\w+_(uc|r|vr|sr)_t01$/);
        seen.add(limited.split(":")[0]);
      }
      assert.deepEqual([...seen].sort(), ["Hero", "Schematic"]);
    });
    inBuild(v1101, () => {
      assert.ok(findOffer("core_event_wildwest2019_llama"));
      assert.equal(findOffer("core_event_fortnitemares2019_llama"), undefined);
    });
  });
  withEvents({ mode: "auto", hexsylvania2019: "off" }, () => inBuild(v1110, () => assert.ok(findOffer("core_event_wildwest2019_llama"))));
});

test("The collection book has the Costume Party Survivors' and Black Metal pages, whose last survivors pay the Jack-O-Launcher", () => {
  withEvents({ mode: "auto" }, () => inBuild(v1110, () => {
    for (const page of ["PageSpecial_Halloween2017_Workers", "PageSpecial_Halloween2017_Heroes", "PageSpecial_BlackMetal_Weapons", "PageSpecial_BlackMetal_Weapons_Crystal"]) {
      assert.ok(eventBookPages().some((id) => id.toLowerCase() === page.toLowerCase()), page);
    }
    for (let roll = 0; roll < 5; roll++) {
      assert.deepEqual(rollContents("CardPack:cardpack_ranged_launcher_halloween_sr"), [{ templateId: "Schematic:sid_launcher_pumpkin_rpg_sr_ore_t01", quantity: 1 }]);
    }
  }));
  withEvents({ mode: "auto" }, () => inBuild(v1101, () => assert.ok(!eventBookPages().some((id) => /Halloween2017|BlackMetal/i.test(id)))));
  // Every build with the pack has its weapon, 1.8 the first.
  for (const build of ["3724489", v1101]) {
    inBuild(build, () => assert.deepEqual(rollContents("CardPack:cardpack_ranged_launcher_halloween_sr"), [{ templateId: "Schematic:sid_launcher_pumpkin_rpg_sr_ore_t01", quantity: 1 }]));
  }
});

test("The stores: Dire from 11.10's start, Dusk and Raven on their days, the Ghost Pistol's, Candy Corn LMG's and Black Blade's weeks", () => withShop((at) => withEvents({ mode: "auto" }, () => {
  const sold = (build, iso) => inBuild(build, () => Object.values(eventStoreOffers(at(iso))).flat()
    .map(({ templateId, itemGrants }) => (templateId ?? itemGrants[0].templateId).split(":")[1].toLowerCase()));
  const heroes = ["hid_ninja_019_sr_t01", "hid_outlander_018_sr_t01", "hid_commando_myth02_sr_t01"];
  const weapons = ["sid_assault_auto_halloween_sr_ore_t01", "sid_pistol_halloween_handcannon_sr_ore_t01", "sid_assault_lmg_halloween_sr_ore_t01", "sid_edged_sword_blackmetal_sr_ore_t01"];
  const of = (iso, list, build = v1110) => list.filter((name) => sold(build, iso).includes(name));
  assert.deepEqual(of("2019-10-30T00:00:00Z", heroes), heroes.slice(0, 1));
  assert.deepEqual(of("2019-11-07T00:00:00Z", heroes), heroes.slice(0, 2));
  assert.deepEqual(of("2019-11-14T00:00:00Z", heroes), heroes);
  assert.ok(of("2019-10-30T00:00:00Z", weapons).includes(weapons[0]));
  assert.ok(of("2019-10-31T00:00:00Z", weapons).includes(weapons[1]));
  assert.ok(of("2019-11-07T00:00:00Z", weapons).includes(weapons[2]));
  assert.ok(of("2019-11-14T00:00:00Z", weapons).includes(weapons[3]));
  assert.ok(!sold(v1101, "2019-11-14T00:00:00Z").includes(heroes[0]), "11.01's store is as it was");
})));

test("The Therewolf line played through: each quest's count moves on to the next, paying 750 Candy, 200 Gold and the chosen hero", () => withEvents({ mode: "auto" }, () => withSession((session) => {
  const { profile } = session.profile("profile0");
  const held = (templateId) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
    .reduce((sum, { quantity }) => sum + quantity, 0);
  const tickets = "AccountResource:eventcurrency_candy";
  const gold = "AccountResource:eventcurrency_scaling";
  const before = [held(tickets), held(gold)];
  grant(session, "Quest:s11_fetch_quest_b1", 1);
  const line = ["s11_fetch_quest_b1", "s11_fetch_quest_b2", "s11_gathercollect_quest_b3", "s11_fetch_quest_b4", "s11_fetch_quest_b5", "s11_gathercollect_quest_b6", "s11_fetch_quest_b7"];
  for (const [index, questId] of line.entries()) {
    const itemId = findQuestItem(profile, questId);
    assert.ok(itemId, questId);
    assert.equal(findQuestItem(profile, line[index + 1] ?? ""), undefined, "the next waits for it");
    const [{ stat, count }] = getQuest(questId).objectives;
    advanceObjective(session, stat, count);
    if (profile.items[itemId].attributes.quest_state === "Completed") claimQuest(session, itemId, index === line.length - 1 ? 1 : -1);
    assert.equal(profile.items[itemId].attributes.quest_state, "Claimed", questId);
  }
  assert.deepEqual([held(tickets) - before[0], held(gold) - before[1]], [750, 200]);
  assert.equal(held("Hero:hid_constructor_basehyperhw_sr_t01"), 1);
})));
