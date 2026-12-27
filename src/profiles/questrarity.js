import { currentBuild } from "../builds/context.js";
import { getAthenaQuest } from "../gamedata/athena.js";

// The rarity a quest shows in the lobby (Core-Backend #603). From 15.00 (CL-14835335) a quest item's isn't its definition's: UFortQuestItem::GetRarity
// (0x2C401B0, vtable 0x74B73B8 +0x418) returns the item's own quest_rarity (+0x110, EFortRarity, new in 15.00), which is 0, Common's grey, when the
// profile doesn't send it. So it goes out with each of athena's quests, as the definition has it, and isn't saved: a held quest has it at the next login.
// The data leaves out the definition's default, Uncommon: 15.00's "_uc_" quests have none written, its "_c_" ones Common.
// 🟡 The extractor writes no rarity for quests outside the season's own folders, which go out as Uncommon too.
const firstBuild = 14835335;
// The data has a definition's rarity by its earlier name (tools/extractor RarityNames; 15.00's own season quests by the name of now).
const rarityNames = { Handmade: "Common", Ordinary: "Uncommon", Sturdy: "Rare", Quality: "Epic", Fine: "Legendary" };
export const questRarityOf = ({ rarity }) => rarityNames[rarity] ?? rarity ?? "Uncommon";
const hasQuestRarity = () => Number(currentBuild()) >= firstBuild;

function withRarity(item) {
  const [type, id] = String(item?.templateId ?? "").split(":");
  const quest = type.toLowerCase() === "quest" ? getAthenaQuest(id ?? "") : undefined;
  return quest ? { ...item, attributes: { ...item.attributes, quest_rarity: questRarityOf(quest).toLowerCase() } } : item;
}

// athena as fullProfile gives it, and its changes, as the requesting build reads them.
export const questRarityProfile = (profile) => (hasQuestRarity()
  ? { ...profile, items: Object.fromEntries(Object.entries(profile.items).map(([itemId, item]) => [itemId, withRarity(item)])) } : profile);
export const questRarityChanges = (changes) => (hasQuestRarity()
  ? changes.map((change) => (change.changeType === "itemAdded" ? { ...change, item: withRarity(change.item) } : change)) : changes);
