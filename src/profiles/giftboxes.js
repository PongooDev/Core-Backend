import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { log } from "../log.js";
import { lootEntry } from "./items.js";

// Gift boxes (UFortGiftBoxItem, Core-Backend #202): 3.0's (CL-3901517) frontend shows a gift box profile0 gets as its
// ItemReceived screen (ItemReceived_Base). profile0, not athena (Core-Backend #212): on each inventory update the
// frontend (UI/Foundation/StateLayouts/FrontEnd, OnGiftNotifyReceived) asks UFortMcpContext::GetNextGiftBox
// (sub_CDD120), which looks only among the items of type GiftBox (sub_D2F340) of the account profile,
// UFortMcpProfileAccount (the player controller's +0x2280), the class that also holds the RemoveGiftBox command; a box in
// athena is never seen. The frontend then sends RemoveGiftBox {giftBoxItemId} for the box, to profile0, and shows the
// screen once that succeeds (OnGiftBoxRemoved bSuccess). From 3.5 the boxes are common_core's (FortGiftBoxItem's
// static_profile_type, 3.5.1 0xCE52F0), which Core serves from profile0 (profiles/common.js).
// The box's template (UFortGiftBoxItemDefinition) names the screen's header: GiftBox:GB_BattlePass's is
// ItemReceivedBattlePassHeader, "{Number} items have been unlocked!" over the box's items. 3.0's FortGiftBoxItem keeps
// {lootList: [{itemType, itemGuid, itemProfile, quantity}], fromAccountId, giftedOn, params} (sub_C547F0), and the screen
// shows lootList's items one card each. ItemReceived_Base's "Check if Battlepass upgrade" plays the "Battle Pass
// UPGRADED!" animation when lootList holds CID_080_Athena_Commando_M_Space, the Mission Specialist the pass's first tier
// gives, so a box with the pass's rewards is the purchase screen of Epic's Season 3.
// 2.5 (CL-3889387) and earlier have no such screen: 2.5's GB_BattlePass names no header and its paks have no
// ItemReceived widgets, 1.11 to 2.4.2 no gift boxes at all, so their purchases give none.
//
// The Battle Pass purchase's own box (Core-Backend #326): from Season 5 the purchase animation plays only for a
// GiftBox:GB_BattlePassPurchased. Its definition (5.21's and 6.00's paks) names a GiftBoxPreMessageWidget,
// BP_BattlePassUnlockAnim (a UFortItemReceivedPrePrompt whose Intro plays BattlePass_Buy_Cue), and once RemoveGiftBox
// succeeds UFortUIStateWidget_Frontend::HandleGiftBoxRemoved (6.00 CL-4395664 0x2FFB8A0, 5.21 0x2F12EE0) creates that
// widget and queues it ahead of the box; when its Intro ends it pushes ItemReceived_Base with the box, the list of what the
// purchase gave. GB_BattlePass names no such widget, so a purchase in one is the list alone, and ItemReceived_Base's own
// "Check if Battlepass upgrade" can't stand in: 5.21's and 6.00's still look for Season 4's tier 1,
// CID_115_Athena_Commando_M_CarbideBlue, which no later pass gives. So from 5.0 (CL-4204761) the pass, or the pass with 25
// tiers, comes in a GB_BattlePassPurchased; 3.0 to 4.5 keep GB_BattlePass, whose ItemReceived_Base animation their tier 1
// (the Mission Specialist, Carbide) plays. Tiers bought on their own stay a GB_BattlePass, the screen of the tiers reached.
const firstGiftBoxBuild = 3901517;
const firstPurchasedGiftBoxBuild = 4204761;
export const battlePassGiftBox = "GiftBox:gb_battlepass";
export const battlePassPurchasedGiftBox = "GiftBox:gb_battlepasspurchased";
export const giftBoxProfile = "profile0";
const typeOf = (templateId) => String(templateId).split(":")[0].toLowerCase();

export const showsGiftBoxes = () => Number(currentBuild()) >= firstGiftBoxBuild;

// The box a purchase of the Battle Pass itself (not tiers alone) comes in, on the request's build.
export const battlePassPurchaseGiftBox = () => (Number(currentBuild()) >= firstPurchasedGiftBoxBuild ? battlePassPurchasedGiftBox : battlePassGiftBox);

// The box a first win's victory umbrellas come in (Core-Backend #373), the lobby's "CONGRATULATIONS! You earned a Victory
// Royale!" screen over the umbrella: GiftBox:GB_VictoryRoyale (Items/GiftBoxes/GenericGiftboxes; 7.00's, CL-4629139:
// GiftBoxHeaderSubWidget ItemReceivedGenericRewardHeader, HeaderAssetString Header.Congratulations, BodyAssetString
// Reward.VictoryRoyale, RestrictToSubgame Athena). The season's own SeasonFirstWinRewards names no box (AthenaSeason7's
// GiftBoxToUse is None), so the box was the service's choice. 5.21 (CL-4288479) is the first build Core has whose files
// hold it (its, 5.30's to 7.20's object dumps list FortGiftBoxItemDefinition GB_VictoryRoyale; 5.10's, CL-4240749, and
// earlier don't), so earlier builds get no box and keep the end-of-match screen's FirstWin items alone.
const firstVictoryRoyaleGiftBoxBuild = 4288479;
export const victoryRoyaleGiftBox = "GiftBox:gb_victoryroyale";
export const showsVictoryRoyaleGiftBox = () => Number(currentBuild()) >= firstVictoryRoyaleGiftBoxBuild;

// The box a real-money pack's items come in (Core-Backend #549): the Item Shop's starter packs and bundles (the Wavebreaker
// Pack, the Darkfire Bundle, store/currency.js offers with cosmetics), whose purchase showed Epic's "ITEMS ACQUIRED" screen
// over what the pack gave. GiftBox:GB_RMTOffer (Items/GiftBoxes; 12.21's, CL-12353830: RestrictToSubgame Athena,
// DefaultHeaderText "ITEMS ACQUIRED", SubHeaderText "{userMessage}", DefaultBodyText "Thanks for playing Fortnite!",
// header ItemReceivedEpicMakeGoodHeader) is the Athena one of Epic's RMT offer boxes (GB_StwRMTOffer is Save the World's,
// GB_BR_BBRMTOffer the Battle Breakers tie-in's). Epic's service gave it when it fulfilled the purchase, the client's
// VerifyRealMoneyPurchase right after "Purchase Flow succeeded" (services/mcp/commands/VerifyRealMoneyPurchase.js).
// 🟡 Only 12.21's paks were read (its asset is in no earlier data Core has, and older paks' indexes are encrypted), so the
// box is given from 11.20 (CL-10297577), the first build whose Item Shop sells these packs in its own real-money section
// (EFortItemShopSection::RMTItemOffer, store/currency.js starterKitsStorefront); an earlier client could hold a box
// without its definition (templates.js: the client keeps a null definition), so it keeps the purchase without one.
const firstRmtOfferGiftBoxBuild = 10297577;
export const rmtOfferGiftBox = "GiftBox:GB_RMTOffer";
export const showsRmtOfferGiftBox = () => Number(currentBuild()) >= firstRmtOfferGiftBoxBuild;
// Fortnite Crew's own box (CoreV2 #1245; 15.00's Items/GiftBoxes/GB_Subscription_Purchased: header "Fortnite Crew", "Membership has its perks!",
// first shown over BP_SubscriptionWelcomeAnim), the build's only one for Crew. store/crew.js hasCrew gates it.
export const crewGiftBox = "GiftBox:GB_Subscription_Purchased";

// Epic's box for a one-time grant from Epic itself (Core-Backend #573, Season X's Pony Up for Ride the Pony's owners):
// GiftBox:GB_MakeGood (Items/GiftBoxes; in 10.00's paks, CL-7704164's file list; 26.20's: RestrictToSubgame Athena,
// DefaultHeaderText "Epic Games", ItemDisplayAsset T-EpicGames-Logo, header ItemReceivedEpicMakeGoodHeader). That header
// shows the text its AssetStrings map holds under the box's assetString param; the Pony Up screen Epic showed at Season X's
// launch (a recording's frame: the Epic Games logo and title, "A new item for your collection. Enjoy!", the emote's card,
// COLLECT AND CLOSE) is Reward.GenericGift3's text. 🟡 The map was read from 26.20's header (10.00's paks aren't installed).
export const makeGoodGiftBox = "GiftBox:GB_MakeGood";
export const newCollectionItemText = "Reward.GenericGift3";

// The boxes of a season's Battle Pass, which its admin reset takes back unopened (battlepass/reset.js).
export const isBattlePassGiftBox = (templateId) => [battlePassGiftBox, battlePassPurchasedGiftBox]
  .some((id) => id.toLowerCase() === String(templateId).toLowerCase());

// A gift box of loot (grants: {profileId, itemId, templateId, quantity}) in profile0, on a build that shows one. Returns
// its item id, or null.
//
// One screen for the tiers reached between two visits to the lobby (Core-Backend #268): a match's Battle Stars and season
// XP come in several reports and challenge completions, each settling the tiers it reached (profiles/seasons.js), and
// each made a box of its own, so two tiers in one match showed two screens, one after the other. A GB_BattlePass box the
// client hasn't taken yet (RemoveGiftBox takes it before its screen shows) takes the new loot instead, an item already in
// it gaining the quantity, so the lobby shows every tier reached since in one screen, as Epic's one box of a batch of
// tier-ups did. Other boxes (GB_BattlePassPromise) stay one each.
// params: the box's own (FortGiftBoxItem's params, strings by name), which a header reads with
// UFortGiftBoxItem::RetrieveItemDefintionFromParam (6.02 0xF95F50: the named param as a template id, to its item
// definition): GB_ChallengeComplete's HeaderTemplateId, the challenge bundle its reward is for (profiles/challenges.js).
// The boxes whose definition reuses one not yet opened (bReuseExistingBoxIfPossible): GB_BattlePass's batch above and
// GB_VariantTokenApplied (12.10, Core-Backend #516: the styles of one mission, or of two done in one match, in one screen).
const reusedGiftBoxes = [battlePassGiftBox.toLowerCase(), "giftbox:gb_varianttokenapplied"];
export function giveGiftBox(session, templateId, grants, params = {}) {
  if (!showsGiftBoxes() || !grants.length) return null;
  const tracker = session.profile(giftBoxProfile);
  const pending = reusedGiftBoxes.includes(templateId.toLowerCase())
    ? heldGiftBoxes(tracker.profile).find(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase()) : undefined;
  if (pending) {
    const [pendingId, box] = pending;
    const lootList = (box.attributes.lootList ?? []).map((loot) => ({ ...loot }));
    for (const loot of grants.map(lootEntry)) {
      const same = lootList.find((held) => held.itemGuid === loot.itemGuid && held.itemType === loot.itemType && held.itemProfile === loot.itemProfile);
      if (same) same.quantity = (same.quantity ?? 0) + (loot.quantity ?? 0);
      else lootList.push(loot);
    }
    tracker.setItemAttribute(pendingId, "lootList", lootList);
    log("Battle Royale", `${session.accountId}'s gift box ${templateId} takes ${grants.length} more items`);
    return pendingId;
  }
  const itemId = crypto.randomUUID();
  session.profile(giftBoxProfile).addItem(itemId, {
    templateId,
    attributes: { fromAccountId: "", lootList: grants.map(lootEntry), params: { ...params }, giftedOn: new Date().toISOString() },
    quantity: 1
  });
  log("Battle Royale", `${session.accountId} got the gift box ${templateId} (${grants.length} items)`);
  return itemId;
}

// Gift box unlocks (FortGiftBoxUnlockItemDefinition, EFortItemType::GiftBoxUnlock, Core-Backend #476): Season X's and
// Chapter 2 Season 1's Battle Pass gift wraps, Items/GiftBoxes/Unlocks/S10BattlePassGB (10.00 to 11.00) and
// S11BattlePassGB (11.00), whose UnlockedGiftBox is GB_S10_Gifter or GB_S11_Gifter; 12.00's S12BattlePassGB, GB_S12_Gifter; 13.00's S13BattlePassGB, GB_S13_Gifter; 14.00's S14BattlePassGB, GB_S14_Gifter. The item is common_core's (its
// definition's default attributes, 10.40 0xffff800894667990: static_profile_type "common_core") and names its wrap in the
// attribute unlocked_gift_box (the same function, the wrap's template id). 10.40's gifting screen (0xffff8008964a8fd0)
// lists the four wraps of its widget and, for each common_core item of type GiftBoxUnlock, the GiftBox its
// unlocked_gift_box names; an unlock without that attribute adds nothing.
export const giftBoxUnlockAttribute = "unlocked_gift_box";
export const giftBoxUnlocks = {
  "giftboxunlock:s10battlepassgb": "GiftBox:GB_S10_Gifter",
  "giftboxunlock:s11battlepassgb": "GiftBox:GB_S11_Gifter",
  "giftboxunlock:s12battlepassgb": "GiftBox:GB_S12_Gifter",
  "giftboxunlock:s13battlepassgb": "GiftBox:GB_S13_Gifter",
  "giftboxunlock:s14battlepassgb": "GiftBox:GB_S14_Gifter",
  "giftboxunlock:s15battlepassgb": "GiftBox:GB_S15_Gifter",
  "giftboxunlock:s16battlepassgb": "GiftBox:GB_S16_Gifter"
};
export const unlockedGiftBoxOf = (templateId) => giftBoxUnlocks[String(templateId).toLowerCase()];
// An unlock as common_core holds it.
export const giftBoxUnlockItem = (templateId) => ({ templateId, attributes: { [giftBoxUnlockAttribute]: unlockedGiftBoxOf(templateId) }, quantity: 1 });

// The gift boxes a profile holds, as [itemId, item].
export const heldGiftBoxes = (profile) => Object.entries(profile.items).filter(([, item]) => typeOf(item.templateId) === "giftbox");

// The boxes 16dbcd3 put in the athena profile, where 3.0 never shows them (Core-Backend #212), move to profile0 under
// their item ids, so the screen of a purchase made then still shows. An account without profile0 keeps them for now.
export function moveAthenaGiftBoxes(session) {
  if (!session.hasProfile(giftBoxProfile)) return;
  const athena = session.profile("athena");
  const account = session.profile(giftBoxProfile);
  for (const [itemId, item] of heldGiftBoxes(athena.profile)) {
    athena.removeItem(itemId);
    if (!account.profile.items[itemId]) account.addItem(itemId, item);
  }
}
