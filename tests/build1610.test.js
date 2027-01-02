import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { tableUpdateHotfixLine } from "../src/events/contentupdates.js";
import { adventureVentureFlag, blockbuster2021, configureEvents, dungeonsSpring2021, isEventActive, yarrr2021 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { hasLtm, ltmFrontEndPlaylists, ltmOn } from "../src/events/ltms.js";
import { fortifiedStates, movingCirclesStates, springBreakoutStates, update1610Rows, update1610Tables } from "../src/events/update1610.js";
import { zeroCrisisRuntimeOptions } from "../src/events/zerocrisis.js";
import { athenaChallengeBundles, athenaCosmetics, athenaObjectiveStat, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { createdPlotType } from "../src/profiles/creative.js";
import { challengeWeekCount } from "../src/profiles/challenges.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { crewSetNow } from "../src/store/crewsets.js";
import { eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { worldInfo } from "../src/world/theaters.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 16.10 (CL-15913292, Update v16.10, 30 March 2021).
const v1610 = "15913292";
const v1600 = "15685441";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const userAgent = `Fortnite/++Fortnite+Release-16.10-CL-${v1610} Windows/10.0.19041.1.256.64bit`;
const season = { mode: "auto", seasonStarts: { 15: "2020-12-02", 16: "2021-03-16" } };
const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);

test("16.10 is known, with its own game data and its first launch's finale", () => {
  assert.equal(versionOf(v1610), "16.10");
  assert.equal(new Date(releasedOn(v1610)).toISOString().slice(0, 10), "2021-03-30");
  inBuild(v1610, () => {
    assert.equal(dataBuild(v1610), v1610);
    assert.equal(athenaSeason().seasonNumber, 16);
    assert.equal(challengeWeekCount(), 4);
    assert.ok(athenaCosmetics()["AthenaPickaxe:pickaxe_id_579_wickedduckmale1h"]);
    assert.ok(athenaChallengeBundles().questbundle_s16_tower_01);
  });
  assert.ok(zeroCrisisRuntimeOptions(v1610, {}).includes("ForcedIntroName=Yogurt"));
  assert.equal(ltmFrontEndPlaylists(v1610, {}).find(({ name }) => name === "Playlist_Yogurt").enabled, true);
  assert.ok(!createdPlotType("CreativePlot:flatgrid_giant_betathermometerv2", v1610));
});

test("16.10's events by their dates", () => withEvents(season, () => {
  const on = (iso) => [springBreakoutStates, movingCirclesStates, fortifiedStates].map((states) => flagsOf(states(at(iso), v1610)).length);
  assert.deepEqual(on("2021-03-31T12:00:00Z"), [0, 1, 0]);
  assert.deepEqual(on("2021-04-03T20:00:00Z"), [1, 1, 1]);
  assert.deepEqual(on("2021-04-08T12:00:00Z"), [0, 0, 2]);
  assert.deepEqual(on("2021-05-01T12:00:00Z"), [0, 0, 3]);
  assert.deepEqual([springBreakoutStates, movingCirclesStates, fortifiedStates].map((states) => states(at("2021-04-03T20:00:00Z"), v1600).length), [0, 0, 0]);
  // Week 3 asks for the Bouncy Eggs, which 16.10 has.
  assert.ok(legendaryQuestFlagsNow(at("2021-04-03T12:00:00Z"), v1610).includes("EventFlag.LTQ_S16_Legendary_Week_03"));
  const days = (iso, build = v1610) => inBuild(build, () => eventDaysOf("EventFlag.Event_Spire_Challenges", at(iso)));
  assert.deepEqual([days("2021-03-30T12:00:00Z"), days("2021-04-05T12:00:00Z"), days("2021-05-20T12:00:00Z")], [14, 20, 27]);
  assert.equal(days("2021-03-30T12:00:00Z", v1600), null);
}));

test("the rows those events need, on 16.10 alone", () => withEvents(season, () => {
  const rows = (iso, build = v1610) => new Map(update1610Rows(build, at(iso)).map(({ row, column, value }) => [`${row}:${column}`, value]));
  const both = rows("2021-04-03T20:00:00Z");
  assert.equal(both.get("Default.Lager.Event.Tandem.WickedDuck.Enabled:0"), 1);
  assert.ok(both.get("Loot_AthenaFloorLoot_09:Weight") > 0);
  assert.deepEqual(["Loot_ForagedItem_HopDrops_01", "Loot_ForagedItem_HopDrops_02", "Loot_GatheredItem_ShieldHops_01"].map((row) => both.get(`${row}:Weight`)), [0, 1, 1]);
  assert.deepEqual([7, 8, 9].map((circle) => both.get(`Default.SafeZone.ForceDistanceMin:${circle}`)), [0, 5625, 10000]);
  assert.ok(!rows("2021-03-31T12:00:00Z").has("Loot_AthenaFloorLoot_09:Weight"));
  assert.deepEqual([...rows("2021-04-20T12:00:00Z").keys()], ["WorldList.AthenaConsumables.02:Weight", "WorldList.AthenaConsumables.02:Count", "WorldList.AthenaConsumables.04:Weight", "WorldList.AthenaConsumables.04:Count"]);
  assert.equal(rows("2021-04-03T20:00:00Z", v1600).size, 0);
}));

test("crafting costs go by the weapon's rarity on 16.10 alone, in a line the build reads", () => {
  const [{ table, rows }] = update1610Tables(v1610);
  const counts = (name) => rows.find(({ Name }) => Name === name).RequiredIngredients.map(({ Count }) => Count);
  assert.equal(rows.length, 36);
  assert.deepEqual(["UCBoneSMGFormula", "RLegacySMGFormula", "VRBoneShotgunFormula", "VRLegacyPistolFormula", "BoneBowFormula", "HuntersCloakFormula", "ClusterbombBowFormula"].map(counts),
    [[2, 1], [4, 1], [6, 1], [6, 1], [4, 1], [1, 2], [6, 1]]);
  assert.match(tableUpdateHotfixLine(table, rows), /^\+DataTable=\/PrimalGameplay\/DataTables\/CraftingFormulas\.CraftingFormulas;TableUpdate;"/);
  assert.deepEqual([update1610Tables(v1600), update1610Tables("16042441")], [[], []]);
});

test("16.10's modes are off until a host turns them on, and have their tiles", () => {
  for (const [id, name] of [["bodyguardDuosSeason16", "Playlist_Bodyguard_Duos"], ["floorIsLavaSoloSeason16", "Playlist_Melt_Solo"], ["shockwaveTriosSeason16", "Playlist_PhosphorusWipeout_Trios"],
    ["creativeLtmPRO2", "Playlist_Creative_LTM_PRO2"]]) {
    assert.deepEqual([hasLtm(id, v1610), hasLtm(id, v1600), ltmOn(id, v1610, {}), ltmOn(id, v1610, { matchmakingModes: { [id]: true }, creativeLtmIslands: { [name]: ["1111-2222-3333"] } })], [true, false, false, true], id);
    const tile = epicPlaylistImageOf(name, v1610).split("/").at(-1);
    assert.ok(fs.existsSync(new URL(`../src/services/content/playlist-images/${tile}`, import.meta.url)), tile);
  }
});

test("Save the World: Scurvy Shoals with Yarrr! and Blockbuster, and the bunnies in the Event Store", () => {
  const on = (day, build = v1610) => {
    configureItemShop({ mode: "fnbr", seasonStarts: { 16: "2021-03-16" } });
    mock.timers.enable({ apis: ["Date"], now: Date.parse(day) });
    try {
      return inBuild(build, () => ({ events: [adventureVentureFlag, yarrr2021, blockbuster2021, dungeonsSpring2021].map((flag) => isEventActive(flag)),
        bunny: eventStoreOffers()[eventStorefront].some(({ templateId }) => templateId.toLowerCase() === "hero:hid_commando_011_m_easter_sr_t01") }));
    } finally { mock.timers.reset(); configureItemShop(null); }
  };
  const april = on("2021-04-12T12:00:00Z");
  assert.deepEqual(april.events, [true, true, true, true], "Scurvy Shoals, Yarrr!, Blockbuster, the Dungeons");
  assert.deepEqual([on("2021-03-31T12:00:00Z").bunny, april.bunny], [false, true]);
  assert.deepEqual(on("2021-04-12T12:00:00Z", v1600).events, [false, false, false, false]);
});

test("Yarrr!'s and Blockbuster's landmark missions are on the map, for their quests' holders", () => inBuild(v1610, () => {
  const placed = worldInfo(at("2021-04-12T12:00:00Z")).theaters.flatMap(({ tiles }) => tiles).filter(({ requirements }) => requirements?.activeQuestDefinition)
    .map(({ requirements, missionWeightOverrides }) => [requirements.activeQuestDefinition.split(".").pop().toLowerCase(), missionWeightOverrides?.[0].missionGenerator.split(".").pop()]);
  for (const [quest, generator] of [["piratequest_2019_landmark_island", "MissionGen_Yarrr_Island_C"], ["piratequest_2019_landmark_walktheplank", "MissionGen_Yarrr_WalkthePlank_C"],
    ["blockbusterquest_2018_landmark_comet", "MissionGen_StC_BlockBuster_Landmark_C"], ["blockbusterquest_2018_landmark_suit", "MissionGen_TestTheSuit_BlockBuster_Landmark_C"],
    ["blockbusterquest_2018_landmark_meteor", "MissionGen_DtM_BlockBuster_Landmark_C"]]) {
    assert.ok(placed.filter(([id, mission]) => id === quest && mission === generator).length >= 3, quest);
  }
}));

test("April's Crew set has its loading screen on 16.10 alone", () => withEvents(season, () => {
  const set = (build) => inBuild(build, () => crewSetNow(at("2021-04-02T12:00:00Z")));
  assert.deepEqual([set(v1600)?.month, set(v1610)?.month], ["2021-04", "2021-04"]);
  for (const [build, held] of [[v1600, false], [v1610, true]]) inBuild(build, () => assert.equal(Boolean(athenaCosmetics()["AthenaLoadingScreen:lsid_290_aprilsubs"]), held));
}));

const clientOf = (backend, { token, accountId }) => {
  const request = async (method, path, body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    return send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
      ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
  };
  return { request, mcp: (command, profile, body = {}, side = "client") => request("POST", `/fortnite/api/game/v2/profile/${accountId}/${side}/${command}?profileId=${profile}&rvn=-1`, body) };
};

test("a 16.10 client logs in, and the Spire quests go from their day's lock to the last one of the build", async () => {
  const backend = await startBackend();
  try {
    const login = await userLogin(backend.port, "Player1610");
    const { request, mcp } = clientOf(backend, login);
    for (const path of [`/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-16.10-CL-${v1610}-Windows`)}`, "/fortnite/api/calendar/v1/timeline",
      "/fortnite/api/storefront/v2/catalog", "/content/api/pages/fortnite-game"]) assert.equal((await request("GET", path)).status, 200, path);
    for (const [command, profile] of [["QueryProfile", "common_core"], ["ClientQuestLogin", "campaign"], ["QueryProfile", "creative"], ["QueryProfile", "theater0"]]) {
      assert.equal((await mcp(command, profile)).status, 200, `${command} ${profile}`);
    }
    const items = async () => Object.values((await mcp("ClientQuestLogin", "athena")).body.profileChanges[0].profile.items);
    const stateOf = (held, id) => held.find(({ templateId }) => templateId.toLowerCase() === `quest:${id}`)?.attributes.quest_state;
    const first = await items();
    assert.deepEqual([stateOf(first, "quest_s16_tower_q01"), stateOf(first, "quest_s16_tower_q02"), stateOf(first, "quest_s16_tower_q11")], ["Claimed", "Active", undefined]);

    // The characters' quests come with the gameserver's report: each pays its token and bundle once.
    const server = clientOf(backend, { ...login, token: await dedicatedServerToken(backend.port) });
    const report = async (granted) => {
      const sent = await server.mcp("EndBattleRoyaleGameV2", "athena", { advance: [],
        grantedTransientQuests: granted.map(([id, ...done]) => ({ templateId: `Quest:quest_s16_tower_${id}`, objectives: done.map((number) => ({ statName: `quest_s16_tower_${id}_obj${number}`, count: 1 })) })) }, "dedicated_server");
      assert.equal(sent.status, 200, JSON.stringify(sent.body));
    };
    const quantityOf = (held, id) => held.find(({ templateId }) => templateId.toLowerCase() === id)?.quantity ?? 0;
    await report([["q04", 0, 1, 2], ["q05", 0], ["q07pre"]]);
    let held = await items();
    assert.deepEqual(["q04", "q05"].map((id) => quantityOf(held, `token:athena_s16_tower_token_${id}`)), [0, 1], "q04 needs four of its six");
    assert.deepEqual([stateOf(held, "quest_s16_tower_q05"), stateOf(held, "quest_s16_tower_q07pre")], [undefined, "Active"]);
    await report([["q04", 0, 1, 2, 3], ["q05", 0], ["q07pre"]]);
    held = await items();
    assert.deepEqual(["q04", "q05"].map((id) => quantityOf(held, `token:athena_s16_tower_token_${id}`)), [1, 1]);
    assert.equal(held.filter(({ templateId }) => templateId.toLowerCase() === "quest:quest_s16_tower_q07pre").length, 1);
  } finally { await backend.close(); }
});

test("the Spire quests' data: characters' quests pay a mark each, and 7pre and 9pre count finished quests", () => inBuild(v1610, () => {
  const marked = Object.keys(athenaChallengeBundles()).length && ["quest_s16_tower_q04", "quest_s16_tower_q05", "quest_s16_tower_q10"];
  for (const id of marked) assert.ok(getAthenaQuest(id)?.rewards.some(({ templateId }) => /^Token:/i.test(templateId)), id);
  for (const id of ["quest_s16_tower_q07pre", "quest_s16_tower_q09pre"]) {
    for (const { stat } of getAthenaQuest(id).objectives) assert.equal(athenaObjectiveStat(stat).type, "Acquire");
  }
}));
