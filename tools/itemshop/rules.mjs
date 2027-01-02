// What the wiki's pages and a build's data don't say by themselves, for itemshop.mjs. Names are the pages' own.

// Each season's first and last shop day (UTC).
// updates: a day the shop changed on, and the first build that gets its later shop (the wiki's Part 2) as {update}.
// corrected: a day whose first shop was a mistake Epic took back: its later shop (Part 2) is the day's.
// entries: offers put in front of a day's featured items that no single cosmetic's tile stands for.
export const seasons = {
  2: { start: "2017-12-14", end: "2018-02-21" },
  3: { start: "2018-02-22", end: "2018-04-30" },
  4: { start: "2018-05-01", end: "2018-07-11" },
  5: { start: "2018-07-12", end: "2018-09-26" },
  6: { start: "2018-09-27", end: "2018-12-05" },
  7: { start: "2018-12-06", end: "2019-02-27" },
  8: { start: "2019-02-28", end: "2019-05-08" },
  9: { start: "2019-05-09", end: "2019-07-31" },
  10: { start: "2019-08-01", end: "2019-10-12" },
  11: { start: "2019-10-15", end: "2020-02-19",
    updates: {
      "2019-10-29": 9901083, // Update v11.10's own shop
      "2019-11-15": 10082788 // the Imperial Stormtrooper's
    },
    entries: {
      // The Archetype Bundle (src/store/itemshop.js dayBundles).
      "2019-11-14": [["AthenaCharacter:cid_182_athena_commando_m_modernmilitary", 2200, { bundle: "modernmilitary" }]],
      // The Vertex and the Harbinger Bundle, 11.20's.
      "2019-11-30": [["AthenaCharacter:cid_160_athena_commando_m_speedyred", 2000, { bundle: "speedyred" }]],
      "2019-12-02": [["AthenaCharacter:cid_222_athena_commando_f_darkviking", 2000, { bundle: "valkyrie" }]]
    } },
  12: { start: "2020-02-20", end: "2020-06-16" },
  // epicBundles: the pages' "Item Shop Bundle" tiles are sold (src/store/epicbundles.json). specialOffers: its builds' item shop has
  // a Special Offers section of its own (BRSpecialFeatured).
  13: { start: "2020-06-17", end: "2020-08-26", epicBundles: true, specialOffers: true },
  // pricesLast: its pages' prices aren't always the day's (Brite Bomber 1,800), so an earlier season's comes first.
  // outfitsWith: what an offer gives besides its back bling, which the pages don't list. Blade's and Morro's pickaxes (their wiki pages: one
  // price for both) and Captain America's (comesWith). 🟡 Dread Fate's Dread Strikers: on none of the pages, and she costs 300 more than Dread
  // Omen, whose axe is. 🟡 The Boundless set's emoticons: the one each item's own sticker starts with (its DefaultSelectedItem).
  14: { start: "2020-08-27", end: "2020-12-01", epicBundles: true, specialOffers: true, pricesLast: true,
    // Headlock's set is CruelEvil in the data of 14.40, which sold him, and his pickaxe's CruelSafe, as his is from 14.50 on: two tiles, as 14.40 had them.
    sets: { "AthenaCharacter:cid_900_athena_commando_m_famine": "CruelEvil" },
    // The Throwback Axe was free in the shop from 5 November 2020 to the middle of January 2021 (PC Gamer, GamesRadar); the pages have it on the first day alone.
    entries: Object.fromEntries([...Array(26)].map((_, day) => [new Date(Date.UTC(2020, 10, 6 + day)).toISOString().slice(0, 10), [["AthenaPickaxe:pickaxe_id_475_chonepickaxe", 0]]])),
    outfitsWith: {
      "AthenaCharacter:cid_868_athena_commando_m_backspin_3u6ca": ["AthenaPickaxe:pickaxe_id_465_backspinmale1h_r40e7"],
      "AthenaCharacter:cid_867_athena_commando_m_myth": ["AthenaPickaxe:pickaxe_id_470_mythmale1h"],
      "AthenaCharacter:cid_807_athena_commando_m_candyapple_b1u7x": ["AthenaPickaxe:pickaxe_id_420_candyapplesour_jxbza"],
      "AthenaCharacter:cid_848_athena_commando_f_darkninjapurple": ["AthenaPickaxe:pickaxe_id_452_darkninjapurple1h"],
      "AthenaCharacter:cid_855_athena_commando_m_elastic": ["AthenaDance:emoji_s14_elastic_spider"],
      "AthenaCharacter:cid_856_athena_commando_m_elastic_b": ["AthenaDance:emoji_s14_elastic_dogandbones"],
      "AthenaCharacter:cid_857_athena_commando_m_elastic_c": ["AthenaDance:emoji_s14_elastic_molecule"],
      "AthenaCharacter:cid_858_athena_commando_m_elastic_d": ["AthenaDance:emoji_s14_elastic_ducky"],
      "AthenaCharacter:cid_859_athena_commando_m_elastic_e": ["AthenaDance:emoji_s14_elastic_fire"],
      "AthenaCharacter:cid_860_athena_commando_f_elastic": ["AthenaDance:emoji_s14_elastic_fly"],
      "AthenaCharacter:cid_861_athena_commando_f_elastic_b": ["AthenaDance:emoji_s14_elastic_greenskull"],
      "AthenaCharacter:cid_862_athena_commando_f_elastic_c": ["AthenaDance:emoji_s14_elastic_flask"],
      "AthenaCharacter:cid_863_athena_commando_f_elastic_d": ["AthenaDance:emoji_s14_elastic_ducky"],
      "AthenaCharacter:cid_864_athena_commando_f_elastic_e": ["AthenaDance:emoji_s14_elastic_disguise"],
      "AthenaBackpack:bid_609_elasticcape": ["AthenaDance:emoji_s14_elastic_water"],
      "AthenaBackpack:bid_610_elastichologram": ["AthenaDance:emoji_s14_elastic_cupcake"]
    } },
  15: { start: "2020-12-02", end: "2021-03-15", epicBundles: true, specialOffers: true, pricesLast: true },
  // 23 March sold "Wild", the Battle Pass's level 70 lobby track, for some hours; Epic took it down for Orbital Overload and gave the
  // V-Bucks back (PC Gamer, GamesRadar).
  16: { start: "2021-03-16", end: "2021-06-07", epicBundles: true, specialOffers: true, pricesLast: true, corrected: ["2021-03-23"],
    // Its pages list what came with another item beside it, as an item of its own: what each came with, by the items' wiki pages.
    gearOf: {
      "AthenaDance:eid_buffcatcomic_ev4hk": ["AthenaCharacter:cid_a_072_athena_commando_m_buffcatcomic_xg5xc"],
      "AthenaPickaxe:pickaxe_id_591_dinocollectorfemale1h": ["AthenaCharacter:cid_a_076_athena_commando_f_dinocollector"],
      "AthenaDance:eid_broccoli_pziiw": ["AthenaCharacter:cid_a_092_athena_commando_m_broccoli_pr297"],
      "AthenaDance:emoji_s14_elastic_disguise": ["AthenaCharacter:cid_864_athena_commando_f_elastic_e"],
      "AthenaDance:emoji_s14_elastic_fly": ["AthenaCharacter:cid_860_athena_commando_f_elastic"],
      "AthenaDance:emoji_s14_elastic_flask": ["AthenaCharacter:cid_862_athena_commando_f_elastic_c"],
      "AthenaDance:emoji_s14_elastic_web": ["AthenaCharacter:cid_863_athena_commando_f_elastic_d"],
      "AthenaDance:emoji_s14_elastic_greenskull": ["AthenaCharacter:cid_861_athena_commando_f_elastic_b"],
      "AthenaDance:emoji_s14_elastic_fire": ["AthenaCharacter:cid_859_athena_commando_m_elastic_e"],
      "AthenaDance:emoji_s14_elastic_spider": ["AthenaCharacter:cid_855_athena_commando_m_elastic"],
      "AthenaDance:emoji_s14_elastic_molecule": ["AthenaCharacter:cid_857_athena_commando_m_elastic_c"],
      "AthenaDance:emoji_s14_elastic_dogandbones": ["AthenaCharacter:cid_856_athena_commando_m_elastic_b"],
      "AthenaDance:emoji_s14_elastic_ducky": ["AthenaCharacter:cid_858_athena_commando_m_elastic_d"],
      "AthenaDance:eid_elastic": ["AthenaCharacter:cid_864_athena_commando_f_elastic_e", "AthenaCharacter:cid_860_athena_commando_f_elastic", "AthenaCharacter:cid_862_athena_commando_f_elastic_c", "AthenaCharacter:cid_863_athena_commando_f_elastic_d", "AthenaCharacter:cid_861_athena_commando_f_elastic_b", "AthenaCharacter:cid_859_athena_commando_m_elastic_e", "AthenaCharacter:cid_855_athena_commando_m_elastic", "AthenaCharacter:cid_857_athena_commando_m_elastic_c", "AthenaCharacter:cid_856_athena_commando_m_elastic_b", "AthenaCharacter:cid_858_athena_commando_m_elastic_d"],
      "AthenaDance:emoji_s14_elastic_water": ["AthenaBackpack:bid_609_elasticcape"],
      "AthenaDance:emoji_s14_elastic_cupcake": ["AthenaBackpack:bid_610_elastichologram"],
      "AthenaDance:eid_skirmishmale_fgpj3": ["AthenaCharacter:cid_a_023_athena_commando_m_skirmish_w1n7h"],
      "AthenaDance:eid_skirmishfemale_i5otj": ["AthenaCharacter:cid_a_024_athena_commando_f_skirmish_qw2bq"],
      "AthenaPickaxe:pickaxe_id_533_wombatmale_l7qpq": ["AthenaCharacter:cid_977_athena_commando_m_wombat_r7q8k"],
      "AthenaPickaxe:pickaxe_id_532_wombatfemale_cwe2d": ["AthenaCharacter:cid_976_athena_commando_f_wombat_0grtq"],
      "AthenaDance:eid_keplermale_oqs83": ["AthenaCharacter:cid_a_025_athena_commando_m_kepler_uen6v"],
      "AthenaPickaxe:pickaxe_id_542_typhoonfemale1h_ctevq": ["AthenaCharacter:cid_992_athena_commando_f_typhoon_lpfu6"],
      "AthenaDance:eid_historian_2tef8": ["AthenaPickaxe:pickaxe_id_508_historianmale_6bqsw"],
      "AthenaBackpack:bid_699_mainframemale_2w2m3": ["AthenaCharacter:cid_a_012_athena_commando_m_mainframe_v7q8r", "AthenaCharacter:cid_a_013_athena_commando_m_mainframe_b_70z5m", "AthenaCharacter:cid_a_014_athena_commando_m_mainframe_c_yvdol", "AthenaCharacter:cid_a_015_athena_commando_m_mainframe_d_s625d", "AthenaCharacter:cid_a_016_athena_commando_m_mainframe_e_kpzjl", "AthenaCharacter:cid_a_017_athena_commando_f_mainframe_cyl17", "AthenaCharacter:cid_a_018_athena_commando_f_mainframe_b_t6gy4", "AthenaCharacter:cid_a_019_athena_commando_f_mainframe_c_u5ri4", "AthenaCharacter:cid_a_020_athena_commando_f_mainframe_d_zhvem", "AthenaCharacter:cid_a_021_athena_commando_f_mainframe_e_l34e4"],
      "AthenaPickaxe:pickaxe_id_546_mainframemale_xw9s6": ["AthenaCharacter:cid_a_012_athena_commando_m_mainframe_v7q8r", "AthenaCharacter:cid_a_013_athena_commando_m_mainframe_b_70z5m", "AthenaCharacter:cid_a_014_athena_commando_m_mainframe_c_yvdol", "AthenaCharacter:cid_a_015_athena_commando_m_mainframe_d_s625d", "AthenaCharacter:cid_a_016_athena_commando_m_mainframe_e_kpzjl", "AthenaCharacter:cid_a_017_athena_commando_f_mainframe_cyl17", "AthenaCharacter:cid_a_018_athena_commando_f_mainframe_b_t6gy4", "AthenaCharacter:cid_a_019_athena_commando_f_mainframe_c_u5ri4", "AthenaCharacter:cid_a_020_athena_commando_f_mainframe_d_zhvem", "AthenaCharacter:cid_a_021_athena_commando_f_mainframe_e_l34e4"]
    },
    ownBackBlings: ["AthenaBackpack:bid_609_elasticcape", "AthenaBackpack:bid_610_elastichologram", "AthenaBackpack:bid_289_banner", "AthenaBackpack:bid_334_bannermale"] }
};

// Cosmetics whose names in the build's data are placeholders (Set_0n_*) or another's, by the asset the item's wiki page
// names: "<template type>|<name on the page>".
export const names = {
  // 16.30's Toon Meowscles music, "Toon-A Tunes" in its data.
  "AthenaMusicPack|Drop In": "AthenaMusicPack:musicpack_084_buffcatcomic_5jc9y",
  // 10.31's Fortnite X Batman.
  "AthenaCharacter|Catwoman Comic Book Outfit": "AthenaCharacter:cid_530_athena_commando_f_blackmonday_1bv6j",
  "AthenaPickaxe|Cat's Claws": "AthenaPickaxe:pickaxe_id_276_blackmondayfemale1h_1v4he",
  "AthenaGlider|Batglider": "AthenaGlider:glider_id_178_blackmondaymale_03m3e",
  "AthenaDance|Bat Signal": "AthenaDance:eid_blackmondaymale_e0vsb",
  "AthenaDance|Whipcrack": "AthenaDance:eid_blackmondayfemale_6ho4l",
  "AthenaMusicPack|Caped Crusader": "AthenaMusicPack:musicpack_030_blackmonday_x91zh",
  // 10.40's.
  "AthenaCharacter|The Paradigm": "AthenaCharacter:cid_547_athena_commando_f_meteorwoman",
  "AthenaCharacter|Stoneheart": "AthenaCharacter:cid_523_athena_commando_f_cupid",
  "AthenaPickaxe|Cupid's Dagger": "AthenaPickaxe:pickaxe_id_259_cupidfemale1h",
  "AthenaDance|Go Home!": "AthenaDance:eid_antivisitorprotest",
  "AthenaDance|Welcome!": "AthenaDance:eid_provisitorprotest",
  // 11.30's Banner Wave (EID_BannerFlagMarch), renamed EID_BannerFlagWave by 11.31: the history keeps 11.30's, already served
  // (19 December), so 11.31's shop skips it that day.
  "AthenaDance|Banner Wave": "AthenaDance:eid_bannerflagmarch",
  // 11.00's.
  "AthenaCharacter|Zero": "AthenaCharacter:cid_573_athena_commando_m_haunt",
  "AthenaBackpack|Black Hole": "AthenaBackpack:bid_373_hauntlensflare",
  "AthenaItemWrap|Zero Point": "AthenaItemWrap:wrap_154_haunt",
  "AthenaItemWrap|Dark Angular Shift": "AthenaItemWrap:wrap_127_fragmentedglow",
  "AthenaCharacter|Shadow Ark": "AthenaCharacter:cid_510_athena_commando_f_angeleclipse",
  "AthenaBackpack|Shadow Ark Wings": "AthenaBackpack:bid_341_angeleclipse",
  "AthenaPickaxe|Shadow Strikers": "AthenaPickaxe:pickaxe_id_260_angeleclipse1h",
  "AthenaItemWrap|Shadow Angular Shift": "AthenaItemWrap:wrap_128_fragmentedgloweclipse",
  "AthenaCharacter|Molten Omen": "AthenaCharacter:cid_517_athena_commando_m_darkeaglefire",
  "AthenaBackpack|Molten Battle Shroud": "AthenaBackpack:bid_347_darkeaglefire",
  "AthenaPickaxe|Molten Strikers": "AthenaPickaxe:pickaxe_id_261_darkeaglefire1h",
  "AthenaItemWrap|Molten Angular Shift": "AthenaItemWrap:wrap_129_fragmentedglowfire",
  "AthenaCharacter|Dark Power Chord": "AthenaCharacter:cid_574_athena_commando_f_cuberockerpunk",
  "AthenaBackpack|Dark Six String": "AthenaBackpack:bid_374_cuberockerpunk_female",
  "AthenaPickaxe|Dark Strikers": "AthenaPickaxe:pickaxe_id_258_rockerpunkcube1h",
  "AthenaCharacter|Wavebreaker": "AthenaCharacter:cid_575_athena_commando_f_bulletblue",
  "AthenaBackpack|Dry Bag": "AthenaBackpack:bid_375_bulletbluefemale",
  "AthenaPickaxe|Swell Striker": "AthenaPickaxe:pickaxe_id_281_bulletbluefemale",
  // 11.11's, Set_01_AA in its data.
  "AthenaCharacter|Imperial Stormtrooper": "AthenaCharacter:cid_613_athena_commando_m_columbus_7y4qe",
  // The Stranger Things set's wrap (Cosmetics.Set.WeirdObjects), sold with Chief Hopper and Demogorgon: Vines on the pages, Tendrils in
  // every build's data.
  "AthenaItemWrap|Vines": "AthenaItemWrap:wrap_095_weirdobjects",
  // 16.00's (CL-15685441): Grave Feather is Dread Knight in its data, and three older ones have other names on the pages (each page's own asset).
  "AthenaCharacter|Grave Feather": "AthenaCharacter:cid_a_043_athena_commando_m_darkminion",
  "AthenaDance|Amazing Cube": "AthenaDance:eid_puzzlebox",
  "AthenaPetCarrier|Empress": "AthenaBackpack:petcarrier_009_cat",
  "AthenaCharacter|Lil' Whip": "AthenaCharacter:cid_344_athena_commando_m_icecream",
  // 16.10's (CL-15913292) data calls the pages' Survivorsault Scorpion Flip.
  "AthenaDance|Survivorsault": "AthenaDance:eid_survivorsault_nj7wc"
};

// Tiles that sell more than one cosmetic, listed under their outfit: "<type on the page>|<name>", or "*|<name>" whatever
// the page calls its type. What comes with it is src/store/itemshop.js's (bundledBackBlings, shopBundles).
export const bundles = {
  // 11.01's Dead Ball outfits with their back blings.
  "2 ITEM BUNDLE|Sinister Striker": "AthenaCharacter:cid_589_athena_commando_m_soccerzombiea",
  "2 ITEM BUNDLE|Midfield Monstrosity": "AthenaCharacter:cid_590_athena_commando_m_soccerzombieb",
  "2 ITEM BUNDLE|Burial Threat": "AthenaCharacter:cid_591_athena_commando_m_soccerzombiec",
  "2 ITEM BUNDLE|Soulless Sweeper": "AthenaCharacter:cid_592_athena_commando_m_soccerzombied",
  "2 ITEM BUNDLE|Decaying Dribbler": "AthenaCharacter:cid_593_athena_commando_f_soccerzombiea",
  "2 ITEM BUNDLE|Putrid Playmaker": "AthenaCharacter:cid_594_athena_commando_f_soccerzombieb",
  "2 ITEM BUNDLE|Fatal Finisher": "AthenaCharacter:cid_595_athena_commando_f_soccerzombiec",
  "2 ITEM BUNDLE|Crypt Crosser": "AthenaCharacter:cid_596_athena_commando_f_soccerzombied",
  // 11.10's, which its days list more than once; it is one offer.
  "*|Cryptic Curse Bundle": "AthenaCharacter:cid_599_athena_commando_m_phantom"
};

// The pages' types (and their typos) as template types.
// Prices of items the list pages (28 January 2020 on) give none of and whose rarity's usual price isn't theirs, from the news of the
// day: 13.20's Captain America (2,000 V-Bucks), his Grand Salute (300) and Black Manta's Manta Blades (800).
export const prices = {
  "AthenaCharacter:cid_807_athena_commando_m_candyapple_b1u7x": 2000,
  "AthenaDance:eid_fireworks_wkx2w": 300,
  "AthenaPickaxe:pickaxe_id_427_seaweed1h_cz9ha": 800,
  // Aloy's (their wiki pages).
  "AthenaPickaxe:pickaxe_id_581_alchemy_hkas0": 800,
  "AthenaDance:eid_alchemy_bzws8": 300,
  "AthenaItemWrap:wrap_348_alchemy_fya4i": 500,
  // 16.30's Toon Meowscles, Gia and Batman Zero's axe (their wiki pages).
  "AthenaCharacter:cid_a_072_athena_commando_m_buffcatcomic_xg5xc": 1400,
  "AthenaCharacter:cid_a_076_athena_commando_f_dinocollector": 1600,
  "AthenaPickaxe:pickaxe_id_589_cavernmale_9u0a8": 800,
  // 16.40's Beast Boy, Catwoman Zero and Orelia (progameguides.com and the news of the day).
  "AthenaCharacter:cid_a_092_athena_commando_m_broccoli_pr297": 1800,
  "AthenaPickaxe:pickaxe_id_597_broccolimale_gmz6w": 800,
  "AthenaPickaxe:pickaxe_id_599_cavernfemale": 800,
  "AthenaCharacter:cid_a_057_athena_commando_f_thegoldenskeleton": 1500
};
// Items the pages list beside the outfit they came with, not sold on their own: Captain America's shield, his pickaxe too.
export const comesWith = {
  "AthenaPickaxe:pickaxe_id_420_candyapplesour_jxbza": "AthenaCharacter:cid_807_athena_commando_m_candyapple_b1u7x"
};

export const types = {
  Outfit: "AthenaCharacter", "Harvesting Tool": "AthenaPickaxe", Pickaxe: "AthenaPickaxe", "Haversting Tool": "AthenaPickaxe",
  "Back Bling": "AthenaBackpack", "Back Blin": "AthenaBackpack", Backbling: "AthenaBackpack", Glider: "AthenaGlider",
  Emote: "AthenaDance", Wrap: "AthenaItemWrap", Contrail: "AthenaSkyDiveContrail", Music: "AthenaMusicPack",
  "Lobby Music": "AthenaMusicPack", Spray: "AthenaSpray", Emoticon: "AthenaEmoji", "Loading Screen": "AthenaLoadingScreen",
  Pet: "AthenaPetCarrier", Toy: "AthenaToy", Banner: "AthenaBanner"
};

// Sections of a page that sell for V-Bucks. The unnamed one is the featured items under the Star Wars Shop's. Special
// sections' items go after the featured ones: the store has two storefronts. make reports a section in none of these lists.
export const featuredSections = ["Featured Items", "Featured", "Weekly Items", "Star Wars Shop", "Star Wars", "Special Offers", "Love & War", "",
  // Season 6's pages (16.00 on) name each row of the day, as the shop did.
  "Lucky Offers", "Squatingdog's Locker", "Hunters", "Master Chief", "Street Fighter", "Kratos", "Future War", "John Wick", "Pulga's Locker",
  "Spring Breakout", "Vaulted a Year or More", "Banner Brigade", "Customize Your Hero!", "Hero Gear", "Leleo's Locker", "Brie Larson's Locker",
  "Horizon Zero Dawn", "Fishy Offers", "Major Lazer", "Turn The Music Up!", "In Space...", "Justin Jefferson's Locker Bundle", "Golden Week",
  "Hamuppi's Locker Bundle", "Red Vs Blue", "BanderitaX's Locker", "Shadow Strike", "DC", "Rep Your Club", "Reverse2K's Locker", "Survivors In Arms",
  "In The Paint", "Tron: Legacy", "Trae Young's Locker", "Donovan Mitchell's Locker", "Typical Gamer's Locker", "Marshmello", "Goalbound"];
export const dailySections = ["Daily Items", "Daily"];

// Real money, a vote, the Crew (store/crewsets.js) and the Battle Pass's own offers (store/seasonshop.js).
export const unsoldSections = ["Battle Pass", "Limited Time Offers", "Limited Time Offer", "Community Choice", "Fortnite Crew"];

// Callouts the store's tiles have a banner for.
export const banners = { "Pick your Style!": "PickYourStyle", "Collect the Set!": "CollectTheSet", "It's Back!": "Back" };
