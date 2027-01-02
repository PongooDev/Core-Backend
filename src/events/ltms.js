const build941 = 7609292;
import { currentBuild } from "../builds/context.js";
import { buildVersions, versionOf } from "../builds/detect.js";
import { nextReplayOf, seasonMoment } from "../store/itemshop.js";
import { leakyLakeState } from "./butterfly.js";
import { eventPlaylistEvents, eventPlaylistLock, eventPlaylistsLockOn } from "./eventplaylists.js";
import { buildPlaylists } from "./buildplaylists.js";
import { deviceDoorsMs, deviceShowAt, deviceShowMs, galactusDoorsMs, galactusEventAt, galactusJoinMs, fortnitemares2019At, fortnitemares2019End, jerkyDoorsMs, jerkyShowAts, jerkyShowMs } from "./datedflags.js";
import { iceKingOnEpicDates, iceKingState, iceKingStormSoon } from "./icestorm.js";
import { zeroCrisisOn } from "./zerocrisis.js";
import { arrangePlaylists, orderPlaylists, playlistRowsBuild } from "./playlistorder.js";

// Battle Royale's limited-time modes of Seasons 1 and 2 (Core-Backend #190), and when they run.
//
// From 1.11 (CL-3807424) to 2.5 (CL-3889387) the lobby has eight event queues, EFortAthenaPlaylist::AthenaEvent1 to 8
// (enum 4 to 11), each turned on by the event flag "Event1" to "Event8" (2.4.2 0x20B3770 names them). The queue's
// number is not its mission generator's (Core-Backend #195):
// - Its tile is the matchmaking widget's Event<N>MissionGen (AthenaMatchmakingPlay's defaults, the same in 2.1, 2.3,
//   2.4.2 and 2.5; Athena_Matchmaking_GameModeButton's SetMissionGenData picks it by the queue, ConfigButtonWithMissionGen
//   shows its MissionDescription; 1.11's paks aren't at hand, so its tiles are taken to be 2.1's): Event1
//   MissionGen_AthenaEvent4_ShootingTest ("Shooting Test #1"), Event2
//   _AthenaEvent2_Explosives ("High Explosives"), Event3 _AthenaEvent3_SpeedyCircles, Event4 _AthenaEvent6_Loot
//   ("Luxurious Loot"), Event5 _AthenaEvent1_SneakySilencers, Event6 _AthenaEvent5_Skies, Event7 _AthenaEvent7_Snipers
//   ("Sniper Shootout": "Ready, aim, fire! Sniper Rifles only.") and Event8 _AthenaEvent8 ("Blitz"). 2.1's are on
//   World/MissionGens/TestMissionGens, 2.3's on World/MissionGens/Athena.
// - Its ticket's playlist is the matchmaking button's switch (2.3 0x20E8C60, 2.4.2 0x20FBC90, 2.5 0xD48260; 1.11 the
//   same immediates in the same order, 0x21645FE): AthenaEvent1 15, 2 13, 3 14, 4 17, 5 12, 6 16, 7 18, 8 19. So each
//   tile queues its own playlist (Shooting Test #1 15, Sneaky Silencers 12, Lotsa Loot 17), and the playlist picks its
//   own PlaylistDataTables entry; only the flag that shows the tile isn't the asset's number.
// - Its quest is AthenaEvent<N>_PlayMatches, the queue's number (counted by complete_athena_event_<N>, context
//   Athena.Playlist.Event.<N>): Shooting Test #1's is athenaevent1, Sneaky Silencers' athenaevent5.
// None is a playlist asset; Epic ran them from its servers, as it ran Shooting Test #1 (events/shootingtest.js):
// - The queue: UFortGameInstance's bBattleRoyaleEvent<N>QueueEnabled is true in 2.1's to 2.5's DefaultGame.ini (and
//   UFortGlobals' bEvent<N>ForceEnabled false), so the tile shows while the player's region's FFortMatchmakingRegionState
//   (the calendar's client-matchmaking channel, services/fortnite/calendar.js) lists "Event<N>" in EventFlagsForcedOn.
//   1.11's SDK has the same queue flags and region state.
// - The match: Athena_GameMode's PlaylistDataTables (FAthenaPlaylistDataTableSet, the same in 2.1, 2.3 and 2.4) give
//   playlist 12 "Sneaky Silencers" Athena/Events/SneakySilencers' loot tables, 13 "Rockets and Grenades" Athena/Events/
//   RocketsAndGrenades', and 18 "Snipers" Athena/Events/SnipersOnly' (AthenaLootTierData_Client, AthenaLootPackages_
//   Client). The server picks them natively: when its match assignment arrives (2.4 0x4210A0) it copies the playlist to the
//   game state and calls AFortGameModeAthena's table loader (2.4 0x409790, vtable +0xC08), which takes the
//   PlaylistDataTables entry whose PlaylistId is CurrentPlaylistId, else the default tables. So nothing is hotfixed.
// - The teams: GetMaxTeamInfoForPlaylist (2.4.2 0x7F3790) gives 12 to 19 100 teams of 4, so they are squads
//   (matchmaking/service.js).
//
// What each played, and when (the Fortnite Wiki, from Epic's notes):
// - 50v50 (events/fiftyfifty.js, playlist 11), 1.10's: "introduced on 8th December, 2017" (the Game Awards of 7 December,
//   Pacific time); it ran to 18 December (Core-Backend #190's dates; the wiki gives no end), through 1.10 and 1.11.
// - High Explosives (Event2, 13): 1.11's notes, "This Limited Time event is available on Dec 28 and ends on Jan 2":
//   "Weapons are limited to only … Snowball Launchers, Rocket Launchers and all types of Grenades. Traps are disabled."
//   "There will be no downtime, and no update required."
// - Sneaky Silencers (Event5, 12): 1.11's 1/1 hotfix notes, "available January 5 and ends on January 8".
// - Sniper Shootout (Event7, 18): "introduced on January 29th 2018" ("the only available weapons are Sniper Rifles"), to
//   2 February, through 2.3 (25 January) and 2.4 (31 January).
// - Shooting Test #1 (Event1, 15): 2 to 12 February 2018, 2.4 and 2.4.2 (2.5 shipped on 13 February).
//
// The admin panel's Matchmaking tab turns each on by hand (matchmakingModes, off by default but 50v50), or, with
// "Original dates" on (settings ltmOriginalDates), runs each only in its original window on the season's replay
// (store/itemshop.js seasonMoment: Season 1's on 1.8 to 1.10, Season 2's from 1.11) and only on the builds Epic ran it
// on. Each window is whole UTC days of Epic's calendar, its end the day after its last.
//
// Each event queue has its quest in 1.11's to 2.5's data, Athena/Items/Quests/Events/AthenaEvent<N>_PlayMatches (type
// AthenaEvent, category BREvent): three matches for 1000 season XP, counted by complete_athena_event_<N> (AthenaRank,
// context Athena.Playlist.Event.<N>, N the queue's number: eventQueueOfPlaylist, which profiles/athena.js counts the
// match results by). Epic handed them out while the
// LTM ran, as it did 50v50's (events/fiftyfifty.js; 2.4's notes: "Players will receive quests for “Blitz Mode” LTM"), so
// the quest login gives the player each LTM's quest while the build's lobby offers it, and takes an unfinished one away
// once it doesn't (athenaEventQuestsOf).
//
// The other event queues (Core-Backend #191) work the same way, but Epic never ran them in Seasons 1 and 2, so they
// have no original window (original null): with Original dates on they stay off. 2.1's to 2.5's data (FModel; 1.11's
// build isn't at hand) has each one's tile and PlaylistDataTables entry, which ApplyPlaylistDataTables copies over the
// default loot tiers, loot packages, game data (the storm's phases, AthenaGameData) and resource rates:
// - Speedy Storm (Event3, 14): MissionGen_AthenaEvent3_SpeedyCircles ("Speedy Storms"), Athena/Events/FasterRings'
//   game data only: the storm waits 30 s before each circle (the default's 200, 150, 120, 120, 90 and 90), the loot is
//   the normal one.
// - Take To The Skies (Event6, 16): MissionGen_AthenaEvent5_Skies ("Take to the Skies"), Athena/Events/TakeToTheSkies'
//   loot tiers and packages (Launch Pads among the floor loot).
// - Lotsa Loot (Event4, 17): MissionGen_AthenaEvent6_Loot ("Luxurious Loot" on its tile), Athena/Events/LotsaLoot's
//   loot tiers and game data.
// - Blitz (Event8, 19), from 2.4.2 only (2.4's has no entry 19 and no Athena/Events/Blitz): MissionGen_AthenaEvent8
//   ("Blitz"), Athena/Events/Blitz' loot tiers, packages, game data (a 140000 starting storm radius, not 185000) and
//   resource rates. Epic first ran it on 19 March 2018 (3.3), after 2.5.
// GetMaxTeamInfoForPlaylist gives all four 100 teams of 4 (2.4.2 0x7F3790), so they are squads too.
//
// 3.0 (CL-3901517, Season 3) makes each mode a playlist class (AFortAthenaPlaylistBase, Athena/Events/<mode>/Playlist_*):
// FAthenaPlaylistDataTableSet is now only FortAthenaPlaylistClass, and Athena_GameMode's PlaylistDataTables lists the
// classes whose CDO's PlaylistId the server matches, each with its own LocName, loot tables, game data, resource rates,
// teams (MaxTeamCount, MaxTeamSize, MaxPartySize), AthenaPlaylistTag and PlaylistMissionGen; anything else plays
// DefaultFortAthenaPlaylistClass, Playlist_Default (solo). The lobby's queues are still the event queues, as the 3.0
// client has them:
// - EFortAthenaPlaylist is AthenaEvent1 to 8 (4 to 11), AthenaPlatoon (12), then AthenaEvent21 to 54 (13 to 46). The
//   button's queue → playlist switch (3.0 0xD660F0) and its inverse (0xD662F0) keep the first eight's playlists (Event1
//   15, 2 13, 3 14, 4 17, 5 12, 6 16, 7 18, 8 19) and give AthenaPlatoon 20 and AthenaEvent<N> playlist N from 21 on.
// - AthenaMatchmakingPlay's PlaylistChange shows the tiles of IsFiftyFiftyQueueEnabled, IsEvent1 to 8QueueEnabled,
//   IsPlatoonQueueEnabled and then IsPlaylistQueueEnabled(22) to (54); its Event1 to 8 tiles are 2.5's (Event1 still
//   Shooting Test #1's), Event22 to 54 MissionGen_AthenaEvent22 to 54 (each playlist N's PlaylistMissionGen).
// - UFortGlobalUIContext's queue check (0x27213E0) takes a playlist id: on when -OverridePlaylistId names it or its class
//   is bAlwaysAvailableInFrontEnd; else, unless the player's region is in RegionsWithBattleRoyaleEvent<N>QueueDisabled,
//   (UFortGameInstance's bBattleRoyaleEvent<N>QueueEnabled (0xB360F0) and the region state's EventFlagsForcedOn holding
//   its event flag and EventFlagsForcedOff not) or UFortGlobals' bEvent<N>ForceEnabled (UFortGameInstance::
//   IsEvent_X_ForceEnabled, 0xBBBE60). The event flag is GetStringNameOfEventPlaylist's (0x2719BE0), which names only
//   AthenaEvent1 to 8 ("Event1" to "Event8"): queue 22's and on are an empty name, so no region flag ("Event22", as this
//   file had it, matches nothing) can single one out. Each is turned on by its own bEvent<N>ForceEnabled, which the
//   backend's DefaultGame.ini hotfix sets (services/fortnite/cloudstorage.js, ltmForcedQueues). So on 3.0:
// - Sneaky Silencers (12), High Explosives (13), Speedy Storm (14, "Faster Rings"), Take To The Skies (16, now 100 teams
//   of 2), Lotsa Loot (17), Sniper Shootout (18, "Snipers Only") and Blitz (19) run on, their classes in the list.
// - 50v50 (11) and Shooting Test #1 (15) end with 2.5: no class in 3.0's list has their PlaylistId, so a 3.0 server would
//   play them as Playlist_Default.
// - 3.0's new playlists with a lobby tile (PlaylistMissionGen) run by hand: 5x20 (22, five teams of 20, bIsLargeTeamGame),
//   High Jump (23, solo), Use It & Lose It (25), Steady Storm (26, solo, the storm from the warmup), Solid Gold (27),
//   Sky Supply (30, solo) and Shotguns (31), the event queue N playing playlist N (Playlist_5x20's PlaylistId 22,
//   MissionGen_AthenaEvent22, AthenaPlaylistTag Athena.Playlist.Event.22; their quests count complete_athena_event_<N>,
//   context Athena.Playlist.Event.<N>). Epic first ran them later in Season 3 (🟡: no
//   original dates; Original dates leaves them off). Builder's Paradise (28), Low Grav (29) and Playground (35, "for
//   testing stuffs") have classes but no tile, so they are left out. Solid Gold, Sky Supply and Shotguns have their quests
//   (AthenaEvent27/30/31_PlayMatches), 5x20 AthenaEvent22_PlayMatches.
// The gameserver picks the class itself (CoreV2): the backend only offers the queues and fits the parties to the class's
// teams (matchmaking/service.js playlistTeamsOf).
//
// 3.1 (CL-3915963) keeps 3.0's queues, as its client has them: EFortAthenaPlaylist is 3.0's (SDK), the playlist → queue
// switch (0xD65F50) is 3.0's (15 Event1, 13 2, 14 3, 17 4, 12 5, 16 6, 18 7, 19 8, 20 AthenaPlatoon, N AthenaEvent<N>
// from 21 to 54), GetStringNameOfEventPlaylist (0x2734320) still names only Event1 to 8 and the queue check (0x273BD20)
// is 3.0's. Its Athena_GameMode lists 3.0's classes and two more, Blitz's children (Playlist_Blitz_Child_Solo and
// _Duo: "Blitz (Solo)", "Single Player Blitz Mode", PlaylistId 36, teams of 1; "Blitz (Duo)", 37, teams of 2;
// MissionGen_AthenaEvent36 and 37), which keep Blitz's tables and its AthenaPlaylistTag, Athena.Playlist.Event.8, so
// their matches count Blitz's quest (athenaevent8_playmatches, tagQueue). They run by hand like 3.0's new playlists (🟡:
// Epic ran them later). 3.1's data adds High Jump's quest (AthenaEvent23_PlayMatches, complete_athena_event_23).
//
// 3.2 (CL-3935073, 8 March 2018) adds no playlist: Athena/Events holds 3.1's folders (the notes' new "Teams of 20" is 3.0's
// Playlist_5x20, five teams of 20, which 3.0 and 3.1 already shipped), so every queue runs on. Its data adds Use It & Lose
// It's quest (AthenaEvent25_PlayMatches, complete_athena_event_25). Teams of 20's own notes (60 s first wait, six circles,
// more chests and ammo boxes, five supply drops) are in the playlist's game data.
//
// 3.3 (CL-3942182, 15 March 2018) adds no playlist either: Athena/Events holds 3.2's folders (Blitz, whose notes say "this mode
// will be enabled on 3/19", is 2.4.2's and its children 3.1's), so every queue runs on, Teams of 20 by hand again: its newIn
// is 3.2, the build whose lobby opened on it. Its data changes no event quest.
//
// A build's new mode (Core-Backend #237): Teams of 20 is 3.2's ("New Mode Available!" over TEAMS OF 20 in the lobby).
// The lobby's banner is AthenaMatchmakingPlay's CB_LTM_Bang (a Border-Bang over CommonTextBlock_72, "New Mode
// Available!", collapsed by default), which RefreshBang shows while CheckForLTMBangs finds an LTM queue on: 50v50,
// AthenaEvent1 to 8, Platoon, or IsPlaylistQueueEnabled(22) to (54) (UFortGlobalUIContext, 3.2 0x273BD20's check), so
// it shows whenever any LTM is on. The mode the lobby opens on is native: the matchmaking widget's construct (3.2
// 0x279E970) takes UFortGameUserSettings' LastSelectedPlaylist (+0x218, 0x27966A0; the GameUserSettings.ini config, not
// the player's ClientSettings.Sav), and Solo (Squad where only squads queue, 0x27931E0) if that queue isn't on
// (0x278BF50), then sets it as the party's playlist (0x27A7360 -> 0xD9DBD0). No calendar, content page or playlist flag
// picks it, so the system hotfix sets LastSelectedPlaylist (services/fortnite/cloudstorage.js): each start-up opens the
// lobby on the new mode while it is on, and the player's own choice holds until the game restarts. So a build's new mode
// (newIn) is on there by default, whatever its switch, and its lobby opens on it; its switch still turns it on for the
// builds that shipped it unannounced (3.0 and 3.1's Playlist_5x20). Original dates keeps it on too: Epic ran it from
// the build's release. Only Teams of 20 and 50v50 v2 (3.5.1's and 3.5.2's) have one; 1.10's 50v50 is on by default already (defaultOn).
//
// 3.5.1 (CL-4000805, 11 April 2018; Core has no 3.4) makes each mode a data asset, FortPlaylistAthena (Athena/Playlists:
// PlaylistName, PlaylistId, PlaylistEnumMimic, MaxSquadSize, MaxTeamCount, MaxTeamSize, MaxSocialPartySize, GameplayTags,
// UIDisplayName, its tables), listed by the game instance's UFortPlaylistManager (AthenaPlaylists); Athena/Events and its
// playlist classes are gone, and so are UFortGlobals' bEvent<N>ForceEnabled and UFortGameInstance's
// RegionsWithBattleRoyaleEvent<N>QueueDisabled (3.5's SDK has neither). A mode is turned on by UFortGameInstance's
// PlaylistOverrides (Config, FPlaylistOverrideData {PlaylistName, bEnabled, RegionsDisabled}), which the backend's
// DefaultGame.ini hotfix sets (services/fortnite/cloudstorage.js ltmPlaylistOverrides; 🟡: the client's use of it hasn't
// been traced in 3.5's IDB), and UFortGameUserSettings' LastSelectedPlaylist is the playlist's name (an FName at +0x230).
// Its playlists, by PlaylistId (the matchmaking bucket's, as before; teams in matchmaking/service.js):
// - Solo (2), Duos (10) and Squads (9): Playlist_DefaultSolo/Duo/Squad, bIsDefaultPlaylist.
// - Kept from 3.3: Blitz (19, Playlist_Blitz_Squads, "Blitz! (Squads)", still AthenaEvent8 and Athena.Playlist.Event.8),
//   Blitz Solo and Duos (36, 37: now tagged Athena.Playlist.Event.36 and .37, no longer Blitz's 8, so no quest counts
//   them), Teams of 20 (22), Sky Supply (30, solo) and Solid Gold (27, now "Solid Gold v2 (Squads)").
// - New: 50v50 v2 (50, Playlist_50v50, two teams of 50 in squads of 4: the notes' "50v50 v2 (Battle Royale) Two teams will
//   clash in the updated 50v50 Limited Time Mode", so 3.5.1's new mode; its quest, AthenaEvent_FiftyFifty_PlayMatches,
//   counts Athena.Playlist.FiftyFifty, which it isn't tagged), High Explosives v2 Solo and Squads (23, 24: 3.4's content
//   update's "High Explosives v2"), Sniper Shootout v2 Solo, Duos and Squads (39, 40, 41, AthenaSnipersV2*: 3.4's "Sniper
//   Shootout v2"), Sky Supply Duos and Squads (42, 43), Solid Gold v2 Solo (26, with its own quest,
//   AthenaEvent26_PlayMatches) and Impact Solo, Duos and Squads (44, 45, 46, "Blam!": no notes name it; by hand like the
//   rest). Playground (35, four players, "rewrite") is left out, as 3.0's.
// - Gone (no playlist asset has their id or mode): Sneaky Silencers (12), High Explosives (13), Speedy Storm (14), Take To
//   The Skies (16), Lotsa Loot (17), Sniper Shootout (18), High Jump (23, the id High Explosives v2 Solo now has), Use It &
//   Lose It (25), Steady Storm (26, now Solid Gold v2 Solo's) and Shotguns (31): their entries end with 3.3.
// Two ids changed modes, so a playlist's LTM is the entry for the requesting build (ltmOfPlaylist). A 3.5.1 playlist's
// matches count Athena.Playlist.Event.<its PlaylistId> but Blitz Squads' (Event.8): eventTagOfPlaylist.
const build110 = 3790078;
const build111 = 3807424;
const build21 = 3825894;
const build23 = 3847564;
const build24 = 3858292;
const build242 = 3870737;
const build25 = 3889387;
const build30 = 3901517;
const build31 = 3915963;
const build311 = 3917250;
const build32 = 3935073;
const build33 = 3942182;
const build351 = 4000805;
// 3.5.2 (CL-4008490, 19 April 2018), Content Update v3.50: 3.5.1's paks but for small fixes (the same data and the same
// 22 playlist assets, 50v50 v2's Playlist_50v50 unchanged), so every 3.5.1 playlist runs on. Its notes' one mode is 50v50
// v2 ("50v50 is BACK and bigger than before. Two teams, two buses, one Victory Royale. PLAY NOW!", "The battle begins on
// Thursday, April 19"), so it is 3.5.2's new mode as well as 3.5.1's.
const build352 = 4008490;
// 3.6 (CL-4019403, 24 April 2018), the season's last update: its Athena/Playlists holds 3.5.2's 22 playlist assets and one
// more, Playlist_Fortnite (PlaylistId 32, AthenaEvent32, "Fortnite": solo, a timed HighestScore win), which no notes or
// lobby ever offered, so it is left out as Playground is. Every 3.5.2 playlist runs on. Its notes name no mode, so it has
// no new mode of its own: 50v50 v2 was 3.5.2's ("The battle begins on Thursday, April 19"), and nothing found says it ran
// past 3.6's release (🟡), so on 3.6 it is on by its switch, as every other LTM, and the lobby opens on Solo.
const build36 = 4019403;
// 4.0 (CL-4039451, 1 May 2018), Season 4's first build: its Athena/Playlists holds 3.6's 23 assets, the same ones (3.6's
// Playlist_Fortnite left out as there), so every 3.6 playlist runs on. Its notes ("BRACE FOR IMPACT", the Battle Pass,
// Sprays, the map update and Hop Rocks) name no mode, so it has no new mode either: every LTM is on by its switch and the
// lobby opens on Solo.
const build40 = 4039451;
// 4.1 (CL-4053532, 8 May 2018): its Athena/Playlists holds 4.0's 23 assets (Playlist_Fortnite and Playground left out as
// there) and one more, Playlist_Carmine (PlaylistId 33, AthenaEvent33, Athena.Playlist.Event.33, "Infinity Gauntlet",
// solo: MaxTeamCount 100, MaxTeamSize 1, its own loot, game data and resource rates, the Gauntlet's meteor drop
// MeteorSupplyDrop and the HUD CarmineHUD; its AthenaGameData's Default.MeteorDrop.Gauntlet.* and Default.Jim.* rows are
// the drop's and Thanos's). Its notes open on it: "Starting Tuesday, May 8th, you will be able to become Thanos in the
// Infinity Gauntlet Limited Time Mashup ... Wield the Gauntlet, Become Thanos, Claim Victory!", so it is 4.1's new mode:
// on there whatever its switch, and the lobby opens on it. Its original window is 8 to 16 May 2018 (Core-Backend #258), on
// 4.1 and 4.2. Every 4.0 playlist runs on.
const build41 = 4053532;
// 4.2 (CL-4072250, 16 May 2018): its Athena/Playlists holds 4.1's assets but Impact's three (Playlist_Impact_Solo, Duos
// and Squads are gone; their PlaylistIds, 44 to 46, are Close Encounters' now) and four more: Playlist_Comp_Solo
// (PlaylistId 51, AthenaEvent51, "Solo Showdown": "Be the last one standing in this opt in proving ground for high skill
// players.", solo, Athena.Playlist.Solo, bAccumulateToProfileStats, its HUD CompHUD, an empty widget in 4.2), Close
// Encounters' Playlist_Close_Solo, _Duos and _Squad (44, 45, 46: Athena/Playlists/Shotguns' loot and game data, "Close
// Quarters Combat with Shotguns & Jetpacks!") and Playlist_SolidGold_Duos (34, "Solid Gold v2" Duos, no down state).
// Playlist_Fortnite is left out as before; Playground is there now (Athena/Playlists/Playground/Playlist_Playground, PlaylistId 35, one team of 4, respawns except in the storm), so it is offered by its switch (Core-Backend #279). Update v4.20's notes name no mode (the Burst Assault Rifle,
// Apples, the Perk Recombobulator), so 4.2 has no new mode of its own: every LTM is on by its switch or its original
// window, and the lobby opens on Solo. The Infinity Gauntlet runs on (its window, 8 to 16 May, covers 4.2's first day);
// Solo Showdown is 17 to 21 May; Solid Gold v2 (now with Duos) and Close Encounters are Content Update v4.20's, 22 and 25
// May, which on Epic's side came by a later download with the Jetpack: 4.2's paks have both modes' playlists but no
// Jetpack item (Close Encounters' chests and supply drops give only its shotguns here).
const build42 = 4072250;
// 4.4 (4.4.0 CL-4117433, 12 June 2018; 4.4.1 CL-4127312, 14 June; 4.4.2 CL-4132537, 19 June: Core has 4.4.2's paks, whose
// data the other two play on, gamedata/read.js laterData): Epic emptied Athena/Playlists for 4.4. 4.4.2's holds 20
// playlist assets, and none of 4.2's LTMs but two: Playlist_50v50 (50, Update v4.40's 50v50 v3) and Playlist_Playground
// (35); Blitz, Teams of 20 (Playlist_5x20), Solid Gold, Sky Supply, High Explosives, Impact, Close Encounters, Solo
// Showdown and the Infinity Gauntlet (Playlist_Carmine) are gone (only Athena/Playlists/Carmine's game data is left), so
// none of them runs on 4.4 (their builds end at 4.2), whatever its switch or window. The rest: Playlist_Snipers_Solo,
// _Duos and Playlist_Snipers (39, 40, 41, Update v4.40's Sniper Shootout v3), Playlist_Final_12, _20 and _50 (103, 104, 105,
// Final Fight: Content Update v4.40's "Final Fight: Teams of 20" is _20), the default Solo, Duo and Squad, and the later
// LTMs' Ground Game (110 to 112), Score Royale (101, 102) and Playlist_Taxes (130 to 132), which no 4.4 notes name and are
// left out as Playlist_Fortnite was.
const build440 = 4117433;
const build441 = 4127312;
const build442 = 4132537;
// 4.5 (CL-4159770, "4.5.0", 27 June 2018, and CL-4166199, "4.5": Core has CL-4166199's paks, whose data the other plays
// on, gamedata/read.js laterData): its Athena/Playlists holds 4.4.2's assets but the Snipers (gone) and adds Fly
// Explosives (Playlist_FlyExplosives_*, 120 to 122: 31 July 2018's, Season 5, left out). Update v4.50 names two modes:
// Playground (Playlist_Playground, 35: one team of 4, InfiniteRespawnExceptStorm, "Low-pressure environment where friends
// can let their creativity run wild"), its new mode, and Final Fight Teams of 12 (Playlist_Final_12, 103: 8 teams of 12 in
// squads of 4, TimedTeamFinalFight with LastSafeZoneIndex 3). 50v50 v3 (Playlist_50v50, "50 V 50 v3") is still in. The
// Soaring 50s (15 August 2018) and Blitz have no 4.5 playlist, so 4.5 offers neither.
const build450 = 4159770;
const build45 = 4166199;
// 5.0 (CL-4204761, "5.0.0", 12 July 2018, and CL-4214610, "5.0": Core has CL-4214610's paks, whose data the other plays on),
// Season 5: Epic emptied Athena/Playlists again, which holds only the default Solo, Duo and Squad, Playlist_Playground (35)
// and Playlist_50v50 (50). Its 50v50 is a new revision: "50 V 50" (no longer "v3"), "Two teams of fifty players fight to the
// finish! This mode has extra loot...", SafeZoneStartUp StartsWithAirCraft, the bus path's midpoint 52,500 out, and
// bRewardForRevivingTeammates (Update v5.00: "You now earn XP for reviving teammates in 50v50 and Teams of 20 LTMs"), so it
// is an LTM of its own (fiftyFiftySeason5). Update v5.00 names no new mode, so 5.0's lobby opens on Solo; Playground went
// with Season 4 ("Playground mode is back on Wednesday, July 25", Update v5.10, with a revision of its own), so on the
// replay neither runs by date on 5.0: both are there by their switches (🟡 nothing found dates a 50v50 between 12 and 24
// July). The Final Fight, Fly Explosives and Snipers playlists are gone, so 5.0 offers none of them.
const build500 = 4204761;
const build50 = 4214610;
// 5.10 (CL-4225813, "5.10.0", Update v5.10, 24 July 2018, and CL-4240749, "5.10", Content Update v5.10, 31 July: Core has
// CL-4240749's paks, whose data the other plays on): Athena/Playlists holds the defaults, 5.0's Playlist_50v50 (unchanged)
// and Playlist_Playground, now a new revision (four teams of up to four, MaxPlayers 4, bAllowTeamSwitching, LootDropRounds 3,
// Athena.Creative), and, back, Playlist_FlyExplosives_Solo, _Duos and _Squads (120 to 122; Athena/Playlists/HighExplosives'
// tables, MissionGen_FlyExplosives), Playlist_Comp_Solo (51, "Solo Showdown") and Playlist_Fortnite (32, "Final Five").
// Update v5.10: "Playground mode is back on Wednesday, July 25! New team select options let you and your squad set up
// team battles", so 5.10's Playground (playgroundV2) runs from 25 July to the season's end on the replay (🟡 the end:
// Core's, as 4.5's) and by its switch, and the lobby opens on it on neither build (it came the day after 5.10). Content
// Update v5.10 (31 July, CL-4240749's): "This week kicks off with a new LTM, Fly Explosives", a squads mode ("Take flight
// with your team"; the Fortnite Wiki's Fly Explosives: Squads), so Fly Explosives (Squads) is CL-4240749's new mode, on
// there from 31 July to 7 August (🟡 the end: Update v5.20's day, whose Steady Storm followed), and its Solo and Duos are
// by their switches; CL-4225813 predates it (24 July). No 5.10 notes name Solo Showdown or Final Five (later modes), so
// they are left out as before.
const build5100 = 4225813;
const build510 = 4240749;
// 5.21 (CL-4288479, Update v5.21, 15 August 2018; Core has no 5.20, Update v5.20 of 7 August, so 5.21 carries its modes
// too): Athena/Playlists holds the defaults, 5.10's Playlist_50v50 ("50 V 50", unchanged) and Playlist_Playground (four
// teams of four still: Update v5.20's "Fill/No Fill option added to game mode selector" and "Chest & floor loot changed
// back to one weapon spawn each" are its loot tables' and the front end's), and, new, Playlist_Steady_Solo, _Duos and
// _Squads (160 to 162, "Steady Storm": Athena/Playlists/SteadyStorm's game data, MissionGen_SteadyStorm, profile stats on),
// Playlist_Soaring_50s (53, "Soaring 50's": two teams of fifty in squads of 4, a bus each, RedeployGlider_Modifier, its
// own Athena/Playlists/50v50/Soaring loot tables), and, back, Playlist_Snipers_Solo, _Duos and Playlist_Snipers (39 to 41,
// "Sniper Shootout": 100 teams of 1, 2 and 4, bNoDBNO, Athena/Playlists/Snipers' tables). Fly Explosives' playlists are
// gone. Update v5.20 (7 August): "Limited Time Mode: Steady Storm ... One Storm that closes in over the course of 15
// minutes", the mode of 5.20 (which Core lacks), so on 5.21 Steady Storm runs from 7 August to 15 August on the replay (🟡
// the end: Update v5.21's day) and by its switches. Update v5.21 (15 August): "Redeploy your glider and stay mobile in
// the newest limited time mode, Soaring 50's", and "Limited Time Mode: Sniper Shootout ... Scoped Assault Rifles have
// been removed. The Heavy Sniper Rifle has been added" (Athena/Playlists/Snipers' loot, which the gameserver plays): so
// Soaring 50's is 5.21's new mode, on there from 15 August to 23 August (🟡 the end: Update v5.30's day), and Sniper
// Shootout v4 (Solo, Duos, Squads) takes the same window (🟡: the notes don't date it) and its switches.
// Playlist_Velocity_Solo, _Duos and _Squads ("Velocity", PlaylistId 160, Steady Storm Solo's, a placeholder) and
// Playlist_Comp_Meta_Solo and Playlist_Fortnite_B_* are in the paks too, but no 5.20 or 5.21 notes name them (later
// modes): left out, as Solo Showdown and Final Five are.
const build521 = 4288479;
const steadyStorm = [{ builds: [build521, build521], start: "2018-08-07", end: "2018-08-15" }];
const update521Window = [{ builds: [build521, build521], start: "2018-08-15", end: "2018-08-23" }];
// 5.30 (CL-4305896, Update v5.30, 23 August 2018): Athena/Playlists holds the defaults, Playlist_50v50 and
// Playlist_Playground (unchanged: Update v5.30's "a couple dozen new ATK's ... and a handful of new Rifts" are its map's),
// Playlist_Soaring_50s, and, new, Athena/Playlists/Score's Playlist_Score_Solo, _Duos and _Squads (101, 102, 103: "Score
// Royale", 100 teams of 1, 2 and 4, WinConditionType FirstToGoalScore, MissionGen_HighScore, ScoreGameplayModifier, the
// coins' BronzeCoinData to GoldCoinData_9 as SpawnActorInfoList, its AthenaGameData's ScoringEvent rows: Update v5.30's
// "Collect points to claim Victory Royale in this new Limited Time Mode"), Athena/Playlists/SolidGold's
// Playlist_SolidGold_Solo, _Duos and _Squads (26, 34, 27: "Solid Gold", 100 teams of 1, 2 and 4) and
// Playlist_50v50SAU (1993: "50 V 50 Solid Gold", two teams of fifty in squads of 4). Steady Storm's and Sniper Shootout's
// playlists are gone. Score Royale is 5.30's new mode, on there from 23 August (Update v5.30) to 28 August (🟡 the end:
// Content Update v5.30's day, which brought Solid Gold); Content Update v5.30 (28 August): "Battle with all legendary
// weapons in the Solid Gold and Solid Gold 50v50 LTM's, available now!", so Solid Gold (Squads) and 50v50 Solid Gold run
// from 28 August to 6 September (🟡 the end: Update v5.40's day), Solid Gold Solo and Duos by their switches (the notes
// name neither). Playlist_Fortnite_B_* and Playlist_Fortnite ("Final Five") are in the paks too, but no 5.30 notes name
// them: left out.
const build530 = 4305896;
const scoreRoyale = [{ builds: [build530, build530], start: "2018-08-23", end: "2018-08-28" }];
const solidGold530 = [{ builds: [build530, build530], start: "2018-08-28", end: "2018-09-06" }];
// 5.40 (CL-4352937, Update v5.40, 6 September 2018; Content Update v5.40's and Update v5.41's items are in its paks):
// Athena/Playlists holds the defaults (and Athena/Playlists/Up's Playlist_Up_Solo, _Duos and _Squads, 180 to 182, more
// default playlists, bIsDefaultPlaylist, which no notes name: left out), Playlist_50v50, Playlist_50v50SAU, Playlist_Playground
// and Playlist_Soaring_50s, unchanged, and, new, Athena/Playlists/Bling's Playlist_Bling_Solo, _Duos and _Squads (140, 141,
// 142: "The Getaway", 100 teams of 1, 2 and 4, WinConditionType MutatorControlled, VictoryUIType Heist, MissionGen_Bling,
// BlingModifierDefinition, the safes' BlingSupplyDrop, the vans' Bling_VanInfo, the Jewel Athena_Bling_Pack; its
// description: "players will race to find a Jewel and then escape in one of the getaway vans! The first four squads to
// escape win the Victory Royale!"), and Close Encounters' Playlist_Close_Solo, _Duos and _Squad (44, 45, 46: 4.2's ids,
// Athena/Playlists/Shotguns' loot, MissionGen_AthenaEvent44: Update v5.41's "Limited Time Mode: Close Encounters ...
// Decreased Jetpack fuel burn rate by 50% ... Grapplers have been added"). Score Royale's and Solid Gold's three are gone.
// The Getaway is 5.40's new mode (Update v5.40: "It added both the Grappler and Getaway LTM"). Epic's tweets (the Fortnite
// Wiki's High Stakes Challenges): the High Stakes event began on 6 September with the Getaway, and on 13 September "The
// Getaway LTM has switched back to Squads ... before High Stakes ends next week with the update" (Update v5.41, 18
// September). So the Getaway ran in Squads from 6 September, in Duos for a while before 13 September (🟡 from Content
// Update v5.40's day, 11 September, which fixed the mode's bugs: the tweet gives only its end), and in Squads again from 13
// to 18 September; Solo by its switch (nothing names it). Squads and Duos are on by default on 5.40 (their switches turn
// them off): its shipped lobby has no FrontEndPlaylistData entry for them, so the backend's list (ltmFrontEndPlaylists)
// puts them there, as New (AdvertiseType, advertise); Original dates runs them by the windows. Close Encounters by its
// switches (🟡 Update v5.41 names it, not its days); 50v50 Solid Gold by its switch (its window is 5.30's).
const build540 = 4352937;
// 5.41 (CL-4363240, Update v5.41, 18 September 2018): Athena/Playlists holds 5.40's, unchanged (The Getaway's three, Close
// Encounters' three, Playlist_50v50, Playlist_50v50SAU, Playlist_Playground and Playlist_Soaring_50s), and, new,
// Athena/Playlists/Soaring's Playlist_Soaring_Solo, _Duos and _Squads (185, 186, 187: "Soaring Solos", "Soaring Duos" and
// "Soaring Squads", 100 teams of 1, 2 and 4, MissionGen_Soaring, Velocity's RedeployGlider_Modifier, profile stats on; its
// description: "Classic Battle Royale with gliders that can be re-deployed by pressing Jump when falling from large
// heights"). Update v5.41: "LTM: Soaring Solos" (that text) and "Limited Time Mode: Close Encounters ... Decreased Jetpack
// fuel burn rate by 50% while this LTM is active. Grapplers have been added" (its loot and modifiers, the gameserver's
// playlist). So Soaring Solos is 5.41's new mode: on by default (its switch turns it off) and, as the Getaway on 5.40,
// listed in the lobby by the backend as New (5.41's shipped DefaultGame.ini is 5.40's, byte for byte, and lists neither);
// its Duos and Squads by their switches (the notes name Solos only). With Original dates, Soaring Solos and Close
// Encounters (Squads) run on 5.41 from Update v5.41's day to the season's end (🟡 Update v6.00's day, 27 September: the
// notes name both modes, not their days). The Getaway, High Stakes' mode, keeps 5.40's switches (on by default) and,
// with Original dates, its windows on 5.41 too, beside the High Stakes Challenges (events/highstakes.js), which 5.41's
// paks keep and its replay serves by the same dates.
const build541 = 4363240;
const getawaySquads = [{ builds: [build540, build541], start: "2018-09-06", end: "2018-09-11" },
  { builds: [build540, build541], start: "2018-09-13", end: "2018-09-18" }];
const getawayDuos = [{ builds: [build540, build541], start: "2018-09-11", end: "2018-09-13" }];
const update541Window = [{ builds: [build541, build541], start: "2018-09-18", end: "2018-09-27" }];
// 6.00 (CL-4395664, "6.00.0", and CL-4402180, "6.00", Update v6.00, 27 September 2018: Core has CL-4402180's paks, whose
// data the other plays on), Season 6: Athena/Playlists (every playlist asset of its 15 paks) holds only the defaults,
// Playlist_50v50 (50 V 50, PlaylistId 50, now with "Press jump to redeploy your glider when falling from large heights"),
// Playlist_Playground (35, Playground's four teams of four, Athena.Creative), Playlist_Soaring_50s (53) and
// Playlist_Fortnite_B_* / Playlist_Fortnite ("Final Five", left out as on 5.40). The Getaway's, Close Encounters', 50v50
// Solid Gold's and Soaring Solos' playlists are gone (High Stakes ended with Update v5.41). Its shipped DefaultGame.ini
// lists 5.41's lobby: the default Solo, Duo and Squad, Playlist_50v50 and Playlist_Playground (AdvertiseType Updated), all
// enabled. Update v6.00 names no limited time mode, so 6.00's lobby opens on Solo: its 50v50 (fiftyFiftySeason6, the new
// revision) and Season 5's Playground are on by default, as the shipped lobby has them (Update v6.01's "Playground Custom
// Options" and v6.20's spawnables have Playground running through Season 6, so with Original dates it runs from 27
// September to the season's end, 6 December), and Soaring 50's is there by its switch, with Original dates from the
// season's first day to Update v6.02's, 27 September to 10 October, on 6.00 and 6.01 (Core-Backend #367's list: Disco
// Domination took its place).
const build6000 = 4395664;
const build600 = 4402180;
// 6.01 (CL-4417689, "6.01.0", and CL-4424678, "6.01", Update v6.01, 3 October 2018: Core has CL-4424678's paks, whose data
// the other plays on): Athena/Playlists (every playlist asset of its 15 paks, against 6.00's) keeps Playlist_50v50 and
// Playlist_Soaring_50s byte for byte and changes two. Playlist_Playground now names UserOptions, Playgrounds_UserKnobsV1,
// and the UserKnobsModifier: Update v6.01's "Playground Custom Options ... Allowing you to change settings such as starting
// health, time of day, gravity, and more!" (seven options, each a property of a Creative mutator: Shields, Health, Drop
// Items When Eliminated, Fall Damage, Gravity, Time of Day, Player Names & Location; the lobby sends the party's choices
// with its ticket and the matchmaking service hands them to the server, matchmaking/service.js customMatchOptionsOf).
// Playlist_Fortnite_B_Solo ("Final Five", left out as before) drops bNoDBNO. And one is new: 50v50/Disco's Playlist_Disco
// (PlaylistId 202, "Disco Domination", two teams of 50 in squads of 4, MissionGen_Disco, RedeployGlider_Modifier and
// DiscoGameModifier), Update v6.02's limited time mode (10 October 2018), cooked a week ahead of it. Its shipped
// DefaultGame.ini lists 6.00's lobby unchanged (the default Solo, Duo and Squad, Playlist_50v50 and Playlist_Playground,
// AdvertiseType Updated). So 6.01's lobby is 6.00's: its 50v50 and Playground on by default (Playground through Season 6
// with Original dates), Soaring 50's by its switch (6.00's dates), and Disco Domination by its switch too (🟡 6.01 was never played with
// it: Update v6.02 brought it, so it has no Original dates here).
const build6010 = 4417689;
const build601 = 4424678;
// 6.02 (CL-4442095, "6.02.0", and CL-4461277, "6.02", Update v6.02, 10 October 2018: Core has CL-4461277's paks, whose data
// the other plays on): Athena/Playlists (every playlist asset of the 13 paks that mount, against 6.01's) keeps the
// defaults, Playlist_50v50, Playlist_Soaring_50s, Playlist_Disco and the "Final Five" ones byte for byte (Playground gains
// bForceCameraFadeOnRespawn, false) and adds six:
// - 50v50/Disco's Playlist_Disco_32 (PlaylistId 217, "Disco Domination" again: two teams of 32 in squads of 4, 24 to 64
//   players, the same MissionGen_Disco, RedeployGlider_Modifier and DiscoGameModifier), a smaller Disco Domination no
//   notes name;
// - HighExplosives' Playlist_HighExplosives_Solo and _Squads (23 and 24, 3.5.1's ids: "High Explosives", "Explosive
//   weapons everywhere!", MissionGen_AthenaEvent23 and the ResourceCapModifier; the Solo one on 5.10's Fly Explosives
//   tables, AthenaCompositeLTD/LP/GD_FlyExplosives, the Squads one on HighExplosives' own);
// - SteadyStorm's Playlist_Steady_Solo, _Duos and _Squads (160 to 162, 5.21's ids and assets' names: "The storm absolutely
//   will... not... stop. Ever!", MissionGen_SteadyStorm, profile stats on).
// Update v6.02: "Limited Time Mode: Disco Domination ... Two teams battle it out! Respawning will be turned on until the
// third (last) storm circle. Five dance floors will appear on the map whenever the storm is not moving ... The first team
// to fill their dance bar to 100% will win the match ... Glider redeploy is activated in this mode ... This mode uses 50v50
// levels of loot and resources": Playlist_Disco, 6.02's new mode (the Fortnite Wiki's Disco Domination: "introduced on
// October 10th 2018"). Its shipped DefaultGame.ini is 6.01's byte for byte, so it lists 6.00's lobby and Epic turned the
// mode on from its servers. So on 6.02 Disco Domination is on by default (its switch turns it off) and listed by the
// backend as New, as 5.41's Soaring Solos; with Original dates it runs from 10 October to Update v6.10's day, 16 October
// (🟡 the end: Update v6.10's notes still list the mode, "What's New? Reduced all bandage spawns by 50% ...", so Epic ran
// it on into 6.10; 6.02 itself was played until that day). The 32 a side one, High Explosives and Steady Storm are there
// by their switches (🟡 nothing found names or dates them in October 2018). 50v50, Playground and Soaring 50's are as on
// 6.01.
const build6020 = 4442095;
const build602 = 4461277;
// 6.10 (CL-4464155, "6.10.0", CL-4476098, "6.10.1", and CL-4480234, "6.10", Update v6.10, 16 October 2018: Core has
// CL-4480234's paks, whose data the other two play on): Athena/Playlists (every playlist asset of its 8 paks, against
// 6.02's) keeps Playlist_DefaultSolo, the High Explosives pair and Playground (it gains ServerMetricsEventFrequency),
// changes five and adds eleven:
// - Playlist_50v50 and Playlist_Soaring_50s lose RedeployGlider_Modifier from their ModifierList (their descriptions still
//   promise the redeploy: Update v6.10's "Glider Redeploy now functions properly in game modes that support this feature")
//   and gain RatingType largeTeam and bUpdateMMR, as the default Duo and Squad gain RatingType team; Playlist_Disco and
//   Playlist_Disco_32 lose the modifier too and keep DiscoGameModifier.
// - 50v50/Disco's Playlist_Disco_40 (PlaylistId 218, two teams of 40, 24 to 80 players) and Playlist_Disco_Alt (230, two
//   teams of 50 on DiscoGameModifierNoA): two more Disco Dominations no notes name.
// - Blitz's Playlist_Blitz_Solo, _Duos and _Squads (36, 37 and 19, 3.5.1's ids; "Blitz! v2", "matches that are 15 minutes
//   long or less", MissionGen_AthenaEvent36, 37 and 8, tables of their own).
// - Soaring's Playlist_GRD_Solo, _Duos and _Squads (223 to 225: "Solo", "Duos" and "Squads" with RedeployGlider_Modifier,
//   bIsDefaultPlaylist set and profile stats on: the default modes with glider redeploy; 🟡 Update v6.10 names no such
//   mode).
// - Showdown's Playlist_Showdown_Solo, _Duos and _Squads (58071 to 58073, "Tournament": MinPlayers 80, Strategy
//   BattleRoyaleStrategy_Showdown, bEnforceFullSquadInUI, ShowdownLoading and ShowdownScoringHUD), the in-game tournaments'
//   playlists (tournaments/store.js). They are no lobby mode: the shipped DefaultGame.ini lists them disabled, and the
//   client itself turns on the one its current event names (UFortGameInstance::GetPlaylistAccess, CL-4480234 0xE7EFA0).
// - Gone: SteadyStorm's three playlists (and its game data), which 6.02 had.
// Its shipped DefaultGame.ini lists the defaults, Playlist_50v50 as one of them (bIsDefaultPlaylist and
// bVisibleWhenDisabled set, bDisplayAsLimitedTime false, DisplayPriority 3, where 6.02 had it a limited time mode at 10),
// Playlist_Playground as before and the three Showdown playlists, disabled, at 50 to 52 (services/fortnite/cloudstorage.js).
// Update v6.10: "Limited Time Mode: Disco Domination ... What's New? Reduced all bandage spawns by 50%. Removed all Common
// weapons ... Brought in the side dance floors closer to the Storm edge. Reduced max respawn distance by 20%": the mode
// runs on, so 6.02's Disco Domination entry covers 6.10, on by default; with Original dates from Update v6.10's day, 16
// October, to Update v6.20's, 24 October (🟡 the end: the day Epic took the mode down isn't in the notes). The 40 a side and
// Alt Disco Dominations, Blitz! v2 and the glider redeploy defaults are there by their switches (🟡 nothing found names them
// in 6.10's days; Blitz!'s Original dates are 6.22's, below). 50v50, Playground, Soaring 50's, the 32 a side Disco
// Domination and High Explosives are as on 6.02.
const build6100 = 4464155;
const build6101 = 4476098;
const build610 = 4480234;
// 6.20 (CL-4497486, Update v6.20, 24 October 2018): Athena/Playlists (every playlist asset of its 14 paks, against 6.10's)
// keeps 6.10's but the glider redeploy defaults (Playlist_GRD_Solo, _Duos and _Squads are gone: Update v6.20's "Glider
// Redeploy is currently available in all game modes" is game data, AthenaGameData's Default.GliderRedeploy.CanRedeploy,
// 0 in 6.10's curve and 1 in 6.20's, so nothing here serves it), changes four (Playground gains
// bAllowLayoutRequirementsFeature, the Port-A-Challenges; the three Showdown playlists gain bIsTournament,
// SessionAssignmentChannel OT, MaxPendingMatches 200 and MaxBucketCapacity 10000) and adds eleven:
// - Fortnitemares' Playlist_Deimos_Solo, _Duo and _Squad (PlaylistId 47 to 49, "Fortnitemares", 100 teams of 1, 2 and 4,
//   AthenaGameData_Deimos, the modifiers GameplayMod_DeimosAI, _DeimosMissions, _DeimosRiftDrop and _DeimosDifficulty<size>:
//   the Cube Monsters, "Cube Fragments spawn Cube Monsters ... Large Cube Fragments are found near corrupted areas"). Its
//   challenges count only there (their objective stats' context Athena.Playlist.Deimos). The shipped DefaultGame.ini lists
//   none of them (Epic's lobby turned them on), so they are an LTM of their own here, on by default and listed as New, with
//   Original dates from Update v6.20's day, 24 October, to Update v6.21's "Fortnitemares in Battle Royale ends on Sunday,
//   November 4 at 1 PM Eastern Time" (18:00 UTC). Epic's lobby put them in the defaults' place (Core-Backend #348: during
//   Fortnitemares the mode select had Fortnitemares Solo, Duos and Squads, not the normal three), which the files don't say:
//   that was Epic's FrontEndPlaylistData hotfix. So while each is on, its default (`replaces`) is taken off the lobby and
//   it takes the default's place (defaultReplacements, services/fortnite/cloudstorage.js), unless the admin panel turns
//   that off (settings fortnitemaresReplacesDefaults, on by default). 🟡 Epic's exact access values for them aren't in any
//   file read; Core gives them the defaults' own (bIsDefaultPlaylist, the defaults' priorities, no limited time banner).
//   On 6.21 they end at the Butterfly, as Epic's did (Core-Backend #354; `untilButterfly`): they follow the Leaky Lake's
//   state (events/butterfly.js leakyLakeState) rather than the dates. Before the event (POI0) they are on by their switch,
//   whatever Original dates says, and after it (POI1) off, so Solo, Duos and Squads are back; the Butterfly card's "Before
//   the event" brings them back with the pre-event map. Without POI0 6.21's Cube Monster spawners don't run anyway
//   (events/events.js). 6.20 (no Butterfly) keeps its dates.
//   Core-Backend #367: on its first day Epic took Fortnitemares Duos and Squads down for about four hours, the normal Duos
//   and Squads in their place (the list; Dexerto, 24 October 2018, quotes Epic's "We have disabled Fortnitemares in Battle
//   Royale while we investigate issues with matchmaking", without naming the modes, and dates its return 11:15 AM
//   Eastern, 15:15 UTC).
//   With Original dates on, the admin panel's outage option (settings fortnitemaresOutage, off by default) replays it:
//   Duos' and Squads' window stops from 11:15 to 15:15 UTC on 24 October (🟡 the start is four hours before, the list's
//   "about 4 hours"; Kotaku has Epic's long-queue notice at about 7 AM Eastern), so their defaults are back in the lobby
//   meanwhile (#348's replacement follows each mode). The list names the stand-ins "Soaring 50s Duos and Squads": 6.20's
//   paks have no such playlist (5.41's Soaring Duos and Squads are gone since 6.00), and its default Duos and Squads have
//   glider redeploy (above), so those are what come back. Solo keeps its whole window.
// - Playlist_Deimos_SoloCN, _DuoCN and _SquadCN (147 to 149): the same for China's region, no mode here.
// - Playlist_Deimos_SoloShow, _DuoShow and _SquadShow (59071 to 59073, "Tournament"): Fortnitemares' tournament playlists,
//   which the shipped DefaultGame.ini lists disabled at 53 to 55 beside the Showdown ones' 50 to 52, so in-game
//   tournament playlists as 6.10's Showdown ones (tournaments/store.js).
// - Disco Domination's Playlist_Disco_40_Alt (231, 2 × 40) and _32_Alt (232, 2 × 32), on DiscoGameModifierNoA as
//   Playlist_Disco_Alt.
// The shipped list also enables Playlist_CreativeTestIsland (DisplayPriority 16), whose playlist asset isn't in the paks:
// it isn't listed here. Disco Domination's Original dates end on 24 October (above), so on 6.20 it is there by its switch.
// 6.21 (CL-4526925, Update v6.21, 1 November 2018): Athena/Playlists (every playlist asset of its 6 paks, against 6.20's)
// keeps every 6.20 playlist and adds none; the Deimos ones (and their CN ones) change, on MissionGen_Athena now (6.20's
// MissionGen_AthenaEvent47 to 49 are gone), and Playlist_Playground gains PlaygroundModifiers (CreativeMutator_POIOverride),
// beside a new GameplayModifier, ButterflyEventModifier, which Athena_GameMode registers in every match. Its DefaultGame.ini's
// lobby list is 6.20's line for line. So every 6.20 mode runs to 6.21, as it was, Fortnitemares' Original dates with them
// (they end on 4 November, 6.21's fourth day: events/events.js has the POI0 its spawners now need). Core-Backend #367's
// list has Disco Domination back from 4 November to Update v6.22's day, the 6th: Playlist_Disco's Original dates from
// Fortnitemares' end, 18:00 UTC (🟡 the hour: the list gives the day, and Fortnitemares ran to 1 PM Eastern).
// 6.22 (CL-4543176, Update v6.22, 6 November 2018: "Fortnitemares has come to an end in Battle Royale"): Athena/Playlists
// (every playlist asset of its 13 paks, against 6.21's) drops Fortnitemares' Playlist_Deimos_Solo, _Duo and _Squad, their
// CN and tournament (Show) playlists, and five of the six Disco Dominations (Playlist_Disco, _Disco_40, _Disco_Alt,
// _Disco_40_Alt and _Disco_32_Alt: only Playlist_Disco_32 is left), keeps the rest, and adds one:
// - Team Terror, Deimos/Playlist_Deimos_50v50 (its PlaylistName is Playlist_Deimos_50, which the lobby, the matchmaking
//   bucket and the gameserver's playlist manager go by; PlaylistId 450; "Team Terror", "Monsters have invaded the Battle
//   Royale island! Two teams will battle it out as Cube Monsters monsters join the fight"): 2 teams of 32 (MinPlayers 24,
//   MaxPlayers 64, squads of 4, bIsLargeTeamGame, RatingType largeTeam, a Battle Bus for each team as 50v50's), glider
//   redeploy, the Deimos modifiers (GameplayMod_DeimosAI, _DeimosMissions, _DeimosRiftDrop and the new
//   _DeimosDifficulty50v50) on MissionGen_DeimosLarge, AthenaGameData_Deimos_50v50, the large teams' loot
//   (DeimosLootTiers_LargeTeam, DeimosLootPackages_LargeTeams) and 50v50's resource rates. Update v6.22: "Two teams of 32
//   players ... Monster spawners are scattered throughout the map and also appear each time the storm closes in to a new
//   circle ... Gold monsters and monster spawners drop Legendary items". The shipped DefaultGame.ini lists it nowhere (its
//   lobby list is 6.21's line for line: Epic's hotfix turned it on), so it is an LTM of its own here, on by default and
//   listed as New (a server owner's request: "enable the playlist by default"), with Original dates from Update v6.22's day,
//   6 November, to Update v6.30's, 14 November (🟡 the day Epic took it down isn't in the notes). It takes no default
//   mode's place: Fortnitemares' replacement (#348) is 6.20's and 6.21's Deimos playlists' alone. 6.22's Cube Monster
//   spawners no longer wait for a calendar flag: its Deimos_Mission_RiftSpawners_Static and _Dynamic set no
//   RequiredEventFlag (6.21's named POI0).
// Core-Backend #367: Update v6.22's Blitz! is 6.10's Blitz playlists (36, 37, 19). It returned with the update on 6 November
// and was removed on the 9th, when Disco Domination returned (Dexerto, 9 November: three days after it came back), so its
// Original dates are 6 November to the 9th, there by its switches otherwise. The Disco Domination that replaced it is
// Playlist_Disco_32, the only one 6.22's paks keep (Dexerto France, 9 November 2018: "Disco vient de remplacer le mode
// Blitz"), so its Original dates are the 9th to Update v6.30's day, the 14th (the issue's list has no window there: the
// sources do).
// 6.30 (CL-4573096, Update v6.30, 14 November 2018, and Content Update v6.30, 20 November; its files are dated 19 November):
// Athena/Playlists (every playlist asset of its 9 paks, against 6.22's) drops Blitz! (36, 37, 19), keeps the rest (Team
// Terror's Playlist_Deimos_50v50 among them, its teams, modifiers and tables 6.22's, and Playlist_Disco_32), brings back 6.20's Playlist_Disco_32_Alt
// (232) and adds three modes, none of which its shipped DefaultGame.ini lists (its lobby list is 6.22's and the
// ShowdownAlt tournaments, disabled; Epic's hotfixes turned them on):
// - Food Fight, Barrier/Playlist_Barrier (204, "Food Fight: Defend the Mascots"): 2 teams of 24 (MinPlayers 24, MaxPlayers
//   48, squads of 4, bIsLargeTeamGame, a Battle Bus for each team), BarrierModifierDefinition, MissionGen_Barrier, its own
//   loot, game data and resource rates; and Playlist_Barrier_12 (206), the same with 2 teams of 12 (18 to 24 players).
//   Update v6.30: "Two teams on either side of the map. A huge barrier runs down the middle ... destroy the enemy's mascot
//   to win the match!" (the notes give no team size: the data's is 24). Food Fight (Playlist_Barrier) is on by default
//   and listed as New, its Original dates Update v6.30's day, 14 November, to Update v6.31's, 27 November, whose paks drop
//   it (Core-Backend #367's list: it ran beside Wild West from the 20th); the 12 a side one is by its switch.
// - Wild West, WW/Playlist_WW_Solo (900), Playlist_WW_Duo (901, PlaylistName Playlist_WW_Duos) and Playlist_WW_Squad (902,
//   Playlist_WW_Squads): Battle Royale with its own loot (Content Update v6.30: "Hunting Rifles, Shotguns and Dynamite"),
//   game data and resource rates. On by default and listed as New, their Original dates the Content Update's day, 20
//   November, to Update v6.31's, 27 November (🟡 Epic's end isn't in the notes).
// - The Scavenger Pop-Up Cup's tournament playlists, Showdown/Playlist_ShowdownAlt_Solo, _Duos and _Squads (58074 to 58076,
//   bIsTournament, the Showdown modifiers): in-game tournaments' as the Showdown ones, no lobby mode.
// Core-Backend #367's list has Disco Domination on 6.30 too, 14 to 27 November (Update v6.30 keeps glider redeploy "in the
// larger team modes (e.g. Soaring 50s, Disco Domination etc.)"): Playlist_Disco_32's Original dates go on from 6.22's to
// Update v6.31's day. 6.30's paks have two Disco Dominations, Playlist_Disco_32 and _32_Alt, the same but for the modifier
// (DiscoGameModifier, DiscoGameModifierNoA); 🟡 which one Epic's lobby offered isn't known, so the Alt stays by its switch.
// 6.31 (CL-4573279, Update v6.31, 27 November 2018): Athena/Playlists (every playlist asset of its 15 paks, against 6.30's)
// drops Food Fight (Barrier), Wild West (WW) and Team Terror (Playlist_Deimos_50v50; only Deimos' game data stays), keeps
// the rest (50v50, Soaring 50's, Disco Domination 32 v 32 and its Alt, High Explosives, Playground, the Showdown and
// ShowdownAlt tournaments) and adds one mode, which its shipped DefaultGame.ini doesn't list (its lobby list is 6.30's;
// Epic's hotfix turned it on). Core-Backend #367: High Explosives returned with this update too (Dexerto's 29 November
// guide has it in 6.31; 🟡 the notes don't date its return), so its Original dates are the update's day, 27 November, to the
// season's end:
// - Team Rumble, Respawn/Playlist_Respawn_24 (280, "Two large teams fight for the Victory Royale in an action-packed mode
//   where the first team to get 100 eliminations wins!"): 2 teams of 20 (MinPlayers 24, MaxPlayers 40, squads of 4,
//   bIsLargeTeamGame, a Battle Bus for each team, WinConditionType MutatorControlledGoalScore, DBNO NotWhenRespawning),
//   RespawnGameplayModifier, MissionGen_Respawn, its own loot and game data, 50v50's resource rates. Update v6.31: "Two
//   teams of 20 players ... respawn after 5 seconds ... The first team to 100 eliminations wins." On by default and listed
//   as New, its Original dates Update v6.31's day, 27 November, to the season's end, 6 December (🟡 Epic's end isn't in
//   the notes: Update v7.00's day).
// The ShowdownAlt playlists are Update v6.31's Alchemist Pop-Up Cup ("A material cap of 500 Wood, 500 Stone, 500 Metal,
// Harvesting Rate Increased by 40%, +50 Health on Eliminations, Storm Surge"), the same assets as 6.30's Scavenger.
const build620 = 4497486;
const build621 = 4526925;
const build622 = 4543176;
const build630 = 4573096;
const build631 = 4573279;
// Season 6's Original dates (Core-Backend #367, 90sNath's list, each window to the day the next mode took its place; the
// season's last day is 5 December, Update v7.00 came on the 6th), each on the builds whose paks have its playlist:
// - Soaring 50's 27 September to 10 October (6.00, 6.01);
// - Disco Domination 10 to 24 October (6.02, 6.10), 4 to 6 November (6.21) and 14 to 27 November (6.30), and, from the
//   sources rather than the list, 9 to 14 November (6.22), when it replaced Blitz!;
// - Fortnitemares 24 October to 4 November (6.20, 6.21), in Solo's, Duos' and Squads' place (#348), with its launch-day
//   outage as an option;
// - Blitz! 6 to 9 November and Team Terror 6 to 14 November (6.22), Food Fight 14 to 27 November and Wild West 20 to 27
//   November (6.30), Team Rumble and High Explosives 27 November to the season's end (6.31).
// The list's Close Encounters, Sniper Shootout and Solid Gold have no Season 6 dates: no Season 6 build's paks have their
// playlists (no Playlist_Close_*, _Snipers* or _SolidGold_* in 6.00's to 6.31's Athena/Playlists, which each build's
// bring-up read whole, and 6.20's and 6.30's again for #367), so no build here could offer them.
const season6Window = [{ builds: [build6000, build631], start: "2018-09-27", end: "2018-12-06" }];
const soaringSeason6Window = [{ builds: [build6000, build601], start: "2018-09-27", end: "2018-10-10" }];
const teamTerrorWindow = [{ builds: [build622, build622], start: "2018-11-06", end: "2018-11-14" }];
// Blitz! v2 returned in Update v6.22 on 6 November 2018 and was removed on the 9th, when Disco Domination returned.
const blitzSeason6Window = [{ builds: [build622, build622], start: "2018-11-06", end: "2018-11-09" }];
// High Explosives returned with Update v6.31 on 27 November 2018 and ran to the season's end.
const highExplosivesSeason6Window = [{ builds: [build631, build631], start: "2018-11-27", end: "2018-12-06" }];
const foodFightWindow = [{ builds: [build630, build630], start: "2018-11-14", end: "2018-11-27" }];
const wildWestWindow = [{ builds: [build630, build630], start: "2018-11-20", end: "2018-11-27" }];
const teamRumbleWindow = [{ builds: [build631, build631], start: "2018-11-27", end: "2018-12-06" }];
// Fortnitemares ends on 4 November at 1 PM Eastern (Update v6.20's notes).
const fortnitemaresEnd = Date.parse("2018-11-04T18:00:00.000Z");
const fortnitemaresWindow = [{ builds: [build620, build621], start: "2018-10-24", end: fortnitemaresEnd }];
// Its launch-day outage (Core-Backend #367, 6.20's note above): Duos and Squads off from 11:15 to 15:15 UTC on 24 October
// while the admin panel's option is on (settings fortnitemaresOutage, off by default), Original dates only.
export const fortnitemaresOutage = { start: Date.parse("2018-10-24T11:15:00.000Z"), end: Date.parse("2018-10-24T15:15:00.000Z") };
export const fortnitemaresOutageOn = (settingsValue) => settingsValue?.fortnitemaresOutage === true;
const fortnitemaresTeamsWindow = [
  { builds: [build620, build621], start: "2018-10-24", end: (settings) => (fortnitemaresOutageOn(settings) ? fortnitemaresOutage.start : fortnitemaresEnd) },
  { builds: [build620, build621], start: (settings) => (fortnitemaresOutageOn(settings) ? fortnitemaresOutage.end : fortnitemaresEnd), end: fortnitemaresEnd }
];
const discoDominationWindow = [{ builds: [build6020, build602], start: "2018-10-10", end: "2018-10-16" },
  { builds: [build6100, build610], start: "2018-10-16", end: "2018-10-24" },
  { builds: [build621, build621], start: fortnitemaresEnd, end: "2018-11-06" }];
// 6.22's and 6.30's Disco Domination, the 32 a side one (the only one 6.22's paks keep).
const discoDomination32Window = [{ builds: [build622, build622], start: "2018-11-09", end: "2018-11-14" },
  { builds: [build630, build630], start: "2018-11-14", end: "2018-11-27" },
  // The 14 Days of Fortnite's Disco Domination, its days 5 and 6 (7.00's Playlist_Disco_32, below).
  { builds: [4629139, 4629139], start: "2018-12-23", end: "2018-12-25" }];
// 7.00 (CL-4629139, Update v7.00, 6 December 2018), Season 7: Athena/Playlists (every playlist asset of its 16 paks)
// keeps 6.31's (50v50, Soaring 50's, Disco Domination 32 v 32 and its Alt, High Explosives Solo and Squads, Playground,
// Team Rumble, the Showdown and ShowdownAlt tournaments) and adds Season 7's: Playlist_PlaygroundV2 and _4 (35, "Creative",
// Athena.Creative: the Creative subgame's islands, the `creative` mode below), Playlist_Playground16 (35, 16
// players), Classic (Playlist_Classic_Solo, _Duos, _Squads: 214 to 216, "Classic Solos/Duos/Squads"), Close Encounters
// (Shotguns: 44 to 46, Playlist_Close_Solo, _Duos, _Squad, back from 5.41), Sniper Shootout (Snipers: 39, 40 and 41
// Playlist_Snipers), Soaring Solos, Duos and Squads (185 to 187, back from 5.41) and Vamp (Playlist_Vamp_Solo, _Duo,
// _Squad: 265 to 267, "Vamp", the 14 Days of Fortnite's Siphon). Its shipped DefaultGame.ini's lobby is the default Solo,
// Duo and Squad, Playlist_50v50, Playlist_Playground (AdvertiseType Updated) and Playlist_PlaygroundV2 (bDisplayAsNew),
// with the tournaments disabled. Update v7.00 names no limited time mode; Update v7.01 (11 December) brought Close
// Encounters ("Close quarters combat with Shotguns & Jetpacks!"), whose playlists 7.00's paks already have. The 14 Days of
// Fortnite (19 December 2018 to 1 January 2019, a large mode every two days and a small one each day; the Fortnite Wiki's
// day list, its days 18 December + n) used these 7.00 playlists: Unvaulted (Squads, Playlist_Classic_Squads, the tile Epic's
// later page names for it) on the 19th, Siphon (Solo, Playlist_Vamp_Solo) the 20th, Disco Domination the 23rd and 24th,
// Sniper Shootout (Duos) the 23rd, Close Encounters (Squads) the 24th, Team Rumble the 25th and 26th, High Explosives
// (Squads) the 31st; its other modes (Teams of 33, Team Terror, Barebones, Slide, Solid Gold, Score Royale, Food Fight, Ground
// Game, Sneaky Silencers, Close Encounters 50s, Wild West, Steady Storm, High Explosives 50s, One Shot) have no playlist in
// 7.00's paks (Content Update v7.10's), so no build here could offer them. On by default: 7.00's lobby's 50v50 and
// Playground, Team Rumble (6.31's, on by default there and kept in 7.00's paks) and Update v7.01's Close Encounters (as 6.30's
// Content Update modes were); the rest by their switches, each with the Original dates above (🟡 Close Encounters' end isn't
// in the notes: Update v7.10's day, 18 December, here).
const build700 = 4629139;
// 7.10 (CL-4667333, Update v7.10, 18 December 2018), Season 7: the 14 Days of Fortnite's build. Its Athena/Playlists (every
// playlist asset of its paks, all but the keyed pakchunk1000) keeps 7.00's but Playlist_PlaygroundV2_4, and brings back or
// adds the 14 Days' modes: Teams of 33 (Playlist_33: 151, 3 teams of 33 in squads of 4, "Three teams of thirty-three
// players fight to the finish!", new), Team Terror (Playlist_Deimos_50: 450), Food Fight (Playlist_Barrier and _12, and
// Playlist_Barrier_16: 207, 2 × 16, new), Close Encounters 50's (Playlist_Close_50: 4750, 2 × 50, new), High Explosive
// 50s (Playlist_50v50HE: 203, 2 × 50, new), Barebones (Playlist_Hard_Solo, _Duos, _Squads: 240 to 242, new), Slide
// (Playlist_Slide_*: 160 to 162), Ground Game (Playlist_Ground_*: 110 to 112, new), Sneaky Silencers (Playlist_Sneaky_*:
// 260 to 262), One Shot (Playlist_Low_*: 250 to 252, new), Score Royale, Solid Gold, Steady Storm and Wild West, and a
// few never offered in Season 7 (Blitz!, Fly Explosives, Final Fight, Teams of 20, Solid Gold 50s, Trios, Infinite Blades,
// Playlist_Fortnite_B_*), which have no mode here. Its shipped DefaultGame.ini's lobby is 7.00's but the tournaments'
// lines (the Showdown and ShowdownAlt playlists aren't listed any more; the in-game tournaments' own window turns theirs
// on, tournaments/showdown.js).
// Update v7.10: "The 14 Days of Fortnite event will feature both new and returning LTMs. Large team modes switch every two
// days and small team modes rotate every 24 hours. Starting December 19, log in each day at 9 AM ET(1400 UTC) to find out
// which modes are available to explore." The Fortnite Wiki's 14 Days of Fortnite has the days: large Teams of 33 (days 1
// and 2), Team Terror, Disco Domination, Team Rumble, Food Fight, Close Encounters 50's and High Explosives 50's (days 13
// and 14); small Unvaulted (Squads), Siphon (Solo), Barebones (Squads), Slide (Solo), Sniper Shootout (Duos), Close
// Encounters (Squads), Solid Gold (Squads), Score Royale (Duos), Ground Game (Squads), Sneaky Silencers (Solo), Wild West
// (Squads), Steady Storm (Solo), High Explosives (Squads) and One Shot (Squads). Each window here is its day(s) from 14:00
// UTC (day 1: 19 December 2018), on 7.10. Which Food Fight and Disco Domination playlists the 14 Days used is read from
// Epic's later page (LawinServer's contentpages.json copy, 2019): the 14 Days' tiles, BR_LTM_<mode> as Unvaulted's and
// Siphon's, name Playlist_Barrier_16 (BR_LTM_FoodFight16), new in 7.10's paks, and Playlist_Disco_32_Alt
// (BR_LTM_HolidayDisco: the wiki's "During the 14 Days of Fortnite rerun of Disco Domination, it featured unique holiday
// tracks"), and Wild West's Squads BR_LTM_WildWest; Teams of 33's tile is BR07_14-DoF_Social (🟡 the playlists are read
// from the tiles' names, not from a schedule of Epic's). On by default (as 6.30's Content Update modes were): every 14
// Days mode, besides 7.00's 50v50, Playground, Team Rumble and Close Encounters; 7.00's other modes on 7.10 by their
// switches. Without Original dates every one of them is on at once, as Epic never ran them; with them, each on its day.
const build710 = 4667333;
// 7.20 (CL-4727874, Update v7.20, 15 January 2019), Season 7. Its Athena/Playlists (every playlist asset of its paks, all
// but the keyed pakchunk1001 and 1003) are 7.10's and nine more, the Ice Storm's: Playlist_Deimos_Solo_Winter, _Duo_Winter
// and _Squad_Winter (282 to 284, "Ice Storm", Athena.Playlist.Deimos.*: Battle Royale with the Ice Legion), their _WinterCN
// copies (285 to 287) and the in-game tournaments' _WinterShow (58288 to 58290). Its shipped DefaultGame.ini's lobby is
// 7.10's. Update v7.20: "Limited Time Mode: One Shot ... There's low gravity and every player has 50 health. Snipers are
// the only weapon and Bandages the only healing item" (One Shot's Squads, Playlist_Low_Squads: the press's "Squads
// gameplay"); the Ice Storm (the Fortnite Wiki: 19 January 2019, 11:00 AM PST) brought the Ice Legion to the map (gone
// with Update v7.30, 29 January: "Vaulted ... Ice Legion"), which 7.20's Ice Storm playlists put in Solo, Duos and Squads
// (replacing them, as 6.20's Fortnitemares playlists did); Content Update v7.20 (22 January): "Limited Time Mode: Sniper
// Shootout ... Reviving 'Down But Not Out' teammates in Duos & Squads is deactivated" (Solo, Duos and Squads,
// Playlist_Snipers_*). On by default, each by its Original dates (🟡 One Shot's and Sniper Shootout's ends are the next
// mode's day, no source gives them): One Shot from 15 to 22 January, Sniper Shootout from 22 to 29 January, the Ice Storm
// modes from the Ice Storm to 29 January. 7.10's 14 Days of Fortnite modes stay 7.10's ("The 14 Days of Fortnite event
// has ended"); 7.00's and 7.10's other modes run to 7.20 with their switches, but 7.00's Sniper Shootout (Solo, Squads),
// which 7.20's own entries below take over.
const build720 = 4727874;
// 7.30 (CL-4834550, Update v7.30, 29 January 2019), Season 7. Its Athena/Playlists (every playlist asset of its paks, all
// but the keyed pakchunk1000, 1003 and 1006) are 7.20's and six more: Playlist_Omaha (285, "NFL Rumble": Team Rumble's
// rules for the Big Game's two teams, two teams of 20 in squads of 4; 285 is also Playlist_Deimos_Solo_WinterCN's id, which
// Core doesn't serve) and Playlist_Music_Low, _Med, _High, _Higher and _Highest (321 to 325, "Party at Pleasant Park":
// "Drop in to Pleasant Park and enjoy the show. Respawn enabled.", Athena.Playlist.Concert: Showtime's own playlists, the
// only ones where BP_FestivusManager plays the concert, events/festivus.js; 48 to 100 players, two teams of 24 to 50 in
// squads of 4). Its shipped DefaultGame.ini's lobby is 7.20's and Playlist_Creative_TDM_v1, which no playlist asset of its
// paks is. The Fortnite Wiki: the Showtime concert on 2 February 2019 (11 AM and 11 PM PST), NFL Rumble's "release_date
// February 3rd 2019" (Super Bowl LIII's day), and Content Update v7.30 (5 February): "Limited Time Mode: Wild West Duos ...
// We've begun testing a new schedule for Limited Time Modes. Playlists will rotate every couple of days". On by default,
// each by its Original dates: Party at Pleasant Park from 2 February to the encore's end (07:10 UTC on the 3rd; 🟡 the
// playlist's own hours aren't recorded; Playlist_Music_Highest, the 100-player one, as no source says which of the five Epic ran), NFL Rumble from 3
// to 5 February and Wild West Duos from 5 to 7 February (🟡 the ends are the next rotation's day, as Content Update v7.30
// put it; no source gives them). 7.20's Ice Storm modes stay 7.20's (Update v7.30 vaulted the Ice Legion); 7.20's One
// Shot, and 7.00's to 7.10's other modes, run to 7.30 with their switches.
const build730 = 4834550;
// 7.40 (CL-5046157, Update v7.40, 14 February 2019), Season 7's last. Its Athena/Playlists (every playlist asset of its paks,
// all but the keyed pakchunk1000, 1001 and 1002) are 7.30's and 21 more: Playlist_Love_Solo, _Duos and _Squads (345 to 347,
// "Love Shot": "Low Gravity. Every player has 50 health. Cupid's Crossbow is the only weapon, Bandages are the only healing
// item"), Playlist_Sword_Solo, _Duos and _Squads (335 to 337, "Sword Fight": Epic or better weapons and the Infinity Blade
// in chests), Playlist_Toss_Solo, _Duos and _Squads (340 to 342, "Catch!": throwables only), Playlist_Hover (320, 2 × 40),
// Playlist_Hover_64 (326, 2 × 32) and Playlist_Hover_48 (348, "Driftin' 20's", 2 × 24; "Driftin'", Athena.Playlist.Hover.
// LargeTeam: Red Supply Drops with a Driftboard each), Playlist_Unvaulted_* (330 to 332), Playlist_Gungame_Solo and _Reverse
// (999, 1000, 20 players), Playlist_Showdown_Trios and Playlist_ShowdownAlt_Trios (58077, 58078: the tournaments' trios),
// and Creative's Playlist_Creative_PlayOnly and Playlist_Creative_TDM_v1 (35); Playlist_Trios now takes 100 players. Its
// shipped DefaultGame.ini's lobby is 7.30's. The Fortnite Wiki: Love Shot, Valentine's Day's (Update v7.40, 14 February
// 2019); Sword Fight's "release_date February 15th 2019" (Squads); Content Update v7.40 (19 February): "Limited Time Mode:
// Driftin' ... Two teams of 32 players" (Playlist_Hover_64) and "Limited Time Mode: Catch!" (Solo, Duos and Squads, the
// wiki's Throwdown). On by default, each by its Original dates: Love Shot (Duos, the wiki's two to a team) from 14 to 16
// February, Sword Fight (Squads) from 15 to 17 February, Catch! from 19 to 21 February (🟡 the ends are the rotation's two
// days, as Content Update v7.30 put it; no source gives them), and Driftin' from 19 February to the season's end (🟡 so the
// Overtime Challenges' "Play matches of Driftin' with a friend", from their ninth day, can be done). Their other playlists
// (Love Shot's Solo and Squads, Sword Fight's Solo and Duos, Driftin's 40 and 24 a side) by their switches; Unvaulted's,
// Gun Game's and the trios tournaments' aren't served (no record of Epic running them in Season 7; 7.40's Events tab asks
// Epic's events service, services/fortnite/events.js). 7.30's own modes stay 7.30's; 7.00's to 7.20's other modes run to
// 7.40 with their switches.
const build740 = 5046157;
const build800 = 5203069;
const build820 = 5625478;
const build840 = 6005771;
const build850 = 6058028;
const build851 = 6165369;
const build900 = 6337466;
const build901 = 6428087;
const build9100 = 6573057;
const build910 = 6639283;
const build920 = 6822798;
const build921 = 6922310;
const build930 = 7095426;
const build940 = 7315705;
// 9.40 (CL-7315705) and 9.41 (CL-7609292) keep 9.30's modes but the 14 Days of Summer's Bison, Pow, Race and Tag; 9.41's 231
// playlist assets and DefaultGame.ini's lobby are 9.40's exactly (the same playlist dump), so Season 9's modes run on to
// 9.41. Update v9.41's one mode, Creative's Prop Hunt ("Play StrayKite's Prop Hunt game as an LTM! ... available on July
// 25th": Playlist_Creative_PuppyHugs, 35, 2 × 8, already in 9.40's paks), isn't served: as Downtown Drop's, its
// PG_Island_GroupMaster_DirectMatch level loads the creator's published island, which isn't in the paks.
const season9Window = [{ builds: [build900, build941], start: "2019-05-09", end: "2019-08-01" }];
// 10.00 (CL-7658179, Update v10.00, 1 August 2019, and CL-7704164, Content Update v10.00, 6 August; CL-7658179 plays on
// CL-7704164's data), Season X's first build. Its 225 playlist assets are 9.41's less Creative's nine CW_Squad_FFA play-only
// ones, with Creative's Squad_Battle_16_A, _32_A and _32_B (Junkyard Juke, Sky Station Showdown, World Run) added; Team
// Rumble's (Playlist_Respawn_*) now carry Athena.Playlist.TeamRumble, which Season X's Missions count (build_structures_
// in_teamrumble...), and Solid Gold's are Solid Gold again. Its DefaultGame.ini's lobby puts Team Rumble
// (Playlist_Respawn_24) where 9.41's had 50v50, beside Playground and Creative, so Team Rumble is on by default and 50v50
// is a held Season 9 mode (events/buildplaylists.js). Content Update v10.00's "Limited Time Rotation: Arsenal ... Coming
// Soon. Team Type: Solos | Respawning: On" is Playlist_Gungame_Reverse (999, "Arsenal", 20 players, parties of 4 in
// 10.00's asset), served by its Original dates (🟡 no source gives its days: from the Content Update's day to Update
// v10.10's, 14 August) and off by default. Update v10.00's and Content Update v10.00's Creative LTMs (Junkyard Juke, Sky
// Station Showdown) load the creators' islands through PG_Island_GroupMaster_DirectMatch, as Prop Hunt, so they aren't
// served. Season 9's entries end with 9.41: 10.00 is a new season (seasonOf).
const build10000 = 7658179;
const build1000 = 7704164;
// 10.10 (CL-7955722, Content Update v10.10, 20 August 2019). Its 232 playlist assets are 10.00's 225 (each the same but its
// GameplayTagContainer, which 10.10 sets on nearly all of them, Team Rumble's and Heavy Metal's PlaylistUIData and texts,
// and Soaring 50s's own modifier, loot and game data) and seven more: Creative's Squad_Battle_16_B and _8_B ("World Run",
// Update v10.10's LTM, a creators' island through PG_Island_GroupMaster_DirectMatch, so not served), the Arena's
// Playlist_ShowdownTournament_Trios and _ShowdownTesting_Trios (the tournaments' trios; the Arena's Trios is
// Playlist_ShowdownAlt_Trios, #462) and Bounty's
// Playlist_Bounty_Solo, _Duos and _Squads (1101 to 1103; 🟡 no record of Epic running them on 10.10, so not served). Its
// DefaultGame.ini's lobby is 10.00's: Team Rumble, Playground and Creative run on. Update v10.10's "Unvaulted only in the
// Sword Fight Squads and Duos LTMs: Infinity Blade" is Playlist_Sword_Duos and _Squads (336, 337, 10.10's), served by their
// Original dates (🟡 no source gives their days: from Update v10.10's 14 August to its Content Update's 20 August) and
// off by default; Arsenal runs on to 10.10 by its dates.
const build1010 = 7955722;
// 10.20 (CL-8456527, Content Update v10.20, 3 September 2019). Its 232 playlist assets are 10.10's less the Score Royale
// three (Playlist_Score_Solo, _Duos and _Squads and their Score folder are gone, so they are no longer held, events/
// buildplaylists.js) and with three Creative play-only playlists more (Playlist_Creative_EpicPanda "Echo Point",
// _KaleTofu "Knock Town", _Splf "Spleef": creators' islands through PG_Island_GroupMaster_DirectMatch, not served). Arsenal
// (Playlist_Gungame_Reverse: solo parties, its weapons in ItemsToFullyLoad), Close Encounters (Playlist_Close_*: its jetpack,
// AGID_BoostJumpPack_Shotguns), Soaring 50s, Team Rumble's Duos and Squads and the Ashton, Mash and Wax UI data change; the
// others are 10.10's but for their GameplayTagContainer. Its DefaultGame.ini's lobby is 10.10's: Team Rumble, Playground
// and Creative run on. Update v10.20's and Content Update v10.20's notes name no LTM, so no new one is served; Arsenal and
// Sword Fight run on to 10.20 by their dates.
// 10.30 (CL-8569414, Update v10.30, 11 September 2019). Its 235 playlist assets are 10.20's and three
// Playlist_Ox_Fortnite_B_* (MissionGen_Fortnite_B, Athena.Playlist.FortniteB: a work-in-progress mode, not served); the
// default Solo, Duos and Squads, Team Rumble, the tutorial and the three Creative play-only playlists change. Its
// DefaultGame.ini's lobby is 10.20's. Update v10.30's notes name no LTM, so no new one is served; Team Rumble, Playground,
// Creative, Arsenal and Sword Fight run on to 10.30 by their dates.
// 10.31 (CL-8723043, Update v10.31, 18 September 2019). Its 235 playlist assets are 10.30's (the default Solo, Duos and
// Squads and the Arena and Showdown playlists change); its DefaultGame.ini's lobby is 10.30's. Update v10.31's notes name no
// LTM, so no new one is served; Season X's modes and the Arena run on to 10.31.
// 10.40 (CL-9380822, Update v10.40, 25 September 2019). Its 246 playlist assets are 10.31's 235 and eleven more:
// Athena/Playlists/Crucible's Playlist_Crucible_Solo (997, "The Combine": one player, MissionGen_Crucible on its own map,
// Athena/Maps/Crucible/Athena_Crucible, a timed course of targets with a leaderboard through the stats service; Update
// v10.40's "In this new playlist, your goal is to reach the end as fast as possible while eliminating all targets along the
// way"), served from its day to the season's end by its Original dates and off by default (its DefaultGame.ini's lobby is
// 10.31's, without it), and Creative's ten Playlist_Creative_ZebraWallet_* ("Zone Wars: Colosseum", Desert, Downhill River,
// Vortex and their party and random queues: the creators' islands through PG_Island_GroupMaster_DirectMatch, served with
// 10.40's other Creative play-only playlists once the admin sets an island for them, below; their challenges are
// events/seasonx.js zoneWars1040's). Playlist_Music_Low to _Highest
// (321 to 325, two teams of 24 to 50) are now "The End" (Playlist.SpecialEventNoKilling, MusicLoadoutModifier swapped for
// BigTeamGliderModifier, bForceLTMLoadingScreenBackground): the live event's own playlists (events/theend.js), though
// BP_NightNight_Scripting plays the event in every Battle Royale playlist but Creative's and Playground's. Epic's page on the
// event's day (the Wayback Machine's capture of fortnite-game, 13 October 2019 19:11 UTC) gives Playlist_Music_High (323, two
// teams of 32) The End's picture and "LIVE EVENT!", so that is the one served: alone in the lobby from the event's level's
// start to the event's end (events/eventplaylists.js), off by default otherwise. Season X's modes and the Arena run on to
// 10.40 (the Arena's Batman Grapnel Gun and Explosive Batarang are the playlists' loot, not the backend's).
const build1020 = 8456527;
const build1040 = 9380822;
const season10Window = [{ builds: [build10000, build1040], start: "2019-08-01", end: "2019-10-13" }];
// Chapter 2 Season 1 (11.00, CL-9562734 on CL-9603448's data): its replay is 15 October 2019 to 20 February 2020
// (store/itemshop-season11.json's 128 days). 11.01 (CL-9728272) has 11.00's 259 playlists, these and the Arena's unchanged
// (its default Duos and Squads only change their GameData), and Update v11.01 names no mode.
// 11.10 (CL-9901083) has 11.01's playlists and eighteen more (below); Team Rumble, Playground and the Arena are 11.01's.
// 11.11 (CL-10082788) has 11.10's 277 playlists: the default ones and the fiends' others lose FrogStalkerModifier and
// FrogStalkerMap, and Gun Fright's loads a random one of its codes (PG_Island_GroupMaster_RandomDirectMatch). Update v11.11 names no
// mode, and Fortnitemares' ended on 5 November: they are 11.10's, held on 11.11 (buildplaylists.js).
// 11.20 (CL-10297577) has those 277 and five more; the ones it is served are 11.11's, but for Team Rumble's rating. The five are
// Playlist_DefaultPIE (the editor's) and four Creative ones without a text, "Dropper: 1" and "2" and "SourDropper" and "2"
// (Playlist_Creative_Dropper_1, _2, _SourDropper, _SourDropper_2), unfinished and not served. Update v11.20 names no mode but the tutorial.
// 11.10's own: Update v11.10's Storm King (Playlist_DADBRO_Squads, 1069: one team of 16 in squads of 4 on Athena_DADBRO_Apollo_Island;
// Playlist_DADBRO_Squads_12 and _8 have the same id, name and look for 12 and 8 players, and the notes name one mode, so the 16
// player one is served) and The Combine's Halloween course (Playlist_Crucible_Solo, 997, tagged Athena.Crucible now), both on in its
// lobby and by Original dates from 29 October to 5 November 2019 (datedflags.js fortnitemares2019End); and the community's Gun Fright
// (Playlist_Creative_Hyena_G, BluDrive's), a creator's island as 10.40's (above), with the two other Creative Fortnitemares
// playlists, Retribution (_Z, Snownymous') and Mansion of Power (_M, axel-capek's), which Epic had as featured islands. _T ("MAP NAME"),
// _Drop_1 and _2 and the seven _Playtest_ ones are unfinished and not served.
const build11100 = 9901083;
const fortnitemares2019Window = [{ builds: [build11100, build11100], start: fortnitemares2019At, end: fortnitemares2019End }];
const build11000 = 9562734;
// 11.21 (CL-10481509) keeps 11.20's 282 playlists, each with its id and sizes; only the LTMs' rating fields changed.
// 11.30 (CL-10708866) keeps them too, each with its id and sizes; it adds Creative's matchmade play-only playlists
// (Playlist_Creative_MMS_*), the Galileo event's Playlist_Music_Lower and _Lowest (the Star Wars event, not served: the live event
// isn't), and unreleased Pow, Race and Wax ones, none of them served.
const build1130 = 10708866;
// 11.31 (CL-10800459) keeps 11.30's playlists, each with its id and sizes but Arsenal's (Playlist_Gungame_Reverse, 16 players now)
// and the Zone Wars Creative ones' team counts; it adds Battle Lab (Playlist_BattleLab, 6635, below). Update v11.31: "New home for
// Playground: ... We've incorporated Playground under Creative", so Playground's Battle Royale mode ends with 11.30.
const build1131 = 10800459;
// 11.40 (CL-11039906) keeps 11.31's playlists, each with its id and sizes; the Galileo show's Playlist_Music_* are gone, and the
// only new ones are Playlist_Creative_SourDropper_1_BF and _2_BF, Creative's Sourdropper (EventFlag.LTM_Sourdropper, its
// Zadie and Metal Mouth style challenges), which Update v11.40 doesn't name: v11.50's, not served. Update v11.40 adds the
// Flint-Knock Pistol, Shockwave and Impulse Grenades to Battle Lab, the gameserver's.
const build1140 = 11039906;
// 11.50 (CL-11265652) keeps 11.40's playlists, each with its id and sizes; it adds _Partyof3 copies of the four Sourdropper ones
// (MaxSquadSize 3) and Playlist_Showdown_SourDropper (bIsTournament). Update v11.50's Love and War: "Play the new, community-made
// Search and Destroy LTM" (MissionGen_Creative_SourDropper_1 and _2's loading screen: "Search and Destroy", attackers plant the
// bombs at sites A or B, defenders stop them), whose two islands the Fortnite Wiki names Cove and Factory. Served as Creative
// island LTMs (below): Playlist_Creative_SourDropper_1_BF and _2_BF, 11.40's for the event (Playlist_Creative_SourDropper and _2,
// 11.20's, are unfinished copies); 🟡 which of the two is Cove isn't recorded, and the party-of-3 and Showdown copies aren't served.
const build1150 = 11265652;
const season11Window = [{ builds: [build11000, build1150], start: "2019-10-15", end: "2020-02-20" }];
// 12.00 (CL-11556442, Chapter 2 Season 2) keeps 11.50's playlists, each with its id and sizes, and its DefaultGame.ini's
// FrontEndPlaylistData is 11.50's (Team Rumble's Playlist_Respawn_24 beside Solo, Duos and Squads, Creative). The new assets are
// Creative's play-only Playlist_Creative_MMS_50_Player_No_MMS, _MMS_PlayerStandard_Backfill_50, _CRAB and _LTE, and the
// unreleased Playlist_Mang, _Mang_Squads and _NoMang_Squads (Athena/Playlists/Mang), none served.
const build1200 = 11556442;
// 12.10 (CL-11883027) keeps 12.00's (its playlist dump: the same ids and sizes; events/buildplaylists.js).
const build1210 = 11883027;
// 12.21 (CL-12353830, Update v12.20's Spy Games and v12.21) keeps 12.10's (events/buildplaylists.js). Its new assets: the Spy Games
// Operations, Playlist_Respawn_Op (PlaylistName Playlist_Rumble_Op, "Operation: Dropzone", 280 as Team Rumble, 2 teams of 16, with
// _12, _16 and _Playtest copies of 12, 16 and 20) and Playlist_Cobalt_Squads_P_Respawn ("Operation: Knockout", 24524, 16 squads; its
// _Playtest copy and the unfinished Playlist_Cobalt_Squads and _P, "Cobalt [PH]", aren't served); Playlist_Tutorial_DefensiveBuilding
// and Creative play-only and Showdown playlists, none served.
const build1221 = 12353830;
// 🟡 Spy Games' rotation on 12.21 (events/datedflags.js spyGames1221): Dropzone from Update v12.20's 17 March, Knockout from Update
// v12.21's 24 March (Dexerto's v12.21 notes) to Update v12.30's 1 April; Epic's own rotation days aren't recorded.
const dropzone1221Window = [{ builds: [build1221, build1221], start: "2020-03-17", end: "2020-03-24" }];
const knockout1221Window = [{ builds: [build1221, build1221], start: "2020-03-24", end: "2020-04-01" }];
// 12.30 (CL-12624643, Update v12.30, 31 March 2020) keeps 12.21's with the same ids and sizes (its playlist dump, 413 assets; the
// Tutorial's asset now says 2 teams, its entry below keeps one player). Its new ones aren't served: Operation: Infiltration's
// thirteen map copies (Playlist_Infiltration_MistyMeadows 1101 to _Hydro 8546, 2 teams of 12), as Epic's live playlist list
// names only a Playlist_Infiltration that 12.30's paks don't have (a later build's); Playlist_Bismuth_Solo (10020, an AI test);
// the Operations' tournament copies (Playlist_Showdown_Respawn_Op, _Showdown_Cobalt_Squads_P_Respawn, bIsTournament).
const build1230 = 12624643;
// 12.30's earlier CL-12493283 (Core-Launcher #32) plays on CL-12624643's data.
const build1230Earlier = 12493283;
// 🟡 12.30's Operation is taken to be Knockout still, from 12.30's day to 12.40's (14 April 2020): no source recorded Epic's
// rotation days, and Infiltration's live playlist isn't 12.30's.
const knockout1230Window = [{ builds: [build1230Earlier, build1230], start: "2020-03-31", end: "2020-04-14" }];
// 12.40 (CL-12837456, Update v12.40, 15 April 2020) keeps 12.30's with the same ids and sizes (its playlist dump, 419 assets). Epic's
// post of that day ("Fortnite Spy Games limited time modes") puts Operation: Dropzone and Operation: Knockout on together, Knockout
// in groups of 2 or 4: its new Playlist_Cobalt_Duos_P_Respawn (24524, 16 teams of 2) beside 12.21's squads. Not served: the test
// copies Playlist_Cobalt_Squads_P_Respawn_2/_4/_8, Playlist_Arsenic_* ("[PH] Arsenic", a placeholder), Playlist_NowPlaying (Risky
// Reels' hourly screenings, which Epic ran from a later build) and Playlist_Showdown_Blitz_Squads (no record of 12.40 running it).
const build1240 = 12837456;
// 12.41 (CL-12905909, Update v12.41, 21 April 2020): 12.40's playlists with the same ids and sizes (its playlist dump, 419 assets);
// only the live event's Playlist_Music_* change (Astronomical, events/astronomical.js) and Playlist_NowPlaying gains a tag. Its
// Playlist_Arsenic_* are still 12.40's placeholders (not served).
const build1241 = 12905909;
// 12.50 (CL-13137020, Update v12.50, 29 April 2020): 12.41's playlists with the same ids and sizes (its playlist dump, 421 assets;
// events/buildplaylists.js), less the Playlist_Arsenic_* placeholders. Its new ones: Party Royale (Playlist_Papaya, 288, one team of 48,
// Athena.Playlist.Papaya, PlayspacePluginsToLoad PapayaHub; its DefaultGame.ini's FrontEndPlaylistData lists it as a default
// playlist, DisplayPriority 1, beside Solo, Duos, Squads and Team Rumble; _PapayaSmall 289 and _PapayaBig 290 are its 32- and 64-player
// copies, not served), Spy Games' Operation: Payload (Playlist_Uranium_P, 888, 2 teams of 8) and Operation: Grotto (Playlist_Infiltration,
// 1089, 2 teams of 12: Update v12.60's Operation, a later build's, not served).
const build1250 = 13137020;
// 12.60 (CL-13315662, Update v12.60, 20 May 2020): 12.50's playlists with the same ids and sizes (its playlist dump, 427 assets:
// every playlist an entry here or events/buildplaylists.js names, read one by one; 12.50's paks aren't on this PC to name the six
// added assets). Playlist_Infiltration is now Operation: Infiltration (UIDisplayName; 1089, 2 teams of 8, Athena.Playlist.Spygames,
// Mutator_Infiltration, Apollo_LTM_Infiltration_Setup), Update v12.60's Spy Games Operation (its notes: two teams of eight, attack
// or defend briefcases of Intel, first to three rounds). Not served: Playlist_Infiltration_Showdown_Squads and
// Playlist_Uranium_P_Showdown_Squads (tournament copies, 2 teams of 6), Playlist_Uranium_P_B (898, a copy of Payload) and 12.30's
// Infiltration map copies. Its DefaultGame.ini's FrontEndPlaylistData is 12.50's (Party Royale a default playlist).
const build1260 = 13315662;
// 12.61 (CL-13498980, Update v12.61, 26 May 2020): 12.60's playlists with the same ids and sizes (its playlist dump; 1261be), so
// every Season 12 entry runs on to it.
const build1261 = 13498980;
// 13.00 (CL-13649278, Update v13.00, 17 June 2020, Chapter 2 Season 3): its playlist dump (411 assets) has 12.61's playlists with the
// same ids and sizes but for those it drops (Blitz, High Explosives, Sneaky Silencers, Snipers, Tank Battle, Toss, Reverse Arsenal,
// Infiltration's and Payload's Showdown copies and Playlist_NowPlaying: events/buildplaylists.js), and one new asset,
// Playlist_Gibson200_Squads_Temp (2021, a test copy, not served). Its DefaultGame.ini's FrontEndPlaylistData is 12.61's (Solo, Duos,
// Squads, Team Rumble, Playground, Creative, Party Royale). Season 12's Spy Games Operations end with 12.61.
const build1300 = 13649278;
// 13.20 (CL-13777676, Update v13.20, 30 June 2020): its playlist dump (431 assets) has 13.00's with the same ids and sizes but Siphon's
// three, and Blitz, High Explosives, Sneaky Silencers (its asset's name now "Fog of War") and Sniper Shootout again, for the Summer
// Splash. Not served: Playlist_Cobalt_Squads_Respawn ("Knockout", 24525) and Playlist_Sirius_Solo, later updates', the "[PH]"
// placeholders Bismuth and Chrome, the ShowdownTournament copies of One Shot, Solid Gold and Close Encounters, and
// Playlist_Papaya_Hermes, a copy of Party Royale's. Catch! (Playlist_Toss_*), in the Summer Splash's announced list, isn't in its paks.
const build1320 = 13777676;
// The Summer Splash's modes by the days data miners read from the calendar on Update v13.20's day (two press lists agree; 🟡 a wiki has
// High Explosives on 11 July and Blitz on 20 July). 🟡 The hour, 14:00 UTC, is Core's.
// 13.30 (CL-13884634, Update v13.30, 21 July 2020): its playlist dump (434 assets) has 13.20's with the same ids and sizes, plus
// Catch! (Playlist_Toss_*), Payback! (the new Playlist_RespawnPB_Duos, and Playlist_Respawn_Squads renamed and cut to 40 teams),
// Siphon, Arsenal and Air Royale; less the placeholders. "Another wave of LTMs enter the Summer Splash rotation this week, including
// Payback!, Catch!, and One Shot" (its notes, as the press gave them). Not served: Siphon, Arsenal and Air Royale, which they don't name.
const build1330 = 13884634;
// 13.40 (CL-14113327, Update v13.40, 5 August 2020): its playlist dump has 13.30's 434, each with the same id and sizes, plus Tank
// Battle again, Rags to Riches (Playlist_Titanium_*), Fishing Frenzy (Playlist_Polaris_Solo), Knockout: Shuffle and Air Raid
// (Playlist_Mira*, Playlist_Antares*) and Tilted Taxis (GameFeatures/LTM/Nitrogen). "New summer LTMs continue this week with Gungame
// and One Shot" (its notes, as the press gave them): Arsenal (Playlist_Gungame_Reverse) and One Shot. The modes they don't name have no
// recorded days, so no original window: a host's switch alone turns them on. playlistName is the asset's PlaylistName, not its file's
// (Playlist_Mira is Playlist_Mira_Squads, Playlist_Antares Playlist_Antares_Squads). Rags to Riches'
// weapon upgrades need a server with CoreV2 5841dc96: the build has no server code for them. Tilted Taxis (Epic's post is of 1 September 2020,
// after 13.40) is "Buckle Up!" in 13.40's data; its sizes here are the build's own four playlists' for play, not the "[PH]" copies'.
const build1340 = 14113327;
// 14.00 (CL-14211474, Update v14.00, 27 August 2020): its playlist dump has 13.40's 446, each with the same id and sizes, and a 1v1
// test copy of the Arena's. 13.40's own modes stay on a host's switch there (Shuffle needs a server with CoreV2 c2e25bc0).
const build1400 = 14211474;
// 14.10 (CL-14312695, Update v14.10, 10 September 2020): each playlist of 14.00's with the same id and sizes but Team Rumble (2 teams of 16),
// and the Marvel modes of its HighTower plugins (both builds' Playlist_* assets compared).
const build1410 = 14312695;
// 14.20 (CL-14354056, Update v14.20, 23 September 2020): 14.10's playlists with the same ids and sizes (Standoff loses its LTM tag), Air Royale's Duos back
// as the Goose plugin's, and Marvel Takeover (GameFeatures/LTM/HighTower_Hydro). Not served: Playlist_Hydrogen ("[PH] Hydrogen", Takeover without the heroes).
const build1420 = 14354056;
// 14.30 (CL-14456520, Update v14.30, 13 October 2020): 14.20's playlists with the same ids and sizes (Marvel Takeover's 8 v 8 now has its eight a team in
// the asset too), and Rally Royale (GameFeatures/LTM/Argon, twelve playlists): 24, 20 or 16 players, and 24 without the Marvel powers.
const build1430 = 14456520;
// 14.40 (CL-14550713, Update v14.40, 21 October 2020): 14.30's playlists with the same ids and sizes, but Team Rumble's four variants, which are gone, and
// Fortnitemares: Midas' Revenge (GameFeatures/LTM/ArsenicCore, 100 players), with its _MinFog and _MaxFog playlists
// (midasRevengeVariants below, a host's switches); Squads_MinFog_MaxFog isn't served (Epic's own PlaylistName for it ends in _DONOTUSE).
// Their assets have MaxTeamCount 103 (more teams than players: Core takes the rest for the AI's); the teams below are the players'.
const build1440 = 14550713;
// 14.50 (CL-14643651, Update v14.50, 3 November 2020): 14.40's playlists with the same ids and sizes. Fortnitemares ended with it: Midas' Revenge's playlists
// are still in the paks, but Epic didn't run them on it (endedFrom). New: Lachlan's Pickaxe Frenzy, a cup's
// (Playlist_Nickel_Trios, GameFeatures/LTM/Nickel), and Score Royale (GameFeatures/LTM/Score, 100 players), whose Squads has PlaylistId 100, not 5.30's 103.
const build1450 = 14643651;
// 14.60 (CL-14786821, Update v14.60, 18 November 2020): 14.50's playlists with the same ids and sizes, without Midas' Revenge's (ArsenicCore) and
// Playlist_Crucible_Solo, gone from its paks. New: the season's event (Playlist_Junior_32, events/galactus.js), thirteen Creative LTMs
// (Playlist_Creative_LTM_*) and Playlist_ShowdownTournament_Duos_Legacy, the last two not served.
const build1460 = 14786821;
// 15.00 (CL-14835335, Update v15.00, 2 December 2020): no new playlist; gone are Season 4's Marvel ones (Hightower, Cobalt_HT, Hydro), Rally Royale (Argon),
// Buckle Up! (Nitrogen), Takeover (Hydrogen), Lachlan's (Nickel). Playlist_Junior_32 is still there, its event over.
const build1500 = 14835335;
// 15.10 (CL-14937640 and CL-15014719, Update v15.10, 15 December 2020) keeps all of 15.00's.
const build1510First = 14937640;
const build1510 = 15014719;
// 15.20 (CL-15070882, Update v15.20, 13 January 2021): 15.10's but Operation: Snowdown's (WinterArena and the _SP copies) and Rally Royale (Argon), gone from its paks;
// the shuffle's other modes are still there, each a host's switch. New: The Floor Is Lava (Playlist_Melt_*, named "[PH]Melt": the notes don't have it, but Grefg's Floor is Lava,
// Epic's cup of 14 and 15 January 2021, was the mode's: tournaments/store.js, #625), Knockout: Shuffle's Trios and fourteen Creative LTMs.
const build1520 = 15070882;
// 15.21 (CL-15083856, Update v15.21, 20 January 2021): 15.20's playlists, none new or gone.
const build1521 = 15083856;
// 15.30 (CL-15341163, Update v15.30, 2 February 2021): 15.21's playlists, all kept, and 25 new ones.
const build1530 = 15341163;
// 15.50 (CL-15526472, Update v15.50, 2 March 2021): about 125 old playlists are gone from its paks, none of them a mode of 15.x's own.
const build1550 = 15526472;
// 16.00 (CL-15685441, Update v16.00, 16 March 2021): about 75 of 15.50's playlists are gone from its paks, Bodyguard, Comeback, The Floor Is Lava, Air Royale,
// Tilted Taxis, Score Royale, Shockwave and Mando's Bounty among them. Some ten are new, among them the Zero Crisis Finale (Playlist_Yogurt, events/zerocrisis.js) and three Creative LTMs.
const build1600 = 15685441;
// 16.10 (CL-15913292, Update v16.10, 30 March 2021): 16.00's playlists, and Bodyguard, The Floor Is Lava (with Disarmed) and Shockwave back, each with its
// finished texts. 🟡 No source read has Epic running them on 16.10, so they are the host's switches. New: six Creative LTMs.
const build1610 = 15913292;
// 16.20 (CL-15987165, Update v16.20, 13 April 2021): Team Up! Aloy & Lara, Comeback, Arsenal and eight Creative LTMs are in; Bodyguard, The Floor Is Lava, Shockwave,
// Heavy Metal and Rags to Riches are out of the paks. Epic's playlists of these days name no other limited-time mode.
const build1620 = 15987165;
// 16.30 (CL-16163563, Update v16.30, 27 April 2021): The Floor Restores and four Creative LTMs are new; Bodyguard, The Floor Is Lava, Shockwave, Mando's Bounty, Fog of War, One Shot and Ground
// Game are back. Team Up!'s playlist is left without its name.
const build1630 = 16163563;
// 16.40 (CL-16218553, Update v16.40, 11 May 2021): Impossible Escape and seven Creative LTMs are new; Heavy Metal, Rags to Riches, Throwdown, Pickaxe Frenzy and Midas' Revenge are
// back; Mando's Bounty, Bodyguard and Shockwave are gone.
const build1640 = 16218553;
const beskarUmbrella = "AthenaGlider:umbrella_vendetta";
const daybreakUmbrella = "AthenaGlider:umbrella_daybreak";
// Epic's news of 21 October 2020: from then until 3 November. 🟡 The hours are Core's.
const midasRevengeWindow = [{ builds: [build1440, build1440], start: "2020-10-21T14:00:00Z", end: "2020-11-04" }];
// The mode's fog playlists in 14.40's paks, still in 14.50's (Core-Backend #598), each a host's switch, off by default and listed on those two alone
// (ownBuildsOnly). _MinFog and _MaxFog differ from the mode's three in the TimeOfDayManager alone, TODM_BR_s14_Fortnitemares_Thin and _Thick (volumetric
// fog extinction 0.1 and 0.5, the mode's own 0.15 to 0.2; _Thick's fog also starts nearer, from 5250 against 10000). All are named "Fortnitemares";
// services/content/playlistimages.js tells them apart.
// Epic's page (the Wayback Machine's capture of 8 November 2020, playlistinformation lastModified 2020-10-16, before the event) names its tiles for the
// _MaxFog playlists and none for the plain ones, so _MaxFog is very likely what Epic ran. 🟡 No source for the days themselves. Its Trios
// (playlist_arseniccore_trios_maxfog) is in neither build's paks.
// Not served: Playlist_Bots_ArsenicCore_* (the plain ones' BotVersionPlaylistName): the same mode for one party (MaxPlayers 1, 2 and 4) with the rest of
// the 100 bots (14.40 0x21DB5F0 fills to MaxHumanAndBotParticipants), which the mode already does with few players in the queue.
// 15.10's (CL-14937640 and CL-15014719) Snowdown Shuffle, Operation: Snowdown's mode (18 December 2020 to 5 January 2021). Playlist_WinterArena_Duos, _Solo and
// _Squads are EFortGameType::BRSuperLTM, with no rules of their own: the client (CL-15014719 UpdateSuperPlaylistInfo 0x21E3600, CycleSuperPlaylist 0x2797B40)
// gathers the playlists that name them in SuperPlaylistParents, drops those FrontEndPlaylistData has disabled, picks one at random and queues for that one. So
// - shuffledBy: the shuffle a playlist belongs to. While it is on the playlist's tickets are taken, and the lobby's list leaves a playlist that is off by
//   itself out instead of disabling it (ltmFrontEndPlaylists);
// - shuffleOnly: the _SP copies, which have no switch of their own;
// - heldBack: disabled in the list, so no client picks it: Air Royale's _12_SP and _24_SP, which stand beside the _16_SP Epic's page has a tile for.
// Epic's page (the Wayback Machine's capture of 7 November 2021) has the Duos' tile alone: it is on by default, the other two are a host's.
const snowdownWindow = [{ builds: [build1510First, build1510], start: Date.parse("2020-12-18T14:00:00Z"), end: Date.parse("2021-01-05T14:00:00Z") }];
const snowdownMode = (id, name, playlistId, suffix, maxTeamCount, maxTeamSize, description, more = {}) => ({ id, name, playlistId, playlistName: `Playlist_${suffix}`,
  resultsByName: true, eventFlag: null, builds: [build1510First, /WinterArena|_SP$|Argon/.test(suffix) ? build1510 : /^Goose_/.test(suffix) ? build1530 : build1550], seasons: [15], playlistTeams: { maxTeamCount, maxTeamSize, maxSquadSize: maxTeamSize },
  teams: `${maxTeamCount} Teams × ${maxTeamSize}`, description: `${description} (Playlist_${suffix}, 15.10's).`, ...more });
const shuffleText = "One of seven modes at random: Air Royale, Catch!, Pickaxe Frenzy, Rally Royale, Score Royale, Shockwave and Tilted Taxis";
const airRoyaleText = "In X-4 Stormwings with three lives: touch the ground and you're out";
const pickaxeFrenzyText = "Pickaxes and mobility only";
const rallyRoyaleText = "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning";
const shockwaveText = "Knock the others into the storm, over several rounds";
const tiltedTaxisText = "Deliver fares and collect stars in taxis, respawning; the first team to the target number of stars wins";
const duosOnly = { shuffledBy: "snowdownShuffleDuos", shuffleOnly: true };
const inSolo = { shuffledBy: "snowdownShuffleSolo" };
const inSquads = { shuffledBy: "snowdownShuffleSquads" };
const heldBack = { shuffleOnly: true, heldBack: true };
const snowdownModes = [
  snowdownMode("snowdownShuffleDuos", "Snowdown Shuffle (Duos)", 202002, "WinterArena_Duos", 50, 2, shuffleText, { defaultOn: true, original: snowdownWindow }),
  snowdownMode("snowdownShuffleSolo", "Snowdown Shuffle (Solo)", 202001, "WinterArena_Solo", 100, 1, shuffleText),
  snowdownMode("snowdownShuffleSquads", "Snowdown Shuffle (Squads)", 202004, "WinterArena_Squads", 25, 4, shuffleText),
  snowdownMode("shuffleAirRoyaleDuos", "Air Royale (Snowdown Shuffle, Duos)", 3015, "Goose_Duos_16_SP", 8, 2, airRoyaleText, duosOnly),
  snowdownMode("shuffleAirRoyaleDuos12", "Air Royale (Snowdown Shuffle, Duos, 12 players)", 3015, "Goose_Duos_12_SP", 6, 2, airRoyaleText, { ...duosOnly, ...heldBack }),
  snowdownMode("shuffleAirRoyaleDuos24", "Air Royale (Snowdown Shuffle, Duos, 24 players)", 3013, "Goose_Duos_24_SP", 12, 2, airRoyaleText, { ...duosOnly, ...heldBack }),
  snowdownMode("shuffleCatchDuos", "Catch! (Snowdown Shuffle, Duos)", 3411, "Toss_Duos_SP", 100, 2, "Throwable items only", duosOnly),
  snowdownMode("shufflePickaxeFrenzyDuos", "Pickaxe Frenzy (Snowdown Shuffle, Duos)", 10189, "Nickel_Evergreen_Duos_SP", 100, 2, pickaxeFrenzyText, duosOnly),
  snowdownMode("shuffleRallyRoyaleDuos", "Rally Royale (Snowdown Shuffle, Duos)", 10111, "Argon_Duos_SP", 8, 2, rallyRoyaleText, { ...duosOnly, playlistTag: "Athena.Playlist.Argon" }),
  snowdownMode("shuffleScoreRoyaleDuos", "Score Royale (Snowdown Shuffle, Duos)", 1012, "Score_Duos_SP", 100, 2, "The first team to the target score wins", duosOnly),
  snowdownMode("shuffleShockwaveDuos", "Shockwave (Snowdown Shuffle, Duos)", 10127, "PhosphorusWipeout_Duos_SP", 5, 2, shockwaveText, duosOnly),
  snowdownMode("shuffleTiltedTaxisDuos", "Tilted Taxis (Snowdown Shuffle, Duos)", 10416, "Nitrogen12_Duos_SP", 6, 2, tiltedTaxisText, duosOnly),
  // The same modes by themselves, off by default.
  snowdownMode("shockwaveSolo", "Shockwave (Solo)", 10026, "PhosphorusWipeout_Solo", 5, 1, shockwaveText, inSolo),
  snowdownMode("shockwaveSquads", "Shockwave (Squads)", 10028, "PhosphorusWipeout_Squads", 5, 4, shockwaveText, inSquads),
  snowdownMode("airRoyaleSolo16", "Air Royale (Solo, 16 players)", 307, "Goose_Solo_16", 9, 1, airRoyaleText, inSolo),
  snowdownMode("airRoyaleDuos16", "Air Royale (Duos, 16 players)", 305, "Goose_Duos_16", 8, 2, airRoyaleText),
  snowdownMode("airRoyaleSquads16", "Air Royale (Squads, 16 players)", 306, "Goose_Squads_16", 4, 4, airRoyaleText, inSquads),
  snowdownMode("pickaxeFrenzySolo", "Pickaxe Frenzy (Solo)", 1088, "Nickel_Evergreen_Solo", 100, 1, pickaxeFrenzyText, inSolo),
  snowdownMode("pickaxeFrenzyDuos", "Pickaxe Frenzy (Duos)", 1089, "Nickel_Evergreen_Duos", 100, 2, pickaxeFrenzyText),
  snowdownMode("pickaxeFrenzySquads", "Pickaxe Frenzy (Squads)", 1090, "Nickel_Evergreen_Squads", 100, 4, pickaxeFrenzyText, inSquads),
  ...[["Solo", 10012, 16, 1, inSolo], ["Duos", 10011, 8, 2, {}], ["Squads", 10013, 4, 4, inSquads]].map(([size, id, teams, players, more]) =>
    snowdownMode(`rallyRoyale${size}Season15`, `Rally Royale (Chapter 2 Season 5, ${size})`, id, `Argon_${size}`, teams, players, rallyRoyaleText, { ...more, playlistTag: "Athena.Playlist.Argon" })),
  snowdownMode("tiltedTaxisSolo12", "Tilted Taxis (Solo, 12 players)", 10318, "Nitrogen12_Solo", 12, 1, tiltedTaxisText, inSolo),
  snowdownMode("tiltedTaxisSquads12", "Tilted Taxis (Squads, 12 players)", 10319, "Nitrogen12_Squads", 3, 4, tiltedTaxisText, inSquads)
];
// The shuffles' playlists that are entries of their own above: 14.50's Score Royale and Catch!, an earlier season's held one.
const shuffledPlaylists = { Playlist_Score_Solo: "snowdownShuffleSolo", Playlist_Toss_Solo: "snowdownShuffleSolo",
  Playlist_Score_Squads: "snowdownShuffleSquads", Playlist_Toss_Squads: "snowdownShuffleSquads" };
const midasRevengeVariants = [["Solo", 1], ["Duos", 2], ["Squads", 4]].flatMap(([size, players], index) =>
  [["ThinFog", "_MinFog", "thin fog", 1165], ["ThickFog", "_MaxFog", "thick fog", 1265]].map(([id, fog, what, firstId]) => (
    { id: `midasRevenge${size}${id}`, name: `Fortnitemares: Midas' Revenge, ${what} (${size})`, playlistId: firstId + index, playlistName: `Playlist_ArsenicCore_${size}${fog}`,
      playlistTag: "Athena.Playlist.ArsenicCore", eventFlag: null, builds: [build1440, build1450], seasons: [14], ownBuildsOnly: true,
      playlistTeams: { maxTeamCount: 100 / players, maxTeamSize: players, maxSquadSize: players }, teams: `${100 / players} Teams × ${players}`,
      description: `Midas' Revenge with ${id === "ThinFog" ? "thinner" : "thicker"} fog than the mode's own (Playlist_ArsenicCore_${size}${fog}, 14.40's).` })));
// 14.40's Battle Lab with the event's sky and fog, still in 14.50's to 15.00's paks: Playlist_BattleLab's settings but for the TimeOfDayManager (the mode's three above)
// and an own MissionGen. None of Midas' Revenge's rules (no ArsenicCore modifier).
const battleLabFortnitemares = [["ThinFog", "MinFog", "thin fog", 6655], ["", "MedFog", "normal fog", 6645], ["ThickFog", "MaxFog", "thick fog", 6665]].map(([id, fog, what, playlistId]) => (
  { id: `battleLabFortnitemares${id}`, name: `Battle Lab: Fortnitemares sky, ${what}`, playlistId, playlistName: `Playlist_BattleLab_Fortnitemares_${fog}`, eventFlag: null,
    builds: [build1440, build1550], seasons: [14, 15], ownBuildsOnly: true, limitedTime: false, partyOnly: true, rewardless: true, playlistTeams: { maxTeamCount: 16, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "Party only, up to 16 players", description: `Battle Lab under Fortnitemares' sky, ${what}; without Midas' Shadows (Playlist_BattleLab_Fortnitemares_${fog}, 14.40's).` }));
// Epic's page of 16 October 2020 lists the 16 player Solo and Duos. Its post on the mode is of 15 October; 🟡 no source has its last day: Core has it
// to Update v14.40 (21 October).
const rallyRoyaleWindow = [{ builds: [build1430, build1430], start: "2020-10-15", end: "2020-10-21" }];
// 🟡 Epic's post on Takeover is of 23 September 2020; no source gives its last day: Core has it to Update v14.30 (13 October).
const marvelTakeoverWindow = [{ builds: [build1420, build1420], start: "2020-09-23", end: "2020-10-13" }];
const summerSplashWindow = (start, end) => [{ builds: [build1320, build1340], start: `${start}T14:00:00Z`, end: `${end}T14:00:00Z` }];
// 🟡 No source found has the second wave's days, their order, or which of a mode's team sizes ran (the sizes themselves are the
// playlists' own). Core's guess: two days each as the first wave's, from its end
// (24 July) to Update v13.40 (5 August), Payback! first (the press expected it first).
const summerSplashWave2Window = (start, end) => [{ builds: [build1330, build1330], start: `${start}T14:00:00Z`, end: `${end}T14:00:00Z` }];
// 🟡 13.40's days are Core's guess too: two each from its own day, Arsenal first.
const summerSplash1340Window = (start, end) => [{ builds: [build1340, build1340], start: `${start}T14:00:00Z`, end: `${end}T14:00:00Z` }];
const season13Window = [{ builds: [build1300, build1340], start: "2020-06-17", end: "2020-08-27" }];
const marvelKnockoutWindow = [{ builds: [build1410, build1410], start: "2020-09-10", end: "2020-09-24" }];
const season14Window = [{ builds: [build1400, build1460], start: "2020-08-27", end: "2020-12-02" }];
// 15.30's Mando's Bounty: Epic's news of 2 February 2021 has it until 9 February, 9 AM ET, "Solo or with others"; Epic's playlistinformation page (read
// from its content service 2026-12-30) still lists all four sizes with the violator "NEW".
const mandosBountyWindow = [{ builds: [build1530, build1530], start: Date.parse("2021-02-02T14:00:00Z"), end: Date.parse("2021-02-09T14:00:00Z") }];
// NFL Rumble for Super Bowl LV (7 February 2021), Tampa Bay against Kansas City: Epic's news of 1 February has it from 4 February. 🟡 No source found has its
// last day: the morning after the game.
const nflRumble2021Window = [{ builds: [build1530, build1530], start: Date.parse("2021-02-04T14:00:00Z"), end: Date.parse("2021-02-08T14:00:00Z") }];
// 15.50's rotation: Epic's v15.50 notes name Bodyguard, Heavy Metal and Classic Loot, and Epic had Bodyguard on 12 March 2021. 🟡 No source found has the days: Core's guess
// is Heavy Metal from the update's day, Classic Loot after it and Bodyguard from 12 March to the season's end.
const rotation1550Window = (start, end) => [{ builds: [build1550, build1550], start: `${start}T14:00:00Z`, end: `${end}T14:00:00Z` }];
const season15Window = [{ builds: [build1500, build1550], start: "2020-12-02", end: "2021-03-16" }];
// Team Up! Aloy & Lara: planned for 16 to 18 April 2021, 9 AM ET (Epic's news of 14 April), but Epic put it off on the day (Fortnite Status, "the week of April
// 19"). 🟡 One source has the days it ran (EssentiallySports, 22 April 2021): Friday 23 April, 9 AM ET, to Sunday the 25th, 9 AM ET.
const teamUpWindow = [{ builds: [build1620, build1620], start: Date.parse("2021-04-23T13:00:00Z"), end: Date.parse("2021-04-25T13:00:00Z") }];
// The Floor Restores, "this weekend" from 30 April 2021 (the press of 27 April, quoting Epic). 🟡 The hour and the end, Monday 3 May, are Core's, as Team Up!'s 9 AM ET.
const floorRestoresWindow = [{ builds: [build1630, build1630], start: Date.parse("2021-04-30T13:00:00Z"), end: Date.parse("2021-05-03T13:00:00Z") }];
// 18 May 2021, 10 AM ET, to the 25th, 9 AM ET (the press of those days).
const impossibleEscapeWindow = [{ builds: [build1640, build1640], start: Date.parse("2021-05-18T14:00:00Z"), end: Date.parse("2021-05-25T13:00:00Z") }];
const season16Window = [{ builds: [build1600, build1640], start: "2021-03-16", end: "2021-06-08" }];
// 🟡 Until Operation: Payload's 29 April 2020 (Epic's post, Update v12.50): no source recorded the rotation's days in between.
const operations1240Window = [{ builds: [build1240, build1241], start: "2020-04-15", end: "2020-04-29" }];
// Operation: Payload from Update v12.50's 29 April 2020 (its patch notes). 🟡 Its last day isn't recorded: on 12.50 to the season's
// end. On 12.60, Update v12.60's Operation: Infiltration takes its place by Original dates, as each new Operation took the last one's
// (🟡 Epic's rotation after 20 May isn't recorded); 12.60 still plays Payload when the admin turns it on.
const payload1250Window = [{ builds: [build1250, build1250], start: "2020-04-29", end: "2020-06-17" }];
// Operation: Infiltration from Update v12.60's 20 May 2020 (its notes) to the season's end (🟡 its last day isn't recorded).
// The Device's playlist on Epic's day (events/thedevice.js): from 30 minutes before the show to its end.
const theDeviceWindow = [{ builds: [build1261, build1261], start: deviceShowAt - deviceDoorsMs, end: deviceShowAt + deviceShowMs }];
// The Devourer of Worlds' playlist on Epic's day (events/galactus.js): from 30 minutes before the show until nobody can join it any more.
const galactusEventWindow = [{ builds: [build1460, build1460], start: galactusEventAt - galactusDoorsMs, end: galactusEventAt + galactusJoinMs }];
const infiltration1260Window = [{ builds: [build1260, build1261], start: "2020-05-20", end: "2020-06-17" }];
// Party Royale from Update v12.50's 29 April 2020 (its patch notes; the Party Royale Premiere concert was 8 May). It stayed after the
// season; the window is the season's rest, a later build's own entry carries it on.
const partyRoyale1250Window = [{ builds: [build1250, build1261], start: "2020-04-29", end: "2020-06-17" }, ...season13Window, ...season14Window, ...season15Window, ...season16Window];
const season12Window = [{ builds: [build1200, build1261], start: "2020-02-20", end: "2020-06-17" }];
// Travis Scott's Astronomical's playlist on Epic's days (events/astronomical.js): from 30 minutes before each of the five shows to
// its end, as the event's lock (events/eventplaylists.js) serves it alone.
const astronomicalWindow = jerkyShowAts.map((showAt) => ({ builds: [build1241, build1241], start: showAt - jerkyDoorsMs, end: showAt + jerkyShowMs }));
// Winterfest 2019's LTMs on 11.31 (below): the Fortnite Wiki's Winterfest 2019, a mode a day from 18 December 2019 ("each day
// from December 18 to January 2, you'll be greeted with some of your favorite LTMs, including Wick's Bounty, Arsenal, and more",
// Epic's post; the wiki's table runs to day 19, 5 January). Day n from 14:00 UTC of 17 December + n (events/datedflags.js
// winterfest1131's start), for `days` days.
const winterfest1131Start = Date.parse("2019-12-18T14:00:00Z");
const winterfest1131Day = (day, days = 1) => [{ builds: [build1131, build1131], start: winterfest1131Start + (day - 1) * 86400000,
  end: winterfest1131Start + (day - 1 + days) * 86400000 }];
// Love and War's days (events/datedflags.js loveAndWar1150: 5 to 17 February 2020).
const loveAndWar1150Window = [{ builds: [build1150, build1150], start: "2020-02-05", end: "2020-02-18" }];
const arsenal1000Window = [{ builds: [build1000, build1040], start: "2019-08-06", end: "2019-08-14" }];
const swordFight1010Window = [{ builds: [build1010, build1040], start: "2019-08-14", end: "2019-08-20" }];
const combine1040Window = [{ builds: [build1040, build1040], start: "2019-09-25", end: "2019-10-13" }];
// The End's playlist on Epic's day: the hour before the event to its end (the lobby offers it alone from the event's
// level, events/eventplaylists.js). The replay's lap ends at 13 October 00:00 UTC, so Original dates alone never reaches it:
// the event's lock serves it.
const theEndWindow = [{ builds: [build1040, build1040], start: Date.parse("2019-10-13T17:00:00Z"), end: Date.parse("2019-10-13T18:06:00Z") }];
// Live at Risky Reels' playlist on Epic's day (events/galileo2019.js): the hour before the show to its end; the event's lock
// (events/eventplaylists.js) serves it alone from 30 minutes before.
const galileoLiveWindow = [{ builds: [build1130, build1130], start: Date.parse("2019-12-14T18:00:00Z"), end: Date.parse("2019-12-14T19:40:00Z") }];
// 10.40's Creative play-only playlists (Athena/Playlists/Creative/Creative_PlayOnlyPlaylists, Core-Backend #466): each loads
// Athena_Playground and PG_Island_GroupMaster_DirectMatch (Zone Wars' _Random and _Random2:
// PG_Island_GroupMaster_RandomDirectMatch; Creative Team Battle v2: LTM_Base and DirectMatch), whose one island volume's
// LevelSave has LinkCodeNumberToAutoLoad 0 (RandomDirectMatch's also bLoadRandomLinkCode). None of them bundles its
// island: the paks have no level or save of the creators' islands, only the playlists, their MissionGen_* (loading screen
// texts) and Zone Wars' challenges. The island is a published link the server loads by its code, as the hub's featured
// rifts' are (10.40, image base 0xffff8008929c0000): UFortLevelSaveComponent's BeginPlay (0xffff800893FBFBD0) picks a code
// with 0xffff800893DE5670, which looks the game state's playlist name up in UFortRuntimeOptions' PlaylistCuratedContent
// (+0x980, TMap<FString, FFortPlaylistCuratedContent{CuratedLinkCodes}>) and takes CuratedLinkCodes[LinkCodeNumberToAutoLoad]
// (a random one with bLoadRandomLinkCode); else the game instance's featured islands state's list for the playlist; else
// the options' own CuratedLinkCodes (the hub's featured rifts' codes); and loads it (0xffff800893FDF250, "Attempting to
// load plot from mnemonic %s"). So Epic's servers took each LTM's island code from the runtime options. Core can't fetch
// Epic's creators' islands: an admin imports an island file, publishes it (admin panel, Creative) and sets its code for the
// playlist (settings creativeLtmIslands; services/links/islands.js creativeRuntimeOptions writes PlaylistCuratedContent).
// A playlist is on (ltmOn) only while it has such a code, then by its switch (off by default) or Original dates. Each
// entry's teams are the 10.40 asset's [MaxTeamCount, MaxTeamSize, MaxSquadSize] (matchmaking/service.js teamsOfBucket:
// they all share PlaylistId 35). Of these, Update v10.40's notes name only Zone Wars, whose playlists 🟡 get the Zone Wars
// Challenges' dates (events/seasonx.js zoneWars1040: 27 September to 6 October 2019; no source gives the playlists' own).
// 10.00 to 10.31's copies of Junkyard Juke, Sky Station Showdown, World Run, Echo Point, Knock Town and Vertigo stay
// unserved.
const zoneWars1040Window = [{ builds: [build1040, build1040], start: "2019-09-27", end: "2019-10-07" }];
const creativeIslandLtmOn = (build, season, version) => ([suffix, id, name, maxTeamCount, maxTeamSize, maxSquadSize, description, original]) => ({
  id, name, playlistId: 35, playlistName: `Playlist_Creative_${suffix}`, eventFlag: null, builds: [build, build], seasons: [season],
  creativeIsland: true, playlistTeams: { maxTeamCount, maxTeamSize, maxSquadSize }, ...(original ? { original } : {}),
  teams: `${maxTeamCount} Team${maxTeamCount === 1 ? "" : "s"} × ${maxTeamSize}`,
  description: `${description} A creator's island: playable once an imported island's code is set for it (Creative page; Playlist_Creative_${suffix}, ${version}'s).`
});
const creativeIslandLtm = creativeIslandLtmOn(build1040, 10, "10.40");
const zoneWars = "a moving end-game storm, randomized full kits, respawning until the storm (Season X's Zone Wars Challenges).";
export const creativeIslandLtms1040 = [
  ["BeachAssault", "creativeBeachAssault", "Beach Assault (Creative)", 2, 8, 4, "Prudiz's island: storm the beach defenses."],
  ["EpicPanda", "creativeEchoPoint", "Echo Point (Creative)", 2, 8, 4, "BluDrive and Tollmolia's island, an LTM Creator Contest top 3."],
  ["KaleTofu", "creativeKnockTown", "Knock Town (Creative)", 16, 16, 4, "AlanShinohara's island, an LTM Creator Contest top 3."],
  ["Splf", "creativeVertigo", "Vertigo (Creative)", 12, 12, 4, "DICO's island: shoot the floor out from underneath your opponents."],
  ["PuppyHugs", "creativePropHunt", "Prop Hunt (Creative)", 2, 8, 4, "Stray Kite's hide and seek: two rounds, switching roles."],
  ["PuppyHugs_40", "creativePuppyHugs40", "Puppy Hugs 40 (Creative)", 2, 40, 40, "Prop Hunt's 40-player playlist."],
  ["Vigilante", "creativeDowntownDrop", "Downtown Drop (Creative)", 4, 4, 4, "NotNellaf and Tollmolia's downtown run."],
  ["Squad_Battle_16_A", "creativeJunkyardJuke", "Junkyard Juke (Creative)", 4, 4, 4, "The Hollywood Game Jam 2019 creators' island for the Creative World Cup."],
  ["Squad_Battle_16_B", "creativeWorldRun16", "World Run (Creative, 16)", 4, 4, 4, "The Game Jam Hollywood creators' island for the World Cup Creative Finals."],
  ["Squad_Battle_32_A", "creativeSkyStationShowdown", "Sky Station Showdown (Creative)", 8, 4, 4, "Team Evolve's island from Fortnite Block Party and the Creative World Cup."],
  ["Squad_Battle_32_B", "creativeWorldRun32", "World Run (Creative, 32)", 8, 4, 4, "The Game Jam Hollywood creators' island for the World Cup Creative Finals."],
  ["Squad_Battle_8_B", "creativeWorldRun8", "World Run (Creative, 8)", 4, 2, 2, "The Game Jam Hollywood creators' island for the World Cup Creative Finals."],
  ["ZebraWallet_A", "creativeZoneWarsColosseum", "Zone Wars: Colosseum (Creative)", 16, 16, 4, `Jesgran's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_A2", "creativeZoneWarsColosseumSolo", "Zone Wars: Colosseum (Creative, alone)", 16, 1, 1, `Jesgran's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_D", "creativeZoneWarsDesertSolo", "Zone Wars: Desert (Creative, alone)", 16, 1, 1, `Jotapegame's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_D2", "creativeZoneWarsDesert", "Zone Wars: Desert (Creative)", 16, 16, 4, `Jotapegame's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_DH", "creativeZoneWarsDownhillRiver", "Zone Wars: Downhill River (Creative)", 16, 16, 4, `Enigma's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_DH2", "creativeZoneWarsDownhillRiverSolo", "Zone Wars: Downhill River (Creative, alone)", 16, 1, 1, `Enigma's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_V", "creativeZoneWarsVortex", "Zone Wars: Vortex (Creative)", 16, 16, 4, `Zeroyahero's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_V2", "creativeZoneWarsVortexSolo", "Zone Wars: Vortex (Creative, alone)", 16, 1, 1, `Zeroyahero's Zone Wars: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_Random", "creativeZoneWarsRandom", "Zone Wars (Creative, random island)", 16, 16, 4, `Zone Wars on a random one of its codes each match: ${zoneWars}`, zoneWars1040Window],
  ["ZebraWallet_Random2", "creativeZoneWarsRandomSolo", "Zone Wars (Creative, random island, alone)", 16, 1, 1, `Zone Wars on a random one of its codes each match: ${zoneWars}`, zoneWars1040Window],
  ["FFA_v1", "creativeFreeForAll", "Creative Free For All", 16, 1, 1, "Community created free for all games."],
  ["LTM_v1", "creativeTeamBattle16", "Creative Team Battle (16 teams)", 16, 16, 4, "Community created team battles."],
  ["TDM_v1", "creativeTeamBattle", "Creative Team Battle", 2, 8, 4, "Community created team battles."],
  ["TDM_v2", "creativeTeamBattleV2", "Creative Team Battle v2", 2, 8, 4, "Community created team battles, on LTM_Base."],
  ["LTM_16_2v14", "creative16Player2v14", "Creative 16 Player 2v14", 2, 14, 14, "Two against fourteen."],
  ["LTM_16_8v8", "creative16Player8v8", "Creative 16 Player 8v8", 2, 8, 8, "Eight against eight."],
  ["LTM_16_Coop", "creative16PlayerCoop", "Creative 16 Player Co-op", 1, 16, 16, "Sixteen players on one team."],
  ["LTM_16_FFA", "creative16PlayerFfa", "Creative 16 Player FFA", 16, 1, 1, "Sixteen players, free for all."],
  ["LTM_40_FFA", "creative40PlayerFfa", "Creative 40 Player FFA", 40, 1, 1, "Forty players, free for all."],
  ["LTM_40_v1", "creative8SquadBattle", "Creative 8 Squad Battle", 8, 4, 4, "Eight squads of four."],
  ["LTM_40_v3", "creative8SquadBattle3", "Creative 8 Squad Battle 3", 8, 4, 4, "Eight squads of four."],
  ["LTM_Solo_1", "creativeSolo1", "Creative Solo 1", 1, 1, 1, "One player."],
  ["LTM_Solo_2", "creativeSolo2", "Creative Solo 2", 1, 1, 1, "One player."],
  ["LTM_Solo_3", "creativeSolo3", "Creative Solo 3", 1, 1, 1, "One player."],
  ["LTM_Squad_1", "creativeSquad1", "Creative Squad 1", 1, 4, 4, "One squad of four."],
  ["LTM_Squad_FFA_1", "creative4PlayerFfa1", "Creative 4 Player FFA 1", 4, 1, 1, "Four players, free for all."],
  ["LTM_Squad_FFA_2", "creative4PlayerFfa2", "Creative 4 Player FFA 2", 4, 1, 1, "Four players, free for all."],
  ["Map_16", "creativeMap16", "Creative Map 16", 16, 16, 16, "A community created map for 16 players."],
  ["Map_40", "creativeMap40", "Creative Map 40", 40, 40, 4, "A community created map for 40 players."],
  ["Map_60", "creativeMap60", "Creative Map 60", 60, 60, 4, "A community created map for 60 players."],
  ["Map_100", "creativeMap100", "Creative Map 100", 100, 100, 4, "A community created map for 100 players."]
].map(creativeIslandLtm);
// 11.10's (above), on 11.11 and 11.20 too. Its UFortRuntimeOptions has PlaylistCuratedContent as 10.40's.
export const creativeIslandLtms1110 = [
  ["Hyena_G", "creativeGunFright", "Gun Fright (Creative)", 2, 2, 2, "BluDrive's 2v2 showdown over several rounds, everyone with the same weapons: Update v11.10's community mode.", fortnitemares2019Window],
  ["Hyena_Z", "creativeRetribution", "Retribution (Creative)", 1, 4, 4, "Snownymous' four survivors against ten rounds of fiends."],
  ["Hyena_M", "creativeMansionOfPower", "Mansion of Power (Creative)", 16, 1, 1, "axel-capek's free for all: first to five eliminations in a row."]
].map(creativeIslandLtmOn(build11100, 11, "11.10")).map((ltm) => ({ ...ltm, builds: [build11100, build1150] }));
// 11.50's Search and Destroy (above).
export const creativeIslandLtms1150 = [
  ["SourDropper_1_BF", "creativeSearchAndDestroy", "Search and Destroy (Creative)", 2, 6, 6, "Love and War's community-made Search and Destroy: attackers plant a bomb at site A or B, defenders stop them or defuse it, over several rounds.", loveAndWar1150Window],
  ["SourDropper_2_BF", "creativeSearchAndDestroy2", "Search and Destroy 2 (Creative)", 2, 6, 6, "Search and Destroy's second island.", loveAndWar1150Window]
].map(creativeIslandLtmOn(build1150, 11, "11.50"));
// 15.10's The Spy Within: seven community-made islands (Epic's news of December 2020), each a playlist with the tag Athena.Playlist.HiddenRole that its
// quests ask for (events/snowdown.js spyWithinStates). The build has no island, so each needs a host's.
export const creativeIslandLtms1510 = [["Gold", "Gold Mansion"], ["Shopper", "Shopper's Delight"], ["Gilded", "Gilded Galaxy"], ["Santa", "Holiday Workshop"],
  ["Steam", "Steamboat"], ["Crystal", "Midnight City"], ["Midas", "Midas' Museum"]
].map(([map, name]) => [`LTM_Spy_${map}`, `creativeSpyWithin${map}`, `The Spy Within: ${name} (Creative)`, 10, 10, 4,
  "Agents complete objectives and vote out the Spies among them; the Spies stop them unseen."])
  .map(creativeIslandLtmOn(build1510First, 15, "15.10")).map((ltm) => ({ ...ltm, builds: [build1510First, build1640], seasons: [15, 16], playlistTag: "Athena.Playlist.HiddenRole" }));
// 15.20's fourteen (their assets' UIDisplayName and sizes), each needing a host's island too. Its fifteenth new asset, Playlist_Creative_LTM_Squad_Battle_16_A, is a
// soccer tournament's.
export const creativeIslandLtms1520 = [["1V1BF", "BHE 1v1 Build Fights", 10, 4, 4, "Build fights against others in a closed arena."],
  ["2XZoneWars", "2x Zone Wars", 16, 4, 4, "Zone Wars for 16: placement, eliminations and wins count."],
  ["BoltBash", "Bolt Bash", 16, 4, 4, "Seven of over 20 small games."],
  ["ClixBF", "Clix Box Fights", 2, 4, 4, "Close range box fights in duos."],
  ["LoadoutWarfare", "Loadout Warfare", 2, 8, 8, "Two teams attack and defend points in phases."],
  ["Mystery", "Dark Mines: Murder Mystery", 16, 4, 4, "A slayer, a detective and the innocent."],
  ["OneShot", "Sniper Noscope Map", 16, 4, 4, "Snipers only in low gravity, free for all."],
  ["PRO100", "Pro 100", 2, 8, 8, "Two teams of eight."],
  ["Skydock", "Ritual's Skydock Boxfights", 16, 4, 4, "Close quarters box fights."],
  ["Tumble", "Tumble Lads", 16, 4, 4, "A race over seven courses."],
  ["Waterpark", "Zone Wars: Water Park", 16, 4, 4, "An end-game storm over a water park."],
  ["ZWBF", "3:2 Zone Wars + Box Fight", 16, 4, 4, "Zone Wars and box fights by turns."],
  ["ZodiacGG", "Zodiac Library: Gun Game", 16, 4, 4, "A new weapon with each elimination."],
  ["ZoneWarsP", "Zone Wars: Purgatory", 16, 4, 4, "An end-game storm in Purgatory."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1520, 15, "15.20")).map((ltm) => ({ ...ltm, builds: [build1520, build1640], seasons: [15, 16] }));
// 15.50's twelve (their assets' UIDisplayName and sizes), each needing a host's island too.
export const creativeIslandLtms1550 = [["200LevelRun", "200 Level Default Deathrun", 16, 16, 4, "Two hundred easy levels, alone or with friends."],
  ["BIOSZWTrio", "BIOS Zone Wars Trio 1.0", 16, 15, 15, "Zone Wars in trios with the latest arena weapons."],
  ["CageFGG", "Fireball: Cagefight and Gun Game", 16, 4, 4, "From Legendary weapons down to Common ones inside a giant fireball, over three rounds."],
  ["Containment", "Containment", 1, 4, 4, "Up to four players against endless waves of creatures in a destroyed city."],
  ["FinestYTReal2v2", "Finest's Realistic 2v2", 16, 4, 4, "Eight rounds of two against two in places of the island."],
  ["FortniteJB", "Prison Breakout", 3, 16, 4, "Prisoners break out and rob the city, guards stop them."],
  ["GoGoated3v3", "3v3v3v3! Go Goated", 16, 4, 4, "Zone Wars of four teams with secret weapons."],
  ["JDuth100", "JDuth 100 Level Default Deathrun", 16, 4, 4, "One hundred levels and a boss fight."],
  ["Pararoyale", "Pararoyale", 16, 16, 16, "A small battle royale of sixteen."],
  ["SurvivalSim", "Survival Simulator", 5, 5, 4, "Stranded in the wild: gather, craft and survive."],
  ["Tycoon", "Millionaire Tycoon", 16, 4, 4, "Build a tycoon, hire workers and rob the others."],
  ["WallWars", "Wall Wars", 4, 4, 4, "Gather behind the walls, then Zone Wars of four teams."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1550, 15, "15.50")).map((ltm) => ({ ...ltm, builds: [build1550, build1640], seasons: [15, 16] }));
// 16.00's three (their assets' UIDisplayName and sizes), each needing a host's island too.
export const creativeIslandLtms1600 = [["CM", "Mystery at Croft Manor", 1, 4, 4, "Up to four players look for the secrets of Lara Croft's manor."],
  ["GVP", "Green VS Purple GO GOATED", 2, 8, 8, "Two teams of eight, green against purple."],
  ["MIG8v8", "MIG 8v8", 2, 8, 8, "Two teams of eight."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1600, 16, "16.00")).map((ltm) => ({ ...ltm, builds: [build1600, build1640] }));
// 16.10's six, the same way.
export const creativeIslandLtms1610 = [["AdvancedRVB", "Advanced Red VS Blue", 2, 8, 8, "Red against blue in a fast team deathmatch of eight a side."],
  ["ColorSwitch", "Color Switch", 16, 16, 16, "Stand on the matching tile before the others disappear, faster every phase."],
  ["PRO2", "Pro 2", 2, 8, 8, "Two teams of eight to 200 points; coins buy weapons and open parts of the map."],
  ["PiratesOF", "Pirates of Fortilla", 2, 8, 8, "Two pirate crews of eight to 150 points; gold improves weapons and ship."],
  ["SurvivalSimDesert", "Survival Simulator (Desert)", 1, 5, 5, "Up to five players find shade, water and food in an open desert."],
  ["ZWPlacement", "Zone Wars With Placement Points", 16, 16, 4, "One life, a point a placement and two an elimination."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1610, 16, "16.10")).map((ltm) => ({ ...ltm, builds: [build1610, build1640] }));
// 16.20's eight, the same way.
export const creativeIslandLtms1620 = [["LavaCTF", "Lava: Capture the Flag", 2, 8, 8, "Two teams of eight steal each other's flag above the lava."],
  ["LockdownHorde", "Lockdown: Horde Survival", 1, 4, 4, "Up to four players against waves of monsters in a locked research facility."],
  ["NE30ZW", "Nick Eh 30 Zone Wars (Duos)", 8, 16, 16, "Zone Wars for eight duos with random loot."],
  ["OVB100GG", "Orange VS Blue 100 (XL) Go Goated", 2, 8, 8, "Two teams of eight; gold from eliminations buys better weapons."],
  ["PropHuntInfinite", "Prop Hunt Infinite", 2, 16, 16, "Prop Hunt without limited lives, with changing sides and tasks for both."],
  ["RVBRumble", "Red VS Blue Rumble", 2, 8, 8, "A fast team deathmatch of eight a side with endless respawns."],
  ["RVBXS", "Red VS Blue (XS)", 2, 8, 8, "Red against blue at close quarters in a small arena."],
  ["TheHoleFFA", "The Hole: Free for All", 16, 16, 16, "Everyone for themselves; eliminations unlock new weapons."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1620, 16, "16.20")).map((ltm) => ({ ...ltm, builds: [build1620, build1640] }));
// 16.30's four, the same way. Go Crazy Arena's tile is Neymar Jr's.
export const creativeIslandLtms1630 = [["FreakyFlights", "Freaky Flights: Air Royale", 2, 8, 8, "Two teams of eight fight in planes and on the ground."],
  ["GoCrazyArena", "Go Crazy Arena", 2, 12, 8, "Two teams of twelve in Neymar Jr's arena."],
  ["ProFFAArena", "Pro FFA Arena: Fight!", 16, 16, 16, "Everyone for themselves in a small arena."],
  ["ShadowVsGhost", "Shadow vs Ghost", 2, 16, 16, "Shadow against Ghost, 16 players in two teams."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1630, 16, "16.30")).map((ltm) => ({ ...ltm, builds: [build1630, build1640],
    ...(ltm.id === "creativeLtmGoCrazyArena" ? { playlistTeamsFrom: { build: build1640, teams: { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 8 } } } : {}) }));
// 16.40's seven, the same way.
export const creativeIslandLtms1640 = [["222DeathRun", "222 Levels Default Deathrun", 16, 16, 16, "Up to 16 players through 222 levels of traps and jumps."],
  ["NewRVB2", "Red VS Blue 2.0", 2, 8, 8, "Red against blue, two teams of eight."],
  ["Outbreak", "Outbreak", 1, 16, 16, "Up to 16 players together against an outbreak."],
  ["PrimalRumble", "Primal Rumble", 2, 8, 8, "Two teams of eight with the season's Primal weapons."],
  ["ProRVB", "Pro Red VS Blue Bounty", 2, 8, 8, "Red against blue, two teams of eight, with bounties."],
  ["SpyTycoon", "Spy Tycoon", 4, 8, 8, "Up to eight players build up their spy bases."],
  ["SurviveTheCity", "Survive the City: No Parking", 1, 16, 16, "Up to 16 players survive a city together."]
].map(([suffix, name, ...rest]) => [`LTM_${suffix}`, `creativeLtm${suffix}`, `${name} (Creative)`, ...rest])
  .map(creativeIslandLtmOn(build1640, 16, "16.40"));
export const creativeIslandLtms = [...creativeIslandLtms1040, ...creativeIslandLtms1110, ...creativeIslandLtms1150, ...creativeIslandLtms1510, ...creativeIslandLtms1520, ...creativeIslandLtms1550, ...creativeIslandLtms1600, ...creativeIslandLtms1610, ...creativeIslandLtms1620, ...creativeIslandLtms1630, ...creativeIslandLtms1640];
// A Creative island LTM's codes as the admin set them (settings creativeLtmIslands: {<PlaylistName>: [codes]}), [] for none.
export const creativeLtmCodes = (playlistName, settingsValue) => {
  const codes = settingsValue?.creativeLtmIslands?.[playlistName];
  return Array.isArray(codes) ? codes.filter((code) => typeof code === "string" && code) : [];
};
// 9.00's rotation (Update v9.00's "Limited Time Mode Rotation"): 🟡 no source gives its days; from 9.00's day to 9.01's.
const rotation900Window = [{ builds: [build900, build941], start: "2019-05-09", end: "2019-05-15" }];
// 9.01's Wick's Bounty (below): the Fortnite Wiki's first days, Squads 16 May, Duos 19 May, Solo 20 May 2019; 🟡 no source
// gives the ends: to the end of 21 May, the day before Update v9.10, as its challenges (events/datedflags.js wicksBounty).
const wicksBountyWindow = (start) => [{ builds: [build901, build941], start, end: "2019-05-22" }];
// 9.10's rotations (below): Update v9.10's, 22 May 2019, and Content Update v9.10's, 29 May; 🟡 no source gives their days:
// each from its update's day to the next update's (Content Update v9.10, then Update v9.20 on 4 June).
const rotation910Window = [{ builds: [build9100, build941], start: "2019-05-22", end: "2019-05-29" }];
const rotation910ContentWindow = [{ builds: [build9100, build941], start: "2019-05-29", end: "2019-06-04" }];
// 9.20's rotation (Update v9.20's "Limited Time Mode Rotation: Sword Fight"): 🟡 no source gives its days: from 9.20's day,
// 6 June 2019 (the Fortnite Wiki's), to Update v9.21's, 12 June.
const rotation920Window = [{ builds: [build920, build941], start: "2019-06-06", end: "2019-06-12" }];
// 9.21's Horde Rush (below): the Fortnite Wiki's Horde Rush, first released 13 June 2019, and its challenges, "available from
// June 13th 2019 to June 19th 2019" (events/horderush.js); 🟡 no source gives the mode's own end: the challenges', to the
// end of 19 June. 9.30's paks keep it (its last two days are 9.30's).
const hordeRushWindow = [{ builds: [build921, build941], start: "2019-06-13", end: "2019-06-20" }];
// 9.30's 14 Days of Summer modes (below): the Fortnite Wiki's rotation, a large and a small team mode a day from 25 June 2019
// (Content Update v9.30's "The fun begins on June 25, 9 AM Eastern Time", 13:00 UTC), day n for `days` days from 13:00 UTC
// of 24 June + n. Days 5's Team Rumble: Lava and Arsenal were "Switched to Team Rumble: Siphon ... (Switched to Wick's
// Bounty) due to bugs": the day runs what Epic switched to.
const summerStart = Date.parse("2019-06-25T13:00:00Z");
const summerDay = (day, days = 1) => [{ builds: [build930, build941], start: summerStart + (day - 1) * 86400000,
  end: summerStart + (day - 1 + days) * 86400000 }];
// Content Update v9.30 #3's "Limited Time Rotation" (9 July 2019): 🟡 no source gives its days: from its day to Update v9.40's,
// 16 July.
const rotation930Window = [{ builds: [build930, build941], start: "2019-07-09", end: "2019-07-16" }];
const season8Window = [{ builds: [build800, build851], start: "2019-02-28", end: "2019-05-09" }];
const season7Window = [{ builds: [build700, build740], start: "2018-12-06", end: "2019-02-28" }];
const loveShotWindow = [{ builds: [build740, build740], start: "2019-02-14", end: "2019-02-16" }];
const swordFightWindow = [{ builds: [build740, build740], start: "2019-02-15", end: "2019-02-17" }];
const catchWindow = [{ builds: [build740, build740], start: "2019-02-19", end: "2019-02-21" }];
const driftinWindow = [{ builds: [build740, build740], start: "2019-02-19", end: "2019-02-28" }];
// 8.51's Unvaulting playlist (below): 🟡 from the event's last hour to half an hour after it.
const unvaultingWindow = [{ builds: [build851, build851], start: Date.parse("2019-05-04T17:00:00Z"), end: Date.parse("2019-05-04T18:30:00Z") }];
const partyAtPleasantParkWindow = [{ builds: [build730, build730], start: "2019-02-02", end: Date.parse("2019-02-03T08:00:00Z") }];
const nflRumbleWindow = [{ builds: [build730, build730], start: "2019-02-03", end: "2019-02-05" }];
const wildWestDuos730Window = [{ builds: [build730, build730], start: "2019-02-05", end: "2019-02-07" }];
const oneShot720Window = [{ builds: [build720, build720], start: "2019-01-15", end: "2019-01-22" }];
const sniperShootout720Window = [{ builds: [build720, build720], start: "2019-01-22", end: "2019-01-29" }];
export const iceStormAt = Date.parse("2019-01-19T19:00:00Z");
const iceStormWindow = [{ builds: [build720, build720], start: iceStormAt, end: "2019-01-29" }];
const closeEncountersSeason7Window = [{ builds: [build700, build700], start: "2018-12-11", end: "2018-12-18" }];
const closeEncountersSeason7SquadsWindow = [...closeEncountersSeason7Window, { builds: [build700, build700], start: "2018-12-24", end: "2018-12-25" }];
const fourteenDays = (start, end) => [{ builds: [build700, build700], start, end }];
// 7.10's 14 Days of Fortnite days: day n from 14:00 UTC of 18 December + n, for `days` days.
const fourteenDaysStart = Date.parse("2018-12-19T14:00:00Z");
const fourteenDays710 = (day, days = 1) => [{ builds: [build710, build710], start: fourteenDaysStart + (day - 1) * 86400000,
  end: fourteenDaysStart + (day - 1 + days) * 86400000 }];
// Core-Backend #257 asked for 3.5.1's to 4.0's Solid Gold v2 (Squads, Solo), Sniper Shootout v2 (Solo, Duos, Squads), High
// Explosives v2 (Squads, Solo), Blitz! (Squads, Solo, Duos), Teams of 20 and 50v50 v2. Each is a playlist asset of 3.5.1's
// and 4.0's Athena/Playlists (and 3.6's, which sits between them, as its note above has it; its paks didn't mount in
// FModel for #257), listed in the game instance's PlaylistManager (Blueprints/PlaylistManager's AthenaPlaylists: all 22
// of 3.5.1's), with the PlaylistName, PlaylistId and teams below (FModel). Five of them keep an
// entry from 3.0 or 3.1 and so its switch: the lobby names them as their asset's UIDisplayName does (name351): Solid Gold
// (27) "Solid Gold v2 (Squads)", Blitz (19) "Blitz! (Squads)", its children (36, 37) "Blitz! (Solo)" and "Blitz! (Duos)", and
// 5x20 (22) "Teams of 20". 4.0's assets read "Solid Gold v2", "Blitz!" and "Sniper Shootout v2", their mode in a new
// UIDisplaySubName; the names here are 3.5.1's. The gameserver needs nothing of its own for them (CoreV2): once the game
// state has the match's CurrentPlaylistData, the game applies the playlist itself. Its tables (loot tiers and packages, game
// data, resource rates) are copied over the defaults (ApplyPlaylistDataTables, 3.5.1 0x9DC890), and Core rolls the world's
// loot again from them (CoreV2 f7cda06): Solid Gold's legendary loot, Sniper Shootout's and High Explosives' weapons.
// - The spawn percents of chests and ammo boxes (Blitz's), the storm's phases and supply drops are the playlist's
//   AthenaGameData rows.
// - LootLevel: AFortGameModeAthena::OnPlaylistDataLoaded (0x9EFF70) has the game state's OverrideLootLevel (0x9F0A00)
//   set the world level from the playlist's LootLevel, else from its MaxSquadSize.
// - bNoDBNO (Sniper Shootout v2, Solid Gold v2 Solo): the pawn's death (0xA314E0) skips the down state when the game state's
//   playlist has it.
// - SafeZoneStartUp and bWarmUpInStorm (Blitz!): OnPlaylistDataLoadCompleted (0x9EFE50) caches the start-up on the game
//   state for the safe zone's code.
// - Teams: SetCurrentPlaylistId (0x9FA020) sets the game state's team count to the playlist's MaxTeamCount.
// None of these playlists has inventory overrides or starting items (no InventoryManagementItemDefinitions).
// The first build whose modes are FortPlaylistAthena assets turned on by PlaylistOverrides (3.5.1, above).
export const playlistAssetBuild = build351;
const playlistAssets = (build) => Number(build) >= playlistAssetBuild;

// Seasons 3 and 4's original dates (Core-Backend #258, 90sNath's list, inclusive days of 2018), each on the builds Epic ran
// it on and replayed on its season's clock as Seasons 1 and 2's are (seasonMoment: Season 3's replay is 22 February to 30
// April, Season 4's 1 May to 11 July):
// - Season 3: Solid Gold 27 February to 5 March (3.1, 3.1.1), Teams of 20 8 to 19 March (3.2, 3.3), Blitz 19 to 29 March
//   (3.3), Sniper Shootout v2 29 March to 4 April (3.5; 3.4, which is lost, once Core has it) and 50v50 v2 19 to 30 April
//   (3.5.1 to 3.6).
// - Season 4: 50v50 v2 1 to 8 May (4.0, 4.1), 22 May to 11 June (4.2 to 4.4) and 27 June to 11 July (4.5); Infinity
//   Gauntlet 8 to 16 May (4.1, 4.2); Solo Showdown 17 to 21 May (4.2); Solid Gold v2 22 to 31 May but for Close
//   Encounters (4.2 to 4.4); Close Encounters on 25 May (4.2); Blitz v2 1 to 4 June (the lost 4.3's only: 4.4's paks have
//   no Blitz playlist) and Sniper Shootout v3 5 to 11 June (4.4, and the lost 4.3); Teams of 20 v2 12 to 25 June (4.4, 4.4.x); High Explosives v2 22 to 25 June (4.4.x);
//   Playground 27 June to 11 July (4.5).
// A window's builds are changelists, or for builds Core doesn't have yet versions ("4.2", "4.4.x" for every 4.4 hotfix),
// so a build supported later (builds/detect.js buildVersions) picks its dates up. An LTM still runs only on the builds
// whose data has its playlist (its builds), which each build's bring-up extends once its Athena/Playlists is checked: the
// windows of 4.3 on wait for that. 4.0's data has no Playlist_Carmine, so Infinity Gauntlet's 8 May isn't on 4.0.
// Close Encounters ran for one hour on 25 May: the admin panel runs it the whole day or in a chosen hour of that day
// (settings ltmCloseEncounters {wholeDay, hour}, the hour on the replay's clock), and Solid Gold v2, which it interrupted,
// stops for it and starts again once it ends: on 26 May after a whole day, else after its hour.
// 4.2's data names Solo Showdown's, Close Encounters' (Solo, Duos, Squads) and Solid Gold v2 Duos' playlists. The modes
// no supported build has (Blitz v2, Sniper Shootout v3, Teams of 20 v2) have no playlist here yet (🟡: playlistId and playlistName null until their build's data names them, so no lobby offers
// them before that); Playground keeps 4.1's Playlist_Playground (35, one team of 4, respawns), the mode 4.5 ran.
export const closeEncountersDay = "2018-05-25";
// The admin panel's Close Encounters choice ({wholeDay, hour 0 to 23}): the whole day unless set otherwise.
export function closeEncountersSetting(settingsValue) {
  const value = settingsValue?.ltmCloseEncounters;
  const hour = Number(value?.hour);
  return { wholeDay: value?.wholeDay !== false, hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 0 };
}
// Close Encounters' time on Epic's calendar ({start, end} in ms, UTC).
export function closeEncountersTime(settingsValue) {
  const { wholeDay, hour } = closeEncountersSetting(settingsValue);
  const start = day(closeEncountersDay) + (wholeDay ? 0 : hour * 3600000);
  return { start, end: start + (wholeDay ? 86400000 : 3600000) };
}
const solidGoldV2 = [
  { builds: [build42, build42], start: "2018-05-22", end: (settings) => closeEncountersTime(settings).start },
  { builds: [build42, "4.4"], start: (settings) => closeEncountersTime(settings).end, end: "2018-06-01" }
];
const sniperShootoutV2 = [{ builds: ["3.4", build352], start: "2018-03-29", end: "2018-04-05" }];
const sniperShootoutV3 = [{ builds: ["4.3", build442], start: "2018-06-05", end: "2018-06-12" }];
const highExplosivesV2 = [{ builds: ["4.4.1", "4.4.x"], start: "2018-06-22", end: "2018-06-26" }];

export const ltms = [
  { id: "fiftyFifty", name: "50v50", playlistId: 11, eventFlag: null, builds: [build110, build25], seasons: [1, 2], defaultOn: true,
    original: { builds: [build110, build111], start: "2017-12-08", end: "2017-12-19" },
    teams: "2 Teams × 50", description: "Two teams of 50, each from its own Battle Bus." },
  { id: "highExplosives", quest: "athenaevent2_playmatches", name: "High Explosives", playlistId: 13, queue: 2, eventFlag: "Event2", builds: [build111, build33], seasons: [2, 3],
    original: { builds: [build111, build111], start: "2017-12-28", end: "2018-01-03" },
    teams: "100 Teams × 4", description: "Rocket Launchers, Snowball Launchers and grenades only; no traps (Athena/Events/RocketsAndGrenades loot)." },
  { id: "sneakySilencers", quest: "athenaevent5_playmatches", name: "Sneaky Silencers", playlistId: 12, queue: 5, eventFlag: "Event5", builds: [build111, build33], seasons: [2, 3],
    original: { builds: [build111, build111], start: "2018-01-05", end: "2018-01-09" },
    teams: "100 Teams × 4", description: "Silenced weapons only (Athena/Events/SneakySilencers loot)." },
  { id: "sniperShootout", quest: "athenaevent7_playmatches", name: "Sniper Shootout", playlistId: 18, queue: 7, eventFlag: "Event7", builds: [build111, build33], seasons: [2, 3],
    original: { builds: [build23, build24], start: "2018-01-29", end: "2018-02-03" },
    teams: "100 Teams × 4", description: "Ready, aim, fire! Sniper Rifles only (Athena/Events/SnipersOnly loot)." },
  { id: "shootingTest", quest: "athenaevent1_playmatches", name: "Shooting Test #1", playlistId: 15, queue: 1, eventFlag: "Event1", builds: [build24, build25], seasons: [2],
    original: { builds: [build24, build242], start: "2018-02-02", end: "2018-02-13" },
    teams: "100 Teams × 1 (2.4: × 4)", description: "Weapon accuracy for a more precise aim: first-shot accuracy, headshot and fall-off changes." },
  { id: "speedyStorm", quest: "athenaevent3_playmatches", name: "Speedy Storm", playlistId: 14, queue: 3, eventFlag: "Event3", builds: [build21, build33], seasons: [2, 3],
    original: null,
    teams: "100 Teams × 4", description: "The storm waits 30 s between circles, not 90 to 200 (Athena/Events/FasterRings game data); the normal loot." },
  { id: "takeToTheSkies", quest: "athenaevent6_playmatches", name: "Take To The Skies", playlistId: 16, queue: 6, eventFlag: "Event6", builds: [build21, build33], seasons: [2, 3],
    original: null,
    teams: "100 Teams × 4 (3.0: × 2)", description: "Loot with Launch Pads on the floor (Athena/Events/TakeToTheSkies loot)." },
  { id: "lotsaLoot", quest: "athenaevent4_playmatches", name: "Lotsa Loot", playlistId: 17, queue: 4, eventFlag: "Event4", builds: [build21, build33], seasons: [2, 3],
    original: null,
    teams: "100 Teams × 4", description: "More loot (Athena/Events/LotsaLoot loot tiers and game data); its lobby tile reads \"Luxurious Loot\"." },
  { id: "blitz", quest: "athenaevent8_playmatches", name: "Blitz", playlistId: 19, queue: 8, eventFlag: "Event8", builds: [build242, build42], seasons: [2, 3, 4],
    playlistName: "Playlist_Blitz_Squad", tag351: 8, name351: "Blitz! (Squads)",
    original: [{ builds: [build33, build33], start: "2018-03-19", end: "2018-03-30" }],
    teams: "100 Teams × 4", description: "Shorter matches: a smaller first storm circle, its own loot and resource rates (Athena/Events/Blitz tables)." },
  { id: "fiveByTwenty", quest: "athenaevent22_playmatches", name: "5x20", playlistId: 22, queue: 22, eventFlag: null, builds: [build30, build42], seasons: [3, 4], newIn: build32,
    playlistName: "Playlist_5x20", name351: "Teams of 20",
    original: [{ builds: [build32, build33], start: "2018-03-08", end: "2018-03-20" }],
    teams: "5 Teams × 20", description: "Five teams of twenty (Playlist_5x20, a large team game with its own game data)." },
  { id: "highJump", quest: "athenaevent23_playmatches", name: "High Jump", playlistId: 23, queue: 23, eventFlag: null, builds: [build30, build33], seasons: [3],
    original: null,
    teams: "100 Teams × 1", description: "Solo (Playlist_HighJump, no tables of its own)." },
  { id: "useItOrLoseIt", quest: "athenaevent25_playmatches", name: "Use It & Lose It", playlistId: 25, queue: 25, eventFlag: null, builds: [build30, build33], seasons: [3],
    original: null,
    teams: "100 Teams × 4", description: "Its own loot and game data (Athena/Events/UseIt tables)." },
  { id: "steadyStorm", name: "Steady Storm", playlistId: 26, queue: 26, eventFlag: null, builds: [build30, build33], seasons: [3],
    original: null,
    teams: "100 Teams × 1", description: "Solo; the storm closes from the warmup on (Athena/Events/SteadyStorm game data)." },
  { id: "solidGold", quest: "athenaevent27_playmatches", name: "Solid Gold", playlistId: 27, queue: 27, eventFlag: null, builds: [build30, build42], seasons: [3, 4],
    playlistName: "Playlist_SolidGold_Squads", name351: "Solid Gold v2 (Squads)",
    original: [{ builds: [build31, build311], start: "2018-02-27", end: "2018-03-06" }, ...solidGoldV2],
    teams: "100 Teams × 4", description: "Its own loot tables and resource rates (Athena/Events/SolidGold tables; from 3.5.1 Athena/Playlists/SolidGold's: all weapon drops are Legendary)." },
  { id: "skySupply", quest: "athenaevent30_playmatches", name: "Sky Supply", playlistId: 30, queue: 30, eventFlag: null, builds: [build30, build42], seasons: [3, 4],
    playlistName: "Playlist_SkySupply",
    original: null,
    teams: "100 Teams × 1", description: "Solo, with its own loot and game data (Athena/Events/SkySupply tables)." },
  { id: "shotguns", quest: "athenaevent31_playmatches", name: "Shotguns", playlistId: 31, queue: 31, eventFlag: null, builds: [build30, build33], seasons: [3],
    original: null,
    teams: "100 Teams × 4", description: "Shotguns only (Athena/Events/Shotguns tables)." },
  { id: "blitzSolo", quest: "athenaevent8_playmatches", name: "Blitz (Solo)", playlistId: 36, queue: 36, tagQueue: 8, eventFlag: null, builds: [build31, build42], seasons: [3, 4],
    playlistName: "Playlist_Blitz_Solo", quest351: null, name351: "Blitz! (Solo)",
    original: null,
    teams: "100 Teams × 1", description: "Blitz alone (Playlist_Blitz_Child_Solo, Blitz's tables); its matches count Blitz's challenge." },
  { id: "blitzDuo", quest: "athenaevent8_playmatches", name: "Blitz (Duo)", playlistId: 37, queue: 37, tagQueue: 8, eventFlag: null, builds: [build31, build42], seasons: [3, 4],
    playlistName: "Playlist_Blitz_Duos", quest351: null, name351: "Blitz! (Duos)",
    original: null,
    teams: "100 Teams × 2", description: "Blitz in duos (Playlist_Blitz_Child_Duo, Blitz's tables); its matches count Blitz's challenge." },
  // 3.5.1's own playlists (above): data assets with no event queue, turned on by PlaylistOverrides.
  // 50v50 v2 is 3.5.1's and 3.5.2's new mode: on there whatever its switch, and its lobby opens on it. 7049afd took it out while
  // 3.5.1's matches sat on the loading screen, but every mode did that: the server crashed as the first player spawned
  // (CoreV2 #262: its POI volumes had no brush component, fixed in CoreV2 b1c4fb9). The game runs the mode from its
  // playlist (CoreV2 #260): a bus for each team, the final circle, its storm, supply drops, loot and bleed-out.
  { id: "fiftyFiftyV2", name: "50v50 v2", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build351, build42], seasons: [3, 4], newIn: [build351, build352],
    original: [{ builds: [build351, build36], start: "2018-04-19", end: "2018-05-01" }, { builds: [build40, build41], start: "2018-05-01", end: "2018-05-09" },
      { builds: [build42, build42], start: "2018-05-22", end: "2018-06-12" }],
    teams: "2 Teams × 50", description: "Two teams of 50 players, massive forts (Playlist_50v50: its own loot, game data and resource rates)." },
  { id: "highExplosivesSolo", name: "High Explosives v2 (Solo)", playlistId: 23, playlistName: "Playlist_HighExplosives_Solo", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: highExplosivesV2,
    teams: "100 Teams × 1", description: "Explosive weapons everywhere! (Athena/Playlists/HighExplosives tables)." },
  { id: "highExplosivesSquads", name: "High Explosives v2 (Squads)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: highExplosivesV2,
    teams: "100 Teams × 4", description: "Explosive weapons everywhere! (Athena/Playlists/HighExplosives tables)." },
  { id: "sniperShootoutSolo", name: "Sniper Shootout v2 (Solo)", playlistId: 39, playlistName: "Playlist_Snipers_Solo", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: sniperShootoutV2,
    teams: "100 Teams × 1", description: "Sniper weapons only, no down state (Athena/Playlists/Snipers tables)." },
  { id: "sniperShootoutDuos", name: "Sniper Shootout v2 (Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: sniperShootoutV2,
    teams: "100 Teams × 2", description: "Sniper weapons only, no down state (Athena/Playlists/Snipers tables)." },
  { id: "sniperShootoutSquads", name: "Sniper Shootout v2 (Squads)", playlistId: 41, playlistName: "Playlist_Snipers", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: sniperShootoutV2,
    teams: "100 Teams × 4", description: "Sniper weapons only, no down state (Athena/Playlists/Snipers tables)." },
  { id: "skySupplyDuos", name: "Sky Supply (Duos)", playlistId: 42, playlistName: "Playlist_SkySupply_Duos", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: null,
    teams: "100 Teams × 2", description: "Supply drops rain down from the sky (Athena/Playlists/SkySupply tables)." },
  { id: "skySupplySquads", name: "Sky Supply (Squads)", playlistId: 43, playlistName: "Playlist_SkySupply_Squads", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: null,
    teams: "100 Teams × 4", description: "Supply drops rain down from the sky (Athena/Playlists/SkySupply tables)." },
  { id: "solidGoldSolo", quest: "athenaevent26_playmatches", name: "Solid Gold v2 (Solo)", playlistId: 26, playlistName: "Playlist_SolidGold_Solo", eventFlag: null, builds: [build351, build42], seasons: [3, 4],
    original: solidGoldV2,
    teams: "100 Teams × 1", description: "All weapon drops are Legendary (Athena/Playlists/SolidGold tables)." },
  { id: "impactSolo", name: "Impact (Solo)", playlistId: 44, playlistName: "Playlist_Impact_Solo", eventFlag: null, builds: [build351, build41], seasons: [3, 4],
    original: null,
    teams: "100 Teams × 1", description: "\"Blam!\" (Athena/Playlists/Impact game data)." },
  { id: "impactDuos", name: "Impact (Duos)", playlistId: 45, playlistName: "Playlist_Impact_Duos", eventFlag: null, builds: [build351, build41], seasons: [3, 4],
    original: null,
    teams: "100 Teams × 2", description: "\"Blam!\" (Athena/Playlists/Impact game data)." },
  { id: "impactSquads", name: "Impact (Squads)", playlistId: 46, playlistName: "Playlist_Impact_Squads", eventFlag: null, builds: [build351, build41], seasons: [3, 4],
    original: null,
    teams: "100 Teams × 4", description: "\"Blam!\" (Athena/Playlists/Impact game data)." },
  // 4.1's new mode (above), and Season 4's modes of 4.2 on (#258, above).
  { id: "infinityGauntlet", name: "Infinity Gauntlet", playlistId: 33, playlistName: "Playlist_Carmine", eventFlag: null, builds: [build41, build42], seasons: [4], newIn: build41,
    original: [{ builds: [build41, build42], start: "2018-05-08", end: "2018-05-17" }],
    teams: "100 Teams × 1", description: "A meteor strike delivers the Infinity Gauntlet: use it to become Thanos; if Thanos is eliminated the Gauntlet drops (Playlist_Carmine: its own loot, game data and resource rates)." },
  { id: "soloShowdown", name: "Solo Showdown", playlistId: 51, playlistName: "Playlist_Comp_Solo", eventFlag: null, builds: [build42, build42], seasons: [4],
    original: [{ builds: [build42, build42], start: "2018-05-17", end: "2018-05-22" }],
    teams: "100 Teams × 1", description: "Be the last one standing in this opt in proving ground for high skill players (Playlist_Comp_Solo: solo, the normal loot, stats on)." },
  { id: "closeEncounters", name: "Close Encounters (Squads)", playlistId: 46, playlistName: "Playlist_Close_Squad", eventFlag: null, builds: [build42, build42], seasons: [4],
    original: [{ builds: [build42, build42], start: (settings) => closeEncountersTime(settings).start, end: (settings) => closeEncountersTime(settings).end }],
    teams: "100 Teams × 4", description: "Shotguns only, for one hour on 25 May (Athena/Playlists/Shotguns tables; 4.2's paks have no Jetpack, Content Update v4.20's)." },
  { id: "closeEncountersSolo", name: "Close Encounters (Solo)", playlistId: 44, playlistName: "Playlist_Close_Solo", eventFlag: null, builds: [build42, build42], seasons: [4],
    original: [{ builds: [build42, build42], start: (settings) => closeEncountersTime(settings).start, end: (settings) => closeEncountersTime(settings).end }],
    teams: "100 Teams × 1", description: "Shotguns only, for one hour on 25 May (Athena/Playlists/Shotguns tables; 4.2's paks have no Jetpack, Content Update v4.20's)." },
  { id: "closeEncountersDuos", name: "Close Encounters (Duos)", playlistId: 45, playlistName: "Playlist_Close_Duos", eventFlag: null, builds: [build42, build42], seasons: [4],
    original: [{ builds: [build42, build42], start: (settings) => closeEncountersTime(settings).start, end: (settings) => closeEncountersTime(settings).end }],
    teams: "100 Teams × 2", description: "Shotguns only, for one hour on 25 May (Athena/Playlists/Shotguns tables; 4.2's paks have no Jetpack, Content Update v4.20's)." },
  { id: "solidGoldDuos", name: "Solid Gold v2 (Duos)", playlistId: 34, playlistName: "Playlist_SolidGold_Duos", eventFlag: null, builds: [build42, build42], seasons: [4],
    original: solidGoldV2,
    teams: "100 Teams × 2", description: "All weapon drops are Legendary, no down state (Athena/Playlists/SolidGold tables; 4.2's asset)." },
  // Update v4.30's Blitz! v2 (PongooDev/CoreV2#326) was 4.3's, which Core doesn't have, and 4.4's paks have no Blitz
  // playlist (no Playlist_Blitz_*, no Athena/Playlists/Blitz tables: Epic emptied Athena/Playlists for 4.4, above), so no
  // build Core knows can offer it: its builds and window are 4.3's alone. 4.2's Blitz (Squads, Solo, Duos) is Blitz v1's
  // tables.
  { id: "blitzV2", name: "Blitz v2", playlistId: null, playlistName: null, eventFlag: null, builds: ["4.3", "4.3"], seasons: [4],
    original: [{ builds: ["4.3", "4.3"], start: "2018-06-01", end: "2018-06-05" }],
    teams: "100 Teams × 4", description: "Blitz again (4.3's: no build Core has ships its playlist; 4.4's paks have none)." },
  // Update v4.40's Sniper Shootout v3 (PongooDev/CoreV2#327): 4.4's Playlist_Snipers (41, Squads), Playlist_Snipers_Solo
  // (39) and _Duos (40), checked in 4.4.2's paks: 100 teams of 4, 1 and 2, bNoDBNO (the notes' "Reviving Down But Not Out
  // teammates ... is deactivated, players are immediately eliminated"), "Ready, aim, fire! Sniper & Scoped weapons only.",
  // and Athena/Playlists/Snipers' own loot tiers, loot packages and game data: the notes' Sniper Rifles and Scoped ARs
  // only, Epic and Legendary snipers on the floor, no Crossbow, half the floor loot, -25% farming, which the gameserver
  // plays from those tables. 3.5.1's Sniper Shootout v2 had the same PlaylistIds (their builds end at 4.2). On by its switch
  // or Core-Backend #258's window, 5 to 11 June, on 4.4's builds (and the lost 4.3's); 50v50 v3 is the one the 4.4.0 lobby
  // opens on.
  { id: "sniperShootoutV3", name: "Sniper Shootout v3 (Squads)", playlistId: 41, playlistName: "Playlist_Snipers", eventFlag: null, builds: [build440, build442], seasons: [4],
    original: sniperShootoutV3,
    teams: "100 Teams × 4", description: "Sniper Rifles and Scoped ARs only, no down state (Athena/Playlists/Snipers tables, 4.4's)." },
  { id: "teamsOf20V2", name: "Teams of 20 v2", playlistId: null, playlistName: null, eventFlag: null, builds: ["4.4", "4.4.x"], seasons: [4],
    original: [{ builds: ["4.4", "4.4.x"], start: "2018-06-12", end: "2018-06-26" }],
    teams: "5 Teams × 20", description: "Five teams of twenty again (4.4's: its playlist comes with 4.4's data)." },
  // Update v4.50's Playground (4.5's new mode, on there whatever its switch): 27 June, pulled the next day for its servers
  // and back from 2 July (the Fortnite Wiki's Playground page) to the season's end.
  { id: "playground", name: "Playground", playlistId: 35, playlistName: "Playlist_Playground", eventFlag: null, builds: [build42, build50], seasons: [4, 5], unrecorded: true, newIn: [build450, build45],
    original: [{ builds: [build450, build45], start: "2018-06-27", end: "2018-06-28" }, { builds: [build450, build45], start: "2018-07-02", end: "2018-07-12" }],
    teams: "1 Team × 4", description: "An hour on the island with up to 3 friends: respawns unless the storm kills you, 10x resources, every chest (Playlist_Playground, 4.5's)." },
  // Update v4.40's 50v50 v3 (PongooDev/CoreV2#328): 4.4's Playlist_50v50 (PlaylistId 50: two teams of 50 in squads of 4,
  // bIsLargeTeamGame, a bus for each team, AirCraftBehavior OpposingAirCraftForEachTeam with its custom path's midpoint
  // 60,000 out, SafeZoneStartUp StartsWithWarmUp, StormEffectDelay 330, bDisplayFinalStormPosition, no placement rewards)
  // with its own Athena/Playlists/50v50 loot tiers, loot packages, game data and resource rates: the notes' new first
  // circle, supply drops in batches of 4 to 8, the default DBNO damage, +25% farming, double and triple ammo are those
  // tables', which the gameserver plays. The notes ("Large squad" mode: no profile stats) open on it with Sniper Shootout
  // v3, so it is 4.4.0's new mode (on there whatever its switch). On the replay it takes 50v50 v2's window of 22 May to 11
  // June on 4.4's builds (Core-Backend #258: 4.2 to 4.4), the asset being v3's there; 4.4.1 and 4.4.2 offer it by its
  // switch or that window.
  // 4.5's Playlist_50v50 is v3's still: by its switch, or 50v50's 4.5 window (27 June to 11 July) on the replay.
  { id: "fiftyFiftyV3", name: "50v50 v3", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build440, build45], seasons: [4], newIn: build440,
    original: [{ builds: [build440, build442], start: "2018-05-22", end: "2018-06-12" }, { builds: [build450, build45], start: "2018-06-27", end: "2018-07-12" }],
    teams: "2 Teams × 50", description: "Two teams of fifty, a bus each (Playlist_50v50, 4.4's: a larger first circle, more supply drops, +25% farming, double ammo)." },
  { id: "sniperShootoutV3Solo", name: "Sniper Shootout v3 (Solo)", playlistId: 39, playlistName: "Playlist_Snipers_Solo", eventFlag: null, builds: [build440, build442], seasons: [4],
    original: sniperShootoutV3,
    teams: "100 Teams × 1", description: "Sniper Rifles and Scoped ARs only (Athena/Playlists/Snipers tables, 4.4's)." },
  { id: "sniperShootoutV3Duos", name: "Sniper Shootout v3 (Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build440, build442], seasons: [4],
    original: sniperShootoutV3,
    teams: "100 Teams × 2", description: "Sniper Rifles and Scoped ARs only, no down state (Athena/Playlists/Snipers tables, 4.4's)." },
  // Content Update v4.40's Final Fight: Teams of 20 (PongooDev/CoreV2#325): 4.4.2's Playlist_Final_20 (PlaylistId 104, read
  // from its paks): five teams of 20 in squads of 4 (MinPlayers 60), bIsLargeTeamGame, a bus for each team
  // (OpposingAirCraftForEachTeam), WinConditionType TimedTeamFinalFight with LastSafeZoneIndex 3 (the storm stops after its
  // third circle and the countdown, Default.WinConditionTime.Final, starts: the team with the most players left wins, ties
  // win together), no placement rewards, and Athena/Playlists/Final's game data, whose circles the notes changed by hotfix
  // (events/finalfight.js). The countdown and win are the gameserver's. Its notes are 4.4.2's (19 June), so it is 4.4.2's
  // new mode, by its switch or from 19 June to 4.5 (26 June) on the replay; 4.4.0 and 4.4.1 don't have it. Its siblings
  // Playlist_Final_12 (103, 8 teams of 12) and _50 (105, 2 of 50) are in the paks too, but no 4.4 notes name them (later
  // Final Fight modes): left out.
  { id: "finalFight", name: "Final Fight: Teams of 20", playlistId: 104, playlistName: "Playlist_Final_20", eventFlag: null, builds: [build442, build442], seasons: [4], newIn: build442,
    original: [{ builds: [build442, build442], start: "2018-06-19", end: "2018-06-26" }],
    teams: "5 Teams × 20", description: "The storm stops after its third circle; when the countdown ends, the team with the most players left wins (Playlist_Final_20)." },
  // Update v4.50's Final Fight Teams of 12: 4.5's Playlist_Final_12 (103), Final Fight's table and circles
  // (events/finalfight.js). By its switch: nothing found dates it (🟡).
  { id: "finalFightTeams12", name: "Final Fight: Teams of 12", playlistId: 103, playlistName: "Playlist_Final_12", eventFlag: null, builds: [build450, build45], seasons: [4],
    teams: "8 Teams × 12", description: "The storm stops after its third circle; when the countdown ends, the team with the most players left wins (Playlist_Final_12)." },
  // 5.0's Playlist_50v50 (above); 5.10's, 5.21's, 5.30's, 5.40's and 5.41's are the same asset. On by default (Core-Backend #314): every
  // Season 5 build's shipped DefaultGame.ini enables it in the lobby (FrontEndPlaylistData, ltmFrontEndPlaylists).
  { id: "fiftyFiftySeason5", name: "50v50 (Season 5)", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build500, build541], seasons: [5], defaultOn: true,
    teams: "2 Teams × 50", description: "Two teams of fifty, a bus each, extra loot; reviving a teammate earns XP (Playlist_50v50, 5.0's)." },
  // 5.10's Playground (5.21's to 5.41's and 6.00's to 6.10's too) and Fly Explosives (above). On by default (Core-Backend
  // #314): 5.10's, 5.21's, 5.30's and 6.00's to 6.10's shipped DefaultGame.ini enable Playlist_Playground in the lobby
  // (FrontEndPlaylistData, AdvertiseType Updated), as Epic ran it from 25 July to the season's end, and on through Season
  // 6. 6.01's has the custom options (above): the same playlist, so the same mode here.
  { id: "playgroundV2", name: "Playground v2", playlistId: 35, playlistName: "Playlist_Playground", eventFlag: null, builds: [build5100, build1130], seasons: [5, 6, 7, 8, 9, 10, 11], defaultOn: true, unrecorded: true,
    original: [{ builds: [build5100, build541], start: "2018-07-25", end: "2018-09-27" }, ...season6Window, ...season7Window, ...season8Window, ...season9Window],
    teams: "4 Teams × 4", description: "Playground again, with team select: up to four players on up to four teams, respawns, 10x resources, golf carts (Playlist_Playground, 5.10's)." },
  { id: "flyExplosives", name: "Fly Explosives (Squads)", playlistId: 122, playlistName: "Playlist_FlyExplosives_Squads", eventFlag: null, builds: [build510, build510], seasons: [5], newIn: build510,
    original: [{ builds: [build510, build510], start: "2018-07-31", end: "2018-08-07" }],
    teams: "100 Teams × 4", description: "Explosive weapons only, with jetpacks on the floor; rocket ammo capped at 120 (Athena/Playlists/HighExplosives tables, 5.10's)." },
  { id: "flyExplosivesSolo", name: "Fly Explosives (Solo)", playlistId: 120, playlistName: "Playlist_FlyExplosives_Solo", eventFlag: null, builds: [build510, build510], seasons: [5],
    teams: "100 Teams × 1", description: "Explosive weapons only, with jetpacks on the floor (Playlist_FlyExplosives_Solo, 5.10's)." },
  { id: "flyExplosivesDuos", name: "Fly Explosives (Duos)", playlistId: 121, playlistName: "Playlist_FlyExplosives_Duos", eventFlag: null, builds: [build510, build510], seasons: [5],
    teams: "100 Teams × 2", description: "Explosive weapons only, with jetpacks on the floor (Playlist_FlyExplosives_Duos, 5.10's)." },
  // 5.21's Steady Storm (Update v5.20's), Soaring 50's and Sniper Shootout v4 (above).
  { id: "steadyStormSolo", name: "Steady Storm (Solo)", playlistId: 160, playlistName: "Playlist_Steady_Solo", eventFlag: null, builds: [build521, build521], seasons: [5],
    original: steadyStorm,
    teams: "100 Teams × 1", description: "One storm that closes in over 15 minutes, no safe zones, 10 damage a second (Athena/Playlists/SteadyStorm game data, 5.21's)." },
  { id: "steadyStormDuos", name: "Steady Storm (Duos)", playlistId: 161, playlistName: "Playlist_Steady_Duos", eventFlag: null, builds: [build521, build521], seasons: [5],
    original: steadyStorm,
    teams: "100 Teams × 2", description: "One storm that closes in over 15 minutes, no safe zones, 10 damage a second (Athena/Playlists/SteadyStorm game data, 5.21's)." },
  { id: "steadyStormSquads", name: "Steady Storm (Squads)", playlistId: 162, playlistName: "Playlist_Steady_Squads", eventFlag: null, builds: [build521, build521], seasons: [5],
    original: steadyStorm,
    teams: "100 Teams × 4", description: "One storm that closes in over 15 minutes, no safe zones, 10 damage a second (Athena/Playlists/SteadyStorm game data, 5.21's)." },
  { id: "soaring50s", name: "Soaring 50's", playlistId: 53, playlistName: "Playlist_Soaring_50s", eventFlag: null, builds: [build521, build740], seasons: [5, 6, 7], newIn: build521,
    original: [...update521Window, ...soaringSeason6Window],
    teams: "2 Teams × 50", description: "50v50 with glider redeploy from 10 m up, extra Impulse Grenades, Launch Pads and Bounce Pads; no profile stats (Playlist_Soaring_50s, 5.21's)." },
  { id: "sniperShootoutV4", name: "Sniper Shootout v4 (Squads)", playlistId: 41, playlistName: "Playlist_Snipers", eventFlag: null, builds: [build521, build521], seasons: [5],
    original: update521Window,
    teams: "100 Teams × 4", description: "Sniper Rifles only, the Heavy Sniper Rifle in and Scoped ARs out, half the floor loot, no down state (Athena/Playlists/Snipers tables, 5.21's)." },
  { id: "sniperShootoutV4Solo", name: "Sniper Shootout v4 (Solo)", playlistId: 39, playlistName: "Playlist_Snipers_Solo", eventFlag: null, builds: [build521, build521], seasons: [5],
    original: update521Window,
    teams: "100 Teams × 1", description: "Sniper Rifles only, the Heavy Sniper Rifle in and Scoped ARs out, no down state (Athena/Playlists/Snipers tables, 5.21's)." },
  { id: "sniperShootoutV4Duos", name: "Sniper Shootout v4 (Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build521, build521], seasons: [5],
    original: update521Window,
    teams: "100 Teams × 2", description: "Sniper Rifles only, the Heavy Sniper Rifle in and Scoped ARs out, no down state (Athena/Playlists/Snipers tables, 5.21's)." },
  // 5.30's Score Royale (Update v5.30's: all three are new in 5.30) and Solid Gold (Content Update v5.30's; above).
  { id: "scoreRoyaleSolo", name: "Score Royale (Solo)", playlistId: 101, playlistName: "Playlist_Score_Solo", eventFlag: null, builds: [build530, build530], seasons: [5], newIn: build530,
    original: scoreRoyale,
    teams: "100 Teams × 1", description: "Points for coins, chests, ammo boxes, llamas, supply drops, foraged items and eliminations; the first to 2,000 wins (Playlist_Score_Solo, 5.30's)." },
  { id: "scoreRoyaleDuos", name: "Score Royale (Duos)", playlistId: 102, playlistName: "Playlist_Score_Duos", eventFlag: null, builds: [build530, build530], seasons: [5], newIn: build530,
    original: scoreRoyale,
    teams: "100 Teams × 2", description: "Points for coins, chests, ammo boxes, llamas, supply drops, foraged items and eliminations; the first team to 3,000 wins (Playlist_Score_Duos, 5.30's)." },
  { id: "scoreRoyaleSquads", name: "Score Royale (Squads)", playlistId: 103, playlistName: "Playlist_Score_Squads", eventFlag: null, builds: [build530, build530], seasons: [5], newIn: build530,
    original: scoreRoyale,
    teams: "100 Teams × 4", description: "Points for coins, chests, ammo boxes, llamas, supply drops, foraged items and eliminations; the first team to 4,500 wins (Playlist_Score_Squads, 5.30's)." },
  { id: "solidGoldSeason5", name: "Solid Gold (Season 5)", playlistId: 27, playlistName: "Playlist_SolidGold_Squads", eventFlag: null, builds: [build530, build530], seasons: [5],
    original: solidGold530,
    teams: "100 Teams × 4", description: "Legendary weapons only (Athena/Playlists/SolidGold tables, 5.30's)." },
  { id: "solidGoldSeason5Solo", name: "Solid Gold (Season 5, Solo)", playlistId: 26, playlistName: "Playlist_SolidGold_Solo", eventFlag: null, builds: [build530, build530], seasons: [5],
    teams: "100 Teams × 1", description: "Legendary weapons only, no down state (Athena/Playlists/SolidGold tables, 5.30's)." },
  { id: "solidGoldSeason5Duos", name: "Solid Gold (Season 5, Duos)", playlistId: 34, playlistName: "Playlist_SolidGold_Duos", eventFlag: null, builds: [build530, build530], seasons: [5],
    teams: "100 Teams × 2", description: "Legendary weapons only (Athena/Playlists/SolidGold tables, 5.30's)." },
  { id: "fiftyFiftySolidGold", name: "50v50 Solid Gold", playlistId: 1993, playlistName: "Playlist_50v50SAU", eventFlag: null, builds: [build530, build541], seasons: [5],
    original: solidGold530,
    teams: "2 Teams × 50", description: "50v50 with legendary weapons and items only (Athena/Playlists/50v50/50v50SAU tables, 5.30's)." },
  // 5.40's Getaway (Update v5.40's new mode) and Close Encounters (Update v5.41's; above), 5.41's too.
  { id: "getaway", name: "The Getaway (Squads)", playlistId: 142, playlistName: "Playlist_Bling_Squads", eventFlag: null, builds: [build540, build541], seasons: [5],
    advertise: "New", defaultOn: true,
    original: getawaySquads,
    teams: "100 Teams × 4", description: "Find a Jewel in a supply drop safe and escape in one of the floating getaway vans; the first four squads to escape win (Playlist_Bling_Squads, 5.40's)." },
  { id: "getawayDuos", name: "The Getaway (Duos)", playlistId: 141, playlistName: "Playlist_Bling_Duos", eventFlag: null, builds: [build540, build541], seasons: [5],
    advertise: "New", defaultOn: true,
    original: getawayDuos,
    teams: "100 Teams × 2", description: "Find a Jewel in a supply drop safe and escape in one of the floating getaway vans; the first four duos to escape win (Playlist_Bling_Duos, 5.40's)." },
  { id: "getawaySolo", name: "The Getaway (Solo)", playlistId: 140, playlistName: "Playlist_Bling_Solo", eventFlag: null, builds: [build540, build541], seasons: [5],
    advertise: "New",
    teams: "100 Teams × 1", description: "Find a Jewel in a supply drop safe and escape in one of the floating getaway vans; the first four players to escape win (Playlist_Bling_Solo, 5.40's)." },
  { id: "closeEncountersSeason5", name: "Close Encounters (Season 5, Squads)", playlistId: 46, playlistName: "Playlist_Close_Squad", eventFlag: null, builds: [build540, build541], seasons: [5],
    original: update541Window,
    teams: "100 Teams × 4", description: "Shotguns and jetpacks only, close quarters (Athena/Playlists/Shotguns tables; Update v5.41's)." },
  { id: "closeEncountersSeason5Solo", name: "Close Encounters (Season 5, Solo)", playlistId: 44, playlistName: "Playlist_Close_Solo", eventFlag: null, builds: [build540, build541], seasons: [5],
    teams: "100 Teams × 1", description: "Shotguns and jetpacks only, close quarters (Athena/Playlists/Shotguns tables; Update v5.41's)." },
  { id: "closeEncountersSeason5Duos", name: "Close Encounters (Season 5, Duos)", playlistId: 45, playlistName: "Playlist_Close_Duos", eventFlag: null, builds: [build540, build541], seasons: [5],
    teams: "100 Teams × 2", description: "Shotguns and jetpacks only, close quarters (Athena/Playlists/Shotguns tables; Update v5.41's)." },
  // 5.41's Soaring Solos (Update v5.41's new mode; above).
  { id: "soaringSolos", name: "Soaring Solos", playlistId: 185, playlistName: "Playlist_Soaring_Solo", eventFlag: null, builds: [build541, build541], seasons: [5],
    advertise: "New", defaultOn: true,
    original: update541Window,
    teams: "100 Teams × 1", description: "Classic Battle Royale with glider redeploy: press Jump when falling from a height (Playlist_Soaring_Solo, 5.41's)." },
  { id: "soaringDuos", name: "Soaring Duos", playlistId: 186, playlistName: "Playlist_Soaring_Duos", eventFlag: null, builds: [build541, build541], seasons: [5],
    advertise: "New",
    teams: "100 Teams × 2", description: "Classic Battle Royale with glider redeploy: press Jump when falling from a height (Playlist_Soaring_Duos, 5.41's)." },
  { id: "soaringSquads", name: "Soaring Squads", playlistId: 187, playlistName: "Playlist_Soaring_Squads", eventFlag: null, builds: [build541, build541], seasons: [5],
    advertise: "New",
    teams: "100 Teams × 4", description: "Classic Battle Royale with glider redeploy: press Jump when falling from a height (Playlist_Soaring_Squads, 5.41's)." },
  // 6.00's Playlist_50v50 (above), a new revision: glider redeploy ("Press jump to redeploy your glider when falling from large
  // heights"), so an LTM of its own, as 5.0's was. On by default: 6.00's shipped DefaultGame.ini enables it in the lobby.
  // 6.01's and 6.02's are the same asset, enabled the same way; 6.10's (above) is listed as a default playlist.
  { id: "fiftyFiftySeason6", name: "50v50 (Season 6)", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build6000, build631], seasons: [6], defaultOn: true,
    teams: "2 Teams × 50", description: "Two teams of fifty, a bus each, extra loot, and glider redeploy when falling from a height (Playlist_50v50, 6.00's)." },
  // 6.01's Playlist_Disco (above), Update v6.02's Disco Domination, in 6.01's paks already: by its switch, listed as New.
  { id: "discoDomination", name: "Disco Domination", playlistId: 202, playlistName: "Playlist_Disco", eventFlag: null, builds: [build6010, build601], seasons: [6],
    advertise: "New",
    teams: "2 Teams × 50", description: "Two teams of fifty capture dance floors by emoting on them; respawns until the last circle, glider redeploy, 50v50's loot (Playlist_Disco, in 6.01's paks; Update v6.02's mode)." },
  // 6.02's Disco Domination (above), Update v6.02's new mode: the same playlist, on by default there and listed as New,
  // so an LTM of its own beside 6.01's, which stays by its switch. Its 32 a side playlist, High Explosives and Steady
  // Storm by their switches (with Original dates, the 32 a side one by 6.22's and 6.30's, High Explosives by 6.31's:
  // #367). 6.10 keeps the mode (Update v6.10's "What's New?"), the 32 a side one and High Explosives;
  // Steady Storm's playlists are gone from its paks.
  { id: "discoDomination602", name: "Disco Domination (6.02 – 6.21)", playlistId: 202, playlistName: "Playlist_Disco", eventFlag: null, builds: [build6020, build621], seasons: [6],
    advertise: "New", defaultOn: true,
    original: discoDominationWindow,
    teams: "2 Teams × 50", description: "Two teams of fifty capture dance floors by emoting on them; respawns until the last circle, glider redeploy, 50v50's loot (Playlist_Disco, Update v6.02's mode; 6.10: fewer bandages, no Common weapons)." },
  { id: "discoDomination32", name: "Disco Domination (32 v 32)", playlistId: 217, playlistName: "Playlist_Disco_32", eventFlag: null, builds: [build6020, build740], seasons: [6, 7],
    advertise: "New", original: discoDomination32Window,
    teams: "2 Teams × 32", description: "Disco Domination with two teams of thirty-two, for 24 to 64 players (Playlist_Disco_32, 6.02's)." },
  { id: "highExplosivesSeason6Solo", name: "High Explosives (Season 6, Solo)", playlistId: 23, playlistName: "Playlist_HighExplosives_Solo", eventFlag: null, builds: [build6020, build631], seasons: [6],
    teams: "100 Teams × 1", description: "Explosive weapons everywhere! (Playlist_HighExplosives_Solo on the Fly Explosives tables, 6.02's).",
    original: highExplosivesSeason6Window },
  { id: "highExplosivesSeason6Squads", name: "High Explosives (Season 6, Squads)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build6020, build631], seasons: [6],
    teams: "100 Teams × 4", description: "Explosive weapons everywhere! (Athena/Playlists/HighExplosives tables, 6.02's).",
    original: highExplosivesSeason6Window },
  { id: "steadyStormSeason6Solo", name: "Steady Storm (Season 6, Solo)", playlistId: 160, playlistName: "Playlist_Steady_Solo", eventFlag: null, builds: [build6020, build602], seasons: [6],
    teams: "100 Teams × 1", description: "One storm that never stops closing in, no safe zones (Athena/Playlists/SteadyStorm game data, 6.02's)." },
  { id: "steadyStormSeason6Duos", name: "Steady Storm (Season 6, Duos)", playlistId: 161, playlistName: "Playlist_Steady_Duos", eventFlag: null, builds: [build6020, build602], seasons: [6],
    teams: "100 Teams × 2", description: "One storm that never stops closing in, no safe zones (Athena/Playlists/SteadyStorm game data, 6.02's)." },
  { id: "steadyStormSeason6Squads", name: "Steady Storm (Season 6, Squads)", playlistId: 162, playlistName: "Playlist_Steady_Squads", eventFlag: null, builds: [build6020, build602], seasons: [6],
    teams: "100 Teams × 4", description: "One storm that never stops closing in, no safe zones (Athena/Playlists/SteadyStorm game data, 6.02's)." },
  // 6.10's (above): two more Disco Dominations, Blitz! v2 and the default modes with glider redeploy, by their switches.
  { id: "discoDomination40", name: "Disco Domination (40 v 40)", playlistId: 218, playlistName: "Playlist_Disco_40", eventFlag: null, builds: [build6100, build621], seasons: [6],
    advertise: "New",
    teams: "2 Teams × 40", description: "Disco Domination with two teams of forty, for 24 to 80 players (Playlist_Disco_40, 6.10's)." },
  { id: "discoDominationAlt", name: "Disco Domination (Alt)", playlistId: 230, playlistName: "Playlist_Disco_Alt", eventFlag: null, builds: [build6100, build621], seasons: [6],
    advertise: "New",
    teams: "2 Teams × 50", description: "Disco Domination on its other modifier, DiscoGameModifierNoA (Playlist_Disco_Alt, 6.10's)." },
  { id: "blitzSeason6Solo", name: "Blitz! v2 (Season 6, Solo)", playlistId: 36, playlistName: "Playlist_Blitz_Solo", eventFlag: null, builds: [build6100, build622], seasons: [6],
    teams: "100 Teams × 1", description: "The storm closes in from the start, shorter waits between circles, extra loot and resources: matches of 15 minutes or less (Athena/Playlists/Blitz tables, 6.10's).",
    original: blitzSeason6Window },
  { id: "blitzSeason6Duos", name: "Blitz! v2 (Season 6, Duos)", playlistId: 37, playlistName: "Playlist_Blitz_Duos", eventFlag: null, builds: [build6100, build622], seasons: [6],
    teams: "100 Teams × 2", description: "The storm closes in from the start, shorter waits between circles, extra loot and resources: matches of 15 minutes or less (Athena/Playlists/Blitz tables, 6.10's).",
    original: blitzSeason6Window },
  { id: "blitzSeason6Squads", name: "Blitz! v2 (Season 6, Squads)", playlistId: 19, playlistName: "Playlist_Blitz_Squad", eventFlag: null, builds: [build6100, build622], seasons: [6],
    teams: "100 Teams × 4", description: "The storm closes in from the start, shorter waits between circles, extra loot and resources: matches of 15 minutes or less (Athena/Playlists/Blitz tables, 6.10's).",
    original: blitzSeason6Window },
  { id: "gliderRedeploySolo", name: "Solo with glider redeploy", playlistId: 223, playlistName: "Playlist_GRD_Solo", eventFlag: null, builds: [build6100, build610], seasons: [6],
    teams: "100 Teams × 1", description: "Solo with glider redeploy: press Jump when falling from a height (Playlist_GRD_Solo, 6.10's)." },
  { id: "gliderRedeployDuos", name: "Duos with glider redeploy", playlistId: 224, playlistName: "Playlist_GRD_Duos", eventFlag: null, builds: [build6100, build610], seasons: [6],
    teams: "100 Teams × 2", description: "Duos with glider redeploy: press Jump when falling from a height (Playlist_GRD_Duos, 6.10's)." },
  { id: "gliderRedeploySquads", name: "Squads with glider redeploy", playlistId: 225, playlistName: "Playlist_GRD_Squads", eventFlag: null, builds: [build6100, build610], seasons: [6],
    teams: "100 Teams × 4", description: "Squads with glider redeploy: press Jump when falling from a height (Playlist_GRD_Squads, 6.10's)." },
  // 6.10's Showdown playlists (above), the in-game tournaments' (tournaments/store.js): no lobby mode and no switch. The
  // lobby lists each as shipped, disabled, and a ticket for one is taken while a tournament event of it runs.
  { id: "showdownSolo", name: "Tournament (Solo)", playlistId: 58071, playlistName: "Playlist_Showdown_Solo", eventFlag: null, builds: [build6100, build740], seasons: [6, 7], tournament: true,
    teams: "100 Teams × 1", description: "The in-game tournaments' Solo playlist: points for placements and eliminations, shown in the match (Playlist_Showdown_Solo, 6.10's)." },
  { id: "showdownDuos", name: "Tournament (Duos)", playlistId: 58072, playlistName: "Playlist_Showdown_Duos", eventFlag: null, builds: [build6100, build740], seasons: [6, 7], tournament: true,
    teams: "100 Teams × 2", description: "The in-game tournaments' Duos playlist, for full duos (Playlist_Showdown_Duos, 6.10's)." },
  { id: "showdownSquads", name: "Tournament (Squads)", playlistId: 58073, playlistName: "Playlist_Showdown_Squads", eventFlag: null, builds: [build6100, build740], seasons: [6, 7], tournament: true,
    teams: "100 Teams × 4", description: "The in-game tournaments' Squads playlist, for full squads (Playlist_Showdown_Squads, 6.10's)." },
  // 6.20's (above): Fortnitemares, on by default by its Original dates, and two more Disco Dominations by their switches.
  { id: "fortnitemares2018Solo", name: "Fortnitemares (Solo)", playlistId: 47, playlistName: "Playlist_Deimos_Solo", eventFlag: null, builds: [build620, build621], seasons: [6],
    advertise: "New", defaultOn: true, original: fortnitemaresWindow, untilButterfly: true, replaces: "Playlist_DefaultSolo",
    teams: "100 Teams × 1", description: "Battle Royale with the Cube Monsters: Cube Fragments spawn Fiends and Brutes that drop loot and give shield (Playlist_Deimos_Solo, 6.20's)." },
  { id: "fortnitemares2018Duos", name: "Fortnitemares (Duos)", playlistId: 48, playlistName: "Playlist_Deimos_Duo", eventFlag: null, builds: [build620, build621], seasons: [6],
    advertise: "New", defaultOn: true, original: fortnitemaresTeamsWindow, untilButterfly: true, replaces: "Playlist_DefaultDuo",
    teams: "100 Teams × 2", description: "Battle Royale with the Cube Monsters, in duos (Playlist_Deimos_Duo, 6.20's)." },
  { id: "fortnitemares2018Squads", name: "Fortnitemares (Squads)", playlistId: 49, playlistName: "Playlist_Deimos_Squad", eventFlag: null, builds: [build620, build621], seasons: [6],
    advertise: "New", defaultOn: true, original: fortnitemaresTeamsWindow, untilButterfly: true, replaces: "Playlist_DefaultSquad",
    teams: "100 Teams × 4", description: "Battle Royale with the Cube Monsters, in squads (Playlist_Deimos_Squad, 6.20's)." },
  { id: "discoDomination40Alt", name: "Disco Domination (40 v 40, Alt)", playlistId: 231, playlistName: "Playlist_Disco_40_Alt", eventFlag: null, builds: [build620, build621], seasons: [6],
    teams: "2 Teams × 40", description: "Disco Domination with two teams of forty on DiscoGameModifierNoA (Playlist_Disco_40_Alt, 6.20's)." },
  { id: "discoDomination32Alt", name: "Disco Domination (32 v 32, Alt)", playlistId: 232, playlistName: "Playlist_Disco_32_Alt", eventFlag: null, builds: [build620, build621], seasons: [6],
    teams: "2 Teams × 32", description: "Disco Domination with two teams of thirty-two on DiscoGameModifierNoA (Playlist_Disco_32_Alt, 6.20's)." },
  // 6.20's Fortnitemares tournament playlists (above): in-game tournaments' as the Showdown ones, no lobby mode.
  { id: "fortnitemaresShowSolo", name: "Fortnitemares Tournament (Solo)", playlistId: 59071, playlistName: "Playlist_Deimos_SoloShow", eventFlag: null, builds: [build620, build621], seasons: [6], tournament: true,
    teams: "100 Teams × 1", description: "The in-game tournaments' Fortnitemares Solo playlist, with the Cube Monsters (Playlist_Deimos_SoloShow, 6.20's)." },
  { id: "fortnitemaresShowDuos", name: "Fortnitemares Tournament (Duos)", playlistId: 59072, playlistName: "Playlist_Deimos_DuoShow", eventFlag: null, builds: [build620, build621], seasons: [6], tournament: true,
    teams: "100 Teams × 2", description: "The in-game tournaments' Fortnitemares Duos playlist, for full duos (Playlist_Deimos_DuoShow, 6.20's)." },
  { id: "fortnitemaresShowSquads", name: "Fortnitemares Tournament (Squads)", playlistId: 59073, playlistName: "Playlist_Deimos_SquadShow", eventFlag: null, builds: [build620, build621], seasons: [6], tournament: true,
    teams: "100 Teams × 4", description: "The in-game tournaments' Fortnitemares Squads playlist, for full squads (Playlist_Deimos_SquadShow, 6.20's)." },
  // 6.22's Team Terror (above): on by default, listed as New, by its Original dates when those are on (6.22's alone: on
  // 6.30, whose paks keep it, by its switch, which is on unless the admin turns it off).
  { id: "teamTerror", name: "Team Terror", playlistId: 450, playlistName: "Playlist_Deimos_50", eventFlag: null, builds: [build622, build630], seasons: [6],
    advertise: "New", defaultOn: true, original: teamTerrorWindow,
    teams: "2 Teams × 32", description: "Two teams of thirty-two with the Cube Monsters: monster spawners across the map and at each new storm circle, gold monsters, Legendary drops, more loot and ammo, glider redeploy (Playlist_Deimos_50v50, 6.22's)." },
  // 6.30's (above): Food Fight and Wild West on by default, listed as New, by their Original dates when those are on; the
  // 12 a side Food Fight and 6.20's Disco Domination (32 v 32, Alt), back in 6.30's paks, by their switches; the Scavenger
  // Pop-Up Cup's tournament playlists.
  { id: "foodFight", name: "Food Fight", playlistId: 204, playlistName: "Playlist_Barrier", eventFlag: null, builds: [build630, build630], seasons: [6],
    advertise: "New", defaultOn: true, original: foodFightWindow,
    teams: "2 Teams × 24", description: "Durrr Burger against Pizza Pit: two teams build forts around their mascot while a barrier splits the map, then destroy the other team's mascot to win; respawns, no explosives (Playlist_Barrier, 6.30's)." },
  { id: "foodFight12", name: "Food Fight (12 v 12)", playlistId: 206, playlistName: "Playlist_Barrier_12", eventFlag: null, builds: [build630, build630], seasons: [6],
    advertise: "New",
    teams: "2 Teams × 12", description: "Food Fight with two teams of twelve, for 18 to 24 players (Playlist_Barrier_12, 6.30's)." },
  { id: "wildWestSolo", name: "Wild West (Solo)", playlistId: 900, playlistName: "Playlist_WW_Solo", eventFlag: null, builds: [build630, build630], seasons: [6],
    advertise: "New", defaultOn: true, original: wildWestWindow,
    teams: "100 Teams × 1", description: "Battle Royale with frontier weapons only: Hunting Rifles, Pump and Double Barrel Shotguns, Six Shooters and Dynamite (Playlist_WW_Solo, 6.30's)." },
  { id: "wildWestDuos", name: "Wild West (Duos)", playlistId: 901, playlistName: "Playlist_WW_Duos", eventFlag: null, builds: [build630, build630], seasons: [6],
    advertise: "New", defaultOn: true, original: wildWestWindow,
    teams: "100 Teams × 2", description: "Wild West in duos (Playlist_WW_Duo, 6.30's)." },
  { id: "wildWestSquads", name: "Wild West (Squads)", playlistId: 902, playlistName: "Playlist_WW_Squads", eventFlag: null, builds: [build630, build630], seasons: [6],
    advertise: "New", defaultOn: true, original: wildWestWindow,
    teams: "100 Teams × 4", description: "Wild West in squads (Playlist_WW_Squad, 6.30's)." },
  { id: "discoDomination32Alt630", name: "Disco Domination (32 v 32, Alt; 6.30, 6.31)", playlistId: 232, playlistName: "Playlist_Disco_32_Alt", eventFlag: null, builds: [build630, build700], seasons: [6, 7],
    teams: "2 Teams × 32", description: "6.20's Disco Domination with two teams of thirty-two on DiscoGameModifierNoA, back in 6.30's paks and kept in 6.31's (Playlist_Disco_32_Alt)." },
  { id: "scavengerSolo", name: "Pop-Up Cup (Solo)", playlistId: 58074, playlistName: "Playlist_ShowdownAlt_Solo", eventFlag: null, builds: [build630, build740], seasons: [6, 7], tournament: true,
    teams: "100 Teams × 1", description: "The in-game tournaments' Solo playlist of the Pop-Up Cups: 6.30's Scavenger, 6.31's Alchemist (Playlist_ShowdownAlt_Solo)." },
  { id: "scavengerDuos", name: "Pop-Up Cup (Duos)", playlistId: 58075, playlistName: "Playlist_ShowdownAlt_Duos", eventFlag: null, builds: [build630, build740], seasons: [6, 7], tournament: true,
    teams: "100 Teams × 2", description: "The in-game tournaments' Duos playlist of the Pop-Up Cups (6.30's Scavenger, 6.31's Alchemist), for full duos (Playlist_ShowdownAlt_Duos)." },
  { id: "scavengerSquads", name: "Pop-Up Cup (Squads)", playlistId: 58076, playlistName: "Playlist_ShowdownAlt_Squads", eventFlag: null, builds: [build630, build740], seasons: [6, 7], tournament: true,
    teams: "100 Teams × 4", description: "The in-game tournaments' Squads playlist of the Pop-Up Cups (6.30's Scavenger, 6.31's Alchemist), for full squads (Playlist_ShowdownAlt_Squads)." },
  // 6.31's (above): Team Rumble on by default, listed as New, by its Original dates when those are on.
  { id: "teamRumble", name: "Team Rumble", playlistId: 280, playlistName: "Playlist_Respawn_24", eventFlag: null, builds: [build631, build740], seasons: [6, 7],
    advertise: "New", defaultOn: true, original: [...teamRumbleWindow, ...fourteenDays("2018-12-25", "2018-12-27"), ...fourteenDays710(7, 2)],
    teams: "2 Teams × 20", description: "Two teams of twenty, a bus each: respawn after 5 seconds with your inventory, eliminated players drop ammo and materials, Uncommon weapons or better; the first team to 100 eliminations wins (Playlist_Respawn_24, 6.31's)." },
  // 7.00's (CL-4629139; above): 50v50, Playground (above), Team Rumble (above) and Update v7.01's Close Encounters on by
  // default, the others by their switches, each by its Original dates when those are on.
  { id: "fiftyFiftySeason7", name: "50v50 (Season 7)", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build700, build740], seasons: [7], defaultOn: true,
    teams: "2 Teams × 50", description: "Two teams of fifty, a bus each, extra loot, and glider redeploy when falling from a height (Playlist_50v50, 7.00's)." },
  { id: "closeEncountersSeason7Squads", name: "Close Encounters (Season 7, Squads)", playlistId: 46, playlistName: "Playlist_Close_Squad", eventFlag: null, builds: [build700, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: [...closeEncountersSeason7SquadsWindow, ...fourteenDays710(6)],
    teams: "100 Teams × 4", description: "Shotguns only, with jetpacks and Heavy Shotguns in chests and supply drops and a faster storm late in the match (Playlist_Close_Squad, 7.00's; Update v7.01's mode)." },
  { id: "closeEncountersSeason7Solo", name: "Close Encounters (Season 7, Solo)", playlistId: 44, playlistName: "Playlist_Close_Solo", eventFlag: null, builds: [build700, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: closeEncountersSeason7Window,
    teams: "100 Teams × 1", description: "Shotguns and jetpacks only, close quarters (Playlist_Close_Solo, 7.00's; Update v7.01's mode)." },
  { id: "closeEncountersSeason7Duos", name: "Close Encounters (Season 7, Duos)", playlistId: 45, playlistName: "Playlist_Close_Duos", eventFlag: null, builds: [build700, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: closeEncountersSeason7Window,
    teams: "100 Teams × 2", description: "Shotguns and jetpacks only, close quarters (Playlist_Close_Duos, 7.00's; Update v7.01's mode)." },
  { id: "highExplosivesSeason7Solo", name: "High Explosives (Season 7, Solo)", playlistId: 23, playlistName: "Playlist_HighExplosives_Solo", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 1", description: "Explosive weapons only (Playlist_HighExplosives_Solo, 7.00's)." },
  { id: "highExplosivesSeason7Squads", name: "High Explosives (Season 7, Squads)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build700, build700], seasons: [7],
    original: fourteenDays("2018-12-31", "2019-01-01"),
    teams: "100 Teams × 4", description: "Explosive weapons only: the 14 Days of Fortnite's day 13 (Playlist_HighExplosives_Squads, 7.00's)." },
  { id: "unvaultedSquads", name: "Unvaulted (Squads)", playlistId: 216, playlistName: "Playlist_Classic_Squads", eventFlag: null, builds: [build700, build700], seasons: [7],
    original: fourteenDays("2018-12-19", "2018-12-20"),
    teams: "100 Teams × 4", description: "Battle Royale with vaulted weapons back in the loot: the 14 Days of Fortnite's day 1 (Playlist_Classic_Squads, \"Classic Squads\", 7.00's)." },
  { id: "unvaultedSolo", name: "Unvaulted (Solo)", playlistId: 214, playlistName: "Playlist_Classic_Solo", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 1", description: "Battle Royale with vaulted weapons back in the loot (Playlist_Classic_Solo, \"Classic Solos\", 7.00's)." },
  { id: "unvaultedDuos", name: "Unvaulted (Duos)", playlistId: 215, playlistName: "Playlist_Classic_Duos", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 2", description: "Battle Royale with vaulted weapons back in the loot (Playlist_Classic_Duos, \"Classic Duos\", 7.00's)." },
  { id: "siphonSolo", name: "Siphon (Solo)", playlistId: 265, playlistName: "Playlist_Vamp_Solo", eventFlag: null, builds: [build700, build700], seasons: [7],
    original: fourteenDays("2018-12-20", "2018-12-21"),
    teams: "100 Teams × 1", description: "Eliminations restore health and shield: the 14 Days of Fortnite's day 2 (Playlist_Vamp_Solo, \"Vamp\", 7.00's)." },
  { id: "siphonDuos", name: "Siphon (Duos)", playlistId: 266, playlistName: "Playlist_Vamp_Duo", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 2", description: "Eliminations restore health and shield (Playlist_Vamp_Duo, \"Vamp\", 7.00's)." },
  { id: "siphonSquads", name: "Siphon (Squads)", playlistId: 267, playlistName: "Playlist_Vamp_Squad", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 4", description: "Eliminations restore health and shield (Playlist_Vamp_Squad, \"Vamp\", 7.00's)." },
  { id: "sniperShootoutSeason7Duos", name: "Sniper Shootout (Season 7, Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build700, build700], seasons: [7],
    original: fourteenDays("2018-12-23", "2018-12-24"),
    teams: "100 Teams × 2", description: "Sniper rifles and revolvers only: the 14 Days of Fortnite's day 5 (Playlist_Snipers_Duos, 7.00's)." },
  { id: "sniperShootoutSeason7Solo", name: "Sniper Shootout (Season 7, Solo)", playlistId: 39, playlistName: "Playlist_Snipers_Solo", eventFlag: null, builds: [build700, build710], seasons: [7],
    teams: "100 Teams × 1", description: "Sniper rifles and revolvers only (Playlist_Snipers_Solo, 7.00's)." },
  { id: "sniperShootoutSeason7Squads", name: "Sniper Shootout (Season 7, Squads)", playlistId: 41, playlistName: "Playlist_Snipers", eventFlag: null, builds: [build700, build710], seasons: [7],
    teams: "100 Teams × 4", description: "Sniper rifles and revolvers only (Playlist_Snipers, 7.00's)." },
  { id: "soaringSeason7Solo", name: "Soaring Solos (Season 7)", playlistId: 185, playlistName: "Playlist_Soaring_Solo", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 1", description: "Classic Battle Royale with glider redeploy (Playlist_Soaring_Solo, back in 7.00's paks)." },
  { id: "soaringSeason7Duos", name: "Soaring Duos (Season 7)", playlistId: 186, playlistName: "Playlist_Soaring_Duos", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 2", description: "Classic Battle Royale with glider redeploy (Playlist_Soaring_Duos, back in 7.00's paks)." },
  { id: "soaringSeason7Squads", name: "Soaring Squads (Season 7)", playlistId: 187, playlistName: "Playlist_Soaring_Squads", eventFlag: null, builds: [build700, build740], seasons: [7],
    teams: "100 Teams × 4", description: "Classic Battle Royale with glider redeploy (Playlist_Soaring_Squads, back in 7.00's paks)." },
  // 7.10's (CL-4667333; above): the 14 Days of Fortnite's modes, on by default, each by its day when Original dates is on
  // (Team Rumble and Close Encounters (Squads) are 7.00's entries above, with their 7.10 days).
  { id: "teamsOf33", name: "Teams of 33", playlistId: 151, playlistName: "Playlist_33", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(1, 2),
    teams: "3 Teams × 33", description: "Three teams of thirty-three, a bus each, extra loot and resources and a more lethal storm: the 14 Days of Fortnite's days 1 and 2 (Playlist_33, 7.10's)." },
  { id: "unvaultedSquads710", name: "Unvaulted (Squads; 7.10)", playlistId: 216, playlistName: "Playlist_Classic_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(1),
    teams: "100 Teams × 4", description: "Only the weapons and items of the game's first two seasons: the 14 Days of Fortnite's day 1 (Playlist_Classic_Squads, 7.10's)." },
  { id: "siphonSolo710", name: "Siphon (Solo; 7.10)", playlistId: 265, playlistName: "Playlist_Vamp_Solo", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(2),
    teams: "100 Teams × 1", description: "Eliminations restore health and shield: the 14 Days of Fortnite's day 2 (Playlist_Vamp_Solo, 7.10's)." },
  { id: "teamTerror710", name: "Team Terror (7.10)", playlistId: 450, playlistName: "Playlist_Deimos_50", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(3, 2),
    teams: "2 Teams × 32", description: "Two teams of thirty-two with Cube Monsters joining the fight: the 14 Days of Fortnite's days 3 and 4 (Playlist_Deimos_50, back in 7.10's paks)." },
  { id: "barebonesSquads", name: "Barebones (Squads)", playlistId: 242, playlistName: "Playlist_Hard_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(3),
    teams: "100 Teams × 4", description: "The map, compass, storm timer and much of the HUD turned off: the 14 Days of Fortnite's day 3 (Playlist_Hard_Squads, 7.10's)." },
  { id: "slideSolo", name: "Slide (Solo)", playlistId: 160, playlistName: "Playlist_Slide_Solo", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(4),
    teams: "100 Teams × 1", description: "Ice blocks on everyone's feet and an infinite-ammo Grappler each: the 14 Days of Fortnite's day 4 (Playlist_Slide_Solo, 7.10's)." },
  { id: "holidayDisco", name: "Disco Domination (Holiday; 7.10)", playlistId: 232, playlistName: "Playlist_Disco_32_Alt", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(5, 2),
    teams: "2 Teams × 32", description: "Disco Domination, two teams of thirty-two, with holiday tracks: the 14 Days of Fortnite's days 5 and 6 (Playlist_Disco_32_Alt, 7.10's)." },
  { id: "sniperShootoutDuos710", name: "Sniper Shootout (Duos; 7.10)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(5),
    teams: "100 Teams × 2", description: "Sniper rifles and revolvers only: the 14 Days of Fortnite's day 5 (Playlist_Snipers_Duos, 7.10's)." },
  { id: "solidGoldSquads710", name: "Solid Gold (Squads; 7.10)", playlistId: 27, playlistName: "Playlist_SolidGold_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(7),
    teams: "100 Teams × 4", description: "Legendary weapons only: the 14 Days of Fortnite's day 7 (Playlist_SolidGold_Squads, back in 7.10's paks)." },
  { id: "scoreRoyaleDuos710", name: "Score Royale (Duos; 7.10)", playlistId: 102, playlistName: "Playlist_Score_Duos", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(8),
    teams: "100 Teams × 2", description: "Points for coins, loot containers, foraged items and eliminations; the first to the Winning Score wins: the 14 Days of Fortnite's day 8 (Playlist_Score_Duos, back in 7.10's paks)." },
  { id: "foodFight16", name: "Food Fight (16 v 16)", playlistId: 207, playlistName: "Playlist_Barrier_16", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(9, 2),
    teams: "2 Teams × 16", description: "Durrburger against Pete's Pizza, a barrier down the middle: build a fort round your mascot, then destroy theirs once it lowers: the 14 Days of Fortnite's days 9 and 10 (Playlist_Barrier_16, 7.10's)." },
  { id: "groundGameSquads", name: "Ground Game (Squads)", playlistId: 112, playlistName: "Playlist_Ground_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(9),
    teams: "100 Teams × 4", description: "Fewer building materials and less ammo can be carried: the 14 Days of Fortnite's day 9 (Playlist_Ground_Squads, 7.10's)." },
  { id: "sneakySilencersSolo710", name: "Sneaky Silencers (Solo; 7.10)", playlistId: 260, playlistName: "Playlist_Sneaky_Solo", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(10),
    teams: "100 Teams × 1", description: "Suppressed weapons and stealth (\"Shhhhh be very very quiet!\"): the 14 Days of Fortnite's day 10 (Playlist_Sneaky_Solo, 7.10's)." },
  { id: "closeEncounters50s", name: "Close Encounters 50's", playlistId: 4750, playlistName: "Playlist_Close_50", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(11, 2),
    teams: "2 Teams × 50", description: "Two teams of fifty with Shotguns and Jetpacks only: the 14 Days of Fortnite's days 11 and 12 (Playlist_Close_50, 7.10's)." },
  { id: "wildWestSquads710", name: "Wild West (Squads; 7.10)", playlistId: 902, playlistName: "Playlist_WW_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(11),
    teams: "100 Teams × 4", description: "Shotguns, Six Shooters, Hunting Rifles and Dynamite: the 14 Days of Fortnite's day 11 (Playlist_WW_Squads, back in 7.10's paks)." },
  { id: "steadyStormSolo710", name: "Steady Storm (Solo; 7.10)", playlistId: 160, playlistName: "Playlist_Steady_Solo", resultsByName: true, eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(12),
    teams: "100 Teams × 1", description: "The storm never stops closing in: the 14 Days of Fortnite's day 12 (Playlist_Steady_Solo, back in 7.10's paks)." },
  { id: "highExplosives50s", name: "High Explosives 50's", playlistId: 203, playlistName: "Playlist_50v50HE", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(13, 2),
    teams: "2 Teams × 50", description: "Two teams of fifty with explosive weapons only, extra loot and a shorter match: the 14 Days of Fortnite's days 13 and 14 (Playlist_50v50HE, 7.10's)." },
  { id: "highExplosivesSquads710", name: "High Explosives (Squads; 7.10)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    defaultOn: true, original: fourteenDays710(13),
    teams: "100 Teams × 4", description: "Explosive weapons only: the 14 Days of Fortnite's day 13 (Playlist_HighExplosives_Squads, 7.10's)." },
  { id: "oneShotSquads", name: "One Shot (Squads)", playlistId: 252, playlistName: "Playlist_Low_Squads", eventFlag: null, builds: [build710, build710], seasons: [7],
    advertise: "New", defaultOn: true, original: fourteenDays710(14),
    teams: "100 Teams × 4", description: "Low gravity, 50 health, sniper rifles only and Bandages the only healing: the 14 Days of Fortnite's day 14 (Playlist_Low_Squads, 7.10's)." },
  // 7.20's (CL-4727874; above): One Shot, the Ice Storm's Solo, Duos and Squads (in place of the default ones while they are
  // on) and Content Update v7.20's Sniper Shootout, on by default, each by its Original dates when those are on; the Ice
  // Storm's tournament playlists. 7.30's paks are 7.20's plus six and 7.40's are 7.30's plus 21, so Playlist_Low_Squads stays
  // in both: One Shot runs on 7.30 and 7.40 too, by its switch (Core-Backend #397).
  { id: "oneShotSquads720", name: "One Shot (Squads; 7.20)", playlistId: 252, playlistName: "Playlist_Low_Squads", eventFlag: null, builds: [build720, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: oneShot720Window,
    teams: "100 Teams × 4", description: "Low gravity, 50 health, sniper rifles only and Bandages the only healing, the storm's waits much shorter: Update v7.20's limited time mode (Playlist_Low_Squads, kept by 7.30's and 7.40's paks)." },
  { id: "iceStormSolo", name: "Ice Storm (Solo)", playlistId: 282, playlistName: "Playlist_Deimos_Solo_Winter", eventFlag: null, builds: [build720, build720], seasons: [7],
    advertise: "New", defaultOn: true, original: iceStormWindow, fromIceStorm: true, replaces: "Playlist_DefaultSolo",
    teams: "100 Teams × 1", description: "Battle Royale with the Ice Legion, Ice Fiends and Brutes across the island after the Ice Storm (Playlist_Deimos_Solo_Winter, 7.20's)." },
  { id: "iceStormDuos", name: "Ice Storm (Duos)", playlistId: 283, playlistName: "Playlist_Deimos_Duo_Winter", eventFlag: null, builds: [build720, build720], seasons: [7],
    advertise: "New", defaultOn: true, original: iceStormWindow, fromIceStorm: true, replaces: "Playlist_DefaultDuo",
    teams: "100 Teams × 2", description: "Battle Royale with the Ice Legion, in duos (Playlist_Deimos_Duo_Winter, 7.20's)." },
  { id: "iceStormSquads", name: "Ice Storm (Squads)", playlistId: 284, playlistName: "Playlist_Deimos_Squad_Winter", eventFlag: null, builds: [build720, build720], seasons: [7],
    advertise: "New", defaultOn: true, original: iceStormWindow, fromIceStorm: true, replaces: "Playlist_DefaultSquad",
    teams: "100 Teams × 4", description: "Battle Royale with the Ice Legion, in squads (Playlist_Deimos_Squad_Winter, 7.20's)." },
  { id: "sniperShootoutSolo720", name: "Sniper Shootout (Solo; 7.20)", playlistId: 39, playlistName: "Playlist_Snipers_Solo", eventFlag: null, builds: [build720, build720], seasons: [7],
    defaultOn: true, original: sniperShootout720Window,
    teams: "100 Teams × 1", description: "Scoped weapons only, Suppressed Sniper Rifles added and Legendary Scoped Revolvers in supply drops: Content Update v7.20's limited time mode (Playlist_Snipers_Solo)." },
  { id: "sniperShootoutDuos720", name: "Sniper Shootout (Duos; 7.20)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build720, build720], seasons: [7],
    defaultOn: true, original: sniperShootout720Window,
    teams: "100 Teams × 2", description: "Scoped weapons only, no reviving Down But Not Out teammates: Content Update v7.20's limited time mode (Playlist_Snipers_Duos)." },
  { id: "sniperShootoutSquads720", name: "Sniper Shootout (Squads; 7.20)", playlistId: 41, playlistName: "Playlist_Snipers", eventFlag: null, builds: [build720, build720], seasons: [7],
    defaultOn: true, original: sniperShootout720Window,
    teams: "100 Teams × 4", description: "Scoped weapons only, no reviving Down But Not Out teammates: Content Update v7.20's limited time mode (Playlist_Snipers)." },
  { id: "iceStormShowSolo", name: "Ice Storm Tournament (Solo)", playlistId: 58288, playlistName: "Playlist_Deimos_Solo_WinterShow", eventFlag: null, builds: [build720, build720], seasons: [7], tournament: true,
    teams: "100 Teams × 1", description: "The in-game tournaments' Solo playlist with the Ice Legion (Playlist_Deimos_Solo_WinterShow, 7.20's)." },
  { id: "iceStormShowDuos", name: "Ice Storm Tournament (Duos)", playlistId: 58289, playlistName: "Playlist_Deimos_Duo_WinterShow", eventFlag: null, builds: [build720, build720], seasons: [7], tournament: true,
    teams: "100 Teams × 2", description: "The in-game tournaments' Duos playlist with the Ice Legion, for full duos (Playlist_Deimos_Duo_WinterShow, 7.20's)." },
  { id: "iceStormShowSquads", name: "Ice Storm Tournament (Squads)", playlistId: 58290, playlistName: "Playlist_Deimos_Squad_WinterShow", eventFlag: null, builds: [build720, build720], seasons: [7], tournament: true,
    teams: "100 Teams × 4", description: "The in-game tournaments' Squads playlist with the Ice Legion, for full squads (Playlist_Deimos_Squad_WinterShow, 7.20's)." },
  // 7.30's (CL-4834550; above): Party at Pleasant Park (Showtime's concert), NFL Rumble and Content Update v7.30's Wild West
  // Duos, on by default, each by its Original dates when those are on.
  { id: "partyAtPleasantPark", name: "Party at Pleasant Park", playlistId: 325, playlistName: "Playlist_Music_Highest", eventFlag: null, builds: [build730, build730], seasons: [7],
    advertise: "New", defaultOn: true, original: partyAtPleasantParkWindow,
    teams: "2 Teams × 50", description: "Drop in to Pleasant Park and enjoy the show, respawn on: the only mode that plays Showtime, Marshmello's concert, at its times (Playlist_Music_Highest, 7.30's)." },
  { id: "nflRumble", name: "NFL Rumble", playlistId: 285, playlistName: "Playlist_Omaha", eventFlag: null, builds: [build730, build730], seasons: [7],
    advertise: "New", defaultOn: true, original: nflRumbleWindow,
    teams: "2 Teams × 20", description: "Team Rumble for the Big Game: two teams of 20, the Los Angeles Rams and the New England Patriots, respawn until one reaches 100 eliminations (Playlist_Omaha, 7.30's)." },
  { id: "wildWestDuos730", name: "Wild West (Duos; 7.30)", playlistId: 901, playlistName: "Playlist_WW_Duos", eventFlag: null, builds: [build730, build730], seasons: [7],
    defaultOn: true, original: wildWestDuos730Window,
    teams: "100 Teams × 2", description: "Battle Royale with frontier weapons only, in duos: Content Update v7.30's limited time mode (Playlist_WW_Duos)." },
  // 7.40's (CL-5046157; above): Love Shot, Sword Fight, Catch! and Content Update v7.40's Driftin', on by default, each by its
  // Original dates when those are on; their other playlists by their switches.
  { id: "loveShotDuos", name: "Love Shot (Duos)", playlistId: 346, playlistName: "Playlist_Love_Duos", eventFlag: null, builds: [build740, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: loveShotWindow,
    teams: "100 Teams × 2", description: "Low gravity, 50 health, Cupid's Crossbow the only weapon and Bandages the only healing: Valentine's Day's limited time mode (Playlist_Love_Duos, 7.40's)." },
  { id: "loveShotSolo", name: "Love Shot (Solo)", playlistId: 345, playlistName: "Playlist_Love_Solo", eventFlag: null, builds: [build740, build740], seasons: [7],
    teams: "100 Teams × 1", description: "Low gravity, 50 health, Cupid's Crossbow the only weapon (Playlist_Love_Solo, 7.40's)." },
  { id: "loveShotSquads", name: "Love Shot (Squads)", playlistId: 347, playlistName: "Playlist_Love_Squads", eventFlag: null, builds: [build740, build740], seasons: [7],
    teams: "100 Teams × 4", description: "Low gravity, 50 health, Cupid's Crossbow the only weapon (Playlist_Love_Squads, 7.40's)." },
  { id: "swordFightSquads", name: "Sword Fight (Squads)", playlistId: 337, playlistName: "Playlist_Sword_Squads", eventFlag: null, builds: [build740, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: swordFightWindow,
    teams: "100 Teams × 4", description: "Epic or better weapons in chests, now and then an Infinity Blade, a faster storm (Playlist_Sword_Squads, 7.40's)." },
  { id: "swordFightSolo", name: "Sword Fight (Solo)", playlistId: 335, playlistName: "Playlist_Sword_Solo", eventFlag: null, builds: [build740, build740], seasons: [7],
    teams: "100 Teams × 1", description: "Epic or better weapons and the Infinity Blade in chests (Playlist_Sword_Solo, 7.40's)." },
  { id: "swordFightDuos", name: "Sword Fight (Duos)", playlistId: 336, playlistName: "Playlist_Sword_Duos", eventFlag: null, builds: [build740, build740], seasons: [7],
    teams: "100 Teams × 2", description: "Epic or better weapons and the Infinity Blade in chests (Playlist_Sword_Duos, 7.40's)." },
  { id: "catchSolo", name: "Catch! (Solo)", playlistId: 340, playlistName: "Playlist_Toss_Solo", eventFlag: null, builds: [build740, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: catchWindow,
    teams: "100 Teams × 1", description: "No guns: grenades and other throwables only, more supply drops, a faster storm: Content Update v7.40's limited time mode (Playlist_Toss_Solo)." },
  { id: "catchDuos", name: "Catch! (Duos)", playlistId: 341, playlistName: "Playlist_Toss_Duos", eventFlag: null, builds: [build740, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: catchWindow,
    teams: "100 Teams × 2", description: "No guns: grenades and other throwables only, in duos (Playlist_Toss_Duos, 7.40's)." },
  { id: "catchSquads", name: "Catch! (Squads)", playlistId: 342, playlistName: "Playlist_Toss_Squads", eventFlag: null, builds: [build740, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: catchWindow,
    teams: "100 Teams × 4", description: "No guns: grenades and other throwables only, in squads (Playlist_Toss_Squads, 7.40's)." },
  { id: "driftin", name: "Driftin'", playlistId: 326, playlistName: "Playlist_Hover_64", playlistTag: "Athena.Playlist.Hover.LargeTeam", eventFlag: null, builds: [build740, build740], seasons: [7],
    advertise: "New", defaultOn: true, original: driftinWindow,
    teams: "2 Teams × 32", description: "Two teams of 32: land by a Red Supply Drop, grab its Driftboard and weapons, no chests or ammo boxes, health and shields regenerate on the board: Content Update v7.40's limited time mode (Playlist_Hover_64)." },
  { id: "driftin40", name: "Driftin' (40 v 40)", playlistId: 320, playlistName: "Playlist_Hover", playlistTag: "Athena.Playlist.Hover.LargeTeam", eventFlag: null, builds: [build740, build740], seasons: [7],
    teams: "2 Teams × 40", description: "Driftin' with two teams of 40 (Playlist_Hover, 7.40's)." },
  { id: "driftin20s", name: "Driftin' 20's", playlistId: 348, playlistName: "Playlist_Hover_48", playlistTag: "Athena.Playlist.Hover.LargeTeam", eventFlag: null, builds: [build740, build740], seasons: [7],
    teams: "2 Teams × 24", description: "Driftin' with two teams of 24 (Playlist_Hover_48, 7.40's)." },
  // 8.00 (CL-5203069, Update v8.00, 28 February 2019), Season 8's first build. Its Athena/Playlists (every playlist asset of
  // its paks, all but the keyed pakchunk1000 and 1002; 1001's key is in the keychain) are 7.40's less Gun Game's Playlist_Gungame_Solo and _Reverse
  // (999, 1000) and Playlist_Playground16 (35): no mode is new in its paks. Its shipped DefaultGame.ini's lobby is the
  // default Solo, Duo and Squad, Playlist_50v50, Playlist_Playground (AdvertiseType Updated), Playlist_PlaygroundV2
  // (bDisplayAsNew) and Playlist_Creative_TDM_v1, so 50v50, Playground and Creative are on as 7.00's were and no other mode
  // is on by default. Update v8.00's notes name 50v50 and Close Encounters; the modes of Season 8's later updates aren't in
  // 8.00's paks: High Stakes 2019's Getaway (8.10's Playlist_Heist_*), Floor is Lava (8.20's Playlist_Lava_*), Air Royale
  // (8.40's Playlist_Goose_*) and Endgame (8.50). Buccaneer's Bounty (8.30) rotated six modes a day from 10 to 15 April;
  // five are 8.00's playlists (the Getaway's isn't), so they run on its replay each by its day, the Fortnite Wiki's
  // Buccaneer's Bounty list. Team Rumble is 8.30's other mode (its eliminations went from 100 to 150, the final circle
  // from 20000 to 12500); no source gives its Season 8 window (🟡 10 to 17 April, the event's days), and 8.00's lobby doesn't
  // ship it, so it is off by default. Close Encounters' launch window ends at 8.10 (🟡 no source gives it).
  { id: "fiftyFiftySeason8", name: "50v50 (Season 8)", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build800, build851], seasons: [8], defaultOn: true,
    original: season8Window,
    teams: "2 Teams × 50", description: "Two teams of fifty, a bus each, extra loot, and glider redeploy when falling from a height: 8.00's lobby ships it on (Playlist_50v50, 8.00's and 8.20's)." },
  { id: "closeEncountersSeason8Squads", name: "Close Encounters (Season 8, Squads)", playlistId: 46, playlistName: "Playlist_Close_Squad", eventFlag: null, builds: [build800, build851], seasons: [8],
    original: [{ builds: [build800, build851], start: "2019-02-28", end: "2019-03-12" },
      { builds: [build800, build851], start: "2019-04-12", end: "2019-04-13" }],
    teams: "100 Teams × 4", description: "Shotguns and jetpacks only, close quarters: Update v8.00's mode, and Buccaneer's Bounty's third day (Playlist_Close_Squad, 8.00's and 8.20's)." },
  { id: "teamRumbleSeason8", name: "Team Rumble (Season 8)", playlistId: 280, playlistName: "Playlist_Respawn_24", eventFlag: null, builds: [build800, build851], seasons: [8],
    original: [{ builds: [build800, build851], start: "2019-04-10", end: "2019-04-17" }],
    teams: "2 Teams × 20", description: "Two teams of twenty, a bus each: respawn after 5 seconds with your inventory, Uncommon weapons or better; 8.30 puts the win at 150 eliminations and the final circle at 12500 (Playlist_Respawn_24, 8.00's and 8.20's)." },
  { id: "flyExplosivesSeason8Squads", name: "Fly Explosives (Season 8, Squads)", playlistId: 122, playlistName: "Playlist_FlyExplosives_Squads", eventFlag: null, builds: [build800, build851], seasons: [8],
    original: [{ builds: [build800, build851], start: "2019-04-10", end: "2019-04-11" }],
    teams: "100 Teams × 4", description: "Explosives only, with Jetpacks on the floor and a faster storm: Buccaneer's Bounty's first day (Playlist_FlyExplosives_Squads, back in 8.00's paks)." },
  { id: "oneShotSeason8Squads", name: "One Shot (Season 8, Squads)", playlistId: 252, playlistName: "Playlist_Low_Squads", eventFlag: null, builds: [build800, build851], seasons: [8],
    original: [{ builds: [build820, build851], start: "2019-03-20", end: "2019-03-27" },
      { builds: [build800, build851], start: "2019-04-11", end: "2019-04-12" }],
    teams: "100 Teams × 4", description: "Low gravity, 50 health, snipers only and Bandages the only healing: Update v8.11's limited time mode on 8.20, and Buccaneer's Bounty's second day (Playlist_Low_Squads, 8.00's and 8.20's)." },
  { id: "solidGoldSeason8Squads", name: "Solid Gold (Season 8, Squads)", playlistId: 27, playlistName: "Playlist_SolidGold_Squads", eventFlag: null, builds: [build800, build851], seasons: [8],
    original: [{ builds: [build800, build851], start: "2019-04-13", end: "2019-04-14" }],
    teams: "100 Teams × 4", description: "Every weapon Legendary: Buccaneer's Bounty's fourth day (Playlist_SolidGold_Squads, 8.00's and 8.20's)." },
  { id: "classicSeason8Squads", name: "Classic (Season 8, Squads)", playlistId: 216, playlistName: "Playlist_Classic_Squads", eventFlag: null, builds: [build800, build851], seasons: [8],
    original: [{ builds: [build800, build851], start: "2019-04-15", end: "2019-04-16" }],
    teams: "100 Teams × 4", description: "Battle Royale with the vaulted weapons back in the loot: Buccaneer's Bounty's sixth day (Playlist_Classic_Squads, 8.00's; the fifth, the Getaway, is 8.10's playlist and not served)." },
  // 8.20 (CL-5625478, Update v8.20, 27 March 2019). Its Athena/Playlists (every playlist asset of its paks but the keyed
  // pakchunk1001 and 1002's; the keychain opens 1000) are 8.00's and 17 more: the Getaway (Playlist_Bling_Solo, _Duos,
  // _Squads, 140 to 142), Floor is Lava (Playlist_Fill_*, 349 to 351), Going Green (Playlist_Green_*, 310 to 312, "Classic
  // Battle Royale with a St. Paddy's day twist"), Reverse Gun Game (Playlist_Gg_Reverse, 999), Playlist_Creative_PlayOnly_40
  // and six tournament playlists (Playlist_ShowdownTesting_* and Playlist_ShowdownTournament_*, the Gauntlet's and Arena's,
  // not limited-time modes). Its DefaultGame.ini's lobby is 8.00's. The modes of Season 8's updates up to 8.20 that its
  // paks have, by their notes: Update v8.01's Slide (Duos; Playlist_Slide_Duos, in 8.00's paks too), v8.10's Getaway
  // (High Stakes: the Fortnite Wiki's Limited-Time Events put the event, its LTM and challenges from 14 to 19 March; no
  // source gives the team size, 🟡 Squads), v8.11's One Shot (🟡 Squads, the entry above, to v8.20), v8.20's Floor is Lava
  // (the wiki's Squads) and Content Update v8.20's Sniper Shootout (2 April; its notes name Duos and Squads). Buccaneer's
  // Bounty's fifth day, the Getaway (14 April), is in 8.20's paks, so it runs on 8.20. Each ends at the next update (🟡 no
  // source gives the ends); Going Green has no recorded days (🟡 St. Patrick's Day, 15 to 18 March) and Reverse Gun Game no
  // Season 8 run, so that one isn't served. All are off by default, as 8.20's lobby ships none of them.
  // 8.30 (CL-5793395, Update v8.30, 10 April 2019): its 138 playlist assets are 8.20's (the same PlaylistNames, ids, sizes
  // and descriptions) and its DefaultGame.ini's lobby is 8.20's, so every Season 8 entry here runs to 8.30 on the same
  // days. Update v8.30's own modes are Buccaneer's Bounty's six days (10 to 15 April, the entries above, the Getaway's
  // on 14 April included) and Team Rumble (above); its notes name no new playlist.
  { id: "slideSeason8Duos", name: "Slide (Season 8, Duos)", playlistId: 161, playlistName: "Playlist_Slide_Duos", resultsByName: true, eventFlag: null, builds: [build820, build851], seasons: [8],
    original: [{ builds: [build820, build851], start: "2019-03-06", end: "2019-03-12" }],
    teams: "100 Teams × 2", description: "Ice blocks on everyone's feet and infinite-ammo Grapplers, no fall damage: Update v8.01's limited time mode (Playlist_Slide_Duos, 8.20's)." },
  { id: "getawaySeason8Squads", name: "The Getaway (Season 8, Squads)", playlistId: 142, playlistName: "Playlist_Bling_Squads", eventFlag: null, builds: [build820, build851], seasons: [8],
    original: [{ builds: [build820, build851], start: "2019-03-14", end: "2019-03-20" },
      { builds: [build820, build851], start: "2019-04-14", end: "2019-04-15" }],
    teams: "100 Teams × 4", description: "Find a Jewel in the safe drops and escape in a getaway van; the first four squads out win: Update v8.10's High Stakes mode, and Buccaneer's Bounty's fifth day (Playlist_Bling_Squads, 8.20's)." },
  { id: "getawaySeason8Duos", name: "The Getaway (Season 8, Duos)", playlistId: 141, playlistName: "Playlist_Bling_Duos", eventFlag: null, builds: [build820, build851], seasons: [8],
    teams: "100 Teams × 2", description: "The Getaway in duos (Playlist_Bling_Duos, 8.20's)." },
  { id: "floorIsLavaSquads", name: "Floor is Lava (Squads)", playlistId: 351, playlistName: "Playlist_Fill_Squads", eventFlag: null, builds: [build820, build851], seasons: [8],
    advertise: "New", original: [{ builds: [build820, build851], start: "2019-03-27", end: "2019-04-10" }],
    teams: "100 Teams × 4", description: "The lava rises from the lowest ground until it covers the island; materials every second, build up to stay out of it: Update v8.20's limited time mode (Playlist_Fill_Squads)." },
  { id: "floorIsLavaDuos", name: "Floor is Lava (Duos)", playlistId: 350, playlistName: "Playlist_Fill_Duos", eventFlag: null, builds: [build820, build851], seasons: [8],
    teams: "100 Teams × 2", description: "Floor is Lava in duos (Playlist_Fill_Duos, 8.20's)." },
  { id: "floorIsLavaSolo", name: "Floor is Lava (Solo)", playlistId: 349, playlistName: "Playlist_Fill_Solo", eventFlag: null, builds: [build820, build851], seasons: [8],
    teams: "100 Teams × 1", description: "Floor is Lava alone (Playlist_Fill_Solo, 8.20's)." },
  { id: "sniperShootoutSeason8Duos", name: "Sniper Shootout (Season 8, Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build820, build851], seasons: [8],
    original: [{ builds: [build820, build851], start: "2019-04-02", end: "2019-04-10" }],
    teams: "100 Teams × 2", description: "Sniper rifles only, half the floor loot, no reviving: Content Update v8.20's limited time mode (Playlist_Snipers_Duos, 8.20's)." },
  { id: "sniperShootoutSeason8Squads", name: "Sniper Shootout (Season 8, Squads)", playlistId: 41, playlistName: "Playlist_Snipers", eventFlag: null, builds: [build820, build851], seasons: [8],
    original: [{ builds: [build820, build851], start: "2019-04-02", end: "2019-04-10" }],
    teams: "100 Teams × 4", description: "Sniper rifles only, half the floor loot, no reviving, in squads (Playlist_Snipers_Squads, whose PlaylistName is Playlist_Snipers; 8.20's)." },
  { id: "goingGreenSquads", name: "Going Green (Squads)", playlistId: 312, playlistName: "Playlist_Green_Squad", eventFlag: null, builds: [build820, build851], seasons: [8],
    original: [{ builds: [build820, build851], start: "2019-03-15", end: "2019-03-19" }],
    teams: "100 Teams × 4", description: "Classic Battle Royale with a St. Patrick's Day twist: chest loot is all Uncommon, only Buried Treasure gives rarer (Playlist_Green_Squads, whose PlaylistName is Playlist_Green_Squad; 8.20's)." },
  // 8.40 (CL-6005771, Update v8.40, 17 April 2019): its 143 playlist assets are 8.30's and five more, and its
  // DefaultGame.ini's lobby is 8.30's. Air Royale: Athena/Playlists/Goose's Playlist_Goose_Solo, _Duos, _Duos_24 and _Squads
  // (300 to 303; "Climb aboard a Stormwing and take to the skies in this fast-paced mode where players fight to be the last
  // one flying!", no Battle Bus, MissionGen_Goose); Update v8.40: "Air Royale is lifting off as a Duos-only mode", so
  // Playlist_Goose_Duos (32 players, 16 teams of 2) is the one served, from 17 April to the next update (🟡 Update v8.50,
  // 25 April; no source gives the end); its free challenges are events/airroyale.js's. Food Fight: Deep Fried,
  // Barrier/Playlist_Barrier_16_B_Lava (226; Food Fight with the lava rising, 2 teams of 16, MissionGen_Barrier_B,
  // BarrierModifier_B_Lava), in Update v8.40's notes, so from 17 April to the next update too (🟡 the same end; the notes
  // give no start of its own). Playlist_Barrier_16 (207) is 7.10's. Both are off by default, as 8.40's lobby ships neither.
  // 8.50's paks keep both playlists (Playlist_Goose_* only add vehicle and preload changes; Deep Fried's RatingType), so
  // they run to 8.50 with their switches; their Original dates end on 8.50's day.
  { id: "airRoyaleDuos", name: "Air Royale (Duos)", playlistId: 301, playlistName: "Playlist_Goose_Duos", playlistTag: "Athena.Playlist.Goose.Duos", eventFlag: null, builds: [build840, build851], seasons: [8],
    advertise: "New", original: [{ builds: [build840, build851], start: "2019-04-17", end: "2019-04-25" }],
    teams: "16 Teams × 2", description: "Every pair in an X-4 Stormwing with three lives, no Battle Bus: touch the ground and you're out, fly through sky chests for better guns and plane weapons, hijack planes for their lives, under a storm ceiling that lowers: Update v8.40's limited time mode (Playlist_Goose_Duos, 8.40's)." },
  { id: "foodFightDeepFried", name: "Food Fight: Deep Fried", playlistId: 226, playlistName: "Playlist_Barrier_16_B_Lava", eventFlag: null, builds: [build840, build851], seasons: [8],
    original: [{ builds: [build840, build851], start: "2019-04-17", end: "2019-04-25" }],
    teams: "2 Teams × 16", description: "Food Fight with the lava rising from below: build a fort round your mascot, then destroy theirs and finish the enemies once the barrier lowers; red supply drops, free materials every second, no explosives (Playlist_Barrier_16_B_Lava, 8.40's)." },
  // 8.50 (CL-6058028, Update v8.50, 25 April 2019): its 146 playlist assets are 8.40's and three more, and its
  // DefaultGame.ini's lobby is 8.40's. Endgame (Avengers: Endgame): Athena/Playlists/Ashton's Playlist_Ashton_Sm, _Md and
  // _Lg (256 to 258, "Endgame": "Thanos and his Chitauri horde invades the Battle Royale island, in search of the six
  // Infinity Stones. Fighting against them is a team of heroes wielding mythic Avengers items."; bIsLargeTeamGame, two
  // teams, squads of 4, MinPlayers 24, OpposingAirCraftForEachTeam, respawning, MissionGen_Ashton, AshtonModifierDef,
  // WinConditionType MutatorControlled: AshtonMutator decides each side and the win). _Sm is 40 players (2 teams × 20), _Md
  // 48 (2 × 24), _Lg 64 (2 × 32). Epic's content page names only Playlist_Ashton_Sm (services/content/playlistimages.js),
  // so it is the one served by its dates: the Fortnite Wiki's 25 April (Update v8.50) to 5 May 2019 ("removal_date May 5th
  // 2019"; 🟡 00:00 UTC, to the last day's end). _Md and _Lg by their switches only (no record of Epic running them). The
  // Endgame Challenges are events/endgame.js's. Off by default, as 8.50's lobby ships none of them.
  { id: "endgame", name: "Endgame", playlistId: 256, playlistName: "Playlist_Ashton_Sm", playlistTag: "Athena.Playlist.Ashton", eventFlag: null, builds: [build850, build851], seasons: [8],
    advertise: "New", original: [{ builds: [build850, build851], start: "2019-04-25", end: "2019-05-06" }],
    teams: "2 Teams × 20", description: "The heroes against Thanos and his Chitauri: heroes respawn and hunt Mythic Avengers items until Thanos's side finds all six Infinity Stones; the first Chitauri to find a stone becomes Thanos, and each stone makes him stronger (Playlist_Ashton_Sm, 8.50's)." },
  { id: "endgame48", name: "Endgame (48 players)", playlistId: 257, playlistName: "Playlist_Ashton_Md", playlistTag: "Athena.Playlist.Ashton", eventFlag: null, builds: [build850, build851], seasons: [8],
    original: null,
    teams: "2 Teams × 24", description: "Endgame with 48 players (Playlist_Ashton_Md, 8.50's)." },
  { id: "endgame64", name: "Endgame (64 players)", playlistId: 258, playlistName: "Playlist_Ashton_Lg", playlistTag: "Athena.Playlist.Ashton", eventFlag: null, builds: [build850, build851], seasons: [8],
    original: null,
    teams: "2 Teams × 32", description: "Endgame with 64 players (Playlist_Ashton_Lg, 8.50's)." },
  // 8.51 (CL-6165369, Update v8.51, 1 May 2019): its 146 playlist assets are 8.50's, the same PlaylistNames, ids and sizes,
  // and its DefaultGame.ini's lobby is 8.50's, so every Season 8 entry here runs to 8.51 on the same days (Endgame to 5
  // May). Its paks change five: Playlist_Music_Low, _Med, _High, _Higher and _Highest (321 to 325, 7.30's Party at Pleasant
  // Park, two teams of 24 to 50 in squads of 4, respawning, Athena.Playlist.Concert) are now "The Unvaulting" ("The choice
  // is yours!", bForceLTMLoadingScreenBackground, MaxSocialPartySize gone): the event's own playlists (events/unvaulting.js),
  // though BP_SnowScripting plays the event in every Battle Royale playlist but Creative's and Playground's. Served as
  // Party at Pleasant Park was, on by default, Playlist_Music_Highest (100 players) by its Original dates around the event
  // (🟡 no source gives Epic's hours or which of the five it ran). Playlist_Unvaulted_* (330 to 332) are 7.40's Unvaulted,
  // not the event's, with no Season 8 run recorded, so they aren't served.
  { id: "unvaulting", name: "The Unvaulting", playlistId: 325, playlistName: "Playlist_Music_Highest", eventFlag: null, builds: [build851, build851], seasons: [8],
    advertise: "New", defaultOn: true, original: unvaultingWindow,
    teams: "2 Teams × 50", description: "The choice is yours! Season 8's live event, the Vault opening: vote for the item that comes back, then the volcano erupts; respawn on (Playlist_Music_Highest, 8.51's)." },
  // 9.00 (CL-6337466, Update v9.00, 9 May 2019), Season 9's first build. Its 143 playlist assets are 8.51's less Air
  // Royale's Playlist_Goose_* (300 to 303) and Sword Fight's Playlist_Sword_* (335 to 337), with Creative's
  // Playlist_Creative_LTM_v1, _LTM_40_v1 and _TDM_v2 (35, "Creative Team Battle") and Playlist_Respawn_20_Sif (1023, Team
  // Rumble, 2 teams of 20) added; every other playlist's id, name and size is 8.51's. Its DefaultGame.ini's lobby is 8.51's
  // (50v50, Playground, Creative), so 50v50 is on by default. Update v9.00's "Limited Time Mode Rotation" is Trios
  // (Playlist_Trios, 201), Solid Gold and One Shot (🟡 the notes name no team size: Squads, as Season 8's runs; Playlist_
  // SolidGold_Squads, 27, and Playlist_Low_Squads, 252), each by its Original dates from 9.00's day to 9.01's (🟡) and off by
  // default, as 9.00's lobby ships none of them. Season 8's entries end with 8.51: 9.00 is a new season (seasonOf).
  { id: "fiftyFiftySeason9", name: "50v50 (Season 9)", playlistId: 50, playlistName: "Playlist_50v50", eventFlag: null, builds: [build900, build941], seasons: [9], defaultOn: true,
    original: season9Window,
    teams: "2 Teams × 50", description: "Two teams of fifty, a bus each, extra loot, and glider redeploy when falling from a height: 9.00's lobby ships it on (Playlist_50v50, 9.00's)." },
  { id: "triosSeason9", name: "Trios (Season 9)", playlistId: 201, playlistName: "Playlist_Trios", eventFlag: null, builds: [build900, build941], seasons: [9],
    original: rotation900Window,
    teams: "33 Teams × 3", description: "Classic Battle Royale in squads of three: Update v9.00's limited time mode rotation (Playlist_Trios, 9.00's)." },
  { id: "solidGoldSeason9Squads", name: "Solid Gold (Season 9, Squads)", playlistId: 27, playlistName: "Playlist_SolidGold_Squads", eventFlag: null, builds: [build900, build921], seasons: [9],
    original: [...rotation900Window, ...rotation910ContentWindow],
    teams: "100 Teams × 4", description: "Every weapon Legendary: Update v9.00's and Content Update v9.10's limited time mode rotations (Playlist_SolidGold_Squads, 9.00's)." },
  { id: "oneShotSeason9Squads", name: "One Shot (Season 9, Squads)", playlistId: 252, playlistName: "Playlist_Low_Squads", eventFlag: null, builds: [build900, build941], seasons: [9],
    original: rotation900Window,
    teams: "100 Teams × 4", description: "Low gravity, 50 health, snipers only and Bandages the only healing: Update v9.00's limited time mode rotation (Playlist_Low_Squads, 9.00's)." },
  // 9.01 (CL-6428087, Update v9.01, 15 May 2019): its 146 playlist assets are 9.00's, the same PlaylistNames, ids and sizes,
  // and three more, Wick's Bounty's Athena/Playlists/Wax/Playlist_Wax_Solo, _Duos and _Squads (1002 to 1004, "Wick's
  // Bounty", 72 players in teams of 1, 2 and 4, Athena.Playlist.Wax, MutatorControlledGoalScore: the first team to the
  // token count wins, three lives). Its DefaultGame.ini's lobby is 9.00's, so every Season 9 entry here runs to 9.01 and
  // Wick's Bounty is off by default, served by its Original dates. Athena.Playlist.Wax is its challenges' context tag
  // (complete_athena_wax, win_athena_wax: events/wicksbounty.js). Its tile is Epic's WicksBounty_Announce_PlaylistTile (playlistimages.js).
  // 9.10's and 9.20's paks keep the three (the same assets), so they run to 9.20 with their switches.
  { id: "wicksBountySquads", name: "Wick's Bounty (Squads)", playlistId: 1004, playlistName: "Playlist_Wax_Squads", playlistTag: "Athena.Playlist.Wax", eventFlag: null, builds: [build901, build941], seasons: [9],
    advertise: "New", original: wicksBountyWindow("2019-05-16"),
    teams: "18 Teams × 4", description: "The High Table's contract: three lives, gold tokens for eliminations, the first team to the token count wins and the leaders show on the map (Playlist_Wax_Squads, 9.01's)." },
  { id: "wicksBountyDuos", name: "Wick's Bounty (Duos)", playlistId: 1003, playlistName: "Playlist_Wax_Duos", playlistTag: "Athena.Playlist.Wax", eventFlag: null, builds: [build901, build941], seasons: [9],
    advertise: "New", original: [...wicksBountyWindow("2019-05-19"), ...summerDay(4, 3)],
    teams: "36 Teams × 2", description: "Wick's Bounty in duos (Playlist_Wax_Duos, 9.01's)." },
  { id: "wicksBountySolo", name: "Wick's Bounty (Solo)", playlistId: 1002, playlistName: "Playlist_Wax_Solo", playlistTag: "Athena.Playlist.Wax", eventFlag: null, builds: [build901, build941], seasons: [9],
    advertise: "New", original: wicksBountyWindow("2019-05-20"),
    teams: "72 Teams × 1", description: "Wick's Bounty alone (Playlist_Wax_Solo, 9.01's)." },
  // 9.10 (CL-6639283, Content Update v9.10, 29 May 2019; CL-6573057, Update v9.10, 22 May, has no paks here and plays on its
  // data). Its 165 playlist assets are 9.01's less Team Rumble's Playlist_Respawn_20_Sif (1023), and 20 more: Creative's
  // Downtown Drop (Playlist_Creative_Vigilante, 35, 10 players alone, Athena.Playlist.Vigilante) and 13 Creative play-only
  // playlists (35: _FFA_v1, _LTM_16_2v14, _LTM_16_8v8, ...), Playlist_Fortnite_B_Solo_G, _Duos_G and _Squads_G (135 to 137)
  // and Playlist_Lite_Solo, _Duos and _Squad (380 to 382, "Fortlite", 50 players); every other id, name and size is 9.01's.
  // Its DefaultGame.ini's lobby is 9.01's (its IronCity list adds Pods and MStorm, events/wargames.js). Update v9.10's
  // rotation is Sniper Shootout Duos (Playlist_Snipers_Duos, 40), Unvaulted Squads (Playlist_Unvaulted_Squads, 332, whose
  // description is the notes': "a limited set of weapons made up entirely of items that are vaulted in the standard modes")
  // and Close Encounters Squads (Playlist_Close_Squad, 46); Content Update v9.10's is Solid Gold (🟡 no team size named:
  // Squads, above), Unvaulted Squads and Close Encounters Squads. Each by its Original dates (rotation910Window and
  // rotation910ContentWindow), off by default, as 9.10's lobby ships none of them. Team Rumble is Season 9's core mode (the
  // Fortnite Wiki, from Update v9.00; Content Update v9.10: "Now spawning 4 hot spots each match"); 9.10's paks have only
  // Playlist_Respawn_24 (280, 2 teams of 20) for it, served from 9.10's day to the season's end (🟡 off by default: the
  // lobby that listed it was Epic's hotfix). Downtown Drop isn't served: its PG_Island_GroupMaster_DirectMatch level loads
  // the creators' published island (NotNellaf and Tollmolia's), which isn't in the paks, so a Core server would have only
  // the empty island and Creative_Vigilante_Quests' markers; its challenges are events/downtowndrop.js's. Neither are the
  // Creative play-only, _B_*_G and Fortlite playlists (no record of Epic running them on 9.10).
  { id: "sniperShootoutSeason9Duos", name: "Sniper Shootout (Season 9, Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build9100, build941], seasons: [9],
    original: rotation910Window,
    teams: "100 Teams × 2", description: "Sniper rifles only, and downed is eliminated: Update v9.10's limited time mode rotation (Playlist_Snipers_Duos, 9.10's)." },
  { id: "unvaultedSeason9Squads", name: "Unvaulted (Season 9, Squads)", playlistId: 332, playlistName: "Playlist_Unvaulted_Squads", eventFlag: null, builds: [build9100, build941], seasons: [9],
    original: [{ builds: [build9100, build941], start: "2019-05-22", end: "2019-06-04" }],
    teams: "100 Teams × 4", description: "A limited set of weapons made up entirely of items vaulted in the standard modes: Update v9.10's and Content Update v9.10's rotations (Playlist_Unvaulted_Squads, 9.10's)." },
  { id: "closeEncountersSeason9Squads", name: "Close Encounters (Season 9, Squads)", playlistId: 46, playlistName: "Playlist_Close_Squad", eventFlag: null, builds: [build9100, build941], seasons: [9],
    original: [{ builds: [build9100, build941], start: "2019-05-22", end: "2019-06-04" }],
    teams: "100 Teams × 4", description: "Shotguns and jetpacks only, close quarters: Update v9.10's and Content Update v9.10's rotations (Playlist_Close_Squad, whose asset is Playlist_Close_Squads; 9.10's)." },
  { id: "teamRumbleSeason9", name: "Team Rumble (Season 9)", playlistId: 280, playlistName: "Playlist_Respawn_24", eventFlag: null, builds: [build9100, build941], seasons: [9],
    original: [{ builds: [build9100, build941], start: "2019-05-22", end: "2019-08-01" }],
    teams: "2 Teams × 20", description: "Two teams of twenty, respawning, the first to the eliminations goal wins: Season 9's core mode (Playlist_Respawn_24, 9.10's)." },
  // 10.00's Team Rumble and Arsenal (above).
  { id: "teamRumbleSeasonX", name: "Team Rumble (Season X)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build10000, build1040], seasons: [10], defaultOn: true,
    original: season10Window,
    teams: "2 Teams × 20", description: "Two teams of twenty, respawning, the first to the eliminations goal wins: 10.00's lobby ships it in 50v50's place (Playlist_Respawn_24, 10.00's)." },
  { id: "arsenalSeasonX", name: "Arsenal (Season X)", playlistId: 999, playlistName: "Playlist_Gungame_Reverse", eventFlag: null, builds: [build1000, build1040], seasons: [10],
    original: arsenal1000Window,
    teams: "20 Teams × 1", description: "Everyone starts with the same powerful weapon; each elimination gives a slightly weaker one, and the first through every weapon wins; respawn on: Content Update v10.00's limited time rotation (Playlist_Gungame_Reverse, 10.00's)." },
  // 10.10's Sword Fight (above).
  { id: "swordFightSeasonXSquads", name: "Sword Fight (Season X, Squads)", playlistId: 337, playlistName: "Playlist_Sword_Squads", eventFlag: null, builds: [build1010, build1040], seasons: [10],
    original: swordFight1010Window,
    teams: "100 Teams × 4", description: "Epic or better weapons in chests, now and then an Infinity Blade (its environmental damage 600 from Update v10.10): Update v10.10's Sword Fight (Playlist_Sword_Squads, 10.10's)." },
  { id: "swordFightSeasonXDuos", name: "Sword Fight (Season X, Duos)", playlistId: 336, playlistName: "Playlist_Sword_Duos", eventFlag: null, builds: [build1010, build1040], seasons: [10],
    original: swordFight1010Window,
    teams: "100 Teams × 2", description: "Epic or better weapons and the Infinity Blade in chests: Update v10.10's Sword Fight (Playlist_Sword_Duos, 10.10's)." },
  // 10.40's The Combine and The End (above).
  { id: "theCombine", name: "The Combine", playlistId: 997, playlistName: "Playlist_Crucible_Solo", eventFlag: null, builds: [build1040, build1040], seasons: [10], rewardless: true,
    original: combine1040Window,
    teams: "1 Team × 1", description: "Reach the end of the course as fast as you can, eliminating every target on the way, for a time on the leaderboards: Update v10.40's new playlist (Playlist_Crucible_Solo, 10.40's)." },
  { id: "theEnd", name: "The End", playlistId: 323, playlistName: "Playlist_Music_High", eventFlag: null, builds: [build1040, build1040], seasons: [10],
    advertise: "New", original: theEndWindow,
    teams: "2 Teams × 32", description: "This is The End. Season X's and Chapter 1's last live event: the rocket launches from Dusty Depot, the Seven arrive, the meteor hits the Zero Point; no eliminations (Playlist_Music_High, 10.40's)." },
  { id: "galileoLive", name: "Live at Risky Reels", playlistId: 323, playlistName: "Playlist_Music_High", eventFlag: null,
    builds: [build1130, build1130], seasons: [11], advertise: "New", original: galileoLiveWindow,
    teams: "2 Teams × 32", description: "The Star Wars: The Rise of Skywalker live event at Risky Reels: the show on the drive-in's stage, the polls, an exclusive clip of the film, the TIE fighters' attack, then lightsabers for everyone (Playlist_Music_High, 11.30's)." },
  // 12.41's Travis Scott's Astronomical (above). Epic's page named it "Travis Scott's Astronomical" (Season 12 playlistinformation).
  { id: "astronomical", name: "Travis Scott's Astronomical", playlistId: 323, playlistName: "Playlist_Music_High", eventFlag: null,
    builds: [build1241, build1241], seasons: [12], advertise: "New", original: astronomicalWindow,
    teams: "2 Teams × 32", description: "Drop into Sweaty Sands for the ride of your life (Epic's words; Playlist_Music_High, 12.41's). Photosensitivity warning." },
  // 12.61's The Device (above): Playlist_Fritter_40 (12.61's Playlist_Fritter_Lower asset, 2 teams of 20), the one of the five
  // Playlist_Fritter_* (PlaylistId 323, UIDisplayName "The Device"; _32, _48, _56 and _64 the other sizes) Epic's Season 12 page names
  // (services/content/playlistimages.js); its UIDescription the asset's.
  { id: "theDevice", name: "The Device", playlistId: 323, playlistName: "Playlist_Fritter_40", eventFlag: null,
    builds: [build1261, build1261], seasons: [12], advertise: "New", original: theDeviceWindow, eventOnly: true, noStats: true,
    teams: "2 Teams × 20", description: "Midas' Masterplan is ready to unfold (the asset's words): Chapter 2 Season 2's last live event at The Agency (Playlist_Fritter_40, 12.61's)." },
  // 14.60's The Devourer of Worlds (events/galactus.js): Playlist_Junior_32 (PlaylistId 322, "The Devourer of Worlds", "Defend the Island to save
  // all Reality!", 2 teams of 24, squads of 4, 32 players to start, no aircraft), the build's one playlist of the event.
  { id: "galactusEvent", name: "The Devourer of Worlds", playlistId: 322, playlistName: "Playlist_Junior_32", eventFlag: null,
    builds: [build1460, build1460], seasons: [14], advertise: "New", original: galactusEventWindow, eventOnly: true, noStats: true,
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 24, maxSquadSize: 4 },
    teams: "2 Teams × 24", description: "Defend the Island to save all Reality! (the asset's words): Chapter 2 Season 4's live event against Galactus (Playlist_Junior_32, 14.60's)." },
  // 16.00's Zero Crisis Finale (events/zerocrisis.js): the match a player's first launch queues for by itself. introOnly: on by its own setting alone,
  // never a mode of the lobby or of the admin's list.
  { id: "zeroCrisisFinale", name: "Zero Crisis Finale", playlistId: 322, playlistName: "Playlist_Yogurt", playlistTag: "Athena.Playlist.SpecialEvent.Yogurt", eventFlag: null,
    builds: [build1600, build1640], seasons: [16], introOnly: true, resultsByName: true, noStats: true, playlistTeams: { maxTeamCount: 48, maxTeamSize: 1, maxSquadSize: 1 },
    playlistTeamsFrom: { build: build1630, teams: { maxTeamCount: 1, maxTeamSize: 1, maxSquadSize: 1 } },
    teams: "48 players, each alone", description: "Chapter 2 Season 6's opening: help Agent Jones and the Foundation contain the Zero Point (Playlist_Yogurt, 16.00's)." },
  // 10.40's Creative play-only playlists (above, Core-Backend #466), and 11.10's.
  ...creativeIslandLtms,
  // 11.10's Storm King and Halloween Combine (above).
  { id: "stormKing", name: "Storm King", playlistId: 1069, playlistName: "Playlist_DADBRO_Squads", playlistTag: "Athena.Playlist.DADBRO", eventFlag: null, builds: [build11100, build11100], seasons: [11], defaultOn: true,
    original: fortnitemares2019Window,
    teams: "1 Team × 16", description: "Up to sixteen players, in squads, against the Storm King on the Isle of the Storm: break his weak points and then his horns before the storm takes the island. Beating him is the Defeat the Storm King challenge, for the Storm Sail umbrella (Playlist_DADBRO_Squads, 11.10's)." },
  { id: "theCombineHalloween", name: "The Combine (Halloween)", playlistId: 997, playlistName: "Playlist_Crucible_Solo", playlistTag: "Athena.Crucible", eventFlag: null, builds: [build11100, build11100], seasons: [11], defaultOn: true,
    original: fortnitemares2019Window,
    teams: "1 Team × 1", description: "The Combine's course with its Fortnitemares look: the fastest time with every target eliminated, for the leaderboards (Playlist_Crucible_Solo, 11.10's)." },
  // 11.00's lobby keeps Team Rumble (DefaultGame.ini FrontEndPlaylistData: Playlist_Respawn_24 bIsDefaultPlaylist,
  // DisplayPriority 3, beside Solo, Duos and Squads; its asset 280, Athena.Playlist.TeamRumble, 2 teams of 20).
  { id: "teamRumbleSeason11", name: "Team Rumble (Chapter 2 Season 1)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build11000, build1150], seasons: [11], defaultOn: true,
    original: season11Window,
    teams: "2 Teams × 20", description: "Two teams of twenty, respawning, the first to the eliminations goal wins: 11.00's lobby keeps it beside Solo, Duos and Squads (Playlist_Respawn_24, 11.00's)." },
  // 12.00's lobby keeps it too (its DefaultGame.ini's FrontEndPlaylistData is 11.50's; the asset's id and teams are 11.00's).
  { id: "teamRumbleSeason12", name: "Team Rumble (Chapter 2 Season 2)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1200, build1261], seasons: [12], defaultOn: true,
    original: season12Window,
    // Its asset's own teams (6.31's), given here so 12.21's Dropzone, which shares its id 280, doesn't answer for it by id.
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    teams: "2 Teams × 20", description: "Two teams of twenty, respawning, the first to the eliminations goal wins: 12.00's lobby keeps it beside Solo, Duos and Squads (Playlist_Respawn_24, 11.00's)." },
  // 13.00's lobby keeps it too (its DefaultGame.ini's FrontEndPlaylistData is 12.61's; the asset's id and teams are 11.00's).
  { id: "teamRumbleSeason13", name: "Team Rumble (Chapter 2 Season 3)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1300, build1340], seasons: [13], defaultOn: true,
    original: season13Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    teams: "2 Teams × 20", description: "Two teams of twenty, respawning, the first to the eliminations goal wins: 13.00's lobby keeps it beside Solo, Duos and Squads (Playlist_Respawn_24, 11.00's)." },
  // 14.00's paks keep the asset, id and teams; 14.10's has 32 players, 2 teams of 16.
  { id: "teamRumbleSeason14", name: "Team Rumble (Chapter 2 Season 4)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1400, build1460], seasons: [14], defaultOn: true,
    original: season14Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    playlistTeamsFrom: { build: build1410, teams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 } },
    teams: "2 Teams × 20 (14.10: × 16)", description: "Two teams of twenty (sixteen on 14.10), respawning, the first to the eliminations goal wins: 14.00's lobby keeps it beside Solo, Duos and Squads (Playlist_Respawn_24, 11.00's)." },
  // 15.00's paks keep the asset.
  { id: "teamRumbleSeason15", name: "Team Rumble (Chapter 2 Season 5)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1500, build1550], seasons: [15], defaultOn: true,
    original: season15Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "2 Teams × 16", description: "Two teams of sixteen, respawning, the first to the eliminations goal wins: 15.00's lobby keeps it beside Solo, Duos and Squads (Playlist_Respawn_24, 11.00's)." },
  // 16.00's paks keep the asset, 2 teams of 16.
  { id: "teamRumbleSeason16", name: "Team Rumble (Chapter 2 Season 6)", playlistId: 280, playlistName: "Playlist_Respawn_24", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1600, build1640], seasons: [16], defaultOn: true,
    original: season16Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "2 Teams × 16", description: "Two teams of sixteen, respawning, the first to the eliminations goal wins: 16.00's lobby keeps it beside Solo, Duos and Squads (Playlist_Respawn_24, 11.00's)." },
  // 15.30's Mando's Bounty (the Vendetta plugin's playlists, 48 players): the asset's FirstWinRewards is the Beskar Umbrella.
  ...[["Solo", 1101, 1], ["Duos", 1102, 2], ["Trios", 1104, 3], ["Squads", 1103, 4]].map(([size, playlistId, players]) => (
    { id: `mandosBounty${size}`, name: `Mando's Bounty (${size})`, playlistId, playlistName: `Playlist_Vendetta_${size}`, playlistTag: "Athena.Playlist.Vendetta", eventFlag: null, builds: [build1530, build1530], seasons: [15],
      advertise: "New", defaultOn: true, original: mandosBountyWindow, firstWinRewards: [beskarUmbrella], playlistTeams: { maxTeamCount: 48, maxTeamSize: players, maxSquadSize: players },
      teams: `48 players, teams of ${players}`, description: `Collect credits by eliminating your target or anyone else, with three lives; the Mandalorian hunts the leader. A win gives the Beskar Umbrella (Playlist_Vendetta_${size}, 15.30's).` })),
  // Its tournament playlists, which no source has Epic running in February 2021. 🟡 A host's switch.
  ...[["Solo", 1201, 48, 1], ["Duos", 1202, 24, 2], ["Trios", 1204, 16, 3], ["Squads", 1203, 12, 4]].map(([size, playlistId, maxTeamCount, players]) => (
    { id: `tournamentMandosBounty${size}`, name: `Tournament (Mando's Bounty, ${size})`, playlistId, playlistName: `Playlist_ShowdownTournament_Vendetta_${size}`, playlistTag: "Athena.Playlist.Vendetta", eventFlag: null,
      builds: [build1530, build1530], seasons: [15], tournament: true, firstWinRewards: [beskarUmbrella], playlistTeams: { maxTeamCount, maxTeamSize: players, maxSquadSize: players },
      teams: `${maxTeamCount} Teams × ${players}`, description: `Mando's Bounty's in-game tournament playlist (Playlist_ShowdownTournament_Vendetta_${size}, 15.30's).` })),
  { id: "nflRumble2021", name: "NFL Rumble (2021)", playlistId: 285, playlistName: "Playlist_Omaha", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1530, build1530], seasons: [15],
    advertise: "New", defaultOn: true, original: nflRumble2021Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "2 Teams × 16", description: "Team Rumble for the Big Game, Tampa Bay against Kansas City (Playlist_Omaha, 15.30's: sixteen a team)." },
  // 14.20's variants of Team Rumble are back in 15.30's paks, sixteen a team, with two smaller ones of Siphon. 🟡 No day of theirs was found: a host's switch.
  ...[["OneShot", "One Shot", 10040, "Low", "low gravity and little health"], ["SolidGold", "Solid Gold", 10043, "SolidGold", "only Legendary weapons"],
    ["Unvaulted", "Unvaulted", 10046, "Unvaulted", "weapons back from the vault"], ["Siphon", "Siphon", 10049, "Vamp", "health and shield for eliminations"]].map(([id, name, playlistId, asset, what]) => (
    { id: `teamRumble${id}Season15`, name: `Team Rumble: ${name} (Chapter 2 Seasons 5 and 6)`, playlistId, playlistName: `Playlist_Respawn_24_${asset}`, playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1530, build1640], seasons: [15, 16],
      playlistTeams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 },
      teams: "2 Teams × 16", description: `Team Rumble with ${what} (Playlist_Respawn_24_${asset}, 15.30's).` })),
  ...[["Solo", 10051, 1], ["Duos", 10050, 2]].map(([size, playlistId, players]) => (
    { id: `siphonRumble${size}`, name: `${size === "Duos" ? "Duo" : size} Rumble: Siphon`, playlistId, playlistName: `Playlist_Respawn_Vamp_${size}`, eventFlag: null, builds: [build1530, build1640], seasons: [15, 16],
      playlistTeams: { maxTeamCount: 48, maxTeamSize: players, maxSquadSize: players },
      teams: `48 players, teams of ${players}`, description: `Eliminations heal, respawning, the first ${players === 1 ? "player" : "duo"} to the eliminations goal wins (Playlist_Respawn_Vamp_${size}, 15.30's).` })),
  // 15.50's Bodyguard. Duos and Trios have one PlaylistId, 1179, so they are told apart by name.
  // Not listed, their texts still "[PH]" and in no source: Playlist_Bodyguard_Rumble and _Squads_Respawn, Playlist_Phosphorus_* (Shockwave's other rules) and
  // Playlist_ShowdownAlt_BlueFlatline16_1v1. Nor Playlist_Fluoride_* ("Standing on the ground heals you!"), whose ids 26, 27 and 34 were Solid Gold's.
  ...[["Duos", 1179, 2], ["Trios", 1179, 3], ["Squads", 1177, 4]].map(([size, playlistId, players]) => (
    { id: `bodyguard${size}`, name: `Bodyguard (${size})`, playlistId, playlistName: `Playlist_Bodyguard_${size}`, resultsByName: true, eventFlag: null, builds: [build1550, build1550], seasons: [15],
      advertise: "New", defaultOn: true, original: rotation1550Window("2021-03-12", "2021-03-16"), playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 players, teams of ${players}`, description: `Each team has a VIP: once theirs is eliminated the whole team is out (Playlist_Bodyguard_${size}, 15.50's).` })),
  ...[["Solo", 370, 1], ["Duos", 371, 2], ["Squads", 372, 4]].map(([size, playlistId, players]) => (
    { id: `heavyMetal${size}Season15`, name: `Heavy Metal (Chapter 2 Seasons 5 and 6, ${size})`, playlistId, playlistName: `Playlist_Heavy_${size}`, eventFlag: null, builds: [build1550, build1610], seasons: [15, 16],
      original: rotation1550Window("2021-03-02", "2021-03-07"), playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Only the heavy weapon variants in the loot (Playlist_Heavy_${size}, 15.50's).` })),
  ...[["Solo", 214, 1], ["Duos", 215, 2], ["Squads", 216, 4]].map(([size, playlistId, players]) => (
    { id: `classicLoot${size}`, name: `Classic Loot (${size})`, playlistId, playlistName: `Playlist_Classic_${size}`, eventFlag: null, builds: [build1550, build1640], seasons: [15, 16],
      original: rotation1550Window("2021-03-07", "2021-03-12"), playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Classic Battle Royale loot on the new island (Playlist_Classic_${size}, 15.50's).` })),
  // Finished in 15.50's paks, but no source has them out before Season 6: a host's switch. Comeback's Trios and Squads have one PlaylistId, 10059.
  ...[["Solo", 10058, 40, 1], ["Duos", 10060, 40, 2], ["Trios", 10059, 39, 3], ["Squads", 10059, 40, 4]].map(([size, playlistId, players, teamSize]) => (
    { id: `comeback${size}`, name: `Comeback (${size})`, playlistId, playlistName: `Playlist_Rebirth_${size}`, resultsByName: true, eventFlag: null, builds: [build1550, build1550], seasons: [15],
      playlistTeams: { maxTeamCount: players, maxTeamSize: teamSize, maxSquadSize: teamSize },
      teams: `${players} players, teams of ${teamSize}`, description: `Five lives, and better loot with each respawn, from Common up (Playlist_Rebirth_${size}, 15.50's).` })),
  ...[["Solo", 10092, 1], ["Duos", 10192, 2], ["Trios", 10792, 3], ["Squads", 10292, 4]].map(([size, playlistId, players]) => (
    { id: `floorIsLavaDisarmed${size}`, name: `The Floor Is Lava: Disarmed (${size})`, playlistId, playlistName: `Playlist_MeltDisarmed_${size}`, eventFlag: null, builds: [build1550, build1550], seasons: [15],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Rising lava, and no guns in the loot (Playlist_MeltDisarmed_${size}, 15.50's).` })),
  // 16.10's (CL-15913292): the same modes back in its paks, off by default. Still "[PH]" and not listed: Playlist_Phosphorus_*, Playlist_Bodyguard_Rumble and
  // _Squads_Respawn.
  ...[["Duos", 1179, 2], ["Trios", 1179, 3], ["Squads", 1177, 4]].map(([size, playlistId, players]) => (
    { id: `bodyguard${size}Season16`, name: `Bodyguard (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_Bodyguard_${size}`, resultsByName: true, eventFlag: null, builds: [build1610, build1610], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 players, teams of ${players}`, description: `Each team has a VIP: once theirs is eliminated the whole team is out (Playlist_Bodyguard_${size}, 16.10's).` })),
  ...[["Solo", 10091, 1], ["Duos", 10191, 2], ["Trios", 10791, 3], ["Squads", 10291, 4]].map(([size, playlistId, players]) => (
    { id: `floorIsLava${size}Season16`, name: `The Floor Is Lava (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_Melt_${size}`, eventFlag: null, builds: [build1610, build1610], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Lava rises from the lowest parts of the island: loot, gather materials and build up to stay above it (Playlist_Melt_${size}, 16.10's).` })),
  ...[["Solo", 10092, 1], ["Duos", 10192, 2], ["Trios", 10792, 3], ["Squads", 10292, 4]].map(([size, playlistId, players]) => (
    { id: `floorIsLavaDisarmed${size}Season16`, name: `The Floor Is Lava: Disarmed (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_MeltDisarmed_${size}`, eventFlag: null, builds: [build1610, build1610], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Rising lava, and no guns in the loot (Playlist_MeltDisarmed_${size}, 16.10's).` })),
  ...[["Solo", 10026, 1], ["Duos", 10027, 2], ["Trios", 10027, 3], ["Squads", 10028, 4]].map(([size, playlistId, players]) => (
    { id: `shockwave${size}Season16`, name: `Shockwave (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_PhosphorusWipeout_${size}`, resultsByName: true, eventFlag: null, builds: [build1610, build1610], seasons: [16],
      playlistTeams: { maxTeamCount: 5, maxTeamSize: players, maxSquadSize: players },
      teams: `5 Teams × ${players}`, description: `Weapons knock back instead of hurting; win three rounds in a small arena (Playlist_PhosphorusWipeout_${size}, 16.10's).` })),
  // 16.20's (CL-15987165). Team Up! on its days; 🟡 no source read has Epic running Comeback or Arsenal on 16.20, so they are the host's switches.
  // Playlist_50v50_ValetOff, 50v50 without cars, has its working title still and isn't listed.
  { id: "teamUpAloyLara", name: "Team Up! Aloy & Lara", playlistId: 34, playlistName: "Playlist_LeadAlloy_Duos", sharesId: true, playlistTag: "Athena.Playlist.LeadAlloy", eventFlag: null, builds: [build1620, build1620], seasons: [16],
    advertise: "New", defaultOn: true, original: teamUpWindow, playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "One of a duo is Aloy with her bow, the other Lara Croft with two pistols, and there are no other guns (Playlist_LeadAlloy_Duos, 16.20's)." },
  ...[["Solo", 10058, 40, 1], ["Duos", 10060, 40, 2], ["Trios", 10059, 39, 3], ["Squads", 10059, 40, 4]].map(([size, playlistId, players, teamSize]) => (
    { id: `comeback${size}Season16`, name: `Comeback (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_Rebirth_${size}`, resultsByName: true, eventFlag: null, builds: [build1620, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: players, maxTeamSize: teamSize, maxSquadSize: teamSize },
      teams: `${players} players, teams of ${teamSize}`, description: `Five lives, and better loot with each respawn, from Common up (Playlist_Rebirth_${size}, 16.20's).` })),
  { id: "arsenalSeason16", name: "Arsenal (Chapter 2 Season 6)", playlistId: 999, playlistName: "Playlist_Gungame_Reverse", eventFlag: null, builds: [build1620, build1640], seasons: [16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "16 players, each alone", description: "Every elimination gives a lesser weapon; the first through all of them wins (Playlist_Gungame_Reverse, 16.20's)." },
  // 16.30's (CL-16163563). The Floor Restores on its days; 🟡 no source read has Epic running the others on 16.30, so they are the host's switches. Not listed: its
  // Creator Showcase (Playlist_Creative_LTM_DAD_1 to _25), empty shells that Epic's own services filled, and Playlist_Phosphorus_*, _Bodyguard_Rumble and _Squads_Respawn, "[PH]" still.
  ...[["Solo", 56231, 1], ["Duos", 56232, 2], ["Squads", 56234, 4]].map(([size, playlistId, players]) => (
    { id: `floorRestores${size}`, name: `The Floor Restores (${size})`, playlistId, playlistName: `Playlist_Fluoride_${size}`, eventFlag: null, builds: [build1630, build1630], seasons: [16],
      advertise: "New", defaultOn: true, original: floorRestoresWindow, playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `No healing items: standing on the ground heals, so building high doesn't pay (Playlist_Fluoride_${size}, 16.30's).` })),
  ...[["Solo", 110, 1], ["Duos", 111, 2], ["Trios", 113, 3], ["Squads", 112, 4]].map(([size, playlistId, players]) => (
    { id: `groundGame${size}Season16`, name: `Ground Game (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_Ground_${size}`, eventFlag: null, builds: [build1630, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `No building: only the island's own cover (Playlist_Ground_${size}, 16.30's).` })),
  { id: "fogOfWarSquadsSeason16", name: "Fog of War (Chapter 2 Season 6, Squads)", playlistId: 262, playlistName: "Playlist_Sneaky_Squads", eventFlag: null, builds: [build1630, build1640], seasons: [16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "100 Teams × 4", description: "Dense fog and suppressed weapons: hits give back health and mark the target for the team, and crouching is faster (Playlist_Sneaky_Squads, 16.30's)." },
  { id: "arsenalSquadsSeason16", name: "Arsenal (Chapter 2 Season 6, Squads)", playlistId: 4999, playlistName: "Playlist_Gungame_Reverse_Squads", eventFlag: null, builds: [build1630, build1640], seasons: [16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "16 players, teams of 4", description: "Every elimination gives a lesser weapon; the first through all of them wins (Playlist_Gungame_Reverse_Squads, 16.30's)." },
  ...[["Solo", 1101, 1], ["Duos", 1102, 2], ["Trios", 1104, 3], ["Squads", 1103, 4]].map(([size, playlistId, players]) => (
    { id: `mandosBounty${size}Season16`, name: `Mando's Bounty (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_Vendetta_${size}`, playlistTag: "Athena.Playlist.Vendetta", eventFlag: null, builds: [build1630, build1630], seasons: [16],
      playlistTeams: { maxTeamCount: 48, maxTeamSize: players, maxSquadSize: players },
      teams: `48 players, teams of ${players}`, description: `Collect credits by eliminating your target or anyone else, with three lives; the Mandalorian hunts the leader (Playlist_Vendetta_${size}, 16.30's).` })),
  // The same modes as 16.10's, off by default as there.
  ...[["Duos", 1179, 2], ["Trios", 1179, 3], ["Squads", 1177, 4]].map(([size, playlistId, players]) => (
    { id: `bodyguard${size}1630`, name: `Bodyguard (16.30, ${size})`, playlistId, playlistName: `Playlist_Bodyguard_${size}`, resultsByName: true, eventFlag: null, builds: [build1630, build1630], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 players, teams of ${players}`, description: `Each team has a VIP: once theirs is eliminated the whole team is out (Playlist_Bodyguard_${size}, 16.30's).` })),
  ...[["Solo", 10091, 1], ["Duos", 10191, 2], ["Trios", 10791, 3], ["Squads", 10291, 4]].map(([size, playlistId, players]) => (
    { id: `floorIsLava${size}1630`, name: `The Floor Is Lava (16.30 and 16.40, ${size})`, playlistId, playlistName: `Playlist_Melt_${size}`, eventFlag: null, builds: [build1630, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Lava rises from the lowest parts of the island: loot, gather materials and build up to stay above it (Playlist_Melt_${size}, 16.30's).` })),
  ...[["Solo", 10092, 1], ["Duos", 10192, 2], ["Trios", 10792, 3], ["Squads", 10292, 4]].map(([size, playlistId, players]) => (
    { id: `floorIsLavaDisarmed${size}1630`, name: `The Floor Is Lava: Disarmed (16.30 and 16.40, ${size})`, playlistId, playlistName: `Playlist_MeltDisarmed_${size}`, eventFlag: null, builds: [build1630, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Rising lava, and no guns in the loot (Playlist_MeltDisarmed_${size}, 16.30's).` })),
  ...[["Solo", 10026, 1], ["Duos", 10027, 2], ["Trios", 10027, 3], ["Squads", 10028, 4]].map(([size, playlistId, players]) => (
    { id: `shockwave${size}1630`, name: `Shockwave (16.30, ${size})`, playlistId, playlistName: `Playlist_PhosphorusWipeout_${size}`, resultsByName: true, eventFlag: null, builds: [build1630, build1630], seasons: [16],
      playlistTeams: { maxTeamCount: 5, maxTeamSize: players, maxSquadSize: players },
      teams: `5 Teams × ${players}`, description: `Weapons knock back instead of hurting; win three rounds in a small arena (Playlist_PhosphorusWipeout_${size}, 16.30's).` })),
  // Lazar & Fresh's Super Knockback as a mode of the lobby. The cup's own playlists (tournamentSuperKnockback* below) need an event; the paks' _Test copies are the
  // same but for GameType BRLTM instead of BRArena and no bIsTournament. Epic ran the cup alone, and its page has no tile: a host's switch. The assets set
  // bEnforceFullSquadInUI, so a party must be full.
  ...[["Solo", 1278, 1], ["Duos", 1276, 2], ["Trios", 1282, 3], ["Squads", 1280, 4]].map(([size, playlistId, players]) => (
    { id: `superKnockback${size}`, name: `Lazar & Fresh's Super Knockback (${size})`, playlistId, playlistName: `Playlist_ShowdownTournament_Builder_${size}_Test`, playlistTag: "Athena.Playlist.Builder", eventFlag: null,
      builds: [build1550, build1550], seasons: [15], playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Weapons that launch and knock back, no fall damage and emotes that heal${players > 1 ? `; for full ${size.toLowerCase()}` : ""} (Playlist_ShowdownTournament_Builder_${size}_Test, 15.50's).` })),
  // 13.20's Summer Splash (above): a mode at a time, off by default as every rotation.
  { id: "fogOfWarSummerSplash", name: "Fog of War (Summer Splash, Solo)", playlistId: 260, playlistName: "Playlist_Sneaky_Solo", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-06", "2020-07-08"),
    teams: "100 Teams × 1", description: "Suppressed weapons and stealth: Summer Splash's 6 and 7 July 2020 (Playlist_Sneaky_Solo, 13.20's)." },
  { id: "highExplosivesSummerSplash", name: "High Explosives (Summer Splash, Squads)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-08", "2020-07-10"),
    teams: "100 Teams × 4", description: "Explosive weapons only: Summer Splash's 8 and 9 July 2020 (Playlist_HighExplosives_Squads, 13.20's)." },
  { id: "closeEncountersSummerSplashDuos", name: "Close Encounters (Summer Splash, Duos)", playlistId: 45, playlistName: "Playlist_Close_Duos", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-10", "2020-07-12"),
    teams: "100 Teams × 2", description: "Shotguns only, close quarters: Summer Splash's 10 and 11 July 2020 (Playlist_Close_Duos, 13.20's)." },
  { id: "closeEncountersSummerSplashSquads", name: "Close Encounters (Summer Splash, Squads)", playlistId: 46, playlistName: "Playlist_Close_Squads", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-12", "2020-07-14"),
    teams: "100 Teams × 4", description: "Shotguns only, close quarters: Summer Splash's 12 and 13 July 2020 (Playlist_Close_Squads, 13.20's)." },
  { id: "sniperShootoutSummerSplashSolo", name: "Sniper Shootout (Summer Splash, Solo)", playlistId: 39, playlistName: "Playlist_Snipers_Solo", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-14", "2020-07-16"),
    teams: "100 Teams × 1", description: "Sniper rifles only: Summer Splash's 14 and 15 July 2020 (Playlist_Snipers_Solo, 13.20's)." },
  { id: "sniperShootoutSummerSplashDuos", name: "Sniper Shootout (Summer Splash, Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-16", "2020-07-18"),
    teams: "100 Teams × 2", description: "Sniper rifles only: Summer Splash's 16 and 17 July 2020 (Playlist_Snipers_Duos, 13.20's)." },
  { id: "unvaultedSummerSplashDuos", name: "Unvaulted (Summer Splash, Duos)", playlistId: 331, playlistName: "Playlist_Unvaulted_Duos", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-18", "2020-07-20"),
    teams: "100 Teams × 2", description: "Only weapons and items vaulted in the standard modes: Summer Splash's 18 and 19 July 2020 (Playlist_Unvaulted_Duos, 13.20's)." },
  { id: "unvaultedSummerSplashSquads", name: "Unvaulted (Summer Splash, Squads)", playlistId: 332, playlistName: "Playlist_Unvaulted_Squads", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-20", "2020-07-22"),
    teams: "100 Teams × 4", description: "Only weapons and items vaulted in the standard modes: Summer Splash's 20 and 21 July 2020 (Playlist_Unvaulted_Squads, 13.20's)." },
  { id: "blitzSummerSplash", name: "Blitz! (Summer Splash, Solo)", playlistId: 36, playlistName: "Playlist_Blitz_Solo", eventFlag: null, builds: [build1320, build1340], seasons: [13],
    original: summerSplashWindow("2020-07-22", "2020-07-24"),
    teams: "100 Teams × 1", description: "A faster storm from the start and shorter waits between circles: Summer Splash's 22 and 23 July 2020 (Playlist_Blitz_Solo, 13.20's)." },
  // 12.21's Spy Games Operations (above; events/spygames.js gives their challenges). 🟡 Dropzone's live copy is taken to be the plain
  // Playlist_Rumble_Op (2 teams of 16), not the 12, 16 or 20 copies.
  { id: "operationDropzone", name: "Operation: Dropzone (Spy Games)", playlistId: 280, playlistName: "Playlist_Rumble_Op", playlistTag: "Athena.Playlist.Spygames", sharesId: true, eventFlag: null, builds: [build1221, build1261], seasons: [12], defaultOn: true,
    original: [...dropzone1221Window, ...operations1240Window], playlistTeams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "2 Teams × 16", description: "Two large teams fight to capture Intel from special supply drops, levelling up to unlock new Tech (weapons, items and abilities), respawning; Spy Games' first Operation (Playlist_Respawn_Op, 12.21's)." },
  { id: "operationKnockout", name: "Operation: Knockout (Spy Games)", playlistId: 24524, playlistName: "Playlist_Cobalt_Squads_P_Respawn", playlistTag: "Athena.Playlist.Spygames", eventFlag: null, builds: [build1221, build1261], seasons: [12], defaultOn: true,
    original: [...knockout1221Window, ...knockout1230Window, ...operations1240Window], playlistTeams: { maxTeamCount: 16, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "16 Teams × 4", description: "Sixty-four players in squads, respawning: Spy Games' Operation of Update v12.21 (Playlist_Cobalt_Squads_P_Respawn, 12.21's)." },
  // 12.40's Knockout Duos (above).
  { id: "operationKnockoutDuos", name: "Operation: Knockout Duos (Spy Games)", playlistId: 24524, playlistName: "Playlist_Cobalt_Duos_P_Respawn", playlistTag: "Athena.Playlist.Spygames", sharesId: true, eventFlag: null, builds: [build1240, build1261], seasons: [12], defaultOn: true,
    original: operations1240Window, playlistTeams: { maxTeamCount: 16, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "16 Teams × 2", description: "Thirty-two players in duos earn Intel in a four-round bracket battle, the team with the most eliminations moving on, respawning, Tech active: Spy Games' Knockout in pairs (Playlist_Cobalt_Duos_P_Respawn, 12.40's)." },
  // 12.50's Operation: Payload (above). Its UIDescription is the asset's.
  { id: "operationPayload", name: "Operation: Payload (Spy Games)", playlistId: 888, playlistName: "Playlist_Uranium_P", playlistTag: "Athena.Playlist.Spygames", eventFlag: null, builds: [build1250, build1261], seasons: [12], defaultOn: true,
    advertise: "New", original: payload1250Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 4 },
    teams: "2 Teams × 8", description: "Escort or stop the payload! Switch roles and choose Tech each round. Intel is granted at the end of each round (the asset's words): two teams of eight, Spy Games' third Operation (Playlist_Uranium_P, 12.50's). It needs real players on both teams: Core adds no bots to it." },
  // 12.60's Operation: Infiltration (above). Its UIDescription is the asset's. otherModeOn: 12.50's own Playlist_Infiltration is
  // Operation: Grotto (2 teams of 12, unfinished), so 12.50 never offers it under this entry's switch.
  { id: "operationInfiltration", name: "Operation: Infiltration (Spy Games)", playlistId: 1089, playlistName: "Playlist_Infiltration", playlistTag: "Athena.Playlist.Spygames", eventFlag: null, builds: [build1260, build1261], seasons: [12], defaultOn: true,
    otherModeOn: [build1250, build1250],
    advertise: "New", original: infiltration1260Window, playlistTeams: { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 4 },
    teams: "2 Teams × 8", description: "One team infiltrates the other team's base, fighting to extract Briefcases filled with Top Secret Intel; the Defending team guards the Case for the required time (the asset's words): two teams of eight, Spy Games' fourth Operation (Playlist_Infiltration, 12.60's)." },
  // 9.20 (CL-6822798, Update v9.20, 6 June 2019). Its 177 playlist assets are 9.10's (every one the same asset but
  // Creative's play-only playlists, Downtown Drop's, Playground V2's, the Fortnite_B_*_G, Lite_* and Gungame_Reverse
  // ones, none served) and 12 more: 7.40's Playlist_Sword_Solo, _Duos and _Squads back (335 to 337, the same names, ids
  // and sizes, "Sword Fight": "Treasure chests contain Epic or better weapons as well as the occasional Infinity Blade!"),
  // Update v9.21's Horde Rush (Playlist_Mash_Squads, 514, a later build's: not served), Playlist_Tutorial_1 and seven
  // Creative play-only playlists (35, Beach Assault, Puppy Hugs, Creative Map 16 to 100; no record of Epic running them on
  // 9.20). Its DefaultGame.ini's lobby is 9.10's. Update v9.20's rotation is Sword Fight, its team size not named: 🟡 Squads
  // by its Original dates (rotation920Window), as Season 7's run and the Fortnite Wiki's Sword Fight (Squads); Solo and
  // Duos by their switches. Off by default, as 9.20's lobby ships none of them.
  { id: "swordFightSeason9Squads", name: "Sword Fight (Season 9, Squads)", playlistId: 337, playlistName: "Playlist_Sword_Squads", eventFlag: null, builds: [build920, build941], seasons: [9],
    original: rotation920Window,
    teams: "100 Teams × 4", description: "Epic or better weapons in chests, now and then an Infinity Blade, a faster storm: Update v9.20's limited time mode rotation (Playlist_Sword_Squads, 9.20's)." },
  { id: "swordFightSeason9Solo", name: "Sword Fight (Season 9, Solo)", playlistId: 335, playlistName: "Playlist_Sword_Solo", eventFlag: null, builds: [build920, build941], seasons: [9],
    teams: "100 Teams × 1", description: "Epic or better weapons and the Infinity Blade in chests (Playlist_Sword_Solo, 9.20's)." },
  { id: "swordFightSeason9Duos", name: "Sword Fight (Season 9, Duos)", playlistId: 336, playlistName: "Playlist_Sword_Duos", eventFlag: null, builds: [build920, build941], seasons: [9],
    teams: "100 Teams × 2", description: "Epic or better weapons and the Infinity Blade in chests (Playlist_Sword_Duos, 9.20's)." },
  // 9.21 (CL-6922310, Update v9.21, 12 June 2019). Its 177 playlist assets are 9.20's, each the same asset (FModel against
  // 9.20's, all of its paks but the keyed pakchunk1007 and 1010), so Season 9's modes and Sword Fight run on, and its
  // DefaultGame.ini's lobby is 9.20's. Update v9.21's Horde Rush is Athena/Playlists/Mash/Playlist_Mash_Squads (PlaylistId
  // 514, "Horde Rush": "Fortnite Fiends are back on the island and angrier than ever! ..."; one team of 4, MaxPlayers 4,
  // EAthenaWinCondition::MutatorControlled, MashModifierDef and GameplayMod_DeimosAI, the Deimos_PlanB_Gameplay and
  // Athena_Mash_POIs levels, MissionGen_Mash, Athena_AI_Settings_Mash and its own loot, game data and resource rates;
  // Athena.Playlist.Mash, its challenges' context: events/horderush.js). 9.20's paks already hold the asset, but Epic ran it
  // from 9.21, and Update v9.21's notes introduce it, so it is 9.21's alone. Epic turned it on from the calendar, not the
  // shipped lobby; it is the build's event playlist, as 8.51's Unvaulting, so it is on by default, and by its Original
  // dates from 13 to 19 June (hordeRushWindow). Its tile is Epic's 09BR_LTM_HordeRush_Mode_Tile (playlistimages.js, #446). Its matches
  // take no player bots (matchmaking/botmodes.js noBotModes): the squad plays the mode's own Fiends.
  { id: "hordeRush", name: "Horde Rush", playlistId: 514, playlistName: "Playlist_Mash_Squads", playlistTag: "Athena.Playlist.Mash", eventFlag: null, builds: [build921, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: hordeRushWindow,
    teams: "1 Team × 4", description: "A squad against the Fiends: defend each location, chase score multipliers, special chests and combos, travel across the map and take down the Final Boss to win; respawns until the last stage (Playlist_Mash_Squads, 9.21's)." },
  // 9.30 (CL-7095426, Update v9.30, 18 June 2019, and its content updates of 25 June, 2 and 9 July, which 9.30's paks hold:
  // the 14 Days of Summer's quests and modes, the Air Strike's challenge). Its 237 playlist assets are 9.21's (the same scan;
  // all its keyed paks but pakchunk1011) with 9.21's Solid Gold playlists now "The Blues" (Playlist_SolidGold_* keep their
  // names and ids with MissionGen_Blue and "All weapon drops are Rare": Solid Gold (Season 9) stops at 9.21), and 60 more:
  // the 14 Days of Summer's modes (Bison, Tag, Care, Paradise, Swap, Beagles, Heavy, Pow, Strategic, Behind, Race and Tank,
  // Rumble's Playlist_Respawn_Solo, _Duos and _Squads, Team Rumble: Siphon's Playlist_Respawn_20_Sif back and _Lava), and
  // Automatics, The Blues, Purple Reign, Chameleon (Playlist_ChaCha) and the Deimos_*Show tournament playlists, which no
  // source has Epic running on 9.30 (not served). Its DefaultGame.ini's lobby is 9.21's, so Season 9's modes run on.
  // The 14 Days of Summer's rotation (the Fortnite Wiki's, summerDay above): each mode on by default, as 7.10's 14 Days of
  // Fortnite's, and by its day when Original dates is on. Team Rumble (280) is Season 9's core mode (above) and Wick's Bounty
  // (Duos) its own entry (days 4 to 6); the wiki's table gives the team sizes the rotation doesn't; Day 1's Tag! is in both
  // of its playlists, Day 13's Storm Chasers in Playlist_Race (20 players; 🟡 _12 and _16 are the same mode for fewer).
  // Then Content Update v9.30 #3's rotation (rotation930Window), off by default as Season 9's others: High Explosives Squads,
  // Sneaky Silencers Solo, Classic Squads, Catch Squads and Blitz Squads; its Solid Gold Duos isn't served (9.30's
  // Playlist_SolidGold_Duos is The Blues).
  { id: "teamSplashdown", name: "Team Splashdown", playlistId: 1039, playlistName: "Playlist_Bison_Respawn", eventFlag: null, builds: [build930, build930], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(1),
    teams: "2 Teams × 20", description: "Two large teams with only water balloons, respawning, the first to the eliminations goal wins: the 14 Days of Summer's day 1 (Playlist_Bison_Respawn, 9.30's)." },
  { id: "tagSquads", name: "Tag! (Squads)", playlistId: 1029, playlistName: "Playlist_Tag_Squads", eventFlag: null, builds: [build930, build930], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(1),
    teams: "2 Teams × 40", description: "Team It pickaxes Not Team It's players over to the red team; avoid them to win: the 14 Days of Summer's day 1 (Playlist_Tag_Squads, 9.30's)." },
  { id: "tagSolo", name: "Tag! (Solo)", playlistId: 1028, playlistName: "Playlist_Tag_Solo", eventFlag: null, builds: [build930, build930], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(1),
    teams: "2 Teams × 40", description: "Tag! for parties of one: the 14 Days of Summer's day 1 (Playlist_Tag_Solo, 9.30's)." },
  { id: "useWithCareDuos", name: "Use With Care (Duos)", playlistId: 1009, playlistName: "Playlist_Care_Duos", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(2),
    teams: "100 Teams × 2", description: "Building materials at the start and no way to gain more: the 14 Days of Summer's day 2 (Playlist_Care_Duos, 9.30's)." },
  { id: "teamRumbleSiphon", name: "Team Rumble: Siphon", playlistId: 1023, playlistName: "Playlist_Respawn_20_Sif", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: [...summerDay(3, 4), ...summerDay(9, 2)],
    teams: "2 Teams × 20", description: "Team Rumble where eliminations give health and shield: the 14 Days of Summer's days 3 to 6, 9 and 10 (Playlist_Respawn_20_Sif, back in 9.30's paks)." },
  { id: "buildersParadiseSquads", name: "Builder's Paradise (Squads)", playlistId: 1013, playlistName: "Playlist_Paradise_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(3),
    teams: "100 Teams × 4", description: "Player-built structures far tougher, more resources and neutral editing: the 14 Days of Summer's day 3 (Playlist_Paradise_Squads, 9.30's)." },
  { id: "loadoutSwapSquads", name: "Loadout Swap (Squads)", playlistId: 1043, playlistName: "Playlist_Swap_Squads_Respawn", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(6),
    teams: "48 Teams × 4", description: "Everyone's loadout switches over time, respawning, the most eliminations wins: the 14 Days of Summer's day 6 (Playlist_Swap_Squads_Respawn, 9.30's)." },
  { id: "headshotsDuos", name: "Headshots Only (Duos)", playlistId: 1026, playlistName: "Playlist_Beagles_Duos", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(7),
    teams: "100 Teams × 2", description: "Only headshots deal damage: the 14 Days of Summer's day 7 (Playlist_Beagles_Duos, 9.30's)." },
  { id: "heavyMetalSquads", name: "Heavy Metal (Squads)", playlistId: 372, playlistName: "Playlist_Heavy_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(8),
    teams: "100 Teams × 4", description: "Only the Heavy weapon variants in the loot: the 14 Days of Summer's day 8 (Playlist_Heavy_Squads, 9.30's)." },
  { id: "powerUpSolo", name: "Power Up (Solo)", playlistId: 1005, playlistName: "Playlist_Pow_Solo", eventFlag: null, builds: [build930, build930], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(9),
    teams: "40 Teams × 1", description: "Respawning at first with shield items raising the maximum shield, then last one standing: the 14 Days of Summer's day 9 (Playlist_Pow_Solo, 9.30's)." },
  { id: "strategicStructuresSquads", name: "Strategic Structures (Squads)", playlistId: 1038, playlistName: "Playlist_Strategic_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(10),
    teams: "100 Teams × 4", description: "Tougher stone and metal walls, lower resource caps and farming rates: the 14 Days of Summer's day 10 (Playlist_Strategic_Squads, 9.30's)." },
  { id: "teamRumbleLava", name: "Team Rumble: Lava", playlistId: 1001, playlistName: "Playlist_Respawn_20_Lava", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(11),
    teams: "2 Teams × 20", description: "Team Rumble with dangerous lava rising: the 14 Days of Summer's day 11 (Playlist_Respawn_20_Lava, 9.30's)." },
  { id: "leaveNoneBehindDuos", name: "Leave None Behind (Duos)", playlistId: 1018, playlistName: "Playlist_Behind_Duos", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(11),
    teams: "100 Teams × 2", description: "A slurp effect while the teammate is up, lost while one is down: the 14 Days of Summer's day 11 (Playlist_Behind_Duos, 9.30's)." },
  { id: "rumbleSquads", name: "Rumble (Squads)", playlistId: 283, playlistName: "Playlist_Respawn_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(12),
    teams: "48 Teams × 4", description: "Respawning squads, the first to the eliminations goal wins: the 14 Days of Summer's day 12 (Playlist_Respawn_Squads, 9.30's)." },
  { id: "stormChasers", name: "Storm Chasers: Surfin'", playlistId: 1024, playlistName: "Playlist_Race", eventFlag: null, builds: [build930, build930], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(13),
    teams: "20 Teams × 2", description: "Surfboards from the Battle Bus and impulse grenades to bounce the others into the storm: the 14 Days of Summer's day 13 (Playlist_Race, 9.30's)." },
  { id: "tankBattleSquads", name: "Tank Battle (Squads)", playlistId: 1016, playlistName: "Playlist_Tank_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    advertise: "New", defaultOn: true, original: summerDay(14),
    teams: "100 Teams × 4", description: "Far more health and shield, healing items replaced by siphon: the 14 Days of Summer's day 14 (Playlist_Tank_Squads, 9.30's)." },
  // 9.40's and 9.41's Final Showdown (events/finalshowdown.js). Their Playlist_Music_* (321 to 325) are 8.51's by the playlist dumps' chain
  // (9.00's to 10.31's assets keep the ids, names and sizes; 10.40 makes them The End's), and Epic's page of 29 October 2019 names the event's tile
  // for them (services/content/playlistimages.js). 🟡 Which of the five Epic ran isn't recorded: Playlist_Music_Highest, as 8.51's. The event plays in
  // every Battle Royale match but Creative's and Playground's, so this playlist isn't needed for it, and it was never run on Core: off by default,
  // and it doesn't take the lobby over during the event (events/eventplaylists.js).
  { id: "finalShowdown", name: "The Final Showdown", playlistId: 325, playlistName: "Playlist_Music_Highest", eventFlag: null, builds: [build940, build941], seasons: [9], ownBuildsOnly: true,
    original: null,
    teams: "2 Teams × 50", description: "Season 9's live event, the mech against the monster, in a playlist of its own. Turning it on doesn't start the event: its times are on the Events page, and it plays in the regular modes too (Playlist_Music_Highest, 9.40's)." },
  { id: "highExplosivesSeason9Squads", name: "High Explosives (Season 9, Squads)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    original: rotation930Window,
    teams: "100 Teams × 4", description: "Explosive weapons only: Content Update v9.30 #3's limited time rotation (Playlist_HighExplosives_Squads, 9.30's)." },
  { id: "sneakySilencersSeason9Solo", name: "Sneaky Silencers (Season 9, Solo)", playlistId: 260, playlistName: "Playlist_Sneaky_Solo", eventFlag: null, builds: [build930, build941], seasons: [9],
    original: rotation930Window,
    teams: "100 Teams × 1", description: "Nighttime fighting with silenced weapons: Content Update v9.30 #3's limited time rotation (Playlist_Sneaky_Solo, 9.30's)." },
  { id: "classicSeason9Squads", name: "Classic (Season 9, Squads)", playlistId: 216, playlistName: "Playlist_Classic_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    original: rotation930Window,
    teams: "100 Teams × 4", description: "Only the weapons and items of seasons one and two: Content Update v9.30 #3's limited time rotation (Playlist_Classic_Squads, 9.30's)." },
  { id: "catchSeason9Squads", name: "Catch! (Season 9, Squads)", playlistId: 342, playlistName: "Playlist_Toss_Squads", eventFlag: null, builds: [build930, build941], seasons: [9],
    original: rotation930Window,
    teams: "100 Teams × 4", description: "No guns, only grenades and other thrown items: Content Update v9.30 #3's limited time rotation (Playlist_Toss_Squads, 9.30's)." },
  { id: "blitzSeason9Squads", name: "Blitz! (Season 9, Squads)", playlistId: 19, playlistName: "Playlist_Blitz_Squad", eventFlag: null, builds: [build930, build941], seasons: [9],
    original: rotation930Window,
    teams: "100 Teams × 4", description: "A faster storm from the start and shorter waits between circles: Content Update v9.30 #3's limited time rotation (Playlist_Blitz_Squad, 9.30's)." },
  // Season 8's Arena (Core-Backend #420, tournaments/arena.js): Update v8.20's "Arena Game Mode (Solo & Duos)", on the Pop-Up
  // Cups' Playlist_ShowdownAlt_Solo and _Duos (58074, 58075), which 8.20's to 8.51's paks name "Arena" ("Prove your skill in
  // this competitive mode! During each match, you'll earn Hype ..."; bIsTournament, bUseMultidivisionQueues, full parties).
  // No lobby mode (arena): the events service's Arena events put the tile in the mode select, and a ticket for one is taken
  // for the division the player holds (services/matchmaking/ticket.js). Its switch (on by default, #423) shows or hides the
  // tile: a hidden mode's event stays out of the events download (tournaments/arena.js). Season 9 keeps it (#442): 9.00's to
  // 9.20's paks hold the same two playlists (58074, 58075, "Arena", ArenaScoringHUD in the match), and 9.00 on serve
  // Season 9's events and Hype, apart from Season 8's (tournaments/arena.js arenaSeasonOf).
  // Season X (Core-Backend #462): Update v10.00's "Season kicks off with Solos and Trios Arena. Hype will be reset ... 10
  // Divisions" (Epic's v10.00 patch notes). Its Solo is the same Playlist_ShowdownAlt_Solo (58074, "Arena", DivisionLoading;
  // 10.30's tagged Athena.Playlist.Arena.Solo), its Trios 7.40's Playlist_ShowdownAlt_Trios (58078, full trios; 10.30's
  // tagged Athena.Playlist.Arena.Trios), and Duos left the Arena (🟡 the patch notes of 10.00 to 10.40 name no Duos Arena,
  // though Epic's content page of 13 October 2019 still has an arena_duos tile). 10.00 to 10.40 serve Season X's events, ten
  // divisions and Hype (tournaments/arena.js).
  // Chapter 2 Season 1 (Core-Backend #479): Epic's "What's New for Competitive in Chapter 2" (October 2019): a full Hype
  // reset, Squads Arena at launch and Solo Arena too. 11.00's paks (CL-9603448) agree: Playlist_ShowdownAlt_Solo (58074) and
  // _Squads (58076, MaxTeamSize 4, bEnforceFullSquadInUI) are "Arena" with the DivisionLoading screen, while _Trios (58078)
  // is back to "Tournament" with ShowdownLoading. Its _Duos (58075) still reads "Arena", as it did on 10.00 to 10.40 without
  // a Duos Arena; 🟡 no source puts Duos in the Arena at Chapter 2's launch (Epic's Season 11 tile set has a Duos tile, from
  // later in the season), so 11.00 serves Solo and Squads. 11.00 serves Season 11's events and Hype (tournaments/arena.js).
  { id: "arenaSolo", name: "Arena (Solo)", playlistId: 58074, playlistName: "Playlist_ShowdownAlt_Solo", eventFlag: null, builds: [build820, build1640], seasons: [8, 9, 10, 11, 12, 13, 14, 15, 16], arena: true, defaultOn: true,
    teams: "100 Teams × 1", description: "Seasons 8, 9, X and Chapter 2 Season 1's Arena: Hype for placements and eliminations, divisions from the Open League to the Champion League (seven, from Season X ten), each season's Hype its own (Playlist_ShowdownAlt_Solo, 8.20's)." },
  { id: "arenaDuos", name: "Arena (Duos)", playlistId: 58075, playlistName: "Playlist_ShowdownAlt_Duos", eventFlag: null, builds: [build820, build941], seasons: [8, 9], arena: true, defaultOn: true,
    teams: "100 Teams × 2", description: "Seasons 8 and 9's Arena in duos, for full duos (Playlist_ShowdownAlt_Duos, 8.20's)." },
  { id: "arenaTrios", name: "Arena (Trios)", playlistId: 58078, playlistName: "Playlist_ShowdownAlt_Trios", eventFlag: null, builds: [build10000, build1040], seasons: [10], arena: true, defaultOn: true,
    teams: "33 Teams × 3", description: "Season X's Arena in trios, for full trios (Playlist_ShowdownAlt_Trios, 7.40's)." },
  { id: "arenaSquads", name: "Arena (Squads)", playlistId: 58076, playlistName: "Playlist_ShowdownAlt_Squads", eventFlag: null, builds: [build11000, build1550], seasons: [11, 12, 13, 14, 15], arena: true, defaultOn: true,
    teams: "25 Teams × 4", description: "Chapter 2 Season 1's Arena in squads, for full squads (Playlist_ShowdownAlt_Squads, 11.00's)." },
  // Chapter 2 Season 6's Arena (16.00, CL-15685441) is Solo, Duos and Trios by a guide of 5 April 2021 (tournaments/arena.js), without Squads.
  // 16.00's paks still name _Squads "Arena" with DivisionLoading and _Trios "Tournament" with ShowdownLoading, as 15.50's do.
  { id: "arenaDuosSeason16", name: "Arena (Chapter 2 Season 6, Duos)", playlistId: 58075, playlistName: "Playlist_ShowdownAlt_Duos", eventFlag: null, builds: [build1600, build1640], seasons: [16], arena: true, defaultOn: true,
    teams: "50 Teams × 2", description: "Chapter 2 Season 6's Arena in duos, for full duos (Playlist_ShowdownAlt_Duos, 16.00's)." },
  { id: "arenaTriosSeason16", name: "Arena (Chapter 2 Season 6, Trios)", playlistId: 58078, playlistName: "Playlist_ShowdownAlt_Trios", eventFlag: null, builds: [build1600, build1640], seasons: [16], arena: true, defaultOn: true, playlistTeams: { maxTeamCount: 99, maxTeamSize: 3, maxSquadSize: 3 },
    teams: "33 Teams × 3", description: "Chapter 2 Season 6's Arena in trios, for full trios (Playlist_ShowdownAlt_Trios, 16.00's)." },
  // Season 8's in-game tournaments (Core-Backend #421): 8.20's paks add Athena/Playlists/Showdown/Tournament's
  // Playlist_ShowdownTournament_Solo, _Duos and _Squads (58082 to 58084, "Tournament": bIsTournament, MinPlayers 100,
  // ShowdownLoading and ShowdownScoringHUD, full parties; 8.30's to 8.51's are 8.20's; 8.51's add the tag Athena.Playlist.Tournament), the Season 8 cups' (Update v8.20's
  // Luxe Cup, "Duos Game Mode"; Update v8.40's and v8.50's Fortnite World Cup Online Opens), while the Pop-Up Cups'
  // ShowdownAlt playlists are the Arena's (above). In-game tournaments' as 6.10's Showdown ones (tournaments/store.js):
  // an admin panel event of one is listed in the Events tab of 8.20 to 8.51 (tournaments/showdown.js).
  { id: "tournamentS8Solo", name: "Tournament (Season 8, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build820, build851], seasons: [8], tournament: true,
    teams: "100 Teams × 1", description: "Season 8's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 8.20's)." },
  { id: "tournamentS8Duos", name: "Tournament (Season 8, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build820, build851], seasons: [8], tournament: true,
    teams: "100 Teams × 2", description: "Season 8's in-game tournaments' Duos playlist, for full duos: the Luxe Cup's and the Online Opens' (Playlist_ShowdownTournament_Duos, 8.20's)." },
  { id: "tournamentS8Squads", name: "Tournament (Season 8, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build820, build851], seasons: [8], tournament: true,
    teams: "100 Teams × 4", description: "Season 8's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 8.20's)." },
  // Season 9's in-game tournaments (Core-Backend #442): 9.00's to 9.20's paks keep the three (58082 to 58084, 8.51's, with
  // Athena.Playlist.Tournament), the Season 9 cups' (the Fortnite World Cup Online Opens' later weeks). An admin panel event
  // of one is listed in the Events tab of 9.00 to 9.20, beside Season 9's Arena, as on 8.20 to 8.51.
  { id: "tournamentS9Solo", name: "Tournament (Season 9, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build900, build941], seasons: [9], tournament: true,
    teams: "100 Teams × 1", description: "Season 9's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 9.00's)." },
  { id: "tournamentS9Duos", name: "Tournament (Season 9, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build900, build941], seasons: [9], tournament: true,
    teams: "100 Teams × 2", description: "Season 9's in-game tournaments' Duos playlist, for full duos: the Online Opens' (Playlist_ShowdownTournament_Duos, 9.00's)." },
  { id: "tournamentS9Squads", name: "Tournament (Season 9, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build900, build941], seasons: [9], tournament: true,
    teams: "100 Teams × 4", description: "Season 9's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 9.00's)." },
  // Season X's in-game tournaments (Core-Backend #465): 10.00's to 10.40's paks keep the three (58082 to 58084), and 10.10's
  // add Playlist_ShowdownTournament_Trios (58085, "Tournament", bIsTournament, MaxTeamSize 3, MaxPlayers 99, full parties,
  // Athena.Playlist.Tournament; 10.40's asset). 10.40's Compete tab (UFortShowdownScreen, its tile list 0xffff8008966504D0
  // from the image base 0xffff8008929c0000) lists every downloaded event but those with a window whose metadata has a
  // divisionRank (0xffff8008942A5C40): the Arena is never a Compete tile, only these events are. Without them Season X had
  // no event the tab could list, and it showed its Overlay_NoTournamentContent ("trouble retrieving data from the Events
  // Neural Network", ShowdownScreen's switch on an empty ScrollBox_TournamentList). An admin panel event of one is listed in
  // the Compete tab of 10.00 to 10.40, as on 8.20 to 9.41.
  { id: "tournamentS10Solo", name: "Tournament (Season X, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build10000, build1040], seasons: [10], tournament: true,
    teams: "100 Teams × 1", description: "Season X's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 10.00's)." },
  { id: "tournamentS10Duos", name: "Tournament (Season X, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build10000, build1040], seasons: [10], tournament: true,
    teams: "100 Teams × 2", description: "Season X's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 10.00's)." },
  { id: "tournamentS10Squads", name: "Tournament (Season X, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build10000, build1040], seasons: [10], tournament: true,
    teams: "100 Teams × 4", description: "Season X's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 10.00's)." },
  { id: "tournamentS10Trios", name: "Tournament (Season X, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build1010, build1040], seasons: [10], tournament: true,
    teams: "33 Teams × 3", description: "Season X's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 10.10's)." },
  // Chapter 2 Season 1's in-game tournaments (Core-Backend #487): 11.00's to 11.20's paks still hold Athena/Playlists/
  // Showdown/Tournament's four assets, and 11.00's and 11.20's gameservers load each of them (FortPlaylistManager's
  // "Adding Playlist: Playlist_ShowdownTournament_..."). 11.20's own dump (CL-10297577, its 282 playlist assets) has
  // Playlist_ShowdownTournament_Solo 58082 (100 teams of 1, MinPlayers and MaxPlayers 100), _Duos 58083 (100 teams of 2),
  // _Squads 58084 (100 teams of 4) and _Trios 58085 (99 players, MinPlayers 90: 33 teams of 3), each bIsTournament,
  // bEnforceFullSquadInUI and EnforceSquadFill, the season's cups'. An admin panel event of one is listed in the Compete
  // tab of 11.00 to 11.20, beside Season 11's Arena, as Season X's were on 10.00 to 10.40.
  { id: "tournamentS11Solo", name: "Tournament (Chapter 2 Season 1, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build11000, build1150], seasons: [11], tournament: true,
    teams: "100 Teams × 1", description: "Chapter 2 Season 1's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 11.20's)." },
  { id: "tournamentS11Duos", name: "Tournament (Chapter 2 Season 1, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build11000, build1150], seasons: [11], tournament: true,
    teams: "100 Teams × 2", description: "Chapter 2 Season 1's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 11.20's)." },
  { id: "tournamentS11Squads", name: "Tournament (Chapter 2 Season 1, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build11000, build1150], seasons: [11], tournament: true,
    teams: "100 Teams × 4", description: "Chapter 2 Season 1's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 11.20's)." },
  { id: "tournamentS11Trios", name: "Tournament (Chapter 2 Season 1, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build11000, build1150], seasons: [11], tournament: true,
    teams: "33 Teams × 3", description: "Chapter 2 Season 1's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 11.20's)." },
  // Chapter 2 Season 2's in-game tournaments (Core-Backend #517): 12.00's to 12.21's paks keep the four assets (12.10's, FModel:
  // Playlist_ShowdownTournament_Duos 58083, 100 teams of 2; _Trios 58085, 99 players in threes; each bIsTournament and
  // bEnforceFullSquadInUI), and 12.10's client loads all four ("Adding Playlist: Playlist_ShowdownTournament_..."). Without
  // them 12.x had no tournament playlist, so no event could be a Compete tile (tournaments/epicseason.js).
  { id: "tournamentS12Solo", name: "Tournament (Chapter 2 Season 2, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build1200, build1261], seasons: [12], tournament: true,
    teams: "100 Teams × 1", description: "Chapter 2 Season 2's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 12.10's)." },
  { id: "tournamentS12Duos", name: "Tournament (Chapter 2 Season 2, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build1200, build1261], seasons: [12], tournament: true,
    teams: "100 Teams × 2", description: "Chapter 2 Season 2's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 12.10's)." },
  { id: "tournamentS12Squads", name: "Tournament (Chapter 2 Season 2, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build1200, build1261], seasons: [12], tournament: true,
    teams: "100 Teams × 4", description: "Chapter 2 Season 2's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 12.10's)." },
  { id: "tournamentS12Trios", name: "Tournament (Chapter 2 Season 2, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build1200, build1261], seasons: [12], tournament: true,
    teams: "33 Teams × 3", description: "Chapter 2 Season 2's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 12.10's)." },
  // Chapter 2 Season 3's: 13.00's paks keep the four assets (Playlist_ShowdownTournament_Solo to _Trios, 58082 to 58085, in its
  // playlist dump with 12.61's ids and sizes; _Trios' UIDisplayName "Tournament").
  { id: "tournamentS13Solo", name: "Tournament (Chapter 2 Season 3, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build1300, build1340], seasons: [13], tournament: true,
    teams: "100 Teams × 1", description: "Chapter 2 Season 3's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 13.00's)." },
  { id: "tournamentS13Duos", name: "Tournament (Chapter 2 Season 3, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build1300, build1340], seasons: [13], tournament: true,
    teams: "100 Teams × 2", description: "Chapter 2 Season 3's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 13.00's)." },
  { id: "tournamentS13Squads", name: "Tournament (Chapter 2 Season 3, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build1300, build1340], seasons: [13], tournament: true,
    teams: "100 Teams × 4", description: "Chapter 2 Season 3's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 13.00's)." },
  { id: "tournamentS13Trios", name: "Tournament (Chapter 2 Season 3, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build1300, build1340], seasons: [13], tournament: true,
    teams: "33 Teams × 3", description: "Chapter 2 Season 3's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 13.00's)." },
  // Chapter 2 Season 4's: 14.00's paks keep the four with 13.40's ids and sizes.
  { id: "tournamentS14Solo", name: "Tournament (Chapter 2 Season 4, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build1400, build1460], seasons: [14], tournament: true,
    teams: "100 Teams × 1", description: "Chapter 2 Season 4's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 14.00's)." },
  { id: "tournamentS14Duos", name: "Tournament (Chapter 2 Season 4, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build1400, build1460], seasons: [14], tournament: true,
    teams: "100 Teams × 2", description: "Chapter 2 Season 4's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 14.00's)." },
  { id: "tournamentS14Squads", name: "Tournament (Chapter 2 Season 4, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build1400, build1460], seasons: [14], tournament: true,
    teams: "100 Teams × 4", description: "Chapter 2 Season 4's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 14.00's)." },
  { id: "tournamentS14Trios", name: "Tournament (Chapter 2 Season 4, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build1400, build1460], seasons: [14], tournament: true,
    teams: "33 Teams × 3", description: "Chapter 2 Season 4's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 14.00's)." },
  // The Marvel Knockout Super Series' (its first, the Daredevil Cup, 14 October 2020): Marvel Knockout in Trios.
  { id: "tournamentS14KnockoutTrios", name: "Tournament (Marvel Knockout, Trios)", playlistId: 1777, playlistName: "Playlist_ShowdownTournament_CobaltHT_Trios", eventFlag: null, builds: [build1430, build1460], seasons: [14], tournament: true,
    teams: "16 Teams × 3", description: "The Marvel Knockout Super Series' playlist, for full trios (Playlist_ShowdownTournament_CobaltHT_Trios, 14.30's)." },
  { id: "tournamentS14KnockoutDuos", name: "Tournament (Marvel Knockout, Duos)", playlistId: 1778, playlistName: "Playlist_ShowdownTournament_CobaltHT_Duos", eventFlag: null, builds: [build1440, build1460], seasons: [14], tournament: true,
    teams: "16 Teams × 2", description: "The Marvel Knockout Super Series' playlist, for full duos (Playlist_ShowdownTournament_CobaltHT_Duos, 14.40's)." },
  // Lachlan's Pickaxe Frenzy, the cup of 8 November 2020 (GameFeatures/LTM/Nickel): bIsTournament, full parties and the tournaments' loading screen, so
  // it needs an event of the Compete tab, not a place in the mode list. 🟡 That a tournament's playlist is off there without one was read in 6.10
  // (tournaments/showdown.js), not in 14.50.
  { id: "tournamentS14PickaxeFrenzy", name: "Tournament (Lachlan's Pickaxe Frenzy, Trios)", playlistId: 1086, playlistName: "Playlist_Nickel_Trios", eventFlag: null, builds: [build1450, build1460], seasons: [14], tournament: true,
    teams: "33 Teams × 3", description: "Pickaxes instead of guns: hits siphon health and dancing heals; for full trios (Playlist_Nickel_Trios, 14.50's)." },
  // Chapter 2 Season 5's: 15.00's paks keep the four.
  { id: "tournamentS15Solo", name: "Tournament (Chapter 2 Season 5, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build1500, build1550], seasons: [15], tournament: true,
    teams: "100 Teams × 1", description: "Chapter 2 Season 5's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 15.00's)." },
  { id: "tournamentS15Duos", name: "Tournament (Chapter 2 Season 5, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build1500, build1550], seasons: [15], tournament: true,
    teams: "100 Teams × 2", description: "Chapter 2 Season 5's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 15.00's)." },
  { id: "tournamentS15Squads", name: "Tournament (Chapter 2 Season 5, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build1500, build1550], seasons: [15], tournament: true,
    teams: "100 Teams × 4", description: "Chapter 2 Season 5's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 15.00's)." },
  { id: "tournamentS15Trios", name: "Tournament (Chapter 2 Season 5, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build1500, build1550], seasons: [15], tournament: true,
    teams: "33 Teams × 3", description: "Chapter 2 Season 5's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 15.00's)." },
  // Chapter 2 Season 6's: 16.00's paks keep the four.
  { id: "tournamentS16Solo", name: "Tournament (Chapter 2 Season 6, Solo)", playlistId: 58082, playlistName: "Playlist_ShowdownTournament_Solo", eventFlag: null, builds: [build1600, build1640], seasons: [16], tournament: true,
    teams: "100 Teams × 1", description: "Chapter 2 Season 6's in-game tournaments' Solo playlist (Playlist_ShowdownTournament_Solo, 16.00's)." },
  { id: "tournamentS16Duos", name: "Tournament (Chapter 2 Season 6, Duos)", playlistId: 58083, playlistName: "Playlist_ShowdownTournament_Duos", eventFlag: null, builds: [build1600, build1640], seasons: [16], tournament: true,
    teams: "100 Teams × 2", description: "Chapter 2 Season 6's in-game tournaments' Duos playlist, for full duos (Playlist_ShowdownTournament_Duos, 16.00's)." },
  { id: "tournamentS16Squads", name: "Tournament (Chapter 2 Season 6, Squads)", playlistId: 58084, playlistName: "Playlist_ShowdownTournament_Squads", eventFlag: null, builds: [build1600, build1640], seasons: [16], tournament: true,
    teams: "100 Teams × 4", description: "Chapter 2 Season 6's in-game tournaments' Squads playlist, for full squads (Playlist_ShowdownTournament_Squads, 16.00's)." },
  { id: "tournamentS16Trios", name: "Tournament (Chapter 2 Season 6, Trios)", playlistId: 58085, playlistName: "Playlist_ShowdownTournament_Trios", eventFlag: null, builds: [build1600, build1640], seasons: [16], tournament: true,
    teams: "33 Teams × 3", description: "Chapter 2 Season 6's in-game tournaments' Trios playlist, for full trios (Playlist_ShowdownTournament_Trios, 16.00's)." },
  // Lazar & Fresh's Super Knockback, the cup of 3 March 2021 in Duos; the other sizes are in the paks alone. The _Test copies have the same rules.
  ...[["Duos", 1275, 2], ["Solo", 1277, 1], ["Squads", 1279, 4], ["Trios", 1281, 3]].map(([size, playlistId, players]) => (
    { id: `tournamentSuperKnockback${size}`, name: `Tournament (Super Knockback, ${size})`, playlistId, playlistName: `Playlist_ShowdownTournament_Builder_${size}`, eventFlag: null, builds: [build1550, build1550], seasons: [15], tournament: true,
      teams: `100 Teams × ${players}`, description: `Lazar & Fresh's Super Knockback: impact-powered weapons and flight (Playlist_ShowdownTournament_Builder_${size}, 15.50's).` })),
  // 🟡 No source has a cup on these in March 2021: Grefg's was 15.20's, in January (tournaments/store.js, #625).
  ...[["Solo", 100911, 1], ["Duos", 101911, 2], ["Squads", 102911, 4], ["Trios", 107911, 3]].map(([size, playlistId, players]) => (
    { id: `tournamentFloorIsLava${size}`, name: `Tournament (The Floor Is Lava, ${size})`, playlistId, playlistName: `Playlist_ShowdownTournament_MeltBase_${size}`, eventFlag: null, builds: [build1550, build1550], seasons: [15], tournament: true,
      teams: `100 Teams × ${players}`, description: `The Floor Is Lava's in-game tournament playlist (Playlist_ShowdownTournament_MeltBase_${size}, 15.50's).` })),
  // 7.00's Creative (PongooDev/CoreV2#471): Athena/Playlists/Creative/Playlist_PlaygroundV2 (PlaylistId 35, as Playground's,
  // "Creative", "Design games with friends, race around your island or build your dream Fortnite. Your island. Your friends.
  // Your rules.": MinPlayers 1, MaxPlayers 16, MaxSocialPartySize 4, bAllowJoinInProgress, bEnableCreativeMode,
  // bEnablePlayspaceManager, Athena.Creative, the Athena_Playground, PG_Island_GroupMaster and StarterIsland levels). Not a
  // limited-time mode but Season 7's new one, which 7.00's shipped lobby lists as its own (DefaultGame.ini:
  // "PlaylistName=Playlist_PlaygroundV2, PlaylistAccess=(bEnabled=true, bIsDefaultPlaylist=false, bVisibleWhenDisabled=false,
  // bDisplayAsNew=true, bDisplayAsLimitedTime=false, DisplayPriority=16)"; 7.00's FPlaylistAccess has AdvertiseType where 5.0's
  // had bDisplayAsNew, so its line here says AdvertiseType=New). It is kept in the lobby's list as shipped, with no
  // limited-time banner (limitedTime false, services/fortnite/cloudstorage.js). Creative is a game mode as Save the World and
  // Battle Royale are (the owner's decision, Core-Backend #375), so it is always on where the build has it (alwaysOn): no
  // admin panel switch, no Original dates, and a matchmaking setting saved for it before is ignored. A Creative match is its
  // party's alone, as Playground's (matchmaking/service.js isPartyOnlyBucket: a free server per party), never with bots
  // (matchmaking/botmodes.js), and before 13 December 2018 only Battle Pass owners queue it (profiles/creative.js, Update
  // v7.00's early access). 9.00's lobby keeps it (Playlist_PlaygroundV2, 9.00's DefaultGame.ini), and 11.00's (its
  // DefaultGame.ini, bDisplayAsNew).
  { id: "creative", name: "Creative", playlistId: 35, playlistName: "Playlist_PlaygroundV2", eventFlag: null, builds: [build700, build1640], seasons: [7, 8, 9, 10, 11, 12, 13, 14, 15, 16], defaultOn: true,
    alwaysOn: true, advertise: "New", limitedTime: false,
    teams: "Party only, up to 16 players", description: "Your own islands to build on with friends: the Creative hub, four islands that save, prefabs, devices and fly mode (Playlist_PlaygroundV2, 7.00's)." },
  // The guided tutorial (PongooDev/CoreV2#912): Athena/Playlists/Tutorial/Playlist_Tutorial_1 (1061), one player, bSkipAircraft,
  // bIgnoreDefaultQuests, bRewardsAllowXPProgression false, InfiniteRespawnExceptStorm; its levels hold eleven lessons, from looking
  // around to the Scar. The playlist is in the paks from 9.20 (CL-6822798), but up to 10.10 it is "Tutorial 1", "Play Tutorial 1", with
  // no respawn type, on Creative's playground levels, and lessons are missing to 9.30; from 10.20 (CL-8456527) it is "Tutorial",
  // "Learn the game's basics!". 🟡 So it is offered from 10.20. No build's paks to 11.11 have a Playlist_Tutorial_DefensiveBuilding.
  // Epic's fortnite-game pages of 13 October 2019 (10.40) and 7 December 2019 give it a tile (services/content/playlistimages.js),
  // so it was offered to somebody by then. 🟡 To whom isn't recorded: the patch notes of v10.10, v11.01, v11.10 and v11.11 don't name
  // it (v10.10's is the contextual tips), and the first-run prompt for it (10.40 on, events/tutorial.js) is off in the exe. Press
  // reports of 31 October 2022, as PC got a tutorial mode, say the mobile versions had had it before. So it is off by default, with
  // no Original dates.
  { id: "tutorial", name: "Tutorial", playlistId: 1061, playlistName: "Playlist_Tutorial_1", eventFlag: null, builds: [build1020, build1640], seasons: [10, 11, 12, 13, 14, 15, 16],
    limitedTime: false, partyOnly: true, unrecorded: true, playlistTeams: { maxTeamCount: 1, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "1 player", description: "The game's guided tutorial: looking, moving, harvesting, shooting, healing, building and looting, one lesson after the other, alone on a server (Playlist_Tutorial_1, 10.20's). While it is on, 10.40 and later also ask players with under two matches whether they want to play it. It gives no stats, XP or challenge progress." },
  // Battle Lab (Update v11.31: "Battle Lab is a new mode that provides a Battle Royale sandbox experience", with Playground moved
  // into Creative): Athena/Playlists/BattleLab/Playlist_BattleLab (6635), GameType Creative, MissionGen_BattleLab, the Apollo
  // island with BattleLab_Apollo_PlayerSpawns, _Portals and _SaveVolume, BattleLab_UserKnobs, bUseCreativeStarterIsland, 16
  // players (MaxTeamCount and MaxTeamSize 16, squads of 4), InfiniteRespawnExceptStorm, bSkipWarmup and bSkipAircraft, PlaylistStatId 35. Its island is
  // a CreativePlot file (UFortMcpProfileCreative::CreateNewBattleLabFile and SetLastUsedBattleLabFile, dedicated server;
  // DefaultEngine.ini's DefaultBattleLabPlot BRIsland_Mega), which Core's backend doesn't make yet. 🟡 Off until switched on: no
  // Core gameserver has run it yet.
  { id: "battleLab", name: "Battle Lab", playlistId: 6635, playlistName: "Playlist_BattleLab", eventFlag: null, builds: [build1131, build1640], seasons: [11, 12, 13, 14, 15, 16],
    limitedTime: false, partyOnly: true, rewardless: true, playlistTeams: { maxTeamCount: 16, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "Party only, up to 16 players", description: "A Battle Royale sandbox on the Chapter 2 island: you and your friends set the storm, the loot, the vehicles and the respawns, without the bus (Playlist_BattleLab, 11.31's)." },
  ...battleLabFortnitemares,
  // 12.50's Party Royale (above, code name Papaya): its own island (Apollo_Papaya), no weapons, building or eliminations, the hub's
  // mini-games and stage shows; one team of 48 (Playlist_Papaya; _PapayaSmall and _PapayaBig aren't served). It takes no player bots
  // (matchmaking/botmodes.js noBotModes). Not a limited-time mode: 12.50's DefaultGame.ini lists it as a default playlist with no
  // limited-time banner and AdvertiseType None. Epic's Season 12 page gave its tile the text below (services/content/playlistimages.js).
  { id: "partyRoyale", name: "Party Royale", playlistId: 288, playlistName: "Playlist_Papaya", playlistTag: "Athena.Playlist.Papaya", eventFlag: null, builds: [build1250, build1640], seasons: [12, 13, 14, 15, 16], defaultOn: true,
    limitedTime: false, rewardless: true, original: partyRoyale1250Window, playlistTeams: { maxTeamCount: 1, maxTeamSize: 48, maxSquadSize: 4 },
    teams: "1 Team × 48", description: "Welcome to the Party! Leave your weapons and mats behind and hang out with friends, play games, perfect your skydive and more (the asset's words): Party Royale's island, no eliminations (Playlist_Papaya, 12.50's)." },
  // 11.31's Winterfest 2019 modes (winterfest1131Day): each playlist is in 11.31's playlist dump with these ids and teams
  // (events/buildplaylists.js), and every asset it names is in 11.31's Athena/Playlists or 11.40's paks. Off by default as 11.31's
  // other LTMs; with Original dates on, each on its days of Chapter 2 Season 1's replay.
  { id: "arsenalWinterfest1131", name: "Arsenal (Winterfest)", playlistId: 999, playlistName: "Playlist_Gungame_Reverse", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(1), ...winterfest1131Day(7)], playlistTeams: { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "16 Teams × 1", description: "Each elimination swaps your weapon for the next, weaker one; the first through every weapon wins: Winterfest's days 1 and 7 (Playlist_Gungame_Reverse, 11.31's, 16 players)." },
  { id: "groundGameWinterfest1131", name: "Ground Game (Winterfest, Squads)", playlistId: 112, playlistName: "Playlist_Ground_Squads", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(2), ...winterfest1131Day(9)],
    teams: "100 Teams × 4", description: "Fewer building materials and less ammo can be carried: Winterfest's days 2 and 9 (Playlist_Ground_Squads, 11.31's)." },
  { id: "oneShotWinterfest1131", name: "One Shot (Winterfest, Duos)", playlistId: 251, playlistName: "Playlist_Low_Duos", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(3), ...winterfest1131Day(12)], playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "Low gravity, 50 health, sniper rifles only and Bandages the only healing: Winterfest's days 3 and 12 (Playlist_Low_Duos, 11.31's)." },
  { id: "highExplosivesWinterfest1131", name: "High Explosives (Winterfest, Squads)", playlistId: 24, playlistName: "Playlist_HighExplosives_Squads", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(4), ...winterfest1131Day(16)],
    teams: "100 Teams × 4", description: "Explosive weapons only: Winterfest's days 4 and 16 (Playlist_HighExplosives_Squads, 11.31's)." },
  { id: "solidGoldWinterfest1131", name: "Solid Gold (Winterfest, Squads)", playlistId: 27, playlistName: "Playlist_SolidGold_Squads", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(5), ...winterfest1131Day(13)],
    teams: "100 Teams × 4", description: "Every weapon Legendary: Winterfest's days 5 and 13 (Playlist_SolidGold_Squads, 11.31's)." },
  { id: "sniperShootoutWinterfest1131", name: "Sniper Shootout (Winterfest, Duos)", playlistId: 40, playlistName: "Playlist_Snipers_Duos", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(6), ...winterfest1131Day(14)],
    teams: "100 Teams × 2", description: "Sniper rifles only: Winterfest's days 6 and 14 (Playlist_Snipers_Duos, 11.31's)." },
  { id: "siphonWinterfest1131", name: "Siphon (Winterfest, Squads)", playlistId: 267, playlistName: "Playlist_Vamp_Squad", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: [...winterfest1131Day(8), ...winterfest1131Day(15)],
    teams: "100 Teams × 4", description: "Eliminations restore health and shield: Winterfest's days 8 and 15 (Playlist_Vamp_Squad, 11.31's)." },
  // Back in 11.30's paks (gone from 11.00's to 11.21's), with WaxModifierDefinition and the rest of Athena/Playlists/Wax.
  { id: "wicksBountyWinterfest1131", name: "Wick's Bounty (Winterfest, Squads)", playlistId: 1004, playlistName: "Playlist_Wax_Squads", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: winterfest1131Day(10, 2), playlistTeams: { maxTeamCount: 72, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "72 Teams × 4", description: "Eliminations drop coins; the top teams by coins are hunted, respawning on: Winterfest's days 10 and 11 (Playlist_Wax_Squads, 11.31's)." },
  { id: "solidGoldDuosWinterfest1131", name: "Solid Gold (Winterfest, Duos)", playlistId: 34, playlistName: "Playlist_SolidGold_Duos", eventFlag: null, builds: [build1131, build1131], seasons: [11],
    original: winterfest1131Day(17, 3), playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "Every weapon Legendary: Winterfest's days 17 to 19 (Playlist_SolidGold_Duos, 11.31's)." },
  // 13.30's second wave (above). Last, as an older build's lookup by id or name takes the first entry where none is its own
  // (ltmOfPlaylist), and the content page keeps its tiles' order.
  { id: "paybackSummerSplashDuos", name: "Payback! (Summer Splash, Duos)", playlistId: 284, playlistName: "Playlist_RespawnPB_Duos", eventFlag: null, builds: [build1330, build1340], seasons: [13],
    original: summerSplashWave2Window("2020-07-24", "2020-07-26"), playlistTeams: { maxTeamCount: 40, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "40 Teams × 2", description: "Respawning, the first team to the eliminations goal wins, double points for whoever eliminated a teammate, 40 players: the Summer Splash's second wave of Update v13.30 (Playlist_RespawnPB_Duos, 13.30's). Its days are Core's guess." },
  { id: "paybackSummerSplashSquads", name: "Payback! (Summer Splash, Squads)", playlistId: 283, playlistName: "Playlist_Respawn_Squads", eventFlag: null, builds: [build1330, build1340], seasons: [13],
    original: summerSplashWave2Window("2020-07-26", "2020-07-28"), playlistTeams: { maxTeamCount: 40, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "40 Teams × 4", description: "Respawning, the first team to the eliminations goal wins, double points for whoever eliminated a teammate, 40 players: the Summer Splash's second wave of Update v13.30 (Playlist_Respawn_Squads, 13.30's). Its days are Core's guess." },
  { id: "oneShotSummerSplashSolo", name: "One Shot (Summer Splash, Solo)", playlistId: 250, playlistName: "Playlist_Low_Solo", eventFlag: null, builds: [build1330, build1340], seasons: [13],
    original: [...summerSplashWave2Window("2020-07-28", "2020-07-30"), ...summerSplash1340Window("2020-08-07", "2020-08-09")], playlistTeams: { maxTeamCount: 100, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "100 Teams × 1", description: "Low gravity, 50 health and sniper rifles only: the Summer Splash's second wave of Update v13.30 (Playlist_Low_Solo, 13.30's). Its days are Core's guess." },
  { id: "oneShotSummerSplashDuos", name: "One Shot (Summer Splash, Duos)", playlistId: 251, playlistName: "Playlist_Low_Duos", eventFlag: null, builds: [build1330, build1340], seasons: [13],
    original: [...summerSplashWave2Window("2020-07-30", "2020-08-01"), ...summerSplash1340Window("2020-08-09", "2020-08-11")], playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "Low gravity, 50 health and sniper rifles only: the Summer Splash's second wave of Update v13.30 (Playlist_Low_Duos, 13.30's). Its days are Core's guess." },
  // 16.30's, after the earlier ones: a build with no One Shot of its own finds the first by the id and name.
  ...[["Solo", 250, 1], ["Duos", 251, 2], ["Squads", 252, 4]].map(([size, playlistId, players]) => (
    { id: `oneShot${size}Season16`, name: `One Shot (Chapter 2 Season 6, ${size})`, playlistId, playlistName: `Playlist_Low_${size}`, eventFlag: null, builds: [build1630, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Low gravity, low health and sniper rifles only (Playlist_Low_${size}, 16.30's).` })),
  { id: "catchSummerSplashDuos", name: "Catch! (Summer Splash, Duos)", playlistId: 341, playlistName: "Playlist_Toss_Duos", eventFlag: null, builds: [build1330, build1340], seasons: [13],
    original: summerSplashWave2Window("2020-08-01", "2020-08-03"), playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "No guns, only grenades and other thrown items: the Summer Splash's second wave of Update v13.30 (Playlist_Toss_Duos, 13.30's). Its days are Core's guess." },
  { id: "catchSummerSplashSquads", name: "Catch! (Summer Splash, Squads)", playlistId: 342, playlistName: "Playlist_Toss_Squads", eventFlag: null, builds: [build1330, build1340], seasons: [13],
    original: summerSplashWave2Window("2020-08-03", "2020-08-05"), playlistTeams: { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "100 Teams × 4", description: "No guns, only grenades and other thrown items: the Summer Splash's second wave of Update v13.30 (Playlist_Toss_Squads, 13.30's). Its days are Core's guess." },
  // 13.40's (above).
  { id: "arsenalSummerSplash", name: "Arsenal (Summer Splash)", playlistId: 999, playlistName: "Playlist_Gungame_Reverse", eventFlag: null, builds: [build1340, build1340], seasons: [13],
    original: summerSplash1340Window("2020-08-05", "2020-08-07"), playlistTeams: { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "16 Teams × 1", description: "Each elimination swaps your weapon for the next, weaker one; the first through every weapon wins: the Summer Splash of Update v13.40 (Playlist_Gungame_Reverse, 13.40's, 16 players). Its days are Core's guess." },
  { id: "knockoutShuffleSquads", name: "Knockout: Shuffle (Squads)", playlistId: 24532, playlistName: "Playlist_Mira_Squads", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "16 Teams × 4", description: "Four rounds against another team, the most eliminations moving on, respawning; both teams get the same random loadout each round, looting off (Playlist_Mira, 13.40's)." },
  { id: "knockoutShuffleDuos", name: "Knockout: Shuffle (Duos)", playlistId: 24533, playlistName: "Playlist_Mira_Duos", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "16 Teams × 2", description: "Four rounds against another team, the most eliminations moving on, respawning; both teams get the same random loadout each round, looting off (Playlist_Mira_Duos, 13.40's)." },
  { id: "knockoutShuffleTrios", name: "Knockout: Shuffle (Trios)", playlistId: 24542, playlistName: "Playlist_Mira_Trios", eventFlag: null, builds: [build1520, build1640], seasons: [15, 16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 3, maxSquadSize: 3 },
    teams: "16 Teams × 3", description: "Four rounds against another team, the most eliminations moving on, respawning; both teams get the same random loadout each round, looting off (Playlist_Mira_Trios, 15.20's)." },
  ...[["Solo", 10091, 1], ["Duos", 10191, 2], ["Squads", 10291, 4]].map(([size, playlistId, players]) => (
    { id: `floorIsLava${size}Season15`, name: `The Floor Is Lava (Chapter 2 Season 5, ${size})`, playlistId, playlistName: `Playlist_Melt_${size}`, eventFlag: null, builds: [build1520, build1550], seasons: [15],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Lava rises from the lowest parts of the island: loot, gather materials and build up to stay above it (Playlist_Melt_${size}, 15.20's, the build of Grefg's Floor is Lava, Epic's cup of 14 and 15 January 2021; its texts are unfinished).` })),
  { id: "floorIsLavaTriosSeason15", name: "The Floor Is Lava (Chapter 2 Season 5, Trios)", playlistId: 10791, playlistName: "Playlist_Melt_Trios", eventFlag: null, builds: [build1530, build1550], seasons: [15],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 3, maxSquadSize: 3 },
    teams: "100 Teams × 3", description: "Lava rises from the lowest parts of the island: loot, gather materials and build up to stay above it (Playlist_Melt_Trios, 15.30's, whose texts are finished)." },
  { id: "knockoutAirRaidSquads", name: "Knockout: Air Raid (Squads)", playlistId: 24537, playlistName: "Playlist_Antares_Squads", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "16 Teams × 4", description: "Four rounds against another team, the most eliminations moving on, respawning, with a jetpack in low gravity; looting on (Playlist_Antares, 13.40's)." },
  { id: "knockoutAirRaidDuos", name: "Knockout: Air Raid (Duos)", playlistId: 24538, playlistName: "Playlist_Antares_Duos", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "16 Teams × 2", description: "Four rounds against another team, the most eliminations moving on, respawning, with a jetpack in low gravity; looting on (Playlist_Antares_Duos, 13.40's)." },
  { id: "tankBattleSeason13Solo", name: "Tank Battle (Seasons 13 to 16, Solo)", playlistId: 1014, playlistName: "Playlist_Tank_Solo", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "100 Teams × 1", description: "Less damage taken, shields stolen by damaging others, health from eliminations in place of healing items (Playlist_Tank_Solo, 13.40's)." },
  { id: "tankBattleSeason13Duos", name: "Tank Battle (Seasons 13 to 16, Duos)", playlistId: 1015, playlistName: "Playlist_Tank_Duos", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "Less damage taken, shields stolen by damaging others, health from eliminations in place of healing items (Playlist_Tank_Duos, 13.40's)." },
  { id: "tankBattleSeason13Squads", name: "Tank Battle (Seasons 13 to 16, Squads)", playlistId: 1016, playlistName: "Playlist_Tank_Squads", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "100 Teams × 4", description: "Less damage taken, shields stolen by damaging others, health from eliminations in place of healing items (Playlist_Tank_Squads, 13.40's)." },
  { id: "fishingFrenzySolo", name: "Fishing Frenzy (Solo)", playlistId: 10229, playlistName: "Playlist_Polaris_Solo", eventFlag: null, builds: [build1340, build1640], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 40, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "40 Teams × 1", description: "All loot must be fished, the best of it from fishing spots (Playlist_Polaris_Solo, 13.40's, 40 players)." },
  { id: "ragsToRichesSolo", name: "Rags to Riches (Solo)", playlistId: 890, playlistName: "Playlist_Titanium_Solo", eventFlag: null, builds: [build1340, build1610], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "100 Teams × 1", description: "Every weapon found is common; each elimination upgrades one of your weapons (Playlist_Titanium_Solo, 13.40's)." },
  { id: "ragsToRichesDuos", name: "Rags to Riches (Duos)", playlistId: 891, playlistName: "Playlist_Titanium_Duos", eventFlag: null, builds: [build1340, build1610], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "Every weapon found is common; each elimination upgrades one of your weapons (Playlist_Titanium_Duos, 13.40's)." },
  { id: "ragsToRichesSquads", name: "Rags to Riches (Squads)", playlistId: 892, playlistName: "Playlist_Titanium_Squads", eventFlag: null, builds: [build1340, build1610], seasons: [13, 14, 15, 16],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "100 Teams × 4", description: "Every weapon found is common; each elimination upgrades one of your weapons (Playlist_Titanium_Squads, 13.40's)." },
  { id: "joyRideSolo", name: "Buckle Up! (Solo)", playlistId: 10312, playlistName: "Playlist_Nitrogen_Solo", eventFlag: null, builds: [build1340, build1460], seasons: [13, 14],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "16 Teams × 1", description: "Deliver fares and collect stars in taxis, respawning; the first team to the target number of stars wins (Playlist_Nitrogen_Solo, 13.40's)." },
  { id: "joyRideDuos12", name: "Buckle Up! (Duos, 12 players)", playlistId: 10316, playlistName: "Playlist_Nitrogen12_Duos", eventFlag: null, builds: [build1340, build1460], seasons: [13, 14],
    playlistTeams: { maxTeamCount: 6, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "6 Teams × 2", description: "Deliver fares and collect stars in taxis, respawning; the first team to the target number of stars wins (Playlist_Nitrogen12_Duos, 13.40's)." },
  { id: "joyRideDuos14", name: "Buckle Up! (Duos, 14 players)", playlistId: 10319, playlistName: "Playlist_Nitrogen14_Duos", eventFlag: null, builds: [build1340, build1460], seasons: [13, 14],
    playlistTeams: { maxTeamCount: 7, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "7 Teams × 2", description: "Deliver fares and collect stars in taxis, respawning; the first team to the target number of stars wins (Playlist_Nitrogen14_Duos, 13.40's)." },
  { id: "joyRideTrios", name: "Buckle Up! (Trios)", playlistId: 10317, playlistName: "Playlist_Nitrogen12_Trios", eventFlag: null, builds: [build1340, build1460], seasons: [13, 14],
    playlistTeams: { maxTeamCount: 4, maxTeamSize: 3, maxSquadSize: 3 },
    teams: "4 Teams × 3", description: "Deliver fares and collect stars in taxis, respawning; the first team to the target number of stars wins (Playlist_Nitrogen12_Trios, 13.40's)." },
  // 14.10's Marvel modes (GameFeatures/HighTower and LTM/HighTower_Cobalt). Marvel Knockout came with the update, in Duos and Trios (its patch
  // notes, 10 September 2020). 🟡 No source gives its last day: Core has it to Update v14.20 (24 September). The Squads playlist is in the paks only, for a
  // host to turn on, and so is Marvel Standoff: Epic's page of 16 October 2020 has a tile for it, but no source gives its days.
  { id: "marvelKnockoutDuos", name: "Marvel Knockout (Duos)", playlistId: 1710, playlistName: "Playlist_Cobalt_HT_Duos", playlistTag: "Athena.Playlist.CobaltRespawn", eventFlag: null, builds: [build1410, build1460], seasons: [14], defaultOn: true,
    original: marvelKnockoutWindow, playlistTeams: { maxTeamCount: 16, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "16 Teams × 2", description: "Pick a Marvel hero or villain and their power, then rounds against another team, the most eliminations moving on (Playlist_Cobalt_HT_Duos, 14.10's)." },
  { id: "marvelKnockoutTrios", name: "Marvel Knockout (Trios)", playlistId: 1709, playlistName: "Playlist_Cobalt_HT_Trios", playlistTag: "Athena.Playlist.CobaltRespawn", eventFlag: null, builds: [build1410, build1460], seasons: [14], defaultOn: true,
    original: marvelKnockoutWindow, playlistTeams: { maxTeamCount: 16, maxTeamSize: 3, maxSquadSize: 3 },
    teams: "16 Teams × 3", description: "Pick a Marvel hero or villain and their power, then rounds against another team, the most eliminations moving on (Playlist_Cobalt_HT_Trios, 14.10's)." },
  { id: "marvelKnockoutSquads", name: "Marvel Knockout (Squads)", playlistId: 1711, playlistName: "Playlist_Cobalt_HT_Squads", playlistTag: "Athena.Playlist.CobaltRespawn", eventFlag: null, builds: [build1410, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 16, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "16 Teams × 4", description: "Marvel Knockout for squads, which Epic's patch notes don't name (Playlist_Cobalt_HT_Squads, 14.10's)." },
  // Its asset has Team Rumble's PlaylistId (sharesId): only its name tells them apart.
  { id: "marvelStandoff", name: "Marvel Standoff", playlistId: 280, playlistName: "Playlist_Hightower", playlistTag: "Athena.Playlist.Hightower", sharesId: true, eventFlag: null, builds: [build1410, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 16, maxSquadSize: 4 },
    teams: "2 Teams × 16", description: "Two teams as Marvel heroes and villains, respawning (Playlist_Hightower, 14.10's)." },
  { id: "marvelStandoff12", name: "Marvel Standoff (12 v 12)", playlistId: 281, playlistName: "Playlist_Hightower_12", playlistTag: "Athena.Playlist.Hightower", eventFlag: null, builds: [build1410, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 12, maxSquadSize: 4 },
    teams: "2 Teams × 12", description: "Two teams as Marvel heroes and villains, respawning (Playlist_Hightower_12, 14.10's)." },
  // 14.20's Marvel Takeover. The assets have two teams of up to MaxPlayers (16 and 24), so a full match is 8 v 8 and 12 v 12. 🟡 Epic's page of 16 October 2020
  // names both; it gives only the 12 v 12 a text, so that one is on Epic's dates.
  // The 12 v 12's asset has Rags to Riches Duos' PlaylistId (sharesId), which 14.20 still has too. The 8 v 8's 898 is also Playlist_Uranium_P_B's (a copy of Payload), not served.
  { id: "marvelTakeover12", name: "Marvel Takeover (12 v 12)", playlistId: 891, playlistName: "Playlist_HighTower_Hydro_12v12", playlistTag: "Athena.Playlist.HydrogenHightower", sharesId: true, eventFlag: null, builds: [build1420, build1460], seasons: [14],
    original: marvelTakeoverWindow, playlistTeams: { maxTeamCount: 2, maxTeamSize: 12, maxSquadSize: 4 },
    teams: "2 Teams × 12", description: "Two teams with Marvel powers capture and hold reactors while the storm moves, respawning (Playlist_HighTower_Hydro_12v12, 14.20's)." },
  { id: "marvelTakeover", name: "Marvel Takeover (8 v 8)", playlistId: 898, playlistName: "Playlist_HighTower_Hydro", playlistTag: "Athena.Playlist.HydrogenHightower", eventFlag: null, builds: [build1420, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 4 },
    teams: "2 Teams × 8", description: "Two teams with Marvel powers capture and hold reactors while the storm moves, respawning (Playlist_HighTower_Hydro, 14.20's)." },
  // 14.20's variants of Team Rumble (Respawn/Variants, new in its paks), finished and named there. 🟡 No day of theirs was found: a host's switch.
  { id: "teamRumbleOneShotSeason14", name: "Team Rumble: One Shot", playlistId: 10040, playlistName: "Playlist_Respawn_24_Low", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1420, build1430], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    teams: "2 Teams × 20", description: "Team Rumble with low gravity and little health (Playlist_Respawn_24_Low, 14.20's)." },
  { id: "teamRumbleSolidGoldSeason14", name: "Team Rumble: Solid Gold", playlistId: 10043, playlistName: "Playlist_Respawn_24_SolidGold", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1420, build1430], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    teams: "2 Teams × 20", description: "Team Rumble with only Legendary weapons (Playlist_Respawn_24_SolidGold, 14.20's)." },
  { id: "teamRumbleUnvaultedSeason14", name: "Team Rumble: Unvaulted", playlistId: 10046, playlistName: "Playlist_Respawn_24_Unvaulted", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1420, build1430], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    teams: "2 Teams × 20", description: "Team Rumble with weapons back from the vault (Playlist_Respawn_24_Unvaulted, 14.20's)." },
  { id: "teamRumbleSiphonSeason14", name: "Team Rumble: Siphon", playlistId: 10049, playlistName: "Playlist_Respawn_24_Vamp", playlistTag: "Athena.Playlist.TeamRumble", eventFlag: null, builds: [build1420, build1430], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 },
    teams: "2 Teams × 20", description: "Team Rumble with eliminations heal (Playlist_Respawn_24_Vamp, 14.20's)." },
  // 14.30's Rally Royale. Epic ran the 16 player Solo and Duos (its page of 16 October 2020); the others are in the paks for a host to turn on. Left out:
  // the 20 player ones, and Playlist_Argon_Solo, _Duos and _Squads, the same 24 player modes without the Marvel powers.
  { id: "rallyRoyaleSolo", name: "Rally Royale (Solo)", playlistId: 10212, playlistName: "Playlist_Argon_HighTower_Solo_16", playlistTag: "Athena.Playlist.Argon", eventFlag: null, builds: [build1430, build1460], seasons: [14], defaultOn: true,
    original: rallyRoyaleWindow, playlistTeams: { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "16 Teams × 1", description: "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning (Playlist_Argon_HighTower_Solo_16, 14.30's)." },
  { id: "rallyRoyaleDuos", name: "Rally Royale (Duos)", playlistId: 10211, playlistName: "Playlist_Argon_HighTower_Duos_16", playlistTag: "Athena.Playlist.Argon", eventFlag: null, builds: [build1430, build1460], seasons: [14], defaultOn: true,
    original: rallyRoyaleWindow, playlistTeams: { maxTeamCount: 8, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "8 Teams × 2", description: "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning (Playlist_Argon_HighTower_Duos_16, 14.30's)." },
  { id: "rallyRoyaleSquads", name: "Rally Royale (Squads)", playlistId: 10213, playlistName: "Playlist_Argon_HighTower_Squads_16", playlistTag: "Athena.Playlist.Argon", eventFlag: null, builds: [build1430, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 4, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "4 Teams × 4", description: "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning (Playlist_Argon_HighTower_Squads_16, 14.30's)." },
  { id: "rallyRoyaleSolo24", name: "Rally Royale (Solo, 24 players)", playlistId: 10112, playlistName: "Playlist_Argon_HighTower_Solo", playlistTag: "Athena.Playlist.Argon", eventFlag: null, builds: [build1430, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 24, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "24 Teams × 1", description: "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning (Playlist_Argon_HighTower_Solo, 14.30's)." },
  { id: "rallyRoyaleDuos24", name: "Rally Royale (Duos, 24 players)", playlistId: 10111, playlistName: "Playlist_Argon_HighTower_Duos", playlistTag: "Athena.Playlist.Argon", eventFlag: null, builds: [build1430, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 12, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "12 Teams × 2", description: "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning (Playlist_Argon_HighTower_Duos, 14.30's)." },
  { id: "rallyRoyaleSquads24", name: "Rally Royale (Squads, 24 players)", playlistId: 10113, playlistName: "Playlist_Argon_HighTower_Squads", playlistTag: "Athena.Playlist.Argon", eventFlag: null, builds: [build1430, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 6, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "6 Teams × 4", description: "Collect Golden Tickets from Supply Drops and drive to the finish line, respawning (Playlist_Argon_HighTower_Squads, 14.30's)." },
  // 14.30 names and finishes 14.20's "[PH] Hydrogen": Marvel Takeover's rules without the Marvel powers. 🟡 No day of theirs was found: a host's switch.
  // The 8 v 8's asset has Rags to Riches Squads' PlaylistId (sharesId).
  // 14.40's Fortnitemares: Midas' Revenge.
  { id: "midasRevengeSolo", name: "Fortnitemares: Midas' Revenge (Solo)", playlistId: 1065, playlistName: "Playlist_ArsenicCore_Solo", playlistTag: "Athena.Playlist.ArsenicCore", eventFlag: null, builds: [build1440, build1440], endedFrom: build1450, seasons: [14], defaultOn: true,
    original: midasRevengeWindow, playlistTeams: { maxTeamCount: 100, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "100 Teams × 1", description: "Battle Midas' Shadow army and the other survivors alone. The eliminated come back as Shadows and hunt the survivors (Playlist_ArsenicCore_Solo, 14.40's)." },
  { id: "midasRevengeDuos", name: "Fortnitemares: Midas' Revenge (Duos)", playlistId: 1066, playlistName: "Playlist_ArsenicCore_Duos", playlistTag: "Athena.Playlist.ArsenicCore", eventFlag: null, builds: [build1440, build1440], endedFrom: build1450, seasons: [14], defaultOn: true,
    original: midasRevengeWindow, playlistTeams: { maxTeamCount: 50, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "50 Teams × 2", description: "Battle Midas' Shadow army in pairs. The eliminated come back as Shadows and hunt the survivors (Playlist_ArsenicCore_Duos, 14.40's)." },
  { id: "midasRevengeSquads", name: "Fortnitemares: Midas' Revenge (Squads)", playlistId: 1067, playlistName: "Playlist_ArsenicCore_Squads", playlistTag: "Athena.Playlist.ArsenicCore", eventFlag: null, builds: [build1440, build1440], endedFrom: build1450, seasons: [14], defaultOn: true,
    original: midasRevengeWindow, playlistTeams: { maxTeamCount: 25, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "25 Teams × 4", description: "Squad up against Midas' Shadow army. The eliminated come back as Shadows and hunt the survivors (Playlist_ArsenicCore_Squads, 14.40's)." },
  ...midasRevengeVariants,
  ...snowdownModes,
  { id: "takeover12", name: "Takeover (12 v 12)", playlistId: 897, playlistName: "Playlist_Hydrogen", eventFlag: null, builds: [build1430, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 12, maxSquadSize: 4 },
    teams: "2 Teams × 12", description: "Two teams capture and hold reactors while the storm moves, respawning (Playlist_Hydrogen, 14.30's)." },
  { id: "takeover8", name: "Takeover (8 v 8)", playlistId: 892, playlistName: "Playlist_Hydrogen8v8", sharesId: true, eventFlag: null, builds: [build1430, build1460], seasons: [14],
    playlistTeams: { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 4 },
    teams: "2 Teams × 8", description: "Two teams capture and hold reactors while the storm moves, respawning (Playlist_Hydrogen8v8, 14.30's)." },
  // 14.50's Score Royale. No day of it on 14.50 was found: a host's switch.
  { id: "scoreRoyaleSoloSeason14", name: "Score Royale (Solo, Seasons 14 and 15)", playlistId: 101, playlistName: "Playlist_Score_Solo", eventFlag: null, builds: [build1450, build1550], seasons: [14, 15],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 1, maxSquadSize: 1 },
    teams: "100 Teams × 1", description: "Points for coins, loot containers, foraged items and eliminations, respawning until storm phase 5; the first to 2,000 wins (Playlist_Score_Solo, 14.50's)." },
  { id: "scoreRoyaleDuosSeason14", name: "Score Royale (Duos, Seasons 14 and 15)", playlistId: 102, playlistName: "Playlist_Score_Duos", eventFlag: null, builds: [build1450, build1550], seasons: [14, 15],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 },
    teams: "100 Teams × 2", description: "Points for coins, loot containers, foraged items and eliminations, respawning until storm phase 5; the first team to 3,000 wins (Playlist_Score_Duos, 14.50's)." },
  { id: "scoreRoyaleSquadsSeason14", name: "Score Royale (Squads, Seasons 14 and 15)", playlistId: 100, playlistName: "Playlist_Score_Squads", eventFlag: null, builds: [build1450, build1550], seasons: [14, 15],
    playlistTeams: { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 },
    teams: "100 Teams × 4", description: "Points for coins, loot containers, foraged items and eliminations, respawning until storm phase 5; the first team to 4,500 wins (Playlist_Score_Squads, 14.50's)." },
  // 16.40's (CL-16218553), after every other mode, so a build without them finds the same as before. Impossible Escape on its days: both modes have PlaylistId 1110, and 28 teams
  // of 16 at most in their assets (the AI's among them) for 16 players. 🟡 Off by default until a Core gameserver runs its rules (Plugins/GameFeatures/LTM/Daybreak).
  { id: "impossibleEscapePvE", name: "Impossible Escape (PvE)", playlistId: 1110, playlistName: "Playlist_Daybreak_PE_Squads", resultsByName: true, playlistTag: "Athena.Playlist.Daybreak.PE", eventFlag: null, builds: [build1640, build1640], seasons: [16],
    advertise: "New", original: impossibleEscapeWindow, playlistTeams: { maxTeamCount: 28, maxTeamSize: 16, maxSquadSize: 16 },
    teams: "16 players", description: "Craft, find the helicopter's parts and get off the island together (Playlist_Daybreak_PE_Squads, 16.40's). An escape gives the loading screen Impossible Odds." },
  { id: "impossibleEscapePvP", name: "Impossible Escape (PvP)", playlistId: 1110, playlistName: "Playlist_Daybreak_PP_Squads", resultsByName: true, playlistTag: "Athena.Playlist.Daybreak.PP", eventFlag: null, builds: [build1640, build1640], seasons: [16],
    advertise: "New", original: impossibleEscapeWindow, firstWinRewards: [daybreakUmbrella], playlistTeams: { maxTeamCount: 28, maxTeamSize: 16, maxSquadSize: 16 },
    teams: "16 players", description: "The same escape against the other squads (Playlist_Daybreak_PP_Squads, 16.40's). A win gives the umbrella Escapist." },
  // 🟡 No source read has Epic running these on 16.40, so they are the host's switches. Not listed: Playlist_Melt ("[PH]"), the cups' (Playlist_Nickel_Trios,
  // _Showdown*_Creative_*) and Midas' Revenge's fog and _Bots_ variants.
  ...[["Solo", 56231, 1], ["Duos", 56232, 2], ["Squads", 56234, 4]].map(([size, playlistId, players]) => (
    { id: `floorRestores${size}1640`, name: `The Floor Restores (16.40, ${size})`, playlistId, playlistName: `Playlist_Fluoride_${size}`, eventFlag: null, builds: [build1640, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `No healing items: standing on the ground heals, so building high doesn't pay (Playlist_Fluoride_${size}, 16.40's).` })),
  ...[["Solo", 370, 1], ["Duos", 371, 2], ["Squads", 372, 4]].map(([size, playlistId, players]) => (
    { id: `heavyMetal${size}1640`, name: `Heavy Metal (16.40, ${size})`, playlistId, playlistName: `Playlist_Heavy_${size}`, eventFlag: null, builds: [build1640, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Only the heavy weapon variants in the loot (Playlist_Heavy_${size}, 16.40's).` })),
  ...[["Solo", 890, 1], ["Duos", 891, 2], ["Squads", 892, 4]].map(([size, playlistId, players]) => (
    { id: `ragsToRiches${size}1640`, name: `Rags to Riches (16.40, ${size})`, playlistId, playlistName: `Playlist_Titanium_${size}`, eventFlag: null, builds: [build1640, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100, maxTeamSize: players, maxSquadSize: players },
      teams: `100 Teams × ${players}`, description: `Every weapon found is common; each elimination upgrades one of your weapons (Playlist_Titanium_${size}, 16.40's).` })),
  // Catch!'s playlists by its new name. Trios has the Duos' PlaylistId, 341 (sharesId).
  ...[["Solo", 340, 100, 1], ["Duos", 341, 100, 2], ["Trios", 341, 99, 3], ["Squads", 342, 100, 4]].map(([size, playlistId, maxTeamCount, players]) => (
    { id: `throwdown${size}1640`, name: `Throwdown (16.40, ${size})`, playlistId, playlistName: `Playlist_Toss_${size}`, ...(size === "Trios" ? { sharesId: true } : {}), eventFlag: null, builds: [build1640, build1640], seasons: [16],
      playlistTeams: { maxTeamCount, maxTeamSize: players, maxSquadSize: players },
      teams: `${maxTeamCount} Teams × ${players}`, description: `No guns, only grenades and other thrown items (Playlist_Toss_${size}, 16.40's).` })),
  ...[["Solo", 1088, 1], ["Duos", 1089, 2], ["Trios", 1087, 3], ["Squads", 1090, 4]].map(([size, playlistId, players]) => (
    { id: `pickaxeFrenzy${size}1640`, name: `Pickaxe Frenzy (16.40, ${size})`, playlistId, playlistName: `Playlist_Nickel_Evergreen_${size}`, eventFlag: null, builds: [build1640, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 99, maxTeamSize: players, maxSquadSize: players },
      teams: `99 players, teams of ${players}`, description: `${pickaxeFrenzyText} (Playlist_Nickel_Evergreen_${size}, 16.40's).` })),
  ...[["Solo", 1065, 1], ["Duos", 1066, 2], ["Squads", 1067, 4]].map(([size, playlistId, players]) => (
    { id: `midasRevenge${size}1640`, name: `Midas' Revenge (16.40, ${size})`, playlistId, playlistName: `Playlist_ArsenicCore_${size}`, playlistTag: "Athena.Playlist.ArsenicCore", eventFlag: null, builds: [build1640, build1640], seasons: [16],
      playlistTeams: { maxTeamCount: 100 / players, maxTeamSize: players, maxSquadSize: players },
      teams: `${100 / players} Teams × ${players}`, description: `Battle Midas' Shadow army; the eliminated come back as Shadows and hunt the survivors (Playlist_ArsenicCore_${size}, 16.40's).` })),
];
// A build range's bounds are changelists or versions ("4.2", "4.4.x"): a version holds only once Core knows the build's.
const versionParts = (version) => String(version).split(".").map((part) => (part === "x" ? Infinity : Number(part)));
function compareVersions(a, b) {
  const [left, right] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const [x, y] = [left[i] ?? 0, right[i] ?? 0];
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
const versionOfBuild = (build) => versionOf(String(Number(build))) ?? versions[Number(build)] ?? null;
const compareToBound = (build, bound) => {
  if (typeof bound === "number") return Math.sign(Number(build) - bound);
  const version = versionOfBuild(build);
  return version === null ? NaN : compareVersions(version, bound);
};
const inRange = ([first, last], build) => compareToBound(build, first) >= 0 && compareToBound(build, last) <= 0;
// The builds an LTM is new in (newIn: one changelist or a list).
const newInBuilds = (ltm) => (ltm.newIn === undefined ? [] : [].concat(ltm.newIn));
const isNewIn = (ltm, build) => newInBuilds(ltm).includes(Number(build));
// The modes the admin panel switches (every LTM but the game modes that are always on where the build has them: 7.00's
// Creative, Core-Backend #375).
export const ltmIds = ltms.filter(({ alwaysOn, introOnly }) => !alwaysOn && !introOnly).map(({ id }) => id);
const byId = new Map(ltms.map((ltm) => [ltm.id, ltm]));

// The LTMs of earlier seasons whose playlist the build's paks still hold (Core-Backend #440, events/buildplaylists.js),
// by lowercased PlaylistName: {ltm, playlistId, teams}, playlistId and teams the build's own asset's. Each playlist is
// its latest LTM that ended before the build, where no LTM of the build has it. The tournament, Arena and story-gated
// (Leaky Lake, Ice Storm) modes stay their own builds'. 🟡 Epic didn't offer these on the build: they are on only by the
// admin's switch or All game modes (heldLtmOn), never by a default or Original dates.
const heldByBuild = new Map();
function heldLtms(build) {
  const playlists = buildPlaylists[Number(build)];
  if (!playlists) return null;
  if (heldByBuild.has(Number(build))) return heldByBuild.get(Number(build));
  const own = new Set(ltms.filter((ltm) => ltm.playlistName && inRange(ltm.builds, build)).map((ltm) => ltm.playlistName.toLowerCase()));
  const held = new Map();
  for (const [playlistName, [playlistId, maxTeamCount, maxTeamSize, maxSquadSize]] of Object.entries(playlists)) {
    const key = playlistName.toLowerCase();
    if (own.has(key)) continue;
    const earlier = ltms.filter((ltm) => ltm.playlistName?.toLowerCase() === key && !ltm.tournament && !ltm.arena && !ltm.untilButterfly
      && !ltm.fromIceStorm && compareToBound(build, ltm.builds[1]) > 0);
    if (earlier.length) held.set(key, { ltm: earlier[earlier.length - 1], playlistId, teams: { maxTeamCount, maxTeamSize, maxSquadSize } });
  }
  heldByBuild.set(Number(build), held);
  return held;
}
const heldOf = (playlistName, build) => (playlistName ? heldLtms(build)?.get(String(playlistName).toLowerCase()) ?? null : null);
const heldOfId = (playlistId, build) => [...(heldLtms(build)?.values() ?? [])].find((held) => held.playlistId === Number(playlistId)) ?? null;
// Whether the LTM is one whose playlist the build's paks hold from an earlier season.
export const isHeldLtm = (id, build) => {
  const ltm = byId.get(id);
  return Boolean(ltm?.playlistName) && heldOf(ltm.playlistName, build)?.ltm === ltm;
};
// The build's own teams of such a playlist, by the build's PlaylistId, or null (matchmaking/service.js teamsOfPlaylist).
// Not for an id that is one of the build's own LTMs' too: 14.00's Playlist_Rumble_Op is 280, as its Team Rumble is.
export const heldPlaylistTeams = (playlistId, build) =>
  (ltms.some((ltm) => ltm.playlistId === Number(playlistId) && inRange(ltm.builds, build)) ? null : heldOfId(playlistId, build)?.teams ?? null);
// The build's own LTM's teams by its playlist id, where the entry gives its asset's (playlistTeams: 11.31's Winterfest Arsenal is 16
// players, not Season X's 20), or null. Not a creator's island (they share id 35) nor a party-only mode.
export const ownPlaylistTeams = (playlistId, build) => ltmTeamsOn(ltms.find((ltm) => ltm.playlistId === Number(playlistId) && ltm.playlistTeams
  && !ltm.creativeIsland && !ltm.partyOnly && inRange(ltm.builds, build)), build);
// An LTM's own teams on a build: playlistTeams, or those its asset has from a later build on (playlistTeamsFrom). null for none.
export const ltmTeamsOn = (ltm, build) =>
  (ltm?.playlistTeamsFrom && Number(build) >= ltm.playlistTeamsFrom.build ? ltm.playlistTeamsFrom.teams : ltm?.playlistTeams ?? null);
// A Matchmaking Portal's match from 12.60 (services/links/islands.js portalMmsPlaylist) is Creative Map 16's in all but its
// name: 35, 16 teams of 16. No LTM of its own: nobody queues for it but through a portal.
const portalMmsLtm = { ...ltms.find((ltm) => ltm.id === "creativeMap16"), playlistName: "Playlist_Creative_MMS_16_Player_No_MMS" };
const portalLtmOf = (playlistName) => (String(playlistName ?? "").toLowerCase() === portalMmsLtm.playlistName.toLowerCase() ? portalMmsLtm : null);
// The LTM of a playlist whose id is another mode's too, by its PlaylistName; null for every other playlist, whose id says enough:
// - sharesId: the id alone is the other mode's (Team Rumble's 280 is also Operation: Dropzone's and 14.10's Marvel Standoff's, Operation:
//   Knockout's 24524 its Duos', Rags to Riches Duos' 891 14.20's Marvel Takeover 12 v 12's, Solid Gold Duos' 34 16.20's Team Up!'s).
// - resultsByName: the two have seasons of their own, so the id alone can be either (160 is Steady Storm's Solo and Slide's, 161 their Duos).
// - creativeIsland: the creators' islands' playlists are all 35, Creative's and Playground's.
export const sharedIdLtmOf = (playlistName) => (playlistName
  ? portalLtmOf(playlistName) ?? ltms.find((ltm) => (ltm.sharesId || ltm.resultsByName || ltm.creativeIsland) && ltm.playlistName?.toLowerCase() === String(playlistName).toLowerCase()) ?? null : null);
// Whether the build has the LTM: it is the build's own, or held from an earlier season (isHeldLtm).
const onBuild = (ltm, build) => inRange(ltm.builds, build) || isHeldLtm(ltm.id, build);

// A playlist's LTM: the requesting build's (3.5.1 gave 23 and 26 to other modes), else any build's. A held playlist's id is
// the build's own.
export const ltmOfPlaylist = (playlistId, build = currentBuild()) => {
  const of = ltms.filter((ltm) => ltm.playlistId === Number(playlistId));
  return of.find((ltm) => inRange(ltm.builds, build)) ?? heldOfId(playlistId, build)?.ltm ?? of[0] ?? null;
};
// What a mode's results leave out, by the playlist asset's own settings:
// - unrecorded: no stats, XP or challenge progress. The tutorial, and Playground, of which Epic's State of Development of
//   25 May 2018 said that statistics and challenges aren't tracked; its asset sets bIgnoreDefaultQuests (4.5's) and
//   bRewardsAllowXPProgression false (read in 13.00's to 13.30's). The gameserver sends none of its stat events (CoreV2
//   #344), but the eliminations of its results moved the challenges of the backend's own count.
// - rewardless: no XP or challenge progress (bIgnoreDefaultQuests, 10.40's Combine and 13.00's to 13.30's copies of Battle
//   Lab and Party Royale; bRewardsAllowXPProgression false in all three of 13.x). 11.00's Combine sets neither (CoreV2 #884).
// - noStats: no stats (bEnableStatsV2Stats false, 12.61's Playlist_Fritter_*).
// A report names no playlist, and an id can be several modes (35 is Playground, Creative and the creators' islands, Zone Wars
// among them; 997 is 10.40's Combine and Halloween's), so the match's PlaylistName tells them apart (its bucket's, from
// 4.4). Without one a rule holds only if every mode with the id on the build has it: nothing is left out by a guess.
export const resultRulesOf = (playlistId, build = currentBuild(), playlistName = null) => {
  const named = ltms.filter((ltm) => ltm.playlistId === Number(playlistId)
    && (!playlistName || ltm.playlistName?.toLowerCase() === String(playlistName).toLowerCase()));
  const inBuild = named.filter((ltm) => inRange(ltm.builds, build));
  const modes = inBuild.length ? inBuild : named;
  const all = (rule) => modes.length > 0 && modes.every((ltm) => ltm[rule] === true);
  return { unrecorded: all("unrecorded"), rewardless: all("rewardless"), noStats: all("noStats") };
};
// The playlist asset's own tag its stats count in (playlistTag: 8.40's Air Royale, 8.50's Endgame, 7.40's Driftin':
// Athena.Playlist.Hover.LargeTeam, as the gameserver's GetAthenaPlaylistContextTags gives Playlist_Hover_64, for the
// Overtime Challenges' play_driftboardltm_with_friend, contextTags Athena.Playlist.Hover; CoreV2 #711), on the builds that
// have the LTM; null otherwise.
export const ltmPlaylistTag = (playlistId, build = currentBuild()) => {
  const ltm = ltms.find((entry) => entry.playlistId === Number(playlistId) && entry.playlistTag && !entry.sharesId && inRange(entry.builds, build))
    ?? (heldOfId(playlistId, build)?.ltm.playlistTag ? heldOfId(playlistId, build).ltm : null);
  return ltm?.playlistTag ?? null;
};
// A matchmaking bucket's LTM (matchmaking/service.js parseBucket's {playlistId, playlistName}): by its PlaylistName where the
// bucket names one (from 4.4), so two playlists sharing an id are told apart (7.00's Creative, Playlist_PlaygroundV2, and its
// Playground, Playlist_Playground, are both 35), else by its id as ltmOfPlaylist.
export const ltmOfBucketPlaylist = ({ playlistId, playlistName } = {}, build = currentBuild()) => {
  const portal = portalLtmOf(playlistName);
  if (portal) return portal;
  const named = playlistName ? ltms.filter((ltm) => ltm.playlistName?.toLowerCase() === String(playlistName).toLowerCase()) : [];
  return named.find((ltm) => onBuild(ltm, build)) ?? named[0] ?? (playlistId === null || playlistId === undefined ? null : ltmOfPlaylist(playlistId, build));
};
// A playlist's id by its PlaylistName, in any case, or null for a name Core has no id for. From 4.4 (CL-4117433) the
// client's matchmaking bucket names its playlist, lowercased, where 4.2 and earlier gave the id ("%u:%d:%s:%s" against
// "%u:%d:%s:%d": 4.4's, 4.5's and 5.0's dumps against 1.10's to 4.2's; "4148992:0:NAE:playlist_playground"). The
// default playlists are 3.5.1's Playlist_DefaultSolo/Duo/Squad (2, 10, 9), the others the LTMs': the requesting build's,
// else any build's (as ltmOfPlaylist).
const defaultPlaylistIds = { playlist_defaultsolo: 2, playlist_defaultduo: 10, playlist_defaultsquad: 9 };
export const playlistIdOfName = (name, build = currentBuild()) => {
  const key = String(name ?? "").toLowerCase();
  if (Object.hasOwn(defaultPlaylistIds, key)) return defaultPlaylistIds[key];
  const held = heldOf(key, build) ?? portalLtmOf(key);
  if (held) return held.playlistId;
  const of = ltms.filter((ltm) => ltm.playlistName?.toLowerCase() === key);
  return (of.find((ltm) => inRange(ltm.builds, build)) ?? of[0])?.playlistId ?? null;
};
// A playlist's PlaylistName by its id, lowercased as the stats v2 names have it (services/fortnite/stats.js), or null for
// an id Core has no name for: the default playlists', else the requesting build's LTM, else the latest LTM with the id
// from before the build (8.20 has Close Encounters Solo, 44, from Season 7, where 3.5.1 gave 44 to Impact), else any.
export const playlistNameOfId = (playlistId, build = currentBuild()) => {
  // A shared id's other mode is kept under its name (services/fortnite/battleroyale.js).
  const shared = sharedIdLtmOf(playlistId);
  if (shared) return shared.playlistName.toLowerCase();
  const id = Number(playlistId);
  const named = Object.entries(defaultPlaylistIds).find(([, defaultId]) => defaultId === id);
  if (named) return named[0];
  const own = ltms.find((ltm) => ltm.playlistId === id && ltm.playlistName && inRange(ltm.builds, build));
  const held = own ? null : heldOfId(id, build);
  if (held) return held.ltm.playlistName.toLowerCase();
  const of = ltms.filter((ltm) => ltm.playlistId === id && ltm.playlistName && !ltm.sharesId);
  const earlier = of.filter((ltm) => compareToBound(build, ltm.builds[0]) >= 0);
  const ltm = of.find((entry) => inRange(entry.builds, build)) ?? earlier[earlier.length - 1] ?? of[0];
  return ltm?.playlistName.toLowerCase() ?? null;
};
// The event queue's number of each event playlist ({12: 5, 13: 2, 14: 3, 15: 1, 16: 6, 17: 4, 18: 7, 19: 8}, and 3.0's
// N: N from 22 on): the matchmaking button's AthenaEvent<N> → playlist switch read backwards, so the N of the playlist's
// Athena.Playlist.Event.<N> and complete_athena_event_<N>; 3.1's Blitz children (36, 37) take Blitz's, 8 (tagQueue).
export const eventQueueOfPlaylist = Object.fromEntries(ltms.filter((ltm) => ltm.queue).map((ltm) => [ltm.playlistId, ltm.tagQueue ?? ltm.queue]));
// The N of a playlist's Athena.Playlist.Event.<N> on a build: the event queue's above, and on 3.5.1 its PlaylistId but for
// Blitz Squads (8, tag351), undefined for a playlist that is no LTM there.
export function eventTagOfPlaylist(playlistId, build = currentBuild()) {
  if (!playlistAssets(build)) return eventQueueOfPlaylist[playlistId];
  const ltm = ltmOfPlaylist(playlistId, build);
  return ltm && inRange(ltm.builds, build) ? ltm.tag351 ?? ltm.playlistId : undefined;
}

// Season 12 (12.00 on) was missing, so its windows (the Operations, Payload) replayed on Season 11's calendar. Seasons 13 to 15 replayed on Season 12's, and 16 on 15's.
const seasonOf = (build) => (Number(build) >= build1600 ? 16 : Number(build) >= build1500 ? 15 : Number(build) >= build1400 ? 14 : Number(build) >= build1300 ? 13 : Number(build) >= build1200 ? 12 : Number(build) >= build11000 ? 11 : Number(build) >= build10000 ? 10 : Number(build) >= build900 ? 9 : Number(build) >= build800 ? 8 : Number(build) >= build700 ? 7 : Number(build) >= build6000 ? 6 : Number(build) >= build500 ? 5 : Number(build) >= build40 ? 4 : Number(build) >= build30 ? 3
  : Number(build) >= build111 ? 2 : 1);
const day = (date) => Date.parse(date.includes("T") ? date : `${date}T00:00:00Z`);
// An LTM's original windows ([] for none): {builds, start, end, season}, start and end in ms of Epic's calendar (UTC), end
// the moment after it. A window's start or end is a day ("YYYY-MM-DD"), an ISO time or a function of the settings (Close Encounters'
// hour, Solid Gold v2 around it).
const momentOf = (value, settingsValue) => {
  const resolved = typeof value === "function" ? value(settingsValue) : value;
  return typeof resolved === "number" ? resolved : day(resolved);
};
const seasonOfBound = (bound) => (typeof bound === "number" ? seasonOf(bound) : versionParts(bound)[0]);
// A window the settings leave empty (Fortnitemares Duos' and Squads' second, without the outage) is none.
const windowsOf = (ltm, settingsValue) => [].concat(ltm.original ?? []).map(({ builds, start, end }) =>
  ({ builds, start: momentOf(start, settingsValue), end: momentOf(end, settingsValue), season: seasonOfBound(builds[0]) }))
  .filter(({ start, end }) => start < end);

// Whether a build's data has the LTM: Epic ran it on the build, or the build's paks hold its playlist (isHeldLtm).
export const hasLtm = (id, build) => Boolean(byId.get(id)) && onBuild(byId.get(id), build);

// Whether the LTM's original window holds the season's replay now, for a build Epic ran it on.
export function inOriginalWindow(id, build, now = new Date(), settingsValue = settingsProvider()) {
  const ltm = byId.get(id);
  const windows = ltm ? windowsOf(ltm, settingsValue).filter((window) => inRange(window.builds, build)) : [];
  if (!windows.length) return false;
  const moment = seasonMoment(now, null, seasonOf(build), build).getTime();
  return windows.some(({ start, end }) => moment >= start && moment < end);
}

// "All game modes" (settings allGameModes): every default mode and LTM on, whatever its switch and Original dates say.
// The switches stay as saved, so turning it off brings them back. The tournament and Arena playlists, the live events'
// and the island's story (the Leaky Lake, the Ice Storm) still decide as without it (ltmOn).
export const allGameModesOn = (settingsValue) => settingsValue?.allGameModes === true;
const defaultModeIds = ["solo", "duo", "squad"];

// A live event with its own playlist (Core-Backend #436, events/eventplaylists.js): {event, ltm, since, until} while the
// build's lobby offers that playlist alone, over the switches, Original dates and All game modes; null otherwise.
export function ltmEventLock(build, settingsValue = settingsProvider(), now = new Date()) {
  const lock = eventPlaylistLock(build, settingsValue, now);
  return lock && (lock.blackHole || hasLtm(lock.ltm, build)) ? lock : null;
}

// The matchmaking modes in force ({solo, duo, ..., <ltm id>: boolean}): the admin's, with each LTM's by its original
// window while Original dates is on, every one on while All game modes is. settingsValue is the settings store's value.
export function ltmModes(build, settingsValue, now = new Date()) {
  const modes = settingsValue?.matchmakingModes;
  const lock = ltmEventLock(build, settingsValue, now);
  if (lock) return Object.fromEntries([...defaultModeIds, ...ltms.map(({ id }) => id)].map((id) => [id, id === lock.ltm]));
  if (allGameModesOn(settingsValue)) return { ...(modes ?? {}), ...Object.fromEntries([...defaultModeIds, ...ltms.map(({ id }) => id)].map((id) => [id, true])) };
  if (settingsValue?.ltmOriginalDates !== true) return modes;
  return { ...(modes ?? {}), ...Object.fromEntries(ltms.map(({ id }) => [id, inOriginalWindow(id, build, now, settingsValue)])) };
}

// The settings store's value, for work that has none at hand (the quest login).
let settingsProvider = () => undefined;
export function configureLtms(provider) {
  settingsProvider = typeof provider === "function" ? provider : () => provider;
}
export const currentSettings = () => settingsProvider();

// The mode of an LTM Epic didn't run on the build: a playlist the build's paks hold from an earlier season (Core-Backend
// #440), or any other LTM (owner, 2026-12-11: no build ranges gate a playlist; the client lists only the playlists its own
// data has, so one the build lacks just isn't shown). On by All game modes, else by the admin's switch for it or for
// another LTM of the same playlist (the panel lists 5.40's Getaway and Season 8's apart), never while Original dates is on
// (Epic's calendar has no window for it on the build) and never by defaultOn alone. The settings store saves each default
// as a switch (settings/store.js defaultOnPlaylistLtms), so a mode on by default there is on on every build until it is
// switched off.
// Kept to their own builds: the tournament and Arena playlists (their events decide, with each season's own scoring), the
// island's story modes (the Leaky Lake's, the Ice Storm's) and a live event's playlist (Party at Pleasant Park, the
// Unvaulting, The End, Risky Reels: its event's own times, events/eventplaylists.js; the Final Showdown's and
// Fortnitemares 2020's variants: ownBuildsOnly), as the held playlists are.
// Read when asked: events/eventplaylists.js can load this file before its own list exists (a cycle through events/events.js).
const ownBuildsOnly = (ltm) => ltm.ownBuildsOnly || ltm.tournament || ltm.arena || ltm.untilButterfly || ltm.fromIceStorm
  || eventPlaylistEvents.some((event) => event.ltm === ltm.id);
function heldLtmOn(ltm, settingsValue) {
  if (ownBuildsOnly(ltm)) return false;
  if (allGameModesOn(settingsValue)) return true;
  if (settingsValue?.ltmOriginalDates === true) return false;
  if (settingsValue?.matchmakingModes?.[ltm.id] === true) return true;
  const name = ltm.playlistName?.toLowerCase();
  return Boolean(name) && ltms.some((entry) => entry.playlistName?.toLowerCase() === name && settingsValue?.matchmakingModes?.[entry.id] === true);
}

// Whether the build's lobby offers the LTM now: always on the build it is new in. A tournament playlist is never a lobby
// mode: its event decides (services/matchmaking/ticket.js).
export function ltmOn(id, build, settingsValue = settingsProvider(), now = new Date()) {
  const ltm = byId.get(id);
  if (!ltm || ltm.tournament || ltm.arena) return false;
  if (ltm.introOnly) return inRange(ltm.builds, build) && zeroCrisisOn(build, settingsValue);
  const lock = ltmEventLock(build, settingsValue, now);
  if (lock) return id === lock.ltm;
  // 12.61's The Device (eventOnly): on its build its playlist is offered only while its event runs (the lock's window, whatever the
  // lock's switch), as Epic's lobby had it; after the show a ticket for it is refused like any mode that is off.
  if (ltm.eventOnly && inRange(ltm.builds, build) && !allGameModesOn(settingsValue)) return eventOnlyOn(ltm, build, settingsValue, now);
  if (ltm.shuffleOnly) return shuffleTakes(ltm.playlistName, build, settingsValue, now);
  // A creator's island LTM (10.40's Creative play-only playlists, #466) needs the admin's island code: without one the
  // server would load the hub's featured island or nothing.
  if (ltm.creativeIsland && !creativeLtmCodes(ltm.playlistName, settingsValue).length) return false;
  if (!inRange(ltm.builds, build)) {
    // A build whose own asset of the playlist is another mode (otherModeOn: 12.50's Playlist_Infiltration is Operation: Grotto)
    // never offers this one: its server would play that other mode.
    if (ltm.otherModeOn && inRange(ltm.otherModeOn, build)) return false;
    // Nor does a build that came out as the event ended (endedFrom), though its paks still hold the playlist: a default-on switch is saved for
    // every build (below), so it alone would offer it there. All game modes does.
    if (Number(build) >= ltm.endedFrom && !allGameModesOn(settingsValue)) return false;
    // Where the build has an LTM of the same playlist (its own or a held one), that one's switch decides, not another
    // season's entry (5.40's Close Encounters is its own, off by default, whatever Season 7's says).
    const name = ltm.playlistName?.toLowerCase();
    if (name && !isHeldLtm(id, build) && ltms.some((other) => other !== ltm && other.playlistName?.toLowerCase() === name && onBuild(other, build))) return false;
    return heldLtmOn(ltm, settingsValue);
  }
  // A game mode always on where the build has it (7.00's Creative, #375), whatever the settings say.
  if (ltm.alwaysOn || isNewIn(ltm, build)) return true;
  // 6.21's Fortnitemares modes (Core-Backend #354): the Leaky Lake's state, not the dates; off once the Butterfly has
  // happened, by the admin's switch before it.
  const lake = ltm.untilButterfly ? leakyLakeState(now, build) : null;
  if (lake === "after") return false;
  // 7.20's Ice Storm modes (Core-Backend #354): from the Ice Storm, not before it. Before the storm the default modes stay;
  // after it each is on by its switch, and by its Original dates too while those are on and the storm is on Epic's
  // dates (on the admin's own times the storm's moment is the admin's, and the dates' start would hide the modes).
  const island = ltm.fromIceStorm ? iceKingState(now, build) : null;
  if (island === "before") return false;
  if (island === "after" && !iceKingOnEpicDates() && !allGameModesOn(settingsValue)) return ltm.defaultOn ? settingsValue?.matchmakingModes?.[id] !== false : settingsValue?.matchmakingModes?.[id] === true;
  const modes = lake === "before" && !allGameModesOn(settingsValue) ? settingsValue?.matchmakingModes : ltmModes(build, settingsValue, now);
  return ltm.defaultOn ? modes?.[id] !== false : modes?.[id] === true;
}

// Whether a shuffle of the build that is on gives this playlist to a party (snowdownModes above).
export function shuffleTakes(playlistName, build, settingsValue = settingsProvider(), now = new Date()) {
  const key = String(playlistName ?? "").toLowerCase();
  const own = snowdownModes.find((ltm) => ltm.shuffledBy && ltm.playlistName.toLowerCase() === key);
  const shuffle = own?.shuffledBy ?? Object.entries(shuffledPlaylists).find(([name]) => name.toLowerCase() === key)?.[1];
  return Boolean(shuffle) && !own?.heldBack && hasLtm(shuffle, build) && ltmOn(shuffle, build, settingsValue, now);
}
// The bucket a match of a shuffle's own playlist is assigned with: one of its modes, as the client picks one. No client should queue for it.
export function shuffleMatchBucket(bucketId, pick = Math.random()) {
  const parts = String(bucketId ?? "").split(":");
  const shuffle = parts.length >= 4 ? snowdownModes.find((ltm) => ltm.id.startsWith("snowdownShuffle") && ltm.playlistName.toLowerCase() === parts[3].toLowerCase()) : null;
  if (!shuffle) return bucketId;
  const modes = snowdownModes.filter((ltm) => ltm.shuffledBy === shuffle.id && !ltm.heldBack);
  parts[3] = modes[Math.floor(pick * modes.length)].playlistName.toLowerCase();
  return parts.join(":");
}

function eventOnlyOn(ltm, build, settingsValue, now) {
  const window = eventPlaylistLock(build, { ...(settingsValue ?? {}), lockEventPlaylists: true }, now);
  return Boolean(window && window.ltm === ltm.id) && settingsValue?.matchmakingModes?.[ltm.id] !== false;
}

// Each list below has the build's own LTMs first, as before, then any other LTM's turned on (no build range gates a playlist,
// owner 2026-12-11), each value once.
const ownFirst = (build, entries, valueOf) => [...new Set([...entries.filter((ltm) => hasLtm(ltm.id, build)),
  ...entries.filter((ltm) => !hasLtm(ltm.id, build))].map(valueOf))];

// The event queues the build's lobby offers now (the region state's EventFlagsForcedOn).
export const ltmEventFlags = (build, settingsValue, now = new Date()) => (playlistAssets(build) ? []
  : ownFirst(build, ltms.filter((ltm) => ltm.eventFlag && ltmOn(ltm.id, build, settingsValue, now)), (ltm) => ltm.eventFlag));

// The event queues past AthenaEvent8 the build's lobby offers now (3.0's), which have no event flag: the DefaultGame.ini
// hotfix sets their UFortGlobals bEvent<N>ForceEnabled, which 3.0 (CL-3901517) is the first to have.
export const ltmForcedQueues = (build, settingsValue = settingsProvider(), now = new Date()) => (playlistAssets(build) || Number(build) < build30 ? []
  : ownFirst(build, ltms.filter((ltm) => ltm.queue && !ltm.eventFlag && ltmOn(ltm.id, build, settingsValue, now)), (ltm) => ltm.queue));

// 3.5.1's: the playlists the build's lobby offers now, by name (UFortGameInstance's PlaylistOverrides, set by the
// DefaultGame.ini hotfix), none before it.
export const ltmPlaylistOverrides = (build, settingsValue = settingsProvider(), now = new Date()) => (!playlistAssets(build) ? []
  : ownFirst(build, ltms.filter((ltm) => ltm.playlistName && ltmOn(ltm.id, build, settingsValue, now)), (ltm) => ltm.playlistName));

// Season 5's lobby (Core-Backend #314): from 5.0 (CL-4204761) the mode select lists UFortGameInstance's FrontEndPlaylistData
// (Config, {PlaylistName, PlaylistAccess: {bForcePlaylistOff, bEnabled, bVisibleWhenDisabled, bIsDefaultPlaylist,
// AdvertiseType (5.0: bDisplayAsNew), bDisplayAsLimitedTime, DisplayPriority}, AccessOverrides}), which the shipped
// DefaultGame.ini of 5.0, 5.10, 5.21, 5.30, 5.40 and 5.41 sets to the default Solo, Duo and Squad, Playlist_50v50 and
// Playlist_Playground, all enabled (read from their paks). So those builds' lobbies offered 50v50 and Playground whatever
// the admin panel said, and a ticket for one that was off was refused ("We couldn't connect to the match"). The hotfix
// (services/fortnite/cloudstorage.js) clears the list and sets it again: the defaults as shipped, and each of the build's
// LTMs enabled while it is on (ltmOn, as the ticket checks it) and hidden while it is off. Each entry: {name, enabled,
// priority, category, ltm}; category is null for the client's own choice of row.
// Epic's lobby never had every mode at once, so while All game modes is on (modesArranged) the list is put in an order of
// Core's (playlistorder.js, Core-Backend #591). By the switches or Original dates it keeps its priorities and rows.
export const frontEndPlaylistBuild = build500;
const shippedPriority = { Playlist_50v50: 10, Playlist_Playground: 15, Playlist_PlaygroundV2: 16 };
export const modesArranged = (build, settingsValue = settingsProvider(), now = new Date()) => Number(build) >= frontEndPlaylistBuild
  && allGameModesOn(settingsValue) && !ltmEventLock(build, settingsValue, now);
export function ltmFrontEndPlaylists(build, settingsValue = settingsProvider(), now = new Date()) {
  if (Number(build) < frontEndPlaylistBuild) return [];
  const seen = new Set();
  // Season 8's Arena (#420) is no FrontEndPlaylistData entry: its tile is the events service's (tournaments/arena.js). A held
  // playlist (#440) or a creator's island LTM (#466) is listed only while it is on, so the build's list is otherwise as before.
  // Then any other LTM's playlist while it is on (heldLtmOn): no build range gates a playlist (owner, 2026-12-11).
  const listed = ltms.filter((ltm) => ltm.playlistName && !ltm.arena && hasLtm(ltm.id, build)
    && ((!isHeldLtm(ltm.id, build) && !ltm.creativeIsland) || ltmOn(ltm.id, build, settingsValue, now))
    && !seen.has(ltm.playlistName) && seen.add(ltm.playlistName)
    // A shuffle's mode that is off by itself: left out, or the client drops it from the shuffle (snowdownModes).
    && !(shuffleTakes(ltm.playlistName, build, settingsValue, now) && (ltm.shuffleOnly || !ltmOn(ltm.id, build, settingsValue, now))));
  const others = ltms.filter((ltm) => ltm.playlistName && !ltm.arena && !hasLtm(ltm.id, build) && !seen.has(ltm.playlistName)
    && ltmOn(ltm.id, build, settingsValue, now) && seen.add(ltm.playlistName));
  const arranged = modesArranged(build, settingsValue, now) ? arrangePlaylists([...listed, ...others].filter((ltm) => !ltm.tournament)) : null;
  return [...listed, ...others].map((ltm, index) => ({ name: ltm.playlistName, enabled: ltmOn(ltm.id, build, settingsValue, now),
    priority: arranged?.get(ltm.playlistName)?.priority ?? shippedPriority[ltm.playlistName] ?? 20 + index,
    category: Number(build) >= playlistRowsBuild ? arranged?.get(ltm.playlistName)?.category ?? null : null, ltm }));
}

// What the asset of a mode gives for a first win in it (UFortPlaylistAthena::FirstWinRewards), beside the season's own: a mode's `firstWinRewards`.
// 9.01's Wick's Bounty has it too (Umbrella_AssassinSuit), which its own challenge gives (events/wicksbounty.js).
// By PlaylistId, or by name for a mode whose id is another's too (resultsByName: Impossible Escape's PvE and PvP are both 1110), which the stats keep by name as well.
export const playlistFirstWinRewards = (playlist) => ltms.find((ltm) => ltm.firstWinRewards
  && (ltm.resultsByName ? ltm.playlistName.toLowerCase() === String(playlist).toLowerCase() : ltm.playlistId === Number(playlist)))?.firstWinRewards ?? [];
export const allPlaylistFirstWinRewards = () => [...new Set(ltms.flatMap((ltm) => ltm.firstWinRewards ?? []))];

// A playlist Epic's lobby put in a default mode's place (`replaces`: 6.20's and 6.21's Fortnitemares, 47 to 49; 7.20's Ice
// Storm, 282 to 284): while it ran it was the season's Solo, Duos or Squads, so its win is a main-mode win for the victory
// umbrellas (profiles/athena.js, Core-Backend #464), as the default's is.
export const takesDefaultsPlace = (playlistId) => ltms.some((ltm) => ltm.replaces && ltm.playlistId === Number(playlistId));

// The LTMs that take a default mode's place in the build's lobby now (Core-Backend #348: 6.20's and 6.21's Fortnitemares
// Solo, Duos and Squads, each `replaces` its default; 7.20's Ice Storm Solo, Duos and Squads the same): each of them that
// is on (ltmOn), while the admin panel lets them (settings fortnitemaresReplacesDefaults, on unless false). Returns
// {<default PlaylistName>: ltm}; a default whose LTM is off stays as shipped.
export const replacesDefaultsOn = (settingsValue) => settingsValue?.fortnitemaresReplacesDefaults !== false;
export function defaultReplacements(build, settingsValue = settingsProvider(), now = new Date()) {
  if (Number(build) < frontEndPlaylistBuild || !replacesDefaultsOn(settingsValue)) return {};
  // Only the build's own: replacing a default is that build's lobby, not a playlist offered elsewhere.
  return Object.fromEntries(ltms.filter((ltm) => ltm.replaces && inRange(ltm.builds, build) && ltmOn(ltm.id, build, settingsValue, now)).map((ltm) => [ltm.replaces, ltm]));
}

// The bucket a 7.20 match is assigned with (CoreV2 #490): in the half hour before the Ice Storm (events/icestorm.js
// iceKingStormSoon, which has why) the default Solo's, Duos' and Squads' matches are their Ice Storm playlist's (282 to
// 284, `replaces`), so the storm's Ice Legion comes to them; the lobby keeps the normal three until the storm. Only while
// that Ice Storm mode is on by its switch and the Ice Storm modes take the defaults' place (settings
// fortnitemaresReplacesDefaults). From 4.4 a bucket names its playlist, lowercased ("4727874:0:NAE:playlist_defaultsolo");
// the server sets the playlist by that name (CoreV2 AFortGameModeAthena::OnGivenMatchAssignment). Any other bucket, build
// or time: the bucket as it is.
export function iceStormMatchBucket(bucketId, build, settingsValue = settingsProvider(), now = new Date()) {
  const parts = String(bucketId ?? "").split(":");
  if (parts.length < 4 || !replacesDefaultsOn(settingsValue) || !iceKingStormSoon(now, build)) return bucketId;
  const ltm = ltms.find((entry) => entry.fromIceStorm && entry.replaces?.toLowerCase() === parts[3].toLowerCase() && hasLtm(entry.id, build));
  if (!ltm || (settingsValue?.matchmakingModes?.[ltm.id] === false && !allGameModesOn(settingsValue))) return bucketId;
  parts[3] = ltm.playlistName.toLowerCase();
  return parts.join(":");
}

// The lobby's EFortAthenaPlaylist of an event queue (UFortGameUserSettings' LastSelectedPlaylist): AthenaEvent1 to 8
// are 4 to 11, AthenaPlatoon 12 and AthenaEvent21 to 54 13 to 46 (3.2's SDK).
export const athenaPlaylistOfQueue = (queue) => (queue <= 8 ? queue + 3 : queue === 20 ? 12 : queue - 8);

// The lobby's LastSelectedPlaylist for an LTM on a build: its EFortAthenaPlaylist before 3.5.1, its playlist's name from it.
export const lastSelectedPlaylistOf = (ltm, build) => (playlistAssets(build) ? ltm.playlistName : athenaPlaylistOfQueue(ltm.queue));

// The build's new mode while its lobby offers it (the LTM), or null.
export const ltmNewMode = (build, settingsValue = settingsProvider(), now = new Date()) =>
  ltms.find((ltm) => isNewIn(ltm, build) && ltmOn(ltm.id, build, settingsValue, now)) ?? null;

// The event quests of the LTMs the requesting build offers now (running) or doesn't (events/fiftyfifty.js
// athenaEventQuestsOf).
// A quest several LTMs share (Blitz's, 3.1's Blitz children too) runs while any of them is on.
export function ltmQuests({ running }, build = currentBuild(), now = new Date()) {
  const settings = settingsProvider();
  // 3.5.1's Blitz Solo and Duos count no quest (quest351: their own tags).
  const questOf = (ltm) => (playlistAssets(build) && "quest351" in ltm ? ltm.quest351 : ltm.quest);
  // Only the LTMs the build's data has (hasLtm): an LTM offered beyond them has no quest in that build's data.
  const on = new Set(ltms.filter((ltm) => questOf(ltm) && hasLtm(ltm.id, build) && ltmOn(ltm.id, build, settings, now)).map(questOf));
  if (running) return [...on];
  return [...new Set(ltms.filter((ltm) => ltm.quest && !on.has(ltm.quest)).map((ltm) => ltm.quest))];
}

// When an LTM next starts or ends on the build's replay while Original dates is on (for the calendar's cacheExpire), or
// null.
export function nextLtmChange(build, settingsValue, now = new Date()) {
  if (settingsValue?.ltmOriginalDates !== true || allGameModesOn(settingsValue)) return null;
  const season = seasonOf(build);
  const times = ltms.flatMap((ltm) => windowsOf(ltm, settingsValue)).filter((window) => inRange(window.builds, build))
    .flatMap(({ start, end }) => [start, end]).map((moment) => nextReplayOf(moment, now, null, season).getTime());
  return times.length ? new Date(Math.min(...times)) : null;
}

// The admin panel's list (its Battle Royale Game Modes, after solo, duos and squads): each LTM with its window and
// builds, whether it is on by hand, and whether its window holds each season's replay now.
const versions = { [build110]: "1.10", [build111]: "1.11", [build21]: "2.1", [build23]: "2.3", [build24]: "2.4", [build242]: "2.4.2", [build25]: "2.5", [build30]: "3.0", [build31]: "3.1", [build311]: "3.1.1", [build32]: "3.2", [build33]: "3.3", [build351]: "3.5.1", [build352]: "3.5.2", [build36]: "3.6", [build40]: "4.0", [build41]: "4.1", [build42]: "4.2", [build440]: "4.4.0", [build441]: "4.4.1", [build442]: "4.4.2", [build450]: "4.5.0", [build45]: "4.5", [build500]: "5.0.0", [build50]: "5.0", [build5100]: "5.10.0", [build510]: "5.10", [build521]: "5.21", [build530]: "5.30", [build540]: "5.40", [build541]: "5.41", [build6000]: "6.00.0", [build600]: "6.00", [build6010]: "6.01.0", [build601]: "6.01", [build6020]: "6.02.0", [build602]: "6.02", [build6100]: "6.10.0", [build6101]: "6.10.1", [build610]: "6.10", [build620]: "6.20", [build621]: "6.21", [build622]: "6.22", [build630]: "6.30", [build631]: "6.31", [build700]: "7.00", [build710]: "7.10", [build720]: "7.20", [build730]: "7.30", [build740]: "7.40" };
const boundName = (bound) => (typeof bound === "number" ? versions[bound] ?? buildVersions[bound] ?? String(bound) : bound);
const buildRange = ([first, last]) => (first === last ? boundName(first) : `${boundName(first)} to ${boundName(last)}`);
// A window's day or moment for the admin panel: "YYYY-MM-DD" at midnight, else the ISO time; last, its last day.
const shownMoment = (ms) => (ms % 86400000 === 0 ? new Date(ms).toISOString().slice(0, 10) : new Date(ms).toISOString());
const shownWindow = ({ builds, start, end, season }) => ({ builds: buildRange(builds), start: shownMoment(start), end: shownMoment(end),
  last: new Date(end % 86400000 === 0 ? end - 86400000 : end).toISOString().slice(0, 10), season });
// The last build Core knows in a range (a changelist; past every known one for a range of builds Core doesn't have yet).
const lastBuildOf = (range) => (typeof range[1] === "number" ? range[1]
  : Math.max(...Object.keys({ ...buildVersions, ...versions }).map(Number).filter((build) => inRange(range, build)), 0) || 99999999);
// An LTM's windows for the admin panel: original, its first (null for none: off while Original dates is on); windows, all
// of them, each with its season; inWindow, whether one of each season's holds that season's replay now.
function originalOf(ltm, settingsValue, moments) {
  const windows = windowsOf(ltm, settingsValue);
  const shown = windows.map(shownWindow);
  return {
    original: shown[0] ? (({ season, ...first }) => first)(shown[0]) : null,
    windows: shown,
    inWindow: Object.fromEntries(ltm.seasons.map((season) => [season, windows.some((window) => window.season === season &&
      moments[season] >= window.start && moments[season] < window.end)]))
  };
}
export function ltmSchedule(settingsValue, now = new Date()) {
  const modes = settingsValue?.matchmakingModes ?? {};
  const moments = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((season) => [season, seasonMoment(now, null, season).getTime()]));
  return {
    originalDates: settingsValue?.ltmOriginalDates === true,
    // Every game mode on, over the switches and Original dates.
    allGameModes: allGameModesOn(settingsValue),
    // Close Encounters' day: the whole of it or one hour (#258).
    closeEncounters: closeEncountersSetting(settingsValue),
    // Whether 6.20's and 6.21's Fortnitemares modes take Solo's, Duos' and Squads' place while on (#348).
    fortnitemaresReplacesDefaults: replacesDefaultsOn(settingsValue),
    // Whether Original dates replays Fortnitemares Duos' and Squads' launch-day outage on 6.20 (#367).
    fortnitemaresOutage: fortnitemaresOutageOn(settingsValue),
    // Whether a live event with its own playlist offers it alone around the event (#436).
    lockEventPlaylists: eventPlaylistsLockOn(settingsValue),
    seasonMoments: Object.fromEntries(Object.entries(moments).map(([season, moment]) => [season, new Date(moment).toISOString()])),
    // Neither a tournament playlist (the Tournaments tab's) nor a game mode always on (7.00's Creative, #375) has a switch.
    // In the lobby's order (playlistorder.js), so the versions of a mode are beside each other in the panel too.
    list: orderPlaylists(ltms.filter((ltm) => !ltm.tournament && !ltm.alwaysOn && !ltm.shuffleOnly && !ltm.introOnly)).map((ltm) => ({
      id: ltm.id,
      arena: ltm.arena === true,
      name: ltm.name,
      playlistId: ltm.playlistId,
      eventFlag: ltm.eventFlag,
      queue: ltm.queue ?? null,
      playlistName: ltm.playlistName ?? null,
      // The lobby's name for it from 3.5.1 on, where its playlist asset names it otherwise (null where it doesn't).
      name351: ltm.name351 ?? null,
      seasons: ltm.seasons,
      // The last build that has it (its teams there: matchmaking/service.js playlistTeamsOf).
      lastBuild: lastBuildOf(ltm.builds),
      teams: ltm.teams,
      // A Creative island LTM's own teams and the island codes set for it (#466).
      playlistTeams: ltmTeamsOn(ltm, lastBuildOf(ltm.builds)),
      creativeIsland: ltm.creativeIsland === true,
      islandCodes: ltm.creativeIsland ? creativeLtmCodes(ltm.playlistName, settingsValue) : null,
      description: ltm.description,
      enabled: ltm.defaultOn ? modes[ltm.id] !== false : modes[ltm.id] === true,
      // The builds it is new in, where it is on whatever its switch (null for none): "3.2", "3.5.1 and 3.5.2".
      newIn: newInBuilds(ltm).map(boundName).join(" and ") || null,
      ...originalOf(ltm, settingsValue, moments)
    }))
  };
}
