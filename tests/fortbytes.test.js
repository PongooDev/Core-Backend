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
import { athenaQuestLogin, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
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
