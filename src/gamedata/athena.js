import { inBuild } from "../builds/context.js";
import { certBuild } from "../builds/detect.js";
import { buildIndex, changed } from "./buildindex.js";
import { activeBuild, buildGameData, dataBuilds, perBuild, shareWith } from "./read.js";

// The item events of objectives that count an item the athena profile holds (EFortQuestObjectiveItemEvent HasItem; 7.00,
// CL-4629139, adds HasAccumulatedItem = 16 after it, and its data names that for the quests that were HasItem on 6.31).
export const heldItemEvents = ["HasItem", "HasAccumulatedItem"];

// The items such an objective counts together, lowercase; none for any other objective. Season 14's outfit styles name theirs in
// a stat row instead of the objective, several in one TemplateId (14.00 to 14.60: Quest_Style_Honeydew_Q02, "Complete Challenges
// from Week 1 or 2", 10 of Token:AthenaBattlePass_S14_W01,Token:AthenaBattlePass_S14_W02; Quest_Style_WasabiC_Q02 60 of Week 1's, from 14.30 of all ten weeks').
const heldItemsIn = (objectiveStats, { itemEvent, item, stat }) => {
  if (item) return heldItemEvents.includes(itemEvent) ? [item.toLowerCase()] : [];
  const row = stat && objectiveStats[String(stat).toLowerCase()];
  return heldItemEvents.includes(row?.type) ? (row.templateId ?? "").toLowerCase().split(",").map((id) => id.trim()).filter(Boolean) : [];
};
export const heldItemsOf = (objective) => heldItemsIn(data().objectiveStats, objective);

// Battle Royale's game data (gamedata/athena.json, tools/extractor): its cosmetics, the item shop's display assets, its
// quests, season levels and the objective stat rows its quests count. 1.8 (CL-3724489) is the first build with an athena
// profile and the base file holds its data (the extractor makes it empty from Cert; no earlier build asks for it) rather
// than 1.8's overlay: CoreV2's own match reports (battleroyale/recordresults, User-Agent "Core V2") name no build, so
// they are read with Cert's data, and they need the season levels and challenges. A later build whose data differs
// overlays it as usual.
// Every build's is kept (prepareAthenaData), so each shares what it has in common with the one before it: made from that one with the
// build's index (buildindex.js), as reading every build's own file took a start 6 s; from the file itself where the index doesn't match it.
const files = new Map();
let indexed;
let noIndex = false;
function readNext() {
  const build = dataBuilds[files.size];
  const index = noIndex ? undefined : buildIndex(build, ["athena"]);
  const without = !index || (build === certBuild && index.stale);
  const next = without || build === certBuild ? undefined : changed(indexed, index.athena);
  const file = next && !index.stale ? next : shareWith(next ?? indexed, buildGameData(build, "athena", {}));
  noIndex = without;
  indexed = next ?? file;
  files.set(build, file);
}
const data = perBuild(() => {
  while (!files.has(activeBuild())) readNext();
  const { cosmetics = {}, displayAssets = {}, quests = {}, levels = [], objectiveStats = {}, season, loot = {}, challengeSchedules = {},
    challengeBundles = {}, variantTokens = {}, creativeInventory, rewardGraphs = {}, playerPerks = {} } = files.get(activeBuild());
  return {
    cosmetics,
    season,
    displayAssets,
    quests,
    levels: withExtendedLevels([...levels].sort((a, b) => a.level - b.level), season),
    objectiveStats,
    // The daily challenges the quest log offers (EFortQuestType::AthenaDailyQuest). The others of their folder are the
    // Archive's (type Athena, weight 0, Battle Bucks rewards), which 1.8 no longer gives.
    dailies: Object.keys(quests).filter((id) => quests[id].type === "AthenaDailyQuest"),
    // From 1.11 (Season 2), the Battle Pass's daily challenges (EFortQuestType::AthenaBattlePassQuest,
    // Athena/Items/Quests/BattlePass), one a day for its owners besides the three above.
    battlePassDailies: Object.keys(quests).filter((id) => quests[id].type === "AthenaBattlePassQuest"),
    creativePlaytime: Object.keys(quests).filter((id) => /^quest_br_creative_playtimetracker_[0-9]+$/.test(id)),
    // The items an objective counts as held (ItemEvent HasItem, and from 7.00 HasAccumulatedItem), lowercase.
    heldCountedItems: new Set(Object.values(quests).flatMap((quest) => quest?.objectives ?? []).flatMap((objective) => heldItemsIn(objectiveStats, objective))),
    // The quests of the style schedules (ChallengeCategory.Style): the Battle Pass's styles, the Mandalorian's armor, an outfit's own.
    styleQuests: new Set(Object.values(challengeSchedules).filter(({ category }) => category === "ChallengeCategory.Style").flatMap(({ bundles }) => bundles ?? [])
      .flatMap(({ bundle }) => challengeBundles[bundle]?.quests ?? []).map(({ quest }) => quest)),
    // Every item an objective names, whatever its event (Acquire too): 12.00's Quest_AB_Skulldude_Grant counts 18 Acquire of
    // Token:AthenaBattlePass_SkulldudeBundle_Token, which the weekly mission bundles' completion steps give.
    objectiveItems: new Set(Object.values(quests).flatMap((quest) => quest.objectives ?? []).filter((objective) => objective.item)
      .map((objective) => objective.item.toLowerCase())),
    // The tokens a reward graph unlocks its nodes with: 11.31's RewardKey, 12.00's RewardKey list (S12_HeroSelections' ten
    // Token:AthenaToken_BRS12_HeroSelection_01 to _10).
    rewardGraphKeys: new Set(Object.values(rewardGraphs).flatMap((graph) => [graph.rewardKey, ...(graph.rewardKeys ?? []).map((key) => key.templateId)])
      .filter(Boolean).map((templateId) => templateId.toLowerCase())),
    loot,
    creativeInventory,
    challengeSchedules,
    challengeBundles,
    variantTokens,
    rewardGraphs,
    playerPerks
  };
});

// templateId -> {class, name, rarity}; an outfit whose hero wears a back bling built in also has backpackParts, and a
// back bling its CharacterParts as parts (tools/extractor).
export const athenaCosmetics = () => data().cosmetics;

// The back blings 3.0 (CL-3901517) split off outfits (Core-Backend #203): outfit templateId -> the back bling
// (AthenaBackpack template id) of the requesting build that took the place of the back bling the outfit wore built in on
// an earlier build and no longer does on this one. The outfits are the game data's: those whose hero wore a Backpack part
// on an earlier build (2.5's HS_032_Athena_Commando_M_Medieval wore Male_Commando_10) and doesn't on this one. Their back
// bling is the one wearing that same part (3.0's BID_001_BlueSquire wears Male_Commando_10). 3.0 remade three parts,
// though: the Ski Dudes' and Ski Girls' back blings share the Ski Dudes' Male_Commando_13 (the Ski Girls wore
// Female_Commando_08) and Raptor's wears Male_Commando_UR01_ATH (Raptor wore Male_Commando_UR01). Where the part names
// no one back bling, the back bling is the one whose asset name (BID_<n>_<name>) the outfit's asset or display name holds,
// the longest such name: BID_014_SkiGirl for CID_061_Athena_Commando_F_SkiGirl, BID_015_SkiGirl_USA for its _USA,
// BID_005_Raptor for "Raptor". Empty for builds with no such back bling.
const nameKey = (text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, "");
const splitBackpacks = perBuild(() => {
  const cosmetics = athenaCosmetics();
  const backpacks = Object.entries(cosmetics).filter(([, cosmetic]) => cosmetic.parts?.length)
    .map(([id, cosmetic]) => ({ id, parts: cosmetic.parts, key: nameKey(id.split(":")[1].replace(/^bid_\d+_/, "")) }));
  const result = {};
  if (!backpacks.length) return result;
  const earlier = dataBuilds.filter((build) => Number(build) < Number(activeBuild()));
  for (const build of earlier) {
    for (const [outfit, cosmetic] of Object.entries(inBuild(build, athenaCosmetics))) {
      const worn = new Set(cosmetics[outfit]?.backpackParts ?? []);
      const split = (cosmetic.backpackParts ?? []).filter((part) => !worn.has(part));
      if (!split.length || result[outfit.toLowerCase()]) continue;
      const byPart = backpacks.filter((backpack) => backpack.parts.some((part) => split.includes(part)));
      const names = [nameKey(outfit.split(":")[1]), nameKey(cosmetics[outfit]?.name ?? cosmetic.name ?? "")];
      const byName = (byPart.length ? byPart : backpacks).filter((backpack) => names.some((name) => name.includes(backpack.key)))
        .sort((a, b) => b.key.length - a.key.length);
      const backpack = byPart.length === 1 ? byPart[0] : byName[0];
      if (backpack) result[outfit.toLowerCase()] = backpack.id;
    }
  }
  return result;
});
export const splitOffBackpacks = (outfitId) => [splitBackpacks()[String(outfitId).toLowerCase()]].filter(Boolean);

// The item shop's display assets (FortMtxOfferData with Battle Royale tile art) by the cosmetic the extractor matched
// them to, as object paths: "AthenaGlider:glider_voyager" -> "/Game/Catalog/DisplayAssets/DA_Featured_GliderVoyager.DA_Featured_GliderVoyager".
export const athenaDisplayAssets = () => data().displayAssets;

export const getAthenaQuest = (questId) => data().quests[String(questId).toLowerCase()];
export const athenaTransientQuests = () => Object.values(data().quests).filter(({ type }) => type === "AthenaTransientQuest");

export const athenaDailyIds = () => data().dailies;
// 11.20's (Quest_S11_Daily_*): a daily of one season's own, that season's or any. 13.00's (CL-13649278) are its Quick
// Challenges, Quest_S13_Repeatable_* (Athena/Items/Quests/RepeatableQuests, AthenaDailyQuestDefinition): its Quest_S12_Daily_*
// are all at weight 0.
export const isSeasonDaily = (questId, season = "[0-9]+") => new RegExp(`^quest_s${season}_(daily|repeatable)_`, "i").test(String(questId));
// The dailies the build's season deals. Season 14's (CL-14211474) Quick Challenges are 35 of Quest_S13_Repeatable_* and five Quest_Repeatable_*,
// none by its own number, so a season with their card (repeatableDailies) also deals every daily its data gives a weight.
export const seasonDailyIds = () => athenaDailyIds().filter((id) => isSeasonDaily(id, athenaSeason()?.seasonNumber)
  || (athenaSeason()?.repeatableDailies && dailyWeight(id) > 0));

export const athenaBattlePassDailyIds = () => data().battlePassDailies;

// 12.00's (CL-11556442) Quest_BR_Creative_PlaytimeTracker_0 to _4 (Athena/Items/Quests/Creative/Playtime).
export const athenaCreativePlaytimeIds = () => data().creativePlaytime;

export const isHeldCountedItem = (templateId) => data().heldCountedItems.has(String(templateId).toLowerCase());
export const isStyleQuest = (questId) => data().styleQuests.has(String(questId).toLowerCase());
export const isObjectiveItem = (templateId) => data().objectiveItems.has(String(templateId).toLowerCase());
export const isRewardGraphKey = (templateId) => data().rewardGraphKeys.has(String(templateId).toLowerCase());

// A daily's chance against the others (FortQuestItemDefinition Weight, 1 unless the asset says).
export const dailyWeight = (questId) => getAthenaQuest(questId)?.weight ?? 1;

// 11.00's XP-only season (AthenaSeason11 bXpOnlySeason) levels on past its curve's last row (99, so level 100 and on) on
// SeasonXpOnlyExtendedCurve (Athena_Season11_ExtendedXP: 100 to 999, each XpPerLevel until UntilLevel), to level 1,000.
function withExtendedLevels(levels, season) {
  if (!season?.xpOnlySeason || !season.extendedLevels?.length || !levels.length) return levels;
  const last = levels[levels.length - 1];
  let xpTotal = last.xpTotal + last.xpToNextLevel;
  const extended = season.extendedLevels.filter(({ level }) => level > last.level).map(({ level, xpToNextLevel }) => {
    const row = { level, xpToNextLevel, xpTotal };
    xpTotal += xpToNextLevel;
    return row;
  });
  return [...levels, ...extended];
}

// SeasonXpTable (FAthenaLevelUpData): [{level, xpToNextLevel, xpTotal, chaseReward?}], by level.
export const seasonLevels = () => data().levels;

// Rows Epic corrected in the next build, given as that build has them (Core-Backend #221). 3.0's (CL-3901517)
// complete_athena_with_a_killingblow, the Tier 100 challenges' "Play matches with at least one elimination", has the
// squad rows' ContextTags (Athena.Playlist.Squad, as complete_athena_squad_top_3 beside it), so only a squad match
// counted, though the challenge names no mode; 3.1's AthenaObjectiveStatTable has Athena.Playlist, any match.
const correctedStats = { complete_athena_with_a_killingblow: { "athena.playlist.squad": "Athena.Playlist" } };
export function athenaObjectiveStat(stat) {
  const name = String(stat).toLowerCase();
  const row = data().objectiveStats[name];
  const contextTags = row && correctedStats[name]?.[String(row.contextTags).toLowerCase()];
  return contextTags ? { ...row, contextTags } : row;
}

// The season's Battle Pass, from 1.11 (CL-3807424, Season 2; tools/extractor): AthenaSeason2 (UAthenaSeasonItemDefinition)
// {seasonNumber, numSeasonLevels, numBookLevels, storefront, bookLevels: [{level, xpToNextLevel, xpTotal}] (BookXpCurve,
// the Battle Stars each tier takes), seasonRewards, bookFreeRewards, bookPaidRewards: [{level, rewards: [{templateId,
// quantity}]}] (SeasonXpScheduleFree: what reaching a season level gives; BookXpScheduleFree / BookXpSchedulePaid: what
// reaching a tier gives the free pass and the Battle Pass)}. Undefined for 1.8 to 1.10, Season 1's builds, whose
// AthenaGameData names the season levels itself and which have no Battle Pass.
export const athenaSeason = () => data().season;

// The season of a data build's athena data. Work across every build (profiles/seasons.js buildOfSeason, battlepass/reset.js)
// reads it through the per-build cache: a fresh read of each build's athena.json took about 40 ms a build, so a first
// catalog that set up an account's locker read them all several times over and held the event loop for seconds
// (Core-Backend #467).
export const athenaSeasonOf = (build) => inBuild(build, athenaSeason);

// Every data build's athena data, read once the backend listens, a build per event loop turn, after
// gamedata/templates.js prepareForeignTemplates: the first locker set up reads them all (profiles/athena.js neverGivenTemplate,
// splitOffBackpacks above, buildOfSeason), so a first catalog or QueryProfile doesn't read them while a client waits.
export async function prepareAthenaData() {
  for (const build of dataBuilds) {
    inBuild(build, data);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

// Battle Royale's loot tables, whole (tools/extractor): {"/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client":
// {<row name>: {<property>: value}}, ...}, every property in the form UDataTable::CreateTableFromJSONString reads. Only
// the builds whose data was extracted with them have them (1.11 and 2.1); the others get {}.
export const athenaLootTables = () => data().loot;

// The Creative inventory's list, {table, rows}, in the same form (tools/extractor; events/creativeinventory.js). 11.11's data has it,
// undefined without.
export const athenaCreativeInventory = () => data().creativeInventory;

// Season 3's challenges (3.0, tools/extractor; profiles/challenges.js), by id: the schedules the season grants
// ({category, bundles: [{bundle, unlockType, unlockValue}]}) and their bundles ({quests: [{quest, grantWithBundle}],
// completionThreshold, completionRewards, visualStyle}). Empty for earlier builds.
export const athenaChallengeSchedules = () => data().challengeSchedules;
export const athenaChallengeBundles = () => data().challengeBundles;

// 11.31's (CL-10800459) reward graphs (tools/extractor; profiles/rewardgraphs.js), by asset name (winterfest: the Winterfest
// Lodge): {calendarEventName, eventFlag, rewardKey, rewardKeysInternally, rewardKeyMaxCount, rewardKeyInitialCount, nodes:
// [{node, keyCount, minKeyCountToUnlock, daysFromEventStartToUnlock, parentNodes, childNodes, rewards: [{templateId, quantity,
// giftBox, giftBoxParams}]}]}. Empty for builds whose data has none.
export const athenaRewardGraphs = () => data().rewardGraphs;

// 4.0's (CL-4039451) cosmetic variant tokens (tools/extractor; profiles/variants.js), by template id
// (CosmeticVariantToken:vtid_002_carbideblue_stage1): {cosmetic, channel, variant, giftBox}. Empty for earlier builds.
export const athenaVariantTokens = () => data().variantTokens;

// 12.20's Spy Games factions (tools/extractor; profiles/playerperks.js), by template id (PlayerTech:ptid_spyteam_01):
// {name, maxLevel}. Empty for earlier builds.
export const athenaPlayerPerks = () => data().playerPerks;
