import { currentBuild, inBuild } from "../builds/context.js";
import { athenaCreativeInventory } from "../gamedata/athena.js";
import { dataBuilds, perBuild } from "../gamedata/read.js";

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

const assetName = ({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName;

function withHiddenItems(rows, unlisted) {
  const shown = Object.fromEntries(Object.entries(rows).map(([name, row]) => [name, assetName(row) === "None" ? row : { ...row, bIncluded: true }]));
  const listed = new Set(Object.values(rows).map((row) => assetName(row).toLowerCase()));
  let next = Math.max(-1, ...Object.keys(rows).map(Number).filter(Number.isInteger)) + 1;
  for (const [type, categories] of Object.entries(unlisted)) {
    for (const [category, names] of Object.entries(categories)) {
      const Category = `ECreativeItemCategory::${category}`;
      let last = Math.max(0, ...Object.values(shown).filter((row) => row.Category === Category).map(({ SortPriority }) => SortPriority));
      for (const name of names.filter((one) => !listed.has(one.toLowerCase()))) {
        last += 1;
        shown[next] = { Category, ItemPrimaryAssetId: { PrimaryAssetType: { Name: type }, PrimaryAssetName: name },
          Count: type === "Trap" ? 5 : 1, SortPriority: last, bIncluded: true };
        next += 1;
      }
    }
  }
  return shown;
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
  if (!smg && !hidden) return [];
  const { table, rows } = inBuild(build, athenaCreativeInventory) ?? {};
  if (!table || !rows) return [];
  const own = smg ? withLegendaryTacticalSmg(rows) : null;
  if (!hidden) return own ? tableUpdate(table, own) : [];
  return tableUpdate(table, withHiddenItems(own ?? rows, inBuild(build, unlistedItems)));
}

function withLegendaryTacticalSmg(rows) {
  const named = (name) => Object.values(rows).find(({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName === name);
  const spare = Object.keys(rows).find((row) => rows[row].Category === "ECreativeItemCategory::None" && rows[row].ItemPrimaryAssetId.PrimaryAssetName === "None");
  const neighbour = named(before);
  if (!spare || !neighbour || named(weapon)) return null;
  const added = { ...neighbour, ItemPrimaryAssetId: { ...neighbour.ItemPrimaryAssetId, PrimaryAssetName: weapon }, SortPriority: neighbour.SortPriority + 0.5 };
  return { ...rows, [spare]: added };
}
