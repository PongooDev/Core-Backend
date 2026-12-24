import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { athenaChallengeBundles, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";
import { addSeasonXp, advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions } from "../src/profiles/athena.js";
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

test("14.00's shop sells what came with it on the day it came, beside the replayed days", () => inBuild(v1400, () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const featured = (date) => itemShopOffers(new Date(`${date}T12:00:00Z`), config).BRWeeklyStorefront;
  const set = featured("2020-08-30");
  const surfer = set.find(({ templateId }) => templateId === "AthenaCharacter:cid_847_athena_commando_m_soy_2as3c");
  assert.deepEqual([surfer.title, surfer.itemGrants.map(({ templateId }) => templateId).includes("AthenaBackpack:bid_605_soy_y0dw7")], ["Silver Surfer", true]);
  assert.deepEqual(set.slice(0, 3).map(({ price }) => price), [1500, 800, 800]);
  assert.deepEqual(featured("2020-09-04").slice(0, 4).map(({ title }) => title), ["Dread Fate", "Dread Omen", "Dread Oracle Axe", "Dread Strikers"]);
  assert.equal(featured("2020-09-05")[0].title, "Say So");
  for (const date of ["2020-08-27", "2020-10-10", "2020-12-01"]) {
    assert.ok(featured(date).length > 0, date);
    assert.ok(!featured(date).some(({ title }) => ["Silver Surfer", "Dread Fate", "Say So"].includes(title)), date);
  }
}));
