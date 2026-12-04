import { McpError } from "../../../errors.js";

// UFortMcpProfileCampaign::SetHeroCosmeticVariants {heroItem, outfitVariants, backblingVariants} (first in 11.20, CL-10297577): the styles
// of the outfit and back bling a Save the World hero wears, each [{channel, active, owned}] (FMcpVariantReader). The client reads them
// back from the hero item's attributes of the same names (UFortHero OutfitVariants and BackblingVariants, 11.20's SDK), which
// UFortHero::UpdateVariantData takes for the hero's look. Names are read without case; 🟡 in lower case, as the item's others.
const maxVariants = 16;
const text = (value) => typeof value === "string" && value.length <= 128;
function variantsOf(list, name) {
  if (!Array.isArray(list) || list.length > maxVariants || !list.every((entry) => entry && text(entry.channel) && text(entry.active)
    && (entry.owned === undefined || (Array.isArray(entry.owned) && entry.owned.length <= 128 && entry.owned.every(text))))) {
    throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `${name} isn't a list of styles`);
  }
  return list.map(({ channel, active, owned = [] }) => ({ channel, active, owned }));
}

export function setHeroCosmeticVariants({ req, session }) {
  const { heroItem, outfitVariants = [], backblingVariants = [] } = req.body ?? {};
  const tracker = session.profile("profile0");
  const item = typeof heroItem === "string" && Object.hasOwn(tracker.profile.items, heroItem) && tracker.profile.items[heroItem];
  if (!item || !item.templateId.toLowerCase().startsWith("hero:")) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No hero ${heroItem}`);
  const styles = { outfitvariants: variantsOf(outfitVariants, "outfitVariants"), backblingvariants: variantsOf(backblingVariants, "backblingVariants") };
  for (const [name, value] of Object.entries(styles)) tracker.setItemAttribute(heroItem, name, value);
}
