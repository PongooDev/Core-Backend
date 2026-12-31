import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { starSaleOffer } from "../battlepass/season2.js";
import { currentBuild, inBuild } from "../builds/context.js";
import { currentEventsConfig } from "../events/events.js";
import { athenaCosmetics, athenaDisplayAssets, athenaSeason } from "../gamedata/athena.js";
import { dataBuilds } from "../gamedata/read.js";
import { hotfixedName } from "../services/fortnite/texthotfix.js";
import { isNonShopCosmetic, isStockCosmetic, lockerCosmeticId, lockerCosmetics, nonShopCosmeticIds } from "../profiles/athena.js";

// Battle Royale's item shop (Core-Backend #69). 1.8's lobby Store tab is AthenaDirectAcquisitionScreen
// (UFortDirectAcquisitionWidgetBase), whose StorefrontNames are ["BRWeeklyStorefront", "BRDailyStorefront"]: the first
// storefront's offers become the large tiles (GenerateOfferWidget: LargeTile when the storefront is StorefrontNames[0]),
// the other's the small ones, two rows of them. Its countdowns: the daily one is the catalog's expiration
// (GetDailyStoreEndDate 0x2E7C840: the catalog's expiry less the server time); the weekly one is the event calendar's
// (GetWeeklyStoreEndDate 0x2E82B70: WeeklyStoreEnd, +0x18 of the client-events channel's FFortClientEventsState
// {SeasonId, SeasonEnd, WeeklyStoreEnd} that sub_70EEC0 registers, less the server time; sub_70C170), so
// services/fortnite/calendar.js sends weeklyStoreEnd. Without it the end is zero and the weekly countdown shows 0:00.
// 1.7.2 has no Battle Royale store (no FortDirectAcquisition classes), nor does anything before 1.8.
//
// An offer is a FCatalogOffer whose first item grant is the cosmetic: the tile shows its art, rarity, name and type (no
// title, so the name and type are the item definition's: store/catalog.js offerJson) and its MtxCurrency price in
// V-Bucks. The art is the offer's display asset's TileImage when it has one, else the cosmetic's LargePreviewImage (the
// locker icon): AthenaDirectAcquisitionOfferWidget's OfferSet asks the offer info HasDisplayAsset (0x2E37EA0: its
// UFortMtxOfferData at +0x40 is set) and then shows GetTileImage (0x2E2EA30). The store loads every offer's
// displayAssetPath (FCatalogOffer +0x190) as a soft object path (sub_2EAC960, RequestAsyncLoad) and gives an offer the
// loaded FortMtxOfferData whose path name is its displayAssetPath, compared case-insensitively (sub_2E845F0 →
// sub_2E7C980), so the path must name the object: "/Game/Catalog/DisplayAssets/DA_X.DA_X" (Core-Backend #99). The
// offer's title here is only for messages. Offers carry no requirements: the client leaves out every offer whose
// requirements fail (0x3C52200 with the store's flags), where an owned item should show as owned
// (UFortMcpContext::IsOwned 0x710D00, the offer's grants held in athena or profile0: the tile's OwnedSwitcher; the
// details screen then shows "owned" and offers no purchase).
//
// What is on sale is Epic's own shop of Season 1 (1.8 to 1.10), day by day from 30 October to 13 December 2017, as
// fnbr.co recorded it (itemshop.json: the featured items, then the daily ones, with their V-Buck prices; every item is in
// 1.8's game data). The prices are what the shop charged that day, not fnbr.co's (today's): the Fortnite Wiki's Item Shop
// History pages for those days agree with fnbr.co's except for Skull Trooper, 1,200 V-Bucks in 2017 (1,500 since its
// 2018 return; the reporter's 2017 footage on #69 shows 1,200 too), and Pink Flamingo from 3 to 9 December, 1,200 there
// but 1,500 in November and on every other source (🟡: kept at 1,500). The shop replays that history in a 45-day cycle: day 0 is 30 October 2017, and each UTC day since
// then shows the recorded day it falls on, modulo 45 (Core's choice). It changes at UTC midnight, as Epic's did.
// Admins can also configure the shop via the admin panel (mode: "fnbr" | "random" | "custom", Core-Backend #69).
//
// 1.11, 2.1, 2.2, 2.3, 2.4, 2.4.2 and 2.5 are Season 2, and have its own shop (Core-Backend #150): Epic's of Season 2, day by day from its first day, 14
// December 2017, to its last, 21 February 2018 (itemshop-season2.json), replayed the same way in a 70-day cycle, but from
// its own start (seasonStart below), so that it opens on 14 December's shop and plays forward in order. Its items and prices are the Fortnite Wiki's Item Shop History pages' (what the shop charged that day;
// fnbr.co's per-day pages show today's prices, e.g. Brite Bomber 1,800 where it was 1,200), with fnbr.co's list
// checked against it; where the two lists differ (14 and 31 December, 31 January) the wiki's is kept, and 8 February,
// changed during the day, is its first shop ("Part 1"). The wiki has Half Shell at 1,200 on 11 January, 800 on every
// other day and on fnbr.co (🟡: kept at 800). The season ran into the 2.x builds: 2.4.2 sells
// its Alpine Ace, Chomp Jr., Ski Boot, Pure Salt and Flapper from 2 February on, 2.5 also its Mogul Master, Cuddle Team Leader, Love
// Ranger, Wukong with Dragon Axe, Snorkel Ops, Hyperion and the rest. A build shows those its data has, and an entry's
// {firstBuild} holds back what earlier data has under a working name (Chomp Jr., "Ol' Sharky" to 2.4; Bear Force One, "FIX
// NAME" in 2.4.2). Battle Pass Tiers are left out; on the days Epic featured only cosmetics a build lacks, its featured
// section is empty.
//
// Every page of Seasons 2 to 11 was compared again with these histories (tools/itemshop's makeSeason): items the first reading
// had missed are in now, among them those a page gives a wrong type (Globetrotter as a wrap, Chief Hopper as "Epic") or another
// name (Lil' Whip; the Vines wrap, 9.40's Tendrils, wrap_095_weirdobjects). Two were free for a few days, entries with the
// price 0: Hot Marat (24 and 25 November 2018) and the Pigskin toy (3 February 2019). 🟡 A free item isn't listed as a
// purchase that can be returned and can't be gifted. The Heartspan glider and the banners, free as gifts only, stay out:
// how the catalog said so isn't known. So does Rust Bucket, free from 13 to 19 April 2018: 3.5.1 gives it at login
// (events/makegood2018.js).
//
// 3.0 is Season 3, and has its own shop: Epic's of Season 3, day by day from its first day, 22 February 2018, to its
// last, 30 April 2018 (itemshop-season3.json), replayed in a 68-day cycle from its own start, as Season 2's. Its items
// and prices are the Fortnite Wiki's Item Shop History pages' alone (🟡: fnbr.co wasn't checked against it), each item
// of a cycling tile listed, Alpine Ace's and Mogul Master's country styles too, the items of one tile marked as such
// (tileOf below: 3.0 shows them in one tile, cycling, as Epic's did; Core-Backend #217). Season 2's history has no such
// tile: none of its wiki tiles held two of the cosmetics it lists, so its shops are as they were. The
// season ran on to 3.6 (3.3, CL-3942182, adds no cosmetic: only the rarity of three of 3.2's): 3.2's (CL-3935073: Power Chord, Sgt. Green Clover, Highland Warrior, Battle Hound, their gliders,
// pickaxes and emotes) and 3.1's (CL-3915963) cosmetics are in on the days Epic sold them (Rex, Burnout, Radiant and
// Brilliant Striker, Empire Axe, Pick Squeak, Tactical Spade, Make It Rain, Flippin' Sexy, Reanimated; a build sees only
// those its data has, so 3.0's shop is as it was), and so are 3.5.1's (CL-4000805: 3.4's and 3.5's Raven, Rabbit Raider,
// Bunny Brawler, Dark Vanguard, Leviathan, Tricera Ops, Tomatohead, Cipher, Midnight Ops, Whiplash, their gliders,
// pickaxes and emotes, from 30 March), and 3.6's (CL-4019403: Steelsight with Steelcast, Brite Gunner with Brite Bag,
// Global Axe, Squat Kick and Tidy, from 27 April); Battle Pass Tiers are left out.
//
// 4.0 (CL-4039451) is Season 4, and has its own shop the same way: Epic's of Season 4, day by day from its first day, 1
// May 2018, to its last, 11 July 2018 (itemshop-season4.json, the same wiki pages, 3 July's Part 1), replayed in a 72-day
// cycle from the day 4.0 is first served. Only the cosmetics 4.0's data has are in (the season's 4.1 to 4.5 cosmetics,
// from 17 May on: Hazard Agent, Moisty Merman, the World Cup outfits, Omen, Fate, the Fireworks and Star-Spangled ones...,
// are left out, and the days Epic featured only those have an empty featured section), and Battle Pass Tiers. 4.1
// (CL-4053532, 8 May 2018) shares the season's shop and adds one cosmetic, the Snap emote (AthenaDance:eid_snap), which
// the wiki's pages have in the daily items of 21 May and 20 June at 200: those days list it, and only 4.1's data has it,
// so 4.0's shop is as it was. 4.2 (CL-4072250, 16 May 2018) adds the shop's next fifteen: Toxic Trooper and Hazard Agent
// with Autocleave and Meltdown, Venturion with Airfoil and Triumph, Moisty Merman, Bandolier, Director's Cut, Stop Axe,
// and the Star Power, Zany, Take 14 and Dip emotes, on 22 of the season's days from 17 May on, each where the wiki's page
// lists it among the day's tiles (its cycling tile and callout too). Only 4.2's data has them, so 4.0's and 4.1's days
// are as they were. 4.4.2 (CL-4132537, 19 June 2018; 4.4.0 and 4.4.1 play on its data) adds 4.3's and 4.4's thirty-nine
// the shop sold: Jumpshot and Triple Threat with Slam Dunk, Hang Time and Baller, Scoundrel and Rapscallion with Nite Owl
// and Starry Flight, Laugh It Up, Ventura, Rambunctious, Flytrap with Venus Flyer and Tendril, the eight World Cup outfits
// with Goalbound, Elite Cleat and Vuvuzela, Red Card and Kick Ups, Omen and Oracle Axe, Waterworks, Pterodactyl and Rawr,
// Sky Stalker and Propeller Axe, Pop Lock, and Fate with Split Wing and Fated Frame, on 23 of the season's days from 1 June
// on, placed the same way (a cosmetic that joins a tile of the day's earlier cosmetics takes that tile's number). Their
// back blings, the Starter Pack and Battle Pass outfits (Blue Striker, Wingman, The Visitor), Boogie Down, the sprays and
// contrails were never sold on their own. Only 4.4's data has them, so 4.0's to 4.2's days are as they were. 4.5
// (CL-4166199; CL-4159770 plays on its data) adds 22 of its 33 cosmetics on 12 of the season's days from 29 June on, placed
// the same way: Vertex, Forerunner and Razor Edge, Eagle, Victory Lap, Gumshoe, Sleuth and Noir with Viceroy Mark I and
// Magnifying Axe, Sparkler, Fireworks Team Leader, the Star-Spangled Ranger and Trooper, Rocket Spinner, Criterion and
// Crimson Axe, Infinite Dab, True Heart, Oblivion and Terminus, and Bring It (the back blings, the Ice contrail and the
// Blockbuster outfits were never sold on their own); its data drops the Pinwheel emote, so 4.5 doesn't sell it on 5 July.
// Only 4.5's data has them, so 4.0's to 4.4's days are as they were.
//
// 6.00 (CL-4402180; CL-4395664 plays on its data) is Season 6, with its own shop the same way: Epic's of Season 6, day by
// day from its first day, 27 September 2018, to its last, 5 December 2018 (itemshop-season6.json, the same wiki pages, 24
// October, 1, 24 and 27 November from their Part 1), replayed in a 70-day cycle from the day 6.00 is first served, so the
// season's countdown and its weeks' unlock days (DaysSinceEventStart) run on Season 6's own calendar. Only the cosmetics
// 6.00's data has are in: its paks already hold Season 6's October cosmetics (Airheart, Ludwig and Heidi, Peekaboo...), so
// 6.00's own days (27 September to 3 October, before Update v6.01) are whole, and the later days keep what 6.00 has (the
// Fortnitemares and November cosmetics, Maximilian, Hay Man, Skull Ranger, the football outfits..., are left out, so 33 of
// the 70 days have an empty featured section). 6.01 (CL-4424678; CL-4417689 plays on its data) shares the season's shop and
// adds its eight the shop sold, each on the days the wiki's pages list it, in its tile and at its price: Maximilian (30
// September and 1 October in Airheart's tile, the day Epic first sold him, when he was still in one of 6.00's two keyed
// paks; 29 October, 1 December), Thunder Crash and Dark Glyph (5 and 6 October, 21 November: Dark Bomber's set, without
// her, who is in 6.01's own keyed pak, pakchunk1000, as her Dark Bag is in pakchunk1001), Hay Man and Straw Ops with
// Harvester and Field Wraith (7 and 8 October, 15 November) and the T-Pose emote (7 and 18 October, 10 and 23 November).
// Only 6.01's data has them, so 6.00's days are as they were, and 6.01's 5 to 8 October have a featured section (29 empty
// days of the 70). 6.02 (CL-4461277; CL-4442095 plays on its data) adds its sixteen the shop sold, the same way: Dark
// Bomber, now in its main paks (5 and 6 October, 21 November, with Thunder Crash and Dark Glyph), the Skull Squad's Skull
// Ranger, Skull Sickle and Crypt Cruiser (11 to 14 October and 1 November, beside the Skull Trooper, whose return they
// came with: "The Skull Squad Gear is available now. Complete challenges to earn the Ghost Portal Back Bling", profiles/
// challenges.js styleSchedules), Plague and Scourge with Herald's Wand and Lamplight (12 and 13 October, 4 December),
// Hollowhead and Carver (14 and 15 October, 31 October and 1 November), Jack Gourdon (four days), Bullseye, and the
// emotes Behold!, Sprinkler, Electro Swing and Headbanger. Only 6.02's data has them, so 6.00's and 6.01's days are as they
// were (28 empty days of the 70 on 6.02). 6.10 (CL-4480234; CL-4464155 and CL-4476098 play on its data) adds its eight the
// shop sold, the same way: Moonrise (19 and 20 October, 28 November), Spider Knight and Arachne with Web Breaker and
// Hatchling (21 and 22 October, 29 November) and Guan Yu with Guandao and Divine Dragon (2 and 3 December). Only 6.10's
// data has them, so 6.00's to 6.02's days are as they were (22 empty days of the 70 on 6.10). 6.20 (CL-4497486) adds its
// sixteen the shop sold, on 16 days from 19 October, each after the day's kept items before it on the wiki's page: Sanctum
// (19 and 20 October, 28 November), Deadfire and Dark Shard (25, 28 and 29 October), Brainiac (26, 27 and 31 October, 1
// November), Bunnymoon (28 and 31 October, 1 November; in its keyed pak, which the backend's keychain opens), Treat Yourself,
// Patch Patroller, Howl, Jugglin', Dante and Rosa with Spirit and Six String Striker (2 and 3 November), Criss Cross, Busy and
// Tai Chi. Only 6.20's data has them, so 6.00's to 6.10's days are as they were. 6.21 (CL-4526925) adds its fourteen the
// shop sold in Season 6, on 8 days, the same way: Spooky Team Leader (2 November), Ruckus and Mayhem with Junkjet and
// Splinterstrike (4 and 5 November), Growler and Flapjackie with Jackspammer and Poofy Parasail (9 November), Yee-Haw! (13
// November), Shogun with Jawblade and Kabuto (18 and 19 November) and Crazy Feet (22 November). Its other outfits, Reflex
// and Instinct with Pivot and Angular Axe, weren't sold in Season 6, and Lil' Kev is a challenge reward. Only 6.21's data
// has them, so 6.00's to 6.20's days are as they were. 6.22 (CL-4543176) adds its seventeen the shop sold, on 5 days, the
// same way: the NFL outfits (End Zone, Gridiron, Spike and Strong Guard in one cycling tile, Blitz, Rush, Interceptor and
// Juke in another) and their referees, Whistle Warrior and Striped Soldier, with Upright Axe, Golden Pigskin, First Downer
// and Touchdown in a third, the whole featured section from 10 to 13 November ("NFL themed Outfits debut in the Store
// starting November 9 at 7 PM ET", Update v6.22: the shop of 10 November, UTC); Spike It (11 November), Denied (12
// November) and A.X.E. (20 November). A.I.M. and E.L.I.M. are Season 6's cumulative challenges' reward (7 of them done).
// Only 6.22's data has them, so 6.00's to 6.21's days are as they were. 6.30 (CL-4573096) adds its sixteen the shop sold,
// on 9 days, the same way: Night Slicer (15 November), Castor and Elmira with Spellslinger and Magic Wings (16 and 17
// November), Llamacadabra (17 November), Maki Master (21 November), Tender Defender with Scrambler and Flappy Flyer (23 and
// 24 November), Taro and Nara with Gatekeeper and Flying Carp (25 and 26 November), Bombastic (26 November) and Riot (28
// November). Only 6.30's data has them, so 6.00's to 6.22's days are as they were. 6.31 (CL-4573279) adds its five the
// shop sold, on 3 days, the same way: Mothmando with Lamp and Flutterbug (30 November and 1 December), Scorecard (1
// December) and Phone It In (3 December). Its other cosmetics, Longshot and Insight with their back blings, Mime Time,
// Showstopper and the Llamalaxy spray, weren't sold in Season 6. Only 6.31's data has them, so 6.00's to 6.30's days are
// as they were.
//
// 7.00 (CL-4629139) is Season 7, with its own shop the same way: Epic's of Season 7, day by day from its first day, 6
// December 2018, to its last, 27 February 2019 (itemshop-season7.json, the same wiki pages, 14 February from its Part 1),
// replayed in an 84-day cycle from the day 7.00 is first served, so the season's countdown and its weeks' unlock days
// (DaysSinceEventStart) run on Season 7's own calendar. Only the cosmetics 7.00's data has are in: its own that the shop
// sold (Waypoint, Cloudbreaker, Wingtip, Slushy Soldier and Icicle, Backstroke, Accolades and Ground Pound) and the older
// ones that came back; Content Update v7.10's to v7.40's (Krampus, Crackabella, Marshmello, the Ice Queen...) are left out,
// so 21 of the 84 days have an empty featured section. 7.10 (CL-4667333) adds the 40 of its cosmetics the shop sold, 89
// times on 37 of the season's days from 19 December on, the same way, each in its tile and at its price (a 7.10 cosmetic
// that joins a tile of the day's earlier cosmetics takes that tile's number, a tile of its own the day's next number):
// Red-nosed Ranger, Crackabella, Tinseltoes, Grimbles, Krampus, Glimmer, Fishstick, Sugarplum, Disco Diva, DJ Bop,
// Snowfoot, Maven, Ark, Paradox, Lace and Cloaked Shadow, their harvesting tools and gliders, the Gingerbread set's Cookie
// Cutter and Gingersled, the Candy Cane wrap and the emotes Crackdown, Unwrapped, Clean Groove, Shaolin Sit-up, Mind Blown,
// Lazy Shuffle and Cheer Up; the outfits sold with a back bling come with it (bundledBackBlings). Only 7.10's data has
// them, so 7.00's days are as they were. 7.20 (CL-4727874) adds the 25 of its cosmetics the shop sold, 53 times on 20
// of the season's days from 16 January 2019 on, the same way: Verge, Jaeger and Fyra, The Ice Queen, Tech Ops, Volley Girl,
// Malcore, Cabbie, Snowstrike and the Deep Sea Destroyer and Dominator, their harvesting tools and gliders, the Hot & Cold
// wrap and the emotes Flux, IDK, Whirlwind and Slick. The Krakenaxe (pickaxe_id_131_nautilus, sold 22 and 23 February) is
// for 7.20 on ({firstBuild}): 7.10's data has it too, as TBD. Only 7.20's data has the others, so 7.10's days are as
// they were. 7.30 (CL-4834550) adds the 14 of its cosmetics the shop sold, 28 times on 14 of the season's days from 1
// February 2019 on, the same way: Marshmello, his Mello Rider glider and Marsh Walk emote, Firewalker with Outburst and the
// Golden Clouds wrap, Kitbash and Sparkplug (with Trash Lid and Scrappy), the Extra Cheese and Nautilus gliders, Squid
// Striker, and the emotes Bobbin', Glowsticks and Air Horn. Only 7.30's data has them, so 7.20's days are as they were.
// 7.40 (CL-5046157) adds the 16 of its cosmetics the shop sold, 26 times on nine of the season's days from 14 February 2019
// on, the same way: Heartbreaker with Chocollama and Skully with the Skully Splitter (14 February had two shops; the
// second, Update v7.40's, is the day's for 7.40: its 7.40 cosmetics are added to the day's first), the Cuddle Paw, Lil Whip
// with the Ice Pop, Ice Cream Cruiser and Sprinkles, the Brite Blimp, the Chromatic wrap, Revolt and Rebel with Crossroads,
// and the emotes Overdrive and Jamboree. Only 7.40's data has them, so 7.30's days are as they were. Not sold here: the
// Heartspan glider (Part 2's "Gift Only!" for 0 V-Bucks, Valentine's free gift to 15 February) and the Fallen Love Ranger
// (a real-money pack, the Fallen Love Ranger Quest Pack).
//
// 8.00 (CL-5203069) is Season 8, with its own shop the same way: Epic's of Season 8, day by day from its first day, 28
// February 2019, to its last, 8 May 2019 (itemshop-season8.json, the same wiki pages, 28 February from its Part 1 and
// Part 2), replayed in a 70-day cycle from the day 8.00 is first served. Its items are those 8.00's or 8.20's data
// (CL-5625478) has, each build serving the ones it has itself (8.20 adds 49 of 8.10's to 8.20's, from Kuno, Kenji, Psion,
// Axiom, Lucky Rider and Marino to the pirates, Sea Wolf and Buccaneer, which the wiki lists later in the season), and
// 8.30's (CL-5793395) 14 more days' items of 11 April to 8 May (Birdie and Driver, Peely Pick, Relax Axe, the Bandage,
// Digital Grayscale and Infernal wraps, Dream Feet, Bunny Hop, Switchstep and Marathon), and 8.40's (CL-6005771) items of
// 17 to 24 April (Supersonic, Surefire, the Stealth Black and Dogfight wraps, Pastel, Hopper, Nitehare, Splode, their
// pickaxes, the Spring Party, Pastel Print, Dino and Triassic wraps, Electro-fied!), and by 8.40's names two the earlier
// builds' data names otherwise, sold on every Season 8 build: the Divine wrap (Blessed) and Ragnarok's Mauler pickaxe
// (pickaxe_id_127_rhino, Uni-horn), and 8.50's (CL-6058028) items of 25 April to 8 May, which its data is the first to
// have (the Black Widow and Star-Lord outfits with their gear, Sterling, Daring Duelist, Dream with her glider and wrap,
// Luminos, Aura, Guild, Cole, the Get Funky music and the Lavish emote); bundles (the Beastmode wraps) are left out. 28 February had two shops, 7.40's last before Update v8.00 and Season 8's launch: both are in, the launch
// shop's items after the first's, as 14 February's were for 7.40. Battle Pass Tiers, bundles, free (0 V-Bucks) items
// and real-money offers are left out.
//
// 9.00 (CL-6337466) is Season 9, with its own shop the same way: Epic's of Season 9, day by day from its first day, 9 May
// 2019, to its last, 31 July 2019 (itemshop-season9.json, the same wiki pages; a day split in two pages from its Part 1),
// replayed in an 84-day cycle from the day 9.00 is first served. Its items are those 9.00's data has (754 of the 1,184
// the pages list); the later updates' (John Wick, the Hang Time and World Cup sets...) wait for their builds' data. 9.01
// (CL-6428087) adds the 4 of its cosmetics the shop sold, 26 times from 17 May on: John Wick, his Simple Sledge pickaxe and
// the Be Seeing You and Bulletproof emotes (780 of 1,184). Only 9.01's data has them, so 9.00's days are as they were.
// 9.10 (CL-6639283, and CL-6573057 on its data) adds the 22 of its cosmetics the shop sold, 63 times from 23 May on: Doggo's
// and Takara's sets, Scimitar and Sandstorm, the Fish Face, Fishy, Slippery and Ripple wraps, the Chrono contrail and seven emotes (843 of
// 1,184); the Hang Time set was sold as its bundle only, left out as bundles are. 9.00's and 9.01's days are as they were.
// 9.20 (CL-6822798) adds the 24 of its cosmetics the shop sold, 54 times from 7 June on: Tempest's and Bolt's set (Storm
// Bolt, Storm Eye, Turbulent), Synapse and Hex Wave, Asmodeus, Callisto, Batso and Foul Play, Relay, Desert Dominator, Toy
// Trooper and Plastic Patroller, the Fork Knife, Talons and Stark Splitter pickaxes, the Slurp! and Contrast wraps and four
// emotes (897 of 1,184); 9.10's days are as they were. 9.21 (CL-6922310) has 9.20's cosmetics (its data is 9.20's but one
// Fortbyte quest), so its shop is 9.20's. 9.30 (CL-7095426) adds the 58 of its cosmetics the shop sold, 137 times from 20
// June on: twenty outfits (Nitebeam and Flare, Summer Drift, Beach Bomber, Heist, Biz, Sofia, Bigfoot, Match Point, Starfish,
// Gage, Doublecross, King Flamingo, Vector, Focus, Flutter, Pillar, Dare, and Stranger Things' Demogorgon and Chief Hopper)
// with their gear, the Stars and Stripes back blings, the Saxy Groove music and eight emotes (1,034 of 1,184); 9.21's days
// are as they were. 9.40 (CL-7315705) adds the 29 of its cosmetics the shop sold, 100 times from 18 July on: the eight
// Banner troopers with the Banner Cape, Emblematic and Custom Cruiser, Mecha Team Leader with his gear and the Team Monster
// and Team Mech emotes, the Cyber Karate pair (Tsuki and her partner), Bachii, Mika, World Warrior with her wrap, the Squared
// wrap, Mello Mallets and four emotes (1,134 of 1,184); 9.30's days are as they were. 9.41 (CL-7609292) has 9.40's cosmetics
// (its athena data is 9.40's but four Neon Lines quests), so its shop is 9.40's.
//
// 10.00 (CL-7704164; CL-7658179 on its data) is Season X, with its own shop the same way: Epic's of Season X, day by day
// from its first day, 1 August 2019, to its last, 12 October 2019 (itemshop-season10.json, the same wiki pages, which
// from 28 August use the ShopTabC2 tabs; a day split in two pages from its Part 1), replayed in a 73-day cycle from the
// day 10.00 is first served. Its items are those 10.00's data has (766 of the 1,017 the pages list); the later updates'
// (Major Lazer, the B.R.U.T.E. pair, Gutbomb, Hothouse...) wait for their builds' data. 10.10 (CL-7955722) adds 80 of the
// pages' items its data has (Major Lazer, the B.R.U.T.E. pair, Gutbomb and Hothouse, Oppressor, Infinity,
// Freestyle, Fennix...), 846 of the 1,017; 10.00 is served only those its own data has, as before. 10.20 (CL-8456527) adds
// 28 more (Vulture, Sledge, Hard Charger, Aeronaut and their sets, Llama Conga, Jitterbug, Hang on, Tsssss, Llama Beat,
// four wraps), 874 of the 1,017; 10.30 (CL-8569414) 56 more (Guaco, Sizzle Sgt., Moxie, Payback, Limelight, Hotwire, PJ
// Pepperoni, Slumber, Sureshot, Toxic Tagger, Street Striker, Starlie, Swamp Stalker, Catastrophe named in its data, Rage
// Quit, Pizza Party, Taco Time, Wiggle Wild...), 930 of the 1,017; 10.31 (CL-8723043) Fortnite X Batman's (Catwoman Comic
// Book Outfit, Cat's Claws, Batglider, Whipcrack, Bat Signal, Caped Crusader: placeholder names in its data, matched by their
// assets), 955 of the 1,017; 13 August's Brush Your Shoulders, whose tile names it in "<small>", is now matched on every
// Season X build; 10.40 (CL-9380822) 37 more (Stoneheart and Cupid's Dagger, The Paradigm, Go Home! and Welcome!, placeholders
// in its data matched by their assets, Red Jade, Ruby, Statuesque, Poof, the Yellow Camo four...), 992 of the 1,017; each
// build is served only the items its own data has.
//
// 11.00 (CL-9603448; CL-9562734 on its data) is Chapter 2 Season 1, with its own shop the same way: Epic's of the season, day
// by day from its first day, 15 October 2019, to its last, 19 February 2020 (itemshop-season11.json, the same wiki pages;
// a day split in two pages from its Part 1; from 28 January 2020 the pages are lists without prices, each item taking its
// last price), replayed in a 128-day cycle from the day 11.00 is first served. Its items are those 11.00's data has (1,483
// of the 2,092 the pages list; Zero, Black Hole and Zero Point, the Shadow Ark, Molten Omen, Dark Power Chord and
// Wavebreaker sets, placeholders in its data, matched by their assets); the later updates' (Fortnitemares 2019, the Star
// Wars Shop, Winterfest...) wait for their builds' data. 11.01 (CL-9728272) adds 102 of the pages' items its data has (Teef and
// Jawbreaker, Delirium, Chaos Agent, Big Mouth, Dark Rex and Dark Tricera Ops, the eight Dead Ball outfits, Zombified, Goo
// Glider...), 1,585 of the 2,092; 11.00 is served only those its own data has, as before. 11.10 (CL-9901083) adds 74 more
// (Haze, Deadeye, Hemlock, The Brat, Peely Bone, Trench Raider, Surf Rider, Bushranger, Riley, the Storm King Fist and music...),
// 1,659 of the 2,092, and the Cryptic Curse Bundle (shopBundles). 11.11 (CL-10082788) adds the Imperial Stormtrooper (from 15
// November's second shop, that day's {update}) and Space Groove, 1,664, and 14 November's Archetype Bundle (dayBundles).
// 11.20 (CL-10297577) adds 26 items of 21 November on (Glyphic, Big Chuggus, Triggerfish, Sklaxis, The Autumn Queen, Dominion, Globe
// Shaker, Bundles, Hush, Depth Dealer, Stingray and their sets) and the Vertex and Harbinger Bundles (dayBundles).
// 11.30 (CL-10708866) adds 93 offers of the December shops (Yule Trooper, Kane, Polar Patroller, Dolph, Astra, Cutiepie, Shiver,
// Arctica, the four PJ Patrollers, Frosted Flurry, Flatfoot, Monks, Snow Patroller and their sets, the Banner Wave, Ring it on, Snow
// Day, Around the Clock, Leapin' and Ride Along emotes, Winter Wrapper, Unreal Chill and the holiday wraps); the Star Wars Shop's
// (Rey, Finn, Kylo Ren, Sith Trooper, Zorii Bliss...) and the later ones wait for later builds' data. 11.31 (CL-10800459) adds none:
// its two new cosmetics are the Banner Wave renamed (EID_BannerFlagWave; the history keeps 11.30's EID_BannerFlagMarch, so 11.31
// skips it on 19 December) and Glider_ID_189_GalileoZeppelinFemale, a Star Wars glider named only Set_01_XA in its data.
// 11.40 (CL-11039906) adds 226 offers, 2,124 of the 2,295: the Star Wars Shop under its real names (Rey, Finn, Kylo Ren, Sith
// Trooper, Zorii Bliss, the Y-Wing...), the Arctic Assassins, Bull Shark, Jellie, the Lunar New Year set (Gan, Tigeress, Swift, Jade
// Racer, Smoke Dragon), Zadie, Clash, Caution and the Raise The Roof, Never Gonna and Focused emotes; Harley Quinn, Lovethorn and
// the later bundles wait for later builds' data.
// 11.50 (CL-11265652) adds 66 offers, 2,190 of the 2,295: Love and War's outfits (Lovethorn CID_696, Ex CID_699, Crusher CID_702,
// Candyman CID_700, CID_698 CuteDuo, CID_704 LollipopTrickster) with their pickaxes, the Monte Carlo and String Dance emotes and three
// wraps; Harley Quinn, the Metal Masq and Rise of Skywalker bundles and the Ninja set wait for later builds' data.
// Its special sections, Love & War (7 to 18 February 2020) among them, are in the featured items: the store has no other place. The Final Reckoning Pack's outfits are real money's
// (store/currency.js), not in the shop.
// Chapter 2 Season 2's (itemshop-season12.json, tools/itemshop raw/season12.json): 20 February to 16 June 2020, 118 days.
// 12.00 (CL-11556442) serves 1,610 of the 2,089 offers its pages list; the later builds' outfits and bundles wait for their data.
// 12.10 (CL-11883027) adds 53 offers, 1,663 of the 2,089: Twin Dark's Nitebeam set (CID_715, glider, pickaxe, wrap), Lucky Hero (CID_718),
// Emerald (CID_720), Pineapple Bandit (CID_721), Anarchy Acres Farmer (CID_714) and the Blue Flames pair (CID_716, CID_717) with their
// pickaxes and wraps, the Breakfast Coffee, Temper Tantrum and Bigfoot Walk emotes; Contract Giller (CID_722) is a pack's, not the shop's.
// 12.21 (CL-12353830) adds 47 offers, 1,710 of the 2,089: Envoy (CID_725), the Blockade Runner pair (CID_723, CID_724), Tailor (CID_727),
// Master Minotaur (CID_728), the Crimson Elite pair (CID_733, CID_734), Bonehead (CID_662) with their pickaxes, the Paws music, the Party
// Jazz, Flying Kite and Gwara emotes and four wraps; Deadpool's, X-Force's, Travis Scott's and later outfits wait for later builds.
// 12.30 (CL-12624643) adds 54 offers, 1,764 of the 2,089: the Cardboard Crew pair (CID_739, CID_740) with glider, pickaxe and wrap, Stella
// (CID_741), Bun Bun (CID_742) with the Bunny Flop emote, Redux (CID_743), Quackling (CID_744), Ravenpool (CID_745), Cuddlepool (CID_746),
// Hit Man (CID_726) and Swift (CID_680) with their pickaxes and wraps, and the Spy Remix music.
// 12.40 (CL-12837456) adds 146 offers, 1,910 of the 2,089: Deadpool's Donut set (the Dish, Plate and Cup outfits CID_736 to CID_738,
// their pickaxes, gliders and the Donut1/Donut2 emotes), Hitman (CID_748), Splinter (CID_755), Informer (CID_735), Comet (CID_752)
// with their pickaxes and gliders, the King Eagle, Kitchen Navigator and Doggy Strut emotes and two wraps, and the older outfits that
// shared their tiles.
// 12.41 (CL-12905909) adds 33 offers, 1,943 of the 2,089: Travis Scott's sets (Travis Scott CID_703 with the Cactus Jack back bling,
// Astro Jack CID_761 with Astroworld, the Diamond Jack pickaxe, the Goosebumps wrap, the Head Banger emote), Rue (CID_753) with her
// pickaxe, and the older offers that shared their tiles.
// 12.50 (CL-13137020) adds 25 offers, 1,968 of the 2,089: Goldie (CID_759) and Sig (CID_758) with their pickaxes, Nightlife (CID_760),
// Hugo (CID_712) with the Butterfly Knives pickaxe and emote, Vix (CID_751) with Spin Out, Wild Gunner (CID_762) and three wraps.
// Airhead (CID_432) is Rare in 12.50's data (Sturdy; Epic, Quality, before), so its one Season 12 day with no price on the page (7 June 2020) is
// 1,200 V-Bucks, its price in the shop, not the 1,500 that the earlier data gave.
// 12.60 (CL-13315662) adds 5 offers, 1,973 of the 2,089: Renegade Shadow (CID_747) with the Blast Radius back bling (the Special
// Offers pack of 27 and 28 May 2020), the Purr Axe pickaxe and the Camo Pulse wrap. The pack's Storm The Agency loading screen is part of it,
// not an offer of its own.
// 12.61 (CL-13498980) adds 5 offers, 1,978 of the 2,089: the Toosie Slide emote (EID_ArtGiant, 30 May to 1 June 2020) and Cyclo
// (CID_750) with the Windshear Cloak back bling (14 and 15 June).
// Chapter 2 Season 3's (itemshop-season13.json, tools/itemshop raw/season13.json): 17 June to 26 August 2020, 71 days.
// 13.00 (CL-13649278) serves 1,080 of the 1,371 offers its pages list; the later updates' outfits and bundles aren't in its data.
// 13.20 (CL-13777676) adds 128 (Captain America with his shield, back bling and pickaxe both; the Chomps set, Starflare, Surf
// Witch, Black Manta, Darkheart, Safari).
// 13.30 (CL-13884634) adds 40 (Atlantean Fishstick from 23 July, Shore Leave, Party Star, Diva and MVP, Galaxy Scout, Barracuda and
// Waveripper, Dummy, Sandshark Driver, Sizzle, Penny, The Device).
// 13.40 (CL-14113327) adds 56 (Relaxed Fit Jonesy, Bryne, Axo, Mariana, Kalia, Castaway Jonesy, Deo, King Krab, Splatterella, Crustina,
// Athleisure Assassin), and Scoops & Slices, whose items 13.30 has as well. Later updates' still stay out.
// Season 13's V-Bucks bundles are sold too (epicbundles.json: Loserfruit, Wild Card's and the Toy Soldiers' wraps, Fortnite Classics,
// Galaxy Pack, Scoops & Slices, Harley Quinn, Batman Gear, Catwoman). A cosmetic no page gives a price of costs its type and rarity's usual one
// (defaultPriceFor). 🟡 No source was looked up for each of them.
// Battle Pass Tiers, earlier seasons' bundles, free (0 V-Bucks) items and real-money offers are left out. A build's season is its athena
// data's seasonNumber, Season 1 without one.
const readHistory = (file) => {
  const days = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), file), "utf8")).days;
  return { days, firstDay: Date.parse(`${days[0].date}T00:00:00Z`) };
};
const seasonHistories = { 1: readHistory("itemshop.json"), 2: readHistory("itemshop-season2.json"),
  3: readHistory("itemshop-season3.json"), 4: readHistory("itemshop-season4.json"), 5: readHistory("itemshop-season5.json"),
  6: readHistory("itemshop-season6.json"), 7: readHistory("itemshop-season7.json"),
  8: readHistory("itemshop-season8.json"), 9: readHistory("itemshop-season9.json"), 10: readHistory("itemshop-season10.json"),
  11: readHistory("itemshop-season11.json"), 12: readHistory("itemshop-season12.json"),
  13: readHistory("itemshop-season13.json") };
// Chapter 2 Season 4's own 97 days, 27 August to 1 December 2020 (events/datedflags.js season14FirstDay): fnbr.co's page of each day
// (tools/itemshop/raw/season14.json). What a build's data lacks isn't sold there: much of October's and November's shop came with 14.30 and
// later. A day that leaves a build fewer than three featured offers, one panel of them (2 November on 14.10), or fewer than five daily ones, has the day of Season 13's in its place
// in the order beside them ({fill}); 26 November's page lists no daily ones at all. The new items' prices are the pages'; 🟡 an older item's
// is the one its earlier days had, or its rarity's usual one.
const withFill = (days, season) => days.map((day, index) => {
  const other = seasonHistories[season].days[index % seasonHistories[season].days.length];
  // Their tiles are numbered after the day's own, so the two never share a panel.
  return { ...day, fill: { featured: other.featured.map(([id, price, tile]) => [id, price, { ...tile, ...(tile?.tile ? { tile: tile.tile + 30 } : {}) }]), daily: other.daily } };
});
const historyWithDays = (days) => ({ days, firstDay: Date.parse(`${days[0].date}T00:00:00Z`) });
seasonHistories[14] = historyWithDays(withFill(readHistory("itemshop-season14.json").days, 13));
// Chapter 2 Season 5's 104 days, 2 December 2020 to 15 March 2021 (events/datedflags.js season15FirstDay), made the same way
// (tools/itemshop/raw/season15.json): what 15.00 (CL-14835335) lacks came with a later update, and Season 14's days fill in.
seasonHistories[15] = historyWithDays(withFill(readHistory("itemshop-season15.json").days, 14));
// Chapter 2 Season 6's 84 days, 16 March to 7 June 2021 (events/datedflags.js season16FirstDay), made the same way (tools/itemshop/raw/season16.json):
// what 16.00 (CL-15685441) lacks came with a later update, and Season 15's days fill in.
seasonHistories[16] = historyWithDays(withFill(readHistory("itemshop-season16.json").days, 15));
export const seasonOfBuild = () => athenaSeason()?.seasonNumber ?? 1;
const historyOf = (season) => seasonHistories[season] ?? seasonHistories[1];
// A season's replay is as long as its recorded history (Season 8's 70 days, 28 February to 8 May 2019).
const cycleOf = (season) => historyOf(season).days.length * dayMs;
// A season's replay length in days (tournaments/epicseason.js).
export const seasonReplayDays = (season) => historyOf(season).days.length;
// Whether Core has the season's shop history, so its replay (seasonMoment) stands on its own days (store/gifting.js).
export const hasSeasonHistory = (season) => Object.hasOwn(seasonHistories, season);
// The first day of a season's history (ms, UTC): Season 3's is 22 February 2018, Epic's first day of the season.
export const seasonHistoryStart = (season) => historyOf(season).firstDay;
const dayMs = 24 * 60 * 60 * 1000;
const rotationMsOf = (config) => Math.max(0, Math.min(23, Number(config?.rotationHour ?? 0))) * 60 * 60 * 1000;

// The UTC day (at the rotation hour) a season's replay starts on, its day 1: the admin's seasonStarts[season] (events
// config, "YYYY-MM-DD") if set. Without one, Season 2 starts on the day the backend first serves it, which is then kept
// in the settings (configureSeasonStarts' recorder), so that 1.11's shop opens on Season 2's first shop and its countdown
// shows the season's full 70 days, as the reporter asked on #150; resetting it in the admin panel starts it again on the
// next day it is served. Season 1 keeps its history's own first day, 30 October 2017, on the shared clock (Core's
// choice: its replay and countdown have run that way since the shop was added, every running server is somewhere in its
// cycle, and re-anchoring it would jump their shops and countdowns), unless an admin sets its start too. With no
// recorder (no settings store), Season 2 also keeps its history's first day. Season 3 starts the same way, on the day
// 3.0 is first served, Season 4 on the day 4.0 is, Season 5 on the day 5.0 is, Season 6 on the day 6.00 is, Season 7
// on the day 7.00 is, Season 8 on the day 8.00 is, Season 9 on the day 9.00 is, Season X on the day 10.00 is, and
// Chapter 2 Season 1 on the day 11.00 is, Chapter 2 Season 2 on the day 12.00 is, Chapter 2 Season 3 on the day 13.00 is, and Chapter 2 Season 4 on the day 14.00 is.
const anchoredSeasons = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
let seasonStartRecorder = null;
let buildStartRecorder = null;
let recordSeasonStarts = true;
let servedBuildsOnly = false;
export function configureSeasonStarts(recorder, buildRecorder) {
  seasonStartRecorder = typeof recorder === "function" ? recorder : null;
  buildStartRecorder = typeof buildRecorder === "function" ? buildRecorder : null;
}
// The builds whose replay starts on the day they came out, not on the season's first (owner, 2026-12-27: Operation: Snowdown, 18 December, comes
// three days after a host first plays 15.10, not sixteen). Such a build stands at the later of the season's replay and its {day} plus the time
// since the backend first served it (settings events.buildStarts, by {id}), so a host past that day keeps his place. It is a season start of the
// build's own, moved back whole days, so its shop, weeks, countdown and events agree. Later laps are the season's whole ones, as every build's.
const buildReplays = [{ id: "15.10", season: 15, builds: [14937640, 15014719], day: "2020-12-15" },
  { id: "15.20", season: 15, builds: [15070882], day: "2021-01-13" },
  { id: "15.21", season: 15, builds: [15083856], day: "2021-01-20" },
  { id: "15.30", season: 15, builds: [15341163], day: "2021-02-02" },
  { id: "15.50", season: 15, builds: [15526472], day: "2021-03-02" }];
export const hasBuildReplay = (season) => buildReplays.some((entry) => entry.season === Number(season));
export const buildReplayIds = Object.fromEntries(buildReplays.map(({ id, season }) => [id, season]));
// The admin panel's previews: a season not started yet shows as starting today, without starting it.
export function withoutSeasonStartRecording(fn) {
  const was = recordSeasonStarts;
  recordSeasonStarts = false;
  try {
    return fn();
  } finally {
    recordSeasonStarts = was;
  }
}
// The same for a page of a whole season, which shows its newest build: a build of buildReplays the host hasn't played yet has the start of
// the one before it that he has there, else the season's.
export function onSeasonPage(fn) {
  const was = servedBuildsOnly;
  servedBuildsOnly = true;
  try {
    return withoutSeasonStartRecording(fn);
  } finally {
    servedBuildsOnly = was;
  }
}
const startOf = (day) => (day ? Date.parse(`${String(day).slice(0, 10)}T00:00:00Z`) : NaN);
const dayText = (ms) => new Date(ms).toISOString().slice(0, 10);
export function seasonStart(season = seasonOfBuild(), now = new Date(), overrideConfig = null, build = currentBuild()) {
  const config = overrideConfig ?? currentShopConfig();
  const events = currentEventsConfig();
  const parsed = startOf(config?.seasonStarts?.[season] ?? events?.seasonStarts?.[season]);
  const today = Math.floor((now.getTime() - rotationMsOf(config)) / dayMs) * dayMs;
  let start = parsed;
  if (isNaN(parsed)) {
    if (!anchoredSeasons.includes(Number(season)) || !seasonStartRecorder) return historyOf(season).firstDay;
    if (recordSeasonStarts) seasonStartRecorder(Number(season), dayText(today));
    start = today;
  }
  const replay = buildReplays.find((entry) => entry.season === Number(season) && entry.builds.includes(Number(build)));
  // A start the host set himself is every build's.
  if (!replay || !buildStartRecorder || config?.seasonStarts?.[season] || events?.seasonStartsSet?.includes(String(season))) return start;
  let first = startOf(events?.buildStarts?.[replay.id]);
  if (isNaN(first)) {
    if (servedBuildsOnly) {
      const played = buildReplays.slice(0, buildReplays.indexOf(replay)).findLast((entry) => entry.season === replay.season && events?.buildStarts?.[entry.id]);
      return played ? seasonStart(season, now, overrideConfig, played.builds.at(-1)) : start;
    }
    if (recordSeasonStarts) buildStartRecorder(replay.id, dayText(today));
    first = today;
  }
  const ahead = startOf(replay.day) - historyOf(season).firstDay;
  const cycle = cycleOf(season);
  return (((first - start) % cycle) + cycle) % cycle >= ahead ? start : first - ahead;
}
// The builds of a season with a replay start of their own, for the admin panel's Events page: the day of the season each one's players have now, its
// end, and why in one line.
const longDay = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function buildReplayClocks(season, now = new Date(), overrideConfig = null) {
  const events = currentEventsConfig();
  return withoutSeasonStartRecording(() => buildReplays.filter((entry) => entry.season === Number(season)).map(({ id, builds, day }) => {
    const build = builds.at(-1);
    const start = seasonStart(season, now, overrideConfig, build);
    const moment = seasonMoment(now, overrideConfig, season, build).getTime();
    const since = events?.buildStarts?.[id] ?? null;
    const released = longDay(startOf(day));
    const why = events?.seasonStartsSet?.includes(String(season)) ? "it follows the season start you set"
      : !since ? `when it is first played it starts on ${released}, the day it came out, or stays with the season if that is further`
        : start === seasonStart(season, now, overrideConfig, null) ? `it follows the season, which was already past ${released}, the day ${id} came out, when you first played it`
          : `it started on ${released}, the day it came out, when you first played it on ${longDay(startOf(since))}`;
    return { version: id, start: dayText(start), since, day: dayText(moment), end: seasonEnd(now, overrideConfig, season, build).toISOString(),
      text: since || events?.seasonStartsSet?.includes(String(season)) ? `${id} is at ${longDay(moment)} today: ${why}.` : `${id} hasn't been played yet: ${why}.` };
  }));
}

const firstBuild = 3724489;
export const hasItemShop = (changelist = currentBuild()) => Number(changelist) >= firstBuild;

let shopConfigProvider = null;

export function configureItemShop(provider) {
  shopConfigProvider = typeof provider === "function" ? provider : () => provider;
}

export function currentShopConfig() {
  return (shopConfigProvider ? shopConfigProvider() : null) ?? { mode: "fnbr" };
}

// Every cosmetic the item shop has sold (Core-Backend #163, the admin panel's Give all item shop cosmetics), each template
// id once: history, what each season's history sold (Season 1's itemshop.json, Season 2's itemshop-season2.json), featured
// and daily; custom, what the admin's custom shop lists (config.custom, kept whichever mode is on). Not the random shop's
// picks (any eligible cosmetic, never a record of a sale) nor the Season Shop's level-locked items (store/seasonshop.js).
export function soldCosmeticIds(config = currentShopConfig()) {
  const listed = (...lists) => [...new Map(lists.flatMap((list) => (Array.isArray(list) ? list : []))
    .map((entry) => (Array.isArray(entry) ? entry[0] : entry)).filter((id) => typeof id === "string" && id.trim())
    .map((id) => [id.trim().toLowerCase(), id.trim()])).values()];
  return {
    history: listed(...Object.values(seasonHistories).flatMap(({ days }) => days.flatMap((day) => [day.featured, day.daily,
      day.featured.flatMap(([, , tile]) => bundledItemsOf(tile))]))),
    custom: listed(...[config?.custom?.featured, config?.custom?.daily].filter(Array.isArray)
      .map((list) => list.flatMap((entry) => (Array.isArray(entry) ? [entry[0], ...bundledItemsOf(entry[2])] : [entry]))))
  };
}

// The type a cosmetic's tile and the admin panel show ("Outfit", "Harvesting Tool", "Glider"…), by its item definition
// class, in the locker's order. A class not listed is named from its template type (AthenaFoo:… → "Foo").
const cosmeticTypes = {
  AthenaCharacterItemDefinition: "Outfit",
  AthenaBackpackItemDefinition: "Back Bling",
  AthenaPickaxeItemDefinition: "Harvesting Tool",
  AthenaGliderItemDefinition: "Glider",
  AthenaSkyDiveContrailItemDefinition: "Contrail",
  AthenaDanceItemDefinition: "Emote",
  AthenaConsumableEmoteItemDefinition: "Consumable Emote",
  AthenaVictoryPoseItemDefinition: "Victory Pose",
  AthenaSprayItemDefinition: "Spray",
  AthenaEmojiItemDefinition: "Emoticon",
  AthenaToyItemDefinition: "Toy",
  AthenaHatItemDefinition: "Hat",
  AthenaItemWrapDefinition: "Wrap",
  AthenaMusicPackItemDefinition: "Music",
  AthenaPetCarrierItemDefinition: "Pet",
  AthenaLoadingScreenItemDefinition: "Loading Screen",
  AthenaBattleBusItemDefinition: "Battle Bus"
};
export const cosmeticTypeOrder = Object.values(cosmeticTypes);

export function cosmeticType(cosmeticClass, templateId = "") {
  const type = String(templateId).split(":")[0].replace(/^Athena/i, "");
  return cosmeticTypes[cosmeticClass] ?? (type ? type.replace(/([a-z])([A-Z])/g, "$1 $2") : "Cosmetic");
}

const rarityMap = {
  Handmade: { code: "c", label: "Common" },
  Ordinary: { code: "uc", label: "Uncommon" },
  Sturdy: { code: "r", label: "Rare" },
  Quality: { code: "vr", label: "Epic" },
  Fine: { code: "sr", label: "Legendary" }
};

export function cosmeticRarity(rarityProp) {
  return rarityMap[rarityProp] ?? { code: "uc", label: "Uncommon" };
}

// Epic's prices for the other types, by rarity: the ones the season histories (itemshop-season*.json) sold them for most,
// emotes 200, 500 and 800, back blings 200, 400 and 600, wraps 300, 500 and 700, contrails 400, music 200, pets 1,000.
// 🟡 Core's where they show none: the other rarities, and sprays, emoticons, toys and loading screens, never sold there.
const typePrices = {
  AthenaDanceItemDefinition: { uc: 200, r: 500, vr: 800, sr: 800 },
  AthenaBackpackItemDefinition: { uc: 200, r: 400, vr: 600, sr: 800 },
  AthenaPetCarrierItemDefinition: { uc: 1000, r: 1000, vr: 1000, sr: 1000 },
  AthenaItemWrapDefinition: { uc: 300, r: 500, vr: 700, sr: 1000 },
  AthenaSkyDiveContrailItemDefinition: { uc: 200, r: 400, vr: 600, sr: 800 },
  AthenaMusicPackItemDefinition: { uc: 200, r: 200, vr: 200, sr: 200 },
  AthenaSprayItemDefinition: { uc: 200, r: 200, vr: 200, sr: 200 },
  AthenaEmojiItemDefinition: { uc: 200, r: 200, vr: 200, sr: 200 },
  AthenaToyItemDefinition: { uc: 300, r: 300, vr: 300, sr: 300 },
  AthenaLoadingScreenItemDefinition: { uc: 200, r: 200, vr: 200, sr: 200 }
};

export function defaultPriceFor(cosmetic) {
  if (!cosmetic) return 800;
  const prices = typePrices[cosmetic.class];
  if (prices) return prices[cosmeticRarity(cosmetic.rarity).code] ?? prices.uc;
  const isChar = cosmetic.class === "AthenaCharacterItemDefinition";
  const { code } = cosmeticRarity(cosmetic.rarity);
  if (isChar) {
    if (code === "sr") return 2000;
    if (code === "vr") return 1500;
    if (code === "r") return 1200;
    return 800;
  }
  if (code === "sr") return 1500;
  if (code === "vr") return 1200;
  if (code === "r") return 800;
  return 500;
}

const shopEntry = (templateId, c) => {
  const { code, label } = cosmeticRarity(c.rarity);
  return {
    templateId,
    name: hotfixedName(templateId, currentBuild()) ?? c.name.trim(),
    class: c.class,
    type: cosmeticType(c.class),
    rarity: label,
    rarityCode: code,
    defaultPrice: defaultPriceFor(c)
  };
};

// The random shop's pool: the build's outfits, harvesting tools and gliders, excluding starters, chase rewards, victory
// umbrellas and recruit outfits (Core-Backend #69).
const randomShopClasses = ["AthenaCharacterItemDefinition", "AthenaPickaxeItemDefinition", "AthenaGliderItemDefinition"];
export function eligibleCosmetics() {
  return Object.entries(athenaCosmetics())
    .filter(([id, c]) => randomShopClasses.includes(c.class) && c.rarity !== "Handmade" && !isNonShopCosmetic(id))
    .map(([templateId, c]) => shopEntry(templateId, c))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The types an item shop offer can sell (CoreV2 #902): every type with a place in the locker. Left out:
// - Battle buses: the event picks a match's bus (events/battlebus.js), not the player.
// - The victory pose: the only one, Ride the Pony, is the older form of the emote (EID_RideThePony_Athena, 1.11 on).
// - The consumable emote, never given to anyone (profiles/athena.js neverGiven).
// - Banners (HomebaseBannerIcon) aren't cosmetics: Epic's shop sold none, they aren't athena profile items, and the store
//   looks for an offer's grants in athena and profile0 only (IsOwned, above), so one could never show as owned.
const shopClasses = [...randomShopClasses, ...Object.keys(typePrices)];
// What the season histories and the random shop may sell. Handmade is the data's rarity of defaults, Random entries and
// limited-time rewards.
const sellable = (templateId, cosmetic) => shopClasses.includes(cosmetic?.class) && cosmetic.rarity !== "Handmade"
  && Boolean(lockerCosmeticId(templateId)) && !isNonShopCosmetic(templateId);

// What the admin's custom shop may sell: its list is the host's own, so any locker cosmetic of those types, also what
// Epic's shop never sold (Battle Pass rewards, victory umbrellas, founder, preseason and event items).
const customSellable = (templateId, cosmetic) => shopClasses.includes(cosmetic?.class) && Boolean(lockerCosmeticId(templateId))
  && !isStockCosmetic(templateId);

// The history's sales: ids, everything sold, and classes, those with an item sold on a tile of its own. No day sold a spray, emoticon,
// toy (the Pigskin was free) or loading screen that way: the Boundless outfits' emoticons came with them, which says nothing of the others.
let recordedSales;
const wasSold = (templateId, cosmeticClass) => {
  if (!recordedSales) {
    const tiles = Object.values(seasonHistories).flatMap(({ days }) => days.flatMap((day) => [...day.featured, ...day.daily]));
    const free = new Set(tiles.filter(([, price]) => price === 0).map(([id]) => id.toLowerCase()));
    const paid = (list) => new Set(list.map((id) => id.toLowerCase()).filter((id) => !free.has(id)));
    const own = paid(tiles.map(([id]) => id));
    recordedSales = { ids: paid(soldCosmeticIds({}).history), classes: new Set(dataBuilds
      .flatMap((build) => inBuild(build, () => Object.entries(athenaCosmetics())))
      .filter(([id]) => own.has(id.toLowerCase())).map(([, cosmetic]) => cosmetic.class)) };
  }
  return recordedSales.classes.has(cosmeticClass) || recordedSales.ids.has(templateId.toLowerCase());
};

// What the custom shop can list on the requesting build, in the locker's order of types, then by name. neverSold marks
// what Epic's shop didn't sell, for a host who wants an accurate one: the items no shop sells (profiles/athena.js
// nonShopCosmeticIds), the Handmade ones and, of the types with no sale of their own, what came with nothing sold.
export function customShopCosmetics() {
  const cosmetics = athenaCosmetics();
  const nonShop = new Set(nonShopCosmeticIds().map((id) => id.toLowerCase()));
  return lockerCosmetics()
    .filter((id) => shopClasses.includes(cosmetics[id].class) && !isStockCosmetic(id))
    .map((id) => ({ ...shopEntry(id, cosmetics[id]),
      neverSold: nonShop.has(id.toLowerCase()) || cosmetics[id].rarity === "Handmade" || !wasSold(id, cosmetics[id].class) }))
    .sort((a, b) => cosmeticTypeOrder.indexOf(a.type) - cosmeticTypeOrder.indexOf(b.type) || a.name.localeCompare(b.name));
}

function createPrng(seedStr) {
  let hash = crypto.createHash("sha256").update(String(seedStr)).digest();
  let offset = 0;
  return function nextFloat() {
    if (offset + 4 > hash.length) {
      hash = crypto.createHash("sha256").update(hash).digest();
      offset = 0;
    }
    const val = hash.readUInt32BE(offset);
    offset += 4;
    return val / 0x100000000;
  };
}

// Generate a deterministic randomized shop: 2 featured items (weekly), 6 daily items (daily)
export function generateRandomShop(now = new Date(), overrideConfig = null) {
  const eligible = eligibleCosmetics();
  if (!eligible.length) return { featured: [], daily: [], generatedAt: now.toISOString() };

  const config = overrideConfig ?? currentShopConfig();
  const seed = config?.random?.seed ?? "core_shop_seed_0";
  const rotationHour = Math.max(0, Math.min(23, Number(config?.rotationHour ?? 0)));
  const weeklyDays = Math.max(1, Math.min(30, Number(config?.weeklyDurationDays ?? 7)));

  // Daily offset adjusted for rotation hour
  const adjustedTime = now.getTime() - rotationHour * 60 * 60 * 1000;
  const dayKey = new Date(adjustedTime).toISOString().slice(0, 10);
  const dayNumber = Math.floor(adjustedTime / dayMs);
  const weekNumber = Math.floor((dayNumber + 4) / weeklyDays);

  const characters = eligible.filter((i) => i.class === "AthenaCharacterItemDefinition");
  const gear = eligible.filter((i) => i.class !== "AthenaCharacterItemDefinition");

  const featured = [];
  const used = new Set();

  function pick(pool, rng) {
    const available = pool.filter((item) => !used.has(item.templateId));
    if (!available.length) return null;
    const choice = available[Math.floor(rng() * available.length)];
    used.add(choice.templateId);
    return choice;
  }

  // 1. Featured items (2 items), seeded weekly
  const featRng = createPrng(`${seed}:featured:${weekNumber}`);
  const f1 = pick(characters, featRng) || pick(eligible, featRng);
  if (f1) featured.push([f1.templateId, f1.defaultPrice]);
  const f2 = pick(featRng() > 0.5 ? gear : characters, featRng) || pick(eligible, featRng);
  if (f2) featured.push([f2.templateId, f2.defaultPrice]);

  // 2. Daily items (6 items), seeded daily and distinct from featured
  const dailyRng = createPrng(`${seed}:daily:${dayKey}`);
  const daily = [];
  for (let i = 0; i < 6; i++) {
    const item = pick(eligible, dailyRng);
    if (!item) break;
    daily.push([item.templateId, item.defaultPrice]);
  }

  return {
    featured,
    daily,
    generatedAt: now.toISOString()
  };
}

// The recorded day the UTC day of now shows in the season's history (adjusted for rotation hour).
export function shopDay(now = new Date(), overrideConfig = null, season = seasonOfBuild()) {
  const { days: history } = historyOf(season);
  const config = overrideConfig ?? currentShopConfig();
  const firstDay = seasonStart(season, now, config);
  const rotationHour = Math.max(0, Math.min(23, Number(config?.rotationHour ?? 0)));
  const adjustedTime = now.getTime() - rotationHour * 60 * 60 * 1000;
  const days = Math.floor((adjustedTime - firstDay) / dayMs);
  const day = history[((days % history.length) + history.length) % history.length];
  // A day the shop changed on (29 October 2019 with Update v11.10, 15 November with the Imperial Stormtrooper): the later shop on the
  // build that has it and after.
  return day.update && Number(currentBuild()) >= day.update.firstBuild ? { ...day, featured: day.update.featured, daily: day.update.daily } : day;
}

// What Epic's shop sold in the season before the recorded day now shows, and in the season before it, each item once with its last
// price: the outfits of Core's own Community Choice votes (store/communityvotes.js). Bundles and free items are left out.
export function soldBefore(now, overrideConfig = null, season = seasonOfBuild()) {
  const { days, firstDay } = historyOf(season);
  const today = Math.floor((seasonMoment(now, overrideConfig, season).getTime() - firstDay) / dayMs);
  return [...new Map([...historyOf(season - 1).days, ...days.slice(0, today)].flatMap(({ featured, daily }) => [...featured, ...daily])
    .filter(([, price, tile]) => price > 0 && !tile?.bundle)
    .map(([id, price, { backBling, with: extras, firstBuild } = {}]) => [id.toLowerCase(), [id, price,
      { ...(backBling ? { backBling } : {}), ...(extras ? { with: extras } : {}), ...(firstBuild ? { firstBuild } : {}) }]])).values()];
}

// When the shop next changes: the next rotation hour UTC.
export function nextRotation(now = new Date(), overrideConfig = null) {
  const config = overrideConfig ?? currentShopConfig();
  const rotationHour = Math.max(0, Math.min(23, Number(config?.rotationHour ?? 0)));
  const todayRotation = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), rotationHour, 0, 0, 0));
  if (now.getTime() < todayRotation.getTime()) return todayRotation;
  return new Date(todayRotation.getTime() + dayMs);
}

// When the featured (weekly) items next change, at the rotation hour: in history mode, the first day from now whose
// recorded day features other items (Epic's pair lasted a week, Sunday to Saturday from 5 November; the cycle's first and
// last weeks are shorter); in random and custom mode, the end of the weeklyDurationDays-day period generateRandomShop
// seeds the featured pair by.
const featuredOf = (day) => JSON.stringify(day.featured.map(([templateId]) => templateId));
export function weeklyStoreEnd(now = new Date(), overrideConfig = null, season = seasonOfBuild()) {
  const config = overrideConfig ?? currentShopConfig();
  const rotationMs = Math.max(0, Math.min(23, Number(config?.rotationHour ?? 0))) * 60 * 60 * 1000;
  const dayNumber = Math.floor((now.getTime() - rotationMs) / dayMs);
  const dayStart = (day) => new Date(day * dayMs + rotationMs);

  // Away from history mode: the end of the period the featured pair is seeded by.
  if (config.mode === "custom" || config.mode === "random") {
    const weeklyDays = Math.max(1, Math.min(30, Number(config?.weeklyDurationDays ?? 7)));
    const weekNumber = Math.floor((dayNumber + 4) / weeklyDays);
    return dayStart((weekNumber + 1) * weeklyDays - 4);
  }

  const { days: history } = historyOf(season);
  const today = featuredOf(shopDay(now, config, season));
  for (let days = 1; days < history.length; days++) {
    if (featuredOf(shopDay(dayStart(dayNumber + days), config, season)) !== today) return dayStart(dayNumber + days);
  }
  return dayStart(dayNumber + history.length);
}

// When the season ends, for the Season Shop's and 1.11's Battle Pass tab's countdowns (store/seasonshop.js,
// services/fortnite/calendar.js): the end of the build's season on Epic's own schedule, replayed on the shop's clock
// (UTC days at the rotation hour, from seasonStart), which is the end of the season's shop history's cycle, so that the countdown and the
// shop start over together (Core-Backend #149, Core's choice: each cycle is the season again at its original length, so
// the countdown reads as it did on that day of the season, then resets, as the shop's replay does). Season 1 (1.8 to
// 1.10) is its history's 45 days, 30 October to its last day, 13 December 2017 (the season began on 25 October, before
// the shop's first recorded day). Season 2 (1.11 to 2.5) ran from 14 December 2017 to its last day, 21 February 2018 (Season 3
// launched on 22 February): 70 days. Season 3 (3.0 on) ran from 22 February to its last day, 30 April 2018 (Season 4
// launched on 1 May): 68 days. An admin's customSeasonEnd overrides them all, in every shop mode.
export function seasonEnd(now = new Date(), overrideConfig = null, season = seasonOfBuild(), build = currentBuild()) {
  const custom = overrideConfig?.customSeasonEnd ?? currentEventsConfig()?.customSeasonEnd;
  if (custom) {
    const parsed = new Date(custom);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  const config = overrideConfig ?? currentShopConfig();
  const rotationMs = Math.max(0, Math.min(23, Number(config?.rotationHour ?? 0))) * 60 * 60 * 1000;
  const { days: history } = historyOf(season);
  const firstDay = seasonStart(season, now, config, build);
  const days = Math.floor((now.getTime() - rotationMs - firstDay) / dayMs);
  const cycle = Math.floor(days / history.length);
  return new Date(firstDay + (cycle + 1) * history.length * dayMs + rotationMs);
}

// The moment of Epic's season now stands for on the season's replay (UTC, from seasonStart at the rotation hour, cycling
// with the shop's history): Season 2's day 1 is 14 December 2017, so day 6 at 13:00 is 19 December 2017 13:00 GMT. The
// content updates of a season run on it (events/contentupdates.js).
export function seasonMoment(now = new Date(), overrideConfig = null, season = seasonOfBuild(), build = currentBuild()) {
  const config = overrideConfig ?? currentShopConfig();
  const { firstDay: historyFirstDay } = historyOf(season);
  const cycle = cycleOf(season);
  const elapsed = now.getTime() - rotationMsOf(config) - seasonStart(season, now, config, build);
  return new Date(historyFirstDay + ((elapsed % cycle) + cycle) % cycle);
}

// When the season's replay next stands at a moment of Epic's season (a Date or ms, UTC): the countdown to something that
// happened on that day of the season, e.g. an event's end (store/eventstore.js). Never now: a moment just passed comes
// round again a cycle later.
export function nextReplayOf(moment, now = new Date(), overrideConfig = null, season = seasonOfBuild()) {
  const cycle = cycleOf(season);
  const ahead = ((new Date(moment).getTime() - seasonMoment(now, overrideConfig, season).getTime()) % cycle + cycle) % cycle;
  return new Date(now.getTime() + (ahead || cycle));
}

const offerIdOf = (templateId) =>`core_br_${templateId.split(":")[1].toLowerCase()}`;

// The featured items' shop art: the display asset (FortMtxOfferData with Battle Royale tile art) the extractor matched to
// the cosmetic by its names (gamedata/athena.json displayAssets, tools/extractor), by object path, so each build's are
// found without a list here. A cosmetic with none keeps the locker icon. Only the featured (weekly) storefront's offers
// carry one, as the assets' names (DA_Featured_...) say, in every build (Core-Backend #220): the offer widget
// (AthenaDirectAcquisitionOfferWidget's OfferSet, 2.5's and 3.0's alike) shows a display asset's TileImage on any tile
// that has one (HasDisplayAsset, GetTileImage), and otherwise loads the item's LargePreviewImage, its locker icon. The
// TileImage is the featured tile's tall art (UpdateStyle_Sizing: a LargeTile is 384x608, a daily one 256x292), so a
// daily tile given one showed the weekly art cropped, where Epic's daily tiles showed the locker icon. 1.11 to 3.0 gave
// the daily offers theirs too (Core-Backend #145), which #220 undid.
export function featuredDisplayAsset(templateId) {
  return athenaDisplayAssets()[templateId] ?? "";
}

// A shop entry's tile ({tile, banner}, its third element: itemshop-season3.json, an admin's custom shop): the items of
// one tile share an offer category, and its callout is the offers' BannerOverride (store/catalog.js offerJson). From
// 2.4.2 (CL-3870737; 2.5 and 3.0 too) the shop puts the offers of one category in one tile: AthenaDirectAcquisitionScreen's
// GenerateOfferWidget takes the offer's GetFortStoreOfferCategory (0x28F7620 in 3.0 → sub_2746FE0: the FCatalogOffer's
// Categories[0], +0x88) and, when a tile of that category was made already (its CategorizedOfferWidgets map, both
// storefronts' tiles together), adds the offer to that tile (UFortDirectAcquisitionOfferWidgetBase::AddOffer, its
// GroupedOffers) instead of making a new one. A tile of two or more offers shows "{Num} of {Count}" and moves on to the
// next offer every 3 seconds (AthenaDirectAcquisitionOfferWidget's OfferCarousel timer), and its details screen pages
// through them (SetPagedItems), as Epic's tiles cycled through Alpine Ace's country styles in Season 3 (Core-Backend #217).
// The banner is GetBannerOverrideTag (0x28F7100 → sub_27435D0: the offer's metaInfo "BannerOverride", 0x7BCA80 matching
// keys case-insensitively), a key of AthenaDirectAcquisitionOffer_SpecialBanner's BannerOverrides (PickYourStyle "Pick
// Your Style!", CollectTheSet "Collect the Set!", Back "It's Back!"...). The client before 2.4.2 has neither (no
// GroupedOffers nor GetBannerOverrideTag in its FortniteUI), so it makes each offer its own tile, as before. The category
// names a tile by its number of the day, "Panel 01" (🟡: as Epic's catalogs named theirs), so the numbers are the day's,
// featured and daily together.
const tileOf = (tile) => {
  const number = Math.floor(Number(tile?.tile));
  const banner = typeof tile?.banner === "string" && /^[A-Za-z]+$/.test(tile.banner) ? tile.banner : "";
  return { ...(number > 0 ? { category: `Panel ${String(number).padStart(2, "0")}` } : {}), ...(banner ? { banner } : {}) };
};

// Outfits Epic's shop sold with a back bling of their own (3.1, CL-3915963: Rex, CID_093_Athena_Commando_M_Dinosaur, "Comes
// with the Scaly Back Bling", BID_031_Dinosaur). The outfit's hero wears no back bling part, so the pairing is the
// catalog's, which isn't in the paks (🟡: from the Fortnite Wiki's Rex page); the offer grants both, as Epic's did.
// 3.2 (CL-3935073) adds Power Chord with Six String (BID_034_RockerPunk) and Highland Warrior with Buckler (BID_035_Scathach), as the
// wiki's pages name them ("bundled_with"); Battle Hound's Crested Cape is not in 3.2's paks. 3.5.1 (CL-4000805) adds 3.4's and
// 3.5's, as the wiki's pages name them: Raven's Iron Cage, Rabbit Raider's Hard Boiled, Bunny Brawler's Eggshell, Dark
// Vanguard's Dark Void, Leviathan's Fish Tank, Tricera Ops' Hatchling and Tomatohead's Special Delivery, and Royale Flags
// (BID_040_Wukong, "bundled_with Wukong", from 28 March 2018) with 2.5's Wukong, on builds whose data has the back bling.
// 3.6 (CL-4019403) adds Steelsight's Steelcast (BID_044_Robo) and Brite Gunner's Brite Bag (BID_026_Brite, in the data
// since Season 2), as the wiki's pages name them. 5.10 (CL-4240749) adds Reef Ranger's Air Tank, Wreck Raider's Diving
// Tank, Sun Tan Specialist's Rescue Ring, Maverick's Bat Attitude and Archetype's Paradigm, as the wiki's pages name them;
// Shade's Ballistic is not in 5.10's paks. 5.21 (CL-4288479) adds Beef Boss's Deep Fried, Aerobic Assassin's Back Plate,
// Mullet Marauder's Boombox, Overtaker's Lane Splitter, Whiteout's Ignition, the P.A.N.D.A Team Leader's Bamboo and Sushi
// Master's Chef's Choice, as the wiki's pages name them. 5.30 (CL-4305896) adds Musha's Sashimono, Hime's Shiro, Ravage's
// Dark Wings, Backbone's Road Ready, Chopper's Road Flair, Far Out Man's Summer Strummer and Dreamflower's Hip Shakers, as
// the wiki's pages name them (Ravage's Dark Feathers contrail is left out: the pairing is a back bling's); The Ace's The Ace
// Pack and Cloaked Star's Darkest Edge are in no 5.30 pak. 5.40 (CL-4352937) adds Wild Card's Cuff Case, Stage Slayer's Kick Drum,
// Synth Star's Keytar, Hacivat's Crafted Carrier, Triage Trooper's Care Package and Field Surgeon's Gurney Gear, as 5.40's
// back bling names pair them (bid_108_blingmale, bid_106_garagebandmale, bid_107_garagebandfemale, bid_108_hacivatmale,
// bid_109_medicmale, bid_110_medicfemale). 5.41 (CL-4363240) adds Valkyrie's Valkyrie Wings (bid_113_darkvikingfemale) and Nite
// Nite's Balloon Llama (bid_112_clownmale), as the wiki's pages name them ("bundled_with"). 6.00 (CL-4402180) adds those of
// the Season 6 outfits its days sell: Airheart's Airflow (bid_116_dieselpunkfemale), Ludwig's Clockworks
// (bid_117_octoberfestmale), Heidi's Pretzel Protector (bid_118_octoberfestfemale) and Peekaboo's Battle Balloon
// (bid_111_clownfemale), as 6.00's back bling names pair them (🟡 Season 6's pages carry no bundled_with). 6.01 (CL-4424678)
// adds Maximilian's Para-Provisions (bid_115_dieselpunkmale), Hay Man's Hay Nest (bid_124_scarecrowmale) and Straw Ops'
// Birdhovel (bid_125_scarecrowfemale), paired the same way, and 6.02 (CL-4461277) Dark Bomber's Dark Bag
// (bid_126_darkbomber), Plague's Dismal Cape (bid_127_plaguemale), Scourge's Arcanum (bid_128_plaguefemale) and
// Hollowhead's Mouldering Cloak (bid_129_pumpkinslice), and 6.10 (CL-4480234) Arachne's Long Legs
// (bid_131_blackwidowfemale), Spider Knight's Spider Shield (bid_132_blackwidowmale) and Guan Yu's Loyal Shield
// (bid_133_guanyu), and 6.20 (CL-4497486) Sanctum's Coven Cape (bid_130_vampiremale02), Summit Striker's Top Notch
// (bid_134_militaryfashion), Rosa's Calavera (bid_135_muertosfemale), Dante's Spirit Cape (bid_136_muertosmale),
// Deadfire's Shackled Stone (bid_137_evilcowboy: "Deadfire also comes with the Shackled Stone Back Bling", the Fortnite
// Wiki's Fortnitemares 2018) and Frostbite's Freezing Point (bid_142_raptorarcticcamo), and 6.21 (CL-4526925) Spooky Team
// Leader's Goodie Gourd (bid_139_fuzzybearhalloween), Shogun's Bladed Wings (bid_142_samuraiultra), Ruckus's Spike Chamber
// (bid_143_madcommandermale), Mayhem's Puncture Pack (bid_144_madcommanderfemale), Growler's Woofs
// (bid_145_animaljacketsmale) and Flapjackie's Nibbles (bid_146_animaljacketsfemale) (each outfit's "bundled with" on the
// Fortnite Wiki).
export const bundledBackBlings = {
  "AthenaCharacter:cid_093_athena_commando_m_dinosaur": "AthenaBackpack:bid_031_dinosaur",
  "AthenaCharacter:cid_097_athena_commando_f_rockerpunk": "AthenaBackpack:bid_034_rockerpunk",
  "AthenaCharacter:cid_099_athena_commando_f_scathach": "AthenaBackpack:bid_035_scathach",
  "AthenaCharacter:cid_102_athena_commando_m_raven": "AthenaBackpack:bid_036_raven",
  "AthenaCharacter:cid_103_athena_commando_m_bunny": "AthenaBackpack:bid_037_bunnymale",
  "AthenaCharacter:cid_104_athena_commando_f_bunny": "AthenaBackpack:bid_038_bunnyfemale",
  "AthenaCharacter:cid_105_athena_commando_f_spaceblack": "AthenaBackpack:bid_039_spaceblackfemale",
  "AthenaCharacter:cid_107_athena_commando_f_pajamaparty": "AthenaBackpack:bid_041_pajamaparty",
  "AthenaCharacter:cid_108_athena_commando_m_fishhead": "AthenaBackpack:bid_042_fishhead",
  "AthenaCharacter:cid_109_athena_commando_m_pizza": "AthenaBackpack:bid_043_pizza",
  "AthenaCharacter:cid_071_athena_commando_m_wukong": "AthenaBackpack:bid_040_wukong",
  "AthenaCharacter:cid_111_athena_commando_f_robo": "AthenaBackpack:bid_044_robo",
  "AthenaCharacter:cid_112_athena_commando_m_brite": "AthenaBackpack:bid_026_brite",
  "AthenaCharacter:cid_179_athena_commando_f_scuba": "AthenaBackpack:bid_082_scubafemale",
  "AthenaCharacter:cid_180_athena_commando_m_scuba": "AthenaBackpack:bid_081_scubamale",
  "AthenaCharacter:cid_176_athena_commando_m_lifeguard": "AthenaBackpack:bid_083_lifeguardmale",
  "AthenaCharacter:cid_177_athena_commando_m_streetracercobra": "AthenaBackpack:bid_080_streetracercobramale",
  "AthenaCharacter:cid_182_athena_commando_m_modernmilitary": "AthenaBackpack:bid_085_modernmilitary",
  "AthenaCharacter:cid_185_athena_commando_m_durrburgerhero": "AthenaBackpack:bid_091_durrrburgerhero",
  "AthenaCharacter:cid_189_athena_commando_f_exercise": "AthenaBackpack:bid_086_exercisefemale",
  "AthenaCharacter:cid_186_athena_commando_m_exercise": "AthenaBackpack:bid_087_exercisemale",
  "AthenaCharacter:cid_190_athena_commando_m_streetracerwhite": "AthenaBackpack:bid_090_streetracerwhitemale",
  "AthenaCharacter:cid_188_athena_commando_f_streetracerwhite": "AthenaBackpack:bid_089_streetracerwhitefemale",
  "AthenaCharacter:cid_187_athena_commando_f_fuzzybearpanda": "AthenaBackpack:bid_092_fuzzybearpanda",
  "AthenaCharacter:cid_191_athena_commando_m_sushichef": "AthenaBackpack:bid_088_sushichefmale",
  "AthenaCharacter:cid_198_athena_commando_m_bluesamurai": "AthenaBackpack:bid_098_bluesamuraimale",
  "AthenaCharacter:cid_199_athena_commando_f_bluesamurai": "AthenaBackpack:bid_099_bluesamuraifemale",
  "AthenaCharacter:cid_194_athena_commando_f_ravenquill": "AthenaBackpack:bid_095_ravenquillfemale",
  "AthenaCharacter:cid_196_athena_commando_m_biker": "AthenaBackpack:bid_096_bikermale",
  "AthenaCharacter:cid_197_athena_commando_f_biker": "AthenaBackpack:bid_097_bikerfemale",
  "AthenaCharacter:cid_192_athena_commando_m_hippie": "AthenaBackpack:bid_093_hippiemale",
  "AthenaCharacter:cid_193_athena_commando_f_hippie": "AthenaBackpack:bid_094_hippiefemale",
  "AthenaCharacter:cid_206_athena_commando_m_bling": "AthenaBackpack:bid_108_blingmale",
  "AthenaCharacter:cid_204_athena_commando_m_garageband": "AthenaBackpack:bid_106_garagebandmale",
  "AthenaCharacter:cid_205_athena_commando_f_garageband": "AthenaBackpack:bid_107_garagebandfemale",
  "AthenaCharacter:cid_219_athena_commando_m_hacivat": "AthenaBackpack:bid_108_hacivatmale",
  "AthenaCharacter:cid_217_athena_commando_m_medic": "AthenaBackpack:bid_109_medicmale",
  "AthenaCharacter:cid_216_athena_commando_f_medic": "AthenaBackpack:bid_110_medicfemale",
  "AthenaCharacter:cid_222_athena_commando_f_darkviking": "AthenaBackpack:bid_113_darkvikingfemale",
  "AthenaCharacter:cid_221_athena_commando_m_clown": "AthenaBackpack:bid_112_clownmale",
  "AthenaCharacter:cid_224_athena_commando_f_dieselpunk": "AthenaBackpack:bid_116_dieselpunkfemale",
  "AthenaCharacter:cid_225_athena_commando_m_octoberfest": "AthenaBackpack:bid_117_octoberfestmale",
  "AthenaCharacter:cid_226_athena_commando_f_octoberfest": "AthenaBackpack:bid_118_octoberfestfemale",
  "AthenaCharacter:cid_220_athena_commando_f_clown": "AthenaBackpack:bid_111_clownfemale",
  "AthenaCharacter:cid_223_athena_commando_m_dieselpunk": "AthenaBackpack:bid_115_dieselpunkmale",
  "AthenaCharacter:cid_235_athena_commando_m_scarecrow": "AthenaBackpack:bid_124_scarecrowmale",
  "AthenaCharacter:cid_236_athena_commando_f_scarecrow": "AthenaBackpack:bid_125_scarecrowfemale",
  "AthenaCharacter:cid_229_athena_commando_f_darkbomber": "AthenaBackpack:bid_126_darkbomber",
  "AthenaCharacter:cid_241_athena_commando_m_plague": "AthenaBackpack:bid_127_plaguemale",
  "AthenaCharacter:cid_240_athena_commando_f_plague": "AthenaBackpack:bid_128_plaguefemale",
  "AthenaCharacter:cid_243_athena_commando_m_pumpkinslice": "AthenaBackpack:bid_129_pumpkinslice",
  "AthenaCharacter:cid_249_athena_commando_f_blackwidow": "AthenaBackpack:bid_131_blackwidowfemale",
  "AthenaCharacter:cid_248_athena_commando_m_blackwidow": "AthenaBackpack:bid_132_blackwidowmale",
  "AthenaCharacter:cid_247_athena_commando_m_guanyu": "AthenaBackpack:bid_133_guanyu",
  "AthenaCharacter:cid_228_athena_commando_m_vampire": "AthenaBackpack:bid_130_vampiremale02",
  "AthenaCharacter:cid_253_athena_commando_m_militaryfashion2": "AthenaBackpack:bid_134_militaryfashion",
  "AthenaCharacter:cid_251_athena_commando_f_muertos": "AthenaBackpack:bid_135_muertosfemale",
  "AthenaCharacter:cid_252_athena_commando_m_muertos": "AthenaBackpack:bid_136_muertosmale",
  "AthenaCharacter:cid_250_athena_commando_m_evilcowboy": "AthenaBackpack:bid_137_evilcowboy",
  "AthenaCharacter:cid_261_athena_commando_m_raptorarcticcamo": "AthenaBackpack:bid_142_raptorarcticcamo",
  "AthenaCharacter:cid_258_athena_commando_f_fuzzybearhalloween": "AthenaBackpack:bid_139_fuzzybearhalloween",
  "AthenaCharacter:cid_257_athena_commando_m_samuraiultra": "AthenaBackpack:bid_142_samuraiultra",
  "AthenaCharacter:cid_262_athena_commando_m_madcommander": "AthenaBackpack:bid_143_madcommandermale",
  "AthenaCharacter:cid_263_athena_commando_f_madcommander": "AthenaBackpack:bid_144_madcommanderfemale",
  "AthenaCharacter:cid_264_athena_commando_m_animaljackets": "AthenaBackpack:bid_145_animaljacketsmale",
  "AthenaCharacter:cid_265_athena_commando_f_animaljackets": "AthenaBackpack:bid_146_animaljacketsfemale",
  // 7.00's (CL-4629139) outfits Season 7's days sell with a back bling of their own, as 7.00's back bling names pair them
  // (🟡 Season 7's pages carry no bundled_with): Waypoint's Signal Hub (bid_165_bluebadassfemale) and Slushy Soldier's
  // Slushy Jr. (bid_164_snowmanmale).
  "AthenaCharacter:cid_290_athena_commando_f_bluebadass": "AthenaBackpack:bid_165_bluebadassfemale",
  "AthenaCharacter:cid_280_athena_commando_m_snowman": "AthenaBackpack:bid_164_snowmanmale",
  // 7.10's (CL-4667333) the same way, by its back blings' names: Maven's Techie, Glimmer's Glimmering Cloak, Snowfoot's Snow
  // Star, Ark's Ark Wings, Crackabella's Snackshot, Sugarplum's Flutterfrost, Grimbles' Luminous Lamp, DJ Bop's Glow Show,
  // Paradox's Eternal, Lace's Stitches, Disco Diva's Disco Ball, Krampus' Brat Bag, Fishstick's Saltwater Satchel and Cloaked
  // Shadow's Shadow Wings. Red-nosed Ranger and Tinseltoes have none (bid_192_winterholidayfemale, Combat Wreath, is the
  // 14 Days of Fortnite's day 5 reward).
  "AthenaCharacter:cid_297_athena_commando_f_math": "AthenaBackpack:bid_170_mathfemale",
  "AthenaCharacter:cid_298_athena_commando_f_icemaiden": "AthenaBackpack:bid_180_icemaiden",
  "AthenaCharacter:cid_299_athena_commando_m_snowninja": "AthenaBackpack:bid_181_snowninjamale",
  "AthenaCharacter:cid_300_athena_commando_f_angel": "AthenaBackpack:bid_178_angel",
  "AthenaCharacter:cid_302_athena_commando_f_nutcracker": "AthenaBackpack:bid_183_nutcrackerfemale",
  "AthenaCharacter:cid_303_athena_commando_f_snowfairy": "AthenaBackpack:bid_184_snowfairyfemale",
  "AthenaCharacter:cid_304_athena_commando_m_gnome": "AthenaBackpack:bid_185_gnomemale",
  "AthenaCharacter:cid_308_athena_commando_f_fortnitedj": "AthenaBackpack:bid_188_fortnitedjfemale",
  "AthenaCharacter:cid_309_athena_commando_m_streetgoth": "AthenaBackpack:bid_189_streetgothmale",
  "AthenaCharacter:cid_310_athena_commando_f_streetgoth": "AthenaBackpack:bid_190_streetgothfemale",
  "AthenaCharacter:cid_312_athena_commando_f_funkops": "AthenaBackpack:bid_195_funkopsfemale",
  "AthenaCharacter:cid_314_athena_commando_m_krampus": "AthenaBackpack:bid_194_krampus",
  "AthenaCharacter:cid_315_athena_commando_m_teriyakifish": "AthenaBackpack:bid_193_teriyakifishmale",
  "AthenaCharacter:cid_317_athena_commando_m_winterghoul": "AthenaBackpack:bid_191_winterghoulmale",
  // 7.20's (CL-4727874) the same way: Malcore's Malcore Wings, the Deep Sea Destroyer's Rebreather and Dominator's Octotank,
  // Jaeger's Emblazoned Buckler and Fyra's Runic Shield, Tech Ops' Capacitor, The Ice Queen's Ice Spikes, Snowstrike's
  // Snowbrand and Volley Girl's Used Racket. Verge and Cabbie have none.
  "AthenaCharacter:cid_318_athena_commando_m_demon": "AthenaBackpack:bid_179_demonmale",
  "AthenaCharacter:cid_320_athena_commando_m_nautilus": "AthenaBackpack:bid_176_nautilusmale",
  "AthenaCharacter:cid_319_athena_commando_f_nautilus": "AthenaBackpack:bid_177_nautilusfemale",
  "AthenaCharacter:cid_323_athena_commando_m_barbarian": "AthenaBackpack:bid_196_barbarianmale",
  "AthenaCharacter:cid_324_athena_commando_f_barbarian": "AthenaBackpack:bid_197_barbarianfemale",
  "AthenaCharacter:cid_322_athena_commando_m_techops": "AthenaBackpack:bid_198_techops",
  "AthenaCharacter:cid_330_athena_commando_f_icequeen": "AthenaBackpack:bid_199_icequeen",
  "AthenaCharacter:cid_329_athena_commando_f_snowninja": "AthenaBackpack:bid_200_snowninjafemale",
  "AthenaCharacter:cid_328_athena_commando_f_tennis": "AthenaBackpack:bid_204_tennisfemale",
  // 7.30's (CL-4834550) the same way: Kitbash's Trash Lid and Sparkplug's Scrappy. Marshmello and Firewalker have none.
  "AthenaCharacter:cid_334_athena_commando_m_scrapyard": "AthenaBackpack:bid_205_scrapyardmale",
  "AthenaCharacter:cid_335_athena_commando_f_scrapyard": "AthenaBackpack:bid_206_scrapyardfemale",
  // 7.40's (CL-5046157) the same way: Heartbreaker's Sweetheart, Skully's Skully Satchel, Lil Whip's Sno Cone, Revolt's
  // Board Bag and Rebel's Cannister Carrier.
  "AthenaCharacter:cid_345_athena_commando_m_lovellama": "AthenaBackpack:bid_214_lovellama",
  "AthenaCharacter:cid_341_athena_commando_f_skullbrite": "AthenaBackpack:bid_211_skullbrite",
  "AthenaCharacter:cid_344_athena_commando_m_icecream": "AthenaBackpack:bid_213_icecream",
  "AthenaCharacter:cid_339_athena_commando_m_robottrouble": "AthenaBackpack:bid_209_robottroublemale",
  "AthenaCharacter:cid_340_athena_commando_f_robottrouble": "AthenaBackpack:bid_210_robottroublefemale",
  // 11.00's (CL-9603448) the same way: Shifu's Kunai Shield and Grim Fable's Pack Leader.
  "AthenaCharacter:cid_509_athena_commando_m_wisemaster": "AthenaBackpack:bid_340_wisemaster",
  "AthenaCharacter:cid_579_athena_commando_f_redridingremix": "AthenaBackpack:bid_379_redridingremix",
  // 11.01's (CL-9728272) new outfits, as its back bling names pair them; the Dead Ball tiles are the pages' "2 ITEM BUNDLE".
  "AthenaCharacter:cid_581_athena_commando_m_darkdino": "AthenaBackpack:bid_382_darkdinomale",
  "AthenaCharacter:cid_582_athena_commando_f_darkdino": "AthenaBackpack:bid_383_darkdinofemale",
  "AthenaCharacter:cid_583_athena_commando_f_noshhunter": "AthenaBackpack:bid_384_noshhunter",
  "AthenaCharacter:cid_584_athena_commando_m_nosh": "AthenaBackpack:bid_385_nosh",
  "AthenaCharacter:cid_588_athena_commando_m_goatrobe": "AthenaBackpack:bid_389_goatrobe",
  "AthenaCharacter:cid_589_athena_commando_m_soccerzombiea": "AthenaBackpack:bid_390_soccerzombiemale",
  "AthenaCharacter:cid_590_athena_commando_m_soccerzombieb": "AthenaBackpack:bid_390_soccerzombiemale",
  "AthenaCharacter:cid_591_athena_commando_m_soccerzombiec": "AthenaBackpack:bid_390_soccerzombiemale",
  "AthenaCharacter:cid_592_athena_commando_m_soccerzombied": "AthenaBackpack:bid_390_soccerzombiemale",
  "AthenaCharacter:cid_593_athena_commando_f_soccerzombiea": "AthenaBackpack:bid_391_soccerzombiefemale",
  "AthenaCharacter:cid_594_athena_commando_f_soccerzombieb": "AthenaBackpack:bid_391_soccerzombiefemale",
  "AthenaCharacter:cid_595_athena_commando_f_soccerzombiec": "AthenaBackpack:bid_391_soccerzombiefemale",
  "AthenaCharacter:cid_596_athena_commando_f_soccerzombied": "AthenaBackpack:bid_391_soccerzombiefemale",
  "AthenaCharacter:cid_597_athena_commando_m_freak": "AthenaBackpack:bid_392_freak",
  "AthenaCharacter:cid_598_athena_commando_m_mastermind": "AthenaBackpack:bid_394_mastermind",
  // 11.10's (CL-9901083), as its back bling names pair them.
  "AthenaCharacter:cid_586_athena_commando_f_punkdevil": "AthenaBackpack:bid_387_punkdevil",
  "AthenaCharacter:cid_600_athena_commando_m_skeletonhunter": "AthenaBackpack:bid_397_skeletonhunter",
  "AthenaCharacter:cid_606_athena_commando_f_jetski": "AthenaBackpack:bid_403_jetskifemale",
  "AthenaCharacter:cid_607_athena_commando_m_jetski": "AthenaBackpack:bid_404_jetskimale",
  "AthenaCharacter:cid_608_athena_commando_f_modernwitch": "AthenaBackpack:bid_405_modernwitch",
  "AthenaCharacter:cid_609_athena_commando_m_submariner": "AthenaBackpack:bid_406_submariner",
  "AthenaCharacter:cid_611_athena_commando_m_weepingwoods": "AthenaBackpack:bid_408_weepingwoods",
  "AthenaCharacter:cid_612_athena_commando_f_streetopspink": "AthenaBackpack:bid_409_streetopspink",
  // 11.20's (CL-10297577), as its back bling names pair them. Brilliant Bomber has none.
  "AthenaCharacter:cid_544_athena_commando_m_kurohomura": "AthenaBackpack:bid_363_kurohomura",
  "AthenaCharacter:cid_587_athena_commando_m_devilrock": "AthenaBackpack:bid_388_devilrockmale",
  "AthenaCharacter:cid_604_athena_commando_f_razor": "AthenaBackpack:bid_401_razor",
  "AthenaCharacter:cid_616_athena_commando_f_cavalrybandit": "AthenaBackpack:bid_412_cavalrybandit",
  "AthenaCharacter:cid_617_athena_commando_f_forestqueen": "AthenaBackpack:bid_413_forestqueen",
  "AthenaCharacter:cid_618_athena_commando_m_forestdweller": "AthenaBackpack:bid_414_forestdwellermale",
  "AthenaCharacter:cid_620_athena_commando_l_bigchuggus": "AthenaBackpack:bid_416_bigchuggus",
  "AthenaCharacter:cid_621_athena_commando_m_bonesnake": "AthenaBackpack:bid_417_bonesnake",
  "AthenaCharacter:cid_622_athena_commando_m_bulletblue": "AthenaBackpack:bid_418_bulletbluemale",
  "AthenaCharacter:cid_623_athena_commando_m_frogman": "AthenaBackpack:bid_419_frogman",
  "AthenaCharacter:cid_624_athena_commando_m_teriyakiwarrior": "AthenaBackpack:bid_421_teriyakiwarrior",
  "AthenaCharacter:cid_627_athena_commando_f_snufflesleader": "AthenaBackpack:bid_422_snufflesleader",
  "AthenaCharacter:cid_629_athena_commando_m_snowglobe": "AthenaBackpack:bid_424_snowglobe",
  // Season 4 to 11 outfits the shop sold before the list pages start (28 January 2020), whose pages name no back bling. Each pair is one
  // the data makes: 14.00's paks give both the same Cosmetics.Set tag, Source.ItemShop and season filter, one outfit and one back bling
  // (of that body) carry the code name, and both are in the data from the same build (Shade's Ballistic since 5.0). Two have no set tag:
  // Freestyle and Backbeat ("reverb", shop items of Season 10 both) and Toxic Tagger and Pry Pack ("streeturchin", their pickaxe's too). 🟡 That the shop granted them together: no page says.
  // Left out: back blings a year or more younger than the outfit (Birdshot, Mini Marauder, Giddy Gunner, Golden Disco, Flytrapper), E.L.F.
  // Shield (Codename E.L.F.'s, of a pack: store/currency.js, not Cutiepie's), and likely names without a set in common.
  "AthenaCharacter:cid_127_athena_commando_m_hazmat": "AthenaBackpack:bid_050_hazmat",
  "AthenaCharacter:cid_128_athena_commando_f_hazmat": "AthenaBackpack:bid_052_hazmatfemale",
  "AthenaCharacter:cid_134_athena_commando_m_jailbird": "AthenaBackpack:bid_053_jailbirdmale",
  "AthenaCharacter:cid_154_athena_commando_m_gumshoe": "AthenaBackpack:bid_062_gumshoe",
  "AthenaCharacter:cid_155_athena_commando_f_gumshoe": "AthenaBackpack:bid_067_gumshoefemale",
  "AthenaCharacter:cid_178_athena_commando_f_streetracercobra": "AthenaBackpack:bid_078_streetracercobrafemale",
  "AthenaCharacter:cid_259_athena_commando_m_streetops": "AthenaBackpack:bid_140_streetopsmale",
  "AthenaCharacter:cid_260_athena_commando_f_streetops": "AthenaBackpack:bid_141_streetopsfemale",
  "AthenaCharacter:cid_272_athena_commando_m_hornedmask": "AthenaBackpack:bid_152_hornedmaskmale",
  "AthenaCharacter:cid_277_athena_commando_m_moth": "AthenaBackpack:bid_157_mothmale",
  "AthenaCharacter:cid_325_athena_commando_m_wavyman": "AthenaBackpack:bid_201_wavymanmale",
  "AthenaCharacter:cid_326_athena_commando_f_wavyman": "AthenaBackpack:bid_202_wavymanfemale",
  "AthenaCharacter:cid_357_athena_commando_m_orangecamo": "AthenaBackpack:bid_223_orangecamo",
  "AthenaCharacter:cid_363_athena_commando_m_sciops": "AthenaBackpack:bid_228_sciopsmale",
  "AthenaCharacter:cid_364_athena_commando_f_sciops": "AthenaBackpack:bid_227_sciopsfemale",
  "AthenaCharacter:cid_366_athena_commando_m_tropical": "AthenaBackpack:bid_230_tropicalmale",
  "AthenaCharacter:cid_372_athena_commando_f_pirate01": "AthenaBackpack:bid_236_pirate01female",
  "AthenaCharacter:cid_376_athena_commando_m_darkshaman": "AthenaBackpack:bid_240_darkshamanmale",
  "AthenaCharacter:cid_382_athena_commando_m_baseballkitbash": "AthenaBackpack:bid_246_baseballkitbashmale",
  "AthenaCharacter:cid_388_athena_commando_m_thebomb": "AthenaBackpack:bid_250_thebomb",
  "AthenaCharacter:cid_393_athena_commando_m_shiny": "AthenaBackpack:bid_254_shinymale",
  "AthenaCharacter:cid_396_athena_commando_f_swashbuckler": "AthenaBackpack:bid_257_swashbuckler",
  "AthenaCharacter:cid_399_athena_commando_f_ashtonboardwalk": "AthenaBackpack:bid_258_ashtonboardwalk",
  "AthenaCharacter:cid_400_athena_commando_m_ashtonsaltlake": "AthenaBackpack:bid_259_ashton_saltlake",
  "AthenaCharacter:cid_410_athena_commando_m_cyberscavenger": "AthenaBackpack:bid_267_cyberscavengermale",
  "AthenaCharacter:cid_415_athena_commando_f_assassinsuit": "AthenaBackpack:bid_272_assassinsuitfemale",
  "AthenaCharacter:cid_416_athena_commando_m_assassinsuit": "AthenaBackpack:bid_271_assassinsuitmale",
  "AthenaCharacter:cid_425_athena_commando_f_cyberrunner": "AthenaBackpack:bid_279_cyberrunner",
  "AthenaCharacter:cid_427_athena_commando_m_demonhunter": "AthenaBackpack:bid_281_demonhuntermale",
  "AthenaCharacter:cid_428_athena_commando_m_urbanscavenger": "AthenaBackpack:bid_282_urbanscavenger",
  "AthenaCharacter:cid_450_athena_commando_f_butterfly": "AthenaBackpack:bid_290_butterfly",
  "AthenaCharacter:cid_451_athena_commando_m_caterpillar": "AthenaBackpack:bid_291_caterpillar",
  "AthenaCharacter:cid_455_athena_commando_f_jellyfish": "AthenaBackpack:bid_295_jellyfish",
  "AthenaCharacter:cid_459_athena_commando_f_zodiac": "AthenaBackpack:bid_298_zodiacfemale",
  "AthenaCharacter:cid_490_athena_commando_m_bluebadass": "AthenaBackpack:bid_324_bluebadass",
  "AthenaCharacter:cid_502_athena_commando_f_reverb": "AthenaBackpack:bid_333_reverb",
  "AthenaCharacter:cid_505_athena_commando_m_militiamascotburger": "AthenaBackpack:bid_336_mascotmilitiaburger",
  "AthenaCharacter:cid_520_athena_commando_m_paddedarmor": "AthenaBackpack:bid_348_paddedarmor",
  "AthenaCharacter:cid_533_athena_commando_m_streeturchin": "AthenaBackpack:bid_358_streeturchin",
  "AthenaCharacter:cid_578_athena_commando_f_fisherman": "AthenaBackpack:bid_378_fishermanfemale",
  "AthenaCharacter:cid_580_athena_commando_m_cuddleteamdark": "AthenaBackpack:bid_380_cuddleteamdark",
  "AthenaCharacter:cid_628_athena_commando_m_holidaytime": "AthenaBackpack:bid_423_holidaytime",
  "AthenaCharacter:cid_630_athena_commando_m_kane": "AthenaBackpack:bid_425_kane",
  "AthenaCharacter:cid_641_athena_commando_m_sweaterweather": "AthenaBackpack:bid_438_sweaterweather",
  "AthenaCharacter:cid_677_athena_commando_m_sharkattack": "AthenaBackpack:bid_460_sharkattack",
  "AthenaCharacter:cid_681_athena_commando_m_martialartist": "AthenaBackpack:bid_464_martialartist",
  "AthenaCharacter:cid_682_athena_commando_m_virtualshadow": "AthenaBackpack:bid_465_virtualshadow",
  "AthenaCharacter:cid_683_athena_commando_f_tigerfashion": "AthenaBackpack:bid_466_tigerfashion",
  "AthenaCharacter:cid_684_athena_commando_f_dragonracer": "AthenaBackpack:bid_467_dragonracer",
  // Season 14's Silver Surfer, Dread Fate and Dread Omen, and the Shadow Strike Pack's three outfits, by their names and sets.
  "AthenaCharacter:cid_847_athena_commando_m_soy_2as3c": "AthenaBackpack:bid_605_soy_y0dw7",
  "AthenaCharacter:cid_848_athena_commando_f_darkninjapurple": "AthenaBackpack:bid_602_darkninjapurple_female",
  "AthenaCharacter:cid_849_athena_commando_m_darkeaglepurple": "AthenaBackpack:bid_603_darkeaglepurple_male",
  "AthenaCharacter:cid_827_athena_commando_m_multibotstealth": "AthenaBackpack:bid_591_multibotstealth",
  "AthenaCharacter:cid_782_athena_commando_m_brightgunnereclipse": "AthenaBackpack:bid_544_brightgunnereclipse",
  "AthenaCharacter:cid_679_athena_commando_m_modernmilitaryeclipse": "AthenaBackpack:bid_462_modernmilitaryeclipse",
  // 14.20's (CL-14354056), by its names and sets: Blade's Sword of the Daywalker, Hyacinth's Steelfeather Shield, Morro's Vanquisher's Oath, Victoria
  // Saint's Slayer's Saddlebag. Sagan's Trendsetter was sold on its own.
  "AthenaCharacter:cid_868_athena_commando_m_backspin_3u6ca": "AthenaBackpack:bid_615_backspin_ka0k2",
  "AthenaCharacter:cid_866_athena_commando_f_myth": "AthenaBackpack:bid_613_mythfemale",
  "AthenaCharacter:cid_867_athena_commando_m_myth": "AthenaBackpack:bid_614_myth",
  "AthenaCharacter:cid_869_athena_commando_f_cavalry": "AthenaBackpack:bid_616_cavalry",
  // 14.30's (CL-14456520), by their sets: Daredevil's Radar Senses, Grimoire's Holo-Skull. Storm Racer and Pitstop have none.
  "AthenaCharacter:cid_895_athena_commando_m_delisandwich": "AthenaBackpack:bid_627_delisandwich",
  "AthenaCharacter:cid_899_athena_commando_f_poison": "AthenaBackpack:bid_621_poison",
  // 14.40's (CL-14550713), by their sets: Headlock's Trappy, Patch's Spiced Sippers, Punk's Squash Bats, Ravina's Glass Wings, The Good Doctor's Chemist's
  // Curiosities, Baba Yaga's Auric. Party Trooper has none, and the Ghostbusters' two were sold on their own.
  "AthenaCharacter:cid_900_athena_commando_m_famine": "AthenaBackpack:bid_630_famine",
  "AthenaCharacter:cid_901_athena_commando_f_pumpkinspice": "AthenaBackpack:bid_632_pumpkinspice",
  "AthenaCharacter:cid_902_athena_commando_m_pumpkinpunk": "AthenaBackpack:bid_631_pumpkinpunkmale",
  "AthenaCharacter:cid_903_athena_commando_f_frankie": "AthenaBackpack:bid_633_frankiefemale",
  "AthenaCharacter:cid_904_athena_commando_m_jekyll": "AthenaBackpack:bid_641_jekyll",
  "AthenaCharacter:cid_919_athena_commando_f_babayaga": "AthenaBackpack:bid_639_babayaga",
  // 14.50's (CL-14643651), by their sets: Ghost Rider's Infernal Chain, Lachlan's PWR Pack, Black Widow's (Snow Suit) Widow's Light. The Sleepy Army's three
  // were sold on their own, the eight first defaults have none.
  "AthenaCharacter:cid_924_athena_commando_m_embers": "AthenaBackpack:bid_642_embers",
  "AthenaCharacter:cid_891_athena_commando_m_lunchbox": "AthenaBackpack:bid_629_lunchbox",
  "AthenaCharacter:cid_925_athena_commando_f_tapdance": "AthenaBackpack:bid_643_tapdance",
  // 14.60's (CL-14786821), by their sets: Venom's Tendril Tote, Heart-Stopper's Heart Target, Mincemeat's Stir-Baby. Cobb has none.
  "AthenaCharacter:cid_934_athena_commando_m_vertigo": "AthenaBackpack:bid_650_vertigo",
  "AthenaCharacter:cid_957_athena_commando_f_ponytail": "AthenaBackpack:bid_654_ponytail",
  "AthenaCharacter:cid_958_athena_commando_m_pieman": "AthenaBackpack:bid_655_pieman"
};

// The back bling the list pages (28 January 2020 on) name right after an outfit ({backBling} in itemshop-season11/12.json,
// tools/itemshop) came with that outfit whenever Epic's shop sold it, the seasons before too (Core-Backend #533: 8.51's Chomp
// Sr. without its Shark Fin, which came with it from its first day, 22 July 2018; the Fortnite Wiki's "bundled_with"). The
// pairing was the catalog's, not the paks', so it is taken from those pages. One any season sold on its own isn't an outfit's
// (Verge's neighbour Sun Sprout, Signature Sniper's Banner Shield). A build whose data lacks the back bling sells the outfit alone
// (Shadow Ops' Prospect is 9.40's).
export const listedBackBlings = (() => {
  const entries = Object.values(seasonHistories).flatMap(({ days }) => days.flatMap((day) =>
    [day.featured, day.daily, day.update?.featured, day.update?.daily].filter(Array.isArray).flat()));
  const soldAlone = new Set(entries.map(([templateId]) => templateId).filter((id) => id.startsWith("AthenaBackpack:")));
  return Object.fromEntries(entries.filter(([, , tile]) => tile?.backBling && !soldAlone.has(tile.backBling))
    .map(([templateId, , tile]) => [templateId, tile.backBling]));
})();
// The back bling an outfit's offer grants with it.
const backBlingOf = (templateId, tile) => bundledBackBlings[templateId] ?? tile?.backBling ?? listedBackBlings[templateId];

// The shop's bundles for V-Bucks, by the outfit the history lists them under. 11.10's Cryptic Curse Bundle (Update v11.10: "Get
// the Wrath Outfit and Time Keeper Back Bling instantly and complete Challenges to unlock style options!"): the Fortnite Wiki's
// 1,600 V-Bucks with Cursed Claw, on 29 and 30 October and 4 November 2019 ("Pickaxe Included!" from the second day; 🟡 whoever
// bought it on the first has it too, so it always comes with it). Its tile is 11.10's DA_Featured_CrypticCurseBundle. The Wrath
// Challenges (BundleSchedule_Styles_Phantom) come with the outfit, as other shop outfits' (profiles/challenges.js styleSchedules).
// 11.01's data has the outfit, but not its challenges: it isn't sold there.
export const shopBundles = {
  "AthenaCharacter:cid_599_athena_commando_m_phantom": { title: "Cryptic Curse Bundle", firstBuild: 9901083,
    items: ["AthenaBackpack:bid_395_phantom", "AthenaPickaxe:pickaxe_id_305_phantom1h"],
    displayAsset: "/Game/Catalog/DisplayAssets/DA_Featured_CrypticCurseBundle.DA_Featured_CrypticCurseBundle" }
};
// A bundle a day sold beside its items, its history entry the outfit with {bundle}: 11.11's DA_Featured_ModernMilitaryBundle
// ("ARCHETYPE BUNDLE"), on 14 November 2019 Archetype, Paradigm, Caliper and Servo for 2,200 V-Bucks (the Fortnite Wiki: "1,000 V-Bucks
// Off"), Update v11.11's. 🟡 One whose outfit the player owns isn't sold to them, as any offer.
const dayBundles = {
  modernmilitary: { firstBuild: 10082788, title: "Archetype Bundle",
    items: ["AthenaBackpack:bid_085_modernmilitary", "AthenaPickaxe:pickaxe_id_079_modernmilitary", "AthenaGlider:glider_id_057_modernmilitary"],
    displayAsset: "/Game/Catalog/DisplayAssets/DA_Featured_ModernMilitaryBundle.DA_Featured_ModernMilitaryBundle" },
  // 11.20's (CL-10297577) two, as their assets name them: on 30 November 2019 Vertex, Deflector, Razor Edge and Forerunner for 2,000
  // V-Bucks ("1,600 V-Bucks Off"), on 2 December Valkyrie, her wings and Frostwing for 2,000 ("1,500 V-Bucks Off").
  speedyred: { firstBuild: 10297577, title: "Vertex Bundle",
    items: ["AthenaBackpack:bid_066_speedyred", "AthenaPickaxe:pickaxe_id_065_speedyred", "AthenaGlider:glider_id_047_speedyred"],
    displayAsset: "/Game/Catalog/DisplayAssets/DA_Featured_SpeedyRedBundle.DA_Featured_SpeedyRedBundle" },
  valkyrie: { firstBuild: 10297577, title: "Harbinger Bundle",
    items: ["AthenaBackpack:bid_113_darkvikingfemale", "AthenaGlider:glider_id_070_darkviking"],
    displayAsset: "/Game/Catalog/DisplayAssets/DA_Featured_ValkyrieBundle.DA_Featured_ValkyrieBundle" }
};
// From 13.00 (CL-13649278) Season 13's history marks what its pages list under Special Offers ({special}), and the client's own
// section of that name shows it: ItemShopConfiguration's ItemShop.Section.SpecialFeatured, storefront BRSpecialFeatured (13.00's and
// 13.30's paks). 🟡 Season 12's pages have the section too (from 16 March 2020), but its builds' config isn't read yet: there it stays
// among the featured items, as before.
export const specialOffersBuild = 13649278;
export const specialStorefront = "BRSpecialFeatured";
// The client makes only the sections FortRuntimeOptions' ItemShopOrdering names (config, TArray<EFortItemShopSection>), and
// without it ItemShopConfiguration's DefaultItemShopOrdering, which lacks SpecialFeatured on 13.00, 13.20 and 13.30:
// UAthenaItemShopScreen::EstablishSections (13.20 0xFFFF800881822290, the order 0xFFFF800881827E40; 13.30 0xFFFF80094CAC5970,
// 0xFFFF80094CACC1C0). Without this the Special Offers' items would be in no section. A section without an offer is collapsed
// with its tab (0xFFFF800881830430, its flag 0xFFFF800881866420), so it is sent on every day; a client that fetches the file
// again adds no line twice ("+" is AddUnique, 13.20 0xFFFF80087F765A70). The default order with SpecialFeatured after the
// featured items. 🟡 Its place in Epic's hotfix isn't known.
const itemShopOrdering = ["RMTItemOffer", "Featured", "SpecialFeatured", "Daily", "CommunityChoice", "Standalone", "BattlePass"];
export const itemShopRuntimeOptions = (changelist) => (Number(changelist) >= specialOffersBuild
  ? itemShopOrdering.map((section) => `+ItemShopOrdering=${section}`) : []);
const entrySold = (templateId, tile) => (tile?.bundle ? Number(currentBuild()) >= (dayBundles[tile.bundle]?.firstBuild ?? Infinity) : bundleSold(templateId));
const bundleSold = (templateId) => !shopBundles[templateId] || Number(currentBuild()) >= shopBundles[templateId].firstBuild;

// The custom shop's bundles (CoreV2 #913): Epic's and the host's own, each one offer with its own title, all its items granted.
//
// Epic's V-Bucks bundles are src/store/epicbundles.json's (Core-Backend #570: every season Core supports, 1.1 to 12.41), and the
// four above, which the season histories sell. Their contents are the Fortnite Wiki's bundle pages and nothing in a build's
// data: a bundle's display asset (DA_Featured_<name>Bundle, a FortMtxOfferData) names no item, and Epic's catalog service held
// what each offer granted. What a build can sell is resolved from its data: a bundle from the first build whose paks have its
// display asset (the file's firstBuild), and only where the build's data has every item (bundleOffer). A new season's bundles
// are added from its raw shop list (tools/itemshop make prints the ones the file lacks; the add-build-gamedata skill).
const displayAssetOf = (name) => `/Game/Catalog/DisplayAssets/${name}.${name}`;
export const epicBundleData = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "epicbundles.json"), "utf8"));
export const epicBundles = {
  ...Object.fromEntries(Object.entries(epicBundleData.bundles).map(([key, { title, price, regularPrice, firstBuild, displayAsset, items }]) =>
    [key, { title, price, ...(regularPrice ? { regularPrice } : {}), firstBuild, ...(displayAsset ? { displayAsset: displayAssetOf(displayAsset) } : {}), items }])),
  ...Object.fromEntries([
    ["crypticcurse", 1600, undefined, "AthenaCharacter:cid_599_athena_commando_m_phantom", shopBundles["AthenaCharacter:cid_599_athena_commando_m_phantom"]],
    ["modernmilitary", 2200, 3200, "AthenaCharacter:cid_182_athena_commando_m_modernmilitary", dayBundles.modernmilitary],
    ["speedyred", 2000, 3600, "AthenaCharacter:cid_160_athena_commando_m_speedyred", dayBundles.speedyred],
    ["valkyrie", 2000, 3500, "AthenaCharacter:cid_222_athena_commando_f_darkviking", dayBundles.valkyrie]
  ].map(([key, price, regularPrice, outfit, bundle]) => [key, { ...bundle, price, regularPrice, items: [outfit, ...bundle.items] }]))
};
const epicBundleOf = (key) => (typeof key === "string" && Object.hasOwn(epicBundles, key) ? epicBundles[key] : null);

// A host's bundle, a custom entry's third element {own: {id, name, items}}; its first item is the entry's template id.
export const bundleLimits = { name: 50, minItems: 2, maxItems: 12, maxPrice: 100000 };
const ownBundleOf = (tile) => {
  const own = tile?.own;
  return own && typeof own === "object" && typeof own.id === "string" && /^[a-z0-9]{1,32}$/.test(own.id) && typeof own.name === "string" && own.name.trim()
    && Array.isArray(own.items) && own.items.length >= bundleLimits.minItems && own.items.every((id) => typeof id === "string") ? own : null;
};
const bundledItemsOf = (tile) => ownBundleOf(tile)?.items ?? epicBundleOf(tile?.bundle)?.items ?? [];

// Whether some build's custom shop can sell the cosmetic; its id as the newest one's data spells it, else null. Newest first, and only
// as far as needed: reading every build's data holds the backend up for many seconds.
export function customShopItemId(templateId) {
  const wanted = String(templateId).trim().toLowerCase();
  for (const build of dataBuilds.toSorted((a, b) => Number(b) - Number(a))) {
    const found = inBuild(build, () => {
      const cosmetics = athenaCosmetics();
      const id = Object.keys(cosmetics).find((key) => key.toLowerCase() === wanted);
      return id && customSellable(id, cosmetics[id]) ? id : null;
    });
    if (found) return found;
  }
  return null;
}

// From 6.20 (CL-4497486) the store sells FCatalogOffer's DynamicBundle offers, which reckon with what the player owns:
// - the offer info reads DynamicBundleInfo for an offer of type DynamicBundle: GetDynamicBundleItems {TemplateId, Quantity,
//   bOwned} (first in 6.20's SDK; 6.20 0x2F01480, 11.11 0xFFFF8009C5DD75D0), GetNormalPrice, GetSalePrice and the price sent with
//   the purchase (6.20 0x956710; 11.11 0xFFFF8009C2AE13F0). The purchase takes a DynamicBundle whatever its prices (6.20 0x10FCD10);
// - it is owned when none of its items is missing (IsOwned: 6.20 0x111E790, 11.11 0xFFFF8009C3863AF0); a StaticPrice offer as
//   soon as any one of its grants is held.
// 6.20's price is the sum of the missing items' discountedPrice; 11.11's adds discountedBasePrice, takes an owned item's
// alreadyOwnedPriceReduction off its discountedPrice and stops at floorPrice. With a base and floor of 0 and a reduction of the
// whole discountedPrice both come to the same. 11.01 adds displayType, its tile's "800 V-Bucks Off".
// Before 6.20 a bundle is a StaticPrice offer of several grants, which a player who has any of them sees as owned.
// The name, from 1.8 on, is the offer's Title before the display asset's DisplayName and the first item's (11.11
// 0xFFFF8009C5DDBC00), and with a Title the texts under it are the offer's too, so a bundle sends all three.
export const dynamicBundleBuild = 4497486;
export const bundleDisplayTypeBuild = 9728272;

// total split over the weights in whole V-Bucks (50s when total is), the rest to the heaviest.
function splitPrice(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const unit = total % 50 === 0 && total >= 100 * weights.length ? 50 : 1;
  const shares = weights.map((weight) => Math.floor((total * weight) / sum / unit) * unit);
  shares[weights.indexOf(Math.max(...weights))] += total - shares.reduce((a, b) => a + b, 0);
  return shares;
}

// A custom shop's bundle as an offer of the requesting build, or null where it can't be sold: a build without every item, or an
// Epic bundle before its display asset.
function bundleOffer([, price, tile], featured) {
  const own = ownBundleOf(tile);
  const epic = own ? null : epicBundleOf(tile?.bundle);
  const cosmetics = athenaCosmetics();
  const items = own?.items ?? epic?.items;
  if (!items || Number(currentBuild()) < (epic?.firstBuild ?? 0) || !items.every((id) => customSellable(id, cosmetics[id]))) return null;
  const weights = items.map((id) => defaultPriceFor(cosmetics[id]));
  const worth = weights.reduce((a, b) => a + b, 0);
  const total = Number(price) > 0 ? Number(price) : epic?.price ?? worth;
  const shares = splitPrice(total, weights);
  const regular = own ? weights : splitPrice(Math.max(epic.regularPrice ?? total, total), weights);
  // An outfit sold with its back bling (backBlingOf) comes with it here too, as a gift: it counts for no price or ownership.
  const extras = [...new Set(items.map((id) => backBlingOf(id)))].filter((id) => id && cosmetics[id] && !items.includes(id));
  const names = [...items, ...extras].map((id) => hotfixedName(id, currentBuild()) ?? cosmetics[id].name.trim());
  const title = own ? own.name.trim() : epic.title;
  return {
    offerId: own ? `core_br_own_${own.id}` : `core_br_bundle_${tile.bundle}`,
    templateId: items[0],
    itemGrants: [...items, ...extras].map((id) => ({ templateId: id, quantity: 1 })),
    title,
    shownTitle: title,
    shortDescription: "Bundle",
    description: `Includes ${names.slice(0, -1).join(", ")} and ${names.at(-1)}.`,
    currencyType: "MtxCurrency",
    currencySubType: "",
    price: total,
    bundleItems: items.map((templateId, i) => ({ templateId, price: shares[i], regularPrice: Math.max(regular[i], shares[i]) })),
    dynamicBundle: Number(currentBuild()) >= dynamicBundleBuild,
    displayAssetPath: featured ? epic?.displayAsset ?? items.map(featuredDisplayAsset).find(Boolean) ?? "" : "",
    athena: true,
    ...tileOf(tile)
  };
}

// Whether a player has an item shop offer, as their client decides it, and what it costs them. owns: (templateId) => boolean.
export function offerOwned(offer, owns) {
  if (!offer.bundleItems) return owns(offer.templateId);
  return offer.dynamicBundle ? offer.bundleItems.every(({ templateId }) => owns(templateId)) : offer.itemGrants.some(({ templateId }) => owns(templateId));
}
export const offerPriceFor = (offer, owns) => (offer.dynamicBundle
  ? offer.bundleItems.filter(({ templateId }) => !owns(templateId)).reduce((sum, { price }) => sum + price, 0) : offer.price);

// Epic's bundles the requesting build can sell, for the panel's picker, oldest first.
export function customShopBundles() {
  const cosmetics = athenaCosmetics();
  return Object.entries(epicBundles)
    .filter(([key]) => bundleOffer(["", 0, { bundle: key }], true))
    .sort(([, a], [, b]) => a.firstBuild - b.firstBuild)
    .map(([key, { title, price, regularPrice, items, firstBuild }]) => ({ key, name: title, price, regularPrice: regularPrice ?? null, firstBuild,
      items: items.map((id) => ({ templateId: id, name: hotfixedName(id, currentBuild()) ?? cosmetics[id].name.trim() })) }));
}

// The day's offers by storefront, those the requesting build has the cosmetic for. From the season's history and the random
// shop never a cosmetic Epic's shop didn't sell (profiles/athena.js isNonShopCosmetic): any season's Battle Pass rewards,
// chase rewards, umbrellas, starters (Core-Backend #222). The admin's custom shop sells those too, whatever its host lists
// that can be sold at all (customSellable, CoreV2 #902).
export function itemShopOffers(now = new Date(), overrideConfig = null) {
  if (!hasItemShop()) return { BRWeeklyStorefront: [], BRDailyStorefront: [] };
  const cosmetics = athenaCosmetics();
  const config = overrideConfig ?? currentShopConfig();

  const custom = config.mode === "custom" && Boolean(config.custom);
  const sells = custom ? customSellable : sellable;

  // A history's bundle is an entry of its own (Season 13's, tools/itemshop) or, before it, the outfit's with dayBundles' items.
  const isBundle = ([, , tile]) => (custom ? Boolean(tile?.own || tile?.bundle) : Boolean(tile?.bundle && !dayBundles[tile.bundle]));
  const toOffers = (entries, featured = false) => entries.flatMap((entry) => (isBundle(entry) ? bundleOffer(entry, featured) ?? [] : itemOffers([entry], featured)));
  const itemOffers = (entries, featured) => entries
    .filter(([templateId, , tile]) => sells(templateId, cosmetics[templateId]) && (custom || (entrySold(templateId, tile) && Number(currentBuild()) >= (tile?.firstBuild ?? 0))))
    .map(([templateId, price, tile]) => {
      const cosmetic = cosmetics[templateId];
      // 0 is a history day's free item; a custom shop's 0 is no price.
      const validPrice = Number(price) > 0 || (price === 0 && !custom) ? Number(price) : defaultPriceFor(cosmetic);
      const bundle = dayBundles[tile?.bundle] ?? (bundleSold(templateId) ? shopBundles[templateId] : undefined);
      // The back bling a list page (28 January 2020 on) names right after its outfit came with it ({backBling}, tools/itemshop),
      // on every season's day (listedBackBlings), and so did what {with} names (Captain America's shield pickaxe).
      const extras = (bundle?.items ?? [backBlingOf(templateId, tile), ...(tile?.with ?? [])]).filter((id) => id && cosmetics[id]);
      return {
        ...(extras.length ? { itemGrants: [templateId, ...extras].map((id) => ({ templateId: id, quantity: 1 })) } : {}),
        offerId: tile?.bundle ? `core_br_bundle_${tile.bundle}` : offerIdOf(templateId),
        templateId,
        title: bundle?.title ?? hotfixedName(templateId, currentBuild()) ?? cosmetic.name.trim(),
        currencyType: "MtxCurrency",
        currencySubType: "",
        price: validPrice,
        displayAssetPath: featured ? bundle?.displayAsset ?? featuredDisplayAsset(templateId) : "",
        athena: true,
        ...tileOf(tile)
      };
    });

  if (custom) {
    const feat = Array.isArray(config.custom.featured) ? config.custom.featured : [];
    const daily = Array.isArray(config.custom.daily) ? config.custom.daily : [];
    return {
      BRWeeklyStorefront: toOffers(feat, true),
      BRDailyStorefront: toOffers(daily)
    };
  }

  if (config.mode === "random") {
    const random = generateRandomShop(now, config);
    return {
      BRWeeklyStorefront: toOffers(random.featured, true),
      BRDailyStorefront: toOffers(random.daily)
    };
  }

  // 2.2's Battle Pass tier sale, on its days (battlepass/season2.js).
  const day = shopDay(now, config);
  const sale = starSaleOffer(day.date);
  const hasSpecial = Number(currentBuild()) >= specialOffersBuild;
  const special = hasSpecial ? day.featured.filter(([, , tile]) => tile?.special) : [];
  const featured = toOffers(day.featured.filter((entry) => !special.includes(entry)), true);
  const daily = toOffers(day.daily);
  if (day.fill) {
    const shown = new Set([...featured, ...daily].map(({ offerId }) => offerId));
    const unshown = (offers) => offers.filter(({ offerId }) => !shown.has(offerId));
    const panels = new Set(featured.map(({ category, offerId }) => category ?? offerId));
    if (featured.length < 3 || panels.size < 2) featured.push(...unshown(toOffers(day.fill.featured.filter(([, , tile]) => !tile?.special), true)));
    if (daily.length < 5) daily.push(...unshown(toOffers(day.fill.daily)).slice(0, 6 - daily.length));
  }
  return {
    BRWeeklyStorefront: [...featured, ...(sale ? [sale] : [])],
    BRDailyStorefront: daily,
    ...(special.length ? { [specialStorefront]: toOffers(special, true) } : {})
  };
}

// The end-of-match screen's Item Shop button (PongooDev/CoreV2#1015). Chapter 2's UAthenaMatchXPScreenWidget shows it while
// ShouldShowItemShopButton holds (12.10 0x...1273AEA0), which asks the player's UFortExperimentContext for experiment 500
// (0x...0F4A5490): UFortRuntimeOptions' ExperimentalCohortPercent {ExperimentNum, CohortPercent} (0x...0F4A5300) shows it at
// 100 percent, hides it at 0, and between them by the player's cohort; with no entry for 500 it logs "[FortExperimentContext]:
// Attempted to observe invalid Experiment Num." and hides it, as 11.31's client did on Core. The list is Epic's hotfix's (the
// constructor and the shipped ini leave it empty), so the DefaultRuntimeOptions hotfix carries the entry.
// 🟡 Epic's percentage isn't known (an A/B experiment): 100, so every player sees the button. ShouldShowItemShopButton is in
// 11.21 (CL-10481509), 11.31 (CL-10800459), 12.00 (CL-11556442) and 12.10 (CL-11883027), not 10.40; 11.00 to 11.20 aren't
// checked (no exe on hand), and an entry no screen asks for changes nothing, so it goes to every Chapter 2 build.
export const itemShopButtonBuild = 9562734;
export const itemShopButtonRuntimeOptions = (changelist) =>
  (Number(changelist) >= itemShopButtonBuild ? ["+ExperimentalCohortPercent=(ExperimentNum=500,CohortPercent=100)"] : []);
