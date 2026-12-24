import { currentBuild } from "../builds/context.js";
import { releasedOn } from "../builds/detect.js";
import { seasonMoment } from "../store/itemshop.js";
import { season13FirstDay } from "./datedflags.js";
import { activeEventFlags, lobbySeason13 } from "./events.js";

// Chapter 2 Season 3's own event tag (13.00, CL-13649278, to 13.40; events/events.js lobbySeason13), the CalendarEventTag of
// Season13_BuildABrella_Schedule. Quest_S13_BuildABrella_06 to _10, whose tokens are the keys of the Build-A-Brella's last
// five colours, come DaysFromEventStart 11, 18, 25, 32 and 39 (13.40: 37). They are the season's Weeks 2 to 6 to the day
// (Season13_Mission_Schedule's DaysSinceEventStart 11, 18, 25, 32, 39), so the event counts from the weeks' day too, 14 June
// 2020: AthenaSeason13's SeasonStartCalendarOffsetDays, 3 days before the season's first (profiles/challenges.js weekClockLead).
// A build was never played before its release, so the day is at least the build's own, as Season 12's (events/season12.js):
// 13.40 came out on 5 August 2020, the event's day 52, when all five had come.
const dayMs = 24 * 60 * 60 * 1000;
const eventStart = season13FirstDay - 3 * dayMs;

export function season13Day(now = new Date(), changelist = currentBuild()) {
  if (!activeEventFlags(changelist).includes(lobbySeason13)) return null;
  const released = releasedOn(String(changelist));
  return Math.max(0, Math.floor((seasonMoment(now, null, 13).getTime() - eventStart) / dayMs),
    released === null ? 0 : Math.floor((released - eventStart) / dayMs));
}
