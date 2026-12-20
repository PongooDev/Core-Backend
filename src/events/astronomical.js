import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// 12.41's (CL-12905909, Update v12.41, 21 April 2020) Travis Scott's Astronomical, code name Jerky: the CycloneJerky GameFeature
// plugin. How 12.41 plays it: on a match whose playlist is Playlist_Music_High (323, UIDisplayName "Jerky", 2 teams of 32,
// Athena.Playlist.SpecialEvent; _Higher, _Highest, _Med, _Low, _Lower and _Lowest are its sizes), BP_Jerky_Loader streams
// JerkySequenceMap while JLL is on, and BP_Jerky_Scripting, once the playlist and the mesh network are ready, watches JCD01 (the
// lead-up: "JERKY: leadup event active. N minutes remaining", LeadUpTime 120 s, ImmunityLeadUpTime 120 s), JCH01 (when the lead-up's
// timer reaches 0: the pre-show triggers only) and JCDCN01 (the show: OnEventActive calls StartEvent, which plays Jerky_Master,
// 588.6 s; late joins up to LastSecondToJoin, 500 s, from JCDCN01's TimeSinceBegin).
// The stage north of Sweaty Sands (Apollo_POI_Foundations' LF_Athena_POI_19x19_2) has BP_Countdown_Child_Jerky, the hologram that
// counts down on JCD01 to JCD05 and shows "Beginning Soon" on JCH01 to JCH05. The stage itself and the five Astro heads are
// calendar-switched foundations that start disabled: JS01 to JS03 build the stage up, JH01 shows the heads (CoreV2 #1142, #1151;
// events/datedflags.js jerkyStageSteps). The backend's half is the calendar
// (events/datedflags.js astronomical1241): Epic's five shows on Chapter 2 Season 2's replay, the admin's times or off, with the
// event's playlist alone in the lobby from 30 minutes before each show to its end (events/eventplaylists.js, events/ltms.js
// astronomical). A running match fetches the calendar within 5 seconds of a change (CoreV2's
// AFortGameModeAthena::AskEventCalendarRevision), so "Start now" plays the show in the matches already on the event's playlist.
export const astronomical1241Event = datedEvent("astronomical1241");
export const astronomicalBuild = 12905909;

export function astronomicalStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== astronomicalBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(astronomical1241Event, datedSettings(config).astronomical1241, nowMs,
    seasonMoment(now, null, astronomical1241Event.season).getTime());
  return datedParts(windows, nowMs, astronomical1241Event.parts);
}

// The Astronomical challenges (Season12_Jerky_Schedule: EventFlag.LTE_JerkyChallenges, CalendarEvent_Season12_JerkyChallenges),
// free for everyone: MissionBundle_S12_Jerky's dance at The Yacht or Apres Ski, bounce off five Astro heads (the Astro Antidote
// spray) and visit the stage, the Rage emote (EID_Cyclone) for all three. Served from Update v12.41's day (events/datedflags.js
// astronomicalChallenges1241), the admin's times or not at all; the switch always or never (events/season4flags.js). The schedule
// is given at the quest login while its flag is on (profiles/athena.js settleEventSchedules). Its feats (quest_s12_feat_land_jerky,
// quest_s12_feat_emote_jerky) are Season12_Feat_Bundle's. 🟡 Not given: the attendees' Astroworld Cyclone glider and Astrowild
// and Cosmic Revolution loading screens, which Epic granted afterwards from its own records.
// 12.50 (CL-13137020) keeps the challenges (Season12_Jerky_Schedule, MissionBundle_S12_Jerky and its quests are in its paks), so they
// run on there; the show's blueprints (BP_Jerky_Loader, BP_Jerky_Scripting) are gone from its paks, so the live event stays 12.41's.
// 12.60 (CL-13315662) keeps them too (its data's Season12_Jerky_Schedule, now with cleanUpOnBundleCompletion, and MissionBundle_S12_Jerky).
export const astronomicalChallenges1241Event = datedEvent("astronomicalChallenges1241");

export function astronomicalChallengesStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = astronomicalChallenges1241Event;
  const entry = season4Flag(event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime());
  return datedParts(windows, nowMs, event.parts, new Set([...off, ...on]));
}

// The challenges' flags on now, for the athena profile's event schedules.
export const astronomicalChallengesFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (astronomicalChallengesStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
