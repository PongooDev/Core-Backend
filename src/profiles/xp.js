import { currentBuild, isOnTheServer } from "../builds/context.js";
import { itemIds } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { boostBalance, boostTemplate, levelRest, restBalance, restTemplate, spendBoost, spendRest, xpBonus } from "./boosts.js";
import { totalSkillPointsEarned } from "./homebase.js";
import { findItem } from "./items.js";
import { grant } from "./progress.js";

// Account levels (Balance/DataTables/XPAccountLevels): the total XP each level needs and the multiplier the UI shows
// XP through (1,000,000 XP between early levels shows as 250).
const levels = perBuild((read) => read("accountlevels", []));
export const maxLevel = () => (levels().length ? levels()[levels().length - 1].level : 1);
const levelData = (level) => levels().find((entry) => entry.level === level);

// 2.2 (CL-3841827): "The Commander XP curve has been inflated to make way for front-end crafting... Commander XP will
// appear larger than it did previously, but the amount of Commander XP you have earned toward your next level has been
// preserved, and the time it takes to level up remains unchanged", and "Increased players' current Daily Bonus XP and
// current Boost XP reserves to match the new Commander XP scale." 2.2's XPAccountLevels rows hold each level's own XP,
// 10,000,000 past level 1 (2.1's held the running total, 1,000,000 a level: 3,090,000,000 by level 310 would not fit
// the row's int32 Xp), and its RestXPCap, RestXPRechargeRate, BoostXPPerConsumable and Quota:RestXP are ten times 2.1's;
// its DefaultGameData's ScoreToXPLinearRate is 4.106437, 2.1's 0.410644. So from 2.2 a match's XP is ten times as much,
// and an account's XP into its level, rest XP and boost XP are ten times what they are on 2.1 and earlier.
// 2.3 (CL-3847564), 2.4 (CL-3858292), 2.4.2 (CL-3870737) and 2.5 (CL-3889387) keep 2.2's scale: their XPAccountLevels,
// rest XP rows and ScoreToXPLinearRate are 2.2's. So do 3.0 (CL-3901517), whose XPAccountLevels are 2.5's, 3.1 (CL-3915963), whose are 3.0's, 3.2 (CL-3935073), whose are 3.1's, 3.3 (CL-3942182), whose are 3.2's, and 3.5.1 (CL-4000805), whose are 3.3's.
const inflatedXpBuild = 3841827;
const inflatedXp = () => Number(currentBuild()) >= inflatedXpBuild;
export const commanderXpScale = () => (inflatedXp() ? 10 : 1);

// profile0's xp stat is the XP earned into the current level, not the total: the client's account info (sub_667B60,
// FFortPublicAccountInfo) shows LevelXp = display(level, xp) against LevelXpForLevel = display(level,
// TotalXp(level + 1) - TotalXp(level)), and the XP bar fills by their ratio. From 2.2 a row's XP is the level's own.
export const levelStartXp = (level) => (inflatedXp()
  ? levels().filter((entry) => entry.level <= level).reduce((sum, entry) => sum + entry.xp, 0)
  : levelData(level)?.xp ?? 0);
export const xpForLevel = (level) => (level < maxLevel()
  ? levelData(level + 1).xp - (inflatedXp() ? 0 : levelData(level).xp) : 0);

// Accounts are shared by every build, so profile0 keeps the scale its Commander XP is in (profile.coreXpScale, Core's,
// never sent; 1 for a profile that has none, made before 2.2), and a build of the other scale converts it once, as
// Epic's servers did when 2.2 came out: the XP into the level, the rest XP left (its cap and refill rate the level row's
// on that build) and the boost XP, each times the ratio. Only a request naming its build switches it (the admin panel's
// read the profile as it is, as does the server's own work reading some build's data, builds/context.js onTheServer).
export const profileXpScale = (profile) => profile.coreXpScale ?? 1;
const namesBuild = () => !isOnTheServer() && Number.isInteger(Number(currentBuild()));
export const xpScaleNeedsSwitch = (profile) => namesBuild() && profileXpScale(profile) !== commanderXpScale();

export function switchXpScale(session) {
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  if (!xpScaleNeedsSwitch(profile)) return;
  const ratio = commanderXpScale() / profileXpScale(profile);
  const scaled = (value) => Math.round((value ?? 0) * ratio);
  const { level = 1, xp = 0 } = profile.stats.attributes;
  if (xp) tracker.setStat("xp", scaled(xp));
  const restId = findItem(profile, restTemplate);
  if (restId) {
    levelRest(session, level);
    const rest = profile.items[restId].attributes;
    tracker.setItemAttribute(restId, "current_value", Math.min(scaled(rest.current_value), rest.max_quota ?? Infinity));
  }
  const boostId = findItem(profile, boostTemplate);
  if (boostId) tracker.setQuantity(boostId, Math.max(1, scaled(profile.items[boostId].quantity)));
  profile.coreXpScale = commanderXpScale();
}

// Moves the account up through every level its xp fills, granting each new level's rewards, and keeps the rest of
// the xp in the level reached. A maxed account keeps none. Returns the levels gained.
export function settleLevel(session) {
  const tracker = session.profile("profile0");
  const stats = tracker.profile.stats.attributes;
  let level = stats.level ?? 1;
  let xp = Math.max(0, stats.xp ?? 0);
  const gained = [];
  while (level < maxLevel() && xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
    gained.push(level);
    for (const { asset, templateId: rewardId, quantity } of levelData(level).rewards) {
      const templateId = rewardId ?? rewardTemplate(asset);
      if (templateId) grant(session, templateId, quantity, { packSource: "LevelUp" });
    }
  }
  if (level >= maxLevel()) xp = 0;
  if (xp !== stats.xp) tracker.setStat("xp", xp);
  if (gained.length) tracker.setStat("level", level);
  return gained;
}

// Level-up rewards name assets ("HomebasePoints"); items are keyed "Type:name". 6.30's (CL-4573096, Balance/DataTables/
// AccountLevels, FortLevelUpDataV2) name their template ids ("Stat:fortitude", "Schematic:sid_...", "HomebaseNode:..."),
// granted as they are.
const rewardTemplate = (asset) => itemIds().find((id) => id.split(":")[1] === asset.toLowerCase());

// Match score to account XP: the build's UFortGameData ScoreToXPLinearRate up to LinearEnd score (Balance/DefaultGameData,
// from 10.10 DefaultGameDataSTW; gamedata xprates.json). Nothing in the client converts score to XP, so Epic's servers
// did; past LinearEnd Core keeps the linear rate (inferred). Cert's rate is 0.612901, 1.7.2's (CL-3700114) 0.410644,
// and from 2.2 (CL-3841827) 4.106437, ten times 2.1's as the XP curve is; 11.40's and 11.50's still are. The overlays
// between those builds weren't each read from their paks (most need a key): 1.8 to 2.1 carry 1.7.2's, 2.2 to 11.50
// 2.2's. 1.2 (CL-3541083) keeps Cert's, unread.
const xpRates = perBuild((read) => read("xprates", {}));
// Cert's, for a data folder without the file.
const certScoreToXpRate = 0.612901;
export const scoreToXpRate = () => xpRates().scoreToXpLinearRate ?? certScoreToXpRate;

// XP conning: Commander XP earned in a zone far below the player (UGameData XPConningTable, LowXpConningValue,
// VeryLowXpConningValue, NoXpConningValue and their messages; gamedata xpconning.json, from the builds whose paks were
// read: 1.7.2's ConningTables, 11.40's and 11.50's AccountLevelConning; every other build's is {} and earns full XP).
// The client only shows it: UFortGlobalUIContext::GetConningXpModifierMessage (1.7.2 0x2D48400) takes
// r = GetConningDifficultyXpModifier(SP, ContentDifficulty) / GetConningDifficultyXpModifier(SP, SP) and says "No
// Commander XP will be earned" below NoXpConningValue (0.39), "slower" below VeryLow (0.99), "normal" below Low (1.3) and
// "faster" above it. Nothing in the client scales XP by it, so Epic's servers did when they turned score into XP. 🟡 Core
// pays the score's XP times r, and none below NoXpConningValue, as the message promises.
// - ConningTables (1.x): rows named by the player's total skill points (UHomeBaseContext::GetTotalSkillPointsEarned),
//   time ContentDifficulty - SP. The zone's ContentDifficulty in skill points is ConningSPBuckets' YellowMedian at the
//   difficulty row's Difficulty (🟡 inferred: the mission tile's colour picks its bucket there from the same SP, and with
//   it r falls below 0.39 where the tile turns grey, e.g. Theater_Start_Zone1 from 37 SP, Theater_Normal_Zone1 near 193).
// - AccountLevelConning (11.40, 11.50): rows named by account level, time the difficulty row's Difficulty (what the
//   mission details' colour, StyleLibrary "Get Conning Color From Difficulty Value", reads it at); its time 0 holds the
//   level's value at its par difficulty (AccountLevelConningColor YellowMedian), so r is the value at the zone over the
//   one at 0. The native function still subtracts the row from the time, which this table doesn't fit; no UI calls it.
const conning = perBuild((read) => read("xpconning", {}));

// FRichCurve/FSimpleCurve Eval of a linear curve with constant extrapolation (every conning curve's).
function evalCurve(keys, time) {
  if (time <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [endTime, endValue] = keys[i];
    if (time > endTime) continue;
    const [startTime, startValue] = keys[i - 1];
    return startValue + (endValue - startValue) * (time - startTime) / (endTime - startTime);
  }
  return keys[keys.length - 1][1];
}

// GetConningDifficultyXpModifier's row lookup: the row named by the value, else the two rows around it, interpolated by
// it; past the last row, the last row.
function evalRows(rows, rowValue, time) {
  if (rows[rowValue]) return evalCurve(rows[rowValue], time);
  const names = Object.keys(rows).map(Number).sort((a, b) => a - b);
  const below = names.filter((name) => name < rowValue);
  const above = names.find((name) => name > rowValue);
  const low = below.length ? below[below.length - 1] : names[0];
  if (above === undefined) return evalCurve(rows[low], time);
  const lowValue = evalCurve(rows[low], time);
  return lowValue + (evalCurve(rows[above], time) - lowValue) * (rowValue - low) / (above - low);
}

// UFortGlobalUIContext::GetConningDifficultyXpModifier (1.7.2 0x2D47220, 11.31 0x7FF6BCBD91B0).
function conningDifficultyXpModifier(rows, totalSkillPoints, contentDifficulty) {
  const skillPoints = Math.min(Math.max(totalSkillPoints, 0), 1000000);
  return evalRows(rows, skillPoints, Math.min(Math.max(contentDifficulty - skillPoints, -9999), 9999));
}

// The share of a zone's Commander XP the player earns at the difficulty row's Difficulty (1 with no conning data or
// no difficulty).
export function xpConningRate(session, difficulty) {
  const data = conning();
  if (!data.rows || !Number.isFinite(difficulty)) return 1;
  const profile = session.profile("profile0").profile;
  let rate;
  if (data.table === "AccountLevelConning") {
    const level = profile.stats.attributes.level ?? 1;
    const par = evalRows(data.rows, level, 0);
    rate = par > 0 ? evalRows(data.rows, level, difficulty) / par : 1;
  } else {
    const skillPoints = totalSkillPointsEarned(profile, data.skillPointItem);
    const par = conningDifficultyXpModifier(data.rows, skillPoints, skillPoints);
    const contentDifficulty = evalCurve(data.parSkillPoints, difficulty);
    rate = par > 0 ? conningDifficultyXpModifier(data.rows, skillPoints, contentDifficulty) / par : 1;
  }
  return rate < data.noXpConningValue ? 0 : rate;
}

export const noXpEarned = { baseXPEarned: 0, bonusXPEarned: 0, boostXPEarned: 0, boostXPMissed: 0, restXPEarned: 0, groupBoostXPEarned: 0 };

// Adds score as XP to the account (profile0 stats level and xp) and grants each new level's rewards; difficulty (the
// played mission's difficulty row Difficulty) conns it (xpConningRate). On top of the base XP (the parts FFortEarnScoreNotification reports, Core's rule with the client's rates):
// a critical match adds CriticalMatch_XpBonusPercent; rest XP adds up to Rest_XpBonusPercent of it from the RestXP
// quota; boost XP adds up to PersonalBoost_XpBonusPercent of it from Token:xpboost, and boostXPMissed is the part
// there was no boost for. Group boost isn't given. Returns those parts, xpEarned (their total) and levels gained.
export function earnScore(session, score, { criticalMatch = false, now = new Date(), difficulty } = {}) {
  const tracker = session.profile("profile0");
  const stats = tracker.profile.stats.attributes;
  const base = Math.max(0, Math.round(score * scoreToXpRate() * xpConningRate(session, difficulty)));
  if (!base) return { ...noXpEarned, xpEarned: 0, levels: [] };

  const bonus = criticalMatch ? Math.round(base * xpBonus.criticalMatch) : 0;
  const rest = Math.min(restBalance(session, now), Math.round(base * xpBonus.rest));
  const boostWanted = Math.round(base * xpBonus.personalBoost);
  const boost = Math.min(boostBalance(session), boostWanted);
  spendRest(session, rest, now);
  spendBoost(session, boost);
  const xpEarned = base + bonus + rest + boost;

  tracker.setStat("xp", (stats.xp ?? 0) + xpEarned);
  const gained = settleLevel(session);
  if (gained.length) levelRest(session, gained[gained.length - 1], now);
  return {
    baseXPEarned: base, bonusXPEarned: bonus, boostXPEarned: boost, boostXPMissed: boostWanted - boost,
    restXPEarned: rest, groupBoostXPEarned: 0, xpEarned, levels: gained
  };
}
