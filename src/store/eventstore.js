import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { outWithBuild, releasedOn } from "../builds/detect.js";
import { blockbuster2018, cramSession2018, fortnitemares2018, frostnite2018, hitTheRoad, isEventActive, lobbySeason11, lobbySeason12, lobbySeason13, mutantStorms2018, roadTrip2018,
  spring2018, spring2019, spring2019Phase2, storm2018, talesOfBeyond, winter2017, yarrr2021 } from "../events/events.js";
import { cramSession2018End, cramSessionEventItems } from "../events/cramsession2018.js";
import { frostnite2018StoreEnd, frostniteEventItems } from "../events/frostnite2018.js";
import { hitTheRoad2019Active } from "../events/hittheroad.js";
import { isReleased } from "../gamedata/heroreleases.js";
import { getItem } from "../gamedata/items.js";
import { nextReplayOf, seasonMoment, weeklyStoreEnd } from "./itemshop.js";

// Save the World's Event Store, from 1.11 (CL-3807424): "A new store with items you can purchase using in-game
// currency! Play any mission and earn Seasonal Gold. Use this currency to snag some seasonal items or see what the
// weekly section has to offer. Items rotate weekly." It is the Loot tab's Event page, EventStoreRoot
// (UFortDirectAcquisitionWidgetBase), whose StorefrontNames are ["STWSpecialEventStoreFront",
// "STWRotationalEventStorefront"]. Its GenerateOfferWidget puts an offer of the first storefront in the left list,
// EVENT ITEMS (TileViewEventItems), and every other offer in the right one, WEEKLY ITEMS (TileViewWeeklyItems). The left
// list counts down to GetSeasonStoreEndDate and the right one to GetWeeklyStoreEndDate.
//
// Those two getters (UFortDirectAcquisitionWidgetBase::GetSeasonStoreEndDate / GetWeeklyStoreEndDate) read the
// calendar's client-events state by game mode (1.11 0x8016A0 / 0x8016D0, 2.1 sub_804F20 / sub_804F50, 2.2 sub_7E4020 /
// sub_7E4050, each passed the same Battle Royale flag): Battle Royale's seasonEnd and weeklyStoreEnd, Save the World's
// stwEventStoreEnd (FFortClientEventsState +0x168) and stwWeeklyStoreEnd (+0x170). Without those both headers showed
// 0:00 (Core-Backend #169). The calendar sends them while the store is open (eventStoreEnds):
// - stwEventStoreEnd, EVENT ITEMS: Survive the Holidays' end, on Season 2's replay (store/itemshop.js nextReplayOf):
//   "The Save the World winter event has been extended until January 24" (2.2.0's notes), "ends on January 25"
//   (2.3.0's), so the end of 24 January 2018 (🟡: the hour is Core's). Once the replay passes it, it counts to the
//   next cycle's, when the replay comes round to it again.
// - stwWeeklyStoreEnd, WEEKLY ITEMS: the weekly rotation's end, the item shop's weeklyStoreEnd that storeWeek keys the
//   week's offers by, so the items change when it reaches 0:00.
//
// An offer's "N left" is its purchase limit less what the account bought (1.11 0x7FF7A1C0AC00): the offer's metaInfo
// "EventLimit" (none, or 0, is no limit), and the EventPurchaseTracker:generic_instance item (FortEventPurchaseTrackerItem,
// EFortItemType 0x41) in profile0 whose event_instance_id is the offer's metaInfo "PurchaseLimitingEventId" (compared
// case-insensitively, 0x7FF7A1C01490); the count is that item's event_purchases[offerId]. An offer with a limit but no
// PurchaseLimitingEventId, or no tracker for it, shows nothing left, so profile0 always holds both trackers while the
// event runs (ensureEventPurchaseTrackers, from QueryProfile). The weekly offers' ids carry their week, so one tracker
// serves every week and a new week starts with nothing bought.
//
// Prices are in Seasonal Gold (AccountResource:eventcurrency_scaling, "Seasonal Gold", the gold bars), which the store
// shows with the price item's icon. Epic's catalog held the offers, not the paks; the prices and limits are the ones the
// 1.11 store showed (Core-Backend #144's reference screenshot: Sarah Claus 3,200, Copper Ralphie's Revenge 2,000, Copper
// Stabsworth the III 1,680 with 2 left, Skirmisher Edge 2,800; Survivor 250 with 2 left, Survivalist Jonesy 400, ten Epic
// Flux 75 with 5 left, ten Rare Flux 30 with 10 left), else the Fortnite Wiki's Event Store tiers (Exchange: legendary
// survivor 700, legendary hero 2,800, legendary schematic 1,680, epic schematic 600, ten Pure Drops of Rain 50, ten
// Lightning in a Bottle 100, ten Eyes of the Storm 150, ten Storm Shards 200, five Legendary Flux 75). Which other items
// the event and the weeks sold is Core's choice (🟡).
//
// The weekly section also sells for Daily Coins (Core-Backend #173). 1.11's notes: "These items can be purchased with new
// currencies: Seasonal Gold and Daily Coins ... Daily Coins are earned by completing Daily Quests", 100 a daily quest
// (1.11's dailies). Daily Coins are AccountResource:specialcurrency_daily (SpecialCurrency_Daily, "Special currency used
// to purchase items from the Event Store"), and EventStoreRoot's Update Currency (1.11 to 2.2) shows its balance
// (TextDailyCoin) beside Seasonal Gold's (TextGoldBar). Epic's Daily Coin offers were a week's legendary schematics for
// 700 each: 8.00's notes move "Daily Coin offers from the Weekly Store" from 700 Daily Coins to 1,680 Gold (a legendary
// schematic's Gold price), and the issue's screenshot of a later store shows a legendary weapon (Copper Socket Slugger)
// and a legendary trap (Healing Pad) for 700 each. So every week a legendary weapon and a legendary trap schematic sell
// for 700 Daily Coins, one of each; which ones 1.11 to 2.2's weeks sold isn't recorded, so the picks are Core's (🟡).
export const seasonalGold = "AccountResource:eventcurrency_scaling";
export const dailyCoins = "AccountResource:specialcurrency_daily";
export const eventStorefront = "STWSpecialEventStoreFront";
export const weeklyStorefront = "STWRotationalEventStorefront";
export const eventPurchaseTracker = "EventPurchaseTracker:generic_instance";
// The trackers' event_instance_id, each storefront's offers' PurchaseLimitingEventId.
export const eventStoreInstance = "Winter2017.STWSpecialEventStoreFront";
export const weeklyStoreInstance = "Winter2017.STWRotationalEventStorefront";

// Survive the Holidays' offers, for as long as it runs.
const eventItems = [
  { templateId: "Hero:hid_ninja_013_sr_t01", price: 3200, limit: 1 },
  { templateId: "Schematic:sid_sniper_bbgun_sr_ore_t01", price: 2000, limit: 1 },
  { templateId: "Schematic:sid_edged_sword_light_sr_ore_t01", price: 1680, limit: 2 },
  { templateId: "Hero:hid_ninja_009_sr_t01", price: 2800, limit: 1 },
  { templateId: "Worker:workerbasic_sr_t01", price: 700, limit: 1 },
  // "V-Bucks are sold on packs of 10 and each cost 50 Seasonal Gold", 500 V-Bucks in all (Free the V-Bucks' Event Store page), this event only.
  { templateId: "Currency:mtxgiveaway", quantity: 10, price: 50, limit: 50 }
];

// Every week's: a Survivor and Epic and Rare Flux; and the week's picks: a legendary and a rare hero, a legendary and an
// epic schematic, and two of the resources.
const weeklyStaples = [
  { templateId: "Worker:workerbasic_vr_t01", price: 250, limit: 2 },
  { templateId: "AccountResource:reagent_evolverarity_vr", quantity: 10, price: 75, limit: 5 },
  { templateId: "AccountResource:reagent_evolverarity_r", quantity: 10, price: 30, limit: 10 }
];
// Content Update v4.20 (22 May 2018): "Doubled the Weekly Limit for Flux in the Weekly Store"; Update v4.3 (30 May): "Added Legendary
// Flux to the Event Store". 4.4 (CL-4117433) is Core's first build after both, so from it the Epic and Rare Flux are ten and twenty a week,
// the Fortnite Wiki's stock, and Legendary Flux is there every week (5 for 75, ten a week by the wiki). Season 4's weeks had it from
// the start, five a week (season4Weekly); no earlier recording shows it.
const legendaryFluxBuild = 4117433;
const weeklyStaplesNow = () => (Number(currentBuild()) >= legendaryFluxBuild
  ? [...weeklyStaples.map((item) => (item.templateId.includes("reagent_evolverarity") ? { ...item, limit: item.limit * 2 } : item)),
    { templateId: "AccountResource:reagent_evolverarity_sr", quantity: 5, price: 75, limit: 10 }]
  : weeklyStaples);
// 4.2's (CL-4072250) Perk Recombobulator: "Perk resources will be in the Event Store (available Wed., May 16 at 8pm ET)",
// so from 4.2 every week also sells RE-PERK! (AccountResource:reagent_alteration_generic, which changes a perk and pays
// part of every upgrade) and the four PERK-UP! (reagent_alteration_upgrade_uc to _sr, a perk's next rarity). The
// elemental ones (FIRE-UP!, AMP-UP!, FROST-UP!) are the Elemental Storm alerts' rewards and the elemental husk quests'.
// On Season 4 they were Event Items (blockbusterPerks). From 5.0 the amounts and prices are the Weekly Store's as players recorded them (200 RE-PERK! for 100 Gold, ten a week; 60 Uncommon for
// 125 and 90 Rare for 200, five a week; 150 Epic for 450, eight; 230 Legendary for 920, four: the Fortnite Wiki's Exchange). 🟡 Those
// records have no date.
// 4.1's paks have the same resources unnamed (PP.Generic, PP.Upgrade.*), so they are gated on 4.2's build, not the data.
export const perkResourcesBuild = 4072250;
const perkResources = [
  { templateId: "AccountResource:reagent_alteration_generic", quantity: 200, price: 100, limit: 10 },
  { templateId: "AccountResource:reagent_alteration_upgrade_uc", quantity: 60, price: 125, limit: 5 },
  { templateId: "AccountResource:reagent_alteration_upgrade_r", quantity: 90, price: 200, limit: 5 },
  { templateId: "AccountResource:reagent_alteration_upgrade_vr", quantity: 150, price: 450, limit: 8 },
  { templateId: "AccountResource:reagent_alteration_upgrade_sr", quantity: 230, price: 920, limit: 4 }
];
// 5.0 (CL-4204761, CL-4214610; Update v5.00's notes, Core-Backend #300): "The Persistent Weekly Store now offers RE-PERKs,
// Uncommon PERK-UPs and Rare PERK-UPs." So from 5.0 those three are the weekly section's perk staples, and the Epic and
// Legendary PERK-UP! leave it (the Horde's alerts and Road Trip's rewards give them); the store also opens on 5.0 with no
// event running (hasEventStore), its event section empty then, as the weekly section is persistent. 🟡 Amounts, prices
// and limits stay 4.2's (Core's).
export const persistentWeeklyBuild = 4204761;
const persistentPerks = ["AccountResource:reagent_alteration_generic", "AccountResource:reagent_alteration_upgrade_uc",
  "AccountResource:reagent_alteration_upgrade_r"];
const perksNow = () => (Number(currentBuild()) >= persistentWeeklyBuild
  ? perkResources.filter(({ templateId }) => persistentPerks.includes(templateId))
  : []);
const weeklyResources = [
  { templateId: "AccountResource:reagent_c_t01", quantity: 10, price: 50, limit: 10 },
  { templateId: "AccountResource:reagent_c_t02", quantity: 10, price: 100, limit: 5 },
  { templateId: "AccountResource:reagent_c_t03", quantity: 10, price: 150, limit: 3 },
  { templateId: "AccountResource:reagent_c_t04", quantity: 10, price: 200, limit: 2 }
];
// Season 4's week, from recordings of the store: 4.1's (youtu.be/i4fVm14c96g, 9 May 2018, "7 Days" left) and 4.2's
// (youtu.be/8sTQnduP9Ck, 16 May). Both list, under the featured weapon: an Epic Schematic pack, Legendary Flux, Armory Slots, two
// epics for 600 (three each), an epic Survivor, all four evolution materials, Epic and Rare Flux, a rare hero, an uncommon one, and a
// legendary weapon and trap for Daily Coins. The Epic Schematic is "Unlimited": it has no limit. 4.0's (youtu.be/E1xd1k7l-ps, 1 May) has
// the same first rows. Content Update v4.20 doubled Flux after these weeks, so from 4.4 it is twice as many.
// 4.1 and 4.2 were each out for the one week recorded, so they always sell it; 4.0 and 4.4 to 4.5 pick theirs (🟡 only the kinds are known).
const season4Weekly = (picks) => {
  const flux = Number(currentBuild()) >= legendaryFluxBuild ? 2 : 1;
  return [
    { templateId: "CardPack:cardpack_schematic_vr", price: 1000 },
    { templateId: "AccountResource:reagent_evolverarity_sr", quantity: 5, price: 75, limit: 5 * flux },
    { templateId: "Token:accountinventorybonus", price: 25, limit: 10 },
    ...picks.epics.map((templateId) => ({ templateId, price: 600, limit: 3 })),
    { templateId: "Worker:workerbasic_vr_t01", price: 250, limit: 2 },
    { templateId: "AccountResource:reagent_c_t04", quantity: 10, price: 200, limit: 1 },
    { templateId: "AccountResource:reagent_c_t03", quantity: 10, price: 150, limit: 2 },
    { templateId: "AccountResource:reagent_c_t02", quantity: 10, price: 100, limit: 3 },
    { templateId: "AccountResource:reagent_evolverarity_vr", quantity: 10, price: 75, limit: 5 * flux },
    { templateId: "AccountResource:reagent_c_t01", quantity: 10, price: 50, limit: 4 },
    { templateId: picks.rareHero, price: 400, limit: 1 },
    { templateId: "AccountResource:reagent_evolverarity_r", quantity: 10, price: 30, limit: 10 * flux },
    { templateId: picks.uncommonHero, price: 160, limit: 1 },
    ...picks.coins.map((templateId) => ({ templateId, price: 700, limit: 1, currency: dailyCoins }))
  ];
};
const season4Recorded = {
  4053532: {
    epics: ["Schematic:sid_piercing_spear_military_vr_ore_t01", "Schematic:sid_assault_semiauto_vr_ore_t01"],
    rareHero: "Hero:hid_outlander_zonepistol_r_t01",
    uncommonHero: "Hero:hid_outlander_zoneharvest_uc_t01",
    coins: ["Schematic:sid_shotgun_heavy_sr_ore_t01", "Schematic:sid_floor_flamegrill_sr_t01"]
  },
  4072250: {
    epics: ["Schematic:sid_piercing_spear_vr_ore_t01", "Defender:did_defenderassault_basic_m_vr_t01"],
    rareHero: "Hero:hid_constructor_hammertank_r_t01",
    uncommonHero: "Hero:hid_outlander_zoneharvest_uc_t01",
    coins: ["Schematic:sid_blunt_light_rocketbat_sr_ore_t01", "Schematic:sid_floor_freeze_sr_t01"]
  }
};
// The core heroes and weapons: no founders', platform, Halloween, holiday, Scavenger or Vindertech ones.
const coreHeroes = [
  "commando_007", "commando_008", "commando_009", "commando_010", "commando_gcgrenade", "commando_grenadegun",
  "commando_grenademaster", "commando_gunheadshot", "commando_guntough", "commando_shockdamage",
  "constructor_007", "constructor_008", "constructor_009", "constructor_010", "constructor_basebig", "constructor_basehyper",
  "constructor_hammerplasma", "constructor_hammertank", "constructor_plasmadamage", "constructor_rushbase",
  "ninja_007", "ninja_008", "ninja_009", "ninja_010", "ninja_slashbreath", "ninja_slashtail", "ninja_smokedimmak",
  "ninja_starsassassin", "ninja_starsrain", "ninja_swordmaster",
  "outlander_007", "outlander_008", "outlander_009", "outlander_010", "outlander_punchdamage", "outlander_punchphase",
  "outlander_spherefragment", "outlander_zonefragment", "outlander_zoneharvest", "outlander_zonepistol"
];
const coreWeapons = [
  "assault_auto", "assault_burst", "assault_doubleshot", "assault_hydra", "assault_lmg", "assault_raygun", "assault_semiauto",
  "assault_singleshot", "assault_surgical", "blunt_club_light", "blunt_hammer_heavy", "blunt_hammer_rocket",
  "blunt_light_rocketbat", "blunt_light", "blunt_medium", "edged_axe_heavy", "edged_axe_light", "edged_axe_medium_laser",
  "edged_axe_medium", "edged_scythe_laser", "edged_scythe", "edged_sword_heavy", "edged_sword_hydraulic",
  "edged_sword_medium_laser", "edged_sword_medium", "launcher_grenade", "launcher_hydraulic", "launcher_rocket",
  "piercing_spear_laser", "piercing_spear_military", "piercing_spear", "pistol_auto", "pistol_autoheavy", "pistol_bolt",
  "pistol_gatling", "pistol_handcannon_semi", "pistol_handcannon", "pistol_hydraulic", "pistol_rapid", "pistol_rocket",
  "pistol_semiauto", "pistol_space", "pistol_zapper", "shotgun_auto", "shotgun_break_ou", "shotgun_break", "shotgun_heavy",
  "shotgun_longarm", "shotgun_minigun", "shotgun_semiauto", "shotgun_standard", "shotgun_tactical_precision", "sniper_amr",
  "sniper_auto", "sniper_boltaction_scope", "sniper_hydraulic", "sniper_shredder", "sniper_standard_scope",
  "sniper_standard", "sniper_tripleshot"
];
// The core traps: no holiday (falling ceiling, freeze) ones.
const coreTraps = [
  "ceiling_electric_aoe", "ceiling_electric_single", "ceiling_gas", "floor_health", "floor_launcher", "floor_spikes",
  "floor_spikes_wood", "floor_ward", "wall_darts", "wall_electric", "wall_launcher", "wall_light", "wall_wood_spikes"
];
const weeklyPicks = [
  { pool: coreHeroes.map((name) => `Hero:hid_${name}_sr_t01`), price: 2800, limit: 1 },
  { pool: coreWeapons.map((name) => `Schematic:sid_${name}_sr_ore_t01`), price: 1680, limit: 1 },
  { pool: coreWeapons.map((name) => `Schematic:sid_${name}_vr_ore_t01`), price: 600, limit: 1 },
  { pool: coreHeroes.map((name) => `Hero:hid_${name}_r_t01`), price: 400, limit: 1 }
];
// The week's Daily Coin offers, while the build's data has Daily Coins. 8.00's notes: "Removed Daily Coins ... Daily Quests now award 240 Gold
// instead of 100 Daily Coins. Daily Coin offers from the Weekly Store now cost Gold", 1,680 for 700, so from 8.00 (CL-5203069) they do.
const dailyCoinsEndBuild = 5203069;
const dailyCoinOffers = () => (Number(currentBuild()) >= dailyCoinsEndBuild
  ? dailyCoinPicks.map(({ currency, ...offer }) => ({ ...offer, price: 1680 })) : dailyCoinPicks);
const dailyCoinPicks = [
  { pool: coreWeapons.map((name) => `Schematic:sid_${name}_sr_ore_t01`), price: 700, limit: 1, currency: dailyCoins },
  { pool: coreTraps.map((name) => `Schematic:sid_${name}_sr_t01`), price: 700, limit: 1, currency: dailyCoins }
];

// 2.3 (CL-3847564) keeps the store through the storms' return (events/mutantstorms.js): "Put it towards those evolution
// materials in the Event Store with weekly rotating items", "Event Store has been updated! The Legendary Hydra Transform
// Key is available in the Event Store! The Event Store also offers Legendary Constructor BASE Hype", and "All missions
// will continue to award Seasonal Gold, and Daily Quests will continue to award Daily Coins. Seasonal Gold will reset
// once the Spring Event starts". So on 2.3 its event items are those two (Hydra Assault Weapon Transform Schematic,
// ConversionControl:CCK_Ranged_Assault_Hydra_Consumable_SR, at a legendary schematic's 1,680; BASE Hype,
// HID_Constructor_RushBase_F_SR, at a legendary hero's 2,800; one each, 🟡), counted by trackers of their own event
// (MutantStorms2018.*), the weekly section as before. The storms ran until 2.5 turned their tickets into llamas
// (events/stormllamas.js; 13 February 2018), which the event items count down to (🟡: the hour is Core's).
//
// 2.4 (CL-3858292) keeps the store and its two event items (2.4's data names the key "Hydra Transform Key"). Its notes
// add one: "The Cozy Campfire trap schematic is available through the Event Store", but 2.4's paks have no Save the
// World Cozy Campfire (no schematic or trap item but Battle Royale's TID_Floor_Player_Campfire_Athena), so there is
// nothing to sell and the store leaves it out.
//
// 2.4.2 (CL-3870737) has it: SID_Floor_Campfire_R/VR/SR (TID_Floor_Campfire, "Cozy Campfire"). So on 2.4.2 the store
// sells the Legendary one, SID_Floor_Campfire_SR_T01, at a legendary schematic's 1,680, one each (🟡: the rarity and
// price are Core's; the notes name neither). A build without it (2.3, 2.4) leaves it out, as every offer its data lacks.
// The storms' store also sold the Legendary One Shot (SID_Sniper_BoltAction_Scope_SR_Ore_T01), by the players' lists of
// it (25 January to 15 February 2018); 🟡 the price and limit are Core's.
const stormsEventItems = [
  { templateId: "ConversionControl:cck_ranged_assault_hydra_consumable_sr", price: 1680, limit: 1 },
  { templateId: "Hero:hid_constructor_rushbase_f_sr_t01", price: 2800, limit: 1 },
  { templateId: "Schematic:sid_floor_campfire_sr_t01", price: 1680, limit: 1 },
  { templateId: "Schematic:sid_sniper_boltaction_scope_sr_ore_t01", price: 1680, limit: 1 }
];
export const mutantStorms2018End = "2018-02-13T00:00:00.000Z";
//
// 2.5 (CL-3889387) keeps it for Spring It On! (events/spring2018.js), its gold now "Spring It On! Gold" ("Sprint It On!
// Gold" in 2.5's data, the notes' known issue): "New, Spring it On!-themed items will appear in the store throughout the
// event. Event store Items will appear, and remain available for purchase until the end of Spring It On!. Weekly store
// items will only be available for the week in which they appear." Its one named item is "Heartbreaker Crossbow ...
// Available in the Event Store for Seasonal Gold" (SID_Sniper_Crossbow_SR_Ore_T01, "Heartbreaker"). Beside it the store
// sells 2.5's other Valentine's items no quest or llama gives, Snuggle Specialist Sarah (HID_Ninja_009_F_Valentine_SR)
// and the Flame Grill Floor Trap (SID_Floor_FlameGrill_SR_T01), at a legendary hero's 2,800 and a legendary schematic's
// 1,680, one each (🟡: the picks and prices are Core's). Its trackers are the event's own (Spring2018.*). The event items
// count down to Season 2's last day (🟡: 2.5 was played until 3.0, 22 February 2018; the event ran on into Season 3).
// The players' lists of the spring store have the Heartbreaker at 2,000 Gold and two more weapons 2.5's data has: the
// Zapotron (SID_Sniper_AMR_SR_Ore_T01) and the Dragon's Fist (SID_Blunt_Hammer_Heavy_Dragon_SR_Ore_T01), 🟡 at a legendary
// schematic's 1,680, one each, as their prices and first days aren't recorded.
const springEventItems = [
  { templateId: "Schematic:sid_sniper_crossbow_sr_ore_t01", price: 2000, limit: 1 },
  { templateId: "Schematic:sid_sniper_amr_sr_ore_t01", price: 1680, limit: 1 },
  { templateId: "Schematic:sid_blunt_hammer_heavy_dragon_sr_ore_t01", price: 1680, limit: 1 },
  { templateId: "Hero:hid_ninja_009_f_valentine_sr_t01", price: 2800, limit: 1 },
  { templateId: "Schematic:sid_floor_flamegrill_sr_t01", price: 1680, limit: 1 }
];
// On 3.0 (CL-3901517, Season 3) the same moment is Season 3's first day, so the event items count down to the end of
// Season 3's replay (🟡: Spring It On! ran on to 3.5; Core's countdown is the season's).
export const spring2018End = "2018-02-22T00:00:00.000Z";
// 3.0's notes: "The Bald Eagle Hand Cannon is now available in the Weekly Store. This is the highest-damage hand cannon
// yet!" (SID_Pistol_HandCannon_DE_SR_Ore_T01, new in 3.0's data): every week, at a legendary schematic's 1,680 Seasonal
// Gold, one (🟡: Epic's price and limit aren't recorded), on a build whose data has it.
// 3.1's (CL-3915963): "DragonFire shotgun is now available in the Weekly Store! Shoots a cone of fiery death, damaging all
// husks in the area. Heavy auto-shotgun, with a slower rate of fire and smaller magazine size." That is the Spring Llama's
// Dragon heavy shotgun, SID_Shotgun_Dragon_Drum_SR_Ore_T01 (2.5's data on), in the Bald Eagle's place on 3.1 and later
// (🟡: the notes don't say the Bald Eagle left; Core features one item a week, the build's newest), at the same price
// and limit.
// 4.1's (CL-4053532): "HackSAW is now in the Weekly Store (available Wednesday, May 9 at 8pm ET). A light machine gun
// variant with a moderate rate of fire, mild recoil, a long reload time, and excellent ammo efficiency." That is the
// Military LMG, SID_Assault_LMG_Military_SR_Ore_T01 (the M249 SAW's icon, T-Icon-Weapons-SK-M249; in 4.0's data already,
// a Blockbuster Llama weapon, which 4.1's data makes a store item: no longer recyclable or counted toward the vault,
// bInventorySizeLimited false), in the DragonFire's place on 4.1 and later, at a legendary schematic's 1,680 Seasonal Gold,
// one (🟡: Epic's price and limit aren't recorded; Core's week has it from the build's first day, not from 9 May).
// 4.2's (CL-4072250): "Quad Launcher available in Weekly Event Store (available Wed., May 16 at 8pm ET). Holds 4
// incendiary rockets that leave balls of fire behind after they explode." That is the Military Launcher,
// SID_Explosive_Launcher_Military_SR_Ore_T01 (the Quad Launcher; in 4.0's data already, one of Blockbuster's Military
// weapons below, and 4.2 adds its card pack CardPack_Explosive_Launcher_Military_SR), in the HackSAW's place on 4.2 and
// later, at a legendary schematic's 1,680 Gold, one (🟡: Epic's price and limit aren't recorded). So on 4.2 it leaves the
// event items and the HackSAW is back among them, as on 4.0.
// 4.5's (CL-4159770, CL-4166199; v4.5's Content Update, whose items are in its data): the "Freedom's Herald Pistol" and the
// "Lynx Assault Rifle", both in the Weekly Store from July 4 at 8 PM ET (SID_Pistol_Firecracker_SR_Ore_T01 and
// SID_Assault_Military_Burst_SR_Ore_T01, named so in 4.5's data), in the Quad Launcher's place from 5 July 00:00 UTC to the end
// of Season 4's replay, which is their week. The Lynx is the Fortnite Wiki's 1,680 Gold; 🟡 the pistol's price and both limits
// are Core's, as the Quad Launcher's.
// 5.30's (CL-4305896): "Bundlebuss Assault Rifle is now available in the Weekly Store. Available from August 23 at 4 AM ET
// to August 29 at 8 PM ET. A surprisingly accurate multi-barreled Flintlock rifle that fires in powerful bursts." That is
// the Flintlock assault rifle, SID_Assault_Flintlock_SR_Ore_T01 (Road Trip's Event Store weapon since 5.0, below; 5.30's
// data gives it its own alteration loadout, SlotLoadout.Event.Flintlock.Explicit.AssaultRfile), in the Quad Launcher's
// place on 5.30 and later, at a legendary schematic's 1,680 Gold, one (🟡: Epic's price and limit aren't recorded; Core's
// week has it from the build's first day, and keeps it after 29 August), so on 5.30 it leaves Road Trip's event items.
// 5.40's (CL-4352937; Content Update v5.40's and Update v5.41's weapons are in its data): Content Update v5.40's "Wraith
// Assault Rifle added to the Weekly Store ... A silenced assault rifle ... Available Wednesday, September 12 at 8 PM ET until
// Wednesday, September 19 at 8 PM ET" (SID_Assault_Military_Silenced_SR_Ore_T01, new in 5.40's data) and Update v5.41's
// "Bowler Flintlock Launcher added to the Weekly Store ... Available Wednesday, September 19 at 8 PM ET until Wednesday,
// September 26 at 8 PM ET" (the Flintlock Launcher, SID_Launcher_Flintlock_SR_Ore_T01, Road Trip's since 5.0): each in its
// week on Season 5's replay (store/itemshop.js seasonMoment; from 13 and 20 September 00:00 UTC), the Bundlebuss before
// them, at the same price and limit (🟡 as the Bundlebuss's). The Bowler leaves Road Trip's event items in its week. 5.41
// (CL-4363240, Update v5.41's build, whose notes name the Bowler) keeps 5.40's weeks.
// 6.00's (CL-4395664, CL-4402180; Update v6.00): "Added Ratatat Machine Pistol to the Weekly Store. Ratatat is a fast firing
// Automatic Pistol ... Available until October 3 at 8 PM EST" (SID_Pistol_RatRod_SR_Ore_T01, "Ratatat", new in 6.00's
// data) and "The Weekly Store will also feature some returning items during Cram Session. The Hydraulic Sledge is back the
// first week" (SID_Blunt_Hammer_Hydraulic_VR_Ore_T01, the Epic hammer 6.00's data names "Hydraulic Sledge"; its Legendary
// is "Pulverizer"): both every week on 6.00, as 5.30's Bundlebuss (🟡 Core's: Update v6.01's Lead Sled and Obliterator week
// is 6.01's), the Ratatat at a legendary schematic's 1,680 Gold and the Sledge at an epic one's 600, one each (🟡 Epic's
// prices and limits aren't recorded). A build's weeks count on its own season's replay (season, 5 when unset).
// 6.01's (CL-4417689, CL-4424678; Update v6.01): "Lead Sled Hammer added to the Weekly Store. A fast-swinging hammer that
// gains speed with each hit ... Available Wednesday, October 3 at 8 PM ET until Wednesday, October 10 at 8 PM ET" (the Rat
// Rod hammer, SID_Blunt_Hammer_RatRod_SR_Ore_T01, "Lead Sled"; in 6.00's data already) and "Obliterator Sniper Rifle added
// to the Weekly Store. A slow firing Sniper Rifle with high base damage and a heavy kick ... Available Wednesday, October 3
// at 8 PM ET until Wednesday, October 10 at 8 PM ET" (the Military sniper, SID_Sniper_Military_SR_Ore_T01, Blockbuster's;
// "Obliterator" in 6.01's data): both from 4 October 00:00 UTC on Season 6's replay, 6.00's Ratatat and Sledge before them,
// at a legendary schematic's 1,680 Gold, one each (🟡 Epic's prices and limits aren't recorded; Core keeps the week after 10
// October, when Update v6.02 brought the next).
// 6.02's (CL-4442095, CL-4461277; Update v6.02): "Noble Launcher has returned to the Weekly Store. Heavy launcher that fires
// a wave of piercing energy ... Available Wednesday, Oct 10 at 8 PM Eastern Time until Wednesday, Oct 17 at 8 PM Eastern
// Time" (SID_Explosive_Launcher_NeonGlow_SR_Ore_T01, Into the Storm's, in the data since 3.5.1) and "Vindertech
// Disintegrator Shotgun has returned and is available in the Weekly Store. Energy shotgun that fires an explosive ball of
// plasma ... Available Wednesday, Oct 10 at 8 PM Eastern Time until Wednesday, Oct 17 at 8 PM Eastern Time"
// (SID_Shotgun_Standard_VT_SR_Ore_T01, "Vindertech Disintegrator" in 6.02's data): both from 11 October 00:00 UTC on Season
// 6's replay, 6.01's weeks before them, at a legendary schematic's 1,680 Gold, one each (🟡 Epic's prices and limits aren't
// recorded; Core keeps the week after 17 October, when Update v6.10 brought the next).
// 6.10's (CL-4464155, CL-4476098, CL-4480234; Update v6.10): "Rat King Assault Rifle added to the Weekly Store. Semi automatic
// slug rifle that fires powerful rounds ... Available Wednesday, October 17 at 8 PM ET until Wednesday, October 24 at 8 PM
// ET" (SID_Assault_RatRod_Slug_SR_Ore_T01, new in 6.10's data) and "Grave Digger Assault Rifle has returned and been added
// to the Weekly Store. A spooky assault rifle that fires medium ammo ... Available Wednesday, October 17 at 8 PM ET until
// Wednesday, October 24 at 8 PM ET" (SID_Assault_Auto_Halloween_SR_Ore_T01, Fortnitemares 2017's): both from 18 October
// 00:00 UTC on Season 6's replay, 6.02's weeks before them, at a legendary schematic's 1,680 Gold, one each (🟡 Epic's
// prices and limits aren't recorded; Core keeps the week after 24 October, when Update v6.20 brought the next).
// 6.20 (CL-4497486; Update v6.20) names no Weekly Store item: its Fortnitemares weapons, the Rat Rod set (Swan, Drifter,
// Axle, Two Step, Crankshot), are "available in the Fortnitemares Llama" (events/candyllamas.js, store/catalog.js), so 6.20
// keeps 6.10's weeks (🟡 the Rat King and the Grave Digger stay after 24 October).
// 6.30's (CL-4573096; Update v6.30 and its Content Update): "Last Word Revolver added to the weekly store ... Available
// Wednesday, November 14 at 7 PM EST until Wednesday, November 21 at 7 PM EST" (SID_Pistol_Revolver_SingleAction_SR_Ore_T01,
// "Last Word", new in 6.30's data), then "8 Bit Demo returns to the Weekly Store ... Available Wednesday, November 21 at 7 PM
// EST until Wednesday, November 28 at 7 PM EST" (Hero:HID_Constructor_016_M_V1_BlockBuster_SR_T01, "8-Bit Demo") and "Ghost
// Pistol added to the Weekly Store" for the same week (SID_Pistol_Halloween_HandCannon_SR_Ore_T01, "Ghost Pistol", 6.21's
// Halloween hand cannon): from 15 and 22 November 00:00 UTC on Season 6's replay, 6.10's weeks before them, the schematics
// at a legendary schematic's 1,680 Gold and the hero at a legendary hero's 2,800, one each (🟡 Epic's prices and limits
// aren't recorded).
// 6.31's (CL-4573279; Update v6.31): "Six Feet Under shovel added to the Weekly Store ... Available Wednesday, November 28
// at 7 PM EST until Wednesday, December 5 at 7 PM EST" (SID_Blunt_Shovel_Halloween_SR_Ore_T01, its weapon "Six Feet Under", new in
// 6.31's data): from 29 November 00:00 UTC on Season 6's replay, 6.30's weeks before it, at a legendary schematic's 1,680
// Gold, one (🟡 Epic's price and limit aren't recorded). Its Airheart is the Event Store's (fortnitemares2018EventItems).
// 7.00's (CL-4629139; Update v7.00), Season 7: "Frostbite Sniper Rifle has returned to the Weekly Store! ... Available from
// December 5 at 7 PM ET until December 12 at 7 PM ET" (SID_Sniper_Standard_Winter_SR_Ore_T01, Survive the Holidays 2017's
// "Frostbite"): from Season 7's first day on its replay, at a legendary schematic's 1,680 Gold, one (🟡 Epic's price and
// limit aren't recorded; Core keeps it after 13 December, the week Update v7.01 brought the next). Without its own entry
// 7.00 took 6.31's weeks, on Season 6's replay.
// 7.10's (CL-4667333): Update v7.01's "Ralphie's Revenge is returning and will be available in the Weekly Store ... Available
// from December 12 at 7 PM ET until December 19th 7 PM ET" (SID_Sniper_BBGun_SR_Ore_T01, Survive the Holidays 2017's,
// "Ralphie's Revenge" in its weapons' names) and Content Update v7.10 #1's "The Cocoa .45 Pistol will be available on the
// Weekly Store ... from December 26 at 7 PM ET until January 2 at 7 PM ET" (SID_Pistol_Silenced_Christmas_SR_Ore_T01, new in
// 7.10's data, "Cocoa .45"): from 13 and 27 December 00:00 UTC on Season 7's replay, 7.00's Frostbite before them, at a
// legendary schematic's 1,680 Gold, one each (🟡 Epic's prices and limits aren't recorded; the weeks after it are
// weeks710's). Update v7.10's own Weekly Store names nothing (its Cloaked Shadow is the Event Store's, its Winter Llama the
// llamas', neither offered yet).
// 9.20's (CL-6822798): Update v9.20's "Archeolo-Jess returns to the Weekly Store! ... Start Date: June 5 at 8 PM Eastern
// Time, End Date: June 12 at 8 PM Eastern Time" (Hero:HID_Outlander_ZoneHarvest_BlockBuster_SR_T01, Blockbuster's
// "Archaeolo-Jess", 2,800 Gold by the Fortnite Wiki): from 6 to 13 June 00:00 UTC on Season 9's replay, one (🟡 the limit).
// 9.00 to 9.10 name no weekly item.
// 9.21's (CL-6922310): Update v9.21's "A new weapon, the Plasmatron 9000 arrives in the Weekly Store ... Available Wednesday,
// June 12 at 8 PM Eastern Time until Wednesday, June 19 at 8 PM Eastern Time" (Schematic:SID_Pistol_RetroSciFi_SR_Ore_T01,
// "Plasmatron 9000", Legendary, in 9.20's and 9.21's data): from 13 to 20 June 00:00 UTC on Season 9's replay, after
// Archeolo-Jess's week; 🟡 one, at a legendary schematic's 1,680 Gold (Epic's price isn't recorded).
// 9.30's (CL-7095426): Content Update v9.30's "Astro Bat 9000 swings into the Weekly Store ... Available from June 26 at 8 PM
// Eastern Time until July 3 at 8 PM Eastern Time" (Schematic:SID_Blunt_Light_RetroSciFi_SR_Ore_T01, the Legendary Retro Sci-Fi
// bat new in 9.30's data), then Content Update v9.30 #2's Star-Spangled Headhunter, Patriot Penny and Old Glory A.C.,
// "Available in the Weekly Store from July 3 at 8 PM ET to July 10 at 8 PM ET" (Hero:HID_Commando_GunTough_F_4thJuly_SR_T01,
// HID_Constructor_HammerPlasma_4thJuly_SR_T01 and HID_Outlander_010_M_4thJuly_SR_T01, the 4th of July heroes in 9.30's data
// with War Cry's, Bull Rush's and T.E.D.D.Y.'s perks; the fourth, GunTough_M, Stars and Stripes Jonesy, is the summer quest's,
// events/fourteendayssummer.js): from 27 June and 4 July 00:00 UTC on Season 9's replay, after 9.21's weeks; 🟡 one each, the
// bat at a legendary schematic's 1,680 Gold and the heroes at a legendary hero's 2,800. Update v9.30's "The Chrome Commandos
// Return!" names no store or days, so they aren't offered.
// 9.40 (CL-7315705): Update v9.40 names no Weekly Store item (its 8-Bit Demo is the Event Store's), so it has 9.30's weeks.
// 9.41's (CL-7609292): Update v9.41's "Pulsar 9000 added to the Weekly Store ... Available in the Weekly Store from Wednesday,
// July 24th at 8 PM ET until Wednesday, July 31st at 8 PM ET" (Schematic:SID_Shotgun_RetroSciFi_SR_Ore_T01, "Pulsar 9000",
// in 9.40's and 9.41's data): from 25 July 00:00 UTC on Season 9's replay to the season's end, after 9.30's weeks; 🟡 one, at a
// legendary schematic's 1,680 Gold (Epic's price isn't recorded).
// 10.10's (CL-7955722): Content Update v10.10's "The V6 Launcher explodes into the Weekly Store! ... Available in the Weekly
// Store from Wednesday, August 21st at 8 PM ET, until Wednesday, August 28th at 8 PM ET" (Schematic:
// SID_Explosive_Launcher_RatRod_SR_Ore_T01, the Rat Rod set's Legendary rocket launcher, new in 10.10's data): from 22 to 29
// August 00:00 UTC on Season X's replay; 🟡 one, at a legendary schematic's 1,680 Gold (Epic's price isn't recorded). Update
// v10.10's Thunder Thora is the Event Store's (season10EventItems).
// 10.00's: Content Update v10.00's (CL-7704164) "Typewriter returns to the Event Store! ... Available in the Weekly Store from
// Wednesday, August 7th at 8 PM ET until Wednesday, August 14th at 8 PM ET" (Schematic:SID_Assault_AutoDrum_SR_Ore_T01,
// Road Trip's Typewriter): from 8 to 15 August 00:00 UTC on Season X's replay, on CL-7704164 and 10.10; 🟡 one, at a
// legendary schematic's 1,680 Gold. Update v10.00's CL-7658179 came out before it: Season X's weeks with nothing featured
// (it took 9.41's Season 9 weeks before).
const typewriterWeek1000 = { from: "2019-08-08T00:00:00.000Z", items: [{ templateId: "Schematic:sid_assault_autodrum_sr_ore_t01", price: 1680, limit: 1 }] };
// 10.20's (CL-8456527): Content Update v10.20's "The Hot Mix Pistol slides into the Weekly Store ... Available in the Weekly
// Store from Wednesday, September 4 at 8 PM ET, until Wednesday, September 11 at 8 PM ET" (Schematic:
// SID_Pistol_Boombox_SR_Ore_T01, "Hot Mix", the Boombox set's Legendary pistol, new in 10.20's data): from 5 to 12 September
// 00:00 UTC on Season X's replay, after 10.10's weeks; 🟡 one, at a legendary schematic's 1,680 Gold.
// 10.30 (CL-8569414): Update v10.30 names no Weekly Store item (Field Agent Rio is the Event Store's), so it has 10.20's weeks.
// 10.31 (CL-8723043): Update v10.31's "The Deciblaster bounces into the Weekly Store! ... Available in the Weekly Store from
// Wednesday, September 18 at 8 PM ET until Wednesday, September 25 at 8 PM ET" (Schematic:SID_Explosive_Boombox_SR_Ore_T01,
// the Boombox set's Legendary launcher, "Deciblaster" on the Fortnite Wiki, in 10.30's and 10.31's data): from 19 to 26
// September 00:00 UTC on Season X's replay, after 10.20's weeks; 🟡 one, at the Fortnite Wiki's 2,800 Gold.
// 10.40 (CL-9380822): Update v10.40's "The Staccato Shotto blasts into the Weekly Store! Automatic piercing shotgun with a high
// capacity, impact, and rate of fire. Available in the Weekly Store from Wednesday, September 25 at 8 PM ET until Wednesday,
// October 2 at 8 PM ET" (Schematic:SID_Shotgun_Boombox_Drum_SR_Ore_T01, the Boombox set's Legendary drum shotgun, new in
// 10.40's data): from 26 September to 3 October 00:00 UTC on Season X's replay, after 10.31's weeks; 🟡 one, at a legendary
// schematic's 1,680 Gold (no source gives its price).
const v6LauncherWeek1010 = { from: "2019-08-22T00:00:00.000Z", items: [{ templateId: "Schematic:sid_explosive_launcher_ratrod_sr_ore_t01", price: 1680, limit: 1 }] };
const weeks1020 = [
  { from: "2019-09-12T00:00:00.000Z", items: [] },
  { from: "2019-09-05T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_boombox_sr_ore_t01", price: 1680, limit: 1 }] },
  { from: "2019-08-29T00:00:00.000Z", items: [] },
  v6LauncherWeek1010,
  { from: "2019-08-15T00:00:00.000Z", items: [] },
  typewriterWeek1000,
  { from: null, items: [] }
];
const deciblasterWeeks1031 = [
  { from: "2019-09-26T00:00:00.000Z", items: [] },
  { from: "2019-09-19T00:00:00.000Z", items: [{ templateId: "Schematic:sid_explosive_boombox_sr_ore_t01", price: 2800, limit: 1 }] },
  ...weeks1020
];
// 11.00 (CL-9562734, CL-9603448): Update v11.00 names no Weekly Store item, so Chapter 2 Season 1's weeks begin with none (Season
// X's, above, aren't its).
// 11.01 (CL-9728272): Update v11.01's "Grave Digger Returns! Send the Husks to their graves!" Epic's Beats of the Week of 22
// October 2019 (as mp1st's v11.01 notes give it): "in the weekly store from October 23 at 8 PM ET until October 30 at 8 PM ET", so
// from 24 to 31 October 00:00 UTC on Season 11's replay, at the Fortnite Wiki's 1,680 Gold
// (Schematic:SID_Assault_Auto_Halloween_SR_Ore_T01); 🟡 one.
// 11.10 (CL-9901083): Update v11.10's "Ghost Pistol Returns", Content Update v11.10's "Candy Corn LMG Returns" and the week after's
// Black Blade, a week each from Epic's Beats of the Week of 29 October, 5 and 12 November 2019: the Ghost Pistol "from October 30 at
// 8 PM ET until November 6 at 7 PM ET", the Candy Corn LMG to 13 November and the Black Blade to 20 November, 7 PM ET; before them
// the Grave Digger's last day. 1,680 Gold each, a legendary schematic's (the wiki's Ghost Pistol); 🟡 one. The Ghost Pistol's
// "And buffed!" is in 11.10's own weapon data.
const weaponWeek1110 = (from, name) => ({ from, items: [{ templateId: `Schematic:sid_${name}_sr_ore_t01`, price: 1680, limit: 1 }] });
// 11.11 (CL-10082788) came with the Black Blade's week: its weeks begin with it. 11.20 (CL-10297577) came with Update v11.20's Dirge Song
// (Schematic:SID_Pistol_SingleBurst_BlackMetal_SR, new in it), "from November 20 at 7 PM ET until November 27 at 7 PM ET". Epic's
// Homebase Status Report of 26 November gives the two weeks after it: the Metal Marauder (Schematic:SID_Explosive_BlackMetal_SR, new in
// 11.20's data) from 27 November to 4 December, 7 PM ET, and the Spectral Blade (Schematic:SID_Edged_Sword_Halloween_SR) to 11 December.
// 11.30 (CL-10708866, 10 December 2019): Update v11.30's "Snowball Launcher ... Available from the weekly store starting December 12th
// until December 18th at 7 PM Eastern Time" (Schematic:SID_Launcher_Grenade_Winter_SR_Ore_T01, Survive the Holidays 2017's
// Legendary "Snowball Launcher"): from 12 December 00:00 UTC (🟡 the weekly store's turn; the notes give the day only) to 19 December
// 00:00 UTC on Season 11's replay; 🟡 one, at a legendary schematic's 1,680 Gold. It came out in the Spectral Blade's week.
// 11.31 (CL-10800459) and 11.40 (CL-11039906), from Epic's Homebase Status Reports of 18 and 25 December 2019 and 21 January 2020 (their
// text on devtrackers.gg), each "at 7 PM ET", 00:00 UTC: the Pain Train from 18 December, Santa's Little Helper from the 25th, the Cocoa
// .45 from 1 January and the Compression Burster (Schematic:SID_Sniper_Hydraulic_Bow_SR) from the 8th to the 15th, then the Night Owl
// (Schematic:SID_Sniper_BlackMetal_Bow_SR, new in 11.40's data) from 22 to 29 January. The reports of 15 and 29 January and 5 February
// name no Weekly Store item. 🟡 One each, at 1,680 Gold.
// 12.10 (CL-11883027, 3 March 2020): Update v12.10's Cloudbreaker bow (Schematic:SID_Sniper_Steampunk_Bow_SR_Ore_T01, the Steampunk
// set's Legendary bow, new in 12.10's data), "vom 5. März, 1:00 Uhr bis zum 12. März, 0:00 Uhr, im wöchentlichen Shop" by mein-mmo.de's
// copy of the notes (its heading says Event Store, its text the Weekly Store; a Thursday-to-Thursday week, the weekly store's turn, as
// every weapon before it): from 5 to 12 March 00:00 UTC on Season 12's replay; 🟡 one, at a legendary schematic's 1,680 Gold (the
// notes give no price, and 12.10's paks carry no catalog). Its weeks begin with none.
// 12.21 (CL-12353830; Update v12.20's notes, mein-mmo.de's copy): the new sniper "Ausfeger" (Schematic:SID_Sniper_Fleming_SR_Ore_T01,
// new in 12.21's data beside Gold Knox's mission chain) "vom 19. März, 1:00 Uhr bis zum 26. März, 1:00 Uhr" in the Weekly Store: 19 to
// 26 March 00:00 UTC on Season 12's replay; 🟡 one, at a legendary schematic's 1,680 Gold. Its weeks keep 12.10's bow before it.
// Epic's own Homebase Status Reports (fortnite.com/news/save-the-worlds-newest-update-<date>) give the season's weeks in full; their
// "7PM ET" (winter) and "8PM ET" (from 8 March) are both the stores' 00:00 UTC turn:
// - 12.00 (CL-11556442): the 2.20 and 2.26 reports name no Weekly Store item, so its weeks are empty.
// - 12.10: the 3.3 report's "Cloudburst Bow ... Available from the Weekly Store Store starting March 4 at 7PM ET until March 11 at
//   7PM ET" (the bow above), then the 3.11 report's "The Instigator ... Available from the Weekly Store starting March 11 at 8PM ET
//   until March 18 at 8PM ET" (Schematic:SID_Sniper_Fleming_Bow_SR_Ore_T01, "The Instigator" in its WID, new in 12.10's data):
//   12 to 19 March.
// - 12.21: the 3.17 report's "The Cleaner ... Available from the Weekly Store starting March 18 at 8PM ET until March 25 at 8PM ET"
//   (the Ausfeger above), then its v12.20 Content Update's "Potshot ... Available from the Weekly Store starting March 25 at 8PM ET
//   until April 1 at 8PM ET" (Schematic:SID_Explosive_Fleming_SR_Ore_T01, "The Potshot", new in 12.21's data): 26 March to 2 April.
// - 12.30 (both CLs): the 3.31 report's "Knightfire ... Available from the Weekly Store starting April 1 at 8PM ET until April 8 at
//   8PM ET" (Schematic:SID_Sniper_Medieval_Bow_SR_Ore_T01, new in 12.30's data): 2 to 9 April. The reports from 4.15 to 6.5 name no
//   Weekly Store item, so 12.30's to 12.61's weeks are empty after it.
// 🟡 one each, at a legendary schematic's 1,680 Gold (no report gives a price).
const weeks1210 = [{ from: "2020-03-19T00:00:00.000Z", items: [] }, weaponWeek1110("2020-03-12T00:00:00.000Z", "sniper_fleming_bow"),
  weaponWeek1110("2020-03-05T00:00:00.000Z", "sniper_steampunk_bow"), { from: null, items: [] }];
const weeks1221 = [{ from: "2020-04-02T00:00:00.000Z", items: [] }, weaponWeek1110("2020-03-26T00:00:00.000Z", "explosive_fleming"),
  weaponWeek1110("2020-03-19T00:00:00.000Z", "sniper_fleming"), ...weeks1210.slice(1)];
const weeks1120 = [{ from: "2019-12-12T00:00:00.000Z", items: [] }, weaponWeek1110("2019-12-05T00:00:00.000Z", "edged_sword_halloween"),
  weaponWeek1110("2019-11-28T00:00:00.000Z", "explosive_blackmetal"), weaponWeek1110(null, "pistol_singleburst_blackmetal")];
const weeks1130 = [{ from: "2019-12-19T00:00:00.000Z", items: [] }, weaponWeek1110("2019-12-12T00:00:00.000Z", "launcher_grenade_winter"),
  weeks1120[1], { from: null, items: [] }];
const weeks1131 = [{ from: "2020-01-16T00:00:00.000Z", items: [] }, weaponWeek1110("2020-01-09T00:00:00.000Z", "sniper_hydraulic_bow"),
  weaponWeek1110("2020-01-02T00:00:00.000Z", "pistol_silenced_christmas"), weaponWeek1110("2019-12-26T00:00:00.000Z", "explosive_rocket_winter"),
  weaponWeek1110("2019-12-19T00:00:00.000Z", "assault_winter"), ...weeks1130.slice(1)];
const weeks1140 = [{ from: "2020-01-30T00:00:00.000Z", items: [] }, weaponWeek1110("2020-01-23T00:00:00.000Z", "sniper_blackmetal_bow"), ...weeks1131];
// The weeks Epic's notes date, one weapon (or hero) each at a legendary's price, one a week (🟡 the prices and limits are Core's). They
// turned on Wednesdays at 8 PM ET (7 PM in winter), the next day on UTC. A week no notes at hand name has no featured item, except
// where a list ends with a build still in its season (4.4's and 5.x's): its newest stays.
const weekOf = (day, name) => ({ from: day && `${day}T00:00:00.000Z`, items: name ? [{ templateId: `Schematic:sid_${name}_sr_ore_t01`, price: 1680, limit: 1 }] : [] });
// A week of several: weapons by name, heroes by "hid_...".
const itemsFrom = (day, ...names) => ({ from: `${day}T00:00:00.000Z`, items: names.map((name) => (name.startsWith("hid_")
  ? { templateId: `Hero:${name}_sr_t01`, price: 2800, limit: 1 } : { templateId: `Schematic:sid_${name}_sr_ore_t01`, price: 1680, limit: 1 })) });
// 4.3's Tiger Assault Rifle (from 30 May 2018; Military Surgical) and 4.4's Obliterator Sniper Rifle (13 to 20 June), after 4.2's Quad
// Launcher. 4.5 adds the Bobcat (27 June to 4 July; Military Auto).
const weeks440 = [weekOf("2018-06-14", "sniper_military"), weekOf("2018-05-31", "assault_military_surgical"), weekOf(null, "explosive_launcher_military")];
// 5.0's Typewriter (18 to 25 July 2018); 5.10's content update adds the Spyglass (1 to 8 August).
const weeks500 = [weekOf("2018-07-19", "assault_autodrum"), weekOf(null)];
// 7.10's three; 7.30's Jabberwocky (30 January to 6 February 2019); 7.40's Yeoman (13 to 20 February) and, by its content update, the
// Dragonfire (20 to 27 February).
// 7.10's content updates #2 and #3, for the weeks after the Cocoa .45's: "The Pain Train Assault Rifle will be available on the Weekly
// Store ... from January 2 at 7 PM ET until January 9 at 7 PM ET" (SID_Assault_Winter_SR_Ore_T01) and "Santa's Little Helper will be
// available in the Weekly Store ... from January 9 at 7 PM ET until January 16 at 7 PM ET" (SID_Explosive_Rocket_Winter_SR_Ore_T01),
// both in 7.10's data.
const weeks710 = [weekOf("2019-01-17"), weekOf("2019-01-10", "explosive_rocket_winter"), weekOf("2019-01-03", "assault_winter"),
  weekOf("2018-12-27", "pistol_silenced_christmas"), weekOf("2018-12-13", "sniper_bbgun"), weekOf(null, "sniper_standard_winter")];
const weeks730 = [weekOf("2019-02-07"), weekOf("2019-01-31", "explosive_medieval"), ...weeks710];
// Season 8, each from its own notes: 8.00's Heartbreaker (to 6 March 2019), 8.01's Highland Warrior Wildcat (6 March, "while it's available
// in the Weekly Store"), 8.10's Staredown Southie and Four Leaf Wildcat (13 to 20 March), 8.11's Battle Hound Jonesy and Sir Lancelot (20 to
// 27 March), Content Update v8.20's Cannonade (3 to 10 April), 8.30's Double Boiler (10 to 17 April), 8.40's Easter Egg Launcher (17 to 24
// April), 8.50's Bowler ("from April 25 at 8PM ET until May 2", a Thursday, as 8.50 came out) and 8.51's Duet (1 to 8 May, over the Bowler's
// last day).
const weeks800 = [weekOf("2019-03-14"), itemsFrom("2019-03-07", "hid_commando_013_stpatricks_f_v2"), weekOf(null, "sniper_crossbow")];
const weeks820 = [weekOf("2019-04-11"), weekOf("2019-04-04", "explosive_steampunk"), weekOf("2019-03-28"),
  itemsFrom("2019-03-21", "hid_commando_013_stpatricks_m", "piercing_spear_medieval"),
  itemsFrom("2019-03-14", "hid_outlander_013_stpatricks", "hid_commando_013_stpatricks_f_v1"), ...weeks800.slice(1)];
const weeks830 = [weekOf("2019-04-18"), weekOf("2019-04-11", "shotgun_steampunk"), ...weeks820.slice(1)];
const weeks840 = [weekOf("2019-04-25"), weekOf("2019-04-18", "launcher_grenade_easter"), ...weeks830.slice(1)];
const weeks850 = [weekOf("2019-05-03"), weekOf("2019-04-26", "launcher_flintlock"), ...weeks840];
// 9.00's Steam Skewer: "Available in the Weekly Store from May 9th at 8PM ET until May 16th at 8PM ET". 9.01's, 9.10's and Content Update
// v9.10's notes name no weekly item, so there is none until 9.20's.
const weeks900 = [weekOf("2019-05-17"), weekOf("2019-05-10", "piercing_spear_steampunk"), weekOf(null)];
// 9.30's content update #3: "De-Atomizer 9000 launches into the Weekly Store! ... Available from July 10 at 8 PM Eastern Time until July
// 17 at 8 PM Eastern Time" (SID_Explosive_RetroSciFi_SR_Ore_T01, in 9.30's to 9.41's data).
// Update v10.40.1: "The Surround Pound hammer smashes into the Weekly Store ... from Wednesday, October 2 at 8 PM ET until Wednesday,
// October 9 at 8 PM ET" (SID_Blunt_Hammer_Boombox_SR_Ore_T01, new in 10.40's data), then "The Six Feet Under shovel digs back into the
// Weekly Store ... from Wednesday, October 9 at 8 PM ET until Wednesday, October 16 at 8 PM ET" (SID_Blunt_Shovel_Halloween_SR_Ore_T01),
// past Season X's last day.
const weeklyFeaturedByBuild = [
  { firstBuild: 12493283, season: 12, weeks: [{ from: "2020-04-09T00:00:00.000Z", items: [] },
    weaponWeek1110("2020-04-02T00:00:00.000Z", "sniper_medieval_bow"), ...weeks1221.slice(1)] },
  { firstBuild: 12353830, season: 12, weeks: weeks1221 },
  { firstBuild: 11883027, season: 12, weeks: weeks1210 },
  { firstBuild: 11556442, season: 12, weeks: [{ from: null, items: [] }] },
  { firstBuild: 11039906, season: 11, weeks: weeks1140 },
  { firstBuild: 10800459, season: 11, weeks: weeks1131 },
  { firstBuild: 10708866, season: 11, weeks: weeks1130 },
  { firstBuild: 10297577, season: 11, weeks: weeks1120 },
  { firstBuild: 10082788, season: 11, weeks: [{ from: "2019-11-21T00:00:00.000Z", items: [] }, weaponWeek1110(null, "edged_sword_blackmetal")] },
  { firstBuild: 9901083, season: 11, weeks: [
    { from: "2019-11-21T00:00:00.000Z", items: [] },
    weaponWeek1110("2019-11-14T00:00:00.000Z", "edged_sword_blackmetal"),
    weaponWeek1110("2019-11-07T00:00:00.000Z", "assault_lmg_halloween"),
    weaponWeek1110("2019-10-31T00:00:00.000Z", "pistol_halloween_handcannon"),
    weaponWeek1110(null, "assault_auto_halloween")
  ] },
  { firstBuild: 9728272, season: 11, weeks: [
    { from: "2019-10-31T00:00:00.000Z", items: [] },
    { from: "2019-10-24T00:00:00.000Z", items: [{ templateId: "Schematic:sid_assault_auto_halloween_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [] }
  ] },
  { firstBuild: 9562734, season: 11, weeks: [{ from: null, items: [] }] },
  { firstBuild: 9380822, season: 10, weeks: [
    weekOf("2019-10-10", "blunt_shovel_halloween"),
    weekOf("2019-10-03", "blunt_hammer_boombox"),
    { from: "2019-09-26T00:00:00.000Z", items: [{ templateId: "Schematic:sid_shotgun_boombox_drum_sr_ore_t01", price: 1680, limit: 1 }] },
    ...deciblasterWeeks1031.slice(1)
  ] },
  { firstBuild: 8723043, season: 10, weeks: deciblasterWeeks1031 },
  { firstBuild: 8456527, season: 10, weeks: weeks1020 },
  { firstBuild: 7955722, season: 10, weeks: [
    { from: "2019-08-29T00:00:00.000Z", items: [] },
    v6LauncherWeek1010,
    { from: "2019-08-15T00:00:00.000Z", items: [] },
    typewriterWeek1000,
    { from: null, items: [] }
  ] },
  { firstBuild: 7704164, season: 10, weeks: [{ from: "2019-08-15T00:00:00.000Z", items: [] }, typewriterWeek1000, { from: null, items: [] }] },
  { firstBuild: 7658179, season: 10, weeks: [{ from: null, items: [] }] },
  { firstBuild: 7609292, season: 9, weeks: [
    { from: "2019-07-25T00:00:00.000Z", items: [{ templateId: "Schematic:sid_shotgun_retroscifi_sr_ore_t01", price: 1680, limit: 1 }] },
    weekOf("2019-07-18"),
    weekOf("2019-07-11", "explosive_retroscifi"),
    { from: "2019-07-04T00:00:00.000Z", items: [{ templateId: "Hero:hid_commando_guntough_f_4thjuly_sr_t01", price: 2800, limit: 1 },
      { templateId: "Hero:hid_constructor_hammerplasma_4thjuly_sr_t01", price: 2800, limit: 1 },
      { templateId: "Hero:hid_outlander_010_m_4thjuly_sr_t01", price: 2800, limit: 1 }] },
    { from: "2019-06-27T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_light_retroscifi_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2019-06-20T00:00:00.000Z", items: [] },
    { from: "2019-06-13T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_retroscifi_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2019-06-06T00:00:00.000Z", items: [{ templateId: "Hero:hid_outlander_zoneharvest_blockbuster_sr_t01", price: 2800, limit: 1 }] },
    ...weeks900
  ] },
  { firstBuild: 7095426, season: 9, weeks: [
    weekOf("2019-07-18"),
    weekOf("2019-07-11", "explosive_retroscifi"),
    { from: "2019-07-04T00:00:00.000Z", items: [{ templateId: "Hero:hid_commando_guntough_f_4thjuly_sr_t01", price: 2800, limit: 1 },
      { templateId: "Hero:hid_constructor_hammerplasma_4thjuly_sr_t01", price: 2800, limit: 1 },
      { templateId: "Hero:hid_outlander_010_m_4thjuly_sr_t01", price: 2800, limit: 1 }] },
    { from: "2019-06-27T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_light_retroscifi_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2019-06-20T00:00:00.000Z", items: [] },
    { from: "2019-06-13T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_retroscifi_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2019-06-06T00:00:00.000Z", items: [{ templateId: "Hero:hid_outlander_zoneharvest_blockbuster_sr_t01", price: 2800, limit: 1 }] },
    ...weeks900
  ] },
  { firstBuild: 6922310, season: 9, weeks: [
    { from: "2019-06-20T00:00:00.000Z", items: [] },
    { from: "2019-06-13T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_retroscifi_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2019-06-06T00:00:00.000Z", items: [{ templateId: "Hero:hid_outlander_zoneharvest_blockbuster_sr_t01", price: 2800, limit: 1 }] },
    ...weeks900
  ] },
  { firstBuild: 6822798, season: 9, weeks: [
    { from: "2019-06-13T00:00:00.000Z", items: [] },
    { from: "2019-06-06T00:00:00.000Z", items: [{ templateId: "Hero:hid_outlander_zoneharvest_blockbuster_sr_t01", price: 2800, limit: 1 }] },
    ...weeks900
  ] },
  { firstBuild: 6337466, season: 9, weeks: weeks900 },
  { firstBuild: 6165369, season: 8, weeks: [weekOf("2019-05-02", "assault_steampunk_drum"), ...weeks850.slice(1)] },
  { firstBuild: 6058028, season: 8, weeks: weeks850 },
  { firstBuild: 6005771, season: 8, weeks: weeks840 },
  { firstBuild: 5793395, season: 8, weeks: weeks830 },
  { firstBuild: 5625478, season: 8, weeks: weeks820 },
  { firstBuild: 5203069, season: 8, weeks: weeks800 },
  { firstBuild: 5046157, season: 7, weeks: [weekOf("2019-02-28"), weekOf("2019-02-21", "shotgun_dragon_drum"),
    itemsFrom("2019-02-14", "sniper_medieval", "blunt_hammer_heavy_dragon"), ...weeks730] },
  { firstBuild: 4834550, season: 7, weeks: weeks730 },
  { firstBuild: 4727874, season: 7, weeks: weeks710 },
  { firstBuild: 4667333, season: 7, weeks: weeks710 },
  { firstBuild: 4629139, season: 7, weeks: [
    { from: null, items: [{ templateId: "Schematic:sid_sniper_standard_winter_sr_ore_t01", price: 1680, limit: 1 }] }
  ] },
  { firstBuild: 4573279, season: 6, weeks: [
    { from: "2018-11-29T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_shovel_halloween_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-11-22T00:00:00.000Z", items: [{ templateId: "Hero:hid_constructor_016_m_v1_blockbuster_sr_t01", price: 2800, limit: 1 },
      { templateId: "Schematic:sid_pistol_halloween_handcannon_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-11-15T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_revolver_singleaction_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-18T00:00:00.000Z", items: [{ templateId: "Schematic:sid_assault_ratrod_slug_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_assault_auto_halloween_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-11T00:00:00.000Z", items: [{ templateId: "Schematic:sid_explosive_launcher_neonglow_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_shotgun_standard_vt_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-04T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_hammer_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_sniper_military_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [{ templateId: "Schematic:sid_pistol_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_blunt_hammer_hydraulic_vr_ore_t01", price: 600, limit: 1 }] }
  ] },
  { firstBuild: 4573096, season: 6, weeks: [
    { from: "2018-11-22T00:00:00.000Z", items: [{ templateId: "Hero:hid_constructor_016_m_v1_blockbuster_sr_t01", price: 2800, limit: 1 },
      { templateId: "Schematic:sid_pistol_halloween_handcannon_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-11-15T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_revolver_singleaction_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-18T00:00:00.000Z", items: [{ templateId: "Schematic:sid_assault_ratrod_slug_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_assault_auto_halloween_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-11T00:00:00.000Z", items: [{ templateId: "Schematic:sid_explosive_launcher_neonglow_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_shotgun_standard_vt_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-04T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_hammer_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_sniper_military_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [{ templateId: "Schematic:sid_pistol_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_blunt_hammer_hydraulic_vr_ore_t01", price: 600, limit: 1 }] }
  ] },
  { firstBuild: 4464155, season: 6, weeks: [
    { from: "2018-10-18T00:00:00.000Z", items: [{ templateId: "Schematic:sid_assault_ratrod_slug_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_assault_auto_halloween_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-11T00:00:00.000Z", items: [{ templateId: "Schematic:sid_explosive_launcher_neonglow_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_shotgun_standard_vt_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-04T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_hammer_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_sniper_military_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [{ templateId: "Schematic:sid_pistol_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_blunt_hammer_hydraulic_vr_ore_t01", price: 600, limit: 1 }] }
  ] },
  { firstBuild: 4442095, season: 6, weeks: [
    { from: "2018-10-11T00:00:00.000Z", items: [{ templateId: "Schematic:sid_explosive_launcher_neonglow_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_shotgun_standard_vt_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-10-04T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_hammer_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_sniper_military_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [{ templateId: "Schematic:sid_pistol_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_blunt_hammer_hydraulic_vr_ore_t01", price: 600, limit: 1 }] }
  ] },
  { firstBuild: 4417689, season: 6, weeks: [
    { from: "2018-10-04T00:00:00.000Z", items: [{ templateId: "Schematic:sid_blunt_hammer_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_sniper_military_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [{ templateId: "Schematic:sid_pistol_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_blunt_hammer_hydraulic_vr_ore_t01", price: 600, limit: 1 }] }
  ] },
  { firstBuild: 4395664, season: 6, weeks: [
    { from: null, items: [{ templateId: "Schematic:sid_pistol_ratrod_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_blunt_hammer_hydraulic_vr_ore_t01", price: 600, limit: 1 }] }
  ] },
  { firstBuild: 4352937, weeks: [
    { from: "2018-09-20T00:00:00.000Z", items: [{ templateId: "Schematic:sid_launcher_flintlock_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: "2018-09-13T00:00:00.000Z", items: [{ templateId: "Schematic:sid_assault_military_silenced_sr_ore_t01", price: 1680, limit: 1 }] },
    { from: null, items: [{ templateId: "Schematic:sid_assault_flintlock_sr_ore_t01", price: 1680, limit: 1 }] }
  ] },
  { firstBuild: 4305896, items: [{ templateId: "Schematic:sid_assault_flintlock_sr_ore_t01", price: 1680, limit: 1 }] },
  { firstBuild: 4225813, weeks: [weekOf("2018-08-02", "sniper_flintlock_scope"), ...weeks500] },
  { firstBuild: 4204761, weeks: weeks500 },
  { firstBuild: 4159770, season: 4, weeks: [
    { from: "2018-07-05T00:00:00.000Z", items: [{ templateId: "Schematic:sid_pistol_firecracker_sr_ore_t01", price: 1680, limit: 1 },
      { templateId: "Schematic:sid_assault_military_burst_sr_ore_t01", price: 1680, limit: 1 }] },
    weekOf("2018-06-28", "assault_military_auto"), ...weeks440
  ] },
  { firstBuild: 4117433, season: 4, weeks: weeks440 },
  { firstBuild: 4072250, items: [{ templateId: "Schematic:sid_explosive_launcher_military_sr_ore_t01", price: 1680, limit: 1 }] },
  { firstBuild: 4053532, items: [{ templateId: "Schematic:sid_assault_lmg_military_sr_ore_t01", price: 1680, limit: 1 }] },
  // 3.6's Noble Launcher: "This will be available on April 25 at 8pm ET", in the Weekly Store, which 6.02's notes say it "has returned to".
  { firstBuild: 4019403, season: 3, weeks: [weekOf("2018-04-26", "explosive_launcher_neonglow"), weekOf(null, "shotgun_dragon_drum")] },
  { firstBuild: 3915963, items: [{ templateId: "Schematic:sid_shotgun_dragon_drum_sr_ore_t01", price: 1680, limit: 1 }] },
  { firstBuild: 3901517, items: [{ templateId: "Schematic:sid_pistol_handcannon_de_sr_ore_t01", price: 1680, limit: 1 }] }
];
// The build's featured weekly items now: a build with weeks has the newest week begun on its season's replay.
const weeklyFeatured = (now = new Date()) => {
  const entry = weeklyFeaturedByBuild.find(({ firstBuild }) => Number(currentBuild()) >= firstBuild);
  if (!entry?.weeks) return entry?.items ?? [];
  const moment = seasonMoment(now, null, entry.season ?? 5).getTime();
  return entry.weeks.find(({ from }) => from === null || moment >= Date.parse(from))?.items ?? [];
};
// The event whose store is open: the first of these the requesting build runs, or none. Each event is checked once,
// as each check reads the events settings (the admin panel's): the stores' checks once called one another, so an item
// shop purchase or catalog on 6.22 made about 59,000 of them and took seconds (Core-Backend #353).
function storeEventNow() {
  if (isEventActive(winter2017)) return winter2017;
  if (isEventActive(mutantStorms2018)) return mutantStorms2018;
  if (isEventActive(spring2018) || isEventActive(storm2018)) return spring2018;
  if (isEventActive(blockbuster2018)) return blockbuster2018;
  if (isEventActive(roadTrip2018)) return roadTrip2018;
  if (isEventActive(cramSession2018)) return cramSession2018;
  if (isEventActive(fortnitemares2018)) return fortnitemares2018;
  if (isEventActive(frostnite2018)) return frostnite2018;
  if ((isEventActive(spring2019Phase2) && !isEventActive(yarrr2021)) || (Number(currentBuild()) < yarrrBuild && isEventActive(spring2019))) return spring2019;
  if (Number(currentBuild()) >= season9StoreBuild && isEventActive(talesOfBeyond)) return talesOfBeyond;
  if (hitTheRoad2019Active()) return hitTheRoad;
  if (Number(currentBuild()) >= season16StoreBuild) return season16Store;
  if (Number(currentBuild()) >= season15StoreBuild) return season15Store;
  if (Number(currentBuild()) >= season14StoreBuild) return season14Store;
  if (Number(currentBuild()) >= season13StoreBuild && isEventActive(lobbySeason13)) return lobbySeason13;
  if (Number(currentBuild()) >= season12StoreBuild && isEventActive(lobbySeason12)) return lobbySeason12;
  if (isEventActive(lobbySeason11)) return lobbySeason11;
  if (isSeason7Build()) return season7Store;
  return null;
}
const storms2018 = () => storeEventNow() === mutantStorms2018;
// 3.5.1's (CL-4000805) Into the Storm (events/storm2018.js) keeps Spring It On!'s store: its gold is still Spring It On! Gold
// ("Added Spring It On! Gold" to Survive the Storm's rewards, a repeatable quest's "100 Spring It On! Gold"), and its notes
// name no new Event Store item, so the store, its trackers (Spring2018.*) and its countdown run on as 3.3's.
const springNow = () => storeEventNow() === spring2018;
// 3.2's (CL-3935073) notes: "Wukong is available in the Event Store. This is the Mythic version of the Lunar New Year
// 'Berserker' soldier." (HID_Commando_014_Wukong_SR_T01, in 3.1's data already), at a Mythic hero's 3,200 (the
// Fortnite Wiki), one (🟡 the limit), on 3.2 and later.
// The countdown (stwEventStoreEnd) on 3.2 is the one 3.0 and 3.1 have: Spring It On!'s items "remain available for purchase
// until the end of Spring It On!", counted to the end of the Season 3 replay's cycle (spring2018End; 🟡: the event ran on to
// 3.5, and Core's clock is the season's, rolling over as the shop's replay does). 3.2's calendar request carries the build
// as the engine version alone (builds/detect.js), which Core read as no build, so the store had no countdown (#233).
// 3.3's (CL-3942182) notes: "Shamrock Reclaimer Outlander is available in the Event Store." That is
// HID_Outlander_013_StPatricks_SR_T01, whose name in 3.2's and 3.3's data is "Shamrock Reclaimer" (its id says neither word), at a
// legendary hero's 2,800, one (🟡: Epic's price and limit aren't recorded), on 3.3 and later.
// The Easter Egg Launcher (SID_Launcher_Grenade_Easter_SR_Ore_T01, in 3.0's data already) is in the Fortnite Wiki's list of Spring It
// On!'s Event Store; 🟡 sold with the Easter hero below, from 3.5.1, at a legendary schematic's 1,680, one.
// 3.4's notes (no 3.4 build is at hand; 3.5.1, CL-4000805, is the first whose data has the hero): "Rabbit Raider Jonesy,
// Legendary reskin of the Soldier's Raider subclass, has been added to the Event Store" (HID_Commando_011_M_Easter_SR_T01),
// at a legendary hero's 2,800, one (🟡: Epic's price and limit aren't recorded), on 3.5.1 and later.
// 3.5.2's (CL-4008490) Content Update v3.50: "Neon Weapons - Mercury LMG (Save the World) This energy machinegun has a
// massive magazine ... Find it in the Event Store." The Mercury LMG (SID_Assault_NeonGlow_LMG_SR_Ore_T01, in 3.5.1's data
// already) at a legendary schematic's 1,680, one (🟡: Epic's price and limit aren't recorded), on 3.5.2 and later.
const wukongFirstBuild = 3935073;
const shamrockFirstBuild = 3942182;
const rabbitRaiderFirstBuild = 4000805;
const mercuryLmgFirstBuild = 4008490;
// 3.6's Noble Launcher is the Weekly Store's (weeklyFeaturedByBuild).
const springItemsNow = () => [...springEventItems,
  ...(Number(currentBuild()) >= wukongFirstBuild ? [{ templateId: "Hero:hid_commando_014_wukong_sr_t01", price: 3200, limit: 1 }] : []),
  ...(Number(currentBuild()) >= shamrockFirstBuild ? [{ templateId: "Hero:hid_outlander_013_stpatricks_sr_t01", price: 2800, limit: 1 }] : []),
  ...(Number(currentBuild()) >= rabbitRaiderFirstBuild ? [{ templateId: "Hero:hid_commando_011_m_easter_sr_t01", price: 2800, limit: 1 },
    { templateId: "Schematic:sid_launcher_grenade_easter_sr_ore_t01", price: 1680, limit: 1 }] : []),
  ...(Number(currentBuild()) >= mercuryLmgFirstBuild ? [{ templateId: "Schematic:sid_assault_neonglow_lmg_sr_ore_t01", price: 1680, limit: 1 }] : [])];
// 4.0's (CL-4039451) Blockbuster (events/blockbuster2018.js) has a store of its own: its gold is 4.0's "Gold" ("Seasonal
// Gold has been renamed to Gold", the same AccountResource:EventCurrency_Scaling, now kept from season to season and
// capped at 5,000 by its MaxStackSize), its trackers Blockbuster2018.*, and its one named item is the Mythic Soldier
// Raven ("[New] Mythic Soldier "Raven" - Subclass: Nevermore"; the Fortnite Wiki's Blockbuster: "Raven ... was
// introduced with Blockbuster in 2018 and was sold in the Event Store"), HID_Commando_Myth02_SR_T01, at a legendary
// hero's 3,200, one. Spring It On!'s and Into the Storm's
// items leave with them. Its event items count down to the end of Season 4's replay (blockbuster2018End, 12 July 2018;
// 🟡: Blockbuster ran on to Part 4, 27 June, and Core's countdown is the season's).
// Raven was not alone (Core-Backend #265's screenshot showed the Event Items list with him only, sold out). The Fortnite Wiki's
// Blockbuster page lists the Event Store's heroes (Raven, The Cloaked Star, 8-Bit Demo, Archaeolo-Jess; Chromium Ramirez,
// Diecast Jonesy, Old Glory A.C. and Patriot Penny too, which 4.0's and 4.1's data hasn't, so they stay out) and its Military
// Weapons set, the Blockbuster Llama's: the Military Auto, Surgical and Silenced SMG assault weapons, the Military LMG
// (the HackSAW), Pistol, Shotgun, Sniper, Crossbow, Spear and Launcher, which 4.0's data has as legendary schematics. So the
// event items are the heroes and what the recordings below show. 4.1 moves the HackSAW to the Weekly Store (weeklyFeaturedByBuild), so there it leaves the event items; 4.2
// moves the Quad Launcher there instead. 4.5 (v4.5's Content Update) has the two Stars and Stripes heroes, Penny and A.C. (later
// renamed Patriot Penny and Old Glory A.C.), "available July 4 at 8pm ET": on Season 4's replay from 5 July 00:00 UTC, at "a
// discounted price of 1,600" Gold (the Fortnite Wiki's Patriot Penny; 🟡 the limits), A.C. at 2,800 (the wiki's Old Glory A.C., "July 4th 2018").
// Raven is the only hero of the four that was out with 4.0; the other three join on the builds they came with
// (gamedata/heroreleases.js). No Military weapon is an event item: 4.0's notes have the set "available via Blockbuster Llamas", and 4.1's to
// 4.5's put the HackSAW, Quad Launcher, Tiger, Obliterator, Bobcat and Lynx in the Weekly Store, one week each (weeklyFeaturedByBuild).
// Content Update v4.30's Diecast Jonesy and Chromium Ramirez were in the Event Store from 6 June 2018, 8 PM ET; the first data with
// them is 4.4.2's (CL-4132537), so they are sold from there, 🟡 at a legendary hero's price, one each.
// Recordings of the store show the whole list: 4.0's (youtu.be/E1xd1k7l-ps, 1 May 2018), 4.1's (youtu.be/i4fVm14c96g, 9 May, and
// youtu.be/5cTDQuwiOSU, 10 May) and 4.2's (youtu.be/8sTQnduP9Ck, 16 May), the same items on each: Raven at 3,200, Armory Slots (25
// Gold, a hundred), the Falcon and Armaggeddon (two each), Sergeant Jonesy, the Cozy Campfire, a legendary Shotgunner, a legendary
// Survivor and a Rare Schematic pack for 400, "Unlimited". 4.2's has RE-PERK! and PERK-UP! before them. 🟡 They stay to Season 4's end:
// no recording of a later week was read.
const blockbusterPerks = [
  { templateId: "AccountResource:reagent_alteration_generic", quantity: 200, price: 50, limit: 25 },
  { templateId: "AccountResource:reagent_alteration_upgrade_uc", quantity: 50, price: 50, limit: 20 },
  { templateId: "AccountResource:reagent_alteration_upgrade_r", quantity: 50, price: 60, limit: 25 },
  { templateId: "AccountResource:reagent_alteration_upgrade_vr", quantity: 50, price: 75, limit: 25 },
  { templateId: "AccountResource:reagent_alteration_upgrade_sr", quantity: 50, price: 100, limit: 35 }
];
const blockbusterEventItems = [
  { templateId: "Hero:hid_commando_myth02_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_ninja_myth02_sr_t01", price: 2800, limit: 1 },
  // "8-Bit Demo can now be purchased from the Event Store for 3,200 Gold" in June 2018; 2,800 from November (the Fortnite Wiki's history).
  { templateId: "Hero:hid_constructor_016_m_v1_blockbuster_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_outlander_zoneharvest_blockbuster_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_commando_015_m_v1_blockbuster_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_commando_015_f_v1_blockbuster_sr_t01", price: 2800, limit: 1 },
  { templateId: "Token:accountinventorybonus", price: 25, limit: 100 },
  { templateId: "Schematic:sid_edged_axe_medium_laser_sr_ore_t01", price: 1680, limit: 2 },
  { templateId: "Schematic:sid_pistol_handcannon_semi_sr_ore_t01", price: 1680, limit: 2 },
  { templateId: "Hero:hid_commando_010_sr_t01", price: 2800, limit: 1 },
  { templateId: "Schematic:sid_floor_campfire_sr_t01", price: 1680, limit: 1 },
  { templateId: "Defender:did_defendershotgun_basic_f_sr_t01", price: 1680, limit: 1 },
  { templateId: "Worker:workerbasic_sr_t01", price: 700, limit: 1 },
  { templateId: "CardPack:cardpack_schematic_r", price: 400 }
];
const starsAndStripesHeroes = [{ templateId: "Hero:hid_constructor_hammerplasma_4thjuly_sr_t01", price: 1600, limit: 1 },
  { templateId: "Hero:hid_outlander_010_m_4thjuly_sr_t01", price: 2800, limit: 1 }];
const starsAndStripesFrom = Date.parse("2018-07-05T00:00:00.000Z");
const blockbusterItems = (now) => [...(Number(currentBuild()) >= perkResourcesBuild ? blockbusterPerks : []), ...blockbusterEventItems,
  ...(Number(currentBuild()) >= 4159770 && seasonMoment(now, null, 4).getTime() >= starsAndStripesFrom ? starsAndStripesHeroes : [])]
  .filter(({ templateId }) => isReleased(templateId)
    && !weeklyFeatured(now).some((item) => item.templateId === templateId));
export const blockbuster2018End = "2018-07-12T00:00:00.000Z";
const blockbusterNow = () => storeEventNow() === blockbuster2018;
// 5.0's (CL-4204761, CL-4214610) Road Trip (events/roadtrip2018.js) opens a store of its own, sold for Gold as Blockbuster's
// (its trackers RoadTrip2018.*). The Fortnite Wiki's Road Trip lists the Event Store's weapons, the Bowler, Bundlebuss,
// Spyglass, Typewriter, Walloper and Wraith, and its heroes (Bladestorm Enforcer, Quickdraw Calamity...). 5.0's data has
// the first five as legendary schematics (the Flintlock Launcher, Assault, Scoped Sniper and Hammer, and the Autodrum
// assault rifle, new in 5.0); the Wraith and the heroes aren't in its paks (later content updates), so they stay out. So
// the event items are those five at a legendary schematic's 1,680 Gold and a legendary Survivor at 700, one each (🟡:
// Epic's prices and limits aren't recorded). Its event items count down to the event's end, Season 5's (roadTrip2018End,
// 27 September 2018, Season 6's start with Fortnitemares' return; 🟡 the hour is Core's), on Season 5's replay.
// 5.10 (CL-4225813, CL-4240749; Update v5.10's notes) adds a hero: "Urban Assault Sledgehammer Soldier is available in
// the Event Store. Available July 25 at 8PM Eastern Time (July 26 at 0000 GMT)": HID_Commando_GunHeadshot_M_V1_RoadTrip_SR
// ("Urban Assault Sledgehammer", new in 5.10's data, so only 5.10 offers it), at a legendary hero's 2,800 Gold, one (🟡 as
// Blockbuster's heroes; from 5.10's release, not its hour).
// 5.21 (CL-4288479; Core has no 5.20, so it carries Update v5.20's too) adds two: Update v5.20's "Mythic Ragnarok
// Outlander comes to the Event Store. Available August 8th, at 8PM ET" (HID_Outlander_Myth02_SR_T01, "Ragnarok", new in
// 5.21's data: 5.10's has only the higher tiers, as "Dark Viking Proto"), at the Fortnite Wiki's 3,200 Gold, and Update
// v5.21's "New Constructor Machinist: Thora added to the Event Store. Available Wednesday, August 15th at 8pm ET"
// (HID_Constructor_011_F_V1_RoadTrip_SR_T01, "Machinist Thora"), at the wiki's 2,800 Gold, one each (🟡 the limits are
// Core's, as the Sledgehammer's; from 5.21's release).
// 5.30 (CL-4305896; Content Update v5.30's hero is in its data): "Mythic Bladestorm Enforcer Ninja. Available in the Event
// Store August 29, at 8 PM ET. Features new subclass - Bladestorm" (HID_Ninja_Myth03_SR_T01, "Bladestorm Enforcer", new
// in 5.30's data), at a Mythic hero's 3,200 Gold as Ragnarok's, one (🟡 the price is Ragnarok's, the limit Core's; from
// 5.30's release). Its Bundlebuss moves to the Weekly Store (weeklyFeaturedByBuild).
// 5.40 (CL-4352937): "Harvester Fiona available in the Event Store. A new look for the Husk Harvester Ninja"
// (HID_Ninja_015_F_V1_RoadTrip_SR_T01, "Harvester Fiona", new in 5.40's data), at a legendary hero's 2,800 Gold as Thora's,
// one (🟡 the price and limit are Core's; from 5.40's release).
// Of the five weapons only the Walloper was an Event Store item (Update v5.0's notes; 1,680 Gold by the Fortnite Wiki). The notes put
// each of the others in the Weekly Store for a week of its own, so they are there (weeklyFeaturedByBuild) and not here.
const roadTripEventItemList = [
  { templateId: "Schematic:sid_blunt_hammer_flintlock_sr_ore_t01", price: 1680, limit: 1 },
  { templateId: "Hero:hid_commando_gunheadshot_m_v1_roadtrip_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_outlander_myth02_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_constructor_011_f_v1_roadtrip_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_ninja_myth03_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_ninja_015_f_v1_roadtrip_sr_t01", price: 2800, limit: 1 },
  { templateId: "Worker:workerbasic_sr_t01", price: 700, limit: 1 }
];
const roadTripEventItems = (now) => roadTripEventItemList.filter(({ templateId }) => !weeklyFeatured(now).some((item) => item.templateId === templateId));
export const roadTrip2018End = "2018-09-27T00:00:00.000Z";
const roadTripNow = () => storeEventNow() === roadTrip2018;
// 6.00's Cram Session (events/cramsession2018.js) sells MEGA B.A.S.E. Kyle, counted by trackers of its own
// (CramSession2018.*), its items counting down to Season 6's end on the replay (cramSession2018End).
const cramSessionItems = (now) => cramSessionEventItems.filter(({ templateId }) => !weeklyFeatured(now).some((item) => item.templateId === templateId));
const cramSessionNow = () => storeEventNow() === cramSession2018;
// 6.20's Fortnitemares (events/events.js fortnitemares2018), Update v6.20: "Added Mythic Soldier - Quickdraw Calamity to the
// Event Store ... Available on October 24 at 8 PM Eastern Time" (Hero:HID_Commando_018_SR_T01, "Quickdraw Calamity", new in
// 6.20's data) and "Bloodfinder A.C. Outlander has returned and is available on the Event Store" (Hero:HID_Outlander_
// ZoneHarvestHW_SR_T01, "Bloodfinder A.C."), counted by trackers of its own (Fortnitemares2018.*). 🟡 The notes give no
// prices: Road Trip's and Cram Session's, 3,200 Gold for a Mythic hero and 2,800 for a Legendary one, one each; and no end:
// its items count down to Season 6's end on the replay, as Cram Session's.
// 6.21 (CL-4526925; Update v6.21's "Dim Mak Igor (Save the World): Throw Smoke Bombs at enemy Husks while you resist damage
// with Shadow Stance") adds Dim Mak Igor (Hero:HID_Ninja_018_SR_T01, new in 6.21's data): the Fortnite Wiki's Plague
// Doctor Igor (his later name) "can be purchased from the Event Store for 2,800 Gold", from 1 November 2018. A build sells
// the ones its data has (eventStoreOffers), so 6.20's store is as it was.
// 6.22 (CL-4543176; Update v6.22's "New Mythic Ninja - Werewolf Dire ... Available in the Event Store November 7th at 7 PM
// EST") adds Dire (Hero:HID_Ninja_019_SR_T01, "Dire" in the data, in 6.21's already), from 6.22 only (fromBuild: 6.21's
// data has him, but its store didn't sell him); 🟡 the notes give no price: a Mythic hero's 3,200 Gold, as Quickdraw
// Calamity's. Part 2's Sanguine Dusk (HID_Outlander_018) is HalloweenQuest_KillVlad's reward in 6.22's data, no offer.
// 6.31 (CL-4573279; Update v6.31's Airheart, a Legendary Constructor, "Available in the Event Store on November 28 at 7 PM Eastern
// Time until the release of v7.00") adds Airheart (Hero:HID_Constructor_019_SR_T01, in 6.30's data already) from 29 November
// 00:00 UTC on Season 6's replay; 🟡 the notes give no price: a Legendary hero's 2,800 Gold. Season 7 sells her too (below).
export const fortnitemares2018EventItems = [{ templateId: "Hero:hid_commando_018_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_outlander_zoneharvesthw_sr_t01", price: 2800, limit: 1 }, { templateId: "Hero:hid_ninja_018_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_ninja_019_sr_t01", price: 3200, limit: 1, fromBuild: 4543176 },
  { templateId: "Hero:hid_constructor_019_sr_t01", price: 2800, limit: 1, fromBuild: 4573279, from: "2018-11-29T00:00:00.000Z" }];
export const fortnitemares2018StoreEnd = "2018-12-06T00:00:00.000Z";
const fortnitemaresItems = (now) => fortnitemares2018EventItems.filter(({ templateId, fromBuild, from }) => !(Number(currentBuild()) < (fromBuild ?? 0))
  && !(from && seasonMoment(now, null, 6).getTime() < Date.parse(from))
  && !weeklyFeatured(now).some((item) => item.templateId === templateId)).map(({ fromBuild, from, ...item }) => item);
const fortnitemaresNow = () => storeEventNow() === fortnitemares2018;
// 7.10's Frostnite (events/frostnite2018.js) sells Cloaked Shadow, counted by trackers of its own (Winter2018.*), its
// items counting down to Season 7's end on the replay (frostnite2018StoreEnd).
const frostniteItems = (now) => frostniteEventItems.filter(({ templateId }) => !weeklyFeatured(now).some((item) => item.templateId === templateId));
const frostniteNow = () => storeEventNow() === frostnite2018;
// Update v7.00 (CL-4629139): Airheart "will remain in the Event Store for the duration of Season 7". She isn't an event's, so 7.00 to
// 7.40 add her to whatever the store shows (season7Items), by the build and not by an event a host can turn off. Without an event (7.00,
// or a later one with Frostnite off) the store is hers alone: Frostnite's tracker and countdown, so she is bought once in the season,
// and the weekly store as it is without an event.
const season7Store = "Season7";
// 7.20's The Ice King (Hero:HID_Constructor_023_SR_T01, new in its data) is in the Event Store from 16 January 2019, 7 PM ET (Update
// v7.20), so from 17 January on Season 7's replay; 2,800 Gold by the Fortnite Wiki (he is Legendary), 🟡 one.
const season7EventItems = [{ templateId: "Hero:hid_constructor_019_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_constructor_023_sr_t01", price: 2800, limit: 1, fromBuild: 4727874, from: "2019-01-17T00:00:00.000Z" },
  // Content Update v7.20's Mythic Lynx Kassandra (23 January, 7 PM ET) and Content Update v7.30's Mythic Subzero Zenith and Wukong (6 February,
  // 7 PM ET), 3,200 Gold each by the Fortnite Wiki; 8.00's notes keep the three to 8.20.
  { templateId: "Hero:hid_ninja_023_sr_t01", price: 3200, limit: 1, fromBuild: 4727874, from: "2019-01-24T00:00:00.000Z" },
  { templateId: "Hero:hid_outlander_022_sr_t01", price: 3200, limit: 1, fromBuild: 4834550, from: "2019-02-07T00:00:00.000Z" },
  { templateId: "Hero:hid_commando_014_wukong_sr_t01", price: 3200, limit: 1, fromBuild: 4834550, from: "2019-02-07T00:00:00.000Z" }];
const isSeason7Build = (build = Number(currentBuild())) => build >= 4629139 && build < 5203069;
const season7Items = (now) => (isSeason7Build() ? season7EventItems : []).filter(({ templateId, fromBuild, from }) => Number(currentBuild()) >= (fromBuild ?? 0)
  && !(from && seasonMoment(now, null, 7).getTime() < Date.parse(from))
  && !weeklyFeatured(now).some((item) => item.templateId === templateId)).map(({ fromBuild, from, ...item }) => item);
const season7Now = () => storeEventNow() === season7Store;
// 8.20's Yarrr! (events/spring2019.js): "We've added a new Hero to the Event Store! Hybrid, a new Legendary Ninja ...
// Available in the Event Store March 27 at 8 PM Eastern Time" (Update v8.20; Hero:HID_Ninja_026_RedDragonNinja_SR_T01,
// "Hybrid"), at a legendary hero's 2,800 Gold, one (🟡 the notes give no price). Its trackers are Spring2019.* (Core's
// name). Its items count down to Season 8's end, 9 May 2019, on Season 8's replay (🟡: Yarrr! isn't in any later Season 8
// notes). 8.40
// (CL-6005771) adds the Springtime Heroes, Bunny Brawler Luna (Hero:HID_Commando_028_BunnyBrawler_SR_T01) and Dashing Hare
// Ken (Hero:HID_Ninja_027_BunnyNinja_SR_T01), new in its data: the Fortnite Wiki has both in the Event Store from Update
// v8.40's day, 17 April 2019, for 2,800 Gold each; its update notes for Save the World aren't recorded there, so 🟡 one
// each, and on 8.40 from its first day, as Hybrid is on 8.20. 8.50 (CL-6058028) adds Cottontail Eagle Eye
// (Hero:HID_Outlander_026_BunnyOutlander_SR_T01, new in its data) and brings back Miss Bunny Penny
// (Hero:HID_Constructor_PlasmaDamage_Easter_SR_T01, Spring It On!'s): Update v8.50's "Available in the Event Store on April
// 25 at 8 PM Eastern Time" for both, 2,800 Gold each by the Fortnite Wiki; 🟡 one each, and on 8.50 from its first day.
// 8.00's Love Storm sells what its notes name: "Snuggle Specialist Sarah is available in the Event Store" (28 February) and "We've extended the
// duration of the following Event Store Heroes until v8.20: Subzero Zenith, Wukong, Lynx Kassandra". 8.30's Bombsquad Kyle is there from 10
// April and 8.40's returning Rabbit Raider Jonesy from 17 April, 8 PM ET, both here from their build's first day (🟡).
// March's two returning heroes were the Weekly Store's (weeks820): 8.10's Staredown Southie (Hero:HID_Outlander_013_StPatricks_SR_T01, once Shamrock
// Reclaimer; 13 March) and 8.11's Battle Hound Jonesy (Hero:HID_Commando_013_StPatricks_M_SR_T01; March), 2,800 Gold each by the
// Fortnite Wiki; 🟡 one each.
const yarrrBuild = 5625478;
export const loveStormEventItems = [{ templateId: "Hero:hid_ninja_009_f_valentine_sr_t01", price: 2800, limit: 1 },
  ...["outlander_022", "commando_014_wukong", "ninja_023"].map((name) => ({ templateId: `Hero:hid_${name}_sr_t01`, price: 3200, limit: 1 }))];
export const yarrrEventItems = [{ templateId: "Hero:hid_ninja_026_reddragonninja_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_constructor_026_bombsquadconstructor_sr_t01", price: 2800, limit: 1, fromBuild: 5793395 },
  { templateId: "Hero:hid_commando_011_m_easter_sr_t01", price: 2800, limit: 1, fromBuild: 6005771 },
  { templateId: "Hero:hid_commando_028_bunnybrawler_sr_t01", price: 2800, limit: 1, fromBuild: 6005771 },
  { templateId: "Hero:hid_ninja_027_bunnyninja_sr_t01", price: 2800, limit: 1, fromBuild: 6005771 },
  { templateId: "Hero:hid_outlander_026_bunnyoutlander_sr_t01", price: 2800, limit: 1, fromBuild: 6058028 },
  { templateId: "Hero:hid_constructor_plasmadamage_easter_sr_t01", price: 2800, limit: 1, fromBuild: 6058028 }];
const yarrrItems = () => (Number(currentBuild()) < yarrrBuild ? loveStormEventItems : yarrrEventItems).filter(({ fromBuild }) => !(Number(currentBuild()) < (fromBuild ?? 0))).map(({ fromBuild, ...item }) => item);
export const spring2019StoreEnd = "2019-05-09T00:00:00.000Z";
const yarrrNow = () => storeEventNow() === spring2019;
// 9.01's (CL-6428087) Season 9 store, while Tales of Beyond runs (events/talesofbeyond.js): Update v9.01's "We've added a
// new Hero to the Event store! Prehistoric Izza, A new Dinosaur Constructor! ... Available in the Event Store on May 15 at
// 8 PM Eastern Time" (Hero:HID_Constructor_027_DinoConstructor_SR_T01, "Prehistoric Izza", already in 9.00's data), 2,800
// Gold by the Fortnite Wiki; 🟡 one, and on 9.01 from its first day, as Yarrr!'s heroes. Its trackers are Season9.* (Core's name); its items
// count down to Season 9's end, 1 August 2019, on Season 9's replay.
// 9.10 adds Update v9.10's "We've added a new Hero to the Event store: Rex Jonesy" (Hero:HID_Commando_029_DinoSoldier_SR_T01,
// "Saurian Might", new in CL-6639283's data; the Fortnite Wiki: from 22 May, 8 PM ET, 2,800 Gold) and Content Update
// v9.10's Fossil Southie (Hero:HID_Outlander_027_DinoOutlander_SR_T01, "Saurian Focus": "Available in the Event Store
// starting May 29 at 8 PM Eastern Time", 2,800 Gold by the wiki), each from its build (CL-6573057 plays on CL-6639283's data
// but came out before Fossil Southie). 🟡 one of each, and the notes' "added" keeps the earlier heroes on sale.
// 9.20 (CL-6822798) adds Update v9.20's Tar Pit trap ("Introducing the new Tar Pit Trap ... Available in the Event Store on
// June 5 at 8 PM Eastern Time", 9.20's first day on UTC): the Fortnite Wiki's "An Epic Tar Pit Schematic can now be
// purchased from the Event Store for 600 Gold" (Schematic:SID_Floor_Tar_VR_T01, new in 9.20's data); 🟡 one, as the
// heroes.
// 9.40 (CL-7315705) adds Update v9.40's "8-Bit Demo returns to the Event Store! ... Available in the Event Store starting
// July 17 at 8 PM Eastern Time" (Hero:HID_Constructor_016_M_V1_BlockBuster_SR_T01, Blockbuster's "8-Bit Demo"), at a
// legendary hero's 2,800 Gold, one (🟡 the notes give no price or limit), on 9.40 from its first day.
// 9.00's own: "Black Knight Garridan, a new Mythic Constructor! ... Available in the Event Store May 9th at 8 PM Eastern Time", at a Mythic hero's
// 3,200 (🟡 the price). 9.30's: "Chromium Ramirez returns to the event store!" and "Diecast Jonesy returns to the Event Store!", 19 June, 8 PM ET.
const season9StoreBuild = 6337466;
export const season9EventItems = [{ templateId: "Hero:hid_constructor_018_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_constructor_027_dinoconstructor_sr_t01", price: 2800, limit: 1, fromBuild: 6428087 },
  { templateId: "Hero:hid_commando_029_dinosoldier_sr_t01", price: 2800, limit: 1, fromBuild: 6573057 },
  { templateId: "Hero:hid_outlander_027_dinooutlander_sr_t01", price: 2800, limit: 1, fromBuild: 6639283 },
  { templateId: "Schematic:sid_floor_tar_vr_t01", price: 600, limit: 1, fromBuild: 6822798 },
  { templateId: "Hero:hid_commando_015_f_v1_blockbuster_sr_t01", price: 2800, limit: 1, fromBuild: 7095426 },
  { templateId: "Hero:hid_commando_015_m_v1_blockbuster_sr_t01", price: 2800, limit: 1, fromBuild: 7095426 },
  { templateId: "Hero:hid_constructor_016_m_v1_blockbuster_sr_t01", price: 2800, limit: 1, fromBuild: 7315705 }];
const season9Items = (now) => season9EventItems.filter(({ templateId, fromBuild }) => !(Number(currentBuild()) < (fromBuild ?? 0))
  && !weeklyFeatured(now).some((item) => item.templateId === templateId)).map(({ fromBuild, ...item }) => item);
export const season9StoreEnd = "2019-08-01T00:00:00.000Z";
const season9Now = () => storeEventNow() === talesOfBeyond;
// 10.00's Season X store, while Hit the Road runs (events/hittheroad.js): Update v10.00's "Cloaked Star returns to the Event
// Store! Cloaked in mystery, this Mythic Ninja uses throwing stars" (Hero:HID_Ninja_Myth02_SR_T01, "The Cloaked Star",
// Blockbuster's), and Update v10.10's (14 August 2019) "Thunder Thora rumbles back into the Event Store! ... Available in
// the Event Store starting August 14 at 8:00 PM Eastern Time" (Hero:HID_Constructor_011_F_V1_RoadTrip_SR_T01, Road Trip's
// Machinist Thora, "Thunder Thora" in 10.00's data), on 10.10 (CL-7955722, Content Update v10.10, after it) only. 🟡 The
// notes give no prices: a Mythic hero's 3,200 Gold and Thora's Road Trip 2,800, one each, from each build's first day. Its
// trackers are Season10.* (Core's name); its items count down to Season X's end, 13 October 2019 (its replay's 73 days, 1
// August to 12 October, events/datedflags.js), on Season X's replay.
// Update v10.20's "Carbide answers the call of action, and returns to the event store! ... Available in the Event Store
// starting August 28 at 8:00 PM Eastern Time" (Hero:HID_Commando_Myth03_SR_T01, "Carbide", Mythic): on 10.20 (CL-8456527,
// released after it) from its first day, as Thora on 10.10; 🟡 at a Mythic hero's 3,200, one.
// Update v10.30's "Field Agent Rio shifts back into the Event Store! ... Available in the Event store starting September 11
// at 8 PM Eastern Time" (Hero:HID_Outlander_Myth03_SR_T01, "Field Agent Rio", Mythic): on 10.30 (CL-8569414) from its first
// day; 🟡 at a Mythic hero's 3,200, one.
export const season10EventItems = [{ templateId: "Hero:hid_ninja_myth02_sr_t01", price: 3200, limit: 1 },
  { templateId: "Hero:hid_constructor_011_f_v1_roadtrip_sr_t01", price: 2800, limit: 1, fromBuild: 7955722 },
  { templateId: "Hero:hid_commando_myth03_sr_t01", price: 3200, limit: 1, fromBuild: 8456527 },
  { templateId: "Hero:hid_outlander_myth03_sr_t01", price: 3200, limit: 1, fromBuild: 8569414 }];
const season10Items = (now) => season10EventItems.filter(({ templateId, fromBuild }) => !(Number(currentBuild()) < (fromBuild ?? 0))
  && !weeklyFeatured(now).some((item) => item.templateId === templateId)).map(({ fromBuild, ...item }) => item);
export const season10StoreEnd = "2019-10-13T00:00:00.000Z";
const season10Now = () => storeEventNow() === hitTheRoad;
// 11.00's Chapter 2 Season 1 store, all season long (its lobby's event, as 11.00 runs none of Save the World's). Update v11.00's
// "New Costumed Soldier: QUIET PLEASE!!" is JONESEE-BOT (Hero:HID_Commando_032_HalloweenSoldier_SR_T01; the Fortnite Wiki: "can now
// be purchased from the Event Store for 2,800 Gold" from 16 October 2019), and its "Plague Doctor Igor Returns!"
// Hero:HID_Ninja_018_SR_T01 (2,800 Gold in the Event Store, the same wiki). 11.01 keeps both on sale: no source takes them
// off, and its new hero, Willow, is a quest's reward (events/doortodarkness.js). 🟡 One of each, from 11.00's first day. Its
// trackers are Season11.* (Core's name); its items count down to the season's end, 20 February 2020, on Season 11's replay.
// 11.10 (CL-9901083) adds the returning heroes: Update v11.10's "Dire Returns: The leader of the pack is back!" (the wiki's 3,200
// Gold of 2018; events/hexsylvania2019.js says why he isn't the Therewolf line's reward), Content Update v11.10's "Dusk Returns"
// (Sanguine Dusk, the wiki's 2,800 Gold) from 7 November 00:00 UTC, and Raven, whose return to the Event Store Epic's Beats of the
// Week of 12 November 2019 gives, from 14 November (the wiki's 2,800 Gold). 🟡 One of each, to the season's end. 11.11 (CL-10082788) has them all from its first
// day (outWithBuild).
// 11.30 to 11.50's winter heroes, from the same Homebase Status Reports as the weekly store's weeks (above), each sold for 7 PM ET's
// 00:00 UTC. Jingle Jess (12 December's), Subzero Zenith (25 December's, for 11.31's third content update, the Compression Burster's
// week) and The Ice Queen (15 January's) are named without a store or day: 🟡 they are the collection book's holiday heroes with a
// Legendary alone that no quest gives, so the Event Store's, from their report's day or week. The Epic and Legendary ones, Ted, Tank and
// Monks, are the Winter Llama's (cardpacks/contents.js). Wukong and the Dragon's Fist come with the Lunar Llama (store/catalog.js),
// "Available January 24 at 7PM ET"; Snuggle Specialist Sarah on 31 January and, on 11.50, Anti-Cuddle Sarah on 14 February.
// 🟡 One each, at a legendary hero's 2,800 and a legendary schematic's 1,680 Gold, to the season's end.
// 11.50 (CL-11265652, 5 February 2020): Update v11.50's "Love Ranger Jonesy aims for the heart! ... Available from the Event Store
// starting February 7 at 7PM ET until February 20 at 4AM ET" (Hero:HID_Commando_GunTough_Valentine_SR_T01, "Love Ranger Jonesy") and
// the "Heartbreaker Crossbow ... Available from the Event Store starting February 7 at 7PM ET until February 20 at 4AM ET"
// (Schematic:SID_Sniper_Crossbow_SR_Ore_T01, 2.5's "Heartbreaker"): from 8 February 00:00 UTC on Season 11's replay to the store's
// end, the season's (20 February 00:00 UTC, before Epic's 4 AM ET). 🟡 One each, at a legendary hero's 2,800 and a legendary
// schematic's 1,680 Gold.
export const lunarNewYear2020From = "2020-01-25T00:00:00.000Z";
export const season11EventItems = [{ templateId: "Hero:hid_commando_032_halloweensoldier_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_ninja_018_sr_t01", price: 2800, limit: 1 },
  { templateId: "Hero:hid_ninja_019_sr_t01", price: 3200, limit: 1, fromBuild: 9901083 },
  { templateId: "Hero:hid_outlander_018_sr_t01", price: 2800, limit: 1, fromBuild: 9901083, from: "2019-11-07T00:00:00.000Z" },
  { templateId: "Hero:hid_commando_myth02_sr_t01", price: 2800, limit: 1, fromBuild: 9901083, from: "2019-11-14T00:00:00.000Z" },
  { templateId: "Hero:hid_outlander_007_rs01_sr_t01", price: 2800, limit: 1, fromBuild: 10708866, from: "2019-12-12T00:00:00.000Z" },
  { templateId: "Hero:hid_outlander_022_sr_t01", price: 2800, limit: 1, fromBuild: 10800459, from: "2020-01-09T00:00:00.000Z" },
  { templateId: "Hero:hid_outlander_023_sr_t01", price: 2800, limit: 1, fromBuild: 11039906, from: "2020-01-16T00:00:00.000Z" },
  { templateId: "Hero:hid_commando_014_wukong_sr_t01", price: 2800, limit: 1, fromBuild: 11039906, from: lunarNewYear2020From },
  { templateId: "Schematic:sid_blunt_hammer_heavy_dragon_sr_ore_t01", price: 1680, limit: 1, fromBuild: 11039906, from: lunarNewYear2020From },
  { templateId: "Hero:hid_ninja_009_f_valentine_sr_t01", price: 2800, limit: 1, fromBuild: 11039906, from: "2020-02-01T00:00:00.000Z" },
  { templateId: "Hero:hid_commando_guntough_valentine_sr_t01", price: 2800, limit: 1, fromBuild: 11265652, from: "2020-02-08T00:00:00.000Z" },
  { templateId: "Schematic:sid_sniper_crossbow_sr_ore_t01", price: 1680, limit: 1, fromBuild: 11265652, from: "2020-02-08T00:00:00.000Z" },
  { templateId: "Hero:hid_ninja_024_sr_t01", price: 2800, limit: 1, fromBuild: 11265652, from: "2020-02-15T00:00:00.000Z" }];
const season11Items = (now) => season11EventItems.filter(({ templateId, fromBuild, from }) => !(Number(currentBuild()) < (fromBuild ?? 0))
  && !(from && !outWithBuild(currentBuild(), from) && seasonMoment(now, null, 11).getTime() < Date.parse(from))
  && !weeklyFeatured(now).some((item) => item.templateId === templateId)).map(({ fromBuild, from, ...item }) => item);
export const season11StoreEnd = "2020-02-20T00:00:00.000Z";
const season11Now = () => storeEventNow() === lobbySeason11;
// 12.00's (CL-11556442) Chapter 2 Season 2 store, all season long (its lobby's event, LobbySeason12), each item in its own window on
// Season 12's replay, from Epic's own Homebase Status Reports (https://www.fortnite.com/news/save-the-worlds-newest-update-<date>).
// Their "7PM ET" (before 8 March) and "8PM ET" (after) are both the stores' 00:00 UTC turn. Each item comes with the first build
// whose report names it (an item of a later build's report isn't on an earlier build); every template is in that build's data.
// - 20 to 22 February: nothing. The 2.20 report (12.00's) puts its first items on sale on 21 February at 7 PM ET; Season 11's
//   items end with Season 11's store (season11StoreEnd, 20 February: Update v11.50's Love Ranger Jonesy and Heartbreaker "until
//   February 20 at 4AM ET"), and no report keeps Season 11's other heroes on sale, so 12.00 no longer sells Season 11's list.
// - 12.00, 2.20 report: "Dashing Hawk ... Available from the Event Store starting February 21 at 7PM ET until April 3 at 7PM ET"
//   (Hero:HID_Commando_035_Caped_Valentine_SR_T01) and "Love Song Bow ... Available from the Event Store starting February 21 at 7PM
//   ET until April 3 at 7PM ET" (Schematic:SID_Sniper_Valentine_Bow_SR_Ore_T01, "Love Song"): 22 February to 4 April.
// - 12.00, 2.26 report: "Lynx Kassandra ... Available from the Event Store starting February 28 at 7PM ET until April 3 at 7PM ET"
//   (Hero:HID_Ninja_023_SR_T01, Mythic) and Fallen Love Ranger, the same days (Hero:HID_Commando_026_SR_T01): 29 February to 4 April.
// - 12.10, 3.3 report: "Battle Hound Jonesy ... Available from the Event Store starting March 6 at 7PM ET until April 3 at 7PM ET"
//   (Hero:HID_Commando_013_StPatricks_M_SR_T01; mein-mmo.de's copy of Update v12.10 gives the same): 7 March to 4 April.
// - 12.10, 3.11 report: "Staredown Southie ... Available from the Event Store starting March 13 at 8PM ET until April 3 at 8PM ET"
//   (Hero:HID_Outlander_013_StPatricks_SR_T01): 14 March to 4 April.
// - 12.21, 3.17 report (Update v12.20's): "Four Leaf Wildcat ... Available from the Event Store starting March 20 at 8PM ET until
//   April 3 at 8PM ET" (Hero:HID_Commando_013_StPatricks_F_V1_SR_T01): 21 March to 4 April; its v12.20 Content Update's "Highland
//   Warrior Wildcat ... Available from the Event Store starting March 27 at 8PM ET until April 3 at 8PM ET"
//   (Hero:HID_Commando_013_StPatricks_F_V2_SR_T01): 28 March to 4 April.
// - 12.30 (both CLs), 3.31 report: "Miss Bunny Penny ... Available from the Event Store starting April 3 at 8PM ET until June 19"
//   (Hero:HID_Constructor_PlasmaDamage_Easter_SR_T01): from 4 April; its 12.30 Content Update's Rabbit Raider Jonesy
//   (Hero:HID_Commando_011_M_Easter_SR_T01) and Cottontail Eagle Eye (Hero:HID_Outlander_026_BunnyOutlander_SR_T01), each "Available
//   from the Event Store starting April 10 at 8PM ET until June 19": from 11 April.
// - 12.40, 4.15 report: "Dashing Hare Ken returns! ... Available from the event store starting April 17 at 8pm ET"
//   (Hero:HID_Ninja_027_BunnyNinja_SR_T01) and the "Easter Egg Launcher ... Available from the event store starting April 17 at 8pm
//   ET" (Schematic:SID_Launcher_Grenade_Easter_SR_Ore_T01): from 18 April. 12.41, the same report's 12.41 Content Update: "Bunny
//   Brawler Luna ... Available from the event store starting April 24 at 8pm ET" (Hero:HID_Commando_028_BunnyBrawler_SR_T01): from 25
//   April.
// - 12.50, 4.29 report: "Blakebeard the Blackhearted: the Pirate Constructor! ... Available from the event store starting May 1 at
//   8pm ET" (Hero:HID_Constructor_025_ProgressivePirateConstructor_SR_T01, Mythic; the wiki's Llama Shop is wrong) and "The Powder
//   Keg ... Available from the event store starting May 1 at 8pm ET" (Schematic:SID_Sniper_Flintlock_Bow_SR_Ore_T01, new in 12.50's
//   data): from 2 May; its 12.50 Content Update's "Buccaneer Ramirez ... Available from the event store starting May 8 at 8pm ET"
//   (Hero:HID_Commando_040_Pirate_BR_SR_T01, new in 12.50's data): from 9 May. 5.12 report, 12.50 Content Update 2: "Hybrid, Dragon
//   Slashes into the Event Store! ... Available from the event store starting May 15 at 8pm ET until June 19 at 8pm ET"
//   (Hero:HID_Ninja_026_RedDragonNinja_SR_T01): 16 May on.
// - 12.60, 5.12 report: "Sea Wolf Jonesy ... Available from the event store starting May 22 at 8pm ET until June 19 at 8pm ET"
//   (Hero:HID_Commando_041_Pirate_02_BR_SR_T01, new in 12.60's data) and "The Bundlebuss Returns! ... Available from the event store
//   starting May 22 at 8pm ET until June 19 at 8pm ET" (Schematic:SID_Assault_Flintlock_SR_Ore_T01): 23 May on; its v12.60 Content
//   Update's "Freebooter Ken ... Available from the Event Store starting May 29 at 8PM ET until June 19 at 8PM ET"
//   (Hero:HID_Ninja_038_Male_Ninja_Pirate_SR_T01, new in 12.60's data): 30 May on.
// - 12.61, 6.5 report (Epic's text, via devtrackers.gg's copy; fortnite.com refuses scripted reads): "Diecast Jonesy ... Available
//   from the event store starting June 5 at 8pm ET until June 19 at 8pm ET" (Hero:HID_Commando_015_M_V1_BlockBuster_SR_T01, its
//   DisplayName in 12.61's paks), "Chromium Ramirez ... Available from the event store starting June 5 at 8pm ET until June 19 at 8pm
//   ET" (Hero:HID_Commando_015_F_V1_BlockBuster_SR_T01): 6 June on; "The Bowler ... Available from the event store starting June 12
//   at 8pm ET until June 19 at 8pm ET" (Schematic:SID_Launcher_Flintlock_SR_Ore_T01, WID_Launcher_Flintlock_SR_Ore_T01's "Bowler"):
//   13 June on. The report came out on 12.61's days (26 May to the season's end), so 12.60 doesn't sell them.
// Everything sold "until June 19" runs to the store's end, the season's (17 June, before it). 🟡 The reports give no end for the
// 4.15 and 4.29 reports' items (Dashing Hare Ken, the Easter Egg Launcher, Bunny Brawler Luna, Blakebeard, the Powder Keg, Buccaneer
// Ramirez): Core keeps them to the store's end, as every other item of the season from April on. 🟡 No report gives a price, and the
// paks carry no catalog: a legendary hero's 2,800 Gold, a Mythic one's 3,200, a legendary schematic's 1,680; one each. Its trackers
// are Season12.* (Core's name); its items count down to the season's end, 17 June 2020 (its replay's 118 days), on Season 12's replay.
const season12StoreBuild = 11556442;
const s12Item = (templateId, price, from, until, fromBuild) => ({ templateId, price, limit: 1, from, until, fromBuild });
export const season12EventItems = [
  s12Item("Hero:hid_commando_035_caped_valentine_sr_t01", 2800, "2020-02-22T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 11556442),
  s12Item("Schematic:sid_sniper_valentine_bow_sr_ore_t01", 1680, "2020-02-22T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 11556442),
  s12Item("Hero:hid_ninja_023_sr_t01", 3200, "2020-02-29T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 11556442),
  s12Item("Hero:hid_commando_026_sr_t01", 2800, "2020-02-29T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 11556442),
  s12Item("Hero:hid_commando_013_stpatricks_m_sr_t01", 2800, "2020-03-07T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 11883027),
  s12Item("Hero:hid_outlander_013_stpatricks_sr_t01", 2800, "2020-03-14T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 11883027),
  s12Item("Hero:hid_commando_013_stpatricks_f_v1_sr_t01", 2800, "2020-03-21T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 12353830),
  s12Item("Hero:hid_commando_013_stpatricks_f_v2_sr_t01", 2800, "2020-03-28T00:00:00.000Z", "2020-04-04T00:00:00.000Z", 12353830),
  s12Item("Hero:hid_constructor_plasmadamage_easter_sr_t01", 2800, "2020-04-04T00:00:00.000Z", null, 12493283),
  s12Item("Hero:hid_commando_011_m_easter_sr_t01", 2800, "2020-04-11T00:00:00.000Z", null, 12493283),
  s12Item("Hero:hid_outlander_026_bunnyoutlander_sr_t01", 2800, "2020-04-11T00:00:00.000Z", null, 12493283),
  s12Item("Hero:hid_ninja_027_bunnyninja_sr_t01", 2800, "2020-04-18T00:00:00.000Z", null, 12837456),
  s12Item("Schematic:sid_launcher_grenade_easter_sr_ore_t01", 1680, "2020-04-18T00:00:00.000Z", null, 12837456),
  s12Item("Hero:hid_commando_028_bunnybrawler_sr_t01", 2800, "2020-04-25T00:00:00.000Z", null, 12905909),
  s12Item("Hero:hid_constructor_025_progressivepirateconstructor_sr_t01", 3200, "2020-05-02T00:00:00.000Z", null, 13137020),
  s12Item("Schematic:sid_sniper_flintlock_bow_sr_ore_t01", 1680, "2020-05-02T00:00:00.000Z", null, 13137020),
  s12Item("Hero:hid_commando_040_pirate_br_sr_t01", 2800, "2020-05-09T00:00:00.000Z", null, 13137020),
  s12Item("Hero:hid_ninja_026_reddragonninja_sr_t01", 2800, "2020-05-16T00:00:00.000Z", null, 13137020),
  s12Item("Hero:hid_commando_041_pirate_02_br_sr_t01", 2800, "2020-05-23T00:00:00.000Z", null, 13315662),
  s12Item("Schematic:sid_assault_flintlock_sr_ore_t01", 1680, "2020-05-23T00:00:00.000Z", null, 13315662),
  s12Item("Hero:hid_ninja_038_male_ninja_pirate_sr_t01", 2800, "2020-05-30T00:00:00.000Z", null, 13315662),
  s12Item("Hero:hid_commando_015_m_v1_blockbuster_sr_t01", 2800, "2020-06-06T00:00:00.000Z", null, 13498980),
  s12Item("Hero:hid_commando_015_f_v1_blockbuster_sr_t01", 2800, "2020-06-06T00:00:00.000Z", null, 13498980),
  s12Item("Schematic:sid_launcher_flintlock_sr_ore_t01", 1680, "2020-06-13T00:00:00.000Z", null, 13498980)];
// A season's items on sale at its replay's moment (from Season 12 on).
const datedItems = (items, season, now, earliest = 0) => {
  const moment = Math.max(seasonMoment(now, null, season).getTime(), earliest);
  return items.filter(({ templateId, from, until, fromBuild, withBuild }) => (moment >= Date.parse(from) || Number(currentBuild()) >= withBuild) && !(until && moment >= Date.parse(until))
    && !(Number(currentBuild()) < fromBuild)
    && !weeklyFeatured(now).some((item) => item.templateId === templateId)).map(({ from, until, fromBuild, withBuild, ...item }) => item);
};
const season12Items = (now) => datedItems(season12EventItems, 12, now);
export const season12StoreEnd = "2020-06-17T00:00:00.000Z";
const season12Now = () => storeEventNow() === lobbySeason12;
// 13.00's (CL-13649278) to 13.40's Chapter 2 Season 3 store, each item from its own day on Season 13's replay. Epic's Homebase Status
// Reports for the season (devtrackers.gg's copies; fortnite.com refuses scripted reads) date them, 8 PM ET being 00:00 UTC:
// - 6.17 report: the Walloper from June 19 (Schematic:SID_Blunt_Hammer_Flintlock_SR_Ore_T01, WID "Walloper") and Star-Spangled
//   Headhunter from June 26.
// - 6.30 report: Tricera Ops Ramirez (Hero:HID_Commando_039_Pajama_Party_SR_T01), Patriot Penny, Old Glory A.C. and Stars and
//   Stripes Jonesy, on sale with no day (🟡: from the report's, 1 July 00:00 UTC); Prehistoric Izza from July 10; Jurassic Ken from
//   July 17.
// - 7.21 report: Paleo Luna from July 24 and Archaeolo-Jess from July 31.
// - 8.5 report: Dennis Jr. and Surround Pound from August 7, Redline Ramirez from August 14.
// - 8.18 report: Tactical Assault Sledgehammer from August 21.
// The last two reports' items came out on 13.40's days, so earlier builds don't sell them, and end on September 4; the others name no end.
// The other Boombox and the Primal weapons are in 13.30's data, but no 2020 report has them in this store: the wikis' "Blasted Badlands"
// is the later years' too.
// 🟡 One of each. The Fortnite Wiki gives Old Glory A.C., Jurassic Ken and Archaeolo-Jess 2,800 Gold; the others have their kind's
// price, a legendary hero's 2,800, a Mythic one's 3,200 and a legendary schematic's 1,680.
// Its trackers are Season13.* (Core's name); its items count down to the season's end, 27 August 2020 00:00 UTC (its replay's 71 days).
// A build without an item's data leaves it out (eventStoreOffers), as 13.00 does Tricera Ops Ramirez and Jurassic Ken.
const season13StoreBuild = 13649278;
const s13Item = (templateId, price, from, until, fromBuild) => ({ templateId, price, limit: 1, from, until, fromBuild });
export const season13EventItems = [
  s13Item("Schematic:sid_blunt_hammer_flintlock_sr_ore_t01", 1680, "2020-06-20T00:00:00.000Z"),
  s13Item("Hero:hid_commando_guntough_f_4thjuly_sr_t01", 2800, "2020-06-27T00:00:00.000Z"),
  s13Item("Hero:hid_commando_039_pajama_party_sr_t01", 2800, "2020-07-01T00:00:00.000Z"),
  s13Item("Hero:hid_constructor_hammerplasma_4thjuly_sr_t01", 2800, "2020-07-01T00:00:00.000Z"),
  s13Item("Hero:hid_outlander_010_m_4thjuly_sr_t01", 2800, "2020-07-01T00:00:00.000Z"),
  s13Item("Hero:hid_commando_guntough_m_4thjuly_sr_t01", 2800, "2020-07-01T00:00:00.000Z"),
  s13Item("Hero:hid_constructor_027_dinoconstructor_sr_t01", 2800, "2020-07-11T00:00:00.000Z"),
  s13Item("Hero:hid_ninja_039_dino_ninja_sr_t01", 2800, "2020-07-18T00:00:00.000Z"),
  s13Item("Hero:hid_ninja_029_dinoninja_sr_t01", 2800, "2020-07-25T00:00:00.000Z"),
  s13Item("Hero:hid_outlander_zoneharvest_blockbuster_sr_t01", 2800, "2020-08-01T00:00:00.000Z"),
  s13Item("Hero:hid_constructor_029_radstoryconstructor_sr_t01", 3200, "2020-08-08T00:00:00.000Z", "2020-09-05T00:00:00.000Z", 14113327),
  s13Item("Schematic:sid_blunt_hammer_boombox_sr_ore_t01", 1680, "2020-08-08T00:00:00.000Z", "2020-09-05T00:00:00.000Z", 14113327),
  s13Item("Hero:hid_commando_011_f_v1_roadtrip_sr_t01", 2800, "2020-08-15T00:00:00.000Z", "2020-09-05T00:00:00.000Z", 14113327),
  s13Item("Hero:hid_commando_gunheadshot_m_v1_roadtrip_sr_t01", 2800, "2020-08-22T00:00:00.000Z", "2020-09-05T00:00:00.000Z", 14113327)];
const season13Items = (now) => datedItems(season13EventItems, 13, now);
export const season13StoreEnd = "2020-08-27T00:00:00.000Z";
const season13Now = () => storeEventNow() === lobbySeason13;
// 14.00's (CL-14211474), on Season 14's replay: Season 13's items run on into it, and Epic's Homebase Status Reports date the new ones,
// 8 PM ET: Hot Mix from August 28 to September 4 (8.18 report), Ragnarok from September 4, Plague Doctor Igor from September 11 and Black
// Blade from September 18 (9.3 report). Prices and limits are Season 13's by kind (🟡). Its trackers are Season14.* (Core's name; its paks
// have no lobby flag of the season), its countdown the season's end, 2 December 2020 00:00 UTC (its replay's 97 days).
// The replay starts on 27 August whichever of the season's builds is served first, so a build's own release day is the earliest it stands at here
// (14.10, CL-14312695: the summer's items are gone and Ragnarok is there), and 🟡 14.10, the build Igor came back on two days later, has him at once.
// 14.20 (CL-14354056), the report of 23 September: the Husk Grinder (WID_Edged_Axe_BlackMetal, "Husk Grinder") and Dirge Song
// (WID_Pistol_SingleBurst_BlackMetal, "Dirge Song") from September 25, JONESEE-BOT from October 2 and the Grave Digger, the assault rifle
// (SID_Assault_Auto_Halloween), from October 9, all 8 PM ET in the Event Store. It takes none of the others off: 🟡 they stay to the
// season's end. The two weapons came out within the build's first days, so 🟡 it has them at once, as 14.10 has Igor.
// 14.30 (CL-14456520), the report of 13 October: Dire and the Ghost Pistol from October 16, Raven and Bloodfinder A.C. from October 23, "Arrlene" Izza and
// the Spectral Blade from October 30, all 8 PM ET. Raven and Bloodfinder A.C. came two days after 14.40 (CL-14550713), so 🟡 it has them at once.
// 14.50 (CL-14643651), the report of 3 November: the Candy Corn LMG from November 6 and the Metal Marauder from November 13, 7 PM ET. It names no end.
// 14.60 (CL-14786821), the report of 18 November: Subzero Zenith from November 20 and Lynx Kassandra from November 27, 7 PM ET, no end named. Zenith came
// two days after the build, so 🟡 it has him at once.
const season14StoreBuild = 14211474;
const season14Store = "Season14";
export const season14EventItems = [...season13EventItems,
  s13Item("Schematic:sid_pistol_boombox_sr_ore_t01", 1680, "2020-08-29T00:00:00.000Z", "2020-09-05T00:00:00.000Z"),
  s13Item("Hero:hid_outlander_myth02_sr_t01", 3200, "2020-09-05T00:00:00.000Z"),
  { ...s13Item("Hero:hid_ninja_018_sr_t01", 2800, "2020-09-12T00:00:00.000Z"), withBuild: 14312695 },
  s13Item("Schematic:sid_edged_sword_blackmetal_sr_ore_t01", 1680, "2020-09-19T00:00:00.000Z"),
  { ...s13Item("Schematic:sid_edged_axe_blackmetal_sr_ore_t01", 1680, "2020-09-26T00:00:00.000Z", null, 14354056), withBuild: 14354056 },
  { ...s13Item("Schematic:sid_pistol_singleburst_blackmetal_sr_ore_t01", 1680, "2020-09-26T00:00:00.000Z", null, 14354056), withBuild: 14354056 },
  s13Item("Hero:hid_commando_032_halloweensoldier_sr_t01", 2800, "2020-10-03T00:00:00.000Z", null, 14354056),
  s13Item("Schematic:sid_assault_auto_halloween_sr_ore_t01", 1680, "2020-10-10T00:00:00.000Z", null, 14354056),
  s13Item("Hero:hid_ninja_019_sr_t01", 3200, "2020-10-17T00:00:00.000Z", null, 14456520),
  s13Item("Schematic:sid_pistol_halloween_handcannon_sr_ore_t01", 1680, "2020-10-17T00:00:00.000Z", null, 14456520),
  { ...s13Item("Hero:hid_commando_myth02_sr_t01", 2800, "2020-10-24T00:00:00.000Z", null, 14456520), withBuild: 14550713 },
  { ...s13Item("Hero:hid_outlander_zoneharvesthw_sr_t01", 2800, "2020-10-24T00:00:00.000Z", null, 14456520), withBuild: 14550713 },
  s13Item("Hero:hid_constructor_031_halloweenconstructor_sr_t01", 2800, "2020-10-31T00:00:00.000Z", null, 14456520),
  s13Item("Schematic:sid_edged_sword_halloween_sr_ore_t01", 1680, "2020-10-31T00:00:00.000Z", null, 14456520),
  s13Item("Schematic:sid_assault_lmg_halloween_sr_ore_t01", 1680, "2020-11-07T00:00:00.000Z", null, 14643651),
  s13Item("Schematic:sid_explosive_blackmetal_sr_ore_t01", 1680, "2020-11-14T00:00:00.000Z", null, 14643651),
  { ...s13Item("Hero:hid_outlander_022_sr_t01", 3200, "2020-11-21T00:00:00.000Z", null, 14786821), withBuild: 14786821 },
  s13Item("Hero:hid_ninja_023_sr_t01", 3200, "2020-11-28T00:00:00.000Z", null, 14786821)];
// 15.00's (CL-14835335), on Season 15's replay: Season 14's items run on into it, and the report of 2 December dates the new ones, 7 PM ET: Black
// Knight Garridan from December 4 and the Ice Queen from December 11 (Epic's news page of 12 December has the Cocoa .45 with her). No end named.
// Its countdown is the season's end, 16 March 2021 00:00 UTC. 🟡 Prices are Season 13's by kind.
const season15StoreBuild = 14835335;
const season15Store = "Season15";
export const season15EventItems = [...season14EventItems,
  s13Item("Hero:hid_constructor_018_sr_t01", 2800, "2020-12-05T00:00:00.000Z", null, 14835335),
  s13Item("Hero:hid_outlander_023_sr_t01", 2800, "2020-12-12T00:00:00.000Z", null, 14835335),
  s13Item("Schematic:sid_pistol_silenced_christmas_sr_ore_t01", 1680, "2020-12-12T00:00:00.000Z", null, 14835335),
  // 15.10's (CL-14937640), its Save the World report's Misfit Toys from 18 December, 7 PM ET: Jilly Teacup and the Pain Train.
  s13Item("Hero:hid_outlander_032_toyoutlander_sr_t01", 2800, "2020-12-19T00:00:00.000Z", null, 14937640),
  s13Item("Schematic:sid_assault_winter_sr_ore_t01", 1680, "2020-12-19T00:00:00.000Z", null, 14937640),
  // 15.20's (CL-15070882, 13 January 2021), its Save the World report's Snowball Launcher from 15 January, 7 PM ET: two days after the
  // build, so 🟡 it has it at once, as 14.60 has Subzero Zenith.
  { ...s13Item("Schematic:sid_launcher_grenade_winter_sr_ore_t01", 1680, "2021-01-16T00:00:00.000Z", null, 15070882), withBuild: 15070882 },
  // The same report (15 December 2020), 7 PM ET: Santa's Little Helper from December 25, Monks from January 1 and Cloaked Shadow from January 8. Jilly
  // Teacup is its Misfit Toys' reward, not the store's: 🟡 Core sells her as those quests don't run on these builds.
  s13Item("Schematic:sid_explosive_rocket_winter_sr_ore_t01", 1680, "2020-12-26T00:00:00.000Z", null, 14937640),
  s13Item("Hero:hid_ninja_034_toymonkey_sr_t01", 2800, "2021-01-02T00:00:00.000Z", null, 14937640),
  s13Item("Hero:hid_ninja_020_sr_t01", 2800, "2021-01-09T00:00:00.000Z", null, 14937640),
  // Mild Meadows' (events/ventures.js), by its reports, 7 PM ET. 15.21's of 21 January: Wukong and the Dragon's Fist from January 24, and Snuggle
  // Specialist Sarah from January 31. Stoneheart Farrah is its No Dancing quests' reward (🟡 sold here for Jilly's reason), from January 24. 15.30's of 3 and 16 February: Love Ranger Jonesy and the Heartbreaker from February 7, Anti-Cuddle Sarah from the 14th, Dashing Hawk and the
  // Love Song from the 21st, Fallen Love Ranger Jonesy from the 27th. 15.50's of 2 March: Battle Hound Jonesy from March 6 and Staredown Southie from the
  // 13th. All of them to April 3, past the season's end.
  s13Item("Hero:hid_commando_014_wukong_sr_t01", 3200, "2021-01-25T00:00:00.000Z", null, 15083856),
  s13Item("Schematic:sid_blunt_hammer_heavy_dragon_sr_ore_t01", 1680, "2021-01-25T00:00:00.000Z", null, 15083856),
  s13Item("Hero:hid_ninja_035_f_cupid_sr_t01", 2800, "2021-01-25T00:00:00.000Z", null, 15083856),
  s13Item("Hero:hid_ninja_009_f_valentine_sr_t01", 2800, "2021-02-01T00:00:00.000Z", null, 15083856),
  s13Item("Hero:hid_commando_guntough_valentine_sr_t01", 2800, "2021-02-08T00:00:00.000Z", null, 15341163),
  s13Item("Schematic:sid_sniper_crossbow_sr_ore_t01", 1680, "2021-02-08T00:00:00.000Z", null, 15341163),
  s13Item("Hero:hid_ninja_024_sr_t01", 2800, "2021-02-15T00:00:00.000Z", null, 15341163),
  s13Item("Hero:hid_commando_035_caped_valentine_sr_t01", 2800, "2021-02-22T00:00:00.000Z", null, 15341163),
  s13Item("Schematic:sid_sniper_valentine_bow_sr_ore_t01", 1680, "2021-02-22T00:00:00.000Z", null, 15341163),
  s13Item("Hero:hid_commando_026_sr_t01", 2800, "2021-02-28T00:00:00.000Z", null, 15341163),
  s13Item("Hero:hid_commando_013_stpatricks_m_sr_t01", 2800, "2021-03-07T00:00:00.000Z", null, 15526472),
  s13Item("Hero:hid_outlander_013_stpatricks_sr_t01", 2800, "2021-03-14T00:00:00.000Z", null, 15526472)];
// 16.00's (CL-15685441), on Season 16's replay: Mild Meadows' items run on, and the report of 16 March has the Wildcats, 8 PM ET: Four Leaf
// Wildcat from March 20 and Highland Warrior Wildcat from March 27, 2,800 Gold each as Season 12's. The report ends them all on April 3; what came
// after is the report of 30 March's, Update v16.10's day, so 🟡 16.00 keeps them to its countdown, the season's end (8 June 2021), rather than an empty store.
const season16StoreBuild = 15685441;
const season16Store = "Season16";
export const season16EventItems = [...season15EventItems,
  s13Item("Hero:hid_commando_013_stpatricks_f_v1_sr_t01", 2800, "2021-03-21T00:00:00.000Z", null, 15685441),
  s13Item("Hero:hid_commando_013_stpatricks_f_v2_sr_t01", 2800, "2021-03-28T00:00:00.000Z", null, 15685441)];
// 16.10's (CL-15913292), by the report of 30 March 2021, 8 PM ET: Miss Bunny Penny from April 3, Rabbit Raider Jonesy and Cottontail Eagle Eye from April
// 10. 🟡 2,800 Gold each, as the season's others: the report gives no price. Season 15's and 16.00's items left on April 3.
export const season1610EventItems = [
  ...season16EventItems.map((item) => ({ ...item, until: "2021-04-04T00:00:00.000Z" })),
  s13Item("Hero:hid_constructor_plasmadamage_easter_sr_t01", 2800, "2021-04-04T00:00:00.000Z", null, 15913292),
  s13Item("Hero:hid_commando_011_m_easter_sr_t01", 2800, "2021-04-11T00:00:00.000Z", null, 15913292),
  s13Item("Hero:hid_outlander_026_bunnyoutlander_sr_t01", 2800, "2021-04-11T00:00:00.000Z", null, 15913292)];
// 16.20's (CL-15987165), by the report of 13 April 2021, 8 PM ET: Dashing Hare Ken and the Easter Egg Launcher from April 17, Bunny Brawler Luna from April 24.
// 🟡 2,800 and 1,680 Gold, as the season's others.
export const season1620EventItems = [...season1610EventItems,
  s13Item("Hero:hid_ninja_027_bunnyninja_sr_t01", 2800, "2021-04-18T00:00:00.000Z", null, 15987165),
  s13Item("Schematic:sid_launcher_grenade_easter_sr_ore_t01", 1680, "2021-04-18T00:00:00.000Z", null, 15987165),
  s13Item("Hero:hid_commando_028_bunnybrawler_sr_t01", 2800, "2021-04-25T00:00:00.000Z", null, 15987165)];
// 16.30's (CL-16163563), by the report of 27 April 2021, 8 PM ET: the Powder Keg from May 1, Buccaneer Ramirez from May 8. 🟡 1,680 and 2,800 Gold, as the season's others.
export const season1630EventItems = [...season1620EventItems,
  s13Item("Schematic:sid_sniper_flintlock_bow_sr_ore_t01", 1680, "2021-05-02T00:00:00.000Z", null, 16163563),
  s13Item("Hero:hid_commando_040_pirate_br_sr_t01", 2800, "2021-05-09T00:00:00.000Z", null, 16163563)];
const season16List = () => (Number(currentBuild()) >= 16163563 ? season1630EventItems : Number(currentBuild()) >= 15987165 ? season1620EventItems : Number(currentBuild()) >= 15913292 ? season1610EventItems : season16EventItems);
const season16Items = (now) => datedItems(season16List(), 16, now, releasedOn(currentBuild()) ?? 0);
export const season16StoreEnd = "2021-06-08T00:00:00.000Z";
const season16Now = () => storeEventNow() === season16Store;
const season15Items = (now) => datedItems(season15EventItems, 15, now, releasedOn(currentBuild()) ?? 0);
export const season15StoreEnd = "2021-03-16T00:00:00.000Z";
const season15Now = () => storeEventNow() === season15Store;
const season14Items = (now) => datedItems(season14EventItems, 14, now, releasedOn(currentBuild()) ?? 0);
export const season14StoreEnd = "2020-12-02T00:00:00.000Z";
const season14Now = () => storeEventNow() === season14Store;
// No event running: 5.0's persistent weekly store alone (persistentWeeklyBuild), with no event items.
const noEventNow = () => storeEventNow() === null;
const persistentOnlyNow = () => noEventNow() && Number(currentBuild()) >= persistentWeeklyBuild;
const runningEventItems = (now) => (storms2018() ? stormsEventItems : springNow() ? springItemsNow() : blockbusterNow() ? blockbusterItems(now)
  : roadTripNow() ? roadTripEventItems(now) : cramSessionNow() ? cramSessionItems(now) : fortnitemaresNow() ? fortnitemaresItems(now)
    : frostniteNow() ? frostniteItems(now) : yarrrNow() ? yarrrItems() : season9Now() ? season9Items(now) : season10Now() ? season10Items(now)
      : season11Now() ? season11Items(now) : season12Now() ? season12Items(now) : season13Now() ? season13Items(now)
        : season14Now() ? season14Items(now) : season15Now() ? season15Items(now) : season16Now() ? season16Items(now) : season7Now() || persistentOnlyNow() ? [] : eventItems);
const eventItemsNow = (now = new Date()) => [...runningEventItems(now), ...season7Items(now)];
export const eventStoreInstanceNow = () => (storms2018() ? "MutantStorms2018.STWSpecialEventStoreFront"
  : springNow() ? "Spring2018.STWSpecialEventStoreFront" : blockbusterNow() ? "Blockbuster2018.STWSpecialEventStoreFront"
    : roadTripNow() ? "RoadTrip2018.STWSpecialEventStoreFront" : cramSessionNow() ? "CramSession2018.STWSpecialEventStoreFront"
      : fortnitemaresNow() ? "Fortnitemares2018.STWSpecialEventStoreFront" : frostniteNow() || season7Now() ? "Winter2018.STWSpecialEventStoreFront"
        : yarrrNow() ? "Spring2019.STWSpecialEventStoreFront" : season9Now() ? "Season9.STWSpecialEventStoreFront"
          : season10Now() ? "Season10.STWSpecialEventStoreFront" : season11Now() ? "Season11.STWSpecialEventStoreFront"
            : season12Now() ? "Season12.STWSpecialEventStoreFront" : season13Now() ? "Season13.STWSpecialEventStoreFront"
              : season14Now() ? "Season14.STWSpecialEventStoreFront" : season15Now() ? "Season15.STWSpecialEventStoreFront"
                : season16Now() ? "Season16.STWSpecialEventStoreFront" : eventStoreInstance);
export const weeklyStoreInstanceNow = () => (storms2018() ? "MutantStorms2018.STWRotationalEventStorefront"
  : springNow() ? "Spring2018.STWRotationalEventStorefront" : blockbusterNow() ? "Blockbuster2018.STWRotationalEventStorefront"
    : roadTripNow() ? "RoadTrip2018.STWRotationalEventStorefront" : cramSessionNow() ? "CramSession2018.STWRotationalEventStorefront"
      : fortnitemaresNow() ? "Fortnitemares2018.STWRotationalEventStorefront" : frostniteNow() ? "Winter2018.STWRotationalEventStorefront"
        : yarrrNow() ? "Spring2019.STWRotationalEventStorefront" : season9Now() ? "Season9.STWRotationalEventStorefront"
          : season10Now() ? "Season10.STWRotationalEventStorefront" : season11Now() ? "Season11.STWRotationalEventStorefront"
            : season12Now() ? "Season12.STWRotationalEventStorefront" : season13Now() ? "Season13.STWRotationalEventStorefront"
              : season14Now() ? "Season14.STWRotationalEventStorefront" : season15Now() ? "Season15.STWRotationalEventStorefront"
                : season16Now() ? "Season16.STWRotationalEventStorefront" : weeklyStoreInstance);

// The store is open while the requesting build runs Survive the Holidays (or 2.3's to 2.4.2's storms, 2.5's Spring It
// On!, 3.5.1's Into the Storm, 4.0's to 4.2's Blockbuster, 5.0's Road Trip or 6.00's Cram Session) and its data has
// Seasonal Gold; on 5.0 and later always (the persistent weekly store).
export const hasEventStore = () => (isEventActive(winter2017) || isEventActive(mutantStorms2018) || isEventActive(spring2018) || isEventActive(storm2018)
  || isEventActive(blockbuster2018) || isEventActive(roadTrip2018) || isEventActive(cramSession2018) || isEventActive(fortnitemares2018)
  || isEventActive(frostnite2018) || Number(currentBuild()) >= persistentWeeklyBuild)
  && Boolean(getItem(seasonalGold));

const has = ({ templateId }) => Boolean(getItem(templateId));
const nameOf = (templateId) => templateId.split(":")[1].toLowerCase();

// Survive the Holidays' end on Epic's clock.
export const winter2017End = "2018-01-25T00:00:00.000Z";

// The calendar's Event Store countdowns, none while it is closed.
export function eventStoreEnds(now = new Date()) {
  if (!hasEventStore()) return {};
  const end = storms2018() ? mutantStorms2018End : springNow() ? spring2018End : blockbusterNow() ? blockbuster2018End
    : roadTripNow() ? roadTrip2018End : cramSessionNow() ? cramSession2018End : fortnitemaresNow() ? fortnitemares2018StoreEnd
      : frostniteNow() || season7Now() ? frostnite2018StoreEnd : yarrrNow() ? spring2019StoreEnd : season9Now() ? season9StoreEnd
        : season10Now() ? season10StoreEnd : season11Now() ? season11StoreEnd : season12Now() ? season12StoreEnd
          : season13Now() ? season13StoreEnd : season14Now() ? season14StoreEnd : season15Now() ? season15StoreEnd
            : season16Now() ? season16StoreEnd : persistentOnlyNow() ? null : winter2017End;
  if (!end) return { stwEventStoreEnd: weeklyStoreEnd(now), stwWeeklyStoreEnd: weeklyStoreEnd(now) };
  return { stwEventStoreEnd: nextReplayOf(end, now), stwWeeklyStoreEnd: weeklyStoreEnd(now) };
}

// The week the weekly items are for: the day their countdown (the calendar's stwWeeklyStoreEnd) ends, e.g. "20261104".
export const storeWeek = (now = new Date()) => weeklyStoreEnd(now).toISOString().slice(0, 10).replaceAll("-", "");

// A number from 0 to 1 for each of a week's picks, the same every time for that week.
function weekRandom(week, index) {
  return crypto.createHash("sha256").update(`${weeklyStorefront}:${week}:${index}`).digest().readUInt32BE(0) / 0x100000000;
}

// The week's picks, from the items the requesting build has: one from each pick's pool, and two resources.
// The event's own items aren't picked; they are worked out once (each event check reads the events settings).
function weeklyItems(week, now = new Date()) {
  const eventItems = new Set(eventItemsNow(now).map(({ templateId }) => templateId));
  if (blockbusterNow()) {
    const featured = weeklyFeatured(now).filter(has);
    const taken = new Set([...eventItems, ...featured.map(({ templateId }) => templateId)]);
    let index = 0;
    const pick = (names, id) => {
      const offered = names.map(id).filter((templateId) => getItem(templateId) && !taken.has(templateId));
      const chosen = offered[Math.floor(weekRandom(week, index++) * offered.length)];
      taken.add(chosen);
      return chosen;
    };
    const epic = (name) => `Schematic:sid_${name}_vr_ore_t01`;
    const picks = season4Recorded[currentBuild()] ?? {
      epics: [pick(coreWeapons, epic), pick(coreWeapons, epic)],
      rareHero: pick(coreHeroes, (name) => `Hero:hid_${name}_r_t01`),
      uncommonHero: pick(coreHeroes, (name) => `Hero:hid_${name}_uc_t01`),
      coins: [pick(coreWeapons, (name) => `Schematic:sid_${name}_sr_ore_t01`), pick(coreTraps, (name) => `Schematic:sid_${name}_sr_t01`)]
    };
    return [...featured, ...season4Weekly(picks).filter(({ templateId }) => templateId && getItem(templateId))];
  }
  const picks = weeklyPicks.map(({ pool, price, limit }, index) => {
    const offered = pool.filter((templateId) => getItem(templateId) && !eventItems.has(templateId));
    return offered.length ? { templateId: offered[Math.floor(weekRandom(week, index) * offered.length)], price, limit } : undefined;
  }).filter(Boolean);
  const resources = weeklyResources.filter(has);
  const first = Math.floor(weekRandom(week, weeklyPicks.length) * resources.length);
  const second = (first + 1 + Math.floor(weekRandom(week, weeklyPicks.length + 1) * (resources.length - 1))) % resources.length;
  const chosen = resources.length > 1 ? [resources[first], resources[second]] : resources;
  // The Daily Coin picks, never the week's Seasonal Gold schematic.
  const coinPicks = getItem(dailyCoins) ? dailyCoinOffers().map(({ pool, ...offer }, index) => {
    const offered = pool.filter((templateId) => getItem(templateId) && !picks.some((pick) => pick.templateId === templateId));
    return offered.length
      ? { ...offer, templateId: offered[Math.floor(weekRandom(week, weeklyPicks.length + 2 + index) * offered.length)] } : undefined;
  }).filter(Boolean) : [];
  const perks = perksNow().filter(has);
  return [...weeklyFeatured(now).filter(has), ...coinPicks, ...picks.slice(0, 3), ...chosen, ...weeklyStaplesNow().filter(has), ...perks, ...picks.slice(3)];
}

const toOffer = (offerId, instance) => ({ templateId, quantity = 1, price, limit, currency = seasonalGold }) => ({
  offerId,
  templateId,
  quantity,
  title: "",
  currencyType: "GameItem",
  currencySubType: currency,
  price,
  eventLimit: limit,
  purchaseLimitingEventId: instance,
  stwEventStore: true
});

// The Event Store's offers by storefront, none when it is closed.
export function eventStoreOffers(now = new Date()) {
  if (!hasEventStore()) return { [eventStorefront]: [], [weeklyStorefront]: [] };
  const week = storeWeek(now);
  const offerName = (item) => `${nameOf(item.templateId)}${item.quantity > 1 ? `_x${item.quantity}` : ""}${item.currency === dailyCoins ? "_dailycoins" : ""}`;
  const eventInstance = eventStoreInstanceNow();
  const weeklyInstance = weeklyStoreInstanceNow();
  return {
    [eventStorefront]: eventItemsNow(now).filter(has).map((item) => toOffer(`core_stw_event_${offerName(item)}`, eventInstance)(item)),
    [weeklyStorefront]: weeklyItems(week, now).map((item) => toOffer(`core_stw_weekly_${week}_${offerName(item)}`, weeklyInstance)(item))
  };
}

const trackerOf = (profile, instance) => Object.entries(profile.items).find(([, item]) =>
  item.templateId.toLowerCase() === eventPurchaseTracker.toLowerCase()
  && String(item.attributes?.event_instance_id ?? "").toLowerCase() === instance.toLowerCase());

// Gives profile0 the trackers the store's limits count on while it is open, and takes the past weeks' purchases out of
// the weekly one. tracker: profile0's change tracker. Returns the trackers' item ids by instance.
export function ensureEventPurchaseTrackers(tracker, now = new Date()) {
  if (!hasEventStore()) return {};
  const ids = {};
  const weeklyInstance = weeklyStoreInstanceNow();
  for (const instance of [eventStoreInstanceNow(), weeklyInstance]) {
    const found = trackerOf(tracker.profile, instance);
    if (found) {
      ids[instance] = found[0];
      continue;
    }
    const itemId = crypto.randomUUID();
    tracker.addItem(itemId, {
      templateId: eventPurchaseTracker,
      attributes: { event_purchases: {}, event_instance_id: instance, _private: false, devName: "" },
      quantity: 1
    });
    ids[instance] = itemId;
  }
  const weeklyId = ids[weeklyInstance];
  const purchases = tracker.profile.items[weeklyId].attributes.event_purchases ?? {};
  const thisWeek = `core_stw_weekly_${storeWeek(now)}_`;
  const kept = Object.fromEntries(Object.entries(purchases).filter(([offerId]) => offerId.startsWith(thisWeek)));
  if (Object.keys(kept).length !== Object.keys(purchases).length) tracker.setItemAttribute(weeklyId, "event_purchases", kept);
  return ids;
}

// How many of an Event Store offer the account has bought.
export function eventPurchases(profile, offer) {
  const found = trackerOf(profile, offer.purchaseLimitingEventId);
  return found?.[1].attributes?.event_purchases?.[offer.offerId] ?? 0;
}

// Counts quantity more of an offer bought, in its tracker. tracker: profile0's change tracker.
export function recordEventPurchase(tracker, offer, quantity, now = new Date()) {
  const itemId = ensureEventPurchaseTrackers(tracker, now)[offer.purchaseLimitingEventId];
  const purchases = tracker.profile.items[itemId].attributes.event_purchases ?? {};
  tracker.setItemAttribute(itemId, "event_purchases", { ...purchases, [offer.offerId]: (purchases[offer.offerId] ?? 0) + quantity });
}
