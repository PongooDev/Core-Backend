import fs from "node:fs";
import path from "node:path";
import { currentSettings, hasLtm, ltms } from "../events/ltms.js";
import { readJsonOrSetAside, writeJson } from "../json-file.js";
import { arenaDivisionHypeValue, arenaScoringValue, defaultArenaDivisionHype, defaultArenaScoring } from "../settings/store.js";
import { inSlices } from "../slices.js";
import { eliminationsStat, hasMultiplicativeTiers, placementStat, showdownColors, showdownImagePath, showdownImageSlots } from "./showdown.js";

// Season 8's and Season 9's Arena (Core-Backend #420, #442). Update v8.20 (27 March 2019): "New Feature: Arena Game Mode (Solo & Duos) ... Compete
// any time and gain 'Hype' to advance to higher leagues ... Each League is broken up into several Divisions, with players
// working their way from Open League to Contender League to Champion League. Scoring will update from division to
// division, with an increasing amount of Bus Fare lost with each match at higher divisions." Its playlists are the Pop-Up
// Cups' Playlist_ShowdownAlt_Solo and _Duos (58074, 58075; 8.20's and 8.30's paks name both "Arena": bIsTournament,
// bUseMultidivisionQueues, BattleRoyaleStrategy_Showdown, ShowdownScoringHUD, the DivisionLoading screen, full parties only).
//
// The Arena is no lobby mode of FrontEndPlaylistData: it is an event of Epic's events service (tournaments/eventsservice.js),
// one event a mode with a window for each division, and the client puts its tile in the mode select itself. What the
// clients read (their exes in IDA; 8.30 CL-5793395 unless named):
// - The tile. The mode select's playlist list (0x12CB880) takes the lobby's own playlists, then, for each downloaded
//   tournament, the window the tournament manager picks for the player (0x15737C0), and adds that window's template's
//   playlist (by name, among all the client's playlists, not FrontEndPlaylistData's) while the window's countdownBeginTime
//   < now < endTime; a window whose visibility is "locked" shows locked. With no event the Arena has no tile: what 8.20 to
//   8.40 showed on Core before this.
// - A division event. 8.30 lists an event as one when one of its windows has a metadata.divisionRank (the download handler,
//   0x1586df0 at 0x15875BB); 8.20 (CL-5625478, 0x14D2610) when a window's template has a persistentScoreId (or the window
//   is in UFortRuntimeOptions' DivisionEventWindows). For a division event the player's window is the one with the highest
//   rank whose requireAllTokens the player holds every one of (0x15737C0, 0x1573F30); the rank is the window's
//   metadata.divisionRank on 8.30 and 8.40 (0x15740E0), its round on 8.20 (0x34C4B20). 0 to 2 are the Open League (I to
//   III), 3 to 5 the Contender League (IV to VI), 6 and on the Champion League (0x1574FD0: Division.Open/Contender/Champion
//   .Prefix); the number of divisions is the event's windows (0x3603C20). 8.30's and 8.40's paks have seven division badges
//   (UI/Frontend/Showdown/Materials/league, T_UI_LeagueDivision_Badge1 to 7).
// - Hype. The player's total is player.persistentScores[template.persistentScoreId] (0x1576890). The Hype a rank takes to
//   leave is cumulative: 8.30 reads the window's metadata.ThresholdToAdvanceDivision (0x1572D90), 8.20 the lowest
//   threshold of the template's payoutTable ranks of scoringType "value" with a "token" payout (0x14AEA40). A division's
//   progress bar is the Hype past the threshold below it (0x1572C70, 0x35FF360).
// - The rules screen (0x1579620): a scoring rule of PLACEMENT_STAT_INDEX shows as "Placement", TEAM_ELIMS_STAT_INDEX as
//   "Eliminations" (99 tiers shown as one "EachElimination" line, 49 as one every two) and MATCH_PLAYED_STAT as
//   "MatchEntryFee", the bus fare.
// - Matchmaking: UFortMatchmakingV2 adds player.option.tournamentId and player.option.windowId, the event's and the picked
//   window's ids, as 6.10's did (services/matchmaking/ticket.js).
//
// What Core serves. Epic's Arena data was its service's and isn't in the builds. Its ids are the ones its Season 8 data used
// (epicgames_Arena_S8_Solo and _Duos, windows Arena_S8_Division<N>_<mode>, templates eventTemplate_..., tokens
// ARENA_S8_Division<N>, persistent score Hype) and the numbers are the ones recorded for Season 8 (🟡 community records of
// Epic's data, no Epic source found): Hype to leave each division 25, 75, 125, 175, 225 and 300 (Champion League at 300);
// Solo placement 3 for a top 25, 2 more for a top 15, 2 more for a top 5 and 3 more for the win, Duos the same at top 12,
// 7, 3 and the win; 1 a team elimination; bus fare 0 in the Open League, then 2, 4, 6 and 8. Every field 8.20 and 8.30 read
// for these is served (round and metadata, payoutTable and ThresholdToAdvanceDivision), so either finds its divisions. 🟡
// Core's choices: one Hype for Solo and Duos (one persistent score and one set of division tokens, as the token names have
// no mode), never below 0; a division once reached is kept (Season 8 had no demotion: Update v8.50 called a demotion a
// visual issue), Division I asks no token; the windows run from 8.20's release with no end (Epic's ended with the season);
// bus fare is taken when the match's result is recorded (Epic took it at the bus); matchCap 0 (none).
//
// Season 9's Arena (Core-Backend #442). 9.00 (CL-6337466), 9.01 (CL-6428087), 9.10 (CL-6573057, CL-6639283) and 9.20
// (CL-6822798, the same two playlist assets as 9.10's) keep it:
// their paks' Playlist_ShowdownAlt_Solo and _Duos are 8.20's (58074, 58075, "Arena", bUseMultidivisionQueues, the
// DivisionLoading screen) but for the in-match widget, now UI/Competitive/Arena/ArenaScoringHUD; the seven division badges
// are still there, and 9.01's exe still reads divisionRank, ThresholdToAdvanceDivision, persistentScoreId and
// requireAllTokens. Season 9 had a Hype season of its own: 8.50 added UFortRuntimeOptions' ArenaResetTime (8.50 +0x358,
// 9.01 +0x370), which the division details popup counts down as "{0} Until Reset", then "Reset In Progress" (9.01
// 0x37F86B0, DivisionDetailsPopup.ArenaTimeResetFormat): Season 8's reset at Season 9's start. So 9.00 on serve
// Season 9's events (epicgames_Arena_S9_<mode>, Arena_S9_Division<N>_<mode>, ARENA_S9_Division<N>: Season 8's names with
// the season's number; 🟡 Epic's own Season 9 ids aren't recorded), and each player's Season 9 Hype is kept apart from
// their Season 8 Hype, from 0; Season 8's stays as it was for 8.20 to 8.51. 🟡 Season 9's thresholds, scoring and bus
// fares aren't recorded either (the patch notes of 9.00 to 9.10 name no Arena change): Season 8's (the admin panel's) serve
// both seasons. Its windows begin on 9.00's release (9 May 2019), with no end.
//
// Season X's Arena (Core-Backend #462): 10.00 (both CLs), 10.10, 10.20 and 10.30. Epic's v10.00 patch notes: "Season kicks
// off with Solos and Trios Arena. Hype will be reset at the start of Season X, with a new scoring structure in place. 10
// Divisions": Open I to IV (from 0, 500, 1000, 1500), Contender I to III (2000, 3000, 4500), Champion I to III (6500,
// 10000, 14000+); "standardized points and bus fares across all playlists": Solo 20 an elimination, top 25 60, top 15 30,
// top 5 30, Victory Royale 60; Trios 7 an elimination (per team member), top 8 60, top 4 30, top 2 30, Victory Royale 60;
// "Bus fare increases at Divisions 3, 4, 5, 7, 8, 9 and 10". So Season X serves the notes' ladder and scoring, not the
// admin panel's Season 8 and 9 settings. 10.20's and 10.30's paks have ten division badges (UI/Frontend/Showdown/
// Materials/league, M_UI_LeagueDivision_Badge1 to 10), and their exes still read divisionRank, ThresholdToAdvanceDivision,
// persistentScoreId, persistentScores and requireAllTokens. 🟡 The notes give no bus fare amounts: Core's are 10 more at
// each division they name (0, 0, 10, 20, 30, 30, 40, 50, 60, 70). Ids as Season 9's with the season's number
// (epicgames_Arena_S10_<mode>, ARENA_S10_Division<N>); the windows begin on Season X's first day (1 August 2019).
//
// Chapter 2 Season 1's Arena (Core-Backend #479): 11.00 (CL-9562734, CL-9603448). Epic's "What's New for Competitive in
// Chapter 2": "with a new Season (and Chapter!) comes a full Hype reset in Arena Mode", Squads Arena at launch and Solo
// Arena as well (events/ltms.js: 11.00's paks make Playlist_ShowdownAlt_Squads, 58076, an Arena playlist and Trios a
// tournament one again). Epic's Season 11 division tokens were ARENA_S11_Division<N> (players' events service downloads
// kept by the community: LawinServer's tournament.json, bren2409/FortniteTokens), Core's naming already. 11.00's paks keep
// Season X's ten division badges (M_UI_LeagueDivision_Badge1 to 10, T_UI_LeagueDivision_FancyIcon1 to 10). 🟡 No record of
// Season 11's thresholds or scoring was found: Season X's ten divisions, Hype ladder, Solo scoring and bus fares serve it;
// Squads, Core's, scales Season X's Trios to 25 teams (top 6 60, top 3 30, top 2 30, Victory Royale 60) and its
// elimination to four members (5 each, 20 a team elimination as Solo's 20 and Trios' 21). Ids as Season X's with the
// season's number (epicgames_Arena_S11_<mode>); the windows begin on Chapter 2's first day (15 October 2019).
//
// Chapter 2 Season 2's Arena: 12.00 (CL-11556442). Its ShowdownAlt and ShowdownTournament playlists are 11.50's assets (the same
// ids, teams and "Arena"/"Tournament" names: Trios still a tournament one), so it serves 11.00's Solo and Squads. A new season
// resets the Hype (Epic's Chapter 2 notes, above): ids with the season's number (epicgames_Arena_S12_<mode>, ARENA_S12_Division<N>),
// the windows from the season's first day (20 February 2020). Its ladder is Epic's own: the Chapter 2 Season 2 rules of Hype Nite
// (read as search extracts only) list the ten divisions from 0, 250, 500, 1,000, 1,500, 2,500, 4,000, 6,000, 12,000 and 16,000 Hype.
// A division once reached is kept (createArenaStore), so a player Core placed by Season X's ladder doesn't fall. 🟡 Season 11's scoring
// and bus fares serve it (no source of the season was found for its own), and its tiles are Season 11's (Season 12's
// 12BR_Arena_*_ModeTile set, below, has no Squads tile).
//
// Chapter 2 Season 3's Arena: 13.00 (CL-13649278). Its ShowdownAlt playlists are 12.61's (the same ids and teams; _Solo, _Duos and
// _Squads "Arena" with DivisionLoading, _Trios "Tournament"), so it serves Solo and Squads as 12.x did, on a Hype of its own
// (epicgames_Arena_S13_<mode>, ARENA_S13_Division<N>) from the season's first day (17 June 2020). Its ladder is Epic's own: the
// Chapter 2 Season 3 rules of Hype Nite, the daily cups and the Champion Series all list Open League Divisions I to IV from 0, 250,
// 500 and 1,000 Hype, Contender I to III from 1,500, 2,500 and 4,000, Champion I to III from 6,000, 12,000 and 16,000. Its bus fares
// are a press guide's of 11 July 2020: none up to Open Division III, 10 at Division IV, 10 more a division, 70 at Champion III. These
// pages were read as search extracts only, not whole (their sites refuse automated reading).
// 🟡 No source of the season was found for its placement and elimination points, or for which modes it had: it keeps Season X's
// Solo points (a guide of April 2021 still has them), Core's Squads ones, and both modes. Its tiles are Season 11's. Epic's Season
// 11 rules list Season X's ladder, as Core has it. 13.20 (CL-13777676) and 13.30 (CL-13884634) and 13.40 (CL-14113327) have the same ShowdownAlt playlists.
//
// Chapter 2 Season 4's Arena: 14.00 (CL-14211474). Its ShowdownAlt playlists are 13.40's, so it serves Solo and Squads on a Hype of its own
// from the season's first day (27 August 2020). 🟡 No source of the season was read: its ladder, points and bus fares are Season 13's.
//
// Chapter 2 Season 5's Arena: 15.00 (CL-14835335), the same playlists, a Hype of its own from the season's first day (2 December 2020). 🟡 Its
// ladder, points and bus fares are Season 13's too: no source of the season was read.
//
// Chapter 2 Season 6's Arena: 16.00 (CL-15685441), the same playlist assets, a Hype of its own from the season's first day (16 March 2021).
// Its ladder is Season 13's: Epic's rules of the Season 6 Champion Series (a search extract) list the Open League from 0, Contender from 1,500,
// Champion from 6,000 and Champion III from 16,000. Its modes (Solo, Duos and Trios), points and bus fares are estnn.com's guide's of 5 April 2021: none
// up to Open Division III, then 10, 20, 30, 40, 60, 60 and 70. 🟡 The guide's text puts the 70 at Division IX, its tables at Division X, taken here.
// 🟡 Epic carried Season 5's Hype over for a preseason and reset it on 23 March 2021 (its post of 19 March, a search extract), while 16.00 was
// out; Core starts Season 6's at 0. Its tiles are Season 12's, the last set known with all three modes.
export const arenaSeason = 8;
const season9Build = 6337466;
const seasonXBuild = 7658179;
const season11Build = 9562734;
const season12Build = 11556442;
const season13Build = 13649278;
const season14Build = 14211474;
const season15Build = 14835335;
const season16Build = 15685441;
// The Arena season of a build's client: 8 for 8.20 to 8.51, 9 for 9.00 to 9.41, 10 for 10.00 to 10.40, 11 for 11.00 to 11.50,
// 12 for 12.00 to 12.61, 13 for 13.00 to 13.40, 14 for 14.00 to 14.60, 15 for 15.00 to 15.50, 16 from 16.00.
export const arenaSeasonOf = (build) => (Number(build) >= season16Build ? 16 : Number(build) >= season15Build ? 15 : Number(build) >= season14Build ? 14 : Number(build) >= season13Build ? 13 : Number(build) >= season12Build ? 12 : Number(build) >= season11Build ? 11
  : Number(build) >= seasonXBuild ? 10 : Number(build) >= season9Build ? 9 : 8);
export const arenaSeasons = [8, 9, 10, 11, 12, 13, 14, 15, 16];
// Seasons whose divisions and scoring are fixed (Season X's, 11's, 12's and 13's), not the admin panel's Season 8 and 9 settings.
export const hasFixedArena = (season) => season >= 10;
export const hypeScoreId = "Hype";
// Where the client finds a division's Hype total (player.persistentScores[id]). To 12.00 the id is the template's persistentScoreId
// (12.00's template reader 0xffff80088f303040; 10.40 the same). 12.40's exe has no such field:
// it takes the scoreId of the window's first scoreLocations entry of scoreMode "persistent" (window reader 0xffff80094a3a1460, entry
// reader 0xffff80094a3a3690: scoreMode, leaderboardId, scoreId, useIndividualScores; the total 0xffff80094bae17f0; image base
// 0xffff8009498d0000), and shows 0 without one (PongooDev/CoreV2#1206). 12.61, 13.00 and 13.20 read it too. 12.10 to 12.30 weren't
// read, so Season 12 on serves both; a reader skips the field it doesn't know. The Hype has no leaderboard here, so no leaderboardId.
export const scoreLocationsSeason = 12;
const scoreLocationsOf = (season) => (season >= scoreLocationsSeason
  ? { scoreLocations: [{ scoreMode: "persistent", scoreId: hypeScoreId, useIndividualScores: false }] } : {});
const modeSizes = { Solo: 1, Duos: 2, Trios: 3, Squads: 4 };
// Hype to leave each division, cumulative; the Champion League's is the largest int32 (it has no next division; the client
// reads the field as an int). The first six are the admin panel's Arena tab's setting (settings arenaDivisionHype, #423),
// these the defaults.
const noNextDivision = 2147483647;
export const divisionThresholds = [...defaultArenaDivisionHype, noNextDivision];
// The thresholds in force: the settings' (the defaults for none or a bad list), with the last division's.
export const divisionThresholdsOf = (settingsValue = currentSettings()) => [...arenaDivisionHypeValue(settingsValue?.arenaDivisionHype), noNextDivision];
// Season X's Hype to leave Divisions 1 to 9 (Epic's v10.00 patch notes).
export const seasonXDivisionHype = [500, 1000, 1500, 2000, 3000, 4500, 6500, 10000, 14000];
// Seasons 12's and 13's (Epic's rules of both seasons, above).
export const season12DivisionHype = [250, 500, 1000, 1500, 2500, 4000, 6000, 12000, 16000];
const fixedDivisionHypeOf = (season) => (season >= 12 ? season12DivisionHype : seasonXDivisionHype);
// A season's thresholds: Season X's own (Season 11's too), Season 12's (Season 13's too), Seasons 8's and 9's the settings'.
export const seasonThresholdsOf = (season, settingsValue = currentSettings()) => (hasFixedArena(season) ? [...fixedDivisionHypeOf(season), noNextDivision] : divisionThresholdsOf(settingsValue));
// The scoring in force (the admin panel's Arena tab's setting arenaScoring, #423; the defaults for none or a bad one): the
// bus fare of each division, the points of a team elimination, and for each mode the placement tiers [N, points] a place of
// N or better earns, the first the win's.
export function arenaScoringOf(settingsValue = currentSettings()) {
  const scoring = arenaScoringValue(settingsValue?.arenaScoring);
  return {
    busFares: scoring.busFares,
    eliminationPoints: scoring.eliminationPoints,
    placementTiers: Object.fromEntries(Object.keys(scoring.victoryPoints).map((mode) => [mode, [[1, scoring.victoryPoints[mode]], ...scoring.placements[mode]]]))
  };
}
// Season X's scoring (Epic's v10.00 patch notes; 🟡 the bus fares' amounts are Core's, above), its eliminations by mode.
export const seasonXScoring = {
  busFares: [0, 0, 10, 20, 30, 30, 40, 50, 60, 70],
  eliminationPoints: { Solo: 20, Trios: 7 },
  placementTiers: { Solo: [[1, 60], [5, 30], [15, 30], [25, 60]], Trios: [[1, 60], [2, 30], [4, 30], [8, 60]] }
};
// Season 11's scoring (🟡 Season X's Solo and bus fares; Squads Core's, above).
export const season11Scoring = {
  busFares: seasonXScoring.busFares,
  eliminationPoints: { Solo: seasonXScoring.eliminationPoints.Solo, Squads: 5 },
  placementTiers: { Solo: seasonXScoring.placementTiers.Solo, Squads: [[1, 60], [2, 30], [3, 30], [6, 60]] }
};
// Season 13's: Season 11's points with its own bus fares (above).
export const season13Scoring = { ...season11Scoring, busFares: [0, 0, 0, 10, 20, 30, 40, 50, 60, 70] };
// Chapter 2 Season 6's (above).
export const season16Scoring = {
  busFares: [0, 0, 0, 10, 20, 30, 40, 60, 60, 70],
  eliminationPoints: { Solo: 20, Duos: 10, Trios: 7 },
  placementTiers: { Solo: seasonXScoring.placementTiers.Solo, Duos: [[1, 60], [3, 30], [7, 30], [12, 60]], Trios: seasonXScoring.placementTiers.Trios }
};
const fixedScoring = { 10: seasonXScoring, 11: season11Scoring, 12: season11Scoring, 13: season13Scoring, 14: season13Scoring, 15: season13Scoring, 16: season16Scoring };
// A season's scoring: Season X's, 11's, 12's and 13's own, Seasons 8's and 9's the settings'.
export const seasonScoringOf = (season, settingsValue = currentSettings()) => fixedScoring[season] ?? arenaScoringOf(settingsValue);
const eliminationPointsOf = (scoring, mode) => (typeof scoring.eliminationPoints === "number" ? scoring.eliminationPoints : scoring.eliminationPoints[mode] ?? 0);
const defaultScoring = arenaScoringOf({ arenaScoring: defaultArenaScoring });
export const divisionBusFares = defaultScoring.busFares;
export const placementTiers = defaultScoring.placementTiers;
export const matchPlayedStat = "MATCH_PLAYED_STAT";
// To 11.50 the client shows 99 one-point elimination tiers as "each elimination" (0x1579620); from 12.00 it lists every tier and
// takes one multiplicative tier for that line (tournaments/showdown.js multiplicativeTierBuild, #622).
const eliminationTiers = 99;
const arenaBeginsOf = { 8: "2019-03-27T00:00:00.000Z", 9: "2019-05-09T00:00:00.000Z", 10: "2019-08-01T00:00:00.000Z", 11: "2019-10-15T00:00:00.000Z",
  12: "2020-02-20T00:00:00.000Z", 13: "2020-06-17T00:00:00.000Z", 14: "2020-08-27T00:00:00.000Z", 15: "2020-12-02T00:00:00.000Z", 16: "2021-03-16T00:00:00.000Z" };
const noEnd = "9999-12-31T23:59:59.000Z";
// The Arena windows' length in whole hours, from the season's first build's release (8.20's, 9.00's, 10.00's, 11.00's) to FDateTime's last
// day: every event window Core serves to a build of the season is shorter, as each begins later
// (tournaments/showdown.js showdownRuntimeOptions, #425).
const windowHoursOf = (season) => Math.floor((Date.parse(noEnd) - Date.parse(arenaBeginsOf[season])) / 3600000);
export const arenaWindowHours = windowHoursOf(arenaSeason);
export const arenaWindowHoursOf = (build) => windowHoursOf(arenaSeasonOf(build));

export const arenaLtms = ltms.filter((ltm) => ltm.arena);
// The mode of an Arena LTM ("Solo", "Duos"), by its playlist.
const modeOf = (ltm) => ltm.playlistName.replace(/^Playlist_ShowdownAlt_/, "");
export const arenaLtmsOf = (build) => arenaLtms.filter((ltm) => hasLtm(ltm.id, build));
export const hasArena = (build) => arenaLtmsOf(build).length > 0;
// The build's Arena modes whose switch is on (matchmakingModes arenaSolo, arenaDuos and arenaTrios, on by default; #423): a hidden mode has
// no event in the download, no tile and no ticket.
export const shownArenaLtmsOf = (build, settingsValue = currentSettings()) => arenaLtmsOf(build).filter((ltm) => settingsValue?.matchmakingModes?.[ltm.id] !== false);
export const showsArena = (build, settingsValue = currentSettings()) => shownArenaLtmsOf(build, settingsValue).length > 0;
export const isArenaPlaylist = (playlistId, build) => arenaLtmsOf(build).some((ltm) => ltm.playlistId === Number(playlistId));

export const arenaEventId = (mode, season = arenaSeason) => `epicgames_Arena_S${season}_${mode}`;
export const divisionWindowId = (mode, rank, season = arenaSeason) => `Arena_S${season}_Division${rank + 1}_${mode}`;
export const divisionTemplateId = (mode, rank, season = arenaSeason) => `eventTemplate_${divisionWindowId(mode, rank, season)}`;
export const divisionToken = (rank, season = arenaSeason) => `ARENA_S${season}_Division${rank + 1}`;

// The division a Hype total reaches (0-based), by the thresholds alone.
export const divisionOfHype = (hype, thresholds = divisionThresholds) => thresholds.findIndex((threshold) => hype < threshold);

// A player's Arena record of a season (8, 9 or 10, Season 8 where none is named): {hype, division (the highest reached),
// matches: [matchId]}, each season's apart in the player's arena.json. thresholds(season): the season's division thresholds
// in force (the admin panel's setting for Seasons 8 and 9).
export function createArenaStore(dataDir, thresholds = (season) => seasonThresholdsOf(season)) {
  const dir = path.join(dataDir, "accounts");
  const file = (accountId) => path.join(dir, accountId, "arena.json");
  const accountIds = () => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
  const empty = () => ({ hype: 0, division: 0, matches: [] });
  const load = (accountId) => {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(accountId))) return { seasons: {} };
    return { seasons: {}, ...readJsonOrSetAside(file(accountId), "the account starts with no Hype") };
  };
  return {
    // The division is the one the Hype reaches by the thresholds of now, where that is higher: they may have changed since the last match.
    get(accountId, seasonNumber = arenaSeason) {
      const season = { ...empty(), ...(load(accountId).seasons?.[seasonNumber] ?? {}) };
      return { ...season, division: Math.max(season.division, divisionOfHype(season.hype, thresholds(seasonNumber))) };
    },
    // A match's Hype: its points less the division's bus fare, once a match.
    record(accountId, { matchId = null, points }, seasonNumber = arenaSeason) {
      const data = load(accountId);
      const season = { ...empty(), ...(data.seasons?.[seasonNumber] ?? {}) };
      if (matchId && season.matches.includes(matchId)) return null;
      season.hype = Math.max(0, season.hype + points);
      season.division = Math.max(season.division, divisionOfHype(season.hype, thresholds(seasonNumber)));
      if (matchId) season.matches = [...season.matches.slice(-199), matchId];
      data.seasons = { ...(data.seasons ?? {}), [seasonNumber]: season };
      fs.mkdirSync(path.dirname(file(accountId)), { recursive: true });
      writeJson(file(accountId), data);
      return season;
    },
    set(accountId, hype, seasonNumber = arenaSeason) {
      const data = load(accountId);
      const season = { ...empty(), ...(data.seasons?.[seasonNumber] ?? {}), hype: Math.max(0, Math.floor(hype)) };
      season.division = divisionOfHype(season.hype, thresholds(seasonNumber));
      data.seasons = { ...(data.seasons ?? {}), [seasonNumber]: season };
      fs.mkdirSync(path.dirname(file(accountId)), { recursive: true });
      writeJson(file(accountId), data);
      return season;
    },
    // Every player with a record of the season, as {accountId, hype, division, matches}, read in slices (slices.js).
    async list(seasonNumber = arenaSeason) {
      return (await inSlices(accountIds(), (accountId) => (load(accountId).seasons?.[seasonNumber] ? { accountId, ...this.get(accountId, seasonNumber) } : null)))
        .filter(Boolean);
    },
    // 9.40's career flag (tournaments/eventsservice.js subgroupTokensOf): the player's subgroups, {<subgroupName>:
    // <subgroupValue>}, kept beside the seasons as they belong to no season.
    subgroups(accountId) {
      return { ...(load(accountId).subgroups ?? {}) };
    },
    setSubgroup(accountId, name, value) {
      const data = load(accountId);
      data.subgroups = { ...(data.subgroups ?? {}), [name]: value };
      fs.mkdirSync(path.dirname(file(accountId)), { recursive: true });
      writeJson(file(accountId), data);
      return data.subgroups;
    },
    // Back to no Hype and Division I (the matches counted stay, so a result isn't counted twice); false for no record.
    reset(accountId, seasonNumber = arenaSeason) {
      const data = load(accountId);
      if (!data.seasons?.[seasonNumber]) return false;
      data.seasons[seasonNumber] = { ...empty(), ...data.seasons[seasonNumber], hype: 0, division: 0 };
      writeJson(file(accountId), data);
      return true;
    },
    async resetAll(seasonNumber = arenaSeason) {
      return (await inSlices(accountIds(), (accountId) => this.reset(accountId, seasonNumber))).filter(Boolean).length;
    }
  };
}

// The tokens a player holds in a season: each division they have reached past the first.
export const arenaTokensOf = (record, season = arenaSeason) => Array.from({ length: Math.max(0, record?.division ?? 0) }, (_, index) => divisionToken(index + 1, season));

// FEventsServicePlayer's Arena part: the season's division tokens and Hype.
export const arenaPlayerOf = (record, season = arenaSeason) => ({ tokens: arenaTokensOf(record, season), persistentScores: { [hypeScoreId]: record?.hype ?? 0 } });

function scoringRulesOf(mode, rank, scoring, build) {
  const fare = scoring.busFares[rank];
  const pointsEarned = eliminationPointsOf(scoring, mode);
  const eliminations = hasMultiplicativeTiers(build) ? [{ keyValue: 1, pointsEarned, multiplicative: true }]
    : Array.from({ length: eliminationTiers }, (_, index) => ({ keyValue: index + 1, pointsEarned }));
  return [
    { trackedStat: placementStat, matchRule: "lte", rewardTiers: scoring.placementTiers[mode].map(([keyValue, pointsEarned]) => ({ keyValue, pointsEarned })) },
    { trackedStat: eliminationsStat, matchRule: "gte", rewardTiers: eliminations },
    ...(fare ? [{ trackedStat: matchPlayedStat, matchRule: "gte", rewardTiers: [{ keyValue: 1, pointsEarned: -fare }] }] : [])
  ];
}

// A division's template (FEventsServiceEventTemplate): the mode's playlist, the Hype score, the division's rules and the
// next division's token at its threshold (8.20's threshold, 0x14AEA40).
function templateOf(ltm, rank, gameId, divisionThresholds, scoring, season, build) {
  const mode = modeOf(ltm);
  const next = rank + 1 < divisionThresholds.length;
  return {
    gameId,
    eventTemplateId: divisionTemplateId(mode, rank, season),
    playlistId: ltm.playlistName,
    persistentScoreId: hypeScoreId,
    matchCap: 0,
    useIndividualScores: false,
    scoringRules: scoringRulesOf(mode, rank, scoring, build),
    payoutTable: next ? [{ scoringType: "value", rolling: false, ranks: [{ threshold: divisionThresholds[rank],
      payouts: [{ rewardType: "token", rewardMode: "standard", value: divisionToken(rank + 1, season), quantity: 1 }] }] }] : []
  };
}

function windowOf(ltm, rank, divisionThresholds, season) {
  const mode = modeOf(ltm);
  const begins = arenaBeginsOf[season];
  return {
    eventWindowId: divisionWindowId(mode, rank, season),
    eventTemplateId: divisionTemplateId(mode, rank, season),
    countdownBeginTime: begins,
    beginTime: begins,
    endTime: noEnd,
    round: rank,
    startingPointCount: 0,
    leaderboardId: divisionWindowId(mode, rank, season),
    payoutDelay: 0,
    isTBD: false,
    visibility: "public",
    requireAllTokens: rank ? [divisionToken(rank, season)] : [],
    requireAnyTokens: [],
    requireNoneTokensCaller: [],
    requireAllTeammatesEligible: false,
    additionalRequirements: [],
    ...scoreLocationsOf(season),
    metadata: { RoundType: "Arena", divisionRank: rank, ThresholdToAdvanceDivision: divisionThresholds[rank] }
  };
}

// The build's Arena events (FEventsServiceEvent) and their templates, its season's, for the download. regions and
// platforms: the eventsservice's own lists.
export function arenaEvents(build, { gameId, regions = [], platforms = [] }, settingsValue = currentSettings()) {
  const events = [];
  const templates = [];
  const season = arenaSeasonOf(build);
  const begins = arenaBeginsOf[season];
  const thresholds = seasonThresholdsOf(season, settingsValue);
  const scoring = seasonScoringOf(season, settingsValue);
  for (const ltm of shownArenaLtmsOf(build, settingsValue)) {
    const mode = modeOf(ltm);
    const ranks = thresholds.map((_, rank) => rank);
    events.push({ gameId, eventId: arenaEventId(mode, season), regions, regionMappings: {}, platforms, platformMappings: {},
      displayDataId: arenaEventId(mode, season), announcementTime: begins, beginTime: begins, endTime: noEnd,
      eventWindows: ranks.map((rank) => windowOf(ltm, rank, thresholds, season)), metadata: {} });
    templates.push(...ranks.map((rank) => templateOf(ltm, rank, gameId, thresholds, scoring, season, build)));
  }
  return { events, templates };
}

// An Arena ticket (services/matchmaking/ticket.js): the event and window the client named must be this build's Arena of
// the playlist (its season's), the window one the player holds the tokens for (record: the player's record of the build's
// season), and the party the mode's size (bEnforceFullSquadInUI). The refusals are 6.10's codes, which the lobby has
// texts for.
export function arenaTicket({ playlistId, tournamentId = "", windowId = "", partySize, build, record, settingsValue = currentSettings() }) {
  const refuse = (code, message) => ({ error: { code: `errors.com.epicgames.fortnite.${code}`, message } });
  const ltm = shownArenaLtmsOf(build, settingsValue).find((entry) => entry.playlistId === Number(playlistId));
  if (!ltm) return refuse("invalid_tournament_id", "Tournament does not exist.");
  const mode = modeOf(ltm);
  const season = arenaSeasonOf(build);
  if (tournamentId && tournamentId !== arenaEventId(mode, season)) return refuse("invalid_tournament_id", "Tournament does not exist.");
  const held = record?.division ?? 0;
  const rank = windowId ? seasonThresholdsOf(season, settingsValue).findIndex((_, index) => divisionWindowId(mode, index, season) === windowId) : held;
  if (rank < 0 || rank > held) return refuse("invalid_event_window_id", `Tournament ${arenaEventId(mode, season)} has no event window ${windowId}.`);
  if (partySize !== modeSizes[mode]) return refuse("wrong_number_of_event_players", "You need to be in a full party for this tournament.");
  return { ltm, mode, rank };
}

// A match's Hype for a player in a division of a season (Season 8's where none is named): the placement tiers reached,
// the elimination points for each team elimination, less the bus fare.
export function arenaMatchPoints(mode, rank, { place, teamKills }, settingsValue = currentSettings(), season = arenaSeason) {
  const scoring = seasonScoringOf(season, settingsValue);
  const { placementTiers, busFares } = scoring;
  const placement = placementTiers[mode].filter(([upTo]) => place <= upTo).reduce((total, [, points]) => total + points, 0);
  return placement + Math.min(Math.max(0, teamKills), eliminationTiers) * eliminationPointsOf(scoring, mode) - busFares[Math.min(rank, busFares.length - 1)];
}

// The mode of a build's Arena playlist, or null.
export const arenaModeOf = (playlistId, build) => {
  const ltm = arenaLtmsOf(build).find((entry) => entry.playlistId === Number(playlistId));
  return ltm ? modeOf(ltm) : null;
};

// Epic's Arena mode select tiles (Core-Backend #422): playlist_tile_image of its arena_solo and arena_duos entries on its later
// page (the Wayback Machine's capture of fortnitecontent-website-prod07's fortnite-game of 2019-10-13), Arena_ModeSelect_
// Generic_Solo4 and _Duo4, each also the entry's loading_screen_image (#556: the entries as the reporter quotes them). The page is
// Season X's. 🟡 Season 8's and 9's own tiles aren't recorded (the earliest capture of Solo4 and Duo4 is 2019-10-04), so 8.20
// to 9.41 have these too (#591): without one the tile was the game's default picture (Showdown_PlaylistTile).
// Season X's Arena Trios (#462) takes Arena_ModeSelect_Generic_Trio, the same set's third tile (not on that page,
// found in CoreGamer32D's ArenaPlaylistImages repo, its "Season 8" folder, which holds all three: Solo4 and Duo4 there are
// byte-identical to the two above, and Trios existed only in Season X, so the folder's label isn't evidence of a Season 8 or 9
// tile). Season 11's (#479; same folder): 11BR_Arena_ModeTiles_Solo_ModeTile and _Squad_ModeTile serve 11.00's Solo and Squads
// (season11ArenaTileImages); its _Duos-1024x512-a431d8587eb87ad5630eada21b60bca9874d116a.jpg has no 11.00 mode. Season
// 12's (season12ArenaTileImages; fetched 2026-12-31) serve Chapter 2 Season 6's Solo, Duos and Trios. All are under Epic's CDN
// path Fortnite%2Ffortnite-game%2Ftournaments%2F.
// Each file is this backend's (images/epic, served at showdownImagePath like Epic's other tournament pictures, #556), as
// Epic's CDN served it: fetched 2026-12-12, the SHA-1 in each name the file's own.
export const arenaTileImages = {
  Solo: "Arena_ModeSelect_Generic_Solo4-1024x512-8a00c8b712843e0af102a7a43629f50c8987d927.png",
  Duos: "Arena_ModeSelect_Generic_Duo4-1024x512-f9fd6282b090f61754c29bb28965d15d397d78e4.png",
  Trios: "Arena_ModeSelect_Generic_Trio-1024x512-d8c7af4f62cb1206a2e0820e4ff90923eea0bd76.png"
};

export const season11ArenaTileImages = {
  Solo: "11BR_Arena_ModeTiles_Solo_ModeTile-1024x512-6cee09d7bcf82ce3f32ca7c77ca04948121ce617.jpg",
  Squads: "11BR_Arena_ModeTiles_Squad_ModeTile-1024x512-c543a187ce733be5ee9f6d17bfb74fb1f2e15f4a.jpg"
};
export const season12ArenaTileImages = {
  Solo: "12BR_Arena_Solo_ModeTile-1024x512-f0ecee555f69c65e8a0eace05372371bebcb050f.jpg",
  Duos: "12BR_Arena_Duos_ModeTile-1024x512-cbd3591ad3f947abc96302dfa987252838877dd5.jpg",
  Trios: "12BR_Arena_Trios_ModeTile-1024x512-0de17721b00d08e2922af6449e6cf001177a36e2.jpg"
};
// The pictures above, for tournaments/showdown.js serveShowdownImage.
export const arenaTileFiles = new Set([arenaTileImages, season11ArenaTileImages, season12ArenaTileImages].flatMap((images) => Object.values(images)));

const arenaTileOf = (mode, build) => (arenaSeasonOf(build) >= 16 ? season12ArenaTileImages : arenaSeasonOf(build) >= 11 ? season11ArenaTileImages : arenaTileImages)[mode];

// The content page's tournamentinformation entries for the Arena events (services/content/pages.js), by their
// displayDataId: the lobby's division panel and the details screen are UFortShowdownDetailView's, whose colours come from
// the entry (FColor::FromHex; a missing one is transparent, Core-Backend #336), so each has 6.10's colours and Core's own
// pictures (tournaments/showdown.js). 🟡 Epic's Arena entries aren't recorded: the texts are the playlist's and the patch
// notes'.
export function arenaTournamentInformation(build, origin = undefined, settingsValue = currentSettings()) {
  return shownArenaLtmsOf(build, settingsValue).map((ltm) => {
    const mode = modeOf(ltm);
    return {
      tournament_display_id: arenaEventId(mode, arenaSeasonOf(build)),
      title_line_1: "Arena",
      title_line_2: mode,
      schedule_info: "Compete any time",
      flavor_description: "Prove your skill in this competitive mode! During each match, you'll earn Hype by either achieving high placements or eliminating opponents. As you gain Hype, you'll compete against tougher opponents with similar skill level.",
      details_description: "Gain Hype to advance from the Open League to the Contender League to the Champion League. Scoring updates from division to division, with an increasing amount of Bus Fare lost with each match at higher divisions.",
      short_format_title: "Arena",
      long_format_title: `Arena (${mode})`,
      ...showdownColors,
      ...Object.fromEntries(showdownImageSlots.filter((slot) => slot.file).map((slot) => [slot.field, `${origin ?? ""}${showdownImagePath}/${slot.file}`])),
      ...(arenaTileOf(mode, build) ? { playlist_tile_image: `${origin ?? ""}${showdownImagePath}/${arenaTileOf(mode, build)}`,
        loading_screen_image: `${origin ?? ""}${showdownImagePath}/${arenaTileOf(mode, build)}` } : {}),
      _type: "Tournament Display Info"
    };
  });
}
