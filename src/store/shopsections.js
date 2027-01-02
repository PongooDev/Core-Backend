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
// 15.20 (CL-15070882) renames it to UAthenaItemShopScreen and has no old screen or switches left (its ItemShopConfiguration has no storefront
// sections either), so it always needs this list. It reads it as 15.10 does (0x5ACC860), and is empty by the same rule (0x59AEB70).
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
// id (CatabaConfig SubscriptionOfferId) and every other leaves it out (0x59640B0). The Battle Pass's has the pass, and for its holder the 25 levels (#605):
// it shows no ineligible offers, and the pass's fulfillment is what both offers' requirements ask.
function sectionOf(storefront, offer) {
  if (offer.subscription) return "Subscription";
  if (offer.battlePass) return offer.levelBundle || (offer.battlePass === "pass" && !offer.seasonGift) ? "Battlepass" : undefined;
  return storefrontSections[storefront];
}

// The paks' pictures for the new tiles (Content/Catalog/NewDisplayAssets, FortShopOfferDisplayData), by the old display asset or the cosmetic they are
// named after. The tile of an offer without one shows the item itself; a bundle without its own (Master Chief's, #604) has its outfit's.
const newDisplayAssets = JSON.parse(readFileSync(new URL("./newdisplayassets.json", import.meta.url), "utf8"));
const outfitOf = (offer) => (offer.itemGrants ?? offer.bundleItems).map((item) => item.templateId ?? item.item?.templateId ?? item).find((id) => /^AthenaCharacter:/i.test(id));
// "from": the pictures a later build added (15.20's 56, 15.30's 72, 15.50's 78, 16.00's 33, 16.10's 73, 16.20's 72, 16.30's 60, 16.40's 71), which an earlier one doesn't have.
const picturesFrom = new Map(Object.entries(newDisplayAssets.from ?? {}).flatMap(([build, names]) => names.map((name) => [name, Number(build)])));
function newDisplayAssetOf(offer) {
  const old = (offer.displayAssetPath ?? "").split(".").pop().toLowerCase();
  const { assets, cosmetics } = newDisplayAssets;
  const name = offer.levelBundle ? "DAv2_BR_BattlePass_Tiers25Levels"
    : [assets[old], cosmetics[`athenacharacter:${old.replace(/^da_featured_/, "")}`], cosmetics[(offer.bundleItems ? outfitOf(offer) : offer.templateId)?.toLowerCase()]]
      .find((picture) => picture && !(Number(currentBuild()) < picturesFrom.get(picture)));
  return name && `/Game/Catalog/NewDisplayAssets/${name}.${name}`;
}

const isSmallTile = (offer) => Boolean(offer.athena && !offer.bundleItems && !/^AthenaCharacter:/i.test(offer.templateId ?? ""));

// What an offer's metaInfo has for the new shop. 🟡 TileSize (EItemShopTileSize, read at 0x599C910): an outfit, bundle or pass is Normal, any other
// cosmetic Small. The Crew's is TripleWide: its picture (the page's itemShopTileImageURL) is 2048x1124, three Normal tiles' shape, and a Normal
// tile squeezes it (a month without one is Normal). A real-money pack's is DoubleWide: a Normal tile cuts its picture off at both sides, and the paks' RMT pictures that go up to
// their edges are zoomed 45 to 50 %, which fills a DoubleWide one. A pack needs its NewDisplayAssetPath: without it the tile draws the old asset's
// TileImage, often a 512x1024 cut-out, stretched to a square with its edges showing (Core-Launcher #35). The Powerhouse and Machinist Mina packs have none in
// 15.10's or 15.20's paks, so theirs are Normal tiles: Mina's TileImage is a square of 1024.
// A click on a tile (0x597FD80) opens the Battle Pass purchase screen (BattlePassPurchaseScreenSelector) only for an offer of the BattlePass section
// (ItemShopConfiguration's default, 0x5FEB0C0) whose metaInfo has ShouldShowBattlePassPurchase; any other opens a details page, which is the real-money
// one (StoreMain_RMT_OfferDetails), empty for a V-Bucks offer, when the offer has no items (0x5EC8700): Core-Backend #605. So the pass has the key, and
// the 25 levels have an item (levelBundleEntry).
export function sectionMetaInfo(storefront, offer) {
  const sectionId = hasShopSections() ? sectionOf(storefront, offer) : undefined;
  if (!sectionId) return [];
  const asset = newDisplayAssetOf(offer);
  const small = isSmallTile(offer);
  return [
    ...(asset ? [{ key: "NewDisplayAssetPath", value: asset }] : []),
    { key: "SectionId", value: sectionId },
    ...(offer.battlePass === "pass" ? [{ key: "ShouldShowBattlePassPurchase", value: "true" }] : []),
    { key: "TileSize", value: offer.metaInfo?.IsSubscription ? (offer.tilePicture ? "TripleWide" : "Normal") : offer.realMoney && asset ? "DoubleWide" : small ? "Small" : "Normal" }
  ];
}

// The 25 levels' tile opens the item details page: its ShouldDisplayOfferPurchasedOverlay (0x5EEAC10) leaves a level bundle out. The page needs an
// item, 🟡 the paks' Token:AthenaBattlePassTier ("Battle Pass Levels", "Special offer to level up your Battle Pass."), and without a title of its own
// the offer is named "25 Battle Pass Levels" after it (0x5EC7F80). The purchase gives the levels, never the token (PurchaseCatalogEntry.js).
export const levelBundleEntry = (offer) => (hasShopSections() && offer.levelBundle
  ? { title: "", itemGrants: [{ templateId: "Token:AthenaBattlePassTier", quantity: 1 }] } : {});

// A row fills left to right, by category (the sets' "Panel NN", offers without one first) and then by sortPriority; a Small tile is half a column and
// shares it only with a Small one right after it (seen on 15.10, Core-Backend #604), of the same set or the next. So a set has its Normal tiles first and its Small ones in pairs, and a set with one left
// over is followed by the next such set, which starts with a Small one. When their number is odd, the last such set ends the row (#605).
export function layOutTiles(offers) {
  if (!hasShopSections()) return offers;
  const sets = new Map();
  for (const offer of offers) sets.set(offer.category ?? "", [...(sets.get(offer.category ?? "") ?? []), offer]);
  const isOdd = (name) => sets.get(name).filter(isSmallTile).length % 2 === 1;
  const waiting = [...sets.keys()].sort();
  const odd = waiting.filter(isOdd);
  if (odd.length % 2 === 1) {
    // The offers without a set always come first, so only their last Small one can end the row, as a set of its own.
    let last = odd.at(-1);
    if (last === "") {
      const loose = sets.get("").findLast(isSmallTile);
      sets.set("", sets.get("").filter((offer) => offer !== loose));
      last = "last";
      sets.set(last, [loose]);
    } else waiting.splice(waiting.indexOf(last), 1);
    waiting.push(last);
  }
  const laidOut = [];
  let open = false;
  for (let panel = 0; waiting.length;) {
    const next = open && waiting[0] !== "" ? Math.max(0, waiting.findIndex(isOdd)) : 0;
    const [name] = waiting.splice(next, 1);
    const small = sets.get(name).filter(isSmallTile);
    const normal = sets.get(name).filter((offer) => !isSmallTile(offer));
    const first = open && small.length % 2 === 1 ? small.splice(0, 1) : [];
    open = small.length % 2 === 1;
    const category = name && `Panel ${String(++panel).padStart(2, "0")}`;
    laidOut.push(...[...first, ...normal, ...small].map((offer) => (category ? { ...offer, category } : offer)));
  }
  return laidOut;
}

// The timeline's sectionStoreEnds (0x2AE0830), which a section with bShowTimer counts down to: the old rows' ends.
export function sectionStoreEnds(now = new Date()) {
  if (!hasShopSections() || !hasItemShop()) return undefined;
  const weekly = weeklyStoreEnd(now).toISOString();
  return { Featured: weekly, Daily: nextRotation(now).toISOString(), Special: weekly };
}
