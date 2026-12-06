import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// 11.21's (CL-10481509) works at Risky Reels before the Star Wars event (Galileo). Apollo_POI_Foundations' one
// BP_CalendarDynamicPOISelect (Athena/Prototype/Blueprints/CalendarProps) asks GetCalendarEventInformation for each key of its
// New map, GalRisky_001 to _003, on the gameserver as the playlist is ready, and turns on the first one active
// (LF_Athena_POI_25x25_Gal_001 to _003, each streaming Apollo_POI_Risky_Gal_00N) in place of LF_Athena_POI_25x25_Risky. So a
// match keeps what it started with, and one stage is served at a time. The posters (Apollo_Galileo_Wall_Poster, in all three
// and in the default POI) watch GALP and show while it is active. What each stage holds, from its level: _001 cars blocking the
// lot (Update v11.21, 4 December 2019), _002 the trucks in with the crane and backhoes moving the cars (6 December), _003 the
// cars gone, two rings of cones, an excavator and containers (8 December); the posters came on 7 December. The calendar serves
// them on those days of Chapter 2 Season 1's replay, the admin's times, or not at all (events/datedflags.js galileo1121); the
// switches always or never (events/season4flags.js). 11.20's paks have none of it.
export const galileoEvent = datedEvent("galileo1121");

export function galileoStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(galileoEvent.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(galileoEvent, datedSettings(config).galileo1121, nowMs, seasonMoment(now, null, galileoEvent.season).getTime());
  return datedParts(windows, nowMs, galileoEvent.parts, new Set([...off, ...on]));
}
