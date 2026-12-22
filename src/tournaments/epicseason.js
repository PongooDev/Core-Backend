import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { currentSettings, hasLtm, ltms } from "../events/ltms.js";
import { seasonHistoryStart, seasonMoment, seasonReplayDays } from "../store/itemshop.js";
import { arenaSeasonOf, divisionToken, hasFixedArena } from "./arena.js";
import { defaultInGameRuleset, validateWindows } from "./store.js";

// Epic's own Compete tab tournaments of Chapter 2 Seasons 1 and 2 (Core-Backend #517, and #502 on 11.31), and of Seasons 8,
// 9 and X (#535).
//
// Why they are needed. 12.10's Compete tab (UFortShowdownScreen; read in 12.21's exe, CL-12353830, image base
// 0xffff80095d730000) makes a tile for each downloaded event (its tile list 0xffff80096259E020, from the tournament manager's
// events 0xffff80095F88D410) but skips every event one of whose windows has a metadata "divisionRank" (0xffff80095F8A4690,
// the key 0xffff80095D9DD810): the Arena's divisions (tournaments/arena.js) are never tiles. With nothing else the list is
// empty and the screen shows its Overlay_NoTournamentContent, "We're having trouble retrieving data from the Events Neural
// Network" (events/ltms.js has the same finding on 10.40). Epic's service always had the season's cups and Champion Series
// in that list, so a player of 11.x or 12.x opened the tab on tournaments, not on that error.
//
// Where the data comes from. Epic's tournament texts, colours and pictures are its content page's tournamentinformation
// entries: the Wayback Machine's capture of fortnitecontent-website-prod07's pages/fortnite-game of 2020-07-15 still holds
// every Chapter 2 Season 1 and 2 entry (epicseason.json: each entry as captured, its pictures by file name; the pictures,
// from Epic's CDN, each named with its SHA-1, are images/epic). The days are each entry's own schedule_info ("March 21st -
// 22nd", "Every Thursday"), on the season's replay clock (store/itemshop.js seasonMoment), so an FNCS week is on in the
// same days of the replay as it was in the season. Only Epic's open events of each season are served: the Champion Series'
// warmup and weeks (their later rounds and finals were by invitation), the Contender Cash Cup, and the open-to-all
// series (Season 1's Friday Nite Fortnite and Hype Nites, Season 2's Daily Duos Cup); the creators', partners' and test
// events of the capture are not. Each requires what its entry says: Contender League (Division V, the Season X ladder
// tournaments/arena.js serves both seasons) or Champion League (Division VIII) as the window's requireAllTokens, which the
// client reads to lock the event (division tokens: tournaments/arena.js arenaTokensOf).
// 🟡 Not in the capture, Core's choices: each session is the whole day of the replay (Epic's session hours per region aren't
// recorded); the "large" regions' FNCS days are served to every region; a weekly series is listed with its sessions of the
// week before and the week after the replay's day, a daily one with three days each side (Epic's list had the next ones); the playlist is the one its
// entry's mode names (Playlist_ShowdownTournament_*); scoring is the in-game tournaments' (tournaments/store.js
// defaultInGameRuleset: Epic's Chapter 2 points tables aren't recorded); the event ids are epicgames_<the entry's id>, as
// Epic's ids began; announced on the replay's first day.
// Seasons 8, 9 and X (#535). The only capture of the content page from 2019 is the Wayback Machine's of 2019-10-13 (Season
// X's last day; none of the events service's from 2019 exists): its tournamentinformation still holds every entry since
// Season 7, so the same entries (epicseason.json, pictures in images/epic) serve them. Season 8: the Fortnite World Cup
// Online Opens' weeks 1 to 4 (13 April to 5 May 2019); Season 9: weeks 5 to 10 (11 May to 21 June, week 10's days as its
// entry gives them); each Champion League, Season 8's and 9's the seventh division (tournaments/arena.js: 6 and on). Season
// X: the Champion Series' weeks 1 to 5 (Trios, Champion League, Division VIII) and the weekly Cash Cups (Contender's Solo on
// Wednesdays, Champion's Solo on Thursdays, Champion's Trios on Fridays). Not served: Season 9's Trios Cash Cups (9.x has
// no Trios tournament playlist), the Xbox-only cup, the World Cup and Pro-Am finals, the Season X Finals (by invitation),
// the Japanese STAGE:0 qualifier and the test events.
// Season 8's Weekend Cash Cups (#554). Their entries carry prize texts, not dates; Epic's official rules give the days
// (the Wayback Machine's capture of epicgames.com/fortnite/competitive's Scallywag Cup rules of 2019-03-30 also holds the
// Blackheart and Luxe Cups' rules): the Scallywag Cup (Duos) on 16 and 17 March 2019, the Blackheart Cup (Solo) on 23 and
// 24 March, the Luxe Cup (Duos) on 30 and 31 March, each a Semi-Finals and a Finals day, scored "Victory Royale: 10 Points,
// 2nd - 3rd: 7 Points, 4th - 7th: 5 Points, 8th - 12th: 3 Points, Each Elimination: 1 Point" (cashCupMarch2019). The
// Fortnite World Cup Warmup (Duos) on 6 and 7 April 2019: 🟡 its rules page (2019-03-29) isn't captured with its text, so
// the days are the press's of the time; its scoring is the Luxe Cup's, the cup before it. Each needs what its entry says:
// Scallywag's and Blackheart's a top 3% in the Gauntlet Test Event (6 to 23 March 2019, before the Arena), which Core
// doesn't serve, so 🟡 they are open to everyone; Luxe's Contender League; the Warmup's "Division 6" (rank 5). They are served from
// 8.20, the first build with the tournament playlists (events/ltms.js tournamentS8*): the Scallywag and Blackheart Cups
// were played on 8.10 and 8.11, which have none, so a replay that is on their days lists them on 8.20 to 8.51 only.
// The Solid Gold Squads Cash Cup (#556): its entry (cashcup_solidgoldsquads1, which the 2019-10-13 capture holds; the
// reporter's copy, pictures from Epic's CDN, the SHA-1 in each name the file's own) needs Champion League and is Squads, but
// it has no days: its schedule_info is empty, and no rules page, Wayback capture (its tile's first is 2019-10-04) or press
// record of them was found (searched again for #556). So it has no days here (null) and is listed only when the admin
// panel gives it times (#557, epicEventOverrides); its scoring is then the in-game preset. 🟡 Season 8 is the reporter's:
// Solid Gold Squads was also an LTM of 9.30, so the cup may be Season 9's.
// 🟡 The Season X Cash Cups are on every week of the replay, as Season 11's weekly ones (the capture
// says "Every Wednesday" but not since when).
// The host's changes (#557): the admin panel can turn an event off, move all its sessions by some hours (start it earlier),
// or give it times of its own in place of Epic's days, saved per event as settings epicEventOverrides
// (validateEpicEventOverride) and applied here when the events are made, Epic's data the default for everything not
// changed. That is Core's (Epic's service had no such thing); the panel shows what is changed (epicEventCatalog).
// Each event is listed, played and scored as an admin panel event is (tournaments/showdown.js, eventsservice.js): its players'
// matches are kept by the tournament store (builtInPlayers, recordResult's builtIn).

const imageDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "images", "epic");
const entries = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "epicseason.json"), "utf8"));
// The pictures this module serves (tournaments/showdown.js serveShowdownImage).
export const epicSeasonImageFiles = new Set(Object.values(entries).flatMap((entry) => Object.values(entry.images)));
export const epicSeasonImagePath = (name) => path.join(imageDir, name);

const dayMs = 24 * 60 * 60 * 1000;
// The first division (rank) of an Arena league: Seasons 8 and 9 had seven divisions (Contender IV to VI, Champion VII),
// Season X on ten (Contender V to VII, Champion VIII to X).
const leagueRanks = { contender: [3, 4], champion: [6, 7], division6: [5, null] };
const leagueRankOf = (league, season) => leagueRanks[league][hasFixedArena(season) ? 1 : 0];
const contender = "contender";
const champion = "champion";
const division6 = "division6";
// Epic's points of Season 8's Weekend Cash Cups (their official rules, above), as an event's own scoring
// (tournaments/store.js validateScoring's shape).
const cashCupMarch2019 = { placementPoints: [[1, 10], [3, 7], [7, 5], [12, 3]], pointsPerElimination: 1 };
// Epic's points of Chapter 2 Season 3's cups (their official rules, at 13 below). An elimination is a point, "capped at 20 elimination
// points per match": a step for each of the first 20.
const cappedEliminations = { pointsPerElimination: 0, eliminationPoints: Array.from({ length: 20 }, (_, index) => [index + 1, 1]) };
const soloSummer2020 = { placementPoints: [[1, 14], [2, 11], [3, 10], [5, 9], [10, 8], [15, 7], [20, 6], [25, 5], [30, 4], [40, 3], [50, 2], [75, 1]],
  ...cappedEliminations };
const triosSummer2020 = { placementPoints: [[1, 14], [2, 11], [3, 9], [4, 8], [5, 7], [6, 6], [8, 5], [10, 4], [13, 3], [17, 2], [25, 1]], ...cappedEliminations };
// 🟡 Places 25 to 27 weren't in the extract: 2, between its 3 and its 1. No cap was seen in this table's.
const dailyTriosSummer2020 = { placementPoints: [[1, 35], [2, 29], [3, 26], [4, 23], [5, 20], [6, 17], [9, 14], [12, 11], [15, 9], [18, 7], [21, 5], [24, 3], [27, 2],
  [30, 1]], pointsPerElimination: 1 };
// [entry id, the mode's tournament playlist (events/ltms.js tournamentS<season><mode>), the Arena league it requires
// or null, its days: dates of Epic's calendar, or {weekdays: [0 Sunday .. 6 Saturday]}, or "daily", or {daily: [first, last]} (every day
// from one date to another), or null (none recorded), and Epic's points
// where they are recorded (else the in-game tournaments' preset)].
const schedules = {
  8: [
    ["scallywag_cup_duos", "Duos", null, ["2019-03-16", "2019-03-17"], cashCupMarch2019],
    ["blackheart_cup_solo", "Solo", null, ["2019-03-23", "2019-03-24"], cashCupMarch2019],
    ["luxe_cup_duos", "Duos", contender, ["2019-03-30", "2019-03-31"], cashCupMarch2019],
    ["worldcup_warmup_duos", "Duos", division6, ["2019-04-06", "2019-04-07"], cashCupMarch2019],
    ["online_open_week1", "Solo", champion, ["2019-04-13", "2019-04-14"]],
    ["online_open_week2", "Duos", champion, ["2019-04-20", "2019-04-21"]],
    ["online_open_week3", "Solo", champion, ["2019-04-27", "2019-04-28"]],
    ["online_open_week4", "Duos", champion, ["2019-05-04", "2019-05-05"]],
    ["cashcup_solidgoldsquads1", "Squads", champion, null]
  ],
  9: [
    ["online_open_week5", "Solo", champion, ["2019-05-11", "2019-05-12"]],
    ["online_open_week6", "Duos", champion, ["2019-05-18", "2019-05-19"]],
    ["online_open_week7", "Solo", champion, ["2019-05-25", "2019-05-26"]],
    ["online_open_week8", "Duos", champion, ["2019-06-01", "2019-06-02"]],
    ["online_open_week9", "Solo", champion, ["2019-06-08", "2019-06-09"]],
    ["online_open_week10", "Duos", champion, ["2019-06-20", "2019-06-21"]]
  ],
  10: [
    ["s10_fncs_week1_large", "Trios", champion, ["2019-08-17", "2019-08-18"]],
    ["s10_fncs_week2_large", "Trios", champion, ["2019-08-24", "2019-08-25"]],
    ["s10_fncs_week3_large", "Trios", champion, ["2019-08-31", "2019-09-01"]],
    ["s10_fncs_week4_large", "Trios", champion, ["2019-09-07", "2019-09-08"]],
    ["s10_fncs_week5_large", "Trios", champion, ["2019-09-14", "2019-09-15"]],
    ["s10_cc_contenders_solo", "Solo", contender, { weekdays: [3] }],
    ["s10_cc_champions_solo", "Solo", champion, { weekdays: [4] }],
    ["s10_cc_trios", "Trios", champion, { weekdays: [5] }]
  ],
  11: [
    ["s11_fncs_warmup", "Squads", contender, ["2019-10-25", "2019-10-26", "2019-10-27"]],
    ["s11_fncs_week1_large", "Squads", contender, ["2019-11-02", "2019-11-03"]],
    ["s11_fncs_week2_large", "Squads", champion, ["2019-11-09", "2019-11-10"]],
    ["s11_fncs_week3_large", "Squads", champion, ["2019-11-16", "2019-11-17"]],
    ["s11_fncs_week4_large", "Squads", champion, ["2019-11-23", "2019-11-24"]],
    ["s11_cc_contenders_solo", "Solo", contender, { weekdays: [4] }],
    ["s11_fnf", "Squads", null, { weekdays: [5] }],
    ["s11_hypenight_squads", "Squads", null, { weekdays: [6] }],
    ["s11_hypenight_solos_level1", "Solo", null, { weekdays: [5, 6] }]
  ],
  12: [
    ["s12_fncs_warmup", "Duos", contender, ["2020-03-13", "2020-03-14", "2020-03-15"]],
    ["s12_fncs_week1_large", "Duos", champion, ["2020-03-21", "2020-03-22"]],
    ["s12_fncs_week2_large", "Duos", champion, ["2020-03-28", "2020-03-29"]],
    ["s12_fncs_week3_large", "Duos", champion, ["2020-04-04", "2020-04-05"]],
    ["s12_fncs_week4_large", "Duos", champion, ["2020-04-10", "2020-04-11"]],
    ["s12_cc_contenders_round1", "Duos", contender, { weekdays: [4] }],
    ["s12_dailycup_duos", "Duos", null, "daily"]
  ],
  // Chapter 2 Season 3's (13.00). Texts and pictures: the capture of 2020-07-15 above, and the content page's next one, of 2020-11-08,
  // which still holds the season's later entries (the Champion Series, the Champion and Platform Cash Cups, the solo Daily Hype Cup).
  // Pictures from Epic's CDN (fetched 2026-12-21 and 22, owner's standing OK), those without a hash named with their SHA-1.
  // Days and points: Epic's rules pages of the season (fortnite.com/news: cash-cups-, daily-trios-cups-, hype-nite- and
  // fncs-chapter-2-season-3-official-rules) and its schedule (fortnite-competitive-updates---chapter-2-season-3), read as search
  // extracts only: Cash Cups on Wednesdays from 15 July to 12 August, Platform Cash Cups on Thursdays from 16 July to 13 August, Hype
  // Nite on 28 June and on Sundays from 19 July to 16 August, the Champion Series' qualifiers on 1, 2, 8 and 9 August, daily cups
  // from 14 July to 21 August (the Hype Cup for Trios to 24 July, then Solo). The Daily Trios Cup needs the Contender League.
  // 🟡 The Daily Trios Cup's points are those from 25 July on (to 24 July Epic used the Cash Cups' table): an event has one table here.
  // 🟡 Every match counts (Epic: at most ten a session, seven in a qualifier): countedMatches is an event's, not a session's.
  // 🟡 The Contender Cash Cup, Hype Nite (Open and Contender Leagues) and the Hype Cups (Open League) kept higher leagues out: the tokens
  // a window asks for can't, so higher leagues may play them. The Champion Cash Cup is listed before the Contender one, so a
  // Champion player's match is entered for theirs (eventsservice.js enteredWindowOf). The Platform Cash Cup is the PC one, every Core player's platform. Not
  // served: Hype Nite+ (300 Hype bus fare), the season finals (by invitation), the #FreeFortnite Cup (points for time survived), and
  // the creators', partners', phone makers', invitational and test events.
  13: [
    ["s13_fncs_qual1_large", "Solo", champion, ["2020-08-01"], soloSummer2020],
    ["s13_fncs_qual2_large", "Solo", champion, ["2020-08-02"], soloSummer2020],
    ["s13_fncs_qual3_large", "Solo", champion, ["2020-08-08"], soloSummer2020],
    ["s13_fncs_qual4_large", "Solo", champion, ["2020-08-09"], soloSummer2020],
    ["s13_cc_champion", "Trios", champion, ["2020-07-15", "2020-07-22", "2020-07-29", "2020-08-05", "2020-08-12"], triosSummer2020],
    ["s13_cc_contender", "Trios", contender, ["2020-07-15", "2020-07-22", "2020-07-29", "2020-08-05", "2020-08-12"], triosSummer2020],
    ["s13_platformcup_pc", "Solo", contender, ["2020-07-16", "2020-07-23", "2020-07-30", "2020-08-06", "2020-08-13"], soloSummer2020],
    ["s13_dailycc_trios", "Trios", contender, { daily: ["2020-07-14", "2020-08-21"] }, dailyTriosSummer2020],
    ["s13_daily_hypecup", "Trios", null, { daily: ["2020-07-14", "2020-07-24"] }, triosSummer2020],
    ["s13_daily_hypecup_solo", "Solo", null, { daily: ["2020-07-25", "2020-08-21"] }, soloSummer2020],
    ["s13_hypenite_solo1", "Solo", null, ["2020-06-28", "2020-07-19", "2020-07-26", "2020-08-02", "2020-08-09", "2020-08-16"], soloSummer2020]
  ]
};
const recurringSpanDays = 7;
const dailySpanDays = 3;
const listedAfterEndMs = 14 * dayMs;

export const epicSeasonEventId = (entryId) => `epicgames_${entryId}`;
// Whether a player holding tokens (their events service tokens, tournaments/eventsservice.js eventsPlayerOf) may play an
// event: its window's requireAllTokens, which Epic's service checked too. A match scores only in the events it may.
export const epicSeasonEligible = (event, tokens) => (event.epic?.requireAllTokens ?? []).every((token) => tokens.includes(token));

// The Epic days (ms, UTC midnight) a schedule has within [from, to).
function epicDaysOf(days, from, to) {
  if (days === null) return [];
  if (Array.isArray(days)) return days.map((day) => Date.parse(`${day}T00:00:00.000Z`)).filter((day) => day >= from && day < to);
  const list = [];
  const [first, last] = (days.daily ?? []).map((day) => Date.parse(`${day}T00:00:00.000Z`));
  for (let day = Math.ceil(from / dayMs) * dayMs; day < to; day += dayMs) {
    if (days.daily ? day >= first && day <= last : days === "daily" || days.weekdays.includes(new Date(day).getUTCDay())) list.push(day);
  }
  return list;
}

const stamp = (ms) => new Date(ms).toISOString().slice(0, 13).replace(/[-T]/g, "");
// An admin's time: to the minute, as two of them may start in one hour.
const minuteStamp = (ms) => new Date(ms).toISOString().slice(0, 16).replace(/[-T:]/g, "");
const hourMs = 60 * 60 * 1000;

// The admin panel's change to one of Epic's events (#557), checked: {enabled, offsetHours, windows}, each optional.
// enabled false takes the event off every build; offsetHours (a whole number, up to 30 days either way) moves each of
// Epic's sessions by that many hours, negative to start earlier; windows ([{startsAt, endsAt}], as an admin event's times,
// tournaments/store.js validateWindows) replaces Epic's days with those times. Throws an Error with the reason.
export const maxEpicOffsetHours = 24 * 30;
export function validateEpicEventOverride(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("A change is {enabled, offsetHours, windows}.");
  const result = {};
  if (input.enabled !== undefined && input.enabled !== null) {
    if (typeof input.enabled !== "boolean") throw new Error("enabled is true or false.");
    if (!input.enabled) result.enabled = false;
  }
  if (input.offsetHours !== undefined && input.offsetHours !== null && input.offsetHours !== "") {
    const hours = Number(input.offsetHours);
    if (!Number.isInteger(hours) || Math.abs(hours) > maxEpicOffsetHours) throw new Error(`The move is a whole number of hours, at most ${maxEpicOffsetHours} either way.`);
    if (hours) result.offsetHours = hours;
  }
  if (Array.isArray(input.windows) && input.windows.length) {
    if (result.offsetHours) throw new Error("Give either a move or times of its own, not both.");
    const list = validateWindows(input.windows.map((window) => ({ startsAt: window?.startsAt, endsAt: window?.endsAt })));
    if (list.some((window) => !window.startsAt || !window.endsAt)) throw new Error("Each time needs a start and an end.");
    result.windows = list.map(({ startsAt, endsAt }) => ({ startsAt, endsAt }));
  }
  return result;
}

// A season's Epic events now, in the tournament store's event shape (tournaments/store.js create), each window a day of
// the replay: the replay's moment m stands for now, so Epic's day d is now + (d - m). served(ltmId): whether the event's
// tournament playlist is served. players: the store's. overrides: settings epicEventOverrides (#557); withDisabled: also
// the events the admin turned off (the panel's list).
function seasonEvents(season, now, store, served, overrides = {}, withDisabled = false) {
  const schedule = schedules[season];
  if (!schedule) return [];
  const moment = seasonMoment(now, null, season).getTime();
  const real = (epicMs) => now.getTime() + (epicMs - moment);
  // This cycle of the replay, in Epic's time: its first day (the events' announcement) to its last.
  const begins = seasonHistoryStart(season);
  const ends = begins + seasonReplayDays(season) * dayMs;
  return schedule.flatMap(([entryId, mode, league, days, scoring = null]) => {
    const ltmId = `tournamentS${season}${mode}`;
    if (!served(ltmId) || !entries[entryId]) return [];
    const override = overrides?.[entryId] ?? null;
    if (override?.enabled === false && !withDisabled) return [];
    const id = epicSeasonEventId(entryId);
    let windows;
    if (override?.windows?.length) {
      windows = override.windows.map(({ startsAt, endsAt }) => ({ id: `${id}_${minuteStamp(Date.parse(startsAt))}`, startsAt, endsAt }));
    } else {
      const span = (days === "daily" || days?.daily ? dailySpanDays : recurringSpanDays) * dayMs;
      const from = Array.isArray(days) ? begins : Math.max(begins, moment - span);
      const to = Array.isArray(days) ? ends : Math.min(ends, moment + span);
      const shift = (override?.offsetHours ?? 0) * hourMs;
      windows = epicDaysOf(days, from, to).map((day) => ({ id: `${id}_${stamp(real(day) + shift)}`, startsAt: new Date(real(day) + shift).toISOString(),
        endsAt: new Date(real(day + dayMs) + shift).toISOString() }));
    }
    // Listed until two weeks after its last session, as an admin panel event (tournaments/showdown.js listedAfterEndMs).
    if (!windows.length || Date.parse(windows.at(-1).endsAt) + listedAfterEndMs <= now.getTime()) return [];
    const { display } = entries[entryId];
    return [{
      id,
      name: display.long_format_title,
      playlist: ltmId,
      playlistId: ltms.find((ltm) => ltm.id === ltmId).playlistId,
      epic: { entryId, images: entries[entryId].images, requireAllTokens: league === null ? [] : [divisionToken(leagueRankOf(league, season), season)],
        ...(override ? { override } : {}) },
      ruleset: defaultInGameRuleset,
      scoring,
      payoutTable: null,
      startsAt: null,
      endsAt: null,
      windows,
      // Announced on the replay's first day, or at the first session when the admin's times or move put it earlier.
      createdAt: new Date(Math.min(real(begins), Date.parse(windows[0].startsAt))).toISOString(),
      endedAt: null,
      display,
      players: store?.builtInPlayers?.(id) ?? {}
    }];
  });
}

const overridesOf = (settingsValue) => settingsValue?.epicEventOverrides ?? {};

// The build's season's Epic events now, those whose tournament playlist the build has, with the admin's changes (#557).
// None while the admin's switch for all of them is off (settings epicSeasonEventsEnabled, #561); the admin's own events and the
// Arena / Hype leagues aren't Epic season events and aren't affected.
export const epicSeasonEvents = (build, now = new Date(), store = null, settingsValue = currentSettings()) =>
  settingsValue?.epicSeasonEventsEnabled === false ? [] : seasonEvents(arenaSeasonOf(build), now, store, (ltmId) => hasLtm(ltmId, build), overridesOf(settingsValue));

// Every season's Epic events now, each with its season and the builds its tournament playlist is on (the admin panel's
// Tournaments page, #554: they aren't the store's, so its list of the admin's events never had them), those turned off
// too (#557).
export const epicSeasonEventsBySeason = (now = new Date(), store = null, settingsValue = currentSettings()) => Object.keys(schedules).map(Number)
  .flatMap((season) => seasonEvents(season, now, store, () => true, overridesOf(settingsValue), true)
    .map((event) => ({ ...event, season, builds: ltms.find((ltm) => ltm.id === event.playlist).builds })));

// Every Epic event Core has (#557, the admin panel's editor), listed now or not: its season, mode and league, Epic's days
// (dates of Epic's calendar, {weekdays}, "daily", or null for none recorded) and the admin's change, if any.
export const epicEventCatalog = (settingsValue = currentSettings()) => Object.entries(schedules).flatMap(([season, schedule]) =>
  schedule.filter(([entryId]) => entries[entryId]).map(([entryId, mode, league, days]) => ({
    entryId,
    id: epicSeasonEventId(entryId),
    season: Number(season),
    mode,
    league,
    name: entries[entryId].display.long_format_title,
    title: [entries[entryId].display.title_line_1, entries[entryId].display.title_line_2].filter(Boolean).join(" "),
    days,
    override: overridesOf(settingsValue)[entryId] ?? null
  })));
export const isEpicEventEntry = (entryId) => Boolean(entries[entryId]) && Object.values(schedules).some((schedule) => schedule.some(([own]) => own === entryId));
