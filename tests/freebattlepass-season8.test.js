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

test("Season 8's free token: AthenaSeason8's FreeTokenItemPrimaryAssetId in 8.00's data, none on 7.40 or Season 9", () => {
  assert.equal(inBuild(v800, seasonFreeToken), s08Token);
  assert.equal(inBuild(v740, seasonFreeToken), null, "7.40's data has only the Overtime token");
  assert.equal(inBuild(v900, seasonFreeToken), null, "Season 9 names no free token");
  // Without the token the offers are as before: the V-Bucks pass first, denied to a token holder by the client's check.
  const offers = inBuild(v800, () => battlePassOffers());
  assert.deepEqual(offers.map(({ offerId, price }) => [offerId, price]),
    [["core_br_season8_battlepass", 950], ["core_br_season8_battlebundle", 2800], ["E07E41D52D4A425F8DC6592496B75301", 150]]);
  assert.deepEqual(offers[0].requirements, [{ requirementType: "DenyOnItemOwnership", requiredId: s08Token, minQuantity: 1 }]);
  // Seasons without a free token keep offers without requirements.
  assert.equal(inBuild(v740, () => battlePassOffers())[0].requirements, undefined);
  assert.equal(inBuild(v900, () => battlePassOffers())[0].requirements, undefined);
});

test("7.40's Overtime token becomes Season 8's on 8.00, and the pass is claimed for it", () => withStore((store) => {
  overtimePlayer(store, "overtime757");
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

    // The storefront offers the pass for the token in place of the V-Bucks pass; the bundle and tiers stay.
    const entries = passStorefront(session).catalogEntries;
    assert.deepEqual(entries.map(({ offerId }) => offerId),
      ["core_br_season8_battlepass_token", "core_br_season8_battlebundle", "E07E41D52D4A425F8DC6592496B75301"]);
    const [claim] = entries;
    assert.equal(claim.devName, "BR.Season8.BattlePass.Token.01");
    assert.deepEqual(claim.prices.map(({ currencyType, currencySubType, finalPrice }) => [currencyType, currencySubType, finalPrice]),
      [["GameItem", s08Token, 1]]);
    assert.deepEqual(claim.requirements, [{ requirementType: "RequireItemOwnership", requiredId: s08Token, minQuantity: 1 }]);
    assert.equal(claim.displayAssetPath, "/Game/Catalog/DisplayAssets/DA_BR_Season8_BattlePass.DA_BR_Season8_BattlePass");

    // The claim takes the token and no V-Bucks.
    grant(session, "Currency:mtxpurchased", 1000);
    buy(session, { offerId: claim.offerId, currency: "GameItem", currencySubType: s08Token, expectedPrice: 1 });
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

test("Without the token the pass isn't claimed for it, and 7.40's token stays on 7.40", () => withStore((store) => {
  inBuild(v800, () => {
    const session = openSession(store, "notoken757");
    setUpAthena(session);
    athenaQuestLogin(session);
    assert.deepEqual(passStorefront(session).catalogEntries.map(({ offerId }) => offerId),
      ["core_br_season8_battlepass", "core_br_season8_battlebundle", "E07E41D52D4A425F8DC6592496B75301"]);
    assert.throws(() => buy(session, { offerId: "core_br_season8_battlepass_token", currency: "GameItem", currencySubType: s08Token }),
      /costs 1 Token:athena_battlepassdiscounttoken_s08 and you have 0/);
    assert.equal(session.profile("athena").profile.stats.attributes.book_purchased ?? false, false);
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
