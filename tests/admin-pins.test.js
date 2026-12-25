import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { once } from "node:events";
import { createPinStore, maxPins, pinPages, pinValue } from "../src/admin/pins.js";
import { stateFiles } from "../src/backup/archive.js";
import { createServer } from "../src/server.js";
import { send, startBackend } from "./helpers.js";

const pin = (key, page = "settings", more = {}) => ({ page, key, title: key.replace(/^\w+:/, ""), ...more });
const request = (backend, method, route, body, cookie) => send({ agent: false, host: "127.0.0.1", port: backend.port, method, path: `/admin/api${route}`,
  headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) } }, body === undefined ? undefined : JSON.stringify(body));
const keys = (response) => response.body.pins.map((entry) => entry.key);
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "admin-pins-"));

test("pin store: keeps each owner's pins and their order in the data folder", () => {
  const dir = tempDir();
  try {
    const store = createPinStore(dir);
    assert.deepEqual(store.list("local"), []);
    for (const key of ["card:Cheats", "card:Item Images", "card:Voice"]) store.add("local", pinValue(pin(key)));
    store.add("someone", pinValue(pin("event:cube", "events")));
    // Pinned again: still once, in its place.
    assert.equal(store.add("local", pinValue(pin("card:Cheats", "settings", { inline: false }))).length, 3);
    assert.equal(store.list("local")[0].inline, false);
    // A pin the new order doesn't name stays, last.
    store.order("local", ["settings/card:Voice", "settings/card:Cheats", "settings/gone"]);

    const reopened = createPinStore(dir);
    assert.deepEqual(reopened.list("local").map((entry) => entry.key), ["card:Voice", "card:Cheats", "card:Item Images"]);
    assert.deepEqual(reopened.list("someone").map((entry) => entry.id), ["events/event:cube"]);
    reopened.remove("local", ["settings/card:Cheats"]);
    reopened.forget("someone");
    const last = createPinStore(dir);
    assert.deepEqual(last.list("local").map((entry) => entry.key), ["card:Voice", "card:Item Images"]);
    assert.deepEqual(last.list("someone"), []);
    assert.ok(stateFiles.includes("admin-pins.json"), "a backup holds the pins");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("pin store: a damaged file or entry is left out, and the number of pins is limited", () => {
  const dir = tempDir();
  try {
    const file = path.join(dir, "admin-pins.json");
    fs.writeFileSync(file, "{ not json");
    assert.deepEqual(createPinStore(dir).list("local"), []);
    fs.writeFileSync(file, JSON.stringify({ pins: { local: [pin("card:A"), { page: "nowhere", key: "x", title: "x" }, null, pin("card:A"), pin("card:B")], other: "text" } }));
    const store = createPinStore(dir);
    assert.deepEqual(store.list("local").map((entry) => entry.key), ["card:A", "card:B"]);
    assert.deepEqual(store.list("other"), []);
    for (let i = 2; i < maxPins; i++) assert.ok(store.add("local", pinValue(pin(`card:${i}`))));
    assert.equal(store.add("local", pinValue(pin("card:one more"))), null);
    assert.equal(store.list("local").length, maxPins);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("pin routes: pin, order and unpin on this PC, carried by the overview and kept over a restart", async () => {
  let backend = await startBackend();
  try {
    assert.deepEqual((await request(backend, "GET", "/pins")).body, { pins: [] });
    assert.deepEqual((await request(backend, "GET", "/overview")).body.pins, []);
    const added = await request(backend, "POST", "/pins", pin("card:Cheats", "settings", { tab: "General & Access" }));
    assert.equal(added.status, 200);
    assert.deepEqual(added.body.pins, [{ id: "settings/card:Cheats", page: "settings", key: "card:Cheats", title: "Cheats", tab: "General & Access", inline: true }]);
    await request(backend, "POST", "/pins", pin("event:cube", "events"));
    assert.deepEqual(keys(await request(backend, "POST", "/pins/order", { ids: ["events/event:cube", "settings/card:Cheats"] })), ["event:cube", "card:Cheats"]);

    for (const bad of [{}, pin("card:X", "players"), { page: "settings", key: "card:X" }, pin("", "settings", { title: "x" }), pin("x".repeat(301)), pin("card:X", "settings", { tab: 5 })]) {
      assert.equal((await request(backend, "POST", "/pins", bad)).status, 400, JSON.stringify(bad).slice(0, 80));
    }
    for (const route of ["/pins/remove", "/pins/order"]) for (const ids of [undefined, [], "x", [1]]) {
      assert.equal((await request(backend, "POST", route, { ids })).status, 400);
    }

    backend = await backend.restart();
    assert.deepEqual(keys(await request(backend, "GET", "/overview")), ["event:cube", "card:Cheats"]);
    assert.deepEqual(keys(await request(backend, "POST", "/pins/remove", { ids: ["events/event:cube"] })), ["card:Cheats"]);
  } finally {
    backend.close();
  }
});

test("pin routes: each admin credential has its own pins, and a pin opens nothing its owner may not change", async () => {
  const dataDir = tempDir();
  fs.writeFileSync(path.join(dataDir, "network.json"), JSON.stringify({ remoteAccess: true }));
  const from = { address: "127.0.0.1" };
  const server = await createServer({ dataDir, requestLog: false });
  server.prependListener("connection", (socket) => Object.defineProperty(socket, "remoteAddress", { get: () => from.address, configurable: true }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const backend = { port: server.address().port };
  // request opens a connection each time: a kept-alive one would keep the address it was read with.
  const as = (address, ...rest) => {
    from.address = address;
    return request(backend, ...rest);
  };
  try {
    const password = "TestPassword123";
    const users = {};
    for (const username of ["first", "second"]) users[username] = (await as("127.0.0.1", "POST", "/admin-users", { username, password })).body.user;
    await as("127.0.0.1", "POST", "/settings", { remoteAdmin: true });
    await as("127.0.0.1", "POST", "/pins", pin("card:Item Images"));

    const remote = "192.168.1.50";
    for (const [method, route] of [["GET", "/pins"], ["POST", "/pins"], ["POST", "/pins/remove"], ["POST", "/pins/order"]]) {
      assert.equal((await as(remote, method, route, method === "POST" ? {} : undefined)).status, 401, `${method} ${route} needs a sign-in`);
    }
    const signIn = async (username) => (await as(remote, "POST", "/auth/login", { username, password })).headers["set-cookie"][0].split(";")[0];
    const first = await signIn("first");
    const second = await signIn("second");
    assert.deepEqual(keys(await as(remote, "GET", "/pins", undefined, first)), []);
    await as(remote, "POST", "/pins", pin("card:Admin From Other Devices"), first);
    await as(remote, "POST", "/pins", pin("card:Cheats"), second);
    assert.deepEqual(keys(await as(remote, "GET", "/overview", undefined, first)), ["card:Admin From Other Devices"]);
    assert.deepEqual(keys(await as(remote, "GET", "/overview", undefined, second)), ["card:Cheats"]);
    assert.deepEqual(keys(await as("127.0.0.1", "GET", "/pins")), ["card:Item Images"]);
    // Pinned or not, that switch stays the backend's own PC's.
    assert.equal((await as(remote, "POST", "/settings", { remoteAdmin: false }, first)).status, 403);

    await as("127.0.0.1", "DELETE", `/admin-users/${users.second.id}`);
    const stored = JSON.parse(fs.readFileSync(path.join(dataDir, "admin-pins.json"), "utf8")).pins;
    assert.deepEqual(Object.keys(stored).sort(), [users.first.id, "local"].sort(), "a removed credential's pins go with it");
  } finally {
    server.closeAllConnections();
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("the panel's script parses and pins the pages the backend takes", () => {
  const html = fs.readFileSync(new URL("../src/admin/panel.html", import.meta.url), "utf8");
  const script = html.slice(html.indexOf("<script>") + "<script>".length, html.lastIndexOf("</script>"));
  assert.doesNotThrow(() => new vm.Script(script, { filename: "panel.html" }));
  assert.deepEqual(JSON.parse(script.match(/const pinPages = new Set\((\[.*?\])\)/)[1]), pinPages);
  // A page draws through viewOf, so the Dashboard can draw it for its pins without it taking over #view.
  for (const page of pinPages) assert.ok(script.includes(`viewOf("${page}").replaceChildren(`), page);
});

// A changed setting that isn't saved is never dropped without a word (#595): the script finds it by the Save button near the
// control, and a page saved as a whole by the button in its head has to say itself whether it was changed.
test("the panel asks before a page with unsaved changes is left", () => {
  const html = fs.readFileSync(new URL("../src/admin/panel.html", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.match(html, /addEventListener\("hashchange", async \(e\) => \{\n\s*if \(await settleEdits\(\)\) route\(\);/);
  const pages = html.split(/\n    (?:async )?function (?=show)/).slice(1);
  const wholePage = pages.filter((page) => /class: "view-head"(?:(?!class: "panel)[\s\S])*?btn\("Save/.test(page)).map((page) => page.match(/^\w+/)[0]);
  assert.deepEqual(wholePage, ["showMatchmaking", "showSeasonPass", "showBattlePass"]);
  for (const name of wholePage) assert.ok(pages.find((page) => page.startsWith(`${name}(`)).includes("trackForm("), name);
});
