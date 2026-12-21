import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// 13.00's (CL-13649278, Chapter 2 Season 3) flood. The island's water is the match server's Apollo_WaterSetup
// (AFortWaterFloodSetupActor, on Apollo_Terrain): once the server's calendar is in (InitialCalendarSync), CheckCalendarWaterLevel asks
// UFortKismetLibrary::GetCalendarEventInformation for WL6, WL5, WL4, WL3, WL2, WL1 and WL0, in that order, and the first one active is
// the water level (CurrentWaterLevel, replicated to the clients); with none it logs "[WaterSetup] Water Level Calendar event not
// found. Defaulting to WL7." and floods the island at its highest. It watches the same events (WatchCalendarEvents), so a level that
// changes while a match runs moves the water there too. AthenaGameData's Default.FriedOnion.WL curve is read only in the editor or
// PIE, and Apollo_LTM_ForceDefaultWaterLevel (OverrideDefaultWaterLevelData) is an LTM's own, so the calendar is the one switch.
// The backend's half is the calendar (events/datedflags.js floodWater1300): Epic's levels on Chapter 2 Season 3's replay, from the
// highest at launch (no event) to WL0 on 1 August, each level alone (the server takes the first it finds), the admin's times or
// off (the island stays flooded at WL7). Whether the water moves is the gameserver's (CoreV2).
export const floodWater1300Event = datedEvent("floodWater1300");
// 13.20 (CL-13777676) too: its Apollo_WaterSetup asks for the same WL6 to WL0 (FModel).
export const floodWaterBuild = 13649278;
export const lastFloodWaterBuild = 13777676;

export function floodWaterStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!(Number(changelist) >= floodWaterBuild && Number(changelist) <= lastFloodWaterBuild) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(floodWater1300Event, datedSettings(config).floodWater1300, nowMs,
    seasonMoment(now, null, floodWater1300Event.season).getTime());
  return datedParts(windows, nowMs, floodWater1300Event.parts);
}

// The water level a match server would pick now: the first of WL6 to WL0 on, else 7.
export function waterLevelNow(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const on = new Set((floodWaterStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType));
  return [6, 5, 4, 3, 2, 1, 0].find((level) => on.has(`WL${level}`)) ?? 7;
}
