import { getNodeByTemplateId, nodeTemplateId } from "../gamedata/homebase.js";

export function heldQuantity(profile, templateId) {
  return Object.values(profile.items)
    .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
    .reduce((total, item) => total + item.quantity, 0);
}

// Takes quantity of a template from the stacks that hold it, in order, removing the ones it empties. The caller checked
// heldQuantity first.
export function takeQuantity(tracker, templateId, quantity) {
  let left = quantity;
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    if (left <= 0) break;
    if (item.templateId.toLowerCase() !== templateId.toLowerCase()) continue;
    const taken = Math.min(left, item.quantity);
    left -= taken;
    if (item.quantity - taken > 0) tracker.setQuantity(itemId, item.quantity - taken);
    else tracker.removeItem(itemId);
  }
}

// The client's rule: a node is owned when profile0 holds HomebaseNode:<lowercase node id>.
export function ownsNode(profile, nodeId) {
  return heldQuantity(profile, nodeTemplateId(nodeId)) > 0;
}

// UHomeBaseContext::GetTotalSkillPointsEarned (1.7.2 sub_6A7C10, Cert sub_61E040): the skill point tokens held
// (DefaultGameData SkillPointItemDef, counted by template) plus that token's cost of every node the profile owns.
export function totalSkillPointsEarned(profile, skillPointItem) {
  const wanted = skillPointItem.toLowerCase();
  let total = heldQuantity(profile, skillPointItem);
  for (const item of Object.values(profile.items)) {
    if (!item.templateId.toLowerCase().startsWith("homebasenode:")) continue;
    for (const cost of getNodeByTemplateId(item.templateId)?.cost ?? []) {
      if (cost.templateId.toLowerCase() === wanted) total += cost.quantity;
    }
  }
  return total;
}
