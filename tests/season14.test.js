import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetBattlePass } from "../src/battlepass/reset.js";
import { inBuild } from "../src/builds/context.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { athenaChallengeBundles, athenaSeason, getAthenaQuest, seasonDailyIds } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";
import { addSeasonXp, advanceAthenaObjectives, athenaQuestLogin, dailyRuntimeOptions, quickChallengesCardTemplateId, recordMatchProgress, seasonRewardFunctions } from "../src/profiles/athena.js";
import { challengeWeekCount, configureChallenges, settleChallengeSchedules, weekPlan } from "../src/profiles/challenges.js";
import { buyBattlePass, switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { itemShopOffers, nextReplayOf } from "../src/store/itemshop.js";

// Chapter 2 Season 4 as 14.00's (CL-14211474) paks have it: gamedata/14211474.
const v1400 = "14211474";
const v1340 = "14113327";

const withPlayer = (name, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-s14-"));
  configureEvents({ mode: "auto", seasonStarts: { 14: "2020-08-27" }, datedFlags: sanitizeDatedFlags({}) });
  try {
    inBuild(v1400, () => {
      const session = openSession(createProfileStore(dir), name);
      switchSeason(session);
      athenaQuestLogin(session);
      run(session, session.profile("athena").profile);
    });
  } finally {
    configureEvents(null);
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const heldIds = (profile, prefix) => Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase()).filter((id) => id.startsWith(prefix));
const holds = (profile, templateId) => heldIds(profile, templateId.toLowerCase()).includes(templateId.toLowerCase());
const finish = (session, questId) => advanceAthenaObjectives(session, getAthenaQuest(questId).objectives.map(({ name, count }) => ({ statName: name, count })));

test("14.00 plays Season 14 from its own data: a hundred tiers, levels by XP, two finished weeks", () => inBuild(v1400, () => {
  assert.equal(dataBuild(v1400), v1400);
  const season = athenaSeason();
  assert.deepEqual([season.seasonNumber, season.numBookLevels, season.xpOnlySeason], [14, 100, true]);
  assert.equal(challengeWeekCount(), 2);
  assert.equal(inBuild(v1340, () => athenaSeason().seasonNumber), 13);
}));

const quickOf = (profile) => Object.entries(profile.items).filter(([, item]) => /^quest:quest_(s13_)?repeatable_/i.test(item.templateId) && item.attributes.quest_state === "Active");

test("14.00's Quick Challenges are the 40 its data weighs, Season 13's among them, at 10,000 XP", () => {
  inBuild(v1400, () => {
    const ids = seasonDailyIds();
    assert.deepEqual([ids.length, ids.filter((id) => id.startsWith("quest_s13_repeatable_")).length, ids.includes("quest_repeatable_equipdisguise")], [40, 35, true]);
    assert.ok(!ids.includes("quest_s13_repeatable_rideshark"), "weight 0 on 14.00");
    for (const id of ids) assert.deepEqual(getAthenaQuest(id).rewards, [{ quantity: 10000, templateId: "AccountResource:athenaseasonalxp" }], id);
  });
  assert.ok(inBuild(v1340, seasonDailyIds).every((id) => id.startsWith("quest_s13_repeatable_")));
  assert.deepEqual(dailyRuntimeOptions(v1400), ["bShowAthenaDailyQuests=true"]);
});

const countedFromResult = ["quest_s13_repeatable_elim", "quest_s13_repeatable_placement"];
for (const questId of countedFromResult) {
  test(`${questId} is done by the match's result, not by the gameserver's progress`, () => withPlayer("result", (session, profile) => {
    const quick = quickOf(profile);
    const [itemId, item] = quick.find(([, { templateId }]) => templateId.toLowerCase() === `quest:${questId}`) ?? quick[0];
    item.templateId = `Quest:${questId}`;
    finish(session, questId);
    assert.equal(profile.items[itemId].attributes.quest_state, "Active");
    recordMatchProgress(session, 10, { place: 10, kills: 3, maxTeamSize: 2, contextTags: ["Athena.Playlist.Duo"] });
    assert.equal(profile.items[itemId].attributes.quest_state, "Claimed");
  }));
}

test("a 14.00 login opens five Quick Challenges, and a done one pays at once and is refilled at a tenth", () => withPlayer("quick", (session, profile) => {
  assert.equal(quickOf(profile).length, 5);
  assert.ok(holds(profile, quickChallengesCardTemplateId));
  // One the gameserver's progress counts for: the pick is random, and two count from the match's result (above).
  const [itemId, item] = quickOf(profile).find(([, { templateId }]) => !countedFromResult.includes(templateId.split(":")[1].toLowerCase()));
  finish(session, item.templateId.split(":")[1]);
  assert.equal(profile.items[itemId].attributes.quest_state, "Claimed");
  assert.deepEqual(quickOf(profile).map(([, { attributes }]) => attributes.xp_reward_scalar).sort(), [0.1, 1, 1, 1, 1]);
}));

test("13.40's and 14.00's Quick Challenges are kept apart, whichever build comes next", () => withPlayer("both", (session, profile) => {
  const login = (build) => inBuild(build, () => {
    switchSeason(session);
    switchSeason(session);
    athenaQuestLogin(session);
    return quickOf(profile).map(([itemId]) => itemId).sort();
  });
  const on14 = quickOf(profile).map(([itemId]) => itemId).sort();
  const on13 = login(v1340);
  assert.equal(on13.length, 5);
  assert.ok(!on13.some((itemId) => on14.includes(itemId)));
  assert.deepEqual([login(v1400), login(v1340), login(v1400)], [on14, on13, on14]);
  // A build with no dailies of its own shows neither.
  inBuild("9603448", () => switchSeason(session));
  assert.deepEqual(quickOf(profile), []);
  assert.deepEqual([login(v1340), login(v1400)], [on13, on14]);
}));

// How an account stands that 14.00 took up before it had Quick Challenges: Season 13's set aside, its day still the profile's.
test("a 13.40 account that already moved to 14.00 gets five Quick Challenges there, and its own back on 13.40 with their progress", () => withPlayer("before", (session, profile) => {
  for (const [itemId] of quickOf(profile)) session.profile("athena").removeItem(itemId);
  delete profile.coreDailyPool;
  delete profile.coreDailyPools;
  inBuild(v1340, () => {
    switchSeason(session);
    athenaQuestLogin(session);
  });
  const on13 = quickOf(profile);
  on13[0][1].attributes.completion_probe = 1;
  const before = structuredClone(on13);
  inBuild(v1400, () => switchSeason(session));
  assert.deepEqual([quickOf(profile).length, profile.coreDailyPool, Object.keys(profile.coreSeasonItems[13]).filter((itemId) => before.some(([id]) => id === itemId)).length], [0, "season13", 5]);
  inBuild(v1400, () => {
    athenaQuestLogin(session);
    athenaQuestLogin(session);
  });
  assert.equal(quickOf(profile).length, 5);
  inBuild(v1340, () => {
    switchSeason(session);
    athenaQuestLogin(session);
  });
  assert.deepEqual(new Map(quickOf(profile)), new Map(before));
}));

test("Season 14's Week 2 comes on Thursday 3 September 2020", () => {
  configureEvents({ mode: "auto", seasonStarts: { 14: "2020-08-27" }, datedFlags: sanitizeDatedFlags({}) });
  try {
    inBuild(v1400, () => {
      const open = (iso) => weekPlan(nextReplayOf(Date.parse(iso), new Date(), null, 14), {}).weeks.filter(({ unlocked }) => unlocked).length;
      assert.deepEqual(["2020-08-27T01:00:00Z", "2020-09-02T23:00:00Z", "2020-09-03T01:00:00Z"].map(open), [1, 1, 2]);
    });
  } finally {
    configureEvents(null);
  }
});

test("buying the pass gives all of its challenges in the purchase, the held weeks' too: the next login adds none", () => withPlayer("buy", (session, profile) => {
  const quests = () => heldIds(profile, "quest:").filter((id) => !/repeatable|daily/.test(id)).sort();
  const before = quests().length;
  buyBattlePass(session, seasonRewardFunctions());
  const bought = quests();
  assert.ok(bought.length > before);
  const schedules = heldIds(profile, "challengebundleschedule:");
  assert.equal(new Set(schedules).size, schedules.length, "no schedule twice");
  athenaQuestLogin(session);
  assert.deepEqual(quests(), bought);
  assert.deepEqual(heldIds(profile, "challengebundleschedule:").sort(), schedules.sort());
}));

test("everyone gets the season's missions and tabs, and only the weeks 14.00 has finished", () => withPlayer("free1400", (session, profile) => {
  configureChallenges(() => ({ challengesAllUnlocked: true }));
  settleChallengeSchedules(session, seasonRewardFunctions());
  for (const { templateId } of athenaSeason().grantsToEveryone) assert.ok(holds(profile, templateId), templateId);
  assert.deepEqual(heldIds(profile, "challengebundle:missionbundle_s14_week_").sort(), ["challengebundle:missionbundle_s14_week_01", "challengebundle:missionbundle_s14_week_02"]);
  assert.deepEqual(heldIds(profile, "challengebundle:questbundle_s14_wasabi_"), [], "Wolverine's come with the Battle Pass");
  const tokens = heldIds(profile, "token:athenabattlepass_").length;
  athenaQuestLogin(session);
  assert.equal(heldIds(profile, "token:athenabattlepass_").length, tokens, "a second login gives no second tab");
}));

test("Wolverine's challenges follow the season's weeks: a schedule each, the placeholders from the third on not given", () => withPlayer("pass1400", (session, profile) => {
  const weeks = (settings) => {
    configureChallenges(() => settings);
    settleChallengeSchedules(session, seasonRewardFunctions());
    return heldIds(profile, "challengebundle:questbundle_s14_wasabi_").sort();
  };
  configureChallenges(() => ({ challengeUnlock: { season14: { mode: "manual", manualWeeks: 1 } } }));
  buyBattlePass(session, seasonRewardFunctions());
  const [first, second] = ["challengebundle:questbundle_s14_wasabi_01", "challengebundle:questbundle_s14_wasabi_02"];
  assert.deepEqual(weeks({ challengeUnlock: { season14: { mode: "manual", manualWeeks: 1 } } }), [first]);
  assert.deepEqual(weeks({ challengesAllUnlocked: true }), [first, second]);
  finish(session, "quest_s14_wasabi_q02");
  assert.ok(holds(profile, "AthenaLoadingScreen:lsid_253_hightowerwasabi"));
}));

const tokensOf = (profile) => Object.fromEntries(Object.values(profile.items)
  .filter(({ templateId }) => templateId === "ChallengeBundleCompletionToken:challengebundleprogresstracker")
  .map(({ attributes }) => [attributes.bundle_template, attributes.completion_bits]));

test("challenges of the Battle Pass page, done and cleaned up, leave the token the page reads them as earned from (CoreV2 #1223)", () => withPlayer("tokens1400", (session, profile) => {
  configureChallenges(() => ({ challengesAllUnlocked: true }));
  buyBattlePass(session, seasonRewardFunctions());
  finish(session, "quest_s14_wasabi_q01");
  assert.deepEqual(tokensOf(profile), {}, "the bundle is still held");
  athenaQuestLogin(session);
  const wolverine = "ChallengeBundle:questbundle_s14_wasabi_01";
  assert.deepEqual(tokensOf(profile), { [wolverine]: [1] });
  assert.equal(holds(profile, wolverine), false, "earned only without the bundle");

  finish(session, "quest_style_honeydew_q01");
  athenaQuestLogin(session);
  assert.deepEqual(tokensOf(profile), { [wolverine]: [1] }, "one of the style's two challenges");
  finish(session, "quest_style_honeydew_q02");
  athenaQuestLogin(session);
  const both = { [wolverine]: [1], "ChallengeBundle:questbundle_s14_alternatestyles_01": [3] };
  assert.deepEqual(tokensOf(profile), both);

  // A player whose challenges were cleaned up before the tokens came.
  for (const [itemId, { templateId }] of Object.entries(profile.items)) if (templateId.startsWith("ChallengeBundleCompletionToken:")) delete profile.items[itemId];
  inBuild(v1340, () => athenaQuestLogin(session));
  assert.deepEqual(tokensOf(profile), {}, "13.40 has no such page");
  athenaQuestLogin(session);
  assert.deepEqual(tokensOf(profile), both);
  athenaQuestLogin(session);
  assert.equal(heldIds(profile, "challengebundlecompletiontoken:").length, 2, "one each");

  resetBattlePass(session, 14);
  athenaQuestLogin(session);
  assert.deepEqual(tokensOf(profile), {}, "a reset pass has nothing done");
}));

test("an outfit's Awakening Challenges give its built-in emote, an ItemAccessToken only 14.00 on is sent", () => withPlayer("thor1400", (session, profile) => {
  buyBattlePass(session, seasonRewardFunctions());
  const emote = "ItemAccessToken:iatid_006_emote_hightowertapas";
  assert.deepEqual(athenaChallengeBundles().questbundle_s14_awakenings_hightowertapas.completionSteps[0].rewards.map(({ templateId }) => templateId), [emote]);
  while (profile.stats.attributes.level < 15) addSeasonXp(session, 50000);
  for (const stage of ["q02", "q03"]) finish(session, `quest_awakenings_hightowertapas_${stage}`);
  assert.equal(holds(profile, emote), false, "the last stage is to come");
  finish(session, "quest_awakenings_hightowertapas_q04");
  assert.equal(heldIds(profile, emote.toLowerCase()).length, 1);
  assert.deepEqual([v1400, v1340].map((build) => inBuild(build, () => isForeignTemplate(emote))), [false, true]);
}));

test("14.00's shop sells what came with it on the day it came", () => inBuild(v1400, () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const featured = (date) => itemShopOffers(new Date(`${date}T12:00:00Z`), config).BRWeeklyStorefront;
  const set = featured("2020-08-30");
  const surfer = set.find(({ templateId }) => templateId === "AthenaCharacter:cid_847_athena_commando_m_soy_2as3c");
  assert.deepEqual([surfer.title, surfer.itemGrants.map(({ templateId }) => templateId).includes("AthenaBackpack:bid_605_soy_y0dw7")], ["Silver Surfer", true]);
  const priced = (offers, ...titles) => titles.map((title) => offers.find((offer) => offer.title === title)?.price);
  assert.deepEqual(priced(set, "Silver Surfer", "Silver Surfer's Surfboard", "Silver Surfer Pickaxe", "Silver Surfer Bundle"), [1500, 800, 800, 2200]);
  const dread = featured("2020-09-04");
  assert.deepEqual(priced(dread, "Dread Fate", "Dread Omen", "Dread Oracle Axe"), [1800, 1500, 1200]);
  assert.ok(dread.find(({ title }) => title === "Dread Fate").itemGrants.some(({ templateId }) => templateId === "AthenaPickaxe:pickaxe_id_452_darkninjapurple1h"));
  assert.deepEqual(priced(itemShopOffers(new Date("2020-09-05T12:00:00Z"), config).BRDailyStorefront, "Say So"), [500]);
  for (const date of ["2020-08-27", "2020-10-10", "2020-10-31"]) {
    assert.ok(featured(date).length > 0, date);
    assert.ok(!featured(date).some(({ title }) => ["Silver Surfer", "Dread Fate", "Say So"].includes(title)), date);
  }
}));

test("a win counts for a challenge that asks for an outfit or a friend only with it (the row's source tags)", () => withPlayer("source1400", (session, profile) => {
  const ordinary = ["Cosmetics.Source.ItemShop", "Cosmetics.Filter.Season.1"];
  const doom = ["Cosmetics.Filter.Season.14", "Cosmetics.QuestsMetaData.Awakening.HightowerDate"];
  const won = { place: 1, kills: 0, maxTeamSize: 2, contextTags: ["Athena.Playlist.Duo"] };
  for (const [questId, result, expected, why] of [
    ["quest_awakenings_hightowerdate_q04", { sourceTags: ordinary }, 0, "another outfit"],
    ["quest_awakenings_hightowerdate_q04", { sourceTags: doom }, 1, "as Doctor Doom"],
    ["quest_awakenings_hightowerdate_q04", { sourceTags: doom, place: 2 }, 0, "second"],
    ["quest_awakenings_hightowerdate_q04", {}, 1, "a CoreV2 that reports no tags"],
    ["quest_awakenings_hightowerdate_q04", { sourceTags: ["Granted.Athena.Quest.Other"] }, 1, "no outfit read"],
    ["quest_punchcard_winwithfriend_01", { sourceTags: ordinary }, 0, "no friend"],
    ["quest_punchcard_winwithfriend_01", { squadFriends: 0 }, 0, "no friend, no tags"],
    ["quest_punchcard_winwithfriend_01", { squadFriends: 1, sourceTags: ordinary }, 1, "with a friend"],
    ["quest_s12_locationdomination_w1_q10a", { sourceTags: ordinary }, 0, "landed elsewhere"],
    ["quest_s12_locationdomination_w1_q10a", { sourceTags: [...ordinary, "Granted.Athena.Quest.Landed.DirtyDocks"], place: 10 }, 1, "landed there, 10th"],
    ["quest_s12_locationdomination_w1_q10a", { sourceTags: [...ordinary, "Granted.Athena.Quest.Landed.DirtyDocks"], place: 11 }, 0, "landed there, 11th"],
    ["quest_s12_locationdomination_w1_q10a", {}, 1, "a landing, a CoreV2 that reports no tags"],
  ]) {
    const objective = getAthenaQuest(questId).objectives[0];
    const item = { templateId: `Quest:${questId}`, attributes: { quest_state: "Active" }, quantity: 1 };
    profile.items.asked = item;
    recordMatchProgress(session, 10, { ...won, ...result });
    assert.equal(item.attributes[`completion_${objective.name}`] ?? 0, expected, `${questId}: ${why}`);
    delete profile.items.asked;
  }
}));
