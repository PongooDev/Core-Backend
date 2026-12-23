import { getQuest } from "../gamedata/quests.js";
import { birthday2020, isEventActive } from "./events.js";

export { birthday2020 };

// Save the World's 3rd Birthday (13.30, CL-13884634): the Fortnite Wiki's "Sploding Husks" and "Piece of Cake" from 24 July 2020, three
// days after v13.30, for Birthday Brigade Penny; the Birthday Llama did not return. Granted at quest login, as 9.40's
// (events/birthday2019.js):
// - AnniversaryQuest_2020_Kill_Cake_Sploders, new in 13.30's data (30 Cake Sploders in successful missions): Birthday Brigade Penny
//   (HID_Constructor_035_Birthday_Constructor_SR_T01);
// - "Piece of Cake": 🟡 AnniversaryQuest_2019_Complete_Cake_Repeatable, which 13.30's data keeps and pays in the season's event tickets
//   (it has no 2020 one).
// The wiki's last day has the wrong year (31 July 2018): 🟡 on for all of 13.30.
export const birthday2020Quests = ["anniversaryquest_2020_kill_cake_sploders", "anniversaryquest_2019_complete_cake_repeatable"];
export const birthday2020EventQuests = () => (isEventActive(birthday2020) ? birthday2020Quests.filter((questId) => getQuest(questId)) : []);
