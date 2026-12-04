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

test("11.10 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles, the world, the friends", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "StormKing1110");
    const headers = { "User-Agent": userAgent1110, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(activeEvents.some(({ eventType }) => eventType === flag), flag);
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
    assert.throws(() => backend.unknownLog(v1110), "no request went unanswered");
  } finally {
    backend.close();
  }
});
