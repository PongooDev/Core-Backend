import fs from "node:fs";
import path from "node:path";
import { readJsonOrSetAside, writeJson } from "../json-file.js";
import { clampAdaptive, clampMmr, startingMmr } from "./mmr.js";

// Battle Royale's career stats (Core-Backend #59), one file per account (accounts/<id>/stats.json):
//   {playlists: {<playlistId>: {placetop1, placetop<n>..., kills, matchesplayed, secondsplayed, score, lastmodified}},
//    days: {<YYYY-MM-DD>: {<playlistId>: {<stat>: count}}},
//    seasons: {<season>: {playlists, days}},
//    ingested: {<stat>: value},
//    mmr: {rating, matches, lastmodified, adaptive: {rating, matches}}} (stats/mmr.js; each absent until its first match)
// days holds what each UTC day added, for 1.8's leaderboards, which rank by day, week and month as well as all time;
// days older than the longest of those go. playlists and days are the career's, every season's matches; seasons holds
// the matches of each season after the first (1.11's Season 2 on, Core-Backend #151) again, so a season's leaderboards
// rank its own matches: Season 1's are the career's less the later seasons', which keeps the matches recorded before
// seasons were (all of them Season 1's) in Season 1.
// Epic's stats service kept them from what its gameservers reported. The 1.7.2 server reports only its winners
// (battleroyale/recordwin, its RecordUserStatsUrl /api/stats/bulk has no caller), and 1.8's nothing at all (no
// recordwin), so Core's server reports every player's place, kills and time alive when their team is out or wins
// (battleroyale/recordresults, CoreV2), with the win on a build that doesn't report it itself. Both builds' stats
// screens ask for the same stats of the same playlists, so a player's stats are the same on either.
// ingested holds the stats a 9.20+ gameserver uploads by their stats v2 names (services/fortnite/stats.js,
// statsingestion): Horde Rush's best score and the Crucible's course times.

// The Combine's course times (10.40+, Playlist_Crucible_Solo): crucible_timeoverall_<input>_m0_playlist_crucible_solo
// and crucible_timezone1-5_*, in milliseconds, where the lower is the better. 11.00 (CL-9562734)
// AFortAthenaMutator_Crucible::TriggerCourseFinish (0x1430CF0) takes a run as the best only below the best so far, its
// UploadStats (0x14324F0) uploads RawBestTime only above CrucibleMinValidStatScoreMilliseconds (0 by default), and
// InsertLocalScoreIntoLeaderboard (0x141F660) keeps the lower of a player's entry and their new time.
// 11.10's (CL-9901083) Halloween course has its own, crucible2_timeoverall_<input>_* and crucible2_timezone1-5_* (its exe has no
// crucible_time* left), so its leaderboard starts empty.
export const isTimeStat = (name) => /^crucible\d*_time/.test(String(name));

// The places each playlist's stats count besides wins (Balance/DataTables/LeaderboardStats, the stats screen's tabs):
// solo top 10 and 25, duo top 5 and 12, squad top 3 and 6. A place counts toward every one it is within, a win too.
// 1.10's table has no 50v50 (playlist 11) rows: its matches count their wins, kills, time and score, shown nowhere.
export const placements = { 2: [10, 25], 10: [5, 12], 9: [3, 6] };

// The main modes, solo, duo and squad (the playlists above): only their wins give the victory umbrellas (Core-Backend
// #84), not a limited-time playlist's.
export const isMainPlaylist = (playlistId) => Object.hasOwn(placements, String(playlistId));

// The leaderboards' time windows (EMcpLeaderboardTimeWindow: daily, weekly, monthly, alltime), each from its start
// in UTC: the day, the week from Monday (🟡: when Epic's weeks began wasn't looked at) and the month.
export const windows = ["daily", "weekly", "monthly", "alltime"];
const dayOf = (date) => date.toISOString().slice(0, 10);
const keptDays = 31;

export function windowStart(window, now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (window === "daily") return dayOf(day);
  if (window === "weekly") return dayOf(new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86400000));
  if (window === "monthly") return dayOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  return "";
}

// When a window next starts again, as a Date (alltime never does: null).
export function windowEnd(window, now = new Date()) {
  const start = windowStart(window, now);
  if (!start) return null;
  const end = new Date(`${start}T00:00:00Z`);
  if (window === "daily") end.setUTCDate(end.getUTCDate() + 1);
  if (window === "weekly") end.setUTCDate(end.getUTCDate() + 7);
  if (window === "monthly") end.setUTCMonth(end.getUTCMonth() + 1);
  return end;
}

// Battle Royale's first season, 1.8 to 1.10's (profiles/seasons.js).
export const firstSeason = 1;

// The score of matches recorded before Core kept one (Core-Backend #128), from their counts the way a match's score
// is worked out (profiles/athena.js matchXp): 5 a minute alive, 50 a kill, 300 a win, 100 a place within the playlist's
// first placement below a win and 50 within its second. Minutes are counted over all the matches together, so it can
// be a few minutes' worth above what the matches' own scores added up to.
export function estimatedScore(playlistId, counts) {
  const [first, second] = placements[playlistId] ?? [];
  const wins = counts.placetop1 ?? 0;
  const inFirst = first ? Math.max(0, (counts[`placetop${first}`] ?? 0) - wins) : 0;
  const inSecond = second ? Math.max(0, (counts[`placetop${second}`] ?? 0) - inFirst - wins) : 0;
  return Math.floor((counts.secondsplayed ?? 0) / 60) * 5 + (counts.kills ?? 0) * 50 + wins * 300 + inFirst * 100 + inSecond * 50;
}

// How long a counted match is remembered (rememberMatch): a gameserver sends a report again for some minutes at most.
const rememberedMatchMs = 24 * 60 * 60 * 1000;

export function createStatsStore(dataDir) {
  const cache = new Map();
  const file = (id) => path.join(dataDir, "accounts", id, "stats.json");

  // Stats saved before score was recorded get it estimated, once (it is saved with the account's next match).
  function withScores(byPlaylist) {
    for (const [playlistId, counts] of Object.entries(byPlaylist)) {
      if (counts.score === undefined && (counts.matchesplayed || counts.placetop1)) counts.score = estimatedScore(playlistId, counts);
    }
  }

  function load(id) {
    if (!cache.has(id)) {
      // Every leaderboard reads every account's.
      const saved = readJsonOrSetAside(file(id), "the account starts with no stats");
      const stats = { playlists: saved.playlists ?? {}, days: saved.days ?? {}, seasons: saved.seasons ?? {}, ingested: saved.ingested ?? {},
        ...(saved.mmr ? { mmr: saved.mmr } : {}), ...(saved.matches && typeof saved.matches === "object" ? { matches: saved.matches } : {}) };
      withScores(stats.playlists);
      for (const byPlaylist of Object.values(stats.days)) withScores(byPlaylist);
      cache.set(id, stats);
    }
    return cache.get(id);
  }

  // A record that couldn't be saved is read again from its file: counted here only, the report sent again would count it twice.
  function save(accountId, stats) {
    try {
      writeJson(file(accountId), stats);
    } catch (error) {
      cache.delete(accountId);
      throw error;
    }
  }

  const add = (counts, stat, amount) => { counts[stat] = (counts[stat] ?? 0) + amount; };

  // Counts added to a record ({playlists, days}): the career's, or a later season's.
  function addTo(record, playlistId, counts, now) {
    const playlist = (record.playlists[playlistId] ??= {});
    const day = ((record.days[dayOf(now)] ??= {})[playlistId] ??= {});
    for (const [stat, amount] of Object.entries(counts)) {
      add(playlist, stat, amount);
      add(day, stat, amount);
    }
    playlist.lastmodified = Math.floor(now.getTime() / 1000);
    const oldest = dayOf(new Date(now.getTime() - keptDays * 86400000));
    for (const date of Object.keys(record.days)) if (date < oldest) delete record.days[date];
  }

  function addCounts(stats, playlistId, counts, now, season) {
    addTo(stats, playlistId, counts, now);
    if (season > firstSeason) addTo((stats.seasons[season] ??= { playlists: {}, days: {} }), playlistId, counts, now);
  }

  function change(accountId, playlistId, counts, now = new Date(), season = firstSeason) {
    const stats = load(accountId);
    addCounts(stats, playlistId, counts, now, season);
    save(accountId, stats);
  }

  // One match's counts: its place counts toward the playlist's placements below a win, and with win (1.8, whose server has no
  // recordwin) the win itself; otherwise recordWin counts it. score is the match's (br_score, the lobby leaderboards' Score tab).
  function resultCounts(playlistId, { place, kills, secondsAlive, playersOutlived = null, score = 0, win = false }) {
    const counts = { matchesplayed: 1, kills, secondsplayed: secondsAlive, score };
    // 9.30 CL-7095426: the LTM career tab reads GameplayStat.BR.playersoutlived. Older reports omit it.
    if (playersOutlived !== null) counts.playersoutlived = playersOutlived;
    if (win && place === 1) counts.placetop1 = 1;
    for (const top of placements[playlistId] ?? []) {
      if (place <= top) counts[`placetop${top}`] = 1;
    }
    return counts;
  }

  // The rating Bot skill (Chapter 2) goes by: Automatic has its own, which starts from the account's other one (at least
  // Hard, clampAdaptive), so "As Epic" keeps Epic's scale.
  function ratingOf(stats, skill) {
    const rating = stats.mmr?.rating ?? startingMmr;
    return skill === "auto" ? clampAdaptive(stats.mmr?.adaptive?.rating ?? rating) : rating;
  }

  function moveMmr(stats, change, now, skill) {
    const lastmodified = Math.floor(now.getTime() / 1000);
    if (skill === "auto") {
      const rating = clampAdaptive(ratingOf(stats, skill) + change);
      stats.mmr = { ...stats.mmr, lastmodified, adaptive: { rating, matches: (stats.mmr?.adaptive?.matches ?? 0) + 1 } };
      return rating;
    }
    const rating = clampMmr(ratingOf(stats) + Math.round(change));
    stats.mmr = { ...stats.mmr, rating, matches: (stats.mmr?.matches ?? 0) + 1, lastmodified };
    return rating;
  }

  function remember(stats, matchId, answer, now) {
    stats.matches = { ...Object.fromEntries(Object.entries(stats.matches ?? {}).filter(([, { at }]) => now.getTime() - Date.parse(at) < rememberedMatchMs)),
      [matchId]: { at: now.toISOString(), answer } };
  }

  // A stat as the stats screen and leaderboards name it, in a window: minutesplayed from the seconds recorded.
  function value(counts, stat) {
    if (stat === "minutesplayed") return Math.floor((counts?.secondsplayed ?? 0) / 60);
    return stat === "lastmodified" ? 0 : counts?.[stat] ?? 0;
  }

  // {<playlistId>: {<stat>: value}} of a record in a window: alltime is all of it (playlists), the others add up the days
  // from the window's start (without lastmodified).
  function inWindow({ playlists, days }, window, now) {
    if (window === "alltime") return structuredClone(playlists);
    const start = windowStart(window, now);
    const counts = {};
    for (const [date, byPlaylist] of Object.entries(days)) {
      if (!start || date < start) continue;
      for (const [playlistId, stats] of Object.entries(byPlaylist)) {
        for (const [name, amount] of Object.entries(stats)) add((counts[playlistId] ??= {}), name, amount);
      }
    }
    return counts;
  }

  // The same in a season, when one is given: a later season's own, Season 1's the career's less the later seasons'.
  function windowed(accountId, window, now = new Date(), season = undefined) {
    const stats = load(accountId);
    if (season === undefined) return inWindow(stats, window, now);
    if (season > firstSeason) return stats.seasons[season] ? inWindow(stats.seasons[season], window, now) : {};
    const counts = inWindow(stats, window, now);
    for (const later of Object.values(stats.seasons)) {
      for (const [playlistId, laterCounts] of Object.entries(inWindow(later, window, now))) {
        for (const [name, amount] of Object.entries(laterCounts)) {
          if (name !== "lastmodified" && counts[playlistId]) add(counts[playlistId], name, -amount);
        }
      }
    }
    return counts;
  }

  return {
    // {<playlistId>: {<stat>: value}} for every playlist the account has played.
    playlists: (accountId) => structuredClone(load(accountId).playlists),

    // Whether the account played a playlist (a match or a win recorded), in a season when one is given.
    played(accountId, playlistId, season = undefined) {
      const counts = windowed(accountId, "alltime", new Date(), season)[playlistId];
      return (counts?.matchesplayed ?? 0) > 0 || (counts?.placetop1 ?? 0) > 0;
    },

    // A win in solo, duo or squad (Battle Royale's umbrella, services/fortnite/battleroyale.js).
    hasWon: (accountId) => Object.entries(load(accountId).playlists)
      .some(([playlistId, playlist]) => isMainPlaylist(playlistId) && (playlist.placetop1 ?? 0) > 0),

    // The seasons with a win in solo, duo or squad, each season's victory umbrella's (profiles/athena.js, Core-Backend #157);
    // isWinPlaylist also takes the playlists in their place (app.js, Core-Backend #464).
    wonSeasons(accountId, isWinPlaylist = isMainPlaylist) {
      const seasons = [firstSeason, ...Object.keys(load(accountId).seasons).map(Number)];
      return seasons.filter((season) => Object.entries(windowed(accountId, "alltime", new Date(), season))
        .some(([playlistId, counts]) => isWinPlaylist(playlistId) && (counts.placetop1 ?? 0) > 0));
    },

    // The playlists with a win, whose own first-win rewards are the player's (events/ltms.js playlistFirstWinRewards).
    wonPlaylists: (accountId) => Object.entries(load(accountId).playlists).filter(([, playlist]) => (playlist.placetop1 ?? 0) > 0).map(([playlistId]) => playlistId),

    // Each season's {numWins, numHighBracket, numLowBracket} in solo, duo and squad, as past_seasons has them
    // (profiles/seasons.js): {<season>: record}. 🟡 The brackets are taken as each playlist's two placements (solo's top 10
    // and 25, duo's 5 and 12, squad's 3 and 6), which count a win too; the client only names them.
    seasonRecords(accountId) {
      const { playlists, seasons } = load(accountId);
      const recordOf = (byPlaylist) => {
        const record = { numWins: 0, numHighBracket: 0, numLowBracket: 0 };
        for (const [playlistId, [high, low]] of Object.entries(placements)) {
          const counts = byPlaylist[playlistId] ?? {};
          record.numWins += counts.placetop1 ?? 0;
          record.numHighBracket += counts[`placetop${high}`] ?? 0;
          record.numLowBracket += counts[`placetop${low}`] ?? 0;
        }
        return record;
      };
      const records = Object.fromEntries(Object.entries(seasons).map(([season, record]) => [season, recordOf(record.playlists)]));
      // Season 1's is the career's less the later seasons', never below 0 (a stats file whose career was lost or edited).
      const first = recordOf(playlists);
      for (const later of Object.values(records)) for (const name of Object.keys(first)) first[name] = Math.max(0, first[name] - later[name]);
      return { ...records, [firstSeason]: first };
    },

    windowed,

    // {<stat>: value} the gameservers uploaded (ingest).
    ingested: (accountId) => ({ ...load(accountId).ingested }),

    // A gameserver's upload for one account, {<stat>: number}. 🟡 Epic's service aggregated each stat as configured on
    // its side, which the exe doesn't name: a *_bestscore_* stat keeps the highest value uploaded (Horde Rush's
    // GetPlayerBestScore reads it back), a course time (isTimeStat) the lowest above 0, any other the latest.
    ingest(accountId, uploaded) {
      const stats = load(accountId);
      for (const [name, value] of Object.entries(uploaded)) {
        const previous = stats.ingested[name];
        if (isTimeStat(name)) {
          if (value > 0) stats.ingested[name] = previous > 0 ? Math.min(previous, value) : value;
          continue;
        }
        stats.ingested[name] = name.includes("_bestscore_") && previous !== undefined ? Math.max(previous, value) : value;
      }
      save(accountId, stats);
    },

    // The account's matchmaking rating (stats/mmr.js): startingMmr until its first rated match. skill "auto": its adaptive one.
    mmr: (accountId, skill) => ratingOf(load(accountId), skill),
    // How many matches moved the adaptive rating.
    adaptiveMatches: (accountId) => load(accountId).mmr?.adaptive?.matches ?? 0,

    // A match's change to it, and the rating it leaves; null for a change that isn't a number.
    changeMmr(accountId, change, now = new Date(), skill = undefined) {
      if (!Number.isFinite(change)) return null;
      const stats = load(accountId);
      const rating = moveMmr(stats, change, now, skill);
      save(accountId, stats);
      return rating;
    },

    // What the account's report of a match was answered ({answer}, null for a player given nothing), once it was counted;
    // undefined for a match that wasn't. A match is the gameserver's own id for it: one session plays several.
    countedMatch(accountId, matchId) {
      const matches = matchId ? load(accountId).matches : null;
      return matches && Object.hasOwn(matches, matchId) ? { answer: matches[matchId].answer ?? null } : undefined;
    },
    rememberMatch(accountId, matchId, answer, now = new Date()) {
      if (!matchId) return;
      const stats = load(accountId);
      remember(stats, matchId, answer, now);
      save(accountId, stats);
    },

    // The account's whole record replaced (a moved profile, profiletransfer/account.js); null for none.
    replace(accountId, stats) {
      cache.delete(accountId);
      if (stats) writeJson(file(accountId), stats);
      else fs.rmSync(file(accountId), { force: true });
    },

    // A stat of a playlist in a window (and a season, when one is given), 0 when none was recorded.
    stat(accountId, playlistId, stat, window, now = new Date(), season = undefined) {
      return value(windowed(accountId, window, now, season)[playlistId], stat);
    },

    // A win, in the season it was won in (Season 1 when none is given).
    recordWin(accountId, playlistId, now = new Date(), season = firstSeason) {
      change(accountId, playlistId, { placetop1: 1 }, now, season);
    },

    // One match (resultCounts). season is the match's (Season 1 when none is given).
    recordResult(accountId, playlistId, result, now = new Date()) {
      change(accountId, playlistId, resultCounts(playlistId, result), now, result.season ?? firstSeason);
    },

    // The whole of a match in one write: its counts (result, null for a mode that keeps none), the rating's change and that it
    // counted, with its answer. Returns the rating.
    recordMatch(accountId, { matchId, playlistId, result, mmrChange, skill, answer }, now = new Date()) {
      const stats = load(accountId);
      if (result) addCounts(stats, playlistId, resultCounts(playlistId, result), now, result.season ?? firstSeason);
      const rating = moveMmr(stats, mmrChange, now, skill);
      if (matchId) remember(stats, matchId, answer, now);
      save(accountId, stats);
      return rating;
    }
  };
}

