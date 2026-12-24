import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { eventCard } from "../src/admin/eventschedules.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { candyConversion } from "../src/events/candyllamas.js";
import { season11Fortnitemares1, wildWestLlama } from "../src/events/doortodarkness.js";
import { activeEventFlags, activeMiniBosses, configureEvents, lobbySeason11, passiveStorms } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { ltms } from "../src/events/ltms.js";
import { eventQuestLine } from "../src/events/quests.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, maxSeasonLevel } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { storefronts } from "../src/store/catalog.js";
import { eventStoreEnds, eventStoreInstanceNow } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { hauntedHotelMissions, hauntedHotelRows } from "../src/world/hauntedhotel.js";
import { hexsylvaniaId } from "../src/world/hexsylvania.js";
import { worldInfo } from "../src/world/theaters.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.01 (CL-9728272, Update v11.01, 22 October 2019), Chapter 2 Season 1's second build, on its own data
// (gamedata/9728272): Save the World's The Door to Darkness, Willow and the Grave Digger's return.
const v1101 = "9728272";
const v1100 = "9603448";
const v1040 = "9380822";
const userAgent1101 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.01-CL-9728272";
const at = (iso) => new Date(iso);
const season11 = { mode: "auto", seasonStarts: { 11: "2019-10-15" } };
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1101-"));
  try {
    return run((build, work) => inBuild(build, () => {
      const session = openSession(createProfileStore(dir), "a1101000000000000000000000000001");
      const result = work(session);
      session.commit();
      return result;
    }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const offersOf = (now, name) => (storefronts(null, now).find((storefront) => storefront.name === name)?.catalogEntries ?? [])
  .map((entry) => [entry.itemGrants[0].templateId, entry.prices[0].finalPrice]);

test("11.01 is CL-9728272 on its own data, Chapter 2 Season 1's Battle Pass as 11.00's", () => {
  assert.equal(versionOf(v1101), "11.01");
  assert.deepEqual(allowedBuildList(["11.01"]), [v1101]);
  assert.equal(dataBuild(v1101), v1101);
  assert.equal(dataBuild(v1100), v1100, "11.00 keeps its own data");
  assert.equal(releasedOn(v1101), Date.UTC(2019, 9, 22));
  assert.equal(seasonName(11), "Chapter 2 Season 1 (11.00 – 11.50)");
  const season = inBuild(v1101, athenaSeason);
  const { numSeasonLevels, ...rest } = season;
  const { numSeasonLevels: levels1100, ...rest1100 } = inBuild(v1100, athenaSeason);
  assert.deepEqual(rest, rest1100, "AthenaSeason11 is 11.00's but for its level count");
  assert.deepEqual([levels1100, numSeasonLevels], [100, 1000]);
  assert.equal(inBuild(v1101, maxSeasonLevel), inBuild(v1100, maxSeasonLevel));
});

test("11.01's cosmetics: 57 that 11.00 hasn't, Teef, Chaos Agent and the Dead Ball outfits among them", () => {
  const before = inBuild(v1100, athenaCosmetics);
  const now = inBuild(v1101, athenaCosmetics);
  const added = Object.keys(now).filter((id) => !before[id]);
  assert.equal(added.length, 57);
  assert.deepEqual(Object.keys(before).filter((id) => !now[id]), []);
  for (const id of ["AthenaCharacter:cid_584_athena_commando_m_nosh", "AthenaCharacter:cid_598_athena_commando_m_mastermind",
    "AthenaCharacter:cid_589_athena_commando_m_soccerzombiea", "AthenaDance:eid_zombiewalk", "AthenaGlider:glider_id_185_nosh"]) assert.ok(added.includes(id), id);
});

test("11.01's lobby and modes are 11.00's: the Season 11 lobby, the intro, Team Rumble, the Arena, the earlier seasons' modes", () => {
  withConfig({ mode: "auto" }, () => {
    assert.deepEqual(activeEventFlags(v1101).sort(), [lobbySeason11, season11Fortnitemares1, activeMiniBosses, passiveStorms].sort());
    assert.equal(activeEventFlags(v1100).includes(season11Fortnitemares1), false);
  });
  assert.equal(dynamicBackgroundsFor(v1101).backgrounds.backgrounds[0].stage, "season11");
  assert.deepEqual(apolloIntroRuntimeOptions(v1101, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1101) && Number(v1101) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1101), 11);
  assert.deepEqual(buildPlaylists[v1101], buildPlaylists[v1100]);
  assert.equal(epicPlaylistImageOf("Playlist_DefaultSolo", v1101), epicPlaylistImageOf("Playlist_DefaultSolo", v1100));
});

// Update v11.01's Haunted Hotel questline and its spooky Outlander (events/doortodarkness.js, world/hauntedhotel.js).
test("Save the World on 11.01: The Door to Darkness, eight quests to Willow, its missions in Hexsylvania", () => {
  withConfig({ mode: "auto" }, () => {
    inBuild(v1101, () => {
      assert.deepEqual(eventQuests(), ["s11_intro_quest", "s11_landmark_quest_e1"]);
      assert.equal(eventQuestLine(season11Fortnitemares1).size, 8);
      const paid = { gold: 0, candy: 0 };
      let questId = "s11_landmark_quest_e1";
      const line = [];
      while (questId) {
        const quest = getQuest(questId);
        line.push(questId);
        for (const { templateId, quantity } of quest.rewards) {
          if (templateId === "AccountResource:eventcurrency_scaling") paid.gold += quantity;
          if (templateId === "AccountResource:eventcurrency_candy") paid.candy += quantity;
        }
        questId = quest.hiddenRewards?.[0]?.templateId.slice("Quest:".length);
      }
      assert.equal(line.length, 8);
      assert.deepEqual(paid, { gold: 200, candy: 1500 }, "the Fortnite Wiki's totals");
      assert.deepEqual(getQuest(line.at(-1)).rewards, [{ quantity: 1, templateId: "Hero:hid_outlander_031_halloweenoutlander_sr_t01" }]);
      assert.equal(getItem("Hero:hid_outlander_031_halloweenoutlander_sr_t01").name, "Willow");

      const world = worldInfo(at("2026-12-03T12:00:00Z"));
      const theater = world.theaters.find(({ uniqueId }) => uniqueId === hexsylvaniaId);
      const missions = world.missions.find(({ theaterId }) => theaterId === hexsylvaniaId).availableMissions;
      assert.equal(missions.length, hauntedHotelMissions.length * hauntedHotelRows.length);
      for (const { generator, zoneTheme, quests } of hauntedHotelMissions) {
        const own = missions.filter(({ missionGenerator }) => missionGenerator === generator);
        assert.deepEqual(own.map(({ missionDifficultyInfo }) => missionDifficultyInfo.rowName), hauntedHotelRows);
        for (const { tileIndex, missionRewards } of own) {
          assert.equal(theater.tiles[tileIndex].zoneTheme, zoneTheme);
          assert.equal(theater.tiles[tileIndex].linkedQuests.length, quests.length);
          assert.ok(missionRewards.items.some(({ itemType }) => itemType === "AccountResource:eventcurrency_candy"));
        }
      }
    });
    inBuild("11556442", () => assert.ok(!eventQuests().includes("s11_intro_quest"), "Season 11's alone"));
    inBuild(v1100, () => {
      assert.deepEqual(eventQuests(), ["s11_intro_quest"], "We're Back!, for a Hero Recruitment Voucher");
      assert.equal(worldInfo(at("2026-12-03T12:00:00Z")).theaters.some(({ uniqueId }) => uniqueId === hexsylvaniaId), false);
    });
  });
  assert.deepEqual(eventCard("doorToDarkness").ranges, [[9728272, 10481509]]);
});

test("Save the World's stores on 11.00 and 11.01: JONESEE-BOT, Igor, the Wild West Llama; the Grave Digger's week on 11.01", () => {
  const graveDigger = "Schematic:sid_assault_auto_halloween_sr_ore_t01";
  withConfig(season11, () => {
    for (const build of [v1100, v1101]) {
      inBuild(build, () => {
        assert.equal(eventStoreInstanceNow(), "Season11.STWSpecialEventStoreFront");
        assert.deepEqual(offersOf(at("2019-10-25T12:00:00Z"), "STWSpecialEventStoreFront"),
          [["Hero:hid_commando_032_halloweensoldier_sr_t01", 2800], ["Hero:hid_ninja_018_sr_t01", 2800]]);
        assert.equal(eventStoreEnds(at("2019-10-25T12:00:00Z")).stwEventStoreEnd.toISOString(), "2020-02-20T00:00:00.000Z");
        const llama = storefronts(null, at("2019-10-25T12:00:00Z")).flatMap(({ catalogEntries }) => catalogEntries)
          .find((entry) => entry.itemGrants[0]?.templateId === wildWestLlama);
        assert.deepEqual([llama.prices[0].currencySubType, llama.prices[0].finalPrice], ["AccountResource:eventcurrency_candy", 500]);
        assert.equal(candyConversion.due(), false, "Candy is the season's ticket: it isn't turned into 2017's llamas");
      });
    }
    const sold = (iso, build) => inBuild(build, () => offersOf(at(iso), "STWRotationalEventStorefront").filter(([templateId]) => templateId === graveDigger));
    assert.deepEqual(sold("2019-10-23T12:00:00Z", v1101), []);
    assert.deepEqual(sold("2019-10-24T00:00:00Z", v1101), [[graveDigger, 1680]]);
    assert.deepEqual(sold("2019-10-30T23:00:00Z", v1101), [[graveDigger, 1680]]);
    assert.deepEqual(sold("2019-10-31T00:00:00Z", v1101), []);
    assert.deepEqual(sold("2019-10-25T12:00:00Z", v1100), [], "11.00's store didn't have it");
  });
  withConfig({ mode: "auto" }, () => assert.equal(inBuild(v1040, () => candyConversion.due()), true, "10.40 converts as before"));
});

test("11.01's item shop: its days sell its own cosmetics, the Dead Ball outfits with their back bling; 11.00's doesn't have them", () => {
  const shop = { mode: "fnbr", seasonStarts: { 11: "2019-10-15" } };
  const teamOf = (build) => inBuild(build, () => itemShopOffers(at("2019-10-27T12:00:00Z"), shop).BRWeeklyStorefront
    .filter(({ templateId }) => /_soccerzombie/.test(templateId)));
  const team = teamOf(v1101);
  assert.equal(team.length, 8);
  for (const offer of team) {
    assert.equal(offer.price, 1200);
    assert.match(offer.itemGrants[1].templateId, /^AthenaBackpack:bid_39[01]_soccerzombie(fe)?male$/);
  }
  assert.deepEqual(teamOf(v1100), []);
});

// 11.01's Season11_Feat_Bundle has no Feat_Season11_HideDumpster, in its paks and Core's server assets pak: 42 places, 11.00's 43.
test("The Career feats' token follows the build: an 11.00 account's places move on 11.01 and back, the Dumpster's kept", () => {
  const feats = (build) => inBuild(build, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual([feats(v1100).length, feats(v1101).length], [43, 42]);
  assert.deepEqual(feats(v1101), feats(v1100).filter((quest) => quest !== "feat_season11_hidedumpster"));
  const token = (session) => Object.values(session.profile("athena").profile.items)
    .find(({ templateId }) => templateId.toLowerCase() === "challengebundlecompletiontoken:challengebundleprogresstracker").attributes;
  const done = (session, build) => {
    const { completion_times: times, completion_bits: bits } = token(session);
    const byTime = feats(build).filter((_, index) => times[index] > 0);
    assert.deepEqual(feats(build).filter((_, index) => (bits[index >> 5] & (1 << (index & 31))) !== 0), byTime);
    assert.equal(times.length, feats(build).length);
    return byTime;
  };
  withStore((on) => {
    on(v1100, (session) => {
      athenaQuestLogin(session);
      for (const statName of ["Feat_Season11_LandedFirstTime", "feat_s11_hidedumpster", "Feat_Season11_EatFlopper"]) advanceAthenaObjectives(session, [{ statName, count: 1 }]);
      assert.deepEqual(done(session, v1100), ["feat_season11_landedfirsttime", "feat_season11_hidedumpster", "feat_season11_eatflopper"]);
    });
    on(v1101, (session) => {
      athenaQuestLogin(session);
      assert.deepEqual(done(session, v1101), ["feat_season11_landedfirsttime", "feat_season11_eatflopper"]);
      advanceAthenaObjectives(session, [{ statName: "Feat_Season11_EatFlooper", count: 1 }]);
      assert.deepEqual(done(session, v1101), ["feat_season11_landedfirsttime", "feat_season11_eatflooper", "feat_season11_eatflopper"]);
    });
    on(v1100, (session) => {
      athenaQuestLogin(session);
      assert.deepEqual(done(session, v1100), ["feat_season11_landedfirsttime", "feat_season11_hidedumpster", "feat_season11_eatflooper", "feat_season11_eatflopper"]);
    });
  });
});

test("11.01 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles and the world", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "HauntedHotel1101");
    const headers = { "User-Agent": userAgent1101, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(activeEvents.some(({ eventType }) => eventType === flag), flag);
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    assert.equal((await go("GET", "/content/api/pages/fortnite-game")).body.dynamicbackgrounds.backgrounds.backgrounds[0].stage, "season11");
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "STWSpecialEventStoreFront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal("coreCareerFeats" in athena.body.profileChanges[0].profile, false);
    const campaign = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {});
    const quests = Object.values(campaign.body.profileChanges[0].profile.items).map(({ templateId }) => templateId.toLowerCase());
    assert.ok(quests.includes("quest:s11_landmark_quest_e1"), "the quest login gives Night 1");
    const world = await go("GET", "/fortnite/api/game/v2/world/info");
    assert.ok(world.body.theaters.some(({ uniqueId }) => uniqueId === hexsylvaniaId));
    assert.throws(() => backend.unknownLog(v1101), "no request went unanswered");
  } finally {
    backend.close();
  }
});
