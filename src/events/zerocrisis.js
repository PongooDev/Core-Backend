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
// "off". 🟡 Off by default until the gameserver plays the match to its end: a client that gets no match stays in front of the widget.
export const zeroCrisisBuild = 15685441;
export const zeroCrisisIntroName = "Yogurt";
export const zeroCrisisModes = ["once", "always", "off"];
export const defaultZeroCrisisIntro = "off";
export const forcedIntroPlayedStat = "forced_intro_played";

let settingsProvider = () => undefined;
export function configureZeroCrisis(provider) {
  settingsProvider = typeof provider === "function" ? provider : () => provider;
}

export const zeroCrisisModeValue = (value) => (zeroCrisisModes.includes(value) ? value : undefined);
export const zeroCrisisMode = (settingsValue = settingsProvider()) => zeroCrisisModeValue(settingsValue?.zeroCrisisIntro) ?? defaultZeroCrisisIntro;
export const zeroCrisisOn = (build = currentBuild(), settingsValue = settingsProvider()) => Number(build) === zeroCrisisBuild && zeroCrisisMode(settingsValue) !== "off";

// The DefaultRuntimeOptions hotfix's lines ([/Script/FortniteGame.FortRuntimeOptions]).
export function zeroCrisisRuntimeOptions(build, settingsValue = settingsProvider()) {
  if (Number(build) !== zeroCrisisBuild) return [];
  return zeroCrisisOn(build, settingsValue) ? ["bShouldAllowForcedIntro=true", `ForcedIntroName=${zeroCrisisIntroName}`] : ["bShouldAllowForcedIntro=false"];
}

// Whether common_core serves and SetForcedIntroPlayed keeps forced_intro_played: not while every launch plays the finale.
export const keepsForcedIntroPlayed = (settingsValue = settingsProvider()) => zeroCrisisMode(settingsValue) !== "always";
