import { test } from "node:test";
import assert from "node:assert/strict";
import { certUserAgent, clientToken, post, send, startBackend, userLogin } from "./helpers.js";
import { inBuild } from "../src/builds/context.js";
import { lockerCosmeticId } from "../src/profiles/athena.js";
import { findRealMoneyOffer, isOffered } from "../src/store/currency.js";
import { iniQuoted } from "../src/services/fortnite/purchase.js";
import { seasonMoment } from "../src/store/itemshop.js";

// The Store tab's V-Bucks packs (Core-Backend #223, store/currency.js, services/fortnite/purchase.js).
const agent31 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.1-CL-3915963";
const as = (port, path, token, userAgent = agent31, extra = {}) =>
  send({ host: "127.0.0.1", port, path, headers: { "User-Agent": userAgent, ...(token ? { Authorization: `bearer ${token}` } : {}), ...extra } });
const catalog = async (port, token, userAgent) => (await as(port, "/fortnite/api/storefront/v2/catalog", token, userAgent)).body;
const currencyOf = (body) => body.storefronts.find((storefront) => storefront.name === "CurrencyStorefront");
const vbucks = (profile, templateId) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
  .reduce((sum, item) => sum + item.quantity, 0);
const profile0 = async (port, { accountId, token }) => (await post(port, `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=profile0&rvn=-1`, token, {}))
  .body.profileChanges[0].profile;

function complete(port, purchaseId, headers = {}) {
  const body = `purchaseId=${encodeURIComponent(purchaseId)}`;
  return send({ host: "127.0.0.1", port, method: "POST", path: "/purchase/complete",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(body), Origin: `http://127.0.0.1:${port}`, ...headers } }, body);
}
const purchaseIdOf = (html) => /name="purchaseId" value="([^"]+)"/.exec(html)?.[1];

test("the Store tab sells four V-Bucks packs from 1.8, each priced by the catalog service", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PackBuyer");
    const other = await userLogin(backend.port, "OtherBuyer");
    const store = currencyOf(await catalog(backend.port, player.token));
    assert.deepEqual(store.catalogEntries.map((offer) => offer.metaInfo.map(({ key, value }) => `${key}=${value}`).join(",")),
      ["MtxQuantity=1000,MtxBonus=0", "MtxQuantity=2800,MtxBonus=300", "MtxQuantity=7500,MtxBonus=1500", "MtxQuantity=13500,MtxBonus=3500", "MtxQuantity=600,MtxBonus=100"]);
    const [first] = store.catalogEntries;
    assert.equal(first.prices[0].currencyType, "RealMoney");
    assert.equal(first.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_MtxPack1000.DA_MtxPack1000");
    assert.equal(first.appStoreId.length, 8);
    assert.ok(first.appStoreId[1].startsWith(`core_mtx_1000.${player.accountId}.`));
    assert.deepEqual(first.itemGrants, []);

    // Not before 1.8, whose lobby has no Store tab.
    assert.equal(currencyOf(await catalog(backend.port, player.token, certUserAgent)), undefined);

    // The catalog service prices the app store ids this backend signed, and no made-up or tampered ones.
    const ids = store.catalogEntries.map((offer) => offer.appStoreId[1]);
    const query = `/catalog/api/shared/bulk/offers?${ids.map((id) => `id=${id}`).join("&")}&returnItemDetails=false&locale=en-US`;
    const priced = (await as(backend.port, query, player.token)).body;
    assert.deepEqual(Object.values(priced).map((offer) => [offer.price, offer.currencyCode]), [[999, "USD"], [2499, "USD"], [5999, "USD"], [9999, "USD"], [499, "USD"]]);
    assert.equal(priced[ids[1]].id, ids[1]);
    // 8.30's namespaced form answers the same.
    assert.deepEqual((await as(backend.port, query.replace("/api/shared/bulk/", "/api/shared/namespace/fn/bulk/"), player.token)).body, priced);
    const forged = [ids[0].replace(/.$/, (c) => (c === "A" ? "B" : "A")), ids[0].replace(player.accountId, other.accountId), "core_mtx_1000"];
    assert.deepEqual((await as(backend.port, `/catalog/api/shared/bulk/offers?${forged.map((id) => `id=${id}`).join("&")}`, player.token)).body, {});
    assert.equal((await as(backend.port, query)).status, 401);

    // The admin panel turns them off.
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { vbuckPacks: false })).body.vbuckPacks, false);
    assert.equal(currencyOf(await catalog(backend.port, player.token)), undefined);
    assert.equal((await send({ host: "127.0.0.1", port: backend.port, path: "/admin/api/shop" })).body.vbuckPacks, false);
  } finally {
    backend.close();
  }
});

// Core-Backend #548: MrPodge6's 12.10 screenshot of the 1,000 pack's details panel (title as heading, description below).
test("from Season 12 the V-Bucks packs carry Epic's title and description; earlier builds keep theirs", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PackText");
    const client = await clientToken(backend.port);
    const epic = (total) => [`${total} V-Bucks`, `Buy ${total} Fortnite V-Bucks that can be spent in Battle Royale, Creative, and Save the World modes. `
      + "All V-Bucks purchased on the Epic Games Store are not redeemable or usable on PlayStation®, or Nintendo Switch™."];
    for (const build of ["Release-12.10-CL-11883027", "Release-12.21-CL-12353830"]) {
      const userAgent = `game=Fortnite, engine=UE4, build=++Fortnite+${build}`;
      const packs = currencyOf(await catalog(backend.port, player.token, userAgent)).catalogEntries
        .filter((offer) => offer.offerId.startsWith("core_mtx_"));
      assert.deepEqual(packs.map((offer) => [offer.title, offer.description]),
        [epic("1,000"), epic("2,800"), epic("5,000"), epic("13,500")], build);
      assert.ok(packs.every((offer) => offer.shortDescription === ""), build);
      // The catalog service names them the same.
      const ids = packs.map((offer) => offer.appStoreId[1]);
      const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?${ids.map((id) => `id=${id}`).join("&")}`, client, userAgent)).body;
      assert.deepEqual(Object.values(priced).map((offer) => [offer.title, offer.longDescription]), [epic("1,000"), epic("2,800"), epic("5,000"), epic("13,500")], build);
    }
    // Before Season 12 (and for the starter packs) nothing changes.
    const older = currencyOf(await catalog(backend.port, player.token, "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.20-CL-10297577")).catalogEntries;
    assert.deepEqual(older.filter((offer) => offer.offerId.startsWith("core_mtx_")).map((offer) => [offer.title, offer.description]).slice(0, 2),
      [["Fortnite - 1,000 V-Bucks", "1,000 V-Bucks"], ["Fortnite - 2,500 (+300 Bonus) V-Bucks", "2,800 V-Bucks"]]);
    const s3 = currencyOf(await catalog(backend.port, player.token)).catalogEntries;
    assert.equal(s3.find((offer) => offer.offerId === "core_starter_br_s3").title, "Battle Royale Starter Pack");
  } finally {
    backend.close();
  }
});

// Core-Backend #239: the client's catalog service asks with the game's client_credentials token, which names no account
// (FOnlineCatalogServiceMcp queues its requests per client). Answered with {}, the packs had no price and the Store tab
// listed none, on every build from 1.8.
test("the catalog service prices the packs for the game's client token, on every build from 1.8 to 3.2", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ClientPriced");
    const client = await clientToken(backend.port);
    for (const build of ["Release-1.8-CL-3724489", "Release-2.5-CL-3889387", "Release-3.0-CL-3901517", "Release-3.2-CL-3935073"]) {
      const userAgent = `game=Fortnite, engine=UE4, build=++Fortnite+${build}`;
      const store = currencyOf(await catalog(backend.port, player.token, userAgent));
      // The Battle Royale Starter Pack is Season 3's, from 3.1 (#248).
      const prices = build.startsWith("Release-3.2") ? [999, 2499, 5999, 9999, 499] : [999, 2499, 5999, 9999];
      assert.equal(store.catalogEntries.length, prices.length, build);
      const ids = store.catalogEntries.map((offer) => offer.appStoreId[1]);
      const query = `/catalog/api/shared/bulk/offers?${ids.map((id) => `id=${id}`).join("&")}&returnItemDetails=false&locale=en-US`;
      const answer = await as(backend.port, query, client, userAgent);
      assert.equal(answer.status, 200, build);
      assert.deepEqual(Object.keys(answer.body), ids, build);
      assert.deepEqual(Object.values(answer.body).map((offer) => [offer.id, offer.namespace, offer.price, offer.currencyCode]),
        ids.map((id, index) => [id, "fn", prices[index], "USD"]), build);
    }
  } finally {
    backend.close();
  }
});

test("the game config points the purchase flow at this backend, from 1.8, while the packs are on", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "ConfigReader");
    const game = async (userAgent) => (await as(backend.port, "/fortnite/api/cloudstorage/system/DefaultGame.ini", token, userAgent)).body;
    assert.match(await game(agent31), new RegExp(`\\[EpicPurchaseFlow\\]\\r\\nProd="http:///127\\.0\\.0\\.1:${backend.port}/purchase"\\r\\n`));
    assert.doesNotMatch(await game(certUserAgent), /EpicPurchaseFlow/);
    await post(backend.port, "/admin/api/settings", undefined, { vbuckPacks: false });
    assert.doesNotMatch(await game(agent31), /EpicPurchaseFlow/);
  } finally {
    backend.close();
  }
});

// Core-Backend #346: from 6.02 the pak's [EpicPurchaseFlow] has ProdAltDomains, and the flow sets its cookie on each
// after the page's own, swapping the URL's domain (GetUrlDomain, 6.20 0x1FD08B0) for the other one; with Prod's triple
// slash that domain is empty, so the next cookie was never set, the flow never went on, and 6.20's Store stayed black
// with a spinner. The section clears them, on every build with the Store tab, after Prod as the launcher writes it.
const urlDomain = (url) => {
  // FGenericPlatformHttp::GetUrlDomain: after "://", up to the first "/", ":" or "?".
  const rest = url.includes("://") ? url.slice(url.indexOf("://") + 3) : url;
  return rest.slice(0, rest.search(/[/:?]|$/));
};
test("the game config clears the purchase flow's other domains, so 6.20's flow goes on past the page's cookie (#346)", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "AltDomains");
    for (const build of ["Release-1.8-CL-3724489", "Release-3.1-CL-3915963", "Release-5.41-CL-4363240", "Release-6.02-CL-4461277",
      "Release-6.10-CL-4480234", "Release-6.20-CL-4497486", "Release-6.21-CL-4526925", "Release-15.00-CL-14835335"]) {
      const userAgent = `game=Fortnite, engine=UE4, build=++Fortnite+${build}`;
      const body = (await as(backend.port, "/fortnite/api/cloudstorage/system/DefaultGame.ini", token, userAgent)).body;
      const section = /\[EpicPurchaseFlow\]\r\n((?:[^[\r\n][^\r\n]*\r\n)*)/.exec(body)?.[1].split("\r\n").filter(Boolean);
      assert.deepEqual(section, [`Prod="http:///127.0.0.1:${backend.port}/purchase"`, "!ProdAltDomains=ClearArray",
        // 15.00 would check out on Epic's payment site (CoreV2 #1245).
        ...(build.includes("15.00") ? ["bUsePaymentWeb=false"] : [])], build);
      // The page's domain as the flow takes it is empty, which is why no other domain may follow.
      assert.equal(urlDomain(section[0].slice("Prod=\"".length, -1)), "", build);
    }
    assert.equal(urlDomain("https://launcher-website-prod07.ol.epicgames.com/purchase"), "launcher-website-prod07.ol.epicgames.com");
  } finally {
    backend.close();
  }
});

// Core-Backend #355: the hotfix merge (FConfigFile::CombineFromBuffer -> FParse::LineExtended) ends an unquoted value at
// its first "//", so Prod is quoted, as the pak's own is; FParse::QuotedString reads \\ and \" inside.
test("the purchase page goes in the game config quoted, so the hotfix merge keeps the whole address (#355)", () => {
  assert.equal(iniQuoted("http:///127.0.0.1:5595/purchase"), "\"http:///127.0.0.1:5595/purchase\"");
  assert.equal(iniQuoted("a\"b\\c"), "\"a\\\"b\\\\c\"");
});

// Core-Backend #244: the purchase flow's browser (CEF) goes straight to the page's address, so the page is at the address
// the game reached the backend at (its Host header), not this PC's own view of itself: a name, a VPN address, a
// forwarded or tunnelled port of another number.
test("the purchase flow's page is at the backend address the game used, on 1.8 to 3.3", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "RemoteBuyer");
    const prod = async (userAgent, host) => /\[EpicPurchaseFlow\]\r\nProd="(.*)"\r\n/
      .exec((await as(backend.port, "/fortnite/api/cloudstorage/system/DefaultGame.ini", token, userAgent, host ? { Host: host } : {})).body)?.[1];
    for (const build of ["Release-1.8-CL-3724489", "Release-2.5-CL-3889387", "Release-3.2-CL-3935073", "Release-3.3-CL-3942182"]) {
      const userAgent = `game=Fortnite, engine=UE4, build=++Fortnite+${build}`;
      assert.equal(await prod(userAgent), `http:///127.0.0.1:${backend.port}/purchase`, build);
      assert.equal(await prod(userAgent, "play.example.com:40123"), "http:///play.example.com:40123/purchase", build);
      assert.equal(await prod(userAgent, "26.14.3.9:5595"), "http:///26.14.3.9:5595/purchase", build);
      assert.equal(await prod(userAgent, "[::1]:5595"), "http:///[::1]:5595/purchase", build);
      // An Epic host (the -httpproxy carried the request as is), or a Host that is no host and port, keeps the backend's own.
      assert.equal(await prod(userAgent, "fortnite-public-service-prod11.ol.epicgames.com"), `http:///127.0.0.1:${backend.port}/purchase`, build);
      assert.equal(await prod(userAgent, "a b;c=d"), `http:///127.0.0.1:${backend.port}/purchase`, build);
    }

    // With the launcher's defaults the game sends this through its -httpproxy, in absolute form to the backend address
    // CoreRedirect wrote in (#349): the page is there too, not at this PC's own 127.0.0.1 and local port.
    const viaProxy = async (host) => /\[EpicPurchaseFlow\]\r\nProd="(.*)"\r\n/.exec(String((await send({ host: "127.0.0.1", port: backend.port, method: "GET",
      path: `http://${host}/fortnite/api/cloudstorage/system/DefaultGame.ini`, headers: { Host: host, "User-Agent": agent31, Authorization: `bearer ${token}` } })).body))?.[1];
    assert.equal(await viaProxy("play.example.com:40123"), "http:///play.example.com:40123/purchase");
    assert.equal(await viaProxy("fortnite-public-service-prod11.ol.epicgames.com"), `http:///127.0.0.1:${backend.port}/purchase`, "no CoreRedirect");
    assert.equal(await viaProxy("api.example.org"), `http:///127.0.0.1:${backend.port}/purchase`, "a build's own backend (#261)");

    // The page, and its Complete purchase, answer for that address.
    const player = await userLogin(backend.port, "RemotePageBuyer");
    const appStoreId = currencyOf(await catalog(backend.port, player.token)).catalogEntries[0].appStoreId[1];
    const page = await as(backend.port, `/purchase?showNavigation=true&namespace=fn&offers=${appStoreId}&analyticsSessionId=x`, undefined, agent31,
      { Host: "play.example.com:40123" });
    assert.equal(page.status, 200);
    const done = await complete(backend.port, purchaseIdOf(page.body), { Host: "play.example.com:40123", Origin: "http://play.example.com:40123" });
    assert.equal(done.status, 200);
    assert.equal(done.body.receipt.TransactionState, "Purchased");
  } finally {
    backend.close();
  }
});

test("Complete purchase gives the pack's V-Bucks once, to the account it was offered to, from the page only", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PackBuyer");
    const other = await userLogin(backend.port, "OtherBuyer");
    const appStoreId = currencyOf(await catalog(backend.port, player.token)).catalogEntries[1].appStoreId[1];
    const open = (id, extra) => as(backend.port, `/purchase?showNavigation=true&namespace=fn&offers=${id}&analyticsSessionId=x`, undefined, agent31, extra);

    const page = await open(appStoreId);
    assert.equal(page.status, 200);
    assert.match(page.body, /2,500 \(\+300 Bonus\) V-Bucks/);
    assert.match(page.headers["content-security-policy"], /frame-ancestors 'none'/);

    // A forged or tampered offer, or another account's cookie, gets no page.
    assert.equal((await open(appStoreId.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).status, 400);
    assert.equal((await open(appStoreId.replace(player.accountId, other.accountId))).status, 400);
    assert.equal((await open(appStoreId, { Cookie: `EPIC_BEARER_TOKEN=${other.token}` })).status, 403);
    assert.equal((await open(appStoreId, { Cookie: `EPIC_BEARER_TOKEN=${player.token}` })).status, 200);

    // Another site can't complete it, nor can a made-up purchase id.
    const purchaseId = purchaseIdOf(page.body);
    assert.equal((await complete(backend.port, purchaseId, { Origin: "http://evil.example" })).status, 403);
    assert.equal((await complete(backend.port, purchaseIdOf((await open(appStoreId)).body), { "Sec-Fetch-Site": "cross-site" })).status, 403);
    assert.equal((await complete(backend.port, "made-up")).status, 400);

    const done = await complete(backend.port, purchaseIdOf((await open(appStoreId)).body));
    assert.equal(done.status, 200);
    assert.equal(done.body.receipt.TransactionState, "Purchased");
    assert.equal(done.body.receipt.Offers[0].OfferId, appStoreId);
    let profile = await profile0(backend.port, player);
    assert.equal(vbucks(profile, "Currency:MtxPurchased"), 2500);
    assert.equal(vbucks(profile, "Currency:MtxPurchaseBonus"), 300);
    assert.deepEqual(profile.stats.attributes.in_app_purchases.fulfillmentCounts, { core_mtx_2800: 1 });
    assert.equal(vbucks(await profile0(backend.port, other), "Currency:MtxPurchased"), 0);

    // Each page buys once.
    const again = purchaseIdOf((await open(appStoreId)).body);
    assert.equal((await complete(backend.port, again)).status, 200);
    assert.equal((await complete(backend.port, again)).status, 400);
    profile = await profile0(backend.port, player);
    assert.equal(vbucks(profile, "Currency:MtxPurchased"), 5000);

    // The client's receipt check has nothing left to give.
    const verified = await post(backend.port, `/fortnite/api/game/v2/profile/${player.accountId}/client/VerifyRealMoneyPurchase?profileId=profile0&rvn=-1`,
      player.token, { appStore: "EpicPurchasingService", receiptId: done.body.receipt.TransactionId, receiptInfo: "" });
    assert.equal(verified.status, 200);

    // An account's latest pages stay open, its oldest make way.
    const pages = [];
    for (let i = 0; i < 25; i++) pages.push(purchaseIdOf((await open(appStoreId)).body));
    assert.equal((await complete(backend.port, pages[0])).status, 400);
    assert.equal((await complete(backend.port, pages[10])).status, 200);

    // Off, no page and no purchase.
    const last = purchaseIdOf((await open(appStoreId)).body);
    await post(backend.port, "/admin/api/settings", undefined, { vbuckPacks: false });
    assert.equal((await open(appStoreId)).status, 403);
    assert.equal((await complete(backend.port, last)).status, 403);
  } finally {
    backend.close();
  }
});

// Core-Backend #248: the Battle Royale Starter Pack, a Season 3 real-money offer (store/currency.js).
const agent30 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.0-CL-3901517";
const agent351 = "Fortnite/4.20.0-4000805+++Fortnite+Release-3.5 Windows/10.0.17134.1.256.64bit";
const starterOf = (body) => currencyOf(body)?.catalogEntries.find((offer) => offer.offerId === "core_starter_br_s3");
const query = (port, accountId, token, profileId, userAgent) => send({ host: "127.0.0.1", port, method: "POST",
  path: `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=${profileId}&rvn=-1`,
  headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}")
  .then((response) => response.body.profileChanges[0].profile);
const owned = (profile, prefix) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase().startsWith(prefix.toLowerCase()));
const open = (port, id, userAgent) => as(port, `/purchase?showNavigation=true&namespace=fn&offers=${id}&analyticsSessionId=x`, undefined, userAgent);

test("the Starter Pack is in the Store tab on Season 3 builds only", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "StarterShopper");
    for (const [build, userAgent] of [["3.1", agent31], ["3.1.1", "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.1-CL-3917250"],
      ["3.2", "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.2-CL-3935073"], ["3.3", "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.3-CL-3942182"],
      ["3.5.1", agent351]]) {
      const offer = starterOf(await catalog(backend.port, player.token, userAgent));
      assert.ok(offer, build);
      assert.equal(offer.title, "Battle Royale Starter Pack", build);
      assert.equal(offer.prices[0].currencyType, "RealMoney", build);
      assert.ok(offer.appStoreId[1].startsWith(`core_starter_br_s3.${player.accountId}.`), build);
      assert.deepEqual(offer.metaInfo.map(({ key, value }) => `${key}=${value}`), ["MtxQuantity=600", "MtxBonus=100"], build);
    }
    // Not before Season 3 (1.8, 2.5), nor on 3.0, whose paks lack the Rogue Agent.
    for (const build of ["Release-1.8-CL-3724489", "Release-2.5-CL-3889387"]) {
      assert.equal(starterOf(await catalog(backend.port, player.token, `game=Fortnite, engine=UE4, build=++Fortnite+${build}`)), undefined, build);
    }
    assert.equal(starterOf(await catalog(backend.port, player.token, agent30)), undefined);

    // The catalog service prices it, $4.99.
    const id = starterOf(await catalog(backend.port, player.token, agent31)).appStoreId[1];
    const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?id=${id}&returnItemDetails=false`, await clientToken(backend.port))).body;
    assert.deepEqual([priced[id].price, priced[id].currencyCode, priced[id].title], [499, "USD", "Battle Royale Starter Pack"]);

    // The packs' admin setting turns it off too.
    await post(backend.port, "/admin/api/settings", undefined, { vbuckPacks: false });
    assert.equal(starterOf(await catalog(backend.port, player.token, agent31)), undefined);
  } finally {
    backend.close();
  }
});

test("buying the Starter Pack gives the Rogue Agent, the Catalyst and 600 V-Bucks once, and it can't be bought twice", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "StarterBuyer");
    const id = starterOf(await catalog(backend.port, player.token, agent31)).appStoreId[1];
    const page = await open(backend.port, id, agent31);
    assert.equal(page.status, 200);
    assert.match(page.body, /Battle Royale Starter Pack/);
    const second = purchaseIdOf((await open(backend.port, id, agent31)).body);

    const done = await complete(backend.port, purchaseIdOf(page.body));
    assert.equal(done.status, 200);
    assert.equal(done.body.receipt.TransactionState, "Purchased");
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent31);
    assert.equal(owned(athena, "AthenaCharacter:CID_090_Athena_Commando_M_Tactical").length, 1);
    assert.equal(owned(athena, "AthenaBackpack:BID_030_TacticalRogue").length, 1);
    const profile = await profile0(backend.port, player);
    assert.equal(vbucks(profile, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(profile, "Currency:MtxPurchaseBonus"), 100);
    assert.deepEqual(profile.stats.attributes.in_app_purchases.fulfillmentCounts, { core_starter_br_s3: 1 });

    // Gone from the Store tab; its page and a second Complete purchase (opened before) are refused, and nothing more is given.
    assert.equal(starterOf(await catalog(backend.port, player.token, agent31)), undefined);
    assert.equal((await open(backend.port, id, agent31)).status, 409);
    assert.equal((await complete(backend.port, second)).status, 409);
    assert.equal(vbucks(await profile0(backend.port, player), "Currency:MtxPurchased"), 500);

    // Another account still has it.
    const other = await userLogin(backend.port, "StarterOther");
    assert.ok(starterOf(await catalog(backend.port, other.token, agent31)));
  } finally {
    backend.close();
  }
});

test("the Starter Pack works on 3.5.1, whose V-Bucks are common_core's", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Starter351");
    const id = starterOf(await catalog(backend.port, player.token, agent351)).appStoreId[1];
    const done = await complete(backend.port, purchaseIdOf((await open(backend.port, id, agent351)).body));
    assert.equal(done.status, 200);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent351);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.deepEqual(core.stats.attributes.in_app_purchases.fulfillmentCounts, { core_starter_br_s3: 1 });
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent351);
    assert.equal(owned(athena, "AthenaCharacter:CID_090_Athena_Commando_M_Tactical").length, 1);
    assert.equal(owned(athena, "AthenaBackpack:BID_030_TacticalRogue").length, 1);
    assert.equal(starterOf(await catalog(backend.port, player.token, agent351)), undefined);
    assert.equal((await open(backend.port, id, agent351)).status, 409);
  } finally {
    backend.close();
  }
});

// Core-Backend #267: the Wingman Starter Pack, Season 4's, offered on a Season 4 build whose paks have Wingman and the
// Bogey Bag. 4.0's and 4.1's don't (they end at CID_126 and BID_049), so neither starter pack is in their Store tab.
const agent40 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.0-CL-4039451";
const agent41 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.1-CL-4053532";
test("#267: the Wingman Starter Pack is Season 4's, offered only where the build has Wingman and the Bogey Bag", async () => {
  const wingman = findRealMoneyOffer("core_starter_br_s4");
  assert.deepEqual([wingman.title, wingman.season, wingman.price, wingman.oncePerAccount], ["Wingman Starter Pack", 4, 499, true]);
  assert.deepEqual(wingman.cosmetics, ["AthenaCharacter:CID_139_Athena_Commando_M_FighterPilot", "AthenaBackpack:BID_056_FighterPilot"]);
  assert.deepEqual(wingman.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  for (const build of ["4039451", "4053532"]) {
    assert.equal(inBuild(build, () => lockerCosmeticId(wingman.cosmetics[0])), undefined, build);
    assert.equal(inBuild(build, () => isOffered(wingman, undefined)), false, build);
  }
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "WingmanShopper");
    for (const userAgent of [agent40, agent41, agent31]) {
      const offers = currencyOf(await catalog(backend.port, player.token, userAgent))?.catalogEntries ?? [];
      assert.ok(!offers.some((offer) => offer.offerId === "core_starter_br_s4"), userAgent);
      assert.equal(offers.some((offer) => offer.offerId === "core_starter_br_s3"), userAgent === agent31, userAgent);
    }
  } finally {
    backend.close();
  }
});

// Core-Backend #294: the Wingman Starter Pack bought on 4.4.1 (and 4.4.2) gives the Wingman and the Bogey Bag as well as the V-Bucks.
for (const [build, cl] of [["4.4.1", "4127312"], ["4.4.2", "4132537"]]) {
  test(`#294: buying the Wingman Starter Pack on ${build} puts the Wingman and the Bogey Bag in the locker`, async () => {
    const userAgent = `game=Fortnite, engine=UE4, build=++Fortnite+Release-${build}-CL-${cl}`;
    const backend = await startBackend();
    try {
      const player = await userLogin(backend.port, `Wingman${cl}`);
      const offer = currencyOf(await catalog(backend.port, player.token, userAgent))?.catalogEntries.find((o) => o.offerId === "core_starter_br_s4");
      assert.ok(offer, build);
      const done = await complete(backend.port, purchaseIdOf((await open(backend.port, offer.appStoreId[1], userAgent)).body));
      assert.equal(done.status, 200);
      const athena = await query(backend.port, player.accountId, player.token, "athena", userAgent);
      assert.equal(owned(athena, "AthenaCharacter:CID_139_Athena_Commando_M_FighterPilot").length, 1, build);
      assert.equal(owned(athena, "AthenaBackpack:BID_056_FighterPilot").length, 1, build);
      assert.equal(vbucks(await profile0(backend.port, player), "Currency:MtxPurchased"), 500);
    } finally {
      backend.close();
    }
  });
}

test("#294: the Wingman Starter Pack's cosmetics survive an account that already has a Season 3 or Season 4 locker", async () => {
  const agent441 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.4.1-CL-4127312";
  const backend = await startBackend();
  try {
    for (const [name, first] of [["Wingman3Then4", agent351], ["Wingman4Then4", agent441]]) {
      const player = await userLogin(backend.port, name);
      await query(backend.port, player.accountId, player.token, "athena", first);
      const offer = currencyOf(await catalog(backend.port, player.token, agent441))?.catalogEntries.find((o) => o.offerId === "core_starter_br_s4");
      const done = await complete(backend.port, purchaseIdOf((await open(backend.port, offer.appStoreId[1], agent441)).body));
      assert.equal(done.status, 200);
      const athena = await query(backend.port, player.accountId, player.token, "athena", agent441);
      assert.equal(owned(athena, "AthenaCharacter:CID_139_Athena_Commando_M_FighterPilot").length, 1, name);
      assert.equal(owned(athena, "AthenaBackpack:BID_056_FighterPilot").length, 1, name);
    }
  } finally {
    backend.close();
  }
});


// Core-Backend #294: a Battle Royale client doesn't hear of the purchase's athena change (it never subscribes to STOMP
// there), so the next command on another profile brings athena along, as it does the V-Bucks.
test("#294: after a Starter Pack purchase the client's next profile command brings the new cosmetics along", async () => {
  const agent441 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.4.1-CL-4127312";
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "WingmanCatchUp");
    const run = (profileId, command) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
      headers: { "User-Agent": agent441, Authorization: `bearer ${player.token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}").then((r) => r.body);
    await run("athena", "QueryProfile");
    await run("common_core", "QueryProfile");
    const offer = currencyOf(await catalog(backend.port, player.token, agent441)).catalogEntries.find((o) => o.offerId === "core_starter_br_s4");
    await complete(backend.port, purchaseIdOf((await open(backend.port, offer.appStoreId[1], agent441)).body));
    const verify = await run("common_core", "VerifyRealMoneyPurchase");
    const athena = verify.multiUpdate?.find((update) => update.profileId === "athena");
    assert.ok(athena, "athena comes along");
    const items = Object.values(athena.profileChanges[0].profile.items);
    assert.ok(items.some((item) => item.templateId.toLowerCase() === "athenacharacter:cid_139_athena_commando_m_fighterpilot"));
    assert.ok(items.some((item) => item.templateId.toLowerCase() === "athenabackpack:bid_056_fighterpilot"));
    // Once: the next command doesn't send it again.
    assert.equal((await run("common_core", "QueryProfile")).multiUpdate?.some((update) => update.profileId === "athena") ?? false, false);
  } finally {
    backend.close();
  }
});

// Core-Backend #248: a bought Starter Pack left the Store tab only after a restart. The client keeps its catalog until the
// refresh is due and checks each offer's requirements against the profile whenever it lists the tab (ListMtxPackages,
// store/currency.js offerRequirements), so the pack carries DenyOnFulfillment of its own id, and the purchase's
// fulfillment count reaches the client in its VerifyRealMoneyPurchase response.
const fulfillmentCount = (profile, id) => profile?.stats?.attributes?.in_app_purchases?.fulfillmentCounts?.[id] ?? 0;
// The client's check (4.4.2 0x8465C0) of DenyOnFulfillment, the only requirement type these offers use.
const passes = (offer, profile) => offer.requirements.every(({ requirementType, requiredId, minQuantity }) => {
  assert.equal(requirementType, "DenyOnFulfillment");
  return fulfillmentCount(profile, requiredId) < minQuantity;
});
const agent441 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.4.1-CL-4127312";
for (const [build, userAgent, profileId, offerId] of [["3.1", agent31, "profile0", "core_starter_br_s3"],
  ["3.5.1", agent351, "common_core", "core_starter_br_s3"], ["4.4.1", agent441, "common_core", "core_starter_br_s4"]]) {
  test(`#248: on ${build} the bought Starter Pack leaves the Store tab's catalog the client already has`, async () => {
    const backend = await startBackend();
    try {
      const player = await userLogin(backend.port, `Gone${build.replaceAll(".", "")}`);
      const run = (command) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=${rvn}`,
        headers: { "User-Agent": userAgent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}").then((r) => r.body);
      let rvn = -1;
      const login = await run("QueryProfile");
      rvn = login.profileRevision;
      const held = login.profileChanges[0].profile;

      const store = currencyOf(await catalog(backend.port, player.token, userAgent));
      const offer = store.catalogEntries.find((o) => o.offerId === offerId);
      assert.deepEqual(offer.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: offerId, minQuantity: 1 }]);
      // The V-Bucks packs can be bought again and again: no requirements.
      assert.ok(store.catalogEntries.filter((o) => o.offerId.startsWith("core_mtx_")).every((o) => o.requirements.length === 0));
      assert.equal(passes(offer, held), true);

      await complete(backend.port, purchaseIdOf((await open(backend.port, offer.appStoreId[1], userAgent)).body));
      // The client's check after the purchase flow, from the revision it holds: the profile comes back with the count.
      const verify = await run("VerifyRealMoneyPurchase");
      assert.equal(verify.profileId, profileId);
      const updated = verify.profileChanges[0].profile;
      assert.equal(verify.profileChanges[0].changeType, "fullProfileUpdate");
      assert.equal(fulfillmentCount(updated, offerId), 1);
      // The offer in the catalog the client already holds now fails its requirement, so the tab leaves it out.
      assert.equal(passes(offer, updated), false);
      assert.ok(store.catalogEntries.filter((o) => o.offerId.startsWith("core_mtx_")).every((o) => passes(o, updated)));
    } finally {
      backend.close();
    }
  });
}

// Core-Backend #323: the Ace Pack, Season 5's, offered on a Season 5 build whose paks have The Ace and the Swag Bag (5.30
// on; 5.0's to 5.21's have neither), in the Store tab's CurrencyStorefront with the V-Bucks packs.
const agent442 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-4.4.2-CL-4132537";
const agent521 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-5.21-CL-4288479";
const agent530 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-5.30-CL-4305896";
const agent540 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-5.40-CL-4352937";
const aceCosmetics = ["AthenaCharacter:CID_195_Athena_Commando_F_Bling", "AthenaBackpack:BID_101_BlingFemale"];
const aceOf = (body) => currencyOf(body)?.catalogEntries.find((offer) => offer.offerId === "core_starter_br_s5");
test("#323: the Ace Pack is Season 5's, in the Store tab from 5.30, the first build with The Ace and the Swag Bag", async () => {
  const ace = findRealMoneyOffer("core_starter_br_s5");
  assert.deepEqual([ace.title, ace.season, ace.price, ace.currencyCode, ace.oncePerAccount], ["The Ace Pack", 5, 499, "USD", true]);
  assert.deepEqual(ace.cosmetics, aceCosmetics);
  assert.deepEqual(ace.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  for (const build of ["4214610", "4240749", "4288479"]) {
    assert.equal(inBuild(build, () => lockerCosmeticId(aceCosmetics[0])), undefined, build);
    assert.equal(inBuild(build, () => lockerCosmeticId(aceCosmetics[1])), undefined, build);
    assert.equal(inBuild(build, () => isOffered(ace, undefined)), false, build);
  }
  for (const build of ["4305896", "4352937"]) assert.equal(inBuild(build, () => isOffered(ace, undefined)), true, build);

  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "AceShopper");
    for (const userAgent of [agent530, agent540]) {
      const offer = aceOf(await catalog(backend.port, player.token, userAgent));
      assert.ok(offer, userAgent);
      assert.equal(offer.title, "The Ace Pack");
      assert.equal(offer.prices[0].currencyType, "RealMoney");
      assert.ok(offer.appStoreId[1].startsWith(`core_starter_br_s5.${player.accountId}.`));
      assert.deepEqual(offer.metaInfo.map(({ key, value }) => `${key}=${value}`), ["MtxQuantity=600", "MtxBonus=100"]);
      assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_CID_195_Athena_Commando_F_Bling.DA_Featured_CID_195_Athena_Commando_F_Bling");
      assert.deepEqual(offer.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: "core_starter_br_s5", minQuantity: 1 }]);
      // The season's one starter pack: the earlier seasons' aren't sold beside it.
      const ids = currencyOf(await catalog(backend.port, player.token, userAgent)).catalogEntries.map((entry) => entry.offerId);
      assert.ok(!ids.includes("core_starter_br_s3") && !ids.includes("core_starter_br_s4"), userAgent);
    }
    // Not on 5.21, whose paks lack both cosmetics, nor in Season 4 (4.4.2 sells the Wingman's) or Season 3.
    assert.equal(aceOf(await catalog(backend.port, player.token, agent521)), undefined);
    assert.equal(aceOf(await catalog(backend.port, player.token, agent442)), undefined);
    assert.equal(aceOf(await catalog(backend.port, player.token, agent31)), undefined);

    // The catalog service prices it, $4.99.
    const id = aceOf(await catalog(backend.port, player.token, agent530)).appStoreId[1];
    const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?id=${id}&returnItemDetails=false`, await clientToken(backend.port), agent530)).body;
    assert.deepEqual([priced[id].price, priced[id].currencyCode, priced[id].title], [499, "USD", "The Ace Pack"]);

    // The packs' admin setting turns it off too.
    await post(backend.port, "/admin/api/settings", undefined, { vbuckPacks: false });
    assert.equal(aceOf(await catalog(backend.port, player.token, agent530)), undefined);
  } finally {
    backend.close();
  }
});

for (const [build, userAgent] of [["5.30", agent530], ["5.40", agent540]]) {
  test(`#323: buying the Ace Pack on ${build} gives The Ace, the Swag Bag and 600 V-Bucks once, and it can't be bought twice`, async () => {
    const backend = await startBackend();
    try {
      const player = await userLogin(backend.port, `AceBuyer${build.replace(".", "")}`);
      const id = aceOf(await catalog(backend.port, player.token, userAgent)).appStoreId[1];
      const page = await open(backend.port, id, userAgent);
      assert.equal(page.status, 200);
      assert.match(page.body, /The Ace Pack/);
      const second = purchaseIdOf((await open(backend.port, id, userAgent)).body);

      const done = await complete(backend.port, purchaseIdOf(page.body));
      assert.equal(done.status, 200);
      assert.equal(done.body.receipt.TransactionState, "Purchased");
      const athena = await query(backend.port, player.accountId, player.token, "athena", userAgent);
      for (const templateId of aceCosmetics) assert.equal(owned(athena, templateId).length, 1, templateId);
      const core = await query(backend.port, player.accountId, player.token, "common_core", userAgent);
      assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
      assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
      assert.deepEqual(core.stats.attributes.in_app_purchases.fulfillmentCounts, { core_starter_br_s5: 1 });

      // Gone from the Store tab; its page and a second Complete purchase (opened before) are refused, and nothing more is given.
      assert.equal(aceOf(await catalog(backend.port, player.token, userAgent)), undefined);
      assert.equal((await open(backend.port, id, userAgent)).status, 409);
      assert.equal((await complete(backend.port, second)).status, 409);
      assert.equal(vbucks(await query(backend.port, player.accountId, player.token, "common_core", userAgent), "Currency:MtxPurchased"), 500);

      // Another account still has it.
      const other = await userLogin(backend.port, `AceOther${build.replace(".", "")}`);
      assert.ok(aceOf(await catalog(backend.port, other.token, userAgent)));
    } finally {
      backend.close();
    }
  });
}

// Core-Backend #356: the Summit Striker Pack, Season 6's, on a Season 6 build whose paks have Summit Striker and Top Notch
// (6.20 on), all season, as the Wingman's and The Ace's; The Ace Pack on the Season 6 builds without them (6.00 to 6.10).
// A 6.30 player who had bought The Ace Pack in Season 5 saw no starter pack while the pack was dated 6 November on the
// replay (EA36-OGFN's report on #356).
const agent602 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.02-CL-4461277";
const agent610 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.10-CL-4480234";
const agent620 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.20-CL-4497486";
const agent621 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.21-CL-4526925";
const agent622 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.22-CL-4543176";
const agent630 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.30-CL-4573096";
const agent631 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-6.31-CL-4573279";
const summitCosmetics = ["AthenaCharacter:CID_253_Athena_Commando_M_MilitaryFashion2", "AthenaBackpack:BID_134_MilitaryFashion"];
const summitOf = (body) => currencyOf(body)?.catalogEntries.find((offer) => offer.offerId === "core_starter_br_s6");
test("#356: the Summit Striker Pack is Season 6's on 6.20 and later, all season; The Ace Pack on 6.00 to 6.10", async () => {
  const summit = findRealMoneyOffer("core_starter_br_s6");
  assert.deepEqual([summit.title, summit.season, summit.price, summit.currencyCode, summit.oncePerAccount], ["The Summit Striker Pack", 6, 499, "USD", true]);
  assert.deepEqual(summit.cosmetics, summitCosmetics);
  assert.deepEqual(summit.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  for (const build of ["4402180", "4480234"]) assert.equal(inBuild(build, () => lockerCosmeticId(summitCosmetics[0])), undefined, build);
  for (const build of ["4497486", "4526925", "4543176", "4573096", "4573279"]) {
    for (const templateId of summitCosmetics) assert.ok(inBuild(build, () => lockerCosmeticId(templateId)), `${build} ${templateId}`);
  }

  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SummitShopper");
    const offered = async (userAgent, who = player) => currencyOf(await catalog(backend.port, who.token, userAgent)).catalogEntries
      .map((entry) => entry.offerId).filter((id) => id.startsWith("core_starter_"));

    // Whatever day the replay stands at: the Summit Striker Pack on 6.20 to 6.31, The Ace Pack on 6.02 and 6.10.
    for (const start of ["2026-11-12", "2026-09-01", null]) {
      assert.equal((await post(backend.port, "/admin/api/events/config", undefined, { seasonStarts: { 6: start } })).status, 200);
      for (const userAgent of [agent620, agent621, agent622, agent630, agent631]) assert.deepEqual(await offered(userAgent), ["core_starter_br_s6"], `${start} ${userAgent}`);
      for (const userAgent of [agent602, agent610]) assert.deepEqual(await offered(userAgent), ["core_starter_br_s5"], `${start} ${userAgent}`);
    }
    for (const userAgent of [agent621, agent630, agent631]) {
      const offer = summitOf(await catalog(backend.port, player.token, userAgent));
      assert.equal(offer.title, "The Summit Striker Pack");
      assert.equal(offer.prices[0].currencyType, "RealMoney");
      assert.deepEqual(offer.metaInfo.map(({ key, value }) => `${key}=${value}`), ["MtxQuantity=600", "MtxBonus=100"]);
      assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_CID_253_Athena_Commando_M_MilitaryFashion2.DA_Featured_CID_253_Athena_Commando_M_MilitaryFashion2");
      assert.deepEqual(offer.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: "core_starter_br_s6", minQuantity: 1 }]);
    }
    // Season 5 keeps its Ace Pack.
    assert.deepEqual(await offered(agent540), ["core_starter_br_s5"]);

    // A player who bought The Ace Pack on 5.40 still gets the Summit Striker Pack on 6.30 (and nothing more on 6.10).
    const aceOwner = await userLogin(backend.port, "AceOwner356");
    const aceId = aceOf(await catalog(backend.port, aceOwner.token, agent540)).appStoreId[1];
    assert.equal((await complete(backend.port, purchaseIdOf((await open(backend.port, aceId, agent540)).body))).status, 200);
    assert.deepEqual(await offered(agent630, aceOwner), ["core_starter_br_s6"]);
    assert.deepEqual(await offered(agent610, aceOwner), []);

    // Bought on 6.21: Summit Striker, Top Notch and 600 V-Bucks, once.
    const id = summitOf(await catalog(backend.port, player.token, agent621)).appStoreId[1];
    const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?id=${id}&returnItemDetails=false`, await clientToken(backend.port), agent621)).body;
    assert.deepEqual([priced[id].price, priced[id].currencyCode, priced[id].title], [499, "USD", "The Summit Striker Pack"]);
    const page = await open(backend.port, id, agent621);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent621);
    for (const templateId of summitCosmetics) assert.equal(owned(athena, templateId).length, 1, templateId);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent621);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.equal(summitOf(await catalog(backend.port, player.token, agent621)), undefined);
  } finally {
    backend.close();
  }
});

// Core-Backend #385: the Cobalt Pack, Season 7's, on a Season 7 build whose paks have Cobalt and the Reinforced Backplate
// (7.20 on), all season; 7.00 and 7.10, without them, offer no starter pack, as before.
const agent700s = "Fortnite/++Fortnite+Release-7.00-CL-4629139 Windows/10.0.19045.1.256.64bit";
const agent710s = "Fortnite/++Fortnite+Release-7.10-CL-4667333 Windows/10.0.19045.1.256.64bit";
const agent720s = "Fortnite/++Fortnite+Release-7.20-CL-4727874 Windows/10.0.19045.1.256.64bit";
const cobaltCosmetics = ["AthenaCharacter:CID_327_Athena_Commando_M_BlueMystery", "AthenaBackpack:BID_203_BlueMystery"];
const cobaltOf = (body) => currencyOf(body)?.catalogEntries.find((offer) => offer.offerId === "core_starter_br_s7");
test("#385: the Cobalt Pack is Season 7's on 7.20, all season; 7.00 and 7.10 offer none", async () => {
  const cobalt = findRealMoneyOffer("core_starter_br_s7");
  assert.deepEqual([cobalt.title, cobalt.season, cobalt.price, cobalt.currencyCode, cobalt.oncePerAccount], ["The Cobalt Pack", 7, 499, "USD", true]);
  assert.deepEqual(cobalt.cosmetics, cobaltCosmetics);
  assert.deepEqual(cobalt.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  for (const build of ["4629139", "4667333"]) assert.equal(inBuild(build, () => lockerCosmeticId(cobaltCosmetics[0])), undefined, build);
  for (const templateId of cobaltCosmetics) assert.ok(inBuild("4727874", () => lockerCosmeticId(templateId)), templateId);

  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "CobaltShopper");
    const offered = async (userAgent, who = player) => currencyOf(await catalog(backend.port, who.token, userAgent)).catalogEntries
      .map((entry) => entry.offerId).filter((id) => id.startsWith("core_starter_"));

    // Whatever day the replay stands at: the Cobalt Pack on 7.20, none on 7.00 and 7.10; Season 6 keeps the Summit Striker's.
    for (const start of ["2026-11-12", "2026-09-01", null]) {
      assert.equal((await post(backend.port, "/admin/api/events/config", undefined, { seasonStarts: { 7: start } })).status, 200);
      assert.deepEqual(await offered(agent720s), ["core_starter_br_s7"], `${start}`);
      for (const userAgent of [agent700s, agent710s]) assert.deepEqual(await offered(userAgent), [], `${start} ${userAgent}`);
    }
    assert.deepEqual(await offered(agent631), ["core_starter_br_s6"]);
    const offer = cobaltOf(await catalog(backend.port, player.token, agent720s));
    assert.equal(offer.title, "The Cobalt Pack");
    assert.equal(offer.prices[0].currencyType, "RealMoney");
    assert.deepEqual(offer.metaInfo.map(({ key, value }) => `${key}=${value}`), ["MtxQuantity=600", "MtxBonus=100"]);
    assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_CID_327_Athena_Commando_M_BlueMystery.DA_Featured_CID_327_Athena_Commando_M_BlueMystery");
    assert.deepEqual(offer.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: "core_starter_br_s7", minQuantity: 1 }]);

    // Bought on 7.20: Cobalt, the Reinforced Backplate and 600 V-Bucks, once.
    const id = offer.appStoreId[1];
    const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?id=${id}&returnItemDetails=false`, await clientToken(backend.port), agent720s)).body;
    assert.deepEqual([priced[id].price, priced[id].currencyCode, priced[id].title], [499, "USD", "The Cobalt Pack"]);
    const page = await open(backend.port, id, agent720s);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent720s);
    for (const templateId of cobaltCosmetics) assert.equal(owned(athena, templateId).length, 1, templateId);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent720s);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.equal(cobaltOf(await catalog(backend.port, player.token, agent720s)), undefined);
    assert.equal((await open(backend.port, id, agent720s)).status, 409);
  } finally {
    backend.close();
  }
});

// Core-Backend #409: the Laguna Pack, Season 8's, on a Season 8 build whose paks have Laguna, the Pineapple Strummer and the
// Pineapple wrap (8.20), all season; 8.00, without them, offers The Cobalt Pack, which Epic sold until 12 March 2019.
const agent800s = "Fortnite/++Fortnite+Release-8.00-CL-5203069 Windows/10.0.19045.1.256.64bit";
const agent820s = "Fortnite/++Fortnite+Release-8.20-CL-5625478 Windows/10.0.19045.1.256.64bit";
const lagunaCosmetics = ["AthenaCharacter:CID_367_Athena_Commando_F_Tropical", "AthenaBackpack:BID_231_TropicalFemale", "AthenaItemWrap:Wrap_033_TropicalGirl"];
const lagunaOf = (body) => currencyOf(body)?.catalogEntries.find((offer) => offer.offerId === "core_starter_br_s8");
test("#409: the Laguna Pack is Season 8's on 8.20, all season; 8.00 offers The Cobalt Pack", async () => {
  const laguna = findRealMoneyOffer("core_starter_br_s8");
  assert.deepEqual([laguna.title, laguna.season, laguna.price, laguna.currencyCode, laguna.oncePerAccount], ["The Laguna Pack", 8, 499, "USD", true]);
  assert.deepEqual(laguna.cosmetics, lagunaCosmetics);
  assert.deepEqual(laguna.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  assert.equal(inBuild("5203069", () => lockerCosmeticId(lagunaCosmetics[0])), undefined);
  for (const templateId of lagunaCosmetics) assert.ok(inBuild("5625478", () => lockerCosmeticId(templateId)), templateId);

  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "LagunaShopper");
    const offered = async (userAgent, who = player) => currencyOf(await catalog(backend.port, who.token, userAgent)).catalogEntries
      .map((entry) => entry.offerId).filter((id) => id.startsWith("core_starter_"));

    // Whatever day the replay stands at: the Laguna Pack on 8.20, The Cobalt Pack on 8.00; Season 7 keeps the Cobalt Pack.
    for (const start of ["2026-11-12", "2026-09-01", null]) {
      assert.equal((await post(backend.port, "/admin/api/events/config", undefined, { seasonStarts: { 8: start } })).status, 200);
      assert.deepEqual(await offered(agent820s), ["core_starter_br_s8"], `${start}`);
      assert.deepEqual(await offered(agent800s), ["core_starter_br_s7"], `${start}`);
    }
    assert.deepEqual(await offered(agent720s), ["core_starter_br_s7"]);
    const offer = lagunaOf(await catalog(backend.port, player.token, agent820s));
    assert.equal(offer.title, "The Laguna Pack");
    assert.equal(offer.prices[0].currencyType, "RealMoney");
    assert.deepEqual(offer.metaInfo.map(({ key, value }) => `${key}=${value}`), ["MtxQuantity=600", "MtxBonus=100"]);
    assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_CID_367_Athena_Commando_F_Tropical.DA_Featured_CID_367_Athena_Commando_F_Tropical");
    assert.deepEqual(offer.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: "core_starter_br_s8", minQuantity: 1 }]);

    // A player who bought The Cobalt Pack on 7.20 still gets the Laguna Pack on 8.20 (and nothing on 8.00).
    const cobaltOwner = await userLogin(backend.port, "CobaltOwner409");
    const cobaltId = cobaltOf(await catalog(backend.port, cobaltOwner.token, agent720s)).appStoreId[1];
    assert.equal((await complete(backend.port, purchaseIdOf((await open(backend.port, cobaltId, agent720s)).body))).status, 200);
    assert.deepEqual(await offered(agent820s, cobaltOwner), ["core_starter_br_s8"]);
    assert.deepEqual(await offered(agent800s, cobaltOwner), []);

    // Bought on 8.20: Laguna, the Pineapple Strummer, the Pineapple wrap and 600 V-Bucks, once.
    const id = offer.appStoreId[1];
    const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?id=${id}&returnItemDetails=false`, await clientToken(backend.port), agent820s)).body;
    assert.deepEqual([priced[id].price, priced[id].currencyCode, priced[id].title], [499, "USD", "The Laguna Pack"]);
    const page = await open(backend.port, id, agent820s);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent820s);
    for (const templateId of lagunaCosmetics) assert.equal(owned(athena, templateId).length, 1, templateId);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent820s);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.equal(lagunaOf(await catalog(backend.port, player.token, agent820s)), undefined);
    assert.equal((await open(backend.port, id, agent820s)).status, 409);
  } finally {
    backend.close();
  }
});

// Core-Backend #356: the Deep Freeze Bundle, a Season 6 real-money pack (Frostbite, Freezing Point, Chill-Axe, Cold Front and
// 1,000 V-Bucks, $14.99), on sale from 14 November 2018 on Season 6's replay, on the builds whose paks have its items.
const freezeCosmetics = ["AthenaCharacter:CID_261_Athena_Commando_M_RaptorArcticCamo", "AthenaBackpack:BID_142_RaptorArcticCamo",
  "AthenaPickaxe:Pickaxe_ID_097_RaptorArcticCamo", "AthenaGlider:Glider_ID_074_RaptorArcticCamo"];
const freezeOf = (body) => currencyOf(body)?.catalogEntries.find((offer) => offer.offerId === "core_bundle_br_deepfreeze");
test("#356: the Deep Freeze Bundle is sold at once on 6.30 and 6.31, from 14 November on the replay on 6.20 to 6.22", async () => {
  const bundle = findRealMoneyOffer("core_bundle_br_deepfreeze");
  assert.deepEqual([bundle.title, bundle.season, bundle.price, bundle.currencyCode, bundle.oncePerAccount], ["Deep Freeze Bundle", 6, 1499, "USD", true]);
  // Last sale day 23 January 2019 (the window ends at the start of the 24th).
  assert.deepEqual(bundle.sold, [{ season: 6, from: Date.UTC(2018, 10, 14), until: Date.UTC(2019, 0, 24) }]);
  assert.deepEqual(bundle.cosmetics, freezeCosmetics);
  assert.deepEqual(bundle.grants, [{ templateId: "Currency:MtxPurchased", quantity: 1000 }]);
  for (const build of ["4402180", "4480234"]) assert.equal(inBuild(build, () => lockerCosmeticId(freezeCosmetics[0])), undefined, build);

  // Epic's moments: 6.20 to 6.22 (released before 14 November) offer it only from that day on the replay; 6.30 and 6.31
  // (released on and after it) offer it whatever day the replay stands at.
  const day = 24 * 60 * 60 * 1000;
  const states = (build) => inBuild(build, () => {
    const out = [];
    for (let at = Date.parse("2026-01-01T12:00:00Z"); at < Date.parse("2026-01-01T12:00:00Z") + 120 * day; at += day) {
      out.push([seasonMoment(new Date(at), null, 6).toISOString().slice(0, 10), isOffered(bundle, undefined, new Date(at))]);
    }
    return out;
  });
  for (const build of ["4573096", "4573279"]) assert.ok(states(build).every(([, offered]) => offered), build);
  for (const build of ["4497486", "4526925", "4543176"]) {
    const seen = states(build);
    assert.ok(seen.some(([moment, offered]) => moment < "2018-11-14" && !offered), build);
    assert.ok(seen.some(([moment, offered]) => moment === "2018-11-14" && offered), build);
    for (const [moment, offered] of seen) assert.equal(offered, moment >= "2018-11-14", `${build} ${moment}`);
  }
  for (const build of ["4402180", "4480234"]) assert.ok(states(build).every(([, offered]) => !offered), build);

  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "FreezeShopper");
    // A start 50 days back puts today's replay at 16 November; 3 days back, at 30 September.
    const startOf = (daysAgo) => new Date(Date.now() - daysAgo * day).toISOString().slice(0, 10);
    assert.equal((await post(backend.port, "/admin/api/events/config", undefined, { seasonStarts: { 6: startOf(3) } })).status, 200);
    // 6.30 and 6.31 show it at once; 6.20 to 6.22 wait for the replay to reach 14 November.
    for (const userAgent of [agent630, agent631]) assert.equal(freezeOf(await catalog(backend.port, player.token, userAgent))?.title, "Deep Freeze Bundle", userAgent);
    for (const userAgent of [agent620, agent621, agent622]) assert.equal(freezeOf(await catalog(backend.port, player.token, userAgent)), undefined, userAgent);
    assert.equal((await post(backend.port, "/admin/api/events/config", undefined, { seasonStarts: { 6: startOf(50) } })).status, 200);
    for (const userAgent of [agent620, agent621, agent622, agent630, agent631]) {
      const offer = freezeOf(await catalog(backend.port, player.token, userAgent));
      assert.equal(offer.title, "Deep Freeze Bundle", userAgent);
      assert.deepEqual(offer.metaInfo.map(({ key, value }) => `${key}=${value}`), ["MtxQuantity=1000", "MtxBonus=0"]);
      assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_CID_TBD_Athena_Commando_M_RaptorArcticCamo_Bundle.DA_Featured_CID_TBD_Athena_Commando_M_RaptorArcticCamo_Bundle");
    }
    for (const userAgent of [agent602, agent610]) assert.equal(freezeOf(await catalog(backend.port, player.token, userAgent)), undefined);

    const id = freezeOf(await catalog(backend.port, player.token, agent630)).appStoreId[1];
    const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?id=${id}&returnItemDetails=false`, await clientToken(backend.port), agent630)).body;
    assert.deepEqual([priced[id].price, priced[id].currencyCode, priced[id].title], [1499, "USD", "Deep Freeze Bundle"]);
    const page = await open(backend.port, id, agent630);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent630);
    for (const templateId of freezeCosmetics) assert.equal(owned(athena, templateId).length, 1, templateId);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent630);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 1000);
    assert.equal(freezeOf(await catalog(backend.port, player.token, agent630)), undefined);
  } finally {
    backend.close();
  }
});

test("#447: Season 9 offers Laguna until Wilde is available and grants the Wilde Pack once", async () => {
  const wilde = findRealMoneyOffer("core_starter_br_s9");
  const laguna = findRealMoneyOffer("core_starter_br_s8");
  for (const [cl, hasWilde] of [["6337466", false], ["6428087", false], ["6639283", true],
    ["6822798", true], ["6922310", true], ["7095426", true]]) {
    assert.equal(inBuild(cl, () => isOffered(wilde)), hasWilde, cl);
    assert.equal(inBuild(cl, () => isOffered(laguna)), !hasWilde, cl);
  }
  assert.equal(inBuild("6165369", () => isOffered(wilde)), false);

  const backend = await startBackend();
  const agent = "Fortnite/++Fortnite+Release-9.10-CL-6639283 Windows/10.0.19045.1.256.64bit";
  try {
    const player = await userLogin(backend.port, "WildeShopper");
    const offer = currencyOf(await catalog(backend.port, player.token, agent)).catalogEntries.find((entry) => entry.offerId === wilde.offerId);
    const id = offer.appStoreId[1];
    assert.deepEqual([wilde.price, wilde.currencyCode, offer.title], [499, "USD", "The Wilde Pack"]);
    const page = await open(backend.port, id, agent);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent);
    assert.equal(owned(athena, "AthenaCharacter:CID_420_Athena_Commando_F_WhiteTiger").length, 1);
    assert.equal(owned(athena, "AthenaBackpack:BID_277_WhiteTiger").length, 1);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.equal((await open(backend.port, id, agent)).status, 409);
  } finally {
    backend.close();
  }
});

test("#459: Season X offers The Red Strike Pack on 10.00 to 10.31 in The Wilde Pack's place and grants it once", async () => {
  const redStrike = findRealMoneyOffer("core_starter_br_s10");
  const wilde = findRealMoneyOffer("core_starter_br_s9");
  assert.deepEqual([redStrike.title, redStrike.season, redStrike.price, redStrike.currencyCode, redStrike.oncePerAccount],
    ["The Red Strike Pack", 10, 499, "USD", true]);
  for (const cl of ["7704164", "7955722", "8456527", "8569414", "8723043"]) {
    assert.equal(inBuild(cl, () => isOffered(redStrike)), true, cl);
    assert.equal(inBuild(cl, () => isOffered(wilde)), false, cl);
  }
  for (const cl of ["7095426", "7609292"]) assert.equal(inBuild(cl, () => isOffered(redStrike)), false, cl);
  assert.equal(inBuild("7609292", () => isOffered(wilde)), true);

  const backend = await startBackend();
  const agent = "Fortnite/++Fortnite+Release-10.10-CL-7955722 Windows/10.0.19045.1.256.64bit";
  try {
    const player = await userLogin(backend.port, "RedStrikeShopper");
    const offer = currencyOf(await catalog(backend.port, player.token, agent)).catalogEntries.find((entry) => entry.offerId === redStrike.offerId);
    assert.deepEqual([offer.title, offer.displayAssetPath], ["The Red Strike Pack",
      "/Game/Catalog/DisplayAssets/DA_Featured_CID_384_Athena_Commando_M_StreetAssasin.DA_Featured_CID_384_Athena_Commando_M_StreetAssasin"]);
    const id = offer.appStoreId[1];
    const page = await open(backend.port, id, agent);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena", agent);
    assert.equal(owned(athena, "AthenaCharacter:CID_384_Athena_Commando_M_StreetAssassin").length, 1);
    assert.equal(owned(athena, "AthenaBackpack:BID_247_StreetAssassin").length, 1);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.equal((await open(backend.port, id, agent)).status, 409);
  } finally {
    backend.close();
  }
});

test("#534, #537: 12.21 sells The Iris Pack and the Slurp Legends Pack in the Limited Time Offers section (BRStarterKits), each granted once", async () => {
  const agent = "Fortnite/++Fortnite+Release-12.21-CL-12353830 Windows/10.0.19045.1.256.64bit";
  const starterKitsOf = (body) => body.storefronts.find((storefront) => storefront.name === "BRStarterKits");
  const day = 24 * 60 * 60 * 1000;
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "IrisShopper");
    // A start 34 days back puts today's replay at 25 March 2020, inside the Slurp Legends Pack's days.
    const start = new Date(Date.now() - 34 * day).toISOString().slice(0, 10);
    assert.equal((await post(backend.port, "/admin/api/events/config", undefined, { seasonStarts: { 12: start } })).status, 200);
    const entries = starterKitsOf(await catalog(backend.port, player.token, agent)).catalogEntries;
    const iris = entries.find((entry) => entry.offerId === "core_starter_br_s12");
    assert.deepEqual([iris.title, iris.prices[0].currencyType, iris.displayAssetPath], ["Iris Pack", "RealMoney",
      "/Game/Catalog/DisplayAssets/DA_Featured_HoodieBandit_Bundle.DA_Featured_HoodieBandit_Bundle"]);
    // #548: the details screen's heading is the display asset's ShortDescription, which a titled offer takes from its entry;
    // the 500 + 100 BONUS row is MtxQuantity/MtxBonus.
    assert.equal(iris.shortDescription, '<text color="FFFFFFFF" fontface="black" size="20" Case="AllCaps">Keep the competition in your sights with the Iris Pack.</>\r\nIncludes the following:');
    assert.deepEqual(iris.metaInfo, [{ key: "MtxQuantity", value: "600" }, { key: "MtxBonus", value: "100" }]);
    const slurp = entries.find((entry) => entry.offerId === "core_bundle_br_slurplegends");
    assert.deepEqual([slurp.title, slurp.offerType, slurp.prices[0].currencyType, slurp.prices[0].finalPrice, slurp.itemGrants.length],
      ["Slurp Legends Pack", "StaticPrice", "MtxCurrency", 2000, 3]);

    const page = await open(backend.port, iris.appStoreId[1], agent);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    let athena = await query(backend.port, player.accountId, player.token, "athena", agent);
    for (const templateId of ["AthenaCharacter:CID_674_Athena_Commando_F_HoodieBandit", "AthenaBackpack:BID_457_HoodieBandit",
      "AthenaPickaxe:Pickaxe_ID_343_HoodieBanditFemale"]) assert.equal(owned(athena, templateId).length, 1, templateId);
    const core = await query(backend.port, player.accountId, player.token, "common_core", agent);
    assert.equal(vbucks(core, "Currency:MtxPurchased"), 500);
    assert.equal(vbucks(core, "Currency:MtxPurchaseBonus"), 100);
    assert.equal((await open(backend.port, iris.appStoreId[1], agent)).status, 409);

    assert.equal((await post(backend.port, `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity: 2000 })).status, 200);
    const buy = () => {
      const body = JSON.stringify({ offerId: slurp.offerId, purchaseQuantity: 1, currency: "MtxCurrency", currencySubType: "", expectedPrice: 2000 });
      return send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${player.accountId}/client/PurchaseCatalogEntry?profileId=common_core&rvn=-1`,
        headers: { "User-Agent": agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, body);
    };
    assert.equal((await buy()).status, 200);
    athena = await query(backend.port, player.accountId, player.token, "athena", agent);
    for (const templateId of ["AthenaCharacter:CID_708_Athena_Commando_M_SoldierSlurp", "AthenaCharacter:CID_709_Athena_Commando_F_BandolierSlurp",
      "AthenaCharacter:CID_710_Athena_Commando_M_FishheadSlurp"]) assert.equal(owned(athena, templateId).length, 1, templateId);
    assert.notEqual((await buy()).status, 200);
  } finally {
    backend.close();
  }
});

// Core-Backend #549: a pack's fulfillment (VerifyRealMoneyPurchase after "Purchase Flow succeeded") gives its items in a
// GiftBox:GB_RMTOffer in common_core, once per receipt, from 11.20; the receipts service lists only its own fields.
test("#549: verifying a real-money pack's receipt gives one GB_RMTOffer of its grants from 11.20, none for V-Bucks packs or earlier builds", async () => {
  const agent1221 = "Fortnite/++Fortnite+Release-12.21-CL-12353830 Windows/10.0.19045.1.256.64bit";
  const agent1111 = "Fortnite/++Fortnite+Release-11.11-CL-10082788 Windows/10.0.19045.1.256.64bit";
  const backend = await startBackend();
  const buy = async (player, offerId, userAgent) => {
    const body = await catalog(backend.port, player.token, userAgent);
    const entry = body.storefronts.flatMap((front) => front.catalogEntries).find((offer) => offer.offerId === offerId);
    const done = await complete(backend.port, purchaseIdOf((await open(backend.port, entry.appStoreId[1], userAgent)).body));
    assert.equal(done.status, 200);
    return { appStoreId: entry.appStoreId[1], receiptId: done.body.receipt.TransactionId };
  };
  const verify = (player, { appStoreId, receiptId }, userAgent) => {
    const body = JSON.stringify({ appStore: "EpicPurchasingService", appStoreId, receiptId, receiptInfo: receiptId });
    return send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/VerifyRealMoneyPurchase?profileId=common_core&rvn=-1`,
      headers: { "User-Agent": userAgent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, body);
  };
  const boxes = (profile) => Object.values(profile.items).filter((item) => item.templateId === "GiftBox:GB_RMTOffer");
  try {
    const player = await userLogin(backend.port, "IrisBoxer");
    const iris = await buy(player, "core_starter_br_s12", agent1221);
    const receipts = await as(backend.port, `/fortnite/api/receipts/v1/account/${player.accountId}/receipts`, player.token, agent1221);
    assert.deepEqual(receipts.body, [{ appStore: "EpicPurchasingService", appStoreId: iris.appStoreId, receiptId: iris.receiptId, receiptInfo: iris.receiptId }]);
    assert.equal(boxes(await query(backend.port, player.accountId, player.token, "common_core", agent1221)).length, 0);

    const verified = await verify(player, iris, agent1221);
    assert.equal(verified.status, 200);
    assert.ok(JSON.stringify(verified.body.profileChanges).includes("GiftBox:GB_RMTOffer"));
    await verify(player, iris, agent1221);
    const [box, ...more] = boxes(await query(backend.port, player.accountId, player.token, "common_core", agent1221));
    assert.equal(more.length, 0);
    assert.deepEqual(box.attributes.params, { userMessage: "" });
    const types = box.attributes.lootList.map(({ itemType }) => itemType.toLowerCase());
    for (const templateId of ["AthenaCharacter:CID_674_Athena_Commando_F_HoodieBandit", "AthenaBackpack:BID_457_HoodieBandit",
      "AthenaPickaxe:Pickaxe_ID_343_HoodieBanditFemale", "Currency:MtxPurchased"]) assert.ok(types.includes(templateId.toLowerCase()), templateId);
    const cid = box.attributes.lootList.find(({ itemType }) => itemType.toLowerCase().startsWith("athenacharacter:"));
    assert.equal(cid.itemProfile, "athena");

    // A V-Bucks pack gives no box.
    const pack = await buy(player, "core_mtx_1000", agent1221);
    assert.equal((await verify(player, pack, agent1221)).status, 200);
    assert.equal(boxes(await query(backend.port, player.accountId, player.token, "common_core", agent1221)).length, 1);

    // 11.11 sells The Wavebreaker Pack in the Store tab and gets no box.
    const early = await userLogin(backend.port, "WaveNoBox");
    const wave = await buy(early, "core_starter_br_s11", agent1111);
    assert.equal((await verify(early, wave, agent1111)).status, 200);
    assert.equal(boxes(await query(backend.port, early.accountId, early.token, "common_core", agent1111)).length, 0);
  } finally {
    backend.close();
  }
});

// CoreV2 #1250: the 5,000 pack took the 7,500 one's place on 30 October 2018; the Mega Drop of August 2020 took 20% off.
test("each build sells the V-Bucks packs of its time at their price", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PacksByBuild");
    const client = await clientToken(backend.port);
    const before = [[1000, 0, 999], [2800, 300, 2499], [7500, 1500, 5999], [13500, 3500, 9999]];
    const after = [[1000, 0, 999], [2800, 300, 2499], [5000, 1000, 3999], [13500, 3500, 9999]];
    const megaDrop = [[1000, 0, 799], [2800, 300, 1999], [5000, 1000, 3199], [13500, 3500, 7999]];
    for (const [build, packs] of [["6.20-CL-4497486", before], ["6.21-CL-4526925", after], ["13.30-CL-13884634", after],
      ["13.40-CL-14113327", megaDrop], ["15.10-CL-14937640", megaDrop]]) {
      const userAgent = `game=Fortnite, engine=UE4, build=++Fortnite+Release-${build}`;
      const sold = currencyOf(await catalog(backend.port, player.token, userAgent)).catalogEntries.filter((offer) => offer.offerId.startsWith("core_mtx_"));
      assert.deepEqual(sold.map((offer) => offer.offerId), packs.map(([total]) => `core_mtx_${total}`), build);
      assert.deepEqual(sold.map((offer) => offer.metaInfo.map(({ value }) => Number(value))), packs.map(([total, bonus]) => [total, bonus]), build);
      assert.deepEqual(sold.map((offer) => offer.displayAssetPath), packs.map(([total]) => `/Game/Catalog/DisplayAssets/DA_MtxPack${total}.DA_MtxPack${total}`), build);
      const ids = sold.map((offer) => offer.appStoreId[1]);
      const priced = (await as(backend.port, `/catalog/api/shared/bulk/offers?${ids.map((id) => `id=${id}`).join("&")}`, client, userAgent)).body;
      assert.deepEqual(ids.map((id) => priced[id].price), packs.map(([, , price]) => price), build);
      // The purchase page, whose browser names no build, shows the Store tab's price.
      const page = await as(backend.port, `/purchase?showNavigation=true&namespace=fn&offers=${ids[2]}`, undefined, "Mozilla/5.0");
      assert.ok(page.body.includes(`<s>${(packs[2][2] / 100).toFixed(2)} USD</s>`), build);
    }
  } finally {
    backend.close();
  }
});
