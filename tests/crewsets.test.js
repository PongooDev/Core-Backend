import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { viewProfile } from "../src/profiles/common.js";
import { subscriptionFor } from "../src/services/content/crew.js";
import { activeSubscriptions, currentSubscriptions, startCrewMembership, subscriptionsStat } from "../src/store/crew.js";
import { configureCrewMonth, crewMonthValue, crewOfferId, crewSetNow, crewSets } from "../src/store/crewsets.js";
import { crewPackOf, giveCrewPack, findCatalogRealMoneyOffer, offerBlocked, offerRequirements, starterKitsOffers, starterKitsStorefront } from "../src/store/currency.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { sectionMetaInfo } from "../src/store/shopsections.js";
import { post, request, send, startBackend, userLogin } from "./helpers.js";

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

test("16.00 has March 2021's set with Season 6's Battle Pass until 31 March, then April's, Alli's (#1245)", () => {
  configureItemShop({ mode: "fnbr", seasonStarts: { 16: "2021-03-16" } });
  try {
    inBuild("15685441", () => {
      const shown = (iso) => {
        const at = new Date(iso);
        const [crew, ...others] = starterKitsOffers("player", undefined, at).filter(({ metaInfo }) => metaInfo?.IsSubscription);
        assert.equal(others.length, 0);
        const { currentRewards, nextRewards, purchaseSubscriptionDetails } = subscriptionFor("15685441", at);
        assert.deepEqual([currentRewards.battlepassDescription, nextRewards.battlepassDescription], ["Chapter 2 Season 6", "Next Battle Pass on Chapter 2 Season 7"]);
        return [now(iso, crewSets), sectionMetaInfo(starterKitsStorefront, crew).find(({ key }) => key === "TileSize").value, purchaseSubscriptionDetails.skinDescription.split(":")[0], Boolean(currentRewards.skinImageURL)];
      };
      assert.deepEqual(shown("2021-03-16T12:00:00Z"), ["2021-03", "TripleWide", "March 2021", true]);
      assert.deepEqual(shown("2021-03-31T23:59:59Z"), ["2021-03", "TripleWide", "March 2021", true]);
      assert.deepEqual(shown("2021-04-01T00:00:00Z"), ["2021-04", "Normal", "April 2021", false]);
      assert.equal(now("2021-06-01T00:00:00Z", crewSets), "2021-04");
    });
  } finally { configureItemShop(null); }
  assert.equal(subscriptionFor("15526472").currentRewards.battlepassDescription, "Chapter 2 Season 5");
});

test("the host's fixed month holds, unless the build lacks its set", () => {
  assert.equal(onCalendar(() => now("2021-01-10T00:00:00Z"), "2020-12"), "2020-12");
  assert.equal(onCalendar(() => now("2020-12-10T00:00:00Z"), "2021-02"), "2020-12");
  assert.deepEqual(["calendar", "2020-12", "2021-02", "2021-04", "2021-05"].map(crewMonthValue), ["calendar", "2020-12", "2021-02", "2021-04", undefined]);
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
    assert.deepEqual([first.crewMonth, first.crewSets, first.crewSetNow], ["calendar", [{ month: "2020-12", name: "December 2020" }, { month: "2021-01", name: "January 2021" }, { month: "2021-02", name: "February 2021" }, { month: "2021-03", name: "March 2021" }, { month: "2021-04", name: "April 2021" }], "December 2020"]);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { crewMonth: "2020-12" })).status, 200);
    assert.equal((await shop()).crewMonth, "2020-12");
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { crewMonth: "2021-05" })).status, 400);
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

test("a membership renews by the month from the same day, a cancelled one ends, and one from before renewals goes on only if it still runs (#609)", () => {
  const record = { uniqueSubscriptionId: "a", willAutoRenew: true, subscriptionEndDate: "2027-01-31T08:00:00.000Z" };
  const at = (iso, change = {}) => activeSubscriptions([{ ...record, ...change }], new Date(iso))[0];
  assert.equal(at("2027-01-30T00:00:00Z").subscriptionEndDate, record.subscriptionEndDate);
  const renewed = at("2027-03-05T00:00:00Z");
  assert.deepEqual([renewed.subscriptionEndDate, renewed.nextRenewalRewardDate, renewed.lastRenewalRewardDate, renewed.willAutoRenew],
    ["2027-03-31T08:00:00.000Z", "2027-03-31T08:00:00.000Z", "2027-02-28T08:00:00.000Z", true]);
  const canceled = { willAutoRenew: false, canceledAt: "2027-01-10T00:00:00.000Z" };
  assert.deepEqual([at("2027-01-30T00:00:00Z", canceled).willAutoRenew, at("2027-01-30T00:00:00Z", canceled).canceledAt], [false, undefined]);
  assert.equal(currentSubscriptions([{ ...record, ...canceled }], new Date("2027-01-30T00:00:00Z"))[0].canceledAt, canceled.canceledAt);
  assert.equal(at("2027-02-01T00:00:00Z", canceled), undefined);
  assert.equal(at("2027-01-30T00:00:00Z", { willAutoRenew: false }).willAutoRenew, true);
  assert.equal(at("2027-02-01T00:00:00Z", { willAutoRenew: false }), undefined);
});

// A player on 15.21, whose files have all three sets.
const agentOf = (version, build) => ({ "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.256.64bit` });
async function withMember(run) {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const player = await userLogin(port, "CrewMonths");
    const command = async (name, profileId, body = {}, headers = agentOf("15.21", v1521)) => {
      const answer = await send({ host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
        headers: { Authorization: `bearer ${player.token}`, "Content-Type": "application/json", ...headers } }, JSON.stringify(body));
      assert.equal(answer.status, 200, `${name} ${JSON.stringify(answer.body).slice(0, 300)}`);
      return answer.body;
    };
    const profileOf = async (profileId) => (await command("QueryProfile", profileId)).profileChanges[0].profile;
    return await run({
      port, command, profileOf,
      login: (headers) => command("ClientQuestLogin", "athena", {}, headers),
      setting: async (change) => assert.equal((await post(port, "/admin/api/settings", undefined, change)).status, 200),
      buy: () => command("PurchaseCatalogEntry", "common_core", { offerId: crewOfferId, purchaseQuantity: 1, currency: "RealMoney", currencySubType: "", expectedTotalPrice: 0, gameContext: "" }),
      has: async (set) => {
        const held = Object.values((await profileOf("athena")).items).map(({ templateId }) => templateId.toLowerCase());
        const count = set.cosmetics.filter((id) => held.includes(id.toLowerCase())).length;
        assert.ok(count === 0 || count === set.cosmetics.length, `${set.name}: ${count}`);
        return count > 0;
      },
      core: async () => {
        const { items, stats: { attributes } } = await profileOf("common_core");
        const all = Object.values(items);
        return {
          vbucks: all.filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0),
          boxes: all.filter(({ templateId }) => templateId === "GiftBox:GB_Subscription_Purchased"),
          counts: attributes.in_app_purchases?.fulfillmentCounts ?? {},
          membership: attributes.subscriptions?.[0]
        };
      }
    });
  } finally {
    backend.close();
  }
}

test("a member gets the set of the month the host changes to, once, an earlier one too, and the membership stays as it is (#609)", () => withMember(async ({ command, login, setting, buy, has, core }) => {
  await setting({ crewMonth: "2021-01" });
  await login();
  await buy();
  const joined = await core();
  assert.deepEqual([joined.vbucks, joined.boxes.length], [1000, 0], "the pass came with the first set");
  await login();
  assert.deepEqual((await core()).counts, joined.counts, "the set bought isn't given again");

  await setting({ crewMonth: "2020-12" });
  assert.equal(await has(december), false);
  const answer = await login();
  assert.ok(answer.multiUpdate.some(({ profileId }) => profileId === "common_core"), "the lobby hears of it at once");
  assert.deepEqual([await has(december), await has(january), await has(february)], [true, true, false]);
  const given = await core();
  // The pass is held by now, so its price comes with the set's V-Bucks.
  assert.deepEqual([given.vbucks, given.boxes.length, given.counts[december.offerId]], [2950, 1, 1]);
  const loot = given.boxes[0].attributes.lootList.map(({ itemType }) => itemType.toLowerCase());
  for (const id of december.cosmetics) assert.ok(loot.includes(id.toLowerCase()), id);
  const { lastStatusRefresh: first, ...before } = joined.membership;
  const { lastStatusRefresh: second, ...after } = given.membership;
  assert.deepEqual(after, before);

  // The client's own claim gives a set as well, and neither gives one twice.
  await setting({ crewMonth: "2021-02" });
  await command("ClaimSubscriptionRewards", "common_core");
  assert.equal(await has(february), true);
  for (const crewMonth of ["2021-01", "2020-12", "2021-02"]) {
    await setting({ crewMonth });
    await login();
    await command("ClaimSubscriptionRewards", "common_core");
  }
  const last = await core();
  assert.deepEqual([last.vbucks, last.boxes.length], [4900, 2]);
  const sets = [december, january, february];
  assert.deepEqual(sets.map(({ offerId }) => last.counts[offerId]), [1, 1, 1]);
  for (const set of sets) assert.equal(await has(set), true);
}));

test("on 16.00 March's set gives Season 6's Battle Pass, and April's its price to a player who has it", () => withMember(async ({ command, login, setting }) => {
  const headers = agentOf("16.00", "15685441");
  const [, , , march, april] = crewSets;
  // The helpers' own questions are 15.21's, which would take the profile back to Season 5.
  const held = async (set) => {
    const [athena, core] = [await command("QueryProfile", "athena", {}, headers), await command("QueryProfile", "common_core", {}, headers)].map(({ profileChanges }) => profileChanges[0].profile);
    const ids = Object.values(athena.items).map(({ templateId }) => templateId.toLowerCase());
    const { season_num: season, book_purchased: owns } = athena.stats.attributes;
    const vbucks = Object.values(core.items).filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);
    return { season, owns, vbucks, all: set.cosmetics.every((id) => ids.includes(id.toLowerCase())) };
  };
  await setting({ crewMonth: "2021-03" });
  await login(headers);
  await command("PurchaseCatalogEntry", "common_core", { offerId: crewOfferId, purchaseQuantity: 1, currency: "RealMoney", currencySubType: "", expectedTotalPrice: 0, gameContext: "" }, headers);
  assert.deepEqual(await held(march), { season: 16, owns: true, vbucks: 1000, all: true });
  await setting({ crewMonth: "2021-04" });
  await login(headers);
  assert.deepEqual(await held(april), { season: 16, owns: true, vbucks: 2950, all: true });
}));

test("a member whose set came in Season 5 gets Season 6's Battle Pass at the first login on 16.00, once", () => withMember(async ({ command, login, setting }) => {
  const [on1550, on1600] = [agentOf("15.50", "15526472"), agentOf("16.00", "15685441")];
  const held = async (headers) => {
    const [athena, core] = [await command("QueryProfile", "athena", {}, headers), await command("QueryProfile", "common_core", {}, headers)].map(({ profileChanges }) => profileChanges[0].profile);
    const { season_num: season, book_purchased: owns } = athena.stats.attributes;
    return { season, owns, vbucks: Object.values(core.items).filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0) };
  };
  await setting({ crewMonth: "2021-03" });
  await login(on1600);
  assert.equal((await held(on1600)).owns, false, "no membership, no pass");
  await login(on1550);
  await command("PurchaseCatalogEntry", "common_core", { offerId: crewOfferId, purchaseQuantity: 1, currency: "RealMoney", currencySubType: "", expectedTotalPrice: 0, gameContext: "" }, on1550);
  assert.deepEqual(await held(on1550), { season: 15, owns: true, vbucks: 1000 });
  for (let i = 0; i < 2; i++) {
    await login(on1600);
    assert.deepEqual(await held(on1600), { season: 16, owns: true, vbucks: 1000 });
  }
}));

test("no set without a membership or after it ended, while the host's packs are off, or on a build without its cosmetics (#609)", () => withMember(async ({ command, login, setting, buy, has, core }) => {
  await setting({ crewMonth: "2020-12" });
  await login();
  await command("ClaimSubscriptionRewards", "common_core");
  assert.equal(await has(december), false);
  await buy();

  await setting({ crewMonth: "2021-02", vbuckPacks: false });
  await login();
  assert.equal(await has(february), false);
  await setting({ vbuckPacks: true });
  // 15.00 has December's set alone, and 14.60 no Crew.
  await login(agentOf("15.00", v1500));
  assert.deepEqual([await has(january), await has(february)], [false, false]);

  const { membership } = await core();
  await command("CancelOrResumeSubscription", "common_core", { uniqueSubscriptionId: membership.uniqueSubscriptionId, willAutoRenew: false });
  mock.timers.enable({ apis: ["Date"], now: Date.parse(membership.subscriptionEndDate) + 1000 });
  try {
    const kept = { stats: { attributes: { [subscriptionsStat]: [{ ...membership, willAutoRenew: false, canceledAt: "2026-01-01T00:00:00.000Z" }] } }, items: {} };
    const session = { profile: () => ({ profile: kept }) };
    inBuild(v1521, () => giveCrewPack(session));
    assert.equal(kept.stats.attributes.in_app_purchases, undefined);
  } finally {
    mock.timers.reset();
  }
  // Cancelled, the month still runs: its set comes, and it stays cancelled.
  await login();
  assert.equal(await has(february), true);
  assert.equal((await core()).membership.willAutoRenew, false);
}));
