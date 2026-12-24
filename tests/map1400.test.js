import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { floodWaterStates } from "../src/events/floodwater.js";
import { galactusSkyStates, marvelLandmarkStates, nexusWarTeaserStates, starkBeaconStates } from "../src/events/nexuswar.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 14.00's map (CL-14211474, 27 August 2020): the drained island, and the Marvel landmarks that came one by one.
const v1400 = "14211474";
const v1340 = "14113327";
const at = (iso) => new Date(iso);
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

test("14.00's water is always at WL0, which its Big Rig, Crashed Cargo and a hatch ask for", () => {
  for (const config of [season14(), { ...season14(), mode: "off" }, null]) for (const iso of ["2020-08-27T12:00:00Z", "2020-10-12T12:00:00Z", "2026-12-24T12:00:00Z"]) {
    withConfig(config, () => assert.deepEqual(names(floodWaterStates(at(iso), v1400)), ["WL0"], iso));
  }
});

test("14.00's Marvel landmarks come one by one on Epic's days, each with its rifts, and stay", () => {
  const on = (iso, config = season14(), build = v1400) => withConfig(config, () => names(marvelLandmarkStates(at(iso), build)));
  assert.deepEqual(on("2020-08-28T12:00:00Z"), ["LS_PRE"], "the map before the first landmark");
  assert.deepEqual(on("2020-08-30T12:00:00Z"), ["LS0", "RLS0"]);
  assert.deepEqual(on("2020-08-31T18:00:00Z"), ["LS0", "LS1", "RLS0", "RLS1"]);
  assert.deepEqual(on("2020-09-02T12:00:00Z"), ["LS0", "LS1", "LS2", "RLS0", "RLS1", "RLS2"]);
  assert.deepEqual(on("2020-10-20T12:00:00Z"), ["LS0", "LS1", "LS2", "LS3", "RLS0", "RLS1", "RLS2", "RLS3"]);
  assert.deepEqual(on("2020-10-20T12:00:00Z", season14(), v1340), [], "13.40's map has none");
  assert.deepEqual(on("2020-10-20T12:00:00Z", season14({ marvelLandmarks1400: { mode: "off" } })), ["LS_PRE"]);
  assert.deepEqual(on("2020-10-20T12:00:00Z", { ...season14(), mode: "off" }), ["LS_PRE"]);
  withConfig(season14(), () => assert.deepEqual(nexusWarTeaserStates(at("2020-08-28T12:00:00Z"), v1400), [], "13.40's lead-up is over"));
  const card = eventCard("marvelLandmarks1400");
  assert.deepEqual([card.ranges, card.key], [[[14211474, 14211474]], "truck"]);
  for (const flag of on("2020-10-20T12:00:00Z")) assert.ok(card.flags.includes(flag), flag);
});

test("14.00's Stark rift beacons go through their stages, one at a time, and the bubble stays", () => {
  const states = (iso, config = season14(), build = v1400) => withConfig(config, () => starkBeaconStates(at(iso), build));
  const on = (...args) => names(states(...args));
  for (const [iso, stage] of [["2020-08-30T12:00:00Z", []], ["2020-09-01T12:00:00Z", ["HSS0"]], ["2020-09-04T12:00:00Z", ["HSS1"]], ["2020-09-07T12:00:00Z", ["HSS2"]],
    ["2020-09-08T18:00:00Z", ["HSS3"]], ["2020-11-20T12:00:00Z", ["HSS3"]]]) assert.deepEqual(on(iso), stage, iso);
  // The bubble grows over the stage's own time.
  const [growing] = states("2020-09-04T12:00:00Z")[0].events;
  assert.deepEqual([growing.activeSince, growing.activeUntil], ["2020-09-03T14:00:00.000Z", "2020-09-06T14:00:00.000Z"]);
  assert.deepEqual(on("2020-09-04T12:00:00Z", season14(), v1340), []);
  assert.deepEqual(on("2020-09-04T12:00:00Z", season14({ starkBeacons1400: { mode: "off" } })), []);
  // A host turns one stage on.
  const own = { mode: "custom", schedule: [{ step: "full", startAt: "2020-08-28T00:00:00.000Z", endAt: null }] };
  assert.deepEqual(on("2020-08-28T12:00:00Z", season14({ starkBeacons1400: own })), ["HSS3"]);
  const card = eventCard("starkBeacons1400");
  assert.deepEqual([card.key, card.flags], ["lit", ["HSS0", "HSS1", "HSS2", "HSS3"]]);
  assert.match(card.about, /next match/);
});

test("Galactus' light is in 14.00's and 14.10's sky from 13 October to the season's end", () => {
  const on = (iso, config = season14(), build = v1400) => withConfig(config, () => names(galactusSkyStates(at(iso), build)));
  assert.deepEqual(on("2020-10-12T12:00:00Z"), []);
  assert.deepEqual(on("2020-10-14T12:00:00Z"), ["SPJ01"]);
  assert.deepEqual(on("2020-12-01T22:00:00Z"), ["SPJ02"]);
  assert.deepEqual(on("2020-10-14T12:00:00Z", season14(), "14312695"), ["SPJ01"]);
  assert.deepEqual(on("2020-10-14T12:00:00Z", season14(), v1340), []);
  assert.deepEqual(on("2020-10-14T12:00:00Z", season14({ galactusSky1400: { mode: "off" } })), []);
});

test("14.00's landmarks get their names, by the build's own keys", () => {
  const section = textHotfixSection(v1400);
  for (const [native, text] of [["<Tantor>", "Trask Transport Truck"], ["<Dilbort>", "Ant Manor"], ["<Onyx>", "Panther's Prowl"], ["<Huey>", "The Collection"]]) {
    assert.ok(section.includes(`NativeString="${native}",LocalizedStrings=(("ar","${text}")`), text);
  }
  assert.ok(!section.includes("CARL"), "Coral Castle has its name in 14.00's paks");
});

test("a 14.00 server's timeline has WL0 on and no other water level", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Doom1400");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-14.00-CL-14211474", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    for (const { activeEvents } of timeline.body.channels["client-events"].states) {
      assert.deepEqual(activeEvents.map(({ eventType }) => eventType).filter((name) => /^(WL\d|WHPL1|TR1|SM1)$/.test(name)), ["WL0"]);
    }
  } finally {
    backend.close();
  }
});
