import { McpError } from "../../../errors.js";
import { equipCustomization, lockerSlotItem } from "../../../profiles/athena.js";
import { setBanner } from "../../../profiles/banner.js";
import { applyVariantUpdates } from "../../../profiles/variants.js";
import { copyCosmeticLoadout as copyLoadout, deleteCosmeticLoadout as deleteLoadout, hasSavedLoadouts, hasStwCosmeticLockers,
  isCosmeticLockerTemplate, isStwCosmeticLockerTemplate, lockerCategoryOf, lockerItemOf, setActiveLoadoutIndex as pickLoadout,
  overrideLockerUseCount, setCosmeticLockerName as nameLocker, setRandomCosmeticLoadout as pickRandom,
  setRandomCosmeticLoadoutFlag as pickRandomFlag, setStwLockerBanner, setStwLockerSlot, settleCosmeticLocker,
  settleStwCosmeticLocker, stwLockerCategoryOf, stwLockerItemOf, wearAthenaLoadout } from "../../../profiles/cosmeticlocker.js";

// 12.00's (CL-11556442) locker commands on the account's CosmeticLocker item (profiles/cosmeticlocker.js, CoreV2 #1002).
// A slot is equipped as EquipBattleRoyaleCustomization did (profiles/athena.js equipCustomization: the item must be the
// player's and of the slot's type, "" is the slot's default, slotIndex one of the emote or wrap slots, -1 every wrap slot;
// variantUpdates the item's styles), then the locker item follows the slots.
const equipSlot = (session, category, itemToSlot, slotIndex, variantUpdates) => {
  const slot = lockerCategoryOf(category);
  if (!slot) throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No locker slot ${category}`, [String(category)]);
  equipCustomization(session, slot, itemToSlot, slotIndex, variantUpdates);
};

// From 12.10 (CL-11883027) the commands are UFortMcpProfileSubgame's: on campaign (profile0 here, profileId) they change Save the
// World's locker (profiles/cosmeticlocker.js), whose slots take athena's items as the Battle Royale locker's do, "" a blank slot
// (CosmeticLocker_StW's bCanBeBlank; the pickaxe's default instead).
const onStwLocker = (profileId) => profileId === "profile0" && hasStwCosmeticLockers();
const stwCategory = (category) => {
  const slot = stwLockerCategoryOf(category);
  if (!slot) throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No locker slot ${category}`, [String(category)]);
  return slot;
};
const stwSlotItem = (session, slot, itemToSlot) => lockerSlotItem(session, slot, itemToSlot, { blank: slot !== "Pickaxe" }).itemId;
function stwLocker(session) {
  settleStwCosmeticLocker(session);
  return session.profile("profile0");
}

// UFortMcpProfileAthena::SetCosmeticLockerSlot {lockerItem, category, itemToSlot, slotIndex, variantUpdates}, 13.20's with
// optLockerUseCountOverride.
export function setCosmeticLockerSlot({ req, session, profileId }) {
  if (onStwLocker(profileId)) {
    const tracker = stwLocker(session);
    const lockerId = stwLockerItemOf(tracker, req.body?.lockerItem);
    const { category, itemToSlot, slotIndex, variantUpdates } = req.body ?? {};
    const slot = stwCategory(category);
    const itemId = stwSlotItem(session, slot, itemToSlot);
    setStwLockerSlot(tracker, req.body.lockerItem, slot, itemId, Number.isInteger(slotIndex) ? slotIndex : 0);
    if (itemId) applyVariantUpdates(session, itemId, Array.isArray(variantUpdates) ? variantUpdates : []);
    overrideLockerUseCount(tracker, lockerId, req.body.optLockerUseCountOverride);
    return;
  }
  const tracker = session.profile("athena");
  const lockerId = lockerItemOf(tracker, req.body?.lockerItem);
  const { category, itemToSlot, slotIndex, variantUpdates } = req.body ?? {};
  equipSlot(session, category, itemToSlot, Number.isInteger(slotIndex) ? slotIndex : 0, Array.isArray(variantUpdates) ? variantUpdates : []);
  settleCosmeticLocker(tracker);
  overrideLockerUseCount(tracker, lockerId, req.body.optLockerUseCountOverride);
}

// UFortMcpProfileAthena::SetCosmeticLockerSlots {lockerItem, loadoutData: [{slotName, itemToSlot, indexWithinSlot}]}:
// several slots at once, all or none.
export function setCosmeticLockerSlots({ req, session, profileId }) {
  if (onStwLocker(profileId)) {
    const tracker = stwLocker(session);
    stwLockerItemOf(tracker, req.body?.lockerItem);
    const entries = (Array.isArray(req.body?.loadoutData) ? req.body.loadoutData : [])
      .map(({ slotName, itemToSlot, indexWithinSlot } = {}) => ({ slot: stwCategory(slotName), itemToSlot, indexWithinSlot }))
      .map(({ slot, itemToSlot, indexWithinSlot }) => ({ slot, itemId: stwSlotItem(session, slot, itemToSlot), indexWithinSlot }));
    for (const { slot, itemId, indexWithinSlot } of entries) {
      setStwLockerSlot(tracker, req.body.lockerItem, slot, itemId, Number.isInteger(indexWithinSlot) ? indexWithinSlot : 0);
    }
    return;
  }
  const tracker = session.profile("athena");
  lockerItemOf(tracker, req.body?.lockerItem);
  const loadoutData = Array.isArray(req.body?.loadoutData) ? req.body.loadoutData : [];
  for (const entry of loadoutData) {
    if (!lockerCategoryOf(entry?.slotName)) {
      throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No locker slot ${entry?.slotName}`, [String(entry?.slotName)]);
    }
  }
  for (const { slotName, itemToSlot, indexWithinSlot } of loadoutData) {
    equipSlot(session, slotName, itemToSlot, Number.isInteger(indexWithinSlot) ? indexWithinSlot : 0, []);
  }
  settleCosmeticLocker(tracker);
}

// UFortMcpProfileAthena::SetCosmeticLockerBanner {lockerItem, bannerIconTemplateName, bannerColorTemplateName}: 12.00's
// banner editor, in SetBattleRoyaleBanner's place (profiles/banner.js: one banner for profile0 and athena).
export function setCosmeticLockerBanner({ req, session, profileId }) {
  if (onStwLocker(profileId)) {
    const tracker = stwLocker(session);
    stwLockerItemOf(tracker, req.body?.lockerItem);
    // The same banner checks as athena's (the player's own icon and colour), kept on the locker; 🟡 the account's banner follows.
    setBanner(session, req.body?.bannerIconTemplateName, req.body?.bannerColorTemplateName);
    setStwLockerBanner(tracker, req.body.lockerItem, req.body?.bannerIconTemplateName, req.body?.bannerColorTemplateName);
    return;
  }
  const tracker = session.profile("athena");
  lockerItemOf(tracker, req.body?.lockerItem);
  setBanner(session, req.body?.bannerIconTemplateName, req.body?.bannerColorTemplateName);
  settleCosmeticLocker(tracker);
}

// UFortMcpProfileAthena::SetCosmeticLockerName {lockerItem, name}.
export function setCosmeticLockerName({ req, session, profileId }) {
  nameLocker(onStwLocker(profileId) ? stwLocker(session) : session.profile("athena"), req.body?.lockerItem, req.body?.name,
    onStwLocker(profileId) ? stwLockerItemOf : lockerItemOf);
}

// UFortMcpProfileAthena::SetActiveLoadoutIndex {index}; from 12.21 an index past 0 wears that saved loadout.
export function setActiveLoadoutIndex({ req, session, profileId }) {
  const { tracker, isTemplate, onWorn } = loadoutsOn(session, profileId);
  pickLoadout(tracker, req.body?.index, (index) => copyLoadout(tracker, isTemplate, index, 0, null, onWorn));
}

// 12.21's (CL-12353830) saved loadouts, UFortMcpProfileSubgame's (profiles/cosmeticlocker.js): on athena, or on campaign
// (profile0) Save the World's locker. Athena's worn loadout becomes the account's banner and favorite_* stats.
function loadoutsOn(session, profileId) {
  if (onStwLocker(profileId)) return { tracker: stwLocker(session), isTemplate: isStwCosmeticLockerTemplate, onWorn: () => {} };
  const tracker = session.profile("athena");
  settleCosmeticLocker(tracker);
  return { tracker, isTemplate: isCosmeticLockerTemplate, onWorn: () => wearAthenaLoadout(session) };
}
const savedLoadoutsOnly = (command) => {
  if (!hasSavedLoadouts()) throw new McpError("errors.com.epicgames.fortnite.operation_not_found", `${command} isn't this build's`, [command]);
};

// UFortMcpProfileSubgame::CopyCosmeticLoadout {sourceIndex, targetIndex, optNewNameForTarget}.
export function copyCosmeticLoadout({ req, session, profileId }) {
  savedLoadoutsOnly("CopyCosmeticLoadout");
  const { tracker, isTemplate, onWorn } = loadoutsOn(session, profileId);
  copyLoadout(tracker, isTemplate, req.body?.sourceIndex, req.body?.targetIndex, req.body?.optNewNameForTarget, onWorn);
}

// UFortMcpProfileSubgame::DeleteCosmeticLoadout {index, fallbackLoadoutIndex}, 13.20's with leaveNullSlot.
export function deleteCosmeticLoadout({ req, session, profileId }) {
  savedLoadoutsOnly("DeleteCosmeticLoadout");
  deleteLoadout(loadoutsOn(session, profileId).tracker, req.body?.index, req.body?.leaveNullSlot === true);
}

// UFortMcpProfileSubgame::SetRandomCosmeticLoadout {}, to 13.00.
export function setRandomCosmeticLoadout({ session, profileId }) {
  savedLoadoutsOnly("SetRandomCosmeticLoadout");
  const { tracker, onWorn } = loadoutsOn(session, profileId);
  pickRandom(tracker, onWorn);
}

// 13.20's (CL-13777676) UFortMcpProfileSubgame::SetRandomCosmeticLoadoutFlag {random}, in SetRandomCosmeticLoadout's place.
export function setRandomCosmeticLoadoutFlag({ req, session, profileId }) {
  savedLoadoutsOnly("SetRandomCosmeticLoadoutFlag");
  const { tracker, onWorn } = loadoutsOn(session, profileId);
  pickRandomFlag(tracker, req.body?.random, onWorn);
}
