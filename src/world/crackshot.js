import crypto from "node:crypto";
import { season11WinterFest1, season11WinterFest2 } from "../events/hollyjollyransom.js";
import { isEventActive } from "../events/events.js";
import { perBuild } from "../gamedata/read.js";
import { questPath } from "./quests.js";

// Crackshot's Neighborhood, where 11.30's (CL-10708866) Holly Jolly Ransom is played (events/hollyjollyransom.js). 11.30 ships what
// it is made of:
// - the landmark, MissionGen_Kidnapped (Missions/Primary/EventLandmarks/Season11/Kidnapped/Primary_Kidnapped, tag
//   Stat.Mission.Primary.Landmark.Winterfest.Crackshot): S11_Landmark_Quest_F1, "Investigate Crackshot's kidnapping", which
//   requires the primary mission's completion;
// - Protect the Presents, MissionGen_ProtectThePresents (Primary_ProtectThePresents), in which the rest of the line "must be" or "is
//   best completed" (the quests' hints, the Fortnite Wiki's Holly Jolly Ransom);
// - their zones, ZoneThemes/Landmarks/WinterLandmark2019, all "Crackshot's Neighborhood" (Maps/Zones/Events/Winter2019/
//   Zone_Holiday_2019, BP_Hex_TheForestWinter): BP_ZT_Winter_* for the landmark and BP_ZT_ProtectThePresents_* (tag
//   Stat.ZoneTheme.WinterZone2019) for Protect the Presents, each named by its difficulty (Stonewood_0 "Early Stonewood Difficulty",
//   Stonewood_1, Plankerton1 and 2, Canny1 and 2, Twine1 and 2, Endgame), the Mayday zones' names (world/hittheroad.js);
// - the pin WM_PinHoliday.
// While Season's Hauntings runs too, its Merry Hell Maze (MissionGen_MerryHellMaze, S11_Landmark_Quest_G6: "Build a maze for Willow to
// haunt in Crackshot's Neighborhood") is a third mission of each zone, 🟡 in the landmark's zones: the data names no zone for it.
// No theater layout ships with the client, so the layout is Core's (🟡), as the Haunted Hotel's (world/hauntedhotel.js): a column for
// each zone, at the main theaters' row of its difficulty (🟡 Stonewood_0 at Start_Zone3, then the Hit the Road pairing: Start_Zone5,
// Normal, Hard and Nightmare Zone3/Zone5, Endgame_Zone5), each with its missions every day, no quest opening a zone. The missions'
// rewards are those rows' own. The player's own backpack (theater slot 0): the notes say nothing of starting without gear. The
// globe's socket is a free one (PvP_01): Survival_Mode and Survival_Mode_2 are Hexsylvania's and the Storm King's, PvP_02 the
// Dungeons'. The theater is only in world info while the requesting build serves Holly Jolly Ransom.
export const crackshotId = crypto.createHash("sha1").update("Core:CrackshotsNeighborhood").digest("hex").slice(0, 32).toUpperCase();

const zoneTheme = (name) => `/Game/World/ZoneThemes/Landmarks/WinterLandmark2019/${name}.${name}_C`;
const generator = (name) => `/Game/World/MissionGens/EventPrimaryMissions/${name}.${name}_C`;
export const kidnappedGenerator = generator("MissionGen_Kidnapped");
export const protectThePresentsGenerator = generator("MissionGen_ProtectThePresents");
export const merryHellMazeGenerator = generator("MissionGen_MerryHellMaze");
const pin = "/Game/Environments/WorldMap/Blueprints/WM_PinHoliday.WM_PinHoliday_C";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";

// Each zone's difficulty row and its two zone themes' names.
export const crackshotZones = [
  ["Theater_Start_Zone3", "Stonewood_0"], ["Theater_Start_Zone5", "Stonewood_1"], ["Theater_Normal_Zone3", "Plankerton1"],
  ["Theater_Normal_Zone5", "Plankerton2"], ["Theater_Hard_Zone3", "Canny1"], ["Theater_Hard_Zone5", "Canny2"],
  ["Theater_Nightmare_Zone3", "Twine1"], ["Theater_Nightmare_Zone5", "Twine2"], ["Theater_Endgame_Zone5", "Endgame"]
].map(([rowName, name]) => ({ rowName, landmark: zoneTheme(`BP_ZT_Winter_${name}`), presents: zoneTheme(`BP_ZT_ProtectThePresents_${name}`) }));
const lineQuests = ["s11_reactivekill_quest_f2", "s11_fetch_quest_f3", "s11_gathercollect_quest_f4", "s11_fetch_quest_f5", "s11_gathercollect_quest_f6",
  "s11_fetch_quest_f7", "s11_custom_quest_f0", "s11_destroy_quest_f0", "s11_gathercollect_quest_f0", "s11_reactivekill_quest_f0", "s11_fetch_quest_fkey",
  "s11_fetch_quest_fgift"];
const missions = (zone, withMaze) => [
  { generator: kidnappedGenerator, zoneTheme: zone.landmark, quests: ["s11_landmark_quest_f1"] },
  { generator: protectThePresentsGenerator, zoneTheme: zone.presents, quests: lineQuests },
  ...(withMaze ? [{ generator: merryHellMazeGenerator, zoneTheme: zone.landmark, quests: ["s11_landmark_quest_g6"] }] : [])
];

const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));

const layoutWith = (withMaze) => perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = read("world", {});
  if (!mapPins.includes(pin) || !missionGenerators[kidnappedGenerator] || !missionGenerators[protectThePresentsGenerator]
    || (withMaze && !missionGenerators[merryHellMazeGenerator])) return null;
  const zones = crackshotZones.filter((zone) => difficulties[zone.rowName] && zoneThemes[zone.landmark] && zoneThemes[zone.presents]);
  if (!zones.length) return null;
  const tiles = [];
  const fixedMissions = [];
  const regions = zones.map((zone, column) => {
    const row = difficulties[zone.rowName];
    return {
      displayName: `Crackshot's Neighborhood (${row.recommendedRating}+)`,
      regionTags: { gameplayTags: [] },
      tileIndices: missions(zone, withMaze).map((mission, line) => {
        const tileIndex = tiles.push({
          tileType: "AlwaysActive", zoneTheme: mission.zoneTheme, requirements: noRequirements(),
          linkedQuests: mission.quests.flatMap((questId) => (questPath(questId) ? [{ questDefinition: questPath(questId) }] : [])),
          xCoordinate: 1 + column, yCoordinate: 1 + line, missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: false,
          tileTags: { gameplayTags: [] }
        }) - 1;
        fixedMissions.push({ tileIndex, missionGenerator: mission.generator, missionDifficultyInfo: { dataTable: difficultyTable, rowName: zone.rowName },
          tierGroupName: row.lootTierGroup ?? "" });
        return tileIndex;
      }),
      requirements: noRequirements()
    };
  });
  return {
    data: {
      displayName: everyLanguage("Crackshot's Neighborhood"),
      uniqueId: crackshotId,
      theaterSlot: 0,
      bIsTestTheater: false,
      // The quest map callout's (Season11FQuestData EventCalloutDescription).
      description: everyLanguage("It's that time of year again! Time to decorate trees, sing holiday songs, and... resolve hostage situations?"),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: { gameplayTags: [] },
        theaterVisibilityRequirements: noRequirements(),
        requirements: noRequirements(),
        worldMapPinClass: pin,
        // The callout's art (as Hit the Road's T-EventQuest-Mayday).
        theaterImage: "/Game/UI/Frontend/Campaign/EventCallOut/T-EventQuest-MerryRansom.T-EventQuest-MerryRansom",
        // Season11FQuestData's EventArrowColor.
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 0.7392, g: 0.88, b: 0.750933, a: 1 }, colorUseRule: "UseColor_Specified" } },
        socket: "PvP_01",
        missionAlertRequirements: noRequirements()
      },
      tiles,
      regions
    },
    fixedMissions
  };
});
const layout = layoutWith(false);
const layoutWithMaze = layoutWith(true);

// Crackshot's Neighborhood, when the requesting build serves Holly Jolly Ransom and has its content (a fresh copy: world info hands
// out the theater's objects).
export function crackshotTheater() {
  if (!isEventActive(season11WinterFest1)) return null;
  const made = (isEventActive(season11WinterFest2) ? layoutWithMaze() : null) ?? layout();
  return made ? structuredClone(made) : null;
}

export const isCrackshot = (theaterId) => theaterId === crackshotId;
