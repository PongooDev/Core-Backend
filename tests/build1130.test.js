import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { galileo1130States, galileoChallenges1130States, galileoChallengesFlagsNow, galileoStates } from "../src/events/galileo2019.js";
import { activeEventFlags, configureEvents, dungeonsFlag, galileoCrashes, galileoEventStage, galileoRiskyReels, lobbySeason11, lteGalileo,
  lteGalileoFeats } from "../src/events/events.js";
import { update1120Rows } from "../src/events/update1120.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { dailyRuntimeOptions } from "../src/profiles/athena.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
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
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    assert.throws(() => backend.unknownLog(v1130), "no request went unanswered");
  } finally {
    backend.close();
  }
});
