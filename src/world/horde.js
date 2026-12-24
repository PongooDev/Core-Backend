import crypto from "node:crypto";
import { hordeFlag, isEventActive } from "../events/events.js";
import { weeklyHordeWeek, weeklyHordeWeeks } from "../events/roadtrip2018.js";
import { perBuild } from "../gamedata/read.js";
import { questPath } from "./quests.js";

// Challenge the Horde's theater (5.0, CL-4204761 and CL-4214610, Road Trip: events/roadtrip2018.js, Core-Backend #298).
// Update v5.00: "Challenge the Horde comes to the desert! This map focuses on a tighter experience, with less running from
// base to base between waves", "Reduced the total number of Challenge the Horde missions available on the map from 16 to
// 9", and "Challenge the Horde missions now become unlocked based upon your Storm Shield Defense progression or your Horde
// Quest progression in the Campaign. This means that players who are currently playing in Twine Peaks can expect the
// entire Challenge the Horde map to be unlocked. However, individual challenges within a Horde mission must still be
// unlocked in order." 5.0 ships what the map is made of:
// - nine zone themes, World/ZoneThemes/Horde's BP_ZT_ChallengeTheHorde_SW_H, _SW_VH, _Plank_VL, _Plank_M, _Plank_VH,
//   _Canny_VL, _Canny_M, _Canny_VH and _Twine ("Tier 1" to "Tier 4", the desert tile BP_Hex_Arid01, the map
//   Maps/Horde/HordeProto_003, BP_DeployableBaseGameMode, each with its TieredCollectionLayout: SW_Hard_Layout...
//   Twine_Infinite_Layout), and BP_ZT_BuildTheBase_Desert ("Fort Setup", BP_Hex_BuildTheBase_Desert);
// - the missions MissionGen_ChallengeTheHorde (MissionInfo_ChallengeTheHorde, Stat.Mission.Primary.Horde: what every
//   HordeQuest_Progression objective counts) and MissionGen_BuildTheBase ("Build the Fort": MissionInfo_BuildTheBase,
//   HordeQuest_BuildBase's);
// - the difficulty rows, GameDifficultyGrowthBounds' Theater_Horde_*: the nine zones' powers 9, 15, 19, 28, 40, 46, 58, 70
//   and 76 (Stonewood_High, _VeryHigh, Plankerton_VeryLow, _Medium, _VeryHigh, Uncanny_VeryLow, _Medium, _VeryHigh and
//   Final), the progression quests' "9+ Power zone" to "76+" (their stat rows' Zone.Difficulty 7 to 32);
// - the zone gates, HordeQuest_Hidden_0 to _7: each done by a Storm Shield Defense (OutpostQuest_T1_L4 ... T4_L1) or a
//   Horde progression quest (Stonewood_1 ... Canny_5), one of the two (ObjectiveCompletionCount 1);
// - the map pin WM_PinHorde and the Horde alerts' category, MissionAlertCategories' HordeCategory (quota 10, repeatable;
//   its MissionAlerts row requires EventFlag.Horde).
// No theater layout ships with the client and the world info the other theaters come from (tools/theaters) has no Horde
// theater, so the layout is Core's (🟡), as Survive the Storm's (world/survival.js): a row of the nine zones, each a region
// of one tile hosting its Challenge the Horde mission every day, the first open and each later one behind its hidden gate
// quest, and the Fort Setup tile before them; the theater opens with Storm Shield Defense 3 (OutpostQuest_T1_L3), the
// quest of the Horde Skill Tree's first node (T1_Horde_99587FCCD, which HordeQuest_HordeUnlock asks for). 5.0's globe has
// no Horde socket, so the theater sits in Survive the Storm's (Survival_Mode), which 5.0 doesn't run.
// The theater is in world info while the requesting build serves EventFlag.Horde.
export const hordeId = crypto.createHash("sha1").update("Core:ChallengeTheHorde").digest("hex").slice(0, 32).toUpperCase();
// 5.30's Weekly Horde Challenge theater (below).
export const hordeWeeklyId = crypto.createHash("sha1").update("Core:WeeklyHordeChallenge").digest("hex").slice(0, 32).toUpperCase();

const theme = (path) => `/Game/World/ZoneThemes/Horde/${path}.${path.split("/").pop()}_C`;
const generator = (name) => `/Game/World/MissionGens/${name}.${name}_C`;
export const hordeGenerators = { horde: generator("MissionGen_ChallengeTheHorde"), fort: generator("MissionGen_BuildTheBase") };
const fortTheme = theme("BP_ZT_BuildTheBase_Desert");
const pin = "/Game/Environments/WorldMap/Blueprints/WM_PinHorde.WM_PinHorde_C";
const image = "/Game/2dAssets/Loadingscreens/Season5/T-LS-StW-Horde.T-LS-StW-Horde";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const theaterGate = "outpostquest_t1_l3";

// The nine zones, in order, each with its gate (none for the first).
export const hordeZones = [
  { theme: theme("Stonewood/BP_ZT_ChallengeTheHorde_SW_H"), rowName: "Theater_Horde_Stonewood_High" },
  { theme: theme("Stonewood/BP_ZT_ChallengeTheHorde_SW_VH"), rowName: "Theater_Horde_Stonewood_VeryHigh", gate: "hordequest_hidden_0" },
  { theme: theme("Plankerton/BP_ZT_ChallengeTheHorde_Plank_VL"), rowName: "Theater_Horde_Plankerton_VeryLow", gate: "hordequest_hidden_1" },
  { theme: theme("Plankerton/BP_ZT_ChallengeTheHorde_Plank_M"), rowName: "Theater_Horde_Plankerton_Medium", gate: "hordequest_hidden_2" },
  { theme: theme("Plankerton/BP_ZT_ChallengeTheHorde_Plank_VH"), rowName: "Theater_Horde_Plankerton_VeryHigh", gate: "hordequest_hidden_3" },
  { theme: theme("Canny/BP_ZT_ChallengeTheHorde_Canny_VL"), rowName: "Theater_Horde_Uncanny_VeryLow", gate: "hordequest_hidden_4" },
  { theme: theme("Canny/BP_ZT_ChallengeTheHorde_Canny_M"), rowName: "Theater_Horde_Uncanny_Medium", gate: "hordequest_hidden_5" },
  { theme: theme("Canny/BP_ZT_ChallengeTheHorde_Canny_VH"), rowName: "Theater_Horde_Uncanny_VeryHigh", gate: "hordequest_hidden_6" },
  { theme: theme("Twinepeaks/BP_ZT_ChallengeTheHorde_Twine"), rowName: "Theater_Horde_Final", gate: "hordequest_hidden_7" }
];

// 1.7.2's (CL-3700114) Horde Bash (events/hordebash.js), the theater's first run, on 1.7.2's own data: fourteen zone themes on the
// Lakeside tile (Stonewood three, Plankerton and Canny Valley five each, Twine Peaks one), a Theater_Horde_* row for each, whose loot
// tier groups HordeBash_Hex1 to _Hex14 number them in this order from 5 power, and BP_ZT_BuildTheBase ("Fort Setup"). No hidden gate quests
// yet: 1.7.1's notes open the zones by the campaign's Storm Shield Defenses, Plankerton's third all of Stonewood's and the first three
// of Plankerton's. So a zone opens with its own area's defense of the same number (🟡 but for those three), Stonewood's with the
// theater, which asks for Stonewood's third. The quests agree: each area's last (Stonewood_4, Plankerton_5, Canny_5) also asks for the
// next area's first defense (T2_L1, T3_L1, T4_L1).
// Twine Peaks' one zone is Theater_Horde_Twine_VeryLow (76 power, difficulty 32), what its thirteen quests ask for (Zone.Difficulty >= 32);
// five harder rows share its HordeBash_Hex14 (🟡: which of them Epic's hex had isn't recorded).
const bashLevels = { Stonewood: ["Medium", "High", "VeryHigh"], Plankerton: ["VeryLow", "Low", "Medium", "High", "VeryHigh"],
  Uncanny: ["VeryLow", "Low", "Medium", "High", "VeryHigh"] };
const bashThemes = { Stonewood: ["Stonewood", "SW"], Plankerton: ["Plankerton", "Plank"], Uncanny: ["Canny", "Canny"] };
const shortLevels = { VeryLow: "VL", Low: "L", Medium: "M", High: "H", VeryHigh: "VH" };
export const hordeBashZones = [
  ...Object.entries(bashLevels).flatMap(([area, levels], index) => levels.map((level, number) => ({
    theme: theme(`${bashThemes[area][0]}/BP_ZT_ChallengeTheHorde_${bashThemes[area][1]}_${shortLevels[level]}`),
    rowName: `Theater_Horde_${area}_${level}`, ...(index > 0 ? { gate: `outpostquest_t${index + 1}_l${number + 1}` } : {})
  }))),
  { theme: theme("Twinepeaks/BP_ZT_ChallengeTheHorde_Twine"), rowName: "Theater_Horde_Twine_VeryLow", gate: "outpostquest_t4_l1" }
];
// 5.0's desert theater, else Horde Bash's. 1.7.2 has no picture of the horde Core knows of: its theater takes Plankerton's.
const desertHorde = { zones: hordeZones, fort: fortTheme, image, x: (index) => 2 + Math.floor(index / 2),
  y: (index) => 1 + 2 * (index % 2) + (index === 8 ? 1 : 0) };
const hordeBashHorde = { zones: hordeBashZones, fort: theme("BP_ZT_BuildTheBase"),
  image: "/Game/UI/Icons/Icon-TheaterDifficulty-_hard_.Icon-TheaterDifficulty-_hard_", x: (index) => 2 + Math.floor(index / 3),
  y: (index) => 1 + (index % 3) };

// The Fort Setup mission's row (🟡 Core's: the fort is built at no threat), the first zone's lowest, and no rewards: building
// the fort is HordeQuest_BuildBase's (150 tickets).
const fortRow = "Theater_Horde_Stonewood_VeryLow";

// 5.21's (CL-4288479) Weekly Horde Challenges (Update v5.20 and v5.21; events/roadtrip2018.js): each week's mission,
// MissionGen_WeeklyHordeChallenge_0<n>, in four zones, World/ZoneThemes/Horde/Challenges' week's themes (week 1's
// MiniBossArmy, "Minibosses"; week 2's RangeImmune, "Bullet Proof Husks": "bulletproof enemies that must be defeated with
// melee weapons, traps, or Hero abilities") at the Theater_Horde_*_Weekly rows (15, 28, 58 and 76 power). 🟡 The layout is
// Core's, as the nine zones': the Stonewood one opens with the theater (Storm Shield Defense 3, the week's hidden quest's
// objective), and the Plankerton, Canny Valley and Twine Peaks ones with the nine zones' gates to those tiers
// (HordeQuest_Hidden_1, _4 and _7). Update v5.21's "Removed the Power Rating restrictions on Challenge the Horde missions"
// is Core's already: no Horde mission has power requirements.
// 5.30 (CL-4305896) has weeks 3 and 4 (events/roadtrip2018.js): Update v5.30's endurance challenge ("16 waves of shorter
// wave phases, less time to prepare and faster enemies": Challenges/EnduranceMode's themes, their
// Challenge_EnduranceMode_*Layout) and Content Update v5.30's "no-trap challenge" (Challenges/Untrappable's), at the same
// rows, and no mission generator of their own (its paks have MissionGen_WeeklyHordeChallenge_01 and _02 only; the week is
// its themes' layouts), so weeks 3 and 4 run on _02 (🟡). And 5.30 counts Challenge the Horde's quests by the theater's tags,
// not the mission's: its stat rows' context tags are Stat.Theater.Horde (the nine zones' progression quests, the fort's)
// and Stat.Theater.Weekly.Horde.WeekA and WeekB (weeks 3 and 4; Week02 for week 2), where 5.21's were MissionInfo tags
// (Stat.Mission.Primary.Horde, Stat.Mission.Weekly.Horde.Week02): Update v5.30's "Weekly Challenge Horde Quests no longer
// give credit for primary Challenge the Horde Quests". So on a build whose stat rows name a Stat.Theater.* tag, the Horde
// theater carries the nine zones' tag, and the week's four zones are a theater of their own (hordeWeeklyId) carrying the
// week's, both as the stat rows name them (🟡 Epic's layout of it isn't recorded; Core's is the same row of four zones, in
// the Horde theater's socket).
// 5.40 (CL-4352937) has weeks 5 to 7 (events/roadtrip2018.js): Update v5.40's buff, knockback Husks
// (Challenges/Indesctructible, as the folder is spelled: BP_ZT_ChallengeTheHorde_Challenge_Indestructible_*), Content Update
// v5.40's "players have no shields" (Challenges/NoShields) and Update v5.41's crowd-control-immune Husks
// (Challenges/CCImmune), at the same rows, counted by WeekA, WeekB and WeekC; and a third mission generator,
// MissionGen_WeeklyHordeChallenge_03 (MissionInfo_WeeklyHordeChallenge_03), which they run on (🟡 nothing names its week).
// 5.41 (CL-4363240) has the same weeks, themes and generators.
const weeklyGenerator = (week) => generator(`MissionGen_WeeklyHordeChallenge_0${week >= 5 ? 3 : Math.min(week, 2)}`);
const weeklyNames = { 1: "Minibosses", 2: "Bullet Proof Husks", 3: "Endurance", 4: "Untrappable", 5: "Indestructible", 6: "No Shields", 7: "Unstoppable Husks" };
const weeklyThemes = { 1: "MiniBossArmy", 2: "RangeImmune", 3: "EnduranceMode", 4: "Untrappable", 5: "Indestructible", 6: "NoShields", 7: "CCImmune" };
// A week's theme folder, where it isn't the theme's name.
const weeklyFolders = { 5: "Indesctructible" };
// The theater tag a stat row counts, when it is one (5.30's), else null.
const theaterTagOf = (objectiveStats, statName) => (/^Stat\.Theater\./.test(objectiveStats[statName]?.contextTags ?? "")
  ? objectiveStats[statName].contextTags : null);
const theaterTags = (tag) => ({ gameplayTags: tag ? [{ tagName: tag }] : [] });
const weeklyZones = (week) => [["SW", "Stonewood", null], ["Plank", "Plankerton", "hordequest_hidden_1"], ["Canny", "Uncanny", "hordequest_hidden_4"],
  ["Twine", "Final", "hordequest_hidden_7"]].map(([themeTier, rowTier, gate]) => ({
  theme: theme(`Challenges/${weeklyFolders[week] ?? weeklyThemes[week]}/BP_ZT_ChallengeTheHorde_Challenge_${weeklyThemes[week]}_${themeTier}`),
  rowName: `Theater_Horde_${rowTier}_Weekly`, gate
}));

const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));
const withQuest = (questId) => {
  const questDefinition = questId && questPath(questId);
  return questDefinition ? { ...noRequirements(), questDefinition } : noRequirements();
};

function tile(tileType, zoneTheme, x, y, canBeMissionAlert) {
  return {
    tileType, zoneTheme, requirements: noRequirements(), linkedQuests: [], xCoordinate: x, yCoordinate: y,
    missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert, tileTags: { gameplayTags: [] }
  };
}

const theaterData = (uniqueId, name, description, tag, tiles, regions, theaterImage = image) => ({
  displayName: everyLanguage(name),
  uniqueId,
  theaterSlot: 0,
  bIsTestTheater: false,
  description: everyLanguage(description),
  runtimeInfo: {
    theaterType: "Standard",
    theaterTags: theaterTags(tag),
    theaterVisibilityRequirements: noRequirements(),
    requirements: withQuest(theaterGate),
    worldMapPinClass: pin,
    theaterImage,
    theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 0.85, g: 0.45, b: 0.15, a: 1 }, colorUseRule: "UseColor_Specified" } },
    socket: "Survival_Mode",
    missionAlertRequirements: noRequirements()
  },
  tiles,
  regions
});

const layout = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = read("world", {});
  const objectiveStats = read("objectivestats", {});
  // A build with neither 5.0's desert horde nor 1.7.2's has no Horde theater.
  if (!Object.values(hordeGenerators).every((path) => missionGenerators[path]) || !mapPins.includes(pin) || !difficulties[fortRow]) return null;
  const horde = [desertHorde, hordeBashHorde].find(({ zones, fort }) => zoneThemes[fort]
    && zones.every((zone) => zoneThemes[zone.theme] && difficulties[zone.rowName]));
  if (!horde) return null;

  // The fort at the row's start, then the nine zones across two rows of a 7x3 map (Horde Bash's fourteen across three).
  const tiles = [tile("AlwaysActive", horde.fort, 1, 2, false)];
  const fixedMissions = [{ tileIndex: 0, missionGenerator: hordeGenerators.fort,
    missionDifficultyInfo: { dataTable: difficultyTable, rowName: fortRow }, tierGroupName: "" }];
  const regions = [{ displayName: "Fort Setup", regionTags: { gameplayTags: [] }, tileIndices: [0], requirements: noRequirements() }];
  horde.zones.forEach((zone, index) => {
    const tileIndex = tiles.push(tile("AlwaysActive", zone.theme, horde.x(index), horde.y(index), true)) - 1;
    fixedMissions.push({ tileIndex, missionGenerator: hordeGenerators.horde,
      missionDifficultyInfo: { dataTable: difficultyTable, rowName: zone.rowName }, tierGroupName: difficulties[zone.rowName].lootTierGroup ?? "" });
    regions.push({ displayName: `${zoneThemes[zone.theme].name ?? "Challenge the Horde"} (${difficulties[zone.rowName].recommendedRating}+)`,
      regionTags: { gameplayTags: [] }, tileIndices: [tileIndex], requirements: withQuest(zone.gate) });
  });
  // Each week's Weekly Horde Challenge (events/roadtrip2018.js) the build's data has: its four zones in a row below the
  // nine, each a region of one tile hosting the week's mission every day; from 5.30 in a theater of their own (above).
  const weeks = Object.fromEntries(weeklyHordeWeeks.filter((candidate) => missionGenerators[weeklyGenerator(candidate)]
    && weeklyZones(candidate).every((zone) => zoneThemes[zone.theme] && difficulties[zone.rowName])).map((week) => {
    const tag = theaterTagOf(objectiveStats, `hordequest_weekly0${week}_stonewood_01`);
    const zones = weeklyZones(week).map((zone, index) => ({
      tile: tile("AlwaysActive", zone.theme, 2 + index, tag ? 2 : 5, false),
      mission: { missionGenerator: weeklyGenerator(week),
        missionDifficultyInfo: { dataTable: difficultyTable, rowName: zone.rowName }, tierGroupName: difficulties[zone.rowName].lootTierGroup ?? "" },
      region: { displayName: `Weekly Horde Challenge: ${weeklyNames[week]} (${difficulties[zone.rowName].recommendedRating}+)`,
        regionTags: { gameplayTags: [] }, requirements: withQuest(zone.gate) }
    }));
    return [week, { tag, zones }];
  }));

  // The missions' own description (MissionGen_ChallengeTheHorde's MissionDescription).
  return {
    data: theaterData(hordeId, "Challenge the Horde", "Defend your deployable forts from the unrelenting horde!",
      theaterTagOf(objectiveStats, "hordequest_progression_stonewood_1"), tiles, regions, horde.image),
    fixedMissions,
    weeks
  };
});

// A theater's four weekly zones added to its tiles, regions and missions.
const withWeek = (theater, { zones }) => {
  for (const zone of zones) {
    const tileIndex = theater.data.tiles.push(zone.tile) - 1;
    theater.fixedMissions.push({ tileIndex, ...zone.mission });
    theater.data.regions.push({ ...zone.region, tileIndices: [tileIndex] });
  }
  return theater;
};
// The week the requesting build runs now (events/roadtrip2018.js), when its horde has its zones.
const weekNow = (made, now) => made.weeks[weeklyHordeWeek(now)] ?? null;

// The Horde theater, when the requesting build serves EventFlag.Horde and has 5.0's horde or 1.7.2's (a fresh copy: world info hands
// out the theater's objects), with the week's zones on a build that counts them by the mission (5.21).
export function hordeTheater(now = new Date()) {
  if (!isEventActive(hordeFlag)) return null;
  const made = layout();
  if (!made) return null;
  const theater = structuredClone({ data: made.data, fixedMissions: made.fixedMissions });
  const week = weekNow(made, now);
  return week && !week.tag ? withWeek(theater, structuredClone(week)) : theater;
}

// 5.30's Weekly Horde Challenge theater: the week's four zones, carrying the week's theater tag, while the Horde theater is
// served.
export function hordeWeeklyTheater(now = new Date()) {
  if (!isEventActive(hordeFlag)) return null;
  const made = layout();
  const week = made && weekNow(made, now);
  if (!week?.tag) return null;
  return withWeek({ data: theaterData(hordeWeeklyId, "Weekly Horde Challenge", "Defend your deployable forts from the unrelenting horde!",
    week.tag, [], []), fixedMissions: [] }, structuredClone(week));
}

export const isHorde = (theaterId) => theaterId === hordeId || theaterId === hordeWeeklyId;
export const isHordeTierGroup = (tierGroupName) => /^HordeBash_/.test(tierGroupName ?? "");
