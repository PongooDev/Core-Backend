import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, urgentMission1CalendarEvent, urgentMission2CalendarEvent } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn, urgentMission1, urgentMission2 } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// Season X's (10.00: CL-7658179, Update v10.00, and CL-7704164, Content Update v10.00, whose data both play on) dated
// calendar names.
//
// The Urgent Missions. 10.00's paks have two, Athena/Items/ChallengeBundleSchedules/Season10/UrgentMissions'
// Schedule_BR_S10_Daily_Week01 and _Week02 (ChallengeCategory.Mission), whose bundles QuestBundle_BR_S10_Daily_Week01 and
// _Week02 ("B.R.U.T.E. Squad", "Shootout At Sundown") name their flag (CalendarEventTag EventFlag.Season10_UrgentMission_1
// and _2, CalendarEventName CalendarEvent_Season10_UrgentMission_1 and _2) and give one quest with the bundle and one more
// each DaysFromEventStart 1 to 6, seven steps of rewards (the B.R.U.T.E. Squad and Shootout At Sundown loading screens at
// seven). Unlike the Missions they aren't the Battle Pass's: the schedule is given at the quest login while its flag is
// served (profiles/athena.js settleEventSchedules), each later quest at the first quest login on or after its day
// (profiles/challenges.js, events/fourteendays.js eventDaysOf), and the calendar serves each flag and calendar event on
// the Fortnite Wiki's dates (events/datedflags.js urgentMissions1000), or the admin's times, or off; the switches serve a
// flag always or never (events/season4flags.js).
export const urgentMissionsEvent = datedEvent("urgentMissions1000");
const dayMs = 24 * 60 * 60 * 1000;
const missionSteps = { [urgentMission1]: "mission1", [urgentMission2]: "mission2" };

export function urgentMissionsStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(urgentMission1);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(urgentMissionsEvent, datedSettings(config).urgentMissions1000, nowMs,
    seasonMoment(now, null, urgentMissionsEvent.season).getTime());
  // A switched flag takes its calendar event with it.
  const skipped = new Set([...off, ...on]);
  if (skipped.has(urgentMission1)) skipped.add(urgentMission1CalendarEvent);
  if (skipped.has(urgentMission2)) skipped.add(urgentMission2CalendarEvent);
  return datedParts(windows, nowMs, urgentMissionsEvent.parts, skipped);
}

// The flags served now by the missions' dates (none outside them), for the quest login's event schedules.
export const urgentMissionsFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (urgentMissionsStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// How many whole days a mission has run, for its quests that unlock DaysFromEventStart: from its own step's start (on
// Season X's replay; the admin's own start in the custom mode), null before it or when nothing serves its flag. While the
// admin's switch serves the flag it is on for good, so every day has come.
export function urgentMissionDay(flag, now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn()) return null;
  const { off, on } = season4Overrides(changelist, config);
  if (off.includes(flag)) return null;
  if (on.includes(flag)) return Infinity;
  if (!urgentMissionsFlagsNow(now, changelist, config).includes(flag)) return null;
  const setting = datedSettings(config).urgentMissions1000;
  const own = urgentMissionsEvent.steps.find(({ id }) => id === missionSteps[flag]);
  const start = setting.mode === "custom"
    ? Date.parse(setting.schedule.find(({ step }) => step === own.id)?.startAt ?? "")
    : null;
  const days = start === null
    ? Math.floor((seasonMoment(now, null, urgentMissionsEvent.season).getTime() - own.start) / dayMs)
    : Math.floor((now.getTime() - start) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

// Season X's map. Athena_POI_Foundations (10.00's paks) places BP_CalendarDynamicPOISelect actors
// (Athena/Prototype/Blueprints/CalendarProps, new in 10.00): at BeginPlay on the server each watches the keys of its New
// map (calendar event names) with a FortAsyncAction_CalendarMultiEventWatcher, and when one is active it turns that key's
// level foundation on (SetDynamicFoundationEnabled) and its DefaultFoundation off; before the calendar it takes the first
// key GetCalendarEventInformation says is active. BP_CalendarDynamicPOI_VLB_Int (VLB_1 to VLB_4: the grey warehouse's
// Warehouse_S10 Int_b, _c, _d, _d) and _VLB_Ext (VLB_2, VLB_3: Ext_b) are Dusty Depot's lab, BP_CalendarDynamicPOISelect_2
// (RBWW: LF_Athena_POI_50x53_RBWW, Athena_POI_City_003, the Wild West town) with BP_CalenderDynamicPOI_DisableActors_2 is
// Tilted Town over Neo Tilted. The calendar serves each on the Fortnite Wiki's dates (events/datedflags.js
// riftZones1000), or the admin's times. It is the map, not an event, as the Block (events/block.js): served whatever the
// Seasonal Events switch and the event mode say, on 10.00's builds only. A match keeps the level its foundations took.
export const riftZonesEvent = datedEvent("riftZones1000");
const seasonXBuilds = [7658179, 7704164];

export function riftZonesStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!seasonXBuilds.includes(Number(changelist))) return [];
  const nowMs = now.getTime();
  const windows = datedWindows(riftZonesEvent, datedSettings(config).riftZones1000, nowMs,
    seasonMoment(now, null, riftZonesEvent.season).getTime());
  return datedParts(windows, nowMs, riftZonesEvent.parts);
}
