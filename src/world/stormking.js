import crypto from "node:crypto";
import { stormKingDaily, stormKingLandmark } from "../events/hexsylvania2019.js";
import { isEventActive } from "../events/events.js";
import { perBuild } from "../gamedata/read.js";
import { difficultyOf, missionMeets, missionObjectives, questPath } from "./quests.js";

// The Storm King's training encounters (11.10, CL-9901083): Update v11.10's "Storm King breaks out of Canny Valley! He's back..
// And in training", the quest map's KING OF MONSTERS callout (events/hexsylvania2019.js). 11.10 ships what they are made of:
// - the mission, MissionGen_DUDEBRO (DUDEBRO, Mission_DUDEBRO, tag Stat.Mission.Primary.Landmark.BossFight), the campaign's fight;
//   its GetConfigDataTagForTheater sets the fight by the zone's difficulty (from 11 Plankerton, 21 Canny Valley, 31 Twine Peaks,
//   50 the Mythic one), not by the theater;
// - its difficulties, GameDifficultyGrowthBounds' Theater_Dudebro_Landmark_*: ten rows, 19 to 116 power, "4 Players", matched by
//   the party's power as the other events' rows (RatingsEnforcement IgnoreParty; none for Stonewood or the Mythic fight);
// - its zones, ZT_DUDEBRO's BP_ZT_DUDEBRO_Landmark_Grasslands, _Lakeside, _Desert and _Portal ("Storm King", all on
//   Zone_DUDEBRO_Lake, differing in their map tile);
// - its pin, WM_Pin_Stormking, new in 11.10: a pin is a theater's (FFortTheaterRuntimeData WorldMapPinClass), so the encounters
//   are a theater of their own on the world map.
// No theater layout ships with the client, so the layout is Core's (🟡), as Hit the Road's (world/hittheroad.js): a tile for
// each difficulty with its mission every day, open to everyone, the map tiles in the rows' order (Grasslands and Lakeside
// Plankerton's, Desert Canny Valley's, Portal Twine Peaks'). The players keep their own backpack.
export const stormKingId = crypto.createHash("sha1").update("Core:StormKing").digest("hex").slice(0, 32).toUpperCase();
export const stormKingGenerator = "/Game/World/MissionGens/TestMissionGens/MissionGen_DUDEBRO.MissionGen_DUDEBRO_C";
const rowPrefix = "Theater_Dudebro_Landmark_";
const landmark = (name) => `/Game/World/ZoneThemes/ZT_DUDEBRO/BP_ZT_DUDEBRO_Landmark_${name}.BP_ZT_DUDEBRO_Landmark_${name}_C`;
const themeOf = (rowName) => landmark(/_Nightmare_/.test(rowName) ? "Portal" : /_Hard_/.test(rowName) ? "Desert" : /_Normal_Zone1$/.test(rowName) ? "Grasslands" : "Lakeside");
const pin = "/Game/Environments/WorldMap/Blueprints/WM_Pin_Stormking.WM_Pin_Stormking_C";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));

// The quests a Storm King mission of a difficulty does: the daily one, and Canny Valley's own fight (from difficulty 30), which
// the campaign's layouts have no tile for (world/landmarks.js).
const questsOf = (rowName) => [stormKingDaily, "cannyvalley_landmark_bossfight"]
  .filter((questId) => missionObjectives(questId).some((objective) => missionMeets(objective, stormKingGenerator, rowName)))
  .flatMap((questId) => (questPath(questId) ? [{ questDefinition: questPath(questId) }] : []));

const layout = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = read("world", {});
  if (!missionGenerators[stormKingGenerator] || !mapPins.includes(pin)) return null;
  const rows = Object.keys(difficulties).filter((rowName) => rowName.startsWith(rowPrefix) && difficulties[rowName] && zoneThemes[themeOf(rowName)])
    .sort((a, b) => difficultyOf(a) - difficultyOf(b));
  if (!rows.length) return null;
  return {
    data: {
      displayName: everyLanguage("Storm King"),
      uniqueId: stormKingId,
      theaterSlot: 0,
      bIsTestTheater: false,
      // The zones' ZoneDescription.
      description: everyLanguage("Face the King of Monsters in the ultimate battle"),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: { gameplayTags: [] },
        theaterVisibilityRequirements: noRequirements(),
        requirements: noRequirements(),
        worldMapPinClass: pin,
        theaterImage: "/Game/UI/Frontend/Campaign/EventCallOut/T-EventQuest-StormKing.T-EventQuest-StormKing",
        // Season11StormKingQuestData's EventArrowColor.
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 1, g: 0.616665, b: 0.957103, a: 1 }, colorUseRule: "UseColor_Specified" } },
        // WM_Globe's other free event socket: Hexsylvania has Survival_Mode.
        socket: "Survival_Mode_2",
        missionAlertRequirements: noRequirements()
      },
      tiles: rows.map((rowName, index) => ({
        tileType: "AlwaysActive", zoneTheme: themeOf(rowName), requirements: noRequirements(), linkedQuests: questsOf(rowName),
        xCoordinate: 1 + index, yCoordinate: 2, missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: false,
        tileTags: { gameplayTags: [] }
      })),
      regions: rows.map((rowName, index) => ({
        displayName: `Storm King (${difficulties[rowName].recommendedRating}+)`, regionTags: { gameplayTags: [] }, tileIndices: [index], requirements: noRequirements()
      }))
    },
    fixedMissions: rows.map((rowName, tileIndex) => ({ tileIndex, missionGenerator: stormKingGenerator,
      missionDifficultyInfo: { dataTable: difficultyTable, rowName }, tierGroupName: difficulties[rowName].lootTierGroup ?? "" }))
  };
});

// The theater, while the requesting build runs the Storm King's encounters and has their content (a fresh copy: world info
// hands out the theater's objects).
export function stormKingTheater() {
  if (!isEventActive(stormKingLandmark)) return null;
  const made = layout();
  return made && structuredClone(made);
}

export const isStormKing = (theaterId) => theaterId === stormKingId;
