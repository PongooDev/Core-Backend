import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventSchedules, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { configureEvents, lobbySeason9 } from "../src/events/events.js";
import { fortbytesDay, sanitizeFortbytes } from "../src/events/fortbytes.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { getAthenaQuest } from "../src/gamedata/athena.js";
import { advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { buyBattlePass, itemSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { createSettingsStore } from "../src/settings/store.js";

// Core-Backend #456: the admin's Fortbytes card, Epic's days (the default) or every Fortbyte challenge at once, on 9.00 to 9.41.
const v900 = "6337466";
const v941 = "7609292";
const v851 = "6165369";
const replayDaysAgo = (days) => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) - days * 86400000)
  .toISOString().slice(0, 10);
const withConfig = (config, run) => {
  configureEvents({ mode: "auto", seasonStarts: { 9: replayDaysAgo(0) }, ...config });
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const withSession = (build, name, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-fortbytes-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), name)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const fortbyteQuests = (session) => Object.values(session.profile("athena").profile.items)
  .filter(({ templateId }) => /^quest:quest_br_s9_fortbyte_\d\d$/i.test(templateId));

test("All unlocked makes every day of the Fortbytes come; Epic's dates stay the default", () => {
  withConfig({}, () => assert.equal(inBuild(v900, () => fortbytesDay()), 0));
  withConfig({ fortbytes: "all" }, () => {
    assert.equal(inBuild(v900, () => fortbytesDay()), Infinity);
    assert.equal(inBuild(v941, () => eventDaysOf(lobbySeason9)), Infinity);
    assert.equal(inBuild(v851, () => fortbytesDay()), null, "8.51 serves no LobbySeason9");
  });
  withConfig({ mode: "off", fortbytes: "all" }, () => assert.equal(inBuild(v900, () => fortbytesDay()), null, "events off: no flag"));
  assert.equal(sanitizeFortbytes("ALL"), "all");
  assert.equal(sanitizeFortbytes("soon", "dates"), "dates");
  const store = createSettingsStore(null);
  assert.equal(store.get().events.fortbytes, "dates");
  assert.equal(store.update({ events: { fortbytes: "all" } }).events.fortbytes, "all");
  assert.equal(store.update({ events: { fortbytes: "bogus" } }).events.fortbytes, "all");
});

test("the Events page's Fortbytes card switches between Epic's dates and All unlocked", () => {
  assert.deepEqual(scheduleEventPatch({ event: "fortbytes", mode: "all" }, {}, new Date()), { patch: { fortbytes: "all" } });
  assert.ok(scheduleEventPatch({ event: "fortbytes", mode: "custom" }, {}, new Date()).error);
  const cardOf = (config) => eventSchedules({ now: new Date(), config, seasonalEvents: true }).find(({ id }) => id === "fortbytes");
  const card = cardOf({ mode: "auto" });
  assert.deepEqual([card.mode, card.modes, card.builds, card.ranges], ["dates", ["dates", "all"], "9.00 – 9.41", [[6337466, 7609292]]]);
  assert.deepEqual(card.modeLabels, { dates: "Epic's dates", all: "All unlocked" });
  assert.equal(card.state.tone, "dates");
  assert.equal(cardOf({ mode: "auto", fortbytes: "all" }).state.tone, "on");
});

test("with All unlocked a Battle Pass owner gets all 100 Fortbyte challenges at the next quest login", () => {
  withConfig({}, () => withSession(v900, "bytesdates", (session) => {
    setUpAthena(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    assert.ok(fortbyteQuests(session).length < 100, "Epic's day 0 gives only the first day's");
    // Switched on later: the held bundle's other Fortbytes come at the next quest login.
    configureEvents({ mode: "auto", seasonStarts: { 9: replayDaysAgo(0) }, fortbytes: "all" });
    athenaQuestLogin(session);
    assert.equal(fortbyteQuests(session).length, 100);
  }));
  withConfig({ fortbytes: "all" }, () => withSession(v900, "bytesall", (session) => {
    setUpAthena(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    assert.equal(fortbyteQuests(session).length, 100);
  }));
  withConfig({ fortbytes: "all" }, () => withSession(v900, "bytesnopass", (session) => {
    setUpAthena(session);
    athenaQuestLogin(session);
    assert.equal(fortbyteQuests(session).length, 0, "the Fortbytes stay the Battle Pass's");
  }));
});

// AthenaSeason9 takes Season9_Fortbyte_Schedule back at its end, and Season 10's and 11's files still have it.
test("the Fortbytes are Season 9's: a later season's login puts them aside, and 9.41 has them back as they were", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-fortbytes-"));
  const login = (build, run) => inBuild(build, () => {
    const session = openSession(createProfileStore(dir), "bytesseasons");
    athenaQuestLogin(session);
    const result = run(session, session.profile("athena"));
    session.commit();
    return result;
  });
  const holdsFortbytes = ({ profile }) => Object.values(profile.items).some(({ templateId }) => /season9_fortbyte_schedule|s9_fortbyte/i.test(templateId));
  try {
    withConfig({ fortbytes: "all" }, () => {
      const items = login(v941, (session, tracker) => {
        buyBattlePass(session, seasonRewardFunctions());
        athenaQuestLogin(session);
        assert.equal(fortbyteQuests(session).length, 100);
        return Object.fromEntries(Object.entries(tracker.profile.items).filter(([, { templateId }]) => /season9_fortbyte_schedule|s9_fortbyte/i.test(templateId)));
      });
      login("9380822", (session, tracker) => assert.equal(holdsFortbytes(tracker), false, "10.40"));
      login("9728272", (session, tracker) => {
        assert.equal(holdsFortbytes(tracker), false, "11.01");
        // A profile that Season 11 took up while the Fortbytes still stayed.
        for (const [id, item] of Object.entries(items)) tracker.addItem(id, item);
      });
      login("9728272", (session, tracker) => assert.equal(holdsFortbytes(tracker), false, "11.01, left from before"));
      login(v941, (session, tracker) => {
        assert.equal(fortbyteQuests(session).length, 100);
        for (const id of Object.keys(items)) assert.ok(tracker.profile.items[id], items[id].templateId);
      });
    });
    // Every event schedule is its first season's, though later files keep it.
    const seasonOf = (id) => itemSeason({ items: {} }, { templateId: `ChallengeBundleSchedule:${id}`, attributes: {} });
    assert.deepEqual(["schedule_winterdeimos", "schedule_ltm_wax", "schedule_br_s10_daily_week01", "season10_ot_schedule"].map(seasonOf), [7, 9, 10, 10]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// CoreV2 #1119: Quest_BR_S9_Fortbyte_11 ("Completing 6 challenges from Week 1") counts the Acquire of
// Token:Fortbyte_WeeklyChallengesComplete_Week1, which QuestBundle_S9_Week_001 gives at 6 challenges done.
test("a Week's Fortbyte counts the week's 6-challenge token even when the week was done before the Fortbyte was held", () => {
  const weekQuest = /^quest:quest_br_s9_fortbyte_11$/i;
  const doWeek1 = (session) => {
    const { items } = session.profile("athena").profile;
    const [, bundle] = Object.entries(items).find(([, { templateId }]) => /questbundle_s9_week_001$/i.test(templateId));
    for (const firstItemId of bundle.attributes.grantedquestinstanceids.slice(0, 6)) {
      for (let questItemId = firstItemId; items[questItemId]; questItemId = items[questItemId].attributes.challenge_linked_quest_given) {
        const questId = items[questItemId].templateId.split(":")[1];
        advanceAthenaObjectives(session, getAthenaQuest(questId).objectives.map(({ name }) => ({ statName: name, count: 1_000_000 })));
      }
    }
    return bundle;
  };
  const weekFortbyte = (session) => Object.values(session.profile("athena").profile.items).find(({ templateId }) => weekQuest.test(templateId));
  const weekToken = (session) => Object.values(session.profile("athena").profile.items)
    .filter(({ templateId }) => templateId.toLowerCase() === "token:fortbyte_weeklychallengescomplete_week1").reduce((sum, item) => sum + item.quantity, 0);

  // Held from the start (Epic's way): the sixth challenge completes it at once.
  withConfig({}, () => withSession(v941, "byteweek", (session) => {
    setUpAthena(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    assert.equal(weekFortbyte(session).attributes.quest_state, "Active");
    assert.equal(doWeek1(session).attributes.num_quests_completed, 6);
    assert.equal(weekToken(session), 1);
    assert.equal(weekFortbyte(session).attributes.quest_state, "Claimed");
  }));

  // Week 1 done while the Fortbytes weren't given (no LobbySeason9 event): the Fortbyte given later counts the token held.
  withConfig({ mode: "off" }, () => withSession(v941, "byteweeklate", (session) => {
    setUpAthena(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    assert.equal(weekFortbyte(session), undefined);
    doWeek1(session);
    assert.equal(weekToken(session), 1);
    configureEvents({ mode: "auto", seasonStarts: { 9: replayDaysAgo(0) } });
    athenaQuestLogin(session);
    assert.equal(weekFortbyte(session).attributes.completion_glyph_11, 1);
    assert.equal(weekFortbyte(session).attributes.quest_state, "Claimed");
    assert.equal(weekToken(session), 1, "the token isn't given twice");
  }));

  // A profile whose week reached 6 without the step's token (paid before Core gave it): the quest login gives it from the
  // step reached, and the Fortbyte counts it. Week 1 at 5 of 7 tops up nothing.
  withConfig({}, () => withSession(v941, "byteweekstep", (session) => {
    setUpAthena(session);
    buyBattlePass(session, seasonRewardFunctions());
    athenaQuestLogin(session);
    const tracker = session.profile("athena");
    const [bundleId] = Object.entries(tracker.profile.items).find(([, { templateId }]) => /questbundle_s9_week_001$/i.test(templateId));
    tracker.setItemAttribute(bundleId, "num_quests_completed", 5);
    athenaQuestLogin(session);
    assert.equal(weekToken(session), 0);
    assert.equal(weekFortbyte(session).attributes.quest_state, "Active");
    tracker.setItemAttribute(bundleId, "num_quests_completed", 6);
    athenaQuestLogin(session);
    assert.equal(weekToken(session), 1);
    assert.equal(weekFortbyte(session).attributes.quest_state, "Claimed");
  }));
});
