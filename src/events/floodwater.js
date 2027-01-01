import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, waterLevelEvent } from "./datedflags.js";
import { activeEventFlags, currentEventsConfig, eventsActiveUntil, seasonalEventsOn } from "./events.js";

// 13.00's (CL-13649278, Chapter 2 Season 3) flood. The island's water is the match server's Apollo_WaterSetup
// (AFortWaterFloodSetupActor, on Apollo_Terrain): once the server's calendar is in (InitialCalendarSync), CheckCalendarWaterLevel asks
// UFortKismetLibrary::GetCalendarEventInformation for WL6, WL5, WL4, WL3, WL2, WL1 and WL0, in that order, and the first one active is
// the water level (CurrentWaterLevel, replicated to the clients); with none it logs "[WaterSetup] Water Level Calendar event not
// found. Defaulting to WL7." and floods the island at its highest. That happens once a match: with a level on (IsCalendarEventSet) it
// waits for WatchCalendarEvents' first OnEventActive, whose handler is a DoOnce, and with none on it doesn't watch at all. So a level
// that changes while a match runs doesn't move that match's water. AthenaGameData's Default.FriedOnion.WL curve is read only in the editor or
// PIE, and Apollo_LTM_ForceDefaultWaterLevel (OverrideDefaultWaterLevelData) is an LTM's own, so the calendar is the one switch.
// The backend's half is the calendar (events/datedflags.js floodWater1300): Epic's levels on Chapter 2 Season 3's replay, from the
// highest at launch (WL7) to WL0 on 1 August, each level alone (the server takes the first it finds), the admin's times or
// off (the island stays flooded at WL7). Whether the water moves is the gameserver's (CoreV2).
// WL7 is an event too, though CheckCalendarWaterLevel doesn't ask for it: PerformEventFlagCheck, the same Blueprint's, logs "WL7 is
// Active [...]", and the map's places hold only during the levels their AFortPoiVolume::EventsEnabledDuring names (Apollo_LocationVolumes:
// The Fortilla WL7 to WL3, Rickety Rig WL7, the flooded Weeping Woods, Craggy Cliffs and Dirty Docks from WL7 down). Without it the
// server's AFortPoiManager::InitializePoiManager (13.00 0x1E42830) leaves those volumes out, so no visit there counts, and the client's
// UFortControllerComponent_MapDiscoverability (0x1CC0AA0, volume check 0x1E438D0) draws neither their fog nor their name on the map.
// So it is served whenever no other level is, whatever the events' mode: the island is flooded at WL7 then.
export const floodWater1300Event = datedEvent("floodWater1300");
// 13.20 (CL-13777676) too: its Apollo_WaterSetup asks for the same WL6 to WL0 (FModel). 13.30's (CL-13884634) is 13.20's, decompiled the same.
export const floodWaterBuild = 13649278;
export const lastFloodWaterBuild = 13884634;
// 13.40 (CL-14113327, 5 August 2020) came after the flood had gone: its Apollo_POI_Foundations no longer has the flooded Sweaty
// Sands, Frenzy Farm and Pleasant Park, the floating garbage and four of the barges the other water levels put on the island, while its
// Apollo_WaterSetup, unchanged, still floods the island at WL7 without a level's event. Coral Castle (Ruins_Foundation, and its volume
// FortPoiVolume_Named_Carl) stands only at WL0. So WL0 is always on there, on every day of the season's replay and in every events mode.
export const drainedBuild = 14113327;
// 14.00 (CL-14211474) has no Apollo_WaterSetup any more: its island is always drained. Three of its places still hold only during WL0 (their
// AFortPoiVolume::EventsEnabledDuring in Apollo_LocationVolumes: Big Rig, Crashed Cargo and a hatch), so without it a visit there doesn't
// count and the map has neither their fog nor their name. 14.10 (CL-14312695), 14.20 (CL-14354056), 14.30 (CL-14456520), 14.40 (CL-14550713), 14.50 (CL-14643651), 14.60 (CL-14786821) and 15.00 (CL-14835335) are the same.
export const lastDrainedBuild = 15987165; // 16.20: no Apollo_WaterSetup either

// WL7 at a time no window covers: from the last level's end to the next one's start.
function highestWater(windows, at) {
  const since = Math.max(...windows.map(({ until }) => until).filter((until) => until <= at));
  const until = Math.min(...windows.map((window) => window.since).filter((start) => start > at));
  return { eventType: waterLevelEvent(7), ...(Number.isFinite(since) ? { activeSince: new Date(since).toISOString() } : {}),
    activeUntil: Number.isFinite(until) ? new Date(until).toISOString() : eventsActiveUntil };
}

export function floodWaterStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) >= drainedBuild && Number(changelist) <= lastDrainedBuild) {
    // The admin's own flags may name a level.
    if (activeEventFlags(changelist).some((flag) => /^WL[0-7]$/.test(flag))) return [];
    return [{ validFrom: -Infinity, events: [{ eventType: waterLevelEvent(0), activeUntil: eventsActiveUntil }] }];
  }
  if (!(Number(changelist) >= floodWaterBuild && Number(changelist) <= lastFloodWaterBuild)) return [];
  if (!seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") {
    // The admin's own flags may name a level.
    if (activeEventFlags(changelist).some((flag) => /^WL[0-7]$/.test(flag))) return [];
    return [{ validFrom: -Infinity, events: [highestWater([], -Infinity)] }];
  }
  const nowMs = now.getTime();
  const windows = datedWindows(floodWater1300Event, datedSettings(config).floodWater1300, nowMs,
    seasonMoment(now, null, floodWater1300Event.season).getTime());
  return datedParts(windows, nowMs, floodWater1300Event.parts).map((part) => (part.events.length ? part
    : { ...part, events: [highestWater(windows, Math.max(part.validFrom, nowMs))] }));
}

// The water level a match server would pick now: the first of WL6 to WL0 on, else 7.
export function waterLevelNow(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const on = new Set((floodWaterStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType));
  return [6, 5, 4, 3, 2, 1, 0].find((level) => on.has(`WL${level}`)) ?? 7;
}
