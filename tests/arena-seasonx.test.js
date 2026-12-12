import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { hasLtm, ltmFrontEndPlaylists } from "../src/events/ltms.js";
import { arenaEvents, arenaMatchPoints, arenaPlayerOf, arenaSeasonOf, arenaTicket, arenaTournamentInformation, createArenaStore, hasArena,
  seasonXDivisionHype } from "../src/tournaments/arena.js";
import { eventsDownload, eventsPlayerOf, subgroupToken } from "../src/tournaments/eventsservice.js";

// Season X's Arena (Core-Backend #462, tournaments/arena.js): 10.00 (both CLs) to 10.30 serve Solo and Trios with Season X's
// ten divisions, scoring and Hype (Epic's v10.00 patch notes), apart from Seasons 8's and 9's.
const v941 = "7609292";
const seasonX = ["7658179", "7704164", "7955722", "8456527", "8569414"];

function withArena(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-arenax-"));
  try {
    return run(createArenaStore(dataDir));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test("10.00 to 10.30 have Season X's Arena: Solo and Trios, no Duos; 9.41 keeps Season 9's Solo and Duos", () => {
  for (const build of seasonX) {
    assert.ok(hasArena(build), build);
    assert.equal(arenaSeasonOf(build), 10, build);
    assert.deepEqual(["arenaSolo", "arenaDuos", "arenaTrios"].map((id) => hasLtm(id, build)), [true, false, true], build);
    assert.ok(!ltmFrontEndPlaylists(build, {}).some(({ name }) => /^Playlist_ShowdownAlt_/.test(name)), "the events service's tiles");
  }
  assert.equal(arenaSeasonOf(v941), 9);
  assert.deepEqual(["arenaSolo", "arenaDuos", "arenaTrios"].map((id) => hasLtm(id, v941)), [true, true, false]);
});

test("Season X's events: epicgames_Arena_S10_*, ten division windows from 1 August 2019 at the patch notes' Hype", () => {
  for (const build of seasonX) {
    const { events, templates } = arenaEvents(build, { gameId: "Fortnite" }, {});
    assert.deepEqual(events.map((event) => event.eventId), ["epicgames_Arena_S10_Solo", "epicgames_Arena_S10_Trios"], build);
    const [, trios] = events;
    assert.equal(trios.beginTime, "2019-08-01T00:00:00.000Z");
    assert.equal(trios.eventWindows.length, 10);
    assert.deepEqual(trios.eventWindows.map((window) => window.metadata.ThresholdToAdvanceDivision), [...seasonXDivisionHype, 2147483647]);
    assert.deepEqual(trios.eventWindows[9].requireAllTokens, ["ARENA_S10_Division10"]);
    assert.equal(templates.length, 20);
    const trios1 = templates.find((template) => template.eventTemplateId === "eventTemplate_Arena_S10_Division1_Trios");
    assert.equal(trios1.playlistId, "Playlist_ShowdownAlt_Trios");
    assert.deepEqual(trios1.scoringRules[0].rewardTiers, [{ keyValue: 1, pointsEarned: 60 }, { keyValue: 2, pointsEarned: 30 }, { keyValue: 4, pointsEarned: 30 }, { keyValue: 8, pointsEarned: 60 }]);
    assert.equal(trios1.scoringRules[1].rewardTiers[0].pointsEarned, 7);
    assert.equal(trios1.scoringRules.length, 2, "no bus fare in Division 1");
    const solo3 = templates.find((template) => template.eventTemplateId === "eventTemplate_Arena_S10_Division3_Solo");
    assert.deepEqual(solo3.scoringRules[2].rewardTiers, [{ keyValue: 1, pointsEarned: -10 }]);
  }
  // Season X ignores the Seasons 8 and 9 settings.
  const own = { arenaDivisionHype: [10, 20, 30, 40, 50, 60] };
  assert.equal(arenaEvents(seasonX[3], { gameId: "Fortnite" }, own).events[0].eventWindows[0].metadata.ThresholdToAdvanceDivision, 500);
  assert.equal(arenaEvents(v941, { gameId: "Fortnite" }, own).events[0].eventWindows[0].metadata.ThresholdToAdvanceDivision, 10);
  assert.deepEqual(arenaEvents(seasonX[3], { gameId: "Fortnite" }, { matchmakingModes: { arenaTrios: false } }).events.map((event) => event.eventId),
    ["epicgames_Arena_S10_Solo"], "a hidden mode has no event");
});

test("Season X's Hype: the patch notes' points and the season's own record and divisions", () => withArena((store) => {
  assert.equal(arenaMatchPoints("Solo", 0, { place: 1, teamKills: 3 }, {}, 10), 60 + 30 + 30 + 60 + 3 * 20);
  assert.equal(arenaMatchPoints("Trios", 0, { place: 6, teamKills: 2 }, {}, 10), 60 + 2 * 7);
  assert.equal(arenaMatchPoints("Trios", 9, { place: 50, teamKills: 0 }, {}, 10), -70);
  assert.equal(arenaMatchPoints("Solo", 0, { place: 1, teamKills: 3 }, {}), 3 + 2 + 2 + 3 + 3, "Season 8's where no season is named");

  store.record("ann", { matchId: "m1", points: 1600 }, 10);
  assert.deepEqual([store.get("ann", 10).hype, store.get("ann", 10).division], [1600, 3], "Open IV at 1500");
  assert.deepEqual(store.get("ann", 9), { hype: 0, division: 0, matches: [] }, "Season 9's apart");
  store.set("bob", 14000, 10);
  assert.equal(store.get("bob", 10).division, 9, "Champion III at 14000");
  assert.deepEqual(arenaPlayerOf(store.get("ann", 10), 10).tokens, ["ARENA_S10_Division2", "ARENA_S10_Division3", "ARENA_S10_Division4"]);

  for (const build of seasonX) {
    const download = eventsDownload("ann", build, { region: "NAE", platform: "Windows" }, new Date(), undefined, "Fortnite", store);
    assert.deepEqual(download.player.persistentScores, { Hype: 1600 }, build);
  }
}));

test("Season X keeps 9.40's career flag token beside its Arena tokens (#460)", () => {
  const flag = subgroupToken("GeoIdentity", "NAE");
  const arena = { get: () => ({ hype: 600, division: 1, matches: [] }), subgroups: () => ({ GeoIdentity: "NAE" }) };
  assert.deepEqual(eventsPlayerOf("ann", "Fortnite", seasonX[3], arena).tokens, ["ARENA_S10_Division2", flag]);
  const fresh = { get: () => undefined, subgroups: () => ({ GeoIdentity: "NAE" }) };
  assert.deepEqual(eventsPlayerOf("ann", "Fortnite", seasonX[4], fresh).tokens, [flag]);
});

test("a Season X ticket: Season X's event, a held window, and a full trio for Trios", () => {
  const build = seasonX[3];
  const record = { hype: 600, division: 1 };
  const code = (ticket) => arenaTicket({ build, settingsValue: {}, ...ticket }).error?.code?.split(".").pop() ?? null;
  assert.equal(arenaTicket({ build, settingsValue: {}, playlistId: 58078, tournamentId: "epicgames_Arena_S10_Trios", windowId: "Arena_S10_Division2_Trios", partySize: 3, record }).rank, 1);
  assert.equal(code({ playlistId: 58078, tournamentId: "epicgames_Arena_S10_Trios", windowId: "Arena_S10_Division1_Trios", partySize: 2, record }), "wrong_number_of_event_players");
  assert.equal(code({ playlistId: 58075, tournamentId: "epicgames_Arena_S10_Duos", partySize: 2, record }), "invalid_tournament_id", "no Duos in Season X");
  assert.equal(code({ playlistId: 58074, tournamentId: "epicgames_Arena_S9_Solo", partySize: 1, record }), "invalid_tournament_id");
  assert.equal(code({ playlistId: 58074, tournamentId: "epicgames_Arena_S10_Solo", windowId: "Arena_S10_Division10_Solo", partySize: 1, record }), "invalid_event_window_id");
});

test("the content page's Season X Arena entries: Season X's Solo and Trios tiles", () => {
  const entries = arenaTournamentInformation(seasonX[3], undefined, {});
  assert.deepEqual(entries.map((entry) => entry.tournament_display_id), ["epicgames_Arena_S10_Solo", "epicgames_Arena_S10_Trios"]);
  assert.match(entries[0].playlist_tile_image, /Arena_ModeSelect_Generic_Solo4/);
  assert.match(entries[1].playlist_tile_image, /Arena_ModeSelect_Generic_Trio-1024x512-d8c7af4f62cb1206a2e0820e4ff90923eea0bd76\.png$/);
});

// Core-Backend #556: the Arena tiles are this backend's files, each also the entry's loading screen, as Epic's entries had.
test("the Season X Arena tiles are served by the backend, as the entries' tile and loading screen", async () => {
  const { serveShowdownImage } = await import("../src/tournaments/showdown.js");
  const entries = arenaTournamentInformation(seasonX[3], "http://127.0.0.1:5711", {});
  assert.equal(entries[0].playlist_tile_image, "http://127.0.0.1:5711/content/api/tournament-images/Arena_ModeSelect_Generic_Solo4-1024x512-8a00c8b712843e0af102a7a43629f50c8987d927.png");
  assert.equal(entries[0].loading_screen_image, entries[0].playlist_tile_image);
  for (const entry of entries) {
    const headers = {};
    let sent = null;
    const res = { setHeader(key, value) { headers[key] = value; }, status() { return this; }, end() {}, send(body) { sent = body; } };
    serveShowdownImage({ params: { name: entry.playlist_tile_image.split("/").at(-1) } }, res);
    assert.equal(headers["Content-Type"], "image/png");
    assert.deepEqual([...sent.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  }
});
