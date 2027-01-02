import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// 16.20's (CL-15987165) hotfix of 15 April 2021, two days after Update v16.20 (its notes' list). The paks have every value as it was before, so a game server gets it as
// rows, by the season's day as Season 2's content updates (events/contentupdates.js); with the seasonal events off it stays in, as Epic left it.
// 16.30's paks (CL-16163563, 27 April) carry it: "16.30's" below is a value that changed there from 16.20's as the notes say. 🟡 is Core's own. 16.30 has more that no
// line of the notes names, not sent: the bows' drop weights, slower reloads of the Primal SMG, shorter AI bursts, the Recycler's damage to buildings.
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

// Damage "from 33/35/37/39 to 36/38/40/42", the Common one's 34: farther off 0.7 and 0.56 of it, to buildings the whole. Fire rate "from 1.97 to 2.47": FiringRate 1.25 and two
// shots at BurstFiringRate 7 make 1.94, and 1.5 makes 2.47. All of it is 16.30's.
const round = (value) => Number(value.toFixed(5));
const damages = (damage, long) => ({ DmgPB: damage, DmgMid: round(damage * 0.7), DmgLong: round(damage * long), DmgMaxRange: round(damage * long),
  EnvDmgPB: damage, EnvDmgMid: damage, EnvDmgLong: damage, EnvDmgMaxRange: damage });
const primalPistol = Object.entries({ C: 34, UC: 36, R: 38, VR: 40, SR: 42 }).flatMap(([rarity, damage]) => weaponRow("Pistol_Bone", rarity, { ...damages(damage, 0.56), FiringRate: 1.5 }));
// How fast shots open the spread and how fast it closes, a weapon's own curve by a factor of its rarity (each of 16.20's and 16.30's rows comes out exactly).
const heatColumns = ["HeatX1", "HeatY1", "HeatX2", "HeatY2", "HeatX3", "HeatY3", "CoolX1", "CoolY1", "CoolX2", "CoolY2", "CoolX3", "CoolY3"];
const heatRows = (name, curve, factors) => Object.entries(factors).flatMap(([rarity, factor]) =>
  weaponRow(name, rarity, Object.fromEntries(heatColumns.map((column, index) => [column, round(curve[index] * factor)]))));
// "Stats for all SMGs", 16.30's: fire rate, reload, the Makeshift one's spread, the Primal one's damage. The Submachine Gun of the loot (WID_Pistol_AutoHeavyPDW_Athena_C to _R and
// WID_Athena_SMG_VR and _SR) has Pistol_Light_PDW's rows, not those of its own name: fire rate +10 %, reload -9 % (millenium.org of that day, and the files).
const reloads = (name, times) => Object.entries(times).flatMap(([rarity, ReloadTime]) => weaponRow(name, rarity, { ReloadTime }));
const smgs = [...weaponRows("SMG_Scrap", ["C", "UC", "R"], { FiringRate: 10, Spread: 0.25 }), ...reloads("SMG_Scrap", { C: 2.2, UC: 2.1, R: 2 }),
  ...heatRows("SMG_Scrap", [2.9, 6.25, 3.6, 12.45, 4.7, 12.45, 2.9, 5.3, 3.5, 4.8, 4.7, 4.8], { C: 0.9, UC: 0.85, R: 0.8 }),
  ...Object.entries({ C: 18, UC: 19, R: 20, VR: 21, SR: 22 }).flatMap(([rarity, damage]) => weaponRow("SMG_Bone", rarity, { ...damages(damage, 0.45), FiringRate: 10 })),
  ...weaponRows("Pistol_Light_PDW", ["C", "UC", "R", "VR", "SR"], { FiringRate: 11 }), ...reloads("Pistol_Light_PDW", { C: 2.31, UC: 2.205, R: 2.1, VR: 1.995, SR: 1.89 }),
  ...heatRows("Pistol_Light_PDW", [3.5, 4, 3.65, 7, 4.35, 7, 3.5, 5.13, 3.65, 4.5, 4.35, 4.5], { C: 0.85, UC: 0.8, R: 0.75, VR: 0.7, SR: 0.65 })];
// The accuracy of the Makeshift Assault Rifle and Revolver, 16.30's: the spread itself is 16.20's, shots open it a fifth and a seventh less.
const makeshiftAccuracy = [...heatRows("Assault_Scrap_Auto", [2.85, 7, 4.1, 7, 5.5, 8, 2.85, 3.25, 2.1, 3.6, 5.5, 3.85], { C: 0.9, UC: 0.85, R: 0.8 }),
  ...heatRows("Pistol_Scrap", [3.15, 12.75, 6.5, 12.75, 6.5, 12.75, 3.15, 6, 6.5, 6, 6.5, 6], { C: 0.95, UC: 0.9, R: 0.85 })];
// Headshots "2.5", as 16.30's.
const bows = Object.entries({ Bow_Scrap: ["C", "UC"], Bow_Bone: ["R", "VR"], Bow_Metal: ["R", "VR"], Bow_Flame: ["VR", "SR"], Bow_Stink: ["VR", "SR"],
  Bow_Cluster: ["VR", "SR", "UR"], Bow_Shock: ["VR", "SR"], Bow_Grapple: ["VR"] }).flatMap(([name, rarities]) => weaponRows(name, rarities, { DamageZone_Critical: 2.5 }));
// Arrows and the Recycler's bombs, 16.30's: only an arrow from a bow drawn past 0.6 is faster.
const speeds = [["Default.Bow.ArrowSpeed.Generic", { 0.8: 35000, 1: 70000 }], ["Default.Junkgun.Projectile.InitialSpeed", { 0: 4150, 1: 4150 }],
  ["Default.Junkgun.Projectile.MaxSpeed", { 0: 4500, 1: 4500 }]]
  .flatMap(([row, keys]) => Object.entries(keys).map(([column, value]) => ({ table: projectileSpeeds, row, column, value })));
const weight = (table, row, value) => ({ table, row, column: "Weight", value, dataTable: true });
// "Doubled Crafting Parts in floor loot stacks": Animal Bones and Mechanical Parts, in 16.30's files by weight (0.11 and 0.21 before), still two a stack.
const craftingParts = [["02", 0.22], ["04", 0.42]].map(([row, value]) => weight(primalPackages, `WorldList.AthenaConsumables.${row}`, value));
// "Equalized Primal and Classic weapon drop rates to be more evenly spread out alongside Makeshift weapons": 16.30's, one weight a rarity in every list, the Makeshift weapons' own.
const listRows = (table, lists) => Object.entries(lists).flatMap(([list, rows]) => Object.entries(rows).map(([row, value]) => weight(table, `WorldList.AthenaLoot.Weapon.${list}.${row}`, value)));
const primalRows = { "04": 0.4, "05": 0.07 };
const primalHighRows = { ...primalRows, "06": 0.016, "07": 0.004 };
const classicRows = { "02": 0.4, "03": 0.07 };
const classicHighRows = { ...classicRows, "04": 0.016, "05": 0.004 };
const dropRates = [
  ...listRows(primalPackages, { Shotgun: primalRows, SMG: primalRows, AssaultAuto: primalRows, HighShotgun: primalHighRows, HighSMG: primalHighRows, HighAssaultAuto: primalHighRows }),
  ...listRows(lootPackages, { Shotgun: { "01": 0.4, "02": 0.07 }, HighShotgun: { "01": 0.4, "02": 0.07, "04": 0.016, "05": 0.004 }, Revolver: classicRows, SMG: { 11: 0.4, 12: 0.07 },
    HighSMG: classicHighRows, AssaultAuto: classicRows, HighAssaultAuto: classicHighRows }),
  // 🟡 The Primal Revolver at the Makeshift one's weights (0.2 and 0.08), and the classic Revolver's lists as often as that comes to. 16.30 has 16.20's values here (0.15, 0.02, 0.1,
  // 0.02; 0.04, 0.03), which doesn't say what the hotfix had.
  ...listRows(primalPackages, { AssaultAuto: { "09": 0.2, 10: 0.08 }, HighAssaultAuto: { 11: 0.2, 12: 0.08 } }),
  weight(lootTiers, "Loot_AthenaFloorLoot_03", 0.12), weight(lootTiers, "Loot_AthenaTreasure_09", 0.15)];

const hotfixRows = [...primalPistol, ...smgs, ...makeshiftAccuracy, ...bows, ...speeds, ...craftingParts, ...dropRates];

// A game server takes them when it starts.
export const update1620Rows = (changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) =>
  (Number(changelist) === update1620Build && hotfixOn(now, changelist, config) ? hotfixRows : []);
