import { test } from "node:test";
import assert from "node:assert/strict";
import { dedicatedServerToken, get, post, requestToken, send, startBackend, userLogin } from "./helpers.js";

const lightswitch = "/lightswitch/api/service/bulk/status?serviceId=Fortnite";
const up = [{ serviceInstanceId: "Fortnite", status: "UP" }];
const agents = {
  1.11: "game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-3807424",
  4.1: "Fortnite/++Fortnite+Release-4.1-CL-4053532 Windows/10.0.19041.1.768.64bit",
  7.4: "Fortnite/++Fortnite+Release-7.40-CL-5046157 Windows/10.0.19041.1.768.64bit",
  12.41: "Fortnite/++Fortnite+Release-12.41-CL-12905909 Windows/10.0.19041.1.768.64bit",
  16.1: "Fortnite/++Fortnite+Release-16.10-CL-15913292 Windows/10.0.19041.1.768.64bit"
};
// Every connection here is this PC's, so it is a player's only while thisPc is off.
const visitors = { accounts: [], thisPc: false };
const as = (backend, agent, path, token) => send({ host: "127.0.0.1", port: backend.port, path, headers: { "User-Agent": agent, Authorization: `bearer ${token}` } });
const set = async (backend, body) => {
  const answer = await post(backend.port, "/admin/api/settings", undefined, body);
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  return answer.body;
};
// The server's own registration of a player, without a gameserver.
async function playing(backend, accountId) {
  const server = await dedicatedServerToken(backend.port);
  const session = await post(backend.port, "/fortnite/api/matchmaking/session", server, { ownerId: "S", ownerName: "S", serverAddress: "127.0.0.1", serverPort: 7777,
    maxPublicPlayers: 100, openPublicPlayers: 100, attributes: {}, publicPlayers: [], buildUniqueId: "1", started: true });
  assert.equal(session.status, 200, JSON.stringify(session.body));
  const joined = await post(backend.port, `/fortnite/api/matchmaking/session/${session.body.id}/players`, server, { publicPlayers: [accountId], privatePlayers: [] });
  assert.equal(joined.status, 200, JSON.stringify(joined.body));
}

test("maintenance is off by default and its off changes no answer", async () => {
  const backend = await startBackend({ alwaysAllowed: visitors });
  try {
    let { token } = await userLogin(backend.port, "Player");
    const read = async () => {
      const answers = {};
      for (const [version, agent] of Object.entries(agents)) {
        answers[version] = [await as(backend, agent, lightswitch, token), await as(backend, agent, "/fortnite/api/cloudstorage/system/DefaultGame.ini", token)].map(({ status, body }) => ({ status, body }));
        assert.deepEqual(answers[version][0].body, up);
      }
      return answers;
    };
    const before = await read();
    assert.deepEqual((await get(backend.port, "/lightswitch/api/service/bulk/status", token)).body, []);
    await set(backend, { maintenance: { message: "Back soon", until: "2099-01-01T10:00:00Z", endMatches: true } });
    assert.deepEqual(await read(), before);
    await set(backend, { maintenance: { enabled: true } });
    assert.notDeepEqual((await as(backend, agents[16.1], lightswitch, token)).body, up);
    await set(backend, { maintenance: { enabled: false } });
    ({ token } = await userLogin(backend.port, "Player")); // endMatches signed this one out
    assert.deepEqual(await read(), before);
  } finally {
    backend.close();
  }
});

test("maintenance: players are DOWN on every build, admins, servers and a player in a match are not", async () => {
  const backend = await startBackend({ alwaysAllowed: visitors });
  try {
    const player = await userLogin(backend.port, "Player");
    const admin = await userLogin(backend.port, "Boss");
    const fighter = await userLogin(backend.port, "Fighter");
    const server = await userLogin(backend.port, "CoreServer1");
    await playing(backend, fighter.accountId);
    await set(backend, { maintenance: { enabled: true, message: "We are updating." }, alwaysAllowed: { accounts: ["boss"] } });
    for (const agent of Object.values(agents)) {
      assert.deepEqual((await as(backend, agent, lightswitch, player.token)).body, [{ serviceInstanceId: "Fortnite", status: "DOWN", message: "We are updating." }]);
      for (const { token } of [admin, fighter, server]) assert.deepEqual((await as(backend, agent, lightswitch, token)).body, up);
    }
    assert.equal((await as(backend, agents[16.1], "/lightswitch/api/service/bulk/status", player.token)).body[0].status, "DOWN");
    assert.deepEqual((await get(backend.port, lightswitch, await dedicatedServerToken(backend.port))).body, up);
    // The account's own login still passes: the game asks the lightswitch after it, and Core Launcher signs in with it.
    assert.equal((await requestToken(backend.port, { grant_type: "password", username: "Player", password: "test" })).status, 200);

    const ticket = (who) => get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${who.accountId}?partyPlayerIds=${who.accountId}&bucketId=1:1:EU:2`, who.token);
    const again = await userLogin(backend.port, "Player");
    const refused = await ticket(again);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.fortnite.matchmaking_disabled");
    assert.equal((await ticket(admin)).status, 200);

    // The accounts of the cheats' list are admins too, and this PC is when it is ticked.
    await set(backend, { cheatAccounts: ["Player"] });
    assert.deepEqual((await get(backend.port, lightswitch, again.token)).body, up);
    await set(backend, { cheatAccounts: [], alwaysAllowed: { thisPc: true } });
    assert.deepEqual((await get(backend.port, lightswitch, again.token)).body, up);
  } finally {
    backend.close();
  }
});

test("maintenance signs players out of matches only when the host asks for it", async () => {
  const backend = await startBackend({ alwaysAllowed: visitors });
  try {
    const fighter = await userLogin(backend.port, "Fighter");
    const admin = await userLogin(backend.port, "Boss");
    await playing(backend, fighter.accountId);
    await get(backend.port, lightswitch, admin.token);
    await set(backend, { maintenance: { enabled: true }, alwaysAllowed: { accounts: [admin.accountId] } });
    assert.equal((await get(backend.port, "/account/api/oauth/verify", fighter.token)).status, 200);
    await set(backend, { maintenance: { endMatches: true } });
    assert.equal((await get(backend.port, "/account/api/oauth/verify", fighter.token)).status, 401);
    assert.equal((await get(backend.port, "/account/api/oauth/verify", admin.token)).status, 200);
    const again = await userLogin(backend.port, "Fighter");
    assert.equal((await get(backend.port, lightswitch, again.token)).body[0].status, "DOWN");
  } finally {
    backend.close();
  }
});

test("the host's message replaces the game's own from 7.40, escaped, with the end in UTC", async () => {
  const backend = await startBackend({ alwaysAllowed: visitors });
  try {
    const { token } = await userLogin(backend.port, "Player");
    const game = async (version) => String((await as(backend, agents[version], "/fortnite/api/cloudstorage/system/DefaultGame.ini", token)).body);
    await set(backend, { maintenance: { enabled: true } });
    assert.ok(!(await game(16.1)).includes("ServiceDowntime"));
    await set(backend, { maintenance: { message: "Up\"date)\n{0} \\ <b>soon</b>", until: "2099-01-01T18:30:00Z" } });
    for (const version of [7.4, 12.41, 16.1]) {
      const lines = (await game(version)).split("\r\n").filter((line) => line.includes("ServiceDowntime"));
      assert.equal(lines.length, 1);
      assert.ok(lines[0].includes('NativeString="{0} servers are currently undergoing maintenance. Please try again later."'));
      assert.ok(lines[0].includes(`("en","Up'date) (0) / <b>soon</b> Expected back at 18:30 UTC on 2099-01-01.")`), lines[0]);
    }
    for (const version of [1.11, 4.1]) assert.ok(!(await game(version)).includes("ServiceDowntime"));
    const server = await dedicatedServerToken(backend.port);
    assert.ok(!String((await as(backend, agents[16.1], "/fortnite/api/cloudstorage/system/DefaultGame.ini", server)).body).includes("ServiceDowntime"));
    // An end that has passed is no longer named.
    await set(backend, { maintenance: { until: "2020-01-01T00:00:00Z" } });
    assert.ok(!(await game(16.1)).includes("Expected back"));
  } finally {
    backend.close();
  }
});

test("maintenance survives a restart, and the panel opens and refuses what it can't keep", async () => {
  let backend = await startBackend();
  try {
    await set(backend, { maintenance: { enabled: true, message: "Later" }, alwaysAllowed: visitors });
    const bad = [{ maintenance: true }, { maintenance: { enabled: "yes" } }, { maintenance: { message: "x".repeat(201) } }, { maintenance: { until: "soon" } },
      { alwaysAllowed: { accounts: "Boss" } }, { alwaysAllowed: { accounts: Array(201).fill("a") } }, { alwaysAllowed: { accounts: ["x".repeat(65)] } }];
    for (const body of bad) assert.equal((await post(backend.port, "/admin/api/settings", undefined, body)).status, 400, JSON.stringify(body).slice(0, 80));
    backend = await backend.restart();
    const { body } = await get(backend.port, "/admin/api/settings");
    assert.deepEqual(body.maintenance, { enabled: true, message: "Later", until: null, endMatches: false });
    assert.equal((await get(backend.port, "/admin")).status, 200);
    const { token } = await userLogin(backend.port, "Player");
    assert.equal((await get(backend.port, lightswitch, token)).body[0].status, "DOWN");
    await set(backend, { maintenance: { enabled: false } });
    assert.deepEqual((await get(backend.port, lightswitch, token)).body, up);
  } finally {
    backend.close();
  }
});
