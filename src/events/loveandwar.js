import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, ltmSourdropper, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

export { ltmSourdropper };

// 11.50's (CL-11265652) Love and War, from 5 to 17 February 2020 (Update v11.50: "The Love and War Event has begun! Play the new,
// community-made Search and Destroy LTM", with "new Challenges that can be completed for special rewards"):
// - the challenges: BundleSchedule_Event_Sourdropper (CalendarEventTag EventFlag.LTM_Sourdropper, CalendarEventName
//   CalendarEvent_Season11_Sourdropper), whose bundle QuestBundle_Event_Sourdropper gives seven with it and two more a day for four
//   days (DaysFromEventStart 1 to 4). Each pays a loading screen, a banner or a spray and a Love or War token
//   (Token:Creative_Sourdropper_Love/_War); five of one kind give the Back Board's Love or War style. 11.40's paks had the schedule
//   already, with fewer challenges and the Back Board itself as its reward: 11.50's is Love and War's.
// - Search and Destroy: Creative's Sourdropper playlists (events/ltms.js), whose Original dates are these.
// The calendar serves them on Epic's days of Chapter 2 Season 1's replay (events/datedflags.js loveAndWar1150), the admin's times
// or not at all; the switch always or never (events/season4flags.js). The schedule is given at the quest login while its flag is
// on (profiles/athena.js settleEventSchedules), and its later challenges once the event has had their days
// (events/fourteendays.js eventDaysOf).
export const loveAndWar1150Event = datedEvent("loveAndWar1150");

export function loveAndWarStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(loveAndWar1150Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(loveAndWar1150Event, datedSettings(config)[loveAndWar1150Event.id], nowMs,
    seasonMoment(now, null, loveAndWar1150Event.season).getTime());
  return datedParts(windows, nowMs, loveAndWar1150Event.parts, new Set([...off, ...on]));
}

// The flags on now, for the athena profile's event schedules.
export const loveAndWarFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (loveAndWarStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// The days the challenges have had (events/fourteendays.js eventDaysOf), counted from the flag's activeSince: on Epic's dates the
// replay's 5 February, on the admin's times its start. The switch turned on gives them all (Infinity), as the event served whole.
export function loveAndWarDay(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(ltmSourdropper);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn()) return null;
  if (season4Overrides(changelist, config).on.includes(ltmSourdropper)) return Infinity;
  const own = (loveAndWarStates(now, changelist, config)[0]?.events ?? []).find(({ eventType }) => eventType === ltmSourdropper);
  return own ? Math.floor((now.getTime() - Date.parse(own.activeSince)) / 86400000) : null;
}
