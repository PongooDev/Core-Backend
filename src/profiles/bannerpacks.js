import { rollContents } from "../cardpacks/contents.js";
import { usesCommonProfiles } from "./common.js";

// The Founders Banners packs (CardPack_Founders_Banners_T01 to _T05, the founder's quests' rewards) hold nothing but
// banners, which are common_core's from 3.5 (profiles/common.js). The llama store finds what an opened pack gave by
// itemGuid in the controller's campaign profile alone, whatever the loot's itemProfile says (4.1, CL-4053532: the
// OpenCardPack callback 0x29924A0 reads the controller's +0x23F0, which the profile cheat 0xF6E9A0 names "campaign",
// and finds the item with 0xE12540). That profile makes no banner items either (its item types, 0xE190B0; common_core's
// 0xE19680 have them). So the pack opened to "There was a problem reading your results from the server (unable to view
// items)", card_pack_load_failure. There the banners are given as the pack would be, as a quest's V-Bucks are, also
// common_core's; before 3.5 it stays a pack. 🟡 Core's: how Epic gave them then isn't recorded.
const isBannerPack = (templateId) => /^cardpack:cardpack_founders_banners_t\d\d$/i.test(String(templateId ?? ""));

export const givesBannersDirectly = (templateId, accountId) => isBannerPack(templateId) && usesCommonProfiles(accountId);

// The pack's banners, each given with grant (profiles/progress.js); those the account has already add nothing.
export const grantBannersOf = (session, templateId, options, grant) => rollContents(templateId)
  .flatMap((item) => grant(session, item.templateId, item.quantity, options));

// The packs an account holds from before, or from a build before 3.5.
const heldPacks = (profile) => Object.entries(profile.items).filter(([, item]) => givesBannersDirectly(item.templateId, profile.accountId));

export const bannerPacksNeedSetUp = (profile) => heldPacks(profile).length > 0;

export function setUpBannerPacks(session, grant) {
  const tracker = session.profile("profile0");
  for (const [itemId, { templateId }] of heldPacks(tracker.profile)) {
    grantBannersOf(session, templateId, {}, grant);
    tracker.removeItem(itemId);
  }
}
