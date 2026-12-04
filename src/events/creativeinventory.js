import { currentBuild, inBuild } from "../builds/context.js";
import { athenaCreativeInventory } from "../gamedata/athena.js";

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

export function creativeInventoryTables(changelist = currentBuild()) {
  if (Number(changelist) !== legendaryTacticalSmgBuild) return [];
  const { table, rows } = inBuild(String(changelist), athenaCreativeInventory) ?? {};
  const named = (name) => Object.values(rows ?? {}).find(({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName === name);
  const spare = Object.keys(rows ?? {}).find((row) => rows[row].Category === "ECreativeItemCategory::None" && rows[row].ItemPrimaryAssetId.PrimaryAssetName === "None");
  const neighbour = named(before);
  if (!spare || !neighbour || named(weapon)) return [];
  const added = { ...neighbour, ItemPrimaryAssetId: { ...neighbour.ItemPrimaryAssetId, PrimaryAssetName: weapon }, SortPriority: neighbour.SortPriority + 0.5 };
  return [{ table, tableUpdate: true, rows: Object.entries({ ...rows, [spare]: added }).map(([Name, row]) => ({ Name, ...row })) }];
}
