import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, mayHotfixFlag, wildWeek1Flag } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// 16.30's (CL-16163563, 27 April 2021) two hotfixes of May 2021. The paks have both ready and off, so a game server gets them as rows, by the season's day, as
// 16.20's (events/update1620.js). With the seasonal events off the first stays in, as Epic left it, and the Wild Week, an event, doesn't run.
// Epic gave next to no numbers: what is Core's own is marked 🟡.
export const update1630Build = 16163563;
// 16.40 (CL-16218553, 11 May 2021) came out in the Wild Week, with the Flare Gun's rows still at 0; the changes of 3 May are in its files.
const wildWeekBuilds = [update1630Build, 16218553];
const mayEvent = datedEvent("mayHotfix1630");
const wildEvent = datedEvent("wildWeek1_1630");

const statesOf = (event, of = [update1630Build]) => (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) => {
  if (!of.includes(Number(changelist)) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  return datedParts(datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season, changelist).getTime()), nowMs, event.parts);
};
export const mayHotfixStates = statesOf(mayEvent);
export const wildWeek1States = statesOf(wildEvent, wildWeekBuilds);
const isOn = (states, flag) => (states[0]?.events ?? []).some(({ eventType }) => eventType === flag);

const primalPackages = "/PrimalGameplay/DataTables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootTiers = "/Game/Items/Datatables/AthenaLootTierData_Client.AthenaLootTierData_Client";
const fireDamage = "/Game/Curie/DataTables/CurieDamage.CurieDamage";
const fireSpread = "/Game/Curie/Curves/CurieElementPropagationCurveTable.CurieElementPropagationCurveTable";
const weights = (table, rows) => Object.entries(rows).map(([row, value]) => ({ table, row, column: "Weight", value, dataTable: true }));

// 3 May 2021 (Epic's notes of that day, by charlieintel.com and sportskeeda.com): the Tactical Shotgun and the Infantry Rifle unvaulted, twice the crafting parts on the
// floor, half again the Mechanical Parts from vehicles, better loot from fishing, supply drops and bunker chests.
const unvaulted = weights(lootPackages, {
  // 🟡 The weights the lists' other weapons have by rarity in these paks: 0.4 Uncommon, 0.07 Rare, 0.016 Epic, 0.004 Legendary.
  "WorldList.AthenaLoot.Weapon.Shotgun.08": 0.4, "WorldList.AthenaLoot.Weapon.Shotgun.06": 0.07,
  "WorldList.AthenaLoot.Weapon.HighShotgun.08": 0.4, "WorldList.AthenaLoot.Weapon.HighShotgun.06": 0.07,
  "WorldList.AthenaLoot.Weapon.HighShotgun.09": 0.016, "WorldList.AthenaLoot.Weapon.HighShotgun.10": 0.004,
  "WorldList.AthenaLoot.Weapon.AssaultAuto.22": 0.4, "WorldList.AthenaLoot.Weapon.AssaultAuto.23": 0.07,
  "WorldList.AthenaLoot.Weapon.HighAssaultAuto.24": 0.4, "WorldList.AthenaLoot.Weapon.HighAssaultAuto.25": 0.07,
  "WorldList.AthenaLoot.Weapon.HighAssaultAuto.26": 0.016, "WorldList.AthenaLoot.Weapon.HighAssaultAuto.27": 0.004 });
const parts = weights(primalPackages, {
  // By weight, as 16.30's own files took the doubling of 15 April (0.11 and 0.21 on 16.20).
  "WorldList.AthenaConsumables.02": 0.44, "WorldList.AthenaConsumables.04": 0.84,
  // One part from a vehicle in ten hits, now 0.15.
  "WorldList.MechanicalParts.Cars.01": 0.15, "WorldList.MechanicalParts.Cars.02": 0.85,
  "WorldList.MechanicalParts.LargeCars.01": 0.15, "WorldList.MechanicalParts.LargeCars.02": 0.85 });
// 🟡 Core's: half the junk from a fishing spot, and a Legendary as likely as an Epic in supply drops and bunker chests.
const betterLoot = [
  ...weights(lootTiers, { Loot_AthenaFlopper_Default_04: 0.365, Loot_AthenaFlopper_Swamp_Default_04: 0.365 }),
  ...weights(lootPackages, { "WorldList.AthenaSupplyDrop.Weapon.Shotgun.04": 0.18, "WorldList.AthenaSupplyDrop.Weapon.Assault.02": 0.18, "WorldList.AthenaSupplyDrop.Weapon.SMG.04": 0.18,
    "WorldList.PrepperLoot.Weapons.03": 0.7, "WorldList.PrepperLoot.Weapons.06": 0.7, "WorldList.PrepperLoot.Weapons.09": 0.7, "WorldList.PrepperLoot.Weapons.14": 0.75 })];
const mayRows = [...unvaulted, ...parts, ...betterLoot];

// Wild Week 1, Fighting Fire with Fire, 6 to 13 May 2021 (fortnite.com and progameguides.com): the Flare Gun unvaulted, more Firefly Jars and Primal Flame Bows, and
// fire that spreads faster and is stronger. 🟡 Every amount is Core's: the Flare Gun and the Firefly Jar about half as common as Grenades (1.25, 0.9 in chests),
// Flame Bows four times as common as they were, fire that spreads twice as fast and does 15 instead of 10. The Flare Gun was not for competitive modes: their own tables
// (Playlists/Showdown's OverrideLootPackagesData) keep it at 0 in chests and supply drops, not on the floor (AthenaConsumables.57), so that row stays off.
const wildRows = [
  ...weights(lootPackages, {
    "WorldList.AthenaHighConsumables.67": 0.45, "WorldList.AthenaSupplyDropConsumables.57": 0.4,
    "WorldList.AthenaConsumables.56": 0.6, "WorldList.AthenaHighConsumables.66": 0.45, "WorldList.AthenaSupplyDropConsumables.56": 0.4 }),
  ...weights(primalPackages, {
    "WorldList.AthenaLoot.Weapon.HighCrossbow.04": 0.064, "WorldList.AthenaLoot.Weapon.HighCrossbow.08": 0.016,
    "WorldList.AthenaSupplyDrop.Weapon.Crossbow.01": 3, "WorldList.AthenaSupplyDrop.Weapon.Crossbow.05": 1,
    "WorldList.ApolloLoot.Weapon.AssaultAuto.05": 1.6 }),
  ...["DmgPB", "DmgMid", "DmgLong", "DmgMaxRange", "EnvDmgPB", "EnvDmgMid", "EnvDmgLong", "EnvDmgMaxRange"].map((column) => ({ table: fireDamage, row: "Curie_Fire", column, value: 15, dataTable: true })),
  ...Object.entries({ 0: 2, 1: 2, 5: 4, 20: 16, 40: 20, 100: 20 }).map(([column, value]) => ({ table: fireSpread, row: "Fire.PropagationRate", column, value }))];

// A game server takes them when it starts.
export function update1630Rows(changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) {
  if (!wildWeekBuilds.includes(Number(changelist))) return [];
  const staysIn = !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto";
  return [...(Number(changelist) === update1630Build && (staysIn || isOn(mayHotfixStates(now, changelist, config), mayHotfixFlag)) ? mayRows : []),
    ...(isOn(wildWeek1States(now, changelist, config), wildWeek1Flag) ? wildRows : [])];
}
