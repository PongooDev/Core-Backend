// The Mandalorian on 15.00's (CL-14835335) island. Apollo_Terrain_Cosmos_LevelOverlay has five of his spawners, each switched on by a
// BP_CalendarProvider_C whose CalendarEventName is active as the playlist's data is ready: NewFire1 the one at the Razor Crest, NewFire2 to 5 his later
// camps. Apollo_POI_Foundations' BP_CalendarDynamicPOISelect actors put up his campsite there for the same event, and for OldFire1 to 4 the
// first four with the fire gone out. His spawn event has MaxCount 1, so only one place is served at a time. The dedicated server asks its own
// calendar for them.
//
// NewFire1 is served for the whole build. 🟡 When Epic moved him on isn't known (later updates' days), so no date does it here; that the camps he
// left stay behind burnt out is taken from the OldFire events. The admin panel's card (config mandalorian) moves him or takes him away.
import { currentEventsConfig, scheduleEventFlags, theMandalorian } from "./events.js";

const camps = ["camp2", "camp3", "camp4", "camp5"];
export const mandalorianPlaces = ["razorCrest", ...camps, "off"];
export const defaultMandalorianPlace = "razorCrest";
export const sanitizeMandalorianPlace = (value, current = defaultMandalorianPlace) => (mandalorianPlaces.includes(value) ? value : current);

export function mandalorianFlagsNow(config = currentEventsConfig()) {
  const place = sanitizeMandalorianPlace(config?.mandalorian);
  if (place === "off") return [];
  const number = mandalorianPlaces.indexOf(place) + 1;
  return [`NewFire${number}`, ...Array.from({ length: number - 1 }, (_, index) => `OldFire${index + 1}`)];
}

scheduleEventFlags(theMandalorian, (flag) => mandalorianFlagsNow().includes(flag));
