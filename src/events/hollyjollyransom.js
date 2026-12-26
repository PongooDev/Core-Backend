import { currentBuild } from "../builds/context.js";
import { outWithBuild } from "../builds/detect.js";
import { getQuest } from "../gamedata/quests.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { hollyJollyRansom, isEventActive, scheduleEventFlags, season11WinterFest1, season11WinterFest2, seasonsHauntings } from "./events.js";

export { hollyJollyRansom, season11WinterFest1, season11WinterFest2 };

// Save the World's Holly Jolly Ransom (11.30, CL-10708866, Update v11.30: "Help Homebase's Heroes rescue Crackshot in the new
// Holly Jolly Ransom questline"). 11.30's QuestMap2 has Season11FQuestData's "HOLLY JOLLY RANSOM" callout and Season11FQuestMap's
// two pages, all EventFlag.Season11.WinterFest.Quests.Phase1, and the quests (Quests/Events/Winter2019/Season_11F, category
// LTE_Season11F): S11_Landmark_Quest_F1 ("Investigate Crackshot's kidnapping", the Kidnapped landmark) to S11_Fetch_Quest_F7, whose
// reward in 11.30's QuestRewards is the Paper Shredder schematic (the wiki's later page has Crackshot; 11.30's data is kept), each
// granting the next as a hidden reward, with the side quests F0, FKey and FGift on the way. They pay Snowflake Tickets (EventCurrency_Snowballs) and
// Gold. Nothing in the data grants the first, so the quest login gives it while the flag is served. Where they are played is
// world/crackshot.js's (the quests' "Must be completed in a Protect the Presents mission").
//
// The Fortnite Wiki (Holly Jolly Ransom, Frostnite): added on 12 December 2019, two days after 11.30's release (10 December): on from
// 12 December, 00:00 UTC (🟡 the hour isn't recorded) on Season 11's replay; it ran past 11.31 to the season's next questline,
// v11.40's Misfit Toys, so it stays on for the rest of 11.30.
//
// Season's Hauntings (Season11GQuestData, EventFlag.Season11.WinterFest.Quests.Phase2: S11_Fetch_Quest_G1 to S11_Fetch_Quest_G7 with
// the Merry Hell Maze landmark G6, "Build a maze for Willow to haunt in Crackshot's Neighborhood") is in 11.30's paks and came out in
// 11.31's first content update: Epic's Homebase Status Report of 25 December 2019 (its text on devtrackers.gg) has the questline
// unlock the Shark Attack Launcher (Schematic:SID_Explosive_Shark_SR, G7's reward). Nothing in the data grants G1. 🟡 The report gives
// no hour: from 26 December, 00:00 UTC, the turn of the same update's weekly store, and to the season's end, as Holly Jolly Ransom.
// 14.60 (CL-14786821) has Holly Jolly Ransom again (Epic's Homebase Status Report of 18 November 2020: from 20 November, 7 PM ET): F7 pays Crackshot
// himself there. 🟡 For the whole build (events/events.js); whoever finished it in 2019 keeps it finished. With it the Holiday Llama in the Winter
// Llama's place, for the same tickets and 🟡 price.
export const holidayLlama2020 = "CardPack:cardpack_event_persistent_holiday";
export const holidayLlama2020Build = 14786821;
export const hollyJollyRansomFrom = "2019-12-12T00:00:00.000Z";
export const seasonsHauntingsFrom = "2019-12-26T00:00:00.000Z";

// Reading the clock never starts the replay (as events/hexsylvania2019.js).
export const onSeason11Replay = (from, now = new Date()) => outWithBuild(currentBuild(), from)
  || withoutSeasonStartRecording(() => seasonMoment(now, null, 11)).getTime() >= Date.parse(from);
scheduleEventFlags(hollyJollyRansom, () => onSeason11Replay(hollyJollyRansomFrom));
scheduleEventFlags(seasonsHauntings, () => onSeason11Replay(seasonsHauntingsFrom));

export const hollyJollyRansomQuests = ["s11_landmark_quest_f1"];
export const seasonsHauntingsQuests = ["s11_fetch_quest_g1"];
export const hollyJollyRansomEventQuests = () => [...(isEventActive(season11WinterFest1) ? hollyJollyRansomQuests : []),
  ...(isEventActive(season11WinterFest2) ? seasonsHauntingsQuests : [])].filter((questId) => getQuest(questId));

// 11.30's Winter Llama (store/catalog.js, cardpacks/contents.js): CardPack_Event_2019_Winter, "Guarantees at least one Epic or better
// limited time Toy weapon or Holiday Hero!", for Snowflake Tickets, the tickets 11.30's Holly Jolly Ransom and Frostnite quests pay.
// Update v11.30 gives no price: 🟡 the season's other llamas' 500 event tickets (Update v11.00's Wild West Llama, v11.10's
// Fortnitemares Llama). On sale while either event runs.
export const winterLlama2019 = "CardPack:cardpack_event_2019_winter";
export const winterLlama2019Price = 500;
