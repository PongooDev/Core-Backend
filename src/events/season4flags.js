import { currentBuild } from "../builds/context.js";
import { currentEventsConfig } from "./events.js";

// Every event flag Season 4's paks hold (Core-Backend #296): the byte scans of every uasset, umap, uexp and ini of 4.0
// (CL-4039451), 4.1, 4.2, 4.4.2 and 4.5 (CL-4166199) that events/events.js lists build by build, grouped for the admin
// panel's Season 4 event flags. A flag's builds are the ones whose paks (or, for the mission alert flags, whose
// MissionAlerts rows: 4.0's, which 4.1 to 5.0 still play on) have it, so switching one on serves it to those builds only.
// 5.0's paks keep most of them (events/events.js), so the range runs to 5.0 where they do, and 5.10's (CL-4240749) keep
// every one 5.0's do, so those run to 5.10; 5.10 adds the Birthday's three and two of Battle Royale's map (below). 5.21's
// (CL-4288479) keep every one 5.10's do, so those run to 5.21, and add Tomato Town's rift (below). 5.30's (CL-4305896)
// keep every one 5.21's do but Anniversary2018_BR and the Tomato Town rift's, so those run to 5.30, and add the Cube's
// (below). 5.40's (CL-4352937) keep every one 5.30's do but the crack's (BR_S5_Rift_Corrupt, BR_S5_Cube_Lightning,
// BR_S5_Rift_Shrink) and the lake's two (_MoveToLake, _Lake, now _MoveTo8 and _Destination), so those run to 5.40, and add
// the High Stakes event's LTM_Heist (below); the mission alert flags run to 5.40 by its alert rows (5.30's: events/events.js),
// but GroupMission, whose group missions carry 5.40's Mega Alerts. 5.41's (CL-4363240) are 5.40's, name for name, so every
// one 5.40 has runs to 5.41 (its mission alert flags by its alert rows, 5.40's). 6.00's (CL-4402180; CL-4395664 plays on its
// data) keep Blockbuster's four, the Birthday's bus and supply drops, the candy cane guns, the gift supply drops and Risky
// Reels' projector, so those run to 6.00, and its mission alert flags by its alert rows (5.40's again), but Horde (Road Trip's
// Challenge the Horde ended with Season 5); they drop the lobby decor and LobbySeason4 and add LobbySeason6 (below). Its
// Cube flags and High Stakes' stay 5.41's: they are dated events (events/cube.js, events/highstakes.js), and Season 6 began
// after both (the Cube risen under the floating island). The floating island's sixteen (below) aren't in 6.00's client paks
// but in the server-only BP_IslandServerOnly (Core-ServerAssets' CL-4395664 pak), and are a dated event too (events/island.js).
// 6.01's (CL-4424678; CL-4417689 plays on its data) are 6.00's, name for name, less BirthdayBattleBus, so every other flag
// that runs to 6.00 runs to 6.01 (its mission alert flags by its alert rows, 5.40's still), LobbySeason6 and the floating
// island's with them (6.01's own BP_IslandServerOnly, in Core-ServerAssets' CL-4417689 pak, binds the same sixteen).
// 6.02's (CL-4461277; CL-4442095 plays on its data) are 6.01's, name for name, so every flag that runs to 6.01 runs to 6.02.
// 6.10's (CL-4480234; CL-4464155 and CL-4476098 play on its data) are 6.02's, name for name, so every flag that runs to 6.02
// runs to 6.10; its own BP_IslandServerOnly (Core-ServerAssets' CL-4464155 pak) binds the sixteen island flags and one more,
// BR_S6_Island_Rune8.
// 6.20's (CL-4497486) are 6.10's less BR.CandyCaneGuns and three new ones (events/events.js): LTM_Fortnitemares,
// LobbySeason6Halloween and HalloweenBattleBus, which 6.20 serves by itself with Fortnitemares and FortnitemaresPhase1
// (the Fortnitemares group, below). Every other flag that runs to 6.10 runs to 6.20; its floating island is 6.10's
// (🟡 6.20's own BP_IslandServerOnly, in Core-ServerAssets' CL-4497486 pak, wasn't read). Read since (6.21's bring-up), it
// lists them and two more bindings, which 6.20's BP_IslandScripting watches instead of them: POI0 and POI1, and
// BR_S6_Island_Crack (the Cube's end, below; events/events.js). The island's flags stay 6.20's (their dated event is as it
// was), and 6.20 serves POI0 by itself.
// 6.21's (CL-4526925) are 6.20's and two new ones (events/events.js): LTM_LilKevin and Fortnitemares_Part4, which 6.21
// serves by itself with POI0 and 6.20's Fortnitemares group. Every flag that runs to 6.20 runs to 6.21 but the floating
// island's: 6.21's BP_IslandScripting watches none of them (POI0, POI1, the crack and a third binding, the Cube draining).
// 6.22's (CL-4543176) are 6.21's less Fortnitemares_Part4 (events/events.js): every flag that runs to 6.21 runs to 6.22 but
// that one. 6.22 serves by itself Save the World's Fortnitemares with Part 2 (FortnitemaresPhase2), LTM_Fortnitemares,
// LTM_LilKevin and POI1; Battle Royale's Fortnitemares lobby and bus and POI0 are its switches only.
// 6.30's (CL-4573096) are 6.22's less Horde (events/events.js): every flag that runs to 6.22 runs to 6.30 but the Cube's
// end (POI0, POI1, the crack and the drain), which nothing in 6.30's paks watches any more (its island scripting is gone).
// 6.31's (CL-4573279) are 6.30's (events/events.js): every flag that runs to 6.30 runs to 6.31.
// 7.00's (CL-4629139) are 6.31's and two more, LobbySeason7 and WinterBattleBus (events/events.js): every flag that runs to
// 6.31 runs to 7.00. 7.00 serves by itself LobbySeason7 and Save the World's ActiveStorms and PassiveMiniBosses; the rest
// are its switches only.
// 7.10's (CL-4667333) are 7.00's less Fortnitemares and WinterBattleBus, and two more, LTM_14DaysOfFortnite and Frostnite
// (events/events.js): every other flag that runs to 7.00 runs to 7.10. 7.10 serves by itself 7.00's three and Frostnite,
// and the 14 Days of Fortnite by its dates (events/fourteendays.js).
// 7.20's (CL-4727874) are 7.10's and one more, LTM_WinterDeimos (events/events.js): every flag that runs to 7.10 runs to
// 7.20. 7.20 serves by itself 7.10's four, and the Ice Storm Challenges by their dates (events/icestorm.js); the 14 Days
// of Fortnite are its switch only.
// 7.30's (CL-4834550) are 7.20's and one more, LTE_Festivus (events/events.js): every flag that runs to 7.20 runs to 7.30.
// 7.30 serves by itself 7.20's four, and the Showtime Challenges by their dates (events/festivus.js); the 14 Days of
// Fortnite and the Ice Storm Challenges are its switches only.
// 7.40's (CL-5046157) are 7.30's and one more, LTE_S7_OverTime (events/events.js): every flag that runs to 7.30 runs to 7.40.
// 7.40 serves by itself 7.30's four, and the Overtime Challenges by their dates (events/overtime.js); the 14 Days of
// Fortnite, the Ice Storm Challenges and the Showtime Challenges are its switches only.
// 8.20's (CL-5625478) new one is LTM_HighStakes, Season 8's High Stakes Challenges, served by their dates
// (events/highstakes2019.js); 7.40's season's flags end with 7.40.
// 8.30's (CL-5793395) are 8.20's and one more, LTE_BootyBay, the Buccaneer's Bounty Challenges, served by their dates
// (events/buccaneersbounty.js); High Stakes runs to 8.30.
// 8.40's (CL-6005771) are 8.30's and one more, LTM_Goose, the Air Royale Challenges, served by their dates
// (events/airroyale.js); High Stakes and Buccaneer's Bounty run to 8.40.
// 8.50's (CL-6058028) are 8.40's and one more, LTM_Ashton, the Endgame Challenges, served by their dates
// (events/endgame.js); High Stakes, Buccaneer's Bounty and Air Royale run to 8.50 (its paks keep their schedules).
// 8.51's (CL-6165369) are 8.50's: every one runs to 8.51, and LTE_S8_ExtraCredit, the Season 8 Overtime Challenges, is
// served by their dates (events/extracredit.js; its schedule runs with its bundle's flag).
// 9.00's (CL-6337466) Season 8 ones end with 8.51. 9.01's (CL-6428087) new one is LTM_Wax, the Wick's Bounty Challenges,
// served by their dates (events/wicksbounty.js); 9.00's paks have its schedule but not the mode, so it is 9.01's alone.
// 9.10's (CL-6639283, and CL-6573057 on its data) keep LTM_Wax (Wick's Bounty runs to 9.10) and add LTM_Vigilante, the
// Downtown Drop Challenges, served by their dates (events/downtowndrop.js). 9.20's (CL-6822798) keep both schedules and
// add LTM_Mash (Horde Rush's challenges, Update v9.21's: not served there), so LTM_Wax and LTM_Vigilante run to 9.20. 9.21's
// (CL-6922310) keep all three: LTM_Wax and LTM_Vigilante run to 9.21, and LTM_Mash, the Horde Rush Challenges, is served
// by their dates (events/horderush.js) on 9.21 only. 9.30's (CL-7095426) keep all three, so they run to 9.30 (Horde Rush's
// last two days are 9.30's), and add LTM_14DaysOfSummer and Unvaulting.Day1 to Day14, the 14 Days of Summer, served by their
// dates (events/fourteendayssummer.js). 9.40's (CL-7315705) keep all of them, so they run to 9.40, and add Jetpack, the
// Jetpack's return to the loot after The Final Showdown, served by its dates (events/datedflags.js jetpack940). Its
// LTE_S9_Overtime is Update v9.41's (events/events.js): not served there. 9.41's (CL-7609292) are 9.40's (the same 88 names):
// they run to 9.41 but the Jetpack (vaulted with Update v9.41), and LTE_S9_Overtime (events/overtime941.js),
// Anniversary2019_BR and BirthdayBattleBus2nd (events/birthday941.js) are served by their dates, WorldCupBattleBus whenever
// the birthday bus isn't (events/battlebus.js).
//
// The admin panel switches each one "on" or "off" over what the build serves by itself (events config
// season4Flags.overrides; absent: the build's own, events/events.js), in the Automatic mode. On, a flag is served with
// the build's other flags (the calendar's activeEvents, RequestEventFlags, ClientQuestLogin), active until never.
// The rocket's four (BP_GeodeScripting's and BP_Athena_Event_Components') aren't switched here: their watchers count to
// each event's activeUntil, so they are served by the launch time (events/rocketlaunch.js, the panel's Rocket Launch).
const b40 = 4039451;
const b42 = 4072250;
const b440 = 4117433;
const b450 = 4159770;
const b45 = 4166199;
const b500 = 4204761;
const b5100 = 4225813;
const b521 = 4288479;
const b530 = 4305896;
const b540 = 4352937;
const b541 = 4363240;
const b6000 = 4395664;
const b600 = 4402180;
const b6100 = 4464155;
const b610 = 4480234;
const b620 = 4497486;
const b621 = 4526925;
const b622 = 4543176;
const b630 = 4573096;
const b631 = 4573279;
const b700 = 4629139;
const b710 = 4667333;
const b720 = 4727874;
const b730 = 4834550;
const b740 = 5046157;
const b820 = 5625478;
const b830 = 5793395;
const b840 = 6005771;
const b850 = 6058028;
const b851 = 6165369;
const b901 = 6428087;
const b9100 = 6573057;
const b910 = 6639283;
const b920 = 6822798;
const b921 = 6922310;
const b930 = 7095426;
const b940 = 7315705;
const b941 = 7609292;
const b10000 = 7658179;
const b1010 = 7955722;
const b1020 = 8456527;
const b1030 = 8569414;
const b1031 = 8723043;
const b1040 = 9380822;
const b1110 = 9901083;
const b1111 = 10082788;
const b1121 = 10481509;
const b1130 = 10708866;
const b1131 = 10800459;
const b1150 = 11265652;
const b1221 = 12353830;
const b1230Earlier = 12493283; // 12.30's earlier CL (Core-Launcher #32), on CL-12624643's data
const b1230 = 12624643;
const b1240 = 12837456;
const b1241 = 12905909;
const b1260 = 13315662;
const b1261 = 13498980;

// 4.5's rocket launch, Blast Off (events/rocketlaunch.js, which serves them by the launch time): BP_GeodeScripting's three and
// BP_Athena_Event_Components' crack.
export const geodeCountdown = "EventFlag.BR_S4_Geode_Countdown";
export const geodeBegin = "EventFlag.BR_S4_Geode_Begin";
export const geodeOver = "EventFlag.BR_S4_Geode_Over";
export const riftGrowth = "EventFlag.BR_S4_Rift_Growth";

const flag = (name, builds, description) => ({ flag: `EventFlag.${name}`, builds, description });

// Athena_OdditiesActors (streamed in by 4.5's Athena_Terrain): eight BP_Athena_CalendarEvent_PropHandler actors, each
// watching its PrecursorEventFlag (_Tell) and ExecutionEventFlag (_Event) with FortAsyncAction_CalendarEventWatcher once
// the match starts (AFortGameModeZone::OnHandleMatchHasStarted). _Tell: the prop shimmers (IsShimmerEnabled 1,
// P_Geode_Oddity_Shimmer_Loop and its sound), and when the event's TimeUntilEnd less the 5 s TelegraphDuration is
// between 5 s and an hour, it waits that long and plays the telegraph (RiftEventTelegraph). _Event: by EventType, the
// prop is rifted away (NewEnumerator1: DestroyOverlappingBuildingProps, then DestroyProp, P_Geode_Oddity_Leftovers) or
// rifted in (NewEnumerator0, the default: SpawnProp(Server) spawns the PropReferences it noted). So a _Tell runs until
// its _Event begins, and an _Event stays on: the prop stays gone, or stays.
// Epic's July 2018 (the Fortnite Wiki's Season 4 page; Prima Games for the Durrr Burger, "6:00pm ET on July 5th";
// NoobFeed on 9 July for the stagecoach): each rift formed the day before its prop went. 🟡 Only the Durrr Burger's hour is
// known, so every one is put at 22:00 UTC (6 PM Eastern) on its day, and the motel sign's and Noms sign's days (and
// the stagecoach's) are the days between the rifts the wiki dates; the Lonely Lodge sign went the evening of the launch.
const oddityProps = [
  ["Lonely Lodge's camp gate sign (Prop_Sign_CampGate)", "away", "2018-06-30T18:04:00Z", "2018-06-30T22:00:00Z"],
  ["the motel sign (Sign_Motel_SimpleB_Busted)", "away", "2018-07-01T22:00:00Z", "2018-07-02T22:00:00Z"],
  ["Tomato Town's rotating Tomato Head (FORT_Pizza_Clown)", "away", "2018-07-02T22:00:00Z", "2018-07-03T22:00:00Z"],
  ["Retail Row's Noms sign (Sign_NomsGrocery)", "away", "2018-07-03T22:00:00Z", "2018-07-04T22:00:00Z"],
  ["Greasy Grove's Durrr Burger head (Sign_Durrr_Big_Top)", "away", "2018-07-04T22:00:00Z", "2018-07-05T22:00:00Z"],
  ["a ship anchor between Greasy Grove and Snobby Shores (Prop_Viking_Anchor_01)", "in", "2018-07-05T22:00:00Z", "2018-07-06T22:00:00Z"],
  ["a stagecoach near Moisty Mire (Prop_WildWest_Stagecoach_02)", "in", "2018-07-07T22:00:00Z", "2018-07-08T22:00:00Z"],
  ["a skeleton's bones at I9 (Prop_Desert_Skeleton_03)", "in", "2018-07-09T22:00:00Z", "2018-07-10T22:00:00Z"]
];
// Season 5 began on 12 July 2018 (5.0 has no Athena_OdditiesActors): Season 4's replay ends there.
export const oddityScheduleEnd = "2018-07-12T00:00:00Z";
const pad = (n) => String(n).padStart(2, "0");
export const oddities = oddityProps.map(([prop, rift, tell, event], index) => ({
  number: index + 1, prop, rift,
  tell: `EventFlag.BR_S4_Oddity_${pad(index + 1)}_Tell`, event: `EventFlag.BR_S4_Oddity_${pad(index + 1)}_Event`,
  tellAt: tell, eventAt: event
}));

export const season4FlagGroups = [
  { id: "blockbuster", name: "Save the World: Blockbuster", flags: [
    flag("Blockbuster2018Phase1", [b40, b740], "Part 1, Origin Story: the front end's View Event and the quest map's Part 1 page"),
    flag("Blockbuster2018Phase2", [b40, b740], "Part 2, A Hero Is Born: the quest map's Part 2 page"),
    flag("Blockbuster2018Phase3", [b40, b740], "Part 3, The Cloaked Star: the quest map's side bar"),
    flag("Blockbuster2018Phase4", [b440, b740], "Part 4, The Finale: the quest map's side bar (4.5's pages)")
  ] },
  // 5.0's Road Trip (events/roadtrip2018.js, Core-Backend #298): its quests, tickets, llama and Event Store go with
  // RoadTrip2018, Challenge the Horde's theater and alerts with Horde (below), each served by 5.0 itself.
  { id: "roadTrip", name: "Save the World: Road Trip (5.0 – 5.41)", flags: [
    flag("RoadTrip2018", [b500, b541], "Road Trip: the quest map's pages, the Horde progression quests, Road Trip Tickets, the Road Trip Llama and the Event Store")
  ] },
  // 5.10's Birthday (events/events.js birthday2018, events/birthday2018.js): served by 5.10 itself, its Save the World
  // quests, Birthday Llama and Event Store hero with Anniversary2018_BR. 5.21's paks keep its three flags, but the
  // Birthday ended on 7 August (5.20's day), so 5.21 serves them only by their switch. 5.30's keep the bus's and the
  // supply drops' (by their switch), not Anniversary2018_BR's. 6.01's drop the bus's (BR_Decor_BirthdayBus is gone).
  { id: "birthday", name: "Fortnite Birthday (5.10)", flags: [
    flag("Anniversary2018_BR", [b5100, b521], "The Birthday Challenges (Schedule_Birthday2018_BR) and Save the World's Birthday quests, Birthday Llama and Urban Assault Sledgehammer"),
    flag("BirthdayBattleBus", [b5100, b600], "The birthday Battle Bus (BR_Decor_BirthdayBus)"),
    flag("SupplyDropBDay", [b5100, b740], "Birthday supply drops (BR_Decor_SupplyDropBDay)")
  ] },
  { id: "alerts", name: "Save the World: mission alerts", flags: [
    flag("ActiveMiniBosses", [b40, b740], "Mini-Boss alerts with Blockbuster Tickets (MiniBossCategory, quota 10; 6.00's to 6.10's Cram Session, with Gold; 6.20's Fortnitemares, with Candy)"),
    flag("FortnitemaresPhase1", [b620, b740], "6.20: Fortnitemares Part 1, the quest map's Fortnitemares page and side bar (FortnitemaresQuestMap)"),
    flag("FortnitemaresPhase2", [b620, b740], "Fortnitemares Part 2's quest map page: Update v6.22's, served by 6.22 to 6.31 themselves (on 6.20 and 6.21 by this switch only; 6.21 has Part 2's heroes and Candy Corn LMG, none of its quests' rewards)"),
    flag("PassiveMiniBosses", [b40, b740], "Mini-Boss alerts without tickets"),
    flag("ActiveStorms", [b40, b740], "Mutant Storm alerts with tickets"),
    flag("PassiveStorms", [b40, b740], "Mutant Storm alerts without tickets (StormLowCategory)"),
    // 5.40's and 5.41's group missions carry Mega Alerts instead (Core-Backend #317), so the switch stops at 5.30.
    flag("GroupMission", [b42, b530], "Group mission alerts (GroupMissionCategory, quota 10; 5.40's and 5.41's group missions carry Mega Alerts)"),
    flag("SurviveTheStorm", [b40, b740], "Survive the Storm's alerts"),
    flag("Frostnite", [b710, b740], "7.10: Frostnite (Save the World's winter survival), 7.10's to 7.40's own"),
    flag("Fortnitemares", [b40, b700], "Fortnitemares' alert rows; 6.20's quest map Fortnitemares page (QuestMapScreen), Hexsylvania and its quests"),
    flag("Horde", [b40, b541], "Challenge the Horde: the Horde Skill Tree page (CCNodePages) and, on 5.0 to 5.41, the horde theater and its alerts (HordeCategory, quota 10)")
  ] },
  { id: "lobby", name: "Lobby", flags: [
    flag("LobbySeason4", [b40, b541], "The Season 4 lobby (Frontend_Lobby_Season4)"),
    flag("LobbyHalloweenDecor", [b40, b541], "The Halloween lobby"),
    flag("LobbyWinterDecor", [b40, b541], "The winter lobby"),
    flag("LobbySeason6", [b6000, b740], "The Season 6 lobby (Frontend_Lobby_Season6_D), 6.00's to 6.31's own (7.00: by this switch only)"),
    flag("LobbySeason7", [b700, b740], "The Season 7 lobby, 7.00's to 7.40's own"),
    flag("LobbySeason6Halloween", [b620, b740], "6.20 and 6.21: the Fortnitemares lobby (Frontend_Lobby_Season6_B), over LobbySeason6 (6.22 to 6.31: by this switch only)")
  ] },
  { id: "battleRoyale", name: "Battle Royale: items and modes", flags: [
    flag("BR.CandyCaneGuns", [b40, b610], "Candy cane guns (BR_Winter_CandyCaneGuns; gone from 6.20's paks)"),
    flag("HalloweenBattleBus", [b620, b740], "6.20 and 6.21: the Halloween Battle Bus (BR_Decor_HalloweenBus, BBID_HalloweenBus; 6.22 to 6.31: by this switch only)"),
    flag("LTM_Fortnitemares", [b620, b740], "6.20: the Fortnitemares Challenges (Schedule_Fortnitemares)"),
    flag("LTM_LilKevin", [b621, b740], "6.21 to 6.31: the Lil' Kev challenges (Schedule_LTM_LilKevin: play matches, earn season XP, outlast opponents; the Lil' Kev back bling)"),
    flag("Fortnitemares_Part4", [b621, b621], "6.21: Fortnitemares' Part 4 (BP_HauntedObject_Rework watches it; nothing it does shows)"),
    flag("SupplyDropGift", [b40, b740], "Supply drops as presents"),
    flag("WinterBattleBus", [b700, b700], "7.00: the holiday Battle Bus (1.11's flag, back in its paks; Content Update v7.10's holidays: by this switch only)"),
    flag("BR.Allow50v50", [b40, b42], "Allows the 50v50 playlist"),
    flag("BR.DisallowSolo", [b40, b42], "Takes Solo off the lobby"),
    flag("BR.DisallowDuo", [b40, b42], "Takes Duos off the lobby"),
    flag("BR.DisallowSquad", [b40, b42], "Takes Squads off the lobby")
  ] },
  // 5.10's two map flags: nothing dates them (🟡), so no build serves them by itself; 5.21's and 5.30's paks keep both,
  // 5.40's and 5.41's only the drive-in's, as 6.00's to 6.10's.
  { id: "season5Map", name: "Battle Royale map: Season 5 (5.10 – 6.10)", flags: [
    flag("BR_S5_Rift_Shrink", [b5100, b530], "The sky's rift shrinks (BP_Athena_Event_Components)"),
    flag("BR_S5_RiskyReels_Event", [b5100, b740], "Risky Reels' drive-in projector event (DriveIn_Projector)")
  ] },
  // 5.21's Tomato Town rift (Athena_GameplayActors' BR_S5_Oddity_Tomato_Tell and _Event, events/tomatorift.js): served by
  // their dates on Season 5's replay, or always or never by their switch.
  { id: "tomatoRift", name: "Battle Royale map: Tomato Town's rift (5.21)", flags: [
    flag("BR_S5_Oddity_Tomato_Tell", [b521, b521], "A rift forms over Uncle Pete's Pizza Pit (from 15 August 2018)"),
    flag("BR_S5_Oddity_Tomato_Event", [b521, b521], "The rift spits out a stone tomato head (Prop_Tomato_Stone, from 19 August 2018)")
  ] },
  // 5.30's Cube, Kevin (BP_Athena_Event_Components' and Athena/Prototype/Blueprints/Cube/CUBE's flags, events/cube.js):
  // served by the Fortnite Wiki's dates on Season 5's replay, or always or never by their switch. 5.40's CUBE names the
  // leg to the lake BR_S5_Cube_MoveTo8 and its Cube_Dest_Scripting the lake BR_S5_Cube_Destination; its crack is long shut.
  // 5.41's are 5.40's.
  { id: "cube", name: "Battle Royale map: the Cube (5.30 – 5.41)", flags: [
    flag("BR_S5_Rift_Corrupt", [b530, b530], "The sky's crack turns purple (from 23 August 2018 to the Crack Closure)"),
    flag("BR_S5_Cube_Lightning", [b530, b530], "Lightning from the crack strikes the hill by Paradise Palms, a cactus at a time (23 to 24 August)"),
    flag("BR_S5_Cube_TurnOn", [b530, b541], "The Cube appears there and the crack closes (the Crack Closure, 24 August 2018)"),
    flag("BR_S5_Cube_StartMove", [b530, b541], "The Cube rolls on: the countdown its roll timer reads, as each leg to a rune"),
    ...[["Fatal Fields", "25 to 28 August"], ["Greasy Grove", "29 August to 2 September"], ["Salty Springs", "3 to 5 September"],
      ["Retail Row", "6 to 7 September"], ["Wailing Woods", "8 to 10 September"], ["Lazy Links", "11 to 13 September"],
      ["Pleasant Park", "14 to 16 September"]].flatMap(([place, days], index) => [
      flag(`BR_S5_Cube_MoveTo${index + 1}`, [b530, b541], `The Cube rolls to its rune ${index + 1}, near ${place} (${days})`),
      flag(`BR_S5_Cube_Rune${index + 1}`, [b530, b541], `The Cube prints rune ${index + 1} near ${place} under its low-gravity dome (a day)`)
    ]),
    flag("BR_S5_Cube_MoveToLake", [b530, b530], "The Cube rolls through Tilted Towers to Loot Lake (17 to 19 September)"),
    flag("BR_S5_Cube_Lake", [b530, b530], "The Cube sinks into Loot Lake and the lake turns bouncy (from 19 September)"),
    flag("BR_S5_Cube_MoveTo8", [b540, b541], "5.40's and 5.41's leg to the lake: the Cube rolls through Tilted Towers to Loot Lake (17 to 19 September)"),
    flag("BR_S5_Cube_Destination", [b540, b541], "5.40's and 5.41's lake: the Cube sinks into Loot Lake and the lake turns bouncy (from 19 September)")
  ] },
  // 6.00's floating island (BP_IslandServerOnly's EventBindings, which BP_IslandScripting watches, events/island.js): served
  // by the Fortnite Wiki's dates on Season 6's replay, or always or never by their switch (one island flag at a time: with
  // two on, the island goes where the last to turn on says; from 6.01, where the first says). 6.01, 6.02 and 6.10 keep
  // them, and 6.10 has one more, _Rune8: the island back over Loot Lake with the Cube grown through its house.
  { id: "island", name: "Battle Royale map: the floating island (6.00 – 6.20)", flags: [
    flag("BR_S6_Island_Rune0", [b6000, b620], "The island hangs over Loot Lake (from Season 6's start, 27 September 2018, and again from 21 October)"),
    ...[["southwest of Pleasant Park", "28 September", "29 September to 1 October"], ["by Shifty Shafts", "1 to 3 October", "3 to 5 October"],
      ["northwest of Fatal Fields", "5 to 6 October", "6 to 8 October"], ["south of Retail Row", "8 to 9 October", "9 to 10 October"],
      ["in Wailing Woods", "10 to 13 October", "13 to 14 October"], ["by Lazy Links", "14 to 16 October", "16 to 17 October"],
      ["in the map's middle", "17 to 18 October", "18 to 20 October"]].flatMap(([place, leg, stay], index) => [
      flag(`BR_S6_Island_MoveTo${index + 1}`, [b6000, b620], `The island floats to rune ${index + 1}, ${place} (${leg})`),
      flag(`BR_S6_Island_Rune${index + 1}`, [b6000, b620], `The island over rune ${index + 1}, ${place}: the Cube lifts it, the map icon lit (${stay})`)
    ]),
    flag("BR_S6_Island_MoveTo8", [b6000, b620], "The island floats back to Loot Lake (20 to 21 October)"),
    flag("BR_S6_Island_Rune8", [b6100, b620], "6.10: the island back over Loot Lake, the house on it glowing (from 21 October)")
  ] },
  // 6.20's and 6.21's island scripting (events/events.js islandPoi): BP_IslandServerOnly's EventBinding1, POI0 and POI1 (no
  // "EventFlag." prefix), and EventBinding2, BR_S6_Island_Crack; 6.21's EventBinding3, BR_S6_Island_Drain. POI0 is served by
  // 6.20 and 6.21 themselves (6.21's Cube Monsters' spawners need it), POI1, the crack and the drain only by their switches,
  // or on 6.21 by the Butterfly's schedule (events/butterfly.js), which then serves POI0 too. 6.22's scripting is 6.21's
  // byte for byte; after the Butterfly, 6.22 serves POI1 by itself, POI0, the crack and the drain by their switches.
  { id: "cubeEnd", name: "Battle Royale map: the Cube's end (6.20 – 6.22)", flags: [
    { flag: "POI0", builds: [b620, b622], description: "Fortnitemares' Leaky Lake: the Cube Monsters' days (the house glowing at the Cube; 6.21's Cube Monster spawners run only while it is served; 6.22's need no flag)" },
    { flag: "POI1", builds: [b620, b622], description: "After the Cube: 6.21 plays the Butterfly in a match that began on POI0 when this turns on (switch POI0 off with it; Epic's 4 November 2018, 18:00 UTC); 6.22 serves it by itself" },
    flag("BR_S6_Island_Crack", [b620, b622], "The Cube cracks (its CrackProgress is the event's progress; 6.21's leadup plays in its last 25 minutes)"),
    flag("BR_S6_Island_Drain", [b621, b622], "6.21: the Cube drains into the lake, a drip at each whole hour before the event's end (the Butterfly's LastDrip the 24th)")
  ] },
  // 5.40's High Stakes (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_Heist, events/highstakes.js): served by its
  // dates on Season 5's replay, or always or never by its switch. 5.41's paks keep it.
  { id: "highStakes", name: "Battle Royale: High Stakes (5.40 – 5.41)", flags: [
    flag("LTM_Heist", [b540, b541], "The High Stakes Challenges (Schedule_LTM_Heist: play The Getaway, damage Jewel carriers, pick up Jewels; 6 to 18 September 2018)")
  ] },
  // 7.10's 14 Days of Fortnite (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_14DaysOfFortnite, events/fourteendays.js):
  // served by its dates on Season 7's replay, or always or never by its switch. 7.20's paks keep it: by the switch only.
  { id: "fourteenDays", name: "Battle Royale: the 14 Days of Fortnite (7.10)", flags: [
    flag("LTM_14DaysOfFortnite", [b710, b740], "The 14 Days of Fortnite challenges (Schedule_14DaysOfFortnite: one more each day, from 19 December 2018 to 15 January 2019; 7.20 to 7.40: by this switch only)")
  ] },
  // 7.10's holiday decor (events/holidaydecor.js): BR_Decor_WinterBus's and BR_Decor_SupplyDropHoliday's RequiredEventTag,
  // a plain name. Served by its dates on Season 7's replay, or always or never by its switch, the island's decor
  // (HLDY_01 to HLDY_07) with it.
  { id: "holidayDecor", name: "Battle Royale: the holiday Battle Bus, supply drops and decor (7.10)", flags: [
    { flag: "TopSecret", builds: [b710, b710], description: "The Winter Bus (BBID_WinterBus), the holiday supply drops (AthenaSupplyDrop_Holiday) and the island's decor (HLDY_01 to HLDY_07: string lights, wreaths, snowflakes, Christmas trees, the giant candy canes): from 19 December 2018 to 15 January 2019" }
  ] },
  // 6.21's Fortnitemares island decor (events/holidaydecor.js): the EventNames of the BP_CalendarProps in 6.21's
  // client map levels, plain names. Served by their dates on Season 6's replay, or always or never each by its switch;
  // LTM_Fortnitemares switched on serves all eight always.
  { id: "fortnitemaresDecor", name: "Battle Royale: Fortnitemares' island decor (6.21)", flags: [
    { flag: "HW_01", builds: [b621, b621], description: "3 BP_CalendarProps (Athena_POI_City_001, Athena_POI_CommunityPark_001, a house): 24 ghost decorations" },
    { flag: "HW_02", builds: [b621, b621], description: "10 (Athena_POI_GolfCourse_001, its clubhouse and shops, the Palms houses and shops): 5 ghost decorations" },
    { flag: "HW_03", builds: [b621, b621], description: "10 (Athena_POI_RangerOutpost, CTN and SUB houses and shops): 15 ghost decorations" },
    { flag: "HW_04", builds: [b621, b621], description: "14 (the strip mall's McGuffinsBooks and Noms, gas stations, the camping store, SUB houses): 18 ghost decorations" },
    { flag: "HW_05", builds: [b621, b621], description: "7 (the Palms resort, gas station and houses, two REC plots): 14 ghost decorations" },
    { flag: "HW_06", builds: [b621, b621], description: "7 (Athena_POI_Diner_001, the SUB bunker and houses, three MCM plots): 9 ghost decorations" },
    { flag: "HW_07", builds: [b621, b621], description: "6 (Athena_POI_RVPark_001, CTN plazas and towers): 29 ghost decorations" },
    { flag: "HW_08", builds: [b621, b621], description: "4 (Athena_POI_DriveIn_001, Athena_POI_Junkyard_001, Athena_POI_Lake_002, Athena_POI_ToiletFactory_001): 25 ghost decorations" }
  ] },
  // 7.20's Ice Storm Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_WinterDeimos, events/icestorm.js): served
  // by their dates on Season 7's replay, or always or never by their switch.
  { id: "iceStorm", name: "Battle Royale: the Ice Storm Challenges (7.20)", flags: [
    flag("LTM_WinterDeimos", [b720, b740], "The Ice Storm Challenges (Schedule_WinterDeimos: destroy the Ice Legion, more each day; Winter's Thorn for all, Blue Metallic for six; from 19 to 28 January 2019; 7.30 and 7.40: by this switch only)")
  ] },
  // 7.30's Showtime Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_Festivus, events/festivus.js): served by
  // their dates on Season 7's replay, or always or never by their switch.
  { id: "showtime", name: "Battle Royale: the Showtime Challenges (7.30)", flags: [
    flag("LTE_Festivus", [b730, b740], "The Showtime Challenges (Schedule_Festivus: search a Showtime poster, visit the venue, Keep It Mello at three places; Mello Made It Right, Keep It Mello, Marshy Smasher; from 30 January to 2 February 2019; 7.40: by this switch only)")
  ] },
  // 7.40's Overtime Challenges (Athena/Items/ChallengeBundleSchedules/Season7/Season7_OT_Schedule, events/overtime.js): served
  // by their dates on Season 7's replay, or always or never by their switch.
  { id: "overtime", name: "Battle Royale: the Overtime Challenges (7.40)", flags: [
    flag("LTE_S7_OverTime", [b740, b740], "The Overtime Challenges (Season7_OT_Schedule: 13 of the free ones for the Season 8 Battle Pass token, the Valentine wrap, the True Form and Season 7 loading screens, the Vines contrail; the Battle Pass's Powder, Trog and Onesie styles; more on the 3rd, 6th and 9th day; from 14 to 28 February 2019)")
  ] },
  // 8.20's High Stakes Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_Heist_V2, events/highstakes2019.js):
  // served by their dates on Season 8's replay, or always or never by their switch.
  { id: "highStakes2019", name: "Battle Royale: the High Stakes Challenges (8.20)", flags: [
    flag("LTM_HighStakes", [b820, b851], "The High Stakes Challenges of Season 8 (Schedule_LTM_Heist_V2: play the Getaway, win it, use a Grappler; the Heist back bling and its styles; 14 to 19 March 2019)")
  ] },
  // 8.30's Buccaneer's Bounty Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_PirateParty,
  // events/buccaneersbounty.js): served by their dates on Season 8's replay, or always or never by their switch.
  { id: "buccaneersBounty", name: "Battle Royale: the Buccaneer's Bounty Challenges (8.30)", flags: [
    flag("LTE_BootyBay", [b830, b851], "The Buccaneer's Bounty Challenges (Schedule_PirateParty: visit pirate camps for the Plunder glider, then one more a day: Buried Treasure for the Pirate Parrot spray, top 10s in squads with a friend, be the cannonball; all four for the Boobytrapped emote; from 10 to 16 April 2019)")
  ] },
  // 8.40's Air Royale Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_Goose, events/airroyale.js):
  // served by their dates on Season 8's replay, or always or never by their switch.
  { id: "airRoyale", name: "Battle Royale: the Air Royale Challenges (8.40)", flags: [
    flag("LTM_Goose", [b840, b851], "The Air Royale Challenges (Schedule_LTM_Goose: play Air Royale, Stormwing damage with SMGs, pistols and assault rifles, sky chests, destroy Stormwings, outlast, a top 5; three more on each of the third and fifth days; the Callsign Skull, Falcon, Wolf and Hornet wraps; from 17 to 24 April 2019)")
  ] },
  // 8.50's Endgame Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_Ashton, events/endgame.js): served by
  // their dates on Season 8's replay, or always or never by their switch.
  { id: "endgame", name: "Battle Royale: the Endgame Challenges (8.50)", flags: [
    flag("LTM_Ashton", [b850, b851], "The Endgame Challenges (Schedule_LTM_Ashton: Iron Man's Repulsors, Infinity Stones, play Endgame, then three more on each of the third, fifth and seventh days: Stormbreaker, the Chitauri Jetpack, Captain America's Shield, the Chitauri weapons, Hawkeye's grapple, wins on each side; any 10 for the Avengers Quinjet glider; from 25 April to 5 May 2019)")
  ] },
  // 8.51's Season 8 Overtime Challenges (Athena/Items/ChallengeBundleSchedules/Season8/Season8_ExtraCredit_Schedule,
  // events/extracredit.js): served by their dates on Season 8's replay, or always or never by their switch.
  { id: "extraCredit", name: "Battle Royale: the Season 8 Overtime Challenges (8.51)", flags: [
    flag("LTE_S8_ExtraCredit", [b851, b851], "The Season 8 Overtime Challenges (Season8_ExtraCredit_Schedule: collect coins in featured Creative islands and a top 10 in squads with a friend, then two more on each of the third and fifth days; the Battle Pass's two-stage styles for Sidewinder, Ember and Master Key; the Season 8 loading screen for 6; from 3 to 8 May 2019)")
  ] },
  // 9.01's Wick's Bounty Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_Wax, events/wicksbounty.js):
  // served by their dates on Season 9's replay, or always or never by their switch.
  { id: "wicksBounty", name: "Battle Royale: the Wick's Bounty Challenges (9.01 – 9.41)", flags: [
    flag("LTM_Wax", [b901, b941], "The Wick's Bounty Challenges (Schedule_LTM_Wax: win Wick's Bounty for the One Shot umbrella, play 5 matches for the Boogeyman wrap, gold tokens, 20 in one match, shotgun and assault rifle damage; any 5 for the Gold Token back bling; from 16 May 2019)")
  ] },
  // 9.10's Downtown Drop Challenges (Athena/Items/ChallengeBundleSchedules/Styles/BundleSchedule_Event_VigilanteBoard,
  // events/downtowndrop.js): served by their dates on Season 9's replay, or always or never by their switch.
  { id: "downtownDrop", name: "Battle Royale: the Downtown Drop Challenges (9.10 – 9.41)", flags: [
    flag("LTM_Vigilante", [b9100, b941], "The Downtown Drop Challenges (BundleSchedule_Event_VigilanteBoard: 13 challenges in the Downtown Drop LTM's island, two at once and the rest a day at a time; any 1 for the Back Board back bling, each for a spray or a Back Board style, all 13 for its Sweaty style; from 22 May 2019)")
  ] },
  // 9.21's Horde Rush Challenges (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_Mash, events/horderush.js): served
  // by their dates on Season 9's replay, or always or never by their switch.
  { id: "hordeRush", name: "Battle Royale: the Horde Rush Challenges (9.21 – 9.41)", flags: [
    flag("LTM_Mash", [b921, b941], "The Horde Rush Challenges (Schedule_LTM_Mash: headshots on the Horde, Poison Fiends or Explosive Brutes from 5 m, score multipliers, Spawn Obelisk damage, Gold Brutes, a win without being eliminated, four team-score stages; all 7 for the Fiend wrap; from 13 to 19 June 2019)")
  ] },
  // 9.30's 14 Days of Summer (Athena/Items/ChallengeBundleSchedules/LTM/Schedule_14DaysOfSummer and Balance/
  // ItemsForEventMapping, events/fourteendayssummer.js): served by their dates on Season 9's replay, or always or never by
  // their switches.
  { id: "fourteenDaysSummer", name: "Battle Royale and Save the World: the 14 Days of Summer (9.30 – 9.41)", flags: [
    flag("LTM_14DaysOfSummer", [b930, b941], "The 14 Days of Summer challenges (Schedule_14DaysOfSummer: one more each day, all 14 for the Banana Smoothie back bling) and Save the World's summer quests (one a day, all 14 for the Boom Bow); from 25 June to 15 July 2019"),
    ...["the Light Machine Gun", "the Quad Launcher", "the Burst Assault Rifle", "the Crossbow", "the Heavy Shotgun", "the Scoped Revolver",
      "the Compact SMG", "the Thermal Scoped Assault Rifle", "the Six Shooter", "the Bottle Rockets", "the Double Barrel Shotgun",
      "the Tactical Submachine Gun", "the Bolt-Action Sniper Rifle", "the Suppressed Assault Rifle"].map((weapon, index) =>
      flag(`Unvaulting.Day${index + 1}`, [b930, b941], `Day ${index + 1}'s unvaulted weapon in the loot: ${weapon} (ItemsForEventMapping; ${25 + index > 30 ? `${index - 5} July` : `${25 + index} June`} 2019, for a day)`))
  ] },
  // 9.40's Jetpack (Balance/ItemsForEventMapping's EventFlag.Jetpack, events/datedflags.js jetpack940): served by its dates
  // on Season 9's replay, or always or never by its switch.
  { id: "jetpack940", name: "Battle Royale: the Jetpack's return (9.40)", flags: [
    flag("Jetpack", [b940, b940], "The Jetpack in the loot (ItemsForEventMapping; from The Final Showdown, 20 July 2019, to Update v9.41, 23 July)")
  ] },
  // 9.41's Season 9 Overtime Challenges (Athena/Items/ChallengeBundleSchedules/Season9/Season9_OT_Schedule,
  // events/overtime941.js): served by their dates on Season 9's replay, or always or never by their switch.
  { id: "overtime941", name: "Battle Royale: the Season 9 Overtime Challenges (9.41)", flags: [
    flag("LTE_S9_Overtime", [b941, b941], "The Season 9 Overtime Challenges (Season9_OT_Schedule: the Battle Pass's two-stage styles for Bunker Jonesy, Stratus and Masako, assists with a friend, shotgun damage and a visit to Polar Peak, Loot Lake and Pressure Plant, three more on the fourth and seventh days; the Ready to Fight, Quest for the Cup and Season 9 loading screens; from 23 to 31 July 2019)")
  ] },
  // 9.41's 2nd Birthday and the World Cup Battle Bus (events/birthday941.js): served by their dates on Season 9's replay, or
  // always or never by their switches. The birthday bus goes with Anniversary2019_BR and the World Cup bus flies otherwise
  // (events/battlebus.js), unless a bus's own switch says else.
  { id: "birthday941", name: "Battle Royale: the 2nd Birthday and the World Cup Battle Bus (9.41)", flags: [
    flag("Anniversary2019_BR", [b941, b941], "The 2nd Birthday Challenges (Schedule_Birthday2019_BR: 10 matches, dance at 10 Birthday Cakes, outlast 500, 50 health or shield from cake; all 4 for the Birthday Slice pickaxe) and the Birthday Cakes; from 25 to 31 July 2019"),
    flag("BirthdayBattleBus2nd", [b941, b941], "The 2nd Birthday Battle Bus (BR_Decor_BirthdayBus_2nd; with Anniversary2019_BR)"),
    flag("WorldCupBattleBus", [b941, b941], "The World Cup Battle Bus (BR_Decor_WorldCupBus; 9.41's bus while the birthday's isn't)")
  ] },
  // 10.00's Urgent Missions (Athena/Items/ChallengeBundleSchedules/Season10/UrgentMissions, events/seasonx.js): served by
  // their dates on Season X's replay, or always or never by their switches.
  { id: "urgentMissions1000", name: "Battle Royale: the Urgent Missions (10.00 – 10.40)", flags: [
    flag("Season10_UrgentMission_1", [b10000, b1040], "B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01: a quest a day for seven days, all seven for the B.R.U.T.E. Squad loading screen; from 2 to 8 August 2019)"),
    flag("Season10_UrgentMission_2", [b10000, b1040], "Shootout At Sundown (Schedule_BR_S10_Daily_Week02: a quest a day for seven days, all seven for the Shootout At Sundown loading screen; from 8 to 15 August 2019)"),
    // 10.10's two more.
    flag("Season10_UrgentMission_3", [b1010, b1040], "The Leftovers (Schedule_BR_S10_Daily_Week03: a quest a day for seven days, all seven for The Leftovers loading screen; from 15 to 22 August 2019)"),
    flag("Season10_UrgentMission_4", [b1010, b1040], "Junk Storm (Schedule_BR_S10_Daily_Week04: a quest a day for seven days, all seven for the Junk Storm loading screen; from 22 to 29 August 2019)"),
    // 10.20's two more.
    flag("Season10_UrgentMission_5", [b1020, b1040], "Catastrophic (Schedule_BR_S10_Daily_Week05: a quest a day for seven days, all seven for the Catastrophic loading screen; from 29 August to 4 September 2019)"),
    flag("Season10_UrgentMission_6", [b1020, b1040], "The Return (Schedule_BR_S10_Daily_Week06: a quest a day for seven days, all seven for The Return loading screen; from 5 to 11 September 2019)"),
    // 10.30's one more.
    flag("Season10_UrgentMission_7", [b1030, b1040], "Summer Slurp (Schedule_BR_S10_Daily_Week07: a quest a day for seven days, all seven for the Summer Slurp loading screen; from 12 to 18 September 2019)"),
    // 10.31's one more.
    flag("Season10_UrgentMission_8", [b1031, b1040], "Gothic (Schedule_BR_S10_Daily_Week08: a quest a day for seven days, all seven for the Gothic loading screen; from 19 to 25 September 2019)"),
    // 10.40's two more.
    flag("Season10_UrgentMission_9", [b1040, b1040], "Ready or not... (Schedule_BR_S10_Daily_Week09: a quest a day for seven days, three for the Ready or not... loading screen; from 26 September to 2 October 2019)"),
    flag("Season10_UrgentMission_10", [b1040, b1040], "Last Stop (Schedule_BR_S10_Daily_Week10: a quest a day for seven days, three for the Last Stop loading screen; from 3 October 2019 to the season's end)")
  ] },
  // 10.20's Welcome to Pandora challenges (Athena/Items/ChallengeBundleSchedules/Season10/Season10_Schedule_Event_Oak,
  // events/seasonx.js): served by their dates on Season X's replay, or always or never by their switch.
  { id: "pandora1020", name: "Battle Royale: the Welcome to Pandora Challenges (10.20 – 10.40)", flags: [
    flag("S10_Oak", [b1020, b1040], "Fortnite X Mayhem's Welcome to Pandora Challenges (Season10_Schedule_Event_Oak: Cash, eliminations, chests and shields in Pandora, Claptrap's eye, Vault Symbols; all 6 for the Mayhem wrap; from 27 August to 10 September 2019)")
  ] },
  // 10.30's A Meteoric Rise (Athena/Items/ChallengeBundleSchedules/Season10/Season10_Schedule_MysteryMission,
  // events/seasonx.js): served by its dates on Season X's replay, or always or never by its switch; given to Battle Pass
  // owners only.
  { id: "mystery1030", name: "Battle Royale: A Meteoric Rise (10.30 – 10.40)", flags: [
    flag("S10_Mystery", [b1030, b1040], "A Meteoric Rise, Season X's Mystery Mission for Battle Pass owners (Season10_Schedule_MysteryMission: Junk Rift structures, Rift Zones, Glitched Foraged Items, the Zero Point's cube, rift and meteor pod; the Star Surge back bling at four, The Scientist at seven; from 14 September 2019 to the season's end)")
  ] },
  // 10.31's Welcome to Gotham City Challenges (Athena/Items/ChallengeBundleSchedules/Season10/
  // Season10_Schedule_Event_BlackMonday, events/seasonx.js): served by their dates on Season X's replay, or always or never
  // by their switch.
  { id: "blackMonday1031", name: "Battle Royale: the Welcome to Gotham City Challenges (10.31, 10.40)", flags: [
    flag("LTE_BlackMonday", [b1031, b1040], "Fortnite X Batman's Welcome to Gotham City Challenges (Season10_Schedule_Event_BlackMonday: Explosive Batarang damage, Bat Signals, the Batman Grapnel Gun, Joker gas canisters; The Bat And The Cat loading screen at two, the Bat banner and The Bat spray at four, the Catwing glider at all six; from 21 to 30 September 2019)")
  ] },
  // 10.40's Out of Time Challenges (Athena/Items/ChallengeBundleSchedules/Season10/Season10_OT_Schedule, events/seasonx.js) and
  // Zone Wars Challenges (Athena/Items/ChallengeBundleSchedules/Styles/BundleSchedule_Event_ZebraWallet): served by their
  // dates on Season X's replay, or always or never by their switches.
  { id: "overtime1040", name: "Battle Royale: the Out of Time Challenges (10.40)", flags: [
    flag("LTE_S10_Overtime", [b1040, b1040], "Season X's Out of Time Challenges (Season10_OT_Schedule: Battle Pass tiers 47, 70 and 87 for Y0ND3R's, Sparkle Supreme's and Eternal Voyager's styles, the Visitor recordings, damage, outlast, chests; all six for the Season X loading screen; from 8 October 2019 to the season's end)")
  ] },
  { id: "zoneWars1040", name: "Battle Royale: the Zone Wars Challenges (10.40)", flags: [
    flag("LTM_ZebraWallet", [b1040, b1040], "The Zone Wars Challenges (BundleSchedule_Event_ZebraWallet: Zone Wars matches, eliminations, assault rifle and shotgun damage, healing, building; all six for the Starcrest Shift back bling; from 27 September to 6 October 2019)")
  ] },
  // 11.10's Fortnitemares 2019 and Creative Curse (events/fortnitemares2019.js): served as their cards say, or always or never by
  // their switches.
  { id: "fortnitemares2019", name: "Battle Royale: Fortnitemares 2019 (11.10)", flags: [
    flag("LTE_Fortnitemares2019", [b1110, b1110], "Fortnitemares 2019: the Welcome to Fortnitemares Challenges (Season11_Schedule_Event_Fortnitemares) and, with them, the haunted island (HW2019); from 29 October to 5 November 2019"),
    { flag: "HW2019", builds: [b1110, b1110], description: "The island's part alone: the corrupted sky, haunted furniture, decorations and jump scares" }
  ] },
  { id: "creativeCurse2019", name: "Battle Royale: the Creative Curse Challenges (11.10)", flags: [
    flag("LTM_Hyena", [b1110, b1110], "The Creative Curse Challenges (BundleSchedule_Event_Hyena: Gun Fright, Retribution, Mansion of Power and the Fortnitemares featured islands; XP, the Spreading Chaos spray, the Back Board's styles; from 29 October to 5 November 2019)")
  ] },
  // 11.11's Star Wars ship (events/starwars2019.js): served by its dates, or always or never by its switch.
  { id: "starWarsShip1111", name: "Battle Royale map: the Star Wars ship (11.11)", flags: [
    { flag: "COL_01", builds: [b1111, b1111], description: "The imperial ship in the sky (ColumbusLevel, which Columbus_BP_Loader streams in as a match starts); from 15 November 2019" }
  ] },
  // 11.21's Risky Reels works (events/galileo2019.js): served by their dates, or always or never by their switches.
  { id: "galileo1121", name: "Battle Royale map: the Risky Reels works (11.21)", flags: [
    { flag: "GalRisky_001", builds: [b1121, b1121], description: "Trucks and cars block Risky Reels (Apollo_POI_Risky_Gal_001, which BP_CalendarDynamicPOISelect turns on as a match starts); from 4 December 2019" },
    { flag: "GalRisky_002", builds: [b1121, b1121], description: "The trucks are in, the crane and backhoes moving the cars (Apollo_POI_Risky_Gal_002); from 6 December 2019" },
    { flag: "GalRisky_003", builds: [b1121, b1121], description: "The cars gone, cones, an excavator and containers (Apollo_POI_Risky_Gal_003); from 8 December 2019" },
    { flag: "GALP", builds: [b1121, b1121], description: "The Star Wars event's posters at Risky Reels (Apollo_Galileo_Wall_Poster); from 7 December 2019" }
  ] },
  // 11.30's Star Wars event at Risky Reels and its challenges (events/galileo2019.js): served by their dates, or always or never by
  // their switches. 11.31's paks keep the selects, their keys and the schedules (its flag scan has every one of 11.30's). Without a key the drive-in is the build's own, finished with the event's countdown (LF_Athena_POI_25x25_Risky_Gal_Fnl2).
  { id: "galileo1130", name: "Battle Royale map: the Star Wars event's Risky Reels (11.30)", flags: [
    { flag: "Gal_004", builds: [b1130, b1131], description: "Risky Reels finished for the event, its pads built and lit (Apollo_POI_Risky_Gal_004, which BP_CalendarDynamicPOISelect turns on as a match starts); on 14 December 2019" },
    { flag: "Gal_Crashes", builds: [b1130, b1131], description: "The five TIE fighter crash sites (Apollo_5x5_Galileo_Ferry_01 to _06); from the event's end, 14 December 2019" },
    { flag: "Risky_001", builds: [b1130, b1131], description: "Risky Reels back as it was before the works (Apollo_POI_RiskyReels_001); from 15 December 2019" }
  ] },
  { id: "galileoChallenges1130", name: "Battle Royale: the Star Wars Challenges (11.30)", flags: [
    flag("LTE_Galileo", [b1130, b1131], "The Star Wars Challenges (Season11_Schedule_Event_Galileo: lightsabers, the TIE fighter crash sites, First Order Stormtroopers; the Jedi Order banner, the First Order back bling, the Jedi Training emote; from 14 to 23 December 2019)"),
    flag("LTE_Galileo_Feats", [b1130, b1131], "The Star Wars feats (Season11_Schedule_Event_Galileo_Feats, Season11_Galileo_Feat_Bundle)")
  ] },
  // 11.31's Winterfest 2019 (events/winterfest2019.js): served by its dates, or always or never by its switches.
  { id: "winterfest1131", name: "Battle Royale: Winterfest 2019 (11.31)", flags: [
    flag("LTE_WinterFest", [b1131, b1131], "The Winterfest Lodge (Frontend_CozyLodge, GSC_DynamicLevelStreaming) and its presents (AthenaRewardGraph:winterfest, one key a day); from 18 December 2019 to 7 January 2020"),
    flag("Winterfest.Tree", [b1131, b1131], "The Lodge's Christmas tree (Frontend_CozyLodge)"),
    flag("LTE_Winterfest2019", [b1131, b1131], "The Winterfest Challenges (Season11_Schedule_Event_Winterfest: Crackshot's stocking, a challenge a day)")
  ] },
  // 11.30's XP coins (events/events.js coinCollectXP): served by the build from 11.30 to 11.50, off by its switch.
  { id: "xpCoins1130", name: "Battle Royale: XP coins (11.30 to 11.50)", flags: [
    flag("LTE_CoinCollectXP", [b1130, b1150], "The XP coins on the island (Season11_Schedule_Event_CoinCollect; BP_ItemCollection_Touch in Apollo_ItemCollect, each coin its own quest); from v11.30 to the season's end")
  ] },
  // 11.50's Love and War (events/loveandwar.js): served by its dates, or always or never by its switch.
  { id: "loveAndWar1150", name: "Battle Royale: Love and War (11.50)", flags: [
    flag("LTM_Sourdropper", [b1150, b1150], "The Search and Destroy challenges (BundleSchedule_Event_Sourdropper: Love and War's Love and War tokens, seven at the start and two more a day for four days; the Back Board's Love style, the Love and War loading screens and banners; from 5 to 17 February 2020)")
  ] },
  // 12.21's Spy Games and Awaken Oro (events/spygames.js, events/oro.js): each served by its dates, or always or never by its switch.
  { id: "spyGames1221", name: "Battle Royale: Spy Games (12.21 – 12.61)", flags: [
    flag("LTE_SpyGames", [b1221, b1261], "The Spy Games challenges (Schedule_LTM_S12_SpyGames: win, deal damage and eliminate players in an Operation; from 17 March 2020 to the season's end)")
  ] },
  // 12.21's faction level cap (events/events.js techRelease1220): served by the build, off by its switch (the cap stays 10).
  { id: "techRelease1221", name: "Battle Royale: Spy Games faction levels 11 to 18 (12.21)", flags: [
    flag("LTE_TechRelease_12.20_HF", [b1221, b1221], "Spy Games faction levels 11 to 18 (PTID_SpyTeam_01 and _02's LevelCaps: 10, or 18 under CalendarEvent_FactionLTM_MaxLevel); Update v12.20's hotfix")
  ] },
  // 12.30's (events/events.js techRelease1230): served by the build, off by its switch (the cap stays 26).
  { id: "techRelease1230", name: "Battle Royale: Spy Games faction levels 27 to 33 (12.30)", flags: [
    flag("LTE_TechRelease_12.30_HF", [b1230Earlier, b1230], "Spy Games faction levels 27 to 33 (PTID_SpyTeam_01 and _02's LevelCaps: 26, or 33 under CalendarEvent_FactionLTM_MaxLevel); Update v12.30's hotfix")
  ] },
  { id: "oro1221", name: "Battle Royale: Awaken Oro (12.21 – 12.30)", flags: [
    flag("LTE_Oro", [b1221, b1230], "The Oro challenges (Season12_Schedule_Event_Oro: the Gilded Crowbar wrap at two, Oro's Gilded Crowbar pickaxe at all of them; from 25 to 31 March 2020)")
  ] },
  // 12.41's Astronomical challenges (events/astronomical.js): served by their dates, or always or never by the switch.
  { id: "astronomicalChallenges1241", name: "Battle Royale: the Astronomical challenges (12.41 – 12.61)", flags: [
    flag("LTE_JerkyChallenges", [b1241, b1261], "The Astronomical challenges (Season12_Jerky_Schedule: dance at The Yacht or Apres Ski, bounce off Astro heads, visit the stage; the Rage emote for all three; from 21 April 2020 to the season's end)")
  ] },
  // 12.60's Storm the Agency (events/stormtheagency.js): served by its dates, or always or never by its switch.
  { id: "stormTheAgency1260", name: "Battle Royale: Storm the Agency (12.60 – 12.61)", flags: [
    flag("LTE_StormTheAgency", [b1260, b1261], "The Storm the Agency challenges (Season12_Schedule_Event_StormTheAgency: land at The Agency, survive storm circles, open faction chests at Spy Bases, swim over The Agency's hatches, eliminate henchmen at Safe Houses; the Shadow Stalker glider for all five; from 26 May 2020 to the season's end)")
  ] },
  { id: "rocket", name: "Battle Royale map: Blast Off (the rocket launch)", managedBy: "rocketLaunch", flags: [
    { flag: geodeCountdown, builds: [b450, b45], description: "The hologram counts down to the launch" },
    { flag: geodeBegin, builds: [b450, b45], description: "The 4-minute launch sequence" },
    { flag: geodeOver, builds: [b450, b45], description: "After the launch: the lair is gone" },
    { flag: riftGrowth, builds: [b450, b45], description: "The sky's crack grows for 13.6 days" }
  ] },
  { id: "oddities", name: "Battle Royale map: rifts (oddities)", flags: oddities.flatMap(({ number, prop, rift, tell, event }) => [
    { flag: tell, builds: [b450, b45], description: `Rift ${number}: ${prop} shimmers (the rift forms)` },
    { flag: event, builds: [b450, b45], description: `Rift ${number}: ${prop} is rifted ${rift}` }
  ]) }
];

const catalog = new Map(season4FlagGroups.flatMap((group) => group.flags.map((entry) => [entry.flag.toLowerCase(), { ...entry, group }])));
export const season4Flag = (name) => catalog.get(String(name ?? "").toLowerCase());
export const switchable = (entry) => entry && !entry.group.managedBy;
export const onBuild = (entry, changelist) => {
  const number = Number(changelist);
  return Number.isInteger(number) && number >= entry.builds[0] && number <= entry.builds[1];
};

export const odditiesModes = ["off", "launch", "dates", "custom"];
export const defaultSeason4Flags = { overrides: {}, oddities: "off", schedule: [] };

// The admin's own rift times (the "custom" oddities mode, Core-Backend #304): [{number, tellAt, eventAt}] with ISO times,
// one per rift that has them, by number. tellAt (the rift forms, _Tell) is no later than eventAt (the prop is rifted,
// _Event); a rift without times isn't scheduled. They stay, as the "launch" mode's do.
const validTime = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));
const riftEntry = (number, tellAt, eventAt) => ({ number, tellAt: new Date(tellAt).toISOString(), eventAt: new Date(eventAt).toISOString() });
const maxHours = 24 * 30;

// Every rift's times from a start and a spacing: rift n forms at startAt + (n - 1) * spacingHours, and its prop is
// rifted warningHours after that. Epic's: a day apart, each prop gone a day after its rift formed (24 and 24).
export function spacedOdditySchedule({ startAt, spacingHours = 24, warningHours = 24 } = {}) {
  const spacing = Number(spacingHours);
  const warning = Number(warningHours);
  const inRange = (hours) => Number.isFinite(hours) && hours >= 0 && hours <= maxHours;
  if (!validTime(startAt) || !inRange(spacing) || !inRange(warning)) return null;
  const start = Date.parse(startAt);
  const hour = 3600000;
  return oddities.map(({ number }, index) => riftEntry(number, start + index * spacing * hour, start + (index * spacing + warning) * hour));
}

// The schedule input: {startAt, spacingHours, warningHours} replaces every rift's times; a list
// [{number, tellAt, eventAt}] sets those rifts' over the current ones (both times null removes a rift's); null clears
// it. Returns the new schedule, or null when the input isn't a valid schedule.
export function odditySchedulePatch(value, current = []) {
  if (value === null) return [];
  if (Array.isArray(value)) {
    const byNumber = new Map((Array.isArray(current) ? current : []).map((entry) => [entry.number, entry]));
    for (const item of value) {
      const number = Number(item?.number);
      if (!oddities.some((oddity) => oddity.number === number)) return null;
      if (item.tellAt === null && item.eventAt === null) { byNumber.delete(number); continue; }
      if (!validTime(item.tellAt) || !validTime(item.eventAt) || Date.parse(item.tellAt) > Date.parse(item.eventAt)) return null;
      byNumber.set(number, riftEntry(number, item.tellAt, item.eventAt));
    }
    return [...byNumber.values()].sort((a, b) => a.number - b.number);
  }
  if (value && typeof value === "object") return spacedOdditySchedule(value);
  return null;
}

// The events config's season4Flags: {overrides: {flag: "on" | "off"} (a switchable flag of the catalog, "auto" or null
// removes it), oddities: "off" | "launch" | "dates" | "custom", schedule: the custom mode's rift times}. Overrides merge
// into the current ones, and a schedule list into the current schedule by rift (odditySchedulePatch).
export function sanitizeSeason4Flags(value, current = defaultSeason4Flags) {
  const result = { overrides: { ...(current?.overrides ?? {}) }, oddities: odditiesModes.includes(current?.oddities) ? current.oddities : "off",
    schedule: (Array.isArray(current?.schedule) && odditySchedulePatch(current.schedule)) || [] };
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  if (value.overrides && typeof value.overrides === "object" && !Array.isArray(value.overrides)) {
    for (const [name, state] of Object.entries(value.overrides)) {
      const entry = season4Flag(name);
      if (!switchable(entry)) continue;
      if (state === "on" || state === "off") result.overrides[entry.flag] = state;
      else if (state === "auto" || state === null) delete result.overrides[entry.flag];
    }
  }
  if (odditiesModes.includes(value.oddities)) result.oddities = value.oddities;
  if (value.schedule !== undefined) result.schedule = odditySchedulePatch(value.schedule, result.schedule) ?? result.schedule;
  return result;
}

export const season4Settings = (config = currentEventsConfig()) => sanitizeSeason4Flags(config?.season4Flags);

// The flags the admin switched on and off for a build (the Automatic mode only; the forced and Custom modes are whole
// lists of their own).
export function season4Overrides(changelist = currentBuild(), config = currentEventsConfig()) {
  const on = [];
  const off = [];
  if (!config || (config.mode ?? "auto") === "auto") {
    for (const [name, state] of Object.entries(season4Settings(config).overrides)) {
      const entry = season4Flag(name);
      if (!switchable(entry) || !onBuild(entry, changelist)) continue;
      (state === "on" ? on : off).push(entry.flag);
    }
  }
  return { on, off };
}

