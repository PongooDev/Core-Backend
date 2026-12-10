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
// them), so Core gives the missing ones at athena setup, unseen and with no faction chosen. Faction XP (earned_xp, the
// accolades' Accolade.Metadata.SecondaryXp.Faction) isn't counted, so levels past 1 aren't reached.
const missingPlayerPerks = (profile) => {
  const held = new Set(Object.values(profile.items).map((item) => String(item.templateId).toLowerCase()));
  return Object.keys(athenaPlayerPerks()).filter((templateId) => !held.has(templateId.toLowerCase()));
};

export const playerPerksNeedSettling = (profile) => missingPlayerPerks(profile).length > 0;

export function settlePlayerPerks(tracker) {
  for (const templateId of missingPlayerPerks(tracker.profile)) {
    tracker.addItem(templateId, { templateId, attributes: { level: 1, xp: 0, earned_xp: 0, previous_level: 1, item_seen: 0, favorite: 0 },
      quantity: 1 });
  }
}
