import { currentSubscriptions, hasCrew, isCrewMember, setAutoRenew, subscriptionsStat } from "../../../store/crew.js";
import { giveCrewPack } from "../../../store/currency.js";
import { McpError } from "../../../errors.js";

const requireCrew = (name) => {
  if (!hasCrew()) throw new McpError("errors.com.epicgames.fortnite.operation_not_found", `Unknown command ${name}`);
};

// ClaimSubscriptionRewards (UFortMcpProfileCommonCore's, 15.00): a member's client sends it at login (0x2A07A90) when the membership's status is older than
// FortSubscriptionInfo's RefreshStatusMinutes (120) or the season's Battle Pass isn't owned. Epic gave a new month's Crew Pack here. The
// client doesn't send it for a status younger than that, so ClientQuestLogin gives it too.
export function claimSubscriptionRewards({ session, context }) {
  requireCrew("ClaimSubscriptionRewards");
  const tracker = session.profile("profile0");
  if (!isCrewMember(tracker.profile)) return;
  const lastStatusRefresh = new Date().toISOString();
  tracker.setStat(subscriptionsStat, currentSubscriptions(tracker.profile.stats.attributes[subscriptionsStat]).map((subscription) => ({ ...subscription, lastStatusRefresh })));
  giveCrewPack(session, context?.settings?.get?.());
}

// CancelOrResumeSubscription {uniqueSubscriptionId, willAutoRenew} (the Crew screen's Cancel and Rejoin; 15.21's SubscriptionCancellationInfoModal has its
// Cancel button when bCanCancelDirectly): a cancelled membership runs to its end.
export function cancelOrResumeSubscription({ req, session }) {
  requireCrew("CancelOrResumeSubscription");
  const { uniqueSubscriptionId, willAutoRenew } = req.body ?? {};
  if (typeof willAutoRenew !== "boolean") throw new McpError("errors.com.epicgames.common.invalid_parameter", "willAutoRenew must be true or false");
  const running = currentSubscriptions(session.profile("profile0").profile.stats.attributes[subscriptionsStat]);
  if (!running.some((subscription) => subscription.uniqueSubscriptionId === uniqueSubscriptionId)) {
    throw new McpError("errors.com.epicgames.modules.subscription.not_found", "This account has no such Fortnite Crew membership");
  }
  setAutoRenew(session, willAutoRenew);
}
