import { currentBuild } from "../builds/context.js";

// 13.00's Loot Sharks: the Lager plugin's living world (LagerManager_C, UFortAthenaLivingWorldManager) starts only while its
// LagerEnabled is on, 1 times AthenaGameData's Default.Lager.Enable. 13.00's (CL-13649278), 13.20's (CL-13777676) and 13.30's
// (CL-13884634) paks all have that row at 0 (key 0), and the sharks swam from Season 13's first day (17 June 2020), so Epic's hotfix turned it on. The
// gameserver reads it as the match's playlist loads (CoreV2's UFortAthenaLivingWorldManager).
const firstBuild = 13649278;
// 13.40 (CL-14113327) ships the row at 0 as well, and 14.00 (CL-14211474), which keeps the Lager plugin and its data: there the
// living world also spawns Doctor Doom, the henchmen and the Stark robots. 14.10 (CL-14312695), 14.20 (CL-14354056), 14.30 (CL-14456520), 14.40 (CL-14550713) and 14.50 (CL-14643651) too.
const lastBuild = 14643651;
const gameData = "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData";
export function livingWorldRows(changelist = currentBuild()) {
  const build = Number(changelist);
  return build >= firstBuild && build <= lastBuild ? [{ table: gameData, row: "Default.Lager.Enable", column: "0", value: 1 }] : [];
}
