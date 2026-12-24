import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { activeEventFlags } from "../src/events/events.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { ltmOn, ltms } from "../src/events/ltms.js";
import { update1260PluginSection } from "../src/events/update1260.js";
import { playlistTeamsOf } from "../src/matchmaking/service.js";
import { seasonHistoryStart, seasonMoment, seasonReplayDays } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";

// Fortnite 14.00 (CL-14211474, Update v14.00, 27 August 2020), Chapter 2 Season 4.
const v1400 = "14211474";
const v1340 = "14113327";

test("14.00 is the first build of Chapter 2 Season 4", () => {
  assert.equal(versionOf(v1400), "14.00");
  assert.equal(new Date(releasedOn(v1400)).toISOString().slice(0, 10), "2020-08-27");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00)");
  assert.deepEqual([arenaSeasonOf(v1340), arenaSeasonOf(v1400)], [13, 14]);
});

test("Season 4's replay is its own 97 days, from 27 August to 1 December 2020", () => {
  assert.deepEqual([seasonHistoryStart(14), seasonReplayDays(14)], [Date.parse("2020-08-27T00:00:00Z"), 97]);
  const config = { mode: "original", seasonStarts: { 14: "2026-12-24" } };
  for (const [now, then] of [["2026-12-24", "2020-08-27"], ["2027-03-30", "2020-12-01"], ["2027-03-31", "2020-08-27"]]) {
    assert.equal(seasonMoment(new Date(`${now}T12:00:00Z`), config, 14).toISOString().slice(0, 10), then, now);
  }
});

test("14.00 has 13.40's playlists; its modes are on, 13.40's summer ones aren't", () => {
  assert.deepEqual(buildPlaylists[v1400], buildPlaylists[v1340]);
  const settings = { matchmakingModes: {} };
  for (const id of ["teamRumbleSeason14", "creative", "partyRoyale"]) assert.equal(ltmOn(id, v1400, settings), true, id);
  const lastBuildOf = (id) => ltms.find((entry) => entry.id === id).builds[1];
  for (const id of ["arenaSolo", "arenaSquads", "tournamentS14Trios", "tutorial", "battleLab"]) assert.equal(lastBuildOf(id), Number(v1400), id);
  for (const id of ["teamRumbleSeason13", "tournamentS13Solo", "arsenalSummerSplash", "blitzSummerSplash"]) assert.equal(lastBuildOf(id), Number(v1340), id);
  assert.equal(ltmOn("teamRumbleSeason14", v1340, { matchmakingModes: { teamRumbleSeason14: true } }), false);
  assert.equal(playlistTeamsOf(`${v1400}:0:NA:280`, v1400)?.maxTeamSize, 20);
});

test("14.00 keeps the lobbies, the Loot Sharks and the vaulted Kingsman, and drops Season 13's own events", () => {
  const flags = (build) => inBuild(build, () => activeEventFlags(build)).map((flag) => flag.toLowerCase());
  const [now, before] = [flags(v1400), flags(v1340)];
  for (const flag of ["eventflag.lobbyseason11", "eventflag.lobbystw.season12", "galpromo"]) assert.ok(now.includes(flag) && before.includes(flag), flag);
  assert.ok(before.includes("eventflag.lobbyseason13") && !now.includes("eventflag.lobbyseason13"));
  assert.deepEqual(livingWorldRows(v1400), [{ table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.Lager.Enable", column: "0", value: 1 }]);
  assert.deepEqual(livingWorldRows(v1400), livingWorldRows(v1340));
  assert.match(update1260PluginSection(v1400), /Mantis/);
});
