import { McpError } from "../../../errors.js";
import { equipCustomization } from "../../../profiles/athena.js";
import { setBanner } from "../../../profiles/banner.js";
import { lockerCategoryOf, lockerItemOf, setActiveLoadoutIndex as pickLoadout, setCosmeticLockerName as nameLocker, settleCosmeticLocker }
  from "../../../profiles/cosmeticlocker.js";

// 12.00's (CL-11556442) locker commands on the account's CosmeticLocker item (profiles/cosmeticlocker.js, CoreV2 #1002).
// A slot is equipped as EquipBattleRoyaleCustomization did (profiles/athena.js equipCustomization: the item must be the
// player's and of the slot's type, "" is the slot's default, slotIndex one of the emote or wrap slots, -1 every wrap slot;
// variantUpdates the item's styles), then the locker item follows the slots.
const equipSlot = (session, category, itemToSlot, slotIndex, variantUpdates) => {
  const slot = lockerCategoryOf(category);
  if (!slot) throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No locker slot ${category}`, [String(category)]);
  equipCustomization(session, slot, itemToSlot, slotIndex, variantUpdates);
};

// UFortMcpProfileAthena::SetCosmeticLockerSlot {lockerItem, category, itemToSlot, slotIndex, variantUpdates}.
export function setCosmeticLockerSlot({ req, session }) {
  const tracker = session.profile("athena");
  lockerItemOf(tracker, req.body?.lockerItem);
  const { category, itemToSlot, slotIndex, variantUpdates } = req.body ?? {};
  equipSlot(session, category, itemToSlot, Number.isInteger(slotIndex) ? slotIndex : 0, Array.isArray(variantUpdates) ? variantUpdates : []);
  settleCosmeticLocker(tracker);
}

// UFortMcpProfileAthena::SetCosmeticLockerSlots {lockerItem, loadoutData: [{slotName, itemToSlot, indexWithinSlot}]}:
// several slots at once, all or none.
export function setCosmeticLockerSlots({ req, session }) {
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
export function setCosmeticLockerBanner({ req, session }) {
  const tracker = session.profile("athena");
  lockerItemOf(tracker, req.body?.lockerItem);
  setBanner(session, req.body?.bannerIconTemplateName, req.body?.bannerColorTemplateName);
  settleCosmeticLocker(tracker);
}

// UFortMcpProfileAthena::SetCosmeticLockerName {lockerItem, name}.
export function setCosmeticLockerName({ req, session }) {
  nameLocker(session.profile("athena"), req.body?.lockerItem, req.body?.name);
}

// UFortMcpProfileAthena::SetActiveLoadoutIndex {index}.
export function setActiveLoadoutIndex({ req, session }) {
  pickLoadout(session.profile("athena"), req.body?.index);
}
