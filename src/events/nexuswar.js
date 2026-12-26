import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { bifrostMarkEvent, datedEvent, datedParts, datedSettings, datedWindows, landmarkEvent, landmarkRiftEvent, skyRiftEvent } from "./datedflags.js";
import { galactusEventOn } from "./galactus.js";
import { currentEventsConfig, eventsActiveUntil, seasonalEventsOn } from "./events.js";

export { bifrostMarkEvent, landmarkEvent, landmarkRiftEvent, skyRiftEvent };

// 13.40's (CL-14113327) lead-up to Chapter 2 Season 4, Nexus War, on Apollo_POI_Foundations: BP_HighTower_Crack, the rift in the sky
// over Catty Corner, is shown while TR1 is on; BP_CalendarDynamicPOISelect_2 turns on Markings_HighTower_001 (the Bifrost's marks on the
// hill east of Weeping Woods) for SM1. The server watches both, so they come and go in a running match.
// Not served: TC1, which turns on LF_Athena_POI_15x19_2, the crater of Thor's hammer south of Salty Springs (24 August 2020). Its level,
// Apollo_POI_Crater_001, isn't in any of the paks that can be opened (🟡 pakchunk1002, whose key isn't known, probably holds it), so
// the event would turn on a plot whose level can't load.
export const nexusWarTeasers1340Event = datedEvent("nexusWarTeasers1340");
export const nexusWarTeasersBuild = 14113327;

// A dated event's calendar parts on the builds that have it.
function partsOf(event, now, config) {
  const nowMs = now.getTime();
  return datedParts(datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime()), nowMs, event.parts);
}
const scheduled = (config) => seasonalEventsOn() && (config?.mode ?? "auto") === "auto";

export function nexusWarTeaserStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== nexusWarTeasersBuild || !scheduled(config)) return [];
  return partsOf(nexusWarTeasers1340Event, now, config);
}

// 14.00's (CL-14211474) Marvel landmarks, which came to the island one by one in Chapter 2 Season 4's first weeks. Apollo_POI_Foundations'
// BP_CalendarDynamicPOISelect actors turn a landmark's plot on for LS0 (Trask Transport Truck), LS1 (Ant Manor), LS2 (Panther's Prowl)
// and LS3 (The Collection), and the two rifts beside each for RLS0 to RLS3. Their location volumes hold only during the same LS event (or LS_POST,
// not served: no plot of this build asks for it), so a visit counts, and the map names the place, only once the landmark is there. With none of
// them on, the plots stay empty and "Bounce off different dog toys at Ant Manor" can't be done.
// The days are in events/datedflags.js. The names are "<Tantor>", "<Dilbort>", "<Onyx>" and "<Huey>" in the paks (texthotfix.js).
export const marvelLandmarks1400Event = datedEvent("marvelLandmarks1400");
// Each build's landmarks: the names and days its own map asks for.
const marvelLandmarks = new Map([[14211474, marvelLandmarks1400Event]]);
// While none of the landmarks is there, eight places (Frenzy Farm, Craggy Cliffs, The Orchard ...) uncover another part of the map:
// FortPoi_DiscoverableComponent's EventDrivenBitIds in Apollo_LocationVolumes.
export const beforeLandmarksEvent = "LS_PRE";
const isLandmark = ({ eventType }) => /^LS\d$/.test(eventType);
// 14.10's (CL-14312695), 14.20's (CL-14354056), 14.30's (CL-14456520), 14.40's (CL-14550713), 14.50's (CL-14643651) and 14.60's (CL-14786821) Apollo_POI_Foundations select no landmark by the calendar:
// all four and their rifts always stand. Their volumes still hold only during their old LS event or LS_POST, so that one is on in every
// events mode. LS_PRE and LS0 to LS2 would move the map's reveal areas back to the days before the landmarks.
export const landmarksStayEvent = "LS_POST";
const landmarksStayBuilds = new Set([14312695, 14354056, 14456520, 14550713, 14643651, 14786821]);

export function marvelLandmarkStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (landmarksStayBuilds.has(Number(changelist))) return [{ validFrom: -Infinity, events: [{ eventType: landmarksStayEvent, activeUntil: eventsActiveUntil }] }];
  const event = marvelLandmarks.get(Number(changelist));
  if (!event) return [];
  const parts = scheduled(config) ? partsOf(event, now, config) : [{ validFrom: -Infinity, events: [] }];
  return parts.map((part, index) => {
    if (part.events.some(isLandmark)) return part;
    const first = parts.slice(index + 1).find(({ events }) => events.some(isLandmark));
    return { ...part, events: [{ eventType: beforeLandmarksEvent, activeUntil: first ? new Date(first.validFrom).toISOString() : eventsActiveUntil }, ...part.events] };
  });
}

// 14.00's Stark rift beacons, fifteen of them in a ring around Frenzy Farm (Apollo_POI_Sphere_001, always on the island; dark with none of
// these on). A match's server reads HSS0 to HSS3 once, when its playlist is ready (BP_Hightower_SPH), takes the last one that is on and
// replicates it with how far through its event the match starts:
// - HSS0 lights the beacons, with their hum.
// - HSS1 adds the beams between them and a bubble that begins to form, and HSS2 goes on from there: each grows over the event's own
//   activeSince to activeUntil, so a stage must end where the next one begins.
// - HSS3 is the whole bubble.
// HSS2 and HSS3 also load Apollo_POI_Sphere_002 (Apollo_LargeSphere, in Apollo_Terrain): the bubble's edge and enter and exit effects and
// sounds (PinkOatmeal_Stark: no change to movement or weapons) and four rift spawners. The levels are in the readable paks.
export const starkBeacons1400Event = datedEvent("starkBeacons1400");
const starkBeacons = new Map([[14211474, starkBeacons1400Event]]);

export function starkBeaconStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = starkBeacons.get(Number(changelist));
  return event && scheduled(config) ? partsOf(event, now, config) : [];
}

// 14.10's and 14.20's whiteboards in Stark Industries' workshop (Apollo_9x12_SL_001): two BP_CalendarProps there read SL_01 and SL_02 once, when a match's
// playlist is ready, and each puts its two boards up. SL_02's have the Battle Bus drawn on them (TD_Hightower_SLC_WhiteBoard_Bus).
export const starkWhiteboards1410Event = datedEvent("starkWhiteboards1410");
const starkWhiteboards = new Map([[14312695, starkWhiteboards1410Event], [14354056, starkWhiteboards1410Event]]);

export function starkWhiteboardStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = starkWhiteboards.get(Number(changelist));
  return event && scheduled(config) ? partsOf(event, now, config) : [];
}

// Galactus in 14.00's to 14.20's sky (BP_Sky_DistantObject in Apollo_POI_Foundations, P_DistantObject2: a light, not his figure yet). The server
// watches SPJ01 and replicates how far through it the calendar is, which grows the light to five times its size; SPJ02 keeps it there.
// 14.30's (CL-14456520), 14.40's (CL-14550713) and 14.50's (CL-14643651) show his figure (Plane) too and ask for SPJ02 and SPJ03 instead; 14.50's has a
// second, larger shape (DistantObject2) and grows the same way. 14.60's (CL-14786821) asks for SPJ03 and SPJ04.
export const galactusSky1400Event = datedEvent("galactusSky1400");
export const galactusSky1430Event = datedEvent("galactusSky1430");
export const galactusSky1460Event = datedEvent("galactusSky1460");
const galactusSky = new Map([[14211474, galactusSky1400Event], [14312695, galactusSky1400Event], [14354056, galactusSky1400Event], [14456520, galactusSky1430Event], [14550713, galactusSky1430Event], [14643651, galactusSky1430Event],
  [14786821, galactusSky1460Event]]);

export function galactusSkyStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = galactusSky.get(Number(changelist));
  return event && scheduled(config) ? partsOf(event, now, config) : [];
}

// 14.20's (CL-14354056) Battle Bus at Stark Industries. SH01 puts a bus on the hangar's lift (Apollo_7x12_SLC_Hangar_a); SH02 swaps the hangar for the
// one with the improved bus (Apollo_7x12_SLC_Hangar_b, through Apollo_POI_SLC_001's BP_CalendarDynamicPOISelect). HC_01 and HC_02 put the same
// two buses on the Helicarrier (Apollo_POI_Hightower_HC_Lobby). With the improved bus ready, it is also the one that flies (EventFlag.BusUpgrade1).
export const starkHangar1420Event = datedEvent("starkHangar1420");
const starkHangar = new Map([[14354056, starkHangar1420Event]]);

export function starkHangarStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = starkHangar.get(Number(changelist));
  return event && scheduled(config) ? partsOf(event, now, config) : [];
}

// 14.20's Boost Pad: Apollo_POI_Foundations' BP_Calendar_Turbo has it in place of Fancy View during TE01. Fancy View's own location volume holds
// only during TE_NE, so that one is on, in every events mode, whenever TE01 isn't: without it the house stands and the map has no name for it.
export const llamaRama2020Event = datedEvent("llamaRama2020");
export const fancyViewEvent = "TE_NE";
const turbo = new Map([[14354056, llamaRama2020Event]]);

export function turboStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = turbo.get(Number(changelist));
  if (!event) return [];
  const parts = scheduled(config) ? partsOf(event, now, config) : [{ validFrom: -Infinity, events: [] }];
  return parts.map((part, index) => (part.events.length > 0 ? part : { ...part, events: [{ eventType: fancyViewEvent,
    activeUntil: index + 1 < parts.length ? new Date(parts[index + 1].validFrom).toISOString() : eventsActiveUntil }] }));
}

// 14.50's countdown to the season's event: Apollo_POI_Foundations' BP_Generic_TimerManager and the Helicarrier's hologram (BP_JCountdown_InGame, in
// Apollo_POI_Hightower_HC_LobbyEvent) watch JSE02 on the server and count its time to the end down (GetCalendarEventInformation's TimeUntilEnd), so it
// ends as the event begins. 14.40's timer still asks for 11.30's GALCD. 14.60's (CL-14786821) are the same, with the lobby's own countdown (FSE01);
// while its live event is on, that brings the countdown to its own start (events/galactus.js).
export const galactusCountdown1450Event = datedEvent("galactusCountdown1450");
export const galactusCountdown1460Event = datedEvent("galactusCountdown1460");
const galactusCountdown = new Map([[14643651, galactusCountdown1450Event], [14786821, galactusCountdown1460Event]]);

export function galactusCountdownStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = galactusCountdown.get(Number(changelist));
  return event && scheduled(config) && !galactusEventOn(changelist, config) ? partsOf(event, now, config) : [];
}

// 14.60's Battle Bus with its third stage (events/datedflags.js helipadBus3Event).
export const starkBus1460Event = datedEvent("starkBus1460");
const starkBus = new Map([[14786821, starkBus1460Event]]);

export function starkBusStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = starkBus.get(Number(changelist));
  return event && scheduled(config) ? partsOf(event, now, config) : [];
}
