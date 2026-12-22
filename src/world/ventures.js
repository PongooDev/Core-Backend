import crypto from "node:crypto";
import { venturesFlag, venturesTheaterSlot, venturesUnlockQuest } from "../events/ventures.js";
import { isEventActive } from "../events/events.js";
import { getItem } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { questPath } from "./quests.js";

// Ventures' theater (13.30, events/ventures.js). What makes a theater a Venture is its slot: 13.30's UFortGlobals::IsInPhoenixZone
// (0x241BC80) and AFortTheaterMapTile::IsTileInPhoenixTheater (0x2AB9A80) are TheaterSlot 2 with FortRuntimeOptions'
// bEnablePhoenix (on by default), and the zone then takes the player's FORT stats from the Stat:*_phoenix items and its backpack
// from the slot's world profile, theater2. The season's tag is the context of every one of its quests' stat rows.
// The layout doesn't ship. The id and the thirteen difficulties are Epic's, as the Aerial-Launcher project read them from the live
// service in later seasons; which tile has what is Core's (🟡): a region a difficulty, its solo missions and one for four players.
export const venturesTag = "Stat.Theater.Phoenix.RoadTrip";
export const venturesId = "25D86CC64F0F3EE1831CFD9B2DF6D68C";
export const isVentures = (theaterId) => theaterId === venturesId;

const zoneTheme = "/Game/World/ZoneThemes/ZT_Arid/BP_ZT_Desert.BP_ZT_Desert_C";
const pin = "/Game/Environments/WorldMap/Blueprints/WM_PinDesert.WM_PinDesert_C";
const image = "/Game/UI/Foundation/Textures/LoadingScreens/Zones/Arid/T_Arid_Desert.T_Arid_Desert";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const zones = [2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25].map((zone) => String(zone).padStart(2, "0"));
const soloMissions = 4;

// The solo missions by the difficulty they start at, which is the season's own quests' (PhoenixSeasonal_Mission_01 to 12: "Retrieve
// the Data or Ride the Lightning in a 5+ zone" ... "Fight Category 4 Storm in a 46+ zone").
const soloGenerators = [
  [0, "MissionGen_1Gate"], [0, "MissionGen_RetrieveTheData"], [0, "MissionGen_LaunchTheBalloon"],
  [10, "MissionGen_EliminateAndCollect"], [10, "MissionGen_DestroyTheEncampments"],
  [14, "MissionGen_BuildtheRadarGrid"], [14, "MissionGen_Resupply"],
  [22, "MissionGen_T2_2Gates"], [26, "MissionGen_T2_EtShelter"], [26, "MissionGen_T2_EtSurvivors"],
  [30, "MissionGen_T2_DtB"], [30, "MissionGen_T2_RtS"], [38, "MissionGen_T2_3Gates"], [46, "MissionGen_T2_4Gates"]
];
const groupGenerators = [
  [0, "MissionGen_1Gate_Group"], [5, "MissionGen_RetrieveTheData_Group"], [5, "MissionGen_RideTheLightning_Group"],
  [22, "MissionGen_2Gates_Group"], [26, "MissionGen_EtShelter_Group"], [30, "MissionGen_DtB_Group"], [30, "MissionGen_RtS_Group"],
  [38, "MissionGen_3Gates_Group"], [42, "MissionGen_4Gates_Group"]
];
// The Rage Meter, the season's modifier in every one of its missions (the Homebase Status Report of 21 July 2020), as the mission's
// own: the zone registers its details' ZoneModifiers (services/fortnite/world.js).
const seasonModifiers = ["GameplayModifier:gm_phoenix_ragemeter"];

const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));
const tagged = (tag) => ({ gameplayTags: tag ? [{ tagName: tag }] : [] });
const roll = (seed) => crypto.createHash("sha1").update(seed).digest().readUInt32BE(0);
const shuffled = (list, seed) => [...list].sort((a, b) => roll(`${seed}:${a}`) - roll(`${seed}:${b}`));

const content = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {} } = read("world", {});
  if (!zoneThemes[zoneTheme]) return null;
  const pathOf = new Map(Object.keys(missionGenerators).map((path) => [path.split(".").pop().replace(/_C$/, ""), path]));
  const known = (list) => list.flatMap(([from, name]) => (pathOf.has(name) ? [{ from, path: pathOf.get(name) }] : []));
  return { solo: known(soloGenerators), group: known(groupGenerators),
    zones: zones.filter((zone) => difficulties[`Theater_Phoenix_Zone${zone}`]).map((zone) => ({ zone, row: difficulties[`Theater_Phoenix_Zone${zone}`],
      groupRow: difficulties[`Theater_Phoenix_Group_Zone${zone}`] })) };
});

// A zone's missions of the day. Each difficulty shows as many kinds as it has tiles, and the kind that only the highest have
// (Category 4) is always there from its difficulty on, so the season's last mission quest can be played every day.
function kindsOf(list, difficulty, count, seed) {
  const open = list.filter(({ from }) => difficulty >= from);
  const last = open.filter(({ from }) => from >= 46).map(({ path }) => path);
  return [...new Set([...last, ...shuffled(open.map(({ path }) => path), seed)])].slice(0, count);
}

export function venturesTheater(now = new Date()) {
  if (!isEventActive(venturesFlag)) return null;
  const made = content();
  if (!made?.zones.length || !made.solo.length) return null;
  const day = now.toISOString().slice(0, 10);
  const modifiers = seasonModifiers.filter((templateId) => getItem(templateId));
  const tiles = [];
  const fixedMissions = [];
  const regions = made.zones.map(({ zone, row, groupRow }, index) => {
    const seed = `${venturesId}:${day}:${zone}`;
    const missions = [
      ...kindsOf(made.solo, row.difficulty, soloMissions, seed).map((path) => ({ path, rowName: `Theater_Phoenix_Zone${zone}`, tierGroupName: row.lootTierGroup })),
      ...(groupRow ? kindsOf(made.group, groupRow.difficulty, 1, `${seed}:group`) : []).map((path) => (
        { path, rowName: `Theater_Phoenix_Group_Zone${zone}`, tierGroupName: groupRow.lootTierGroup }))
    ];
    const tileIndices = missions.map(({ path, rowName, tierGroupName }, column) => {
      const tileIndex = tiles.push({
        tileType: "AlwaysActive", zoneTheme, requirements: noRequirements(), linkedQuests: [], xCoordinate: 1 + column, yCoordinate: 1 + index,
        missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: true, tileTags: tagged(null)
      }) - 1;
      fixedMissions.push({ tileIndex, missionGenerator: path, missionDifficultyInfo: { dataTable: difficultyTable, rowName },
        tierGroupName: tierGroupName ?? "", modifiers });
      return tileIndex;
    });
    return { displayName: `Blasted Badlands (${row.recommendedRating}+)`, regionTags: tagged(null), tileIndices, requirements: noRequirements() };
  });
  const unlock = questPath(venturesUnlockQuest);
  return {
    data: {
      displayName: everyLanguage("Blasted Badlands"),
      uniqueId: venturesId,
      theaterSlot: venturesTheaterSlot,
      bIsTestTheater: false,
      description: everyLanguage("A new Venture begins! Level up and earn rewards in this seasonal zone."),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: tagged(venturesTag),
        theaterVisibilityRequirements: noRequirements(),
        requirements: { ...noRequirements(), ...(unlock && { questDefinition: unlock }) },
        worldMapPinClass: pin,
        theaterImage: image,
        // PhoenixDisplayInfo_RoadTrip's colour.
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 0.124772, g: 0.371238, b: 0.313989, a: 1 }, colorUseRule: "UseColor_Specified" } },
        // WM_Globe's own socket for it.
        socket: "PvE_Phoenix",
        missionAlertRequirements: noRequirements()
      },
      tiles,
      regions
    },
    fixedMissions
  };
}

// The mission's tier, 1 to 25, by its difficulty row (the loot tier group has it only from 13.30's data on).
export const ventureTier = (rowName) => Number(/^Theater_Phoenix_(?:Group_)?Zone(\d\d)$/.exec(rowName ?? "")?.[1] ?? 0);
const isGroup = (rowName) => /_Group_/.test(rowName ?? "");
export const ventureXpPack = (tier) => `CardPack:zcp_phoenixxp_t${String(tier).padStart(2, "0")}`;

// A mission's rewards: its tier's "Seasonal XP" pack (ZCP_PhoenixXP_T01 to T25) and one other of the zone reward packs by the
// mission's seed; a group mission's double, as the main theaters'. 🟡 Epic's loot tier groups Mission_Select_Phoenix_T<nn> ship
// in no table: the second pack is Core's.
export function ventureRewards(seed, rowName) {
  const tier = ventureTier(rowName);
  if (!tier) return [];
  const zone = Math.min(Math.ceil(tier / 6), 4);
  const xpTier = String(Math.min(tier, 20)).padStart(2, "0");
  const level = ["low", "low", "medium", "high"][zone - 1];
  const others = [`CardPack:zcp_reagent_alteration_generic_${level}`, `CardPack:zcp_reagent_c_t0${zone}_${level}`, `CardPack:zcp_eventscaling_t${xpTier}`,
    `CardPack:zcp_heroxp_t${xpTier}`, `CardPack:zcp_schematicxp_t${xpTier}`, `CardPack:zcp_personnelxp_t${xpTier}`].filter((templateId) => getItem(templateId));
  const quantity = isGroup(rowName) ? 2 : 1;
  return [ventureXpPack(tier), ...(others.length ? [others[roll(`${seed}:venture`) % others.length]] : [])]
    .filter((templateId) => getItem(templateId)).map((itemType) => ({ itemType, quantity }));
}

// The alerts' categories (MissionAlertCategories' Storm_Phoenix_* and MegaAlertCategory_Phoenix; gamedata/world.js has their rows):
// one a zone, a Mega Alert on each group mission. Below difficulty 10 the novice storm. 🟡 How many Epic placed isn't recorded.
export const ventureMegaAlert = "MegaAlertCategory_Phoenix";
const stormAlerts = ["Storm_Phoenix_FireActive", "Storm_Phoenix_IceActive", "Storm_Phoenix_LightningActive", "Storm_Phoenix_MinibossActive"];
export const ventureAlertCategory = (difficulty, seed) => (difficulty < 10 ? "Storm_Phoenix_NoviceActive" : stormAlerts[roll(`${seed}:category`) % stormAlerts.length]);

// An alert's rewards: the mission tier's Seasonal XP pack (the report: Venture XP comes from missions, alerts and quests), and a
// Mega Alert's three.
export function ventureAlertRewards(rowName, category) {
  const pack = ventureXpPack(ventureTier(rowName));
  return getItem(pack) ? [[pack, category === ventureMegaAlert ? 3 : 1]] : [];
}
