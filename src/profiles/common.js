import { activeSubscriptions, hasCrew, subscriptionsStat } from "../store/crew.js";
import { currentBuild } from "../builds/context.js";
import { introGamePlayedStat, keepsIntroGamePlayed } from "../events/apollointro.js";
import { forcedIntroPlayedStat, keepsForcedIntroPlayed } from "../events/zerocrisis.js";
import { giftBoxUnlockAttribute, unlockedGiftBoxOf } from "./giftboxes.js";
import { isMtxCurrency } from "./items.js";

// 3.5 (3.5.1, CL-4000805, the first build after 3.3 that Core knows: there is no 3.4) splits profile0 three ways.
// Its UFortRegisteredPlayerInfo holds CommonPublicProfile, CommonCoreProfile, AccountProfile (UFortMcpProfileCampaign),
// MetadataProfile and AthenaProfile (SDK +0xD8 to +0x108), and the player controller's profile cheat knows "campaign",
// "athena", "common_core", "common_public" and "metadata" (3.5.1 0xED37B0); the exe has no "profile0" left. Its login
// asks for common_public and common_core first and gives up on either ("Failed to synchronize a profile ... Unknown
// profile common_public"):
// - common_core (UFortMcpProfileCommonCore): the account's own. The V-Bucks the lobby shows are its
//   (UFortMcpContext::GetLocalAccountInfo 0x1139380 -> 0xD9F710: MtxBalance from the controller's +0x2388, the
//   cheat's common_core slot), the store buys through it (PurchaseOffer 0xDB6CC0 sends PurchaseCatalogEntry from the
//   same profile), its gift boxes are its (FortGiftBoxItem's static_profile_type, 0xCE52F0) and RemoveGiftBox,
//   SetMtxPlatform, SetReceiveGiftsEnabled, IssueFriendCode and ClaimImportFriendsReward are its commands. Tokens say
//   their profile in their data (UFortTokenType ProfileType, EItemProfileType Common / Campaign / Athena; exported as
//   common_core / campaign / athena, 0xCF4550): of the ones Core grants, CampaignAccess, the founder's packs, the
//   founder's chat unlock and Battle Royale's access tokens are Common.
// - common_public (UFortMcpProfileCommonPublic): what other players see, read for every registered player, the party's
//   too (SynchronizeProfile 0xC86520 queries it always, common_core and campaign only for the local player): the
//   stats banner_icon, banner_color and homebase_name (0xD79800, the party banner's GetHomeBaseInfoForPlayer), set by
//   SetHomebaseBanner and SetHomebaseName, its commands.
// - campaign (UFortMcpProfileCampaign): Save the World's own, everything else profile0 held, with profile0's commands
//   but SetDefaultHeroSquad, SetHomebaseMeta and IncrementNamedCounterStat, which 3.5 dropped.
//
// Core keeps profile0 as the one saved profile and serves the three as views of it (profiles/session.js): a 3.3 account
// keeps its V-Bucks, banners and homebase on 3.5.1 with nothing to move, every build before 3.5 is served profile0 as
// it was, and the same account can go back and forth. Each view has its own revision (profile0's coreViews, never sent),
// counted from the changes that are its, so a client's copy of one is only replaced when that one changed.
const lastProfile0Build = 3942182;
// 3.6 (CL-4019403), the first build with self-service returns (store/refunds.js refundsBuild).
const refundsBuild = 4019403;

export const accountViews = ["campaign", "common_core", "common_public"];
export const isAccountView = (profileId) => accountViews.includes(profileId);

// The account's client's build, by the last of its own MCP requests: what the profile notifications of a change made
// outside a game's request (the admin panel, the V-Bucks pack purchase page) are named for.
const clientBuilds = new Map();
export const noteClientBuild = (accountId, build) => {
  if (/^\d+$/.test(String(build ?? ""))) clientBuilds.set(accountId, String(build));
};

const isChangelist = (build) => /^\d+$/.test(String(build ?? ""));

// Whether the requesting build (or, outside a game's request, the account's client's) has the split profiles.
export function usesCommonProfiles(accountId) {
  const build = isChangelist(currentBuild()) ? currentBuild() : clientBuilds.get(accountId);
  return isChangelist(build) && Number(build) > lastProfile0Build;
}

// The profile the client names for what Core keeps in profile0: profile0's own id before 3.5.
export const mtxProfileId = (accountId) => (usesCommonProfiles(accountId) ? "common_core" : "profile0");

// Items of profile0 that are common_core's, by template type (and, for tokens, their ProfileType). The Event Store's
// purchase trackers (EventPurchaseTracker, EFortItemType 69) are too: UFortMcpProfileCommonCore's item types (4.1
// sub_E19680, in its vtable UFortMcpProfileCommonCore_VFT) are CodeToken, Currency, EventPurchaseTracker, the banners,
// Token and GiftBox, and the offer's "N left" (4.1 sub_DFC7D0, bound by that profile, sub_E31590; 4.0's is bound the
// same way) looks the PurchaseLimitingEventId's tracker up among that profile's type-69 items. In campaign the client
// found none, so every limited offer read as sold out (Core-Backend #274).
// Gift box unlocks (profiles/giftboxes.js) are too: 10.40's gifting screen looks for them in common_core (Core-Backend #476).
const coreTypes = new Set(["homebasebannericon", "homebasebannercolor", "giftbox", "giftboxunlock", "codetoken", "eventpurchasetracker"]);
const coreTokens = new Set(["token:campaignaccess", "token:founderspack_1", "token:founderspack_2", "token:founderspack_3",
  "token:founderspack_4", "token:founderspack_5", "token:founderchatunlock", "token:athenaaccess_token",
  "token:athenacancreatecustomgames_token"]);

export function itemView(templateId) {
  const id = String(templateId ?? "").toLowerCase();
  const type = id.split(":")[0];
  if (id.startsWith("currency:mtx") || coreTypes.has(type) || coreTokens.has(id)) return "common_core";
  return "campaign";
}

// profile0's stats that are common_core's (the account's purchases, gifts and platform, and its ban notice:
// UFortMcpProfileCommonCore reads ban_status, commands/SetBansViewed.js). common_public's come from profile0's homebase
// stat {townName, bannerIconId, bannerColorId}, which campaign keeps too.
// 9.20's Undo stats (store/refunds.js) are common_core's too: the purchase screen reads undo_timeout and undo_cooldowns
// from AFortPlayerController's CommonCoreMcpProfile (0x19C8; 9.21 0xffff80085C7798A0 and 0xffff80085C77F110). Sent with
// campaign's, the screen found no window and hid Undo on its first one-second tick (Core-Backend #445).
// 11.00's intro_game_played (events/apollointro.js) is common_core's: UFortMcpProfileCommonCore's stats are where
// 0x7ff6f9ed9e90 reads it. 16.00's forced_intro_played (events/zerocrisis.js) too.
const coreStats = new Set(["current_mtx_platform", "in_app_purchases", "daily_purchases", "weekly_purchases", "monthly_purchases",
  "mtx_purchase_history", "mtx_affiliate", "mtx_affiliate_set_time", "gift_history", "allowed_to_receive_gifts", "allowed_to_send_gifts",
  "import_friends_claimed", "mfa_enabled", "ban_status", subscriptionsStat, "undo_timeout", "undo_cooldowns", introGamePlayedStat, forcedIntroPlayedStat]);

export const statView = (name) => (coreStats.has(name) ? "common_core" : "campaign");

const publicStats = (homebase = {}) => ({
  banner_icon: homebase.bannerIconId ?? "",
  banner_color: homebase.bannerColorId ?? "",
  homebase_name: homebase.townName ?? ""
});

// 3.5 counts V-Bucks by wallet, not by "Epic". UFortMcpProfile::GetMtxBalance (3.5.1 0xDA0590, the profiles' vtable
// +0x240) sums the Currency:Mtx* items (0xD845F0, the templates at 0x4535BF0) whose platform attribute (EFortMtxPlatform
// by name, 0xDA9E50) is spendable (0xDFA5E0, on UFortMtxWallets' default object): Shared always, the account's own
// wallet (EpicPC, or EpicPCKorea for an MCP account whose country is KR, 0xDF9A70), and the platforms the config's
// SharedWallets lists for that wallet; it logs the rest as "not-spendable MTX" and leaves them out. current_mtx_platform
// plays no part. Core tags its V-Bucks "Epic", what the builds before 3.5 count (profiles/items.js), so common_core
// shows them as Shared, which 3.5 counts whatever the wallet and the config: profile0 keeps them as they are for every
// other build, once each.
const mtxWallet = "Shared";
const walletItem = (item) => (isMtxCurrency(item.templateId) ? { ...item, attributes: { ...item.attributes, platform: mtxWallet } } : item);
// A gift box unlock 24d8ade gave without its unlocked_gift_box names its wrap in the view (Core-Backend #476).
const unlockItem = (item) => (unlockedGiftBoxOf(item.templateId) && !item.attributes?.[giftBoxUnlockAttribute]
  ? { ...item, attributes: { ...item.attributes, [giftBoxUnlockAttribute]: unlockedGiftBoxOf(item.templateId) } } : item);

// One view's part of profile0 as fullProfile gives it: {version, wipeNumber, stats, items}.
export function viewProfile({ version, wipeNumber, stats, items }, viewId) {
  if (viewId === "common_public") return { version, wipeNumber, stats: { attributes: publicStats(stats.attributes.homebase) }, items: {} };
  const attributes = Object.fromEntries(Object.entries(stats.attributes).filter(([name]) => statView(name) === viewId));
  // With the admin panel's Chapter 2 intro on every launch, no account has seen it (events/apollointro.js).
  if (!keepsIntroGamePlayed()) delete attributes[introGamePlayedStat];
  // The same for the Zero Crisis Finale (events/zerocrisis.js).
  if (!keepsForcedIntroPlayed()) delete attributes[forcedIntroPlayedStat];
  // Fortnite Crew's membership (store/crew.js), for a build that has Crew, while it lasts.
  if (attributes[subscriptionsStat]) {
    if (hasCrew()) attributes[subscriptionsStat] = activeSubscriptions(attributes[subscriptionsStat]);
    else delete attributes[subscriptionsStat];
  }
  // 3.6's purchase history (store/refunds.js) reads mtx_purchase_history's refundCredits as the returns left: an account
  // that has bought nothing since has its three.
  if (viewId === "common_core" && !attributes.mtx_purchase_history && Number(currentBuild()) >= refundsBuild) {
    attributes.mtx_purchase_history = { purchases: [], refundCredits: 3, refundsUsed: 0 };
  }
  const viewItems = Object.fromEntries(Object.entries(items).filter(([, item]) => itemView(item.templateId) === viewId)
    .map(([itemId, item]) => [itemId, unlockItem(walletItem(item))]));
  return { version, wipeNumber, stats: { attributes }, items: viewItems };
}

// A change of a V-Bucks item as common_core shows it (above).
function walletChange(change, templateId) {
  if (!isMtxCurrency(String(templateId ?? ""))) return change;
  if (change.changeType === "itemAdded") return { ...change, item: walletItem(change.item) };
  if (change.changeType === "itemAttrChanged" && change.attributeName === "platform") return { ...change, attributeValue: mtxWallet };
  return change;
}

// One view's part of profile0's changes (templateOf: the item a change is about). A change of the homebase stat is
// common_public's three stats as they are now.
export function viewChanges(changes, viewId, profile, templateOf) {
  const out = [];
  for (const change of changes) {
    if (change.changeType === "statModified") {
      if (viewId === "common_public") {
        if (change.name !== "homebase" || out.length) continue;
        for (const [name, value] of Object.entries(publicStats(profile.stats.attributes.homebase))) out.push({ changeType: "statModified", name, value });
      } else if (statView(change.name) === viewId) out.push(change);
    } else if (viewId !== "common_public" && itemView(templateOf(change)) === viewId) out.push(walletChange(change, templateOf(change)));
  }
  return out;
}

// A view's revision: profile0's coreViews, or profile0's own until the view first changes.
export const viewRevision = (profile, viewId) => profile.coreViews?.[viewId] ?? { rvn: profile.rvn, commandRevision: profile.commandRevision };

// Loot as the client is told it ({itemType, itemGuid, itemProfile, quantity}): an item in profile0 is in its view.
export function wireItemProfile(profileId, templateId, accountId) {
  return profileId === "profile0" && usesCommonProfiles(accountId) ? itemView(templateId) : profileId;
}
