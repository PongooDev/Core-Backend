import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaSeason } from "../src/gamedata/athena.js";
import { customShopCosmetics, defaultPriceFor, eligibleCosmetics, generateRandomShop, itemShopOffers, nextRotation, weeklyStoreEnd } from "../src/store/itemshop.js";
import { isNonShopCosmetic, isStockCosmetic, nonShopCosmeticIds } from "../src/profiles/athena.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

const admin = (backend, path, body) => (body === undefined
  ? get(backend.port, `/admin/api${path}`)
  : post(backend.port, `/admin/api${path}`, undefined, body));

const agents = {
  "1.8": "game=Fortnite, engine=UE4, build=++Fortnite+Release-Live-CL-3724489",
  "3.6": "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.6-CL-4019403",
  "5.41": "game=Fortnite, engine=UE4, build=++Fortnite+Release-5.41-CL-4363240",
  "11.01": "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.01-CL-9728272"
};

function as(build, port, method, urlPath, token, body) {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const headers = { "User-Agent": agents[build], Authorization: `bearer ${token}` };
  if (text !== undefined) Object.assign(headers, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
  return send({ host: "127.0.0.1", port, method, path: urlPath, headers }, text);
}

const command = (port, { accountId, token }, name, profileId, body = {}) =>
  as("1.8", port, "POST", `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1`, token, body);
const updateOf = (body, profileId) => [body, ...(body.multiUpdate ?? [])].find((update) => update.profileId === profileId);
const athena = async (port, player) => updateOf((await command(port, player, "QueryProfile", "athena")).body, "athena").profileChanges[0].profile;
const vbucks = (profile) => Object.values(profile.items).filter((item) => /^currency:mtx/i.test(item.templateId)).reduce((sum, item) => sum + item.quantity, 0);
const setVbucks = (port, accountId, quantity) => post(port, `/admin/api/accounts/${accountId}/currency`, undefined, { key: "vbucks", quantity });

test("admin shop API queries, customizes, randomizes, and resets the item shop", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-admin-shop-test-"));
  const backend = await startBackend({ dataDir });

  try {
    const player = await userLogin(backend.port, "ShopTester");
    await setVbucks(backend.port, player.accountId, 10000);

    // 1. GET /admin/api/shop returns default fnbr mode and default timing
    const initial = await admin(backend, "/shop");
    assert.equal(initial.status, 200);
    assert.equal(initial.body.mode, "fnbr");
    assert.equal(initial.body.rotationHour, 0);
    assert.equal(initial.body.weeklyDurationDays, 7);
    assert.ok(initial.body.currentShop.featured.length >= 2);
    assert.ok(initial.body.currentShop.daily.length >= 4);
    assert.ok(initial.body.availableCosmetics.length >= 35);
    assert.ok(initial.body.nextRotation);
    assert.ok(initial.body.weeklyStoreEnd);

    // Verify non-shop items (starters, chase rewards, victory/founder umbrellas, recruit defaults, preseason gliders) are excluded
    const nonShopIds = nonShopCosmeticIds().map((id) => id.toLowerCase());
    assert.ok(nonShopIds.includes("athenaglider:founderglider"));
    assert.ok(nonShopIds.includes("athenaglider:glider_warthog")); // Mako
    assert.ok(nonShopIds.includes("athenaglider:solo_umbrella"));
    assert.ok(nonShopIds.includes("athenaglider:preseasonglider"));
    assert.ok(nonShopIds.includes("athenaglider:umbrella_bronze"));
    assert.ok(nonShopIds.includes("athenacharacter:cid_001_athena_commando_f_default"));
    for (const item of initial.body.availableCosmetics) {
      // The host's own custom shop can list them, marked as never sold (CoreV2 #902); the random shop can't.
      assert.equal(item.neverSold, nonShopIds.includes(item.templateId.toLowerCase()) || item.type === "Loading Screen", item.templateId);
      assert.ok(!isStockCosmetic(item.templateId), `${item.templateId} is everyone's`);
    }
    for (const item of inBuild("3724489", () => eligibleCosmetics())) {
      assert.ok(!nonShopIds.includes(item.templateId.toLowerCase()), `Non-shop cosmetic ${item.templateId} must not be eligible`);
    }

    // 2. Set Custom Shop mode with specific items and custom prices
    const customConfig = {
      mode: "custom",
      custom: {
        featured: [
          ["AthenaCharacter:cid_029_athena_commando_f_halloween", 777],
          ["AthenaPickaxe:halloweenscythe", 444]
        ],
        daily: [
          ["AthenaGlider:glider_prismatic", 333],
          ["AthenaCharacter:cid_010_athena_commando_m", 222]
        ]
      }
    };
    const setRes = await admin(backend, "/shop", customConfig);
    assert.equal(setRes.status, 200);
    assert.equal(setRes.body.mode, "custom");
    assert.equal(setRes.body.currentShop.featured.length, 2);
    assert.equal(setRes.body.currentShop.featured[0].templateId, "AthenaCharacter:cid_029_athena_commando_f_halloween");
    assert.equal(setRes.body.currentShop.featured[0].price, 777);
    assert.equal(setRes.body.currentShop.featured[1].templateId, "AthenaPickaxe:halloweenscythe");
    assert.equal(setRes.body.currentShop.featured[1].price, 444);

    // 3. Client 1.8 queries catalog: receives the custom storefront offers
    const catalogRes = await as("1.8", backend.port, "GET", "/fortnite/api/storefront/v2/catalog", player.token);
    assert.equal(catalogRes.status, 200);
    const weeklyStorefront = catalogRes.body.storefronts.find((s) => s.name === "BRWeeklyStorefront");
    const dailyStorefront = catalogRes.body.storefronts.find((s) => s.name === "BRDailyStorefront");
    assert.ok(weeklyStorefront);
    assert.ok(dailyStorefront);
    assert.equal(weeklyStorefront.catalogEntries.length, 2);
    assert.equal(weeklyStorefront.catalogEntries[0].itemGrants[0].templateId, "AthenaCharacter:cid_029_athena_commando_f_halloween");
    assert.equal(weeklyStorefront.catalogEntries[0].prices[0].finalPrice, 777);

    // 4. Player purchases the custom item for 777 V-Bucks
    const offerId = weeklyStorefront.catalogEntries[0].offerId;
    const purchaseRes = await command(backend.port, player, "PurchaseCatalogEntry", "profile0", {
      offerId,
      purchaseQuantity: 1,
      expectedPrice: 777
    });
    assert.equal(purchaseRes.status, 200);
    const profile = await athena(backend.port, player);
    const owned = Object.values(profile.items).some((i) => i.templateId === "AthenaCharacter:cid_029_athena_commando_f_halloween");
    assert.ok(owned, "Player must own purchased custom cosmetic");

    // 5. Update general timing settings (rotation hour and weekly duration)
    const timingRes = await admin(backend, "/shop", { rotationHour: 15, weeklyDurationDays: 14 });
    assert.equal(timingRes.status, 200);
    assert.equal(timingRes.body.rotationHour, 15);
    assert.equal(timingRes.body.weeklyDurationDays, 14);

    // 6. POST /admin/api/shop/randomize generates deterministic random shop with seed
    const randRes = await admin(backend, "/shop/randomize", {});
    assert.equal(randRes.status, 200);
    assert.equal(randRes.body.mode, "random");
    assert.ok(randRes.body.random?.seed);
    assert.equal(randRes.body.currentShop.featured.length, 2);
    assert.equal(randRes.body.currentShop.daily.length, 6);

    // Deterministic random rotation: same date & seed produces exact same shop
    const seed = randRes.body.random.seed;
    const d1 = new Date("2026-10-28T12:00:00Z");
    const roll1 = inBuild("3724489", () => generateRandomShop(d1, { random: { seed } }));
    const roll2 = inBuild("3724489", () => generateRandomShop(d1, { random: { seed } }));
    assert.deepEqual(roll1, roll2);

    // Next day produces different daily items but identical weekly featured items
    const d2 = new Date("2026-10-29T12:00:00Z");
    const rollNextDay = inBuild("3724489", () => generateRandomShop(d2, { random: { seed } }));
    assert.deepEqual(rollNextDay.featured, roll1.featured);
    assert.notDeepEqual(rollNextDay.daily, roll1.daily);

    // Next week produces different featured items
    const d3 = new Date("2026-11-08T12:00:00Z");
    const rollNextWeek = inBuild("3724489", () => generateRandomShop(d3, { random: { seed } }));
    assert.notDeepEqual(rollNextWeek.featured, roll1.featured);

    // 7. POST /admin/api/shop/reset restores default FNBR history and timing defaults
    const resetRes = await admin(backend, "/shop/reset", {});
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.mode, "fnbr");
    assert.equal(resetRes.body.rotationHour, 0);
    assert.equal(resetRes.body.weeklyDurationDays, 7);
    assert.equal(resetRes.body.random, null);
    assert.ok(resetRes.body.custom?.featured);
    assert.deepEqual(resetRes.body.currentShop.featured.map((o) => o.templateId), initial.body.currentShop.featured.map((o) => o.templateId));
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});


test("the weekly countdown ends when the random shop's featured pair changes, at the rotation hour", () => {
  const config = { mode: "random", rotationHour: 5, weeklyDurationDays: 7, random: { seed: "countdown" } };
  // Wednesday 28 October 2026, 03:00 UTC: still Tuesday's shop with a 05:00 rotation, the week runs Sunday 25 to Sunday 1.
  const now = new Date("2026-10-28T03:00:00Z");
  const end = weeklyStoreEnd(now, config);
  assert.equal(end.toISOString(), "2026-11-01T05:00:00.000Z");
  const featured = (at) => JSON.stringify(generateRandomShop(at, config).featured);
  assert.equal(featured(new Date(end.getTime() - 1)), featured(now));
  assert.notEqual(featured(end), featured(now));
  assert.equal(weeklyStoreEnd(new Date("2026-11-01T04:59:59Z"), config).toISOString(), end.toISOString());
});

test("admin shop API separates Season 1 and Season 2 catalog and historical rotation", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-admin-shop-seasons-test-"));
  const backend = await startBackend({ dataDir });

  try {
    const s1Shop = await admin(backend, "/shop?season=1");
    assert.equal(s1Shop.status, 200);
    assert.equal(s1Shop.body.season, 1);
    assert.equal(s1Shop.body.seasonName, "Season 1 (1.8 – 1.10)");
    assert.ok(s1Shop.body.currentShop.featured.length >= 2);
    assert.ok(s1Shop.body.currentShop.daily.length >= 4);

    const s2Shop = await admin(backend, "/shop?season=2");
    assert.equal(s2Shop.status, 200);
    assert.equal(s2Shop.body.season, 2);
    assert.equal(s2Shop.body.seasonName, "Season 2 (1.11 – 2.5)");
    assert.ok(s2Shop.body.currentShop.featured.length >= 2);
    assert.ok(s2Shop.body.currentShop.daily.length >= 4);

    // Verify Season 2 cosmetics pool contains Season 2 items (the random shop's outfits, tools and gliders: 76 vs 41)
    const sold = (shop) => shop.body.availableCosmetics.filter(({ neverSold }) => !neverSold).length;
    assert.deepEqual([sold(s1Shop), sold(s2Shop)], [41, 82]); // Season 2's six emotes too
    assert.deepEqual([s1Shop.body.availableCosmetics.length, s2Shop.body.availableCosmetics.length], [52, 136]);
    assert.equal(inBuild("3724489", () => eligibleCosmetics()).length, 41);
    assert.equal(inBuild("3807424", () => eligibleCosmetics()).length, 76);
    assert.ok(s2Shop.body.availableCosmetics.some((c) => c.templateId.toLowerCase().includes("pickaxe_id_015_holidaycandycane")));

    // Season 1 and Season 2 have different season countdown targets
    assert.notEqual(s1Shop.body.seasonEnd, s2Shop.body.seasonEnd);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

// Core-Backend #222: neither the histories nor the random shop sell a Battle Pass reward of any season; the host's own
// custom shop may (CoreV2 #902).
test("emoticons that came with an outfit are sold, and make no other emoticon so", () => {
  const sold = inBuild("14312695", () => customShopCosmetics()).filter(({ type, neverSold }) => type === "Emoticon" && !neverSold);
  assert.deepEqual(sold.map(({ templateId }) => templateId).sort(), ["AthenaDance:emoji_s14_elastic_cupcake", "AthenaDance:emoji_s14_elastic_water"]);
});

test("only the custom shop sells a Battle Pass reward, of any season", () => {
  const blackKnight = "AthenaCharacter:cid_035_athena_commando_m_medieval"; // Season 2, tier 70
  const highOctane = "AthenaGlider:glider_id_017_assassin"; // Season 3, the Tier 100 challenges
  inBuild("3915963", () => {
    assert.ok(isNonShopCosmetic(blackKnight), "a 3.1 shop must not sell Season 2's Black Knight");
    assert.ok(isNonShopCosmetic(highOctane));
    assert.ok(!isNonShopCosmetic("AthenaCharacter:cid_093_athena_commando_m_dinosaur"), "Rex was sold");
    assert.ok(!eligibleCosmetics().some(({ templateId }) => templateId === blackKnight));
    for (let day = 0; day < 120; day++) {
      const shop = generateRandomShop(new Date(Date.UTC(2026, 0, 1) + day * 86400000), { mode: "random" });
      for (const [templateId] of [...shop.featured, ...shop.daily]) assert.ok(!isNonShopCosmetic(templateId), templateId);
    }
    const custom = itemShopOffers(new Date(), { mode: "custom", custom: { featured: [[blackKnight, 2000], [highOctane, 1200]],
      daily: [["AthenaCharacter:cid_093_athena_commando_m_dinosaur", 1500]] } });
    assert.deepEqual(custom.BRWeeklyStorefront.map(({ templateId, price }) => [templateId, price]), [[blackKnight, 2000], [highOctane, 1200]]);
    assert.equal(custom.BRDailyStorefront.length, 1);
  });
});

// CoreV2 #902: the Custom Shop Builder lists every type of cosmetic the season's build has, not only outfits, tools and gliders.
const starters = ["AthenaGlider:defaultglider", "AthenaPickaxe:defaultpickaxe", "AthenaLoadingScreen:lsid_defaultbg"];
const typesOf = (build) => [...new Set(inBuild(build, () => customShopCosmetics()).map(({ type }) => type))];
test("the custom shop can list every cosmetic type of the build, and the random shop keeps to its own", () => {
  assert.deepEqual(typesOf("3724489"), ["Outfit", "Harvesting Tool", "Glider", "Loading Screen"]);
  assert.deepEqual(typesOf("4363240"), ["Outfit", "Back Bling", "Harvesting Tool", "Glider", "Contrail", "Emote", "Spray", "Emoticon", "Toy", "Loading Screen"]);
  assert.deepEqual([...typesOf("9728272")].sort(), ["Back Bling", "Contrail", "Emote", "Emoticon", "Glider", "Harvesting Tool", "Loading Screen",
    "Music", "Outfit", "Pet", "Spray", "Toy", "Wrap"]);
  inBuild("9728272", () => {
    const listed = new Map(customShopCosmetics().map((c) => [c.templateId, c]));
    const neverSold = (id) => listed.get(id)?.neverSold;
    // The Black Knight, Season 11's umbrella, John Wick's One Shot, the founders' and a spray; and Rex, sold.
    for (const id of ["AthenaCharacter:cid_035_athena_commando_m_medieval", "AthenaGlider:umbrella_season_11", "AthenaGlider:umbrella_assassinsuit",
      "AthenaGlider:founderglider", "AthenaGlider:preseasonglider", "AthenaDance:spid_043_flairspray"]) assert.equal(neverSold(id), true, id);
    assert.equal(neverSold("AthenaCharacter:cid_093_athena_commando_m_dinosaur"), false);
    for (const { templateId, name, defaultPrice } of listed.values()) {
      assert.ok(!/_random$|placeholder|defaultcontrail|_sync|rebirthdefault|:default(glider|pickaxe)|eid_dancemoves|lsid_defaultbg/i.test(templateId), templateId);
      assert.ok(name && defaultPrice >= 200, templateId);
    }
    assert.deepEqual([...new Set(eligibleCosmetics().map(({ type }) => type))].sort(), ["Glider", "Harvesting Tool", "Outfit"]);
    const price = (kind, rarity) => defaultPriceFor({ class: `Athena${kind}`, rarity });
    assert.deepEqual([price("DanceItemDefinition", "Ordinary"), price("DanceItemDefinition", "Sturdy"), price("DanceItemDefinition", "Quality"),
      price("ItemWrapDefinition", "Sturdy"), price("MusicPackItemDefinition", "Sturdy"), price("CharacterItemDefinition", "Fine")], [200, 500, 800, 500, 200, 2000]);
    // Never an item the game can't sell or hold, or that every locker has, whatever the saved custom shop names.
    const offers = itemShopOffers(new Date(), { mode: "custom", custom: { featured: [["AthenaCharacter:cid_random", 100], ["AthenaBattleBus:bbid_winterbus", 100],
      ["AthenaGlider:defaultglider", 100], ["AthenaPickaxe:defaultpickaxe", 100], ["AthenaDance:eid_dancemoves", 100], ["AthenaLoadingScreen:lsid_defaultbg", 100],
      ["AthenaCharacter:cid_556_athena_commando_f_rebirthdefaulta", 100]],
      daily: [["AthenaDance:emoji_placeholder", 100], ["AthenaSkyDiveContrail:defaultcontrail", 100], ["HomebaseBannerIcon:standardbanner1", 100]] } });
    assert.deepEqual(offers, { BRWeeklyStorefront: [], BRDailyStorefront: [] });
  });
});

test("a custom shop's item of each type is sold on the builds that have it, and goes to the locker", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-admin-shop-types-test-"));
  const backend = await startBackend({ dataDir });
  try {
    // One item of each type the three builds have; 1.8 and 5.41 lack some.
    const firsts = (build) => [...new Map(inBuild(build, () => customShopCosmetics()).map((c) => [c.type, c])).values()];
    const picked = [...new Map([...firsts("3724489"), ...firsts("4363240"), ...firsts("9728272")].map((c) => [c.templateId, c])).values()];
    const saved = await admin(backend, "/shop", { mode: "custom", season: 11, custom: {
      featured: picked.map(({ templateId, defaultPrice }) => [templateId, defaultPrice]), daily: [] } });
    assert.equal(saved.status, 200);
    // The profile the store buys through: later builds' is common_core.
    for (const [build, cl, store] of [["1.8", "3724489", "profile0"], ["5.41", "4363240", "common_core"], ["11.01", "9728272", "common_core"]]) {
      const player = await userLogin(backend.port, `ShopTypes${cl}`);
      await setVbucks(backend.port, player.accountId, 100000);
      const onBuild = (name, profileId, body = {}) => as(build, backend.port, "POST",
        `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=${profileId}&rvn=-1`, player.token, body);
      const locker = async () => Object.values(updateOf((await onBuild("QueryProfile", "athena")).body, "athena").profileChanges[0].profile.items).map((i) => i.templateId);
      const sold = new Map(inBuild(cl, () => customShopCosmetics()).map((c) => [c.templateId, c]));
      const catalog = await as(build, backend.port, "GET", "/fortnite/api/storefront/v2/catalog", player.token);
      const entries = catalog.body.storefronts.find(({ name }) => name === "BRWeeklyStorefront").catalogEntries;
      assert.deepEqual(entries.map((e) => e.itemGrants[0].templateId), picked.map((c) => c.templateId).filter((id) => sold.has(id)), build);
      assert.deepEqual([...new Set(entries.map((e) => sold.get(e.itemGrants[0].templateId).type))].sort(), [...typesOf(cl)].sort(), build);
      const before = await locker();
      for (const id of starters) assert.ok(before.includes(id), `every locker has ${id}`);
      let spent = 0;
      for (const entry of entries) {
        const { templateId } = entry.itemGrants[0];
        assert.deepEqual(entry.requirements, []);
        assert.equal(entry.title, "", "the tile's name and type are the item's own");
        assert.ok(!before.includes(templateId), templateId);
        const bought = await onBuild("PurchaseCatalogEntry", store, { offerId: entry.offerId, purchaseQuantity: 1, currency: "MtxCurrency",
          currencySubType: "", expectedPrice: entry.prices[0].finalPrice });
        assert.equal(bought.status, 200, `${build} ${templateId}: ${JSON.stringify(bought.body).slice(0, 300)}`);
        spent += entry.prices[0].finalPrice;
      }
      const after = await locker();
      for (const entry of entries) assert.ok(after.includes(entry.itemGrants[0].templateId), `${build} ${entry.itemGrants[0].templateId}`);
      assert.equal(vbucks(updateOf((await onBuild("QueryProfile", store)).body, store).profileChanges[0].profile), 100000 - spent);
    }
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

// CoreV2 #902: what Epic's shop never sold, bought from the custom shop, beside the ways of earning it.
test("a Battle Pass outfit and an umbrella are bought from the custom shop, and the pass, its reset and a return leave them right", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-admin-shop-neversold-test-"));
  const backend = await startBackend({ dataDir });
  try {
    const mission = "AthenaCharacter:cid_080_athena_commando_m_space"; // Season 3's tier 1
    const umbrella = "AthenaGlider:umbrella_snowflake"; // Season 2's victory umbrella
    const shop11 = inBuild("9728272", () => customShopCosmetics());
    const pass11 = inBuild("9728272", () => athenaSeason()).bookPaidRewards.flatMap(({ rewards }) => rewards).map(({ templateId }) => templateId)
      .find((id) => id.startsWith("AthenaCharacter:"));
    const umbrella11 = "AthenaGlider:umbrella_season_11";
    const priceOf = (id) => shop11.find(({ templateId }) => templateId === id).defaultPrice;
    const saved = await admin(backend, "/shop", { mode: "custom", season: 11, custom: {
      featured: [[mission, priceOf(mission)], [pass11, priceOf(pass11)]], daily: [[umbrella, 500], [umbrella11, 500]] } });
    assert.equal(saved.status, 200);

    const playerOn = async (build, name) => {
      const player = await userLogin(backend.port, name);
      const run = (command, profileId, body = {}) => as(build, backend.port, "POST",
        `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`, player.token, body);
      const profile = async (profileId) => updateOf((await run("QueryProfile", profileId)).body, profileId).profileChanges[0].profile;
      await profile("athena");
      await setVbucks(backend.port, player.accountId, 20000);
      const catalog = (await as(build, backend.port, "GET", "/fortnite/api/storefront/v2/catalog", player.token)).body.storefronts
        .flatMap(({ catalogEntries }) => catalogEntries);
      const buy = async (templateId) => {
        const entry = catalog.find(({ itemGrants }) => itemGrants[0]?.templateId === templateId);
        assert.ok(entry, `${build} sells ${templateId}`);
        const bought = await run("PurchaseCatalogEntry", "common_core", { offerId: entry.offerId, purchaseQuantity: 1, currency: "MtxCurrency",
          currencySubType: "", expectedPrice: entry.prices[0].finalPrice });
        assert.equal(bought.status, 200, JSON.stringify(bought.body).slice(0, 300));
      };
      const count = async (templateId) => Object.values((await profile("athena")).items).filter((item) => item.templateId === templateId).length;
      return { player, run, profile, buy, count, sells: (id) => catalog.some(({ itemGrants }) => itemGrants[0]?.templateId === id) };
    };

    const on11 = await playerOn("11.01", "NeverSold11");
    for (const id of [pass11, umbrella11]) {
      await on11.buy(id);
      assert.equal(await on11.count(id), 1, id);
    }

    const on36 = await playerOn("3.6", "NeverSold36");
    assert.ok(!on36.sells(pass11) && !on36.sells(umbrella11), "3.6 has neither of Season 11's");
    for (const id of [mission, umbrella]) {
      await on36.buy(id);
      assert.equal(await on36.count(id), 1, id);
    }
    // The pass reaches the outfit's tier: it isn't given twice.
    const buyPass = async () => {
      const bought = await on36.run("PurchaseCatalogEntry", "common_core", { offerId: "core_br_season3_battlepass", purchaseQuantity: 1, currency: "MtxCurrency", expectedPrice: 950 });
      assert.equal(bought.status, 200, JSON.stringify(bought.body).slice(0, 300));
      return bought.body.notifications[0].lootResult.items.map(({ itemType }) => itemType);
    };
    const reset = async () => {
      const answer = await post(backend.port, `/admin/api/accounts/${on36.player.accountId}/battle-pass/reset`, undefined, { season: 3 });
      assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 300));
    };
    assert.ok(!(await buyPass()).includes(mission));
    assert.equal(await on36.count(mission), 1);
    // The pass's reset takes its rewards, not what the player paid for, and neither does Remove granted.
    await reset();
    assert.equal(await on36.count(mission), 1);
    assert.equal((await post(backend.port, `/admin/api/accounts/${on36.player.accountId}/locker/remove-granted`, undefined, {})).status, 200);
    assert.deepEqual([await on36.count(mission), await on36.count(umbrella)], [1, 1]);
    // Returned while the pass gives it too: the V-Bucks come back and the outfit stays, the pass's own from then on.
    const giveBack = async (templateId) => {
      const before = await on36.profile("common_core");
      const entry = before.stats.attributes.mtx_purchase_history.purchases.find(({ lootResult }) => lootResult.some(({ itemType }) => itemType === templateId));
      const refunded = await on36.run("RefundMtxPurchase", "common_core", { purchaseId: entry.purchaseId });
      assert.equal(refunded.status, 200, JSON.stringify(refunded.body).slice(0, 300));
      assert.equal(vbucks(await on36.profile("common_core")) - vbucks(before), entry.totalMtxPaid);
    };
    await buyPass();
    await giveBack(mission);
    assert.equal(await on36.count(mission), 1);
    await reset();
    assert.equal(await on36.count(mission), 0);
    // Returned without being earned, it leaves.
    await giveBack(umbrella);
    assert.equal(await on36.count(umbrella), 0);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
