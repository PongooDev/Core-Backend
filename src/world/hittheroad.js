import crypto from "node:crypto";
import { hitTheRoadFlag } from "../events/hittheroad.js";
import { isEventActive } from "../events/events.js";
import { frostniteTheaterSlot } from "../events/frostnite2018.js";
import { perBuild } from "../gamedata/read.js";

// Hit the Road's theater (10.00, CL-7704164; events/hittheroad.js, PongooDev/CoreV2#773). 10.00 ships what it is made of:
// - the mission, MissionGen_Mayday ("Hit the Road", "Protect the truck as you journey through the desert to play the Song
//   of the Summer": MissionInfo_Mayday, Mission_Mayday, tag Stat.Mission.Primary.Mayday);
// - its zones, World/ZoneThemes/Mayday: BP_ZT_Mayday ("Stonewood Tier"), _Plankerton1 and 2, _Canny1 and 2, _Twine1 and 2
//   and _Endgame ("Play "Hit the Road" at a difficulty corresponding to early Canny Valley" ...), each a zone of BP_ZT_Mayday
//   (Arid tile BP_Hex_Arid01, Stat.ZoneTheme.Desert);
// - its difficulties, GameDifficultyGrowthBounds' Theater_Mayday_*: Start_Zone5 (15 power), Normal_Zone3 and _Zone5 (28,
//   40), Hard_Zone3 and _Zone5 (58, 70), Nightmare_Zone3 and _Zone5 (88, 100) and Endgame_Zone5 (140), each its loot tier
//   group Mission_Select_Mayday_T01-T08, whose reward is the Hit the Road Rewards pack of that tier (ZCP_Mayday_T01-T08);
// - the quests' context: every Hit the Road stat row counts Stat.Theater.Mayday;
// - its pin, WM_PinMayday, and its quest map art (UI/Frontend/Campaign/EventCallOut/T-EventQuest-Mayday).
// No theater layout ships with the client, so the layout is Core's (🟡), as Frostnite's (world/frostnite.js): a row of the
// zones in difficulty order, each a region of one tile with its zone theme hosting its Hit the Road mission every day
// (the zone themes' names pair them: Stonewood Tier with Start, Plankerton 1 and 2 with Normal, Canny Valley with Hard,
// Twine Peaks 1 and 2 with Nightmare, Twine Peaks Tier 3 with Endgame). "Unlike previous events, Hit the Road uses Power
// Levels instead of Storm Shield Defense progress", so no quest opens a zone: every zone is open, its power level shown,
// and the party picks one. The globe's socket is Survive the Storm's (Survival_Mode, which 10.00 doesn't run), as
// Frostnite's. The wiki's "SW Canny Valley" location isn't a socket of WM_Globe's. Its world profile is Frostnite's own
// backpack, theater1 ("You start the trip without your gear or supplies"; events/frostnite2018.js frostniteTheaterSlot):
// a run's gear isn't the player's, and each run starts empty (services/mcp/commands/server.js). The theater is only in
// world info while the requesting build runs Hit the Road.
export const hitTheRoadTag = "Stat.Theater.Mayday";
export const hitTheRoadId = crypto.createHash("sha1").update("Core:HitTheRoad").digest("hex").slice(0, 32).toUpperCase();

const zoneTheme = (name) => `/Game/World/ZoneThemes/Mayday/${name}.${name}_C`;
export const hitTheRoadGenerator = "/Game/World/MissionGens/MissionGen_Mayday.MissionGen_Mayday_C";
const pin = "/Game/Environments/WorldMap/Blueprints/WM_PinMayday.WM_PinMayday_C";
const image = "/Game/UI/Frontend/Campaign/EventCallOut/T-EventQuest-Mayday.T-EventQuest-Mayday";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";

// Each difficulty row's zone theme.
export const hitTheRoadZones = {
  Theater_Mayday_Start_Zone5: zoneTheme("BP_ZT_Mayday"),
  Theater_Mayday_Normal_Zone3: zoneTheme("BP_ZT_Mayday_Plankerton1"),
  Theater_Mayday_Normal_Zone5: zoneTheme("BP_ZT_Mayday_Plankerton2"),
  Theater_Mayday_Hard_Zone3: zoneTheme("BP_ZT_Mayday_Canny1"),
  Theater_Mayday_Hard_Zone5: zoneTheme("BP_ZT_Mayday_Canny2"),
  Theater_Mayday_Nightmare_Zone3: zoneTheme("BP_ZT_Mayday_Twine1"),
  Theater_Mayday_Nightmare_Zone5: zoneTheme("BP_ZT_Mayday_Twine2"),
  Theater_Mayday_Endgame_Zone5: zoneTheme("BP_ZT_Mayday_Endgame")
};

const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));
const tagged = (tag) => ({ gameplayTags: tag ? [{ tagName: tag }] : [] });

const layout = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = read("world", {});
  if (!missionGenerators[hitTheRoadGenerator] || !mapPins.includes(pin)) return null;
  const zones = Object.entries(hitTheRoadZones)
    .filter(([rowName, theme]) => difficulties[rowName] && zoneThemes[theme])
    .map(([rowName, theme]) => ({ rowName, theme, row: difficulties[rowName] }))
    .sort((a, b) => (a.row.recommendedRating ?? 0) - (b.row.recommendedRating ?? 0));
  if (!zones.length) return null;

  const tiles = [];
  const fixedMissions = [];
  const regions = [];
  zones.forEach((zone, index) => {
    const tileIndex = tiles.push({
      tileType: "AlwaysActive", zoneTheme: zone.theme, requirements: noRequirements(), linkedQuests: [], xCoordinate: 1 + index, yCoordinate: 2,
      missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: false, tileTags: { gameplayTags: [] }
    }) - 1;
    fixedMissions.push({ tileIndex, missionGenerator: hitTheRoadGenerator, missionDifficultyInfo: { dataTable: difficultyTable, rowName: zone.rowName },
      tierGroupName: zone.row.lootTierGroup ?? "" });
    regions.push({ displayName: `${zoneThemes[zone.theme].name ?? "Hit the Road"} (${zone.row.recommendedRating}+)`, regionTags: tagged(null),
      tileIndices: [tileIndex], requirements: noRequirements() });
  });

  return {
    data: {
      displayName: everyLanguage("Hit the Road"),
      uniqueId: hitTheRoadId,
      theaterSlot: frostniteTheaterSlot,
      bIsTestTheater: false,
      // The quest map callout's (Season10AQuestData EventCalloutDescription).
      description: everyLanguage("Bring music to the masses in this summer adventure!"),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: tagged(hitTheRoadTag),
        theaterVisibilityRequirements: noRequirements(),
        requirements: noRequirements(),
        worldMapPinClass: pin,
        theaterImage: image,
        // Season10AQuestData's EventArrowColor.
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 0.290442, g: 1, b: 0.960188, a: 1 }, colorUseRule: "UseColor_Specified" } },
        socket: "Survival_Mode",
        missionAlertRequirements: noRequirements()
      },
      tiles,
      regions
    },
    fixedMissions
  };
});

// The Hit the Road theater, when the requesting build runs Hit the Road and has its content (a fresh copy: world info
// hands out the theater's objects).
export function hitTheRoadTheater() {
  if (!isEventActive(hitTheRoadFlag)) return null;
  const made = layout();
  return made ? structuredClone(made) : null;
}

export const isHitTheRoad = (theaterId) => theaterId === hitTheRoadId;

// A Hit the Road mission's reward: the Hit the Road Rewards pack of its difficulty's loot tier group
// (Mission_Select_Mayday_T0<n> -> ZCP_Mayday_T0<n>).
export function hitTheRoadReward(tierGroupName) {
  const tier = /^Mission_Select_Mayday_T(\d\d)$/.exec(tierGroupName ?? "");
  return tier ? { itemType: `CardPack:zcp_mayday_t${tier[1]}`, quantity: 1 } : undefined;
}
