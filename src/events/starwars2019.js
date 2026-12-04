import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// 11.11's (CL-10082788) imperial ship, Update v11.11's "November 15th: An imperial ship can be seen in the sky. It is approaching
// the island". Apollo_POI_Foundations' one Columbus_BP_Loader (Athena/Prototype/Blueprints/Columbus) asks
// GetCalendarEventInformation for its CalendarEvent, COL_01, on the gameserver as the playlist is ready, and while it is active
// streams ColumbusLevel in there and on every client (LoadColumbusMap's OnRep). So a match keeps what it started with. The ship's
// size is AthenaGameData's Default.Columbus.Scale, 0.15 in the paks; 🟡 whether Epic's hotfixes made it grow isn't kept anywhere, so
// it stays the build's. The calendar serves it on Epic's day of Chapter 2 Season 1's replay, the admin's times, or not at all
// (events/datedflags.js starWarsShip1111); its switch always or never (events/season4flags.js). The Imperial Stormtrooper of that
// day is the item shop's (store/itemshop.js).
// 11.20's (CL-10297577) paks keep the loader but no ColumbusLevel (nor anything else of the ship), so it isn't served there.
export const starWarsShipEvent = datedEvent("starWarsShip1111");

export function starWarsShipStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(starWarsShipEvent.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(starWarsShipEvent, datedSettings(config).starWarsShip1111, nowMs, seasonMoment(now, null, starWarsShipEvent.season).getTime());
  return datedParts(windows, nowMs, starWarsShipEvent.parts, new Set([...off, ...on]));
}
