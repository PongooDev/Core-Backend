import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";

// Fortnite Crew's membership as 15.00 (CL-14835335), the first build with Crew, reads it (CoreV2 #1245): common_core's stat "subscriptions", a list
// of FortActiveSubscription (0x29D7220). The client's state (0x29D7490) is Active for one that renews, Canceled for one that doesn't and is still
// listed, Inactive for none: a month that ended is therefore left out of the view. Core takes no money and renews nothing, so a member is always Canceled:
// the Crew screen says when the membership ends (SubscriptionManagementScreen's OnScreenStateSet). The reward dates and labels are the client's own
// reckoning (0x29DC970). mustRefreshAuthBy is for a store that signs its receipts: without one it is never asked for.
export const crewBuild = 14835335;
export const subscriptionsStat = "subscriptions";
export const hasCrew = (build = currentBuild()) => Number(build) >= crewBuild;

// The date the Crew screen shows, for a membership that ends too, is nextRenewalRewardDate (UFortSubscriptionScreenBase::GetSubscriptionNextBillingDateAsText
// 0x5E95480 reads the struct's +0x8), not subscriptionEndDate: without it "1 January 1". A record from before it was kept gets its end's here.
// The date below the screen's "1,000 V-BUCKS" is lastRenewalRewardDate (USubscriptionDetailsWidget's, 0x5EAC8E9 reads the struct's +0x10): the day the running
// month's V-Bucks came, a month before the next ones.
export const activeSubscriptions = (subscriptions, now = new Date()) => (Array.isArray(subscriptions) ? subscriptions : [])
  .filter(({ subscriptionEndDate }) => Date.parse(subscriptionEndDate) > now.getTime())
  .map((subscription) => ({
    nextRenewalRewardDate: subscription.subscriptionEndDate,
    lastRenewalRewardDate: monthsFrom(new Date(subscription.subscriptionEndDate), -1).toISOString(),
    ...subscription
  }));
export const isCrewMember = (profile0, now = new Date()) => activeSubscriptions(profile0?.stats?.attributes?.[subscriptionsStat], now).length > 0;

// So many months from a date, on the same day (31 January's month ends on the last of February).
function monthsFrom(date, months) {
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + months);
  if (end.getUTCDate() !== date.getUTCDate()) end.setUTCDate(0);
  return end;
}

export function startCrewMembership(session, now = new Date()) {
  const end = monthsFrom(now, 1).toISOString();
  session.profile("profile0").setStat(subscriptionsStat, [{
    uniqueSubscriptionId: crypto.randomUUID().replaceAll("-", ""),
    appStore: "EpicPurchasingService",
    willAutoRenew: false,
    isRetryingRenewal: false,
    subscriptionEndDate: end,
    nextRenewalRewardDate: end,
    lastRenewalRewardDate: now.toISOString(),
    lastStatusRefresh: now.toISOString()
  }]);
}
