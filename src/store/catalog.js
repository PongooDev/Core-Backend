import { anyBattlePassOffer, battlePassOffers } from "../battlepass/season2.js";
import { currentBuild } from "../builds/context.js";
import { dailyLimitOf, upgradeLlamaDailyLimit } from "./dailylimit.js";
import { blockbuster2018, blockbusterLlama, blockbusterTickets } from "../events/blockbuster2018.js";
import { currentEventsConfig, fortnitemares, fortnitemares2020, isEventActive, lobbySeason7, lobbySeason11, lobbySeason12, misfitToys, mutantStorms, mutantStorms2018, newBeginningsVentureFlag, spring2018, spring2019, spring2019Phase2, yarrr2021, storm2018, wargames, winter2017 } from "../events/events.js";
import { candy } from "../events/fortnitemares.js";
import { stormLlama2018, stormTickets } from "../events/mutantstorms.js";
import { hordeBash, scavengerLlama, scavengerLlamaPrice, scavengerTickets } from "../events/hordebash.js";
import { roadTrip2018, roadTripLlama, roadTripTickets } from "../events/roadtrip2018.js";
import { birthday2018, birthdayLlama, birthdayLlamaPrice } from "../events/birthday2018.js";
import { birthday2019, birthday2019Llama, birthday2019LlamaPrice } from "../events/birthday2019.js";
import { frostnite2018, winterLlama2018 } from "../events/frostnite2018.js";
import { firecrackerTickets, springLlama } from "../events/spring2018.js";
import { springTickets } from "../events/spring2019.js";
import { intoTheStormLlama } from "../events/storm2018.js";
import { wildWestLlama, wildWestLlamaPrice } from "../events/doortodarkness.js";
import { fortnitemaresLlama2019, fortnitemaresLlama2019Price, hexsylvania2019 } from "../events/hexsylvania2019.js";
import { frostnite2019 } from "../events/frostnite2019.js";
import { holidayLlama2020, holidayLlama2020Build, hollyJollyRansom, onSeason11Replay, winterLlama2019, winterLlama2019Price } from "../events/hollyjollyransom.js";
import { militaryLlama, sciFiLlama, stellarHorizon, summerTickets, talesOfBeyond } from "../events/talesofbeyond.js";
import { hitTheRoad2020Build, hitTheRoadFlag, hitTheRoadTickets, radLlama, radLlamaBuild, radLlamaPrice, trollStashEventLlama, trollStashEventLlamaPrice } from "../events/hittheroad.js";
import { holidayLlama, snowflakeTickets } from "../events/winter2017.js";
import { adventureTickets, dungeons2020, dungeonsAutumn2020, dungeonsSpring2021, persistentFortnitemaresLlama, persistentFortnitemaresLlamaPrice, persistentPirateLlama, persistentPirateLlamaBuild,
  persistentPirateLlamaPrice } from "../events/dungeons.js";
import { getCardPack, itemIds } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { currencyOffers, currencyStorefront, foundersOffers, foundersStorefront, starterKitsMtxOffers, starterKitsOffers, starterKitsStorefront } from "./currency.js";
import { eventStoreOffers, lunarNewYear2020From } from "./eventstore.js";
import { battlePassGiftOffers, giftInfoOf, offerGiftingOn } from "./gifting.js";
import { withCommunityWinner } from "./communityvotes.js";
import { bundleDisplayTypeBuild, itemShopOffers } from "./itemshop.js";
import { hasRefunds } from "./refunds.js";
import { seasonShopOffers, seasonStorefront } from "./seasonshop.js";
import { layOutTiles, levelBundleEntry, sectionMetaInfo } from "./shopsections.js";

// The llama store. The client's store reads the CardPackStore and CardPackStorePromo storefronts (FortStorefront);
// each offer is FCatalogOffer, its card pack art and featured items coming from metaAssetInfo FortCatalogMeta
// {chaseItems, packDefinition}. A price in MtxCurrency is shown in V-Bucks; a price in GameItem is shown in the account
// item its currencySubType names (UFortStoreContext offer builder sub_2BED310 → sub_2C012B0, a template id lookup).
// What is on sale for V-Bucks and how much is Core's choice: the Upgrade Llama for 50.
//
// Vouchers are how reward llamas work: daily rewards, quests and the mission rewards' Mini Reward Llama
// (ZCP_Voucher_BasicPack, "Claim your free reward llama at the store") give an AccountResource:voucher_* item, which the
// store turns into the llama it names. Voucher_BasicPack is MyTownData's VoucherItemDefinition and buys the Mini Reward
// Llama (CardPack_Basic). The two vouchers rewards hand out always have their offer; any other voucher (founders,
// generic) gets one while the player holds it.
//
// 1.10 (CL-3790078): "Multiple-in-one Upgrade Llamas now sell 25% off!" From 1.10 the store also has ten Upgrade Llamas in
// one offer (one grant of 10, FCatalogItemGrant Quantity) for 375 V-Bucks, a quarter off ten singles. 🟡 Epic's
// multi-llama offers were in its catalog, not the paks; the size of Core's is its choice. 2.4's notes take four of Epic's
// out of the store ("Removed a few llamas from the store rotation: Double Llama, Fiver Llama, Six Pack Llama, Niner
// Llama"; their CardPack_Bronze_02x/05x/06x/09x are still in 2.4's data): Core never sold them, so nothing changes.
// 4.0's notes cut the Upgrade Llama from 100 V-Bucks to 50 (llamaPriceCut below), so before 4.0 it is 100 and the ten are 750. The bundle that
// followed them was the "11X Upgrade Llama Bundle": 1,000 V-Bucks, and from 4.0 500 (a recording of 4 May 2018 on 4.0, youtu.be/0zITiZex5zI,
// its store page and its text). 🟡 It is here from 2.4.2, the first build after the others left.
const mtxOffers = [
  { offerId: "core_cardpack_bronze", templateId: "CardPack:cardpack_bronze", title: "Upgrade Llama", currencyType: "MtxCurrency", currencySubType: "", price: 50,
    dailyLimit: upgradeLlamaDailyLimit.limit, dailyLimitFirstBuild: upgradeLlamaDailyLimit.firstBuild },
  { offerId: "core_cardpack_bronze_x10", templateId: "CardPack:cardpack_bronze", quantity: 10, title: "10 Upgrade Llamas", currencyType: "MtxCurrency",
    currencySubType: "", price: 375, firstBuild: 3790078, elevenFirstBuild: 3870737,
    dailyLimit: upgradeLlamaDailyLimit.limit, dailyLimitFirstBuild: upgradeLlamaDailyLimit.firstBuild }
];
// The llamas of one kind, in every build's data since Cert (their contents: cardpacks/contents.js llamaKinds). 4.0's notes give both
// prices: "Upgrade Llama: 100 to 50", the Weapon, Ranged, Melee, People and It's a Trap Llamas 350 to 200. 🟡 Always on sale (Epic's
// rotation isn't known), and up to 7.00: 7.10's Loot page holds five offers without a group (llamaStoreBuild below).
// The titles are the notes' names: most builds' data calls the packs "Weapon Pack", "Melee Pack" and so on, its later data the llamas'.
const llamaPriceCut = 4039451;
const kindLlamaTitles = { personnel: "People Llama", weapons: "Weapon Llama", ranged: "Ranged Weapon Llama", melee: "Melee Weapon Llama", traps: "It's a Trap Llama" };
const kindLlamas = Object.keys(kindLlamaTitles).map((kind) => `CardPack:cardpack_bronze_${kind}`);
const kindOffers = () => (Number(currentBuild()) >= llamaStoreBuild ? [] : kindLlamas.map((templateId) => getCardPack(templateId)).filter(Boolean)
  .map(({ templateId }) => ({ offerId: `core_${templateId.split(":")[1]}`, templateId, title: kindLlamaTitles[templateId.split("_").at(-1).toLowerCase()], currencyType: "MtxCurrency",
    currencySubType: "", price: Number(currentBuild()) >= llamaPriceCut ? 200 : 350 })));
const inThisBuild = (offer) => !offer.firstBuild || Number(currentBuild()) >= offer.firstBuild;
const listedVouchers = ["AccountResource:voucher_basicpack", "AccountResource:voucher_cardpack_bronze"];

// The llama a voucher buys: voucher_<name> → CardPack_<name> or <name> itself (voucher_cardpack_bronze), or the
// CardPack_Generic_<name> loot group; voucher_basicpack → CardPack_Basic.
function voucherPack(voucherId) {
  const name = voucherId.split(":")[1].toLowerCase().slice("voucher_".length);
  const direct = getCardPack(`CardPack:cardpack_${name === "basicpack" ? "basic" : name}`) ?? getCardPack(`CardPack:${name}`);
  if (direct) return direct;
  return itemIds().map((templateId) => getCardPack(templateId))
    .find((pack) => pack?.lootTierGroup.toLowerCase() === `cardpack_${name}`);
}

// The requesting build's vouchers.
const voucherOffers = perBuild(() => itemIds()
  .filter((templateId) => templateId.toLowerCase().startsWith("accountresource:voucher_"))
  .flatMap((voucherId) => {
    const pack = voucherPack(voucherId);
    if (!pack) return [];
    return [{
      offerId: `core_${voucherId.split(":")[1].toLowerCase()}`,
      templateId: pack.templateId,
      title: /^cardpack:cardpack_bronze$/i.test(pack.templateId) ? "Upgrade Llama" : pack.displayName,
      currencyType: "GameItem",
      currencySubType: voucherId,
      price: 1
    }];
  }));

// Founder's Coins: AccountResource:eventcurrency_founders (EventCurrency_Founders, bIsEventItem; "Can be traded for special
// llamas, only available during Founder's Month!"), 20 from every daily quest and five Twitch quests. The store shows an
// offer priced in an event item with its event packs (StoreRoot ShouldShowOffer → ShowEventPacks, on except while the
// store tutorial's StoreShowOnlyBasic / StoreShowOnlyRewardLlama events hold it) and the Founder's Coins cost widget
// (GetCustomStoreOfferCost → 5). This build has no calendar or event flag service, so Founder's Month was only which
// offers Epic's catalog held; Core keeps the offer always (Core's choice). Which llama and the price are inferred / Core's:
// the Launch Event Llama (CardPack_Event_Founders_NonExclusive), the Founder's Llama's twin (same loot tier group and
// art) that nothing in the game data grants, for 100 coins (five daily quests), with no purchase limit.
//
// The Fortnitemares Llama (CardPack_Event_2017_Halloween, "Guarantees at least one Epic or better limited time
// Fortnitemares Survivor or Hero!") is bought with Candy (EventCurrency_Candy, bIsEventItem, "Candy found during the
// Fortnitemares Event."), while the event runs (events/events.js). The store shows a Candy price with the Candy cost
// widget (1.8 StoreRoot GetCustomStoreOfferCost: EventCurrency_Candy → 2) among the event packs (ShouldShowOffer: an
// event item's offer shows with ShowEventPacks). It cost 500 Candy (the Fortnite wiki's Fortnitemares Llama, Core-Backend
// #66).
//
// The Vindertech Llama (CardPack_Event_Vindertech, "Guarantees at least one Epic or better limited time Vindertech
// weapon!") is bought with Storm Tickets (EventCurrency_StormZone, bIsEventItem, "Can be traded for special llamas"),
// which the Mutant Storms' storm alerts give (world/theaters.js), while they run (1.9.1, events/events.js). 1.9.1's
// StoreRoot has no Storm Ticket case in GetCustomStoreOfferCost (Voucher_BasicPack 1, Candy 2, Snowballs 4, Founders 5),
// so the offer takes its default cost widget, 3, and shows among the event packs (ShouldShowOffer: an event item's
// price → ShowEventPacks). No shipped data prices it; Core's price is 1,000 Storm Tickets (🟡: a few Twine Peaks storms,
// ten Stonewood ones).
//
// The Holiday Survival Llama (CardPack_Event_2017_Winter, "Guarantees at least one Epic or better limited time Vacuum
// Tube weapon or Hero!") is bought with Snowflake Tickets (EventCurrency_Snowballs, bIsEventItem), which Survive the
// Holidays' Mini-Boss alerts and quests give, while it runs (1.11, events/winter2017.js): "Holiday Survival Llamas are
// available for purchase (1000 Snowflake Tickets.)" StoreRoot's GetCustomStoreOfferCost has had a Snowballs cost widget
// (4) since 1.9.1, so the offer shows that price among the event packs.
//
// The Storm Llama (CardPack_Event_FirstStorm, "Guarantees at least one Epic or better limited time Hydraulic weapon or
// Hero!") is bought with Storm Tickets while 2.3's storms run (events/mutantstorms.js mutantStorms2018): "Hydraulic
// Weapons and Storm Zone Heroes have returned, and are available in the Storm Llamas." At the Vindertech Llama's 1,000
// Storm Tickets (🟡), with the same default cost widget.
//
// The Spring Llama (CardPack_Event_2018_Spring) is bought with Firecracker Tickets (EventCurrency_Spring) while Spring It
// On! runs (2.5, events/spring2018.js): "Spring Llama is available in the Loot tab and costs 1000 Firecracker Tickets to
// purchase."
//
// The Into the Storm Llama (CardPack_Event_2018_Storm) is bought with Storm Tickets while Into the Storm runs (3.5.1,
// events/storm2018.js): "Into the Storm Llama is available in the Loot Tab. Cost: 1000 Storm Tickets."
//
// The Blockbuster Llama (CardPack_Event_2018_Blockbuster) is bought with Blockbuster Tickets (EventCurrency_Blockbuster)
// while Blockbuster runs (4.0, events/blockbuster2018.js): "Blockbuster Llama is available in the Loot Tab ... Costs 500
// Blockbuster Tickets." 4.0's loot llama price cuts ("Upgrade Llama: 100 to 50", the Weapon, Ranged, Melee, People and
// It's a Trap Llamas 350 to 200, kindOffers above; "Bundles containing multiple Llamas have been reduced in price as well") leave
// Core's Upgrade Llama as it is, 50 (and ten for 375) all along; the others were sold by Core only later, so its Troll Stash
// Llama refunds ("Players who have purchased these Llamas in the past will receive an equivalent value in free Troll Stash
// Llamas") are owed to no Core account.
//
// The Road Trip Llama (CardPack_Event_2018_RoadTrip, "Guarantees at least one Epic or better limited time Flintlock weapon
// or Western Hero!") is bought with Road Trip Tickets (EventCurrency_RoadTrip) while Road Trip runs (5.0,
// events/roadtrip2018.js): the Fortnite Wiki's Road Trip, "Road Trip Llama ... 500 Road Trip Tickets".
//
// The Birthday Llama (CardPack_Event_2018_Anniversary) is bought with Road Trip Tickets too while the Birthday runs (5.10,
// events/birthday2018.js): "Birthday Llama ... Cost: 1,000 Road Trip tickets."
//
// The Winter Llama (CardPack_Event_2018_Winter, "Guarantees at least one Epic or better limited time Medieval weapon or
// Holiday Hero!") is bought with Snowflake Tickets again while Frostnite runs (7.10, events/frostnite2018.js): "The longer
// you survive the more Snowflake Tickets you will earn! Tickets can be spent on the new Winter Llama." The notes give no
// price: the Holiday Survival Llama's 1,000 (🟡), the admin panel's snowflakePerLlama as that one's.
//
// The Military Llama (CardPack_Event_2019_Military) is bought with Summer Tickets (EventCurrency_Summer), which 9.00's
// Tales of Beyond and Wargames quests pay (events/talesofbeyond.js, events/wargames.js), on sale while either runs:
// Epic's Save the World roadmap (7 June 2019) calls the Year 2 Birthday Llama's 1,000 Summer Tickets "Same ticket type as
// the previous season 9 Llamas" and turns leftover tickets into Sci-Fi Llamas "(not Military or BDay)". At 500 Summer
// Tickets (🟡 the wikis' price; Epic's notes for it aren't kept), Yarrr!'s Pirate Llama's.
// 9.20's Sci-Fi Llama (CardPack_Event_2019_Season9, events/talesofbeyond.js) takes its place: Update v9.20's "New Sci-Fi
// Llama is available in the store ... Costs 500 Summer Tickets", and the roadmap's "(not Military or BDay)" has the Military
// Llama off sale beside it. 9.00's to 9.10's paks have the pack too, as a "(Temp) Placeholder Llama", so it is sold only
// where its event is: Beyond the Stellar Horizon (9.20's), or Tales of Beyond and Wargames on 9.20.
const pirateLlama2019 = "CardPack:cardpack_event_2019_pirate";
const sciFiLlamaBuild = 6822798;
const lunarTickets = "AccountResource:eventcurrency_lunar";
const spyLlamaBuild = 11883027;
const lunarLlama2019 = "CardPack:cardpack_event_2019_spring";
const lunarLlamaBuild = 4834550;
const winterLlama2019Build = 10708866; // 11.30
const eventOffers = [
  // Update v1.5 (29 August 2017) ended it: "For every 100 unspent Founder's Coins still in possession, each player will automatically receive a
  // Founder's Llama". The price is the Fortnite Wiki's 100. Core's first build after 1.5 is 1.7.2.
  { offerId: "core_event_founders_llama", untilBuild: 3700114, templateId: "CardPack:cardpack_event_founders_nonexclusive", title: "Launch Event Llama",
    currencyType: "GameItem", currencySubType: "AccountResource:eventcurrency_founders", price: 100, always: true },
  // 1.7.2's Horde Bash (events/hordebash.js).
  { offerId: "core_event_scavenger_llama", templateId: scavengerLlama, title: "Scavenger Choice Llama",
    currencyType: "GameItem", currencySubType: scavengerTickets, price: scavengerLlamaPrice, always: true, event: hordeBash },
  { offerId: "core_event_fortnitemares_llama", templateId: "CardPack:cardpack_event_2017_halloween", title: "Fortnitemares Llama",
    currencyType: "GameItem", currencySubType: candy, price: 500, always: true, event: fortnitemares, unless: fortnitemares2020 },
  // 6.20's Fortnitemares (events/events.js) sells its own llama, CardPack_Event_2018_Halloween ("Guarantees at least one
  // Epic or better limited time Fortnitemares Weapon or Hero plus at least one Fortnitemares Survivor!"), in 2017's place:
  // the Fortnite Wiki's Fortnitemares Llama, "can be purchased for 500 Candy".
  { offerId: "core_event_fortnitemares2018_llama", templateId: "CardPack:cardpack_event_2018_halloween", title: "Fortnitemares Llama",
    currencyType: "GameItem", currencySubType: candy, price: 500, always: true, event: fortnitemares, unless: fortnitemares2020, replaces: "core_event_fortnitemares_llama" },
  { offerId: "core_event_vindertech_llama", templateId: "CardPack:cardpack_event_vindertech", title: "Vindertech Llama",
    currencyType: "GameItem", currencySubType: stormTickets, price: 1000, always: true, event: mutantStorms },
  { offerId: "core_event_winter_llama", templateId: holidayLlama, title: "Holiday Survival Llama",
    currencyType: "GameItem", currencySubType: snowflakeTickets, price: 1000, always: true, event: winter2017 },
  { offerId: "core_event_storm_llama", templateId: stormLlama2018, title: "Storm Llama",
    currencyType: "GameItem", currencySubType: stormTickets, price: 1000, always: true, event: mutantStorms2018 },
  { offerId: "core_event_spring_llama", templateId: springLlama, title: "Spring Llama",
    currencyType: "GameItem", currencySubType: firecrackerTickets, price: 1000, always: true, event: spring2018 },
  { offerId: "core_event_intothestorm_llama", templateId: intoTheStormLlama, title: "Into the Storm Llama",
    currencyType: "GameItem", currencySubType: stormTickets, price: 1000, always: true, event: storm2018 },
  { offerId: "core_event_blockbuster_llama", templateId: blockbusterLlama, title: "Blockbuster Llama",
    currencyType: "GameItem", currencySubType: blockbusterTickets, price: 500, always: true, event: blockbuster2018 },
  { offerId: "core_event_roadtrip_llama", templateId: roadTripLlama, title: "Road Trip Llama",
    currencyType: "GameItem", currencySubType: roadTripTickets, price: 500, always: true, event: roadTrip2018 },
  { offerId: "core_event_birthday_llama", templateId: birthdayLlama, title: "Birthday Llama",
    currencyType: "GameItem", currencySubType: roadTripTickets, price: birthdayLlamaPrice, always: true, event: birthday2018 },
  // 7.00's (CL-4629139) Season 7 Warmup: "Legendary Troll Stash Llamas are available in the Piñata Store and can be purchased for
  // 1000 Snowflake tickets each" (Update v7.00). 🟡 Until 7.10, whose notes spend the tickets on "the new Winter Llama".
  { offerId: "core_event_season7_llama", templateId: "CardPack:cardpack_jackpot_winter2018_tickets", title: "Legendary Troll Stash Llama",
    currencyType: "GameItem", currencySubType: snowflakeTickets, price: 1000, always: true, event: lobbySeason7, beforeBuild: 4667333 },
  { offerId: "core_event_winter2018_llama", templateId: winterLlama2018, title: "Winter Llama",
    currencyType: "GameItem", currencySubType: snowflakeTickets, price: 1000, always: true, event: frostnite2018 },
  // 7.30's Lunar Llama beside it: "available from Feb 6 until the end of Season 7. Costs 500 Snowflake Tickets ... Contains Dragon
  // Weapons and Lunar New Year Heroes from last year's Spring It On!" (Update v7.30), so on 7.30 (🟡 from its first day) and 7.40.
  { offerId: "core_event_lunar2019_llama", templateId: lunarLlama2019, title: "Lunar Llama", currencyType: "GameItem",
    currencySubType: snowflakeTickets, price: 500, always: true, event: frostnite2018, fromBuild: lunarLlamaBuild },
  // Season 8's use for Spring Tickets from its first day: "Legendary Troll Stash Llamas can be purchased from the Item Store for 1000 Spring
  // tickets. Unlimited quantity" (Update v8.00), the pack Season X's Hit the Road sells (below).
  { offerId: "core_event_spring2019_trollstash_llama", templateId: trollStashEventLlama, title: "Legendary Troll Stash Llama",
    currencyType: "GameItem", currencySubType: springTickets, price: 1000, always: true, event: spring2019 },
  // 8.20's Yarrr! (events/spring2019.js): "Pirate Llama is now available ... Cost: 500 Spring Tickets" (Update v8.20).
  { offerId: "core_event_pirate2019_llama", templateId: pirateLlama2019, title: "Pirate Llama",
    currencyType: "GameItem", currencySubType: springTickets, price: 500, always: true, event: spring2019Phase2, unless: [yarrr2021] },
  { offerId: "core_event_military2019_llama", templateId: militaryLlama, title: "Military Llama",
    currencyType: "GameItem", currencySubType: summerTickets, price: 500, always: true, event: [talesOfBeyond, wargames] },
  { offerId: "core_event_scifi2019_llama", templateId: sciFiLlama, title: "Sci-Fi Llama", currencyType: "GameItem",
    currencySubType: summerTickets, price: 500, always: true, event: [stellarHorizon, talesOfBeyond, wargames], fromBuild: sciFiLlamaBuild,
    replaces: "core_event_military2019_llama" },
  // 9.40's 2nd Year Birthday Llama (events/birthday2019.js): "available in the Loot tab of the Save the World Store for 1000
  // summer tickets" (Update v9.40), beside the Sci-Fi Llama.
  { offerId: "core_event_birthday2019_llama", templateId: birthday2019Llama, title: "2nd Year Birthday Llama",
    currencyType: "GameItem", currencySubType: summerTickets, price: birthday2019LlamaPrice, always: true, event: birthday2019 },
  // 10.00's Hit the Road (events/hittheroad.js): "Legendary Troll Stash Event Llama is available. Cost: 1000 Hit the Road
  // Tickets" (Update v10.00).
  { offerId: "core_event_mayday2019_llama", templateId: trollStashEventLlama, title: "Legendary Troll Stash Llama",
    currencyType: "GameItem", currencySubType: hitTheRoadTickets, price: trollStashEventLlamaPrice, always: true, event: hitTheRoadFlag, beforeBuild: hitTheRoad2020Build },
  // 10.20's Rad Llama (events/hittheroad.js), beside it; 10.10's data has its pack only as a placeholder. 13.20's Hit the Road
  // sells it alone: Epic's report of 30 June 2020 brings it back for 500 Hit the Road Tickets "next week" (🟡 from the event's first day).
  { offerId: "core_event_season10_llama", templateId: radLlama, title: "Rad Llama",
    currencyType: "GameItem", currencySubType: hitTheRoadTickets, price: radLlamaPrice, always: true, event: hitTheRoadFlag, fromBuild: radLlamaBuild },
  // 11.00's Wild West Llama (events/doortodarkness.js), on 11.01 too, until 11.10's takes its place (or with a host's Hexsylvania
  // off). Not from 11.30, the Winter Llama's: the season's lobby stays on later builds, the llama doesn't.
  { offerId: "core_event_wildwest2019_llama", templateId: wildWestLlama, title: "Wild West Llama",
    currencyType: "GameItem", currencySubType: candy, price: wildWestLlamaPrice, always: true, event: lobbySeason11, beforeBuild: winterLlama2019Build },
  // 11.10's Fortnitemares Llama (events/hexsylvania2019.js), in its place.
  { offerId: "core_event_fortnitemares2019_llama", templateId: fortnitemaresLlama2019, title: "Fortnitemares Llama", currencyType: "GameItem",
    currencySubType: candy, price: fortnitemaresLlama2019Price, always: true, event: hexsylvania2019, replaces: "core_event_wildwest2019_llama" },
  // 11.30's Winter Llama (events/hollyjollyransom.js), for Snowflake Tickets while Holly Jolly Ransom or Frostnite runs.
  { offerId: "core_event_winter2019_llama", templateId: winterLlama2019, title: "Winter Llama", currencyType: "GameItem",
    currencySubType: snowflakeTickets, price: winterLlama2019Price, always: true, event: [hollyJollyRansom, frostnite2019], beforeBuild: holidayLlama2020Build },
  // 14.60's Holiday Llama, in its place.
  { offerId: "core_event_winter2020_llama", templateId: holidayLlama2020, title: "Holiday Llama", currencyType: "GameItem",
    currencySubType: snowflakeTickets, price: winterLlama2019Price, always: true, event: [hollyJollyRansom, frostnite2019], fromBuild: holidayLlama2020Build },
  // 11.40's Lunar Llama, 7.30's again, beside it: Epic's Homebase Status Report of 21 January 2020, "The might of the Dragon weapons and
  // Chinese New Year Heroes ... Available January 24 at 7PM ET". 🟡 At 7.30's 500 Snowflake Tickets: the report gives no price, and Misfit
  // Toys and Frostnite pay those.
  { offerId: "core_event_lunar1140_llama", templateId: lunarLlama2019, title: "Lunar Llama", currencyType: "GameItem",
    currencySubType: snowflakeTickets, price: 500, always: true, event: [misfitToys, frostnite2019], fromBuild: 11039906, beforeBuild: holidayLlama2020Build, from: lunarNewYear2020From },
  // Season 12's llamas for 500 Lunar Tickets (profiles/progress.js), before the Pirate Llama's: Epic's Homebase status report of 20
  // February 2020 has the Lunar Llama leave with v12.10 and a new one take its place at the same price, 12.10's Spy Llama ("[PH] Llama"
  // in 12.00's data).
  { offerId: "core_event_lunar2020_llama", templateId: "CardPack:cardpack_event_persistent_lunar", title: "Lunar Llama", currencyType: "GameItem",
    currencySubType: lunarTickets, price: 500, always: true, event: lobbySeason12, beforeBuild: spyLlamaBuild },
  { offerId: "core_event_spy2020_llama", templateId: "CardPack:cardpack_event_season12", title: "Spy Llama", currencyType: "GameItem",
    currencySubType: lunarTickets, price: 500, always: true, event: lobbySeason12, fromBuild: spyLlamaBuild, beforeBuild: persistentPirateLlamaBuild },
  // 12.30's Pirate Llama (events/dungeons.js), for Adventure Tickets while the Dungeons run.
  { offerId: "core_event_pirate2020_llama", templateId: persistentPirateLlama, title: "Pirate Llama", currencyType: "GameItem",
    currencySubType: adventureTickets, price: persistentPirateLlamaPrice, always: true, event: [dungeons2020, dungeonsSpring2021], fromBuild: persistentPirateLlamaBuild },
  // 14.00's Fortnitemares Llama (events/dungeons.js), for the Dungeons' Candy. From 14.10 Fortnitemares itself runs (events/fortnitemares2020.js),
  // without the earlier years' llamas (unless).
  { offerId: "core_event_fortnitemares2020_llama", templateId: persistentFortnitemaresLlama, title: "Fortnitemares Llama", currencyType: "GameItem",
    currencySubType: candy, price: persistentFortnitemaresLlamaPrice, always: true, event: dungeonsAutumn2020, unless: [hollyJollyRansom, frostnite2019, newBeginningsVentureFlag] },
  // Mild Meadows' Lunar Llama, 12.00's again: Epic's Homebase Status Report of 21 January 2021, "The might of the Dragon weapons and Chinese New Year
  // Heroes ... Grab this llama starting January 24 at 7PM ET", for the Venture season (events/ventures.js). 🟡 At 12.00's 500 Lunar Tickets, which the
  // event quests pay with it (events/eventtickets.js); beside the Holiday Llama on 15.30 and 15.50, where Frostnite still pays Snowflake Tickets.
  { offerId: "core_event_lunar2021_llama", templateId: "CardPack:cardpack_event_persistent_lunar", title: "Lunar Llama", currencyType: "GameItem",
    currencySubType: lunarTickets, price: 500, always: true, event: newBeginningsVentureFlag }
];

// An event's offers are on sale while the requesting build runs the event (one of them, for a list) and has their llama,
// but not one a later llama of the same event on sale replaces. One with a day (Season 11's) waits for it on the season's replay.
const onSaleAlone = (offer) => !offer.event || (![offer.unless ?? []].flat().some((event) => isEventActive(event)) && !(Number(currentBuild()) < (offer.fromBuild ?? 0)) && !(Number(currentBuild()) >= offer.beforeBuild)
  && (!offer.from || onSeason11Replay(offer.from)) && [offer.event].flat().some((event) => isEventActive(event)) && Boolean(getCardPack(offer.templateId)));
const onSale = (offer) => onSaleAlone(offer) && !(Number(currentBuild()) >= offer.untilBuild) && !eventOffers.some((other) => other.replaces === offer.offerId && onSaleAlone(other));

const allOffers = () => {
  const customCandy = currentEventsConfig()?.candyPerLlama ?? 500;
  const customSnowflake = currentEventsConfig()?.snowflakePerLlama ?? 1000;
  return [
    ...mtxOffers.filter(inThisBuild).map(({ elevenFirstBuild, ...offer }) => (Number(currentBuild()) >= elevenFirstBuild
      ? { ...offer, quantity: 11, title: "11x Upgrade Llama Bundle", price: 500 } : offer))
      .map((offer) => (Number(currentBuild()) < llamaPriceCut ? { ...offer, price: offer.price * 2 } : offer)),
    ...kindOffers(),
    ...eventOffers.filter(onSale).map((offer) => {
      if (offer.offerId === "core_event_fortnitemares_llama" || offer.offerId === "core_event_fortnitemares2018_llama") return { ...offer, price: customCandy };
      if (offer.offerId === "core_event_winter_llama" || offer.offerId === "core_event_winter2018_llama") return { ...offer, price: customSnowflake };
      return offer;
    }),
    ...voucherOffers()
  ];
};

// Whether the requesting build's store sells anything for an event's tickets now.
export const areTicketsTaken = (currency) => allOffers().some(({ currencySubType }) => currencySubType?.toLowerCase() === currency.toLowerCase());

// An item shop offer has no title: 1.8's offer info then takes the tile's name, the type line under it and the details
// screen's description from the first grant's item definition (UFortDirectAcquisitionOfferInfo GetName 0x2E2A1A0,
// GetShortDescription 0x2E2DCD0, GetDescription 0x2E22CF0: the offer's own Title, ShortDescription and Description
// unless Title is empty, then the definition's virtuals +0x230, +0x2A8 and +0x2B8; in UAthenaCharacterItemDefinition's
// vtable 0x4164888 those are sub_5171C0 (GetDisplayName), sub_68C9C0 (ShortDescription, +0x70; the one
// UFortItemDefinition::execGetShortDescription 0xB04430 calls) and sub_3CDA4C0 (Description, +0x88)). A cosmetic's
// ShortDescription is its type ("Outfit", "Harvesting Tool", "Glider"), which AthenaDirectAcquisitionOfferWidget's
// OfferSet puts in ShortDescriptionText under the name; all three come localized from the game's own text.
export function offerJson(offer, sortPriority) {
  const { offerId, templateId, currencyType, currencySubType, price } = offer;
  // A custom shop's bundle has its own title (store/itemshop.js bundleOffer).
  const title = offer.shownTitle ?? (offer.athena || offer.stwEventStore ? "" : offer.title);
  return {
    offerId,
    // A Battle Pass offer's (battlepass/season2.js), as Epic's catalog named its offers.
    ...(offer.devName ? { devName: offer.devName } : {}),
    offerType: offer.dynamicBundle ? "DynamicBundle" : "StaticPrice",
    ...(offer.dynamicBundle ? { dynamicBundleInfo: dynamicBundleInfo(offer) } : {}),
    // An offer with a regularPrice above its price shows it struck through (the Battle Pass's 1,800, Epic's PercentOff).
    // A DynamicBundle's price is its dynamicBundleInfo's: the client takes a listed price before it.
    prices: offer.dynamicBundle ? [] : [{ currencyType, currencySubType, regularPrice: offer.regularPrice ?? price, finalPrice: price,
      saleType: (offer.regularPrice ?? price) > price ? "PercentOff" : "NotOnSale", saleExpiration: "9999-12-31T23:59:59.999Z" }],
    // A Season Shop offer's season level (store/seasonshop.js); an Event Store offer's purchase limit and the tracker
    // that counts it (store/eventstore.js).
    // An X-Ray llama's (store/preroll.js): the store previews its PrerollData.
    metaInfo: offer.preroll ? [{ key: "Preroll", value: "true" }]
      : offer.seasonLevel ? [{ key: "season_level", value: String(offer.seasonLevel) }]
      : offer.eventLimit ? [{ key: "EventLimit", value: String(offer.eventLimit) }, { key: "PurchaseLimitingEventId", value: offer.purchaseLimitingEventId }]
        // An item shop offer's tile callout (store/itemshop.js tileOf).
        : offer.banner ? [{ key: "BannerOverride", value: offer.banner }]
          // A V-Bucks pack's amounts (store/currency.js).
          : offer.metaInfo ? Object.entries(offer.metaInfo).map(([key, value]) => ({ key, value }))
            : [],
    dailyLimit: dailyLimitOf(offer),
    weeklyLimit: -1,
    // An item shop offer's tile, shared with the other offers of its category (store/itemshop.js tileOf).
    categories: offer.category ? [offer.category] : [],
    // A llama offer's group on the Loot tab's pages (xrayOffers).
    catalogGroup: offer.catalogGroup ?? "",
    catalogGroupPriority: 0,
    sortPriority,
    title,
    shortDescription: offer.shortDescription ?? "",
    description: offer.description ?? "",
    // A real-money offer's id at each app store (EAppStore order; store/currency.js).
    appStoreId: offer.appStoreId ?? "",
    metaAssetInfo: { structName: "FortCatalogMeta", payload: { chaseItems: [], packDefinition: offer.athena || offer.battlePass || offer.realMoney ? "" : getCardPack(templateId)?.path ?? "" } },
    displayAssetPath: offer.displayAssetPath ?? llamaDisplayAsset(offer),
    itemGrants: offer.itemGrants ?? [{ templateId, quantity: offer.quantity ?? 1 }],
    // A one-per-account real-money offer's (store/currency.js catalogEntry), which the client checks against the profile.
    requirements: offer.requirements ?? [],
    denyItemTemplateIds: [],
    // 3.6's FCatalogOffer has Refundable (0x200; the offer details' UpdateFromOffer reads IsRefundable and shows the
    // not-returnable disclaimer, NonrefundableText, when it is false, so an offer without it said "not eligible"). The
    // item shop's cosmetics are the offers a purchase records for return (PurchaseCatalogEntry: athena offers, the
    // Season Shop's and free ones aside; store/refunds.js), so only those say true; the Battle Pass and its tiers, llamas and the
    // Event Store say false. Earlier builds' offers have no such field.
    ...(hasRefunds() ? { refundable: Boolean(offer.athena) && !offer.seasonLevel && offer.price > 0 } : {}),
    // FCatalogOffer's GiftInfo (3.0 on): 6.31's gifting (store/gifting.js) offers the Gift button only for an offer whose
    // giftInfo is enabled: the item shop's cosmetics while the admin panel allows item gifting, the Battle Pass while it
    // allows Battle Pass gifting (Core-Backend #386, each by its Original dates when those are on). Builds before 6.31 get
    // none.
    ...(giftInfoOf(offer) ? { giftInfo: giftInfoOf(offer) } : {})
  };
}

// FCatalogDynamicBundle (store/itemshop.js dynamicBundleBuild): the client prices the bundle by what its player owns.
const dynamicBundleInfo = ({ bundleItems, currencyType, currencySubType }) => ({
  discountedBasePrice: 0,
  regularBasePrice: 0,
  floorPrice: 0,
  currencyType,
  currencySubType,
  ...(Number(currentBuild()) >= bundleDisplayTypeBuild ? { displayType: "AmountOff" } : {}),
  bundleItems: bundleItems.map(({ templateId, price, regularPrice }) => ({
    bCanOwnMultiple: false, regularPrice, discountedPrice: price, alreadyOwnedPriceReduction: price, item: { templateId, quantity: 1 }
  }))
});

// From 7.10 a llama tile's art is its offer's display asset: UFortLlamaStoreBase loads every offer's DisplayAssetPath and
// keeps the object whose path name matches it, cast to UFortCardPackItemDefinition, as the offer info's
// LlamaOfferDisplayAsset (8.20 0x34F1A00), which GetDisplayAssetImage, GetDisplayAssetIcon (its PackImage),
// GetDisplayAssetXrayImage and GetDisplayAssetPersonality read. With none every tile kept the widget's default llama
// (Core-Backend #407), so a llama offer's display asset is its card pack.
function llamaDisplayAsset(offer) {
  if (Number(currentBuild()) < llamaStoreBuild || offer.athena || offer.battlePass || offer.realMoney) return "";
  return getCardPack(offer.templateId)?.path ?? "";
}

// From 7.10 (UFortLlamaStoreBase) the Loot tab's LOOT page is LlamaStoreRoot, whose StorefrontNames are
// ["CardPackStoreGameplay"] (7.30's, 7.40's and 8.00's paks); StoreRoot, which reads CardPackStore, is a hidden tab
// there. Its offers are grouped by catalogGroup (below): up to five with none, one "Shared" and one "Upgrade".
const llamaStoreBuild = 4667333;
const llamaStorefront = "CardPackStoreGameplay";

// 7.30's X-Ray llamas (Core-Backend #406): "V-Buck Llamas" became X-Ray Llamas, "Mini Llamas and Event Llamas" did not,
// and they can no longer be bought several at once (Epic's announcement, January 2019). The X-RAY page,
// PrerolledLlamaStoreRoot, reads "CardPackStorePreroll", one "Upgrade" and one "Shared" offer: UFortLlamaStoreBase's
// OfferCategoriesToDisplay are matched against each offer's catalogGroup (FCatalogOffer +0x98; 8.20 0x350ECF0), not its
// categories, so an offer in no listed group is never shown (Core-Backend #412). So from 7.30 the Upgrade Llama for 50
// V-Bucks (group "Upgrade") and for an Upgrade Llama Token ("Shared", 🟡 Core's reading of the group) are
// sold there, each with its preview (store/preroll.js), and leave the LOOT page with the ten-llama offer.
export const xrayBuild = 4834550;
const prerollStorefront = "CardPackStorePreroll";
const xrayOffers = [
  { offerId: "core_xray_cardpack_bronze", templateId: "CardPack:cardpack_bronze", title: "Upgrade Llama", currencyType: "MtxCurrency",
    currencySubType: "", price: 50, preroll: true, catalogGroup: "Upgrade",
    dailyLimit: upgradeLlamaDailyLimit.limit, dailyLimitFirstBuild: upgradeLlamaDailyLimit.firstBuild },
  { offerId: "core_xray_voucher_cardpack_bronze", templateId: "CardPack:cardpack_bronze", title: "Upgrade Llama", currencyType: "GameItem",
    currencySubType: "AccountResource:voucher_cardpack_bronze", price: 1, preroll: true, catalogGroup: "Shared" }
];
const hasXray = () => Number(currentBuild()) >= xrayBuild;
// The X-Ray offers the requesting build sells.
export const prerollOffers = () => (hasXray() ? xrayOffers.filter((offer) => getCardPack(offer.templateId)) : []);
const soldAsXray = new Set(["core_cardpack_bronze", "core_cardpack_bronze_x10", "core_voucher_cardpack_bronze"]);

// An offer of the item shop, with its section and tile from 15.10 (store/shopsections.js).
function shopOfferJson(storefront, offer, index) {
  const entry = offerJson(offer, -index);
  return { ...entry, ...levelBundleEntry(offer), metaInfo: [...entry.metaInfo, ...sectionMetaInfo(storefront, offer)] };
}

const holds = (profile, templateId) => Object.values(profile?.items ?? {})
  .some((item) => item.templateId.toLowerCase() === templateId.toLowerCase() && item.quantity > 0);

// profile: the viewer's profile0, for the vouchers only shown to players who have one. Battle Royale's storefronts
// (store/itemshop.js) hold the day's offers in 1.8 and later, nothing before; its Season Shop (store/seasonshop.js) is
// 1.8.2's and later. Save the World's Event Store (store/eventstore.js) is 1.11's, while Survive the Holidays runs (and 2.3's to 2.4.2's storms, and 2.5's Spring It On!). The
// Battle Pass's storefront (battlepass/season2.js) is 1.11's; athena, the viewer's athena profile, leaves out a pass
// they own.
export function storefronts(profile, now = new Date(), { athena, accountId, vbuckPacks = false } = {}) {
  const shown = allOffers().filter((offer) => offer.currencyType !== "GameItem" || offer.always
    || listedVouchers.some((voucher) => voucher.toLowerCase() === offer.currencySubType.toLowerCase())
    || holds(profile, offer.currencySubType));
  const itemShop = Object.entries(withCommunityWinner(itemShopOffers(now), now))
    .map(([name, offers]) => ({ name, catalogEntries: layOutTiles(offers).map((offer, index) => shopOfferJson(name, offer, index)) }));
  const seasonShop = { name: seasonStorefront, catalogEntries: seasonShopOffers().map((offer, index) => offerJson(offer, -index)) };
  const eventStore = Object.entries(eventStoreOffers(now))
    .map(([name, offers]) => ({ name, catalogEntries: offers.map((offer, index) => offerJson(offer, -index)) }));
  // An owner keeps the pass offer while it can be gifted (Core-Backend #475): Epic's catalog was the same for every account.
  // A second purchase of it is still refused (PurchaseCatalogEntry). While Battle Pass gifting is on, the season storefront
  // also holds the season tab's gift offer and the "BPGifting" storefront its token offer (store/gifting.js
  // battlePassGiftOffers), which give 10.00 to 11.00's tab its Gift button, the way an owner gifts.
  const ownsPass = athena?.stats.attributes.book_purchased === true;
  const giftOffers = battlePassGiftOffers();
  // The gift offer goes in before the Battle Bundle (Core-Backend #590). The later builds' Battle Pass screens
  // (UBattlePassScreen::ParseStoreCatalog, 12.00 0xFFFF8008936D2B50, 14.00 0xFFFF80099EB20170; UBattlePassPurchaseScreen's,
  // 14.00 0xFFFF80099EB1FB20) read the storefront by sortPriority, highest first, and keep each offer that is neither the
  // season's pass nor its level offer as the bundle, the gift offer too, so the last one wins. Behind the bundle the gift
  // offer took the second button ("Buy {0}" with the offer's title, "Battle Pass"), and its purchase is refused.
  const passOffers = battlePassOffers()
    .filter((offer) => offer.battlePass === "tier" || !ownsPass || (offer.battlePass === "pass" && offerGiftingOn(offer)));
  const afterPass = passOffers.findIndex(({ battlePass }) => battlePass !== "pass");
  passOffers.splice(afterPass < 0 ? passOffers.length : afterPass, 0, ...giftOffers.filter(({ seasonGift }) => seasonGift));
  const battlePass = [
    ...(passOffers.length ? [{ name: passOffers[0].storefront, catalogEntries: passOffers.map((offer, index) => shopOfferJson(offer.storefront, offer, index)) }] : []),
    ...giftOffers.filter(({ seasonGift }) => !seasonGift).map((offer) => ({ name: offer.storefront, catalogEntries: [offerJson(offer, 0)] }))
  ];
  // The Store tab's V-Bucks packs, while the admin panel has them on (store/currency.js).
  const currency = { name: currencyStorefront, catalogEntries: (vbuckPacks ? currencyOffers(accountId, profile) : []).map((offer, index) => offerJson(offer, -index)) };
  // 11.20's item shop Limited Time Offers section (BRStarterKits): the real-money packs and bundles with cosmetics, and the limited
  // time bundles priced in V-Bucks, sold whether the real-money packs are on or not (store/currency.js).
  const starterKits = { name: starterKitsStorefront, catalogEntries: [...(vbuckPacks ? starterKitsOffers(accountId, profile) : []), ...starterKitsMtxOffers(now)]
    .map((offer, index) => shopOfferJson(starterKitsStorefront, offer, index)) };
  // 5.0's Founder's Packs sale (store/currency.js), bought through the same purchase flow.
  const founders = { name: foundersStorefront, catalogEntries: (vbuckPacks ? foundersOffers(accountId, profile) : []).map((offer, index) => offerJson(offer, -index)) };
  const cardPacks = shown.map((offer, index) => offerJson(offer, -index));
  return [
    { name: "CardPackStore", catalogEntries: cardPacks },
    { name: "CardPackStorePromo", catalogEntries: [] },
    ...(Number(currentBuild()) >= llamaStoreBuild ? [{ name: llamaStorefront,
      catalogEntries: hasXray() ? shown.filter((offer) => !soldAsXray.has(offer.offerId)).map((offer, index) => offerJson(offer, -index)) : cardPacks }] : []),
    ...(hasXray() ? [{ name: prerollStorefront, catalogEntries: prerollOffers().map((offer, index) => offerJson(offer, -index)) }] : []),
    ...[...itemShop, seasonShop, ...eventStore, ...battlePass, starterKits, founders, currency].filter(({ catalogEntries }) => catalogEntries.length)
  ];
}

// An offer on sale now: the llama store's, one of the item shop's of the day, the Season Shop's, the Event Store's or the
// Battle Pass's.
export const findOffer = (offerId, now = new Date()) => [...allOffers(), ...prerollOffers(), ...Object.values(withCommunityWinner(itemShopOffers(now), now)).flat(), ...seasonShopOffers(),
  ...Object.values(eventStoreOffers(now)).flat(), ...battlePassGiftOffers(), ...starterKitsMtxOffers(now)].find((offer) => offer.offerId === offerId) ?? anyBattlePassOffer(offerId);
