import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { galileo1130States, galileoChallenges1130States, galileoChallengesFlagsNow, galileoLive1130States, galileoLootRows, galileoStates } from "../src/events/galileo2019.js";
import { datedEvent, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { eventPlaylistLock } from "../src/events/eventplaylists.js";
import { eventCard } from "../src/admin/eventschedules.js";
import { ltmModes } from "../src/events/ltms.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { activeEventFlags, coinCollectXPCalendarEvent, configureEvents, dungeonsFlag, galileoCrashes, galileoEventStage, galileoRiskyReels, lobbySeason11,
  lteCoinCollectXP, lteGalileo, lteGalileoFeats } from "../src/events/events.js";
import { update1120Rows } from "../src/events/update1120.js";
import { lootHotfixSection } from "../src/events/contentupdates.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { dailyRuntimeOptions } from "../src/profiles/athena.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4, stormKingLandmark } from "../src/events/hexsylvania2019.js";
import { eventSchedules } from "../src/admin/eventschedules.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { frostnite2019LineQuests, frostnite2019WeekNow, frostnite2019Weeks, season11Frostnite } from "../src/events/frostnite2019.js";
import { season11WinterFest1, season11WinterFest2, winterLlama2019 } from "../src/events/hollyjollyransom.js";
import { eventQuestLine, isEndedEventQuest } from "../src/events/quests.js";
import { getQuest } from "../src/gamedata/quests.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreOffers } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { crackshotId, kidnappedGenerator, protectThePresentsGenerator } from "../src/world/crackshot.js";
import { frostniteId } from "../src/world/frostnite.js";
import { worldInfo } from "../src/world/theaters.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.30 (CL-10708866, Update v11.30, 10 December 2019), Chapter 2 Season 1's seventh build, on its own data
// (gamedata/10708866).
const v1130 = "10708866";
const v1121 = "10481509";
const userAgent1130 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.30-CL-10708866";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("11.30 is CL-10708866 on its own data, Chapter 2 Season 1's Battle Pass as 11.21's", () => {
  assert.equal(versionOf(v1130), "11.30");
  assert.deepEqual(allowedBuildList(["11.30"]), [v1130]);
  assert.equal(dataBuild(v1130), v1130);
  assert.equal(dataBuild(v1121), v1121, "11.21 keeps its own data");
  assert.equal(releasedOn(v1130), Date.UTC(2019, 11, 10));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard]);
  assert.deepEqual(pass(v1130), pass(v1121));
  assert.deepEqual(dailyRuntimeOptions(v1130), ["bShowAthenaDailyQuests=true"]);
});

test("11.30's data: the holiday and Star Wars cosmetics, the Star Wars Challenges' schedules", () => {
  const now = inBuild(v1130, athenaCosmetics);
  const before = inBuild(v1121, athenaCosmetics);
  const added = Object.keys(now).filter((id) => !before[id]);
  for (const id of ["AthenaCharacter:cid_628_athena_commando_m_holidaytime", "AthenaCharacter:cid_640_athena_commando_m_tacticalbear",
    "AthenaBackpack:bid_428_galileoferry_28uz3"]) assert.ok(added.includes(id), id);
  const schedules = inBuild(v1130, athenaChallengeSchedules);
  assert.equal(schedules.season11_schedule_event_galileo.eventName, lteGalileo);
  assert.equal(schedules.season11_schedule_event_galileo_feats.eventName, lteGalileoFeats);
  assert.equal(inBuild(v1121, athenaChallengeSchedules).season11_schedule_event_galileo, undefined, "11.21's data has none of it");
});

test("11.30 keeps 11.21's lobby, intro, Dungeons, Team Rumble, Playground, Creative, tutorial and Arena; The Door to Darkness left", () => {
  for (const mode of ["dates", "on"]) withConfig({ mode: "auto", hexsylvania2019: mode }, () => {
    const flags = activeEventFlags(v1130);
    for (const flag of [season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4, stormKingLandmark]) {
      assert.equal(flags.includes(flag), false, `Update v11.30 ended Fortnitemares 2019 in Save the World (${flag}, ${mode})`);
      assert.ok(activeEventFlags(v1121).includes(flag) || mode === "dates", flag);
    }
  });
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1130);
    for (const flag of [lobbySeason11, dungeonsFlag]) assert.ok(flags.includes(flag), flag);
    assert.equal(flags.includes(season11Fortnitemares1), false, "Update v11.30 ended The Door to Darkness");
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1130, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "tutorial", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1130) && Number(v1130) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1130), 11);
  assert.deepEqual(buildPlaylists[v1130], buildPlaylists[v1121]);
});

test("11.30's paks have the Tactical Shotgun's headshots at the Pump's 2.0, so Update v11.20's hotfix row isn't sent", () => {
  assert.deepEqual(update1120Rows(v1130), []);
  assert.equal(update1120Rows(v1121).length, 5);
});

const at = (iso) => new Date(iso);
const season11 = (dated = {}, more = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, datedFlags: sanitizeDatedFlags(dated), ...more });

test("The Star Wars event's Risky Reels on 11.30: the finished drive-in on the 14th, the crash sites after the event, Risky Reels back on the 15th", () => {
  const on = (iso, config, build = v1130) => withConfig(config, () => (galileo1130States(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  assert.deepEqual([galileoEventStage, galileoCrashes, galileoRiskyReels], ["Gal_004", "Gal_Crashes", "Risky_001"], "the map's keys");
  assert.deepEqual(on("2019-12-13T12:00:00Z", season11()), []);
  assert.deepEqual(on("2019-12-14T14:00:00Z", season11()), ["Gal_004"]);
  assert.deepEqual(on("2019-12-14T19:40:00Z", season11()), ["Gal_004", "Gal_Crashes"]);
  assert.deepEqual(on("2019-12-16T12:00:00Z", season11()), ["Gal_Crashes", "Risky_001"]);
  assert.deepEqual(on("2019-12-16T12:00:00Z", season11(), v1121), [], "11.21's paks have none of it");
  assert.deepEqual(on("2019-12-16T12:00:00Z", season11({ galileo1130: { mode: "off" } })), []);
  assert.deepEqual(withConfig(season11(), () => galileoStates(at("2019-12-16T12:00:00Z"), v1130)), [], "11.21's works aren't 11.30's");
});

test("Live at Risky Reels on 11.30: GALCD's lead-up to 19:00 UTC on 14 December 2019, GAL's show to 19:40, its playlist alone around it", () => {
  const types = (iso, config = season11(), build = v1130) => withConfig(config, () => (galileoLive1130States(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  assert.deepEqual(datedEvent("galileoLive1130").steps.map(({ id }) => id), ["countdown", "event"]);
  assert.deepEqual(types("2019-12-14T13:00:00Z"), []);
  assert.deepEqual(types("2019-12-14T18:30:00Z"), ["GALCD"]);
  assert.deepEqual(types("2019-12-14T19:05:00Z"), ["GAL"]);
  assert.deepEqual(types("2019-12-14T19:40:00Z"), []);
  assert.deepEqual(types("2019-12-14T19:05:00Z", season11(), v1121), [], "11.21 hasn't it");
  assert.deepEqual(types("2019-12-14T19:05:00Z", season11({ galileoLive1130: { mode: "off" } })), []);
  const show = withConfig(season11(), () => galileoLive1130States(at("2019-12-14T19:05:00Z"), v1130))[0].events.find(({ eventType }) => eventType === "GAL");
  assert.equal(show.activeSince, "2019-12-14T19:00:00.000Z", "the gameserver times the show from GAL's start");
  const card = eventCard("galileoLive1130");
  assert.deepEqual([card.ranges, card.flags], [[[10708866, 10708866]], ["GALCD", "GAL"]]);
});

test("Live at Risky Reels on the admin's times: Start now plays the show then, Playlist_Music_High alone from 30 minutes before", () => {
  const schedule = shiftedDatedSchedule(datedEvent("galileoLive1130"), { startAt: "2026-12-06T20:00:00.000Z" });
  withConfig(season11({ galileoLive1130: { mode: "custom", schedule } }), () => {
    const types = (iso) => inBuild(v1130, () => (galileoLive1130States(at(iso))[0]?.events ?? []).map(({ eventType }) => eventType).sort());
    assert.deepEqual(types("2026-12-06T19:58:00Z"), ["GALCD"]);
    assert.deepEqual(types("2026-12-06T20:01:00Z"), ["GAL"]);
    assert.equal(eventPlaylistLock(v1130, {}, at("2026-12-06T19:20:00Z")), null);
    assert.equal(eventPlaylistLock(v1130, {}, at("2026-12-06T19:31:00Z"))?.ltm, "galileoLive");
    assert.equal(eventPlaylistLock(v1130, {}, at("2026-12-06T20:39:00Z"))?.ltm, "galileoLive");
    assert.equal(eventPlaylistLock(v1130, {}, at("2026-12-06T20:41:00Z")), null);
    assert.equal(eventPlaylistLock(v1130, { lockEventPlaylists: false }, at("2026-12-06T20:01:00Z")), null);
    assert.equal(eventPlaylistLock(v1121, {}, at("2026-12-06T20:01:00Z")), null);
    const modes = ltmModes(v1130, { matchmakingModes: { solo: true } }, at("2026-12-06T20:01:00Z"));
    assert.deepEqual([modes.galileoLive, modes.solo], [true, false]);
  });
});

test("Start now on Live at Risky Reels brings Epic's day with it: the event's stage, then the crash sites and the Star Wars Challenges after the show (#495)", () => {
  const schedule = shiftedDatedSchedule(datedEvent("galileoLive1130"), { startAt: "2026-12-06T20:00:00.000Z" });
  const live = { galileoLive1130: { mode: "custom", schedule } };
  const stage = (iso, dated = live) => withConfig(season11(dated), () => (galileo1130States(at(iso), v1130)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const flags = (iso, dated = live) => withConfig(season11(dated), () => galileoChallengesFlagsNow(at(iso), v1130).sort());
  assert.deepEqual(stage("2026-12-06T19:55:00Z"), ["Gal_004"], "the finished drive-in from Epic's morning before the show");
  assert.deepEqual(flags("2026-12-06T20:05:00Z"), []);
  assert.deepEqual(stage("2026-12-06T20:41:00Z"), ["Gal_004", "Gal_Crashes"], "the crash sites from the show's end");
  assert.deepEqual(flags("2026-12-06T20:41:00Z"), ["CalendarEvent_Season11_Galileo", "CalendarEvent_Season11_Galileo_Feats", lteGalileo, lteGalileoFeats].sort());
  assert.deepEqual(stage("2026-12-08T12:00:00Z"), ["Gal_Crashes", "Risky_001"]);
  assert.deepEqual(flags("2026-12-15T21:00:00Z"), [], "the challenges' Epic length");
  assert.deepEqual(stage("2026-12-06T20:41:00Z", { ...live, galileo1130: { mode: "off" } }), [], "the card's own Off holds");
  assert.deepEqual(flags("2026-12-06T20:41:00Z", { ...live, galileoChallenges1130: { mode: "off" } }), []);
  assert.deepEqual(stage("2026-12-06T20:41:00Z", {}), [], "on Epic's dates nothing moves");
});

test("The lightsabers in floor loot and chests on 11.30 from the show's end, with the crash sites: Epic's dates, Start now, the switch", () => {
  const rows = (iso, config, build = v1130) => withConfig(config, () => galileoLootRows(build, at(iso)));
  const sabers = ["Shotgun.24", "Shotgun.25", "Shotgun.26", "Shotgun.27", "HighShotgun.22", "HighShotgun.23", "HighShotgun.24", "HighShotgun.25"]
    .map((row) => ({ table: "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client", row: `WorldList.AthenaLoot.Weapon.${row}`,
      column: "Weight", value: 0.016, dataTable: true }));
  assert.deepEqual(rows("2019-12-14T19:05:00Z", season11()), [], "not during the show");
  assert.deepEqual(rows("2019-12-14T19:40:00Z", season11()), sabers);
  assert.deepEqual(rows("2019-12-20T12:00:00Z", season11()), sabers);
  assert.deepEqual(rows("2019-12-20T12:00:00Z", season11(), v1121), [], "11.21's paks have none");
  assert.deepEqual(rows("2019-12-20T12:00:00Z", season11({ galileo1130: { mode: "off" } })), []);
  assert.deepEqual(rows("2019-12-20T12:00:00Z", season11({}, { season4Flags: { overrides: { Gal_Crashes: "off" } } })), [], "the crash sites' switch off");
  assert.deepEqual(rows("2019-12-10T12:00:00Z", season11({}, { season4Flags: { overrides: { Gal_Crashes: "on" } } })), sabers, "the crash sites' switch on");
  const schedule = shiftedDatedSchedule(datedEvent("galileoLive1130"), { startAt: "2026-12-06T20:00:00.000Z" });
  const live = season11({ galileoLive1130: { mode: "custom", schedule } });
  assert.deepEqual(rows("2026-12-06T20:05:00Z", live), []);
  assert.deepEqual(rows("2026-12-06T20:41:00Z", live), sabers, "Start now: from the show's end");
  const ini = withConfig(season11(), () => inBuild(v1130, () => lootHotfixSection(at("2019-12-20T12:00:00Z"), null, [], galileoLootRows(v1130, at("2019-12-20T12:00:00Z")), v1130)));
  assert.ok(ini.includes("+DataTable=/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client;RowUpdate;WorldList.AthenaLoot.Weapon.Shotgun.24;Weight;0.016"));
});

test("11.30's Star Wars texts: Epic's hotfix fills the challenges', feats' and lightsabers' placeholders (#495)", () => {
  const section = textHotfixSection(v1130);
  assert.ok(section.startsWith("[/Script/FortniteGame.FortTextHotfixConfig]"));
  assert.ok(section.includes('Key="25A46AC84857E0AEB55E5F977ABAB6A4",NativeString="Set_02_G_1",LocalizedStrings=(("ar","Star Wars")'), "the challenge bundle's name");
  assert.ok(section.includes('NativeString="Set_02_F_1",LocalizedStrings=(("ar","Complete Stage 1 Challenges")'));
  assert.ok(section.includes('Key="FB820E164F221775E26BF29EE8F5969D",NativeString="Set_01_Z_A",LocalizedStrings=(("ar","I Have a Bad Feeling About This")'), "a feat");
  assert.ok(section.includes(`NativeString="Set_03_B_1",LocalizedStrings=(("ar","Rey's Lightsaber")`));
  assert.ok(!/Set_0\d_[^"]*",LocalizedStrings=\(\("ar","Set_/.test(section), "no placeholder for a placeholder");
  assert.equal(textHotfixSection(v1121), "");
});

test("The Star Wars Challenges on 11.30: 14 to 23 December 2019, with their feats", () => {
  const flags = (iso, build = v1130) => withConfig(season11(), () => galileoChallengesFlagsNow(at(iso), build).sort());
  assert.deepEqual(flags("2019-12-14T19:00:00Z"), []);
  assert.deepEqual(flags("2019-12-15T12:00:00Z"), ["CalendarEvent_Season11_Galileo", "CalendarEvent_Season11_Galileo_Feats", lteGalileo, lteGalileoFeats].sort());
  assert.deepEqual(flags("2019-12-23T14:00:00Z"), []);
  assert.deepEqual(flags("2019-12-15T12:00:00Z", v1121), []);
  assert.ok(withConfig(season11(), () => galileoChallenges1130States(at("2019-12-15T12:00:00Z"), v1130)).length > 0);
});

test("11.30 answers its login: the timeline, the content page, the catalog, the profiles, the world", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Skywalker1130");
    const headers = { "User-Agent": userAgent1130, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    assert.ok(activeEvents.map(({ eventType }) => eventType).includes(lobbySeason11));
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true", "bShowAthenaDailyQuests=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    assert.equal(String((await go("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).body).includes("Shotgun_SemiAuto_Athena_C_Ore_T03;DamageZone_Critical"), false);
    const page = (await go("GET", "/content/api/pages/fortnite-game")).body;
    assert.deepEqual(page.dynamicbackgrounds.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    assert.ok(activeEvents.map(({ eventType }) => eventType).includes(lteCoinCollectXP));
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    // The XP coins' schedule and its 64 quests, one per coin, from the login on.
    const templates = Object.values(athena.body.profileChanges[0].profile.items).map(({ templateId }) => templateId.toLowerCase());
    assert.ok(templates.includes("challengebundleschedule:season11_schedule_event_coincollect"));
    assert.equal(templates.filter((id) => id.startsWith("quest:quest_br_itemcollect_coin_sm_")).length, 64);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    assert.throws(() => backend.unknownLog(v1130), "no request went unanswered");
  } finally {
    backend.close();
  }
});

// Save the World's holidays on 11.30 (events/hollyjollyransom.js, events/frostnite2019.js, world/crackshot.js): Season 11's replay
// set so that the real clock stands at a day of Epic's season, `at` giving another moment of that replay.
const onReplay = (iso, run) => {
  // The admin's seasonStarts keeps only the day (seasonStart), so the start is a UTC midnight: the clock then stands on the day of `iso` at
  // the time of day it really is, and `at` gives the exact moments (a start at the real time of day slipped up to a day past `iso`).
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2019-10-15T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 11: new Date(start).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run((moment) => new Date(start + Date.parse(moment) - Date.parse("2019-10-15T00:00:00.000Z")));
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};
const theaterOf = (world, id) => {
  const index = world.theaters.findIndex(({ uniqueId }) => uniqueId === id);
  return index < 0 ? null : { ...world.theaters[index], missions: world.missions[index].availableMissions, alerts: world.missionAlerts[index].availableMissionAlerts };
};

test("The XP coins' flag on all of 11.30 to 11.50 (CoreV2#986), not before; Season11_Schedule_Event_CoinCollect's in each build's data", () => {
  const coins = [lteCoinCollectXP, coinCollectXPCalendarEvent];
  const served = (build, config = { mode: "auto" }) => withConfig(config, () => coins.filter((flag) => activeEventFlags(build).includes(flag)));
  for (const build of [v1130, "10800459", "11039906", "11265652"]) {
    assert.deepEqual(served(build), coins, build);
    assert.equal(inBuild(build, athenaChallengeSchedules).season11_schedule_event_coincollect.eventName, lteCoinCollectXP, build);
  }
  assert.deepEqual(served(v1121), [], "11.21's paks have no coins");
  assert.equal(inBuild(v1121, athenaChallengeSchedules).season11_schedule_event_coincollect, undefined);
  assert.ok(!served(v1130, { mode: "auto", season4Flags: { overrides: { [lteCoinCollectXP]: "off" } } }).includes(lteCoinCollectXP),
    "the admin panel's switch takes the flag off");
  assert.deepEqual(eventCard("xpCoins1130").ranges, [[10708866, 11265652]]);
});

test("Holly Jolly Ransom and Frostnite 2019 are served on 11.30 from 12 December 2019 on Season 11's replay, not on 11.21", () => {
  onReplay("2019-12-11T12:00:00Z", () => inBuild(v1130, () => {
    for (const flag of [season11WinterFest1, season11Frostnite]) assert.equal(activeEventFlags(v1130).includes(flag), false, flag);
    assert.ok(!eventQuests().includes("s11_landmark_quest_f1"));
    assert.equal(theaterOf(worldInfo(), crackshotId), null);
  }));
  onReplay("2019-12-13T12:00:00Z", () => {
    const flags = activeEventFlags(v1130);
    for (const flag of [season11WinterFest1, season11Frostnite]) assert.ok(flags.includes(flag), flag);
    assert.equal(flags.includes(season11WinterFest2), false, "Season's Hauntings isn't served");
    for (const flag of [season11WinterFest1, season11Frostnite]) assert.equal(activeEventFlags(v1121).includes(flag), false, flag);
    inBuild(v1121, () => assert.ok(!eventQuests().some((questId) => questId.startsWith("s11_holdfast") || questId === "s11_landmark_quest_f1")));
  });
  assert.equal(eventSchedules({}).filter(({ id }) => ["hollyJollyRansom", "frostnite2019"].includes(id)).length, 2);
});

test("Holly Jolly Ransom: F1 at quest login, Crackshot's Neighborhood with the Kidnapped landmark and Protect the Presents at nine levels", () => {
  onReplay("2019-12-13T12:00:00Z", () => inBuild(v1130, () => {
    for (const questId of ["s11_landmark_quest_f1", "s11_fetch_quest_f7"]) assert.ok(getQuest(questId), questId);
    assert.ok(eventQuests().includes("s11_landmark_quest_f1"));
    assert.ok(eventQuestLine(season11WinterFest1).has("s11_landmark_quest_f1"));
    const theater = theaterOf(worldInfo(), crackshotId);
    assert.deepEqual([theater.regions.length, theater.tiles.length, theater.missions.length, theater.theaterSlot], [9, 18, 18, 0]);
    assert.equal(theater.missions.filter(({ missionGenerator }) => missionGenerator === kidnappedGenerator).length, 9);
    assert.equal(theater.missions.filter(({ missionGenerator }) => missionGenerator === protectThePresentsGenerator).length, 9);
    assert.ok(theater.tiles.some(({ linkedQuests }) => linkedQuests.some(({ questDefinition }) => /S11_Landmark_Quest_F1/i.test(questDefinition))));
    assert.deepEqual(theater.alerts, []);
  }));
});

test("Frostnite 2019: its quests at quest login, its theater with Frosty Turf from 19 December, its dailies only while it runs", () => {
  onReplay("2019-12-20T12:00:00Z", (at) => inBuild(v1130, () => {
    const later = frostnite2019Weeks.filter(({ week }) => week > 4).flatMap(({ quests }) => quests);
    for (const questId of frostnite2019LineQuests.filter((questId) => !later.includes(questId))) assert.ok(getQuest(questId), questId);
    for (const questId of later) assert.ok(!getQuest(questId), `${questId} is 11.40's`);
    const quests = eventQuests();
    for (const questId of ["s11_holdfastquest_season_burner", "s11_holdfastquest_frosty_30"]) assert.ok(quests.includes(questId), questId);
    assert.ok(!quests.includes("s11_holdfastquest_merry_30"));
    assert.equal(frostnite2019WeekNow(at("2019-12-18T12:00:00Z")), null);
    assert.equal(frostnite2019WeekNow(at("2020-02-01T12:00:00Z")).name, "Superheated", "11.30's data has quests for four weeks");
    const challenges = (moment) => theaterOf(worldInfo(at(moment)), frostniteId).regions.filter(({ displayName }) => displayName.startsWith("Weekly"));
    assert.equal(challenges("2019-12-18T12:00:00Z").length, 0);
    assert.ok(challenges("2019-12-20T12:00:00Z").length > 0);
    assert.ok(challenges("2019-12-20T12:00:00Z").every(({ displayName }) => displayName.includes("Frosty Turf")));
    // 2018's theater gate (Storm Shield Defense 3, Core-Backend #578) is 7.x's: 11.30's own isn't recorded.
    assert.equal(theaterOf(worldInfo(at("2019-12-20T12:00:00Z")), frostniteId).runtimeInfo?.requirements?.questDefinition, undefined);
    assert.ok(!isEndedEventQuest("s11_holdfastquest_d1_burner"));
  }));
  onReplay("2019-12-11T12:00:00Z", () => inBuild(v1130, () => {
    assert.ok(isEndedEventQuest("s11_holdfastquest_d1_burner"), "the dailies wait for the event");
    assert.equal(theaterOf(worldInfo(), frostniteId), null);
  }));
});

test("The Winter Llama for Snowflake Tickets with a Toy weapon or Holiday Hero; the Snowball Launcher's week in the store", () => {
  onReplay("2019-12-13T12:00:00Z", (at) => inBuild(v1130, () => {
    const offer = findOffer("core_event_winter2019_llama");
    assert.deepEqual([offer.templateId, offer.price, offer.currencySubType], [winterLlama2019, 500, "AccountResource:eventcurrency_snowballs"]);
    const seen = new Set();
    for (let roll = 0; roll < 200; roll++) {
      const limited = rollContents(winterLlama2019).at(-1).templateId;
      assert.match(limited, /^(Schematic:sid_\w+_(vr|sr)_ore_t01|Hero:hid_\w+_(vr|sr)_t01)$/);
      seen.add(limited.split(":")[0]);
    }
    assert.deepEqual([...seen].sort(), ["Hero", "Schematic"]);
    const sold = (moment) => Object.values(eventStoreOffers(at(moment))).flat()
      .map(({ templateId, itemGrants }) => (templateId ?? itemGrants[0].templateId).toLowerCase());
    const launcher = "schematic:sid_launcher_grenade_winter_sr_ore_t01";
    assert.ok(sold("2019-12-13T12:00:00Z").includes(launcher));
    assert.ok(!sold("2019-12-20T12:00:00Z").includes(launcher));
  }));
  onReplay("2019-12-11T12:00:00Z", () => inBuild(v1130, () => assert.equal(findOffer("core_event_winter2019_llama"), undefined)));
  onReplay("2019-12-13T12:00:00Z", () => inBuild(v1121, () => assert.equal(findOffer("core_event_winter2019_llama"), undefined)));
});
