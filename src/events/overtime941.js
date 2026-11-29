import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, overtime941CalendarEvent } from "./datedflags.js";
import { currentEventsConfig, lteS9Overtime, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// Season 9's Overtime Challenges (9.41, CL-7609292). Update v9.41: "Unlock rewards and gain XP with the Season 9 Overtime
// Challenges"; the Fortnite Wiki's Season 9 Overtime Challenges: "available from July 23rd 2019 to July 31st 2019 ...
// rewarded players with extra styles for Season 9 Battle Pass Outfits and the Ready to Fight, Quest for the Cup and Season 9
// Loading Screens". 9.40's and 9.41's paks have them as Athena/Items/ChallengeBundleSchedules/Season9/Season9_OT_Schedule
// (ChallengeCategory.Event, CalendarEventName CalendarEvent_Season9_Overtime), whose one bundle, QuestBundle_S9_Overtime,
// names the flag (CalendarEventTag EventFlag.LTE_S9_Overtime; the extractor gives the schedule its bundle's flag). The bundle
// gives with it the Battle Pass's three two-stage ones (tiers 23, 71 and 87: Bunker Jonesy, Stratus and Masako, then 3, 6
// and 9 free Overtime challenges for their styles: the hidden Token:athena_s9overtime_challenge_token each free one gives,
// HasAccumulatedItem), eliminations with a friend's assist, shotgun damage and visits to Polar Peak, Loot Lake and Pressure
// Plant (Ready to Fight); on DaysFromEventStart 3 revives of a friend, assault rifle damage and a dance at the
// Overtime location (Quest for the Cup, the gameserver's dance_location_overtime_location); on 6 a
// top 15 with a friend, SMG damage and a goal on the soccer pitch (Season 9's loading screen); all 12 for 15,000 XP. Served
// on 9.41 only, as 8.51's Overtime is 8.51's alone (events/extracredit.js): Epic switched them on with Update v9.41, so 9.40
// never had them. The schedule is given at the quest login while its flag is served (profiles/athena.js
// settleEventSchedules), its later challenges at the first quest login on or after their day (profiles/challenges.js,
// events/fourteendays.js eventDaysOf), and the calendar serves the flag and the schedule's calendar event on their dates
// (events/datedflags.js overtime941), or the admin's times, or off; the switch serves the flag always or never
// (events/season4flags.js).
export const overtime941Event = datedEvent("overtime941");
export const overtime941Build = 7609292;
const dayMs = 24 * 60 * 60 * 1000;

export function overtime941States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(overtime941Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(overtime941Event, datedSettings(config).overtime941, nowMs,
    seasonMoment(now, null, overtime941Event.season).getTime());
  return datedParts(windows, nowMs, overtime941Event.parts, new Set([...off, ...on]));
}

// The flags served now by the challenges' dates (none outside them), for the quest login's event schedules.
export const overtime941FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (overtime941States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// How many whole days the challenges have run, for those that unlock DaysFromEventStart: from their step's start (23 July
// 2019, 00:00 UTC, on Season 9's replay; the admin's own start in the custom mode), null before it or when nothing serves
// the flag. While the admin's switch serves the flag it is on for good, so every day has come.
export function overtime941Day(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(overtime941Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn()) return null;
  const { off, on } = season4Overrides(changelist, config);
  if (off.includes(lteS9Overtime)) return null;
  if (on.includes(lteS9Overtime)) return Infinity;
  if (!overtime941FlagsNow(now, changelist, config).includes(lteS9Overtime)) return null;
  const setting = datedSettings(config).overtime941;
  const [first] = overtime941Event.steps;
  const start = setting.mode === "custom"
    ? Date.parse(setting.schedule.find(({ step }) => step === first.id)?.startAt ?? "")
    : null;
  const days = start === null
    ? Math.floor((seasonMoment(now, null, overtime941Event.season).getTime() - first.start) / dayMs)
    : Math.floor((now.getTime() - start) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

export { overtime941CalendarEvent };
