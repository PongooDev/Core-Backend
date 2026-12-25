import { currentBuild } from "../builds/context.js";
import { firstTakedown, weeklyShowdown } from "../events/mythicstormking.js";
import { stormKingGenerator } from "./stormking.js";
import { questPath } from "./quests.js";

// Twine Peaks' 140 power zones and the Mythic Storm King (11.20, CL-10297577; events/mythicstormking.js). His quests ask for missions
// in 140+ zones (Zone.Difficulty >= 50) and a fight in Twine Peaks (Stat.Theater.PvE04) at that difficulty. The builds before have 108
// to 140 power rows too (Theater_Endgame_Zone1 to 5), but the layout Core has ends at 100 (tools/theaters), and nothing before 11.20 asks for one.
// 🟡 So 11.20's Twine Peaks gets a region of ten tiles at Theater_Endgame_Zone5 with its hardest zone's missions and themes, on the tiles
// beside that zone that had no mission, open once the fifth Storm Shield Defense is done (the one that starts the quests), and two
// for the fight, the first and the week's, each only for a holder of its quest (as world/landmarks.js's): MissionGen_DUDEBRO at
// Theater_Nightmare_Zone10_Dudebro on BP_ZT_DUDEBRO_HARD, whose game mode is the Mythic one's (Boss_GameModeHardStorm).
const hardTheme = "/Game/World/ZoneThemes/ZT_DUDEBRO/BP_ZT_DUDEBRO_HARD.BP_ZT_DUDEBRO_HARD_C";
const hardRow = "Theater_Nightmare_Zone10_Dudebro";
const endgameRow = "Theater_Endgame_Zone5";
const endgameTiles = 10;
const twinePeaks = "Stat.Theater.PvE04";
const isTwinePeaks = (data) => (data.runtimeInfo.theaterTags?.gameplayTags ?? []).some(({ tagName }) => tagName === twinePeaks);
const hardestZone = (data) => data.regions.find((region) => (region.regionTags?.gameplayTags ?? []).some(({ tagName }) => tagName === `${twinePeaks}.Difficulty05`));
// The tiles without a mission nearest to the hardest zone, taken out of the regions they are in; none if there are too few.
function takeFreeTiles(data, near, count) {
  const distance = (tile) => Math.min(...near.map((other) => Math.hypot(other.xCoordinate - tile.xCoordinate, other.yCoordinate - tile.yCoordinate)));
  const free = data.tiles.map((tile, index) => ({ tile, index })).filter(({ tile }) => tile.tileType === "NonMission")
    .sort((a, b) => distance(a.tile) - distance(b.tile) || a.index - b.index).slice(0, count).map(({ index }) => index);
  if (free.length < count) return [];
  for (const region of data.regions) region.tileIndices = region.tileIndices.filter((index) => !free.includes(index));
  return free;
}
const openTiles = (data, tiles, near) => tiles.forEach((index, place) => Object.assign(data.tiles[index], { tileType: "Normal",
  zoneTheme: near[place % near.length].zoneTheme, canBeMissionAlert: true, missionWeightOverrides: [], difficultyWeightOverrides: [],
  requirements: { commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 } }));

export function addMythicStormKing(data, world) {
  if (!isTwinePeaks(data)) return;
  if (!world.zoneThemes?.[hardTheme] || !world.difficulties?.[hardRow] || !world.difficulties?.[endgameRow] || !questPath(weeklyShowdown)) return;
  const hardest = hardestZone(data);
  const [row] = hardest?.missionData?.difficultyWeights ?? [];
  if (!row) return;
  const near = hardest.tileIndices.map((index) => data.tiles[index]);
  const free = takeFreeTiles(data, near, endgameTiles + 2);
  if (!free.length) return;
  const opensWith = { commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0, questDefinition: questPath("outpostquest_t4_l5") };
  const at = (rowName) => ({ ...row, difficultyInfo: { ...row.difficultyInfo, rowName } });
  const [first, weekly, ...zones] = free;
  openTiles(data, zones, near);
  for (const [index, questId] of [[first, firstTakedown], [weekly, weeklyShowdown]]) {
    Object.assign(data.tiles[index], { tileType: "AlwaysActive", zoneTheme: hardTheme, canBeMissionAlert: false,
      missionWeightOverrides: [{ missionGenerator: stormKingGenerator, weight: 1 }], difficultyWeightOverrides: [at(hardRow)],
      requirements: { commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0, activeQuestDefinition: questPath(questId) } });
  }
  data.regions.push({ displayName: "PvE_04_Endgame", regionTags: { gameplayTags: [] }, tileIndices: zones, requirements: opensWith,
    missionData: { ...structuredClone(hardest.missionData), difficultyWeights: [at(endgameRow)] } });
  data.regions.push({ displayName: "Mythic Storm King", regionTags: { gameplayTags: [] }, tileIndices: [first, weekly], requirements: structuredClone(opensWith),
    // The tiles host their missions themselves; a region without any available rolls none (world/theaters.js rollMissions).
    missionData: { missionWeights: [], difficultyWeights: [], numMissionsAvailable: 1, numMissionsToChange: 0, missionChangeFrequency: 0 } });
}

// Update v14.20's 160 power missions (tile difficulty 52), which its elder weekly quests ask for (profiles/weeklies.js). The data has their
// rows from 14.00 (Theater_Endgame_Zone6, and Theater_Endgame_Group_Zone6, "160 - 4 Players"); the wiki's Twine Peaks history dates them to
// 14.20. 🟡 Where Epic put them isn't recorded: a region like the 140 one, open once Twine Peaks' tenth Storm Shield Defense is done, which
// later guides name for the weekly quest too.
export const elderBuild = 14354056;
export const elderGate = "outpostquest_t4_l10";
const elderRow = "Theater_Endgame_Zone6";
const elderRegion = "PvE_04_Elder";
export const isElderRegion = (region) => region.displayName === elderRegion;

export function addElderZone(data, world) {
  if (Number(currentBuild()) < elderBuild || !isTwinePeaks(data) || !world.difficulties?.[elderRow] || !questPath(elderGate)) return;
  const hardest = hardestZone(data);
  const [row] = hardest?.missionData?.difficultyWeights ?? [];
  if (!row) return;
  const near = hardest.tileIndices.map((index) => data.tiles[index]);
  const zones = takeFreeTiles(data, near, endgameTiles);
  if (!zones.length) return;
  openTiles(data, zones, near);
  data.regions.push({ displayName: elderRegion, regionTags: { gameplayTags: [] }, tileIndices: zones,
    requirements: { commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0, questDefinition: questPath(elderGate) },
    missionData: { ...structuredClone(hardest.missionData), difficultyWeights: [{ ...row, difficultyInfo: { ...row.difficultyInfo, rowName: elderRow } }] } });
}

// The fight's tiles' own quest, which links to them (the objective is the fight's, not the mission's).
export const fightQuestOf = (tile) => [firstTakedown, weeklyShowdown].find((questId) => tile.requirements?.activeQuestDefinition
  && tile.requirements.activeQuestDefinition === questPath(questId));
