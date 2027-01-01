import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { cramSession2020Quests } from "../src/events/cramsession2018.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { getQuest } from "../src/gamedata/quests.js";
import { trackChanges } from "../src/profiles/changes.js";
import { canHaveDaily } from "../src/profiles/dailies.js";
import { defaultStats } from "../src/profiles/defaults.js";
import { season14EventItems } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { generatorMissionTags } from "../src/world/quests.js";
import { worldInfo } from "../src/world/theaters.js";
import { venturesId } from "../src/world/ventures.js";

// Save the World on 14.40 (CL-14550713): 14.30's whole, with "All Together Now" as a daily of its own again and Raven and
// Bloodfinder A.C. back in the Event Store (Epic's v14.40 post).
const v1440 = "14550713";
const v1430 = "14456520";
const venturesFlag = "EventFlag.Phoenix.Fortnitemares";
const eventFlags = [venturesFlag, "EventFlag.Phoenix.Fortnitemares.Clip"];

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

test("14.40 serves every Save the World flag 14.30 does", () => {
  const on = activeEventFlags(v1440);
  for (const flag of eventFlags) assert.ok(on.includes(flag), flag);
  for (const id of ["venturesHexsylvania", "fortnitemares2020", "doorToDarkness2020", "clipsNightmare", "yarrrsReturn", "dungeonsAutumn2020", "cramSessionAutumn2020"]) {
    // Fortnitemares and its theater end with 14.50.
    const fall = ["venturesHexsylvania", "fortnitemares2020", "doorToDarkness2020", "clipsNightmare"].includes(id);
    // Spring 2021's Cram Session takes over from 15.50 on.
    assert.equal(eventCard(id).ranges.at(-1)[1], fall ? 14643651 : id === "cramSessionAutumn2020" ? 15526472 : id === "dungeonsAutumn2020" ? 15685441 : 15913292, id);
  }
});

test("the Hexsylvania Venture's missions are 14.30's, each with its mission's tags", () => {
  const missionsOf = (build) => inBuild(build, () => {
    const info = worldInfo(new Date("2026-12-24T12:00:00Z"));
    const index = info.theaters.findIndex(({ uniqueId }) => uniqueId === venturesId);
    assert.notEqual(index, -1, build);
    return info.missions[index].availableMissions.map(({ missionGenerator, missionDifficultyInfo }) => ({ missionGenerator, row: missionDifficultyInfo.rowName, tags: generatorMissionTags(missionGenerator) }));
  });
  const missions = missionsOf(v1440);
  assert.ok(missions.length > 0);
  for (const { missionGenerator, tags } of missions) assert.ok(tags.length > 0, missionGenerator);
  assert.deepEqual(missions, missionsOf(v1430));
});

test("Cram Session runs from 31 October to 20 November on 14.40's replay too", () => {
  const given = (day) => onSeason14(day, () => inBuild(v1440, () => eventQuests().filter((id) => id.startsWith("autumnquest_")).sort()));
  assert.deepEqual(given("2020-10-31"), [...cramSession2020Quests].sort());
  assert.deepEqual(given("2020-10-29"), []);
  assert.deepEqual(given("2020-11-22"), []);
});

test("Raven and Bloodfinder A.C. are for 14.30 and later, at once on 14.40", () => {
  const back = season14EventItems.filter(({ withBuild }) => withBuild === Number(v1440));
  assert.deepEqual(back.map(({ templateId, from, fromBuild }) => [templateId, from.slice(0, 10), fromBuild]),
    [["Hero:hid_commando_myth02_sr_t01", "2020-10-24", Number(v1430)], ["Hero:hid_outlander_zoneharvesthw_sr_t01", "2020-10-24", Number(v1430)]]);
});

test("All Together Now is a daily on 14.40: 50 survivors for Gold and 100 X-Ray Tickets", () => inBuild(v1440, () => {
  const quest = getQuest("daily_high_priority");
  assert.equal(quest.type, "DailyQuest");
  assert.deepEqual(quest.objectives.map(({ name, count }) => [name, count]), [["questcollect_survivoritemdata", 50]]);
  assert.deepEqual(quest.rewards.map(({ templateId, quantity }) => [templateId, quantity]), [["AccountResource:eventcurrency_scaling", 240], ["AccountResource:currency_mtxswap", 100]]);
  const { profile } = trackChanges({ profileId: "profile0", stats: { attributes: defaultStats("profile0") }, items: {} });
  assert.ok(canHaveDaily(profile, "daily_high_priority"));
}));
