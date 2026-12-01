import { getQuest } from "../gamedata/quests.js";
import { isEventActive, longRoadHome, season10Phase2, season10Phase3, timeless } from "./events.js";

export { longRoadHome, season10Phase2, season10Phase3, timeless };

// Save the World's The Long Road Home (10.20, CL-8456527). Update v10.20: "Long Road Home Questline - The past and future
// collide in a time destroying adventure! Help Ray, Dennis, and Lars fight their way through these difficult times ...
// Progress your way through 15 quests to earn Gold, Event Tickets, a choice of new legendary ranged weapons, and a brand new
// Constructor Hero!" 10.20's QuestMap2 has Season10BQuestData's "The Long Road Home" callout ("The past and future collide
// in this time destroying adventure...") and Season10BQuestMap's pages, all EventFlag.Season10.Phase2: 15
// Quests/Events/Season10 quests from S10_Landmark_Quest_A1 (the Meteor landmark, Stat.Mission.Landmark.Meteor.S10:
// MissionGen_LongWayHome's MissionInfo_DD_Landmark, world/hittheroad.js) to S10_Fetch_Quest_A15, each granting the next as
// its hidden reward. They pay Hit the Road Tickets and Gold; S10_KillCollect_QuestA7 a choice of the Boombox assault rifle,
// sniper or shotgun, S10_Fetch_Quest_A15 Dennis Jr. (hid_constructor_029_radstoryconstructor_sr_t01, "Available from 'The
// Long Road Home' quest line"). Hit the Road runs beside it. 🟡 Epic's days aren't recorded: on for all of 10.20.
export const longRoadHomeQuests = ["s10_landmark_quest_a1"];

export const longRoadHomeEventQuests = () => (isEventActive(season10Phase2) ? longRoadHomeQuests.filter((questId) => getQuest(questId)) : []);

// Save the World's Timeless (10.40, CL-9380822). Update v10.40: "Timeless Mini-Questline: Time is broken! Join Director Riggs in
// a race against... well not time, because we broke that ... Complete this mini quest line to earn Hit the Road Tickets and
// Gold." 10.40's QuestMap2 has Season10CQuestData's "Timeless" callout ("Join the fight to restore our timeline before it's
// too late.") and Season10CQuestMap's page, both EventFlag.Season10.Phase3, and Quests/Events/Summer2019/BigBen's three
// LTE_BigBen quests: S10_Fetch_Quest_B1 ("You Broke Time": find 4 Vindertech Holo-kiosks in any zone, bCanProgressInZone;
// 250 Hit the Road Tickets), which grants S10_Fetch_Quest_B2 (100 Gold), which grants S10_Kill_Quest_B3 (500 Hit the Road
// Tickets). 10.30's and 10.31's data had them as "(TEMP)" placeholders nothing granted; nothing in 10.40's grants the first
// either, so the quest login gives it while the flag is served. 🟡 Epic's days aren't recorded: on for all of 10.40.
export const timelessQuests = ["s10_fetch_quest_b1"];

export const timelessEventQuests = () => (isEventActive(season10Phase3) ? timelessQuests.filter((questId) => getQuest(questId)) : []);
