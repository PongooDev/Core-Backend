import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { athenaSeason } from "../src/gamedata/athena.js";
import { athenaQuestLogin, punchCardPunches, punchCardTemplateId, punchMedals, seasonRewardFunctions, takeOutTodaysOnceADayAccolades } from "../src/profiles/athena.js";
import { challengeSeasonBegin, configureChallenges, eventPlan, weekPlan } from "../src/profiles/challenges.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { nextReplayOf, seasonHistoryStart, seasonMoment } from "../src/store/itemshop.js";

// Each season's weeks on the days Epic released them: the files' day numbers count from up to three days before the season's
// first day (profiles/challenges.js weekClockLead).
const seasons = [
  { season: 3, build: "3901517", weeks: { 2: "2018-03-01" } },
  { season: 4, build: "4039451", weeks: { 2: "2018-05-08" } },
  { season: 5, build: "4214610", weeks: { 2: "2018-07-19" } },
  { season: 6, build: "4497486", weeks: { 2: "2018-10-04", 3: "2018-10-11" } },
  { season: 7, build: "4629139", weeks: { 2: "2018-12-13" } },
  { season: 8, build: "5203069", weeks: { 2: "2019-03-07" } },
  { season: 9, build: "6337466", weeks: { 2: "2019-05-16" } },
  { season: 10, build: "7704164", weeks: { 2: "2019-08-08" } },
  { season: 11, build: "10708866", weeks: { 2: "2019-10-17", 9: "2019-12-05", 11: "2020-01-09" } },
  { season: 12, build: "11556442", weeks: { 2: "2020-02-27" } },
  { season: 13, build: "13777676", weeks: { 2: "2020-06-25" } }
];

const withStarts = (fn) => {
  configureEvents({ mode: "auto", seasonStarts: Object.fromEntries(seasons.map(({ season }) => [season, new Date(seasonHistoryStart(season)).toISOString().slice(0, 10)])),
    datedFlags: sanitizeDatedFlags({}) });
  try { fn(); } finally { configureEvents(null); }
};

test("the weekly challenges come on the days Epic released them, Seasons 3 to 13", () => withStarts(() => {
  const now = new Date();
  for (const { season, build, weeks } of seasons) {
    inBuild(build, () => {
      const plan = weekPlan(now, {});
      const onReplay = (iso) => new Date(Date.parse(iso) - now.getTime() + seasonMoment(now, null, season).getTime()).toISOString().slice(0, 10);
      const open = (iso) => weekPlan(nextReplayOf(Date.parse(iso), now, null, season), {}).weeks.filter(({ unlocked }) => unlocked).length;
      assert.equal(plan.weeks[0].unlocked, true);
      for (const [week, day] of Object.entries(weeks)) {
        if (season !== 12) assert.equal(onReplay(plan.weeks[week - 1].unlocksAt), day, `Season ${season}'s week ${week}`);
        assert.equal(open(`${day}T01:00:00Z`), Number(week), `Season ${season}: week ${week} is open on ${day}`);
        assert.equal(open(new Date(Date.parse(`${day}T00:00:00Z`) - 60 * 60 * 1000).toISOString()), week - 1, `Season ${season}: and not the day before`);
      }
    });
  }
}));

test("Fortnitemares 2018's Parts 2 to 4 come on 26, 28 and 30 October", () => withStarts(() => inBuild("4497486", () => {
  const now = new Date();
  const open = (iso) => eventPlan("schedule_fortnitemares", nextReplayOf(Date.parse(iso), now, null, 6), {}).parts.filter(({ unlocked }) => unlocked).length;
  assert.deepEqual(["2018-10-25T23:00:00Z", "2018-10-26T01:00:00Z", "2018-10-28T01:00:00Z", "2018-10-30T01:00:00Z"].map(open), [1, 2, 3, 4]);
})));

const dayMs = 24 * 60 * 60 * 1000;
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-weeks-"));
  try {
    withStarts(() => inBuild(build, () => run(openSession(createProfileStore(dir), "seasonweeks"))));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const medal = { templateId: "Accolades:AccoladeId_FirstMatchOfDay", count: 1, medal: true, oncePerDay: true, xp: 300 };
const other = { templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 1, medal: true };

// A card written while the weeks still counted from the season's first day: the same day, a lower number.
test("the punch card keeps today's punches when its day number moves, and pays and opens each day once", () => {
  for (const [build, moved] of [["11556442", 3], ["12624643", 3], ["13498980", 3], ["13777676", 3]]) {
    withSession(build, (session) => {
      const now = Date.now();
      const begin = Date.parse(challengeSeasonBegin(new Date(now))) + moved * dayMs;
      const oldDays = Math.floor((now - begin) / dayMs);
      const oldStart = begin + oldDays * dayMs;
      const profile = () => session.profile("athena").profile;
      const card = () => Object.values(profile().items).find(({ templateId }) => templateId === punchCardTemplateId);
      const punched = () => card().attributes.medal_punch_list.filter(Boolean);
      const slots = punchCardPunches(athenaSeason().punchCard);
      const paid = punchMedals(session, [medal], now).xp;
      assert.ok(paid > 0, build);
      card().attributes.days_since_season_start_grant = oldDays;
      profile().corePunchCardDay = oldStart;

      athenaQuestLogin(session);
      assert.deepEqual(punched(), [medal.templateId], `${build}: today's punch stays`);
      assert.equal(card().attributes.days_since_season_start_grant, oldDays + moved);
      assert.equal(profile().corePunchCardDay, oldStart, `${build}: the same day`);
      assert.deepEqual(takeOutTodaysOnceADayAccolades(session, [medal], now), { accolades: [], xp: 300 }, `${build}: the day's medal isn't paid again`);
      assert.equal(punchMedals(session, [{ ...other, count: 50 }], now).punched.length, slots - 1, `${build}: the rest of the day's punches are open`);
      assert.equal(punchMedals(session, [other], oldStart + dayMs - 1).punched.length, 0, `${build}: full to the day's end`);
      const next = punchMedals(session, [medal], oldStart + dayMs);
      assert.deepEqual([next.punched.length, next.xp], [1, paid], `${build}: the next day's card is new`);
      assert.equal(punched().length, 1);
    });
  }
});

test("weeks opened by hand stay when the account goes back to the original dates", () => {
  for (const build of ["4214610", "7704164", "11556442"]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-weeks-"));
    // The season's first day is today: only Week 1 is open on the original dates.
    const { season } = seasons.find((entry) => entry.build === build);
    configureEvents({ mode: "auto", seasonStarts: { [season]: new Date().toISOString().slice(0, 10) }, datedFlags: sanitizeDatedFlags({}) });
    try {
      inBuild(build, () => {
        const session = openSession(createProfileStore(dir), "byhand");
        const held = () => new Set(Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase()));
        const { totalWeeks, weeks } = weekPlan(new Date(), {});
        configureChallenges({ challengeUnlock: { [`season${season}`]: { mode: "manual", manualWeeks: totalWeeks, weeksAvailable: totalWeeks } } });
        athenaQuestLogin(session);
        buyBattlePass(session, seasonRewardFunctions());
        athenaQuestLogin(session);
        const all = held();
        for (const { bundle, unfinished } of weeks) if (!unfinished) assert.ok(all.has(`challengebundle:${bundle}`), `${build}: ${bundle} by hand`);
        configureChallenges(undefined);
        assert.equal(weekPlan(new Date()).weeks.at(-1).unlocked, false, build);
        athenaQuestLogin(session);
        for (const id of all) if (id.startsWith("challengebundle:")) assert.ok(held().has(id), `${build}: ${id} stays`);
      });
    } finally {
      configureChallenges(undefined);
      configureEvents(null);
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});
