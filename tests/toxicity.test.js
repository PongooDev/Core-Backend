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

test("14.00's text filter answers several texts at once, one answer for each", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ToxicityBulkPlayer");
    const path = "/toxicity/api/public/v1/filter/text/bulk";
    const answer = await post(backend.port, path, player.token, { texts: ["My island", "Capture the flag for two teams", ""] });
    assert.deepEqual([answer.status, answer.body], [200, { isToxic: [false, false, false] }]);
    assert.deepEqual((await post(backend.port, path, player.token, { texts: [] })).body, { isToxic: [] });
    assert.equal((await post(backend.port, path, player.token, { texts: "a" })).status, 400);
    assert.equal((await post(backend.port, path, "", { texts: ["a"] })).status, 401);
  } finally {
    backend.close();
  }
});
