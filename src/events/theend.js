import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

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

// The End's calendar events as parts [{validFrom (ms), events: [{eventType, activeSince, activeUntil}]}], from the part that
// holds now on: on 10.40 with the seasonal events on, in the Automatic mode.
export function theEndStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== theEndBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(theEndEvent, datedSettings(config).theEnd, nowMs, seasonMoment(now, null, theEndEvent.season).getTime());
  return datedParts(windows, nowMs, theEndEvent.parts);
}

// The End's names served now (none outside its steps).
export const theEndFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (theEndStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
