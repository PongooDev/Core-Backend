import { anniversary2018BR, blockLanded, blockRiskyReels, blockSlab, cubeDestination, cubeLake, cubeLightning, cubeMoveTo, cubeMoveToLake,
  cubeRune, cubeStartMove, cubeTurnOn, distantFogApproach, distantFogApproach630, distantFogOverlap, distantFogOverlap630, eventsActiveUntil, fortnitemaresDecor621, holidayDecor710, holidayDecorProps710,
  festivusCountdown, festivusLevel, festivusShow, iceKingClock, iceKingCountdown, iceKingCountdownCheck, iceKingIceLegion, iceKingLeadUp, iceKingLoadLevel, iceKingLoadSequence, iceKingStorm, iceKingStormPast,
  iceKingVisible, iceKingWarning, iceStormSnowMelt, islandCrack, islandDrain, islandMoveTo, islandPoi, islandRune, ltm14DaysOfFortnite, ltmHeist, lteFestivus, ltm14DaysOfSummer,
  lteBootyBay, lteS7Overtime, lteS8ExtraCredit, ltmAshton, ltmGoose, ltmHighStakes, ltmMash, ltmVigilante, ltmWax, ltmWinterDeimos, riftCorrupt, s8Burnt, s8Cracked, s8Cracks, s8Heat, s8Tremors, tomatoRiftEvent, tomatoRiftTell, unvaultingAfter, unvaultingCountdown, unvaultingEvent,
  unvaultingDay, jetpackFlag, unvaultingLevel, unvaultingRune, unvaultingRuneWarmup, lteS9Overtime, anniversary2019BR, birthdayBattleBus2nd, anniversary2020BR, fortnitemares2020BR, birthdayBattleBus3rd, starkBattleBus, starkBattleBus3,
  finalShowdownAfter, finalShowdownCountdown, finalShowdownEvent, finalShowdownLeadUp, finalShowdownLevel, urgentMission1, urgentMission2, urgentMission3, urgentMission4,
  urgentMission5, urgentMission6, urgentMission7, urgentMission8, urgentMission9, urgentMission10, s10Oak, s10Mystery, lteBlackMonday, lteS10Overtime,
  halloween2019, lteFortnitemares2019, ltmHyena, ltmZebraWallet, theEndEvent, theEndKlaxons, theEndLeadUp, theEndLevel, theEndRocket, starWarsShip, galileoRisky, galileoPosters,
  galileoRiskyReels, galileoEventStage, galileoCrashes, lteGalileo, lteGalileoFeats, galileoLeadUp, galileoShow,
  lteWinterfest, winterfestTree, holidayDeco, lteWinterfest2019, winterfestHolidayDecor1131, ltmSourdropper, lteOro, lteSpyGames,
  jerkyLevel, jerkyCountdown, jerkyShow, jerkyEvent, lteJerkyChallenges, lteStormTheAgency, fritterLevel, fritterCountdown, fritterHold,
  fritterEvent, agencySwapAfterDevice, lobbyCablePhase, lobbyDeviceStages, lobbyDeviceAftermath, lobbyCountdown, waterStormAfterDevice } from "./events.js";

// 7.10's 14 Days of Fortnite challenge bundle's CalendarEventName (QuestBundle_14DaysOfFortnite).
export const fourteenDaysCalendarEvent = "CalendarEvent_Season7_14DaysOfFortnite";
// 7.20's Ice Storm Challenges bundle's (QuestBundle_WinterDeimos).
export const iceStormCalendarEvent = "CalendarEvent_Season7_WinterDeimos";
// 7.30's Showtime Challenges bundle's (QuestBundle_Festivus, and Schedule_Festivus's).
export const showtimeCalendarEvent = "CalendarEvent_Season7_Festivus";
// 7.40's Overtime Challenges bundle's (QuestBundle_S7_Overtime, and Season7_OT_Schedule's).
export const overtimeCalendarEvent = "CalendarEvent_Season7_OverTime";
// 8.20's Schedule_LTM_Heist_V2 names its calendar event beside its flag (CalendarEventName).
export const highStakes2019CalendarEvent = "CalendarEvent_Season8_HighStakes";
// 8.30's Schedule_PirateParty (the Buccaneer's Bounty Challenges) the same way.
export const buccaneersBountyCalendarEvent = "CalendarEvent_Season8_BootyBay";
// 8.40's Schedule_LTM_Goose (the Air Royale Challenges) the same way.
export const airRoyaleCalendarEvent = "CalendarEvent_Season8_AirRoyale";
// 8.50's Schedule_LTM_Ashton (the Endgame Challenges) the same way.
export const endgameCalendarEvent = "CalendarEvent_Season8_Ashton";
// 8.51's Season8_ExtraCredit_Schedule (the Season 8 Overtime Challenges) the same way, its bundle's flag beside it.
export const extraCreditCalendarEvent = "CalendarEvent_Season8_ExtraCredit";
// 9.01's Schedule_LTM_Wax (the Wick's Bounty Challenges) the same way.
export const wicksBountyCalendarEvent = "CalendarEvent_Season9_Wax";
// 9.10's BundleSchedule_Event_VigilanteBoard (the Downtown Drop Challenges) the same way.
export const downtownDropCalendarEvent = "CalendarEvent_Season9_Vigilante";
// 9.21's Schedule_LTM_Mash (the Horde Rush Challenges) the same way.
export const hordeRushCalendarEvent = "CalendarEvent_Season9_Mash";
// 9.30's Schedule_14DaysOfSummer (the 14 Days of Summer Challenges) the same way.
export const fourteenDaysSummerCalendarEvent = "CalendarEvent_Season9_14DaysOfSummer";
// 9.30's huge rubber ducky (Quest_BR_FDS_Visit_DuckyBeachballUmbrella_SingleMatch's touch_fds_giant_rubber_ducky): the river's
// terrain levels (Sublevel_X0Y2 to X3Y2) place fifteen BP_CalendarProps, each spawning one Prop_FDS_BigDucky at its own
// spot once the playlist is ready if UFortKismetLibrary::GetCalendarEventInformation finds its EventName active: fourteen
// name EventFlag.Unvaulting.Day1 to Day14, the fifteenth (Sublevel_X3Y2's BP_CalendarProps20) this event, which nothing
// else in the build names. 🟡 Epic's calendar must have served it once the fourteen days were over, so the duck stayed for
// the challenge until the event's end (PongooDev/CoreV2#976).
export const fourteenDaysSummerFinalDuck = "14DoSFinalDuckSpot";
// 9.41's Season9_OT_Schedule (the Season 9 Overtime Challenges) the same way, its bundle's flag beside it.
export const overtime941CalendarEvent = "CalendarEvent_Season9_Overtime";
// 9.41's Schedule_Birthday2019_BR (the 2nd Birthday Challenges) the same way.
export const birthday941CalendarEvent = "CalendarEvent_Anniversary2019_BR";
// 14.20's Schedule_Birthday2020_BR (the 3rd Birthday Challenges) the same way.
export const birthday1420CalendarEvent = "CalendarEvent_Anniversary2020_BR";
// 14.40's Season14_Schedule_Event_Fortnightmares (Fortnitemares: Midas' Revenge) the same way.
export const midasRevengeCalendarEvent = "CalendarEvent_Season14_Fortnitemares2020";
// 15.10's Operation: Snowdown, Wakanda Forever and The Spy Within (events/snowdown.js) the same way: Season15_Schedule_Event_<name>.
export const operationSnowdownFlag = "EventFlag.Event_OperationSnowdown";
const wakandaForeverFlag = "EventFlag.Event_PlumRetro";
export const hiddenRoleFlag = "EventFlag.Event_HiddenRole";
export const hiddenRoleCalendarEvent = "CalendarEvent_Season15_HiddenRole";
// 14.40's Apollo_POI_Camp_002 (Camp Cod): BP_CalendarDynamicPOIMultiple_YORK has the barn with the Ghostbusters' covered car in place of its own during it.
export const ghostbustersCarEvent = "YRK1";
// The event its cakes' BP_CalendarProps_BDay_* ask for.
export const birthdayCakesEvent = "BE01";
// 10.00's Urgent Missions' schedules (Schedule_BR_S10_Daily_Week01 and _Week02) the same way, each its bundle's flag beside it.
export const urgentMission1CalendarEvent = "CalendarEvent_Season10_UrgentMission_1";
export const urgentMission2CalendarEvent = "CalendarEvent_Season10_UrgentMission_2";
// 10.10's (Schedule_BR_S10_Daily_Week03 and _Week04) the same way.
export const urgentMission3CalendarEvent = "CalendarEvent_Season10_UrgentMission_3";
export const urgentMission4CalendarEvent = "CalendarEvent_Season10_UrgentMission_4";
// 10.20's (Schedule_BR_S10_Daily_Week05 and _Week06) the same way.
export const urgentMission5CalendarEvent = "CalendarEvent_Season10_UrgentMission_5";
export const urgentMission6CalendarEvent = "CalendarEvent_Season10_UrgentMission_6";
// 10.20's Season10_Schedule_Event_Oak (the Welcome to Pandora Challenges) the same way.
export const oakCalendarEvent = "CalendarEvent_Season10_Oak";
// 10.30's (Schedule_BR_S10_Daily_Week07) and Season10_Schedule_MysteryMission (A Meteoric Rise) the same way.
export const urgentMission7CalendarEvent = "CalendarEvent_Season10_UrgentMission_7";
export const mysteryCalendarEvent = "CalendarEvent_Season10_Mystery";
// 10.31's (Schedule_BR_S10_Daily_Week08) and Season10_Schedule_Event_BlackMonday (the Welcome to Gotham City Challenges)
// the same way.
export const urgentMission8CalendarEvent = "CalendarEvent_Season10_UrgentMission_8";
export const blackMondayCalendarEvent = "CalendarEvent_Season10_BlackMonday";
// 10.40's (Schedule_BR_S10_Daily_Week09 and _Week10), Season10_OT_Schedule (Out of Time) and BundleSchedule_Event_ZebraWallet
// (the Zone Wars Challenges) the same way.
export const urgentMission9CalendarEvent = "CalendarEvent_Season10_UrgentMission_9";
export const urgentMission10CalendarEvent = "CalendarEvent_Season10_UrgentMission_10";
export const overtime1040CalendarEvent = "CalendarEvent_Season10_Overtime";
export const zoneWarsCalendarEvent = "CalendarEvent_Season10_ZebraWallet";
// 11.10's: Season11_Schedule_Event_Fortnitemares' and BundleSchedule_Event_Hyena's CalendarEventName (events/fortnitemares2019.js).
export const fortnitemares2019CalendarEvent = "CalendarEvent_Season11_Fortnitemares2019";
export const creativeCurseCalendarEvent = "CalendarEvent_Season11_Hyena";
// 11.30's: Season11_Schedule_Event_Galileo's and _Galileo_Feats' CalendarEventName (events/galileo2019.js).
export const galileoCalendarEvent = "CalendarEvent_Season11_Galileo";
export const galileoFeatsCalendarEvent = "CalendarEvent_Season11_Galileo_Feats";
// 11.31's: the Winterfest graph's and Season11_Schedule_Event_Winterfest's CalendarEventName (events/winterfest2019.js).
export const winterfestCalendarEvent = "CalendarEvent_Season11_WinterFest";
export const winterfest2019CalendarEvent = "CalendarEvent_Season11_Winterfest2019";
// 11.50's: BundleSchedule_Event_Sourdropper's CalendarEventName (events/loveandwar.js).
export const sourdropperCalendarEvent = "CalendarEvent_Season11_Sourdropper";
// 12.21's: Schedule_LTM_S12_SpyGames' and Season12_Schedule_Event_Oro's CalendarEventName (events/spygames.js, events/oro.js).
export const spyGamesCalendarEvent = "CalendarEvent_Season12_SpyGames";
export const oroCalendarEvent = "CalendarEvent_Season12_Oro";
// 12.41's: Season12_Jerky_Schedule's CalendarEventName (events/astronomical.js).
export const jerkyChallengesCalendarEvent = "CalendarEvent_Season12_JerkyChallenges";
// 12.60's: Season12_Schedule_Event_StormTheAgency's CalendarEventName (events/stormtheagency.js).
export const stormTheAgencyCalendarEvent = "CalendarEvent_Season12_StormTheAgency";
// 13.00's flood (events/floodwater.js): the calendar names Apollo_WaterSetup's CheckCalendarWaterLevel asks for, WL6 to WL0, one a
// water level, and WL7, the highest, which floodwater.js serves while none of those is on.
export const waterLevelEvent = (level) => `WL${level}`;
// 13.00's Giant Whirlpool (events/whirlpool.js): the calendar name Apollo_POI_Foundations' Apollo_WaterSetup_Foundations asks for
// (GetCalendarEventInformation) before it turns on LF_Whirlpool, the plot that streams Apollo_POI_Whirlpool.
export const giantWhirlpoolEvent = "WHPL1";
// 13.40's lead-up to Nexus War (events/nexuswar.js): the calendar names Apollo_POI_Foundations' BP_HighTower_Crack (the rift in the sky)
// and BP_CalendarDynamicPOISelect_2 (the Bifrost's marks) watch.
export const skyRiftEvent = "TR1";
export const bifrostMarkEvent = "SM1";
// 14.00's Marvel landmarks and the rifts beside them (events/nexuswar.js), 0 to 3.
export const landmarkEvent = (index) => `LS${index}`;
export const landmarkRiftEvent = (index) => `RLS${index}`;
// 14.00's Stark rift beacons around Frenzy Farm, stages 0 to 3, and 14.00's and 14.10's Galactus in the sky, coming closer and close (events/nexuswar.js).
export const starkBeaconEvent = (stage) => `HSS${stage}`;
export const galactusEvent = "SPJ01";
export const galactusCloseEvent = "SPJ02";
// 14.10's whiteboards in Stark Industries' workshop, the first ones and the Battle Bus's (events/nexuswar.js).
export const starkWhiteboardEvent = (number) => `SL_0${number}`;
// 9.30's map (events/season9map.js): the calendar names its Athena_POI_Foundations' calendar actors read. TOB01
// (BP_CalendarDynamicPOISelect4_2) puts Pressure Plant's construction site (LF_Athena_POI_15x18_5,
// Athena_POI_VolcanoConstruction_001) over the crater (LF_Athena_POI_15x23, Athena_POI_VolcanoCrater_001, its
// DefaultFoundation); TOB0 to TOB8 (BP_CalendarDynamicPOIProgressive's Events) are the mech's stages there; STP
// (BP_CalendarDynamicPOISelect3_2) Mega Mall's Upside Down portals (LF_Athena_POI_15x24_ST, Athena_POI_Mall_001_ST).
export const pressurePlantSite = "TOB01";
export const pressurePlantStage = (stage) => `TOB${stage}`;
export const megaMallPortals = "STP";
// 10.00's map (events/seasonx.js): the calendar names Athena_POI_Foundations' BP_CalendarDynamicPOISelect actors watch,
// Dusty Depot's lab (BP_CalendarDynamicPOI_VLB_Int: VLB_1 to VLB_4; _VLB_Ext: VLB_2 and VLB_3) and Tilted Town
// (BP_CalendarDynamicPOISelect_2 and BP_CalenderDynamicPOI_DisableActors_2: RBWW).
export const dustyDepotLab = (stage) => `VLB_${stage}`;
export const tiltedTown = "RBWW";
// 10.10's Retail Row Rift Zone (BP_CalendarDynamicPOISelect_0: RBVA, LF_Athena_POI_25x28RBVA over Mega Mall's
// LF_Athena_POI_25x28_72).
export const retailRow = "RBVA";
// 10.31's Gotham City Rift Zone (BP_CalendarDynamicPOISelect_2: RBBMS, LF_Athena_POI_50x53_RBBM over Tilted Town's
// LF_Athena_POI_50x53_RBWW).
export const gothamCity = "RBBMS";
// The floating island's return (10.30 on): Athena_POI_Foundations' BP_NewIslandScripting (Athena/Prototype/Blueprints/Island)
// reads RBFI when its match is ready (GetCalendarEventInformation, not a watcher) and, while it is active, puts the island
// (LF_Athena_StreamingTest16: Athena_POI_LakeIsland_004, StartDisabled) along its spline at the event's TimeSpanRatio and
// turns it on; without RBFI the island stays off.
export const floatingIsland = "RBFI";

// Season 5's small dated event-flag events, step by step, and the admin's own times for them (Core-Backend #311): 5.21's
// Tomato Town rift (events/tomatorift.js), 5.30's Cube (events/cube.js; 5.40's and 5.41's too) and 5.40's High Stakes
// (events/highstakes.js; 5.41's paks keep it); and Season 6's floating island (6.00 to 6.20, events/island.js), 6.21's
// Butterfly (events/butterfly.js) and 6.30's snowstorm and 6.31's iceberg (events/distantfog.js), on Season 6's replay;
// and The Block of 7.00 and 7.10 (events/block.js) on Season 7's (an event's `season`, 5 without one). Each step is one
// or more calendar events served from its start to its end (null: on to the replay's end, or, on the admin's own times, for good). The events config's
// datedFlags.<event> picks the times:
// - "dates": Epic's dates on its season's replay (store/itemshop.js seasonMoment), lap by lap (the default);
// - "custom": the admin's own times [{step, startAt, endAt}] (ISO; endAt null: stays on), which stay, as the custom rift
//   times of events/season4flags.js do; a step without times isn't served;
// - "off": none of its steps (the flags still switch by hand, events/season4flags.js);
// - "build" (the Birthday Challenges only, its default): as the build serves the flag by itself (events/events.js: 5.10
//   always, counting down to 7 August on the replay, events/birthday2018.js; 5.21 never).
// The Butterfly is off by default, as the rocket's launch waits for its time (events/rocketlaunch.js): 6.21 then serves
// POI0 by itself and the rest by the switches.
// The Battle Royale event challenges (Core-Backend #316) are two of them: 5.10's Birthday Challenges and 5.40's High
// Stakes Challenges (an event's `challenges`, its ChallengeBundleSchedule), given at the quest login while their flag is
// served (profiles/athena.js settleEventSchedules) and counting down to its activeUntil; the admin panel shows them apart.
// 4.5's rifts have their own times already (events/season4flags.js's oddities schedule) and the rocket its launch time
// (events/rocketlaunch.js).
export const season5FirstDay = Date.parse("2018-07-12T00:00:00.000Z");
export const season5EndDay = Date.parse("2018-09-27T00:00:00.000Z");
// Season 6's replay: its 70 days, 27 September to 5 December 2018 (store/itemshop-season6.json).
export const season6FirstDay = Date.parse("2018-09-27T00:00:00.000Z");
export const season6EndDay = Date.parse("2018-12-06T00:00:00.000Z");
// Season 7's replay: its 84 days, 6 December 2018 to 27 February 2019 (store/itemshop-season7.json). Its dated map events
// are The Block's (events/block.js); its Polar Peak thaw and Prisoner are later updates', its Ice Storm 7.20's.
export const season7FirstDay = Date.parse("2018-12-06T00:00:00.000Z");
export const season7EndDay = Date.parse("2019-02-28T00:00:00.000Z");
// Season 8's replay: its 70 days, 28 February to 8 May 2019 (store/itemshop-season8.json). Its dated map event is 8.00's
// Block (events/block.js).
export const season8FirstDay = Date.parse("2019-02-28T00:00:00.000Z");
export const season8EndDay = Date.parse("2019-05-09T00:00:00.000Z");
// Season 9's replay: its 84 days, 9 May to 31 July 2019 (store/itemshop-season9.json; Season 10 began 1 August).
export const season9FirstDay = Date.parse("2019-05-09T00:00:00.000Z");
export const season9EndDay = Date.parse("2019-08-01T00:00:00.000Z");
// Season X's replay: its 73 days, 1 August to 12 October 2019 (store/itemshop-season10.json; The End on 13 October).
export const season10FirstDay = Date.parse("2019-08-01T00:00:00.000Z");
export const season10EndDay = Date.parse("2019-10-13T00:00:00.000Z");
// Chapter 2 Season 1's replay: its 128 days, 15 October 2019 to 19 February 2020 (store/itemshop-season11.json).
export const season11FirstDay = Date.parse("2019-10-15T00:00:00.000Z");
export const season11EndDay = Date.parse("2020-02-20T00:00:00.000Z");
// Chapter 2 Season 2's replay: its 118 days, 20 February to 16 June 2020 (store/itemshop-season12.json; Chapter 2 Season 3 began
// 17 June).
export const season12FirstDay = Date.parse("2020-02-20T00:00:00.000Z");
export const season12EndDay = Date.parse("2020-06-17T00:00:00.000Z");
// Chapter 2 Season 3's replay: its 71 days, 17 June to 26 August 2020 (store/itemshop-season13.json; Chapter 2 Season 4 began
// 27 August).
export const season13FirstDay = Date.parse("2020-06-17T00:00:00.000Z");
export const season13EndDay = Date.parse("2020-08-27T00:00:00.000Z");
// Chapter 2 Season 4's replay: its 97 days, 27 August to 1 December 2020 (Chapter 2 Season 5 began 2 December).
export const season14FirstDay = Date.parse("2020-08-27T00:00:00.000Z");
export const season14EndDay = Date.parse("2020-12-02T00:00:00.000Z");
// Chapter 2 Season 5's replay: its 104 days, 2 December 2020 to 15 March 2021 (Chapter 2 Season 6 began 16 March).
export const season15FirstDay = Date.parse("2020-12-02T00:00:00.000Z");
export const season15EndDay = Date.parse("2021-03-16T00:00:00.000Z");
// Chapter 2 Season 6's replay: its 84 days, 16 March to 7 June 2021 (Chapter 2 Season 7 began 8 June).
export const season16FirstDay = Date.parse("2021-03-16T00:00:00.000Z");
export const season16EndDay = Date.parse("2021-06-08T00:00:00.000Z");
const legendaryWeekMs = 7 * 24 * 60 * 60 * 1000;
const legendaryQuestsAt = Date.parse("2020-12-03T00:00:00.000Z");
// 16.10's events (events/update1610.js). The last two are Core's own names: the build has none.
export const spireQuestsFlag = "EventFlag.Event_Spire_Challenges";
export const springBreakoutFlag = "SpringBreakout2021";
export const movingCirclesFlag = "MovingStormCircles2021";
// 16.20's hotfix of 15 April 2021 (events/update1620.js), Core's own name.
export const weaponHotfixFlag = "WeaponHotfix20210415";
// 16.30's hotfixes of 3 and 6 May 2021 (events/update1630.js), Core's own names.
export const mayHotfixFlag = "LootHotfix20210503";
export const wildWeek1Flag = "WildWeek20210506";
// 16.40's of 13 May (events/update1640.js), Core's own name too, and its schedule's own (Schedule_LTM_Daybreak's CalendarEventTag and CalendarEventName).
export const wildWeek2Flag = "WildWeek20210513";
export const impossibleEscapeFlag = "EventFlag.LTM_Daybreak";
export const impossibleEscapeCalendarEvent = "CalendarEvent_Season16_Daybreak";
const season16LegendaryQuestsAt = Date.parse("2021-03-18T00:00:00.000Z");
// Season 15's portals to the hunters' worlds (events/hunterportals.js): each one's two calendar names, its place, and the day it was first seen, by the
// Fortnite Wiki's map log of the season. 🟡 The hours are Core's, and so is that a portal takes a day to open; the log has them all closed with the season.
const hunterPortals = {
  wombat: ["WPICK", "The Walking Dead", "north of Weeping Woods", "2020-12-12T14:00:00.000Z"],
  cherry: ["CPICK", "Captain Marvel", "west of Misty Meadows", "2020-12-19T14:00:00.000Z"],
  nightmare: ["NPICK", "Predator", "by Stealthy Stronghold", "2021-01-19T14:00:00.000Z"],
  typhoon: ["TPICK", "Terminator", "at Steamy Stacks", "2021-01-20T14:00:00.000Z"],
  // Its class has the Predator's names, the one on the island its own.
  mainframe: ["MPICK", "Tron", "north of Lake Canoe", "2021-02-10T14:00:00.000Z"],
  skirmish: ["SKPICK", "Street Fighter", "between Sweaty Sands and Holly Hedges", "2021-02-17T14:00:00.000Z"],
  kepler: ["KPICK", "Alien", "by Slurpy Swamp", "2021-02-24T14:00:00.000Z"],
  smallFry: ["SFPICK", "Ant-Man", "at Gorgeous Gorge", "2021-03-05T14:00:00.000Z"]
};
// 15.50's last stage of the Zero Point (events/zeropoint.js), from Update v15.50's day; 🟡 the hour is Core's.
export const destabilizingZeroPointFlag = "DZP";
const destabilizingZeroPointAt = Date.parse("2021-03-02T14:00:00.000Z");
const hunterPortalOpeningMs = 24 * 60 * 60 * 1000;
const hunterPortalSteps = (ids) => ids.flatMap((id) => {
  const [code, world, place, day] = hunterPortals[id];
  const start = Date.parse(day);
  return [step(`${id}Opening`, `The ${world} portal opens, ${place}`, [`${code}01`], start, start + hunterPortalOpeningMs),
    step(`${id}Open`, `The ${world} portal is open`, [`${code}02`], start + hunterPortalOpeningMs, null)];
});
export const legendaryWeekFlag = (week) => `EventFlag.LTQ_S15_Legendary_Week_${String(week).padStart(2, "0")}`;
export const season16LegendaryFlag = (week) => `EventFlag.LTQ_S16_Legendary_Week_${String(week).padStart(2, "0")}`;
const seasonDays = { 5: [season5FirstDay, season5EndDay], 6: [season6FirstDay, season6EndDay], 7: [season7FirstDay, season7EndDay],
  8: [season8FirstDay, season8EndDay], 9: [season9FirstDay, season9EndDay], 10: [season10FirstDay, season10EndDay],
  11: [season11FirstDay, season11EndDay], 12: [season12FirstDay, season12EndDay],
  13: [season13FirstDay, season13EndDay], 14: [season14FirstDay, season14EndDay],
  15: [season15FirstDay, season15EndDay], 16: [season16FirstDay, season16EndDay] };
export const datedSeasonOf = (event) => event.season ?? 5;
const daysOf = (event) => seasonDays[datedSeasonOf(event)];
// The replay's moment now for an event's season: momentNowMs is that moment (ms), or a function of the season that gives it.
const momentOf = (momentNowMs, event) => (typeof momentNowMs === "function" ? momentNowMs(datedSeasonOf(event), event) : momentNowMs);

// The Cube's steps in Epic's time (events/cube.js has the sources): every change at 21:00 UTC, the purple crack from Update
// v5.30's morning; each leg to a rune runs BR_S5_Cube_StartMove alongside its MoveTo. 5.40's CUBE names the leg to the
// lake BR_S5_Cube_MoveTo8 and the lake BR_S5_Cube_Destination (5.41's too), served with 5.30's names (each build watches
// its own).
const at = (day, time = "21:00") => Date.parse(`2018-${day}T${time}:00.000Z`);
const runeStops = [["08-28", "08-29", "Fatal Fields"], ["09-02", "09-03", "Greasy Grove"], ["09-05", "09-06", "Salty Springs"],
  ["09-07", "09-08", "Retail Row"], ["09-10", "09-11", "Wailing Woods"], ["09-13", "09-14", "Lazy Links"], ["09-16", "09-17", "Pleasant Park"]];
const closure = at("08-24");
const lakeAt = at("09-19");
// lead: how long after its flag starts the game shows the step (ms). The admin's times are when it shows (shiftedDatedSchedule).
const step = (id, label, flags, start, end, lead = 0) => ({ id, label, flags, start, end, lead });

// The Cube's locations, in order (its hill, the seven runes, Loot Lake), and the leg that rolls it to each: the admin
// panel rolls it to the next one (Core-Backend #322, datedRollSchedule) or straight to any of them (Core-Backend #295,
// datedMoveSchedule), each with its short name.
const cubeLocations = ["spawn", ...runeStops.map((_, index) => `rune${index + 1}`), "lake"];
const cubeLegs = { ...Object.fromEntries(runeStops.map((_, index) => [`moveTo${index + 1}`, `rune${index + 1}`])), moveToLake: "lake" };
const cubeStops = { spawn: "Its hill (Paradise Palms)", ...Object.fromEntries(runeStops.map(([, , place], index) => [`rune${index + 1}`, `Rune ${index + 1}: ${place}`])),
  lake: "Loot Lake" };

// The floating island's steps in Epic's time (6.00, events/island.js has the sources and how 6.00 plays them): the Fortnite
// Wiki's days, each change 🟡 at 00:00 UTC (no source gives the hours), its rune 0 (Loot Lake) from the replay's first day.
// Each stop: the day it leaves for the rune, the day it reaches it, the rune's place (short, and as the wiki puts it).
// The 6.00 island's spline runs Loot Lake, the seven runes and Loot Lake again (its point 8); its leg 8 is the way back.
const at6 = (day) => Date.parse(`2018-${day}T00:00:00.000Z`);
const islandRuneStops = [["09-28", "09-29", "Pleasant Park", "southwest of Pleasant Park"], ["10-01", "10-03", "Shifty Shafts", "by Shifty Shafts"],
  ["10-05", "10-06", "Fatal Fields", "northwest of Fatal Fields"], ["10-08", "10-09", "Retail Row", "south of Retail Row"],
  ["10-10", "10-13", "Wailing Woods", "in Wailing Woods"], ["10-14", "10-16", "Lazy Links", "by Lazy Links"],
  ["10-17", "10-18", "the map's middle", "in the map's middle"]];
const islandBackAt = at6("10-20");
const islandHomeAt = at6("10-21");
const islandLocations = ["lake", ...islandRuneStops.map((_, index) => `rune${index + 1}`), "home"];
const islandLegs = { ...Object.fromEntries(islandRuneStops.map((_, index) => [`moveTo${index + 1}`, `rune${index + 1}`])), moveTo8: "home" };
const islandStops = { lake: "Loot Lake (rune 0)", ...Object.fromEntries(islandRuneStops.map(([, , place], index) => [`rune${index + 1}`, `Rune ${index + 1}: ${place}`])),
  home: "Back over Loot Lake" };
const islandSteps = [
  step("lake", "Hangs over Loot Lake (rune 0)", [islandRune(0)], season6FirstDay, at6(islandRuneStops[0][0])),
  ...islandRuneStops.flatMap(([leave, reach, , place], index) => [
    step(`moveTo${index + 1}`, `Floats to rune ${index + 1} (${place})`, [islandMoveTo(index + 1)], at6(leave), at6(reach)),
    step(`rune${index + 1}`, `Over rune ${index + 1} (${place}): the Cube lifts it`, [islandRune(index + 1)], at6(reach),
      index + 1 < islandRuneStops.length ? at6(islandRuneStops[index + 1][0]) : islandBackAt)
  ]),
  step("moveTo8", "Floats back to Loot Lake", [islandMoveTo(8)], islandBackAt, islandHomeAt),
  step("home", "Back over Loot Lake (rune 0)", [islandRune(0)], islandHomeAt, null)
];
// 6.10 (CL-4464155 on, events/island.js): back over Loot Lake the island is at its rune 8, the spline's last point, not
// rune 0 again, so its "home" step is that flag there (a step's flags from a build on: datedEventOn).
const islandRune8Build = 4464155;

// 6.21's Butterfly (events/butterfly.js has how 6.21 plays it): Epic's 4 November 2018 at 18:00 UTC (Update v6.21's
// "Fortnitemares in Battle Royale ends on Sunday, November 4 at 1 PM Eastern Time"). Before it the Leaky Lake is in its
// Cube Monsters' days (POI0, from the replay's first day, as 6.21 serves it by itself), the Cube cracks and then drains:
// 🟡 the drain's 24 hours are read from CUBE_Simple (BigDrip takes 1/24 of the drain off a drip, and BP_IslandScripting
// times a drip to each whole hour before the drain's end, the Butterfly's LastDrip the 24th); the crack 🟡 from Update v6.20's
// day (24 October, 08:00 UTC: Fortnitemares' first, when the island burst and left the Cube in the lake) to the drain.
const butterflyAt = Date.parse("2018-11-04T18:00:00.000Z");
const butterflyDrainAt = butterflyAt - 24 * 3600000;
const butterflyCrackAt = Date.parse("2018-10-24T08:00:00.000Z");

// The Block (events/block.js has how 7.00 and 7.10 play it). 7.00: Risky Reels stands from Season 7's first day until the
// Block lands on it, which The Game Awards 2018 showed (6 December, 5:30 PM Pacific: 🟡 the show's start, no source gives
// the minute; the Fortnite Wiki has Risky Reels gone on 7 December), and the blank Block from then to the season's end.
// 7.10: its four community builds on the Fortnite Wiki's days (🟡 no hours: 00:00 UTC), DM Arena on to the season's end
// (7.20's Looming Llama of 15 January isn't in 7.10's paks). 7.10 shipped with Grimy Greens up (Update v7.10, 18 December),
// so on the replay it is up from the lap's first day, as 5.21's rift is formed from its lap's start (events/block.js has
// why 7.10's blank Block can't be served instead). 7.20: its two, Looming Llama (Stormhawk; 7.20 shipped with it, 15
// January, so from the lap's first day) and Omega Pyramid (Directingpete, Content Update v7.20, 22 January), on to the
// season's end (🟡 the wiki's days, 00:00 UTC; Update v7.30's Firebase Omega isn't in 7.20's paks). 7.30: its two,
// CoLLAMAsseum (Zarbot, as 7.30's SLAB_1 names him; the wiki's "Zartbot": 7.30 shipped with it, 29 January, so from the
// lap's first day) and Streat Festival (NIBLL, SLAB_2's name for the wiki's "Lunar Street Festival", 5 February, the
// Content Update's day), on to the season's end (🟡 the wiki's days, 00:00 UTC); its slab3 is the blank Block (SLAB_3,
// POI_Block_Blank), which Epic never showed in 7.30, so it isn't served. 7.40: its two, Oily Oaks (MrSlickWillyz, SLAB_1,
// Athena/Maps/Block/7_30's Block_25x25_OilyOaks: 7.40 shipped with it, 14 February, so from the lap's first day) and
// Colossal Compound (Aril_lian1, SLAB_2, 7_40's Block_25x25_ColossalCompound, 19 February, Content Update v7.40's day), on
// to the season's end (the Fortnite Wiki's Season 7 map history; 🟡 its days, 00:00 UTC); its slab3 is the blank Block
// again, not served. 8.00 (CoreV2 #550): its two, Cryptic Castle (HellraiserGaming, SLAB_1, Athena/Maps/Block/8_00's
// Block_25x25_CrypticCastle: 8.00 shipped with it, 28 February 2019, so from the lap's first day) and Turtle Temple
// (BOTIMUS-PRIME, SLAB_2, 8_00's Block_25x25_TurtleTemple, the Fortnite Wiki's v8.01 day, 6 March), on to the season's end
// (8.10's jungle temple of 12 March isn't in 8.00's paks; 🟡 the days', 00:00 UTC); slab3 the blank Block, not served.
const blockLandsAt = Date.parse("2018-12-07T01:30:00.000Z");
const at7 = (date) => Date.parse(`${date}T00:00:00.000Z`);
const blockBuilds = [["2018-12-06", "Grimy Greens, by KAANCITAK"], ["2018-12-23", "Risky Runways, by AKE"],
  ["2018-12-30", "Mysterious Markets, by Bludriv"], ["2019-01-08", "DM Arena, by KojackNumber2"]];
const blockBuilds720 = [["2018-12-06", "Looming Llama, by Stormhawk"], ["2019-01-22", "Omega Pyramid, by Directingpete"]];
const blockBuilds730 = [["2018-12-06", "CoLLAMAsseum, by Zarbot"], ["2019-02-05", "Streat Festival, by NIBLL"]];
const blockBuilds740 = [["2018-12-06", "Oily Oaks, by MrSlickWillyz"], ["2019-02-19", "Colossal Compound, by Aril_lian1"]];
const blockBuilds800 = [["2019-02-28", "Cryptic Castle, by HellraiserGaming"], ["2019-03-06", "Turtle Temple, by BOTIMUS-PRIME"]];
// 8.20 (CL-5625478, Update v8.20, 27 March 2019): SLAB_1 Tropical Treetops (GingerJay91, Athena/Maps/Block/8_20's
// Block_25x25_TropicalTreetops), SLAB_2 Mysterious Mansion (FurryNenja, Block_25x25_MysteriousMansion), SLAB_3 the blank
// Block (not served); its paks also have 8_10's Block_25x25_HarmonyHotel, which no slab streams, and no Skull Island. The
// Fortnite Wiki's Season 8 history: Tropical Treetops from Update v8.20's day, Mysterious Mansion on 2 April ("It was
// quickly replaced by the previous creation"; its note: removed on 2 April 2019), so Tropical Treetops again from 3 April
// to the season's end (🟡 the days, 00:00 UTC; how long the Mansion stood isn't recorded). 8.20 came out mid-season, so its
// first build is up from the lap's first day, as 7.40's Oily Oaks.
const blockSteps820 = [
  step("slab1", "Tropical Treetops, by GingerJay91", [blockSlab(1)], at7("2019-02-28"), at7("2019-04-02")),
  step("slab2", "Mysterious Mansion, by FurryNenja", [blockSlab(2)], at7("2019-04-02"), at7("2019-04-03")),
  step("slab1Again", "Tropical Treetops again, by GingerJay91", [blockSlab(1)], at7("2019-04-03"), null)
];
// 8.30 (CL-5793395, Update v8.30, 10 April 2019): SLAB_1 streams Athena/Maps/Block/8_30's Block_25x25_LlamaSphinx
// ("Llama Sphinx", Prudiz), SLAB_2 Block_25x25_CordialCourtyard ("Cordial Courtyard", GonzoTheWizard), SLAB_3 the blank
// Block (not served). The Fortnite Wiki: Llama Sphinx on Update v8.30's day, Cordial Courtyard on 17 April (Update
// v8.40's day; 8.30's paks already have it), on to the season's end. 8.30 came out mid-season, so its first build is up
// from the lap's first day, as 8.20's. 8.40 (CL-6005771) streams the same two from the same slabs (its POI_Foundations and
// BP_SlabScripting are 8.30's), so it plays 8.30's dates (events/block.js).
const blockBuilds830 = [["2019-02-28", "Llama Sphinx, by Prudiz"], ["2019-04-17", "Cordial Courtyard, by GonzoTheWizard"]];
// 8.50 (CL-6058028, Update v8.50, 25 April 2019): SLAB_1 streams Athena/Maps/Block/8_50's Block_25x25_TrickyTracks ("Tricky
// Tracks", Callum5tewart), SLAB_2 Block_25x25_AlienSanctuary ("Alien Sanctuary", Pr0Spartaner). 8.50's paks no longer have
// 8.30's two. The Fortnite Wiki: Tricky Tracks on Update v8.50's day, Alien Sanctuary on 2 May (Update v8.51's day; 8.50's
// paks already have it), on to the season's end. 8.50 came out mid-season, so its first build is up from the lap's first
// day, as 8.30's.
const blockBuilds850 = [["2019-02-28", "Tricky Tracks, by Callum5tewart"], ["2019-05-02", "Alien Sanctuary, by Pr0Spartaner"]];
// 9.00 (CL-6337466, Update v9.00, 9 May 2019): SLAB_1 streams Athena/Maps/Block/9_00's Block_25x25_ModernMansion ("Modern
// Mansion", MakaMakes_YT), SLAB_2 Block_25x25_CustomCarCarpet ("Custom Cart Carpet" on its slab, Rallred84); BP_SlabScripting
// still watches slab1 to slab3. 9.00's paks no longer have 8.50's two. The Fortnite Wiki's The Block: "Maka's Modern
// Mansion" on 9 May 2019 (Season 9's first day), "Custom Car Carpet" on 15 May (Update v9.01's day; 9.00's paks already have
// it), on to the season's end (🟡 the wiki's next build, 22 May, isn't in 9.00's paks).
const blockBuilds900 = [["2019-05-09", "Modern Mansion, by MakaMakes_YT"], ["2019-05-15", "Custom Car Carpet, by Rallred84"]];
// 9.10 (CL-6639283, Content Update v9.10, 29 May 2019): SLAB_1 streams Athena/Maps/Block/9_10's
// Block_25x25_SwashBucklingSeas ("Swash-buckling Seas", TheBoneRattler), SLAB_2 Block_25x25_SaltyScorpion ("Salty Scorpion",
// Josh822382), SLAB_3 the blank Block (not served); BP_SlabScripting still watches slab1 to slab3. 9.10's paks no longer
// have 9.00's two. The Fortnite Wiki's The Block: Swash-buckling Seas on 22 May 2019 (Update v9.10's day), Salty Scorpion on
// 28 May, on to the season's end (🟡 the wiki's next build, 6 June, is 9.20's). 9.10 came out mid-season, so its first build
// is up from the lap's first day, as 8.50's. CL-6573057 (Update v9.10), whose paks Core has no copy of, plays the same
// (🟡 its paks may not have had Salty Scorpion, 28 May being after its day).
const blockBuilds910 = [["2019-05-09", "Swash-buckling Seas, by TheBoneRattler"], ["2019-05-28", "Salty Scorpion, by Josh822382"]];
// 9.20 (CL-6822798, Update v9.20, 6 June 2019): Athena_POI_Foundations' SLAB_1 streams Athena/Maps/Block/9_20's
// Block_25x25_Firebase_Omega ("Firebase Omega", DrDoofenschmerz), SLAB_2 Block_25x25_Mythical_Mayhem ("Mythical Mayhem",
// TeamFusion), SLAB_3 the blank Block (not served). The Fortnite Wiki's The Block: Firebase Omega on 6 June 2019 (Update
// v9.20's day), Mythical Mayhem on 12 June (Update v9.21's; 9.20's paks already have it), on to the season's end (🟡 the
// wiki's next build, 18 June, is 9.30's). 9.20 came out mid-season, so its first build is up from the lap's first day, as
// 9.10's.
const blockBuilds920 = [["2019-05-09", "Firebase Omega, by DrDoofenschmerz"], ["2019-06-12", "Mythical Mayhem, by TeamFusion"]];
// 9.40 (CL-7315705, Update v9.40, 17 July 2019): Athena_POI_Foundations' SLAB_1 streams Athena/Maps/Block/8_30's
// Block_25x25_CordialCourtyard ("Cordial Courtyard", GonzoTheWizard), SLAB_2 its Llama Sphinx (Prudiz), SLAB_3 and SLAB_4
// the blank Block (not served). The Fortnite Wiki's The Block: Cordial Courtyard "brought back" on 17 July 2019 (Update
// v9.40's day), Llama Sphinx on 24 July (Update v9.41's; 9.40's paks already have it, as 9.20's had Mythical Mayhem), on to
// the season's end. 9.40 came out mid-season, so its first build is up from the lap's first day, as 9.30's.
const blockBuilds940 = [["2019-05-09", "Cordial Courtyard, by GonzoTheWizard"], ["2019-07-24", "Llama Sphinx, by Prudiz"]];
// 10.00 (CL-7704164): Athena_POI_Foundations' SLAB_1 streams Athena/Maps/Block/10_00's Block_25x25_TastyTropics, SLAB_2
// Block_25x25_DomeTown, SLAB_3 and SLAB_4 the blank Block (not served); BP_SlabScripting as 9.41's. The Fortnite Wiki's The
// Block: W4term2lon's Block on 1 August 2019 (Update v10.00, Season X's first day), "Dome Town" by Okyt on 6 August (Content
// Update v10.00), on to the season's end (🟡 the wiki's next build, 14 August, isn't in 10.00's paks). CL-7658179 (no paks
// here) plays its dates too.
const blockBuilds1000 = [["2019-08-01", "Tasty Tropics, by W4term2lon"], ["2019-08-06", "Dome Town, by Okyt"]];
// 10.00's Urgent Missions (events/seasonx.js): the Fortnite Wiki's B.R.U.T.E. Squad Missions, "available from August 2nd
// 2019 to August 8th 2019", and Shootout At Sundown Missions, "from August 8th 2019 to August 15th 2019" (🟡 00:00 UTC,
// the end the day after the last).
const urgentMission1At = Date.parse("2019-08-02T00:00:00.000Z");
const urgentMission2At = Date.parse("2019-08-08T00:00:00.000Z");
const urgentMission2End = Date.parse("2019-08-16T00:00:00.000Z");
// 10.00's map changes (events/seasonx.js), the Fortnite Wiki's Dusty Depot: "A small laboratory and a chalkboard were added
// inside the grey warehouse" on 4 August 2019 (VLB_1: Int_b), "The exterior of the grey warehouse, as well as the interior
// was updated" on 6 August (VLB_2: Ext_b, Int_c), "Another satellite was added ... a second floor and more computers" on
// 8 August (VLB_3: Ext_b, Int_d) and "updated again" on 14 August (VLB_4: Int_d; Update v10.10's day, 10.00's paks
// already have it), each the lab's stage to the next (the select loads its first key whose event is active); Tilted Town
// (RBWW: LF_Athena_POI_50x53_RBWW, Athena_POI_City_003, and Neo Tilted's actors hidden) from Content Update v10.00, 6
// August, to Gotham City's 21 September (Update v10.31's; the wiki's Tilted Town). 🟡 00:00 UTC each, no hours recorded.
const at10 = (date) => Date.parse(`${date}T00:00:00.000Z`);
// 10.10 (CL-7955722): Athena_POI_Foundations' SLAB_1 streams Athena/Maps/Block/10_10's Block_25x25_RallredValley ("Rallred
// Valley", BobbyMcSwanson), SLAB_2 Block_25x25_Magmatic ("Magmatic Metallurgy", Feralidragon), SLAB_3 and SLAB_4 the blank
// Block; BP_SlabScripting as 10.00's. The Fortnite Wiki's The Block: BobbyMcSwanson's Block on 14 August 2019 (Update
// v10.10), "Magmatic Metallurgy" on 20 August (Content Update v10.10's day), on to the season's end. 10.10 came out
// mid-season, so its first build is up from the lap's first day, as 9.40's.
const blockBuilds1010 = [["2019-08-01", "Rallred Valley, by BobbyMcSwanson"], ["2019-08-20", "Magmatic Metallurgy, by Feralidragon"]];
// 10.10's Urgent Missions (events/seasonx.js): 10.00's two, then the Fortnite Wiki's The Leftovers Missions (its "August
// 15th 2019 to August 15th 2019"; 🟡 a week, to the next mission's day, as each other mission ran) and Junk Storm Missions,
// "available from August 22nd 2019 to August 29th 2019" (🟡 00:00 UTC, the end the day after the last).
const urgentMission3At = Date.parse("2019-08-15T00:00:00.000Z");
const urgentMission4At = Date.parse("2019-08-22T00:00:00.000Z");
const urgentMission4End = Date.parse("2019-08-30T00:00:00.000Z");
// 10.20's Urgent Missions (events/seasonx.js): 10.10's four, Junk Storm to the next mission's day, then the Fortnite Wiki's
// Catastrophic Missions, "available from August 29th 2019 to September 4th 2019", and The Return Missions, "from September
// 5th 2019 to September 11th 2019" (🟡 00:00 UTC, the end the day after the last).
const urgentMission5At = Date.parse("2019-08-29T00:00:00.000Z");
const urgentMission6At = Date.parse("2019-09-05T00:00:00.000Z");
const urgentMission6End = Date.parse("2019-09-12T00:00:00.000Z");
// 10.20 (CL-8456527): Athena_POI_Foundations' SLAB_1 streams Athena/Maps/Block/10_20's Block_25x25_Ironclad_City ("Ironclad
// City", FiveWalnut), SLAB_2 Block_25x25_Modern_Hotel ("Modern Hotel", EagleBro277), SLAB_3 and SLAB_4 the blank Block. The
// Fortnite Wiki's The Block: FIVEWALNUT's Block on 27 August 2019 (Update v10.20), EagleBro277's on 3 September (Content
// Update v10.20's day), on to Update v10.30's. Up from the lap's first day, as 10.10's Block.
const blockBuilds1020 = [["2019-08-01", "Ironclad City, by FiveWalnut"], ["2019-09-03", "Modern Hotel, by EagleBro277"]];
// 10.20's map (events/seasonx.js): only the lab's selects are left, at the fourth stage from the lap's first day as on 10.10.
// 10.20's Welcome to Pandora Challenges (events/seasonx.js): the Fortnite Wiki's "available from August 27th 2019 to
// September 10th 2019" (Update v10.20's day; 🟡 00:00 UTC, to the last day's end).
const pandora1020At = Date.parse("2019-08-27T00:00:00.000Z");
const pandora1020End = Date.parse("2019-09-11T00:00:00.000Z");
// 10.30 (CL-8569414): Athena_POI_Foundations' SLAB_1 streams Athena/Maps/Block/10_30's Block_25x25_Athena_SeventeenHundred
// ("Seventeen Hundred", MrSlickWillyz), SLAB_2 Block_25x25_Athena_Temple ("Athena Temple", legendary-chuan-qi), SLAB_3 and
// SLAB_4 the blank Block. The Fortnite Wiki's The Block: MrSIickWillyz's Block on 11 September 2019 (Update v10.30),
// LEGENDARY-CHUAN-QI's on 18 September (Update v10.31's day), on to Update v10.40's. Up from the lap's first day, as 10.20's.
const blockBuilds1030 = [["2019-08-01", "Seventeen Hundred, by MrSlickWillyz"], ["2019-09-18", "Athena Temple, by legendary-chuan-qi"]];
// 10.30's Urgent Missions (events/seasonx.js): 10.20's six, The Return to the next mission's day, then the Fortnite Wiki's
// Summer Slurp Missions, "available from September 12th 2019 to September 18th 2019" (🟡 00:00 UTC, the end the day after
// the last).
const urgentMission7At = Date.parse("2019-09-12T00:00:00.000Z");
const urgentMission7End = Date.parse("2019-09-19T00:00:00.000Z");
// 10.30's A Meteoric Rise Missions (events/seasonx.js): the Fortnite Wiki's "available from September 14th 2019 to October
// 13th 2019 for all Battle Pass owners" (🟡 00:00 UTC, on to the season's end).
const mystery1030At = Date.parse("2019-09-14T00:00:00.000Z");
// 10.31's Urgent Missions (events/seasonx.js): 10.30's seven, then the Fortnite Wiki's Gothic Missions, "available from
// September 19th 2019 to September 25th 2019" (🟡 00:00 UTC, the end the day after the last).
const urgentMission8At = Date.parse("2019-09-19T00:00:00.000Z");
const urgentMission8End = Date.parse("2019-09-26T00:00:00.000Z");
// 10.31's map (events/seasonx.js): Gotham City over Tilted Town from the Fortnite Wiki's Gotham City "Release September 21st
// 2019", on to the season's end ("Removed October 13th 2019"). 🟡 00:00 UTC.
const gotham1031At = Date.parse("2019-09-21T00:00:00.000Z");
// 10.31's Welcome to Gotham City Challenges (events/seasonx.js): the Fortnite Wiki's "available from September 21st 2019 to
// September 31st 2019", a day September hasn't (🟡 00:00 UTC, to 30 September's end).
const blackMonday1031At = Date.parse("2019-09-21T00:00:00.000Z");
const blackMonday1031End = Date.parse("2019-10-01T00:00:00.000Z");
// 10.40's Urgent Missions (events/seasonx.js): 10.31's eight, then the Fortnite Wiki's Ready or not... Missions, "available
// from September 26th 2019 to October 2nd 2019", and Last Stop Missions, "available from October 3rd 2019 to October 13th
// 2019" (🟡 00:00 UTC; the last on to the season's end).
const urgentMission9At = Date.parse("2019-09-26T00:00:00.000Z");
const urgentMission10At = Date.parse("2019-10-03T00:00:00.000Z");
// 10.40's Out of Time Challenges (events/seasonx.js): the Fortnite Wiki's "available from October 8th 2019 to October 13th
// 2019" (Epic's tweet of 8 October: "The Season X Overtime Challenges have begun"; 🟡 00:00 UTC, on to the season's end).
const overtime1040At = Date.parse("2019-10-08T00:00:00.000Z");
// 10.40's Zone Wars Challenges (events/seasonx.js): Epic's tweet "The free set of Zone Wars challenges now unlock September
// 27 at 8:00am ET!" (12:00 UTC), to the Fortnite Wiki's last day, 6 October 2019 (🟡 to its end).
const zoneWars1040At = Date.parse("2019-09-27T12:00:00.000Z");
const zoneWars1040End = Date.parse("2019-10-07T00:00:00.000Z");
// Fortnitemares 2019 (events/fortnitemares2019.js): the Fortnite Wiki's Fortnitemares 2019 and its two challenge pages, "from October
// 29th 2019 to November 5th 2019", and Update v11.10's "November 5th: All Halloween decorations and floating furniture have been removed".
// 🟡 The hour, 14:00 UTC (9 AM ET), and that Content Update v11.10's Harpoon Gun came in the same one.
export const fortnitemares2019At = Date.parse("2019-10-29T00:00:00.000Z");
export const fortnitemares2019End = Date.parse("2019-11-05T14:00:00.000Z");
// 11.11's Star Wars ship (events/starwars2019.js): the Fortnite Wiki's Update v11.11, "November 15th". 🟡 The hour, 14:00 UTC (9 AM ET),
// and that it stays to the season's end.
const starWarsShipAt = Date.parse("2019-11-15T14:00:00.000Z");
// 11.21's Risky Reels works (events/galileo2019.js): the Fortnite Wiki's Update v11.21, the trucks and cars from the update's day
// (4 December 2019), "December 6th: Most of the trucks have fully entered Risky Reels", "December 7th: ... Posters have appeared",
// "December 8th: ... The cars have been fully removed". 🟡 The hours, 14:00 UTC (9 AM ET), and that the last stage and the posters
// stay to the season's end (11.30 followed on 10 December).
const galileoAt = (day) => Date.parse(`2019-12-${day}T14:00:00.000Z`);
// 11.30's Star Wars event (events/galileo2019.js): the Fortnite Wiki's Update v11.30, "December 14th: Risky Reels has been fully
// finished" and the event at 2 PM ET (19:00 UTC, "delayed by 10 minutes"), after which "Five TIE Fighter Crash Sites have become
// named landmarks"; "December 15th: Risky Reels was returned to it's original Chapter 2 Season 1 look". The Star Wars Challenges:
// "available from December 14th 2019 to December 23rd 2019" (the wiki's Star Wars Challenges). 🟡 The hours: the stages at 14:00
// UTC (9 AM ET), the crash sites and the challenges from 19:40 UTC (the event's end; the wiki gives no length), the challenges'
// end at 14:00 UTC; and that the feats ran with the challenges. The crash sites stay to the season's end.
const galileoEventEnd = Date.parse("2019-12-14T19:40:00.000Z");
// Live at Risky Reels (events/galileo2019.js): the show at 2 PM ET (19:00 UTC; it started ten minutes late, the operator's
// delay, not the calendar's). 🟡 GALCD from the stage's 14:00 UTC (BP_Galileo_Script turns the time of day towards 18:30 at
// its end and starts the event mutator in its last 120 s), GAL to galileoEventEnd.
export const galileoShowAt = Date.parse("2019-12-14T19:00:00.000Z");
const galileoChallengesEnd = Date.parse("2019-12-23T14:00:00.000Z");
// 11.31's Winterfest 2019 (events/winterfest2019.js): the Fortnite Wiki's Winterfest 2019, "December 18th, 2019 to January 7th,
// 2020", Update v11.31's day, 14 presents and a challenge a day. 🟡 The hours, 14:00 UTC (9 AM ET), and that the Lodge, its tree,
// the frontend's holiday decor, the challenges and the XP coins all ran the whole event.
const winterfestStart = Date.parse("2019-12-18T14:00:00.000Z");
const winterfestEnd = Date.parse("2020-01-07T14:00:00.000Z");
// Winterfest's daily unvaulted weapon: 11.31's Balance/ItemsForEventMapping names EventFlag.Unvaulting.Day1 to Day21, each the
// named weight (FItemsForEventData's EventItemNamedWeight) of the weapon its loot takes while the flag is active (11.40's mapping is
// empty). The Fortnite Wiki's Winterfest 2019 unvaults one a day for 19 days from 18 December (Day 1 the Double Barrel Shotgun ...
// Day 19 the Tactical SMG). HYPEX's datamine of the mapping (Dexerto, 16 December 2019) lists 21 days from 17 December, the
// Heavy Sniper first, the wiki's 19 from 18 December after it and the Boom Bow on 6 January, and the event started a day late
// (Dexerto: "Dec 17: Heavy Sniper Rifle (skipped due to the launch delay)"), so Day<n> is 16 + n December: Day2 to Day20 are
// served, 18 December to 5 January. 🟡 Day1 (17 December, before the event) and Day21 (6 January, past the wiki's last unvault)
// aren't: the wiki records neither; the mapping itself (11.31's encrypted main pak) wasn't readable to confirm the order.
const winterfestDayMs = 24 * 60 * 60 * 1000;
const winterfestUnvaultDays = [2, 20];
// 11.31's snow on the island (Athena/Apollo/Environments/Blueprints/BP_ApolloSnowSetup, its authority branch at BeginPlay): the
// ground's snow by WSL0 (a light cover, 0.4), WSL1 (0.4 rising to 1 over its window), WSL2 (deep, 1) and WSL3 (melting, 1 to 0
// over its window); the falling snow by WP1 (rising from 0, held at 0.4), WSFX2 (0.4 to 1 along FallingSnow_Curve) and WSFX3F
// (1); none on a Galileo playlist. 🟡 The windows are the BP's own SnowTestDate proxy dates (what its editor preview steps
// through), no served calendar of Epic's being recorded; they agree with the wiki's snow-covered island from Christmas Day.
const winterfestSnowFalling = Date.parse("2019-12-10T04:00:00.000Z");
const winterfestSnowCover = Date.parse("2019-12-12T04:00:00.000Z");
const winterfestSnowHeavy = Date.parse("2019-12-21T04:00:00.000Z");
const winterfestSnowDeepening = Date.parse("2019-12-24T16:00:00.000Z");
const winterfestSnowDeep = Date.parse("2019-12-25T04:00:00.000Z");
const winterfestSnowHeavyEnd = Date.parse("2019-12-25T03:59:00.000Z");
const winterfestBlizzard = Date.parse("2019-12-26T03:04:00.000Z");
const winterfestBlizzardEnd = Date.parse("2020-01-07T03:59:00.000Z");
const winterfestSnowMelt = Date.parse("2020-01-07T04:00:00.000Z");
const winterfestSnowMelted = Date.parse("2020-01-14T04:00:00.000Z");
// 11.50's Love and War (events/loveandwar.js): the Fortnite Wiki's Love and War, "February 5th 2020" to "February 17th 2020", Update
// v11.50's day. 🟡 The hours, 14:00 UTC (9 AM ET), as Winterfest's.
export const loveAndWarStart = Date.parse("2020-02-05T14:00:00.000Z");
export const loveAndWarEnd = Date.parse("2020-02-17T14:00:00.000Z");
// 12.21's Spy Games (events/spygames.js): Update v12.20's day, 17 March 2020 ("Spy Games ... Operation: Dropzone", the Fortnite
// Wiki), to the season's end; Epic ran the Operations to Chapter 2 Season 2's last day (Operation: Payload, 29 April, and later).
// 🟡 The hour, 14:00 UTC, as Love and War's.
export const spyGamesStart = Date.parse("2020-03-17T14:00:00.000Z");
export const spyGamesEnd = season12EndDay;
// 12.21's Awaken Oro (events/oro.js): the Fortnite Wiki's Oro challenges, 25 March 2020 to 31 March 2020 9 AM ET (13:00 UTC);
// 🟡 the start's hour, 13:00 UTC, as the end's.
export const oroStart = Date.parse("2020-03-25T13:00:00.000Z");
export const oroEnd = Date.parse("2020-03-31T13:00:00.000Z");
// 12.60's Storm the Agency (events/stormtheagency.js): Epic's post "New Storm the Agency Challenges and more" of 26 May 2020, the day
// of Update v12.61 (12.60's paks already hold the schedule, its bundle and quests), to the season's end. 🟡 The hour, 13:00 UTC, as
// Oro's; 🟡 no source gives the challenges' end, so the season's (as the Astronomical challenges').
export const stormTheAgencyStart = Date.parse("2020-05-26T13:00:00.000Z");
// 13.00's flood going down (events/floodwater.js), the Fortnite Wiki's Chapter 2: Season 3 water levels: launch at the highest
// (WL7, 17 June 2020), then WL6 on 1 July (Update v13.20's day), WL5 on 11 July, WL4 on 18 July, WL3 on 24 July, WL2 on 27 July, WL1
// on 30 July and WL0 on 1 August, to the season's end. 🟡 The hour, 14:00 UTC, is Core's: no source gives the drops' times.
export const waterLevelDays = [[6, "2020-07-01"], [5, "2020-07-11"], [4, "2020-07-18"], [3, "2020-07-24"], [2, "2020-07-27"], [1, "2020-07-30"],
  [0, "2020-08-01"]].map(([level, day]) => ({ level, at: Date.parse(`${day}T14:00:00.000Z`) }));
// 13.40's lead-up to Nexus War (events/nexuswar.js), to the season's end: the rift over Catty Corner from 22 August 2020 (Heavy's
// article of that day's teasers), the Bifrost's marks from 26 August (the first articles on them, Millenium and Fortnite Insider).
// 🟡 No source gives the hours: 14:00 UTC, when the hammer's crater came on 24 August (Cultured Vultures: 10 AM ET), and the marks' day
// from its start, as Millenium's article is from 09:36.
export const skyRiftStart = Date.parse("2020-08-22T14:00:00.000Z");
export const bifrostMarkStart = Date.parse("2020-08-26T00:00:00.000Z");
// 14.00's Marvel landmarks by the news of their days: the truck on Saturday 29 August 2020 and Ant Manor on 31 August (Fortnite Insider),
// Panther's Prowl on 1 September (Dexerto, Kotaku), The Collection on 6 September (Fortnite Insider). 🟡 The hour is Core's, as the rift's, and
// so is each landmark's rifts coming with it: no source tells the two apart.
const marvelLandmarkDays = [["truck", "Trask Transport Truck, between Coral Castle and Doom's Domain", "2020-08-29"], ["antManor", "Ant Manor, by Holly Hedges", "2020-08-31"],
  ["panthersProwl", "Panther's Prowl, west of Misty Meadows", "2020-09-01"], ["collection", "The Collection, by Catty Corner", "2020-09-06"]]
  .map(([id, label, day]) => ({ id, label, at: Date.parse(`${day}T14:00:00.000Z`) }));
// 14.00's Stark rift beacons (events/nexuswar.js): lit on 31 August 2020, their ring with the bubble beginning to form on 3 September (the
// Fortnite Wiki's Frenzy Farm). 🟡 No source tells the bubble's later stages apart: Core puts them on 6 and 8 September. Epic's last day was
// 9 September, as Update v14.10 put Stark Industries there on the 10th; 14.00 doesn't have it, so its bubble stays to the season's end.
// 🟡 The hour is Core's, as the landmarks'.
const starkBeaconDays = [["lit", "The beacons around Frenzy Farm light up and hum", "2020-08-31"], ["forming", "The beacons' beams join and a bubble begins to form", "2020-09-03"],
  ["rifts", "The bubble grows, with its sounds and four rifts inside", "2020-09-06"], ["full", "The bubble is complete", "2020-09-08"]]
  .map(([id, label, day]) => ({ id, label, at: Date.parse(`${day}T14:00:00.000Z`) }));
// 14.20's 3rd Birthday (events/birthday1420.js): 26 September to 1 October 2020. 🟡 The hours are Core's.
const birthday1420At = Date.parse("2020-09-26T14:00:00.000Z");
const birthday1420End = Date.parse("2020-10-02T00:00:00.000Z");
// 14.40's Fortnitemares: Midas' Revenge (events/midasrevenge.js): 21 October to 3 November 2020 (Epic's news of 21 October). 🟡 The hours are Core's.
// The Ghostbusters' car (YRK1) was found on the update's day; 🟡 that it left with the event is Core's guess.
const midasRevengeAt = Date.parse("2020-10-21T14:00:00.000Z");
const midasRevengeEnd = Date.parse("2020-11-04T00:00:00.000Z");
// 15.10's Operation: Snowdown (events/snowdown.js): 18 December 2020 to 5 January 2021, 9 AM ET (Epic's news).
const snowdownAt = Date.parse("2020-12-18T14:00:00.000Z");
const snowdownEnd = Date.parse("2021-01-05T14:00:00.000Z");
// Its snow in the south-east came with Update v15.10 (15 December 2020: patch notes, and the press on that day). 🟡 When it went isn't in a source read here,
// and 15.10's BP_ApolloSnowSetup has no dates in it any more: it melts in the week after the event, as long as Winterfest 2019's took.
const snowdownSnowAt = Date.parse("2020-12-15T00:00:00.000Z");
const snowdownSnowMelted = Date.parse("2021-01-12T14:00:00.000Z");
// Wakanda Forever: 21 December 2020 to 12 January 2021. 🟡 The hours are Core's.
const wakandaForeverAt = Date.parse("2020-12-21T14:00:00.000Z");
const wakandaForeverEnd = Date.parse("2021-01-12T14:00:00.000Z");
// New Year's Eve 2020. 🟡 Epic's times aren't known: from the world's first midnight (UTC+14) to its last (UTC-12); the countdown runs to each full
// hour before the end, the first of them at the start plus one hour, so the event begins an hour before that midnight.
const newYear2021At = Date.parse("2020-12-31T09:00:00.000Z");
const newYear2021End = Date.parse("2021-01-01T12:00:00.000Z");
// 14.20's TE01 (events/nexuswar.js): a house with posters of the Turbo car in place of Fancy View's, and the landmark Boost Pad. 🟡 Taken to be
// Llama-Rama's, the Rocket League event of 26 September to 12 October 2020: nothing in the paks says so. The hours are Core's.
export const llamaRamaEvent = "TE01";
const llamaRamaAt = Date.parse("2020-09-26T14:00:00.000Z");
const llamaRamaEnd = Date.parse("2020-10-13T00:00:00.000Z");
// 14.20's hangar at Stark Industries (events/nexuswar.js), where the Battle Bus is worked on: a player's post of it is of 24 September 2020 (Dexerto), the
// improved bus flew on 10 October (ScreenRant). 🟡 So the update's day and that one; the hours, and the Helicarrier's lobby changing with the hangar, are Core's.
export const starkHangarEvent = (stage) => `SH0${stage}`;
export const helicarrierBusEvent = (stage) => `HC_0${stage}`;
const starkBusAt = Date.parse("2020-10-10T14:00:00.000Z");
// Galactus, a light in 14.00's and 14.10's sky that grows: seen from Update v14.30, 13 October 2020 (Upcomer, Dexerto), to the season's event, 1 December
// 2020, 4 PM ET. 🟡 The first day's hour is Core's.
const galactusStart = Date.parse("2020-10-13T14:00:00.000Z");
export const galactusEventAt = Date.parse("2020-12-01T21:00:00.000Z");
// 14.30's to 14.50's BP_Sky_DistantObject (CL-14456520, CL-14550713, CL-14643651) grows during SPJ02, from half its size to four times it, and stays during SPJ03.
const galactus1430Event = "SPJ02";
const galactusClose1430Event = "SPJ03";
// 14.50's countdown to the season's event (events/nexuswar.js): on the live servers from 21 November 2020 (Dexerto), the day of Epic's post on the event.
// 🟡 The hour is Core's.
export const galactusCountdownEvent = "JSE02";
const galactusCountdownAt = Date.parse("2020-11-21T14:00:00.000Z");
// 14.60's (CL-14786821) sky asks for SPJ03 while Galactus grows and SPJ04 for him at his largest, where 14.50's asks for SPJ02 and SPJ03.
const galactus1460Event = "SPJ03";
const galactusClose1460Event = "SPJ04";
// 14.60's lobby has a countdown and what it shows with it on FSE01 (Frontend_Lobby_Background, Frontend_BP14_Room_A_Scripting). 🟡 With the
// island's: neither its own days nor its end are in the files.
export const lobbyGalactusCountdown = "FSE01";
// 14.60's live event (events/galactus.js). BP_Junior_Scripting's names: JSE01CN is the show, whose start is the event's own (a late joiner comes in
// at the time since it), and CVD1 the lead-up, whose end is the show's start and which acts in its last 30 minutes alone. Epic's post of 21
// November 2020: 1 December, 4 PM ET, the event's playlist from 30 minutes before. 🟡 The show's end is Core's: 10 minutes (its sequence,
// Junior_Master, runs 549.5 s).
export const galactusShow = "JSE01CN";
export const galactusLeadUp = "CVD1";
export const galactusShowMs = 10 * 60000;
export const galactusDoorsMs = 30 * 60000;
// BP_Junior_Scripting sends whoever joins from here on in the show straight to its end: the lobby offers the event's playlist until then.
export const galactusJoinMs = 500 * 1000;
// 14.60's Helicarrier has the Battle Bus's first stage on its helipad, and the third while BBMS3 is on (Apollo_POI_Hightower_HC_01's
// BP_CalendarDynamicPOISelect: Apollo_3x3_Hightower_HC_Helipad and _b); BR_Decor_BusUpgrade3 is the bus in the air (events/battlebus.js).
// 🟡 No source gives Epic's day: Core has the countdown's.
export const helipadBus3Event = "BBMS3";
// 14.10's whiteboards at Stark Industries (events/nexuswar.js): the first ones from Update v14.10's day, 10 September 2020, the Battle Bus's by
// 23 September 2020 (Sportskeeda's report on them shows a post of that day; Dexerto has the upgraded bus from the 24th). 🟡 No source gives
// either board's first day, and the hour is Core's.
const whiteboardsStart = Date.parse("2020-09-10T14:00:00.000Z");
const busWhiteboardsStart = Date.parse("2020-09-23T14:00:00.000Z");
// 12.41's Travis Scott's Astronomical (events/astronomical.js): Epic's five shows (its announcement of 20 April 2020: 23 April
// 7 PM ET, 24 April 10 AM ET, 25 April 12 AM, 11 AM and 6 PM ET), each one start, the event's playlist from 30 minutes before.
// 🟡 A show's end is Core's: 10 minutes from its start (Jerky_Master, the show's sequence, runs 588.6 s: 14,126,000 ticks at
// 24,000 a second). The challenges and the stage's hologram from Update v12.41's day (21 April 2020; 🟡 14:00 UTC, as Spy Games')
// to the season's end (🟡 no source gives the challenges' end).
export const jerkyShowAts = ["2020-04-23T23:00", "2020-04-24T14:00", "2020-04-25T04:00", "2020-04-25T15:00", "2020-04-25T22:00"]
  .map((time) => Date.parse(`${time}:00.000Z`));
export const jerkyShowMs = 10 * 60000;
export const jerkyDoorsMs = 30 * 60000;
export const jerkyStart = Date.parse("2020-04-21T14:00:00.000Z");
// 12.30's Deadpool takeover (events/donutshop.js): live on Friday 3 April 2020, "around a week" (Dexerto), about 10 AM ET (Upcomer).
// 🟡 No source gives its end: Core ends it a week later.
const deadpoolTakeoverStart = Date.parse("2020-04-03T14:00:00.000Z");
const deadpoolTakeoverEnd = Date.parse("2020-04-10T14:00:00.000Z");
// Star Wars Day 2020 on 12.50 (events/galileo2019.js): Epic's post of 3 May 2020 ("Drop in game now"), the item shop's Star Wars days
// (3 to 5 May, store/itemshop-season12.json). 🟡 The start's hour is Core's; Epic told no end (Xbox Wire: 5 May, dataminers: 6 May),
// Core ends it with the shop's last day.
const starWarsDayStart = Date.parse("2020-05-03T14:00:00.000Z");
const starWarsDayEnd = Date.parse("2020-05-06T00:00:00.000Z");
// Each show N: the hologram's countdown to it (JCD0N) from the last show's end (the first from the update's day), with JCD01,
// the one countdown BP_Jerky_Scripting watches (the same time left, so the hologram reads the same); JLL, the show's level,
// from the playlist's 30 minutes before to the show's end; from the show's start to its end JCDCN01 (BP_Jerky_Scripting's
// StartEvent: the show plays, late joiners from its TimeSinceBegin), JCH01 (the pre-show triggers) and the hologram's JCH0N.
// 🟡 Epic's calendar for shows 2 to 5 isn't recorded: the scripting watches only JCD01, JCH01 and JCDCN01, so each show serves
// them again.
// The stage and the Astro heads are Apollo_POI_Foundations plots the calendar switches (CoreV2 #1142, #1151):
// BP_CalendarDynamicPOISelect_2 loads the foundation of the first of its calendar names on (JS01 LF_Apollo_9x12_Generic_2, JS02
// LF_Athena_16x16_Foundation_2, JS03 LF_Athena_POI_19x19_2, the finished stage, Apollo_19x19_Island_c, BP_Jerky_Scripting's
// StagePOI that the show's sequence turns off and on), BP_CalendarDynamicPOISelect2 its own JS01 plot, and
// BP_CalendarDynamicPOIMultiple_2 the five BP_Jerky_Head foundations on JH01. All of them start disabled, so without these names
// there is no stage and no heads. One stage name at a time: the first on wins. 🟡 Epic's days per phase aren't recorded (the
// stage was built up from the update's day to the first show): Core serves JS01 from the update's day, JS02 a day later, JS03
// from 9 hours before the first show to the season's end, and JH01 from the update's day (the challenges' Astro heads).
const jerkyStageAts = [jerkyStart, jerkyStart + 86400000, jerkyShowAts[0] - 9 * 3600000];
export const jerkyStage = (phase) => `JS0${phase}`;
export const jerkyHeads = "JH01";
const jerkyStageSteps = [
  ...jerkyStageAts.map((at, index) => step(`stage${index + 1}`, index === 2 ? "The stage north of Sweaty Sands, finished"
    : `The stage north of Sweaty Sands, built up (phase ${index + 1})`, [jerkyStage(index + 1)], at, jerkyStageAts[index + 1] ?? null)),
  step("heads", "The five giant Astro heads", [jerkyHeads], jerkyStart, null)
];
const jerkyShowSteps = [...jerkyStageSteps, ...jerkyShowAts.flatMap((showAt, index) => {
  const show = index + 1;
  const countdownFrom = index ? jerkyShowAts[index - 1] + jerkyShowMs : jerkyStart;
  return [
    step(`countdown${show}`, `The countdown to show ${show}`, show === 1 ? [jerkyCountdown(1)] : [jerkyCountdown(show), jerkyCountdown(1)], countdownFrom, showAt),
    step(`level${show}`, `Show ${show}'s level, from the playlist's 30 minutes before`, [jerkyLevel], showAt - jerkyDoorsMs, showAt + jerkyShowMs),
    step(`show${show}`, `Show ${show}: Astronomical`, show === 1 ? [jerkyEvent, jerkyShow(1)] : [jerkyEvent, jerkyShow(1), jerkyShow(show)], showAt, showAt + jerkyShowMs)
  ];
})];
// 12.61's The Device (events/thedevice.js): Epic's one show, Monday 15 June 2020 at 2 PM ET (18:00 UTC; the countdown at The Agency
// ran to 2:05 PM by the Fortnite Wiki, after delays from 4 and 6 June), the event's playlist from 30 minutes before (Epic asked
// players to join early). The show lasts 485.5 s from FSCN01's begin (BP_Fritter_Script's sequence); its match then flies the
// event's bus (48 s) and sends the players back to the menu 45 to 60 s on (SetReturnToMainMenuDelay(45, 60)), so FLL01 (the level the
// match still reads) stays 🟡 48 + 60 s past the show (Core's sum of the script's values), while the event's playlist, FSCN01, FCH01
// and the lobby's lock end with the show: a player back from it finds the normal playlists and AgnSwp_PE. The countdowns (FCD01 at The Agency and on Midas' desk, FLCD01 in the Play tab) were up in
// the lobby by Update v12.60 (Newsweek, 20 May 2020: "visible in the main lobby and on Midas' desk"): 🟡 from 20 May 2020, 08:00 UTC.
// The lobby's cables (FEC01 to FEC03, events.js): the first red cables in the Battle Pass tab on Friday 8 May 2020 (Millenium,
// 9 May: "this Friday"; 🟡 14:00 UTC), 🟡 phase 2 on 17 May (the Fortnite Wiki's "first change" date; not otherwise recorded),
// phase 3 with cables in the Play tab on Tuesday 19 May 2020, 14:00 UTC (freegametips, 19 May: 16:00 Spanish time); they stay to the
// season's end (🟡 nothing switches them off). 🟡 The device's stages (FLA01) from the first cables to the show (Epic's window isn't
// recorded), its aftermath (FLA02) from the show's end, as AgnSwp_PE; and from then the storm's water wall (FSGA01, read by the
// match's server, events.js) on every playlist but the event's, to Season 13 (the season's last build, so to the end).
// The countdown (FCD01) to the show, its level (FLL01) from the playlist's 30 minutes before to the show's end, and from the show's
// start to its end FSCN01 (BP_Fritter_Script's show, 485.5 s from its begin time, the sequence's time 0) and FCH01 (the hologram's
// hold). From the show's end on, AgnSwp_PE: the destroyed Agency on every playlist (Epic's until Season 13, 17 June 2020; 12.61 is the
// season's last build, so to the end).
export const deviceShowAt = Date.parse("2020-06-15T18:00:00.000Z");
export const deviceShowMs = 485500;
export const deviceMatchEndMs = (48 + 60) * 1000;
export const deviceDoorsMs = 30 * 60000;
export const deviceStart = Date.parse("2020-05-20T08:00:00.000Z");
export const deviceCablesAt = [Date.parse("2020-05-08T14:00:00.000Z"), Date.parse("2020-05-17T14:00:00.000Z"), Date.parse("2020-05-19T14:00:00.000Z")];
const deviceSteps = [
  ...deviceCablesAt.map((at, index) => step(`cables${index + 1}`, `The lobby's cables, phase ${index + 1}`, [lobbyCablePhase(index + 1)], at, null)),
  step("stages", "The Doomsday device in Midas' room charging up", [lobbyDeviceStages], deviceCablesAt[0], deviceShowAt),
  step("countdown", "The countdowns to The Device (The Agency, Midas' desk, the Play tab)", [fritterCountdown, lobbyCountdown], deviceStart, deviceShowAt),
  step("level", "The Device's level, from the playlist's 30 minutes before", [fritterLevel], deviceShowAt - deviceDoorsMs, deviceShowAt + deviceShowMs + deviceMatchEndMs),
  step("show", "The Device", [fritterEvent, fritterHold], deviceShowAt, deviceShowAt + deviceShowMs),
  step("after", "The Agency destroyed, the device spent and the storm turned to water, after The Device",
    [agencySwapAfterDevice, lobbyDeviceAftermath, waterStormAfterDevice], deviceShowAt + deviceShowMs, null)
];
// 11.50's Lodge turning to gold (events/goldlodge1150.js): BP_CalendarDynamicPOISelect_P1's calendar names, GP2 to GP5.
export const goldLodgePhase = (phase) => `GP${phase}`;
// 🟡 A phase a day from 16 February 2020 (the Season 2 teasers' start), 14:00 UTC; Epic's own days aren't recorded.
const goldLodgeStart = Date.parse("2020-02-16T14:00:00.000Z");
const goldLodgeDayMs = 86400000;
// 10.40's Block (events/block.js): SLAB_1 Block_25x25_Athena_DeadlyArena (Athena/Maps/Block/10_40), the Fortnite Wiki's "The
// Block was changed to a Pandora Themed Block by Sunday" on Update v10.40's day; up from the lap's first day, as 10.30's.
const blockBuilds1040 = [["2019-08-01", "Deadly Arena, by Sunday"]];
// The floating island (events/seasonx.js riftZones1030, riftZones1031, riftZones1040): the Fortnite Wiki's Season X
// timeline, "September 3rd 2019: The Floating Island from Season 6 has re-appeared just northwest of Fatal Fields", moving a
// little each day until "October 13th 2019: ... It has nearly reached it's starting point". BP_NewIslandScripting places it
// by the share of RBFI's window gone, so its window is that one loop: 🟡 3 September 00:00 UTC to 15 October 2019 (the
// black hole's end, Chapter 1's), so that it nearly closes the loop on The End's day.
const floatingIslandAt = Date.parse("2019-09-03T00:00:00.000Z");
const floatingIslandEnd = Date.parse("2019-10-15T00:00:00.000Z");
// The End (10.40, events/theend.js has how 10.40 plays it and the sources): 13 October 2019, 2 PM ET (18:00 UTC), the
// Fortnite Wiki's The End (Chapter 1) and Season X's timeline.
// - NN1, the lead-up, from the wiki's "October 5th 2019: An eight-day countdown has appeared above The Rocket at Dusty Depot
//   and on TVs across the map" (🟡 the day's 18:00 UTC, eight days before) to the launch: BP_Generic_TimerManager counts its
//   TimeUntilEnd on the rocket's hologram, and BP_NightNight_Scripting acts on its last 30 minutes and 120 s.
// - RKT_WRHS_Final, the warehouse's final state and Dusty Depot's klaxons, from the wiki's "October 10th 2019: Sirens can now
//   be heard every minute" (🟡 00:00 UTC) to the launch: BP_NightNight_Countdown_Audio sounds the launch warning when it ends.
// - NNL (NightNightSequenceMap streamed in) from the lead-up's last 30 minutes (the Blueprint's own 30-minute mark, as 9.40's
//   CVDL; 🟡 no source gives Epic's) to the event's end.
// - NN0, the event: BP_NightNight_Scripting starts its sequence (NightNight_Animation_Master, playback 0 to 6,840,000 at
//   24,000 ticks a second: 285 s) DelaySequenceStart (30 s) after NN0's start, so the event is 315 s; a match that joins later
//   than ActualPointOfNoReturn (255 s) returns its players to the menu.
// - RKT_Final, the finished rocket in the grey warehouse (Athena_Warehouse_001_5x9_Rkt_a): Update v10.40's "laser pointers
//   were added to the rocket" (Rocket Stage 7); no 10.40 ran without it, so up from the lap's first day (as 10.10's lab) to
//   the event's end (events/seasonx.js riftZones1040).
// The season's replay ends at 13 October 00:00 UTC (its shop's last day is 12 October), so on Epic's dates The End falls
// 18 hours into the next lap's first day, as it did 73 days and 18 hours after Season X began.
export const theEndAt = Date.parse("2019-10-13T18:00:00.000Z");
const theEndCountdownAt = Date.parse("2019-10-05T18:00:00.000Z");
const theEndKlaxonsAt = Date.parse("2019-10-10T00:00:00.000Z");
const theEndLevelAt = theEndAt - 30 * 60000;
export const theEndSequenceDelayMs = 30000;
export const theEndSequenceMs = 285000;
export const theEndEnd = theEndAt + theEndSequenceDelayMs + theEndSequenceMs;
// 10.10's map (events/seasonx.js): Dusty Depot's lab at its fourth stage and Retail Row's Rift Zone, both Update v10.10's
// (14 August: "A Rift Zone has replaced the Mega Mall POI with Retail Row"; 🟡 on to the season's end: no source dates its
// close). No 10.10 build ran without them, so on the replay they are up from the lap's first day, as 10.10's Block.
// The Block's 9.30 rotation (Fortnite Wiki, The Block, Update v9.30) matches the four placed foundations in order.
// Looming Llama returned June 18 and fills earlier replay days as in 9.20. The dates have no recorded switch hour.
const blockBuilds930 = [["2019-05-09", "Looming Llama"], ["2019-06-25", "Harmony Hotel"],
  ["2019-07-02", "Tricky Tracks"], ["2019-07-09", "Omega Pyramid"]];
const blockSteps = (builds) => builds.map(([day, label], index) => step(`slab${index + 1}`, label, [blockSlab(index + 1)], at7(day),
  index + 1 < builds.length ? at7(builds[index + 1][0]) : null));
// The Ice Storm Challenges (7.20, events/icestorm.js): the Fortnite Wiki's "available from January 19th 2019 to January
// 28th 2019", from the Ice Storm itself (19 January, 11:00 AM PST: "To mark the event, all players were granted the Ice
// Storm Challenges"; 🟡 the end is Core's, the last day's end).
const iceStormChallengesAt = Date.parse("2019-01-19T19:00:00.000Z");
const iceStormChallengesEnd = Date.parse("2019-01-29T00:00:00.000Z");
const blockModes = ["dates", "custom"];
// 7.30's snow (events/icestorm.js iceStormMeltStates): the Ice Storm's snow (SP) as 7.30 shipped with it, from the lap's
// first day to Update v7.30's day (29 January), then its melting (SP1: BP_SnowSetup's Snow_Amount is 1 less SP1's progress
// at a match's start) to the Fortnite Wiki's "February 1st 2019: The snow melted" (🟡 the days', 00:00 UTC: no source
// gives the hours).
const iceStormMeltAt = Date.parse("2019-01-29T00:00:00.000Z");
const iceStormMeltedAt = Date.parse("2019-02-01T00:00:00.000Z");
// 7.30's Showtime (events/festivus.js has how 7.30 plays it). The Fortnite Wiki's Showtime: "aired on February 2nd 2019 at
// 11AM PST and the encore on the same day at 11PM PST", ten minutes each (its end date: 11:10 PM PST); its Pleasant Park:
// "January 29th 2019: A stage is being set up ... February 3rd 2019: The stage at Pleasant Park is now gone". So FLevel
// (the stage) from Update v7.30's day to the encore's end, F0 (the countdown) until each show, F1 the shows' ten minutes
// (🟡 the stage's hours aren't recorded: 00:00 UTC on the 29th, and it goes after the encore). The Showtime Challenges: the
// wiki's "available from January 30th 2019 to February 2nd 2019" (🟡 00:00 UTC of the 30th to the 2nd's end).
const festivusShowAt = Date.parse("2019-02-02T19:00:00.000Z");
const festivusEncoreAt = Date.parse("2019-02-03T07:00:00.000Z");
const festivusShowMs = 10 * 60000;
const festivusStageAt = Date.parse("2019-01-29T00:00:00.000Z");
const showtimeChallengesAt = Date.parse("2019-01-30T00:00:00.000Z");
const showtimeChallengesEnd = Date.parse("2019-02-03T00:00:00.000Z");
// 7.40's Overtime Challenges (events/overtime.js): the Fortnite Wiki's "available from February 14th 2019 to February 28th
// 2019", Update v7.40's day to the season's end (🟡 00:00 UTC; Epic's free Season 8 Battle Pass went to those with 13 done
// "by February 27").
const overtimeChallengesAt = Date.parse("2019-02-14T00:00:00.000Z");
// 8.20's High Stakes Challenges (events/highstakes2019.js): the Fortnite Wiki's "available from March 14th 2019 to March 19th
// 2019" (Limited-Time Events: "The High Stakes event returns, along with its LTM, challenges, and free cosmetics"; 🟡 00:00
// UTC, the last day's end).
const highStakes2019At = Date.parse("2019-03-14T00:00:00.000Z");
const highStakes2019End = Date.parse("2019-03-20T00:00:00.000Z");
// 8.30's Buccaneer's Bounty Challenges (events/buccaneersbounty.js): the Fortnite Wiki's event "April 10th 2019" to "April
// 16th 2019" (🟡 00:00 UTC, to the last day's end). The bundle opens one more challenge each day itself (DaysFromEventStart).
const buccaneersBountyAt = Date.parse("2019-04-10T00:00:00.000Z");
const buccaneersBountyEnd = Date.parse("2019-04-17T00:00:00.000Z");
// 8.40's Air Royale Challenges (events/airroyale.js): the Fortnite Wiki's "available from April 17th 2019 to April 24th
// 2019" (🟡 00:00 UTC, to the last day's end). The bundle opens three more challenges on its third and fifth days itself
// (DaysFromEventStart 2 and 4).
const airRoyaleAt = Date.parse("2019-04-17T00:00:00.000Z");
const airRoyaleEnd = Date.parse("2019-04-25T00:00:00.000Z");
// 8.50's Endgame Challenges (events/endgame.js): the Fortnite Wiki's "available from April 25th 2019 to May 5th 2019" (🟡
// 00:00 UTC, to the last day's end). The bundle opens three more challenges on its third, fifth and seventh days itself
// (DaysFromEventStart 2, 4 and 6).
const endgameAt = Date.parse("2019-04-25T00:00:00.000Z");
const endgameEnd = Date.parse("2019-05-06T00:00:00.000Z");
// 8.51's Season 8 Overtime Challenges (events/extracredit.js): the Fortnite Wiki's "available from May 3rd 2019 to May 8th
// 2019" (🟡 00:00 UTC, to the last day's end, which is Season 8's). The bundle opens two more challenges on its third and
// fifth days itself (DaysFromEventStart 2 and 4).
const extraCreditAt = Date.parse("2019-05-03T00:00:00.000Z");
const extraCreditEnd = Date.parse("2019-05-09T00:00:00.000Z");
// 9.01's Wick's Bounty Challenges (events/wicksbounty.js): the Fortnite Wiki's from May 16th 2019, the mode's first day. Its
// "to May 19th 2019" is contradicted by Epic's 20 May post ("complete challenges to earn ... before it ends"), so 🟡 to the
// end of 21 May, the day before Update v9.10; 00:00 UTC. Every challenge comes with the bundle.
const wicksBountyAt = Date.parse("2019-05-16T00:00:00.000Z");
const wicksBountyEnd = Date.parse("2019-05-22T00:00:00.000Z");
// 9.10's Downtown Drop Challenges (events/downtowndrop.js): the Fortnite Wiki's "available from May 22nd 2019 to June 4th
// 2019", Update v9.10's day to Update v9.20's (🟡 00:00 UTC, no hours recorded). Two challenges come with the bundle, the
// rest a day at a time from the flag's start (DaysFromEventStart).
const downtownDropAt = Date.parse("2019-05-22T00:00:00.000Z");
const downtownDropEnd = Date.parse("2019-06-04T00:00:00.000Z");
// 9.21's Horde Rush Challenges (events/horderush.js): the Fortnite Wiki's "available from June 13th 2019 to June 19th 2019"
// (🟡 00:00 UTC, to the last day's end). Every challenge comes with the bundle.
const hordeRushAt = Date.parse("2019-06-13T00:00:00.000Z");
const hordeRushEnd = Date.parse("2019-06-20T00:00:00.000Z");
// 9.30's 14 Days of Summer (events/fourteendayssummer.js): Content Update v9.30's "The fun begins on June 25, 9 AM Eastern
// Time" (13:00 UTC), a challenge and an unvaulted weapon a day for fourteen days, and the Fortnite Wiki's end, 15 July 2019
// (🟡 to that day's end). Day n's weapon (EventFlag.Unvaulting.Day<n>) is in the loot for 24 hours from day n's start (the
// wiki's "A weapon was unvaulted for 24 hours only").
export const fourteenDaysSummerAt = Date.parse("2019-06-25T13:00:00.000Z");
const fourteenDaysSummerEnd = Date.parse("2019-07-16T00:00:00.000Z");
const summerDayMs = 24 * 60 * 60 * 1000;
// 9.30's map (events/season9map.js has how 9.30 plays it). The Fortnite Wiki's Pressure Plant: "June 25th 2019: Pressure
// Plant was upgraded, and a giant elevator appeared in the middle" (Content Update v9.30's day: TOB01, the construction
// site, and TOB0, stage 0, the elevator), "July 2nd 2019: A robot began construction, with the feet and one part of its
// right leg built" (TOB2: Athena_VCO_Const_Stage_2 is the right foot and calf, Stage_1 the left foot alone; Dexerto's
// report of 2 July, 07:27 UTC, already shows a foot and a leg, and no source has the left foot alone, so TOB1 gets no
// day), 4 July "the second part of its right leg and the first part of its left leg" (TOB3: the left calf and right thigh;
// Dexerto's "3e phase" of 4 July, 12:44 UTC), 6 July the left leg's second part (TOB4: the left thigh), 8 July the torso
// (TOB5), 10 July the left bicep (TOB6), 12 July the right arm (TOB7) and 14 July the left arm (TOB8, 9.30's last stage:
// Stage_8 is the left forearm). BP_CalendarDynamicPOIProgressive takes the first of TOB0 to TOB8 that is active, so each
// stage runs to the next; TOB8 and TOB01 run on to the season's end (9.40's Athena_POI_Foundations has the finished mech,
// Athena_POI_Vol_Const_Cmplt, and the construction site as its own plots). Mega Mall's Upside Down portals (STP): Stranger
// Things 3's premiere, "as of Wednesday morning" (3 July 2019, Engadget), to Update v9.40's day (17 July): 9.40's paks have
// no Athena_POI_Mall_001_ST. 🟡 00:00 UTC each, no hours recorded.
const pressurePlantStages930 = [[0, "2019-06-25", "The elevator"], [2, "2019-07-02", "The feet and the right calf"],
  [3, "2019-07-04", "The left calf and the right thigh"], [4, "2019-07-06", "The left thigh"], [5, "2019-07-08", "The torso"],
  [6, "2019-07-10", "The left bicep"], [7, "2019-07-12", "The right bicep"], [8, "2019-07-14", "The left forearm"]];
const megaMallPortalsAt = Date.parse("2019-07-03T00:00:00.000Z");
const megaMallPortalsEnd = Date.parse("2019-07-17T00:00:00.000Z");
// 9.40's Jetpack (events/jetpack940.js): from The Final Showdown's end, 20 July 2019 18:05 UTC (2:05 PM ET), to Update
// v9.41's day, 23 July (🟡 00:00 UTC).
const jetpack940At = Date.parse("2019-07-20T18:05:00.000Z");
const jetpack940End = Date.parse("2019-07-23T00:00:00.000Z");
// 9.41's Season 9 Overtime Challenges (events/overtime941.js): the Fortnite Wiki's "available from July 23rd 2019 to July
// 31st 2019" (Update v9.41's day; 🟡 00:00 UTC, to the last day's end, which is Season 9's). The bundle opens three more
// challenges on its fourth and seventh days itself (DaysFromEventStart 3 and 6).
const overtime941At = Date.parse("2019-07-23T00:00:00.000Z");
const overtime941End = season9EndDay;
// 9.41's 2nd Birthday (events/birthday941.js): the Fortnite Wiki's 2nd Birthday Challenges, "available from July 25th 2019 to
// July 31st 2019", and Season 9's "Update v9.41 Hotfix (July 25th 2019)": the Birthday Presents and Birthday Cakes (the cakes'
// POI levels name EventFlag.Anniversary2019_BR; 🟡 00:00 UTC, to the season's end), with the birthday bus. The World Cup bus
// flies on 9.41 whenever the birthday bus doesn't (events/battlebus.js: the two are BattleBusOverrides, one at a time).
const birthday941At = Date.parse("2019-07-25T00:00:00.000Z");
// 9.40's Final Showdown (events/finalshowdown.js has how 9.40 and 9.41 play it and the sources): 20 July 2019, 2 PM ET (18:00
// UTC) by the Fortnite Wiki and the press.
// - CDTime and CVD1, the sky platforms' countdown and the lead-up, from Update v9.40's day (17 July; 🟡 00:00 UTC, the day the
//   platforms' countdown is reported) to the fight: both count to their activeUntil.
// - CVDL (DoggusCattus streamed in) from the lead-up's last 30 minutes (BP_CattusDoggus_Scripting's own 30-minute mark: the
//   final circle over Pressure Plant, the time of day; 🟡 no source gives Epic's) to the fight's end.
// - CVD0, the fight: its sequence (Cattus/CattusDoggus, playback 112000 to 7507200 at 24000 ticks a second) is 308 s long,
//   played from its TimeSinceBegin; it ends with it, so a match that starts later doesn't play the sequence past its end.
// - PCVD, after: Pressure Plant's foundations as the fight left them, from the fight's end to the season's end.
const finalShowdownAt = Date.parse("2019-07-20T18:00:00.000Z");
const finalShowdownCountdownAt = Date.parse("2019-07-17T00:00:00.000Z");
const finalShowdownLevelAt = finalShowdownAt - 30 * 60000;
const finalShowdownSequenceMs = 308000;
const finalShowdownEnd = finalShowdownAt + finalShowdownSequenceMs;
// 8.51's Unvaulting (events/unvaulting.js has how 8.51 plays it and the sources). The Fortnite Wiki's Unvaulting: 4 May 2019,
// 2:00 to 2:05 PM ET (18:00 UTC); its Vault: "April 30th 2019: An orange hologram appeared above one of The Vault rune
// slots. May 1st 2019: The fifth rune has appeared above the Volcano ... May 3rd 2019: The fifth and final rune has entered
// The Vault. A 24 hour countdown timer has appeared above The Vault."
// - GWW5 (the fifth rune's hologram) from 30 April to 1 May, GW5 (the rune over the volcano) from 1 May to the countdown
//   (🟡 the days', 00:00 UTC; the rune's end is the countdown's start).
// - GWS1, the countdown, its 24 hours to the event: BP_SnowScripting counts to its activeUntil, so it ends at the event.
// - GWLevel (Next2, the sky above the vault) from the countdown's last 30 minutes (BP_SnowScripting's own 30-minute mark:
//   the time of day, the final circle over the vault) to 15 minutes after the event (🟡 no source gives Epic's).
// - GWS0, the event, from 18:00 for 10 minutes (BP_SnowScripting plays it from its TimeSinceBegin: the gateway's 60 s, the
//   vote's 150 s at most, 35 s to the outro, its 60 s and the storm after; 🟡 the wiki's five minutes are the vote's end).
// - PGW, after: the volcano's ash sky and its three hits (Retail Row, Polar Peak, Tilted Towers), from the event's end to the
//   season's end.
const unvaultingAt = Date.parse("2019-05-04T18:00:00.000Z");
const unvaultingRuneWarmupAt = Date.parse("2019-04-30T00:00:00.000Z");
const unvaultingRuneAt = Date.parse("2019-05-01T00:00:00.000Z");
const unvaultingCountdownAt = unvaultingAt - 24 * 3600000;
const unvaultingLevelAt = unvaultingAt - 30 * 60000;
const unvaultingLevelEnd = unvaultingAt + 15 * 60000;
const unvaultingEnd = unvaultingAt + 10 * 60000;
// The lead-up to Season 8 (events/s8leadup.js has how 7.30 and 7.40 play it, and the sources).
// - EQ, the tremors: from Content Update v7.30's day (5 February: the wiki's "The ground is occasionally shaking and rumbling
//   noises can be heard, which is an earthquake") to the season's end (🟡 00:00 UTC; how long Epic's ran isn't recorded).
// - EQ2, the cracks: 7.40's BP_S8LeadupEvents opens crack n once EQ2 has run its FissureHour[n] hours (0, 56.5, 63.25 ...
//   371.3, 27 of them; the first shows at 56.5). 🟡 It began 12 February 2019 at 09:00 UTC (4 AM ET): the only start that
//   puts the cracks on the Fortnite Wiki's days (two on the 14th, the first southwest of Tomato Temple, ... the 26th through
//   Tilted Towers on the 27th; one off by a day) at the hours Epic's replay of the same Blueprint in 2026 shows (12:30 PM ET
//   for the first, 3:18 PM ET for the 26th); EQ2 then runs to the season's end.
// - EQH, every crack open: from the last crack (371.3 hours in) to the season's end, so a custom EQ2 that ends keeps them.
// - HP, the heat drying the Wailing Woods (7.40's BP_SnowSetup): the wiki's "February 24th 2019: The grass in the west part
//   of Wailing Woods is dying out and turning brown" to "February 27th 2019: ... All of the forest is brown and dried up",
//   then HP1, burnt through, to the season's end (🟡 the days, 00:00 UTC).
const s8TremorsAt = Date.parse("2019-02-05T00:00:00.000Z");
export const s8CracksAt = Date.parse("2019-02-12T09:00:00.000Z");
export const s8FissureHours = [0, 56.5, 63.25, 70.45, 81.4, 93.55, 106, 124.25, 136.1, 156.9, 178, 212.05, 231.95, 239.1, 244.25,
  255.75, 270.1, 277.05, 288.5, 300.55, 318.4, 333, 344.3, 351.05, 355.4, 364.5, 371.3];
// EQ2 shows nothing for its first 56.5 hours (FissureHour[1]): a time the admin picks, or Start now, is the first crack's.
const s8FirstCrackMs = s8FissureHours[1] * 3600000;
// EQ needs an end: its tremors are fractions of its span (BP_S8LeadupEvents' Quakes, the same 50 on 7.30 and 7.40). Without
// one (the admin's times: calendar year 9999) the next tremor is centuries away (PongooDev/CoreV2 #894), so it runs the span
// that puts tremor 21 at the first crack: 22.9 days, Epic's to within two hours. On 7.30 that tremor is what Start now plays.
const s8QuakeAtFirstCrack = 0.4245668;
export const s8TremorsSpanMs = Math.round((s8CracksAt + s8FirstCrackMs - s8TremorsAt) / s8QuakeAtFirstCrack);
const s8CrackedAt = s8CracksAt + s8FissureHours.at(-1) * 3600000;
const s8HeatAt = Date.parse("2019-02-24T00:00:00.000Z");
const s8BurntAt = Date.parse("2019-02-27T00:00:00.000Z");
// 7.20's Ice King and his Ice Storm (events/icestorm.js has how 7.20 plays it). Epic's storm was 19 January 2019, 11:00 AM
// PST (the Fortnite Wiki's Ice Storm; Newsweek: the TVs' countdown "set to expire around 2 p.m. EST on January 19"). Each
// step's names and spacing are 7.20's blueprints': WD0 ends 12 minutes before the storm (BP_MooneyScripting adds 12 minutes
// to its end for the clock, and WD1's default end is 12:00), WD1 runs those 12 minutes, the TVs' Countdown and R0 count to
// the storm. 🟡 Epic's other hours aren't recorded: the sphere is up from the replay's first day (7.20 shipped with it, 15
// January, as the Block's Looming Llama), the Ice King shows in it from Update v7.20's day (🟡 09:00 UTC) to the clock, the
// TVs' warning and countdown from the Wednesday afternoon Newsweek dates them to (16 January, 🟡 2 PM ET), the clock its
// last 24 hours (Fortnite Insider: the sphere "changed to a clock counting down 24 hours"), WD2 the storm's first 10
// minutes, and SP (storm past) from the storm on: a match that starts after it begins under snow. The storm's sequence level
// (LoadSequence) is up with the sphere, from the replay's first day on, idle but for the storm (CoreV2 #490): a client
// sees the storm's sequence only when the server had MooneySequenceMap before the client made it visible (7.20's
// UFortReplicationGraphNode_AlwaysRelevant_ForConnection::GatherActorListsForConnection drops a streaming level it has no
// always-relevant actors for yet, 0x12FFAF0, and puts it back only on one of them flushing its dormancy, 0x1313C00, which
// the awake MooneySequence never does). A match loads it at its start; one that saw it turn on mid-match, as Start now did
// while LoadSequence began 24 hours before the storm, raced its clients' calendar downloads and the server played the storm
// for itself (its storm circle paused) while its players saw nothing. So no admin change turns it on in a running match.
export const iceKingStormAt = Date.parse("2019-01-19T19:00:00.000Z");
const iceKingClockMs = 24 * 3600000;
const iceKingLeadUpMs = 12 * 60000;
const iceKingStormMs = 10 * 60000;

export const datedEvents = [
  { id: "cube", name: "the Cube (5.30 – 5.41)", flag: cubeTurnOn, anchor: "crack", parts: 4, locations: cubeLocations, legs: cubeLegs, stops: cubeStops,
    spawn: "spawn", sink: "lake", sinkLeg: "moveToLake", steps: [
    step("crack", "The sky's crack turns purple", [riftCorrupt], at("08-23", "08:00"), closure),
    step("lightning", "Lightning strikes the hill", [cubeLightning], at("08-23"), closure),
    step("spawn", "The Cube appears (the crack closes)", [cubeTurnOn], closure, null),
    ...runeStops.flatMap(([stop, leave, place], index) => {
      const start = index === 0 ? closure : at(runeStops[index - 1][1]);
      return [step(`moveTo${index + 1}`, `Rolls to rune ${index + 1} (${place})`, [cubeMoveTo(index + 1), cubeStartMove], start, at(stop)),
        step(`rune${index + 1}`, `Prints rune ${index + 1} (${place})`, [cubeRune(index + 1)], at(stop), at(leave))];
    }),
    step("moveToLake", "Rolls to Loot Lake", [cubeMoveToLake, cubeMoveTo(8), cubeStartMove], at(runeStops[6][1]), lakeAt),
    step("lake", "Sinks into Loot Lake", [cubeLake, cubeDestination], lakeAt, null)
  ] },
  // The floating island (6.00 to 6.20, events/island.js): one of its flags at a time, as 6.00's scripting takes the last
  // one that turns on (6.01's, 6.02's and 6.10's the first, once a match). The admin panel puts it straight at any of its
  // stops (datedMoveSchedule).
  { id: "island", name: "the floating island (6.00 – 6.20)", season: 6, flag: islandRune(0), anchor: "lake", parts: 4, locations: islandLocations,
    legs: islandLegs, stops: islandStops, steps: islandSteps, laterFlags: [{ step: "home", firstBuild: islandRune8Build, flags: [islandRune(8)] }] },
  // 6.31's iceberg (events/distantfog.js has how its blueprint plays it): Athena_Background's BP_Distant_Fog slides its
  // SM_Iceberg along the spline while BR_S6_Approach_03 is active, from the preview point (1) toward 6.31's end point, and
  // puts it there at once when BR_S6_Approach_Overlap turns on. 🟡 No source gives Epic's hours: the approach runs from
  // Update v6.31's day (27 November 2018) to the day before Season 6's end, and the overlap the last day, when the iceberg
  // is at the island as Season 7 begins.
  { id: "distantFog", name: "the Ice King's iceberg (6.31)", season: 6, flag: distantFogApproach, anchor: "overlap", parts: 4, steps: [
    step("approach", "The iceberg drifts in toward the island", [distantFogApproach], at6("11-27"), at6("12-05")),
    step("overlap", "The iceberg at the island (6.31's end point)", [distantFogOverlap], at6("12-05"), season6EndDay)
  ] },
  // 6.30's snowstorm (events/distantfog.js): the same BP_Distant_Fog with 6.30's own two events and no iceberg. While
  // BR_S6_Approach_01 is active it slides its SM_Ice_Fog along the spline from the preview point (1) to 6.30's end point
  // (its 6-3EndPoint, 0.4), and BR_S6_Approach_02 puts it there at once; with neither on the actor is hidden. 🟡 The
  // Fortnite Wiki's days, no hours (00:00 UTC, as 6.31's): the approach from Update v6.30's day (14 November 2018) to
  // Update v6.31's (27 November), where 6.30's blueprint ends it and 6.31's iceberg carries on from, and the end point
  // from then to Season 6's end, for the 6.30 players who stay on it. 🟡 CL-4573096's files are the Content Update's (19
  // November, builds/detect.js); no source says whether 14 November's 6.30 already had the snowstorm (the wiki has it
  // "sometime after the Butterfly Event"), so it runs from Update v6.30's day, the day the backend serves 6.30 from.
  { id: "distantFog630", name: "the Ice King's snowstorm (6.30)", season: 6, flag: distantFogApproach630, anchor: "overlap", parts: 4,
    steps: [
      step("approach", "The snowstorm drifts in toward the island", [distantFogApproach630], at6("11-14"), at6("11-27")),
      step("overlap", "The snowstorm at 6.30's end point", [distantFogOverlap630], at6("11-27"), season6EndDay)
    ] },
  // 6.21's Butterfly (events/butterfly.js): opt-in, as the rocket's launch is. Its steps run to the Butterfly, after which
  // the Leaky Lake is POI1's; "Start now" (or any time on the Butterfly's step) plays it then, the crack and drain before it at
  // Epic's spacing.
  // "before" (Core-Backend #354) holds the map in its pre-event state: no steps of its own here, and 6.21 serves POI0 and
  // none of POI1, the crack or the drain whatever their switches say (events/events.js activeEventFlags).
  { id: "butterfly", name: "the Butterfly (6.21)", season: 6, flag: islandPoi(1), anchor: "butterfly", parts: 4,
    modes: ["off", "before", "dates", "custom"], defaultMode: "off", steps: [
      step("deimos", "Fortnitemares' Leaky Lake: the Cube Monsters' days", [islandPoi(0)], season6FirstDay, butterflyAt),
      step("crack", "The Cube cracks (its last crack 8 seconds before the drain)", [islandCrack], butterflyCrackAt, butterflyDrainAt),
      step("drain", "The Cube drains into the lake, a drip each hour", [islandDrain], butterflyDrainAt, butterflyAt),
      step("butterfly", "The Butterfly: the Cube bursts and every player goes to the In-Between and back", [islandPoi(1)], butterflyAt, null)
    ] },
  // On the replay the rift is formed from the lap's start (5.21 shipped with it formed) until the head comes out.
  // High Stakes (5.40, events/highstakes.js; 5.41's paks keep it): from Update v5.40's morning to Update v5.41's.
  { id: "highStakes", name: "High Stakes (5.40 – 5.41)", flag: ltmHeist, anchor: "challenges", parts: 1, challenges: "Schedule_LTM_Heist", steps: [
    step("challenges", "The High Stakes Challenges", [ltmHeist], Date.parse("2018-09-06T08:00:00.000Z"), Date.parse("2018-09-18T08:00:00.000Z"))
  ] },
  // The Birthday Challenges (5.10, Schedule_Birthday2018_BR, events/birthday2018.js; 5.21's paks keep them): the Fortnite
  // Wiki's Fortnite 1st Birthday, 24 July to 7 August 2018 (🟡 days, not hours: midnight UTC, as birthdayEndedAt).
  // The 14 Days of Fortnite (7.10, events/fourteendays.js): Update v7.10's "Starting December 19, log in each day at 9 AM
  // ET(1400 UTC)" to the original end, and the week Epic brought the challenges back (the Fortnite Wiki: "14 Days of
  // Fortnite has been extended for a limited time!", 7 January 2019, "LAST CHANCE", 14 January; 🟡 their hours are Core's,
  // 14:00 UTC and the end of 14 January). Each step serves the challenges' flag and CalendarEvent_Season7_14DaysOfFortnite,
  // the calendar event the bundle names (its CalendarEventName), with their activeSince.
  { id: "fourteenDays", name: "the 14 Days of Fortnite (7.10)", season: 7, flag: ltm14DaysOfFortnite, anchor: "challenges", parts: 2,
    challenges: "Schedule_14DaysOfFortnite", steps: [
      step("challenges", "The 14 Days of Fortnite: a challenge a day and its modes", [ltm14DaysOfFortnite, fourteenDaysCalendarEvent],
        Date.parse("2018-12-19T14:00:00.000Z"), Date.parse("2019-01-02T14:00:00.000Z")),
      step("extended", "The challenges back for a week", [ltm14DaysOfFortnite, fourteenDaysCalendarEvent],
        Date.parse("2019-01-07T14:00:00.000Z"), Date.parse("2019-01-15T00:00:00.000Z"))
    ] },
  // 7.10's holiday decor (events/holidaydecor.js): the Winter Bus and the holiday supply drops from the 14 Days of Fortnite's
  // start (Yahoo, 18 December 2018: players "jump out of a festive Battle Bus"), Update v7.10's "Starting December 19, log
  // in each day at 9 AM ET(1400 UTC)". 🟡 Epic's end isn't recorded: on to the 14 Days' extension's end, 15 January 2019,
  // Update v7.20's day, the last of 7.10's.
  // The island's decor (HLDY_01 to HLDY_07) comes and goes with them: the 14 Days' second challenge, the next day, visits
  // HLDY_07's giant candy canes. 🟡 Epic's own times for the seven aren't recorded.
  { id: "holidayDecor", name: "the holiday Battle Bus, supply drops and decor (7.10)", season: 7, flag: holidayDecor710, anchor: "decor", parts: 2, steps: [
    step("decor", "The Winter Bus, the holiday supply drops and the island's decor", [holidayDecor710, ...holidayDecorProps710], Date.parse("2018-12-19T14:00:00.000Z"),
      Date.parse("2019-01-15T00:00:00.000Z"))
  ] },
  // 6.21's Fortnitemares island decor (events/holidaydecor.js fortnitemaresDecorStates): HW_01 to HW_08, the
  // BP_CalendarProps of 6.21's client map levels, ghosts, pumpkins and gravestones among them. 🟡 Epic's own times for the
  // eight aren't recorded: from 26 October 2018 (00:00 UTC) to Battle Royale's Fortnitemares' end, the Butterfly (Update
  // v6.21's "ends on Sunday, November 4 at 1 PM Eastern Time").
  { id: "fortnitemaresDecor", name: "Fortnitemares' island decor (6.21)", season: 6, flag: fortnitemaresDecor621[0], anchor: "decor", parts: 2, steps: [
    step("decor", "Fortnitemares' island decor: ghosts, jack-o'-lanterns, gravestones, haunted houses", fortnitemaresDecor621,
      Date.parse("2018-10-26T00:00:00.000Z"), butterflyAt)
  ] },
  { id: "birthday", name: "the Birthday Challenges (5.10 – 5.21)", flag: anniversary2018BR, anchor: "challenges", parts: 1,
    challenges: "Schedule_Birthday2018_BR", modes: ["build", "dates", "custom", "off"], defaultMode: "build", steps: [
      step("challenges", "The Birthday Challenges", [anniversary2018BR], Date.parse("2018-07-24T00:00:00.000Z"), Date.parse("2018-08-07T00:00:00.000Z"))
    ] },
  { id: "tomatoRift", name: "Tomato Town's rift (5.21)", flag: tomatoRiftTell, anchor: "event", parts: 2, steps: [
    step("tell", "A rift forms over Uncle Pete's Pizza Pit", [tomatoRiftTell], season5FirstDay, Date.parse("2018-08-19T00:00:00.000Z")),
    step("event", "The rift spits out the stone tomato head", [tomatoRiftEvent], Date.parse("2018-08-19T00:00:00.000Z"), null)
  ] },
  // The Block is the map, not an event: no "off" (it would leave an empty crater no build ever showed), and it is served
  // whatever the Seasonal Events switch and the event mode say (events/block.js).
  { id: "block700", name: "The Block (7.00)", season: 7, flag: blockLanded, anchor: "block", parts: 2, modes: blockModes, steps: [
    step("reels", "Risky Reels stands (the Block hasn't landed)", [blockRiskyReels], season7FirstDay, blockLandsAt),
    step("block", "The Block has landed on Risky Reels (blank, with its signs)", [blockLanded], blockLandsAt, null)
  ] },
  { id: "block710", name: "The Block's community builds (7.10)", season: 7, flag: blockSlab(1), anchor: "slab1", parts: 4, modes: blockModes,
    steps: blockSteps(blockBuilds) },
  { id: "block720", name: "The Block's community builds (7.20)", season: 7, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds720) },
  { id: "block730", name: "The Block's community builds (7.30)", season: 7, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds730) },
  { id: "block740", name: "The Block's community builds (7.40)", season: 7, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds740) },
  { id: "block800", name: "The Block's community builds (8.00)", season: 8, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds800) },
  { id: "block820", name: "The Block's community builds (8.20)", season: 8, flag: blockSlab(1), anchor: "slab1", parts: 3, modes: blockModes,
    steps: blockSteps820 },
  { id: "block830", name: "The Block's community builds (8.30)", season: 8, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds830) },
  { id: "block850", name: "The Block's community builds (8.50)", season: 8, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds850) },
  { id: "block900", name: "The Block's community builds (9.00)", season: 9, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds900) },
  { id: "block910", name: "The Block's community builds (9.10)", season: 9, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds910) },
  { id: "block920", name: "The Block's community builds (9.20, 9.21)", season: 9, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds920) },
  { id: "block930", name: "The Block's community builds (9.30)", season: 9, flag: blockSlab(1), anchor: "slab1", parts: 4, modes: blockModes,
    steps: blockSteps(blockBuilds930) },
  { id: "block940", name: "The Block's community builds (9.40, 9.41)", season: 9, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds940) },
  { id: "block1000", name: "The Block's community builds (10.00)", season: 10, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds1000) },
  // 10.00's Urgent Missions (events/seasonx.js): one step each, its flag and its schedule's calendar event.
  { id: "urgentMissions1000", name: "the Urgent Missions (10.00)", season: 10, flag: urgentMission1, anchor: "mission1", parts: 2,
    challenges: "Schedule_BR_S10_Daily_Week01", steps: [
      step("mission1", "B.R.U.T.E. Squad", [urgentMission1, urgentMission1CalendarEvent], urgentMission1At, urgentMission2At),
      step("mission2", "Shootout At Sundown", [urgentMission2, urgentMission2CalendarEvent], urgentMission2At, urgentMission2End)
    ] },
  // 10.00's map (events/seasonx.js): Dusty Depot's lab, stage by stage, and Tilted Town.
  { id: "riftZones1000", name: "Season X's map: Dusty Depot's lab and Tilted Town (10.00)", season: 10, flag: tiltedTown, anchor: "tiltedTown", parts: 4, steps: [
      step("lab1", "Dusty Depot: the lab inside the grey warehouse", [dustyDepotLab(1)], at10("2019-08-04"), at10("2019-08-06")),
      step("lab2", "Dusty Depot: the grey warehouse rebuilt", [dustyDepotLab(2)], at10("2019-08-06"), at10("2019-08-08")),
      step("lab3", "Dusty Depot: the satellite and the second floor", [dustyDepotLab(3)], at10("2019-08-08"), at10("2019-08-14")),
      step("lab4", "Dusty Depot: the lab updated again", [dustyDepotLab(4)], at10("2019-08-14"), null),
      step("tiltedTown", "Tilted Town, the Wild West Rift Zone", [tiltedTown], at10("2019-08-06"), at10("2019-09-21"))
    ] },
  { id: "block1010", name: "The Block's community builds (10.10)", season: 10, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds1010) },
  { id: "urgentMissions1010", name: "the Urgent Missions (10.10)", season: 10, flag: urgentMission1, anchor: "mission1", parts: 4,
    challenges: "Schedule_BR_S10_Daily_Week01", steps: [
      step("mission1", "B.R.U.T.E. Squad", [urgentMission1, urgentMission1CalendarEvent], urgentMission1At, urgentMission2At),
      step("mission2", "Shootout At Sundown", [urgentMission2, urgentMission2CalendarEvent], urgentMission2At, urgentMission2End),
      step("mission3", "The Leftovers", [urgentMission3, urgentMission3CalendarEvent], urgentMission3At, urgentMission4At),
      step("mission4", "Junk Storm", [urgentMission4, urgentMission4CalendarEvent], urgentMission4At, urgentMission4End)
    ] },
  { id: "riftZones1010", name: "Season X's map: Dusty Depot's lab and Retail Row (10.10)", season: 10, flag: retailRow, anchor: "retailRow", parts: 2, steps: [
      step("lab4", "Dusty Depot: the lab updated again", [dustyDepotLab(4)], season10FirstDay, null),
      step("retailRow", "Retail Row, the Fiends' Rift Zone over Mega Mall", [retailRow], season10FirstDay, null)
    ] },
  { id: "block1020", name: "The Block's community builds (10.20)", season: 10, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds1020) },
  { id: "urgentMissions1020", name: "the Urgent Missions (10.20)", season: 10, flag: urgentMission1, anchor: "mission1", parts: 6,
    challenges: "Schedule_BR_S10_Daily_Week01", steps: [
      step("mission1", "B.R.U.T.E. Squad", [urgentMission1, urgentMission1CalendarEvent], urgentMission1At, urgentMission2At),
      step("mission2", "Shootout At Sundown", [urgentMission2, urgentMission2CalendarEvent], urgentMission2At, urgentMission2End),
      step("mission3", "The Leftovers", [urgentMission3, urgentMission3CalendarEvent], urgentMission3At, urgentMission4At),
      step("mission4", "Junk Storm", [urgentMission4, urgentMission4CalendarEvent], urgentMission4At, urgentMission5At),
      step("mission5", "Catastrophic", [urgentMission5, urgentMission5CalendarEvent], urgentMission5At, urgentMission6At),
      step("mission6", "The Return", [urgentMission6, urgentMission6CalendarEvent], urgentMission6At, urgentMission6End)
    ] },
  { id: "riftZones1020", name: "Season X's map: Dusty Depot's lab (10.20)", season: 10, flag: dustyDepotLab(4), anchor: "lab4", parts: 1, steps: [
      step("lab4", "Dusty Depot: the lab updated again", [dustyDepotLab(4)], season10FirstDay, null)
    ] },
  { id: "block1030", name: "The Block's community builds (10.30)", season: 10, flag: blockSlab(1), anchor: "slab1", parts: 2, modes: blockModes,
    steps: blockSteps(blockBuilds1030) },
  { id: "urgentMissions1030", name: "the Urgent Missions (10.30)", season: 10, flag: urgentMission1, anchor: "mission1", parts: 7,
    challenges: "Schedule_BR_S10_Daily_Week01", steps: [
      step("mission1", "B.R.U.T.E. Squad", [urgentMission1, urgentMission1CalendarEvent], urgentMission1At, urgentMission2At),
      step("mission2", "Shootout At Sundown", [urgentMission2, urgentMission2CalendarEvent], urgentMission2At, urgentMission2End),
      step("mission3", "The Leftovers", [urgentMission3, urgentMission3CalendarEvent], urgentMission3At, urgentMission4At),
      step("mission4", "Junk Storm", [urgentMission4, urgentMission4CalendarEvent], urgentMission4At, urgentMission5At),
      step("mission5", "Catastrophic", [urgentMission5, urgentMission5CalendarEvent], urgentMission5At, urgentMission6At),
      step("mission6", "The Return", [urgentMission6, urgentMission6CalendarEvent], urgentMission6At, urgentMission7At),
      step("mission7", "Summer Slurp", [urgentMission7, urgentMission7CalendarEvent], urgentMission7At, urgentMission7End)
    ] },
  { id: "riftZones1031", name: "Season X's map: Gotham City and the floating island (10.31)", season: 10, flag: gothamCity, anchor: "gotham", parts: 2, steps: [
      step("gotham", "Gotham City, the Fortnite X Batman Rift Zone over Tilted Town", [gothamCity], gotham1031At, null),
      step("island", "The floating island back, on its loop over the map", [floatingIsland], floatingIslandAt, floatingIslandEnd)
    ] },
  { id: "urgentMissions1031", name: "the Urgent Missions (10.31)", season: 10, flag: urgentMission1, anchor: "mission1", parts: 8,
    challenges: "Schedule_BR_S10_Daily_Week01", steps: [
      step("mission1", "B.R.U.T.E. Squad", [urgentMission1, urgentMission1CalendarEvent], urgentMission1At, urgentMission2At),
      step("mission2", "Shootout At Sundown", [urgentMission2, urgentMission2CalendarEvent], urgentMission2At, urgentMission2End),
      step("mission3", "The Leftovers", [urgentMission3, urgentMission3CalendarEvent], urgentMission3At, urgentMission4At),
      step("mission4", "Junk Storm", [urgentMission4, urgentMission4CalendarEvent], urgentMission4At, urgentMission5At),
      step("mission5", "Catastrophic", [urgentMission5, urgentMission5CalendarEvent], urgentMission5At, urgentMission6At),
      step("mission6", "The Return", [urgentMission6, urgentMission6CalendarEvent], urgentMission6At, urgentMission7At),
      step("mission7", "Summer Slurp", [urgentMission7, urgentMission7CalendarEvent], urgentMission7At, urgentMission8At),
      step("mission8", "Gothic", [urgentMission8, urgentMission8CalendarEvent], urgentMission8At, urgentMission8End)
    ] },
  { id: "block1040", name: "The Block's community build (10.40)", season: 10, flag: blockSlab(1), anchor: "slab1", parts: 1, modes: blockModes,
    steps: blockSteps(blockBuilds1040) },
  { id: "urgentMissions1040", name: "the Urgent Missions (10.40)", season: 10, flag: urgentMission1, anchor: "mission1", parts: 10,
    challenges: "Schedule_BR_S10_Daily_Week01", steps: [
      step("mission1", "B.R.U.T.E. Squad", [urgentMission1, urgentMission1CalendarEvent], urgentMission1At, urgentMission2At),
      step("mission2", "Shootout At Sundown", [urgentMission2, urgentMission2CalendarEvent], urgentMission2At, urgentMission2End),
      step("mission3", "The Leftovers", [urgentMission3, urgentMission3CalendarEvent], urgentMission3At, urgentMission4At),
      step("mission4", "Junk Storm", [urgentMission4, urgentMission4CalendarEvent], urgentMission4At, urgentMission5At),
      step("mission5", "Catastrophic", [urgentMission5, urgentMission5CalendarEvent], urgentMission5At, urgentMission6At),
      step("mission6", "The Return", [urgentMission6, urgentMission6CalendarEvent], urgentMission6At, urgentMission7At),
      step("mission7", "Summer Slurp", [urgentMission7, urgentMission7CalendarEvent], urgentMission7At, urgentMission8At),
      step("mission8", "Gothic", [urgentMission8, urgentMission8CalendarEvent], urgentMission8At, urgentMission9At),
      step("mission9", "Ready or not...", [urgentMission9, urgentMission9CalendarEvent], urgentMission9At, urgentMission10At),
      step("mission10", "Last Stop", [urgentMission10, urgentMission10CalendarEvent], urgentMission10At, null)
    ] },
  { id: "riftZones1030", name: "Season X's map: the floating island (10.30)", season: 10, flag: floatingIsland, anchor: "island", parts: 1, steps: [
      step("island", "The floating island back, on its loop over the map", [floatingIsland], floatingIslandAt, floatingIslandEnd)
    ] },
  { id: "riftZones1040", name: "Season X's map: the rocket and the floating island (10.40)", season: 10, flag: theEndRocket, anchor: "rocket", parts: 2, steps: [
      step("rocket", "Dusty Depot: the finished rocket in the grey warehouse", [theEndRocket], season10FirstDay, theEndEnd),
      step("island", "The floating island back, on its loop over the map", [floatingIsland], floatingIslandAt, floatingIslandEnd)
    ] },
  { id: "overtime1040", name: "the Out of Time Challenges (10.40)", season: 10, flag: lteS10Overtime, anchor: "overtime", parts: 1,
    challenges: "Season10_OT_Schedule", steps: [
      step("overtime", "Out of Time: Season X's overtime challenges", [lteS10Overtime, overtime1040CalendarEvent], overtime1040At, null)
    ] },
  { id: "zoneWars1040", name: "the Zone Wars Challenges (10.40)", season: 10, flag: ltmZebraWallet, anchor: "zoneWars", parts: 1,
    challenges: "BundleSchedule_Event_ZebraWallet", steps: [
      step("zoneWars", "Zone Wars: the community LTMs' challenges", [ltmZebraWallet, zoneWarsCalendarEvent], zoneWars1040At, zoneWars1040End)
    ] },
  // 11.10's Fortnitemares 2019 (events/fortnitemares2019.js), on as the build ran it unless the admin picks otherwise.
  { id: "fortnitemares2019", name: "Fortnitemares 2019 (11.10)", season: 11, flag: lteFortnitemares2019, anchor: "fortnitemares", parts: 1,
    challenges: "Season11_Schedule_Event_Fortnitemares", modes: ["build", "dates", "custom", "off"], defaultMode: "build", steps: [
      step("fortnitemares", "Fortnitemares: the haunted island and its challenges", [halloween2019, lteFortnitemares2019, fortnitemares2019CalendarEvent],
        fortnitemares2019At, fortnitemares2019End)
    ] },
  { id: "creativeCurse2019", name: "the Creative Curse Challenges (11.10)", season: 11, flag: ltmHyena, anchor: "curse", parts: 1,
    challenges: "BundleSchedule_Event_Hyena", modes: ["build", "dates", "custom", "off"], defaultMode: "build", steps: [
      step("curse", "Creative Curse: the Creative Fortnitemares islands' challenges", [ltmHyena, creativeCurseCalendarEvent], fortnitemares2019At, fortnitemares2019End)
    ] },
  // Not a calendar event: 11.10's loot hotfix (events/fortnitemares2019.js harpoonGunOn) goes by its window.
  { id: "harpoonGun1110", name: "the Harpoon Gun (11.10)", season: 11, flag: "AthenaLootPackages_Client WID_Athena_HappyGhost (hotfix)", anchor: "harpoon", parts: 1, steps: [
      step("harpoon", "The Harpoon Gun is in chests, supply drops and floor loot", ["AthenaLootPackages_Client WID_Athena_HappyGhost (hotfix)"], fortnitemares2019End, null)
    ] },
  // 11.11's Star Wars ship (events/starwars2019.js): one step, the name its loader asks for.
  { id: "starWarsShip1111", name: "the Star Wars ship (11.11)", season: 11, flag: starWarsShip, anchor: "ship", parts: 1, steps: [
      step("ship", "An imperial ship hangs in the sky", [starWarsShip], starWarsShipAt, null)
    ] },
  { id: "galileo1121", name: "the Risky Reels works (11.21)", season: 11, flag: galileoRisky[0], anchor: "trucks", parts: 4, steps: [
      step("trucks", "Trucks and cars block Risky Reels", [galileoRisky[0]], galileoAt("04"), galileoAt("06")),
      step("works", "The trucks are in: the crane and backhoes move the cars", [galileoRisky[1]], galileoAt("06"), galileoAt("08")),
      step("dig", "The cars gone: cones, an excavator and containers", [galileoRisky[2]], galileoAt("08"), null),
      step("posters", "The Star Wars event's posters", [galileoPosters], galileoAt("07"), null)
    ] },
  { id: "galileo1130", name: "the Star Wars event's Risky Reels (11.30)", season: 11, flag: galileoEventStage, anchor: "finished", parts: 3, steps: [
      step("finished", "Risky Reels finished for the event", [galileoEventStage], galileoAt("14"), galileoAt("15")),
      step("crashes", "The TIE fighter crash sites", [galileoCrashes], galileoEventEnd, null),
      step("returned", "Risky Reels back as it was", [galileoRiskyReels], galileoAt("15"), null)
    ] },
  // 11.30's live event (events/galileo2019.js): the lead-up and the show. "Start now" (or any time the admin sets) moves both.
  { id: "galileoLive1130", name: "Live at Risky Reels (11.30)", season: 11, flag: galileoShow, anchor: "event", parts: 2, steps: [
      step("countdown", "The lead-up: night falls over Risky Reels", [galileoLeadUp], galileoAt("14"), galileoShowAt),
      step("event", "Live at Risky Reels: the show, the polls, the trailer, the TIE fighters and the lightsabers", [galileoShow], galileoShowAt, galileoEventEnd)
    ] },
  { id: "galileoChallenges1130", name: "the Star Wars Challenges (11.30)", season: 11, flag: lteGalileo, anchor: "challenges", parts: 1,
    challenges: "Season11_Schedule_Event_Galileo", steps: [
      step("challenges", "The Star Wars Challenges and their feats", [lteGalileo, galileoCalendarEvent, lteGalileoFeats, galileoFeatsCalendarEvent],
        galileoEventEnd, galileoChallengesEnd)
    ] },
  { id: "winterfest1131", name: "Winterfest 2019 (11.31)", season: 11, flag: lteWinterfest, anchor: "lodge", parts: 4,
    challenges: "Season11_Schedule_Event_Winterfest", steps: [
      step("lodge", "Winterfest: the Lodge and its presents and the challenges",
        [lteWinterfest, winterfestCalendarEvent, winterfestTree, holidayDeco, lteWinterfest2019, winterfest2019CalendarEvent], winterfestStart,
        winterfestEnd),
      // 🟡 The bus and drops' hours are the Lodge's: v11.31 brought them, Epic's switch-on time isn't recorded.
      step("holidayBus", "The Winter Bus and the holiday supply drops (BR_Decor_WinterBus, BR_Decor_SupplyDropHoliday)",
        [winterfestHolidayDecor1131], winterfestStart, winterfestEnd),
      step("snowFalling", "Snow starts falling on the island", ["WP1"], winterfestSnowFalling, winterfestSnowHeavy),
      step("snowCover", "A light snow cover on the island", ["WSL0"], winterfestSnowCover, winterfestSnowDeepening),
      step("snowHeavy", "Heavier snowfall", ["WSFX2"], winterfestSnowHeavy, winterfestSnowHeavyEnd),
      step("snowDeepening", "The snow deepens for Christmas", ["WSL1"], winterfestSnowDeepening, winterfestSnowDeep),
      step("snowDeep", "The island under deep snow", ["WSL2"], winterfestSnowDeep, winterfestSnowMelt),
      step("blizzard", "Snow falling at its heaviest", ["WSFX3F"], winterfestBlizzard, winterfestBlizzardEnd),
      step("snowMelt", "The snow melts", ["WSL3"], winterfestSnowMelt, winterfestSnowMelted),
      ...Array.from({ length: winterfestUnvaultDays[1] - winterfestUnvaultDays[0] + 1 }, (_, index) => winterfestUnvaultDays[0] + index)
        .map((day) => step(`unvault${day}`, `Day ${day - 1}'s unvaulted weapon (EventFlag.Unvaulting.Day${day})`, [unvaultingDay(day)],
          winterfestStart + (day - 2) * winterfestDayMs, winterfestStart + (day - 1) * winterfestDayMs))
    ] },
  // 11.50's Love and War (events/loveandwar.js): the Search and Destroy challenges, and with them the Search and Destroy playlists'
  // Original dates (events/ltms.js).
  { id: "loveAndWar1150", name: "Love and War (11.50)", season: 11, flag: ltmSourdropper, anchor: "loveAndWar", parts: 1,
    challenges: "BundleSchedule_Event_Sourdropper", steps: [
      step("loveAndWar", "Love and War: the Search and Destroy challenges", [ltmSourdropper, sourdropperCalendarEvent], loveAndWarStart, loveAndWarEnd)
    ] },
  // 12.21's Spy Games (events/spygames.js): the Spy Games challenges, and with them the Operations' Original dates (events/ltms.js).
  { id: "spyGames1221", name: "Spy Games (12.21)", season: 12, flag: lteSpyGames, anchor: "spyGames", parts: 1,
    challenges: "Schedule_LTM_S12_SpyGames", steps: [
      step("spyGames", "Spy Games: the Operation challenges", [lteSpyGames, spyGamesCalendarEvent], spyGamesStart, spyGamesEnd)
    ] },
  // 12.21's Awaken Oro (events/oro.js): the Oro challenges, free for everyone.
  { id: "oro1221", name: "Awaken Oro (12.21)", season: 12, flag: lteOro, anchor: "oro", parts: 1,
    challenges: "Season12_Schedule_Event_Oro", steps: [
      step("oro", "Awaken Oro: the Oro challenges", [lteOro, oroCalendarEvent], oroStart, oroEnd)
    ] },
  // 12.60's Storm the Agency (events/stormtheagency.js): the Storm the Agency challenges, free for everyone.
  { id: "stormTheAgency1260", name: "Storm the Agency (12.60 – 12.61)", season: 12, flag: lteStormTheAgency, anchor: "stormTheAgency", parts: 1,
    challenges: "Season12_Schedule_Event_StormTheAgency", steps: [
      step("stormTheAgency", "Storm the Agency: the Storm the Agency challenges", [lteStormTheAgency, stormTheAgencyCalendarEvent],
        stormTheAgencyStart, season12EndDay)
    ] },
  // 12.41's Travis Scott's Astronomical (events/astronomical.js): the five shows, and the Astronomical challenges. "Start now" (or any
  // time the admin sets) moves the first show and the others at Epic's spacing after it.
  { id: "astronomical1241", name: "Travis Scott's Astronomical (12.41)", season: 12, flag: jerkyEvent, anchor: "show1", parts: 6,
    steps: jerkyShowSteps },
  // 13.00's flood going down (events/floodwater.js): one water level at a time, each until the next ("Start now" or the admin's time
  // moves the first drop, the later ones at Epic's spacing after it).
  { id: "floodWater1300", name: "The flood going down (13.00 – 13.30)", season: 13, flag: waterLevelEvent(6), anchor: "wl6", parts: 7,
    steps: waterLevelDays.map(({ level, at }, index) => step(`wl${level}`, level === 0 ? "Water level 0: the flood gone, the island's lowest water"
      : `Water level ${level}: the flood a step lower`, [waterLevelEvent(level)], at, waterLevelDays[index + 1]?.at ?? null)) },
  // 13.00's Giant Whirlpool (events/whirlpool.js): from the season's launch to Coral Castle's day, the flood's WL0 (1 August).
  { id: "giantWhirlpool1300", name: "The Giant Whirlpool (13.00 – 13.30)", season: 13, flag: giantWhirlpoolEvent, anchor: "whirlpool", parts: 1,
    steps: [step("whirlpool", "The Giant Whirlpool in the north-west, where Coral Castle came up", [giantWhirlpoolEvent], season13FirstDay,
      waterLevelDays.find(({ level }) => level === 0).at)] },
  // 13.40's lead-up to Nexus War (events/nexuswar.js).
  { id: "nexusWarTeasers1340", name: "The lead-up to Nexus War (13.40)", season: 13, flag: skyRiftEvent, anchor: "rift", parts: 3,
    steps: [step("rift", "The rift in the sky over Catty Corner", [skyRiftEvent], skyRiftStart, season13EndDay),
      step("marks", "The Bifrost's marks east of Weeping Woods", [bifrostMarkEvent], bifrostMarkStart, season13EndDay)] },
  // 14.00's Marvel landmarks (events/nexuswar.js): each comes on its day and stays to the season's end. "Start now" (or the admin's time) moves
  // the first, the later ones at Epic's spacing after it.
  { id: "marvelLandmarks1400", name: "The Marvel landmarks (14.00)", season: 14, flag: landmarkEvent(0), anchor: "truck", parts: 5,
    steps: marvelLandmarkDays.map(({ id, label, at }, index) => step(id, label, [landmarkEvent(index), landmarkRiftEvent(index)], at, season14EndDay)) },
  // 14.00's Stark rift beacons (events/nexuswar.js): one stage at a time, as each grows over its own event's length.
  { id: "starkBeacons1400", name: "The Stark rift beacons (14.00)", season: 14, flag: starkBeaconEvent(0), anchor: "lit", parts: 5,
    steps: starkBeaconDays.map(({ id, label, at }, stage) => step(id, label, [starkBeaconEvent(stage)], at, starkBeaconDays[stage + 1]?.at ?? null)) },
  // 14.00's and 14.10's Galactus in the sky (events/nexuswar.js).
  { id: "galactusSky1400", name: "Galactus in the sky (14.00 – 14.20)", season: 14, flag: galactusEvent, anchor: "coming", parts: 3,
    steps: [step("coming", "A light in the sky, growing until the event", [galactusEvent], galactusStart, galactusEventAt),
      step("close", "The light at its largest", [galactusCloseEvent], galactusEventAt, null)] },
  { id: "galactusSky1430", name: "Galactus in the sky (14.30 – 14.50)", season: 14, flag: galactus1430Event, anchor: "coming", parts: 3,
    steps: [step("coming", "Galactus in the sky, growing until the event", [galactus1430Event], galactusStart, galactusEventAt),
      step("close", "Galactus at his largest", [galactusClose1430Event], galactusEventAt, null)] },
  // 14.50's countdown to the season's event (events/nexuswar.js).
  { id: "galactusSky1460", name: "Galactus in the sky (14.60)", season: 14, flag: galactus1460Event, anchor: "coming", parts: 3,
    steps: [step("coming", "Galactus in the sky, growing until the event", [galactus1460Event], galactusStart, galactusEventAt),
      step("close", "Galactus at his largest", [galactusClose1460Event], galactusEventAt, null)] },
  // 14.60's Battle Bus, third stage (events/nexuswar.js, events/battlebus.js).
  { id: "starkBus1460", name: "The Battle Bus's third stage (14.60)", season: 14, flag: starkBattleBus3, anchor: "ready", parts: 2,
    steps: [step("ready", "The third stage on the Helicarrier's helipad, and in the air", [helipadBus3Event, starkBattleBus3], galactusCountdownAt, season14EndDay)] },
  // 14.60's countdown, on the island and in the lobby. It is the event's own (below) while that is on.
  { id: "galactusCountdown1460", name: "The countdown to Galactus (14.60)", season: 14, flag: galactusCountdownEvent, anchor: "countdown", parts: 2,
    steps: [step("countdown", "The countdown to the season's event", [galactusCountdownEvent, lobbyGalactusCountdown], galactusCountdownAt, galactusEventAt)] },
  // 14.60's The Devourer of Worlds (events/galactus.js), off until the host turns it on: its show locks the lobby to its playlist, and it plays
  // only on a gameserver that runs it.
  { id: "galactusEvent1460", name: "The Devourer of Worlds (14.60)", season: 14, flag: galactusShow, anchor: "show", parts: 4,
    modes: ["off", "dates", "custom"], defaultMode: "off", steps: [
      step("countdown", "The countdown to the event, on the island and in the lobby", [galactusCountdownEvent, lobbyGalactusCountdown], galactusCountdownAt, galactusEventAt),
      step("lead", "The event's last 30 minutes: its playlist alone in the lobby", [galactusLeadUp], galactusEventAt - galactusDoorsMs, galactusEventAt),
      step("show", "The Devourer of Worlds", [galactusShow], galactusEventAt, galactusEventAt + galactusShowMs)
    ] },
  { id: "galactusCountdown1450", name: "The countdown to Galactus (14.50)", season: 14, flag: galactusCountdownEvent, anchor: "countdown", parts: 2,
    steps: [step("countdown", "The countdown to the season's event", [galactusCountdownEvent], galactusCountdownAt, galactusEventAt)] },
  // 14.10's whiteboards at Stark Industries (events/nexuswar.js).
  { id: "starkWhiteboards1410", name: "Tony Stark's whiteboards (14.10 – 14.20)", season: 14, flag: starkWhiteboardEvent(1), anchor: "first", parts: 3,
    steps: [step("first", "The first whiteboards in Stark Industries' workshop", [starkWhiteboardEvent(1)], whiteboardsStart, season14EndDay),
      step("bus", "The whiteboards with the Battle Bus", [starkWhiteboardEvent(2)], busWhiteboardsStart, season14EndDay)] },
  // 14.20's 3rd Birthday (events/birthday1420.js).
  { id: "birthday1420", name: "Fortnite's 3rd Birthday (14.20)", season: 14, flag: anniversary2020BR, anchor: "birthday", parts: 2,
    challenges: "Schedule_Birthday2020_BR", steps: [
      step("birthday", "The 3rd Birthday: its challenges, cakes and Battle Bus", [anniversary2020BR, birthday1420CalendarEvent, birthdayCakesEvent, birthdayBattleBus3rd],
        birthday1420At, birthday1420End)
    ] },
  // 14.40's Fortnitemares: Midas' Revenge (events/midasrevenge.js).
  { id: "midasRevenge1440", name: "Fortnitemares: Midas' Revenge (14.40)", season: 14, flag: fortnitemares2020BR, anchor: "challenges", parts: 2,
    challenges: "Season14_Schedule_Event_Fortnightmares", steps: [
      step("challenges", "The Fortnitemares challenges, and the Ghostbusters' car at Camp Cod", [fortnitemares2020BR, midasRevengeCalendarEvent, ghostbustersCarEvent], midasRevengeAt, midasRevengeEnd)
    ] },
  // 15.00's Legendary Quests (events/legendaryquests.js): a week each.
  { id: "legendaryQuests1500", name: "the Legendary Quests (15.00)", season: 15, flag: legendaryWeekFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [legendaryWeekFlag(week), `CalendarEvent_Season15_Legendary_Week_0${week}`],
      legendaryQuestsAt + (week - 1) * legendaryWeekMs, legendaryQuestsAt + week * legendaryWeekMs)) },
  // 15.10's: six weeks.
  { id: "legendaryQuests1510", name: "the Legendary Quests (15.10)", season: 15, flag: legendaryWeekFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [legendaryWeekFlag(week), `CalendarEvent_Season15_Legendary_Week_0${week}`],
      legendaryQuestsAt + (week - 1) * legendaryWeekMs, legendaryQuestsAt + week * legendaryWeekMs)) },
  // 15.20's: seven weeks.
  { id: "legendaryQuests1520", name: "the Legendary Quests (15.20)", season: 15, flag: legendaryWeekFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6, 7].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [legendaryWeekFlag(week), `CalendarEvent_Season15_Legendary_Week_0${week}`],
      legendaryQuestsAt + (week - 1) * legendaryWeekMs, legendaryQuestsAt + week * legendaryWeekMs)) },
  // 15.21's: nine weeks.
  { id: "legendaryQuests1521", name: "the Legendary Quests (15.21)", season: 15, flag: legendaryWeekFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [legendaryWeekFlag(week), `CalendarEvent_Season15_Legendary_Week_0${week}`],
      legendaryQuestsAt + (week - 1) * legendaryWeekMs, legendaryQuestsAt + week * legendaryWeekMs)) },
  // 15.30's: eleven weeks.
  { id: "legendaryQuests1530", name: "the Legendary Quests (15.30)", season: 15, flag: legendaryWeekFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [legendaryWeekFlag(week), `CalendarEvent_Season15_Legendary_Week_${String(week).padStart(2, "0")}`],
      legendaryQuestsAt + (week - 1) * legendaryWeekMs, legendaryQuestsAt + week * legendaryWeekMs)) },
  // 15.50's: all fifteen weeks.
  { id: "legendaryQuests1550", name: "the Legendary Quests (15.50)", season: 15, flag: legendaryWeekFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [legendaryWeekFlag(week), `CalendarEvent_Season15_Legendary_Week_${String(week).padStart(2, "0")}`],
      legendaryQuestsAt + (week - 1) * legendaryWeekMs, legendaryQuestsAt + week * legendaryWeekMs)) },
  // 16.00's (Chapter 2 Season 6): the four weeks it finishes, from Thursday 18 March 2021, but for Week 3's: it asks for ten colored eggs
  // (ForagedItem.ShieldHops), and 16.00 has no such item yet: its WorldList.ForagedItems.ShieldHops gives a bandage at weight 0. 🟡 They came with the next update.
  { id: "legendaryQuests1600", name: "the Legendary Quests (16.00)", season: 16, flag: season16LegendaryFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 4].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [season16LegendaryFlag(week), `CalendarEvent_Season16_Legendary_Week_0${week}`],
      season16LegendaryQuestsAt + (week - 1) * legendaryWeekMs, season16LegendaryQuestsAt + week * legendaryWeekMs)) },
  // 16.10's (CL-15913292): still the first four, now with Week 3's Bouncy Eggs; Weeks 5 to 12 are "[PH]".
  { id: "legendaryQuests1610", name: "the Legendary Quests (16.10)", season: 16, flag: season16LegendaryFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [season16LegendaryFlag(week), `CalendarEvent_Season16_Legendary_Week_0${week}`],
      season16LegendaryQuestsAt + (week - 1) * legendaryWeekMs, season16LegendaryQuestsAt + week * legendaryWeekMs)) },
  // 16.20's (CL-15987165): six weeks; Weeks 7 to 12 are "[PH]".
  { id: "legendaryQuests1620", name: "the Legendary Quests (16.20)", season: 16, flag: season16LegendaryFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [season16LegendaryFlag(week), `CalendarEvent_Season16_Legendary_Week_0${week}`],
      season16LegendaryQuestsAt + (week - 1) * legendaryWeekMs, season16LegendaryQuestsAt + week * legendaryWeekMs)) },
  // 16.30's (CL-16163563): ten weeks; Weeks 11 and 12 are "[PH]".
  { id: "legendaryQuests1630", name: "the Legendary Quests (16.30)", season: 16, flag: season16LegendaryFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [season16LegendaryFlag(week), `CalendarEvent_Season16_Legendary_Week_${String(week).padStart(2, "0")}`],
      season16LegendaryQuestsAt + (week - 1) * legendaryWeekMs, season16LegendaryQuestsAt + week * legendaryWeekMs)) },
  // 16.40's (CL-16218553): the season's twelve.
  { id: "legendaryQuests1640", name: "the Legendary Quests (16.40)", season: 16, flag: season16LegendaryFlag(1), anchor: "week1", parts: 3,
    steps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((week) => step(`week${week}`, `Week ${week}'s Legendary Quests`, [season16LegendaryFlag(week), `CalendarEvent_Season16_Legendary_Week_${String(week).padStart(2, "0")}`],
      season16LegendaryQuestsAt + (week - 1) * legendaryWeekMs, season16LegendaryQuestsAt + week * legendaryWeekMs)) },
  // 🟡 The hour is Core's, 10 AM ET.
  { id: "weaponHotfix1620", name: "the weapon changes of 15 April 2021 (16.20)", season: 16, flag: weaponHotfixFlag, anchor: "hotfix", parts: 2,
    steps: [step("hotfix", "Stronger Primal Pistols, faster SMGs, better bows and more crafting parts", [weaponHotfixFlag], Date.parse("2021-04-15T14:00:00.000Z"), season16EndDay)] },
  // 🟡 The hour is Core's, 10 AM ET.
  { id: "mayHotfix1630", name: "the loot changes of 3 May 2021 (16.30)", season: 16, flag: mayHotfixFlag, anchor: "hotfix", parts: 2,
    steps: [step("hotfix", "The Tactical Shotgun and the Infantry Rifle, more crafting parts and better loot", [mayHotfixFlag], Date.parse("2021-05-03T14:00:00.000Z"), season16EndDay)] },
  // 6 May 10 AM ET to 13 May 10 AM ET (Epic's post of 6 May 2021, fortnite.com).
  { id: "wildWeek1_1630", name: "Wild Week 1: Fighting Fire with Fire (16.30, 16.40)", season: 16, flag: wildWeek1Flag, anchor: "week", parts: 2,
    steps: [step("week", "Flare Guns, more Firefly Jars and Primal Flame Bows, and a fiercer fire", [wildWeek1Flag], Date.parse("2021-05-06T14:00:00.000Z"), Date.parse("2021-05-13T14:00:00.000Z"))] },
  // 13 May 10 AM ET to 20 May 10 AM ET (Epic's post of 13 May 2021).
  { id: "wildWeek2_1640", name: "Wild Week 2: Fish Fiesta (16.40)", season: 16, flag: wildWeek2Flag, anchor: "week", parts: 2,
    steps: [step("week", "More fishing spots and better catches", [wildWeek2Flag], Date.parse("2021-05-13T14:00:00.000Z"), Date.parse("2021-05-20T14:00:00.000Z"))] },
  // 18 May 10 AM ET to 25 May 9 AM ET, the mode's days.
  { id: "impossibleEscape1640", name: "Impossible Escape (16.40)", season: 16, flag: impossibleEscapeFlag, anchor: "mode", parts: 2,
    steps: [step("mode", "Impossible Escape and its loading screen", [impossibleEscapeFlag, impossibleEscapeCalendarEvent], Date.parse("2021-05-18T14:00:00.000Z"), Date.parse("2021-05-25T13:00:00.000Z"))] },
  // From the season's first day, as its quests' days say; the first opens on 30 March.
  { id: "spireQuests1610", name: "the Spire quests (16.10 to 16.40)", season: 16, flag: spireQuestsFlag, anchor: "quests", parts: 2,
    steps: [step("quests", "The Spire quests", [spireQuestsFlag, "CalendarEvent_Season16_Spire_Challenge"], season16FirstDay, season16EndDay)] },
  // With Week 3's Legendary Quests, which ask for Bouncy Eggs: 1 April, the notes' day, to the 8th.
  { id: "springBreakout1610", name: "Spring Breakout (16.10, 16.20)", season: 16, flag: springBreakoutFlag, anchor: "eggs", parts: 2,
    steps: [step("eggs", "Bouncy Eggs, the Egg Launcher and Webster", [springBreakoutFlag], season16LegendaryQuestsAt + 2 * legendaryWeekMs, season16LegendaryQuestsAt + 3 * legendaryWeekMs)] },
  { id: "movingCircles1610", name: "Moving storm circles (16.10, 16.20)", season: 16, flag: movingCirclesFlag, anchor: "week", parts: 2,
    steps: [step("week", "The last two storm circles move", [movingCirclesFlag], Date.parse("2021-03-30T00:00:00.000Z"), Date.parse("2021-04-06T00:00:00.000Z"))] },
  // 🟡 In the order the press has (Sportskeeda, April 2021: Misty Meadows, Sweaty Sands, Retail Row, all before the next update, 13 April); the days are Core's.
  { id: "fortified1610", name: "the fortified towns (16.10 to 16.40)", season: 16, flag: "FTF01", anchor: "misty", parts: 3,
    steps: [["misty", "Misty Meadows", 1, 3], ["sweaty", "Sweaty Sands", 2, 6], ["retail", "Retail Row", 3, 9]].map(([id, town, number, day]) =>
      step(id, `${town} is fortified`, [`FTF0${number}`], Date.parse(`2021-04-0${day}T14:00:00.000Z`), season16EndDay)) },
  // The hunters' portals (events/hunterportals.js), those each build's island has.
  ...[["hunterPortals1520", "15.20, 15.21", []], ["hunterPortals1530", "15.30", ["mainframe"]], ["hunterPortals1550", "15.50", ["mainframe", "skirmish", "kepler", "smallFry"]]]
    .map(([id, versions, more]) => ({ id, name: `the hunters' portals (${versions})`, season: 15, flag: "WPICK01", anchor: "wombatOpening", parts: 3,
      steps: hunterPortalSteps(["wombat", "cherry", "nightmare", "typhoon", ...more]) })),
  // 15.50's Zero Point (events/zeropoint.js). Its end is the season's, written out: times an admin sets then keep an end the event can run to.
  { id: "zeroPoint1550", name: "the Zero Point destabilizing (15.50)", season: 15, flag: destabilizingZeroPointFlag, anchor: "destabilizing", parts: 2,
    steps: [step("destabilizing", "The Zero Point destabilizes and pulses", [destabilizingZeroPointFlag], destabilizingZeroPointAt, season15EndDay)] },
  // 15.10's Operation: Snowdown, Wakanda Forever and New Year's Eve (events/snowdown.js).
  { id: "operationSnowdown1510", name: "Operation: Snowdown (15.10)", season: 15, flag: operationSnowdownFlag, anchor: "snowdown", parts: 4,
    challenges: "Season15_Schedule_Event_OperationSnowdown", steps: [
      // First, events/snowdown.js counts its days. WSL2 is in it too, so a schedule set before the snow had steps has the snow.
      step("snowdown", "Operation: Snowdown: its quests, the Snowmando outposts, the snow in the south-east and the holiday backgrounds",
        [operationSnowdownFlag, "CalendarEvent_Season15_OperationSnowdown", "HE01", "HE02", "WSL2"], snowdownAt, snowdownEnd),
      step("snowCover", "The south-east under snow before the event, from the update's day", ["WSL2"], snowdownSnowAt, snowdownAt),
      step("snowMelt", "The snow in the south-east melts", ["WSL3"], snowdownEnd, snowdownSnowMelted),
      // 🟡 Epic's days for the trees' and buildings' stages aren't known: all with the event.
      step("holidayTrees", "The holiday trees and decorated buildings on the island", ["Wtr20Tree2", "Wtr20Tree3", "Wtr20Dec1", "Wtr20Dec2"], snowdownAt, snowdownEnd),
      // 🟡 The build has both assets, as Winterfest 2019's had; that they flew this winter isn't in a source read here.
      step("holidayBus", "The Winter Bus and the holiday supply drops (BR_Decor_WinterBus, BR_Decor_SupplyDropHoliday)", [winterfestHolidayDecor1131], snowdownAt, snowdownEnd)
    ] },
  { id: "wakandaForever1510", name: "the Wakanda Forever quests (15.10)", season: 15, flag: wakandaForeverFlag, anchor: "quests", parts: 2,
    challenges: "Season15_Schedule_Event_PlumRetro", steps: [
      step("quests", "The Wakanda Forever quests", [wakandaForeverFlag, "CalendarEvent_Season15_PlumRetro"], wakandaForeverAt, wakandaForeverEnd)
    ] },
  { id: "newYear2021", name: "New Year's Eve (15.10)", season: 15, flag: "NYE", anchor: "newYear", parts: 2,
    steps: [step("newYear", "The countdown and the fireworks at each full hour", ["NYE"], newYear2021At, newYear2021End)] },
  // 14.20's Boost Pad (events/nexuswar.js).
  { id: "llamaRama2020", name: "The Boost Pad (14.20)", season: 14, flag: llamaRamaEvent, anchor: "boostPad", parts: 2,
    steps: [step("boostPad", "The Boost Pad, in place of Fancy View", [llamaRamaEvent], llamaRamaAt, llamaRamaEnd)] },
  // 14.20's hangar at Stark Industries (events/nexuswar.js), and the improved bus in the air (events/battlebus.js).
  { id: "starkHangar1420", name: "Tony Stark's Battle Bus (14.20)", season: 14, flag: starkHangarEvent(1), anchor: "building", parts: 3,
    steps: [step("building", "The Battle Bus on the lift in Stark Industries' hangar", [starkHangarEvent(1), helicarrierBusEvent(1)], busWhiteboardsStart, starkBusAt),
      step("ready", "The improved bus is ready, and flies", [starkHangarEvent(2), helicarrierBusEvent(2), starkBattleBus], starkBusAt, season14EndDay)] },
  // 12.61's The Device (events/thedevice.js): Epic's one show. "Start now" (or any time the admin sets) moves it.
  { id: "theDevice1261", name: "The Device (12.61)", season: 12, flag: fritterEvent, anchor: "show", parts: 4, steps: deviceSteps },
  { id: "astronomicalChallenges1241", name: "The Astronomical challenges (12.41 – 12.61)", season: 12, flag: lteJerkyChallenges, anchor: "challenges", parts: 1,
    challenges: "Season12_Jerky_Schedule", steps: [
      step("challenges", "The Astronomical challenges", [lteJerkyChallenges, jerkyChallengesCalendarEvent], jerkyStart, season12EndDay)
    ] },
  // 12.30's Deadpool takeover (events/donutshop.js).
  { id: "deadpoolTakeover1230", name: "Deadpool's takeover (12.30)", season: 12, flag: "EventFlag.DonutBattleBus", anchor: "takeover", parts: 1, steps: [
      step("takeover", "Deadpool's Battle Bus and supply drops, his backdrop in the item shop",
        ["EventFlag.DonutBattleBus", "EventFlag.Donut"], deadpoolTakeoverStart, deadpoolTakeoverEnd)
    ] },
  // 12.50's Star Wars Day (events/galileo2019.js): the lightsabers' loot weights follow it. Without `challenges`: its flags' switches are
  // 11.30's (events/season4flags.js).
  { id: "starWarsDay1250", name: "Star Wars Day (12.50)", season: 12, flag: lteGalileo, anchor: "sabers", parts: 1, steps: [
      step("sabers", "Lightsabers in chests and floor loot, the Star Wars Challenges and their feats",
        [lteGalileo, galileoCalendarEvent, lteGalileoFeats, galileoFeatsCalendarEvent], starWarsDayStart, starWarsDayEnd)
    ] },
  // 11.50's lead-up to Season 2 (events/goldlodge1150.js): the Lodge on the middle island turning to gold, a phase at a time.
  { id: "goldLodge1150", name: "The Lodge turns to gold (11.50)", season: 11, flag: goldLodgePhase(2), anchor: "phase2", parts: 4, steps: [
    ...[2, 3, 4, 5].map((phase) => step(`phase${phase}`, phase === 2 ? "Phase 2: a file on the Lodge's table and its first gold furniture"
      : phase === 5 ? "Phase 5: every piece of the Lodge's furniture in gold" : `Phase ${phase}: more of the Lodge's furniture in gold`,
      [goldLodgePhase(phase)], goldLodgeStart + (phase - 2) * goldLodgeDayMs, phase === 5 ? null : goldLodgeStart + (phase - 1) * goldLodgeDayMs))
  ] },
  // 10.40's The End (events/theend.js): the countdown, the klaxons, the event's level and the event. "Start now" (or any
  // time on the event's step) plays it then, the steps before it at Epic's spacing.
  { id: "theEnd", name: "The End (10.40)", season: 10, flag: theEndEvent, anchor: "event", parts: 5, steps: [
    step("countdown", "The countdown over the rocket: the lead-up to the launch", [theEndLeadUp], theEndCountdownAt, theEndAt),
    step("klaxons", "Dusty Depot's klaxons and the warehouse opened for the launch", [theEndKlaxons], theEndKlaxonsAt, theEndAt),
    step("level", "The event's level streamed in", [theEndLevel], theEndLevelAt, theEndEnd),
    step("event", "The End: the rocket, the Seven, the meteor and the Zero Point", [theEndEvent], theEndAt, theEndEnd)
  ] },
  { id: "mystery1030", name: "A Meteoric Rise (10.30 – 10.40)", season: 10, flag: s10Mystery, anchor: "mystery", parts: 1,
    challenges: "Season10_Schedule_MysteryMission", steps: [
      step("mystery", "A Meteoric Rise: the Mystery Mission, for Battle Pass owners", [s10Mystery, mysteryCalendarEvent], mystery1030At, null)
    ] },
  { id: "blackMonday1031", name: "the Welcome to Gotham City Challenges (10.31, 10.40)", season: 10, flag: lteBlackMonday, anchor: "gotham", parts: 1,
    challenges: "Season10_Schedule_Event_BlackMonday", steps: [
      step("gotham", "Welcome to Gotham City: Fortnite X Batman's challenges", [lteBlackMonday, blackMondayCalendarEvent], blackMonday1031At, blackMonday1031End)
    ] },
  { id: "pandora1020", name: "the Welcome to Pandora Challenges (10.20 – 10.40)", season: 10, flag: s10Oak, anchor: "pandora", parts: 1,
    challenges: "Season10_Schedule_Event_Oak", steps: [
      step("pandora", "Welcome to Pandora: Fortnite X Mayhem's challenges", [s10Oak, oakCalendarEvent], pandora1020At, pandora1020End)
    ] },
  // 7.20's Ice King (events/icestorm.js): steps that overlap, each a calendar name's own window. Held "before" the event by
  // default (the sphere over Polar Peak and the default modes) until the admin starts it ("Start now", a time, or Epic's
  // dates on the replay); its storm switches Solo, Duos and Squads to the Ice Storm's (events/ltms.js fromIceStorm).
  { id: "iceKing", name: "the Ice King's Ice Storm (7.20)", season: 7, flag: iceKingStorm, anchor: "storm", parts: 6,
    modes: ["before", "dates", "custom"], defaultMode: "before", steps: [
      // First, so the Events page names the step after it that's on (the sphere, the TVs...), not this idle level.
      step("sequence", "The storm's sequence level is loaded", [iceKingLoadSequence], season7FirstDay, null),
      step("sphere", "The ice sphere hangs over Polar Peak", [iceKingLoadLevel], season7FirstDay, null),
      step("iceKing", "The Ice King shows in the sphere", [iceKingVisible], Date.parse("2019-01-15T09:00:00.000Z"), iceKingStormAt - iceKingClockMs),
      step("warning", "The TVs broadcast the weather warning and count down", [iceKingWarning, iceKingCountdown, iceKingCountdownCheck],
        Date.parse("2019-01-16T19:00:00.000Z"), iceKingStormAt),
      step("clock", "The sphere's clock counts down its last day", [iceKingClock], iceKingStormAt - iceKingClockMs, iceKingStormAt - iceKingLeadUpMs),
      step("leadUp", "The last 12 minutes: night falls on the island", [iceKingLeadUp], iceKingStormAt - iceKingLeadUpMs, iceKingStormAt),
      step("storm", "The Ice Storm: the Ice King breaks out and snow covers the island", [iceKingStorm], iceKingStormAt, iceKingStormAt + iceKingStormMs),
      // WDSPAWN with it: the Ice Legion's spawners in the Ice Storm modes from the storm on (CoreV2 #490, events/events.js).
      step("after", "After the storm: the island under snow and the Ice Legion", [iceKingStormPast, iceKingIceLegion], iceKingStormAt, null)
    ] },
  // The Ice Storm Challenges (7.20, events/icestorm.js): one step, the challenges' flag and the bundle's calendar event.
  { id: "iceStorm", name: "the Ice Storm Challenges (7.20)", season: 7, flag: ltmWinterDeimos, anchor: "challenges", parts: 1,
    challenges: "Schedule_WinterDeimos", steps: [
      step("challenges", "The Ice Storm Challenges: more each day", [ltmWinterDeimos, iceStormCalendarEvent], iceStormChallengesAt, iceStormChallengesEnd)
    ] },
  // 7.30's snow after the Ice Storm (events/icestorm.js): under snow, then melting.
  { id: "iceStormMelt", name: "the Ice Storm's snow melting (7.30)", season: 7, flag: iceStormSnowMelt, anchor: "melt", parts: 2, steps: [
    step("snow", "The island under the Ice Storm's snow", [iceKingStormPast], season7FirstDay, iceStormMeltAt),
    step("melt", "The snow melts", [iceStormSnowMelt], iceStormMeltAt, iceStormMeltedAt)
  ] },
  // 7.30's Showtime (events/festivus.js): the stage at Pleasant Park, the countdowns and the two shows. Steps of one name
  // don't overlap, so each is served once at a time.
  { id: "festivus", name: "Showtime, Marshmello's concert (7.30)", season: 7, flag: festivusShow, anchor: "show", parts: 5, steps: [
    step("stage", "The stage stands at Pleasant Park", [festivusLevel], festivusStageAt, festivusEncoreAt + festivusShowMs),
    step("countdown", "The countdown to the show", [festivusCountdown], festivusStageAt, festivusShowAt),
    step("show", "Showtime: Marshmello plays Pleasant Park", [festivusShow], festivusShowAt, festivusShowAt + festivusShowMs),
    step("encoreCountdown", "The countdown to the encore", [festivusCountdown], festivusShowAt + festivusShowMs, festivusEncoreAt),
    step("encore", "The encore", [festivusShow], festivusEncoreAt, festivusEncoreAt + festivusShowMs)
  ] },
  // 7.30's Showtime Challenges (events/festivus.js): one step, the challenges' flag and the bundle's calendar event.
  { id: "showtime", name: "the Showtime Challenges (7.30)", season: 7, flag: lteFestivus, anchor: "challenges", parts: 1,
    challenges: "Schedule_Festivus", steps: [
      step("challenges", "The Showtime Challenges", [lteFestivus, showtimeCalendarEvent], showtimeChallengesAt, showtimeChallengesEnd)
    ] },
  // 7.40's Overtime Challenges (events/overtime.js): one step, the challenges' flag and the bundle's calendar event.
  { id: "overtime", name: "the Overtime Challenges (7.40)", season: 7, flag: lteS7Overtime, anchor: "challenges", parts: 1,
    challenges: "Season7_OT_Schedule", steps: [
      step("challenges", "The Overtime Challenges", [lteS7Overtime, overtimeCalendarEvent], overtimeChallengesAt, season7EndDay)
    ] },
  // 8.20's High Stakes Challenges (events/highstakes2019.js): one step, the challenges' flag and the schedule's calendar event.
  { id: "highStakes2019", name: "the High Stakes Challenges (8.20)", season: 8, flag: ltmHighStakes, anchor: "challenges", parts: 1,
    challenges: "Schedule_LTM_Heist_V2", steps: [
      step("challenges", "The High Stakes Challenges", [ltmHighStakes, highStakes2019CalendarEvent], highStakes2019At, highStakes2019End)
    ] },
  // 8.30's Buccaneer's Bounty Challenges (events/buccaneersbounty.js): one step, the flag and the schedule's calendar event.
  { id: "buccaneersBounty", name: "the Buccaneer's Bounty Challenges (8.30)", season: 8, flag: lteBootyBay, anchor: "challenges", parts: 1,
    challenges: "Schedule_PirateParty", steps: [
      step("challenges", "The Buccaneer's Bounty Challenges", [lteBootyBay, buccaneersBountyCalendarEvent], buccaneersBountyAt, buccaneersBountyEnd)
    ] },
  // 8.40's Air Royale Challenges (events/airroyale.js): one step, the flag and the schedule's calendar event.
  { id: "airRoyale", name: "the Air Royale Challenges (8.40)", season: 8, flag: ltmGoose, anchor: "challenges", parts: 1,
    challenges: "Schedule_LTM_Goose", steps: [
      step("challenges", "The Air Royale Challenges", [ltmGoose, airRoyaleCalendarEvent], airRoyaleAt, airRoyaleEnd)
    ] },
  // 8.50's Endgame Challenges (events/endgame.js): one step, the flag and the schedule's calendar event.
  { id: "endgame", name: "the Endgame Challenges (8.50)", season: 8, flag: ltmAshton, anchor: "challenges", parts: 1,
    challenges: "Schedule_LTM_Ashton", steps: [
      step("challenges", "The Endgame Challenges", [ltmAshton, endgameCalendarEvent], endgameAt, endgameEnd)
    ] },
  // 8.51's Season 8 Overtime Challenges (events/extracredit.js): one step, the flag and the schedule's calendar event.
  { id: "extraCredit", name: "the Season 8 Overtime Challenges (8.51)", season: 8, flag: lteS8ExtraCredit, anchor: "challenges", parts: 1,
    challenges: "Season8_ExtraCredit_Schedule", steps: [
      step("challenges", "The Season 8 Overtime Challenges", [lteS8ExtraCredit, extraCreditCalendarEvent], extraCreditAt, extraCreditEnd)
    ] },
  // 9.01's Wick's Bounty Challenges (events/wicksbounty.js): one step, the flag and the schedule's calendar event.
  { id: "wicksBounty", name: "the Wick's Bounty Challenges (9.01)", season: 9, flag: ltmWax, anchor: "challenges", parts: 1,
    challenges: "Schedule_LTM_Wax", steps: [
      step("challenges", "The Wick's Bounty Challenges", [ltmWax, wicksBountyCalendarEvent], wicksBountyAt, wicksBountyEnd)
    ] },
  // 9.10's Downtown Drop Challenges (events/downtowndrop.js): one step, the flag and the schedule's calendar event.
  { id: "downtownDrop", name: "the Downtown Drop Challenges (9.10)", season: 9, flag: ltmVigilante, anchor: "challenges", parts: 1,
    challenges: "BundleSchedule_Event_VigilanteBoard", steps: [
      step("challenges", "The Downtown Drop Challenges", [ltmVigilante, downtownDropCalendarEvent], downtownDropAt, downtownDropEnd)
    ] },
  // 9.21's Horde Rush Challenges (events/horderush.js): one step, the flag and the schedule's calendar event.
  { id: "hordeRush", name: "the Horde Rush Challenges (9.21 – 9.40)", season: 9, flag: ltmMash, anchor: "challenges", parts: 1,
    challenges: "Schedule_LTM_Mash", steps: [
      step("challenges", "The Horde Rush Challenges", [ltmMash, hordeRushCalendarEvent], hordeRushAt, hordeRushEnd)
    ] },
  // 9.30's 14 Days of Summer (events/fourteendayssummer.js): the challenges' flag and calendar event for the whole event,
  // each day's unvaulted weapon for its day, and from the fifteenth day the huge rubber ducky's last spot.
  { id: "fourteenDaysSummer", name: "the 14 Days of Summer (9.30, 9.40)", season: 9, flag: ltm14DaysOfSummer, anchor: "challenges", parts: 2,
    challenges: "Schedule_14DaysOfSummer", steps: [
      step("challenges", "The 14 Days of Summer: a challenge a day", [ltm14DaysOfSummer, fourteenDaysSummerCalendarEvent],
        fourteenDaysSummerAt, fourteenDaysSummerEnd),
      ...Array.from({ length: 14 }, (_, index) => step(`unvault${index + 1}`, `Day ${index + 1}'s unvaulted weapon`,
        [unvaultingDay(index + 1)], fourteenDaysSummerAt + index * summerDayMs, fourteenDaysSummerAt + (index + 1) * summerDayMs)),
      step("finalDuck", "The huge rubber ducky's last spot", [fourteenDaysSummerFinalDuck], fourteenDaysSummerAt + 14 * summerDayMs,
        fourteenDaysSummerEnd)
    ] },
  // 9.30's map (events/season9map.js): Pressure Plant's construction site, the mech's stages one at a time, and Mega Mall's
  // portals.
  { id: "map930", name: "Pressure Plant's mech and Mega Mall's portals (9.30)", season: 9, flag: pressurePlantSite, anchor: "site", parts: 4, steps: [
    step("site", "Pressure Plant: the construction site over the crater", [pressurePlantSite], Date.parse(`${pressurePlantStages930[0][1]}T00:00:00.000Z`), null),
    ...pressurePlantStages930.map(([stage, day, label], index) => step(`stage${stage}`, `The mech, stage ${stage}: ${label.toLowerCase()}`,
      [pressurePlantStage(stage)], Date.parse(`${day}T00:00:00.000Z`),
      index + 1 < pressurePlantStages930.length ? Date.parse(`${pressurePlantStages930[index + 1][1]}T00:00:00.000Z`) : null)),
    step("portals", "Mega Mall: the Upside Down portals", [megaMallPortals], megaMallPortalsAt, megaMallPortalsEnd)
  ] },
  // 9.40's Jetpack (events/jetpack940.js): one step, the flag.
  { id: "jetpack940", name: "the Jetpack's return (9.40)", season: 9, flag: jetpackFlag, anchor: "jetpack", parts: 1, steps: [
    step("jetpack", "The Jetpack is back in the loot", [jetpackFlag], jetpack940At, jetpack940End)
  ] },
  // 9.41's Season 9 Overtime Challenges (events/overtime941.js): one step, the flag and the schedule's calendar event.
  { id: "overtime941", name: "the Season 9 Overtime Challenges (9.41)", season: 9, flag: lteS9Overtime, anchor: "challenges", parts: 1,
    challenges: "Season9_OT_Schedule", steps: [
      step("challenges", "The Season 9 Overtime Challenges", [lteS9Overtime, overtime941CalendarEvent], overtime941At, overtime941End)
    ] },
  // 9.41's 2nd Birthday (events/birthday941.js): the challenges' and cakes' flag with the schedule's calendar event and
  // the birthday bus (the World Cup bus is 9.41's otherwise: events/battlebus.js).
  { id: "birthday941", name: "the 2nd Birthday (9.41)", season: 9, flag: anniversary2019BR, anchor: "birthday", parts: 1,
    challenges: "Schedule_Birthday2019_BR", steps: [
      step("birthday", "The 2nd Birthday: its challenges, cakes and Battle Bus", [anniversary2019BR, birthday941CalendarEvent, birthdayBattleBus2nd],
        birthday941At, season9EndDay)
    ] },
  // 9.40's Final Showdown (events/finalshowdown.js; 9.41 has only its "after" step on Epic's dates): the countdown, the fight's
  // level, the fight and the island after it. "Start now" (or any time on the fight's step) plays it then, on 9.41 too.
  { id: "finalShowdown", name: "The Final Showdown (9.40, 9.41)", season: 9, flag: finalShowdownEvent, anchor: "event", parts: 4, steps: [
    step("countdown", "The sky platforms' countdown to the fight", [finalShowdownCountdown, finalShowdownLeadUp], finalShowdownCountdownAt, finalShowdownAt),
    step("level", "The fight's level streamed in", [finalShowdownLevel], finalShowdownLevelAt, finalShowdownEnd),
    step("event", "The Final Showdown: the mech against the monster", [finalShowdownEvent], finalShowdownAt, finalShowdownEnd),
    step("after", "After the fight: Pressure Plant as the fight left it", [finalShowdownAfter], finalShowdownEnd, null)
  ] },
  // 8.51's Unvaulting (events/unvaulting.js): the fifth rune, the countdown, the event and the island after it. "Start now"
  // (or any time on the event's step) plays it then, the steps before it at Epic's spacing.
  { id: "unvaulting", name: "the Unvaulting (8.51)", season: 8, flag: unvaultingEvent, anchor: "event", parts: 6, steps: [
    step("runeWarmup", "The fifth rune's hologram over its slot in the Vault", [unvaultingRuneWarmup], unvaultingRuneWarmupAt, unvaultingRuneAt),
    step("rune", "The fifth rune over the volcano: drop items in to fill it", [unvaultingRune], unvaultingRuneAt, unvaultingCountdownAt),
    step("countdown", "The 24-hour countdown over the Vault", [unvaultingCountdown], unvaultingCountdownAt, unvaultingAt),
    step("level", "The sky above the Vault streamed in", [unvaultingLevel], unvaultingLevelAt, unvaultingLevelEnd),
    step("event", "The Unvaulting: the Vault opens, the vote, the eruption", [unvaultingEvent], unvaultingAt, unvaultingEnd),
    step("after", "After the eruption: the ash sky, Retail Row, Polar Peak and Tilted Towers hit", [unvaultingAfter], unvaultingEnd, null)
  ] },
  // The lead-up to Season 8 (events/s8leadup.js): the earthquakes (7.30's tremors, 7.40's cracks), and 7.40's heat.
  { id: "earthquakes", name: "the earthquakes before Season 8 (7.30, 7.40)", season: 7, flag: s8Cracks, anchor: "cracks", parts: 3, steps: [
    step("tremors", "Tremors shake the island", [s8Tremors], s8TremorsAt, null),
    step("cracks", "The ground cracks open, crack by crack (7.40)", [s8Cracks], s8CracksAt, null, s8FirstCrackMs),
    step("cracked", "Every crack open, Tilted Towers' News HQ down (7.40)", [s8Cracked], s8CrackedAt, null)
  ] },
  { id: "s8Heat", name: "the Wailing Woods drying up (7.40)", season: 7, flag: s8Heat, anchor: "heat", parts: 2, steps: [
    step("heat", "The Wailing Woods dry up", [s8Heat], s8HeatAt, s8BurntAt),
    step("burnt", "The Wailing Woods burnt brown", [s8Burnt], s8BurntAt, null)
  ] }
];
export const datedEvent = (id) => datedEvents.find((event) => event.id === id);
export const datedModes = ["dates", "custom", "off"];
export const datedModesOf = (event) => event.modes ?? datedModes;
export const defaultDatedMode = (event) => event.defaultMode ?? "dates";
export const defaultDatedFlags = Object.fromEntries(datedEvents.map((event) => [event.id, { mode: defaultDatedMode(event), schedule: [] }]));

const validTime = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));
const iso = (ms) => new Date(ms).toISOString();
const minScale = 0.001;
const maxScale = 10;

// A schedule list [{step, startAt, endAt}] checked: each step of the event once, startAt a time, endAt null or a time after
// it. Returns it normalized (ISO, in the event's step order), or null.
export function validDatedSchedule(event, list) {
  if (!Array.isArray(list)) return null;
  const byStep = new Map();
  for (const item of list) {
    const own = event.steps.find(({ id }) => id === item?.step);
    if (!own || byStep.has(own.id) || !validTime(item.startAt)) return null;
    if (item.endAt !== null && item.endAt !== undefined && (!validTime(item.endAt) || Date.parse(item.endAt) <= Date.parse(item.startAt))) return null;
    byStep.set(own.id, { step: own.id, startAt: iso(Date.parse(item.startAt)), endAt: item.endAt == null ? null : iso(Date.parse(item.endAt)) });
  }
  return event.steps.filter(({ id }) => byStep.has(id)).map(({ id }) => byStep.get(id));
}

// Every step at Epic's spacing from one step's start: {startAt, step (default the event's anchor), scale (1: Epic's
// spacing, 0.5: twice as fast)}. startAt is when the step shows: its flag starts its lead before. A step that ran on to the
// season's end stays on.
export function shiftedDatedSchedule(event, { startAt, step: anchorId = event.anchor, scale = 1 } = {}) {
  const anchor = event.steps.find(({ id }) => id === anchorId);
  const factor = Number(scale);
  if (!anchor || !validTime(startAt) || !Number.isFinite(factor) || factor < minScale || factor > maxScale) return null;
  const start = Date.parse(startAt);
  const shift = (ms, lead = 0) => iso(start + Math.round((ms + lead - anchor.start - anchor.lead) * factor) - lead);
  return event.steps.map(({ id, start: own, end, lead }) => ({ step: id, startAt: shift(own, lead), endAt: end === null ? null : shift(end) }));
}

// The schedule input for an event: {startAt, step, scale} replaces every step's times; a list [{step, startAt, endAt}] sets
// those steps' over the current ones (or over seed, the steps' times now, when there are none yet; both times null removes
// a step's); null clears them. Returns the new schedule, or null when the input isn't one.
export function datedSchedulePatch(event, value, current = [], seed = []) {
  if (value === null) return [];
  if (Array.isArray(value)) {
    const base = new Map((current.length ? current : seed).map((entry) => [entry.step, entry]));
    for (const item of value) {
      if (!event.steps.some(({ id }) => id === item?.step)) return null;
      if (item.startAt === null && item.endAt === null) base.delete(item.step);
      else base.set(item.step, item);
    }
    return validDatedSchedule(event, [...base.values()]);
  }
  if (value && typeof value === "object") return shiftedDatedSchedule(event, value);
  return null;
}

// The events config's datedFlags: {<event>: {mode, schedule}}, each merged over the current one; a bad mode or schedule
// keeps the current.
export function sanitizeDatedFlags(value, current = defaultDatedFlags) {
  const result = {};
  for (const event of datedEvents) {
    const own = current?.[event.id];
    const modes = datedModesOf(event);
    const next = { mode: modes.includes(own?.mode) ? own.mode : defaultDatedMode(event), schedule: validDatedSchedule(event, own?.schedule ?? []) ?? [] };
    const input = value?.[event.id];
    if (input && typeof input === "object" && !Array.isArray(input)) {
      if (modes.includes(input.mode)) next.mode = input.mode;
      if (input.schedule === null) next.schedule = [];
      else if (input.schedule !== undefined) next.schedule = validDatedSchedule(event, input.schedule) ?? next.schedule;
    }
    result[event.id] = next;
  }
  return result;
}

export const datedSettings = (config) => sanitizeDatedFlags(config?.datedFlags);

// Epic's steps on the replay's lap that holds now, as real times: lapStart is the real time that lap began. The replay is
// the event's season's (momentNowMs: that season's moment now, store/itemshop.js seasonMoment).
const lapOf = (event, nowMs, momentNowMs) => {
  const [first, end] = daysOf(event);
  const cycle = end - first;
  return { cycle, first, end, lapStart: nowMs - ((((momentNowMs - first) % cycle) + cycle) % cycle) };
};
export function datedStepsThisLap(event, nowMs, momentNowMs) {
  const { lapStart, first, end: seasonEnd } = lapOf(event, nowMs, momentNowMs);
  const real = (ms) => lapStart + (ms - first);
  return event.steps.map(({ id, start, end }) => ({ step: id, startAt: iso(real(start)), endAt: iso(real(end ?? seasonEnd)) }));
}

// An event as a build has it: its steps with the flags that build's files give them (an event's laterFlags: a step's
// flags from a build on, the newest that holds). An event without any is itself on every build.
export function datedEventOn(event, changelist) {
  const build = Number(changelist);
  const later = (event.laterFlags ?? []).filter(({ firstBuild }) => Number.isInteger(build) && build >= firstBuild);
  if (!later.length) return event;
  const flagsOf = (id) => later.filter(({ step: own }) => own === id).sort((a, b) => b.firstBuild - a.firstBuild)[0]?.flags;
  return { ...event, steps: event.steps.map((own) => (flagsOf(own.id) ? { ...own, flags: flagsOf(own.id) } : own)) };
}

// The modes that schedule none of an event's steps: "off", "build" (the build serves the flag itself) and the Butterfly's
// "before" (the build holds its pre-event state, events/events.js activeEventFlags).
const unscheduledModes = ["off", "build", "before"];

// The event's windows [{eventType, since, until (ms, Infinity: for good)}] by its mode: Epic's dates on the laps around
// now, or the admin's times (none in the unscheduled modes).
export function datedWindows(event, setting, nowMs, momentNowMs) {
  if (unscheduledModes.includes(setting.mode)) return [];
  if (setting.mode === "custom") {
    return setting.schedule.flatMap(({ step: id, startAt, endAt }) => event.steps.find((own) => own.id === id).flags
      .map((eventType) => ({ eventType, since: Date.parse(startAt), until: endAt === null ? Infinity : Date.parse(endAt) })));
  }
  const { cycle, lapStart, first, end: seasonEnd } = lapOf(event, nowMs, momentNowMs);
  return [lapStart - cycle, lapStart, lapStart + cycle].flatMap((lap) => event.steps.flatMap(({ flags, start, end }) => flags.map((eventType) =>
    ({ eventType, since: lap + (start - first), until: lap + ((end ?? seasonEnd) - first) }))));
}

// Windows as calendar parts [{validFrom (ms), events: [{eventType, activeSince, activeUntil}]}], from the part that holds
// now on (the next `count` changes), each event once, without the skipped flags.
export function datedParts(windows, nowMs, count, skip = new Set()) {
  const kept = windows.filter(({ eventType }) => !skip.has(eventType));
  const eventsAt = (t) => {
    const seen = new Set();
    return kept.filter(({ eventType, since, until }) => t >= since && t < until && !seen.has(eventType) && seen.add(eventType))
      .map(({ eventType, since, until }) => ({ eventType, activeSince: iso(since), activeUntil: until === Infinity ? eventsActiveUntil : iso(until) }));
  };
  const boundaries = [...new Set(kept.flatMap(({ since, until }) => [since, until]))].filter((t) => Number.isFinite(t) && t > nowMs)
    .sort((a, b) => a - b).slice(0, count);
  return [{ validFrom: -Infinity, events: eventsAt(nowMs) }, ...boundaries.map((t) => ({ validFrom: t, events: eventsAt(t) }))];
}

// Rolling the Cube to its next location (Core-Backend #322). The game moves it by its calendar events alone:
// Athena/Prototype/Blueprints/Cube/CUBE (5.30 and 5.40) watches each of its EventsToBindTo with a
// FortAsyncAction_CalendarEventWatcher, which at every calendar download (5.30 dump 0x1060F30) calls OnEventActive for an
// event active now that wasn't before, OnEventUpdated for one still active and OnEventEnded for one gone. On OnEventActive
// a _RuneN puts the cube's PathIndex on Runes[N - 1] and OnRep_PathIndex runs PerformStep: the first time in a match
// (InitialSetup) it is put there, afterwards it rolls there (RollTimeline at PlayRate 0.08, 12.5 s, from the path's step
// before it), lands (LandedAtRune) and prints the rune (StartRuneSequence). So a rune that turns on in a running match
// rolls the cube onto it, its last roll and not the path's 42 to 106 steps between stops (Runes 42, 114, 186, 244, 318,
// 382, 461 of 567 Steps); a new match starts it there. A _MoveToN
// that turns on puts it as far along the path as the leg's progress, the next roll timed from BR_S5_Cube_StartMove's end
// and set only under an hour away (CalculateNextMove): it rolls in Epic's days, not at once, so the panel's roll goes to
// the next rune, not the leg. On OnEventUpdated 5.30 puts it where the event says (InitialSetup) and 5.40 does nothing.
// BR_S5_Cube_TurnOn turning on puts it on step 0, its hill. The lake: 5.40's CUBE watches BR_S5_Cube_Destination, which
// puts PathIndex on the path's last step (rolling into Loot Lake in a running match) and turns Cube_Dest_Scripting's lake
// on (LakeTurnOn); 5.30's BR_S5_Cube_Lake calls ImpactLake, which is empty, so there the cube stays where it was and starts
// a new match on its hill (its _TurnOn). A running Core gameserver fetches the calendar within 5 seconds of a change
// (CoreV2's AFortGameModeAthena::AskEventCalendarRevision and Client_RefreshEventCalendar), its players with it.
//
// A step's times now (the status's `current`) hold nowMs.
const onAt = (current, nowMs) => Boolean(current) && Date.parse(current.startAt) <= nowMs && (current.endAt === null || nowMs < Date.parse(current.endAt));

// Where an event with locations (the Cube) is on its schedule at nowMs, from its steps' times now: `now` the step that says
// so (a leg it is rolling on, else the last location it is at, else another step on, the crack or its lightning; null:
// none), and `next` the location a roll takes it to (null after the last).
export function datedPlace(event, steps, nowMs) {
  const on = steps.filter(({ current }) => onAt(current, nowMs)).map(({ step: id }) => id);
  const at = event.locations.filter((id) => on.includes(id)).at(-1) ?? null;
  const leg = on.find((id) => event.legs[id]) ?? null;
  const reached = at === null ? -1 : event.locations.indexOf(at);
  const rolling = leg ? event.legs[leg] : null;
  const next = rolling !== null && event.locations.indexOf(rolling) > reached ? rolling : event.locations[reached + 1] ?? null;
  return { now: leg ?? at ?? on.at(-1) ?? null, next };
}

// The Cube's stage at nowMs for the admin panel's track of its stops: `toward` the location a leg on now rolls it to (null:
// none) and `at` the location it is at, or rolls from on a leg (null: not out).
export function datedStage(event, steps, nowMs) {
  const on = steps.filter(({ current }) => onAt(current, nowMs)).map(({ step: id }) => id);
  const leg = on.find((id) => event.legs[id]) ?? null;
  const toward = leg ? event.legs[leg] : null;
  const at = toward ? event.locations[event.locations.indexOf(toward) - 1] ?? null : event.locations.filter((id) => on.includes(id)).at(-1) ?? null;
  return { at, toward };
}

// The admin's times that put it at one of its locations now and hold it there (Core-Backend #295's movement stages): that
// location from now on, with the Cube's appearing (_TurnOn) kept from its start, or from now when it isn't out yet. Loot
// Lake is the sink: datedSinkSchedule, it rolls in sinkLeadSeconds from now. Null for a location it doesn't have.
// What a running match plays (a Core gameserver fetches the calendar within 5 seconds of the change): a rune newly on
// rolls the Cube onto it from the path's step before it, whichever stop it was at, and prints it (the roll above); its hill
// changes nothing there (_TurnOn stays on and the game has no roll back), so new matches start it there; and the sink.
// The floating island (no appearing, no sink) is that stop's flag alone from now on: one island flag at a time
// (events/island.js has what a running match plays).
export function datedMoveSchedule(event, steps, to, nowMs) {
  if (!event.locations?.includes(to)) return null;
  if (to === event.sink) return datedSinkSchedule(event, nowMs + sinkLeadSeconds * 1000);
  if (!event.spawn) return validDatedSchedule(event, [{ step: to, startAt: iso(nowMs), endAt: null }]);
  const appearing = steps.find(({ step: id }) => id === event.spawn);
  const out = { step: event.spawn, startAt: onAt(appearing.current, nowMs) ? appearing.current.startAt : iso(nowMs), endAt: null };
  return validDatedSchedule(event, to === event.spawn ? [out] : [out, { step: to, startAt: iso(nowMs), endAt: null }]);
}

// The admin's times that roll it to its next location now and hold it there: datedMoveSchedule to the next location. Null
// after the last, and while it rolls into Loot Lake (the sink's last stretch, which matches already play: datedSinkStatus).
export function datedRollSchedule(event, steps, nowMs) {
  const { next } = datedPlace(event, steps, nowMs);
  if (next === null || (next === event.sink && datedSinkStatus(event, steps, nowMs).phase === "rollingIn")) return null;
  return datedMoveSchedule(event, steps, next, nowMs);
}

// The Cube sinking into Loot Lake (Core-Backend #295), 19 September 2018 (the Fortnite Wiki's Kevin the Cube: it rolled
// into the lake and dissolved, and the lake turned bouncy), played on 5.41. How 5.40's and 5.41's paks play it (their CUBE
// and Cube_Dest_Scripting are the same but for 5.41's tilted-impact sound and replay fixes; events/cube.js): its leg to the
// lake (BR_S5_Cube_MoveTo8, with BR_S5_Cube_StartMove) and then BR_S5_Cube_Destination.
// - CUBE, on _MoveTo8's OnEventActive, puts PathIndex at Runes[6] (460) plus the leg's progress times its 104 steps (the
//   path's last but one, 564, is the lake's surface): CalculateNextMove, rolling there from the step before it, and sets
//   IncrementIndex for the next step's time less its 12.5-second roll and 5 seconds, if under an hour away; IncrementIndex
//   waits 5 seconds and rolls one step on. In the leg's last hour it also sets the time of day to reach
//   DestinationTimeOfDay (21:30) at its end. So a match where the leg turns on in its last 104th (27.7 minutes at Epic's two
//   days) rolls the Cube to the lake's edge (563) and, 12.5 seconds before the leg's end, onto the water (564), landing
//   as it ends: CubeRollFeedback splashes (Cube_Dest_Scripting's CubeSplash, the water boils) and shakes the camera, and
//   5 seconds on ImpactLake plays LakeTimeline (80 s): the Cube sinks over 60 seconds (Steps 564 to 565) while the lake's
//   corruption spreads (MPC_Landscape's LakeCorruption, CubeStartSinking), at 60 s DoneSinking (CubeStopSinking, the
//   Cube off) and at 67 s TurnOn: Cube_Dest_Scripting's LakeTurnOn turns the lake on (LakeState 2, its purple material,
//   P_C_L_TurnOn and the lake made Bouncy) and DestTurnedOn. After the roll onto the water, IncrementIndex's next timer
//   (from BR_S5_Cube_StartMove's end, the leg's) works out below zero, so no roll follows it.
// - _Destination's OnEventActive, with the Cube not at the lake's surface or under it, puts it under it (565, rolling
//   down in a running match) and turns the lake on at once; a new match after the sink starts so: the Cube gone, the
//   lake purple and bouncy.
// A match where the leg was already on gets OnEventUpdated, which 5.40's and 5.41's CUBE ignore, so it gets that quick
// version once it sees _Destination. 5.30's paks have no lake sequence (its _Lake calls an empty ImpactLake, and it has
// no Cube_Dest_Scripting), and 6.00's place neither the Cube nor the lake's scripting (its Loot Lake is Season 6's,
// with the floating island; events/cube.js). Each schedule here sets every step at Epic's spacing from the Cube rolling
// onto the water at sinkAtMs, as the admin's own times: the leg to the lake from two days before, rune 7 the day before
// that. "Now" is a minute on, so a running match sees the leg newly on within its last 104th with time for both rolls.
export const sinkLeadSeconds = 60;
export const minSinkLeadSeconds = 30;
export const sinkPlaysSeconds = 85;
export const cubeLakeLegSteps = 104;
export function datedSinkSchedule(event, sinkAtMs) {
  if (!event.sink || !Number.isFinite(sinkAtMs)) return null;
  return shiftedDatedSchedule(event, { startAt: iso(sinkAtMs), step: event.sink, scale: 1 });
}

// When it sinks on its times now and Epic's: {at (null: not served), original, playsFrom, phase}. playsFrom is when its leg
// to the lake reaches its last 104th: a match whose leg turns on from then (one that starts then, or any running one
// when the admin's change is that late) plays the sink. The phase: "unscheduled", "scheduled", "rolling" (on its leg to
// the lake), "rollingIn" (the last 104th), "sinking" (sinkPlaysSeconds from it: the roll lands, it sinks and the lake
// turns) or "sunk" (the lake bouncy).
export function datedSinkStatus(event, steps, nowMs) {
  const own = steps.find(({ step }) => step === event.sink);
  const leg = steps.find(({ step }) => step === event.sinkLeg);
  const at = own.current?.startAt ?? null;
  const ms = at === null ? null : Date.parse(at);
  const legStart = leg.current && leg.current.endAt !== null && Date.parse(leg.current.endAt) === ms ? Date.parse(leg.current.startAt) : null;
  const playsFrom = ms === null ? null : legStart === null ? ms : ms - Math.floor((ms - legStart) / cubeLakeLegSteps);
  const phase = ms === null ? "unscheduled" : nowMs >= ms + sinkPlaysSeconds * 1000 ? "sunk" : nowMs >= ms ? "sinking"
    : nowMs >= playsFrom ? "rollingIn" : onAt(leg.current, nowMs) ? "rolling" : "scheduled";
  return { at, original: own.original.startAt, playsFrom: playsFrom === null ? null : iso(playsFrom), phase };
}

// The Cube's appearing, the Crack Closure (Core-Backend #295; events/cube.js has how 5.30 plays it): every step at Epic's
// spacing from its appearing at spawnAtMs, as the admin's own times. The game's sequence counts to the lightning's end,
// which is the appearing: the crack is purple and the lightning on from a day and a half and a day before, so a match
// within the last hour sees the strikes, the final bolt from 20 seconds before and the Cube at the end; rune 1 four days
// after. Null for an event without one.
export const spawnLeadSeconds = 30;
export const minSpawnLeadSeconds = 25;
const spawnStrikesMs = 3600000;
export function datedSpawnSchedule(event, spawnAtMs) {
  if (!event.spawn || !Number.isFinite(spawnAtMs)) return null;
  return shiftedDatedSchedule(event, { startAt: iso(spawnAtMs), step: event.spawn, scale: 1 });
}

// When it appears on its times now and Epic's: {at (null: not served), original, phase}, the phase "unscheduled",
// "scheduled", "lightning" (its last hour: the strikes and the final bolt) or "spawned".
export function datedSpawnStatus(event, steps, nowMs) {
  const own = steps.find(({ step }) => step === event.spawn);
  const at = own.current?.startAt ?? null;
  const ms = at === null ? null : Date.parse(at);
  const phase = ms === null ? "unscheduled" : nowMs < ms - spawnStrikesMs ? "scheduled" : nowMs < ms ? "lightning" : "spawned";
  return { at, original: own.original.startAt, phase };
}

const inWords = (ms) => {
  const minutes = ms / 60000;
  const [value, unit] = minutes < 1 ? [ms / 1000, "second"] : minutes < 90 ? [minutes, "minute"] : minutes < 48 * 60 ? [minutes / 60, "hour"] : [minutes / 1440, "day"];
  const shown = value < 10 && unit !== "second" ? Math.round(value * 10) / 10 : Math.round(value);
  return `${shown} ${unit}${shown === 1 ? "" : "s"}`;
};

// What an event's own times and spacing mean, for its editor in the admin panel: its steps, how long Epic ran them, and an
// example of a spacing that suits its length.
export function datedSpacingHint(event) {
  const { steps } = event;
  const name = event.name[0].toUpperCase() + event.name.slice(1);
  if (steps.length === 1) {
    const [{ label, start, end }] = steps;
    return `${name} is one step, "${label}"${end === null ? ", which stays on until you end it" : `: Epic ran it for ${inWords(end - start)}, and a spacing of 0.5 runs it for ${inWords((end - start) / 2)}`}.`;
  }
  const inOrder = [...steps].sort((a, b) => a.start - b.start);
  const span = Math.max(...steps.map(({ start, end }) => end ?? start)) - inOrder[0].start;
  if (span === 0) return `${name} has ${steps.length} steps that start together, so the spacing changes nothing.`;
  // The shortest run that still leaves every step some time
  const scale = [0.001, 0.01, 0.1, 0.5].find((value) => (span * value) / steps.length >= 5 * 60000) ?? 0.5;
  // What plays in minutes gets too short to play when it is squeezed
  const show = steps.find(({ start, end }) => end !== null && end - start < 30 * 60000);
  return `${name} has ${steps.length} steps, from "${inOrder[0].label}" to "${inOrder.at(-1).label}". Epic ran them over ${inWords(span)}. The step you pick starts at the time you set and the others keep Epic's order around it: ` +
    `spacing 1 takes ${inWords(span)}, ${scale} about ${inWords(span * scale)}.${show ? ` Keep it at 1 to watch "${show.label}": its ${inWords(show.end - show.start)} shrink with the spacing.` : ""}`;
}

// The admin panel's view of each event: its mode and each step's Epic date, its times on the replay's lap now, the
// admin's own times and the times it runs at now (by the mode); the Cube's place and its appearing too. momentNowMs is
// Season 5's replay moment now, or a function of the season (and the event) that gives its replay's (the floating island's is Season 6's).
export function datedFlagsStatus(nowMs, momentNowMs, config) {
  const settings = datedSettings(config);
  return {
    modes: datedModes,
    events: datedEvents.map((event) => {
      const setting = settings[event.id];
      const lap = datedStepsThisLap(event, nowMs, momentOf(momentNowMs, event));
      const custom = new Map(setting.schedule.map((entry) => [entry.step, entry]));
      const steps = event.steps.map(({ id, label, flags, start, end }, index) => ({
        step: id, label, flags,
        original: { startAt: iso(start), endAt: end === null ? null : iso(end) },
        dates: { startAt: lap[index].startAt, endAt: end === null ? null : lap[index].endAt },
        custom: custom.get(id) ?? null,
        current: unscheduledModes.includes(setting.mode) ? null : setting.mode === "custom" ? custom.get(id) ?? null : lap[index]
      }));
      return {
        id: event.id, name: event.name, season: datedSeasonOf(event), mode: setting.mode, modes: datedModesOf(event), challenges: event.challenges ?? null,
        anchor: event.anchor, about: datedSpacingHint(event), schedule: setting.schedule, steps,
        place: event.locations ? datedPlace(event, steps, nowMs) : null,
        stops: event.locations ? event.locations.map((id) => ({ id, label: event.stops[id] })) : null,
        stage: event.locations ? datedStage(event, steps, nowMs) : null,
        spawn: event.spawn ? datedSpawnStatus(event, steps, nowMs) : null,
        sink: event.sink ? datedSinkStatus(event, steps, nowMs) : null
      };
    })
  };
}
