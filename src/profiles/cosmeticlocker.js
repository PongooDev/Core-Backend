import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { McpError } from "../errors.js";
import { log } from "../log.js";

// 12.00's (CL-11556442) locker (CoreV2 #1002). Its exe has no EquipBattleRoyaleCustomization (nor SetBattleRoyaleBanner):
// the locker equips with UFortMcpProfileAthena::SetCosmeticLockerSlot {lockerItem, category, itemToSlot, slotIndex,
// variantUpdates} and SetCosmeticLockerSlots {lockerItem, loadoutData: [FFortAthenaLoadoutData {slotName, itemToSlot,
// indexWithinSlot}]}, names it with SetCosmeticLockerName {lockerItem, name}, sets its banner with SetCosmeticLockerBanner
// {lockerItem, bannerIconTemplateName, bannerColorTemplateName}, and picks one with SetActiveLoadoutIndex {index}.
// The profile names its lockers in the stats loadouts (item ids) and active_loadout_index: 12.00's 0x7FF68F50CCF0 reads
// both into UFortMcpProfileAthena::LoadoutLockerItems (+0x440, only 12.00's SDK has it), each a UFortCosmeticLockerItem
// (CosmeticLocker:cosmeticlocker_athena; "Cosmetic locker item not found for id %s" otherwise). Without one the lobby
// pedestal waits for the local loadout until AFortTeamMemberPedestal's timer gives up and shows no one, and the locker
// equips nothing. The item's attributes are UFortCosmeticLockerItem's: locker_name, banner_icon_template,
// banner_color_template, and locker_slots_data (FFortCosmeticLockerSlotData {Slots: TMap<EAthenaCustomizationCategory,
// FFortCosmeticLockerSlots {Items}>}: {slots: {Character: {items: [id]}, Dance: {items: [six ids]}, ...}}); 12.00's slots
// carry no styles (they stay the items' variants). Core keeps one locker: the athena favorite_* stats every build and
// the gameserver read stay the account's loadout, and the locker item is kept equal to them.
// 🟡 Epic's service made the account's locker on its first 12.00 login; Core does it at the athena set-up.
const firstLoadoutsBuild = 11556442;
export const hasCosmeticLockers = () => Number(currentBuild()) >= firstLoadoutsBuild;
export const cosmeticLockerTemplateId = "CosmeticLocker:cosmeticlocker_athena";
export const isCosmeticLockerTemplate = (templateId) => String(templateId).toLowerCase() === cosmeticLockerTemplateId.toLowerCase();

// The categories 12.00's locker screen shows, and the favorite_* stat each mirrors.
const lockerSlots = {
  Character: "favorite_character",
  Backpack: "favorite_backpack",
  Pickaxe: "favorite_pickaxe",
  Glider: "favorite_glider",
  SkyDiveContrail: "favorite_skydivecontrail",
  Dance: "favorite_dance",
  ItemWrap: "favorite_itemwraps",
  MusicPack: "favorite_musicpack",
  LoadingScreen: "favorite_loadingscreen"
};

export const lockerCategoryOf = (value) => {
  const name = String(value ?? "").split("::").pop().toLowerCase();
  return Object.keys(lockerSlots).find((category) => category.toLowerCase() === name);
};

const slotItems = (value) => (Array.isArray(value) ? value.map((id) => (typeof id === "string" ? id : "")) : [typeof value === "string" ? value : ""]);
const slotsDataOf = (attributes) => ({
  slots: Object.fromEntries(Object.entries(lockerSlots).map(([category, stat]) => [category, { items: slotItems(attributes[stat]) }]))
});
const lockerAttributesOf = (attributes) => ({
  locker_slots_data: slotsDataOf(attributes),
  banner_icon_template: typeof attributes.banner_icon === "string" ? attributes.banner_icon : "",
  banner_color_template: typeof attributes.banner_color === "string" ? attributes.banner_color : ""
});

const heldLockerId = (profile) => Object.keys(profile.items).find((id) => isCosmeticLockerTemplate(profile.items[id].templateId));

export function cosmeticLockerNeedsSettling(profile) {
  if (!hasCosmeticLockers()) return false;
  const itemId = heldLockerId(profile);
  const { attributes } = profile.stats;
  if (!itemId || !Array.isArray(attributes.loadouts) || !attributes.loadouts.includes(itemId)
    || attributes.loadouts[attributes.active_loadout_index] !== itemId) return true;
  const held = profile.items[itemId].attributes;
  return Object.entries(lockerAttributesOf(attributes)).some(([name, value]) => JSON.stringify(held[name]) !== JSON.stringify(value));
}

// Gives the account its locker if it lacks one, makes it the active loadout, and brings its slots and banner to the
// favorite_* and banner stats.
export function settleCosmeticLocker(tracker) {
  if (!hasCosmeticLockers()) return;
  const { profile } = tracker;
  const { attributes } = profile.stats;
  let itemId = heldLockerId(profile);
  if (!itemId) {
    itemId = crypto.randomUUID();
    tracker.addItem(itemId, { templateId: cosmeticLockerTemplateId, attributes: { locker_name: "", ...lockerAttributesOf(attributes), use_count: 0,
      item_seen: true, favorite: false }, quantity: 1 });
    log("Battle Royale", `${profile.accountId ?? "an account"} got its cosmetic locker ${itemId}`);
  } else {
    const held = profile.items[itemId].attributes;
    for (const [name, value] of Object.entries(lockerAttributesOf(attributes))) {
      if (JSON.stringify(held[name]) !== JSON.stringify(value)) tracker.setItemAttribute(itemId, name, value);
    }
  }
  if (!Array.isArray(attributes.loadouts) || attributes.loadouts.length !== 1 || attributes.loadouts[0] !== itemId) tracker.setStat("loadouts", [itemId]);
  if (attributes.active_loadout_index !== 0) tracker.setStat("active_loadout_index", 0);
}

// The locker a command names (its item id): the account's one.
export function lockerItemOf(tracker, lockerItem) {
  const itemId = heldLockerId(tracker.profile);
  if (!itemId || String(lockerItem ?? "").toLowerCase() !== itemId.toLowerCase()) {
    throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No cosmetic locker ${lockerItem}`, [String(lockerItem)]);
  }
  return itemId;
}

export function setCosmeticLockerName(tracker, lockerItem, name, lockerOf = lockerItemOf) {
  const itemId = lockerOf(tracker, lockerItem);
  const lockerName = typeof name === "string" ? name.slice(0, 64) : "";
  if (tracker.profile.items[itemId].attributes.locker_name !== lockerName) tracker.setItemAttribute(itemId, "locker_name", lockerName);
}

// SetActiveLoadoutIndex: one of the stat loadouts' lockers; Core keeps one, so only 0 is one.
export function setActiveLoadoutIndex(tracker, index) {
  const loadouts = tracker.profile.stats.attributes.loadouts;
  if (!Number.isInteger(index) || !Array.isArray(loadouts) || index < 0 || index >= loadouts.length) {
    throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No loadout ${index}`, [String(index)]);
  }
  if (tracker.profile.stats.attributes.active_loadout_index !== index) tracker.setStat("active_loadout_index", index);
}

// 12.10's (CL-11883027) Save the World locker ("Battle Royale cosmetics ... can now be used on your heroes", Update v12.10):
// its SDK moves SetCosmeticLockerSlot(s), SetCosmeticLockerBanner, SetCosmeticLockerName and SetActiveLoadoutIndex from
// UFortMcpProfileAthena to UFortMcpProfileSubgame (with LoadoutLockerItems), the base of athena's and campaign's profiles,
// and adds UFortMcpContext::GetLoadoutProfile; its paks add Items/CosmeticLockers/CosmeticLocker_StW, whose LockerSlots
// list Character, Hat, Backpack, Pickaxe (the one that can't be blank), Dance (6), ItemWrap (8), MusicPack, LoadingScreen
// and the categories no item fills (BattleBus to PetSkin), with no Glider or SkyDiveContrail. So campaign (profile0 here)
// names its own lockers in the same stats, loadouts and active_loadout_index, each a CosmeticLocker:cosmeticlocker_stw,
// whose slots hold athena's items (the player's Battle Royale cosmetics). 12.10's exe (imagebase 0xffff80090d810000):
// - the locker screen's profile is UFortMcpContext::GetLoadoutProfile's (exec 0x...0FFCA2E0), AFortPlayerController's getter
//   0x...0F9E6670: MainMcpProfile (campaign) while the current subgame is Campaign, else AthenaProfile; the slot command
//   (0x...0F880490, sent by 0x...0FFE0EA0) names LoadoutLockerItems[active_loadout_index] on it;
// - UFortMcpProfileSubgame reads the stats loadouts and active_loadout_index (0x...0F877750; "Cosmetic locker item not
//   found for id %s" for an id that isn't a FortCosmeticLockerItem), and campaign's vfunc +744 (0x...0FBA5BD0) resolves the
//   slots' item ids in the account's athena profile (which must be loaded) and copies the locker's banner_icon_template and
//   banner_color_template;
// - UFortRuntimeOptions' constructor (0x...0FD409B0) turns on Save the World's outfits, back blings, harvesting tools,
//   dances, wraps, banner, music and loading screens, and leaves gliders, contrails, vehicle and melee wraps and charms off:
//   the categories below.
// 🟡 Epic's first STW locker's contents aren't recorded: Core starts it from the Battle Royale loadout, which Save the
// World's heroes wore before 12.10 (bEnableCosmeticLockerInSTW).
const firstStwLoadoutsBuild = 11883027;
export const hasStwCosmeticLockers = () => Number(currentBuild()) >= firstStwLoadoutsBuild;
export const stwCosmeticLockerTemplateId = "CosmeticLocker:cosmeticlocker_stw";
const isStwLockerTemplate = (templateId) => String(templateId).toLowerCase() === stwCosmeticLockerTemplateId.toLowerCase();
// CosmeticLocker_StW's categories that Battle Royale's items fill, with their slot counts.
const stwLockerSlots = { Character: 1, Backpack: 1, Pickaxe: 1, Dance: 6, ItemWrap: 8, MusicPack: 1, LoadingScreen: 1 };
export const stwLockerCategoryOf = (value) => {
  const name = String(value ?? "").split("::").pop().toLowerCase();
  return Object.keys(stwLockerSlots).find((category) => category.toLowerCase() === name);
};

const heldStwLockerId = (profile) => Object.keys(profile.items).find((id) => isStwLockerTemplate(profile.items[id].templateId));
const fitted = (items, count) => Array.from({ length: count }, (_, at) => (typeof items[at] === "string" ? items[at] : ""));

// Gives campaign its Save the World locker if it lacks one (from athena's loadout and banner) and keeps the stat loadouts
// naming it.
export function settleStwCosmeticLocker(session) {
  if (!hasStwCosmeticLockers()) return;
  const tracker = session.profile("profile0");
  const { attributes } = tracker.profile.stats;
  let itemId = heldStwLockerId(tracker.profile);
  if (!itemId) {
    const athena = session.profile("athena").profile.stats.attributes;
    const seeded = lockerAttributesOf(athena);
    const slots = Object.fromEntries(Object.entries(stwLockerSlots)
      .map(([category, count]) => [category, { items: fitted(seeded.locker_slots_data.slots[category]?.items ?? [], count) }]));
    itemId = crypto.randomUUID();
    tracker.addItem(itemId, { templateId: stwCosmeticLockerTemplateId, attributes: { locker_name: "", locker_slots_data: { slots },
      banner_icon_template: seeded.banner_icon_template, banner_color_template: seeded.banner_color_template, use_count: 0, item_seen: true,
      favorite: false }, quantity: 1 });
    log("Save the World", `${tracker.profile.accountId ?? "an account"} got its Save the World cosmetic locker ${itemId}`);
  }
  if (!Array.isArray(attributes.loadouts) || attributes.loadouts.length !== 1 || attributes.loadouts[0] !== itemId) tracker.setStat("loadouts", [itemId]);
  if (attributes.active_loadout_index !== 0) tracker.setStat("active_loadout_index", 0);
}

// The Save the World locker a command names (its item id): the account's one.
export function stwLockerItemOf(tracker, lockerItem) {
  const itemId = heldStwLockerId(tracker.profile);
  if (!itemId || String(lockerItem ?? "").toLowerCase() !== itemId.toLowerCase()) {
    throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No cosmetic locker ${lockerItem}`, [String(lockerItem)]);
  }
  return itemId;
}

// One slot of the Save the World locker: an athena item already checked (profiles/athena.js lockerSlotItem), at
// slotIndex of the category's slots, -1 every wrap slot.
export function setStwLockerSlot(tracker, lockerItem, category, itemId, slotIndex = 0) {
  const lockerId = stwLockerItemOf(tracker, lockerItem);
  const data = tracker.profile.items[lockerId].attributes.locker_slots_data ?? { slots: {} };
  const count = stwLockerSlots[category];
  const items = fitted(data.slots?.[category]?.items ?? [], count);
  const all = category === "ItemWrap" && slotIndex === -1;
  const index = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < count ? slotIndex : 0;
  const next = items.map((id, at) => (all || at === index ? itemId : id));
  if (JSON.stringify(next) === JSON.stringify(data.slots?.[category]?.items)) return;
  tracker.setItemAttribute(lockerId, "locker_slots_data", { ...data, slots: { ...data.slots, [category]: { items: next } } });
}

export function setStwLockerBanner(tracker, lockerItem, icon, color) {
  const lockerId = stwLockerItemOf(tracker, lockerItem);
  const held = tracker.profile.items[lockerId].attributes;
  if (typeof icon === "string" && held.banner_icon_template !== icon) tracker.setItemAttribute(lockerId, "banner_icon_template", icon);
  if (typeof color === "string" && held.banner_color_template !== color) tracker.setItemAttribute(lockerId, "banner_color_template", color);
}
