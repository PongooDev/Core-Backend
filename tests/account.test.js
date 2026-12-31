import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dedicatedServerClient } from "../src/accounts/clients.js";
import { createTokenStore } from "../src/accounts/tokens.js";
import { clientToken, dedicatedServerToken, del, get, post, startBackend, userLogin } from "./helpers.js";

test("account info has the id, displayName and lastLogin the client stores", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");

    const info = await get(backend.port, `/account/api/public/account/${accountId}`, token);
    assert.equal(info.status, 200);
    assert.equal(info.body.id, accountId);
    assert.equal(info.body.displayName, "CoreTest");
    assert.ok(Date.parse(info.body.lastLogin) <= Date.now());
    assert.equal(info.body.headless, false);
    assert.equal(info.body.email, "CoreTest@core.com");
    const other = await userLogin(backend.port, "Core Other");
    const otherInfo = await get(backend.port, `/account/api/public/account/${other.accountId}`, token);
    assert.equal(otherInfo.body.email, undefined);
    assert.equal((await get(backend.port, `/account/api/public/account/${other.accountId}`, other.token)).body.email, "CoreOther@core.com");

    const externalAuths = await get(backend.port, `/account/api/public/account/${accountId}/externalAuths`, token);
    assert.deepEqual(externalAuths.body, []);

    const missing = await get(backend.port, "/account/api/public/account/0123456789abcdef0123456789abcdef", token);
    assert.equal(missing.status, 404);
  } finally {
    backend.close();
  }
});

test("killing other sessions logs out older logins of the same account", async () => {
  const backend = await startBackend();
  try {
    const first = await userLogin(backend.port, "CoreTest");
    const second = await userLogin(backend.port, "CoreTest");
    const other = await userLogin(backend.port, "SomeoneElse");

    const kill = await del(backend.port, "/account/api/oauth/sessions/kill?killType=OTHERS_ACCOUNT_CLIENT_SERVICE", second.token);
    assert.equal(kill.status, 204);
    assert.equal(kill.body, null);

    const path = (id) => `/account/api/public/account/${id}`;
    assert.equal((await get(backend.port, path(first.accountId), first.token)).status, 401);
    assert.equal((await get(backend.port, path(second.accountId), second.token)).status, 200);
    assert.equal((await get(backend.port, path(other.accountId), other.token)).status, 200);
  } finally {
    backend.close();
  }
});

test("the game kills its own auth session on shutdown, and only that one", async () => {
  const backend = await startBackend();
  try {
    const first = await userLogin(backend.port, "CoreTest");
    const second = await userLogin(backend.port, "CoreTest");
    const other = await userLogin(backend.port, "SomeoneElse");

    const kill = await del(backend.port, `/account/api/oauth/sessions/kill/${first.token}`, first.token);
    assert.equal(kill.status, 204);
    assert.equal(kill.body, null);
    assert.equal((await get(backend.port, "/account/api/oauth/verify", first.token)).status, 401);
    assert.equal((await get(backend.port, "/account/api/oauth/verify", second.token)).status, 200);

    // Another account's session isn't the caller's to end.
    const refused = await del(backend.port, `/account/api/oauth/sessions/kill/${other.token}`, second.token);
    assert.equal(refused.status, 404);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.account.auth_token.unknown_oauth_session");
    assert.equal((await get(backend.port, "/account/api/oauth/verify", other.token)).status, 200);
  } finally {
    backend.close();
  }
});

test("a gameserver's login leaves the other servers on its account logged in (CoreV2 #280)", async () => {
  const backend = await startBackend();
  try {
    const first = await userLogin(backend.port, "Server1");
    const second = await userLogin(backend.port, "Server1");
    assert.equal(first.accountId, second.accountId);

    assert.equal((await del(backend.port, "/account/api/oauth/sessions/kill?killType=OTHERS_ACCOUNT_CLIENT_SERVICE", second.token)).status, 204);
    assert.equal((await get(backend.port, "/account/api/oauth/verify", first.token)).status, 200);
    assert.equal((await get(backend.port, "/account/api/oauth/verify", second.token)).status, 200);
  } finally {
    backend.close();
  }
});

test("a token without an account ends no session but its own", async () => {
  const backend = await startBackend();
  try {
    const own = await clientToken(backend.port);
    const others = [await clientToken(backend.port), await dedicatedServerToken(backend.port), (await userLogin(backend.port, "CoreTest")).token];
    const verify = async (token) => (await get(backend.port, "/account/api/oauth/verify", token)).status;

    for (const killType of ["OTHERS", "OTHERS_ACCOUNT_CLIENT", "OTHERS_ACCOUNT_CLIENT_SERVICE", "ALL_ACCOUNT_CLIENT"]) {
      assert.equal(await verify(own), 200);
      assert.equal((await del(backend.port, `/account/api/oauth/sessions/kill?killType=${killType}`, own)).status, 204);
      for (const token of others) assert.equal(await verify(token), 200, killType);
    }
    assert.equal(await verify(own), 401);
  } finally {
    backend.close();
  }
});

test("the newest tokens without an account are kept, and every gameserver's and player's", () => {
  const tokens = createTokenStore(null, { maxClients: 3 });
  const kept = [tokens.issueClient(dedicatedServerClient.id), tokens.issueUser("game", { id: "a" }, "password")];
  const games = Array.from({ length: 5 }, () => tokens.issueClient("game"));
  assert.deepEqual(games.map(({ access_token }) => Boolean(tokens.find(access_token))), [false, false, true, true, true]);
  for (const { access_token } of kept) assert.ok(tokens.find(access_token));
});

test("an account's oldest logins go past their number, never one in use, a gameserver's or another account's", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-tokens-"));
  try {
    let tokens = createTokenStore(dataDir, { maxPerAccount: 3 });
    const player = { id: "a" };
    const stays = [tokens.issueUser(dedicatedServerClient.id, player, "password"), tokens.issueUser("game", { id: "b" }, "password")];
    const playing = tokens.issueUser("game", player, "password");
    assert.ok(tokens.find(playing.access_token));
    const logins = Array.from({ length: 5 }, () => tokens.issueUser("game", player, "password"));
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, "tokens.json"), "utf8"));
    const expected = [...stays, playing, ...logins.slice(3)];
    assert.deepEqual(saved.access.map(({ token }) => token), expected.map(({ access_token }) => access_token));
    assert.deepEqual(saved.refresh.map(({ token }) => token), expected.map(({ refresh_token }) => refresh_token));
    // After a restart none of the saved ones is known to be unused.
    tokens = createTokenStore(dataDir, { maxPerAccount: 3 });
    tokens.issueUser("game", player, "password");
    for (const { access_token, refresh_token } of expected) {
      assert.ok(tokens.find(access_token));
      assert.ok(tokens.useRefreshToken(refresh_token));
    }
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("two-factor authentication counts as enabled everywhere (#310)", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");
    const info = await get(backend.port, `/account/api/public/account/${accountId}`, token);
    assert.equal(info.body.tfaEnabled, true);
    const profile = async (profileId) => (await post(backend.port, `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=${profileId}&rvn=-1`, token, {}))
      .body.profileChanges[0].profile.stats.attributes;
    assert.equal((await profile("profile0")).mfa_enabled, true);
    assert.equal((await profile("athena")).mfa_reward_claimed, true);
  } finally {
    backend.close();
  }
});

test("the account service answers a match's bots, which the gameserver reports, and only those", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");
    const server = await dedicatedServerToken(backend.port);
    const bot = { id: "0123456789ABCDEF0123456789abcdef", displayName: "BotOne" };
    const other = { id: "CoreBot2BotTwo", displayName: "BotTwo" };
    const path = (...ids) => `/account/api/public/account?${ids.map((id) => `accountId=${id}`).join("&")}`;

    assert.equal((await post(backend.port, "/core/api/bots/accounts", token, { bots: [bot] })).status, 403);
    assert.equal((await post(backend.port, "/core/api/bots/accounts", server, { bots: [{ id: bot.id }] })).status, 400);
    assert.deepEqual((await get(backend.port, path(bot.id), token)).body, []);

    // Asked for before the report is here: answered once it is.
    const early = get(backend.port, path(bot.id.toLowerCase(), accountId), token);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal((await post(backend.port, "/core/api/bots/accounts", server, { bots: [bot, other] })).status, 204);
    assert.deepEqual((await early).body.map(({ displayName }) => displayName), ["BotOne", "CoreTest"]);
    assert.deepEqual((await get(backend.port, path(other.id), token)).body.map(({ id, displayName }) => ({ id, displayName })), [other]);

    // It is no account: nobody finds it by name.
    assert.equal((await get(backend.port, "/account/api/public/account/displayName/BotOne", token)).status, 404);
  } finally {
    backend.close();
  }
});
