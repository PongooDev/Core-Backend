// The playlists of earlier seasons a build's paks still hold, each with everything it loads (Core-Backend #440): its
// ModifierList, mission generator, GameData, loot tables, resource rates, supply drops and ItemsToFullyLoad, every one in
// the build's paks (FModel). An admin may turn such a playlist's mode on there (events/ltms.js heldLtms): Epic didn't
// offer it on the build, but the build plays it. Each entry is the build's own asset's [PlaylistId, MaxTeamCount,
// MaxTeamSize, MaxSquadSize]: a playlist's id can differ from its own season's (9.00's Playlist_Score_Squads is 100, 5.30's
// 103; 9.00's 103 is Playlist_Final_12). Only playlists whose last LTM is before the build are listed: a later season's
// playlist a build ships early may not be finished.
// Each list is the build's paks' FortniteGame/Content/Athena/Playlists (FModel), against events/ltms.js's LTMs of 1.11 to
// 8.51, keyed by the asset's own PlaylistName (not its file's: Playlist_Close_Squads.uasset is Playlist_Close_Squad). A
// playlist is listed only if every ModifierList, mission generator, GameData, loot, resource rates, supply drop and
// ItemsToFullyLoad entry it names is in the paks. Playlist_Music_Highest (7.30's Party at Pleasant Park, 8.51's Unvaulting)
// is a live event's, and the Ice Storm's, the Showdown's, the Arena's and the tournaments' playlists are their events', so
// none is listed.
// 9.00 (CL-6337466): 75. 9.01 (CL-6428087): the same 75, its 146 assets' ids and teams are 9.00's; its paks' Playlist_
// Unvaulted_Squads is 9.10's Unvaulted, a later build's, so it isn't listed.
// 9.10 (CL-6639283): 72, 9.01's less Playlist_Close_Squad, _Respawn_24 and _Snipers_Duos, which 9.10's rotations and Team
// Rumble run themselves; every id and size is 9.01's. CL-6573057 (Update v9.10) has no paks here and plays on CL-6639283's
// data (gamedata/read.js laterData): the 20 playlists 6639283 added (Creative's play-only ones, Downtown Drop, Fortnite_B_*_G,
// Lite_*) are none of an earlier season's, and the other ids and sizes are 9.01's in both, so its list is 6639283's; whether
// Content Update v9.10 changed a held playlist's other assets from Update v9.10 is not knowable without its paks.
// 9.20 (CL-6822798): 9.10's 72. Each of the 72 assets is the same in 9.20's paks as in 9.10's, and every asset each one
// names is in 9.20's paks. 9.20's 12 added assets: 7.40's Playlist_Sword_* (335 to 337), which 9.20's own rotation runs
// (events/ltms.js), Update v9.21's Horde Rush (Playlist_Mash_Squads, a later build's), Playlist_Tutorial_1 and seven
// Creative play-only playlists, none an earlier season's mode.
// 9.21 (CL-6922310): 9.20's. Its 177 playlist assets are 9.20's, each the same asset (the same scan of all its paks but the
// keyed pakchunk1007 and 1010); Horde Rush (Playlist_Mash_Squads) is 9.21's own (events/ltms.js).
const held900 = {
  Playlist_33: [151, 3, 33, 4],
  Playlist_50v50HE: [203, 2, 50, 4],
  Playlist_50v50SAU: [1993, 2, 50, 4],
  Playlist_5x20: [22, 5, 20, 4],
  Playlist_Ashton_Lg: [258, 2, 32, 4],
  Playlist_Ashton_Md: [257, 2, 24, 4],
  Playlist_Ashton_Sm: [256, 2, 20, 4],
  Playlist_Barrier: [204, 2, 24, 4],
  Playlist_Barrier_12: [206, 2, 12, 4],
  Playlist_Barrier_16: [207, 2, 16, 4],
  Playlist_Barrier_16_B_Lava: [226, 2, 16, 4],
  Playlist_Bling_Duos: [141, 100, 2, 2],
  Playlist_Bling_Solo: [140, 100, 1, 1],
  Playlist_Bling_Squads: [142, 100, 4, 4],
  Playlist_Blitz_Duos: [37, 100, 2, 2],
  Playlist_Blitz_Solo: [36, 100, 1, 1],
  Playlist_Blitz_Squad: [19, 100, 4, 4],
  Playlist_Classic_Duos: [215, 100, 2, 2],
  Playlist_Classic_Solo: [214, 100, 1, 1],
  Playlist_Classic_Squads: [216, 100, 4, 4],
  Playlist_Close_50: [4750, 2, 50, 4],
  Playlist_Close_Duos: [45, 100, 2, 2],
  Playlist_Close_Solo: [44, 100, 1, 1],
  Playlist_Close_Squad: [46, 100, 4, 4],
  Playlist_Deimos_50: [450, 2, 32, 4],
  Playlist_Disco_32: [217, 2, 32, 4],
  Playlist_Disco_32_Alt: [232, 2, 32, 4],
  Playlist_Fill_Duos: [350, 100, 2, 2],
  Playlist_Fill_Solo: [349, 100, 1, 1],
  Playlist_Fill_Squads: [351, 100, 4, 4],
  Playlist_Final_12: [103, 8, 12, 4],
  Playlist_Final_20: [104, 5, 20, 4],
  Playlist_FlyExplosives_Duos: [121, 100, 2, 2],
  Playlist_FlyExplosives_Solo: [120, 100, 1, 1],
  Playlist_FlyExplosives_Squads: [122, 100, 4, 4],
  Playlist_Green_Squad: [312, 100, 4, 4],
  Playlist_Ground_Squads: [112, 100, 4, 4],
  Playlist_Hard_Squads: [242, 100, 4, 4],
  Playlist_HighExplosives_Solo: [23, 100, 1, 1],
  Playlist_HighExplosives_Squads: [24, 100, 4, 4],
  Playlist_Hover: [320, 2, 40, 4],
  Playlist_Hover_48: [348, 2, 24, 4],
  Playlist_Hover_64: [326, 2, 32, 4],
  Playlist_Love_Duos: [346, 100, 2, 2],
  Playlist_Love_Solo: [345, 100, 1, 1],
  Playlist_Love_Squads: [347, 100, 4, 4],
  Playlist_Omaha: [285, 2, 20, 4],
  Playlist_Respawn_24: [280, 2, 20, 4],
  Playlist_Score_Duos: [102, 100, 2, 2],
  Playlist_Score_Solo: [101, 100, 1, 1],
  Playlist_Score_Squads: [100, 100, 4, 4],
  Playlist_Slide_Duos: [161, 100, 2, 2],
  Playlist_Slide_Solo: [160, 100, 1, 1],
  Playlist_Sneaky_Solo: [260, 100, 1, 1],
  Playlist_Snipers: [41, 100, 4, 4],
  Playlist_Snipers_Duos: [40, 100, 2, 2],
  Playlist_Snipers_Solo: [39, 100, 1, 1],
  Playlist_Soaring_50s: [53, 2, 50, 4],
  Playlist_Soaring_Duos: [186, 100, 2, 2],
  Playlist_Soaring_Solo: [185, 100, 1, 1],
  Playlist_Soaring_Squads: [187, 100, 4, 4],
  Playlist_SolidGold_Duos: [34, 100, 2, 2],
  Playlist_SolidGold_Solo: [26, 100, 1, 1],
  Playlist_Steady_Duos: [161, 100, 2, 2],
  Playlist_Steady_Solo: [160, 100, 1, 1],
  Playlist_Steady_Squads: [162, 100, 4, 4],
  Playlist_Toss_Duos: [341, 100, 2, 2],
  Playlist_Toss_Solo: [340, 100, 1, 1],
  Playlist_Toss_Squads: [342, 100, 4, 4],
  Playlist_Vamp_Duo: [266, 100, 2, 2],
  Playlist_Vamp_Solo: [265, 100, 1, 1],
  Playlist_Vamp_Squad: [267, 100, 4, 4],
  Playlist_WW_Duos: [901, 100, 2, 2],
  Playlist_WW_Solo: [900, 100, 1, 1],
  Playlist_WW_Squads: [902, 100, 4, 4]
};
const held910 = {
  Playlist_33: [151, 3, 33, 4],
  Playlist_50v50HE: [203, 2, 50, 4],
  Playlist_50v50SAU: [1993, 2, 50, 4],
  Playlist_5x20: [22, 5, 20, 4],
  Playlist_Ashton_Lg: [258, 2, 32, 4],
  Playlist_Ashton_Md: [257, 2, 24, 4],
  Playlist_Ashton_Sm: [256, 2, 20, 4],
  Playlist_Barrier: [204, 2, 24, 4],
  Playlist_Barrier_12: [206, 2, 12, 4],
  Playlist_Barrier_16: [207, 2, 16, 4],
  Playlist_Barrier_16_B_Lava: [226, 2, 16, 4],
  Playlist_Bling_Duos: [141, 100, 2, 2],
  Playlist_Bling_Solo: [140, 100, 1, 1],
  Playlist_Bling_Squads: [142, 100, 4, 4],
  Playlist_Blitz_Duos: [37, 100, 2, 2],
  Playlist_Blitz_Solo: [36, 100, 1, 1],
  Playlist_Blitz_Squad: [19, 100, 4, 4],
  Playlist_Classic_Duos: [215, 100, 2, 2],
  Playlist_Classic_Solo: [214, 100, 1, 1],
  Playlist_Classic_Squads: [216, 100, 4, 4],
  Playlist_Close_50: [4750, 2, 50, 4],
  Playlist_Close_Duos: [45, 100, 2, 2],
  Playlist_Close_Solo: [44, 100, 1, 1],
  Playlist_Deimos_50: [450, 2, 32, 4],
  Playlist_Disco_32: [217, 2, 32, 4],
  Playlist_Disco_32_Alt: [232, 2, 32, 4],
  Playlist_Fill_Duos: [350, 100, 2, 2],
  Playlist_Fill_Solo: [349, 100, 1, 1],
  Playlist_Fill_Squads: [351, 100, 4, 4],
  Playlist_Final_12: [103, 8, 12, 4],
  Playlist_Final_20: [104, 5, 20, 4],
  Playlist_FlyExplosives_Duos: [121, 100, 2, 2],
  Playlist_FlyExplosives_Solo: [120, 100, 1, 1],
  Playlist_FlyExplosives_Squads: [122, 100, 4, 4],
  Playlist_Green_Squad: [312, 100, 4, 4],
  Playlist_Ground_Squads: [112, 100, 4, 4],
  Playlist_Hard_Squads: [242, 100, 4, 4],
  Playlist_HighExplosives_Solo: [23, 100, 1, 1],
  Playlist_HighExplosives_Squads: [24, 100, 4, 4],
  Playlist_Hover: [320, 2, 40, 4],
  Playlist_Hover_48: [348, 2, 24, 4],
  Playlist_Hover_64: [326, 2, 32, 4],
  Playlist_Love_Duos: [346, 100, 2, 2],
  Playlist_Love_Solo: [345, 100, 1, 1],
  Playlist_Love_Squads: [347, 100, 4, 4],
  Playlist_Omaha: [285, 2, 20, 4],
  Playlist_Score_Duos: [102, 100, 2, 2],
  Playlist_Score_Solo: [101, 100, 1, 1],
  Playlist_Score_Squads: [100, 100, 4, 4],
  Playlist_Slide_Duos: [161, 100, 2, 2],
  Playlist_Slide_Solo: [160, 100, 1, 1],
  Playlist_Sneaky_Solo: [260, 100, 1, 1],
  Playlist_Snipers: [41, 100, 4, 4],
  Playlist_Snipers_Solo: [39, 100, 1, 1],
  Playlist_Soaring_50s: [53, 2, 50, 4],
  Playlist_Soaring_Duos: [186, 100, 2, 2],
  Playlist_Soaring_Solo: [185, 100, 1, 1],
  Playlist_Soaring_Squads: [187, 100, 4, 4],
  Playlist_SolidGold_Duos: [34, 100, 2, 2],
  Playlist_SolidGold_Solo: [26, 100, 1, 1],
  Playlist_Steady_Duos: [161, 100, 2, 2],
  Playlist_Steady_Solo: [160, 100, 1, 1],
  Playlist_Steady_Squads: [162, 100, 4, 4],
  Playlist_Toss_Duos: [341, 100, 2, 2],
  Playlist_Toss_Solo: [340, 100, 1, 1],
  Playlist_Toss_Squads: [342, 100, 4, 4],
  Playlist_Vamp_Duo: [266, 100, 2, 2],
  Playlist_Vamp_Solo: [265, 100, 1, 1],
  Playlist_Vamp_Squad: [267, 100, 4, 4],
  Playlist_WW_Duos: [901, 100, 2, 2],
  Playlist_WW_Solo: [900, 100, 1, 1],
  Playlist_WW_Squads: [902, 100, 4, 4]
};

// 9.30 (CL-7095426): 9.21's less Solid Gold's Duos and Solo (Playlist_SolidGold_Duos and _Solo: 9.30's assets of those names
// are The Blues, MissionGen_Blue and "All weapon drops are Rare", so no earlier Solid Gold holds there). Its other held
// assets are 9.21's (the held910 sizes against 9.30's playlist dump; 237 assets, all its paks but the keyed pakchunk1011).
const held930 = Object.fromEntries(Object.entries(held910).filter(([playlistName]) => !playlistName.startsWith("Playlist_SolidGold_")));
// 9.40 (CL-7315705): 9.30's. Each held asset is the same in 9.40's playlist dump as in 9.30's (231 assets, all its paks but
// the keyed pakchunk1002), and every asset each one names is in 9.40's paks; 9.40 drops the 14 Days of Summer's Bison, Pow,
// Race and Tag playlists (none an earlier season's) and adds nine Creative play-only ones.
// 9.41 (CL-7609292): 9.40's. Its playlist dump is 9.40's exactly (the same 231 assets, all its paks but the keyed
// pakchunk1001).
// 10.00 (CL-7704164; CL-7658179 on its data): 9.41's 70 and Season 9's own 25 (the playlists of Season 9's LTMs, events/
// ltms.js, Season 9 being 10.00's earlier season), against 10.00's playlist dump (225 assets, all its paks but the keyed
// pakchunk1000): each listed asset is 9.41's, or differs from it only by its GameplayTagContainer (Team Rumble's playlists
// add Athena.Playlist.TeamRumble), UIDescription, ResourceRates (Heavy Metal's own) or, for Solid Gold, its mission
// generator and name (9.30's to 9.41's Playlist_SolidGold_* were The Blues; 10.00's are Solid Gold again), and every
// /Game/ path it names is in 10.00's paks. Team Rumble (Playlist_Respawn_24) and Playground are 10.00's own (events/ltms.js).
const held1000 = {
  ...held930,
  Playlist_50v50: [50, 2, 50, 4],
  Playlist_Beagles_Duos: [1026, 100, 2, 2],
  Playlist_Behind_Duos: [1018, 100, 2, 2],
  Playlist_Care_Duos: [1009, 100, 2, 2],
  Playlist_Close_Squad: [46, 100, 4, 4],
  Playlist_Heavy_Squads: [372, 100, 4, 4],
  Playlist_Low_Squads: [252, 100, 4, 4],
  Playlist_Mash_Squads: [514, 1, 4, 4],
  Playlist_Paradise_Squads: [1013, 100, 4, 4],
  Playlist_Respawn_20_Lava: [1001, 2, 20, 4],
  Playlist_Respawn_20_Sif: [1023, 2, 20, 4],
  Playlist_Respawn_Squads: [283, 48, 4, 4],
  Playlist_Snipers_Duos: [40, 100, 2, 2],
  Playlist_SolidGold_Squads: [27, 100, 4, 4],
  Playlist_Strategic_Squads: [1038, 100, 4, 4],
  Playlist_Swap_Squads_Respawn: [1043, 48, 4, 4],
  Playlist_Sword_Duos: [336, 100, 2, 2],
  Playlist_Sword_Solo: [335, 100, 1, 1],
  Playlist_Sword_Squads: [337, 100, 4, 4],
  Playlist_Tank_Squads: [1016, 100, 4, 4],
  Playlist_Trios: [201, 100, 3, 3],
  Playlist_Unvaulted_Squads: [332, 100, 4, 4],
  Playlist_Wax_Duos: [1003, 72, 2, 2],
  Playlist_Wax_Solo: [1002, 72, 1, 1],
  Playlist_Wax_Squads: [1004, 72, 4, 4]
};
// 10.10 (CL-7955722): 10.00's. Against 10.10's playlist dump (232 assets, all its paks but the keyed pakchunk1002) each held
// asset is 10.00's but for its GameplayTagContainer, Heavy Metal's Squads PlaylistUIData, Team Rumble's Squads texts and
// Soaring 50s's (10.10's own Modifier_Soaring_50s, its loot tables and game data; the same id and sizes), and every /Game/
// path each one names is in 10.10's paks.
const held1010 = held1000;
// 10.20 (CL-8456527): 10.10's less Score Royale (Playlist_Score_Solo, _Duos and _Squads, gone from 10.20's paks with their
// Athena/Playlists/Score folder). Against 10.20's playlist dump (232 assets, all its paks but the keyed pakchunk1003) every
// other held asset has 10.10's id and sizes; Ashton's three and Mash's (no PlaylistUIDataList), Wax's three (one
// PlaylistUIData, WaxUIData_Win), Close Encounters' three (AGID_BoostJumpPack_Shotguns in ItemsToFullyLoad),
// Soaring 50s's (bDisplayRespawnWidget, DBNOType NotWhenRespawning) and Team Rumble's Squads (no AirCraftBehavior) differ,
// and all 848 /Game/ paths the 92 name are in 10.20's paks (its file list).
const { Playlist_Score_Duos: _scoreDuos, Playlist_Score_Solo: _scoreSolo, Playlist_Score_Squads: _scoreSquads, ...held1020 } = held1010;
// 10.30 (CL-8569414): 10.20's. Its playlist dump (235 assets, all its paks but the keyed pakchunk1002, 1005, 1010 and 1014)
// is 10.20's and the three Playlist_Ox_Fortnite_B_* (Athena.Playlist.FortniteB, MissionGen_Fortnite_B: a work-in-progress
// mode no update shipped, not held); each of the 92 held is the same asset as 10.20's (their ids and sizes), and all 848
// /Game/ paths they name are in 10.30's paks (its file list).
const held1030 = held1020;
// 10.31 (CL-8723043): 10.30's. Its playlist dump (235 assets, all its paks but the keyed pakchunk1001, 1003, 1006 and 1009)
// has 10.30's names; each of the 92 held has 10.30's properties, and only the default and Arena/Showdown playlists change.
const held1031 = held1030;
// 10.40 (CL-9380822): 10.31's. Its playlist dump (246 assets, all its paks but the keyed pakchunk1001) is 10.31's and The
// Combine's Playlist_Crucible_Solo and Zone Wars' ten Playlist_Creative_ZebraWallet_* (events/ltms.js); 85 of the 92 held
// have 10.31's properties and the other seven differ only in their RespawnType or texts (Soaring 50s, Team Rumble's Lava,
// Siphon and Squads, Wick's Bounty's three), and all 848 /Game/ paths they name are in 10.40's paks (its file list).
const held1040 = held1031;
// 11.00 (CL-9603448; CL-9562734 on its data, Core-Backend #474): 10.40's 92 less the seven its paks dropped (Ashton's three,
// Playlist_Green_Squad, Wax's three), and Season X's Arsenal (Playlist_Gungame_Reverse) and The Combine
// (Playlist_Crucible_Solo), Season X being 11.00's earlier season. Against 11.00's playlist dump (259 assets, all 27 of its
// paks) each has 10.40's id and sizes; Chapter 2 adds GameType and InMatchXPRewardScalar to every one and changes most
// GameplayTagContainers and a few loot tables, and all 803 /Game/ paths the 87 name are in 11.00's paks (its file list).
// Team Rumble (Playlist_Respawn_24) and Playground are 11.00's own (events/ltms.js); The End's Playlist_Music_High is a live
// event's, so it isn't listed.
const { Playlist_Ashton_Lg: _ashtonLg, Playlist_Ashton_Md: _ashtonMd, Playlist_Ashton_Sm: _ashtonSm, Playlist_Green_Squad: _greenSquad,
  Playlist_Wax_Duos: _waxDuos, Playlist_Wax_Solo: _waxSolo, Playlist_Wax_Squads: _waxSquads, ...held1040Kept } = held1040;
const held1100 = {
  ...held1040Kept,
  Playlist_Crucible_Solo: [997, 1, 1, 1],
  Playlist_Gungame_Reverse: [999, 20, 1, 1]
};
// 11.01 (CL-9728272): 11.00's. Its 259 playlists are 11.00's; the 87 held have 11.00's properties, and the 223 /Game/ paths they
// name are in 11.01's paks (its file list).
const held1101 = held1100;
// 11.10 (CL-9901083): 11.01's less The Combine, which 11.10 runs itself (events/ltms.js). Against 11.10's playlist dump (277
// assets, all 29 of its paks) each has 11.01's id and sizes; High Explosives' and Snipers' five and Solid Gold's Squads gain the
// default modes' Fortnitemares fiends (ModifierList FrogStalkerModifier, AdditionalLevels FrogStalkerMap), and the 225 /Game/
// paths they name are in 11.10's paks (its file list).
const { Playlist_Crucible_Solo: _crucible, ...held1110 } = held1101;
// 11.11 (CL-10082788): 11.10's and Fortnitemares' two, the Storm King and The Combine's Halloween course, over by its day. Against
// 11.11's playlist dump (277 assets, all its paks) each has 11.10's id and sizes; the ten with Fortnitemares' fiends lose them.
// 11.20 (CL-10297577) holds the same: in its playlist dump (282 assets) each has 11.11's id and sizes.
const held1111 = { ...held1110, Playlist_Crucible_Solo: [997, 1, 1, 1], Playlist_DADBRO_Squads: [1069, 1, 16, 4] };
// 12.61's playlists that 13.00's paks no longer have (its playlist dump against 12.61's).
const gone1300 = ["Playlist_Blitz_Duos", "Playlist_Blitz_Solo", "Playlist_Blitz_Squad", "Playlist_HighExplosives_Solo", "Playlist_HighExplosives_Squads",
  "Playlist_Sneaky_Solo", "Playlist_Snipers", "Playlist_Snipers_Solo", "Playlist_Snipers_Duos", "Playlist_Tank_Squads", "Playlist_Toss_Duos",
  "Playlist_Toss_Solo", "Playlist_Toss_Squads", "Playlist_Gungame_Reverse"];
// What 13.20's paks don't have of it: Blitz's, Close Encounters' and Sniper Shootout's Squads are renamed (Playlist_Blitz_Squads,
// Playlist_Close_Squads, Playlist_Snipers_Squads), and Siphon (Playlist_Vamp_*) is gone.
const gone1320 = ["Playlist_Blitz_Squad", "Playlist_Close_Squad", "Playlist_Snipers", "Playlist_Tank_Squads", "Playlist_Toss_Duos", "Playlist_Toss_Solo",
  "Playlist_Toss_Squads", "Playlist_Vamp_Duo", "Playlist_Vamp_Solo", "Playlist_Vamp_Squad", "Playlist_Gungame_Reverse"];
// What 13.30's don't: the renamed Squads (Siphon's is Playlist_Vamp_Squads) and Tank Battle.
const gone1330 = ["Playlist_Blitz_Squad", "Playlist_Close_Squad", "Playlist_Snipers", "Playlist_Tank_Squads", "Playlist_Vamp_Squad"];
export const buildPlaylists = {
  6337466: held900,
  6428087: held900,
  6573057: held910,
  6639283: held910,
  6822798: held910,
  6922310: held910,
  7095426: held930,
  7315705: held930,
  7609292: held930,
  7658179: held1000,
  7704164: held1000,
  7955722: held1010,
  8456527: held1020,
  8569414: held1030,
  8723043: held1031,
  9380822: held1040,
  9562734: held1100,
  9603448: held1100,
  9728272: held1101,
  9901083: held1110,
  10082788: held1111,
  10297577: held1111,
  // 11.21 (CL-10481509) too: its 282 playlist assets keep 11.11's ids and sizes (only the LTMs' rating fields changed).
  10481509: held1111,
  // 11.30 (CL-10708866) too: 11.21's playlist assets keep their ids and sizes; its new ones (Creative's matchmade play-only
  // playlists, the Galileo event's, unreleased Pow, Race and Wax) aren't served.
  10708866: held1111,
  // 11.31 (CL-10800459): its playlist dump (344 assets, all its paks but the keyed 1008, 1010, 1012, 1013 and 1017) has 11.30's
  // and Battle Lab's (Playlist_BattleLab, events/ltms.js); Arsenal (Playlist_Gungame_Reverse, Winterfest's) is 16 teams now, and
  // the Zone Wars Creative ones' team counts changed (theirs are events/ltms.js's).
  10800459: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 11.40 (CL-11039906): its playlist dump (339 assets, all its paks) has 11.31's with the same ids and sizes, without the Galileo
  // show's Playlist_Music_*, and Creative's Sourdropper _BF copies (not served, events/ltms.js).
  11039906: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 11.50 (CL-11265652): its playlist dump (344 assets, all its paks) has 11.40's with the same ids and sizes; the new ones are the
  // Sourdropper islands' _Partyof3 copies and Playlist_Showdown_SourDropper (events/ltms.js, Search and Destroy).
  11265652: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.00 (CL-11556442): its playlist dump (351 assets, all its paks) has 11.50's with the same ids and sizes; the new ones are
  // Creative play-only playlists and the unreleased Playlist_Mang ones (events/ltms.js), none an earlier season's.
  11556442: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.10 (CL-11883027): its playlist dump (358 assets, all its paks) has 12.00's with the same ids and sizes; the new ones are a
  // live event's Playlist_Music_* and Creative's play-only Playlist_Creative_MMS_50PlayerStandard, neither served.
  11883027: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.21 (CL-12353830): its playlist dump (397 assets, all its paks) has 12.10's with the same ids and sizes; the new ones are the
  // Spy Games Operations (events/ltms.js), Cobalt's unfinished copies, Playlist_Tutorial_DefensiveBuilding and Creative play-only
  // and Showdown playlists, none an earlier season's.
  12353830: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.30 (CL-12624643): its playlist dump (413 assets, all its paks) has 12.21's with the same ids and sizes (Playlist_Tutorial_1's
  // MaxTeamCount is 2 now); the new ones are Operation: Infiltration's map copies, Playlist_Bismuth_Solo and the Operations'
  // tournament copies (events/ltms.js), none served.
  // 12.30's earlier CL-12493283 (Core-Launcher #32) plays on CL-12624643's data, so it serves CL-12624643's.
  12493283: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  12624643: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.40 (CL-12837456): its playlist dump (419 assets, all its paks) has 12.30's with the same ids and sizes (the Playtest copies'
  // MaxPlayers 60, the Music ones renamed "Jerky"); the new ones are Operation: Knockout's Duos (Playlist_Cobalt_Duos_P_Respawn,
  // events/ltms.js) and test copies (_Respawn_2/_4/_8), Playlist_Arsenic_* (a placeholder, "[PH] Arsenic"), Playlist_NowPlaying
  // (Risky Reels' screenings, a later build's) and Playlist_Showdown_Blitz_Squads, none an earlier season's.
  12837456: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.41 (CL-12905909): its playlist dump (419 assets) has 12.40's with the same ids and sizes; the Music ones load Astronomical's
  // emotes (events/ltms.js astronomical) and Playlist_NowPlaying gains Athena.Playlist.50Soaring.
  12905909: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.50 (CL-13137020): its playlist dump (421 assets) has 12.41's with the same ids and sizes, less Playlist_Arsenic_*; the new ones
  // are Party Royale's (Playlist_Papaya, _PapayaSmall, _PapayaBig), Operation: Payload's (Playlist_Uranium_P) and Update v12.60's
  // Playlist_Infiltration (events/ltms.js), none an earlier season's.
  13137020: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.60 (CL-13315662): its playlist dump (427 assets) has each of 12.50's 88 listed here with the same id and sizes (read one by one);
  // the new ones are Spy Games' (Operation: Infiltration, Payload's _P_B copy, the Operations' Showdown copies; events/ltms.js), none
  // an earlier season's.
  13315662: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 12.61 (CL-13498980): its playlist dump has each of 12.60's 88 listed here with the same id and sizes.
  13498980: { ...held1111, Playlist_Gungame_Reverse: [999, 16, 1, 1] },
  // 13.00 (CL-13649278): its playlist dump (411 assets) has 74 of 12.61's 88 with the same id and sizes; the other 14 are gone from
  // its paks (gone1300). Its one new asset is Playlist_Gibson200_Squads_Temp (events/ltms.js), not an earlier season's.
  13649278: Object.fromEntries(Object.entries(held1111).filter(([name]) => !gone1300.includes(name))),
  // 13.20 (CL-13777676): its playlist dump (431 assets) has 77 of the 88 with the same id and sizes: 13.00's 74 less Siphon's three and
  // Playlist_Close_Squad, and Blitz, High Explosives, Sneaky Silencers and Sniper Shootout back (its Summer Splash runs some, events/ltms.js).
  13777676: Object.fromEntries(Object.entries(held1111).filter(([name]) => !gone1320.includes(name))),
  // 13.30 (CL-13884634): its playlist dump (434 assets) has 82 of the 88 with the same id and sizes: Siphon's Solo and Duos, Catch!
  // and Arsenal are back. Playlist_Respawn_Squads is Payback! now, 40 squads.
  13884634: { ...Object.fromEntries(Object.entries(held1111).filter(([name]) => !gone1330.includes(name))), Playlist_Gungame_Reverse: [999, 16, 1, 1],
    Playlist_Respawn_Squads: [283, 40, 4, 4] },
  // 13.40 (CL-14113327): its playlist dump has each of 13.30's 83 with the same id and sizes, and Tank Battle's Squads back.
  14113327: { ...Object.fromEntries(Object.entries(held1111).filter(([name]) => !gone1330.includes(name) || name === "Playlist_Tank_Squads")),
    Playlist_Gungame_Reverse: [999, 16, 1, 1], Playlist_Respawn_Squads: [283, 40, 4, 4] }
};
// 14.00 (CL-14211474): its playlist dump has each of 13.40's with the same id and sizes, and these with everything they load,
// each seen to load (Air Royale on 14.00, the others on 14.10): Air Royale, Wick's Bounty, Power Up, two Rumbles, Payload,
// Solid Gold, Close Encounters, One Shot, Unvaulted and Storm Chasers. Operation: Infiltration and Knockout from 14.10, where Core was seen
// to run their rounds.
buildPlaylists[14211474] = { ...buildPlaylists[14113327],
  Playlist_Goose_Duos: [301, 16, 2, 2], Playlist_Wax_Solo: [1002, 72, 1, 1], Playlist_Pow_Solo: [1005, 40, 1, 1],
  Playlist_Rumble_Op: [280, 2, 16, 4], Playlist_RespawnPB_Duos: [284, 40, 2, 2], Playlist_Uranium_P: [888, 2, 8, 4],
  Playlist_SolidGold_Solo: [26, 100, 1, 1], Playlist_SolidGold_Duos: [34, 100, 2, 2], Playlist_Close_Squads: [46, 100, 4, 4],
  Playlist_Low_Solo: [250, 100, 1, 1], Playlist_Low_Duos: [251, 100, 2, 2], Playlist_Unvaulted_Duos: [331, 100, 2, 2],
  Playlist_Wax_Duos: [1003, 72, 2, 2], Playlist_Wax_Squads: [1004, 72, 4, 4], Playlist_Race: [1024, 20, 2, 2] };
// 14.10 (CL-14312695): 14.00's with the same ids and sizes but Playlist_Goose_Duos, gone (both builds' Playlist_* assets compared). Its new ones are in ltms.js.
// Knockout's squads come before its duos: both are 24524, and an id alone means the squads.
buildPlaylists[14312695] = { ...Object.fromEntries(Object.entries(buildPlaylists[14211474]).filter(([name]) => name !== "Playlist_Goose_Duos")),
  Playlist_Infiltration: [1089, 2, 8, 4], Playlist_Cobalt_Squads_P_Respawn: [24524, 16, 4, 4], Playlist_Cobalt_Duos_P_Respawn: [24524, 16, 2, 2] };
// 14.20 (CL-14354056): 14.10's, and Playlist_Goose_Duos again.
buildPlaylists[14354056] = { ...buildPlaylists[14312695], Playlist_Goose_Duos: buildPlaylists[14211474].Playlist_Goose_Duos };
// 14.30 (CL-14456520): 14.20's, with the same ids and sizes (its assets read).
buildPlaylists[14456520] = buildPlaylists[14354056];
// 14.40 (CL-14550713): 14.30's, with the same ids and sizes (its assets read), but Playlist_Goose_Duos, gone.
buildPlaylists[14550713] = Object.fromEntries(Object.entries(buildPlaylists[14456520]).filter(([name]) => name !== "Playlist_Goose_Duos"));
// 14.50 (CL-14643651): 14.40's, with the same ids and sizes (both builds' assets compared).
buildPlaylists[14643651] = buildPlaylists[14550713];
// 14.60 (CL-14786821): 14.50's, with the same ids and sizes (both builds' assets compared), but Playlist_Crucible_Solo, gone.
buildPlaylists[14786821] = Object.fromEntries(Object.entries(buildPlaylists[14643651]).filter(([name]) => name !== "Playlist_Crucible_Solo"));
// 15.00 (CL-14835335): 14.60's, with the same ids and sizes (its assets read).
buildPlaylists[14835335] = buildPlaylists[14786821];
// 15.10 (CL-14937640 and CL-15014719): 15.00's, with the same ids and sizes (both builds' assets compared), and Air Royale and four of Tilted Taxis' are back.
buildPlaylists[15014719] = { ...buildPlaylists[14835335], Playlist_Goose_Duos: [301, 16, 2, 2], Playlist_Nitrogen_Solo: [10312, 16, 1, 1],
  Playlist_Nitrogen12_Duos: [10316, 6, 2, 2], Playlist_Nitrogen12_Trios: [10317, 4, 3, 3], Playlist_Nitrogen14_Duos: [10319, 7, 2, 2] };
buildPlaylists[14937640] = buildPlaylists[15014719];
// 15.20 (CL-15070882): 15.10's, with the same ids and sizes (its assets read; the nine whose file has another name than the playlist are still there).
buildPlaylists[15070882] = buildPlaylists[15014719];
// 15.21 (CL-15083856): 15.20's, no playlist asset of the two paks differs but in its game data curves.
buildPlaylists[15083856] = buildPlaylists[15070882];
// 15.30 (CL-15341163): 15.21's (both builds' assets compared) without the six whose assets are gone, and NFL Rumble is sixteen a team there.
const goneFrom1530 = new Set(["Barrier", "Barrier_12", "Barrier_16", "Barrier_16_B_Lava", "Vamp_Duo", "Infiltration"].map((name) => `Playlist_${name}`));
buildPlaylists[15341163] = { ...Object.fromEntries(Object.entries(buildPlaylists[15083856]).filter(([name]) => !goneFrom1530.has(name))), Playlist_Omaha: [285, 2, 16, 4] };
// 15.50 (CL-15526472): 15.30's (both builds' assets compared) without the 40 whose assets are gone. Mando's Bounty and NFL Rumble are still there, Rally Royale is
// back, its Squads six teams, and Air Royale's three of 16 players have other ids.
const goneFrom1550 = new Set(["33", "50v50HE", "50v50SAU", "5x20", "Close_50", "Deimos_50", "Disco_32", "Disco_32_Alt",
  "Ground_Squads", "Hard_Squads", "Hover", "Hover_48", "Hover_64", "Slide_Duos", "Slide_Solo", "Soaring_Duos", "Soaring_Solo", "Soaring_Squads",
  "Steady_Duos", "Steady_Solo", "Steady_Squads", "Beagles_Duos", "Behind_Duos", "Care_Duos", "Mash_Squads", "Paradise_Squads",
  "Respawn_20_Lava", "Respawn_20_Sif", "Respawn_Squads", "Strategic_Squads", "Swap_Squads_Respawn", "DADBRO_Squads", "Wax_Solo", "Pow_Solo",
  "RespawnPB_Duos", "Uranium_P", "Wax_Duos", "Wax_Squads", "Race", "Goose_Duos"].map((name) => `Playlist_${name}`));
buildPlaylists[15526472] = { ...Object.fromEntries(Object.entries(buildPlaylists[15341163]).filter(([name]) => !goneFrom1550.has(name))),
  Playlist_Vendetta_Solo: [1101, 48, 1, 1], Playlist_Vendetta_Duos: [1102, 48, 2, 2], Playlist_Vendetta_Trios: [1104, 48, 3, 3], Playlist_Vendetta_Squads: [1103, 48, 4, 4],
  Playlist_Argon_Solo: [10012, 16, 1, 1], Playlist_Argon_Duos: [10011, 8, 2, 2], Playlist_Argon_Squads: [10013, 6, 4, 4],
  Playlist_Goose_Solo_16: [309, 16, 1, 1], Playlist_Goose_Duos_16: [306, 8, 2, 2], Playlist_Goose_Squads_16: [310, 4, 4, 4] };
// 16.00 (CL-15685441): 15.50's, with the same ids and sizes (both builds' assets compared), without the 11 whose assets are gone.
const goneFrom1600 = new Set(["Nitrogen_Solo", "Nitrogen12_Duos", "Nitrogen12_Trios", "Nitrogen14_Duos", "Vendetta_Solo", "Vendetta_Duos", "Vendetta_Trios", "Vendetta_Squads",
  "Goose_Solo_16", "Goose_Duos_16", "Goose_Squads_16"].map((name) => `Playlist_${name}`));
buildPlaylists[15685441] = Object.fromEntries(Object.entries(buildPlaylists[15526472]).filter(([name]) => !goneFrom1600.has(name)));
// 16.10 (CL-15913292): 16.00's, with the same ids and sizes (both builds' assets compared); Bodyguard, The Floor Is Lava and Shockwave are back.
buildPlaylists[15913292] = { ...buildPlaylists[15685441],
  Playlist_Bodyguard_Duos: [1179, 100, 2, 2], Playlist_Bodyguard_Trios: [1179, 100, 3, 3], Playlist_Bodyguard_Squads: [1177, 100, 4, 4],
  Playlist_Melt_Solo: [10091, 100, 1, 1], Playlist_Melt_Duos: [10191, 100, 2, 2], Playlist_Melt_Squads: [10291, 100, 4, 4], Playlist_Melt_Trios: [10791, 100, 3, 3],
  Playlist_MeltDisarmed_Solo: [10092, 100, 1, 1], Playlist_MeltDisarmed_Duos: [10192, 100, 2, 2], Playlist_MeltDisarmed_Squads: [10292, 100, 4, 4],
  Playlist_MeltDisarmed_Trios: [10792, 100, 3, 3],
  Playlist_PhosphorusWipeout_Solo: [10026, 5, 1, 1], Playlist_PhosphorusWipeout_Duos: [10027, 5, 2, 2], Playlist_PhosphorusWipeout_Trios: [10027, 5, 3, 3],
  Playlist_PhosphorusWipeout_Squads: [10028, 5, 4, 4] };
// 16.20 (CL-15987165): 16.10's but for these, with the same ids and sizes (both builds' assets compared); Comeback and Arsenal are back, Team Up! Aloy & Lara is new.
const goneIn1620 = /^Playlist_(50v50|Argon|Bodyguard|Heavy|Low|Melt|MeltDisarmed|PhosphorusWipeout|Sneaky|Soaring|Toss)(_|$)/;
buildPlaylists[15987165] = { ...Object.fromEntries(Object.entries(buildPlaylists[15913292]).filter(([name]) => !goneIn1620.test(name))),
  Playlist_50v50_ValetOff: [8850, 2, 50, 4], Playlist_LeadAlloy_Duos: [34, 100, 2, 2], Playlist_Rebirth_Solo: [10058, 40, 1, 1],
  Playlist_Rebirth_Duos: [10060, 40, 2, 2], Playlist_Rebirth_Trios: [10059, 39, 3, 3], Playlist_Rebirth_Squads: [10059, 40, 4, 4],
  Playlist_Gungame_Reverse: [999, 16, 1, 1] };
// 16.30 (CL-16163563): 16.20's with the same ids and sizes (both builds' assets compared), and these. Without Team Up! Aloy & Lara: its playlist has lost its name, and the
// loot tables its weapons.
buildPlaylists[16163563] = { ...Object.fromEntries(Object.entries(buildPlaylists[15987165]).filter(([name]) => name !== "Playlist_LeadAlloy_Duos")),
  ...Object.fromEntries(Object.entries(buildPlaylists[15913292]).filter(([name]) => /^Playlist_(Bodyguard|Melt|MeltDisarmed|PhosphorusWipeout)_/.test(name))),
  Playlist_Fluoride_Solo: [56231, 100, 1, 1], Playlist_Fluoride_Duos: [56232, 100, 2, 2], Playlist_Fluoride_Squads: [56234, 100, 4, 4],
  Playlist_Ground_Solo: [110, 100, 1, 1], Playlist_Ground_Duos: [111, 100, 2, 2], Playlist_Ground_Trios: [113, 100, 3, 3], Playlist_Ground_Squads: [112, 100, 4, 4],
  Playlist_Low_Solo: [250, 100, 1, 1], Playlist_Low_Duos: [251, 100, 2, 2], Playlist_Low_Squads: [252, 100, 4, 4],
  Playlist_Sneaky_Squads: [262, 100, 4, 4], Playlist_Gungame_Reverse_Squads: [4999, 16, 4, 4],
  Playlist_Vendetta_Solo: [1101, 48, 1, 1], Playlist_Vendetta_Duos: [1102, 48, 2, 2], Playlist_Vendetta_Trios: [1104, 48, 3, 3], Playlist_Vendetta_Squads: [1103, 48, 4, 4] };
// 16.40 (CL-16218553): 16.30's with the same ids and sizes (both builds' assets compared), without Bodyguard, Shockwave and Mando's Bounty, and these. Throwdown's Trios is 341 too.
// Midas' Revenge's assets say 103 teams, the AI's among them: the players' here, as 14.40's.
buildPlaylists[16218553] = { ...Object.fromEntries(Object.entries(buildPlaylists[16163563]).filter(([name]) => !/^Playlist_(Bodyguard|PhosphorusWipeout|Vendetta)_/.test(name))),
  Playlist_Daybreak_PE_Squads: [1110, 28, 16, 16], Playlist_Daybreak_PP_Squads: [1110, 28, 16, 16],
  Playlist_Heavy_Solo: [370, 100, 1, 1], Playlist_Heavy_Duos: [371, 100, 2, 2], Playlist_Heavy_Squads: [372, 100, 4, 4],
  Playlist_Titanium_Solo: [890, 100, 1, 1], Playlist_Titanium_Duos: [891, 100, 2, 2], Playlist_Titanium_Squads: [892, 100, 4, 4],
  Playlist_Toss_Solo: [340, 100, 1, 1], Playlist_Toss_Duos: [341, 100, 2, 2], Playlist_Toss_Trios: [341, 99, 3, 3], Playlist_Toss_Squads: [342, 100, 4, 4],
  Playlist_Nickel_Evergreen_Solo: [1088, 99, 1, 1], Playlist_Nickel_Evergreen_Duos: [1089, 99, 2, 2], Playlist_Nickel_Evergreen_Trios: [1087, 99, 3, 3], Playlist_Nickel_Evergreen_Squads: [1090, 99, 4, 4],
  Playlist_ArsenicCore_Solo: [1065, 100, 1, 1], Playlist_ArsenicCore_Duos: [1066, 50, 2, 2], Playlist_ArsenicCore_Squads: [1067, 25, 4, 4] };
