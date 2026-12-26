import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedSettings, datedWindows, galactusJoinMs, galactusLeadUp, galactusShow } from "./datedflags.js";
import { currentEventsConfig, festivusShow, fritterEvent, fritterLevel, galileoShow, jerkyEvent, seasonalEventsOn, theEndEvent, theEndLevel, unvaultingEvent, unvaultingLevel } from "./events.js";
import { theEndBlackHoleWindow } from "./theend.js";

// Live events with their own playlist (Core-Backend #436): before the event Epic took every other playlist out of the
// lobby, the event's alone left, and put them back once it was over. Each entry: the dated event (events/datedflags.js),
// the build that plays it, its LTM (events/ltms.js), the flag of its show steps (each a window that ends the lock) and the
// step whose start opens the lock (leadFlag; without one, eventLeadMs before the show).
// - The Unvaulting (8.51, Playlist_Music_Highest): The Verge, via Video Games Chronicle (5 May 2019): Epic "disabled most
//   of the standard Fortnite battle royale modes" and added the limited time playlist The Unvaulting; Fortnite Insider
//   (ShiinaBR's datamine): every other mode is deactivated for the event, which has its own mode. The lock opens with the
//   "level" step (GWLevel, the event's 30 minutes before, BP_SnowScripting's own 30-minute mark) and ends with the
//   "event" step (GWS0). 🟡 No source gives the minute the modes went or came back.
// - Showtime (7.30, Playlist_Music_Highest, Party at Pleasant Park, the only playlist that plays the concert:
//   events/festivus.js): Twinfinite (2 February 2019): the Showtime mode was "the only way to play the game". The lock is
//   each show's ("show", "encore": F1), from eventLeadMs before it to its end; between the two the lobby is as before.
//   🟡 No source gives the lead: eventLeadMs is the half hour Epic gave its later live events (the playlist alone from 30
//   minutes before, as for The End and later).
// - The End (10.40, Playlist_Music_High, events/theend.js): Epic's page on the event's day (the Wayback Machine's capture of
//   fortnite-game, 13 October 2019 19:11 UTC) gives Playlist_Music_High The End's picture and "LIVE EVENT!", and the
//   playlists of every other mode were off for it. The lock opens with the "level" step (NNL, BP_NightNight_Scripting's own
//   30 minutes before the launch) and ends with the "event" step (NN0). 🟡 No source gives the minute the modes went. After
//   the event Epic's lobby had no mode at all: in the black hole's window (events/theend.js theEndBlackHoleWindow, its own
//   admin switch, not this one) the lock offers no playlist (ltm null), so the lobby lists none and no ticket is taken.
// - Live at Risky Reels (11.30, Playlist_Music_High, events/galileo2019.js): the show's servers ran the playlists tagged
//   Athena.Playlist.Galileo. The lock is the show's ("event": GAL), from eventLeadMs before it to its end. 🟡 Which of the
//   four Epic's lobby offered, and from what minute: Playlist_Music_High is The End's, the live event playlist of the season
//   before (2 teams of 32).
// - Travis Scott's Astronomical (12.41, Playlist_Music_High, events/astronomical.js): Epic's announcement (20 April 2020) opened
//   the event's playlist 30 minutes before each of the five shows. The lock is each show's ("show1" to "show5": JCDCN01, the show), from
//   eventLeadMs before it to its end; between shows the lobby is as before. 🟡 Which of the seven Playlist_Music_* (all named
//   "Jerky", 2 teams of 32 to 50) Epic's lobby offered: Playlist_Music_High, the live event playlist of the two seasons before.
// - The Device (12.61, Playlist_Fritter_40, events/thedevice.js): Epic asked players to join 30 minutes before the one show; the
//   lock opens with the "level" step (FLL01, the show's 30 minutes before) and ends with the show (FSCN01). Playlist_Fritter_40 is
//   the one of the five (all "The Device", 2 teams of 16 to 32) Epic's Season 12 page names.
// - The Devourer of Worlds (14.60, Playlist_Junior_32, events/galactus.js), off until the host turns it on: Epic's post of 21 November 2020 opened its
//   playlist 30 minutes before the one show; the lock opens with the "lead" step (CVD1) and ends 500 s into the show (JSE01CN),
//   openMs: a later player would only see its end.
export const eventLeadMs = 30 * 60000;
// events/unvaulting.js unvaultingBuild and events/festivus.js festivusBuild, not imported: both load events/ltms.js, which
// loads this file.
const unvaultingBuild = 6165369;
const festivusBuild = 4834550;
// events/theend.js theEndBuild, not imported for the same reason (its theEndBlackHoleWindow, a function, is only called).
const theEndBuild = 9380822;
// events/galileo2019.js galileoLiveBuild, not imported for the same reason.
const galileoLiveBuild = 10708866;
// events/astronomical.js astronomicalBuild, not imported for the same reason.
const astronomicalBuild = 12905909;
// events/thedevice.js theDeviceBuild, not imported for the same reason.
const theDeviceBuild = 13498980;
// events/galactus.js galactusEventBuild, not imported for the same reason.
const galactusEventBuild = 14786821;
export const eventPlaylistEvents = [
  { event: "unvaulting", build: unvaultingBuild, ltm: "unvaulting", flag: unvaultingEvent, leadFlag: unvaultingLevel },
  { event: "festivus", build: festivusBuild, ltm: "partyAtPleasantPark", flag: festivusShow, leadFlag: null },
  { event: "theEnd", build: theEndBuild, ltm: "theEnd", flag: theEndEvent, leadFlag: theEndLevel },
  { event: "galileoLive1130", build: galileoLiveBuild, ltm: "galileoLive", flag: galileoShow, leadFlag: null },
  { event: "astronomical1241", build: astronomicalBuild, ltm: "astronomical", flag: jerkyEvent, leadFlag: null },
  { event: "theDevice1261", build: theDeviceBuild, ltm: "theDevice", flag: fritterEvent, leadFlag: fritterLevel },
  { event: "galactusEvent1460", build: galactusEventBuild, ltm: "galactusEvent", flag: galactusShow, leadFlag: galactusLeadUp, openMs: galactusJoinMs }
];

// The admin panel's switch (settings lockEventPlaylists), on unless false, as Epic's lobby was.
export const eventPlaylistsLockOn = (settingsValue) => settingsValue?.lockEventPlaylists !== false;

// The lock in force on the build now: {event, ltm, since, until (ms)}, or null. Only while the event is scheduled (the
// seasonal events on, the Automatic mode, the event on Epic's dates or the admin's times, "Start now" among them).
export function eventPlaylistLock(build, settingsValue, now = new Date(), config = currentEventsConfig()) {
  const blackHole = theEndBlackHoleWindow(now, build, config);
  if (blackHole) return { event: "theEnd", ltm: null, blackHole: true, ...blackHole };
  if (!eventPlaylistsLockOn(settingsValue)) return null;
  const entry = eventPlaylistEvents.find((own) => own.build === Number(build));
  if (!entry || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return null;
  const event = datedEvent(entry.event);
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime());
  for (const show of windows.filter(({ eventType, until }) => eventType === entry.flag && Number.isFinite(until))) {
    const lead = windows.filter(({ eventType, since, until }) => entry.leadFlag && eventType === entry.leadFlag && since <= show.since && until > show.since)
      .sort((a, b) => b.since - a.since)[0];
    const since = lead ? lead.since : show.since - eventLeadMs;
    const until = Math.min(show.until, show.since + (entry.openMs ?? Infinity));
    if (since <= nowMs && nowMs < until) return { event: entry.event, ltm: entry.ltm, since, until };
  }
  return null;
}
