import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { bifrostMarkEvent, datedEvent, datedParts, datedSettings, datedWindows, skyRiftEvent } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

export { bifrostMarkEvent, skyRiftEvent };

// 13.40's (CL-14113327) lead-up to Chapter 2 Season 4, Nexus War, on Apollo_POI_Foundations: BP_HighTower_Crack, the rift in the sky
// over Catty Corner, is shown while TR1 is on; BP_CalendarDynamicPOISelect_2 turns on Markings_HighTower_001 (the Bifrost's marks on the
// hill east of Weeping Woods) for SM1. The server watches both, so they come and go in a running match.
// Not served: TC1, which turns on LF_Athena_POI_15x19_2, the crater of Thor's hammer south of Salty Springs (24 August 2020). Its level,
// Apollo_POI_Crater_001, isn't in any of the paks that can be opened (🟡 pakchunk1002, whose key isn't known, probably holds it), so
// the event would turn on a plot whose level can't load.
export const nexusWarTeasers1340Event = datedEvent("nexusWarTeasers1340");
export const nexusWarTeasersBuild = 14113327;

export function nexusWarTeaserStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== nexusWarTeasersBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(nexusWarTeasers1340Event, datedSettings(config)[nexusWarTeasers1340Event.id], nowMs,
    seasonMoment(now, null, nexusWarTeasers1340Event.season).getTime());
  return datedParts(windows, nowMs, nexusWarTeasers1340Event.parts);
}
