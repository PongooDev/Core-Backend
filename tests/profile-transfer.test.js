import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { createTransferRequests, useMs, waitMs } from "../src/profiletransfer/requests.js";
import { inGame } from "../src/profiletransfer/account.js";
import { coreFields, coreFieldsLeft, maxDocumentBytes, profileFormatVersion, readDocument } from "../src/profiletransfer/format.js";
import { certUserAgent, clientToken, dedicatedServerToken, get, post, requestToken, startBackend, userLogin } from "./helpers.js";

// Moving a profile between two backends (profiletransfer/, services/core/profiletransfer.js, admin/profiletransfer.js).
const api = "/core/api/profile-transfer/v1";
const host = "/admin/api/profile-transfers";
const password = "Correct-Horse-9";
let friend;
let own;
before(async () => {
  friend = await startBackend({ requirePassword: true, profileTransferSeenMs: 0 });
  own = await startBackend({ profileTransferSeenMs: 0 });
});
after(() => {
  friend.close();
  own.close();
});

// A request of the launcher's: {status, body (parsed), raw}.
function call(port, method, url, { token, key, body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path: url, headers: { "User-Agent": certUserAgent, ...(token ? { Authorization: `bearer ${token}` } : {}),
      ...(key ? { "X-Core-Transfer-Key": key } : {}), ...(body !== undefined ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } : {}), ...headers } }, (res) => {
      const parts = [];
      res.on("data", (part) => parts.push(part));
      res.on("end", () => {
        const raw = Buffer.concat(parts);
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch { /* not JSON */ }
        resolve({ status: res.statusCode, body: parsed, raw });
      });
    });
    req.on("error", reject);
    req.end(body);
  });
}
const ask = (backend, player, kind) => call(backend.port, "POST", `${api}/requests`, { token: player.token, body: JSON.stringify({ kind }) });
const requestsOf = async (backend) => (await get(backend.port, host)).body.requests;
const allow = (backend, id, body = {}) => post(backend.port, `${host}/requests/${id}/allow`, undefined, body);
const account = (backend, player, ...parts) => path.join(backend.dataDir, "accounts", player.accountId, ...parts);
const stored = (backend, player, profileId) => JSON.parse(fs.readFileSync(account(backend, player, "profiles", `${profileId}.json`), "utf8"));
const query = async (backend, player, profileId) => (await post(backend.port,
  `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=${profileId}&rvn=-1`, player.token, {})).body.profileChanges[0].profile;
const grant = (backend, player, templateId, quantity) => post(backend.port, `/admin/api/accounts/${player.accountId}/grant`, undefined, { templateId, quantity });
const has = (profile, templateId) => Object.values(profile.items).some((item) => item.templateId.toLowerCase() === templateId.toLowerCase());
const vbucks = (profile) => Object.values(profile.items).filter((item) => /^currency:mtx/i.test(item.templateId)).reduce((sum, item) => sum + item.quantity, 0);
const login = async (backend, name, secret = password) => {
  const player = await userLogin(backend.port, name, secret);
  assert.ok(player.token, `${name} signs in`);
  return player;
};
const settingsSave = (changelist) => {
  const data = Buffer.alloc(40);
  data.writeUInt32LE(0xF057217E, 0);
  data.writeUInt32LE(changelist, 14);
  return data;
};
const hero = "Hero:hid_commando_007_r_t01";

async function withProgress(backend, name, { level, amount }) {
  const player = await login(backend, name);
  await query(backend, player, "profile0");
  await grant(backend, player, hero, 1);
  await post(backend.port, `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity: amount });
  await post(backend.port, `/admin/api/accounts/${player.accountId}/level`, undefined, { level });
  return player;
}

test("a profile is retrieved from a friend's backend after the host's yes, replaces the player's own, and the backup brings the old one back", async () => {
  const there = await withProgress(friend, "MoverThere", { level: 23, amount: 4321 });
  const here = await withProgress(own, "MoverHere", { level: 5, amount: 150 });
  // Things that stay behind, and things that come along.
  const profile0 = stored(friend, there, "profile0");
  const stranger = await login(friend, "SomeStranger");
  profile0.stats.attributes.gift_history = { num_sent: 1, sentTo: { [stranger.accountId]: "2020-01-01T00:00:00.000Z" } };
  profile0.stats.attributes.in_app_purchases = { receipts: ["EPIC:receipt-of-the-host"], fulfillmentCounts: { AABB: 1 } };
  profile0.items["gift-1"] = { templateId: "GiftBox:GB_GiftWrap1", quantity: 1, attributes: { fromAccountId: stranger.accountId, params: { userMessage: "hello there" }, lootList: [] } };
  profile0.items["code-1"] = { templateId: "CodeToken:founderfriendinvite", quantity: 1, attributes: {} };
  profile0.items["mine-1"] = { templateId: hero, quantity: 1, attributes: { level: 3, owner: there.accountId } };
  profile0.coreShopBuilds = { "athenacharacter:cid_028_athena_commando_f": "3724489" };
  fs.writeFileSync(account(friend, there, "profiles", "profile0.json"), JSON.stringify(profile0));
  fs.writeFileSync(account(friend, there, "stats.json"), JSON.stringify({ playlists: { 2: { placetop1: 7, kills: 90 } }, days: {}, seasons: {}, ingested: {}, mmr: { lastmodified: 5, adaptive: { rating: 1750, matches: 6 } }, matches: { m1: { at: "2020-01-01T00:00:00Z" } } }));
  fs.writeFileSync(account(friend, there, "arena.json"), JSON.stringify({ seasons: { 8: { hype: 300, division: 4, matches: ["secret-match"] } } }));
  fs.mkdirSync(account(friend, there, "cloudstorage"), { recursive: true });
  fs.writeFileSync(account(friend, there, "cloudstorage", "ClientSettings.Sav"), settingsSave(3724489));
  // Another platform's settings come along as PC's do (Core-Backend #607).
  fs.writeFileSync(account(friend, there, "cloudstorage", "ClientSettingsAndroid.Sav"), settingsSave(4834550));
  fs.mkdirSync(account(friend, there, "clientsettings"), { recursive: true });
  for (const name of ["3724489.Sav", "4834550-android.Sav"]) fs.writeFileSync(account(friend, there, "clientsettings", name), settingsSave(Number.parseInt(name, 10)));
  fs.writeFileSync(account(friend, there, "cloudstorage", "notes.txt"), "not a save");
  const before = stored(own, here, "profile0");

  const asked = await ask(friend, there, "retrieve");
  assert.equal(asked.status, 201);
  assert.equal(asked.body.code, null, "a checked password needs no code");
  const { id, key } = asked.body;
  const waiting = (await requestsOf(friend)).find((request) => request.id === id);
  assert.deepEqual([waiting.displayName, waiting.kind, waiting.state, waiting.needsCode], ["MoverThere", "retrieve", "waiting", false]);
  assert.doesNotMatch(JSON.stringify(waiting), new RegExp(key));

  // Nothing before the yes, and only to the asker.
  const profileUrl = `${api}/requests/${id}/profile`;
  assert.equal((await call(friend.port, "GET", profileUrl, { token: there.token, key })).body.errorCode, "errors.com.epicgames.core.profile_transfer.not_allowed_yet");
  assert.equal((await allow(friend, id)).status, 200);
  const other = await call(friend.port, "GET", profileUrl, { token: stranger.token, key });
  const wrongKey = await call(friend.port, "GET", profileUrl, { token: there.token, key: "guess" });
  const noSuch = await call(friend.port, "GET", `${api}/requests/${"0".repeat(32)}/profile`, { token: there.token, key });
  assert.deepEqual([other.status, wrongKey.status, noSuch.status], [404, 404, 404]);
  assert.deepEqual(other.body, noSuch.body, "a stranger learns nothing from the answer");
  assert.deepEqual(wrongKey.body, noSuch.body);
  assert.equal((await call(friend.port, "POST", profileUrl, { token: there.token, key, body: "{}" })).status, 409, "a yes to retrieve isn't one to import");

  const fetched = await call(friend.port, "GET", profileUrl, { token: there.token, key });
  assert.equal(fetched.status, 200);
  const text = fetched.raw.toString("utf8");
  for (const secret of [there.accountId, stranger.accountId, "receipt-of-the-host", "hello there", "founderfriendinvite", "secret-match", "MoverThere", "notes.txt", "@core.com", "salt"]) {
    assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), `${secret} stays behind`);
  }
  assert.equal((await call(friend.port, "GET", profileUrl, { token: there.token, key })).status, 409, "used once");
  assert.equal((await call(friend.port, "GET", `${api}/requests/${id}`, { token: there.token, key })).body.state, "done");

  const put = await call(own.port, "POST", `${api}/own/profile`, { token: here.token, body: fetched.raw });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.equal(put.body.summary.saveTheWorldLevel, 23);
  assert.equal(put.body.summary.vbucks, 4321);
  assert.deepEqual(put.body.dropped, { items: 0, codes: 0, settings: 0, files: 0 });
  const now = await query(own, here, "profile0");
  assert.equal(stored(own, here, "profile0").accountId, here.accountId);
  assert.equal(now.stats.attributes.level, 23);
  assert.equal(vbucks(now), 4321);
  assert.ok(has(now, hero));
  assert.equal(now.items["mine-1"].attributes.owner, here.accountId, "the id inside is the receiving account's");
  const replacedRvn = stored(own, here, "profile0").rvn;
  assert.ok(replacedRvn > before.rvn);
  const saved = stored(own, here, "profile0");
  assert.deepEqual(saved.stats.attributes.in_app_purchases, { receipts: [], fulfillmentCounts: { AABB: 1 } });
  assert.deepEqual(saved.coreShopBuilds, { "athenacharacter:cid_028_athena_commando_f": "3724489" });
  assert.equal((await get(own.port, `/admin/api/accounts/${here.accountId}`)).body.displayName, "MoverHere");
  assert.equal(JSON.parse(fs.readFileSync(account(own, here, "stats.json"), "utf8")).playlists[2].kills, 90);
  assert.deepEqual(JSON.parse(fs.readFileSync(account(own, here, "stats.json"), "utf8")).mmr, { lastmodified: 5, adaptive: { rating: 1750, matches: 6 } });
  assert.equal(JSON.parse(fs.readFileSync(account(own, here, "arena.json"), "utf8")).seasons[8].hype, 300);
  assert.deepEqual(fs.readdirSync(account(own, here, "cloudstorage")).sort(), ["ClientSettings.Sav", "ClientSettingsAndroid.Sav"]);
  assert.deepEqual(fs.readdirSync(account(own, here, "clientsettings")).sort(), ["3724489.Sav", "4834550-android.Sav"]);

  // One click puts the old one back, and that can be undone too.
  const { backups } = (await call(own.port, "GET", `${api}/own`, { token: here.token })).body;
  assert.equal(backups.length, 1);
  assert.equal(backups[0].summary.saveTheWorldLevel, 5);
  const restored = await call(own.port, "POST", `${api}/own/backups/${backups[0].id}/restore`, { token: here.token });
  assert.equal(restored.status, 200, JSON.stringify(restored.body));
  assert.equal(restored.body.summary.saveTheWorldLevel, 5);
  assert.equal(restored.body.backups.length, 2);
  const back = await query(own, here, "profile0");
  assert.equal(vbucks(back), 150);
  assert.ok(stored(own, here, "profile0").rvn > replacedRvn);
  assert.equal(fs.existsSync(account(own, here, "stats.json")), false);
  assert.equal(fs.existsSync(account(own, here, "cloudstorage", "ClientSettings.Sav")), false);
  for (const wrong of ["../../../settings", "20200101-000000-000"]) {
    assert.equal((await call(own.port, "POST", `${api}/own/backups/${encodeURIComponent(wrong)}/restore`, { token: here.token })).status, 404);
  }
});

test("a profile is imported into the account on a friend's backend after the host's yes, and the host can put the old one back", async () => {
  const here = await withProgress(own, "SenderHere", { level: 31, amount: 900 });
  const there = await withProgress(friend, "SenderThere", { level: 2, amount: 10 });
  const bystander = await withProgress(friend, "Bystander", { level: 9, amount: 77 });
  const document = (await call(own.port, "GET", `${api}/own/profile`, { token: here.token })).raw;
  const { id, key } = (await ask(friend, there, "import")).body;
  const url = `${api}/requests/${id}/profile`;
  assert.equal((await call(friend.port, "POST", url, { token: there.token, key, body: document })).status, 409, "not before the yes");
  await allow(friend, id);
  const untouched = fs.readFileSync(account(friend, bystander, "profiles", "profile0.json"), "utf8");
  const put = await call(friend.port, "POST", url, { token: there.token, key, body: document });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.equal(put.body.summary.saveTheWorldLevel, 31);
  assert.equal(vbucks(await query(friend, there, "profile0")), 900);
  assert.equal(fs.readFileSync(account(friend, bystander, "profiles", "profile0.json"), "utf8"), untouched, "nobody else's changed");
  assert.equal((await call(friend.port, "POST", url, { token: there.token, key, body: document })).status, 409, "used once");
  // The password there still signs in, and the other one doesn't.
  assert.ok((await userLogin(friend.port, "SenderThere", password)).token);
  assert.equal((await userLogin(friend.port, "SenderThere", "Another-Pass-1")).token, undefined);

  const [backup] = (await get(friend.port, `${host}/backups`)).body.backups.filter((entry) => entry.displayName === "SenderThere");
  assert.equal(backup.summary.saveTheWorldLevel, 2);
  const restore = `${host}/backups/${backup.accountId}/${backup.id}/restore`;
  assert.equal((await post(friend.port, restore, undefined, {})).status, 400);
  assert.equal((await post(friend.port, restore, undefined, { confirm: true })).status, 200);
  assert.equal(vbucks(await query(friend, there, "profile0")), 10);
});

test("the host refuses, the player withdraws, and an account that signs in with its name alone needs the code", async () => {
  const player = await login(friend, "Refused");
  const { id, key } = (await ask(friend, player, "retrieve")).body;
  assert.equal((await post(friend.port, `${host}/requests/${id}/refuse`, undefined, {})).status, 200);
  assert.equal((await call(friend.port, "GET", `${api}/requests/${id}`, { token: player.token, key })).body.state, "refused");
  assert.equal((await call(friend.port, "GET", `${api}/requests/${id}/profile`, { token: player.token, key })).status, 409);
  assert.equal((await allow(friend, id)).status, 409);
  assert.equal((await ask(friend, player, "retrieve")).body.errorCode, "errors.com.epicgames.core.profile_transfer.refused_recently");

  const second = await login(friend, "Withdraws");
  const withdrawn = (await ask(friend, second, "import")).body;
  assert.equal((await call(friend.port, "DELETE", `${api}/requests/${withdrawn.id}`, { token: second.token, key: withdrawn.key })).status, 204);
  assert.equal((await requestsOf(friend)).some((request) => request.id === withdrawn.id), false);

  // `own` doesn't require passwords: this sign-in shows only the name.
  const open = await login(own, "NoPassword", "whatever");
  await query(own, open, "profile0");
  const asked = (await ask(own, open, "retrieve")).body;
  assert.match(asked.code, /^\d{6}$/);
  const listed = (await requestsOf(own)).find((request) => request.id === asked.id);
  assert.equal(listed.needsCode, true);
  assert.doesNotMatch(JSON.stringify(listed), new RegExp(`"${asked.code}"`), "the host asks the player for it");
  assert.equal((await allow(own, asked.id)).status, 400);
  assert.equal((await allow(own, asked.id, { code: asked.code })).status, 200);
  const again = (await ask(own, open, "retrieve")).body;
  assert.equal((await call(own.port, "GET", `${api}/requests/${asked.id}/profile`, { token: open.token, key: asked.key })).status, 409, "a newer request ends the older one");
  for (let i = 0; i < 5; i++) assert.equal((await allow(own, again.id, { code: "nope" })).status, 400);
  assert.equal((await call(own.port, "GET", `${api}/requests/${again.id}`, { token: open.token, key: again.key })).body.state, "refused");
});

// Whether a request needs the code goes by the account's password, so a sign-in from before it was set has to be over.
test("a sign-in from before the account's password was set or changed can't ask", async () => {
  const oldSignIn = async (name, change) => {
    const before = await login(own, name, "whatever");
    const waiting = (await ask(own, before, "retrieve")).body;
    assert.match(waiting.code, /^\d{6}$/);
    assert.equal((await change(before)).status, 200);
    assert.equal((await ask(own, before, "retrieve")).status, 401);
    assert.equal((await call(own.port, "GET", `${api}/requests/${waiting.id}`, { token: before.token, key: waiting.key })).status, 401);
    assert.equal((await requestsOf(own)).find((request) => request.id === waiting.id)?.needsCode, true, "the older request still needs its code");
    const now = await login(own, name, password);
    assert.equal((await ask(own, now, "retrieve")).body.code, null, "the password was checked for this one");
    return now;
  };
  const player = await oldSignIn("SetByHost", ({ accountId }) => post(own.port, `/admin/api/accounts/${accountId}/password/reset`, undefined, { newPassword: password }));
  await oldSignIn("SetByLink", async ({ accountId }) => {
    const { body: link } = await post(own.port, `/admin/api/accounts/${accountId}/password-reset-link`, undefined, {});
    return post(own.port, "/api/reset-password", undefined, { token: new URL(link.url).searchParams.get("token"), newPassword: password });
  });
  const changed = await post(own.port, "/api/change-password", undefined, { username: "SetByHost", currentPassword: password, newPassword: `${password}-2` });
  assert.equal(changed.status, 200);
  assert.equal((await ask(own, player, "retrieve")).status, 401);
});

test("only a player's own sign-in gets in, and the own-backend routes only from its PC", async () => {
  assert.equal((await call(friend.port, "GET", api)).status, 401);
  for (const token of [await clientToken(friend.port), await dedicatedServerToken(friend.port)]) assert.equal((await call(friend.port, "GET", api, { token })).status, 403);
  const server = await requestToken(friend.port, { grant_type: "password", username: "CoreServer1", password: "x" });
  assert.equal((await call(friend.port, "GET", api, { token: server.body.access_token })).status, 403);
  const player = await login(own, "LocalOnly");
  assert.equal((await call(own.port, "GET", `${api}/own`, { token: player.token })).status, 200);
  assert.equal((await call(own.port, "GET", `${api}/own`, { token: player.token, headers: { "X-Forwarded-For": "203.0.113.9" } })).status, 403);
  assert.equal((await call(own.port, "GET", `${api}/own`, { token: player.token, headers: { Host: "evil.example" } })).status, 403);
  assert.equal((await call(friend.port, "GET", host, { headers: { "X-Forwarded-For": "203.0.113.9" } })).status, 403, "the requests are the host's");
  assert.equal((await ask(friend, await login(friend, "BadKind"), "everything")).status, 400);
});

test("tampered, damaged, newer and oversized profiles are refused and change nothing", async () => {
  const player = await withProgress(own, "Target", { level: 7, amount: 70 });
  const other = await login(own, "SomeoneElse", "whatever");
  const good = JSON.parse((await call(own.port, "GET", `${api}/own/profile`, { token: player.token })).raw);
  const kept = fs.readFileSync(account(own, player, "profiles", "profile0.json"), "utf8");
  const put = (body) => call(own.port, "POST", `${api}/own/profile`, { token: player.token, body });
  const changed = (change) => {
    const copy = structuredClone(good);
    change(copy);
    return JSON.stringify(copy);
  };
  const profile0 = (copy) => copy.profiles.profile0;
  const item = (extra) => ({ templateId: hero, quantity: 1, attributes: {}, ...extra });
  const bad = {
    "not JSON": "nope",
    "another format": changed((copy) => { copy.format = "core-island"; }),
    "a newer version": changed((copy) => { copy.formatVersion = profileFormatVersion + 1; }),
    "a prototype key": JSON.stringify(good).replace('"items":{', '"items":{"__proto__":{"templateId":"Hero:x","attributes":{}},'),
    "a nested prototype key": changed((copy) => { profile0(copy).attributes.homebase = JSON.parse('{"a":{"constructor":{"prototype":1}}}'); }),
    "a prototype key around an account's id": changed((copy) => { profile0(copy).attributes.homebase = { [`__pro${other.accountId}to__`]: { a: 1 } }; }),
    "a path as a profile": changed((copy) => { copy.profiles["../../../settings"] = profile0(copy); }),
    "a path as an item id": changed((copy) => { profile0(copy).items["../x"] = item(); }),
    "a negative count": changed((copy) => { profile0(copy).items.x = item({ quantity: -5 }); }),
    "a huge number": JSON.stringify(good).replace('"level":7', '"level":1e999'),
    "a long text": changed((copy) => { profile0(copy).attributes.homebase.townName = "x".repeat(20000); }),
    "deep nesting": changed((copy) => { let at = profile0(copy).attributes.homebase; for (let i = 0; i < 40; i++) at = at.a = {}; }),
    "stats that aren't numbers": changed((copy) => { copy.stats = { playlists: { 2: { kills: "many" } } }; }),
    "a damaged save": changed((copy) => { copy.files = [{ area: "cloudstorage", name: "ClientSettings.Sav", size: 40, sha256: "0".repeat(64), data: zlib.gzipSync(settingsSave(3724489)).toString("base64") }]; }),
    "a save that unpacks to more than it says": changed((copy) => { copy.files = [{ area: "cloudstorage", name: "ClientSettings.Sav", size: 40, sha256: "0".repeat(64), data: zlib.gzipSync(Buffer.alloc(20 * 1024 * 1024)).toString("base64") }]; }),
    "no progress": changed((copy) => { copy.profiles = {}; })
  };
  for (const [what, body] of Object.entries(bad)) {
    const answer = await put(body);
    assert.equal(answer.status, 400, `${what}: ${JSON.stringify(answer.body)}`);
    assert.ok(answer.body.errorCode.startsWith("errors.com.epicgames.core.profile_transfer."), what);
  }
  assert.match((await put(bad["a newer version"])).body.errorMessage, /newer Core-Backend/);
  assert.equal((await put(Buffer.alloc(maxDocumentBytes + 1, 32))).status, 413);
  assert.equal(fs.readFileSync(account(own, player, "profiles", "profile0.json"), "utf8"), kept);
  assert.equal(fs.existsSync(account(own, player, "profile-backups")), false);
  assert.equal({}.templateId, undefined);

  // What a backend doesn't know is left out and counted; a save by another name is too.
  const mixed = await put(changed((copy) => {
    profile0(copy).items.unknown = item({ templateId: "Hero:hid_not_in_any_build" });
    profile0(copy).items.odd = item({ templateId: "Script:run" });
    profile0(copy).items.sword = item({ attributes: { level: "ten", item_seen: true } });
    profile0(copy).attributes.quest_manager = "broken";
    profile0(copy).attributes.ban_status = { banned: true };
    profile0(copy).core.coreAdmin = true;
    copy.files = [{ area: "cloudstorage", name: "../../settings.json", size: 1, sha256: "", data: "" }, { area: "profiles", name: "x", size: 1, sha256: "", data: "" }];
    copy.banned = null;
    copy.password = { hash: "x" };
  }));
  assert.equal(mixed.status, 200, JSON.stringify(mixed.body));
  assert.deepEqual(mixed.body.dropped, { items: 2, codes: 0, settings: 3, files: 2 });
  const now = stored(own, player, "profile0");
  assert.deepEqual([has(now, "Script:run"), now.items.sword.attributes.level, now.coreAdmin, now.stats.attributes.ban_status], [false, undefined, undefined, undefined]);
  assert.equal(typeof now.stats.attributes.quest_manager, "object");
});

test("a game counts as running for two minutes after its last request, and while it is connected or in a match", () => {
  const now = 10 * 60 * 1000;
  const context = (change) => ({ sessions: { findPlayer: () => [], hostedBy: () => [] }, xmpp: { isOnline: () => false }, locks: { isHeld: () => false }, tokens: { lastSeen: () => null }, ...change });
  assert.equal(inGame(context(), "a", now), false);
  assert.equal(inGame(context({ tokens: { lastSeen: () => now - 119000 } }), "a", now), true);
  assert.equal(inGame(context({ tokens: { lastSeen: () => now - 121000 } }), "a", now), false);
  assert.equal(inGame(context({ xmpp: { isOnline: () => true } }), "a", now), true);
  assert.equal(inGame(context({ sessions: { findPlayer: () => [{}], hostedBy: () => [] } }), "a", now), true);
});

test("the launcher's own requests don't count as the player's game", async () => {
  const backend = await startBackend();
  try {
    const player = await login(backend, "LauncherOnly", "whatever");
    await post(backend.port, `/admin/api/accounts/${player.accountId}/level`, undefined, { level: 3 });
    for (let i = 0; i < 2; i++) assert.equal((await call(backend.port, "GET", `${api}/own`, { token: player.token })).body.inGame, false);
    assert.equal((await call(backend.port, "GET", `${api}/own/profile`, { token: player.token })).status, 200);
    await query(backend, player, "profile0");
    assert.equal((await call(backend.port, "GET", `${api}/own`, { token: player.token })).body.inGame, true, "a game's request does");
  } finally {
    backend.close();
  }
});

test("no profile is moved while the account's game is on the backend, and an allowed request outlasts the wait", async () => {
  const player = await login(own, "Playing", "whatever");
  await query(own, player, "profile0");
  const { id, key, code } = (await ask(own, player, "retrieve")).body;
  await allow(own, id, { code });
  // A game's own sign-in and requests: its server's lock on the profile.
  const server = await dedicatedServerToken(own.port);
  const lock = (command) => post(own.port, `/fortnite/api/game/v2/profile/${player.accountId}/dedicated_server/${command}?profileId=theater0&rvn=-1`, server, {});
  assert.equal((await lock("LockProfiles")).status, 200);
  const url = `${api}/requests/${id}/profile`;
  assert.equal((await call(own.port, "GET", url, { token: player.token, key })).body.errorCode, "errors.com.epicgames.core.profile_transfer.in_game");
  assert.equal((await call(own.port, "GET", `${api}/own`, { token: player.token })).body.inGame, true);
  for (const [method, path] of [["GET", "own/profile"], ["POST", "own/profile"]]) {
    const answer = await call(own.port, method, `${api}/${path}`, { token: player.token, ...(method === "POST" ? { body: JSON.stringify({ format: "core-profile", formatVersion: 1, profiles: { profile0: { attributes: {}, items: {}, core: {} } } }) } : {}) });
    assert.equal(answer.status, 409, path);
  }
  assert.equal((await lock("UnlockProfiles")).status, 200);
  assert.equal((await call(own.port, "GET", url, { token: player.token, key })).status, 200);
});

test("requests expire, are limited by account and address, and are used once", () => {
  let time = 1000;
  const requests = createTransferRequests({ now: () => time });
  const player = (n, secret = true) => ({ id: String(n), password: secret ? {} : undefined });
  const make = (n, address = `198.51.100.${n}`) => requests.create({ account: player(n), kind: "retrieve", address });
  const code = (fn) => { try { fn(); return null; } catch (error) { return error.errorCode.split(".").at(-1); } };

  const first = make(1);
  time += waitMs;
  assert.equal(requests.get(first.id, first.key, "1").state, "expired");
  assert.equal(code(() => requests.allow(first.id)), "not_waiting");
  const second = make(1);
  requests.allow(second.id);
  time += useMs;
  assert.equal(code(() => requests.begin(requests.get(second.id, second.key, "1"), "retrieve")), "not_usable");

  // A broken connection gives the request back; a finished one uses it up; two at once can't.
  const third = make(1);
  requests.allow(third.id);
  const finish = requests.begin(third.request, "retrieve");
  assert.equal(code(() => requests.begin(third.request, "retrieve")), "not_usable");
  assert.equal(code(() => requests.refuse(third.id)), "not_waiting");
  finish(false);
  requests.begin(third.request, "retrieve")(true);
  assert.equal(code(() => requests.begin(third.request, "retrieve")), "not_usable");

  for (let i = 0; i < 3; i++) make(1);
  assert.equal(code(() => make(1)), "too_many", "six an hour for an account");
  for (let n = 10; n < 15; n++) make(n, "203.0.113.1");
  assert.equal(code(() => make(15, "203.0.113.1")), "too_many", "five waiting from an address");
  for (let n = 100; n < 144; n++) make(n);
  assert.equal(code(() => make(200)), "too_many", "fifty waiting in all");
  time += 60 * 60 * 1000 + 1;
  assert.equal(code(() => make(1)), null);
  assert.equal(requests.list().length, 1);
});

test("profiles made on many builds move whole: nothing of Core's own is left out as unknown", async () => {
  const builds = ["1.7.2-CL-3724489", "3.5-CL-4008490", "5.41-CL-4363240", "7.40-CL-5046157", "9.41-CL-7609292", "10.40-CL-9380822", "11.31-CL-10800459", "12.41-CL-12905909", "13.40-CL-14113327"];
  const from = await startBackend({ giveAllCosmetics: true, profileTransferSeenMs: 0 });
  const left = {};
  try {
    for (const build of builds) {
      const player = await login(from, `Build${build.replace(/\W/g, "")}`, "whatever");
      const agent = `Fortnite/++Fortnite+Release-${build} Windows/10.0.19041.1.768.64bit`;
      for (const profileId of ["profile0", "campaign", "common_core", "athena", "metadata", "theater0", "outpost0", "collection_book_people0", "collection_book_schematics0", "collections"]) {
        const command = profileId === "profile0" || profileId === "campaign" || profileId === "athena" ? "ClientQuestLogin" : "QueryProfile";
        for (const name of new Set(["QueryProfile", command])) {
          await call(from.port, "POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=${profileId}&rvn=-1`, { token: player.token, body: "{}", headers: { "User-Agent": agent } });
        }
      }
      const document = await call(from.port, "GET", `${api}/own/profile`, { token: player.token });
      assert.equal(document.status, 200, `${build}: ${JSON.stringify(document.body)}`);
      const read = readDocument(document.raw, crypto.randomBytes(16).toString("hex"), () => false);
      const items = Object.values(document.body.profiles).reduce((sum, profile) => sum + Object.keys(profile.items).length, 0);
      const missing = Object.entries(document.body.profiles).flatMap(([id, profile]) => Object.entries(profile.items).filter(([itemId]) => !read.profiles[id].items[itemId]).map(([, item]) => item.templateId));
      const unread = Object.entries(document.body.profiles).flatMap(([id, profile]) => Object.keys(profile.attributes).filter((name) => !(name in read.profiles[id].attributes)));
      assert.ok(items > 10, build);
      left[build] = [[...new Set(missing)].slice(0, 20), unread, read.dropped.settings];
    }
    assert.deepEqual(left, Object.fromEntries(builds.map((build) => [build, [[], [], 0]])));
  } finally {
    from.close();
  }
});

// A note Core adds to profiles later is moved or left behind on purpose, not by being forgotten.
test("every note of Core's in a profile is in one of the format's lists", () => {
  const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(dir, entry.name)) : entry.name.endsWith(".js") ? [path.join(dir, entry.name)] : []));
  const src = path.join(import.meta.dirname, "..", "src");
  const found = new Set(files(src).flatMap((file) => [...fs.readFileSync(file, "utf8").matchAll(/profile\.(core[A-Z][A-Za-z0-9]*)/g)].map((match) => match[1])));
  assert.ok(found.size > 20);
  assert.deepEqual([...found].filter((name) => !Object.hasOwn(coreFields, name) && !coreFieldsLeft.includes(name)), []);
});
