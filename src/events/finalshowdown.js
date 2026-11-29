import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, finalShowdownAfter, seasonalEventsOn } from "./events.js";

// The Final Showdown, Season 9's live event (20 July 2019, 2 PM ET, 18:00 UTC, on 9.40): the Cattus mech built at Pressure
// Plant fought the Doggus monster. How 9.40 (CL-7315705) and 9.41 (CL-7609292) play it, from their paks (the same
// Blueprints in both; 9.41 came out after it, 23 July):
// - Athena/Prototype/Blueprints/Cattus/BP_CattusDoggus_Scripting, placed in Athena_POI_Foundations, waits for the playlist
//   (FortAsyncAction_CurrentPlaylistReady; not in Creative or Playground) and watches CVD1, CVDL and CVD0 with
//   FortAsyncAction_CalendarEventWatcher (OnEventActive only).
// - CVD1 is the lead-up: with under 30 minutes of it left (TimeUntilEnd) it turns on the special event mutator
//   (Mutator.SpecialEvent's ForceSafeZoneFinalLocation over Pressure Plant), swaps the floating platforms in
//   (BP_CalendarDynamicPOIMultiple's EnableNewFoundations), sets the time of day to reach 18:00 at its end and,
//   ImmunityLeadUpTime (120 s) before the end, makes everyone invincible with weapons, supply drops and HUDs off. So CVD1
//   ends at the fight.
// - CVDL streams in DoggusCattus, the fight's level (its Replicated_LevelSequence CattusDoggus_2).
// - CVD0 is the fight: its TimeSinceBegin is how far in a match joins it. The sequence (Cattus/CattusDoggus) plays from
//   there to its end (308 s), then the level streams out, and 10 s later the mutator resets the storm
//   (ResetSafeZoneOverrideAfterEvent) and gives the weapons and HUDs back.
// - CDTime is the countdown on the sky platforms (BP_Generic_TimerManager: its TimeUntilEnd sets ServerWorldSecondsAtEvent).
// - PCVD is the island after it: BP_CatFoundationManager (a dedicated server only) sets each of its foundations as the fight
//   left them.
// The server-side natives the Blueprints call (AFortAthenaMutator_SpecialEvent's, AFortGameModeAthena::EnableGameplayMutator)
// are intact in both builds; ABuildingFoundation::SetDynamicFoundationEnabled is CoreV2's restored one. So the backend's
// half is the calendar: those five names in activeEvents with their activeSince and activeUntil (events/datedflags.js
// finalShowdown), on Epic's dates on Season 9's replay (9.40), the admin's times, or off. 9.41 shipped after the fight, so on
// Epic's dates it gets the island after it, PCVD, for good; the admin's times (Start now) play the whole event on 9.41 too.
// A running Core gameserver fetches the calendar within 5 seconds of a change (CoreV2's AFortGameModeAthena::
// AskEventCalendarRevision): a time a few minutes ahead lets the running matches show the countdown's end.
export const finalShowdownEvent = datedEvent("finalShowdown");
export const finalShowdownBuilds = [7315705, 7609292];
const afterFightBuild = 7609292;

// The Final Showdown's calendar events as parts [{validFrom (ms), events: [{eventType, activeSince, activeUntil}]}], from
// the part that holds now on: on 9.40 and 9.41 with the seasonal events on, in the Automatic mode.
export function finalShowdownStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const build = Number(changelist);
  if (!finalShowdownBuilds.includes(build) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const setting = datedSettings(config).finalShowdown;
  const nowMs = now.getTime();
  if (build === afterFightBuild && setting.mode === "dates") {
    const after = finalShowdownEvent.steps.find(({ id }) => id === "after");
    return datedParts([{ eventType: finalShowdownAfter, since: Math.min(after.start, nowMs), until: Infinity }], nowMs, finalShowdownEvent.parts);
  }
  const windows = datedWindows(finalShowdownEvent, setting, nowMs, seasonMoment(now, null, finalShowdownEvent.season).getTime());
  return datedParts(windows, nowMs, finalShowdownEvent.parts);
}

// The Final Showdown's names served now (none outside its steps).
export const finalShowdownFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (finalShowdownStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
