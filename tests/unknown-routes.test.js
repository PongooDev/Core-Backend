import { test } from "node:test";
import assert from "node:assert/strict";
import { certUserAgent, send, startBackend } from "./helpers.js";

test("unknown routes return an Epic not found error and are logged per build", async () => {
  const backend = await startBackend();

  try {
    const response = await send({
      host: "127.0.0.1",
      port: backend.port,
      method: "POST",
      path: "/account/api/unknown",
      headers: { "User-Agent": certUserAgent, "Content-Type": "application/x-www-form-urlencoded" }
    }, "username=Player&password=secret");

    assert.equal(response.status, 404);
    assert.equal(response.body.errorCode, "errors.com.epicgames.common.not_found");

    const [entry] = backend.unknownLog("3532353");
    assert.equal(entry.path, "/account/api/unknown");
    assert.equal(entry.body.username, "Player");
    assert.equal(entry.body.password, "<redacted>");
  } finally {
    backend.close();
  }
});

test("a browser on an unknown address gets a page, the game Epic's error, both a 404", async () => {
  const backend = await startBackend();
  try {
    const get = (headers) => fetch(`http://127.0.0.1:${backend.port}/no/such/page`, { headers });
    const page = await get({ accept: "text/html,application/xhtml+xml,*/*;q=0.8" });
    assert.equal(page.status, 404);
    assert.match(page.headers.get("content-type"), /^text\/html/);
    for (const headers of [{}, { accept: "*/*" }]) {
      const error = await get(headers);
      assert.equal(error.status, 404);
      assert.equal((await error.json()).errorCode, "errors.com.epicgames.common.not_found");
    }
  } finally {
    backend.close();
  }
});
