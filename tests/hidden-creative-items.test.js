import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { configureHiddenCreativeItems, creativeInventoryTables, hiddenCreativeOptions } from "../src/events/creativeinventory.js";
import { lootHotfixSection } from "../src/events/contentupdates.js";
import { athenaCreativeInventory } from "../src/gamedata/athena.js";
import { dataBuilds } from "../src/gamedata/read.js";
import { clientToken, get, post, send, startBackend } from "./helpers.js";

// Core-Backend #610: Creative's hidden and unlisted items (events/creativeinventory.js), off by default.
const nameOf = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName;
const on = (check) => {
  configureHiddenCreativeItems(true);
  try {
    check();
  } finally {
    configureHiddenCreativeItems(false);
  }
};

test("every build with its own Creative inventory gets that table with the hidden rows on and the unlisted items added", () => on(() => {
  const added = {};
  for (const build of dataBuilds) {
    const shipped = inBuild(build, athenaCreativeInventory)?.rows;
    const [update] = creativeInventoryTables(build);
    assert.equal(Boolean(update), Boolean(shipped), build);
    if (!shipped) continue;
    const rows = new Map(update.rows.map(({ Name, ...row }) => [Name, row]));
    const shown = new Set(Object.values(shipped).filter(({ bIncluded }) => bIncluded).map(nameOf));
    assert.equal(rows.size, update.rows.length, `${build}: row names once`);
    for (const [name, row] of Object.entries(shipped)) {
      // The Llama-tron has two rows from 15.50 on, one of them shown.
      if (nameOf(row) !== "None") assert.deepEqual(rows.get(name), { ...row, bIncluded: row.bIncluded || !shown.has(nameOf(row)) }, `${build} ${name}`);
      else if (build !== "10082788") assert.deepEqual(rows.get(name), row, `${build} ${name}`);
    }
    const names = update.rows.map(nameOf).filter((name) => name !== "None").map((name) => name.toLowerCase());
    const listed = Object.values(shipped).map(nameOf).filter((name) => name !== "None").length;
    if (new Set(Object.values(shipped).map((row) => nameOf(row).toLowerCase())).size > listed) assert.equal(new Set(names).size, names.length, build);
    added[build] = update.rows.length - Object.keys(shipped).length;
    // The config merge would cut a value with one of its own characters: the line is written.
    assert.match(lootHotfixSection(new Date(), null, [update], [], build), /CreativeItemDefList[^;]*;TableUpdate;"/);
  }
  assert.deepEqual([added[10082788], added[13498980], added[13649278], added[14211474], added[15014719], added[15083856], added[15341163], added[15526472], added[15685441], added[15913292]], [0, 0, 53, 54, 56, 58, 54, 54, 54, 54]);
  for (const build of Object.keys(added)) assert.equal(added[build] > 0, Number(build) >= 13649278, `${build}: a creativeitems.json of its own`);
}));

test("an unlisted item goes last in its category, with its own type", () => on(() => {
  const [{ rows }] = creativeInventoryTables("15341163");
  const find = (name) => rows.find((row) => nameOf(row) === name);
  const nuke = find("CP_PlaysetGrenade_Instance_CP_Nuke_Build_1a");
  const pad = find("TID_Floor_Player_Jump_Pad_Athena");
  assert.deepEqual([nuke.Category, nuke.ItemPrimaryAssetId.PrimaryAssetType.Name, nuke.Count, nuke.bIncluded], ["ECreativeItemCategory::Prefabs", "Consumable", 1, true]);
  assert.deepEqual([pad.Category, pad.ItemPrimaryAssetId.PrimaryAssetType.Name, pad.Count], ["ECreativeItemCategory::Devices", "Trap", 5]);
  const shipped = Object.values(inBuild("15341163", athenaCreativeInventory).rows);
  assert.ok(shipped.filter(({ Category }) => Category === nuke.Category).every(({ SortPriority }) => SortPriority < nuke.SortPriority));
}));

test("a build whose own table isn't here gets none, and the setting lists are cleared where the build has them", () => {
  assert.deepEqual([creativeInventoryTables("15341163"), hiddenCreativeOptions("15341163")], [[], []]);
  on(() => {
    for (const build of ["14937640", "15526000", "9603448"]) assert.deepEqual(creativeInventoryTables(build), [], build);
    assert.deepEqual(hiddenCreativeOptions("4834550"), []);
    assert.deepEqual(hiddenCreativeOptions("5046157"), ["!DisabledMatchmakingKnobs=ClearArray"]);
    assert.deepEqual(hiddenCreativeOptions("9380822"), ["!DisabledMatchmakingKnobs=ClearArray", "!HiddenMatchmakingKnobs=ClearArray"]);
  });
});

test("the admin panel's switch changes the files a client gets", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const token = await clientToken(port);
    const file = async (name) => String((await send({ host: "127.0.0.1", port, method: "GET", path: `/fortnite/api/cloudstorage/system/${name}`,
      headers: { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-15.30-CL-15341163", Authorization: `bearer ${token}` } })).body);
    const state = async () => [/CreativeItemDefList[^;]*;TableUpdate;/.test(await file("DefaultGame.ini")), /^!HiddenMatchmakingKnobs=ClearArray\r$/m.test(await file("DefaultRuntimeOptions.ini"))];
    assert.equal((await get(port, "/admin/api/settings")).body.hiddenCreativeItems, false);
    assert.deepEqual(await state(), [false, false]);
    assert.equal((await post(port, "/admin/api/settings", undefined, { hiddenCreativeItems: true })).status, 200);
    assert.deepEqual(await state(), [true, true]);
  } finally {
    backend.close();
  }
});
