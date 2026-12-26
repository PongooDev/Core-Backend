import { test } from "node:test";
import assert from "node:assert/strict";
import { get, post, startBackend } from "./helpers.js";
import { buildsNow, eventCards, eventSchedules, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { battleBusEvents, battleBusGroups, sanitizeBattleBus } from "../src/events/battlebus.js";
import { datedEvent } from "../src/events/datedflags.js";
import { inBuild } from "../src/builds/context.js";
import { configureEvents } from "../src/events/events.js";
import { originalRocketLaunch, replayRocketLaunch, rocketLaunchStatus, rocketLaunchTimes, sanitizeRocketLaunch } from "../src/events/rocketlaunch.js";
import { seasonMoment, withoutSeasonStartRecording } from "../src/store/itemshop.js";

// The admin panel's Events page in plain words (Core-Backend #351): each event's state and one control, over the stores the
// events already had.
const admin = (backend, urlPath, body) => (body === undefined ? get(backend.port, `/admin/api${urlPath}`) : post(backend.port, `/admin/api${urlPath}`, null, body));
const card = (body, id) => body.schedules.find((entry) => entry.id === id);
const sees = (body, version) => body.buildsNow.find((build) => build.version === version).sees;
const hour = 3600000;

test("the rocket launch: a saved launch without a mode is the admin's own time, and Epic's dates follow Season 4's replay", () => {
  // Settings saved before the mode existed keep working: a time is the admin's own, none is off.
  assert.deepEqual(sanitizeRocketLaunch({ at: "2026-11-10T18:00:00Z", countdownHours: 12 }), { mode: "custom", at: "2026-11-10T18:00:00.000Z", countdownHours: 12 });
  assert.deepEqual(sanitizeRocketLaunch(undefined, { at: null, countdownHours: 48 }), { mode: "off", at: null, countdownHours: 48 });
  assert.equal(sanitizeRocketLaunch({}, { at: "2026-11-10T18:00:00.000Z", countdownHours: 48 }).mode, "custom");
  // Clearing the time turns it off; "dates" keeps the time for a later Custom.
  assert.equal(sanitizeRocketLaunch({ at: null }, { mode: "custom", at: "2026-11-10T18:00:00.000Z" }).mode, "off");
  assert.deepEqual(sanitizeRocketLaunch({ mode: "dates" }, { mode: "custom", at: "2026-11-10T18:00:00.000Z", countdownHours: 48 }),
    { mode: "dates", at: "2026-11-10T18:00:00.000Z", countdownHours: 48 });
  assert.equal(sanitizeRocketLaunch({ mode: "custom" }, { mode: "off", at: null }).mode, "off", "Custom needs a time");

  const now = new Date();
  const config = { mode: "auto", rocketLaunch: { mode: "dates", countdownHours: 48 } };
  withoutSeasonStartRecording(() => {
    const launch = now.getTime() + (Date.parse(originalRocketLaunch) - seasonMoment(now, null, 4).getTime());
    assert.equal(replayRocketLaunch(now), launch);
    assert.equal(rocketLaunchTimes(4166199, config, now).launch, launch);
    assert.equal(rocketLaunchStatus(now, config).launch, new Date(launch).toISOString());
    assert.equal(rocketLaunchStatus(now, config).mode, "dates");
    assert.equal(rocketLaunchTimes(4166199, { mode: "auto", rocketLaunch: { mode: "off", at: now.toISOString() } }, now), null, "off: no launch");
  });
});

test("one control per event: Off, Epic's dates, Custom start and end, Start now", () => {
  const now = new Date("2026-11-13T12:00:00.000Z");
  const unknown = scheduleEventPatch({ event: "nope", mode: "off" });
  assert.ok(unknown.error);
  assert.ok(scheduleEventPatch({ event: "blockbuster2018", mode: "off" }).error, "an event its builds run by themselves has no schedule");
  assert.ok(scheduleEventPatch({ event: "cube", mode: "sometimes" }).error);
  assert.ok(scheduleEventPatch({ event: "cube", mode: "custom", startAt: "2026-11-20T00:00:00Z", endAt: "2026-11-19T00:00:00Z" }).error, "the end before the start");
  assert.ok(scheduleEventPatch({ event: "butterfly", mode: "custom", startAt: "2026-11-20T00:00:00Z", endAt: "2026-11-21T00:00:00Z" }).error, "the Butterfly takes a start only");
  assert.ok(scheduleEventPatch({ event: "cube", mode: "custom" }).error, "Custom without times and none saved");
  assert.deepEqual(scheduleEventPatch({ event: "cube", mode: "custom" }, { datedFlags: { cube: { mode: "dates", schedule: [{ step: "spawn", startAt: "2026-11-20T00:00:00.000Z", endAt: null }] } } }),
    { patch: { datedFlags: { cube: { mode: "custom" } } } }, "Custom without times uses the saved ones");

  // Modes alone: each store's own.
  assert.deepEqual(scheduleEventPatch({ event: "cube", mode: "dates" }).patch, { datedFlags: { cube: { mode: "dates" } } });
  assert.deepEqual(scheduleEventPatch({ event: "birthday", mode: "build" }).patch, { datedFlags: { birthday: { mode: "build" } } });
  assert.deepEqual(scheduleEventPatch({ event: "rocket", mode: "dates" }).patch, { rocketLaunch: { mode: "dates" } });
  assert.deepEqual(scheduleEventPatch({ event: "oddities", mode: "launch" }).patch, { season4Flags: { oddities: "launch" } });
  assert.deepEqual(scheduleEventPatch({ event: "stormDestruction", mode: "always", percent: 25 }).patch, { stormDestruction: { mode: "always", percent: 25 } });
  assert.ok(scheduleEventPatch({ event: "stormDestruction", mode: "always", percent: 250 }).error);
  assert.deepEqual(scheduleEventPatch({ event: "contentUpdates", mode: "all" }).patch, { contentUpdates: { mode: "all" } });
  assert.deepEqual(scheduleEventPatch({ event: "meteorStrike", mode: "impact" }).patch, { meteorStrike: "impact" });

  // The Cube from its appearing to its sinking: Epic's 26 days squeezed into a week, the crack before it at the same scale.
  const cube = datedEvent("cube");
  const spawnAt = Date.parse("2026-11-14T20:00:00.000Z");
  const lakeAt = Date.parse("2026-11-21T20:00:00.000Z");
  const { patch } = scheduleEventPatch({ event: "cube", mode: "custom", startAt: new Date(spawnAt).toISOString(), endAt: new Date(lakeAt).toISOString() }, {}, now);
  const steps = Object.fromEntries(patch.datedFlags.cube.schedule.map((entry) => [entry.step, entry]));
  assert.equal(patch.datedFlags.cube.mode, "custom");
  assert.equal(Date.parse(steps.spawn.startAt), spawnAt);
  assert.equal(Date.parse(steps.lake.startAt), lakeAt);
  const scale = (lakeAt - spawnAt) / (cube.steps.find(({ id }) => id === "lake").start - cube.steps.find(({ id }) => id === "spawn").start);
  assert.equal(Date.parse(steps.crack.startAt), spawnAt - Math.round((cube.steps.find(({ id }) => id === "spawn").start - cube.steps.find(({ id }) => id === "crack").start) * scale));
  // Start now: the Cube appears 30 seconds on, for the final bolt.
  const started = scheduleEventPatch({ event: "cube", mode: "now" }, {}, now).patch.datedFlags.cube.schedule.find(({ step }) => step === "spawn");
  assert.equal(Date.parse(started.startAt), now.getTime() + 30000);
  // A one-step event's start and end are its own.
  const stakes = scheduleEventPatch({ event: "highStakes", mode: "custom", startAt: "2026-11-15T10:00:00Z", endAt: "2026-11-16T10:00:00Z" }, {}, now).patch.datedFlags.highStakes.schedule;
  assert.deepEqual(stakes, [{ step: "challenges", startAt: "2026-11-15T10:00:00.000Z", endAt: "2026-11-16T10:00:00.000Z" }]);
  // The Overtime Challenges end with Season 7 (28 February 2019): their end picker is a real end, not a start-only event.
  const overtime = scheduleEventPatch({ event: "overtime", mode: "custom", startAt: "2026-11-20T00:00:00Z", endAt: "2026-11-27T00:00:00Z" }, {}, now).patch.datedFlags.overtime;
  assert.equal(overtime.mode, "custom");
  assert.deepEqual(overtime.schedule, [{ step: "challenges", startAt: "2026-11-20T00:00:00.000Z", endAt: "2026-11-27T00:00:00.000Z" }]);
  // The rifts: the first forming at the start, the last object going at the end, eight spacings on.
  const rifts = scheduleEventPatch({ event: "oddities", mode: "custom", startAt: "2026-11-14T00:00:00Z", endAt: "2026-11-15T00:00:00Z" }, {}, now).patch.season4Flags;
  assert.equal(rifts.oddities, "custom");
  assert.equal(rifts.schedule[0].tellAt, "2026-11-14T00:00:00.000Z");
  assert.equal(rifts.schedule[7].eventAt, "2026-11-15T00:00:00.000Z");
  // The rocket: a custom time, and now.
  assert.deepEqual(scheduleEventPatch({ event: "rocket", mode: "custom", startAt: "2026-11-20T19:30:00Z", countdownHours: 12 }).patch,
    { rocketLaunch: { mode: "custom", at: "2026-11-20T19:30:00.000Z", countdownHours: 12 } });
  assert.equal(scheduleEventPatch({ event: "rocket", mode: "now" }, {}, now).patch.rocketLaunch.at, now.toISOString());
});

test("plain-words states: the event mode and the Seasonal Events switch come first", () => {
  const now = new Date();
  const base = { now, config: { mode: "auto" }, seasonalEvents: true, rocket: { mode: "off", phase: "unscheduled" }, dated: { events: [] }, season4: { oddities: "off", rifts: [] },
    storm: { mode: "dates", percent: 10, inDates: false, builds: {} } };
  const of = (options, id) => eventSchedules({ ...base, ...options }).find((entry) => entry.id === id).state;
  assert.equal(of({}, "fortnitemares2017").tone, "dates");
  assert.equal(of({}, "rocket").text, "Off: the rocket waits in its lair");
  assert.equal(of({ config: { mode: "force_fortnitemares" } }, "fortnitemares2017").tone, "on");
  assert.match(of({ config: { mode: "force_fortnitemares" } }, "winter2017").text, /^Not running/);
  assert.match(of({ config: { mode: "off" } }, "blockbuster2018").text, /All off/);
  assert.match(of({ seasonalEvents: false }, "blockbuster2018").text, /Seasonal Events switch/);
  const rocket = of({ rocket: { mode: "custom", phase: "scheduled", launch: new Date(now.getTime() + hour).toISOString() } }, "rocket");
  assert.deepEqual([rocket.tone, rocket.text], ["scheduled", "Scheduled: launches {at}"]);
  assert.equal(of({ rocket: { mode: "dates", phase: "countdown", launch: new Date(now.getTime() + hour).toISOString() } }, "rocket").text, "Follows Epic's dates. On now: counting down to the launch, {at}");
  // Every event with a schedule has a control; the ones their builds run by themselves don't.
  for (const entry of eventSchedules(base)) assert.equal(entry.kind === "build", !entry.modes.length, entry.id);
  assert.ok(eventCards.every((entry) => entry.seasons.length && entry.ranges.length && entry.builds));
});

test("Season 8's lobby: 8.00's and 8.20's card and flag, and what their players see", () => {
  const lobby = eventCards.find((entry) => entry.id === "season8Lobby");
  assert.deepEqual([lobby.seasons, lobby.builds, lobby.ranges, lobby.flags], [[8], "8.00 – 8.51", [[5203069, 6165369]], ["EventFlag.LobbySeason8"]]);
  const base = { now: new Date(), config: { mode: "auto" }, seasonalEvents: true, rocket: { mode: "off", phase: "unscheduled" }, dated: { events: [] },
    season4: { oddities: "off", rifts: [] }, storm: { mode: "dates", percent: 10, inDates: false, builds: {} } };
  const schedules = eventSchedules(base);
  const entry = schedules.find((item) => item.id === "season8Lobby");
  assert.deepEqual([entry.kind, entry.state.tone, entry.state.nowLabel], ["build", "dates", "on"]);
  assert.equal(buildsNow([{ version: "8.00", cl: 5203069 }], schedules, base.storm)[0].sees, "Siphon and material changes (Solo, Duos, Squads) · Love Storm and Yarrr! (Save the World) · Season 8 lobby · Mutant Storm and Mini-Boss alerts (Save the World)");
  assert.equal(eventSchedules({ ...base, seasonalEvents: false }).find((item) => item.id === "season8Lobby").state.tone, "off");
});

test("the Events page's API: the overview's plain words, the one control and what each build's players see now", async () => {
  const backend = await startBackend();
  try {
    let overview = (await admin(backend, "/events/overview")).body;
    assert.ok(Array.isArray(overview.schedules) && Array.isArray(overview.buildsNow));
    assert.equal(card(overview, "rocket").mode, "off");
    assert.deepEqual(card(overview, "rocket").modes, ["off", "dates", "custom"]);
    assert.equal(card(overview, "blockbuster2018").state.tone, "dates");
    assert.match(sees(overview, "4.5"), /^Blockbuster/);
    assert.equal(sees(overview, "1.7.2"), "No event: the base game");
    assert.equal(sees(overview, "8.00"), "Siphon and material changes (Solo, Duos, Squads) · The Block's community builds: Cryptic Castle, by HellraiserGaming · Love Storm and Yarrr! (Save the World) · Season 8 lobby · Mutant Storm and Mini-Boss alerts (Save the World)");
    // The Birthday Challenges as 5.10 ran them: 5.10's players get them, 5.21's don't.
    assert.match(sees(overview, "5.10"), /Birthday Challenges/);
    assert.doesNotMatch(sees(overview, "5.21"), /Birthday Challenges/);
    assert.ok(card(overview, "fortnitemares2018").links.some(({ href }) => href === "#/matchmaking"));

    // Start the rocket's launch now: 4.5's players see it.
    let res = await admin(backend, "/events/schedule", { event: "rocket", mode: "now" });
    assert.equal(res.status, 200);
    assert.equal(card(res.body, "rocket").state.tone, "on");
    assert.match(sees(res.body, "4.5"), /Rocket launch \(Blast Off\): launching/);
    assert.doesNotMatch(sees(res.body, "4.4.2"), /Rocket/);
    // Epic's dates through the rocket's own route too, and Off.
    res = await admin(backend, "/events/rocket", { action: "dates" });
    assert.equal(res.body.rocketLaunch.mode, "dates");
    res = await admin(backend, "/events/rocket", { action: "clear" });
    assert.deepEqual([res.body.rocketLaunch.mode, res.body.rocketLaunch.phase], ["off", "unscheduled"]);

    // The Cube at a custom time, stored as the dated event's own schedule.
    const startAt = new Date(Date.now() + 2 * hour).toISOString();
    res = await admin(backend, "/events/schedule", { event: "cube", mode: "custom", startAt });
    assert.equal(res.status, 200);
    assert.equal(card(res.body, "cube").mode, "custom");
    assert.equal(card(res.body, "cube").startAt, startAt);
    overview = (await admin(backend, "/events/overview")).body;
    assert.equal(overview.eventsConfig.datedFlags.cube.mode, "custom");
    assert.equal(overview.datedFlags.events.find(({ id }) => id === "cube").steps.find(({ step }) => step === "spawn").current.startAt, startAt);
    assert.equal(card(overview, "cube").state.tone, "on", "the crack and its lightning come before the Cube appears");
    res = await admin(backend, "/events/schedule", { event: "cube", mode: "off" });
    assert.equal(card(res.body, "cube").state.text, "Off");

    // Bad input is refused.
    assert.equal((await admin(backend, "/events/schedule", { event: "cube", mode: "custom", startAt: "soon" })).status, 400);
    assert.equal((await admin(backend, "/events/schedule", { event: "fortnitemares2018", mode: "off" })).status, 400);

    // The page.
    const panel = await get(backend.port, "/admin");
    assert.ok(panel.body.includes("/admin/api/events/schedule"));
    assert.ok(panel.body.includes("What players see now"));
  } finally {
    backend.close();
  }
});

test("the Final Showdown card: on Epic's dates 9.41 is the island after the fight, and Start now plays the event", () => {
  const showdown = eventCards.find((entry) => entry.id === "finalShowdown");
  assert.match(showdown.about, /ran on 9\.40, on 20 July 2019 at 18:00 UTC/);
  assert.match(showdown.about, /9\.41 always shows the island after the fight/);
  assert.match(showdown.about, /Start now/);
  const dated = { events: [{ id: "finalShowdown", mode: "dates", modes: ["off", "dates", "custom"], steps: [] }] };
  const [entry] = eventSchedules({ now: new Date("2026-11-30T00:00:00Z"), dated }).filter((card) => card.id === "finalShowdown");
  assert.match(entry.state.text, /On 9\.41: 9\.41 shows the island after the fight/);
  assert.deepEqual(entry.state.onRanges, [[7609292, 7609292]]);
  assert.equal(entry.state.nowLabel, "the island after the fight");
});

test("the Battle Bus cards (#458): one per build group with an event bus, Epic's dates by default, or a bus that build's paks hold", () => {
  const cards = eventCards.filter(({ choice }) => choice === "battleBus");
  assert.deepEqual(cards.map(({ group }) => group), battleBusGroups.map(({ id }) => id));
  const modes = Object.fromEntries(eventSchedules({ now: new Date(), config: {} }).filter(({ id }) => id.startsWith("battleBus")).map(({ id, mode, modes }) => [id, [mode, ...modes]]));
  assert.deepEqual(modes, {
    battleBus2: ["dates", "dates", "standard", "winter"], battleBus5: ["dates", "dates", "standard", "birthday"], battleBus6: ["dates", "dates", "standard", "halloween"],
    battleBus700: ["dates", "dates", "standard", "halloween", "winter"], battleBus710: ["dates", "dates", "standard", "halloween", "holiday"],
    battleBus7: ["dates", "dates", "standard", "halloween"], battleBus941: ["dates", "dates", "standard", "worldCup", "birthday2nd"],
    battleBus1420: ["dates", "dates", "standard", "stark", "birthday3rd", "halloween"], battleBus1430: ["dates", "dates", "standard", "stark", "birthday3rd", "halloween"],
    battleBus1450: ["dates", "dates", "standard", "stark", "stark2", "birthday3rd", "halloween"],
    battleBus1460: ["dates", "dates", "standard", "stark", "stark2", "stark3", "birthday3rd", "halloween"],
    battleBus1500: ["dates", "dates", "standard", "stark", "stark2", "stark3", "birthday3rd", "halloween"] });
  assert.deepEqual(scheduleEventPatch({ event: "battleBus6", mode: "halloween" }), { patch: { battleBus: { season6: "halloween" } } });
  assert.ok(scheduleEventPatch({ event: "battleBus6", mode: "winter" }).error, "6.20's paks have no holiday bus");
  assert.deepEqual(sanitizeBattleBus({ season6: "dates", build941: "worldCup", season7: "worldCup", nope: "standard" }, { season6: "halloween" }), { build941: "worldCup" });

  const types = (cl, events, battleBus) => {
    configureEvents({ mode: "auto", battleBus });
    try {
      return inBuild(cl, () => battleBusEvents(events.map((eventType) => ({ eventType, activeUntil: "9999-12-31T23:59:59.999Z" })))).map(({ eventType }) => eventType);
    } finally {
      configureEvents(null);
    }
  };
  // Epic's dates leave every build but 9.41 as its events serve it.
  assert.deepEqual(types("3807424", ["EventFlag.Winter2017", "EventFlag.WinterBattleBus"]), ["EventFlag.Winter2017", "EventFlag.WinterBattleBus"]);
  assert.deepEqual(types("3807424", ["EventFlag.Winter2017", "EventFlag.WinterBattleBus"], { winter2017: "standard" }), ["EventFlag.Winter2017"]);
  assert.deepEqual(types("4240749", ["EventFlag.Anniversary2018_BR"], { birthday2018: "birthday" }), ["EventFlag.Anniversary2018_BR", "EventFlag.BirthdayBattleBus"]);
  assert.deepEqual(types("4543176", [], { season6: "halloween" }), ["EventFlag.HalloweenBattleBus"]);
  assert.deepEqual(types("4629139", ["EventFlag.HalloweenBattleBus"], { build700: "winter" }), ["EventFlag.WinterBattleBus"]);
  assert.deepEqual(types("4667333", ["TopSecret", "HLDY_01"], { build710: "halloween" }), ["HLDY_01", "EventFlag.HalloweenBattleBus"]);
  // Season 14's Halloween bus takes the improved bus's place, and only when chosen (#600).
  for (const [cl, group] of [["14354056", "build1420"], ["14456520", "build1430"], ["14550713", "build1430"], ["14643651", "build1450"], ["14786821", "build1460"], ["14835335", "build1500"]]) {
    assert.deepEqual(types(cl, ["EventFlag.BusUpgrade1"], { [group]: "halloween" }), ["EventFlag.HalloweenBattleBus"], cl);
    assert.deepEqual(types(cl, ["EventFlag.BusUpgrade1"]), ["EventFlag.BusUpgrade1"], cl);
  }
  assert.deepEqual(types("4424678", ["EventFlag.LobbySeason6"], { birthday2018: "birthday" }), ["EventFlag.LobbySeason6"], "6.01 has no card");
  configureEvents({ mode: "force_winter2017", battleBus: { winter2017: "standard" } });
  try {
    assert.deepEqual(inBuild("3807424", () => battleBusEvents([{ eventType: "EventFlag.WinterBattleBus", activeUntil: "x" }])).length, 1, "only the Automatic mode");
  } finally {
    configureEvents(null);
  }
});
