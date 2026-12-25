import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { galactusSkyStates, marvelLandmarkStates, starkBeaconStates, starkHangarStates, starkWhiteboardStates, turboStates } from "../src/events/nexuswar.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 14.20's map (CL-14354056, 23 September 2020): Stark's hangar builds the Battle Bus, and the Boost Pad takes Fancy View's plot for a while.
const v1420 = "14354056";
const v1410 = "14312695";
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

test("14.20's landmarks hold on every day and in every events mode", () => {
  for (const config of [season14(), season14({ marvelLandmarks1400: { mode: "off" } }), { ...season14(), mode: "off" }, null]) {
    for (const iso of ["2020-08-28T12:00:00Z", "2020-09-28T12:00:00Z", "2026-12-24T12:00:00Z"]) withConfig(config, () => {
      assert.deepEqual(names(marvelLandmarkStates(at(iso), v1420)), ["LS_POST"], iso);
    });
  }
});

test("either Fancy View or the Boost Pad has its place on 14.20, in every events mode", () => {
  const on = (iso, config = season14(), build = v1420) => withConfig(config, () => names(turboStates(at(iso), build)));
  assert.deepEqual(on("2020-09-24T12:00:00Z"), ["TE_NE"]);
  assert.deepEqual(on("2020-09-28T12:00:00Z"), ["TE01"]);
  assert.deepEqual(on("2020-10-20T12:00:00Z"), ["TE_NE"]);
  assert.deepEqual(on("2020-09-28T12:00:00Z", season14({ llamaRama2020: { mode: "off" } })), ["TE_NE"]);
  assert.deepEqual(on("2020-09-28T12:00:00Z", { ...season14(), mode: "off" }), ["TE_NE"]);
  assert.deepEqual(on("2020-09-28T12:00:00Z", season14(), v1410), [], "14.10's Fancy View needs no event");
  // Each part holds one of the two, and Fancy View's ends when the Boost Pad comes.
  const parts = withConfig(season14(), () => turboStates(at("2020-09-24T12:00:00Z"), v1420));
  assert.ok(parts.every(({ events }) => events.length === 1));
  assert.equal(parts[0].events[0].activeUntil, new Date(parts[1].validFrom).toISOString());
});

test("Stark's hangar builds the Battle Bus, then the improved one flies", () => {
  const on = (iso, config = season14(), build = v1420) => withConfig(config, () => names(starkHangarStates(at(iso), build)));
  assert.deepEqual(on("2020-09-22T12:00:00Z"), []);
  assert.deepEqual(on("2020-09-28T12:00:00Z"), ["HC_01", "SH01"]);
  assert.deepEqual(on("2020-10-20T12:00:00Z"), ["EventFlag.BusUpgrade1", "HC_02", "SH02"]);
  assert.deepEqual(on("2020-10-20T12:00:00Z", season14(), v1410), [], "14.10's hangar asks for no event");
  assert.deepEqual(on("2020-10-20T12:00:00Z", season14({ starkHangar1420: { mode: "off" } })), []);
});

test("14.20 keeps 14.10's whiteboards and Galactus, and has no beacons", () => withConfig(season14(), () => {
  assert.deepEqual(names(starkWhiteboardStates(at("2020-09-28T12:00:00Z"), v1420)), ["SL_01", "SL_02"]);
  assert.deepEqual(names(galactusSkyStates(at("2020-10-20T12:00:00Z"), v1420)), ["SPJ01"]);
  assert.deepEqual(names(starkBeaconStates(at("2020-09-09T12:00:00Z"), v1420)), []);
  for (const id of ["starkWhiteboards1410", "galactusSky1400", "starkHangar1420", "llamaRama2020"]) assert.equal(eventCard(id).ranges.at(-1)[1], 14354056, id);
}));

test("a 14.20 server's timeline has LS_POST and one of TE01 and TE_NE, and nothing that brings old places back", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Stark1420");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-14.20-CL-14354056", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    for (const { activeEvents } of timeline.body.channels["client-events"].states) {
      const types = activeEvents.map(({ eventType }) => eventType);
      assert.deepEqual(types.filter((name) => /^(LS\d|LS_\w+|RLS\d|HSS\d)$/.test(name)), ["LS_POST"]);
      assert.equal(types.filter((name) => name === "TE01" || name === "TE_NE").length, 1);
      // Frenzy Farm, The Orchard, Mowdown and Scenic Spot, whose places are gone, would get their names back.
      assert.ok(!types.includes("REMOVE_AFTER_SEASON"));
    }
  } finally {
    await backend.close();
  }
});
