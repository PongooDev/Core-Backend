import { McpError } from "../../../errors.js";

// 12.00's (CL-11556442) UFortMcpProfileAthena::SetHardcoreModifier sends {updates: [FHardcoreModifierUpdate {modifierId,
// bEnabled}]}: modifierId is the HardcoreModifier item's InstanceID (UFortPersistableItem +0x90), and the item keeps the
// choice in UFortHardcoreModifierItem.is_enabled (+0xE8), an athena item attribute. The frontend sends it with an empty
// list when the lobby loads (12.00 RVA 0x48DA5C0 builds an update per listed modifier, and calls the command even with
// none), and 0x21BF370 turns every enabled modifier off. Epic's answer was the profile update with those attributes.
// 🟡 An id that isn't one of the player's HardcoreModifier items is refused as item_not_found, as ClaimQuestReward's.
export function setHardcoreModifier({ req, profile, tracker }) {
  const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
  for (const update of updates) {
    const itemId = update?.modifierId;
    const item = typeof itemId === "string" ? profile.items[itemId] : undefined;
    if (!item || !String(item.templateId).toLowerCase().startsWith("hardcoremodifier:")) {
      throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No hardcore modifier ${itemId}`);
    }
  }
  for (const { modifierId, bEnabled } of updates) {
    const enabled = Boolean(bEnabled);
    if (Boolean(profile.items[modifierId].attributes?.is_enabled) !== enabled) tracker.setItemAttribute(modifierId, "is_enabled", enabled);
  }
}
