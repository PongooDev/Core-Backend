import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// 16.20's (CL-15987165) hotfix of 15 April 2021, two days after Update v16.20 (its notes' list). The paks have every value as it was before, so a game server gets it as
// rows, by the season's day as Season 2's content updates (events/contentupdates.js); with the seasonal events off it stays in, as Epic left it.
export const update1620Build = 15987165;
const hotfixEvent = datedEvent("weaponHotfix1620");

export function weaponHotfixStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== update1620Build || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  return datedParts(datedWindows(hotfixEvent, datedSettings(config)[hotfixEvent.id], nowMs, seasonMoment(now, null, hotfixEvent.season, changelist).getTime()), nowMs, hotfixEvent.parts);
}
const hotfixOn = (now, changelist, config) => (!seasonalEventsOn() || (config?.mode ?? "auto") !== "auto"
  || (weaponHotfixStates(now, changelist, config)[0]?.events ?? []).length > 0);

const weapons = "/Game/Athena/Items/Weapons/AthenaRangedWeapons.AthenaRangedWeapons";
const primalPackages = "/PrimalGameplay/DataTables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootTiers = "/Game/Items/Datatables/AthenaLootTierData_Client.AthenaLootTierData_Client";
const projectileSpeeds = "/PrimalGameplay/DataTables/PrimalGameplayProjectileSpeed.PrimalGameplayProjectileSpeed";
const weaponRow = (name, rarity, values) => Object.entries(values).map(([column, value]) => ({ table: weapons, row: `${name}_Athena_${rarity}_Ore_T03`, column, value, dataTable: true }));
const weaponRows = (name, rarities, values) => rarities.flatMap((rarity) => weaponRow(name, rarity, values));

// Damage "from 33/35/37/39 to 36/38/40/42"; the Common one's, which no loot has, by the same step. Farther off it does 0.7 and 0.56 of it, as in the row. Fire rate "from 1.97 to
// 2.47": FiringRate 1.25 and two shots at BurstFiringRate 7 make 1.94, and 1.5 makes 2.47 (Millenium of that day has 20 %, too).
const primalPistol = Object.entries({ C: 34, UC: 36, R: 38, VR: 40, SR: 42 }).flatMap(([rarity, damage]) => weaponRow("Pistol_Bone", rarity,
  { DmgPB: damage, DmgMid: Number((damage * 0.7).toFixed(2)), DmgLong: Number((damage * 0.56).toFixed(2)), DmgMaxRange: Number((damage * 0.56).toFixed(2)), FiringRate: 1.5 }));
// "Submachine Gun" is the Pistol_AutoHeavyPDW in Season 6's loot.
const smgs = [...weaponRows("SMG_Scrap", ["C", "UC", "R"], { FiringRate: 10 }), ...weaponRows("SMG_Bone", ["C", "UC", "R", "VR", "SR"], { FiringRate: 10 }),
  ...weaponRows("Pistol_AutoHeavyPDW", ["C", "UC", "R", "VR", "SR"], { FiringRate: 11 })];
// 🟡 The notes give no amounts for the accuracy and the speeds. Core's: the Makeshift guns spread a seventh less, arrows and the Recycler's bombs fly a fifth faster.
const makeshiftAccuracy = [...weaponRows("Assault_Scrap_Auto", ["C", "UC", "R"], { Spread: 0.6, SpreadDownsights: 0.6 }),
  ...weaponRows("Pistol_Scrap", ["C", "UC", "R"], { Spread: 0.85, SpreadDownsights: 0.53 })];
const bows = Object.entries({ Bow_Scrap: ["C", "UC"], Bow_Bone: ["R", "VR"], Bow_Metal: ["R", "VR"], Bow_Flame: ["VR", "SR"], Bow_Stink: ["VR", "SR"],
  Bow_Cluster: ["VR", "SR", "UR"], Bow_Shock: ["VR", "SR"], Bow_Grapple: ["VR"] }).flatMap(([name, rarities]) => weaponRows(name, rarities, { DamageZone_Critical: 2.5 }));
const speeds = [["Default.Bow.ArrowSpeed.Generic", { 0: 4800, 0.2: 7200, 0.4: 12000, 0.6: 18000, 0.8: 36000, 1: 60000 }], ["Default.Junkgun.Projectile.InitialSpeed", { 0: 3780, 1: 3780 }],
  ["Default.Junkgun.Projectile.MaxSpeed", { 0: 4200, 1: 4200 }]]
  .flatMap(([row, keys]) => Object.entries(keys).map(([column, value]) => ({ table: projectileSpeeds, row, column, value })));
// "Doubled Crafting Parts in floor loot stacks": Animal Bones and Mechanical Parts.
const craftingParts = ["02", "04"].map((row) => ({ table: primalPackages, row: `WorldList.AthenaConsumables.${row}`, column: "Count", value: 4, dataTable: true }));
// "Equalized Primal and Classic weapon drop rates to be more evenly spread out alongside Makeshift weapons." 🟡 Without numbers, Core gives both the Makeshift weapon's weight of the same
// list and rarity (0.4 Uncommon, 0.07 Rare; the revolvers' 0.2 and 0.08), and the classic Revolver's own lists the tier weights that come to the same. Epic and Legendary have no
// Makeshift weapon and stay.
const weight = (table, row, value) => ({ table, row, column: "Weight", value, dataTable: true });
const dropRates = [
  ...["Shotgun", "HighShotgun", "SMG", "HighSMG", "AssaultAuto", "HighAssaultAuto"].flatMap((list) => [["04", 0.4], ["05", 0.07]].map(([row, value]) => weight(primalPackages, `WorldList.AthenaLoot.Weapon.${list}.${row}`, value))),
  ...[["AssaultAuto.09", 0.2], ["AssaultAuto.10", 0.08], ["HighAssaultAuto.11", 0.2], ["HighAssaultAuto.12", 0.08]].map(([row, value]) => weight(primalPackages, `WorldList.AthenaLoot.Weapon.${row}`, value)),
  ...[["SMG.11", 0.4], ["SMG.12", 0.07]].map(([row, value]) => weight(lootPackages, `WorldList.AthenaLoot.Weapon.${row}`, value)),
  weight(lootTiers, "Loot_AthenaFloorLoot_03", 0.12), weight(lootTiers, "Loot_AthenaTreasure_09", 0.15)];

const hotfixRows = [...primalPistol, ...smgs, ...makeshiftAccuracy, ...bows, ...speeds, ...craftingParts, ...dropRates];

// A game server takes them when it starts.
export const update1620Rows = (changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) =>
  (Number(changelist) === update1620Build && hotfixOn(now, changelist, config) ? hotfixRows : []);
