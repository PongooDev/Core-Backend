import { test } from "node:test";
import assert from "node:assert/strict";
import { post, startBackend, userLogin } from "./helpers.js";

test("13.40's text filter answers a logged-in caller whether its text is toxic", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ToxicityPlayer");
    const path = "/toxicity/api/public/v1/filter/text";
    const answer = await post(backend.port, path, player.token, { text: "Welcome to my island" });
    assert.deepEqual([answer.status, answer.body], [200, { toxic: false }]);
    assert.equal((await post(backend.port, path, player.token, {})).status, 400);
    assert.equal((await post(backend.port, path, "", { text: "a" })).status, 401);
  } finally {
    backend.close();
  }
});
