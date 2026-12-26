import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, galactusShow } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { iniDateTime } from "./theend.js";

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
  return datedParts(galactusEventWindows(nowMs, config), nowMs, galactusEvent1460Event.parts);
}

function galactusEventWindows(nowMs, config) {
  return datedWindows(galactusEvent1460Event, datedSettings(config)[galactusEvent1460Event.id], nowMs,
    seasonMoment(new Date(nowMs), null, galactusEvent1460Event.season).getTime());
}

// The screen after the show: "To be Continued...", then "In Season Five!" and a countdown, with Exit, which closes the game
// (UI/Foundation/RockyRidge/FrontEnd_RockyRidgeV2_Final_New, DefaultUIDataConfiguration's AthenaStateWidget_NightNightMode).
// How the client (14.60's exe) gets there:
// - The show's end has the gameserver send ClientReportPhaseFound "TeddyItIsBedTime" (CoreV2's AFortAthenaMutator_SpecialEvent::SendToNightNight).
//   The client (0x20D2D10) heeds it only while its own bShouldAllowNightNightMode is on: it sets a flag of its game instance (+0x1A5) and
//   returns to the menu, where Battle Royale's layout (0x5E4DB80, asking 0x5E41DB0) takes that widget in place of the lobby.
// - The flag is in memory alone and nothing else in 14.60 sets it (ANightNightBase's OnRep_PrepareClient, 0x2903770, does, but only The End had
//   such an actor), so a restarted client has its lobby, and a player who wasn't in the show never gets the screen, whatever this option says. It also saves "TeddyItIsBedTime" as FortGameUserSettings' SelectedFrontEnd, which only
//   CheckBananaCount reads, and this widget doesn't call that.
// - Never to be served, as they put players to sleep who weren't there: NightNightModeEventName (a calendar name that does it to everyone in the
//   lobby), bForceEverybodyToGoNightNight, bEnableFrontendMeshRockyRidgeCheck, bAllowSubgameSelectToGoNightNight and
//   bAllowCampaignFrontendToGoNightNight (Save the World). bAllowAthenaFrontendToGoNightNight matters to those ways alone.
// The option is on from the countdown on, so clients and gameservers have it well before the show, to an hour after it (Core's margin for a match
// that began late), and is written as false otherwise. A client without it stays in the match, and the gameserver sends it to the lobby.
// RockyRidgeStart is what the screen counts down to: Epic's was Season 5's start, 2 December 2020, 05:00 UTC (12 AM ET), 8 hours after the show began.
export const galactusScreenMs = 60 * 60000;
export const galactusSeason5Ms = 8 * 60 * 60000;
export function galactusRuntimeOptions(changelist, now = new Date(), config = currentEventsConfig()) {
  if (Number(changelist) !== galactusEventBuild) return [];
  const nowMs = now.getTime();
  const windows = galactusEventOn(changelist, config) ? galactusEventWindows(nowMs, config) : [];
  if (!windows.some(({ since, until }) => since <= nowMs && nowMs < until + galactusScreenMs)) return ["bShouldAllowNightNightMode=false"];
  const shows = windows.filter(({ eventType, until }) => eventType === galactusShow && nowMs < until + galactusScreenMs).map(({ since }) => since);
  return ["bShouldAllowNightNightMode=true", ...(shows.length ? [`RockyRidgeStart=${iniDateTime(Math.min(...shows) + galactusSeason5Ms)}`] : [])];
}
