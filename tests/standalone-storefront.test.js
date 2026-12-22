import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { currencyOffers, findRealMoneyOffer, hasStandaloneStorefront, starterKitsMtxOffers, starterKitsOffers, standaloneRuntimeOptions } from "../src/store/currency.js";
import { storefronts } from "../src/store/catalog.js";
import { seasonMoment } from "../src/store/itemshop.js";

// Core-Backend #497: from 11.20 (CL-10297577) the real-money offers with cosmetics are the item shop Limited Time Offers section's
// (BRStarterKits since #537), not the Store tab's CurrencyStorefront, where they showed as a V-Bucks tile with "0 V-BUCKS".
const v1111 = "10082788";
const v1120 = "10297577";
const v1121 = "10481509";
const profile0 = { stats: { attributes: {} }, items: {} };
const ids = (offers) => offers.map(({ offerId }) => offerId).sort();

test("11.20 and 11.21 sell the starter pack in the Limited Time Offers section (BRStarterKits), the V-Bucks packs in the Store tab", () => {
  for (const build of [v1120, v1121]) {
    inBuild(build, () => {
      assert.ok(hasStandaloneStorefront());
      assert.deepEqual(standaloneRuntimeOptions(build), ["bEnableStandaloneStorefront=true"]);
      assert.ok(ids(starterKitsOffers("acc", profile0)).includes("core_starter_br_s11"), build);
      const currency = ids(currencyOffers("acc", profile0));
      assert.ok(currency.includes("core_mtx_1000") && !currency.includes("core_starter_br_s11"), build);
      assert.ok(starterKitsOffers("acc", profile0).every((offer) => offer.appStoreId.length === 8 && offer.realMoney), build);
    });
  }
});

test("11.11 keeps the starter pack in the Store tab, with no Standalone section", () => {
  inBuild(v1111, () => {
    assert.equal(hasStandaloneStorefront(), false);
    assert.deepEqual(standaloneRuntimeOptions(v1111), []);
    assert.deepEqual(starterKitsOffers("acc", profile0), []);
    assert.ok(ids(currencyOffers("acc", profile0)).includes("core_starter_br_s11"));
  });
});

// Core-Backend #534: Season 12's packs. The Iris Pack is every Season 12 build's starter pack; the Bassassin Challenge Pack
// (real money) and the Slurp Legends Pack (2,000 V-Bucks) are 12.21's, inside Epic's dates on the season's replay.
const v1150 = "11265652";
const v1200 = "11556442";
const v1210 = "11883027";
const v1221 = "12353830";
const day = 24 * 60 * 60 * 1000;
// Today's replay moment and the offers' states, for 130 days from a fixed date.
const replay = (build, fn) => inBuild(build, () => {
  const out = [];
  for (let at = Date.parse("2026-01-01T12:00:00Z"); at < Date.parse("2026-01-01T12:00:00Z") + 130 * day; at += day) {
    const now = new Date(at);
    out.push([seasonMoment(now, null, 12).toISOString().slice(0, 10), fn(now)]);
  }
  return out;
});

test("#534: the Iris Pack is in the Limited Time Offers section on 12.00 to 12.21, all season, and not on 11.50", () => {
  const iris = findRealMoneyOffer("core_starter_br_s12");
  assert.deepEqual([iris.title, iris.price, iris.currencyCode, iris.oncePerAccount, iris.season], ["Iris Pack", 499, "USD", true, 12]);
  assert.deepEqual(iris.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  assert.equal(iris.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_HoodieBandit_Bundle.DA_Featured_HoodieBandit_Bundle");
  for (const build of [v1200, v1210, v1221]) {
    assert.ok(replay(build, (now) => ids(starterKitsOffers("acc", profile0, now)).includes("core_starter_br_s12")).every(([, sold]) => sold), build);
    inBuild(build, () => assert.ok(!ids(currencyOffers("acc", profile0)).includes("core_starter_br_s12"), build));
  }
  inBuild(v1150, () => assert.ok(!ids(starterKitsOffers("acc", profile0)).includes("core_starter_br_s12")));
  const bought = { stats: { attributes: { in_app_purchases: { fulfillmentCounts: { core_starter_br_s12: 1 } } } }, items: {} };
  inBuild(v1221, () => assert.ok(!ids(starterKitsOffers("acc", bought)).includes("core_starter_br_s12")));
});

test("the Yellowjacket Pack is Season 13's starter pack, in the Limited Time Offers section on 13.00 and 13.20, and not on 12.21", () => {
  const offerId = "core_starter_br_s13";
  const yellowjacket = findRealMoneyOffer(offerId);
  assert.deepEqual([yellowjacket.title, yellowjacket.price, yellowjacket.currencyCode, yellowjacket.oncePerAccount], ["Yellowjacket Pack", 499, "USD", true]);
  assert.deepEqual(yellowjacket.grants, [{ templateId: "Currency:MtxPurchased", quantity: 500 }, { templateId: "Currency:MtxPurchaseBonus", quantity: 100 }]);
  const bought = { stats: { attributes: { in_app_purchases: { fulfillmentCounts: { [offerId]: 1 } } } }, items: {} };
  for (const build of ["13649278", "13777676"]) {
    inBuild(build, () => {
      const offer = starterKitsOffers("acc", profile0).find((entry) => entry.offerId === offerId);
      assert.ok(offer, build);
      assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_GraffitiAssassin_Bundle.DA_Featured_GraffitiAssassin_Bundle");
      assert.ok(!ids(starterKitsOffers("acc", profile0)).includes("core_starter_br_s12"), build);
      assert.ok(!ids(starterKitsOffers("acc", bought)).includes(offerId), build);
    });
  }
  inBuild(v1221, () => assert.ok(!ids(starterKitsOffers("acc", profile0)).includes(offerId)));
});

test("#534/#564: the Bassassin Challenge Pack is 12.21's, from 26 March to 7 April on the replay, with its own display asset", () => {
  const pack = findRealMoneyOffer("core_bundle_br_bassassin");
  assert.deepEqual([pack.title, pack.price, pack.currencyCode, pack.oncePerAccount, pack.grants], ["Bassassin Challenge Pack", 999, "USD", true, []]);
  const seen = replay(v1221, (now) => starterKitsOffers("acc", profile0, now).find(({ offerId }) => offerId === pack.offerId));
  assert.ok(seen.some(([moment]) => moment === "2020-03-26"));
  for (const [moment, offer] of seen) assert.equal(Boolean(offer), moment >= "2020-03-26" && moment <= "2020-04-07", moment);
  const offer = seen.find(([, sold]) => sold)[1];
  // StoreMain_RMT_OfferDetails draws the display asset (DA_Featured_S12ChallengePack, 12.21's and 12.30's paks); none left it empty.
  assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_S12ChallengePack.DA_Featured_S12ChallengePack");
  assert.match(offer.shortDescription, /As a Bassassin, it pays to be cold-blooded\..*This pack contains:/s);
  assert.deepEqual(offer.itemGrants, []);
  // 12.10's data has the cosmetics, but Epic sold the pack only after 12.21's release.
  assert.ok(replay(v1210, (now) => ids(starterKitsOffers("acc", profile0, now)).includes(pack.offerId)).every(([, sold]) => !sold));
  // The other packs keep no grants of their own in the catalog.
  inBuild(v1221, () => assert.deepEqual(starterKitsOffers("acc", profile0).find(({ offerId }) => offerId === "core_starter_br_s12").itemGrants, []));
});

test("#534: the Slurp Legends Pack is a 2,000 V-Bucks Limited Time Offers offer on 12.21, up to 29 March on the replay", () => {
  const seen = replay(v1221, (now) => starterKitsMtxOffers(now)[0]);
  assert.ok(seen.some(([moment]) => moment === "2020-03-29") && seen.some(([moment]) => moment === "2020-03-30"));
  // 12.21 was released inside the window (24 March): it sells the pack from the replay's start to the window's end.
  for (const [moment, offer] of seen) assert.equal(Boolean(offer), moment <= "2020-03-29", moment);
  const offer = seen.find(([, sold]) => sold)[1];
  assert.deepEqual([offer.offerId, offer.title, offer.currencyType, offer.price, offer.athena, offer.dynamicBundle],
    ["core_bundle_br_slurplegends", "Slurp Legends Pack", "MtxCurrency", 2000, true, false]);
  assert.equal(offer.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_SlurpLegendsBundle.DA_Featured_SlurpLegendsBundle");
  assert.deepEqual(offer.itemGrants.map(({ templateId }) => templateId), ["AthenaCharacter:cid_708_athena_commando_m_soldierslurp",
    "AthenaCharacter:cid_709_athena_commando_f_bandolierslurp", "AthenaCharacter:cid_710_athena_commando_m_fishheadslurp"]);
  for (const build of [v1111, v1200, v1210]) assert.ok(replay(build, (now) => starterKitsMtxOffers(now).length).every(([, n]) => n === 0), build);
});

// Core-Backend #537: the item shop's Limited Time Offers section (RealMoneyStorefront_C) lists BRStarterKits; BRStandaloneStorefront
// is 12.21's "Special Offer" section, whose item details showed the Iris Pack's empty grants as an empty screen.
test("#537: 12.21's catalog sells the packs in BRStarterKits, not BRStandaloneStorefront", () => {
  inBuild(v1221, () => {
    const now = new Date(Date.parse("2026-01-01T12:00:00Z"));
    const fronts = storefronts(profile0, now, { athena: { stats: { attributes: {} }, items: {} }, accountId: "acc", vbuckPacks: true });
    const names = fronts.map(({ name }) => name);
    assert.ok(!names.includes("BRStandaloneStorefront"), names.join());
    const kits = fronts.find(({ name }) => name === "BRStarterKits");
    assert.ok(kits, names.join());
    const iris = kits.catalogEntries.find(({ offerId }) => offerId === "core_starter_br_s12");
    assert.equal(iris.prices[0].currencyType, "RealMoney");
    assert.equal(iris.appStoreId.length, 8);
    assert.equal(iris.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_Featured_HoodieBandit_Bundle.DA_Featured_HoodieBandit_Bundle");
    // The V-Bucks packs stay in the Store tab.
    const currency = fronts.find(({ name }) => name === "CurrencyStorefront");
    assert.ok(currency.catalogEntries.some(({ offerId }) => offerId === "core_mtx_1000"));
    assert.ok(!currency.catalogEntries.some(({ offerId }) => offerId === "core_starter_br_s12"));
  });
});
