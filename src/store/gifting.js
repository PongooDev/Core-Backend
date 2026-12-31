import crypto from "node:crypto";
import { currentBuild, inBuild, onTheServer } from "../builds/context.js";
import { battleRoyaleBuilds, versionOf } from "../builds/detect.js";
import { McpError } from "../errors.js";
import { log } from "../log.js";
import { grantCosmetic, ownsCosmetic, seasonRewardFunctions } from "../profiles/athena.js";
import { lootEntry, spendMtx } from "../profiles/items.js";
import { battlePassOffers } from "../battlepass/season2.js";
import { athenaSeason } from "../gamedata/athena.js";
import { getItem } from "../gamedata/items.js";
import { noteShopPurchase } from "../profiles/origins.js";
import { giftBoxProfile, giftBoxUnlockAttribute, giftBoxUnlockItem, unlockedGiftBoxOf } from "../profiles/giftboxes.js";
import { buyBattlePass, profileSeason, seasonNumber } from "../profiles/seasons.js";
import { hasSeasonHistory, offerPriceFor, seasonMoment, seasonOfBuild } from "./itemshop.js";

// Item shop gifting, Epic's of 6.31 (CL-4573279; 830f4e5's sweep of 6.31's requests found the client's GiftCatalogEntry
// unanswered).
//
// When: Epic opened gifting to players with the 6.31 update, on 27 November 2018, for a week ("Gifting is coming to
// Battle Royale", fortnite.com news): an item in the shop could be bought for a friend of 48 hours or more, three gifts in
// 24 hours, not on iOS. The 6.31 client has every piece already, off as it ships: UFortRuntimeOptions' constructor
// (0x14783B0) sets bDisableGifting (+0x13D) and bCanGiftYourself (+0x141), GiftLimitAmount (+0x144) 3 and
// DaysOfFriendshipBeforeCanGift (+0x148) 2, and Epic's hotfix (DefaultRuntimeOptions.ini) turned it on. 5.0 to 6.30 have
// the same client code (UFortMcpContext::PurchaseOfferAsGift, the gifting screen) but no player ever had it there, so
// only 6.31 and later are offered it.
//
// The client (6.31):
// - An offer is giftable when its catalog entry's giftInfo.bIsEnabled (FCatalogGiftInfo {bIsEnabled,
//   forcedGiftBoxTemplateId, purchaseRequirements}, FCatalogOffer +0x1F8) is set: UFortMcpContext::CanGiftOffer
//   (0x1163EE0) answers CannotGiftItem without it, AccountNotEligible without common_core's allowed_to_send_gifts,
//   MFANotEnabled without its mfa_enabled (Core's accounts always have it: profiles/defaults.js), then compares the
//   receivers' count times the price with the V-Bucks held (0x1164270).
// - The gift limit: the screen's "{0} daily gifts remaining" counts common_core's gift_history.gifts whose date is in the
//   last 24 hours against GiftLimitAmount (0x11B1C00, FGiftHistory). 14.20 (CL-14354056, image base 0xFFFF80092AE50000) does
//   the same (0xFFFF80092D7682D0, UFortRuntimeOptions +0x2F0); no value of it means "no limit", 0 is no gifts.
// - The request: GiftCatalogEntry (0x984F00) with FCatalogPurchaseInfoGift {offerId, currency, currencySubType,
//   expectedTotalPrice, gameContext, receiverAccountIds, giftWrapTemplateId, personalMessage}.
// - The answer (OnGiftComplete, 0x982BC0): a profile update is success, "All gifts were delivered successfully."
//   errors.com.epicgames.modules.gamesubcatalog.gift_recipient_not_eligible reads messageVars[0], the receivers turned
//   down, and messageVars[1], one error code each (split at spaces, commas and brackets, 0x983970); the screen
//   (0x300C890) words each: gift_recipient_is_not_eligible_friend (errors.com.epicgames.fortnite. up to 9.41, from Season X
//   errors.com.epicgames.modules.gamesubcatalog., 15.10 0x5BE4B00) "has not been your friend for long enough", receiver_will_not_accept_gifts (errors.com.epicgames.modules.gamesubcatalog.) "has opted-out",
//   purchase_not_allowed (the same module) "already owns this item", gift_recipient_has_reached_limit and
//   gift_recipient_on_different_platform (errors.com.epicgames.fortnite.); any other refusal is "An unexpected error
//   occurred ... you were not charged."
// - The receiver: the sender's own client tells each receiver over XMPP (com.epicgames.gift.received, 0x4FB280, unless
//   bDisableGiftXMPPMessageSend), and the receiver's frontend (HandleGiftXmppReceived) refreshes common_core, where the
//   gift box is (FortGiftBoxItem's profile, profiles/giftboxes.js). Core's XMPP passes such messages on, and a receiver
//   subscribed to its STOMP profile topic hears of the box from this backend too (services/mcp/profile.js). The box is
//   FGiftBoxInfo {giftedOn, fromAccountId, lootList, params}; ItemReceivedFriendGiftHeader shows the sender's name and
//   params' usermessage (read by UFortGiftBoxItem, 0x1066A10). Its template is the wrap the sender picked
//   (GiftBox:GB_GiftWrap1 to 4, UserFree), or GiftBox:GB_Default.
//
// The backend's rules, as Epic's service had them: the receivers are the sender's friends of DaysOfFriendshipBeforeCanGift
// days (the admin panel's, 2 by default, Epic's), not the sender (but by giftingYourself, below); who turned gifts off (SetReceiveGiftsEnabled) or owns
// what the offer gives is turned down; the sender's gifts in 24 hours stay within GiftLimitAmount, 3, and 5 from 11.30
// (Update v11.30, 12 December 2019, raised the daily limit from 3 to 5), or within the admin panel's own (giftingDailyLimit). The item shop's
// cosmetics are giftable, as at Epic's launch (not the Season Shop or the llamas), and the Battle Pass by its own switch
// (below). A refusal charges nothing and gives nothing.
//
// The admin panel's switches (Core-Backend #386, 90sNath's list): item gifting (settings gifting, on by default, as
// before), Battle Pass gifting (giftingBattlePass, off by default, as before) and Original dates (giftingOriginalDates,
// off by default), and gifts to yourself (giftingYourself, off by default: PongooDev/Core-Backend#589). With Original dates on, each kind is allowed only on Epic's dates, on the season's replay clock
// (store/itemshop.js seasonMoment, as the LTMs' Original dates: events/ltms.js), and a switch that is off keeps its kind
// off whatever the dates say. Epic's dates (the issue's list, checked against the Fortnite Wiki's Gifting page, its
// History section):
// - Items: "Introduced Gifting as a limited-time experimental feature" with Update v6.31 (27 November 2018), "December
//   4th 2018: Disabled Gifting"; "February 18th 2019: Enabled Gifting" (Update v7.40, Share the Love), and on from then
//   (the issue's "kept in the game afterwards"; 🟡 the wiki calls the February return "for a limited time" and gives no
//   end, so Core keeps it on from there). Each window is whole UTC days, its end the day it went off.
// - The Battle Pass: "The Battle Pass can now be gifted" with Update v10.00 (Season X, 1 August 2019). 10.00 (CL-7704164,
//   Season X's first build) is the first Core supports there: with Original dates on its Battle Pass is giftable on Season
//   X's replay, and on no earlier build. (Update v10.00's "Available on all platforms ... until August 15th" is left as the
//   wiki's open end.)
// 🟡 On 7.00 to 7.20 the February return is on Season 7's replay too, though Epic's clients by then were 7.40's: these
// builds have the same gifting code (UFortRuntimeOptions' bDisableGifting, the gifting screen), and the dates are what the
// issue asks to follow.
//
// The Battle Pass on these clients: 6.31's and 7.20's season tab has a Gift Battle Pass action (AthenaSeasonTab's
// Handle_GiftBattlePass, USeasonPassScreenBase::OnSetGiftability, the BattlePassGiftReceived screen; their SDKs), but
// Epic never turned it on then, so whether it shows from the pass offer's giftInfo alone isn't confirmed. The backend
// answers a GiftCatalogEntry for the pass offer (battlepass/season2.js, battlePass "pass"; not the bundle or tiers, which
// the wiki lists as never giftable, "Battle Pass Levels" and "Battle Pass Level bundles") while the switch allows it: the
// receiver is given the sender's season's pass (profiles/seasons.js buyBattlePass), and turned down as owning it if they
// have it.
export const giftingBuild = 4573279;
const fiveGiftsBuild = 10708866;
const seasonXBuild = 7658179;
// The gifts a player can send in 24 hours (Core-Backend #594): "epic", Epic's 3 or 5; a number; or "none", for which the
// client is told a number nobody reaches.
export const defaultGiftingDailyLimit = "epic";
export const maxGiftingDailyLimit = 1000;
const noGiftLimit = 9999;
export const giftingDailyLimitValue = (value) => (["epic", "none"].includes(value)
  || (Number.isInteger(value) && value >= 1 && value <= maxGiftingDailyLimit) ? value : undefined);
export function giftLimitOf(build = currentBuild(), settingsValue = settingsProvider()) {
  const limit = giftingDailyLimitValue(settingsValue?.giftingDailyLimit) ?? defaultGiftingDailyLimit;
  if (limit === "none") return noGiftLimit;
  return limit === "epic" ? (Number(build) >= fiveGiftsBuild ? 5 : 3) : limit;
}
export const defaultGiftingFriendDays = 2;
export const maxGiftingFriendDays = 30;
export const defaultGiftBox = "GiftBox:GB_Default";
const giftWraps = ["GiftBox:GB_GiftWrap1", "GiftBox:GB_GiftWrap2", "GiftBox:GB_GiftWrap3", "GiftBox:GB_GiftWrap4"];
// The gifter's reward for a Battle Pass gift (Core-Backend #476): the season's gift box unlock (profiles/giftboxes.js),
// GiftBoxUnlock:S10BattlePassGB on Season X, S11BattlePassGB on Chapter 2 Season 1, S12BattlePassGB on Chapter 2 Season 2 (12.00's paks), S13BattlePassGB on Chapter 2 Season 3 (13.00's paks), S14BattlePassGB on Chapter 2 Season 4 (14.00's paks), S15BattlePassGB on Chapter 2 Season 5 (15.00's paks), S16BattlePassGB on Chapter 2 Season 6 (16.00's paks), held in common_core (profile0 here),
// after which the sender may wrap gifts in its wrap. It comes with the Battle Pass gift token's offer (below), and with a
// gift of the pass offer itself.
const battlePassGifterUnlocks = { 10: "GiftBoxUnlock:s10battlepassgb", 11: "GiftBoxUnlock:s11battlepassgb", 12: "GiftBoxUnlock:s12battlepassgb", 13: "GiftBoxUnlock:s13battlepassgb",
  14: "GiftBoxUnlock:s14battlepassgb", 15: "GiftBoxUnlock:s15battlepassgb", 16: "GiftBoxUnlock:s16battlepassgb" };
const holdsTemplate = (tracker, templateId) => Object.values(tracker.profile.items)
  .some((item) => item.templateId.toLowerCase() === templateId.toLowerCase() && (item.quantity ?? 1) > 0);
// The wraps the sender may pick: the free four and each Battle Pass gift wrap they have unlocked.
const wrapsOf = (tracker) => [...giftWraps,
  ...Object.values(battlePassGifterUnlocks).filter((unlock) => holdsTemplate(tracker, unlock)).map(unlockedGiftBoxOf)];

// The season's gift box unlock for a sender (profile0's tracker) who hasn't got it: added, or given its unlocked_gift_box
// when 24d8ade gave it without one. Returns the loot it gave.
function giveGifterUnlock(tracker, accountId, season = seasonNumber()) {
  const unlock = battlePassGifterUnlocks[season];
  if (!unlock) return [];
  const held = Object.entries(tracker.profile.items).find(([, item]) => item.templateId.toLowerCase() === unlock.toLowerCase());
  if (held) {
    const [itemId, item] = held;
    if (!item.attributes?.[giftBoxUnlockAttribute]) tracker.setItemAttribute(itemId, giftBoxUnlockAttribute, unlockedGiftBoxOf(unlock));
    return [];
  }
  const itemId = crypto.randomUUID();
  tracker.addItem(itemId, giftBoxUnlockItem(unlock));
  log("Gifting", `${accountId} unlocked ${unlock} for gifting the Season ${season} Battle Pass`);
  return [{ profileId: giftBoxProfile, itemId, templateId: unlock, quantity: 1 }];
}

// The Battle Pass gift of the season tab (Core-Backend #475). An owner can't open the pass's purchase screen (the tab shows
// tiers to buy instead of Purchase); Epic's gift button for everyone was the tab's own. 10.40's (CL-9380822)
// USeasonPassScreenBase OnSetGiftability (0xffff800896642100) shows it, with a price, when
// BattlePassUtils::CanGiftBattlePass (0xffff800893bc2ff0) allows it:
// - not while UFortRuntimeOptions' bDisableGifting (+0x2B3) or bBattlePassGiftingEmergencyDisable (+0x2C4) is set;
// - the season storefront must hold an offer whose metaInfo SeasonGift is "true" and whose giftInfo is enabled (the gift
//   offer), else "Gift offer not found";
// - the "BPGifting" storefront's offer whose first item grant is Token:battlepassgift (the token offer) gives the price:
//   "FREE" for a holder of the token (athena's: FortTokenType BattlePassGift, ProfileType Athena), else the token offer's
//   own. Without that offer only a holder may gift; with it anyone may, unless bEnableBattlePassGiftingButton (+0x2C5) is
//   off and bEnableBattlePassGiftingButtonTokenOnly (+0x2C6) on (the constructor, 0xffff800894652ae0, sets +0x2C4 to
//   +0x2C7 to 0, 1, 1, 1).
// The button (HandleBattlePassGiftingRequest, 0xffff80089660cd50) opens the gifting screen on the gift offer with the
// token offer beside it. Sending (UFortGiftingScreen, 10.40 0xffff80089647c4b0, 12.00 0xffff8008935253c0): for each
// GameItem price (EStoreCurrencyType 2) of the gift offer that athena holds less of, the screen first buys the token offer
// with UFortMcpContext::PurchaseRealMoneyCatalogEntry (12.00 0xffff800890b28360, then HandleRequiredMtxPurchaseComplete):
// Epic sold the token for real money on its web store (the purchase flow's page). Without such a price, or without a token
// offer, it goes straight to the finalize screen (0xffff80089353fff0) and GiftCatalogEntry. A GiftBoxUnlock among the token
// offer's grants that common_core lacks shows the "new gift box" popup after the gift (bShowBPGiftBoxPopup +0x2C7,
// GiftBox:gb_newgiftbox). The token's own text: "granted if you've attempted to gift the Battle Pass to a friend, but they
// purchased it while you were in the middle of the gifting process. You may use this token to send the Battle Pass as a
// gift to another friend."
// 🟡 Core's choice (CoreV2 #1003): the web store can't sell here (d7bcd51's real-money token sent 12.00 to Epic's
// launcher-website-prod07 page, which never loads), so the gift offer is priced in V-Bucks, the pass's price, and the
// screen gifts it straight through GiftCatalogEntry; a sender who holds tokens spends one a receiver instead (giveCatalogGift).
// The token offer stays for the tab's button and its price (CanGiftBattlePass reads it), in V-Bucks too, and
// PurchaseCatalogEntry still sells it. The purchase screen (BattlePassDirectAcquisitionScreen's GenerateOfferWidget) shows
// only offers with a display asset, so neither is a tile there.
// 🟡 The offers' ids and texts are Core's (Epic's BRSeason10 and BPGifting catalogs aren't at hand). Both are offered while
// Battle Pass gifting is on, on a build whose data has the token (9.40 on).
export const battlePassGiftToken = "Token:battlepassgift";
export const battlePassGiftingStorefront = "BPGifting";
export function battlePassGiftOffers(build = currentBuild(), settingsValue = settingsProvider(), now = new Date()) {
  const season = athenaSeason();
  const pass = battlePassOffers().find((offer) => offer.battlePass === "pass" && !offer.freeToken);
  if (!season || !pass || !getItem(battlePassGiftToken) || !battlePassGiftingOn(build, settingsValue, now)) return [];
  const unlock = battlePassGifterUnlocks[season.seasonNumber];
  const number = season.seasonNumber;
  const texts = { title: pass.title, shortDescription: pass.shortDescription, description: pass.description, displayAssetPath: "",
    templateId: battlePassGiftToken };
  return [
    { ...texts, offerId: `core_br_season${number}_battlepass_gift`, devName: `BR.Season${number}.BattlePass.Gift.01`,
      storefront: season.storefront, seasonGift: true, currencyType: "MtxCurrency", currencySubType: "", price: pass.price, regularPrice: pass.regularPrice,
      metaInfo: { SeasonGift: "true" }, itemGrants: [] },
    { ...texts, offerId: `core_br_season${number}_battlepass_gifttoken`, devName: `BR.Season${number}.BattlePassGiftToken.01`,
      storefront: battlePassGiftingStorefront, battlePassGiftToken: true, currencyType: "MtxCurrency", currencySubType: "",
      price: pass.price, regularPrice: pass.regularPrice,
      itemGrants: [{ templateId: battlePassGiftToken, quantity: 1 }, ...(unlock ? [{ templateId: unlock, quantity: 1 }] : [])] }
  ];
}

// A purchase of the token offer (services/mcp/commands/PurchaseCatalogEntry.js): its V-Bucks from profile0, the token to
// athena and the season's gift box unlock to profile0. Returns the loot.
export function buyBattlePassGiftToken(session, offer, quantity = 1) {
  spendMtx(session.profile(giftBoxProfile), offer.price * quantity);
  const athena = session.profile("athena");
  const held = Object.entries(athena.profile.items).find(([, item]) => item.templateId.toLowerCase() === battlePassGiftToken.toLowerCase());
  const itemId = held?.[0] ?? crypto.randomUUID();
  if (held) athena.setQuantity(itemId, held[1].quantity + quantity);
  else athena.addItem(itemId, { templateId: battlePassGiftToken, attributes: {}, quantity });
  log("Gifting", `${session.accountId} bought ${quantity} ${battlePassGiftToken}`);
  return [{ profileId: "athena", itemId, templateId: battlePassGiftToken, quantity },
    ...giveGifterUnlock(session.profile(giftBoxProfile), session.accountId)];
}
const dayMs = 24 * 60 * 60 * 1000;
const maxMessageLength = 100;

export const notEligibleError = "errors.com.epicgames.modules.gamesubcatalog.gift_recipient_not_eligible";
export const receiverErrors = {
  // The clients of 9.41 (CL-7609292) and before hold only the first, those of 10.40 (CL-9380822) and after only the second (their
  // strings, 7.40 to 15.10). 🟡 10.00 to 10.31 weren't looked at: the change is taken to be Season X's.
  get notFriend() {
    return Number(currentBuild()) >= seasonXBuild ? "errors.com.epicgames.modules.gamesubcatalog.gift_recipient_is_not_eligible_friend"
      : "errors.com.epicgames.fortnite.gift_recipient_is_not_eligible_friend";
  },
  optedOut: "errors.com.epicgames.modules.gamesubcatalog.receiver_will_not_accept_gifts",
  owned: "errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed"
};

let settingsProvider = () => undefined;
export function configureGifting(provider) {
  settingsProvider = typeof provider === "function" ? provider : () => provider;
}

// The admin panel's days of friendship (0 to 30), or undefined for anything else.
export function giftingFriendDaysValue(value) {
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 && days <= maxGiftingFriendDays ? days : undefined;
}

export const giftingFriendDays = (settingsValue = settingsProvider()) =>
  giftingFriendDaysValue(settingsValue?.giftingFriendDays) ?? defaultGiftingFriendDays;

const utcDay = (date) => Date.parse(`${date}T00:00:00.000Z`);
// Epic's dates (above), [start, end) in ms UTC.
export const itemGiftingDates = [{ start: utcDay("2018-11-27"), end: utcDay("2018-12-04") }, { start: utcDay("2019-02-18"), end: Infinity }];
export const battlePassGiftingDates = [{ start: utcDay("2019-08-01"), end: Infinity }];
// 🟡 The first day of a season Core has no shop history of yet (none it supports), where the replay can't say the day.
const seasonFirstDays = { 8: utcDay("2019-02-28"), 9: utcDay("2019-05-09"), 10: utcDay("2019-08-01") };

// Gifts to yourself (off by default, as Epic had it): the client's bCanGiftYourself, whose gifting screen then lists the player
// among the friends (14.10, CL-14312695, 0x580D190 reads UFortRuntimeOptions +0x2DF), and the sender's own account as a receiver here.
export const giftingYourselfOn = (settingsValue = settingsProvider()) => settingsValue?.giftingYourself === true;

export const giftingOriginalDatesOn = (settingsValue = settingsProvider()) => settingsValue?.giftingOriginalDates === true;

// The moment of Epic's calendar the build's season replay stands at now (ms UTC).
export function giftingMoment(build = currentBuild(), now = new Date()) {
  const season = inBuild(String(build), seasonOfBuild);
  if (hasSeasonHistory(season)) return inBuild(String(build), () => seasonMoment(now, null, season)).getTime();
  return seasonFirstDays[season] ?? (season > 10 ? Infinity : -Infinity);
}
const inDates = (dates, moment) => dates.some(({ start, end }) => moment >= start && moment < end);

// Whether the build has gifting (it shipped it); whether the admin panel allows item gifting (on by default) and Battle
// Pass gifting (off by default) now, with Original dates the dates too; and whether either is (the hotfix's switch).
export const hasGifting = (build = currentBuild()) => Number(build) >= giftingBuild;
export const itemGiftingOn = (build = currentBuild(), settingsValue = settingsProvider(), now = new Date()) =>
  hasGifting(build) && settingsValue?.gifting !== false
  && (!giftingOriginalDatesOn(settingsValue) || inDates(itemGiftingDates, giftingMoment(build, now)));
export const battlePassGiftingOn = (build = currentBuild(), settingsValue = settingsProvider(), now = new Date()) =>
  hasGifting(build) && settingsValue?.giftingBattlePass === true
  && (!giftingOriginalDatesOn(settingsValue) || inDates(battlePassGiftingDates, giftingMoment(build, now)));
export const giftingOn = (build = currentBuild(), settingsValue = settingsProvider(), now = new Date()) =>
  itemGiftingOn(build, settingsValue, now) || battlePassGiftingOn(build, settingsValue, now);

// A catalog offer that can be gifted: the item shop's cosmetics, for V-Bucks, the custom shop's bundles among them (Epic's and
// the host's own, store/itemshop.js bundleOffer; Core-Backend #571), not a day's free item; and the Battle Pass itself.
// A bundle's giftInfo denies it on any of its items (giftInfoOf) and a receiver who has one is turned down (receiverRefusal),
// so the receiver's price is the whole bundle's: that is what a gift of it costs (giftPriceOf).
export const isGiftableOffer = (offer) => Boolean(offer?.athena) && !offer.seasonLevel && offer.currencyType === "MtxCurrency" && offer.price > 0;
// What one gift of the offer costs: its price; for a DynamicBundle the sum of every item's, the receiver owning none.
const giftPriceOf = (offer) => offer.price;
// The total a sender's client may quote for a gift of the offer to `count` friends. 12.41's PurchaseOfferAsGift (CL-12905909,
// 0x7FF7BF6D5660 from the image base 0x7FF7BD570000) sends ExpectedTotalPrice = count x the client's offer price (its catalog
// offer's +0x28C, read by the V-Bucks check 0x7FF7BF6B7590 too). 🟡 For a DynamicBundle that price may be the one the client
// shows the sender, less what the sender owns (store/itemshop.js offerPriceFor), so that quote is taken as well; the sender is
// still charged the receiver's price.
const giftQuotesOf = (offer, count, senderOwns) => new Set([giftPriceOf(offer) * count,
  ...(offer.dynamicBundle ? [offerPriceFor(offer, senderOwns) * count] : [])]);
// Not the pass at the season's free token's discount (battlepass/season2.js), which is the holder's own.
// The season tab's gift offer (battlePassGiftOffers) is the pass too.
export const isGiftableBattlePass = (offer) => (offer?.battlePass === "pass" && offer.currencyType === "MtxCurrency" && !offer.freeToken)
  || offer?.seasonGift === true;
// Whether the offer may be gifted now, by its kind's switch (and dates).
export const offerGiftingOn = (offer, build = currentBuild(), settingsValue = settingsProvider(), now = new Date()) =>
  (isGiftableOffer(offer) && itemGiftingOn(build, settingsValue, now))
  || (isGiftableBattlePass(offer) && battlePassGiftingOn(build, settingsValue, now));

const grantsOf = (offer) => offer.itemGrants ?? [{ templateId: offer.templateId, quantity: 1 }];

// The catalog entry's giftInfo (store/catalog.js offerJson): on for a giftable offer while gifting is on, with Epic's
// requirement that the receiver doesn't own what it gives. A build without gifting is sent none.
export function giftInfoOf(offer, build = currentBuild(), settingsValue = settingsProvider(), now = new Date()) {
  if (!hasGifting(build)) return undefined;
  const enabled = offerGiftingOn(offer, build, settingsValue, now);
  return {
    bIsEnabled: enabled,
    forcedGiftBoxTemplateId: "",
    // 🟡 The pass names no item to deny on (its ownership is a stat, book_purchased): the backend turns an owner down.
    purchaseRequirements: enabled && !isGiftableBattlePass(offer)
      ? grantsOf(offer).map(({ templateId }) => ({ requirementType: "DenyOnItemOwnership", requiredId: templateId, minQuantity: 1 }))
      : []
  };
}

// The FortRuntimeOptions lines of the hotfix (services/fortnite/cloudstorage.js) for a build with gifting: Epic's
// switch, its limits, and whether you can gift yourself; off again when the admin panel turns gifting off.
// With Original dates, the switch is as the dates stand when the client reads the hotfix (at login); the catalog's
// giftInfo and GiftCatalogEntry follow the dates as they move.
export function giftingRuntimeOptions(build, settingsValue = settingsProvider(), now = new Date()) {
  if (!hasGifting(build)) return [];
  if (!giftingOn(build, settingsValue, now)) return ["bDisableGifting=true"];
  return ["bDisableGifting=false", `bCanGiftYourself=${giftingYourselfOn(settingsValue)}`, `GiftLimitAmount=${giftLimitOf(build, settingsValue)}`,
    `DaysOfFriendshipBeforeCanGift=${giftingFriendDays(settingsValue)}`];
}

const historyOf = (tracker) => {
  const history = tracker.profile.stats.attributes.gift_history;
  return history && typeof history === "object" ? history : {};
};

// The sender's gifts in the 24 hours before now, as the client counts them.
export function giftsInLastDay(tracker, now = new Date()) {
  const gifts = Array.isArray(historyOf(tracker).gifts) ? historyOf(tracker).gifts : [];
  return gifts.filter((gift) => Date.parse(gift?.date) >= now.getTime() - dayMs).length;
}

// Why a receiver can't be sent the offer, as the error code the gifting screen words, or null.
function receiverRefusal({ senderId, receiverId, receiver, friends, offer, now, settingsValue }) {
  if (!receiver) return receiverErrors.notFriend;
  if (receiverId === senderId) {
    if (!giftingYourselfOn(settingsValue)) return receiverErrors.notFriend;
  } else {
    const friend = friends?.get?.(senderId, receiverId);
    if (friend?.status !== "ACCEPTED") return receiverErrors.notFriend;
    const friendDays = giftingFriendDays(settingsValue);
    const since = Date.parse(friend.created);
    if (friendDays > 0 && !(since <= now.getTime() - friendDays * dayMs)) return receiverErrors.notFriend;
  }
  if (receiver.profile(giftBoxProfile).profile.stats.attributes.allowed_to_receive_gifts === false) return receiverErrors.optedOut;
  if (isGiftableBattlePass(offer) ? ownsSeasonPass(receiver, seasonNumber())
    : grantsOf(offer).some(({ templateId }) => ownsCosmetic(receiver, templateId))) return receiverErrors.owned;
  return null;
}

// 9.40's (CL-7315705) gifting screen asks, for each friend picked, GET .../storefront/v2/gift/check_eligibility/recipient/
// <accountId>/offer/<offerId> (0x914E4040 from the image base 0xffff80088db90000, on the MCP service) before it moves on:
// its answer handler (0x914E4580) takes a success to the finalize screen (0x914FC940, the body unread), a 404 as "Not a
// Fortnite Player" ("This Epic friend does not have a Fortnite account"), any other 4xx as "Already owned" ("This friend
// already owns this item") and anything else as a request error. So the receiver is checked as a gift's (receiverRefusal):
// no account or no athena profile is a 404, a refusal its own error code with 400 (🟡 Epic's status codes beyond the
// screen's split aren't recorded), and a gift that may be sent the offer's price and grants, as Epic's service answered
// (🟡 the body's shape: {price, items}; the client reads none of it). null when gifting or the offer doesn't allow it.
export function giftEligibility({ senderId, receiverId, receiver, friends, offer, settingsValue = settingsProvider(), now = new Date() }) {
  if (!giftingOn(currentBuild(), settingsValue, now) || !offer || !(isGiftableOffer(offer) || isGiftableBattlePass(offer))
    || !offerGiftingOn(offer, currentBuild(), settingsValue, now)) return null;
  if (!receiver || !receiver.hasProfile("athena")) return { status: 404 };
  const code = onTheServer(() => receiverRefusal({ senderId, receiverId, receiver, friends, offer, now, settingsValue }));
  if (code) return { status: 400, code };
  return { status: 200, body: {
    price: { currencyType: offer.currencyType, currencySubType: offer.currencySubType ?? "", regularPrice: offer.price, finalPrice: offer.price,
      saleExpiration: "9999-12-31T23:59:59.999Z", basePrice: offer.price },
    items: grantsOf(offer).map(({ templateId, quantity = 1 }) => ({ itemType: templateId, itemGuid: templateId, itemProfile: "athena", itemQuantity: quantity }))
  } };
}

// Whether an account has a season's Battle Pass: in its athena profile's season, or in the season's record it keeps aside
// (profiles/seasons.js coreSeasons).
function ownsSeasonPass(session, season) {
  const { profile } = session.profile("athena");
  return (profileSeason(profile) === season ? profile.stats.attributes.book_purchased : profile.coreSeasons?.[season]?.book_purchased) === true;
}

// The sender's season's pass for a receiver: bought in their athena profile when it is in that season (with the tier
// rewards reached); else kept in that season's record, its rewards given once they play the season and earn (🟡 Core's
// choice: the profile holds one season at a time). Returns the loot the pass gave now.
function giveSeasonPass(receiver, season) {
  const { profile } = receiver.profile("athena");
  if (profileSeason(profile) === season) return buyBattlePass(receiver, seasonRewardFunctions());
  profile.coreSeasons ??= {};
  profile.coreSeasons[season] = { ...(profile.coreSeasons[season] ?? {}), book_purchased: true };
  return [];
}

// How much of an item athena holds.
const stacksOf = (athena, templateId) => Object.entries(athena.profile.items).filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
const heldOf = (athena, templateId) => stacksOf(athena, templateId).reduce((sum, [, item]) => sum + item.quantity, 0);

// A GameItem price (Battle Pass gift tokens), from athena's stacks of it.
function spendAthenaItem(athena, templateId, amount) {
  const stacks = stacksOf(athena, templateId);
  const held = heldOf(athena, templateId);
  if (held < amount) throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", `This costs ${amount} ${templateId} and you have ${held}`);
  let left = amount;
  for (const [itemId, item] of stacks) {
    if (!left) break;
    const used = Math.min(left, item.quantity);
    left -= used;
    if (item.quantity > used) athena.setQuantity(itemId, item.quantity - used);
    else athena.removeItem(itemId);
  }
}

// A GiftCatalogEntry (services/mcp/commands/GiftCatalogEntry.js) {offerId, currency, currencySubType, expectedTotalPrice, gameContext, receiverAccountIds,
// giftWrapTemplateId, personalMessage} (FCatalogPurchaseInfoGift): the sender pays the offer's price for each receiver,
// and each receiver gets the offer's cosmetics in their locker and a gift box of them in common_core.
export function giveCatalogGift({ req, session, sessionFor, context, offer, now = new Date() }) {
  const settingsValue = context?.settings?.get?.() ?? settingsProvider();
  if (!giftingOn(currentBuild(), settingsValue, now)) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", "Gifting is off");
  }
  const { offerId, currency, expectedTotalPrice, receiverAccountIds, giftWrapTemplateId, personalMessage } = req.body ?? {};
  if (!offer) throw new McpError("errors.com.epicgames.modules.gamesubcatalog.catalog_out_of_date", `Offer ${offerId} isn't in the store`);
  const pass = isGiftableBattlePass(offer);
  if (!isGiftableOffer(offer) && !pass) throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", `${offerId} can't be gifted`);
  if (!offerGiftingOn(offer, currentBuild(), settingsValue, now)) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed", pass ? "Battle Pass gifting is off" : "Item gifting is off");
  }
  if (currency !== undefined && currency !== offer.currencyType) {
    throw new McpError("errors.com.epicgames.common.invalid_parameter", `${offerId} is sold for V-Bucks`);
  }
  const receivers = [...new Set(Array.isArray(receiverAccountIds) ? receiverAccountIds.filter((id) => typeof id === "string" && id) : [])];
  if (!receivers.length) throw new McpError("errors.com.epicgames.common.invalid_parameter", "A gift needs a receiver");
  const tracker = session.profile(giftBoxProfile);
  const sent = giftsInLastDay(tracker, now);
  const limit = giftLimitOf(currentBuild(), settingsValue);
  if (sent + receivers.length > limit) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
      `You can send ${limit} gift${limit === 1 ? "" : "s"} in 24 hours and have sent ${sent}`);
  }
  const total = giftPriceOf(offer) * receivers.length;
  if (Number.isInteger(expectedTotalPrice) && !giftQuotesOf(offer, receivers.length, (templateId) => ownsCosmetic(session, templateId)).has(expectedTotalPrice)) {
    throw new McpError("errors.com.epicgames.modules.gamesubcatalog.price_mismatch", `The price is ${total}, not ${expectedTotalPrice}`);
  }

  const targets = receivers.map((receiverId) => ({ receiverId, receiver: sessionFor?.(receiverId) ?? null }));
  // The receivers' profiles are read and given to in the sender's build, which isn't theirs: they keep their season (and
  // Commander XP scale) until their own client asks (builds/context.js onTheServer).
  const refused = onTheServer(() => targets.map(({ receiverId, receiver }) => ({
    receiverId,
    code: receiverRefusal({ senderId: session.accountId, receiverId, receiver, friends: context?.friends, offer, now, settingsValue })
  }))).filter(({ code }) => code);
  if (refused.length) {
    log("Gifting", `${session.accountId}'s ${offerId} for ${refused.map(({ receiverId, code }) => `${receiverId} (${code.split(".").pop()})`).join(", ")} is turned down`);
    throw new McpError(notEligibleError, "One or more receivers can't be sent this gift",
      [`[${refused.map(({ receiverId }) => receiverId).join(", ")}]`, `[${refused.map(({ code }) => code).join(", ")}]`]);
  }

  // The season tab's gift: a sender's Battle Pass gift tokens first, one a receiver; else V-Bucks (battlePassGiftOffers).
  if (offer.seasonGift && heldOf(session.profile("athena"), battlePassGiftToken) >= receivers.length) {
    spendAthenaItem(session.profile("athena"), battlePassGiftToken, receivers.length);
  } else if (offer.currencyType === "GameItem") spendAthenaItem(session.profile("athena"), offer.currencySubType, total);
  else spendMtx(tracker, total);
  const wrap = wrapsOf(tracker).find((id) => id.toLowerCase() === String(giftWrapTemplateId ?? "").toLowerCase()) ?? defaultGiftBox;
  const message = String(personalMessage ?? "").slice(0, maxMessageLength);
  const date = now.toISOString();
  const season = seasonNumber();
  const build = currentBuild();
  for (const { receiverId, receiver } of targets) onTheServer(() => {
    const before = new Set(Object.keys(receiver.profile("athena").profile.items));
    const passLoot = pass ? giveSeasonPass(receiver, season) : [];
    if (!pass) {
      for (const { templateId } of grantsOf(offer)) {
        if (!ownsCosmetic(receiver, templateId)) grantCosmetic(receiver, templateId);
      }
    }
    const lootList = pass ? passLoot.map(lootEntry)
      : Object.entries(receiver.profile("athena").profile.items).filter(([itemId]) => !before.has(itemId))
        .map(([itemId, item]) => lootEntry({ profileId: "athena", itemId, templateId: item.templateId, quantity: item.quantity ?? 1 }));
    // Paid for, as the receiver's own purchase is (profiles/origins.js).
    if (!pass) noteShopPurchase(receiver.profile("athena").profile, lootList.map(({ itemType }) => itemType), build);
    const receiverTracker = receiver.profile(giftBoxProfile);
    receiverTracker.addItem(crypto.randomUUID(), {
      templateId: wrap,
      attributes: { fromAccountId: session.accountId, lootList, params: { userMessage: message }, giftedOn: date },
      quantity: 1
    });
    const theirs = historyOf(receiverTracker);
    receiverTracker.setStat("gift_history", { ...theirs, num_received: (theirs.num_received ?? 0) + 1,
      receivedFrom: { ...(theirs.receivedFrom ?? {}), [session.accountId]: date } });
    log("Gifting", `${session.accountId} gave ${receiverId} ${offerId} (${giftPriceOf(offer)} V-Bucks) in ${wrap}`);
  });
  if (pass) giveGifterUnlock(tracker, session.accountId, season);
  const mine = historyOf(tracker);
  const gifts = (Array.isArray(mine.gifts) ? mine.gifts : []).filter((gift) => Date.parse(gift?.date) >= now.getTime() - dayMs);
  tracker.setStat("gift_history", {
    ...mine,
    num_sent: (mine.num_sent ?? 0) + receivers.length,
    sentTo: { ...(mine.sentTo ?? {}), ...Object.fromEntries(receivers.map((id) => [id, date])) },
    gifts: [...gifts, ...receivers.map((toAccountId) => ({ date, offerId, toAccountId, giftWrap: wrap, personalMessage: message }))]
  });
}

// The admin panel's view of a season (admin/routes.js shop): its newest build with gifting, and whether items and the Battle
// Pass may be gifted there now (with Original dates, by the season replay's day), or null for a season without gifting.
export function giftingStateOf(season, settingsValue = settingsProvider(), now = new Date()) {
  const build = battleRoyaleBuilds.filter((changelist) => hasGifting(changelist) && inBuild(changelist, seasonOfBuild) === Number(season))
    .reduce((newest, changelist) => (newest && Number(newest) > Number(changelist) ? newest : changelist), null);
  if (!build) return null;
  const moment = giftingMoment(build, now);
  return { build, version: versionOf(build), items: itemGiftingOn(build, settingsValue, now), battlePass: battlePassGiftingOn(build, settingsValue, now),
    replayDay: Number.isFinite(moment) ? new Date(moment).toISOString().slice(0, 10) : null };
}
