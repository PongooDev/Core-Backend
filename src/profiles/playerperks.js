import { activeEventFlags } from "../events/events.js";
import { athenaPlayerPerks } from "../gamedata/athena.js";

// 12.20's Spy Games factions (Core-Backend #518): the athena profile's two faction items of the build's data
// (UFortPlayerPerksItemDefinition, PlayerTech:PTID_SpyTeam_01 GHOST and _02 SHADOW; EFortItemType::PlayerTech, 39, the type
// the client asks its profile for). 12.21's client reads its faction's tech from them:
// - the lobby's tech screen (USpatialFactionProgressScreen) shows tier N's tech earned when the item's level is at least N,
//   tier 1 being the starter tech (PlayerPerkLevels[0]), so an item's level 1 (UFortAccountItem's own default) is the starter
//   tech and nothing more;
// - the HQ computer's alert (UFortBangCheckComponent_Faction) stays while there is no such item, none is the favorite or one
//   is unseen; the faction is the favorite one, which the faction choice and Swap set with SetItemFavoriteStatus;
// - in a match, AFortAthenaMutator_Infiltration::GetAvailablePerksForPlayer wants both items and the favorite's faction.
// Epic's profiles held both from Update v12.20 on; the grant itself is a best guess (none of the client's requests asks for
// them), so Core gives the missing ones at athena setup, unseen and with no faction chosen. A match's faction XP levels the
// chosen faction's item (addFactionXp below), and the gameserver hands its round the tech up to that level (12.21
// UFortControllerComponent_PerkSystem::CacheRoundStartInfo reads the favorite item's level).
const missingPlayerPerks = (profile) => {
  const held = new Set(Object.values(profile.items).map((item) => String(item.templateId).toLowerCase()));
  return Object.keys(athenaPlayerPerks()).filter((templateId) => !held.has(templateId.toLowerCase()));
};

// Held faction items whose earned_xp isn't the XP into their level (998b41c8 to this change stored the faction's XP over
// all its levels there): by item id, the value it should hold.
const misreadEarnedXp = (profile) => {
  const factions = new Set(Object.keys(athenaPlayerPerks()).map((templateId) => templateId.toLowerCase()));
  return Object.entries(profile.items).filter(([, item]) => factions.has(String(item.templateId).toLowerCase())
    && (Number(item.attributes?.earned_xp) || 0) !== (Number(item.attributes?.xp) || 0))
    .map(([itemId, item]) => [itemId, Number(item.attributes?.xp) || 0]);
};

export const playerPerksNeedSettling = (profile) => missingPlayerPerks(profile).length > 0 || misreadEarnedXp(profile).length > 0;

export function settlePlayerPerks(tracker) {
  for (const templateId of missingPlayerPerks(tracker.profile)) {
    tracker.addItem(templateId, { templateId, attributes: { level: 1, xp: 0, earned_xp: 0, previous_level: 1, item_seen: 0, favorite: 0 },
      quantity: 1 });
  }
  for (const [itemId, xp] of misreadEarnedXp(tracker.profile)) tracker.setItemAttribute(itemId, "earned_xp", xp);
}

// A match's faction XP (Spy Games): its accolades' secondaryXp of the faction's SecondaryXpSource type (Accolade.Metadata.
// SecondaryXp.Faction, 1 per accolade: the round wins, eliminations and intel the match gave), each times its count, go to
// the chosen faction's item, as the match's end did on Epic's MCP. It levels on its XpCurve (Athena_Season12_Intel, 5 XP a
// level) up to the highest LevelCap that holds: one with no EventFlag always, one with a flag while the build serves it
// (EventFlag.LTE_TechRelease_12.20_HF, 18, is served on all of 12.21, events/events.js). earned_xp (UFortPlayerPerksItem
// +0xE8) is the XP into the item's level, what is left after the levels it paid for (CoreV2 #1100): 12.21's client reads it
// so, the tech screen's next tier filling earned_xp / XpToNextLevel(level) (0xffff8009623c7eb0) and
// UFortControllerComponent_PerkSystem::CacheRoundStartInfo costing each next level as the curve's sum less earned_xp
// (0xffff80095f15a750). xp (UFortAccountItem's XP) holds the same; previous_level is the level before the match (the tech
// screen's new-tech reveal), a best guess, no client request names it. Returns the XP given.
export function addFactionXp(session, accolades) {
  const factions = athenaPlayerPerks();
  if (!Object.keys(factions).length || !Array.isArray(accolades)) return 0;
  const tracker = session.profile("athena");
  const [itemId, item] = Object.entries(tracker.profile.items).find(([, entry]) => entry.attributes?.favorite
    && factions[Object.keys(factions).find((templateId) => templateId.toLowerCase() === String(entry.templateId).toLowerCase())]) ?? [];
  if (!itemId) return 0;
  const faction = factions[Object.keys(factions).find((templateId) => templateId.toLowerCase() === item.templateId.toLowerCase())];
  const gained = accolades.reduce((sum, accolade) => sum + (Array.isArray(accolade?.secondaryXp) ? accolade.secondaryXp : [])
    .filter((entry) => entry?.type === faction.secondaryXpSource && Number.isInteger(entry.xp) && entry.xp > 0)
    .reduce((xp, entry) => xp + entry.xp * Math.max(Number(accolade.count) || 0, 0), 0), 0);
  if (!(gained > 0) || !faction.secondaryXpSource) return 0;
  const flags = new Set(activeEventFlags().map((flag) => flag.toLowerCase()));
  const caps = (faction.levelCaps ?? []).filter(({ eventFlag }) => !eventFlag || flags.has(eventFlag.toLowerCase())).map(({ levelCap }) => levelCap);
  const top = Math.min(caps.length ? Math.max(...caps) : faction.maxLevel, faction.maxLevel || Number.MAX_SAFE_INTEGER);
  const curve = faction.xpToNextLevel ?? [];
  const { attributes } = item;
  const before = Math.max(Number(attributes.level) || 1, 1);
  let level = before;
  let xp = (Number(attributes.xp) || 0) + gained;
  while (level < top && curve[level - 1] > 0 && xp >= curve[level - 1]) {
    xp -= curve[level - 1];
    level += 1;
  }
  tracker.setItemAttribute(itemId, "earned_xp", xp);
  tracker.setItemAttribute(itemId, "xp", xp);
  tracker.setItemAttribute(itemId, "previous_level", before);
  if (level !== before) tracker.setItemAttribute(itemId, "level", level);
  return gained;
}
