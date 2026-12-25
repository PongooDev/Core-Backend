import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { grantQuest, questIdOf } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { refreshWeeklyQuest, weeklyAlertQuest } from "../src/profiles/weeklies.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { getDifficulty } from "../src/gamedata/world.js";
import { getQuest } from "../src/gamedata/quests.js";
import { mainZones, worldInfo } from "../src/world/theaters.js";

// Save the World's weekly quest, "(Weekly) Complete Mission Alerts" (9.00): ten alerts in the hardest zone the player opened.
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-weeklies-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "weekly")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const weekly = (session) => Object.values(session.profile("profile0").profile.items).filter((item) => questIdOf(item)?.startsWith("weeklyquest_"));
const ids = (session) => weekly(session).map(questIdOf);
const tier = (n) => `weeklyquest_tiered_completemissionalerts_t${String(n).padStart(2, "0")}`;
function claim(session, questId) {
  const tracker = session.profile("profile0");
  tracker.profile.items[grantQuest(tracker, questId)].attributes.quest_state = "Claimed";
}

test("the twenty zones of the main theaters are the first twenty tiers", () => {
  for (const build of ["6337466", "13498980", "13777676"]) {
    withSession(build, (session) => {
      assert.equal(mainZones().length, 20, build);
      let expected = 0;
      for (let theater = 1; theater <= 4; theater += 1) {
        for (let defense = 1; defense <= 5; defense += 1) {
          claim(session, `outpostquest_t${theater}_l${defense}`);
          assert.equal(weeklyAlertQuest(session.profile("profile0").profile), tier(expected += 1), `${build} T${theater} L${defense}`);
        }
      }
    });
  }
});

test("one a week from the first storm shield defense, replaced on Thursday, a finished one kept until it is claimed", () => {
  withSession("13777676", (session) => {
    refreshWeeklyQuest(session, new Date("2026-12-16T10:00:00Z"));
    assert.deepEqual(ids(session), [], "no zone open yet");
    claim(session, "outpostquest_t1_l1");
    refreshWeeklyQuest(session, new Date("2026-12-16T10:00:00Z"));
    assert.deepEqual(ids(session), [tier(1)]);
    claim(session, "outpostquest_t1_l2");
    refreshWeeklyQuest(session, new Date("2026-12-16T23:00:00Z"));
    assert.deepEqual(ids(session), [tier(1)], "the week's stays");
    refreshWeeklyQuest(session, new Date("2026-12-17T00:00:00Z"));
    assert.deepEqual(ids(session), [tier(2)], "Thursday's");
    weekly(session)[0].attributes.quest_state = "Completed";
    refreshWeeklyQuest(session, new Date("2026-12-24T00:00:00Z"));
    assert.equal(weekly(session)[0].attributes.quest_state, "Completed", "its reward isn't lost");
    weekly(session)[0].attributes.quest_state = "Claimed";
    refreshWeeklyQuest(session, new Date("2026-12-24T01:00:00Z"));
    assert.deepEqual(weekly(session).map((item) => item.attributes.quest_state), ["Active"]);
  });
});

test("the quest login gives it from 9.00; 8.51 has none", () => {
  for (const [build, count] of [["6165369", 0], ["6337466", 1], ["13498980", 1]]) {
    withSession(build, (session) => {
      claim(session, "outpostquest_t1_l1");
      clientQuestLogin({ session, notifications: [], profileId: "profile0" });
      assert.equal(weekly(session).length, count, build);
    });
  }
});

test("14.20: ten Mission Alerts in the 160 power zone a week, for a Supercharger or Core RE-PERK!, from the tenth defense", () => {
  const elder = (session) => Object.values(session.profile("profile0").profile.items).filter((item) => questIdOf(item)?.startsWith("weekly_elder_"));
  const thursday = (week) => new Date(Date.UTC(2026, 11, 3 + 7 * week, 1));
  withSession("14354056", (session) => {
    for (let theater = 1; theater <= 4; theater += 1) claim(session, `outpostquest_t${theater}_l5`);
    refreshWeeklyQuest(session, thursday(0));
    assert.deepEqual([ids(session), elder(session).length], [[tier(20)], 0], "not before the tenth defense");
    claim(session, "outpostquest_t4_l10");
    const given = [0, 1, 2, 3, 4].map((week) => {
      refreshWeeklyQuest(session, thursday(week));
      assert.equal(elder(session).length, 1);
      return getQuest(questIdOf(elder(session)[0])).rewards[0].templateId.split("reagent_")[1];
    });
    assert.deepEqual([...given].sort(), ["alteration_gameplay_generic", "promotion_heroes", "promotion_survivors", "promotion_traps", "promotion_weapons"]);
    assert.deepEqual(ids(session), [tier(20)], "the other weekly quest is unchanged");
    const [quest] = elder(session);
    quest.attributes.quest_state = "Completed";
    refreshWeeklyQuest(session, thursday(5));
    assert.equal(elder(session)[0], quest, "a reward not yet claimed isn't lost");
  });
  withSession("14312695", (session) => {
    claim(session, "outpostquest_t4_l10");
    refreshWeeklyQuest(session, thursday(0));
    assert.equal(elder(session).length, 0, "14.10 has the quests, but no 160 power zone yet");
  });
});

test("14.20: Twine Peaks' 160 power zone has missions, a group mission and enough Mission Alerts for the week's quest", () => {
  const twinePeaks = (build, day) => inBuild(build, () => {
    const info = worldInfo(new Date(Date.UTC(2026, 11, day, 12)));
    const index = info.theaters.findIndex(({ runtimeInfo }) => runtimeInfo.theaterTags?.gameplayTags?.some(({ tagName }) => tagName === "Stat.Theater.PvE04"));
    const missions = info.missions[index].availableMissions.filter(({ missionDifficultyInfo }) => getDifficulty(missionDifficultyInfo.rowName)?.difficulty === 52);
    const alerts = info.missionAlerts[index].availableMissionAlerts.filter(({ tileIndex }) => missions.some((mission) => mission.tileIndex === tileIndex));
    return { theater: info.theaters[index], missions, alerts };
  });
  assert.equal(twinePeaks("14312695", 1).missions.length, 0);
  let alerts = 0;
  for (let day = 3; day < 10; day += 1) {
    const zone = twinePeaks("14354056", day);
    assert.equal(zone.missions.length, 9);
    assert.equal(zone.missions.filter(({ missionDifficultyInfo }) => missionDifficultyInfo.rowName === "Theater_Endgame_Group_Zone6").length, 1);
    assert.ok(zone.missions.every(({ missionRewards }) => missionRewards.items.length > 1));
    const region = zone.theater.regions.find(({ tileIndices }) => tileIndices.includes(zone.missions[0].tileIndex));
    assert.match(region.requirements.questDefinition, /OutpostQuest_T4_L10$/i);
    alerts += zone.alerts.length;
  }
  assert.ok(alerts >= 10, `${alerts} alerts in a week`);
});
