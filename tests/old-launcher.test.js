// Core's launchers from before 2.0 are told to update when a player signs in (src/accounts/launchers.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dedicatedServerClient } from "../src/accounts/clients.js";
import { minimumLauncher, oldLauncherText } from "../src/accounts/launchers.js";
import { certClient, get, post, requestToken, send, startBackend } from "./helpers.js";

const machine = crypto.createHash("sha256").update("CoreLauncher-HWID:machine-a").digest("hex");
const launcherClient = `${dedicatedServerClient.id}:${dedicatedServerClient.secret}`;

// BackendAuthClient.SignInAsync's request: 1.0.74 to 1.9.18 without a version, 2.0 with one.
function signIn(port, username, { version, hardware = machine, client = launcherClient, password = "test", grant } = {}) {
  const headers = { Authorization: `Basic ${Buffer.from(client).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" };
  if (hardware) headers["X-Core-Hardware-Id"] = hardware;
  if (version !== undefined) headers["X-Core-Launcher-Version"] = version;
  return send({ host: "127.0.0.1", port, method: "POST", path: "/account/api/oauth/token", headers }, new URLSearchParams(grant ?? { grant_type: "password", username, password }).toString());
}

async function withBackend(run) {
  const backend = await startBackend();
  try {
    await run(backend, backend.port);
  } finally {
    backend.close();
  }
}

test("a launcher from before 2.0 is refused with the text it shows, and makes no account", () => withBackend(async (backend, port) => {
  for (const version of [undefined, "0.1.0", "1.9.18", "1.10.0"]) {
    const refused = await signIn(port, "OldOne", { version });
    assert.equal(refused.status, 403, `version ${version}`);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.account.launcher_outdated");
    assert.equal(refused.body.errorMessage, oldLauncherText);
  }
  // 1.9.18 puts its own text in the place of one with these words.
  assert.doesNotMatch(oldLauncherText, /dedicated server/i);
  assert.equal((await get(port, "/admin/api/accounts")).body.some(({ displayName }) => displayName === "OldOne"), false);
  // What an old launcher needs besides: the backend's status.
  assert.equal((await get(port, "/core/api/status?username=OldOne")).status, 200);
  assert.equal((await get(port, "/api/portal/status")).status, 200);
}));

test("2.0 and later sign in, and so does everything that may not be an old launcher", () => withBackend(async (backend, port) => {
  for (const version of [minimumLauncher, "2.0.1", "2.10.0", "3.0.0", "v2.0.0", "unknown"]) assert.equal((await signIn(port, "Player", { version })).status, 200, `version ${version}`);
  assert.equal((await signIn(port, "Player", { hardware: null })).status, 200, "up to 1.0.73, or a PC without a MachineGuid");
  assert.equal((await signIn(port, "Player", { hardware: "not a machine id" })).status, 200);
  assert.equal((await signIn(port, "Player", { client: `${certClient}:secret` })).status, 200, "another client's id");
  assert.equal((await requestToken(port, { grant_type: "password", username: "Player", password: "test" })).status, 200, "the game");
  assert.equal((await signIn(port, "CoreServer1")).status, 200, "a gameserver's account");
  assert.equal((await signIn(port, "", { grant: { grant_type: "client_credentials" } })).status, 200, "the DedicatedServer client's token");
}));

test("a player in a game keeps their tokens and refreshes them while the launcher is refused", () => withBackend(async (backend, port) => {
  const game = (await requestToken(port, { grant_type: "password", username: "InGame", password: "test" })).body;
  assert.equal((await signIn(port, "InGame")).status, 403);
  assert.equal((await get(port, "/account/api/oauth/verify", game.access_token)).status, 200);
  assert.equal((await signIn(port, "", { grant: { grant_type: "refresh_token", refresh_token: game.refresh_token } })).status, 200);
}));

test("a refused launcher never counts as a wrong password", () => withBackend(async (backend, port) => {
  for (let i = 0; i < 15; i += 1) assert.equal((await signIn(port, "Patient", { password: "wrong password" })).status, 403);
  assert.equal((await signIn(port, "Patient", { version: minimumLauncher })).status, 200);
}));

test("the host can switch it off", () => withBackend(async (backend, port) => {
  assert.equal((await get(port, "/admin/api/settings")).body.requireNewLauncher, true);
  await post(port, "/admin/api/settings", undefined, { requireNewLauncher: false });
  assert.equal((await signIn(port, "OldOne")).status, 200);
  await post(port, "/admin/api/settings", undefined, { requireNewLauncher: true });
  assert.equal((await signIn(port, "OldOne")).status, 403);
}));
