import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { resetBattlePass } from "../src/battlepass/reset.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { activeEventFlags, configureEvents, lobbySeason11, lobbySeason13, lobbyStwSeason12, partyRoyaleStageCalendarEvent } from "../src/events/events.js";
import { waterLevelNow } from "../src/events/floodwater.js";
import { giantWhirlpoolStates } from "../src/events/whirlpool.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { hitTheRoadFlag, hitTheRoadFlagServed, hitTheRoadModifiers, hitTheRoadPhase, hitTheRoadTickets, hitTheRoadWeekNow } from "../src/events/hittheroad.js";
import { ltmOn, ltms } from "../src/events/ltms.js";
import { eventQuestLine } from "../src/events/quests.js";
import { yarrrsReturnFlag, yarrrsReturnLandmarks } from "../src/events/yarrrsreturn.js";
import { update1260PluginSection } from "../src/events/update1260.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaDailyIds, athenaSeason, dailyWeight, getAthenaQuest } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, dailyRuntimeOptions, grantAthenaQuest, refreshAthenaDailies } from "../src/profiles/athena.js";
import { challengeWeekCount, configureChallenges, grantChallengeSchedule, weekPlan } from "../src/profiles/challenges.js";
import { foundersEditionOf } from "../src/profiles/founders.js";
import { completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { storefronts } from "../src/store/catalog.js";
import { currencyOffers, findRealMoneyOffer, foundersOffers, grantRealMoneyOffer, offerBlocked, starterKitsOffers } from "../src/store/currency.js";
import { eventStoreInstanceNow } from "../src/store/eventstore.js";
import { itemShopOffers, nextReplayOf, nextRotation, seasonEnd, seasonHistoryStart, seasonMoment } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { getItem } from "../src/gamedata/items.js";
import { hitTheRoadId } from "../src/world/hittheroad.js";
import { worldInfo } from "../src/world/theaters.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 13.20 (CL-13777676, Update v13.20, 30 June 2020), Chapter 2 Season 3.
const v1320 = "13777676";
const v1300 = "13649278";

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

test("13.20 carries 13.00's season, flags, flood, whirlpool, intro, Kingsman's vault and Arena", () => {
  assert.equal(versionOf(v1320), "13.20");
  assert.equal(releasedOn(v1320), Date.UTC(2020, 5, 30));
  assert.equal(seasonName(13), "Chapter 2 Season 3 (13.00 – 13.40)");
  withSeason13(() => {
    const flags = activeEventFlags(v1320);
    for (const flag of [lobbySeason11, lobbySeason13, lobbyStwSeason12, partyRoyaleStageCalendarEvent]) assert.ok(flags.includes(flag), flag);
    for (const iso of ["2020-06-30T12:00:00Z", "2020-07-05T12:00:00Z", "2020-07-19T12:00:00Z", "2020-07-31T12:00:00Z", "2020-08-20T12:00:00Z"]) {
      assert.equal(waterLevelNow(at(iso), v1320), waterLevelNow(at(iso), v1300), iso);
    }
    assert.equal(waterLevelNow(at("2020-07-05T12:00:00Z"), v1320), 6);
    const whirlpool = (iso) => (giantWhirlpoolStates(at(iso), v1320)[0]?.events ?? []).map(({ eventType }) => eventType);
    assert.deepEqual([whirlpool("2020-07-31T12:00:00Z"), whirlpool("2020-08-01T15:00:00Z")], [["WHPL1"], []]);
  });
  assert.ok(apolloIntroBuilds.includes(Number(v1320)));
  assert.match(update1260PluginSection(v1320), /\+DisabledPlugins=Mantis/);
  assert.equal(arenaSeasonOf(v1320), 13);
  assert.ok(inRange(eventCard("season13").ranges[0], v1320));
  for (const id of ["teamRumbleSeason13", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "partyRoyale", "tournamentS13Trios"]) {
    assert.ok(inRange(ltms.find((entry) => entry.id === id).builds, v1320), id);
  }
});

test("13.20's Summer Splash: nine modes, one at a time on their days, off by default, each with a tile", () => {
  const modes = ltms.filter(({ id, builds }) => /SummerSplash/.test(id) && inRange(builds, v1320));
  assert.deepEqual(modes.map(({ playlistName, playlistId }) => [playlistName, playlistId]), [["Playlist_Sneaky_Solo", 260],
    ["Playlist_HighExplosives_Squads", 24], ["Playlist_Close_Duos", 45], ["Playlist_Close_Squads", 46], ["Playlist_Snipers_Solo", 39],
    ["Playlist_Snipers_Duos", 40], ["Playlist_Unvaulted_Duos", 331], ["Playlist_Unvaulted_Squads", 332], ["Playlist_Blitz_Solo", 36]]);
  modes.forEach(({ id, builds, original, playlistName }, index) => {
    assert.deepEqual(builds, [Number(v1320), 14113327], id);
    assert.equal(original[0].start, `2020-07-${String(6 + index * 2).padStart(2, "0")}T14:00:00Z`, id);
    if (index) assert.equal(original[0].start, modes[index - 1].original[0].end, id);
    assert.equal(ltmOn(id, v1320, { matchmakingModes: {} }, at("2020-07-07T12:00:00Z")), false, id);
    assert.equal(ltmOn(id, v1320, { matchmakingModes: { [id]: true } }, at("2020-07-07T12:00:00Z")), true, id);
    assert.ok(epicPlaylistImageOf(playlistName, v1320), playlistName);
  });
  const held = buildPlaylists[v1320];
  assert.equal(Object.keys(held).length, 77);
  for (const name of ["Playlist_Vamp_Squad", "Playlist_Close_Squad", "Playlist_Toss_Squads"]) assert.ok(!(name in held), name);
  assert.equal(epicPlaylistImageOf("Playlist_Unvaulted_Duos", v1300), epicPlaylistImageOf("Playlist_Unvaulted_Duos", v1320), "13.00 has it too (Core-Backend #591)");
});

const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const client = (port, player, agent, profileId) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, body: response.body, profile: response.body?.profileChanges?.[0]?.profile };
};

test("13.20 is CL-13777676 on its own data: 13.00's season, its new cosmetics, weeks 3 to 5 and the blue coins' punch card", () => {
  assert.equal(dataBuild(v1320), v1320);
  assert.equal(dataBuild(v1300), v1300);
  const [season, before] = [inBuild(v1320, athenaSeason), inBuild(v1300, athenaSeason)];
  const { dateOverrides, ...repeatableDailies } = season.repeatableDailies;
  assert.deepEqual({ ...season, repeatableDailies }, before, "the season is 13.00's, but for the Quick Challenge of 4 July");
  assert.deepEqual(dateOverrides, [{ quest: "quest_s13_repeatable_interact_fireworks_candyapple", start: "2020-07-02T13:00:00Z", end: "2020-07-06T13:00:00Z" }]);
  const cosmetics = inBuild(v1320, athenaCosmetics);
  assert.equal(cosmetics["AthenaCharacter:cid_807_athena_commando_m_candyapple_b1u7x"].name, "Captain America");
  assert.equal(inBuild(v1300, athenaCosmetics)["AthenaCharacter:cid_807_athena_commando_m_candyapple_b1u7x"], undefined);
  const bundles = (build) => inBuild(build, athenaChallengeSchedules).season13_punchcard_schedule.bundles.map(({ bundle }) => bundle);
  assert.deepEqual(bundles(v1320).filter((bundle) => !bundles(v1300).includes(bundle)).sort(), ["questbundle_s13_punchcard_coins_blue", "questbundle_s13_punchcard_elim_shark"]);
  const count = (build, id) => inBuild(build, () => getAthenaQuest(id)).objectives[0].count;
  assert.deepEqual([count(v1300, "quest_s13_w3_q01"), count(v1320, "quest_s13_w3_q01")], [1, 7], "week 3 is finished in 13.20's data");
});

test("13.20's Quick Challenges: 13.00's 40 with its own damage counts, five open at once; the fireworks ones wait at weight 0", () => {
  inBuild(v1320, () => {
    const pool = athenaDailyIds().filter((id) => dailyWeight(id) > 0);
    assert.equal(pool.length, 40);
    assert.ok(!pool.some((id) => id.includes("fireworks")));
    assert.equal(getAthenaQuest("quest_s13_repeatable_damage").objectives[0].count, 500);
    const { dateOverrides, ...card } = athenaSeason().repeatableDailies;
    assert.equal(dateOverrides.length, 1);
    assert.deepEqual(card, { fillCount: 5, reducedXpReward: 0.1, replacedRestedXp: 12600 });
  });
  assert.deepEqual(dailyRuntimeOptions(v1320), dailyRuntimeOptions(v1300));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1320-"));
  try {
    inBuild(v1320, () => {
      const session = openSession(createProfileStore(dir), "a1320000000000000000000000000001");
      athenaQuestLogin(session);
      const open = Object.values(session.profile("athena").profile.items)
        .filter(({ templateId, attributes }) => templateId.startsWith("Quest:quest_s13_repeatable_") && attributes.quest_state === "Active");
      assert.equal(open.length, 5);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("13.20's Quick Challenges have the fireworks at Lazy Lake from 2 to 6 July of the season's replay, one of the five", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1320-"));
  try {
    inBuild(v1320, () => {
      const session = openSession(createProfileStore(dir), "a1320000000000000000000000000002");
      const openOn = (iso) => {
        refreshAthenaDailies(session, nextReplayOf(at(iso), at("2026-12-22T12:00:00Z"), null, 13));
        return Object.values(session.profile("athena").profile.items)
          .filter(({ templateId, attributes }) => /quest_s13_repeatable_/i.test(templateId) && attributes.quest_state === "Active");
      };
      const fireworks = (items) => items.filter(({ templateId }) => /interact_fireworks_candyapple$/i.test(templateId));
      for (const [iso, count] of [["2020-06-30T15:00:00Z", 0], ["2020-07-04T15:00:00Z", 1], ["2020-07-05T15:00:00Z", 1], ["2020-07-08T15:00:00Z", 0]]) {
        const open = openOn(iso);
        assert.equal(open.length, 5, iso);
        assert.equal(fireworks(open).length, count, iso);
      }
      assert.equal(getAthenaQuest("quest_s13_repeatable_interact_fireworks_candyapple").objectiveCompletionCount, 5);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("13.20's item shop sells the summer's outfits: Captain America with his shield, Cozy Chomps; 13.00's can't", () => {
  // The featured items and the Special Offers.
  const shop = (build, iso) => {
    const offers = inBuild(build, () => itemShopOffers(at(iso), { mode: "original", seasonStarts: { 13: "2020-06-17" } }));
    return [...offers.BRWeeklyStorefront, ...(offers.BRSpecialFeatured ?? [])];
  };
  const find = (offers, id) => offers.find(({ templateId }) => templateId.toLowerCase().includes(id));
  const captain = find(shop(v1320, "2020-07-03T12:00:00Z"), "cid_807_");
  assert.equal(captain.price, 2000);
  assert.deepEqual(captain.itemGrants.map(({ templateId }) => templateId.split(":")[1]), ["cid_807_athena_commando_m_candyapple_b1u7x",
    "bid_560_candyapple_wtxxo", "pickaxe_id_420_candyapplesour_jxbza"]);
  assert.equal(find(shop(v1320, "2020-07-03T12:00:00Z"), "pickaxe_id_420"), undefined, "the shield isn't sold on its own");
  assert.ok(find(shop(v1320, "2020-07-07T12:00:00Z"), "cid_803_"), "Cozy Chomps");
  assert.equal(find(shop(v1300, "2020-07-03T12:00:00Z"), "cid_807_"), undefined);
});

test("13.20's saved loadouts: a deleted one leaves an empty slot, SetRandomCosmeticLoadoutFlag, the locker's use count; 13.00 reads the same account", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Loadouts1320");
    const athena = client(backend.port, player, agentOf("13.20", v1320), "athena");
    const older = client(backend.port, player, agentOf("13.00", v1300), "athena");
    const stats = async (from = athena) => (await from("QueryProfile")).profile.stats.attributes;
    const [lockerId] = (await stats()).loadouts;
    assert.equal((await stats()).use_random_loadout, false);
    for (const targetIndex of [1, 2, 3]) {
      assert.equal((await athena("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex, optNewNameForTarget: `Saved ${targetIndex}` })).status, 200);
    }
    const [, first, second, third] = (await stats()).loadouts;

    // The preset grid's delete: the others keep their slots, and the slot takes a new loadout.
    assert.equal((await athena("DeleteCosmeticLoadout", { index: 2, fallbackLoadoutIndex: 0, leaveNullSlot: true })).status, 200);
    assert.deepEqual((await stats()).loadouts, [lockerId, first, null, third]);
    assert.notEqual((await athena("CopyCosmeticLoadout", { sourceIndex: 2, targetIndex: 0 })).status, 200, "an empty slot is not worn");
    assert.notEqual((await athena("DeleteCosmeticLoadout", { index: 2, fallbackLoadoutIndex: 0, leaveNullSlot: true })).status, 200);
    assert.equal((await athena("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex: 2, optNewNameForTarget: "Again" })).status, 200);
    let profile = (await athena("QueryProfile")).profile;
    const again = profile.stats.attributes.loadouts[2];
    assert.ok(typeof again === "string" && again !== second);
    assert.equal(profile.items[again].attributes.locker_name, "Again");

    // The random pick is a flag of its own; last_applied_loadout stays an item id.
    assert.equal((await athena("SetRandomCosmeticLoadoutFlag", { random: true })).status, 200);
    assert.equal((await stats()).use_random_loadout, true);
    assert.equal((await stats()).last_applied_loadout, first, "the least used saved loadout is worn");
    assert.notEqual((await athena("SetRandomCosmeticLoadoutFlag", {})).status, 200, "random is required");
    // 13.00 names the same choice "random" in last_applied_loadout, and its list has no empty slot.
    assert.equal((await stats(older)).last_applied_loadout, "random");
    assert.equal((await stats()).use_random_loadout, true, "back on 13.20 the choice is kept");
    assert.equal((await athena("SetRandomCosmeticLoadoutFlag", { random: false })).status, 200);
    assert.equal((await stats()).use_random_loadout, false);
    assert.ok((await stats()).loadouts.includes((await stats()).last_applied_loadout));

    // The edited locker counts as the loadout it was; -1 leaves it.
    const slot = { lockerItem: lockerId, category: "Dance", itemToSlot: "", slotIndex: 1, variantUpdates: [] };
    assert.equal((await athena("SetCosmeticLockerSlot", { ...slot, optLockerUseCountOverride: 4 })).status, 200);
    assert.equal((await athena("QueryProfile")).profile.items[lockerId].attributes.use_count, 4);
    assert.equal((await athena("SetCosmeticLockerSlot", { ...slot, optLockerUseCountOverride: -1 })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.items[lockerId].attributes.use_count, 4);

    // 13.00's delete closes the list up.
    assert.equal((await older("DeleteCosmeticLoadout", { index: 1, fallbackLoadoutIndex: 0 })).status, 200);
    assert.deepEqual((await stats(older)).loadouts, [lockerId, again, third]);
  } finally {
    backend.close();
  }
});

// Save the World on 13.20: Update v13.20's Yarrr's Return, Hit the Road and the Pack Series.
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1320-"));
  try {
    return run(createProfileStore(dir));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const amountOf = (session, templateId, profileId = "profile0") => Object.values(session.profile(profileId).profile.items)
  .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).reduce((sum, { quantity }) => sum + quantity, 0);

test("Yarrr's Return: its flag from 13.20 on, the first quest at login, its landmark on the tropical island, Director Riggs on the tenth", () => withSeason13(() => {
  assert.ok(activeEventFlags(v1320).includes(yarrrsReturnFlag));
  assert.ok(!activeEventFlags(v1300).includes(yarrrsReturnFlag));
  assert.deepEqual(eventCard("yarrrsReturn").ranges, [[13777676, 14643651]]);
  inBuild(v1320, () => {
    assert.ok(eventQuests().includes("s13_landmark_quest_a1"));
    assert.equal([...eventQuestLine(yarrrsReturnFlag)].length, 11);
    assert.deepEqual(getQuest("s13_gathercollect_quest_a10").rewards.map(({ templateId }) => templateId), ["Hero:hid_constructor_037_director_sr_t01"]);
    const [{ missionGenerator, zoneTheme }] = yarrrsReturnLandmarks;
    const info = worldInfo(at("2020-07-01T12:00:00Z"));
    const placed = info.theaters.flatMap((theater, index) => info.missions[index].availableMissions
      .filter((mission) => mission.missionGenerator === missionGenerator).map((mission) => theater.tiles[mission.tileIndex]));
    assert.equal(placed.length, 4, "one in each campaign theater");
    for (const tile of placed) {
      assert.equal(tile.zoneTheme, zoneTheme);
      assert.match(tile.requirements.activeQuestDefinition, /S13_Landmark_Quest_A1/i);
    }
  });
  inBuild(v1300, () => assert.ok(!eventQuests().includes("s13_landmark_quest_a1")));
}));

test("Hit the Road of 2020: from 3 July 8 PM ET, a driver a week with the week's modifiers' flag, its theater, quests and Rad Llama; 2019's store stays 2019's", () => withSeason13(() => {
  const served = (iso) => [hitTheRoadFlag, ...Array.from({ length: 10 }, (_, index) => hitTheRoadPhase(index + 1))]
    .filter((flag) => hitTheRoadFlagServed(flag, at(iso), v1320));
  assert.deepEqual(served("2020-07-03T23:00:00Z"), []);
  assert.deepEqual(served("2020-07-04T01:00:00Z"), [hitTheRoadFlag, hitTheRoadPhase(1)]);
  assert.deepEqual(served("2020-07-25T01:00:00Z"), [hitTheRoadFlag, hitTheRoadPhase(4)]);
  assert.deepEqual(served("2020-08-01T01:00:00Z"), [hitTheRoadFlag, hitTheRoadPhase(5)]);
  assert.ok(!activeEventFlags(v1300).includes(hitTheRoadFlag));
}));

test("Hit the Road of 2020 while it runs: theater, quests, tickets, the Rad Llama alone, no Season X store", () => {
  // The replay stands a month in: the season started 30 days ago.
  configureEvents({ mode: "auto", seasonStarts: { 13: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) }, datedFlags: sanitizeDatedFlags({}) });
  try {
    inBuild(v1320, () => {
      assert.ok(activeEventFlags(v1320).includes(hitTheRoadFlag));
      const { theaters } = worldInfo(new Date());
      assert.equal(theaters.find(({ uniqueId }) => uniqueId === hitTheRoadId).regions.length, 8);
      assert.ok(eventQuests().includes("maydayquest_2019_lootchests"));
      const llamas = storefronts({ items: {} }, new Date(), {}).flatMap(({ catalogEntries }) => catalogEntries).map(({ offerId }) => offerId);
      assert.ok(llamas.includes("core_event_season10_llama"));
      assert.ok(!llamas.includes("core_event_mayday2019_llama"));
      assert.notEqual(eventStoreInstanceNow(), "Season10.STWSpecialEventStoreFront");
      withStore((store) => {
        const session = openSession(store, "roadtrip1320");
        grant(session, "AccountResource:campaign_event_currency", 250);
        assert.equal(amountOf(session, hitTheRoadTickets), 250);
      });
    });
  } finally {
    configureEvents(null);
  }
});

test("Hit the Road of 2020: each week's modifiers are its missions'; 10.40's missions have none", () => {
  const missionsOf = (build, now) => inBuild(build, () =>
    worldInfo(now).missions.find(({ theaterId }) => theaterId === hitTheRoadId)?.availableMissions ?? []);
  const day = 24 * 60 * 60 * 1000;
  const start = new Date(Math.floor(Date.now() / day) * day - 30 * day);
  configureEvents({ mode: "auto", seasonStarts: { 13: start.toISOString().slice(0, 10) }, datedFlags: sanitizeDatedFlags({}) });
  try {
    const seen = new Set();
    for (let days = 0; days < 10 * 7; days += 7) {
      const now = new Date(start.getTime() + days * day + day / 2);
      inBuild(v1320, () => {
        const { phase } = hitTheRoadWeekNow(now, v1320);
        const missions = missionsOf(v1320, now);
        assert.equal(missions.length, 8);
        const expected = hitTheRoadModifiers(now).map((itemType) => ({ itemType, quantity: 1 }));
        assert.ok(expected.length && expected.every(({ itemType }) => getItem(itemType)));
        assert.equal(expected.length, [1, 1, 2, 2, 2, 3, 3, 4, 3, 5][phase - 1], `phase ${phase} keeps its whole row`);
        for (const { missionModifiers } of missions) assert.deepEqual(missionModifiers.items, expected);
        seen.add(phase);
      });
    }
    assert.ok(seen.size >= 5, `weeks seen: ${[...seen]}`);
  } finally {
    configureEvents(null);
  }
  inBuild("9380822", () => assert.deepEqual(hitTheRoadModifiers(), []));
});

test("the Pack Series: 13.20 sells the Metal Team Leader Pack in the Founder's Packs' place, and only buying it gives it", () => {
  const sold = (build) => inBuild(build, () => foundersOffers("buyer", { items: {} }).map(({ offerId }) => offerId));
  assert.deepEqual(sold(v1320), ["core_stw_metalteamleader"]);
  assert.deepEqual(sold(v1300), ["core_founders_0_3", "core_founders_0_4"]);
  withStore((store) => inBuild(v1320, () => {
    const session = openSession(store, "metal1320");
    const { profile } = session.profile("profile0");
    const has = (templateId) => Object.values(profile.items).some((item) => item.templateId.toLowerCase() === templateId);
    assert.ok(!has("quest:stwstarterbundle01_getrewards") && !has("token:campaignaccess"), "nobody has it by default");
    const offer = findRealMoneyOffer("core_stw_metalteamleader");
    assert.equal(offer.price, 1999);
    grantRealMoneyOffer(session, offer);
    assert.ok(has("quest:stwstarterbundle01_getrewards") && has("token:campaignaccess"));
    assert.equal(foundersEditionOf(profile), 0, "it is no founder's pack");
    assert.match(offerBlocked(offer, profile), /once per account/);

    // Its challenges count daily quests, whichever they are.
    grant(session, "Quest:stwstarterbundle01_01", 1);
    grant(session, "Quest:daily_discovery_shelters", 1);
    completeQuest(session, findQuestItem(profile, "daily_discovery_shelters"));
    assert.equal(profile.items[findQuestItem(profile, "stwstarterbundle01_01")].attributes.completion_stwstarterbundle01_01, 1);
  }));
});

test("the Metal Team Leader Pack is once in each mode's store from 13.20: the item shop's Limited Time Offers and Save the World's Store tab", () => withStore((store) => {
  const pack = "core_stw_metalteamleader";
  const v1330 = "13884634";
  // Battle Royale lists CurrencyStorefront in its Store tab and BRStarterKits in the item shop, Save the World FoundersPack and
  // CurrencyStorefront in its Store tab.
  const shown = (build, profile) => inBuild(build, () => {
    const count = (offers) => offers.filter(({ offerId }) => offerId === pack).length;
    const currency = count(currencyOffers("buyer", profile));
    return { battleRoyale: currency + count(starterKitsOffers("buyer", profile)), saveTheWorld: currency + count(foundersOffers("buyer", profile)) };
  });
  const none = { battleRoyale: 0, saveTheWorld: 0 };
  for (const build of [v1320, v1330]) {
    assert.deepEqual(shown(build, { items: {} }), { battleRoyale: 1, saveTheWorld: 1 }, build);
    // One offer in both: the same price, purchase and once-per-account rule.
    inBuild(build, () => {
      const [shop] = starterKitsOffers("buyer", { items: {} }).filter(({ offerId }) => offerId === pack);
      const [tab] = foundersOffers("buyer", { items: {} });
      assert.deepEqual(shop, tab);
      assert.match(shop.description, /^Save the World with /);
      assert.deepEqual(shop.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: pack, minQuantity: 1 }]);
    });
  }
  for (const build of [v1300, "13498980", "10297577", "9380822"]) assert.deepEqual(shown(build, { items: {} }), none, build);

  // Gone from both once bought, and for an account that was given it (an Ultimate founder).
  const bought = inBuild(v1320, () => {
    const session = openSession(store, "bought1320");
    grantRealMoneyOffer(session, findRealMoneyOffer(pack));
    return session.profile("profile0").profile;
  });
  const given = { items: { quest: { templateId: "Quest:stwstarterbundle01_getrewards", attributes: {}, quantity: 1 } } };
  for (const build of [v1320, v1330]) for (const profile of [bought, given]) assert.deepEqual(shown(build, profile), none, build);
}));

test("a daily quest's V-Bucks Voucher: V-Bucks for a founder, X-Ray Tickets for an account with campaign access alone; 13.00 the same", () => withStore((store) => {
  const paid = (build, account, tokens) => inBuild(build, () => {
    const session = openSession(store, account);
    for (const token of tokens) grant(session, token, 1);
    return grant(session, "AccountResource:currency_mtxswap", 50).map(({ templateId, quantity }) => [templateId, quantity]);
  });
  assert.deepEqual(paid(v1320, "founder1320", ["Token:founderspack_1"]), [["Currency:mtxgiveaway", 50]]);
  assert.deepEqual(paid(v1320, "access1320", ["Token:campaignaccess"]), [["AccountResource:currency_xrayllama", 50]]);
  assert.deepEqual(paid(v1300, "older1320", ["Token:founderspack_1"]), [["Currency:mtxgiveaway", 50]]);
}));

test("the Coral Buddies' secret quest is every player's, once, and pays its 25,000 XP when it is done", () => withStore((store) => inBuild(v1320, () => {
  const session = openSession(store, "coral1320");
  athenaQuestLogin(session);
  athenaQuestLogin(session);
  const { profile } = session.profile("athena");
  const held = () => Object.values(profile.items).filter(({ templateId }) => /^quest:athenaquest_/i.test(templateId));
  assert.deepEqual(held().map(({ templateId, attributes }) => [templateId.toLowerCase(), attributes.quest_state]), [["quest:athenaquest_cb_wood_1", "Active"]]);
  advanceAthenaObjectives(session, [{ statName: "quest_cb1_obj01", count: 1 }]);
  assert.equal(held()[0].attributes.quest_state, "Claimed", "hidden, so nothing collects it");
  // Another season and back, and a Battle Pass reset: the finished one stays, and none is given again.
  inBuild("11556442", () => athenaQuestLogin(session));
  resetBattlePass(session, 13);
  athenaQuestLogin(session);
  assert.deepEqual(held().map(({ attributes }) => attributes.quest_state), ["Claimed"]);
})));

test("13.00 has no secret quest to give", () => withStore((store) => inBuild(v1300, () => {
  const session = openSession(store, "coral1300");
  athenaQuestLogin(session);
  assert.ok(!Object.values(session.profile("athena").profile.items).some(({ templateId }) => /^quest:athenaquest_/i.test(templateId)));
})));

test("13.00's weeks from the third and 13.20's from the sixth, Epic's placeholders, are never given, and one held goes unless it has progress", () => withStore((store) => {
  configureChallenges(() => ({ challengesAllUnlocked: true }));
  try {
    const session = openSession(store, "weeks1300");
    const { profile } = session.profile("athena");
    const login = (build) => inBuild(build, () => {
      switchSeason(session);
      athenaQuestLogin(session);
    });
    const held = (prefix) => Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase())
      .filter((templateId) => templateId.startsWith(`challengebundle:${prefix}`)).map((templateId) => Number(templateId.match(/\d+$/)[0])).sort((a, b) => a - b);
    const questOf = (questId) => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === `quest:${questId}`);
    assert.deepEqual([v1300, v1320].map((build) => inBuild(build, challengeWeekCount)), [2, 5]);

    // Aquaman's challenges come with the Battle Pass and follow the same weeks.
    inBuild(v1300, () => {
      switchSeason(session);
      grantChallengeSchedule(session, "ChallengeBundleSchedule:season13_sandcastle_schedule", { grantAthenaQuest });
    });
    login(v1300);
    assert.deepEqual(held("missionbundle_s13_week_"), [1, 2]);
    assert.deepEqual(held("questbundle_s13_sandcastle_"), [1, 2]);
    login(v1320);
    assert.deepEqual(held("missionbundle_s13_week_"), [1, 2, 3, 4, 5]);
    assert.deepEqual(held("questbundle_s13_sandcastle_"), [1, 2, 3, 4, 5]);

    // 13.20's Week 3 is real: with progress it stays on 13.00, and the weeks without any go and come back.
    inBuild(v1320, () => advanceAthenaObjectives(session, [{ statName: "quest_s13_w3_q01_obj0", count: 2 }]));
    inBuild(v1320, () => advanceAthenaObjectives(session, [{ statName: "quest_s13_w4_q02_obj0", count: 3 }]));
    const done = questOf("quest_s13_w4_q02").attributes.quest_state;
    assert.notEqual(done, "Active");
    login(v1300);
    assert.deepEqual(held("missionbundle_s13_week_"), [1, 2, 3, 4]);
    assert.equal(questOf("quest_s13_w5_q01"), undefined);
    assert.equal(questOf("quest_s13_w3_q01").attributes.quest_state, "Active", "2 of 7, though 13.00's placeholder counts to 1");
    login(v1320);
    assert.deepEqual(held("missionbundle_s13_week_"), [1, 2, 3, 4, 5]);
    assert.equal(questOf("quest_s13_w3_q01").attributes.completion_quest_s13_w3_q01_obj0, 2);
    assert.equal(questOf("quest_s13_w4_q02").attributes.quest_state, done);
    assert.ok(questOf("quest_s13_w1_q01"), "the shared coins' and the first weeks' quests stay");
  } finally {
    configureChallenges(undefined);
  }
}));

test("Season 13's weeks come on Epic's Thursdays, Week 2 on 25 June 2020, and nothing else moves with them", async () => {
  const day = 24 * 60 * 60 * 1000;
  const thursdays = ["2020-06-17", "2020-06-25", "2020-07-02", "2020-07-09", "2020-07-16", "2020-07-23", "2020-07-30"];
  const now = new Date();
  // The next time the replay stands at a moment of 2020.
  const replayAt = (iso) => nextReplayOf(Date.parse(iso), now, null, 13);
  // Set starts: a backend an earlier test ran leaves its recorder, which starts a season without one on whichever day is asked for.
  configureEvents({ mode: "auto", seasonStarts: { 12: "2020-02-20", 13: "2020-06-17" }, datedFlags: sanitizeDatedFlags({}) });
  try {
    for (const [build, weeks] of [[v1300, 2], [v1320, 5], ["13884634", 7]]) {
      inBuild(build, () => {
        const plan = weekPlan(now, {});
        const onReplay = (iso) => new Date(Date.parse(iso) - now.getTime() + seasonMoment(now, null, 13).getTime()).toISOString().slice(0, 10);
        assert.deepEqual(plan.weeks.map(({ unlocksAt }) => onReplay(unlocksAt)), thursdays.slice(0, weeks), build);
        assert.equal(onReplay(plan.begin), "2020-06-14");
        const open = (iso) => weekPlan(replayAt(iso), {}).weeks.filter(({ unlocked }) => unlocked).length;
        assert.deepEqual([open("2020-06-17T01:00:00Z"), open("2020-06-24T23:00:00Z"), open("2020-06-25T01:00:00Z")], [1, 1, 2]);
        if (weeks > 2) assert.deepEqual([open("2020-07-15T23:00:00Z"), open("2020-07-16T01:00:00Z")], [4, 5]);
        // The admin's own start date still begins at the season's first day.
        assert.equal(plan.startDate, plan.weeks[0].unlocksAt.slice(0, 10));
      });
    }
    assert.equal(seasonHistoryStart(13), Date.UTC(2020, 5, 17));
    // Season 12's count from three days before its first too.
    inBuild("11556442", () => {
      const { begin } = weekPlan(now, {});
      assert.equal((now.getTime() - Date.parse(begin)) - (seasonMoment(now, null, 12).getTime() - seasonHistoryStart(12)), 3 * day);
    });
    // The daily punch card's day starts at the same moment, whole days from the season's first.
    withStore((store) => inBuild(v1320, () => {
      const session = openSession(store, "thursday1320");
      athenaQuestLogin(session);
      const first = now.getTime() - (seasonMoment(now, null, 13).getTime() - seasonHistoryStart(13));
      assert.equal(Math.abs((session.profile("athena").profile.corePunchCardDay - first) % day) < 60_000, true);
    }));
  } finally {
    configureEvents(null);
  }

  // The flood's days are the season's: WL5 from 11 July.
  withSeason13(() => assert.deepEqual([waterLevelNow(at("2020-07-10T12:00:00Z"), v1320), waterLevelNow(at("2020-07-12T12:00:00Z"), v1320)], [6, 5]));
  // The calendar: only the date the weeks count from.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1320-"));
  const backend = await startBackend({ dataDir });
  try {
    const player = await userLogin(backend.port, "Thursday1320");
    const { body } = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-13.20-CL-${v1320} Windows/10.0.19041.1.768.64bit`, Authorization: `bearer ${player.token}` } });
    const { state } = body.channels["client-events"].states[0];
    inBuild(v1320, () => {
      assert.equal(state.seasonNumber, 13);
      assert.equal(state.seasonEnd, seasonEnd(new Date()).toISOString());
      assert.equal(state.dailyStoreEnd, nextRotation(new Date()).toISOString());
      assert.ok(Math.abs(Date.parse(state.seasonBegin) - Date.parse(weekPlan(new Date(), {}).begin)) < 60_000);
    });
  } finally {
    await backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
