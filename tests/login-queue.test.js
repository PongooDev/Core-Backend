import { test } from "node:test";
import assert from "node:assert/strict";
import { createAlwaysAllowed } from "../src/accounts/always.js";
import { dedicatedServerClient } from "../src/accounts/clients.js";
import { createOnlinePlayers } from "../src/accounts/online.js";
import { createLoginQueue } from "../src/services/fortnite/loginqueue.js";
import { createMaintenance } from "../src/services/lightswitch/maintenance.js";
import { get, post, request, requestToken, send, startBackend, userLogin } from "./helpers.js";

const second = 1000;
const minute = 60 * second;
const room = "/waitingroom/api/waitingroom";

// The queue alone, with a clock of its own. Names are ids; each account last signed in from the address of its `homes` entry.
function queueOf({ maxPlayers = 2, enabled = true, saved = [], allowed = [], maintenance: closed = false } = {}) {
  let clock = 1_000_000_000;
  const kept = { loginQueue: { enabled, maxPlayers }, alwaysAllowed: { accounts: allowed, thisPc: false }, cheatAccounts: [],
    maintenance: { enabled: closed, message: "", until: null, endMatches: false } };
  const homes = new Map();
  const seen = new Map();
  const connected = new Set();
  const inMatch = new Set();
  const settings = { get: () => kept };
  const accounts = { get: (id) => (homes.has(id) ? { id, displayName: id, lastAddress: homes.get(id) } : undefined), findByName: () => undefined };
  const tokens = { signedIn: () => saved, lastSeen: (id) => seen.get(id) ?? null, seenSince: (since) => [...seen].filter(([, at]) => at >= since).map(([id]) => id) };
  const xmpp = { isOnline: (id) => connected.has(id), onlineAccounts: () => [...connected].map((accountId) => ({ accountId })) };
  const sessions = { findPlayer: (id) => (inMatch.has(id) ? [{}] : []), list: () => [{ publicPlayers: [...inMatch], privatePlayers: [] }] };
  for (const id of [...saved, ...allowed]) homes.set(id, `10.1.0.${homes.size + 1}`);
  const players = createOnlinePlayers({ accounts, tokens, xmpp, sessions });
  const always = createAlwaysAllowed({ settings, accounts });
  const queue = createLoginQueue({ settings, accounts, tokens, xmpp, always, players, maintenance: createMaintenance({ settings, accounts, always, players }), now: () => clock });
  const address = (id) => homes.get(id) ?? homes.set(id, `10.0.0.${homes.size + 1}`).get(id);
  return {
    queue, kept, connected, inMatch, homes,
    pass: (ms) => { clock += ms; },
    see: (...ids) => ids.forEach((id) => { address(id); seen.set(id, clock); }),
    wait: (id, ticket) => queue.wait(address(id), ticket),
    login: (id, client = "game") => queue.admits({ id, displayName: id, lastAddress: address(id) }, address(id), client),
    // A player in the lobby.
    join(id) { assert.equal(this.login(id), true); this.see(id); connected.add(id); },
    leave(id) { connected.delete(id); seen.delete(id); }
  };
}

test("the line: a wait when full, the order kept, in by themselves when there is room", () => {
  const q = queueOf();
  for (const id of ["a", "b"]) {
    assert.equal(q.wait(id), null);
    q.join(id);
  }
  q.pass(3 * minute);
  q.see("a", "b");
  const c = q.wait("c");
  assert.deepEqual(c, { ticketId: c.ticketId, expectedWait: 90, retryTime: 10, roomName: "Fortnite" });
  const d = q.wait("d");
  assert.ok(d.expectedWait > c.expectedWait);
  assert.notEqual(c.ticketId, d.ticketId);
  assert.equal(q.wait("c", c.ticketId).ticketId, c.ticketId);
  assert.deepEqual(q.queue.status(), { enabled: true, maxPlayers: 2, online: 2, waiting: 2 });
  q.leave("a");
  q.pass(10 * second);
  assert.equal(q.wait("d", d.ticketId).ticketId, d.ticketId, "the second in line doesn't pass the first");
  assert.equal(q.wait("new").ticketId !== undefined, true, "nor does a newcomer");
  assert.equal(q.wait("c", c.ticketId), null);
  // The place is c's until they have signed in, and theirs from then on.
  assert.ok(q.wait("d", d.ticketId));
  q.join("c");
  assert.ok(q.wait("d", d.ticketId));
});

test("a place in the line is given up when its player goes away, and a free one isn't held forever", () => {
  const q = queueOf({ maxPlayers: 1 });
  q.join("a");
  const b = q.wait("b");
  let c = q.wait("c");
  for (let i = 0; i < 5; i++) {
    q.pass(10 * second);
    c = q.wait("c", c.ticketId);
  }
  assert.equal(q.queue.status().waiting, 1, "b stopped asking");
  q.leave("a");
  q.pass(2 * minute + second);
  // b comes back after c, and c lets their place go by never signing in.
  assert.notEqual(q.wait("b", b.ticketId)?.ticketId, b.ticketId);
  c = q.wait("c", c.ticketId);
  assert.ok(c, "b was first back");
  for (let i = 0; i < 13; i++) {
    q.pass(10 * second);
    c = c && q.wait("c", c.ticketId);
  }
  assert.equal(c, null, "b never signed in, so the place went on");
});

test("nobody waits forever: a full server lets one in for each that leaves, in order, and a raised limit at once", () => {
  const q = queueOf({ maxPlayers: 5 });
  const inside = ["p0", "p1", "p2", "p3", "p4"];
  inside.forEach((id) => q.join(id));
  const waiting = Array.from({ length: 12 }, (_, i) => `w${i}`);
  const tickets = new Map(waiting.map((id) => [id, q.wait(id).ticketId]));
  const order = [];
  for (let step = 0; step < 200 && tickets.size; step++) {
    q.pass(10 * second);
    q.see(...q.connected);
    if (step % 6 === 0 && q.connected.size >= 5) q.leave([...q.connected][0]);
    for (const [id, ticket] of tickets) {
      const answer = q.wait(id, ticket);
      if (answer) {
        assert.ok(Number.isInteger(answer.expectedWait) && answer.expectedWait >= 10 && answer.expectedWait <= 3600);
        continue;
      }
      tickets.delete(id);
      order.push(id);
      q.join(id);
      assert.ok(q.queue.status().online <= 5);
    }
  }
  assert.deepEqual(order, waiting);
  const late = q.wait("late");
  q.kept.loginQueue.maxPlayers = 50;
  assert.equal(q.wait("late", late.ticketId), null);
});

test("admins and players who just lost the connection come straight back in", () => {
  const q = queueOf({ maxPlayers: 1, allowed: ["boss"] });
  q.join("a");
  q.see("lost");
  q.connected.add("lost");
  assert.equal(q.wait("boss"), null);
  assert.equal(q.login("boss"), true);
  // Someone else from the address of a player who is in the game waits.
  q.homes.set("sister", q.homes.get("lost"));
  const sister = q.wait("sister");
  assert.ok(sister);
  q.connected.delete("lost");
  q.pass(80 * second);
  q.see("a");
  assert.equal(q.wait("lost"), null);
  assert.equal(q.login("lost"), true);
  // In a match the gameserver still speaks for them.
  q.see("fighter");
  q.inMatch.add("fighter");
  assert.equal(q.wait("fighter"), null);
  // After ten minutes they are a player like any other.
  q.inMatch.clear();
  q.connected.add("a");
  q.pass(11 * minute);
  assert.ok(q.wait("fighter"));
  assert.equal(q.login("fighter"), false);
});

test("a game that asked no waiting room is checked at its login and keeps its place for its next try", () => {
  const q = queueOf({ maxPlayers: 1 });
  q.join("a");
  q.pass(2 * minute + second);
  q.see("a");
  assert.equal(q.login("old"), false);
  assert.equal(q.login("launcher", dedicatedServerClient.id), true);
  const c = q.wait("c");
  q.leave("a");
  q.pass(30 * second);
  assert.ok(q.wait("c", c.ticketId));
  assert.equal(q.login("old"), true);
  assert.ok(q.wait("c", c.ticketId));
});

test("after a start the players from before have their places until their games are heard from", () => {
  const q = queueOf({ maxPlayers: 2, saved: ["a", "b"] });
  const c = q.wait("c");
  assert.ok(c);
  assert.equal(q.login("a"), true);
  q.see("a");
  q.connected.add("a");
  q.pass(40 * second);
  assert.ok(q.wait("c", c.ticketId));
  q.pass(40 * second);
  assert.equal(q.wait("c", c.ticketId), null, "b never came back");
});

test("one address can't fill the line, but a proxy's that names nobody isn't one player's", () => {
  const q = queueOf({ maxPlayers: 1 });
  q.join("a");
  const tickets = Array.from({ length: 30 }, () => q.queue.wait("203.0.113.9"));
  assert.equal(tickets.filter(({ ticketId }) => ticketId).length, 20);
  assert.ok(tickets.every(({ expectedWait, retryTime }) => expectedWait > 0 && retryTime > 0));
  assert.ok(Array.from({ length: 30 }, () => q.queue.wait("0.0.0.0")).every(({ ticketId }) => ticketId));
});

test("during maintenance, or with the queue off, nobody waits in line", () => {
  for (const options of [{ maintenance: true }, { enabled: false }]) {
    const q = queueOf({ maxPlayers: 1, ...options });
    for (const id of ["a", "b", "c"]) {
      assert.equal(q.wait(id), null);
      assert.equal(q.login(id), true);
    }
    assert.equal(q.queue.status().waiting, 0);
  }
});

const agents = ["game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-3532353", "Fortnite/++Fortnite+Release-4.1-CL-4053532 Windows/10.0.19041.1.768.64bit",
  "Fortnite/++Fortnite+Release-7.40-CL-5046157 Windows/10.0.19041.1.768.64bit", "Fortnite/++Fortnite+Release-16.10-CL-15913292 Windows/10.0.19041.1.768.64bit"];

test("the queue over HTTP: off changes nothing; on, the game waits and gets in, on every build", async () => {
  const backend = await startBackend({ alwaysAllowed: { accounts: [], thisPc: false } });
  const set = async (body) => assert.equal((await post(backend.port, "/admin/api/settings", undefined, body)).status, 200);
  const ask = (agent, ticket) => send({ host: "127.0.0.1", port: backend.port, path: room + (ticket ? `?ticket=${ticket}` : ""), headers: { "User-Agent": agent } });
  try {
    const first = await userLogin(backend.port, "First");
    await get(backend.port, "/account/api/oauth/verify", first.token);
    await set({ loginQueue: { maxPlayers: 1 } });
    for (const agent of agents) {
      const answer = await ask(agent);
      assert.equal(answer.status, 204);
      assert.ok(!answer.body || !Object.keys(answer.body).length);
      assert.equal((await ask(agent, "x")).status, 204);
    }
    const second = await userLogin(backend.port, "Second");
    assert.ok(second.token);

    await set({ loginQueue: { enabled: true } });
    for (const agent of agents) {
      const wait = await ask(agent);
      assert.equal(wait.status, 200);
      assert.deepEqual(Object.keys(wait.body), ["ticketId", "expectedWait", "retryTime", "roomName"]);
      assert.equal((await ask(agent, wait.body.ticketId)).body.ticketId, wait.body.ticketId);
      for (const secret of ["First", first.accountId, "127.0.0.1"]) assert.ok(!JSON.stringify(wait.body).includes(secret));
    }
    const refused = await requestToken(backend.port, { grant_type: "password", username: "Third", password: "test" });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.common.server_full");
    // Those in stay in: their token, its refresh, and a new login of theirs. Gameservers sign in.
    assert.equal((await get(backend.port, "/account/api/oauth/verify", first.token)).status, 200);
    assert.ok((await userLogin(backend.port, "First")).token);
    assert.ok((await userLogin(backend.port, "CoreServer1")).token);

    const status = await get(backend.port, "/admin/api/login-queue");
    assert.deepEqual(status.body, { enabled: true, maxPlayers: 1, online: 1, waiting: 5 });
    await set({ loginQueue: { maxPlayers: 100 } });
    assert.equal((await ask(agents[3])).status, 204);
    assert.ok((await userLogin(backend.port, "Third")).token);
    for (const maxPlayers of [0, -1, 1.5, 10001, "5", null]) {
      assert.equal((await post(backend.port, "/admin/api/settings", undefined, { loginQueue: { maxPlayers } })).status, 400);
    }
    assert.equal((await request(backend.port, "GET", "/admin")).status, 200);
  } finally {
    backend.close();
  }
});

test("the queue's settings survive a restart, and this PC is let in", async () => {
  let backend = await startBackend();
  try {
    await userLogin(backend.port, "First");
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { loginQueue: { enabled: true, maxPlayers: 1 } })).status, 200);
    backend = await backend.restart();
    assert.equal((await get(backend.port, "/admin/api/login-queue")).body.enabled, true);
    assert.equal((await get(backend.port, room)).status, 204);
    assert.ok((await userLogin(backend.port, "Second")).token);
    await post(backend.port, "/admin/api/settings", undefined, { alwaysAllowed: { thisPc: false } });
    assert.equal((await get(backend.port, room)).status, 200);
  } finally {
    backend.close();
  }
});
