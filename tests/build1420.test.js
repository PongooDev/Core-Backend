import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { getBuild, releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { battleBusEvents } from "../src/events/battlebus.js";
import { birthday1420FlagsNow, birthday1420LootRows } from "../src/events/birthday1420.js";
import { budRows } from "../src/events/bud.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { birthdayBattleBus3rd, configureEvents, starkBattleBus } from "../src/events/events.js";
import { hasLtm, ltmPlaylistTag, ltms, ltmTeamsOn, playlistNameOfId, sharedIdLtmOf } from "../src/events/ltms.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hasPartyRoyaleScreens } from "../src/services/content/partyroyale.js";
import { olderStream, stationProgramme } from "../src/services/content/radiostations.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { lootHotfixSection } from "../src/events/contentupdates.js";
import { athenaChallengeBundles, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, grantFullLocker, isLentCosmetic, seasonRewardFunctions } from "../src/profiles/athena.js";
import { challengeWeekCount, configureChallenges } from "../src/profiles/challenges.js";
import { buyBattlePass, switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 14.20 (CL-14354056, Update v14.20, 23 September 2020), Chapter 2 Season 4.
const v1420 = "14354056";
const v1410 = "14312695";
const v1400 = "14211474";
const ltm = (id) => ltms.find((entry) => entry.id === id);

test("14.20 is a build of Chapter 2 Season 4", () => {
  assert.equal(versionOf(v1420), "14.20");
  assert.equal(new Date(releasedOn(v1420)).toISOString().slice(0, 10), "2020-09-23");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00 – 14.60)");
  assert.equal(arenaSeasonOf(v1420), 14);
});

test("14.20 has 14.10's playlists and Air Royale's Duos again", () => {
  assert.deepEqual(buildPlaylists[v1420], { ...buildPlaylists[v1410], Playlist_Goose_Duos: buildPlaylists[v1400].Playlist_Goose_Duos });
  assert.equal(ltmTeamsOn(ltm("teamRumbleSeason14"), v1420).maxTeamSize, 16);
});

test("Marvel Takeover is from 14.20 on, 8 v 8 and 12 v 12, with Epic's tile", () => {
  for (const [id, playlistName, playlistId, size] of [["marvelTakeover12", "Playlist_HighTower_Hydro_12v12", 891, 12], ["marvelTakeover", "Playlist_HighTower_Hydro", 898, 8]]) {
    const own = ltm(id);
    assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams.maxTeamCount, own.playlistTeams.maxTeamSize], [playlistName, playlistId, 2, size]);
    assert.deepEqual([hasLtm(id, v1420), hasLtm(id, v1410)], [true, false], id);
    assert.match(epicPlaylistImageOf(playlistName, v1420), /MarvelTakeover/, id);
    assert.ok(epicPlaylistImageOf(playlistName, v1410), `${id}: a build before it has a picture too (Core-Backend #591)`);
  }
});

// Both assets say PlaylistId 891, and 14.20 has both.
test("Marvel Takeover 12 v 12 has Rags to Riches Duos' id and is told from it by name", () => {
  assert.equal(ltm("ragsToRichesDuos").playlistId, ltm("marvelTakeover12").playlistId);
  assert.equal(sharedIdLtmOf("playlist_hightower_hydro_12v12")?.id, "marvelTakeover12");
  assert.equal(sharedIdLtmOf("Playlist_Titanium_Duos"), null);
  assert.equal(playlistNameOfId(891, v1420), "playlist_titanium_duos");
  // The id alone is Rags to Riches', which has no tag of its own.
  for (const build of [v1400, v1410, v1420]) assert.equal(ltmPlaylistTag(891, build), null, build);
});

test("14.20 names the Marvel landmarks itself and keeps the Loot Sharks' row", () => {
  assert.doesNotMatch(textHotfixSection(v1420), /Tantor|Dilbort|Onyx|Huey/);
  assert.deepEqual(livingWorldRows(v1420), livingWorldRows(v1410));
});

const at = (iso) => new Date(iso);
const replay = (extra = {}) => ({ mode: "auto", seasonStarts: { 14: "2020-08-27" }, datedFlags: sanitizeDatedFlags(extra) });
const withEvents = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("the 3rd Birthday is on from 26 September to 1 October, on 14.20 alone", () => withEvents(replay(), () => {
  const flags = (iso, build = v1420) => inBuild(build, () => birthday1420FlagsNow(at(iso))).sort();
  const all = ["BE01", "CalendarEvent_Anniversary2020_BR", "EventFlag.Anniversary2020_BR", "EventFlag.BirthdayBattleBus3rd"];
  for (const iso of ["2020-09-26T15:00:00Z", "2020-10-01T23:00:00Z"]) assert.deepEqual(flags(iso), all, iso);
  for (const iso of ["2020-09-26T12:00:00Z", "2020-10-02T01:00:00Z"]) assert.deepEqual(flags(iso), [], iso);
  assert.deepEqual(flags("2020-09-28T12:00:00Z", v1410), []);
  // The slices' loot goes with it.
  const rows = (iso) => inBuild(v1420, () => birthday1420LootRows(v1420, at(iso))).map(({ row, value }) => [row, value]);
  assert.deepEqual(rows("2020-09-28T12:00:00Z"), [["Loot_ForagedItem_TempEvent_01", 0], ["Loot_ForagedItem_TempEvent_02", 1]]);
  assert.deepEqual(rows("2020-10-05T12:00:00Z"), []);
}));

test("turned off, the 3rd Birthday serves nothing", () => withEvents(replay({ birthday1420: { mode: "off" } }), () =>
  assert.deepEqual(inBuild(v1420, () => birthday1420FlagsNow(at("2020-09-28T12:00:00Z"))), [])));

test("14.20's Battle Bus is the birthday's by its dates, or the host's choice", () => withEvents(replay(), () => {
  const birthday = [{ eventType: birthdayBattleBus3rd, activeUntil: "2020-10-02T00:00:00.000Z" }];
  const buses = (choice) => battleBusEvents(birthday, v1420, { ...replay(), battleBus: choice ? { build1420: choice } : {} }).map(({ eventType }) => eventType);
  assert.deepEqual(buses(), [birthdayBattleBus3rd]);
  assert.deepEqual(buses("stark"), [starkBattleBus]);
  assert.deepEqual(buses("standard"), []);
}));

test("14.20 has Team Rumble's four variants, a host's switch each", () => {
  for (const [id, name, playlistId] of [["teamRumbleOneShotSeason14", "Low", 10040], ["teamRumbleSolidGoldSeason14", "SolidGold", 10043], ["teamRumbleUnvaultedSeason14", "Unvaulted", 10046], ["teamRumbleSiphonSeason14", "Vamp", 10049]]) {
    const ltm = ltms.find((entry) => entry.id === id);
    assert.deepEqual([ltm.playlistName, ltm.playlistId, ltm.defaultOn ?? false], [`Playlist_Respawn_24_${name}`, playlistId, false]);
    assert.ok(hasLtm(id, v1420) && !hasLtm(id, v1410), id);
    assert.equal(epicPlaylistImageOf(ltm.playlistName, v1420), epicPlaylistImageOf("Playlist_Respawn_24", v1420));
  }
});

// The User-Agent as a 14.20 (its own gameserver's process) sent it, and with the number its folder's name has.
test("14.20 is known by its own changelist and by its folder's, and gets its events, bus, landmarks and tables", async () => {
  const backend = await startBackend();
  const { token } = await userLogin(backend.port, "Named1420");
  const ask = (path, changelist, version = "14.20") => send({ host: "127.0.0.1", port: backend.port, method: "GET", path,
    headers: { "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${changelist} Windows/10.0.26100.1.256.64bit`, Authorization: `bearer ${token}` } });
  const answers = async (changelist, version) => {
    const timeline = await ask("/fortnite/api/calendar/v1/timeline", changelist, version);
    const game = await ask("/fortnite/api/cloudstorage/system/DefaultGame.ini", changelist, version);
    assert.deepEqual([timeline.status, game.status], [200, 200]);
    const events = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    return { events: [...new Set(events)].sort(), hotfix: /\[AssetHotfix\][^[]*/.exec(game.body)?.[0] ?? "" };
  };
  try {
    // A season day of the birthday, with the Boost Pad, the hangar and the whiteboards up.
    const start = new Date(Date.now() - (Date.parse("2020-09-28") - Date.parse("2020-08-27"))).toISOString().slice(0, 10);
    configureEvents({ mode: "auto", seasonStarts: { 14: start } });
    const own = await answers("14354056");
    for (const event of ["LS_POST", "TE01", "SH01", "HC_01", "SL_01", "SL_02", birthdayBattleBus3rd]) assert.ok(own.events.includes(event), `${event} in ${own.events}`);
    assert.match(own.hotfix, /\+DataTable=[^;]*AthenaLootTierData_Client;RowUpdate;Loot_ForagedItem_TempEvent_02;Weight;1/);
    assert.match(own.hotfix, /\+CurveTable=[^;]*AthenaGameData;RowUpdate;/);
    assert.ok(own.hotfix.split("\r\n").every((line) => !/^\+\w+=[^;]*\./.test(line)), "no table's path has a dot");
    assert.deepEqual(await answers("14384759"), own);
    assert.match((await answers("14312695", "14.10")).hotfix, /AthenaGameData\.AthenaGameData;RowUpdate;/);
  } finally {
    configureEvents(null);
    backend.close();
  }
});

test("a table is named by its package alone from 14.20 on, in every kind of row; before it nothing changes", () => {
  const now = new Date("2020-09-28T12:00:00Z");
  const more = [{ table: "/Game/A/T.T", rows: [{ Name: "Row", Value: 1.5 }] }, { table: "/Game/A/U.U", rows: [{ Name: "Row", Text: "a.b" }], tableUpdate: true }];
  const rows = [{ table: "/Game/A/C.C", row: "Default.X", column: "0.0", value: 0.5 }, { table: "/Game/A/D.D", row: "R", column: "Weight", value: 1, dataTable: true }];
  const lines = (build) => lootHotfixSection(now, null, more, rows, build).split("\r\n");
  const before = ["[AssetHotfix]", '+DataTable=("/Game/A/T.T","[{\\"Name\\":\\"Row\\",\\"Value\\":1.5}]")', '+DataTable=/Game/A/U.U;TableUpdate;"[{\\"Name\\":\\"Row\\",\\"Text\\":\\"a.b\\"}]"',
    "+CurveTable=/Game/A/C.C;RowUpdate;Default.X;0.0;0.5", "+DataTable=/Game/A/D.D;RowUpdate;R;Weight;1", ""];
  for (const build of [v1400, v1410]) assert.deepEqual(inBuild(build, () => lines(build)), before);
  assert.deepEqual(inBuild(v1420, () => lines(v1420)), before.map((line) => line.replace(/\/([TUCD])\.\1/, "/$1")));
});

test("the car radio, Party Royale, Bud, the Loot Sharks and Takeover answer for both of 14.20's numbers", () => {
  for (const changelist of ["14354056", "14384759"]) {
    const build = getBuild({ get: () => `Fortnite/++Fortnite+Release-14.20-CL-${changelist} Windows/10.0.26100.1.256.64bit` });
    assert.equal(build, v1420, changelist);
    assert.ok(stationProgramme("DGeVaWdcXtfpbAaP", [build]));
    for (const station of ["GEviYjIhzVVzJufW", "PcQCHxHkBsmjSneR"]) assert.ok(olderStream(station, [build]), station);
    assert.ok(hasPartyRoyaleScreens(build));
    assert.deepEqual([livingWorldRows(build).length > 0, budRows(build).length > 0], [true, true]);
    assert.deepEqual(["marvelTakeover", "marvelTakeover12"].map((id) => Number(build) >= ltm(id).builds[0] && Number(build) <= ltm(id).builds[1]), [true, true]);
  }
});

test("the folder's number is written in one place", () => {
  const files = fs.readdirSync(new URL("../src/", import.meta.url), { recursive: true }).filter((file) => /\.(js|json)$/.test(file));
  assert.deepEqual(files.filter((file) => fs.readFileSync(new URL(`../src/${file.replaceAll("\\", "/")}`, import.meta.url), "utf8").includes("14384759")).map((file) => file.replaceAll("\\", "/")), ["builds/detect.js"]);
});

const withPlayer = (name, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1420-"));
  try {
    withEvents(replay(), () => inBuild(v1420, () => {
      const session = openSession(createProfileStore(dir), name);
      switchSeason(session);
      run(session, session.profile("athena").profile);
    }));
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("14.20 plays Season 14 from its own data, with Weeks 6 and 7 and all of Wolverine's challenges finished", () => {
  assert.equal(dataBuild(v1420), v1420);
  assert.equal(inBuild(v1420, challengeWeekCount), 7);
  withPlayer("weeks1420", (session, profile) => {
    configureChallenges(() => ({ challengesAllUnlocked: true }));
    buyBattlePass(session, seasonRewardFunctions()); // Wolverine's come with it.
    athenaQuestLogin(session);
    const items = new Set(Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase()));
    for (const id of ["missionbundle_s14_week_07", ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `questbundle_s14_wasabi_0${n}`)]) assert.ok(items.has(`challengebundle:${id}`), id);
    for (const id of ["missionbundle_s14_week_08", "missionbundle_s14_week_10"]) assert.ok(!items.has(`challengebundle:${id}`), id);
  });
});

test("14.20's later weeks and the birthday count what its paks say", () => inBuild(v1420, () => {
  const counts = (id) => getAthenaQuest(id).objectives.map(({ count }) => count);
  assert.deepEqual(["quest_s14_w5_q01", "quest_s14_w6_q03", "quest_s14_w6_q05", "quest_s14_w7_q07", "quest_s14_wasabi_q07", "quest_s14_wasabi_q08"].map((id) => counts(id)[0]), [7, 300, 10, 1000, 200, 100]);
  const quests = athenaChallengeBundles().questbundle_birthday2020_br.quests.map(({ quest }) => quest);
  assert.equal(quests.length, 4);
  assert.ok(athenaChallengeBundles().questbundle_s14_punchcard_fishcollection);
}));

test("14.20's shop has the BTS pack, Blade, Hyacinth and Morro, Sagan and Victoria Saint on their days", () => inBuild(v1420, () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const find = (date, title) => itemShopOffers(new Date(`${date}T12:00:00Z`), config).BRWeeklyStorefront.find((offer) => offer.title === title);
  assert.deepEqual([find("2020-09-24", "BTS Dynamite Bundle"), find("2020-09-25", "Blade Bundle")].map(({ price, itemGrants }) => [price, itemGrants.length]), [[800, 2], [2300, 5]]);
  assert.deepEqual([["2020-09-26", "Blade"], ["2020-09-27", "Hyacinth"], ["2020-09-27", "Morro"], ["2020-10-02", "Sagan"], ["2020-10-02", "Trendsetter"], ["2020-10-06", "Victoria Saint"]]
    .map(([date, title]) => find(date, title)).map(({ price, itemGrants = [] }) => [price, itemGrants.length]), [[2000, 3], [1500, 2], [1800, 3], [800, 0], [200, 0], [1200, 2]]);
}));

test("14.20's secret Downfall quests: the billboards, the paperboy, the map and the five traps, not 14.10's gone stage", () => withPlayer("downfall1420", (session, profile) => {
  athenaQuestLogin(session);
  assert.deepEqual(Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase()).filter((id) => id.startsWith("quest:athenaquest_df_")).sort(),
    ["quest:athenaquest_df_bb1", "quest:athenaquest_df_ls1", "quest:athenaquest_df_ls2", "quest:athenaquest_df_ls3"]);
  assert.equal(getAthenaQuest("athenaquest_df_ls3").objectives.length, 5);
}));

test("Wolverine's classic style counts the outfit his sixth challenge gives, or one already owned", () => withPlayer("wasabi1420", (session, profile) => {
  configureChallenges(() => ({ challengesAllUnlocked: true }));
  buyBattlePass(session, seasonRewardFunctions());
  athenaQuestLogin(session);
  const quest = (id) => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === `quest:${id}`)?.attributes;
  const finish = (id) => advanceAthenaObjectives(session, getAthenaQuest(id).objectives.map(({ stat, count }) => ({ statName: stat, count })));
  assert.equal(quest("quest_style_wasabib_q01").quest_state, "Active");
  finish("quest_s14_wasabi_q06");
  assert.equal(quest("quest_style_wasabib_q01").quest_state, "Claimed");
  finish("quest_style_wasabib_q02");
  assert.ok(Object.values(profile.items).some(({ templateId }) => /vtid_747_hightowerwasabi_styleb$/i.test(templateId)));
  // Owned from before the fix: the next login counts it.
  Object.assign(quest("quest_style_wasabib_q01"), { quest_state: "Active", completion_quest_style_wasabib_q01_obj01: 0 });
  athenaQuestLogin(session);
  assert.equal(quest("quest_style_wasabib_q01").quest_state, "Claimed");
}));

test("a style challenge counts the finished challenges of both its weeks, those done before it was counted too", () => withPlayer("weeks1420", (session, profile) => {
  configureChallenges(() => ({ challengesAllUnlocked: true }));
  buyBattlePass(session, seasonRewardFunctions());
  athenaQuestLogin(session);
  const quest = (id) => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === `quest:${id}`)?.attributes;
  const finish = (id) => advanceAthenaObjectives(session, getAthenaQuest(id).objectives.map(({ stat, count }) => ({ statName: stat, count })));
  const done = () => quest("quest_style_honeydew_q02").completion_quest_style_honeydew_q02_obj01 ?? 0;
  assert.equal(done(), 0);
  for (const id of ["quest_s14_w1_q01", "quest_s14_w1_q02", "quest_s14_w2_q01"]) finish(id);
  assert.equal(done(), 3);
  assert.equal(quest("quest_style_wasabic_q02").completion_quest_style_wasabic_q02_obj01, 2); // 14.20's own row names Week 1 alone; 14.30 lists all ten.
  assert.equal(quest("quest_style_squash_q02").completion_quest_style_squash_q02_obj01 ?? 0, 0);
  quest("quest_style_honeydew_q02").completion_quest_style_honeydew_q02_obj01 = 0; // Done before the fix.
  athenaQuestLogin(session);
  assert.equal(done(), 3);
}));

test("a lent copy of Wolverine leaves his classic style's quest open until his sixth challenge gives him", () => withPlayer("lent1420", (session, profile) => {
  configureChallenges(() => ({ challengesAllUnlocked: true }));
  buyBattlePass(session, seasonRewardFunctions());
  grantFullLocker(session); // The admin panel's "all cosmetics".
  athenaQuestLogin(session);
  athenaQuestLogin(session);
  const outfit = "AthenaCharacter:cid_841_athena_commando_m_hightowerwasabi";
  const quest = () => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === "quest:quest_style_wasabib_q01").attributes;
  assert.ok(Object.values(profile.items).some(({ templateId }) => templateId.toLowerCase() === outfit.toLowerCase()));
  assert.ok(isLentCosmetic(profile, outfit));
  assert.deepEqual([quest().quest_state, quest().completion_quest_style_wasabib_q01_obj01 ?? 0], ["Active", 0]);
  advanceAthenaObjectives(session, getAthenaQuest("quest_s14_wasabi_q06").objectives.map(({ stat, count }) => ({ statName: stat, count })));
  assert.equal(quest().quest_state, "Claimed");
}));
