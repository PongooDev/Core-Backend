import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { season12 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { athenaObjectiveStat, athenaVariantTokens, getAthenaQuest } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { addSeasonXp, advanceAthenaObjectives, athenaNeedsSetUp, athenaQuestLogin, grantAthenaQuest, punchCardTemplateId, recordMatchProgress, seasonRewardFunctions } from "../src/profiles/athena.js";
import { challengeSeasonBegin, configureChallenges, toggleQuestActiveState, weekPlan } from "../src/profiles/challenges.js";
import { advanceObjective, claimQuest, skipTutorial } from "../src/profiles/progress.js";
import { unlockRewardNode } from "../src/profiles/rewardgraphs.js";
import { buyBattlePass, giveSeasonReward } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { setUpProfile } from "../src/profiles/setup.js";
import { createProfileStore } from "../src/profiles/store.js";
import { ownsTokenStyle } from "../src/profiles/variants.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { clientCommands } from "../src/services/mcp/commands/index.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 12.00 (CL-11556442, Chapter 2 Season 2): every quest family its data has, its Save the World achievements, and
// the quests its accolades count.
const v1200 = "11556442";
const withSession = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-q1200-"));
  try {
    return inBuild(v1200, () => run(openSession(createProfileStore(dir), "a1200000000000000000000000000002")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const items = (session, profileId = "athena") => Object.entries(session.profile(profileId).profile.items);
const held = (session, templateId, profileId = "athena") => items(session, profileId).find(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
const questState = (session, questId, profileId = "athena") => held(session, `Quest:${questId}`, profileId)?.[1].attributes.quest_state;
const scheduleBundles = (session, scheduleId) => {
  const schedule = held(session, `ChallengeBundleSchedule:${scheduleId}`)?.[1];
  return (schedule?.attributes.granted_bundles ?? []).map((id) => session.profile("athena").profile.items[id]?.templateId.split(":")[1]);
};
// Each objective of a quest reported by the gameserver (UpdateQuests) to its count.
const finish = (session, questId) => advanceAthenaObjectives(session, getAthenaQuest(questId).objectives.map(({ name, count }) => ({ statName: name, count })));
const ownsToken = (session, tokenId) => {
  const token = Object.entries(inBuild(v1200, athenaVariantTokens)).find(([id]) => id.toLowerCase() === tokenId.toLowerCase())[1];
  return ownsTokenStyle(session.profile("athena").profile, token);
};
const withPass = (run) => withSession((session) => {
  athenaQuestLogin(session);
  buyBattlePass(session, seasonRewardFunctions());
  athenaQuestLogin(session);
  return run(session);
});

test("12.00's weekly missions and XP coins unlock week for week, the coins' schedule following the missions'", () => {
  configureChallenges({ challengeUnlock: { season12: { mode: "manual", manualWeeks: 3 } } });
  try {
    withSession((session) => {
      athenaQuestLogin(session);
      assert.deepEqual(scheduleBundles(session, "season12_mission_schedule"), ["missionbundle_s12_week_01", "missionbundle_s12_week_02"], "Week 3 is a stand-in in 12.00");
      assert.deepEqual(scheduleBundles(session, "season12_schedule_event_coincollect"),
        ["questbundle_event_s12_coincollectxp_week_01", "questbundle_event_s12_coincollectxp_week_02", "questbundle_event_s12_coincollectxp_week_03"]);
      // A coin is the gameserver's to report; its quest (no reward in 12.00's data: the coin's XP is the match's) completes.
      finish(session, "quest_s12_xpcoins_gold_w1");
      assert.equal(questState(session, "quest_s12_xpcoins_gold_w1"), "Claimed");
    });
  } finally {
    configureChallenges(undefined);
  }
});

test("the weeks 12.00 to 12.30 hold as stand-ins are never given, one held goes, the coins' weeks stay, and the next build gives them", () => {
  configureChallenges({ challengesAllUnlocked: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-s12weeks-"));
  try {
    const session = openSession(createProfileStore(dir), "a1200000000000000000000000000003");
    const given = (build, scheduleId) => inBuild(build, () => { athenaQuestLogin(session); return scheduleBundles(session, scheduleId).map((id) => Number(id.slice(-2))); });
    const upTo = (last) => Array.from({ length: last }, (_, i) => i + 1);
    for (const [build, last] of [["11556442", 2], ["11883027", 4], ["12353830", 6], ["12624643", 8], ["12837456", 10]]) {
      assert.deepEqual(given(build, "season12_mission_schedule"), upTo(last), build);
      assert.deepEqual(given(build, "season12_schedule_event_coincollect"), upTo(10), `${build}'s coins`);
      assert.deepEqual(inBuild(build, () => weekPlan().weeks.filter(({ unfinished }) => unfinished).map(({ week }) => week)), upTo(10).slice(last), build);
    }
    // Back on 12.00 the weeks it hasn't finished go, but not one with progress.
    inBuild("12837456", () => advanceAthenaObjectives(session, [{ statName: getAthenaQuest("quest_s12_w4_q01").objectives[0].name, count: 5 }]));
    assert.deepEqual(given("11556442", "season12_mission_schedule"), [1, 2, 4]);
    assert.deepEqual(given("12837456", "season12_mission_schedule").sort((a, b) => a - b), upTo(10));
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// 12.00's quests name their rows in AthenaCompositeObjectiveStatTable_Master (parents _A and _B): the XP coins' ComplexCustom
// rows and the accolades' Accolade rows, which the gameserver reports. From 11.30 the rows' tags are tag containers.
test("12.00's composite stat rows: an XP coin and an accolade advance from the gameserver's report; the rows keep their tags", () => {
  assert.equal(inBuild(v1200, () => athenaObjectiveStat("xpcoin_blue_w01_01"))?.type, "ComplexCustom");
  assert.equal(inBuild(v1200, () => athenaObjectiveStat("accolade_assault_expert"))?.type, "Accolade");
  withSession((session) => {
    const athena = session.profile("athena");
    const coins = grantAthenaQuest(athena, "quest_s12_xpcoins_blue_w1");
    const expert = grantAthenaQuest(athena, "quest_s12_feat_accolade_weaponexpert_ar");
    advanceAthenaObjectives(session, [{ statName: "quest_s12_xpcoins_blue_w1_obj01", count: 1 }, { statName: "quest_s12_feat_accolade_weaponexpert_ar_obj", count: 1 }]);
    assert.equal(athena.profile.items[coins].attributes.completion_quest_s12_xpcoins_blue_w1_obj01, 1);
    assert.equal(athena.profile.items[expert].attributes.completion_quest_s12_feat_accolade_weaponexpert_ar_obj, 1);

    // "Eliminate opponents" (killingblow_athena_player, Homebase.Class both sides) is counted from the match's results, as
    // the gameserver holds it back; "top 25 in solo" (context Athena.Playlist.Solo) only in a solo.
    const eliminate = grantAthenaQuest(athena, "quest_s11_daily_elim");
    const solo = grantAthenaQuest(athena, "athenadaily_solo_top25");
    recordMatchProgress(session, 9, { place: 3, kills: 2, maxTeamSize: 4 });
    assert.equal(athena.profile.items[eliminate].attributes.completion_quest_s11_daily_elim, 2);
    assert.equal(athena.profile.items[solo].attributes.completion_daily_athena_solo_top25_v2, 0);
    recordMatchProgress(session, 2, { place: 3, kills: 0, maxTeamSize: 1 });
    assert.equal(athena.profile.items[solo].attributes.completion_daily_athena_solo_top25_v2, 1);
  });
});

test("12.00's missions: a challenge's XP, the weekly and Brutus's tokens; 18 of his tokens give his Ghost and Shadow bundle", () => {
  withSession((session) => {
    athenaQuestLogin(session);
    for (const questId of ["quest_ab_skulldude_grant", "quest_ab_midas_grant", "quest_secret_catchflopper"]) assert.equal(questState(session, questId), "Active", questId);
    // Season12_ABChallenges_Schedule's Ghost and Shadow bundles are Manually: the schedule gives only the Golden Agents'.
    assert.deepEqual(scheduleBundles(session, "season12_abchallenges_schedule"), ["missionbundle_s12_superlevel"]);
    const xp = session.profile("athena").profile.stats.attributes.xp;
    finish(session, "quest_s12_w1_q01");
    assert.equal(questState(session, "quest_s12_w1_q01"), "Claimed");
    const stats = session.profile("athena").profile.stats.attributes;
    assert.ok(stats.level > 1 || stats.xp >= xp + 40000, "40,000 season XP");
    assert.equal(held(session, "Token:athenabattlepass_weeklychallenge_token")?.[1].quantity, 1);
    assert.equal(held(session, "Token:athenabattlepass_skulldudebundle_token")?.[1].quantity, 1);
    const grant = held(session, "Quest:quest_ab_skulldude_grant")[1];
    assert.equal(grant.attributes.completion_season12_cumulative_skulldude_token, 1);
    giveSeasonReward(session, { templateId: "Token:athenabattlepass_skulldudebundle_token", quantity: 17 }, seasonRewardFunctions());
    assert.equal(questState(session, "quest_ab_skulldude_grant"), "Claimed");
    assert.deepEqual(scheduleBundles(session, "season12_abchallenges_schedule"), ["missionbundle_s12_superlevel", "missionbundle_s12_ab_skulldude"]);
    // His Final GHOST and SHADOW Missions (bStartActive false) wait Inactive for the player's pick.
    assert.equal(questState(session, "quest_ab_skulldude_ego"), "Inactive");
    assert.equal(questState(session, "quest_ab_skulldude_alter"), "Inactive");
    toggleQuestActiveState(session, [held(session, "Quest:quest_ab_skulldude_ego")[0]]);
    assert.equal(questState(session, "quest_ab_skulldude_ego"), "Active");
    // Brutus (a Battle Pass tier) owned, his Ghost style goes on his item.
    seasonRewardFunctions().grantCosmetic(session, "AthenaCharacter:cid_692_athena_commando_m_henchmantough");
    finish(session, "quest_ab_skulldude_ego");
    assert.ok(ownsToken(session, "CosmeticVariantToken:vtid_506_henchmantough_styleb"), "Brutus's Ghost style");
    // Midas's grant quest names no reward in 12.00's paks, and his bundle stays ungiven.
    assert.equal(held(session, "ChallengeBundle:missionbundle_s12_ab_midas"), undefined);
    athenaQuestLogin(session);
    assert.ok(held(session, "ChallengeBundle:missionbundle_s12_ab_skulldude"), "an earned bundle stays");
  });
});

// Brutus's bundle earned: his 18 tokens given as the weekly missions' steps would.
const earnBrutusBundle = (session) => {
  athenaQuestLogin(session);
  giveSeasonReward(session, { templateId: "Token:athenabattlepass_skulldudebundle_token", quantity: 18 }, seasonRewardFunctions());
  return { ego: held(session, "Quest:quest_ab_skulldude_ego")[0], alter: held(session, "Quest:quest_ab_skulldude_alter")[0] };
};

test("12.00's Final GHOST or SHADOW Mission: ToggleQuestActiveState picks one, changes it, and a done one ends the choice", () => {
  withSession((session) => {
    const { ego, alter } = earnBrutusBundle(session);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Inactive", "Inactive"]);
    // An Inactive mission doesn't advance from the match's report.
    finish(session, "quest_ab_skulldude_alter");
    assert.equal(questState(session, "quest_ab_skulldude_alter"), "Inactive");
    assert.deepEqual(toggleQuestActiveState(session, ["Quest:quest_ab_skulldude_alter"]), []);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Inactive", "Active"]);
    // Changing the final mission: the other one picked makes this one Inactive, whether the request names one or both.
    toggleQuestActiveState(session, [ego]);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Active", "Inactive"]);
    toggleQuestActiveState(session, [ego, alter]);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Inactive", "Active"]);
    assert.deepEqual(toggleQuestActiveState(session, ["not-a-quest"]), ["not-a-quest"]);
    seasonRewardFunctions().grantCosmetic(session, "AthenaCharacter:cid_692_athena_commando_m_henchmantough");
    finish(session, "quest_ab_skulldude_alter");
    assert.ok(ownsToken(session, "CosmeticVariantToken:vtid_507_henchmantough_stylec"), "Brutus's Shadow style");
    toggleQuestActiveState(session, [ego]);
    assert.equal(questState(session, "quest_ab_skulldude_ego"), "Inactive", "the other mission stays closed once one is done");
    assert.equal(ownsToken(session, "CosmeticVariantToken:vtid_506_henchmantough_styleb"), false);
  });
});

// Core-Backend #516: the lobby's henchmen room closes the other mission and shows the picked style only when athena holds the
// done mission's CosmeticVariantToken as an item; 12.10 announces the style in GB_VariantTokenApplied.
const tokenItem = (session, tokenId) => held(session, `CosmeticVariantToken:${tokenId}`);
test("12.00's Final SHADOW Mission done: its tokens are athena items, the GHOST one's aren't; 12.00 gives no box", () => {
  withSession((session) => {
    const { alter } = earnBrutusBundle(session);
    seasonRewardFunctions().grantCosmetic(session, "AthenaCharacter:cid_692_athena_commando_m_henchmantough");
    toggleQuestActiveState(session, [alter]);
    finish(session, "quest_ab_skulldude_alter");
    // 12.00's mission gives the outfit's and back bling's styles (12.10 adds the glider's).
    const rewards = getAthenaQuest("quest_ab_skulldude_alter").rewards.map(({ templateId }) => templateId.split(":")[1]);
    assert.deepEqual(rewards, ["vtid_507_henchmantough_stylec", "vtid_509_henchmantough_backbling_stylec"]);
    for (const tokenId of rewards) assert.equal(tokenItem(session, tokenId)?.[1].quantity, 1, tokenId);
    assert.equal(tokenItem(session, "vtid_506_henchmantough_styleb"), undefined);
    assert.ok(ownsToken(session, "CosmeticVariantToken:vtid_507_henchmantough_stylec"));
    assert.equal(items(session, "profile0").filter(([, item]) => item.templateId.toLowerCase() === "giftbox:gb_varianttokenapplied").length, 0);
  });
});

test("12.10's Final GHOST Mission done: GB_VariantTokenApplied lists its three styles; one done before #516 gets its items at login", () => {
  const v1210 = "11883027";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-q1210-"));
  try {
    inBuild(v1210, () => {
      const session = openSession(createProfileStore(dir), "a1210000000000000000000000000516");
      const { ego } = earnBrutusBundle(session);
      seasonRewardFunctions().grantCosmetic(session, "AthenaCharacter:cid_692_athena_commando_m_henchmantough");
      toggleQuestActiveState(session, [ego]);
      finish(session, "quest_ab_skulldude_ego");
      const boxes = items(session, "profile0").filter(([, item]) => item.templateId.toLowerCase() === "giftbox:gb_varianttokenapplied");
      assert.equal(boxes.length, 1);
      const ids = ["vtid_506_henchmantough_styleb", "vtid_508_henchmantough_backbling_styleb", "vtid_546_henchmanmaleglider_styleb"];
      assert.deepEqual(boxes[0][1].attributes.lootList.map(({ itemType, itemGuid, itemProfile }) => [itemType.toLowerCase(), itemGuid, itemProfile]),
        ids.map((tokenId) => [`cosmeticvarianttoken:${tokenId}`, tokenItem(session, tokenId)[0], "athena"]));
      // A profile whose mission was done before: the style without the item, which the next login adds (no box).
      const tracker = session.profile("athena");
      for (const tokenId of ids) tracker.removeItem(tokenItem(session, tokenId)[0]);
      assert.ok(athenaNeedsSetUp(tracker.profile));
      setUpProfile(session, "athena");
      for (const tokenId of ids) assert.equal(tokenItem(session, tokenId)?.[1].quantity, 1, tokenId);
      assert.equal(items(session, "profile0").filter(([, item]) => item.templateId.toLowerCase() === "giftbox:gb_varianttokenapplied").length, 1);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("12.00's ToggleQuestActiveState command: item ids or templates, item_not_found for an id that names no quest", () => {
  withSession((session) => {
    const { ego } = earnBrutusBundle(session);
    const run = (questIds) => clientCommands.ToggleQuestActiveState({ req: { body: { questIds } }, session, profileId: "athena" });
    run([ego]);
    assert.equal(questState(session, "quest_ab_skulldude_ego"), "Active");
    run(["Quest:quest_ab_skulldude_alter"]);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Inactive", "Active"]);
    assert.throws(() => run(["missing-quest"]), (error) => error.errorCode === "errors.com.epicgames.fortnite.item_not_found");
    assert.equal(questState(session, "quest_ab_skulldude_alter"), "Active");
  });
});

test("12.00: Brutus's missions given Active before startActive go Inactive at the quest login; a picked one stays", () => {
  withSession((session) => {
    const { ego, alter } = earnBrutusBundle(session);
    const tracker = session.profile("athena");
    for (const id of [ego, alter]) tracker.setItemAttribute(id, "quest_state", "Active");
    athenaQuestLogin(session);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Inactive", "Inactive"]);
    toggleQuestActiveState(session, [ego]);
    athenaQuestLogin(session);
    assert.deepEqual([questState(session, "quest_ab_skulldude_ego"), questState(session, "quest_ab_skulldude_alter")], ["Active", "Inactive"]);
  });
});

test("12.00: briefings done before the grant quest or its token was held count at the quest login", () => {
  withSession((session) => {
    athenaQuestLogin(session);
    const tracker = session.profile("athena");
    // 18 of Brutus's tokens held before the quest counted them, and a week's ten briefings done with no token given.
    const [grantId] = held(session, "Quest:quest_ab_skulldude_grant");
    tracker.removeItem(grantId);
    giveSeasonReward(session, { templateId: "Token:athenabattlepass_skulldudebundle_token", quantity: 8 }, seasonRewardFunctions());
    const [weekId] = held(session, "ChallengeBundle:missionbundle_s12_week_01");
    tracker.setItemAttribute(weekId, "num_quests_completed", 10);
    athenaQuestLogin(session);
    assert.equal(held(session, "Token:athenabattlepass_skulldudebundle_token")[1].quantity, 10, "the week's ten steps' tokens");
    assert.equal(held(session, "Quest:quest_ab_skulldude_grant")[1].attributes.completion_season12_cumulative_skulldude_token, 10);
    giveSeasonReward(session, { templateId: "Token:athenabattlepass_skulldudebundle_token", quantity: 8 }, seasonRewardFunctions());
    assert.equal(questState(session, "quest_ab_skulldude_grant"), "Claimed");
    assert.ok(held(session, "ChallengeBundle:missionbundle_s12_ab_skulldude"), "his Final Mission bundle");
  });
});

test("12.00: a Manually bundle the bring-up's schedule gave without its quest is taken back at the quest login", () => {
  withSession((session) => {
    athenaQuestLogin(session);
    const tracker = session.profile("athena");
    const [scheduleItemId, schedule] = held(session, "ChallengeBundleSchedule:season12_abchallenges_schedule");
    tracker.addItem("unearned-quest", { templateId: "Quest:quest_ab_skulldude_alter", attributes: { quest_state: "Active" }, quantity: 1 });
    tracker.addItem("unearned-bundle", { templateId: "ChallengeBundle:missionbundle_s12_ab_midas",
      attributes: { grantedquestinstanceids: ["unearned-quest"], challenge_bundle_schedule_id: scheduleItemId }, quantity: 1 });
    tracker.setItemAttribute(scheduleItemId, "granted_bundles", [...schedule.attributes.granted_bundles, "unearned-bundle"]);
    athenaQuestLogin(session);
    assert.equal(tracker.profile.items["unearned-bundle"], undefined);
    assert.equal(tracker.profile.items["unearned-quest"], undefined);
    assert.deepEqual(scheduleBundles(session, "season12_abchallenges_schedule"), ["missionbundle_s12_superlevel"]);
  });
});

// The day the client counts from the calendar's seasonBegin; the Deadpool and Maya quests come by the same one (CoreV2 #1050).
const clientSeasonDay = (now = new Date()) => Math.floor((now.getTime() - Date.parse(challengeSeasonBegin(now))) / 86400000);

test("12.00's Deadpool challenges: Week 1 with the pass, each week's last quest gives the next week, its quest on its day", () => {
  withPass((session) => {
    assert.deepEqual(scheduleBundles(session, "season12_donut_schedule"), ["questbundle_s12_donut_w1"], "Weeks 2 to 9 are Manually (Week 7 at day 46)");
    finish(session, "quest_s12_donut_w1_a");
    assert.equal(questState(session, "quest_s12_donut_w1_b"), "Active", "the staged second quest");
    finish(session, "quest_s12_donut_w1_b");
    assert.deepEqual(scheduleBundles(session, "season12_donut_schedule"), ["questbundle_s12_donut_w1", "questbundle_s12_donut_w2"]);
    assert.ok(held(session, "AthenaDance:spid_201_donuta") === undefined, "Week 2's spray is Week 2's reward");
    assert.equal(held(session, "Token:athenabattlepass_donut_challenge_token")?.[1].quantity, 1);
    // Quest_S12_Donut_W2_A comes DaysFromEventStart 11 of EventFlag.Season12, on Season 12's replay.
    const day = clientSeasonDay();
    athenaQuestLogin(session);
    assert.equal(questState(session, "quest_s12_donut_w2_a"), day >= 11 ? "Active" : undefined);
  });
});

// Core-Backend #515: on 12.10 Week 1 done gave Week 2 empty. 12.10 came out on the event's day 12 (3 March 2020), so Week 2's
// Quest_S12_Donut_W2_A (DaysFromEventStart 11) comes with its bundle whatever day Season 12's replay stands on; Week 3's
// (day 18) waits for the replay. 12.00's days are the replay's own.
test("12.10's Deadpool Week 2 comes with its quest: the event's days start at the build's release", () => {
  const v1210 = "11883027";
  const replayDays = inBuild(v1200, () => eventDaysOf(season12));
  assert.ok(replayDays === null || replayDays >= 0);
  const days = inBuild(v1210, () => eventDaysOf(season12));
  assert.equal(days, Math.max(replayDays ?? -1, 12));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-q1210-"));
  try {
    inBuild(v1210, () => {
      const session = openSession(createProfileStore(dir), "a1210000000000000000000000000515");
      athenaQuestLogin(session);
      buyBattlePass(session, seasonRewardFunctions());
      athenaQuestLogin(session);
      assert.deepEqual(scheduleBundles(session, "season12_donut_schedule"), ["questbundle_s12_donut_w1"]);
      finish(session, "quest_s12_donut_w1_a");
      finish(session, "quest_s12_donut_w1_b");
      assert.deepEqual(scheduleBundles(session, "season12_donut_schedule"), ["questbundle_s12_donut_w1", "questbundle_s12_donut_w2"]);
      assert.equal(questState(session, "quest_s12_donut_w2_a"), "Active", "Week 2's first quest comes with the week");
      const week2 = held(session, "ChallengeBundle:questbundle_s12_donut_w2")[1];
      assert.equal(week2.attributes.grantedquestinstanceids.length, 1);
      finish(session, "quest_s12_donut_w2_a");
      finish(session, "quest_s12_donut_w2_b");
      assert.ok(held(session, "ChallengeBundle:questbundle_s12_donut_w3"), "Week 2's last quest gives Week 3");
      athenaQuestLogin(session);
      assert.equal(questState(session, "quest_s12_donut_w3_a"), clientSeasonDay() >= 18 ? "Active" : undefined, "Week 3's quest on its day 18");
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// CoreV2 #1050: 12.10's lobby kept the Deadpool "!". Its computer lists, and marks seen, the Donut weeks up to the days since
// the calendar's seasonBegin over 7, and the bang stays while a held week isn't seen; on the replay's first week Week 2,
// given with its quest by day 12, wasn't listed. Season 12's clock stands at least on the build's release day too.
test("12.10's Season 12 clock: the calendar's seasonBegin and the weeks stand at least on the build's release day, three days on", () => {
  const now = new Date();
  const replayDays = inBuild(v1200, () => eventDaysOf(season12)) ?? 0;
  const days = (begin) => Math.floor((now.getTime() - Date.parse(begin)) / 86400000);
  assert.equal(inBuild(v1200, () => days(challengeSeasonBegin(now))), replayDays + 3, "12.00's counts from three days before the replay's first");
  inBuild("11883027", () => {
    const seasonDays = days(challengeSeasonBegin(now));
    assert.equal(seasonDays, Math.max(replayDays, 12) + 3);
    assert.ok(Math.floor(seasonDays / 7) >= 1, "the computer lists Week 2");
    const plan = weekPlan(now);
    assert.equal(plan.begin, challengeSeasonBegin(now));
    assert.ok(plan.weeks[1].unlocked, "Week 2's missions (day 10) are out with 12.10");
  });
});

// Core-Backend #511: Week 1 done gave nothing to see. QuestBundle_S12_Donut_W1's BundleCompletionRewards (CompletionCount 1)
// are the Deadpool token (hidden) and BannerToken_043_S12_Donut, the banner in its RewardGiftBox's GB_Generic: the banner goes
// to the banner editor's profile and the box shows it.
test("12.00's Deadpool Week 1: its banner comes in GB_Generic, the token without a box", () => {
  withPass((session) => {
    assert.equal(inBuild(v1200, () => getAthenaQuest("quest_s12_donut_w1_b"))?.rewards?.[0].templateId, "ChallengeBundle:questbundle_s12_donut_w2");
    finish(session, "quest_s12_donut_w1_a");
    finish(session, "quest_s12_donut_w1_b");
    const banner = held(session, "HomebaseBannerIcon:BRS12_Donut", "profile0");
    assert.ok(banner, "BannerToken_043_S12_Donut's icon row");
    const boxes = items(session, "profile0").filter(([, item]) => item.templateId.toLowerCase() === "giftbox:gb_generic");
    assert.equal(boxes.length, 1);
    const [, box] = boxes[0];
    assert.deepEqual(box.attributes.lootList.map(({ itemType, itemGuid }) => [itemType, itemGuid]), [["HomebaseBannerIcon:BRS12_Donut", banner[0]]]);
    assert.equal(box.attributes.params.HeaderTemplateId, "ChallengeBundle:questbundle_s12_donut_w1");
    assert.equal(held(session, "Token:athenabattlepass_donut_challenge_token")?.[1].quantity, 1);
  });
});

// MrPodge6's report: "Find Deadpool's letter to Epic Games" stayed undone. The lobby's letter (BP_Donut_Discoverable,
// QuestStatRow donut_w1_startquest, a Client row) is credited by the client's quest manager with
// UpdateQuestClientObjectives on athena; a row the gameserver counts can't be claimed that way.
test("12.00's Deadpool letter: UpdateQuestClientObjectives on athena advances Client objectives only", () => {
  withPass((session) => {
    const run = (advance) => clientCommands.UpdateQuestClientObjectives({ req: { body: { advance } }, session, profileId: "athena" });
    assert.equal(athenaObjectiveStat("donut_w1_startquest")?.type, "Client");
    run([{ statName: "quest_s12_donut_w1_a", count: 1, timestampOffset: 0 }]);
    assert.notEqual(questState(session, "quest_s12_donut_w1_a"), "Active", "the letter completes Week 1's first quest");
    assert.equal(questState(session, "quest_s12_donut_w1_b"), "Active", "Don't thank the bus driver comes next");
    run([{ statName: "quest_s12_donut_w1_b", count: 1 }]);
    assert.equal(questState(session, "quest_s12_donut_w1_b"), "Active", "dont_thank_bus_driver is the gameserver's");
  });
});

test("12.00's Season 12 days count from the replay's day 1 while the build serves EventFlag.Season12", () => {
  const day = inBuild(v1200, () => eventDaysOf(season12));
  assert.ok(Number.isInteger(day) && day >= 0 && day < 118, String(day));
  assert.equal(inBuild("11265652", () => eventDaysOf(season12)), null, "11.50 has no Season 12");
});

test("12.00's Maya: her styles' quests by the day, accolade-counted; their keys open one node of their tier", () => {
  withPass((session) => {
    const graph = held(session, "AthenaRewardGraph:s12_heroselections");
    assert.ok(graph, "the season gives her reward graph");
    assert.equal(graph[1].attributes.reward_graph_purchased, true, "tier 1's purchase token");
    assert.equal(graph[1].attributes.reward_keys.length, 10);
    assert.equal(questState(session, "quest_s12_styles1_q01_accolade_ar"), "Active", "Paperdoll's first quest comes with it");
    const day = clientSeasonDay();
    assert.equal(questState(session, "quest_s12_styles1_q10_athenaoutlive"), day >= 54 ? "Active" : undefined);
    // "Earn Assault Rifle Specialist accolades" (accolade_assault_specialist, an Accolade row): the gameserver reports it.
    advanceAthenaObjectives(session, [{ statName: "quest_s12_styles1_q01_accolade_ar_obj", count: 5 }]);
    assert.equal(questState(session, "quest_s12_styles1_q01_accolade_ar"), "Claimed");
    assert.equal(held(session, "Token:athenatoken_brs12_heroselection_01")?.[1].quantity, 1);
    const give = (rewardSession, reward) => giveSeasonReward(rewardSession, reward, seasonRewardFunctions());
    unlockRewardNode(session, graph[0], "ERG.Node.Tier01.1", give);
    assert.ok(ownsToken(session, "CosmeticVariantToken:vtid_448_desertopscamo_hair_styleb"));
    const after = held(session, "AthenaRewardGraph:s12_heroselections")[1].attributes;
    assert.deepEqual(after.reward_nodes_claimed, ["ERG.Node.Tier01.1"]);
    assert.equal(after.reward_keys.find((key) => key.static_key_template_id.toLowerCase().endsWith("_01")).unlock_keys_used, 1);
    assert.throws(() => unlockRewardNode(session, graph[0], "ERG.Node.Tier01.2", give), /left/);
    assert.throws(() => unlockRewardNode(session, graph[0], "ERG.Node.Tier02.1", give), /left/, "Tier 2 needs its own key");
  });
});

// Core-Backend #503: Maya's screen as 12.00's client drives it. Picking an option opens its node (UnlockRewardNode {nodeId,
// rewardGraphId, rewardCfg}); leaving the screen saves the picks (SetRewardGraphConfig {state, rewardGraphId}: the node tag
// of every channel's picked style), which become the graph's player_state and the outfit's active styles the locker, the
// screen's reload and the match loadout read.
test("12.00's Maya: SetRewardGraphConfig keeps the picks in player_state and on the outfit's styles; owned ones only", () => {
  withPass((session) => {
    const run = (command, body) => clientCommands[command]({ req: { body }, session, profileId: "athena" });
    const [graphId] = held(session, "AthenaRewardGraph:s12_heroselections");
    const maya = () => held(session, "AthenaCharacter:cid_695_athena_commando_f_desertopscamo")?.[1];
    const active = (channel) => maya().attributes.variants.find((entry) => entry.channel === channel)?.active;
    assert.ok(maya(), "tier 1 gives her");
    assert.equal(active("Hair"), "Color.014");
    advanceAthenaObjectives(session, [{ statName: "quest_s12_styles1_q01_accolade_ar_obj", count: 5 }]);
    run("UnlockRewardNode", { nodeId: "ERG.Node.Tier01.2", rewardGraphId: graphId, rewardCfg: "" });
    assert.equal(active("Hair"), "Color.014", "opening a node only owns its style");
    const picks = ["ERG.Node.Tier01.2", "ERG.Node.Tier02.0", "ERG.Node.Tier03.0", "ERG.Node.Tier04.0", "ERG.Node.Tier05.0",
      "ERG.Node.Tier06.0", "ERG.Node.Tier07.0", "ERG.Node.Tier08.0", "ERG.Node.Tier09.0", "ERG.Node.Tier10.0"];
    run("SetRewardGraphConfig", { state: picks, rewardGraphId: graphId });
    assert.deepEqual(held(session, "AthenaRewardGraph:s12_heroselections")[1].attributes.player_state, picks);
    assert.equal(active("Hair"), "Color.016", "the picked hair is her active style");
    assert.equal(active("Emissive"), "Emissive1");
    // Back to the tier's default (owned from the start), then to the opened one again: both owned, so both stick.
    run("SetRewardGraphConfig", { state: ["ERG.Node.Tier01.0", ...picks.slice(1)], rewardGraphId: graphId });
    assert.equal(active("Hair"), "Color.014");
    run("SetRewardGraphConfig", { state: picks, rewardGraphId: graphId });
    assert.equal(active("Hair"), "Color.016");
    // Core-Backend #536: a style tried on but not opened (the tier's key is spent) is left out, its channel keeps its style,
    // and the rest of the save goes through.
    run("SetRewardGraphConfig", { state: ["ERG.Node.Tier01.1", ...picks.slice(1)], rewardGraphId: graphId });
    assert.deepEqual(held(session, "AthenaRewardGraph:s12_heroselections")[1].attributes.player_state, picks.slice(1));
    assert.equal(active("Hair"), "Color.016");
    run("SetRewardGraphConfig", { state: picks, rewardGraphId: graphId });
    const tried = ["ERG.Node.Tier01.2", "ERG.Node.Tier02.2", "ERG.Node.Tier02.3", ...picks.slice(2)];
    run("SetRewardGraphConfig", { state: tried, rewardGraphId: graphId });
    assert.deepEqual(held(session, "AthenaRewardGraph:s12_heroselections")[1].attributes.player_state, ["ERG.Node.Tier01.2", ...picks.slice(2)]);
    assert.equal(active("Hair"), "Color.016");
    assert.equal(active("Emissive"), "Emissive1", "an unopened Emissive style isn't set");
    assert.throws(() => run("SetRewardGraphConfig", { state: ["ERG.Node.Tier99.0"], rewardGraphId: graphId }), /isn't a node/);
    assert.throws(() => run("SetRewardGraphConfig", { state: [], rewardGraphId: "nope" }), /No reward graph/);
  });
});

// CoreV2 #1002: the screen opens without the Battle Pass too, and leaving it sends the ten tiers' .0 nodes (her default
// styles), which were refused as "ERG.Node.Tier01.0's style Color.014 isn't owned".
test("12.00's Maya without the pass: her default picks are kept, an unopened style is left out", () => {
  withSession((session) => {
    athenaQuestLogin(session);
    const run = (command, body) => clientCommands[command]({ req: { body }, session, profileId: "athena" });
    const [graphId] = held(session, "AthenaRewardGraph:s12_heroselections");
    assert.equal(held(session, "AthenaCharacter:cid_695_athena_commando_f_desertopscamo"), undefined, "no Maya without the pass");
    const defaults = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].map((tier) => `ERG.Node.Tier${tier}.0`);
    run("SetRewardGraphConfig", { state: defaults, rewardGraphId: graphId });
    assert.deepEqual(held(session, "AthenaRewardGraph:s12_heroselections")[1].attributes.player_state, defaults);
    run("SetRewardGraphConfig", { state: ["ERG.Node.Tier01.1", ...defaults.slice(1)], rewardGraphId: graphId });
    assert.deepEqual(held(session, "AthenaRewardGraph:s12_heroselections")[1].attributes.player_state, defaults.slice(1));
  });
});

test("12.00's Golden Agents and dailies are given; without the pass no Deadpool or Maya", () => {
  withSession((session) => {
    athenaQuestLogin(session);
    assert.equal(held(session, "ChallengeBundleSchedule:season12_donut_schedule"), undefined);
    assert.equal(held(session, "ChallengeBundleSchedule:bundleschedule_styles_paperdoll"), undefined);
    assert.ok(held(session, "ChallengeBundle:missionbundle_s12_superlevel"));
    assert.ok(items(session).some(([, item]) => /^quest:quest_s12_daily_/i.test(item.templateId)), "a Season 12 daily");
    addSeasonXp(session, 1000);
  });
});

// Save the World's achievements (Quest:Achievement_*, Optional): homebaseonboarding's claim gives them, and each gives its
// banner card pack when done.
test("12.00's Save the World achievements: given with the onboarding, counted, their banner packs on the claim", () => {
  withSession((session) => {
    skipTutorial(session);
    clientQuestLogin({ session, notifications: [], profileId: "campaign" });
    const achievements = ["achievement_buildstructures", "achievement_destroygnomes", "achievement_explorezones", "achievement_killmistmonsters",
      "achievement_loottreasurechests", "achievement_playwithothers", "achievement_savesurvivors"];
    for (const questId of achievements) assert.equal(questState(session, questId, "profile0"), "Active", questId);
    advanceObjective(session, "destroy_gnome", 100);
    assert.equal(questState(session, "achievement_destroygnomes", "profile0"), "Completed");
    claimQuest(session, held(session, "Quest:achievement_destroygnomes", "profile0")[0]);
    assert.equal(questState(session, "achievement_destroygnomes", "profile0"), "Claimed");
    assert.deepEqual(getQuest("achievement_destroygnomes").rewards.map(({ templateId }) => templateId.toLowerCase()), ["cardpack:cardpack_achievement_banner_gognome"]);
    assert.ok(held(session, "CardPack:cardpack_achievement_banner_gognome", "profile0"), "the GoGnome banner's pack");
  });
});

// The accolades a 12.00 match reports (CoreV2's recordresults accoladeXp and accolades): their XP is the match's season XP,
// each medal punches today's card, whose punches pay AthenaSeason12's own MedalsPunchCard XP (5,000 for the first), and the
// XP moves the season level and its quests.
test("12.00's accolades: their XP and medals at the match's end, on Season 12's punch card", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Accolades1200");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.00-CL-11556442", "Content-Type": "application/json" };
    const go = (method, urlPath, body, token = player.token) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath,
      headers: { ...headers, Authorization: `bearer ${token}` } }, body ? JSON.stringify(body) : undefined);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {})).status, 200);
    const dedicated = await dedicatedServerToken(backend.port);
    const report = await go("POST", "/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 2, matchId: "accolades1200", countWins: true,
      results: [{ accountId: player.accountId, place: 40, kills: 1, botKills: 0, secondsAlive: 300, accoladeXp: 1200,
        accolades: [{ templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 1, medal: true }, { templateId: "Accolades:AccoladeId_012_Elimination", count: 1, medal: false }] }] }, dedicated);
    assert.equal(report.status, 200);
    const [result] = report.body.results;
    assert.equal(result.totalSeasonXpGained, 1200 + 5000);
    const query = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, {});
    const { profile } = query.body.profileChanges[0];
    const card = Object.values(profile.items).find(({ templateId }) => templateId === punchCardTemplateId);
    assert.equal(card.attributes.medal_punch_list[0], "Accolades:AccoladeId_014_Elimination_Bronze");
    assert.ok(profile.stats.attributes.level > 1 || profile.stats.attributes.xp >= 6200, "the season XP");
  } finally {
    backend.close();
  }
});
