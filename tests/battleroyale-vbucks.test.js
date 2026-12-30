import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createFrameParser, encodeFrame } from "../src/stomp/service.js";
import { matchVbucks, questKillsOf, rewardModeOf } from "../src/services/fortnite/battleroyale.js";
import { arenaLtms } from "../src/tournaments/arena.js";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #100, #124: V-Bucks for Battle Royale kills, wins and placements in solo, duos, squads and 1.10's 50v50 (#135), off unless the
// admin turns them on, paid once a match.
const settings = (backend, body) => (body === undefined
  ? get(backend.port, "/admin/api/settings")
  : post(backend.port, "/admin/api/settings", undefined, body));
const queryProfile = async (backend, player, rvn = -1) => (await post(backend.port,
  `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=profile0&rvn=${rvn}`, player.token, {})).body;
// The client's balance (sub_68A110) adds up the Currency:Mtx* items with platform "Epic".
const vbucks = (profile) => Object.values(profile.items)
  .filter((item) => /^currency:mtx/i.test(item.templateId) && item.attributes.platform === "Epic")
  .reduce((total, item) => total + item.quantity, 0);
const balance = async (backend, player) => vbucks((await queryProfile(backend, player)).profileChanges[0].profile);

const none = { perKill: 0, perWin: 0, placements: [] };
const noRewards = { solo: none, duos: none, squads: none, fiftyFifty: none, ltms: none };
// The issue's example amounts.
const example = {
  solo: { perKill: 10, perWin: 100, placements: [{ top: 10, vbucks: 100 }, { top: 25, vbucks: 250 }] },
  duos: { perKill: 20, perWin: 200, placements: [{ top: 5, vbucks: 50 }, { top: 12, vbucks: 120 }] },
  squads: { perKill: 40, perWin: 400, placements: [{ top: 3, vbucks: 30 }, { top: 6, vbucks: 60 }] },
  fiftyFifty: { perKill: 5, perWin: 500, placements: [] },
  ltms: none
};

// What CoreV2 sends when a team is out or has won, with its match's id.
const results = (backend, token, body) => post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", token, body);

async function stompClient(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/stomp`, ["v10.stomp", "v11.stomp", "v12.stomp"]);
  ws.binaryType = "arraybuffer";
  const frames = [];
  const waiters = [];
  const parse = createFrameParser((frame) => {
    const waiter = waiters.shift();
    if (waiter) waiter(frame);
    else frames.push(frame);
  });
  ws.addEventListener("message", (event) => parse(Buffer.from(typeof event.data === "string" ? event.data : new Uint8Array(event.data))));
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  return {
    ws,
    send: (command, headers, body) => ws.send(encodeFrame(command, headers, body)),
    next: () => (frames.length ? Promise.resolve(frames.shift()) : new Promise((resolve) => waiters.push(resolve))),

    closed: new Promise((resolve) => ws.addEventListener("close", resolve, { once: true }))
  };
}

test("Battle Royale V-Bucks rewards are off and zero by default: a match's kills and win pay nothing", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "RewardsOff");
    const current = (await settings(backend)).body;
    assert.deepEqual([current.battleRoyaleVbucks, current.battleRoyaleRewards], [false, noRewards]);
    assert.equal("vbucksPerKill" in current, false);
    const before = await balance(backend, player);
    assert.equal((await results(backend, await dedicatedServerToken(backend.port), {
      playlistId: 2, matchId: "match-off", results: [{ accountId: player.accountId, place: 1, kills: 6, secondsAlive: 900 }]
    })).status, 200);
    assert.equal(await balance(backend, player), before);
    // Turned on with nothing set, still nothing.
    await settings(backend, { battleRoyaleVbucks: true });
    await results(backend, await dedicatedServerToken(backend.port), {
      playlistId: 2, matchId: "match-zero", results: [{ accountId: player.accountId, place: 1, kills: 6, secondsAlive: 900 }]
    });
    assert.equal(await balance(backend, player), before);
  } finally {
    backend.close();
  }
});

test("turned on, each mode's kills, win and best placement pay V-Bucks once a match, reach an online player, and last over a restart", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-brvbucks-"));
  let backend = await startBackend({ dataDir });
  try {
    const winner = await userLogin(backend.port, "RewardsWinner");
    const loser = await userLogin(backend.port, "RewardsLoser");
    const dedicated = await dedicatedServerToken(backend.port);
    const query = await queryProfile(backend, winner);
    const start = vbucks(query.profileChanges[0].profile);
    const loserStart = await balance(backend, loser);

    // The panel turns them on and sets each mode's; amounts that aren't whole numbers from 0 to 100000 are ignored, and
    // a placement list with a bad tier is ignored whole. Tiers are kept best place first, without the ones paying 0.
    let saved = (await settings(backend, { battleRoyaleVbucks: true, battleRoyaleRewards: example })).body;
    assert.deepEqual([saved.battleRoyaleVbucks, saved.battleRoyaleRewards], [true, example]);
    saved = (await settings(backend, { battleRoyaleRewards: {
      solo: { perKill: -5, perWin: "lots", placements: [{ top: 10, vbucks: 1 }, { top: 0, vbucks: 5 }] },
      duos: { placements: [{ top: "12", vbucks: "120" }, { top: 30, vbucks: 0 }, { top: 5, vbucks: 50 }] }
    } })).body;
    assert.deepEqual(saved.battleRoyaleRewards, example);

    // The winner is online: their profile0 change reaches their client as a notification after the revision they have.
    const client = await stompClient(backend.port);
    client.send("CONNECT", { "accept-version": "1.2", login: winner.accountId, passcode: winner.token });
    await client.next();
    client.send("SUBSCRIBE", { id: "mcp-0-nil", destination: `/topic/fn/profile/${winner.accountId}/fortnite`, receipt: "r" });
    await client.next();

    // A duo match: the loser's team is out 7th with 2 kills (top 12), the winner's wins with 3 (top 5 and top 12: the
    // better, 120).
    await results(backend, dedicated, { playlistId: 10, matchId: "a1b2c3d4", results: [{ accountId: loser.accountId, place: 7, kills: 2, secondsAlive: 300 }] });
    await results(backend, dedicated, { playlistId: 10, matchId: "a1b2c3d4", results: [{ accountId: winner.accountId, place: 1, kills: 3, secondsAlive: 1200 }] });
    assert.equal(await balance(backend, loser), loserStart + 2 * 20 + 120);

    const notification = JSON.parse((await client.next()).body);
    assert.equal(notification.type, "profile/profile0/update");
    assert.equal(notification.revision, query.profileRevision + 1);
    assert.ok(notification.changes.some((change) => (change.changeType === "itemAdded" && change.item.templateId === "Currency:mtxgiveaway")
      || change.changeType === "itemQuantityChanged"), "the V-Bucks are in the notification's changes");
    const after = await queryProfile(backend, winner, -1);
    assert.equal(vbucks(after.profileChanges[0].profile), start + 3 * 20 + 200 + 120);
    assert.equal(after.profileRevision, query.profileRevision + 1);
    assert.equal("coreBattleRoyaleRewards" in after.profileChanges[0].profile, false, "the paid matches stay the backend's");

    // The same report again pays nothing, nor does one without a match id, nor a limited-time playlist's; the next
    // match pays again, with solo's amounts.
    await results(backend, dedicated, { playlistId: 10, matchId: "a1b2c3d4", results: [{ accountId: winner.accountId, place: 1, kills: 3, secondsAlive: 1200 }] });
    await results(backend, dedicated, { playlistId: 10, results: [{ accountId: winner.accountId, place: 1, kills: 3, secondsAlive: 1200 }] });
    await results(backend, dedicated, { playlistId: 35, matchId: "ltm-1", results: [{ accountId: winner.accountId, place: 1, kills: 3, secondsAlive: 1200 }] });
    assert.equal(await balance(backend, winner), start + 380);
    saved = (await settings(backend, { battleRoyaleRewards: { solo: { perKill: 10, perWin: 0 } } })).body;
    assert.deepEqual(saved.battleRoyaleRewards.solo, { ...example.solo, perWin: 0 });
    await results(backend, dedicated, { playlistId: 2, matchId: "e5f6", results: [{ accountId: winner.accountId, place: 1, kills: 4, secondsAlive: 800 }] });
    assert.equal(await balance(backend, winner), start + 670);

    client.ws.close();
    await client.closed;
    backend.close();
    backend = await startBackend({ dataDir });
    const again = await userLogin(backend.port, "RewardsWinner");
    saved = (await settings(backend)).body;
    assert.deepEqual([saved.battleRoyaleVbucks, saved.battleRoyaleRewards.solo.perWin, saved.battleRoyaleRewards.squads], [true, 0, example.squads]);
    // A replay after the restart still pays nothing.
    await results(backend, await dedicatedServerToken(backend.port), { playlistId: 10, matchId: "a1b2c3d4",
      results: [{ accountId: again.accountId, place: 1, kills: 3, secondsAlive: 1200 }] });
    assert.equal(await balance(backend, again), start + 670);

    // Off again: nothing more.
    await settings(backend, { battleRoyaleVbucks: false });
    await results(backend, await dedicatedServerToken(backend.port), { playlistId: 2, matchId: "later", results: [{ accountId: again.accountId, place: 1, kills: 9, secondsAlive: 800 }] });
    assert.equal(await balance(backend, again), start + 670);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a match's report sent again, over a restart too, gives the player nothing twice and is answered as it was; one without a match id counts each time", async () => {
  let backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ReportedTwice");
    const mate = await userLogin(backend.port, "ReportedLater");
    const attributes = async ({ accountId, token }) => (await post(backend.port, `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=athena`, token, {}))
      .body.profileChanges[0].profile.stats.attributes;
    const saved = ({ accountId }) => JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", accountId, "stats.json"), "utf8"));
    await attributes(player);
    await attributes(mate);
    const result = ({ accountId }) => ({ accountId, place: 1, kills: 3, secondsAlive: 600 });
    const report = { playlistId: 10, countWins: true, matchId: "0123ABCD", results: [result(player)] };
    const first = (await results(backend, await dedicatedServerToken(backend.port), report)).body;
    assert.ok(first.results[0].totalSeasonXpGained > 0);
    const { level, xp } = await attributes(player);
    const { playlists, mmr } = saved(player);

    // The answer never came: the same again, with a player in it who wasn't counted yet.
    backend = await backend.restart();
    const again = (await results(backend, await dedicatedServerToken(backend.port), { ...report, results: [result(player), result(mate)] })).body;
    assert.deepEqual(again.results[0], first.results[0]);
    assert.equal(again.results[1].accountId, mate.accountId);
    assert.ok(again.results[1].totalSeasonXpGained > 0);
    let now = await attributes(player);
    assert.deepEqual([now.level, now.xp], [level, xp]);
    assert.deepEqual([saved(player).playlists, saved(player).mmr], [playlists, mmr]);

    // The server's next match on the same session, then reports that name no match: an older server's, and an id of zeros only.
    const dedicated = await dedicatedServerToken(backend.port);
    await results(backend, dedicated, { ...report, matchId: "0123ABCE" });
    assert.equal(saved(player).playlists[10].matchesplayed, 2);
    for (const matchId of [undefined, undefined, "0".repeat(32), "0".repeat(32)]) await results(backend, dedicated, { ...report, matchId });
    assert.equal(saved(player).playlists[10].matchesplayed, 6);
  } finally {
    backend.close();
  }
});

test("only a gameserver's report pays: a player's own token earns nothing", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "RewardsCheater");
    await settings(backend, { battleRoyaleVbucks: true, battleRoyaleRewards: example });
    const before = await balance(backend, player);
    assert.equal((await results(backend, player.token, { playlistId: 2, matchId: "self", results: [{ accountId: player.accountId, place: 1, kills: 99, secondsAlive: 60 }] })).status, 200);
    assert.equal(await balance(backend, player), before);
  } finally {
    backend.close();
  }
});

test("a placement pays its best tier, not their sum, and kills, a win and the placement add up", () => {
  assert.equal(matchVbucks(example, 2, { place: 5, kills: 0 }), 250, "top 10 and top 25: the better");
  assert.equal(matchVbucks(example, 2, { place: 20, kills: 0 }), 250);
  assert.equal(matchVbucks(example, 2, { place: 26, kills: 1 }), 10);
  const reversed = { solo: { perKill: 0, perWin: 0, placements: [{ top: 10, vbucks: 250 }, { top: 25, vbucks: 100 }] } };
  assert.equal(matchVbucks(reversed, 2, { place: 5, kills: 0 }), 250);
  assert.equal(matchVbucks(reversed, 2, { place: 20, kills: 0 }), 100);
  assert.equal(matchVbucks(example, 9, { place: 1, kills: 2 }), 2 * 40 + 400 + 60);
  assert.equal(matchVbucks(example, 99, { place: 1, kills: 2 }), 0, "a playlist that isn't Battle Royale's");
  // 50v50's two teams place 1st and 2nd (#135).
  assert.equal(matchVbucks(example, 11, { place: 1, kills: 4 }), 4 * 5 + 500);
  assert.equal(matchVbucks(example, 11, { place: 2, kills: 4 }), 4 * 5);
});

// Core-Backend #124: the card pays the main modes' playlists (and 50v50's own column) only; CoreV2 #294's LTM pay-by-teams is gone.
// Since 2026-12-30 (owner) every LTM pays the ltms column's own amounts, 0 until the host sets them.
test("an LTM pays by the LTMs' own amounts whatever its teams; Playground, the Arena and a tournament earn nothing", () => {
  assert.equal(rewardModeOf(2), "solo");
  assert.equal(rewardModeOf(10), "duos");
  assert.equal(rewardModeOf("9"), "squads");
  assert.equal(rewardModeOf(11), "fiftyFifty");
  const withLtms = { ...example, ltms: { perKill: 7, perWin: 70, placements: [{ top: 10, vbucks: 3 }] } };
  for (const [id, what] of [[33, "4.1's Infinity Gauntlet, 100 teams of 1"], [27, "Solid Gold, 100 teams of 4"], [40, "Sniper Shootout duos"],
    [22, "Teams of 20"], [50, "50v50 v2"], [16, "Take To The Skies"], [12, "Sneaky Silencers"], [47, "Fortnitemares Solo"]]) {
    assert.equal(rewardModeOf(id), "ltms", what);
    assert.equal(matchVbucks(example, id, { place: 1, kills: 2 }), 0, `${what}, no amounts set`);
    assert.equal(matchVbucks(withLtms, id, { place: 1, kills: 2 }), 2 * 7 + 70 + 3, what);
  }
  for (const [id, what] of [[35, "Playground"], [6635, "Battle Lab"], [288, "Party Royale"], [1061, "the tutorial"], [arenaLtms[0].playlistId, "the Arena"],
    [58073, "a tournament's Squads"], [99, "unknown"], [0, "none"], [NaN, "not a number"]]) {
    assert.equal(rewardModeOf(id), null, what);
    assert.equal(matchVbucks(withLtms, id, { place: 1, kills: 2 }), 0, what);
  }
  assert.equal(matchVbucks(example, 2, { place: 1, kills: 2 }), 2 * 10 + 100 + 250, "solo still pays");
});

test("an LTM's report pays nothing until the host sets the LTMs' amounts, then once a match", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "RewardsLtm");
    const dedicated = await dedicatedServerToken(backend.port);
    await settings(backend, { battleRoyaleVbucks: true, battleRoyaleRewards: example });
    const before = await balance(backend, player);
    // Sneaky Silencers (12) is 100 teams of 4 on the test client's build (1.2): it paid as squads before #124.
    const body = { playlistId: 12, matchId: "ltm124", results: [{ accountId: player.accountId, place: 4, kills: 3, secondsAlive: 600 }] };
    assert.equal((await results(backend, dedicated, body)).status, 200);
    assert.equal(await balance(backend, player), before);
    await results(backend, dedicated, { ...body, playlistId: 9, matchId: "main124" });
    assert.equal(await balance(backend, player), before + 3 * 40 + 60);
    const saved = (await settings(backend, { battleRoyaleRewards: { ltms: { perKill: 15, perWin: 150 } } })).body.battleRoyaleRewards;
    assert.deepEqual([saved.ltms, saved.squads], [{ perKill: 15, perWin: 150, placements: [] }, example.squads]);
    for (let sent = 0; sent < 2; ++sent) await results(backend, dedicated, { ...body, matchId: "ltm-paid", results: [{ ...body.results[0], place: 1 }] });
    assert.equal(await balance(backend, player), before + 3 * 40 + 60 + 3 * 15 + 150);
  } finally {
    backend.close();
  }
});

test("config.json can turn the rewards on and set their amounts, #100's one amount for every mode too", async () => {
  let backend = await startBackend({ battleRoyaleVbucks: true, vbucksPerKill: 25, vbucksPerWin: 1000 });
  try {
    const player = await userLogin(backend.port, "RewardsConfig");
    const current = (await settings(backend)).body;
    assert.equal(current.battleRoyaleVbucks, true);
    for (const mode of ["solo", "duos", "squads", "fiftyFifty"]) assert.deepEqual(current.battleRoyaleRewards[mode], { perKill: 25, perWin: 1000, placements: [] });
    const before = await balance(backend, player);
    await results(backend, await dedicatedServerToken(backend.port), { playlistId: 9, matchId: "squads-1", results: [{ accountId: player.accountId, place: 1, kills: 2, secondsAlive: 600 }] });
    assert.equal(await balance(backend, player), before + 1050);
    backend.close();
    backend = await startBackend({ battleRoyaleVbucks: true, battleRoyaleRewards: example });
    assert.deepEqual((await settings(backend)).body.battleRoyaleRewards, example);
  } finally {
    backend.close();
  }
});

test("a settings.json from before per-mode rewards keeps #100's amounts where they were on, and zero where off", async () => {
  for (const [on, expected] of [[true, { perKill: 30, perWin: 300, placements: [] }], [false, none]]) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-brvbucks-"));
    fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify({ battleRoyaleVbucks: on, vbucksPerKill: 30, vbucksPerWin: 300 }));
    const backend = await startBackend({ dataDir });
    try {
      const current = (await settings(backend)).body;
      assert.equal(current.battleRoyaleVbucks, on);
      assert.deepEqual(current.battleRoyaleRewards, { solo: expected, duos: expected, squads: expected, fiftyFifty: expected, ltms: none });
      assert.equal("vbucksPerKill" in current, false);
    } finally {
      backend.close();
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

test("player bot eliminations (CoreV2 #233) leave the kill challenges only with the setting off", () => {
  assert.equal(questKillsOf({ bots: { eliminationsCountForQuests: true } }, 5, 3), 5);
  assert.equal(questKillsOf({}, 5, 3), 5, "on by default");
  assert.equal(questKillsOf({ bots: { eliminationsCountForQuests: false } }, 5, 3), 2);
  assert.equal(questKillsOf({ bots: { eliminationsCountForQuests: false } }, 2, 9), 0, "never below 0");
  assert.equal(questKillsOf({ bots: { eliminationsCountForQuests: false } }, 4, undefined), 4, "a report without botKills");
});

// Core-Backend #236: a player whose client isn't subscribed to its profile topic when the match is reported (still loading
// back to the lobby, a dropped connection) got the V-Bucks, but no notification, and the lobby kept its old balance.
test("V-Bucks paid while the player's client isn't subscribed reach it when it subscribes, in order", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "RewardsAway");
    const dedicated = await dedicatedServerToken(backend.port);
    const query = await queryProfile(backend, player);
    await settings(backend, { battleRoyaleVbucks: true, battleRoyaleRewards: example });
    await results(backend, dedicated, { playlistId: 2, matchId: "away-1", results: [{ accountId: player.accountId, place: 20, kills: 2, secondsAlive: 300 }] });
    await results(backend, dedicated, { playlistId: 2, matchId: "away-2", results: [{ accountId: player.accountId, place: 20, kills: 3, secondsAlive: 300 }] });

    const client = await stompClient(backend.port);
    client.send("CONNECT", { "accept-version": "1.2", login: player.accountId, passcode: player.token });
    await client.next();
    client.send("SUBSCRIBE", { id: "mcp-0-nil", destination: `/topic/fn/profile/${player.accountId}/fortnite`, receipt: "r" });
    const frames = [await client.next(), await client.next(), await client.next()];
    assert.equal(frames[0].command, "RECEIPT");
    const start = query.profileRevision;
    assert.deepEqual(frames.slice(1).map(({ body }) => JSON.parse(body).revision), [start + 1, start + 2], "each delta follows the one before it");
    assert.equal(frames[1].headers.subscription, "mcp-0-nil");

    // Delivered once: a later change reaches the subscription alone.
    await results(backend, dedicated, { playlistId: 2, matchId: "away-3", results: [{ accountId: player.accountId, place: 20, kills: 1, secondsAlive: 300 }] });
    assert.equal(JSON.parse((await client.next()).body).revision, start + 3);
    client.ws.close();
    await client.closed;
  } finally {
    backend.close();
  }
});

// Core-Backend #236: in Battle Royale the client neither subscribes to its profile topic nor asks for profile0 after a
// match, only for athena (QueryProfile, ClientQuestLogin). The match's V-Bucks, paid into profile0, now come along with
// the athena query, whole, once profile0 has changed since the client was sent it.
test("a match's V-Bucks reach a Battle Royale client that only asks for athena after the match", async () => {
  const backend = await startBackend();
  try {
    const agent30 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.0-CL-3901517";
    const player = await userLogin(backend.port, "RewardsLobby");
    const command = (name, profileId, rvn) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=${profileId}&rvn=${rvn}`,
      headers: { "User-Agent": agent30, Authorization: `bearer ${player.token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}");
    const profile0Of = (body) => [body, ...(body.multiUpdate ?? [])].find((update) => update.profileId === "profile0");
    const dedicated = await dedicatedServerToken(backend.port);
    await settings(backend, { battleRoyaleVbucks: true, battleRoyaleRewards: example });

    // The login: profile0, then athena, which needs nothing more.
    const login = (await command("QueryProfile", "profile0", -1)).body;
    const before = vbucks(login.profileChanges[0].profile);
    const athena = (await command("QueryProfile", "athena", -1)).body;
    assert.equal(profile0Of(athena), undefined);

    await results(backend, dedicated, { playlistId: 2, matchId: "lobby-1", results: [{ accountId: player.accountId, place: 1, kills: 2, secondsAlive: 900 }] });
    // Back in the lobby: athena's query brings the new profile0 along.
    const after = (await command("QueryProfile", "athena", athena.profileRevision)).body;
    const update = profile0Of(after);
    assert.ok(update, "profile0 comes with athena");
    assert.equal(update.profileChanges[0].changeType, "fullProfileUpdate");
    assert.ok(update.profileRevision > login.profileRevision);
    assert.equal(vbucks(update.profileChanges[0].profile), before + 2 * 10 + 100 + 250);
    // Sent once: the next athena command doesn't repeat it.
    assert.equal(profile0Of((await command("ClientQuestLogin", "athena", after.profileRevision)).body), undefined);
  } finally {
    backend.close();
  }
});

test("a gameserver's report of 100 players with their accolades is taken; the same without its token isn't read, and other routes keep their limit", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "LongReport");
    const matches = () => {
      const file = path.join(backend.dataDir, "accounts", player.accountId, "stats.json");
      return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).playlists[10]?.matchesplayed ?? 0 : 0;
    };
    const accolades = Array.from({ length: 40 }, (_, index) => ({ templateId: `Accolades:accoladeid_long_name_${index}`, count: 3, medal: false }));
    // The others are players this backend doesn't know: skipped, but in the body.
    const others = Array.from({ length: 99 }, (_, index) => ({ accountId: index.toString(16).padStart(32, "0"), place: 2, kills: 1, secondsAlive: 600, accoladeXp: 0, accolades }));
    const report = { playlistId: 10, matchId: "10AC", results: [...others, { accountId: player.accountId, place: 1, kills: 1, secondsAlive: 600 }] };
    assert.ok(JSON.stringify(report).length > 300 * 1024);
    assert.equal((await results(backend, undefined, report)).status, 401);
    assert.equal((await results(backend, player.token, report)).status, 413);
    assert.equal(matches(), 0);
    const dedicated = await dedicatedServerToken(backend.port);
    assert.equal((await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordwin", dedicated, report)).status, 413);
    assert.equal((await results(backend, dedicated, report)).status, 200);
    assert.equal(matches(), 1);
    assert.equal((await results(backend, dedicated, { ...report, pad: "x".repeat(1024 * 1024) })).status, 413);
  } finally {
    backend.close();
  }
});
