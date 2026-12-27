// The Fortnite Crew's page section, "subscription" (Epic's page of 12 December 2020, the Wayback Machine's capture): 15.00 (CL-14835335) is the
// first build with its shop tile and screen, December 2020's Crew Pack is Galaxia. Core gives it once and takes no money (store/currency.js
// crewPack), so the terms, the payment lines and the stores' cancellation steps of Epic's section are left out and the disclaimer says so.
const crewBuild = 14835335;
const image = (name) => `https://cdn2.unrealengine.com/${name}`;
const shopTile = image("ui-itemshoptile-subscription-galaxia-fix-2048x1124-fc632eda06ba.png");

export function subscriptionFor(changelist) {
  if (Number(changelist) !== crewBuild) return undefined;
  return {
    _title: "Subscription",
    _noIndex: false,
    _activeDate: "2020-12-01T00:00:00.000Z",
    lastModified: "2020-12-02T00:00:00.000Z",
    _locale: "en-US",
    subscriptionDisclaimer: "Core takes no money for Fortnite Crew: you get December 2020's Crew Pack once, and nothing renews.",
    purchaseSubscriptionDetails: {
      _type: "SubscriptionPurchaseDetails",
      battlepassRefund: 950,
      battlepassTitle: "BATTLE PASS INCLUDED",
      battlepassDescription: "The current season's Battle Pass.",
      mtxTitle: "1,000 V-BUCKS",
      mtxDescription: "1,000 V-Bucks.",
      skinTitle: "MONTHLY CREW PACK",
      skinDescription: "December 2020: the Galaxia outfit with its style, back bling and pickaxe."
    },
    currentRewards: {
      _type: "SubscriptionMonthlyReward",
      colorA: "180A40", colorB: "C74FE7", colorC: "C74FE7",
      skinTitle: "EXCLUSIVE CREW PACK",
      skinImageURL: image("t-ui-testsubscriptionskinreward-season15-1920x1080-1920x1080-512754626.png"),
      battlepassTitle: "BATTLE PASS",
      battlepassDescription: "Chapter 2 Season 5",
      battlepassImageURL: image("t-ui-subs-bp-rewardimage-season15-1024x1024-b0299347e570.png"),
      mtxTitle: "1,000 V-BUCKS",
      itemShopTileImageURL: shopTile
    },
    nextRewards: {
      _type: "SubscriptionMonthlyReward",
      colorA: "00040EFF", colorB: "05ABECFF", colorC: "00040EFF",
      skinTitle: "EXCLUSIVE CREW PACK",
      battlepassTitle: "BATTLE PASS",
      battlepassDescription: "Next Battle Pass on Chapter 2 Season 6",
      mtxTitle: "NEXT 1,000 V-BUCKS",
      itemShopTileImageURL: shopTile
    }
  };
}
