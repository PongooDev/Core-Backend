import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { maxSaveBytes, maxSaves, playerSaveFolder, withUpdate } from "../src/services/inventory/player.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// The player inventories 16.10's Save Point device writes (services/inventory/player.js).
const userAgent = "Fortnite/++Fortnite+Release-16.10-CL-15913292 Windows/10.0.19041.1.256.64bit";
const island = "1234-5678-9012";
const nameOf = (project, kind = "app/live") => `/vk/project/${project}/${kind}`;
const inventoryError = (name) => `errors.com.epicgames.ogf.sidecar.inventory.${name}`;

const request = (port, token, method, accountId, name, end = "", body, machine = "one") => {
  const text = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
  return send({ host: "127.0.0.1", port, method, path: `/api/inventory/v2/player/${accountId}/${encodeURIComponent(name)}${end}`,
    headers: { "User-Agent": userAgent, "X-Epic-MachineID": machine, "X-Epic-ProcessID": "1", ...(token ? { Authorization: `bearer ${token}` } : {}),
      ...(text === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }) } }, text);
};

async function withBackend(run) {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Saver1610");
    const other = await userLogin(backend.port, "Other1610");
    const server = await dedicatedServerToken(backend.port);
    await run({ backend, player, other, server });
  } finally {
    backend.close();
  }
}

test("a player's Creative save is kept per account and island, by the gameserver alone", () => withBackend(async ({ backend, player, other, server }) => {
  const call = (method, accountId, name, end, body, machine) => request(backend.port, server, method, accountId, name, end, body, machine);
  const name = nameOf(island);
  const first = await call("POST", player.accountId, name, "/lock");
  assert.deepEqual([first.status, first.body], [200, { inventoryName: name, playerId: player.accountId, contents: {} }]);
  const payload = { items: [1, 2] };
  assert.equal((await call("POST", player.accountId, name, "/update", { updates: { "/features/creative/payload": payload, "/features/creative/version": 1 } })).status, 200);
  const saved = { "/features/creative/payload": payload, "/features/creative/version": 1 };
  assert.deepEqual((await call("GET", player.accountId, name)).body, { inventoryName: name, playerId: player.accountId, contents: saved });
  // Another player, another island and the same one's test games have saves of their own.
  for (const [accountId, project] of [[other.accountId, name], [player.accountId, nameOf("2222-2222-2222")], [player.accountId, nameOf(island, "app/playtest")], [player.accountId, nameOf(island, "system")]]) {
    assert.deepEqual((await call("GET", accountId, project)).body.contents, {});
  }
  // No client reads or writes one, its own or another's.
  for (const token of [player.token, other.token]) {
    assert.equal((await request(backend.port, token, "GET", player.accountId, name)).status, 403);
    assert.equal((await request(backend.port, token, "POST", player.accountId, name, "/lock")).status, 403);
    assert.equal((await request(backend.port, token, "POST", player.accountId, name, "/update", { updates: { "/features": {} } })).status, 403);
    assert.equal((await request(backend.port, token, "DELETE", player.accountId, name, "/lock")).status, 403);
  }
  assert.equal((await request(backend.port, null, "GET", player.accountId, name)).status, 401);
  assert.deepEqual((await call("GET", player.accountId, name)).body.contents, saved);
  // null takes a path out.
  assert.equal((await call("POST", player.accountId, name, "/update", { updates: { "/features/creative/payload": null } })).status, 200);
  assert.deepEqual((await call("GET", player.accountId, name)).body.contents, { "/features/creative/version": 1 });
}));

test("the last server to lock a save has it", () => withBackend(async ({ backend, player, server }) => {
  const call = (method, end, body, machine) => request(backend.port, server, method, player.accountId, nameOf(island), end, body, machine);
  await call("POST", "/lock", undefined, "one");
  await call("POST", "/lock", undefined, "two");
  const late = await call("POST", "/update", { updates: { "/a": 1 } }, "one");
  assert.deepEqual([late.status, late.body.errorCode], [409, inventoryError("invalid_state")]);
  assert.equal((await call("DELETE", "/lock", undefined, "one")).status, 204);
  assert.equal((await call("POST", "/update", { updates: { "/a": 1 } }, "one")).status, 409, "another server's checkin doesn't end the lock");
  assert.equal((await call("POST", "/update", { updates: { "/a": 2 } }, "two")).status, 200);
  assert.equal((await call("DELETE", "/lock", undefined, "two")).status, 204);
  assert.deepEqual((await call("GET", "")).body.contents, { "/a": 2 });
}));

test("a save's name, body and size are checked, and a damaged one starts over", () => withBackend(async ({ backend, player, server }) => {
  const call = (method, accountId, name, end, body) => request(backend.port, server, method, accountId, name, end, body);
  const name = nameOf(island);
  for (const wrong of ["/vk/project/../system", "/vk/project/a/other", "/vk/project//system", "/vk/project/a.b/system", "/stash", `/vk/project/${"a".repeat(65)}/system`]) {
    assert.equal((await call("GET", player.accountId, wrong)).status, 400, wrong);
  }
  assert.equal((await call("GET", "..", name)).status >= 400, true);
  const unknown = await call("POST", "0".repeat(32), name, "/lock");
  assert.deepEqual([unknown.status, unknown.body.errorCode], [404, inventoryError("player_not_found")]);
  for (const body of [{}, { updates: [] }, { updates: { "/": 1 } }, { updates: { "/__proto__/x": 1 } }, { updates: { [`/${"a/".repeat(17)}`]: 1 } }]) {
    assert.equal((await call("POST", player.accountId, name, "/update", body)).status, 400, JSON.stringify(body));
  }
  // More than express.json's own 100 KB is taken, up to the limit, over several updates too.
  const half = "x".repeat(maxSaveBytes / 2);
  assert.equal((await call("POST", player.accountId, name, "/update", { updates: { "/a": half } })).status, 200);
  assert.equal((await call("POST", player.accountId, name, "/update", { updates: { "/b": half } })).status, 413);
  assert.equal((await call("POST", player.accountId, name, "/update", { updates: { "/a": half + half } })).status, 413);
  assert.deepEqual((await call("GET", player.accountId, name)).body.contents, { "/a": half });

  const folder = playerSaveFolder(backend.dataDir, player.accountId);
  const file = path.join(folder, `${island}.app-live.json`);
  fs.writeFileSync(file, "{\"contents\":");
  assert.deepEqual((await call("POST", player.accountId, name, "/lock")).body.contents, {});
  // Past maxSaves the one unused the longest goes.
  for (let index = 0; index < maxSaves; index++) {
    fs.writeFileSync(path.join(folder, `p${index}.system.json`), "{}");
    fs.utimesSync(path.join(folder, `p${index}.system.json`), 1000 + index, 1000 + index);
  }
  assert.equal((await call("POST", player.accountId, name, "/update", { updates: { "/a": 1 } })).status, 200);
  assert.deepEqual([fs.existsSync(file), fs.existsSync(path.join(folder, "p0.system.json")), fs.existsSync(path.join(folder, "p1.system.json"))], [true, false, true]);
}));

test("an update replaces one path and what is under it, and leaves the rest and its source alone", () => {
  const contents = { "/features/a/version": 1, "/features/a/payload": {}, "/features/a/payload/savepoint": { x: 1 }, "/features/a/payload2": 2 };
  const before = structuredClone(contents);
  assert.deepEqual(withUpdate(contents, "/features/a/payload/savepoint", { x: 2 }), { ...before, "/features/a/payload/savepoint": { x: 2 } });
  assert.deepEqual(withUpdate(contents, "/features/a/payload", {}), { "/features/a/version": 1, "/features/a/payload": {}, "/features/a/payload2": 2 });
  assert.deepEqual(withUpdate(contents, "features/a", null), {});
  assert.deepEqual(contents, before);
  assert.equal(withUpdate(contents, "", 1), null);
  assert.equal(withUpdate(contents, "/__proto__/x", 1), null);
});
