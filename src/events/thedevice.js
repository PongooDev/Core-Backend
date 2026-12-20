import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { agencySwapAfterDevice, currentEventsConfig, fritterEvent, fritterHold, fritterLevel, seasonalEventsOn, waterStormAfterDevice } from "./events.js";

// 12.61's (CL-13498980, Update v12.61, 26 May 2020) The Device, code name Fritter: the Fritter GameFeature plugin, new in 12.61's paks.
// How 12.61 plays it: on a match whose playlist is one of Playlist_Fritter_32, _40, _48, _56 and _64 (the assets Playlist_Fritter_Lowest,
// _Lower, _Low, _Med and _High; the lobby's is Playlist_Fritter_40, events/ltms.js theDevice; PlaylistId 323,
// UIDisplayName "The Device", UIDescription "Midas' Masterplan is ready to unfold.", 2 teams of 16 to 32, Athena.Playlist.SpecialEvent,
// FritterGameplayModifier_Op), BP_Fritter_Loader streams FritterSequenceLevel while FLL01 is on, and BP_Fritter_Script, once the
// playlist is ready, binds to FCD01 (the lead-up, LeadUpTime 150 s), FCH01 and FSCN01 (the show; late joiners are handled from
// StartHandlingLateJoiners, players are sent back to the menu 30 to 60 s after its end). The Agency's hologram
// (BP_Countdown_Child_Fritter on Apollo_POI_Foundations) counts down on FCD01 and shows "Fully Charged" on FCH01. After the show
// BP_Calendar_Agency streams the destroyed Agency (LF_Athena_POI_25x25_Agency_FT_b) on every playlist while AgnSwp_PE is on.
// The lobby's lead-up (events.js FEC01 to FEC03, FLA01, FLA02, FLCD01; datedflags.js deviceSteps) is in 12.60's paks too, so 12.60
// gets the same calendar without the event's own (FLL01, FSCN01, FCH01: no Fritter plugin) and without AgnSwp_PE (12.60 has no
// BP_Calendar_Agency): its cables, the device's stages and aftermath, and the countdowns.
// The backend's half is the calendar (events/datedflags.js theDevice1261): Epic's one show on Chapter 2 Season 2's replay, the
// admin's time or off, with the event's playlist alone in the lobby from 30 minutes before the show to its end
// (events/eventplaylists.js, events/ltms.js theDevice). Whether the show plays is the gameserver's (CoreV2).
export const theDevice1261Event = datedEvent("theDevice1261");
export const theDeviceBuild = 13498980;
export const theDeviceLobbyBuild = 13315662;
const notOnLobbyBuild = new Set([fritterLevel, fritterEvent, fritterHold, agencySwapAfterDevice, waterStormAfterDevice]);

export function theDeviceStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const build = Number(changelist);
  if ((build !== theDeviceBuild && build !== theDeviceLobbyBuild) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(theDevice1261Event, datedSettings(config).theDevice1261, nowMs,
    seasonMoment(now, null, theDevice1261Event.season).getTime());
  return datedParts(windows, nowMs, theDevice1261Event.parts, build === theDeviceLobbyBuild ? notOnLobbyBuild : new Set());
}
