import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaChallengeBundles, getAthenaQuest } from "../src/gamedata/athena.js";
import { advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions } from "../src/profiles/athena.js";
import { heldGiftBoxes } from "../src/profiles/giftboxes.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";

// Fortnite 10.40 (CL-9380822, Season X): its challenge bundles' reward gift boxes. From 8.00 a reward's box is in its
// RewardGiftBox (GiftBoxToUse); the 8.00-11.50 overlays were extracted before the extractor read it there, so they gave
// every bundle reward without its box. Their giftBox fields come from a fresh extraction of each build.
const v1040 = "9380822";
const withPass = (run) => inBuild(v1040, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-q1040-"));
  try {
    const session = openSession(createProfileStore(dir), "a1040000000000000000000000000001");
    athenaQuestLogin(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    return run(session);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
const items = (session, profileId = "athena") => Object.entries(session.profile(profileId).profile.items);
const held = (session, templateId) => items(session).find(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
const boxesOf = (session, bundleId) => heldGiftBoxes(session.profile("profile0").profile).map(([, item]) => item)
  .filter((item) => item.attributes.params?.HeaderTemplateId === `ChallengeBundle:${bundleId}`);

test("10.40's data: the Season X missions' Battle Stars and the Birthday pickaxe name their gift boxes", () => inBuild(v1040, () => {
  const mission = athenaChallengeBundles().missionbundle_s10_01a;
  assert.deepEqual(mission.completionSteps[0].rewards.map(({ templateId, giftBox }) => [templateId, giftBox]),
    [["AccountResource:athenabattlestar", "GiftBox:gb_missioncomplete"], ["Token:athenabattlepass_weeklychallenge_token", undefined]]);
  assert.deepEqual(athenaChallengeBundles().questbundle_birthday2019_br.completionSteps,
    [{ count: 4, rewards: [{ giftBox: "GiftBox:gb_generic", quantity: 1, templateId: "AthenaPickaxe:pickaxe_id_233_birthday2019" }] }]);
}));

test("10.40's first Season X mission done: its Battle Stars come in GB_MissionComplete naming the bundle, the token without a box", () => {
  withPass((session) => {
    const [, bundle] = held(session, "ChallengeBundle:missionbundle_s10_01a");
    assert.deepEqual(boxesOf(session, "missionbundle_s10_01a"), []);
    const tracker = session.profile("athena");
    const questId = tracker.profile.items[bundle.attributes.grantedquestinstanceids[0]].templateId.split(":")[1];
    advanceAthenaObjectives(session, getAthenaQuest(questId).objectives.map(({ name }) => ({ statName: name, count: 1_000_000 })));
    const boxes = boxesOf(session, "missionbundle_s10_01a");
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0].templateId, "GiftBox:gb_missioncomplete");
    assert.deepEqual(boxes[0].attributes.lootList.map(({ itemType }) => itemType), ["AccountResource:athenabattlestar"]);
    assert.ok(held(session, "Token:athenabattlepass_weeklychallenge_token"), "the hidden token is given too");
  });
});

// The builds between those had none of the boxes: they take them from the fresh extractions before and after them, where the
// bundle has the same quest or the same reward at the same step, and only boxes both of those extractions name.
test("8.00 to 11.50's challenge bundles name their gift boxes, as the freshly extracted builds around them do", () => {
  const boxesIn = (build) => inBuild(build, () => new Map(Object.entries(athenaChallengeBundles()).flatMap(([id, { quests = [], completionSteps = [] }]) => [
    ...quests.filter(({ giftBox }) => giftBox).map(({ quest, giftBox }) => [`${id} ${quest}`, giftBox]),
    ...completionSteps.flatMap(({ count, rewards }) => rewards.filter(({ giftBox }) => giftBox).map(({ templateId, giftBox }) => [`${id} ${count} ${templateId}`, giftBox]))
  ])));
  const fresh = ["5046157", "6165369", "6337466", "7095426", v1040, "10481509", "10800459", "11556442"];
  const extracted = fresh.map(boxesIn);
  for (const build of ["5203069", "5625478", "5793395", "6005771", "6058028", "6428087", "6639283", "6822798", "6922310", "7315705", "7609292", "7704164",
    "7955722", "8456527", "8569414", "8723043", "9603448", "9728272", "9901083", "10082788", "10297577", "10708866", "11039906", "11265652"]) {
    const own = boxesIn(build);
    const after = fresh.findIndex((candidate) => Number(candidate) > Number(build));
    const [before, next] = [extracted[after - 1], extracted[after]];
    assert.ok(own.size > 0, build);
    for (const [entry, giftBox] of own) assert.ok(before.get(entry) === giftBox || next.get(entry) === giftBox, `${build} ${entry} ${giftBox}`);
    const keys = (entry) => inBuild(build, () => { const [id, second, third] = entry.split(" "); const bundle = athenaChallengeBundles()[id];
      return third ? bundle?.completionSteps?.some(({ count, rewards }) => String(count) === second && rewards.some(({ templateId }) => templateId === third))
        : bundle?.quests?.some(({ quest }) => quest === second); });
    for (const [entry, giftBox] of before) if (next.get(entry) === giftBox && keys(entry)) assert.equal(own.get(entry), giftBox, `${build} ${entry}`);
  }
});

// oncePerMatch (bAthenaUpdateObjectiveOncePerMatch, profiles/athena.js recordMatchProgress): 11.01's extraction is the first
// with the whole field, so 5.40 to 11.00 take it for the quests they share. Quest_BR_Eliminate was ten eliminations in any
// matches until 8.40, and Season 8's week 9 "Eliminations in different matches", five, from 8.50.
test("5.40 to 11.00's challenges \"in different matches\" move once a match", () => {
  const quest = (build, id) => inBuild(build, () => getAthenaQuest(id));
  for (const build of ["4352937", "4402180", "4629139", "5046157", "6165369", "7609292", v1040, "9603448"]) {
    assert.equal(quest(build, "quest_br_heist_pickupdiamond_differentmatches").oncePerMatch, true, build);
  }
  assert.deepEqual([quest("6005771", "quest_br_eliminate").objectives[0].count, quest("6005771", "quest_br_eliminate").oncePerMatch], [10, undefined]);
  for (const build of ["6058028", "6165369", "6337466", v1040, "9603448"]) {
    assert.deepEqual([quest(build, "quest_br_eliminate").objectives[0].count, quest(build, "quest_br_eliminate").oncePerMatch], [5, true], build);
    assert.equal(quest(build, "quest_br_ashton_elims_differentmatches").oncePerMatch, true, build);
  }
});
