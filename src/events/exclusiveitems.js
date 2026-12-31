// Items tied to an outfit or a win, without that (Core-Backend #586, the admin panel's "Built-in Cosmetics with Any
// Outfit", settings builtInEmotes and exclusiveItems, off by default).
// Read in 15.30 (CL-15341163); the name is in 14.00's (CL-14211474) exe and every one after it, and not in 13.40's.
// ItemAccess.ForcedMontageAccess is the game's own ("the local player can always access montages that have their access
// restricted", registered at 0x5C1C20, default 0). With it on,
//  - UFortMontageItemDefinitionBase::CanActivateMontageItem (0x25A2060) lets an emote with the tag
//    Emote.ActivationCondition.RequiresVictoryRoyale (EID_HightowerDate, Doctor Doom's throne) play without the match won, and
//    CanAccessMontageItem (0x25A1F00) those an Awakening challenge opens;
//  - CoreV2's server, which gets the same file, keeps the gliders and pickaxes with ExclusiveRequiresOutfitTags (Doctor Doom's
//    glider, Mjolnir) whatever the outfit is (AFortPlayerControllerAthena::RestoreOutfitLockedCosmetics). The lobby still shows
//    the default one, and the locker its notes on the outfit: the client asks for the outfit there itself.
// The host may want the emotes alone (builtInEmotes on, exclusiveItems off): the variable is then 2, which the game takes as it does
// 1, and CoreV2's server keeps the gliders and pickaxes only at 1.
// CustomizationPicker.ShowTileAlertIcons (15.00's exe and later, registered in 15.30 at 0x902C00) is the locker grid's icon on an
// item the outfit doesn't go with (its one reader, 0x593DF70); off with the gliders and pickaxes. The equipped slot's icon
// (0x594CE50) and the item's text (0x597F700) have no such switch.
export const exclusiveItemsBuild = 14211474;
export const hasExclusiveItems = (changelist) => Number(changelist) >= exclusiveItemsBuild;

const tileAlertIconsBuild = 14835335;

// DefaultEngine.ini's console variables for the build with the host's settings, "" with neither on.
export function exclusiveItemsEngineSection(changelist, { exclusiveItems = false, builtInEmotes = false } = {}) {
  if (!hasExclusiveItems(changelist) || !(exclusiveItems === true || builtInEmotes === true)) return "";
  return ["[ConsoleVariables]", `ItemAccess.ForcedMontageAccess=${exclusiveItems === true ? 1 : 2}`,
    ...(exclusiveItems === true && Number(changelist) >= tileAlertIconsBuild ? ["CustomizationPicker.ShowTileAlertIcons=0"] : []), ""].join("\r\n");
}
