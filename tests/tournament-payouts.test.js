import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { createTournamentStore, leaderboardOf, validatePayoutTable } from "../src/tournaments/store.js";
import { createPayoutSettler, eventsServicePayoutTable, payoutKey, payoutLines, payoutsDue, rewardTableOf, settleEvent, unknownPayoutItems } from "../src/tournaments/payouts.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { eventsDownload } from "../src/tournaments/eventsservice.js";
import { tournamentInformationFor, tournamentOf } from "../src/tournaments/showdown.js";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #361: an event's prizes for points reached and final places, V-Bucks and items, once per player per event.
const outfit = "AthenaCharacter:CID_028_Athena_Commando_F";

async function withStore(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-payouts-"));
  try {
    return await run(createTournamentStore(dataDir), dataDir);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test("an event's prizes are checked and kept in order: points prizes, then places, each giving something (#361)", () => {
  assert.deepEqual(validatePayoutTable(null), []);
  assert.deepEqual(validatePayoutTable([
    { scoringType: "rank", threshold: 3, vbucks: 100 },
    { scoringType: "value", threshold: 20, vbucks: "250", items: [` ${outfit} `, outfit] },
    { scoringType: "rank", threshold: 1, items: [outfit] }
  ]), [
    { scoringType: "value", threshold: 20, vbucks: 250, items: [outfit] },
    { scoringType: "rank", threshold: 1, vbucks: 0, items: [outfit] },
    { scoringType: "rank", threshold: 3, vbucks: 100, items: [] }
  ]);
  for (const bad of [
    [{ scoringType: "best", threshold: 1, vbucks: 1 }],
    [{ scoringType: "value", threshold: 0, vbucks: 1 }],
    [{ scoringType: "rank", threshold: 1001, vbucks: 1 }],
    [{ scoringType: "value", threshold: 5 }],
    [{ scoringType: "value", threshold: 5, vbucks: -1 }],
    [{ scoringType: "value", threshold: 5, items: ["not an item"] }],
    [{ scoringType: "rank", threshold: 2, vbucks: 1 }, { scoringType: "rank", threshold: 2, vbucks: 5 }],
    "prizes"
  ]) assert.throws(() => validatePayoutTable(bad), Error, JSON.stringify(bad));
  // A points prize and a place prize may share a number.
  assert.equal(validatePayoutTable([{ scoringType: "rank", threshold: 2, vbucks: 1 }, { scoringType: "value", threshold: 2, vbucks: 1 }]).length, 2);
  assert.deepEqual(unknownPayoutItems([{ items: [outfit, "AthenaCharacter:CID_Nobody"] }]), ["AthenaCharacter:CID_Nobody"]);
});

test("points prizes are owed once reached, place prizes only once the event is over and to qualified players, ties sharing (#361)", () => withStore((store) => {
  const now = new Date("2026-11-14T12:00:00Z");
  const event = store.create({ playlist: "showdownSolo", payoutTable: [
    { scoringType: "value", threshold: 6, vbucks: 100 }, { scoringType: "value", threshold: 12, vbucks: 200 },
    { scoringType: "rank", threshold: 1, vbucks: 1000 }, { scoringType: "rank", threshold: 3, vbucks: 300 }] }, now);
  // Epic's in-game points: a win with 7 eliminations is 6.
  store.recordResult("a", 58071, { place: 1, kills: 7, matchId: "m1" }, now);
  store.recordResult("b", 58071, { place: 1, kills: 7, matchId: "m2" }, now);
  store.recordResult("c", 58071, { place: 20, kills: 0, matchId: "m3" }, now);
  let saved = store.get(event.id);
  assert.deepEqual(payoutsDue(saved, "a").map(payoutKey), ["value:6"]);
  assert.deepEqual(payoutsDue(saved, "c"), []);
  assert.deepEqual(payoutsDue(saved, "nobody"), []);
  store.markPaid(event.id, "a", ["value:6"], now);
  saved = store.get(event.id);
  assert.deepEqual(payoutsDue(saved, "a"), [], "not twice");
  // Over: a and b tie for first, so both are owed the first-place and top-3 prizes; c is ranked 3rd but scored nothing.
  assert.deepEqual(leaderboardOf(saved).map(({ accountId, rank }) => [accountId, rank]), [["a", 1], ["b", 1], ["c", 3]]);
  assert.deepEqual(payoutsDue(saved, "a", { final: true }).map(payoutKey), ["rank:1", "rank:3"]);
  assert.deepEqual(payoutsDue(saved, "b", { final: true }).map(payoutKey), ["value:6", "rank:1", "rank:3"]);
  assert.deepEqual(payoutsDue(saved, "c", { final: true }).map(payoutKey), ["rank:3"]);
  // A reset of the points doesn't give a prize again.
  store.reset(event.id);
  store.recordResult("a", 58071, { place: 1, kills: 7, matchId: "m4" }, now);
  assert.deepEqual(payoutsDue(store.get(event.id), "a").map(payoutKey), []);

  // Solo Showdown's May 2018 rules: 50 matches to qualify for a place prize.
  const showdown = store.create({ playlist: "soloShowdown", payoutTable: [{ scoringType: "rank", threshold: 1, vbucks: 5 }] }, now);
  store.recordResult("a", 51, { place: 1, kills: 0, matchId: "s1" }, now);
  assert.deepEqual(payoutsDue(store.get(showdown.id), "a", { final: true }), []);
}));

test("the game is served the points prizes as the window's rewardTable and every prize in its EVENT DETAILS text (#361)", () => withStore((store) => {
  const now = new Date("2026-11-14T12:00:00Z");
  const event = store.create({ name: "Cup", playlist: "showdownSolo", payoutTable: [
    { scoringType: "value", threshold: 6, vbucks: 1500, items: [outfit] }, { scoringType: "rank", threshold: 1, vbucks: 10000 }] }, now);
  assert.deepEqual(rewardTableOf(event), [{ pointsEarned: 6, mcpTokenRewards: [outfit] }]);
  assert.deepEqual(tournamentOf(event).eventWindows[0].eventData.rewardTable, [{ pointsEarned: 6, mcpTokenRewards: [outfit] }]);
  const [line1, line2] = payoutLines(event);
  assert.match(line1, /^Reach 6 points: 1,500 V-Bucks, \S/);
  assert.equal(line2, "1st place: 10,000 V-Bucks");
  const entry = tournamentInformationFor("4480234", now, store).tournament_info.tournaments[0];
  assert.match(entry.details_description, /Prizes: Reach 6 points: 1,500 V-Bucks, .*; 1st place: 10,000 V-Bucks\.$/);
  // Without prizes, as before.
  const plain = store.create({ name: "Plain", playlist: "showdownSolo" }, now);
  assert.deepEqual(tournamentOf(plain).eventWindows[0].eventData.rewardTable, []);
  assert.doesNotMatch(tournamentInformationFor("4480234", now, store).tournament_info.tournaments[1].details_description, /Prizes/);
}));

test("the place prizes' timer fires at the next end of an event with prizes, and settles events already over (#361)", () => withStore(async (store) => {
  let clock = new Date("2026-11-14T12:00:00Z");
  const timers = [];
  const settled = [];
  const context = { tournaments: { ...store, markSettled: (id, at) => { settled.push(id); return store.markSettled(id, at); } } };
  const over = store.create({ playlist: "showdownSolo", endsAt: "2026-11-14T11:00:00Z", startsAt: "2026-11-14T10:00:00Z",
    payoutTable: [{ scoringType: "rank", threshold: 1, vbucks: 5 }] }, new Date("2026-11-14T09:00:00Z"));
  const later = store.create({ playlist: "showdownSolo", endsAt: "2026-11-14T13:00:00Z", payoutTable: [{ scoringType: "rank", threshold: 1, vbucks: 5 }] }, clock);
  store.create({ playlist: "showdownSolo", endsAt: "2026-11-14T12:30:00Z" }, clock);
  const settler = createPayoutSettler(context, { now: () => clock, setTimer: (run, ms) => { timers.push({ run, ms }); return timers.length; }, clearTimer: () => {} });
  assert.equal(settler.schedule(), Date.parse("2026-11-14T13:00:00Z"), "the event without prizes sets no timer");
  await setImmediate();
  assert.deepEqual(settled, [over.id]);
  assert.equal(timers.at(-1).ms, 60 * 60 * 1000 + 1);
  clock = new Date("2026-11-14T13:00:00.001Z");
  timers.at(-1).run();
  await setImmediate();
  assert.deepEqual(settled, [over.id, later.id]);
  assert.ok(store.get(later.id).payoutsSettledAt);
  assert.equal(timers.length, 1, "nothing left to wait for");
}));

// Core-Backend #580: the prizes go out in slices. A backend stopped midway gives the rest at its next start, none twice.
test("prizes broken off midway are given to the rest at the next start, none twice; an event reset meanwhile gives no more and isn't settled", () => withStore(async (store, dataDir) => {
  const players = Array.from({ length: 6 }, (_, index) => `player${index}`);
  const prizes = [{ scoringType: "value", threshold: 1, vbucks: 50 }, { scoringType: "rank", threshold: 10, vbucks: 100 }];
  const begun = new Date("2026-11-14T10:00:00Z");
  const after = new Date("2026-11-14T12:00:00Z");
  const cup = (name) => {
    const event = store.create({ name, playlist: "showdownSolo", startsAt: begun.toISOString(), endsAt: "2026-11-14T11:00:00Z", payoutTable: prizes }, begun);
    players.forEach((accountId, index) => { event.players[accountId] = { matches: [{ matchId: `${name}${index}`, place: 1, kills: 2, points: 5, at: begun.toISOString() }] }; });
    return event;
  };
  const profiles = createProfileStore(dataDir);
  const held = () => players.map((accountId) => vbucks(openSession(profiles, accountId).profile("profile0").profile));
  const start = held();
  const gained = () => held().map((amount, index) => amount - start[index]);
  const event = cup("Cup");
  // The backend stops: the third player's prize is the last one written.
  let given = 0;
  const stopped = { tournaments: { ...store, get: (id) => (given >= 3 ? null : store.get(id)), markPaid: (...args) => { given++; return store.markPaid(...args); } }, profiles };
  await settleEvent(stopped, event.id, after);
  assert.equal(gained().filter((amount) => amount === 150).length, 3);
  const next = createTournamentStore(dataDir);
  assert.equal(next.get(event.id).payoutsSettledAt, undefined);
  assert.equal(await settleEvent({ tournaments: next, profiles }, event.id, after), true);
  assert.deepEqual(gained(), players.map(() => 150));
  assert.ok(next.get(event.id).payoutsSettledAt);
  assert.equal(await settleEvent({ tournaments: next, profiles }, event.id, after), false);

  // The admin resets the points after the second player's prizes.
  const again = cup("Again");
  given = 0;
  const reset = { tournaments: { ...store, markPaid: (...args) => { const paid = store.markPaid(...args); if (++given === 2) store.reset(again.id); return paid; } }, profiles };
  await settleEvent(reset, again.id, after);
  assert.equal(gained().filter((amount) => amount === 300).length, 2);
  assert.equal(store.get(again.id).payoutsSettledAt, undefined);
}));

test("a prize whose profile couldn't be saved is still owed, and given the next time the ended event is settled", () => withStore(async (store, dataDir) => {
  const begun = new Date("2026-11-14T10:00:00Z");
  const after = new Date("2026-11-14T12:00:00Z");
  const event = store.create({ name: "Cup", playlist: "showdownSolo", startsAt: begun.toISOString(), endsAt: "2026-11-14T11:00:00Z",
    payoutTable: [{ scoringType: "rank", threshold: 10, vbucks: 100 }] }, begun);
  for (const accountId of ["lucky", "unlucky"]) event.players[accountId] = { matches: [{ matchId: "m1", place: 1, kills: 2, points: 5, at: begun.toISOString() }] };
  const profiles = createProfileStore(dataDir);
  const held = () => ["lucky", "unlucky"].map((accountId) => vbucks(openSession(profiles, accountId).profile("profile0").profile));
  const start = held();
  // Windows refuses the rename while a virus scanner has the file open.
  const locked = { ...profiles, save: (profile) => {
    if (profile.accountId === "unlucky") throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
    return profiles.save(profile);
  } };
  await settleEvent({ tournaments: store, profiles: locked }, event.id, after);
  assert.deepEqual(held(), [start[0] + 100, start[1]]);
  assert.equal(event.payoutsSettledAt, undefined);
  assert.equal(await settleEvent({ tournaments: store, profiles }, event.id, after), true);
  assert.deepEqual(held(), start.map((amount) => amount + 100));
  assert.ok(event.payoutsSettledAt);
}));

const queryProfile = async (backend, player, profileId) => (await post(backend.port,
  `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=${profileId}&rvn=-1`, player.token, {})).body.profileChanges[0].profile;
const vbucks = (profile) => Object.values(profile.items).filter((item) => /^currency:mtx/i.test(item.templateId) && item.attributes.platform === "Epic")
  .reduce((total, item) => total + item.quantity, 0);

test("the admin panel's prizes: refused for an unknown item, a points prize given in the match that reaches it, place prizes at the end, once (#361)", async () => {
  const backend = await startBackend();
  try {
    const winner = await userLogin(backend.port, "PrizeWinner");
    const second = await userLogin(backend.port, "PrizeSecond");
    const refused = await post(backend.port, "/admin/api/tournaments", undefined, { playlist: "showdownSolo",
      payoutTable: [{ scoringType: "rank", threshold: 1, items: ["AthenaCharacter:CID_Nobody"] }] });
    assert.equal(refused.status, 400);
    assert.match(refused.body.errorMessage ?? JSON.stringify(refused.body), /CID_Nobody/);

    const created = await post(backend.port, "/admin/api/tournaments", undefined, { name: "Prize Cup", playlist: "showdownSolo",
      payoutTable: [{ scoringType: "value", threshold: 6, vbucks: 500 }, { scoringType: "rank", threshold: 1, vbucks: 1000, items: [outfit] }] });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const { id } = created.body.event;
    assert.equal(created.body.event.payoutTable.length, 2);
    assert.equal(created.body.event.paid, undefined);

    const start = { winner: vbucks(await queryProfile(backend, winner, "profile0")), second: vbucks(await queryProfile(backend, second, "profile0")) };
    const dedicated = await dedicatedServerToken(backend.port);
    const report = (matchId, results) => {
      const text = JSON.stringify({ playlistId: 58071, matchId, countWins: true, results: results.map((result) => ({ secondsAlive: 600, ...result })) });
      return send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults", headers: {
        "User-Agent": "Core V2", Authorization: `bearer ${dedicated}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
    };
    // 6 points (a win, 7 eliminations) and 1 point (Top 10).
    await report("match1", [{ accountId: winner.accountId, place: 1, kills: 7 }, { accountId: second.accountId, place: 8, kills: 0 }]);
    assert.equal(vbucks(await queryProfile(backend, winner, "profile0")), start.winner + 500);
    assert.equal(vbucks(await queryProfile(backend, second, "profile0")), start.second);
    await report("match2", [{ accountId: winner.accountId, place: 1, kills: 7 }]);
    assert.equal(vbucks(await queryProfile(backend, winner, "profile0")), start.winner + 500, "a points prize once");

    let event = (await get(backend.port, `/admin/api/tournaments/${id}`)).body;
    assert.deepEqual(event.paidPlayers, { [winner.accountId]: ["value:6"] });

    // A points prize saved at 1 point goes to the second player at once.
    const saved = await post(backend.port, `/admin/api/tournaments/${id}/payouts`, undefined, { payoutTable: [
      { scoringType: "value", threshold: 6, vbucks: 500 }, { scoringType: "value", threshold: 1, vbucks: 50 }, { scoringType: "rank", threshold: 1, vbucks: 1000, items: [outfit] }] });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(vbucks(await queryProfile(backend, second, "profile0")), start.second + 50);
    assert.equal(vbucks(await queryProfile(backend, winner, "profile0")), start.winner + 550);

    await post(backend.port, `/admin/api/tournaments/${id}/end`, undefined, {});
    assert.equal(vbucks(await queryProfile(backend, winner, "profile0")), start.winner + 1550);
    assert.equal(vbucks(await queryProfile(backend, second, "profile0")), start.second + 50);
    const locker = await queryProfile(backend, winner, "athena");
    assert.ok(Object.values(locker.items).some((item) => item.templateId.toLowerCase() === outfit.toLowerCase()), "the outfit is in the locker");
    event = (await get(backend.port, `/admin/api/tournaments/${id}`)).body;
    assert.ok(event.payoutsSettledAt);
    // Ending again or saving the same prizes gives nothing more.
    await post(backend.port, `/admin/api/tournaments/${id}/end`, undefined, {});
    await post(backend.port, `/admin/api/tournaments/${id}/payouts`, undefined, { payoutTable: event.payoutTable });
    assert.equal(vbucks(await queryProfile(backend, winner, "profile0")), start.winner + 1550);
  } finally {
    backend.close();
  }
});

test("a points prize the match report couldn't save is still owed, and given once with the next match", async (t) => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PrizeRetry");
    const created = await post(backend.port, "/admin/api/tournaments", undefined, { name: "Retry Cup", playlist: "showdownSolo",
      payoutTable: [{ scoringType: "value", threshold: 6, vbucks: 500 }] });
    const { id } = created.body.event;
    const start = vbucks(await queryProfile(backend, player, "profile0"));
    const dedicated = await dedicatedServerToken(backend.port);
    const report = (matchId) => {
      const text = JSON.stringify({ playlistId: 58071, matchId, countWins: true, results: [{ accountId: player.accountId, place: 1, kills: 7, secondsAlive: 600 }] });
      return send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults", headers: {
        "User-Agent": "Core V2", Authorization: `bearer ${dedicated}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
    };
    const paidPlayers = async () => (await get(backend.port, `/admin/api/tournaments/${id}`)).body.paidPlayers?.[player.accountId];
    const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
    const rename = fs.renameSync;
    const refused = t.mock.method(fs, "renameSync", (from, to) => {
      if (to === file) throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
      return rename.call(fs, from, to);
    });
    const failed = await report("match1");
    refused.mock.restore();
    assert.equal(failed.status, 500);
    assert.equal(await paidPlayers(), undefined);
    assert.equal(vbucks(await queryProfile(backend, player, "profile0")), start);
    assert.equal((await report("match2")).status, 200);
    assert.deepEqual(await paidPlayers(), ["value:6"]);
    assert.equal(vbucks(await queryProfile(backend, player, "profile0")), start + 500);
    await report("match3");
    assert.equal(vbucks(await queryProfile(backend, player, "profile0")), start + 500, "a points prize once");
  } finally {
    backend.close();
  }
});

// Core-Backend #454: 9.40's Prizes tab (UFortTournamentPayoutModal) lists the events service template's payoutTable.
test("9.40 on: an event's template carries its prizes as the events service's payoutTable; 9.30 and older templates are unchanged (#454)", () => withStore((store) => {
  const event = store.create({ name: "Cup", playlist: "tournamentS9Solo", payoutTable: [
    { scoringType: "rank", threshold: 1, vbucks: 1000, items: [outfit] },
    { scoringType: "rank", threshold: 10, vbucks: 100 },
    { scoringType: "value", threshold: 20, items: [outfit] }
  ] });
  assert.deepEqual(eventsServicePayoutTable(event), [
    { scoringType: "value", rolling: false, ranks: [
      { threshold: 20, payouts: [{ rewardType: "game", rewardMode: "standard", value: outfit, quantity: 1 }] }] },
    { scoringType: "rank", rolling: false, ranks: [
      { threshold: 1, payouts: [{ rewardType: "game", rewardMode: "standard", value: "mtxCurrency", quantity: 1000 },
        { rewardType: "game", rewardMode: "standard", value: outfit, quantity: 1 }] },
      { threshold: 10, payouts: [{ rewardType: "game", rewardMode: "standard", value: "mtxCurrency", quantity: 100 }] }] }
  ]);
  const templateOn = (build) => eventsDownload("ann", build, {}, new Date(), store).templates.find((template) => template.eventTemplateId === event.id);
  assert.deepEqual(templateOn("7315705").payoutTable, eventsServicePayoutTable(event));
  assert.deepEqual(templateOn("7609292").payoutTable, eventsServicePayoutTable(event));
  assert.equal(Object.hasOwn(templateOn("7095426"), "payoutTable"), false, "9.30: as before");
  const none = store.create({ name: "No prizes", playlist: "tournamentS9Solo" });
  assert.deepEqual(eventsDownload("ann", "7315705", {}, new Date(), store).templates.find((template) => template.eventTemplateId === none.id).payoutTable, []);
}));
