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
