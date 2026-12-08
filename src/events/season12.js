import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { season12FirstDay } from "./datedflags.js";
import { activeEventFlags, season12 } from "./events.js";

// Chapter 2 Season 2's own event tag (12.00, CL-11556442; events/events.js season12): the CalendarEventTag of
// Season12_Donut_Schedule (the Deadpool challenges, AthenaSeason12's tier 1 Battle Pass reward) and of
// BundleSchedule_Styles_Paperdoll (Maya's, the same tier). Their quests come DaysFromEventStart: each Deadpool week's first
// quest (QuestBundle_S12_Donut_W2's Quest_S12_Donut_W2_A at 11 days to W9's at 60) and Maya's (Quest_S12_Styles1_Q04_AthenaRank
// at 5 days to Q10_AthenaOutlive at 54). The event is the season's, which Epic's calendar ran from the season's first day, so
// the days are those of Season 12's replay (events/datedflags.js season12FirstDay) while the build serves the flag. Each
// quest is given at the first quest login on or after its day (profiles/challenges.js, events/fourteendays.js eventDaysOf).
const dayMs = 24 * 60 * 60 * 1000;

export function season12Day(now = new Date(), changelist = currentBuild()) {
  if (!activeEventFlags(changelist).includes(season12)) return null;
  const days = Math.floor((seasonMoment(now, null, 12).getTime() - season12FirstDay) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}
