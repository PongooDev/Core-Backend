import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { configureCreativeWeapons, configureHiddenCreativeItems, configureOwnCreativeItems, creativeInventoryTables, hiddenCreativeOptions } from "../src/events/creativeinventory.js";
import { maxOwnItems, ownItemName, ownItemsValue, ownItemVersions } from "../src/events/creativeownitems.js";
import { athenaCreativeInventory } from "../src/gamedata/athena.js";
import { dataBuilds, overlay } from "../src/gamedata/read.js";
import { clientToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #612: the host's own items in the Creative inventory (events/creativeownitems.js).
const nameOf = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName;
const typeOf = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetType.Name;
const shippedRows = (build) => inBuild(build, athenaCreativeInventory)?.rows;
const withItems = (names, check) => {
  configureOwnCreativeItems(() => names);
  try {
    return check();
  } finally {
    configureOwnCreativeItems(() => []);
  }
};
const added = (build, names) => withItems(names, () => (creativeInventoryTables(build)[0]?.rows ?? []).filter(({ Name }) => !shippedRows(build)[Name]));
const shape = (row) => [typeOf(row), nameOf(row), row.Category.split("::")[1], row.Count, row.bIncluded];

test("a name is taken with or without its type or folder, and nothing else is a name", () => {
  for (const text of ["WID_Boss_Midas", " Weapon:WID_Boss_Midas ", "/Game/Athena/Items/Weapons/Boss/WID_Boss_Midas", "/Game/Athena/WID_Boss_Midas.WID_Boss_Midas",
    "FortWeaponRangedItemDefinition'/Game/Athena/WID_Boss_Midas.WID_Boss_Midas'"]) assert.equal(ownItemName(text), "WID_Boss_Midas", text);
  assert.equal(ownItemName("AGID_Lotus_MustacheSpyTech+"), "AGID_Lotus_MustacheSpyTech+");
  for (const text of ["", "ab", "<b>WID</b>", "WID Boss", "WID_A\"", "WID_A;B", "WID_A\n+X=1", "../WID_A", "http://a/WID_A", `W${"x".repeat(80)}`, null, 5, {}, ["WID_A"]]) {
    assert.equal(ownItemName(text), undefined, String(text));
  }
  assert.deepEqual(ownItemsValue(["WID_A1", "wid_a1", "Weapon:WID_B1"]), ["WID_A1", "WID_B1"]);
  assert.equal(ownItemsValue(["WID_A1", "no good"]), undefined);
  assert.equal(ownItemsValue("WID_A1"), undefined);
  assert.equal(ownItemsValue(Array.from({ length: maxOwnItems + 1 }, (_, at) => `WID_${at}`)), undefined);
});

test("15.21: each kind gets the type, category and count of the build's own rows", () => {
  const rows = added("15083856", ["wid_BOSS_midas", "AGID_SpookyMist", "WID_Athena_AppleSun", "TID_Ceiling_Electric_AoE_SR_T05",
    "AmmoDataShells", "AmmoDataPetrol", "AthenaAmmoDataEnergyCell"]);
  assert.deepEqual(rows.map(shape), [
    ["Weapon", "wid_boss_midas", "Weapons", 1, true],
    ["AthenaGadget", "AGID_SpookyMist", "Consumables", 1, true],
    ["Consumable", "WID_Athena_AppleSun", "Consumables", 1, true],
    ["Trap", "tid_ceiling_electric_aoe_sr_t05", "Devices", 5, true],
    ["Ammo", "ammodatashells", "Consumables", 20, true],
    ["Ammo", "ammodatapetrol", "Consumables", 1, true],
    ["Ammo", "athenaammodataenergycell", "Consumables", 100, true]]);
});

test("a playset is added as the item that places it, and one Creative lists adds nothing", () => {
  const listed = new Set(Object.values(shippedRows("15083856")).filter(({ bIncluded }) => bIncluded).map((row) => nameOf(row).toLowerCase()));
  const playsets = Object.entries(overlay("15083856", "creativeassets").Playsets);
  const [playset, item] = playsets.find(([, name]) => !listed.has(name.toLowerCase()));
  assert.deepEqual(added("15083856", [playset]).map((row) => [typeOf(row), nameOf(row), row.Count]), [["Consumable", item, 1]]);
  const [known] = playsets.find(([, name]) => listed.has(name.toLowerCase()));
  assert.deepEqual(added("15083856", [known, "AGID_Sword"]), []);
});

test("what the build doesn't have, or the game can't find, never gets a row", () => {
  // Mistyped; a single prop; plugins that are left out; the lightsabers, which only 12.50 of the builds with a table has.
  const names = ["WID_Boss_Midass", "PPID_Prop_Fence", "WID_EventMode_Activator", "WID_UncleBrolly", "WID_Athena_Galileo_Lobster_Limo", "Hero_X", "WeaponData_KnockKnock"];
  const [{ rows }] = withItems(names, () => creativeInventoryTables("15083856"));
  assert.deepEqual(rows.map(({ Name, ...row }) => [Name, row]), Object.entries(shippedRows("15083856")));
  assert.deepEqual(added("13137020", names).map(shape), [["Weapon", "wid_athena_galileo_lobster_limo", "Weapons", 1, true]]);
  // Without a table of its own a build gets none.
  for (const build of ["10800459", "14937640", "9603448"]) assert.deepEqual(withItems(names, () => creativeInventoryTables(build)), [], build);
});

test("a game feature plugin's items are added on the versions that have them", () => {
  const names = ["AGID_HighTower_Date_BallLightning", "wid_hightower_date_balllightning_corebr", "WID_Assault_Stark_Athena_SR_Ore_T03", "WID_HighTower_Vertigo_Punch_CoreBR", "AthenaAmmoDataArrows"];
  assert.deepEqual(added("14550713", names).map(shape), [
    ["AthenaGadget", "AGID_HighTower_Date_BallLightning", "Consumables", 1, true],
    ["Consumable", "WID_HighTower_Date_BallLightning_CoreBR", "Consumables", 1, true],
    ["Weapon", "WID_Assault_Stark_Athena_SR_Ore_T03", "Weapons", 1, true]]);
  assert.deepEqual(added("15685441", names).map(shape), [["Ammo", "AthenaAmmoDataArrows", "Consumables", 12, true]]);
  assert.deepEqual(added("13884634", names), []);
});

test("every build with a table knows its items' types, and agrees with the table on them", () => {
  for (const build of dataBuilds.filter(shippedRows)) {
    const assets = overlay(build, "creativeassets");
    assert.ok(assets.Consumable.length, build);
    const types = new Map([...["AthenaGadget", "Consumable"].flatMap((type) => (assets[type] ?? []).map((name) => [name.toLowerCase(), type])),
      ...Object.values(assets.Playsets ?? {}).map((name) => [name.toLowerCase(), "Consumable"])]);
    for (const row of Object.values(shippedRows(build))) assert.equal(types.get(nameOf(row).toLowerCase()) ?? typeOf(row), typeOf(row), `${build} ${nameOf(row)}`);
  }
});

test("beside More Weapons in Creative an item is listed once", () => {
  configureCreativeWeapons(true);
  try {
    const names = added("15083856", ["WID_Boss_Midas", "AGID_SpookyMist"]).map((row) => nameOf(row).toLowerCase());
    assert.equal(new Set(names).size, names.length);
    assert.ok(names.includes("agid_spookymist") && names.includes("wid_boss_midas"));
  } finally {
    configureCreativeWeapons(false);
  }
});

test("an item of a class items.json leaves out is added, and one outside the scanned folders is not", async () => {
  const names = ["athena_spikearena_grenade", "WID_Harvest_Pickaxe_AgentAce1H", "AGID_Disguise_Donut"];
  for (const build of ["13649278", "15083856", "15526472", "15685441", "15913292", "15987165", "16163563"]) {
    assert.deepEqual(added(build, names).map(shape), [
      ["Weapon", "Athena_SpikeArena_Grenade", "Consumables", 1, true],
      ["Weapon", "WID_Harvest_Pickaxe_AgentAce1H", "Weapons", 1, true]], build);
  }
  // 12.61's files weren't read.
  assert.deepEqual(added("13498980", names), []);
  assert.deepEqual(await ownItemVersions([names[0], names[2]]), [
    { name: names[0], versions: "13.00 – 16.40", listed: "" },
    { name: names[2], versions: "", listed: "", reason: "unscanned", files: "13.00 – 16.40" }]);
});

test("the panel is told the versions of each name", async () => {
  assert.deepEqual(await ownItemVersions(["WID_Athena_Galileo_Lobster_Limo", "AGID_SpookyMist", "AGID_Sword", "WID_Boss_Midass", "PPID_Prop_Fence"]), [
    { name: "WID_Athena_Galileo_Lobster_Limo", versions: "12.50", listed: "" },
    { name: "AGID_SpookyMist", versions: "13.00 – 16.40", listed: "" },
    { name: "AGID_Sword", versions: "", listed: "11.11, 11.40 – 16.40" },
    { name: "WID_Boss_Midass", versions: "", listed: "", reason: "unknown", whole: "16.00 – 16.40" },
    { name: "PPID_Prop_Fence", versions: "", listed: "", reason: "prop" }]);
  assert.deepEqual(await ownItemVersions(["WID_HighTower_Vertigo_Punch_CoreBR", "wid_hightower_wasabi_claws_corebr", "AGID_HighTower_Tapas_SkyStrike", "WID_UncleBrolly", "CID_028_Athena_Commando_F"]), [
    { name: "WID_HighTower_Vertigo_Punch_CoreBR", versions: "14.60", listed: "" },
    { name: "wid_hightower_wasabi_claws_corebr", versions: "14.30 – 14.60", listed: "" },
    { name: "AGID_HighTower_Tapas_SkyStrike", versions: "14.10 – 14.60", listed: "" },
    { name: "WID_UncleBrolly", versions: "", listed: "", reason: "leftOut" },
    { name: "CID_028_Athena_Commando_F", versions: "", listed: "", reason: "cosmetic" }]);
});

test("the list is saved, refused when it isn't names, and changes the file a client gets", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const token = await clientToken(port);
    const file = async () => String((await send({ host: "127.0.0.1", port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
      headers: { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-15.21-CL-15083856", Authorization: `bearer ${token}` } })).body);
    const set = (creativeItems) => post(port, "/admin/api/settings", undefined, { creativeItems });
    assert.deepEqual((await get(port, "/admin/api/settings")).body.creativeItems, []);
    assert.doesNotMatch(await file(), /CreativeItemDefList/);
    const refused = await set(["WID_Boss_Midas", "<img src=x>"]);
    assert.equal(refused.status, 400);
    assert.deepEqual((await get(port, "/admin/api/settings")).body.creativeItems, []);
    assert.deepEqual((await set(["Weapon:WID_Boss_Midas", "WID_NotThere"])).body.creativeItems, ["WID_Boss_Midas", "WID_NotThere"]);
    const text = await file();
    assert.match(text, /CreativeItemDefList[^;]*;TableUpdate;.*wid_boss_midas/i);
    assert.doesNotMatch(text, /WID_NotThere/i);
    const { items, max } = (await get(port, "/admin/api/creative-items")).body;
    assert.deepEqual([max, items.map(({ name }) => name)], [maxOwnItems, ["WID_Boss_Midas", "WID_NotThere"]]);
    assert.deepEqual((await set([])).body.creativeItems, []);
    assert.doesNotMatch(await file(), /CreativeItemDefList/);
  } finally {
    await backend.close();
  }
});

// #621: items the client hides although the table includes them (events/creativebeta.js).
const llamaTron = "Creative_PlaysetGrenade_Instance_CP_Devices_TVScreen";
const portal = "CP_PlaysetGrenade_Instance_Devices_MatchmakingPortal";
const tagLine = '+CreativeBetaStateOverrides=(Tag=(TagName="Creative.Beta.EarlyAccess"),bEnabled=false)';
const shownRows = (build, name) => (creativeInventoryTables(build)[0]?.rows ?? []).filter((row) => nameOf(row) === name && row.bIncluded).length;

test("a device the game hides is shown by the host's list, once, and nothing is by default", () => {
  for (const build of dataBuilds) assert.deepEqual(hiddenCreativeOptions(build), [], build);
  for (const name of [llamaTron, "pid_cp_devices_tvscreen"]) withItems([name], () => {
    for (const build of dataBuilds.filter((id) => Number(id) >= 13649278 && Number(id) < 16163563 && shippedRows(id))) assert.equal(shownRows(build, llamaTron), 1, build);
    assert.deepEqual(hiddenCreativeOptions("15341163"), []);
    for (const build of ["15526472", "15685441", "15913292"]) assert.deepEqual(hiddenCreativeOptions(build), [tagLine], build);
    assert.deepEqual(hiddenCreativeOptions("15987165"), [
      `-CreativeBetaPermissions=(PrimaryAssetId="Consumable:${llamaTron}",PermissionTagContainer=("DeviceLlamatron","EarlyAccess","Developer"))`,
      '-CreativeBetaPermissions=(PrimaryAssetId="Object:BP_Creative_TV_Stream_C",PermissionTagContainer=("DeviceLlamatron","EarlyAccess","Developer"))']);
    // 16.10's tag shows the other device too: its row goes.
    assert.equal(shownRows("15913292", "PGID_CP_Device_SavePoint"), 0);
  });
  withItems(["PGID_CP_Device_SavePoint"], () => assert.deepEqual([shownRows("15913292", llamaTron), shownRows("15913292", "PGID_CP_Device_SavePoint")], [0, 1]));
  // 16.30's rows name the playset itself, so the item that placed it is no name there.
  withItems(["pid_cp_devices_tvscreen"], () => assert.deepEqual([shownRows("16163563", "PID_CP_Devices_TVScreen"), hiddenCreativeOptions("16163563").length], [1, 2]));
  withItems([llamaTron], () => assert.deepEqual(hiddenCreativeOptions("16163563"), []));
  withItems([portal], () => {
    assert.deepEqual(["14354056", "14456520", "15987165"].map(hiddenCreativeOptions), [[], ["bIsMatchmakingEnabledForPlayers=true"], ["bIsMatchmakingEnabledForPlayers=true"]]);
  });
  configureHiddenCreativeItems(true);
  try {
    const lines = hiddenCreativeOptions("15987165");
    assert.ok(lines.includes("bIsMatchmakingEnabledForPlayers=true") && lines.some((line) => line.includes("Trap:TID_Floor_QuadSpawner")));
    assert.ok(!lines.some((line) => line.includes("CreativePlot:")));
    assert.ok(hiddenCreativeOptions("15913292").includes(tagLine));
    assert.equal(shownRows("15913292", "PGID_CP_Device_SavePoint"), 1);
  } finally {
    configureHiddenCreativeItems(false);
  }
});

test("the panel says Creative has an item only where its menu shows it", async () => {
  assert.deepEqual(await ownItemVersions([llamaTron, portal, "PGID_CP_Device_SavePoint", "TID_Floor_QuadSpawner"]), [
    { name: llamaTron, versions: "13.00 – 16.20", listed: "" },
    { name: portal, versions: "13.00 – 16.20", listed: "11.40 – 12.00" },
    { name: "PGID_CP_Device_SavePoint", versions: "16.10 – 16.20", listed: "" },
    { name: "TID_Floor_QuadSpawner", versions: "16.20 – 16.40", listed: "11.11, 11.40 – 16.10" }]);
});

test("the devices, galleries and prefabs of Creative's own plugins are added by the item's name and the playset's", async () => {
  for (const name of ["GrenadeDevice_Inst_DamageVolume", "PID_Device_DamageVolume"]) {
    for (const build of ["15685441", "15913292", "15987165"]) assert.deepEqual(added(build, [name]).map(shape), [["Consumable", "GrenadeDevice_Inst_DamageVolume", "Devices", 1, true]], build);
    assert.deepEqual(await ownItemVersions([name]), [{ name, versions: name.startsWith("PID_") ? "16.00 – 16.40" : "16.00 – 16.20", listed: "" }]);
  }
  assert.deepEqual(added("16163563", ["PID_Device_DamageVolume"]).map(shape), [["Playset", "PID_Device_DamageVolume", "Devices", 1, true]]);
  assert.deepEqual(added("15987165", ["PID_Device_RaceManager", "PGID_CP_Devices_Mannequin"]).map(nameOf), ["PGID_Device_RaceManager", "PGID_CP_Devices_Mannequin"]);
  assert.equal(shownRows("15341163", "CP_PlaysetGrenade_Instance_TRV_XL_Castle_a"), 0);
  withItems(["PID_CP_TRV_XL_Castle_a"], () => assert.equal(shownRows("15341163", "CP_PlaysetGrenade_Instance_TRV_XL_Castle_a"), 1));
  assert.deepEqual(await ownItemVersions(["PID_CP_Device_Barrier", "PID_CP_Devices_SavePoint"]), [
    { name: "PID_CP_Device_Barrier", versions: "", listed: "16.00 – 16.40" }, { name: "PID_CP_Devices_SavePoint", versions: "16.10 – 16.20", listed: "16.30 – 16.40" }]);
  withItems(["PID_CP_Devices_Mannequin"], () => {
    const lines = hiddenCreativeOptions("15987165");
    const ini = '-CreativeBetaPermissions=(PrimaryAssetId="PlaylistUserOption:Device_Mannequin_ShowStore_UserOption",PermissionTagContainer=("Developer"))';
    assert.ok(lines.length === 9 && lines.includes(ini));
  });
});

test("the Zero Crisis Finale's portal device is for the host's list, not for More Weapons in Creative", async () => {
  const name = "WID_Yogurt_PortalDevice";
  for (const build of ["15685441", "15913292", "15987165", "16163563", "16218553"]) assert.deepEqual(added(build, [name]).map(shape), [["Weapon", name, "Weapons", 1, true]], build);
  assert.deepEqual(await ownItemVersions([name]), [{ name, versions: "16.00 – 16.40", listed: "" }]);
  configureCreativeWeapons(true);
  try {
    assert.equal(shownRows("15913292", name), 0);
  } finally {
    configureCreativeWeapons(false);
  }
});

test("the Matchmaking Portal's permission is in the creative profile while it is asked for", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const { token, accountId } = await userLogin(port, "portal");
    const permissions = async (version) => (await send({ host: "127.0.0.1", port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=creative&rvn=-1`,
      headers: { "Content-Type": "application/json", "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}`, Authorization: `bearer ${token}` } }, "{}")).body
      .profileChanges[0].profile.stats.attributes.permissions;
    const set = (creativeItems) => post(port, "/admin/api/settings", undefined, { creativeItems });
    assert.equal(await permissions("15.10-CL-15014719"), undefined);
    await set(["PID_CP_Devices_MatchmakingPortal"]);
    assert.equal(await permissions("14.20-CL-14354056"), undefined);
    assert.deepEqual(await permissions("15.10-CL-15014719"), ["fortnite:creative:MatchmakingEnabled"]);
    await set([]);
    assert.deepEqual(await permissions("15.10-CL-15014719"), []);
  } finally {
    await backend.close();
  }
});

// #621: names of the files the box called unknown.
test("an item the files have and the game can't find is refused with the versions that have it", async () => {
  const pistols = ["Bodyguard_WID_Pistol_SixShooter", "Bodyguard_WID_Pistol_HandCannon_Athena_SR_Ore_T03"];
  for (const build of ["15526472", "15913292", "16163563"]) assert.deepEqual(added(build, pistols), [], build);
  assert.deepEqual(await ownItemVersions([...pistols, "AGID_LeadAlloy_SkinSwap1", "Ingredient_RepairParts1"]), [
    ...pistols.map((name) => ({ name, versions: "", listed: "", reason: "unscanned", files: "15.50, 16.10, 16.30" })),
    { name: "AGID_LeadAlloy_SkinSwap1", versions: "", listed: "", reason: "unscanned", files: "16.30" },
    { name: "Ingredient_RepairParts1", versions: "", listed: "", reason: "unscanned", files: "16.00 – 16.40" }]);
  assert.deepEqual((await ownItemVersions(["VID_Valet_BasicCar_Vehicle", "WID_EventMode_Activator", "WID_UncleBrolly_VR"])).map(({ reason }) => reason), ["leftOut", "leftOut", "leftOut"]);
});

test("keycards, gadgets, crafting materials and the Unstable Bow are added", async () => {
  const names = ["D_Athena_Keycard_Yacht", "G_Commando_WarCry", "Ingredient_Bacon", "AGID_Ghost", "WMID_Athena_UnstableBow"];
  const always = [["Deco", "d_athena_keycard_yacht", "Consumables", 1, true], ["Gadget", "g_commando_warcry", "Consumables", 1, true], ["Ingredient", "ingredient_bacon", "Consumables", 500, true]];
  const ghost = ["Gadget", "AGID_Ghost", "Consumables", 1, true];
  assert.deepEqual(added("15526472", names).map(shape), always);
  for (const build of ["15685441", "15913292", "15987165"]) assert.deepEqual(added(build, names).map(shape), [...always, ghost], build);
  assert.deepEqual(added("16163563", names).map(shape), [...always, ghost, ["MultiItem", "WMID_Athena_UnstableBow", "Weapons", 1, true]]);
  assert.deepEqual(await ownItemVersions(["WMID_Athena_UnstableBow"]), [{ name: "WMID_Athena_UnstableBow", versions: "16.30 – 16.40", listed: "" }]);
  // The switch keeps its own choice.
  configureCreativeWeapons(true);
  try {
    assert.equal(shownRows("16163563", "WMID_Athena_UnstableBow"), 0);
  } finally {
    configureCreativeWeapons(false);
  }
});

test("no list holds a name twice, as one to add and one to refuse", () => {
  for (const build of dataBuilds.filter((id) => overlay(id, "creativeassets")?.LeftOut)) {
    const { Unknown, LeftOut, Plugins, Playsets, ...kinds } = overlay(build, "creativeassets");
    const refused = new Set([...Unknown, ...LeftOut]);
    assert.equal(refused.size, Unknown.length + LeftOut.length, build);
    const taken = [...Object.values(kinds), ...Object.values(Plugins).flatMap(Object.values), Object.values(Playsets)].flat();
    assert.deepEqual(taken.filter((name) => refused.has(name.toLowerCase())), [], build);
  }
});
