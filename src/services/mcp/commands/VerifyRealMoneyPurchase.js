import { seasonRewardFunctions } from "../../../profiles/athena.js";
import { settleStyleSchedules } from "../../../profiles/challenges.js";
import { crewGiftBox, giveGiftBox, rmtOfferGiftBox, showsRmtOfferGiftBox } from "../../../profiles/giftboxes.js";
import { hasCrew } from "../../../store/crew.js";
import { findRealMoneyOffer } from "../../../store/currency.js";

// The client's check of a real-money purchase's receipt (FMcpCatalogHelper, 3.1 0x7D0670: {appStore, appStoreId,
// receiptId, receiptInfo} for each receipt its purchase interface holds), after the purchase flow completed. The Store
// tab's V-Bucks packs (Core-Backend #223) were given when the player completed the purchase page
// (services/fortnite/purchase.js), which also sent the client the profile change. What is left is Epic's record of the
// receipt: "EPIC:<receiptId>" in profile0's in_app_purchases.receipts, for a receipt the receipts service holds for the
// account (store/receipts.js). From then on the client counts it as redeemed (Core-Backend #403).
// This is Epic's fulfillment, so a pack's items come in its gift box here (Core-Backend #549, profiles/giftboxes.js
// rmtOfferGiftBox): the frontend's next CheckForGifts finds it in common_core and shows "ITEMS ACQUIRED" over the
// receipt's grants. The receipt is recorded once, so a later login's RedeemOfflinePurchases gives no second box.
// A challenge pack's challenges come with its outfit here too (Core-Backend #564): Epic's servers gave an outfit's own schedule with
// the purchase (profiles/challenges.js styleSchedules: the Bassassin pack's BundleSchedule_Styles_AgentFishstick, Breakpoint's,
// P-1000's, Inferno's, the Fallen Love Ranger's), while Core gave it only at the athena quest login, so the challenges showed after a
// restart. Settled here, on the requesting build's data, athena changes, and this command's response brings athena along whole to a
// Battle Royale client that has it (services/mcp/profile.js mtxCatchUp), as the pack's cosmetics are brought (#294).
// Fortnite Crew's items come in Crew's own box (CoreV2 #1245), from the build that has it.
export function verifyRealMoneyPurchase({ req, session, context }) {
  const receiptId = String(req.body?.receiptId ?? "");
  const found = receiptId && context.receipts?.find(session.accountId, receiptId);
  if (!found) return;
  const tracker = session.profile("profile0");
  const current = tracker.profile.stats.attributes.in_app_purchases ?? {};
  const receipt = `EPIC:${receiptId}`;
  if ((current.receipts ?? []).includes(receipt)) return;
  tracker.setStat("in_app_purchases", { ...current, receipts: [...(current.receipts ?? []), receipt] });
  const loot = (found.granted ?? []).filter(({ itemId, profileId }) => itemId && profileId);
  const isCrew = Boolean(findRealMoneyOffer(String(found.appStoreId ?? "").split(".")[0])?.subscription);
  if (loot.length && isCrew && hasCrew()) giveGiftBox(session, crewGiftBox, loot);
  else if (loot.length && showsRmtOfferGiftBox()) giveGiftBox(session, rmtOfferGiftBox, loot, { userMessage: "" });
  if (loot.some(({ profileId }) => profileId === "athena")) settleStyleSchedules(session, seasonRewardFunctions());
}
