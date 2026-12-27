import { readFileSync } from "node:fs";
import { currentBuild } from "../builds/context.js";
import { winnersStorefront } from "./communityvotes.js";
import { starterKitsStorefront } from "./currency.js";
import { hasItemShop, nextRotation, specialStorefront, weeklyStoreEnd } from "./itemshop.js";

// The item shop from 15.10 (CL-14937640) is UAthenaCatabaScreen (RVAs of 15.10's CL-15014719): its switches (Store.EnableCatabaScreen,
// Store.EnableInGameCatabaScreen, Store.IgnoreABTestingForCataba; ShouldUseCatabaScreen 0x2645580) are 1 by default. 15.00 has the screen too but
// all three are 0, so it opens the old ItemShopScreen, which lists storefronts by name. Cataba doesn't:
// - EstablishSections (0x5972FF0) makes a section for each entry of the content page's shopSections.sectionList.sections (0x5A905B0);
// - an offer is in the section its metaInfo SectionId names, whatever its storefront (0x596A290);
// - a section without offers is left out, and without any section the screen is "NO OFFERS AVAILABLE" (0x596E960).
export const shopSectionsBuild = 14937640;
export const hasShopSections = (changelist = currentBuild()) => Number(changelist) >= shopSectionsBuild;

const section = (sectionId, sectionDisplayName, landingPriority, options = {}) => ({
  bSortOffersByOwnership: false, bShowIneligibleOffersIfGiftable: false, bEnableToastNotification: true,
  background: { stage: "default", _type: "DynamicBackground", key: "vault" }, _type: "ShopSection",
  ...(landingPriority === undefined ? {} : { landingPriority }),
  bHidden: false, sectionId, bShowTimer: true, sectionDisplayName, bShowIneligibleOffers: true, ...options
});

// Epic's own entries, in its order, from its page of 14 December 2020 (public web archive), without the ones Core has no offers for (its
// events' and lockers' sections, and Featured2, Daily2 and Special2, which only continue a section).
const sections = [
  section("Featured", "Featured", 50, { background: { _type: "DynamicBackground" } }),
  section("Daily", "Daily", 40),
  section("Special", "Special Offers", 60),
  section("LimitedTime", "Limited Time", 80, { bShowIneligibleOffersIfGiftable: true, bShowTimer: false, bShowIneligibleOffers: false }),
  section("Battlepass", "Battle Pass", 90, { bEnableToastNotification: false, bShowTimer: false, bShowIneligibleOffers: false }),
  section("Subscription", "Fortnite Crew", undefined, { bEnableToastNotification: false, background: { _type: "DynamicBackground" }, bShowTimer: false })
];

// The content page's section.
export const shopSectionsFor = (changelist) => (hasShopSections(changelist) ? {
  _title: "shop-sections",
  sectionList: { _type: "ShopSectionList", sections },
  _noIndex: false,
  _activeDate: "2020-12-11T01:00:00.000Z",
  lastModified: "2020-12-10T22:01:10.964Z",
  _locale: "en-US"
} : null);

const storefrontSections = {
  BRWeeklyStorefront: "Featured",
  [winnersStorefront]: "Featured",
  BRDailyStorefront: "Daily",
  [specialStorefront]: "Special",
  [starterKitsStorefront]: "LimitedTime"
};

// Epic's catalog of these days wasn't found, so which section an offer is in is 🟡 the old shop's row it was in. The Crew's own section finds its offer by
// id (CatabaConfig SubscriptionOfferId) and every other leaves it out (0x59640B0). The Battle Pass's has the pass alone.
function sectionOf(storefront, offer) {
  if (offer.subscription) return "Subscription";
  if (offer.battlePass) return offer.battlePass === "pass" && !offer.seasonGift ? "Battlepass" : undefined;
  return storefrontSections[storefront];
}

// The paks' pictures for the new tiles (Content/Catalog/NewDisplayAssets, FortShopOfferDisplayData), by the old display asset or the cosmetic they are
// named after. The tile of an offer without one shows the item itself.
const newDisplayAssets = JSON.parse(readFileSync(new URL("./newdisplayassets.json", import.meta.url), "utf8"));
function newDisplayAssetOf(offer) {
  const old = (offer.displayAssetPath ?? "").split(".").pop().toLowerCase();
  const name = newDisplayAssets.assets[old] ?? newDisplayAssets.cosmetics[`athenacharacter:${old.replace(/^da_featured_/, "")}`]
    ?? (offer.bundleItems ? undefined : newDisplayAssets.cosmetics[offer.templateId?.toLowerCase()]);
  return name && `/Game/Catalog/NewDisplayAssets/${name}.${name}`;
}

// What an offer's metaInfo has for the new shop. 🟡 TileSize (EItemShopTileSize, read at 0x599C910): an outfit, bundle or pass is Normal, any other
// cosmetic Small.
export function sectionMetaInfo(storefront, offer) {
  const sectionId = hasShopSections() ? sectionOf(storefront, offer) : undefined;
  if (!sectionId) return [];
  const asset = newDisplayAssetOf(offer);
  const small = offer.athena && !offer.bundleItems && !/^AthenaCharacter:/i.test(offer.templateId ?? "");
  return [
    ...(asset ? [{ key: "NewDisplayAssetPath", value: asset }] : []),
    { key: "SectionId", value: sectionId },
    { key: "TileSize", value: small ? "Small" : "Normal" }
  ];
}

// The timeline's sectionStoreEnds (0x2AE0830), which a section with bShowTimer counts down to: the old rows' ends.
export function sectionStoreEnds(now = new Date()) {
  if (!hasShopSections() || !hasItemShop()) return undefined;
  const weekly = weeklyStoreEnd(now).toISOString();
  return { Featured: weekly, Daily: nextRotation(now).toISOString(), Special: weekly };
}
