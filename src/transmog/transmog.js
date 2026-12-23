import { poolMatching } from "../cardpacks/pools.js";
import { McpError } from "../errors.js";
import { getItem } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { upgradeData } from "../gamedata/upgrades.js";
import { hasHeroLoadouts, heroesInLoadouts } from "../profiles/heroloadouts.js";
import { findItem, grantItem, lootEntry } from "../profiles/items.js";
import { grant } from "../profiles/progress.js";
import { hasUnlocked } from "../profiles/unlocks.js";
import { recycleXpRefund } from "../profiles/upgrades.js";

// Item transform (TransmogItem), from the game data:
//  - A key (UFortConversionControlItemDefinition) is usable when the player owns one, or when its RequiredCatalysts
//    are unlocked by the skill tree (UFortInventoryContext::GetHomebaseUnlockedTransmogKeys lists those without an
//    item). bConsumedOnConversion keys are used up.
//  - The sacrificed items are worth their TransmogSacrificeRow's points; the result's rarity is the highest EFortRarity
//    whose TierCost is above 0 and within the points (GetTierFromSacrificePoints, sub_5C36F0), and that tier's
//    RequiredItemQuantity of the key's RequiredItem is spent.
// Core's: the result is a random item named by the key's loot tier group (CCK_People_Hero_Ninja -> a ninja hero,
// CCK_Melee_Axe -> an axe, CCK_Weapon_Core -> any weapon), at that rarity and the lowest tier there is; Epic rolled
// those groups on its servers.
// What may be sacrificed is what the item picker offers (UFortInventoryContext::IsRecyclable, sub_2C18D40): not a hero
// in the default hero squad ("Cannot retire slotted hero"), not an item whose SacrificeRecipe catalysts the skill tree
// hasn't unlocked ("Recycle locked"). Items in any other squad are offered, and the client sends TransmogItem without
// unassigning them first (the recycle screen does, the transform screen doesn't), so they leave their squad with the
// item. Members of an expedition under way are kept (Core's choice: removing them would strand the expedition).
// The sacrificed items give back their recycle XP (issue #26): the confirmation's "Results" (ItemTransformResultItems.
// CalculateRecycleXP) list the main reward and, per XP type, the sum of each item's GetRecycleValue (Hero and Defender ->
// hero XP, Schematic -> schematic XP, Worker -> survivor XP), and nothing else; the SacrificeRecipe's results (Training
// Manuals) aren't listed, so they aren't given (inferred: Epic's server did the same).
const fallbackHeroSquad = "Squad_Combat_AdventureSquadOne";
const keys = perBuild((read) => new Map(Object.entries(read("transmog", {})).map(([templateId, key]) => [templateId.toLowerCase(), { templateId, ...key }])));
const rarityCodes = ["c", "uc", "r", "vr", "sr"];
const skipWords = new Set(["cck", "expedition", "core", "people", "common", "uncommon", "rare", "veryrare", "superrare", "unique", "sr"]);
const kindsFor = { hero: ["hero"], defender: ["defender"], manager: ["manager"], worker: ["worker"], trap: ["trap"], traps: ["trap"],
  melee: ["melee"], ranged: ["ranged"], weapon: ["ranged", "melee"] };

const fail = (message) => {
  throw new McpError("errors.com.epicgames.fortnite.transmog_failed", message);
};

export function transmogTier(key, points) {
  for (let tier = key.tiers.length - 1; tier >= 0; tier--) {
    const { cost } = key.tiers[tier];
    if (cost > 0 && points >= cost) return tier;
  }
  return -1;
}

export function rewardChoices(lootTierGroup, rarity) {
  const [kind, ...words] = lootTierGroup.toLowerCase().split("_").filter((word) => !skipWords.has(word));
  return kindsFor[kind] ? poolMatching(kindsFor[kind], words, rarity) : [];
}

function spend(tracker, templateId, quantity) {
  const stacks = Object.entries(tracker.profile.items).filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
  const have = stacks.reduce((sum, [, item]) => sum + item.quantity, 0);
  if (have < quantity) fail(`This takes ${quantity} ${templateId} and you have ${have}`);
  let left = quantity;
  for (const [itemId, item] of stacks) {
    const used = Math.min(left, item.quantity);
    left -= used;
    if (item.quantity > used) tracker.setQuantity(itemId, item.quantity - used);
    else tracker.removeItem(itemId);
    if (!left) break;
  }
}

// TransmogItem {transmogKeyTemplateId, sacrificeItemIds}; reported as transmogResult (FFortTransmogResultNotification
// {transmoggedItems, recycledItems}, both [FMcpLootEntry]). The client (sub_64DD20) looks each recycledItems itemGuid up
// in profile0, adding up the quantities of entries with the same guid, and the result modal lists those items with
// their quantities under the new item, skipping any it can't find: recycledItems are what the sacrifices gave back,
// the XP stacks they topped up (the sacrificed items are gone by then, so the modal could never show one).
export function transmogItem(session, keyTemplateId, sacrificeItemIds, notifications) {
  const key = keys().get(String(keyTemplateId ?? "").toLowerCase());
  if (!key) fail(`No transform key ${keyTemplateId}`);
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  const ownedKey = findItem(profile, key.templateId);
  if (!ownedKey && !(key.catalysts.length && hasUnlocked(profile, key.catalysts))) fail(`You don't have ${key.templateId}`);

  const ids = Array.isArray(sacrificeItemIds) ? sacrificeItemIds : [];
  if (!ids.length || new Set(ids).size !== ids.length) fail("Choose the items to transform");
  const heroSquad = (profile.stats.attributes.default_hero_squad_id || fallbackHeroSquad).toLowerCase();
  const inLoadout = heroesInLoadouts(profile);
  let points = 0;
  for (const itemId of ids) {
    const item = typeof itemId === "string" && profile.items[itemId];
    const info = item && getItem(item.templateId);
    if (!info?.transmogPoints) fail(`${itemId} can't be transformed`);
    const squadId = String(item.attributes.squad_id ?? "").toLowerCase();
    // From 8.00 the hero loadouts took the hero squad's place (profiles/heroloadouts.js).
    if (info.class === "FortHeroType" && squadId === heroSquad && !hasHeroLoadouts()) fail(`${item.templateId} is in your hero squad`);
    if (inLoadout.has(itemId)) fail(`${item.templateId} is in a hero loadout`);
    if (squadId.startsWith("squad_expedition_")) fail(`${item.templateId} is out on an expedition`);
    const catalysts = upgradeData().recipes[info.recycleRecipe]?.catalysts ?? [];
    if (!hasUnlocked(profile, catalysts)) fail(`Unlock ${catalysts.join(", ")} on the skill tree to transform ${item.templateId}`);
    points += info.transmogPoints;
  }
  const tier = transmogTier(key, points);
  if (tier < 0) fail(`${points} points isn't enough for ${key.templateId}`);
  const choices = rewardChoices(key.lootTierGroup, rarityCodes[Math.min(tier, rarityCodes.length - 1)]);
  if (!choices.length) fail(`${key.templateId} has nothing to transform into`);

  if (key.requiredItem && key.tiers[tier].quantity > 0) spend(tracker, key.requiredItem, key.tiers[tier].quantity);
  const refunds = new Map();
  for (const itemId of ids) {
    const xp = recycleXpRefund(profile.items[itemId]);
    if (xp) refunds.set(xp.templateId, (refunds.get(xp.templateId) ?? 0) + xp.quantity);
    tracker.removeItem(itemId);
  }
  if (key.consumed && ownedKey) spend(tracker, key.templateId, 1);
  const recycledItems = [...refunds].flatMap(([templateId, quantity]) => grantItem(session, templateId, quantity)).map(lootEntry);
  const result = choices[Math.floor(Math.random() * choices.length)];
  // The grant also recounts the held-item objectives (HasAssignedWorker, HasItem) the sacrificed squad members counted for.
  const transmoggedItems = grant(session, result, 1).map(lootEntry);
  notifications.push({ type: "transmogResult", primary: true, transmoggedItems, recycledItems });
}
