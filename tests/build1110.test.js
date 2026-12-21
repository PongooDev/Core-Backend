import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { activeEventFlags, configureEvents, lobbySeason11 } from "../src/events/events.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { bannerTemplateId } from "../src/gamedata/banners.js";
import { getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { hauntedHotelMissions, hauntedHotelRows } from "../src/world/hauntedhotel.js";
import { hexsylvaniaId } from "../src/world/hexsylvania.js";
import { worldInfo } from "../src/world/theaters.js";
import { eventCard, eventSchedules, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { creativeCurseCalendarEvent, datedFlagsStatus, fortnitemares2019CalendarEvent, sanitizeDatedFlags } from "../src/events/datedflags.js";
import { halloween2019, lteFortnitemares2019, ltmHyena } from "../src/events/events.js";
import { creativeCurse2019States, creativeCurseDay, fortnitemares2019Rows, fortnitemares2019States } from "../src/events/fortnitemares2019.js";
import { creativeIslandLtms1110, ltmFrontEndPlaylists, ltmOn } from "../src/events/ltms.js";
import { playlistTeamsOf } from "../src/matchmaking/service.js";
import { grantCosmetic, recordMatchProgress } from "../src/profiles/athena.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { currencyOffers, findRealMoneyOffer, grantRealMoneyOffer } from "../src/store/currency.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.10 (CL-9901083, Update v11.10, 29 October 2019, and its content update of 5 November), Chapter 2 Season 1's third
// build, Fortnitemares 2019's, on its own data (gamedata/9901083).
const v1110 = "9901083";
const v1101 = "9728272";
const v1100 = "9603448";
const userAgent1110 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.10-CL-9901083";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1110-"));
  try {
    return run((build, work) => inBuild(build, () => {
      const session = openSession(createProfileStore(dir), "a1110000000000000000000000000001");
      const result = work(session);
      session.commit();
      return result;
    }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("11.10 is CL-9901083 on its own data, Chapter 2 Season 1's Battle Pass as 11.01's", () => {
  assert.equal(versionOf(v1110), "11.10");
  assert.deepEqual(allowedBuildList(["11.10"]), [v1110]);
  assert.equal(dataBuild(v1110), v1110);
  assert.equal(dataBuild(v1101), v1101, "11.01 keeps its own data");
  assert.equal(releasedOn(v1110), Date.UTC(2019, 9, 29));
  // The tiers are 11.01's, their banners named by their tokens; the punch card and the rested XP pay more (8,000 and 16,000 a medal).
  const rewards = (build) => inBuild(build, () => [...athenaSeason().bookFreeRewards, ...athenaSeason().bookPaidRewards]
    .flatMap(({ level, rewards: given }) => given.map(({ templateId, quantity }) => [level, quantity, bannerTemplateId(templateId) ?? templateId])));
  assert.deepEqual(rewards(v1110), rewards(v1101));
  assert.deepEqual(inBuild(v1110, () => athenaSeason().punchCard.xp.slice(-2).map(({ value }) => value)), [8000, 16000]);
  assert.equal(inBuild(v1110, () => athenaSeason().restedXp.maxAccrue), 163200);
});

test("A banner token is its banner's icon, on the builds before 11.10 too", () => {
  assert.equal(inBuild(v1110, () => bannerTemplateId("BannerToken:bannertoken_006_stormking")), "HomebaseBannerIcon:Storm");
  assert.equal(inBuild("8723043", () => bannerTemplateId("BannerToken:BannerToken_005_BlackMonday")), "HomebaseBannerIcon:BRS10BlackMonday");
  assert.equal(inBuild(v1101, () => bannerTemplateId("BannerToken:bannertoken_006_stormking")), undefined, "11.01 has no such icon");
});

test("11.10's cosmetics: 46 that 11.01 hasn't, the Storm Sail, Deadeye, Hemlock and Haze among them", () => {
  const before = inBuild(v1101, athenaCosmetics);
  const now = inBuild(v1110, athenaCosmetics);
  const added = Object.keys(now).filter((id) => !before[id]);
  assert.equal(added.length, 46);
  for (const id of ["AthenaGlider:umbrella_storm", "AthenaCharacter:cid_600_athena_commando_m_skeletonhunter", "AthenaCharacter:cid_608_athena_commando_f_modernwitch",
    "AthenaCharacter:cid_586_athena_commando_f_punkdevil", "AthenaPickaxe:pickaxe_id_309_storm"]) assert.ok(added.includes(id), id);
});

// From 11.10 a mission challenge names one of two one-row reward tables for every quest (AthenaChallengeRewardS11Std and _Low,
// QuestTemplateId "*"), and the missions' order is 1, 2, 5, 4, 3, 6.
test("11.10's missions: their challenges pay 52,000 season XP, New World's and Open Water's 14,000", () => {
  inBuild(v1110, () => {
    const xp = (quest) => getAthenaQuest(quest).rewards;
    for (const quest of ["quest_s11_w02_01", "quest_s11_w03_01", "quest_s11_w04_05", "quest_s11_w05_11"]) {
      assert.deepEqual(xp(quest), [{ quantity: 52000, templateId: "AccountResource:athenaseasonalxp" }], quest);
    }
    for (const quest of ["quest_s11_w01a_01", "quest_s11_w01b_11"]) assert.equal(xp(quest)[0].quantity, 14000, quest);
    assert.deepEqual(athenaChallengeSchedules().season11_mission_schedule.bundles.slice(2, 6).map(({ bundle }) => bundle.slice(-2)), ["02", "05", "04", "03"]);
    for (const week of ["03", "04", "05"]) assert.equal(athenaChallengeBundles()[`missionbundle_s11_week_${week}`].quests.length, 11, week);
  });
  assert.equal(inBuild(v1101, () => getAthenaQuest("quest_s11_w02_01")).rewards[0].quantity, 14000, "11.01's own");
});

test("11.10 keeps 11.01's lobby, intro, Team Rumble, Playground, Creative, Arena and earlier seasons' modes", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1110);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(flags.includes(flag), flag);
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1110, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1110) && Number(v1110) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1110), 11);
  const { Playlist_Crucible_Solo: combine, ...others } = buildPlaylists[v1101];
  assert.ok(combine);
  assert.deepEqual(buildPlaylists[v1110], others, "The Combine is 11.10's own mode again");
});

// 11.10's Season11_Feat_Bundle has 52 places: 11.01's 42 and ten more, HideDumpster at 47.
test("The Career feats' token follows the build through 11.00, 11.01 and 11.10", () => {
  const feats = (build) => inBuild(build, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual([v1100, v1101, v1110].map((build) => feats(build).length), [43, 42, 52]);
  assert.deepEqual(feats(v1110).slice(0, 42), feats(v1101));
  const done = (session, build) => {
    const { completion_times: times, completion_bits: bits } = Object.values(session.profile("athena").profile.items)
      .find(({ templateId }) => templateId.toLowerCase() === "challengebundlecompletiontoken:challengebundleprogresstracker").attributes;
    assert.equal(times.length, feats(build).length);
    const byTime = feats(build).filter((_, index) => times[index] > 0);
    assert.deepEqual(feats(build).filter((_, index) => (bits[index >> 5] & (1 << (index & 31))) !== 0), byTime);
    return byTime;
  };
  withStore((on) => {
    on(v1100, (session) => {
      athenaQuestLogin(session);
      for (const statName of ["Feat_Season11_LandedFirstTime", "feat_s11_hidedumpster", "Feat_Season11_EatFlopper"]) advanceAthenaObjectives(session, [{ statName, count: 1 }]);
    });
    on(v1110, (session) => {
      athenaQuestLogin(session);
      assert.deepEqual(done(session, v1110), ["feat_season11_landedfirsttime", "feat_season11_eatflopper", "feat_season11_hidedumpster"]);
      advanceAthenaObjectives(session, [{ statName: "feat_season11_eliminaterocketriding", count: 1 }, { statName: "feat_season11_eliminate_rocketriding", count: 1 }]);
      assert.ok(done(session, v1110).includes("feat_season11_eliminaterocketriding"));
    });
    on(v1101, (session) => {
      athenaQuestLogin(session);
      assert.deepEqual(done(session, v1101), ["feat_season11_landedfirsttime", "feat_season11_eatflopper"]);
    });
    on(v1110, (session) => {
      athenaQuestLogin(session);
      assert.equal(done(session, v1110).length, 4, "the ones 11.01 lacks come back");
    });
  });
});

// Survive the Night's zone theme is BP_ZT_TRV_HauntedHotel_Replay on 11.10, whose paks no longer have BP_ZT_TRV_SurviveTheNight.
test("Save the World on 11.10: The Door to Darkness goes on, Survive the Night on the theme 11.10 has", () => {
  withConfig({ mode: "auto" }, () => inBuild(v1110, () => {
    const world = worldInfo(at("2026-12-04T12:00:00Z"));
    const theater = world.theaters.find(({ uniqueId }) => uniqueId === hexsylvaniaId);
    const missions = world.missions.find(({ theaterId }) => theaterId === hexsylvaniaId).availableMissions;
    const { generator, laterZoneTheme } = hauntedHotelMissions.find(({ name }) => name === "Survive the Night");
    const own = missions.filter(({ missionGenerator }) => missionGenerator === generator);
    assert.equal(own.length, hauntedHotelRows.length);
    for (const { tileIndex } of own) assert.equal(theater.tiles[tileIndex].zoneTheme, laterZoneTheme);
    assert.equal(getQuest("s11_fetch_quest_b1").rewards.length, 1, "Therewolf's first quest is in the data");
    assert.equal(getItem("Hero:hid_ninja_019_sr_t01").name, "Dire");
  }));
});

// Battle Royale's Fortnitemares 2019 (events/fortnitemares2019.js).
const season11 = (dated = {}, more = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, datedFlags: sanitizeDatedFlags(dated), ...more });
const names = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
const island = [halloween2019, lteFortnitemares2019, fortnitemares2019CalendarEvent];
const curse = [ltmHyena, creativeCurseCalendarEvent];

test("Fortnitemares 2019 runs on 11.10 as the build ran it, by Epic's dates, the admin's times, or not at all", () => {
  const on = (iso, config, build = v1110) => withConfig(config, () => [names(fortnitemares2019States(at(iso), build)), names(creativeCurse2019States(at(iso), build))]);
  assert.deepEqual(on("2019-12-25T00:00:00Z", season11()), [island, curse], "all along by default, as 6.20's and 6.21's");
  for (const build of [v1101, "10082788"]) assert.deepEqual(on("2019-10-30T00:00:00Z", season11(), build), [[], []], build);
  // The challenges' countdowns then end at Epic's end on the replay, not in the year 9999.
  const untils = (iso) => withConfig(season11(), () => [...fortnitemares2019States(at(iso), v1110), ...creativeCurse2019States(at(iso), v1110)]
    .flatMap(({ events }) => events).filter(({ eventType }) => eventType !== halloween2019).map(({ activeUntil }) => activeUntil));
  assert.deepEqual(untils("2019-10-30T00:00:00Z"), Array(4).fill("2019-11-05T14:00:00.000Z"));
  for (const until of untils("2019-12-25T00:00:00Z")) {
    const days = (Date.parse(until) - Date.parse("2019-12-25T00:00:00Z")) / 86400000;
    assert.ok(days > 0 && days < 200, `the next replay's, in ${days} days`);
  }
  const dates = season11({ fortnitemares2019: { mode: "dates" }, creativeCurse2019: { mode: "dates" } });
  for (const [iso, expected] of [["2019-10-28T23:59:00Z", [[], []]], ["2019-10-29T00:00:00Z", [island, curse]], ["2019-11-05T13:59:00Z", [island, curse]],
    ["2019-11-05T14:00:00Z", [[], []]]]) assert.deepEqual(on(iso, dates), expected, iso);
  const custom = season11({ fortnitemares2019: { mode: "custom", schedule: [{ step: "fortnitemares", startAt: "2026-12-04T10:00:00.000Z", endAt: "2026-12-04T12:00:00.000Z" }] }, creativeCurse2019: { mode: "off" } });
  assert.deepEqual(on("2026-12-04T11:00:00Z", custom), [island, []]);
  assert.deepEqual(on("2026-12-04T12:00:00Z", custom), [[], []]);
  // The flags' switches: the challenges' takes the rest with it, the island's is its own.
  const off = (flag) => season11({}, { season4Flags: { overrides: { [flag]: "off" } } });
  assert.deepEqual(on("2019-10-30T00:00:00Z", off(lteFortnitemares2019)), [[], curse]);
  assert.deepEqual(on("2019-10-30T00:00:00Z", off(halloween2019)), [[lteFortnitemares2019, fortnitemares2019CalendarEvent], curse]);
  assert.deepEqual(on("2019-10-30T00:00:00Z", { mode: "off" }), [[], []]);
});

test("11.10's admin card: on as the build ran it, Start now, Off; its lobby and shop background follow", () => {
  assert.deepEqual(eventCard("fortnitemares2019").ranges, [[9901083, 9901083]]);
  const now = at("2026-12-04T12:00:00Z");
  const card = (config) => eventSchedules({ now, config, dated: datedFlagsStatus(now.getTime(), () => Date.parse("2019-10-20T00:00:00Z"), config) }).find(({ id }) => id === "fortnitemares2019");
  assert.deepEqual([card(season11()).mode, card(season11()).state.tone], ["build", "on"]);
  const started = scheduleEventPatch({ event: "fortnitemares2019", mode: "now" }, season11(), now);
  assert.equal(card(season11(started.patch.datedFlags)).state.tone, "on");
  assert.equal(card(season11({ fortnitemares2019: { mode: "off" } })).state.tone, "off");
  const stage = (config, build = v1110) => withConfig(config, () => dynamicBackgroundsFor(build, now).backgrounds.backgrounds.map(({ stage: own }) => own));
  assert.deepEqual(stage(season11()), ["fortnitemares", "fortnitemares"]);
  assert.deepEqual(stage(season11({ fortnitemares2019: { mode: "off" } })), ["season11", "season11"]);
  assert.deepEqual(stage(season11(), v1101), ["season11", "season11"]);
});

test("11.10's and 11.31's backgrounds follow their flags' switches and the Custom event mode's list (CoreV2 #1197)", () => {
  const now = at("2026-12-04T12:00:00Z");
  const stage = (config, build) => withConfig(config, () => dynamicBackgroundsFor(build, now).backgrounds.backgrounds.map(({ stage: own }) => own));
  const switchedOn = (event, flag) => season11({ [event]: { mode: "off" } }, { season4Flags: { overrides: { [flag]: "on" } } });
  const custom = (flag) => ({ ...season11(), mode: "custom", customFlags: [flag] });
  for (const [event, flag, build, own] of [["fortnitemares2019", halloween2019, v1110, "fortnitemares"], ["winterfest1131", "EventFlag.LTE_WinterFest", "10800459", "winter19"]]) {
    assert.deepEqual(stage(switchedOn(event, flag), build), [own, own], `${flag} switched On`);
    assert.deepEqual(stage(custom(flag), build), [own, own], `${flag} in the Custom mode`);
    assert.deepEqual(stage(custom(flag), v1101), ["season11", "season11"], "another build hasn't the flag");
  }
});

// 11.10's loot tables are Fortnitemares': the Pumpkin Launcher in the Rocket Launcher's place, and the island's fiends on.
test("11.10's hotfix: the props' zombies while Fortnitemares is on, the Rocket Launcher back and no fiends without it, the Harpoon Gun from 5 November", () => {
  const rows = (iso, config, build = v1110) => withConfig(config, () => fortnitemares2019Rows(build, at(iso)));
  const zombies = { table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.ZigZag.PropSpawnWeight", column: "0", value: 0.1 };
  assert.deepEqual(rows("2019-10-30T00:00:00Z", season11()), [zombies], "the paks have it at 0: no prop would hide one");
  const after = rows("2019-10-30T00:00:00Z", season11({ fortnitemares2019: { mode: "off" } }));
  assert.deepEqual(after[0], { table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.FrogStalker.Enabled", column: "0", value: 0 });
  const value = (list, row) => list.find((entry) => entry.row === `WorldList.${row}`)?.value;
  assert.deepEqual([value(after, "ApolloLoot.Weapon.Rocket.04"), value(after, "ApolloLoot.Weapon.Rocket.01")], [0, 0.7]);
  const harpoon = rows("2019-11-05T14:00:00Z", season11());
  assert.deepEqual(harpoon.map(({ row, value: weight }) => [row, weight]), [[zombies.row, 0.1], ["WorldList.AthenaHighConsumables.53", 0.3], ["WorldList.AthenaSupplyDropConsumables.48", 0.3],
    ["WorldList.AthenaConsumables.43", 0.3]]);
  assert.deepEqual(rows("2019-11-06T00:00:00Z", season11({ harpoonGun1110: { mode: "off" } })), [zombies]);
  assert.deepEqual(rows("2019-11-06T00:00:00Z", season11({ fortnitemares2019: { mode: "off" } }), v1101), []);
});

test("The Storm King, The Combine and Gun Fright: their tiles, teams, switches and Original dates", () => {
  const solo = (ids, settings, iso = "2019-10-30T12:00:00Z", build = v1110) => withConfig(season11(), () => inBuild(build, () => ids.map((id) => ltmOn(id, build, settings, at(iso)))));
  const modes = ["stormKing", "theCombineHalloween"];
  assert.deepEqual(solo(modes, {}), [true, true], "on by default");
  assert.deepEqual(solo(modes, { matchmakingModes: { stormKing: false } }), [false, true]);
  assert.deepEqual(solo(modes, {}, undefined, v1101), [false, false]);
  for (const [iso, expected] of [["2019-10-28T12:00:00Z", false], ["2019-10-29T12:00:00Z", true], ["2019-11-05T12:00:00Z", true], ["2019-11-05T15:00:00Z", false]]) {
    assert.deepEqual(solo(modes, { ltmOriginalDates: true }, iso), [expected, expected], iso);
  }
  assert.deepEqual(playlistTeamsOf("9901083:0:NAE:playlist_dadbro_squads", v1110), { maxTeamCount: 1, maxTeamSize: 16, maxSquadSize: 4 });
  assert.deepEqual(playlistTeamsOf("9901083:0:NAE:playlist_crucible_solo", v1110), { maxTeamCount: 1, maxTeamSize: 1, maxSquadSize: 1 });
  const lobby = withConfig(season11(), () => inBuild(v1110, () => ltmFrontEndPlaylists(v1110, {}, at("2019-10-30T12:00:00Z")))).map(({ name, enabled }) => (enabled ? name : null));
  for (const name of ["Playlist_DADBRO_Squads", "Playlist_Crucible_Solo", "Playlist_Respawn_24"]) assert.ok(lobby.includes(name), name);
  // Gun Fright is BluDrive's island: offered once an admin sets an imported island's code for it.
  const gunFright = creativeIslandLtms1110[0];
  assert.deepEqual([gunFright.playlistName, gunFright.playlistTeams], ["Playlist_Creative_Hyena_G", { maxTeamCount: 2, maxTeamSize: 2, maxSquadSize: 2 }]);
  assert.deepEqual(solo([gunFright.id], { matchmakingModes: { [gunFright.id]: true } }), [false]);
  assert.deepEqual(solo([gunFright.id], { matchmakingModes: { [gunFright.id]: true }, creativeLtmIslands: { Playlist_Creative_Hyena_G: ["1234-5678-9012"] } }), [true]);
  assert.match(epicPlaylistImageOf("Playlist_DADBRO_Squads", v1110), /11BR_LTM_ModeTile/);
  assert.match(epicPlaylistImageOf("Playlist_Creative_Hyena_G", v1110), /GunFright/);
});

test("The Fortnitemares challenges: the Storm Sail for beating the Storm King, his banner and spray, the loading screen for all six", () => {
  withConfig(season11(), () => withStore((on) => {
    on(v1110, (session) => {
      athenaQuestLogin(session);
      const items = () => Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
      for (const bundle of ["challengebundle:questbundle_event_s11_fnm", "challengebundle:questbundle_event_hyena"]) assert.ok(items().includes(bundle), bundle);
      assert.equal(items().includes("challengebundle:questbundle_style_phantom"), false, "the Wrath Challenges are the outfit's owners'");
      recordMatchProgress(session, 1069, { place: 2, kills: 0, maxTeamSize: 16 });
      assert.equal(items().includes("athenaglider:umbrella_storm"), false);
      recordMatchProgress(session, 2, { place: 1, kills: 0, maxTeamSize: 1 });
      assert.equal(items().includes("athenaglider:umbrella_storm"), false, "a solo win isn't the Storm King");
      recordMatchProgress(session, 1069, { place: 1, kills: 0, maxTeamSize: 16 });
      assert.ok(items().includes("athenaglider:umbrella_storm"));
      for (const [statName, count] of [["fortnitemares_br_damage_dadbro_ws", 10000], ["fortnitemares_br_revive_players_during_dadbro", 3],
        ["fortnitemares_br_destroy_haunted_items", 5], ["fortnitemares_br_unhide_near_enemy", 1], ["fortnitemares_br_search_chests_farm", 1],
        ["fortnitemares_br_search_chests_forest", 1]]) advanceAthenaObjectives(session, [{ statName, count }]);
      assert.ok(items().includes("athenadance:spid_176_storm"));
      assert.equal(items().includes("athenaloadingscreen:lsid_207_fortnitemares"), false, "five of six");
      advanceAthenaObjectives(session, [{ statName: "fortnitemares_br_search_chests_ghosttown", count: 1 }]);
      assert.ok(items().includes("athenaloadingscreen:lsid_207_fortnitemares"));
      assert.ok(Object.values(session.profile("profile0").profile.items).some(({ templateId }) => templateId === "HomebaseBannerIcon:Storm"));
      // Creative Curse: a style of the Back Board, which it gives to whoever lacks it.
      for (const [statName, count] of [["hyena_eliminate_g", 7], ["hyena_damage_ar_g", 500], ["hyena_pistol_sr_g", 300]]) advanceAthenaObjectives(session, [{ statName, count }]);
      const board = Object.values(session.profile("athena").profile.items).find(({ templateId }) => templateId.toLowerCase() === "athenabackpack:bid_278_vigilanteboard");
      assert.ok(board?.attributes.variants.some(({ owned }) => owned.length), "the Back Board with a style");
      grantCosmetic(session, "AthenaCharacter:cid_599_athena_commando_m_phantom");
      athenaQuestLogin(session);
      assert.ok(items().includes("challengebundle:questbundle_style_phantom"));
    });
  }));
});

test("Creative Curse's later challenges come a day and two after its start by Epic's dates, all at once as the build ran it", () => {
  const day = (iso, config) => withConfig(config, () => creativeCurseDay(at(iso), v1110));
  assert.equal(day("2019-10-30T00:00:00Z", season11()), Infinity);
  const dates = season11({ creativeCurse2019: { mode: "dates" } });
  assert.deepEqual(["2019-10-28T00:00:00Z", "2019-10-29T12:00:00Z", "2019-10-30T12:00:00Z", "2019-10-31T12:00:00Z"].map((iso) => day(iso, dates)), [null, 0, 1, 2]);
});

test("11.10's item shop from 29 October to 4 November 2019: its own cosmetics, Update v11.10's shop of the day, the Cryptic Curse Bundle", () => {
  const shop = { mode: "fnbr", seasonStarts: { 11: "2019-10-15" } };
  const sold = (day, build = v1110) => inBuild(build, () => Object.values(itemShopOffers(at(`${day}T12:00:00Z`), shop)).flat());
  const ids = (day, build) => sold(day, build).map(({ templateId }) => templateId);
  const wrath = "AthenaCharacter:cid_599_athena_commando_m_phantom";
  for (const day of ["2019-10-29", "2019-10-30", "2019-11-04"]) {
    const bundle = sold(day).find(({ templateId }) => templateId === wrath);
    assert.deepEqual([bundle.title, bundle.price, bundle.itemGrants.map(({ templateId }) => templateId)],
      ["Cryptic Curse Bundle", 1600, [wrath, "AthenaBackpack:bid_395_phantom", "AthenaPickaxe:pickaxe_id_305_phantom1h"]], day);
    assert.match(bundle.displayAssetPath, /DA_Featured_CrypticCurseBundle/);
    assert.equal(ids(day, v1101).includes(wrath), false, "not on 11.01");
  }
  assert.ok(ids("2019-10-29").includes("AthenaPickaxe:pickaxe_id_309_storm"), "the Storm King Fist");
  assert.equal(ids("2019-10-29", v1101).some((id) => /cid_56\d|pickaxe_id_309/.test(id)), false);
  assert.ok(["2019-10-31", "2019-11-01", "2019-11-02", "2019-11-03"].every((day) => ids(day).length >= 13));
});

test("The Season 11 starter pack is The Wavebreaker Pack; The Final Reckoning Pack and the Darkfire Bundle on their days", () => {
  const offered = (iso, build) => withConfig(season11(), () => inBuild(build, () => currencyOffers("a1110000000000000000000000000001", { stats: { attributes: {} } }, at(iso))))
    .filter(({ offerId }) => /^core_(starter|bundle)/.test(offerId)).map(({ offerId }) => offerId);
  assert.deepEqual(offered("2019-10-20T00:00:00Z", v1101), ["core_starter_br_s11"]);
  assert.deepEqual(offered("2019-10-30T00:00:00Z", v1110), ["core_starter_br_s11", "core_bundle_br_finalreckoning"]);
  assert.deepEqual(offered("2019-11-06T00:00:00Z", v1110), ["core_starter_br_s11", "core_bundle_br_finalreckoning", "core_bundle_br_darkfire"]);
  assert.deepEqual(offered("2019-11-12T00:00:00Z", v1101), ["core_starter_br_s11"]);
  assert.deepEqual(offered("2019-10-30T00:00:00Z", v1100), ["core_starter_br_s11"]);
  const offer = withConfig(season11(), () => inBuild(v1110, () => currencyOffers("a1110000000000000000000000000001", { stats: { attributes: {} } }, at("2019-10-30T00:00:00Z"))))
    .find(({ offerId }) => offerId === "core_starter_br_s11");
  assert.deepEqual([offer.title, offer.metaInfo, offer.displayAssetPath], ["The Wavebreaker Pack", { MtxQuantity: "600", MtxBonus: "100" },
    "/Game/Catalog/DisplayAssets/DA_Featured_BulletBlueF_Bundle.DA_Featured_BulletBlueF_Bundle"]);
  // Buying each gives its cosmetics, and V-Bucks from the starter pack alone.
  withConfig(season11(), () => withStore((on) => on(v1110, (session) => {
    const bought = (offerId) => grantRealMoneyOffer(session, findRealMoneyOffer(offerId)).map(({ templateId }) => templateId.split(":")[0]);
    assert.deepEqual(bought("core_starter_br_s11").sort(), ["AthenaBackpack", "AthenaCharacter", "AthenaPickaxe", "Currency", "Currency"]);
    assert.deepEqual(bought("core_bundle_br_finalreckoning").sort(), [...Array(3).fill("AthenaBackpack"), ...Array(3).fill("AthenaCharacter")]);
    assert.equal(bought("core_bundle_br_darkfire").length, 13);
  })));
});

test("11.10 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles, the world, the friends", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "StormKing1110");
    const headers = { "User-Agent": userAgent1110, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    for (const flag of [lobbySeason11, season11Fortnitemares1, ...island, ...curse]) assert.ok(activeEvents.some(({ eventType }) => eventType === flag), flag);
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    assert.equal((await go("GET", "/content/api/pages/fortnite-game")).status, 200);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "STWSpecialEventStoreFront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    for (const route of [`/friends/api/v1/${player.accountId}/summary`, `/friends/api/v1/${player.accountId}/blocklist`,
      `/friends/api/v1/${player.accountId}/recent/Fortnite`, `/friends/api/v1/${player.accountId}/settings`,
      `/presence/api/v1/Fortnite/${player.accountId}/last-online`]) assert.equal((await go("GET", route)).status, 200, route);
    // The loot and fiends follow the admin's switch in the hotfix, for the game and the gameserver alike.
    const rocketLauncher = "+DataTable=/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client;RowUpdate;WorldList.ApolloLoot.Weapon.Rocket.01;Weight;0.7";
    const game = async () => String((await go("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).body).split("\r\n");
    assert.equal((await game()).includes(rocketLauncher), false);
    assert.equal((await go("POST", "/admin/api/events/dated-flags", { event: "fortnitemares2019", mode: "off" })).status, 200);
    assert.ok((await game()).includes(rocketLauncher));
    assert.ok((await game()).includes("+CurveTable=/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData;RowUpdate;Default.FrogStalker.Enabled;0;0"));
    const after = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0].activeEvents.map(({ eventType }) => eventType);
    assert.equal(after.includes(halloween2019), false);
    assert.throws(() => backend.unknownLog(v1110), "no request went unanswered");
  } finally {
    backend.close();
  }
});
