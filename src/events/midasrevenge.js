import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { activeEventFlags, currentEventsConfig, fortnitemares2020BR, seasonalEventsOn } from "./events.js";

// Fortnitemares: Midas' Revenge in Battle Royale (14.40, CL-14550713), 21 October to 3 November 2020 (Epic's news of 21 October). 14.40's paks have
// Season14_Schedule_Event_Fortnightmares (CalendarEventTag EventFlag.LTE_Fortnitemares_2020, CalendarEventName CalendarEvent_Season14_Fortnitemares2020),
// whose QuestBundle_Event_S14_Fortnightmares_01 gives three challenges with it, three on its fourth day and three on its seventh (DaysFromEventStart 3
// and 6). Three of them pay the Shadow Cat Burglar's wrap, a pickaxe and a back bling, the others XP.
// The mode itself is a playlist (events/ltms.js midasRevengeSolo ...). No decor asset of the build asks for a Fortnitemares event, and the witch
// shacks and The Ruins always stand.
// The calendar serves the flags on their dates (events/datedflags.js midasRevenge1440), the admin's times, or not at all; the schedule is given at the
// quest login while its flag is on (profiles/athena.js settleEventSchedules).
export const midasRevengeEvent = datedEvent("midasRevenge1440");
export const midasRevengeBuild = 14550713;
const dayMs = 24 * 60 * 60 * 1000;

export function midasRevengeStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== midasRevengeBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(midasRevengeEvent, datedSettings(config)[midasRevengeEvent.id], nowMs, seasonMoment(now, null, midasRevengeEvent.season).getTime());
  return datedParts(windows, nowMs, midasRevengeEvent.parts);
}

// The flags on now, for the athena profile's event schedules.
export const midasRevengeFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (midasRevengeStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// Whether EventFlag.LTE_Fortnitemares_2020 is served to a build that shows the event in its lobby (the background, services/content/pages.js, and the
// mode screen's rows, services/fortnite/cloudstorage.js): on 14.40 by the event's dates or the admin's times, on 14.50 and 14.60 too by the Custom event mode's list.
const fortnitemares2020Builds = [midasRevengeBuild, 14643651, 14786821];
export const fortnitemares2020Served = (changelist = currentBuild(), now = new Date()) => fortnitemares2020Builds.includes(Number(changelist))
  && [...midasRevengeFlagsNow(now, changelist), ...activeEventFlags(changelist)].some((name) => name.toLowerCase() === fortnitemares2020BR.toLowerCase());

// How many whole days the challenges have run, for the six that unlock DaysFromEventStart: from their step's start on the season's replay (the admin's
// own start in the custom mode), null while the flag isn't served.
export function midasRevengeDay(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!midasRevengeFlagsNow(now, changelist, config).includes(fortnitemares2020BR)) return null;
  const setting = datedSettings(config)[midasRevengeEvent.id];
  const [own] = midasRevengeEvent.steps;
  const start = setting.mode === "custom" ? Date.parse(setting.schedule.find(({ step }) => step === own.id)?.startAt ?? "") : null;
  const days = Math.floor((start === null ? seasonMoment(now, null, midasRevengeEvent.season).getTime() - own.start : now.getTime() - start) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}
