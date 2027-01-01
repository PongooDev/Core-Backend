import crypto from "node:crypto";
import { priceIn } from "./regionprices.js";
import { releasedOn } from "../builds/detect.js";
import { currentBuild, inBuild, onTheServer } from "../builds/context.js";
import { athenaDisplayAssets } from "../gamedata/athena.js";
import { perBuild } from "../gamedata/read.js";
import { grantCosmetic, lockerCosmeticId, seasonRewardFunctions } from "../profiles/athena.js";
import { foundersEditionOf, foundersEditions, givePackSeriesPack, hasPackSeriesPack, machinistMinaPackBuild, machinistMinaPackQuest, metalTeamLeaderPackQuest, packSeriesBuild, powerhousePackBuild, powerhousePackQuest, samuraiScrapperPackBuild, samuraiScrapperPackQuest, setFoundersEdition } from "../profiles/founders.js";
import { grantItem } from "../profiles/items.js";
import { battlePassPurchaseGiftBox, crewGiftBox, giveGiftBox } from "../profiles/giftboxes.js";
import { settleStyleSchedules } from "../profiles/challenges.js";
import { log } from "../log.js";
import { buildOfSeason, buyBattlePass, namesAthenaBuild, seasonNumber } from "../profiles/seasons.js";
import { currentSubscriptions, hasCrew, isCrewMember, startCrewMembership, subscriptionsStat } from "./crew.js";
import { crewCosmeticsNow, crewOfferId, crewSetNow, crewSets, crewSetSeasons } from "./crewsets.js";
import { seasonMoment } from "./itemshop.js";

// The Store tab's V-Bucks packs (Core-Backend #223): Epic's four real-money packs of the build's time, which a player "buys" in a simulated
// purchase that gives the pack's V-Bucks for nothing. From 1.8 the lobby's Store tab is StoreMain_Root
// (UFortMtxStoreRootBase), whose StorefrontNames are ["FoundersPack", "CurrencyStorefront"] (2.5's and 3.1's alike).
// UFortMcpContext::ListMtxPackages (3.1 0xD39180) freshens the catalog and makes an FMtxPackage of each offer of those
// storefronts (0xD3E4F0): its Title and Description are the offer's, its TotalAmount and BonusAmount the offer's
// metaInfo MtxQuantity and MtxBonus, its DisplayAssetPath the offer's (DA_MtxPack<total>, a FortMtxOfferData of the
// pack's art), and its Price the price the catalog service gives the offer's app store id. The details screen
// (StoreMain_OfferDetails) shows "2,500 + 300 BONUS" from those amounts, as the reporter's screenshot of Epic's has it.
//
// Every offer priced in RealMoney goes to the purchasing service by its AppStoreId[EpicPurchasingService] (EAppStore 1,
// FCatalogOffer +0x108): the catalog refresh (0x7CEA60) gathers them and asks the catalog service for them
// (IOnlineStoreV2::QueryOffersById: GET <catalog>/api/shared/bulk/offers?id=..&returnItemDetails=false, 0x3C2A80),
// whose answer, an object of offers by id ({id, title, description, currencyCode, price, basePrice, ...}, 0x3E4AC0 and
// 0x3E5D20), prices them (services/fortnite/purchase.js). Buying one (StoreMain_OfferDetails' purchase button:
// PurchaseRealMoneyCatalogEntry, 0xD43700 -> 0x7CC900) checks out through the purchase flow (the PurchaseFlow plugin,
// 0x6A6880): an in-game browser opens [EpicPurchaseFlow] <environment>= of the game config, the Prod one, with
// "?showNavigation=true&namespace=fn&offers=<app store id>&analyticsSessionId=.." after it (0x6A2790), and the page's
// window.ue.purchaseflow.receipt({TransactionState, TransactionId, Offers}) (UPurchaseFlowJSBridge RECEIPT) completes
// the purchase. The client then sends the receipt to MCP (VerifyRealMoneyPurchase).
//
// The app store id is the pack and the account it was offered to, signed by this backend: the purchase page knows the
// buyer from it, as the client gives the page no other way that works on Core's plain-HTTP backends (the purchase flow
// sets its access token as a Secure EPIC_BEARER_TOKEN cookie, which a page over HTTP never gets; one that does is
// checked against it, services/fortnite/purchase.js). The key is made at start-up, so a catalog older than this run of
// the backend no longer buys (the Store tab refreshes it each time it opens).
//
// Each pack gives its V-Bucks as Epic's did: the base amount as Currency:MtxPurchased, the bonus as
// Currency:MtxPurchaseBonus. Prices are Epic's in US dollars (cents), from the screenshot. More real-money offers (the
// Starter Packs) are entries of the same list, with their own grants.
//
// The Battle Royale Starter Pack (Core-Backend #248) is Season 3's: the Rogue Agent outfit (CID_090_Athena_Commando_M_Tactical)
// and the Catalyst back bling (BID_030_TacticalRogue) with 600 V-Bucks (500 + 100 bonus) for $4.99, one per account. It is
// offered only on a Season 3 build whose cosmetics have both (3.1 on: 3.0's paks lack them), through the same purchase flow.
// Its art is the Rogue Agent's featured display asset (no starter pack display asset is in the paks). Its cosmetics go to
// the athena profile, its V-Bucks to profile0 (common_core on 3.5.1) like the packs'.
export const currencyStorefront = "CurrencyStorefront";
// 11.20 (CL-10297577) adds the item shop's Standalone section (UAthenaItemShopSection_Standalone; its SDK dumps show
// UFortItemShopScreenBase::StandaloneStorefrontName and UFortRuntimeOptions::EnableStandaloneStorefront from 11.20, in no
// build before). The Store tab's offer type (UFortStoreFrontOfferInfo::GetFortStoreOfferType, 11.30 0xffff800894d42a00) is
// currency only for CurrencyStorefront and the BRSeason storefronts, so a pack with cosmetics left in CurrencyStorefront
// showed as a V-Bucks tile with "0 V-BUCKS" (Core-Backend #497). The section shows with FortRuntimeOptions
// bEnableStandaloneStorefront (sub_FFFF800894A4C4A0, 11.30).
// The item shop's real-money offers aren't the Standalone section's, though (Core-Backend #537): 12.21's ItemShopConfiguration
// (AthenaItemShopConfiguration) lists BRStandaloneStorefront as "Special Offer" (StandaloneSection_C), and the "Limited Time
// Offers" section (ItemShop.Section.RMTOffers, RealMoneyStorefront_C, first in DefaultItemShopOrdering) as ["BRStarterKits",
// "GiftableItems"]. Its tile, ItemShopOfferRMT_C (UFortRealMoneyOffer), opens StoreMain_RMT_OfferDetails for a real-money offer
// (the display asset's DetailsImage and DetailsAttributes) and AthenaDirectAcquisitionOfferDetailsWidget for a V-Bucks one;
// in the Standalone section the Iris Pack's tile read "(x0) The Iris Pack" and opened the item details on no item grants, an
// empty screen. 11.20's (EFortItemShopSection::RMTItemOffer, and L"BRStarterKits" in sub_FFFF80094C87E460), 12.10's and
// 12.21's exes all have the section and the storefront. So from 11.20 the starter packs, bundles and limited time bundles priced
// in V-Bucks are BRStarterKits', and the V-Bucks packs stay in the Store tab.
// 🟡 11.20 to 12.10's ItemShopConfiguration wasn't read (one FModel instance, 12.21's): their section is taken to list the same
// storefront as 12.21's.
export const starterKitsStorefront = "BRStarterKits";
export const standaloneBuild = 10297577;
export const hasStandaloneStorefront = (changelist = currentBuild()) => Number(changelist) >= standaloneBuild;
export const standaloneRuntimeOptions = (changelist) => (hasStandaloneStorefront(changelist) ? ["bEnableStandaloneStorefront=true"] : []);
const isStarterKitsOffer = (offer) => Boolean(offer.cosmetics);
const firstBuild = 3724489;
const displayAsset = (name) => `/Game/Catalog/DisplayAssets/${name}.${name}`;
// A Limited Time Offers pack's shortDescription (Core-Backend #548): its display asset's own ShortDescription (FortMtxOfferData
// +0x60), the rich-text heading and "Includes the following" line that StoreMain_RMT_OfferDetails shows over the display asset's
// DetailsAttributes list and DisclaimerText. An offer with a title reads its catalog entry's ShortDescription, the display asset's
// only when the title is empty (12.21 UFortStoreFrontOfferInfo GetShortDescription, vtable 0xffff800964280c70 slot 79 =
// 0xffff8009625f3900; GetName, slot 78, likewise takes the title, then the asset's DisplayName, then the first grant's name), so
// Epic's catalog carried the asset's text, which Core's left empty. The texts are 12.21's paks' (FModel), English source strings.
const offerHeading = (heading, includes) =>
  `<text color="FFFFFFFF" fontface="black" size="20" Case="AllCaps">${heading}</>\r\n${includes}`;
const pack = (total, bonus, price) => ({
  offerId: `core_mtx_${total}`,
  title: bonus ? `Fortnite - ${(total - bonus).toLocaleString("en-US")} (+${bonus.toLocaleString("en-US")} Bonus) V-Bucks`
    : `Fortnite - ${total.toLocaleString("en-US")} V-Bucks`,
  description: `${total.toLocaleString("en-US")} V-Bucks`,
  price,
  currencyCode: "USD",
  displayAssetPath: displayAsset(`DA_MtxPack${total}`),
  metaInfo: { MtxQuantity: String(total), MtxBonus: String(bonus) },
  grants: [{ templateId: "Currency:MtxPurchased", quantity: total - bonus }, { templateId: "Currency:MtxPurchaseBonus", quantity: bonus }]
    .filter(({ quantity }) => quantity > 0)
});
// The V-Bucks packs by build (CoreV2 #1250). The 7,500 pack (6,000 + 1,500, $59.99) made way for the 5,000 one (4,000 + 1,000,
// $39.99) on 30 October 2018: that is the 5,000 pack's release date on both the PlayStation Store and the Microsoft Store (archived
// pages), PlayStation's archived pages show $59.99 beside the other packs on 7 October 2018 and $39.99 on 3 December, and the Microsoft Store's
// 7,500 page of August 2019 reads "currently not available". 6.20 (24 October) had the 7,500 pack for most of its run, so the 5,000
// one is sold from 6.21 (1 November). 🟡 That the 7,500 pack went on that very day is inferred: no page of the day shows it go.
// Both have a display asset in 14.00's and 14.40's paks (DA_MtxPack5000, DA_MtxPack7500); earlier paks weren't read for DA_MtxPack5000.
const fiveThousandPackBuild = 4526925;
const packBuilds = { core_mtx_5000: { from: fiveThousandPackBuild }, core_mtx_7500: { until: fiveThousandPackBuild } };
const inPackBuilds = ({ offerId }) => {
  const { from = 0, until = Infinity } = packBuilds[offerId] ?? {};
  const changelist = Number(currentBuild());
  return changelist >= from && changelist < until;
};
// The Mega Drop (13 August 2020) took 20% off the packs for good: $7.99 (the news of the day), $19.99 and $31.99 (the PlayStation
// Store's archived pages of 15 August and 22 October 2020) and $79.99 (the price Epic's rise of October 2023 started from). It
// came eight days into 13.40, which has it from the start here.
const megaDropBuild = 14113327;
const megaDropPrices = { core_mtx_1000: 799, core_mtx_2800: 1999, core_mtx_5000: 3199, core_mtx_13500: 7999 };
// The offer's price in US cents on a build.
export const offerPrice = (offer, changelist = currentBuild()) =>
  (Number(changelist) >= megaDropBuild ? megaDropPrices[offer.offerId] : undefined) ?? offer.price;
// A V-Bucks pack's own text (Core-Backend #548). The Store tab's details panel (StoreMain_OfferDetails, UFortRealMoneyOfferDetails)
// shows the offer's name (GetName: the catalog entry's title) as its heading and its description below; the pack's display asset
// (DA_MtxPack<total>, FortMtxOfferData) has only art and colours (12.30's paks), so Epic's text was the catalog's. MrPodge6's 12.10
// screenshot of the 1,000 pack reads "1,000 V-BUCKS" (the panel's all-caps) over the description below, word for word.
// 🟡 The other packs' text is the 1,000 pack's with their total (Epic's store pages name the packs "2,800 V-Bucks", "13,500 V-Bucks"
// by their total, bonus included); no screenshot of theirs. 🟡 Only from Season 12, the screenshot's: the text names Creative
// (Season 7 on) and the Epic Games Store, and Epic's wording for earlier seasons isn't recorded, so they keep Core's own text.
const vbucksPackTextSeason = 12;
const isVbucksPack = (offer) => offer.offerId === `core_mtx_${offer.metaInfo?.MtxQuantity}`;
function packText(offer) {
  if (!isVbucksPack(offer) || seasonNumber() < vbucksPackTextSeason) return { title: offer.title, description: offer.description };
  const total = Number(offer.metaInfo.MtxQuantity).toLocaleString("en-US");
  return {
    title: `${total} V-Bucks`,
    description: `Buy ${total} Fortnite V-Bucks that can be spent in Battle Royale, Creative, and Save the World modes. All V-Bucks `
      + "purchased on the Epic Games Store are not redeemable or usable on PlayStation®, or Nintendo Switch™."
  };
}
const starterPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s3",
  title: "Battle Royale Starter Pack",
  description: "Rogue Agent outfit, Catalyst back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_090_Athena_Commando_M_Tactical"),
  season: 3,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_090_Athena_Commando_M_Tactical", "AthenaBackpack:BID_030_TacticalRogue"]
};
// The Wingman Starter Pack (Core-Backend #267) is Season 4's: the Wingman outfit (CID_139_Athena_Commando_M_FighterPilot)
// and the Bogey Bag back bling (BID_056_FighterPilot), both tagged Cosmetics.Source.StarterPack, with 600 V-Bucks for
// $4.99, one per account, as the Rogue Agent's. Epic sold it from later in Season 4: 4.0's and 4.1's paks (CL-4039451,
// CL-4053532) end at CID_126 and BID_049 and hold neither, so like the Rogue Agent's on 3.0 it is offered only on a
// Season 4 build whose cosmetics have both. Its art is Wingman's featured display asset (8.30 has
// DA_Featured_CID_139_Athena_Commando_M_FighterPilot).
const wingmanPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s4",
  title: "Wingman Starter Pack",
  description: "Wingman outfit, Bogey Bag back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_139_Athena_Commando_M_FighterPilot"),
  season: 4,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_139_Athena_Commando_M_FighterPilot", "AthenaBackpack:BID_056_FighterPilot"]
};
// The Ace Pack (Core-Backend #323) is Season 5's: The Ace outfit (CID_195_Athena_Commando_F_Bling, "Stack the deck.") and
// the Swag Bag back bling (BID_101_BlingFemale), both Epic rarity of the Bling (heist) set, with 600 V-Bucks for $4.99, one
// per account, as the two before it. Epic put it on sale with Content Update v5.30 (28 August 2018), in place of the
// Wingman pack, and sold it on until the Summit Striker pack took its place on 7 November 2018 (6.22). 5.21's paks
// (CL-4288479) hold neither cosmetic, 5.30's (CL-4305896) are the first with both, and 5.40's (CL-4352937) tag The Ace
// Cosmetics.Source.StarterPack, so like the Wingman's it is offered on a Season 5 build whose cosmetics have both: 5.30 on
// (5.41's paks have them too). It is in the Store tab's CurrencyStorefront with the V-Bucks packs (StoreMain_Root's
// StorefrontNames are still ["FoundersPack", "CurrencyStorefront"] on 5.30, 5.40 and 5.41). Its art is The Ace's featured
// display asset (DA_Featured_CID_195_Athena_Commando_F_Bling, a FortMtxOfferData in each of those builds' paks; none of
// them has a starter pack display asset).
const acePack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s5",
  title: "The Ace Pack",
  description: "The Ace outfit, Swag Bag back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_195_Athena_Commando_F_Bling"),
  season: 5,
  // Core-Backend #356: Epic sold it on into Season 6, its last day 5 November 2018 ("Today is the LAST CHANCE to grab the
  // Ace Starter Pack!", Epic's tweet that day), so a Season 6 build whose cosmetics lack the Summit Striker Pack's (6.00 to
  // 6.10) offers it in that pack's place.
  sold: [{ season: 5 }, { season: 6, unlessOffered: "core_starter_br_s6" }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_195_Athena_Commando_F_Bling", "AthenaBackpack:BID_101_BlingFemale"]
};
// The Summit Striker Pack (Core-Backend #356) is Season 6's: the Summit Striker outfit
// (CID_253_Athena_Commando_M_MilitaryFashion2, "Always first to the top.") and the Top Notch back bling
// (BID_134_MilitaryFashion), both Epic rarity, with 600 V-Bucks for $4.99, one per account, as the three before it. Epic put
// it in the store on 6 November 2018 (Update v6.22's day; the wiki's Item Shop History of that day), in The Ace Pack's
// place, and sold it until 29 January 2019, past Season 6's end. 6.20's paks (CL-4497486) are the first with both
// cosmetics and its featured display asset (DA_Featured_CID_253_Athena_Commando_M_MilitaryFashion2, its art here as the
// packs' before it); 6.00's to 6.10's have neither. So, as the Wingman's and The Ace's, it is offered on a Season 6 build
// whose cosmetics have both, for the whole season: 6.20 to 6.31. It used to be offered only from 6 November on the
// season's replay, The Ace Pack before that day, which left a player who had bought The Ace Pack in Season 5 with no
// starter pack in a Season 6 Store tab for the replay's first 40 days (Core-Backend #356's 6.30 report). 6.00 to 6.10 offer
// The Ace Pack instead.
const summitStrikerPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s6",
  title: "The Summit Striker Pack",
  description: "Summit Striker outfit, Top Notch back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_253_Athena_Commando_M_MilitaryFashion2"),
  season: 6,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_253_Athena_Commando_M_MilitaryFashion2", "AthenaBackpack:BID_134_MilitaryFashion"]
};
// The Cobalt Pack (Core-Backend #385) is Season 7's: the Cobalt outfit (CID_327_Athena_Commando_M_BlueMystery) and the
// Reinforced Backplate back bling (BID_203_BlueMystery), both Epic rarity, with 600 V-Bucks (500 + 100 bonus) for $4.99,
// one per account, as the four before it (the reporter's screenshot of Epic's offer: "600 V-Bucks, Cobalt Outfit,
// Reinforced Backplate", "500 V-Bucks + 100 BONUS"; the Fortnite Wiki's The Cobalt Pack: $4.99, added in Update v7.20, in
// the store from 30 January 2019, the day after the Summit Striker Pack's last). 7.20's paks (CL-4727874) are the first
// with both cosmetics and Cobalt's featured display asset (DA_Featured_CID_327_Athena_Commando_M_BlueMystery, its art here
// as the packs' before it; no starter pack display asset is in them); 7.00's and 7.10's (CL-4629139, CL-4667333) have
// neither. So, as the Summit Striker's (#356), it is offered on a Season 7 build whose cosmetics have both, for the whole
// season (🟡 rather than from 30 January on the season's replay, which left Season 6's replay without a starter pack for
// weeks). 🟡 7.00 and 7.10 keep offering none, as before (Epic sold the Summit Striker Pack on to 29 January 2019).
const cobaltPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s7",
  title: "The Cobalt Pack",
  description: "Cobalt outfit, Reinforced Backplate back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_327_Athena_Commando_M_BlueMystery"),
  season: 7,
  // Core-Backend #409: Epic sold it on into Season 8 until The Laguna Pack replaced it on 12 March 2019 (8.10's day), so a
  // Season 8 build whose cosmetics lack the Laguna Pack's (8.00) offers it in that pack's place, as The Ace Pack's in Season 6.
  sold: [{ season: 7 }, { season: 8, unlessOffered: "core_starter_br_s8" }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_327_Athena_Commando_M_BlueMystery", "AthenaBackpack:BID_203_BlueMystery"]
};
// The Laguna Pack (Core-Backend #409) is Season 8's: the Laguna outfit (CID_367_Athena_Commando_F_Tropical, Rare), the
// Pineapple Strummer back bling (BID_231_TropicalFemale, Rare) and the Pineapple wrap (Wrap_033_TropicalGirl, Uncommon), all
// of the Beach Battalion set, with 600 V-Bucks for $4.99, one per account (the Fortnite Wiki's The Laguna Pack: added in
// Update v8.10, in the store from 12 March 2019, still in the news tab on 10 April, until The Wilde Pack on 4 June). 8.20's
// paks (CL-5625478) have the three cosmetics and Laguna's featured display asset (DA_Featured_CID_367_Athena_Commando_F_Tropical);
// 8.00's (CL-5203069) have none, so it is offered on a Season 8 build whose cosmetics have all three, for the whole season,
// as the packs before it. 8.00 offers The Cobalt Pack, which Epic still sold until 12 March.
const lagunaPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s8",
  title: "The Laguna Pack",
  description: "Laguna outfit, Pineapple Strummer back bling, Pineapple wrap and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_367_Athena_Commando_F_Tropical"),
  season: 8,
  sold: [{ season: 8 }, { season: 9, unlessOffered: "core_starter_br_s9" }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_367_Athena_Commando_F_Tropical", "AthenaBackpack:BID_231_TropicalFemale", "AthenaItemWrap:Wrap_033_TropicalGirl"]
};
// #447: 9.10 (CL-6639283) is the first supported Season 9 athena.json with both WhiteTiger cosmetics and Wilde's display asset.
const wildePack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s9",
  title: "The Wilde Pack",
  description: "Wilde outfit, Palette Pack back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_420_Athena_Commando_F_WhiteTiger"),
  season: 9,
  // Epic sold it on into Season X until The Red Strike Pack replaced it on 15 August 2019 (10.10), so a Season X build
  // without the Red Strike Pack's cosmetics offers it in that pack's place.
  sold: [{ season: 9 }, { season: 10, unlessOffered: "core_starter_br_s10" }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_420_Athena_Commando_F_WhiteTiger", "AthenaBackpack:BID_277_WhiteTiger"]
};
// The Breakpoint Challenge Pack (Core-Backend #563/#564): the Breakpoint outfit (CID_429_Athena_Commando_F_NeonLines) and the Signal
// Jammer back bling (BID_284_NeonLines), with six daily challenges that earn up to 1,000 V-Bucks, for $9.99 (Epic's store page,
// "Breakpoint's Quest Pack"; out worldwide on 18 July 2019, after New Zealand). 9.21's (CL-6922310) data is the first with both
// cosmetics, but Epic sold it from 18 July, so only 9.40 (CL-7315705, released 17 July) and 9.41 offer it, from that day to the
// season's end on the replay. 🟡 When Epic took it out isn't known: the season's end. No Season 9.40/9.41 build is installed, so
// its own display asset wasn't looked for; 12.21's and 12.30's paks have no bundle asset for it, only Breakpoint's featured one
// (DA_Featured_CID_429_Athena_Commando_F_NeonLines, in 9.21's data on), its art here as the starter packs'. Its challenges are
// Breakpoint's BundleSchedule_Styles_NeonLines (9.20's data on), given with the outfit (profiles/challenges.js styleSchedules).
const breakpointPack = {
  ...pack(0, 0, 999),
  offerId: "core_bundle_br_breakpoint",
  title: "Breakpoint Challenge Pack",
  description: "Breakpoint outfit and Signal Jammer back bling",
  displayAssetPath: displayAsset("DA_Featured_CID_429_Athena_Commando_F_NeonLines"),
  metaInfo: {},
  season: 9,
  challenges: "Breakpoint",
  firstBuild: 7315705,
  sold: [{ season: 9, from: Date.UTC(2019, 6, 18) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_429_Athena_Commando_F_NeonLines", "AthenaBackpack:BID_284_NeonLines"]
};
// The Red Strike Pack (Core-Backend #459) is Season X's: the Red Strike outfit (CID_384_Athena_Commando_M_StreetAssassin)
// and the Bladed Bag back bling (BID_247_StreetAssassin), Epic rarity of the Gold Mask set, with 600 V-Bucks for $4.99, one
// per account ("Silence your foes with the Red Strike Pack."; the Fortnite Wiki's The Red Strike Pack: added in Update
// v10.10, in the store from 15 August 2019, the day after The Wilde Pack's last, to 28 October 2019). 10.00's
// (CL-7704164), 10.10's (CL-7955722), 10.20's (CL-8456527), 10.30's (CL-8569414), 10.31's (CL-8723043) and 10.40's
// (CL-9380822) data have both cosmetics, and 10.20's to 10.40's paks Red Strike's featured display asset, a FortMtxOfferData with its -RMT details image, under Epic's misspelt
// name DA_Featured_CID_384_Athena_Commando_M_StreetAssasin. So, as the packs before it, it is offered on a Season X build
// whose cosmetics have both, for the whole season.
const redStrikePack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s10",
  title: "The Red Strike Pack",
  description: "Red Strike outfit, Bladed Bag back bling and 600 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_384_Athena_Commando_M_StreetAssasin"),
  season: 10,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_384_Athena_Commando_M_StreetAssassin", "AthenaBackpack:BID_247_StreetAssassin"]
};
// The Wavebreaker Pack is Chapter 2 Season 1's: the Wavebreaker outfit (CID_575_Athena_Commando_F_BulletBlue), the Dry Bag back
// bling (BID_375_BulletBlueFemale) and the Swell Striker pickaxe (Pickaxe_ID_281_BulletBlueFemale), all Rare, of the Open Water
// set, with 600 V-Bucks for $4.99, one per account (the Fortnite Wiki's The Wavebreaker Pack, ID BulletBlueF_Bundle, and its Item
// Shop History: in the store from 29 October 2019, Update v11.10's day and the day after The Red Strike Pack's last, to the
// season's end and past it). 11.00's (CL-9603448), 11.01's and 11.10's data have the three cosmetics (named Set_05_* there: the
// names the client shows until Epic's later text) and the pack's own display asset, DA_Featured_BulletBlueF_Bundle. So, as the
// packs before it, it is offered on every Season 11 build, for the whole season.
const wavebreakerPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s11",
  title: "The Wavebreaker Pack",
  description: "Wavebreaker outfit, Dry Bag back bling, Swell Striker pickaxe and 600 V-Bucks",
  shortDescription: offerHeading("Crash through waves of enemies with the Wavebreaker Pack.",
    "Includes the following cosmetics (in Battle Royale & Creative only):"),
  displayAssetPath: displayAsset("DA_Featured_BulletBlueF_Bundle"),
  displayAssetDetails: true,
  displayAssetFrom: 9603448,
  season: 11,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_575_Athena_Commando_F_BulletBlue", "AthenaBackpack:BID_375_BulletBlueFemale",
    "AthenaPickaxe:Pickaxe_ID_281_BulletBlueFemale"]
};
// The Final Reckoning Pack (Update v11.10's "Want more fright in your life?"): the Catrina, Willow and Blacklight outfits
// (CID_585_Athena_Commando_F_FlowerSkeleton, CID_601_Athena_Commando_F_PaleSpooky, CID_603_Athena_Commando_M_SpookyNeon) with their
// back blings Mourning Glory, Dolly and Indigo Wings (BID_386, BID_398, BID_399), no V-Bucks, for $17.99 (the Fortnite Wiki's Item
// Shop History: each day from 24 October to 10 November 2019). 11.01's (CL-9728272) data is the first with them and
// DA_Featured_FinalReckoningBundle. 🟡 Core sells it once per account, as its other packs.
const finalReckoningPack = {
  ...pack(0, 0, 1799),
  offerId: "core_bundle_br_finalreckoning",
  title: "The Final Reckoning Pack",
  description: "Catrina, Willow and Blacklight outfits, and the Mourning Glory, Dolly and Indigo Wings back blings",
  displayAssetPath: displayAsset("DA_Featured_FinalReckoningBundle"),
  displayAssetFrom: 9728272,
  metaInfo: {},
  season: 11,
  sold: [{ season: 11, from: Date.UTC(2019, 9, 24), until: Date.UTC(2019, 10, 11) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_585_Athena_Commando_F_FlowerSkeleton", "AthenaCharacter:CID_601_Athena_Commando_F_PaleSpooky",
    "AthenaCharacter:CID_603_Athena_Commando_M_SpookyNeon", "AthenaBackpack:BID_386_FlowerSkeletonFemale",
    "AthenaBackpack:BID_398_PaleSpooky", "AthenaBackpack:BID_399_SpookyNeon"]
};
// The Darkfire Bundle: 11.10's (CL-9901083) paks are the first with DA_Featured_DarkFireBundle, and the store had it from 5
// November 2019, the day of 11.10's content update, to 20 January 2020 for $29.99 (the Fortnite Wiki's Item Shop History and
// Darkfire Bundle): the Dark Power Chord, Molten Omen and Shadow Ark outfits, each with its back bling, pickaxe and wrap, and the
// Unification emote (EID_DarkFireLegends).
const darkfireBundle = {
  ...pack(0, 0, 2999),
  offerId: "core_bundle_br_darkfire",
  title: "Darkfire Bundle",
  description: "Dark Power Chord, Molten Omen and Shadow Ark outfits with their back blings, pickaxes and wraps, and the Unification emote",
  shortDescription: offerHeading("Embrace your dark side, heat up the battle and slip into the shadows with the Darkfire Bundle.",
    "Includes legendary outfits/back blings, epic wraps, rare dual pickaxes and an emote (in Battle Royale & Creative only):"),
  displayAssetPath: displayAsset("DA_Featured_DarkFireBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 9901083,
  metaInfo: {},
  season: 11,
  firstBuild: 9901083,
  sold: [{ season: 11, from: Date.UTC(2019, 10, 5), until: Date.UTC(2020, 0, 21) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_574_Athena_Commando_F_CubeRockerPunk", "AthenaCharacter:CID_517_Athena_Commando_M_DarkEagleFire",
    "AthenaCharacter:CID_510_Athena_Commando_F_AngelEclipse", "AthenaBackpack:BID_374_CubeRockerPunk_Female", "AthenaBackpack:BID_347_DarkEagleFire",
    "AthenaBackpack:BID_341_AngelEclipse", "AthenaPickaxe:Pickaxe_ID_258_RockerPunkCube1H", "AthenaPickaxe:Pickaxe_ID_261_DarkEagleFire1H",
    "AthenaPickaxe:Pickaxe_ID_260_AngelEclipse1H", "AthenaItemWrap:Wrap_127_FragmentedGlow", "AthenaItemWrap:Wrap_129_FragmentedGlowFire",
    "AthenaItemWrap:Wrap_128_FragmentedGlowEclipse", "AthenaDance:EID_DarkFireLegends"]
};
// The Iris Pack (Core-Backend #534) is Chapter 2 Season 2's starter pack: the Iris outfit (CID_674_Athena_Commando_F_HoodieBandit),
// the Roundabout back bling (BID_457_HoodieBandit) and the Pop Axe pickaxe (Pickaxe_ID_343_HoodieBanditFemale), all Rare, of the
// Clear Sight set, with 600 V-Bucks for $4.99, one per account (the Fortnite Wiki's The Iris Pack: added in Update v12.00, released 25
// February 2020; its Item Shop History lists it under Limited Time Offers from that day, the day after The Wavebreaker Pack's last, to
// 16 June, the season's end). 12.00's (CL-11556442) data has the three cosmetics, and 12.21's (CL-12353830) paks the pack's own display
// asset, DA_Featured_HoodieBandit_Bundle (a FortMtxOfferData: "Keep the competition in your sights with the Iris Pack.", 600 V-Bucks,
// Iris with its additional style). So, as the packs before it, it is offered on every Season 12 build, for the whole season.
// Its title is "Iris Pack", as Epic's details screen read it (MrPodge6's 12.10/12.21 screenshot on #548: "IRIS PACK") and its
// display asset names it.
const irisPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s12",
  title: "Iris Pack",
  description: "Iris outfit, Roundabout back bling, Pop Axe pickaxe and 600 V-Bucks",
  shortDescription: offerHeading("Keep the competition in your sights with the Iris Pack.", "Includes the following:"),
  displayAssetPath: displayAsset("DA_Featured_HoodieBandit_Bundle"),
  displayAssetDetails: true,
  displayAssetFrom: 12353830,
  season: 12,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_674_Athena_Commando_F_HoodieBandit", "AthenaBackpack:BID_457_HoodieBandit",
    "AthenaPickaxe:Pickaxe_ID_343_HoodieBanditFemale"]
};
// The Yellowjacket Pack is Chapter 2 Season 3's starter pack: the Yellowjacket outfit (CID_749_Athena_Commando_F_GraffitiAssassin), the
// Backstabber back bling (BID_513_GraffitiAssassin) and the Venom Blade pickaxe (Pickaxe_ID_391_GraffitiAssassinFemale) with 600
// V-Bucks. Its contents and text are its own display asset's in 13.00's (CL-13649278) paks, DA_Featured_GraffitiAssassin_Bundle (a
// FortMtxOfferData). As the packs before it, it costs $4.99 (the starter packs' price then; the asset has none) and is offered on
// every Season 13 build, for the whole season.
const yellowjacketPack = {
  ...pack(600, 100, 499),
  offerId: "core_starter_br_s13",
  title: "Yellowjacket Pack",
  description: "Yellowjacket outfit, Backstabber back bling, Venom Blade pickaxe and 600 V-Bucks",
  shortDescription: offerHeading("Like a stinger, her fashion sense is always on point.", "Includes the following:"),
  displayAssetPath: displayAsset("DA_Featured_GraffitiAssassin_Bundle"),
  displayAssetDetails: true,
  displayAssetFrom: 13649278,
  season: 13,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_749_Athena_Commando_F_GraffitiAssassin", "AthenaBackpack:BID_513_GraffitiAssassin",
    "AthenaPickaxe:Pickaxe_ID_391_GraffitiAssassinFemale"]
};
// The Summer Legends Pack is Update v13.30's: the Tropical Punch Zoey, Unpeely and Summer Fable outfits with their back blings, Sour
// Swirl, Banana Cabana and Trapper Pack, without V-Bucks. Its contents and text are its own display asset's in 13.30's (CL-13884634)
// paks, DA_Featured_SummerLegendsBundle (a FortMtxOfferData). The Fortnite Wiki's Item Shop History lists it under Limited Time Offers
// from 29 July to 11 August 2020; $19.99 is the press's price of its first days (🟡 a later guide says $15.99; the asset has none).
const summerLegendsPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_summerlegends",
  title: "Summer Legends Pack",
  description: "Tropical Punch Zoey, Unpeely and Summer Fable outfits with their back blings",
  shortDescription: offerHeading("Grab your tropical drink, apply suntan lotion and sport your favorite sunnies because it's time to chill with the "
    + "Summer Legends!", "Includes the following cosmetics:"),
  displayAssetPath: displayAsset("DA_Featured_SummerLegendsBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 13884634,
  metaInfo: {},
  season: 13,
  firstBuild: 13884634,
  sold: [{ season: 13, from: Date.UTC(2020, 6, 29), until: Date.UTC(2020, 7, 12) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_811_Athena_Commando_F_CandySummer", "AthenaBackpack:BID_564_CandySummer",
    "AthenaCharacter:CID_814_Athena_Commando_M_BananaSummer", "AthenaBackpack:BID_568_BananaSummer",
    "AthenaCharacter:CID_812_Athena_Commando_F_RedRidingSummer", "AthenaBackpack:BID_565_RedRidingSummer"]
};
// The Derby Dynamo Challenge Pack is Update v13.40's: the Derby Dynamo outfit with its built-in emote and the Quad Roller back bling, with
// challenges that earn up to 1,500 V-Bucks (BundleSchedule_Styles_TripleScoop, profiles/challenges.js styleSchedules). Its contents and text
// are its own display asset's in 13.40's (CL-14113327) paks, DA_Featured_TripleScoopBundle (a FortMtxOfferData). The Fortnite Wiki has it out
// on 20 August 2020 (UTC) for $11.99 (🟡 some press said $14.99, the price such packs had before that month's cut). 🟡 Its last day wasn't
// found: Core sells it to the season's end.
const derbyDynamoPack = {
  ...pack(0, 0, 1199),
  offerId: "core_bundle_br_derbydynamo",
  title: "Derby Dynamo Challenge Pack",
  description: "Derby Dynamo outfit and Quad Roller back bling",
  shortDescription: offerHeading("Roll through the competition with the Derby Dynamo Challenge pack. Get the Derby Dynamo Outfit with Built-In-Emote, "
    + "Quad Roller Back Bling, and complete Quick Challenges to earn up to 1,500 V-Bucks!", "This pack contains:"),
  displayAssetPath: displayAsset("DA_Featured_TripleScoopBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 14113327,
  metaInfo: {},
  season: 13,
  firstBuild: 14113327,
  sold: [{ season: 13, from: Date.UTC(2020, 7, 20), until: Date.UTC(2020, 7, 27) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_833_Athena_Commando_F_TripleScoop", "AthenaBackpack:BID_587_TripleScoop"]
};
// The Corrupted Legends Pack is Update v14.10's: the Corrupted Arachne, Corrupted Insight and Corrupted Shogun outfits with their back blings,
// without V-Bucks. Its contents and text are its own display asset's in 14.10's (CL-14312695) paks, DA_Featured_CorruptedLegendsBundle (a
// FortMtxOfferData). On sale from 22 September 2020 for $15.99 (The SportsRush). 🟡 Its last day wasn't found: Core sells it to the season's end.
const corruptedLegendsPack = {
  ...pack(0, 0, 1599),
  offerId: "core_bundle_br_corruptedlegends",
  title: "Corrupted Legends Pack",
  description: "Corrupted Arachne, Corrupted Insight and Corrupted Shogun outfits with their back blings",
  shortDescription: offerHeading("What is your chaotic alignment? How will you balance the scales? This pack's cosmetics come with a slider that allows "
    + "you to tune how corrupted your outfit is!", "Includes the following cosmetics:"),
  displayAssetPath: displayAsset("DA_Featured_CorruptedLegendsBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 14312695,
  metaInfo: {},
  season: 14,
  firstBuild: 14312695,
  sold: [{ season: 14, from: Date.UTC(2020, 8, 22), until: Date.UTC(2020, 11, 2) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_852_Athena_Commando_F_BlackWidowCorrupt", "AthenaBackpack:BID_606_BlackwidowFemale_Corrupt",
    "AthenaCharacter:CID_853_Athena_Commando_F_SniperHoodCorrupt", "AthenaBackpack:BID_607_SniperHoodFemale_Corrupt",
    "AthenaCharacter:CID_854_Athena_Commando_M_SamuraiUltraArmorCorrupt", "AthenaBackpack:BID_608_SamuraiArmorUltra_Corrupt"]
};
// The Bassassin Challenge Pack (Core-Backend #534): the Contract Giller outfit (CID_722_Athena_Commando_M_TeriyakiFishAssassin) and the
// Dorsal Destroyer back bling (BID_496_TeriyakiFishAssassin), both Rare, of the Fish Clipper set, for $9.99, with challenges that earn
// up to 1,000 V-Bucks (the Fortnite Wiki: released 26 March 2020; its Item Shop History lists the "Bassassin Quest Pack" under Limited
// Time Offers from that day to 7 April). 12.10's (CL-11883027) data is the first with both cosmetics, but Epic sold it from 26 March, so
// only 12.21 (CL-12353830, released 24 March) offers it, while the season's replay stands in those days.
// - Its challenges are Contract Giller's BundleSchedule_Styles_AgentFishstick (12.10's data on; profiles/challenges.js styleSchedules),
//   given with the outfit: at the purchase's verification (VerifyRealMoneyPurchase, Core-Backend #564), else at the next login.
// - Its display asset is DA_Featured_S12ChallengePack (Core-Backend #564), a FortMtxOfferData in 12.21's (pakchunk0's asset registry)
//   and 12.30's paks: "BASSASSIN CHALLENGE PACK", the CID-722 -Bling tile and -Details images, and the outfit, back bling and
//   challenges as its DetailsAttributes. StoreMain_RMT_OfferDetails draws only the display asset, so without it (Core's offer had
//   none and listed its cosmetics as grants instead) the details screen was empty: a blue background and a white square.
const bassassinPack = {
  ...pack(0, 0, 999),
  offerId: "core_bundle_br_bassassin",
  title: "Bassassin Challenge Pack",
  description: "Contract Giller outfit and Dorsal Destroyer back bling",
  shortDescription: offerHeading("As a Bassassin, it pays to be cold-blooded. Get the Contract Giller Outfit, Dorsal Destroyer Back Bling, "
    + "and complete Daily Assignments to earn up to 1,000 V-Bucks!", "This pack contains:"),
  displayAssetPath: displayAsset("DA_Featured_S12ChallengePack"),
  displayAssetDetails: true,
  displayAssetFrom: 12353830,
  metaInfo: {},
  season: 12,
  firstBuild: 12353830,
  sold: [{ season: 12, from: Date.UTC(2020, 2, 26), until: Date.UTC(2020, 3, 8) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_722_Athena_Commando_M_TeriyakiFishAssassin", "AthenaBackpack:BID_496_TeriyakiFishAssassin"]
};
// The Deep Freeze Bundle (Core-Backend #356) is a Season 6 real-money pack: the Frostbite outfit
// (CID_261_Athena_Commando_M_RaptorArcticCamo), the Freezing Point back bling (BID_142_RaptorArcticCamo), the Chill-Axe
// pickaxe (Pickaxe_ID_097_RaptorArcticCamo) and the Cold Front glider (Glider_ID_074_RaptorArcticCamo) with 1,000 V-Bucks
// for $14.99 (the wiki's Deep Freeze Bundle page, ID Pack_DeepFreeze). Epic put it in the store on 14 November 2018 (Update
// v6.30) and took it out after 23 January 2019, past Season 6's end (Epic's tweet of 18 January said "leaves the store after
// January 21", but the wiki's Item Shop History lists it on 21, 22 and 23 January and not on the 24th; EA36-OGFN's report
// on #356 gives the 23rd), so on 6.20 to 6.22 (released before it) it is on sale from 14 November on the season's replay (store/itemshop.js seasonMoment), and on 6.30 and 6.31 (released on that day and after) whatever day the replay stands at, to its end.
// 6.20's to 6.31's paks (CL-4497486 to CL-4573279) all hold the four cosmetics and the bundle's featured display asset
// (DA_Featured_CID_TBD_Athena_Commando_M_RaptorArcticCamo_Bundle, a FortMtxOfferData); 6.00's and 6.10's don't have the
// cosmetics. It is bought once per account, as the starter packs.
const deepFreezeBundle = {
  ...pack(1000, 0, 1499),
  offerId: "core_bundle_br_deepfreeze",
  title: "Deep Freeze Bundle",
  description: "Frostbite outfit, Freezing Point back bling, Chill-Axe pickaxe, Cold Front glider and 1,000 V-Bucks",
  displayAssetPath: displayAsset("DA_Featured_CID_TBD_Athena_Commando_M_RaptorArcticCamo_Bundle"),
  displayAssetFrom: 4497486,
  season: 6,
  sold: [{ season: 6, from: Date.UTC(2018, 10, 14), until: Date.UTC(2019, 0, 24) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_261_Athena_Commando_M_RaptorArcticCamo", "AthenaBackpack:BID_142_RaptorArcticCamo",
    "AthenaPickaxe:Pickaxe_ID_097_RaptorArcticCamo", "AthenaGlider:Glider_ID_074_RaptorArcticCamo"]
};
// The Founder's Packs' sale (Core-Backend #300). Update v5.00's notes: from 17 July the Super Deluxe and Limited Founders
// packs go on sale again. They are the Store tab's other storefront, FoundersPack (StoreMain_Root's StorefrontNames, 5.0's
// still ["FoundersPack", "CurrencyStorefront"]), real-money offers bought through the same purchase flow as the V-Bucks
// packs. 5.0's paks have each offer's art as a FortMtxOfferData: DA_FoundersPack_<n> for an edition bought outright and
// DA_FoundersPack_<from>_<to> for an upgrade (1_3, 2_3, 1_4, 2_4, 3_4), whose details list what the upgrade adds. So the
// account is offered the two editions above its own (profiles/founders.js foundersEditionOf): outright without one, else
// as the upgrade from its edition. Buying one raises the edition as the admin panel does (setFoundersEdition, on 5.0's
// data, whose quests give Legendary Troll Stash Llama tokens instead of friend codes). Only on 5.0 and later.
// 🟡 Prices: Epic's list prices in US dollars (Standard 39.99, Deluxe 59.99, Super Deluxe 89.99, Limited 149.99), an
// upgrade the difference; the sale's own discounts aren't recorded.
export const foundersStorefront = "FoundersPack";
export const foundersSaleBuild = 4204761;
const foundersDataBuild = "4214610";
const foundersListPrice = { 0: 0, 1: 3999, 2: 5999, 3: 8999, 4: 14999 };
const foundersOnSale = [3, 4];
const foundersPackOffer = (from, to) => {
  const name = foundersEditions[to - 1].name;
  return {
    offerId: `core_founders_${from}_${to}`,
    title: from ? `Founder's Pack: ${foundersEditions[from - 1].name} to ${name} Upgrade` : `Founder's Pack: ${name} Edition`,
    description: from ? `Upgrades your Founder's Pack to the ${name} Edition` : `The ${name} Edition Founder's Pack`,
    price: foundersListPrice[to] - foundersListPrice[from],
    currencyCode: "USD",
    displayAssetPath: displayAsset(from ? `DA_FoundersPack_${from}_${to}` : `DA_FoundersPack_${to}`),
    metaInfo: {},
    grants: [],
    foundersFrom: from,
    foundersEdition: to
  };
};
const foundersPackOffers = foundersOnSale.flatMap((to) => [0, 1, 2, 3].filter((from) => from < to).map((from) => foundersPackOffer(from, to)));

// Season 7 to 11's other real-money packs (Core-Backend #563, DionVF's list): Epic's Store tab and Limited Time Offers packs that
// Core lacked. Each is sold on its own season's builds from its release day (store/itemshop.js seasonMoment, as the packs above),
// and the admin panel can offer it as an extra pack on later builds. 🟡 When Epic took each out isn't recorded here: the season's end.
// Prices are the launch prices the news of the day gave in US dollars (later re-releases were cheaper). The display assets are
// 12.30's paks' (FModel, Catalog/DisplayAssets); a bundle's own DA_Featured_*Bundle is named from the first build whose data has all
// of its cosmetics (🟡 that build's paks weren't opened for it: the assets were made for the pack's release, like the bundles above).
// Their outfits' challenges (Fallen Love Ranger, Inferno, P-1000) are given with the outfit (profiles/challenges.js styleSchedules).
//
// The Frozen Legends Pack (Season 7, 24 December 2018, $24.99): Frozen Raven, Frozen Red Knight and Frozen Love Ranger with the
// Frozen Iron Cage, Frozen Red Shield and Frozen Love Wings back blings. Its own DA_Featured_Athena_FrozenLegends has the text and
// the list (ShortDescription, DetailsAttributes).
const frozenLegendsPack = {
  ...pack(0, 0, 2499),
  offerId: "core_bundle_br_frozenlegends",
  title: "Frozen Legends Pack",
  description: "Frozen Raven, Frozen Red Knight and Frozen Love Ranger outfits with their back blings",
  shortDescription: offerHeading("Stay frosty this season with the Frozen Legends pack!", "Includes:"),
  displayAssetPath: displayAsset("DA_Featured_Athena_FrozenLegends"),
  displayAssetDetails: true,
  displayAssetFrom: 4629139,
  metaInfo: {},
  season: 7,
  sold: [{ season: 7, from: Date.UTC(2018, 11, 24) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_293_Athena_Commando_M_RavenWinter", "AthenaCharacter:CID_294_Athena_Commando_F_RedKnightWinter",
    "AthenaCharacter:CID_295_Athena_Commando_M_CupidWinter", "AthenaBackpack:BID_166_RavenWinterMale",
    "AthenaBackpack:BID_167_RedKnightWinterFemale", "AthenaBackpack:BID_168_CupidWinterMale"]
};
// The Fallen Love Ranger Challenge Pack (Season 7, 15 February 2019, $19.99): the outfit, the Fallen Wings back bling and the
// Fallen Love Ranger Challenges (BundleSchedule_Styles_CupidDark, 2,000 V-Bucks). Art: the outfit's featured display asset, which
// has the pack's text, list and Upsell colours in 12.40's and 12.41's paks (Core-Backend #563c; 🟡 earlier builds' not opened).
const fallenLoveRangerPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_fallenloveranger",
  title: "Fallen Love Ranger Challenge Pack",
  description: "Fallen Love Ranger outfit, Fallen Wings back bling and the Fallen Love Ranger Challenges",
  shortDescription: offerHeading("Take on the challenges issued by the Fallen Love Ranger and earn up to 2,000 V-Bucks! ", "This pack contains:"),
  displayAssetPath: displayAsset("DA_Featured_CID_343_Athena_Commando_M_CupidDark"),
  displayAssetDetails: true,
  metaInfo: {},
  season: 7,
  challenges: "Fallen Love Ranger",
  sold: [{ season: 7, from: Date.UTC(2019, 1, 15) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_343_Athena_Commando_M_CupidDark", "AthenaBackpack:BID_208_CupidDarkMale"]
};
// The Lava Legends Pack (Season 8, Update v8.20's Store tab pack, 29 March 2019, $19.99): Molten Battle Hound and Molten Valkyrie with
// the Molten Crested Cape and Molten Valkyrie Wings back blings, and the Lavawing glider. Its DA_Featured_LavaLegendsBundle has the
// text, list and Upsell colours from 12.41's paks (12.40's has only the art; Core-Backend #563c).
const lavaLegendsPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_lavalegends",
  title: "Lava Legends Pack",
  description: "Molten Battle Hound and Molten Valkyrie outfits with their back blings, and the Lavawing glider",
  shortDescription: offerHeading("Bring the heat this season with the Lava Legends pack!", "Includes the following cosmetics:"),
  displayAssetPath: displayAsset("DA_Featured_LavaLegendsBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 5625478,
  metaInfo: {},
  season: 8,
  sold: [{ season: 8, from: Date.UTC(2019, 2, 29) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_379_Athena_Commando_M_BattleHoundFire", "AthenaCharacter:CID_380_Athena_Commando_F_DarkViking_Fire",
    "AthenaBackpack:BID_243_BattleHoundFire", "AthenaBackpack:BID_244_DarkVikingFire", "AthenaGlider:Glider_ID_134_DarkVikingFire"]
};
// Inferno's Challenge Pack (Season 8, 30 April 2019, $19.99, "the same as the Fallen Love Ranger's"): the Inferno outfit and the
// Inferno Challenges (BundleSchedule_Styles_RedSuitGuy: V-Bucks, the Crimson Scythe pickaxe and the Burnmark wrap).
const infernoPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_inferno",
  title: "Inferno's Challenge Pack",
  description: "Inferno outfit and the Inferno Challenges",
  displayAssetPath: displayAsset("DA_Featured_CID_370_Athena_Commando_M_EvilSuit"),
  metaInfo: {},
  season: 8,
  challenges: "Inferno",
  sold: [{ season: 8, from: Date.UTC(2019, 3, 30) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_370_Athena_Commando_M_EvilSuit"]
};
// The Shadows Rising Pack (Season 9, 27 June 2019 worldwide, $19.99): Shadow Skully, Shadowbird and Perfect Shadow with the Stark
// Satchel, Shadowbird Wings and Perfect Wings back blings, and the Array wrap (DA_Featured_EclipseBundle).
const shadowsRisingPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_shadowsrising",
  title: "Shadows Rising Pack",
  description: "Shadow Skully, Shadowbird and Perfect Shadow outfits with their back blings, and the Array wrap",
  displayAssetPath: displayAsset("DA_Featured_EclipseBundle"),
  displayAssetFrom: 6822798,
  metaInfo: {},
  season: 9,
  sold: [{ season: 9, from: Date.UTC(2019, 5, 27) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_439_Athena_Commando_F_SkullBriteEclipse", "AthenaCharacter:CID_437_Athena_Commando_F_AztecEclipse",
    "AthenaCharacter:CID_438_Athena_Commando_M_WinterGhoulEclipse", "AthenaBackpack:BID_285_SkullBriteEclipse",
    "AthenaBackpack:BID_287_AztecFemaleEclipse", "AthenaBackpack:BID_286_WinterGhoulMaleEclipse", "AthenaItemWrap:Wrap_081_Blackout2"]
};
// The Dark Reflections Pack (Season X, 11 September 2019, the Xbox store's date): Dark Wild Card, Dark Red Knight and Dark Jonesy, the
// Wild Cube and Dark Shield back blings and the Dark Axe pickaxe (DA_Featured_CubePaintBundle). 🟡 $19.99, as the packs of its kind
// then; later listings give $15.99.
const darkReflectionsPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_darkreflections",
  title: "Dark Reflections Pack",
  description: "Dark Wild Card, Dark Red Knight and Dark Jonesy outfits, Wild Cube and Dark Shield back blings and the Dark Axe pickaxe",
  displayAssetPath: displayAsset("DA_Featured_CubePaintBundle"),
  displayAssetFrom: 8456527,
  metaInfo: {},
  season: 10,
  sold: [{ season: 10, from: Date.UTC(2019, 8, 11) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_511_Athena_Commando_M_CubePaintWildCard", "AthenaCharacter:CID_512_Athena_Commando_F_CubePaintRedKnight",
    "AthenaCharacter:CID_513_Athena_Commando_M_CubePaintJonesy", "AthenaBackpack:BID_344_CubeWildCard", "AthenaBackpack:BID_343_CubeRedKnight",
    "AthenaPickaxe:Pickaxe_ID_263_JonesyCube"]
};
// The Batman Caped Crusader Pack (Season X, 21 September 2019, $19.99): the Batman Comic Book and The Dark Knight Movie outfits with
// their cape and cloak, the Batman Pickaxe and the Batwing glider. 🟡 Its art: DA_Featured_BlackMondayBundle_6W4X3, the Batman
// collaboration's (codename BlackMonday) one large bundle asset, the pack's by its BlackMonday tile and details images.
const batmanPack = {
  ...pack(0, 0, 1999),
  offerId: "core_bundle_br_batman",
  title: "Batman Caped Crusader Pack",
  description: "Batman Comic Book and The Dark Knight Movie outfits with their cape and cloak, the Batman Pickaxe and the Batwing glider",
  displayAssetPath: displayAsset("DA_Featured_BlackMondayBundle_6W4X3"),
  displayAssetFrom: 8723043,
  metaInfo: {},
  season: 10,
  sold: [{ season: 10, from: Date.UTC(2019, 8, 21) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_528_Athena_Commando_M_BlackMondayHouston_7DGBT", "AthenaCharacter:CID_529_Athena_Commando_M_BlackMondayKansas_HWD90",
    "AthenaBackpack:BID_362_BlackMondayHouston_2I53G", "AthenaBackpack:BID_360_BlackMondayKansas_VCZ9M",
    "AthenaPickaxe:Pickaxe_ID_277_BlackMondayMale_5TLSD", "AthenaGlider:Glider_ID_178_BlackMondayMale_03M3E"]
};
// P-1000's Challenge Pack (Season X, 27 September 2019 worldwide, $14.99): the P-1000 outfit (Peely Pulse, its built-in emote, comes
// with it) and the P-1000 Challenges (BundleSchedule_Styles_PeelyMech, V-Bucks), DA_Featured_PeelyMechBundle.
const p1000Pack = {
  ...pack(0, 0, 1499),
  offerId: "core_bundle_br_p1000",
  title: "P-1000's Challenge Pack",
  description: "P-1000 outfit and the P-1000 Challenges",
  displayAssetPath: displayAsset("DA_Featured_PeelyMechBundle"),
  displayAssetFrom: 8569414,
  metaInfo: {},
  season: 10,
  challenges: "P-1000",
  sold: [{ season: 10, from: Date.UTC(2019, 8, 27) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_534_Athena_Commando_M_PeelyMech"]
};
// The Polar Legends Pack (Chapter 2 Season 1, 24 December 2019, Epic's news of that day; $24.99): Frozen Nog Ops, Frozen Fishstick,
// Codename E.L.F. with the E.L.F. Shield, The Devourer with Castle Peaks. Its own DA_Featured_PolarLegendsBundle has the text and the
// list. 🟡 The "+ style" of its list (the E.L.F.'s and The Devourer's) come with the items' own variants, not as separate tokens.
const polarLegendsPack = {
  ...pack(0, 0, 2499),
  offerId: "core_bundle_br_polarlegends",
  title: "Polar Legends Pack",
  description: "Frozen Nog Ops, Frozen Fishstick, Codename E.L.F. and The Devourer outfits, the E.L.F. Shield and Castle Peaks back blings",
  shortDescription: offerHeading("Put the competition on ice with the Polar legends pack.", "Includes the following cosmetics:"),
  displayAssetPath: displayAsset("DA_Featured_PolarLegendsBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 10708866,
  metaInfo: {},
  season: 11,
  // Its return in Season 15: the Fortnite Wiki's shop pages of 16 December 2020 to 5 January 2021.
  sold: [{ season: 11, from: Date.UTC(2019, 11, 24) }, { season: 15, from: Date.UTC(2020, 11, 16), until: Date.UTC(2021, 0, 6) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_653_Athena_Commando_F_UglySweaterFrozen", "AthenaCharacter:CID_656_Athena_Commando_M_TeriyakiFishFreezerBurn",
    "AthenaCharacter:CID_051_Athena_Commando_M_HolidayElf", "AthenaBackpack:BID_445_Elf", "AthenaCharacter:CID_644_Athena_Commando_M_Cattus",
    "AthenaBackpack:BID_442_Cattus"]
};

// The Metal Team Leader Pack (13.20, CL-13777676; $19.99): Save the World with the pack's hero, weapon, outfit, back bling and
// challenges (profiles/founders.js givePackSeriesPack), bought by whoever wants it as the other packs. With the end of early
// access (30 June 2020) the Founder's Packs left the store and the Pack Series was the only way to buy Save the World, so from 13.20
// this storefront sells it in their place. 🟡 On all of 13.20 (Epic's report says from "Thursday").
// FoundersPack is in Save the World's Store tab alone: 13.20's and 13.30's StoreDisplayData lists FoundersPack and
// CurrencyStorefront there (CampaignRMTStorefrontNames), only CurrencyStorefront in Battle Royale's (AthenaRMTStorefrontNames),
// whose every offer is a V-Bucks tile (13.20 GetFortStoreOfferType 0xffff800881c4f3e0: "0 V-BUCKS" for a pack, #497). So Battle
// Royale sells it in the item shop's Limited Time Offers (BRStarterKits), as the other packs with cosmetics. 🟡 That placement is
// a best guess: its asset has the heading, legal text and colours that section's details screen reads, but no DetailsAttributes,
// and no dated source for Epic's catalog was found. The two entries are one offer, with one offer id: 13.20's client walks every
// storefront's offers for an id and buys the first (0xffff80087da90bc0, PurchaseRealMoneyCatalogEntry 0xffff80087ecc5350), prices
// each copy (0xffff80087da9e340) and checks each one's requirements, so both go once it is bought.
const metalTeamLeaderPack = {
  ...pack(0, 0, 1999),
  offerId: "core_stw_metalteamleader",
  title: "Metal Team Leader Pack",
  description: "Save the World with the Metal Team Leader hero, the Papa Bear weapon schematic, the Metal Team Leader outfit, the Warning Bow back bling and the Metal Team Leader Challenges",
  displayAssetPath: displayAsset("DA_Featured_FuzzyBearTeddyBundle"),
  metaInfo: {},
  packSeries: { build: packSeriesBuild, quest: metalTeamLeaderPackQuest },
  replacedBy: "core_stw_samuraiscrapper",
  oncePerAccount: true
};

// The Samurai Scrapper Pack, the second of the Pack Series: on sale from 8 September 2020 (the Fortnite Wiki, Dexerto) for $15.99 (the Fortnite
// Wiki, Pro Game Guides; one site says $19.99), in the Metal Team Leader Pack's place. Epic's news of 18 November 2020 replaced it with the
// Powerhouse Pack from 19 November, after 14.50 (CL-14643651): 14.50 has that pack's hero, weapon and quests (STWStarterBundle03), but no store art for it.
const samuraiScrapperPack = {
  ...pack(0, 0, 1599),
  offerId: "core_stw_samuraiscrapper",
  title: "Samurai Scrapper Pack",
  description: "Save the World with the Samurai Scrapper hero, the Scrapper Spear weapon schematic, the Samurai Scrapper outfit, the Scrapper Sashimono back bling and the Samurai Scrapper Challenges",
  displayAssetPath: displayAsset("DA_Featured_JunkSamuraiBundle"),
  metaInfo: {},
  packSeries: { build: samuraiScrapperPackBuild, quest: samuraiScrapperPackQuest },
  replacedBy: "core_stw_powerhouse",
  season: 14,
  sold: [{ season: 14, from: Date.UTC(2020, 8, 8) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_838_Athena_Commando_M_JunkSamurai", "AthenaBackpack:BID_592_JunkSamurai"]
};

// The Powerhouse Pack, the third: Epic's news of 18 November 2020, on sale from the 19th in the Samurai Scrapper Pack's place, with the outfit and the
// Power Pack back bling. 🟡 No source found has its price: the last pack's. 🟡 On all of 14.60, which came out the day before.
// Season 15 goes on with it: 15.00's and 15.10's paks have no later pack's store art, only the fourth's quests (STWStarterBundle04, from 15.10), and that one
// came on 25 January 2021.
const powerhousePack = {
  ...pack(0, 0, 1599),
  offerId: "core_stw_powerhouse",
  title: "Powerhouse Pack",
  description: "Save the World with the Powerhouse hero, the Lectro Shock Rifle schematic, the Powerhouse outfit, the Power Pack back bling and the Powerhouse Challenges",
  displayAssetPath: displayAsset("DA_Featured_VindertechSoldierPack"),
  metaInfo: {},
  packSeries: { build: powerhousePackBuild, quest: powerhousePackQuest },
  season: 14,
  sold: [{ season: 14 }, { season: 15 }],
  replacedBy: "core_stw_machinistmina",
  firstBuild: powerhousePackBuild,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_932_Athena_Commando_M_Shockwave", "AthenaBackpack:BID_649_Shockwave"]
};

// The Machinist Mina Pack, the fourth: Epic's news of 21 January 2021, on sale from Monday, 25 January, 7 PM ET, for $15.99 (the Fortnite Wiki, Sportskeeda), in
// the Powerhouse Pack's place, with the outfit and the Tankbuilt Loader back bling.
const machinistMinaPack = {
  ...pack(0, 0, 1599),
  offerId: "core_stw_machinistmina",
  title: "Machinist Mina Pack",
  description: "Save the World with the Machinist Mina hero, the Zap-O-Max trap schematic, the Machinist Mina outfit, the Tankbuilt Loader back bling and the Machinist Mina Challenges",
  displayAssetPath: displayAsset("DA_Featured_MechaConstructorBundle"),
  metaInfo: {},
  packSeries: { build: machinistMinaPackBuild, quest: machinistMinaPackQuest },
  season: 15,
  sold: [{ season: 15, from: Date.UTC(2021, 0, 26) }],
  firstBuild: machinistMinaPackBuild,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_973_Athena_Commando_F_Mechstructor", "AthenaBackpack:BID_671_Mechstructor"]
};

// The Diamond Diva Pack (Chapter 2 Season 5, 8 December 2020, $3.99; Fortnite.GG): 600 V-Bucks, the Diamond Diva outfit, the Shine Pack back
// bling and the 6-Carat Cutter pickaxe. Its own DA_Featured_IceRaiderPack, new in 15.00, has that list and the text. 🟡 The day it left isn't recorded.
const diamondDivaPack = {
  ...pack(600, 100, 399),
  offerId: "core_starter_br_s15",
  title: "The Diamond Diva Pack",
  description: "Diamond Diva outfit, Shine Pack back bling, 6-Carat Cutter pickaxe and 600 V-Bucks",
  shortDescription: offerHeading("Shine like a diamond with the Diamond Diva pack.", "Includes the following:"),
  displayAssetPath: displayAsset("DA_Featured_IceRaiderPack"),
  displayAssetDetails: true,
  displayAssetFrom: 14835335,
  metaInfo: {},
  season: 15,
  sold: [{ season: 15, from: Date.UTC(2020, 11, 8) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_936_Athena_Commando_F_RaiderSilver", "AthenaBackpack:BID_652_RaiderSilverFemale", "AthenaPickaxe:Pickaxe_ID_503_RaiderSilverFemale"]
};
// The Last Laugh Bundle (17 November 2020 in stores, $29.99): The Joker, Poison Ivy and Midas Rex with their items and 1,000 V-Bucks. 15.00's
// paks are the first with its own asset, DA_Featured_LastLaughBundle, which has the text and the list, so Season 15 sells it. 🟡 The day it left
// isn't recorded.
const lastLaughBundle = {
  ...pack(1000, 0, 2999),
  offerId: "core_bundle_br_lastlaugh",
  title: "The Last Laugh Bundle",
  description: "The Joker, Poison Ivy and Midas Rex outfits with their back blings and pickaxes, the Pick a Card contrail and 1,000 V-Bucks",
  shortDescription: offerHeading("Genius comes in many forms - whether you're dangerously funny, creating havoc with wild plants, or flooding the island with "
    + "your best intentions; it often comes along with a companion: madness. Become everyone’s nemesis with The Last Laugh bundle!", "Includes:"),
  displayAssetPath: displayAsset("DA_Featured_LastLaughBundle"),
  displayAssetDetails: true,
  displayAssetFrom: 14835335,
  metaInfo: {},
  season: 15,
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_922_Athena_Commando_M_ParcelPrank", "AthenaBackpack:BID_581_ParcelPrankSurprise",
    "AthenaPickaxe:Pickaxe_ID_498_ParcelPrankHammerMale", "AthenaPickaxe:Pickaxe_ID_499_ParcelPrankMale", "AthenaSkyDiveContrail:Trails_ID_101_ParcelPrank",
    "AthenaCharacter:CID_921_Athena_Commando_F_ParcelPetal", "AthenaBackpack:BID_580_ParcelPetal", "AthenaPickaxe:Pickaxe_ID_497_ParcelPetalFemale",
    "AthenaCharacter:CID_923_Athena_Commando_M_ParcelGold", "AthenaBackpack:BID_582_ParcelGold", "AthenaPickaxe:Pickaxe_ID_496_ParcelGoldMale1H"]
};
// 15.10's (CL-14937640) two packs, their text and lists from their own assets, their first days from the Fortnite Wiki's shop pages. 🟡 Their prices: no
// source read gives December 2020's (the wiki has today's), so both have the Polar Legends Pack's $24.99.
const royaltyAndWarriorsPack = {
  ...pack(0, 0, 2499),
  offerId: "core_bundle_br_royaltywarriors",
  title: "Marvel: Royalty & Warriors Pack",
  description: "Black Panther, Captain Marvel and Taskmaster outfits with their back blings, pickaxes and gliders",
  shortDescription: offerHeading("Warriors can be formed for any reason, whether it be a king's responsibility, a soldier's duty or a hired gun's price.", "Includes the following cosmetics:"),
  displayAssetPath: displayAsset("DA_Featured_RoyaltyAndWarriors_RMT"),
  displayAssetDetails: true,
  displayAssetFrom: 14937640,
  metaInfo: {},
  season: 15,
  sold: [{ season: 15, from: Date.UTC(2020, 11, 22) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_986_Athena_Commando_M_PlumRetro_4AJA2", "AthenaBackpack:BID_685_PlumRetro_EY7ZM", "AthenaPickaxe:Pickaxe_ID_525_PlumRetro1H_3FBV3",
    "AthenaGlider:Glider_ID_267_PlumRetro_R2CYE", "AthenaCharacter:CID_975_Athena_Commando_F_Cherry_B8XN5", "AthenaBackpack:BID_682_CherryFemale_RXEIW",
    "AthenaPickaxe:Pickaxe_ID_517_CherryFemale_Z0S97", "AthenaGlider:Glider_ID_262_Cherry_Y3GIU", "AthenaCharacter:CID_988_Athena_Commando_M_Tiramisu_5KHZP",
    "AthenaBackpack:BID_686_TiramisuMale_1YMN4", "AthenaPickaxe:Pickaxe_ID_530_TiramisuMale1H_R94F2"]
};
const frostLegendsPack = {
  ...pack(0, 0, 2499),
  offerId: "core_bundle_br_frostlegends",
  title: "Frost Legends Pack",
  description: "Snow Drift, Snowheart and Frost Broker outfits, the Ice Kitsune, Frosty Fox and Wings of Frost back blings and three pickaxes",
  shortDescription: offerHeading("Winter's frostiest crew drifts into battle with the Frost Legends bundle.", "Includes the following cosmetics:"),
  displayAssetPath: displayAsset("DA_Featured_FrozenLegends3Bundle"),
  displayAssetDetails: true,
  displayAssetFrom: 14937640,
  metaInfo: {},
  season: 15,
  sold: [{ season: 15, from: Date.UTC(2020, 11, 25) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_982_Athena_Commando_M_DriftWinter", "AthenaBackpack:BID_680_DriftWinter", "AthenaBackpack:BID_681_DriftWinterFox",
    "AthenaPickaxe:Pickaxe_ID_519_DriftWinterMale1H", "AthenaCharacter:CID_983_Athena_Commando_F_CupidWinter", "AthenaBackpack:BID_683_CupidWinterFemale",
    "AthenaPickaxe:Pickaxe_ID_518_CupidWinterFemale1H", "AthenaCharacter:CID_987_Athena_Commando_M_Frostbyte", "AthenaPickaxe:Pickaxe_ID_522_FrostbyteMale"]
};
// The Golden Touch Quest Pack is Update v15.50's: the Marigold outfit, the Golden Gambit back bling and the Golden Daggers pickaxe, with quests
// that earn up to 1,500 V-Bucks (BundleSchedule_Styles_CatBurglar, profiles/challenges.js styleSchedules). Its contents and text are its own
// display asset's in 15.50's (CL-15526472) paks, DA_Featured_CatBurglar_Bundle (a FortMtxOfferData), which calls it a Challenge Pack; the Epic
// Games Store has it as Quest Pack. $11.99, out on 8 March 2021 (its consoles' store pages; Epic's post on 9 March UTC). Its later loading
// screen, The Golden Hour, is in no file of 15.50's.
const goldenTouchPack = {
  ...pack(0, 0, 1199),
  offerId: "core_bundle_br_goldentouch",
  title: "Golden Touch Quest Pack",
  description: "Marigold outfit, Golden Gambit back bling and Golden Daggers pickaxe",
  shortDescription: offerHeading("The femme fatale that fortune favored. Includes Outfit, Back Bling, Pickaxe, and Quests to earn up to 1,500 V-Bucks!",
    "This pack contains:"),
  displayAssetPath: displayAsset("DA_Featured_CatBurglar_Bundle"),
  displayAssetDetails: true,
  displayAssetFrom: 15526472,
  metaInfo: {},
  season: 15,
  firstBuild: 15526472,
  sold: [{ season: 15, from: Date.UTC(2021, 2, 9) }],
  oncePerAccount: true,
  cosmetics: ["AthenaCharacter:CID_A_034_Athena_Commando_F_CatBurglar", "AthenaBackpack:BID_711_CatBurglarFemale", "AthenaPickaxe:Pickaxe_ID_556_CatBurglarFemale1H"]
};
// Fortnite Crew (CoreV2 #1245), $11.99 a month from 2 December 2020. The client finds it by the id in its ItemShopConfiguration (SubscriptionOfferId, new in
// 15.00) whichever storefront has it, and shows Crew nowhere without it; metaInfo IsSubscription (UFortStoreFrontOfferInfo::IsSubscriptionOffer 0x5E2EFC0)
// makes the item shop's tile open the Crew screen, whose text is the page's "subscription" section (services/content/crew.js). It sits in
// BRStarterKits: the season's own storefront takes any other offer for the Battle Bundle (0x5D5EA70). Core takes no money.
// It gives each month's Crew Pack (store/crewsets.js) once per account: its cosmetics, 1,000 V-Bucks, and the season's Battle Pass, or 950
// V-Bucks for a player who has it. The purchase starts a membership (store/crew.js), whose member gets the later sets without buying them (giveCrewPack). The catalog lists the offer all season, bought or not: the
// Battle Pass tab shows its Fortnite Crew button (UBattlePassScreen 0x5D630C0) only while the catalog has the offer with a price (0xFE1DE0 asks 0xFE1280
// to keep one whose DenyOnFulfillment is met; the item shop's lister, 0x5A55720, leaves that one out). A client fetches the catalog before
// ClientQuestLogin, so what it lists can't wait for the membership record (settleCrewMembership). A second purchase of a set is refused.
export const crewPackOf = (set) => ({
  ...pack(set.vbucks, 0, 1199),
  offerId: set.offerId,
  catalogOfferId: crewOfferId,
  title: "Fortnite Crew",
  description: set.description,
  displayAssetPath: displayAsset(set.displayAsset),
  displayAssetFrom: set.displayAssetFrom,
  metaInfo: { IsSubscription: "true" },
  subscription: { battlePassRefund: set.battlePassRefund, tilePicture: Boolean(set.page.itemShopTileImageURL) },
  season: set.season,
  sold: crewSetSeasons(set).map((season) => ({ season })),
  oncePerAccount: true,
  get cosmetics() { return crewCosmeticsNow(set); }
});
const crewPacks = crewSets.map(crewPackOf);

export const realMoneyOffers = [pack(1000, 0, 999), pack(2800, 300, 2499), pack(5000, 1000, 3999), pack(7500, 1500, 5999), pack(13500, 3500, 9999), starterPack,
  wingmanPack, acePack, summitStrikerPack, cobaltPack, lagunaPack, wildePack, breakpointPack, redStrikePack, wavebreakerPack, deepFreezeBundle,
  finalReckoningPack, darkfireBundle, irisPack, yellowjacketPack, summerLegendsPack, derbyDynamoPack, corruptedLegendsPack, bassassinPack, frozenLegendsPack, fallenLoveRangerPack, lavaLegendsPack, infernoPack,
  shadowsRisingPack, darkReflectionsPack, batmanPack, p1000Pack, polarLegendsPack, metalTeamLeaderPack, samuraiScrapperPack, powerhousePack, machinistMinaPack,
  ...crewPacks, diamondDivaPack, lastLaughBundle, royaltyAndWarriorsPack, frostLegendsPack, goldenTouchPack, ...foundersPackOffers];

export const hasCurrencyStore = (changelist = currentBuild()) => Number(changelist) >= firstBuild;
export const findRealMoneyOffer = (offerId) => realMoneyOffers.find((offer) => offer.offerId === offerId);
// By the offer id the requesting build's catalog has: Crew's is the same every month.
export const findCatalogRealMoneyOffer = (offerId, now = new Date()) => findRealMoneyOffer(offerId === crewOfferId ? crewSetNow(now)?.offerId ?? offerId : offerId);

const key = crypto.randomBytes(32);
const signature = (offerId, accountId) => crypto.createHmac("sha256", key).update(`${offerId}\n${accountId}`).digest("base64url").slice(0, 32);
// The offer id is Core's own, or the client's (store/crewsets.js crewOfferId).
const tokenPattern = /^(core_[a-z0-9_]+|[0-9A-F]{32})\.([A-Za-z0-9-]{1,64})\.([A-Za-z0-9_-]{32})$/;

// The offer's app store id for an account: "<offerId>.<accountId>.<signature>", URL-safe as it goes into the purchase
// page's address unescaped ("&offers=%s").
export const appStoreIdOf = (offerId, accountId) => `${offerId}.${accountId}.${signature(offerId, accountId)}`;

// {offer, accountId} of an app store id this backend made, else null.
export function parseAppStoreId(appStoreId) {
  const match = tokenPattern.exec(String(appStoreId ?? ""));
  if (!match) return null;
  const [, offerId, accountId, given] = match;
  const offer = findRealMoneyOffer(offerId);
  const expected = Buffer.from(signature(offerId, accountId));
  if (!offer || !crypto.timingSafeEqual(expected, Buffer.from(given))) return null;
  return { offer, accountId };
}

// How many times the account's profile0 has had the offer fulfilled (its in_app_purchases).
export const purchaseCount = (profile0, offerId) => profile0?.stats?.attributes?.in_app_purchases?.fulfillmentCounts?.[offerId] ?? 0;

// Whether the offer is on sale to the account on the requesting build: a season's offer only on that season's builds that
// have its cosmetics, a one-per-account offer until it is bought. An offer sold in more than one season lists them
// ({season, unlessOffered}): a season whose builds sell another starter pack in its place, where they have that pack's
// cosmetics, offers it only on the builds without them. A window may also carry Epic's moments ({from, until}, UTC ms): it
// then holds while the season's replay stands inside them (store/itemshop.js seasonMoment), its {from} also holding on a build released on or after it (builds/detect.js releasedOn).
const hasCosmetics = (offer) => (offer.cosmetics ?? []).every((templateId) => lockerCosmeticId(templateId));
const onSale = (offer, now) => {
  if (!offer.season) return true;
  if (offer.firstBuild && Number(currentBuild()) < offer.firstBuild) return false;
  if (!namesAthenaBuild()) return false;
  const season = seasonNumber();
  return (offer.sold ?? [{ season: offer.season }]).some((window) => {
    if (window.season !== season || (window.unlessOffered && hasCosmetics(findRealMoneyOffer(window.unlessOffered)))) return false;
    if (window.from === undefined && window.until === undefined) return true;
    const moment = seasonMoment(now, null, season).getTime();
    // A build released on or after the window's start was never played before it: it sells at once, up to the window's end; not
    // one released after that end (11.11 and The Final Reckoning Pack).
    const released = releasedOn(currentBuild());
    const started = window.from === undefined || moment >= window.from || (released !== null && released >= window.from && !(released >= window.until));
    return started && (window.until === undefined || moment < window.until);
  });
};
// The Pack Series sells one pack at a time: a pack is gone once the next, or any after that, is on sale.
const isReplaced = (offer, now) => {
  const next = offer.replacedBy && findRealMoneyOffer(offer.replacedBy);
  return Boolean(next) && (onSale(next, now) || isReplaced(next, now));
};
const isListed = (offer, profile0, now = new Date()) => (onSale(offer, now) || extraPackOffered(offer))
  && inPackBuilds(offer)
  && hasCosmetics(offer)
  && (!offer.subscription || crewSetNow(now)?.offerId === offer.offerId)
  && (!offer.foundersEdition || (Number(currentBuild()) >= foundersSaleBuild && Number(currentBuild()) < packSeriesBuild))
  && (!offer.packSeries || Number(currentBuild()) >= offer.packSeries.build)
  && !isReplaced(offer, now)
  && (!offerBlocked(offer, profile0) || Boolean(offer.subscription));
export const isOffered = (offer, profile0, now = new Date()) => isListed(offer, profile0, now) && !offerBlocked(offer, profile0);

// Why the account can't buy the offer now, whatever the build (the purchase page has none), else null: a one-per-account
// offer it bought, a Pack Series pack it was given, a founder's pack whose edition it no longer starts from.
export function offerBlocked(offer, profile0) {
  if (offer.oncePerAccount && purchaseCount(profile0, offer.offerId) > 0) return "This offer can be bought once per account.";
  // 13.20 gave it to Ultimate founders (profiles/founders.js setUpFounderUpgrade).
  if (offer.packSeries && hasPackSeriesPack(profile0 ?? { items: {} }, offer.packSeries.quest)) return "Your account already has this pack.";
  if (offer.foundersEdition && foundersEditionOf(profile0 ?? { items: {} }) !== offer.foundersFrom) {
    return "This Founder's Pack is for another edition than your account's.";
  }
  return null;
}

// The CurrencyStorefront's offers for the account (store/catalog.js offerJson); none before 1.8 or without an account.
// profile0: the account's, for the offers it can buy once.
export function currencyOffers(accountId, profile0, now = new Date()) {
  if (!hasCurrencyStore() || !accountId) return [];
  return realMoneyOffers.filter((offer) => !offer.foundersEdition && !offer.packSeries && !(hasStandaloneStorefront() && isStarterKitsOffer(offer)) && isOffered(offer, profile0, now))
    .map((offer) => catalogEntry(shownOffer(offer, now), accountId));
}

// The BRStarterKits storefront's real-money offers for the account, on a build with the item shop's Limited Time Offers section;
// the Pack Series' from 13.20 among them, as in the FoundersPack storefront (metalTeamLeaderPack).
export function starterKitsOffers(accountId, profile0, now = new Date()) {
  if (!hasStandaloneStorefront() || !accountId) return [];
  return realMoneyOffers.filter((offer) => (isStarterKitsOffer(offer) || offer.packSeries) && isListed(offer, profile0, now))
    .map((offer) => catalogEntry(shownOffer(offer, now), accountId));
}

// The Limited Time Offers section's offers priced in V-Bucks (BRStarterKits), bought as the item shop's (PurchaseCatalogEntry, an athena offer). The Slurp
// Legends Pack (Core-Backend #534), the first limited time bundle Epic priced in V-Bucks: the Slurp Jonesy, Slurp Bandolette and
// Slurp Leviathan outfits (CID_708_Athena_Commando_M_SoldierSlurp, CID_709_Athena_Commando_F_BandolierSlurp,
// CID_710_Athena_Commando_M_FishheadSlurp, Uncommon, of the Drink Champs set) for 2,000 V-Bucks (the Fortnite Wiki; its Item Shop
// History lists it under Limited Time Offers from 20 to 29 March 2020, Update v12.20's week). 12.21's (CL-12353830) data is Core's
// first with the three outfits (12.20 isn't kept; 12.10's has none) and its paks have the pack's own display asset,
// DA_Featured_SlurpLegendsBundle ("SLURP LEGENDS PACK", the three outfits). 12.21 was released inside the window, so it sells it up
// to the window's end on the season's replay (onSale). 🟡 A StaticPrice offer: a player who owns any of the three sees it owned.
const slurpLegendsPack = {
  offerId: "core_bundle_br_slurplegends",
  title: "Slurp Legends Pack",
  price: 2000,
  displayAssetPath: displayAsset("DA_Featured_SlurpLegendsBundle"),
  displayAssetFrom: 12353830,
  season: 12,
  firstBuild: 12353830,
  sold: [{ season: 12, from: Date.UTC(2020, 2, 20), until: Date.UTC(2020, 2, 30) }],
  cosmetics: ["AthenaCharacter:CID_708_Athena_Commando_M_SoldierSlurp", "AthenaCharacter:CID_709_Athena_Commando_F_BandolierSlurp",
    "AthenaCharacter:CID_710_Athena_Commando_M_FishheadSlurp"]
};
const starterKitsMtxBundles = [slurpLegendsPack];

// The Limited Time Offers section's V-Bucks offers on sale on the requesting build, as item shop offers (store/catalog.js offerJson).
export function starterKitsMtxOffers(now = new Date()) {
  if (!hasStandaloneStorefront()) return [];
  return starterKitsMtxBundles.filter((offer) => (onSale(offer, now) || extraPackOffered(offer)) && hasCosmetics(offer)).map((shown) => {
    const offer = shownOffer(shown, now);
    const items = offer.cosmetics.map(lockerCosmeticId);
    return {
      offerId: offer.offerId,
      templateId: items[0],
      itemGrants: items.map((templateId) => ({ templateId, quantity: 1 })),
      title: offer.title,
      shownTitle: offer.title,
      shortDescription: "Bundle",
      description: offer.description ?? "",
      currencyType: "MtxCurrency",
      currencySubType: "",
      price: offer.price,
      bundleItems: items.map((templateId) => ({ templateId, price: 0 })),
      dynamicBundle: false,
      displayAssetPath: offer.displayAssetPath,
      athena: true
    };
  });
}

// Extra packs (Core-Backend #563): the host can offer a season's packs and bundles on later builds than Epic sold them on
// (DionVF's ask: Season 8's Laguna Pack on 12.21), each switched on in the admin panel (settings.extraPacks, { offerId: true }),
// all off by default. 🟡 Core's own feature: Epic only ever sold a pack in its own windows. A pack switched on is offered past
// its windows only where the build can show and give it:
// - on a build of its own season or later (and from its firstBuild), never on an older one;
// - when every cosmetic it grants is in that build's game data (lockerCosmeticId, the build's athena cosmetics);
// - when its display asset is in that build's paks. A cosmetic's featured asset is in the build's data (athenaDisplayAssets,
//   the extractor's FortMtxOfferData index); a bundle's own asset (DA_Featured_<name>_Bundle, ..._S12ChallengePack) is matched to
//   no cosmetic, so no build's data indexes it, and the pack names the first build whose paks have it (displayAssetFrom): Epic
//   kept those assets in later builds (7.10's paks still have Deep Freeze's; 12.21's asset registry and 12.30's paks have every
//   bundle's here). Core-Backend #563/#564: without that the Wavebreaker, Deep Freeze, Final Reckoning and Darkfire packs went
//   to 12.21 and 12.30 with no display asset, and StoreMain_RMT_OfferDetails, which draws only the display asset, showed a black
//   panel and a white square. A pack whose own asset the build lacks takes its lead cosmetic's featured display asset from the
//   build's data instead, the art Core's Season 3 to 8 packs use. Without one, or with no display asset at all, it lists its
//   cosmetics, which only the 11.20+ Limited Time Offers tile can show: the Store tab before 11.20 leaves such a pack out.
// It goes to the same storefront and is bought and given as in its own season (catalogEntry, grantRealMoneyOffer, or the item
// shop's PurchaseCatalogEntry for a V-Bucks bundle).
let extraPacksSetting = () => ({});
export const configureExtraPacks = (get) => {
  extraPacksSetting = get;
};
// Every pack the panel can switch on: the seasons' real-money packs and bundles with cosmetics, and the V-Bucks bundles.
export const extraPacks = () => [...realMoneyOffers.filter((offer) => offer.season && offer.cosmetics && !offer.subscription), ...starterKitsMtxBundles];
const extraPackOn = (offer) => extraPacksSetting()?.[offer.offerId] === true;
const displayAssetPaths = perBuild(() => new Set(Object.values(athenaDisplayAssets()).filter(Boolean).map((assetPath) => assetPath.toLowerCase())));
const hasDisplayAsset = (assetPath) => displayAssetPaths().has(assetPath.toLowerCase());
const hasOwnDisplayAsset = (offer) => (offer.displayAssetFrom !== undefined && Number(currentBuild()) >= offer.displayAssetFrom)
  || hasDisplayAsset(offer.displayAssetPath);
const cosmeticDisplayAsset = (templateId) => {
  const id = lockerCosmeticId(templateId)?.toLowerCase();
  const found = id && Object.entries(athenaDisplayAssets()).find(([key, assetPath]) => assetPath && key.toLowerCase() === id);
  return found ? found[1] : undefined;
};
// The art the requesting build shows the pack with ({displayAssetPath, showsGrants}), or null when its data lacks the pack's own
// asset that the pack's own season's data has.
function extraPackArt(offer) {
  if (!offer.displayAssetPath) return { displayAssetPath: "", showsGrants: true };
  // Its own season's builds show it as they do in its windows.
  if (seasonNumber() === offer.season || hasOwnDisplayAsset(offer)) return { displayAssetPath: offer.displayAssetPath };
  if (inBuild(buildOfSeason(offer.season), () => hasOwnDisplayAsset(offer))) return null;
  const lead = cosmeticDisplayAsset(offer.cosmetics[0]);
  if (lead) return { displayAssetPath: lead };
  // The Store tab's packs (FMtxPackage, before 11.20) always have a display asset; only the item shop's Limited Time Offers
  // tile (ItemShopOfferRMT_C) can show one without, from its grants.
  return hasStandaloneStorefront() ? { displayAssetPath: "", showsGrants: true } : null;
}
// Whether the requesting build can offer the pack as an extra one, whatever the panel's switch.
// Read from the build's data alone (hasCurrencyStore rather than namesAthenaBuild), so the admin panel's list can ask it too.
const extraPackFits = (offer) => Boolean(offer.season && offer.cosmetics) && hasCurrencyStore() && seasonNumber() >= offer.season
  && !(offer.firstBuild && Number(currentBuild()) < offer.firstBuild) && hasCosmetics(offer) && extraPackArt(offer) !== null;
const extraPackOffered = (offer) => extraPackOn(offer) && extraPackFits(offer);
// The offer as the requesting build lists it: an extra pack with the art its data has. Another asset than its own has none of its
// own asset's text, so the catalog doesn't carry that text either.
function shownOffer(offer, now) {
  if (onSale(offer, now) || !extraPackOffered(offer)) return offer;
  const art = extraPackArt(offer);
  return { ...offer, ...art, ...(art.displayAssetPath !== offer.displayAssetPath ? { shortDescription: undefined, displayAssetDetails: false } : {}) };
}
// The changelists of the given ones where the pack can be offered as an extra pack (the admin panel's list).
export const extraPackBuilds = (offer, changelists) => changelists.filter((changelist) => inBuild(String(changelist), () => extraPackFits(offer)));

// The FoundersPack storefront's offers for the account: the founder's packs on sale (5.0 to 13.00), the Pack Series' from 13.20;
// none without an account.
export function foundersOffers(accountId, profile0, now = new Date()) {
  if (!accountId || Number(currentBuild()) < foundersSaleBuild) return [];
  return [...foundersPackOffers, metalTeamLeaderPack, samuraiScrapperPack, powerhousePack, machinistMinaPack].filter((offer) => isOffered(offer, profile0, now)).map((offer) => catalogEntry(offer, accountId));
}

// A one-per-account offer's requirements (Core-Backend #248): DenyOnFulfillment of its own offer id, as Epic's starter
// packs had. The bought pack used to stay in the Store tab until the game was restarted: the backend leaves it out of
// the next catalog, but the client keeps the catalog it has until its refresh is due. The client checks the requirements
// itself each time it lists the tab: ListMtxPackages' callback (4.4.2 0xE4B810) gathers each storefront's offers through
// the catalog helper (0x84B250 -> 0x848020) with the check on and unavailable offers left out (flags 01 00 00 01 01),
// and the check (0x8465C0) fails DenyOnFulfillment once the profile's in_app_purchases.fulfillmentCounts[requiredId]
// (0x849E50, or the older fulfillments list) reaches minQuantity. The purchase records that count in profile0
// (grantRealMoneyOffer; common_core from 3.5), and the client's VerifyRealMoneyPurchase right after brings it back
// (services/mcp/profile.js: the client's revision is behind, so the profile comes whole), so the pack goes on the next
// listing without a catalog refetch. FCatalogOffer::Requirements is in every build with the Store tab (1.8 on).
// Repeatable offers (the V-Bucks packs) and the founder's packs (whose edition the admin panel can set back) have none.
export const offerRequirements = (offer) => (offer.oncePerAccount
  ? [{ requirementType: "DenyOnFulfillment", requiredId: offer.offerId, minQuantity: 1 }]
  : []);

// The Limited Time Offers details screen (11.20+, StoreMain_RMT_OfferDetails over UFortRealMoneyOfferDetails) takes all its text
// and colours from the offer's display asset (Core-Backend #563c, 12.41 bytecode): its Init reads
// GetOfferInfo()->GetOfferDisplayAsset() (UFortStoreFrontOfferInfo +0x40, exec 0x7ff7c2727050) and sets
// CommonRichTextBlock_TaglineandInclusion to the asset's ShortDescription, one RMT_Offer_EntryRow per DetailsAttributes entry,
// CommonRichTextBlock_Legal to DisclaimerText, and "Set colors from data Asset" the panel's colours from UpsellPrimaryColor,
// UpsellSecondaryColor, UpsellTextColor, Background and Gradient. Neither it nor the item shop's ItemShopOfferRMT names
// GetShortDescription, so the catalog's shortDescription can't fill the panel. A pack whose asset is an item-shop featured one
// (the starter packs' DA_Featured_CID_..., CubePaint, Eclipse, PeelyMech, BlackMonday, FinalReckoning, RaptorArcticCamo; 12.40's
// and 12.41's paks) has only images, so its panel is black with the title and price: the build has no text or colours for it,
// Epic sold those packs in the Store tab (FMtxPackage, Title and Description) before 11.20. Packs whose own asset has the text
// (displayAssetDetails) carry it in the catalog too, as Epic's catalog did (offerHeading); the others carry none.
const shortDescriptionOf = (offer) => offer.shortDescription ?? "";

function catalogEntry(offer, accountId) {
  const { title, description } = packText(offer);
  return {
    offerId: offer.catalogOfferId ?? offer.offerId,
    devName: offer.title,
    templateId: "",
    title,
    shortDescription: shortDescriptionOf(offer),
    description,
    currencyType: "RealMoney",
    currencySubType: "",
    price: 0,
    realMoney: true,
    appStoreId: ["", appStoreIdOf(offer.offerId, accountId), "", "", "", "", "", ""],
    metaInfo: offer.metaInfo,
    ...(offer.subscription ? { tilePicture: offer.subscription.tilePicture } : {}),
    displayAssetPath: offer.displayAssetPath,
    itemGrants: offer.showsGrants ? offer.cosmetics.map((templateId) => ({ templateId: lockerCosmeticId(templateId), quantity: 1 })) : [],
    requirements: offerRequirements(offer)
  };
}

// The catalog service's offer for an app store id (QueryOffersById's answer).
export function catalogServiceOffer(appStoreId, { offer }, currency = offer.currencyCode) {
  const { title, description } = packText(offer);
  return {
    id: appStoreId,
    namespace: "fn",
    title,
    description,
    longDescription: description,
    technicalDetails: "",
    currencyCode: currency,
    price: priceIn(offerPrice(offer), currency),
    basePrice: priceIn(offerPrice(offer), currency),
    recurringPrice: 0,
    freeDays: 0,
    maxBillingCycles: 0,
    vatIncluded: false,
    status: "ACTIVE",
    items: []
  };
}

// Gives the account the offer's grants, counting the purchase in profile0's in_app_purchases.fulfillmentCounts. Its
// receipt goes in in_app_purchases.receipts only when the client verifies it (VerifyRealMoneyPurchase, Core-Backend #403). Returns what was granted. The purchase page names no build: the offer's data
// builds leave the profiles' season as it is (builds/context.js onTheServer).
export const grantRealMoneyOffer = (session, offer) => onTheServer(() => giveRealMoneyOffer(session, offer));

const soldInSeason = (offer, season) => offer.sold.some((window) => window.season === season);
// The season's Battle Pass with Fortnite Crew, as its own purchase gives it, or its price in V-Bucks to a player who has it (or whose profile
// is in another season by now).
function giveSubscriptionPass(session, offer) {
  const { season_num: season, book_purchased: owns } = session.profile("athena").profile.stats.attributes;
  if (owns || !soldInSeason(offer, season)) return grantItem(session, "Currency:MtxGiveaway", offer.subscription.battlePassRefund);
  giveCrewSeasonPass(session, season);
  // Not in the Crew box's loot: its own box has them. 🟡 Whether Epic's Crew gave the pass in one isn't known from the client.
  return [];
}

const giveCrewSeasonPass = (session, season) => inBuild(buildOfSeason(season),
  () => giveGiftBox(session, battlePassPurchaseGiftBox(), buyBattlePass(session, seasonRewardFunctions())));

// A member who bought Crew before Core kept the membership: its month counts from now, as the purchase's day wasn't kept.
export function settleCrewMembership(session) {
  if (!hasCrew()) return;
  const { profile } = session.profile("profile0");
  if (profile.stats.attributes[subscriptionsStat] === undefined && crewPacks.some(({ offerId }) => purchaseCount(profile, offerId) > 0)) startCrewMembership(session);
  const kept = profile.stats.attributes[subscriptionsStat];
  // A month that went by, or a record from before memberships renewed.
  const current = currentSubscriptions(kept);
  if (current.length && JSON.stringify(current) !== JSON.stringify(kept)) session.profile("profile0").setStat(subscriptionsStat, current);
}

// A member's Crew Pack of the set the build's shop has now (Core-Backend #609): Epic's subscribers got each month's without buying it. It is the
// purchase's own, with its count, so each set comes once however it was got, an earlier month's too when the host goes back to it. None while the
// host's packs are off, or before the account's Battle Royale profile is in the build's season (ClientQuestLogin brings it there).
// 🟡 15.00 to 16.00 have one gift box for Crew, the purchase's.
// A member has the running season's Battle Pass too, also when the month's set came in the season before (March 2021's, sold in both): the client claims
// again while it isn't owned (ClaimSubscriptionRewards), and offers a member no purchase of it.
export function giveCrewPack(session, settings, now = new Date()) {
  if (!hasCrew() || settings?.vbuckPacks === false) return;
  const { profile } = session.profile("profile0");
  if (!isCrewMember(profile, now)) return;
  const { attributes } = session.profile("athena").profile.stats;
  if (attributes.season_num !== seasonNumber()) return;
  const offer = crewPacks.find((crewPack) => isOffered(crewPack, profile, now));
  if (offer && soldInSeason(offer, attributes.season_num)) giveCrewSet(session, offer);
  if (!session.profile("athena").profile.stats.attributes.book_purchased) {
    giveCrewSeasonPass(session, attributes.season_num);
    settleStyleSchedules(session, seasonRewardFunctions());
    log("Store", `${session.accountId} got Season ${attributes.season_num}'s Battle Pass as a Fortnite Crew member`);
  }
}

function giveCrewSet(session, offer) {
  const granted = grantRealMoneyOffer(session, offer);
  giveGiftBox(session, crewGiftBox, granted.filter(({ itemId, profileId }) => itemId && profileId));
  settleStyleSchedules(session, seasonRewardFunctions());
  log("Store", `${session.accountId} got ${offer.offerId} as a Fortnite Crew member`);
}

function giveRealMoneyOffer(session, offer) {
  const granted = offer.grants.flatMap(({ templateId, quantity }) => grantItem(session, templateId, quantity));
  // A founder's pack raises the account's edition, with 5.0's founders quests.
  if (offer.foundersEdition) {
    const result = inBuild(foundersDataBuild, () => setFoundersEdition(session, offer.foundersEdition));
    if (result.error) throw new Error(result.error);
    granted.push(...result.granted.map((templateId) => ({ templateId, quantity: 1 })));
  }
  if (offer.packSeries) granted.push(...inBuild(String(offer.packSeries.build), () => givePackSeriesPack(session, offer.packSeries.quest)));
  // Cosmetics go to the athena profile, as the offer's season's newest build spells them (the purchase page has no build).
  if (offer.cosmetics) {
    inBuild(buildOfSeason(offer.season), () => {
      for (const templateId of offer.cosmetics) {
        const item = grantCosmetic(session, templateId);
        if (item) granted.push(item);
      }
    });
  }
  if (offer.subscription) granted.push(...giveSubscriptionPass(session, offer));
  const tracker = session.profile("profile0");
  const current = tracker.profile.stats.attributes.in_app_purchases ?? {};
  const fulfillmentCounts = { ...(current.fulfillmentCounts ?? {}) };
  fulfillmentCounts[offer.offerId] = (fulfillmentCounts[offer.offerId] ?? 0) + 1;
  tracker.setStat("in_app_purchases", {
    receipts: current.receipts ?? [],
    ignoredReceipts: current.ignoredReceipts ?? [],
    fulfillmentCounts
  });
  // A member's own membership goes on with its dates; one who cancelled and gets a set stays cancelled.
  if (offer.subscription && !isCrewMember(tracker.profile)) startCrewMembership(session);
  return granted;
}
