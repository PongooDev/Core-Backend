import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { McpError } from "../errors.js";
import { log } from "../log.js";
import { setBanner } from "./banner.js";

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

const lockerItemIds = (profile, isTemplate) => Object.keys(profile.items).filter((id) => isTemplate(profile.items[id].templateId));
function workingLockerId(profile, isTemplate) {
  const first = profile.stats.attributes.loadouts?.[0];
  if (typeof first === "string" && isTemplate(profile.items[first]?.templateId)) return first;
  return lockerItemIds(profile, isTemplate)[0];
}
// The stat loadouts a profile should have: its locker first, then the saved loadouts it still holds, in their order.
// From 13.20 a slot whose loadout was deleted stays, as null (leaveNullSlot, below); an earlier build's list closes up.
const loadoutsOf = (profile, itemId, isTemplate) => [itemId, ...(Array.isArray(profile.stats.attributes.loadouts) ? profile.stats.attributes.loadouts : [])
  .filter((id) => id !== itemId)
  .map((id, at, all) => (typeof id === "string" && isTemplate(profile.items[id]?.templateId) && all.indexOf(id) === at ? id : null))
  .filter((id) => id !== null || hasRandomLoadoutFlag())];
const heldLoadouts = (loadouts) => (loadouts ?? []).filter((id) => typeof id === "string");
// From 12.21 the stat last_applied_loadout names one of them (or "random"): its client reads it into
// UFortMcpProfileSubgame::LastAppliedLoadout (+0x2D0, null for an id that isn't a held locker, 0x...5F7DB660), and the
// locker's new-preset button (0x...62089C10) reads LastAppliedLoadout's locker_name (+192) with no null check before it
// sends CopyCosmeticLoadout(0, count, "PRESET {n}"), so a profile without one closes the game there (Core-Backend #539).
// Epic's profiles name the worn locker (Horizon-Backend's 26.20 athena: last_applied_loadout = loadouts[0]).
// "random" picks only among two loadouts or more; with fewer the client looks it up as an item id.
// 13.20 has the stat use_random_loadout for it (below), and last_applied_loadout is always an item id there; an account that goes
// between the builds keeps its choice in the stat the build reads.
const lastAppliedLoadoutOf = (attributes, wanted) => {
  if (!hasRandomLoadoutFlag() && wantsRandomLoadout(attributes) && wanted.length >= 2) return randomLoadout;
  const last = attributes.last_applied_loadout;
  return typeof last === "string" && wanted.includes(last) ? last : wanted[0];
};
const wantsRandomLoadout = (attributes) => attributes.last_applied_loadout === randomLoadout || attributes.use_random_loadout === true;
// The use_random_loadout a profile should have: the choice from 13.20, false on an earlier build that finds it on (undefined: leave it).
const randomFlagOf = (attributes) => (hasRandomLoadoutFlag() ? wantsRandomLoadout(attributes)
  : attributes.use_random_loadout === true ? false : attributes.use_random_loadout);
function settleLoadouts(tracker, itemId, isTemplate) {
  const { attributes } = tracker.profile.stats;
  const wanted = loadoutsOf(tracker.profile, itemId, isTemplate);
  if (JSON.stringify(attributes.loadouts) !== JSON.stringify(wanted)) tracker.setStat("loadouts", wanted);
  if (attributes.active_loadout_index !== 0) tracker.setStat("active_loadout_index", 0);
  if (!hasSavedLoadouts()) return;
  const lastApplied = lastAppliedLoadoutOf(attributes, wanted);
  const randomFlag = randomFlagOf(attributes);
  if (attributes.last_applied_loadout !== lastApplied) tracker.setStat("last_applied_loadout", lastApplied);
  if (attributes.use_random_loadout !== randomFlag) tracker.setStat("use_random_loadout", randomFlag);
}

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

// The account's locker: the stat loadouts' first (from 12.21 the others are its saved loadouts, below), else the first held.
const heldLockerId = (profile) => workingLockerId(profile, isCosmeticLockerTemplate);

export function cosmeticLockerNeedsSettling(profile) {
  if (!hasCosmeticLockers()) return false;
  const itemId = heldLockerId(profile);
  const { attributes } = profile.stats;
  if (!itemId || !Array.isArray(attributes.loadouts) || attributes.loadouts[0] !== itemId || attributes.active_loadout_index !== 0
    || attributes.loadouts.length !== loadoutsOf(profile, itemId, isCosmeticLockerTemplate).length
    || (hasSavedLoadouts() && (attributes.last_applied_loadout !== lastAppliedLoadoutOf(attributes, attributes.loadouts)
      || attributes.use_random_loadout !== randomFlagOf(attributes)))) return true;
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
  settleLoadouts(tracker, itemId, isCosmeticLockerTemplate);
}

// The locker a command names (its item id): the account's one.
export function lockerItemOf(tracker, lockerItem) {
  const itemId = heldLockerId(tracker.profile);
  if (!itemId || String(lockerItem ?? "").toLowerCase() !== itemId.toLowerCase()) {
    throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No cosmetic locker ${lockerItem}`, [String(lockerItem)]);
  }
  return itemId;
}

// SetCosmeticLockerName names the locker item its lockerItem is. Before 12.21 that is the account's one locker; from 12.21
// the locker screen's preset grid renames a saved loadout by its own item id (LoadoutLockerItems[n], not the worn
// loadouts[0]), so any of the profile's stat loadouts is one: Core answered the grid's rename item_not_found (Core-Backend #560).
export function setCosmeticLockerName(tracker, lockerItem, name, lockerOf = lockerItemOf) {
  const loadouts = hasSavedLoadouts() && Array.isArray(tracker.profile.stats.attributes.loadouts) ? tracker.profile.stats.attributes.loadouts : [];
  const saved = loadouts.slice(1).find((id) => typeof id === "string" && id.toLowerCase() === String(lockerItem ?? "").toLowerCase()
    && tracker.profile.items[id]);
  const itemId = saved ?? lockerOf(tracker, lockerItem);
  const lockerName = typeof name === "string" ? name.slice(0, 64) : "";
  if (tracker.profile.items[itemId].attributes.locker_name !== lockerName) tracker.setItemAttribute(itemId, "locker_name", lockerName);
}

// SetActiveLoadoutIndex: one of the stat loadouts' lockers. Before 12.21 Core keeps one, so only 0 is one; from 12.21 an
// index past 0 is a saved loadout, worn as CopyCosmeticLoadout(index, 0) wears it (below), the locker staying the active one.
export function setActiveLoadoutIndex(tracker, index, apply = null) {
  const loadouts = tracker.profile.stats.attributes.loadouts;
  if (!Number.isInteger(index) || !Array.isArray(loadouts) || index < 0 || index >= loadouts.length) {
    throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No loadout ${index}`, [String(index)]);
  }
  if (index > 0 && apply && hasSavedLoadouts()) {
    apply(index);
    return;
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

const heldStwLockerId = (profile) => workingLockerId(profile, isStwLockerTemplate);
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
  settleLoadouts(tracker, itemId, isStwLockerTemplate);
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

// Update v12.20's locker loadouts (saved loadouts): its SDK (12.21's, CL-12353830; Core has no 12.20 copy) adds
// UFortMcpProfileSubgame::CopyCosmeticLoadout {sourceIndex, targetIndex, optNewNameForTarget}, DeleteCosmeticLoadout
// {index, fallbackLoadoutIndex} and SetRandomCosmeticLoadout {}, and the stat last_applied_loadout. 12.21's exe (imagebase
// 0xffff80095d730000) reads the profile in 0x...5F7DB660: loadouts into LoadoutLockerItems and active_loadout_index as
// 12.10 did (0x...5F7F25E0), then last_applied_loadout, the LastAppliedLoadout locker item; when it is "random" and there are
// two loadouts or more, the loadout worn is one of loadouts[1..] with the lowest use_count (UFortCosmeticLockerItem +240),
// picked at random among those. So loadouts[0] is the locker the player edits and the others are the saved ones.
// 🟡 Epic's service isn't in the client: saving is a copy from 0 to a saved index (a new one at the end), wearing one a copy
// to 0 that names it in last_applied_loadout; Core keeps active_loadout_index 0, the locker's slots mirroring the athena
// favorite_* stats every gameserver reads.
const firstSavedLoadoutsBuild = 12353830;
export const hasSavedLoadouts = () => Number(currentBuild()) >= firstSavedLoadoutsBuild;
export const randomLoadout = "random";
const maxSavedLoadouts = 100;
// 13.20 (CL-13777676; 13.00 has 12.21's commands) drops SetActiveLoadoutIndex, and its exe (imagebase 0xffff80087c5e0000) reads the
// profile in 0x...7ECB04D0: a loadouts entry that is null is an empty slot of the preset grid (0x...7ECC8070), last_applied_loadout is
// only an item id, and the new stat use_random_loadout (a bool) turns the random pick on when more than two loadouts are held: the
// lowest use_count, the locker (0) among them only while its slots differ from the last applied loadout's. Its commands:
// SetRandomCosmeticLoadoutFlag {random} in SetRandomCosmeticLoadout's place, DeleteCosmeticLoadout {index, fallbackLoadoutIndex,
// leaveNullSlot} (the grid sends true, 0x...8181ACB0) and SetCosmeticLockerSlot's optLockerUseCountOverride: the last applied
// loadout's use_count, for the locker, -1 for none (0x...7ECCF950).
const firstRandomFlagBuild = 13777676;
export const hasRandomLoadoutFlag = () => Number(currentBuild()) >= firstRandomFlagBuild;

const invalid = (message, vars = []) => {
  throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", message, vars.map(String));
};
const copiedAttributes = (attributes) => ({
  locker_slots_data: structuredClone(attributes.locker_slots_data ?? { slots: {} }),
  banner_icon_template: typeof attributes.banner_icon_template === "string" ? attributes.banner_icon_template : "",
  banner_color_template: typeof attributes.banner_color_template === "string" ? attributes.banner_color_template : ""
});

// CopyCosmeticLoadout: the source's slots and banner onto the target (targetIndex = the count makes a new saved loadout),
// optNewNameForTarget its name when given. A copy onto the locker (0) wears the source: onWorn(tracker) brings the
// account's loadout to the locker, and last_applied_loadout names the source.
export function copyCosmeticLoadout(tracker, isTemplate, sourceIndex, targetIndex, newName, onWorn = () => {}) {
  const loadouts = tracker.profile.stats.attributes.loadouts ?? [];
  if (!Number.isInteger(sourceIndex) || typeof loadouts[sourceIndex] !== "string") invalid(`No loadout ${sourceIndex}`, [sourceIndex]);
  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > loadouts.length || targetIndex >= maxSavedLoadouts) {
    invalid(`No loadout ${targetIndex}`, [targetIndex]);
  }
  if (sourceIndex === targetIndex) return;
  const source = tracker.profile.items[loadouts[sourceIndex]];
  const copied = copiedAttributes(source.attributes);
  const name = typeof newName === "string" && newName ? newName.slice(0, 64) : null;
  if (typeof loadouts[targetIndex] !== "string") {
    const itemId = crypto.randomUUID();
    tracker.addItem(itemId, { templateId: source.templateId, attributes: { locker_name: name ?? "", ...copied, use_count: 0, item_seen: true,
      favorite: false }, quantity: 1 });
    tracker.setStat("loadouts", targetIndex === loadouts.length ? [...loadouts, itemId] : loadouts.map((id, at) => (at === targetIndex ? itemId : id)));
    return;
  }
  const targetId = loadouts[targetIndex];
  const held = tracker.profile.items[targetId].attributes;
  for (const [attribute, value] of Object.entries(copied)) {
    if (JSON.stringify(held[attribute]) !== JSON.stringify(value)) tracker.setItemAttribute(targetId, attribute, value);
  }
  if (name !== null && held.locker_name !== name) tracker.setItemAttribute(targetId, "locker_name", name);
  if (targetIndex === 0) {
    // 🟡 Picking one ends the random pick, as naming it in last_applied_loadout does before 13.20.
    if (tracker.profile.stats.attributes.use_random_loadout === true) tracker.setStat("use_random_loadout", false);
    if (tracker.profile.stats.attributes.last_applied_loadout !== loadouts[sourceIndex]) tracker.setStat("last_applied_loadout", loadouts[sourceIndex]);
    onWorn(tracker);
  }
}

// DeleteCosmeticLoadout: a saved loadout (never the locker, 0) goes; fallbackLoadoutIndex is the active one after it, for
// a client whose active one it was (Core's stays 0, which last_applied_loadout then names, as settleLoadouts keeps it).
// leaveNullSlot (13.20's) keeps the others in their slots.
export function deleteCosmeticLoadout(tracker, index, leaveNullSlot = false) {
  const loadouts = tracker.profile.stats.attributes.loadouts ?? [];
  if (!Number.isInteger(index) || index < 1 || typeof loadouts[index] !== "string") invalid(`No saved loadout ${index}`, [index]);
  const itemId = loadouts[index];
  tracker.removeItem(itemId);
  tracker.setStat("loadouts", leaveNullSlot && hasRandomLoadoutFlag() ? loadouts.map((id, at) => (at === index ? null : id))
    : loadouts.filter((_, at) => at !== index));
  if (tracker.profile.stats.attributes.last_applied_loadout === itemId) tracker.setStat("last_applied_loadout", loadouts[0]);
}

// The saved loadout a "random" profile wears next, as 12.21's client picks it: the lowest use_count (🟡 Core takes the first
// of a tie, the client a random one).
const nextRandomIndex = (tracker) => {
  const loadouts = tracker.profile.stats.attributes.loadouts ?? [];
  let best = -1;
  for (let at = 1; at < loadouts.length; at++) {
    if (typeof loadouts[at] !== "string") continue;
    const uses = tracker.profile.items[loadouts[at]]?.attributes?.use_count ?? 0;
    if (best < 0 || uses < (tracker.profile.items[loadouts[best]]?.attributes?.use_count ?? 0)) best = at;
  }
  return best;
};
const wearRandom = (tracker, onWorn) => {
  const index = nextRandomIndex(tracker);
  if (index < 1) return;
  const loadouts = tracker.profile.stats.attributes.loadouts;
  const copied = copiedAttributes(tracker.profile.items[loadouts[index]].attributes);
  const held = tracker.profile.items[loadouts[0]].attributes;
  for (const [attribute, value] of Object.entries(copied)) {
    if (JSON.stringify(held[attribute]) !== JSON.stringify(value)) tracker.setItemAttribute(loadouts[0], attribute, value);
  }
  if (hasRandomLoadoutFlag() && tracker.profile.stats.attributes.last_applied_loadout !== loadouts[index]) {
    tracker.setStat("last_applied_loadout", loadouts[index]);
  }
  onWorn(tracker);
};

// SetRandomCosmeticLoadout: last_applied_loadout "random", and the locker wears the saved loadout the client shows.
export function setRandomCosmeticLoadout(tracker, onWorn = () => {}) {
  if (heldLoadouts(tracker.profile.stats.attributes.loadouts).length < 2) invalid("No saved loadout to pick from");
  if (tracker.profile.stats.attributes.last_applied_loadout !== randomLoadout) tracker.setStat("last_applied_loadout", randomLoadout);
  wearRandom(tracker, onWorn);
}

// SetRandomCosmeticLoadoutFlag: use_random_loadout; on, the locker wears the saved loadout the client shows (from two saved ones, as the
// client's own pick), off, it keeps what it wears.
export function setRandomCosmeticLoadoutFlag(tracker, random, onWorn = () => {}) {
  if (typeof random !== "boolean") invalid(`random must be true or false, not ${random}`, [random]);
  const { attributes } = tracker.profile.stats;
  if (attributes.use_random_loadout !== random) tracker.setStat("use_random_loadout", random);
  if (random && heldLoadouts(attributes.loadouts).length > 2) wearRandom(tracker, onWorn);
}

// SetCosmeticLockerSlot's optLockerUseCountOverride: the edited locker counts as the loadout it was, in the random pick.
export function overrideLockerUseCount(tracker, itemId, useCount) {
  if (!hasRandomLoadoutFlag() || !Number.isInteger(useCount) || useCount < 0) return;
  if (tracker.profile.items[itemId].attributes.use_count !== useCount) tracker.setItemAttribute(itemId, "use_count", useCount);
}

// After a Battle Royale match (EndBattleRoyaleGame): a "random" profile's worn saved loadout counts the match, and the
// locker wears the next one.
export function advanceRandomLoadout(tracker, onWorn = () => {}) {
  const { attributes } = tracker.profile.stats;
  if (!hasSavedLoadouts() || !wantsRandomLoadout(attributes)) return;
  if (hasRandomLoadoutFlag() && heldLoadouts(attributes.loadouts).length <= 2) return;
  const worn = hasRandomLoadoutFlag() ? attributes.loadouts.indexOf(attributes.last_applied_loadout) : -1;
  const index = worn > 0 ? worn : nextRandomIndex(tracker);
  if (index < 1) return;
  const itemId = attributes.loadouts[index];
  tracker.setItemAttribute(itemId, "use_count", (tracker.profile.items[itemId].attributes.use_count ?? 0) + 1);
  wearRandom(tracker, onWorn);
}

// The athena locker worn from a saved loadout: its slots become the account's favorite_* stats (each slot's ids as the stat
// holds them), the stats every build and gameserver read; its banner the account's first (profiles/banner.js setBanner).
export function wearAthenaLocker(tracker) {
  const { attributes } = tracker.profile.stats;
  const held = tracker.profile.items[attributes.loadouts[0]].attributes;
  for (const [category, stat] of Object.entries(lockerSlots)) {
    const items = held.locker_slots_data?.slots?.[category]?.items;
    if (!Array.isArray(items)) continue;
    const value = Array.isArray(attributes[stat])
      ? attributes[stat].map((id, at) => (typeof items[at] === "string" ? items[at] : id))
      : (typeof items[0] === "string" ? items[0] : attributes[stat]);
    if (JSON.stringify(attributes[stat]) !== JSON.stringify(value)) tracker.setStat(stat, value);
  }
  settleCosmeticLocker(tracker);
}
export function wearAthenaLoadout(session) {
  const tracker = session.profile("athena");
  const held = tracker.profile.items[tracker.profile.stats.attributes.loadouts[0]].attributes;
  setBanner(session, held.banner_icon_template, held.banner_color_template);
  wearAthenaLocker(tracker);
}
// A Battle Royale match's end (services/fortnite/battleroyale.js, in the match's build) for a "random" athena profile.
export const advanceRandomAthenaLoadout = (session) => {
  if (hasSavedLoadouts() && session.hasProfile("athena")) advanceRandomLoadout(session.profile("athena"), () => wearAthenaLoadout(session));
};
export const isStwCosmeticLockerTemplate = (templateId) => isStwLockerTemplate(templateId);
