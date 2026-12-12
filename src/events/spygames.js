import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, lteSpyGames, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

export { lteSpyGames };

// 12.21's (CL-12353830; 12.30, CL-12624643, keeps its data) Spy Games, from Update v12.20's 17 March 2020 to the season's end ("Spy Games ... rotating LTM missions",
// Operation: Dropzone, then 12.21's Operation: Knockout):
// - the challenges: Schedule_LTM_S12_SpyGames (CalendarEventTag EventFlag.LTE_SpyGames, CalendarEventName
//   CalendarEvent_Season12_SpyGames, cleanUpOnBundleCompletion), whose QuestBundle_S12_SpyGames gives Quest_Operation_WinMatch,
//   _DamagePlayers and _EliminatePlayers with it, each counted in an Operation's matches (the gameserver's).
// - the Operations: Playlist_Respawn_Op and Playlist_Cobalt_Squads (events/ltms.js), whose Original dates are within these.
// The calendar serves the flag on Epic's days of Chapter 2 Season 2's replay (events/datedflags.js spyGames1221), the admin's times
// or not at all; the switch always or never (events/season4flags.js). The schedule is given at the quest login while its flag is
// on (profiles/athena.js settleEventSchedules).
export const spyGames1221Event = datedEvent("spyGames1221");

export function spyGamesStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(spyGames1221Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(spyGames1221Event, datedSettings(config)[spyGames1221Event.id], nowMs,
    seasonMoment(now, null, spyGames1221Event.season).getTime());
  return datedParts(windows, nowMs, spyGames1221Event.parts, new Set([...off, ...on]));
}

// The flags on now, for the athena profile's event schedules.
export const spyGamesFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (spyGamesStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
