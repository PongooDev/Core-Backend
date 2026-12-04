import { season11Fortnitemares1 } from "../events/doortodarkness.js";
import { isEventActive } from "../events/events.js";
import { perBuild } from "../gamedata/read.js";
import { hexsylvaniaId, transylvania } from "./hexsylvania.js";
import { questPath } from "./quests.js";

// Hexsylvania as 11.01 (CL-9728272) opened it, the Haunted Hotel's (events/doortodarkness.js; the Fortnite Wiki's Haunted Hotel:
// "23 October 2019: Haunted Hotel and its mission are now playable in Hexsylvania"). 11.01 ships what it is made of:
// - Night 1 (MissionGen_Day1, Primary_Day1, tag Stat.Mission.Landmark.Hexsylvania.Day1: S11_Landmark_Quest_E1) on
//   BP_ZT_TRV_HauntedHotel (Zone_TRV_HForest_HauntedHotel);
// - Survive the Night (MissionGen_SurviveTheNight, MissionInfo_STN), which S11_Fetch_Quest_E2 to S11_Fetch_Quest_E7 "must be
//   completed during", on BP_ZT_TRV_SurviveTheNight (the same map, tag Stat.ZoneTheme.HauntedHotel);
// - The Door To Darkness (MissionGen_Day18257, tag Stat.Mission.Landmark.Hexsylvania.day18257: S11_Landmark_Quest_E8) on
//   BP_ZT_TRV_HauntedHotel_Aged (Zone_TRV_HForest_HauntedHotel_Aged);
// - the pin WM_PinHalloween.
// 11.10 (CL-9901083) has Survive the Night's zone theme as BP_ZT_TRV_HauntedHotel_Replay in its place (the same tags).
// No theater layout ships with the client, so the layout is Core's (🟡), as Hit the Road's (world/hittheroad.js): a column for
// each of its power levels that the main theaters have a solo row for (15 to 100), each with the three missions every day,
// and no quest opening a zone. It has 1.8's Hexsylvania's id, tag, socket and backpack, as the same theater; that one's own
// missions (Trap the Storm and the rest) come back with EventFlag.Fortnitemares, which 11.01 doesn't run.
const spooky = (name) => `/Game/World/ZoneThemes/Spooky/${name}.${name}_C`;
const generator = (path) => `/Game/World/MissionGens/${path}.${path.split("/").pop()}_C`;
export const hauntedHotelMissions = [
  { name: "Night 1", generator: generator("EventPrimaryMissions/MissionGen_Day1"), zoneTheme: spooky("BP_ZT_TRV_HauntedHotel"), quests: ["s11_landmark_quest_e1"] },
  { name: "Survive the Night", generator: generator("TRV/MissionGen_SurviveTheNight"), zoneTheme: spooky("BP_ZT_TRV_SurviveTheNight"),
    laterZoneTheme: spooky("BP_ZT_TRV_HauntedHotel_Replay"),
    quests: ["s11_fetch_quest_e2", "s11_destroy_quest_e3", "s11_gathercollect_quest_e4", "s11_fetch_quest_e5", "s11_destroy_quest_e6", "s11_fetch_quest_e7"] },
  { name: "The Door To Darkness", generator: generator("EventPrimaryMissions/MissionGen_Day18257"), zoneTheme: spooky("BP_ZT_TRV_HauntedHotel_Aged"), quests: ["s11_landmark_quest_e8"] }
];
export const hauntedHotelRows = ["Start_Zone5", "Normal_Zone3", "Normal_Zone5", "Hard_Zone3", "Hard_Zone5", "Nightmare_Zone3", "Nightmare_Zone5"].map((zone) => `Theater_${zone}`);

const pin = "/Game/Environments/WorldMap/Blueprints/WM_PinHalloween.WM_PinHalloween_C";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));

const zoneThemeOf = (mission, zoneThemes) => [mission.zoneTheme, mission.laterZoneTheme].find((path) => zoneThemes[path]);

const layout = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = read("world", {});
  if (!mapPins.includes(pin) || !hauntedHotelMissions.every((mission) => missionGenerators[mission.generator] && zoneThemeOf(mission, zoneThemes))) return null;
  const tiles = [];
  const fixedMissions = [];
  const regions = hauntedHotelRows.filter((rowName) => difficulties[rowName]).map((rowName, column) => ({
    displayName: `Haunted Hotel (${difficulties[rowName].recommendedRating}+)`,
    regionTags: { gameplayTags: [] },
    tileIndices: hauntedHotelMissions.map((mission, line) => {
      const tileIndex = tiles.push({
        tileType: "AlwaysActive", zoneTheme: zoneThemeOf(mission, zoneThemes), requirements: noRequirements(),
        linkedQuests: mission.quests.flatMap((questId) => (questPath(questId) ? [{ questDefinition: questPath(questId) }] : [])),
        xCoordinate: 1 + column, yCoordinate: 1 + line, missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: false,
        tileTags: { gameplayTags: [] }
      }) - 1;
      fixedMissions.push({ tileIndex, missionGenerator: mission.generator, missionDifficultyInfo: { dataTable: difficultyTable, rowName },
        tierGroupName: difficulties[rowName].lootTierGroup ?? "" });
      return tileIndex;
    }),
    requirements: noRequirements()
  }));
  if (!regions.length) return null;
  return {
    data: {
      displayName: everyLanguage("Hexsylvania"),
      uniqueId: hexsylvaniaId,
      theaterSlot: 0,
      bIsTestTheater: false,
      // The quest map callout's (Season11EQuestData EventCalloutDescription).
      description: everyLanguage("Brave a seven-night stay at Oakdirge Hollows, Stoneplancantwine's third most haunted hotel!"),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: { gameplayTags: [{ tagName: transylvania }] },
        theaterVisibilityRequirements: noRequirements(),
        requirements: noRequirements(),
        worldMapPinClass: pin,
        theaterImage: "/Game/UI/Icons/Icon-Halloween-DirectAcquisition/Icon-Halloween-DirectAcquisition.Icon-Halloween-DirectAcquisition",
        // Season11EQuestData's EventArrowColor.
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 0.540334, g: 0.212, b: 1, a: 1 }, colorUseRule: "UseColor_Specified" } },
        socket: "Survival_Mode",
        missionAlertRequirements: noRequirements()
      },
      tiles,
      regions
    },
    fixedMissions
  };
});

// The Haunted Hotel's Hexsylvania, when the requesting build runs The Door to Darkness and has its content (a fresh copy:
// world info hands out the theater's objects).
export function hauntedHotelTheater() {
  if (!isEventActive(season11Fortnitemares1)) return null;
  const made = layout();
  return made && structuredClone(made);
}
