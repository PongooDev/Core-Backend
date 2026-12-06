import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { currencyOffers, hasStandaloneStorefront, standaloneOffers, standaloneRuntimeOptions } from "../src/store/currency.js";

// Core-Backend #497: from 11.20 (CL-10297577) the real-money offers with cosmetics are the item shop Standalone section's
// (BRStandaloneStorefront), not the Store tab's CurrencyStorefront, where they showed as a V-Bucks tile with "0 V-BUCKS".
const v1111 = "10082788";
const v1120 = "10297577";
const v1121 = "10481509";
const profile0 = { stats: { attributes: {} }, items: {} };
const ids = (offers) => offers.map(({ offerId }) => offerId).sort();

test("11.20 and 11.21 sell the starter pack in the Standalone section, the V-Bucks packs in the Store tab", () => {
  for (const build of [v1120, v1121]) {
    inBuild(build, () => {
      assert.ok(hasStandaloneStorefront());
      assert.deepEqual(standaloneRuntimeOptions(build), ["bEnableStandaloneStorefront=true"]);
      assert.ok(ids(standaloneOffers("acc", profile0)).includes("core_starter_br_s11"), build);
      const currency = ids(currencyOffers("acc", profile0));
      assert.ok(currency.includes("core_mtx_1000") && !currency.includes("core_starter_br_s11"), build);
      assert.ok(standaloneOffers("acc", profile0).every((offer) => offer.appStoreId.length === 8 && offer.realMoney), build);
    });
  }
});

test("11.11 keeps the starter pack in the Store tab, with no Standalone section", () => {
  inBuild(v1111, () => {
    assert.equal(hasStandaloneStorefront(), false);
    assert.deepEqual(standaloneRuntimeOptions(v1111), []);
    assert.deepEqual(standaloneOffers("acc", profile0), []);
    assert.ok(ids(currencyOffers("acc", profile0)).includes("core_starter_br_s11"));
  });
});
