import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { floodWaterStates } from "../src/events/floodwater.js";
import { galactusSkyStates, marvelLandmarkStates, starkBeaconStates, starkWhiteboardStates } from "../src/events/nexuswar.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 14.10's map (CL-14312695, 10 September 2020): the Marvel landmarks always stand, and Stark Industries is where Frenzy Farm was.
const v1410 = "14312695";
const v1400 = "14211474";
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

test("14.10's landmarks and drained places hold on every day and in every events mode", () => {
  for (const config of [season14(), season14({ marvelLandmarks1400: { mode: "off" } }), { ...season14(), mode: "off" }, null]) {
    for (const iso of ["2020-08-28T12:00:00Z", "2020-09-11T12:00:00Z", "2020-11-20T12:00:00Z", "2026-12-24T12:00:00Z"]) withConfig(config, () => {
      assert.deepEqual(names(marvelLandmarkStates(at(iso), v1410)), ["LS_POST"], iso);
      assert.deepEqual(names(floodWaterStates(at(iso), v1410)), ["WL0"], iso);
    });
  }
  assert.ok(!withConfig(season14(), () => names(marvelLandmarkStates(at("2020-10-20T12:00:00Z"), v1400))).includes("LS_POST"), "14.00's come by their days");
});

test("14.10's whiteboards go up in Stark's workshop, the Battle Bus's later, and stay", () => {
  const on = (iso, config = season14(), build = v1410) => withConfig(config, () => names(starkWhiteboardStates(at(iso), build)));
  assert.deepEqual(on("2020-09-09T12:00:00Z"), []);
  assert.deepEqual(on("2020-09-12T12:00:00Z"), ["SL_01"]);
  assert.deepEqual(on("2020-09-25T12:00:00Z"), ["SL_01", "SL_02"]);
  assert.deepEqual(on("2020-11-20T12:00:00Z"), ["SL_01", "SL_02"]);
  assert.deepEqual(on("2020-11-20T12:00:00Z", season14(), v1400), [], "14.00 has no Stark Industries");
  assert.deepEqual(on("2020-11-20T12:00:00Z", season14({ starkWhiteboards1410: { mode: "off" } })), []);
  assert.deepEqual(on("2020-11-20T12:00:00Z", { ...season14(), mode: "off" }), []);
  const card = eventCard("starkWhiteboards1410");
  assert.deepEqual([card.ranges, card.key, card.flags], [[[14312695, 14354056]], "first", ["SL_01", "SL_02"]]);
});

test("14.10 has 14.00's Galactus in the sky and not its beacons", () => withConfig(season14(), () => {
  assert.deepEqual(names(galactusSkyStates(at("2020-10-20T12:00:00Z"), v1410)), ["SPJ01"]);
  assert.deepEqual(names(starkBeaconStates(at("2020-09-09T12:00:00Z"), v1410)), []);
}));

test("14.10's landmarks get their names, by the build's own keys", () => {
  const section = textHotfixSection(v1410);
  for (const [native, text] of [["<Tantor>", "Trask Transport Truck"], ["<Dilbort>", "Ant Manor"], ["<Onyx>", "Panther's Prowl"], ["<Huey>", "The Collection"]]) {
    assert.ok(section.includes(`NativeString="${native}",LocalizedStrings=(("ar","${text}")`), text);
  }
});

test("a 14.10 server's timeline has LS_POST and WL0, and nothing that brings old places back", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Stark1410");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-14.10-CL-14312695", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    for (const { activeEvents } of timeline.body.channels["client-events"].states) {
      const types = activeEvents.map(({ eventType }) => eventType);
      assert.deepEqual(types.filter((name) => /^(WL\d|LS\d|LS_\w+|RLS\d|HSS\d)$/.test(name)).sort(), ["LS_POST", "WL0"]);
      // Frenzy Farm, The Orchard, Mowdown and Scenic Spot, whose places are gone, would get their names back.
      assert.ok(!types.includes("REMOVE_AFTER_SEASON"));
    }
  } finally {
    await backend.close();
  }
});
