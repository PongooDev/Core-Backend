import { getQuest } from "../gamedata/quests.js";
import { isEventActive, roboRayFlag } from "./events.js";

// 16.20's (CL-15987165) Save the World mini-questline with Robo-Ray, from 16 April 2021, 8 PM ET (Epic's Homebase Status Report of 13 April 2021): Lone Wolf-bot
// (Bot_Fetch_Quest_A1, five movies), No Cameras Please (A2, five surveillance cameras) and Ray-Bot Rampage (Bot_ReactiveKill_Quest_A3, 100 husks), each giving the
// next as a hidden reward. Their missions need no zone of their own. 🟡 The report names no condition, so every account has them.
export const roboRayQuests = ["bot_fetch_quest_a1"];

export const roboRayEventQuests = () => (isEventActive(roboRayFlag) ? roboRayQuests.filter((questId) => getQuest(questId)) : []);
