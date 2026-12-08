import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, lteWinterfest, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// 11.31's (CL-10800459) Winterfest 2019, from 18 December 2019 to 7 January 2020:
// - the Winterfest Lodge (Frontend_CozyLodge, its tree EventFlag.Winterfest.Tree; GSC_DynamicLevelStreaming streams it on
//   EventFlag.LTE_WinterFest) and its 14 presents, the reward graph Athena/Items/RewardGraph/Winterfest (CalendarEventType
//   EventFlag.LTE_WinterFest), which the athena profile holds and opens with UnlockRewardNode (profiles/rewardgraphs.js);
// - the frontend's holiday decor (BP_FrontendEventVisiblity, EventFlag.HolidayDeco);
// - the Winter Bus and the holiday supply drops (BR_Decor_WinterBus, BR_Decor_SupplyDropHoliday: TopSecret, as 7.10's,
//   events/events.js winterfestHolidayDecor1131), which the gameserver's seasonal event manager reads from the calendar;
// - the Winterfest Challenges (Season11_Schedule_Event_Winterfest, EventFlag.LTE_Winterfest2019): Crackshot's stocking, whose
//   quests unlock a day apart from the flag's activeSince (DaysFromEventStart 1 to 13);
// (the XP coins, EventFlag.LTE_CoinCollectXP, aren't Winterfest's: 11.30 to 11.50 serve them all along, events/events.js)
// - the unvaulted weapon of the day (Balance/ItemsForEventMapping's EventFlag.Unvaulting.Day2 to Day20, 18 December to 5 January,
//   events/datedflags.js winterfestUnvaultDays): each flag is the named weight the loot gives its weapon while it is active (the
//   gameserver's loot roll). The day's LTM is events/ltms.js's (winterfest1131Day).
// The calendar serves them on Epic's days of Chapter 2 Season 1's replay (events/datedflags.js winterfest1131), the admin's
// times or not at all; the switches always or never (events/season4flags.js). The schedules are granted while their flags are
// on (profiles/athena.js settleEventSchedules), and the presents' graph too (settleRewardGraphs).
export const winterfest1131Event = datedEvent("winterfest1131");

export function winterfestStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(winterfest1131Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(winterfest1131Event, datedSettings(config)[winterfest1131Event.id], nowMs,
    seasonMoment(now, null, winterfest1131Event.season).getTime());
  return datedParts(windows, nowMs, winterfest1131Event.parts, new Set([...off, ...on]));
}

// Winterfest's flags on now with their activeSince ({lower-case flag: ISO}), for the athena profile's event schedules and
// reward graphs. A switch turned on serves its flag from the event's start, the Lodge's keys counting from then.
export function winterfestFlagsNow(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const flags = Object.fromEntries((winterfestStates(now, changelist, config)[0]?.events ?? [])
    .filter(({ activeSince }) => Date.parse(activeSince) <= now.getTime())
    .map(({ eventType, activeSince }) => [eventType.toLowerCase(), activeSince]));
  const entry = season4Flag(lteWinterfest);
  if (entry && onBuild(entry, changelist) && seasonalEventsOn()) {
    const { on } = season4Overrides(changelist, config);
    for (const flag of on.filter((name) => entry.group.flags.some((held) => held.flag === name))) flags[flag.toLowerCase()] ??= winterfestOnSince;
  }
  return flags;
}
// The switch's activeSince: the event's first day (events/datedflags.js winterfest1131).
const winterfestOnSince = "2019-12-18T14:00:00.000Z";
