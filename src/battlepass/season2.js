import { athenaCosmetics, athenaSeason } from "../gamedata/athena.js";
import { getItem } from "../gamedata/items.js";
import { addedReward, isReplaceable, withChanges } from "./rewards.js";
import { currentBattlePassConfig } from "./season1.js";

// Season 2's Battle Pass (1.11, CL-3807424; Core-Backend #145). 1.11's Battle Pass tab is AthenaSeasonTab
// (USeasonPassScreenBase, a UFortDirectAcquisitionWidgetBase): its offers are the season's storefront's (AthenaSeason2's
// SeasonStorefront, "BRSeason2"), and the first one the tab is given (GenerateOfferWidget keeps the first valid offer as
// SeasonCatalogOffer) is what its Purchase button buys, through AthenaDirectAcquisitionMTXDetails, the item shop's
// purchase screen: "Purchase the {ItemName} to claim all the rewards you've earned", the offer's name. Without an offer
// the button says "Purchase currently unavailible." Its tiers are bought in AthenaSeasonLevelConfirmationModal, which
// buys the catalog offer F86AC2ED4B3EA4B2D65EF1B2629572A0 (its BuyTierOfferID) once per tier, 1 to 10 at a time
// (MaxExtraLevelsYouCanBuyInOneGo 9, the purchase quantity), showing 150 V-Bucks a tier (GetVBuckPrice) and "GET
// V-BUCKS" once the player can't pay for one.
//
// The offers are the season's storefront's, Epic's prices: the Battle Pass for 950 V-Bucks and the Battle Pass Bundle
// (the Battle Pass and 25 tiers) for 2,800, its display asset DA_BR_Season2_BattlePass (FortMtxOfferData, its details
// art T-BattlePass-Season2), and the tier offer for 150 V-Bucks a tier under the id the client buys. The pass comes first,
// for the tab. Each grants nothing itself (no item grants): buying one sets the athena profile's Battle Pass stats
// (profiles/seasons.js), and an owned pass leaves the storefront, as the tab then shows the tiers to buy instead.
// The admin panel's Battle Pass tab sets the pass and bundle prices (battlepass.season2); a tier's is the client's.
//
// The purchase screen (Core-Backend #156) shows the offer's own texts: its Title over its ShortDescription ("BATTLE PASS",
// "SEASON 2"), its Description below, and the regular price struck through beside the final one (1,800, 950). The pass's
// are Epic's BRSeason2 offer's, C3BA14F04F4D56FC1D490F8011B56553 (BR.Season2.BattlePass.01: "Season 2: Dec 14 - Feb 20",
// what the pass gives at once and what it unlocks, regularPrice 1,800 and finalPrice 950 PercentOff), and the tier's
// Epic's F86AC2ED4B3EA4B2D65EF1B2629572A0 (BR.Season2.SingleTier.01, "Battle Pass Level", "Get great rewards now!").
// Epic's Season 2 storefront had no bundle offer of its own (its offer texts have one from Season 3: "Battle Bundle",
// "Battle pass + 25 tiers!"); Core's bundle takes Season 3's form with what Season 2's pass and its first 25 tiers give
// (🟡 Core's text: tiers 1 to 26 of AthenaSeason2's BookXpSchedulePaid and BookXpScheduleFree).
//
// Season 3's Battle Pass (3.0, CL-3901517) is AthenaSeason3's: 100 tiers, the BRSeason3 storefront, its own display
// assets (DA_BR_Season3_BattlePass, and DA_BR_Season3_BattlePassWithLevels for the bundle, "Battle pass + 25 tiers!"),
// at Epic's prices, 950 and 2,800 V-Bucks. Its tier 1 Battle Pass rewards give the weekly challenges
// (ChallengeBundleSchedule:season3_challenge_schedule, profiles/challenges.js) in place of Season 2's daily one.
// AthenaSeason3 names a tier offer of its own (BattlePassLevelOfferID E2D7975EFEC54A45900D8D9A6D9D273C) while 3.0's
// AthenaSeasonLevelConfirmationModal still has Season 2's BuyTierOfferID: the storefront's tier offer is the season's,
// and a purchase of either id buys tiers. The offers' texts are Core's (🟡: Epic's Season 3 catalog isn't at hand), in
// Season 2's form, from what AthenaSeason3's pass and its first 26 tiers give, and the pass's offer id is Core's.
// Season 4's Battle Pass (4.0, CL-4039451) is AthenaSeason4's the same way: 100 tiers, the BRSeason4 storefront, its own
// display assets (DA_BR_Season4_BattlePass, DA_BR_Season4_BattlePassWithLevels), its own tier offer
// (BattlePassLevelOfferID E9527AF46F4B4A9CAE98D91F2AA53CB6), at Epic's prices ("100 tiers. OVER 100 rewards. Still 950
// V-Bucks!"; the bundle 2,800 as Season 3's). Its tier 1 Battle Pass rewards give Carbide and Battlehawk and the weekly
// challenges (Season4_Challenge_Schedule: each week's, the Carbide progressive challenges and the Blockbuster
// challenges), its free tier 2 the starter challenges and its tier 100 Omega's (Season4_ProgressiveB_Schedule). The
// offers' texts are Core's again, in Season 3's form, from what AthenaSeason4's pass and its first 26 tiers give.
// Season 5's Battle Pass (5.0, CL-4214610) is AthenaSeason5's the same way: 100 tiers, the BRSeason5 storefront, its own
// display assets (DA_BR_Season5_BattlePass, DA_BR_Season5_BattlePassWithLevels), its own tier offer
// (BattlePassLevelOfferID 4B2E310BC1AE40B292A16D5AAD747E0A), at Epic's prices (Update v5.00: "100 levels, over 100 new
// rewards. Available in-game right now for 950 V-Bucks"; the bundle 2,800 as Season 4's). Its tier 1 Battle Pass rewards
// give Drift and Huntress, the Battle Pass's half of the weekly challenges and the Road Trip challenges
// (Season5_Paid_Schedule) and Drift's progressive challenges (_ProgressiveA_), its tier 100 Ragnarok's (_ProgressiveB_);
// the free half of the weeks is every player's (SeasonGrantsToEveryone, profiles/athena.js). The offers' texts are Core's
// again, in Season 4's form, from what AthenaSeason5's pass and its first 26 tiers give.
// Season 6's Battle Pass (6.00, CL-4402180; CL-4395664 plays on its data) is AthenaSeason6's the same way: 100 tiers, the
// BRSeason6 storefront, its own display assets (DA_BR_Season6_BattlePass, DA_BR_Season6_BattlePassWithLevels), its own
// tier offer (BattlePassLevelOfferID A6FE59C497B844068E1B5D84396F19BA), at Epic's prices (Update v6.00: "New Season, new
// Battle Pass. 100 levels, over 100 new rewards. Available in-game right now for 950 V-Bucks"; the bundle 2,800, the
// Fortnite Wiki's Season 6). Its tier 1 Battle Pass rewards give DJ Yonder and Calamity, the Hunting Party challenges
// (Season6_Paid_Schedule) and Calamity's progressive challenges (_ProgressiveA_, her Reckoning pickaxe), its tier 100 Dire's
// (_ProgressiveB_, his Wolfpack back bling); the free half of the weeks is every player's (Season6_Free_Schedule,
// SeasonGrantsToEveryone). It is the first with pets (Bonesy, Camo, Scales: back blings) and lobby music (Squeaky Clean,
// Eerie, OG (Remix)). The offers' texts are Core's again, in Season 5's form, from what AthenaSeason6's pass and its
// first 26 tiers give.
// Season 7's Battle Pass (7.00, CL-4629139) is AthenaSeason7's the same way: 100 tiers, the BRSeason7 storefront, its own
// display assets (DA_BR_Season7_BattlePass, DA_BR_Season7_BattlePassWithLevels), its own tier offer (BattlePassLevelOfferID
// 64A3020B098841A7805EE257D68C554F), at Epic's prices (Update v7.00: "New Season, new Battle Pass. 100 levels, over 100 new
// rewards. Available in-game right now for 950 V-Bucks"; the bundle 2,800, the Fortnite Wiki's Season 7). Its tier 1
// Battle Pass rewards give Zenith and Lynx, the Snowfall challenges (Season7_Paid_Schedule's cumulative bundle: complete
// weekly challenges, collect the loading screens' tokens) and Zenith's and Lynx's progressive challenges (_ProgressiveA_),
// its tier 23 Sgt. Winter's (Season7_SgtWinter_Schedule), its tier 100 The Ice King's (Season7_IceKing_Schedule); the free
// half of the weeks is every player's (Season7_Free_Schedule, SeasonGrantsToEveryone). It is the first with Wraps (six,
// AthenaItemWrap: profiles/athena.js's ItemWrap slots) and has two pets (Hamirez, Remus). The offers' texts are Core's
// again, in Season 6's form, from what AthenaSeason7's pass and its first 26 tiers give.
// Season 8's Battle Pass (8.00, CL-5203069) is AthenaSeason8's the same way: 100 tiers, the BRSeason8 storefront, its own
// display assets (DA_BR_Season8_BattlePass, DA_BR_Season8_BattlePassWithLevels), its own tier offer (BattlePassLevelOfferID
// E07E41D52D4A425F8DC6592496B75301), at Epic's prices (Update v8.00's pass, 950 V-Bucks; the bundle 2,800). Its tier 1
// Battle Pass rewards give Blackheart and Hybrid, the Discovery challenges (Season8_Paid_Schedule's cumulative bundle) and
// their progressive challenges (_ProgressiveA_), the free half of the weeks is every player's (Season8_Free_Schedule,
// SeasonGrantsToEveryone), and its tier 100 Luxe (Season8_Shiny_Schedule). The offers' texts are Core's again, in Season
// 7's form, from what AthenaSeason8's pass and its first 25 tiers give.
// Season 9's Battle Pass (9.00, CL-6337466) is AthenaSeason9's the same way: 100 tiers, the BRSeason9 storefront, its own
// display assets (DA_BR_Season9_BattlePass, DA_BR_Season9_BattlePassWithLevels), its own tier offer (BattlePassLevelOfferID
// 33E185A84ED7B64F2856E69AADFD092C), at Epic's prices (Update v9.00: "New Season, new Battle Pass. 100 levels, over 100 new
// rewards. Available in-game right now for 950 V-Bucks"; the bundle 2,800). Its tier 1 Battle Pass rewards give Rox and
// Sentinel, their progressive challenges (Season9_Paid_Schedule), the cumulative challenges (Season9_Cumulative_Schedule)
// and the Fortbytes (Season9_Fortbyte_Schedule, events/fortbytes.js); the free half of the weeks is every player's
// (Season9_Free_Schedule, SeasonGrantsToEveryone), and its tier 100 Vendetta (Season9_BattleSuit_Schedule). The offers'
// texts are Core's again, in Season 8's form, from what AthenaSeason9's pass and its first 25 tiers give.
// Season X's Battle Pass (10.00, CL-7704164) is AthenaSeason10's the same way: 100 tiers, the BRSeason10 storefront, its own
// display assets (DA_BR_Season10_BattlePass, DA_BR_Season10_BattlePassWithLevels), its own tier offer
// (BattlePassLevelOfferID AF1B7AC14A5F6A9ED255B88902120757), at Epic's prices (the Fortnite Wiki's Season X: 950 V-Bucks, the
// bundle 2,800). Its tier 1 Battle Pass rewards give Catalyst and X-Lord, the Missions (Season10_Mission_Schedule, a Mission
// a week, and Season10_SeasonLevel_Mission_Schedule), the Zero Point challenges (Season10_SeasonX_Schedule) and the seven
// outfits' style schedules (Season10_<outfit>_Schedule); its tier 100 Ultima Knight. AthenaSeason10 has no
// SeasonGrantsToEveryone: Season X's Missions are the Battle Pass's (Update v10.00: "Missions ... New Battle Pass
// feature!"). The offers' texts are Core's again, in Season 9's form, from what AthenaSeason10's pass and its first 25
// tiers give.
// Chapter 2 Season 1's Battle Pass (11.00, CL-9603448) is AthenaSeason11's the same way: 100 tiers, the BRSeason11
// storefront, its own display assets (DA_BR_Season11_BattlePass, DA_BR_Season11_BattlePassWithLevels), its tier offer
// (BattlePassLevelOfferID 70DBDA11425B10AF7A005D82DB54BC59), and, new in 11.00's UAthenaSeasonItemDefinition, the pass's own
// offer id (BattlePassOfferId 571D433C47E98F020EF099894CAF3B6A), which is the pass's offer here. Its tier 1 Battle Pass
// rewards give Turk and Journey and the Alter Ego challenges (Season11_AlterEgo_Schedule), its tier 100 Fusion and the
// Unfused challenges. The season is XP only (profiles/athena.js): tiers come with the season levels, no Battle Stars. The
// offers' texts are Core's again, in Season X's form, from what AthenaSeason11's pass and its first 25 tiers give.
// The admin panel's Battle Pass tab sets each season's pass and bundle prices (battlepass.season2, .season3, .season4,
// .season5, .season6, .season7, .season8, .season9, .season10, .season11, .season12, .season13, .season14, .season15, .season16).
export const tierOfferId = "F86AC2ED4B3EA4B2D65EF1B2629572A0";
export const tierPrice = 150;
export const bundleTiers = 25;

export const defaultSeasonTwo = { battlePassPrice: 950, bundlePrice: 2800 };
// Each season's default prices: Season 3's, Season 4's, Season 5's, Season 6's and Season 7's are Season 2's.
export const defaultSeasonPrices = { 2: defaultSeasonTwo, 3: { battlePassPrice: 950, bundlePrice: 2800 }, 4: { battlePassPrice: 950, bundlePrice: 2800 },
  5: { battlePassPrice: 950, bundlePrice: 2800 }, 6: { battlePassPrice: 950, bundlePrice: 2800 }, 7: { battlePassPrice: 950, bundlePrice: 2800 },
  8: { battlePassPrice: 950, bundlePrice: 2800 }, 9: { battlePassPrice: 950, bundlePrice: 2800 }, 10: { battlePassPrice: 950, bundlePrice: 2800 },
  11: { battlePassPrice: 950, bundlePrice: 2800 }, 12: { battlePassPrice: 950, bundlePrice: 2800 }, 13: { battlePassPrice: 950, bundlePrice: 2800 },
  14: { battlePassPrice: 950, bundlePrice: 2800 }, 15: { battlePassPrice: 950, bundlePrice: 2800 }, 16: { battlePassPrice: 950, bundlePrice: 2800 } };

export function sanitizeSeasonPrices(input, current, defaults = defaultSeasonTwo) {
  const result = { ...defaults, ...(current ?? {}) };
  if (!input || typeof input !== "object" || Array.isArray(input)) return result;
  for (const key of Object.keys(defaults)) {
    const value = Number(input[key]);
    if (input[key] !== undefined && Number.isInteger(value) && value >= 0 && value <= 100000) result[key] = value;
  }
  return result;
}
export const sanitizeSeasonTwo = (input, current = defaultSeasonTwo) => sanitizeSeasonPrices(input, current, defaultSeasonTwo);

// A season's Battle Pass prices (battlepass.season<n>).
export const seasonPassConfig = (season) => sanitizeSeasonPrices(currentBattlePassConfig()?.[`season${season}`], undefined,
  defaultSeasonPrices[season] ?? defaultSeasonTwo);
export const seasonTwoConfig = () => seasonPassConfig(2);

export const battlePassOfferId = "C3BA14F04F4D56FC1D490F8011B56553";
const passRegularPrice = 1800;
const passDescription = [
  "Season 2: Dec 14 - Feb 20", "",
  "Instantly get these items valued at over 2000 V-Bucks.",
  "  • Blue Squire Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP", "  • Extra Battle Pass Daily Challenge", "",
  "Play to level up your Battle Pass, unlocking up to 65+ rewards worth 12,000 V-Bucks (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Black Knight plus 2 other outfits", "  • 3 Harvesting Tools", "  • 2 Gliders", "  • 1000 V-Bucks", "  • 60% Bonus Season Match XP",
  "  • 20% Bonus Season Friend Match XP", "  • 2 Animated Emotes", "  • 13 2D Emotes", "  • and more!"
].join("\r\n");
const bundleDescription = [
  "Season 2: Dec 14 - Feb 20", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Blue Squire Outfit", "  • Royale Knight Outfit", "  • Pulse Axe Harvesting Tool", "  • Get Down! Glider", "  • 2 Animated Emotes",
  "  • 500 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP", "  • Extra Battle Pass Daily Challenge", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to the Black Knight at tier 70. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season3PassDescription = [
  "Season 3: Feb 22 - Apr 30", "",
  "Instantly get these items:",
  "  • Mission Specialist Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP", "  • Exclusive Weekly Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • The Reaper plus 4 other outfits", "  • 2 Harvesting Tools", "  • 2 Gliders", "  • 2 Back Blings", "  • 5 Contrails", "  • 1300 V-Bucks",
  "  • 70% Bonus Season Match XP", "  • 30% Bonus Season Friend Match XP", "  • 3 Emotes", "  • 17 Emoticons", "  • and more!"
].join("\r\n");
const season3BundleDescription = [
  "Season 3: Feb 22 - Apr 30", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Mission Specialist Outfit", "  • Rust Lord Outfit", "  • Sawtooth Harvesting Tool", "  • Rainbow Rider Glider", "  • Precision Back Bling",
  "  • 400 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP", "  • Exclusive Weekly Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to The Reaper at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season4PassDescription = [
  "Season 4: May 1 - Jul 12", "",
  "Instantly get these items:",
  "  • Carbide Outfit", "  • Battlehawk Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Omega plus 4 other outfits", "  • Progressive Carbide and Omega challenges", "  • 1 Harvesting Tool", "  • 3 Gliders", "  • 1 Back Bling",
  "  • 5 Contrails", "  • 8 Loading Screens", "  • 1300 V-Bucks", "  • 120% Bonus Season Match XP", "  • 40% Bonus Season Friend Match XP",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season4BundleDescription = [
  "Season 4: May 1 - Jul 12", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Carbide Outfit", "  • Battlehawk Outfit", "  • Teknique Outfit", "  • Gale Force Glider", "  • Retro Sci-fi Loading Screen",
  "  • 300 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP", "  • Exclusive Weekly Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Omega at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season5PassDescription = [
  "Season 5: Jul 12 - Sep 26", "",
  "Instantly get these items:",
  "  • Drift Outfit", "  • Huntress Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Ragnarok plus 4 other outfits", "  • Progressive Drift and Ragnarok challenges", "  • 1 Harvesting Tool", "  • 3 Gliders", "  • 1 Back Bling",
  "  • 4 Contrails", "  • 10 Loading Screens", "  • 1300 V-Bucks", "  • 120% Bonus Season Match XP", "  • 40% Bonus Season Friend Match XP",
  "  • Toys, Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season5BundleDescription = [
  "Season 5: Jul 12 - Sep 26", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Drift Outfit", "  • Huntress Outfit", "  • Redline Outfit", "  • Balloon Axe Harvesting Tool", "  • Cruiser Glider",
  "  • 400 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP", "  • Exclusive Weekly Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Ragnarok at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season6PassDescription = [
  "Season 6: Sep 27 - Dec 5", "",
  "Instantly get these items:",
  "  • DJ Yonder Outfit", "  • Calamity Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Dire plus 4 other outfits", "  • Progressive Calamity and Dire challenges", "  • 3 Pets", "  • 3 Music Tracks", "  • 1 Harvesting Tool",
  "  • 3 Gliders", "  • 2 Back Blings", "  • 4 Contrails", "  • 10 Loading Screens", "  • 1300 V-Bucks", "  • 120% Bonus Season Match XP",
  "  • 40% Bonus Season Friend Match XP", "  • Toys, Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season6BundleDescription = [
  "Season 6: Sep 27 - Dec 5", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • DJ Yonder Outfit", "  • Calamity Outfit", "  • Giddy-up Outfit", "  • Bonesy Pet", "  • Smash Up Harvesting Tool", "  • Picnic Glider",
  "  • Squeaky Clean Music", "  • 300 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP", "  • Exclusive Weekly Challenges",
  "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Dire at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season7PassDescription = [
  "Season 7: Dec 6 - Feb 27", "",
  "Instantly get these items:",
  "  • Zenith Outfit", "  • Lynx Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • The Ice King plus 4 other outfits", "  • Progressive Zenith, Lynx, Sgt. Winter and The Ice King challenges", "  • 6 Wraps", "  • 2 Pets",
  "  • 2 Music Tracks", "  • 3 Gliders", "  • 2 Back Blings", "  • 4 Contrails", "  • 8 Loading Screens", "  • 1300 V-Bucks",
  "  • 120% Bonus Season Match XP", "  • 40% Bonus Season Friend Match XP", "  • Toys, Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season7BundleDescription = [
  "Season 7: Dec 6 - Feb 27", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Zenith Outfit", "  • Lynx Outfit", "  • Sgt. Winter Outfit", "  • Hamirez Pet", "  • Perfect Present Back Bling", "  • Tactical Sleigh Glider",
  "  • 3 Wraps", "  • Festive Music", "  • 300 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to The Ice King at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season8PassDescription = [
  "Season 8: Feb 28 - May 8", "",
  "Instantly get these items:",
  "  • Blackheart Outfit", "  • Hybrid Outfit", "  • 50% Bonus Season Match XP", "  • 10% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Luxe plus 4 other outfits", "  • Progressive Blackheart and Hybrid challenges", "  • 6 Wraps", "  • 2 Music Tracks",
  "  • 3 Gliders", "  • 3 Back Blings", "  • 4 Contrails", "  • 8 Loading Screens", "  • 1300 V-Bucks",
  "  • 120% Bonus Season Match XP", "  • 40% Bonus Season Friend Match XP", "  • Toys, Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season8BundleDescription = [
  "Season 8: Feb 28 - May 8", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Blackheart Outfit", "  • Hybrid Outfit", "  • Sidewinder Outfit", "  • Cobra Back Bling", "  • Woodsy Pet",
  "  • 300 V-Bucks", "  • 70% Bonus Season Match XP", "  • 20% Bonus Season Friend Match XP", "  • Exclusive Weekly Challenges",
  "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Luxe at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season9PassDescription = [
  "Season 9: May 9 - Jul 31", "",
  "Instantly get these items:",
  "  • Rox Outfit", "  • Sentinel Outfit", "  • 50% Bonus Season Match XP", "  • 60% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "  • Fortbytes", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Vendetta plus 4 other outfits", "  • Progressive Rox, Sentinel and Vendetta challenges", "  • 6 Wraps", "  • 1 Pet", "  • 2 Music Tracks",
  "  • 3 Gliders", "  • 4 Contrails", "  • 8 Loading Screens", "  • 1300 V-Bucks",
  "  • 120% Bonus Season Match XP", "  • 120% Bonus Season Friend Match XP", "  • Toys, Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season9BundleDescription = [
  "Season 9: May 9 - Jul 31", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Rox Outfit", "  • Sentinel Outfit", "  • Bunker Jonesy Outfit", "  • Turbo Spin Glider", "  • Ripe Rippers Harvesting Tool",
  "  • 2 Wraps", "  • Justice Music", "  • 300 V-Bucks", "  • 70% Bonus Season Match XP", "  • 80% Bonus Season Friend Match XP",
  "  • Exclusive Weekly Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Vendetta at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season10PassDescription = [
  "Season X: Aug 1 - Oct 6", "",
  "Instantly get these items:",
  "  • Catalyst Outfit", "  • X-Lord Outfit", "  • 50% Bonus Season Match XP", "  • 60% Bonus Season Friend Match XP",
  "  • Missions", "",
  "Play to level up your Battle Pass, unlocking up to 100 tiers of rewards (typically takes 75 to 150 hours of play). Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Ultima Knight plus 4 other outfits", "  • Progressive Catalyst, X-Lord and Ultima Knight challenges", "  • 5 Wraps", "  • 2 Music Tracks",
  "  • 4 Gliders", "  • 4 Contrails", "  • 14 Loading Screens", "  • 1300 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season10BundleDescription = [
  "Season X: Aug 1 - Oct 6", "",
  `Instantly get the Battle Pass and ${bundleTiers} tiers.`,
  "  • Catalyst Outfit", "  • X-Lord Outfit", "  • Tilted Teknique Outfit", "  • Junk Bucket Glider", "  • Cosmic Cleavers Harvesting Tool",
  "  • Emote Camo Wrap", "  • The Final Showdown Music", "  • 300 V-Bucks", "  • 70% Bonus Season Match XP", "  • 80% Bonus Season Friend Match XP",
  "  • Missions", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Ultima Knight at tier 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const season11PassDescription = [
  "Chapter 2 - Season 1", "",
  "Instantly get these items:",
  "  • Turk Outfit", "  • Journey Outfit", "  • Alter Ego Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 levels of rewards. Earn XP and Medals in every match. Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Fusion plus 4 other outfits", "  • Progressive Alter Ego and Unfused challenges", "  • 6 Wraps", "  • 3 Music Tracks",
  "  • 5 Gliders", "  • 5 Contrails", "  • 16 Loading Screens", "  • 1500 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season11BundleDescription = [
  "Chapter 2 - Season 1", "",
  `Instantly get the Battle Pass and ${bundleTiers} levels.`,
  "  • Turk Outfit", "  • Journey Outfit", "  • Rippley vs Sludge Outfit", "  • Sky Trawler Glider", "  • Angler Axes Harvesting Tool",
  "  • Slurpstream Wrap", "  • 300 V-Bucks", "  • Alter Ego Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Fusion at level 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
// 12.00's (CL-11556442) AthenaSeason12: its tier 1 Battle Pass rewards give Maya (CID_695 DesertOpsCamo, with
// S12_HeroSelections' customization) and Agent Peely (CID_701 BananaAgent) and the Deadpool challenges (Season12_Donut_Schedule),
// tier 100 Midas (CID_694 CatBurglar); levels past 100 run to 1000 (Athena_Season12_ExtendedXP), and the Golden Agent styles
// come at levels 100 to 300 (MissionBundle_S12_Superlevel, profiles/athena.js). Core's texts, in Season 11's form.
const season12PassDescription = [
  "Chapter 2 - Season 2", "",
  "Instantly get these items:",
  "  • Maya Outfit", "  • Agent Peely Outfit", "  • Deadpool Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 levels of rewards. Earn XP in every match. Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Midas plus 5 other outfits", "  • Golden Agent styles past level 100", "  • 1500 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season12BundleDescription = [
  "Chapter 2 - Season 2", "",
  `Instantly get the Battle Pass and ${bundleTiers} levels.`,
  "  • Maya Outfit", "  • Agent Peely Outfit", "  • 300 V-Bucks", "  • Deadpool Challenges", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Midas at level 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
// 13.00's (CL-13649278) AthenaSeason13: its tier 1 Battle Pass rewards give Ocean (CID_771 OceanRider) and Fade (CID_777 RacerZero),
// the Build-A-Brella (S13_UmbrellaSelections' reward graph, bought by the tier's RewardEventGraphPurchaseToken, its challenges
// Season13_BuildABrella_Schedule), the styles' and the Sandcastle's challenges (Season13_Styles_Schedule, Season13_Sandcastle_Schedule);
// Scuba Jonesy, Jules, Kit and Siona at tiers 20 to 80 and Eternal Knight (CID_767 BlackKnight) at 100; 1,200 V-Bucks in the paid tiers
// and 300 in the free ones. Core's texts, in Season 12's form.
const season13PassDescription = [
  "Chapter 2 - Season 3", "",
  "Instantly get these items:",
  "  • Ocean Outfit", "  • Fade Outfit", "  • Build-A-Brella", "",
  "Play to level up your Battle Pass, unlocking up to 100 levels of rewards. Earn XP in every match. Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Eternal Knight plus 4 other outfits", "  • 1500 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season13BundleDescription = [
  "Chapter 2 - Season 3", "",
  `Instantly get the Battle Pass and ${bundleTiers} levels.`,
  "  • Ocean Outfit", "  • Fade Outfit", "  • Scuba Jonesy Outfit", "  • Build-A-Brella", "  • 300 V-Bucks", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Eternal Knight at level 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
// 14.00's (CL-14211474) AthenaSeason14: its tier 1 Battle Pass rewards give Thor (CID_845 HightowerTapas), Wolverine's weekly challenges
// (Season14_Wasabi_Schedule_01 to _09), the alternate styles' and the foils' (Season14_AlternateStyles_Schedule_*,
// Season14_SuperLevel_*_Schedule); She-Hulk at tier 22, Groot at 38, Storm at 53, Doctor Doom at 67, Mystique at 80 and Iron Man (CID_843
// HightowerTomato) at 93; 1,200 V-Bucks in the paid tiers and 300 in the free ones. Core's texts, in Season 13's form.
const season14PassDescription = [
  "Chapter 2 - Season 4", "",
  "Instantly get these items:",
  "  • Thor Outfit", "  • Wolverine Challenges", "",
  "Play to level up your Battle Pass, unlocking up to 100 levels of rewards. Earn XP in every match. Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Iron Man plus 5 other outfits", "  • 1500 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season14BundleDescription = [
  "Chapter 2 - Season 4", "",
  `Instantly get the Battle Pass and ${bundleTiers} levels.`,
  "  • Thor Outfit", "  • She-Hulk Outfit", "  • Wolverine Challenges", "  • 400 V-Bucks", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to Iron Man at level 93. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
// 15.00's (CL-14835335) AthenaSeason15: its tier 1 Battle Pass rewards give the Mandalorian (CID_960 Cosmos) and the Beskar Quests
// (Season15_Cosmos_Schedule_01, one more with each outfit); Reese (CID_965 SpaceFighter) at tier 15, Mancake at 29, Mave at 41, Kondor at 60, Lexa
// at 73, Menace at 83 and The Child (PetCarrier_015) at 100; 1,200 V-Bucks in the paid tiers and 300 in the free ones. Core's texts, in Season 13's form.
const season15PassDescription = [
  "Chapter 2 - Season 5", "",
  "Instantly get these items:",
  "  • The Mandalorian Outfit", "  • Beskar Quests", "",
  "Play to level up your Battle Pass, unlocking up to 100 levels of rewards. Earn XP in every match. Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Menace plus 5 other outfits", "  • 1500 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season15BundleDescription = [
  "Chapter 2 - Season 5", "",
  `Instantly get the Battle Pass and ${bundleTiers} levels.`,
  "  • The Mandalorian Outfit", "  • Reese Outfit", "  • Beskar Quests", "  • 300 V-Bucks", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to The Child at level 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
// 16.00's (CL-15685441) AthenaSeason16: its tier 1 Battle Pass rewards give Agent Jones (CID_989 ProgressiveJonesy) and the season's hidden style and
// Neymar Jr schedules; Lara Croft (CID_A_040 Temple) at tier 15, Tarana at 29, Raz at 50, Cluck at 61, Rebirth Raven at 77 and the Spire Assassin at
// 100; 1,200 V-Bucks in the paid tiers and 300 in the free ones. Core's texts, in Season 13's form.
const season16PassDescription = [
  "Chapter 2 - Season 6", "",
  "Instantly get these items:",
  "  • Agent Jones Outfit", "  • Neymar Jr Quests (later in the season)", "",
  "Play to level up your Battle Pass, unlocking up to 100 levels of rewards. Earn XP in every match. Want it all faster? You can use V-Bucks to buy levels any time!",
  "  • Spire Assassin plus 5 other outfits", "  • 1500 V-Bucks",
  "  • Sprays, Emotes and Emoticons", "  • and more!"
].join("\r\n");
const season16BundleDescription = [
  "Chapter 2 - Season 6", "",
  `Instantly get the Battle Pass and ${bundleTiers} levels.`,
  "  • Agent Jones Outfit", "  • Lara Croft Outfit", "  • 300 V-Bucks", "  • and more!", "",
  "Play to level up your Battle Pass the rest of the way, up to the Spire Assassin at level 100. Want it all faster? You can use V-Bucks to buy levels any time!"
].join("\r\n");
const seasonTexts = {
  2: { passOfferId: battlePassOfferId, pass: passDescription, bundle: bundleDescription, bundleAsset: "BattlePass" },
  3: { passOfferId: "core_br_season3_battlepass", pass: season3PassDescription, bundle: season3BundleDescription, bundleAsset: "BattlePassWithLevels" },
  4: { passOfferId: "core_br_season4_battlepass", pass: season4PassDescription, bundle: season4BundleDescription, bundleAsset: "BattlePassWithLevels" },
  5: { passOfferId: "core_br_season5_battlepass", pass: season5PassDescription, bundle: season5BundleDescription, bundleAsset: "BattlePassWithLevels" },
  6: { passOfferId: "core_br_season6_battlepass", pass: season6PassDescription, bundle: season6BundleDescription, bundleAsset: "BattlePassWithLevels" },
  7: { passOfferId: "core_br_season7_battlepass", pass: season7PassDescription, bundle: season7BundleDescription, bundleAsset: "BattlePassWithLevels" },
  8: { passOfferId: "core_br_season8_battlepass", pass: season8PassDescription, bundle: season8BundleDescription, bundleAsset: "BattlePassWithLevels" },
  9: { passOfferId: "core_br_season9_battlepass", pass: season9PassDescription, bundle: season9BundleDescription, bundleAsset: "BattlePassWithLevels" },
  10: { passOfferId: "core_br_season10_battlepass", pass: season10PassDescription, bundle: season10BundleDescription, bundleAsset: "BattlePassWithLevels" },
  11: { passOfferId: "core_br_season11_battlepass", pass: season11PassDescription, bundle: season11BundleDescription, bundleAsset: "BattlePassWithLevels" },
  12: { passOfferId: "core_br_season12_battlepass", pass: season12PassDescription, bundle: season12BundleDescription, bundleAsset: "BattlePassWithLevels" },
  13: { passOfferId: "core_br_season13_battlepass", pass: season13PassDescription, bundle: season13BundleDescription, bundleAsset: "BattlePassWithLevels" },
  14: { passOfferId: "core_br_season14_battlepass", pass: season14PassDescription, bundle: season14BundleDescription, bundleAsset: "BattlePassWithLevels" },
  15: { passOfferId: "core_br_season15_battlepass", pass: season15PassDescription, bundle: season15BundleDescription, bundleAsset: "BattlePassWithLevels" },
  16: { passOfferId: "core_br_season16_battlepass", pass: season16PassDescription, bundle: season16BundleDescription, bundleAsset: "BattlePassWithLevels" }
};

// The free Season 8 Battle Pass (CoreV2 #757). 7.40's (CL-5046157) Overtime Challenges give Token:Athena_FreeBattlePassToken
// ("Season 8 Battle Pass", events/overtime.js); 8.00's (CL-5203069) paks no longer have it, but
// Token:Athena_BattlePassDiscountToken_S08 (FortTokenType, ProfileType Athena, "Season 8 Battle Pass", the Battle Pass
// icon T-FNBR-BattlePass), which AthenaSeason8 names as its FreeTokenItemPrimaryAssetId (UAthenaSeasonItemDefinition
// +0x3A0). 8.00's Battle Pass tab reads it: UFortMcpProfileAthena 0xDB7580 (HasUnclaimedBattlePassDiscountToken) is false
// once book_purchased is set in the profile's season (season_num), else true while the athena profile holds the
// "Token:<name>" the season names; USeasonPassScreenBase::CanClaimBattlePassDiscountToken (0x33D26D0) also needs
// UFortRuntimeOptions' bEnableBattlePass and bEnableBattlePassTokenClaim (+0x106, +0x108; the constructor 0x162ED10
// sets both). AthenaSeasonTab then shows "You have earned a free Season {SeasonNum} Battle Pass, claim it now!", and its
// ClaimFreeSeasonBtn opens BattlePassDirectAcquisitionScreen on the season's storefront (OpenPurchaseScreen), the same
// screen the purchase button opens, whose tiles are the storefront's offers that pass their requirements (8.00's check
// 0xA92280 with the store's requirement check on: RequireItemOwnership counts the item over every profile, 0xA97F20). The
// token is a discount on the season's offers (Aqua-Boi on #757: the bundle was 1,850 V-Bucks with it): its holder is
// offered the pass for 0 V-Bucks and the bundle for 2,800 less the pass's 950, gated by RequireItemOwnership of the token,
// and the full-price pass and bundle are denied to them (DenyOnItemOwnership). Buying either discounted one takes the
// token (services/mcp/commands/PurchaseCatalogEntry.js). Every player is sent all four, as the client checks the
// requirements itself: the catalog it holds was fetched at login, before the quest login that gives the token, and a
// first catalog that left the discounted ones out showed a holder only the bundle (#757's live test).
// 🟡 The offers' ids and the token's being taken by the purchase are Core's: Epic's BRSeason8 catalog isn't at hand.
const seasonFreeTokens = { 8: "Token:athena_battlepassdiscounttoken_s08" };
// The token that gives the season's pass for free (its FreeTokenItemPrimaryAssetId), in a build whose data has it.
export const seasonFreeToken = () => {
  const token = seasonFreeTokens[athenaSeason()?.seasonNumber];
  return token && getItem(token) ? token : null;
};

// The season's tier offer id: AthenaSeason3's (and AthenaSeason4's, 5's, 6's and 7's) BattlePassLevelOfferID from Season 3, else the modal's.
const seasonTierOfferId = (season) => season.battlePassLevelOfferId || tierOfferId;

// The season's Battle Pass fulfillment: its pass offer's id, counted in profile0's in_app_purchases.fulfillmentCounts when the
// pass is bought or given (profiles/seasons.js buyBattlePass). The bundle denies on it (DenyOnFulfillment, which the client
// checks itself each time it lists the offers, as for the one-per-account packs, store/currency.js offerRequirements), so a
// holder's Battle Pass screen drops "Battle Bundle" at once, from the catalog it fetched before the purchase (Core-Backend #497).
export const passFulfillmentId = () => {
  const season = athenaSeason();
  return season ? season.battlePassOfferId || (seasonTexts[season.seasonNumber] ?? seasonTexts[2]).passOfferId : null;
};

// The bundle struck through at what its parts cost apart, the pass and its 25 tiers one by one (950 + 25 x 150 = 4,700, so
// 2,800 reads "40% OFF", as the 12.41 reporter's Battle Pass screen of the time shows it). Season 12 on: earlier seasons'
// struck-through price isn't recorded.
const bundleValue = (seasonNumber, passPrice) => (seasonNumber >= 12 ? passPrice + bundleTiers * tierPrice : 0);

// Season 15's screens read how many levels an offer adds from its metaInfo: LevelsToGrant ("Confirm & Add {0} Levels", 15.00 0x5D64420, -1
// without it: CoreV2 #1245), which the bundle carries from then on.
const levelsToGrantSeason = 15;
// Season 15's screen no longer sells the bundle alone: "Looking for the Battle Bundle? You can now add 25 levels to your battle pass at any
// time!" is AthenaSeason15's BattlePassLevelBundleOfferID, found by that id (0x5D5EA70) and named "25 Levels" from LevelsToGrant and
// IsLevelBundle (0x5E25AB0), "(Limit 1)" (0x58F2CC0): once per account, for a holder of the pass. The extractor doesn't read that id. Its
// price isn't in the client: the bundle's less the pass's, 1,850, with the 25 levels' own 3,750 struck through (Core-Backend #605's picture). It is listed before the bundle, as the screen takes the storefront's last other
// offer for the bundle.
const levelBundleOfferIds = { 15: "EA30D13B4D3F33BBB351C78BBCC763E1", 16: "87C3990F72DB42C2A6116D2F5C8CAC57" };

const seasonOffers = () => {
  const season = athenaSeason();
  if (!season) return [];
  const { battlePassPrice, bundlePrice } = seasonPassConfig(season.seasonNumber);
  const texts = seasonTexts[season.seasonNumber] ?? seasonTexts[2];
  const name = `Season ${season.seasonNumber}`;
  const asset = (kind) => `/Game/Catalog/DisplayAssets/DA_BR_Season${season.seasonNumber}_${kind}.DA_BR_Season${season.seasonNumber}_${kind}`;
  const offer = (fields) => ({ currencyType: "MtxCurrency", currencySubType: "", itemGrants: [], storefront: season.storefront, ...fields });
  const freeToken = seasonFreeToken();
  const pass = { battlePass: "pass", title: "Battle Pass", shortDescription: name, description: texts.pass, displayAssetPath: asset("BattlePass") };
  const bundle = { battlePass: "bundle", title: "Battle Bundle", shortDescription: `Battle pass + ${bundleTiers} tiers!`, description: texts.bundle,
    displayAssetPath: asset(texts.bundleAsset) };
  const requiring = (requirementType) => ({ requirements: [{ requirementType, requiredId: freeToken, minQuantity: 1 }] });
  // The bundle is the pass with tiers: a holder of the pass is denied it.
  const heldPass = { requiredId: passFulfillmentId(), requirementType: "DenyOnFulfillment", minQuantity: 1 };
  // With the season's free token: the pass and bundle less the pass's price for a holder, the full-price ones for the rest.
  const discounted = freeToken ? [
    offer({ ...pass, offerId: `core_br_season${season.seasonNumber}_battlepass_token`, devName: `BR.Season${season.seasonNumber}.BattlePass.Token.01`,
      freeToken: true, price: 0, regularPrice: battlePassPrice, ...requiring("RequireItemOwnership") }),
    offer({ ...bundle, offerId: `core_br_season${season.seasonNumber}_battlebundle_token`, devName: `BR.Season${season.seasonNumber}.BattleBundle.Token.01`,
      freeToken: true, price: Math.max(0, bundlePrice - battlePassPrice), regularPrice: bundlePrice,
      requirements: [...requiring("RequireItemOwnership").requirements, heldPass] })
  ] : [];
  const denied = freeToken ? requiring("DenyOnItemOwnership") : {};
  const bundleDenied = { requirements: [...(denied.requirements ?? []), heldPass] };
  const levels = season.seasonNumber >= levelsToGrantSeason ? { metaInfo: { LevelsToGrant: String(bundleTiers) } } : {};
  const levelBundleId = levelBundleOfferIds[season.seasonNumber];
  const levelBundle = levelBundleId ? [
    offer({ offerId: levelBundleId, devName: `BR.Season${season.seasonNumber}.LevelBundle.01`, battlePass: "tier", tiers: bundleTiers, levelBundle: true,
      title: "Levels", shortDescription: name, description: `Adds ${bundleTiers} levels to your Battle Pass.`,
      price: bundlePrice - battlePassPrice, regularPrice: bundleTiers * tierPrice, displayAssetPath: asset(texts.bundleAsset),
      metaInfo: { LevelsToGrant: String(bundleTiers), IsLevelBundle: "true" },
      requirements: [{ requiredId: passFulfillmentId(), requirementType: "RequireFulfillment", minQuantity: 1 },
        { requiredId: levelBundleId, requirementType: "DenyOnFulfillment", minQuantity: 1 }] })
  ] : [];
  return [
    ...discounted,
    offer({ ...pass, offerId: season.battlePassOfferId || texts.passOfferId, devName: `BR.Season${season.seasonNumber}.BattlePass.01`,
      price: battlePassPrice, regularPrice: Math.max(battlePassPrice, passRegularPrice), ...denied }),
    ...levelBundle,
    offer({ ...bundle, offerId: `core_br_season${season.seasonNumber}_battlebundle`, devName: `BR.Season${season.seasonNumber}.BattleBundle.01`,
      price: bundlePrice, regularPrice: Math.max(bundlePrice, bundleValue(season.seasonNumber, battlePassPrice)), ...levels, ...bundleDenied }),
    offer({ offerId: seasonTierOfferId(season), devName: `BR.Season${season.seasonNumber}.SingleTier.01`, battlePass: "tier",
      title: "Battle Pass Level", shortDescription: "Get great rewards now!", description: "Get great rewards now!", price: tierPrice, displayAssetPath: "" })
  ];
};

// 2.2's (CL-3841827) tier sale: "Buy ten Battle Pass tiers for the price of six with this special bundle in the store.
// On sale now for a limited time!" 2.2's paks add its item, Token:AthenaBattlePassStarSale_S2 ("Battle Pass Tiers", "10
// tiers (100 stars)", "In celebration of the map update, a special limited time offer on 10 tiers (100 stars) to advance
// your Battle Pass"), and its tile, DA_Featured_AthenaBattlePassStarSale_S2. Epic's item shop featured it for 900 V-Bucks
// (1,500 struck through) from 14 to 24 January and from 15 to 20 February 2018 (the Fortnite Wiki's Item Shop History
// pages), so Season 2's replay features it on those days (store/itemshop.js), on a build whose data has the token. Epic's
// grant was the token, which its servers turned into the tiers; Core gives the ten tiers at once, as ten of the tier
// offer would, and they need no Battle Pass, as the tiers don't. 2.3 (CL-3847564) keeps the token and the sale, and its
// notes fix it: "Players can no longer purchase the Battle Pass x10 Tier bundle when at or above Battle Pass tier 65";
// Core sells no tiers past the last (PurchaseCatalogEntry: ten tiers need ten left), which already holds at tier 61.
// 2.4 (CL-3858292), 2.4.2 (CL-3870737) and 2.5 (CL-3889387) keep the token and the sale too.
export const starSaleToken = "Token:athenabattlepassstarsale_s2";
const starSaleTiers = 10;
const starSaleDays = [["2018-01-14", "2018-01-24"], ["2018-02-15", "2018-02-20"]];

// The sale's offer on a day of Season 2's history ("2018-01-18"), or null.
export function starSaleOffer(date) {
  const season = athenaSeason();
  const token = getItem(starSaleToken);
  if (!season || !token || !starSaleDays.some(([first, last]) => date >= first && date <= last)) return null;
  return {
    offerId: `core_br_season${season.seasonNumber}_starsale`, devName: `BR.Season${season.seasonNumber}.TierSale.01`, templateId: starSaleToken,
    battlePass: "tier", tiers: starSaleTiers, currencyType: "MtxCurrency", currencySubType: "",
    title: "Battle Pass Tiers", shortDescription: `${starSaleTiers} tiers (${starSaleTiers * 10} stars)`,
    description: `In celebration of the map update, a special limited time offer on ${starSaleTiers} tiers (${starSaleTiers * 10} stars) to advance your Battle Pass`,
    price: 6 * tierPrice, regularPrice: starSaleTiers * tierPrice,
    displayAssetPath: "/Game/Catalog/DisplayAssets/DA_Featured_AthenaBattlePassStarSale_S2.DA_Featured_AthenaBattlePassStarSale_S2",
    itemGrants: [{ templateId: starSaleToken, quantity: 1 }]
  };
}

// The season's storefront offers for a player (ownsPass: their book_purchased): the pass and bundle until it is bought,
// the tiers always. The free token's offers and the full-price ones are all listed: the client shows the ones whose
// requirements the profile meets when the screen opens, and the catalog it holds was fetched at login, before the quest
// login that gives the token (profiles/seasons.js settleFreeBattlePassToken).
export const battlePassOffers = ({ ownsPass = false } = {}) => seasonOffers()
  .filter((offer) => offer.battlePass === "tier" || !ownsPass);

// Every Battle Pass offer, owned or not, for a purchase.
export const anyBattlePassOffer = (offerId) => seasonOffers().find((offer) => offer.offerId === offerId)
  ?? (offerId === tierOfferId ? seasonOffers().find((offer) => offer.battlePass === "tier" && !offer.levelBundle) : undefined);

// The admin panel's view of the season's tiers: each tier's free and Battle Pass rewards, by name, with the host's own in place
// (changes, battlepass/rewards.js: epic, the reward it stands for or "+", and epicName); canChange, whether the host may replace it.
export function seasonTiers(changes) {
  const season = athenaSeason();
  if (!season) return [];
  const cosmetics = athenaCosmetics();
  const nameOf = (templateId) => (cosmetics[templateId]?.name ?? getItem(templateId)?.name)?.trim() || templateId.split(":")[1];
  const named = (rewards) => rewards.map(({ templateId, quantity, epic }) => ({
    templateId, quantity, name: nameOf(templateId), canChange: Boolean(epic) || isReplaceable(templateId),
    ...(epic ? { epic, epicName: epic === addedReward ? null : nameOf(epicSpelling.get(epic) ?? epic) } : {})
  }));
  const epicSpelling = new Map([...season.bookFreeRewards ?? [], ...season.bookPaidRewards ?? []].flatMap(({ rewards }) => rewards)
    .map(({ templateId }) => [templateId.toLowerCase(), templateId]));
  const free = withChanges(season.bookFreeRewards, "free", changes);
  const paid = withChanges(season.bookPaidRewards, "paid", changes);
  const at = (schedule, tier) => named(schedule.find(({ level }) => level === tier)?.rewards ?? []);
  return Array.from({ length: season.numBookLevels }, (_, index) => index + 1)
    .map((tier) => ({ tier, free: at(free, tier), paid: at(paid, tier) }));
}
