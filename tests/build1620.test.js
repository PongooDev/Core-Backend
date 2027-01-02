import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { adventureVentureFlag, blockbuster2021, configureEvents, dungeonsSpring2021, isEventActive, roboRayFlag, yarrr2021 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { hasLtm, ltmFrontEndPlaylists, ltmOn } from "../src/events/ltms.js";
import { fortifiedStates, movingCirclesStates, springBreakoutStates, update1610Rows, update1610Tables } from "../src/events/update1610.js";
import { update1620Rows, weaponHotfixStates } from "../src/events/update1620.js";
import { zeroCrisisRuntimeOptions } from "../src/events/zerocrisis.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { challengeWeekCount } from "../src/profiles/challenges.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 16.20 (CL-15987165, Update v16.20, 13 April 2021).
const v1620 = "15987165";
const v1610 = "15913292";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const userAgent = `Fortnite/++Fortnite+Release-16.20-CL-${v1620} Windows/10.0.19041.1.256.64bit`;
const season = { mode: "auto", seasonStarts: { 16: "2021-03-16" } };
const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
const onDay = (day, run, build = v1620) => {
  configureItemShop({ mode: "fnbr", seasonStarts: { 16: "2021-03-16" } });
  mock.timers.enable({ apis: ["Date"], now: Date.parse(day) });
  try { return inBuild(build, run); } finally { mock.timers.reset(); configureItemShop(null); }
};

test("16.20 is known, with its own game data, the Battle Pass and its first launch's finale", () => {
  assert.equal(versionOf(v1620), "16.20");
  assert.equal(new Date(releasedOn(v1620)).toISOString().slice(0, 10), "2021-04-13");
  const passOf = (build) => inBuild(build, () => athenaSeason());
  assert.equal(dataBuild(v1620), v1620);
  assert.deepEqual([passOf(v1620).seasonNumber, passOf(v1620).numBookLevels, passOf(v1620).numSeasonLevels], [16, 100, 1000]);
  // Its Battle Pass is on an object of its own in the paks; what it gives is 16.10's.
  for (const part of ["bookLevels", "bookFreeRewards", "bookPaidRewards", "seasonRewards", "battlePassOfferId", "grantsToEveryone"]) assert.deepEqual(passOf(v1620)[part], passOf(v1610)[part], part);
  inBuild(v1620, () => {
    assert.equal(challengeWeekCount(), 6);
    assert.ok(Object.keys(athenaCosmetics()).some((id) => /^AthenaCharacter:cid_a_062_.*alchemy/i.test(id)), "Aloy");
  });
  assert.ok(zeroCrisisRuntimeOptions(v1620, {}).includes("ForcedIntroName=Yogurt"));
  assert.equal(ltmFrontEndPlaylists(v1620, {}).find(({ name }) => name === "Playlist_Yogurt").enabled, true);
});

test("16.10's events go on by their dates, and the Spire quests and Legendary Quests take their next steps", () => withEvents(season, () => {
  const on = (iso) => [springBreakoutStates, movingCirclesStates, fortifiedStates].map((states) => flagsOf(states(at(iso), v1620)).length);
  for (const iso of ["2021-04-03T20:00:00Z", "2021-04-13T12:00:00Z", "2021-05-01T12:00:00Z"]) {
    assert.deepEqual(on(iso), [springBreakoutStates, movingCirclesStates, fortifiedStates].map((states) => flagsOf(states(at(iso), v1610)).length), iso);
  }
  const days = (iso) => inBuild(v1620, () => eventDaysOf("EventFlag.Event_Spire_Challenges", at(iso)));
  assert.ok(days("2021-04-14T18:00:00Z") >= 28 && days("2021-05-30T12:00:00Z") === 41, `${days("2021-04-14T18:00:00Z")}`);
  const week = (iso, build = v1620) => legendaryQuestFlagsNow(at(iso), build).filter((flag) => /LTQ_S16_Legendary_Week/.test(flag)).map((flag) => flag.slice(-2));
  assert.deepEqual([week("2021-04-10T12:00:00Z"), week("2021-04-16T12:00:00Z"), week("2021-04-23T12:00:00Z"), week("2021-04-30T12:00:00Z")], [["04"], ["05"], ["06"], []]);
  assert.deepEqual(week("2021-04-16T12:00:00Z", v1610), []);
}));

test("the Egg Launcher comes beside the Recycler on 16.20, and crafting still costs by rarity", () => withEvents(season, () => {
  const rows = (iso, build = v1620) => new Map(update1610Rows(build, at(iso)).map(({ row, column, value }) => [`${row}:${column}`, value]));
  const spring = rows("2021-04-03T20:00:00Z");
  assert.deepEqual([spring.get("Loot_AthenaFloorLoot_09:Weight"), spring.get("Loot_AthenaTreasure_07:Weight")], [0.25, 0.07]);
  assert.deepEqual([...rows("2021-04-20T12:00:00Z").keys()], [], "bones and parts lie on the ground in its own files");
  // Team Up!'s fourteen formulas are new and keep their own costs.
  const costs = (build, own) => Object.fromEntries(update1610Tables(build)[0].rows.filter(({ Name }) => /_LeadAlloy$/.test(Name) === own).map(({ Name, RequiredIngredients }) => [Name, RequiredIngredients.map(({ Count }) => Count)]));
  assert.deepEqual(costs(v1620, false), costs(v1610, false));
  assert.equal(Object.keys(costs(v1620, true)).length, 14);
}));

test("the hotfix of 15 April 2021 is on from that day, and with the events off", () => {
  const rows = (iso, build = v1620, config = season) => withEvents(config, () => new Map(update1620Rows(build, at(iso)).map(({ row, column, value }) => [`${row}:${column}`, value])));
  assert.equal(rows("2021-04-14T12:00:00Z").size, 0);
  const after = rows("2021-04-15T20:00:00Z");
  assert.deepEqual(["UC", "R", "VR", "SR"].map((rarity) => after.get(`Pistol_Bone_Athena_${rarity}_Ore_T03:DmgPB`)), [36, 38, 40, 42]);
  assert.deepEqual([after.get("Pistol_Bone_Athena_R_Ore_T03:FiringRate"), after.get("SMG_Scrap_Athena_C_Ore_T03:FiringRate"), after.get("Bow_Shock_Athena_SR_Ore_T03:DamageZone_Critical")], [1.5, 10, 2.5]);
  // 16.30's paks have these (CL-16163563): the parts doubled by weight, a faster full draw, the loot's Submachine Gun under Pistol_Light_PDW, less spread a shot.
  assert.deepEqual(["02:Weight", "04:Weight", "02:Count"].map((key) => after.get(`WorldList.AthenaConsumables.${key}`)), [0.22, 0.42, undefined]);
  assert.deepEqual(["0.6", "0.8", "1"].map((draw) => after.get(`Default.Bow.ArrowSpeed.Generic:${draw}`)), [undefined, 35000, 70000]);
  assert.deepEqual(["FiringRate", "ReloadTime", "HeatX1"].map((column) => after.get(`Pistol_Light_PDW_Athena_R_Ore_T03:${column}`)), [11, 2.1, 2.625]);
  assert.ok(![...after.keys()].some((key) => key.startsWith("Pistol_AutoHeavyPDW")));
  assert.deepEqual(["Assault_Scrap_Auto_Athena_C_Ore_T03:HeatX1", "Pistol_Scrap_Athena_UC_Ore_T03:HeatY1", "SMG_Scrap_Athena_R_Ore_T03:CoolY3"].map((key) => after.get(key)), [2.565, 11.475, 3.84]);
  assert.deepEqual([after.get("SMG_Bone_Athena_SR_Ore_T03:DmgLong"), after.get("Default.Junkgun.Projectile.MaxSpeed:0")], [9.9, 4500]);
  const sent = withEvents(season, () => update1620Rows(v1620, at("2021-04-15T20:00:00Z"))).map(({ table, row, column }) => `${table}:${row}:${column}`);
  assert.equal(new Set(sent).size, sent.length, "no value twice");
  assert.equal(rows("2021-05-20T12:00:00Z").size, after.size);
  assert.equal(rows("2021-04-20T12:00:00Z", v1610).size, 0);
  assert.equal(rows("2021-04-14T12:00:00Z", v1620, { ...season, mode: "off" }).size, after.size);
  withEvents(season, () => assert.deepEqual(flagsOf(weaponHotfixStates(at("2021-04-16T12:00:00Z"), v1620)), ["WeaponHotfix20210415"]));
});

test("16.20's modes: Team Up! on its days, Comeback and Arsenal by the host, 16.10's that left are gone", () => {
  assert.deepEqual([hasLtm("teamUpAloyLara", v1620), hasLtm("teamUpAloyLara", v1610)], [true, false]);
  assert.deepEqual(["2021-04-16T14:00:00Z", "2021-04-24T12:00:00Z", "2021-04-26T12:00:00Z"].map((day) => onDay(day, () => ltmOn("teamUpAloyLara", v1620, { ltmOriginalDates: true }))), [false, true, false]);
  assert.equal(ltmOn("teamUpAloyLara", v1620, {}), true);
  for (const [id, name] of [["comebackSquadsSeason16", "Playlist_Rebirth_Squads"], ["arsenalSeason16", "Playlist_Gungame_Reverse"], ["creativeLtmLockdownHorde", "Playlist_Creative_LTM_LockdownHorde"]]) {
    assert.deepEqual([hasLtm(id, v1620), hasLtm(id, v1610), ltmOn(id, v1620, {}), ltmOn(id, v1620, { matchmakingModes: { [id]: true }, creativeLtmIslands: { [name]: ["1111-2222-3333"] } })], [true, false, false, true], id);
  }
  for (const name of ["Playlist_LeadAlloy_Duos", "Playlist_Rebirth_Solo", "Playlist_Gungame_Reverse", "Playlist_Creative_LTM_TheHoleFFA"]) {
    const tile = epicPlaylistImageOf(name, v1620).split("/").at(-1);
    assert.ok(fs.existsSync(new URL(`../src/services/content/playlist-images/${tile}`, import.meta.url)), tile);
  }
  for (const id of ["bodyguardDuosSeason16", "floorIsLavaSoloSeason16", "shockwaveTriosSeason16", "ragsToRichesSolo"]) assert.deepEqual([hasLtm(id, v1610), hasLtm(id, v1620)], [true, false], id);
  assert.ok(buildPlaylists[v1610].Playlist_Melt_Solo && !buildPlaylists[v1620].Playlist_Melt_Solo);
  assert.deepEqual(buildPlaylists[v1620].Playlist_LeadAlloy_Duos, [34, 100, 2, 2]);
});

test("Save the World: Robo-Ray's quests beside Scurvy Shoals, and Easter's last items in the Event Store", () => {
  const sold = () => eventStoreOffers()[eventStorefront].map(({ templateId }) => templateId.toLowerCase());
  const april = onDay("2021-04-19T12:00:00Z", () => ({ quests: eventQuests(), events: [adventureVentureFlag, yarrr2021, blockbuster2021, dungeonsSpring2021, roboRayFlag].map((flag) => isEventActive(flag)), sold: sold() }));
  assert.deepEqual(april.events, [true, true, true, true, true]);
  assert.ok(april.quests.includes("bot_fetch_quest_a1") && !april.quests.includes("bot_fetch_quest_a2"));
  assert.ok(!onDay("2021-04-19T12:00:00Z", () => eventQuests(), v1610).includes("bot_fetch_quest_a1"));
  const easter = ["hero:hid_ninja_027_bunnyninja_sr_t01", "schematic:sid_launcher_grenade_easter_sr_ore_t01", "hero:hid_commando_028_bunnybrawler_sr_t01"];
  const days = ["2021-04-16T12:00:00Z", "2021-04-19T12:00:00Z", "2021-04-26T12:00:00Z"].map((day) => onDay(day, () => easter.filter((id) => sold().includes(id)).length));
  assert.deepEqual(days, [0, 2, 3]);
});

const clientOf = (backend, { token, accountId }) => {
  const request = async (method, path, body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    return send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
      ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
  };
  return { request, mcp: (command, profile, body = {}, side = "client") => request("POST", `/fortnite/api/game/v2/profile/${accountId}/${side}/${command}?profileId=${profile}&rvn=-1`, body) };
};

test("a 16.20 client logs in on a fresh backend, and the Spire quests 11 to 16 go on from 16.10's", async () => {
  const backend = await startBackend();
  try {
    const login = await userLogin(backend.port, "Player1620");
    const { request, mcp } = clientOf(backend, login);
    for (const path of [`/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-16.20-CL-${v1620}-Windows`)}`, "/fortnite/api/calendar/v1/timeline",
      "/fortnite/api/storefront/v2/catalog", "/content/api/pages/fortnite-game", "/fortnite/api/game/v2/world/info"]) assert.equal((await request("GET", path)).status, 200, path);
    for (const [command, profile] of [["QueryProfile", "common_core"], ["QueryProfile", "creative"], ["QueryProfile", "theater0"]]) {
      assert.equal((await mcp(command, profile)).status, 200, `${command} ${profile}`);
    }
    const itemsOf = async (profile) => Object.values((await mcp("ClientQuestLogin", profile)).body.profileChanges[0].profile.items);
    assert.ok((await itemsOf("campaign")).some(({ templateId }) => templateId.toLowerCase() === "quest:bot_fetch_quest_a1"));
    const held = await itemsOf("athena");
    assert.equal(held.find(({ templateId }) => templateId.toLowerCase() === "quest:quest_s16_tower_q01")?.attributes.quest_state, "Claimed");
    // The gameserver's reports: the tenth quest opens the next bundle, whose quests go on to the duel's, and the sixteenth pays its XP and the finale's bundle once.
    const server = clientOf(backend, { ...login, token: await dedicatedServerToken(backend.port) });
    const report = async (body) => {
      const sent = await server.mcp("EndBattleRoyaleGameV2", "athena", { advance: [], grantedTransientQuests: [], ...body }, "dedicated_server");
      assert.equal(sent.status, 200, JSON.stringify(sent.body));
    };
    const done = (id) => ({ templateId: `Quest:${id}`, objectives: inBuild(v1620, () => getAthenaQuest(id)).objectives.map(({ name, count }) => ({ statName: name, count })) });
    const has = (items, id) => items.some(({ templateId }) => templateId.toLowerCase() === id);
    await report({ grantedTransientQuests: [done("quest_s16_tower_q10")] });
    let items = await itemsOf("athena");
    assert.ok(has(items, "challengebundle:questbundle_s16_tower_01") && has(items, "quest:quest_s16_tower_q11"), "the second bundle, still there at the next login");
    await report({ advance: [{ statName: "quest_s16_tower_q13_obj0", count: 1, timestampOffset: 0 }] });
    items = await itemsOf("athena");
    assert.ok(has(items, "token:athena_s16_tower_token_q11") && has(items, "token:athena_s16_tower_token_q13") && has(items, "quest:quest_s16_tower_q14"), "11, 13, 14");
    await report({ grantedTransientQuests: [done("quest_s16_tower_q15"), done("quest_s16_tower_q16")] });
    items = await itemsOf("athena");
    assert.ok(has(items, "token:athena_s16_tower_token_q16") && has(items, "challengebundle:questbundle_s16_tower_02"), "the duel");
  } finally { await backend.close(); }
});

test("the Spire quests up to the duel are in its data, the finale's too", () => inBuild(v1620, () => {
  assert.ok(athenaChallengeBundles().questbundle_s16_tower_01);
  for (let number = 11; number <= 16; number++) assert.ok(getAthenaQuest(`quest_s16_tower_q${number}`), String(number));
}));
