// The in-match Ready Up with one server: the players of an ended match queue from its end screen, while their server waits for them
// to leave (src/matchmaking/service.js handOver).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dedicatedServerToken, del, get, post, request, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";

const netcl = "15555257";
const duo = `${netcl}:0:NA:playlist_defaultduo`;

async function setup(names, { servers = 1 } = {}) {
  const backend = await startBackend({ matchmakingGatherMs: 100 });
  const clients = [];
  const reporter = await dedicatedServerToken(backend.port);
  const players = {};
  for (const name of names) players[name] = await userLogin(backend.port, `HandOver${name}`);

  const host = async (name, port) => {
    const account = await userLogin(backend.port, name);
    const server = { name, account };
    // What a gameserver does each time its world has started: a new session, its ticket and its place in the service.
    server.register = async () => {
      const session = (await post(backend.port, "/fortnite/api/matchmaking/session", account.token, { ownerId: account.accountId, ownerName: name, serverName: name,
        serverAddress: "127.0.0.1", serverPort: port, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: netcl, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA", BEACONPORT_i: 15000 } })).body;
      const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${netcl}:0:NA:**`)}&minPlayers=1&maxPlayers=100`, account.token);
      server.socket = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      clients.push(server.socket);
      assert.equal(JSON.parse(await server.socket.next()).name, "Registered");
      server.session = session.id;
      return session;
    };
    server.take = async () => {
      const assign = JSON.parse(await server.socket.next());
      assert.equal(assign.name, "AssignMatch");
      server.socket.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId: assign.payload.matchId, result: "ready" } }));
      return assign.payload;
    };
    const ids = (list) => list.map((player) => players[player].accountId);
    server.joined = (...list) => post(backend.port, `/fortnite/api/matchmaking/session/${server.session}/players`, account.token, { publicPlayers: ids(list), privatePlayers: [] });
    server.left = (...list) => request(backend.port, "DELETE", `/fortnite/api/matchmaking/session/${server.session}/players`, account.token, ids(list));
    server.report = async (phase, list, more = {}) => (await post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", reporter,
      { phase, accountIds: ids(list), secondsLeft: 0, sessionId: server.session, ...more })).body;
    server.end = () => del(backend.port, `/fortnite/api/matchmaking/session/${server.session}`, account.token);
    await server.register();
    return server;
  };
  const hosts = [];
  for (let index = 0; index < servers; index++) hosts.push(await host(`CoreServer${index + 1}`, 7777 + index));

  const queue = async (name, { bucket = duo, party = [name] } = {}) => {
    const ticket = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${players[name].accountId}?partyPlayerIds=${party.map((id) => players[id].accountId).join(",")}` +
      `&bucketId=${bucket}&player.platform=Windows`, players[name].token);
    const client = await matchmakingClient(backend.port, authorizationOf(ticket.body));
    clients.push(client);
    const queued = { client, sessionId: null, states: [] };
    queued.done = (async () => {
      for (;;) {
        const text = await client.next();
        if (text === null) return queued.sessionId;
        const { name: kind, payload } = JSON.parse(text);
        queued.states.push(kind === "StatusUpdate" ? payload.state : kind);
        if (kind === "Play") queued.sessionId = payload.sessionId;
      }
    })();
    queued.done.catch(() => {});
    return queued;
  };
  const close = () => {
    for (const client of clients) client.close();
    backend.close();
  };
  // Plays a first match of the players to its end screen.
  const play = async (server, list, party, started = "Aircraft") => {
    const queued = [];
    for (const name of list) queued.push(await queue(name, { party: party ?? [name] }));
    await server.take();
    for (const entry of queued) assert.equal(await entry.done, server.session);
    await server.joined(...list);
    if (started) await server.report(started, list);
  };
  return { backend, players, hosts, queue, play, close };
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waits = async (queued, ms = 1500) => {
  await wait(ms);
  assert.ok(!queued.states.includes("SessionAssignment") && !queued.states.includes("Play"), `still waits: ${queued.states}`);
};

test("with one server, a Ready Up on the end screen gets its server's next session before the server restarts", async () => {
  const { backend, players, hosts: [server], queue, play, close } = await setup(["Alone", "Lobby"]);
  try {
    const listed = async () => (await get(backend.port, "/core/api/sessions")).body.map(({ id }) => id);
    await play(server, ["Alone"]);
    const old = server.session;
    const lobby = await queue("Lobby");
    assert.deepEqual(await server.report("EndGame", ["Alone"], { matchEndsIn: 120 }), { handsOver: true });
    await waits(lobby, 300);
    const again = await queue("Alone");
    const next = await again.done;
    assert.ok(next && next !== old);
    assert.deepEqual(again.states.filter((state, index) => state !== again.states[index - 1]), ["Connecting", "Waiting", "Queued", "SessionAssignment", "Play"]);

    // The client finds the session, its server the one it is on, fetches its key and joins it, while the old one is still up.
    const { accountId, token } = players.Alone;
    const found = (await get(backend.port, `/fortnite/api/matchmaking/session/${next}`, token)).body;
    assert.deepEqual([found.id, found.serverPort, found.attributes.BEACONPORT_i, found.publicPlayers, found.promised], [next, 7777, 15000, [], undefined]);
    const key = (await get(backend.port, `/fortnite/api/game/v2/matchmaking/account/${accountId}/session/${next}`, token)).body.key;
    assert.equal((await post(backend.port, `/fortnite/api/matchmaking/session/${next}/join`, token, {})).status, 204);
    assert.deepEqual(await listed(), [old]);

    // It leaves, so the server restarts. Who waits in the lobby is in the same match, and hears Play once the server takes it.
    await server.left("Alone");
    assert.equal((await server.end()).status, 204);
    await waits(lobby, 300);
    assert.equal((await server.register()).id, next);
    assert.deepEqual(await listed(), [next]);
    const assigned = await server.take();
    assert.deepEqual(assigned.teams.flat(2).sort(), [accountId, players.Lobby.accountId].sort());
    assert.equal(await lobby.done, next);
    assert.equal((await get(backend.port, `/fortnite/api/game/v2/matchmaking/account/${accountId}/session/${next}`, server.account.token)).body.key, key);
  } finally {
    close();
  }
});

test("nobody who still looks at the end screen loses it: the queued ones go once the others queue or leave", async () => {
  const { hosts: [server], queue, play, close } = await setup(["One", "Two", "Three"]);
  try {
    await play(server, ["One", "Two", "Three"]);
    await server.report("EndGame", ["One", "Two", "Three"], { matchEndsIn: 120 });
    const one = await queue("One");
    await waits(one, 300);
    const two = await queue("Two");
    await waits(one, 300);
    await server.left("Three");
    const next = await one.done;
    assert.ok(next !== server.session && next === await two.done);
  } finally {
    close();
  }
});

test("a party's members each hear it with their own ticket", async () => {
  const { hosts: [server], queue, play, close } = await setup(["Lead", "Mate"]);
  try {
    await play(server, ["Lead", "Mate"], ["Lead", "Mate"]);
    await server.report("EndGame", ["Lead", "Mate"], { matchEndsIn: 120 });
    const lead = await queue("Lead", { party: ["Lead", "Mate"] });
    await waits(lead, 300);
    const mate = await queue("Mate", { party: ["Lead", "Mate"] });
    const next = await lead.done;
    assert.ok(next !== server.session && next === await mate.done);
    await server.end();
    await server.register();
    assert.equal((await server.take()).teams.flat().length, 1);
  } finally {
    close();
  }
});

test("shortly before the match sends everyone away, those who queued go though others didn't", async () => {
  const { hosts: [server], queue, play, close } = await setup(["Ready", "Looks"]);
  try {
    await play(server, ["Ready", "Looks"]);
    await server.report("EndGame", ["Ready", "Looks"], { matchEndsIn: 13.5 });
    const ready = await queue("Ready");
    await waits(ready, 500);
    assert.notEqual(await ready.done, server.session);
    // Too late to leave before it: they queue as they would from the lobby.
    await waits(await queue("Looks", { bucket: `${netcl}:0:NA:playlist_defaultsolo` }), 1500);
  } finally {
    close();
  }
});

test("a match still on, and another free server, change nothing", async () => {
  const { hosts: [server, second], queue, play, close } = await setup(["Out", "Alive"], { servers: 2 });
  try {
    await play(server, ["Out"]);
    await server.report("EndGame", ["Out"], { matchEndsIn: 120 });
    const out = await queue("Out");
    await second.take();
    assert.equal(await out.done, second.session);
    // Both servers are in a match now, the second's still on: nobody is sent there.
    await second.joined("Out");
    await second.report("Aircraft", ["Out"]);
    await server.left("Out");
    await waits(await queue("Out", { bucket: `${netcl}:0:NA:playlist_defaultsolo` }), 1200);
  } finally {
    close();
  }
});

test("a match whose server never said that its bus left is over all the same: its players don't go back to it", async () => {
  const { hosts: [server], queue, play, close } = await setup(["Early"]);
  try {
    await play(server, ["Early"], undefined, null);
    const old = server.session;
    assert.deepEqual(await server.report("EndGame", ["Early"], { matchEndsIn: 120 }), { handsOver: true });
    const next = await (await queue("Early")).done;
    assert.ok(next && next !== old);
  } finally {
    close();
  }
});
