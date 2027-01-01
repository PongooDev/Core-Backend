import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, fourteenDaysCalendarEvent, operationSnowdownFlag, spireQuestsFlag } from "./datedflags.js";
import { currentEventsConfig, fortnitemares2020BR, lobbySeason9, ltmHyena, ltm14DaysOfSummer, lteBootyBay, lteFestivus, lteS7Overtime, lteS8ExtraCredit, lteS9Overtime, ltm14DaysOfFortnite, ltmAshton, ltmGoose, ltmWinterDeimos, seasonalEventsOn, urgentMission1, urgentMission2, urgentMission3, urgentMission4, urgentMission5, urgentMission6, urgentMission7, urgentMission8, urgentMission9, urgentMission10, lteS10Overtime, lobbySeason12, lobbySeason13, season12 } from "./events.js";
import { showtimeDay } from "./festivus.js";
import { overtimeDay } from "./overtime.js";
import { buccaneersBountyDay } from "./buccaneersbounty.js";
import { airRoyaleDay } from "./airroyale.js";
import { endgameDay } from "./endgame.js";
import { extraCreditDay } from "./extracredit.js";
import { overtime941Day } from "./overtime941.js";
import { creativeCurseDay } from "./fortnitemares2019.js";
import { loveAndWarDay, ltmSourdropper } from "./loveandwar.js";
import { overtime1040Day, urgentMissionDay } from "./seasonx.js";
import { fortbytesDay } from "./fortbytes.js";
import { midasRevengeDay } from "./midasrevenge.js";
import { snowdownDay } from "./snowdown.js";
import { spireQuestDay } from "./update1610.js";
import { fourteenDaysSummerDay } from "./fourteendayssummer.js";
import { season12Day } from "./season12.js";
import { season13Day } from "./season13.js";
import { iceStormDay } from "./icestorm.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// The 14 Days of Fortnite (7.10, CL-4667333; events/events.js). Update v7.10 (18 December 2018): "Explore new Challenges,
// play in new and old LTM's, and unlock rewards in this seasonal event, starting December 19!" 7.10's paks have its
// challenges as Athena/Items/ChallengeBundleSchedules/LTM/Schedule_14DaysOfFortnite (CategoryID 14DoF, EventName
// EventFlag.LTM_14DaysOfFortnite, CleanUpOnBundleCompletion), whose one bundle, QuestBundle_14DaysOfFortnite (VisualStyle
// FourteenDays, CalendarEventName CalendarEvent_Season7_14DaysOfFortnite), gives its first challenge with it ("Start or
// Join a Creative Server", GrantWithBundle) and each of the other thirteen DaysFromEventStart 1 to 13 days after the
// event's start (the extractor's unlockType and unlockValue), each in the gift box GB_14DaysofFortnite (giftBox), and the
// 14 Days ribbon banner (HomebaseBannerIcon:BR14DaysRibbon) once all fourteen are done. The Fortnite Wiki's 14 Days of
// Fortnite Challenges: "Starting from the beginning of the event, only one challenge was unlocked. However, for every day
// that passed, another challenge would unlock to be completed, until all fourteen were available to do."
// The schedule is given at the quest login while the flag is served (profiles/athena.js settleEventSchedules), each later
// challenge at the first quest login on or after its day (profiles/challenges.js), and the calendar serves the flag and the
// bundle's calendar event with the event's activeSince and activeUntil (events/datedflags.js's dates on Season 7's
// replay, or the admin's own times, or off; the switch serves the flag always or never, events/season4flags.js).
export const fourteenDaysEvent = datedEvent("fourteenDays");
const dayMs = 24 * 60 * 60 * 1000;
// The build its dates serve it on: 7.10's. 7.20's paks keep the schedule, but Update v7.20 says "The 14 Days of Fortnite
// event has ended", so 7.20 serves it by the admin's switch only.
const datedBuild = 4667333;

// The flags' calendar events as parts [{validFrom (ms), events: [{eventType, activeSince, activeUntil}]}], from the part
// that holds now on: on 7.10 with the seasonal events on, in the Automatic mode. A flag the admin switched on is served
// always (season4Overrides) and one switched off never, so neither is scheduled here.
export function fourteenDaysStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(fourteenDaysEvent.flag);
  if (!entry || Number(changelist) !== datedBuild || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(fourteenDaysEvent, datedSettings(config).fourteenDays, nowMs, seasonMoment(now, null, 7).getTime());
  return datedParts(windows, nowMs, fourteenDaysEvent.parts, new Set([...off, ...on]));
}

// The flags served now by the event's dates (none outside them), for the quest login's event schedules.
export const fourteenDaysFlagsNow = (now = new Date(), changelist = currentBuild()) =>
  (fourteenDaysStates(now, changelist)[0]?.events ?? []).map(({ eventType }) => eventType);

// How many whole days the event has run for an event challenge that unlocks DaysFromEventStart: from its first step's
// start (19 December 2018, 14:00 UTC, on Season 7's replay; the admin's own start in the custom mode), null before it or
// when nothing serves the flag. While the admin's switch serves the flag it is on for good, so every day has come.
export function fourteenDaysDay(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(fourteenDaysEvent.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn()) return null;
  const { off, on } = season4Overrides(changelist, config);
  if (off.includes(ltm14DaysOfFortnite)) return null;
  if (on.includes(ltm14DaysOfFortnite)) return Infinity;
  if (!fourteenDaysFlagsNow(now, changelist).includes(ltm14DaysOfFortnite)) return null;
  const setting = datedSettings(config).fourteenDays;
  const first = fourteenDaysEvent.steps[0];
  const start = setting.mode === "custom"
    ? Date.parse(setting.schedule.find(({ step }) => step === first.id)?.startAt ?? "")
    : null;
  const days = start === null
    ? Math.floor((seasonMoment(now, null, 7).getTime() - first.start) / dayMs)
    : Math.floor((now.getTime() - start) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

// The days an event schedule's challenges have had, by its event flag: the 14 Days of Fortnite's, 7.20's Ice Storm
// Challenges' (events/icestorm.js), 7.30's Showtime Challenges' (events/festivus.js) and 7.40's Overtime Challenges'
// (events/overtime.js), 8.30's Buccaneer's Bounty Challenges' (events/buccaneersbounty.js), 8.40's Air Royale
// Challenges' (events/airroyale.js), 8.50's Endgame Challenges' (events/endgame.js), 8.51's Season 8 Overtime
// Challenges' (events/extracredit.js), 9.00's Fortbytes' (events/fortbytes.js, the Season 9 lobby's flag) and 9.30's 14 Days
// of Summer's (events/fourteendayssummer.js), 9.41's Season 9 Overtime Challenges' (events/overtime941.js) and 10.00's
// 10.10's to 10.40's Urgent Missions' (events/seasonx.js, each from its own start) and 10.40's Out of Time Challenges'
// (events/seasonx.js overtime1040Day), 11.10's Creative Curse (events/fortnitemares2019.js creativeCurseDay) and 11.50's Love and
// War (events/loveandwar.js loveAndWarDay) and 12.00's Deadpool and Maya challenges (events/season12.js season12Day; 12.21's by
// LobbySeason12) and 13.00's Build-A-Brella challenges (events/season13.js season13Day) and 14.40's Fortnitemares challenges (events/midasrevenge.js midasRevengeDay) and
// 15.10's Operation: Snowdown (events/snowdown.js snowdownDay) and 16.10's Spire quests (events/update1610.js spireQuestDay) count days; no other event's does.
const eventDays = { [ltm14DaysOfFortnite.toLowerCase()]: fourteenDaysDay, [ltmWinterDeimos.toLowerCase()]: iceStormDay,
  [lteFestivus.toLowerCase()]: showtimeDay, [lteS7Overtime.toLowerCase()]: overtimeDay,
  [lteBootyBay.toLowerCase()]: buccaneersBountyDay, [ltmGoose.toLowerCase()]: airRoyaleDay,
  [ltmAshton.toLowerCase()]: endgameDay, [lteS8ExtraCredit.toLowerCase()]: extraCreditDay,
  [lobbySeason9.toLowerCase()]: fortbytesDay, [ltm14DaysOfSummer.toLowerCase()]: fourteenDaysSummerDay,
  [lteS9Overtime.toLowerCase()]: overtime941Day,
  [urgentMission1.toLowerCase()]: (now) => urgentMissionDay(urgentMission1, now),
  [urgentMission2.toLowerCase()]: (now) => urgentMissionDay(urgentMission2, now),
  [urgentMission3.toLowerCase()]: (now) => urgentMissionDay(urgentMission3, now),
  [urgentMission4.toLowerCase()]: (now) => urgentMissionDay(urgentMission4, now),
  [urgentMission5.toLowerCase()]: (now) => urgentMissionDay(urgentMission5, now),
  [urgentMission6.toLowerCase()]: (now) => urgentMissionDay(urgentMission6, now),
  [urgentMission7.toLowerCase()]: (now) => urgentMissionDay(urgentMission7, now),
  [urgentMission8.toLowerCase()]: (now) => urgentMissionDay(urgentMission8, now),
  [urgentMission9.toLowerCase()]: (now) => urgentMissionDay(urgentMission9, now),
  [urgentMission10.toLowerCase()]: (now) => urgentMissionDay(urgentMission10, now),
  [lteS10Overtime.toLowerCase()]: (now) => overtime1040Day(now), [ltmHyena.toLowerCase()]: (now) => creativeCurseDay(now),
  [ltmSourdropper.toLowerCase()]: (now) => loveAndWarDay(now), [season12.toLowerCase()]: (now) => season12Day(now),
  [lobbySeason12.toLowerCase()]: (now) => season12Day(now, undefined, lobbySeason12),
  [lobbySeason13.toLowerCase()]: (now) => season13Day(now),
  [fortnitemares2020BR.toLowerCase()]: (now) => midasRevengeDay(now),
  [operationSnowdownFlag.toLowerCase()]: (now) => snowdownDay(now),
  [spireQuestsFlag.toLowerCase()]: (now) => spireQuestDay(now) };
export const eventDaysOf = (eventName, now = new Date()) => eventDays[String(eventName ?? "").toLowerCase()]?.(now) ?? null;

export { fourteenDaysCalendarEvent };
