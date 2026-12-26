import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mainQuestBuild } from "../src/admin/mainquests.js";
import { allowsBuild, buildName } from "../src/builds/allowed.js";
import { buildVersions, consoleBuilds, getBuild, ownBuild, versionOf } from "../src/builds/detect.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";
import { createCheckouts } from "../src/store/checkouts.js";

// Fortnite 4.1 on PS4 (++Fortnite+Release-4.1-CL-4052178): the User-Agent its client sends, from a backend's log of unknown routes.
const ps4Agent = "Fortnite/++Fortnite+Release-4.1-CL-4052178 PS4/";
const pcAgent = "Fortnite/++Fortnite+Release-4.1-CL-4053532 Windows/10.0.19045.1.768.64bit";
const buildOf = (agent) => getBuild({ get: () => agent });

test("PS4's 4.1 is answered as PC's; every other changelist is its own", () => {
  assert.equal(buildOf(ps4Agent), "4053532");
  assert.equal(buildOf(pcAgent), "4053532");
  assert.equal(buildOf("Fortnite/++Fortnite+Release-4.0-CL-4039451 Windows/10.0"), "4039451");
  assert.equal(buildOf("curl/8.0"), "unknown");
});

test("every console build is a build of its own, answered and allowed as PC's of its version", () => {
  for (const [changelist, { platform, servedAs }] of Object.entries(consoleBuilds)) {
    assert.ok(buildVersions[servedAs] && !(changelist in buildVersions), changelist);
    const req = { get: () => `Fortnite/++Fortnite+Release-${buildVersions[servedAs]}-CL-${changelist} ${platform}/` };
    assert.deepEqual([ownBuild(req), getBuild(req)], [changelist, servedAs]);
    assert.equal(versionOf(changelist), `${buildVersions[servedAs]} ${platform}`);
    assert.equal(allowsBuild([servedAs], changelist), true);
    assert.equal(allowsBuild(["3532353", "other"], changelist), false);
  }
  assert.equal(buildName("4052178"), "4.1 PS4 (CL-4052178)");
  assert.equal(buildName("4053532"), "4.1 (CL-4053532)");
});

test("PS4 buys a V-Bucks pack as any other offer, by the purchase page's rules", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Ps4Buyer");
    const ask = async (path, body) => (await send({ host: "127.0.0.1", port: backend.port, path, method: body ? "POST" : "GET",
      headers: { "User-Agent": ps4Agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" } }, body && JSON.stringify(body)));
    const { body: catalog } = await ask("/fortnite/api/storefront/v2/catalog");
    const packs = catalog.storefronts.find(({ name }) => name === "CurrencyStorefront").catalogEntries;
    // What the patched client looks for: an Epic app store id on every pack, and a price for it from the catalog service.
    const ids = packs.map(({ appStoreId }) => appStoreId[1]);
    assert.ok(packs.length >= 4 && ids.every(Boolean));
    const { body: prices } = await ask(`/catalog/api/shared/bulk/offers?${ids.map((id) => `id=${encodeURIComponent(id)}`).join("&")}&returnItemDetails=false`);
    assert.ok(ids.every((id) => prices[id].price > 0));

    const buy = (offerId, more) => ask(`/fortnite/api/game/v2/profile/${player.accountId}/client/PurchaseCatalogEntry?profileId=common_core&rvn=-1`,
      { offerId, purchaseQuantity: 1, currency: "RealMoney", currencySubType: "", expectedPrice: 0, ...more });
    const vbucks = async () => {
      const { body } = await ask(`/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=common_core&rvn=-1`, {});
      return Object.values(body.profileChanges[0].profile.items).filter(({ templateId }) => templateId.startsWith("Currency:")).reduce((sum, { quantity }) => sum + quantity, 0);
    };
    const pack = packs.find(({ devName }) => /2,?[58]00/.test(devName)) ?? packs[1];
    const start = await vbucks();
    const bought = await buy(pack.offerId);
    assert.equal(bought.status, 200);
    const loot = bought.body.notifications.find(({ type }) => type === "CatalogPurchase").lootResult.items;
    const gained = loot.reduce((sum, { quantity }) => sum + quantity, 0);
    assert.ok(gained >= 1000);
    assert.equal(await vbucks(), start + gained);
    for (const bad of [{ purchaseQuantity: 2 }, { purchaseQuantity: -1 }, { currency: "MtxCurrency" }]) assert.equal((await buy(pack.offerId, bad)).status, 400);
    for (const rule of [{ vbuckPacks: false }, { vbuckPacks: true, purchaseMode: "code" }]) {
      assert.equal((await ask("/admin/api/settings", rule)).status, 200);
      assert.ok((await buy(pack.offerId)).status >= 400, JSON.stringify(rule));
    }
    assert.equal(await vbucks(), start + gained);
  } finally {
    backend.close();
  }
});

test("a console's checkout page approves the purchase that follows it, once", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Ps4Checkout");
    const request = (method, path, body, headers) => send({ host: "127.0.0.1", port: backend.port, path, method, headers }, body);
    const game = async (path, body) => request(body ? "POST" : "GET", path, body && JSON.stringify(body),
      { "User-Agent": ps4Agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" });
    const { body: catalog } = await game("/fortnite/api/storefront/v2/catalog");
    const pack = catalog.storefronts.find(({ name }) => name === "CurrencyStorefront").catalogEntries.find(({ devName }) => /2,?[58]00/.test(devName));
    const buy = () => game(`/fortnite/api/game/v2/profile/${player.accountId}/client/PurchaseCatalogEntry?profileId=common_core&rvn=-1`,
      { offerId: pack.offerId, purchaseQuantity: 1, currency: "RealMoney", currencySubType: "", expectedPrice: 0 });
    // The PS4 browser has no cookie of the game's; the signed id says whose offer it is.
    const open = async () => {
      const shown = await request("GET", `/purchase/console?offers=${encodeURIComponent(pack.appStoreId[1])}`);
      assert.equal(shown.status, 200);
      return /name="purchaseId" value="([^"]+)"/.exec(shown.body)[1];
    };
    const complete = (purchaseId, code) => request("POST", "/purchase/complete", `purchaseId=${purchaseId}${code ? `&code=${code}` : ""}`,
      { "Content-Type": "application/x-www-form-urlencoded", Origin: `http://127.0.0.1:${backend.port}` });

    // Closed without buying: refused, and nothing is left over for the next one.
    await open();
    const cancelled = await buy();
    assert.ok(cancelled.status >= 400);
    assert.match(cancelled.body.errorMessage, /cancelled/);

    // Bought: the page itself gives nothing, the game's command does, once.
    const approved = await complete(await open());
    assert.deepEqual(approved.body, { approved: true });
    assert.equal((await request("GET", "/purchase/done")).status, 200);
    assert.equal((await buy()).status, 200);
    await open();
    assert.ok((await buy()).status >= 400);

    // With a code, which the page can now take on a console too.
    assert.equal((await game("/admin/api/settings", { purchaseMode: "code" })).status, 200);
    assert.ok((await buy()).status >= 400, "no page opened");
    const page = await open();
    assert.equal((await complete(page, "WRONG")).status, 400);
    assert.ok((await buy()).status >= 400);
  } finally {
    backend.close();
  }
});

test("a console checkout's code is given back when the purchase never comes, and only then", () => {
  let now = 1000;
  const released = [];
  const checkouts = createCheckouts({ release: (id) => released.push(id), now: () => now });
  checkouts.approve("a", "pack", "code1");
  checkouts.open("a", "pack");
  assert.equal(checkouts.isApproved("a", "pack"), true);
  assert.equal(checkouts.take("b", "pack"), null);
  assert.deepEqual(checkouts.take("a", "pack"), { state: "approved", claimed: "code1" });
  assert.equal(checkouts.take("a", "pack"), null);
  checkouts.approve("a", "pack", "code2");
  now += 3 * 60_000;
  assert.equal(checkouts.take("a", "pack"), null);
  assert.deepEqual(released, ["code2"]);
});

test("PS4's leaderboards, career stats and content page are PC's, the stats under PS4's names", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Ps4Player");
    const dedicated = await dedicatedServerToken(backend.port);
    const ask = async (agent, path, body, token = player.token) => {
      const response = await send({ host: "127.0.0.1", port: backend.port, path, method: body ? "POST" : "GET",
        headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, body && JSON.stringify(body));
      assert.ok(response.status === 200 || response.status === 204, `${path}: ${response.status}`);
      return response.body;
    };
    // The match, from a PC gameserver of 4.1: the boards rank the season of the build asking.
    await ask(pcAgent, "/fortnite/api/game/v2/battleroyale/recordresults",
      { playlistId: 2, results: [{ accountId: player.accountId, place: 1, kills: 6, secondsAlive: 1200 }] }, dedicated);
    const board = (agent, stat) => ask(agent, `/fortnite/api/leaderboards/type/group/stat/${stat}/window/alltime?ownertype=1`, [player.accountId]);
    const kills = await board(ps4Agent, "br_kills_ps4_m0_p2");
    assert.equal(kills.statName, "br_kills_ps4_m0_p2");
    assert.deepEqual(kills.entries, [{ accountId: player.accountId, value: 6, rank: 1 }]);
    assert.deepEqual((await board(pcAgent, "br_kills_pc_m0_p2")).entries, kills.entries);

    const career = `/fortnite/api/stats/accountId/${player.accountId}/bulk/window/alltime`;
    const [ps4, pc] = [await ask(ps4Agent, career), await ask(pcAgent, career)];
    assert.equal(ps4.find(({ name }) => name === "br_kills_ps4_m0_p2").value, 6);
    assert.ok(ps4.every(({ name }) => name.includes("_ps4_")) && pc.every(({ name }) => name.includes("_pc_")));
    assert.deepEqual(ps4.map((stat) => ({ ...stat, name: stat.name.replace("_ps4_", "_pc_") })), pc);

    const page = "/content/api/pages/fortnite-game";
    assert.deepEqual(await ask(ps4Agent, page), await ask(pcAgent, page));
    // The PS4 client's own request for it names no build: Core-PS4 has the page's address name it.
    const named = await ask("", `${page}?build=CL-4052178`);
    assert.deepEqual(named, await ask(pcAgent, page));
    assert.ok(named.battleRoyaleNews.news.messages.length > 0 && named.playlistimages.playlistimages.images.length > 0);
    assert.equal((await ask("", page)).playlistimages, undefined);
    assert.deepEqual(await ask(pcAgent, `${page}?build=CL-3532353`), named);
  } finally {
    backend.close();
  }
});

test("the build kept about a PS4 player is PS4's own, read with PC's game data", async () => {
  const backend = await startBackend();
  try {
    const account = { username: "Ps4Build", password: "a password of the test" };
    const { body: { id } } = await post(backend.port, "/api/register", null, { ...account, email: "ps4.build@example.com" });
    const token = async (agent, body) => {
      const response = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/account/api/oauth/token",
        headers: { Authorization: `basic ${Buffer.from("ec684b8c687f479fadea3cb2ad83f5c6:secret").toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded", "User-Agent": agent } }, new URLSearchParams(body).toString());
      assert.equal(response.status, 200);
      return response.body;
    };
    const saved = () => JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", id, "account.json"), "utf8"));
    const shown = async () => (await post(backend.port, "/api/account/details", null, account)).body.build;

    const login = await token(ps4Agent, { grant_type: "password", ...account });
    assert.equal(saved().lastBuild, "4052178");
    assert.deepEqual(await shown(), { changelist: "4052178", version: "4.1 PS4", lastPlayed: true });
    assert.equal(mainQuestBuild(saved()), "4053532");

    // The same account on PC, then its token renewed on PS4: an account an older backend saved as PC's is put right.
    await token(pcAgent, { grant_type: "password", ...account });
    assert.equal(saved().lastBuild, "4053532");
    await token(ps4Agent, { grant_type: "refresh_token", refresh_token: login.refresh_token });
    assert.equal(saved().lastBuild, "4052178");

    await send({ host: "127.0.0.1", port: backend.port, path: "/no/such/route", headers: { "User-Agent": ps4Agent } });
    assert.deepEqual(fs.readdirSync(path.join(backend.dataDir, "logs", "unknown")), ["4052178.jsonl"]);
  } finally {
    backend.close();
  }
});

// What the game sends of its console: the same "PS4" on a Pro, but for the address Core-PS4 writes and a bug report's survey.
test("a PS4 Pro is told from a PS4 by the content page's address and by a report's hardware survey", async () => {
  const backend = await startBackend();
  const own = { host: "127.0.0.1", port: backend.port };
  try {
    const page = (query) => send({ ...own, path: `/content/api/pages/fortnite-game${query}`, headers: { "User-Agent": "Fortnite" } });
    const login = (name, agent) => send({ ...own, method: "POST", path: "/account/api/oauth/token", headers: { "User-Agent": agent,
      Authorization: `basic ${Buffer.from("ec684b8c687f479fadea3cb2ad83f5c6:e1f31c211f28413186262d37a13fc84d").toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded" } }, new URLSearchParams({ grant_type: "password", username: name, password: "secret-pass" }).toString());
    const players = async () => Object.fromEntries((await send({ ...own, path: "/admin/api/accounts" })).body.map(({ displayName, platform }) => [displayName, platform]));
    const survey = async ({ body }, profile, kind = "Bug") => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ feedbacktype: kind, platform: "PS4", subject: `on ${profile}`, feedbackbody: "x" })) form.set(key, value);
      if (profile) form.set("hardwaresurvey", new Blob([`Platform: ${profile}`]), "hardwaresurvey.txt");
      const request = new Request("http://x/", { method: "POST", body: form });
      assert.ok((await send({ ...own, method: "POST", path: "/fortnite/api/feedback/usertext", headers: { "User-Agent": ps4Agent,
        Authorization: `bearer ${body.access_token}`, "Content-Type": request.headers.get("content-type") } }, Buffer.from(await request.arrayBuffer()))).status < 300);
    };
    const reports = async () => (await send({ ...own, path: "/admin/api/reports" })).body;
    const listed = async () => { const list = await reports(); return (list.reports ?? list).map(({ subject, platform }) => `${subject}: ${platform}`); };

    const plain = await login("PlainPs4", ps4Agent);
    assert.equal(plain.status, 200);
    await login("OnPc", pcAgent);
    assert.deepEqual(await players(), { PlainPs4: "PS4", OnPc: "PC" });

    // Core-PS4 names the console in the first request, before the sign-in.
    assert.equal((await page("?build=CL-4052178&console=pro")).status, 200);
    const onPro = await login("OnPro", ps4Agent);
    assert.equal((await players()).OnPro, "PS4 Pro");
    assert.equal((await players()).PlainPs4, "PS4");
    // A PC at the same address stays one, and a name Core doesn't know says nothing.
    await login("OnPc", pcAgent);
    await page("?console=constructor");
    assert.equal((await players()).OnPc, "PC");

    // Both consoles from one address: neither is guessed, and what was known of a player stays.
    await page("?console=ps4");
    await login("Either", ps4Agent);
    await login("OnPro", ps4Agent);
    assert.deepEqual([(await players()).Either, (await players()).OnPro], ["PS4", "PS4 Pro"]);

    // A report's survey names it, and is kept for the reports without one.
    await survey(plain, "PS4_Neo");
    await survey(plain, "");
    await survey(onPro, "PS4");
    assert.deepEqual((await listed()).sort(), ["on PS4: PS4", "on PS4_Neo: PS4 Pro", "on: PS4 Pro"]);
    assert.deepEqual([(await players()).PlainPs4, (await players()).OnPro], ["PS4 Pro", "PS4"]);
  } finally {
    await backend.close();
  }
});
