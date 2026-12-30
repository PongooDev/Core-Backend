import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";

// Fortnite Crew's membership as 15.00 (CL-14835335), the first build with Crew, reads it (CoreV2 #1245): common_core's stat "subscriptions", a list
// of FortActiveSubscription (0x29D7220). The client's state (0x29D7490) is Active for one that renews, Canceled for one that doesn't and is still
// listed, Inactive for none: a month that ended is therefore left out of the view. As Epic's, a membership renews every month until the player cancels it
// (free here), and a member gets each new Crew Pack (store/currency.js giveCrewPack). The Crew screen (SubscriptionManagementScreen's OnScreenStateSet) has
// Rejoin for Canceled alone (Core-Backend #609). The reward dates and labels are the client's own
// reckoning (0x29DC970). mustRefreshAuthBy is for a store that signs its receipts: without one it is never asked for.
export const crewBuild = 14835335;
export const subscriptionsStat = "subscriptions";
export const hasCrew = (build = currentBuild()) => Number(build) >= crewBuild;

// The date the Crew screen shows, for a membership that ends too, is nextRenewalRewardDate (UFortSubscriptionScreenBase::GetSubscriptionNextBillingDateAsText
// 0x5E95480 reads the struct's +0x8), not subscriptionEndDate: without it "1 January 1". A record from before it was kept gets its end's here.
// The date below the screen's "1,000 V-BUCKS" is lastRenewalRewardDate (USubscriptionDetailsWidget's, 0x5EAC8E9 reads the struct's +0x10): the day the running
// month's V-Bucks came, a month before the next ones.
// canceledAt is Core's own (never sent): the player cancelled. A record that doesn't renew without it is from before Core's memberships renewed: it does
// from now on if its month still runs, and stays ended if it is over.
export function currentSubscriptions(subscriptions, now = new Date()) {
  return (Array.isArray(subscriptions) ? subscriptions : []).map((kept) => {
    const subscription = {
      nextRenewalRewardDate: kept.subscriptionEndDate,
      lastRenewalRewardDate: monthsFrom(new Date(kept.subscriptionEndDate), -1).toISOString(),
      ...kept
    };
    if (kept.canceledAt) return subscription;
    const end = new Date(kept.subscriptionEndDate);
    if (end > now) return { ...subscription, willAutoRenew: true };
    if (!kept.willAutoRenew) return subscription;
    // Several months at once count from the same day, so that a short one among them does not move it.
    let months = 1;
    while (monthsFrom(end, months) <= now) months++;
    const next = monthsFrom(end, months).toISOString();
    return { ...subscription, subscriptionEndDate: next, nextRenewalRewardDate: next, lastRenewalRewardDate: monthsFrom(end, months - 1).toISOString() };
  }).filter(({ subscriptionEndDate }) => Date.parse(subscriptionEndDate) > now.getTime());
}
export const activeSubscriptions = (subscriptions, now = new Date()) => currentSubscriptions(subscriptions, now).map(({ canceledAt, ...subscription }) => subscription);
export const isCrewMember = (profile0, now = new Date()) => activeSubscriptions(profile0?.stats?.attributes?.[subscriptionsStat], now).length > 0;

// So many months from a date, on the same day (31 January's month ends on the last of February).
function monthsFrom(date, months) {
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + months);
  if (end.getUTCDate() !== date.getUTCDate()) end.setUTCDate(0);
  return end;
}

// Cancels a member's renewal (the membership then runs to its end) or takes it up again. False without a running membership.
export function setAutoRenew(session, willAutoRenew, now = new Date()) {
  const tracker = session.profile("profile0");
  const running = activeSubscriptions(tracker.profile?.stats?.attributes?.[subscriptionsStat], now);
  if (!running.length) return false;
  tracker.setStat(subscriptionsStat, running.map((subscription) => ({ ...subscription, willAutoRenew, ...(willAutoRenew ? {} : { canceledAt: now.toISOString() }) })));
  return true;
}

export function startCrewMembership(session, now = new Date()) {
  const end = monthsFrom(now, 1).toISOString();
  session.profile("profile0").setStat(subscriptionsStat, [{
    uniqueSubscriptionId: crypto.randomUUID().replaceAll("-", ""),
    appStore: "EpicPurchasingService",
    willAutoRenew: true,
    isRetryingRenewal: false,
    subscriptionEndDate: end,
    nextRenewalRewardDate: end,
    lastRenewalRewardDate: now.toISOString(),
    lastStatusRefresh: now.toISOString()
  }]);
}
