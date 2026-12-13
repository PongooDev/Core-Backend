import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig } from "./events.js";

// 9.30's map (CL-7095426). Its Athena_POI_Foundations places three calendar actors (Athena/Prototype/Blueprints/CalendarProps):
// - BP_CalendarDynamicPOISelect4_2: New {TOB01: LF_Athena_POI_15x18_5 (Athena_POI_VolcanoConstruction_001, StartDisabled)},
//   DefaultFoundation LF_Athena_POI_15x23 (Athena_POI_VolcanoCrater_001, StartEnabled_Stationary): Pressure Plant's
//   construction site over the crater. With TOB01 active the select turns the site on and the crater off.
// - BP_CalendarDynamicPOIProgressive_2: the class default's Events are TOB0 to TOB8 (DisableEditOnInstance, so the placed
//   actor keeps them; its NewLevels 0 to 8 are the LF_Athena_POI_Vol_Const_* plots, all StartDisabled: the elevator,
//   Athena_VCO_Const_Stage_1 to _8 and three scaffolds). On the server, once the playlist is ready
//   (FortAsyncAction_CurrentPlaylistReady; not in Creative), it takes the first of its Events that
//   GetCalendarEventInformation finds active, reads the stage from its last character, and turns on every level of
//   NewLevels' keys up to that stage (SetDynamicFoundationTransform for a ZOffset, then SetDynamicFoundationEnabled). So
//   one TOB<n> at a time, the mech built up to stage n; none leaves the site empty.
// - BP_CalendarDynamicPOISelect3_2: New {STP: LF_Athena_POI_15x24_ST (Athena_POI_Mall_001_ST, StartDisabled: twelve
//   BGA_Portal_WeirdObjects_Athena portals in Mega Mall)}, no DefaultFoundation.
// No other file in 9.30's paks names TOB01, TOB0 to TOB8 or STP; 9.40 (CL-7315705) drops all three actors (the finished mech
// and the site are its own plots, and it has no portals level), so these are 9.30's only. The calendar serves them on the
// days events/datedflags.js map930 gives (the Fortnite Wiki's and the press's), or the admin's times. It is the map, not
// an event, as the Block (events/block.js) and Season X's map (events/seasonx.js): served whatever the Seasonal Events
// switch and the event mode say. A match keeps the levels its plots took. TOB01 is the one that turns a plot off (the
// crater, StartEnabled_Stationary): after PostUpdate it streams out; before it (a map loaded again with the calendar
// cached) CoreV2's SetDynamicFoundationEnabled keeps it out only where PostUpdate returns once bPostUpdateCalled is set
// (9.30 on: its PostUpdate 0x12B3920 tests +0xB31 & 4 first, CoreV2 f8bdc71b; 9.00's doesn't test it).
export const map930Event = datedEvent("map930");
export const map930Build = 7095426;

export function map930States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== map930Build) return [];
  const nowMs = now.getTime();
  const windows = datedWindows(map930Event, datedSettings(config).map930, nowMs, seasonMoment(now, null, map930Event.season).getTime());
  return datedParts(windows, nowMs, map930Event.parts);
}
