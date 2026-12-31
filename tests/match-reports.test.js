import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { rewardlessMatch } from "../src/matchmaking/sessions.js";
import { grantAthenaQuest } from "../src/profiles/athena.js";
import { isNewAdvance, isNewCatchReport } from "../src/profiles/matchreports.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// CoreV2 sends a match's catches and challenge progress again when their answer never came (profiles/matchreports.js).
const agentOf = (build, version) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.26100.1.256.64bit`;
const agent18 = agentOf("3724489", "1.8");
const agent1400 = agentOf("14211474", "14.00");
const coreV2 = "Core V2";
const command = async (backend, token, accountId, route, name, profileId, body, agent) => {
  const answer = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/${route}/${name}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
  assert.equal(answer.status, 200, `${name}: ${JSON.stringify(answer.body)?.slice(0, 200)}`);
  return answer.body;
};
const profileOf = (body) => body.profileChanges[0].profile;
const coreFieldsOf = (profile) => Object.keys(profile).filter((name) => name.startsWith("core"));

const second = 1000;
const minute = 60 * second;
const tracked = () => ({ profile: {} });
const progress = [{ statName: "Quest_A", count: 2, timestampOffset: 0 }, { statName: "quest_b", count: 1, timestampOffset: 0 }];
const again = [{ statName: "quest_b", count: 1 }, { statName: "quest_a", count: 2 }];

test("a repeated list counts once, whichever of its sendings arrives first; two matches with one list both count", () => {
  const start = Date.parse("2026-12-24T06:00:00Z");
  const first = tracked();
  assert.equal(isNewAdvance(first, { advance: progress }, start), true);
  assert.equal(isNewAdvance(first, { advance: again, sentSecondsAgo: 60 }, start + minute), false, "the list in another order, without offsets");
  assert.equal(isNewAdvance(first, { advance: again, sentSecondsAgo: 12 * 3600 }, start + 12 * 60 * minute), false, "12 hours on");
  assert.equal(isNewAdvance(first, { advance: [{ statName: "quest_a", count: 2 }], sentSecondsAgo: 60 }, start + minute), true, "another list");
  assert.equal(isNewAdvance(first, { advance: progress }, start + second), true, "the game's own sendings all count, as before");

  // The first took up to three minutes to arrive.
  const slow = tracked();
  assert.equal(isNewAdvance(slow, { advance: progress }, start + 170 * second), true);
  assert.equal(isNewAdvance(slow, { advance: again, sentSecondsAgo: 200 }, start + 200 * second), false);

  // The first never arrived, or only after a repeat: that one is its, the next match's isn't.
  const late = tracked();
  assert.equal(isNewAdvance(late, { advance: again, sentSecondsAgo: 30 }, start + 30 * second), true);
  assert.equal(isNewAdvance(late, { advance: again, sentSecondsAgo: 90 }, start + 90 * second), false);
  assert.equal(isNewAdvance(late, { advance: progress }, start + 100 * second), false);
  assert.equal(isNewAdvance(late, { advance: progress }, start + 110 * second), true);

  const matches = tracked();
  assert.equal(isNewAdvance(matches, { advance: again, sentSecondsAgo: 10 * 60 }, start + 10 * minute), true);
  assert.equal(isNewAdvance(matches, { advance: again, sentSecondsAgo: 6 * 60 }, start + 10 * minute), true, "sent four minutes later");
  assert.equal(isNewAdvance(matches, { advance: progress }, start + 10 * minute), true);

  assert.equal(isNewAdvance(matches, { advance: [] }, start), true);
  assert.equal(isNewAdvance(matches, {}, start), true);
  isNewAdvance(matches, { advance: progress }, start + 3 * 24 * 60 * minute);
  assert.equal(matches.profile.coreQuestAdvances.length, 1, "kept for two days");
});

test("a catch report's id counts once; without an id every one does", () => {
  const start = Date.parse("2026-12-24T06:00:00Z");
  const tracker = tracked();
  const id = "0123456789abcdef0123456789ABCDEF";
  assert.deepEqual([isNewCatchReport(tracker, id, start), isNewCatchReport(tracker, id.toLowerCase(), start + 12 * 60 * minute)], [true, false]);
  for (const none of [undefined, "", "abc", 5, null]) assert.deepEqual([isNewCatchReport(tracker, none, start), isNewCatchReport(tracker, none, start)], [true, true]);
  assert.deepEqual(Object.keys(tracker.profile.coreCatchReports), [id.toLowerCase()]);
});

test("a repeat is held against the custom match it comes from, not one the player has joined since", () => {
  const minutesAgo = (minutes) => Date.now() - minutes * minute;
  const session = { publicPlayers: ["p"], privatePlayers: [], keys: {}, lastUpdated: new Date().toISOString(), customKey: "CoreKey1", customKeyAt: new Date(minutesAgo(10)).toISOString() };
  const sessions = { list: () => [session] };
  assert.equal(rewardlessMatch(sessions, {}, "p"), true);
  assert.equal(rewardlessMatch(sessions, {}, "p", minutesAgo(5)), true);
  assert.equal(rewardlessMatch(sessions, {}, "p", minutesAgo(20)), false);
  delete session.customKeyAt;
  assert.equal(rewardlessMatch(sessions, {}, "p", minutesAgo(20)), true, "a session kept from before the time was");
});

test("UpdateQuests again: nothing twice, over a restart too, and a repeat whose first never came counts", async () => {
  let backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Repeat18");
    const read = async () => profileOf(await command(backend, player.token, player.accountId, "client", "QueryProfile", "athena", {}, agent18));
    await read();
    const session = openSession(createProfileStore(backend.dataDir), player.accountId);
    const chests = grantAthenaQuest(session.profile("athena"), "athenadailyquest_interacttreasurechest");
    session.commit();
    const done = async () => (await read()).items[chests].attributes.completion_daily_athena_loot_chest;
    let server = await dedicatedServerToken(backend.port);
    const first = (count) => command(backend, server, player.accountId, "dedicated_server", "UpdateQuests", "athena",
      { advance: [{ statName: "daily_athena_loot_chest", count, timestampOffset: 0 }] }, agent18);
    const repeat = (count, sentSecondsAgo) => command(backend, server, player.accountId, "dedicated_server", "UpdateQuests", "athena",
      { build: 3724489, advance: [{ statName: "daily_athena_loot_chest", count }], sentSecondsAgo }, coreV2);

    await first(1);
    await repeat(1, 30);
    assert.equal(await done(), 1);
    backend = await backend.restart();
    server = await dedicatedServerToken(backend.port);
    await repeat(1, 60);
    assert.equal(await done(), 1, "known after a restart");
    await repeat(2, 60);
    await repeat(2, 60);
    assert.equal(await done(), 3, "its first never came");
    await first(2);
    assert.equal(await done(), 3, "it came after all");
    await repeat(1, 600);
    assert.equal(await done(), 4, "another match's");
    assert.deepEqual(coreFieldsOf(await read()), [], "the client isn't sent what Core remembers");
  } finally {
    backend.close();
  }
});

test("a repeat counts in the season of its build, and the season the player has gone on to is unharmed", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Repeat1400");
    const agent1340 = agentOf("14113327", "13.40");
    const login = async (agent) => profileOf(await command(backend, player.token, player.accountId, "client", "ClientQuestLogin", "athena", {}, agent));
    const challenge = "quest_s13_w1_q05";
    const progressIn = (profile) => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === `quest:${challenge}`)?.attributes[`completion_${challenge}_obj0`];
    const seasonOf = () => JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", player.accountId, "profiles", "athena.json"), "utf8")).stats.attributes.season_num;
    assert.equal(progressIn(await login(agent1340)), 0);
    await login(agent1400);
    const before = await login(agent1400);
    assert.deepEqual([before.stats.attributes.season_num, progressIn(before)], [14, undefined]);

    const server = await dedicatedServerToken(backend.port);
    const repeat = (sentSecondsAgo) => command(backend, server, player.accountId, "dedicated_server", "UpdateQuests", "athena",
      { build: 14113327, advance: [{ statName: `${challenge}_obj0`, count: 5 }], sentSecondsAgo }, coreV2);
    await repeat(600);
    assert.equal(seasonOf(), 13, "the season of its build");
    await login(agent1400);
    await repeat(620);
    const after = await login(agent1400);
    assert.deepEqual(after.items, before.items);
    assert.deepEqual(after.stats.attributes, before.stats.attributes);
    assert.equal(progressIn(await login(agent1340)), 5);
  } finally {
    backend.close();
  }
});

test("BulkUpdateCollections again with its reportId: each fish counted once, over a restart too; without one as before", async () => {
  let backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Angler1400");
    let server = await dedicatedServerToken(backend.port);
    const report = (more) => command(backend, server, player.accountId, "dedicated_server", "BulkUpdateCollections", "collections", { build: 14211474,
      items: [{ category: "CollectableFish:Flopper", variant: "Fish.Flopper.Orange", contextTags: [], properties: { length: 41.2, weight: 3 }, count: 2 }], ...more }, coreV2);
    const read = async () => profileOf(await command(backend, player.token, player.accountId, "client", "QueryProfile", "collections", {}, agent1400));
    const caught = async () => Object.values((await read()).items)[0].attributes.collected[0].count;
    const reportId = "00112233445566778899aabbccddeeff";
    await report({ reportId });
    await report({ reportId });
    assert.equal(await caught(), 2);
    backend = await backend.restart();
    server = await dedicatedServerToken(backend.port);
    await report({ reportId });
    assert.equal(await caught(), 2, "known after a restart");
    await report({ reportId: reportId.replace("0", "f") });
    await report({});
    await report({});
    assert.equal(await caught(), 8);
    assert.deepEqual(coreFieldsOf(await read()), []);
  } finally {
    backend.close();
  }
});

// The player's match is the one they are on, whatever other server that knows them is heard from last; a report that names its build is that
// build's match, also once the player is in the next.
test("a match counts in its own season while the server of the last one, of another season, still runs", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const agent1340 = agentOf("14113327", "13.40");
    const agent1410 = agentOf("14312695", "14.10");
    const player = await userLogin(port, "TwoServers");
    const host = async (name, agent) => {
      const server = await userLogin(port, name);
      // The length: Node sends a DELETE's body without one.
      const ask = async (method, route, body) => {
        const text = JSON.stringify(body);
        return (await send({ host: "127.0.0.1", port, method, path: `/fortnite/api/matchmaking/session${route}`, headers: { "User-Agent": agent,
          Authorization: `bearer ${server.token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text)).body;
      };
      const { id } = await ask("POST", "", { ownerId: server.accountId, ownerName: name, serverName: name, serverAddress: "127.0.0.1", serverPort: 7777,
        maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "1", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" } });
      return {
        join: async () => {
          await send({ host: "127.0.0.1", port, method: "GET", path: `/fortnite/api/game/v2/matchmaking/account/${player.accountId}/session/${id}`,
            headers: { "User-Agent": agent, Authorization: `bearer ${player.token}` } });
          await ask("POST", `/${id}/players`, { publicPlayers: [player.accountId], privatePlayers: [] });
        },
        leave: async () => assert.deepEqual((await ask("DELETE", `/${id}/players`, [player.accountId])).publicPlayers, []),
        heartbeat: () => ask("POST", `/${id}/heartbeat`, {})
      };
    };
    const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
    const dedicated = await dedicatedServerToken(port);
    const report = async (matchId, more = {}) => {
      const answer = await send({ host: "127.0.0.1", port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults",
        headers: { "User-Agent": coreV2, Authorization: `bearer ${dedicated}`, "Content-Type": "application/json" } },
      JSON.stringify({ playlistId: 2, matchId, countWins: true, results: [{ accountId: player.accountId, place: 20, kills: 1, secondsAlive: 600, accoladeXp: 1000, accolades: [] }], ...more }));
      assert.equal(answer.status, 200);
      return answer.body.results[0].totalSeasonXpGained;
    };
    const xpIn = async (agent) => {
      const { level, xp } = profileOf(await command(backend, player.token, player.accountId, "client", "QueryProfile", "athena", {}, agent)).stats.attributes;
      return [level, xp];
    };
    const [old, now] = [await host("CoreServer1", agent1340), await host("CoreServer2", agent1410)];
    await old.join();
    await old.leave();
    await pause();
    await now.join();
    await pause();
    await old.heartbeat();
    assert.deepEqual([await xpIn(agent1340), await xpIn(agent1410)], [[1, 0], [1, 0]]);
    const gained = await report("playing");
    assert.ok(gained > 0);
    assert.deepEqual([await xpIn(agent1340), await xpIn(agent1410)], [[1, 0], [1, gained]], "the match they play");

    await now.leave();
    await old.heartbeat();
    const second = await report("left");
    assert.deepEqual([await xpIn(agent1340), await xpIn(agent1410)], [[1, 0], [1, gained + second]], "the match they left last");

    await pause();
    await old.leave();
    await old.join();
    const third = await report("next", { build: 14312695 });
    assert.deepEqual([await xpIn(agent1340), await xpIn(agent1410)], [[1, 0], [1, gained + second + third]], "the build the report names");
  } finally {
    backend.close();
  }
});

test("a custom match is the one of the player's match, by the report's build where it names one", () => {
  const at = (time) => `2026-12-24T${time}:00.000Z`;
  const session = (more) => ({ publicPlayers: [], privatePlayers: [], keys: { p: "key" }, joined: { p: at("06:00") }, lastUpdated: at("07:00"), customKey: null, ...more });
  const custom = session({ hostBuild: "14312695", customKey: "SCRIM" });
  const next = session({ hostBuild: "14113327", publicPlayers: ["p"], joined: { p: at("06:30") }, lastUpdated: at("06:59") });
  const list = () => [custom, next];
  assert.equal(rewardlessMatch({ list }, {}, "p"), false, "the match they are registered on");
  assert.equal(rewardlessMatch({ list }, {}, "p", Date.now(), 14312695), true);
  assert.equal(rewardlessMatch({ list }, {}, "p", Date.now(), "14211474"), false, "a build no session of theirs has names nothing");
  next.publicPlayers = [];
  assert.equal(rewardlessMatch({ list }, {}, "p"), false, "the match they came to last");
  delete custom.joined;
  delete next.joined;
  assert.equal(rewardlessMatch({ list }, {}, "p"), true, "sessions kept from before that was known: the one heard from last, as before");
});

test("one player's file that can't be read or saved doesn't keep the rest of a match's report, and nothing counts twice", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    await send({ host: "127.0.0.1", port, method: "POST", path: "/admin/api/settings", headers: { "Content-Type": "application/json" } }, JSON.stringify({ battleRoyaleVbucks: true,
      battleRoyaleRewards: { solo: { perKill: 10, perWin: 0, placements: [] } } }));
    const [broken, fine] = [await userLogin(port, "BrokenFile"), await userLogin(port, "FineFile")];
    const fileOf = ({ accountId }, ...rest) => path.join(backend.dataDir, "accounts", accountId, ...rest);
    for (const player of [broken, fine]) for (const profileId of ["athena", "profile0"]) await command(backend, player.token, player.accountId, "client", "QueryProfile", profileId, {}, agent18);
    const dedicated = await dedicatedServerToken(port);
    const report = (matchId) => send({ host: "127.0.0.1", port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults",
      headers: { "User-Agent": coreV2, Authorization: `bearer ${dedicated}`, "Content-Type": "application/json" } },
    JSON.stringify({ playlistId: 2, matchId, build: 3724489, results: [broken, fine].map(({ accountId }) => ({ accountId, place: 20, kills: 2, secondsAlive: 600 })) }));
    const counted = (player) => {
      const { playlists = {}, mmr } = fs.existsSync(fileOf(player, "stats.json")) ? JSON.parse(fs.readFileSync(fileOf(player, "stats.json"), "utf8")) : {};
      return [playlists[2]?.matchesplayed ?? 0, mmr?.adaptive?.matches ?? 0];
    };

    // The save fails for now: the others count, the report is asked for again, and then the player counts once.
    fs.mkdirSync(fileOf(broken, "profiles", "athena.json.tmp"));
    assert.equal((await report("busy")).status, 500);
    assert.deepEqual([counted(broken), counted(fine)], [[0, 0], [1, 1]]);
    fs.rmdirSync(fileOf(broken, "profiles", "athena.json.tmp"));
    const answer = await report("busy");
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body.results.map(({ accountId }) => accountId), [broken.accountId, fine.accountId]);
    assert.deepEqual([counted(broken), counted(fine)], [[1, 1], [1, 1]]);

    // A damaged file stays damaged: sending the report again helps no one.
    fs.writeFileSync(fileOf(broken, "profiles", "athena.json"), "\0".repeat(64));
    const second = await report("damaged");
    assert.equal(second.status, 200);
    assert.deepEqual(second.body.results.map(({ accountId }) => accountId), [fine.accountId]);
    assert.deepEqual([counted(broken), counted(fine)], [[1, 1], [2, 2]]);
  } finally {
    backend.close();
  }
});

// A failed save is answered with a 500 and the report is sent again; the backend may have been restarted in between.
test("a report sent again after a failed save, over a restart, gives each player their XP, quests, V-Bucks, stats and MMR once", async () => {
  let backend = await startBackend();
  try {
    await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/admin/api/settings", headers: { "Content-Type": "application/json" } }, JSON.stringify({ battleRoyaleVbucks: true,
      battleRoyaleRewards: { solo: { perKill: 10, perWin: 0, placements: [] } } }));
    const names = ["Fine", "StatsHeld", "AthenaHeld", "AccountHeld"];
    const players = [];
    for (const name of names) {
      const player = await userLogin(backend.port, `Again${name}`);
      for (const profileId of ["athena", "profile0"]) await command(backend, player.token, player.accountId, "client", "QueryProfile", profileId, {}, agent18);
      const session = openSession(createProfileStore(backend.dataDir), player.accountId);
      grantAthenaQuest(session.profile("athena"), "athenadailyquest_playerelimination");
      session.commit();
      players.push(player.accountId);
    }
    const [fine, statsHeld, athenaHeld, accountHeld] = players;
    const fileOf = (accountId, ...rest) => path.join(backend.dataDir, "accounts", accountId, ...rest);
    const read = (...file) => (fs.existsSync(fileOf(...file)) ? JSON.parse(fs.readFileSync(fileOf(...file), "utf8")) : {});
    const stateOf = (accountId) => {
      const athena = read(accountId, "profiles", "athena.json");
      const { playlists = {}, mmr } = read(accountId, "stats.json");
      const { level, xp } = athena.stats.attributes;
      return { level, xp,
        quest: Object.values(athena.items).find(({ templateId }) => /athenadailyquest_playerelimination$/i.test(templateId)).attributes.completion_athena_daily_kill_players_v2 ?? null,
        vbucks: Object.values(read(accountId, "profiles", "profile0.json").items).filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0),
        played: playlists[2]?.matchesplayed ?? 0, kills: playlists[2]?.kills ?? 0, rated: mmr?.adaptive?.matches ?? 0, rating: mmr?.adaptive?.rating ?? null };
    };
    const report = async () => send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults",
      headers: { "User-Agent": coreV2, Authorization: `bearer ${await dedicatedServerToken(backend.port)}`, "Content-Type": "application/json" } },
    JSON.stringify({ playlistId: 2, matchId: "again", build: 3724489, results: players.map((accountId) => ({ accountId, place: 20, kills: 2, secondsAlive: 600 })) }));
    const before = stateOf(fine);

    const held = [fileOf(statsHeld, "stats.json.tmp"), fileOf(athenaHeld, "profiles", "athena.json.tmp"), fileOf(accountHeld, "profiles", "profile0.json.tmp")];
    for (const file of held) fs.mkdirSync(file);
    assert.equal((await report()).status, 500);
    const once = stateOf(fine);
    assert.ok(once.xp > before.xp);
    assert.deepEqual([once.quest, once.vbucks - before.vbucks, once.played, once.kills, once.rated], [2, 20, 1, 2, 1]);
    assert.deepEqual([stateOf(athenaHeld), stateOf(accountHeld)], [before, before], "nothing of a player whose files can't all be saved");
    assert.equal((await report()).status, 500, "still held");

    for (const file of held) fs.rmdirSync(file);
    backend = await backend.restart();
    for (let sent = 0; sent < 2; sent++) {
      const answer = await report();
      assert.equal(answer.status, 200);
      assert.deepEqual(answer.body.results.map(({ accountId }) => accountId), players);
      assert.equal(new Set(answer.body.results.map(({ totalSeasonXpGained }) => totalSeasonXpGained)).size, 1, "each is told what the match gave them");
      for (const [index, accountId] of players.entries()) assert.deepEqual(stateOf(accountId), once, names[index]);
    }
  } finally {
    backend.close();
  }
});

test("16.00's gameserver is told when the player's last match ended, an older build isn't", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "LastMatch1600");
    const agent1600 = agentOf("15685441", "16.00");
    const agent1550 = agentOf("15526472", "15.50");
    const server = await dedicatedServerToken(backend.port);
    const stat = async (agent) => profileOf(await command(backend, server, player.accountId, "dedicated_server", "QueryProfile", "athena", {}, agent)).stats.attributes.last_match_end_datetime;
    await command(backend, player.token, player.accountId, "client", "ClientQuestLogin", "athena", {}, agent1600);
    assert.equal(await stat(agent1600), undefined, "no match yet");

    const report = (matchId, playlistId = 2) => send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults",
      headers: { "User-Agent": coreV2, Authorization: `bearer ${server}`, "Content-Type": "application/json" } },
    JSON.stringify({ playlistId, build: 15526472, matchId, countWins: true, results: [{ accountId: player.accountId, place: 40, kills: 0, secondsAlive: 60 }] }));
    const before = Date.now();
    assert.equal((await report("last-match-1")).status, 200);
    const ended = await stat(agent1600);
    assert.match(ended, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.ok(Date.parse(ended) >= before && Date.parse(ended) <= Date.now(), "a match of any build");
    assert.equal(await stat(agent1550), undefined);

    await report("last-match-1");
    assert.equal(await stat(agent1600), ended, "a report sent again is the same match");
    await report("last-match-2");
    assert.ok(Date.parse(await stat(agent1600)) > Date.parse(ended));
  } finally {
    backend.close();
  }
});
