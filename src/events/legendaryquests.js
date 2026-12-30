import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// Season 15's Legendary Quests, one set a week for that week only (Season15_Schedule_Legendary_Week_01 to _15: OnScheduleGranted, CalendarEventTag
// EventFlag.LTQ_S15_Legendary_Week_<nn>, CalendarEventName CalendarEvent_Season15_Legendary_Week_<nn>), each five stages of one count. 15.00
// (CL-14835335) finishes Weeks 1 to 3 (bounties, damage with Legendary weapons, eliminations from a vehicle); the rest are stand-ins. Epic's news
// page of 12 December 2020 has Week 2's, so Week 1 began on Thursday 3 December. 15.10 (CL-14937640 and CL-15014719) finishes Weeks 4 to 6 too, and 15.20 (CL-15070882) Week 7
// (damage to players in vehicles). 15.21 (CL-15083856) finishes Weeks 8 and 9 (fish eaten, opponents shaken down). 15.30 (CL-15341163) finishes Weeks 10 and 11 (furniture
// destroyed, damage with the Valentine's crossbow), 15.50 (CL-15526472) the last four. The schedule is given at
// the quest login while its flag is served (profiles/athena.js settleEventSchedules).
const legendaryQuests1510 = datedEvent("legendaryQuests1510");
const legendaryQuestEvents = { 14835335: datedEvent("legendaryQuests1500"), 14937640: legendaryQuests1510, 15014719: legendaryQuests1510, 15070882: datedEvent("legendaryQuests1520"),
  15083856: datedEvent("legendaryQuests1521"), 15341163: datedEvent("legendaryQuests1530"), 15526472: datedEvent("legendaryQuests1550") };

export function legendaryQuestStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const legendaryQuestsEvent = legendaryQuestEvents[Number(changelist)];
  if (!legendaryQuestsEvent || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(legendaryQuestsEvent, datedSettings(config)[legendaryQuestsEvent.id], nowMs, seasonMoment(now, null, legendaryQuestsEvent.season, changelist).getTime());
  return datedParts(windows, nowMs, legendaryQuestsEvent.parts);
}

// The flags on now, for the athena profile's event schedules.
export const legendaryQuestFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (legendaryQuestStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
