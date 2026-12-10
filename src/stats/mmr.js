// Each account's matchmaking rating (MMR), kept with its stats (stats/store.js, accounts/<id>/stats.json:
// mmr {rating, matches, lastmodified}). Epic's matchmaking held a skill rating per player on its side and gave the
// gameserver the match's average with the assignment; from Chapter 2 the bots' skill comes from it: the bots mutator's
// InitializeMMRInfos (12.00 CL-11556442 0x18FDCF0, 12.10 0x...F18AE60, 11.50 0x1713360) picks the row of its
// MMRSpawnSpec table (Athena/AI/Phoebe/PhoebeSpawningTables/PhoebeMMRSpawning) whose MMRBracketLow..MMRBracketHigh holds
// the match's MMR, and spawns the bots at that row's skill per game phase. The client builds Core runs have the
// server's read of it compiled out, so CoreV2 hands the value AssignMatch carries (matchmaking/service.js
// averageMmrOption) to the mutator itself.
//
// 🟡 Core's own model: Epic's rating service and its update rule aren't in any build. One rating per account (not per
// playlist), changed after every match the gameserver reports (battleroyale/recordresults) from the player's own
// result, an Elo-like step against the match's MMR:
//   S = 0.75 * placement + 0.25 * min(kills, 10) / 10, placement = (teams - place) / (teams - 1) (1 for the win, 0 for
//       the first team out);
//   E = 1 / (1 + 10^((matchMmr - rating) / 400)), what a player of that rating is expected to score in that match;
//   change = round(mmrK * (S - E)), so at most mmrK either way a match.
// A player at the match's MMR (E 0.5) gains for a result above mid-field and loses below it; Phoebe's bots get harder
// as the match's MMR rises, so a player settles where their results are average.

// PhoebeMMRSpawning's brackets (12.21 CL-12353830's table; 12.00's lowest ends at 699 too, CoreV2's 09662af8): phoebe.mmr.1
// -90000 to 699, then 100 wide (700-799, 800-899, ...), the bots' skill rising a step a bracket. A new account starts
// inside the lowest bracket, 100 below its top, so a few good matches take it to the next one; the backend has none of
// the build's tables to read it from.
export const startingMmr = 600;
// The most a match moves a rating, either way: half a bracket.
export const mmrK = 50;
// 🟡 Bounds a rating keeps: InitializeMMRInfos takes any value but -99999 (no MMR), and no bracket starts above 4000.
export const minMmr = 0;
export const maxMmr = 10000;
export const clampMmr = (rating) => Math.min(maxMmr, Math.max(minMmr, Math.round(rating)));

// The Battle Royale lobby's player count when the player's session names none (a server's MaxPlayers is 100 on every
// Battle Royale playlist Core's matchmaking assigns; the report itself names no count).
export const defaultMatchPlayers = 100;

// The number of teams a place is out of: the match's players over the playlist's team size, at most its team count, and
// never fewer than the place itself.
export function fieldTeams(place, { maxTeamCount = null, maxTeamSize = 1 } = {}, matchPlayers = defaultMatchPlayers) {
  const bySize = Math.ceil(Math.max(1, matchPlayers) / Math.max(1, maxTeamSize ?? 1));
  const teams = maxTeamCount ? Math.min(maxTeamCount, bySize) : bySize;
  return Math.max(teams, place, 2);
}

// The rating change of one result (see above). matchMmr is the MMR the match was assigned with; without one (a match
// assigned before a restart, or by a backend from before) the player's own rating, so E is 0.5.
export function mmrChange({ rating, matchMmr = null, place, teams, kills = 0 }) {
  const placement = (teams - Math.min(place, teams)) / Math.max(1, teams - 1);
  const score = 0.75 * placement + 0.25 * Math.min(Math.max(kills, 0), 10) / 10;
  const field = Number.isFinite(matchMmr) ? matchMmr : rating;
  const expected = 1 / (1 + 10 ** ((field - rating) / 400));
  return Math.round(mmrK * (score - expected));
}
