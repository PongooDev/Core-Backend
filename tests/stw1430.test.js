import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { cramSession2020Quests } from "../src/events/cramsession2018.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { getQuest } from "../src/gamedata/quests.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { worldInfo } from "../src/world/theaters.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";

// Save the World on 14.30 (CL-14456520): Clip's Nightmare on the quest map's page (Phoenix_Fall_QuestMap), Dire's team perk
// and the autumn's Cram Session (Epic's Homebase Status Report of 13 October 2020).
const v1430 = "14456520";
const v1420 = "14354056";
const flag = "EventFlag.Phoenix.Fortnitemares.Clip";
const clip = "hero:hid_outlander_038_clip_sr_t01";
const line = ["phoenix_fetch_quest_b1", "phoenix_killcollect_quest_b2", "phoenix_gathercollect_quest_b3", "phoenix_fetch_quest_b4", "phoenix_fetch_quest_b5",
  "phoenix_destroy_quest_b6", "phoenix_fetch_quest_b7", "phoenix_reactivekill_quest_b8", "phoenix_fetch_quest_b9"];

const withSession = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-clip1430-"));
  try {
    return run(openSession(createProfileStore(dir), "guest"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const profileOf = (session) => session.profile("profile0").profile;
const amountOf = (session, templateId) => Object.values(profileOf(session).items).filter((item) => item.templateId.toLowerCase() === templateId)
  .reduce((sum, { quantity }) => sum + quantity, 0);
const stateOf = (session, questId) => profileOf(session).items[findQuestItem(profileOf(session), questId)]?.attributes.quest_state;
const login = (session, build = v1430) => inBuild(build, () => clientQuestLogin({ session, notifications: [], profileId: "profile0" }));
const finish = (session, questId) => inBuild(v1430, () => {
  const itemId = findQuestItem(profileOf(session), questId);
  assert.ok(itemId, `${questId} is held`);
  if (stateOf(session, questId) === "Active") completeQuest(session, itemId);
  if (stateOf(session, questId) === "Completed") claimQuest(session, itemId);
});
const unlockVentures = (session) => {
  if (!stateOf(session, "outpostquest_t1_l3")) inBuild(v1430, () => grant(session, "Quest:outpostquest_t1_l3", 1));
  finish(session, "outpostquest_t1_l3");
};

test("the callout's flag comes with 14.30", () => {
  assert.ok(activeEventFlags(v1430).includes(flag));
  assert.ok(!activeEventFlags(v1420).includes(flag));
});

test("Clip's Nightmare comes with Ventures, one quest after the other, and pays Clip once", () => withSession((session) => {
  login(session);
  assert.equal(stateOf(session, line[0]), undefined);
  unlockVentures(session);
  login(session);
  assert.equal(stateOf(session, line[0]), "Active");
  line.forEach((questId, index) => {
    if (line[index + 1]) assert.equal(stateOf(session, line[index + 1]), undefined, `${line[index + 1]} waits for ${questId}`);
    assert.equal(amountOf(session, clip), 0);
    finish(session, questId);
  });
  assert.equal(amountOf(session, clip), 1);
  login(session);
  login(session);
  assert.equal(stateOf(session, line[0]), "Claimed", "the line doesn't start again");
  assert.equal(amountOf(session, clip), 1);
}));

test("Dire brings Hunter's Instinct", () => withSession((session) => {
  login(session);
  assert.equal(amountOf(session, "teamperk:tpid_huntersinstinct"), 0);
  inBuild(v1430, () => grant(session, "Hero:hid_ninja_019_sr_t01", 1));
  login(session);
  assert.equal(amountOf(session, "teamperk:tpid_huntersinstinct"), 1);
}));

const onSeason14 = (day, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.round((Date.parse(day) - Date.parse("2020-08-27")) / dayMs);
  configureItemShop({ mode: "fnbr", seasonStarts: { 14: new Date((Math.floor(Date.now() / dayMs) - days) * dayMs).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};

test("Cram Session comes back from 31 October to 20 November on 14.30's replay", () => {
  const lines = [...cramSession2020Quests].sort();
  const given = (build, day) => onSeason14(day, () => inBuild(build, () => eventQuests().filter((id) => id.startsWith("autumnquest_")).sort()));
  assert.equal(lines.length, 4);
  for (const day of ["2020-10-31", "2020-11-19"]) assert.deepEqual(given(v1430, day), lines, day);
  for (const [build, day] of [[v1430, "2020-10-29"], [v1430, "2020-11-22"], [v1420, "2020-11-05"]]) assert.deepEqual(given(build, day), [], `${build} ${day}`);
  const items = (day) => onSeason14(day, () => inBuild(v1430, () => worldInfo().missionAlerts.flatMap(({ availableMissionAlerts }) => availableMissionAlerts)
    .filter(({ categoryName }) => categoryName === "MiniBossCategory").flatMap(({ missionAlertRewards }) => missionAlertRewards.items.map(({ itemType }) => itemType))));
  assert.ok(!items("2020-11-05").some((id) => id.includes("zcp_mtx_")));
  assert.ok(items("2020-10-20").some((id) => id.includes("zcp_mtx_")));
});

for (const [version, build] of [["14.50", "14643651"], ["14.60", "14786821"]]) test(`${version} has Cram Session too: four lines of ten stages, each with its rewards`, () => {
  const given = (day) => onSeason14(day, () => inBuild(build, () => eventQuests().filter((id) => id.startsWith("autumnquest_")).sort()));
  for (const day of ["2020-11-05", "2020-11-19"]) assert.deepEqual(given(day), [...cramSession2020Quests].sort(), day);
  assert.deepEqual(given("2020-11-22"), []);
  inBuild(build, () => {
    for (const first of cramSession2020Quests) {
      const stages = [];
      for (let id = first; id; ) {
        const quest = getQuest(id);
        assert.ok(quest, id);
        stages.push(quest);
        id = (quest.hiddenRewards ?? []).find(({ templateId }) => /^Quest:/i.test(templateId))?.templateId.slice("Quest:".length);
      }
      assert.equal(stages.length, 10, first);
      assert.ok(stages.every(({ rewards }) => rewards.length > 0), first);
    }
  });
});
