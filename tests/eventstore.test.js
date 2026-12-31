import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { configureEvents } from "../src/events/events.js";
import { trackChanges } from "../src/profiles/changes.js";
import { findOffer, storefronts } from "../src/store/catalog.js";
import { dailyCoins, ensureEventPurchaseTrackers, eventPurchaseTracker, eventStorefront, eventStoreInstance, seasonalGold, storeWeek,
  weeklyStoreInstance, weeklyStorefront, winter2017End } from "../src/store/eventstore.js";
import { nextReplayOf } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 1.11's Event Store (Core-Backend #144): the Loot tab's Event page, EventStoreRoot, whose StorefrontNames are
// ["STWSpecialEventStoreFront", "STWRotationalEventStorefront"].
const v111 = "3807424";
const v110 = "3790078";
const entriesOf = (changelist, name, now = new Date()) => inBuild(changelist, () => storefronts(null, now).find((storefront) => storefront.name === name)?.catalogEntries);
const meta = (entry) => Object.fromEntries(entry.metaInfo.map(({ key, value }) => [key, value]));
const grantOf = (entry) => entry.itemGrants[0];

test("1.11's Event Items are Survive the Holidays' offers for Seasonal Gold, each with its limit", () => {
  const event = entriesOf(v111, eventStorefront);
  const byTemplate = Object.fromEntries(event.map((entry) => [grantOf(entry).templateId, entry]));
  // The reference screenshot's: Sarah Claus 3,200, Copper Ralphie's Revenge 2,000, Copper Stabsworth the III 1,680 (2 left),
  // Skirmisher Edge 2,800.
  for (const [templateId, price, limit] of [["Hero:hid_ninja_013_sr_t01", 3200, 1], ["Schematic:sid_sniper_bbgun_sr_ore_t01", 2000, 1],
    ["Schematic:sid_edged_sword_light_sr_ore_t01", 1680, 2], ["Hero:hid_ninja_009_sr_t01", 2800, 1]]) {
    const entry = byTemplate[templateId];
    assert.ok(entry, templateId);
    assert.deepEqual([entry.prices[0].currencyType, entry.prices[0].currencySubType, entry.prices[0].finalPrice], ["GameItem", seasonalGold, price]);
    assert.deepEqual(meta(entry), { EventLimit: String(limit), PurchaseLimitingEventId: eventStoreInstance });
    // The tile takes its name from the item.
    assert.equal(entry.title, "");
  }
  // 1.10 has no Event Store, nor does 1.11 once the event is over.
  assert.equal(entriesOf(v110, eventStorefront), undefined);
  assert.equal(entriesOf(v110, weeklyStorefront), undefined);
});

test("1.11's Weekly Items are the same all week and change with the weekly countdown", () => {
  const monday = new Date("2026-11-02T12:00:00Z");
  const sameWeek = new Date(new Date(inBuild(v111, () => storeWeek(monday)).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3T00:00:00Z")).getTime() - 60 * 60 * 1000);
  const nextWeek = new Date(monday.getTime() + 7 * 24 * 60 * 60 * 1000);
  const weekly = (now) => entriesOf(v111, weeklyStorefront, now);
  const ids = (entries) => entries.map(({ offerId }) => offerId);
  assert.deepEqual(ids(weekly(monday)), ids(weekly(sameWeek)));
  assert.notDeepEqual(ids(weekly(monday)), ids(weekly(nextWeek)));
  const entries = weekly(monday);
  assert.equal(entries.length, 11);
  for (const entry of entries) {
    assert.ok([seasonalGold, dailyCoins].includes(entry.prices[0].currencySubType));
    assert.equal(meta(entry).PurchaseLimitingEventId, weeklyStoreInstance);
    assert.ok(entry.offerId.includes(inBuild(v111, () => storeWeek(monday))), entry.offerId);
  }
  const offered = (templateId) => entries.find((entry) => grantOf(entry).templateId === templateId);
  // Every week: a Survivor for 250 (2 left), ten Epic Flux for 75 (5 left), ten Rare Flux for 30 (10 left).
  assert.deepEqual([offered("Worker:workerbasic_vr_t01").prices[0].finalPrice, meta(offered("Worker:workerbasic_vr_t01")).EventLimit], [250, "2"]);
  assert.deepEqual([grantOf(offered("AccountResource:reagent_evolverarity_vr")).quantity, offered("AccountResource:reagent_evolverarity_vr").prices[0].finalPrice], [10, 75]);
  assert.deepEqual([grantOf(offered("AccountResource:reagent_evolverarity_r")).quantity, offered("AccountResource:reagent_evolverarity_r").prices[0].finalPrice], [10, 30]);
  // A rare hero for 400 and a legendary one for 2,800.
  assert.ok(entries.some((entry) => /^Hero:hid_.*_r_t01$/.test(grantOf(entry).templateId) && entry.prices[0].finalPrice === 400));
  assert.ok(entries.some((entry) => /^Hero:hid_.*_sr_t01$/.test(grantOf(entry).templateId) && entry.prices[0].finalPrice === 2800));
  // For Daily Coins (Core-Backend #173): a legendary weapon and a legendary trap schematic, 700 each, one of each.
  const coins = entries.filter((entry) => entry.prices[0].currencySubType === dailyCoins);
  assert.equal(coins.length, 2);
  assert.ok(coins.every((entry) => entry.prices[0].finalPrice === 700 && meta(entry).EventLimit === "1"));
  assert.match(grantOf(coins[0]).templateId, /^Schematic:sid_.*_sr_ore_t01$/);
  assert.match(grantOf(coins[1]).templateId, /^Schematic:sid_(floor|wall|ceiling)_.*_sr_t01$/);
  const goldSchematic = entries.find((entry) => entry.prices[0].finalPrice === 1680);
  assert.notEqual(grantOf(goldSchematic).templateId, grantOf(coins[0]).templateId);
  // 2.1 and 2.2 sell them too, while Survive the Holidays runs.
  for (const changelist of ["3825894", "3841827"]) {
    assert.equal(entriesOf(changelist, weeklyStorefront, monday).filter((entry) => entry.prices[0].currencySubType === dailyCoins).length, 2);
  }
});

test("a new week takes the past weeks' purchases out of the weekly tracker and keeps the event's", () => inBuild(v111, () => {
  const tracker = trackChanges({ stats: { attributes: {} }, items: {} });
  const now = new Date("2026-11-02T12:00:00Z");
  const ids = ensureEventPurchaseTrackers(tracker, now);
  assert.deepEqual(Object.values(tracker.profile.items).map((item) => [item.templateId, item.attributes.event_instance_id]),
    [[eventPurchaseTracker, eventStoreInstance], [eventPurchaseTracker, weeklyStoreInstance]]);
  tracker.profile.items[ids[eventStoreInstance]].attributes.event_purchases = { core_stw_event_hid_ninja_013_sr_t01: 1 };
  tracker.profile.items[ids[weeklyStoreInstance]].attributes.event_purchases = { [`core_stw_weekly_${storeWeek(now)}_workerbasic_vr_t01`]: 2 };
  ensureEventPurchaseTrackers(tracker, now);
  assert.equal(Object.keys(tracker.profile.items).length, 2);
  assert.equal(Object.keys(tracker.profile.items[ids[weeklyStoreInstance]].attributes.event_purchases).length, 1);
  ensureEventPurchaseTrackers(tracker, new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  assert.deepEqual(tracker.profile.items[ids[weeklyStoreInstance]].attributes.event_purchases, {});
  assert.deepEqual(tracker.profile.items[ids[eventStoreInstance]].attributes.event_purchases, { core_stw_event_hid_ninja_013_sr_t01: 1 });
}));

test("Survive the Holidays' end comes round on Season 2's replay: 25 January 2018, then again a cycle later", () => inBuild(v111, () => {
  // Season 2's replay from 2 November 2026 (day 1, 14 December 2017): 25 January 2018 is its day 43.
  const config = { mode: "fnbr", seasonStarts: { 2: "2026-11-02" } };
  const day = 24 * 60 * 60 * 1000;
  const start = Date.parse("2026-11-02T00:00:00Z");
  const end = (now) => nextReplayOf(winter2017End, new Date(now), config).toISOString();
  assert.equal(end(start + 3 * 60 * 60 * 1000), new Date(start + 42 * day).toISOString());
  assert.equal(end(start + 41 * day), new Date(start + 42 * day).toISOString());
  // Past it, the next cycle's (Season 2's 70 days).
  assert.equal(end(start + 42 * day), new Date(start + 112 * day).toISOString());
  assert.equal(end(start + 50 * day), new Date(start + 112 * day).toISOString());
}));

const agent = (changelist) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-${changelist}`;

test("the calendar gives 1.11, 2.1 and 2.2 the Event Store's countdowns: the event's end and the weekly rotation's", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EventStoreCountdown");
    const state = async (changelist) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": agent(changelist), Authorization: `bearer ${player.token}` } })).body;
    for (const changelist of [v111, "3825894", "3841827"]) {
      const timeline = await state(changelist);
      const now = Date.parse(timeline.currentTime);
      const { stwEventStoreEnd, stwWeeklyStoreEnd, weeklyStoreEnd } = timeline.channels["client-events"].states[0].state;
      const event = Date.parse(stwEventStoreEnd);
      assert.ok(event > now && event <= now + 70 * 24 * 60 * 60 * 1000, `${changelist} ${stwEventStoreEnd}`);
      assert.equal(stwWeeklyStoreEnd, weeklyStoreEnd, changelist);
      assert.equal(stwWeeklyStoreEnd.slice(0, 10).replaceAll("-", ""), inBuild(changelist, () => storeWeek(new Date(now))));
      assert.ok(Date.parse(timeline.channels["client-events"].cacheExpire) <= Math.min(event, Date.parse(stwWeeklyStoreEnd)));
    }
    // 1.10 has no Event Store.
    const state110 = (await state(v110)).channels["client-events"].states[0].state;
    assert.equal(state110.stwEventStoreEnd, undefined);
    assert.equal(state110.stwWeeklyStoreEnd, undefined);
  } finally {
    backend.close();
  }
});
test("3.2's Event Store counts down: its calendar request names the build by the engine version alone (#233)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EventStoreCountdown32");
    // UE 4.20's default HTTP User-Agent ("%s/%s %s/%s"), which the calendar is fetched with: no "CL-", no "version=".
    const timeline = (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": "Fortnite/4.20.0-3935073+++Fortnite+Release-3.2 Windows/10.0.17134.1.256.64bit", Authorization: `bearer ${player.token}` } })).body;
    const now = Date.parse(timeline.currentTime);
    const { stwEventStoreEnd, stwWeeklyStoreEnd, weeklyStoreEnd } = timeline.channels["client-events"].states[0].state;
    // The event items count to the end of Spring It On!'s replay on Season 3's clock (68 days), the weekly ones to the rotation's.
    const event = Date.parse(stwEventStoreEnd);
    assert.ok(event > now && event <= now + 68 * 24 * 60 * 60 * 1000, stwEventStoreEnd);
    assert.equal(stwWeeklyStoreEnd, weeklyStoreEnd);
    assert.ok(Date.parse(timeline.channels["client-events"].cacheExpire) <= Math.min(event, Date.parse(stwWeeklyStoreEnd)));
    // The store itself: Spring It On!'s event items, Wukong among them, for Seasonal Gold.
    const wukong = entriesOf("3935073", eventStorefront).find((entry) => grantOf(entry).templateId === "Hero:hid_commando_014_wukong_sr_t01");
    assert.deepEqual([wukong.prices[0].currencySubType, wukong.prices[0].finalPrice], [seasonalGold, 3200]);
  } finally {
    backend.close();
  }
});

const mcp = (changelist, port, { accountId, token }, name, body = {}) => {
  const text = JSON.stringify(body);
  return send({ host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=profile0&rvn=-1`,
    headers: { "User-Agent": agent(changelist), Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
};
const profileOf = (response) => [response.body, ...(response.body.multiUpdate ?? [])].find((update) => update.profileId === "profile0")
  .profileChanges.find((change) => change.changeType === "fullProfileUpdate").profile;
const held = (profile, templateId) => Object.values(profile.items).filter((item) => item.templateId === templateId)
  .reduce((sum, item) => sum + item.quantity, 0);

test("1.11's Event Store sells for Seasonal Gold up to each offer's limit, counted in the account's tracker", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EventStore");
    // Loading the account gives it the trackers the store's "N left" counts on.
    const loaded = profileOf(await mcp(v111, backend.port, player, "QueryProfile"));
    const trackers = Object.values(loaded.items).filter((item) => item.templateId === eventPurchaseTracker);
    assert.deepEqual(trackers.map((item) => item.attributes.event_instance_id).sort(), [eventStoreInstance, weeklyStoreInstance].sort());

    const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    saved.items.core_test_gold = { templateId: seasonalGold, attributes: {}, quantity: 5000 };
    fs.writeFileSync(file, JSON.stringify(saved));

    const stabsworth = entriesOf(v111, eventStorefront).find((entry) => grantOf(entry).templateId === "Schematic:sid_edged_sword_light_sr_ore_t01");
    const buy = () => mcp(v111, backend.port, player, "PurchaseCatalogEntry", { offerId: stabsworth.offerId, purchaseQuantity: 1,
      currency: "GameItem", currencySubType: seasonalGold, expectedPrice: 1680 });
    for (let bought = 1; bought <= 2; bought++) {
      const response = await buy();
      assert.equal(response.status, 200, JSON.stringify(response.body));
      const counted = Object.values(profileOf(response).items)
        .find((item) => item.templateId === eventPurchaseTracker && item.attributes.event_instance_id === eventStoreInstance);
      assert.deepEqual(counted.attributes.event_purchases, { [stabsworth.offerId]: bought });
    }
    // "2 left" is spent.
    const third = await buy();
    assert.equal(third.body.errorCode, "errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed");

    const after = profileOf(await mcp(v111, backend.port, player, "QueryProfile"));
    assert.equal(held(after, seasonalGold), 5000 - 2 * 1680);
    assert.equal(held(after, "Schematic:sid_edged_sword_light_sr_ore_t01"), 2);
  } finally {
    backend.close();
  }
});

test("1.11's Event Store sells ten V-Bucks for 50 Seasonal Gold, 500 in all, and no later one does", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EventStoreVBucks");
    const vbucks = (profile) => Object.values(profile.items).filter(({ templateId }) => /^Currency:/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);
    const before = vbucks(profileOf(await mcp(v111, backend.port, player, "QueryProfile")));
    const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    saved.items.core_test_gold = { templateId: seasonalGold, attributes: {}, quantity: 5000 };
    fs.writeFileSync(file, JSON.stringify(saved));
    const pack = entriesOf(v111, eventStorefront).find((entry) => /mtxgiveaway/i.test(grantOf(entry).templateId));
    assert.deepEqual([grantOf(pack).quantity, pack.prices[0].finalPrice, meta(pack).EventLimit], [10, 50, "50"]);
    const buy = (purchaseQuantity) => mcp(v111, backend.port, player, "PurchaseCatalogEntry", { offerId: pack.offerId, purchaseQuantity,
      currency: "GameItem", currencySubType: seasonalGold, expectedPrice: 50 * purchaseQuantity });
    for (let bought = 1; bought <= 50; bought += 1) assert.equal((await buy(1)).status, 200, String(bought));
    assert.notEqual((await buy(1)).status, 200, "the fifty-first");
    const after = profileOf(await mcp(v111, backend.port, player, "QueryProfile"));
    assert.equal(vbucks(after) - before, 500);
    assert.equal(held(after, seasonalGold), 2500);
  } finally {
    backend.close();
  }
  for (const build of ["3870737", "3935073", "4053532"]) assert.ok(!entriesOf(build, eventStorefront).some((entry) => /mtxgiveaway/i.test(grantOf(entry).templateId)), build);
});

// From 3.5 the trackers are common_core's: UFortMcpProfileCommonCore holds the EventPurchaseTracker items, and the offer's
// "N left" looks there (4.1 sub_DFC7D0). In campaign the client found none, and every offer read as sold out (#274).
test("4.1's Event Store trackers are common_core's, where its \"N left\" counts them (Core-Backend #274)", async () => {
  const v41 = "4053532";
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EventStore41");
    const query = (profileId, name = "QueryProfile", body = {}) => {
      const text = JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
        headers: { "User-Agent": agent(v41), Authorization: `bearer ${player.token}`, "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(text) } }, text);
    };
    const full = (response, profileId) => [response.body, ...(response.body.multiUpdate ?? [])].find((update) => update.profileId === profileId)
      .profileChanges.find((change) => change.changeType === "fullProfileUpdate").profile;
    const trackersOf = (profile) => Object.values(profile.items).filter((item) => item.templateId === eventPurchaseTracker);
    const instances = ["Blockbuster2018.STWSpecialEventStoreFront", "Blockbuster2018.STWRotationalEventStorefront"].sort();
    // The login's first query, common_core's, holds them; campaign's doesn't.
    const core = full(await query("common_core"), "common_core");
    assert.deepEqual(trackersOf(core).map((item) => item.attributes.event_instance_id).sort(), instances);
    assert.deepEqual(trackersOf(full(await query("campaign"), "campaign")), []);

    const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    saved.items.core_test_gold = { templateId: seasonalGold, attributes: {}, quantity: 5000 };
    fs.writeFileSync(file, JSON.stringify(saved));
    // A purchase (through common_core, as 3.5's store buys) counts in common_core's tracker.
    const raven = entriesOf(v41, eventStorefront).find((entry) => grantOf(entry).templateId === "Hero:hid_commando_myth02_sr_t01");
    const bought = await query("common_core", "PurchaseCatalogEntry", { offerId: raven.offerId, purchaseQuantity: 1, currency: "GameItem",
      currencySubType: seasonalGold, expectedPrice: 3200 });
    assert.equal(bought.status, 200, JSON.stringify(bought.body));
    const counted = trackersOf(full(await query("common_core"), "common_core"))
      .find((item) => item.attributes.event_instance_id === "Blockbuster2018.STWSpecialEventStoreFront");
    assert.deepEqual(counted.attributes.event_purchases, { [raven.offerId]: 1 });
    // The other kinds Season 4's store sells: a pack without a limit, which gives a schematic, Armory Slots and a defender.
    const buy = async (templateId, purchaseQuantity) => {
      const entry = [eventStorefront, weeklyStorefront].flatMap((name) => entriesOf(v41, name)).find((found) => grantOf(found).templateId === templateId);
      const held = JSON.parse(fs.readFileSync(file, "utf8"));
      held.items.core_test_gold = { templateId: seasonalGold, attributes: {}, quantity: 5000 };
      fs.writeFileSync(file, JSON.stringify(held));
      const answer = await query("common_core", "PurchaseCatalogEntry", { offerId: entry.offerId, purchaseQuantity, currency: "GameItem", currencySubType: seasonalGold,
        expectedPrice: entry.prices[0].finalPrice * purchaseQuantity });
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      const { items } = answer.body.notifications.find(({ type }) => type === "CatalogPurchase").lootResult;
      return { meta: meta(entry), items: items.map(({ itemType, quantity }) => [itemType.toLowerCase(), quantity]) };
    };
    const pack = await buy("CardPack:cardpack_schematic_r", 2);
    assert.deepEqual(pack.meta, {}, "Unlimited");
    assert.ok(pack.items.length > 0);
    assert.deepEqual((await buy("Token:accountinventorybonus", 3)).items, [["token:accountinventorybonus", 3]]);
    assert.deepEqual((await buy("Defender:did_defendershotgun_basic_f_sr_t01", 1)).items, [["defender:did_defendershotgun_basic_f_sr_t01", 1]]);
  } finally {
    backend.close();
  }
});

test("the weekly Daily Coin offers sell for Daily Coins, once each (Core-Backend #173)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "DailyCoins");
    await mcp(v111, backend.port, player, "QueryProfile");
    const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    saved.items.core_test_coins = { templateId: dailyCoins, attributes: {}, quantity: 1000 };
    fs.writeFileSync(file, JSON.stringify(saved));

    const offer = entriesOf(v111, weeklyStorefront).find((entry) => entry.prices[0].currencySubType === dailyCoins);
    const buy = (currencySubType) => mcp(v111, backend.port, player, "PurchaseCatalogEntry", { offerId: offer.offerId, purchaseQuantity: 1,
      currency: "GameItem", currencySubType, expectedPrice: 700 });
    // Not for Seasonal Gold.
    assert.equal((await buy(seasonalGold)).body.errorCode, "errors.com.epicgames.common.invalid_parameter");
    const bought = await buy(dailyCoins);
    assert.equal(bought.status, 200, JSON.stringify(bought.body));
    assert.equal(held(profileOf(bought), dailyCoins), 300);
    assert.equal(held(profileOf(bought), grantOf(offer).templateId), 1);
    // One left: none.
    assert.equal((await buy(dailyCoins)).body.errorCode, "errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed");
  } finally {
    backend.close();
  }
});

// Core-Backend #353: every item shop purchase looks its offer up among the Event Store's (findOffer), and the catalog lists
// them, so the store's event checks run on each. Each reads the events settings; they once called one another, about
// 59,000 reads on 6.22, which held a purchase up for seconds. Each event is now checked once per question.
test("the Event Store's offers read the events settings a few hundred times, not tens of thousands (#353)", () => {
  let reads = 0;
  configureEvents(() => {
    reads++;
    return { mode: "auto" };
  });
  try {
    for (const build of ["4543176", "4497486", "4214610", "3807424"]) {
      inBuild(build, () => findOffer("warm up"));
      reads = 0;
      inBuild(build, () => findOffer("core_br_not_an_offer"));
      assert.ok(reads < 1000, `${build}: ${reads} reads for one offer lookup`);
      reads = 0;
      inBuild(build, () => storefronts(null));
      assert.ok(reads < 1000, `${build}: ${reads} reads for the catalog`);
    }
  } finally {
    configureEvents(null);
  }
});
