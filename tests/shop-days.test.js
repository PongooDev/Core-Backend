import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { grantPanelCosmetics, ownsCosmetic, removeFullLocker, setUpAthena } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { purchaseCatalogEntry } from "../src/services/mcp/commands/PurchaseCatalogEntry.js";
import { isGiftableOffer } from "../src/store/gifting.js";
import { configureItemShop, itemShopOffers } from "../src/store/itemshop.js";
import { purchaseHistoryOf } from "../src/store/refunds.js";

// The item shop days of Seasons 2 to 11 that lacked items their wiki pages list (store/itemshop.js; tools/itemshop/raw has the
// pages as read).
const freeItems = new Set(["AthenaDance:eid_wir", "AthenaDance:toy_012_americanfootball"]);
const starts = { 2: "2017-12-14", 3: "2018-02-22", 4: "2018-05-01", 5: "2018-07-12", 6: "2018-09-27", 7: "2018-12-06", 8: "2019-02-28", 9: "2019-05-09",
  10: "2019-08-01", 11: "2019-10-15" };
const shop = (build, date) => inBuild(build, () => itemShopOffers(new Date(`${date}T12:00:00Z`), { mode: "fnbr", rotationHour: 0, seasonStarts: starts }));
const ids = (offers) => offers.map(({ templateId, price }) => `${templateId.split(":")[1].toLowerCase()} ${price}`);
const featured = (build, date) => ids(shop(build, date).BRWeeklyStorefront);
const daily = (build, date) => ids(shop(build, date).BRDailyStorefront);
const sells = (build, date, id) => [...featured(build, date), ...daily(build, date)].some((offer) => offer.startsWith(id));

test("2.5 sells its own February: Love Ranger, Cuddle Team Leader, Wukong; 2.4.2 Alpine Ace and Chomp Jr.; 2.4 none of them", () => {
  // The Battle Pass star sale (store/itemshop.js starSaleOffer) comes after the cosmetics.
  assert.deepEqual(featured("3889387", "2018-02-19").slice(0, 2), ["cid_071_athena_commando_m_wukong 2000", "pickaxe_id_025_dragon 800"]);
  assert.ok(sells("3889387", "2018-02-15", "cid_070_athena_commando_m_cupid 2000"));
  assert.ok(sells("3889387", "2018-02-11", "cid_069_athena_commando_f_pinkbear 2000"));
  assert.equal(shop("3870737", "2018-02-04").BRWeeklyStorefront.filter(({ templateId }) => templateId.includes("skidude")).length, 8);
  assert.ok(sells("3870737", "2018-02-02", "pickaxe_id_017_shark 1500"));
  for (const date of ["2018-02-02", "2018-02-04", "2018-02-11", "2018-02-19"]) {
    for (const id of ["pickaxe_id_017_shark", "cid_053", "cid_069", "cid_071"]) assert.equal(sells("3858292", date, id), false, `${id} on ${date}`);
  }
});

test("an item earlier data has under a working name is sold from the build that names it", () => {
  // Bear Force One, 2.4.2's "FIX NAME"; the Krakenaxe, 7.10's "TBD".
  assert.equal(sells("3870737", "2018-02-16", "glider_id_012_teddybear"), false);
  assert.ok(sells("3889387", "2018-02-16", "glider_id_012_teddybear 1500"));
  assert.equal(sells("4667333", "2019-02-22", "pickaxe_id_131_nautilus"), false);
  assert.ok(sells("4727874", "2019-02-22", "pickaxe_id_131_nautilus 500"));
});

test("Christmas 2018, 20 February 2019 and Season 9's days have what their pages list", () => {
  assert.ok(sells("4667333", "2018-12-27", "cid_050_athena_commando_m_holidaynutcracker 2000"));
  assert.ok(sells("4667333", "2018-12-28", "cid_317_athena_commando_m_winterghoul 1500"));
  assert.equal(shop("5046157", "2019-02-20").BRWeeklyStorefront.filter(({ templateId }) => /skidude|skigirl/.test(templateId)).length, 16);
  for (const [build, date, id] of [
    ["6005771", "2019-04-22", "glider_id_139_earthday 500"], ["7315705", "2019-05-26", "glider_id_139_earthday 500"],
    ["7315705", "2019-07-05", "wrap_095_weirdobjects 500"], ["7315705", "2019-07-05", "cid_157_athena_commando_m_starsandstripes 800"],
    ["7315705", "2019-07-07", "cid_467_athena_commando_m_weirdobjectspolice 1500"], ["7315705", "2019-06-13", "cid_344_athena_commando_m_icecream 1500"],
    ["7704164", "2019-08-14", "petcarrier_011_dog_raptor 1000"], ["9380822", "2019-08-22", "wrap_119_dragontag 300"],
    ["9380822", "2019-09-08", "pickaxe_id_133_demon 1200"], ["9380822", "2019-10-08", "wrap_043_bandolette 300"],
    ["9901083", "2019-11-06", "wrap_095_weirdobjects 500"]
  ]) assert.ok(sells(build, date, id), `${id} on ${date} in ${build}`);
  // 8.30's data has no Globetrotter.
  assert.equal(inBuild("5793395", athenaCosmetics)["AthenaGlider:glider_id_139_earthday"], undefined);
  assert.equal(sells("5793395", "2019-04-22", "glider_id_139_earthday"), false);
});

test("every history entry has a price, and {firstBuild} only where earlier data has the item under another name", () => {
  for (let season = 2; season <= 13; season++) {
    const { days } = JSON.parse(fs.readFileSync(new URL(`../src/store/itemshop-season${season}.json`, import.meta.url), "utf8"));
    for (const { date, featured: first, daily: second } of days) {
      for (const [id, price, tile] of [...first, ...second]) {
        assert.ok(Number.isInteger(price) && (price > 0 || freeItems.has(id)), `${date} ${id} ${price}`);
        if (tile?.firstBuild) assert.ok(inBuild(String(tile.firstBuild), athenaCosmetics)[id], `${date} ${id}`);
      }
    }
  }
});

test("Hot Marat and the Pigskin are free on their days: bought for 0, no returnable purchase, no gift", () => {
  for (const [build, date, id] of [["4573279", "2018-11-24", "AthenaDance:eid_wir"], ["4573279", "2018-11-25", "AthenaDance:eid_wir"],
    ["4834550", "2019-02-03", "AthenaDance:toy_012_americanfootball"], ["5046157", "2019-02-03", "AthenaDance:toy_012_americanfootball"]]) {
    const offer = shop(build, date).BRDailyStorefront.find(({ templateId }) => templateId === id);
    assert.equal(offer?.price, 0, `${id} on ${date} in ${build}`);
    assert.equal(isGiftableOffer(offer), false);
  }
  assert.equal(sells("4573279", "2018-11-26", "eid_wir"), false);
  // A custom shop's 0 is still no price: the item's usual one.
  const custom = { mode: "custom", custom: { featured: [], daily: [["AthenaDance:eid_wir", 0]] } };
  assert.ok(inBuild("4573279", () => itemShopOffers(new Date(), custom)).BRDailyStorefront[0].price > 0);

  // 3 February 2019 is Season 7's 60th day.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-shop-free-"));
  configureItemShop({ mode: "fnbr", rotationHour: 0, seasonStarts: { 7: new Date(Date.now() - 59 * 86400000).toISOString().slice(0, 10) } });
  try {
    inBuild("4834550", () => {
      const session = openSession(createProfileStore(dataDir), "free");
      const account = session.profile("profile0").profile;
      const held = () => Object.values(account.items).filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);
      const before = held();
      const offerId = itemShopOffers().BRDailyStorefront.find(({ templateId }) => templateId.endsWith("toy_012_americanfootball")).offerId;
      const buy = () => purchaseCatalogEntry({ req: { body: { offerId, currency: "MtxCurrency", expectedPrice: 0 } }, session, notifications: [] });
      buy();
      assert.ok(ownsCosmetic(session, "AthenaDance:toy_012_americanfootball"));
      assert.equal(held(), before);
      assert.deepEqual(purchaseHistoryOf(account.stats.attributes).purchases, []);
      assert.throws(buy, /already own/);
    });

    // The panel's full locker lends one: it can still be taken, and stays when the full locker goes and on other builds.
    const pigskin = "AthenaDance:toy_012_americanfootball";
    const session = inBuild("4834550", () => openSession(createProfileStore(dataDir), "lent"));
    inBuild("4834550", () => {
      grantPanelCosmetics(session, [pigskin, "AthenaDance:eid_wir"]);
      const { offerId } = itemShopOffers().BRDailyStorefront.find(({ templateId }) => templateId === pigskin);
      const notifications = [];
      purchaseCatalogEntry({ req: { body: { offerId, currency: "MtxCurrency", expectedPrice: 0 } }, session, notifications });
      assert.deepEqual(notifications[0].lootResult.items.map(({ itemType }) => itemType.toLowerCase()), [pigskin.toLowerCase()]);
      removeFullLocker(session);
      assert.deepEqual([ownsCosmetic(session, pigskin), ownsCosmetic(session, "AthenaDance:eid_wir")], [true, false]);
    });
    for (const build of ["4573279", "5046157", "7704164", "13777676"]) {
      inBuild(build, () => setUpAthena(session));
      assert.ok(ownsCosmetic(session, pigskin), build);
    }
  } finally {
    configureItemShop(null);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
