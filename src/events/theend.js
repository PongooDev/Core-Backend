import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, theEndEnd } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn, theEndEvent as theEndShowFlag } from "./events.js";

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

// The End's calendar events and the black hole's lobby flag (lobbySeason10Night) as parts [{validFrom (ms), events:
// [{eventType, activeSince, activeUntil}]}], from the part that holds now on: on 10.40 with the seasonal events on, in the
// Automatic mode.
export function theEndStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const setting = datedSettings(config).theEnd;
  const windows = datedWindows(theEndEvent, setting, nowMs, seasonMoment(now, null, theEndEvent.season).getTime());
  const blackHole = theEndBlackHoleOn(config) ? blackHoleWindows(windows, setting).map((window) => ({ eventType: lobbySeason10Night, ...window })) : [];
  return datedParts([...windows, ...blackHole], nowMs, theEndEvent.parts + 1);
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
// - With the admin's black hole off: 🟡 RockyRidgeFlags=NoBernieNoOff (Core's), for clients and gameservers. A client that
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
export const defaultTheEndBlackHole = "on";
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
// FrontEnd_RockyRidge's FindRockyLevelActors looks for). So EventFlag.LobbySeason10_1 is served over LobbySeason10 in the
// black hole's window, and the frontend changes lobby as it starts.
export const lobbySeason10Night = "EventFlag.LobbySeason10_1";

// The black hole's windows [{since, until (ms, Infinity: until turned off)}]: from each NN0's end.
function blackHoleWindows(windows, setting) {
  return windows.filter(({ eventType, until }) => eventType === theEndShowFlag && Number.isFinite(until))
    .map(({ until: since }) => ({ since, until: setting.mode === "custom" ? Infinity : since + theEndBlackHoleEpicMs }));
}

// The black hole's window holding now: {since, until (ms, Infinity: until turned off)}, or null.
export function theEndBlackHoleWindow(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto" || !theEndBlackHoleOn(config)) return null;
  const setting = datedSettings(config).theEnd;
  const nowMs = now.getTime();
  const windows = datedWindows(theEndEvent, setting, nowMs, seasonMoment(now, null, theEndEvent.season).getTime());
  return blackHoleWindows(windows, setting).find(({ since, until }) => since <= nowMs && nowMs < until) ?? null;
}

// The DefaultRuntimeOptions hotfix's lines for The End's black hole ([/Script/FortniteGame.FortRuntimeOptions]).
export function theEndRuntimeOptions(changelist, now = new Date(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild) return [];
  const mode = theEndBlackHoleWindow(now, changelist, config) ? nightNightFrontend : "";
  return [`RockyRidgeMode=${mode}`, `RockyRidgeFlags=${theEndBlackHoleOn(config) ? nightNightFrontend : nightNightFrontendOff}`];
}
