import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { hasLtm, ltmFrontEndPlaylists } from "../src/events/ltms.js";
import { arenaEvents, arenaMatchPoints, arenaPlayerOf, arenaSeasonOf, arenaTicket, arenaTournamentInformation, createArenaStore, hasArena,
  seasonXDivisionHype } from "../src/tournaments/arena.js";
import { enteredWindowOf, eventsDownload } from "../src/tournaments/eventsservice.js";
import { epicSeasonEvents } from "../src/tournaments/epicseason.js";
import { createTournamentStore, runningWindowOf } from "../src/tournaments/store.js";
import { dedicatedServerToken, post, startBackend, userLogin } from "./helpers.js";

// Chapter 2 Season 1's Arena (Core-Backend #479, tournaments/arena.js): 11.00 (both CLs) serves Solo and Squads with their
// own Season 11 Hype (a full reset), Season X's ten divisions, apart from Season X's record.
const v1040 = "9380822";
const season11 = ["9562734", "9603448"];
const modes = ["arenaSolo", "arenaDuos", "arenaTrios", "arenaSquads"];

function withArena(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-arena11-"));
  try {
    return run(createArenaStore(dataDir));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test("11.00 has Chapter 2 Season 1's Arena: Solo and Squads, no Duos or Trios; 10.40 keeps Season X's Solo and Trios", () => {
  for (const build of season11) {
    assert.ok(hasArena(build), build);
    assert.equal(arenaSeasonOf(build), 11, build);
    assert.deepEqual(modes.map((id) => hasLtm(id, build)), [true, false, false, true], build);
    assert.ok(!ltmFrontEndPlaylists(build, {}).some(({ name }) => /^Playlist_ShowdownAlt_/.test(name)), "the events service's tiles");
  }
  assert.equal(arenaSeasonOf(v1040), 10);
  assert.deepEqual(modes.map((id) => hasLtm(id, v1040)), [true, false, true, false]);
});

test("Season 11's events: epicgames_Arena_S11_*, ten divisions from 15 October 2019, a full squad's scoring", () => {
  for (const build of season11) {
    const { events, templates } = arenaEvents(build, { gameId: "Fortnite" }, {});
    assert.deepEqual(events.map((event) => event.eventId), ["epicgames_Arena_S11_Solo", "epicgames_Arena_S11_Squads"], build);
    const [, squads] = events;
    assert.equal(squads.beginTime, "2019-10-15T00:00:00.000Z");
    assert.deepEqual(squads.eventWindows.map((window) => window.metadata.ThresholdToAdvanceDivision), [...seasonXDivisionHype, 2147483647]);
    assert.deepEqual(squads.eventWindows.map((window) => window.eventWindowId).slice(0, 2), ["Arena_S11_Division1_Squads", "Arena_S11_Division2_Squads"]);
    assert.deepEqual(squads.eventWindows[9].requireAllTokens, ["ARENA_S11_Division10"]);
    assert.equal(templates.length, 20);
    const squads1 = templates.find((template) => template.eventTemplateId === "eventTemplate_Arena_S11_Division1_Squads");
    assert.equal(squads1.playlistId, "Playlist_ShowdownAlt_Squads");
    assert.deepEqual(squads1.scoringRules[0].rewardTiers, [{ keyValue: 1, pointsEarned: 60 }, { keyValue: 2, pointsEarned: 30 }, { keyValue: 3, pointsEarned: 30 }, { keyValue: 6, pointsEarned: 60 }]);
    assert.equal(squads1.scoringRules[1].rewardTiers[0].pointsEarned, 5);
    const solo3 = templates.find((template) => template.eventTemplateId === "eventTemplate_Arena_S11_Division3_Solo");
    assert.deepEqual(solo3.scoringRules[2].rewardTiers, [{ keyValue: 1, pointsEarned: -10 }]);
  }
  assert.deepEqual(arenaEvents(season11[1], { gameId: "Fortnite" }, { matchmakingModes: { arenaSquads: false } }).events.map((event) => event.eventId),
    ["epicgames_Arena_S11_Solo"], "a hidden mode has no event");
});

test("Season 11's Hype is its own: a player's Season X Hype doesn't carry over, and their Season 11 matches count", () => withArena((store) => {
  assert.equal(arenaMatchPoints("Squads", 0, { place: 2, teamKills: 4 }, {}, 11), 30 + 30 + 60 + 4 * 5);
  assert.equal(arenaMatchPoints("Squads", 9, { place: 20, teamKills: 0 }, {}, 11), -70);

  store.record("ann", { matchId: "x1", points: 9000 }, 10);
  store.record("ann", { matchId: "c1", points: 2100 }, 11);
  assert.deepEqual([store.get("ann", 11).hype, store.get("ann", 11).division], [2100, 4], "Contender I at 2000");
  assert.equal(store.get("ann", 10).hype, 9000);
  assert.deepEqual(arenaPlayerOf(store.get("ann", 11), 11).tokens, ["ARENA_S11_Division2", "ARENA_S11_Division3", "ARENA_S11_Division4", "ARENA_S11_Division5"]);

  const download = eventsDownload("ann", season11[1], { region: "NAE", platform: "Windows" }, new Date(), undefined, "Fortnite", store);
  assert.deepEqual(download.player.persistentScores, { Hype: 2100 });
  assert.ok(download.player.tokens.includes("ARENA_S11_Division5"));
  assert.ok(download.events.some((event) => event.eventId === "epicgames_Arena_S11_Squads"));
}));

// PongooDev/CoreV2#1206: 12.40's client and later ones find the Hype total by the window's scoreLocations, not by the template's
// persistentScoreId (tournaments/arena.js). The two readers below are the exes'.
test("the lobby's Hype total: by the template to 12.00, by the window's scoreLocations from 12.40", () => withArena((store) => {
  const byTemplate = ({ player, templates }, window) => player.persistentScores[templates.find((template) => template.eventTemplateId === window.eventTemplateId).persistentScoreId] ?? 0;
  const byWindow = ({ player }, window) => player.persistentScores[window.scoreLocations?.find(({ scoreMode }) => scoreMode === "persistent")?.scoreId] ?? 0;
  const seasons = { 8: ["5625478"], 9: ["6337466"], 10: [v1040], 11: season11, 12: ["11556442", "12353830", "12837456", "12905909", "13498980"], 13: ["13649278", "13777676"] };
  for (const [season, builds] of Object.entries(seasons)) {
    store.record("ann", { matchId: `m${season}`, points: 340 }, Number(season));
    for (const build of builds) {
      const download = eventsDownload("ann", build, { region: "NAE", platform: "Windows" }, new Date(), undefined, "Fortnite", store);
      const windows = download.events.filter((event) => event.eventId.startsWith(`epicgames_Arena_S${season}_`)).flatMap((event) => event.eventWindows);
      assert.ok(windows.length > 0, build);
      for (const window of windows) {
        assert.equal(byTemplate(download, window), 340, `${build} ${window.eventWindowId}`);
        if (Number(season) >= 12) assert.equal(byWindow(download, window), 340, `${build} ${window.eventWindowId}`);
        else assert.ok(!("scoreLocations" in window), `${build}: as before`);
      }
    }
  }
}));

test("a Season 11 ticket: Season 11's event, a held window, and a full squad for Squads", () => {
  const build = season11[1];
  const record = { hype: 600, division: 1 };
  const code = (ticket) => arenaTicket({ build, settingsValue: {}, ...ticket }).error?.code?.split(".").pop() ?? null;
  assert.equal(arenaTicket({ build, settingsValue: {}, playlistId: 58076, tournamentId: "epicgames_Arena_S11_Squads", windowId: "Arena_S11_Division2_Squads", partySize: 4, record }).rank, 1);
  assert.equal(code({ playlistId: 58076, tournamentId: "epicgames_Arena_S11_Squads", partySize: 3, record }), "wrong_number_of_event_players");
  assert.equal(code({ playlistId: 58078, tournamentId: "epicgames_Arena_S11_Trios", partySize: 3, record }), "invalid_tournament_id", "Trios is a tournament playlist again");
  assert.equal(code({ playlistId: 58074, tournamentId: "epicgames_Arena_S10_Solo", partySize: 1, record }), "invalid_tournament_id");
});

test("the content page's Season 11 Arena entries: Epic's Season 11 Solo and Squad tiles", () => {
  const entries = arenaTournamentInformation(season11[1], undefined, {});
  assert.deepEqual(entries.map((entry) => entry.tournament_display_id), ["epicgames_Arena_S11_Solo", "epicgames_Arena_S11_Squads"]);
  assert.match(entries[0].playlist_tile_image, /11BR_Arena_ModeTiles_Solo_ModeTile-1024x512-6cee09d7bcf82ce3f32ca7c77ca04948121ce617\.jpg$/);
  assert.match(entries[1].playlist_tile_image, /11BR_Arena_ModeTiles_Squad_ModeTile-1024x512-c543a187ce733be5ee9f6d17bfb74fb1f2e15f4a\.jpg$/);
  assert.equal(entries[1].title_line_2, "Squads");
});

// PongooDev/CoreV2#919: the event window a player's match counts for, which the gameserver hands their client.
test("a player's match window: their division's in the player's download, its placement tiers from the lowest place", () => withArena((store) => {
  const windowOf = (playlistId, build, tournaments = undefined) => enteredWindowOf("ann", playlistId, build, new Date(), tournaments, "Fortnite", store);
  for (const build of [...season11, "10082788", "10297577"]) {
    assert.deepEqual(windowOf(58074, build), { eventId: "epicgames_Arena_S11_Solo", eventWindowId: "Arena_S11_Division1_Solo",
      placementTiers: [{ keyValue: 25, pointsEarned: 60 }, { keyValue: 15, pointsEarned: 30 }, { keyValue: 5, pointsEarned: 30 }, { keyValue: 1, pointsEarned: 60 }] }, build);
    const { events } = eventsDownload("ann", build, {}, new Date(), undefined, "Fortnite", store);
    assert.ok(events.find((event) => event.eventId === "epicgames_Arena_S11_Solo").eventWindows.some((window) => window.eventWindowId === "Arena_S11_Division1_Solo"));
  }
  store.record("ann", { matchId: "c1", points: 2100 }, 11);
  assert.equal(windowOf(58076, season11[0]).eventWindowId, "Arena_S11_Division5_Squads");
  assert.equal(windowOf(58078, v1040).eventWindowId, "Arena_S10_Division1_Trios");
  assert.equal(windowOf(2, season11[0]), null, "Solo has no event");
}));

test("a tournament's match window is the running window of the playlist's event", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-entered-"));
  try {
    const tournaments = createTournamentStore(dataDir);
    const event = tournaments.create({ name: "Solo Cup", playlist: "tournamentS10Solo" });
    // Season X's own weekly events (epicseason.js) run on these playlists at set hours and are listed before the admin's;
    // test at an hour none of them runs.
    let now = new Date(Date.now() + 60000);
    const epicRunning = (playlistId, at) => epicSeasonEvents(v1040, at, tournaments).some((own) => own.playlistId === playlistId && runningWindowOf(own, at));
    while (epicRunning(58082, now) || epicRunning(58083, now)) now = new Date(now.getTime() + 3600000);
    const entered = enteredWindowOf("ann", 58082, v1040, now, tournaments);
    assert.equal(entered.eventId, event.id);
    assert.equal(entered.eventWindowId, event.id);
    assert.ok(entered.placementTiers.length > 0);
    assert.equal(enteredWindowOf("ann", 58083, v1040, now, tournaments), null);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("matchentered: a gameserver is answered the player's window, a client is refused", async () => {
  const backend = await startBackend();
  try {
    const ann = await userLogin(backend.port, "ArenaEleven");
    const route = "/fortnite/api/game/v2/battleroyale/matchentered";
    const server = await dedicatedServerToken(backend.port);
    const answer = await post(backend.port, route, server, { playlistId: 58074, accountId: ann.accountId, build: 9562734 });
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    assert.deepEqual([answer.body.eventId, answer.body.eventWindowId, answer.body.placementTiers.length], ["epicgames_Arena_S11_Solo", "Arena_S11_Division1_Solo", 4]);
    assert.deepEqual((await post(backend.port, route, server, { playlistId: 2, accountId: ann.accountId, build: 9562734 })).body,
      { eventId: null, eventWindowId: null, placementTiers: [] });
    assert.equal((await post(backend.port, route, ann.token, { playlistId: 58074, accountId: ann.accountId, build: 9562734 })).status, 403);
  } finally {
    backend.close();
  }
});
