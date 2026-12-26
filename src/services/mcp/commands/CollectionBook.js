import { bookProfiles, claimBookLevel, claimPageRewards, researchItem, slotItem, unslotItem } from "../../../collectionbook/book.js";
import { McpError } from "../../../errors.js";
import { convertItem, upgradeItem, upgradeItemBulk } from "../../../profiles/upgrades.js";
import { conversionResult } from "./Upgrades.js";

// SlotItemInCollectionBook and ClaimCollectionBookRewards are profile0 commands (UFortMcpProfileAccount), 4.5's
// UnslotItemFromCollectionBook and ResearchItemFromCollectionBook campaign's (UFortMcpProfileCampaign, Core's view of
// profile0); the rest are sent to a book profile (UFortMcpProfileCollectionBook).
function bookProfile(profileId) {
  if (!bookProfiles().includes(profileId)) throw new McpError("errors.com.epicgames.modules.profiles.invalid_command", `${profileId} isn't a collection book`);
  return profileId;
}

export function slotItemInCollectionBook({ req, session, notifications }) {
  slotItem(session, req.body?.itemId, notifications);
}

export function claimCollectionBookRewards({ req, session, notifications }) {
  claimBookLevel(session, req.body?.requiredXp, req.body?.selectedRewardIndex ?? 0, notifications);
}

export function claimCollectionBookPageRewards({ req, session, profileId, notifications }) {
  bookProfile(profileId);
  claimPageRewards(session, req.body?.pageTemplateId, req.body?.sectionId, req.body?.selectedRewardIndex ?? 0, notifications);
}

// 12.21 adds desiredLevel, UpgradeItemBulk's for a slotted item (14.00 0x3044E90); -1 is one level, as without it.
export function upgradeSlottedItem({ req, session, profileId }) {
  const { targetItemId, desiredLevel } = req.body ?? {};
  if (desiredLevel > 0) upgradeItemBulk(session, targetItemId, desiredLevel, undefined, undefined, bookProfile(profileId));
  else upgradeItem(session, targetItemId, bookProfile(profileId));
}

export function convertSlottedItem({ req, session, profileId, notifications }) {
  const evolved = convertItem(session, req.body?.targetItemId, req.body?.conversionIndex ?? 0, bookProfile(profileId));
  notifications.push(conversionResult(evolved));
}

export function unslotItemFromCollectionBook({ req, session, notifications }) {
  unslotItem(session, req.body?.itemId, req.body?.templateId, notifications);
}

export function researchItemFromCollectionBook({ req, session, notifications }) {
  researchItem(session, req.body?.templateId, notifications);
}
