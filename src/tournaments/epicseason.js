import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hasLtm, ltms } from "../events/ltms.js";
import { seasonHistoryStart, seasonMoment, seasonReplayDays } from "../store/itemshop.js";
import { arenaSeasonOf, divisionToken } from "./arena.js";
import { defaultInGameRuleset } from "./store.js";

// Epic's own Compete tab tournaments of Chapter 2 Seasons 1 and 2 (Core-Backend #517, and #502 on 11.31).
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
// Each event is listed, played and scored as an admin panel event is (tournaments/showdown.js, eventsservice.js): its players'
// matches are kept by the tournament store (builtInPlayers, recordResult's builtIn).

const imageDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "images", "epic");
const entries = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "epicseason.json"), "utf8"));
// The pictures this module serves (tournaments/showdown.js serveShowdownImage).
export const epicSeasonImageFiles = new Set(Object.values(entries).flatMap((entry) => Object.values(entry.images)));
export const epicSeasonImagePath = (name) => path.join(imageDir, name);

const dayMs = 24 * 60 * 60 * 1000;
const contender = 4;
const champion = 7;
// [entry id, the mode's tournament playlist (events/ltms.js tournamentS<season><mode>), the Arena league it requires
// (a division's rank) or null, its days: dates of Epic's calendar, or {weekdays: [0 Sunday .. 6 Saturday]}, or "daily"].
const schedules = {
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
  if (Array.isArray(days)) return days.map((day) => Date.parse(`${day}T00:00:00.000Z`)).filter((day) => day >= from && day < to);
  const list = [];
  for (let day = Math.ceil(from / dayMs) * dayMs; day < to; day += dayMs) {
    if (days === "daily" || days.weekdays.includes(new Date(day).getUTCDay())) list.push(day);
  }
  return list;
}

const stamp = (ms) => new Date(ms).toISOString().slice(0, 13).replace(/[-T]/g, "");

// The build's season's Epic events now, in the tournament store's event shape (tournaments/store.js create), each window
// a day of the replay: the replay's moment m stands for now, so Epic's day d is now + (d - m). players: the store's.
export function epicSeasonEvents(build, now = new Date(), store = null) {
  const season = arenaSeasonOf(build);
  const schedule = schedules[season];
  if (!schedule) return [];
  const moment = seasonMoment(now, null, season).getTime();
  const real = (epicMs) => now.getTime() + (epicMs - moment);
  // This cycle of the replay, in Epic's time: its first day (the events' announcement) to its last.
  const begins = seasonHistoryStart(season);
  const ends = begins + seasonReplayDays(season) * dayMs;
  return schedule.flatMap(([entryId, mode, league, days]) => {
    const ltmId = `tournamentS${season}${mode}`;
    if (!hasLtm(ltmId, build) || !entries[entryId]) return [];
    const span = (days === "daily" ? dailySpanDays : recurringSpanDays) * dayMs;
    const from = Array.isArray(days) ? begins : Math.max(begins, moment - span);
    const to = Array.isArray(days) ? ends : Math.min(ends, moment + span);
    const epicDays = epicDaysOf(days, from, to);
    // Listed until two weeks after its last session, as an admin panel event (tournaments/showdown.js listedAfterEndMs).
    if (!epicDays.length || epicDays.at(-1) + dayMs + listedAfterEndMs <= moment) return [];
    const id = epicSeasonEventId(entryId);
    const windows = epicDays.map((day) => ({ id: `${id}_${stamp(real(day))}`, startsAt: new Date(real(day)).toISOString(), endsAt: new Date(real(day + dayMs)).toISOString() }));
    const { display } = entries[entryId];
    return [{
      id,
      name: display.long_format_title,
      playlist: ltmId,
      playlistId: ltms.find((ltm) => ltm.id === ltmId).playlistId,
      epic: { entryId, images: entries[entryId].images, requireAllTokens: league === null ? [] : [divisionToken(league, season)] },
      ruleset: defaultInGameRuleset,
      scoring: null,
      payoutTable: null,
      startsAt: null,
      endsAt: null,
      windows,
      createdAt: new Date(real(begins)).toISOString(),
      endedAt: null,
      display,
      players: store?.builtInPlayers?.(id) ?? {}
    }];
  });
}
