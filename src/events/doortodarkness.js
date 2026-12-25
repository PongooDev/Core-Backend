import { getQuest } from "../gamedata/quests.js";
import { seasonOfBuild } from "../store/itemshop.js";
import { currentBuild } from "../builds/context.js";
import { doorToDarkness, doorToDarkness2020, eventRuns, isEventActive, season11Fortnitemares1 } from "./events.js";
import { venturesUnlocked } from "./ventures.js";

export { doorToDarkness, doorToDarkness2020, season11Fortnitemares1 };

// Save the World's The Door to Darkness (11.01, CL-9728272). Update v11.01's "Haunted Hotel Questline: Suite Dreams,
// Commanders!" and "New Spooky Outlander: The first rule of fright club is..." are one: 11.01's QuestMap2 has
// Season11EQuestData's "THE DOOR TO DARKNESS" callout ("Brave a seven-night stay at Oakdirge Hollows, Stoneplancantwine's
// third most haunted hotel!") and Season11EQuestMap's three pages, all EventFlag.Season11.Fortnitemares.Quests.Phase1, and
// eight quests (Quests/Events/Halloween2019/Season_11E, category LTE_Season11E) from S11_Landmark_Quest_E1 ("Night 1: Rumors
// of Ghost Activity") to S11_Landmark_Quest_E8 ("The Door To Darkness"), each granting the next as its hidden reward. They pay
// 1,500 Candy and 200 Gold, and the last the Legendary Outlander Willow (hid_outlander_031_halloweenoutlander_sr_t01, new in
// 11.01's data), so no store sells her. Nothing in the data grants the first, so the quest login gives it while the flag is
// served. The Fortnite Wiki (The Door To Darkness): available from 23 October 2019, going away in v11.30, so it is on for
// all of 11.01. Its missions are world/hauntedhotel.js's.
export const doorToDarknessQuests = ["s11_landmark_quest_e1"];

// Both runs go by the flag, not by their names: the admin panel's custom event mode has flags alone.
export const doorToDarknessEventQuests = () => (isEventActive(season11Fortnitemares1) && !isDoorToDarkness2020() ? doorToDarknessQuests.filter((questId) => getQuest(questId)) : []);

// 14.20 (CL-14354056) brings it back: Epic's Homebase Status Report of 23 September 2020 opens it on 25 September, 8 PM ET, and has the
// Fortnitemares content end on 20 November. The callout, its three pages, their flag, the eight quests and Willow are 11.01's; only the
// Candy is Campaign_Event_Currency now (events/eventtickets.js pays Candy for it). 🟡 On for the whole of 14.20 and 14.30, as Fortnitemares and the
// Venture are, or a host would wait a month of the season's replay for it.
// Its missions are in the Venture's Hexsylvania (world/ventures.js), so 🟡 its first quest comes with Ventures' unlock, as
// Fortnitemares' does (the callout itself asks for nothing).
// It isn't a new run of the event (events/quests.js startEventRuns): whoever finished it on 11.01 to 11.21 keeps it finished, with the one
// Willow, and a line broken off there goes on where it stopped.
export function isDoorToDarkness2020() {
  const build = Number(currentBuild());
  return isEventActive(season11Fortnitemares1) && eventRuns(doorToDarkness2020).some(({ firstBuild, lastBuild }) => build >= firstBuild && build <= lastBuild);
}

export function doorToDarkness2020EventQuests(profile) {
  if (!isDoorToDarkness2020() || !venturesUnlocked(profile)) return [];
  return doorToDarknessQuests.filter((questId) => getQuest(questId));
}

// "We're Back!" (S11_Intro_Quest, new in 11.00's data): the first Storm Shield Defense done, for a Hero Recruitment Voucher. Nothing in
// the data grants it, later builds keep it, and no note found names it: 🟡 given on Season 11's builds.
export const season11IntroQuests = () => (seasonOfBuild() === 11 ? ["s11_intro_quest"].filter((questId) => getQuest(questId)) : []);

// Chapter 2 Season 1's Save the World tickets are Candy (EventCurrency_Candy: the only ticket its quests pay), and its llama
// the Wild West Llama (CardPack_Event_2019_Season11_WW): Update v11.00's "Wild West Llama: Revamped and available for a limited
// time! Cost 500 event tickets", until Update v11.10's Fortnitemares Llama replaces it.
export const wildWestLlama = "CardPack:cardpack_event_2019_season11_ww";
export const wildWestLlamaPrice = 500;
