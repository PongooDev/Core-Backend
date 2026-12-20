// Update v12.60's (20 May 2020) Battle Royale change that 12.60's (CL-13315662) own paks don't have: the Kingsman (umbrella
// melee weapon, WID_UncleBrolly) vaulted, as its patch notes say. The weapon and its loot are the Mantis game-feature plugin's
// (Plugins/GameFeatures/Mantis, FortReleaseVersion 12.30): its GameFeatureData's PlaylistOverrideLootTableData adds
// AthenaLootPackages_Client (Athena.Playlist.Default: WID_UncleBrolly in WorldList.AthenaLoot.Weapon.Shotgun and .HighShotgun at
// 0.094, WorldList.ApolloLoot.Weapon.HighShotgun and WorldList.AthenaSupplyDrop.Weapon.Shotgun at 1.0) and the Arena and Battle
// Lab packages (weight 0). The plugin holds nothing else live (the Kingsman's cues, its three WIDs, a Firing Range overlay), and
// 12.60's paks still ship it. UFortGameFeaturePluginManager's loader (12.60 0x1FC7F20, its "hotfixable" pass too) skips a plugin
// named by [/Script/FortniteGame.FortGameFeaturePluginManager] DisabledPlugins ("not loading %s due to it being disabled by
// config"), and the shipped DefaultGame.ini keeps that array only as +DisabledPlugins=DoNotRemoveNeededForHotfixing.
// 🟡 Epic's own 12.60 hotfix isn't kept: disabling the plugin by the hotfix is the best guess at how Epic vaulted it, from 12.60's
// release (the whole build). 12.50 keeps the Kingsman (live there).
export const update1260Build = 13315662;
export const gameFeaturePluginManagerClass = "/Script/FortniteGame.FortGameFeaturePluginManager";
export const kingsmanPlugin = "Mantis";

// The DefaultGame.ini hotfix's [/Script/FortniteGame.FortGameFeaturePluginManager] section on 12.60, "" elsewhere.
export function update1260PluginSection(changelist) {
  if (Number(changelist) !== update1260Build) return "";
  return [`[${gameFeaturePluginManagerClass}]`, `+DisabledPlugins=${kingsmanPlugin}`, ""].join("\r\n");
}
