import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { ltmFrontEndPlaylists, ltmOn, ltms } from "../src/events/ltms.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaChallengeBundles, athenaCosmetics, athenaObjectiveStat, getAthenaQuest } from "../src/gamedata/athena.js";
import { playlistTeamsOf } from "../src/matchmaking/service.js";
import { brokenChallengeOf, challengeWeekCount, ownedStyleSchedule } from "../src/profiles/challenges.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { findRealMoneyOffer } from "../src/store/currency.js";
import { itemShopOffers } from "../src/store/itemshop.js";

// Fortnite 13.40 (CL-14113327, Update v13.40 "Joy Ride", 5 August 2020), Chapter 2 Season 3.
const v1340 = "14113327";
const v1330 = "13884634";
const v1400 = "14211474";

test("13.40 is a build of its own, with its own data", () => {
  assert.equal(versionOf(v1340), "13.40");
  assert.equal(new Date(releasedOn(v1340)).toISOString().slice(0, 10), "2020-08-05");
  assert.equal(dataBuild(v1340), v1340);
  assert.match(textHotfixSection(v1340), /CORAL CASTLE/);
});

test("13.40 has 13.30's playlists and Tank Battle's Squads, and Arsenal in the Summer Splash, off by default", () => {
  assert.deepEqual(Object.keys(buildPlaylists[v1340]).filter((name) => !buildPlaylists[v1330][name]), ["Playlist_Tank_Squads"]);
  assert.deepEqual(Object.keys(buildPlaylists[v1330]).filter((name) => !buildPlaylists[v1340][name]), []);
  const arsenal = ltms.find(({ id }) => id === "arsenalSummerSplash");
  assert.deepEqual([arsenal.playlistName, arsenal.builds], ["Playlist_Gungame_Reverse", [14113327, 14113327]]);
  assert.equal(Boolean(arsenal.defaultOn), false);
  assert.equal(playlistTeamsOf(`${v1340}:0:NA:999`, v1340)?.maxTeamCount, 16);
});

// A mode of 13.40's own that only a host turns on: off without a switch and with Original dates on, listed and sized by its asset with it.
const hostMode = (id, playlistName, playlistId, maxTeamCount, maxTeamSize, lastBuild = 15987165) => {
  const ltm = ltms.find((entry) => entry.id === id);
  assert.deepEqual([ltm?.playlistName, ltm?.playlistId, ltm?.builds], [playlistName, playlistId, [14113327, lastBuild]], id);
  const on = { matchmakingModes: { [id]: true } };
  for (const build of [v1340, v1400]) {
    assert.deepEqual([ltmOn(id, build, { matchmakingModes: {} }), ltmOn(id, build, { ...on, ltmOriginalDates: true }), ltmOn(id, build, on)], [false, false, true], `${id} ${build}`);
    assert.equal(ltmFrontEndPlaylists(build, on).find(({ name }) => name === playlistName)?.enabled, true, `${id} ${build}`);
    for (const field of [playlistId, playlistName.toLowerCase()]) {
      assert.deepEqual(playlistTeamsOf(`${build}:0:NA:${field}`, build), { maxTeamCount, maxTeamSize, maxSquadSize: maxTeamSize }, `${id} ${build} ${field}`);
    }
  }
};
test("Knockout: Shuffle and Knockout: Air Raid are 13.40's and 14.00's, for a host to turn on, with their own tiles", () => {
  for (const mode of [["knockoutShuffleSquads", "Playlist_Mira_Squads", 24532, 16, 4], ["knockoutShuffleDuos", "Playlist_Mira_Duos", 24533, 16, 2],
    ["knockoutAirRaidSquads", "Playlist_Antares_Squads", 24537, 16, 4], ["knockoutAirRaidDuos", "Playlist_Antares_Duos", 24538, 16, 2]]) {
    hostMode(...mode);
    assert.match(epicPlaylistImageOf(mode[1], v1340), mode[1].includes("Mira") ? /LTM_KnockoutShuffle/ : /LTM_KnockoutAirRaid/);
    assert.ok(epicPlaylistImageOf(mode[1], v1330), "a build before it has a picture too (Core-Backend #591)");
  }
});

test("Tank Battle, Rags to Riches and Fishing Frenzy are 13.40's and 14.00's, for a host to turn on", () => {
  for (const mode of [["tankBattleSeason13Solo", "Playlist_Tank_Solo", 1014, 100, 1], ["tankBattleSeason13Duos", "Playlist_Tank_Duos", 1015, 100, 2],
    ["tankBattleSeason13Squads", "Playlist_Tank_Squads", 1016, 100, 4], ["fishingFrenzySolo", "Playlist_Polaris_Solo", 10229, 40, 1],
    ["ragsToRichesSolo", "Playlist_Titanium_Solo", 890, 100, 1], ["ragsToRichesDuos", "Playlist_Titanium_Duos", 891, 100, 2],
    ["ragsToRichesSquads", "Playlist_Titanium_Squads", 892, 100, 4]]) hostMode(...mode, /^rags/.test(mode[0]) ? 15913292 : 15987165);
  assert.match(epicPlaylistImageOf("Playlist_Tank_Solo", v1340), /TankBattle/);
});

test("Buckle Up!, the Joy Ride taxi mode, is 13.40's and 14.00's, for a host to turn on", () => {
  for (const mode of [["joyRideSolo", "Playlist_Nitrogen_Solo", 10312, 16, 1], ["joyRideDuos12", "Playlist_Nitrogen12_Duos", 10316, 6, 2],
    ["joyRideDuos14", "Playlist_Nitrogen14_Duos", 10319, 7, 2], ["joyRideTrios", "Playlist_Nitrogen12_Trios", 10317, 4, 3]]) hostMode(...mode, 14786821);
});

test("13.40's Battle Royale objectives carry their stats themselves, as 13.30's rows have them", () => {
  // The objectives with a stat on both builds; 13.40 also has them where 13.30's data names none (Week 7's).
  const quests = (build) => JSON.parse(fs.readFileSync(new URL(`../gamedata/${build}/athena.json`, import.meta.url), "utf8")).quests;
  const rows = (build) => inBuild(build, () => new Map(Object.entries(quests(build)).flatMap(([id, quest]) => (quest?.objectives ?? []).flatMap(({ name, stat }) => {
    const row = stat && athenaObjectiveStat(stat);
    const tags = (text) => String(text ?? "").toLowerCase().split(",").filter(Boolean).sort().join();
    return row ? [[`${id} ${name}`, [row.type, tags(row.targetTags), tags(row.sourceTags), tags(row.contextTags), row.condition ?? ""].join("|")]] : [];
  }))));
  const [before, now] = [rows(v1330), rows(v1340)];
  const both = [...now.keys()].filter((key) => before.has(key));
  const same = both.filter((key) => before.get(key) === now.get(key));
  assert.ok(both.length > 4000 && same.length > both.length * 0.95, `${same.length} of ${both.length}`);
  assert.ok(!before.has("quest_s13_w7_q08 quest_s13_w7_q08_obj0") && now.has("quest_s13_w7_q08 quest_s13_w7_q08_obj0"));
  inBuild(v1340, () => {
    // Every objective without an item event has one, under its own name.
    const objective = getAthenaQuest("quest_s13_punchcard_driveteammates_01").objectives[0];
    assert.deepEqual([objective.count, objective.stat, athenaObjectiveStat(objective.stat).sourceTags], [1000, objective.name, "Athena.Quests.DrivePassengers"]);
    // Upgrading at a bench counts, sidegrading doesn't: a tag the event must not have.
    assert.equal(athenaObjectiveStat("quest_s13_punchcard_upgradeweapons_differentrarities_rare").withoutTargetTags, "Athena.Quests.UseUpgradeBench.Sidegrade");
  });
});

test("13.40 finishes all ten weeks, and a car can be gassed up", () => {
  assert.deepEqual([v1330, v1340].map((build) => inBuild(build, challengeWeekCount)), [7, 10]);
  assert.ok(brokenChallengeOf("quest_s13_w6_q04", v1330));
  assert.equal(brokenChallengeOf("quest_s13_w6_q04", v1340), undefined);
  // The coins 13.40's map doesn't place; week 8's are all there.
  for (const quest of ["quest_s13_w7_xpcoins_blue", "quest_s13_w5_xpcoins_green", "quest_s13_w6_xpcoins_gold", "quest_s13_w7_xpcoins_gold"]) {
    assert.match(brokenChallengeOf(quest, v1340)?.reason ?? "", /13\.40's own map/, quest);
  }
  for (const colour of ["blue", "gold", "green", "purple"]) assert.equal(brokenChallengeOf(`quest_s13_w8_xpcoins_${colour}`, v1340), undefined, colour);
  inBuild(v1340, () => {
    for (const week of ["08", "09", "10"]) {
      const { quests } = athenaChallengeBundles()[`missionbundle_s13_week_${week}`];
      assert.equal(quests.length, 8, week);
      for (const { quest } of quests) assert.ok(athenaObjectiveStat(getAthenaQuest(quest).objectives[0].stat), quest);
    }
  });
});

test("the Derby Dynamo Challenge Pack gives the outfit and back bling, whose challenges are 1,500 V-Bucks", () => {
  const pack = findRealMoneyOffer("core_bundle_br_derbydynamo");
  assert.deepEqual([pack.price, pack.firstBuild, pack.cosmetics.length], [1199, 14113327, 2]);
  assert.equal(ownedStyleSchedule("BundleSchedule_Styles_TripleScoop"), true);
  inBuild(v1340, () => {
    for (const id of pack.cosmetics) assert.ok(athenaCosmetics()[Object.keys(athenaCosmetics()).find((key) => key.toLowerCase() === id.toLowerCase())], id);
    const quests = athenaChallengeBundles().questbundle_styles_triplescoop.quests.map(({ quest }) => getAthenaQuest(quest));
    assert.equal(quests.flatMap(({ rewards }) => rewards).reduce((sum, { quantity }) => sum + quantity, 0), 1500);
  });
});

test("Season 13's shop sells 13.40's outfits on 13.40 alone, and Scoops & Slices from 13.30", () => {
  const shop = (build, date) => inBuild(build, () => itemShopOffers(new Date(`${date}T12:00:00Z`), { mode: "original", seasonStarts: { 13: "2020-06-17" } }));
  const text = (build, date) => JSON.stringify(shop(build, date)).toLowerCase();
  for (const [build, there] of [[v1340, true], [v1330, true], ["13777676", false]]) assert.equal(/scoops & slices/.test(text(build, "2020-08-18")), there, build);
  const days = Array.from({ length: 22 }, (_, i) => new Date(Date.UTC(2020, 7, 5 + i)).toISOString().slice(0, 10));
  const sold = (build, id) => days.some((day) => text(build, day).includes(id));
  for (const id of ["cid_834_athena_commando_m_axl", "cid_822_athena_commando_f_angler"]) assert.deepEqual([sold(v1340, id), sold(v1330, id)], [true, false], id);
});
