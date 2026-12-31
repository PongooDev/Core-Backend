import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { createAdminAuthStore } from "../src/admin/auth.js";
import { areas, builtInRoles, hideFromRole, hideInLog, refusal, roleAreas, ruleOf } from "../src/admin/roles.js";
import { log } from "../src/log.js";
import { createServer } from "../src/server.js";
import { send } from "./helpers.js";

const adminFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "admin");
const pc = "127.0.0.1";
const visitor = "192.168.1.50";
const password = "GivenToFriends1";

async function start(files = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-roles-"));
  fs.writeFileSync(path.join(dataDir, "network.json"), JSON.stringify({ remoteAccess: true }));
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(dataDir, name), JSON.stringify(value));
  const server = await createServer({ dataDir, requestLog: false, emptyServerWaitMs: 0, earnScoreWaitMs: 0 });
  let from = pc;
  server.prependListener("connection", (socket) => {
    const address = from;
    Object.defineProperty(socket, "remoteAddress", { get: () => address, configurable: true });
  });
  server.listen(0, pc);
  await once(server, "listening");
  const port = server.address().port;
  const as = (address, bearer) => (method, route, body, headers = {}) => {
    from = address;
    return send({ host: pc, port, method, path: /^\/(admin|api|account)($|[/?])/.test(route) ? route : `/admin/api${route}`, agent: false,
      headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...headers } }, body && JSON.stringify(body));
  };
  const signIn = async (credentials) => {
    const answer = await as(visitor)("POST", "/auth/login", credentials);
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    return as(visitor, answer.body.token);
  };
  return { dataDir, as, signIn, host: as(pc), close() {
    server.closeAllConnections();
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } };
}

test("every admin route is listed for a role or kept to the host's PC", () => {
  const prefix = { "${base}": "/admin/api/profile-transfers" };
  const missing = [];
  let count = 0;
  for (const name of fs.readdirSync(adminFolder).filter((file) => file.endsWith(".js"))) {
    const source = fs.readFileSync(path.join(adminFolder, name), "utf8");
    for (const [, method, route] of source.matchAll(/router\.(get|post|put|patch|delete)\(\s*["`]([^"`]+)["`]/g)) {
      const full = route.replace("${base}", prefix["${base}"]).replace(/:\w+/g, "x").toLowerCase();
      if (!full.startsWith("/admin")) continue;
      count++;
      if (ruleOf(method.toUpperCase(), full) === null) missing.push(`${method} ${full}`);
    }
  }
  assert.ok(count > 130, `${count} routes found`);
  assert.deepEqual(missing, []);
  assert.equal(ruleOf("GET", "/admin/api/something-new"), null);
  assert.match(refusal(builtInRoles.find(({ id }) => id === "manager"), "GET", "/admin/api/something-new"), /Only the PC/);
});

test("no role reaches files, connections, passwords or the credentials, and none starts a server", () => {
  const manager = { id: "x", areas: Object.fromEntries(areas.map(({ id }) => [id, "edit"])) };
  for (const [method, route] of [
    ["GET", "/backup"], ["GET", "/backup/export"], ["GET", "/backup/files/a.zip"], ["POST", "/backup/import"], ["POST", "/backup/files/a/restore"],
    ["GET", "/network"], ["POST", "/network"], ["GET", "/profile-transfers"], ["POST", "/sessions/hosting-ips"], ["DELETE", "/settings/hosting-ips/x"],
    ["GET", "/party-royale"], ["GET", "/creative/links/x/file"], ["GET", "/accounts/x/creative/y/file/save"], ["GET", "/accounts/x/creative/y/export"],
    ["POST", "/accounts/x/creative/import"], ["POST", "/accounts/x/creative/y/upload"], ["GET", "/reports/x/attachment/y"], ["POST", "/news/image"],
    ["POST", "/tournaments/x/images"], ["POST", "/accounts/x/password/reset"], ["POST", "/accounts/x/password-reset-link"], ["POST", "/accounts/x/email"],
    ["POST", "/accounts/x/delete"], ["POST", "/accounts/x/reset"], ["POST", "/admin-users"], ["POST", "/admin-users/x/role"], ["DELETE", "/admin-users/x"],
    ["GET", "/admin-roles"], ["POST", "/admin-roles"], ["GET", "/remote-admin"], ["POST", "/remote-admin"], ["POST", "/matchmaking/actions/reset-defaults"]
  ]) assert.match(refusal(manager, method, `/admin/api${route}`, {}) ?? "allowed", /Only the PC/, `${method} ${route}`);
  for (const key of ["remoteAdmin", "allowedHostingIps", "cheats", "cheatAccounts", "requirePassword", "allowRegistration", "allowedBuilds", "vivoxVoice",
    "partyRoyaleShows", "radioMusic", "creativeVideos", "anythingNew"]) {
    assert.match(refusal(manager, "POST", "/admin/api/settings", { [key]: true }) ?? "allowed", /Only the PC/, key);
  }
  for (const key of ["serverLimits", "serverRegions", "regionHostingIps", "regionPingServers", "customMatchServers", "serverGameModes"]) {
    assert.match(refusal(manager, "POST", "/admin/api/matchmaking/config", { bots: {}, [key]: {} }) ?? "allowed", /Only the PC/, key);
  }
  assert.equal(refusal(manager, "POST", "/admin/api/matchmaking/config", { bots: { count: 5 } }), null);
});

test("roles: view, edit, and settings by the area they belong to", () => {
  const role = { id: "x", areas: { shop: "edit", players: "view" } };
  assert.equal(refusal(role, "GET", "/admin/api/accounts"), null);
  assert.match(refusal(role, "POST", "/admin/api/accounts/x/currency", {}), /can't change Players/);
  assert.match(refusal(role, "POST", "/admin/api/accounts/x/kick", {}), /can't change Kicks/);
  assert.match(refusal(role, "GET", "/admin/api/logs"), /can't open Logs/);
  assert.equal(refusal(role, "POST", "/admin/api/settings", { gifting: true }), null);
  assert.match(refusal(role, "POST", "/admin/api/settings", { gifting: true, bots: {} }), /can't change this setting/);
  assert.equal(refusal({ id: "owner" }, "GET", "/admin/api/backup"), null);
  assert.throws(() => roleAreas({ files: "edit" }), /Unknown area/);
  assert.throws(() => roleAreas({ shop: "all" }), /"view", "edit" or "none"/);
  assert.deepEqual(roleAreas({ logs: "edit", shop: "none" }), { logs: "view" });
});

test("what a role reads leaves out addresses, folders, machines and tokens", () => {
  const seen = hideFromRole({ dataDir: "C:\\Users\\Someone\\data", list: [{ lastAddress: "203.0.113.9", hardware: { hash: "abc" }, displayName: "Player" }],
    bans: [{ type: "ip", value: "203.0.113.9" }, { type: "account", value: "Player" }], allowedHostingIps: ["10.0.0.1"] });
  assert.deepEqual(seen, { dataDir: "", list: [{ lastAddress: "", hardware: null, displayName: "Player" }],
    bans: [{ type: "ip", value: "(hidden)" }, { type: "account", value: "Player" }], allowedHostingIps: [] });
  const line = hideInLog("Refused a@b.com from 203.0.113.9 and fe80::1:2:3:4 at C:\\Users\\Someone\\x.json, 0123456789abcdef0123456789abcdef, eg1~abc.def, 200 GET /x?token=secret");
  for (const secret of ["203.0", "fe80", "Someone", "a@b.com", "0123456789abcdef", "abc.def", "secret"]) assert.ok(!line.includes(secret), `${secret}: ${line}`);
  assert.equal(hideInLog("5:12:33 PM, 4.1 has 3 players"), "5:12:33 PM, 4.1 has 3 players");
});

test("the host sets one password and a role; a visitor signs in with it alone", async () => {
  const core = await start();
  try {
    const { host } = core;
    const before = (await host("GET", "/remote-admin")).body;
    assert.deepEqual([before.on, before.hasPassword, before.role, before.remoteAccess], [false, false, "helper", true]);
    assert.equal((await host("POST", "/remote-admin", { on: true })).status, 400, "no password yet");
    assert.equal((await host("POST", "/remote-admin", { on: true, password: "short" })).status, 400);
    assert.equal((await core.as(visitor)("GET", "/auth/me")).status, 403, "still off");

    const on = await host("POST", "/remote-admin", { on: true, password, role: "helper" });
    assert.equal(on.status, 200);
    assert.deepEqual([on.body.on, on.body.hasPassword, on.body.role], [true, true, "helper"]);
    assert.ok(!JSON.stringify(on.body).includes(password));
    assert.ok(!fs.readFileSync(path.join(core.dataDir, "admin-users.json"), "utf8").includes(password));

    const me = (await core.as(visitor)("GET", "/auth/me")).body;
    assert.deepEqual([me.authenticated, me.passwordOnly, me.role], [false, true, null]);
    assert.equal((await core.as(visitor)("GET", "/overview")).status, 401);
    assert.equal((await core.as(visitor)("POST", "/auth/login", { password: "NotTheOne123" })).status, 401);

    const friend = await core.signIn({ password });
    assert.equal((await friend("GET", "/auth/me")).body.role.name, "Helper");
    const overview = await friend("GET", "/overview");
    assert.equal(overview.status, 200);
    assert.equal(overview.body.dataDir, "");
    for (const route of ["/creative", "/sessions", "/matchmaking/overview", "/settings", "/reports", "/logs", "/shop", "/news"]) {
      assert.equal((await friend("GET", route)).status, 200, route);
    }
    log("Test", "a player from 203.0.113.77 joined");
    const lines = (await friend("GET", "/logs?limit=2000")).body.map(({ message }) => message);
    assert.ok(lines.includes("a player from (address) joined"));
    assert.ok((await host("GET", "/logs?limit=2000")).body.some(({ message }) => message.includes("203.0.113.77")), "the host reads it whole");

    assert.equal((await friend("POST", "/matchmaking/config", { bots: { count: 3 } })).status, 200);
    assert.equal((await friend("POST", "/shop/randomize", {})).status, 403);
    assert.equal((await friend("GET", "/backup")).status, 403);
    assert.equal((await friend("GET", "/network")).status, 403);
    assert.equal((await friend("POST", "/remote-admin", { on: false })).status, 403);
    const own = (await friend("GET", "/admin-users")).body;
    assert.deepEqual([own.users.length, own.roles.length], [1, 0]);
    assert.equal((await friend("POST", `/admin-users/${own.users[0].id}/password`, { newPassword: "Hijacked12345" })).status, 403, "the password is shared");
    assert.ok((await host("GET", "/logs?limit=2000")).body.some(({ message }) => message.includes("'remote' (Helper) on another device: POST /matchmaking/config, 200")));

    // One visitor signing out leaves the others in.
    const second = await core.signIn({ password });
    assert.equal((await second("POST", "/auth/logout", {})).status, 200);
    assert.equal((await second("GET", "/overview")).status, 401);
    assert.equal((await friend("GET", "/overview")).status, 200);

    // A new role counts at once, a new password signs everyone out, and off shuts them out.
    await host("POST", "/remote-admin", { role: "viewer" });
    assert.equal((await friend("POST", "/matchmaking/config", { bots: { count: 4 } })).status, 403);
    await host("POST", "/remote-admin", { password: "AnotherOne123" });
    assert.equal((await friend("GET", "/overview")).status, 401);
    const again = await core.signIn({ password: "AnotherOne123" });
    await host("POST", "/remote-admin", { on: false });
    assert.equal((await again("GET", "/overview")).status, 403);
  } finally {
    core.close();
  }
});

test("roles of the host's own, and the credentials that were there before", async () => {
  const core = await start();
  try {
    const { host } = core;
    assert.equal((await host("POST", "/admin-users", { username: "boss", password, role: "owner" })).status, 400, "not offered");
    const made = await host("POST", "/admin-roles", { name: "Shopkeeper", areas: { shop: "edit" } });
    assert.equal(made.status, 200);
    assert.equal((await host("POST", "/admin-roles", { name: "shopkeeper", areas: {} })).status, 400, "the name is taken");
    const { id } = made.body.role;
    const user = (await host("POST", "/admin-users", { username: "sam", password, role: id })).body.user;
    await host("POST", "/settings", { remoteAdmin: true });
    assert.equal((await core.as(visitor)("POST", "/auth/login", { password })).status, 400, "no shared password: a name is needed");
    const sam = await core.signIn({ username: "sam", password });
    assert.equal((await sam("POST", "/shop/randomize", {})).status, 200);
    assert.equal((await sam("GET", "/accounts")).status, 403);
    assert.equal((await host("DELETE", `/admin-roles/${id}`)).status, 400, "still used");
    assert.equal((await host("POST", `/admin-roles/${id}`, { name: "Shopkeeper", areas: { players: "view" } })).status, 200);
    assert.equal((await sam("POST", "/shop/randomize", {})).status, 403);
    assert.equal((await sam("GET", "/accounts")).status, 200);
    assert.equal((await host("POST", `/admin-users/${user.id}/role`, { role: "manager" })).status, 200);
    assert.equal((await host("DELETE", `/admin-roles/${id}`)).status, 200);
    assert.equal((await host("POST", "/admin-roles/helper", { name: "Mine", areas: {} })).status, 400, "Core's own");
  } finally {
    core.close();
  }

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-old-"));
  try {
    await createAdminAuthStore(folder).addUser({ username: "before", password });
    const file = path.join(folder, "admin-users.json");
    const kept = JSON.parse(fs.readFileSync(file, "utf8"));
    delete kept.users[0].role;
    fs.writeFileSync(file, JSON.stringify(kept));
    const store = createAdminAuthStore(folder);
    assert.equal(store.roleOf(store.getUserByUsername("before")).id, "owner");
    kept.users[0].role = "gone";
    fs.writeFileSync(file, JSON.stringify(kept));
    const other = createAdminAuthStore(folder);
    assert.equal(other.roleOf(other.getUserByUsername("before")).id, "viewer");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("a log line's folders, emails and addresses are hidden, and the text around them stays", () => {
  for (const [line, shown] of [
    [String.raw`Ignoring C:\Users\Some One\AppData\Local\Core\x.json: it is empty`, "Ignoring (folder) it is empty"],
    [String.raw`Moved C:\Some One\a.json to D:\My Data\b.json and went on`, "Moved (folder) to (folder) and went on"],
    [String.raw`Moved C:\Some One\a.json to \\nas\some one\b.json then 4/5 done`, "Moved (folder) to (folder) then 4/5 done"],
    [String.raw`Read \\nas\some one\b.json from C:\Some One\a.json and/or the default`, "Read (folder) from (folder) and/or the default"],
    ["Read C:/data/x.json and GET /fortnite/api/calendar", "Read (folder) and GET /fortnite/api/calendar"],
    ["Ignoring /home/someone/core/x.json and /Users/someone/y.json today", "Ignoring (folder) and (folder) today"],
    ["GET example.com:5595/home/news, http://example.com/Users/list and /homebase/x", "GET example.com:5595/home/news, http://example.com/Users/list and /homebase/x"],
    ["200 GET /account/email/someone%40example.com?x=1", "200 GET /account/email/(email)?x=1"],
    ["from 2001:db8::5, 2001:db8:0:1::7 and 192.0.2.7", "from (address), (address) and (address)"],
    ["at 5:12:33 PM, 10:20 and 1/2: 3 players", "at 5:12:33 PM, 10:20 and 1/2: 3 players"]
  ]) assert.equal(hideInLog(line), shown);
});

test("a log line's tokens are hidden whatever their name begins with, and long lines are read in good time", () => {
  for (const [line, shown] of [
    ["accessToken=abcdefgh12345 sent", "accessToken=(hidden) sent"],
    ["encryption_token: abcdefgh12345, next", "encryption_token: (hidden), next"],
    ["\"client_secret_key\": \"abcdefgh12345\"", "\"client_secret_key\": \"(hidden)\""]
  ]) assert.equal(hideInLog(line), shown);

  const started = performance.now();
  for (const word of ["token", "password", "key ", "word", "a.b/"]) {
    const long = word.repeat(Math.ceil(8000 / word.length));
    assert.equal(hideInLog(long), long);
    assert.equal(hideInLog(`${long} accessToken=abcdefgh12345`), `${long} accessToken=(hidden)`);
  }
  // Milliseconds here; the limit leaves room for a busy machine.
  assert.ok(performance.now() - started < 5000);
});

test("a player's own email and address and the host's folders stay with the host", async () => {
  const core = await start();
  try {
    const { host } = core;
    const home = "192.168.1.60";
    const account = { username: "Reporter", password };
    const { id } = (await core.as(home)("POST", "/api/register", { ...account, email: "own.name@example.com" })).body;
    const login = await core.as(home)("POST", "/account/api/oauth/token", { grant_type: "password", ...account },
      { Authorization: `basic ${Buffer.from("ec684b8c687f479fadea3cb2ad83f5c6:secret").toString("base64")}` });
    assert.equal(login.status, 200);
    const report = "1700000000000_0a1b2c3d";
    fs.mkdirSync(path.join(core.dataDir, "reports", report), { recursive: true });
    fs.writeFileSync(path.join(core.dataDir, "reports", report, "report.json"),
      JSON.stringify({ id: report, accountId: id, displayName: "Reporter", email: "Reporter@core.com", subject: "x", body: "y", attachments: [] }));

    await host("POST", "/remote-admin", { on: true, password, role: "helper" });
    const friend = await core.signIn({ password });

    assert.equal((await host("GET", `/reports/${report}`)).body.email, "own.name@example.com");
    assert.equal((await friend("GET", `/reports/${report}`)).body.email, "Reporter@core.com");

    const found = async (as, search) => (await as("GET", `/accounts?search=${encodeURIComponent(search)}`)).body.map(({ displayName }) => displayName);
    assert.deepEqual(await found(host, "own.name@"), ["Reporter"]);
    assert.deepEqual(await found(friend, "own.name@"), []);
    assert.deepEqual(await found(friend, "report"), ["Reporter"]);

    const ban = (as) => as("POST", `/accounts/${id}/ban`, { type: "ip" });
    const [asked, told] = [await ban(host), await ban(friend)];
    assert.deepEqual([asked.status, told.status], [409, 409]);
    assert.match(asked.body.errorMessage, /^192\.168\.1\.60 is a private address/);
    assert.match(told.body.errorMessage, /^\(address\) is a private address/);

    // The shared password's last visitor is the host's to see.
    const seen = (await friend("GET", "/auth/me")).body;
    assert.deepEqual([seen.user.shared, seen.user.lastIp, seen.role.name], [true, "", "Helper"]);
    assert.equal((await host("GET", "/admin-users")).body.users[0].lastIp, visitor);

    const profiles = path.join(core.dataDir, "accounts", id, "profiles");
    fs.mkdirSync(profiles, { recursive: true });
    fs.writeFileSync(path.join(profiles, "profile0.json"), "{");
    const damaged = async (as) => (await as("GET", "/accounts")).body.find((entry) => entry.id === id).damaged;
    assert.ok((await damaged(host)).includes(core.dataDir));
    assert.equal(hideFromRole({ damaged: String.raw`C:\Some One\data\x.json is damaged` }).damaged, "(folder) is damaged");
    if (process.platform === "win32") assert.match(await damaged(friend), /^\(folder\) is damaged/);
  } finally {
    core.close();
  }
});

test("a PlayStation's browser gets the same panel, which says so when it can't run there", async () => {
  const core = await start();
  try {
    await core.host("POST", "/remote-admin", { on: true, password });
    const ps4 = { "User-Agent": "Mozilla/5.0 (PlayStation 4 14.00) AppleWebKit/605.1.15 (KHTML, like Gecko)" };
    const sent = await core.as(visitor)("GET", "/admin", undefined, ps4);
    assert.equal(sent.status, 200);
    assert.equal(sent.body, (await core.as(visitor)("GET", "/admin")).body);
    assert.equal((await core.as(visitor)("GET", "/admin/console", undefined, ps4)).headers.location, "/admin", "older apps ask for this");
    const [check, panel] = [...sent.body.matchAll(/<script(?: id="old-browser")?>([\s\S]*?)<\/script>/g)].map(([, code]) => code);
    assert.ok(check.includes("corePanelStarted") && panel.includes("window.corePanelStarted = true"));
    const code = check.replace(/\/\/.*$/gm, "").replace(/"(?:[^"\\\n]|\\.)*"/g, "\"\"");
    for (const [name, pattern] of [["=>", /=>/], ["let or const", /\b(let|const)\s/], ["a template", /`/], ["?.", /\?\.[a-z(]/i], ["??", /\?\?/], ["async", /\basync\b/]]) assert.ok(!pattern.test(code), name);
  } finally {
    core.close();
  }
});

test("a restart signs nobody out, and the file on disk signs nobody in", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-sessions-"));
  try {
    const store = createAdminAuthStore(folder);
    await store.addUser({ username: "sam", password });
    const signIn = async () => store.issueSession((await store.verifyCredentials("sam", password, visitor)).user, visitor).token;
    const token = await signIn();
    const other = await signIn();
    const file = path.join(folder, "admin-sessions.json");
    assert.ok(!fs.readFileSync(file, "utf8").includes(token));

    const again = createAdminAuthStore(folder);
    assert.equal(again.validateSession(token, visitor)?.user.username, "sam");
    const [saved] = JSON.parse(fs.readFileSync(file, "utf8")).sessions[0];
    assert.equal(again.validateSession(saved, visitor), null, "what is saved is not the sign-in itself");
    again.revokeSession(other);
    assert.equal(createAdminAuthStore(folder).validateSession(other, visitor), null, "signed out stays signed out");

    const old = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ sessions: old.sessions.map(([key, session]) => [key, { ...session, expiresAt: Date.now() - 1 }]) }));
    assert.equal(createAdminAuthStore(folder).validateSession(token, visitor), null, "too old");
    fs.writeFileSync(file, "{");
    assert.equal(createAdminAuthStore(folder).validateSession(token, visitor), null);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("the servers' logs: sent by this PC alone, read by a role without addresses, ids and tokens", async () => {
  const backend = await start();
  try {
    await backend.host("POST", "/remote-admin", { on: true, password, role: "viewer" });
    const viewer = await backend.signIn({ password });
    const secret = "Zm9vYmFyMTIzNDU2Nzg5MGFiY2RlZkdISUpLTE1OT1BRUlM=";
    const line = `[01:02:03.004] [Info] Join from 203.0.113.9 EncryptionToken=${secret} id 0123456789abcdef0123456789abcdef C:\\Users\\Sam\\game.exe ${secret}`;
    const servers = [{ id: 2, name: "Server 2", reset: true, lines: ["second"] }, { id: 1, name: "Server 1", reset: true, lines: ["Server ready", line] }];

    const sent = await backend.host("POST", "/server-logs", { servers });
    assert.equal(sent.status, 200);
    assert.ok(sent.body.startedAt);
    assert.equal((await viewer("POST", "/server-logs", { servers })).status, 403);
    assert.equal((await backend.as(visitor)("GET", "/server-logs")).status, 401);

    assert.deepEqual((await viewer("GET", "/server-logs")).body.map(({ id, name }) => [id, name]), [[1, "Server 1"], [2, "Server 2"]]);
    const own = (await backend.host("GET", "/server-logs/1")).body;
    assert.deepEqual(own.map(({ text }) => text), ["Server ready", line]);
    const read = (await viewer("GET", "/server-logs/1")).body;
    assert.equal(read[0].text, "Server ready");
    for (const hidden of ["203.0.113.9", secret, "0123456789abcdef", "Sam"]) assert.ok(!read[1].text.includes(hidden), `${hidden} in ${read[1].text}`);
    assert.ok(read[1].text.startsWith("[01:02:03.004] [Info] Join from"));

    // More lines follow; a restarted server's replace them. Only the last 2,000 stay, in one large answer from the launcher.
    await backend.host("POST", "/server-logs", { servers: [{ id: 1, name: "Server 1", lines: ["later"] }] });
    assert.deepEqual((await viewer("GET", `/server-logs/1?after=${own[1].seq}`)).body.map(({ text }) => text), ["later"]);
    const many = Array.from({ length: 2500 }, (_, index) => `line ${index} ${"x".repeat(200)}`);
    assert.equal((await backend.host("POST", "/server-logs", { servers: [{ id: 1, name: "Server 1", reset: true, lines: many }] })).status, 200);
    const kept = (await backend.host("GET", "/server-logs/1")).body;
    assert.deepEqual([kept.length, kept[0].text.slice(0, 8), kept.at(-1).text.slice(0, 9)], [2000, "line 500", "line 2499"]);

    for (const servers of [undefined, [{ id: 0, lines: [] }], [{ id: "1", lines: [] }], [{ id: 1, lines: "x" }], [{ id: 1, lines: [1] }], [null]]) {
      assert.equal((await backend.host("POST", "/server-logs", { servers })).status, 400, JSON.stringify(servers));
    }
    assert.equal((await backend.host("GET", "/server-logs/3")).status, 404);
  } finally {
    backend.close();
  }
});
