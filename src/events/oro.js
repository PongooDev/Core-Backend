import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, lteOro, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

export { lteOro };

// 12.21's (CL-12353830; 12.30, CL-12624643, released on its last day, keeps its data) Awaken Oro, from 25 to 31 March 2020 (the Fortnite Wiki's Oro challenges, free for everyone):
// Season12_Schedule_Event_Oro (CalendarEventTag EventFlag.LTE_Oro, CalendarEventName CalendarEvent_Season12_Oro), whose
// QuestBundle_S12_Oro pays Oro's Gilded Crowbar wrap (Wrap_191_GoldenSkeleton) at two challenges and the pickaxe
// (Pickaxe_ID_350_TheGoldenSkeleton) at all of them, each in a GiftBox:GB_Generic.
// The calendar serves the flag on Epic's days of Chapter 2 Season 2's replay (events/datedflags.js oro1221), the admin's times or
// not at all; the switch always or never (events/season4flags.js). The schedule is given at the quest login while its flag is on
// (profiles/athena.js settleEventSchedules).
export const oro1221Event = datedEvent("oro1221");

export function oroStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(oro1221Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(oro1221Event, datedSettings(config)[oro1221Event.id], nowMs,
    seasonMoment(now, null, oro1221Event.season).getTime());
  return datedParts(windows, nowMs, oro1221Event.parts, new Set([...off, ...on]));
}

// The flags on now, for the athena profile's event schedules.
export const oroFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (oroStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
