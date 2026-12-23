import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, giantWhirlpoolEvent } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

export { giantWhirlpoolEvent };

// 13.00's (CL-13649278, Chapter 2 Season 3) Giant Whirlpool, in the north-west sea where Coral Castle came up on 1 August 2020 (the
// Fortnite Wiki: before 1 August the place was The Giant Whirlpool). Apollo_POI_Foundations' Apollo_WaterSetup_Foundations (on the
// match server, when Apollo_WaterSetup sets the water) asks UFortKismetLibrary::GetCalendarEventInformation for WHPL1, and only while
// it is on moves and turns on LF_Whirlpool (SetDynamicFoundationEnabled; Dynamic_StartDisabled, at 79128, -78436), whose
// AdditionalWorlds is Apollo_POI_Whirlpool: B_HidingProp_WilliePete_Large, the big whirlpool whose water body pulls swimmers in and
// whose middle launches them (GA_WilliePete_PlayerLaunch). With no WHPL1 the plot stays off and the sea there is plain water
// (CoreV2's 13.00 report: no pull, no launch). The 17 small whirlpools on Apollo_Terrain's sublevels need no event.
// The calendar serves it on Epic's days of the season's replay (events/datedflags.js giantWhirlpool1300): from the launch to the
// flood's WL0 day, the admin's times, or off.
export const giantWhirlpool1300Event = datedEvent("giantWhirlpool1300");
// 13.20 (CL-13777676) too: its Apollo_WaterSetup_Foundations still names WHPL1 (FModel), and 13.30's (CL-13884634) is the same.
export const giantWhirlpoolBuild = 13649278;
// Not 13.40 (CL-14113327): the water is always at WL0 there and Coral Castle stands in its place (events/floodwater.js).
export const lastGiantWhirlpoolBuild = 13884634;

export function giantWhirlpoolStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!(Number(changelist) >= giantWhirlpoolBuild && Number(changelist) <= lastGiantWhirlpoolBuild) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(giantWhirlpool1300Event, datedSettings(config)[giantWhirlpool1300Event.id], nowMs,
    seasonMoment(now, null, giantWhirlpool1300Event.season).getTime());
  return datedParts(windows, nowMs, giantWhirlpool1300Event.parts);
}
