import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { floodWaterStates, waterLevelNow } from "../src/events/floodwater.js";
import { nexusWarTeaserStates } from "../src/events/nexuswar.js";
import { giantWhirlpoolStates } from "../src/events/whirlpool.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 13.40's map (CL-14113327, 5 August 2020): the flood gone, Coral Castle up, the lead-up to Nexus War.
const v1340 = "14113327";
const v1330 = "13884634";
const at = (iso) => new Date(iso);
const season13 = (dated = {}) => ({ mode: "auto", seasonStarts: { 13: "2020-06-17" }, datedFlags: sanitizeDatedFlags(dated) });
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const names = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);

test("13.40's water is always at WL0, where Coral Castle stands, and has no Giant Whirlpool", () => {
  const days = ["2020-06-17T12:00:00Z", "2020-07-12T12:00:00Z", "2020-08-20T12:00:00Z", "2026-12-23T12:00:00Z"];
  const configs = [season13(), season13({ floodWater1300: { mode: "off" }, giantWhirlpool1300: { mode: "off" } }), { ...season13(), mode: "off" }, null];
  for (const config of configs) for (const iso of days) {
    withConfig(config, () => {
      assert.deepEqual(names(floodWaterStates(at(iso), v1340)), ["WL0"], iso);
      assert.equal(floodWaterStates(at(iso), v1340).length, 1, "no other level follows");
      assert.equal(waterLevelNow(at(iso), v1340), 0);
      assert.deepEqual(giantWhirlpoolStates(at(iso), v1340), []);
    });
  }
  withConfig({ ...season13(), mode: "custom", customFlags: ["WL3"] }, () =>
    assert.deepEqual(floodWaterStates(at("2020-08-20T12:00:00Z"), v1340), [], "the admin's own level"));
  withConfig(season13(), () => assert.equal(waterLevelNow(at("2020-07-12T12:00:00Z"), v1330), 5, "13.30 keeps Epic's days"));
});

test("13.40's lead-up to Nexus War: the rift from 22 August, the Bifrost's marks from 26 August, to the season's end", () => {
  const on = (iso, config = season13(), build = v1340) => withConfig(config, () => names(nexusWarTeaserStates(at(iso), build)));
  assert.deepEqual(on("2020-08-20T12:00:00Z"), []);
  assert.deepEqual(on("2020-08-23T12:00:00Z"), ["TR1"]);
  assert.deepEqual(on("2020-08-26T12:00:00Z"), ["TR1", "SM1"]);
  assert.deepEqual(on("2020-08-26T12:00:00Z", season13(), v1330), [], "13.30's map has neither");
  assert.deepEqual(on("2020-08-26T12:00:00Z", season13({ nexusWarTeasers1340: { mode: "off" } })), []);
  const card = eventCard("nexusWarTeasers1340");
  assert.deepEqual([card.ranges, card.key, card.flags], [[[14113327, 14113327]], "rift", ["TR1", "SM1"]]);
});

test("a 13.40 server's timeline has WL0 on from the start, with the events untouched", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Coral1340");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-13.40-CL-14113327", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    const states = timeline.body.channels["client-events"].states;
    for (const { activeEvents, state } of states) {
      assert.deepEqual(activeEvents.map(({ eventType }) => eventType).filter((name) => /^(WL\d|WHPL1)$/.test(name)), ["WL0"]);
      assert.ok(state.activeEventFlags.includes("WL0"));
    }
  } finally {
    backend.close();
  }
});
