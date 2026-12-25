import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { McpError } from "../src/errors.js";
import { grantCosmetic, ownsCosmetic } from "../src/profiles/athena.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { viewProfile } from "../src/profiles/common.js";
import { giftCatalogEntry } from "../src/services/mcp/commands/GiftCatalogEntry.js";
import { purchaseCatalogEntry } from "../src/services/mcp/commands/PurchaseCatalogEntry.js";
import { createSettingsStore } from "../src/settings/store.js";
import { battlePassGiftOffers, battlePassGiftingOn, configureGifting, giftInfoOf, giftingRuntimeOptions, giftsInLastDay, itemGiftingOn, notEligibleError, receiverErrors } from "../src/store/gifting.js";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { storefronts } from "../src/store/catalog.js";
import { configureItemShop, itemShopOffers } from "../src/store/itemshop.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// 6.31's item shop gifting (store/gifting.js): Epic opened it with 6.31 (CL-4573279); 6.30 and before stay as they were.
const v631 = "4573279";
const v630 = "4573096";
const v36 = "4019403";
const day = 24 * 60 * 60 * 1000;
const agentOf = (build, version) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${build}`;

const shopOffer = () => [...itemShopOffers().BRDailyStorefront, ...itemShopOffers().BRWeeklyStorefront].find((offer) => offer.athena && offer.price > 0);

test("giftInfo and the hotfix: 6.31 and later only, on by default, off with the admin switch", () => {
  const offer = { athena: true, currencyType: "MtxCurrency", templateId: "AthenaCharacter:cid_x", price: 800 };
  assert.equal(giftInfoOf(offer, v630, {}), undefined, "6.30 gets no giftInfo");
  assert.equal(giftInfoOf(offer, v36, {}), undefined);
  assert.deepEqual(giftInfoOf(offer, v631, {}), { bIsEnabled: true, forcedGiftBoxTemplateId: "",
    purchaseRequirements: [{ requirementType: "DenyOnItemOwnership", requiredId: "AthenaCharacter:cid_x", minQuantity: 1 }] });
  assert.equal(giftInfoOf(offer, v631, { gifting: false }).bIsEnabled, false);
  assert.equal(giftInfoOf({ ...offer, seasonLevel: 5 }, v631, {}).bIsEnabled, false, "not the Season Shop");
  assert.equal(giftInfoOf({ battlePass: "pass", currencyType: "MtxCurrency" }, v631, {}).bIsEnabled, false, "not the Battle Pass");

  assert.deepEqual(giftingRuntimeOptions(v630, {}), []);
  assert.deepEqual(giftingRuntimeOptions(v631, {}), ["bDisableGifting=false", "bCanGiftYourself=false", "GiftLimitAmount=3", "DaysOfFriendshipBeforeCanGift=2"]);
  assert.deepEqual(giftingRuntimeOptions(v631, { giftingFriendDays: 0 }).at(-1), "DaysOfFriendshipBeforeCanGift=0");
  assert.deepEqual(giftingRuntimeOptions(v631, { gifting: false }), ["bDisableGifting=true"]);

  const store = createSettingsStore(null);
  assert.deepEqual([store.get().gifting, store.get().giftingFriendDays], [true, 2]);
  store.update({ gifting: false, giftingFriendDays: 31 });
  assert.deepEqual([store.get().gifting, store.get().giftingFriendDays], [false, 2], "31 days is out of range");
  store.update({ giftingFriendDays: 0 });
  assert.equal(store.get().giftingFriendDays, 0);
});

test("the gifts a day (#594): Epic's by default, the host's own number, or no limit, told to the client", () => {
  const line = (build, giftingDailyLimit) => giftingRuntimeOptions(build, { giftingDailyLimit }).find((option) => option.startsWith("GiftLimitAmount="));
  assert.deepEqual([line(v631, "epic"), line("14354056", undefined), line("14354056", 0)], ["GiftLimitAmount=3", "GiftLimitAmount=5", "GiftLimitAmount=5"]);
  for (const build of [v631, "14354056"]) assert.deepEqual([line(build, 12), line(build, "none")], ["GiftLimitAmount=12", "GiftLimitAmount=9999"]);
  const store = createSettingsStore(null);
  const set = (giftingDailyLimit) => store.update({ giftingDailyLimit }) && store.get().giftingDailyLimit;
  assert.equal(store.get().giftingDailyLimit, "epic");
  assert.deepEqual([12, 0, 1001, 1.5, "7", null, "none", "epic"].map(set), [12, 12, 12, 12, 12, 12, "none", "epic"]);
});

// A sender, receivers and friendships, in one build.
function world(fn, build = v631) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-gifting-"));
  try {
    return inBuild(build, () => {
      const profiles = createProfileStore(dataDir);
      const sessions = new Map();
      const sessionFor = (accountId) => (accountId === "nobody" ? null : sessions.get(accountId) ?? sessions.set(accountId, openSession(profiles, accountId)).get(accountId));
      const friendships = new Map();
      const befriend = (a, b, daysAgo = 3, status = "ACCEPTED") => {
        const created = new Date(Date.now() - daysAgo * day).toISOString();
        friendships.set(`${a}|${b}`, { status, created });
        friendships.set(`${b}|${a}`, { status, created });
      };
      const friends = { get: (owner, other) => friendships.get(`${owner}|${other}`) };
      let settingsValue = {};
      const context = { friends, settings: { get: () => settingsValue } };
      const gift = (body, sender = "sender") => giftCatalogEntry({ req: { body }, session: sessionFor(sender), sessionFor, context });
      const vbucks = (accountId) => Object.values(sessionFor(accountId).profile("profile0").profile.items)
        .filter(({ templateId }) => templateId.toLowerCase().startsWith("currency:mtx")).reduce((sum, item) => sum + item.quantity, 0);
      return fn({ sessionFor, befriend, gift, vbucks, setSettings: (value) => { settingsValue = value; } });
    });
  } finally {
    configureGifting(undefined);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const refusal = (run) => {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof McpError, String(error));
    return error;
  }
  assert.fail("the gift went through");
};

test("a gift charges the sender and gives each receiver the item and a gift box from them, with the message", () => world(({ sessionFor, befriend, gift, vbucks }) => {
  const offer = shopOffer();
  assert.ok(offer, "6.31's shop has a cosmetic");
  grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
  befriend("sender", "alice");
  befriend("sender", "bob");
  gift({ offerId: offer.offerId, currency: "MtxCurrency", currencySubType: "", expectedTotalPrice: offer.price * 2,
    receiverAccountIds: ["alice", "bob"], giftWrapTemplateId: "GiftBox:gb_giftwrap2", personalMessage: "Happy holidays" });

  assert.equal(vbucks("sender"), 5000 - offer.price * 2);
  assert.ok(!ownsCosmetic(sessionFor("sender"), offer.templateId), "the sender gets nothing");
  for (const receiver of ["alice", "bob"]) {
    const session = sessionFor(receiver);
    assert.ok(ownsCosmetic(session, offer.templateId), `${receiver} owns it`);
    const boxes = Object.values(session.profile("profile0").profile.items).filter(({ templateId }) => templateId.startsWith("GiftBox:"));
    assert.equal(boxes.length, 1);
    const [box] = boxes;
    assert.equal(box.templateId, "GiftBox:GB_GiftWrap2");
    assert.equal(box.attributes.fromAccountId, "sender");
    assert.equal(box.attributes.params.userMessage, "Happy holidays");
    assert.ok(box.attributes.lootList.some(({ itemType, itemProfile }) => itemType.toLowerCase() === offer.templateId.toLowerCase() && itemProfile === "athena"));
    assert.equal(session.profile("profile0").profile.stats.attributes.gift_history.receivedFrom.sender, box.attributes.giftedOn);
  }
  const history = sessionFor("sender").profile("profile0").profile.stats.attributes.gift_history;
  assert.equal(history.num_sent, 2);
  assert.deepEqual(history.gifts.map(({ toAccountId, offerId }) => [toAccountId, offerId]), [["alice", offer.offerId], ["bob", offer.offerId]]);
  assert.equal(giftsInLastDay(sessionFor("sender").profile("profile0")), 2, "the client's daily count");

  // A wrap the client doesn't offer is the default box; the third gift of the day is the last.
  befriend("sender", "carol");
  befriend("sender", "dave");
  gift({ offerId: offer.offerId, receiverAccountIds: ["carol"], giftWrapTemplateId: "GiftBox:GB_BattlePass" });
  assert.equal(Object.values(sessionFor("carol").profile("profile0").profile.items).find(({ templateId }) => templateId.startsWith("GiftBox:")).templateId, "GiftBox:GB_Default");
  const limit = refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["dave"] }));
  assert.match(limit.message, /3 gifts in 24 hours/);
  assert.ok(!ownsCosmetic(sessionFor("dave"), offer.templateId));
}));

test("refused receivers: not friends (or not long enough), opted out, already owning it; nothing is charged or given", () => world(({ sessionFor, befriend, gift, vbucks, setSettings }) => {
  const offer = shopOffer();
  grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
  befriend("sender", "newfriend", 1);
  befriend("sender", "pending", 5, "PENDING");
  befriend("sender", "optedout");
  sessionFor("optedout").profile("profile0").setStat("allowed_to_receive_gifts", false);
  befriend("sender", "owner");
  grantCosmetic(sessionFor("owner"), offer.templateId);
  befriend("sender", "friend");

  // At most three receivers in a day: two refused gifts of three.
  const first = refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["stranger", "newfriend", "pending"] }));
  assert.equal(first.errorCode, notEligibleError);
  assert.deepEqual(first.messageVars, ["[stranger, newfriend, pending]", `[${Array(3).fill(receiverErrors.notFriend).join(", ")}]`]);
  const second = refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["optedout", "owner", "friend"] }));
  assert.deepEqual(second.messageVars, ["[optedout, owner]", `[${receiverErrors.optedOut}, ${receiverErrors.owned}]`]);
  assert.deepEqual(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["sender"] })).messageVars, ["[sender]", `[${receiverErrors.notFriend}]`],
    "not to yourself by default");
  assert.equal(vbucks("sender"), 5000, "nothing was paid");
  assert.ok(!ownsCosmetic(sessionFor("friend"), offer.templateId), "an eligible friend in a refused gift gets nothing");

  // A friend of one day can be sent gifts once the panel asks for no days.
  setSettings({ giftingFriendDays: 0 });
  gift({ offerId: offer.offerId, receiverAccountIds: ["newfriend"] });
  assert.ok(ownsCosmetic(sessionFor("newfriend"), offer.templateId));
}));

test("gifts to yourself (Core-Backend #589): off by default; on, the hotfix says so and the sender pays for and gets the item and its box", () => world(({ sessionFor, befriend, gift, vbucks, setSettings }) => {
  const options = (settings, build = v631) => giftingRuntimeOptions(build, settings);
  assert.equal(options({ giftingYourself: true })[1], "bCanGiftYourself=true");
  assert.equal(options({ giftingYourself: true }, "14312695")[1], "bCanGiftYourself=true");
  assert.deepEqual(options({ giftingYourself: true }, v630), []);
  assert.deepEqual(options({ giftingYourself: true, gifting: false }), ["bDisableGifting=true"]);
  const store = createSettingsStore(null);
  assert.equal(store.get().giftingYourself, false);
  store.update({ giftingYourself: "yes" });
  assert.equal(store.get().giftingYourself, false, "only a boolean changes it");
  store.update({ giftingYourself: true });
  assert.equal(store.get().giftingYourself, true);

  const offer = shopOffer();
  grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
  befriend("sender", "newfriend", 1);
  const own = { offerId: offer.offerId, expectedTotalPrice: offer.price, receiverAccountIds: ["sender"], giftWrapTemplateId: "GiftBox:GB_GiftWrap1", personalMessage: "To me" };
  setSettings({ giftingYourself: true });
  assert.deepEqual(refusal(() => gift({ ...own, expectedTotalPrice: undefined, receiverAccountIds: ["newfriend", "stranger"] })).messageVars[0], "[newfriend, stranger]",
    "the others' rules stay");
  gift(own);
  const { profile } = sessionFor("sender").profile("profile0");
  assert.equal(vbucks("sender"), 5000 - offer.price);
  assert.ok(ownsCosmetic(sessionFor("sender"), offer.templateId));
  const boxes = Object.values(profile.items).filter(({ templateId }) => templateId.startsWith("GiftBox:"));
  assert.deepEqual(boxes.map(({ templateId, attributes }) => [templateId, attributes.fromAccountId, attributes.params.userMessage]), [["GiftBox:GB_GiftWrap1", "sender", "To me"]]);
  const history = profile.stats.attributes.gift_history;
  assert.deepEqual([history.num_sent, history.num_received, history.gifts.length, Object.keys(history.sentTo), Object.keys(history.receivedFrom)], [1, 1, 1, ["sender"], ["sender"]]);
  assert.deepEqual(refusal(() => gift(own)).messageVars, ["[sender]", `[${receiverErrors.owned}]`], "not twice");
}));

test("gifting yourself end to end on 14.10: the switch, the hotfix, the eligibility check, the gift and its answer", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Selfgifter");
    const call = (method, route, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: route,
        headers: { "User-Agent": agentOf("14312695", "14.10"), Authorization: `bearer ${player.token}`, ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    const parsed = (answer) => (typeof answer.body === "string" ? JSON.parse(answer.body) : answer.body);
    const hotfix = async () => String((await call("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini")).body);
    const offer = inBuild("14312695", shopOffer);
    const eligible = () => call("GET", `/fortnite/api/storefront/v2/gift/check_eligibility/recipient/${player.accountId}/offer/${encodeURIComponent(offer.offerId)}`);
    const gift = () => call("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/GiftCatalogEntry?profileId=common_core&rvn=-1`,
      { offerId: offer.offerId, currency: "MtxCurrency", currencySubType: "", expectedTotalPrice: offer.price, gameContext: "", receiverAccountIds: [player.accountId], giftWrapTemplateId: "", personalMessage: "" });
    await call("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, {});
    assert.match(await hotfix(), /bCanGiftYourself=false/);
    assert.equal((await eligible()).status, 400);
    assert.equal((await gift()).status, 400);

    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { giftingYourself: true })).body.giftingYourself, true);
    assert.match(await hotfix(), /bCanGiftYourself=true/);
    assert.equal((await eligible()).status, 200);
    assert.equal((await post(backend.port, `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity: 5000 })).status, 200);
    const answer = await gift();
    assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 300));
    assert.match(JSON.stringify(parsed(answer)), /GiftBox:GB_Default/i, "the client's own answer carries the box");
  } finally {
    backend.close();
  }
});

test("not enough V-Bucks, a wrong price, an offer that isn't the shop's, and gifting off", () => world(({ sessionFor, befriend, gift, vbucks, setSettings }) => {
  const offer = shopOffer();
  befriend("sender", "alice");
  grant(sessionFor("sender"), "Currency:MtxPurchased", offer.price - 1);
  assert.equal(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] })).errorCode, "errors.com.epicgames.currency.mtx.insufficient");
  grant(sessionFor("sender"), "Currency:MtxPurchased", 10000);
  assert.equal(refusal(() => gift({ offerId: offer.offerId, expectedTotalPrice: offer.price + 1, receiverAccountIds: ["alice"] })).errorCode,
    "errors.com.epicgames.modules.gamesubcatalog.price_mismatch");
  assert.equal(refusal(() => gift({ offerId: "core_no_such_offer", receiverAccountIds: ["alice"] })).errorCode,
    "errors.com.epicgames.modules.gamesubcatalog.catalog_out_of_date");
  assert.equal(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: [] })).errorCode, "errors.com.epicgames.common.invalid_parameter");
  setSettings({ gifting: false });
  assert.match(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] })).message, /Gifting is off/);
  assert.equal(vbucks("sender"), offer.price - 1 + 10000);
  assert.ok(!ownsCosmetic(sessionFor("alice"), offer.templateId));
}));

test("6.30 is unchanged: no giftInfo, no gifting hotfix, GiftCatalogEntry refused", () => world(({ befriend, gift }) => {
  const offer = shopOffer();
  befriend("sender", "alice");
  inBuild(v630, () => {
    assert.match(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] })).message, /Gifting is off/);
  });
}));

test("6.31 end to end: the catalog's giftInfo, the hotfix, GiftCatalogEntry and its refusal's messageVars, the receiver's box", async () => {
  const backend = await startBackend();
  try {
    const sender = await userLogin(backend.port, "Giver631");
    const receiver = await userLogin(backend.port, "Getter631");
    const stranger = await userLogin(backend.port, "Stranger631");
    const call = (player, method, route, body, build = v631, version = "6.31") => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: route,
        headers: { "User-Agent": agentOf(build, version), Authorization: `bearer ${player.token}`, ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    const mcp = (player, command, profileId, body = {}) => call(player, "POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`, body);
    const profileOf = (body, profileId) => [body, ...(body.multiUpdate ?? [])].find((update) => update.profileId === profileId).profileChanges[0].profile;
    const entries = (fronts) => fronts.filter(({ name }) => name === "BRDailyStorefront" || name === "BRWeeklyStorefront").flatMap(({ catalogEntries }) => catalogEntries);

    const offers = entries((await call(sender, "GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts);
    const offer = offers.find((entry) => entry.prices?.[0]?.currencyType === "MtxCurrency" && entry.prices[0].finalPrice > 0);
    assert.ok(offer);
    assert.equal(offer.giftInfo.bIsEnabled, true);
    assert.ok(entries((await call(sender, "GET", "/fortnite/api/storefront/v2/catalog", undefined, v630, "6.30")).body.storefronts).every((entry) => !("giftInfo" in entry)),
      "6.30's catalog has no giftInfo");
    const options = String((await call(sender, "GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini")).body);
    assert.match(options, /bDisableGifting=false\r\nbCanGiftYourself=false\r\nGiftLimitAmount=3\r\nDaysOfFriendshipBeforeCanGift=2\r\n/);
    assert.doesNotMatch(String((await call(sender, "GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini", undefined, v630, "6.30")).body), /Gift/);

    const core = profileOf((await mcp(sender, "QueryProfile", "common_core")).body, "common_core");
    assert.deepEqual([core.stats.attributes.allowed_to_send_gifts, core.stats.attributes.allowed_to_receive_gifts, core.stats.attributes.mfa_enabled], [true, true, true]);
    await mcp(receiver, "QueryProfile", "athena");
    assert.equal((await post(backend.port, `/admin/api/accounts/${sender.accountId}/currency`, undefined, { key: "vbucks", quantity: 5000 })).status, 200);
    // Friends just now: a gift needs no days once the panel says so.
    await call(sender, "POST", `/friends/api/public/friends/${sender.accountId}/${receiver.accountId}`);
    await call(receiver, "POST", `/friends/api/public/friends/${receiver.accountId}/${sender.accountId}`);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { giftingFriendDays: 0 })).body.giftingFriendDays, 0);

    const price = offer.prices[0].finalPrice;
    const refused = await mcp(sender, "GiftCatalogEntry", "common_core", { offerId: offer.offerId, currency: "MtxCurrency", currencySubType: "",
      expectedTotalPrice: price * 2, gameContext: "", receiverAccountIds: [receiver.accountId, stranger.accountId], giftWrapTemplateId: "GiftBox:GB_GiftWrap1", personalMessage: "hi" });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.errorCode, notEligibleError);
    assert.deepEqual(refused.body.messageVars, [`[${stranger.accountId}]`, `[${receiverErrors.notFriend}]`]);

    const sent = await mcp(sender, "GiftCatalogEntry", "common_core", { offerId: offer.offerId, currency: "MtxCurrency", currencySubType: "",
      expectedTotalPrice: price, gameContext: "", receiverAccountIds: [receiver.accountId], giftWrapTemplateId: "GiftBox:GB_GiftWrap1", personalMessage: "hi" });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const senderCore = profileOf(sent.body, "common_core");
    assert.equal(senderCore.stats.attributes.gift_history.gifts.length, 1);

    const theirs = profileOf((await mcp(receiver, "QueryProfile", "common_core")).body, "common_core");
    const [boxId, box] = Object.entries(theirs.items).find(([, item]) => item.templateId === "GiftBox:GB_GiftWrap1");
    assert.equal(box.attributes.fromAccountId, sender.accountId);
    assert.equal((await mcp(receiver, "RemoveGiftBox", "common_core", { giftBoxItemId: boxId })).status, 200);
    const athena = profileOf((await mcp(receiver, "QueryProfile", "athena")).body, "athena");
    assert.ok(Object.values(athena.items).some(({ templateId }) => templateId.toLowerCase() === offer.itemGrants[0].templateId.toLowerCase()));

    // Off in the panel: the catalog's giftInfo is off and the hotfix turns gifting off.
    await post(backend.port, "/admin/api/settings", undefined, { gifting: false });
    assert.equal(entries((await call(sender, "GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts).find((entry) => entry.offerId === offer.offerId).giftInfo.bIsEnabled, false);
    assert.match(String((await call(sender, "GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini")).body), /bDisableGifting=true/);
  } finally {
    backend.close();
  }
});

// Core-Backend #386: item gifting and Battle Pass gifting by their own switches, and Original dates (Epic's: items 27
// November to 3 December 2018 and from 18 February 2019, the Battle Pass from Season X) on the season replay's clock.
const v720 = "4727874";
const replayOnEpicsDays = { mode: "fnbr", seasonStarts: { 6: "2018-09-27", 7: "2018-12-06" } };
const at = (date) => new Date(`${date}T12:00:00Z`);

test("#386: switches and Original dates decide item and Battle Pass gifting, by the season replay's day", () => {
  configureItemShop(replayOnEpicsDays);
  try {
    const item = { athena: true, currencyType: "MtxCurrency", templateId: "AthenaCharacter:cid_x", price: 800 };
    const pass = { battlePass: "pass", currencyType: "MtxCurrency", price: 950 };
    const dated = { giftingOriginalDates: true };
    // Defaults: items on, the pass off, no dates (as before #386).
    assert.equal(itemGiftingOn(v631, {}, at("2018-10-01")), true);
    assert.equal(battlePassGiftingOn(v631, {}, at("2018-10-01")), false);
    assert.equal(giftInfoOf(pass, v631, { giftingBattlePass: true }).bIsEnabled, true);
    assert.deepEqual(giftInfoOf(pass, v631, { giftingBattlePass: true }).purchaseRequirements, []);
    assert.equal(giftInfoOf({ ...pass, battlePass: "bundle" }, v631, { giftingBattlePass: true }).bIsEnabled, false, "not the bundle");
    assert.equal(giftInfoOf({ ...pass, battlePass: "tier" }, v631, { giftingBattlePass: true }).bIsEnabled, false, "not tiers");
    assert.equal(giftInfoOf(item, v631, { gifting: false, giftingBattlePass: true }).bIsEnabled, false, "the item switch is apart");
    assert.deepEqual(giftingRuntimeOptions(v631, { gifting: false, giftingBattlePass: true }, at("2018-10-01"))[0], "bDisableGifting=false");

    // 6.31: 27 November to 3 December only.
    assert.equal(itemGiftingOn(v631, dated, at("2018-11-26")), false);
    assert.equal(itemGiftingOn(v631, dated, at("2018-11-27")), true);
    assert.equal(itemGiftingOn(v631, dated, at("2018-12-03")), true);
    assert.equal(itemGiftingOn(v631, dated, at("2018-12-04")), false);
    assert.equal(giftInfoOf(item, v631, dated, at("2018-12-04")).bIsEnabled, false);
    assert.deepEqual(giftingRuntimeOptions(v631, dated, at("2018-12-04")), ["bDisableGifting=true"]);
    assert.equal(itemGiftingOn(v631, { ...dated, gifting: false }, at("2018-11-28")), false, "a switch that is off stays off");
    // 7.20: Season 7's replay from 18 February.
    assert.equal(itemGiftingOn(v720, dated, at("2019-02-17")), false);
    assert.equal(itemGiftingOn(v720, dated, at("2019-02-18")), true);
    assert.equal(itemGiftingOn(v720, {}, at("2019-01-01")), true, "without the dates, on");
    // The Battle Pass: Season X's, so on no supported build with the dates.
    assert.equal(battlePassGiftingOn(v720, { ...dated, giftingBattlePass: true }, at("2019-02-27")), false);
    assert.equal(battlePassGiftingOn(v720, { giftingBattlePass: true }, at("2019-02-27")), true);
    // 6.30 and before: unchanged, whatever the switches say.
    assert.equal(giftInfoOf(item, v630, { giftingBattlePass: true, giftingOriginalDates: true }), undefined);
    assert.deepEqual(giftingRuntimeOptions(v630, { giftingBattlePass: true }), []);

    const store = createSettingsStore(null);
    assert.deepEqual([store.get().giftingBattlePass, store.get().giftingOriginalDates], [false, false]);
    store.update({ giftingBattlePass: true, giftingOriginalDates: true });
    assert.deepEqual([store.get().giftingBattlePass, store.get().giftingOriginalDates], [true, true]);
    store.update({ giftingBattlePass: "yes" });
    assert.equal(store.get().giftingBattlePass, true, "only a boolean changes it");
  } finally {
    configureItemShop(null);
  }
});

test("#386: Original dates refuse an item gift out of Epic's dates on 6.31 and allow it in them", () => world(({ sessionFor, befriend, gift, vbucks, setSettings }) => {
  // Season 6's replay started so many days ago that today is its day 68 (4 December 2018, off) or 62 (28 November, on).
  const startDaysAgo = (days) => new Date(Date.now() - days * day).toISOString().slice(0, 10);
  try {
    grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
    befriend("sender", "alice");
    setSettings({ giftingOriginalDates: true });
    configureItemShop({ mode: "fnbr", seasonStarts: { 6: startDaysAgo(68) } });
    assert.match(refusal(() => gift({ offerId: shopOffer().offerId, receiverAccountIds: ["alice"] })).message, /Gifting is off/);
    assert.equal(vbucks("sender"), 5000);
    configureItemShop({ mode: "fnbr", seasonStarts: { 6: startDaysAgo(62) } });
    const offer = shopOffer();
    gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] });
    assert.ok(ownsCosmetic(sessionFor("alice"), offer.templateId));
    assert.equal(vbucks("sender"), 5000 - offer.price);
  } finally {
    configureItemShop(null);
  }
}));

test("#386: a Battle Pass gift gives the receiver the sender's season's pass; an owner is turned down; off by default", () => world(({ sessionFor, befriend, gift, vbucks, setSettings }) => {
  const offer = battlePassOffers().find(({ battlePass }) => battlePass === "pass");
  assert.ok(offer, "6.31 sells Season 6's pass");
  grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
  befriend("sender", "alice");
  befriend("sender", "owner");
  sessionFor("alice").profile("athena");
  assert.match(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] })).message, /Battle Pass gifting is off/);
  setSettings({ gifting: false, giftingBattlePass: true });
  const bundle = battlePassOffers().find(({ battlePass }) => battlePass === "bundle");
  assert.match(refusal(() => gift({ offerId: bundle.offerId, receiverAccountIds: ["alice"] })).message, /can't be gifted/);

  // The owner already has the pass: turned down, nothing charged.
  gift({ offerId: offer.offerId, receiverAccountIds: ["owner"] });
  const second = refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["owner"] }));
  assert.deepEqual(second.messageVars, ["[owner]", `[${receiverErrors.owned}]`]);
  assert.equal(vbucks("sender"), 5000 - offer.price);

  gift({ offerId: offer.offerId, receiverAccountIds: ["alice"], giftWrapTemplateId: "GiftBox:GB_GiftWrap3" });
  assert.equal(vbucks("sender"), 5000 - offer.price * 2);
  const athena = sessionFor("alice").profile("athena").profile;
  assert.equal(athena.stats.attributes.book_purchased, true);
  assert.equal(athena.stats.attributes.season_num, 6);
  assert.notEqual(sessionFor("sender").profile("athena").profile.stats.attributes.book_purchased, true, "the sender gets nothing");
  const box = Object.values(sessionFor("alice").profile("profile0").profile.items).find(({ templateId }) => templateId === "GiftBox:GB_GiftWrap3");
  assert.equal(box.attributes.fromAccountId, "sender");
}));

test("#476: a Battle Pass gift on Season X and 11.00 unlocks the gifter's season gift wrap", () => {
  for (const [build, season] of [["9380822", 10], ["9603448", 11]]) world(({ sessionFor, befriend, gift, setSettings }) => {
    const offer = battlePassOffers().find(({ battlePass }) => battlePass === "pass");
    grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
    befriend("sender", "alice");
    befriend("sender", "bob");
    sessionFor("alice").profile("athena");
    sessionFor("bob").profile("athena");
    setSettings({ giftingBattlePass: true });
    const unlock = `GiftBoxUnlock:s${season}battlepassgb`;
    const unlocks = () => Object.values(sessionFor("sender").profile("profile0").profile.items).filter(({ templateId }) => templateId === unlock);
    assert.equal(unlocks().length, 0);
    gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] });
    assert.equal(unlocks().length, 1, `${build} gives the gifter ${unlock}`);
    assert.equal(unlocks()[0].attributes.unlocked_gift_box, `GiftBox:GB_S${season}_Gifter`, "it names its wrap");
    const view = viewProfile(sessionFor("sender").profile("profile0").profile, "common_core");
    assert.ok(Object.values(view.items).some(({ templateId }) => templateId === unlock), "common_core holds it");
    gift({ offerId: offer.offerId, receiverAccountIds: ["bob"], giftWrapTemplateId: `GiftBox:GB_S${season}_Gifter` });
    assert.equal(unlocks().length, 1, "once");
    const box = Object.values(sessionFor("bob").profile("profile0").profile.items).find(({ attributes }) => attributes?.fromAccountId === "sender");
    assert.equal(box.templateId, `GiftBox:GB_S${season}_Gifter`, "the unlocked wrap can be picked");
  }, build);
  world(({ sessionFor, befriend, gift, setSettings }) => {
    const offer = battlePassOffers().find(({ battlePass }) => battlePass === "pass");
    grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
    befriend("sender", "alice");
    sessionFor("alice").profile("athena");
    setSettings({ giftingBattlePass: true });
    gift({ offerId: offer.offerId, receiverAccountIds: ["alice"] });
    assert.equal(Object.values(sessionFor("sender").profile("profile0").profile.items).some(({ templateId }) => templateId.startsWith("GiftBoxUnlock:")), false,
      "6.31 has no gifter unlock");
  });
});

test("#475: the catalog keeps the pass offer for an owner only while it can be gifted", () => {
  inBuild("9603448", () => {
    const athena = { stats: { attributes: { book_purchased: true } } };
    const passIds = (settingsValue) => {
      configureGifting(settingsValue);
      return storefronts({ items: {} }, new Date(), { athena }).flatMap(({ catalogEntries }) => catalogEntries)
        .filter(({ devName }) => /BattlePass\.01$|BattleBundle\.01$/.test(devName ?? "")).map(({ devName }) => devName);
    };
    try {
      assert.deepEqual(passIds({}), [], "Battle Pass gifting off: an owner isn't sent the pass or the bundle");
      assert.deepEqual(passIds({ giftingBattlePass: true }), ["BR.Season11.BattlePass.01"], "on: the pass, not the bundle");
    } finally {
      configureGifting(undefined);
    }
  });
});

test("#476: an unlock 24d8ade gave without unlocked_gift_box names its wrap in common_core, and a gift gives it one", () => world(({ sessionFor, befriend, gift, setSettings }) => {
  const profile0 = sessionFor("sender").profile("profile0");
  profile0.addItem("old-unlock", { templateId: "GiftBoxUnlock:s10battlepassgb", attributes: {}, quantity: 1 });
  const viewed = viewProfile(profile0.profile, "common_core").items["old-unlock"];
  assert.equal(viewed.attributes.unlocked_gift_box, "GiftBox:GB_S10_Gifter");
  assert.equal(viewProfile(profile0.profile, "campaign").items["old-unlock"], undefined, "not campaign's");
  grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
  befriend("sender", "alice");
  sessionFor("alice").profile("athena");
  setSettings({ giftingBattlePass: true });
  gift({ offerId: battlePassOffers().find(({ battlePass }) => battlePass === "pass").offerId, receiverAccountIds: ["alice"] });
  assert.equal(profile0.profile.items["old-unlock"].attributes.unlocked_gift_box, "GiftBox:GB_S10_Gifter");
  assert.equal(Object.values(profile0.profile.items).filter(({ templateId }) => templateId.startsWith("GiftBoxUnlock:")).length, 1);
}, "9380822"));

test("#475: the season tab's gift offer and the BPGifting token offer, while Battle Pass gifting is on", () => {
  const entries = (build, settingsValue, athena) => inBuild(build, () => {
    configureGifting(settingsValue);
    try {
      return storefronts({ items: {} }, new Date(), { athena });
    } finally {
      configureGifting(undefined);
    }
  });
  const owner = { stats: { attributes: { book_purchased: true } } };
  for (const [build, season] of [["9380822", 10], ["9603448", 11], ["11556442", 12]]) {
    assert.equal(entries(build, {}, owner).some(({ name }) => name === "BPGifting"), false, `${build}: off, no token offer`);
    const fronts = entries(build, { giftingBattlePass: true }, owner);
    const seasonFront = fronts.find(({ catalogEntries }) => catalogEntries.some(({ devName }) => devName === `BR.Season${season}.BattlePass.01`));
    const giftOffer = seasonFront.catalogEntries.find(({ metaInfo }) => metaInfo.some(({ key, value }) => key === "SeasonGift" && value === "true"));
    assert.ok(giftOffer, `${build}: the season storefront has the gift offer`);
    assert.equal(giftOffer.giftInfo.bIsEnabled, true);
    assert.equal(giftOffer.displayAssetPath, "", "no tile on the purchase screen");
    // CoreV2 #1003: no GameItem price, so the gifting screen gifts it straight through GiftCatalogEntry (store/gifting.js).
    const passPrice = inBuild(build, () => battlePassOffers().find(({ battlePass, freeToken }) => battlePass === "pass" && !freeToken).price);
    assert.deepEqual([giftOffer.prices.length, giftOffer.prices[0].currencyType, giftOffer.prices[0].finalPrice], [1, "MtxCurrency", passPrice]);
    const tokenFront = fronts.find(({ name }) => name === "BPGifting");
    assert.equal(tokenFront.catalogEntries.length, 1);
    const tokenOffer = tokenFront.catalogEntries[0];
    assert.deepEqual(tokenOffer.itemGrants.map(({ templateId }) => templateId), ["Token:battlepassgift", `GiftBoxUnlock:s${season}battlepassgb`]);
    assert.equal(tokenOffer.prices[0].currencyType, "MtxCurrency");
    assert.equal(tokenOffer.giftInfo.bIsEnabled, false);
  }
  assert.deepEqual(inBuild(v631, () => battlePassGiftOffers(v631, { giftingBattlePass: true })), [], "6.31's data has no gift token");
});

test("#475/#1003: the season tab's gift costs a held token, else V-Bucks; the gift offer itself isn't sold", () => world(({ sessionFor, befriend, gift, vbucks, setSettings }) => {
  setSettings({ giftingBattlePass: true });
  configureGifting({ giftingBattlePass: true });
  const [giftOffer, tokenOffer] = battlePassGiftOffers();
  const sender = sessionFor("sender");
  grant(sender, "Currency:MtxPurchased", 5000);
  befriend("sender", "alice");
  befriend("sender", "owner");
  sessionFor("alice").profile("athena");
  sessionFor("owner").profile("athena").profile.stats.attributes.book_purchased = true;
  const buy = (offerId) => {
    const notifications = [];
    purchaseCatalogEntry({ req: { body: { offerId, purchaseQuantity: 1, currency: "MtxCurrency" } }, session: sender, notifications, sessionFor });
    return notifications;
  };
  assert.throws(() => buy(giftOffer.offerId), /can only be gifted/);
  const tokens = () => Object.values(sender.profile("athena").profile.items).filter(({ templateId }) => templateId === "Token:battlepassgift")
    .reduce((sum, { quantity }) => sum + quantity, 0);

  const [notification] = buy(tokenOffer.offerId);
  assert.equal(vbucks("sender"), 5000 - tokenOffer.price);
  assert.equal(tokens(), 1);
  assert.deepEqual(notification.lootResult.items.map(({ itemType }) => itemType), ["Token:battlepassgift", "GiftBoxUnlock:s10battlepassgb"]);
  const unlock = Object.values(sender.profile("profile0").profile.items).find(({ templateId }) => templateId === "GiftBoxUnlock:s10battlepassgb");
  assert.equal(unlock.attributes.unlocked_gift_box, "GiftBox:GB_S10_Gifter");

  // A receiver who owns the pass is turned down and the token stays, as its text says.
  const refused = refusal(() => gift({ offerId: giftOffer.offerId, currency: "MtxCurrency", expectedTotalPrice: giftOffer.price,
    receiverAccountIds: ["owner"] }));
  assert.deepEqual(refused.messageVars, ["[owner]", `[${receiverErrors.owned}]`]);
  assert.equal(tokens(), 1);

  gift({ offerId: giftOffer.offerId, currency: "MtxCurrency", expectedTotalPrice: giftOffer.price,
    receiverAccountIds: ["alice"], giftWrapTemplateId: "GiftBox:GB_S10_Gifter" });
  assert.equal(tokens(), 0);
  assert.equal(vbucks("sender"), 5000 - tokenOffer.price, "the gift itself took the token, not V-Bucks");
  assert.equal(sessionFor("alice").profile("athena").profile.stats.attributes.book_purchased, true);
  const box = Object.values(sessionFor("alice").profile("profile0").profile.items).find(({ attributes }) => attributes?.fromAccountId === "sender");
  assert.equal(box.templateId, "GiftBox:GB_S10_Gifter");
  befriend("sender", "bob");
  sessionFor("bob").profile("athena");
  // No token left: the gift costs the pass's price in V-Bucks.
  gift({ offerId: giftOffer.offerId, currency: "MtxCurrency", expectedTotalPrice: giftOffer.price, receiverAccountIds: ["bob"] });
  assert.equal(vbucks("sender"), 5000 - tokenOffer.price - giftOffer.price);
  assert.equal(sessionFor("bob").profile("athena").profile.stats.attributes.book_purchased, true);
  befriend("sender", "carol");
  sessionFor("carol").profile("athena");
  assert.throws(() => gift({ offerId: giftOffer.offerId, currency: "GameItem", receiverAccountIds: ["carol"] }), /sold for V-Bucks/);
}, "9380822"));

// CoreV2 #1003: 12.00's gifting screen buys the BPGifting token (PurchaseRealMoneyCatalogEntry, Epic's web store) only for a
// GameItem price of the gift offer it lacks; the gift offer is priced in V-Bucks, so the screen gifts it straight through
// GiftCatalogEntry, and nothing opens the purchase flow's page.
test("#1003: 12.00's Battle Pass gift goes through GiftCatalogEntry for V-Bucks, with the season's gift box unlock", async () => {
  const backend = await startBackend();
  try {
    const v1200 = "11556442";
    const sender = await userLogin(backend.port, "Giver1200");
    const receiver = await userLogin(backend.port, "Getter1200");
    const call = (player, method, route, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: route,
        headers: { "User-Agent": agentOf(v1200, "12.00"), ...(player ? { Authorization: `bearer ${player.token}` } : {}),
          ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    const mcp = (player, command, profileId, body = {}) => call(player, "POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`, body);
    const profileOf = (body, profileId) => [body, ...(body.multiUpdate ?? [])].find((update) => update.profileId === profileId).profileChanges[0].profile;
    const held = (profile, prefix) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase().startsWith(prefix.toLowerCase()))
      .reduce((sum, item) => sum + (item.quantity ?? 1), 0);
    await mcp(receiver, "QueryProfile", "athena");
    await call(sender, "POST", `/friends/api/public/friends/${sender.accountId}/${receiver.accountId}`);
    await call(receiver, "POST", `/friends/api/public/friends/${receiver.accountId}/${sender.accountId}`);
    await post(backend.port, "/admin/api/settings", undefined, { giftingBattlePass: true, giftingFriendDays: 0 });
    await post(backend.port, `/admin/api/accounts/${sender.accountId}/currency`, undefined, { key: "vbucks", quantity: 2500 });

    const fronts = (await call(sender, "GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts;
    const token = fronts.find(({ name }) => name === "BPGifting").catalogEntries[0];
    assert.equal(token.offerId, "core_br_season12_battlepass_gifttoken");
    assert.equal(token.prices[0].currencyType, "MtxCurrency");
    const gift = fronts.flatMap(({ catalogEntries }) => catalogEntries).find(({ offerId }) => offerId === "core_br_season12_battlepass_gift");
    assert.equal(gift.prices.some(({ currencyType }) => currencyType === "GameItem"), false, "the screen buys no token");
    const price = gift.prices[0].finalPrice;
    assert.equal(gift.prices[0].currencyType, "MtxCurrency");

    const before = held(profileOf((await mcp(sender, "QueryProfile", "common_core")).body, "common_core"), "Currency:Mtx");
    const sent = await mcp(sender, "GiftCatalogEntry", "common_core", { offerId: gift.offerId, currency: "MtxCurrency", currencySubType: "",
      expectedTotalPrice: price, gameContext: "", receiverAccountIds: [receiver.accountId], giftWrapTemplateId: "", personalMessage: "" });
    assert.equal(before, 2500);
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const core = profileOf((await mcp(sender, "QueryProfile", "common_core")).body, "common_core");
    assert.equal(held(core, "Currency:Mtx"), before - price);
    assert.equal(held(core, "GiftBoxUnlock:s12battlepassgb"), 1);
    assert.equal(profileOf((await mcp(receiver, "QueryProfile", "athena")).body, "athena").stats.attributes.book_purchased, true);
  } finally {
    backend.close();
  }
});

test("#571: a custom shop's bundle is gifted whole, for its full price, to friends who have none of its items", () => {
  configureItemShop({ mode: "custom", custom: { featured: [["AthenaCharacter:cid_535_athena_commando_m_traveler", 1200, { bundle: "traveler" }]], daily: [] } });
  try {
    world(({ sessionFor, befriend, gift }) => {
      const offer = itemShopOffers().BRWeeklyStorefront.find(({ offerId }) => offerId === "core_br_bundle_traveler");
      assert.ok(offer?.dynamicBundle, "11.11 sells it as a DynamicBundle");
      const items = offer.bundleItems.map(({ templateId }) => templateId);
      const entry = storefronts().flatMap(({ catalogEntries }) => catalogEntries).find(({ offerId }) => offerId === offer.offerId);
      assert.equal(entry.giftInfo.bIsEnabled, true);
      assert.deepEqual(entry.giftInfo.purchaseRequirements.map(({ requiredId }) => requiredId).sort(), items.slice().sort(), "denied on any of its items");
      const vbucks = (accountId) => Object.values(sessionFor(accountId).profile("common_core").profile.items)
        .filter(({ templateId }) => templateId.toLowerCase().startsWith("currency:mtx")).reduce((sum, item) => sum + item.quantity, 0);
      grant(sessionFor("sender"), "Currency:MtxPurchased", 5000);
      const start = vbucks("sender");
      for (const friend of ["alice", "bob", "owner"]) befriend("sender", friend);
      grantCosmetic(sessionFor("owner"), items[1]);
      assert.deepEqual(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: ["owner"] })).messageVars, ["[owner]", `[${receiverErrors.owned}]`]);
      assert.equal(refusal(() => gift({ offerId: offer.offerId, expectedTotalPrice: 1, receiverAccountIds: ["alice"] })).errorCode,
        "errors.com.epicgames.modules.gamesubcatalog.price_mismatch");

      gift({ offerId: offer.offerId, expectedTotalPrice: offer.price, receiverAccountIds: ["alice"] });
      assert.equal(vbucks("sender"), start - offer.price);
      for (const id of items) assert.ok(ownsCosmetic(sessionFor("alice"), id), id);
      assert.ok(!items.some((id) => ownsCosmetic(sessionFor("sender"), id)), "the sender gets nothing");

      // 🟡 A sender who owns some of it may be quoted their own, lower price; the receiver's price is charged.
      grantCosmetic(sessionFor("sender"), items[1]);
      const senderQuote = offer.price - offer.bundleItems[1].price;
      gift({ offerId: offer.offerId, expectedTotalPrice: senderQuote, receiverAccountIds: ["bob"] });
      assert.equal(vbucks("sender"), start - offer.price * 2);
      for (const id of items) assert.ok(ownsCosmetic(sessionFor("bob"), id), id);
    }, "10082788");
  } finally {
    configureItemShop(null);
  }
});

test("the daily limit: 3 gifts to 11.21, 5 from 11.30, in the hotfix and the gift itself", () => {
  const limitLine = (build) => giftingRuntimeOptions(build, {}).find((line) => line.startsWith("GiftLimitAmount="));
  assert.deepEqual([v631, "10481509", "10708866", "14211474"].map(limitLine), ["GiftLimitAmount=3", "GiftLimitAmount=3", "GiftLimitAmount=5", "GiftLimitAmount=5"]);
  for (const [build, limit] of [["10481509", 3], ["10708866", 5]]) {
    world(({ sessionFor, befriend, gift, vbucks }) => {
      const offer = shopOffer();
      grant(sessionFor("sender"), "Currency:MtxPurchased", 20000);
      const receivers = Array.from({ length: limit + 1 }, (_, index) => `friend${index}`);
      for (const receiver of receivers) befriend("sender", receiver);
      for (const receiver of receivers.slice(0, limit)) gift({ offerId: offer.offerId, receiverAccountIds: [receiver] });
      const paid = vbucks("sender");
      assert.match(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: [receivers[limit]] })).message, new RegExp(`${limit} gifts in 24 hours`));
      assert.equal(vbucks("sender"), paid, "a refused gift charges nothing");
    }, build);
  }
  // The host's own (#594).
  world(({ sessionFor, befriend, gift, setSettings }) => {
    const offer = shopOffer();
    grant(sessionFor("sender"), "Currency:MtxPurchased", 50000);
    const receivers = Array.from({ length: 9 }, (_, index) => `friend${index}`);
    for (const receiver of receivers) befriend("sender", receiver);
    setSettings({ giftingDailyLimit: 1 });
    gift({ offerId: offer.offerId, receiverAccountIds: [receivers[0]] });
    assert.match(refusal(() => gift({ offerId: offer.offerId, receiverAccountIds: [receivers[1]] })).message, /1 gift in 24 hours/);
    setSettings({ giftingDailyLimit: "none" });
    for (const receiver of receivers.slice(1)) gift({ offerId: offer.offerId, receiverAccountIds: [receiver] });
    assert.equal(giftsInLastDay(sessionFor("sender").profile("profile0")), 9);
  });
});
