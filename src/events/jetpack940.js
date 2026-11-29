import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// 9.40's (CL-7315705) Jetpack: Balance/ItemsForEventMapping names EventFlag.Jetpack (new in 9.40's paks) for the Jetpack the
// loot takes while the flag is active. The Fortnite Wiki's Season 9: "Unvaulted (July 20th 2019): Jetpack", vaulted again
// with Update v9.41 (23 July); its Jetpack: "July 20th 2019: Temporarily unvaulted ... after The Final Showdown" (2:00 to
// 2:05 PM ET, 18:00 to 18:05 UTC). So the calendar serves the flag from the event's end to 9.41's day (events/datedflags.js
// jetpack940; 🟡 00:00 UTC on the 23rd), the admin's times, or off, and the switch serves it always or never
// (events/season4flags.js). The Final Showdown itself is the game server's (BP_CattusDoggus_Scripting), not a calendar flag.
export const jetpack940Event = datedEvent("jetpack940");

export function jetpack940States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(jetpack940Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(jetpack940Event, datedSettings(config).jetpack940, nowMs,
    seasonMoment(now, null, jetpack940Event.season).getTime());
  return datedParts(windows, nowMs, jetpack940Event.parts, new Set([...off, ...on]));
}
