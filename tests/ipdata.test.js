import { test } from "node:test";
import assert from "node:assert/strict";
import { post, startBackend } from "./helpers.js";

test("the IP data service clears a region-locked video's regionlockdata for the player (CoreV2 #1154)", async () => {
  const backend = await startBackend();
  try {
    // 12.41's Creative TV stream EDYpcqIZVYWRrzDf, its master.blurl's regionlockdata as the client posts it.
    const lock = { allow_on_error: false, type: "continent", limits: { EU: "Res=656" }, content_id: "EDYpcqIZVYWRrzDf" };
    const answer = await post(backend.port, "/region/check", undefined, lock);
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { resolved: true, allowed: true });

    const missing = await post(backend.port, "/region/check", undefined, { type: "continent" });
    assert.equal(missing.status, 400);
    assert.equal(missing.body.errorCode, "errors.com.epicgames.validation.validation_failed");
  } finally {
    backend.close();
  }
});
