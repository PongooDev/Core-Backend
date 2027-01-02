import { payPlayerOnSession } from "../../tournaments/payouts.js";
import { arenaMatchPoints, arenaModeOf, arenaSeasonOf } from "../../tournaments/arena.js";
import { isShowdownPlaylist, tournamentsCompleteMessage } from "../../tournaments/showdown.js";
import { isTeamEventPlaylist } from "../../tournaments/store.js";
import { epicSeasonEvents } from "../../tournaments/epicseason.js";
import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { isDedicatedServerToken } from "../../accounts/clients.js";
import { currentBuild, inBuild } from "../../builds/context.js";
import { buildVersions } from "../../builds/detect.js";
import { sendError } from "../../errors.js";
import { DamagedJsonError } from "../../json-file.js";
import { log } from "../../log.js";
import { ltmOfPlaylist, resultRulesOf, sharedIdLtmOf, takesDefaultsPlace } from "../../events/ltms.js";
import { customKeyOf, matchBuildOf, matchIdIn, reportSession, rewardlessMatch, sessionMembers, sourceOf } from "../../matchmaking/sessions.js";
import { resultTeamsOf } from "../../matchmaking/service.js";
import { athenaSeason, seasonLevels } from "../../gamedata/athena.js";
import { addSeasonXp, awardVictory, matchXp, matchXpAwards, punchMedals, takeOutTodaysOnceADayAccolades, recordMatchProgress, rewardSources, superchargedXpOf, matchRestedXp, superchargeXp,
  umbrellaTypeOf } from "../../profiles/athena.js";
import { addFactionXp } from "../../profiles/playerperks.js";
import { lootEntry } from "../../profiles/items.js";
import { boostedMatchXp, inProfileSeason, matchXpBoosts, namesAthenaBuild, profileSeason, seasonNumber, takeUpSeason } from "../../profiles/seasons.js";
import { grant } from "../../profiles/progress.js";
import { holdMatch, matchHeld, noteMatchEnd } from "../../profiles/matchreports.js";
import { openSession } from "../../profiles/session.js";
import { advanceRandomAthenaLoadout } from "../../profiles/cosmeticlocker.js";
import { rewardModes } from "../../settings/store.js";
import { isMainPlaylist } from "../../stats/store.js";
import { adaptiveK, botSkillValue, defaultMatchPlayers, fieldTeams, mmrChange } from "../../stats/mmr.js";
import { notifyProfiles } from "../mcp/profile.js";
import { currentBattlePassConfig } from "../../battlepass/season1.js";

// What a Battle Royale gameserver (1.7.2) tells the backend about its match's players, which Battle Royale's stats are
// made from (src/stats/store.js, the stats screen: services/fortnite/stats.js).
// - winners: POST {playlistId, accountIds} when the match is assigned, answered {playlistId, winners: [...]}
//   (OnQueryAthenaWinnersComplete 0x722560, serializer 0x732ED0: "Invalid response" without it). A winner is
//   {accountId, umbrellaType} (0x732DF0), which the game mode keeps per account (0x3F42F0, PostLogin 0x3F8760) and
//   turns into the player's glider, AFortPlayerControllerAthena::GliderType (EFortGliderType): "umbrella" Umbrella
//   (with AFortPlayerStateAthena::bHasWonAGame), "founder_umbrella" FounderUmbrella, "founder_glider" FounderGlider,
//   anything else or no entry the StockGlider. 1.7.2 has no glider items; this answer is the only thing that picks one.
//   Season 1's Victory Umbrella (Core #97): every player with a win in solo, duo or squad gets "umbrella", from the match
//   after it (the question is asked once, at assignment). An account that owns Save the World (a founder,
//   profiles/founders.js) gets "founder_umbrella" for a win instead and "founder_glider" without one (Core-Backend #84,
//   profiles/athena.js umbrellaTypeOf); anyone else without a win isn't listed.
// - recordwin: POST {playlistId, accountIds}, the winners at the end of the match (OnRecordWinnerComplete, 0x3F4950,
//   request 0x72E130): a win (br_placetop1) each.
// - matchentered: Core's (PongooDev/CoreV2#919), POST {playlistId, accountId, build} as a player logs in to a tournament's
//   match, answered {eventId, eventWindowId, placementTiers: [{keyValue, pointsEarned}]} (tournaments/entries.js
//   enter), both ids null when the playlist has no event for them. The gameserver hands them to the player's
//   client (ClientNotifyMatchEntered), whose 9.40 and later scoring HUD shows only with them.
// - recordresults: Core's (CoreV2's server; the 1.7.2 server reports nothing else), POST {playlistId, results:
//   [{accountId, place, kills, botKills, secondsAlive, playersOutlived?, side, accoladeXp?, restedXp?, accolades?, sourceTags?, leftAlive?}], countWins, matchId, build?, contextTags?}, when a team is out of the match or has won: its
//   players' match, place, kills and time alive. 1.8 has neither winners nor recordwin (Core-Backend #81: no
//   "battleroyale/recordwin" in its exe), so CoreV2 sends countWins: true from a build without it and a place 1 there
//   is the win too; without countWins (1.7.2, or a CoreV2 from before) recordwin counts it, so a win isn't counted
//   twice. Each result's score (br_score, the lobby leaderboards' Score tab, Core-Backend #128) is the result's own
//   score when the server sends one, else what the match is worth in season XP (profiles/athena.js matchXp), as
//   CoreV2 reports none. A player with a Battle Royale profile (1.8's athena) also gets the match's season XP and its placement and
//   elimination challenge progress (profiles/athena.js), which reach their client as profile notifications, and for a
//   win (place 1) in solo, duo or squad the victory umbrellas it lacks in the locker (Core-Backend #77, #84, #157): The
//   Umbrella in any season, the match's season's own umbrella (Season 2's Snowflake), and a founder's Founder's Umbrella.
//   1.8's umbrella is a glider item. It is answered {results: [{accountId, levelsGained, bookLevelsGained,
//   totalSeasonXpGained, totalBookXpGained, prePenaltySeasonXpGained, xpMultipliers, rewards, profileRevision}]}, what each player with an athena profile was given
//   (rewardResult), which CoreV2 shows on their end-of-match screen (CoreV2 #192). profileRevision is the athena profile's
//   revision once the report is saved, what MCP's EndBattleRoyaleGame answered with: 11.00's server gives it to the XP
//   component's OnMatchResultsReported (HasBRMatchReportCompletedProfileVer), without which the end-of-match screen's
//   Ready Up button stays hidden (UAthenaMatchXPScreenWidget::IsMatchMakingButtonEnabled).
//   With battleRoyaleVbucks on (Core-Backend #100, #124, the admin panel's Settings), each result in solo, duos,
//   squads, 1.10's 50v50 or a limited-time mode (its own amounts, 0 until the host sets them) also pays V-Bucks, from that mode's battleRoyaleRewards: perKill a kill, perWin for a place 1
//   (a team's every player, as CoreV2 places them all), and the best of its placement tiers the place is within (top
//   25 = 100 and top 10 = 250 pay 250 for a 5th place, not 350), all three added up. Only those modes pay: Playground,
//   Creative, Battle Lab, the Arena, a tournament or a custom match earns nothing from them (#124), whatever its teams. A 50v50 result counts
//   toward its event challenge (profiles/athena.js), not the victory umbrellas.
//   They go to profile0, the balance the game shows, as Currency:mtxgiveaway, the way the admin panel's and the llamas'
//   V-Bucks do. A result pays once per match: the report's matchId (CoreV2's, one id for the whole match) is kept in the player's profile0 with the V-Bucks it paid
//   (coreBattleRoyaleRewards, Core's, never sent to the client), so a report sent again pays nothing; a report without
//   one pays nothing either, as there is no telling it from a replay. The whole result counts once per player and matchId too
//   (stats/store.js countedMatch): a report sent again gives nothing and is answered as the first was.
// The gameserver's own login records the players on a session it hosts, the DedicatedServer client (CoreV2) anyone's;
// other players are skipped, so a player's own token can't award itself wins. recordwin answers 204 whatever it kept.

// From 11.00 (Chapter 2) a result also has the match's XP events, as Epic's server sent them in EndBattleRoyaleGame
// (TotalXPAccum and Medals): accoladeXp, the XP its accolades gave in the match (the XP component's TotalXpEarned), and
// accolades, [{templateId, count, medal, oncePerDay?, xp?, secondaryXp?: [{type, xp}]}] (PlayerAccolades; medal for EFortAccoladeType::Medal; oncePerDay
// and the accolade's xp for bOnlyAllowOncePerDay, which a second match the same day doesn't give). That XP is the match's
// season XP in place of Core's placement, kills and time formula (Chapter 2 has no other match XP), and its medals punch
// the daily punch card (profiles/athena.js punchMedals), whose XP is added on top. restedXp is EndBattleRoyaleGame's
// RestedXPAccum, the Supercharged XP the match's XP events took, which accoladeXp leaves out (matchRestedXp). The end-of-match screen lists them as
// MatchXP and Medals. Older builds send neither and keep the formula.
// From 12.00 a result can be Creative's (xpOnly: true): {accountId, accoladeXp, restedXp, accolades}, an XP event the player earned
// while their match goes on (the playtime medals, profiles/athena.js settleCreativePlaytime), sent as it is earned under a matchId
// of its own. It is no match: no place, stats, V-Bucks or challenge progress, only its XP, and nothing is answered for it.

export const recordResultsPath = "/fortnite/api/game/v2/battleroyale/recordresults";
// The route reads its body itself (app.js ownBody), once the token is known: a gameserver's up to 1 MB, anyone else's up to
// the parser's own 100 KB. A report has every player whose team got its place; one player's entry with a long match's
// accolades is about 3 KB (rebuilt from a server's log), up to an estimated 6 KB with their secondaryXp (12.20+), so 36
// such players passed 100 KB and none of them got their result.
const shortBody = express.json();
const reportBody = express.json({ limit: "1mb" });
const resultsBody = (req, res, next) => (isDedicatedServerToken(req.session) ? reportBody : shortBody)(req, res, next);

// How long a paid match is remembered. CoreV2 reports a player once a match, when their team is out or has won; a
// replay of a report weeks later isn't something a gameserver does.
const rewardedMatchMs = 30 * 24 * 60 * 60 * 1000;
const matchIdPattern = /^(?!0+$)[A-Za-z0-9_-]{1,64}$/;

// The kills a result's challenges count: the player bots among them (CoreV2 #233's botKills) are left out when the admin
// panel's "bot eliminations count for quests" is off (settings.bots.eliminationsCountForQuests); stats, XP and V-Bucks
// keep every kill.
// 8.50's Endgame: the player's side as CoreV2 reports it ("hero", "villain"), for the win challenges of each side.
export const sideOf = (result) => (result?.side === "hero" || result?.side === "villain" ? result.side : null);

export function questKillsOf(settings, kills, botKills) {
  if (settings?.bots?.eliminationsCountForQuests !== false) return kills;
  const bots = Number.isInteger(botKills) && botKills > 0 ? Math.min(botKills, kills) : 0;
  return kills - bots;
}

// The reward mode a playlist pays as: only the card's own modes, by their playlists (settings/store.js rewardModes: the main
// modes Playlist_DefaultSolo, Playlist_DefaultDuo and Playlist_DefaultSquad, ids 2, 10 and 9 on every build, 1.10's
// 50v50's own column, and one for every limited-time mode, owner 2026-12-30), null for any other: a tournament and the Arena
// (their own prizes), and what is no match for a win (35 is Playground, Creative and the creators' islands; Battle Lab,
// Party Royale, the tutorial).
const sandboxPlaylist = 35;
export function rewardModeOf(playlistId, build = currentBuild()) {
  const id = Number(playlistId);
  const own = Object.keys(rewardModes).find((name) => rewardModes[name] !== null && rewardModes[name] === id);
  if (own) return own;
  if (!Number.isInteger(id) || id <= 0 || id === sandboxPlaylist || isShowdownPlaylist(id)) return null;
  const ltm = ltmOfPlaylist(id, build);
  return ltm && !ltm.arena && !ltm.creativeIsland && !ltm.unrecorded && !ltm.rewardless ? "ltms" : null;
}

// What a result earns in its playlist's mode (settings.battleRoyaleRewards): its kills, its win and its best placement
// tier; nothing in a playlist that pays as none of the modes.
export function matchVbucks(rewards, playlistId, { place, kills }, build = currentBuild()) {
  const mode = rewardModeOf(playlistId, build);
  const amounts = mode && rewards?.[mode];
  if (!amounts) return 0;
  const placement = Math.max(0, ...(amounts.placements ?? []).filter(({ top }) => place <= top).map(({ vbucks }) => vbucks));
  return kills * (amounts.perKill ?? 0) + (place === 1 ? amounts.perWin ?? 0 : 0) + placement;
}

// The V-Bucks a result pays (settings, battleRoyaleVbucks), granted into the session's profile0: 0 when off, when it
// earns nothing, without a match id, or when this match already paid the player.
function payMatchVbucks(session, settings, matchId, playlistId, result, build, now = new Date()) {
  if (settings.battleRoyaleVbucks !== true) return 0;
  const amount = matchVbucks(settings.battleRoyaleRewards, playlistId, result, build);
  if (amount <= 0) return 0;
  if (!matchId) {
    log("Battle Royale", `No V-Bucks for ${session.accountId}: the result has no matchId, so a replay of it couldn't be told apart`);
    return 0;
  }
  const account = session.profile("profile0").profile;
  const paid = Object.fromEntries(Object.entries(account.coreBattleRoyaleRewards ?? {})
    .filter(([, { at }]) => now.getTime() - Date.parse(at) < rewardedMatchMs));
  if (Object.hasOwn(paid, matchId)) {
    log("Battle Royale", `No V-Bucks for ${session.accountId}: match ${matchId} already paid them ${paid[matchId].vbucks}`);
    return 0;
  }
  grant(session, "Currency:mtxgiveaway", amount);
  // Saved with the V-Bucks, in the same profile write.
  account.coreBattleRoyaleRewards = { ...paid, [matchId]: { vbucks: amount, at: now.toISOString() } };
  return amount;
}

// A player's season progress, as totals: the season XP and Battle Stars over the levels and tiers reached.
const xpTotalOf = (levels, level, xp) => (levels?.find((entry) => entry.level === level)?.xpTotal ?? 0) + (xp ?? 0);
function progressOf(session) {
  const { attributes } = session.profile("athena").profile.stats;
  const level = attributes.level ?? 1;
  const tier = attributes.book_level ?? 1;
  return { level, tier, xp: xpTotalOf(seasonLevels(), level, attributes.xp), stars: xpTotalOf(athenaSeason()?.bookLevels, tier, attributes.book_xp) };
}

// What the match gave the player, in the form of the rewards Epic's MCP answered EndBattleRoyaleGame with
// (FAthenaRewardResult, 1.11 on): the levels and tiers gained, the season XP and Battle Stars, the Battle Pass's match XP
// boost (an FAthenaMatchXpMultiplierGroup of EAthenaMatchXpMultiplierSource 1, "Battle Pass Bonus", its percent) and the
// XP by what earned it (FAthenaAwardGroup: rewardSource, score and seasonXp). A victory's newly granted umbrella (Core-Backend
// #373) is a FirstWin group whose FMcpLootEntry items give the end-of-match screen the item to show, as Epic's answer did:
// the client's own first-win screen has no profile change to read in Battle Royale (it isn't subscribed to its profile's
// STOMP topic). CoreV2's server sends it to the player's end-of-match screen (ClientSendEndBattleRoyaleMatchForPlayer), whose
// XP bar plays the groups, then the boost, from the level the client's athena profile had
// (UAthenaPlayerMatchReport::InitialLevelInfo), and writes the totals.
// From 3.2 the result also holds PrePenaltySeasonXpGained, the season XP before the anti-addiction penalty, and the
// screen's boosts share it, not TotalSeasonXpGained: GetXpRewards (4.1 0xA95DB0) writes a positive boost's line as
// its percent's part of PrePenaltySeasonXpGained less the groups' Scores, the penalty's as its part of
// PrePenaltySeasonXpGained less TotalSeasonXpGained. Without it the Battle Pass Bonus read "+-1,190", minus the Total
// Score (CoreV2 #286). No penalty is taken here, so it is the season XP gained.
// The award groups are 1.11's on: its FAthenaAwardGroup is the first with a Score, and the first build with
// GetLootRewards to show a group's items. 1.10's group is RewardSource and Items only, which its
// UAthenaPlayerMatchReport::GetXpRewards (1.10 0x480CA0) reads for an "AccountResource:athenaseasonalxp" loot entry alone,
// whose Quantity is that source's XP line; a group without one is passed over. So a build before 1.11 is answered no
// groups, as before Core-Backend #373: neither the XP groups nor the umbrellas' FirstWin group are anything it shows.
const firstAwardGroupsBuild = 3807424;
// EAthenaMatchXpMultiplierSource (3.0 to 12.10 SDKs): BattlePassSelf 1, BattlePassFriends 2.
const selfMultiplierSource = 1;
const friendsMultiplierSource = 2;
function rewardResult(session, accountId, before, awards, seasonXp, items = [], withFriends = false) {
  const after = progressOf(session);
  const boosts = matchXpBoosts(session, withFriends);
  const groups = Number(currentBuild()) >= firstAwardGroupsBuild;
  const rewards = groups ? awards.map(({ rewardSource, xp }) => ({ rewardSource, score: xp, seasonXp: xp, bookXp: 0 })) : [];
  // FirstWin is the build's own number for it: 6 before 5.0, 8 from 5.0 (profiles/athena.js rewardSources).
  if (groups && items.length) rewards.unshift({ rewardSource: rewardSources().FirstWin, score: 0, seasonXp: 0, bookXp: 0, items: items.map(lootEntry) });
  return {
    accountId,
    levelsGained: Math.max(0, after.level - before.level),
    bookLevelsGained: Math.max(0, after.tier - before.tier),
    totalSeasonXpGained: seasonXp,
    totalBookXpGained: Math.max(0, after.stars - before.stars),
    prePenaltySeasonXpGained: seasonXp,
    xpMultipliers: [{ source: selfMultiplierSource, amount: boosts.self }, { source: friendsMultiplierSource, amount: boosts.friends }]
      .filter(({ amount }) => amount > 0),
    rewards
  };
}

// The season XP of a match's XP events, into the session's athena profile: what they gave (matchEarnedXp), the daily punch card's
// medals, the Battle Pass's boosts and the Supercharged XP. restedXp is the Supercharged XP the server says they took, null if it says none.
function giveMatchXp(session, { matchEarnedXp, accolades, restedXp, bpMultiplier, withFriends = false }, supercharged) {
  const { accountId } = session;
  // A once-a-day medal the account already has today (the First Match medal) gives nothing again.
  const onceADay = takeOutTodaysOnceADayAccolades(session, accolades);
  if (onceADay.xp) log("Battle Royale", `${accountId} already has today's once-a-day accolades: ${onceADay.xp} XP left out`);
  const earnedXp = Math.max(matchEarnedXp - Math.floor(onceADay.xp * bpMultiplier), 0);
  // 1.11's Battle Pass adds its match XP boost, and its friend boost when the squad held a friend (profiles/seasons.js).
  const punchCard = punchMedals(session, onceADay.accolades);
  if (punchCard.punched.length) log("Battle Royale", `${accountId} punched ${punchCard.punched.join(", ")} on the daily punch card: ${punchCard.xp} XP, ${punchCard.restedXp} rested XP`);
  // 12.20+'s Spy Games: the accolades' faction XP levels the chosen faction (profiles/playerperks.js).
  const factionXp = addFactionXp(session, onceADay.accolades);
  if (factionXp) log("Battle Royale", `${accountId} earned ${factionXp} faction XP`);
  // 11.00's Supercharged XP (profiles/athena.js superchargeXp) boosts the match's XP, then the medals', from what the
  // match began with. The match's part is what the server says its XP events took (restedXp), as the HUD showed; an older
  // server names none, and all of the match's XP is boosted.
  const matchPart = restedXp === null ? earnedXp : { bonus: matchRestedXp(restedXp, { xpMultiplier: bpMultiplier, leftOutXp: onceADay.xp }) };
  const [matchBonus, medalBonus] = superchargeXp(session, [matchPart, punchCard.xp], supercharged);
  if (matchBonus + medalBonus) log("Battle Royale", `${accountId} used ${matchBonus + medalBonus} Supercharged XP`);
  const medalXp = punchCard.xp + medalBonus;
  const seasonXp = boostedMatchXp(session, earnedXp, withFriends) + matchBonus + medalXp;
  addSeasonXp(session, seasonXp);
  return { seasonXp, medalXp };
}

// rewardResult's form for a match that gave nothing (a custom match, #186).
const nothingGained = (accountId) => ({ accountId, levelsGained: 0, bookLevelsGained: 0, totalSeasonXpGained: 0, totalBookXpGained: 0,
  prePenaltySeasonXpGained: 0, xpMultipliers: [], rewards: [] });

export function battleRoyaleRoutes(context) {
  const { tokens, accounts, sessions, stats, profiles } = context;
  const router = express.Router();
  const auth = requireAuth(tokens);

  const playlistOf = (body) => Number(body?.playlistId ?? 0);
  // The PlaylistName of a report's match: the one it gives or, from a CoreV2 that gives none, that of the player's latest match.
  // source: the match it names, or null (matchmaking/sessions.js sourceOf).
  const playlistNameOf = (body, accountId, source) => {
    if (typeof body?.playlistName === "string") return body.playlistName;
    if (source?.match) return source.match.playlistName;
    return source && !source.session ? null : context.matchmaker?.matchPlaylistNameOf?.(accountId, source?.session.id ?? null) ?? null;
  };
  const matchMmrOf = (accountId, source) => {
    if (source?.match) return source.match.mmr;
    return source && !source.session ? null : context.matchmaker?.matchMmrOf?.(accountId, source?.session.id ?? null) ?? null;
  };
  // The mode of a player's match where two modes have the id (events/ltms.js sharedIdLtmOf). Its stats are kept under its name, not the id.
  const sharedModeOf = (body, accountId, source) => sharedIdLtmOf(playlistNameOf(body, accountId, source));
  const statsPlaylistOf = (shared, playlistId) => shared?.playlistName.toLowerCase() ?? playlistId;
  function recordable(req, accountId) {
    if (typeof accountId !== "string" || !accounts.get(accountId)) return false;
    return isDedicatedServerToken(req.session)
      || sessions.hostedBy(req.session.accountId).some((session) => sessionMembers(session).includes(accountId));
  }

  router.post("/fortnite/api/game/v2/battleroyale/winners", auth, (req, res) => {
    const accountIds = Array.isArray(req.body?.accountIds) ? req.body.accountIds : [];
    const winners = accountIds.filter((accountId) => typeof accountId === "string" && accounts.get(accountId))
      .map((accountId) => ({ accountId, umbrellaType: umbrellaTypeOf(accountId, stats.hasWon(accountId), profiles.settings) }))
      .filter(({ umbrellaType }) => umbrellaType);
    log("Battle Royale", `Gliders for ${winners.map(({ accountId, umbrellaType }) => `${accountId} (${umbrellaType})`).join(", ") || "nobody"} of ${accountIds.length} players`);
    res.json({ playlistId: playlistOf(req.body), winners });
  });

  router.post("/fortnite/api/game/v2/battleroyale/recordwin", auth, (req, res) => {
    const playlistId = playlistOf(req.body);
    const accountIds = Array.isArray(req.body?.accountIds) ? req.body.accountIds : [];
    const winners = Number.isInteger(playlistId) && playlistId > 0 ? accountIds.filter((accountId) => recordable(req, accountId)) : [];
    const source = sourceOf(sessions, req);
    // A 1.7.2 win also unlocks 1.8's umbrellas, the next time the player's athena profile loads (profiles/athena.js).
    for (const accountId of winners) stats.recordWin(accountId, statsPlaylistOf(sharedModeOf(req.body, accountId, source), playlistId), new Date(), seasonNumber());
    log("Battle Royale", `Win recorded in playlist ${playlistId} for ${winners.join(", ") || "nobody"}`
      + (winners.length < accountIds.length ? ` (${accountIds.length - winners.length} not on a session of this server)` : ""));
    res.status(204).end();
  });

  router.post("/fortnite/api/game/v2/battleroyale/matchentered", auth, (req, res) => {
    const accountId = req.body?.accountId;
    const playlistId = playlistOf(req.body);
    if (!recordable(req, accountId)) return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Only a player's gameserver asks for their event window");
    const build = Object.hasOwn(buildVersions, String(req.body.build)) ? String(req.body.build) : currentBuild();
    const entered = context.tournamentEntries.enter(accountId, playlistId, build, new Date(), matchIdIn(req));
    log("Battle Royale", `${accountId} entered a match of playlist ${playlistId} (${build}): ${entered ? `${entered.eventWindowId} of ${entered.eventId}` : "no event window"}`);
    res.json(entered ?? { eventId: null, eventWindowId: null, placementTiers: [] });
  });

  const count = (value, max) => (Number.isInteger(value) && value >= 0 ? Math.min(value, max) : null);
  // The build of the match a player's result comes from: the one the report's body names (build), else the one their session's
  // gameserver named when it made the session (its own client's requests name it, matchmaking/sessions.js). CoreV2's User-Agent
  // names none ("Core V2"), so its results are read with that build's game data, the quests the player holds there
  // among them (1.10's 50v50 challenge, events/fiftyfifty.js, is in 1.10's data only); a report that names its build, or
  // a player on no session, keeps the request's.
  const namedBuild = (body) => (Object.hasOwn(buildVersions, String(body?.build ?? "")) ? String(body.build) : null);
  const matchBuild = (accountId, body, source) => (Object.hasOwn(buildVersions, currentBuild()) ? undefined : namedBuild(body) ?? matchBuildOf(sessions, accountId, source));
  // The season of the match a player's result comes from, for its leaderboards (Core-Backend #151): its build's (1.11's
  // Season 2, 1.8 to 1.10's Season 1), else the request's when it names a Battle Royale build, else the season the
  // player's profile is in, as the result's progress is read (profiles/seasons.js).
  const matchSeason = (session, build) => {
    if (build) return inBuild(build, seasonNumber);
    if (namesAthenaBuild() || !session.hasProfile("athena")) return seasonNumber();
    return profileSeason(session.profile("athena").profile);
  };
  // The player's friends in their squad, for 2.2's "Play matches with a friend" (profiles/athena.js) and the Battle Pass's
  // friend XP boost (profiles/seasons.js matchXpBoosts; 🟡 Epic's "playing with friends" read as a friend on the squad): the report names no
  // teams, but a team's players share its place (CoreV2 gives those who left before it was out the team's), so in a
  // playlist of teams, the others of the report with the player's place are their squad (🟡).
  const soloPlaylist = 2;
  // The players the player's match held: their session's room (MaxPlayers), else a Battle Royale lobby's.
  const matchPlayersOf = (accountId, build, source) => {
    const session = source ? source.session : reportSession(sessions, accountId, build);
    const room = source?.match ? source.match.room : (session?.maxPublicPlayers ?? 0) + (session?.maxPrivatePlayers ?? 0);
    return room > 0 ? room : defaultMatchPlayers;
  };
  const squadFriendsOf = (playlistId, results, accountId, place) => {
    if (playlistId === soloPlaylist || !context.friends) return 0;
    const friends = new Set(context.friends.accepted(accountId));
    return results.filter((other) => other?.accountId !== accountId && other?.place === place && friends.has(other.accountId)).length;
  };
  // The Recent Players list (friends/store.js): the squad the player played this match with, a team's players sharing
  // its place as squadFriendsOf reads it. 🟡 Epic's list was the players of your matches it heard of; a report names
  // only the team that is out, so its other teams aren't known here.
  const recordRecentPlayers = (playlistId, results, result) => {
    if (playlistId === soloPlaylist) return;
    context.friends?.recordRecentPlayers(result.accountId, results.filter((other) => other?.place === result.place
      && typeof other?.accountId === "string" && other.accountId !== result.accountId && accounts.get(other.accountId)).map((other) => other.accountId));
  };
  // An xpOnly result, counted once: by the report's id if it is sent again, and by the medals' day (settleCreativePlaytime), as
  // a gameserver that stopped before the quest was saved, or a second one, can have the player earn the medal again. A report that
  // arrives after the day changed takes the new day's medal.
  function recordCreativeXp(req, result, playlistId, matchId, source) {
    const accoladeXp = count(result.accoladeXp, 10000000);
    if (!accoladeXp || !matchId || !recordable(req, result.accountId)) {
      log("Battle Royale", `Creative XP skipped: ${JSON.stringify(result)}`);
      return;
    }
    const { accountId } = result;
    const build = matchBuild(accountId, req.body, source);
    const rules = resultRulesOf(playlistId, build ?? undefined, playlistNameOf(req.body, accountId, source));
    const session = openSession(profiles, accountId);
    if (rules.unrecorded || rules.rewardless || !session.hasProfile("athena") || rewardlessMatch(sessions, context.settings?.get?.() ?? {}, accountId, Date.now(), build, source)) {
      log("Battle Royale", `${accountId}'s match in playlist ${playlistId} gives no XP: ${accoladeXp} left out`);
      return;
    }
    const accolades = Array.isArray(result.accolades) ? result.accolades.slice(0, 500) : [];
    const medals = accolades.map((accolade) => String(accolade?.templateId ?? "")).join(", ");
    const day = session.profile("athena").profile.coreCreativePlaytimeDay;
    const ids = day ? [matchId, `creative:${day}:${medals}`] : [matchId];
    const athena = session.profile("athena");
    if (ids.some((id) => stats.countedMatch(accountId, id) || matchHeld(athena.profile, id))) {
      log("Battle Royale", `${accountId}'s Creative XP ${matchId} (${medals}) was counted already`);
      return;
    }
    const bpMultiplier = currentBattlePassConfig()?.xpMultiplier ?? 1.0;
    const give = () => {
      takeUpSeason(session);
      const { seasonXp } = giveMatchXp(session, { matchEarnedXp: Math.floor(accoladeXp * bpMultiplier), accolades, restedXp: count(result.restedXp, 10000000), bpMultiplier },
        superchargedXpOf(session));
      log("Battle Royale", `${accountId} earned ${medals} in Creative: ${seasonXp} season XP`);
    };
    if (build) inBuild(build, give);
    else inProfileSeason(session.profile("athena").profile, give);
    for (const id of ids) holdMatch(athena, id, null);
    session.commit();
    for (const id of ids) stats.rememberMatch(accountId, id, null);
    notifyProfiles(context, session);
  }

  router.post(recordResultsPath, auth, resultsBody, (req, res) => {
    const playlistId = playlistOf(req.body);
    const results = Array.isArray(req.body?.results) && Number.isInteger(playlistId) && playlistId > 0 ? req.body.results : [];
    const countWins = req.body?.countWins === true;
    const matchId = typeof req.body?.matchId === "string" && matchIdPattern.test(req.body.matchId) ? req.body.matchId : null;
    const rewards = context.settings?.get?.() ?? {};
    const answered = [];
    const source = sourceOf(sessions, req);
    const recordOne = (result) => {
      if (result?.xpOnly === true) {
        recordCreativeXp(req, result, playlistId, matchId, source);
        return;
      }
      const place = count(result?.place, 1000);
      const kills = count(result?.kills, 1000);
      const secondsAlive = count(result?.secondsAlive, 24 * 60 * 60);
      const playersOutlived = count(result?.playersOutlived, 0x7fffffff);
      const questKills = kills === null ? null : questKillsOf(rewards, kills, result?.botKills);
      if (!place || kills === null || secondsAlive === null || !recordable(req, result.accountId)) {
        log("Battle Royale", `Result skipped: ${JSON.stringify(result)}`);
        return;
      }
      // The guided tutorial (PongooDev/CoreV2#912) and Playground (events/ltms.js resultRulesOf) count for nothing. The player is
      // answered with nothing gained, as a custom match's is below.
      const rules = resultRulesOf(playlistId, matchBuild(result.accountId, req.body, source) ?? undefined, playlistNameOf(req.body, result.accountId, source));
      if (rules.unrecorded) {
        const session = openSession(profiles, result.accountId);
        log("Battle Royale", `${result.accountId} played playlist ${playlistId}, which counts for nothing: no stats, XP or challenge progress`);
        // The tutorial has bSaveToRecentGameList false, and is played alone.
        recordRecentPlayers(playlistId, results, result);
        if (session.hasProfile("athena")) answered.push({ ...nothingGained(result.accountId), profileRevision: session.revision("athena") });
        return;
      }
      // A gameserver that got no answer (this backend stopped, or took too long) sends its report again: a player's match counts
      // once, and is answered as it was. A report without a match id (an older CoreV2) can't be told from the next match's.
      const counted = stats.countedMatch(result.accountId, matchId);
      if (counted) {
        log("Battle Royale", `${result.accountId}'s result in match ${matchId} was counted already: answered again, nothing given`);
        if (counted.answer) answered.push(counted.answer);
        return;
      }
      const win = countWins && place === 1;
      const bpMultiplier = currentBattlePassConfig()?.xpMultiplier ?? 1.0;
      const accoladeXp = count(result.accoladeXp, 10000000);
      const accolades = accoladeXp === null || !Array.isArray(result.accolades) ? [] : result.accolades.slice(0, 500);
      const matchEarnedXp = Math.floor((accoladeXp ?? matchXp(playlistId, { place, kills, secondsAlive })) * bpMultiplier);
      const score = count(result.score, 1000000) ?? matchEarnedXp;
      const session = openSession(profiles, result.accountId);
      const build = matchBuild(result.accountId, req.body, source);
      const season = matchSeason(session, build);
      log("Battle Royale", `${result.accountId} placed ${place} in playlist ${playlistId} with ${kills} kills, ${secondsAlive} s alive,`
        + ` score ${score}` + (win ? " (a win)" : "") + ` in Season ${season}`);
      // The player's MMR (stats/mmr.js) moves with their own result, in every match the server reports (members of a party
      // too, against the match's MMR), the tutorial's and Playground's excepted (above): the rating Bot skill (Chapter 2) uses.
      const skill = botSkillValue(context.settings?.get().bots?.skill);
      const rating = stats.mmr(result.accountId, skill);
      const matchMmr = matchMmrOf(result.accountId, source);
      const shared = sharedModeOf(req.body, result.accountId, source);
      const statsPlaylist = statsPlaylistOf(shared, playlistId);
      const teamsOn = (on) => resultTeamsOf(playlistNameOf(req.body, result.accountId, source), playlistId, on);
      const teams = fieldTeams(place, teamsOn(build ?? currentBuild()) ?? undefined, matchPlayersOf(result.accountId, build, source));
      const mmrChanged = mmrChange({ rating, matchMmr, place, teams, kills, ...(skill === "auto" ? { k: adaptiveK(stats.adaptiveMatches(result.accountId)) } : {}) });
      const recordStats = (told, counts = true) => log("Battle Royale", `${result.accountId}'s MMR ${rating} -> ${stats.recordMatch(result.accountId, { matchId, playlistId: statsPlaylist,
        result: counts ? { place, kills, secondsAlive, playersOutlived, score, win, season } : null, mmrChange: mmrChanged, skill, answer: told })} (place ${place} of ${teams}, ${kills} kills,`
        + ` the match's MMR ${matchMmr ?? "unknown"})`);
      recordRecentPlayers(playlistId, results, result);
      // A tournament event's points (Core-Backend #263, tournaments/store.js): Solo Showdown's placement (and, by the
      // event's rules, elimination) points. 6.10's in-game tournaments (tournaments/showdown.js) score a team: the report
      // names no teams, but a team's players share its place (as squadFriendsOf above reads it), so on a Showdown playlist
      // the players of the report with this place are the team, its eliminations theirs together, and each is told with
      // the XMPP message their client asks its window's history on (com.epicgames.tournaments.complete; 🟡 Epic's came
      // from the player's own client after the server's ClientNotifyTournamentStatsFinal: that a service message is
      // taken the same way isn't seen in a running client).
      const showdown = isShowdownPlaylist(playlistId);
      // A team event outside the Events tab (Core-Backend #625) scores the same way, without the message.
      const asTeam = showdown || isTeamEventPlaylist(playlistId);
      const team = asTeam ? results.filter((other) => other?.place === result.place && typeof other?.accountId === "string" && accounts.get(other.accountId)) : [];
      const teamKills = asTeam ? team.reduce((total, other) => total + (count(other.kills, 1000) ?? 0), 0) : kills;
      // A team lasted until its last player was out.
      const teamSeconds = asTeam ? Math.max(secondsAlive, ...team.map((other) => count(other.secondsAlive, 24 * 60 * 60) ?? 0)) : secondsAlive;
      // Epic's events of the build's season (Core-Backend #517, tournaments/epicseason.js) score the same way. A match scores in
      // the one event it was entered for (tournaments/entries.js).
      const scoredBuild = build ?? (Object.hasOwn(buildVersions, currentBuild()) ? currentBuild() : null);
      const only = showdown && scoredBuild ? context.tournamentEntries.eventOf(result.accountId, playlistId, scoredBuild, team.map((other) => other.accountId), new Date(), matchIdIn(req)) ?? "" : null;
      const builtIn = showdown && scoredBuild ? epicSeasonEvents(scoredBuild, new Date(), context.tournaments) : [];
      const prizeNotes = [];
      for (const { eventId, points } of context.tournaments?.recordResult(result.accountId, playlistId,
        { place, kills: teamKills, secondsAlive: teamSeconds, matchId, team: team.map((other) => other.accountId),
          build: scoredBuild, builtIn, only }) ?? []) {
        log("Battle Royale", `${result.accountId} scored ${points} points in tournament event ${eventId}`);
        if (showdown) context.xmpp?.notify(result.accountId, tournamentsCompleteMessage, {});
        // The event's points prizes the player now reaches (#361, tournaments/payouts.js), once each, saved with the match and
        // noted as given after that.
        const event = context.tournaments.get(eventId);
        if (event) payPlayerOnSession(context.tournaments, event, session, (note) => prizeNotes.push(note));
      }
      // Seasons 8's, 9's and X's Arena (Core-Backend #420, #442, #462, tournaments/arena.js): the match's Hype, by the division the
      // player held in the build's season, for the team's place and eliminations together (the team as above: the report's
      // players of this place).
      const arenaBuild = build ?? (Object.hasOwn(buildVersions, currentBuild()) ? currentBuild() : null);
      const arenaMode = context.arena ? arenaModeOf(playlistId, arenaBuild) : null;
      if (arenaMode) {
        const mates = results.filter((other) => other?.place === result.place && typeof other?.accountId === "string");
        const teamKills = mates.reduce((total, other) => total + (count(other.kills, 1000) ?? 0), 0);
        const arenaSeason = arenaSeasonOf(arenaBuild);
        const { division } = context.arena.get(result.accountId, arenaSeason);
        // A player who left the match alive (leftAlive) earns none, as they lose its XP and challenge progress (the owner's rule);
        // their bus fare is still paid, and their team keeps its place and all its eliminations.
        const leftAlive = result.leftAlive === true;
        const hype = arenaMatchPoints(arenaMode, division, leftAlive ? { place: Infinity, teamKills: 0 } : { place, teamKills }, undefined, arenaSeason);
        const record = context.arena.record(result.accountId, { matchId, points: hype }, arenaSeason);
        if (record) log("Battle Royale", `${result.accountId} earned ${hype} Hype in Season ${arenaSeason}'s Arena ${arenaMode} (division ${division + 1}): ${record.hype} Hype, division ${record.division + 1}${leftAlive ? " (left the match alive)" : ""}`);
      }
      // A custom matchmaking key's match (Core-Backend #186) gives no V-Bucks, season XP or challenge progress while the
      // admin panel's "Custom matches give no challenge progress or rewards" is on (its default), as Epic's custom matches
      // gave none; its stats above still count. The player's end-of-match screen is answered with nothing gained.
      // So does a mode whose playlist gives none (Battle Lab, Party Royale, 10.40's Combine: events/ltms.js resultRulesOf).
      const customMatch = rewardlessMatch(sessions, rewards, result.accountId, Date.now(), build, source);
      if (customMatch || rules.rewardless) {
        log("Battle Royale", `${result.accountId}'s match was ${customMatch ? `a custom match (key ${customKeyOf(sessions, result.accountId, Date.now(), build, source)})` : `in playlist ${playlistId}, which gives no rewards`}: no V-Bucks, XP or challenge progress`);
        const answer = session.hasProfile("athena") ? nothingGained(result.accountId) : null;
        if (answer) noteMatchEnd(session.profile("athena"));
        session.commit();
        // Its stats still count, as they did before the rewards.
        for (const note of prizeNotes) note();
        const told = answer ? { ...answer, profileRevision: session.revision("athena") } : null;
        recordStats(told);
        if (told) answered.push(told);
        return;
      }
      // The report's first sending saved the player's profiles but not the stats.
      const held = session.hasProfile("athena") ? matchHeld(session.profile("athena").profile, matchId) : undefined;
      if (held) {
        const told = held.answer ? { ...held.answer, profileRevision: session.revision("athena") } : null;
        recordStats(told, !rules.noStats);
        if (told) answered.push(told);
        return;
      }
      const vbucks = payMatchVbucks(session, rewards, matchId, playlistId, { place, kills }, build ?? undefined);
      if (vbucks) log("Battle Royale", `${result.accountId} earned ${vbucks} V-Bucks in match ${matchId}`);
      let answer = null;
      const progress = () => {
        // The match's XP and challenges count in its build's season, whichever lobby opened the profile last.
        takeUpSeason(session);
        const before = progressOf(session);
        const squadFriends = squadFriendsOf(playlistId, results, result.accountId, place);
        recordMatchProgress(session, playlistId, { playlistTag: shared?.playlistTag ?? null, place, kills: questKills, squadFriends,
          side: sideOf(result), maxTeamSize: teamsOn(currentBuild())?.maxTeamSize ?? null, contextTags: req.body?.contextTags,
          sourceTags: result.sourceTags });
        const supercharged = superchargedXpOf(session);
        const { seasonXp, medalXp } = giveMatchXp(session, { matchEarnedXp, accolades, restedXp: accoladeXp === null ? null : count(result.restedXp, 10000000),
          bpMultiplier, withFriends: squadFriends > 0 }, supercharged);
        // 12.21's "random" saved loadout (profiles/cosmeticlocker.js): the one worn counts the match, the next is worn.
        advanceRandomAthenaLoadout(session);
        // The umbrellas a first win in the season gives, for the end-of-match screen to show as unlocked (#373); a playlist
        // in a default's place (Fortnitemares, the Ice Storm: events/ltms.js takesDefaultsPlace, #464) gives them too.
        // A mode's own first-win reward (Mando's Bounty's Beskar Umbrella) comes the same way.
        const victory = place === 1 ? awardVictory(session, shared?.playlistName ?? playlistId, isMainPlaylist(playlistId) || takesDefaultsPlace(playlistId)) : [];
        const sources = rewardSources();
        const awards = accoladeXp === null ? matchXpAwards(playlistId, { place, kills, secondsAlive })
          : [{ rewardSource: sources.MatchXP ?? sources.Medals, xp: seasonXp - medalXp }, { rewardSource: sources.Medals, xp: medalXp }].filter(({ xp }) => xp > 0);
        answer = rewardResult(session, result.accountId, before, awards, seasonXp, victory, squadFriends > 0);
      };
      if (session.hasProfile("athena")) {
        if (build) inBuild(build, progress);
        // A report naming no build is read in the season the player's profile is in (profiles/seasons.js).
        else inProfileSeason(session.profile("athena").profile, progress);
        holdMatch(session.profile("athena"), matchId, answer);
        noteMatchEnd(session.profile("athena"));
      }
      // A live event's playlist can keep out of the stats (events/ltms.js noStats: The Device).
      // Saved after the profile's progress, so a win the profile is set up for the first time by this report doesn't
      // reach it as an earlier won season: that would grant its umbrellas while the profile loads, before awardVictory
      // can answer them as the end-of-match screen's FirstWin items (#373). And after the profile is saved: a profile that can't be
      // saved leaves nothing counted, so the report sent again doesn't count the match a second time.
      session.commit();
      for (const note of prizeNotes) note();
      const told = answer ? { ...answer, profileRevision: session.revision("athena") } : null;
      recordStats(told, !rules.noStats);
      if (told) answered.push(told);
      notifyProfiles(context, session);
    };
    // One player whose files can't be read or saved doesn't keep the others of the report from their match. The report is answered
    // as failed, and so sent again, only when another try can help: a damaged file stays damaged.
    let failed = null;
    for (const result of results) {
      try {
        recordOne(result);
      } catch (error) {
        console.error(`${result?.accountId}'s result in match ${matchId} couldn't be recorded: ${error.stack}`);
        if (!(error instanceof DamagedJsonError)) failed = error;
      }
    }
    if (failed) throw failed;
    res.json({ results: answered });
  });

  return router;
}
