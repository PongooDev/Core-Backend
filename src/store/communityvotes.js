import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { currentBuild } from "../builds/context.js";
import { McpError } from "../errors.js";
import { athenaCosmetics } from "../gamedata/athena.js";
import { readJsonOrSetAside, writeJson } from "../json-file.js";
import { bundleLimits, currentShopConfig, featuredDisplayAsset, itemShopOffers, seasonMoment, seasonOfBuild, seasonStart, shopDay, soldBefore } from "./itemshop.js";

// Community Choice, the item shop's vote (Core-Backend #592): three outfits, "ONE VOTE EVERY DAY" that can't be undone, and the winner
// in the shop for a day (the texts of 14.20's ComModalTutorialPopup). Update v10.30 brought it (CL-8569414). What the client reads,
// from 14.20 (CL-14354056, image base 0xFFFF80092AE50000); the two structs are the same in the exes of 10.40, 11.21, 12.00, 12.61 and
// 13.40, and 10.30 to 10.31 weren't checked:
// - The timeline's "community-votes" channel (0xFFFF80092D8131D0), FFortCommunityVotesState {ElectionId, Candidates (whole
//   FCatalogOffers), ElectionEnds, NumWinners, WinnerStateHours}. The shop's section and its tab show with two candidates or more, from
//   the state's arrival to ElectionEnds + WinnerStateHours (0xFFFF80093046F920, 0xFFFF8009304888F0); voting closes in the client five
//   minutes before ElectionEnds (0xFFFF80093046F9F0). UFortRuntimeOptions' EnableCommunityVotingScreen switches the tab.
// - The athena stat vote_data, FCommunityVoteInfo {ElectionId, VoteHistory {offerId: {VoteCount, FirstVoteAt, LastVoteAt}},
//   LastVoteGranted, VotesRemaining} (0xFFFF80092CED86B0; one of another election counts as none). The counts it shows are the player's
//   own. At UTC midnight the client adds a vote by itself until its next answer (0xFFFF80093047E2B0, 0xFFFF800930465C30).
// - A vote is the client command ApplyVote {offerId} on athena (0xFFFF80092DF8E060).
// - The winner is the "CommunityVoteWinners" storefront's offer whose offerId is a candidate's (0xFFFF800930466D00, 0xFFFF80093046FB90).
export const communityVoteBuild = 8569414;
export const winnersStorefront = "CommunityVoteWinners";
const dayMs = 24 * 60 * 60 * 1000;
const winnerHours = 24;

// Epic's four votes, by the day of the season's shop they opened with (the Fortnite Wiki's Community Choice page). Each winner, listed
// first, was sold the day the vote ended: the Community Choice sections of tools/itemshop/raw's season10.json and season11.json (14 and
// 28 September, 7 and 27 November 2019). A build that lacks one of the three has no vote.
const outfit = (id) => `AthenaCharacter:${id}`;
export const epicVotes = {
  10: [
    { opens: "2019-09-12", ends: "2019-09-14", outfits: [["cid_131_athena_commando_m_warpaint", 1500], ["cid_266_athena_commando_f_llamarider", 1500], ["cid_132_athena_commando_m_venus", 2000]] },
    { opens: "2019-09-26", ends: "2019-09-28", outfits: [["cid_554_athena_commando_f_militiamascotcuddle", 1500], ["cid_543_athena_commando_m_llamahero", 1500], ["cid_553_athena_commando_m_brightgunnerremix", 1200]] }
  ],
  11: [
    { opens: "2019-11-06", ends: "2019-11-07", outfits: [["cid_611_athena_commando_m_weepingwoods", 1200], ["cid_577_athena_commando_f_codsquadplaid", 1200], ["cid_607_athena_commando_m_jetski", 1200]] },
    { opens: "2019-11-26", ends: "2019-11-27", outfits: [["cid_612_athena_commando_f_streetopspink", 1200], ["cid_618_athena_commando_m_forestdweller", 1500], ["cid_623_athena_commando_m_frogman", 1200]] }
  ]
};

// The admin panel's setting: "dates", Epic's votes on their days of the season's replay and none in any other season; "on", those and
// votes of Core's own all through every season, on outfits the host picks or drawn ones; "off".
export const communityVoteModes = ["dates", "on", "off"];
export const defaultCommunityVoteMode = "dates";
export const communityVoteModeValue = (value) => (communityVoteModes.includes(value) ? value : undefined);

// The host's own outfits for "on": up to three [templateId, price], the rest of the three drawn; none, all are drawn. Kept as
// [{since, outfits}], one entry. A vote of Core's own opens at since, when the host picked other outfits or switched "on": the one
// that was on ends there, with its votes and its winner's day, as its outfits aren't the new one's. A new price alone changes no vote.
export const maxCommunityVoteOutfits = 3;
export const communityVoteOutfitsValue = (value) => {
  const outfits = value === null ? [] : value;
  return Array.isArray(outfits) && outfits.length <= maxCommunityVoteOutfits
    && outfits.every((entry) => Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string" && /^AthenaCharacter:\w+$/i.test(entry[0])
      && Number.isInteger(entry[1]) && entry[1] >= 1 && entry[1] <= bundleLimits.maxPrice)
    && new Set(outfits.map(([id]) => id.toLowerCase())).size === outfits.length ? outfits : undefined;
};
export const loadCommunityVoteOutfits = (value) => (Array.isArray(value)
  ? value.filter((change) => Number.isFinite(Date.parse(change?.since)) && communityVoteOutfitsValue(change.outfits))
    .map(({ since, outfits }) => ({ since, outfits })).slice(-1) : []);
export function changeCommunityVoteOutfits([kept] = [], outfits = kept?.outfits ?? [], switchedOn = false, now = new Date()) {
  const ids = (entries = []) => entries.map(([id]) => id.toLowerCase()).join();
  if (!switchedOn && ids(kept?.outfits) === ids(outfits)) return kept ? [{ since: kept.since, outfits }] : [];
  return [{ since: now.toISOString(), outfits }];
}

let modeProvider = () => defaultCommunityVoteMode;
let outfitsProvider = () => [];
let ballots = createCommunityVoteStore(null);
export function configureCommunityVotes({ mode, outfits, store } = {}) {
  modeProvider = typeof mode === "function" ? mode : () => defaultCommunityVoteMode;
  outfitsProvider = typeof outfits === "function" ? outfits : () => [];
  ballots = store ?? createCommunityVoteStore(null);
}

// The votes cast, <dataDir>/communityvotes.json {<electionId>: {ends, accounts: {<accountId>: {<offerId>: {voteCount, firstVoteAt,
// lastVoteAt}}}}}. An election's are kept for a month after it ends.
export function createCommunityVoteStore(dataDir) {
  const file = dataDir ? path.join(dataDir, "communityvotes.json") : null;
  let data = null;
  const load = () => (data ??= file ? readJsonOrSetAside(file, "the votes cast so far are gone") : {});
  return {
    of: (electionId, accountId) => load()[electionId]?.accounts?.[accountId] ?? {},
    counts(electionId) {
      const totals = {};
      for (const history of Object.values(load()[electionId]?.accounts ?? {})) {
        for (const [offerId, { voteCount }] of Object.entries(history)) totals[offerId] = (totals[offerId] ?? 0) + voteCount;
      }
      return totals;
    },
    cast({ electionId, ends }, accountId, offerId, now) {
      const elections = load();
      for (const [id, election] of Object.entries(elections)) if (Date.parse(election.ends) + 30 * dayMs < now.getTime()) delete elections[id];
      const { accounts } = (elections[electionId] ??= { ends: new Date(ends).toISOString(), accounts: {} });
      const history = (accounts[accountId] ??= {});
      const at = now.toISOString();
      history[offerId] = { voteCount: (history[offerId]?.voteCount ?? 0) + 1, firstVoteAt: history[offerId]?.firstVoteAt ?? at, lastVoteAt: at };
      if (file) writeJson(file, elections);
    }
  };
}

// The outfits' offers as the shop sells them, with their art and back blings.
const offersOf = (entries, now) => itemShopOffers(now, { mode: "custom", custom: { featured: entries, daily: [] } }).BRWeeklyStorefront;

// 🟡 Core's own votes ("on"): one every three days from the season's start, or from the shop day the host last picked outfits on, two days of voting as Epic's first had and the winner's day.
// Its outfits were in Epic's shop before ("WHICH ONE WILL MAKE A COMEBACK?", 14.20's ComModalPopup): of the season so far and the one
// before it, not on sale in those days, with featured art when enough have it. Each outfit is ranked by a hash of its own, so builds of
// a season draw the same three where their data has them.
const voteDays = 2;
const cycleDays = voteDays + 1;
const rank = (seed, id) => crypto.createHash("sha256").update(`${seed}:${id}`).digest("hex");

function drawnEntries(start, season, config, picked = []) {
  const cosmetics = athenaCosmetics();
  const onSale = new Set(Array.from({ length: cycleDays }, (_, day) => shopDay(new Date(start + day * dayMs), config, season))
    .flatMap(({ featured, daily }) => [...featured, ...daily]).concat(picked).map(([id]) => id.toLowerCase()));
  const pool = soldBefore(new Date(start), config, season).filter(([id, , { firstBuild = 0 }]) =>
    cosmetics[id]?.class === "AthenaCharacterItemDefinition" && Number(currentBuild()) >= firstBuild && !onSale.has(id.toLowerCase()));
  const withArt = pool.filter(([id]) => featuredDisplayAsset(id));
  const seed = `${season}:${new Date(start).toISOString().slice(0, 10)}`;
  return (withArt.length >= 3 ? withArt : pool).map((entry) => [rank(seed, entry[0].toLowerCase()), entry])
    .sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, 3).map(([, entry]) => entry);
}

// The host's outfits of a vote, filled up with drawn ones. A build that lacks one of them draws all three.
const pickedOutfits = () => (outfitsProvider() ?? []).at(-1)?.outfits ?? [];
const sellsPicked = (picked, now) => picked.length > 0 && offersOf(picked, now).length === picked.length;
function ownEntries(start, season, config) {
  const picked = pickedOutfits();
  return sellsPicked(picked, new Date(start)) ? [...picked, ...drawnEntries(start, season, config, picked)].slice(0, 3) : drawnEntries(start, season, config);
}

function electionOf({ start, ends, entries, epic }, season) {
  const candidates = offersOf(entries, new Date(start));
  if (candidates.length < 3) return null;
  // Builds that vote on the same outfits share the election.
  const outfits = rank("", candidates.map(({ offerId }) => offerId).join()).slice(0, 8);
  return { electionId: `core_s${season}_${new Date(start).toISOString().slice(0, 10)}_${outfits}`, start, ends, closes: ends + winnerHours * 3600000, epic, candidates };
}

const midnight = (date) => Date.parse(`${date}T00:00:00Z`);
let drawn = null;

// The requesting build's vote now, its voting days or its winner's day, or null.
export function currentElection(now = new Date(), config = currentShopConfig(), season = seasonOfBuild()) {
  const mode = communityVoteModeValue(modeProvider()) ?? defaultCommunityVoteMode;
  if (mode === "off" || Number(currentBuild()) < communityVoteBuild) return null;
  const time = now.getTime();
  // Epic's follow the season's replay, which only the shop's history shows.
  const historic = config.mode === "custom" || config.mode === "random" ? [] : (epicVotes[season] ?? [])
    .map(({ opens, ends, outfits }) => ({ start: midnight(opens), ends: midnight(ends), entries: outfits.map(([id, price]) => [outfit(id), price]) }));
  const moment = historic.length ? seasonMoment(now, config, season).getTime() : 0;
  const epic = historic.find(({ start, ends }) => moment >= start && moment < ends + dayMs);
  if (epic) return electionOf({ start: epic.start + time - moment, ends: epic.ends + time - moment, entries: epic.entries, epic: true }, season);
  if (mode !== "on") return null;
  const first = seasonStart(season, now, config) + Math.max(0, Math.min(23, Number(config.rotationHour ?? 0))) * 3600000;
  const since = Date.parse((outfitsProvider() ?? []).at(-1)?.since);
  const from = since > first && since <= time ? first + Math.floor((since - first) / dayMs) * dayMs : first;
  const day = from + Math.floor((time - from) / (cycleDays * dayMs)) * cycleDays * dayMs;
  const opening = historic.length ? seasonMoment(new Date(day), config, season).getTime() : 0;
  if (historic.some((vote) => vote.start < opening + cycleDays * dayMs && vote.ends + dayMs > opening)) return null;
  // The first vote on the host's outfits opens when they are picked, during that shop day, and ends as if it had opened with it.
  const start = Math.max(day, since > first && since <= time ? since : day);
  // Every catalog and offer looks it up, so the last draw is kept.
  const key = [currentBuild(), season, start, config.mode, config.rotationHour, JSON.stringify(outfitsProvider())].join();
  if (drawn?.key !== key) {
    drawn = { key, election: electionOf({ start, ends: day + voteDays * dayMs, entries: ownEntries(day, season, config), epic: false }, season) };
  }
  return drawn.election;
}

const isVoting = (election, now) => now.getTime() < election.ends;

// The most voted candidate; a tie, or no vote at all, goes to the first listed, Epic's own winner in its votes.
export function winnerOf({ electionId, candidates }) {
  const counts = ballots.counts(electionId);
  return candidates.reduce((best, offer) => ((counts[offer.offerId] ?? 0) > (counts[best.offerId] ?? 0) ? offer : best));
}

// The day's offers with the vote's winner on its day, in its own storefront alone. Epic's own winner is among the daily items on two of
// the history's days, and is taken out there too. Without a winner's day, the offers as they are.
export function withCommunityWinner(offers, now = new Date()) {
  const election = currentElection(now);
  if (!election || isVoting(election, now)) return offers;
  const winner = winnerOf(election);
  const moved = [winner.offerId, ...(election.epic ? [election.candidates[0].offerId] : [])];
  return {
    ...Object.fromEntries(Object.entries(offers).map(([name, list]) => [name, list.filter(({ offerId }) => !moved.includes(offerId))])),
    [winnersStorefront]: [winner]
  };
}

// FFortCommunityVotesState for the timeline (services/fortnite/calendar.js), offerJson being the catalog's.
export function communityVotesState(offerJson, now = new Date()) {
  const election = currentElection(now);
  return election && {
    electionId: election.electionId,
    candidates: election.candidates.map((offer, index) => offerJson(offer, -index)),
    electionEnds: new Date(election.ends).toISOString(),
    numWinners: 1,
    winnerStateHours: winnerHours
  };
}

// A vote for each UTC day of the election so far, as the client counts them. 🟡 Unused ones are kept, also those of days before the
// player first came: whether Epic's service gave those isn't known.
const utcDay = (time) => Math.floor(time / dayMs);
function voteInfo(election, accountId, now) {
  const history = ballots.of(election.electionId, accountId);
  const last = Math.min(now.getTime(), election.ends - 1);
  const granted = utcDay(last) - utcDay(election.start) + 1;
  const used = Object.values(history).reduce((sum, { voteCount }) => sum + voteCount, 0);
  return { electionId: election.electionId, voteHistory: structuredClone(history),
    votesRemaining: isVoting(election, now) ? Math.max(0, granted - used) : 0,
    lastVoteGranted: new Date(Math.max(election.start, utcDay(last) * dayMs)).toISOString() };
}

// The player's vote_data for the election of their build, written when it differs; without one the profile is left as it is.
export function settleVoteData(session, now = new Date()) {
  const election = currentElection(now);
  if (!election) return;
  const athena = session.profile("athena");
  const info = voteInfo(election, session.accountId, now);
  if (JSON.stringify(athena.profile.stats.attributes.vote_data) !== JSON.stringify(info)) athena.setStat("vote_data", info);
}

export function castVote(session, offerId, now = new Date()) {
  const election = currentElection(now);
  // 🟡 Epic's error codes for these aren't known.
  const refuse = (message) => { throw new McpError("errors.com.epicgames.fortnite.vote_not_allowed", message); };
  if (!election || !isVoting(election, now)) refuse("There is no Community Choice vote open");
  const candidate = election.candidates.find((offer) => offer.offerId === offerId);
  if (!candidate) refuse(`${offerId} is not up for the vote`);
  if (voteInfo(election, session.accountId, now).votesRemaining < 1) refuse("You have used your votes for today");
  ballots.cast(election, session.accountId, candidate.offerId, now);
  settleVoteData(session, now);
}

// The DefaultRuntimeOptions hotfix's line. What looks like UFortRuntimeOptions' constructor sets the switch on in 14.20
// (0xFFFF80092DCA9520), and code in 12.00, 12.61 and 13.40 does too; in 10.40 and 11.21 only its setter was found, and their ini wasn't
// read. The client reads the file at login, so it is sent from the day before a vote.
export const communityVoteRuntimeOptions = (now = new Date()) => (currentElection(now) || currentElection(new Date(now.getTime() + dayMs))
  ? ["EnableCommunityVotingScreen=true"] : []);

// Whether the host's outfits are the ones voted on now, for the admin panel: null without any, or without "on"; "open"; "missing",
// the build hasn't all of them; or "epic", one of Epic's own votes is on or too near.
export function pickedOutfitsState(now, config, season) {
  const picked = pickedOutfits();
  if (!picked.length || modeProvider() !== "on" || Number(currentBuild()) < communityVoteBuild) return null;
  if (!sellsPicked(picked, now)) return "missing";
  const election = currentElection(now, config, season);
  return election && !election.epic ? "open" : "epic";
}

// The admin panel's: the vote now and its counts.
export function communityVoteStatus(now, config, season) {
  const election = currentElection(now, config, season);
  if (!election) return null;
  const counts = ballots.counts(election.electionId);
  return { voting: isVoting(election, now), ends: new Date(isVoting(election, now) ? election.ends : election.closes).toISOString(), epic: election.epic,
    winner: isVoting(election, now) ? null : winnerOf(election).title,
    candidates: election.candidates.map(({ offerId, templateId, title }) => ({ templateId, name: title, votes: counts[offerId] ?? 0 })) };
}
