import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { viewProfile } from "../src/profiles/common.js";
import { subscriptionFor } from "../src/services/content/crew.js";
import { activeSubscriptions, startCrewMembership, subscriptionsStat } from "../src/store/crew.js";
import { configureCrewMonth, crewMonthValue, crewOfferId, crewSetNow, crewSets } from "../src/store/crewsets.js";
import { crewPackOf, findCatalogRealMoneyOffer, offerBlocked, offerRequirements, starterKitsOffers } from "../src/store/currency.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { post, request, startBackend } from "./helpers.js";

// Fortnite Crew's sets by the month of the season's calendar (CoreV2 #1245).
const v1500 = "14835335";
const v1510 = "15014719";
const v1521 = "15083856";
const [december, january, february] = crewSets;
// Not a real set: 15.00 holds December's alone, so a later month is played with other cosmetics of its data.
const later = { ...december, month: "2021-01", name: "January 2021", offerId: "core_crew_test", cosmetics: ["AthenaCharacter:CID_957_Athena_Commando_F_Ponytail"] };
const missing = { ...later, month: "2021-02", offerId: "core_crew_missing", cosmetics: ["AthenaCharacter:CID_000_NotInTheFiles"] };
const sets = [december, later, missing];
const onCalendar = (run, month = "calendar") => {
  configureItemShop({ mode: "fnbr", seasonStarts: { 15: "2020-12-02" } });
  configureCrewMonth(() => month);
  try {
    return inBuild(v1500, run);
  } finally {
    configureItemShop(null);
    configureCrewMonth(() => "calendar");
  }
};
const now = (iso, from = sets) => crewSetNow(new Date(iso), from)?.month;

test("the set is the calendar month's, and a month whose set the build lacks keeps the one before it", () => onCalendar(() => {
  assert.equal(now("2020-12-02T00:00:00Z"), "2020-12");
  assert.equal(now("2020-12-31T23:59:59Z"), "2020-12");
  assert.equal(now("2021-01-01T00:00:00Z"), "2021-01");
  assert.equal(now("2021-02-10T00:00:00Z"), "2021-01");
  assert.equal(now("2021-02-10T00:00:00Z", crewSets), "2020-12");
  assert.equal(inBuild("14786821", () => now("2020-12-10T00:00:00Z")), undefined);
}));

test("15.10 has January 2021's set, Green Arrow's, from 1 January", () => onCalendar(() => inBuild(v1510, () => {
  assert.equal(now("2020-12-31T23:59:59Z", crewSets), "2020-12");
  for (const iso of ["2021-01-01T00:00:00Z", "2021-02-10T00:00:00Z"]) {
    const at = new Date(iso);
    assert.equal(now(iso, crewSets), "2021-01", iso);
    assert.equal(findCatalogRealMoneyOffer(crewOfferId, at).offerId, january.offerId);
    assert.equal(starterKitsOffers("player", undefined, at).filter(({ metaInfo }) => metaInfo?.IsSubscription).length, 1);
    assert.equal(subscriptionFor(v1510, at).purchaseSubscriptionDetails.skinDescription, "January 2021: the Green Arrow outfit with its back bling and pickaxe.");
  }
})));

test("15.21 has February 2021's set, Vi's, from 1 February, and 15.10 keeps January's", () => onCalendar(() => {
  inBuild(v1521, () => {
    assert.equal(now("2021-01-31T23:59:59Z", crewSets), "2021-01");
    const at = new Date("2021-02-01T00:00:00Z");
    assert.equal(now(at.toISOString(), crewSets), "2021-02");
    assert.equal(findCatalogRealMoneyOffer(crewOfferId, at).offerId, february.offerId);
    assert.equal(starterKitsOffers("player", undefined, at).filter(({ metaInfo }) => metaInfo?.IsSubscription).length, 1);
    assert.equal(subscriptionFor(v1521, at).purchaseSubscriptionDetails.skinDescription, "February 2021: the Vi outfit with its back bling, pickaxe, wrap and loading screen.");
  });
  assert.equal(inBuild(v1510, () => now("2021-02-10T00:00:00Z", crewSets)), "2021-01");
}));

test("the host's fixed month holds, unless the build lacks its set", () => {
  assert.equal(onCalendar(() => now("2021-01-10T00:00:00Z"), "2020-12"), "2020-12");
  assert.equal(onCalendar(() => now("2020-12-10T00:00:00Z"), "2021-02"), "2020-12");
  assert.deepEqual(["calendar", "2020-12", "2021-02", "2021-03"].map(crewMonthValue), ["calendar", "2020-12", "2021-02", undefined]);
});

test("each set is bought once, and December's purchase leaves a later one open", () => {
  const profile = { stats: { attributes: { in_app_purchases: { fulfillmentCounts: { [crewOfferId]: 1 } } } }, items: {} };
  assert.ok(offerBlocked(crewPackOf(december), profile));
  assert.equal(offerBlocked(crewPackOf(later), profile), null);
  assert.equal(offerRequirements(crewPackOf(later))[0].requiredId, later.offerId);
  assert.equal(crewPackOf(later).catalogOfferId, crewOfferId);
});

test("15.00's catalog has one Crew offer in every month of the season, and its page has the set's text", () => onCalendar(() => {
  for (const iso of ["2020-12-10T00:00:00Z", "2021-01-10T00:00:00Z", "2021-03-10T00:00:00Z"]) {
    const at = new Date(iso);
    const [crew, ...others] = starterKitsOffers("player", undefined, at).filter(({ metaInfo }) => metaInfo?.IsSubscription);
    assert.deepEqual([crew.offerId, others.length], [crewOfferId, 0], iso);
    assert.equal(findCatalogRealMoneyOffer(crewOfferId, at).offerId, december.offerId);
    const page = subscriptionFor(v1500, at);
    assert.equal(page.purchaseSubscriptionDetails.skinDescription, "December 2020: the Galaxia outfit with its style, back bling and pickaxe.");
    assert.equal(page.currentRewards.mtxTitle, "1,000 V-BUCKS");
  }
  assert.equal(subscriptionFor("14786821"), undefined);
  assert.equal(subscriptionFor(undefined), undefined);
}));

test("the admin panel sets the Crew month", async () => {
  const backend = await startBackend();
  try {
    const shop = async () => (await request(backend.port, "GET", "/admin/api/shop?season=15")).body;
    const first = await shop();
    assert.deepEqual([first.crewMonth, first.crewSets, first.crewSetNow], ["calendar", [{ month: "2020-12", name: "December 2020" }, { month: "2021-01", name: "January 2021" }, { month: "2021-02", name: "February 2021" }], "December 2020"]);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { crewMonth: "2020-12" })).status, 200);
    assert.equal((await shop()).crewMonth, "2020-12");
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { crewMonth: "2021-03" })).status, 400);
    assert.equal((await request(backend.port, "GET", "/admin/api/shop?season=14")).body.crewSetNow, null);
  } finally {
    backend.close();
  }
});

test("the dates the Crew screen reads are the membership's end and, for the V-Bucks, its start, for a record from before they were kept too", () => {
  const subscriptionEndDate = "2027-01-27T08:10:00.000Z";
  const old = { uniqueSubscriptionId: "a", subscriptionEndDate };
  const profile = { version: "x", wipeNumber: 1, stats: { attributes: { [subscriptionsStat]: [old] } }, items: {} };
  const at = new Date("2027-01-01T00:00:00Z");
  assert.equal(activeSubscriptions([old], at)[0].nextRenewalRewardDate, subscriptionEndDate);
  mock.timers.enable({ apis: ["Date"], now: at });
  try {
    const [shown] = inBuild(v1500, () => viewProfile(profile, "common_core")).stats.attributes[subscriptionsStat];
    assert.equal(shown.nextRenewalRewardDate, subscriptionEndDate);
    assert.equal(shown.lastRenewalRewardDate, "2026-12-27T08:10:00.000Z");
  } finally {
    mock.timers.reset();
  }
  const kept = {};
  startCrewMembership({ profile: () => ({ setStat: (name, value) => { kept[name] = value; } }) }, new Date("2026-12-27T08:10:00Z"));
  const [membership] = kept[subscriptionsStat];
  assert.deepEqual([membership.subscriptionEndDate, membership.nextRenewalRewardDate, membership.lastRenewalRewardDate],
    [subscriptionEndDate, subscriptionEndDate, "2026-12-27T08:10:00.000Z"]);
});
