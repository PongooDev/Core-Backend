import { currentBuild } from "../builds/context.js";
import { outWithBuild } from "../builds/detect.js";
import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { beforeDungeons2020 } from "./dungeons.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { cramSession2018, cramSession2020, cramSession2021, cramSessionAutumn2020, isEventActive, scheduleEventFlags } from "./events.js";

export { cramSession2018, cramSession2020, cramSession2021, cramSessionAutumn2020 };

// Cram Session (6.00, CL-4395664 and CL-4402180; events.js cramSession2018), Save the World's Season 6 mini-event, Update
// v6.00: "Level-up and evolve your favorite items during the Cram Session mini event! Mini-Boss Mission Alerts are active,
// and up to 10 can be completed per day. For the duration of the event, Mini-Boss Mission Alerts will drop two XP,
// Evolution Material, RE-Perk, or Perk-UP rewards instead of one. Mini-Boss Mission Alerts will drop Gold instead of
// Tickets. Mini-Boss Mission Alerts will not drop Heroes, Schematics, Survivors, Mini-Llamas, Transform Keys or V-Bucks
// during this event. Added four quest lines, each of which has ten stages that grant increasingly better one time
// rewards upon completion, (Hero/Schematic/Survivor XP, Evolution Materials, PERK-UPs or Gold). Has repeatable quests
// that award Elemental PERK-UPs, RE-PERKs and Evolution Materials", and "Event Store will feature MEGA B.A.S.E. Kyle for
// the duration of Cram Session". It runs on 6.00 by its build, as Road Trip on 5.0 (🟡 its end: Update v6.00 doesn't date it;
// its Event Store items count down to Season 6's end on the replay, cramSession2018End). 6.01 (CL-4417689 and CL-4424678)
// runs it too: Update v6.00 has the Weekly Store "feature some returning items during Cram Session", a week each, and
// Update v6.01's are the second week's (the Lead Sled and the Obliterator, store/eventstore.js); its notes end nothing,
// and its data has the same quests (6.01's quests.json is 6.00's). 6.02 (CL-4442095 and CL-4461277) runs it as well:
// Update v6.02's Weekly Store items are the third week's (the Noble Launcher and the Vindertech Disintegrator), and its
// quests.json is 6.00's still. 6.10 (CL-4464155, CL-4476098 and CL-4480234) runs it too: Update v6.10's Weekly Store items
// are the fourth week's (the Rat King and the Grave Digger), its notes end nothing (Fortnitemares came with Update v6.20),
// and its quests.json keeps every Cram Session quest (it adds the Beta Storm's ten, NewMissionIntro_RtDRedux_1 to _10,
// which nothing here gives: their mission alert isn't in the client's files).
// 6.20 (CL-4497486) ends it: Update v6.20's "Miniboss Mission Alerts have been returned to their normal reward amounts, and
// once again grant Event Tickets (Candy) instead of Gold" is Fortnitemares' (events/events.js fortnitemares2018), so
// Cram Session runs to 6.10 (🟡 Epic's last day isn't in the notes: the replay keeps it to Season 6's end on 6.00 to 6.10).
//
// Its quests, every quest whose Category is QuestCategoryTable's LTE_Autumn row ("Event: Cram Session"), which nothing in
// 6.00's data grants (Epic's servers handed them out), granted at quest login while it runs:
// - the four lines' first stages (Quests/Events/Autumn), AutumnQuest_ExploreZones_1 ("Let's Explore": fully explore 3
//   zones in 5+ missions), AutumnQuest_TreasureChests_1 ("Treasure Hunter": 3 chests), AutumnQuest_Safes_1
//   ("Safecracking": a safe, 300 Gold) and AutumnQuest_KillHusks_1 ("The Air Itself is Filled with Husks": 500 husks);
//   each stage's hidden reward is the next (_2 to _10), so the rest of each line follows from the data;
// - the notes' "repeatable quests that award Elemental PERK-UPs, RE-PERKs and Evolution Materials" (Quests/Generic, each
//   a TransientQuest granting itself again as its hidden reward, Core-Backend #329): GenericQuest_KillFireHusks_Repeatable
//   ("Set the World on Fire": 300 Fire Husks, 100 FIRE-UP!), _KillNatureHusks_ ("Forces of Nature": 300 Nature Husks,
//   100 AMP-UP!), _KillWaterHusks_ ("A Watery Grave": 300 Water Husks, 100 FROST-UP!), _KillMistMonsters_ ("Danger in the
//   Mist": 50 Mist Monsters, 100 RE-PERK!) and _KillMiniBosses_ ("You're Not the "Mini-Boss" of Me": a Mini-Boss alert's
//   Mini-Boss, a choice of 8, 4 or 2 of the first three evolution materials). The four perk quests are in Core's data
//   from 5.0 (CL-4214610), Road Trip's there (events/roadtrip2018.js); GenericQuest_CompleteStormZones_Repeatable, beside them, is Road Trip's
//   (LTE_HordeBash) in 6.00's data.
// HalloweenQuest_KillVlad, new in 6.00's data too, is Fortnitemares 2018's (Update v6.20), not Cram Session's.
export const cramSessionQuests = ["autumnquest_explorezones_1", "autumnquest_treasurechests_1", "autumnquest_safes_1",
  "autumnquest_killhusks_1", "genericquest_killfirehusks_repeatable", "genericquest_killnaturehusks_repeatable",
  "genericquest_killwaterhusks_repeatable", "genericquest_killmistmonsters_repeatable",
  "genericquest_killminibosses_repeatable"];

// It came back in March 2020, on 12.21 (CL-12353830): Epic's Homebase Status Report of 17 March 2020 (its text on devtrackers.gg), "until
// April 3rd", has the Mini-Boss alerts drop extra "XP, Evolution Material, RE-Perk, or Perk-UP rewards instead of one" and "continue to
// drop Tickets", and the four quest lines of ten stages. It names no repeatable quest, no store item and no Gold, so those stay 2018's.
// The lines start over once for an account that played 2018's (events/quests.js startEventRuns).
export const cramSession2020Quests = cramSessionQuests.filter((questId) => questId.startsWith("autumnquest_"));
scheduleEventFlags(cramSession2020, () => beforeDungeons2020());

// And in the autumn, on 14.30 (CL-14456520), 14.40 (CL-14550713), 14.50 (CL-14643651) and 14.60 (CL-14786821): Epic's Homebase Status Report of 13 October 2020 has the same Mini-Boss alerts and four lines from
// 30 October, 8 PM ET, to 20 November, on Season 14's replay here. 🟡 The hour of the end is Core's.
const cramSessionAutumn2020From = "2020-10-31T00:00:00.000Z";
const cramSessionAutumn2020End = "2020-11-21T00:00:00.000Z";
scheduleEventFlags(cramSessionAutumn2020, () => {
  const now = withoutSeasonStartRecording(() => seasonMoment(new Date(), null, 14)).getTime();
  return now >= Date.parse(cramSessionAutumn2020From) && now < Date.parse(cramSessionAutumn2020End);
});
// And in spring 2021, 13 March (7 PM ET) to 3 April (Epic's Homebase Status Reports of 2 and 16 March 2021): from its day of Season 15's replay on 15.50
// (CL-15526472), and on 16.00 (CL-15685441), which came out within it, for the whole build, as Mild Meadows (events/ventures.js).
const cramSession2021From = "2021-03-14T00:00:00.000Z";
scheduleEventFlags(cramSession2021, () => outWithBuild(currentBuild(), cramSession2021From)
  || withoutSeasonStartRecording(() => seasonMoment(new Date(), null, 15)).getTime() >= Date.parse(cramSession2021From));
// Any run after 2018's.
export const cramSessionReturns = () => [cramSession2020, cramSessionAutumn2020, cramSession2021].some((name) => isEventActive(name));

// The requesting build's Cram Session quests, when the event runs there.
export const cramSessionEventQuests = () => (isEventActive(cramSession2018) ? cramSessionQuests : cramSessionReturns() ? cramSession2020Quests : [])
  .filter((questId) => getQuest(questId));

// Its Event Store (store/eventstore.js): MEGA B.A.S.E. Kyle (HID_Constructor_BASEBig_SR_T01, "MEGABASE Kyle" in 6.00's
// data, a Mythic Constructor) at the Fortnite Wiki's 3,200 Gold ("available for purchase in the Event Store for 3,200
// Gold, for the duration of Cram Session"), one (🟡 the limit is Core's, as Ragnarok's). Its trackers are
// CramSession2018.* (Core's name: the event store's instance ids are the backend's).
export const cramSessionEventItems = [{ templateId: "Hero:hid_constructor_basebig_sr_t01", price: 3200, limit: 1 }];
// 🟡 Update v6.00 doesn't say when Cram Session ended: its items count down to the end of Season 6 (Season 7 began on 6
// December 2018), on Season 6's replay.
export const cramSession2018End = "2018-12-06T00:00:00.000Z";

// Its Mini-Boss alerts (world/theaters.js, MissionAlert_MiniBoss): "two XP, Evolution Material" (the Fortnite Wiki's Cram
// Session: "additional XP, Evolution Materials, RE-PERK!, or PERK-UP! rewards instead of one") and Gold "instead of
// Tickets", without the heroes, schematics, survivors, llamas, transform keys or V-Bucks the alerts give otherwise. So an
// alert gives the zone's evolution material pack as always, two picks rolled from its seed (pick, a function the caller
// passes: (choices, seed) => one choice) among the tier's Hero, Schematic and Survivor XP packs, the zone's evolution
// pack and, from Plankerton, a RE-PERK! or the zone's PERK-UP! pack (perkPacks), and Gold by the alert row's zone as
// Blockbuster's tickets were (🟡 Core's: 50, 70, 90, 120; the notes give no amount), or 2020's the season's tickets, as many (currency).
const goldByZone = [50, 70, 90, 120];
export const cramSessionGold = (zone) => goldByZone[Math.min(Math.max(zone, 1), goldByZone.length) - 1];
export function cramSessionMiniBossRewards(zone, tier, seed, { pick, perkPacks, currency }) {
  const evolution = [`CardPack:zcp_reagent_c_t0${zone}_high`, 1];
  const choices = [...["heroxp", "schematicxp", "personnelxp"].map((kind) => [`CardPack:zcp_${kind}_t${tier}`, 1]), evolution, ...perkPacks]
    .filter(([templateId]) => getItem(templateId));
  const picks = choices.length ? [pick(choices, `${seed}:cram:1`), pick(choices, `${seed}:cram:2`)] : [];
  // The same pack twice is one reward of twice the quantity.
  const merged = new Map();
  for (const [templateId, quantity] of [evolution, ...picks, ...(getItem(currency) ? [[currency, cramSessionGold(zone)]] : [])]) {
    merged.set(templateId, (merged.get(templateId) ?? 0) + quantity);
  }
  return [...merged];
}
