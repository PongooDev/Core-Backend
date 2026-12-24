import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { bifrostMarkEvent, datedEvent, datedParts, datedSettings, datedWindows, landmarkEvent, landmarkRiftEvent, skyRiftEvent } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

export { bifrostMarkEvent, landmarkEvent, landmarkRiftEvent, skyRiftEvent };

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

// 14.00's (CL-14211474) Marvel landmarks, which came to the island one by one in Chapter 2 Season 4's first weeks. Apollo_POI_Foundations'
// BP_CalendarDynamicPOISelect actors turn a landmark's plot on for LS0 (Trask Transport Truck), LS1 (Ant Manor), LS2 (Panther's Prowl)
// and LS3 (The Collection), and the two rifts beside each for RLS0 to RLS3. Their location volumes hold only during the same LS event (or LS_POST,
// not served: no plot of this build asks for it), so a visit counts, and the map names the place, only once the landmark is there. With none of
// them on, the plots stay empty and "Bounce off different dog toys at Ant Manor" can't be done.
// The days are in events/datedflags.js. The names are "<Tantor>", "<Dilbort>", "<Onyx>" and "<Huey>" in the paks (texthotfix.js).
export const marvelLandmarks1400Event = datedEvent("marvelLandmarks1400");
export const marvelLandmarksBuild = 14211474;

export function marvelLandmarkStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== marvelLandmarksBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(marvelLandmarks1400Event, datedSettings(config)[marvelLandmarks1400Event.id], nowMs,
    seasonMoment(now, null, marvelLandmarks1400Event.season).getTime());
  return datedParts(windows, nowMs, marvelLandmarks1400Event.parts);
}
