import crypto from "node:crypto";
import { isDoorToDarkness2020 } from "../events/doortodarkness.js";
import { venturesSeasonNow, venturesTheaterSlot, venturesUnlockQuest } from "../events/ventures.js";
import { getItem } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { hauntedHotelMissions } from "./hauntedhotel.js";
import { questPath } from "./quests.js";

// Ventures' theater (13.30, events/ventures.js). What makes a theater a Venture is its slot: 13.30's UFortGlobals::IsInPhoenixZone
// (0x241BC80) and AFortTheaterMapTile::IsTileInPhoenixTheater (0x2AB9A80) are TheaterSlot 2 with FortRuntimeOptions'
// bEnablePhoenix (on by default), and the zone then takes the player's FORT stats from the Stat:*_phoenix items and its backpack
// from the slot's world profile, theater2. The season's tag is the context of every one of its quests' stat rows.
// The layout doesn't ship. The id and the thirteen difficulties are Epic's, as the Aerial-Launcher project read them from the live
// service in later seasons; which tile has what is Core's (🟡): a region a difficulty, its solo missions and one for four players.
export const venturesId = "25D86CC64F0F3EE1831CFD9B2DF6D68C";
export const isVentures = (theaterId) => theaterId === venturesId;

const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const zones = [2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25].map((zone) => String(zone).padStart(2, "0"));
const soloMissions = 4;

// Blasted Badlands' solo missions by the difficulty they start at, which is the season's own quests' (PhoenixSeasonal_Mission_01 to 12: "Retrieve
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

// Hexsylvania's (14.10). Its season quests (Fall_Seasonal_Mission_01 to 12) ask for the same missions a step later and for Survive the Night
// (34+); that one and Trap the Storm are the season's own. daily: the lowest zone of that difficulty or more always has the mission, so each
// quest can be played every day in the zone it names.
const spooky = (name) => `/Game/World/ZoneThemes/Spooky/${name}.${name}_C`;
const forests = [spooky("BP_ZT_TRV_HF"), spooky("BP_ZT_TRV_HF_Castle"), spooky("BP_ZT_TRV_HF_CastleB")];
// Trap the Storm needs a castle and a mansion, which the first forest hasn't (world/hexsylvania.js trapThemes).
const trapForests = forests.slice(1);
// The garden gnomes of Lars' fourth and ninth quests (Fall_Seasonal_Locating_04, _09) are only in The Swamps' tiles.
const swamps = spooky("BP_ZT_TRV_SW");
const hexsylvaniaSolo = [
  { from: 0, name: "MissionGen_1Gate", daily: 0 }, { from: 0, name: "MissionGen_TrapTheStorm", daily: 0, themes: trapForests },
  { from: 0, name: "MissionGen_RetrieveTheData", daily: 10 }, { from: 0, name: "MissionGen_LaunchTheBalloon", daily: 10 },
  { from: 10, name: "MissionGen_EliminateAndCollect", daily: 14 }, { from: 10, name: "MissionGen_DestroyTheEncampments", daily: 14 },
  { from: 14, name: "MissionGen_BuildtheRadarGrid", daily: 22 }, { from: 14, name: "MissionGen_Resupply", daily: 22 },
  { from: 22, name: "MissionGen_T2_2Gates", daily: 26 }, { from: 26, name: "MissionGen_T2_EtShelter", daily: 30 },
  { from: 26, name: "MissionGen_T2_EtSurvivors", daily: 30 }, { from: 30, name: "MissionGen_T2_DtB" }, { from: 30, name: "MissionGen_T2_RtS" },
  { from: 34, name: "MissionGen_SurviveTheNight", daily: 34, themes: [spooky("BP_ZT_TRV_HauntedHotel_Replay")] },
  { from: 38, name: "MissionGen_T2_3Gates", daily: 38 }, { from: 46, name: "MissionGen_T2_4Gates", daily: 46 }
];
// The Fortnitemares quest line's first two missions, Explore the Mist on its own map and the Trap the Storm that teaches it: beside the
// lowest zone's others, every day.
const hexsylvaniaFirst = [
  { from: 0, name: "MissionGen_TRV_Landmark", themes: [spooky("BP_ZT_TRV_HF_Intro")] },
  { from: 0, name: "MissionGen_1stTrapTheStorm", themes: [trapForests[0]] }
];
// 14.20's The Door to Darkness (events/doortodarkness.js): Night 1, Survive the Night and The Door To Darkness, 🟡 beside them in the lowest
// zone, as the hotel is of 11.01's Hexsylvania, whose pin 14.20's paks no longer have (WM_PinHalloween). SharedMissionLists' "Fortnitemares
// 2019" puts nights 2 to 7 in any theater's Stat.ZoneTheme.HauntedHotel zone but a landmark mission's, and the first and last count by
// their mission's own tag. The season's Survive the Night (34+) serves the nights as well.
const doorToDarknessMissions = hauntedHotelMissions.map(({ generator, zoneTheme, laterZoneTheme, quests }) => (
  { from: 0, name: generator.split(".").pop().replace(/_C$/, ""), themes: [zoneTheme, laterZoneTheme].filter(Boolean), quests }));
const hexsylvaniaGroup = groupGenerators.map(([from, name]) => ({ from, name, ...(name === "MissionGen_4Gates_Group" && { daily: 42 }) }));
// Winterfest's (14.60). Winter_Seasonal_Mission_01 to 12 ask for Hexsylvania's missions at the same difficulties, with Deliver the Bomb (34+) in the
// place of Survive the Night.
const winterfestSolo = [...hexsylvaniaSolo.filter(({ themes, name }) => !themes && name !== "MissionGen_T2_DtB"),
  { from: 30, name: "MissionGen_T2_DtB", daily: 34 }];

// Each season's theater, by its name (events/ventures.js). color is its PhoenixDisplayInfo's; modifiers are its own in every one of its
// missions, as the mission's own: the zone registers its details' ZoneModifiers (services/fortnite/world.js).
const seasonTheaters = {
  RoadTrip: {
    tag: "Stat.Theater.Phoenix.RoadTrip",
    title: "Blasted Badlands",
    description: "A new Venture begins! Level up and earn rewards in this seasonal zone.",
    pin: "/Game/Environments/WorldMap/Blueprints/WM_PinDesert.WM_PinDesert_C",
    image: "/Game/UI/Foundation/Textures/LoadingScreens/Zones/Arid/T_Arid_Desert.T_Arid_Desert",
    color: { r: 0.124772, g: 0.371238, b: 0.313989, a: 1 },
    themes: ["/Game/World/ZoneThemes/ZT_Arid/BP_ZT_Desert.BP_ZT_Desert_C"],
    // The Rage Meter (the Homebase Status Report of 21 July 2020).
    modifiers: ["GameplayModifier:gm_phoenix_ragemeter"],
    // The kind that only the highest have (Category 4) is always there from its difficulty on, so the season's last mission quest can be
    // played every day.
    solo: soloGenerators.map(([from, name]) => ({ from, name, always: from >= 46 })),
    group: groupGenerators.map(([from, name]) => ({ from, name })),
    first: []
  },
  Fortnitemares: {
    tag: "Stat.Theater.Phoenix.Fortnitemares",
    title: "Hexsylvania",
    // Phoenix_HexsylvaniaQuestData's callout.
    description: "Brave the haunted Hexsylvanian wilds in the spookiest Venture yet",
    pin: "/Game/Environments/WorldMap/Blueprints/WM_PinHexsylvania.WM_PinHexsylvania_C",
    image: "/Game/UI/Foundation/Textures/LoadingScreens/Zones/Hexylvania/T_Hex_HauntedForest.T_Hex_HauntedForest",
    color: { r: 0.07036, g: 0.045186, b: 0.863157, a: 1 },
    themes: [swamps, ...forests],
    // "Short Range" (the Homebase Status Report of 3 September 2020).
    modifiers: ["GameplayModifier:gm_phoenix_closequarters"],
    solo: hexsylvaniaSolo,
    group: hexsylvaniaGroup,
    first: hexsylvaniaFirst,
    door: doorToDarknessMissions
  },
  Winterfest: {
    tag: "Stat.Theater.Phoenix.Winterfest",
    title: "Flannel Falls",
    // Phoenix_Winter_QuestData's callout.
    description: "Bundle up for a lakeside storm battle in the chilliest Venture yet!",
    pin: "/Game/Environments/WorldMap/Blueprints/WM_PinHoliday.WM_PinHoliday_C",
    image: "/Game/UI/Foundation/Textures/LoadingScreens/Zones/Autumn/T_Autumn_Lakeside.T_Autumn_Lakeside",
    color: { r: 0.052083, g: 0.02352, b: 0, a: 1 },
    // 🟡 The callout's lakeside: 14.60's one free zone theme named "Lakeside". Its data doesn't say which the season's is.
    themes: ["/Game/World/ZoneThemes/AD/BP_ZT_AD_Lakeside.BP_ZT_AD_Lakeside_C"],
    // "Super Heroic" (the Homebase Status Report of 18 November 2020): one a class, the first with the husks' resistance too.
    modifiers: ["GameplayModifier:gm_phoenix_superheroic", "GameplayModifier:gm_phoenix_superconstructor", "GameplayModifier:gm_phoenix_superninja",
      "GameplayModifier:gm_phoenix_superoutlander"],
    // The season's quests ask for the holiday husks. Their pawn variants need these tags of the encounter, which the game mode takes from the theater:
    // its own, and each eventDependentTheaterTags entry whose flag is active on the gameserver (14.60 AFortGameMode::OnInitWorldRecordComplete,
    // 0x2645FE0; FEventDependentTag).
    variants: ["BaseHusk", "Sploder", "Elf", "Lobber", "Krampus"].map((husk) => ({ requiredEventFlag: "EventFlag.Phoenix.Winterfest",
      relatedTag: { tagName: `SpecialEvent.Variant.Holiday.${husk}` } })),
    solo: winterfestSolo,
    group: hexsylvaniaGroup,
    first: []
  },
  NewBeginnings: {
    tag: "Stat.Theater.Phoenix.NewBeginnings",
    title: "Mild Meadows",
    // Phoenix_NewBeginningsQuestData's callout.
    description: "Tame the mildly meadowy wilderness in a fresh new Ventures adventure.",
    pin: "/Game/Environments/WorldMap/Blueprints/WM_PinTemperate.WM_PinTemperate_C",
    image: "/Game/UI/Foundation/Textures/LoadingScreens/Zones/Temperate/T_Temperate_Grasslands.T_Temperate_Grasslands",
    color: { r: 0.005182, g: 0.130136, b: 0.304987, a: 1 },
    // 🟡 The press's list (Suburbs, The City, Forest, Industrial Park and Grasslands); the data doesn't say which the season's are.
    themes: ["TheGrasslands", "TheSuburbs", "TheForest", "TheCity", "TheIndustrialPark"].map((name) => `/Game/World/ZoneThemes/ZT_${name}/BP_ZT_${name}.BP_ZT_${name}_C`),
    // "Escalation" (the Homebase Status Report of 21 January 2021).
    modifiers: ["GameplayModifier:gm_phoenix_escalation"],
    // Beginnings_Seasonal_Mission_01 to 12 ask for Winterfest's missions at the same difficulties.
    solo: winterfestSolo,
    group: hexsylvaniaGroup,
    first: []
  },
  Adventure: {
    tag: "Stat.Theater.Phoenix.Adventure",
    title: "Scurvy Shoals",
    // Phoenix_AdventureQuestData's callout.
    description: "Batten down the hatches for Venture in the remote islands of Scurvy Shoals!",
    pin: "/Game/Environments/WorldMap/Blueprints/WM_PinTropical.WM_PinTropical_C",
    image: "/Game/UI/Foundation/Textures/LoadingScreens/Zones/Outpost/T_outpost_tropical.T_outpost_tropical",
    // 🟡 The callout's arrow: the season has no PhoenixDisplayInfo.
    color: { r: 0.158961, g: 1, b: 0.47932, a: 1 },
    // 🟡 The callout's islands: the paks' one tropical theme that is no landmark's.
    themes: ["/Game/World/ZoneThemes/ZT_TP/BP_ZT_TP_Island01.BP_ZT_TP_Island01_C"],
    // "Super Husks" (the Homebase Status Report of 30 March 2021): one a husk family, and the players' side of them, all new in 16.10's paks.
    modifiers: ["Melee", "Ranged", "Tank", "PlayerBenefits"].map((name) => `GameplayModifier:gm_phoenix_superhusks_${name.toLowerCase()}`),
    // Adventure_Seasonal_Mission_01 to 12 ask for Mild Meadows' missions.
    solo: winterfestSolo,
    group: hexsylvaniaGroup,
    first: []
  }
};

const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));
const tagged = (tag) => ({ gameplayTags: tag ? [{ tagName: tag }] : [] });
const roll = (seed) => crypto.createHash("sha1").update(seed).digest().readUInt32BE(0);
const shuffled = (list, seed) => [...list].sort((a, b) => roll(`${seed}:${a}`) - roll(`${seed}:${b}`));

const content = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {} } = read("world", {});
  const pathOf = new Map(Object.keys(missionGenerators).map((path) => [path.split(".").pop().replace(/_C$/, ""), path]));
  const known = (list, seasonThemes) => list.flatMap(({ name, themes = seasonThemes, ...kind }) => {
    const own = themes.filter((path) => zoneThemes[path]);
    return pathOf.has(name) && own.length ? [{ ...kind, path: pathOf.get(name), themes: own, anywhere: themes === seasonThemes }] : [];
  });
  return {
    seasons: Object.fromEntries(Object.entries(seasonTheaters).map(([name, { solo, group, first, door = [], themes }]) => [name,
      { solo: known(solo, themes), group: known(group, themes), first: known(first, themes), door: known(door, themes) }])),
    zones: zones.filter((zone) => difficulties[`Theater_Phoenix_Zone${zone}`]).map((zone) => ({ zone, row: difficulties[`Theater_Phoenix_Zone${zone}`],
      groupRow: difficulties[`Theater_Phoenix_Group_Zone${zone}`] }))
  };
});

// A zone's missions of the day. Each difficulty shows as many kinds as it has tiles: first the ones it always has, those that are daily from a
// difficulty between the zone below's (below) and its own, then the day's.
function kindsOf(list, difficulty, below, count, seed) {
  const open = list.filter(({ from }) => difficulty >= from);
  const fixed = open.filter(({ always, daily }) => always || (daily <= difficulty && !(daily <= below)));
  const rolled = shuffled(open.map(({ path }) => path), seed).map((path) => open.find((kind) => kind.path === path));
  return [...new Set([...fixed, ...rolled])].slice(0, count);
}

export function venturesTheater(now = new Date()) {
  const season = venturesSeasonNow();
  const theater = seasonTheaters[season?.name];
  if (!theater) return null;
  const { seasons, zones: open } = content();
  const made = seasons[season.name];
  if (!open.length || !made.solo.length) return null;
  const day = now.toISOString().slice(0, 10);
  const firsts = [...made.first, ...(isDoorToDarkness2020() ? made.door : [])];
  const modifiers = theater.modifiers.filter((templateId) => getItem(templateId));
  const tiles = [];
  const fixedMissions = [];
  const regions = open.map(({ zone, row, groupRow }, index) => {
    const seed = `${venturesId}:${day}:${zone}`;
    const below = open[index - 1];
    const solo = { rowName: `Theater_Phoenix_Zone${zone}`, tierGroupName: row.lootTierGroup };
    const missions = [
      ...kindsOf(made.solo, row.difficulty, below?.row.difficulty, soloMissions, seed).map((kind) => ({ kind, ...solo })),
      ...(groupRow ? kindsOf(made.group, groupRow.difficulty, below?.groupRow?.difficulty, 1, `${seed}:group`) : []).map((kind) => (
        { kind, rowName: `Theater_Phoenix_Group_Zone${zone}`, tierGroupName: groupRow.lootTierGroup })),
      ...(index === 0 ? firsts : []).map((kind) => ({ kind, ...solo }))
    ];
    // The missions that fit every map of the season take them in turn, one of the solo ones the first: a zone has it every day, and others.
    const anywhere = missions.filter(({ kind }) => kind.anywhere);
    const first = roll(`${seed}:theme`) % Math.max(anywhere.filter(({ rowName }) => !isGroup(rowName)).length, 1);
    const tileIndices = missions.map((mission, column) => {
      const { kind, rowName, tierGroupName } = mission;
      const turn = kind.anywhere ? anywhere.indexOf(mission) - first + kind.themes.length * missions.length : roll(`${seed}:theme:${column}`);
      const zoneTheme = kind.themes[turn % kind.themes.length];
      const tileIndex = tiles.push({
        tileType: "AlwaysActive", zoneTheme, requirements: noRequirements(),
        linkedQuests: (kind.quests ?? []).flatMap((questId) => (questPath(questId) ? [{ questDefinition: questPath(questId) }] : [])),
        xCoordinate: 1 + column, yCoordinate: 1 + index,
        missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: !firsts.includes(kind), tileTags: tagged(null)
      }) - 1;
      fixedMissions.push({ tileIndex, missionGenerator: kind.path, missionDifficultyInfo: { dataTable: difficultyTable, rowName },
        tierGroupName: tierGroupName ?? "", modifiers });
      return tileIndex;
    });
    return { displayName: `${theater.title} (${row.recommendedRating}+)`, regionTags: tagged(null), tileIndices, requirements: noRequirements() };
  });
  const unlock = questPath(venturesUnlockQuest);
  return {
    data: {
      displayName: everyLanguage(theater.title),
      uniqueId: venturesId,
      theaterSlot: venturesTheaterSlot,
      bIsTestTheater: false,
      description: everyLanguage(theater.description),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: tagged(theater.tag),
        ...(theater.variants && { eventDependentTheaterTags: theater.variants }),
        theaterVisibilityRequirements: noRequirements(),
        requirements: { ...noRequirements(), ...(unlock && { questDefinition: unlock }) },
        worldMapPinClass: theater.pin,
        theaterImage: theater.image,
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: theater.color, colorUseRule: "UseColor_Specified" } },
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
