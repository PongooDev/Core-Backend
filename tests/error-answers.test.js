import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { certUserAgent, post, send, startBackend, userLogin } from "./helpers.js";

// An unexpected error's answer is its status text; the whole error is for the backend's own log.
const assertPlain = (response, backend) => {
  const text = JSON.stringify(response.body);
  for (const word of [backend.dataDir, JSON.stringify(backend.dataDir).slice(1, -1), process.cwd(), JSON.stringify(process.cwd()).slice(1, -1), "node_modules", "node:", "file:", ".js", "Error: "])
    assert.ok(!text.includes(word), `${word} in ${text}`);
};

// NODE_ENV as a developer's PC has it, and what console.error is given: Express logs an error in a setImmediate of its own, which the
// answer can overtake.
async function withBackend(t, run) {
  const env = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  const logged = t.mock.method(console, "error", () => {});
  const backend = await startBackend();
  try {
    await run(backend, async () => {
      await setImmediate();
      return logged.mock.calls.flatMap((call) => call.arguments).filter((entry) => entry instanceof Error);
    });
  } finally {
    backend.close();
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
  }
}

test("a signed-in player's request that fails is answered with the status text, and logged whole", (t) => withBackend(t, async (backend, errors) => {
  const player = await userLogin(backend.port, "ErrorPlayer");
  const query = () => post(backend.port, `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=profile0&rvn=-1`, player.token, {});
  assert.equal((await query()).status, 200);
  const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
  fs.writeFileSync(file, "");
  const response = await query();
  assert.equal(response.status, 500);
  assertPlain(response, backend);
  assert.ok((await errors()).some((error) => error.message.includes(file) && error.stack.includes("    at ")));
}));

test("an unsigned request that fails is answered with the status text, and logged whole", (t) => withBackend(t, async (backend, errors) => {
  const register = (body) => send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/api/register",
    headers: { "User-Agent": certUserAgent, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, body);
  const malformed = await register("{");
  assert.equal(malformed.status, 400);
  assertPlain(malformed, backend);
  assert.ok((await errors()).some((error) => error.stack.includes("    at ")));

  const refused = t.mock.method(fs, "renameSync", (from, to) => { throw new Error(`EPERM: operation not permitted, rename '${from}' -> '${to}'`); });
  const unsaved = await register(JSON.stringify({ username: "ErrorNewcomer", password: "a-good-password-1" }));
  refused.mock.restore();
  assert.equal(unsaved.status, 500);
  assertPlain(unsaved, backend);
}));
