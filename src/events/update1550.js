import { currentBuild } from "../builds/context.js";

// Update v15.50 (2 March 2021) swapped the Hand Cannon for the Rapid Fire SMG in Battle Royale, in every rarity, from floor loot and chests. 15.50's
// paks have the Hand Cannon out (0 in every list) but the Rapid Fire SMG (WID_Pistol_RapidFireSMG_Athena_*) at 0 in every list too, so Epic turned it
// on by hotfix. It shipped with the patch, so it is always in.
// 🟡 Epic's hotfix isn't recorded, so the weights are Core's guess: in each list those of the Submachine Gun (WID_Pistol_AutoHeavyPDW_*, WID_Athena_SMG_*)
// in the same rarity. The lists are the floor's, the chests' and the rare chests'. Its rows for supply drops, fishing and the henchmen's chests stay at
// 0: the notes' reports name floor loot and chests only. The vending machines have no row for it.
// Solo, Duos and Squads roll from AthenaCompositeLP, which holds its own copy of AthenaLootPackages_Client's rows. A composite copies its parents' rows
// as it loads (UCompositeDataTable::UpdateCachedRowMap, 15.50 0x50252A0); no sign was found that a RowUpdate of the parent reaches one already loaded, so
// both get the lines, the parent first. Another mode's composite, loaded later, takes the parent's. A game server takes them when it starts.
export const update1550Build = 15526472;
const lootTables = ["/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client", "/Game/Athena/Playlists/AthenaCompositeLP.AthenaCompositeLP"];
const rapidFireSmgWeights = {
  "AthenaLoot.Weapon.SMG.28": 1, "AthenaLoot.Weapon.SMG.29": 0.4, "AthenaLoot.Weapon.SMG.30": 0.094,
  "AthenaLoot.Weapon.HighSMG.13": 0.4, "AthenaLoot.Weapon.HighSMG.14": 0.094, "AthenaLoot.Weapon.HighSMG.15": 0.016, "AthenaLoot.Weapon.HighSMG.16": 0.004,
  "ApolloLoot.Weapon.SMG.03": 0.7, "ApolloLoot.Weapon.SMG.04": 0.3
};

export const rapidFireSmgRows = (changelist = currentBuild()) => (Number(changelist) === update1550Build
  ? lootTables.flatMap((table) => Object.entries(rapidFireSmgWeights).map(([row, value]) => ({ table, row: `WorldList.${row}`, column: "Weight", value, dataTable: true }))) : []);
