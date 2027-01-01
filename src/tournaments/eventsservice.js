import { regionMembers, serverRegionCodes } from "../matchmaking/regions.js";
import { arenaEventId, arenaEvents, arenaModeOf, arenaPlayerOf, arenaSeasonOf, divisionTemplateId, divisionWindowId, hasArena,
  scoreLocationsSeason } from "./arena.js";
import { eliminationsStat, eventWindowsOf, eventsServiceBuild, hasShowdown, historiesOf, placementStat, showdownEvents, showdownPlaylistOf, showdownTiers,
  teamOf, tournamentIdOf } from "./showdown.js";
import { epicSeasonEligible } from "./epicseason.js";
import { eventsServicePayoutTable } from "./payouts.js";
import { matchWindowOf, rankRows, runningWindowOf, scoringOf } from "./store.js";

// 7.40's and 7.30's Events tab (CL-5046157 and CL-4834550, below; their exes in IDA, Epic's names from the 21.40 PDB). 7.40's
// DefaultGame.ini has none of FortMcpUtils' event URLs (tournaments/showdown.js has 6.10's), and its exe has no
// "UseEventsService" switch: UFortTournamentManager asks Epic's events service alone (FOnlineEventsServiceMcp, made in
// 0x4AAB60; DefaultEngine.ini's [OnlineSubsystemMcp.OnlineEventsServiceMcp]: ServiceName events, BasePath /api/v1, Domain
// events-public-service-live.ol.epicgames.com, which reaches this backend like Epic's other hosts: 7.30's client asked
// it here, data/logs/unknown/4834550.jsonl). Its routes, with Epic's 21.40 names:
// - DownloadUrl, GET /api/v1/events/<gameId>/download/<accountId>?region=&platform=&teamAccountIds= (Download, 0x4DA990):
//   gameId "Fortnite", the matchmaking region, "Windows" and the party's account ids joined by ",". Asked by
//   UFortTournamentManager (0x136F0D0) each time the frontend is built once ShowdownTournamentCacheExpirationHours have
//   passed (UFortUIStateWidget_Frontend 0x33D2C70 -> 0x135F3D0; Core's hotfix makes that every lobby,
//   showdownRuntimeOptions), when the region changes (0xFBD620) and after pending rewards are processed (0x1368400).
//   Download_HttpRequestComplete (0x4DB310) reads a JSON object into FEventsServiceDownload (serializer 0x54DDB0):
//   player (FEventsServicePlayer, 0x54F740: gameId, accountId, tokens, pendingPayouts, teams: {<key>: [accountIds]}),
//   events (FEventsServiceEvent, 0x54EA10: gameId, eventId, regions, regionMappings, platforms, platformMappings,
//   displayDataId, announcementTime, beginTime, endTime, eventWindows), eventWindows (FEventsServiceEventWindow, 0x54F200:
//   eventWindowId, eventTemplateId, countdownBeginTime, beginTime, endTime, round, leaderboardId, isTBD, visibility,
//   requireAllTokens, requireAnyTokens), templates (FEventsServiceEventTemplate, 0x54EE80: gameId, eventTemplateId,
//   playlistId, matchCap, scoringRules), scoringRules (FEventsServiceScoringRule, 0x54FFC0: trackedStat, matchRule,
//   rewardTiers of {keyValue, pointsEarned}, 0x54FEC0), scores (FEventsServiceTeamScore, 0x550390: gameId, eventId,
//   eventWindowId, teamId, teamAccountIds, pointsEarned, rank, percentile, pointBreakdown: {<key>: {timesAchieved,
//   pointsEarned}} (0x54FF40), sessionHistory of {sessionId, endTime, trackedStats: {<stat>: int}} (0x550300)). Times are
//   ISO 8601 strings, isTBD a bool, percentile a number, the rest ints and strings. An answer that fails or isn't a JSON
//   object changes nothing (0x13692E0 returns at once).
// - RefreshEventHistoryUrl, GET /api/v1/events/<gameId>/<eventId>/<eventWindowId>/history: in the table, but nothing in
//   7.40 asks it (no xref but the constructor's).
// - RequestLeaderboardUrl, GET /api/v1/leaderboards/<gameId>/<eventId>/<eventWindowId>/<accountId>?page=&rank=
//   &teamAccountIds= (RequestLeaderboard, 0x546D40; the manager's 0x13720D0 from the leaderboard screen, first page 0 and
//   then the next, 0x31D13E0 and 0x31BA4C0): FEventsServiceLeaderboard (0x54F330: gameId, eventId, eventWindowId, page,
//   totalPages, entries, each an FEventsServiceTeamScore). Pages are kept by window and page (0x1372900).
// - RefreshPlayerUrl, GET /api/v1/players/<gameId>/<accountId> (RefreshPlayer, 0x53F760): an FEventsServicePlayer, asked
//   by a timer after a window ends (0x136AF90 -> 0x1359B20).
// What the client does with the answer (UFortTournamentManager): the events, templates and scores are kept as served
// (0x13692E0); a template's playlistId is a playlist's name (UFortPlaylistManager::GetAthenaPlaylist, 0x10DBB10), offered
// in the lobby from a window's countdownBeginTime to its endTime; the tiles' texts are the content page entries of 6.10
// (tournamentInformationFor; 7.40's reader, 0x314AE30, has 6.10's fields and style_info_id; 🟡 that a tile takes the
// entry whose tournament_display_id is the event's displayDataId, as 6.10's did, isn't traced in 7.40's exe); the points alerts in a match
// are 6.10's (a tier at its exact keyValue, the trackedStat PLACEMENT_STAT_INDEX or TEAM_ELIMS_STAT_INDEX, matchRule never
// read: 0x338E280, 0x33A81A0); a window's score is the score whose eventId and eventWindowId are the window's and whose
// teamAccountIds are the party's, sorted on both sides (0x1357B90): its pointsEarned (GetCurrentEventScore), its
// sessionHistory's length (the matches played), its rank and its percentile ("(Top {Percentile}%)", percentile x 100,
// shown above 0: EventLeaderboardPlayerPerformance); pointBreakdown's keys are "<stat>:<keyValue>" as 6.10's
// (GetEventResultsSummary, 0x3396630). A window's visibility "public", "private" or "locked" is its eligibility in the
// details (GetEventWindowEligibility, 0x33971A0); round numbers its rounds and sessions (0x33973E0, 0x3398170). The
// leaderboard is offered for a window with a leaderboardId that is live or over, with bEnableEventLeaderboards on
// (0x33A2B00; on as shipped, showdownRuntimeOptions). A player with pendingPayouts makes the client POST ProcessPendingRewardsUrl
// (services/fortnite/events.js) and download again (0x13692E0, 0x1368400). The XMPP message
// com.epicgames.tournaments.complete is read as an FEventsServiceTeamScore that replaces the score it matches (0x1379950);
// Core's ({}) matches none, and the next lobby downloads the scores again.
//
// 7.30 (CL-4834550; its exe in IDA) asks the same service, as shipped. Its tournament manager's refresh
// (0x1359180) takes the events service when UseEventsService holds (0x15CD550: the -UseEventsService command line, else
// UFortRuntimeOptions' bUseEventsService, +0x2EC), and UFortRuntimeOptions' constructor (0x15C2BC0) sets it
// (0x15C31EC: mov byte ptr [rsi+2ECh], 1); none of 7.30's shipped config files sets it back and the launcher passes no
// such switch. 7.20's (0x1582720, +0x2D4) and 7.10's (0x1499500, +0x2E4) constructors leave it clear, and 7.00's exe has
// none. The client logs agree: 7.30's lobbies log LogOnlineEventsService "Starting download" (answered 404 before this)
// and no FortMcpUtils tournamentandhistory, 7.20's and 7.00's the FortMcpUtils request. 7.30's routes are 7.40's but the
// players one (FOnlineEventsServiceMcp, 0x49DE40: download, history, leaderboards), its shapes 7.40's but the window's
// visibility (0x540D70; serializers 0x53F930 download, 0x5412A0 player, 0x540590 event, 0x5409F0 template, 0x541B20
// scoring rule, 0x541EF0 score, 0x540E90 leaderboard), and its download's handler (0x1353D10) turns the events and their
// templates into 6.10's tournaments (0x1258940: a window's eventData from the template its eventTemplateId names,
// 0x12415F0) and the scores into 6.10's window histories (0x1258100: eventId, eventWindowId, teamAccountIds,
// pointsEarned, pointBreakdown, sessionHistory's sessionIds), reading no player. So 7.30 is served the same answers as
// 7.40 (an extra field is skipped by the reader). It has no ProcessPendingRewardsUrl.
//
// What Core serves: the tournaments 6.10 to 7.20 get through FortMcpUtils (the admin panel's in-game events, showdownEvents:
// the same events, invite-only ones only for the invited, #383), in the events service's shape, from the same store and
// the same functions (eventWindowsOf, showdownTiers, historiesOf). Each event is one event of the service and one
// template (its rules, as every window has them); each window of it (#364) an event window. 🟡 Core's own choices, where
// Epic's data isn't known: regions are Core's regions and platforms Epic's of the time, each with the one asked for (Epic's
// service filtered by them; 7.40's client reads neither for its tiles); every window is "public" (an invite-only event is
// only in its invited players' list, as on 6.10), round 0, its leaderboardId its own id; matchRule "lte" for placement and
// "gte" for eliminations (Epic's later service's; 7.40 reads none); matchCap the ruleset's counted matches (0: no cap); no
// tokens, no pending payouts (Core gives an event's prizes itself, tournaments/payouts.js) and no teams. A window's
// leaderboard is its teams by their points in it, in the contest rules' order (rankRows): the admin panel's leaderboard and
// prizes still count every window (leaderboardOf).
export const eventsGameId = "Fortnite";
export const isEventsServiceBuild = (build) => Number(build) >= eventsServiceBuild;
// FortMcpUtils' ProcessPendingRewardsUrl, new in 7.40's DefaultGame.ini (services/fortnite/events.js).
export const pendingRewardsBuild = 5046157;
// Entries on a leaderboard page (🟡 Core's size: the client asks page 0 first and the next one from the end of its list,
// 0x31D13E0 and 0x31BA4C0, taking what each holds).
export const leaderboardPageSize = 100;
// The regions a 7.40 player picks from: Core's own, not NA (North America as a whole, NAE's and NAW's group, 1.1's to 2.5's).
const regionNames = serverRegionCodes.filter((code) => regionMembers(code).length === 1);
// 🟡 Epic's platform names of early 2019 (FEventsServiceEvent.Platforms).
const platformNames = ["PS4", "XboxOne", "Switch", "Android", "IOS", "Windows", "Mac"];
const withAsked = (list, asked) => [...new Set([...list, ...(typeof asked === "string" && asked && asked.length <= 32 ? [asked] : [])])];

// The Arena records (tournaments/arena.js createArenaStore), for the builds with Season 8's Arena (#420).
let arenaProvider = () => null;
export function configureArena(provider) {
  arenaProvider = typeof provider === "function" ? provider : () => provider;
}
export const arenaStore = () => arenaProvider();

// 9.40's (CL-7315705) career flag (Update v9.40: "Players can now choose a flag to display on their career profile ... on
// tournament leaderboards"). The flag screen (0x913A2340 from the image base 0xffff80088db90000, Fort.FlagSelection) sends
// FortMcpUtils' ReplacePlayerTokensUrl, DefaultGame.ini's "/api/game/v2/events/v2/setSubgroup/`AccountId", as a POST of
// {subgroupName: "GeoIdentity", subgroupValue: <the flag's region id>} (0x8F3CC000, its writer 0x8F3CE840), and on success
// keeps its own last-change time for the 30-day cooldown. It reads a player's flag from their events service tokens: the
// first "GroupIdentity_GeoIdentity_<region id>" one (0x9139F060, 0x913BC150), DefaultFlagRegionId without one; the
// tournament manager asks the team's with GET /api/v1/players/<gameId>/tokens?teamAccountIds= (0x8DF569A0's table; answer
// {accounts: [{accountId, tokens}]}, 0x8DFC25E0, 0x8DFC2570). So a subgroup is kept per player (tournaments/arena.js) and
// served as that token from 9.40 on.
export const subgroupBuild = 7315705;
export const subgroupToken = (name, value) => `GroupIdentity_${name}_${value}`;
export const subgroupTokensOf = (accountId, build, arena = arenaProvider()) => (Number(build) >= subgroupBuild
  ? Object.entries(arena?.subgroups?.(accountId) ?? {}).map(([name, value]) => subgroupToken(name, value)) : []);

// FEventsServicePlayer. On a build with the Arena (8.20 on, #420) it holds the player's division tokens and their Hype
// (persistentScores, which 8.20's reader has: CL-5625478 "persistentScores"; 7.40's has none), the build's season's (#442).
// From 9.40 it holds their subgroups' (above) beside them, and on a build without the Arena alone (Core-Backend #460):
// 10.20's flag reader still takes the GroupIdentity_GeoIdentity_ token (0xffff8009cdb671f0, image base 0xffff8009ca1a0000).
// Season X (10.00 on) has the Arena again (#462), Season X's tokens and Hype with the flag's.
export const eventsPlayerOf = (accountId, gameId = eventsGameId, build = null, arena = arenaProvider()) => {
  if (!hasArena(build)) return { gameId, accountId, tokens: subgroupTokensOf(accountId, build, arena), pendingPayouts: [], teams: {} };
  const season = arenaSeasonOf(build);
  const { tokens, persistentScores } = arenaPlayerOf(arena?.get?.(accountId, season), season);
  return { gameId, accountId, tokens: [...tokens, ...subgroupTokensOf(accountId, build, arena)], persistentScores, pendingPayouts: [], teams: {} };
};

// The team tokens answer: each account's events service tokens, as eventsPlayerOf's.
export const eventsTeamTokens = (accountIds, gameId = eventsGameId, build = null, arena = arenaProvider()) => ({
  accounts: accountIds.map((accountId) => ({ accountId, tokens: eventsPlayerOf(accountId, gameId, build, arena).tokens }))
});

// How long before a window's beginTime its countdownBeginTime is (Core-Backend #558). The mode select puts a tournament's
// playlist up from its window's countdownBeginTime to its endTime (8.30 0x12CB880, tournaments/arena.js; 7.30's and 7.40's
// lobbies the same, above), and 8.20's lobby box above PLAY is the callout window's from then too (tournaments/showdown.js
// showdownRuntimeOptions); the Compete tab's tile is there from the event's announcementTime. Counting down from the
// announcement, as 6.10's tournaments do, put an Epic event's playlist in the mode select from the replay's first day,
// weeks before its session. 🟡 2 hours is Epic's own lead in the only answer of its events service on record (Season 25's
// Duos Fill Quick Cup, 2023: countdownBeginTime 15:00, beginTime 17:00, announcementTime 6 days before; LeleDerGrasshalmi's
// FortniteEndpointsDocumentation, EventsService/Events/Data/Download.md); no 2019 or 2020 answer is recorded.
export const countdownLeadMs = 2 * 60 * 60 * 1000;
export const countdownBeginOf = (event, window) => new Date(Math.min(Date.parse(window.beginTime),
  Math.max(Date.parse(event.createdAt), Date.parse(window.beginTime) - countdownLeadMs))).toISOString();

// Where 12.40 (CL-12837456, its exe in IDA, image base 0xffff8009498d0000) reads what 12.00 and older take from the window's
// leaderboardId and a score's own eventId and eventWindowId, none of which it has:
// - The leaderboard is offered for a window with a scoreLocations entry of scoreMode "window" that has a leaderboardId
//   (0xffff80094bafd900, asked by 0xffff80094e861e00). The request still names the event and the window (RequestLeaderboardUrl).
// - A score belongs to the window its scoreKey ({gameId, eventId, eventWindowId, scoreId}, 0xffff80094a3a35f0, in the score's
//   reader 0xffff80094a3a3c00) names by event and window (0xffff80094bacdfa0): the points, matches and rank of the details screen.
// 12.61, 13.00 and 13.20 have the same readers; 12.10 to 12.30 weren't read. So Season 12 on is served both forms, as the Arena
// is (tournaments/arena.js). No comparison of a scoreId was found for these, and Epic's aren't known, so none is served.
const hasScoreLocations = (build) => arenaSeasonOf(build) >= scoreLocationsSeason;

// An event as FEventsServiceEvent: from its announcement to its last window's end, a window for each of its times, each
// counting down from countdownLeadMs before it (not before the announcement).
function eventOf(event, gameId, { region, platform } = {}, build = null) {
  const windows = eventWindowsOf(event);
  return {
    gameId,
    eventId: tournamentIdOf(event),
    regions: withAsked(regionNames, region),
    regionMappings: {},
    platforms: withAsked(platformNames, platform),
    platformMappings: {},
    displayDataId: tournamentIdOf(event),
    announcementTime: event.createdAt,
    beginTime: event.createdAt,
    endTime: windows.at(-1).endTime,
    eventWindows: windows.map((window) => ({
      eventWindowId: window.id,
      eventTemplateId: tournamentIdOf(event),
      countdownBeginTime: countdownBeginOf(event, window),
      beginTime: window.beginTime,
      endTime: window.endTime,
      round: 0,
      leaderboardId: window.id,
      isTBD: false,
      visibility: "public",
      // Epic's events of the season ask for an Arena league (tournaments/epicseason.js); the admin's for nothing.
      requireAllTokens: event.epic?.requireAllTokens ?? [],
      requireAnyTokens: [],
      ...(hasScoreLocations(build) ? { scoreLocations: [{ scoreMode: "window", leaderboardId: window.id, useIndividualScores: false }] } : {})
    }))
  };
}

// The first build whose template has a payoutTable, which its tournament screen's Prizes tab lists (Core-Backend #454;
// tournaments/payouts.js eventsServicePayoutTable): 9.40 (CL-7315705; its paks' UI/Events/TournamentPayoutModal, the
// reader read in 9.41's exe). 8.30's exe has neither the field nor the modal; 9.00 to 9.30 aren't checked. 12.21's modal
// (#558; UFortTournamentPayoutModal's SetEventWindowId, 0xffff8009626acb50 from the image base 0xffff80095d730000) lists a
// "pin:GenericPin" row at the content entry's pin_score_requirement when it is 0 or more (FShowdownTournamentEntry
// +0xA0), titled with its long_format_title, then the template's payoutTable rows; with neither, NotifyNoPayouts. Epic's
// own season events (tournaments/epicseason.js) have no prizes Core knows (Epic's cash tables aren't in the captured
// entries), so their templates have no rows; 🟡 whether the screen's Prizes button hides then is its Blueprint's (12.21's
// UI pak isn't readable here).
export const payoutTableBuild = 7315705;

// An event's rules as FEventsServiceEventTemplate: 6.10's reward tiers (showdownTiers) on its Showdown playlist, and from
// 9.40 its prizes; from 12.00 the points an elimination are one tier (showdown.js multiplicativeTierBuild).
function templateOf(event, gameId, build = null) {
  const { placement, eliminations } = showdownTiers(event, build);
  const counted = scoringOf(event).countedMatches;
  return {
    gameId,
    eventTemplateId: tournamentIdOf(event),
    playlistId: showdownPlaylistOf(event).playlistName,
    matchCap: Number.isInteger(counted) ? counted : 0,
    scoringRules: [{ trackedStat: placementStat, matchRule: "lte", rewardTiers: placement },
      ...(eliminations.length ? [{ trackedStat: eliminationsStat, matchRule: "gte", rewardTiers: eliminations }] : [])],
    ...(Number(build) >= payoutTableBuild ? { payoutTable: eventsServicePayoutTable(event) } : {})
  };
}

// 8.50's match history (UFortEventTeamMatchHistoryModal::SetupMatchHistory, read in 9.20's exe, 0x1195BC0) shows a session's
// minutes from its trackedStats' TIME_ALIVE_STAT, in seconds ("?? Minutes" without it), its eliminations from
// TEAM_ELIMS_STAT_INDEX and its placement from PLACEMENT_STAT_INDEX. 🟡 Read in 9.20's exe only (8.50's database is unreadable).
const timeAliveStat = "TIME_ALIVE_STAT";

// A player's teams in one window of an event: historiesOf's (the points, with what they were for), with each match of it
// as a session (its id, when it was recorded, its placement and the team's eliminations).
function teamScoresOf(event, accountId, windowId, build = null) {
  const matches = event.players?.[accountId]?.matches ?? [];
  return historiesOf(event, accountId, build).filter((history) => history.eventWindowId === windowId).map((history) => {
    const key = history.teammateIds.join(",");
    const played = matches.filter((match) => matchWindowOf(event, match) === windowId && teamOf(accountId, match).join(",") === key);
    return { history, played };
  });
}

// A window's leaderboard: its teams (each once, however many of them played) by their points in it, ranked as the contest
// rules break ties, each as FEventsServiceTeamScore with its rank and percentile (rank / teams), and for a build that asks for
// it (hasScoreLocations) its scoreKey.
export function windowLeaderboardOf(event, windowId, gameId = eventsGameId, build = null) {
  const teams = new Map();
  for (const accountId of Object.keys(event.players ?? {})) {
    for (const { history, played } of teamScoresOf(event, accountId, windowId, build)) {
      const key = history.teammateIds.join(",");
      if ((teams.get(key)?.played.length ?? -1) >= played.length) continue;
      teams.set(key, { history, played });
    }
  }
  const rows = [...teams.entries()].map(([key, { history, played }]) => ({
    displayName: key,
    points: history.payload.pointsEarned,
    wins: played.filter((match) => match.place === 1).length,
    eliminations: played.reduce((total, match) => total + match.kills, 0),
    averagePlacement: played.length ? Math.round((played.reduce((total, match) => total + match.place, 0) / played.length) * 100) / 100 : null,
    history,
    played
  }));
  const ranked = rankRows(rows);
  return ranked.map(({ rank, history, played }) => ({
    gameId,
    eventId: tournamentIdOf(event),
    eventWindowId: windowId,
    ...(hasScoreLocations(build) ? { scoreKey: { gameId, eventId: tournamentIdOf(event), eventWindowId: windowId } } : {}),
    teamId: "",
    teamAccountIds: history.teammateIds,
    pointsEarned: history.payload.pointsEarned,
    rank,
    percentile: rank / ranked.length,
    pointBreakdown: history.payload.pointBreakdown,
    sessionHistory: played.map((match, index) => ({
      sessionId: match.matchId ?? `${event.id}-${index + 1}`,
      endTime: match.at ?? event.createdAt,
      trackedStats: { [placementStat]: match.place, [eliminationsStat]: match.kills,
        ...(Number.isInteger(match.secondsAlive) ? { [timeAliveStat]: match.secondsAlive } : {}) }
    }))
  }));
}

// A player's scores in an event: one for each window and team they played it with, from that window's leaderboard.
const scoresOf = (event, accountId, gameId, build) => eventWindowsOf(event)
  .flatMap(({ id }) => windowLeaderboardOf(event, id, gameId, build).filter((score) => score.teamAccountIds.includes(accountId)));

// DownloadUrl's answer (FEventsServiceDownload) for a player on a build: the events their build's Events tab lists for
// them (showdownEvents), one template each, and their scores. query: the request's region and platform.
// On a build with Season 8's Arena (#420), its events and division templates come after them (tournaments/arena.js).
export function eventsDownload(accountId, build, query = {}, now = new Date(), store = undefined, gameId = eventsGameId, arena = arenaProvider()) {
  const events = hasShowdown(build) ? showdownEvents(build, now, store, accountId) : [];
  const arenas = hasArena(build) ? arenaEvents(build, { gameId, regions: withAsked(regionNames, query.region), platforms: withAsked(platformNames, query.platform) })
    : { events: [], templates: [] };
  return {
    player: eventsPlayerOf(accountId, gameId, build, arena),
    events: [...events.map((event) => eventOf(event, gameId, query, build)), ...arenas.events],
    templates: [...events.map((event) => templateOf(event, gameId, build)), ...arenas.templates],
    scores: events.flatMap((event) => scoresOf(event, accountId, gameId, build))
  };
}

// The event window a player's match of a playlist counts for (PongooDev/CoreV2#919, services/fortnite/battleroyale.js
// matchentered): {eventId, eventWindowId, placementTiers: [{keyValue, pointsEarned}]}, the lowest place first, or null. The
// Arena's is the player's division (the one their results are scored in), a tournament's the running window of the event
// of the playlist, both as the player's own download names them. Epic's matchmaking gave the gameserver these ids
// (AssignMatch's match.option.player.divisions, or match.option.events.tournamentid and .windowid).
export function enteredWindowOf(accountId, playlistId, build, now = new Date(), store = undefined, gameId = eventsGameId, arena = arenaProvider(),
  { team = [accountId], eventId: picked = null } = {}) {
  const entered = (eventId, eventWindowId, template) => ({ eventId, eventWindowId,
    placementTiers: [...(template.scoringRules.find((rule) => rule.trackedStat === placementStat)?.rewardTiers ?? [])].sort((a, b) => b.keyValue - a.keyValue) });
  const mode = arenaModeOf(playlistId, build);
  if (mode) {
    const season = arenaSeasonOf(build);
    const rank = arena?.get?.(accountId, season)?.division ?? 0;
    const template = arenaEvents(build, { gameId }).templates.find((own) => own.eventTemplateId === divisionTemplateId(mode, rank, season));
    return template ? entered(arenaEventId(mode, season), divisionWindowId(mode, rank, season), template) : null;
  }
  // A season's events share a playlist at a time (tournaments/epicseason.js: Season 12's Champion Series and Daily Duos Cup, Season
  // 13's cups): the one picked (tournaments/entries.js), else one of the admin panel's own, which Epic's of the day would hide, else the
  // first the team may play. A mixed team counts by its highest league (🟡 no rules of the seasons were read for it); one that no
  // event lets in is entered for none.
  const tokens = team.flatMap((member) => eventsPlayerOf(member, gameId, build, arena).tokens);
  const running = showdownEvents(build, now, store, accountId).filter((own) => own.playlistId === Number(playlistId) && runningWindowOf(own, now));
  const playable = running.filter((own) => epicSeasonEligible(own, tokens));
  const event = playable.find((own) => tournamentIdOf(own) === picked) ?? playable.find((own) => !own.epic) ?? playable[0];
  return event ? entered(tournamentIdOf(event), runningWindowOf(event, now).id, templateOf(event, gameId, build)) : null;
}

// The listed event a window is of, for a player, or null.
function listedEventOf(accountId, eventId, windowId, build, now, store) {
  const event = showdownEvents(build, now, store, accountId).find((own) => tournamentIdOf(own) === eventId);
  return event && eventWindowsOf(event).some(({ id }) => id === windowId) ? event : null;
}

// RequestLeaderboardUrl's answer (FEventsServiceLeaderboard): a page (from 0) of the window's leaderboard; without a
// page, the one holding rank (🟡: what 7.40 sends as rank isn't known, it may be 0), else the first. null for a window the
// player's list doesn't have.
export function eventsLeaderboard(accountId, eventId, windowId, build, { page, rank } = {}, now = new Date(), store = undefined, gameId = eventsGameId) {
  const event = listedEventOf(accountId, eventId, windowId, build, now, store);
  if (!event) return null;
  const entries = windowLeaderboardOf(event, windowId, gameId, build);
  const totalPages = Math.max(1, Math.ceil(entries.length / leaderboardPageSize));
  const asked = Number.parseInt(page, 10);
  const ranked = Number.parseInt(rank, 10);
  const index = Number.isInteger(asked) && asked >= 0 ? asked : Number.isInteger(ranked) && ranked > 0 ? Math.floor((ranked - 1) / leaderboardPageSize) : 0;
  return {
    gameId,
    eventId: tournamentIdOf(event),
    eventWindowId: windowId,
    page: index,
    totalPages,
    entries: entries.slice(index * leaderboardPageSize, (index + 1) * leaderboardPageSize)
  };
}

// RefreshEventHistoryUrl's answer (🟡 no 7.40 code asks it, so its shape is Core's): the player's scores in the window, or
// null for a window their list doesn't have.
export function eventsWindowHistory(accountId, eventId, windowId, build, now = new Date(), store = undefined, gameId = eventsGameId) {
  const event = listedEventOf(accountId, eventId, windowId, build, now, store);
  return event ? windowLeaderboardOf(event, windowId, gameId, build).filter((score) => score.teamAccountIds.includes(accountId)) : null;
}

// 8.20's (CL-5625478) and later account history routes (Core-Backend #427): GET /api/v1/events/<gameId>/<eventId>/history/
// <accountId> and /api/v1/events/<gameId>/<eventId>/<eventWindowId>/history/<accountId> (FOnlineEventsServiceMcp's table).
// The tournament details screen asks the first when it opens; RefreshEventHistory_HttpRequestComplete (0x419D40) reads a
// JSON array, each entry an FEventsServiceTeamScore (serializer 0x424530: gameId, eventId, eventWindowId, teamId,
// teamAccountIds, pointsEarned, rank, percentile, score, pointBreakdown, sessionHistory), and anything else as a failure,
// which the screen asked again at once (the reporter's log: a 404 every 33 ms). The answer is the player's scores in each
// of the event's windows (in the one named), as the download has them; an event the player's list has but they haven't
// played is an empty array; the Arena's events (tournaments/arena.js) keep no scores, so theirs is empty too. null for an
// event (or window) the player's list doesn't have.
export function eventsAccountHistory(accountId, eventId, windowId, build, now = new Date(), store = undefined, gameId = eventsGameId) {
  if (hasArena(build) && arenaEvents(build, { gameId }).events.some((event) => event.eventId === eventId
    && (!windowId || event.eventWindows.some((window) => window.eventWindowId === windowId)))) return [];
  const event = hasShowdown(build) ? showdownEvents(build, now, store, accountId).find((own) => tournamentIdOf(own) === eventId) : null;
  if (!event) return null;
  if (windowId && !eventWindowsOf(event).some(({ id }) => id === windowId)) return null;
  return scoresOf(event, accountId, gameId, build).filter((score) => !windowId || score.eventWindowId === windowId);
}
