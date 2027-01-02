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
// release (the whole build). 12.50 keeps the Kingsman (live there). 12.61 (CL-13498980) still ships the plugin with the same
// DefaultGame.ini (no DisabledPlugins but the placeholder) and Update v12.61 didn't bring the Kingsman back, so its hotfix disables
// it too, to the season's last build. 🟡 13.00 (CL-13649278, Chapter 2 Season 3) too: its paks still ship the plugin (GameFeatures
// Mantis beside Buddy, EffectZones, Gibson and the others) with the same placeholder DisabledPlugins, and no source has the Kingsman
// back in Chapter 2 Season 3, so the hotfix keeps it vaulted there as well. 13.20 (CL-13777676) and 13.30 (CL-13884634) ship both the same way, and 13.40 (CL-14113327).
// 14.00 (CL-14211474), 14.10 (CL-14312695), 14.20 (CL-14354056), 14.30 (CL-14456520), 14.40 (CL-14550713), 14.50 (CL-14643651), 14.60 (CL-14786821) and 15.00 (CL-14835335) still ship the plugin.
export const update1260Build = 13315662;
const lastKingsmanVaultedBuild = 16163563; // 16.30 still ships the plugin
export const gameFeaturePluginManagerClass = "/Script/FortniteGame.FortGameFeaturePluginManager";
export const kingsmanPlugin = "Mantis";

// The DefaultGame.ini hotfix's [/Script/FortniteGame.FortGameFeaturePluginManager] section on 12.60 to 16.00, "" elsewhere.
export function update1260PluginSection(changelist) {
  if (!(Number(changelist) >= update1260Build && Number(changelist) <= lastKingsmanVaultedBuild)) return "";
  return [`[${gameFeaturePluginManagerClass}]`, `+DisabledPlugins=${kingsmanPlugin}`, ""].join("\r\n");
}
