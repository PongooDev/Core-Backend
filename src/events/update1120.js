import { currentBuild } from "../builds/context.js";

// Update v11.20's (20 November 2019) Battle Royale changes that 11.20's (CL-10297577) own paks don't have, as Epic's hotfix made them:
// - the Tactical Shotgun's headshot multiplier is the Pump's. Its AthenaRangedWeapons still has the Tactical's rows
//   (Shotgun_SemiAuto_Athena_*, the Epic and Legendary ones' too) at DamageZone_Critical 2.25 and the Pump's
//   (Shotgun_Standard_Athena_*) at 2.0. 🟡 Epic's own rows aren't kept.
// The rest is the paks' own, so nothing here: the Rocket Launcher and the Harpoon Gun in the loot (what 11.11's hotfix sets,
// fortnitemares2019.js), the Bandage Bazooka's weights (AGID_Lotus_Mustache, 0.15 and 0.3), the slurp tankers' 100 health and shield
// (Default.SilkyTanker.HealAmount and ShieldAmount, 25 before), and Creative's list with the Harpoon Gun and the Legendary Tactical
// Submachine Gun, which 11.11 gets by a hotfix (creativeinventory.js).
export const update1120Build = 10297577;
// 11.21 (CL-10481509) has the same Tactical rows in its paks (2.25), so the hotfix's value stays on it too.
export const update1120Builds = [update1120Build, 10481509];
const rangedWeapons = "/Game/Athena/Items/Weapons/AthenaRangedWeapons.AthenaRangedWeapons";
const pumpHeadshots = 2;
export const update1120Rows = (changelist = currentBuild()) => (!update1120Builds.includes(Number(changelist)) ? []
  : ["C", "UC", "R", "VR", "SR"].map((rarity) => ({ table: rangedWeapons, row: `Shotgun_SemiAuto_Athena_${rarity}_Ore_T03`,
    column: "DamageZone_Critical", value: pumpHeadshots, dataTable: true })));
