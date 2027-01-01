import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getBuild } from "../src/builds/detect.js";
import { ltms } from "../src/events/ltms.js";
import { eventsDownload } from "../src/tournaments/eventsservice.js";
import { showdownTicket } from "../src/tournaments/showdown.js";
import { createTournamentStore, isTeamEventPlaylist, matchPoints, rulesets, tournamentPlaylists, validateScoring } from "../src/tournaments/store.js";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Grefg's Floor is Lava (Core-Backend #625): Epic's cup of 14 (Squads) and 15 January 2021 (Solo), on 15.20.
const v1510 = "15014719";
const v1520 = "15070882";
const v1521 = "15083856";
const v1530 = "15341163";
const v1550 = "15526472";
const v1610 = "15913292";
const squads = rulesets.grefgFloorIsLavaSquads2021;
const solo = rulesets.grefgFloorIsLavaSolo2021;

test("the cup's points are Epic's of each day, twelve matches a player", () => {
  const points = (ruleset, places) => places.map((place) => matchPoints(ruleset, { place, kills: 0 }));
  assert.deepEqual(points(squads, [1, 2, 3, 4, 5, 6, 7, 10, 19, 20, 21]), [30, 24, 21, 19, 17, 15, 14, 11, 2, 1, 0]);
  assert.deepEqual(points(solo, [1, 2, 3, 4, 5, 6, 7, 20, 49, 50, 51]), [60, 54, 51, 49, 47, 45, 44, 31, 2, 1, 0]);
  assert.deepEqual([matchPoints(squads, { place: 1, kills: 4 }), matchPoints(solo, { place: 50, kills: 4 })], [34, 13]);
  for (const ruleset of [squads, solo]) {
    assert.equal(ruleset.countedMatches, 12);
    assert.doesNotThrow(() => validateScoring(ruleset), "the panel's editor takes them");
  }
});

test("events can be on 15.50's tournament playlists of the mode, and on 15.20's own mode", () => {
  const playlists = tournamentPlaylists.filter(({ id }) => /FloorIsLava|floorIsLava/.test(id));
  assert.deepEqual(playlists.map(({ id, builds, inGame }) => [id, ...builds.map(String), inGame]), [
    ...["Solo", "Duos", "Squads", "Trios"].map((size) => [`tournamentFloorIsLava${size}`, v1550, v1550, true]),
    ["floorIsLavaSoloSeason15", v1520, v1550, false], ["floorIsLavaSquadsSeason15", v1520, v1550, false]]);
  // Every tournament playlist of the game can have a host's event.
  assert.deepEqual(ltms.filter((ltm) => ltm.tournament && !tournamentPlaylists.some(({ id }) => id === ltm.id)).map(({ id }) => id).filter((id) => id.includes("FloorIsLava")), []);
  assert.deepEqual([51, 10091, 10291, 102911, 2].map(isTeamEventPlaylist), [false, false, true, false, false]);
});

test("15.50's Compete tab lists a host's event on its playlist, a full squad can queue, and the other builds don't have it", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-floorislava-"));
  try {
    const now = new Date("2027-01-01T18:00:00.000Z");
    const store = createTournamentStore(dataDir);
    const event = store.create({ name: "Grefg's Floor is Lava", playlist: "tournamentFloorIsLavaSquads", ruleset: "grefgFloorIsLavaSquads2021", startsAt: "2027-01-01T17:00:00.000Z",
      endsAt: "2027-01-01T20:00:00.000Z" }, now);
    const listed = (build) => eventsDownload("ann", build, { region: "NAE", platform: "Windows" }, now, store);
    assert.ok(listed(v1550).events.some(({ eventId }) => eventId === event.id));
    assert.equal(listed(v1550).templates.find(({ eventTemplateId }) => eventTemplateId === event.id).playlistId, "Playlist_ShowdownTournament_MeltBase_Squads");
    for (const build of [v1510, v1520, v1521, v1530, v1610]) assert.ok(!listed(build).events.some(({ eventId }) => eventId === event.id), build);
    const ticket = (partySize) => showdownTicket({ playlistId: 102911, tournamentId: event.id, windowId: event.id, partySize, build: v1550, accountIds: ["ann", "bob", "cat", "dan"] }, now, store);
    assert.equal(ticket(4).event?.id, event.id);
    assert.equal(ticket(1).error.code, "errors.com.epicgames.fortnite.wrong_number_of_event_players");
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("on 15.20 an event on the mode's Squads scores the team's eliminations for each player; a build without the mode scores nothing", async () => {
  const backend = await startBackend();
  try {
    const team = [await userLogin(backend.port, "LavaOne"), await userLogin(backend.port, "LavaTwo")];
    const rival = await userLogin(backend.port, "LavaRival");
    const made = async (playlist, ruleset) => {
      const answer = await post(backend.port, "/admin/api/tournaments", undefined, { name: ruleset, playlist, ruleset });
      assert.equal(answer.status, 201, JSON.stringify(answer.body));
      return answer.body.event.id;
    };
    const squadsEvent = await made("floorIsLavaSquadsSeason15", "grefgFloorIsLavaSquads2021");
    const soloEvent = await made("floorIsLavaSoloSeason15", "grefgFloorIsLavaSolo2021");
    const dedicated = await dedicatedServerToken(backend.port);
    const report = (build, version, playlistId, matchId, results) => {
      const agent = `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.256.64bit`;
      assert.equal(getBuild({ get: () => agent }), build);
      const text = JSON.stringify({ playlistId, matchId, countWins: true, results: results.map((result) => ({ secondsAlive: 600, ...result })) });
      return send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults", headers: {
        "User-Agent": agent, Authorization: `bearer ${dedicated}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
    };
    const results = [{ accountId: team[0].accountId, place: 1, kills: 3 }, { accountId: team[1].accountId, place: 1, kills: 2 }, { accountId: rival.accountId, place: 2, kills: 1 }];
    await report(v1520, "15.20", 10291, "squads1", results);
    await report(v1510, "15.10", 10291, "squads2", results);
    await report(v1520, "15.20", 10091, "solo1", [results[0], { ...results[2] }]);
    const board = async (id) => (await get(backend.port, `/admin/api/tournaments/${id}`)).body.leaderboard.map(({ displayName, points, matches }) => [displayName, points, matches]);
    assert.deepEqual((await board(squadsEvent)).sort(), [["LavaOne", 35, 1], ["LavaRival", 25, 1], ["LavaTwo", 35, 1]]);
    assert.deepEqual(await board(soloEvent), [["LavaOne", 69, 1], ["LavaRival", 57, 1]]);
  } finally {
    backend.close();
  }
});
