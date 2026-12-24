import { getQuest } from "../gamedata/quests.js";
import { findQuestItem, isDone } from "../profiles/quests.js";
import { isEventActive, ventures, venturesFlag } from "./events.js";

export { ventures, venturesFlag };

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
// 13.00's and 13.20's paks have the difficulty rows and the XP packs already, but no quest, flag or level table: not on there.
//
// The theater is world/ventures.js, the level track and the season's start profiles/ventures.js.

// The quests nothing in the data grants, the first of each chain (each pays the next as a hidden reward): "Imposter!"'s fifteen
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

// Stonewood's third Storm Shield Defense opens Ventures: it is the quest that grants the theater's hidden tutorial.
export const venturesUnlockQuest = "outpostquest_t1_l3";
export function venturesUnlocked(profile) {
  const held = profile.items[findQuestItem(profile, venturesUnlockQuest)];
  return Boolean(held && isDone(held));
}

// The starting quests an account is due, once it has Ventures.
export function venturesEventQuests(profile) {
  if (!isEventActive(venturesFlag) || !venturesUnlocked(profile)) return [];
  return venturesQuests.filter((questId) => getQuest(questId));
}
