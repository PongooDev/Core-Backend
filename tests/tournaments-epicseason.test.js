import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventsDownload } from "../src/tournaments/eventsservice.js";
import { epicSeasonEligible, epicSeasonEvents, epicSeasonImageFiles, epicSeasonImagePath } from "../src/tournaments/epicseason.js";
import { hasShowdown, serveShowdownImage, showdownTicket, tournamentInformationFor } from "../src/tournaments/showdown.js";
import { createTournamentStore, tournamentPlaylists } from "../src/tournaments/store.js";
import { seasonMoment } from "../src/store/itemshop.js";

// Core-Backend #517 (12.10) and #502 (11.31): the Compete tab skips every event with a divisionRank window (the Arena), so
// with only the Arena it showed "We're having trouble retrieving data from the Events Neural Network". Epic's own events of
// the season (its content page's 2020 entries) are listed on the season's replay clock.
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

test("11.31 (#502) gets Epic's Chapter 2 Season 1 events, 10.40 none of them", () => {
  assert.ok(compete(eventsDownload("ann", v1131, {}, now, null)).some((event) => event.eventId.startsWith("epicgames_s11_")));
  assert.ok(epicSeasonEvents(v1131, now).every((event) => event.playlist.startsWith("tournamentS11")));
  assert.deepEqual(epicSeasonEvents(v1040, now), []);
});
