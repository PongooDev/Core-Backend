import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// The portals to the hunters' worlds on Season 15's island (Apollo_Pickle_001: BP_Pickle_Portal_<name>_Child). The dedicated server watches two calendar events
// for each (BP_Pickle_Portal_Parent's ReceiveBeginPlay, FortAsyncAction_CalendarEventWatcher): while ProgressCalendarEvent (<name>01) runs, a match has the
// portal as far open as the event has gone by when the server first sees it, and once AlwaysActiveCalendarEvent (<name>02) is active it is whole, with
// the other world in it. Without either there is none. 15.21 (CL-15083856) has four, 15.30 (CL-15341163) the Tron one too, 15.50 (CL-15526472) all eight.
// 15.20 (CL-15070882) is taken for 15.21: the four and their level have the same sizes there. 15.10's weren't read.
const portals1520 = datedEvent("hunterPortals1520");
const portalEvents = { 15070882: portals1520, 15083856: portals1520, 15341163: datedEvent("hunterPortals1530"), 15526472: datedEvent("hunterPortals1550") };

export function hunterPortalStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = portalEvents[Number(changelist)];
  if (!event || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  return datedParts(datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season, changelist).getTime()), nowMs, event.parts);
}
