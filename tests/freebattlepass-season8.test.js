import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { battlePassOffers, seasonFreeToken } from "../src/battlepass/season2.js";
import { inBuild } from "../src/builds/context.js";
import { athenaQuestLogin, setUpAthena } from "../src/profiles/athena.js";
import { findItem } from "../src/profiles/items.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { purchaseCatalogEntry } from "../src/services/mcp/commands/PurchaseCatalogEntry.js";
import { storefronts } from "../src/store/catalog.js";

// CoreV2 #757: 7.40's Overtime token claims the Season 8 Battle Pass on 8.00 (battlepass/season2.js seasonFreeToken,
// profiles/seasons.js settleFreeBattlePassToken).
const v740 = "5046157";
const v800 = "5203069";
const v900 = "6337466";
const overtimeToken = "Token:athena_freebattlepasstoken";
const s08Token = "Token:athena_battlepassdiscounttoken_s08";

const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-757-"));
  try {
    return run(createProfileStore(dir));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const held = (session, templateId) => Object.values(session.profile("athena").profile.items)
  .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).reduce((sum, item) => sum + (item.quantity ?? 1), 0);
const passStorefront = (session) => storefronts(session.profile("profile0").profile, new Date(), { athena: session.profile("athena").profile })
  .find(({ name }) => name === "BRSeason8");
const buy = (session, body) => purchaseCatalogEntry({ req: { body: { purchaseQuantity: 1, ...body } }, session, notifications: [] });

// A player who did the 13 Overtime Challenges on 7.40, then logs in on 8.00.
function overtimePlayer(store, name) {
  inBuild(v740, () => {
    const session = openSession(store, name);
    setUpAthena(session);
    session.profile("athena").addItem(crypto.randomUUID(), { templateId: overtimeToken, attributes: { item_seen: false }, quantity: 1 });
    session.commit();
  });
}

const require = (requirementType) => [{ requirementType, requiredId: s08Token, minQuantity: 1 }];
// The bundle is denied to a holder of the pass (Core-Backend #497): DenyOnFulfillment of the pass offer's id.
const heldPass = { requirementType: "DenyOnFulfillment", requiredId: "core_br_season8_battlepass", minQuantity: 1 };
const allOffers = ["core_br_season8_battlepass_token", "core_br_season8_battlebundle_token", "core_br_season8_battlepass",
  "core_br_season8_battlebundle", "E07E41D52D4A425F8DC6592496B75301"];

test("Season 8's free token: AthenaSeason8's FreeTokenItemPrimaryAssetId in 8.00's data, none on 7.40 or Season 9", () => {
  assert.equal(inBuild(v800, seasonFreeToken), s08Token);
  assert.equal(inBuild(v740, seasonFreeToken), null, "7.40's data has only the Overtime token");
  assert.equal(inBuild(v900, seasonFreeToken), null, "Season 9 names no free token");
  // Every player gets the discounted pass and bundle for a holder and the full-price ones for the rest; the client
  // shows the ones whose requirements its profile meets.
  const offers = inBuild(v800, () => battlePassOffers());
  assert.deepEqual(offers.map(({ offerId, price, regularPrice, requirements }) => [offerId, price, regularPrice ?? price, requirements]), [
    ["core_br_season8_battlepass_token", 0, 950, require("RequireItemOwnership")],
    ["core_br_season8_battlebundle_token", 1850, 2800, [...require("RequireItemOwnership"), heldPass]],
    ["core_br_season8_battlepass", 950, 1800, require("DenyOnItemOwnership")],
    ["core_br_season8_battlebundle", 2800, 2800, [...require("DenyOnItemOwnership"), heldPass]],
    ["E07E41D52D4A425F8DC6592496B75301", 150, 150, undefined]]);
  assert.ok(offers.every(({ currencyType }) => currencyType === "MtxCurrency"));
  // Seasons without a free token keep their offers as before.
  for (const build of [v740, v900]) {
    const other = inBuild(build, () => battlePassOffers());
    assert.equal(other.length, 3, build);
    assert.ok(other.filter(({ battlePass }) => battlePass !== "bundle").every(({ requirements }) => requirements === undefined), build);
    const [bundle] = other.filter(({ battlePass }) => battlePass === "bundle");
    assert.deepEqual(bundle.requirements.map(({ requirementType, minQuantity }) => [requirementType, minQuantity]), [["DenyOnFulfillment", 1]], build);
    assert.equal(bundle.requirements[0].requiredId, other.find(({ battlePass }) => battlePass === "pass").offerId, build);
  }
});

test("7.40's Overtime token becomes Season 8's on 8.00; the pass is free and the bundle 1,850 with it", () => withStore((store) => {
  overtimePlayer(store, "overtime757");
  // The catalog the client fetches at login, before its quest login turns the token, already holds the discounted offers.
  inBuild(v800, () => {
    const session = openSession(store, "overtime757");
    assert.deepEqual(passStorefront(session).catalogEntries.map(({ offerId }) => offerId), allOffers);
  });
  inBuild(v740, () => {
    const session = openSession(store, "overtime757");
    athenaQuestLogin(session);
    assert.equal(held(session, overtimeToken), 1, "7.40 keeps its own token");
    session.commit();
  });
  inBuild(v800, () => {
    const session = openSession(store, "overtime757");
    setUpAthena(session);
    athenaQuestLogin(session);
    assert.equal(session.profile("athena").profile.stats.attributes.season_num, 8);
    assert.equal(held(session, overtimeToken), 0);
    assert.equal(held(session, s08Token), 1);

    const entries = passStorefront(session).catalogEntries;
    assert.deepEqual(entries.map(({ offerId }) => offerId), allOffers);
    const [claim, bundle] = entries;
    assert.equal(claim.devName, "BR.Season8.BattlePass.Token.01");
    assert.deepEqual(claim.prices.map(({ currencyType, regularPrice, finalPrice }) => [currencyType, regularPrice, finalPrice]), [["MtxCurrency", 950, 0]]);
    assert.deepEqual(bundle.prices.map(({ currencyType, regularPrice, finalPrice }) => [currencyType, regularPrice, finalPrice]), [["MtxCurrency", 2800, 1850]]);
    assert.deepEqual(claim.requirements, require("RequireItemOwnership"));
    assert.equal(claim.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_BR_Season8_BattlePass.DA_BR_Season8_BattlePass");

    // The claim takes the token and no V-Bucks.
    grant(session, "Currency:mtxpurchased", 1000);
    buy(session, { offerId: claim.offerId, currency: "MtxCurrency", expectedPrice: 0 });
    assert.equal(session.profile("athena").profile.stats.attributes.book_purchased, true);
    assert.equal(held(session, s08Token), 0);
    const account = session.profile("profile0").profile;
    assert.equal(account.items[findItem(account, "Currency:mtxpurchased")].quantity, 1000);
    // An owned pass leaves the storefront; a second login converts nothing more.
    assert.deepEqual(passStorefront(session).catalogEntries.map(({ offerId }) => offerId), ["E07E41D52D4A425F8DC6592496B75301"]);
    athenaQuestLogin(session);
    assert.equal(held(session, s08Token), 0);
    session.commit();
  });
}));

test("The bundle at the token's discount: 1,850 V-Bucks and the token, and nothing taken when the V-Bucks fall short", () => withStore((store) => {
  overtimePlayer(store, "bundle757");
  inBuild(v800, () => {
    const session = openSession(store, "bundle757");
    setUpAthena(session);
    athenaQuestLogin(session);
    grant(session, "Currency:mtxpurchased", 1000);
    assert.throws(() => buy(session, { offerId: "core_br_season8_battlebundle_token", currency: "MtxCurrency", expectedPrice: 1850 }));
    assert.equal(held(session, s08Token), 1, "the token stays when the V-Bucks fall short");
    grant(session, "Currency:mtxpurchased", 1000);
    buy(session, { offerId: "core_br_season8_battlebundle_token", currency: "MtxCurrency", expectedPrice: 1850 });
    const { attributes } = session.profile("athena").profile.stats;
    assert.equal(attributes.book_purchased, true);
    assert.equal(attributes.book_level, 26);
    assert.equal(held(session, s08Token), 0);
    const account = session.profile("profile0").profile;
    assert.equal(account.items[findItem(account, "Currency:mtxpurchased")].quantity, 150);
    session.commit();
  });
}));

test("Without the token the discounted offers aren't sold, and 7.40's token stays on 7.40", () => withStore((store) => {
  inBuild(v800, () => {
    const session = openSession(store, "notoken757");
    setUpAthena(session);
    athenaQuestLogin(session);
    grant(session, "Currency:mtxpurchased", 3000);
    for (const offerId of ["core_br_season8_battlepass_token", "core_br_season8_battlebundle_token"]) {
      assert.throws(() => buy(session, { offerId, currency: "MtxCurrency" }), /needs Token:athena_battlepassdiscounttoken_s08/);
    }
    assert.equal(session.profile("athena").profile.stats.attributes.book_purchased ?? false, false);
    const account = session.profile("profile0").profile;
    assert.equal(account.items[findItem(account, "Currency:mtxpurchased")].quantity, 3000);
    session.commit();
  });
  overtimePlayer(store, "stays757");
  inBuild(v740, () => {
    const session = openSession(store, "stays757");
    athenaQuestLogin(session);
    assert.equal(held(session, overtimeToken), 1);
    assert.equal(held(session, s08Token), 0);
  });
}));

test("Buying the Battle Pass counts it in profile0's fulfillmentCounts, which the bundle offer denies on (Core-Backend #497)", () => withStore((store) => {
  inBuild(v900, () => {
    const session = openSession(store, "bundle497");
    setUpAthena(session);
    athenaQuestLogin(session);
    grant(session, "Currency:mtxpurchased", 3000);
    const counts = () => session.profile("profile0").profile.stats.attributes.in_app_purchases.fulfillmentCounts;
    const [pass, bundle] = ["pass", "bundle"].map((kind) => battlePassOffers().find(({ battlePass }) => battlePass === kind));
    assert.equal(counts()[pass.offerId], undefined);
    buy(session, { offerId: pass.offerId, currency: "MtxCurrency" });
    assert.equal(counts()[pass.offerId], 1);
    assert.deepEqual(bundle.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: pass.offerId, minQuantity: 1 }]);
    session.commit();
  });
}));
