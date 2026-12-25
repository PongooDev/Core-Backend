import { getQuest } from "../gamedata/quests.js";
import { fortnitemares2020, isEventActive } from "./events.js";
import { venturesUnlocked } from "./ventures.js";

export { fortnitemares2020 };

// Save the World's Fortnitemares of 2020 (14.10, CL-14312695, and 14.20, CL-14354056). Epic's Homebase Status Report of 3 September 2020: the quest line is back from
// 8 September, paying Candy, Gold and heroes, and all of Fortnitemares' content ends on 20 November. 🟡 On for the whole of 14.10 and 14.20, both parts
// (EventFlag.FortnitemaresPhase1 and Phase2, three pages of FortnitemaresQuestMap each): no source has a later day for the second.
// It is 2017's line again, moved into the Hexsylvania Venture: every objective's context is Stat.Theater.Phoenix.Fortnitemares now, and
// SharedMissionLists' "Fortnitemares 2018" missions ask for that theater. So it starts with Ventures' unlock, which is also what
// FortnitemaresQuestData's callout asks for (OutpostQuest_T1_L3). An account that did an earlier year's starts it over, once
// (events/quests.js startEventRuns).
// The opener leads to all the rest: Destroy_6 pays Fetch_3 itself again, so Part 2 needs no quest of its own (6.20's Hidden_3), and
// KillVlad pays Sanguine Dusk. The quests of earlier years no page shows any more (WatchVideo, the two hero choices, Vlad World) aren't given.
export const fortnitemares2020Quests = ["halloweenquest_2017_opener"];

export function fortnitemares2020EventQuests(profile) {
  if (!isEventActive(fortnitemares2020) || !venturesUnlocked(profile)) return [];
  return fortnitemares2020Quests.filter((questId) => getQuest(questId));
}
