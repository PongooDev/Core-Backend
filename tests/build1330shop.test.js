import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { ownsCosmetic } from "../src/profiles/athena.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { giftCatalogEntry } from "../src/services/mcp/commands/GiftCatalogEntry.js";
import { purchaseCatalogEntry } from "../src/services/mcp/commands/PurchaseCatalogEntry.js";
import { storefronts } from "../src/store/catalog.js";
import { findRealMoneyOffer, starterKitsOffers } from "../src/store/currency.js";
import { isGiftableOffer } from "../src/store/gifting.js";
import { configureItemShop, itemShopOffers, itemShopRuntimeOptions, offerPriceFor, seasonMoment, soldCosmeticIds, specialStorefront } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 13.30 (CL-13884634, Update v13.30, 21 July 2020), Chapter 2 Season 3: its item shop.
const v1330 = "13884634";
const v1320 = "13777676";
const v1300 = "13649278";
const v1241 = "12905909";
const at = (iso) => new Date(iso);
const config = { mode: "fnbr", seasonStarts: { 12: "2020-02-20", 13: "2020-06-17" } };
const shop = (build, date) => inBuild(build, () => itemShopOffers(at(`${date}T12:00:00Z`), config));
// Not a bundle's offer, whose templateId is its first item's.
const find = (offers, id) => offers.find(({ templateId, bundleItems }) => !bundleItems && templateId.toLowerCase().includes(id));
const grants = (offer) => offer.itemGrants.map(({ templateId }) => templateId.split(":")[1]);

test("13.30's item shop sells the update's outfits, Atlantean Fishstick from 23 July and the Galaxy Pack's; 13.20's can't", () => {
  const fishstick = find(shop(v1330, "2020-07-23").BRWeeklyStorefront, "cid_813_");
  assert.deepEqual(grants(fishstick), ["cid_813_athena_commando_m_teriyakiatlantis", "bid_566_teriyakiatlantis"]);
  assert.match(fishstick.displayAssetPath, /DA_Featured_CID_813_/);
  assert.equal(find(shop(v1330, "2020-08-01").BRWeeklyStorefront, "cid_337_").price, 2000, "Galaxy Scout");
  assert.equal(find(shop(v1320, "2020-07-23").BRWeeklyStorefront, "cid_813_"), undefined);
});

test("13.30's V-Bucks bundles, Fortnite Classics on 22 July and the Galaxy Pack on 1 August, are one offer each with their own picture", () => {
  const classics = shop(v1330, "2020-07-22").BRWeeklyStorefront[0];
  assert.deepEqual([classics.offerId, classics.title, classics.price], ["core_br_bundle_fortniteclassics", "Fortnite Classics", 1200]);
  assert.match(classics.displayAssetPath, /DA_Featured_FortniteClassics$/);
  assert.deepEqual(grants(classics), ["bid_571_tiki", "bid_573_tv", "bid_572_chair", "pickaxe_id_433_lawngnome"]);
  const galaxy = shop(v1330, "2020-08-01").BRWeeklyStorefront[0];
  assert.deepEqual([galaxy.title, galaxy.price, galaxy.bundleItems.reduce((sum, { regularPrice }) => sum + regularPrice, 0)], ["Galaxy Pack", 2800, 4000]);
  assert.ok(isGiftableOffer(galaxy));
  assert.ok(offerPriceFor(galaxy, (id) => id.includes("glider")) < 2800, "less for who has one of its items");
  for (const date of ["2020-07-22", "2020-08-01"]) assert.ok(Object.values(shop(v1320, date)).flat().every(({ bundleItems }) => !bundleItems), "13.20 hasn't their items");
  assert.ok(soldCosmeticIds({}).history.includes("AthenaPickaxe:pickaxe_id_433_lawngnome"));
});

test("Season 13's Special Offers are in the client's own section; 12.41 keeps them among the featured items", () => {
  const party = shop(v1330, "2020-08-01")[specialStorefront];
  for (const id of ["cid_818_", "cid_819_", "cid_820_"]) assert.equal(find(party, id).price, 1500);
  assert.equal(find(shop(v1330, "2020-08-01").BRWeeklyStorefront, "cid_818_"), undefined);
  assert.equal(shop(v1300, "2020-06-23")[specialStorefront][0].title, "Loserfruit Bundle");
  assert.equal(shop(v1330, "2020-07-29")[specialStorefront], undefined, "a day without any");
  assert.deepEqual(Object.keys(shop(v1241, "2020-03-20")), ["BRWeeklyStorefront", "BRDailyStorefront"]);
  configureItemShop(() => ({ ...config, seasonStarts: { 13: "2020-06-17" } }));
  try {
    const served = inBuild(v1330, () => storefronts(null, at("2020-08-01T12:00:00Z"))).find(({ name }) => name === specialStorefront);
    assert.equal(served.catalogEntries.length, party.length);
  } finally {
    configureItemShop(() => null);
  }
});

test("the clients with the Special Offers section are told to make it, beside their own default ones; 12.41 isn't", async () => {
  const sections = ["RMTItemOffer", "Featured", "SpecialFeatured", "Daily", "CommunityChoice", "Standalone", "BattlePass"].map((name) => `+ItemShopOrdering=${name}`);
  for (const build of [v1300, v1320, v1330]) assert.deepEqual(itemShopRuntimeOptions(build), sections, build);
  assert.deepEqual(itemShopRuntimeOptions(v1241), []);
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Shop1330");
    const options = async (version, build) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini",
      headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${build}`, Authorization: `bearer ${player.token}` } })).body;
    const lines = (text) => text.split(/\r?\n/).filter((line) => line.includes("ItemShopOrdering"));
    assert.deepEqual(lines(await options("13.30", v1330)), sections);
    assert.deepEqual(lines(await options("12.41", v1241)), []);
  } finally {
    backend.close();
  }
});

test("an item no page gives a price of costs its own type's usual price, not a harvesting tool's", () => {
  const price = (date, front, id) => find(shop(v1330, date)[front], id).price;
  assert.equal(price("2020-07-24", "BRDailyStorefront", "eid_balletjumps"), 500);
  assert.equal(price("2020-07-29", "BRDailyStorefront", "musicpack_054_"), 200, "The Device, its page's type in its name");
  assert.equal(price("2020-08-01", "BRWeeklyStorefront", "wrap_258_"), 500);
  assert.equal(price("2020-08-06", specialStorefront, "wrap_259_"), 300);
  assert.equal(price("2020-07-23", "BRWeeklyStorefront", "pickaxe_id_435_"), 800);
});

test("the Summer Legends Pack is 13.30's from 29 July to 11 August, beside the Yellowjacket Pack", () => {
  const pack = findRealMoneyOffer("core_bundle_br_summerlegends");
  assert.deepEqual([pack.price, pack.currencyCode, pack.grants, pack.cosmetics.length], [1999, "USD", [], 6]);
  const profile0 = { stats: { attributes: {} }, items: {} };
  const days = (build) => inBuild(build, () => Array.from({ length: 71 }, (_, i) => {
    const now = new Date(Date.UTC(2026, 0, 1, 12) + i * 86400000);
    return [seasonMoment(now, null, 13).toISOString().slice(0, 10), starterKitsOffers("acc", profile0, now)];
  }));
  const seen = days(v1330);
  assert.ok(seen.some(([day]) => day === "2020-07-29") && seen.some(([day]) => day === "2020-08-12"));
  for (const [day, offers] of seen) {
    const offer = offers.find(({ offerId }) => offerId === pack.offerId);
    assert.equal(Boolean(offer), day >= "2020-07-29" && day <= "2020-08-11", day);
    if (offer) assert.match(offer.displayAssetPath, /DA_Featured_SummerLegendsBundle$/);
    assert.ok(offers.some(({ offerId }) => offerId === "core_starter_br_s13"), day);
  }
  assert.ok(days(v1320).every(([, offers]) => !offers.some(({ offerId }) => offerId === pack.offerId)));
});

test("the Galaxy Pack and a Special Offer can be bought and given on 13.30", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1330shop-"));
  // The season began 45 days ago: today is 1 August's shop.
  configureItemShop(() => ({ mode: "fnbr", seasonStarts: { 13: new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10) } }));
  try {
    inBuild(v1330, () => {
      const profiles = createProfileStore(dataDir);
      const sessions = Object.fromEntries(["buyer", "friend"].map((id) => [id, openSession(profiles, id)]));
      const { buyer, friend } = sessions;
      const context = { friends: { get: () => ({ status: "ACCEPTED", created: new Date(Date.now() - 3 * 86400000).toISOString() }) }, settings: { get: () => ({}) } };
      const vbucks = () => Object.values(buyer.profile("profile0").profile.items).filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);
      const buy = (offer, expectedPrice) => purchaseCatalogEntry({ req: { body: { offerId: offer.offerId, purchaseQuantity: 1, currency: "MtxCurrency", currencySubType: "", expectedPrice } },
        session: buyer, notifications: [], context });
      const give = (offer) => giftCatalogEntry({ req: { body: { offerId: offer.offerId, currency: "MtxCurrency", currencySubType: "", expectedTotalPrice: offer.price,
        receiverAccountIds: ["friend"], giftWrapTemplateId: "", personalMessage: "" } }, session: buyer, sessionFor: (id) => sessions[id], context });
      const today = itemShopOffers();
      const galaxy = today.BRWeeklyStorefront.find(({ title }) => title === "Galaxy Pack");
      const diva = find(today[specialStorefront], "cid_819_");
      grant(buyer, "Currency:MtxPurchased", 20000);
      const before = vbucks();
      buy(galaxy, 2800);
      buy(diva, 1500);
      give(galaxy);
      give(diva);
      assert.equal(before - vbucks(), 2 * (2800 + 1500));
      for (const session of [buyer, friend]) for (const { templateId } of [...galaxy.itemGrants, diva]) assert.ok(ownsCosmetic(session, templateId), templateId);
    });
  } finally {
    configureItemShop(() => null);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
