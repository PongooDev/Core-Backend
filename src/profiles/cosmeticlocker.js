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

export function setCosmeticLockerName(tracker, lockerItem, name) {
  const itemId = lockerItemOf(tracker, lockerItem);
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
