import { getQuest } from "../gamedata/quests.js";
import { isEventActive, yarrrsReturn, yarrrsReturnFlag } from "./events.js";

export { yarrrsReturn, yarrrsReturnFlag };

// Save the World's Yarrr's Return (13.20, CL-13777676; Epic's Homebase Status Report of 30 June 2020: a new pirate questline in the
// Tropical Biome). 13.20's QuestMap2 has Season13AQuestData's "YARRR'S RETURN" callout ("In the midst of a post-existential crisis,
// Blakebeard's ghost haunts Homebase in hopes of creating a legacy..."), shown once OutpostQuest_T1_L3 is done, and
// Season13AQuestMap's three pages, all EventFlag.YarrrTwo: eleven Quests/Events/Season_13A quests from S13_Landmark_Quest_A1 to
// S13_RescueSurvivors_Quest_A11, each granting the next as a hidden reward. They pay the season's event tickets
// (Campaign_Event_Currency, profiles/progress.js) and Gold, and the tenth Director Riggs (hid_constructor_037_director_sr_t01).
// Nothing in the data grants the first, so the quest login gives it while the flag is served. No source gives a last day: 🟡 on for
// all of 13.20, which came out with it.
export const yarrrsReturnQuests = ["s13_landmark_quest_a1"];
export const yarrrsReturnEventQuests = () => (isEventActive(yarrrsReturnFlag) ? yarrrsReturnQuests.filter((questId) => getQuest(questId)) : []);

// The first quest's mission (world/landmarks.js): MissionGen_AdventureRevenge (MIssion_Adventure_Landmark_Info, "Yarrr's Return",
// Stat.Mission.Primary.Landmark.AdventureA). 🟡 Its zone theme is BP_ZT_TP_Island01, the tropical island new in 13.20's paks; the
// generator names none.
export const yarrrsReturnLandmarks = [{
  questId: "s13_landmark_quest_a1",
  missionGenerator: "/Game/World/MissionGens/EventPrimaryMissions/MissionGen_AdventureRevenge.MissionGen_AdventureRevenge_C",
  zoneTheme: "/Game/World/ZoneThemes/ZT_TP/BP_ZT_TP_Island01.BP_ZT_TP_Island01_C"
}];
