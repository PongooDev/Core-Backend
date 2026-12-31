import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { findOffer, storefronts } from "../src/store/catalog.js";

// The People, Weapon, Ranged, Melee and Trap Llamas: 350 V-Bucks, 200 from 4.0 (store/catalog.js kindOffers).
const kinds = ["personnel", "weapons", "ranged", "melee", "traps"].map((kind) => `CardPack:cardpack_bronze_${kind}`);
const page = (build, name = "CardPackStore") => inBuild(build, () => storefronts(null).find((storefront) => storefront.name === name)?.catalogEntries ?? []);
const kindsOf = (offers) => offers.filter(({ itemGrants }) => kinds.includes(itemGrants[0]?.templateId));

test("each build up to 7.00 sells the five llamas at its notes' price, after the Upgrade Llama", () => {
  for (const [build, price] of [["3541083", 350], ["3700114", 350], ["3807424", 350], ["4019403", 350], ["4039451", 200], ["4214610", 200], ["4629139", 200]]) {
    const offers = page(build);
    assert.equal(offers[0].itemGrants[0].templateId, "CardPack:cardpack_bronze", build);
    assert.equal(offers[0].prices[0].finalPrice, price === 350 ? 100 : 50, `${build}: 4.0's notes, "Upgrade Llama: 100 to 50"`);
    const ten = offers.find(({ offerId }) => offerId === "core_cardpack_bronze_x10");
    // Ten on 1.10 to 2.3, then the "11x Upgrade Llama Bundle", 1,000 V-Bucks and 500 from 4.0.
    if (ten) assert.deepEqual([ten.itemGrants[0].quantity, ten.title, ten.prices[0].finalPrice],
      Number(build) < 3870737 ? [10, "10 Upgrade Llamas", 750] : [11, "11x Upgrade Llama Bundle", price === 350 ? 1000 : 500], build);
    assert.deepEqual(kindsOf(offers).map(({ title }) => title), ["People Llama", "Weapon Llama", "Ranged Weapon Llama", "Melee Weapon Llama", "It's a Trap Llama"], build);
    assert.equal(offers.find(({ offerId }) => offerId === "core_voucher_cardpack_bronze").title, "Upgrade Llama", build);
    assert.deepEqual(kindsOf(offers).map(({ itemGrants }) => itemGrants[0].templateId), kinds, build);
    for (const { offerId, prices, metaAssetInfo } of kindsOf(offers)) {
      assert.deepEqual([prices[0].currencyType, prices[0].finalPrice], ["MtxCurrency", price], `${build} ${offerId}`);
      assert.match(metaAssetInfo.payload.packDefinition, /^\/Game\/Items\/CardPacks\/CardPack_Bronze_/);
      assert.ok(inBuild(build, () => findOffer(offerId)), "can be bought");
    }
  }
});

test("from 7.10's Loot page on, none is added", () => {
  for (const build of ["4667333", "4834550", "5046157", "13498980", "14113327"]) {
    for (const name of ["CardPackStore", "CardPackStoreGameplay", "CardPackStorePreroll"]) assert.equal(kindsOf(page(build, name)).length, 0, `${build} ${name}`);
  }
});

test("each holds its own kind", () => {
  inBuild("3700114", () => {
    const words = { personnel: /^(worker|manager|hid_|did_)/, traps: /^sid_(wall|floor|ceiling)_/, melee: /^sid_(edged|blunt|piercing)_/, ranged: /^sid_(assault|pistol|shotgun|sniper|launcher|explosive|bow)/ };
    for (const [kind, pattern] of Object.entries(words)) {
      const items = rollContents(`CardPack:cardpack_bronze_${kind}`).map(({ templateId }) => templateId).filter((templateId) => !templateId.startsWith("AccountResource:"));
      assert.ok(items.length >= 4, kind);
      for (const templateId of items) assert.match(templateId.split(":")[1].toLowerCase(), pattern, kind);
    }
  });
});
