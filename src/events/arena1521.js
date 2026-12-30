import { currentBuild } from "../builds/context.js";

// Update v15.21's notes take the IO Guards, the Shockwave Grenade and the Rift Fish out of Arena. The guards are the build's own data
// (LagerOverrideGameData_Comp's Default.Lager.Slider.*.Enabled, 1 on 15.20 and 0 on 15.21). The two items are still in Arena's loot in
// 15.21's paks, with 15.20's weights, so Epic took them out by hotfix. The rows are AthenaLootPackages_Client's, which the other modes roll from too
// and keep; Arena's and the tournaments' composite tables hold their own copy of them, so only those are changed.
// 🟡 Epic's hotfix isn't recorded: that it set these rows' weights to 0 is Core's guess. A game server takes them when it starts.
export const arena1521Build = 15083856;
const arenaTables = ["Showdown", "Showdown/Tournament"].map((folder) => `/Game/Athena/Playlists/${folder}/AthenaCompositeLP_Showdown.AthenaCompositeLP_Showdown`);
const shockwaveRows = ["AthenaHighConsumables.17", "AthenaConsumables.18", "AthenaSupplyDropConsumables.10"];
const riftFishRows = ["FlopperDefault.Consumables.09", "FlopperHigh.Consumables.10", "FlopperHigh.Pro.Consumable.12", "FlopperSwampDefault.Consumables.10",
  "FlopperSwampHigh.Consumables.10", "FlopperSwampHigh.Pro.Consumable.12"];

export const arena1521Rows = (changelist = currentBuild()) => (Number(changelist) === arena1521Build
  ? arenaTables.flatMap((table) => [...shockwaveRows, ...riftFishRows].map((row) => ({ table, row: `WorldList.${row}`, column: "Weight", value: 0, dataTable: true }))) : []);
