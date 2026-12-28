import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { activeEventFlags, configureEvents, lobbySeason10, lobbySeason11 } from "../src/events/events.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { hasLtm, isHeldLtm, ltmFrontEndPlaylists, ltmOn, ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest, seasonLevels } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { addSeasonXp, advanceAthenaObjectives, athenaQuestLogin, configureSuperchargedXp, maxSeasonLevel, punchCardTemplateId, punchMedals, recordMatchProgress, seasonRewardFunctions,
  takeOutTodaysOnceADayAccolades,
  matchRestedXp, superchargeXp } from "../src/profiles/athena.js";
import { challengeSeasonBegin, challengeWeekCount, configureChallenges, featRuntimeOptions } from "../src/profiles/challenges.js";
import { buyBattlePass, buyTiers, switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { superchargedXpValue } from "../src/settings/store.js";
import { hasSeasonHistory } from "../src/store/itemshop.js";
import { serverCommands } from "../src/services/mcp/commands/server.js";
import { recentLogs } from "../src/log.js";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.00 (Update v11.00, 15 October 2019), Chapter 2 Season 1: CL-9603448 on its own data (gamedata/9603448) and
// CL-9562734, whose paks Core has no copy of, on it.
const v1100 = "9603448";
const v1100Early = "9562734";
const v1040 = "9380822";
const userAgent1100 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.00-CL-9603448";
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1100-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1100000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("11.00 is CL-9603448 on its own data, CL-9562734 on it, Chapter 2 Season 1's XP-only Battle Pass", () => {
  assert.equal(versionOf(v1100), "11.00");
  assert.equal(versionOf(v1100Early), "11.00");
  assert.deepEqual(allowedBuildList(["11.00"]).sort(), [v1100Early, v1100]);
  assert.equal(dataBuild(v1100), v1100);
  assert.equal(dataBuild(v1100Early), v1100, "CL-9562734 plays on CL-9603448's data, not 10.40's");
  assert.equal(dataBuild(v1040), v1040, "10.40 keeps its own data");
  assert.equal(releasedOn(v1100), Date.UTC(2019, 9, 15));
  assert.equal(seasonName(11), "Chapter 2 Season 1 (11.00 – 11.50)");
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1100, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels, season.numSeasonLevels], [11, "BRSeason11", 100, 100]);
  assert.equal(season.xpOnlySeason, true);
  assert.deepEqual(season.seasonRewards, [], "no Battle Stars");
  assert.equal(season.battlePassOfferId, "571D433C47E98F020EF099894CAF3B6A");
  assert.equal(season.battlePassLevelOfferId, "70DBDA11425B10AF7A005D82DB54BC59");
  assert.deepEqual(season.restedXp, { dailyGrant: 0, maxAccrue: 55540, multiplier: 3.75 });
  assert.deepEqual([season.punchCard.xp[4], season.punchCard.restedXp[0]], [{ punch: 5, value: 4000 }, { punch: 1, value: 2777 }]);
  assert.equal(inBuild(v1040, athenaSeason).xpOnlySeason, undefined, "10.40's season is as it was");
  assert.ok(hasSeasonHistory(11));
});

test("11.00's cosmetics: the Battle Pass's Turk and Journey and Fusion, which 10.40 hasn't", () => {
  const season = inBuild(v1100, athenaSeason);
  const tier = (level) => season.bookPaidRewards.find((entry) => entry.level === level).rewards.map(({ templateId }) => templateId.toLowerCase());
  const tierOne = tier(1);
  assert.ok(tierOne.includes("challengebundleschedule:season11_alterego_schedule"), JSON.stringify(tierOne));
  const cosmetics = inBuild(v1100, athenaCosmetics);
  const outfits = tierOne.filter((id) => id.startsWith("athenacharacter:"));
  assert.equal(outfits.length, 2);
  for (const id of outfits) {
    const key = Object.keys(cosmetics).find((name) => name.toLowerCase() === id);
    assert.ok(key, id);
    assert.equal(Object.hasOwn(inBuild(v1040, athenaCosmetics), key), false, `${id} is new in 11.00`);
  }
  assert.ok(tier(100).includes("challengebundleschedule:season11_unfused_schedule"));
});

test("11.00's season levels go on past 100 on the extended curve, the tier follows the level up to 100", () => {
  const levels = inBuild(v1100, seasonLevels);
  assert.deepEqual(levels.slice(0, 2).map(({ level, xpToNextLevel, xpTotal }) => [level, xpToNextLevel, xpTotal]), [[1, 10000, 0], [2, 20000, 10000]]);
  const hundred = levels.find(({ level }) => level === 100);
  assert.deepEqual([hundred.xpToNextLevel, hundred.xpTotal], [50000, 7640000]);
  assert.equal(inBuild(v1100, maxSeasonLevel), 1000);
  assert.equal(inBuild(v1040, maxSeasonLevel), 100, "10.40 stops at 100");
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const stats = () => session.profile("athena").profile.stats.attributes;
    assert.deepEqual([stats().season_num, stats().rested_xp, stats().xp_overflow], [11, 0, 0]);
    addSeasonXp(session, 35000);
    assert.deepEqual([stats().level, stats().xp, stats().book_level, stats().book_xp], [3, 5000, 3, 5000]);
    addSeasonXp(session, 7640000);
    assert.deepEqual([stats().level, stats().xp, stats().book_level, stats().book_xp], [100, 35000, 100, 0]);
  });
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    addSeasonXp(session, 15000);
    buyTiers(session, 2, seasonRewardFunctions());
    const { level, accountLevel, xp, book_level: tier } = session.profile("athena").profile.stats.attributes;
    assert.deepEqual([level, accountLevel, xp, tier], [4, 4, 5000, 4], "a level bought is a season level, its XP kept, and counts in the account level");
  });
  withSession(v1040, (session) => {
    athenaQuestLogin(session);
    const { season_num: season, rested_xp: rested } = session.profile("athena").profile.stats.attributes;
    assert.deepEqual([season, rested], [10, undefined], "10.40 has no rested XP");
  });
});

test("11.00's Battle Pass offers: the pass on AthenaSeason11's own BattlePassOfferId, levels on its BattlePassLevelOfferID", () => {
  const offers = inBuild(v1100, () => battlePassOffers());
  assert.deepEqual(offers.map(({ offerId, battlePass, storefront }) => [offerId, battlePass, storefront]), [
    ["571D433C47E98F020EF099894CAF3B6A", "pass", "BRSeason11"],
    ["core_br_season11_battlebundle", "bundle", "BRSeason11"],
    ["70DBDA11425B10AF7A005D82DB54BC59", "tier", "BRSeason11"]
  ]);
  assert.equal(inBuild(v1040, () => battlePassOffers())[0].offerId, "core_br_season10_battlepass", "10.40's pass is as it was");
});

test("11.00's lobby: EventFlag.LobbySeason11 and the season11 stage, Team Rumble, Playground and Creative", () => {
  configureEvents({ mode: "auto" });
  try {
    for (const build of [v1100, v1100Early]) {
      const flags = activeEventFlags(build);
      assert.ok(flags.includes(lobbySeason11), JSON.stringify(flags));
      assert.equal(flags.includes(lobbySeason10), false);
    }
    assert.equal(activeEventFlags(v1040).includes(lobbySeason11), false);
  } finally {
    configureEvents(null);
  }
  assert.deepEqual(dynamicBackgroundsFor(v1100).backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
  assert.equal(dynamicBackgroundsFor(v1040).backgrounds.backgrounds[0].stage, "seasonx");
  const on = (id, build) => {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    return Number(first) <= Number(build) && Number(build) <= Number(last);
  };
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative"]) assert.ok(on(id, v1100) && on(id, v1100Early), id);
  assert.equal(on("teamRumbleSeasonX", v1100), false);
  assert.equal(on("teamRumbleSeason11", v1040), false);
});

test("11.00 answers its login: the timeline, the content page, the catalog and the athena profile", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ChapterTwo1100");
    const headers = { "User-Agent": userAgent1100, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const timeline = await go("GET", "/fortnite/api/calendar/v1/timeline");
    assert.equal(timeline.status, 200);
    const { state, activeEvents } = timeline.body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    assert.ok(activeEvents.some(({ eventType }) => eventType === lobbySeason11));
    const page = await go("GET", "/content/api/pages/fortnite-game");
    assert.equal(page.status, 200);
    assert.equal(page.body.dynamicbackgrounds.backgrounds.backgrounds[0].stage, "season11");
    const catalog = await go("GET", "/fortnite/api/storefront/v2/catalog");
    assert.equal(catalog.status, 200);
    const names = catalog.body.storefronts.map(({ name }) => name);
    assert.ok(names.includes("BRSeason11") && names.includes("BRDailyStorefront") && names.includes("BRWeeklyStorefront"), JSON.stringify(names));
    const login = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(login.status, 200);
    const { attributes } = login.body.profileChanges[0].profile.stats;
    assert.deepEqual([attributes.season_num, attributes.level, attributes.book_level, attributes.rested_xp], [11, 1, 1, 0]);
    const items = Object.values(login.body.profileChanges[0].profile.items).map(({ templateId }) => templateId.toLowerCase());
    assert.ok(items.includes("challengebundleschedule:season11_mission_schedule"), JSON.stringify(items));
    assert.throws(() => backend.unknownLog(v1100), "no request went unanswered");
  } finally {
    backend.close();
  }
});

// 11.00's Feats, the Career screen's timeline (profiles/challenges.js recordCareerQuest): Season11_Feat_BundleSchedule for
// everyone, its bundle's 43 feats, and a feat done kept in the bundle's progress token and taken out of the profile.
test("11.00's Feats: everyone's feat bundle, a done feat kept in the progress token with its time, and none for 10.40", () => {
  const bundle = inBuild(v1100, () => athenaChallengeBundles().season11_feat_bundle);
  assert.equal(bundle.careerQuests.length, 43);
  assert.deepEqual([bundle.storeCompletionTimes, bundle.deleteQuestsOnCompletion], [true, true]);
  assert.equal(bundle.careerQuests.indexOf("feat_season11_petpet"), 1);
  assert.equal(inBuild(v1100, () => getAthenaQuest("feat_season11_winsolos")).feat, true);
  assert.ok(inBuild(v1100, athenaSeason).grantsToEveryone.some(({ templateId }) => templateId.toLowerCase() === "challengebundleschedule:season11_feat_bundleschedule"));
  assert.equal(inBuild(v1040, () => Object.values(athenaChallengeBundles()).some((entry) => entry.careerQuests)), false, "10.40 has no feats");
  assert.deepEqual(featRuntimeOptions(v1100), ["bShowFeatsOnClient=true"]);
  assert.deepEqual(featRuntimeOptions(v1040), []);
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const items = () => session.profile("athena").profile.items;
    const held = (type) => Object.entries(items()).filter(([, item]) => item.templateId.toLowerCase().startsWith(type));
    assert.equal(held("challengebundleschedule:season11_feat_bundleschedule").length, 1);
    const [[bundleItemId, bundleItem]] = held("challengebundle:season11_feat_bundle");
    assert.equal(bundleItem.attributes.grantedquestinstanceids.length, 43, "every feat, the Manually ones too");
    assert.equal(held("quest:feat_").length, 43);
    const before = Math.floor(Date.now() / 60_000);
    advanceAthenaObjectives(session, [{ statName: "Feat_S11_PetPet", count: 1 }]);
    assert.equal(held("quest:feat_season11_petpet").length, 0, "the done feat's quest goes (DeleteQuestsOnCompletion)");
    const [[, token]] = held("challengebundlecompletiontoken:challengebundleprogresstracker");
    assert.equal(token.attributes.bundle_template, "ChallengeBundle:season11_feat_bundle");
    assert.deepEqual(token.attributes.completion_bits, [2, 0]);
    assert.equal(token.attributes.completion_times.length, 43);
    assert.ok(token.attributes.completion_times[1] >= before && token.attributes.completion_times[1] <= before + 1);
    assert.equal(token.attributes.completion_times.filter((time) => time > 0).length, 1);
    const bundleNow = items()[bundleItemId].attributes;
    assert.deepEqual([bundleNow.num_quests_completed, bundleNow.grantedquestinstanceids.length], [1, 42]);
    athenaQuestLogin(session);
    assert.equal(held("quest:feat_season11_petpet").length, 0, "a recorded feat isn't given again");
    assert.equal(items()[bundleItemId].attributes.grantedquestinstanceids.length, 42);
  });
  withSession(v1040, (session) => {
    athenaQuestLogin(session);
    assert.equal(Object.values(session.profile("athena").profile.items).some(({ templateId }) => /feat/i.test(templateId)), false);
  });
});

test("15.10's Feats: a feat done keeps its quest, and later logins don't record it again", () => {
  const v1510 = "15014719";
  withSession(v1510, (session) => {
    athenaQuestLogin(session);
    const tracker = session.profile("athena");
    const [itemId, item] = Object.entries(tracker.profile.items).find(([, { templateId, attributes }]) => /^quest:quest_s15_feat_/i.test(templateId)
      && /season15_feat_bundle/i.test(tracker.profile.items[attributes.challenge_bundle_id]?.templateId));
    const { objectives } = inBuild(v1510, () => getAthenaQuest(item.templateId.split(":")[1].toLowerCase()));
    advanceAthenaObjectives(session, objectives.map(({ name, count }) => ({ statName: name, count })));
    const token = () => Object.values(tracker.profile.items).find(({ templateId, attributes }) => /^challengebundlecompletiontoken:/i.test(templateId) && /season15_feat_bundle/i.test(attributes.bundle_template));
    assert.equal(tracker.profile.items[itemId]?.attributes.quest_state, "Claimed");
    const recorded = structuredClone(token().attributes);
    assert.equal(recorded.completion_times.filter((time) => time > 0).length, 1);
    const from = tracker.changes.length;
    const said = recentLogs().at(-1)?.seq ?? 0;
    athenaQuestLogin(session);
    assert.deepEqual(token().attributes, recorded);
    assert.equal(recentLogs(said).some((line) => JSON.stringify(line).includes("completed the feat")), false);
    const tokenId = Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id] === token());
    assert.deepEqual(tracker.changes.slice(from).filter((change) => [tokenId, item.attributes.challenge_bundle_id].includes(change.itemId)), []);
  });
});

// Core-Backend #472: a feat done in a match comes as the gameserver's UpdateQuests (CoreV2's SaveStatEvents, its objective's
// BackendName), after the gameserver's QueryProfile, and lands in the progress token the client's Career screen reads.
test("11.00's Feats: the gameserver's UpdateQuests completes a feat into the bundle's progress token", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Feats1100");
    const serverToken = await dedicatedServerToken(backend.port);
    const go = (token, route, command, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/${route}/${command}?profileId=athena&rvn=-1`,
      headers: { "User-Agent": userAgent1100, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
    const items = (response) => Object.values(response.body.profileChanges[0].profile.items);
    const feats = (response) => items(response).filter(({ templateId }) => templateId.toLowerCase().startsWith("quest:feat_"));
    assert.equal((await go(player.token, "client", "ClientQuestLogin")).status, 200);
    assert.equal(feats(await go(serverToken, "dedicated_server", "QueryProfile")).length, 43, "the gameserver's copy holds every feat");
    const update = await go(serverToken, "dedicated_server", "UpdateQuests",
      { advance: [{ statName: "feat_season11_landedfirsttime", count: 1 }, { statName: "feat_season11_pickupcommonpistol", count: 1 }] });
    assert.equal(update.status, 200);
    const after = await go(player.token, "client", "QueryProfile");
    assert.equal(feats(after).length, 41);
    const token = items(after).find(({ templateId }) => templateId.toLowerCase() === "challengebundlecompletiontoken:challengebundleprogresstracker");
    const careerQuests = inBuild(v1100, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
    const done = careerQuests.filter((_, index) => (token.attributes.completion_bits[index >> 5] & (1 << (index & 31))) !== 0);
    assert.deepEqual(done.sort(), ["feat_season11_landedfirsttime", "feat_season11_pickupcommonpistol"]);
    assert.equal(token.attributes.completion_times.filter((time) => time > 0).length, 2);
  } finally {
    backend.close();
  }
});

// The Career screen's timeline names a token entry by its place in CareerQuestBitShifts as the game loads Season11_Feat_Bundle
// (Core's server assets pak's 43, Feat_Season11_HideDumpster at 12). Eating a Flopper (GA_Athena_Flopper's
// Feat_Season11_EatFlopper) lands at 25, a Slurpfish's Feat_Season11_EatFlooper at 24; a token Core wrote with the build
// pak's 42 moves its entries from 12 on up one.
test("11.00's Feats: a Flopper and a Slurpfish land at their own CareerQuestBitShifts places, and a 42-entry token moves up", () => {
  const careerQuests = inBuild(v1100, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual([12, 24, 25].map((at) => careerQuests[at]), ["feat_season11_hidedumpster", "feat_season11_eatflooper", "feat_season11_eatflopper"]);
  const done = (token) => token.attributes.completion_times.flatMap((time, at) => (time > 0 ? [careerQuests[at]] : []));
  const bitsOf = (token) => careerQuests.filter((_, at) => (token.attributes.completion_bits[at >> 5] & (1 << (at & 31))) !== 0);
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const token = () => Object.values(session.profile("athena").profile.items)
      .find(({ templateId }) => templateId.toLowerCase() === "challengebundlecompletiontoken:challengebundleprogresstracker");
    advanceAthenaObjectives(session, [{ statName: "Feat_Season11_EatFlopper", count: 1 }]);
    assert.deepEqual(done(token()), ["feat_season11_eatflopper"], "a Flopper is the Flopper feat, not the Slurpfish one");
    assert.equal(token().attributes.completion_times[24], 0);
    advanceAthenaObjectives(session, [{ statName: "Feat_Season11_EatFlooper", count: 1 }]);
    assert.deepEqual(done(token()), ["feat_season11_eatflooper", "feat_season11_eatflopper"]);
    assert.deepEqual(bitsOf(token()), ["feat_season11_eatflooper", "feat_season11_eatflopper"]);
  });
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const tracker = session.profile("athena");
    const [[bundleItemId]] = Object.entries(tracker.profile.items).filter(([, item]) => item.templateId.toLowerCase() === "challengebundle:season11_feat_bundle");
    // The owner's token from Core's earlier data: WinSolos 3, LandedFirstTime 8, WinSoloManyElims 19, PickUpCommonPistol 22.
    const times = Array(42).fill(0);
    for (const at of [3, 8, 19, 22]) times[at] = 29937125;
    tracker.addItem("earlier-token", { templateId: "ChallengeBundleCompletionToken:challengebundleprogresstracker",
      attributes: { bundle_template: "ChallengeBundle:season11_feat_bundle", completion_bits: [4718856, 0], completion_times: times }, quantity: 1 });
    athenaQuestLogin(session);
    const token = tracker.profile.items["earlier-token"];
    assert.equal(token.attributes.completion_times.length, 43);
    const expected = ["feat_season11_winsolos", "feat_season11_landedfirsttime", "feat_season11_winsolomanyelims", "feat_season11_pickupcommonpistol"];
    assert.deepEqual(done(token), expected);
    assert.deepEqual(bitsOf(token), expected);
    assert.ok(tracker.profile.items[bundleItemId].attributes.grantedquestinstanceids
      .some((id) => tracker.profile.items[id]?.templateId.toLowerCase() === "quest:feat_season11_hidedumpster"), "HideDumpster isn't taken as done");
  });
});

// 11.00's medals (CoreV2's recordresults accoladeXp and accolades, Epic's EndBattleRoyaleGame TotalXPAccum and Medals):
// the medals punch the daily punch card, each punch's XP and rested XP from DailyPunchCard, ten a day. The card's slots
// are its ten punches ("" until punched), its day counted from the calendar's seasonBegin.
const empty10 = Array(10).fill("");
test("11.00's medals punch the daily punch card, ten a day, its XP and rested XP", () => {
  withSession(v1100, (session) => {
    session.profile("athena");
    const seasonDay = Date.parse(challengeSeasonBegin(new Date())) + 3 * 86400000;
    const bronze = { templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 1, medal: true };
    const popup = { templateId: "Accolades:AccoladeId_012_Elimination", count: 3, medal: false };
    const first = punchMedals(session, [bronze, popup], seasonDay + 3600000);
    assert.deepEqual(first, { xp: 2000, restedXp: 2777, punched: [bronze.templateId] });
    const card = () => Object.values(session.profile("athena").profile.items).find(({ templateId }) => templateId === punchCardTemplateId);
    assert.deepEqual(card().attributes, { medal_punch_list: [bronze.templateId, ...empty10.slice(1)], days_since_season_start_grant: 3 });
    const rest = punchMedals(session, [{ ...bronze, count: 20 }], seasonDay + 7200000);
    assert.equal(rest.punched.length, 9, "the card has ten punches");
    assert.deepEqual(card().attributes.medal_punch_list, Array(10).fill(bronze.templateId));
    assert.equal(session.profile("athena").profile.stats.attributes.rested_xp, 27770, "ten punches of rested XP, under RestedXpMaxAccrue");
    assert.deepEqual(punchMedals(session, [bronze], seasonDay + 7200000).punched, [], "a full card takes no more today");
    assert.deepEqual(punchMedals(session, [bronze], seasonDay + 86400000 + 1).punched, [bronze.templateId], "a new day, a new card");
    assert.deepEqual(card().attributes, { medal_punch_list: [bronze.templateId, ...empty10.slice(1)], days_since_season_start_grant: 4 });
    assert.deepEqual(punchMedals(session, [], seasonDay), { xp: 0, restedXp: 0, punched: [] });
  });
  assert.deepEqual(withSession(v1040, (session) => punchMedals(session, [{ templateId: "Accolades:x", count: 1, medal: true }])).punched, [], "10.40 has no punch card");
});

// The First Match medal (AccoladeId_FirstMatchOfDay, bOnlyAllowOncePerDay): once today's card holds it, a later match's
// report of it punches nothing and its XP comes off the match's accolade XP; the next day it counts again.
test("11.00's once-a-day medal counts once a day", () => {
  withSession(v1100, (session) => {
    session.profile("athena");
    const seasonDay = Date.parse(challengeSeasonBegin(new Date())) + 5 * 86400000;
    const firstMatch = { templateId: "Accolades:AccoladeId_FirstMatchOfDay", count: 1, medal: true, oncePerDay: true, xp: 300 };
    const popup = { templateId: "Accolades:AccoladeId_012_Elimination", count: 2, medal: false };
    const first = takeOutTodaysOnceADayAccolades(session, [firstMatch, popup], seasonDay + 1000);
    assert.deepEqual(first, { accolades: [firstMatch, popup], xp: 0 }, "not on today's card yet");
    assert.deepEqual(punchMedals(session, first.accolades, seasonDay + 1000).punched, [firstMatch.templateId]);
    const second = takeOutTodaysOnceADayAccolades(session, [{ ...firstMatch, templateId: firstMatch.templateId.toLowerCase() }, popup], seasonDay + 2000);
    assert.deepEqual(second, { accolades: [popup], xp: 300 }, "already punched today");
    assert.deepEqual(takeOutTodaysOnceADayAccolades(session, [firstMatch], seasonDay + 86400000 + 1), { accolades: [firstMatch], xp: 0 }, "a new day");
    assert.deepEqual(takeOutTodaysOnceADayAccolades(session, [popup], seasonDay), { accolades: [popup], xp: 0 }, "nothing once a day");
  });
  assert.deepEqual(withSession(v1040, (session) => takeOutTodaysOnceADayAccolades(session, [{ templateId: "Accolades:x", count: 1, oncePerDay: true, xp: 5 }])).xp, 0, "10.40 has no punch card");
});

// The gameserver turns the First Match medal off for a match while the athena copy it read holds it on the daily punch
// card (PongooDev/CoreV2#890), so its read of athena (dedicated_server QueryProfile) starts a card from an earlier day over;
// today's card keeps its punches, and 10.40 gets no card.
test("11.00's server read of athena holds today's punch card: yesterday's First Match medal is gone, today's stays", () => {
  const firstMatch = { templateId: "Accolades:AccoladeId_FirstMatchOfDay", count: 1, medal: true, oncePerDay: true, xp: 300 };
  const cardOf = (session) => Object.values(session.profile("athena").profile.items).find(({ templateId }) => templateId === punchCardTemplateId);
  const serverRead = (session) => serverCommands.QueryProfile({ req: { params: { command: "QueryProfile" } }, session, profileId: "athena" });
  withSession(v1100, (session) => {
    session.profile("athena");
    assert.deepEqual(punchMedals(session, [firstMatch], Date.now() - 86400000).punched, [firstMatch.templateId]);
    assert.equal(cardOf(session).attributes.medal_punch_list[0], firstMatch.templateId);
    serverRead(session);
    assert.deepEqual(cardOf(session).attributes.medal_punch_list, empty10, "yesterday's card starts over");
    assert.deepEqual(punchMedals(session, [firstMatch]).punched, [firstMatch.templateId]);
    serverRead(session);
    assert.deepEqual(cardOf(session).attributes.medal_punch_list, [firstMatch.templateId, ...empty10.slice(1)], "today's punch stays");
  });
  withSession(v1040, (session) => {
    serverRead(session);
    assert.equal(cardOf(session), undefined, "10.40 has no punch card");
  });
});

// The match HUD's punch card places medals only on the profile's MedalsPunchCard:dailypunchcard (CoreV2 #837), so the
// quest login holds today's card before the first match: ten "" slots (an empty list reads complete), and the lobby's
// countdown, seasonBegin plus days_since_season_start_grant + 1 days, runs to the next day's start. A card from the
// release-day count (2,605 days) starts over.
test("11.00's quest login holds today's daily punch card, its day from the calendar's seasonBegin; 10.40 gets none", () => {
  const cardOf = (session) => Object.values(session.profile("athena").profile.items).find(({ templateId }) => templateId === punchCardTemplateId);
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const card = cardOf(session);
    assert.ok(card, "the login grants the card");
    assert.deepEqual(card.attributes.medal_punch_list, empty10);
    const now = Date.now();
    const begin = Date.parse(challengeSeasonBegin(new Date(now)));
    const reset = begin + (card.attributes.days_since_season_start_grant + 1) * 86400000;
    assert.ok(reset > now && reset - now <= 86400000, "the countdown is under a day");
    athenaQuestLogin(session);
    assert.equal(Object.values(session.profile("athena").profile.items).filter(({ templateId }) => templateId === punchCardTemplateId).length, 1, "one card");

    const tracker = session.profile("athena");
    const [itemId] = Object.entries(tracker.profile.items).find(([, item]) => item.templateId === punchCardTemplateId);
    tracker.setItemAttribute(itemId, "medal_punch_list", ["Accolades:AccoladeId_014_Elimination_Bronze"]);
    tracker.setItemAttribute(itemId, "days_since_season_start_grant", 2605);
    delete tracker.profile.corePunchCardDay;
    athenaQuestLogin(session);
    assert.deepEqual(cardOf(session).attributes, { medal_punch_list: empty10, days_since_season_start_grant: card.attributes.days_since_season_start_grant });
  });
  withSession(v1040, (session) => {
    athenaQuestLogin(session);
    assert.equal(cardOf(session), undefined);
  });
});

test("an 11.00 result's accolade XP is its match XP, its medals' punches on top; older results keep the formula", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Medals1100");
    const headers = { "User-Agent": userAgent1100, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body, token = player.token) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath,
      headers: { ...headers, Authorization: `bearer ${token}` } }, body ? JSON.stringify(body) : undefined);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {})).status, 200);
    const dedicated = await dedicatedServerToken(backend.port);
    const report = await go("POST", "/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 2, matchId: "medals1100", countWins: true,
      results: [{ accountId: player.accountId, place: 40, kills: 1, botKills: 0, secondsAlive: 300, accoladeXp: 1200,
        accolades: [{ templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 1, medal: true }, { templateId: "Accolades:AccoladeId_012_Elimination", count: 1, medal: false }] }] }, dedicated);
    assert.equal(report.status, 200);
    const [result] = report.body.results;
    assert.equal(result.totalSeasonXpGained, 1200 + 2000);
    assert.deepEqual(result.rewards.map(({ rewardSource, seasonXp }) => [rewardSource, seasonXp]), [[11, 1200], [7, 2000]], "MatchXP and Medals");
    const query = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, {});
    const { profile } = query.body.profileChanges[0];
    // The athena revision the report left (MCP's EndBattleRoyaleGame profileRevision), which the server gives the XP
    // component's OnMatchResultsReported for the end-of-match screen's Ready Up.
    assert.equal(result.profileRevision, query.body.profileRevision);
    assert.ok(result.profileRevision > 0);
    const card = Object.values(profile.items).find(({ templateId }) => templateId === punchCardTemplateId);
    assert.deepEqual(card.attributes.medal_punch_list, ["Accolades:AccoladeId_014_Elimination_Bronze", ...empty10.slice(1)]);
    assert.equal(profile.stats.attributes.rested_xp, 2777);

    // The next match begins with 2,777 Supercharged XP: its 1,200 XP takes all of it (x 3.75 would be 3,300 more), the
    // medal's punch none, and the punch's own Supercharged XP waits for the match after.
    const second = await go("POST", "/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 2, matchId: "medals1100b", countWins: true,
      results: [{ accountId: player.accountId, place: 30, kills: 0, botKills: 0, secondsAlive: 300, accoladeXp: 1200,
        accolades: [{ templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 1, medal: true }] }] }, dedicated);
    const [boosted] = second.body.results;
    assert.ok(boosted.profileRevision > result.profileRevision, "the second report's XP is a later revision");
    assert.equal(boosted.totalSeasonXpGained, 1200 + 2777 + 2000);
    assert.deepEqual(boosted.rewards.map(({ rewardSource, seasonXp }) => [rewardSource, seasonXp]), [[11, 3977], [7, 2000]]);
    const after = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, {});
    assert.equal(after.body.profileChanges[0].profile.stats.attributes.rested_xp, 2777, "used up, then the second punch's");

    // restedXp, what the match's XP events took: 500 of these 700 XP are a discovery, which takes none, so 200 x 2.75.
    const third = await go("POST", "/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 2, matchId: "medals1100c", countWins: true,
      results: [{ accountId: player.accountId, place: 30, kills: 0, botKills: 0, secondsAlive: 300, accoladeXp: 700, restedXp: 550, accolades: [] }] }, dedicated);
    assert.equal(third.body.results[0].totalSeasonXpGained, 700 + 550);
    // None taken is none given; more than the account holds gives what it holds.
    const more = async (matchId, restedXp) => (await go("POST", "/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 2, matchId, countWins: true,
      results: [{ accountId: player.accountId, place: 30, kills: 0, botKills: 0, secondsAlive: 300, accoladeXp: 500, restedXp, accolades: [] }] }, dedicated)).body.results[0].totalSeasonXpGained;
    assert.equal(await more("medals1100d", 0), 500);
    assert.equal(await more("medals1100e", 9999), 500 + 2777 - 550);
    assert.equal(await more("medals1100f", 9999), 500, "used up");
  } finally {
    backend.close();
  }
});

// Supercharged XP (Chapter 2, AthenaSeason11 RestedXpMultiplier 3.75, RestedXpMaxAccrue 55,540): the XP earned takes
// 2.75 times itself from rested_xp until it runs out; the admin panel turns it off or sets its values.
test("11.00's Supercharged XP multiplies the XP earned until it runs out; the admin's values and Off", () => {
  try {
    withSession(v1100, (session) => {
      const tracker = session.profile("athena");
      const rested = () => tracker.profile.stats.attributes.rested_xp;
      tracker.setStat("rested_xp", 10000);
      assert.deepEqual(superchargeXp(session, [1000, 2000]), [2750, 5500]);
      assert.equal(rested(), 1750);
      assert.deepEqual(superchargeXp(session, [1000]), [1750], "the last of it");
      assert.deepEqual(superchargeXp(session, [1000]), [0], "none left");
      tracker.setStat("rested_xp", 1000);
      assert.deepEqual(superchargeXp(session, [1000], 0), [0], "only what the match began with");
      assert.equal(rested(), 1000);

      // The match's own count (restedXp), at the season's multiplier, less an accolade already had today.
      tracker.setStat("rested_xp", 10000);
      assert.equal(matchRestedXp(2744), 2744, "as reported");
      assert.equal(matchRestedXp(2750, { leftOutXp: 400 }), 1650);
      assert.equal(matchRestedXp(2750, { xpMultiplier: 2 }), 5500);
      assert.deepEqual(superchargeXp(session, [{ bonus: 2744 }, 1000]), [2744, 2750]);
      assert.equal(rested(), 10000 - 2744 - 2750);

      configureSuperchargedXp({ enabled: true, multiplier: 2, maxAccrue: 3000, medalXp: 500 });
      assert.equal(matchRestedXp(2750), 1000, "the admin's multiplier");
      tracker.setStat("rested_xp", 1000);
      assert.deepEqual(superchargeXp(session, [400]), [400]);
      tracker.setStat("rested_xp", 2800);
      const seasonDay = Date.parse(challengeSeasonBegin(new Date()));
      const bronze = { templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 2, medal: true };
      assert.equal(punchMedals(session, [bronze], seasonDay).restedXp, 1000, "the admin's 500 a medal");
      assert.equal(rested(), 3000, "held up to the admin's most");

      configureSuperchargedXp({ enabled: false });
      assert.equal(matchRestedXp(2750), 0);
      assert.deepEqual(superchargeXp(session, [1000]), [0]);
      assert.equal(punchMedals(session, [bronze], seasonDay + 86400000).restedXp, 0, "Off: medals give none");
      athenaQuestLogin(session);
      assert.equal(rested(), 0, "Off: cleared at the login");
    });
    withSession(v1040, (session) => {
      configureSuperchargedXp({ enabled: true });
      assert.deepEqual(superchargeXp(session, [1000]), [0], "10.40 has none");
      assert.equal(session.profile("athena").profile.stats.attributes.rested_xp, undefined);
    });
  } finally {
    configureSuperchargedXp(undefined);
  }
  assert.deepEqual(superchargedXpValue(undefined), { enabled: true, multiplier: null, maxAccrue: null, medalXp: null }, "on, Epic's values");
  assert.deepEqual(superchargedXpValue({ multiplier: "2.5", maxAccrue: -1, medalXp: 100 }), { enabled: true, multiplier: 2.5, maxAccrue: null, medalXp: 100 });
  assert.deepEqual(superchargedXpValue({ enabled: false, multiplier: 99 }, { enabled: true, multiplier: 2, maxAccrue: 10, medalXp: null }),
    { enabled: false, multiplier: 2, maxAccrue: 10, medalXp: null });
  assert.deepEqual(superchargedXpValue({ multiplier: null }, { enabled: true, multiplier: 2, maxAccrue: null, medalXp: null }).multiplier, null, "blank is Epic's");
});

test("the admin panel saves Supercharged XP under Settings", async () => {
  const backend = await startBackend();
  try {
    assert.equal((await get(backend.port, "/admin/api/settings")).body.superchargedXp.enabled, true);
    const saved = await post(backend.port, "/admin/api/settings", undefined, { superchargedXp: { enabled: false, multiplier: 3 } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.superchargedXp, { enabled: false, multiplier: 3, maxAccrue: null, medalXp: null });
  } finally {
    backend.close();
  }
});

test("11.00's lobby lists Season X's and earlier modes its paks hold, on by the admin's switch (Core-Backend #474)", () => {
  assert.equal(Object.keys(buildPlaylists[v1100]).length, 87);
  assert.deepEqual(buildPlaylists[v1100Early], buildPlaylists[v1100]);
  for (const name of ["Playlist_Ashton_Lg", "Playlist_Green_Squad", "Playlist_Wax_Solo", "Playlist_Music_High", "Playlist_Respawn_24"]) {
    assert.equal(Object.hasOwn(buildPlaylists[v1100], name), false, name);
  }
  assert.deepEqual(buildPlaylists[v1100].Playlist_Gungame_Reverse, [999, 20, 1, 1]);
  for (const id of ["arsenalSeasonX", "fiftyFiftySeason9", "theCombine"]) {
    assert.equal(isHeldLtm(id, v1100), true, id);
    assert.equal(hasLtm(id, v1100), true, id);
  }
  assert.equal(hasLtm("theEnd", v1100), false);
  const settings = { matchmakingModes: { arsenalSeasonX: true } };
  assert.equal(ltmOn("arsenalSeasonX", v1100, settings), true);
  assert.equal(ltmOn("arsenalSeasonX", v1100, {}), false, "held: off unless switched on");
  const listed = ltmFrontEndPlaylists(v1100, settings);
  assert.equal(listed.find(({ name }) => name === "Playlist_Gungame_Reverse")?.enabled, true);
  assert.equal(listed.some(({ name }) => name === "Playlist_Sword_Squads"), false, "a held mode is listed only while it is on");
  const sword = ltmFrontEndPlaylists(v1100, { matchmakingModes: { swordFightSeasonXSquads: true } });
  assert.equal(sword.find(({ name }) => name === "Playlist_Sword_Squads")?.enabled, true, "any of the playlist's LTMs' switches turns it on");
  // 10.40's lobby is The End's black hole while the season replay is in its window, which depends on the day and on the
  // shop config an earlier test's backend leaves set, and The End alone just before and during it (events/eventplaylists.js
  // eventPlaylistLock); this checks the switch with both off.
  configureEvents({ mode: "auto", theEndBlackHole: "off" });
  try {
    assert.equal(ltmFrontEndPlaylists(v1040, { ...settings, lockEventPlaylists: false }).find(({ name }) => name === "Playlist_Gungame_Reverse")?.enabled, true);
  } finally {
    configureEvents(null);
  }
});

// Chapter 2 replaced the daily challenges with the medals' punch card: 11.00 ships no DailyQuestsPanel, so its quest login
// gives no AthenaDaily quest; 10.40's still gets its daily.
test("11.00's quest login gives no daily challenge; 10.40's gives one", () => {
  const dailies = (session) => Object.values(session.profile("athena").profile.items)
    .filter(({ templateId }) => /^quest:athenadaily/i.test(templateId));
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    assert.deepEqual(dailies(session), []);
  });
  withSession(v1040, (session) => {
    athenaQuestLogin(session);
    assert.equal(dailies(session).length, 1);
  });
});

// MissionBundle_S11_Week_* give Token:Feat_S11_MissionCompleteToken when done (hidden), which Feat_Season11_CompleteMission
// (1) and _CompleteAllMissions (10) count as held (HasItem).
test("11.00's finished weekly missions hold the mission complete token, so the On A Mission! feat is done", () => {
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const items = () => Object.values(session.profile("athena").profile.items);
    for (let round = 0; round < 12; round++) {
      const updates = items().filter(({ templateId, attributes }) => /^quest:quest_s11_w01a_/i.test(templateId) && attributes.quest_state === "Active")
        .flatMap(({ templateId }) => getAthenaQuest(templateId.split(":")[1]).objectives.map(({ name, count }) => ({ statName: name, count })));
      if (!updates.length) break;
      advanceAthenaObjectives(session, updates);
      // "Eliminations in different matches" is counted from the match results, once a match.
      for (let match = 0; match < 5; match++) recordMatchProgress(session, 2, { place: 50, kills: 3, maxTeamSize: 1 });
      athenaQuestLogin(session);
    }
    const token = items().find(({ templateId }) => templateId.toLowerCase() === "token:feat_s11_missioncompletetoken");
    assert.equal(token?.quantity, 1, "week 1A's token");
    assert.equal(items().some(({ templateId }) => templateId.toLowerCase() === "quest:feat_season11_completemission"), false, "the feat is done and gone");
    const all = items().find(({ templateId }) => templateId.toLowerCase() === "quest:feat_season11_completeallmissions");
    assert.equal(all.attributes.completion_feat_season11_completeallmissions, 1);
    const tracker = items().find(({ templateId }) => templateId.toLowerCase() === "challengebundlecompletiontoken:challengebundleprogresstracker");
    const index = inBuild(v1100, () => athenaChallengeBundles().season11_feat_bundle.careerQuests.indexOf("feat_season11_completemission"));
    assert.ok(tracker.attributes.completion_bits[index >> 5] & (1 << (index & 31)), "the Career screen's slot");
  });
});

// 11.00's AthenaRank rows join clauses with &&: every one has to hold, Athena.MaxTeamSize from the match's playlist.
test("11.00's match results: a duo or squad top 5 and a ten-elimination solo win need every clause; a once-a-match challenge moves one", () => {
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    buyBattlePass(session, seasonRewardFunctions());
    // The Unfused challenges come with tier 100.
    buyTiers(session, 99, seasonRewardFunctions());
    athenaQuestLogin(session);
    const progress = (questId, name) => Object.values(session.profile("athena").profile.items)
      .find(({ templateId }) => templateId.toLowerCase() === `quest:${questId}`)?.attributes[`completion_${name}`];
    recordMatchProgress(session, 2, { place: 1, kills: 4, maxTeamSize: 1 });
    assert.equal(progress("quest_s11_unfused_03", "questobj_s11_unfused_q03_obj01"), 0, "a solo isn't a duo or squad");
    assert.equal(progress("feat_season11_winsolomanyelims", "feat_season11_winsolomanyelims"), 0, "a win with 4 eliminations");
    assert.equal(progress("quest_s11_unfused_06", "questobj_s11_unfused_q06_obj01"), 1, "one a match");
    recordMatchProgress(session, 10, { place: 3, kills: 0, maxTeamSize: 2 });
    assert.equal(progress("quest_s11_unfused_03", "questobj_s11_unfused_q03_obj01"), 1, "a duo's 3rd place");
    recordMatchProgress(session, 280, { place: 1, kills: 0, maxTeamSize: 20 });
    assert.equal(progress("quest_s11_unfused_03", "questobj_s11_unfused_q03_obj01"), 1, "Team Rumble's teams are bigger than a squad");
    recordMatchProgress(session, 2, { place: 1, kills: 10, maxTeamSize: 1 });
    assert.equal(progress("feat_season11_winsolomanyelims", "feat_season11_winsolomanyelims"), undefined, "done, kept in the progress token");
  });
});

test("the weeks 11.00 to 11.11, 10.30 and 10.31 hold as stand-ins are never given, one held goes, and the season's next build gives them", () => {
  const counts = { 8456527: 9, 8569414: 8, 8723043: 8, [v1040]: 9, [v1100Early]: 3, [v1100]: 3, 9728272: 3, 9901083: 6, 10082788: 6, 10297577: 9 };
  for (const [build, count] of Object.entries(counts)) assert.equal(inBuild(build, challengeWeekCount), count, build);
  // Each hidden week's own data: no quest of it is there, or its one quest wants the token nothing gives.
  assert.ok(inBuild("8723043", () => athenaChallengeBundles().missionbundle_s10_09.quests.every(({ quest }) => !getAthenaQuest(quest))));
  for (const [build, weeks] of [[v1100, [3, 4, 5, 6, 7, 8]], ["10082788", [7, 8]]]) {
    inBuild(build, () => {
      for (const week of weeks) assert.deepEqual(athenaChallengeBundles()[`missionbundle_s11_week_0${week}`].quests
        .flatMap(({ quest }) => getAthenaQuest(quest).objectives.map(({ item }) => item)), ["Token:wip_quest_token"], `${build} week ${week}`);
    });
  }
  // 11.10's and 11.11's Week 6: nine of its quests have an objective name of Week 4's, eight no stat; 11.20's are its own.
  const week6 = (build) => inBuild(build, () => {
    const objectives = (week) => athenaChallengeBundles()[`missionbundle_s11_week_0${week}`].quests.flatMap(({ quest }) => getAthenaQuest(quest).objectives);
    const week4 = new Set(objectives(4).map(({ name }) => name));
    return [objectives(6).filter(({ name }) => week4.has(name)).length, objectives(6).filter(({ stat }) => !stat).length];
  });
  assert.deepEqual(["9901083", "10082788", "10297577"].map(week6), [[9, 8], [9, 8], [0, 0]]);

  configureChallenges({ challengesAllUnlocked: true });
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1100-"));
    try {
      const session = openSession(createProfileStore(dir), "a1100000000000000000000000000002");
      const { profile } = session.profile("athena");
      const login = (build) => inBuild(build, () => { switchSeason(session); athenaQuestLogin(session); });
      const weeks = () => Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase().match(/^challengebundle:missionbundle_s11_week_0(\d)/)?.[1])
        .filter(Boolean).map(Number).sort();
      login(v1100);
      assert.deepEqual([...new Set(weeks())], [1, 2]);
      login("10297577");
      assert.deepEqual([...new Set(weeks())], [1, 2, 3, 4, 5, 6, 7, 8]);
      // Back on 11.11 its stand-ins go, but not a week with progress.
      inBuild("10297577", () => advanceAthenaObjectives(session, [{ statName: getAthenaQuest("quest_s11_w07_01").objectives[0].name, count: 5 }]));
      login("10082788");
      assert.deepEqual([...new Set(weeks())], [1, 2, 3, 4, 5, 7]);
      login("10297577");
      assert.deepEqual([...new Set(weeks())], [1, 2, 3, 4, 5, 6, 7, 8]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  } finally {
    configureChallenges(undefined);
  }
});
