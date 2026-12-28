import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { averageMmrOption } from "../src/matchmaking/service.js";
import { adaptiveFirstMatches, adaptiveK, adaptiveMaxMmr, botLevel, botsMmr, bracketName, fieldTeams, hardMmr, veryHardMmr, maxMmr, minMmr, mmrChange, mmrK, startingMmr } from "../src/stats/mmr.js";
import { createStatsStore } from "../src/stats/store.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";

// Each account's MMR (src/stats/mmr.js): kept with its stats, changed by every reported match, and the match's MMR, its
// players' average by the panel's Bot skill, sent to Chapter 2 servers with AssignMatch.

const agentOf = (version, build) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;
const v1200 = 11556442;
const v901 = 6428087;
const setSkill = async (backend, skill) =>
  assert.equal((await post(backend.port, "/admin/api/matchmaking/config", undefined, { bots: { skill } })).body.bots.skill, skill);

test("a new account starts inside PhoebeMMRSpawning's lowest bracket, and its rating is kept with its stats", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-mmr-"));
  try {
    assert.ok(startingMmr <= 699, "the lowest bracket ends at 699");
    const stats = createStatsStore(dataDir);
    assert.equal(stats.mmr("acc1"), startingMmr);
    assert.equal(stats.changeMmr("acc1", 17), startingMmr + 17);
    assert.equal(stats.changeMmr("acc1", Number.NaN), null);
    stats.recordResult("acc1", 2, { place: 3, kills: 2, secondsAlive: 600 });
    const again = createStatsStore(dataDir);
    assert.equal(again.mmr("acc1"), startingMmr + 17, "kept through a restart and other stats' writes");
    assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, "accounts", "acc1", "stats.json"), "utf8")).mmr.matches, 1);
    assert.equal(again.changeMmr("acc1", -1e9), minMmr);
    assert.equal(again.changeMmr("acc1", 1e9), maxMmr);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("a result's MMR change: up for a good place and kills, down for an early exit, never past mmrK, against the match's MMR", () => {
  assert.equal(fieldTeams(1, { maxTeamCount: 100, maxTeamSize: 1 }), 100);
  assert.equal(fieldTeams(1, { maxTeamCount: 100, maxTeamSize: 2 }), 50);
  assert.equal(fieldTeams(1, { maxTeamCount: 100, maxTeamSize: 4 }), 25);
  assert.equal(fieldTeams(60, { maxTeamCount: 100, maxTeamSize: 2 }), 60, "never fewer teams than the place");
  const win = mmrChange({ rating: 600, matchMmr: 600, place: 1, teams: 100, kills: 10 });
  assert.equal(win, mmrK / 2);
  const firstOut = mmrChange({ rating: 600, matchMmr: 600, place: 100, teams: 100, kills: 0 });
  assert.equal(firstOut, -mmrK / 2);
  assert.ok(mmrChange({ rating: 600, matchMmr: 600, place: 10, teams: 100, kills: 3 }) > 0);
  assert.ok(mmrChange({ rating: 600, matchMmr: 600, place: 70, teams: 100, kills: 0 }) < 0);
  // A member weaker than the match (their leader's MMR) gains more for the same result, a stronger one less.
  const weaker = mmrChange({ rating: 500, matchMmr: 800, place: 5, teams: 25, kills: 2 });
  const stronger = mmrChange({ rating: 1000, matchMmr: 800, place: 5, teams: 25, kills: 2 });
  assert.ok(weaker > stronger);
  for (const rating of [0, 600, 5000]) {
    for (const place of [1, 50, 100]) assert.ok(Math.abs(mmrChange({ rating, matchMmr: 600, place, teams: 100, kills: 99 })) <= mmrK);
  }
  // Without the match's MMR the player's own: E is 0.5.
  assert.equal(mmrChange({ rating: 900, place: 1, teams: 100, kills: 10 }), mmrK / 2);
});

test("Bot skill sets the level of Core's bots up to 10.40, unless the host changed it", () => {
  const levels = (level, build) => ["auto", "epic", "hard", "veryHard"].map((skill) => botLevel({ level, skill }, build));
  for (const build of ["3700114", "6428087", "9380822"]) assert.deepEqual(levels(5, build), [5, 5, 5, 6], build);
  for (const level of [1, 6, 8]) assert.deepEqual(levels(level, "6428087"), [level, level, level, level]);
  for (const build of ["9562734", "15014719", "", undefined]) assert.deepEqual(levels(5, build), [5, 5, 5, 5]);
});

test("Bot skill: Automatic starts at Hard, rises in a few good matches, falls again and stays between Hard and Very hard", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-mmr-"));
  try {
    const stats = createStatsStore(dataDir);
    const play = (place, kills) => {
      const rating = stats.mmr("acc", "auto");
      return stats.recordMatch("acc", { matchId: null, playlistId: 2, result: null, skill: "auto", answer: null,
        mmrChange: mmrChange({ rating, matchMmr: rating, place, teams: 100, kills, k: adaptiveK(stats.adaptiveMatches("acc")) }) });
    };
    assert.equal(stats.mmr("acc", "auto"), hardMmr, "a new account starts at Hard");
    assert.equal(play(100, 0), hardMmr, "never under it");
    const curve = [play(1, 8), play(3, 5), play(1, 8), play(1, 10)];
    assert.ok(curve[0] - hardMmr >= 80 && curve[0] - hardMmr <= 100, "a win moves it most of a bracket, never more than one");
    assert.ok(curve[2] >= veryHardMmr, `three good matches reach Very hard's bracket: ${curve}`);
    for (let i = 0; i < 20; ++i) play(1, 30);
    assert.equal(stats.mmr("acc", "auto"), adaptiveMaxMmr, "a win streak ends in Very hard's bracket");
    assert.equal(play(100, 0), adaptiveMaxMmr - 50, "one bad match later takes half a bracket off");
    for (let i = 0; i < 10; ++i) play(100, 0);
    assert.equal(stats.mmr("acc", "auto"), hardMmr);
    assert.ok(adaptiveK(adaptiveFirstMatches - 1) > adaptiveK(adaptiveFirstMatches));

    // As Epic's rating is its own; an account Epic's rule already rated higher starts Automatic there.
    assert.equal(stats.mmr("acc"), startingMmr);
    assert.equal(stats.changeMmr("good", 1100), 1700);
    assert.equal(stats.mmr("good", "auto"), 1700);
    stats.recordMatch("good", { matchId: null, playlistId: 2, result: null, mmrChange: 100, skill: "auto", answer: null });
    assert.deepEqual([createStatsStore(dataDir).mmr("good", "auto"), createStatsStore(dataDir).mmr("good")], [1800, 1700]);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  assert.deepEqual([null, 600, 1750, 5000].map((mmr) => botsMmr(mmr, "auto")), [hardMmr, hardMmr, 1750, adaptiveMaxMmr]);
  assert.deepEqual([null, 600, 5000].map((mmr) => botsMmr(mmr, "epic")), [null, 600, 5000]);
  assert.deepEqual([null, 600, 5000].map((mmr) => botsMmr(mmr, "hard")), [hardMmr, hardMmr, hardMmr]);
  assert.deepEqual([null, 600, 5000].map((mmr) => botsMmr(mmr, "veryHard")), [veryHardMmr, veryHardMmr, veryHardMmr]);
  assert.deepEqual([null, 600, 5000].map((mmr) => botsMmr(mmr, "custom", 2150)), [2150, 2150, 2150]);
  assert.deepEqual([-5, 600, 700, 1600, 1899, 2200, 9000].map(bracketName), [1, 1, 2, 11, 13, 17, 17].map((row) => `phoebe.mmr.${row}`));
});

test("recordresults moves each player's MMR by their own result", async () => {
  const backend = await startBackend();
  try {
    await setSkill(backend, "epic");
    const good = await userLogin(backend.port, "MmrGood");
    const bad = await userLogin(backend.port, "MmrBad");
    const dedicated = await dedicatedServerToken(backend.port);
    const report = await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 2, matchId: "mmr1", countWins: true,
      results: [{ accountId: good.accountId, place: 1, kills: 6, botKills: 6, secondsAlive: 1200 },
        { accountId: bad.accountId, place: 95, kills: 0, botKills: 0, secondsAlive: 60 }] });
    assert.equal(report.status, 200);
    const restarted = await backend.restart();
    try {
      const statsOf = (accountId) => JSON.parse(fs.readFileSync(path.join(restarted.dataDir, "accounts", accountId, "stats.json"), "utf8"));
      const goodMmr = statsOf(good.accountId).mmr;
      const badMmr = statsOf(bad.accountId).mmr;
      assert.equal(goodMmr.rating, startingMmr + mmrChange({ rating: startingMmr, place: 1, teams: 100, kills: 6 }));
      assert.ok(goodMmr.rating > startingMmr);
      assert.ok(badMmr.rating < startingMmr);
      assert.deepEqual([goodMmr.matches, badMmr.matches], [1, 1]);
    } finally {
      restarted.close();
    }
  } catch (error) {
    backend.close();
    throw error;
  }
});

async function nextOf(connection, name) {
  for (;;) {
    const text = await connection.next();
    if (text === null) return null;
    const message = JSON.parse(text);
    if (message.name === name || message.payload?.state === name) return message;
  }
}

// A party of two plays a match on a server of the given build; returns AssignMatch's payload. The member's ticket comes
// first; with party, the leader is the party service's captain.
async function assignParty(backend, version, build, { leader, member, party = false }) {
  const as = (urlPath, token, method = "GET", body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    const headers = { "User-Agent": agentOf(version, build), Authorization: `bearer ${token}` };
    if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
    return send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, text);
  };
  const clients = [];
  try {
    if (party) {
      const base = "/party/api/v1/Fortnite";
      const create = (who) => ({ config: { join_confirmation: false, joinability: "OPEN", max_size: 16 },
        join_info: { connection: { id: `${who.accountId}@prod.ol.epicgames.com/V2:Fortnite:WIN::1`, meta: {} }, meta: {} }, meta: {} });
      const created = await as(`${base}/parties`, leader.token, "POST", create(leader));
      assert.equal(created.status, 200, JSON.stringify(created.body));
      const joined = await as(`${base}/parties/${created.body.id}/members/${leader.accountId}/join`, member.token, "POST",
        { connection: { id: `${member.accountId}@prod.ol.epicgames.com/V2:Fortnite:WIN::1`, meta: {} }, meta: {} });
      assert.equal(joined.body.status, "JOINED", JSON.stringify(joined.body));
    }
    const server = await userLogin(backend.port, `MmrServer${build}${party ? "p" : ""}`);
    const session = (await as("/fortnite/api/matchmaking/session", server.token, "POST", {
      ownerId: server.accountId, ownerName: "Core", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: build, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NAE" } })).body;
    const gameserver = await matchmakingClient(backend.port, authorizationOf((await as(`/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}` +
      `?bucketIds=${encodeURIComponent(`${build}:0:NAE:**`)}&minPlayers=1&maxPlayers=100`, server.token)).body));
    clients.push(gameserver);
    assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
    const partyIds = `${leader.accountId},${member.accountId}`;
    for (const player of [member, leader]) {
      const ticket = await as(`/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${partyIds}` +
        `&bucketId=${build}:0:NAE:playlist_defaultduo&player.platform=Windows`, player.token);
      assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
      clients.push(await matchmakingClient(backend.port, authorizationOf(ticket.body)));
    }
    return (await nextOf(gameserver, "AssignMatch")).payload;
  } finally {
    for (const client of clients) client.close();
  }
}

test("AssignMatch gives a Chapter 2 server its match's MMR by the Bot skill, its players' average; older builds' AssignMatch is unchanged", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300 });
  try {
    const players = {};
    for (const name of ["Captain", "Member", "First", "Second", "Old", "OldMember", "Auto", "AutoMember", "Hard", "HardMember", "Best", "BestMember"]) players[name] = await userLogin(backend.port, `Mmr${name}`);
    // Ratings from earlier matches.
    const rate = (player, rating) => {
      const folder = path.join(backend.dataDir, "accounts", player.accountId);
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, "stats.json"), JSON.stringify({ mmr: { rating, matches: 5 } }));
    };
    rate(players.Captain, 840);
    rate(players.Member, 520);
    rate(players.First, 760);
    rate(players.Second, 610);

    rate(players.AutoMember, 1700);
    const sent = async (leader, member) => (await assignParty(backend, "12.00", v1200, { leader: players[leader], member: players[member] })).matchOptionsV2[averageMmrOption];
    assert.equal(await sent("Auto", "AutoMember"), "1650", "Automatic, the default: a new player's 1600 and the other's 1700");
    await setSkill(backend, "hard");
    assert.equal(await sent("Hard", "HardMember"), String(hardMmr));
    await setSkill(backend, "veryHard");
    assert.equal(await sent("Best", "BestMember"), String(veryHardMmr));
    await setSkill(backend, "epic");
    const led = await assignParty(backend, "12.00", v1200, { leader: players.Captain, member: players.Member, party: true });
    assert.equal(led.matchOptionsV2[averageMmrOption], "680");
    assert.equal(led.matchOptions[averageMmrOption], "680");
    assert.equal(await sent("Second", "First"), "685");

    // A Chapter 1 server's AssignMatch has no MMR.
    const old = await assignParty(backend, "9.01", v901, { leader: players.OldMember, member: players.Old });
    assert.equal(old.matchOptionsV2[averageMmrOption], undefined);
    assert.equal(old.matchOptions[averageMmrOption], undefined);
    const body = JSON.stringify({ serverPort: 7777, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: v901, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NAE" } });
    const session = (await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/matchmaking/session",
      headers: { "User-Agent": agentOf("9.01", v901), Authorization: `bearer ${await dedicatedServerToken(backend.port)}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, body)).body;
    const warmupLevel = async (bots) => {
      await post(backend.port, "/admin/api/matchmaking/config", undefined, { bots: { forcePlayerAIs: true, count: 5, ...bots } });
      return (await post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", await dedicatedServerToken(backend.port),
        { phase: "Warmup", accountIds: [players.Old.accountId], secondsLeft: 60, sessionId: session.id })).body.bots.level;
    };
    assert.equal(await warmupLevel({ skill: "veryHard" }), 6);
    assert.equal(await warmupLevel({ level: 8 }), 8);
    assert.equal(await warmupLevel({ skill: "epic", level: 5 }), 5);

    // The member's change goes against the match's MMR (the two's average), not their own 520.
    const dedicated = await dedicatedServerToken(backend.port);
    assert.equal((await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 10, matchId: "mmrduo", countWins: true,
      results: [{ accountId: players.Member.accountId, place: 3, kills: 2, botKills: 2, secondsAlive: 1100 }] })).status, 200);
    const rating = JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", players.Member.accountId, "stats.json"), "utf8")).mmr.rating;
    assert.equal(rating, 520 + mmrChange({ rating: 520, matchMmr: 680, place: 3, teams: 50, kills: 2 }));
  } finally {
    backend.close();
  }
});
