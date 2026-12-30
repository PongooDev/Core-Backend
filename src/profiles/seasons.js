import crypto from "node:crypto";
import { currentBuild, inBuild, isOnTheServer } from "../builds/context.js";
import { certBuild } from "../builds/detect.js";
import { athenaBattlePassDailyIds, athenaChallengeBundles, athenaChallengeSchedules, athenaSeason, athenaSeasonOf, getAthenaQuest, heldItemsOf, isHeldCountedItem, isObjectiveItem, isRewardGraphKey,
  seasonDailyIds, seasonLevels } from "../gamedata/athena.js";
import { bannerTemplateId } from "../gamedata/banners.js";
import { getItem } from "../gamedata/items.js";
import { dataBuilds } from "../gamedata/read.js";
import { isForeignTemplate } from "../gamedata/templates.js";
import { log } from "../log.js";
import { findItem } from "./items.js";
import { battlePassGiftBox, giveGiftBox } from "./giftboxes.js";
import { grant } from "./progress.js";
import { grantVariantToken } from "./variants.js";
import { passFulfillmentId, seasonFreeToken } from "../battlepass/season2.js";
import { changesBetween, withChanges } from "../battlepass/rewards.js";

// Battle Royale's seasons (Core-Backend #145). 1.8 to 1.10 are Season 1; 1.11 (CL-3807424) is Season 2, which starts every
// player again at level 1 with a Battle Pass, as Epic's did when Season 1 ended on 13 December 2017. 2.1 (CL-3825894, 10
// January 2018) is still Season 2: its AthenaSeason2 is 1.11's, so the two share one Season 2 level and Battle Pass, and
// so does 2.2 (CL-3841827, 18 January 2018), whose AthenaSeason2 only adds the Season 3 head start to tier 2, and 2.3
// (CL-3847564, 25 January 2018), 2.4 (CL-3858292, 31 January 2018), 2.4.2 (CL-3870737, 8 February 2018) and 2.5
// (CL-3889387, 13 February 2018), whose AthenaSeason2 is 2.2's (2.5's AthenaSeason3, a copy of it ahead of Season 3,
// isn't its season: tools/extractor). 3.0 (CL-3901517, 21 February 2018) is Season 3, AthenaSeason3 with its own XP
// table (Athena_Season3_XP) and Battle Pass (100 tiers, Athena_Season3_BP), so it puts Season 2 aside as 1.11 put Season
// 1; its pass's challenges are weekly bundles (profiles/challenges.js).
//
// 1.11's athena profile stats (the client's UFortMcpProfileAthena reads them by name: season_num, level, xp,
// accountLevel, book_level, book_xp, book_purchased, season_match_boost, season_friend_match_boost, lifetime_wins):
// - season_num, the season the stats are for. The calendar's client-events state names the season too
//   (FFortClientEventsState SeasonNumber and SeasonTemplateId, services/fortnite/calendar.js);
// - level and xp, the season level and the XP into it, against the season's own XP table (AthenaSeason2's SeasonXpCurve,
//   Athena_Season2_XP) up to its NumSeasonLevels, 100;
// - book_level and book_xp, the Battle Pass tier (from 1) and the Battle Stars into it (BookXpCurve, Athena_Season2_BP:
//   10 a tier) up to NumBookLevels, 70; book_purchased, whether the player bought the Battle Pass
//   (UFortMcpProfileAthena::HasPurchasedSeasonBook, USeasonPassScreenBase::OwnsSeasonPass);
// - season_match_boost and season_friend_match_boost, the percent XP boosts the Battle Pass gives (its
//   AthenaSeasonXpBoost and AthenaSeasonFriendXpBoost tokens, shown as "{Percent}% {BonusName}");
// - past_seasons, Epic's record of the seasons before: [{seasonNumber, numWins, numHighBracket, numLowBracket, seasonXp,
//   seasonLevel, bookXp, bookLevel, purchasedVIP}].
//
// Accounts are shared by every build, so a profile holds the season of the build that last opened it: a build of another
// season puts the season's stats aside (profile.coreSeasons, Core's, never sent) and takes up its own, so Season 1's
// level is still there for 1.8 to 1.10, and Season 2's for 1.11. A match's XP goes to the season of the match's build
// (takeUpSeason), whichever lobby opened the profile last.
//
// Season 1's profile has no season_num, past_seasons or Battle Pass stats, as before Season 2 (Core-Backend #152). 1.10
// already reads season_num, and its season getters (sub_441460: the stat, 0 when missing, against the client-events
// state's SeasonNumber) give level 1 and no XP when the two differ. 1.10's calendar names no season (SeasonNumber 0), so
// a season_num of 1 hid Season 1's level: "Season 1, LEVEL 1, 0 / 100".

const firstSeason = 1;
export const seasonNumber = () => athenaSeason()?.seasonNumber ?? firstSeason;
export const seasonTemplateId = () => `AthenaSeason:athenaseason${seasonNumber()}`;

// The stats each season keeps of its own.
// From Season 11 (11.00) the season also has rested XP and the XP past the last level: 11.00's UFortMcpProfileAthena
// GetSeasonRestedXp and GetSeasonOverflowXp read the stats its exe names rested_xp and xp_overflow (🟡 which name each
// getter reads is Core's pairing; both start at 0).
const firstRestedSeason = 11;
const seasonStats = (season) => (season > firstSeason
  ? ["level", "xp", "book_level", "book_xp", "book_purchased", "season_match_boost", "season_friend_match_boost",
    ...(season >= firstRestedSeason ? ["rested_xp", "xp_overflow"] : [])]
  : ["level", "xp"]);
const freshStats = (season) => (season > firstSeason
  ? { level: 1, xp: 0, book_level: 1, book_xp: 0, book_purchased: false, season_match_boost: 0, season_friend_match_boost: 0,
    ...(season >= firstRestedSeason ? { rested_xp: 0, xp_overflow: 0 } : {}) }
  : { level: 1, xp: 0 });
// What a Season 1 profile doesn't hold: the stats only later seasons have (their values wait in profile.coreSeasons).
const laterSeasonStats = ["season_num", "past_seasons", "lifetime_wins",
  ...seasonStats(firstRestedSeason).filter((name) => !seasonStats(firstSeason).includes(name))];
const strayStats = (profile) => (profileSeason(profile) === firstSeason
  ? laterSeasonStats.filter((name) => Object.hasOwn(profile.stats.attributes, name)) : []);

export const profileSeason = (profile) => profile.stats.attributes.season_num ?? firstSeason;
// Only a Battle Royale client or gameserver's request (one naming a build with an athena profile, 1.8 on) switches the
// season: the admin panel's and CoreV2's match reports name none, and read the profile in its own season
// (inProfileSeason). Nor does work on the server's side (builds/context.js onTheServer) that reads some build's data for
// an account whose client isn't asking: a redeem code's or prize's cosmetic, read in the newest build that has it, moved
// a Season 1 profile to Season 6 that way.
const firstAthenaBuild = 3724489;
export const namesAthenaBuild = () => !isOnTheServer() && Number(currentBuild()) >= firstAthenaBuild;
export const seasonNeedsSwitch = (profile) => (namesAthenaBuild() && profileSeason(profile) !== seasonNumber())
  || strayStats(profile).length > 0 || seasonItemsOutOfPlace(profile);

// The newest data build of a season, for work on a profile outside a request of its build: Season 1's is Cert's (whose
// athena data is 1.8's, what such work always read).
export function buildOfSeason(season) {
  if (season === firstSeason) return certBuild;
  const builds = dataBuilds.filter((build) => (athenaSeasonOf(build)?.seasonNumber ?? firstSeason) === season);
  return builds.length ? builds.reduce((newest, build) => (Number(build) > Number(newest) ? build : newest)) : certBuild;
}

// fn run with the game data of the profile's season, when the request names no build of its own.
export const inProfileSeason = (profile, fn) => (namesAthenaBuild() ? fn() : inBuild(buildOfSeason(profileSeason(profile)), fn));

// A season's XP table (Season 1's AthenaGameData SeasonXpLevelsTable, the committed gamedata/athena.json being 1.8's; a
// later season's SeasonXpCurve), for the total XP of the season's record.
function totalXp(season, { level = 1, xp = 0 }) {
  const levels = inBuild(buildOfSeason(season), seasonLevels) ?? [];
  return (levels.find((entry) => entry.level === level)?.xpTotal ?? 0) + xp;
}

// The account's recorded wins and placements by season (stats/store.js seasonRecords).
const noRecord = { numWins: 0, numHighBracket: 0, numLowBracket: 0 };
const seasonRecordsOf = (profile, settings) => settings?.seasonRecords?.(profile.accountId) ?? {};

// Epic's past_seasons entry for a season set aside, with that season's own wins and placements.
function pastSeason(season, stats, { numWins, numHighBracket, numLowBracket } = noRecord) {
  return {
    seasonNumber: season,
    numWins,
    numHighBracket,
    numLowBracket,
    seasonXp: stats.seasonXp ?? 0,
    seasonLevel: stats.level ?? 1,
    bookXp: stats.book_xp ?? 0,
    bookLevel: stats.book_level ?? 1,
    purchasedVIP: stats.book_purchased === true
  };
}

// The levels of the seasons before the profile's: accountLevel is the level over every season, as Epic's was (its
// "accountLevel" counted every season's levels), so in Season 1 it is the level.
export const accountLevelOf = (profile, level) => level
  + (profile.stats.attributes.past_seasons ?? []).reduce((sum, past) => sum + (past.seasonLevel ?? 0), 0);

// Puts the profile's season aside and takes up the requesting build's.
export function switchSeason(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const { attributes } = profile.stats;
  const from = profileSeason(profile);
  const to = namesAthenaBuild() ? seasonNumber() : from;
  settleCarriedTokens(session);
  if (from === to) {
    settleStrayStats(session);
    settleSeasonItems(session);
    return;
  }
  retireSeasonTokens(session, from);
  retireSeasonDailies(session, from);
  const kept = profile.coreSeasons ?? {};
  const aside = Object.fromEntries(seasonStats(from).map((name) => [name, attributes[name] ?? freshStats(from)[name]]));
  aside.seasonXp = totalXp(from, aside);
  kept[from] = aside;
  profile.coreSeasons = kept;

  const taken = { ...freshStats(to), ...(kept[to] ?? {}) };
  for (const name of seasonStats(to)) {
    if (attributes[name] !== taken[name]) tracker.setStat(name, taken[name]);
  }
  if (to > firstSeason) {
    // A season without rested XP (10.40 after 11.00) doesn't keep 11.00's stats; they wait in coreSeasons.
    for (const name of seasonStats(from)) if (!seasonStats(to).includes(name) && Object.hasOwn(attributes, name)) tracker.removeStat(name);
    tracker.setStat("season_num", to);
    // The seasons before this one that were played (a record with any progress).
    const records = seasonRecordsOf(profile, session.settings);
    const past = Object.entries(kept).map(([season, stats]) => [Number(season), stats])
      .filter(([season, stats]) => season < to && ((stats.level ?? 1) > 1 || (stats.xp ?? 0) > 0 || stats.book_purchased
        || (stats.book_level ?? 1) > 1))
      .sort(([a], [b]) => a - b)
      .map(([season, stats]) => pastSeason(season, stats, records[season]));
    if (past.length || attributes.past_seasons) tracker.setStat("past_seasons", past);
  } else {
    for (const name of laterSeasonStats) if (Object.hasOwn(attributes, name)) tracker.removeStat(name);
  }
  const accountLevel = accountLevelOf(profile, taken.level);
  if (attributes.accountLevel !== accountLevel) tracker.setStat("accountLevel", accountLevel);
  log("Battle Royale", `${session.accountId} moved from Season ${from} to Season ${to}: season level ${taken.level}`
    + (to > firstSeason ? `, Battle Pass tier ${taken.book_level}${taken.book_purchased ? " (bought)" : ""}` : ""));
  settleSeasonItems(session);
}

// lifetime_wins, the wins of every season, and past_seasons' wins and placements, as the stats have them now: a win is
// recorded after its match's profile changes (services/fortnite/battleroyale.js), and the profiles saved before the stats
// kept seasons have every season's wins as the career's. Season 1's builds have neither stat (laterSeasonStats).
function currentWinStats(profile, settings) {
  const { attributes } = profile.stats;
  if (!settings?.seasonRecords || !namesAthenaBuild() || profileSeason(profile) === firstSeason) return {};
  const records = seasonRecordsOf(profile, settings);
  const changed = {};
  const wins = Object.values(records).reduce((sum, { numWins }) => sum + numWins, 0);
  if (attributes.lifetime_wins !== wins) changed.lifetime_wins = wins;
  const past = attributes.past_seasons ?? [];
  const next = past.map((entry) => ({ ...entry, ...(records[entry.seasonNumber] ?? noRecord) }));
  if (JSON.stringify(next) !== JSON.stringify(past)) changed.past_seasons = next;
  return changed;
}
export const winStatsNeedSettling = (profile, settings) => Object.keys(currentWinStats(profile, settings)).length > 0;
export function settleWinStats(session) {
  const tracker = session.profile("athena");
  for (const [name, value] of Object.entries(currentWinStats(tracker.profile, session.settings))) tracker.setStat(name, value);
}

// A new season's first login retires the last season's challenges, as Epic's did: once Season 4 began (4.0, CL-4039451)
// the athena profile held Season 4's challenge bundle schedules, bundles and their quests, and no longer Season 3's (the
// weeklies, the tier challenges); once Season 3 began, Season 2's Battle Pass challenges (the pass's
// Quest:athena_battlepass_questtrigger and the Battle Pass dailies it brought) went. What stays is the account's: the
// locker, the level and XP (the season's stats are put aside as before), the daily challenges
// (EFortQuestType::AthenaDailyQuest) and the event challenges, which no season's pass gives, tokens, and what the
// challenges already gave (their XP, Battle Stars and cosmetics).
//
// A season's challenges are what its data gives (buildOfSeason): the ChallengeBundleSchedules its tier rewards name
// (AthenaSeason3's Season3_Challenge_Schedule, _Tier_2_ and _Tier_100_; AthenaSeason4's Season4_Challenge_Schedule,
// _StarterChallenge_ and _ProgressiveB_; AthenaSeason5's Season5_Paid_Schedule, _ProgressiveA_ and _ProgressiveB_, and
// Season5_Free_Schedule, which it gives everyone), the bundles those schedules hold, and the quests that come without a bundle
// from its tier rewards and its bundles' rewards (Season 2's trigger and its pack and dailies, Season 4's hidden
// Quest_BR_S4_Cumulative_Quest<n>). A schedule is its season's by its id, a bundle by its schedule
// (challenge_bundle_schedule_id) or else its id, a bundle's quest by its bundle (challenge_bundle_id): Seasons 3 and 4
// share many bundle quests (Quest_BR_Eliminate...), so a quest's id doesn't tell. A quest without a bundle whose id more
// than one season gives stays where it is.
//
// Accounts are shared by every build, so retired items aren't deleted as Epic's were: they wait in
// profile.coreSeasonItems (Core's, never sent: {<season>: {<item id>: item}}) and come back as they were, progress and
// all, the next time a build of their season takes the profile up. Playing 3.6 after 4.0 shows Season 3's challenges
// again and puts Season 4's aside, and 4.0 swaps them back. A player who stays on one season keeps everything.
// From Season 5 a season's own definition leaves some of its schedules out of what its end takes (Drift's and
// Ragnarok's): those aren't retired (keptPast below, Core-Backend #334).
const typeOfTemplate = (templateId) => String(templateId).split(":")[0].toLowerCase();
const idOfTemplate = (templateId) => String(templateId).split(":")[1]?.toLowerCase();

// The seasons after Season 1 that some build's data has.
let knownLaterSeasons;
const laterSeasons = () => (knownLaterSeasons ??= [...new Set(dataBuilds.map((build) => athenaSeasonOf(build)?.seasonNumber)
  .filter((season) => season > firstSeason))].sort((a, b) => a - b));

const isEarlierSeasons = (season, scheduleId) => laterSeasons().some((earlier) => earlier < season && seasonChallenges(earlier).schedules.has(scheduleId.toLowerCase()));

// A season's challenges by its data: {schedules, bundles, quests (those that come without a bundle)}, lower-cased ids.
const seasonChallengeCache = new Map();
function seasonChallenges(season) {
  if (!seasonChallengeCache.has(season)) {
    seasonChallengeCache.set(season, inBuild(buildOfSeason(season), () => {
      const pass = athenaSeason();
      const found = { schedules: new Set(), bundles: new Set(), quests: new Set() };
      if (pass?.seasonNumber !== season) return found;
      // From 5.0 (Season 5) also what the season gives everyone (SeasonGrantsToEveryone: Season5_Free_Schedule, the free
      // weekly challenges) and what it takes back at its end (TokensToRemoveAtSeasonEnd: its free and paid schedules).
      // From 5.10 its event schedules too (Schedule_Birthday2018_BR, given while its event flag runs: profiles/athena.js).
      // Later seasons' files keep them (Season 11's still have Season9_Fortbyte_Schedule, which AthenaSeason9 takes back at
      // its end): an event schedule is the first season's whose data has it.
      const schedules = athenaChallengeSchedules() ?? {};
      const rewards = [...(pass.seasonRewards ?? []), ...(pass.bookFreeRewards ?? []), ...(pass.bookPaidRewards ?? []), { rewards: pass.grantsToEveryone },
        ...(pass.midSeasonUpdates ?? []).map(({ grants }) => ({ rewards: grants }))]
        .flatMap((entry) => entry.rewards ?? []).map(({ templateId }) => templateId).concat(pass.removedAtSeasonEnd ?? [])
        .concat(Object.keys(schedules).filter((id) => schedules[id].eventName && !isEarlierSeasons(season, id)).map((id) => `ChallengeBundleSchedule:${id}`));
      const bundles = athenaChallengeBundles() ?? {};
      const follow = (templateIds) => {
        for (const id of templateIds.filter((templateId) => typeOfTemplate(templateId) === "quest").map(idOfTemplate)) {
          if (found.quests.has(id) || !getAthenaQuest(id)) continue;
          found.quests.add(id);
          follow((getAthenaQuest(id).rewards ?? []).map(({ templateId }) => templateId));
        }
      };
      follow(rewards);
      // The Battle Pass dailies Season 2's trigger brings (athenaBattlePassQuestInfo's pack).
      if (found.quests.size) for (const id of athenaBattlePassDailyIds()) found.quests.add(id.toLowerCase());
      // 11.20's daily challenges are Season 11's own (profiles/athena.js dailyPool).
      for (const id of seasonDailyIds()) found.quests.add(id.toLowerCase());
      for (const id of rewards.filter((templateId) => typeOfTemplate(templateId) === "challengebundleschedule").map(idOfTemplate)) {
        if (!schedules[id]) continue;
        found.schedules.add(id);
        for (const { bundle } of schedules[id].bundles) found.bundles.add(bundle.toLowerCase());
      }
      for (const bundle of found.bundles) {
        for (const { quest } of bundles[bundle]?.quests ?? []) follow((getAthenaQuest(quest)?.rewards ?? []).map(({ templateId }) => templateId));
        follow((bundles[bundle]?.completionRewards ?? []).map(({ templateId }) => templateId));
      }
      return found;
    }));
  }
  return seasonChallengeCache.get(season);
}

// The item a challenge item hangs from, as far as items holds them: a quest's bundle, a bundle's schedule.
const challengeKinds = { challengebundleschedule: "schedules", challengebundle: "bundles", quest: "quests" };
function challengeRoot(items, item, seen = new Set()) {
  const type = typeOfTemplate(item?.templateId);
  const linked = type === "challengebundle" ? item.attributes?.challenge_bundle_schedule_id
    : type === "quest" ? item.attributes?.challenge_bundle_id : null;
  return linked && items[linked] && !seen.has(linked) ? challengeRoot(items, items[linked], seen.add(linked)) : item;
}

// The season an athena item's challenge belongs to, or null for one no season's pass gives (or more than one's).
export function itemSeason(profile, item) {
  if (!item || !challengeKinds[typeOfTemplate(item.templateId)]) return null;
  const root = challengeRoot(profile.items, item);
  const kind = challengeKinds[typeOfTemplate(root?.templateId)];
  if (!kind) return null;
  const id = idOfTemplate(root.templateId);
  const seasons = laterSeasons().filter((season) => seasonChallenges(season)[kind].has(id));
  return seasons.length === 1 ? seasons[0] : null;
}

// The challenges that outlast their season (Core-Backend #334). A season takes back what its definition names
// (UAthenaSeasonItemDefinition's TokensToRemoveAtSeasonEnd) and nothing else. In 6.01's and 6.02's files (CL-4424678,
// CL-4461277), which still hold AthenaSeason3 to 5:
// - AthenaSeason5 gives Season5_ProgressiveA_Schedule ("Drift Challenges", "Earn additional styles for Drift.", a
//   hidden reward of tier 1's Battle Pass rewards) and Season5_ProgressiveB_Schedule ("Ragnarok Challenges", tier 100's),
//   and takes back Season5_Free_Schedule and Season5_Paid_Schedule (the weeks and the Road Trip), its tokens and the
//   Road Trip's hidden quests, not those two. Both are CleanUpOnBundleCompletion (profiles/challenges.js): they go
//   once their bundle is done, not with the season. Their bundles (QuestBundle_S5_ProgressiveA and B), the ten
//   challenges (Quest_BR_S5_Gain_SeasonXP_ProgressiveA/B_01 to _05, HasGainedAthenaSeasonXp), the stages' tokens and
//   the two harvesting tools are all still there. So a Season 5 pass owner who hadn't finished Drift's or Ragnarok's
//   styles kept the challenges in Season 6, as they stood.
// - AthenaSeason4 takes back every schedule it gives: Season4_Challenge_Schedule (the weeks, Carbide's
//   QuestBundle_S4_ProgressiveA and the Blockbuster bundle), Season4_StarterChallenge_Schedule and
//   Season4_ProgressiveB_Schedule (Omega's). AthenaSeason3 names its three too. Nothing of theirs stays.
// The extractor writes such a schedule into the later build's challengeSchedules with keptPastSeason, the season that
// gave it, and its bundles with it. Core keeps a season's challenges aside while another season has the profile
// (settleSeasonItems), so on a build whose data names a schedule so, that schedule, its bundles and their quests aren't
// another season's: they stay in the profile, and the ones put aside before come back as they were, progress and all.
// Their XP challenges then count Season 6's XP from where they stood (profiles/athena.js gainedXpObjectives), a stage
// done stays done, and the bundle's reward comes once, when its count is reached (profiles/challenges.js). Nobody is
// given one anew: only Season 5's tiers give them, on a Season 5 build.
// 🟡 That the XP of a later season counts on from the progress held is Core's: the files show the challenges stay and
// name the same objective as in Season 5 (HasGainedAthenaSeasonXp), which Core counts by the XP gained while the
// challenge is open (Core-Backend #307); the counting itself was Epic's service's.
// Only a build whose data has it: 6.00's overlay (CL-4402180, and CL-4395664 on it) was made before the extractor
// kept these and its paks aren't at hand, so there Season 5's stay aside as before (🟡 until it is extracted again).
// A request that names no build reads the profile in its season's newest data (inProfileSeason) and so leaves a kept
// schedule where it is, but only a build's own request brings one back, so a 6.00 player's doesn't go back and forth.
const keptPast = (profile, schedules, root, season) => {
  if (!root || !(season < profileSeason(profile))) return false;
  const id = idOfTemplate(root.templateId);
  const type = typeOfTemplate(root.templateId);
  if (type === "challengebundleschedule") return schedules[id]?.keptPastSeason === season;
  return type === "challengebundle" && Object.values(schedules)
    .some((schedule) => schedule.keptPastSeason === season && (schedule.bundles ?? []).some(({ bundle }) => bundle.toLowerCase() === id));
};
const keepsAny = (schedules) => Object.values(schedules).some((schedule) => Number.isInteger(schedule.keptPastSeason));
// The schedules the profile is read with: the requesting build's, or its season's newest data's (as inProfileSeason,
// found once a season) for a request that names none.
const seasonSchedules = new Map();
function schedulesInUse(profile) {
  if (namesAthenaBuild()) return athenaChallengeSchedules() ?? {};
  const season = profileSeason(profile);
  if (!seasonSchedules.has(season)) seasonSchedules.set(season, inBuild(buildOfSeason(season), () => athenaChallengeSchedules() ?? {}));
  return seasonSchedules.get(season);
}

// The profile's items of other seasons' challenges, as [itemId, season]: not the ones its season's data keeps.
function otherSeasonItems(profile) {
  const others = Object.entries(profile.items).map(([id, item]) => [id, itemSeason(profile, item)])
    .filter(([, season]) => season !== null && season !== profileSeason(profile));
  if (!others.length) return others;
  const schedules = schedulesInUse(profile);
  if (!keepsAny(schedules)) return others;
  return others.filter(([id, season]) => !keptPast(profile, schedules, challengeRoot(profile.items, profile.items[id]), season));
}
// The kept schedules' items waiting with their season, as [season, itemId], for the requesting build to bring back.
function keptWaitingItems(profile) {
  if (!namesAthenaBuild() || !profile.coreSeasonItems) return [];
  const schedules = athenaChallengeSchedules() ?? {};
  if (!keepsAny(schedules)) return [];
  return Object.entries(profile.coreSeasonItems).flatMap(([of, aside]) => Object.keys(aside)
    .filter((id) => !profile.items[id] && keptPast(profile, schedules, challengeRoot(aside, aside[id]), Number(of)))
    .map((id) => [of, id]));
}
const waitingItems = (profile) => profile.coreSeasonItems?.[profileSeason(profile)] ?? {};
const seasonItemsOutOfPlace = (profile) => Object.keys(waitingItems(profile)).length > 0 || otherSeasonItems(profile).length > 0
  || keptWaitingItems(profile).length > 0 || carriedTokens(profile).length > 0;

// A season's end takes back the tokens its definition names (UAthenaSeasonItemDefinition's TokensToRemoveAtSeasonEnd,
// athena.json season.removedAtSeasonEnd), not only its schedules. From Season 5's last builds (5.40, CL-4352937) every
// season's names Token:AthenaBattlePass_WeeklyChallenge_Token and _WeeklyBundle_Token, which each season's weekly bundles
// give again (their completion steps) and its style and cumulative challenges count (HasAccumulatedItem: Season 7's Lynx
// and Zenith, 8's Blackheart and Hybrid, 9's Rox and Sentinel), so each season's count starts at none (CoreV2 #954). As
// the challenges, they wait in profile.coreSeasonItems[<season>] and come back with their season. Only the athena
// profile's: Token:AthenaNextSeasonTierBoost is profile0's and is the next season's promise (settleSeasonPromise).
const seasonEndTokenCache = new Map();
function seasonEndTokens(season) {
  if (!seasonEndTokenCache.has(season)) {
    seasonEndTokenCache.set(season, season > firstSeason ? inBuild(buildOfSeason(season), () => {
      const pass = athenaSeason();
      return pass?.seasonNumber === season ? (pass.removedAtSeasonEnd ?? []).filter((id) => typeOfTemplate(id) === "token").map((id) => id.toLowerCase()) : [];
    }) : []);
  }
  return seasonEndTokenCache.get(season);
}
const heldTokens = (profile, templateId) => Object.entries(profile.items).filter(([, item]) => String(item.templateId).toLowerCase() === templateId);
const heldTokenCount = (profile, templateId) => heldTokens(profile, templateId).reduce((sum, [, item]) => sum + (item.quantity ?? 1), 0);

function setTokenAside(profile, season, templateId, quantity) {
  const aside = ((profile.coreSeasonItems ??= {})[season] ??= {});
  const kept = Object.values(aside).find((item) => String(item.templateId).toLowerCase() === templateId.toLowerCase());
  if (kept) kept.quantity = (kept.quantity ?? 1) + quantity;
  else aside[crypto.randomUUID()] = { templateId, attributes: { item_seen: true }, quantity };
}

// The season left: its season-end tokens go aside with its challenges.
function retireSeasonTokens(session, season) {
  const tracker = session.profile("athena");
  for (const templateId of seasonEndTokens(season)) {
    const held = heldTokens(tracker.profile, templateId);
    if (!held.length) continue;
    const quantity = held.reduce((sum, [, item]) => sum + (item.quantity ?? 1), 0);
    const original = held[0][1].templateId;
    for (const [itemId] of held) tracker.removeItem(itemId);
    setTokenAside(tracker.profile, season, original, quantity);
    log("Battle Royale", `${session.accountId}: Season ${season}'s ${quantity} ${templateId} go aside with its end`);
  }
}

// Its dailies too: Season 14 deals most of Season 13's Quick Challenges, whose id tells neither season (itemSeason null).
function retireSeasonDailies(session, season) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const dailies = new Set(inBuild(buildOfSeason(season), seasonDailyIds));
  for (const [itemId, item] of Object.entries(profile.items)) {
    if (typeOfTemplate(item.templateId) !== "quest" || !dailies.has(idOfTemplate(item.templateId))) continue;
    ((profile.coreSeasonItems ??= {})[season] ??= {})[itemId] = item;
    tracker.removeItem(itemId);
  }
}

// What a season's bundles held aside gave of a token: their completion steps reached (a count of -1 when all are done) or,
// before 5.0, their CompletionRewards once the threshold is reached. A Mission's levels (10.00) aren't counted.
const seasonBundleCache = new Map();
function tokensGivenBy(season, aside, templateId) {
  if (!seasonBundleCache.has(season)) seasonBundleCache.set(season, inBuild(buildOfSeason(season), () => athenaChallengeBundles() ?? {}));
  const bundles = seasonBundleCache.get(season);
  const quantityIn = (rewards) => (rewards ?? []).filter((reward) => String(reward.templateId).toLowerCase() === templateId)
    .reduce((sum, { quantity }) => sum + (quantity ?? 1), 0);
  return Object.values(aside).filter((item) => typeOfTemplate(item.templateId) === "challengebundle").reduce((sum, item) => {
    const bundle = bundles[idOfTemplate(item.templateId)];
    const done = item.attributes?.num_quests_completed ?? 0;
    if (!bundle) return sum;
    if (bundle.completionSteps) {
      const total = bundle.quests.length;
      return sum + bundle.completionSteps.filter(({ count }) => (count < 0 ? done >= total : done >= count)).reduce((steps, { rewards }) => steps + quantityIn(rewards), 0);
    }
    return sum + (done >= bundle.completionThreshold ? quantityIn(bundle.completionRewards) : 0);
  }, 0);
}

// The season-end tokens a switch made before #954 left in the profile, as [{season, templateId, quantity}]: for each other
// season whose challenges wait aside without its tokens, what its bundles gave, as far as the profile holds it.
function carriedTokens(profile) {
  const current = profileSeason(profile);
  const carried = [];
  const others = Object.keys(profile.coreSeasonItems ?? {}).map(Number).filter((season) => season !== current).sort((a, b) => b - a);
  for (const season of others) {
    const aside = profile.coreSeasonItems[season];
    for (const templateId of seasonEndTokens(season)) {
      if (Object.values(aside).some((item) => String(item.templateId).toLowerCase() === templateId)) continue;
      const left = heldTokenCount(profile, templateId) - carried.filter((entry) => entry.templateId === templateId).reduce((sum, { quantity }) => sum + quantity, 0);
      const quantity = Math.min(left, tokensGivenBy(season, aside, templateId));
      if (quantity > 0) carried.push({ season, templateId, quantity });
    }
  }
  return carried;
}

// The carried tokens go aside with their seasons, and the profile's season's open challenges that count them count what is
// left (HasItem, HasAccumulatedItem): Season 9's Rox no longer starts at Seasons 7's and 8's weekly challenges. What those
// counts already completed stays.
function settleCarriedTokens(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const carried = carriedTokens(profile);
  if (!carried.length) return;
  for (const { season, templateId, quantity } of carried) {
    let left = quantity;
    const held = heldTokens(profile, templateId);
    const original = held[0][1].templateId;
    for (const [itemId, item] of held) {
      if (!left) break;
      const taken = Math.min(left, item.quantity ?? 1);
      if (taken === (item.quantity ?? 1)) tracker.removeItem(itemId);
      else tracker.setQuantity(itemId, item.quantity - taken);
      left -= taken;
    }
    setTokenAside(profile, season, original, quantity);
    log("Battle Royale", `${session.accountId}: Season ${season}'s ${quantity} ${templateId} that Season ${profileSeason(profile)} held go aside`);
  }
  const season = profileSeason(profile);
  for (const [itemId, item] of Object.entries(profile.items)) {
    // Not one an earlier season keeps past its end (keptPast: 6.00's Calamity on 7.00), which counts on from where it stood.
    // One whose season the data doesn't tell (itemSeason null: 9.41's Season9_BattleSuit_Schedule, Season9_Fortbyte_Schedule) is this season's.
    const of = itemSeason(profile, item);
    if (typeOfTemplate(item.templateId) !== "quest" || item.attributes?.quest_state !== "Active" || (of !== null && of !== season)) continue;
    // A request that names no build (CoreV2's match report) reads the quests in the profile's season's data.
    for (const objective of inProfileSeason(profile, () => getAthenaQuest(idOfTemplate(item.templateId)))?.objectives ?? []) {
      const items = heldItemsOf(objective);
      if (!carried.some(({ templateId }) => items.includes(templateId))) continue;
      const key = `completion_${objective.name}`;
      const count = Math.min(items.reduce((sum, id) => sum + heldTokenCount(profile, id), 0), objective.count);
      if ((item.attributes[key] ?? 0) > count) tracker.setItemAttribute(itemId, key, count);
    }
  }
}

// The other seasons' challenges go aside, and the profile's season's that were aside come back.
function settleSeasonItems(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const season = profileSeason(profile);
  const retired = {};
  for (const [id, of] of otherSeasonItems(profile)) {
    profile.coreSeasonItems ??= {};
    (profile.coreSeasonItems[of] ??= {})[id] = profile.items[id];
    retired[of] = (retired[of] ?? 0) + 1;
    tracker.removeItem(id);
  }
  for (const [of, count] of Object.entries(retired)) {
    log("Battle Royale", `${session.accountId}: Season ${of}'s ${count} challenge items are put aside in Season ${season}`);
  }
  const waiting = waitingItems(profile);
  const back = Object.entries(waiting).filter(([id]) => !profile.items[id]);
  for (const [id, item] of back) tracker.addItem(id, item);
  if (profile.coreSeasonItems?.[season]) delete profile.coreSeasonItems[season];
  if (back.length) log("Battle Royale", `${session.accountId}: Season ${season}'s ${back.length} challenge items are back`);
  // The earlier seasons' schedules that outlast them (keptPast), put aside before: back as they were.
  const kept = {};
  for (const [of, id] of keptWaitingItems(profile)) {
    tracker.addItem(id, profile.coreSeasonItems[of][id]);
    delete profile.coreSeasonItems[of][id];
    kept[of] = (kept[of] ?? 0) + 1;
  }
  for (const [of, count] of Object.entries(kept)) {
    if (!Object.keys(profile.coreSeasonItems[of]).length) delete profile.coreSeasonItems[of];
    log("Battle Royale", `${session.accountId}: Season ${of}'s ${count} challenge items that outlast it are back in Season ${season}`);
  }
}

// A Season 1 profile's stats of later seasons go: those of one switched back before #152 (season_num 1, which hid the
// level from 1.10, an empty past_seasons, the Battle Pass's stats), whose values are already in profile.coreSeasons.
function settleStrayStats(session) {
  const tracker = session.profile("athena");
  const stray = strayStats(tracker.profile);
  for (const name of stray) tracker.removeStat(name);
  if (stray.length) log("Battle Royale", `${session.accountId}: Season 1's profile no longer holds ${stray.join(", ")}`);
}

// A match's season: the profile takes up the season of the match's build, so its XP and challenges count there.
export function takeUpSeason(session) {
  if (seasonNeedsSwitch(session.profile("athena").profile)) switchSeason(session);
}

// What the season's rewards have given so far (profile.coreSeasonRewards, Core's): {<season>: {seasonLevel, free, paid}},
// the highest season level whose Battle Stars and the highest tiers whose free and Battle Pass rewards were given, so
// each is given once. changed: the host's own rewards those tiers gave (battlepass/rewards.js), when they gave any.
function givenSoFar(profile) {
  const season = String(seasonNumber());
  profile.coreSeasonRewards ??= {};
  return (profile.coreSeasonRewards[season] ??= { seasonLevel: 1, free: 0, paid: 0 });
}

const rewardsUpTo = (schedule, after, upTo) => (schedule ?? []).filter(({ level }) => level > after && level <= upTo)
  .flatMap(({ rewards }) => rewards);

// The style tokens (CosmeticVariantToken) the season's rewards have given so far, by the bookkeeping above: the season
// levels after 1 up to seasonLevel, the free tiers up to free and the Battle Pass tiers up to paid (Core-Backend #332, 6.00's
// pet styles). The requesting build's season, while the profile is in it; [] otherwise.
export function givenVariantTokens(profile) {
  const season = athenaSeason();
  if (!season || profileSeason(profile) !== season.seasonNumber) return [];
  const given = profile.coreSeasonRewards?.[String(season.seasonNumber)];
  if (!given) return [];
  return [...rewardsUpTo(season.seasonRewards, 1, given.seasonLevel ?? 1),
    ...rewardsUpTo(withChanges(season.bookFreeRewards, "free", given.changed), 0, given.free ?? 0),
    ...rewardsUpTo(withChanges(season.bookPaidRewards, "paid", given.changed), 0, given.paid ?? 0)]
    .map(({ templateId }) => templateId).filter((templateId) => typeOfTemplate(templateId) === "cosmeticvarianttoken");
}

// Battle Stars, what the Battle Pass's tiers are earned with (a FortPersistentResourceItemDefinition, "Battle Stars"):
// AccountResource:AthenaSeasonalBP from 1.11 (CL-3807424) to 6.31 (CL-4573279), AccountResource:AthenaBattleStar from 7.00
// (CL-4629139). 7.00's to 7.30's item data define only AthenaBattleStar, and 7.00's client knows the stars by that id alone
// (its static "AccountResource:athenabattlestar", 0x3AEC8F0, which its quest rewards, store and challenge entries compare
// with; no "athenaseasonalbp" is left in its exe). Season 7's level rewards (AthenaSeason7's SeasonXpScheduleFree: 2 stars a
// level, 5 every fifth, 10 every tenth) and its challenges give it. Core-Backend #381: only AthenaSeasonalBP was known, so a
// Season 7 level's stars were granted as a profile0 item and listed in the GB_BattlePass box, "4 items have been unlocked!"
// over four Battle Stars cards, while the pass got none; the challenges' stars went nowhere (settleUnpaidBattleStars,
// profiles/athena.js, pays them).
const battleStarIds = ["accountresource:athenaseasonalbp", "accountresource:athenabattlestar"];
export const isBattleStars = (templateId) => battleStarIds.includes(String(templateId).toLowerCase());
// The Battle Stars of the request's build: the one its item data defines.
export const battleStarTemplateId = () => (getItem("AccountResource:athenabattlestar") ? "AccountResource:athenabattlestar" : "AccountResource:athenaseasonalbp");

// The Battle Pass's XP boost tokens (FortTokenType AthenaSeasonXpBoost "Personal XP Boost" and AthenaSeasonFriendXpBoost
// "Friend XP Boost", 9.41 CL-7609292 items) are never held as items: what they give is the athena stats the client reads,
// season_match_boost and season_friend_match_boost, the percent the lobby shows ("+120% XP BOOST" on 9.41 at Season 9's
// last personal boost tier: AthenaSeason9's paid tiers give 50 + 7 x 10). Core-Backend #567: the admin panel gave the
// token as a plain profile0 item, which the game never reads.
const seasonBoostStats = { "token:athenaseasonxpboost": "season_match_boost", "token:athenaseasonfriendxpboost": "season_friend_match_boost" };
export const seasonBoostStat = (templateId) => seasonBoostStats[String(templateId).toLowerCase()] ?? null;
export const seasonBoostTemplateIds = Object.keys(seasonBoostStats);
export function addSeasonBoost(session, templateId, quantity) {
  const stat = seasonBoostStat(templateId);
  const tracker = session.profile("athena");
  tracker.setStat(stat, (tracker.profile.stats.attributes[stat] ?? 0) + quantity);
}

// 14.00's (CL-14211474) Awakening Challenges give an outfit's built-in emote: ItemAccessToken:IATID_002 to _010 (UFortItemAccessTokenType,
// EFortItemType::ItemAccessToken, whose access_item is the emote, a cosmetic that is never persisted), held once in athena.
export function grantAccessToken(session, templateId) {
  const tracker = session.profile("athena");
  if (findItem(tracker.profile, templateId)) return [];
  const itemId = crypto.randomUUID();
  tracker.addItem(itemId, { templateId, attributes: { item_seen: false }, quantity: 1 });
  log("Battle Royale", `${session.accountId} got ${templateId}`);
  return [{ profileId: "athena", itemId, templateId, quantity: 1 }];
}

// A season reward: Battle Stars to the Battle Pass, season XP to the level, the boosts to their stats, banners to profile0
// (where the banner editor finds them), V-Bucks to profile0, the Battle Pass challenges' trigger quest to athena and
// cosmetics to the locker. Returns what went to the locker or profile0, as loot.
function giveReward(session, { templateId, quantity, epic }, athena) {
  const id = templateId.toLowerCase();
  // The host's own reward (battlepass/rewards.js), a cosmetic of the season's newest build. An earlier build of the season may not
  // have it: the locker holds it all the same, and that build's client isn't told.
  if (epic) {
    const item = athena.grantCosmetic(session, templateId, { force: true });
    return item && !isForeignTemplate(item.templateId) ? [item] : [];
  }
  const tracker = session.profile("athena");
  if (isBattleStars(id)) return addBookXp(session, quantity, athena), [];
  if (id === "accountresource:athenaseasonalxp") return athena.addSeasonXp(session, quantity), [];
  if (seasonBoostStat(id)) return addSeasonBoost(session, id, quantity), [];
  // The weekly challenge tokens a challenge bundle gives (5.0's completion steps, profiles/challenges.js): held in athena
  // and counted by the challenges that wait for them (athena.js acquireAthenaToken), as 4.0's quest-given one.
  // So is any token an objective counts as held: 11.00's weekly mission bundles give Token:Feat_S11_MissionCompleteToken
  // when done (MissionBundle_S11_Week_* BundleCompletionRewards, hidden), which Feat_Season11_CompleteMission (1) and
  // _CompleteAllMissions (10) count (ItemEvent HasItem). Given through grant() it never reached athena and neither feat moved.
  // 12.00's (CL-11556442) the same for every Token:AthenaBattlePass_* (its Deadpool weeks' donut challenge token) and any
  // token an objective counts (the weekly missions' character tokens, which the Ghost and Shadow grant quests count by
  // Acquire) or a reward graph opens with (Maya's Token:AthenaToken_BRS12_HeroSelection_10, BundleSchedule_Styles_Paperdoll's
  // completion reward): those went to grant(), which holds no token in athena.
  if ((/^token:athenabattlepass_/.test(id) || (id.startsWith("token:") && (isHeldCountedItem(id) || isObjectiveItem(id) || isRewardGraphKey(id))))
    && athena.acquireAthenaToken) {
    return athena.acquireAthenaToken(session, templateId, quantity), [];
  }
  const banner = bannerTemplateId(templateId);
  if (banner) return findItem(session.profile("profile0").profile, banner) ? [] : grant(session, banner, 1);
  if (id.startsWith("quest:")) {
    const questId = id.split(":")[1];
    const held = Object.values(tracker.profile.items).some((item) => item.templateId.toLowerCase() === id);
    if (!held) athena.grantAthenaQuest(tracker, questId);
    // The Battle Pass's trigger brings its first daily challenge at once, without waiting for the next quest login.
    athena.settleBattlePassDaily?.(session);
    return [];
  }
  // Season 3's challenges (profiles/challenges.js): the schedule, which gives its bundles as they unlock.
  if (id.startsWith("challengebundleschedule:")) return athena.grantChallengeSchedule?.(session, templateId), [];
  // 12.00's Manually bundles (profiles/challenges.js grantRewardBundle).
  if (id.startsWith("challengebundle:")) return athena.grantRewardBundle?.(session, templateId), [];
  // 12.00's RewardEventGraphPurchaseToken:S12_HeroSelections_PurchaseToken (tier 1 of the Battle Pass): Maya's reward graph
  // bought (profiles/rewardgraphs.js).
  if (id.startsWith("rewardeventgraphpurchasetoken:")) return athena.purchaseRewardGraph?.(session, templateId), [];
  // A style (Core-Backend #332): 6.00's tiers 59, 74, 90 and 98 give Bonesy's and Scales' (CosmeticVariantToken), owned on
  // the pet's item as a challenge's token is (profiles/variants.js); before, they went to grant, which has no item data
  // for them, and nothing was given. The tiers' screen lists the token, whose definition is the style's card ("Bonesy
  // (White)", "Style"); athena items go by their template id, so it is the token's too, as no item holds it.
  if (id.startsWith("cosmeticvarianttoken:")) {
    return grantVariantToken(session, templateId) ? [{ profileId: "athena", itemId: templateId, templateId, quantity: 1 }] : [];
  }
  if (id.startsWith("itemaccesstoken:")) return grantAccessToken(session, templateId);
  if (id.startsWith("athena")) {
    const item = athena.grantCosmetic(session, templateId);
    return item ? [item] : [];
  }
  return grant(session, templateId, quantity);
}
export const giveSeasonReward = giveReward;

// What the outermost settleSeasonRewards running has given so far, the nested ones' too (a reward's Battle Stars or
// season XP settle again inside it), or null when none runs.
let settling = null;

// Gives what the season level, the tier and (once bought) the Battle Pass have reached and not yet given. athena: the
// locker and season XP functions (profiles/athena.js), passed in so the two modules don't import each other. The
// outermost call returns every item it and the calls inside it gave and, on 3.0, puts them in a GiftBox:GB_BattlePass
// (profiles/giftboxes.js), the client's "{Number} items have been unlocked!" screen of the tiers reached (Core-Backend
// #205), unless giftBox is false (a purchase makes its own, PurchaseCatalogEntry.js; the admin panel's reset makes none).
export function settleSeasonRewards(session, athena, { giftBox = true } = {}) {
  const season = athenaSeason();
  if (!season || profileSeason(session.profile("athena").profile) !== season.seasonNumber) return [];
  const { profile } = session.profile("athena");
  const given = givenSoFar(profile);
  const changes = session.settings?.battlePassRewards?.()?.[String(season.seasonNumber)];
  const tierRewards = (schedule, track, tier) => {
    const changed = changesBetween(changes, track, given[track], tier);
    if (Object.keys(changed).length) given.changed = { ...given.changed, ...changed };
    return rewardsUpTo(withChanges(schedule, track, changed), given[track], tier);
  };
  const outer = settling === null;
  if (outer) settling = [];
  const loot = settling;
  try {
    // A reward can move the level or tier on (season XP, Battle Stars), so it goes round until nothing is left to give.
    for (let round = 0; round < 1000; round++) {
      const { attributes } = profile.stats;
      const level = attributes.level ?? 1;
      const tier = attributes.book_level ?? 1;
      const rewards = [];
      if (level > given.seasonLevel) {
        rewards.push(...rewardsUpTo(season.seasonRewards, given.seasonLevel, level));
        given.seasonLevel = level;
      }
      if (tier > given.free) {
        rewards.push(...tierRewards(season.bookFreeRewards, "free", tier));
        given.free = tier;
      }
      if (attributes.book_purchased === true && tier > given.paid) {
        rewards.push(...tierRewards(season.bookPaidRewards, "paid", tier));
        given.paid = tier;
      }
      if (!rewards.length) break;
      for (const reward of rewards) loot.push(...giveReward(session, reward, athena));
    }
    // The challenges that count the tier or what is held (the tier Fortbytes, a tier's schedule's quests: profiles/athena.js
    // settleHeldObjectives).
    if (outer) athena.settleHeldObjectives?.(session);
  } finally {
    if (outer) settling = null;
  }
  if (!outer) return [];
  if (giftBox) giveGiftBox(session, battlePassGiftBox, loot);
  return loot;
}

// Battle Stars into the tier; each tier's stars (BookXpCurve) move it on, up to the last tier, where none are kept.
export function addBookXp(session, stars, athena) {
  const season = athenaSeason();
  if (!season || !(stars > 0)) return;
  const tracker = session.profile("athena");
  const { attributes } = tracker.profile.stats;
  let tier = Math.min(Math.max(1, attributes.book_level ?? 1), season.numBookLevels);
  let xp = (attributes.book_xp ?? 0) + Math.floor(stars);
  for (let row = season.bookLevels.find((entry) => entry.level === tier); row && tier < season.numBookLevels && xp >= row.xpToNextLevel;
    row = season.bookLevels.find((entry) => entry.level === tier)) {
    xp -= row.xpToNextLevel;
    tier += 1;
  }
  if (tier >= season.numBookLevels) xp = 0;
  if (attributes.book_xp !== xp) tracker.setStat("book_xp", xp);
  if (attributes.book_level !== tier) {
    log("Battle Royale", `${session.accountId} reached Battle Pass tier ${tier}`);
    tracker.setStat("book_level", tier);
  }
  settleSeasonRewards(session, athena);
}

// The Battle Pass Promise (Core-Backend #206): "As a special thanks for buying the Season 2 Battle Pass, you'll start
// Season 3 off with 5 free tiers". From 2.2 (CL-3841827) AthenaSeason2's tier 2 Battle Pass reward is
// Token:AthenaNextSeasonTierBoost x5 ("Free Tiers", a profile0 token), and 3.0 (CL-3901517) has GiftBox:GB_BattlePassPromise,
// whose header (ItemReceivedBattlePassPromiseHeader) is that screen. In a season after the token's, the tokens the
// account holds become that many tiers' Battle Stars (BookXpCurve from tier 1: 5 tiers, 50 stars), shown in the promise
// box, once a season. A pass bought on 1.11 or 2.1, whose data had no token yet, counts as the token the newest data of
// its season gives at tier 2 (🟡 Core's: Epic gave every Season 2 pass owner the tiers).
const nextSeasonTierBoost = "Token:athenanextseasontierboost";
const promiseGiftBox = "GiftBox:gb_battlepasspromise";
const sameTemplate = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
export function settleSeasonPromise(session, athena) {
  const season = athenaSeason();
  const { profile } = session.profile("athena");
  if (!season || profileSeason(profile) !== season.seasonNumber) return;
  const key = String(season.seasonNumber);
  if ((profile.coreSeasonPromises ?? []).includes(key)) return;
  // A season older than one the profile has played (3.6 after 4.0) takes no tokens: they are a later pass's promise.
  if (Object.keys(profile.coreSeasons ?? {}).some((played) => Number(played) > season.seasonNumber)) return;
  const account = session.profile("profile0");
  const tokens = Object.entries(account.profile.items).filter(([, item]) => sameTemplate(item.templateId, nextSeasonTierBoost));
  let tiers = tokens.reduce((sum, [, item]) => sum + item.quantity, 0);
  const previous = season.seasonNumber - 1;
  if (!tiers && profile.coreSeasons?.[previous]?.book_purchased === true) {
    tiers = inBuild(buildOfSeason(previous), () => (athenaSeason()?.bookPaidRewards ?? []).flatMap(({ rewards }) => rewards)
      .filter(({ templateId }) => sameTemplate(templateId, nextSeasonTierBoost)).reduce((sum, { quantity }) => sum + quantity, 0));
  }
  if (!tiers) return;
  for (const [itemId] of tokens) account.removeItem(itemId);
  profile.coreSeasonPromises = [...(profile.coreSeasonPromises ?? []), key];
  const stars = season.bookLevels.filter(({ level }) => level >= 1 && level < 1 + tiers).reduce((sum, { xpToNextLevel }) => sum + xpToNextLevel, 0);
  log("Battle Royale", `${session.accountId} starts Season ${key} with ${tiers} free tiers (${stars} Battle Stars) for the Season ${previous} Battle Pass`);
  // The box lists the build's own Battle Stars: 7.00 has no AthenaSeasonalBP to show (isBattleStars above).
  const starId = battleStarTemplateId();
  giveGiftBox(session, promiseGiftBox, [{ profileId: "athena", itemId: starId, templateId: starId, quantity: stars }]);
  addBookXp(session, stars, athena);
}

// 7.40's Overtime token on a Season 8 build (CoreV2 #757): the 13 free Overtime Challenges give
// Token:Athena_FreeBattlePassToken (events/overtime.js), which 8.00's (CL-5203069) paks no longer have; their Season 8
// pass is AthenaSeason8's FreeTokenItemPrimaryAssetId, Token:Athena_BattlePassDiscountToken_S08, under the same name
// ("Season 8 Battle Pass"), claimed in the Battle Pass tab (battlepass/season2.js seasonFreeToken). In the season the
// token stands for, the 7.40 token athena holds becomes that one, as many as are held.
// 🟡 Epic's service made the change between the two; how (at Season 8's start, at the quest's reward) isn't recorded.
const overtimeFreeToken = "Token:athena_freebattlepasstoken";
const overtimeTokenSeason = 8;
export function settleFreeBattlePassToken(session, athena) {
  const freeToken = seasonFreeToken();
  const tracker = session.profile("athena");
  if (!freeToken || athenaSeason()?.seasonNumber !== overtimeTokenSeason || profileSeason(tracker.profile) !== overtimeTokenSeason) return;
  const held = Object.entries(tracker.profile.items).filter(([, item]) => sameTemplate(item.templateId, overtimeFreeToken));
  const quantity = held.reduce((sum, [, item]) => sum + (item.quantity ?? 1), 0);
  if (!quantity) return;
  for (const [itemId] of held) tracker.removeItem(itemId);
  log("Battle Royale", `${session.accountId}'s Overtime ${overtimeFreeToken} is the Season ${overtimeTokenSeason} ${freeToken}`);
  athena.acquireAthenaToken(session, freeToken, quantity);
}

// The season's last tier, and how many tiers a player at a tier can still buy.
export const lastTier = () => athenaSeason()?.numBookLevels ?? 0;
export const tiersLeft = (profile) => Math.max(0, lastTier() - (profile.stats.attributes.book_level ?? 1));

// The pass counted in profile0's in_app_purchases.fulfillmentCounts, which the bundle offer's DenyOnFulfillment reads
// (battlepass/season2.js passFulfillmentId).
const countPassFulfillment = (session) => countFulfillment(session, passFulfillmentId());

// A purchase counted in profile0's in_app_purchases.fulfillmentCounts, and how many there are.
export const fulfillmentsOf = (session, offerId) => session.profile("profile0").profile.stats.attributes.in_app_purchases?.fulfillmentCounts?.[offerId] ?? 0;
export function countFulfillment(session, offerId) {
  if (!offerId) return;
  const tracker = session.profile("profile0");
  const current = tracker.profile.stats.attributes.in_app_purchases ?? {};
  const fulfillmentCounts = { ...(current.fulfillmentCounts ?? {}) };
  fulfillmentCounts[offerId] = (fulfillmentCounts[offerId] ?? 0) + 1;
  tracker.setStat("in_app_purchases", { receipts: [], ignoredReceipts: [], ...current, fulfillmentCounts });
}

// The Battle Pass bought (store/battlepass.js): book_purchased, and the Battle Pass rewards of every tier reached.
export function buyBattlePass(session, athena) {
  const tracker = session.profile("athena");
  tracker.setStat("book_purchased", true);
  countPassFulfillment(session);
  log("Battle Royale", `${session.accountId} bought the Season ${seasonNumber()} Battle Pass`);
  // The weeks already held get their Battle Pass challenges (profiles/challenges.js topUpBundle).
  athena.settleChallengeSchedules?.(session);
  return settleSeasonRewards(session, athena, { giftBox: false });
}

// The V-Bucks the account paid Core for the season's Battle Pass offers (the pass, the bundle and tiers), kept as
// profile.coreBattlePassSpend (Core's, never sent): {<season>: {<currency templateId>: amount}}, what the admin panel's
// Battle Pass reset refunds (Core-Backend #201). spent: what the purchase took of each kind.
export function recordBattlePassSpend(session, spent) {
  const { profile } = session.profile("athena");
  profile.coreBattlePassSpend ??= {};
  const record = (profile.coreBattlePassSpend[String(seasonNumber())] ??= {});
  for (const [templateId, amount] of Object.entries(spent ?? {})) record[templateId] = (record[templateId] ?? 0) + amount;
}

// Tiers bought: the tier moves on and keeps its Battle Stars ("Your current progress will be applied to the next tier"),
// and gives what the tiers reached give. In an XP-only season (11.00) a tier is a season level, so the level moves on
// with its XP kept and the tier follows it (profiles/athena.js settleXpOnlyBook).
export function buyTiers(session, count, athena) {
  const tracker = session.profile("athena");
  const tier = Math.min(lastTier(), (tracker.profile.stats.attributes.book_level ?? 1) + count);
  if (athenaSeason()?.xpOnlySeason) {
    const level = Math.max(tracker.profile.stats.attributes.level ?? 1, tier);
    if (tracker.profile.stats.attributes.level !== level) tracker.setStat("level", level);
    const accountLevel = accountLevelOf(tracker.profile, level);
    if (tracker.profile.stats.attributes.accountLevel !== accountLevel) tracker.setStat("accountLevel", accountLevel);
    athena.settleXpOnlyBook(tracker);
  }
  tracker.setStat("book_level", tier);
  if (tier >= lastTier() && tracker.profile.stats.attributes.book_xp) tracker.setStat("book_xp", 0);
  log("Battle Royale", `${session.accountId} bought ${count} Battle Pass tier${count === 1 ? "" : "s"}, to tier ${tier}`);
  return settleSeasonRewards(session, athena, { giftBox: false });
}

// The Battle Pass's match XP boosts (percent) a match gets, in a season that has them: season_match_boost always, and
// season_friend_match_boost when the player played with a friend. The friend boost is the player's own: 12.10's
// AthenaSeasonFriendXpBoost token "Grants a boost to the amount of match XP you receive when playing with friends this
// season", AthenaSeasonMergedXpBoosts "50% boost to your match XP / 60% boost to match XP when playing with friends".
// 🟡 The two add up: the end-of-match screen gives each its own line (EAthenaMatchXpMultiplierSource BattlePassSelf 1,
// BattlePassFriends 2: "Battle Pass Bonus ({percent}%)", "Friend Bonus ({percent}%)", 12.00 0x...9054A360), each its
// percent's share of the boosted XP (GetXpRewards, 4.1 0xA95DB0), so neither is applied on top of the other.
export function matchXpBoosts(session, withFriends = false) {
  if (!athenaSeason()) return { self: 0, friends: 0 };
  const { season_match_boost: self = 0, season_friend_match_boost: friends = 0 } = session.profile("athena").profile.stats.attributes;
  return { self: Math.max(0, self), friends: withFriends ? Math.max(0, friends) : 0 };
}

// A match's season XP with those boosts.
export function boostedMatchXp(session, xp, withFriends = false) {
  const { self, friends } = matchXpBoosts(session, withFriends);
  return Math.floor(xp * (1 + (self + friends) / 100));
}
