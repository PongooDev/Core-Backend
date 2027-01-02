// The Custom Shop Builder's bundles (PongooDev/CoreV2 #913): Epic's and the host's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { dataBuilds } from "../src/gamedata/read.js";
import fs from "node:fs";
import path from "node:path";
import { customShopBundles, customShopCosmetics, customShopItemId, epicBundleData, epicBundles, itemShopOffers, offerOwned, offerPriceFor, soldCosmeticIds } from "../src/store/itemshop.js";
import { unlistedBundles } from "../tools/itemshop/itemshop.mjs";
import { storefronts } from "../src/store/catalog.js";
import { isGiftableOffer } from "../src/store/gifting.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

const raptor = "AthenaCharacter:cid_030_athena_commando_m_halloween";
const reaper = "AthenaPickaxe:pickaxe_lockjaw";
const trio = [raptor, reaper, "AthenaGlider:glider_warthog"];
const customOf = (featured, daily = []) => ({ mode: "custom", custom: { featured, daily } });
const offersOn = (cl, config) => inBuild(cl, () => itemShopOffers(new Date(), config).BRWeeklyStorefront);
const own = (id, name, items, price, extra = {}) => [items[0], price, { ...extra, own: { id, name, items } }];
const agent = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;

function client(backend, version, cl, player) {
  const as = (method, urlPath, body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    return send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers: { "User-Agent": agent(version, cl), Authorization: `bearer ${player.token}`,
      ...(text === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }) } }, text);
  };
  const store = Number(cl) < 4214610 ? "profile0" : "common_core";
  const command = (name, profileId, body = {}) => as("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=${profileId}&rvn=-1`, body);
  const profile = async (id) => [(await command("QueryProfile", id)).body].flatMap((b) => [b, ...(b.multiUpdate ?? [])]).find((u) => u.profileId === id).profileChanges[0].profile;
  return {
    entry: async (offerId) => (await as("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.flatMap((s) => s.catalogEntries).find((e) => e.offerId === offerId),
    buy: (offerId, expectedPrice) => command("PurchaseCatalogEntry", store, { offerId, purchaseQuantity: 1, currency: "MtxCurrency", currencySubType: "", expectedPrice }),
    owns: async () => Object.values((await profile("athena")).items).map((item) => item.templateId.toLowerCase()),
    vbucks: async () => Object.values((await profile(store)).items).filter((i) => /^currency:mtx/i.test(i.templateId)).reduce((sum, i) => sum + i.quantity, 0),
    common: () => profile(store), command, store
  };
}

test("Epic's bundles are offered on the builds that have all of them, with their own display asset", () => {
  const keys = (cl) => inBuild(cl, () => customShopBundles()).map(({ key }) => key).sort();
  assert.deepEqual(keys("3724489"), []);
  assert.deepEqual(keys("4543176"), [], "6.22: the first are 6.30's");
  assert.deepEqual(keys("4573096"), ["rex", "wukong"]);
  assert.deepEqual(keys("4667333"), ["funkops", "leviathan", "rex", "wukong"], "7.10: the Frozen Gear came with 7.30");
  assert.ok(keys("4834550").includes("frozengear"));
  assert.ok(!keys("10297577").includes("riseofskywalker"), "11.20: the Star Wars bundles are 11.30's");
  assert.deepEqual(keys("12837456").filter((key) => key.startsWith("astronomical")), [], "12.40: Astronomical is 12.41's");
  const from1300 = ["batmangear", "catwoman", "loserfruit"];
  const from1330 = ["fortniteclassics", "galaxypack", "scoopsandslices"];
  const from1410 = ["herogear"];
  const from1400 = ["shadowstrike", "silversurfer"];
  const from1420 = ["blade", "btsdynamite"];
  const from1430 = ["cryptcrashers", "daredevil", "ultimatereckoning"];
  const from1440 = ["ghostbusterscrew", "ghostbustersgear", "ghostbusterspatrol"];
  const from1450 = ["battleclassics", "blackwidowsnowsuit", "dreamteam", "ghostrider", "lachlan", "royaleoriginals"];
  const from1460 = ["harvestsbounty"];
  const from1500 = ["kratos", "masterchief"];
  const from1510 = ["edgefactor", "gleamteam", "survivorsinarms"];
  const from1520 = ["futurewar", "tess", "thegrefg"];
  const from1530 = ["loeyaslocker", "squatingdogslocker", "theflash"];
  const from1550 = ["antman", "britestormbomber", "epikwhaleslocker", "freshslocker", "lazarbeam", "ninja", "ripleyxenomorph", "ryuchunli", "ryuchunligear", "sica", "spacegear", "sypherpkslocker"];
  const from1600 = ["gravefeather", "pulgaslocker"];
  const from1610 = ["bunny", "hush", "stormlight", "sunsoldiers"];
  const from1620 = ["brielarsonslocker", "horizonzerodawn", "leleoslocker", "markedman", "princessfelicity"];
  const from1630 = ["banderitaxslocker", "batmanzero", "falconclan", "hamuppislocker", "justinjeffersonslocker", "toonmeowscles"];
  const from1640 = ["beastboy", "catwomanzero", "donovanmitchellslocker", "orelia", "pureshooter", "reverse2kslocker", "shootscore", "strongside", "traeyoungslocker", "typicalgamerslocker"];
  assert.deepEqual(keys("12905909"), Object.keys(epicBundles).filter((key) => ![...from1300, ...from1330, ...from1400, ...from1410, ...from1420, ...from1430, ...from1440, ...from1450, ...from1460, ...from1500, ...from1510, ...from1520, ...from1530, ...from1550, ...from1600, ...from1610, ...from1620, ...from1630, ...from1640].includes(key)).sort(), "12.41 has every one but the later builds'");
  assert.deepEqual(keys("13649278"), Object.keys(epicBundles).filter((key) => ![...from1330, ...from1400, ...from1410, ...from1420, ...from1430, ...from1440, ...from1450, ...from1460, ...from1500, ...from1510, ...from1520, ...from1530, ...from1550, ...from1600, ...from1610, ...from1620, ...from1630, ...from1640].includes(key)).sort(), "13.00 has every one but the later builds'");
  assert.deepEqual(keys("13884634"), Object.keys(epicBundles).filter((key) => ![...from1400, ...from1410, ...from1420, ...from1430, ...from1440, ...from1450, ...from1460, ...from1500, ...from1510, ...from1520, ...from1530, ...from1550, ...from1600, ...from1610, ...from1620, ...from1630, ...from1640].includes(key)).sort(), "13.30 has every one but the later builds'");
  assert.deepEqual(keys("14312695"), Object.keys(epicBundles).filter((key) => ![...from1420, ...from1430, ...from1440, ...from1450, ...from1460, ...from1500, ...from1510, ...from1520, ...from1530, ...from1550, ...from1600, ...from1610, ...from1620, ...from1630, ...from1640].includes(key)).sort(), "14.10 has every one but the later builds'");
  const picker = inBuild("13884634", () => customShopBundles());
  assert.deepEqual(picker.map(({ firstBuild }) => firstBuild), picker.map(({ firstBuild }) => firstBuild).sort((a, b) => a - b), "oldest first");
  for (const [key, bundle] of Object.entries(epicBundles)) {
    for (const cl of dataBuilds.filter((build) => Number(build) >= 3724489)) {
      const [offer] = offersOn(cl, customOf([[bundle.items[0], bundle.price, { bundle: key }]]));
      if (Number(cl) < bundle.firstBuild) assert.equal(offer, undefined, `${key} on ${cl}`);
      else if (cl === String(bundle.firstBuild)) assert.ok(offer, `${key} from its first build`);
      if (!offer) continue;
      assert.deepEqual([offer.title, offer.price, offer.offerId], [bundle.title, bundle.price, `core_br_bundle_${key}`]);
      for (const id of bundle.items) assert.ok(offer.itemGrants.some(({ templateId }) => templateId === id));
      if (bundle.displayAsset) assert.equal(offer.displayAssetPath, bundle.displayAsset);
    }
  }
});

test("every bundle a season's shop list names is an Epic bundle of the panel, or set aside on purpose (Core-Backend #570)", () => {
  for (const file of fs.readdirSync(path.join(import.meta.dirname, "..", "tools", "itemshop", "raw"))) {
    assert.deepEqual(unlistedBundles(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "tools", "itemshop", "raw", file), "utf8"))), [], file);
  }
  for (const [key, { title, items }] of Object.entries(epicBundleData.bundles)) {
    assert.ok(title && items.length >= 2 && new Set(items).size === items.length, key);
    assert.ok(items.every((id) => customShopItemId(id) === id), `${key}: every item is some build's, as spelled`);
  }
});

test("a host's bundle is a StaticPrice offer of several grants before 6.20 and a DynamicBundle from it", () => {
  const entryOn = (cl, config) => {
    const offers = offersOn(cl, config);
    return { offer: offers[0] };
  };
  const config = customOf([own("abc123", "Spooky Set", trio, 2000, { tile: 3 })]);
  for (const [cl, dynamic] of [["3724489", false], ["3901517", false], ["4480234", false], ["4497486", true], ["5203069", true], ["9603448", true], ["10082788", true]]) {
    const { offer } = entryOn(cl, config);
    assert.deepEqual([offer.offerId, offer.title, offer.price, offer.category, offer.dynamicBundle], ["core_br_own_abc123", "Spooky Set", 2000, "Panel 03", dynamic], cl);
    assert.deepEqual(offer.itemGrants.slice(0, 3).map(({ templateId }) => templateId), trio);
    assert.equal(offer.bundleItems.reduce((sum, item) => sum + item.price, 0), 2000);
    assert.equal(isGiftableOffer(offer), true, "giftable (Core-Backend #571)");
    const owns = (...held) => (id) => held.includes(id);
    assert.equal(offerOwned(offer, owns()), false);
    assert.equal(offerOwned(offer, owns(reaper)), !dynamic, "the client shows a static bundle as owned with any of its items");
    assert.equal(offerOwned(offer, owns(...trio)), true);
    assert.equal(offerPriceFor(offer, owns(reaper)), dynamic ? 2000 - offer.bundleItems[1].price : 2000);
  }
});

test("a build without every item of a bundle isn't sent it, and a broken saved entry sells nothing", () => {
  const late = inBuild("10082788", () => customShopCosmetics()).at(-1).templateId;
  assert.deepEqual(offersOn("3724489", customOf([own("a1", "Later", [raptor, late], 900)])), []);
  for (const meta of [{ own: null, bundle: "nope" }, { bundle: "constructor" }, { own: {} }, { own: { name: "No id", items: trio } }, { own: { id: "a", name: "One", items: [raptor] } }]) {
    assert.deepEqual(offersOn("10082788", customOf([[raptor, 500, meta]])), [], JSON.stringify(meta));
  }
  // Entries saved before there were bundles sell as they did.
  const [plain] = offersOn("3901517", customOf([[raptor, 1200, { tile: 2, banner: "Back" }]]));
  assert.deepEqual([plain.title, plain.price, plain.category, plain.banner, plain.bundleItems], ["Skull Trooper", 1200, "Panel 02", "Back", undefined]);
});

test("what a custom shop sold includes what is in its bundles", () => {
  const { custom } = soldCosmeticIds({ custom: { featured: [own("a1", "Set", trio, 900)], daily: [[epicBundles.traveler.items[0], 1200, { bundle: "traveler" }]] } });
  assert.deepEqual(custom, [...trio, ...epicBundles.traveler.items]);
});

test("the season histories' offers don't change: no bundle fields", () => {
  for (const cl of ["3724489", "4573279", "10082788"]) {
    for (const { name, catalogEntries } of inBuild(cl, () => storefronts(null))) {
      if (!/^BR(Weekly|Daily)Storefront$/.test(name)) continue;
      for (const entry of catalogEntries) assert.deepEqual([entry.offerType, entry.prices.length, entry.dynamicBundleInfo, entry.title], ["StaticPrice", 1, undefined, ""]);
    }
  }
});

test("the panel saves bundles, refuses wrong ones, and players buy them as their client prices them", async () => {
  const backend = await startBackend();
  try {
    const save = (featured, daily = [], season = 11) => post(backend.port, "/admin/api/shop", undefined, { mode: "custom", season, custom: { featured, daily } });
    const refused = async (entry, message) => {
      const answer = await save([entry]);
      assert.equal(answer.status, 400, JSON.stringify(entry));
      assert.match(answer.body.errorMessage, message);
    };
    const make = (name, items, price = 1000) => [items[0] ?? "x", price, { own: { name, items } }];
    await refused(make("", trio), /needs a name/);
    await refused(make("x".repeat(51), trio), /needs a name/);
    await refused(make("One", [raptor]), /2 different items/);
    await refused(make("Twice", [raptor, raptor.toUpperCase()]), /2 different items/);
    await refused(make("Odd", [raptor, "AthenaCharacter:nope"]), /can't sell: AthenaCharacter:nope/);
    await refused(make("Odd", [raptor, 5]), /can't sell/);
    await refused(make("Free", trio, 0), /needs a price/);
    await refused(make("Half", trio, 10.5), /needs a price/);
    await refused(make("Dear", trio, 100001), /needs a price/);
    await refused(make("Many", Array(13).fill(raptor)), /more than 12/);
    await refused([raptor, 100, { bundle: "toString" }], /no Epic bundle/);
    await refused([raptor, 100, { bundle: "nope" }], /no Epic bundle/);
    assert.equal((await save([["x", 1200, { bundle: "traveler" }], ["x", 1200, { bundle: "traveler" }]])).status, 400);

    const shop = await save([make("  Spooky\n Set ", trio, 2000), ["x", 1200, { bundle: "traveler", tile: 2 }]]);
    assert.equal(shop.status, 200, JSON.stringify(shop.body).slice(0, 300));
    const [[firstId, price, { own: saved }], epicEntry] = shop.body.custom.featured;
    assert.deepEqual([firstId, price, saved.name, saved.items], [raptor, 2000, "Spooky Set", trio]);
    assert.deepEqual(epicEntry, [epicBundles.traveler.items[0], 1200, { tile: 2, bundle: "traveler" }]);
    assert.deepEqual(shop.body.currentShop.featured.map(({ name, type, price: cost }) => [name, type, cost]), [["Spooky Set", "Bundle", 2000], ["Traveler Bundle", "Bundle", 1200]]);
    const again = await save(shop.body.custom.featured);
    assert.deepEqual(again.body.custom, shop.body.custom, "saved again, a bundle keeps its id");
    const support = async (season) => (await get(backend.port, `/admin/api/shop?season=${season}`)).body.bundleSupport;
    assert.deepEqual([await support(1), await support(5), await support(6), await support(7), await support(11)], ["static", "static", "mixed", "dynamic", "dynamic"]);

    const offerId = `core_br_own_${saved.id}`;
    const player = async (name) => {
      const account = await userLogin(backend.port, name);
      await post(backend.port, `/admin/api/accounts/${account.accountId}/currency`, undefined, { key: "vbucks", quantity: 10000 });
      return account;
    };

    // 1.8: one StaticPrice offer with its title; whoever has one of the items can't buy it.
    const old = client(backend, "Live", "3724489", await player("BundleOld"));
    const oldEntry = await old.entry(offerId);
    assert.deepEqual([oldEntry.offerType, oldEntry.title, oldEntry.shortDescription, oldEntry.prices[0].finalPrice, oldEntry.itemGrants.length, oldEntry.dynamicBundleInfo],
      ["StaticPrice", "Spooky Set", "Bundle", 2000, 3, undefined]);
    assert.match(oldEntry.description, /^Includes Skull Trooper, .+ and .+\.$/);
    assert.equal((await old.buy(offerId, 2000)).status, 200);
    for (const id of trio) assert.ok((await old.owns()).includes(id.toLowerCase()), id);
    assert.equal(await old.vbucks(), 8000);
    assert.notEqual((await old.buy(offerId, 2000)).status, 200);

    // 11.11: a DynamicBundle; what is owned comes off the price, and a return takes back only what it gave.
    const now = client(backend, "11.11", "10082788", await player("BundleNew"));
    const entry = await now.entry(offerId);
    assert.deepEqual([entry.offerType, entry.prices, entry.title, entry.giftInfo.bIsEnabled], ["DynamicBundle", [], "Spooky Set", true]);
    const info = entry.dynamicBundleInfo;
    assert.deepEqual([info.discountedBasePrice, info.regularBasePrice, info.floorPrice, info.currencyType, info.displayType], [0, 0, 0, "MtxCurrency", "AmountOff"]);
    assert.deepEqual(info.bundleItems.map(({ item }) => item.templateId), trio);
    assert.ok(info.bundleItems.every((i) => i.alreadyOwnedPriceReduction === i.discountedPrice && i.regularPrice >= i.discountedPrice));
    const left = info.bundleItems.slice(1).reduce((sum, i) => sum + i.discountedPrice, 0);
    await save([...again.body.custom.featured, [raptor, 1200]]);
    assert.equal((await now.buy("core_br_cid_030_athena_commando_m_halloween", 1200)).status, 200);
    assert.notEqual((await now.buy(offerId, 2000)).status, 200, "the client's price is the missing items'");
    const bought = await now.buy(offerId, left);
    assert.equal(bought.status, 200, JSON.stringify(bought.body).slice(0, 300));
    assert.equal(await now.vbucks(), 10000 - 1200 - left);
    const purchase = (await now.common()).stats.attributes.mtx_purchase_history.purchases.at(-1);
    assert.deepEqual([purchase.totalMtxPaid, purchase.lootResult.map(({ itemType }) => itemType)], [left, trio.slice(1)]);
    assert.notEqual((await now.buy(offerId, 0)).status, 200, "owned once all of it is");
    assert.equal((await now.command("RefundMtxPurchase", now.store, { purchaseId: purchase.purchaseId })).status, 200);
    const held = await now.owns();
    assert.deepEqual(trio.map((id) => held.includes(id.toLowerCase())), [true, false, false]);

    // Epic's, as its price and display asset say.
    const traveler = await now.entry("core_br_bundle_traveler");
    assert.deepEqual([traveler.title, traveler.displayAssetPath, traveler.categories], ["Traveler Bundle", epicBundles.traveler.displayAsset, ["Panel 02"]]);
    assert.equal((await now.buy("core_br_bundle_traveler", 1200)).status, 200);
    assert.equal(await old.entry("core_br_bundle_traveler"), undefined, "1.8 isn't sent it");
  } finally {
    backend.close();
  }
});
