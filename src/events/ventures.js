import { currentBuild } from "../builds/context.js";
import { getQuest } from "../gamedata/quests.js";
import { findQuestItem, isDone } from "../profiles/quests.js";
import { adventureVentureFlag, hexsylvaniaVentureFlag, isEventActive, newBeginningsVentureFlag, redWillowsEveFlag, valorFlag, ventures, venturesFlag, winterfestVentureFlag } from "./events.js";

export { adventureVentureFlag, hexsylvaniaVentureFlag, newBeginningsVentureFlag, ventures, venturesFlag, winterfestVentureFlag };

// The theater's slot and so its world profile, the venture's own backpack (world/ventures.js).
export const venturesTheaterSlot = 2;
export const venturesTheaterProfile = `theater${venturesTheaterSlot}`;

// Save the World's Ventures (13.30, CL-13884634), Epic's name Phoenix; its first season RoadTrip is "Blasted Badlands". Epic's
// Homebase Status Report of 21 July 2020: it opens on 27 July, 8 PM ET, after which the venture level sets the player's power in
// the zone, the backpack is the venture's own, and both start over with the next season (that of 18 August: until 3 September,
// 8 PM ET). 13.30 is the build it came out with, so it is on for the whole of 13.30 whatever the season's replay says: 🟡 Core's
// choice, else a host would wait six weeks for it. EventFlag.Phoenix.RoadTrip is what PhoenixSeasonDisplayInfoMap keys the season's
// name, colours and quest pages on.
// 14.00 (CL-14211474, 27 August 2020) runs it too, for the whole build: it came out in the season's last week, its level table is 13.40's, and
// the next season, Hexsylvania (EventFlag.Phoenix.Fortnitemares, whose quests its paks have already), began on 10 September with v14.10
// (Epic's Homebase Status Report of 3 September 2020).
// 14.10 (CL-14312695, and 14.20, CL-14354056, 14.30, CL-14456520, and 14.40, CL-14550713, after it) came out with that season, Hexsylvania, so it runs it for the whole build (🟡 as 13.30 its own): its difficulty rows and
// level table (both seasons' rows in one, keyed on the flag) are in its paks, and the 60 Fall_Seasonal quests have its tag,
// Stat.Theater.Phoenix.Fortnitemares. Epic's ended with Fortnitemares, on 20 November.
// 14.60 (CL-14786821, 18 November 2020) came out two days before the next one, Winterfest's (Epic's Homebase Status Report of that day: 20 November,
// 7 PM ET, "Super Heroic", less XP a level), so it runs that for the whole build (🟡 as 14.10 its own).
// 15.20 (CL-15070882, 13 January 2021) runs it on, and its paks have the season after it already: New Beginnings (EventFlag.Phoenix.NewBeginnings, the 60
// Beginnings_Seasonal quests).
// That is Mild Meadows: 24 January 2021, 7 PM ET, to 3 April, 7 PM ET (Epic's Homebase Status Report of 21 January 2021), so 15.30 (CL-15341163, 2 February)
// and 15.50 (CL-15526472, 2 March) are in it from their first day to their last. 15.21 (20 January) came out four days before it and stays in the winter.
// 16.10 (CL-15913292, 30 March 2021) came out four days before the next, Scurvy Shoals (EventFlag.Phoenix.Adventure; Phoenix_AdventureQuestData's callout has
// the name): 3 April 2021, 8 PM ET, to 19 June, 8 PM ET (Epic's Homebase Status Report of 30 March 2021), so it runs that for the whole build (events.js).
// 13.00's and 13.20's paks have the difficulty rows and the XP packs already, but no quest, flag or level table: not on there.
//
// The theater is world/ventures.js, the level track and the season's start profiles/ventures.js.

// The quests nothing in the data grants, the first of each chain (each pays the next as a hidden reward). Blasted Badlands': "Imposter!"'s fifteen
// (Phoenix_GatherCollect_Quest_A1 to Phoenix_Complete_A15, the eighth pays the hero Dennis) and the season's five of twelve.
// PhoenixQuest_Tutorial_Theater isn't here: OutpostQuest_T1_L3 grants it, and naming it would make that story quest one of the
// event's line (events/quests.js follows the grants both ways).
export const venturesQuests = [
  "phoenix_gathercollect_quest_a1",
  "phoenixseasonal_mission_01",
  "phoenixseasonal_monster_01",
  "phoenixseasonal_weapon_01",
  "phoenix_seasonal_destroy_summer_01",
  "phoenix_seasonal_locating_01"
];
// Hexsylvania's: five of twelve. Its story is the Fortnitemares quest line, played in its zone (events/fortnitemares2020.js).
export const hexsylvaniaVentureQuests = [
  "fall_seasonal_mission_01",
  "fall_seasonal_monster_01",
  "fall_seasonal_weapon_01",
  "fall_seasonal_destroy_01",
  "fall_seasonal_locating_01"
];

// Winterfest's: five of twelve again, and the one beside them (two alert missions; its category is the season's).
export const winterfestVentureQuests = [
  "winter_seasonal_mission_01",
  "winter_seasonal_monster_01",
  "winter_seasonal_weapon_01",
  "winter_seasonal_destroy_01",
  "winter_seasonal_locating_01",
  "winter_phoenix_quest_side_01"
];

// Mild Meadows': five of twelve.
export const newBeginningsVentureQuests = [
  "beginnings_seasonal_mission_01",
  "beginnings_seasonal_monster_01",
  "beginnings_seasonal_weapon_01",
  "beginnings_seasonal_destroy_01",
  "beginnings_seasonal_locating_01"
];

// Scurvy Shoals': five of twelve.
export const adventureVentureQuests = [
  "adventure_seasonal_mission_01",
  "adventure_seasonal_monster_01",
  "adventure_seasonal_weapon_01",
  "adventure_seasonal_destroy_01",
  "adventure_seasonal_locating_01"
];

// 15.20's Red Willow's Eve, ten quests in the winter's Venture with Ray, each paying the next as a hidden reward: from Let It Slush
// (Phoenix_Fetch_Quest_C1) to Silent Light, which pays the Legendary hero Red Willow. Its callout asks for the Ventures' unlock too
// (Phoenix_Winter_QuestData). 🟡 It is on for the whole build, as Clip's Nightmare was (events/fortnitemares2020.js).
export const redWillowsEveQuests = ["phoenix_fetch_quest_c1"];

export function redWillowsEveEventQuests(profile) {
  if (!isEventActive(redWillowsEveFlag) || !venturesUnlocked(profile)) return [];
  return redWillowsEveQuests.filter((questId) => getQuest(questId));
}

// 15.50's Valor, seven quests in Mild Meadows with Major Oswald, who has lost his cool, each paying the next as a hidden reward: from V_Eliminate_Quest_A1
// to V_Fetch_Quest_A7, which pays the Legendary hero Major Oswald. It asks for the Ventures' unlock too (Phoenix_Spring_QuestData). It was live from
// 27 February 2021, before 15.50, so it is on for the whole build.
export const valorQuests = ["v_eliminate_quest_a1"];

export function valorEventQuests(profile) {
  if (!isEventActive(valorFlag) || !venturesUnlocked(profile)) return [];
  return valorQuests.filter((questId) => getQuest(questId));
}

// The seasons, by their flag's last part (the name profiles/ventures.js notes on an account, and gamedata/ventures.json's).
const seasons = [
  { name: "RoadTrip", flag: venturesFlag, quests: venturesQuests },
  { name: "Fortnitemares", flag: hexsylvaniaVentureFlag, quests: hexsylvaniaVentureQuests },
  { name: "Winterfest", flag: winterfestVentureFlag, quests: winterfestVentureQuests },
  { name: "NewBeginnings", flag: newBeginningsVentureFlag, quests: newBeginningsVentureQuests },
  { name: "Adventure", flag: adventureVentureFlag, quests: adventureVentureQuests }
];
export const venturesSeasonNow = () => seasons.find(({ flag }) => isEventActive(flag)) ?? null;

// PhoenixSeasonDisplayInfoMap keys the season's look (the level bar and power colours of PhoenixDisplayInfo_NewBeginnings, row 5) on RoadTrip's flag in both
// 15.30's and 15.50's paks, so Mild Meadows would show Blasted Badlands' (row 1, the one without a flag). 🟡 Epic's fix for it isn't recorded; Core
// gives the row its season's flag as Epic's hotfixes changed rows. 15.50 and 16.00 have the table in the SaveTheWorld plugin.
const seasonLookTables = { 15341163: "/Game/UI/Frontend/TopBar/PhoenixSeasonData/PhoenixSeasonDisplayInfoMap",
  15526472: "/SaveTheWorld/UI/Frontend/TopBar/PhoenixSeasonData/PhoenixSeasonDisplayInfoMap",
  15685441: "/SaveTheWorld/UI/Frontend/TopBar/PhoenixSeasonData/PhoenixSeasonDisplayInfoMap" };
export function venturesLookRows(changelist = currentBuild()) {
  const table = seasonLookTables[Number(changelist)];
  return table && isEventActive(newBeginningsVentureFlag) ? [{ table, dataTable: true, row: "5", column: "EventFlagName", value: newBeginningsVentureFlag }] : [];
}

// Stonewood's third Storm Shield Defense opens Ventures: it is the quest that grants the theater's hidden tutorial.
export const venturesUnlockQuest = "outpostquest_t1_l3";
export function venturesUnlocked(profile) {
  const held = profile.items[findQuestItem(profile, venturesUnlockQuest)];
  return Boolean(held && isDone(held));
}

// The starting quests an account is due, once it has Ventures.
export function venturesEventQuests(profile) {
  const season = venturesSeasonNow();
  if (!season || !venturesUnlocked(profile)) return [];
  return season.quests.filter((questId) => getQuest(questId));
}
