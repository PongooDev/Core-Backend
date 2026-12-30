import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusEvents, battleBusGroupOf } from "../src/events/battlebus.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { hasLtm, ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest, heldItemsOf } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { brokenChallenges, configureChallenges } from "../src/profiles/challenges.js";
import { advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { activeSubscriptions, setAutoRenew, startCrewMembership } from "../src/store/crew.js";
import { settleCrewMembership, starterKitsOffers } from "../src/store/currency.js";
import { battlePassGiftOffers } from "../src/store/gifting.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { atMoment, dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.00 (CL-14835335, Update v15.00, 2 December 2020), the first build of Chapter 2 Season 5.
const v1500 = "14835335";
const v1460 = "14786821";
const agent = (build = v1500, version = "15.00") => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.256.64bit`;
const at = (iso) => new Date(iso);
const replay = { mode: "auto", seasonStarts: { 15: "2020-12-02" } };
const withEvents = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

const call = (port, method, path, token, body, headers = {}) => {
  const text = body === undefined ? undefined : JSON.stringify(body);
  return send({ host: "127.0.0.1", port, method, path, headers: { "User-Agent": agent(), ...(token ? { Authorization: `bearer ${token}` } : {}),
    ...(text === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }), ...headers } }, text);
};
const mcp = (port, token, accountId, side, command, profileId, body = {}) =>
  call(port, "POST", `/fortnite/api/game/v2/profile/${accountId}/${side}/${command}?profileId=${profileId}&rvn=-1`, token, body);

async function withPlayer(name, run) {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, name);
    const server = await dedicatedServerToken(backend.port);
    const { port } = backend;
    const profileOf = async (profileId) => (await mcp(port, player.token, player.accountId, "client", "QueryProfile", profileId)).body.profileChanges[0].profile;
    const login = () => mcp(port, player.token, player.accountId, "client", "ClientQuestLogin", "athena");
    const asServer = (command, profileId, body) => mcp(port, server, player.accountId, "dedicated_server", command, profileId, body);
    return await run({ port, player, server, profileOf, login, asServer });
  } finally {
    backend.close();
  }
}
const held = (profile, id) => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === id.toLowerCase());
const stateOf = (profile, quest) => held(profile, `Quest:${quest}`)?.attributes.quest_state ?? null;

test("15.00 is a build of Chapter 2 Season 5, on data of its own", () => {
  assert.equal(getBuild({ get: () => agent() }), v1500);
  assert.equal(versionOf(v1500), "15.00");
  assert.equal(new Date(releasedOn(v1500)).toISOString().slice(0, 10), "2020-12-02");
  assert.equal(arenaSeasonOf(v1500), 15);
  inBuild(v1500, () => {
    assert.equal(dataBuild(v1500), v1500);
    assert.equal(athenaSeason().seasonNumber, 15);
    assert.ok(athenaCosmetics()["AthenaCharacter:cid_960_athena_commando_m_cosmos"] && athenaChallengeBundles().missionbundle_s15_week_01);
    assert.equal(getAthenaQuest("quest_s15_w1_vr_q01").rarity, "Epic");
  });
  const { playlistTeams } = ltms.find(({ id }) => id === "teamRumbleSeason15");
  assert.deepEqual([hasLtm("teamRumbleSeason15", v1500), hasLtm("teamRumbleSeason14", v1500), playlistTeams.maxTeamSize], [true, false, 16]);
});

test("the Legendary Quests run a week each, and the standard Battle Bus flies", () => withEvents(replay, () => {
  const flags = (iso, build = v1500) => legendaryQuestFlagsNow(at(iso), build).filter((name) => name.startsWith("EventFlag."));
  assert.deepEqual([flags("2020-12-02T12:00:00Z"), flags("2020-12-04T12:00:00Z"), flags("2020-12-12T12:00:00Z"), flags("2020-12-20T12:00:00Z"), flags("2020-12-25T12:00:00Z")],
    [[], ["EventFlag.LTQ_S15_Legendary_Week_01"], ["EventFlag.LTQ_S15_Legendary_Week_02"], ["EventFlag.LTQ_S15_Legendary_Week_03"], []]);
  assert.deepEqual(flags("2020-12-04T12:00:00Z", v1460), []);
  assert.deepEqual(eventCard("legendaryQuests1500").ranges, [[14835335, 14835335]]);
  assert.equal(battleBusGroupOf(v1500).id, "build1500");
  assert.deepEqual(battleBusEvents([], v1500, replay), []);
}));

test("the Mandalorian is at the Razor Crest unless the host moves him or takes him off", async () => {
  const fires = (config, build = v1500) => withEvents(config, () => activeEventFlags(build)).filter((flag) => /Fire\d$/.test(flag));
  assert.deepEqual(fires(replay), ["NewFire1"]);
  assert.deepEqual(fires({ ...replay, mandalorian: "camp3" }), ["NewFire3", "OldFire1", "OldFire2"]);
  assert.deepEqual(fires({ ...replay, mandalorian: "off" }), []);
  assert.deepEqual(fires(replay, v1460), []);
  assert.deepEqual(scheduleEventPatch({ event: "mandalorian", mode: "off" }, {}, new Date()), { patch: { mandalorian: "off" } });
  assert.deepEqual(eventCard("mandalorian").ranges, [[14835335, 15341163]]);
  // The game server's own request gets it as the player's does.
  await withPlayer("Fire1500", async ({ port, player, server }) => {
    for (const token of [player.token, server]) {
      const { body } = await call(port, "GET", "/fortnite/api/calendar/v1/timeline", token);
      const [state] = body.channels["client-events"].states;
      assert.deepEqual(state.activeEvents.map(({ eventType }) => eventType).filter((name) => /Fire\d$/.test(name)), ["NewFire1"]);
      assert.ok(state.state.activeEventFlags.includes("NewFire1"));
    }
    const older = await call(port, "GET", "/fortnite/api/calendar/v1/timeline", server, undefined, { "User-Agent": agent(v1460, "14.60") });
    assert.ok(!JSON.stringify(older.body).includes("NewFire"));
  });
});

test("the item shop has Kratos and the Master Chief on their days", () => {
  const config = { mode: "original", seasonStarts: { 15: "2020-12-02" } };
  const prices = (date, id) => inBuild(v1500, () => Object.values(itemShopOffers(at(`${date}T12:00:00Z`), config)).flat()
    .filter((offer) => offer?.templateId === id).map(({ price }) => price).sort((a, b) => a - b));
  assert.deepEqual(prices("2020-12-05", "AthenaCharacter:cid_964_athena_commando_m_historian_869bc"), [1500, 2200]);
  assert.deepEqual(prices("2020-12-12", "AthenaCharacter:cid_971_athena_commando_m_jupiter_s0z6m"), [1500, 2600]);
});

test("the Battle Pass costs 950 and gives the Mandalorian and the first Beskar Quest; the lobby and the Crew's page are Season 5's", () => withPlayer("Mando1500", async ({ port, player, profileOf, login }) => {
  await login();
  assert.equal((await call(port, "POST", `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity: 1000 })).status, 200);
  const catalog = (await call(port, "GET", "/fortnite/api/storefront/v2/catalog", player.token)).body;
  const offers = catalog.storefronts.find(({ name }) => name === "BRSeason15").catalogEntries;
  const pass = offers.find(({ offerId }) => offerId === "73EBC6CE41D5BDB460059EB324D07A00");
  assert.equal(pass.prices[0].finalPrice, 950);
  assert.equal(offers.find(({ devName }) => devName === "BR.Season15.BattleBundle.01").prices[0].finalPrice, 2800);
  const page = (await call(port, "GET", "/content/api/pages/fortnite-game")).body;
  assert.equal(page.dynamicbackgrounds.backgrounds.backgrounds.find(({ key }) => key === "lobby").stage, "season15");
  assert.equal(page.subscription.currentRewards._type, "SubscriptionMonthlyReward");
  const bought = await mcp(port, player.token, player.accountId, "client", "PurchaseCatalogEntry", "common_core",
    { offerId: pass.offerId, purchaseQuantity: 1, currency: "MtxCurrency", currencySubType: "", expectedTotalPrice: 950, gameContext: "" });
  assert.equal(bought.status, 200, JSON.stringify(bought.body).slice(0, 300));
  const athena = await profileOf("athena");
  assert.equal(athena.stats.attributes.book_purchased, true);
  assert.ok(held(athena, "AthenaCharacter:cid_960_athena_commando_m_cosmos"));
  assert.equal(stateOf(athena, "quest_s15_cosmos_q01b"), "Active");
}));

const rich = (port, player, quantity) => call(port, "POST", `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity });
const buy = (port, player, offerId, currency = "MtxCurrency") => mcp(port, player.token, player.accountId, "client", "PurchaseCatalogEntry", "common_core",
  { offerId, purchaseQuantity: 1, currency, currencySubType: "", expectedTotalPrice: 0, gameContext: "" });
const storefront = async (port, player, wanted) => (await call(port, "GET", "/fortnite/api/storefront/v2/catalog", player.token)).body.storefronts
  .find(({ name }) => name === wanted).catalogEntries;
const metaOf = (offer) => Object.fromEntries(offer.metaInfo.map(({ key, value }) => [key, value]));
const vbucksOf = (profile) => Object.values(profile.items).filter(({ templateId }) => /^currency:mtx/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);

test("the Battle Bundle and the level bundle say that they add 25 levels, and add them (CoreV2 #1245)", () => withPlayer("Bundle1500", async ({ port, player, profileOf, login }) => {
  const levelBundle = "EA30D13B4D3F33BBB351C78BBCC763E1";
  await login();
  await rich(port, player, 10000);
  let offers = await storefront(port, player, "BRSeason15");
  const bundle = offers.find(({ devName }) => devName === "BR.Season15.BattleBundle.01");
  assert.equal(metaOf(bundle).LevelsToGrant, "25");
  // The screen takes the last offer that is neither the pass nor a level for the bundle.
  const ids = offers.toSorted((one, other) => other.sortPriority - one.sortPriority).map(({ offerId }) => offerId);
  assert.ok(ids.indexOf(levelBundle) < ids.indexOf(bundle.offerId));
  const levels = offers.find(({ offerId }) => offerId === levelBundle);
  assert.deepEqual([metaOf(levels), levels.title, levels.prices[0].finalPrice], [{ LevelsToGrant: "25", IsLevelBundle: "true" }, "Levels", 1850]);
  assert.notEqual((await buy(port, player, levelBundle)).status, 200, "only with the pass");

  assert.equal((await buy(port, player, bundle.offerId)).status, 200);
  let athena = await profileOf("athena");
  assert.deepEqual([athena.stats.attributes.book_purchased, athena.stats.attributes.book_level, athena.stats.attributes.level], [true, 26, 26]);
  assert.equal((await buy(port, player, levelBundle)).status, 200);
  athena = await profileOf("athena");
  assert.deepEqual([athena.stats.attributes.book_level, athena.stats.attributes.level], [51, 51]);
  assert.notEqual((await buy(port, player, levelBundle)).status, 200, "once per account");
  assert.equal(vbucksOf(await profileOf("common_core")), 10000 - 2800 - 1850 + 700, "the 51 levels give 700");
}));

test("Fortnite Crew is the offer the client's shop names, and gives December's Crew Pack once with the Battle Pass (CoreV2 #1245)", () =>
  withPlayer("Crew1500", async ({ port, player, profileOf, login }) => {
    const crewId = "AE1A98314BFD6F057A4D5785916058DD";
    await login();
    const kits = await storefront(port, player, "BRStarterKits");
    const crew = kits.find(({ offerId }) => offerId === crewId);
    assert.equal(metaOf(crew).IsSubscription, "true");
    assert.ok(kits.some(({ offerId }) => offerId === "core_bundle_br_lastlaugh"));
    const storeId = crew.appStoreId[1];
    const { body: priced } = await call(port, "GET", `/catalog/api/shared/bulk/offers?id=${storeId}&returnItemDetails=false`, player.token);
    assert.equal(priced[storeId].price, 1199);
    const before = vbucksOf(await profileOf("common_core"));
    const bought = await buy(port, player, crewId, "RealMoney");
    assert.equal(bought.status, 200, JSON.stringify(bought.body).slice(0, 300));
    const athena = await profileOf("athena");
    assert.equal(athena.stats.attributes.book_purchased, true);
    for (const id of ["AthenaCharacter:cid_935_athena_commando_f_eternity", "AthenaBackpack:bid_651_eternityfemale", "AthenaPickaxe:pickaxe_id_501_eternityfemale",
      "AthenaCharacter:cid_960_athena_commando_m_cosmos"]) assert.ok(held(athena, id), id);
    assert.equal(vbucksOf(await profileOf("common_core")), before + 1000);
    // The Battle Pass tab's Fortnite Crew button asks for the offer alone, priced, so a member's catalog keeps it.
    const kept = (await storefront(port, player, "BRStarterKits")).find(({ offerId }) => offerId === crewId);
    assert.deepEqual(kept.requirements, [{ requirementType: "DenyOnFulfillment", requiredId: crewId, minQuantity: 1 }]);
    const { body: again } = await call(port, "GET", `/catalog/api/shared/bulk/offers?id=${kept.appStoreId[1]}&returnItemDetails=false`, player.token);
    assert.equal(again[kept.appStoreId[1]].price, 1199);
    assert.notEqual((await buy(port, player, crewId, "RealMoney")).status, 200, "once per account");
    assert.equal((await call(port, "GET", `/purchase?offers=${encodeURIComponent(kept.appStoreId[1])}`)).status, 409);
  }));

test("Fortnite Crew's purchase comes in Crew's own gift box and starts a membership that renews (CoreV2 #1245, Core-Backend #609)", () =>
  withPlayer("Member1500", async ({ port, player, profileOf, login }) => {
    const command = (name, body, headers) => call(port, "POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=common_core&rvn=-1`,
      player.token, body, headers);
    const buyOnPage = async (offerId) => {
      const appStoreId = (await storefront(port, player, "BRStarterKits")).find((offer) => offer.offerId === offerId).appStoreId[1];
      const page = await call(port, "GET", `/purchase?offers=${encodeURIComponent(appStoreId)}`);
      const [, purchaseId] = /name="purchaseId" value="([^"]+)"/.exec(page.body) ?? [];
      const form = `purchaseId=${encodeURIComponent(purchaseId)}`;
      const done = await send({ host: "127.0.0.1", port, method: "POST", path: "/purchase/complete", headers: {
        "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(form), Origin: `http://127.0.0.1:${port}` } }, form);
      assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
      const receiptId = done.body.receipt.TransactionId;
      assert.equal((await command("VerifyRealMoneyPurchase", { appStore: "EpicPurchasingService", appStoreId, receiptId, receiptInfo: receiptId })).status, 200);
    };
    const lootOf = (box) => box.attributes.lootList.map(({ itemType }) => itemType.toLowerCase());
    await login();
    assert.equal((await profileOf("common_core")).stats.attributes.subscriptions, undefined);
    await buyOnPage("AE1A98314BFD6F057A4D5785916058DD");
    let core = await profileOf("common_core");
    assert.equal(held(core, "GiftBox:GB_RMTOffer"), undefined);
    const loot = lootOf(held(core, "GiftBox:GB_Subscription_Purchased"));
    for (const id of ["athenacharacter:cid_935_athena_commando_f_eternity", "athenabackpack:bid_651_eternityfemale", "athenapickaxe:pickaxe_id_501_eternityfemale"]) {
      assert.ok(loot.includes(id), id);
    }
    // The Battle Pass keeps its own box, and its items are in that one only.
    const pass = lootOf(held(core, "GiftBox:GB_BattlePassPurchased"));
    assert.ok(pass.includes("athenacharacter:cid_960_athena_commando_m_cosmos") && !loot.includes("athenacharacter:cid_960_athena_commando_m_cosmos"));

    const [membership, ...others] = core.stats.attributes.subscriptions;
    assert.equal(others.length, 0);
    assert.deepEqual([membership.appStore, membership.willAutoRenew, membership.isRetryingRenewal], ["EpicPurchasingService", true, false]);
    const days = (Date.parse(membership.subscriptionEndDate) - Date.now()) / 86_400_000;
    assert.ok(days > 27 && days <= 31, String(days));
    assert.equal((await command("ClaimSubscriptionRewards", {})).status, 200);
    core = await profileOf("common_core");
    assert.equal(core.stats.attributes.subscriptions[0].subscriptionEndDate, membership.subscriptionEndDate);
    assert.ok(core.stats.attributes.subscriptions[0].lastStatusRefresh >= membership.lastStatusRefresh);
    // The Crew screen's Cancel and Rejoin: only whether it renews changes.
    for (const willAutoRenew of [false, true]) {
      assert.equal((await command("CancelOrResumeSubscription", { uniqueSubscriptionId: membership.uniqueSubscriptionId, willAutoRenew })).status, 200);
      const { lastStatusRefresh, ...now } = (await profileOf("common_core")).stats.attributes.subscriptions[0];
      const { lastStatusRefresh: first, ...before } = membership;
      assert.deepEqual(now, { ...before, willAutoRenew });
    }
    assert.equal((await command("CancelOrResumeSubscription", { uniqueSubscriptionId: "another", willAutoRenew: false })).status, 400);
    const older = await command("QueryProfile", {}, { "User-Agent": agent(v1460, "14.60") });
    assert.equal(older.body.profileChanges[0].profile.stats.attributes.subscriptions, undefined);

    // Any other pack keeps its box.
    await buyOnPage("core_bundle_br_lastlaugh");
    assert.ok(held(await profileOf("common_core"), "GiftBox:GB_RMTOffer"));
  }));

test("Crew's membership renews after its month, ends when cancelled, and its offer is listed with and without one (CoreV2 #1245)", () => {
  const crewId = "AE1A98314BFD6F057A4D5785916058DD";
  const attributes = { in_app_purchases: { fulfillmentCounts: { [crewId]: 1 } } };
  const session = { profile: () => ({ profile: { stats: { attributes }, items: {} }, setStat: (name, value) => { attributes[name] = value; } }) };
  const offered = (now) => starterKitsOffers("player", session.profile().profile, now).some(({ offerId }) => offerId === crewId);
  inBuild(v1500, () => {
    // The catalog comes before ClientQuestLogin, which makes the record of a member from before Core kept the membership.
    assert.equal(offered(new Date()), true);
    settleCrewMembership(session);
    const [{ subscriptionEndDate, uniqueSubscriptionId }] = attributes.subscriptions;
    assert.equal(offered(new Date()), true);
    settleCrewMembership(session);
    assert.equal(attributes.subscriptions[0].uniqueSubscriptionId, uniqueSubscriptionId);
    const after = new Date(Date.parse(subscriptionEndDate) + 1000);
    assert.equal(offered(after), true);
    assert.equal(activeSubscriptions(attributes.subscriptions, after)[0].lastRenewalRewardDate, subscriptionEndDate);
    setAutoRenew(session, false);
    assert.deepEqual(activeSubscriptions(attributes.subscriptions, after), []);
  });
  startCrewMembership(session, at("2021-01-31T12:00:00Z"));
  assert.equal(attributes.subscriptions[0].subscriptionEndDate, "2021-02-28T12:00:00.000Z");
});

// CanGiftBattlePass (0x20CB240) asks for a SeasonGift offer with gifting on in the season's storefront and the token's offer in BPGifting.
test("15.00's Battle Pass tab has its Gift button's offers while Battle Pass gifting is on (CoreV2 #1245)", () => inBuild(v1500, () => {
  assert.deepEqual(battlePassGiftOffers(v1500, { giftingBattlePass: false }), []);
  const offers = battlePassGiftOffers(v1500, { giftingBattlePass: true });
  assert.deepEqual(offers.map(({ storefront: name }) => name), [athenaSeason().storefront, "BPGifting"]);
  assert.equal(offers[0].metaInfo.SeasonGift, "true");
}));

// The bulk answer's handler (0x132B6A0) keeps an offer that parses (0x1339DE0), has an id and may be sold in the player's
// country (0x131D000), which is the account's: without one it keeps none. The shop then lists the offers with a price.
test("every real-money offer has what the client's catalog service asks of it (CoreV2 #1245)", () => withPlayer("Offers1500", async ({ port, player, login }) => {
  const account = `/account/api/public/account/${player.accountId}`;
  const { body: own } = await call(port, "GET", account, player.token);
  assert.equal(own.country, "US");
  assert.equal((await call(port, "GET", account, player.token, undefined, { "Accept-Language": "de-DE" })).body.country, "DE");
  const other = await userLogin(port, "Other1500");
  assert.equal((await call(port, "GET", account, other.token)).body.country, undefined, "another player's isn't given");
  assert.equal((await call(port, "GET", account, player.token, undefined, { "User-Agent": agent(v1460, "14.60") })).body.country, undefined);

  await login();
  const { body: catalog } = await call(port, "GET", "/fortnite/api/storefront/v2/catalog", player.token);
  const sold = catalog.storefronts.flatMap(({ catalogEntries }) => catalogEntries).filter(({ prices }) => prices.some(({ currencyType }) => currencyType === "RealMoney"));
  const names = sold.map(({ offerId }) => offerId);
  for (const id of ["AE1A98314BFD6F057A4D5785916058DD", "core_bundle_br_lastlaugh"]) assert.ok(names.includes(id), id);
  assert.ok(names.filter((id) => id.startsWith("core_mtx_")).length >= 4, names.join());
  // An offer of two storefronts is asked for once.
  const ids = [...new Set(sold.map(({ appStoreId }) => appStoreId[1]))];
  assert.equal(ids.length, new Set(names).size);
  const { body: offers } = await call(port, "GET",
    `/catalog/api/shared/bulk/offers?${ids.map((id) => `id=${id}`).join("&")}&returnItemDetails=false&country=${own.country}&locale=en`, player.token);
  assert.deepEqual(Object.keys(offers).toSorted(), ids.toSorted());
  for (const id of ids) {
    const offer = offers[id];
    assert.deepEqual([offer.id, offer.namespace, offer.currencyCode, offer.status], [id, "fn", "USD", "ACTIVE"]);
    for (const field of ["price", "basePrice"]) assert.ok(Number.isInteger(offer[field]) && offer[field] > 0, `${id} ${field}`);
    for (const field of ["recurringPrice", "freeDays", "maxBillingCycles"]) assert.equal(offer[field], 0);
    assert.equal(offer.vatIncluded, false);
    assert.ok(!(offer.countriesBlacklist ?? []).includes(own.country));
    // Dates, when given, must be ones the offer is on sale between.
    assert.ok(!(Date.parse(offer.effectiveDate) > Date.now()) && !(Date.parse(offer.expiryDate) < Date.now()));
  }
  const { status, body } = await call(port, "POST", "/priceengine/api/shared/offers/price", player.token,
    { accountId: player.accountId, calculateTax: false, lineOffers: ids.map((offerId) => ({ offerId, quantity: 1 })), country: own.country });
  assert.deepEqual([status, body], [200, { lineOffers: [] }]);
}));

test("Fortnite Crew gives a Battle Pass holder its 950 V-Bucks, and The Last Laugh Bundle its three outfits", () => withPlayer("CrewPass1500", async ({ port, player, profileOf, login }) => {
  await login();
  await rich(port, player, 950);
  assert.equal((await buy(port, player, "73EBC6CE41D5BDB460059EB324D07A00")).status, 200);
  const before = vbucksOf(await profileOf("common_core"));
  assert.equal((await buy(port, player, "AE1A98314BFD6F057A4D5785916058DD", "RealMoney")).status, 200);
  assert.equal(vbucksOf(await profileOf("common_core")), before + 1950);
  assert.equal((await buy(port, player, "core_bundle_br_lastlaugh", "RealMoney")).status, 200);
  assert.equal(vbucksOf(await profileOf("common_core")), before + 2950);
  const athena = await profileOf("athena");
  for (const id of ["cid_921_athena_commando_f_parcelpetal", "cid_922_athena_commando_m_parcelprank", "cid_923_athena_commando_m_parcelgold"]) assert.ok(held(athena, `AthenaCharacter:${id}`), id);
  assert.ok(held(athena, "AthenaSkyDiveContrail:trails_id_101_parcelprank"));
}));

test("The Diamond Diva Pack is sold from 8 December", () => {
  const sold = (iso) => withEvents(replay, () => inBuild(v1500, () => starterKitsOffers("acc", { stats: { attributes: {} }, items: {} }, at(iso)).map(({ offerId }) => offerId)));
  assert.ok(!sold("2020-12-05T12:00:00Z").includes("core_starter_br_s15"));
  assert.ok(sold("2020-12-09T12:00:00Z").includes("core_starter_br_s15"));
});

test("a week's quests come one after the other, count by their objective names and give the Milestones their rarity", () => atMoment("2020-12-02T23:00:00Z", () =>
  withPlayer("Quests1500", async ({ profileOf, login, asServer }) => {
    await login();
    assert.equal(stateOf(await profileOf("athena"), "quest_s15_w1_sr_q02a"), null, "the Legendary Quests come on 3 December");
    mock.timers.setTime(Date.parse("2020-12-03T01:00:00Z"));
    await login();
    let athena = await profileOf("athena");
    assert.deepEqual(["q01", "q02", "q04", "q05"].map((id) => stateOf(athena, `quest_s15_w1_vr_${id}`)), ["Active", null, "Active", null]);
    assert.equal(stateOf(athena, "quest_s15_w2_vr_q01"), null, "Week 2 is a week later");
    assert.equal(stateOf(athena, "quest_s15_w1_sr_q02a"), "Active");
    assert.equal(Object.values(athena.items).find(({ templateId }) => templateId === "Quest:quest_s15_w1_sr_q02a").attributes.quest_rarity, "legendary");
    assert.equal(stateOf(athena, "quest_s15_w2_sr_q01a"), null);
    const dailies = Object.values(athena.items).filter(({ templateId, attributes }) => /^quest:quest_(s15_)?repeatable_/i.test(templateId) && attributes.quest_state === "Active");
    assert.equal(dailies.length, 3);
    assert.equal(Object.values(athena.items).filter(({ templateId }) => /^quest:quest_s1[1-4]_(daily|repeatable)/i.test(templateId)).length, 0);

    const done = await asServer("UpdateQuests", "athena", { advance: [{ statName: "Quest_S15_W1_VR_Q04_obj0", count: 3 }] });
    assert.equal(done.status, 200);
    athena = await profileOf("athena");
    assert.deepEqual([stateOf(athena, "quest_s15_w1_vr_q04"), stateOf(athena, "quest_s15_w1_vr_q05")], ["Claimed", "Active"]);
    const count = (profile, quest, name) => held(profile, `Quest:${quest}`).attributes[`completion_${name}`] ?? 0;
    assert.equal(count(athena, "quest_s15_milestone_complete_equest_q01", "quest_s15_milestone_complete_equest"), 1);

    // A quest a character gave in the match, done, and one not done.
    await asServer("UpdateQuests", "athena", { advance: [], grantedTransientQuests: [
      { templateId: "Quest:quest_s15_transient_bigchuggus_q01", objectives: [{ statName: "quest_s15_transient_bigchuggus_q01_obj0", count: 50 }] },
      { templateId: "Quest:quest_s15_transient_bigchuggus_q02", objectives: [{ statName: "quest_s15_transient_bigchuggus_q02_obj0", count: 0 }] }] });
    athena = await profileOf("athena");
    assert.equal(count(athena, "quest_s15_milestone_complete_cquest_q01", "quest_s15_milestone_complete_cquest"), 1);
    assert.equal(stateOf(athena, "quest_s15_transient_bigchuggus_q01"), null, "never a profile item");

    // The bounties' own quests (GameFeatures/Bounties) name no rarity, as Brutus' uncommon ones, and count as them.
    const bounties = { hunter_ind: 70, hunter_ind_poached: 30, protector_ind: 50, target_ind: 50 };
    for (const [bounty, bars] of Object.entries(bounties)) {
      const quest = inBuild(v1500, () => getAthenaQuest(`quest_bounty_${bounty}`));
      assert.deepEqual([quest?.type, quest?.rewards], ["AthenaTransientQuest", [{ quantity: bars, templateId: "WorldItem:athena_wadsitemdata" }]], bounty);
    }
    const uncommon = (profile) => count(profile, "quest_s15_milestone_complete_ucquest_q01", "quest_s15_milestone_complete_ucquest");
    const before = uncommon(athena);
    const bounty = (reached) => ({ templateId: "Quest:quest_bounty_hunter_ind", objectives: [{ statName: "quest_bounty_hunter_ind_obj0", count: reached }] });
    await asServer("UpdateQuests", "athena", { advance: [], grantedTransientQuests: [bounty(1), bounty(0)] });
    athena = await profileOf("athena");
    assert.equal(uncommon(athena), before + 1);
    assert.equal(stateOf(athena, "quest_bounty_hunter_ind"), null, "never a profile item");

    // The game server sends a report until it is answered: its reportId counts once, both lists alike; another id is another quest done.
    const report = (reportId, extra = {}) => asServer("UpdateQuests", "athena", { reportId, advance: [{ statName: "Quest_S15_W1_VR_Q05_obj0", count: 10 }], ...extra,
      grantedTransientQuests: [{ templateId: "Quest:quest_s15_transient_bigchuggus_q01", objectives: [{ statName: "quest_s15_transient_bigchuggus_q01_obj0", count: 50 }] }] });
    const counts = async () => {
      const profile = await profileOf("athena");
      return [count(profile, "quest_s15_w1_vr_q05", "quest_s15_w1_vr_q05_obj0"), count(profile, "quest_s15_milestone_complete_cquest_q01", "quest_s15_milestone_complete_cquest")];
    };
    const id = "0123456789ABCDEF0123456789ABCDEF";
    for (const extra of [{}, {}, { sentSecondsAgo: 600 }]) assert.equal((await report(id, extra)).status, 200);
    assert.deepEqual(await counts(), [10, 2]);
    await report(id.replace("0", "1"));
    assert.deepEqual(await counts(), [20, 3]);
    assert.ok(!JSON.stringify(await profileOf("athena")).includes("coreQuestReports"));
    await asServer("EndBattleRoyaleGameV2", "athena", { advance: [{ statName: "Quest_S15_W1_VR_Q05_obj0", count: 80 }], grantedTransientQuests: [] });
    assert.equal(count(await profileOf("athena"), "quest_s15_w1_vr_q05", "quest_s15_w1_vr_q05_obj0"), 100);
  })));

// Quest_S15_Milestone_Complete_EQuest counts Token:Athena_S15_Quest_Completed_Epic as it comes, Quest_S15_Style_AlternateStyles_* the ones held.
test("an Epic quest done moves its Milestone and every Epic Quest Reward, and earlier ones count once at the login (CoreV2 #1245)", () => atMoment("2020-12-03T12:00:00Z", () => {
  const epicToken = "token:athena_s15_quest_completed_epic";
  const rewards = inBuild(v1500, () => {
    const bundles = athenaChallengeBundles();
    const quests = Object.keys(bundles).filter((id) => id.startsWith("questbundle_s15_alternatestyles_")).flatMap((id) => bundles[id].quests.map(({ quest }) => quest));
    // Each of the page's quests counts the token or the season level.
    const epic = [...new Set(quests)].filter((id) => heldItemsOf(getAthenaQuest(id).objectives[0]).includes(epicToken));
    assert.deepEqual([...new Set(quests)].filter((id) => !epic.includes(id)).map((id) => getAthenaQuest(id).objectives[0].itemEvent), Array(6).fill("HasLeveledUpAthenaSeason"));
    return epic;
  });
  assert.equal(rewards.length, 12);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-epic-"));
  try {
    inBuild(v1500, () => {
      const session = openSession(createProfileStore(dataDir), "epic");
      setUpAthena(session);
      buyBattlePass(session, seasonRewardFunctions());
      athenaQuestLogin(session);
      const { profile } = session.profile("athena");
      const progress = (id) => held(profile, `Quest:${id}`)?.attributes[`completion_${getAthenaQuest(id).objectives[0].name}`] ?? 0;
      const [first, second] = [1, 2].map((stage) => `quest_s15_milestone_complete_equest_q0${stage}`);
      const uncommon = () => progress("quest_s15_milestone_complete_ucquest_q01");
      const tokens = () => held(profile, epicToken)?.quantity ?? 0;
      const finish = () => {
        const [, item] = Object.entries(profile.items).find(([, { templateId, attributes }]) => /^quest:quest_s15_w1_vr_/i.test(templateId) && attributes.quest_state === "Active");
        const id = item.templateId.split(":")[1];
        advanceAthenaObjectives(session, getAthenaQuest(id).objectives.map(({ name, count }) => ({ statName: name, count })));
        assert.equal(item.attributes.quest_state, "Claimed", id);
      };
      const together = (count) => {
        assert.equal(tokens(), count);
        for (const id of rewards) assert.equal(progress(id), Math.min(count, getAthenaQuest(id).objectives[0].count), id);
      };
      together(0);
      for (let done = 1; done <= 4; done++) {
        finish();
        assert.equal(progress(first), done);
        together(done);
      }
      const before = uncommon();
      finish();
      assert.deepEqual([progress(first), progress(second)], [5, 5]);
      together(5);
      assert.equal(stateOf(profile, rewards[0]), "Claimed", "the banner's prerequisite");
      assert.equal(uncommon(), before, "a style's quest is no Uncommon one");

      // As a profile from before: no token held, the page at 0, the Milestone at 5.
      const [tokenId] = Object.entries(profile.items).find(([, { templateId }]) => templateId.toLowerCase() === epicToken);
      delete profile.items[tokenId];
      for (const id of rewards) {
        const { attributes } = held(profile, `Quest:${id}`);
        attributes.quest_state = "Active";
        attributes[`completion_${getAthenaQuest(id).objectives[0].name}`] = 0;
      }
      for (let login = 0; login < 2; login++) {
        athenaQuestLogin(session);
        together(5);
        assert.equal(progress(second), 5);
      }
      finish();
      assert.equal(progress(second), 6);
      together(6);
    });
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}));

// The paks hold Weeks 3 to 15 and the Legendary Weeks 4 to 15 as stand-ins ("[PH] Placeholder", Athena.Quests.Blank), which no event can count.
test("no day of the season gives a stand-in week, and the goals past the quests 15.00 has are on the list of what can't be completed", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-weeks-"));
  configureEvents(replay);
  try {
    let session;
    const done = { Epic: new Set(), Legendary: new Set() };
    const goals = {};
    for (let day = 0; day <= 100; day++) {
      await atMoment(new Date(Date.parse("2020-12-02T15:00:00Z") + day * 24 * 60 * 60 * 1000).toISOString(), () => inBuild(v1500, () => {
        if (!session) {
          session = openSession(createProfileStore(dataDir), "weeks");
          setUpAthena(session);
          buyBattlePass(session, seasonRewardFunctions());
        }
        for (let advance = null; !advance || advance.length;) {
          athenaQuestLogin(session);
          advance = [];
          for (const { templateId, attributes } of Object.values(session.profile("athena").profile.items)) {
            const id = templateId.toLowerCase().replace("quest:", "");
            const goal = /complete_[el]quest|alternatestyles/.test(id) && getAthenaQuest(id)?.objectives[0];
            if (goal && goal.itemEvent !== "HasLeveledUpAthenaSeason") goals[id] = goal.count;
            const week = Number(/^quest_s15_w(\d+)_(vr|sr)_/.exec(id)?.[1] ?? 0);
            if (!week && !/^quest_s15_cosmos_/.test(id)) continue;
            assert.ok(week <= (id.includes("_sr_") ? 3 : 2), `${id} on day ${day}`);
            done[getAthenaQuest(id).rarity].add(id);
            if (week && attributes.quest_state === "Active") advance.push(...getAthenaQuest(id).objectives.map(({ name, count }) => ({ statName: name, count })));
          }
          if (advance.length) advanceAthenaObjectives(session, advance);
        }
      }));
    }
    // The Mandalorian's quests come one with another's reward: all nine, not only those begun here.
    const cosmos = inBuild(v1500, () => Object.keys(athenaChallengeBundles()).filter((id) => id.startsWith("questbundle_s15_cosmos_")).length);
    const epic = [...done.Epic].filter((id) => !id.includes("cosmos")).length + cosmos;
    assert.deepEqual([epic, done.Legendary.size], [23, 15]);
    assert.equal(Object.keys(goals).length, 22);
    const past = Object.keys(goals).filter((id) => goals[id] > (id.includes("lquest") ? done.Legendary.size : epic));
    assert.deepEqual(past.sort(), brokenChallenges.filter(({ builds }) => builds.includes(v1500)).map(({ quest }) => quest).sort());

    // The host's switch completes them.
    configureChallenges({ completeBrokenChallenges: true });
    await atMoment("2020-12-20T12:00:00Z", () => inBuild(v1500, () => athenaQuestLogin(session)));
    for (const id of ["quest_s15_milestone_complete_equest_q05", "quest_s15_milestone_complete_lquest_q05"]) assert.equal(stateOf(session.profile("athena").profile, id), "Claimed", id);
  } finally {
    configureChallenges(null);
    configureEvents(null);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("the characters met are a collection beside the fish", () => withPlayer("Characters1500", async ({ port, player, asServer, profileOf }) => {
  const meet = (contextTags, properties, extra = {}) => asServer("BulkUpdateCollections", "collections", { items: [{ category: "CollectableCharacter:Tandem", variant: "AISpawnerData.Type.Tandem.Guide",
    contextTags, properties, count: 1, ...extra }] });
  await meet(["Athena.Location.POI.CattyCorner"], { questsGiven: 0, questsCompleted: 0 });
  const tag = "AISpawnerData.Type.Tandem.Guide";
  const guide = async () => held(await profileOf("collections"), "CollectableCharacter:Tandem").attributes.collected.find(({ variantTag }) => variantTag === tag);
  assert.deepEqual(await guide(), { variantTag: tag, contextTags: ["Athena.Location.POI.CattyCorner"], properties: { questsGiven: 0, questsCompleted: 0 }, seenState: "NewLocation", count: 1 });
  await meet(["Athena.Location.POI.Carl"], { questsGiven: 2, questsCompleted: 1 });
  const again = await guide();
  assert.deepEqual([again.contextTags.length, again.properties, again.seenState, again.count], [2, { questsGiven: 2, questsCompleted: 1 }, "NewLocation", 2]);

  // Looked at in the lobby: its state alone changes, once. Another kind, or none, changes nothing.
  const seen = (variants) => mcp(port, player.token, player.accountId, "client", "MarkCollectedItemsSeen", "collections", { variants });
  const looked = { category: "CollectableCharacter:Tandem", variant: tag };
  assert.equal((await seen([looked])).status, 200);
  assert.deepEqual(await guide(), { ...again, seenState: "Collected" });
  const answer = await seen([looked, { ...looked, variant: "AISpawnerData.Type.Tandem.Bandolette" }, null]);
  assert.deepEqual([answer.status, (await seen(null)).body.profileRevision, await guide()], [200, answer.body.profileRevision, { ...again, seenState: "Collected" }]);
  await meet([], { questsGiven: 2, questsCompleted: 1 }, { seenState: "NewlyCompleted" });
  await seen([looked]);
  assert.equal((await guide()).seenState, "Complete");
}));

test("bars are kept between matches in the inventory service's stash, for the server that holds it", () => withPlayer("Bars1500", async ({ port, player, server }) => {
  const stash = (method, end = "", body, machine = "one", token = server, separator = "/") =>
    call(port, method, `/api/inventory/v1/${player.accountId}${separator}stash${end}`, token, body, { "X-Epic-MachineID": machine, "X-Epic-ProcessID": "1" });
  assert.deepEqual((await stash("POST", "/lock")).body, { id: `${player.accountId}/stash`, contents: { globalcash: 0 } });
  assert.equal((await stash("POST", "/update", { updates: { "/globalcash": 150 } })).body.contents.globalcash, 150);
  assert.equal((await stash("GET", "", undefined, "one", server, "%2F")).body.contents.globalcash, 150);
  assert.equal((await stash("GET", "", undefined, "one", player.token)).status, 403, "the gameserver's alone");
  await stash("POST", "/lock", undefined, "two");
  const late = await stash("POST", "/update", { updates: { "/globalcash": 0 } });
  assert.deepEqual([late.status, late.body.errorCode], [409, "errors.com.epicgames.ogf.sidecar.inventory.invalid_state"]);
  assert.equal((await stash("DELETE", "/lock", undefined, "two")).status, 204);
  assert.equal((await call(port, "DELETE", "/api/inventory/v1/*/release-all", server, undefined, { "X-Epic-MachineID": "two", "X-Epic-ProcessID": "1" })).status, 204);
  assert.equal((await stash("POST", "/update", { updates: { "/globalcash": -1 } })).status, 400);
  assert.equal((await stash("GET")).body.contents.globalcash, 150);
}));
