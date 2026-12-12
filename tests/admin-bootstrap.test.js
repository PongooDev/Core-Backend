import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { createAdminAuthStore, ADMIN_COOKIE_NAME, parseCookies } from "../src/admin/auth.js";
import { bootstrapAdmin } from "../src/admin/bootstrap.js";
import { parseAdminHosts } from "../src/admin/local.js";
import { loadConfig } from "../src/config.js";
import { createServer } from "../src/server.js";
import { createSettingsStore } from "../src/settings/store.js";
import { send } from "./helpers.js";

// Core-Backend #500: the first admin credential from CORE_ADMIN_* at start-up, and adminHosts for other devices.

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "admin-bootstrap-"));
}

// Everything logged while fn runs (log.js writes each line through console.log).
async function captureLog(fn) {
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(" "));
  try {
    return { result: await fn(), lines };
  } finally {
    console.log = original;
  }
}

test("bootstrap: creates the first credential once and never overwrites it", async () => {
  const dir = tempDir();
  try {
    const adminAuth = createAdminAuthStore(dir);
    const settings = createSettingsStore(dir);
    const env = { CORE_ADMIN_USERNAME: "dockeradmin", CORE_ADMIN_PASSWORD: "FirstSecret123!" };
    const first = await captureLog(() => bootstrapAdmin({ adminAuth, settings, env }));
    assert.equal(first.result.created, true);
    assert.equal(adminAuth.listUsers().length, 1);
    assert.ok(first.lines.some((line) => line.includes("First-start admin credential 'dockeradmin' created")));
    assert.ok(first.lines.every((line) => !line.includes("FirstSecret123!")));
    // Same hashing as POST /admin/api/admin-users: a salted scrypt hash, never the password.
    const stored = fs.readFileSync(path.join(dir, "admin-users.json"), "utf8");
    assert.ok(!stored.includes("FirstSecret123!"));
    assert.equal((await adminAuth.verifyCredentials("dockeradmin", "FirstSecret123!", "127.0.0.1")).success, true);
    // Without CORE_REMOTE_ADMIN remote admin stays off.
    assert.equal(settings.get().remoteAdmin, false);

    // A later start with other values (a fresh store reads the saved file) changes nothing.
    const again = createAdminAuthStore(dir);
    const second = await captureLog(() => bootstrapAdmin({ adminAuth: again, settings,
      env: { CORE_ADMIN_USERNAME: "dockeradmin", CORE_ADMIN_PASSWORD: "SecondSecret456!", CORE_REMOTE_ADMIN: "true" } }));
    assert.equal(second.result.created, false);
    assert.match(second.result.reason, /already exists/);
    assert.ok(second.lines.some((line) => line.includes("First-start admin credential not created")));
    assert.ok(second.lines.every((line) => !line.includes("SecondSecret456!")));
    assert.equal(again.listUsers().length, 1);
    assert.equal((await again.verifyCredentials("dockeradmin", "FirstSecret123!", "127.0.0.1")).success, true);
    assert.equal((await again.verifyCredentials("dockeradmin", "SecondSecret456!", "127.0.0.1")).success, false);
    // CORE_REMOTE_ADMIN comes only with the first credential: the owner's setting stays as it was.
    assert.equal(settings.get().remoteAdmin, false);

    // Another name doesn't add a second credential either.
    const third = await bootstrapAdmin({ adminAuth: again, settings, env: { CORE_ADMIN_USERNAME: "other", CORE_ADMIN_PASSWORD: "OtherSecret789!" } });
    assert.equal(third.created, false);
    assert.equal(again.listUsers().length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("bootstrap: reads CORE_ADMIN_PASSWORD_FILE and switches remote admin on with the first credential", async () => {
  const dir = tempDir();
  try {
    const secret = path.join(dir, "core_admin_password");
    fs.writeFileSync(secret, "FileSecret123!\n");
    const adminAuth = createAdminAuthStore(dir);
    const settings = createSettingsStore(dir);
    const { result, lines } = await captureLog(() => bootstrapAdmin({ adminAuth, settings,
      env: { CORE_ADMIN_USERNAME: "secretadmin", CORE_ADMIN_PASSWORD_FILE: secret, CORE_REMOTE_ADMIN: "true" } }));
    assert.equal(result.created, true);
    assert.equal(result.remoteAdmin, true);
    assert.equal(settings.get().remoteAdmin, true);
    // The file's trailing newline isn't part of the password.
    assert.equal((await adminAuth.verifyCredentials("secretadmin", "FileSecret123!", "127.0.0.1")).success, true);
    assert.ok(lines.some((line) => line.includes("remote admin switched on")));
    assert.ok(lines.every((line) => !line.includes("FileSecret123!")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("bootstrap: refuses unclear or invalid input without logging the password", async () => {
  const dir = tempDir();
  try {
    const adminAuth = createAdminAuthStore(dir);
    const settings = createSettingsStore(dir);
    const cases = [
      [{}, null],
      [{ CORE_ADMIN_USERNAME: "admin" }, /isn't set/],
      [{ CORE_ADMIN_PASSWORD: "LonelySecret123!" }, /CORE_ADMIN_USERNAME isn't set/],
      [{ CORE_ADMIN_USERNAME: "admin", CORE_ADMIN_PASSWORD: "BothSecret123!", CORE_ADMIN_PASSWORD_FILE: path.join(dir, "x") }, /not both/],
      [{ CORE_ADMIN_USERNAME: "admin", CORE_ADMIN_PASSWORD_FILE: path.join(dir, "missing") }, /can't be read/],
      [{ CORE_ADMIN_USERNAME: "admin", CORE_ADMIN_PASSWORD: "short" }, /at least 8/],
      [{ CORE_ADMIN_USERNAME: "bad@name!", CORE_ADMIN_PASSWORD: "NameSecret123!" }, /letters, numbers/],
      [{ CORE_REMOTE_ADMIN: "true" }, /CORE_ADMIN_USERNAME isn't set/]
    ];
    for (const [env, reason] of cases) {
      const { result, lines } = await captureLog(() => bootstrapAdmin({ adminAuth, settings, env }));
      assert.equal(result.created, false, JSON.stringify(env));
      if (reason) assert.match(result.reason, reason);
      else assert.equal(lines.length, 0);
      for (const value of [env.CORE_ADMIN_PASSWORD].filter(Boolean)) assert.ok(lines.every((line) => !line.includes(value)));
    }
    assert.equal(adminAuth.hasUsers(), false);
    assert.equal(settings.get().remoteAdmin, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// A backend whose connections appear to come from backend.from.address (as admin-auth.test.js does it), with remote
// access on so other addresses reach the admin's gate.
async function startBackend(extra = {}) {
  const dataDir = extra.dataDir ?? tempDir();
  fs.writeFileSync(path.join(dataDir, "network.json"), JSON.stringify({ remoteAccess: true }));
  const from = { address: "127.0.0.1" };
  const server = await createServer({ dataDir, requestLog: false, emptyServerWaitMs: 0, earnScoreWaitMs: 0, ...extra });
  server.prependListener("connection", (socket) => {
    Object.defineProperty(socket, "remoteAddress", { get: () => from.address, configurable: true });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const request = (method, urlPath, { body, bearer, host = "127.0.0.1", cookie } = {}) => send({
    host: "127.0.0.1",
    port: server.address().port,
    method,
    path: urlPath,
    headers: {
      Host: host,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(cookie ? { Cookie: cookie } : {})
    }
  }, body !== undefined ? JSON.stringify(body) : undefined);
  return {
    dataDir,
    from,
    request,
    close(keep = false) {
      server.closeAllConnections();
      server.close();
      if (!keep) fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
}

test("bootstrap at start-up: another device can sign in straight away; a restart keeps the first credential", async () => {
  const env = { CORE_ADMIN_USERNAME: "dockeradmin", CORE_ADMIN_PASSWORD: "StartSecret123!", CORE_REMOTE_ADMIN: "true" };
  const first = await startBackend({ env });
  let second;
  try {
    first.from.address = "192.168.1.50";
    const login = await first.request("POST", "/admin/api/auth/login", { body: { username: "dockeradmin", password: "StartSecret123!" } });
    assert.equal(login.status, 200);
    assert.equal((await first.request("GET", "/admin/api/overview", { bearer: login.body.token })).status, 200);
    first.close(true);

    second = await startBackend({ dataDir: first.dataDir, env: { ...env, CORE_ADMIN_PASSWORD: "ChangedSecret456!" } });
    second.from.address = "192.168.1.50";
    assert.equal((await second.request("POST", "/admin/api/auth/login", { body: { username: "dockeradmin", password: "ChangedSecret456!" } })).status, 401);
    assert.equal((await second.request("POST", "/admin/api/auth/login", { body: { username: "dockeradmin", password: "StartSecret123!" } })).status, 200);
  } finally {
    if (second) second.close();
    else first.close();
  }
});

test("adminHosts: a listed name opens the panel from another device; loopback and the default are unchanged", async () => {
  const env = { CORE_ADMIN_USERNAME: "dockeradmin", CORE_ADMIN_PASSWORD: "HostSecret123!", CORE_REMOTE_ADMIN: "true" };
  const listed = await startBackend({ env, adminHosts: ["Core.Tail1234.ts.net"] });
  const plain = await startBackend({ env });
  try {
    for (const backend of [listed, plain]) backend.from.address = "192.168.1.50";
    const credentials = { username: "dockeradmin", password: "HostSecret123!" };

    // Another device, by the listed name (any case, a trailing dot): sign-in, then the panel with the session.
    const login = await listed.request("POST", "/admin/api/auth/login", { body: credentials, host: "core.tail1234.ts.net" });
    assert.equal(login.status, 200);
    const cookie = `${ADMIN_COOKIE_NAME}=${parseCookies([login.headers["set-cookie"]].flat()[0])[ADMIN_COOKIE_NAME]}`;
    assert.equal((await listed.request("GET", "/admin/api/overview", { cookie, host: "CORE.tail1234.ts.net" })).status, 200);
    assert.equal((await listed.request("GET", "/admin/api/overview", { cookie, host: "core.tail1234.ts.net." })).status, 200);
    // A name that isn't listed is still refused (DNS rebinding), and so is a listed one without a session.
    assert.equal((await listed.request("GET", "/admin/api/overview", { cookie, host: "evil.example" })).status, 403);
    assert.equal((await listed.request("GET", "/admin/api/overview", { host: "core.tail1234.ts.net" })).status, 401);
    // An IP address works as before.
    assert.equal((await listed.request("GET", "/admin/api/overview", { cookie, host: "192.168.1.10" })).status, 200);

    // Default (no adminHosts): the name is refused for another device, as before.
    assert.equal((await plain.request("POST", "/admin/api/auth/login", { body: credentials, host: "core.tail1234.ts.net" })).status, 403);

    // Loopback: a listed name doesn't make a connection this PC's (a reverse proxy here), and local names still work.
    listed.from.address = "127.0.0.1";
    assert.equal((await listed.request("GET", "/admin/api/overview", { host: "core.tail1234.ts.net" })).status, 403);
    assert.equal((await listed.request("GET", "/admin/api/overview", { host: "localhost" })).status, 200);
    plain.from.address = "127.0.0.1";
    assert.equal((await plain.request("GET", "/admin/api/overview", { host: "core.tail1234.ts.net" })).status, 403);
    assert.equal((await plain.request("GET", "/admin/api/overview")).status, 200);
  } finally {
    listed.close();
    plain.close();
  }
});

test("adminHosts: parsing, and CORE_ADMIN_HOSTS over the config file", () => {
  assert.deepEqual(parseAdminHosts(undefined), []);
  assert.deepEqual(parseAdminHosts(""), []);
  assert.deepEqual(parseAdminHosts(" NAS.local, core.tail1234.ts.net. ,nas.local"), ["nas.local", "core.tail1234.ts.net"]);
  assert.deepEqual(parseAdminHosts(["Admin.Example.org"]), ["admin.example.org"]);
  for (const bad of [["*"], ["*.example.org"], ["evil.example/x"], ["host:5595"], [42], { host: "x" }]) {
    assert.throws(() => parseAdminHosts(bad), /adminHosts/, JSON.stringify(bad));
  }

  const dir = tempDir();
  try {
    const file = path.join(dir, "config.json");
    fs.writeFileSync(file, JSON.stringify({ adminHosts: ["from-file.local"] }));
    assert.deepEqual(loadConfig(["--config", file], {}).adminHosts, ["from-file.local"]);
    assert.deepEqual(loadConfig(["--config", file], { CORE_ADMIN_HOSTS: "a.local,b.local" }).adminHosts, ["a.local", "b.local"]);
    assert.equal(loadConfig([], {}).adminHosts, undefined);
    assert.throws(() => loadConfig(["--config", file], { CORE_ADMIN_HOSTS: "*" }), /adminHosts/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
