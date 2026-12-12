import crypto from "node:crypto";
import { dungeonsFlag, isEventActive } from "../events/events.js";
import { frostniteTheaterSlot } from "../events/frostnite2018.js";
import { getItem } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { questPath } from "./quests.js";

// The Dungeons' theater (11.20, CL-10297577; events/dungeons.js). 11.20 ships what it is made of:
// - the missions, MissionGen_Starlight_D1 to _D4 (The Crypts, Inferno, The Grotto, The Labyrinth; Stat.Mission.Primary.Starlight.D1 to
//   D4), and their zones, ZoneThemes/Starlight's BP_ZT_Starlight_D1 to _D4 (Zone_Starlight_2019_D<n>, Hexsylvania's forest tile);
// - its difficulties, GameDifficultyGrowthBounds' Theater_Starlight_*: 1, 5, 15, 28, 40, 58, 70, 88, 100 and 140 power, "4 Players",
//   each with its loot tier group (Mission_Select_StarlightPL1_T01, _StarlightPL5_T01, _Starlight_T01 to T08) and Dungeon Rewards pack;
// - the quests' context, Stat.Theater.Starlight, and the pin WM_Pin_Dungeon, new in 11.20.
// No theater layout ships with the client, so the layout is Core's (🟡), as Hit the Road's (world/hittheroad.js): a column for each
// power level with the four dungeons every day. Each dungeon opens with the one before it, as the quests say ("Complete a mission in
// the Crypts Dungeon to gain access to The Inferno!"); no power level does. "Your inventory is limited and crafting is disabled"
// (the loading screens): the runs have Frostnite's own backpack, theater1 (events/frostnite2018.js), emptied after each, and
// Mission_Starlight gives the starting gear. Hexsylvania and the Storm King have WM_Globe's two event sockets, so its pin takes
// PvP_02, the free one beside Stonewood (🟡).
export const dungeonsTag = "Stat.Theater.Starlight";
export const dungeonsId = crypto.createHash("sha1").update("Core:Dungeons").digest("hex").slice(0, 32).toUpperCase();
export const dungeons = ["The Crypts", "Inferno", "The Grotto", "The Labyrinth"].map((name, index) => ({
  name,
  generator: `/Game/World/MissionGens/MissionGen_Starlight_D${index + 1}.MissionGen_Starlight_D${index + 1}_C`,
  zoneTheme: `/Game/World/ZoneThemes/Starlight/BP_ZT_Starlight_D${index + 1}.BP_ZT_Starlight_D${index + 1}_C`,
  opensWith: index ? `starlightquest_complete_d${index}_a` : null,
  quests: ["a", "b", "c"].map((step) => `starlightquest_complete_d${index + 1}_${step}`).concat(`starlightquest_daily_complete_d${index + 1}`)
}));
const rowPrefix = "Theater_Starlight_";
const pin = "/Game/Environments/WorldMap/Blueprints/WM_Pin_Dungeon.WM_Pin_Dungeon_C";
const difficultyTable = "/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds";
const noRequirements = () => ({ commanderLevel: 0, personalPowerRating: 0, partyPowerRating: 0 });
const everyLanguage = (text) => Object.fromEntries(["de", "ru", "ko", "zh-hant", "pt-br", "en", "it", "fr", "zh-cn", "es", "ar", "ja",
  "pl", "es-419", "tr"].map((language) => [language, text]));

const layout = perBuild((read) => {
  const { missionGenerators = {}, zoneThemes = {}, difficulties = {}, mapPins = [] } = read("world", {});
  if (!mapPins.includes(pin) || !dungeons.every(({ generator, zoneTheme }) => missionGenerators[generator] && zoneThemes[zoneTheme])) return null;
  const rows = Object.keys(difficulties).filter((rowName) => rowName.startsWith(rowPrefix) && difficulties[rowName])
    .sort((a, b) => difficulties[a].recommendedRating - difficulties[b].recommendedRating);
  if (!rows.length) return null;
  const tiles = [];
  const fixedMissions = [];
  const regions = rows.map((rowName, column) => ({
    displayName: `Dungeons (${difficulties[rowName].recommendedRating}+)`,
    regionTags: { gameplayTags: [] },
    tileIndices: dungeons.map((dungeon, line) => {
      const gate = dungeon.opensWith && questPath(dungeon.opensWith);
      const tileIndex = tiles.push({
        tileType: "AlwaysActive", zoneTheme: dungeon.zoneTheme, requirements: { ...noRequirements(), ...(gate ? { questDefinition: gate } : {}) },
        linkedQuests: dungeon.quests.flatMap((questId) => (questPath(questId) ? [{ questDefinition: questPath(questId) }] : [])),
        xCoordinate: 1 + column, yCoordinate: 1 + line, missionWeightOverrides: [], difficultyWeightOverrides: [], canBeMissionAlert: false,
        tileTags: { gameplayTags: [] }
      }) - 1;
      fixedMissions.push({ tileIndex, missionGenerator: dungeon.generator, missionDifficultyInfo: { dataTable: difficultyTable, rowName },
        tierGroupName: difficulties[rowName].lootTierGroup ?? "" });
      return tileIndex;
    }),
    requirements: noRequirements()
  }));
  return {
    data: {
      displayName: everyLanguage("Dungeons"),
      uniqueId: dungeonsId,
      theaterSlot: frostniteTheaterSlot,
      bIsTestTheater: false,
      // The quest map callout's (Season11StarlightQuestData EventCalloutDescription).
      description: everyLanguage("Delve into some Dungeons and face off against terrifying foes!"),
      runtimeInfo: {
        theaterType: "Standard",
        theaterTags: { gameplayTags: [{ tagName: dungeonsTag }] },
        theaterVisibilityRequirements: noRequirements(),
        requirements: noRequirements(),
        worldMapPinClass: pin,
        theaterImage: "/Game/UI/Frontend/Campaign/EventCallOut/T-EventQuest-Starlight.T-EventQuest-Starlight",
        // Season11StarlightQuestData's EventArrowColor.
        theaterColorInfo: { bUseDifficultyToDetermineColor: false, color: { specifiedColor: { r: 1, g: 0.616665, b: 0.957103, a: 1 }, colorUseRule: "UseColor_Specified" } },
        socket: "PvP_02",
        missionAlertRequirements: noRequirements()
      },
      tiles,
      regions
    },
    fixedMissions
  };
});

// The theater, while the requesting build runs the Dungeons and has their content (a fresh copy: world info hands out its objects).
export function dungeonsTheater() {
  if (!isEventActive(dungeonsFlag)) return null;
  const made = layout();
  return made && structuredClone(made);
}

export const isDungeons = (theaterId) => theaterId === dungeonsId;

// A dungeon's reward: its difficulty's Dungeon Rewards pack (Mission_Select_Starlight_T0<n> -> ZCP_Starlight_T0<n>; the two below 15
// power, _StarlightPL1_T01 and _StarlightPL5_T01, the one such pack there is, ZCP_StarlightPL1_T01; 12.30's data adds
// ZCP_StarlightPL5_T01, the 5-power one's own).
export function dungeonsReward(tierGroupName) {
  const tier = /^Mission_Select_Starlight(PL\d)?_T(\d\d)$/.exec(tierGroupName ?? "");
  if (!tier) return undefined;
  const own = tier[1] && `CardPack:zcp_starlight${tier[1].toLowerCase()}_t01`;
  return { itemType: tier[1] ? (getItem(own) ? own : "CardPack:zcp_starlightpl1_t01") : `CardPack:zcp_starlight_t${tier[2]}`, quantity: 1 };
}
