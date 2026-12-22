import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { epicBundleData, itemShopOffers } from "../src/store/itemshop.js";

// Fortnite 13.30 (CL-13884634, Update v13.30, 21 July 2020), Chapter 2 Season 3: its item shop.
const v1330 = "13884634";
const v1320 = "13777676";
const at = (iso) => new Date(iso);

test("13.30's item shop sells the update's outfits, Atlantean Fishstick from 23 July and the Galaxy Pack's; 13.20's can't", () => {
  const shop = (build, iso) => inBuild(build, () => itemShopOffers(at(iso), { mode: "original", seasonStarts: { 13: "2020-06-17" } })).BRWeeklyStorefront;
  const find = (offers, id) => offers.find(({ templateId }) => templateId.toLowerCase().includes(id));
  const fishstick = find(shop(v1330, "2020-07-23T12:00:00Z"), "cid_813_");
  assert.deepEqual(fishstick.itemGrants.map(({ templateId }) => templateId.split(":")[1]), ["cid_813_athena_commando_m_teriyakiatlantis", "bid_566_teriyakiatlantis"]);
  assert.ok(find(shop(v1330, "2020-08-01T12:00:00Z"), "cid_337_"), "Galaxy Scout");
  assert.equal(find(shop(v1320, "2020-07-23T12:00:00Z"), "cid_813_"), undefined);
  assert.deepEqual(["fortniteclassics", "galaxypack"].map((key) => [epicBundleData.bundles[key].firstBuild, epicBundleData.bundles[key].price]),
    [[Number(v1330), 1200], [Number(v1330), 2800]]);
});
