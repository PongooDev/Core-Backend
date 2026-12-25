import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { galactusSkyStates, marvelLandmarkStates, starkBeaconStates, starkHangarStates, starkWhiteboardStates, turboStates } from "../src/events/nexuswar.js";

// Fortnite 14.30's map (CL-14456520, 13 October 2020): the Boost Pad, the whiteboards and the hangar's first stage are gone from it.
const v1430 = "14456520";
const season14 = (dated = {}) => ({ mode: "auto", seasonStarts: { 14: "2020-08-27" }, datedFlags: sanitizeDatedFlags(dated) });
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const names = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType).sort();
const days = ["2020-09-28T12:00:00Z", "2020-10-14T12:00:00Z", "2026-12-25T12:00:00Z"].map((iso) => new Date(iso));

test("14.30's Marvel landmarks hold on every day and in every events mode", () => {
  for (const config of [season14(), season14({ marvelLandmarks1400: { mode: "off" } }), { ...season14(), mode: "off" }, null]) {
    for (const day of days) withConfig(config, () => assert.deepEqual(names(marvelLandmarkStates(day, v1430)), ["LS_POST"], day.toISOString()));
  }
});

test("14.30 is sent none of the events its map no longer asks for", () => withConfig(season14(), () => {
  for (const day of days) {
    for (const states of [turboStates, starkWhiteboardStates, starkHangarStates, starkBeaconStates]) assert.deepEqual(names(states(day, v1430)), [], states.name);
  }
}));

test("14.30's Galactus grows in the sky from 13 October to the event, then stays at his largest", () => {
  const on = (iso, config = season14(), build = v1430) => withConfig(config, () => names(galactusSkyStates(new Date(iso), build)));
  assert.deepEqual(on("2020-10-12T12:00:00Z"), []);
  assert.deepEqual(on("2020-10-14T12:00:00Z"), ["SPJ02"]);
  assert.deepEqual(on("2020-12-01T21:30:00Z"), ["SPJ03"]);
  assert.deepEqual(on("2020-10-14T12:00:00Z", season14({ galactusSky1430: { mode: "off" } })), []);
  assert.deepEqual(on("2020-10-14T12:00:00Z", season14(), "14354056"), ["SPJ01"]);
});
