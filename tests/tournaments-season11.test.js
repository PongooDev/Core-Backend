import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventsDownload } from "../src/tournaments/eventsservice.js";
import { hasShowdown, showdownRuntimeOptions, showdownTicket, tournamentInformationFor } from "../src/tournaments/showdown.js";
import { createTournamentStore, tournamentPlaylists } from "../src/tournaments/store.js";

// Chapter 2 Season 1's in-game tournaments (Core-Backend #487): 11.00's to 11.20's paks still hold Athena/Playlists/
// Showdown/Tournament's four assets, and both 11.00's and 11.20's gameservers load them. 11.20's own dump (CL-10297577) has
// Playlist_ShowdownTournament_Solo 58082, _Duos 58083, _Squads 58084 and _Trios 58085, each bIsTournament and full parties.
// An admin event of one is listed in the Compete tab beside Season 11's Arena (Solo and Squads), as Season X's were.
const v1040 = "9380822";
const v1100 = "9562734";
const v1110 = "9901083";
const v1120 = "10297577";
const created = new Date("2026-12-01T07:00:00.000Z");
const during = new Date("2026-12-01T08:00:00.000Z");

function withStore(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-c2s1tournaments-"));
  try {
    return run(createTournamentStore(dataDir));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test("Chapter 2 Season 1's tournament playlists are the admin panel's for 11.00 to 11.20", () => {
  const ids = tournamentPlaylists.filter(({ id }) => id.startsWith("tournamentS11")).map(({ id, playlistId, inGame }) => [id, playlistId, inGame]);
  assert.deepEqual(ids, [["tournamentS11Solo", 58082, true], ["tournamentS11Duos", 58083, true], ["tournamentS11Squads", 58084, true],
    ["tournamentS11Trios", 58085, true]]);
  assert.deepEqual([v1100, v1110, v1120].map(hasShowdown), [true, true, true]);
});

test("11.20's download lists a Chapter 2 tournament before the Arena, with no divisionRank, and its content page entry", () => withStore((store) => {
  const cup = store.create({ name: "Chapter 2 Solo Cup", playlist: "tournamentS11Solo" }, created);
  const download = eventsDownload("ann", v1120, { region: "NAE", platform: "Windows" }, during, store);
  // Epic's own events of the season (tournaments/epicseason.js, #517) are listed beside the admin's.
  const own = download.events.filter((event) => !event.eventId.startsWith("epicgames_s11_"));
  assert.deepEqual(own.map((event) => event.eventId), [cup.id, "epicgames_Arena_S11_Solo", "epicgames_Arena_S11_Squads"]);
  assert.equal(download.templates.find((template) => template.eventTemplateId === cup.id).playlistId, "Playlist_ShowdownTournament_Solo");
  assert.equal(own[0].eventWindows[0].metadata?.divisionRank, undefined, "a Compete tile");
  assert.ok(own.slice(1).every((event) => event.eventWindows.every((window) => Number.isInteger(window.metadata.divisionRank))),
    "the Arena isn't");
  const entries = tournamentInformationFor(v1120, during, store).tournament_info.tournaments;
  assert.equal(entries.find((entry) => entry.tournament_display_id === cup.id)?.title_line_1, "Chapter 2 Solo Cup");
  assert.deepEqual(eventsDownload("ann", v1040, {}, during, store).events.map((event) => event.eventId).filter((id) => id === cup.id), [],
    "10.40 keeps Season X's");
}));

test("a Chapter 2 Trios ticket takes a full trio, and 11.20's hotfix asks for the list every lobby", () => withStore((store) => {
  const cup = store.create({ name: "Trios Cash Cup", playlist: "tournamentS11Trios" }, created);
  const code = (partySize) => showdownTicket({ playlistId: 58085, tournamentId: cup.id, windowId: cup.id, partySize, build: v1120 }, during, store).error?.code ?? null;
  assert.equal(code(3), null);
  assert.equal(code(2), "errors.com.epicgames.fortnite.wrong_number_of_event_players");
  assert.equal(showdownRuntimeOptions(v1120, {}, during, store)[0], "ShowdownTournamentCacheExpirationHours=0");
}));
