import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { dungeonsDailies, dungeonsEventQuests, dungeonsFlag, refreshDungeonsDaily } from "../src/events/dungeons.js";
import { eventBookPages } from "../src/events/fortnitemares.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { battleBreakersQuests, firstTakedown, refreshMythicStormKing, settleBattleBreakers, stormKingWeeklies, stormKingWeekly, weeklyShowdown } from "../src/events/mythicstormking.js";
import { grantBadgeRewards } from "../src/profiles/badges.js";
import { grantItemCacheRewards } from "../src/profiles/itemcaches.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { setHeroCosmeticVariants } from "../src/services/mcp/commands/SetHeroCosmeticVariants.js";
import { eventStoreOffers } from "../src/store/eventstore.js";
import { dungeons, dungeonsId, dungeonsTag } from "../src/world/dungeons.js";
import { worldInfo } from "../src/world/theaters.js";

// 11.20's (CL-10297577) Save the World: the Dungeons, the Mythic Storm King and the Battle Breakers quests.
const v1120 = "10297577";
const v1111 = "10082788";
const at = (iso) => new Date(iso);
const onSeason11 = (build, run, start = "2019-10-15") => {
  configureEvents({ mode: "auto", seasonStarts: { 11: start } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-dungeons-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1120000000000000000000000000002")));
  } finally {
    configureEvents(null);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const profileOf = (session) => session.profile("profile0").profile;
const quantityOf = (session, templateId) => Object.values(profileOf(session).items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
  .reduce((sum, item) => sum + item.quantity, 0);
const finish = (session, questId, selected = -1) => {
  const itemId = findQuestItem(profileOf(session), questId);
  assert.ok(itemId, `${questId} is held`);
  completeQuest(session, itemId);
  if (profileOf(session).items[itemId]?.attributes.quest_state === "Completed") claimQuest(session, itemId, selected);
};
const heldOf = (session, ids) => ids.filter((questId) => findQuestItem(profileOf(session), questId));
const theaterOf = (world, id) => {
  const index = world.theaters.findIndex(({ uniqueId }) => uniqueId === id);
  return index < 0 ? null : { ...world.theaters[index], missions: world.missions[index].availableMissions, alerts: world.missionAlerts[index].availableMissionAlerts };
};

test("11.20's Dungeons: a theater with the four dungeons at ten power levels, each opened by the one before", () => {
  onSeason11(v1120, () => {
    assert.ok(activeEventFlags(v1120).includes(dungeonsFlag));
    const theater = theaterOf(worldInfo(at("2019-11-21T12:00:00Z")), dungeonsId);
    assert.deepEqual(theater.runtimeInfo.theaterTags.gameplayTags, [{ tagName: dungeonsTag }]);
    assert.deepEqual([theater.tiles.length, theater.regions.length, theater.missions.length, theater.theaterSlot], [40, 10, 40, 1]);
    assert.deepEqual(theater.regions.map(({ displayName }) => Number(/\d+/.exec(displayName)[0])), [1, 5, 15, 28, 40, 58, 70, 88, 100, 140]);
    dungeons.forEach((dungeon, line) => {
      const tile = theater.tiles[theater.regions[3].tileIndices[line]];
      assert.equal(tile.zoneTheme, dungeon.zoneTheme);
      assert.equal(/StarlightQuest_Complete_D(\d)_A$/.exec(tile.requirements.questDefinition ?? "")?.[1], line ? String(line) : undefined);
      assert.ok(tile.linkedQuests.length >= 3);
    });
    const rewards = (column) => theater.missions.find(({ tileIndex }) => tileIndex === theater.regions[column].tileIndices[0]).missionRewards.items.map(({ itemType }) => itemType);
    assert.ok(rewards(0).includes("CardPack:zcp_starlightpl1_t01"));
    assert.ok(rewards(9).includes("CardPack:zcp_starlight_t08"));
    assert.deepEqual(theater.alerts, []);
  });
  onSeason11(v1111, () => {
    assert.equal(activeEventFlags(v1111).includes(dungeonsFlag), false);
    assert.equal(theaterOf(worldInfo(at("2019-11-21T12:00:00Z")), dungeonsId), null);
    assert.deepEqual(dungeonsEventQuests(), []);
  });
});

test("The Dungeons' quests lead through the four, with Swamp Knight, a Black Metal weapon, Mermonster Ken and the Husk Grinder", () => onSeason11(v1120, (session) => {
  for (const questId of dungeonsEventQuests()) grant(session, `Quest:${questId}`, 1);
  assert.equal(findQuestItem(profileOf(session), "starlightquest_complete_d2_a"), undefined);
  for (const n of [1, 2, 3, 4]) for (const step of ["a", "b", "c"]) finish(session, `starlightquest_complete_d${n}_${step}`, n === 2 && step === "b" ? 0 : -1);
  for (const id of ["Hero:hid_commando_033_halloweenquestsoldier_sr_t01", "Schematic:sid_sniper_blackmetal_sr_ore_t01", "Hero:hid_ninja_033_halloweenninja_sr_t01",
    "Schematic:sid_edged_axe_blackmetal_sr_ore_t01"]) assert.equal(quantityOf(session, id), 1, id);
  const all = profileOf(session).items[findQuestItem(profileOf(session), "starlightquest_complete_all")];
  assert.equal(all.attributes.quest_state, "Completed", "all four dungeons");
}));

test("The Dungeons' daily: one a day among the opened dungeons, each counting for the three quests about them", () => onSeason11(v1120, (session) => {
  for (const questId of dungeonsEventQuests()) grant(session, `Quest:${questId}`, 1);
  const days = [1, 2, 3, 4].map((day) => at(`2026-12-0${day}T10:00:00Z`));
  refreshDungeonsDaily(session, days[0]);
  assert.deepEqual(heldOf(session, dungeonsDailies), [dungeonsDailies[0]], "the Crypts alone are open");
  refreshDungeonsDaily(session, days[0]);
  assert.equal(heldOf(session, dungeonsDailies).length, 1);
  const count = () => profileOf(session).items[findQuestItem(profileOf(session), "starlightquest_complete_dailies_2")].attributes.completion_starlightquest_complete_dailies_2;
  finish(session, dungeonsDailies[0]);
  assert.equal(count(), 1);
  for (const n of [1, 2, 3]) finish(session, `starlightquest_complete_d${n}_a`);
  const seen = new Set();
  for (const day of days.slice(1)) {
    refreshDungeonsDaily(session, day);
    const [daily, ...more] = heldOf(session, dungeonsDailies);
    assert.deepEqual(more, []);
    seen.add(daily);
    finish(session, daily);
  }
  assert.equal(seen.size, 3);
  assert.equal(count(), 4);
}));

test("A dungeon's badges and packs: 12 Gold a coin badge, Candy for the floors and the boss, the Dungeon Rewards", () => onSeason11(v1120, (session) => {
  const gold = (id) => rollContents(id).filter(({ templateId }) => /eventcurrency_scaling/i.test(templateId)).map(({ quantity }) => quantity);
  assert.deepEqual([gold("CardPack:zcp_starlight_coins1_t01"), gold("CardPack:zcp_starlight_coins25_t01")], [[12], [300]]);
  grantBadgeRewards(session, [{ templateId: "WorldItem:starlight_badge_upperfloors", count: 1 }, { templateId: "WorldItem:starlight_badge_dungeonboss", count: 1 },
    { templateId: "WorldItem:missionbadge_coins_02", count: 1 }]);
  assert.equal(quantityOf(session, "AccountResource:eventcurrency_candy"), 75);
  assert.equal(quantityOf(session, "CardPack:zcp_starlight_coins2_t01"), 1);
  for (const [id, candy] of [["CardPack:zcp_starlightpl1_t01", 25], ["CardPack:zcp_starlight_t08", 400]]) {
    const items = rollContents(id);
    assert.equal(items.find(({ templateId }) => /eventcurrency_candy/i.test(templateId)).quantity, candy);
    assert.ok(items.some(({ templateId }) => templateId.startsWith("Schematic:")), id);
  }
}));

test("The Mythic Storm King: King Me after the fifth Twine Peaks defense, then a task a week, his fight and a Mythic weapon", () => onSeason11(v1120, (session) => {
  const thursday = at("2026-12-03T00:00:00Z");
  refreshMythicStormKing(session, thursday);
  assert.deepEqual(heldOf(session, stormKingWeeklies), [], "not before King Me");
  grant(session, "Quest:outpostquest_t4_l5", 1);
  finish(session, "outpostquest_t4_l5");
  finish(session, "stw_stormkinghard_kingme");
  assert.ok(findQuestItem(profileOf(session), firstTakedown));
  refreshMythicStormKing(session, at("2026-12-02T23:59:59Z"));
  const [before] = heldOf(session, stormKingWeeklies);
  refreshMythicStormKing(session, thursday);
  const [task, ...more] = heldOf(session, stormKingWeeklies);
  assert.deepEqual([task, more], [stormKingWeekly(thursday), []]);
  assert.notEqual(task, before, "another from Thursday");
  finish(session, task);
  assert.ok(findQuestItem(profileOf(session), weeklyShowdown));
  finish(session, weeklyShowdown);
  refreshMythicStormKing(session, at("2026-12-09T12:00:00Z"));
  assert.equal(profileOf(session).items[findQuestItem(profileOf(session), weeklyShowdown)]?.attributes.quest_state ?? "Claimed", "Claimed", "once a week");
  refreshMythicStormKing(session, at("2026-12-10T00:00:00Z"));
  assert.deepEqual([heldOf(session, stormKingWeeklies).length, heldOf(session, [weeklyShowdown]).length], [1, 0]);
  grantItemCacheRewards(session, ["WorldItem:cache_stormking_ur_pickup"]);
  assert.equal(quantityOf(session, "CardPack:cardpack_cache_schematic_stormking_ur"), 1);
  const won = new Set(Array.from({ length: 200 }, () => rollContents("CardPack:cardpack_cache_schematic_stormking_ur").map(({ templateId }) => templateId).join()));
  assert.equal(won.size, 5);
  for (const id of won) assert.match(id, /^Schematic:sid_[a-z_]+_stormking_sr_ore_t01$/);
}));

test("Twine Peaks on 11.20: 140 power zones with a Mega Alert, and the Mythic fight for who holds its quest; 11.11's is as it was", () => {
  const rows = (build) => onSeason11(build, () => {
    const world = worldInfo(at("2019-11-21T12:00:00Z"));
    return theaterOf(world, "D9A801C5444D1C74D1B7DAB5C7C12C5B");
  });
  const now = rows(v1120);
  const before = rows(v1111);
  const rowsOf = ({ missions }, pattern) => missions.filter(({ missionDifficultyInfo }) => pattern.test(missionDifficultyInfo.rowName));
  assert.equal(rowsOf(before, /Endgame|Zone10/).length, 0);
  assert.equal(rowsOf(now, /^Theater_Endgame_Zone5$/).length, 8);
  const [group] = rowsOf(now, /^Theater_Endgame_Group_Zone5$/);
  assert.ok(now.alerts.some(({ tileIndex, categoryName }) => tileIndex === group.tileIndex && categoryName === "MegaAlertCategory"));
  const fights = rowsOf(now, /^Theater_Nightmare_Zone10_Dudebro$/).map(({ tileIndex }) => now.tiles[tileIndex]);
  assert.deepEqual(fights.map(({ requirements }) => requirements.activeQuestDefinition.split(".").pop()).sort(), ["STW_StormKingHard_FirstTakedown", "STW_StormKingHard_Weekly_Showdown"]);
  for (const mission of rowsOf(now, /Endgame|Zone10/)) assert.ok(mission.missionRewards.items.length >= 2);
  const untouched = ({ missions }) => rowsOf({ missions }, /^Theater_Nightmare_(Group_)?Zone\d$/).map(({ tileIndex, missionGenerator }) => [tileIndex, missionGenerator]);
  assert.deepEqual(untouched(now), untouched(before));
});

test("The Battle Breakers quests pay their heroes' tokens, and Razor once both are done; not on 11.11", () => {
  onSeason11(v1120, (session) => {
    for (const questId of battleBreakersQuests) grant(session, `Quest:${questId}`, 1);
    assert.deepEqual(rollContents("CardPack:cardpack_battlebreakers_jesshero"), [{ templateId: "Token:battlebreakers_reward_jesshero", quantity: 1 }]);
    finish(session, "bbpromoquest_2019_reactive_kylecabinet");
    settleBattleBreakers(session);
    assert.equal(quantityOf(session, "Hero:hid_ninja_028_razor_sr_t01"), 0);
    finish(session, "bbpromoquest_2019_reactive_jesscabinet");
    settleBattleBreakers(session);
    settleBattleBreakers(session);
    assert.equal(quantityOf(session, "Hero:hid_ninja_028_razor_sr_t01"), 1);
  });
  onSeason11(v1111, (session) => {
    settleBattleBreakers(session);
    assert.equal(profileOf(session).coreRazorGiven, undefined);
  });
});

test("Kurohomura comes for the same two quests from 19 December 2019: at once on 11.40, by the season's day on 11.30, once each", () => {
  const kurohomura = "Hero:hid_outlander_033_kurohomura_sr_t01";
  const heroes = (build, start) => onSeason11(build, (session) => {
    for (const questId of battleBreakersQuests) grant(session, `Quest:${questId}`, 1);
    for (const questId of battleBreakersQuests.slice(1)) finish(session, questId);
    settleBattleBreakers(session);
    settleBattleBreakers(session);
    return ["Hero:hid_ninja_028_razor_sr_t01", kurohomura].map((hero) => quantityOf(session, hero));
  }, start);
  const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  assert.deepEqual(heroes("11039906", daysAgo(0)), [1, 1]);
  assert.deepEqual(heroes("10708866", daysAgo(10)), [1, 0]);
  assert.deepEqual(heroes("10708866", daysAgo(66)), [1, 1]);
  assert.deepEqual(heroes(v1120, daysAgo(66)), [1, 0], "11.20's data doesn't have him");
});

test("11.20's Weekly Store has Dirge Song to 28 November 2019; the Fortnitemares Llama leaves it and the quests' Black Metal out", () => {
  const store = (iso) => onSeason11(v1120, () => Object.values(eventStoreOffers(at(iso))).flat().map(({ templateId, itemGrants }) => templateId ?? itemGrants[0].templateId));
  const dirgeSong = "Schematic:sid_pistol_singleburst_blackmetal_sr_ore_t01";
  for (const [iso, sold] of [["2019-11-20T12:00:00Z", true], ["2019-11-27T23:59:00Z", true], ["2019-11-28T00:00:00Z", false]]) assert.equal(store(iso).includes(dirgeSong), sold, iso);
  onSeason11(v1120, () => {
    for (let roll = 0; roll < 60; roll++) {
      const items = rollContents("CardPack:cardpack_event_2019_season11").slice(-2).map(({ templateId }) => templateId.toLowerCase());
      assert.equal(items.some((id) => /sid_(edged_(sword|axe|scythe)|pistol_singleburst)_blackmetal/.test(id)), false);
    }
  });
});

test("11.20's collection book has every special page of its data, the Storm King's weapons and Battle Breakers' heroes among them", () => {
  const pages = (build) => onSeason11(build, () => eventBookPages());
  const now = pages(v1120);
  for (const id of ["PageSpecial_StormKing_Weapons", "PageSpecial_StormKing_Weapons_Crystal", "PageSpecial_BlackMetal_Weapons", "PagePromo_Heroes_BBPromo"]) assert.ok(now.includes(id), id);
  assert.equal(new Set(now).size, now.length);
  assert.equal(pages(v1111).some((id) => /StormKing|BBPromo/i.test(id)), false, "11.11's data has neither");
});

test("Every profile on 11.20 has the explosive ammo schematic its launchers need, on 11.11 none", () => {
  const ammo = (build) => onSeason11(build, (session) => quantityOf(session, "Schematic:ammo_explosive"));
  assert.deepEqual([v1111, v1120].map(ammo), [0, 1]);
});

test("SetHeroCosmeticVariants keeps a Save the World hero's styles, and refuses what isn't a hero or a style", () => onSeason11(v1120, (session) => {
  const [{ itemId }] = grant(session, "Hero:hid_commando_033_halloweenquestsoldier_sr_t01", 1);
  const style = { channel: "Material", active: "Mat2", owned: ["Mat1", "Mat2"] };
  setHeroCosmeticVariants({ session, req: { body: { heroItem: itemId, outfitVariants: [style], backblingVariants: [] } } });
  const { attributes } = profileOf(session).items[itemId];
  assert.deepEqual([attributes.outfitvariants, attributes.backblingvariants], [[style], []]);
  assert.throws(() => setHeroCosmeticVariants({ session, req: { body: { heroItem: "nope" } } }), /No hero/);
  assert.throws(() => setHeroCosmeticVariants({ session, req: { body: { heroItem: itemId, outfitVariants: [{ channel: 1 }] } } }), /list of styles/);
}));
