import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, lteStormTheAgency, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

export { lteStormTheAgency };

// 12.60's (CL-13315662) Storm the Agency, from 26 May 2020 (Epic's post that day, with Update v12.61) to the season's end, free for
// everyone: Season12_Schedule_Event_StormTheAgency (CalendarEventTag EventFlag.LTE_StormTheAgency, CalendarEventName
// CalendarEvent_Season12_StormTheAgency), whose QuestBundle_Event_S12_StormTheAgency pays the Shadow Stalker glider
// (Glider_ID_208_BadEggMale) at all five challenges, in a GiftBox:GB_Generic.
// The calendar serves the flag on Epic's days of Chapter 2 Season 2's replay (events/datedflags.js stormTheAgency1260), the admin's
// times or not at all; the switch always or never (events/season4flags.js). The schedule is given at the quest login while its flag
// is on (profiles/athena.js settleEventSchedules).
export const stormTheAgency1260Event = datedEvent("stormTheAgency1260");

export function stormTheAgencyStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(stormTheAgency1260Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(stormTheAgency1260Event, datedSettings(config)[stormTheAgency1260Event.id], nowMs,
    seasonMoment(now, null, stormTheAgency1260Event.season).getTime());
  return datedParts(windows, nowMs, stormTheAgency1260Event.parts, new Set([...off, ...on]));
}

// The flags on now, for the athena profile's event schedules.
export const stormTheAgencyFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (stormTheAgencyStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
