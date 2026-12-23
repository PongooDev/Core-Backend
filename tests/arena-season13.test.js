import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { arenaEvents, arenaPlayerOf, createArenaStore, season11Scoring, season12DivisionHype, season13Scoring, seasonScoringOf, seasonThresholdsOf,
  seasonXDivisionHype } from "../src/tournaments/arena.js";

// Chapter 2 Seasons 2's and 3's Arena (tournaments/arena.js): the ladder of Epic's own rules of both seasons; Season 3's bus fares
// from Open Division IV.
const noNext = 2147483647;

test("13.00 to 13.40's Arena has Epic's Season 13 ladder and bus fares in every mode", () => {
  for (const build of ["13649278", "13777676", "13884634", "14113327"]) {
    const { events, templates } = arenaEvents(build, { gameId: "Fortnite" }, {});
    assert.deepEqual(events.map(({ eventId }) => eventId), ["epicgames_Arena_S13_Solo", "epicgames_Arena_S13_Squads"], build);
    for (const { eventWindows } of events) {
      assert.deepEqual(eventWindows.map(({ metadata }) => metadata.ThresholdToAdvanceDivision), [250, 500, 1000, 1500, 2500, 4000, 6000, 12000, 16000, noNext]);
      const fares = eventWindows.map(({ eventTemplateId }) => templates.find((template) => template.eventTemplateId === eventTemplateId).scoringRules
        .find(({ trackedStat }) => trackedStat === "MATCH_PLAYED_STAT")?.rewardTiers[0].pointsEarned ?? 0);
      assert.deepEqual(fares, [0, 0, 0, -10, -20, -30, -40, -50, -60, -70]);
    }
  }
});

test("a Season 13 player reaches the Contender League at 1,500 Hype and the Champion League at 6,000", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-arena13-"));
  try {
    const store = createArenaStore(dataDir);
    const tokens = (hype) => arenaPlayerOf(store.set("player", hype, 13), 13).tokens;
    assert.ok(!tokens(1499).includes("ARENA_S13_Division5"));
    assert.ok(tokens(1500).includes("ARENA_S13_Division5"));
    assert.ok(!tokens(5999).includes("ARENA_S13_Division8"));
    assert.ok(tokens(6000).includes("ARENA_S13_Division8"));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("12.00 to 12.61's Arena has Epic's Season 12 ladder, with Season 11's points and bus fares", () => {
  for (const build of ["11556442", "12905909", "13498980"]) {
    const { events } = arenaEvents(build, { gameId: "Fortnite" }, {});
    for (const { eventId, eventWindows } of events) {
      assert.match(eventId, /^epicgames_Arena_S12_/, build);
      assert.deepEqual(eventWindows.map(({ metadata }) => metadata.ThresholdToAdvanceDivision), [250, 500, 1000, 1500, 2500, 4000, 6000, 12000, 16000, noNext]);
    }
  }
});

test("a Season 12 player placed by the old ladder keeps a higher division, and is in the one the new ladder gives at once where that is higher", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-arena12-"));
  try {
    const old = createArenaStore(dataDir, () => [...seasonXDivisionHype, noNext]);
    const store = createArenaStore(dataDir);
    for (const [hype, before, after] of [[10000, 8, 8], [11900, 8, 8], [14000, 9, 9], [15900, 9, 9], [300, 0, 1], [1600, 3, 4], [6100, 6, 7]]) {
      const player = `player${hype}`;
      assert.equal(old.set(player, hype, 12).division, before, hype);
      assert.equal(store.get(player, 12).division, after, hype);
      assert.ok(arenaPlayerOf(store.get(player, 12), 12).tokens.includes(`ARENA_S12_Division${after + 1}`), hype);
      assert.equal(store.record(player, { matchId: "match", points: 20 }, 12).division, after, hype);
      assert.equal(store.get(player, 12).hype, hype + 20);
    }
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Seasons X and 11 keep their ladder and Seasons 11 and 12 their scoring; Season 13 keeps their points", () => {
  for (const season of [10, 11]) assert.deepEqual(seasonThresholdsOf(season, {}), [...seasonXDivisionHype, noNext], season);
  for (const season of [11, 12]) assert.deepEqual(seasonScoringOf(season, {}), season11Scoring, season);
  for (const season of [12, 13]) assert.deepEqual(seasonThresholdsOf(season, {}), [...season12DivisionHype, noNext], season);
  assert.deepEqual([season13Scoring.eliminationPoints, season13Scoring.placementTiers], [season11Scoring.eliminationPoints, season11Scoring.placementTiers]);
});
