import { getQuest } from "../gamedata/quests.js";
import { isEventActive, longRoadHome, season10Phase2 } from "./events.js";

export { longRoadHome, season10Phase2 };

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
