import crypto from "node:crypto";
import { isChoicePack, rollOptions } from "../cardpacks/contents.js";
import { unlockPage } from "../collectionbook/pages.js";
import { bannerTemplateId } from "../gamedata/banners.js";
import { getNodeByTemplateId, nodeLevels, nodeTemplateId } from "../gamedata/homebase.js";
import { getItem } from "../gamedata/items.js";
import { isEndedEventQuest } from "../events/quests.js";
import { McpError } from "../errors.js";
import { log } from "../log.js";
import { newSchematicAlterations } from "./alterations.js";
import { wireItemProfile } from "./common.js";
import { heroAttributes } from "./heroes.js";
import { loadoutAttributes, nextLoadoutIndex } from "./heroloadouts.js";
import { grantQuest } from "./quests.js";
import { settleBackpack, worldStackCap } from "./vault.js";
import { rollWorkerAttributes } from "./workers.js";

const profileFor = { profile: "profile0", theater: "theater0", metadata: "metadata" };

// The profile an item of this type lives in. Account items are profile0's, except the cloud save items (storm shields,
// deployable bases), which 1.7.2 keeps in a profile of their own, metadata (UFortMcpProfileMetadata).
export const profileIdOf = (profileType) => profileFor[profileType];
const isAccountType = (profileType) => profileType === "profile" || profileType === "metadata";

function itemInfo(templateId) {
  // Homebase nodes are built from data tables rather than assets; their class derives from FortAccountItemDefinition.
  if (templateId.toLowerCase().startsWith("homebasenode:")) return { profile: "profile", maxStackSize: 1 };
  // So are banners: every icon shares DefaultHomebaseBannerIconItemDefinition and keeps its row (BannerRowName).
  if (bannerTemplateId(templateId)) return { profile: "profile", maxStackSize: 1 };
  // The Ventures stats (13.30, profiles/ventures.js) are named by the level track and read by the game
  // ("Stat:fortitude_phoenix", 0x2A4DBB0), but have no asset: they are kept as the stat they stand in for.
  return getItem(templateId.replace(/^(stat:\w+)_phoenix$/i, "$1"));
}

export function findItem(profile, templateId) {
  const wanted = templateId.toLowerCase();
  return Object.keys(profile.items).find((itemId) => profile.items[itemId].templateId.toLowerCase() === wanted);
}

// What findItem gives for each template the profile holds, by lower-case id, for asking about many at once: findItem goes
// through the whole profile each time, which for a full locker (thousands of cosmetics) held the backend's one thread for
// seconds (Core-Backend #580).
export function heldTemplates(profile) {
  const held = new Map();
  for (const [itemId, item] of Object.entries(profile.items)) {
    const id = item.templateId.toLowerCase();
    if (!held.has(id)) held.set(id, itemId);
  }
  return held;
}

// Characters start outside any squad: the client treats squad_id "" / squad_slot_idx -1 as unassigned.
const unassigned = {
  FortHeroType: { squad_id: "", squad_slot_idx: -1, slotted_building_id: "", building_slot_used: -1 },
  FortWorkerType: { squad_id: "", squad_slot_idx: -1, slotted_building_id: "", building_slot_used: -1 },
  FortDefenderItemDefinition: { squad_id: "", squad_slot_idx: -1 },
  // A storm shield core with nothing built and no build saved (see profiles/outposts.js).
  FortOutpostItemDefinition: { outpost_core_info: { placedBuildings: [], accountsWithEditPermission: [] }, cloud_save_info: { saveCount: 0, savedRecords: [] } }
};

// V-Bucks count only with platform "Epic": the client's balance (sub_68A110) adds up Currency:MtxPurchased,
// MtxPurchaseBonus, MtxGiveaway and MtxComplimentary items whose platform attribute is exactly "Epic" (sub_A4ED0).
// 3.5 counts by wallet instead, and its common_core shows them as Shared (profiles/common.js).
const mtxCurrencies = new Set(["currency:mtxpurchased", "currency:mtxpurchasebonus", "currency:mtxgiveaway", "currency:mtxcomplimentary"]);
export const mtxPlatform = "Epic";
export const isMtxCurrency = (templateId) => mtxCurrencies.has(templateId.toLowerCase());

// V-Bucks are spread over these stacks; the cheapest kinds go first. Returns what it took of each kind: {templateId: amount}.
const mtxSpendOrder = ["Currency:mtxcomplimentary", "Currency:mtxgiveaway", "Currency:mtxpurchasebonus", "Currency:mtxpurchased"];
export function spendMtx(tracker, amount) {
  const stacks = mtxSpendOrder.flatMap((templateId) => Object.entries(tracker.profile.items)
    .filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase()));
  const held = stacks.reduce((sum, [, item]) => sum + item.quantity, 0);
  if (held < amount) throw new McpError("errors.com.epicgames.currency.mtx.insufficient", `This costs ${amount} V-Bucks and you have ${held}`);
  let left = amount;
  const spent = {};
  for (const [itemId, item] of stacks) {
    if (!left) break;
    const used = Math.min(left, item.quantity);
    left -= used;
    spent[item.templateId] = (spent[item.templateId] ?? 0) + used;
    if (item.quantity > used) tracker.setQuantity(itemId, item.quantity - used);
    else tracker.removeItem(itemId);
  }
  return spent;
}

// The client's llama store only opens packs whose pack_source is Store, CollectionBook, Quest, LevelUp or Schedule;
// the after-mission rewards screen opens "Mission" packs. Choice packs need their options when granted.
export function cardPackAttributes(templateId, packSource = "Store") {
  return isChoicePack(templateId) ? { pack_source: packSource, options: rollOptions(templateId) } : { pack_source: packSource };
}

// A world item's FFortItemEntry is read from its attributes by property name; without durability it loads at the entry's
// default, 1.0, and breaks on its first use. New ones start at their template's static_max_durability (🟡).
function addItem(tracker, templateId, quantity, info, options) {
  const itemId = crypto.randomUUID();
  const attributes = isAccountType(info.profile) ? { level: info.minLevel ?? 1, item_seen: 0, ...structuredClone(unassigned[info.class]) } : {};
  if (info.profile === "theater" && info.maxDurability !== undefined) attributes.durability = info.maxDurability;
  if (info.class === "FortCardPackItemDefinition") Object.assign(attributes, cardPackAttributes(templateId, options.packSource));
  if (info.class === "FortWorkerType") Object.assign(attributes, rollWorkerAttributes(templateId));
  if (info.class === "FortHeroType") Object.assign(attributes, heroAttributes(templateId));
  // From 8.00 a hero loadout comes empty, after the account's others (profiles/heroloadouts.js).
  if (info.class === "FortCampaignHeroLoadoutItemDefinition") Object.assign(attributes, loadoutAttributes(nextLoadoutIndex(tracker.profile)));
  // From 4.2 a weapon or trap schematic comes with its perks (profiles/alterations.js).
  if (info.class === "FortSchematicItemDefinition") Object.assign(attributes, newSchematicAlterations(templateId));
  if (isMtxCurrency(templateId)) attributes.platform = mtxPlatform;
  tracker.addItem(itemId, { templateId, attributes, quantity });
  return itemId;
}

const sameTemplate = (item, templateId) => item.templateId.toLowerCase() === templateId.toLowerCase();

// A world item given the way the world inventory gives one (AFortInventory, as CoreV2's GiveItemToInventoryOwner
// restores it): each stack of the template below its MaxStackSize is topped up in turn, then the rest becomes new stacks
// of at most MaxStackSize. Returns [itemId, amount] per stack that grew or was made.
// New stacks stop at the world inventory's 512-stack cap (profiles/vault.js); what is left isn't granted. New stacks that
// don't fit the backpack go to its overflow.
// What the player's client is granted while a gameserver holds the backpack goes to new stacks only: the server doesn't
// know of it, and a stack it empties is removed whole (services/mcp/commands/server.js applyChanges).
function grantWorldStacks(session, tracker, templateId, quantity, limit, info, options) {
  const changed = [];
  const added = [];
  let remaining = quantity;
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    if (remaining <= 0 || session.worldHeldByServer) break;
    if (!sameTemplate(item, templateId) || item.quantity >= limit) continue;
    const amount = Math.min(remaining, limit - item.quantity);
    tracker.setQuantity(itemId, item.quantity + amount);
    changed.push([itemId, amount]);
    remaining -= amount;
  }
  while (remaining > 0 && Object.keys(tracker.profile.items).length < worldStackCap) {
    const amount = Math.min(remaining, limit);
    const itemId = addItem(tracker, templateId, amount, info, options);
    changed.push([itemId, amount]);
    added.push(itemId);
    remaining -= amount;
  }
  if (remaining > 0) log("Items", `${tracker.profile.profileId} holds ${worldStackCap} stacks, ${remaining} ${templateId} not granted`);
  if (added.length && tracker.profile.profileId === "theater0") settleBackpack(tracker, session.profile("profile0").profile, added);
  return changed;
}

// The new stacks a world item grant needs.
export function worldStacksNeeded(profile, templateId, quantity) {
  const info = itemInfo(templateId);
  const limit = info?.maxStackSize > 0 ? info.maxStackSize : Infinity;
  const room = Object.values(profile.items).filter((item) => sameTemplate(item, templateId))
    .reduce((total, item) => total + Math.max(0, limit - item.quantity), 0);
  return Math.max(0, Math.ceil((quantity - room) / limit));
}

const stableJson = (value) => (value && typeof value === "object" && !Array.isArray(value)
  ? `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`
  : JSON.stringify(value));

// A world profile (theater0, outpost0) as the game would have kept it: never-persisted items dropped, and stacks of one
// template that are otherwise the same (equal attributes, e.g. single items an older Core granted one by one) merged
// up to MaxStackSize, the earlier stacks filled first. Items that differ (durability, level...) stay apart. Returns
// counts for the log.
export function tidyWorldStacks(tracker) {
  const counts = { removed: 0, merged: 0 };
  const groups = new Map();
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    const info = getItem(item.templateId);
    if (info?.neverPersisted) {
      tracker.removeItem(itemId);
      counts.removed++;
      continue;
    }
    if (!info || info.maxStackSize === 1) continue;
    const key = `${item.templateId.toLowerCase()}|${stableJson(item.attributes ?? {})}`;
    if (!groups.has(key)) groups.set(key, { limit: info.maxStackSize > 0 ? info.maxStackSize : Infinity, ids: [] });
    groups.get(key).ids.push(itemId);
  }
  for (const { limit, ids } of groups.values()) {
    if (ids.length < 2) continue;
    let remaining = ids.reduce((sum, itemId) => sum + tracker.profile.items[itemId].quantity, 0);
    for (const [index, itemId] of ids.entries()) {
      // Nothing is lost: what no longer fits (stacks already over their limit) stays on the last one.
      const quantity = index === ids.length - 1 ? remaining : Math.min(remaining, limit);
      remaining -= quantity;
      if (quantity === 0) {
        tracker.removeItem(itemId);
        counts.merged++;
      } else if (tracker.profile.items[itemId].quantity !== quantity) {
        tracker.setQuantity(itemId, quantity);
      }
    }
  }
  return counts;
}

// From 3.5 an item in profile0 is in campaign or common_core (profiles/common.js).
export const lootEntry = ({ templateId, itemId, profileId, quantity }) => ({
  itemType: templateId, itemGuid: itemId, itemProfile: wireItemProfile(profileId, templateId), quantity
});

// A skill tree node, a team perk (8.00's TPID_ assets, bAllowMultipleStacks false) or a banner is owned or not: the
// template id the account holds one under, or undefined for any other template.
function ownedOnceTemplate(templateId) {
  return bannerTemplateId(templateId) ?? (["homebasenode", "teamperk"].includes(templateId.split(":")[0].toLowerCase()) ? templateId : undefined);
}

// A HomebaseNode template whose node has more than one level (only 6.30's data has levels), as {templateId, levels}.
function leveledNode(templateId) {
  if (templateId.split(":")[0].toLowerCase() !== "homebasenode") return undefined;
  const node = getNodeByTemplateId(templateId);
  const levels = nodeLevels(node).length;
  return levels > 1 ? { templateId: nodeTemplateId(node.id), levels } : undefined;
}

function grantNodeLevels(session, { templateId, levels }, quantity, options) {
  const tracker = session.profile("profile0");
  const itemId = findItem(tracker.profile, templateId);
  if (!itemId) {
    const amount = Math.min(quantity, levels);
    return [{ profileId: "profile0", itemId: addItem(tracker, templateId, amount, itemInfo(templateId), options), templateId, quantity: amount }];
  }
  const before = tracker.profile.items[itemId].quantity;
  const after = Math.max(before, Math.min(before + quantity, levels));
  if (after === before) return [];
  tracker.setQuantity(itemId, after);
  return [{ profileId: "profile0", itemId, templateId: tracker.profile.items[itemId].templateId, quantity: after - before }];
}

// grantItem gives none of an owned-once template the account already has. This is the one it holds, as a grant entry
// (quantity 1), for what has to show it anyway (an opened pack, OpenCardPack.js); undefined when it holds none.
export function heldOwnedOnce(session, templateId) {
  const owned = ownedOnceTemplate(templateId);
  const { profile } = session.profile("profile0");
  const itemId = owned && findItem(profile, owned);
  return itemId ? { profileId: "profile0", itemId, templateId: profile.items[itemId].templateId, quantity: 1 } : undefined;
}

// A template no build's game data has, given anyway from the admin panel (Core-Backend #109): one plain item of the
// quantity asked for in profileId, with what every account item starts with there. There is no MaxStackSize or class
// to go by, and the game may not know it. Returns the grant entry.
export function grantPlainItem(session, profileId, templateId, quantity) {
  const itemId = crypto.randomUUID();
  const attributes = profileId === "profile0" ? { level: 1, item_seen: 0 } : {};
  session.profile(profileId).addItem(itemId, { templateId, attributes, quantity });
  log("Items", `${session.accountId} got ${quantity} ${templateId}, which no build's game data has, in ${profileId}`);
  return { profileId, itemId, templateId, quantity };
}

// Returns what was granted, one entry per item that was added or topped up.
export function grantItem(session, templateId, quantity, options = {}) {
  if (quantity <= 0) return [];
  const [type, name] = templateId.split(":");
  if (type.toLowerCase() === "quest") {
    // An ended event's quests aren't given out (events/quests.js, Core-Backend #127).
    if (isEndedEventQuest(name)) {
      log("Items", `${session.accountId} wasn't given ${templateId}: its event isn't running`);
      return [];
    }
    const itemId = grantQuest(session.profile("profile0"), name);
    return itemId ? [{ profileId: "profile0", itemId, templateId, quantity: 1 }] : [];
  }
  if (type.toLowerCase() === "collectionbookpage") {
    if (!unlockPage(session, name)) log("Items", `No collection book page ${name}, not granted`);
    return [];
  }

  // 6.30's (CL-4573096) nodes have levels, the item's quantity (gamedata/homebase.js nodeLevels): a grant raises it, to
  // the last level, as the client's PurchaseOrUpgradeHomebaseNode_Mocked does (0x11CF7C0: the held item + 1, else a new
  // one of quantity 1). The account levels give CommanderLevel_RPCollection's nine levels one by one this way.
  const leveled = leveledNode(templateId);
  if (leveled) return grantNodeLevels(session, leveled, quantity, options);

  // A skill tree node or a banner is owned or not; quest rewards can grant one the player already bought.
  const owned = ownedOnceTemplate(templateId);
  if (owned) {
    const account = session.profile("profile0").profile;
    if (findItem(account, owned)) {
      // The panel's full locker gave it first (profiles/athena.js): it's the player's own now, and stays if that's undone.
      if (account.coreGrantedBanners?.some((id) => id.toLowerCase() === owned.toLowerCase())) {
        account.coreGrantedBanners = account.coreGrantedBanners.filter((id) => id.toLowerCase() !== owned.toLowerCase());
      }
      return [];
    }
    templateId = owned;
    quantity = 1;
  }

  const info = itemInfo(templateId);
  if (!info) {
    log("Items", `No item data for ${templateId}, not granted`);
    return [];
  }
  const profileId = profileFor[info.profile];
  const tracker = session.profile(profileId);
  const granted = (itemId, amount) => ({ profileId, itemId, templateId, quantity: amount });

  // A never-persisted world item (bNeverPersisted, e.g. ability ammo and quest pickups) lives only in a zone: the theater0
  // save never adds one (ConstructBatchUpdate 0x6A9750 keeps definitions passing 0x5C53E0), so MCP never holds one.
  if (info.neverPersisted) {
    log("Items", `${templateId} is never persisted, not granted`);
    return [];
  }
  const limit = info.maxStackSize > 0 ? info.maxStackSize : Infinity;
  if (info.profile === "theater") return grantWorldStacks(session, tracker, templateId, quantity, limit, info, options).map(([itemId, amount]) => granted(itemId, amount));
  if (info.maxStackSize === 1) {
    return Array.from({ length: quantity }, () => granted(addItem(tracker, templateId, 1, info, options), 1));
  }
  // A card pack joins only a stack from the same source: the rewards screen opens "Mission" packs and takes its chest's
  // level from their pack_source (world/theaters.js missionPackSource), and the llama store opens the others.
  const packSource = options.packSource ?? "Store";
  // A pack bought as an X-Ray llama before Core-Backend #413 holds its roll (store/preroll.js) and stays apart.
  const existing = Object.keys(tracker.profile.items).find((itemId) => sameTemplate(tracker.profile.items[itemId], templateId) &&
    (info.class !== "FortCardPackItemDefinition" || (tracker.profile.items[itemId].attributes?.pack_source === packSource
      && !tracker.profile.items[itemId].attributes?.prerolled)));
  if (!existing) {
    const amount = Math.min(quantity, limit);
    return [granted(addItem(tracker, templateId, amount, info, options), amount)];
  }
  // A stack already over its MaxStackSize keeps what it holds and takes no more: 4.0's notes, "Gold caps at 5000. Gold above
  // this cap will not be lost, but you will stop earning Gold until you have spent enough to drop below the cap" (3.6's
  // Spring It On! Gold had no cap, so an account can bring more than 5,000 to 4.0; Core-Backend #262).
  const before = tracker.profile.items[existing].quantity;
  const after = Math.max(before, Math.min(before + quantity, limit));
  if (after !== before) tracker.setQuantity(existing, after);
  return [granted(existing, after - before)];
}
