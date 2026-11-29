import { getQuest } from "../gamedata/quests.js";
import { birthday2019, isEventActive } from "./events.js";

export { birthday2019 };

// Save the World's 2nd Birthday (9.40, CL-7315705; events.js birthday2019). Update v9.40: "Celebrate two years of Fortnite
// with Birthday-themed Quests and a Hero!", "Earn the new Birthday Brigade Jonesy Hero by completing a quest to eliminate
// Cake Sploders in successful missions", "Earn Summer Tickets by collecting delicious-looking birthday cakes in successful
// missions. This quest is repeatable".
//
// Its quests (Quests/Events/Anniversary2019, new in 9.40's data), which nothing in the data grants (Epic's servers handed
// them out), granted at quest login while it runs, as 5.10's (events/birthday2018.js):
// - AnniversaryQuest_2019_Kill_Cake_Sploders (30 Cake Sploders in successful missions): Birthday Brigade Jonesy
//   (HID_Commando_GunTough_RS01_SR_T01, Survivalist, the notes' hero);
// - AnniversaryQuest_2019_Complete_Cake_Repeatable (5 cakes in successful missions, a TransientQuest): 100 Summer Tickets,
//   granting itself again (its hidden reward).
export const birthday2019Quests = ["anniversaryquest_2019_kill_cake_sploders", "anniversaryquest_2019_complete_cake_repeatable"];

// The 2nd Year Birthday Llama (CardPack_Event_2019_Anniversary, "A blast from the past! Guarantees a weapon schematic and
// hero introduced during the second year of Fortnite events"): "available in the Loot tab of the Save the World Store for
// 1000 summer tickets ... starting July 16 and ending on August 1" (store/catalog.js).
export const birthday2019Llama = "CardPack:cardpack_event_2019_anniversary";
export const birthday2019LlamaPrice = 1000;

export const birthday2019EventQuests = () => (isEventActive(birthday2019) ? birthday2019Quests.filter((questId) => getQuest(questId)) : []);
