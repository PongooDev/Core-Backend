// Items tied to an outfit or a win, without that (Core-Backend #586, the admin panel's switch exclusiveItems, off by default).
// Read in 15.30 (CL-15341163); the name is in 14.00's (CL-14211474) exe and every one after it, and not in 13.40's.
// ItemAccess.ForcedMontageAccess is the game's own ("the local player can always access montages that have their access
// restricted", registered at 0x5C1C20, default 0). With it on,
//  - UFortMontageItemDefinitionBase::CanActivateMontageItem (0x25A2060) lets an emote with the tag
//    Emote.ActivationCondition.RequiresVictoryRoyale (EID_HightowerDate, Doctor Doom's throne) play without the match won, and
//    CanAccessMontageItem (0x25A1F00) those an Awakening challenge opens;
//  - CoreV2's server, which gets the same file, keeps the gliders and pickaxes with ExclusiveRequiresOutfitTags (Doctor Doom's
//    glider, Mjolnir) whatever the outfit is (AFortPlayerControllerAthena::RestoreOutfitLockedCosmetics). The lobby still shows
//    the default one: the client asks for the outfit there itself.
export const exclusiveItemsBuild = 14211474;
export const hasExclusiveItems = (changelist) => Number(changelist) >= exclusiveItemsBuild;

// DefaultEngine.ini's console variables for the build with the switch on, "" elsewhere.
export function exclusiveItemsEngineSection(changelist, enabled) {
  return enabled === true && hasExclusiveItems(changelist) ? ["[ConsoleVariables]", "ItemAccess.ForcedMontageAccess=1", ""].join("\r\n") : "";
}
