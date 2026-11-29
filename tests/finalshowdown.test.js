import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { datedEvent, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { configureEvents, finalShowdownAfter, finalShowdownCountdown, finalShowdownEvent, finalShowdownLeadUp,
  finalShowdownLevel } from "../src/events/events.js";
import { finalShowdownFlagsNow, finalShowdownStates } from "../src/events/finalshowdown.js";

// The Final Showdown (20 July 2019, 18:00 UTC): 9.40's and 9.41's BP_CattusDoggus_Scripting, BP_Generic_TimerManager and
// BP_CatFoundationManager watch CDTime, CVD1, CVDL, CVD0 and PCVD (events/finalshowdown.js).
const v940 = "7315705";
const v941 = "7609292";
const v930 = "7095426";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const season9 = { mode: "auto", seasonStarts: { 9: "2019-05-09" } };
const typesOf = (states) => (states[0]?.events.map(({ eventType }) => eventType) ?? []).sort();

test("the Final Showdown on 9.40: the countdown from Update v9.40, the level, the 308 s fight at 18:00 UTC, the island after", () => {
  withConfig(season9, () => {
    const types = (iso, build = v940) => typesOf(inBuild(build, () => finalShowdownStates(at(iso))));
    assert.deepEqual(types("2019-07-16T12:00:00Z"), []);
    assert.deepEqual(types("2019-07-18T12:00:00Z"), [finalShowdownCountdown, finalShowdownLeadUp].sort());
    assert.deepEqual(types("2019-07-20T17:45:00Z"), [finalShowdownCountdown, finalShowdownLeadUp, finalShowdownLevel].sort());
    assert.deepEqual(types("2019-07-20T18:03:00Z"), [finalShowdownLevel, finalShowdownEvent].sort());
    assert.deepEqual(types("2019-07-20T18:06:00Z"), [finalShowdownAfter]);
    assert.deepEqual(types("2019-07-30T12:00:00Z"), [finalShowdownAfter]);
    assert.deepEqual(types("2019-07-18T12:00:00Z", v930), [], "9.30 has no Final Showdown");
    const countdown = inBuild(v940, () => finalShowdownStates(at("2019-07-18T12:00:00Z")))[0].events
      .find(({ eventType }) => eventType === finalShowdownLeadUp);
    assert.equal(countdown.activeUntil, "2019-07-20T18:00:00.000Z", "the lead-up counts to the fight");
    const fight = inBuild(v940, () => finalShowdownStates(at("2019-07-20T18:01:00Z")))[0].events
      .find(({ eventType }) => eventType === finalShowdownEvent);
    assert.deepEqual([fight.activeSince, fight.activeUntil], ["2019-07-20T18:00:00.000Z", "2019-07-20T18:05:08.000Z"]);
  });
  withConfig({ ...season9, datedFlags: { finalShowdown: { mode: "off" } } }, () => {
    assert.deepEqual(inBuild(v940, () => finalShowdownFlagsNow(at("2019-07-30T12:00:00Z"))), [], "off: the island as it was before");
  });
});

test("9.41 shipped after the fight: on Epic's dates it has the island after it, for good", () => {
  withConfig(season9, () => {
    for (const iso of ["2019-07-18T12:00:00Z", "2019-07-20T18:01:00Z", "2019-07-30T12:00:00Z"]) {
      assert.deepEqual(inBuild(v941, () => finalShowdownFlagsNow(at(iso))), [finalShowdownAfter], iso);
    }
  });
});

test("the Final Showdown on demand: a start time on the fight's step plays every step at Epic's spacing, on 9.40 and 9.41", () => {
  const event = datedEvent("finalShowdown");
  const startAt = "2026-11-29T23:00:00.000Z";
  const schedule = shiftedDatedSchedule(event, { startAt });
  assert.deepEqual(schedule.find(({ step }) => step === "event"), { step: "event", startAt, endAt: "2026-11-29T23:05:08.000Z" });
  assert.deepEqual(schedule.find(({ step }) => step === "level"), { step: "level", startAt: "2026-11-29T22:30:00.000Z", endAt: "2026-11-29T23:05:08.000Z" });
  assert.deepEqual(schedule.find(({ step }) => step === "after"), { step: "after", startAt: "2026-11-29T23:05:08.000Z", endAt: null });
  withConfig({ ...season9, datedFlags: { finalShowdown: { mode: "custom", schedule } } }, () => {
    for (const build of [v940, v941]) {
      const types = (iso) => typesOf(inBuild(build, () => finalShowdownStates(at(iso))));
      assert.deepEqual(types("2026-11-29T22:55:00Z"), [finalShowdownCountdown, finalShowdownLeadUp, finalShowdownLevel].sort(), build);
      assert.deepEqual(types("2026-11-29T23:01:00Z"), [finalShowdownLevel, finalShowdownEvent].sort(), build);
      assert.deepEqual(types("2026-12-01T00:00:00Z"), [finalShowdownAfter], `${build}: after it, for good`);
    }
  });
  const card = eventCard("finalShowdown");
  assert.deepEqual([card.ranges, card.key, card.flags], [[[7315705, 7609292]], "event", ["CDTime", "CVD1", "CVDL", "CVD0", "PCVD"]]);
});
