import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { blackMondayCalendarEvent, datedEvent, datedParts, datedSettings, datedWindows, mysteryCalendarEvent, oakCalendarEvent,
  overtime1040CalendarEvent, urgentMission1CalendarEvent, urgentMission2CalendarEvent, urgentMission3CalendarEvent, urgentMission4CalendarEvent,
  urgentMission5CalendarEvent, urgentMission6CalendarEvent, urgentMission7CalendarEvent, urgentMission8CalendarEvent, urgentMission9CalendarEvent,
  urgentMission10CalendarEvent, zoneWarsCalendarEvent } from "./datedflags.js";
import { activeEventFlags, currentEventsConfig, lteBlackMonday, lteS10Overtime, ltmZebraWallet, s10Mystery, s10Oak, seasonalEventsOn, urgentMission1,
  urgentMission2, urgentMission3, urgentMission4, urgentMission5, urgentMission6, urgentMission7, urgentMission8, urgentMission9,
  urgentMission10 } from "./events.js";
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
//
// 10.10 (CL-7955722) adds two more, Schedule_BR_S10_Daily_Week03 and _Week04 (QuestBundle_BR_S10_Daily_Week03 and _Week04,
// "The Leftovers" and "Junk Storm", EventFlag.Season10_UrgentMission_3 and _4 the same way, the Leftovers and Junk Storm
// loading screens at seven), and plays all four on its own dates (events/datedflags.js urgentMissions1010).
//
// 10.20 (CL-8456527) adds Schedule_BR_S10_Daily_Week05 and _Week06 (QuestBundle_BR_S10_Daily_Week05 and _Week06,
// "Catastrophic" and "The Return", EventFlag.Season10_UrgentMission_5 and _6, the Catastrophic and The Return loading
// screens at seven), and plays all six on its own dates (events/datedflags.js urgentMissions1020).
//
// 10.30 (CL-8569414) adds Schedule_BR_S10_Daily_Week07 (QuestBundle_BR_S10_Daily_Week07, "Summer Slurp",
// EventFlag.Season10_UrgentMission_7, the Summer Slurp loading screen at seven), and plays all seven on its own dates
// (events/datedflags.js urgentMissions1030).
//
// 10.31 (CL-8723043) adds Schedule_BR_S10_Daily_Week08 (QuestBundle_BR_S10_Daily_Week08, EventFlag.Season10_UrgentMission_8,
// the Gothic loading screen, LSID_172_S10Cumulative08, at three), and plays all eight on its own dates (events/datedflags.js
// urgentMissions1031).
//
// 10.40 (CL-9380822) adds Schedule_BR_S10_Daily_Week09 and _Week10 (QuestBundle_BR_S10_Daily_Week09 "Ready or not..." and
// _Week10 "Last Stop", EventFlag.Season10_UrgentMission_9 and _10, the Ready or not... and Last Stop loading screens,
// LSID_173_S10Cumulative09 and LSID_174_S10Cumulative10, at three), and plays all ten on its own dates (events/datedflags.js
// urgentMissions1040).
export const urgentMissionsEvent = datedEvent("urgentMissions1000");
export const urgentMissions1010Event = datedEvent("urgentMissions1010");
export const urgentMissions1020Event = datedEvent("urgentMissions1020");
export const urgentMissions1030Event = datedEvent("urgentMissions1030");
export const urgentMissions1031Event = datedEvent("urgentMissions1031");
export const urgentMissions1040Event = datedEvent("urgentMissions1040");
const urgentMissions1010Build = 7955722;
const urgentMissions1020Build = 8456527;
const urgentMissions1030Build = 8569414;
const urgentMissions1031Build = 8723043;
const urgentMissions1040Build = 9380822;
// The build's own Urgent Missions event (10.40's ten from its CL on, 10.31's eight, 10.30's seven, 10.20's six, 10.10's four,
// 10.00's two before).
export const urgentMissionsEventOf = (changelist = currentBuild()) => Number(changelist) >= urgentMissions1040Build ? urgentMissions1040Event
  : Number(changelist) >= urgentMissions1031Build ? urgentMissions1031Event
  : Number(changelist) >= urgentMissions1030Build ? urgentMissions1030Event
  : Number(changelist) >= urgentMissions1020Build ? urgentMissions1020Event
    : Number(changelist) >= urgentMissions1010Build ? urgentMissions1010Event : urgentMissionsEvent;
const dayMs = 24 * 60 * 60 * 1000;
const missionSteps = { [urgentMission1]: "mission1", [urgentMission2]: "mission2", [urgentMission3]: "mission3", [urgentMission4]: "mission4",
  [urgentMission5]: "mission5", [urgentMission6]: "mission6", [urgentMission7]: "mission7",
  [urgentMission8]: "mission8", [urgentMission9]: "mission9", [urgentMission10]: "mission10" };
const missionCalendarEvents = { [urgentMission1]: urgentMission1CalendarEvent, [urgentMission2]: urgentMission2CalendarEvent,
  [urgentMission3]: urgentMission3CalendarEvent, [urgentMission4]: urgentMission4CalendarEvent,
  [urgentMission5]: urgentMission5CalendarEvent, [urgentMission6]: urgentMission6CalendarEvent,
  [urgentMission7]: urgentMission7CalendarEvent, [urgentMission8]: urgentMission8CalendarEvent,
  [urgentMission9]: urgentMission9CalendarEvent, [urgentMission10]: urgentMission10CalendarEvent };

export function urgentMissionsStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(urgentMission1);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const event = urgentMissionsEventOf(changelist);
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime());
  // A switched flag takes its calendar event with it.
  const skipped = new Set([...off, ...on]);
  for (const [flag, calendarEvent] of Object.entries(missionCalendarEvents)) if (skipped.has(flag)) skipped.add(calendarEvent);
  return datedParts(windows, nowMs, event.parts, skipped);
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
  const event = urgentMissionsEventOf(changelist);
  const setting = datedSettings(config)[event.id];
  const own = event.steps.find(({ id }) => id === missionSteps[flag]);
  if (!own) return null;
  const start = setting.mode === "custom"
    ? Date.parse(setting.schedule.find(({ step }) => step === own.id)?.startAt ?? "")
    : null;
  const days = start === null
    ? Math.floor((seasonMoment(now, null, event.season).getTime() - own.start) / dayMs)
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
//
// 10.10 (CL-7955722): its Athena_POI_Foundations keeps the lab's two selects (VLB_1 to VLB_4) but has no Tilted Town select
// (no RBWW: Tilted Town is the map's own) and adds BP_CalendarDynamicPOISelect_0, Retail Row's Rift Zone (RBVA:
// LF_Athena_POI_25x28RBVA over Mega Mall's LF_Athena_POI_25x28_72), served on its own dates (events/datedflags.js
// riftZones1010).
//
// 10.20 (CL-8456527): its Athena_POI_Foundations keeps only the lab's two selects; LF_Athena_POI_25x28RBVA streams
// Athena_POI_REC_001_b itself (Retail Row is the map's own, as Tilted Town), and Pandora's Rift Zone at Paradise Palms'
// oasis has no calendar name either. The lab stays at its fourth stage (events/datedflags.js riftZones1020).
//
// 10.30 (CL-8569414): Warehouse_S10's Int_e and Ext_c are the map's own (no lab stage selects), and Moisty Palms' and Greasy
// Grove's Rift Zones have no calendar name either. Its one select, BP_CalendarDynamicPOI_VLB_Rkt, turns on
// Athena_Warehouse_001_5x9_Rkt_a (StartDisabled) for RKT_Final; no source dates it on 10.30 (🟡), so nothing serves it and
// 10.30 has no map event.
//
// 10.31 (CL-8723043): its Athena_POI_Foundations keeps 10.30's rocket select and adds BP_CalendarDynamicPOISelect_2 again,
// now Gotham City (Update v10.31: "a Rift Zone has turned Tilted Town into Gotham City!"): key RBBMS turns on
// LF_Athena_POI_50x53_RBBM over Tilted Town's LF_Athena_POI_50x53_RBWW, its DefaultFoundation. It is served on the Fortnite
// Wiki's dates (events/datedflags.js riftZones1031).
//
// The floating island (10.30 on): 10.30's, 10.31's and 10.40's Athena_POI_Foundations place BP_NewIslandScripting, which
// reads RBFI as its match gets ready and, while RBFI is active, puts Season 6's floating island (LF_Athena_StreamingTest16:
// Athena_POI_LakeIsland_004) along its spline as far as RBFI's window has run (TimeSpanRatio), so it moves a little each
// day over the event's days (events/datedflags.js floatingIsland). It is served with each build's map (riftZones1030,
// riftZones1031, riftZones1040).
//
// 10.40 (CL-9380822): its Athena_POI_Foundations has no Gotham City select (LF_Athena_POI_50x53_RBWW streams
// Athena_POI_City_BM_001 itself: Gotham City is the map's own, as Pandora's was), and two rocket selects:
// BP_CalendarDynamicPOI_VLB_Rkt (RKT_Final: LF_Athena_POI_5x9_VLB_Rkt, Athena_Warehouse_001_5x9_Rkt_a, StartDisabled), the
// finished rocket, served from the lap's first day to The End (riftZones1040), and _VLB_Rkt_Wrhs (RKT_WRHS_Final:
// LF_Athena_POI_5x9_VLB_Ext_fnl over _Ext_d), the open warehouse, served with The End's klaxons (events/theend.js).
export const riftZonesEvent = datedEvent("riftZones1000");
export const riftZones1010Event = datedEvent("riftZones1010");
export const riftZones1020Event = datedEvent("riftZones1020");
export const riftZones1030Event = datedEvent("riftZones1030");
export const riftZones1031Event = datedEvent("riftZones1031");
export const riftZones1040Event = datedEvent("riftZones1040");
const riftZonesEvents = { 7658179: riftZonesEvent, 7704164: riftZonesEvent, 7955722: riftZones1010Event, 8456527: riftZones1020Event,
  8569414: riftZones1030Event, 8723043: riftZones1031Event, 9380822: riftZones1040Event };

export function riftZonesStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = riftZonesEvents[Number(changelist)];
  if (!event) return [];
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime());
  return datedParts(windows, nowMs, event.parts);
}

// Fortnite X Mayhem's Welcome to Pandora challenges (10.20, CL-8456527). Update v10.20: "Fortnite X Mayhem ... check out a
// Rift Zone based on Pandora. This collab also includes themed Challenges with free rewards"; the Fortnite Wiki's Welcome to
// Pandora Challenges, "available from August 27th 2019 to September 10th 2019". 10.20's paks have
// Athena/Items/ChallengeBundleSchedules/Season10/Season10_Schedule_Event_Oak (ChallengeCategory.Event, EventName
// EventFlag.S10_Oak, CalendarEventName CalendarEvent_Season10_Oak), whose one bundle, QuestBundle_Event_Oak, gives its six
// challenges with it (Cash, eliminations, chests and shields in Pandora, Claptrap's eye, Vault Symbols); all six for the
// Mayhem wrap (Wrap_132_BarbequeLarry), the challenges' own rewards the Psycho and Crunk Bunny sprays and the Vault banner.
// The schedule is given at the quest login while its flag is served (profiles/athena.js settleEventSchedules), and the
// calendar serves the flag on its dates (events/datedflags.js pandora1020), the admin's times, or off; its switch serves
// it always or never (events/season4flags.js). 10.30's (CL-8569414), 10.31's (CL-8723043) and 10.40's (CL-9380822) paks keep
// the schedule and its flags, so they play it on the same dates.
export const pandora1020Event = datedEvent("pandora1020");
export const pandora1020Build = 8456527;

export function pandora1020States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(s10Oak);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(pandora1020Event, datedSettings(config).pandora1020, nowMs,
    seasonMoment(now, null, pandora1020Event.season).getTime());
  const skipped = new Set([...off, ...on]);
  if (skipped.has(s10Oak)) skipped.add(oakCalendarEvent);
  return datedParts(windows, nowMs, pandora1020Event.parts, skipped);
}

// The flags served now by their dates (none outside them), for the quest login's event schedules.
export const pandora1020FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (pandora1020States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// A Meteoric Rise (10.30, CL-8569414), Season X's Mystery Mission. The Fortnite Wiki's A Meteoric Rise Missions: "available
// from September 14th 2019 to October 13th 2019 for all Battle Pass owners", rewarding the Star Surge back bling and The
// Scientist outfit. 10.30's paks have Athena/Items/ChallengeBundleSchedules/Season10/Season10_Schedule_MysteryMission
// (ChallengeCategory.Mission, EventName EventFlag.S10_Mystery, CalendarEventName CalendarEvent_Season10_Mystery), whose one
// bundle, MissionBundle_S10_Mystery, gives three of its seven quests with it and each other one challenge later; its steps
// pay Battle Stars, BID_359_MeteorManRemix at four and CID_540_Athena_Commando_M_MeteorManRemix with
// Token:athena_s10_mystery at seven. AthenaSeason10's Battle Pass rewards don't name the schedule, so the quest login gives
// it while its flag is served and the account has the Battle Pass (profiles/athena.js settleEventSchedules); the calendar
// serves the flag on its dates (events/datedflags.js mystery1030), the admin's times, or off; its switch serves it always
// or never (events/season4flags.js). 10.31 (CL-8723043) keeps it, its quests now marked bRequiresBattlePass, on the same
// dates, and 10.40 (CL-9380822) too.
export const mystery1030Event = datedEvent("mystery1030");
export const mysterySchedule = "season10_schedule_mysterymission";

export function mystery1030States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(s10Mystery);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(mystery1030Event, datedSettings(config).mystery1030, nowMs,
    seasonMoment(now, null, mystery1030Event.season).getTime());
  const skipped = new Set([...off, ...on]);
  if (skipped.has(s10Mystery)) skipped.add(mysteryCalendarEvent);
  return datedParts(windows, nowMs, mystery1030Event.parts, skipped);
}

export const mystery1030FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (mystery1030States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// Fortnite X Batman's Welcome to Gotham City Challenges (10.31, CL-8723043). Update v10.31: "As part of the Fortnite X Batman
// crossover, a Rift Zone has turned Tilted Town into Gotham City!"; the Fortnite Wiki's Welcome to Gotham City Challenges,
// "available from September 21st 2019". 10.31's paks have Athena/Items/ChallengeBundleSchedules/Season10/
// Season10_Schedule_Event_BlackMonday (ChallengeCategory.Event, EventName EventFlag.LTE_BlackMonday, CalendarEventName
// CalendarEvent_Season10_BlackMonday, CleanUpOnBundleCompletion), whose one bundle, QuestBundle_Event_BlackMonday, gives its
// six challenges with it (Athena/Items/Quests/LTE/BlackMonday: Explosive Batarang damage, Bat Signals, the Batman Grapnel
// Gun, Joker gas canisters...); LSID_178_BlackMonday at two, BannerToken_005_BlackMonday with SPID_159_BlackMonday01 at four,
// Glider_ID_177_BlackMondayFemale (the Catwing) at all six. The schedule is given at the quest login while its flag is served
// (profiles/athena.js settleEventSchedules), and the calendar serves the flag on its dates (events/datedflags.js
// blackMonday1031), the admin's times, or off; its switch serves it always or never (events/season4flags.js). 10.40's
// (CL-9380822) paks keep the schedule (no longer CleanUpOnBundleCompletion) and its flags, so it plays them on the same dates.
export const blackMonday1031Event = datedEvent("blackMonday1031");

export function blackMonday1031States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(lteBlackMonday);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(blackMonday1031Event, datedSettings(config).blackMonday1031, nowMs,
    seasonMoment(now, null, blackMonday1031Event.season).getTime());
  const skipped = new Set([...off, ...on]);
  if (skipped.has(lteBlackMonday)) skipped.add(blackMondayCalendarEvent);
  return datedParts(windows, nowMs, blackMonday1031Event.parts, skipped);
}

export const blackMonday1031FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (blackMonday1031States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// The Batman Grapnel Gun and Explosive Batarang in the loot while those challenges run (PongooDev/CoreV2#1209). Update v10.31
// (18 September 2019) has them in floor loot, chests, supply drops and llamas, for an event that began on the 21st, so a hotfix
// is taken to have set them. Epic's names the rows, but 10.31's and 10.40's tables weren't read, and 13.00's row numbers (.41/.45,
// .51/.55, .39/.41), served first, were reported not to bring them in. So the gameserver gets each list and item, and Core finds the row by
// its item in the build's own table (UFortHotfixManager, [HotfixedLootWeights], services/fortnite/cloudstorage.js). The item is a
// part of its definition's name without underscores (13.00's WID_Athena_BadgerBangsNew and WID_Badger_Grape_VR). 🟡 Epic's weights
// aren't kept anywhere: this is 11.20's Harpoon Gun's in the same lists. 13.00 has no llama row for them.
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const batmanItemLists = ["AthenaConsumables", "AthenaHighConsumables", "AthenaSupplyDropConsumables"];
const batmanItems = ["BadgerBangs", "BadgerGrape"];
const batmanItemWeight = 0.3;
export function blackMondayLootWeights(changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) {
  if (!onBuild(season4Flag(lteBlackMonday), changelist)) return [];
  // By the schedule, or the flag's switch or the Custom event mode's list, as the lobby's backgrounds (services/content/pages.js).
  const served = [...blackMonday1031FlagsNow(now, changelist, config), ...activeEventFlags(changelist)]
    .some((flag) => flag.toLowerCase() === lteBlackMonday.toLowerCase());
  return served ? batmanItemLists.flatMap((list) => batmanItems.map((item) => ({ table: lootPackages, list: `WorldList.${list}`, item, weight: batmanItemWeight })))
    : [];
}

// A dated challenge schedule's calendar states (the flag and its schedule's calendar event, on its dates, the admin's times,
// or off; the flag's switch serves it always or never and takes the calendar event with it).
function scheduleStates(event, flag, calendarEvent, now, changelist, config) {
  const entry = season4Flag(flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime());
  const skipped = new Set([...off, ...on]);
  if (skipped.has(flag)) skipped.add(calendarEvent);
  return datedParts(windows, nowMs, event.parts, skipped);
}

// Season X's Out of Time Challenges (10.40, CL-9380822). The Fortnite Wiki's Out of Time Challenges, "available from October
// 8th 2019 to October 13th 2019", "extra styles for Season X Battle Pass Outfits and the Season X Loading Screen"; Epic's
// tweet of 8 October: "The Season X Overtime Challenges have begun. Complete objectives to earn new Styles for Battle Pass
// Outfits, a Back Bling, and a Loading Screen." 10.40's paks have Athena/Items/ChallengeBundleSchedules/Season10/
// Season10_OT_Schedule (ChallengeCategory.Event, CalendarEventName CalendarEvent_Season10_Overtime), whose one bundle,
// QuestBundle_S10_OT ("Out Of Time", CalendarEventTag EventFlag.LTE_S10_Overtime), gives five quests with it and four more
// DaysFromEventStart 1 and 2: the Battle Pass tiers 47, 70 and 87 (each RequiresBattlePass, Y0ND3R's, Sparkle Supreme's and
// Eternal Voyager's styles after it), the Visitor recordings (Quest_BR_S10_NightNight_Interact, _02 and _03, six
// LifeTape consoles), damage, outlast and chests; all six of the shown ones for LSID_179_SXKey. Its hidden token
// (Token:Athena_S10Overtime_Challenge_Token) leaves at the season's end (AthenaSeason10's RemovedAtSeasonEnd). The schedule
// is given at the quest login while its flag is served (profiles/athena.js settleEventSchedules), the later quests on their
// days (events/fourteendays.js eventDaysOf), and the calendar serves the flag on its dates (events/datedflags.js
// overtime1040), the admin's times, or off.
export const overtime1040Event = datedEvent("overtime1040");

export const overtime1040States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  scheduleStates(overtime1040Event, lteS10Overtime, overtime1040CalendarEvent, now, changelist, config);

export const overtime1040FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (overtime1040States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// How many whole days Out of Time has run, for its quests that unlock DaysFromEventStart: from its own start on Season X's
// replay (the admin's own start in the custom mode), null while its flag isn't served; Infinity while its switch serves it.
export function overtime1040Day(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(lteS10Overtime);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn()) return null;
  const { off, on } = season4Overrides(changelist, config);
  if (off.includes(lteS10Overtime)) return null;
  if (on.includes(lteS10Overtime)) return Infinity;
  if (!overtime1040FlagsNow(now, changelist, config).includes(lteS10Overtime)) return null;
  const setting = datedSettings(config).overtime1040;
  const [own] = overtime1040Event.steps;
  const start = setting.mode === "custom" ? Date.parse(setting.schedule.find(({ step }) => step === own.id)?.startAt ?? "") : null;
  const days = start === null
    ? Math.floor((seasonMoment(now, null, overtime1040Event.season).getTime() - own.start) / dayMs)
    : Math.floor((now.getTime() - start) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

// The Zone Wars Challenges (10.40, CL-9380822). Update v10.40: "The #FortniteZoneWars battle is on ... Play the most popular
// Zone Wars games created by the community as LTMs"; Epic's tweet: "The free set of Zone Wars challenges now unlock
// September 27 at 8:00am ET!"; the Fortnite Wiki's Zone Wars Challenges, "available from September 26th 2019 to October 6th
// 2019". 10.40's paks have Athena/Items/ChallengeBundleSchedules/Styles/BundleSchedule_Event_ZebraWallet (ChallengeCategory.
// Event, EventName EventFlag.LTM_ZebraWallet, CalendarEventName CalendarEvent_Season10_ZebraWallet), whose one bundle,
// QuestBundle_Event_ZebraWallet, gives its six challenges with it (Zone Wars matches, eliminations, assault rifle and
// shotgun damage, healing, building, all in Playlist_Creative_ZebraWallet_*); the Starcrest Shift back bling
// (BID_278_VigilanteBoard) at all six and its VTID_351 style. The schedule is given at the quest login while its flag is
// served, and the calendar serves the flag on its dates (events/datedflags.js zoneWars1040), the admin's times, or off.
// The Zone Wars LTMs themselves load the creators' islands (events/ltms.js), so they aren't served.
export const zoneWars1040Event = datedEvent("zoneWars1040");

export const zoneWars1040States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  scheduleStates(zoneWars1040Event, ltmZebraWallet, zoneWarsCalendarEvent, now, changelist, config);

export const zoneWars1040FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (zoneWars1040States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);
