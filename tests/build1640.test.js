import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { configureHiddenCreativeItems, hiddenCreativeOptions } from "../src/events/creativeinventory.js";
import { adventureVentureFlag, blockbuster2021, configureEvents, dungeonsSpring2021, isEventActive, roboRayFlag, yarrr2021 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { configureLtms, creativeIslandLtms1640, hasLtm, ltmOn, ltms, ltmTeamsOn, playlistFirstWinRewards, sharedIdLtmOf } from "../src/events/ltms.js";
import { fortifiedStates, update1610Rows } from "../src/events/update1610.js";
import { update1630Rows } from "../src/events/update1630.js";
import { impossibleEscapeFlagsNow, impossibleEscapeStates, update1640Rows, wildWeek2States } from "../src/events/update1640.js";
import { athenaChallengeBundles, athenaCosmetics, athenaCreativeInventory, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin, awardVictory, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { challengeWeekCount } from "../src/profiles/challenges.js";
import { createdPlotType } from "../src/profiles/creative.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { epicBundles, configureItemShop } from "../src/store/itemshop.js";
import { sectionMetaInfo } from "../src/store/shopsections.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 16.40 (CL-16218553, Update v16.40, 11 May 2021).
const v1640 = "16218553";
const v1630 = "16163563";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-build1640-"));
  try { return run(createProfileStore(dir)); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
};
const userAgent = `Fortnite/++Fortnite+Release-16.40-CL-${v1640} Windows/10.0.19041.1.256.64bit`;
const season = { mode: "auto", seasonStarts: { 16: "2021-03-16" } };
const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
const onDay = (day, run, build = v1640) => {
  configureItemShop({ mode: "fnbr", seasonStarts: { 16: "2021-03-16" } });
  mock.timers.enable({ apis: ["Date"], now: Date.parse(day) });
  try { return inBuild(build, run); } finally { mock.timers.reset(); configureItemShop(null); }
};
const heldIds = (session) => Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());

test("16.40 is known, with its own game data and the season's twelve weeks", () => {
  assert.equal(versionOf(v1640), "16.40");
  assert.equal(new Date(releasedOn(v1640)).toISOString().slice(0, 10), "2021-05-11");
  assert.equal(dataBuild(v1640), v1640);
  const passOf = (build) => inBuild(build, () => athenaSeason());
  assert.deepEqual([passOf(v1640).seasonNumber, passOf(v1640).numBookLevels, passOf(v1640).numSeasonLevels], [16, 100, 1000]);
  for (const part of ["bookLevels", "bookFreeRewards", "seasonRewards", "battlePassOfferId", "grantsToEveryone"]) assert.deepEqual(passOf(v1640)[part], passOf(v1630)[part], part);
  inBuild(v1640, () => {
    assert.equal(challengeWeekCount(), 12);
    for (const week of [11, 12]) assert.ok(athenaChallengeBundles()[`missionbundle_s16_week_${week}`].quests.length > 1, `week ${week}`);
    for (const id of ["AthenaCharacter:cid_a_057_athena_commando_f_thegoldenskeleton", "AthenaGlider:umbrella_daybreak"]) assert.ok(athenaCosmetics()[id], id);
  });
});

test("the Legendary Quests go on to Week 12 and the Spire quests stay", () => withEvents(season, () => {
  const week = (iso, build = v1640) => legendaryQuestFlagsNow(at(iso), build).filter((flag) => /LTQ_S16_Legendary_Week/.test(flag)).map((flag) => flag.slice(-2));
  assert.deepEqual(["2021-05-12", "2021-05-14", "2021-05-21", "2021-05-28", "2021-06-04"].map((day) => week(`${day}T12:00:00Z`)), [["08"], ["09"], ["10"], ["11"], ["12"]]);
  assert.deepEqual(week("2021-05-28T12:00:00Z", v1630), []);
  const days = (iso) => inBuild(v1640, () => eventDaysOf("EventFlag.Event_Spire_Challenges", at(iso)));
  assert.ok(days("2021-05-12T18:00:00Z") >= 56 && days("2021-06-20T12:00:00Z") <= 83);
  assert.deepEqual(flagsOf(fortifiedStates(at("2021-05-20T12:00:00Z"), v1640)).sort(), ["FTF01", "FTF02", "FTF03"]);
  assert.deepEqual(update1610Rows(v1640, at("2021-04-03T20:00:00Z")), []);
  for (const card of ["spireQuests1610", "fortified1610", "wildWeek1_1630", "venturesAdventure", "roboRay"]) assert.equal(eventCard(card).ranges.at(-1)[1], Number(v1640), card);
}));

test("the tribute's quest comes to whoever has the Battle Pass, by the update or the purchase, once", () => withStore((store) => {
  const tribute = "quest:quest_s16_tribute_q01";
  const openOn = (build, account, run) => inBuild(build, () => {
    const session = openSession(store, account);
    setUpAthena(session);
    run?.(session);
    athenaQuestLogin(session);
    athenaQuestLogin(session);
    const held = heldIds(session).filter((id) => id === tribute).length;
    session.commit();
    return held;
  });
  const buy = (session) => buyBattlePass(session, seasonRewardFunctions());
  assert.equal(openOn(v1630, "early", buy), 0);
  assert.equal(openOn(v1640, "early"), 1, "bought before the update");
  assert.equal(openOn(v1640, "early"), 1, "once");
  assert.equal(openOn(v1640, "late", buy), 1, "bought with it");
  assert.equal(openOn(v1640, "free"), 0);
}));

test("Impossible Escape: two modes of one id, the PvP win's umbrella, the PvE escape's schedule on its days or the host's", () => withEvents(season, () => {
  const [pve, pvp] = ["Playlist_Daybreak_PE_Squads", "Playlist_Daybreak_PP_Squads"];
  assert.deepEqual([sharedIdLtmOf(pve).id, sharedIdLtmOf(pvp).id], ["impossibleEscapePvE", "impossibleEscapePvP"]);
  for (const id of ["impossibleEscapePvE", "impossibleEscapePvP"]) {
    assert.deepEqual([hasLtm(id, v1630), hasLtm(id, v1640), ltmOn(id, v1640, {}), ltmOn(id, v1640, { matchmakingModes: { [id]: true } })], [false, true, false, true], id);
    assert.deepEqual(["2021-05-18T12:00:00Z", "2021-05-20T12:00:00Z", "2021-05-25T14:00:00Z"].map((day) => onDay(day, () => ltmOn(id, v1640, { ltmOriginalDates: true }))), [false, true, false], id);
  }
  assert.deepEqual([playlistFirstWinRewards(pvp.toLowerCase()), playlistFirstWinRewards(pve.toLowerCase()), playlistFirstWinRewards(1110)], [["AthenaGlider:umbrella_daybreak"], [], []]);
  withStore((store) => inBuild(v1640, () => {
    const session = openSession(store, "escapist");
    setUpAthena(session);
    awardVictory(session, pve, false);
    assert.ok(!heldIds(session).includes("athenaglider:umbrella_daybreak"));
    awardVictory(session, pvp, false);
    assert.ok(heldIds(session).includes("athenaglider:umbrella_daybreak"));
  }));
  const flags = (iso, build = v1640) => impossibleEscapeFlagsNow(at(iso), build);
  assert.deepEqual(["2021-05-18T12:00:00Z", "2021-05-20T12:00:00Z", "2021-05-25T14:00:00Z"].map((iso) => flags(iso).includes("EventFlag.LTM_Daybreak")), [false, true, false]);
  assert.deepEqual([flags("2021-05-20T12:00:00Z", v1630), impossibleEscapeStates(at("2021-05-20T12:00:00Z"), v1630)], [[], []]);
  configureLtms({ matchmakingModes: { impossibleEscapePvE: true } });
  try { assert.ok(flags("2021-05-12T12:00:00Z").includes("EventFlag.LTM_Daybreak"), "the host's"); } finally { configureLtms(() => undefined); }
}));

test("16.40's other modes are the host's, and those it lacks are gone", () => {
  for (const id of ["floorRestoresSolo1640", "heavyMetalDuos1640", "ragsToRichesSquads1640", "throwdownTrios1640", "pickaxeFrenzyTrios1640", "midasRevengeSolo1640", "floorIsLavaSolo1630", "groundGameSoloSeason16", "oneShotSoloSeason16"]) {
    assert.deepEqual([hasLtm(id, v1640), ltmOn(id, v1640, {}), ltmOn(id, v1640, { matchmakingModes: { [id]: true } })], [true, false, true], id);
  }
  for (const id of ["mandosBountyTriosSeason16", "bodyguardDuos1630", "shockwaveSolo1630", "floorRestoresSolo"]) assert.deepEqual([hasLtm(id, v1630), hasLtm(id, v1640)], [true, false], id);
  // The Floor Restores is on by default on 16.30, and a default is saved for every build.
  assert.equal(ltmOn("floorRestoresSolo", v1640, { matchmakingModes: { floorRestoresSolo: true } }), false);
  for (const ltm of ltms.filter(({ builds, creativeIsland, tournament, arena }) => builds[0] === Number(v1640) && !creativeIsland && !tournament && !arena)) {
    const [id, maxTeamCount, maxTeamSize, maxSquadSize] = buildPlaylists[v1640][ltm.playlistName];
    assert.deepEqual([ltm.playlistId, ltm.playlistTeams], [id, { maxTeamCount, maxTeamSize, maxSquadSize }], ltm.id);
  }
  assert.deepEqual(["Playlist_Vendetta_Solo", "Playlist_Bodyguard_Duos", "Playlist_PhosphorusWipeout_Duos"].map((name) => buildPlaylists[v1640][name]), [undefined, undefined, undefined]);
  const arena = ltms.find(({ id }) => id === "creativeLtmGoCrazyArena");
  assert.deepEqual([ltmTeamsOn(arena, v1630).maxTeamSize, ltmTeamsOn(arena, v1640).maxTeamSize], [12, 8]);
  for (const name of ["Playlist_Daybreak_PE_Squads", "Playlist_Daybreak_PP_Squads", "Playlist_Toss_Trios", "Playlist_Heavy_Solo", "Playlist_Titanium_Duos", ...creativeIslandLtms1640.map(({ playlistName }) => playlistName)]) {
    const tile = epicPlaylistImageOf(name, v1640).split("/").at(-1);
    assert.ok(fs.existsSync(new URL(`../src/services/content/playlist-images/${tile}`, import.meta.url)), tile);
  }
});

test("Save the World goes on as on 16.30", () => {
  assert.deepEqual(onDay("2021-05-12T12:00:00Z", () => [adventureVentureFlag, yarrr2021, blockbuster2021, dungeonsSpring2021, roboRayFlag].map((flag) => isEventActive(flag))), [true, true, true, true, true]);
});

test("Wild Week 1 ends on 13 May and Wild Week 2 runs to the 20th; the changes of 3 May are the files'", () => withEvents(season, () => {
  const has = (list, row) => list.find((entry) => entry.row === row)?.value;
  const first = update1630Rows(v1640, at("2021-05-12T12:00:00Z"));
  assert.deepEqual([has(first, "WorldList.AthenaHighConsumables.67"), has(first, "Curie_Fire"), has(first, "WorldList.AthenaLoot.Weapon.Shotgun.08")], [0.45, 15, undefined]);
  assert.deepEqual(update1630Rows(v1640, at("2021-05-13T15:00:00Z")), []);
  const second = (iso, build = v1640) => update1640Rows(build, at(iso));
  assert.deepEqual([second("2021-05-13T12:00:00Z"), second("2021-05-20T15:00:00Z"), second("2021-05-15T12:00:00Z", v1630)], [[], [], []]);
  const week = second("2021-05-15T12:00:00Z");
  assert.deepEqual(["Default.FlopperSpawn.MinSpawnPercent", "Default.FlopperSpawn.MinUsable", "Default.FlopperSpawn.MaxUsable", "WorldList.FlopperHigh.Medium.09", "WorldPKG.FlopperHigh.Light.02"].map((row) => has(week, row)), [80, 3, 6, 0, 0]);
  assert.equal(new Set(week.map(({ table, row, column }) => `${table} ${row} ${column}`)).size, week.length);
  assert.deepEqual(flagsOf(wildWeek2States(at("2021-05-15T12:00:00Z"), v1640)), ["WildWeek20210513"]);
}));

test("Creative: the three older hubs leave the island menu, the new devices are in, the Clapboard is hidden", () => {
  const hubs = ["thehub_01", "thehub_flatgrid", "thehub_floatingisland"];
  assert.deepEqual(hubs.map((id) => [v1630, v1640].map((build) => Boolean(createdPlotType(`CreativePlot:${id}`, build)))), hubs.map(() => [true, false]));
  assert.ok(createdPlotType("CreativePlot:thehub_flatgrid_02", v1640));
  const inventory = JSON.stringify(inBuild(v1640, () => athenaCreativeInventory()));
  for (const name of ["PID_Device_RaceManager", "PID_Device_Surfboard_Spawner", "PID_Device_Boat_Spawner", "PID_Device_FishingZone"]) assert.ok(inventory.includes(name), name);
  configureHiddenCreativeItems(true);
  try {
    const lines = hiddenCreativeOptions(v1640);
    assert.ok(lines.includes('-CreativeBetaPermissions=(PrimaryAssetId="Playset:PID_CP_Devices_Clapboard",PermissionTagContainer=("Developer","DeviceClapboard"))'));
    assert.ok(lines.includes('-CreativeBetaPermissions=(PrimaryAssetId="CreativeDeviceProp:Creative_Device_Mannequin",PermissionTagContainer=("Developer","DeviceMannequin"))'));
    assert.ok(!lines.some((line) => /Boat_Spawner|Mannequin_C"/.test(line)));
    assert.ok(!hiddenCreativeOptions(v1630).some((line) => /Clapboard/.test(line)));
  } finally { configureHiddenCreativeItems(false); }
});

test("16.40's bundles are sold with their own pictures", () => inBuild(v1640, () => {
  const own = athenaCosmetics();
  const sold = Object.entries(epicBundles).filter(([, { firstBuild }]) => firstBuild === Number(v1640));
  assert.equal(sold.length, 10);
  for (const [id, { items, displayAsset }] of sold) {
    for (const item of items) assert.ok(own[item], `${id} ${item}`);
    const asset = (build) => inBuild(build, () => sectionMetaInfo("BRWeeklyStorefront", { athena: true, bundleItems: items, displayAssetPath: `/Game/Catalog/DisplayAssets/${displayAsset}.${displayAsset}` }).find(({ key }) => key === "NewDisplayAssetPath")?.value);
    assert.match(asset(v1640), /DAv2_Bundle/, id);
    assert.doesNotMatch(asset(v1630) ?? "", /DAv2_Bundle/, id);
  }
}));

test("a 16.40 client logs in on a fresh backend, and a tribute without the Battle Pass gives nothing", async () => {
  const backend = await startBackend();
  try {
    const login = await userLogin(backend.port, "Player1640");
    const clientOf = (token) => {
      const request = async (method, url, body) => {
        const text = body === undefined ? undefined : JSON.stringify(body);
        return send({ host: "127.0.0.1", port: backend.port, method, path: url, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
          ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      };
      return { request, mcp: (command, profile, body = {}, side = "client") => request("POST", `/fortnite/api/game/v2/profile/${login.accountId}/${side}/${command}?profileId=${profile}&rvn=-1`, body) };
    };
    const { request, mcp } = clientOf(login.token);
    for (const url of [`/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-16.40-CL-${v1640}-Windows`)}`, "/fortnite/api/calendar/v1/timeline",
      "/fortnite/api/storefront/v2/catalog", "/content/api/pages/fortnite-game", "/fortnite/api/game/v2/world/info"]) assert.equal((await request("GET", url)).status, 200, url);
    for (const profile of ["common_core", "creative", "theater0"]) assert.equal((await mcp("QueryProfile", profile)).status, 200, profile);
    const itemsOf = async () => Object.values((await mcp("ClientQuestLogin", "athena")).body.profileChanges[0].profile.items);
    await itemsOf();
    const server = clientOf(await dedicatedServerToken(backend.port));
    const quest = "quest_s16_tribute_q01";
    const objectives = inBuild(v1640, () => getAthenaQuest(quest)).objectives.map(({ name, count }) => ({ statName: name, count }));
    const sent = await server.mcp("EndBattleRoyaleGameV2", "athena", { advance: objectives, grantedTransientQuests: [] }, "dedicated_server");
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.ok(!(await itemsOf()).some(({ templateId }) => templateId.toLowerCase() === `quest:${quest}`), "no Battle Pass, no quest");
  } finally { await backend.close(); }
});
