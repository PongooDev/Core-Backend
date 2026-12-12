import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventsDownload } from "../src/tournaments/eventsservice.js";
import { epicSeasonEligible, epicSeasonEvents, epicSeasonEventsBySeason, epicSeasonImageFiles, epicSeasonImagePath } from "../src/tournaments/epicseason.js";
import { hasShowdown, serveShowdownImage, showdownTicket, tournamentInformationFor } from "../src/tournaments/showdown.js";
import { createTournamentStore, leaderboardOf, matchPoints, scoringOf, tournamentPlaylists } from "../src/tournaments/store.js";
import { seasonMoment } from "../src/store/itemshop.js";

// Core-Backend #517 (12.10) and #502 (11.31): the Compete tab skips every event with a divisionRank window (the Arena), so
// with only the Arena it showed "We're having trouble retrieving data from the Events Neural Network". Epic's own events of
// the season (its content page's 2020 entries) are listed on the season's replay clock.
const v851 = "6165369";
const v941 = "7609292";
const v1000 = "7658179";
const v1040 = "9380822";
const v1131 = "10800459";
const v1210 = "11883027";
const v1221 = "12353830";
const now = new Date("2026-12-10T20:00:00.000Z");
const dayMs = 24 * 60 * 60 * 1000;

function withStore(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-epicseason-"));
  try {
    return run(createTournamentStore(dataDir));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

const compete = (download) => download.events.filter((event) => event.eventWindows.every((window) => window.metadata?.divisionRank === undefined));

test("Chapter 2 Season 2's tournament playlists exist for 12.00 to 12.21", () => {
  assert.deepEqual(tournamentPlaylists.filter(({ id }) => id.startsWith("tournamentS12")).map(({ id, playlistId }) => [id, playlistId]),
    [["tournamentS12Solo", 58082], ["tournamentS12Duos", 58083], ["tournamentS12Squads", 58084], ["tournamentS12Trios", 58085]]);
  assert.deepEqual([v1210, v1221].map(hasShowdown), [true, true]);
});

test("12.10's download has Compete tiles: Epic's Season 2 events on the Duos tournament playlist, with their leagues", () => {
  const download = eventsDownload("ann", v1210, { region: "NAE", platform: "Windows" }, now, null);
  const tiles = compete(download);
  assert.ok(tiles.length >= 3, "the Compete tab isn't empty");
  assert.ok(tiles.some((event) => event.eventId === "epicgames_s12_dailycup_duos"));
  const daily = tiles.find((event) => event.eventId === "epicgames_s12_dailycup_duos");
  assert.ok(daily.eventWindows.some((window) => Date.parse(window.beginTime) <= now.getTime() && now.getTime() < Date.parse(window.endTime)),
    "the Daily Duos Cup has a session on now");
  assert.deepEqual(daily.eventWindows[0].requireAllTokens, [], "open to everyone");
  const template = download.templates.find((own) => own.eventTemplateId === "epicgames_s12_dailycup_duos");
  assert.equal(template.playlistId, "Playlist_ShowdownTournament_Duos");
  const cup = tiles.find((event) => event.eventId === "epicgames_s12_cc_contenders_round1");
  assert.deepEqual(cup.eventWindows[0].requireAllTokens, ["ARENA_S12_Division5"], "Contender League");
  assert.ok(cup.eventWindows.every((window) => new Date(Date.parse(window.beginTime) - Date.parse(now.toISOString())
    + seasonMoment(now, null, 12).getTime()).getUTCDay() === 4), "every Thursday of the replay");
});

test("an FNCS week is on the replay's days of Epic's, and asks for Champion League", () => {
  const event = epicSeasonEvents(v1210, now).find((own) => own.id === "epicgames_s12_fncs_week1_large");
  if (!event) return; // past its listing in this cycle of the replay
  const moment = seasonMoment(now, null, 12).getTime();
  assert.deepEqual(event.windows.map((window) => Date.parse(window.startsAt) - now.getTime() + moment),
    [Date.parse("2020-03-21T00:00:00.000Z"), Date.parse("2020-03-22T00:00:00.000Z")]);
  assert.ok(event.windows.every((window) => Date.parse(window.endsAt) - Date.parse(window.startsAt) === dayMs));
  assert.deepEqual(event.epic.requireAllTokens, ["ARENA_S12_Division8"]);
});

test("the content page has Epic's own entry for each, with its pictures served by the backend", () => {
  const entries = tournamentInformationFor(v1210, now, null, "http://127.0.0.1:5711").tournament_info.tournaments;
  const daily = entries.find((entry) => entry.tournament_display_id === "epicgames_s12_dailycup_duos");
  assert.equal(daily.long_format_title, "Daily Duos Cup");
  assert.equal(daily.title_line_2, "Duos Cup");
  assert.match(daily.poster_front_image, /^http:\/\/127\.0\.0\.1:5711\/content\/api\/tournament-images\/12BR_Competitive_In-Game_DailyDuoCup_Poster_Front-/);
  for (const name of epicSeasonImageFiles) assert.ok(fs.existsSync(epicSeasonImagePath(name)), name);
  const name = daily.poster_front_image.split("/").at(-1);
  let sent = null;
  const res = { setHeader() {}, status() { return this; }, end() {}, send(body) { sent = body; } };
  serveShowdownImage({ params: { name } }, res);
  assert.ok(sent?.length > 1000, "served");
});

test("a full duo can queue for today's Daily Duos Cup and its matches score, kept by the store", () => withStore((store) => {
  const daily = epicSeasonEvents(v1210, now, store).find((own) => own.id === "epicgames_s12_dailycup_duos");
  const today = daily.windows.find((window) => Date.parse(window.startsAt) <= now.getTime() && now.getTime() < Date.parse(window.endsAt));
  const ticket = (partySize) => showdownTicket({ playlistId: 58083, tournamentId: daily.id, windowId: today.id, partySize, build: v1210,
    accountIds: ["ann", "bob"] }, now, store);
  assert.equal(ticket(2).error, undefined);
  assert.equal(ticket(2).event.id, daily.id);
  assert.equal(ticket(1).error.code, "errors.com.epicgames.fortnite.wrong_number_of_event_players");
  // A player without Contender League scores only in the open events (services/fortnite/battleroyale.js filters them).
  const open = epicSeasonEvents(v1210, now, store).filter((event) => epicSeasonEligible(event, []));
  assert.ok(open.every((event) => !event.id.includes("contenders") && !event.id.includes("fncs")));
  const scored = store.recordResult("ann", 58083, { place: 1, kills: 3, matchId: "m1", team: ["ann", "bob"], build: v1210, builtIn: open }, now);
  assert.deepEqual(scored.map(({ eventId }) => eventId), [daily.id]);
  assert.ok(epicSeasonEvents(v1210, now, store).filter((event) => epicSeasonEligible(event, ["ARENA_S12_Division5"]))
    .some((event) => event.id === "epicgames_s12_cc_contenders_round1"), "a Contender plays the Contender Cash Cup");
  assert.equal(store.list().length, 0, "nothing is added to the admin panel's events");
  const score = eventsDownload("ann", v1210, {}, now, store).scores.find((own) => own.eventId === daily.id);
  assert.equal(score.eventWindowId, today.id);
  assert.ok(score.pointsEarned > 0);
}));

test("11.31 (#502) gets Epic's Chapter 2 Season 1 events, 10.40 only Season X's", () => {
  assert.ok(compete(eventsDownload("ann", v1131, {}, now, null)).some((event) => event.eventId.startsWith("epicgames_s11_")));
  assert.ok(epicSeasonEvents(v1131, now).every((event) => event.playlist.startsWith("tournamentS11")));
  assert.ok(epicSeasonEvents(v1040, now).every((event) => event.playlist.startsWith("tournamentS10")));
});

// Core-Backend #535: Seasons 8, 9 and X from the Wayback Machine's 2019-10-13 capture of the content page.
// The real time at which the season's replay stands at an Epic moment.
const atReplay = (season, iso) => new Date(now.getTime() + Date.parse(iso) - seasonMoment(now, null, season).getTime());
const epicDays = (event, at, season) => event.windows.map((window) => new Date(Date.parse(window.startsAt) - at.getTime()
  + seasonMoment(at, null, season).getTime()).toISOString().slice(0, 10));

test("8.51 lists the World Cup Online Opens on Season 8's days, each asking for Champion League (Division 7)", () => {
  const at = atReplay(8, "2019-04-13T12:00:00.000Z");
  const events = epicSeasonEvents(v851, at);
  const week1 = events.find((event) => event.id === "epicgames_online_open_week1");
  assert.equal(week1.playlist, "tournamentS8Solo");
  assert.deepEqual(epicDays(week1, at, 8), ["2019-04-13", "2019-04-14"]);
  assert.deepEqual(week1.epic.requireAllTokens, ["ARENA_S8_Division7"]);
  assert.equal(week1.display.title_line_2, "WEEK 1");
  assert.equal(events.find((event) => event.id === "epicgames_online_open_week2").playlist, "tournamentS8Duos");
  assert.ok(events.every((event) => /^epicgames_(online_open_week[1-4]|luxe_cup_duos|worldcup_warmup_duos)$/.test(event.id)),
    "only Season 8's weeks and its cups still listed (two weeks after their last day)");
  assert.ok(compete(eventsDownload("ann", v851, {}, at, null)).some((event) => event.eventId === "epicgames_online_open_week1"), "an Events tab tile");
});

test("9.41 lists the Online Opens' weeks 5 to 10, Season 9's Champion League", () => {
  const at = atReplay(9, "2019-05-18T12:00:00.000Z");
  const events = epicSeasonEvents(v941, at);
  const week6 = events.find((event) => event.id === "epicgames_online_open_week6");
  assert.deepEqual(epicDays(week6, at, 9), ["2019-05-18", "2019-05-19"]);
  assert.deepEqual(week6.epic.requireAllTokens, ["ARENA_S9_Division7"]);
  assert.ok(events.every((event) => /^epicgames_online_open_week([5-9]|10)$/.test(event.id)), "only Season 9's weeks");
});

test("10.40 lists Season X's Champion Series weeks and Cash Cups, 10.00 without the Trios ones", () => {
  const at = atReplay(10, "2019-08-17T12:00:00.000Z");
  const events = epicSeasonEvents(v1040, at);
  const week1 = events.find((event) => event.id === "epicgames_s10_fncs_week1_large");
  assert.equal(week1.playlist, "tournamentS10Trios");
  assert.deepEqual(epicDays(week1, at, 10), ["2019-08-17", "2019-08-18"]);
  assert.deepEqual(week1.epic.requireAllTokens, ["ARENA_S10_Division8"]);
  const contenders = events.find((event) => event.id === "epicgames_s10_cc_contenders_solo");
  assert.deepEqual(contenders.epic.requireAllTokens, ["ARENA_S10_Division5"]);
  assert.ok(epicDays(contenders, at, 10).every((day) => new Date(`${day}T00:00:00Z`).getUTCDay() === 3), "every Wednesday");
  assert.ok(events.some((event) => event.id === "epicgames_s10_cc_trios"));
  const on1000 = epicSeasonEvents(v1000, at).map((event) => event.id);
  assert.ok(on1000.includes("epicgames_s10_cc_champions_solo"));
  assert.ok(on1000.every((id) => !id.includes("fncs") && id !== "epicgames_s10_cc_trios"), "10.00 has no Trios tournament playlist");
});

test("an Online Open's content page entry has Epic's texts and its PNG back poster, served as a PNG", () => {
  const at = atReplay(8, "2019-04-13T12:00:00.000Z");
  const entry = tournamentInformationFor(v851, at, null, "http://127.0.0.1:5711").tournament_info.tournaments
    .find((own) => own.tournament_display_id === "epicgames_online_open_week1");
  assert.equal(entry.long_format_title, "Fortnite World Cup Qualifier");
  const name = entry.poster_back_image.split("/").at(-1);
  assert.match(name, /^BackPoster_OnlineOpen_Solo-.*\.png$/);
  const headers = {};
  let sent = null;
  const res = { setHeader(key, value) { headers[key] = value; }, status() { return this; }, end() {}, send(body) { sent = body; } };
  serveShowdownImage({ params: { name } }, res);
  assert.equal(headers["Content-Type"], "image/png");
  assert.deepEqual([...sent.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

// Core-Backend #554: Season 8's Weekend Cash Cups, on the days of Epic's official rules, with their points.
test("8.51 lists Season 8's Weekend Cash Cups on Epic's days, with their leagues and Epic's points", () => {
  const at = atReplay(8, "2019-03-16T12:00:00.000Z");
  const events = epicSeasonEvents(v851, at);
  const scallywag = events.find((event) => event.id === "epicgames_scallywag_cup_duos");
  assert.equal(scallywag.playlist, "tournamentS8Duos");
  assert.deepEqual(epicDays(scallywag, at, 8), ["2019-03-16", "2019-03-17"]);
  assert.deepEqual(scallywag.epic.requireAllTokens, [], "the Gauntlet Test Event isn't served: open to everyone");
  const blackheart = events.find((event) => event.id === "epicgames_blackheart_cup_solo");
  assert.equal(blackheart.playlist, "tournamentS8Solo");
  assert.deepEqual(epicDays(blackheart, at, 8), ["2019-03-23", "2019-03-24"]);
  const luxe = events.find((event) => event.id === "epicgames_luxe_cup_duos");
  assert.deepEqual(epicDays(luxe, at, 8), ["2019-03-30", "2019-03-31"]);
  assert.deepEqual(luxe.epic.requireAllTokens, ["ARENA_S8_Division4"], "Contender League");
  const warmup = events.find((event) => event.id === "epicgames_worldcup_warmup_duos");
  assert.deepEqual(epicDays(warmup, at, 8), ["2019-04-06", "2019-04-07"]);
  assert.deepEqual(warmup.epic.requireAllTokens, ["ARENA_S8_Division6"], "Division 6");
  assert.equal(luxe.display.title_line_1, "LUXE");
  // "Victory Royale: 10 Points, 2nd - 3rd: 7 Points, 4th - 7th: 5 Points, 8th - 12th: 3 Points, Each Elimination: 1 Point"
  const points = (place, kills) => matchPoints(scoringOf(luxe), { place, kills });
  assert.deepEqual([points(1, 0), points(3, 2), points(7, 0), points(12, 1), points(13, 4)], [10, 9, 5, 4, 4]);
  // The online opens' week 1 keeps the in-game preset.
  assert.equal(events.find((event) => event.id === "epicgames_online_open_week1").scoring, null);
  const tiles = compete(eventsDownload("ann", v851, {}, at, null)).map((event) => event.eventId);
  assert.ok(tiles.includes("epicgames_scallywag_cup_duos") && tiles.includes("epicgames_blackheart_cup_solo"), "Compete tiles");
});

test("a Season 8 cup's content page entry has Epic's texts and pictures, its PNG poster served as a PNG", () => {
  const at = atReplay(8, "2019-03-16T12:00:00.000Z");
  const entry = tournamentInformationFor(v851, at, null, "http://127.0.0.1:5711").tournament_info.tournaments
    .find((own) => own.tournament_display_id === "epicgames_scallywag_cup_duos");
  assert.equal(entry.title_line_1, "SCALLYWAG");
  for (const image of [entry.poster_front_image, entry.poster_back_image, entry.playlist_tile_image]) {
    assert.ok(epicSeasonImageFiles.has(image.split("/").at(-1)), image);
    assert.ok(fs.existsSync(epicSeasonImagePath(image.split("/").at(-1))), image);
  }
  const headers = {};
  let sent = null;
  const res = { setHeader(key, value) { headers[key] = value; }, status() { return this; }, end() {}, send(body) { sent = body; } };
  serveShowdownImage({ params: { name: entry.poster_front_image.split("/").at(-1) } }, res);
  assert.equal(headers["Content-Type"], "image/png");
  assert.deepEqual([...sent.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test("every season's Epic events are listed with their season and builds, a match scoring in them (the admin panel's list)", () => withStore((store) => {
  const at = atReplay(8, "2019-03-16T12:00:00.000Z");
  const events = epicSeasonEventsBySeason(at, store);
  const scallywag = events.find((event) => event.id === "epicgames_scallywag_cup_duos");
  assert.equal(scallywag.season, 8);
  assert.deepEqual(scallywag.builds, [5625478, 6165369], "8.20 to 8.51");
  assert.ok(events.some((event) => event.season === 12), "the other seasons' too");
  const running = epicSeasonEvents(v851, at, store).find((event) => event.id === "epicgames_scallywag_cup_duos");
  store.recordResult("ann", running.playlistId, { place: 1, kills: 3, build: v851, builtIn: [running] }, at);
  const listed = epicSeasonEventsBySeason(at, store).find((event) => event.id === "epicgames_scallywag_cup_duos");
  assert.equal(leaderboardOf(listed)[0].points, 13);
}));

// Core-Backend #556: the Solid Gold Squads Cash Cup's entry is ready, but with no days of Epic's it isn't listed by itself.
test("the Solid Gold Squads Cash Cup has Epic's entry and pictures but no days, so no build lists it by itself", () => {
  for (const name of ["ModeTile_SolidGold-1024x512-932883d2261438aaab0aa1c269a2672c36bafe7a.png",
    "SolidGold_Front-750x1080-a0d97cf85e3dadadb052faf1c88c1568de77b504.png", "SolidGold_Back-750x1080-6dfd94241d49bc242ab609c9c2aebad0701a9833.png"]) {
    assert.ok(epicSeasonImageFiles.has(name), name);
    assert.ok(fs.existsSync(epicSeasonImagePath(name)), name);
  }
  for (const day of ["2019-03-16", "2019-04-13", "2019-05-04"]) {
    const at = atReplay(8, `${day}T12:00:00.000Z`);
    assert.ok(!epicSeasonEvents(v851, at).some((event) => event.id === "epicgames_cashcup_solidgoldsquads1"), day);
  }
});
