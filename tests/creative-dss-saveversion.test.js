import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { islandFileOf, islandSaveVersion, maxLateSaves, readIslandInfo } from "../src/services/dss/dss.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// A save from an older SaveVersion than the island's file (8.20's 8 over 8.50's 10) is kept beside it, not over it
// (PongooDev/CoreV2#661): 8.20 to 8.40 can't read 8.50's VolumeInfoActorRecords.
const v820 = "5625478";
const v851 = "6165369";
const agentOf = (build, version) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;

// A tiny island file as the game writes one: FString "None", the int16 SaveVersion, 8 bytes, then a compressed block's tag.
function islandData(saveVersion, body) {
  const name = Buffer.from("None\0", "latin1");
  const header = Buffer.alloc(4 + name.length + 2 + 8);
  header.writeInt32LE(name.length, 0);
  name.copy(header, 4);
  header.writeInt16LE(saveVersion, 4 + name.length);
  header.writeInt32LE(1, 4 + name.length + 2);
  return Buffer.concat([header, Buffer.from([0xc1, 0x83, 0x2a, 0x9e, 0, 0, 0, 0]), Buffer.from(body)]);
}

async function islandOf(backend, name) {
  const player = await userLogin(backend.port, name);
  const server = await dedicatedServerToken(backend.port);
  const profile = await send({ host: "127.0.0.1", port: backend.port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=creative&rvn=-1`,
    headers: { "User-Agent": agentOf(v851, "8.51"), Authorization: `bearer ${player.token}`, "Content-Type": "application/json" } }, "{}");
  const [plotItemId] = Object.entries(profile.body.profileChanges[0].profile.items).find(([, item]) => item.templateId === "CreativePlot:temperate_medium");
  const url = `/api/dss/v1/creative/islands/personal/${player.accountId}/${plotItemId}.island`;
  const as = (build, version, method, path, body) => send({ host: "127.0.0.1", port: backend.port, method, path,
    headers: { "User-Agent": agentOf(build, version), Authorization: `bearer ${server}`, "Content-Type": "application/octet-stream" } }, body);
  const island = { owner: player.accountId, plotItemId };
  return { url, as, island, file: islandFileOf(backend.dataDir, island) };
}

test("an island file's SaveVersion", () => {
  assert.equal(islandSaveVersion(islandData(10, "x")), 10);
  assert.equal(islandSaveVersion(islandData(5, "x")), 5);
  assert.equal(islandSaveVersion(Buffer.from("island record")), null);
  assert.equal(islandSaveVersion(Buffer.alloc(0)), null);
});

test("an older SaveVersion's upload is kept beside a newer island; the same or a newer one replaces it", async () => {
  const backend = await startBackend();
  try {
    const { url, as, island, file } = await islandOf(backend, "SaveVersionOwner");
    const v10 = islandData(10, "the 8.51 island");
    assert.equal((await as(v851, "8.51", "POST", `${url}/checkout?pid=server-851&dl=true`)).status, 204);
    assert.equal((await as(v851, "8.51", "PUT", `${url}?autolock=false`, v10)).status, 204);
    assert.equal(readIslandInfo(backend.dataDir, island).build, v851);

    // 8.20 opens it, saves (v8), and checks in with another v8 record: answered as saves, the v10 island untouched.
    assert.equal((await as(v820, "8.20", "POST", `${url}/checkout?pid=server-820&dl=true`)).status, 200);
    assert.equal((await as(v820, "8.20", "PUT", `${url}?autolock=false`, islandData(8, "the 8.20 save"))).status, 204);
    assert.equal((await as(v820, "8.20", "POST", `${url}/checkin`, islandData(8, "the 8.20 check-in"))).status, 204);
    assert.deepEqual(fs.readFileSync(file), v10);
    assert.equal(fs.existsSync(`${file}.prev`), false, "no .prev written");
    const info = readIslandInfo(backend.dataDir, island);
    assert.equal(info.build, v851);
    assert.equal(info.lock, undefined, "checked in");
    assert.equal(fs.readFileSync(`${file}.v8`).subarray(-17).toString(), "the 8.20 check-in");
    const side = JSON.parse(fs.readFileSync(`${file}.v8.json`, "utf8"));
    assert.deepEqual([side.build, side.saveVersion, side.islandSaveVersion], [v820, 8, 10]);
    assert.match(String((await as(v851, "8.51", "GET", url)).body), /the 8\.51 island$/);

    // A file without a readable header is written as before.
    assert.equal((await as(v820, "8.20", "POST", `${url}/checkout?pid=server-820`)).status, 204);
    assert.equal((await as(v820, "8.20", "PUT", `${url}?autolock=false`, "not a record")).status, 204);
    assert.equal(fs.readFileSync(file).toString(), "not a record");
  } finally {
    backend.close();
  }
});

test("v8 over v8 and v8 then v10 save as before", async () => {
  const backend = await startBackend();
  try {
    const { url, as, island, file } = await islandOf(backend, "SaveVersionSame");
    assert.equal((await as(v820, "8.20", "POST", `${url}/checkout?pid=server-820`)).status, 204);
    assert.equal((await as(v820, "8.20", "PUT", `${url}?autolock=false`, islandData(8, "first"))).status, 204);
    assert.equal((await as(v820, "8.20", "PUT", `${url}?autolock=false`, islandData(8, "second"))).status, 204);
    assert.equal(fs.readFileSync(file).subarray(-6).toString(), "second");
    assert.equal(fs.readFileSync(`${file}.prev`).subarray(-5).toString(), "first");

    const v10 = islandData(10, "upgraded");
    assert.equal((await as(v851, "8.51", "POST", `${url}/checkout?pid=server-851`)).status, 204);
    assert.equal((await as(v851, "8.51", "POST", `${url}/checkin`, v10)).status, 204);
    assert.deepEqual(fs.readFileSync(file), v10);
    assert.equal(fs.readFileSync(`${file}.prev`).subarray(-6).toString(), "second");
    const info = readIslandInfo(backend.dataDir, island);
    assert.deepEqual([info.build, info.previousBuild, info.lock], [v851, v820, undefined]);
    assert.equal(fs.readdirSync(path.dirname(file)).some((name) => /\.v\d+$/.test(name)), false, "no side file");
  } finally {
    backend.close();
  }
});

// Two servers, or a late save, on one island: the build's X-Epic-CheckoutGuid says which checkout a save is of.
test("a save of an earlier checkout doesn't replace the island or end the current server's checkout; it is kept as a backup", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "LateSaveOwner");
    const server = await dedicatedServerToken(backend.port);
    const call = (method, path, body, guid, token = server) => send({ host: "127.0.0.1", port: backend.port, method, path,
      headers: { "User-Agent": agentOf(v851, "8.51"), Authorization: `bearer ${token}`, "Content-Type": "application/octet-stream",
        ...(guid === undefined ? {} : { "X-Epic-CheckoutGuid": guid }) } }, body);
    const profile = await call("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=creative&rvn=-1`, "{}", undefined, player.token);
    const [plotItemId] = Object.entries(JSON.parse(JSON.stringify(profile.body)).profileChanges[0].profile.items).find(([, item]) => item.templateId === "CreativePlot:temperate_medium");
    const url = `/api/dss/v1/creative/islands/personal/${player.accountId}/${plotItemId}.island`;
    const island = { owner: player.accountId, plotItemId };
    const stored = () => fs.readFileSync(islandFileOf(backend.dataDir, island)).toString();
    const folder = path.join(path.dirname(islandFileOf(backend.dataDir, island)), `${plotItemId}.backups`);
    const late = () => (fs.existsSync(folder) ? fs.readdirSync(folder) : []).filter((name) => name.endsWith(".island")).map((name) => fs.readFileSync(path.join(folder, name)).toString()).sort();
    const checkout = (pid, guid) => call("POST", `${url}/checkout?pid=${pid}&dl=true${guid ? `&checkoutGuid=${guid}` : ""}`);
    const one = "1".repeat(32);
    const two = "2".repeat(32);

    assert.equal((await checkout("server-one", one)).status, 204);
    assert.equal((await call("PUT", `${url}?autolock=false`, "one's save", one)).status, 204);
    // The player is on a second server now; the first one's saves and its checkin come late.
    assert.equal((await checkout("server-two", two)).body, "one's save");
    assert.equal((await call("PUT", `${url}?autolock=false`, "two's save", two)).status, 204);
    const refused = await call("PUT", `${url}?autolock=false`, "one's late save", one);
    assert.deepEqual([refused.status, refused.body.errorCode], [409, "errors.com.epicgames.dss.file_not_checked_out"]);
    assert.equal((await call("POST", `${url}/checkin`, "one's last save", one)).status, 409);
    assert.equal((await call("POST", `${url}/checkin`, "", one)).status, 409, "an unlock alone doesn't end two's checkout either");
    assert.equal(stored(), "two's save");
    assert.deepEqual(late(), ["one's last save"], "the newest of a checkout's late saves is kept");
    // The second server still has the island.
    assert.equal((await call("PUT", `${url}?autolock=false`, "two's next save", two)).status, 204);
    assert.equal((await call("POST", `${url}/checkin`, "two's last save", two)).status, 204);
    // Late after the checkin too; the same bytes as the island's aren't kept again.
    assert.equal((await call("PUT", `${url}?autolock=false`, "two's last save", two)).status, 409);
    assert.equal(stored(), "two's last save");
    assert.deepEqual(late(), ["one's last save"]);

    // The same server loading the island again: a save of its earlier load is late as well.
    const three = "3".repeat(32);
    assert.equal((await checkout("server-two", three)).status, 200);
    assert.equal((await call("POST", `${url}/checkin`, "the earlier load", two)).status, 409);
    assert.equal((await call("PUT", `${url}?autolock=false`, "three's save", three)).status, 204);
    for (const digit of ["4", "5", "6"]) assert.equal((await call("PUT", `${url}?autolock=false`, `late ${digit}`, digit.repeat(32))).status, 409);
    assert.equal(late().length, maxLateSaves);
    assert.equal(stored(), "three's save");

    // Without the header (7.00, an older Core), with an empty or malformed one, or a checkout that gave no id: as before.
    for (const [header, body] of [[undefined, "no header"], ["", "an empty header"], ["not-an-id", "a malformed header"]]) {
      assert.equal((await call("PUT", `${url}?autolock=false`, body, header)).status, 204, body);
      assert.equal(stored(), body);
    }
    assert.equal((await call("POST", `${url}/checkin`, "checked in without an id", "")).status, 204);
    assert.equal(stored(), "checked in without an id");
    assert.equal(late().length, maxLateSaves, "nothing of these is late");
    assert.equal((await checkout("server-old")).status, 200);
    assert.equal((await call("PUT", `${url}?autolock=false`, "an old checkout", three)).status, 204);
    assert.equal(stored(), "an old checkout");
  } finally {
    backend.close();
  }
});
