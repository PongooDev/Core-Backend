import { inBuild } from "../../builds/context.js";
import { crewSeasons, crewSetNow } from "../../store/crewsets.js";
import { seasonOfBuild } from "../../store/itemshop.js";

// The Fortnite Crew's page section, "subscription" (Epic's page of 12 December 2020, the Wayback Machine's capture), for the set the build's shop
// has now (store/crewsets.js). Core gives each set once per account and takes no money (store/currency.js crewPackOf), so the terms, the payment lines and the
// stores' cancellation steps of Epic's section are left out and the disclaimer says so.
// 15.21's AthenaSubscriptionInfo also has BlockedBenefitsNotice, left out: nobody's Crew is blocked here.
// 🟡 15.20's AthenaSubscriptionMonthlyRewards also has ItemShopTileViolatorText, ItemShopTileViolatorIntensity and CrewPackDateOverride. Epic's
// values for them weren't found, so they are left out, and the build has their defaults.
export function subscriptionFor(changelist, now = new Date()) {
  const set = changelist ? inBuild(String(changelist), () => crewSetNow(now)) : undefined;
  if (!set) return undefined;
  const { page } = set;
  const season = crewSeasons[inBuild(String(changelist), () => seasonOfBuild())];
  const vbucks = `${set.vbucks.toLocaleString("en-US")} V-Bucks`;
  return {
    _title: "Subscription",
    _noIndex: false,
    _activeDate: page.activeDate,
    lastModified: page.lastModified,
    _locale: "en-US",
    subscriptionDisclaimer: `Core takes no money for Fortnite Crew: you get ${set.name}'s Crew Pack, and each new month's while you are a member. Each comes once. The membership renews for free until you cancel it.`,
    purchaseSubscriptionDetails: {
      _type: "SubscriptionPurchaseDetails",
      battlepassRefund: set.battlePassRefund,
      battlepassTitle: "BATTLE PASS INCLUDED",
      battlepassDescription: "The current season's Battle Pass.",
      mtxTitle: vbucks.toUpperCase(),
      mtxDescription: `${vbucks}.`,
      skinTitle: "MONTHLY CREW PACK",
      skinDescription: `${set.name}: ${page.skinDescription}.`
    },
    currentRewards: {
      _type: "SubscriptionMonthlyReward",
      ...page.colors,
      skinTitle: "EXCLUSIVE CREW PACK",
      skinImageURL: page.skinImageURL,
      battlepassTitle: "BATTLE PASS",
      battlepassDescription: season.seasonName,
      battlepassImageURL: season.battlepassImageURL,
      mtxTitle: vbucks.toUpperCase(),
      itemShopTileImageURL: page.itemShopTileImageURL
    },
    nextRewards: {
      _type: "SubscriptionMonthlyReward",
      colorA: "00040EFF", colorB: "05ABECFF", colorC: "00040EFF",
      skinTitle: "EXCLUSIVE CREW PACK",
      battlepassTitle: "BATTLE PASS",
      battlepassDescription: `Next Battle Pass on ${season.nextSeasonName}`,
      mtxTitle: `NEXT ${vbucks.toUpperCase()}`,
      itemShopTileImageURL: page.itemShopTileImageURL
    }
  };
}
