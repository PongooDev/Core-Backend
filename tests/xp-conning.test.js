import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { xpConningRate } from "../src/profiles/xp.js";

// xpConningRate only reads profile0.
const playerWith = (level, items = {}) => {
  const profile = { stats: { attributes: { level } }, items };
  return { profile: () => ({ profile }) };
};
const skillPoints = (held, nodes = []) => playerWith(1, {
  points: { templateId: "Token:homebasepoints", attributes: {}, quantity: held },
  ...Object.fromEntries(nodes.map((node) => [node, { templateId: `HomebaseNode:${node}`, attributes: {}, quantity: 1 }]))
});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.001, `${actual} is not ${expected}`);

test("11.50's AccountLevelConning: the zone's value over the level's par (time 0), none below NoXpConningValue", () => {
  inBuild("11265652", () => {
    // Level 1 in a Difficulty 22+ zone: 1.5 ("faster"); at Difficulty 1 it is the par.
    near(xpConningRate(playerWith(1), 22), 1.5);
    near(xpConningRate(playerWith(1), 1), 1);
    // Level 100's par is its value at Difficulty 16 (AccountLevelConningColor YellowMedian 94 there).
    near(xpConningRate(playerWith(100), 16), 1);
    near(xpConningRate(playerWith(100), 36), 0.50976 / 0.339815);
    // Level 100 at Difficulty 3: 0.135926 / 0.339815 = 0.4, still earned; at Difficulty 1 it is 0.35, under 0.39: none.
    near(xpConningRate(playerWith(100), 3), 0.135926 / 0.339815);
    assert.equal(xpConningRate(playerWith(100), 1), 0);
    assert.equal(xpConningRate(playerWith(310), 1), 0);
    // No difficulty (no mission found for the session): full XP.
    assert.equal(xpConningRate(playerWith(310), undefined), 1);
  });
  inBuild("11039906", () => near(xpConningRate(playerWith(1), 22), 1.5));
});

test("1.7.2's ConningTables: skill points earned against the zone's par skill points (ConningSPBuckets YellowMedian)", () => {
  inBuild("3700114", () => {
    // A new account in Theater_Start_Zone1 (Difficulty 1): 1.1.
    near(xpConningRate(skillPoints(0), 1), 1.1);
    // Its tile turns grey ("No Commander XP will be earned") from 37 skill points; so does the rate.
    assert.equal(xpConningRate(skillPoints(37), 1), 0);
    // Theater_Normal_Zone1 (Difficulty 12): 100 skill points earn 0.7 of it, 193 none.
    near(xpConningRate(skillPoints(100), 12), 0.7);
    assert.equal(xpConningRate(skillPoints(193), 12), 0);
    // Skill points spent on owned nodes count as earned: T1_Main_0011CCD10 cost 1.
    near(xpConningRate(skillPoints(99, ["t1_main_0011ccd10"]), 12), xpConningRate(skillPoints(100), 12));
  });
});

test("builds whose conning data wasn't read earn full XP", () => {
  for (const build of ["3532353", "3724489", "4072250", "10800459"]) {
    inBuild(build, () => assert.equal(xpConningRate(playerWith(310), 1), 1, build));
  }
});
