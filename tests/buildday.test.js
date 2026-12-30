import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { inOriginalWindow } from "../src/events/ltms.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { snowdownDay, snowdownServed } from "../src/events/snowdown.js";
import { challengeSeasonBegin } from "../src/profiles/challenges.js";
import { crewSetNow } from "../src/store/crewsets.js";
import { onSeasonPage, seasonEnd, seasonMoment, seasonStart, shopDay } from "../src/store/itemshop.js";
import { post, request, send, startBackend, userLogin } from "./helpers.js";

// 15.10's replay starts on the day it came out, 15 December 2020, or stays with the season's if that is further (store/itemshop.js buildReplays).
const v1500 = "14835335";
const v1510 = "15014719";
const first1510 = "14937640";
const v1520 = "15070882";
const v1521 = "15083856";
const dayMs = 86400000;
const midnight = Math.floor(Date.now() / dayMs) * dayMs;
const dayAgo = (days) => new Date(midnight - days * dayMs).toISOString().slice(0, 10);
const momentDay = (build, inDays = 0) => inBuild(build, () => seasonMoment(new Date(Date.now() + inDays * dayMs)).toISOString().slice(0, 10));

// A backend whose Season 15 has run for some days ({15: day 1}), and what it saved.
async function onBackend(events, run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-buildday-"));
  if (events) fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify({ events }));
  const host = { backend: await startBackend({ dataDir }) };
  host.restart = async () => { await host.backend.close(); host.backend = await startBackend({ dataDir }); };
  host.saved = () => JSON.parse(fs.readFileSync(path.join(dataDir, "settings.json"), "utf8")).events;
  host.config = async (events) => assert.equal((await post(host.backend.port, "/admin/api/events/config", undefined, events)).status, 200);
  host.clock = async () => (await request(host.backend.port, "GET", "/admin/api/events/overview")).body.calendar.seasons[15];
  try { await run(host); } finally { await host.backend.close(); }
}

test("a fresh backend's 15.10 starts on 15 December, three days before Snowdown, and everything stands on that day", () => onBackend(null, async (host) => {
  // The panel's pages start nothing.
  const before = await host.clock();
  assert.deepEqual([before.started, before.builds.length, before.builds[0].day, before.builds[0].since], [false, 3, "2020-12-15", null]);
  assert.match(before.builds[0].text, /^15\.10 hasn't been played yet: when it is first played it starts on 15 December 2020/);
  for (const page of ["/admin/api/shop?season=15", "/admin/api/battlepass/overview?season=15"]) assert.equal((await request(host.backend.port, "GET", page)).status, 200);
  const looked = await host.clock();
  assert.deepEqual([looked.started, looked.builds[0].since], [false, null]);

  assert.equal(momentDay(v1510), "2020-12-15");
  assert.equal(momentDay(first1510), "2020-12-15");
  assert.deepEqual([host.saved().seasonStarts[15], host.saved().buildStarts], [dayAgo(0), { "15.10": dayAgo(0) }]);
  inBuild(v1510, () => {
    const now = new Date();
    const later = (days) => new Date(now.getTime() + days * dayMs);
    assert.equal(shopDay(now).date, "2020-12-15");
    assert.equal(seasonEnd(now).getTime(), midnight + 91 * dayMs, "the season ends on its own last day");
    assert.equal(Date.parse(challengeSeasonBegin(now)) <= midnight - 13 * dayMs, true, "its weeks count from 2 December");
    assert.ok(legendaryQuestFlagsNow(now).includes("EventFlag.LTQ_S15_Legendary_Week_02"));
    assert.deepEqual([snowdownServed(v1510, later(2)), snowdownServed(v1510, later(4)), snowdownDay(later(4))], [false, true, now.getUTCHours() >= 14 ? 1 : 0]);
    assert.deepEqual([crewSetNow(later(16)).month, crewSetNow(later(17)).month], ["2020-12", "2021-01"]);
    // A build named by its number stands on its own day wherever it is asked from.
    assert.equal(legendaryQuestFlagsNow(now, v1500).includes("EventFlag.LTQ_S15_Legendary_Week_02"), false);
  });
  assert.deepEqual([2, 5].map((days) => inOriginalWindow("snowdownShuffleDuos", v1510, new Date(Date.now() + days * dayMs), {})), [false, true]);
  // It goes on a day at a time, and 15.00 is where it always was.
  assert.deepEqual([1, 3, 30].map((days) => momentDay(v1510, days)), ["2020-12-16", "2020-12-18", "2021-01-14"]);
  assert.equal(momentDay(v1500), "2020-12-02");
  assert.equal(inBuild(v1500, () => seasonEnd().getTime()), midnight + 104 * dayMs);
}));

test("a host 5 days into Season 15 moves on to 15 December on 15.10 alone, and a restart keeps the day", () => onBackend({ seasonStarts: { 15: dayAgo(5) } }, async (host) => {
  assert.deepEqual([momentDay(v1500), momentDay(v1510)], ["2020-12-07", "2020-12-15"]);
  const clock = await host.clock();
  assert.deepEqual([clock.start, clock.shopDay, clock.builds[0].day, clock.builds[0].since], [dayAgo(5), "2020-12-07", "2020-12-15", dayAgo(0)]);
  assert.match(clock.builds[0].text, /^15\.10 is at 15 December 2020 today: it started on 15 December 2020, the day it came out/);
  // Snowdown's card has the times 15.10 gets, 15.00's Legendary Quests its own.
  const { body } = await request(host.backend.port, "GET", "/admin/api/events/overview");
  const starts = (id, step) => body.datedFlags.events.find((event) => event.id === id).steps.find((own) => own.step === step).dates.startAt;
  assert.equal(starts("operationSnowdown1510", "snowdown"), new Date(midnight + 3 * dayMs + 14 * 3600000).toISOString());
  assert.equal(starts("legendaryQuests1500", "week1").slice(0, 10), dayAgo(4));
  await host.restart();
  assert.deepEqual([host.saved().buildStarts, momentDay(v1500), momentDay(v1510), momentDay(v1510, 4)], [{ "15.10": dayAgo(0) }, "2020-12-07", "2020-12-15", "2020-12-19"]);
}));

test("a host 30 days into Season 15 keeps his place on 15.10, and one 15.10 day later nothing has moved", () => onBackend({ seasonStarts: { 15: dayAgo(30) } }, async (host) => {
  assert.deepEqual([momentDay(v1500), momentDay(v1510), momentDay(v1510, 1)], ["2021-01-01", "2021-01-01", "2021-01-02"]);
  assert.match((await host.clock()).builds[0].text, /it follows the season, which was already past 15 December 2020/);
}));

test("15.20 starts on 13 January 2021, the day it came out, and 15.10 keeps its own day beside it", () => onBackend(null, async (host) => {
  assert.deepEqual([momentDay(v1520), momentDay(v1510), momentDay(v1500)], ["2021-01-13", "2020-12-15", "2020-12-02"]);
  assert.deepEqual(host.saved().buildStarts, { "15.10": dayAgo(0), "15.20": dayAgo(0) });
}));

test("15.21 starts on 20 January 2021, the day it came out", () => onBackend(null, async (host) => {
  assert.deepEqual([momentDay(v1521), momentDay(v1520)], ["2021-01-20", "2021-01-13"]);
  assert.deepEqual(host.saved().buildStarts, { "15.20": dayAgo(0), "15.21": dayAgo(0) });
}));

test("a day the build was first served stays its day: 15 December is behind it, not under it", () =>
  onBackend({ seasonStarts: { 15: dayAgo(12) }, buildStarts: { "15.10": dayAgo(10) } }, async () => {
    assert.deepEqual([momentDay(v1500), momentDay(v1510)], ["2020-12-14", "2020-12-25"]);
  }));

test("the host's own season start is every build's, and one he takes away starts both again", () => onBackend({ seasonStarts: { 15: dayAgo(5) } }, async (host) => {
  assert.equal(momentDay(v1510), "2020-12-15");
  // Saving the page with the start it shows changes nothing.
  await host.config({ seasonStarts: { 15: dayAgo(5) }, rotationHour: 0 });
  assert.deepEqual([host.saved().seasonStartsSet, momentDay(v1510)], [[], "2020-12-15"]);
  await host.config({ seasonStarts: { 15: dayAgo(3) } });
  assert.deepEqual([host.saved().seasonStartsSet, host.saved().buildStarts], [["15"], {}]);
  assert.deepEqual([momentDay(v1500), momentDay(v1510)], ["2020-12-05", "2020-12-05"]);
  assert.match((await host.clock()).builds[0].text, /it follows the season start you set/);
  await host.restart();
  assert.deepEqual([momentDay(v1510), host.saved().buildStarts], ["2020-12-05", {}]);
  await host.config({ seasonStarts: { 15: null } });
  assert.deepEqual([momentDay(v1510), momentDay(v1500)], ["2020-12-15", "2020-12-02"]);
  assert.deepEqual([host.saved().seasonStartsSet, host.saved().buildStarts], [[], { "15.10": dayAgo(0) }]);
}));

test("a season's page, which shows 15.21's data, stays on 15.10's day for a host who hasn't played 15.21", () => onBackend({ seasonStarts: { 15: dayAgo(5) } }, async () => {
  assert.equal(momentDay(v1510), "2020-12-15");
  assert.equal(onSeasonPage(() => inBuild(v1521, () => new Date(seasonStart()).toISOString().slice(0, 10))), dayAgo(13));
}));

test("a season's page keeps the season's days until 15.10 has been played", () => onBackend({ seasonStarts: { 15: dayAgo(5) } }, async () => {
  const start = () => onSeasonPage(() => inBuild(v1510, () => new Date(seasonStart()).toISOString().slice(0, 10)));
  assert.equal(start(), dayAgo(5));
  momentDay(v1510);
  assert.equal(start(), dayAgo(13));
}));

test("an account that plays 15.00 and 15.10 on one backend keeps every weekly quest, each once", () => onBackend({ seasonStarts: { 15: dayAgo(5) } }, async (host) => {
  const player = await userLogin(host.backend.port, "BuildDay");
  const login = async (build, version) => {
    const headers = { "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.256.64bit`, Authorization: `bearer ${player.token}`,
      "Content-Type": "application/json", "Content-Length": 2 };
    const command = (name) => send({ host: "127.0.0.1", port: host.backend.port, method: "POST", headers,
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=athena&rvn=-1` }, "{}");
    assert.equal((await command("ClientQuestLogin")).status, 200);
    const { items } = (await command("QueryProfile")).body.profileChanges[0].profile;
    return Object.entries(items).filter(([, { templateId }]) => /^(Quest:quest_s15_(w\d|legendary|lq)|ChallengeBundle:|ChallengeBundleSchedule:)/i.test(templateId))
      .map(([id, { templateId }]) => `${templateId.toLowerCase()} ${id}`).sort();
  };
  const templates = (list) => list.map((entry) => entry.split(" ")[0]);
  const on1500 = await login(v1500, "15.00");
  const on1510 = await login(v1510, "15.10");
  const back = await login(v1500, "15.00");
  const again = await login(v1510, "15.10");
  assert.ok(templates(on1500).includes("challengebundle:missionbundle_s15_week_01"));
  assert.ok(!templates(on1500).includes("challengebundle:missionbundle_s15_week_02"), "Week 2 comes on 15.00's own day");
  assert.ok(templates(on1510).includes("challengebundle:missionbundle_s15_week_02"));
  for (const list of [on1510, back, again]) {
    assert.deepEqual(on1500.filter((entry) => !list.includes(entry)), [], "nothing is lost or given anew");
    assert.equal(new Set(templates(list)).size, list.length, "nothing is held twice");
  }
  assert.deepEqual(on1510.filter((entry) => !again.includes(entry)), []);
}));
