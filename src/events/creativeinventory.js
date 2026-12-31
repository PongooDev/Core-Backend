import { currentBuild, inBuild } from "../builds/context.js";
import { athenaCreativeInventory } from "../gamedata/athena.js";
import { getItem } from "../gamedata/items.js";
import { dataBuilds, perBuild } from "../gamedata/read.js";
import { ownItem } from "./creativeownitems.js";
import { unlistedAmmo, unlistedWeapons } from "./creativeweapons.js";

// Update v11.11's Creative note, "Added the Legendary Tactical Submachine Gun" (13 November 2019). 11.11's (CL-10082788) paks have
// the weapon, WID_Pistol_Scavenger_Athena_SR_Ore_T03, but the Creative inventory's list (DefaultGameDataBR's CreativeInventoryTable,
// CreativeItemDefList) only its Uncommon, Rare and Epic ones; its last fourteen rows are empty (Category None, no asset), so 🟡
// Epic's hotfix is taken to have filled one. A RowUpdate can't: UOnlineHotfixManager's (11.11 0x973C90) takes a number, FString, FName
// or soft object column ("... is not a UNumericProperty, UStrProperty, UNameProperty, or USoftObjectProperty and it should be."), and
// Category is an enum and ItemPrimaryAssetId a struct. A TableUpdate does (0x9750E0: UDataTable::CreateTableFromJSONString,
// 0x3271B00, whose ReadStructEntry 0x32889D0 reads an enum by its name and a struct from a JSON object), and replaces the table whole:
// so it is the paks' own rows (gamedata athena.json creativeInventory) with that one row filled.
// The client's menu (UFortCreativeItemListPanelData::GetAssetsToLoadFromDataTable, 0x3D0AB90) takes the rows with bIncluded, sorted by
// SortPriority, whatever their names, and each rarity's weapons are listed together, the Tactical Submachine Gun after the Submachine
// Gun (WID_Athena_SMG_VR 556, _Scavenger_VR 557): the Legendary one goes after WID_Athena_SMG_SR. The gameserver gives what the
// player picked (ServerGiveCreativeItem), and reads the same file: a headless 11.11 server's log has "Data table ...CreativeItemDefList
// updated." with no problem reported. 🟡 Not seen in a running client.
const legendaryTacticalSmgBuild = 10082788;
const weapon = "WID_Pistol_Scavenger_Athena_SR_Ore_T03";
const before = "WID_Athena_SMG_SR";

// The Creative inventory's hidden and unlisted items (Core-Backend #610, the admin panel's switch hiddenCreativeItems, off by
// default). CreativeItemDefList's rows with bIncluded false are hidden from the menu, mostly the prefabs of the update after the
// build's; those with an asset are switched on. creativeitems.json (tools/extractor) has what the paks have and no row names: playsets
// that place something and device traps, by primary asset type and category, 13.00 (CL-13649278) on
// (🟡 up to 15.20 from the builds' file lists and 15.21's playsets, 13.30 to 13.40 and 14.10 to 14.30 from the builds around them).
// They get rows of their own at the end of their category. A RowUpdate can't set bIncluded (15.30 0x1138110 refuses a bool column,
// as 11.11's does), so this too is a TableUpdate of the build's own table; a build whose own table isn't in gamedata gets none,
// since another's would replace it.
const unlistedItems = perBuild((read) => read("creativeitems", {}));

let enabled = () => false;
export function configureHiddenCreativeItems(provider) {
  enabled = typeof provider === "function" ? provider : () => provider === true;
}

// The Battle Royale and Save the World weapons, items and traps Creative leaves out (#612, creativeweapons.js), a switch of its own.
let weaponsEnabled = () => false;
export function configureCreativeWeapons(provider) {
  weaponsEnabled = typeof provider === "function" ? provider : () => provider === true;
}

// The host's own items (#612, creativeownitems.js): names, saved as the panel's creativeItems.
let ownItems = () => [];
export function configureOwnCreativeItems(provider) {
  ownItems = provider;
}

const assetName = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName;
const weaponCategories = ["ECreativeItemCategory::Weapons", "ECreativeItemCategory::Consumables"];
// A hidden weapon or consumable the game can find: 15.21's WID_UncleBrolly lies in no folder its asset manager scans, and has no item data here.
const isHiddenWeapon = ({ Category, ItemPrimaryAssetId }) => weaponCategories.includes(Category)
  && (!["Weapon", "Consumable"].includes(ItemPrimaryAssetId.PrimaryAssetType.Name) || getItem(`Weapon:${ItemPrimaryAssetId.PrimaryAssetName}`) !== undefined);
// The traps of creativeitems.json that are Battle Royale's; the others are Creative's devices.
const battleRoyaleTrap = /_Athena$|^TID_ZippyTrout/i;

const showRows = (rows, which) => Object.fromEntries(Object.entries(rows).map(([name, row]) => [name, assetName(row) !== "None" && which(row) ? { ...row, bIncluded: true } : row]));

// Rows for the items that have none, [{ type, category, name, count }], each at the end of its category.
function addRows(rows, items) {
  const all = { ...rows };
  const listed = new Set(Object.values(rows).map((row) => assetName(row).toLowerCase()));
  let next = Math.max(-1, ...Object.keys(rows).map(Number).filter(Number.isInteger)) + 1;
  const last = {};
  for (const { Category, SortPriority } of Object.values(rows)) last[Category] = Math.max(last[Category] ?? 0, SortPriority);
  for (const { type, category, name, count = type === "Trap" ? 5 : 1 } of items) {
    if (listed.has(name.toLowerCase())) continue;
    const Category = `ECreativeItemCategory::${category}`;
    last[Category] = (last[Category] ?? 0) + 1;
    all[next] = { Category, ItemPrimaryAssetId: { PrimaryAssetType: { Name: type }, PrimaryAssetName: name },
      Count: count, SortPriority: last[Category], bIncluded: true };
    next += 1;
  }
  return all;
}

const listOf = (unlisted) => Object.entries(unlisted).flatMap(([type, categories]) => Object.entries(categories)
  .flatMap(([category, names]) => names.map((name) => ({ type, category, name }))));

const withHiddenItems = (rows) => addRows(showRows(rows, () => true), listOf(unlistedItems()));

function withWeapons(rows) {
  const shown = addRows(showRows(rows, isHiddenWeapon),
    listOf(unlistedItems()).filter(({ type, name }) => type === "Trap" && battleRoyaleTrap.test(name)));
  const own = new Map(Object.values(shown).map((row) => [assetName(row).toLowerCase(), row]));
  const ammo = unlistedAmmo().flatMap(({ type, name, like }) => {
    const row = own.get(like.toLowerCase());
    return row ? [{ type, category: row.Category.split("::")[1], name, count: row.Count }] : [];
  });
  return addRows(shown, [...unlistedWeapons(own), ...ammo]);
}

// A name the build doesn't have, or can't find, gets no row. One with a hidden row has that one shown.
function withOwnItems(rows, names) {
  const items = names.map((name) => ownItem(name, rows)).filter(Boolean);
  const wanted = new Set(items.map(({ name }) => name.toLowerCase()));
  return addRows(showRows(rows, (row) => row.bIncluded || wanted.has(assetName(row).toLowerCase())), items);
}

// FortRuntimeOptions' lists of Creative island settings the client's menus leave out. DisabledMatchmakingKnobs is in the images from
// 7.40 (CL-5046157) on, HiddenMatchmakingKnobs from 10.40 (CL-9380822) on.
const disabledKnobsBuild = 5046157;
const hiddenKnobsBuild = 9380822;
export const hiddenCreativeSettingsOptions = (changelist) => (enabled() !== true ? [] : [
  ...(Number(changelist) >= disabledKnobsBuild ? ["!DisabledMatchmakingKnobs=ClearArray"] : []),
  ...(Number(changelist) >= hiddenKnobsBuild ? ["!HiddenMatchmakingKnobs=ClearArray"] : [])]);

const tableUpdate = (table, rows) => [{ table, tableUpdate: true, rows: Object.entries(rows).map(([Name, row]) => ({ Name, ...row })) }];

export function creativeInventoryTables(changelist = currentBuild()) {
  const build = String(changelist);
  const smg = Number(changelist) === legendaryTacticalSmgBuild;
  const hidden = enabled() === true && dataBuilds.includes(build);
  const weapons = weaponsEnabled() === true && dataBuilds.includes(build);
  const own = dataBuilds.includes(build) ? ownItems() ?? [] : [];
  if (!smg && !hidden && !weapons && !own.length) return [];
  const { table, rows } = inBuild(build, athenaCreativeInventory) ?? {};
  if (!table || !rows) return [];
  const hotfixed = smg ? withLegendaryTacticalSmg(rows) : null;
  if (!hidden && !weapons && !own.length) return hotfixed ? tableUpdate(table, hotfixed) : [];
  return tableUpdate(table, inBuild(build, () => {
    let items = hotfixed ?? rows;
    if (hidden) items = withHiddenItems(items);
    if (weapons) items = withWeapons(items);
    return own.length ? withOwnItems(items, own) : items;
  }));
}

function withLegendaryTacticalSmg(rows) {
  const named = (name) => Object.values(rows).find(({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName === name);
  const spare = Object.keys(rows).find((row) => rows[row].Category === "ECreativeItemCategory::None" && rows[row].ItemPrimaryAssetId.PrimaryAssetName === "None");
  const neighbour = named(before);
  if (!spare || !neighbour || named(weapon)) return null;
  const added = { ...neighbour, ItemPrimaryAssetId: { ...neighbour.ItemPrimaryAssetId, PrimaryAssetName: weapon }, SortPriority: neighbour.SortPriority + 0.5 };
  return { ...rows, [spare]: added };
}
