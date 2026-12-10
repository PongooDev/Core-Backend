import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { averageMmrOption } from "../src/matchmaking/service.js";
import { fieldTeams, maxMmr, minMmr, mmrChange, mmrK, startingMmr } from "../src/stats/mmr.js";
import { createStatsStore } from "../src/stats/store.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

// Each account's MMR (src/stats/mmr.js): kept with its stats, changed by every reported match, and the match's MMR, its
// party leader's, sent to Chapter 2 servers with AssignMatch.

const agentOf = (version, build) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;
const v1200 = 11556442;
const v901 = 6428087;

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

test("recordresults moves each player's MMR by their own result", async () => {
  const backend = await startBackend();
  try {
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

// MatchmakingServiceClient's WebSocket (tests/matchmaking-service.test.js has the full one).
function matchmakingClient(port, { ticketType, payload, signature }) {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port, path: "/", headers: { Connection: "Upgrade", Upgrade: "websocket",
      "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"),
      Authorization: `Epic-Signed ${ticketType} ${payload} ${signature}` } });
    request.on("error", reject);
    request.on("upgrade", (response, socket, head) => {
      const messages = [];
      const waiters = [];
      let buffer = Buffer.alloc(0);
      const receive = (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 2) {
          let length = buffer[1] & 0x7f;
          let offset = 2;
          if (length === 126) {
            length = buffer.readUInt16BE(2);
            offset = 4;
          }
          if (buffer.length < offset + length) return;
          const opcode = buffer[0] & 0x0f;
          const frame = buffer.subarray(offset, offset + length);
          buffer = buffer.subarray(offset + length);
          if (opcode === 0x1) {
            const text = frame.toString("utf8");
            if (waiters.length) waiters.shift()(text);
            else messages.push(text);
          }
        }
      };
      receive(head);
      socket.on("data", receive);
      socket.on("close", () => { while (waiters.length) waiters.shift()(null); });
      resolve({
        send(text) {
          const data = Buffer.from(text);
          const mask = crypto.randomBytes(4);
          socket.write(Buffer.concat([Buffer.from([0x81, 0x80 | data.length]), mask, Buffer.from(data.map((byte, index) => byte ^ mask[index % 4]))]));
        },
        next: () => (messages.length ? Promise.resolve(messages.shift()) : new Promise((done) => waiters.push(done))),
        close: () => socket.destroy()
      });
    });
    request.end();
  });
}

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
    const gameserver = await matchmakingClient(backend.port, (await as(`/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}` +
      `?bucketIds=${encodeURIComponent(`${build}:0:NAE:**`)}&minPlayers=1&maxPlayers=100`, server.token)).body);
    clients.push(gameserver);
    assert.equal(JSON.parse(await gameserver.next()).name, "Registered");
    const partyIds = `${leader.accountId},${member.accountId}`;
    for (const player of [member, leader]) {
      const ticket = await as(`/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${partyIds}` +
        `&bucketId=${build}:0:NAE:playlist_defaultduo&player.platform=Windows`, player.token);
      assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
      clients.push(await matchmakingClient(backend.port, ticket.body));
    }
    return (await nextOf(gameserver, "AssignMatch")).payload;
  } finally {
    for (const client of clients) client.close();
  }
}

test("AssignMatch gives a Chapter 2 server its match's MMR, the party leader's; older builds' AssignMatch is unchanged", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 300 });
  try {
    const players = {};
    for (const name of ["Captain", "Member", "First", "Second", "Old", "OldMember"]) players[name] = await userLogin(backend.port, `Mmr${name}`);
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

    // The party service's captain leads, though the member asked first.
    const led = await assignParty(backend, "12.00", v1200, { leader: players.Captain, member: players.Member, party: true });
    assert.equal(led.matchOptionsV2[averageMmrOption], "840");
    assert.equal(led.matchOptions[averageMmrOption], "840");

    // Without a party service party, the party's first ticket is its leader's.
    const first = await assignParty(backend, "12.00", v1200, { leader: players.Second, member: players.First });
    assert.equal(first.matchOptionsV2[averageMmrOption], "760");

    // A Chapter 1 server's AssignMatch has no MMR.
    const old = await assignParty(backend, "9.01", v901, { leader: players.OldMember, member: players.Old });
    assert.equal(old.matchOptionsV2[averageMmrOption], undefined);
    assert.equal(old.matchOptions[averageMmrOption], undefined);

    // The member's change goes against the match's MMR (their leader's 840), not their own 520.
    const dedicated = await dedicatedServerToken(backend.port);
    assert.equal((await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 10, matchId: "mmrduo", countWins: true,
      results: [{ accountId: players.Member.accountId, place: 3, kills: 2, botKills: 2, secondsAlive: 1100 }] })).status, 200);
    const rating = JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", players.Member.accountId, "stats.json"), "utf8")).mmr.rating;
    assert.equal(rating, 520 + mmrChange({ rating: 520, matchMmr: 840, place: 3, teams: 50, kills: 2 }));
  } finally {
    backend.close();
  }
});
