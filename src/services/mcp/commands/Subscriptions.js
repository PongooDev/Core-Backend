import { activeSubscriptions, hasCrew, isCrewMember, subscriptionsStat } from "../../../store/crew.js";
import { McpError } from "../../../errors.js";

const requireCrew = (name) => {
  if (!hasCrew()) throw new McpError("errors.com.epicgames.fortnite.operation_not_found", `Unknown command ${name}`);
};

// ClaimSubscriptionRewards (UFortMcpProfileCommonCore's, 15.00): a member's client sends it at login (0x2A07A90) when the membership's status is older than
// FortSubscriptionInfo's RefreshStatusMinutes (120) or the season's Battle Pass isn't owned. Epic gave a renewed month's Crew Pack here; Core
// renews nothing and gave the pack with the purchase, so only the status is refreshed.
export function claimSubscriptionRewards({ session }) {
  requireCrew("ClaimSubscriptionRewards");
  const tracker = session.profile("profile0");
  if (!isCrewMember(tracker.profile)) return;
  const lastStatusRefresh = new Date().toISOString();
  tracker.setStat(subscriptionsStat, activeSubscriptions(tracker.profile.stats.attributes[subscriptionsStat]).map((subscription) => ({ ...subscription, lastStatusRefresh })));
}

// CancelOrResumeSubscription {uniqueSubscriptionId, willAutoRenew} (the Crew screen's Rejoin): Core's membership can't renew.
export function cancelOrResumeSubscription({ req }) {
  requireCrew("CancelOrResumeSubscription");
  if (req.body?.willAutoRenew !== false) {
    throw new McpError("errors.com.epicgames.modules.subscription.cannot_resume", "Fortnite Crew doesn't renew here");
  }
}
