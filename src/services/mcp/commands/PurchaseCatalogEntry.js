import { McpError } from "../../../errors.js";
import { bundleTiers } from "../../../battlepass/season2.js";
import { grantCosmetic, isLentCosmetic, ownsCosmetic, seasonRewardFunctions } from "../../../profiles/athena.js";
import { battlePassGiftBox, battlePassPurchaseGiftBox, giveGiftBox } from "../../../profiles/giftboxes.js";
import { buyBattlePass, buyTiers, countFulfillment, fulfillmentsOf, recordBattlePassSpend, tiersLeft } from "../../../profiles/seasons.js";
import { lootEntry, spendMtx } from "../../../profiles/items.js";
import { noteShopPurchase } from "../../../profiles/origins.js";
import { grant, itemEvent } from "../../../profiles/progress.js";
import { log } from "../../../log.js";
import { findOffer } from "../../../store/catalog.js";
import { findCatalogRealMoneyOffer, grantRealMoneyOffer, isOffered } from "../../../store/currency.js";
import { buyBattlePassGiftToken } from "../../../store/gifting.js";
import { payCreator } from "../../../store/creatorpayouts.js";
import { offerOwned, offerPriceFor } from "../../../store/itemshop.js";
import { hasRefunds, recordPurchase } from "../../../store/refunds.js";
import { dailyLimitOf, dailyPurchases, recordDailyPurchase } from "../../../store/dailylimit.js";
import { eventPurchases, recordEventPurchase } from "../../../store/eventstore.js";
import { currentPreroll, takePreroll } from "../../../store/preroll.js";
import { grantPackContents } from "./OpenCardPack.js";
import { blockbusterTickets, upgradeLlamaBlockbusterTickets } from "../../../events/blockbuster2018.js";
import { stormTickets, upgradeLlamaTickets } from "../../../events/mutantstorms.js";
import { firecrackerTickets, upgradeLlamaFirecrackers } from "../../../events/spring2018.js";

const holdsItem = (tracker, templateId, amount) => Object.values(tracker.profile.items)
  .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).reduce((sum, item) => sum + item.quantity, 0) >= amount;

// A GameItem price: the account item it names, from its stacks.
function spendItem(tracker, templateId, amount) {
  const stacks = Object.entries(tracker.profile.items).filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
  const held = stacks.reduce((sum, [, item]) => sum + item.quantity, 0);
  if (held < amount) throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", `This costs ${amount} ${templateId} and you have ${held}`);
  let left = amount;
  for (const [itemId, item] of stacks) {
    if (!left) break;
    const used = Math.min(left, item.quantity);
    left -= used;
    if (item.quantity > used) tracker.setQuantity(itemId, item.quantity - used);
    else tracker.removeItem(itemId);
  }
}

// A real-money pack bought like any other offer. PC never sends this: it checks a pack out on the purchase page
// (services/fortnite/purchase.js). PS4's checkout is the PlayStation Store's, so Core-PS4 (github.com/MrWallio/Core-PS4,
// src/store_patch.h) has PS4's 4.1 skip it and send its packs here. From v1.05 it first opens that page, which approves the
// purchase (store/checkouts.js): one it was closed on is refused. An older Core-PS4 opens none, and buys at once unless packs need a
// code. The page's other rules hold here too. No receipt is made, as the client isn't told of one.
function purchasePack({ offer, req, session, notifications, settings, checkouts }) {
  const refuse = (message) => { throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", message); };
  const { purchaseQuantity = 1, currency } = req.body;
  if (settings?.vbuckPacks === false) refuse("This server's V-Bucks packs are off");
  if (purchaseQuantity !== 1) throw new McpError("errors.com.epicgames.common.invalid_parameter", `Can't buy ${purchaseQuantity} of ${offer.title}`);
  if (currency !== "RealMoney") throw new McpError("errors.com.epicgames.common.invalid_parameter", `${offer.offerId} is sold for RealMoney`);
  if (!isOffered(offer, session.profile("profile0").profile)) refuse(`${offer.title} isn't on sale to this account`);
  // Taken last, so a purchase refused above leaves the approval, and its code, to try again or be given back.
  const checkout = checkouts?.take(session.accountId, offer.offerId);
  if (checkout?.state === "open") refuse("The purchase was cancelled");
  if (!checkout && settings?.purchaseMode === "code") refuse("This server's V-Bucks packs need a code. Update Core-PS4 to enter one on PS4");
  let granted;
  try {
    granted = grantRealMoneyOffer(session, offer);
  } catch (error) {
    if (checkout) checkouts.approve(session.accountId, offer.offerId, checkout.claimed);
    throw error;
  }
  log("Store", `${session.accountId} bought ${offer.offerId} in game${checkout?.claimed ? ` with a code (${checkout.claimed})` : ""} (${granted.map(({ templateId, quantity }) => `${quantity} ${templateId}`).join(", ")})`);
  notifications.push({ type: "CatalogPurchase", primary: true, lootResult: { items: granted.filter(({ itemId }) => itemId).map(lootEntry) } });
}

// FCatalogPurchaseInfo {offerId, purchaseQuantity, currency, currencySubType, expectedPrice}; the client is told what
// it got as CatalogPurchase {lootResult} (FCatalogPurchaseNotification).
export function purchaseCatalogEntry({ req, session, notifications, sessionFor, context }) {
  const { offerId, purchaseQuantity = 1, currency, currencySubType, expectedPrice } = req.body ?? {};
  const pack = findCatalogRealMoneyOffer(offerId);
  if (pack) return purchasePack({ offer: pack, req, session, notifications, settings: context?.settings?.get?.(), checkouts: context?.checkouts });
  const offer = findOffer(offerId);
  if (!offer) throw new McpError("errors.com.epicgames.modules.gamesubcatalog.catalog_out_of_date", `Offer ${offerId} isn't in the store`);
  // The season tab's Battle Pass gift offer (store/gifting.js battlePassGiftOffers) is only gifted (GiftCatalogEntry).
  if (offer.seasonGift) throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", `${offerId} can only be gifted`);
  if (!Number.isInteger(purchaseQuantity) || purchaseQuantity < 1 || purchaseQuantity > 100) {
    throw new McpError("errors.com.epicgames.common.invalid_parameter", `Can't buy ${purchaseQuantity} of that`);
  }
  const sameSubType = !currencySubType || String(currencySubType).toLowerCase() === offer.currencySubType.toLowerCase();
  if ((currency !== undefined && currency !== offer.currencyType) || (offer.currencyType === "GameItem" && !sameSubType)) {
    const priceName = offer.currencyType === "GameItem" ? offer.currencySubType : "V-Bucks";
    throw new McpError("errors.com.epicgames.common.invalid_parameter", `${offerId} is sold for ${priceName}`);
  }
  // A custom shop's bundle costs what the player's missing items do (store/itemshop.js offerPriceFor). A free item the full
  // locker only lends can still be taken, to stay when the full locker goes.
  const lent = (templateId) => !offer.bundleItems && isLentCosmetic(session.profile("athena").profile, templateId);
  const owns = (templateId) => ownsCosmetic(session, templateId) && !(offer.athena && offer.price === 0 && lent(templateId));
  if (offer.athena && offerOwned(offer, owns)) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", offer.bundleItems && !offer.dynamicBundle
      ? `You already own something in ${offer.title}` : `You already own ${offer.title}`);
  }
  const price = offerPriceFor(offer, owns);
  const total = price * purchaseQuantity;
  if (Number.isInteger(expectedPrice) && expectedPrice !== total && expectedPrice !== price) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.price_mismatch", `The price is ${total}, not ${expectedPrice}`);
  }

  const tracker = session.profile("profile0");
  // The season tab's Battle Pass gift token offer: the token and the season's gift box unlock (store/gifting.js).
  if (offer.battlePassGiftToken) {
    notifications.push({ type: "CatalogPurchase", primary: true,
      lootResult: { items: buyBattlePassGiftToken(session, offer, purchaseQuantity).map(lootEntry) } });
    return;
  }
  // A Battle Pass offer (battlepass/season2.js): the pass, the pass with 25 tiers, or tiers, one a purchase quantity
  // (1.11's tier modal buys 1 to 10), or 2.2's tier sale, its ten tiers at once. Paid in profile0's V-Bucks; the pass's stats and the rewards of the tiers reached go
  // to the athena profile (profiles/seasons.js), the cosmetics among them to the locker.
  if (offer.battlePass) {
    const athena = session.profile("athena").profile;
    const owns = athena.stats.attributes.book_purchased === true;
    if ((offer.battlePass !== "tier" || offer.tiers) && purchaseQuantity !== 1) {
      throw new McpError("errors.com.epicgames.common.invalid_parameter", `Can't buy ${purchaseQuantity} of ${offer.title}`);
    }
    if (offer.battlePass !== "tier" && owns) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", "You already own the Battle Pass");
    }
    // Season 15's level bundle: 25 levels once per account, for a holder of the pass (battlepass/season2.js levelBundleOfferIds).
    if (offer.levelBundle && !owns) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", "You need the Battle Pass to buy its levels");
    }
    if (offer.levelBundle && fulfillmentsOf(session, offer.offerId) > 0) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", "The level bundle can be bought once per account");
    }
    const tiers = offer.battlePass === "tier" ? purchaseQuantity * (offer.tiers ?? 1) : offer.battlePass === "bundle" ? bundleTiers : 0;
    if (tiers > tiersLeft(athena)) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
        `Only ${tiersLeft(athena)} Battle Pass tiers are left to buy`);
    }
    // The pass or bundle at the season's free token's discount (battlepass/season2.js seasonFreeToken, #757) takes the token
    // athena holds, as its requirement asks.
    const athenaTracker = session.profile("athena");
    const tokenRequirements = offer.freeToken ? offer.requirements.filter(({ requirementType }) => requirementType === "RequireItemOwnership") : [];
    for (const { requiredId, minQuantity } of tokenRequirements) {
      if (!holdsItem(athenaTracker, requiredId, minQuantity)) {
        throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", `${offer.title} at this price needs ${requiredId}`);
      }
    }
    recordBattlePassSpend(session, spendMtx(tracker, total));
    for (const { requiredId, minQuantity } of tokenRequirements) spendItem(athenaTracker, requiredId, minQuantity);
    const items = [];
    if (offer.battlePass !== "tier") items.push(...buyBattlePass(session, seasonRewardFunctions()));
    if (offer.levelBundle) countFulfillment(session, offer.offerId);
    if (tiers) items.push(...buyTiers(session, tiers, seasonRewardFunctions()));
    // 3.0's purchase screen (Core-Backend #202): a GiftBox:GB_BattlePass of what the purchase gave (profiles/giftboxes.js);
    // from 5.0 the pass's own purchase is a GiftBox:GB_BattlePassPurchased, whose animation plays first (#326).
    giveGiftBox(session, offer.battlePass === "tier" ? battlePassGiftBox : battlePassPurchaseGiftBox(), items);
    notifications.push({ type: "CatalogPurchase", primary: true, lootResult: { items: items.map(lootEntry) } });
    return;
  }
  // An item shop offer (store/itemshop.js) is a Battle Royale cosmetic, owned or not: one the player has isn't sold
  // again and costs nothing (the client shows it as owned and offers no purchase). It is paid in profile0's V-Bucks,
  // the balance 1.8's store shows, and goes to the athena profile's locker.
  if (offer.athena) {
    if (purchaseQuantity !== 1) throw new McpError("errors.com.epicgames.common.invalid_parameter", `Can't buy ${purchaseQuantity} of ${offer.title}`);
    // A Season Shop offer (store/seasonshop.js) unlocks at its season level, the athena profile's level, as the client
    // locks it.
    const level = session.profile("athena").profile.stats.attributes.level ?? 1;
    if (offer.seasonLevel && level < offer.seasonLevel) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
        `${offer.title} unlocks at season level ${offer.seasonLevel}, and you are level ${level}`);
    }
    const spent = spendMtx(tracker, total);
    // The items held before, except a lent copy of what the offer gives, which becomes the player's own (grantCosmetic).
    const given = new Set([offer.templateId, ...(offer.itemGrants ?? []).map(({ templateId }) => templateId)].map((id) => id.toLowerCase()));
    const before = new Set(Object.entries(session.profile("athena").profile.items)
      .filter(([, { templateId }]) => !(given.has(templateId.toLowerCase()) && lent(templateId))).map(([itemId]) => itemId));
    // A bundle's first item may be owned already (store/itemshop.js offerOwned).
    const item = owns(offer.templateId) ? null : grantCosmetic(session, offer.templateId);
    // An outfit sold with its back bling (store/itemshop.js backBlingOf) gives that too, unless it is owned.
    const extras = (offer.itemGrants ?? []).slice(1).filter(({ templateId }) => !ownsCosmetic(session, templateId) || lent(templateId))
      .map(({ templateId }) => grantCosmetic(session, templateId)).filter(Boolean);
    const loot = [item, ...extras].filter(Boolean).map(lootEntry);
    // Every locker item the purchase added (an outfit's split-off back bling too).
    const added = Object.entries(session.profile("athena").profile.items).filter(([itemId]) => !before.has(itemId))
      .map(([itemId, held]) => lootEntry({ profileId: "athena", itemId, templateId: held.templateId, quantity: held.quantity ?? 1 }));
    notifications.push({ type: "CatalogPurchase", primary: true, lootResult: { items: loot.length ? loot : added } });
    // The build whose shop sold them is noted (profiles/origins.js, Core-Backend #335): a Skull Trooper bought on a Season 1
    // build is an original owner's.
    noteShopPurchase(session.profile("athena").profile, added.map(({ itemType }) => itemType));
    session.profile("athena").noted = true;
    // Support-A-Creator (Core-Backend #349, store/creatorpayouts.js): the creator whose code the player supports is paid
    // the panel's share of the V-Bucks spent, unless it is the player's own code. Not the Season Shop's (1.8.2).
    const payout = offer.seasonLevel ? null : payCreator({ session, sessionFor, payouts: context?.creatorPayouts, offerId, spent: total });
    // From 3.6 the item shop's cosmetics can be returned (store/refunds.js): the purchase is recorded with those items and
    // the V-Bucks it took. The Season Shop's (1.8.2) and free ones aren't.
    if (hasRefunds() && !offer.seasonLevel && offer.price > 0) recordPurchase(tracker, { offerId, lootResult: added.length ? added : loot, totalMtxPaid: total, spent, creatorPayout: payout });
    return;
  }
  // An Event Store offer (store/eventstore.js) sells as many as its limit, counted in the account's tracker.
  if (offer.eventLimit) {
    const bought = eventPurchases(tracker.profile, offer);
    if (bought + purchaseQuantity > offer.eventLimit) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
        `${offerId} sells ${offer.eventLimit} and you have bought ${bought}`);
    }
  }
  // A daily limit (5.10's Upgrade Llamas, store/dailylimit.js) sells that many a day, counted per account from 00:00 UTC.
  const dailyLimit = dailyLimitOf(offer);
  if (dailyLimit > 0) {
    const today = dailyPurchases(tracker.profile, offer);
    if (today + purchaseQuantity > dailyLimit) {
      throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
        `${offerId} sells ${dailyLimit} a day and you have bought ${today} today`);
    }
  }
  // An X-Ray llama (store/preroll.js) is bought one at a time, as the roll its tile shows.
  if (offer.preroll && purchaseQuantity !== 1) throw new McpError("errors.com.epicgames.common.invalid_parameter", `X-Ray llamas are bought one at a time`);
  if (offer.preroll && !currentPreroll(tracker, offerId)) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.catalog_out_of_date", `${offerId} has no X-Ray roll; populate the prerolled offers first`);
  }
  if (offer.currencyType === "GameItem") spendItem(tracker, offer.currencySubType, total);
  else spendMtx(tracker, total);
  if (offer.eventLimit) recordEventPurchase(tracker, offer, purchaseQuantity);
  if (dailyLimit > 0) recordDailyPurchase(tracker, offer, purchaseQuantity);
  // An offer of several (1.10's ten Upgrade Llamas, store/catalog.js) grants its quantity for each one bought.
  const count = purchaseQuantity * (offer.quantity ?? 1);
  // An X-Ray llama gives the items its tile showed, not a card pack: for a "Preroll" offer the client shows lootResult as
  // the llama's rewards and never sends OpenCardPack (FortStorefront's purchase handler, 8.20 0x32D8310, 7.40 0x31C8F50).
  const items = offer.preroll ? grantPackContents(session, offer.templateId, takePreroll(tracker, offer)).map(lootEntry)
    : grant(session, offer.templateId, count, { packSource: "Store" }).map(lootEntry);
  if (offer.templateId.toLowerCase().startsWith("cardpack:")) itemEvent(session, ["PurchaseCardPack"], offer.templateId, count);
  const tickets = upgradeLlamaTickets(offer, count);
  if (tickets) items.push(...grant(session, stormTickets, tickets).map(lootEntry));
  const firecrackers = upgradeLlamaFirecrackers(offer, count);
  if (firecrackers) items.push(...grant(session, firecrackerTickets, firecrackers).map(lootEntry));
  const blockbuster = upgradeLlamaBlockbusterTickets(offer, count);
  if (blockbuster) items.push(...grant(session, blockbusterTickets, blockbuster).map(lootEntry));
  notifications.push({ type: "CatalogPurchase", primary: true, lootResult: { items } });
}
