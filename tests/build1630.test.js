import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { hiddenCreativeOptions, configureHiddenCreativeItems } from "../src/events/creativeinventory.js";
import { adventureVentureFlag, blockbuster2021, configureEvents, dungeonsSpring2021, isEventActive, roboRayFlag, yarrr2021 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { hasLtm, ltmFrontEndPlaylists, ltmOn, ltmTeamsOn } from "../src/events/ltms.js";
import { fortifiedStates, movingCirclesStates, springBreakoutStates, update1610Rows, update1610Tables } from "../src/events/update1610.js";
import { update1620Rows } from "../src/events/update1620.js";
import { update1630Rows } from "../src/events/update1630.js";
import { zeroCrisisRuntimeOptions } from "../src/events/zerocrisis.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { dataBuild } from "../src/gamedata/read.js";
import { challengeWeekCount } from "../src/profiles/challenges.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { season1620EventItems, season1630EventItems } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 16.30 (CL-16163563, Update v16.30, 27 April 2021).
const v1630 = "16163563";
const v1620 = "15987165";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const userAgent = `Fortnite/++Fortnite+Release-16.30-CL-${v1630} Windows/10.0.19041.1.256.64bit`;
const season = { mode: "auto", seasonStarts: { 16: "2021-03-16" } };
const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
const onDay = (day, run, build = v1630) => {
  configureItemShop({ mode: "fnbr", seasonStarts: { 16: "2021-03-16" } });
  mock.timers.enable({ apis: ["Date"], now: Date.parse(day) });
  try { return inBuild(build, run); } finally { mock.timers.reset(); configureItemShop(null); }
};

test("16.30 is known, with its own game data, ten weeks of quests and its first launch's finale", () => {
  assert.equal(versionOf(v1630), "16.30");
  assert.equal(new Date(releasedOn(v1630)).toISOString().slice(0, 10), "2021-04-27");
  assert.equal(dataBuild(v1630), v1630);
  const passOf = (build) => inBuild(build, () => athenaSeason());
  assert.deepEqual([passOf(v1630).seasonNumber, passOf(v1630).numBookLevels, passOf(v1630).numSeasonLevels], [16, 100, 1000]);
  for (const part of ["bookLevels", "bookFreeRewards", "bookPaidRewards", "seasonRewards", "battlePassOfferId", "grantsToEveryone"]) assert.deepEqual(passOf(v1630)[part], passOf(v1620)[part], part);
  inBuild(v1630, () => {
    assert.equal(challengeWeekCount(), 10);
    for (let week = 7; week <= 10; week++) assert.ok(athenaChallengeBundles()[`missionbundle_s16_week_${String(week).padStart(2, "0")}`].quests.length > 1, `week ${week}`);
    assert.ok(Object.keys(athenaCosmetics()).some((id) => /^AthenaCharacter:cid_a_078_/i.test(id)), "Neymar Jr");
  });
  assert.ok(zeroCrisisRuntimeOptions(v1630, {}).includes("ForcedIntroName=Yogurt"));
  const finale = { playlistTeams: { maxTeamCount: 48 }, playlistTeamsFrom: { build: Number(v1630), teams: { maxTeamCount: 1 } } };
  assert.deepEqual([ltmTeamsOn(finale, v1620).maxTeamCount, ltmTeamsOn(finale, v1630).maxTeamCount], [48, 1]);
  assert.equal(ltmFrontEndPlaylists(v1630, {}).find(({ name }) => name === "Playlist_Yogurt").enabled, true);
});

test("the Spire quests reach their finale and the Legendary Quests go on to Week 10", () => withEvents(season, () => {
  const days = (iso, build = v1630) => inBuild(build, () => eventDaysOf("EventFlag.Event_Spire_Challenges", at(iso)));
  assert.ok(days("2021-04-28T18:00:00Z") >= 42 && days("2021-06-20T12:00:00Z") <= 83);
  assert.equal(days("2021-05-30T12:00:00Z", v1620), 41);
  const week = (iso, build = v1630) => legendaryQuestFlagsNow(at(iso), build).filter((flag) => /LTQ_S16_Legendary_Week/.test(flag)).map((flag) => flag.slice(-2));
  assert.deepEqual(["2021-04-28", "2021-04-30", "2021-05-07", "2021-05-14", "2021-05-21", "2021-05-28"].map((day) => week(`${day}T12:00:00Z`)), [["06"], ["07"], ["08"], ["09"], ["10"], []]);
  assert.deepEqual(week("2021-04-30T12:00:00Z", v1620), []);
}));

test("what 16.30's own files have isn't sent again", () => withEvents(season, () => {
  assert.deepEqual(flagsOf(fortifiedStates(at("2021-05-01T12:00:00Z"), v1630)).sort(), ["FTF01", "FTF02", "FTF03"]);
  assert.deepEqual([springBreakoutStates, movingCirclesStates].map((states) => states(at("2021-04-03T20:00:00Z"), v1630)), [[], []]);
  assert.deepEqual([update1610Rows(v1630, at("2021-04-03T20:00:00Z")), update1620Rows(v1630, at("2021-04-28T20:00:00Z"))], [[], []]);
  const costs = (build) => Object.fromEntries(update1610Tables(build)[0].rows.filter(({ Name }) => !/_LeadAlloy$/.test(Name)).map(({ Name, RequiredIngredients }) => [Name, RequiredIngredients.map(({ Count }) => Count)]));
  assert.deepEqual(costs(v1630), costs(v1620));
}));

test("16.30's modes: The Floor Restores on its days, the ones that are back by the host, Team Up! gone", () => {
  for (const size of ["Solo", "Duos", "Squads"]) {
    const id = `floorRestores${size}`;
    assert.deepEqual([hasLtm(id, v1620), hasLtm(id, v1630), ltmOn(id, v1630, {})], [false, true, true], id);
    assert.deepEqual(["2021-04-29T14:00:00Z", "2021-05-01T12:00:00Z", "2021-05-04T12:00:00Z"].map((day) => onDay(day, () => ltmOn(id, v1630, { ltmOriginalDates: true }))), [false, true, false], id);
  }
  assert.deepEqual([hasLtm("teamUpAloyLara", v1620), hasLtm("teamUpAloyLara", v1630)], [true, false]);
  for (const id of ["groundGameTriosSeason16", "oneShotSoloSeason16", "fogOfWarSquadsSeason16", "mandosBountyTriosSeason16", "floorIsLavaSolo1630", "shockwaveTrios1630", "comebackSquadsSeason16"]) {
    assert.deepEqual([hasLtm(id, v1630), ltmOn(id, v1630, {}), ltmOn(id, v1630, { matchmakingModes: { [id]: true } })], [true, false, true], id);
  }
  for (const name of ["Playlist_Fluoride_Duos", "Playlist_Ground_Trios", "Playlist_Gungame_Reverse_Squads", "Playlist_Creative_LTM_FreakyFlights", "Playlist_Creative_LTM_GoCrazyArena"]) {
    const tile = epicPlaylistImageOf(name, v1630).split("/").at(-1);
    assert.ok(fs.existsSync(new URL(`../src/services/content/playlist-images/${tile}`, import.meta.url)), tile);
  }
  assert.deepEqual([buildPlaylists[v1630].Playlist_Fluoride_Solo, buildPlaylists[v1620].Playlist_Fluoride_Solo], [[56231, 100, 1, 1], undefined]);
});

test("Save the World goes on as on 16.20", () => {
  const on = (build) => onDay("2021-05-02T12:00:00Z", () => [adventureVentureFlag, yarrr2021, blockbuster2021, dungeonsSpring2021, roboRayFlag].map((flag) => isEventActive(flag)), build);
  assert.deepEqual([on(v1630), on(v1620)], [[true, true, true, true, true], [true, true, true, true, true]]);
});

test("Creative's hidden devices go by 16.30's own lines, and the Save Point is everyone's", () => {
  configureHiddenCreativeItems(true);
  try {
    const lines = hiddenCreativeOptions(v1630);
    assert.ok(lines.includes('-CreativeBetaPermissions=(PrimaryAssetId="Playset:PID_CP_Devices_MannequinStore",PermissionTagContainer=("Developer","Partner","DeviceMannequinStore"))'));
    assert.equal(new Set(lines).size, lines.length);
    assert.ok(!lines.some((line) => /SavePoint|Consumable:/i.test(line)));
  } finally { configureHiddenCreativeItems(false); }
});

test("a 16.30 client logs in on a fresh backend, and the Spire quests go on to Raz", async () => {
  const backend = await startBackend();
  try {
    const login = await userLogin(backend.port, "Player1630");
    const clientOf = (token) => {
      const request = async (method, path, body) => {
        const text = body === undefined ? undefined : JSON.stringify(body);
        return send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
          ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      };
      return { request, mcp: (command, profile, body = {}, side = "client") => request("POST", `/fortnite/api/game/v2/profile/${login.accountId}/${side}/${command}?profileId=${profile}&rvn=-1`, body) };
    };
    const { request, mcp } = clientOf(login.token);
    for (const path of [`/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-16.30-CL-${v1630}-Windows`)}`, "/fortnite/api/calendar/v1/timeline",
      "/fortnite/api/storefront/v2/catalog", "/content/api/pages/fortnite-game", "/fortnite/api/game/v2/world/info"]) assert.equal((await request("GET", path)).status, 200, path);
    // Its player surveys have other question types than 16.20's: Core's pages and the profile that keeps the answers hold none.
    for (const text of [JSON.stringify((await request("GET", "/content/api/pages/fortnite-game")).body), JSON.stringify((await mcp("QueryProfile", "common_core")).body)]) assert.ok(text.length > 1000 && !/survey/i.test(text));
    for (const profile of ["common_core", "creative", "theater0"]) assert.equal((await mcp("QueryProfile", profile)).status, 200, profile);
    const itemsOf = async (profile) => Object.values((await mcp("ClientQuestLogin", profile)).body.profileChanges[0].profile.items);
    await itemsOf("athena");
    const server = clientOf(await dedicatedServerToken(backend.port));
    const done = (id) => ({ templateId: `Quest:${id}`, objectives: inBuild(v1630, () => getAthenaQuest(id)).objectives.map(({ name, count }) => ({ statName: name, count })) });
    const has = (items, id) => items.some(({ templateId }) => templateId.toLowerCase() === id);
    const sent = await server.mcp("EndBattleRoyaleGameV2", "athena", { advance: [], grantedTransientQuests: [done("quest_s16_tower_q16")] }, "dedicated_server");
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const items = await itemsOf("athena");
    assert.ok(has(items, "challengebundle:questbundle_s16_tower_02"), "the finale's bundle");
    assert.ok(has(items, "quest:quest_s16_tower_q17"), "its first quest");
  } finally { await backend.close(); }
});

test("the hotfix of 3 May stays in, Wild Week 1 runs its week, and no other build has either", () => withEvents(season, () => {
  const rows = (iso, build = v1630) => update1630Rows(build, at(iso));
  const has = (list, row) => list.find((entry) => entry.row === row)?.value;
  assert.deepEqual(rows("2021-05-02T12:00:00Z"), []);
  const may = rows("2021-05-04T12:00:00Z");
  assert.deepEqual([has(may, "WorldList.AthenaLoot.Weapon.Shotgun.08"), has(may, "WorldList.AthenaLoot.Weapon.AssaultAuto.22"), has(may, "WorldList.MechanicalParts.Cars.01")], [0.4, 0.4, 0.15]);
  assert.equal(has(may, "WorldList.AthenaHighConsumables.67"), undefined, "no Flare Gun yet");
  const week = rows("2021-05-08T12:00:00Z");
  assert.deepEqual([has(week, "WorldList.AthenaHighConsumables.67"), has(week, "Curie_Fire"), week.length > may.length], [0.45, 15, true]);
  assert.equal(has(week, "WorldList.AthenaConsumables.57"), undefined, "competitive modes have no floor row of their own to keep it off");
  assert.deepEqual(rows("2021-05-14T12:00:00Z"), may);
  assert.deepEqual(rows("2021-05-08T12:00:00Z", v1620), []);
}));

test("the event store goes on with the Powder Keg and Buccaneer Ramirez", () => {
  const added = season1630EventItems.filter((item) => !season1620EventItems.includes(item));
  assert.equal(added.length, 2);
  inBuild(v1630, () => added.forEach((item) => assert.ok(getItem(item.templateId), item.templateId)));
});
