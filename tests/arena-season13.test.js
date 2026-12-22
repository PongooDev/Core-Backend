import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { arenaEvents, arenaPlayerOf, createArenaStore, season11Scoring, season13DivisionHype, season13Scoring, seasonScoringOf, seasonThresholdsOf,
  seasonXDivisionHype } from "../src/tournaments/arena.js";

// Chapter 2 Season 3's Arena (tournaments/arena.js): the ladder of Epic's own rules of the season, bus fares from Open Division IV.
const noNext = 2147483647;

test("13.00 to 13.30's Arena has Epic's Season 13 ladder and bus fares in every mode", () => {
  for (const build of ["13649278", "13777676", "13884634"]) {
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
    assert.equal(store.set("player", 1500, 12).division, 3, "Season 12's own ladder");
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Seasons X, 11 and 12 keep their ladder and scoring; Season 13 keeps their points", () => {
  for (const season of [10, 11, 12]) assert.deepEqual(seasonThresholdsOf(season, {}), [...seasonXDivisionHype, noNext], season);
  for (const season of [11, 12]) assert.deepEqual(seasonScoringOf(season, {}), season11Scoring, season);
  assert.deepEqual(seasonThresholdsOf(13, {}), [...season13DivisionHype, noNext]);
  assert.deepEqual([season13Scoring.eliminationPoints, season13Scoring.placementTiers], [season11Scoring.eliminationPoints, season11Scoring.placementTiers]);
});
