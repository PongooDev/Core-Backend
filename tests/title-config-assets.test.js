import { test } from "node:test";
import assert from "node:assert/strict";
import { send, startBackend, userLogin } from "./helpers.js";

const v1510 = "Fortnite/++Fortnite+Release-15.10-CL-15014719 Windows/10.0.19041.1.256.64bit";

const ask = (port, method, path, token, body) => send({
  host: "127.0.0.1", port, method, path,
  headers: { "User-Agent": v1510, ...(token ? { Authorization: `bearer ${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) }
}, body === undefined ? undefined : JSON.stringify(body));

test("14.60+'s title file config keeps V2 off, only for a login, and the file list doesn't name it", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "CoreTest");
    const path = "/fortnite/api/cloudstorage/system/config";
    const { status, body } = await ask(backend.port, "GET", path, token);
    assert.equal(status, 200);
    assert.ok(Number.isFinite(Date.parse(body.lastUpdated)));
    assert.deepEqual({ ...body, lastUpdated: null }, { lastUpdated: null, disableV2: true, isAuthenticated: true, enumerateFilesPath: "/api/cloudstorage/system", transports: {} });
    assert.equal((await ask(backend.port, "GET", path, token)).body.lastUpdated, body.lastUpdated);
    assert.equal((await ask(backend.port, "GET", path)).status, 401);

    const list = await ask(backend.port, "GET", "/fortnite/api/cloudstorage/system", token);
    assert.ok(list.body.length > 0 && list.body.every((file) => file.uniqueFilename !== "config"));
    const missing = await ask(backend.port, "GET", "/fortnite/api/cloudstorage/system/other", token);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.errorCode, "errors.com.epicgames.cloudstorage.file_not_found");
  } finally {
    backend.close();
  }
});

test("15.10's data asset directory: each asset type asked for has nothing new", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "CoreTest");
    const path = "/api/v1/assets/Fortnite/%2B%2BFortnite%2BRelease-15.10/14652045?appId=Fortnite";
    const answer = await ask(backend.port, "POST", path, token, { FortPlaylistAthena: 0 });
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { FortPlaylistAthena: { meta: { promotion: 0 }, assets: {} } });
    assert.deepEqual((await ask(backend.port, "POST", path, token, {})).body, {});
    assert.equal((await ask(backend.port, "POST", path, token, { "a/b": 0 })).status, 400);
    assert.equal((await ask(backend.port, "POST", path, undefined, { FortPlaylistAthena: 0 })).status, 401);
  } finally {
    backend.close();
  }
});
