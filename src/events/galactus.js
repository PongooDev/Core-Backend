import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// 14.60's (CL-14786821, Update v14.60, 18 November 2020) live event, The Devourer of Worlds, code name Junior: the Junior GameFeature plugin.
// How 14.60 plays it (the paks' BP_Junior_Scripting, Junior_Map and Playlist_Junior_32): a match of Playlist_Junior_32 (its tag
// Athena.Playlist.SpecialEvent loads the event's levels, no calendar name does) binds to CVD1, the lead-up, and JSE01CN, the show
// (events/datedflags.js galactusShow). JSE02 is the island's countdown alone.
// The backend's half is the calendar (events/datedflags.js galactusEvent1460) and the lobby: the event's playlist alone from 30 minutes before the
// show to 500 s into it (events/eventplaylists.js, events/ltms.js galactusEvent). Epic ran it as a playlist, without an event of the Compete tab. It is
// off until the host turns it on; whether the show plays is the gameserver's (CoreV2). The client opens the event's files (the keyed pakchunk1005)
// with the keychain's key (store/keychain.json).
// Not served: the video that ended Epic's (VideoUID seiVNdBqFpzAGQgf, behind the client's RuntimeOptions bAllowJuniorEndingMovie, off in the files).
export const galactusEvent1460Event = datedEvent("galactusEvent1460");
export const galactusEventBuild = 14786821;

// Whether the host has the event on, on Epic's dates or its own times.
export const galactusEventOn = (changelist = currentBuild(), config = currentEventsConfig()) => Number(changelist) === galactusEventBuild
  && seasonalEventsOn() && (config?.mode ?? "auto") === "auto" && datedSettings(config)[galactusEvent1460Event.id].mode !== "off";

export function galactusEventStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!galactusEventOn(changelist, config)) return [];
  const nowMs = now.getTime();
  const windows = datedWindows(galactusEvent1460Event, datedSettings(config)[galactusEvent1460Event.id], nowMs,
    seasonMoment(now, null, galactusEvent1460Event.season).getTime());
  return datedParts(windows, nowMs, galactusEvent1460Event.parts);
}
