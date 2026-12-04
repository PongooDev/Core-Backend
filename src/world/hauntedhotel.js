import { season11Fortnitemares1 } from "../events/doortodarkness.js";
import { season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4 } from "../events/hexsylvania2019.js";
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

// 11.10's (CL-9901083) Fortnitemares lines (events/hexsylvania2019.js) are played in the rest of Hexsylvania. SharedMissionLists'
// "Fortnitemares 2019" says where each quest's props spawn: Wolfy Business' and Match Maker's in a Stat.Theater.Transylvania
// theater outside a Stat.ZoneTheme.HauntedHotel zone, Bladey Acres' axes and marshmallow sticks (C1, C3) only in a
// Stat.ZoneTheme.SlasherCamp one and its others anywhere outside the hotel, none of them in a landmark mission. 11.10 ships the
// zones: the Haunted Forest's maps, The Swamps (BP_ZT_TRV_SW: the quests' "Best found in swamps") and Shady Acres
// (BP_ZT_TRV_SlasherCamp). So while one of the lines runs each power level gets a forest and a swamp tile, and while Bladey
// Acres does a Shady Acres one (🟡 the layout and the day's missions are Core's: 1.8's Hexsylvania missions, Trap the Storm only
// in the forest maps with both of its sites, world/hexsylvania.js).
const trapTheStorm = generator("TRV/MissionGen_TrapTheStorm");
const zoneGenerators = [generator("TRV/MissionGen_TRV_GateSingle"), generator("TRV/MissionGen_TRV_DestroyTheEncampments"),
  generator("MissionGen_EvacuateTheSurvivors_TRV")];
const anywhere = [...["fetch_quest_b1", "fetch_quest_b2", "gathercollect_quest_b3", "fetch_quest_b4", "fetch_quest_b5", "fetch_quest_b7"]
  .map((name) => [season11Fortnitemares2, `s11_${name}`]),
...["fetch_quest_c2", "fetch_quest_c4", "fetch_quest_c5", "fetch_quest_c6", "reactivekill_quest_c7"].map((name) => [season11Fortnitemares3, `s11_${name}`]),
...["gathercollect_quest_d1", "fetch_quest_d2", "fetch_quest_d3", "killcollect_quest_d6"].map((name) => [season11Fortnitemares4, `s11_${name}`])];
const inSwamps = [[season11Fortnitemares2, "s11_gathercollect_quest_b6"], ...["destroy_quest_d4", "gathercollect_quest_d5", "fetch_quest_d7"]
  .map((name) => [season11Fortnitemares4, `s11_${name}`])];
const inShadyAcres = [[season11Fortnitemares3, "s11_destroy_quest_c1"], [season11Fortnitemares3, "s11_gathercollect_quest_c3"]];
const lineFlags = [season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4];
export const hexsylvaniaZones = [
  { name: "Haunted Forest", zoneThemes: [spooky("BP_ZT_TRV_HF_Castle"), spooky("BP_ZT_TRV_HF_CastleB")], generators: [trapTheStorm, ...zoneGenerators],
    flags: lineFlags, quests: anywhere },
  { name: "The Swamps", zoneThemes: [spooky("BP_ZT_TRV_SW")], generators: zoneGenerators, flags: lineFlags, quests: [...anywhere, ...inSwamps] },
  { name: "Shady Acres", zoneThemes: [spooky("BP_ZT_TRV_SlasherCamp")], generators: zoneGenerators, flags: [season11Fortnitemares3], quests: [...anywhere, ...inShadyAcres] }
];

// Adds the zones' tiles to the layout's power levels, after the hotel's tiles (whose places keep their days' missions).
function addHexsylvaniaZones({ data, rows }, { missionGenerators = {}, zoneThemes = {} }) {
  const zones = hexsylvaniaZones.filter((zone) => zone.flags.some((flag) => isEventActive(flag)) && zone.zoneThemes.every((path) => zoneThemes[path])
    && zone.generators.every((path) => missionGenerators[path]));
  for (const [line, zone] of zones.entries()) {
    const linkedQuests = zone.quests.flatMap(([flag, questId]) => (isEventActive(flag) && questPath(questId) ? [{ questDefinition: questPath(questId) }] : []));
    data.regions.forEach((region, column) => {
      region.tileIndices.push(data.tiles.push({
        tileType: "AlwaysActive", zoneTheme: zone.zoneThemes[column % zone.zoneThemes.length], requirements: noRequirements(), linkedQuests: structuredClone(linkedQuests),
        xCoordinate: 1 + column, yCoordinate: 1 + hauntedHotelMissions.length + line,
        missionWeightOverrides: zone.generators.map((missionGenerator) => ({ missionGenerator, weight: 1 })),
        difficultyWeightOverrides: [{ difficultyInfo: { dataTable: difficultyTable, rowName: rows[column] }, weight: 1 }], canBeMissionAlert: true,
        tileTags: { gameplayTags: [] }
      }) - 1);
    });
  }
  // World info rolls the new tiles' missions a day (world/theaters.js rollMissions); the hotel's are fixed.
  if (zones.length) {
    for (const region of data.regions) {
      region.displayName = region.displayName.replace("Haunted Hotel", "Hexsylvania");
      region.missionData = { missionWeights: [], difficultyWeights: [], numMissionsAvailable: zones.length, numMissionsToChange: zones.length, missionChangeFrequency: 0.5 };
    }
  }
}

const pin = "/Game/Environments/WorldMap/Blueprints/WM_PinHalloween.WM_PinHalloween_C";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));

const zoneThemeOf = (mission, zoneThemes) => [mission.zoneTheme, mission.laterZoneTheme].find((path) => zoneThemes[path]);

const layout = perBuild((read) => {
  const world = read("world", {});
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = world;
  if (!mapPins.includes(pin) || !hauntedHotelMissions.every((mission) => missionGenerators[mission.generator] && zoneThemeOf(mission, zoneThemes))) return null;
  const tiles = [];
  const fixedMissions = [];
  const rows = hauntedHotelRows.filter((rowName) => difficulties[rowName]);
  const regions = rows.map((rowName, column) => ({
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
    world,
    rows,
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

// Hexsylvania, when the requesting build runs The Door to Darkness or one of 11.10's lines and has their content (a fresh copy:
// world info hands out the theater's objects). Without The Door to Darkness its missions aren't there.
export function hauntedHotelTheater() {
  const hotel = isEventActive(season11Fortnitemares1);
  if (!hotel && !lineFlags.some((flag) => isEventActive(flag))) return null;
  const made = layout();
  if (!made) return null;
  const { world, rows } = made;
  const { data, fixedMissions } = structuredClone({ data: made.data, fixedMissions: made.fixedMissions });
  if (!hotel) {
    data.tiles = [];
    for (const region of data.regions) region.tileIndices = [];
  }
  addHexsylvaniaZones({ data, rows }, world);
  return { data, fixedMissions: hotel ? fixedMissions : [] };
}
