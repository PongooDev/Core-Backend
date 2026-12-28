// Each account's matchmaking rating (MMR), kept with its stats (stats/store.js, accounts/<id>/stats.json:
// mmr {rating, matches, lastmodified, adaptive {rating, matches}}). Epic's matchmaking held a skill rating per player on its side and gave the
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

// Bot skill, the panel's setting (bots.skill): the MMR a Chapter 2 match's bots are picked by (a Chapter 1 match's: botLevel).
//   auto      the players' adaptive ratings, from hardMmr up to adaptiveMaxMmr, by their results. The default.
//   epic      the players' ratings above, from startingMmr: easy bots for a new player.
//   hard, veryHard   the same for everyone.
//   custom    the host's own number (bots.mmr), the same for everyone.
// The brackets are PhoebeMMRSpawning's, the same in 14.10, 14.40, 14.50 and 15.10; every bot of a bracket is a skill of
// Phoebe_SkillSets. Before this, 14.20 on had 1400 for every bot, 11.00 to 14.10 1000 to 1300 (rating 600). By skill:
//                                     1400   1800 (1600's middle)   2000 (1800's)   2200 (2000's)
//   aim follows a target after        0.35 s   0.25                   0.18            0.10
//   first shot after                  1.0 s    0.75                   0.63            0.50
//   between rifle shots               1.25 s   0.5                    0.35            0.2
//   between shotgun shots             1.25 s   0.6                    0.4             0.2
//   a full-auto burst                 1.5 s    3                      3               3
//   sees an enemy, unaware            180 m    400                    400             400
//   jumps in a fight (weight)         0.1      0.4                    0.5             0.6
//   aims in the inner third of its    28 %     48                     48              80
//   weapon's error (Phoebe_AimingAccuracy, weights of its skill level 4, 5, 5 and 6)
//   defensive walls, at least apart   15 s     10                     9               8
// Healing thresholds are the same at every skill. The adaptive rating ends at veryHardMmr's bracket, whose best bots are
// 2100: from 2200 they aim at Epic's top level and follow a target faster than a person can.
// Characters whose spawner takes the match's MMR have their own tables, whose top bracket starts at 1600.
export const hardMmr = 1600;
export const veryHardMmr = 1800;
export const adaptiveMaxMmr = veryHardMmr + 99;
export const botSkills = { auto: "Automatic", epic: "As Epic", hard: "Hard", veryHard: "Very hard", custom: "Your own MMR" };
// A host's own MMR: from 2200 every value is the table's last bracket.
export const customMmrMax = 2200;
export const defaultBotSkill = "auto";
export const botSkillValue = (value, base = defaultBotSkill) => (typeof value === "string" && Object.hasOwn(botSkills, value) ? value : base ?? defaultBotSkill);
// Core's own bots, up to 10.40, have a level (bots.level, 1 to 10) instead. One that isn't the default was set by the host and
// stays; at the default Hard and Very hard pick it, and Automatic and As Epic leave it. 🟡 A host's own 5 can't be told from the default.
export const defaultBotLevel = 5;
const lastLevelBuild = 9380822;
const skillLevels = { hard: 5, veryHard: 6 };
export const botLevel = (bots, build) => (bots.level === defaultBotLevel && build && Number(build) <= lastLevelBuild ? skillLevels[bots.skill] ?? bots.level : bots.level);
export const clampAdaptive = (rating) => Math.min(adaptiveMaxMmr, Math.max(hardMmr, Math.round(rating)));
// The most a match moves the adaptive rating (twice what a result against an equal field does): up to a bracket in each of
// the first adaptiveFirstMatches, half of one later.
export const adaptiveFirstMatches = 5;
export const adaptiveK = (matches) => (matches < adaptiveFirstMatches ? 200 : 100);

// The MMR a match's bots are picked by. playersMmr: the match's average rating (null without one), of the kind the skill
// uses (stats/store.js mmr).
export function botsMmr(playersMmr, skill, customMmr = hardMmr) {
  if (skill === "custom") return customMmr;
  if (skill === "hard") return hardMmr;
  if (skill === "veryHard") return veryHardMmr;
  if (skill === "auto") return Number.isFinite(playersMmr) ? clampAdaptive(playersMmr) : hardMmr;
  return playersMmr;
}

// PhoebeMMRSpawning's row for an MMR: phoebe.mmr.1 up to 699, then one per 100, phoebe.mmr.17 from 2200.
export const bracketName = (mmr) => `phoebe.mmr.${Math.min(17, Math.max(1, Math.floor(mmr / 100) - 5))}`;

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
// assigned before a restart, or by a backend from before) the player's own rating, so E is 0.5. k: the most it moves.
export function mmrChange({ rating, matchMmr = null, place, teams, kills = 0, k = mmrK }) {
  const placement = (teams - Math.min(place, teams)) / Math.max(1, teams - 1);
  const score = 0.75 * placement + 0.25 * Math.min(Math.max(kills, 0), 10) / 10;
  const field = Number.isFinite(matchMmr) ? matchMmr : rating;
  const expected = 1 / (1 + 10 ** ((field - rating) / 400));
  return Math.round(k * (score - expected));
}
