import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventsDownload } from "../src/tournaments/eventsservice.js";
import { hasShowdown, showdownRuntimeOptions, showdownTicket, tournamentInformationFor } from "../src/tournaments/showdown.js";
import { createTournamentStore, tournamentPlaylists } from "../src/tournaments/store.js";

// Season X's in-game tournaments (Core-Backend #465): 10.00's to 10.40's Playlist_ShowdownTournament_Solo, _Duos and _Squads
// (58082 to 58084) and 10.10's _Trios (58085). 10.40's Compete tab (UFortShowdownScreen, 0xffff8008966504D0) makes a tile for
// each downloaded event that has no window with a metadata.divisionRank (0xffff8008942A5C40), so the Arena alone left it
// empty ("trouble retrieving data from the Events Neural Network"); an admin event of one of these is listed there.
const v941 = "7609292";
const v1000 = "7704164";
const v1010 = "7955722";
const v1040 = "9380822";
const created = new Date("2026-12-01T07:00:00.000Z");
const during = new Date("2026-12-01T08:00:00.000Z");
// Epic's own events of the season (tournaments/epicseason.js, #535) are listed as well; these checks are about the others.
const withoutEpicSeason = (list) => list.filter((own) => !/^epicgames_(?!Arena_)/.test(own.eventId ?? own.eventTemplateId ?? own.tournament_display_id));

function withStore(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-sxtournaments-"));
  try {
    return run(createTournamentStore(dataDir));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test("Season X's tournament playlists are the admin panel's for 10.00 to 10.40, Trios from 10.10", () => {
  const ids = tournamentPlaylists.filter(({ id }) => id.startsWith("tournamentS10")).map(({ id, playlistId, inGame }) => [id, playlistId, inGame]);
  assert.deepEqual(ids, [["tournamentS10Solo", 58082, true], ["tournamentS10Duos", 58083, true], ["tournamentS10Squads", 58084, true],
    ["tournamentS10Trios", 58085, true]]);
  assert.deepEqual([v941, v1000, v1010, v1040].map(hasShowdown), [true, true, true, true]);
});

test("10.40's download lists a Season X tournament before the Arena, with no divisionRank, and its content page entry", () => withStore((store) => {
  const cup = store.create({ name: "Trios Cash Cup", playlist: "tournamentS10Trios" }, created);
  store.create({ name: "Season 9 Cup", playlist: "tournamentS9Solo" }, created);
  const download = eventsDownload("ann", v1040, { region: "NAE", platform: "Windows" }, during, store);
  assert.deepEqual(withoutEpicSeason(download.events).map((event) => event.eventId), [cup.id, "epicgames_Arena_S10_Solo", "epicgames_Arena_S10_Trios"]);
  assert.equal(withoutEpicSeason(download.templates)[0].playlistId, "Playlist_ShowdownTournament_Trios");
  assert.equal(withoutEpicSeason(download.events)[0].eventWindows[0].metadata?.divisionRank, undefined, "a Compete tile");
  assert.ok(withoutEpicSeason(download.events).slice(1).every((event) => event.eventWindows.every((window) => Number.isInteger(window.metadata.divisionRank))), "the Arena isn't");
  const entries = tournamentInformationFor(v1040, during, store).tournament_info.tournaments;
  assert.equal(entries.find((entry) => entry.tournament_display_id === cup.id)?.title_line_1, "Trios Cash Cup");
  assert.deepEqual(withoutEpicSeason(eventsDownload("ann", v1000, {}, during, store).events).map((event) => event.eventId), ["epicgames_Arena_S10_Solo", "epicgames_Arena_S10_Trios"],
    "10.00 has no Trios tournament playlist");
  assert.deepEqual(eventsDownload("ann", v941, {}, during, store).events.map((event) => event.eventId).filter((id) => id === cup.id), [], "9.41 keeps Season 9's");
}));

test("a Season X Trios ticket takes a full trio, and 10.40's hotfix asks for the list every lobby", () => withStore((store) => {
  const cup = store.create({ name: "Trios Cash Cup", playlist: "tournamentS10Trios" }, created);
  const code = (partySize) => showdownTicket({ playlistId: 58085, tournamentId: cup.id, windowId: cup.id, partySize, build: v1040 }, during, store).error?.code ?? null;
  assert.equal(code(3), null);
  assert.equal(code(2), "errors.com.epicgames.fortnite.wrong_number_of_event_players");
  assert.equal(showdownRuntimeOptions(v1040, {}, during, store)[0], "ShowdownTournamentCacheExpirationHours=0");
}));
