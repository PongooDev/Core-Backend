import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaSeason } from "../src/gamedata/athena.js";
import { setUpAthena } from "../src/profiles/athena.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { purchaseCatalogEntry } from "../src/services/mcp/commands/PurchaseCatalogEntry.js";
import { storefronts } from "../src/store/catalog.js";
import { configureGifting } from "../src/store/gifting.js";

// Core-Backend #590: the Battle Pass screen's second option is the Battle Bundle, with Battle Pass gifting on too.
// [build, version, season, the season's storefront has the gift offer while gifting is on, the screen is UBattlePassScreen]
const builds = [
  ["3807424", "1.11", 2, false, false], ["3901517", "3.0", 3, false, false], ["5203069", "8.00", 8, false, false], ["6337466", "9.00", 9, false, false],
  ["9380822", "10.40", 10, true, false], ["9603448", "11.00", 11, true, true], ["11556442", "12.00", 12, true, true], ["13649278", "13.00", 13, true, true],
  ["14211474", "14.00", 14, true, true], ["14312695", "14.10", 14, true, true], ["14354056", "14.20", 14, true, true], ["14456520", "14.30", 14, true, true], ["14550713", "14.40", 14, true, true], ["14643651", "14.50", 14, true, true], ["14786821", "14.60", 14, true, true]
];

const isGift = ({ metaInfo }) => metaInfo.some(({ key, value }) => key === "SeasonGift" && value === "true");
// UBattlePassScreen::ParseStoreCatalog (read in 12.00, 13.40 and 14.00; 11.00 is taken to be the same; 14.00 0xFFFF80099EB20170): the offers by sortPriority, highest first; a gift offer
// fills the gift slot and then, like every other offer that isn't the pass or the level one, the bundle's.
function parseStoreCatalog(entries, season) {
  const slots = {};
  for (const entry of [...entries].sort((a, b) => b.sortPriority - a.sortPriority)) {
    if (entry.offerId === season.battlePassOfferId) slots.pass = entry;
    else if (entry.offerId === season.battlePassLevelOfferId) slots.level = entry;
    else {
      if (isGift(entry) && entry.giftInfo?.bIsEnabled) slots.gift = entry;
      slots.bundle = entry;
    }
  }
  return slots;
}

function player(build, settings, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-590-"));
  try {
    inBuild(build, () => {
      configureGifting(settings);
      const session = openSession(createProfileStore(dir), "buyer");
      setUpAthena(session);
      grant(session, "Currency:MtxPurchased", 10000);
      run({
        session,
        stats: () => session.profile("athena").profile.stats.attributes,
        vbucks: () => Object.values(session.profile("profile0").profile.items)
          .filter(({ templateId }) => templateId.toLowerCase().startsWith("currency:mtx")).reduce((sum, item) => sum + item.quantity, 0),
        entries: () => storefronts(session.profile("profile0").profile, new Date(), { athena: session.profile("athena").profile })
          .find(({ name }) => name === athenaSeason().storefront).catalogEntries,
        buy: ({ offerId, prices }, purchaseQuantity = 1) => purchaseCatalogEntry({ req: { body: { offerId, purchaseQuantity, currency: "MtxCurrency",
          expectedPrice: prices[0].finalPrice * purchaseQuantity } }, session, notifications: [] })
      });
    });
  } finally {
    configureGifting(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

for (const [build, version, seasonNumber, hasGift, newScreen] of builds) {
  for (const giftingBattlePass of [false, true]) {
    test(`#590: ${version} offers the Battle Pass and the Battle Bundle, Battle Pass gifting ${giftingBattlePass ? "on" : "off"}`, () => {
      player(build, { giftingBattlePass }, ({ entries, buy, stats, vbucks }) => {
        const season = athenaSeason();
        assert.equal(season.seasonNumber, seasonNumber);
        const listed = entries();
        assert.equal(listed.filter(isGift).length, hasGift && giftingBattlePass ? 1 : 0);
        // The offers with a tile (the gift offer has none), at full price: the pass first, then the bundle.
        const [pass, bundle, ...more] = listed.filter(({ displayAssetPath, devName }) => displayAssetPath && !devName.includes(".Token."));
        assert.deepEqual(more, []);
        assert.equal(pass.title, "Battle Pass");
        assert.equal(bundle.title, "Battle Bundle");
        assert.equal(bundle.prices[0].finalPrice, 2800);
        assert.ok(pass.sortPriority > bundle.sortPriority);
        if (newScreen) {
          const slots = parseStoreCatalog(listed, season);
          assert.equal(slots.pass, pass);
          assert.equal(slots.bundle, bundle, `the second button is ${slots.bundle.offerId}`);
          assert.equal(slots.level.title, "Battle Pass Level");
          assert.equal(Boolean(slots.gift), giftingBattlePass);
        }

        // The pass and 25 tiers bought one after the other, 4,700 V-Bucks: the bundle gives the same for 2,800.
        const apart = {};
        player(build, { giftingBattlePass }, (other) => {
          other.buy(pass);
          other.buy(listed.find(({ title }) => title === "Battle Pass Level"), 25);
          Object.assign(apart, { level: other.stats().book_level, vbucks: other.vbucks() });
        });
        configureGifting({ giftingBattlePass });
        assert.notEqual(stats().book_purchased, true);
        buy(bundle);
        assert.equal(stats().book_purchased, true);
        const [level, after] = [stats().book_level, vbucks()];
        assert.equal(level, apart.level);
        assert.ok(level >= 26, "25 tiers past the first, and what the Battle Stars among Season 2's rewards add");
        assert.equal(after, apart.vbucks + 4700 - 2800);
        for (const offer of [bundle, pass]) assert.throws(() => buy(offer), /already own the Battle Pass/);
        assert.equal(vbucks(), after, "a refused purchase costs nothing");
        assert.equal(stats().book_level, level);
        assert.equal(entries().some(({ title }) => title === "Battle Bundle"), false, "an owner is not offered the bundle");
      });
    });
  }
}
