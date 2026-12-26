import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inBuild } from "../src/builds/context.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findRealMoneyOffer, foundersOffers, grantRealMoneyOffer, offerBlocked, starterKitsOffers } from "../src/store/currency.js";
import { configureItemShop } from "../src/store/itemshop.js";

// The Pack Series, which sells Save the World from 13.20: the Metal Team Leader Pack, and from 8 September 2020 the Samurai Scrapper Pack
// in its place.
const metal = "core_stw_metalteamleader";
const samurai = "core_stw_samuraiscrapper";
const packs = (offers) => offers.map(({ offerId }) => offerId).filter((id) => id.startsWith("core_stw_"));

const onSeason14 = (day, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.round((Date.parse(day) - Date.parse("2020-08-27")) / dayMs);
  configureItemShop({ mode: "fnbr", seasonStarts: { 14: new Date((Math.floor(Date.now() / dayMs) - days) * dayMs).toISOString() } });
  try {
    return run();
  } finally {
    configureItemShop(null);
  }
};
const sold = (build, profile = { items: {} }) => inBuild(build, () => {
  const tab = packs(foundersOffers("buyer", profile));
  assert.deepEqual(packs(starterKitsOffers("buyer", profile)), tab, "the same pack in both modes' stores");
  return tab;
});

test("one pack at a time: Metal Team Leader's, and from 8 September 2020 Samurai Scrapper's", () => {
  onSeason14("2020-09-01", () => assert.deepEqual(sold("14211474"), [metal]));
  onSeason14("2020-09-10", () => assert.deepEqual(sold("14211474"), [samurai]));
  // Builds released after that day sell it at once.
  onSeason14("2020-08-28", () => assert.deepEqual(sold("14312695"), [samurai]));
  onSeason14("2020-11-25", () => assert.deepEqual(sold("14550713"), [samurai]));
  // Season 13's builds keep the first, 13.40 with the second one's data among them.
  for (const build of ["13777676", "14113327"]) assert.deepEqual(sold(build), [metal], build);
});

test("the Samurai Scrapper Pack gives Save the World, its quest and the Battle Royale cosmetics, once", () => {
  const dir = mkdtempSync(join(tmpdir(), "core-packseries-"));
  try {
    const store = createProfileStore(dir);
    onSeason14("2020-11-05", () => inBuild("14550713", () => {
      const session = openSession(store, "samurai");
      const { profile } = session.profile("profile0");
      const has = (tracked, id) => Object.values(tracked.items).some(({ templateId }) => templateId.toLowerCase() === id);
      assert.ok(!has(profile, "quest:stwstarterbundle02_getrewards"), "nobody has it by default");
      const offer = findRealMoneyOffer(samurai);
      assert.equal(offer.price, 1599);
      assert.equal(offerBlocked(offer, profile), null);
      grantRealMoneyOffer(session, offer);
      assert.ok(has(profile, "quest:stwstarterbundle02_getrewards") && has(profile, "token:campaignaccess"));
      assert.ok(!has(profile, "quest:stwstarterbundle01_getrewards"), "not the first pack's quest");
      const athena = session.profile("athena").profile;
      assert.ok(has(athena, "athenacharacter:cid_838_athena_commando_m_junksamurai") && has(athena, "athenabackpack:bid_592_junksamurai"));
      assert.match(offerBlocked(offer, profile), /once per account/);
      assert.deepEqual(sold("14550713", profile), []);
    }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
