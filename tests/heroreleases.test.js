import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { pool } from "../src/cardpacks/pools.js";
import { eventStoreOffers } from "../src/store/eventstore.js";

// 4.0's and 4.1's data has heroes Epic hadn't finished (a "PH" tile for a portrait) and the Quad Launcher with the Guided Missile's icon.
const raven = "Hero:hid_commando_myth02_sr_t01";
const archaeoloJess = "Hero:hid_outlander_zoneharvest_blockbuster_sr_t01";
const cloakedStar = "Hero:hid_ninja_myth02_sr_t01";
const eightBitDemo = "Hero:hid_constructor_016_m_v1_blockbuster_sr_t01";
const quadLauncher = "Schematic:sid_explosive_launcher_military_sr_ore_t01";
const later = [archaeoloJess, cloakedStar, eightBitDemo];
const now = new Date("2026-12-30T12:00:00.000Z");
const heroesOn = { 4039451: [], 4053532: [], 4072250: [archaeoloJess], 4117433: [archaeoloJess, cloakedStar], 4132537: later, 4166199: later };

test("Blockbuster's Event Store sells each hero from the build it came with, and the Quad Launcher in 4.2's Weekly Store", () => {
  for (const [build, heroes] of Object.entries(heroesOn)) inBuild(build, () => {
    const store = eventStoreOffers(now);
    const events = store.STWSpecialEventStoreFront.map(({ templateId }) => templateId);
    assert.ok(events.includes(raven), build);
    assert.deepEqual(later.filter((id) => events.includes(id)), heroes, build);
    assert.ok(!events.some((id) => /military/.test(id)), `${build}: no Military weapon is an event item`);
    if (Number(build) < 4072250) assert.ok(!store.STWRotationalEventStorefront.some(({ templateId }) => templateId === quadLauncher), build);
    if (build === "4072250") assert.equal(store.STWRotationalEventStorefront[0].templateId, quadLauncher);
  });
});

test("llamas give those heroes from the same builds", () => {
  for (const [build, heroes] of Object.entries(heroesOn)) inBuild(build, () => {
    assert.deepEqual(later.filter((id) => pool("hero", null, "sr").includes(id)), heroes, build);
    if (heroes.length) return;
    for (let roll = 0; roll < 500; roll++) {
      for (const { templateId } of rollContents("CardPack:cardpack_event_2018_blockbuster")) assert.ok(!later.includes(templateId), `${build} ${templateId}`);
    }
  });
});
