import { currentBuild } from "../builds/context.js";
import { perBuild } from "./read.js";

// The Creative islands that are in a build's data but not in its Island Select (Core-Backend #586, the admin panel's switch
// unreleasedIslands, off by default). Two kinds:
//  - creativeplots.json (tools/extractor; 15.30, CL-15341163, and 15.50, CL-15526472, were read for it): the plots Creative_CreateIsland_UI doesn't list
//    whose playset brings something, a level or a record of its own. Loki_Large, PowerPlant_Large and others.
//  - BRIsland_Mega, "Battle Royale Island {islandIndex}" (13.00, CL-13649278, on; UFortMcpProfileCreative's DefaultBattleLabPlot):
//    775 x 775 cells and an empty playset. The map isn't in it, so it only loads on a gameserver started with
//    -CoreCreativeBattleRoyaleIsland, which runs Creative on the Battle Royale map (CoreV2's
//    AFortCreativePortalManager::SpawnBattleRoyaleIsland).
export const battleRoyalePlot = "CreativePlot:brisland_mega";
export const battleRoyalePlotBuild = 13649278;
const extracted = perBuild((read) => Object.keys(read("creativeplots", {})));

let enabled = () => false;
export function configureUnreleasedIslands(provider) {
  enabled = typeof provider === "function" ? provider : () => provider === true;
}

// The template ids the build's players are given now: none with the switch off.
export const unreleasedPlots = (build = currentBuild()) => (enabled() !== true ? []
  : [...(Number(build) >= battleRoyalePlotBuild ? [battleRoyalePlot] : []), ...extracted()]);
export const offersUnreleasedPlot = (templateId, build = currentBuild()) =>
  unreleasedPlots(build).some((id) => id.toLowerCase() === String(templateId).toLowerCase());
