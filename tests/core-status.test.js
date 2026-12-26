import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildVersions } from "../src/builds/detect.js";
import { coreCommit, coreVersion } from "../src/version.js";
import { send, startBackend } from "./helpers.js";

// Core's own line (/core/api/status): the one route other PCs get without a login, which the launcher reads before it starts
// the game ("Join a friend") and shows on Home. It names the version (Core-Launcher #8) and the commit, so two backends of
// one version can be told apart: Core-Backend #488's level-0 screenshot came from a backend 28 minutes behind the fix its
// issue already had.
test("Core's status names the running version and commit, without a login", async () => {
  const backend = await startBackend();
  try {
    const status = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/core/api/status" });
    assert.equal(status.status, 200);
    assert.equal(status.body.name, "Core-Backend");
    assert.equal(status.body.version, coreVersion);
    assert.match(coreVersion ?? "", /^\d+\.\d+\.\d+$/);
    assert.equal(status.body.commit, coreCommit);
    // The newest build it knows, for the launcher's "older than the build" line.
    assert.equal(status.body.newestBuild, Math.max(...Object.keys(buildVersions).map(Number)));
    assert.ok(status.body.newestBuild >= 14643651);
    // This checkout is a git one (the tests run in it): the commit is the seven hex digits the panel shows.
    if (fs.existsSync(path.join(process.cwd(), ".git"))) assert.match(status.body.commit ?? "", /^[0-9a-f]{7}$/);
  } finally {
    backend.close();
  }
});
