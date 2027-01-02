import { currentBuild, inBuild } from "../builds/context.js";
import { releasedOn } from "../builds/detect.js";
import { perBuild } from "../gamedata/read.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, movingCirclesFlag, season16FirstDay, spireQuestsFlag, springBreakoutFlag } from "./datedflags.js";
import { activeEventFlags, currentEventsConfig, seasonalEventsOn } from "./events.js";

// 16.10's (CL-15913292, Update v16.10, 30 March 2021) events:
// - The Spire quests (BattlepassS16's Season16_Tower_Schedule, CalendarEventTag EventFlag.Event_Spire_Challenges, CalendarEvent_Season16_Spire_Challenge).
//   QuestBundle_S16_Tower_00's first, "Unlocks 3/30" (DaysFromEventStart 14, so the event began with the season), only waits for its day (its stat's source
//   is Athena.Quests.Blank) and gives the next; Tower_01's, from quest 10, "Unlocks 4/14" (28), is the next update's: from quest 11 on they pay no XP yet, so
//   the days stop short of it. In between characters give quests in the match (profiles/athena.js countTransientQuests).
// - Spring Breakout (30 March to 7 April 2021, Screen Rant and Gfinity of that week; Epic's notes have the eggs, the Egg Launcher and Webster from 1 April). No calendar
//   event in the paks names it, so springBreakoutFlag is Core's own. All three ship off: the 66 BP_BGACSpawner_Eggs of
//   Apollo_ItemCollect roll Loot_ForagedItem_HopDrops, whose empty row _01 has weight 1 and whose row of eggs (_02) 0, and an egg's own group (Loot_GatheredItem_ShieldHops)
//   is at 0; Webster (WickedDuck) has Default.Lager.Event.Tandem.WickedDuck.Enabled at 0, and the Egg Launcher every weight.
// - Moving storm circles for the last two zones, "for a week", in non-competitive modes (the notes): movingCirclesFlag, Core's own too.
// - Sweaty Sands, Misty Meadows and Retail Row fortified: Apollo_POI_Foundations' BP_CalendarDynamicPOISelect actors (FTF01 Misty Meadows, FTF02 Sweaty Sands,
//   FTF03 Retail Row).
// Crafting (the notes, 30 March on, no event): Animal Bones and Mechanical Parts "as added floor loot", and costs by the Makeshift weapon's rarity: 2 from Common to
// Uncommon, 4 to Rare, 6 to Epic (MobileSyrup of that day; 16.20's and 16.30's own files). 16.10's paks still have weight 0 and 4 throughout.
// 16.20 (CL-15987165, 13 April 2021) has the same events and the unfinished egg rows of 16.10's files. Its Spire quests go on: QuestBundle_S16_Tower_01
// opens on day 28 and runs to the duel with Jonesy The First (quests 11 to 16); Tower_02's, "Unlocks 4/28/2021" (42), is the next update's.
// 16.30 (CL-16163563, 27 April 2021) has Tower_02's: what Tarana, Lara Croft, Raven, Cluck and Cobb know of Raz, then Glyph Master Raz himself and the Spire Artifact (quests 17 and 19
// to 21). Nothing comes after it. Its crafting costs are 2, 4 and 6 in its files. Its storm has the moving last circles in its own files (Default.SafeZone.ForceDistanceMin and
// _Max: 5625 for 8, 10000 for 9), and Spring Breakout is over, so neither event is for it.
export const update1610Build = 15913292;
const update1620Build = 15987165;
const update1630Build = 16163563;
// 16.40 (CL-16218553, 11 May 2021) has the same quests, assets, costs and storm.
const update1640Build = 16218553;
const builds = [update1610Build, update1620Build];
const spireBuilds = [...builds, update1630Build, update1640Build];
const spireEvent = datedEvent("spireQuests1610");
const springEvent = datedEvent("springBreakout1610");
const circlesEvent = datedEvent("movingCircles1610");
const dayMs = 24 * 60 * 60 * 1000;

const statesOf = (event, of = builds) => (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) => {
  if (!of.includes(Number(changelist)) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season, changelist).getTime());
  return datedParts(windows, nowMs, event.parts);
};
export const spireQuestStates = statesOf(spireEvent, spireBuilds);
export const springBreakoutStates = statesOf(springEvent);
export const movingCirclesStates = statesOf(circlesEvent);
export const fortifiedStates = statesOf(datedEvent("fortified1610"), spireBuilds);

const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
// The flags on now, for the athena profile's event schedules.
export const spireQuestFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) => flagsOf(spireQuestStates(now, changelist, config));

// "Unlocks 3/30", and the last day before "Unlocks 4/14"; on 16.20 that day, and the last before "Unlocks 4/28/2021"; on 16.30 that day, and the season's last;
// on 16.40 its first day, and the same last.
const spireDays = { [update1610Build]: { first: 14, last: 27 }, [update1620Build]: { first: 28, last: 41 }, [update1630Build]: { first: 42, last: 83 },
  [update1640Build]: { first: 56, last: 83 } };
// How many whole days the Spire quests' event has run, at least to the build's own day, as the weeks (profiles/challenges.js weekClock): null while it is off.
export function spireQuestDay(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!spireQuestFlagsNow(now, changelist, config).includes(spireQuestsFlag)) return null;
  const { first, last } = spireDays[Number(changelist)];
  const setting = datedSettings(config)[spireEvent.id];
  const days = setting.mode === "custom"
    ? first + Math.floor((now.getTime() - Date.parse(setting.schedule.find(({ step }) => step === "quests")?.startAt ?? "")) / dayMs)
    : Math.floor((Math.max(seasonMoment(now, null, spireEvent.season, changelist).getTime(), releasedOn(String(changelist))) - season16FirstDay) / dayMs);
  return Number.isFinite(days) && days >= 0 ? Math.min(days, last) : null;
}

const isOn = (states, flag, now, changelist, config) => builds.includes(Number(changelist))
  && [...flagsOf(states(now, changelist, config)), ...activeEventFlags(changelist)].includes(flag);

// 🟡 The weights and distances Epic's hotfixes set aren't kept anywhere. The Egg Launcher: one to two in a hundred of floor loot and chests, and in supply drops as
// often as the legendary Rocket Launcher. Every other launcher of the two lists is at 0 in both of 16.10's tables, so only eggs come from them.
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootTiers = "/Game/Items/Datatables/AthenaLootTierData_Client.AthenaLootTierData_Client";
const eggLauncherWeights = [
  ...[["Rocket", 16], ["HighRocket", 15]].flatMap(([list, first]) => [0.7, 0.25, 0.05].map((value, index) => [lootPackages, `WorldList.AthenaLoot.Weapon.${list}.${first + index}`, value])),
  [lootPackages, "WorldList.AthenaSupplyDrop.Weapon.Rocket.08", 0.25], [lootTiers, "Loot_AthenaFloorLoot_09", 0.15], [lootTiers, "Loot_AthenaTreasure_07", 0.03]];
// 16.20 has the Recycler in both lists (1 and 0.09 in all) and the lists themselves at 0.1 and 0.04. Beside it the Egg Launcher keeps its share of 16.10, and so does the Recycler its own.
const eggLauncherWeights1620 = eggLauncherWeights.map(([table, row, value]) => [table, row, ({ Loot_AthenaFloorLoot_09: 0.25, Loot_AthenaTreasure_07: 0.07 })[row]
  ?? Number((value * (row.includes(".HighRocket.") ? 0.0675 : row.includes(".Weapon.Rocket.") && !row.includes("SupplyDrop") ? 1.5 : 1)).toFixed(4))]);
const bouncyEggWeights = [[lootTiers, "Loot_ForagedItem_HopDrops_01", 0], [lootTiers, "Loot_ForagedItem_HopDrops_02", 1], [lootTiers, "Loot_GatheredItem_ShieldHops_01", 1]];
const lagerData = "/Lager/DataTables/LagerGameData.LagerGameData";
// Default.SafeZone.ForceDistanceMin and _Max, by the circle's number, are 0 throughout: each circle lies inside the last. Of Default.SafeZone.Count's ten the
// last two are 8 and 9. 16.30's paks move the same two: 5,625 for 8 and 10,000 for 9, the same in both rows. 🟡 That the week of 16.10 had these is Core's guess (16.20's paks are at 0
// again). The curves are linear between their keys, so 7 is pinned to 0 first.
const gameData = "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData";
const circleRows = ["Min", "Max"].flatMap((end) => [[7, 0], [8, 5625], [9, 10000]]
  .map(([circle, value]) => ({ table: gameData, row: `Default.SafeZone.ForceDistance${end}`, column: String(circle), value })));

// The paks of 16.10 have both rows at weight 0 and count 5; 16.20's have what Epic's hotfix had set by then, as they have the crafting costs below (2, 4 and 6).
const primalPackages = "/PrimalGameplay/DataTables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const craftingLootRows = [["02", 0.11], ["04", 0.21]].flatMap(([row, weight]) => [["Weight", weight], ["Count", 2]]
  .map(([column, value]) => ({ table: primalPackages, row: `WorldList.AthenaConsumables.${row}`, column, value, dataTable: true })));

// A RowUpdate can't set an ingredient's count, in an array of structs (16.10 0x36ECA0C), so this is the paks' own table whole (craftingformulas.json), names in
// English: no menu shows them, the crafted item's own is. CraftingFormulas_Showdown, Arena's, keeps its costs.
const craftingTable = "/PrimalGameplay/DataTables/CraftingFormulas.CraftingFormulas";
const craftingFormulas = perBuild((read) => read("craftingformulas", {}));
const craftingCosts = { UC: 2, R: 4, VR: 6 };
const craftingParts = ["Item.Ingredient.AnimalBones", "Item.Ingredient.MechanicalParts"];
export function update1610Tables(changelist = currentBuild()) {
  if (!spireBuilds.includes(Number(changelist))) return [];
  const rows = Object.entries(inBuild(String(changelist), craftingFormulas)).map(([Name, formula]) => {
    const cost = craftingCosts[/^(UC|VR|R)(?:Bone|Legacy)/.exec(Name)?.[1]];
    const RequiredIngredients = formula.RequiredIngredients.map((ingredient) => (cost && ingredient.IngredientTags.GameplayTags.some(({ TagName }) => craftingParts.includes(TagName))
      ? { ...ingredient, Count: cost } : ingredient));
    return { Name, ...formula, RequiredIngredients };
  });
  return rows.length ? [{ table: craftingTable, tableUpdate: true, rows }] : [];
}

// A game server takes them when it starts.
export const update1610Rows = (changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) => [
  ...(Number(changelist) === update1610Build ? craftingLootRows : []),
  ...(isOn(springBreakoutStates, springBreakoutFlag, now, changelist, config)
    ? [...[...bouncyEggWeights, ...(Number(changelist) === update1620Build ? eggLauncherWeights1620 : eggLauncherWeights)].map(([table, row, value]) => ({ table, row, column: "Weight", value, dataTable: true })),
      { table: lagerData, row: "Default.Lager.Event.Tandem.WickedDuck.Enabled", column: "0", value: 1 }] : []),
  ...(isOn(movingCirclesStates, movingCirclesFlag, now, changelist, config) ? circleRows : [])];
