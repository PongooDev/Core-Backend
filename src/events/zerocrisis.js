import { currentBuild } from "../builds/context.js";

// Chapter 2 Season 6's opening, the Zero Crisis Finale (code name Yogurt): on 16.00 a player's first launch plays it as a match of its own, before the
// lobby. How 16.00 (CL-15685441, RVAs of its exe) does it:
// - The client's lobby layout takes the widget ForcedIntroWidget_Yogurt in place of the lobby while UFortRuntimeOptions' bShouldAllowForcedIntro (+0xE31)
//   is on, ForcedIntroName (+0xE34) is set (0xE0C6D8) and the account hasn't seen that intro (0x48C5B64). The YogurtFrontEndUI plugin's own
//   YogurtFrontEndUIGame.ini ties the name "Yogurt" to the widget (ForcedIntroWidgetClasses). Both options are off in the files, so Epic's hotfix
//   turned it on.
// - The widget queues by itself (EMatchmakingSourceV2::ForcedIntro), again after a failure or a timeout, for its DefaultIntroPlaylistName,
//   Playlist_Yogurt (322, up to 48 players, a team each), on the map Apollo_Terrain_Yogurt. The same ini lists the playlist as
//   bInvisibleWhenEnabled, so no player finds it in the lobby.
// - Seen: common_core's stat forced_intro_played, a string, is ForcedIntroName. USpecialEventHelpers::MarkAccountAsHavingSeenForcedIntro (0x442B5C4)
//   sends UFortMcpProfileCommonCore::SetForcedIntroPlayed {ForcedIntroName} (0x4DC2D88), which 16.00 is the first to have.
// The admin panel's Zero Crisis Finale (settings zeroCrisisIntro): "once" per account (Epic's), "always" (🟡 Core's: the stat is never served or set) or
// "off". Whichever it is, a player only gets the finale while a gameserver for it runs (zeroCrisisRuntimeOptions).
// 16.10 (CL-15913292) has it all too: the map, the playlist, the widget and its ini are 16.00's, and its exe has the same three functions (the lobby
// layout's check 0x49C3EF0, its options now +0xE21 and +0xE24; the mark as seen 0x452B4DC). So whoever starts the season on 16.10 gets it as well.
// 16.20 (CL-15987165) too: the map, the playlist, the widget and its ini are 16.10's, and its exe has the lobby layout's check (0x4AE4770, options +0xE24).
// 16.30 (CL-16163563) and 16.40 (CL-16218553) too, by its paks: the widget, its ini and the map are there; its Playlist_Yogurt is for one player (MaxPlayers and MaxTeamCount 1, 48 before).
export const zeroCrisisBuilds = new Set([15685441, 15913292, 15987165, 16163563, 16218553]);
export const zeroCrisisIntroName = "Yogurt";
export const zeroCrisisModes = ["once", "always", "off"];
export const defaultZeroCrisisIntro = "once";
export const forcedIntroPlayedStat = "forced_intro_played";

let settingsProvider = () => undefined;
export function configureZeroCrisis(provider) {
  settingsProvider = typeof provider === "function" ? provider : () => provider;
}

export const zeroCrisisModeValue = (value) => (zeroCrisisModes.includes(value) ? value : undefined);
export const zeroCrisisMode = (settingsValue = settingsProvider()) => zeroCrisisModeValue(settingsValue?.zeroCrisisIntro) ?? defaultZeroCrisisIntro;
export const zeroCrisisOn = (build = currentBuild(), settingsValue = settingsProvider()) => zeroCrisisBuilds.has(Number(build)) && zeroCrisisMode(settingsValue) !== "off";

// The match needs a gameserver started on its map: every other server of these builds excludes the playlist (CoreV2's AFortGameMode::SetPlaylistsToServe).
export const zeroCrisisPlaylist = "Playlist_Yogurt";

// The DefaultRuntimeOptions hotfix's lines ([/Script/FortniteGame.FortRuntimeOptions]).
// 🟡 hasServer: whether such a server runs (matchmaker.servesPlaylist). Without one the client gets the lobby: the widget has no way out, and its
// matchmaking no time limit (0x64A50E8: Fort.Event.MMTimeoutTime, 0 as shipped), so a player would stay on "Matchmaking...".
export function zeroCrisisRuntimeOptions(build, settingsValue = settingsProvider(), hasServer = true) {
  if (!zeroCrisisBuilds.has(Number(build))) return [];
  // The films before and after the match, whole: with bSkipToEndGameplayIntroOutroVideos (+0xE47), on in 16.00 and in no file of its paks,
  // GameplayIntroPanel seeks its film (WyM15tAodecGdZJrJj, 185 s) to its last five seconds as it opens. So Epic's hotfix turned it off.
  const films = "bSkipToEndGameplayIntroOutroVideos=false";
  return hasServer && zeroCrisisOn(build, settingsValue) ? ["bShouldAllowForcedIntro=true", `ForcedIntroName=${zeroCrisisIntroName}`, films] : ["bShouldAllowForcedIntro=false", films];
}

// Whether common_core serves and SetForcedIntroPlayed keeps forced_intro_played: not while every launch plays the finale.
export const keepsForcedIntroPlayed = (settingsValue = settingsProvider()) => zeroCrisisMode(settingsValue) !== "always";
