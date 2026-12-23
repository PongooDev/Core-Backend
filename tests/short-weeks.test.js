import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaChallengeBundles, getAthenaQuest } from "../src/gamedata/athena.js";
import { advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { configureChallenges } from "../src/profiles/challenges.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";

// The weeks whose quests a build's paks don't all have (profiles/challenges.js reachedSteps).
const weekly = "questbundle_s6_week_010";
const questsOf = (bundleId) => athenaChallengeBundles()[bundleId].quests.map(({ quest }) => quest);
const held = (bundleId) => questsOf(bundleId).filter((quest) => getAthenaQuest(quest));

function withStore(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-shortweeks-"));
  configureChallenges({ challengesAllUnlocked: true });
  try {
    run(createProfileStore(dir));
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const bundleOf = (session, bundleId) => Object.values(session.profile("athena").profile.items)
  .find(({ templateId }) => templateId.toLowerCase() === `challengebundle:${bundleId}`);
// How many weeks the season's cumulative challenges count as done, and how many challenges.
const progressOf = (session, quest) => {
  const item = Object.values(session.profile("athena").profile.items).find(({ templateId }) => templateId.toLowerCase() === `quest:${quest}`);
  return item?.attributes[`completion_${getAthenaQuest(quest).objectives[0].name}`] ?? 0;
};

function start(session) {
  setUpAthena(session);
  buyBattlePass(session, seasonRewardFunctions());
  athenaQuestLogin(session);
}

// Every stage of the first `upTo` challenges of the bundle done.
function finish(session, bundleId, upTo = Infinity) {
  const { profile } = session.profile("athena");
  for (const first of [...bundleOf(session, bundleId).attributes.grantedquestinstanceids].slice(0, upTo)) {
    for (let id = first; profile.items[id]; id = profile.items[id].attributes.challenge_linked_quest_given) {
      const quest = getAthenaQuest(profile.items[id].templateId.split(":")[1]);
      advanceAthenaObjectives(session, quest.objectives.map(({ name }) => ({ statName: name, count: 1_000_000 })));
    }
  }
}

test("the builds with a week short of quests, and how many each has", () => {
  for (const [build, bundleId, count] of [["4526925", "questbundle_s6_week_007", 6], ["4573096", weekly, 2], ["4727874", "questbundle_s7_week_010", 2],
    ["5625478", "questbundle_s8_week_007", 5], ["5793395", "questbundle_s8_week_010", 3], ["6005771", "questbundle_s8_week_010", 3]]) {
    inBuild(build, () => assert.deepEqual([questsOf(bundleId).length, held(bundleId).length], [7, count], `${build} ${bundleId}`));
  }
  inBuild("4573279", () => assert.equal(held(weekly).length, 7, "6.31 has them all"));
});

test("a short week is done once the quests the build has are, and pays its rewards once when the next build brings the rest", () => {
  withStore((store) => {
    inBuild("4573096", () => {
      const session = openSession(store, "short");
      start(session);
      finish(session, weekly, 1);
      assert.equal(progressOf(session, "quest_br_s6_cumulative_collecttokens_10"), 0, "one of two");
      assert.equal(bundleOf(session, weekly).attributes.early_completion_steps, undefined);
      finish(session, weekly);
      const { attributes } = bundleOf(session, weekly);
      assert.equal(attributes.num_quests_completed, 2);
      assert.deepEqual(attributes.early_completion_steps, [4, -1], "the season XP at four and the week's token at all; no token for a challenge not done");
      assert.equal(progressOf(session, "quest_br_s6_cumulative_collecttokens_10"), 1);
      session.commit();
    });
    inBuild("4573279", () => {
      const session = openSession(store, "short");
      athenaQuestLogin(session);
      assert.equal(progressOf(session, "quest_br_s6_cumulative_collecttokens_10"), 1);
      assert.equal(bundleOf(session, weekly).attributes.grantedquestinstanceids.length, 9, "6.31's Week 10 lists seven others");
      finish(session, weekly);
      assert.equal(bundleOf(session, weekly).attributes.num_quests_completed, 9);
      assert.equal(progressOf(session, "quest_br_s6_cumulative_collecttokens_10"), 1, "the week counts once");
    });
  });
});

test("Season 8's 55 weekly challenges count the ones done, not a short week's missing ones", () => {
  withStore((store) => inBuild("5793395", () => {
    const session = openSession(store, "short8");
    start(session);
    finish(session, "questbundle_s8_week_010");
    assert.equal(bundleOf(session, "questbundle_s8_week_010").attributes.num_quests_completed, 3);
    assert.equal(progressOf(session, "quest_br_s8_cumulative_collecttokens_010"), 1);
    assert.equal(progressOf(session, "quest_br_s8_cumulative_complete_weeklychallenges_01"), 3);
  }));
});

test("a week the build has whole is only done with all seven", () => {
  withStore((store) => inBuild("4573279", () => {
    const session = openSession(store, "whole");
    start(session);
    finish(session, weekly, 6);
    assert.equal(bundleOf(session, weekly).attributes.num_quests_completed, 6);
    assert.equal(progressOf(session, "quest_br_s6_cumulative_collecttokens_10"), 0);
    finish(session, weekly);
    assert.equal(progressOf(session, "quest_br_s6_cumulative_collecttokens_10"), 1);
    assert.equal(bundleOf(session, weekly).attributes.early_completion_steps, undefined);
  }));
});
