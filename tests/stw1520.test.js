import { test } from "node:test";
import assert from "node:assert/strict";
import { season15EventItems } from "../src/store/eventstore.js";

// Fortnite 15.20 (CL-15070882, 13 January 2021), Save the World.
test("15.20 brings the Snowball Launcher back to the Event Store at once, no earlier build does", () => {
  const item = season15EventItems.find(({ templateId }) => templateId === "Schematic:sid_launcher_grenade_winter_sr_ore_t01");
  assert.deepEqual([item.price, item.limit, item.from, item.fromBuild, item.withBuild], [1680, 1, "2021-01-16T00:00:00.000Z", 15070882, 15070882]);
});
