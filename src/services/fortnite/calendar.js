import { createHash } from "node:crypto";
import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { currentBuild } from "../../builds/context.js";
import { activeEventFlags, currentEventsConfig, eventsActiveUntil, isEventActive, ltmFortnitemares, ltmLilKevin, partyRoyaleStageCalendarEvent,
  partyRoyaleStageSince } from "../../events/events.js";
import { partyRoyaleRevisions } from "../content/partyroyale.js";
import { fiftyFifty, fiftyFiftyRegions } from "../../events/fiftyfifty.js";
import { ltmEventFlags, ltmModes, nextLtmChange } from "../../events/ltms.js";
import { regionCodes } from "../../matchmaking/regions.js";
import { eventStoreEnds } from "../../store/eventstore.js";
import { offerJson } from "../../store/catalog.js";
import { communityVotesState } from "../../store/communityvotes.js";
import { hasItemShop, nextRotation, seasonEnd, weeklyStoreEnd } from "../../store/itemshop.js";
import { hasSeasonShop } from "../../store/seasonshop.js";
import { sectionStoreEnds } from "../../store/shopsections.js";
import { athenaChallengeSchedules, athenaSeason } from "../../gamedata/athena.js";
import { challengeSeasonBegin, seasonEventStart, weekPlan } from "../../profiles/challenges.js";
import { seasonTemplateId } from "../../profiles/seasons.js";
import { rocketLaunchStates } from "../../events/rocketlaunch.js";
import { mergeTimedStates, odditiesStates } from "../../events/oddities.js";
import { tomatoRiftStates } from "../../events/tomatorift.js";
import { birthdayActiveUntil, birthdayChallengeStates } from "../../events/birthday2018.js";
import { cubeStates } from "../../events/cube.js";
import { highStakesStates } from "../../events/highstakes.js";
import { fourteenDaysStates } from "../../events/fourteendays.js";
import { fortnitemaresDecorStates, holidayDecorStates } from "../../events/holidaydecor.js";
import { iceKingStates, iceStormMeltStates, iceStormStates } from "../../events/icestorm.js";
import { festivusStates, showtimeStates } from "../../events/festivus.js";
import { overtimeStates } from "../../events/overtime.js";
import { hunterPortalStates } from "../../events/hunterportals.js";
import { zeroPointStates } from "../../events/zeropoint.js";
import { legendaryQuestStates } from "../../events/legendaryquests.js";
import { highStakes2019States } from "../../events/highstakes2019.js";
import { buccaneersBountyStates } from "../../events/buccaneersbounty.js";
import { airRoyaleStates } from "../../events/airroyale.js";
import { endgameStates } from "../../events/endgame.js";
import { wicksBountyStates } from "../../events/wicksbounty.js";
import { downtownDropStates } from "../../events/downtowndrop.js";
import { hordeRushStates } from "../../events/horderush.js";
import { fourteenDaysSummerStates } from "../../events/fourteendayssummer.js";
import { map930States } from "../../events/season9map.js";
import { finalShowdownStates } from "../../events/finalshowdown.js";
import { jetpack940States } from "../../events/jetpack940.js";
import { starWarsShipStates } from "../../events/starwars2019.js";
import { galileo1130States, galileoChallenges1130States, galileoLive1130States, galileoStates, starWarsDayStates } from "../../events/galileo2019.js";
import { winterfestStates } from "../../events/winterfest2019.js";
import { loveAndWarStates } from "../../events/loveandwar.js";
import { spyGamesStates } from "../../events/spygames.js";
import { deadpoolTakeoverStates } from "../../events/donutshop.js";
import { oroStates } from "../../events/oro.js";
import { astronomicalChallengesStates, astronomicalStates } from "../../events/astronomical.js";
import { theDeviceStates } from "../../events/thedevice.js";
import { stormTheAgencyStates } from "../../events/stormtheagency.js";
import { floodWaterStates } from "../../events/floodwater.js";
import { giantWhirlpoolStates } from "../../events/whirlpool.js";
import { galactusEventStates } from "../../events/galactus.js";
import { galactusCountdownStates, galactusSkyStates, marvelLandmarkStates, nexusWarTeaserStates, starkBeaconStates, starkBusStates, starkHangarStates, starkWhiteboardStates, turboStates } from "../../events/nexuswar.js";
import { goldLodge1150States } from "../../events/goldlodge1150.js";
import { overtime941States } from "../../events/overtime941.js";
import { birthday941States } from "../../events/birthday941.js";
import { birthday1420States } from "../../events/birthday1420.js";
import { midasRevengeStates } from "../../events/midasrevenge.js";
import { newYear2021States, snowdownStates, spyWithinStates, wakandaForeverStates } from "../../events/snowdown.js";
import { fortifiedStates, movingCirclesStates, spireQuestStates, springBreakoutStates } from "../../events/update1610.js";
import { impossibleEscapeStates } from "../../events/update1640.js";
import { battleBusEvents } from "../../events/battlebus.js";
import { creativeCurse2019States, fortnitemares2019States } from "../../events/fortnitemares2019.js";
import { blackMonday1031States, mystery1030States, overtime1040States, pandora1020States, riftZonesStates, urgentMissionsStates,
  zoneWars1040States } from "../../events/seasonx.js";
import { theEndBuild, theEndCalendarIntervalMins, theEndCalendarMinutes, theEndStates } from "../../events/theend.js";
import { extraCreditStates } from "../../events/extracredit.js";
import { unvaultingStates } from "../../events/unvaulting.js";
import { earthquakesStates, s8HeatStates } from "../../events/s8leadup.js";
import { islandStates } from "../../events/island.js";
import { butterflyStates } from "../../events/butterfly.js";
import { distantFogStates } from "../../events/distantfog.js";
import { blockStates } from "../../events/block.js";
import { fortnitemaresActiveUntil, lilKevinActiveUntil } from "../../events/fortnitemares2018.js";

// 1.8's event calendar (ScheduledEvents' FCalendarDownload): {currentTime, channels: {<channel>: FEventsTimeline
// {cacheExpire, states: [FEventChannelState {validFrom, activeEvents: [{eventName, activeUntil}], state}]}}}. The
// client reads its client-events channel (1.8 sub_70EEC0) and asks again at cacheExpire; without an answer it asked
// many times a second. The events active are the ones Core runs on the requesting build (events/events.js), named by
// their event flag, as RequestEventFlags and ClientQuestLogin tell the quest manager (🟡: 1.8 takes its flags from
// those MCP notifications; nothing found in it reads the calendar's event names).
//
// The state is the channel's FFortClientEventsState {seasonId, seasonEnd, weeklyStoreEnd} (sub_70EEC0 registers
// "client-events" with it). Its weeklyStoreEnd is what the Battle Royale store's weekly countdown counts to
// (GetWeeklyStoreEndDate 0x2E82B70), so 1.8 and later get the item shop's (store/itemshop.js), and the calendar is good
// no later than then, so that the client asks again for the next one. Its seasonEnd is what 1.8.2's Season Shop counts
// down to (GetSeasonStoreEndDate, store/seasonshop.js), sent to the builds with one.
//
// 1.10 (CL-3790078, UE 4.19) names an active event FEventRecord {EventType, ActiveUntil} where 1.8 to 1.9.1 have
// EventName, and gives the calendar to its UFortSeasonalEventManager (0x7F0BF0 registers both channels). Its
// client-events state's base, FFortRotationalContentEventsState, holds ActiveEventFlags: the event flags the manager runs
// its event items on (0x7E02C0: these, plus the player's region's EventFlagsForcedOn less its EventFlagsForcedOff, plus
// the hotfix's EventFlagsForcedOnByHotfix less ...OffByHotfix), BR_Playlist_50v50's EventFlag.BR.Allow50v50 among them.
// Its client-matchmaking channel (FFortMatchmakingEventsState) switches 50v50's queue on by region while that event runs
// (events/fiftyfifty.js), and from 1.11 the lobby's event queues (EventFlagsForcedOn Event1 to Event8: Sneaky
// Silencers, High Explosives, Shooting Test #1, Sniper Shootout) while the admin panel has them on, by hand or by their
// original dates (events/ltms.js). With the dates on, the calendar is good no later than the next LTM's start or end.
//
// 1.11 (CL-3807424) sends the season in the client-events state (1.10 has the field and gets none, as its profile has no
// season_num: profiles/seasons.js): FFortClientEventsState {SeasonNumber (+0x140),
// SeasonTemplateId (+0x148), SeasonEnd, WeeklyStoreEnd, StwEventStoreEnd, StwWeeklyStoreEnd}. Its season is Season 2
// (gamedata AthenaSeason2, profiles/seasons.js): seasonNumber 2, seasonTemplateId "AthenaSeason:athenaseason2", and its
// Battle Pass tab counts down to seasonEnd (AthenaSeasonTab: GetSeasonStoreEndDate). Its event flags turn the winter
// lobby on (EventFlag.LobbyWinterDecor, events/events.js). Save the World's Event Store (1.11 to 3.3, 3.5.1) counts down to
// stwEventStoreEnd and stwWeeklyStoreEnd (store/eventstore.js).
//
// 4.5 (CL-4159770, CL-4166199) runs Blast Off, the rocket launch, from this channel (events/rocketlaunch.js): with a
// launch time set, client-events holds a state for each part of it from the one now on (validFrom its start), each
// naming the build's flags and the rocket's calendar events (EventFlag.BR_S4_Geode_Countdown, _Begin, _Over and
// EventFlag.BR_S4_Rift_Growth) with their activeSince and activeUntil, which the map's FortAsyncAction_CalendarEventWatcher
// counts to; and it is good no later than the next part. The rifts of July 2018 (Athena_OdditiesActors' _Tell and _Event
// flags, events/oddities.js) join those parts the same way when the admin panel schedules them, and so does 5.21's Tomato
// Town rift (Athena_GameplayActors' BR_S5_Oddity_Tomato_Tell and _Event, events/tomatorift.js) on Season 5's replay, and
// 5.30's Cube (its crack, lightning, rolls, runes and the lake: events/cube.js; 5.40's and 5.41's too), and 5.40's High
// Stakes (EventFlag.LTM_Heist, events/highstakes.js; 5.41's too), and 6.00's floating island (EventFlag.BR_S6_Island_*,
// events/island.js) on Season 6's replay, and 6.21's Butterfly (POI0, the Cube's crack and drain, POI1: events/butterfly.js)
// when the admin panel schedules it, and 6.30's snowstorm (BR_S6_Approach_01 and _02) and 6.31's iceberg (BR_S6_Approach_03
// and _Overlap, events/distantfog.js), each on its own build, and Season 7's The Block (7.00's R0 and R1, 7.10's slab1 to
// slab4: events/block.js), which is the map and so is served with the seasonal events off too, and 7.20's Ice King (LoadLevel,
// WDK, warning, Countdown, R0, LoadSequence, WD0 to WD2 and SP: events/icestorm.js).
export const calendarCacheMinutes = 60;
const seasonalEventManagerBuild = 3790078;
// From 9.00 (CL-6337466; 7.10's exe has no such member, 7.20-8.51 weren't checked) the client-events state also holds
// DailyStoreEnd, Epic's end of the item shop's day: 12.21's UFortDirectAcquisitionWidgetBase::GetDailyStoreEndDate (exec
// 0xFFFF8009627639A0 -> 0xFFFF800962289DC0 -> 0xFFFF80095F8570D0, image base 0xFFFF80095D730000) reads it (+0x180) and,
// without one, counts to the next UTC midnight (0xFFFF80095E743820). The shop changes at the admin's rotation hour
// (store/itemshop.js nextRotation), so it is sent, and the calendar is good no later than then for the next day's.
const dailyStoreEndBuild = 6337466;

// Core's: the calendar's revision, which changes whenever the admin panel changes what the timeline serves (the events
// config, the rocket launch among it, the Seasonal Events switch and the LTM queues and their original dates). A
// gameserver fetches the timeline once and then at its cacheExpire plus up to an hour (4.5's automatic refresh), so a
// running match would see an admin's change that late; CoreV2 asks here every few seconds and, when the revision
// changes, calls AFortGameState::Client_RefreshEventCalendar, the game's multicast that has the server and its players
// fetch the timeline at once.
//   GET /fortnite/api/game/v2/calendar/revision -> {revision: "<12 hex digits>"}
// What the timeline serves on its own as time passes (the next part of a scheduled launch, an LTM's window) is in the
// states and cacheExpire the server already has, so it changes no revision.
export function calendarRevision(settingsValue) {
  const value = settingsValue ?? {};
  const inputs = { events: value.events ?? null, seasonalEvents: value.seasonalEvents !== false,
    matchmakingModes: value.matchmakingModes ?? null, ltmOriginalDates: value.ltmOriginalDates === true,
    ltmCloseEncounters: value.ltmCloseEncounters ?? null,
    // All game modes (events/ltms.js allGameModesOn); off, the revision is as it was.
    ...(value.allGameModes === true ? { allGameModes: true } : {}),
    // The item shop's vote; on Epic's dates, the revision is as it was.
    ...(value.communityVote === "on" || value.communityVote === "off" ? { communityVote: value.communityVote } : {}),
    // Fortnitemares' launch-day outage moves LTM windows too (#367); off, the revision is as it was.
    ...(value.fortnitemaresOutage === true ? { fortnitemaresOutage: true } : {}) };
  return createHash("sha1").update(JSON.stringify(inputs)).digest("hex").slice(0, 12);
}

export function calendarRoutes({ tokens, settings }) {
  const router = express.Router();

  router.get("/fortnite/api/calendar/v1/timeline", requireAuth(tokens), (req, res) => {
    const now = new Date();
    const weeklyEnd = hasItemShop() ? weeklyStoreEnd(now) : undefined;
    const dailyEnd = hasItemShop() && Number(currentBuild()) >= dailyStoreEndBuild ? nextRotation(now) : undefined;
    const sectionEnds = sectionStoreEnds(now);
    const season = athenaSeason();
    const seasonEnds = hasSeasonShop() || season ? seasonEnd(now) : undefined;
    const stwEnds = eventStoreEnds(now);
    // From 3.0, the season's start, which the challenges tab counts the locked weeks from (profiles/challenges.js).
    const seasonBegin = challengeSeasonBegin(now);
    const challengeChange = seasonBegin ? weekPlan(now).changes : null;
    // 10.40's lobby has to hear of The End in time (events/theend.js theEndCalendarMinutes).
    const theEndCalendar = Number(currentBuild()) === theEndBuild;
    const cacheMinutes = theEndCalendar ? theEndCalendarMinutes
      : Math.max(5, Math.min(120, Number(currentEventsConfig()?.calendarCacheMinutes ?? calendarCacheMinutes)));
    const ltmChange = nextLtmChange(currentBuild(), settings?.get?.(), now);
    // The rocket launch's parts, the rifts' (events/oddities.js), 5.21's Tomato Town rift (events/tomatorift.js), 5.30's
    // Cube (events/cube.js), 5.40's High Stakes (events/highstakes.js), 6.00's floating island (events/island.js), 6.21's
    // Butterfly (events/butterfly.js) and Fortnitemares decor (events/holidaydecor.js), the Birthday Challenges on the admin's times (events/birthday2018.js), Season 7's The
    // Block (events/block.js), 7.10's 14 Days of Fortnite (events/fourteendays.js) and holiday decor (events/holidaydecor.js) and 7.20's Ice Storm Challenges
    // (events/icestorm.js) and its Ice King and Ice Storm (events/icestorm.js iceKingStates), and 7.30's snow melting
    // (events/icestorm.js iceStormMeltStates), Showtime and its challenges (events/festivus.js), and 7.40's Overtime Challenges
    // (events/overtime.js) and the lead-up to Season 8 (events/s8leadup.js: 7.30's tremors too), Season 8's event challenges,
    // 8.51's Overtime Challenges (events/extracredit.js) and the Unvaulting (events/unvaulting.js), 9.01's Wick's Bounty
    // Challenges (events/wicksbounty.js), 9.10's Downtown Drop Challenges (events/downtowndrop.js), 9.21's Horde Rush
    // Challenges (events/horderush.js), 9.30's 14 Days of Summer (events/fourteendayssummer.js) and map (events/season9map.js), 9.40's Jetpack
    // (events/jetpack940.js), 9.41's Overtime Challenges (events/overtime941.js) and 2nd Birthday (events/birthday941.js),
    // 9.40's and 9.41's Final Showdown (events/finalshowdown.js), 10.00's Urgent Missions and map (events/seasonx.js) and
    // 10.40's The End (events/theend.js), 11.10's Fortnitemares 2019 and Creative Curse (events/fortnitemares2019.js) and 11.11's
    // Star Wars ship (events/starwars2019.js), 11.21's Risky Reels works and 11.30's Star Wars event and challenges (events/galileo2019.js)
    // and 11.31's Winterfest (events/winterfest2019.js) and 11.50's Love and War (events/loveandwar.js) and Lodge turning to gold (events/goldlodge1150.js) and 12.21's Spy Games and Awaken Oro (events/spygames.js,
    // events/oro.js) and 12.41's Astronomical and its challenges (events/astronomical.js), 12.61's The Device (events/thedevice.js)
    // and 12.60's Storm the Agency
    // (events/stormtheagency.js) and 13.00's flood going down (events/floodwater.js) as one schedule.
    const rocket = mergeTimedStates(rocketLaunchStates(now), odditiesStates(now), tomatoRiftStates(now), cubeStates(now), highStakesStates(now),
      islandStates(now), butterflyStates(now), fortnitemaresDecorStates(now), distantFogStates(now), birthdayChallengeStates(now), blockStates(now), fourteenDaysStates(now), holidayDecorStates(now),
      iceStormStates(now), iceKingStates(now), iceStormMeltStates(now), festivusStates(now), showtimeStates(now), overtimeStates(now), highStakes2019States(now), buccaneersBountyStates(now), airRoyaleStates(now), endgameStates(now),
      extraCreditStates(now), unvaultingStates(now), wicksBountyStates(now), downtownDropStates(now), hordeRushStates(now), fourteenDaysSummerStates(now), map930States(now), jetpack940States(now), overtime941States(now), birthday941States(now), urgentMissionsStates(now), riftZonesStates(now), pandora1020States(now), mystery1030States(now), blackMonday1031States(now), overtime1040States(now), zoneWars1040States(now), finalShowdownStates(now), theEndStates(now),
      fortnitemares2019States(now), creativeCurse2019States(now), starWarsShipStates(now), galileoStates(now), galileo1130States(now), galileoChallenges1130States(now), galileoLive1130States(now), starWarsDayStates(now),
      winterfestStates(now), loveAndWarStates(now), goldLodge1150States(now), spyGamesStates(now), oroStates(now), deadpoolTakeoverStates(now), astronomicalStates(now), astronomicalChallengesStates(now), theDeviceStates(now), stormTheAgencyStates(now),
      floodWaterStates(now), giantWhirlpoolStates(now), nexusWarTeaserStates(now), marvelLandmarkStates(now), starkBeaconStates(now), starkWhiteboardStates(now), starkHangarStates(now), turboStates(now), galactusSkyStates(now), galactusCountdownStates(now), galactusEventStates(now), starkBusStates(now), birthday1420States(now), midasRevengeStates(now),
      earthquakesStates(now), s8HeatStates(now), legendaryQuestStates(now),
      snowdownStates(now), wakandaForeverStates(now), spyWithinStates(now), newYear2021States(now), hunterPortalStates(now), zeroPointStates(now),
      spireQuestStates(now), springBreakoutStates(now), movingCirclesStates(now), fortifiedStates(now),
      impossibleEscapeStates(now));
    const rocketChange = rocket[1]?.validFrom ?? null;
    const cacheExpire = new Date(Math.min(now.getTime() + cacheMinutes * 60000, weeklyEnd?.getTime() ?? Infinity, dailyEnd?.getTime() ?? Infinity, rocketChange ?? Infinity,
      seasonEnds?.getTime() ?? Infinity, ltmChange?.getTime() ?? Infinity, challengeChange?.getTime() ?? Infinity, ...Object.values(stwEnds).map((end) => end.getTime()))).toISOString();
    const seasonal = Number(currentBuild()) >= seasonalEventManagerBuild;
    const flags = activeEventFlags();
    // The Birthday's, Fortnitemares' and the Lil' Kev challenges count down to their event's end (events/birthday2018.js,
    // events/fortnitemares2018.js); every other flag never ends.
    const untilOf = (flag) => (flag === ltmFortnitemares ? fortnitemaresActiveUntil(flag, now)
      : flag === ltmLilKevin ? lilKevinActiveUntil(flag, now) : birthdayActiveUntil(flag, now));
    // 12.50's stage screen times its plays from GalPromo's activeSince (events/events.js partyRoyaleStageSince), and the client
    // counts the days of Season 12's and 13's own challenges from their event's (profiles/challenges.js seasonEventStart); the
    // other always-on flags are served without one, as before.
    const sinceOf = (flag) => {
      if (flag === partyRoyaleStageCalendarEvent) return partyRoyaleStageSince();
      const start = seasonEventStart(flag, now);
      return start === null ? null : new Date(start).toISOString();
    };
    const own = flags.map((flag) => {
      const activeSince = sinceOf(flag);
      return { eventType: flag, activeUntil: untilOf(flag), ...(activeSince ? { activeSince } : {}) };
    });
    // A challenge schedule's tile on the challenges tab counts down to the activeUntil of its CalendarEventTag (9.41
    // UAthenaChallengeCountdownDisplay +0x379F410 -> +0x13A52F0: the first bundle's tag, else the schedule's, through the
    // seasonal event manager's time-until-end; no countdown when the event isn't served). Epic's ended with the season at
    // the latest, so a schedule's event Core serves for good (switched on, the admin's times without an end, or the build's
    // own, like Season 9's Fortbytes on LobbySeason9) counts down to the season's end, not to year 9999 (Core-Backend #493).
    // The calendar is good no later than then, so the next season's end follows.
    const scheduleEvents = new Set(season && seasonEnds ? Object.values(athenaChallengeSchedules() ?? {})
      .map(({ eventName }) => eventName?.toLowerCase()).filter(Boolean) : []);
    const untilSeasonEnd = (event) => (event.activeUntil === eventsActiveUntil && scheduleEvents.has(event.eventType.toLowerCase())
      ? { ...event, activeUntil: seasonEnds.toISOString() } : event);
    // The build's Battle Bus over each state's events (events/battlebus.js, the admin panel's Battle Bus card).
    const served = (events) => battleBusEvents(events).map(untilSeasonEnd);
    const named = (events) => events.map(({ eventType, ...times }) => ({ [seasonal ? "eventType" : "eventName"]: eventType, ...times }));
    const ownServed = served(own);
    const state = {
      ...(seasonal ? { activeEventFlags: ownServed.map(({ eventType }) => eventType) } : {}),
      ...(season ? { seasonNumber: season.seasonNumber, seasonTemplateId: seasonTemplateId() } : {}),
      ...(seasonBegin ? { seasonBegin } : {}),
      ...(seasonEnds ? { seasonEnd: seasonEnds.toISOString() } : {}),
      ...(weeklyEnd ? { weeklyStoreEnd: weeklyEnd.toISOString() } : {}),
      ...(dailyEnd ? { dailyStoreEnd: dailyEnd.toISOString() } : {}),
      // 15.10's item shop (store/shopsections.js).
      ...(sectionEnds ? { sectionStoreEnds: sectionEnds } : {}),
      ...Object.fromEntries(Object.entries(stwEnds).map(([name, end]) => [name, end.toISOString()]))
    };
    const validFrom = "2017-01-01T00:00:00.000Z";
    // A part of the rocket launch or the rifts: the build's events and flags with theirs (its first part from validFrom).
    const states = rocket.length
      ? rocket.map((part, index) => {
        const events = served([...own, ...part.events.map(({ eventType, activeSince, activeUntil }) => ({ eventType, activeUntil, activeSince }))]);
        return {
          validFrom: index === 0 ? validFrom : new Date(part.validFrom).toISOString(),
          activeEvents: named(events),
          state: { ...state, ...(seasonal ? { activeEventFlags: events.map(({ eventType }) => eventType) } : {}) }
        };
      })
      : [{ validFrom, activeEvents: named(ownServed), state }];
    // The item shop's Community Choice (store/communityvotes.js). It opens and ends as the shop changes, no later than which the
    // calendar is good (dailyEnd).
    const communityVotes = communityVotesState(offerJson, now);
    res.json({
      channels: {
        "client-events": { states, cacheExpire },
        ...(communityVotes ? { "community-votes": { states: [{ validFrom, activeEvents: [], state: communityVotes }], cacheExpire } } : {}),
        ...((() => {
          const modes = ltmModes(currentBuild(), settings?.get?.(), now);
          const duosEnabled = modes ? modes.duo !== false : true;
          const fiftyFiftyEnabled = isEventActive(fiftyFifty) && (modes ? modes.fiftyFifty !== false : true);
          const eventFlags = ltmEventFlags(currentBuild(), settings?.get?.(), now);
          if (isEventActive(fiftyFifty) || !duosEnabled || (modes && modes.fiftyFifty === false) || eventFlags.length) {
            const region = Object.fromEntries(regionCodes().map((r) => [r, { bDuosEnabled: duosEnabled, bFiftyFiftyEnabled: fiftyFiftyEnabled,
              ...(eventFlags.length ? { EventFlagsForcedOn: eventFlags } : {}) }]));
            return { "client-matchmaking": { states: [{ validFrom, activeEvents: [], state: { region } }], cacheExpire } };
          }
          return {};
        })())
      },
      eventsTimeOffsetHrs: 0,
      cacheIntervalMins: theEndCalendar ? theEndCalendarIntervalMins : cacheMinutes,
      currentTime: now.toISOString()
    });
  });

  router.get("/fortnite/api/game/v2/calendar/revision", requireAuth(tokens), (req, res) => {
    const current = settings?.get?.();
    res.json({ revision: calendarRevision(current), ...partyRoyaleRevisions(current, currentBuild()) });
  });

  return router;
}
