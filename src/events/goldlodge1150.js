import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig } from "./events.js";

// 11.50's (CL-11265652) lead-up to Chapter 2 Season 2 on the island in the middle of the map: the Lodge's furniture turning to gold
// and a file left on it (Apollo_File_01, Environments/Apollo/Props/Gold), the GHOST / SHADOW agents' teaser. It is a map change, not
// an EventFlag: Apollo_POI_Foundations' BP_CalendarDynamicPOISelect_P1 swaps the Lodge's foundation by calendar name (its "New" map):
// LF_5x9_Parent5_P1 (Apollo_5x9_Island_Lodge_Gold_Phase_1, the furniture as it was, StartEnabled) by default, and LF_5x9_Parent5_P2
// to _P5 (Gold_Phase_2 to _5) for GP2 to GP5. Phase 2 brings the file and the first gold props (toilet, couch, television, bear),
// phase 5 every prop in gold (filing cabinet, copier, painting, globe, chair too). The actor takes the first active name in GP2 to
// GP5's order when the match is ready and the next one as it becomes active (FortAsyncAction_CalendarMultiEventWatcher), so the
// phases are served one at a time.
// 🟡 Epic's days per phase aren't recorded: Dexerto (17 February 2020) has the island "slowly turning to gold" soon after the
// Season 2 teasers began (16 February), Season 2 started on 20 February. Core serves a phase a day from 16 February, 14:00 UTC
// (9 AM ET, as Core's other events), GP5 to the season's end.
export const goldLodge1150Build = 11265652;
export const goldLodge1150Event = datedEvent("goldLodge1150");

export function goldLodge1150States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== goldLodge1150Build) return [];
  const nowMs = now.getTime();
  const windows = datedWindows(goldLodge1150Event, datedSettings(config)[goldLodge1150Event.id], nowMs,
    seasonMoment(now, null, goldLodge1150Event.season).getTime());
  return datedParts(windows, nowMs, goldLodge1150Event.parts);
}
