import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { configureCreativeWeapons, configureHiddenCreativeItems, creativeInventoryTables } from "../src/events/creativeinventory.js";
import { pluginItems } from "../src/events/creativeweapons.js";
import { lootHotfixSection } from "../src/events/contentupdates.js";
import { athenaCreativeInventory } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { dataBuilds } from "../src/gamedata/read.js";
import { clientToken, get, post, send, startBackend } from "./helpers.js";

// Core-Backend #612: Battle Royale's and Save the World's weapons in the Creative inventory (events/creativeweapons.js), off by default.
const nameOf = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName;
const typeOf = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetType.Name;
const on = (check, hidden = false) => {
  configureCreativeWeapons(true);
  configureHiddenCreativeItems(hidden);
  try {
    check();
  } finally {
    configureCreativeWeapons(false);
    configureHiddenCreativeItems(false);
  }
};
const shippedRows = (build) => inBuild(build, athenaCreativeInventory)?.rows;
const added = (build) => {
  const shipped = shippedRows(build);
  return creativeInventoryTables(build)[0].rows.filter(({ Name }) => !shipped[Name]);
};

test("every build with its own Creative inventory keeps its rows and gets weapons that exist in it, each once", () => on(() => {
  for (const build of dataBuilds) {
    const shipped = shippedRows(build);
    const [update] = creativeInventoryTables(build);
    assert.equal(Boolean(update), Boolean(shipped), build);
    if (!shipped) continue;
    assert.equal(new Set(update.rows.map(({ Name }) => Name)).size, update.rows.length, build);
    for (const { Name, ...row } of update.rows.filter((one) => shipped[one.Name])) {
      if (build === "10082788" && nameOf(shipped[Name]) === "None") continue;
      // WID_UncleBrolly has no item data: the game can't find it.
      const shown = nameOf(row) !== "None" && nameOf(row) !== "WID_UncleBrolly" && /Weapons|Consumables/.test(row.Category);
      assert.deepEqual(row, shown ? { ...shipped[Name], bIncluded: true } : shipped[Name], `${build} ${Name}`);
    }
    const rows = added(build);
    const listed = new Set(Object.values(shipped).map((row) => nameOf(row).toLowerCase()));
    const names = rows.map((row) => nameOf(row).toLowerCase());
    assert.equal(new Set(names).size, names.length, build);
    assert.ok(rows.length > 550 && rows.length < 900, `${build}: ${rows.length}`);
    inBuild(build, () => rows.forEach((row) => {
      const name = nameOf(row);
      assert.ok(!listed.has(name.toLowerCase()), `${build} ${name}`);
      assert.ok(!/test|debug|proto|harvest/i.test(name), `${build} ${name}`);
      // The context traps are creativeitems.json's; items.json has every Consumable as Weapon, and none of a plugin's.
      if (!/^TID_/.test(name) && !pluginItems().some((item) => item.name === name)) assert.ok(getItem(`${typeOf(row) === "Consumable" ? "Weapon" : typeOf(row)}:${name}`)?.name, `${build} ${name}`);
    }));
    assert.match(lootHotfixSection(new Date(), null, [update], [], build), /CreativeItemDefList[^;]*;TableUpdate;"/);
  }
}));

test("the weapons of a game feature plugin that Battle Royale players find are added, its modes' copies are not", () => on(() => {
  const of = (build, pattern) => added(build).filter((row) => pattern.test(nameOf(row))).map((row) => `${typeOf(row)}:${nameOf(row)}`);
  const powers = of("14550713", /HighTower|Stark/i);
  assert.equal(powers.length, 14);
  assert.ok(powers.includes("Consumable:WID_HighTower_Tomato_RepulsorCannon_CoreBR") && powers.includes("Weapon:WID_Assault_Stark_Athena_SR_Ore_T03"));
  assert.ok(!powers.some((name) => /AGID_|Weapon:WID_HighTower/.test(name)));
  assert.deepEqual(of("15083856", /Cosmos|Nightmare/), ["Weapon:WID_Cosmos_AR_Athena_UC", "Weapon:WID_Sniper_Cosmos_Athena_VR", "Consumable:WID_Nightmare_Cloak"]);
  assert.ok(of("15685441", /Arrows|Bow_Flame/).includes("Ammo:AthenaAmmoDataArrows"));
}));

test("15.21's added weapons", () => on(() => {
  const rows = added("15083856");
  const find = (name) => rows.find((row) => nameOf(row).toLowerCase() === name.toLowerCase());
  const shape = (name) => (find(name) ? [find(name).Category.split("::")[1], typeOf(find(name)), find(name).Count, find(name).bIncluded] : undefined);
  assert.deepEqual(shape("wid_boss_midas"), ["Weapons", "Weapon", 1, true]);
  assert.deepEqual(shape("wid_waffletruck_dub"), ["Weapons", "Weapon", 1, true]);
  assert.deepEqual(shape("wid_athena_bottomlesschugjug"), ["Consumables", "Consumable", 1, true]);
  assert.deepEqual(shape("athena_stickygrenade_vr"), ["Consumables", "Weapon", 1, true]);
  assert.deepEqual(shape("wid_assault_auto_sr_ore_t05"), ["Weapons", "Weapon", 1, true]);
  assert.deepEqual(shape("wid_edged_sword_light_sr_ore_t05"), ["Weapons", "Weapon", 1, true]);
  assert.deepEqual(shape("tid_ceiling_electric_aoe_sr_t05"), ["Devices", "Trap", 5, true]);
  assert.deepEqual(shape("TID_Context_FrostedTips_Athena"), ["Devices", "Trap", 5, true]);
  // One level and material of each; a gadget's weapon, a shadow copy, a vehicle's weapon and Creative's own devices stay out.
  for (const name of ["wid_assault_auto_sr_ore_t04", "wid_assault_auto_sr_crystal_t05", "athena_coolcarpet", "wid_assault_suppressed_spytech_athena_sr_ore_t03",
    "ferret_weapon", "TID_Floor_VehicleSpawner"]) assert.equal(find(name), undefined, name);
  // Hidden rows of the table itself.
  assert.equal(creativeInventoryTables("15083856")[0].rows.find((row) => nameOf(row) === "WID_Shotgun_Charge_Athena_UR_Ore_T03").bIncluded, true);
  // After the build's own in the category.
  const own = Object.values(shippedRows("15083856")).filter(({ Category }) => Category === "ECreativeItemCategory::Weapons").map(({ SortPriority }) => SortPriority);
  assert.ok(find("wid_boss_midas").SortPriority > Math.max(...own));
}));

test("Save the World's weapons have their ammunition, as the build's own ammunition is listed", () => on(() => {
  const all = [["AmmoDataBulletsLight", 100], ["AmmoDataBulletsMedium", 100], ["AmmoDataBulletsHeavy", 100], ["AmmoDataShells", 20], ["AmmoDataExplosive", 1], ["AmmoDataEnergyCell", 100]];
  for (const build of dataBuilds.filter(shippedRows)) {
    // 16.00's arrows are Battle Royale's, for its bows.
    const ammo = added(build).filter((row) => typeOf(row) === "Ammo" && nameOf(row) !== "AthenaAmmoDataArrows");
    // 11.11's item data has no AmmoDataExplosive.
    assert.deepEqual(ammo.map((row) => [nameOf(row), row.Count]), all.filter(([name]) => build !== "10082788" || name !== "AmmoDataExplosive"), build);
    assert.ok(ammo.every(({ Category, bIncluded }) => Category === "ECreativeItemCategory::Consumables" && bIncluded === true), build);
    // Unfinished, and ammunition no added weapon takes.
    assert.ok(!added(build).some((row) => /^(WID_TinStack|AthenaAmmoDataEnergyCell)$/i.test(nameOf(row))), build);
  }
}));

test("both switches together have everything of each, once", () => {
  const names = (rows) => rows.map((row) => nameOf(row).toLowerCase()).filter((name) => name !== "none");
  const shown = (hidden, weapons) => {
    configureHiddenCreativeItems(hidden);
    configureCreativeWeapons(weapons);
    return creativeInventoryTables("15083856")[0].rows.filter(({ bIncluded }) => bIncluded);
  };
  try {
    const [hidden, weapons, both] = [shown(true, false), shown(false, true), shown(true, true)];
    assert.deepEqual(new Set(names(both)), new Set([...names(hidden), ...names(weapons)]));
    assert.equal(new Set(names(both)).size, names(both).length);
    assert.equal(new Set(both.map(({ Name }) => Name)).size, both.length);
  } finally {
    configureHiddenCreativeItems(false);
    configureCreativeWeapons(false);
  }
});

test("off, or without a table of its own, a build gets nothing", () => {
  assert.deepEqual(creativeInventoryTables("15083856"), []);
  on(() => {
    for (const build of ["14937640", "15526000", "9603448"]) assert.deepEqual(creativeInventoryTables(build), [], build);
  });
});

test("the admin panel's switch changes the file a client gets", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const token = await clientToken(port);
    const file = async () => String((await send({ host: "127.0.0.1", port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
      headers: { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-15.21-CL-15083856", Authorization: `bearer ${token}` } })).body);
    assert.equal((await get(port, "/admin/api/settings")).body.creativeWeapons, false);
    assert.doesNotMatch(await file(), /CreativeItemDefList/);
    assert.equal((await post(port, "/admin/api/settings", undefined, { creativeWeapons: true })).status, 200);
    assert.match(await file(), /CreativeItemDefList[^;]*;TableUpdate;.*wid_boss_midas/i);
    assert.equal((await get(port, "/admin/api/settings")).body.hiddenCreativeItems, false);
  } finally {
    backend.close();
  }
});
