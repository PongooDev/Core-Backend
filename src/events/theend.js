import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, theEndEnd } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn, theEndEvent as theEndShowFlag, theEndLevel } from "./events.js";

// The End, Season X's and Chapter 1's last live event (13 October 2019, 2 PM ET, 18:00 UTC, on 10.40): the Scientist's rocket
// launched from Dusty Depot, the Seven's rockets came out of the Rift Beacons' rifts, the meteor was driven into the Zero
// Point and the island was pulled into the black hole. Code name NightNight. How 10.40 (CL-9380822) plays it, from its paks:
// - Athena/Prototype/Blueprints/NightNight/BP_NightNight_Scripting (an ANightNightBase), placed in Athena_POI_Foundations,
//   waits for the playlist (FortAsyncAction_CurrentPlaylistReady; not in Creative or Playground) and watches NN1, NNL and NN0
//   with FortAsyncAction_CalendarEventWatcher.
// - NN1 is the lead-up: with 30 minutes of it left (TimeUntilEnd) it forces the final storm circle over the Zero Point
//   (Mutator.SpecialEvent's ForceSafeZoneFinalLocation) and turns the time of day to reach 23:00 at its end, and
//   ImmunityLeadUpTime (120 s) before the end makes everyone invincible with weapons, supply drops and HUDs off (WarmUpStart).
//   So NN1 ends at the launch. BP_Generic_TimerManager (CalendarEventName NN1) shows its TimeUntilEnd on the rocket's
//   countdown hologram (BP_Countdown_Child_NightNight, the wiki's "eight-day countdown ... above The Rocket").
// - NNL streams in NightNightSequenceMap (Athena/Maps/Test/S10), the event's level.
// - NN0 is the event (MakePreparationsForNightNight): its TimeSinceBegin is how far in a match joins it. A match that was in
//   the lead-up plays NightNight (Replicated_LevelSequence, NightNight_Animation_Master: 285 s) DelaySequenceStart (30 s)
//   after NN0's start; a later one scrubs to its point (under VeryLateJoin, 170 s), teleports its players around the Zero
//   Point (under ActualPointOfNoReturn, 255 s), or sends them back to the menu. 5 s before the sequence's end, EndEvent calls
//   ReturnToNight.
// - RKT_Final (BP_CalendarDynamicPOI_VLB_Rkt) puts the finished rocket in the grey warehouse; the sequence turns that
//   foundation off for a match that joins late. RKT_WRHS_Final (BP_CalendarDynamicPOI_VLB_Rkt_Wrhs and
//   BP_NightNight_Countdown_Audio) opens the warehouse and sounds the klaxons while it runs, and the launch warning for 30 s
//   when it ends.
// The server-side natives the Blueprint calls (AFortAthenaMutator_SpecialEvent's, AFortGameModeAthena::EnableGameplayMutator)
// are intact in 10.40; ANightNightBase's own three (MakePreparationsForNightNight, ReturnToNight, OnRep_PrepareClient) are
// the same empty exec in 10.40's exe (Epic's server build had their bodies: the black hole after the event is theirs, not
// the paks'). 10.40's paks have no post-event state for the calendar to name: the island after The End was the black hole,
// with no match to play. So the backend's half is the calendar: those five names in activeEvents with their activeSince
// and activeUntil (events/datedflags.js theEnd and riftZones1040), on Epic's dates on Season X's replay, the admin's times,
// or off, with The End's own playlist alone in the lobby around it (events/eventplaylists.js, events/ltms.js theEnd) and
// Epic's "The End Is Near" news (services/content/pages.js). A running Core gameserver fetches the calendar within 5
// seconds of a change (CoreV2's AFortGameModeAthena::AskEventCalendarRevision): a time a few minutes ahead lets the running
// matches play the lead-up's last two minutes before the launch.
export const theEndEvent = datedEvent("theEnd");
export const theEndBuild = 9380822;

// The End's calendar events and its lobby's flag (lobbySeason10Night) as parts [{validFrom (ms), events:
// [{eventType, activeSince, activeUntil}]}], from the part that holds now on: on 10.40 with the seasonal events on, in the
// Automatic mode.
export function theEndStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const setting = datedSettings(config).theEnd;
  const windows = datedWindows(theEndEvent, setting, nowMs, seasonMoment(now, null, theEndEvent.season).getTime());
  const lobby = lobbyWindows(windows, setting).map((window) => ({ eventType: lobbySeason10Night, ...window }));
  return datedParts([...windows, ...lobby], nowMs, theEndEvent.parts + 2);
}

// The End's names served now (none outside its steps).
export const theEndFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (theEndStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// The black hole after The End (PongooDev/CoreV2#810). Epic's servers had no match to play from the event's end to Chapter
// 2 (v11.00): the 10.40 client showed only the black hole. How 10.40 (CL-9380822, IDA image base 0xffff8008929c0000) does
// it, all client side and switched from outside:
// - The frontend (0x3D336D0) shows UFortRuntimeOptions' RockyRidgePath (+0xBA8; the constructor 0x1C92AE0 sets
//   Class'/Game/UI/Foundation/RockyRidge/FrontEnd_RockyRidge.FrontEnd_RockyRidge_C') instead of the lobby when
//   RockyRidgeMode (+0xB98, empty) is "NoBernieNo", when the game instance's NightNight flags (+0x16B, +0x16C) are set, or
//   when UFortGameUserSettings' UserPreferredFrontend (+0x558, config) equals RockyRidgeFlags (+0xBB8, "NoBernieNo";
//   0x15BF010). Comparisons ignore case.
// - AFortPlayerControllerAthena::ClientReportPhaseFound("NoBernieNo") (0x1233280, a reliable client RPC) sets the game
//   instance's flag, saves RockyRidgeFlags into UserPreferredFrontend (0x15C1350) and returns to the menu. The gameserver
//   sends it as the event ends (CoreV2's ANightNightBase::ReturnToNight). So the client writes GameUserSettings itself:
//   neither the backend nor the launcher does.
// None of bEnableFrontendMeshRockyRidgeCheck, bShouldAllowNightNightMode, bForceEverybodyToGoNightNight and the rest of
// the later builds' NightNight runtime options is in 10.40 (no member, no string), so they aren't served.
// What the DefaultRuntimeOptions hotfix carries on 10.40 (theEndRuntimeOptions):
// - In the black hole's window: RockyRidgeMode=NoBernieNo, so every player's frontend is the black hole, those who weren't
//   in the event too. The lobby offers no playlist and matchmaking takes no ticket (events/eventplaylists.js).
// - With the admin's black hole off: 🟡 RockyRidgeFlags=NoBernieNoOff (Core's; with the last run's start, see
//   theEndRuntimeOptions), for clients and gameservers. A client that
//   saved "NoBernieNo" no longer matches it, and the gameserver, which reads its own hotfix, sends its players back to the
//   lobby instead (ReturnToNight compares RockyRidgeFlags with "NoBernieNo").
// - Otherwise the 10.40 defaults (RockyRidgeMode empty, RockyRidgeFlags "NoBernieNo"). A player who was at the end keeps
//   the black hole after the window, as Epic's 10.40 client kept it (its saved UserPreferredFrontend), until the admin
//   turns it off.
// Both keys are always in the file on 10.40, the defaults spelled out (PongooDev/CoreV2#820): a hotfix that drops a key
// leaves the value the last file set, as the config reload only sets the keys it finds. #820's gameserver got
// RockyRidgeFlags=NoBernieNoOff while the switch was off (its 828-byte DefaultRuntimeOptions.ini at 13:40), the
// switch's line gone at 14:00 (797 bytes), and at the event's end still read NoBernieNoOff: "1 players go back to the
// lobby (the backend has the black hole off)".
// The window: from each NN0's end. 🟡 On Epic's dates to Chapter 2's day (15 October 2019 00:00 UTC, the day v11.00 came:
// datedflags.js floatingIslandEnd's), so the season's replay goes on in its next lap; on the admin's times (Custom, Start
// now) it stays until the admin turns the black hole off or schedules The End again.
export const theEndBlackHoleModes = ["on", "off"];
// Off by default (Core-Backend #568; settings/store.js theEndBlackHoleRevision turns older files' default "on" off once).
export const defaultTheEndBlackHole = "off";
export const theEndBlackHoleOn = (config = currentEventsConfig()) => (config?.theEndBlackHole ?? defaultTheEndBlackHole) !== "off";
const theEndBlackHoleEpicMs = Date.parse("2019-10-15T00:00:00.000Z") - theEndEnd;
export const nightNightFrontend = "NoBernieNo";
export const nightNightFrontendOff = "NoBernieNoOff";

// The black hole's lobby (PongooDev/CoreV2#820). 10.40's frontend streams the Battle Royale lobby's background level from
// the active ULobbyBackgroundTakeoverEvent of the highest EventPriority (the picker 0x...93E3D100 takes the first of the
// calendar's active event items, sorted by EventPriority, 0x...94286A90; with none, UFortGameData's
// DefaultLobbyBackgroundLevel, DefaultGameDataCommon's Maps/UI/Frontend_Lobby_Background), again at every calendar change
// (0x...93E46760). 10.40's two: Items/Events/Shared/LobbyBG_Season10 (EventFlag.LobbySeason10, priority 5,
// Maps/UI/Frontend_Lobby_Background) and LobbyBG_Season10_1 (EventFlag.LobbySeason10_1, priority 10,
// /Game/Maps/Frontend_Lobby_Background_1: the lobby with the NightNightFrontend sequence into the black hole, whose actors
// FrontEnd_RockyRidge's FindRockyLevelActors looks for).
//
// The lobby's part of the event (Core-Backend#485). 10.40's lobby is swallowed by the client itself, in step with the match:
// - The lobby widget (UI/Foundation/StateLayouts/FrontEnd) watches a calendar event (its OnEventActive, OnEventUpdated and
//   OnEventEnded) and its graph works out a delay from it (GetTotalSeconds, Subtract_FloatFloat, Greater_FloatFloat, FMax:
//   the 10.40 SDK's ExecuteUbergraph_FrontEnd parameters) before its RockyRidge event. 🟡 That calls, by
//   elimination, its base class's one native for it, UFortUIStateWidget_Frontend::TransitionToFrontendB (0x3D5CDB0), which sets the game instance's +0x16C (FromFrontend) and
//   enters the FrontEnd state again, which the picker above turns into FrontEnd_RockyRidge. Its CheckBananaCount calls
//   BeginSleepyTime, which plays the level's NightNightFrontend sequence for a player who hasn't seen it (UserPreferredFrontend).
// - 🟡 The event's name is in the widget's bytecode, which no readable 10.40 asset dump has (11.00 removed the watcher). Best
//   guess: NN0, as the match's BP_NightNight_Scripting times itself from NN0's TimeSinceBegin, so the delay to the meteor's
//   impact is the widget's own and the backend has no separate time to serve.
// - So the lobby has to be Frontend_Lobby_Background_1 before that moment: FrontEnd_RockyRidge over the usual lobby finds no
//   sequence to play and stays there, its broken interface with no way out. That level is the usual lobby's copy (the same
//   actors, plus NightNightFrontend), made to stand in for it unseen. 🟡 EventFlag.LobbySeason10_1 is served from the
//   match's own level's start (NNL) to the black hole's end, over LobbySeason10. With the admin's black hole off too: the
//   client's lobby plays its part all the same.
// - And the client has to know the calendar by then: see theEndCalendarMinutes.
export const lobbySeason10Night = "EventFlag.LobbySeason10_1";

// How long 10.40's calendar is good for, in minutes. The client fetches it again at cacheExpire plus a random part of
// (cacheIntervalMins - 5) minutes (0xBDA180, "smear"; 0xBDB380), so with the usual 60 a lobby heard of a "Start now" up to two
// hours later, after the 315 s event: nothing happened in it, and Select Game Mode (the picker above takes SubgameSelect too),
// once the client had the hotfix's RockyRidgeMode, opened FrontEnd_RockyRidge without its level (#485; 🟡 static, no log). Matches are told at once (AskEventCalendarRevision),
// lobbies have no such call. 🟡 Epic's date was in the calendar days ahead; a minute is Core's, for the admin's times.
export const theEndCalendarMinutes = 1;
export const theEndCalendarIntervalMins = 5;

// The lobby level's windows [{since, until}]: from the match level's start (NNL), or the event's without one, to the black hole's end.
function lobbyWindows(windows, setting) {
  return blackHoleWindows(windows, setting).map(({ event, until }) => ({
    since: windows.find(({ eventType, since, until: end }) => eventType === theEndLevel && since <= event && event < end)?.since ?? event,
    until
  }));
}

// The black hole's windows [{event (its NN0's start), since, until (ms, Infinity: until turned off)}]: from each NN0's end.
function blackHoleWindows(windows, setting) {
  return windows.filter(({ eventType, until }) => eventType === theEndShowFlag && Number.isFinite(until))
    .map(({ since: event, until: since }) => ({ event, since, until: setting.mode === "custom" ? Infinity : since + theEndBlackHoleEpicMs }));
}

// Every black hole window around now, whether the admin's switch has it on or off.
function blackHoleWindowsAround(now, changelist, config) {
  if (Number(changelist) !== theEndBuild) return [];
  return blackHoleWindows(theEndWindowsAround(now, config), datedSettings(config).theEnd);
}

// The black hole's window holding now: {since, until (ms, Infinity: until turned off)}, or null.
export function theEndBlackHoleWindow(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!theEndBlackHoleOn(config)) return null;
  const nowMs = now.getTime();
  const window = blackHoleWindowsAround(now, changelist, config).find(({ since, until }) => since <= nowMs && nowMs < until);
  return window ? { since: window.since, until: window.until } : null;
}

// The DefaultRuntimeOptions hotfix's lines for The End's black hole ([/Script/FortniteGame.FortRuntimeOptions]).
// Off, RockyRidgeFlags carries the start of the last run that is over: a lobby swallowed in the run saves the value it has
// (UFrontEnd_RockyRidgeBase::MarkBananasSeen, 0x3B5ADB0) as its UserPreferredFrontend, and has to find another one at its
// next start to get its lobby back.
export function theEndRuntimeOptions(changelist, now = new Date(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild) return [];
  if (theEndBlackHoleOn(config)) {
    return [`RockyRidgeMode=${theEndBlackHoleWindow(now, changelist, config) ? nightNightFrontend : ""}`, `RockyRidgeFlags=${nightNightFrontend}`];
  }
  const over = blackHoleWindowsAround(now, changelist, config).filter(({ since }) => since <= now.getTime()).map(({ event }) => event);
  return ["RockyRidgeMode=", `RockyRidgeFlags=${nightNightFrontendOff}${over.length ? Math.max(...over) / 1000 : ""}`];
}

// Save the World's end at The End (PongooDev/CoreV2#985). 10.40's AFortGameModePvE (0x...94498A80, at each zone's match
// start) sets an FTimerManager timer for its BigBenPvE (+0x9F0, an FDateTime, Config) less the server's UTC now, give or
// take a random BigBenPvEAdjust (+0x9F8), and logs "BigBenCheck: Now - %s, TargetTime - %s, Delta (with variance) - %s".
// The timer (0x...94499780) sends every primary mission the "MissionForceSuccess" mission event
// (AFortMission::HandleMissionEvent 0x...941244F0 sets it Succeeded), so the zone ends. 10.40's shipped DefaultGame.ini has
// 2019.10.06-17.15.00: years past, the timer fires at once and every mission, the tutorial's too, was won ~0.6 s after
// its world started, before the player was in (#985: "BigBenCheck: Now - 2026.12.07-18.46.23, TargetTime -
// 2019.10.06-17.15.00", then "Leaving game because the game is over"). Only 10.40 has the member (Dumper-7 SDKs 3.0 to
// 11.50). On Epic's service the time was still ahead; the hotfix sets it to The End on this backend's schedule: 🟡 the
// event's start (NN0), the countdown's end, as no source records Epic's hotfixed value. The NN0 that holds now or comes
// next, so the missions after an event (the black hole off, or the replay's next lap) play on; with none, FDateTime's last
// second. The gameserver reads it from its own DefaultGame.ini hotfix, fetched at its start: a zone that starts later
// times itself from the file it has.
export const bigBenPvEClass = "/Script/FortniteGame.FortGameModePvE";
export const bigBenNever = "9999.12.31-23.59.59";

// FDateTime's ini form (FDateTime::ImportTextItem reads FDateTime::ToString's yyyy.mm.dd-hh.mm.ss), in UTC as the check's now.
export const iniDateTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace(/-/g, ".").replace("T", "-").replace(/:/g, ".");

// The DefaultGame.ini hotfix's [/Script/FortniteGame.FortGameModePvE] section on 10.40, "" elsewhere.
export function theEndPvESection(changelist, now = new Date(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild) return "";
  const nowMs = now.getTime();
  const starts = theEndWindowsAround(now, config).filter(({ eventType, until }) => eventType === theEndShowFlag && until > nowMs).map(({ since }) => since);
  const target = starts.length ? iniDateTime(Math.min(...starts)) : bigBenNever;
  return [`[${bigBenPvEClass}]`, `BigBenPvE=${target}`, ""].join("\r\n");
}

// The End's windows around now, in the Automatic mode with the seasonal events on (as theEndStates).
function theEndWindowsAround(now, config) {
  if (!seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  return datedWindows(theEndEvent, datedSettings(config).theEnd, now.getTime(), seasonMoment(now, null, theEndEvent.season).getTime());
}
