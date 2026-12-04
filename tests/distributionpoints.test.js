import { test } from "node:test";
import assert from "node:assert/strict";
import { startBackend } from "./helpers.js";

test("the launcher service's distribution points are answered without a token", async () => {
  const backend = await startBackend();
  try {
    for (const path of ["/launcher/api/public/distributionpoints", "/launcher/api/public/distributionpoints/"]) {
      const response = await fetch(`http://127.0.0.1:${backend.port}${path}`);
      assert.equal(response.status, 200);
      const { distributions } = await response.json();
      assert.ok(distributions.length > 0 && distributions.every((url) => /^https:\/\/[a-z0-9.-]+\/$/.test(url)));
    }
  } finally {
    backend.close();
  }
});
