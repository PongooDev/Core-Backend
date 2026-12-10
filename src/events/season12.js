import { currentBuild } from "../builds/context.js";
import { releasedOn } from "../builds/detect.js";
import { seasonMoment } from "../store/itemshop.js";
import { season12FirstDay } from "./datedflags.js";
import { activeEventFlags, lobbySeason12, season12 } from "./events.js";

// Chapter 2 Season 2's own event tag (12.00, CL-11556442; events/events.js season12): the CalendarEventTag of
// Season12_Donut_Schedule (the Deadpool challenges, AthenaSeason12's tier 1 Battle Pass reward) and of
// BundleSchedule_Styles_Paperdoll (Maya's, the same tier). Their quests come DaysFromEventStart: each Deadpool week's first
// quest (QuestBundle_S12_Donut_W2's Quest_S12_Donut_W2_A at 11 days to W9's at 60) and Maya's (Quest_S12_Styles1_Q04_AthenaRank
// at 5 days to Q10_AthenaOutlive at 54). The event is the season's, which Epic's calendar ran from the season's first day, so
// the days are those of Season 12's replay (events/datedflags.js season12FirstDay) while the build serves the flag. Each
// quest is given at the first quest login on or after its day (profiles/challenges.js, events/fourteendays.js eventDaysOf).
// A build was never played before its release, so the day is at least the build's own (Core-Backend #515): 12.10 came out
// on 3 March 2020, the event's day 12, when Epic's calendar had run Week 2's 11 days (Quest_S12_Donut_W1_B's reward,
// QuestBundle_S12_Donut_W2, came with Quest_S12_Donut_W2_A at once), where the replay, anchored on the day the backend first
// served the season, gave the week empty. 12.00's day is 0, so its replay is unchanged.
// 12.21 (CL-12353830) drops EventFlag.Season12 from its paks (its flag scan) and tags both schedules EventFlag.LobbySeason12
// instead (its extraction), so there the days are counted by the lobby's flag, from the same first day.
const dayMs = 24 * 60 * 60 * 1000;

export function season12Day(now = new Date(), changelist = currentBuild(), flag = season12) {
  if (!activeEventFlags(changelist).includes(flag)) return null;
  const replayDays = Math.floor((seasonMoment(now, null, 12).getTime() - season12FirstDay) / dayMs);
  const released = releasedOn(String(changelist));
  const releaseDays = released === null ? -1 : Math.floor((released - season12FirstDay) / dayMs);
  const days = Math.max(Number.isFinite(replayDays) ? replayDays : -1, releaseDays);
  return days >= 0 ? days : null;
}
