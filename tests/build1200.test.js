import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { activeEventFlags, configureEvents, dungeonsFlag, lobbySeason11, lobbySeason12, season12 } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { ltms } from "../src/events/ltms.js";
import { eventQuestLine } from "../src/events/quests.js";
import { season12NoDancing, season12Spies } from "../src/events/season12quests.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason, athenaVariantTokens, getAthenaQuest, seasonLevels } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { addSeasonXp, athenaQuestLogin, maxSeasonLevel, seasonRewardFunctions } from "../src/profiles/athena.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { ownsTokenStyle } from "../src/profiles/variants.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { hasSeasonHistory } from "../src/store/itemshop.js";
import { arenaEventId, arenaSeasonOf } from "../src/tournaments/arena.js";

// Fortnite 12.00 (CL-11556442, Update v12.00, 20 February 2020), Chapter 2 Season 2's first build, on its own data
// (gamedata/11556442).
const v1200 = "11556442";
const v1150 = "11265652";
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1200-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1200000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
// The XP from level 1 to the start of a level, on 12.00's curve.
const xpTo = (level) => inBuild(v1200, seasonLevels).find((entry) => entry.level === level).xpTotal;

test("12.00 is CL-11556442 on its own data, Chapter 2 Season 2's XP-only Battle Pass", () => {
  assert.equal(versionOf(v1200), "12.00");
  assert.deepEqual(allowedBuildList(["12.00"]), [v1200]);
  assert.equal(dataBuild(v1200), v1200);
  assert.equal(dataBuild(v1150), v1150, "11.50 keeps its own data");
  assert.equal(releasedOn(v1200), Date.UTC(2020, 1, 20));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  assert.equal(seasonName(11), "Chapter 2 Season 1 (11.00 – 11.50)");
  const season = inBuild(v1200, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels, season.numSeasonLevels], [12, "BRSeason12", 100, 1000]);
  assert.equal(season.xpOnlySeason, true);
  assert.equal(season.battlePassOfferId, "89DED540434B169187E1D6A5C2086AA2");
  assert.equal(season.battlePassLevelOfferId, "350050574100C333CB9ACA8D1CEF9BF6");
  assert.equal(inBuild(v1150, athenaSeason).seasonNumber, 11, "11.50's season is as it was");
  assert.equal(inBuild(v1200, maxSeasonLevel), 1000);
  assert.ok(hasSeasonHistory(12));
  const offers = inBuild(v1200, () => battlePassOffers());
  assert.deepEqual(offers.map(({ offerId, battlePass, storefront }) => [offerId, battlePass, storefront]), [
    ["89DED540434B169187E1D6A5C2086AA2", "pass", "BRSeason12"],
    ["core_br_season12_battlebundle", "bundle", "BRSeason12"],
    ["350050574100C333CB9ACA8D1CEF9BF6", "tier", "BRSeason12"]
  ]);
});

test("12.00's Battle Pass: Maya and Agent Peely at tier 1 with the Deadpool challenges, Midas at 100", () => {
  const season = inBuild(v1200, athenaSeason);
  const tier = (level) => season.bookPaidRewards.find((entry) => entry.level === level).rewards.map(({ templateId }) => templateId.toLowerCase());
  assert.ok(tier(1).includes("athenacharacter:cid_695_athena_commando_f_desertopscamo"));
  assert.ok(tier(1).includes("athenacharacter:cid_701_athena_commando_m_bananaagent"));
  assert.ok(tier(1).includes("challengebundleschedule:season12_donut_schedule"));
  assert.ok(tier(100).includes("athenacharacter:cid_694_athena_commando_m_catburglar"));
  assert.ok(Object.keys(inBuild(v1200, athenaCosmetics)).some((id) => id.toLowerCase() === "athenacharacter:cid_694_athena_commando_m_catburglar"));
});

// The Golden Agent styles: AthenaSeason12's SeasonGrantsToEveryone gives Season12_ABChallenges_Schedule, whose
// MissionBundle_S12_Superlevel (OnScheduleGranted) holds six hidden RequiresBattlePass quests, each HasLeveledUpAthenaSeason
// to its level and paying its outfit's gold stage (and back bling's) token.
const goldenAgents = {
  quest_style_superlevel_midas: [100, "cosmeticvarianttoken:vtid_565_catburglar_styled"],
  quest_style_superlevel_skulldude: [140, "cosmeticvarianttoken:vtid_562_henchmantough_styled"],
  quest_style_superlevel_buffcat: [180, "cosmeticvarianttoken:vtid_563_buffcat_styled"],
  quest_style_superlevel_tntina: [220, "cosmeticvarianttoken:vtid_573_tntina_styled"],
  quest_style_superlevel_photographer: [260, "cosmeticvarianttoken:vtid_564_photographer_styled"],
  quest_style_superlevel_bananaagent: [300, "cosmeticvarianttoken:vtid_566_bananaagent_styled"]
};

test("12.00's data: the Golden Agent quests, their levels and gold style tokens", () => inBuild(v1200, () => {
  const schedule = athenaChallengeSchedules().season12_abchallenges_schedule;
  assert.ok(schedule.bundles.some(({ bundle, unlockType }) => bundle === "missionbundle_s12_superlevel" && unlockType === "OnScheduleGranted"));
  assert.ok(athenaSeason().grantsToEveryone.some(({ templateId }) => templateId.toLowerCase() === "challengebundleschedule:season12_abchallenges_schedule"));
  const bundle = athenaChallengeBundles().missionbundle_s12_superlevel;
  assert.deepEqual(bundle.quests.map(({ quest }) => quest).sort(), Object.keys(goldenAgents).sort());
  assert.ok(bundle.quests.every(({ requiresBattlePass, grantWithBundle }) => requiresBattlePass && grantWithBundle));
  const tokens = athenaVariantTokens();
  for (const [questId, [level, tokenId]] of Object.entries(goldenAgents)) {
    const quest = getAthenaQuest(questId);
    assert.deepEqual(quest.objectives.map(({ itemEvent, count }) => [itemEvent, count]), [["HasLeveledUpAthenaSeason", level]], questId);
    assert.ok(quest.rewards.some(({ templateId }) => templateId.toLowerCase() === tokenId), questId);
    const token = Object.entries(tokens).find(([id]) => id.toLowerCase() === tokenId)[1];
    // Midas's is Stage4 ("GOLDEN AGENT"), TNTina's Stage7: a stage of the outfit's Progressive channel, not its default.
    assert.equal(token.channel, "Progressive", tokenId);
    const cosmetic = Object.entries(athenaCosmetics()).find(([id]) => id.toLowerCase() === token.cosmetic.toLowerCase())[1];
    const channel = cosmetic.variants.find((entry) => entry.channel === "Progressive");
    assert.ok(channel.options.includes(token.variant) && channel.default !== token.variant, tokenId);
  }
}));

const questState = (session, questId) => Object.values(session.profile("athena").profile.items)
  .find((item) => item.templateId.toLowerCase() === `quest:${questId}`)?.attributes.quest_state;
const ownsGold = (session, questId) => {
  const tokenId = goldenAgents[questId][1];
  const token = Object.entries(athenaVariantTokens()).find(([id]) => id.toLowerCase() === tokenId)[1];
  return ownsTokenStyle(session.profile("athena").profile, token);
};

test("12.00's Golden Agents: with the pass, Midas's gold style at level 100, Brutus's at 140, from the season's XP", () => {
  withSession(v1200, (session) => {
    athenaQuestLogin(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    for (const questId of Object.keys(goldenAgents)) assert.equal(questState(session, questId), "Active", questId);
    addSeasonXp(session, xpTo(100) - 1);
    assert.equal(session.profile("athena").profile.stats.attributes.level, 99);
    assert.equal(questState(session, "quest_style_superlevel_midas"), "Active");
    addSeasonXp(session, 1);
    const stats = session.profile("athena").profile.stats.attributes;
    assert.deepEqual([stats.level, stats.book_level], [100, 100]);
    assert.equal(questState(session, "quest_style_superlevel_midas"), "Claimed");
    assert.ok(ownsGold(session, "quest_style_superlevel_midas"), "Midas (tier 100) holds his Golden Agent style");
    assert.equal(questState(session, "quest_style_superlevel_skulldude"), "Active");
    addSeasonXp(session, xpTo(140) - xpTo(100));
    assert.equal(session.profile("athena").profile.stats.attributes.level, 140);
    assert.equal(questState(session, "quest_style_superlevel_skulldude"), "Claimed");
    assert.equal(questState(session, "quest_style_superlevel_buffcat"), "Active");
  });
});

test("12.00's Golden Agents: a player past level 140 who buys the pass gets Midas's and Brutus's at once; none without the pass", () => {
  withSession(v1200, (session) => {
    athenaQuestLogin(session);
    addSeasonXp(session, xpTo(150));
    assert.equal(session.profile("athena").profile.stats.attributes.level, 150);
    for (const questId of Object.keys(goldenAgents)) assert.equal(questState(session, questId), undefined, `${questId} needs the pass`);
    buyBattlePass(session, seasonRewardFunctions());
    assert.equal(questState(session, "quest_style_superlevel_midas"), "Claimed");
    assert.equal(questState(session, "quest_style_superlevel_skulldude"), "Claimed");
    assert.ok(ownsGold(session, "quest_style_superlevel_midas"));
    assert.equal(questState(session, "quest_style_superlevel_buffcat"), "Active");
    assert.equal(questState(session, "quest_style_superlevel_bananaagent"), "Active");
  });
});

test("12.00's lobby and flags: LobbySeason11 for Battle Royale, LobbySeason12 and Season12; Season 11's Dungeons end with 11.50", () => {
  configureEvents({ mode: "auto" });
  try {
    const flags = activeEventFlags(v1200);
    for (const flag of [lobbySeason11, lobbySeason12, season12]) assert.ok(flags.includes(flag), flag);
    assert.equal(flags.includes(dungeonsFlag), false);
    const old = activeEventFlags(v1150);
    assert.equal(old.includes(lobbySeason12) || old.includes(season12), false, "11.50 is as it was");
    assert.ok(old.includes(dungeonsFlag));
  } finally {
    configureEvents(null);
  }
  assert.ok(apolloIntroBuilds.includes(Number(v1200)));
});

test("12.00's playlists: 11.50's, Team Rumble, the Arena's Season 12 Hype, Creative, Battle Lab", () => {
  assert.deepEqual(buildPlaylists[v1200], buildPlaylists[v1150]);
  const on = (id, build) => {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    return Number(first) <= Number(build) && Number(build) <= Number(last);
  };
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "battleLab"]) assert.ok(on(id, v1200), id);
  assert.equal(on("teamRumbleSeason11", v1200), false);
  assert.equal(on("teamRumbleSeason12", v1150), false);
  assert.equal(arenaSeasonOf(v1200), 12);
  assert.equal(arenaSeasonOf(v1150), 11);
  assert.equal(arenaEventId("Solo", 12), "epicgames_Arena_S12_Solo");
});

test("12.00's lobby background: Season 12's stage (T_BP12_Lobby) for the lobby and vault; 11.x keep season11", () => {
  const stages = (build) => dynamicBackgroundsFor(build, new Date("2026-12-08T00:00:00Z")).backgrounds.backgrounds.map(({ key, stage }) => [key, stage]);
  assert.deepEqual(stages(v1200), [["lobby", "season12"], ["vault", "season12"]]);
  assert.equal(dynamicBackgroundsFor(v1200)._activeDate, new Date(releasedOn(v1200)).toISOString());
  assert.deepEqual(stages(v1150), [["lobby", "season11"], ["vault", "season11"]]);
  assert.equal(dynamicBackgroundsFor("9603448").lastModified, "2026-12-01T00:00:00.000Z", "11.00's section is as it was");
});

test("Season 12's Save the World quest lines: No Dancing from 12.00, School of Hard Knox from 12.21, neither in Season 11 or 13", () => {
  const starts = (build) => inBuild(build, () => eventQuests().filter((questId) => questId.startsWith("s12_")));
  assert.deepEqual(starts(v1150), []);
  assert.deepEqual(starts(v1200), ["s12_gathercollect_quest_a1"]);
  assert.deepEqual(starts("12353830"), ["s12_gathercollect_quest_a1", "s12_fetch_quest_b1"]);
  assert.deepEqual(starts("13498980"), ["s12_gathercollect_quest_a1", "s12_fetch_quest_b1"]);
  assert.deepEqual(starts("13649278"), []);
  inBuild("12353830", () => {
    assert.ok(activeEventFlags("12353830").includes(season12NoDancing) && activeEventFlags("12353830").includes(season12Spies));
    assert.equal(eventQuestLine(season12NoDancing).size, 7);
    assert.equal(eventQuestLine(season12Spies).size, 7);
    assert.ok(eventQuestLine(season12Spies).has("s12_buildradar_quest_b7"));
  });
});
