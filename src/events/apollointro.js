import { currentBuild } from "../builds/context.js";

// Chapter 2's intro (code name Apollo): on 11.00 a player's first launch played the Chapter 2 trailer and dropped them
// from the sky onto the new island, with no lobby and no bus. How 11.00 (CL-9603448, IDA image base 0x7ff6f8520000) does
// it, from its exe and paks:
// - The switches are UFortRuntimeOptions' (config RuntimeOptions; GetDefault 0x7ff6fa330930), which the constructor
//   (0x7ff6fa325390) sets as: bForceApolloIntroSkipSubgameSelect (+0xC4C) true, bEnableApolloIntro (+0xC4D) false,
//   ApolloIntroQueueTimeoutSeconds 120, ApolloIntroMaxRetries 10, ApolloIntroSecondsBetweenRetries 2, TriagedApolloIntro,
//   _NewPlayers and _PastPlayers true, their max levels 5, ApolloIntroShowMovie true, the three playlist names empty.
//   So the intro is off as shipped, and Epic's hotfix turned it on.
// - Whether the account has seen it is common_core's stat intro_game_played, a bool ("Has the player seen the chapter
//   two intro", the cvar Eleven.Intro.Seen beside it overrides it on the client). 0x7ff6f9ed9e90: with bEnableApolloIntro
//   on, a profile whose stat isn't true (or is missing) and no Eleven.Intro.Seen means the intro plays.
// - The frontend (0x7ff6fc4cc5d0, "APOLLO INTRO - Should we show the apollo intro?") then skips the subgame select and
//   UFortUIStateWidget_Frontend's ApolloIntro flow leaves the party, starts a new one and matchmakes into one of its
//   playlists (0x7ff6fc4d9ec0, by the triage above and athena's level and past_seasons): Playlist_Intro_Apollo_NewPlayer
//   (1083, MaxPlayers 1), _PastPlayer (1085, 10) or _CurrentPlayer (1084, 50), the rest of the 100 Phoebe bots
//   (GameplayMod_Phoebe_DM_SpawnInAir), all BR solos with no aircraft
//   (AirCraftBehavior NoAircraft) and the Apollo_WarpAfterMovie modifier: Mutator_WarmupMovie (the trailer,
//   SeasonCurrentTrailer, 76.16 s), Mutator_SpawnInAir and Mutator_IntroTimeOfDay.
// - In the match, AFortAthenaMutator_WarmupMovie's client side sends UFortMcpProfileCommonCore::SetIntroGamePlayed (no
//   parameters; 0x7ff6fa542cc0, from 0x7ff6f9972c92) as the movie starts, so the next launch goes to the lobby.
// What the backend serves for it, on 11.00 (CL-9603448) and 11.01 to 11.20 (🟡 11.00's first CL-9562734 isn't checked: no IDB of it):
// - The DefaultRuntimeOptions hotfix's bEnableApolloIntro (apolloIntroRuntimeOptions): on unless the admin turns it off.
// - SetIntroGamePlayed (services/mcp/commands/SetIntroGamePlayed.js) sets intro_game_played, common_core's stat
//   (profiles/common.js). A new account has none, so it plays the intro once, as every account did on 11.00's day.
// - The admin panel's Chapter 2 intro (settings chapterTwoIntro): "once" (Epic's), "always" (🟡 Core's: the stat is never
//   served or set, so every launch plays it) or "off" (bEnableApolloIntro=false). An account's own intro is replayed with
//   the account's Replay Chapter 2 intro (admin/routes.js), which clears its stat.
// The matchmaking takes the intro playlists as any other solo playlist; the gameserver plays them with the game's own
// mutators (CoreV2).
// 11.01 (CL-9728272) keeps it: its exe has 11.00's ApolloIntro strings, its UFortRuntimeOptions the same switches, its paks the
// three playlists unchanged. An account that saw it on 11.00 doesn't see it again (common_core's stat is the account's).
// 11.10 (CL-9901083) too: the same strings and switches, its playlists only renamed "Solos". 11.11 (CL-10082788), 11.20 (CL-10297577), 11.21 (CL-10481509), 11.30 (CL-10708866), 11.31 (CL-10800459), 11.40 (CL-11039906) and 11.50 (CL-11265652) have 11.10's of all three.
// 12.00 (CL-11556442) too: its playlist dump has the same seven Playlist_Intro_Apollo_* assets as 11.50's. 12.10 (CL-11883027) has
// 12.00's (its dump: the same ids and sizes), and 12.21 (CL-12353830), 12.30 (CL-12624643) and 12.40 (CL-12837456) the same seven
// (12.40's UFortRuntimeOptions differ from 12.30's only by bEnableAthenaMeleeWrapsInSTW, gone). 12.41 (CL-12905909) has 12.40's seven
// and UFortRuntimeOptions (its dump). 12.50 (CL-13137020) has the same seven and intro switches (its UFortRuntimeOptions add only
// bEnableSpatialSettingsForCreative, bShowAthenaDailyQuestsWithAllChallenges, bDonutIdleGameEnabled and bSavedLoadoutsAllowRandomToEdit). 12.60 (CL-13315662) has the same
// seven Playlist_Intro_Apollo_* assets (its paks) and none of the intro's strings gone from its exe (its string diff against 12.50's). 12.61 (CL-13498980) has the same
// seven Playlist_Intro_Apollo_* assets (its paks). 13.00 (CL-13649278) too: its playlist dump has the seven (Intro_Apollo_* 2001 to
// 2004, 1083 to 1085) with 12.61's ids and sizes. 13.20 (CL-13777676) too: the same seven, and
// 13.00's DefaultRuntimeOptions.ini. 13.30 (CL-13884634) too: the same seven, and the same DefaultRuntimeOptions.ini. So has 13.40 (CL-14113327). 14.10 (CL-14312695), 14.20 (CL-14354056) 14.30 (CL-14456520), 14.40 (CL-14550713), 14.50 (CL-14643651) and 14.60 (CL-14786821) have 14.00's seven.
// 15.00 (CL-14835335) has the seven assets and bEnableApolloIntro still.
export const apolloIntroBuilds = [9603448, 9728272, 9901083, 10082788, 10297577, 10481509, 10708866, 10800459, 11039906, 11265652, 11556442, 11883027,
  12353830, 12493283, 12624643, 12837456, 12905909, 13137020, 13315662, 13498980, 13649278, 13777676, 13884634, 14113327, 14211474, 14312695, 14354056, 14456520, 14550713, 14643651, 14786821, 14835335, 14937640, 15014719, 15070882, 15083856, 15341163, 15526472, 15685441, 15913292, 15987165, 16163563, 16218553];
export const apolloIntroModes = ["once", "always", "off"];
export const defaultApolloIntro = "once";
export const introGamePlayedStat = "intro_game_played";

let settingsProvider = () => undefined;
export function configureApolloIntro(provider) {
  settingsProvider = typeof provider === "function" ? provider : () => provider;
}

export const hasApolloIntro = (build = currentBuild()) => apolloIntroBuilds.includes(Number(build));
export const apolloIntroModeValue = (value) => (apolloIntroModes.includes(value) ? value : undefined);
export const apolloIntroMode = (settingsValue = settingsProvider()) => apolloIntroModeValue(settingsValue?.chapterTwoIntro) ?? defaultApolloIntro;

// The DefaultRuntimeOptions hotfix's lines for the intro ([/Script/FortniteGame.FortRuntimeOptions]).
export function apolloIntroRuntimeOptions(build, settingsValue = settingsProvider()) {
  if (!hasApolloIntro(build)) return [];
  return [`bEnableApolloIntro=${apolloIntroMode(settingsValue) !== "off"}`];
}

// Whether common_core serves and SetIntroGamePlayed keeps intro_game_played: not while every launch plays the intro.
export const keepsIntroGamePlayed = (settingsValue = settingsProvider()) => apolloIntroMode(settingsValue) !== "always";
