import { getQuest } from "../gamedata/quests.js";
import { hardKnox, isEventActive, noDancing, season12NoDancing, season12Spies } from "./events.js";

export { hardKnox, noDancing, season12NoDancing, season12Spies };

// Save the World's two quest lines of Chapter 2 Season 2, both callouts and pages of QuestMap2's, each quest granting the next as a
// hidden reward, all played in any mission, so no theater of their own. Nothing in the data grants the first ones, so the quest login
// gives them while their flag is served:
// - No Dancing (12.00, CL-11556442, Season12AQuestData, EventFlag.Season12.NoDancing.Quests): S12_GatherCollect_Quest_A1 to
//   S12_ReactiveKill_Quest_A7, the sixth ("I'm Only Dancing") paying Stoneheart Farrah (hid_ninja_035_f_cupid_sr_t01). The Fortnite
//   Wiki has the line and the hero from Update v12.00, 20 February 2020;
// - School of Hard Knox (12.21, CL-12353830, Season12BQuestData, EventFlag.Season12.Spies.Quests): S12_Fetch_Quest_B1 to
//   S12_BuildRadar_Quest_B7, the last paying Gold Knox (hid_constructor_033_villain_fleming_sr_t01). Epic's Homebase status report of
//   17 March 2020 introduces it, v12.20's day.
// No source gives a last day: 🟡 on to the season's end, as Season 11's lines.
export const noDancingQuests = ["s12_gathercollect_quest_a1"];
export const hardKnoxQuests = ["s12_fetch_quest_b1"];
export const season12EventQuests = () => [...(isEventActive(season12NoDancing) ? noDancingQuests : []), ...(isEventActive(season12Spies) ? hardKnoxQuests : [])]
  .filter((questId) => getQuest(questId));
