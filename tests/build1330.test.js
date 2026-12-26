import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { alterationSlots } from "../src/profiles/alterations.js";
import { advanceAthenaObjectives, athenaQuestLogin } from "../src/profiles/athena.js";
import { brokenChallengeOf } from "../src/profiles/challenges.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { challengeWeekCount, weekPlan } from "../src/profiles/challenges.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { waterLevelNow } from "../src/events/floodwater.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { hitTheRoadModifiers } from "../src/events/hittheroad.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { ltmOfBucketPlaylist, ltmOfPlaylist, ltmOn, ltms } from "../src/events/ltms.js";
import { update1260PluginSection } from "../src/events/update1260.js";
import { giantWhirlpoolStates } from "../src/events/whirlpool.js";
import { playlistTeamsOf } from "../src/matchmaking/service.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";

// Fortnite 13.30 (CL-13884634, Update v13.30, 21 July 2020), Chapter 2 Season 3.
const v1330 = "13884634";
const v1320 = "13777676";

const at = (iso) => new Date(iso);
const inRange = ([first, last], build) => Number(first) <= Number(build) && Number(build) <= Number(last);
const withSeason13 = (run) => {
  configureEvents({ mode: "auto", seasonStarts: { 13: "2020-06-17" }, datedFlags: sanitizeDatedFlags({}) });
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("13.30 carries 13.20's season, flags, flood, whirlpool, intro, Loot Sharks, Kingsman's vault and Arena", () => {
  assert.equal(versionOf(v1330), "13.30");
  assert.equal(releasedOn(v1330), Date.UTC(2020, 6, 21));
  assert.equal(seasonName(13), "Chapter 2 Season 3 (13.00 – 13.40)");
  withSeason13(() => {
    // Ventures' season is 13.30's own (events/ventures.js).
    assert.deepEqual(activeEventFlags(v1330).sort(), [...activeEventFlags(v1320), "EventFlag.Phoenix.RoadTrip"].sort());
    for (const iso of ["2020-06-20T12:00:00Z", "2020-07-05T12:00:00Z", "2020-07-21T12:00:00Z", "2020-07-26T12:00:00Z", "2020-07-31T12:00:00Z", "2020-08-20T12:00:00Z"]) {
      assert.equal(waterLevelNow(at(iso), v1330), waterLevelNow(at(iso), v1320), iso);
      assert.deepEqual(giantWhirlpoolStates(at(iso), v1330), giantWhirlpoolStates(at(iso), v1320), iso);
    }
    assert.equal(waterLevelNow(at("2020-07-26T12:00:00Z"), v1330), 3);
    const modifiers = (build) => inBuild(build, () => hitTheRoadModifiers(at("2020-07-26T12:00:00Z")));
    assert.ok(modifiers(v1330).length);
    assert.deepEqual(modifiers(v1330), modifiers(v1320));
  });
  assert.deepEqual(livingWorldRows(v1330), livingWorldRows(v1320));
  assert.ok(apolloIntroBuilds.includes(Number(v1330)));
  assert.match(update1260PluginSection(v1330), /\+DisabledPlugins=Mantis/);
  assert.equal(arenaSeasonOf(v1330), 13);
  for (const card of ["season11Lobby", "season13", "partyRoyaleStage1250", "floodWater1300", "giantWhirlpool1300", "hitTheRoad2020", "yarrrsReturn"]) {
    assert.ok(inRange(eventCard(card).ranges.at(-1), v1330), card);
  }
  for (const id of ["teamRumbleSeason13", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "partyRoyale", "tournamentS13Trios", "blitzSummerSplash"]) {
    assert.ok(inRange(ltms.find((entry) => entry.id === id).builds, v1330), id);
  }
});

test("13.30's second Summer Splash wave: Payback!, One Shot and Catch!, one at a time after 13.20's, off by default, each with a tile", () => {
  const modes = ltms.filter(({ id, builds }) => /SummerSplash/.test(id) && !inRange(builds, v1320) && inRange(builds, v1330));
  assert.deepEqual(modes.map(({ playlistName, playlistId }) => [playlistName, playlistId]), [["Playlist_RespawnPB_Duos", 284], ["Playlist_Respawn_Squads", 283],
    ["Playlist_Low_Solo", 250], ["Playlist_Low_Duos", 251], ["Playlist_Toss_Duos", 341], ["Playlist_Toss_Squads", 342]]);
  assert.equal(modes[0].original[0].start, ltms.find(({ id }) => id === "blitzSummerSplash").original[0].end);
  modes.forEach(({ id, builds, original, playlistName, playlistId, playlistTeams }, index) => {
    assert.deepEqual(builds, [Number(v1330), 14113327], id);
    if (index) assert.equal(original[0].start, modes[index - 1].original[0].end, id);
    assert.equal(ltmOn(id, v1330, { matchmakingModes: {} }, at("2020-07-25T12:00:00Z")), false, id);
    assert.equal(ltmOn(id, v1330, { matchmakingModes: { [id]: true } }, at("2020-07-25T12:00:00Z")), true, id);
    assert.ok(epicPlaylistImageOf(playlistName, v1330), playlistName);
    assert.deepEqual(playlistTeamsOf(`${v1330}:0:NA:${playlistId}`, v1330), playlistTeams, id);
  });
  assert.equal(epicPlaylistImageOf("Playlist_RespawnPB_Duos", v1320), epicPlaylistImageOf("Playlist_RespawnPB_Duos", v1330), "13.20 has it too (Core-Backend #591)");
  // A build with neither mode of its own finds the earlier season's by id and name, as before 13.30.
  assert.deepEqual([ltmOfPlaylist(251, "4039451").id, ltmOfBucketPlaylist({ playlistName: "playlist_respawn_squads" }, "4039451").id], ["oneShotWinterfest1131", "rumbleSquads"]);
  const held = buildPlaylists[v1330];
  assert.equal(Object.keys(held).length, 83);
  assert.deepEqual([held.Playlist_Respawn_Squads, buildPlaylists[v1320].Playlist_Respawn_Squads], [[283, 40, 4, 4], [283, 48, 4, 4]]);
  for (const name of ["Playlist_Vamp_Squad", "Playlist_Close_Squad", "Playlist_Tank_Squads"]) assert.ok(!(name in held), name);
});

test("13.30's Coral Castle: Epic's text hotfix fills the paks' <CARL> in all three places, in every language", () => {
  const lines = textHotfixSection(v1330).split("\r\n");
  assert.equal(lines[0], "[/Script/FortniteGame.FortTextHotfixConfig]");
  const filled = lines.filter((line) => line.includes("CARL"));
  assert.deepEqual(filled.map((line) => /Key="([0-9A-F]{32})",NativeString="<CARL>"/.exec(line)?.[1]),
    ["39CE7A06494D9992D69EBB9721BF618B", "E5E050404A42DE6CA7A8BFA5EB489455", "17D885ED4F60C1F57EC3DFA03816F6E8"]);
  for (const line of filled) assert.equal(line.match(/"CORAL CASTLE"/g).length, 15);
});

test("13.30's weeks 8 to 10, Epic's placeholders, are never given or listed; weeks 1 to 7 are, in every unlock mode", () => {
  const plan = (build, settings = {}) => inBuild(build, () => weekPlan(at("2020-08-26T12:00:00Z"), settings));
  assert.equal(inBuild(v1330, challengeWeekCount), 7);
  for (const settings of [{}, { challengesAllUnlocked: true }, { challengeUnlock: { season13: { mode: "manual", manualWeeks: 10 } } },
    { challengeUnlock: { season13: { mode: "interval", startDate: "2020-06-17", intervalDays: 1 } } }]) {
    const { weeks, totalWeeks } = plan(v1330, settings);
    assert.equal(totalWeeks, 7);
    assert.deepEqual(weeks.map(({ bundle }) => bundle), [1, 2, 3, 4, 5, 6, 7].map((week) => `missionbundle_s13_week_0${week}`));
  }
  assert.ok(plan(v1330, { challengesAllUnlocked: true }).weeks.every(({ unlocked }) => unlocked));
  assert.equal(inBuild(v1320, challengeWeekCount), 5, "13.20 ends at its own last finished week");
});

test("the Ancient Astronaut and the Coral Buddies' Stone Age are every player's, once, and count stage by stage", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1330-"));
  const store = createProfileStore(dataDir);
  try {
    inBuild(v1330, () => {
      const session = openSession(store, "secret1330");
      athenaQuestLogin(session);
      athenaQuestLogin(session);
      const states = () => Object.fromEntries(Object.values(session.profile("athena").profile.items)
        .filter(({ templateId }) => /^quest:athenaquest_/i.test(templateId))
        .map(({ templateId, attributes }) => [templateId.toLowerCase().slice("quest:athenaquest_".length), attributes.quest_state]));
      const count = (...names) => advanceAthenaObjectives(session, names.map((statName) => ({ statName, count: 1 })));
      assert.deepEqual(Object.keys(states()).sort(), ["aa1", "aa2", "aa3", "aa4", "cb_stone_1", "cb_stone_2", "cb_wood_1"]);
      assert.ok(Object.values(states()).every((state) => state === "Active"));

      count("quest_cb2_obj01");
      assert.equal(states().cb_stone_1, "Claimed");
      count("quest_cb_chisel_1_obj01", "quest_cb_chisel_2_obj02");
      assert.equal(states().cb_stone_2, "Active", "two of the three sphinxes");
      count("quest_cb_chisel_3_obj03");
      assert.equal(states().cb_stone_2, "Claimed");

      count("quest_aa_start_obj01");
      count("quest_aa_find_p1_obj02", "quest_aa_find_p2_obj03", "quest_aa_find_p3_obj04");
      count("quest_aa_install_p1_obj05", "quest_aa_install_p2_obj06", "quest_aa_install_p3_obj07");
      count("quest_aa_activate_obj08", "quest_aa_defense_obj09");
      for (const stage of ["aa1", "aa2", "aa3", "aa4"]) assert.equal(states()[stage], "Claimed", stage);
    });
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Gas up a Vehicle and Week 7's blue coins can't be done on 13.30 alone", () => {
  for (const quest of ["quest_s13_w6_q04", "quest_s13_w7_xpcoins_blue"]) {
    assert.ok(brokenChallengeOf(quest, v1330), quest);
    assert.equal(brokenChallengeOf(quest, v1320), undefined, quest);
  }
});

// 13.30's paks make the sixth perk (Slot.GameplayAlteration.*) one that can be changed, for one Core RE-PERK!; 13.20's can't be.
test("13.30's sixth perk can be changed for a Core RE-PERK!", () => {
  const sixth = (build) => inBuild(build, () => alterationSlots("Schematic:sid_assault_auto_vr_ore_t01").at(-1));
  assert.equal(sixth(v1320).respeccable, false);
  assert.equal(sixth(v1330).respeccable, true);
  assert.deepEqual(sixth(v1330).respecCosts, [{ templateId: "AccountResource:reagent_alteration_gameplay_generic", quantity: 1 }]);
});

test("Save the World's 3rd Birthday is 13.30's: Cake Sploders for Birthday Brigade Penny, and cakes over and over", () => {
  const quests = (build) => inBuild(build, () => eventQuests().filter((questId) => questId.startsWith("anniversaryquest_")));
  assert.deepEqual(quests(v1330), ["anniversaryquest_2020_kill_cake_sploders", "anniversaryquest_2019_complete_cake_repeatable"]);
  assert.deepEqual(quests(v1320), []);
});
