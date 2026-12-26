import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { grantCosmetic, ownsCosmetic, removeLockerCosmetic } from "../src/profiles/athena.js";
import { shopBuildOf } from "../src/profiles/origins.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { giftCatalogEntry } from "../src/services/mcp/commands/GiftCatalogEntry.js";
import { purchaseCatalogEntry } from "../src/services/mcp/commands/PurchaseCatalogEntry.js";
import { refundMtxPurchase } from "../src/services/mcp/commands/RefundMtxPurchase.js";
import { bundledBackBlings, configureItemShop, itemShopOffers } from "../src/store/itemshop.js";
import { purchaseHistoryOf } from "../src/store/refunds.js";

// The outfits of Seasons 4 to 11 come with their back blings (store/itemshop.js bundledBackBlings), and whoever bought one
// without it gets it at a login (store/refunds.js giveMissedBackBlings).
const v42 = "4072250";
const v941 = "7609292";
const flutter = "AthenaCharacter:cid_450_athena_commando_f_butterfly";
const wings = "AthenaBackpack:bid_290_butterfly";
const at = (date) => new Date(`${date}T12:00:00Z`);

// Season 9's replay day 67 is 14 July 2019, Flutter's first day in the shop.
function withFlutterDay(fn) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-back-blings-"));
  configureItemShop({ mode: "fnbr", rotationHour: 0, seasonStarts: { 9: new Date(Date.now() - 66 * 86400000).toISOString().slice(0, 10) } });
  try {
    return inBuild(v941, () => fn((accountId) => openSession(createProfileStore(dataDir), accountId)));
  } finally {
    configureItemShop(null);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const athenaOf = (session) => session.profile("athena").profile;
const count = (session, templateId) => Object.values(athenaOf(session).items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).length;
const history = (session) => purchaseHistoryOf(session.profile("profile0").profile.stats.attributes);
const login = (session) => clientQuestLogin({ session, notifications: [], profileId: "athena" });
function buyFlutter(session) {
  grant(session, "Currency:mtxgiveaway", 5000);
  purchaseCatalogEntry({ req: { body: { offerId: "core_br_cid_450_athena_commando_f_butterfly", currency: "MtxCurrency", expectedPrice: 1200 } }, session, notifications: [] });
  assert.equal(history(session).purchases.at(-1).totalMtxPaid, 1200);
}
// The account as the shop before left it: the outfit alone, and the purchase listing no more. noted: whether the build was noted too.
function buyFlutterAlone(session, { noted = true, listed = true } = {}) {
  buyFlutter(session);
  removeLockerCosmetic(session, wings);
  const tracker = session.profile("profile0");
  tracker.setStat("mtx_purchase_history", { ...history(session), purchases: listed
    ? history(session).purchases.map((entry) => ({ ...entry, lootResult: entry.lootResult.filter(({ itemType }) => itemType.toLowerCase() !== wings.toLowerCase()) })) : [] });
  if (!noted) delete athenaOf(session).coreShopBuilds;
  assert.deepEqual([count(session, flutter), count(session, wings)], [1, 0]);
}

test("every pair's back bling is in 14.50's data and belongs to one outfit", () => inBuild("14643651", () => {
  const backBlings = Object.values(bundledBackBlings);
  // 11.01's eight Dead Ball outfits share two.
  const single = Object.entries(bundledBackBlings).filter(([outfit]) => !outfit.includes("soccerzombie")).map(([, backBling]) => backBling);
  assert.equal(new Set(single).size, single.length);
  for (const [outfit, backBling] of Object.entries(bundledBackBlings)) assert.ok(athenaCosmetics()[outfit] && athenaCosmetics()[backBling], outfit);
  // E.L.F. Shield is Codename E.L.F.'s (store/currency.js), not Cutiepie's.
  assert.equal(backBlings.includes("AthenaBackpack:bid_445_elf"), false);
}));

test("the shop sells Toxic Trooper with Pathogen on 4.2 and Flutter with Flutter Wings on 9.41, at the outfits' prices", () => {
  const offerOf = (build, season, start, date, templateId) => inBuild(build, () => {
    const shopConfig = { mode: "fnbr", rotationHour: 0, seasonStarts: { [season]: start } };
    configureItemShop(() => shopConfig);
    try {
      const offers = itemShopOffers(at(date), shopConfig);
      return [...offers.BRWeeklyStorefront, ...offers.BRDailyStorefront].find((offer) => offer.templateId === templateId);
    } finally {
      configureItemShop(null);
    }
  });
  const toxic = offerOf(v42, 4, "2018-05-01", "2018-05-18", "AthenaCharacter:cid_127_athena_commando_m_hazmat");
  assert.deepEqual([toxic.price, toxic.itemGrants.map(({ templateId }) => templateId)],
    [1500, ["AthenaCharacter:cid_127_athena_commando_m_hazmat", "AthenaBackpack:bid_050_hazmat"]]);
  const offer = offerOf(v941, 9, "2019-05-09", "2019-07-14", flutter);
  assert.deepEqual([offer.price, offer.itemGrants.map(({ templateId }) => templateId)], [1200, [flutter, wings]]);
});

test("every outfit of the table costs what its history says, the back bling inside", () => inBuild(v941, () => {
  const shopConfig = { mode: "fnbr", rotationHour: 0, seasonStarts: { 9: "2019-05-09" } };
  configureItemShop(() => shopConfig);
  try {
    let checked = 0;
    const { days } = JSON.parse(fs.readFileSync(new URL("../src/store/itemshop-season9.json", import.meta.url), "utf8"));
    for (const { date, featured, daily } of days) {
      const shop = itemShopOffers(at(date), shopConfig);
      const offers = [...shop.BRWeeklyStorefront, ...shop.BRDailyStorefront];
      for (const [templateId, price] of [...featured, ...daily].filter(([id]) => bundledBackBlings[id] && athenaCosmetics()[bundledBackBlings[id]])) {
        const offer = offers.find((candidate) => candidate.templateId === templateId);
        if (!offer) continue;
        assert.equal(offer.price, price, `${templateId} on ${date}`);
        assert.ok(offer.itemGrants.some((item) => item.templateId === bundledBackBlings[templateId]), `${templateId} on ${date}`);
        checked += 1;
      }
    }
    assert.ok(checked > 20, `${checked} offers`);
  } finally {
    configureItemShop(null);
  }
}));

test("whoever bought the outfit alone gets the back bling at the next login, once, and a return takes both", () => withFlutterDay((open) => {
  for (const [accountId, options] of [["noted", {}], ["listed", { noted: false }]]) {
    const session = open(accountId);
    buyFlutterAlone(session, options);
    login(session);
    assert.deepEqual([count(session, flutter), count(session, wings)], [1, 1], accountId);
    assert.equal(shopBuildOf(athenaOf(session), wings), options.noted === false ? null : v941);
    const [entry] = history(session).purchases;
    assert.deepEqual(entry.lootResult.map(({ itemType }) => itemType.toLowerCase()), [flutter.toLowerCase(), wings.toLowerCase()]);
    const before = JSON.stringify([athenaOf(session).items, history(session)]);
    login(session);
    assert.equal(JSON.stringify([athenaOf(session).items, history(session)]), before, "a second login changes nothing");
    refundMtxPurchase({ req: { body: { purchaseId: entry.purchaseId } }, session });
    assert.deepEqual([count(session, flutter), count(session, wings)], [0, 0]);
    login(session);
    assert.equal(count(session, wings), 0, "not given back after the return");
  }
}));

test("a gifted outfit gets it too; one the panel gave, or a back bling the panel took, doesn't", () => withFlutterDay((open) => {
  // A gift is noted for its receiver and in no purchase history of theirs.
  const gifted = open("gifted");
  buyFlutterAlone(gifted, { listed: false });
  login(gifted);
  assert.equal(count(gifted, wings), 1);
  assert.deepEqual(history(gifted).purchases, []);

  const panel = open("panel");
  grantCosmetic(panel, flutter);
  login(panel);
  assert.equal(count(panel, wings), 0);

  const taken = open("taken");
  buyFlutter(taken);
  login(taken);
  assert.equal(count(taken, wings), 1);
  assert.deepEqual(removeLockerCosmetic(taken, wings), { removed: true });
  login(taken);
  assert.equal(count(taken, wings), 0);
}));

test("a gift gives the friend both for the outfit's price, and neither side has a purchase to return", () => withFlutterDay((open) => {
  const sessions = { giver: open("giver"), friend: open("friend") };
  const accepted = { status: "ACCEPTED", created: new Date(Date.now() - 5 * 86400000).toISOString() };
  const context = { friends: { get: () => accepted }, settings: { get: () => ({}) } };
  const { giver, friend } = sessions;
  const vbucks = () => Object.values(giver.profile("profile0").profile.items).filter(({ templateId }) => templateId.toLowerCase().startsWith("currency:mtx"))
    .reduce((sum, item) => sum + item.quantity, 0);
  grant(giver, "Currency:mtxgiveaway", 5000);
  const before = vbucks();
  giftCatalogEntry({ req: { body: { offerId: "core_br_cid_450_athena_commando_f_butterfly", currency: "MtxCurrency", expectedTotalPrice: 1200, receiverAccountIds: ["friend"] } },
    session: giver, sessionFor: (accountId) => sessions[accountId] ?? null, context });
  assert.equal(before - vbucks(), 1200);
  assert.deepEqual([ownsCosmetic(friend, flutter), ownsCosmetic(friend, wings)], [true, true]);
  assert.deepEqual([ownsCosmetic(giver, flutter), ownsCosmetic(giver, wings)], [false, false]);
  assert.deepEqual([history(giver).purchases, history(friend).purchases], [[], []]);
  login(friend);
  assert.deepEqual([count(friend, flutter), count(friend, wings)], [1, 1]);
}));

// coreBlanketCosmetics: giveAllCosmetics'; coreGrantedCosmetics: the panel's full locker.
for (const list of ["coreBlanketCosmetics", "coreGrantedCosmetics"]) test(`a back bling the full locker lends becomes the buyer's own (${list})`, () => withFlutterDay((open) => {
  const session = open("lent");
  buyFlutterAlone(session);
  grantCosmetic(session, wings);
  athenaOf(session)[list] = [wings];
  login(session);
  assert.equal(count(session, wings), 1);
  assert.deepEqual(athenaOf(session)[list], []);
  assert.equal(shopBuildOf(athenaOf(session), wings), v941);
  // The purchase lists it, so the return takes both.
  const entry = history(session).purchases.at(-1);
  assert.deepEqual(entry.lootResult.map(({ itemType }) => itemType.toLowerCase()).sort(), [wings, flutter].map((id) => id.toLowerCase()).sort());
  refundMtxPurchase({ req: { body: { purchaseId: entry.purchaseId } }, session });
  assert.deepEqual([count(session, flutter), count(session, wings)], [0, 0]);
}));
