import { test } from "node:test";
import assert from "node:assert/strict";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { hasLtm, ltms, ltmTeamsOn } from "../src/events/ltms.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";

// Fortnite 14.20 (CL-14384759, Update v14.20, 23 September 2020), Chapter 2 Season 4.
const v1420 = "14384759";
const v1410 = "14312695";
const v1400 = "14211474";
const ltm = (id) => ltms.find((entry) => entry.id === id);

test("14.20 is a build of Chapter 2 Season 4", () => {
  assert.equal(versionOf(v1420), "14.20");
  assert.equal(new Date(releasedOn(v1420)).toISOString().slice(0, 10), "2020-09-23");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00 – 14.20)");
  assert.equal(arenaSeasonOf(v1420), 14);
});

test("14.20 has 14.10's playlists and Air Royale's Duos again", () => {
  assert.deepEqual(buildPlaylists[v1420], { ...buildPlaylists[v1410], Playlist_Goose_Duos: buildPlaylists[v1400].Playlist_Goose_Duos });
  assert.equal(ltmTeamsOn(ltm("teamRumbleSeason14"), v1420).maxTeamSize, 16);
});

test("Marvel Takeover is 14.20's alone, 8 v 8 and 12 v 12, with Epic's tile", () => {
  for (const [id, playlistName, playlistId, size] of [["marvelTakeover12", "Playlist_HighTower_Hydro_12v12", 891, 12], ["marvelTakeover", "Playlist_HighTower_Hydro", 898, 8]]) {
    const own = ltm(id);
    assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams.maxTeamCount, own.playlistTeams.maxTeamSize], [playlistName, playlistId, 2, size]);
    assert.deepEqual([hasLtm(id, v1420), hasLtm(id, v1410)], [true, false], id);
    assert.match(epicPlaylistImageOf(playlistName, v1420), /MarvelTakeover/, id);
    assert.equal(epicPlaylistImageOf(playlistName, v1410), null, id);
  }
});

test("14.20 names the Marvel landmarks itself and keeps the Loot Sharks' row", () => {
  assert.equal(textHotfixSection(v1420), "");
  assert.deepEqual(livingWorldRows(v1420), livingWorldRows(v1410));
});
