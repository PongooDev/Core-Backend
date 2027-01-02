import { currentBuild } from "../builds/context.js";

// Bud the Mushroom (the Buddy plugin, 12.60 on): woken by a dance in Weeping Woods, he follows whoever feeds him 100 wood and heals
// them. His spawn manager (B_Bud_SpawnManager_C) shuffles the map's five places for him and uses as many as AthenaGameData's
// Default.Bud.SpawnManager.MaxSpawnCount says; at 0, the value in the paks of 12.61 and 14.00 to 14.30, it removes itself. Players met him for
// a short time in June 2020, on 12.61 (CL-13498980), so Epic's hotfix turned him on. How many is Core's guess: one a match.
// 14.00 (CL-14211474), 14.10 (CL-14312695), 14.20 (CL-14354056), 14.30 (CL-14456520), 14.40 (CL-14550713), 14.50 (CL-14643651) and 14.60 (CL-14786821) have all of him and never showed him; Core does. Not in Season 13, where nobody met him. 15.00 (CL-14835335) to 16.40 (CL-16218553) have his spawn manager too.
const builds = new Set([13498980, 14211474, 14312695, 14354056, 14456520, 14550713, 14643651, 14786821, 14835335, 14937640, 15014719, 15070882, 15083856, 15341163, 15526472, 15685441, 15913292, 15987165, 16163563, 16218553]);
const gameData = "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData";
export function budRows(changelist = currentBuild()) {
  return builds.has(Number(changelist)) ? [{ table: gameData, row: "Default.Bud.SpawnManager.MaxSpawnCount", column: "0", value: 1 }] : [];
}
