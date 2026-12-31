import crypto from "node:crypto";
import { currentBuild, inBuild } from "../builds/context.js";
import { bookData } from "../collectionbook/pages.js";
import { onSeason11Replay } from "../events/hollyjollyransom.js";
import { bannerIds, bannerTemplateId } from "../gamedata/banners.js";
import { isReleased } from "../gamedata/heroreleases.js";
import { getCardPack, itemIds } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { ventureXpOfPack } from "../profiles/ventures.js";
import { halloweenPool, hasItem, isKnownKind, namedSchematics, pool, rarities, stormZonePool, vindertechSchematics } from "./pools.js";

// What a card pack holds. Epic decided pack contents on its servers and no loot table for them ships with the client,
// so these rules are Core's design (chosen by the user), built from what the game data says about each pack: its loot
// tier group name ("CardPack_Generic_Worker_VR", "ZCP_HeroXP"), its description ("One random survivor.",
// "Choose one of two random heroes.") and its rarity.

const pick = (list) => list[crypto.randomInt(list.length)];

function weighted(table) {
  let roll = Math.random() * table.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of table) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return table[table.length - 1][0];
}

function one(kind, sub, rarity) {
  const choices = pool(kind, sub, rarity);
  return choices.length ? [{ templateId: pick(choices), quantity: 1 }] : [];
}

// Upgrade, mini and founders llamas: a few random items, rarer the better the llama.
// Founder's Coins (AccountResource:eventcurrency_founders): "Can be traded for special llamas ... Found by completing
// quests and in other llamas." The quests are the daily quests (their Rewards hold 20 each); no shipped loot table names
// the coins, so which llamas held them and how many is Core's (🟡): every llama but the founders event llamas the coins
// buy (the Founder's Llama and the Launch Event Llama, CardPack_Event_2017_Founders) holds `coins` of them on top of its
// items, more the better the llama (a store llama that turns silver or gold holds that llama's).
const foundersCoins = "AccountResource:eventcurrency_founders";
const mixedKinds = [["ranged", 25], ["melee", 15], ["trap", 15], ["worker", 25], ["manager", 5], ["hero", 10], ["defender", 5]];
const llamas = {
  cardpack_basic: { count: 2, rarity: [["c", 50], ["uc", 45], ["r", 5]], coins: 5, gold: 25 },
  cardpack_basic_silver: { count: 3, rarity: [["uc", 60], ["r", 35], ["vr", 5]], coins: 10, gold: 50 },
  cardpack_bronze: { count: 4, rarity: [["uc", 50], ["r", 35], ["vr", 12], ["sr", 3]], coins: 10 },
  cardpack_silver: { count: 5, rarity: [["uc", 20], ["r", 50], ["vr", 25], ["sr", 5]], coins: 15 },
  cardpack_gold: { count: 6, rarity: [["r", 40], ["vr", 45], ["sr", 15]], coins: 20 },
  cardpack_event_2017_founders: { count: 6, rarity: [["r", 55], ["vr", 35], ["sr", 10]], coins: 0 }
};

// Gold (AccountResource:EventCurrency_Scaling, the Event Store's currency) in the Mini Reward Llama (Core-Backend #289):
// from 4.0, where Seasonal Gold became Gold ("Gold no longer resets each season"), a Mini Llama holds Gold on top of its
// items, 25 and a silver one 50 (🟡 Core's amounts: Epic's loot tables held them). Builds before 4.0 are unchanged.
const gold = "AccountResource:eventcurrency_scaling";
const goldBuild = 4039451;
const llamaGold = (amount) => amount > 0 && Number(currentBuild()) >= goldBuild && hasItem(gold) ? [{ templateId: gold, quantity: amount }] : [];

// The llamas of one kind (CardPack_Bronze_Personnel "People Llama", _Weapons, _Melee, _Ranged, _Traps, their silver and gold ones, and
// the _Reward ones two quests give), by their descriptions: "a people delivery llama", "filled entirely with melee weapons". How many:
// the description's "Contains at least 6 people", else as the plain llama.
const llamaKinds = {
  personnel: [["worker", 60], ["manager", 15], ["hero", 15], ["defender", 10]],
  weapons: [["ranged", 60], ["melee", 40]],
  melee: [["melee", 1]],
  ranged: [["ranged", 1]],
  traps: [["trap", 1]]
};
function llamaOfKind(plain, name, description) {
  const kinds = llamaKinds[/^cardpack_(?:bronze|silver|gold)_([a-z]+)(?:_reward)?$/.exec(name)?.[1]];
  if (!kinds) return llama(plain);
  return llama({ ...plain, kinds, count: Math.max(plain.count, Number(/at least (\d+)/i.exec(description ?? "")?.[1]) || 0) });
}

function llama({ count, rarity, coins, kinds = mixedKinds, gold: goldAmount = 0 }) {
  const contents = [];
  for (let attempt = 0; contents.length < count && attempt < count * 4; attempt++) contents.push(...one(weighted(kinds), null, weighted(rarity)));
  if (coins > 0 && hasItem(foundersCoins)) contents.push({ templateId: foundersCoins, quantity: coins });
  contents.push(...llamaGold(goldAmount));
  return contents;
}

// Zone reward packs (ZCP_*): resources that grow with the mission's difficulty, given by the pack's tier or level.
const levels = { minimal: 1, verylow: 1, low: 2, medium: 3, high: 4, veryhigh: 5 };
const xpByLevel = [0, 100, 200, 400, 700, 1000, 1400];
const ingredientsByLevel = [0, 2, 4, 6, 9, 12, 15];

// A level word (zcp_reagent_c_t02_high: the t02 is the reagent's own tier) wins over a tier, then the outpost theater.
function zoneLevel(templateId, info) {
  const tokens = templateId.split(":")[1].toLowerCase().split("_");
  const level = tokens.find((token) => token in levels);
  if (level) return levels[level];
  const tier = tokens.find((token) => /^t\d\d$/.test(token));
  if (tier) return Math.min(Number(tier.slice(1)), 6) || 1;
  const theater = tokens.find((token) => /^theater\d$/.test(token));
  if (theater) return Number(theater.slice(-1)) + 1;
  return Math.max(1, Math.min(info.lootTier || 1, 6));
}

function zoneReward(group, templateId, info) {
  const level = zoneLevel(templateId, info);
  const resource = (id, quantity) => (hasItem(id) ? [{ templateId: id, quantity }] : []);
  const xp = { zcp_heroxp: "AccountResource:heroxp", zcp_survivorxp: "AccountResource:personnelxp", zcp_schematicxp: "AccountResource:schematicxp" };
  const family = Object.keys(xp).find((name) => group.startsWith(name));
  if (family) return resource(xp[family], xpByLevel[level]);

  let match = group.match(/^zcp_reagent_c_(t\d\d)/);
  if (match) return resource(`AccountResource:reagent_c_${match[1]}`, Math.max(1, Math.ceil(level / 2)));
  match = group.match(/^zcp_(ore|crystal)_([a-z]+)/);
  if (match) return resource(`Ingredient:ingredient_${match[1]}_${match[2]}`, ingredientsByLevel[level]);
  if (group.startsWith("zcp_improvised")) return resource("Ingredient:ingredient_rare_powercell", Math.max(1, Math.ceil(level / 2)));
  if (group.startsWith("zcp_voucher_basicpack") || group.startsWith("zcp_voucher_tutorialpack")) return resource("AccountResource:voucher_basicpack", 1);
  // 4.2's perk resource packs (Core-Backend #272): "RE-PERK!" (ZCP_Reagent_Alteration_Generic_VeryLow to _VeryHigh,
  // AccountResource:Reagent_Alteration_Generic) by its level word, and "Uncommon PERK-UP!" to "Legendary PERK-UP!"
  // (ZCP_Reagent_Alteration_Upgrade_UC to _SR, AccountResource:Reagent_Alteration_Upgrade_<rarity>, no level). 🟡 Epic
  // rolled the amounts on its servers: Core's 5 to 30 RE-PERK! (a perk's second tier costs 45 with 100 Uncommon PERK-UP!)
  // and 10 PERK-UP!, times the mission's loot level as its other packs.
  if (group === "zcp_reagent_alteration_generic") return resource("AccountResource:reagent_alteration_generic", [0, 5, 10, 15, 20, 30][level]);
  match = group.match(/^zcp_reagent_alteration_upgrade_(uc|r|vr|sr)$/);
  if (match) return resource(`AccountResource:reagent_alteration_upgrade_${match[1]}`, 10);
  // "10 V-bucks", "50 V-bucks": the amount is in the pack's id (zcp_mtx_10, zcp_mtx_boost50).
  match = templateId.toLowerCase().match(/^cardpack:zcp_mtx_(?:boost)?(\d+)$/);
  if (match) return resource("Currency:mtxgiveaway", Number(match[1]));
  if (group === "zcp_rescued") return resource("AccountResource:peopleresource", rescuedPeople(info));
  if (group === "zcp_neighborhoodcurrency_noscale") return resource("Token:neighborhoodcurrency", 10);
  if (group === "zcp_snowballs_noscale") return resource("AccountResource:eventcurrency_snowballs", 10);
  // "Seasonal Gold" (ZCP_EventScaling_T01-T20, every mission's while the Event Store is open, world/theaters.js): Seasonal
  // Gold (AccountResource:EventCurrency_Scaling), 5 a tier (🟡 Core's: Epic rolled it on its servers), so 5 for a T01
  // mission's pack and 100 for a T20's, times the mission's loot level as its other packs.
  // 9.30's data on names the zone in the group (ZCP_WarGame_T01-T04) and no longer in the loot tier.
  match = group.match(/^zcp_wargame(?:_t0([1-4]))?$/);
  if (match) return wargamesReward(Number(match[1] ?? info.lootTier) || 1, resource);
  // "Endurance Rewards" (ZCP_Endurance_T01-T04, events/endurance.js), tagged MissionReward.CardPack.ContainsGold: 🟡 Core's,
  // the zone's Wargames Rewards and 10 Seasonal Gold a zone.
  match = group.match(/^zcp_endurance_t0([1-4])$/);
  if (match) return [...wargamesReward(Number(match[1]), resource), ...resource("AccountResource:eventcurrency_scaling", 10 * Number(match[1]))];
  if (group === "zcp_eventscaling") return resource("AccountResource:eventcurrency_scaling", 5 * Math.max(info.lootTier || 1, 1));
  match = group.match(/^zcp_tutorial_(hero|melee|ranged|trap)$/);
  if (match) return one(match[1], null, "uc");
  const expedition = expeditionReward(group, templateId, resource);
  if (expedition) return expedition;
  match = group.match(/^zcp_rareexpedition_(heroes|weapons|managers|traps)/);
  if (match) return one({ heroes: "hero", weapons: "ranged", managers: "manager", traps: "trap" }[match[1]], null, info.rarityCode);
  // "Survival Rewards" (ZCP_Survival_T01-T03, a Survive the Storm mission's: world/survival.js), "Storm Coins and rare
  // items based on how long you survive!" How long a team survived is the gameserver's to know and no item is Storm
  // Coins, so this is Core's (🟡): hero, survivor and schematic XP at twice the pack's tier as a level, and one rare,
  // epic or legendary schematic by tier.
  if (group === "zcp_survival") {
    const tier = Math.min(Math.max(zoneLevel(templateId, info), 1), 3);
    return [...Object.values(xp).flatMap((id) => resource(id, xpByLevel[tier * 2])), ...one("schematic", null, ["r", "vr", "sr"][tier - 1])];
  }
  // "Frostnite Rewards" (ZCP_Endless_T01-T08, a Frostnite mission's: world/frostnite.js), "Event Tickets, Gold, and an
  // assortment of Rare items, based on how long you survive!" How long the team survived comes with the wave badges
  // (events/frostnite2018.js: their Snowflake Tickets, profiles/badges.js); the pack is the zone's, by its tier (1 at 15
  // power to 7 at 100, 8 at 7.20's 128). Its contents are Core's (🟡: Epic's servers rolled them): 50 Snowflake Tickets
  // and 50 Gold a tier, hero, survivor and schematic XP as a zone reward pack of the tier's level (capped at 6), and one
  // schematic, Rare to tier 3, Epic to tier 5, Legendary above.
  if (group === "zcp_endless") {
    const tier = Math.min(Math.max(Number(/_t(\d\d)$/.exec(templateId.toLowerCase())?.[1] ?? info.lootTier ?? 1) || 1, 1), 8);
    return [...resource("AccountResource:eventcurrency_snowballs", 50 * tier), ...resource("AccountResource:eventcurrency_scaling", 50 * tier),
      ...Object.values(xp).flatMap((id) => resource(id, xpByLevel[Math.min(tier, 6)])), ...one("schematic", null, tier <= 3 ? "r" : tier <= 5 ? "vr" : "sr")];
  }
  // "Hit the Road Rewards" (ZCP_Mayday_T01-T08, a Hit the Road mission's: world/hittheroad.js), "XP, Event Tickets, Gold,
  // and an assortment of Rare items, based on how far you get!" How far the road trip got comes with the objectives' badges
  // (events/hittheroad.js: their Hit the Road Tickets, profiles/badges.js); the pack is the zone's, by its tier (1 at 15
  // power to 8 at 140). Its contents are Core's (🟡: Epic's servers rolled them), Frostnite's for Hit the Road Tickets: 50
  // tickets and 50 Gold a tier, hero, survivor and schematic XP as a zone reward pack of the tier's level (capped at 6),
  // and one schematic, Rare to tier 3, Epic to tier 5, Legendary above.
  // 11.20's "Dungeon Rewards" (ZCP_Starlight_T01-T08 and ZCP_StarlightPL1_T01, a dungeon's: world/dungeons.js), "XP, Event Tickets, Gold,
  // and an assortment of Rare items, based on how deep you go!": as Hit the Road's with Candy, how deep being the badges'
  // (events/dungeons.js), the one below 15 power half the first tier's (🟡 Core's, the group isn't in the data).
  if (group === "zcp_starlight" || group === "zcp_starlightpl1") {
    const tier = group === "zcp_starlightpl1" ? 0.5 : Math.min(Math.max(Number(/_t(\d\d)$/.exec(templateId.toLowerCase())?.[1] ?? info.lootTier ?? 1) || 1, 1), 8);
    return [...resource("AccountResource:eventcurrency_candy", 50 * tier), ...resource("AccountResource:eventcurrency_scaling", 50 * tier),
      ...Object.values(xp).flatMap((id) => resource(id, xpByLevel[Math.max(Math.min(tier, 6) | 0, 1)])), ...one("schematic", null, tier <= 3 ? "r" : tier <= 5 ? "vr" : "sr")];
  }
  // The coins of a dungeon (ZCP_Starlight_Coins1_T01 to 25, "Gold"): the badges that give them are named "12 Gold" to "300 Gold".
  match = group.match(/^zcp_starlight_coins(\d+)_t01$/);
  if (match) return resource("AccountResource:eventcurrency_scaling", 12 * Number(match[1]));
  // 13.30's "Seasonal XP" (ZCP_PhoenixXP_T01 to T25, a Venture mission's: world/ventures.js).
  if (group === "zcp_phoenixxp") return resource("AccountResource:phoenixxp", ventureXpOfPack(Number(/_t(\d\d)$/.exec(templateId.toLowerCase())?.[1] ?? 1)));
  if (group === "zcp_mayday") {
    const tier = Math.min(Math.max(Number(/_t(\d\d)$/.exec(templateId.toLowerCase())?.[1] ?? info.lootTier ?? 1) || 1, 1), 8);
    return [...resource("AccountResource:eventcurrency_roadtrip", 50 * tier), ...resource("AccountResource:eventcurrency_scaling", 50 * tier),
      ...Object.values(xp).flatMap((id) => resource(id, xpByLevel[Math.min(tier, 6)])), ...one("schematic", null, tier <= 3 ? "r" : tier <= 5 ? "vr" : "sr")];
  }
  return [];
}

// The other events' banner packs ("Storm Event Banner", "Frostnite Event Banner"..., each in one quest's rewards), each by its
// group's name: the BannerIcons row of the same name, in every build's banner table that has the pack.
const bannerPackRows = [
  [/^cardpack_stormzone_banners_([a-z]+)$/, (zone) => `SurvivalBanner${zone}Complete`],
  [/^cardpack_winter_banner_([a-z]+)$/, (difficulty) => `SurvivalBannerHoliday${difficulty}`],
  [/^cardpack_storm2018_banner_([a-z]+)$/, (difficulty) => `SurvivalBannerStorm2018${difficulty}`],
  [/^cardpack_horde_banner_2018_([a-z]+)$/, (zone) => `HordeBanner2018${zone}`],
  [/^cardpack_winter2018_banner_([a-z0-9]+)$/, (name) => `Winter2018${name === "wave30endgame" ? "Wave30Complete" : name}`],
  [/^cardpack_achievement_banner_([a-z]+)$/, (name) => `Achievement${name}`]
];
function eventBannerOf(group) {
  for (const [pattern, rowOf] of bannerPackRows) {
    const match = pattern.exec(group);
    const banner = match && bannerTemplateId(`HomebaseBannerIcon:${rowOf(match[1])}`);
    if (banner) return [{ templateId: banner, quantity: 1 }];
  }
  return [];
}

// 9.00's Wargames (events/wargames.js, PongooDev/CoreV2#655). "Wargames Banner" (CardPack_Wargames_Banner_<Sim>, group
// CardPack_Wargames_Banner_<Sim>, "An exclusive homebase banner!"), each simulation quest's ("a unique banner reward"):
// BannerIcons' Wargames<Sim> row (WargamesTornado ... in 9.00's banner table).
function wargamesBannerOf(simulation) {
  const banner = bannerTemplateId(`HomebaseBannerIcon:Wargames${simulation}`);
  return banner ? [{ templateId: banner, quantity: 1 }] : [];
}

// "Wargames Rewards" (ZCP_IronCity_T01-T04, group ZCP_WarGame, loot tier 1 to 4), a simulation's (events/wargames.js), by
// their descriptions: Stonewood's "Hero XP might be inside", Plankerton's "Schematic XP and Evolution Materials",
// Canny Valley's "Survivor XP and RE-PERK!", Twine Peaks' "PERK-UP!". Epic rolled them on its servers; the amounts are
// Core's (🟡): the XP of a zone reward pack one level above the zone, 2 of the zone's evolution material, 15 RE-PERK!,
// and 10 Epic and 5 Legendary PERK-UP!.
function wargamesReward(tier, resource) {
  const zone = Math.min(Math.max(tier, 1), 4);
  const xp = xpByLevel[zone + 1];
  if (zone === 1) return resource("AccountResource:heroxp", xp);
  if (zone === 2) return [...resource("AccountResource:schematicxp", xp), ...resource("AccountResource:reagent_c_t02", 2)];
  if (zone === 3) return [...resource("AccountResource:personnelxp", xp), ...resource("AccountResource:reagent_alteration_generic", 15)];
  return [...resource("AccountResource:reagent_alteration_upgrade_vr", 10), ...resource("AccountResource:reagent_alteration_upgrade_sr", 5)];
}

// Item caches (4.0, CoreV2 #290): the card packs a Save the World item cache opens into (UFortItemCacheItemDefinition
// CardPackReward), granted by EndPrimaryMission for the caches a player picked up (profiles/itemcaches.js).
// CacheRoll_Schematics_R/VR/SR (Rare, Epic and Legendary Schematic Cache) hold one schematic of their rarity.
// CacheRoll_Materials (CardPack_Cache_Materials_T01-T04, "Evolution Materials Cache", "A cache stuffed with Upgrade and
// Evolution resources!") is rolled on Epic's servers and its table doesn't ship, so its contents are Core's (🟡): the
// pack's tier of evolution material (Pure Drop of Rain at T01 to Storm Shard at T04, reagent_c_t01-t04), 2 of them, and
// hero, survivor and schematic XP as a zone reward pack of that level gives.
export const cacheMaterialsCount = 2;
// 6.21's (CL-4526925) Perk Caches, CacheRoll_PerkMaterials (CardPack_Cache_Perk_UC, _R, _VR and _SR, "A cache full of
// RE-PERK and PERK-UP!"; Update v6.21: "New Cache type that can drop both RE-Perk and Perk-UP ... can drop from Mini-bosses
// and treasure chests"), rolled on Epic's servers too, so Core's (🟡): RE-PERK! as a zone reward pack of the cache's
// rarity gives (Uncommon low, Rare medium, Epic high, Legendary very high: 10, 15, 20, 30) and one PERK-UP! pack of its
// rarity (10).
export const perkCacheRePerk = { uc: 10, r: 15, vr: 20, sr: 30 };
export const perkCachePerkUp = 10;

const stormKingWeapons = ["assault", "pistol", "explosive", "edged_sword", "blunt_hammer"].map((name) => `Schematic:sid_${name}_stormking_sr_ore_t01`);

function itemCache(group, templateId) {
  const resource = (id, quantity) => (hasItem(id) ? [{ templateId: id, quantity }] : []);
  // 11.20's Mythic Cache (CacheRoll_Schematic_StormKing_UR, the Storm King Cache's: events/mythicstormking.js), "the ultimate power of
  // the Storm King!": one of his five weapons (🟡 each as likely).
  if (group === "cacheroll_schematic_stormking_ur") return pickOne(stormKingWeapons.filter(hasItem));
  const schematics = /^cacheroll_schematics_(r|vr|sr)$/.exec(group);
  if (schematics) return one("schematic", null, schematics[1]);
  const perks = group === "cacheroll_perkmaterials" && /_(uc|r|vr|sr)$/.exec(templateId.toLowerCase());
  if (perks) {
    return [...resource("AccountResource:reagent_alteration_generic", perkCacheRePerk[perks[1]]),
      ...resource(`AccountResource:reagent_alteration_upgrade_${perks[1]}`, perkCachePerkUp)];
  }
  // 13.20's Gold Cache (CacheRoll_MinibossGold, "A hoard of gold for defeating a miniboss!"): Gold, 50 (🟡 Core's: Epic's servers rolled it).
  if (group === "cacheroll_minibossgold") return resource(gold, 50);
  if (group !== "cacheroll_materials") return [];
  const tier = Math.min(Math.max(Number(/_t0?(\d+)$/.exec(templateId.toLowerCase())?.[1] ?? 1), 1), 4);
  return [
    ...resource(`AccountResource:reagent_c_t0${tier}`, cacheMaterialsCount),
    ...["heroxp", "personnelxp", "schematicxp"].flatMap((xp) => resource(`AccountResource:${xp}`, xpByLevel[tier]))
  ];
}

// "Rescued Survivor" (ZCP_Rescued[_Tnn], the survivor badges' BadgeCardPackReward, tier = the zone's loot level): People,
// "Survivors who have decided to join your Homebase", the cost of transforms and expeditions. Core's amount (🟡, the
// group's contents are server data): the pack's tier + 1, so 1 untiered, 2 at T01, 21 at T20.
const rescuedPeople = (info) => (info.lootTier || 0) + 1;

// Expedition rewards (ExpeditionRecipes results), by their descriptions: supply caches are XP, rescued survivors are
// survivors, crafting supplies are ingredients, resource caches and the lumberyard and quarry runs are building
// materials. They grow with the run's length and tier.
const runSize = { short: 1, medium: 2, long: 3 };
const craftingIngredients = ["Ingredient:ingredient_duct_tape", "Ingredient:ingredient_nuts_bolts", "Ingredient:ingredient_planks",
  "Ingredient:ingredient_herbs", "Ingredient:ingredient_blastpowder", "Ingredient:ingredient_batteries"];
const materials = { wood: ["wood"], stone: ["stone"], metal: ["metal"], woodstone: ["wood", "stone"], all: ["wood", "stone", "metal"] };

function expeditionReward(group, templateId, resource) {
  let match = group.match(/^zcp_(?:air_|sea_)?supplyrun_(short|medium|long)_t0(\d)$/);
  if (match) {
    const amount = 100 * runSize[match[1]] * Number(match[2]);
    return ["heroxp", "personnelxp", "schematicxp"].flatMap((xp) => resource(`AccountResource:${xp}`, amount));
  }
  match = group.match(/^zcp_(?:air_|sea_)?survivorscouting_(short|medium|long)_t0(\d)$/);
  if (match) {
    const rarity = ["uc", "uc", "r", "vr", "sr"][Math.min(Number(match[2]), 5) - 1];
    return Array.from({ length: runSize[match[1]] }, () => one("worker", null, rarity)).flat();
  }
  // 2.4.2's "Recruits - Small" and "- Medium" ("Survivors rescued on an Expedition"), by id: the two packs' groups are swapped in the data.
  match = templateId.toLowerCase().match(/^cardpack:zcp_expedition_peoplerun_(short|medium|long)_t00$/);
  if (match) return Array.from({ length: runSize[match[1]] }, () => one("worker", null, "uc")).flat();
  // "Stack o' Traps" ("A set of traps acquired from an Expedition"): traps of the run's tier, three kinds of them (🟡 how many and how rare).
  match = group.match(/^zcp_traprun_(short|medium|long)_t0([1-4])$/);
  if (match) {
    const rarity = ["uc", "r", "vr", "sr"][Number(match[2]) - 1];
    const traps = itemIds().filter((id) => new RegExp(`^trap:tid_.*_${rarity}_t0${match[2]}$`, "i").test(id));
    return Array.from({ length: Math.min(3, traps.length) }, () => traps.splice(crypto.randomInt(traps.length), 1)[0]).flatMap((id) => resource(id, 5 * runSize[match[1]]));
  }
  match = group.match(/^zcp_craftingrun_(short|medium|long)_t0(\d)$/);
  if (match) {
    const amount = 2 * runSize[match[1]] * Number(match[2]);
    const pool = [...craftingIngredients];
    const picks = [0, 1, 2].map(() => pool.splice(crypto.randomInt(pool.length), 1)[0]);
    return [...picks, `Ingredient:ingredient_mechanical_parts_t0${Math.min(Number(match[2]), 6)}`].flatMap((id) => resource(id, amount));
  }
  match = group.match(/^zcp_resourcerun_(all|wood|stone|metal|woodstone)_(short|medium)$/);
  if (match) return materials[match[1]].flatMap((name) => resource(`WorldItem:${name}itemdata`, 50 * runSize[match[2]]));
  if (group === "zcp_choppingwood") return resource("WorldItem:wooditemdata", 30);
  if (group === "zcp_miningore") return resource("WorldItem:stoneitemdata", 30);
  return null;
}

// The founders packs name a class; their weapon is the class's upgradeable founders schematic (from the descriptions:
// shotgun, sword, pistol, assault rifle).
const foundersWeapon = { constructor: ["shotgun"], ninja: ["sword"], outlander: ["pistol"], soldier: ["assault"] };
const foundersHero = { constructor: "constructor", ninja: "ninja", outlander: "outlander", soldier: "commando" };

function founders(group) {
  let match = group.match(/^cardpack_founders_(constructor|ninja|outlander|soldier)_weapon_(vr|sr)$/);
  if (match) return pickOne(namedSchematics(foundersWeapon[match[1]], match[2], { founders: true }));
  match = group.match(/^cardpack_founders_(constructor|ninja|outlander|soldier)_bundle$/);
  if (match) {
    return [...one("hero", foundersHero[match[1]], "sr"), ...one("hero", foundersHero[match[1]], "sr"),
      ...pickOne(namedSchematics(foundersWeapon[match[1]], "sr", { founders: true }))];
  }
  if (group === "cardpack_founders_starterweapon_bundle") return starterWeapons.flatMap((words) => pickOne(namedSchematics(words, "r")));
  match = group.match(/^cardpack_founders_defender_(assault|pistol|melee|sniper|shotgun)_(vr|sr)$/);
  if (match) return one("defender", match[1], match[2]);
  match = group.match(/^cardpack_founders_banners_t(\d\d)$/);
  if (match) return foundersBanners(Number(match[1]));
  match = group.match(/^cardpack_founders_(.+)_(r|vr|sr)$/);
  if (match && !match[1].startsWith("banners")) return pickOne(namedSchematics(match[1].split("_"), match[2], { founders: true }));
  return [];
}

// "Founders Banners: Standard" (T01) to "Ultimate" (T05): the Founder icons of that tier (FounderTier<N>Banner<M>).
function foundersBanners(tier) {
  return bannerIds().filter((templateId) => templateId.startsWith(`HomebaseBannerIcon:FounderTier${tier}Banner`))
    .map((templateId) => ({ templateId, quantity: 1 }));
}

const pickOne = (choices) => (choices.length ? [{ templateId: pick(choices), quantity: 1 }] : []);

// The Fortnitemares Llama (CardPack_Event_2017_Halloween, 1.8): "Guarantees at least one Epic or better limited time
// Fortnitemares Survivor or Hero!" An Upgrade Llama's items and one Fortnitemares survivor or hero, Epic or (a quarter
// of the time) Legendary; the odds are Core's (🟡). The Monster 'Cosplayer' packs (CardPack_HalloweenWorker_<rarity>,
// groups CardPack_CB_Halloween_2017_Worker_<Rarity>: "A random Rare Monster 'Cosplayer'.") hold one such survivor.
const halloweenRarities = { uncommon: "uc", rare: "r", veryrare: "vr", superrare: "sr" };

function fortnitemaresLlama() {
  const rarity = weighted([["vr", 75], ["sr", 25]]);
  return [...llama(llamas.cardpack_bronze), ...pickOne(halloweenPool(weighted([["worker", 50], ["hero", 50]]), rarity))];
}

// The Mutant Storms' packs (1.9.1), by their loot tier groups:
// - the Vindertech Llama (CardPack_Event_Vindertech, group CardPack_Event_2017_Vindertech: "Guarantees at least one
//   Epic or better limited time Vindertech weapon!"), sold for Storm Tickets (store/catalog.js): an Upgrade Llama's
//   items and one Vindertech weapon schematic, Epic or (a quarter of the time) Legendary; the odds are Core's (🟡);
// - the Vindertech weapon packs (CardPack_Vindertech_<weapon>_<VR|SR>: "Vindertech Pulse Rifle Schematic", group
//   CardPack_Vindertech_Assault_Auto_VR) hold that weapon's schematic, SID_<weapon>_VT_<rarity>;
// - the choice packs (CardPack_Choice_Vindertech_VR/_SR, group CardPack_Choice_Event_Vindertech_<rarity>: "Choose one
//   of two random items.") offer two Vindertech weapons of the rarity (rollOptions).
function vindertechLlama() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(vindertechSchematics(weighted([["vr", 75], ["sr", 25]])))];
}

// The Storm Llama (CardPack_Event_FirstStorm, group CardPack_Event_2017_FirstStorm: "Guarantees at least one Epic or
// better limited time Hydraulic weapon or Hero!"), sold for Storm Tickets while 2.3's storms run (store/catalog.js):
// "Hydraulic Weapons and Storm Zone Heroes have returned, and are available in the Storm Llamas during this event", and
// "The Event Store also offers Legendary Constructor BASE Hype. The Event Storm Llama also has a chance of awarding this
// hero." An Upgrade Llama's items and one Hydraulic weapon schematic or Storm Zone hero (stormZonePool), Epic or (a
// quarter of the time) Legendary, half and half; the odds are Core's (🟡).
function stormLlama() {
  const rarity = weighted([["vr", 75], ["sr", 25]]);
  return [...llama(llamas.cardpack_bronze), ...pickOne(stormZonePool(weighted([["schematic", 50], ["hero", 50]]), rarity))];
}

// The Scavenger Choice Llama (CardPack_Event_Scavenger, group CardPack_Event_2017_Scavenger: "Guarantees at least one Epic or better
// limited time Scavenger weapon or Hero!"), sold for Scavenger Tickets during 1.7.2's Horde Bash (events/hordebash.js). It gives a choice
// between new Scavenger weapons or heroes (1.7's notes): an Upgrade Llama's items and one of the event's own choice packs, of two
// weapons (CardPack_Choice_Scavenger_<rarity>) or two heroes (CardPack_Choice_Hero_Scavenger_<rarity>), Epic or (a quarter of the
// time) Legendary, half and half; the odds are Core's (🟡), as the Storm Llama's.
function scavengerLlama() {
  const rarity = weighted([["vr", 75], ["sr", 25]]);
  const pack = `CardPack:cardpack_choice_${weighted([["", 50], ["hero_", 50]])}scavenger_${rarity}`;
  return [...llama(llamas.cardpack_bronze), ...[pack].filter(hasItem).map((templateId) => ({ templateId, quantity: 1 }))];
}
// The options of those choice packs: the nine Scavenger weapons, or the four Scavenger heroes 1.7's notes name (Raider Headhunter, Machinist
// Harper, Energy Thief Mari, Gunblazer Southie).
const scavengerHeroes = ["commando", "constructor", "ninja", "outlander"];
function scavengerChoices(group) {
  const [, hero, rarity] = /^cardpack_choice_(hero|event)_scavenger_(vr|sr)$/.exec(group) ?? [];
  if (!rarity) return [];
  return hero === "hero" ? scavengerHeroes.map((kind) => `Hero:hid_${kind}_011_${rarity}_t01`).filter(hasItem)
    : itemIds().filter((templateId) => /^schematic:sid_[a-z_]*scavenger_[a-z_]*t01$/i.test(templateId) && hasRarity(templateId, rarity) && !/_crystal_/i.test(templateId));
}

function vindertechPack(group) {
  const match = group.match(/^cardpack_vindertech_([a-z_]+)_(vr|sr)$/);
  return match ? pickOne(vindertechSchematics(match[2], match[1].split("_"))) : undefined;
}

const vindertechChoice = (group) => /^cardpack_choice_event_vindertech_(vr|sr)$/.exec(group)?.[1];

// The Winter Llama (CardPack_Event_2018_Winter, 7.10: "Guarantees at least one Epic or better limited time Medieval weapon
// or Holiday Hero!"), sold for Snowflake Tickets while Frostnite runs (store/catalog.js, events/frostnite2018.js). Update
// v7.10 names what it holds: "Jolly Headhunter Soldier available in the Winter Llama", "Sgt. Winter Soldier available in
// the Winter Llama" (HID_Commando_023 and _024) and "Added the Medieval weapons set, available in Winter Llamas: Hemlock
// Assault Rifle, Basilisk Pistol, Stalwart Squire Shotgun, Wicked Wind Axe" (SID_Assault_Medieval_SMG, _Pistol_Medieval,
// _Shotgun_Medieval, _Edged_Axe_Medieval). An Upgrade Llama's items and one of those six, Epic or (a quarter of the time)
// Legendary; the odds are Core's (🟡), as the Storm Llama's.
const winterLlama2018Items = (rarity) => [`Schematic:sid_assault_medieval_smg_${rarity}_ore_t01`, `Schematic:sid_pistol_medieval_${rarity}_ore_t01`,
  `Schematic:sid_shotgun_medieval_${rarity}_ore_t01`, `Schematic:sid_edged_axe_medieval_${rarity}_ore_t01`, `Hero:hid_commando_023_${rarity}_t01`,
  `Hero:hid_commando_024_${rarity}_t01`].filter(hasItem);
function winterLlama2018() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(winterLlama2018Items(weighted([["vr", 75], ["sr", 25]])))];
}

// The Pirate Llama (CardPack_Event_2019_Pirate, 8.20), sold for Spring Tickets during Yarrr! (store/catalog.js). Update
// v8.20: "May contain Pirate Heroes, Steampunk Weapon schematics, and Broadside Trap schematics", the four Pirate Heroes
// "obtained in the Pirate Llama" (Crossbones Barret, Buccaneer Jonesy, Swashbuckler Keelhaul, Privateer Hype) and the
// Steampunk set (The Baron, Steam Thrasher, Steam Piston, Steamroller, Bon Voyage). An Upgrade Llama's items and one of
// them, Epic or (a quarter of the time) Legendary, as the Winter Llama's (🟡 the odds are Core's).
const pirateLlama2019Items = (rarity) => [`Hero:hid_outlander_025_pirateoutlander_${rarity}_t01`, `Hero:hid_commando_027_piratesoldier_${rarity}_t01`,
  `Hero:hid_ninja_025_pirateninja_${rarity}_t01`, `Hero:hid_constructor_024_pirateconstructor_${rarity}_t01`,
  `Schematic:sid_blunt_hammer_steampunk_${rarity}_ore_t01`, `Schematic:sid_edged_scythe_steampunk_${rarity}_ore_t01`,
  `Schematic:sid_assault_semiauto_steampunk_${rarity}_ore_t01`, `Schematic:sid_pistol_steampunk_${rarity}_ore_t01`,
  `Schematic:sid_sniper_steampunk_${rarity}_ore_t01`, `Schematic:sid_wall_cannons_${rarity}_t01`].filter(hasItem);
function pirateLlama2019() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(pirateLlama2019Items(weighted([["vr", 75], ["sr", 25]])))];
}

// 12.30's Pirate Llama (CardPack_Event_Persistent_Pirate, events/dungeons.js), sold for Adventure Tickets while the Dungeons run:
// "Guarantees at least one Epic or better limited time Flintlock weapon or Pirate hero!". Its inner packs (CardPack_Event_Persistent_
// Pirate_VR and _SR, group CardPack_Event_Persistent_Pirate_Inner, "Choose one random item.") give one of the four Pirate Heroes or
// the Flintlock weapons (SID_*_Flintlock_*, the data's own set), or the Legendary-only Plunder (SID_Edged_Sword_Pirate) and pirate
// pistol (SID_Pistol_Pirate). An Upgrade Llama's items and one of them, as 2019's Pirate Llama (🟡 the odds are Core's).
// Update v12.50 adds a pirate hero and two bows to the Llama shop ("He will bring The Powder Keg and Xenon Bow Schematics with him"):
// 12.50's data adds only Hid_Commando_040_Pirate_BR (Buccaneer Ramirez, Epic and Legendary), SID_Sniper_Flintlock_Bow (a Flintlock
// weapon, so namedSchematics below takes it) and SID_Sniper_Neon_Bow, so those join the Pirate Llama where the build has them.
// 🟡 Which store Epic sold them in, and its hero's name (Blakebeard the Blackhearted in the notes), aren't in the data.
const persistentPirateLlamaItems = (rarity) => [`Hero:hid_outlander_025_pirateoutlander_${rarity}_t01`, `Hero:hid_commando_027_piratesoldier_${rarity}_t01`,
  `Hero:hid_ninja_025_pirateninja_${rarity}_t01`, `Hero:hid_constructor_024_pirateconstructor_${rarity}_t01`,
  `Hero:hid_commando_040_pirate_br_${rarity}_t01`, `Schematic:sid_sniper_neon_bow_${rarity}_ore_t01`,
  `Schematic:sid_edged_sword_pirate_${rarity}_ore_t01`, `Schematic:sid_pistol_pirate_${rarity}_ore_t01`].filter(hasItem)
  .concat(namedSchematics(["flintlock"], rarity).filter((templateId) => templateId.toLowerCase().includes(`_${rarity}_`)));
function persistentPirateLlama() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(persistentPirateLlamaItems(weighted([["vr", 75], ["sr", 25]])))];
}

// The Military Llama (CardPack_Event_2019_Military, 9.00), sold for Summer Tickets (store/catalog.js): "Guarantees at
// least one Epic or better limited time Military weapon or Hero!" 9.00's paks give it two inner packs,
// CardPack_Event_2019_Military_VR and _SR (group CardPack_Event_2019_Military_Inner, "Choose one random item.", Epic and
// Legendary). The Military weapons are Blockbuster's set (store/eventstore.js blockbusterWeapons) with 5.40's Silenced
// and 9.00's Burst assault rifles; the heroes are 9.00's four 4thJuly heroes (🟡 Core's pick). An
// Upgrade Llama's items and one inner pack's item, Epic or (a quarter of the time) Legendary, as the Pirate Llama's
// (🟡 the odds and the item list are Core's: no loot table ships).
const militaryLlama2019Items = (rarity) => [...["assault_military_auto", "assault_military_burst", "assault_military_silenced",
  "assault_military_surgical", "assault_smg_silenced_military", "assault_lmg_military", "pistol_silenced_military", "shotgun_military",
  "sniper_military", "sniper_crossbow_military", "piercing_spear_military", "explosive_launcher_military"]
  .map((name) => `Schematic:sid_${name}_${rarity}_ore_t01`),
...["commando_guntough_f_4thjuly", "commando_guntough_m_4thjuly", "constructor_hammerplasma_4thjuly", "outlander_010_m_4thjuly"]
  .map((name) => `Hero:hid_${name}_${rarity}_t01`)].filter(hasItem);
function militaryLlama2019() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(militaryLlama2019Items(weighted([["vr", 75], ["sr", 25]])))];
}

// The Sci-Fi Llama (CardPack_Event_2019_Season9, 9.20), sold for Summer Tickets (store/catalog.js): "Guarantees at least one
// Epic or better limited time Sci-Fi weapon or Hero!", its inner packs CardPack_Event_2019_Season9_VR and _SR (group
// CardPack_Event_2019_Season9_Inner). Update v9.20's "4 new Sci-Fi Heroes, and 5 new Sci-Fi Weapons": Extraterrestrial Rio
// (Commando_030), ED-EE (Constructor_028), Cyberclops (Outlander_029) and Intergalactic Ken (Ninja_030), and the Atomic
// Light Expander (spear), Blastotron 9000 (sniper), Blastotron Mini (auto pistol), Gammatron 9000 (burst assault) and Husk
// Warper (hammer). An Upgrade Llama's items and one of them, as the Military Llama's (🟡 the odds are Core's).
const sciFiLlama2019Items = (rarity) => [...["piercing_spear_retroscifi", "sniper_retroscifi", "pistol_auto_retroscifi",
  "assault_burst_retroscifi", "blunt_hammer_retroscifi"].map((name) => `Schematic:sid_${name}_${rarity}_ore_t01`),
...["commando_030_retroscifisoldier", "constructor_028_retroscificonstructor", "outlander_029_retroscifioutlander",
  "ninja_030_retroscifininja"].map((name) => `Hero:hid_${name}_${rarity}_t01`)].filter(hasItem);
// The Legendary Troll Stash Event Llama (CardPack_Jackpot_Event, group CardPack_Jackpot_Event), sold for Hit the Road Tickets
// in 10.00 (store/catalog.js, events/hittheroad.js): "Contains at least 8 definitely-not-stolen items", and Update v10.00's
// "Llamas now contain Cyberpunk Heroes and Vacuum Tube Weapon Schematics". No loot table ships, so Core's (🟡): eight items
// as a Legendary Troll Stash (a Gold Llama's odds), one of them Legendary, and one Vacuum Tube schematic (Epic or a quarter
// of the time Legendary). Which heroes the notes' Cyberpunk set are isn't in the data, so none is singled out.
const vacuumTubeItems = (rarity) => ["assault_vacuumtube", "edged_axe_heavy_vacuumtube", "edged_sword_medium_vacuumtube", "launcher_vacuumtube",
  "piercing_spear_vacuumtube", "pistol_vacuumtube_auto", "pistol_vacuumtube_revolver", "shotgun_vacuumtube", "sniper_vacuumtube"]
  .map((name) => `Schematic:sid_${name}_${rarity}_ore_t01`).filter(hasItem);
export const trollStashEventCount = 8;
// The Legendary Troll Stash Llama itself (CardPack_Jackpot, "Contains a wide range of valuable items."), two-factor sign-in's reward
// (ClaimMfaEnabled) and the founders' token's (profiles/founders.js), and the collection book's Jackpot Pack: the same eight items,
// one of them Legendary (🟡 Core's, as the event one's).
const trollStashLlama = () => [...llama({ count: trollStashEventCount - 1, rarity: llamas.cardpack_gold.rarity, coins: 0 }),
  ...one(weighted(mixedKinds), null, "sr")];
function trollStashEventLlama() {
  const items = llama({ count: trollStashEventCount - 2, rarity: llamas.cardpack_gold.rarity, coins: 0 });
  return [...items, ...one(weighted(mixedKinds), null, "sr"), ...pickOne(vacuumTubeItems(weighted([["vr", 75], ["sr", 25]])))];
}

// The Rad Llama (CardPack_Event_2019_Season10, 10.20), sold for Hit the Road Tickets (store/catalog.js): "Guarantees at least
// one Epic or better limited time Boombox weapon or Hero!", its inner packs CardPack_Event_2019_Season10_VR and _SR (group
// CardPack_Event_2019_Season10_Inner). Update v10.20's "Contains 4 new Totally Rad Heroes and 5 Boombox Weapons": Breakbeat
// Wildcat (Commando_031_RadSoldier), Power Pop Penny (Constructor_030_RadConstructor), Varsity Hiro (Ninja_031_RadNinja),
// Main Stage Quinn (Outlander_030_RadOutlander), and the Beat Blaster, Crescendo, Earsplitter, Mic Drop and Woofer (the
// Boombox assault rifle, sniper, spear, club and shotgun; the Hot Mix pistol is the Weekly Store's). An Upgrade Llama's
// items and one of them, as the Sci-Fi Llama's (🟡 the odds are Core's).
const radLlama2019Items = (rarity) => [...["assault_boombox", "sniper_boombox", "piercing_spear_boombox", "blunt_light_boombox",
  "shotgun_boombox_break"].map((name) => `Schematic:sid_${name}_${rarity}_ore_t01`),
...["commando_031_radsoldier", "constructor_030_radconstructor", "ninja_031_radninja", "outlander_030_radoutlander"]
  .map((name) => `Hero:hid_${name}_${rarity}_t01`)].filter(hasItem);
function radLlama2019() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(radLlama2019Items(weighted([["vr", 75], ["sr", 25]])))];
}

// 11.10's Fortnitemares Llama (CardPack_Event_2019_Season11), sold for Candy (store/catalog.js, events/hexsylvania2019.js), and 14.00's
// (CardPack_Event_Persistent_Fortnitemares, events/dungeons.js), whose description is the same:
// "Guarantees at least one Epic or better limited time Fortnitemares Weapon or Hero plus at least one Fortnitemares Survivor!",
// Update v11.10's "old fan favorites and a new weapon set". The weapons are the Black Metal set's of the collection book's page
// (PageSpecial_BlackMetal_Weapons: Blackout, Black Drum, Midnight Stalker and Nightfall; the Brood Slicer is a quest's and the
// Black Blade the Weekly Store's, left out on 11.11 too, whose page has it; on 11.20, whose page has all three and the Husk
// Grinder, that one, the Dungeons', and Dirge Song, the Weekly Store's, as well), the heroes the earlier Fortnitemares' (halloweenPool), the survivors the Costume Party ones of
// PageSpecial_Halloween2017_Workers. An Upgrade Llama's items, one weapon or hero, half and half, Epic or (a quarter of the
// time) Legendary, as the other event llamas', and one survivor, Uncommon to Legendary (🟡 the odds are Core's: no loot table
// ships).
const bookPageItems = (page, rarity) => {
  const { pages, sections, slots } = bookData();
  return (pages[page]?.sections ?? []).flatMap((section) => sections[section]?.slots ?? []).map((slot) => slots[slot]?.items?.[0])
    .filter((templateId) => templateId?.toLowerCase().split("_").includes(rarity));
};
function fortnitemaresLlama2019() {
  const rarity = weighted([["vr", 75], ["sr", 25]]);
  const weapons = bookPageItems("PageSpecial_BlackMetal_Weapons", rarity).filter((templateId) => !/sid_(edged_(sword|axe|scythe)|pistol_singleburst)_/i.test(templateId));
  return [...llama(llamas.cardpack_bronze), ...pickOne(weighted([["weapon", 50], ["hero", 50]]) === "weapon" && weapons.length ? weapons : halloweenPool("hero", rarity)),
    ...pickOne(bookPageItems("PageSpecial_Halloween2017_Workers", weighted([["uc", 30], ["r", 40], ["vr", 20], ["sr", 10]])))];
}

// 11.30's Winter Llama (CardPack_Event_2019_Winter, "Guarantees at least one Epic or better limited time Toy weapon or Holiday
// Hero!"), sold for Snowflake Tickets (store/catalog.js, events/hollyjollyransom.js). The Toy weapons are the collection book's
// Winter2019 weapon sections (PageSpecial_Winter2017_Weapons' section_Weapons_Winter2019_1 to _4: the Snowball assault rifle, the
// airplane axe and the boxing glove club; the Paper Shredder pistol is Holly Jolly Ransom's reward and left out), the Holiday Heroes
// PageSpecial_Winter2017_Heroes' (every winter's, 11.30's Toy Tinkerer among them), and on 11.31 Tank and Monks from the days Epic's
// Homebase Status Report of 25 December 2019 gives their content updates (its weekly store's weeks): 11.31's page hasn't them yet, 11.40's
// has. An Upgrade Llama's items and one of them, weapon or
// hero half and half, Epic or (a quarter of the time) Legendary, as the other event llamas' (🟡 the odds are Core's: no loot table
// ships). Its two inner packs (CardPack_Event_2019_Season11_Winter_VR and _SR, CardPack_Event_2019_Winter_Inner) give one of them.
const bookSectionItems = (names, rarity) => {
  const { sections, slots } = bookData();
  return names.flatMap((name) => sections[name]?.slots ?? []).map((slot) => slots[slot]?.items?.[0])
    .filter((templateId) => templateId?.toLowerCase().split("_").includes(rarity));
};
const winterLlama2019Weapons = (rarity) => bookSectionItems([1, 2, 3, 4].map((n) => `section_Weapons_Winter2019_${n}`), rarity)
  .filter((templateId) => !/sid_pistol_paper_airplane_/i.test(templateId));
const contentUpdateHeroes1131 = { constructor_032_toyconstructor: "2019-12-26T00:00:00.000Z", ninja_034_toymonkey: "2020-01-02T00:00:00.000Z" };
const winterLlama2019Heroes = (rarity) => [...bookPageItems("PageSpecial_Winter2017_Heroes", rarity),
  ...(currentBuild() === "10800459" ? Object.entries(contentUpdateHeroes1131).filter(([, from]) => onSeason11Replay(from))
    .map(([name]) => `Hero:hid_${name}_${rarity}_t01`) : [])];
const winterLlama2019Items = (rarity) => [...winterLlama2019Weapons(rarity), ...winterLlama2019Heroes(rarity)];
function winterLlama2019() {
  const rarity = weighted([["vr", 75], ["sr", 25]]);
  const weapons = winterLlama2019Weapons(rarity);
  const heroes = winterLlama2019Heroes(rarity);
  return [...llama(llamas.cardpack_bronze), ...pickOne(weighted([["weapon", 50], ["hero", 50]]) === "weapon" && weapons.length ? weapons : heroes.length ? heroes : weapons)];
}

// The other event llamas sold for tickets (store/catalog.js), each "Guarantees at least one Epic or better limited time <set> weapon or
// Hero!": the set is the event's special pages of the build's own collection book. Its Epic and Legendary items are the llama's;
// a section with a Legendary alone is the Event Store's or a quest's, left out. An Upgrade Llama's items and one weapon or hero,
// half and half, Epic or (a quarter of the time) Legendary (🟡 the odds are Core's).
const eventLlamaPages = {
  cardpack_event_2017_winter: { weapons: /^PageSpecial_Weapons_((Melee|Ranged)_Winter2017|VacuumTube)$/i, heroes: /^PageSpecial_Winter2017_Heroes$/i },
  cardpack_event_2018_spring: { weapons: /^PageSpecial_Weapons_ChineseNewYear2018$/i, heroes: /^PageSpecial_ChineseNewYear2018_Heroes$/i },
  // 7.30's Lunar Llama: "Dragon Weapons and Lunar New Year Heroes from last year's Spring It On!" (Update v7.30).
  cardpack_event_2019_spring: { weapons: /^PageSpecial_Weapons_ChineseNewYear2018$/i, heroes: /^PageSpecial_ChineseNewYear2018_Heroes$/i },
  cardpack_event_2018_storm: { weapons: /^PageSpecial_(StormZoneCyber_(Melee|Ranged)|Weapons_Neon)$/i, heroes: /^PageSpecial_StormZoneCyber_Heroes$/i },
  cardpack_event_2018_blockbuster: { weapons: /^PageSpecial_Blockbuster2018_(Melee|Ranged)$/i, heroes: /^PageSpecial_(ShadowOps|Blockbuster2018)_Heroes$/i },
  cardpack_event_2018_roadtrip: { weapons: /^PageSpecial_RoadTrip2018_Weapons$/i, heroes: /^PageSpecial_(WildWest|RoadTrip2018)_Heroes$/i },
  // 11.00's Wild West Llama: "limited time Flintlock weapon or Hero!".
  cardpack_event_2019_season11_ww: { weapons: /^PageSpecial_RoadTrip2018_Weapons$/i, heroes: /^PageSpecial_(WildWest|RoadTrip2018)_Heroes$/i },
  // 12.00's Lunar Llama ("limited time Dragon weapon or Lunar hero!") and 12.10's Spy Llama ("spy-themed weapon or Hero!").
  cardpack_event_persistent_lunar: { weapons: /^PageSpecial_Weapons_ChineseNewYear2018$/i, heroes: /^PageSpecial_ChineseNewYear2018_Heroes$/i },
  cardpack_event_season12: { weapons: /^PageSpecial_Weapons_Spy$/i, heroes: /^PageSpecial_Heroes_Spy$/i },
  // 6.20's Fortnitemares Llama, "plus at least one Fortnitemares Survivor!". 6.20's book has no Fortnitemares weapons (its two are the
  // Event Store's and the Costume Party's), so a hero there.
  cardpack_event_2018_halloween: { weapons: /^PageSpecial_Weapons_FortNitemares$/i, heroes: /^PageSpecial_Halloween2017_Heroes$/i, survivor: true }
};
const hasRarity = (templateId, rarity) => templateId.toLowerCase().split("_").includes(rarity);
function eventPageItems(pagePattern, rarity) {
  const { pages, sections, slots } = bookData();
  return Object.entries(pages).filter(([page]) => pagePattern.test(page)).flatMap(([, page]) => page.sections ?? []).flatMap((section) => {
    const ids = (sections[section]?.slots ?? []).map((slot) => slots[slot]?.items?.[0]).filter((templateId) => templateId && hasItem(templateId) && isReleased(templateId));
    return ["vr", "sr"].every((wanted) => ids.some((templateId) => hasRarity(templateId, wanted))) ? ids.filter((templateId) => hasRarity(templateId, rarity)) : [];
  });
}
function eventLlama({ weapons, heroes, survivor }) {
  const rarity = weighted([["vr", 75], ["sr", 25]]);
  const sets = [weapons, heroes].map((pagePattern) => eventPageItems(pagePattern, rarity)).filter((items) => items.length);
  return [...llama(llamas.cardpack_bronze), ...(sets.length ? pickOne(pick(sets)) : []),
    ...(survivor ? pickOne(halloweenPool("worker", weighted([["uc", 30], ["r", 40], ["vr", 20], ["sr", 10]]))) : [])];
}

// The Birthday Llamas: 5.10's (CardPack_Event_2018_Anniversary), "at least one Legendary and one Epic or better, including one Hero!",
// in 9.40's words "a weapon schematic and hero introduced during the first year of Fortnite events", and 9.40's second one
// (CardPack_Event_2019_Anniversary) "during the second year". The events' items are the collection book's special pages', the first
// year's those that 5.10's book has (CL-4240749, the birthday's own build, July 2018).
const firstYearBuild = "4240749";
const eventPages = /^PageSpecial_(?!.*Crystal)/i;
const yearItems = (rarity) => eventPageItems(eventPages, rarity).map((templateId) => templateId.toLowerCase());
function birthdayLlama(firstYear) {
  const rarities = pick([["vr", "sr"], ["sr", "vr"], ["sr", "sr"]]);
  const ofYear = ["schematic:", "hero:"].map((type, index) => {
    const first = new Set(inBuild(firstYearBuild, () => yearItems(rarities[index])));
    return eventPageItems(eventPages, rarities[index]).filter((templateId) => templateId.toLowerCase().startsWith(type) && first.has(templateId.toLowerCase()) === firstYear);
  });
  return [...llama(llamas.cardpack_bronze), ...ofYear.flatMap(pickOne)];
}

// The Jack-O-Launcher's own pack (CardPack_Ranged_Launcher_Halloween_SR, "Jack-O-Launcher"), the Costume Party Survivors'
// last collection book section's reward: SID_Launcher_Pumpkin_RPG_SR_Ore_T01. Every build from 1.8 has both; the pack's
// names say nothing the schematic's id has, so it is named here.
const jackOLauncher = (group) => (group === "cardpack_ranged_launcher_halloween_sr"
  ? pickOne(namedSchematics(["launcher", "pumpkin"], "sr")) : []);

function sciFiLlama2019() {
  return [...llama(llamas.cardpack_bronze), ...pickOne(sciFiLlama2019Items(weighted([["vr", 75], ["sr", 25]])))];
}

// A named pack's schematic, found by the words of its group ("CardPack_Quest_TrapWallDarts_UC" -> wall, darts) or of
// its id ("cardpack_starter_sniper_boltaction_scope_r" -> sniper, boltaction, scope).
function named(group, templateId, rarity) {
  const strip = (words) => words.filter((word) => word && !["card", "pack", "cardpack", "starter", "quest", "custom", "trap", rarity].includes(word));
  const fromGroup = strip(group.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().split("_"));
  const fromId = strip(templateId.split(":")[1].toLowerCase().split("_"));
  for (const words of [fromGroup, fromId]) {
    const choices = namedSchematics(words, rarity);
    if (choices.length) return pickOne(choices);
  }
  return [];
}

// A pack named after one item ("Frostbite", "Ceiling Drop Trap Schematic", "Epic Shotgunner"), most of them event quests' rewards: the
// schematic or defender whose id has the same words as the pack's group (CardPack_Sniper_Standard_Winter_SR -> SID_Sniper_Standard_
// Winter_SR_Ore_T01), or the one named here where the words differ.
const packItems = {
  cardpack_dragon_assault_auto_sr: "Schematic:sid_assault_dragon_sr_ore_t01",
  cardpack_dragon_blunt_hammer_sr: "Schematic:sid_blunt_hammer_heavy_dragon_sr_ore_t01",
  cardpack_dragon_shotgun_standard_sr: "Schematic:sid_shotgun_dragon_sr_ore_t01",
  cardpack_dragon_sniper_scope_sr: "Schematic:sid_sniper_dragon_sr_ore_t01",
  cardpack_pistol_handcannon_de_military_sr: "Schematic:sid_pistol_handcannon_de_sr_ore_t01",
  // "Bruiser Val": the item's name is Val.
  cardpack_spring_defendermelee_sr: "Defender:did_defendermelee_basic_f_sr_t01",
  cardpack_spring_trap_flame_sr: "Schematic:sid_floor_flamegrill_sr_t01"
};
const packWords = (name) => name.toLowerCase().split("_").filter((word) => !["cardpack", "trap", "stormzone", "valentines", "sid", "did", "ore", "t01"].includes(word)).sort().join("_");
const itemsByWords = perBuild(() => new Map(itemIds().filter((templateId) => /^(schematic|defender):.*_t01$/i.test(templateId) && !/_crystal_/i.test(templateId))
  .map((templateId) => [packWords(templateId.split(":")[1]), templateId])));
function packItem(group) {
  const templateId = packItems[group] ?? itemsByWords().get(packWords(group));
  return templateId && hasItem(templateId) ? [{ templateId, quantity: 1 }] : [];
}
// The Scavenger packs (CardPack_Event_Scavenger_Melee_VR, _Ranged_VR: "One random Scavenger melee weapon schematic.").
function scavengerPack(group) {
  const match = /^cardpack_event_scavenger_(melee|ranged)_(vr|sr)$/.exec(group);
  if (!match) return [];
  return pickOne(itemIds().filter((templateId) => /^schematic:sid_[a-z_]*scavenger_[a-z_]*t01$/i.test(templateId) && hasRarity(templateId, match[2]) && !/_crystal_/i.test(templateId)
    && /^schematic:sid_(edged|blunt|piercing)_/i.test(templateId) === (match[1] === "melee")));
}

const starterWeapons = [["assault", "auto"], ["shotgun", "standard"], ["sniper", "boltaction", "scope"], ["edged", "sword", "medium"], ["floor", "spikes"]];

// Everything a non-choice pack gives when opened, as {templateId, quantity}.
export function rollContents(templateId) {
  const info = getCardPack(templateId);
  if (!info) return [];
  const originalGroup = info.lootTierGroup;
  const group = originalGroup.toLowerCase();
  const rarity = group.split("_").pop();
  const withRarity = { ...info, rarityCode: rarities.includes(rarity) ? rarity : "r" };

  if (llamas[group]) return llama(llamas[group]);
  if (group === "cardpack_event_2017_halloween") return fortnitemaresLlama();
  if (group === "cardpack_event_2017_vindertech") return vindertechLlama();
  if (group === "cardpack_event_2017_firststorm") return stormLlama();
  if (group === "cardpack_event_2017_scavenger") return scavengerLlama();
  if (group === "cardpack_event_2018_winter") return winterLlama2018();
  if (group === "cardpack_event_2019_pirate") return pirateLlama2019();
  if (group === "cardpack_event_persistent_pirate") return persistentPirateLlama();
  if (group === "cardpack_event_persistent_pirate_inner") return pickOne(persistentPirateLlamaItems(/_(vr|sr)$/.exec(templateId.toLowerCase())?.[1] ?? "vr"));
  if (group === "cardpack_event_2019_military") return militaryLlama2019();
  if (group === "cardpack_event_2019_military_inner") return pickOne(militaryLlama2019Items(/_(vr|sr)$/.exec(templateId.toLowerCase())?.[1] ?? "vr"));
  if (group === "cardpack_event_2019_season9") return sciFiLlama2019();
  if (group === "cardpack_jackpot_event") return trollStashEventLlama();
  if (["cardpack_jackpot", "cardpack_jackpot_collectionbook", "cardpack_jackpot_winter2018_minievent_tickets"].includes(group)) return trollStashLlama();
  if (group === "cardpack_event_2019_season9_inner") return pickOne(sciFiLlama2019Items(/_(vr|sr)$/.exec(templateId.toLowerCase())?.[1] ?? "vr"));
  if (group === "cardpack_event_2019_season10" && radLlama2019Items("vr").length) return radLlama2019();
  if (group === "cardpack_event_2019_season10_inner") return pickOne(radLlama2019Items(/_(vr|sr)$/.exec(templateId.toLowerCase())?.[1] ?? "vr"));
  if (["cardpack_event_2019_season11", "cardpack_event_persistent_fortnitemares"].includes(group)) return fortnitemaresLlama2019();
  // 14.60's Holiday Llama: the same toy weapons and holiday heroes.
  if (["cardpack_event_2019_winter", "cardpack_event_persistent_holiday"].includes(group)) return winterLlama2019();
  if (["cardpack_event_2019_winter_inner", "cardpack_event_persistent_holiday_inner"].includes(group)) return pickOne(winterLlama2019Items(/_(vr|sr)$/.exec(templateId.toLowerCase())?.[1] ?? "vr"));
  const scavenger = scavengerPack(group);
  if (scavenger.length) return scavenger;
  if (eventLlamaPages[group]) return eventLlama(eventLlamaPages[group]);
  if (group === "cardpack_event_2018_anniversary" || group === "cardpack_event_2019_anniversary") return birthdayLlama(group === "cardpack_event_2018_anniversary");
  const launcher = jackOLauncher(group);
  if (launcher.length) return launcher;
  const vindertechWeapon = vindertechPack(group);
  if (vindertechWeapon?.length) return vindertechWeapon;
  const cosplayer = /^cardpack_cb_halloween_2017_worker_([a-z]+)$/.exec(group);
  if (cosplayer && halloweenRarities[cosplayer[1]]) return pickOne(halloweenPool("worker", halloweenRarities[cosplayer[1]]));
  // By id: CardPack_Silver_Melee's group is CardPack_Gold_Melee in the data.
  const name = templateId.split(":")[1].toLowerCase();
  if (name.startsWith("cardpack_silver")) return llamaOfKind(llamas.cardpack_silver, name, info.description);
  if (name.startsWith("cardpack_gold")) return llamaOfKind(llamas.cardpack_gold, name, info.description);
  if (group.startsWith("cardpack_bronze") || group.startsWith("cardpack_event")) return llamaOfKind(llamas.cardpack_bronze, name, info.description);
  const eventBanner = eventBannerOf(group);
  if (eventBanner.length) return eventBanner;
  const wargamesBanner = /^cardpack_wargames_banner_([a-z]+)$/.exec(group);
  if (wargamesBanner) return wargamesBannerOf(wargamesBanner[1]);
  // Endurance's wave 30 quests' (EnduranceWave30Theater01-04, "An exclusive homebase banner!"): BannerIcons'
  // EnduranceWave30Theater01-04 rows.
  const enduranceBanner = /^cardpack_endurancewave30_bannert(0[1-4])$/.exec(group);
  if (enduranceBanner) {
    const banner = bannerTemplateId(`HomebaseBannerIcon:EnduranceWave30Theater${enduranceBanner[1]}`);
    return banner ? [{ templateId: banner, quantity: 1 }] : [];
  }
  // 10.00's Hit the Road (events/hittheroad.js): "Hit the Road Event Banner" (CardPack_Mayday2019_Banner_MaydayIconNormal,
  // 10.10's _MaydayIconHard, "An exclusive homebase banner!"), the flawless runs' quests': BannerIcons' MaydayIconNormal and
  // MaydayIconHard rows.
  const maydayBanner = /^cardpack_mayday2019_banner_(maydayicon[a-z]+)$/.exec(group);
  if (maydayBanner) {
    const banner = bannerTemplateId(`HomebaseBannerIcon:${maydayBanner[1]}`);
    return banner ? [{ templateId: banner, quantity: 1 }] : [];
  }
  if (group.startsWith("zcp_")) return zoneReward(group, templateId, withRarity);
  if (group.startsWith("cacheroll_")) return itemCache(group, templateId);
  // The Battle Breakers quests' heroes (events/mythicstormking.js): the token of the hero waiting in that game.
  const breaker = /^cardpack_battlebreakers_([a-z]+hero)$/.exec(group);
  if (breaker) return [`Token:battlebreakers_reward_${breaker[1]}`].filter(hasItem).map((id) => ({ templateId: id, quantity: 1 }));
  if (group.startsWith("cardpack_founders_")) return founders(group);

  let match = group.match(/^cardpack_generic_(defender)(assault|pistol|melee|sniper|shotgun)_(c|uc|r|vr|sr)$/);
  if (match) return one("defender", match[2], match[3]);
  match = group.match(/^cardpack_(?:generic_)?([a-z]+)(?:_([a-z]+))?_(c|uc|r|vr|sr)$/);
  if (match && isKnownKind(match[1])) return one(match[1], match[2], match[3]);
  if (/^cardpack_(starter|quest|custom)_/.test(group)) return named(originalGroup, templateId, withRarity.rarityCode);
  const item = packItem(group);
  return item.length ? item : one("schematic", null, withRarity.rarityCode);
}

// A llama opened in the store can turn silver or gold (FCardPackResultNotification.displayLevel 1 or 2, the pinata
// the client plays) and then holds what that llama holds. The upgraded llamas ship as their own definitions:
// CardPack_Bronze[_X] -> CardPack_Silver[_X] / CardPack_Gold[_X], CardPack_Basic -> CardPack_Basic_Silver. How often
// Epic upgraded one is server data that doesn't ship; these chances are Core's.
export const upgradeChances = { gold: 0.05, silver: 0.2 };

// A store llama's base, silver and gold definitions (undefined where it has none).
function upgradeFamily(templateId) {
  const info = getCardPack(templateId);
  if (!info || info.choice) return { base: info };
  const group = info.lootTierGroup.toLowerCase();
  if (group === "cardpack_basic") return { base: info, silver: getCardPack("CardPack:cardpack_basic_silver") };
  if (!group.startsWith("cardpack_bronze")) return { base: info };
  const family = group.slice("cardpack_bronze".length);
  return { base: info, silver: getCardPack(`CardPack:cardpack_silver${family}`), gold: getCardPack(`CardPack:cardpack_gold${family}`) };
}

export function upgradedPack(templateId, roll = Math.random()) {
  const { base, silver, gold } = upgradeFamily(templateId);
  if (gold && roll < upgradeChances.gold) return gold;
  if (silver && roll < upgradeChances.gold + upgradeChances.silver) return silver;
  return base;
}

// The llama templateId becomes at displayLevel (0 itself, 1 silver, 2 gold): a prerolled llama's (store/preroll.js).
export function packAtLevel(templateId, level) {
  const { base, silver, gold } = upgradeFamily(templateId);
  return (level === 2 ? gold : level === 1 ? silver : undefined) ?? base;
}

// A choice pack's two options, chosen when the pack is granted (UFortCardPackItem.Options, FMcpLootEntry shape).
// The kind comes from the group ("CardPack_Choice_Hero_R", "CardPack_Choice_Halloween_Heroes"); packs that name none
// (the generic Choice Pack) offer two mixed items.
export function rollOptions(templateId) {
  const info = getCardPack(templateId);
  if (!info) return [];
  const parts = info.lootTierGroup.toLowerCase().split("_");
  const rarity = rarities.includes(parts[parts.length - 1]) ? parts[parts.length - 1] : "r";
  const vindertechRarity = vindertechChoice(info.lootTierGroup.toLowerCase());
  if (vindertechRarity) return twoOptions(() => pickOne(vindertechSchematics(vindertechRarity))[0]);
  const scavengers = scavengerChoices(info.lootTierGroup.toLowerCase());
  if (scavengers.length) return twoOptions(() => pickOne(scavengers)[0]);
  const kind = parts.map((part) => part.replace(/es$|s$/, "")).find((part) => part !== "cardpack" && isKnownKind(part));
  const options = [];
  const taken = new Set();
  for (let attempt = 0; options.length < 2 && attempt < 20; attempt++) {
    const [choice] = kind ? pickOne(pool(kind, null, rarity)) : one(weighted(mixedKinds), null, rarity);
    if (!choice || taken.has(choice.templateId)) continue;
    taken.add(choice.templateId);
    options.push({ itemType: choice.templateId, itemGuid: "", itemProfile: "profile0", quantity: 1, attributes: {} });
  }
  return options;
}

// Two different options from roll (one {templateId} or undefined per call), as rollOptions gives them.
function twoOptions(roll) {
  const options = [];
  for (let attempt = 0; options.length < 2 && attempt < 20; attempt++) {
    const choice = roll();
    if (!choice || options.some((option) => option.itemType === choice.templateId)) continue;
    options.push({ itemType: choice.templateId, itemGuid: "", itemProfile: "profile0", quantity: 1, attributes: {} });
  }
  return options;
}

export const isChoicePack = (templateId) => Boolean(getCardPack(templateId)?.choice);
