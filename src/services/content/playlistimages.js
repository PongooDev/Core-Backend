import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ltms } from "../../events/ltms.js";
import { newsImageUrl } from "./images.js";

// The mode select screen's tile pictures (Core-Backend #260). 4.0 (CL-4039451) gives each tile of the Battle Royale mode
// select (AthenaMatchmakingTile, its native UFortAthenaMatchmakingTile's GameModeImage: a UEpicCMSImage) the picture the
// content page names for its playlist: the page's playlistimages section, playlistimages.images[], each
// {playlistname, image} (4.0's and 4.1's exe have the strings "playlistimages", "images", "playlistname" and "image"; 3.6's
// and older have none). A playlist the page doesn't name keeps the blueprint's one default picture (SetDefaultImage), the
// same for every mode, which is what every 4.0 tile showed. Older builds' tiles have no CMS image and get no section.
// 5.0 to 5.30 read the same section (Core-Backend #319: 5.30's reader is sub_2DBB420), and the tile (sub_2DBB250) takes the
// entry whose playlistname is its playlist's PlaylistName (UFortPlaylist +0x38): the data asset's PlaylistName, not its
// asset name, so Sniper Shootout's squads are Playlist_Snipers, as the asset Playlist_Snipers_Squads names itself.
//
// 5.40 (CL-4352937) reads playlistinformation instead (Core-Backend #321), as 8.30 does; its exe has no "playlistimages".
// UCMSContext::GetLatestAthenaPlaylistData (5.40 0x2FC4570 -> 0x2D65480) reads frontend_matchmaking_header_style,
// frontend_matchmaking_header_text and playlist_info.playlists[], each entry (0x2D64010) into FAthenaPlaylistEntry
// {PlaylistName: playlist_name, Description: description, Violator: violator, Image: image, SpecialBorderId:
// special_border, an EFortMatchmakingTileStyle: None, Special or HighStakes}. The mode select (UFortAthenaMatchmakingOptions,
// 0x2DADB50) hands each tile the entry with its playlist's PlaylistName (UFortAthenaMatchmakingTile CMSPlaylistEntry,
// +0x8C8), and the tile shows its image, violator and border; with no section, every tile, the default modes' too, kept
// the default picture. Core sends what Epic's page did for these playlists: the picture and the border, no description and
// no violator, so the tile keeps the playlist's own text.
//
// Epic's own pictures are still on its CDN (checked 2026-11-11: GET answers 200 with the PNG or JPEG, and the hash in each
// name is the file's SHA-1), under cdn2.unrealengine.com/Fortnite/fortnite-game/playlisttiles/, as Epic's 2018 pages named
// them (playlistimages entries of type PlaylistImageEntry): the default modes' BR_LobbyTileArt_*, Season 4's BR04_LTM_* and
// Season 5's BR05_* tiles. Season 5's are those of Epic's playlistimages section of 28 August 2018, the day Score Royale
// ended (a copy of Epic's page is LawinServer's responses/contentpages.json, that section's lastModified
// 2018-08-28T15:50:37.174Z): Score Royale, Steady Storm, Fly Explosives, Soaring 50's, and Solid Gold's tile for 50v50 Solid
// Gold (Playlist_50v50SAU) and Solid Gold's duos. Core serves their URLs and ships none. A client on -httpproxy sends the
// download to the backend too, which tunnels Epic's image CDN and the admin's picture hosts to the real site (imagehosts.js);
// before it did, it answered them itself, with a 404.
// High Explosives', Close Encounters', Solo Showdown's and Final Fight's are the tiles Epic's later page (its
// playlistinformation, same copy) names for them. The Getaway's (Playlist_Bling_*) is that page's tile for the same
// playlists, High Stakes' (the mode's return under that name), with its HighStakes border: 5.40's own tile of September 2018
// is neither on Epic's CDN nor in any copy of its pages that could be found. 5.41's Soaring Solos, Duos and Squads
// (Playlist_Soaring_Solo, _Duos, _Squads) take Soaring 50's tile, as that later page names it for all three. Sky Supply and Impact never ran (Epic made no
// tile for either), so they have a stand-in (standInTileOf) unless the host sets one.
// The admin panel's News page sets a playlist's own picture (settings playlistImages {playlistName: image}): an http(s) URL
// or a PNG/JPEG uploaded as the news pictures are (images.js), served here.
export const playlistImagesBuild = 4039451;
// The first build that reads playlistinformation, not playlistimages: 5.40 (5.41's and 6.00's exes read it too; 6.00's
// LTMs, 50v50, Playground and Soaring 50's, keep their Season 5 tiles). 6.01's exe (CL-4424678) reads it as well
// (playlist_info and special_border at 0x2DDFE50 and 0x2DDE880, no "playlistimages"); its Playlist_Disco, Update v6.02's
// Disco Domination, has the tile Epic's later page names for it, BR06_LobbyTile_LTM_DiscoDomination (on Epic's CDN,
// checked 2026-11-12: 200, the hash in its name the file's SHA-1). 6.02's exe (CL-4461277) has the same two names and no
// new one (its strings against 6.01's), and its Playlist_Disco_32, the 32 a side Disco Domination, takes the mode's tile.
// 6.10's exe (CL-4480234) keeps both names too; its two further Disco Dominations (Playlist_Disco_40, Playlist_Disco_Alt)
// take the mode's tile, and its tournaments have a page of their own, tournamentinformation (tournaments/showdown.js),
// whose playlist_tile_image Core has no picture for. 6.20's exe (CL-4497486) keeps the same names and adds none (its strings
// against 6.10's); its Playlist_Disco_40_Alt and _32_Alt take the mode's tile, and its Fortnitemares playlists
// (Playlist_Deimos_Solo, _Duo, _Squad) take the tiles Epic's later page names for them (Core-Backend #348; before, they
// had none and showed no picture): BR06_Fortnitemares_In-GamePlaylist_1024x512 Solo, Duos and Squads, one each (Deadfire
// on purple; on Epic's CDN, checked 2026-11-13: 200, image/jpeg, the hash in each name the file's SHA-1), as that page
// (LawinServer's contentpages.json copy, lastModified 2019-10-29) lists them, with no border. 6.21's
// exe (CL-4526925) keeps the same names and adds none (its strings against 6.20's), and adds no playlist. Its new content
// section, koreancafe (FCmsJsonMessages.KoreanCafe: {_title, __locale, cafe_info: {cafes: [{korean_cafe, korean_cafe_header,
// korean_cafe_description}]}}), is read only by UCMSContext::GetLatestPCBInfo (0x2EAFDE0: the whole page converted into
// FCmsJsonMessages, the result not checked) for the Korean PC bang panel (UFortPCBInfoPannel); without it the panel's data
// is empty, so Core serves none. The news, the playlists and the tournaments are read as on 6.20. 6.22's exe (CL-4543176)
// keeps the same names (its strings against 6.21's). Its Team Terror (Playlist_Deimos_50) has the tile Epic's later page
// names for it, playlist_name "playlist_deimos_50" (the tile's FName compare ignores case),
// BR06_In-GamePlaylist_TeamTerror_1024x512 (on Epic's CDN, checked 2026-11-14: 200, image/jpeg, 481,922 bytes, the hash
// in its name the file's SHA-1), with no border. 6.30's exe (CL-4573096) keeps the same names (playlistinformation,
// playlist_info, special_border, tournamentinformation; its strings against 6.22's). Its Food Fight (Playlist_Barrier and
// Playlist_Barrier_12) has the tile Epic's later page names for Playlist_Barrier_12, BR06_LobbyTile_FoodFight (the page's
// Playlist_Barrier_16 tile, BR_LTM_FoodFight16, is a later season's), and its Wild West (Playlist_WW_Solo, _Duos and
// _Squads) the Season 6 tile that page names for Playlist_WW_Duos, BR06_ModeTile_LTM_WildWest (its Solo and Squads have a
// later rerun's BR_LTM_WildWest there); both on Epic's CDN, checked 2026-11-14: 200, image/png and image/jpeg, 489,196 and
// 330,155 bytes, the hash in each name the file's SHA-1; no border. Its Disco Domination (32 v 32, Alt) takes the mode's
// tile, as 6.20's did (the page's BR_LTM_HolidayDisco is a later season's). 6.31's exe (CL-4573279) keeps the same names
// (its strings against 6.30's). Its Team Rumble (Playlist_Respawn_24) has the Season 6 tile Epic's later page names for it,
// BR06_ModeTile_TDM (on Epic's CDN, checked 2026-11-14: 200, image/jpeg, 477,366 bytes, the hash in its name the file's
// SHA-1), with no border. 7.00's exe (CL-4629139) keeps the same names (playlistinformation, playlist_info, special_border,
// tournamentinformation; its strings against 6.31's) and adds one section, creativeads (Creative's hub: pages.js
// creativeAdsFor). Its Season 7 playlists take the tiles Epic's later page names for them (LawinServer's contentpages.json copy,
// lastModified 2019-11-01; every URL on Epic's CDN, checked 2026-11-16: 200, image/jpeg, the hash in each name the file's
// SHA-1), no border: Playlist_Classic_Squads the Unvaulted tile, BR_LTM_Unvaulted (526,103 bytes; its Solo and Duos take it
// too), Playlist_Vamp_Squad the Siphon tile, BR_LTM_Siphon (2,339,610 bytes; its Solo and Duo too). Its Close Encounters,
// Sniper Shootout, High Explosives, Soaring, Disco Domination, Team Rumble, 50v50 and Playground keep the tiles above. No
// Season 7 tile for the default modes was found either.
// The default modes' tiles (Core-Backend #354 asked for each season's own). Seasons 1 to 3 (before 4.0) read no tile from
// the page: their tiles are the client's. From 4.0 the tile's own picture is one texture for every mode
// (UI/Foundation/Textures/Tiles/T_Athena_Tile_Matchmaking_Default, 6.21's paks), so a mode's art is the page's. Every copy of
// Epic's pages found names BR_LobbyTileArt_Solo, _Duo and _Squad (playlisttiles, 512x512) for the three, the Season 4 to 6
// pages' and later ones' alike (LawinServer's and other backends' copies, the Wayback Machine's captures of the CDN's
// playlisttiles and playlistinformation folders, searched 2026-11-14): no BR04_, BR05_ or BR06_ default-mode tile is in any
// of them. The first season tiles for the default modes there are Season X's and 11's (playlistinformation/v94/
// 10BR_Launch_ModeTiles_* and 11BR_Launch_ModeTiles_*, still on the CDN), for builds Core doesn't run. So Seasons 4 to 6 keep
// Epic's BR_LobbyTileArt, and the admin panel's News page sets a season's own picture for any mode.
// Season 7 the same (#354 again, for 7.00, searched 2026-11-16): 7.00's and 7.10's paks have no tile of their own for any
// mode (UI/Foundation/Textures/Tiles still holds only T_Athena_Tile_Matchmaking_Default; the playlist assets name only their
// 64-pixel MissionIcon), the Wayback Machine has no capture of Epic's content page between December 2018 and October 2019
// (fortnitecontent-website-prod07's first is 2019-10-13; fortnite-public-service-prod11 has none), and its captures of the
// CDN's playlistinformation, playlisttiles and subgameselect folders (and every other fortnite-game folder's BR07 or
// ModeTile files) hold Season 7 tiles for limited time modes only (BR07_14-DoF_Social, BR07_ModeTile_*), none for Solo,
// Duos or Squads; nor do the community copies of Epic's pages (LawinServer and its forks, Neon, Neodyme's asset index,
// Reload, Aura, Neonite's per-season library, which starts at Season X). So 7.00 keeps BR_LobbyTileArt too. The 14 Days of
// Fortnite's playlists (7.10's, not 7.00's) have Epic's tiles on that later page (BR07_14-DoF_Social for Playlist_33,
// BR_LTM_Barebones, _Slide, _OneShot, _GroundGame, _SneakySilencers, _CloseEncounters50s, _HighExplosives50s,
// _FoodFight16; each checked on the CDN 2026-11-16: 200, image/jpeg, the hash in its name the file's SHA-1); they come in
// with 7.10's LTMs (below), as every picture here is a playlist some build's LTM names, and so do the 14 Days' Holiday
// Disco (BR_LTM_HolidayDisco) and Wild West (BR_LTM_WildWest), checked the same way, on 7.10's page only.
// Seasons 8 and 9 the same (#453, searched 2026-11-30; Season 9's launch Solo and Trios tiles were found later, #478,
// below): the Wayback Machine's captures of the CDN's playlistinformation (its 08BR_, 09BR_ and v94/ files), playlisttiles,
// playlistimages and tournamentinformation folders hold LTM tiles only;
// the first default-mode tiles there are Season X's v94/10BR_Launch_ModeTiles_Solo, _Duos, _Squad and _Trios_v3, then
// Season 11's 11BR_Launch_ModeTiles_*. LawinServer's copy (playlistinformation lastModified 2019-10-29) and its forks
// (Revival-Backend's per-season copies are the same page) still name BR_LobbyTileArt for the three. No copy or capture
// names a tile for the Arena's Playlist_ShowdownAlt_Solo or _Duos either, so its tile keeps the default picture.
// Season 8's default-mode tiles were found later (Core-Backend #531, below): MarvelcoCode/Playlist-fn-images, Season8.
export const playlistInformationBuild = 4352937;

// The tiles are the backend's own files (PongooDev/CoreV2#1017, owner's call 2026-12-08), not Epic's CDN: each is Epic's file
// from cdn2.unrealengine.com/Fortnite/fortnite-game/<playlisttiles|playlistinformation[/v94|/14DaysofSummer]>/, byte for byte
// (fetched 2026-12-08, every one's SHA-1 the hash in its name), kept under its own name in playlist-images/ and served at
// playlistImagePath on the address the client reached the content page on (newsImageOrigin), like the tournaments' pictures
// (tournaments/showdown.js). The CMS cache (CMSURLCache) downloads any http(s) URL and keeps a picture by its URL's last
// path segment, so the names stay Epic's and a client that cached Epic's copy keeps using it.
export const playlistImagePath = "/content/api/playlist-images";
const playlistImageDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "playlist-images");
const tiles = playlistImagePath;
const soloTile = `${tiles}/BR_LobbyTileArt_Solo-512x512-24446ea2a54612c5604ecf0e30475b4dec81c3bc.png`;
const duoTile = `${tiles}/BR_LobbyTileArt_Duo-512x512-5dea8dfae97bddcd4e204dd47bfb245d3f68fc7b.png`;
const squadTile = `${tiles}/BR_LobbyTileArt_Squad-512x512-5225ec6ca3265611957834c2c549754fe1778449.png`;
const fiftyTile = `${tiles}/LTM_50v50-1024x512-788bf1a67426f54307c4296123ac2d3ff8cc0d6c.png`;
const teamsOf20Tile = `${tiles}/BR04_LTM_5x20-1024x512-451b402db5751c25a1e7616930c5ae37d8b20710.png`;
const blitzTile = `${tiles}/BR04_LTM_Blitz-1024x512-98c63417095442c210177ee9b5f3463d0003cd5a.png`;
const solidGoldTile = `${tiles}/BR04_LTM_SolidGold-1024x512-36e202c36d3ef3bd151a97c060401d33ac6f549a.png`;
const sniperTile = `${tiles}/BR04_LTM_SniperShootout-1024x512-bcaf8004961e4e374d0603813f840f4b575d230b.jpg`;
const gauntletTile = `${tiles}/BR04_LTM_Gauntlet-1024x512-a0dca279534a121957275bcdb0b42042d8a010fd.png`;
const playgroundTile = `${tiles}/BR_LTM-Tile_Playground-1024x512-53db8a4b5fb41251af279eaf923bc00ecbc17792.jpg`;
const highExplosivesTile = `${tiles}/BR_LTM_HighExplosives-1024x512-4afc4219531db710e56f3b038e7cd84ca2be7675.jpg`;
const closeEncountersTile = `${tiles}/BR04_LTM_CloseEncounters-1024x512-e617b7603adb59353ba81ed392174859c0c6807b.jpg`;
const soloShowdownTile = `${tiles}/BR04_LTM_SoloShowdown-1024x512-0f522b0881adebfe241c6527f03c9140f70b88a7.png`;
const finalFightTile = `${tiles}/LTM_Tile_FinalFight-1024x576-5af82788940faeef422ad204aaa241e36e7c9c56.jpg`;
const flyExplosivesTile = `${tiles}/BR05_LTM_FlyExplosives-1024x512-6283e3392b3aa44794dac64423b22606f8773503.png`;
const steadyStormTile = `${tiles}/BR05_LobbyTile_LTM-Steady-Storm-1024x512-f38e603ed9c80b6210a25c4737d3d8b675b8d28e.jpg`;
const soaringFiftiesTile = `${tiles}/BR05_LTM_Soaring50s-1024x512-80762dcc260cc959c11dac2ca2f6ae176eb63ef3.jpg`;
const scoreRoyaleTile = `${tiles}/BR05_LobbyTile_LTM_ScoreRoyale-1024x512-b608aaf7840cdf6b7a702c5cbe1848a2247516d6.jpg`;
const highStakesTile = `${tiles}/08BR_HighStakes_ModeTile-1024x512-741e576e8ae2e30c256ff3508011760ace890711.jpg`;
const fortnitemaresSoloTile = `${tiles}/BR06_Fortnitemares_In-GamePlaylist_1024x512_-Solo-1024x512-7e7fe76e48beb3a06da0592cb26e412265986e4d.jpg`;
const fortnitemaresDuosTile = `${tiles}/BR06_Fortnitemares_In-GamePlaylist_1024x512_Duos-1024x512-1eadb7cfab62c9eb5c90c65577c676d5d0bb15c2.jpg`;
const fortnitemaresSquadsTile = `${tiles}/BR06_Fortnitemares_In-GamePlaylist_1024x512_Squads-1024x512-783a0812f6acf1f5931c8015e6ad13c0b76c5a9c.jpg`;
const teamTerrorTile = `${tiles}/BR06_In-GamePlaylist_TeamTerror-1024x512-310430bdaf1b1dd0ecb4d3b180bb6409b7ff6e27.jpg`;
const discoDominationTile = `${tiles}/BR06_LobbyTile_LTM_DiscoDomination-1024x512-c79f07de78d8283656fcf4d1ee757f880911d775.jpg`;
const foodFightTile = `${tiles}/BR06_LobbyTile_FoodFight-1024x512-5e1540a0a2ba0a1f663d32c60cfec3a360278672.png`;
const wildWestTile = `${tiles}/BR06_ModeTile_LTM_WildWest-1024x512-f67d9d1dd2ca0b290c92b1380240429f0f257a10.jpg`;
const teamRumbleTile = `${tiles}/BR06_ModeTile_TDM-1024x512-878ba9f92deb153ec85f2bcbce925e185344290e.jpg`;
const unvaultedTile = `${tiles}/BR_LTM_Unvaulted-1024x512-d3cbe3c4a756190279af4ce98773d6599f7aab4f.jpg`;
const siphonTile = `${tiles}/BR_LTM_Siphon-1024x512-66cb27084be50387682989b50a01dbc9e42f5a5d.jpg`;
// 7.10's (CL-4667333) 14 Days of Fortnite tiles, from the same later page (each on Epic's CDN, checked 2026-11-16: 200,
// image/jpeg, the hash in each name the file's SHA-1): Teams of 33's BR07_14-DoF_Social (560,784 bytes), and the BR_LTM_
// set Unvaulted's and Siphon's belong to: Barebones (275,328), Slide (146,738), Ground Game (327,861), Sneaky Silencers
// (395,165), One Shot (429,759), High Explosives 50's (192,574), Close Encounters 50's (246,657), Food Fight 16
// (400,783), Holiday Disco (2,620,828) and Wild West (374,293).
const teamsOf33Tile = `${tiles}/BR07_14-DoF_Social-1024x512-5fa7dd4752d1f0cc1a101f09cb170d0f5b2a31cf.jpg`;
const barebonesTile = `${tiles}/BR_LTM_Barebones-1024x512-4a29337febb04e9043d57c9e61afe849f8a9e9c7.jpg`;
const slideTile = `${tiles}/BR_LTM_Slide-1024x512-189625349e80dc81e225691aa952ffd280996058.jpg`;
const groundGameTile = `${tiles}/BR_LTM_GroundGame-1024x512-37a4d1d335b4c9427bdc672db0f335f4df813874.jpg`;
const sneakySilencersTile = `${tiles}/BR_LTM_SneakySilencers-1024x512-1669e2eeddca63b61e9b94cc19c3ec502fd33f29.jpg`;
const oneShotTile = `${tiles}/BR_LTM_OneShot-1024x512-9914c2c88b21f72f9628681e0cbcd20bb7311a3f.jpg`;
// 8.20's (CL-5625478) Floor is Lava and Going Green, the tiles Epic's later page (the same copy) names for them, each on
// Epic's CDN (checked 2026-11-23: 200, image/jpeg, the hash in each name the file's SHA-1; 548,342 and 296,023 bytes).
// That page names Slide's tile for Slide's duos too.
const floorIsLavaTile = `${tiles}/08BR_LTM_FloorIsLava_ModeTile-1024x512-f1af4cd98c7ff0ce4058f4e3b65a853641d0a35e.jpg`;
const goingGreenTile = `${tiles}/08BR_LTM_SolidGreen_ModeTile_Squads-1024x512-f0d931472907d54ffaa52ef81f78bf9d5fcfaa2d.jpg`;
const highExplosives50sTile = `${tiles}/BR_LTM_HighExplosives50s-1024x512-3a8d44af3c2718b5aaaaebbd4627258a657bf0bf.jpg`;
const closeEncounters50sTile = `${tiles}/BR_LTM_CloseEncounters50s-1024x512-03dcc058e1bec3e853b3ee20594128805223b5a3.jpg`;
const foodFight16Tile = `${tiles}/BR_LTM_FoodFight16-1024x512-309538a1b961b5ab0c22417ab34170cc302bbab8.jpg`;
const holidayDiscoTile = `${tiles}/BR_LTM_HolidayDisco-1024x512-684bd4b41613e59d895a477389515a8b4878da6a.jpg`;
const wildWest14DaysTile = `${tiles}/BR_LTM_WildWest-1024x512-42779242a5a73d654332d9d0afe0983f9d8401d0.jpg`;
// 7.20's (CL-4727874) Ice Storm tiles, BR07_ModeTile_WinterDeimos_*, from the same later page (each on Epic's CDN, checked
// 2026-11-17: 200, image/jpeg, the hash in each name the file's SHA-1): Solo (200,506 bytes), Duos (266,521) and Squads
// (325,013). Its One Shot and Sniper Shootout have their tiles above.
const iceStormSoloTile = `${tiles}/BR07_ModeTile_WinterDeimos_Solo-1024x512-5c759fe60ec85988f35c729b5fb6a7993d8dbb58.jpg`;
const iceStormDuosTile = `${tiles}/BR07_ModeTile_WinterDeimos_Duos_-1024x512-84315aac8d1fcfb840deba46c4dafda8e9005b2a.jpg`;
const iceStormSquadsTile = `${tiles}/BR07_ModeTile_WinterDeimos_Squads-1024x512-cf4323aa9c2cfd027484cf4da14544128e3d4c7e.jpg`;
// 7.40's (CL-5046157) modes, from the same later page, which names one tile for each mode's playlists (each on Epic's CDN,
// checked 2026-11-19: 200, image/jpeg, the hash in each name the file's SHA-1): Love Shot's BR07_ModeTile_LTM_LoveShot_v2
// (362,936 bytes), Sword Fight's BR07_ModeTile_LTM_InfinityBlade_v2 (129,987), Catch!'s BR07_ModeTile_LTM_CatchSquads
// (248,858) and Driftin's BR07_ModeTile_LTM_Drifting50s_Powder (398,266).
const loveShotTile = `${tiles}/BR07_ModeTile_LTM_LoveShot_v2-1024x512-cd7b917157be2472bebc3db3b125e9b20174c748.jpg`;
const swordFightTile = `${tiles}/BR07_ModeTile_LTM_InfinityBlade_v2-1024x512-475608c25c288f7d5c884eeebc47fb565f6f5803.jpg`;
const catchTile = `${tiles}/BR07_ModeTile_LTM_CatchSquads-1024x512-7289222d56b08ef8de20c7187af2670496dca3df.jpg`;
const driftinTile = `${tiles}/BR07_ModeTile_LTM_Drifting50s_Powder-1024x512-5fb24cfd4d83e4cd3a3589b126313beba9cc69a7.jpg`;
// 7.00's (CL-4629139) Creative, Playlist_PlaygroundV2 (events/ltms.js's `creative`, PongooDev/CoreV2#471), on 7.00 to 7.40:
// the Battle Royale mode select's Creative tile is an AthenaMatchmakingTile like every other mode's, so it shows the
// playlistinformation entry with its PlaylistName. Core's page had none for it, so the tile kept the blueprint's picture
// (GameModeImage's brush, T_Athena_Tile_Matchmaking_Default: 7.40's AthenaMatchmakingTile; SetDefaultImage shows it), the
// generic one every mode without a tile had. T_Creative_Right, which 7.00 to 7.40 also cook (UI/Login/SubGameSelect/
// Textures), is the subgame select screen's Creative key art (SubgameSelectScreen's ShowCreativeImage), not this tile's.
// Epic's later page (LawinServer's contentpages.json copy, its playlistinformation lastModified 2019-10-29) names
// CM_LobbyTileArt for Playlist_PlaygroundV2 (Creative's launch art: a builder with the phone beside a tower, planes and a
// quad), with no special_border, so no border; on Epic's CDN, checked 2026-11-19: 200, image/jpeg, 527,504 bytes, the hash
// in its name the file's SHA-1. 7.30's (CL-4834550) NFL Rumble (Playlist_Omaha) has that page's
// BR07_ModeTile_NFL_TeamRumble (a Patriots and a Rams player; 200, image/jpeg, 312,367 bytes, its SHA-1 the hash), no
// border. 7.30's Party at Pleasant Park (Playlist_Music_Highest) has a stand-in (standInTileOf): that page names the Showtime
// playlists only for later live events that reused them (Playlist_Music_Highest, _Higher, _Med and _Low Season 9's
// 09BR_RobotFight_ModeTile, the Monster against the Mech; _High Season X's 10BR_In-Game_Farewell_ModeTile), and no Showtime
// tile of Epic's is in any copy of its pages found or in the Wayback Machine's captures of the CDN's fortnite-game folders
// (searched 2026-11-19: playlistinformation's Season 7 files are the BR07_ ones here and CM_LobbyTileArt).
const creativeTile = `${tiles}/CM_LobbyTileArt-1024x512-fbcd48db36552ccb1ab4021b722ea29d515377cc.jpg`;
const nflRumbleTile = `${tiles}/BR07_ModeTile_NFL_TeamRumble-1024x512-6facfc07214965dc2211d703904607a30c68d08a.jpg`;
// 8.40's (CL-6005771) Air Royale and Food Fight: Deep Fried (Core-Backend #422), the tiles Epic's later page (the Wayback
// Machine's capture of fortnitecontent-website-prod07's fortnite-game of 2019-10-13, its playlistinformation) names for
// them: 08BR_AirRoyale_Mode-Tile for Playlist_Goose_Solo, _Squads and _Duos_24 (the page has no entry for _Duos, the one 8.40
// serves; it is the same mode, so it takes the mode's tile) and EN_08BR_DeepFried_Mode_Tile for Playlist_Barrier_16_B_Lava;
// no border. Each on Epic's CDN, checked 2026-11-24: 200, image/jpeg, 393,691 and 378,140 bytes, the hash in each name the
// file's SHA-1.
const airRoyaleTile = `${tiles}/08BR_AirRoyale_Mode-Tile-1024x512-e071f542b7e0ce2cfc34c208e14604815b76439c.jpg`;
const deepFriedTile = `${tiles}/EN_08BR_DeepFried_Mode_Tile-1024x512-227979fa27053f858066a1a47d68b55f792fded1.jpg`;
// 8.50's (CL-6058028) Endgame: the same page names 08BR_LTM_Endgame_InGame_Mode-Tile for Playlist_Ashton_Sm, the one 8.50
// serves; _Md and _Lg are the same mode, so they take it too. No border. On Epic's CDN, checked 2026-11-24: 200, image/jpeg,
// 818,679 bytes, the hash in its name the file's SHA-1.
const endgameTile = `${tiles}/08BR_LTM_Endgame_InGame_Mode-Tile-1024x512-03bb0dc121ae8b2dcd27b8b386670737093d0c83.jpg`;
// 9.21's (CL-6922310) Horde Rush (Core-Backend #446): Epic's later page (LawinServer's contentpages.json copy, its
// playlistinformation lastModified 2019-10-29) names 09BR_LTM_HordeRush_Mode_Tile for Playlist_Mash_Squads, no border. On
// Epic's CDN, checked 2026-11-27: 200, image/jpeg, 104,418 bytes, the hash in its name the file's SHA-1.
// Season 9's launch tiles (Core-Backend #478, rotty0's list of Epic's CDN files): 09BR_Launch_ModeTiles_Solo and _Trios
// (each on Epic's CDN, checked 2026-12-02: 200, image/jpeg, 37,816 and 64,515 bytes, the hash in each name the file's
// SHA-1). Trios' is 9.00's Playlist_Trios's (Update v9.00's rotation); Solo's is Season 9's default Solo (below). No
// Season 9 Duos or Squads launch tile was found, so those keep BR_LobbyTileArt.
const season9SoloTile = `${tiles}/09BR_Launch_ModeTiles_Solo-1024x512-c1a38086e8c8f154d656da1f2c779f68c6191c5e.jpg`;
const season9TriosTile = `${tiles}/09BR_Launch_ModeTiles_Trios-1024x512-1d977d43edfe2a68cb8e5856fbabb4e3487e4724.jpg`;
const hordeRushTile = `${tiles}/09BR_LTM_HordeRush_Mode_Tile-1024x512-a844840eb58db868b6abfbe18fc8a8f483e18c60.jpg`;
// 9.01's (CL-6428087) Wick's Bounty: the same page names 09BR_Social_LTM_WicksBounty_Announce_PlaylistTile for
// Playlist_Wax_Solo, _Duos and _Squads, no border (on Epic's CDN, checked 2026-11-27: 200, image/jpeg, 126,054 bytes, the hash
// in its name the file's SHA-1). 9.10's Unvaulted (Playlist_Unvaulted_Squads) has that page's BR_LTM_Unvaulted, 7.00's
// unvaultedTile (checked again 2026-11-27: 200, 526,103 bytes, its SHA-1 the hash). Every other playlist 4.0 to 9.21 serve
// that still has no tile is named on that page by no entry, or only by a later event's tile (Playlist_Music_Highest).
// 9.30's 14 Days of Summer modes have their tiles there too (below).
const wicksBountyTile = `${tiles}/09BR_Social_LTM_WicksBounty_Announce_PlaylistTile-1024x512-df3870c355530a7591c7a3fa453c15686c862989.jpg`;
// 9.30's (CL-7095426) 14 Days of Summer modes (Core-Backend #453): the same page (its playlistinformation, lastModified
// 2019-10-29) names a 09BR_14DoS_LTM_*_ModeTile under playlistinformation/14DaysofSummer/ for each, no border; each on
// Epic's CDN, checked 2026-11-29: 200, image/jpeg, the hash in each name the file's SHA-1. It names Tag!'s for
// Playlist_Tag_Squads and Storm Chasers' for Playlist_Race_12 only: Playlist_Tag_Solo and Playlist_Race are the same modes,
// so they take them. Rumble's Playlist_Respawn_Squads has that page's BR06_ModeTile_TDM, 6.31's teamRumbleTile.
const waterBalloonsTile = `${tiles}/09BR_14DoS_LTM_WaterBalloons_ModeTile-1024x512-ea418e1a4fb6ce21d5f01f2ac18ae60e41e9ef74.jpg`;
const tagTile = `${tiles}/09BR_14DoS_LTM_Tag_ModeTile-1024x512-d4471981ccdc8d9f444d1f416b3f4458612da006.jpg`;
const builtToLastTile = `${tiles}/09BR_14DoS_LTM_BuilttoLast_ModeTile-1024x512-cf95f4701f41c608ae8590fe588a5a0ea25ed68a.jpg`;
const siphonRumbleTile = `${tiles}/09BR_14DoS_LTM_SiphonRumble_ModeTile-1024x512-02ad3c97e4cdc7172f6ea59140b89b004f95886a.jpg`;
const buildersParadiseTile = `${tiles}/09BR_14DoS_LTM_BuildersParadise_ModeTile-1024x512-730a5ffe51c8f0420b91529d1fc05e081aa2071c.jpg`;
const loadoutSwapTile = `${tiles}/09BR_14DoS_LTM_LoadoutSwap_ModeTile-1024x512-f73c146f8ccc7998aab14f8c1957f0ad01faa933.jpg`;
const headshotsTile = `${tiles}/09BR_14DoS_LTM_DeaglesandHeadshots_ModeTile-1024x512-4d969f5a9126ba71b7ee77088fd22df5b4c7caba.jpg`;
const heavyMetalTile = `${tiles}/09BR_14DoS_LTM_HeavyMetal_ModeTile-1024x512-4db8223707fb313220eef577dafde5c14106e49d.jpg`;
const powerUpTile = `${tiles}/09BR_14DoS_LTM_PowerUp_ModeTile-1024x512-7e1824071133f9eac4ca44c701605923893c85bf.jpg`;
const strategicStructuresTile = `${tiles}/09BR_14DoS_LTM_StrategicStructures_ModeTile-1024x512-4f6f448375284fef60fe2a2c15f292115ebec558.jpg`;
const lavaRumbleTile = `${tiles}/09BR_14DoS_LTM_LavaRumble_ModeTile-1024x512-29cc6ad680519d8f792bf1fa4053cf9191f84b6e.jpg`;
const leaveNoneBehindTile = `${tiles}/09BR_14DoS_LTM_LeaveNoneBehind_ModeTile-1024x512-bfe65d02a5d42577d22c133d25ad9c9fb62a35a0.jpg`;
const surfinTile = `${tiles}/09BR_14DoS_LTM_Surfin_ModeTile-1024x512-ebff23e30b121cfe3eecf173949c055325522090.jpg`;
const arsenalTile = `${tiles}/09BR_14DoS_LTM_GunGame_ModeTile-1024x512-409bcc8860d5bd4342f61b9ce0e9f39da7e05ddf.jpg`;
const tankBattleTile = `${tiles}/09BR_14DoS_LTM_TankBattle_ModeTile-1024x512-48554aae511d9c5a7ac1a5d4fd54e0f5a37bd66d.jpg`;
// 10.40's (CL-9380822) The End and The Combine: Epic's page on the event's day (the Wayback Machine's capture of
// fortnite-game, 13 October 2019 19:11 UTC, playlistinformation lastModified 2019-10-13T10:36:46.023Z) names
// MechVisitor_NOREFLECTION_Screenshot (the Visitor, 3840x2160) for Playlist_Music_High, The End's playlist (events/ltms.js
// theEnd), and 10BR_TheCombine_ModeTile for Playlist_Crucible_Solo; no border. The Visitor's picture shows as a white tile
// (#591): 10.40's image decoder (the function with "Image is too large to safely display, estimated size",
// 0xFFFF80089322F5E0 in its IDB) refuses one whose width x height x 4 is over 0x800000 bytes, and 3840x2160 is 33,177,600.
// Epic's later page (lastModified 2019-10-29) replaced it with 10BR_In-Game_Farewell_ModeTile, 1024x512, so that is The
// End's here. On Epic's CDN, checked 2026-12-26: 200, image/jpeg, 113,379 bytes; The Combine's 2026-12-01: 114,360 bytes; the
// hash in each name the file's SHA-1. Its Zone Wars tiles are the creators' LTMs', which aren't served.
const theEndTile = `${tiles}/10BR_In-Game_Farewell_ModeTile-1024x512-3c6326529cb23dbe465594a4266f2054ba52e4ad.jpg`;
const combineTile = `${tiles}/10BR_TheCombine_ModeTile-1024x512-3aa8ebdfe1df7d9995e824a781eacdb954ee9615.jpg`;
// The guided tutorial's (Playlist_Tutorial_1, 10.20 on, PongooDev/CoreV2#912): both pages, 13 October's and 7 December's, name
// FORT_Tile_Tutorial. On Epic's CDN, checked 2026-12-04: 200, image/png, 161,749 bytes, the hash in its name the file's SHA-1.
const tutorialTile = `${tiles}/FORT_Tile_Tutorial-1024x512-72a618fa185a0bbc26ab6a290bc0a45cf460c576.png`;
// 11.10's (CL-9901083) Storm King and Gun Fright: the tiles Epic's page of 7 December 2019 (epicPlaylistImagesFrom1100's capture) still
// names for Playlist_DADBRO_Squads and Playlist_Creative_Hyena_G, and 10.40's for the Halloween Combine's Playlist_Crucible_Solo. Each on
// Epic's CDN, checked 2026-12-04: 200, image/jpeg, 95,108 and 136,718 bytes, the hash in each name the file's SHA-1.
const stormKingTile = `${tiles}/11BR_LTM_ModeTile-1024x512-aae4d5b5eb1ea4eeb31f852c8b98516681bfe769.jpg`;
const gunFrightTile = `${tiles}/11BR_2v2_GunFright_LTM-1024x512-f3b0f0157e8652a23db8abc23814d97893179e20.jpg`;
// Battle Lab's (Playlist_BattleLab, 11.31 on, PongooDev/CoreV2#1017): 11BR_BattleLabs_PlaylistTile-(2), which the Wayback Machine
// holds from 10 January 2020 (Season 11, during 11.31's run) and Epic's page of 15 July 2020 (lastModified 2020-07-11) still names. On
// Epic's CDN, checked 2026-12-08: 200, image/jpeg, 126,530 bytes, the hash in its name the file's SHA-1.
const battleLabTile = `${tiles}/11BR_BattleLabs_PlaylistTile-(2)-1024x512-ca5f4e84a2941264f787239caa5458d0eabd39e3.jpg`;

// Epic's picture of each playlist, by PlaylistName.
export const epicPlaylistImages = {
  Playlist_DefaultSolo: soloTile,
  Playlist_DefaultDuo: duoTile,
  Playlist_DefaultSquad: squadTile,
  Playlist_50v50: fiftyTile,
  Playlist_5x20: teamsOf20Tile,
  Playlist_Blitz_Squad: blitzTile,
  Playlist_Blitz_Solo: blitzTile,
  Playlist_Blitz_Duos: blitzTile,
  Playlist_SolidGold_Squads: solidGoldTile,
  Playlist_SolidGold_Solo: solidGoldTile,
  Playlist_SolidGold_Duos: solidGoldTile,
  Playlist_Snipers_Solo: sniperTile,
  Playlist_Snipers_Duos: sniperTile,
  Playlist_Snipers: sniperTile,
  Playlist_HighExplosives_Solo: highExplosivesTile,
  Playlist_HighExplosives_Squads: highExplosivesTile,
  Playlist_Carmine: gauntletTile,
  Playlist_Comp_Solo: soloShowdownTile,
  Playlist_Close_Squad: closeEncountersTile,
  Playlist_Close_Solo: closeEncountersTile,
  Playlist_Close_Duos: closeEncountersTile,
  Playlist_Playground: playgroundTile,
  Playlist_Final_20: finalFightTile,
  Playlist_Final_12: finalFightTile,
  Playlist_FlyExplosives_Squads: flyExplosivesTile,
  Playlist_FlyExplosives_Solo: flyExplosivesTile,
  Playlist_FlyExplosives_Duos: flyExplosivesTile,
  Playlist_Steady_Solo: steadyStormTile,
  Playlist_Steady_Duos: steadyStormTile,
  Playlist_Steady_Squads: steadyStormTile,
  Playlist_Soaring_50s: soaringFiftiesTile,
  Playlist_Score_Solo: scoreRoyaleTile,
  Playlist_Score_Duos: scoreRoyaleTile,
  Playlist_Score_Squads: scoreRoyaleTile,
  Playlist_50v50SAU: solidGoldTile,
  Playlist_Bling_Squads: highStakesTile,
  Playlist_Bling_Duos: highStakesTile,
  Playlist_Bling_Solo: highStakesTile,
  Playlist_Soaring_Solo: soaringFiftiesTile,
  Playlist_Soaring_Duos: soaringFiftiesTile,
  Playlist_Soaring_Squads: soaringFiftiesTile,
  Playlist_Disco: discoDominationTile,
  Playlist_Disco_32: discoDominationTile,
  Playlist_Disco_40: discoDominationTile,
  Playlist_Disco_Alt: discoDominationTile,
  Playlist_Disco_40_Alt: discoDominationTile,
  Playlist_Disco_32_Alt: discoDominationTile,
  Playlist_Deimos_Solo: fortnitemaresSoloTile,
  Playlist_Deimos_Duo: fortnitemaresDuosTile,
  Playlist_Deimos_Squad: fortnitemaresSquadsTile,
  Playlist_Deimos_50: teamTerrorTile,
  Playlist_Barrier: foodFightTile,
  Playlist_Barrier_12: foodFightTile,
  Playlist_WW_Solo: wildWestTile,
  Playlist_WW_Duos: wildWestTile,
  Playlist_WW_Squads: wildWestTile,
  Playlist_Respawn_24: teamRumbleTile,
  Playlist_Classic_Solo: unvaultedTile,
  Playlist_Classic_Duos: unvaultedTile,
  Playlist_Classic_Squads: unvaultedTile,
  Playlist_Vamp_Solo: siphonTile,
  Playlist_Vamp_Duo: siphonTile,
  Playlist_Vamp_Squad: siphonTile,
  // 7.10's 14 Days of Fortnite playlists (above, events/ltms.js's 7.10 modes), new to Core: only 7.10's page lists them.
  Playlist_33: teamsOf33Tile,
  Playlist_Hard_Squads: barebonesTile,
  Playlist_Slide_Solo: slideTile,
  Playlist_Ground_Squads: groundGameTile,
  Playlist_Sneaky_Solo: sneakySilencersTile,
  // Epic's page of 29 October 2019 names it for One Shot's Solo and Duos too (#591).
  Playlist_Low_Solo: oneShotTile,
  Playlist_Low_Duos: oneShotTile,
  Playlist_Low_Squads: oneShotTile,
  Playlist_50v50HE: highExplosives50sTile,
  Playlist_Close_50: closeEncounters50sTile,
  Playlist_Barrier_16: foodFight16Tile,
  Playlist_Deimos_Solo_Winter: iceStormSoloTile,
  Playlist_Deimos_Duo_Winter: iceStormDuosTile,
  Playlist_Deimos_Squad_Winter: iceStormSquadsTile,
  Playlist_Love_Solo: loveShotTile,
  Playlist_Love_Duos: loveShotTile,
  Playlist_Love_Squads: loveShotTile,
  Playlist_Sword_Solo: swordFightTile,
  Playlist_Sword_Duos: swordFightTile,
  Playlist_Sword_Squads: swordFightTile,
  Playlist_Toss_Solo: catchTile,
  Playlist_Toss_Duos: catchTile,
  Playlist_Toss_Squads: catchTile,
  Playlist_Hover: driftinTile,
  Playlist_Hover_64: driftinTile,
  Playlist_Hover_48: driftinTile,
  // 8.20's (above): Floor is Lava's three, Going Green's squads (Playlist_Green_Squads' PlaylistName) and Slide's duos.
  Playlist_Fill_Solo: floorIsLavaTile,
  Playlist_Fill_Duos: floorIsLavaTile,
  Playlist_Fill_Squads: floorIsLavaTile,
  Playlist_Green_Squad: goingGreenTile,
  Playlist_Slide_Duos: slideTile,
  // 7.00's to 7.40's Creative and 7.30's NFL Rumble (above): only the pages of the builds that have them list them.
  Playlist_PlaygroundV2: creativeTile,
  Playlist_Omaha: nflRumbleTile,
  // 8.40's Air Royale and Deep Fried (above).
  Playlist_Goose_Duos: airRoyaleTile,
  Playlist_Barrier_16_B_Lava: deepFriedTile,
  // 8.50's Endgame (above), on 8.51 too. 8.51's Unvaulting (Playlist_Music_Highest) has a stand-in (standInTileOf): no Epic
  // tile of it is recorded (the Wayback Machine's May 2019 captures of the CDN's fortnite-game folders have none).
  Playlist_Ashton_Sm: endgameTile,
  Playlist_Ashton_Md: endgameTile,
  Playlist_Ashton_Lg: endgameTile,
  // 9.01's Wick's Bounty and 9.10's Unvaulted (above), on to 9.21.
  Playlist_Wax_Solo: wicksBountyTile,
  Playlist_Wax_Duos: wicksBountyTile,
  Playlist_Wax_Squads: wicksBountyTile,
  Playlist_Unvaulted_Squads: unvaultedTile,
  Playlist_Unvaulted_Duos: unvaultedTile,
  // 9.21's Horde Rush (above).
  Playlist_Mash_Squads: hordeRushTile,
  // 9.30's 14 Days of Summer (above).
  Playlist_Bison_Respawn: waterBalloonsTile,
  Playlist_Tag_Squads: tagTile,
  Playlist_Tag_Solo: tagTile,
  Playlist_Care_Duos: builtToLastTile,
  Playlist_Respawn_20_Sif: siphonRumbleTile,
  Playlist_Paradise_Squads: buildersParadiseTile,
  Playlist_Swap_Squads_Respawn: loadoutSwapTile,
  Playlist_Beagles_Duos: headshotsTile,
  Playlist_Heavy_Squads: heavyMetalTile,
  Playlist_Pow_Solo: powerUpTile,
  Playlist_Strategic_Squads: strategicStructuresTile,
  Playlist_Respawn_20_Lava: lavaRumbleTile,
  Playlist_Behind_Duos: leaveNoneBehindTile,
  Playlist_Respawn_Squads: teamRumbleTile,
  Playlist_Race: surfinTile,
  Playlist_Tank_Squads: tankBattleTile,
  // Not on that page, which has the Squads' alone: the same mode's (#591).
  Playlist_Tank_Solo: tankBattleTile,
  Playlist_Tank_Duos: tankBattleTile,
  Playlist_Gungame_Reverse: arsenalTile,
  Playlist_Trios: season9TriosTile,
  Playlist_Music_High: theEndTile,
  Playlist_Crucible_Solo: combineTile,
  Playlist_Tutorial_1: tutorialTile,
  Playlist_DADBRO_Squads: stormKingTile,
  Playlist_Creative_Hyena_G: gunFrightTile,
  Playlist_BattleLab: battleLabTile,
  // 14.40's under Fortnitemares' sky (#598): the mode's own tile.
  Playlist_BattleLab_Fortnitemares_MinFog: battleLabTile,
  Playlist_BattleLab_Fortnitemares_MedFog: battleLabTile,
  Playlist_BattleLab_Fortnitemares_MaxFog: battleLabTile
};
// The 14 Days of Fortnite's own tiles for playlists an earlier build's page already shows with another (7.10, CL-4667333,
// and later): Disco Domination's holiday rerun (Playlist_Disco_32_Alt, BR_LTM_HolidayDisco) and Wild West's Squads
// (BR_LTM_WildWest, which the later page names for it). 6.30's to 7.00's pages keep 6.30's tiles for them.
const epicPlaylistImagesFrom710 = {
  Playlist_Disco_32_Alt: holidayDiscoTile,
  Playlist_WW_Squads: wildWest14DaysTile
};
const playlistImages710Build = 4667333;
// Season 8's default modes (8.00, CL-5203069, to 8.51, CL-6165369; Core-Backend #531): the Season 8 Solo, Duos and Squads tiles
// (512x512 PNG: Master Key; Peely and Blackheart; Fishstick, Luxe, Hybrid and Sentinel) from MarvelcoCode/Playlist-fn-images,
// folder Season8 (owner's OK 2026-12-11; fetched 2026-12-11). The repo names them solo, duos and squads.png, not Epic's names
// (none of Epic's page copies or the Wayback captures name them, #453), so they are kept as Season8_<mode>-512x512-<SHA-1>.png.
// The folder has no Arena tile, so Playlist_ShowdownAlt_* keep the default picture. Season 9's own Solo replaces Solo from 9.00.
const epicPlaylistImagesSeason8 = {
  Playlist_DefaultSolo: `${tiles}/Season8_Solo-512x512-c7c9951dbfdbc8989e72909b9c99275629189752.png`,
  Playlist_DefaultDuo: `${tiles}/Season8_Duos-512x512-17c41e014e886327640544e36882342fc1d5bec4.png`,
  Playlist_DefaultSquad: `${tiles}/Season8_Squads-512x512-4d7584836e4acbb1c47501e7ae3480947a565b45.png`
};
const playlistImages800Build = 5203069;
// Season 9's default Solo (9.00, CL-6337466, to 9.41): its 09BR_Launch_ModeTiles_Solo (above, #478). Season X's own
// replace it from 10.00.
const epicPlaylistImagesSeason9 = {
  Playlist_DefaultSolo: season9SoloTile
};
const playlistImages900Build = 6337466;
// Season X's own tiles for the default modes (10.00, CL-7658179 and CL-7704164, and later): the CDN's
// playlistinformation/v94/10BR_Launch_ModeTiles_Solo, _Duos and _Squad (the Wayback Machine's CDX of that folder, read
// 2026-11-30; each fetched from the CDN: 200, image/jpeg, the hash in its name the file's SHA-1), the first default-mode
// tiles Epic's page named (#453). The folder's _Trios_v3 is a later Trios tile; 10.00's lobby ships no Trios mode, so it
// isn't served. 9.41's and earlier pages keep BR_LobbyTileArt.
const epicPlaylistImagesFrom1000 = {
  Playlist_DefaultSolo: `${tiles}/10BR_Launch_ModeTiles_Solo-1024x512-6daf5706c1dbd9ce8c3e957933054a821a266927.jpg`,
  Playlist_DefaultDuo: `${tiles}/10BR_Launch_ModeTiles_Duos-1024x512-216bf4710dda9fc9a7834c63e33bffa2bf103833.jpg`,
  Playlist_DefaultSquad: `${tiles}/10BR_Launch_ModeTiles_Squad-1024x512-4cc69a8feaab758fd9e254f3aca5479e0851d2f4.jpg`
};
const playlistImages1000Build = 7658179;
// Chapter 2 Season 1's own tiles for the default modes (11.00, CL-9562734 and CL-9603448): the 11BR_Launch_ModeTiles_Solo,
// _Duos and _Squad of Epic's fortnite-game page, the only capture the Wayback Machine holds from after the season began
// (7 December 2019 19:39 UTC, ?lang=es; the CDX of the host, the page's path and its prefix, searched 2026-12-01 for
// 14 October 2019 to 1 April 2020: that one page and none other; playlistinformation lastModified 2019-11-27). The earlier
// capture (13 October 2019, theEndTile's) still names Season X's 10BR_Launch tiles. The 7 December page names Trios' tile
// too (11BR_Launch_ModeTiles_Trios); 11.00's lobby has no Trios mode. Its Playlist_Respawn_24 (Team Rumble) and
// Playlist_PlaygroundV2 (Creative) keep the BR06_ModeTile_TDM and CM_LobbyTileArt tiles above, as the same page names
// them; its Playground is Playlist_Creative_PlayOnly (_40) with BR_LTM-Tile_Playground, the tile Playlist_Playground has
// here. Each default-mode tile on Epic's CDN, checked 2026-12-01: 200, image/jpeg, 46,169, 51,013 and 80,009 bytes, the
// hash in each name the file's SHA-1. One capture only, so both 11.00 CLs take it.
const epicPlaylistImagesFrom1100 = {
  Playlist_DefaultSolo: `${tiles}/11BR_Launch_ModeTiles_Solo-1024x512-867508f824d65b998c1e11180306eeb720b1aa11.jpg`,
  Playlist_DefaultDuo: `${tiles}/11BR_Launch_ModeTiles_Duos-1024x512-b73da22f5ef25695bd78814e0c708253a2cfd66b.jpg`,
  Playlist_DefaultSquad: `${tiles}/11BR_Launch_ModeTiles_Squad-1024x512-4bca2b25311bd5b8c6bd4a4aa32b2bfa2fadbf78.jpg`
};
const playlistImages1100Build = 9562734;
// Chapter 2 Season 2's page (12.00, CL-11556442, and later; PongooDev/CoreV2#1017): a copy of Epic's Season 12 playlistinformation
// (176 FortPlaylistInfo entries, from Playlist_Fritter_40's "The Device" to the default modes; MarvelcoCode's dump,
// textsaver.flap.tv/lists/3fxp). Every picture it names was on Epic's CDN (fetched 2026-12-09: 200, each hash in its name the
// file's SHA-1, Fritter's name has none). Only the playlists 12.00's paks have are here (its 351 Athena/Playlists assets, by
// PlaylistName); those that differ from the tables above: the default modes' and Trios' 12BR_Launch tiles, the Season 11
// reruns' 11BR tiles (Blitz, Close Encounters, Solid Gold, Siphon, Catch's Solo, Winterfest Slide's Duos, One Shot's Duos,
// NFL Rumble), Wild West's Solo, Arsenal's 14 Days of Summer tile and the featured Creative islands'. Other playlists the page
// names that 12.00 has but Core doesn't serve (Bounty, Blue/Purple/Full Auto, Creative play-only, ...) aren't on Core's page.
// The page's Season 12 LTMs and events (Papaya, Infiltration, Uranium, Cobalt, Music_*, Fritter, NowPlaying, rumble_op) are
// later 12.x builds' and aren't in 12.00's paks; the Operations' two (12.21) end the table.
// Operation: Knockout's test and tournament copies (#627), which no LTM of events/ltms.js serves: with the Squads' tile a host who runs
// one by name doesn't get the art of 14.10's Marvel Knockout. 12.21 is the first build with a Knockout.
const knockoutBuild = 12353830;
const knockoutCopies = ["Cobalt_Squads_P_Respawn_2", "Cobalt_Squads_P_Respawn_4", "Cobalt_Squads_P_Respawn_8", "Cobalt_Squads_P_Respawn_Playtest",
  "Showdown_Cobalt_Squads_P_Respawn"];
const sameTile = (tile, ...names) => Object.fromEntries(names.map((name) => [`Playlist_${name}`, tile]));
const zoneWarsTile = (colour) => `${tiles}/10BR_ZoneWars_In-Game_ModeTile${colour}`;
const blitzSeason11Tile = `${tiles}/11BR_In-Game_LTM_Blitz_Masked_ModeTile-1024x512-ca1788d0b956e789da358481747272e1bb64c710.jpg`;
const closeEncountersSeason11Tile = `${tiles}/11BR_Close_EncountersMOTD_1024x512-1024x512-b8ae46224a1de0d4db833c23755f4afabffb34b9.jpg`;
const solidGoldSeason11Tile = `${tiles}/11BR_Solid_Gold_Playlist_Tile_1025x512-1024x512-ea1253854e55ed01f3d6e012ecfa373cc1b38d37.jpg`;
const siphonSeason11Tile = `${tiles}/11BR_LTM_Siphon_PlaylistTile-1024x512-712b3caea93ea8df09d1592c88d55913ad296526.jpg`;
const epicPlaylistImagesFrom1200 = {
  Playlist_DefaultSolo: `${tiles}/12BR_Launch_ModeTiles_Solo-1024x512-460d72f663f55867b48e312ff081f7ade9566985.jpg`,
  Playlist_DefaultDuo: `${tiles}/12BR_Launch_ModeTiles_Duos-1024x512-fc85e8eb28e7653de52038bca3f24072ffeaea53.jpg`,
  Playlist_DefaultSquad: `${tiles}/12BR_Launch_ModeTiles_Squad-1024x512-8e48583fb4a2eed566bdccd506bcb1fc3cc2fb84.jpg`,
  Playlist_Trios: `${tiles}/12BR_Launch_ModeTiles_Trios-1024x512-4f75aad3276f783b296fa73f20275e2deda85259.jpg`,
  Playlist_Blitz_Solo: blitzSeason11Tile,
  Playlist_Blitz_Duos: blitzSeason11Tile,
  Playlist_Blitz_Squad: blitzSeason11Tile,
  Playlist_Close_Solo: closeEncountersSeason11Tile,
  Playlist_Close_Duos: closeEncountersSeason11Tile,
  Playlist_Close_Squad: closeEncountersSeason11Tile,
  Playlist_SolidGold_Solo: solidGoldSeason11Tile,
  Playlist_SolidGold_Duos: solidGoldSeason11Tile,
  Playlist_SolidGold_Squads: solidGoldSeason11Tile,
  Playlist_50v50SAU: solidGoldSeason11Tile,
  // The page names Siphon's Duo and Squad only; Playlist_Vamp_Solo keeps BR_LTM_Siphon.
  Playlist_Vamp_Duo: siphonSeason11Tile,
  Playlist_Vamp_Squad: siphonSeason11Tile,
  Playlist_Toss_Solo: `${tiles}/11BR_Catch_LTM_ModeTile_1024x512-1024x512-c082fbf692a53d713da02592e9de69faeefd587c.jpg`,
  Playlist_Slide_Duos: `${tiles}/11BR_WinterFest_Social_Slide_LTM_MOTD_1024x512-1024x512-e568425bdc8ac88c7cea6a277d0cf3f081563541.jpg`,
  Playlist_Low_Duos: `${tiles}/11BR_In-Game_LTM_OneShot_Masked_ModeTile-1024x512-4476d00c5477ef51ab440952819296f727cc4126.jpg`,
  Playlist_Omaha: `${tiles}/11BR_NFL_Playlist_Tile-1024x512-767f5e54a71ef1c9fbd4bfdb8c8ec3b15aac8a5e.jpg`,
  Playlist_WW_Solo: wildWest14DaysTile,
  Playlist_Creative_BeachAssault: `${tiles}/EN_CM09_BeachAssaultCreativeLTM_ContestWinner_ModeTile-1024x512-9cdeb2e0ea37179a37d3384cf73c9949d2d19546.jpg`,
  Playlist_Creative_KaleTofu: `${tiles}/10CM_LTM_KnockTown_Playlist-1024x512-72e32b88b332b4d3ee3ee5255eff9522b660485c.jpg`,
  Playlist_Creative_PuppyHugs: `${tiles}/09CM_In-Game_PropHunt_ModeTile-1024x512-1510311027a93a720b42ed22e711c7e478931adb.jpg`,
  Playlist_Creative_Vigilante: `${tiles}/09BR_LTM_DowntownDrop_Screenshot_ModeTile-1024x512-d8ce0a16ae59e2a2f501813ddf540a00e60098b5.jpg`,
  Playlist_Creative_Squad_Battle_16_A: `${tiles}/09CM_WorldCup_FeatIsland_JunkyardJuke_ModeTile-1024x512-7a2585ce248f1efa438674c368b37116dc5514de.jpg`,
  Playlist_Creative_Squad_Battle_16_B: `${tiles}/09CM_WorldCup_FeatIsland_WorldRun_ModeTile-1024x512-34d66c90603f4e64ebd56054b889c4ec163abea5.jpg`,
  Playlist_Creative_Squad_Battle_32_A: `${tiles}/09CM_WorldCup_FeatIsland_SkyStation_ModeTile-1024x512-a5424f9ac27626a73646c9fd158901c4c363ec0c.jpg`,
  Playlist_Creative_ZebraWallet_A: zoneWarsTile("-1024x512-a2741f113a7178ca15d71d281dcc2b614ff90754.jpg"),
  Playlist_Creative_ZebraWallet_D: zoneWarsTile("_Blue-1024x512-0f76af6296545de1b2d9da766e76475418bc5940.jpg"),
  Playlist_Creative_ZebraWallet_DH: zoneWarsTile("_Blue-1024x512-0f76af6296545de1b2d9da766e76475418bc5940.jpg"),
  Playlist_Creative_ZebraWallet_V: zoneWarsTile("_Black-1024x512-23ba95e82931361ce535a643fdac54e120254374.jpg"),
  Playlist_Creative_ZebraWallet_Random: zoneWarsTile("_Blue-1024x512-0f76af6296545de1b2d9da766e76475418bc5940.jpg"),
  Playlist_Creative_ZebraWallet_Random2: zoneWarsTile("_Red-1024x512-2e1c5e38b652093029befb6a86a44db844474af8.jpg"),
  // 12.21's Spy Games Operations (Core-Backend #518): the same page's playlist_rumble_op and playlist_cobalt_squads_p_respawn
  // (fetched 2026-12-10: 200, image/jpeg, 134,735 and 51,249 bytes, each hash in its name the file's SHA-1). Only 12.21 serves them.
  Playlist_Rumble_Op: `${tiles}/DropZone-1024x512-22ae7474a6c8bdf181e6cee1c546b341b4438fd9.jpg`,
  // 12.40's Knockout Duos (#591): the page names the Squads alone, so the Duos have their tile.
  ...sameTile(`${tiles}/12BR_Knockout_PlaylistTile-1024x512-455f3aa88d1c74b606b17f84852a4c1bbd82eedb.jpg`, "Cobalt_Squads_P_Respawn", "Cobalt_Duos_P_Respawn",
    ...knockoutCopies)
};
// Modes of 10.00 to 11.50 with no tile on Epic's pages of their own days (#591) have the one 12.00's page gives the same playlist: One
// Shot's Duos (11.31's Winterfest) and 10.40's featured Creative islands. An island's playlists of another size, which no page names, have its tile.
const epicPlaylistImagesFromLaterPage = {
  ...Object.fromEntries(["Low_Duos", "Creative_BeachAssault", "Creative_KaleTofu", "Creative_PuppyHugs", "Creative_Vigilante",
    "Creative_Squad_Battle_16_A", "Creative_Squad_Battle_16_B", "Creative_Squad_Battle_32_A", "Creative_ZebraWallet_A", "Creative_ZebraWallet_D",
    "Creative_ZebraWallet_DH", "Creative_ZebraWallet_V", "Creative_ZebraWallet_Random", "Creative_ZebraWallet_Random2"]
    .map((name) => [`Playlist_${name}`, epicPlaylistImagesFrom1200[`Playlist_${name}`]])),
  ...sameTile(epicPlaylistImagesFrom1200.Playlist_Creative_PuppyHugs, "Creative_PuppyHugs_40"),
  ...sameTile(epicPlaylistImagesFrom1200.Playlist_Creative_Squad_Battle_16_B, "Creative_Squad_Battle_32_B", "Creative_Squad_Battle_8_B"),
  ...sameTile(epicPlaylistImagesFrom1200.Playlist_Creative_ZebraWallet_A, "Creative_ZebraWallet_A2"),
  ...sameTile(epicPlaylistImagesFrom1200.Playlist_Creative_ZebraWallet_D, "Creative_ZebraWallet_D2"),
  ...sameTile(epicPlaylistImagesFrom1200.Playlist_Creative_ZebraWallet_DH, "Creative_ZebraWallet_DH2"),
  ...sameTile(epicPlaylistImagesFrom1200.Playlist_Creative_ZebraWallet_V, "Creative_ZebraWallet_V2")
};
// The same page's violators for 12.00's playlists Core serves.
const playlistViolatorsFrom1200 = {
  Playlist_Hover_64: "Large Team Mode",
  Playlist_Hover_48: "Large Team Mode",
  Playlist_Creative_Hyena_G: "COMMUNITY CREATION",
  Playlist_Creative_KaleTofu: "COMMUNITY CREATION",
  Playlist_Creative_Squad_Battle_16_A: "COMMUNITY CREATION",
  Playlist_Creative_Squad_Battle_16_B: "COMMUNITY CREATION",
  Playlist_Creative_Squad_Battle_32_A: "COMMUNITY CREATION",
  Playlist_Creative_ZebraWallet_D: "COMMUNITY CREATION",
  Playlist_Creative_ZebraWallet_Random: "COMMUNITY CREATION",
  Playlist_Creative_ZebraWallet_Random2: "COMMUNITY CREATION",
  Playlist_Creative_ZebraWallet_A: "PARTY FFA",
  Playlist_Creative_ZebraWallet_DH: "PARTY FFA",
  Playlist_Creative_ZebraWallet_V: "PARTY FFA",
  Playlist_Creative_BeachAssault: "PLAYER MADE",
  Playlist_Creative_PuppyHugs: "PLAYER MADE!",
  Playlist_Creative_Vigilante: "PLAYER MADE!"
};
const playlistImages1200Build = 11556442;
// 12.41's (CL-12905909) Travis Scott's Astronomical (Core-Backend #569): the same Season 12 page (MarvelcoCode's dump above) names
// all six Music playlists (Playlist_Music_Highest to _Lowest) with one entry each: image 12BR_Cyclone_Astronomical_PlaylistTile_Main
// (playlistinformation/v12/; on Epic's CDN, fetched 2026-12-15: 200, image/jpeg, 1024x512, 144,965 bytes, the hash in its name
// the file's SHA-1; 12.41's paks have no playlist tile of their own, only the challenges' 512x512 T_UI_CycloneJerky), violator
// "LIVE EVENT", display_name "Travis Scott’s Astronomical" and description "Drop into Sweaty Sands for the ride of your life.
// (Photosensitivity Warning)", no border. 12.41's own name for the playlist (Playlist_Music_High UIDisplayName) is the code name
// "Jerky"; its playlistinformation entry reader (0x7FF7C2148590) reads display_name and description into the tile's
// FAthenaPlaylistEntry (CMSPlaylistEntry +0xBA8: DisplayName +0x10, Description +0x30), so the lobby showed Epic's words.
const playlistImages1241Build = 12905909;
const astronomicalTile = `${tiles}/12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0.jpg`;
const musicPlaylists = ["Playlist_Music_Highest", "Playlist_Music_Higher", "Playlist_Music_High", "Playlist_Music_Med",
  "Playlist_Music_Low", "Playlist_Music_Lowest"];
const epicPlaylistImagesFrom1241 = Object.fromEntries(musicPlaylists.map((name) => [name, astronomicalTile]));
const playlistViolatorsFrom1241 = Object.fromEntries(musicPlaylists.map((name) => [name, "LIVE EVENT"]));
const playlistTextsFrom1241 = Object.fromEntries(musicPlaylists.map((name) => [name, {
  display_name: "Travis Scott’s Astronomical",
  description: "Drop into Sweaty Sands for the ride of your life. (Photosensitivity Warning)"
}]));
// 12.50's (CL-13137020) Party Royale: the same Season 12 page gives Playlist_Papaya the tile
// playlistinformation/v12/partyroyaleupdated/EN_12PR_In-Game_Launch_ModeTile (-13cf734f...), violator "" and the description below
// (no display_name: the tile shows the asset's "Party Royale"), and Playlist_Uranium_P (Operation: Payload) the tile
// 12BR_Payload_PlaylistTile_1024x512 (-93cd2249...), violator "", no texts. Both fetched from Epic's CDN 2026-12-15 (owner's OK):
// Party Royale's a 1024x512 JPEG of 80,474 bytes, Payload's a 1024x512 PNG of 118,896 bytes, each name's hash the file's SHA-1.
const playlistImages1250Build = 13137020;
const epicPlaylistImagesFrom1250 = {
  Playlist_Papaya: `${tiles}/EN_12PR_In-Game_Launch_ModeTile-1024x512-13cf734f07363d61f6fec3a2f5486a3550035c32.jpg`,
  Playlist_Uranium_P: `${tiles}/12BR_Payload_PlaylistTile_1024x512-1024x512-93cd224901b5d4d6585ed1170c700be4b4d2a5cf.png`
};
const playlistTextsFrom1250 = {
  Playlist_Papaya: {
    description: "Welcome to Party Royale, a new experimental and evolving space. Leave your weapons and mats behind and hang out with friends, " +
      "play games and enjoy live entertainment. Catch live shows. Race around obstacle courses by land or sea. Go fishing with friends, " +
      "perfect your skydive, and get up close and connect with some of your favorite artists. Hop on the party bus and enjoy the ride."
  }
};
// 12.60's (CL-13315662) Operation: Infiltration: the same Season 12 page gives Playlist_Infiltration the tile
// playlistinformation/v12/12BR_Infiltration_PlaylistTile (-795e414e...), violator "", no texts (the tile shows the asset's own
// name and description). Fetched from Epic's CDN 2026-12-20 (owner's OK): 200, image/jpeg, 1024x512, 112,707 bytes, the hash in
// its name the file's SHA-1. 12.60's page only: 12.50's own Playlist_Infiltration is the unfinished Operation: Grotto (events/ltms.js),
// which Epic's page of that build's days didn't name.
const playlistImages1260Build = 13315662;
const epicPlaylistImagesFrom1260 = {
  Playlist_Infiltration: `${tiles}/12BR_Infiltration_PlaylistTile-1024x512-795e414e6a7e6b050d19c3ef3f226ae0ece00875.jpg`
};
// 12.61's (CL-13498980) The Device (events/thedevice.js): the same Season 12 page names Playlist_Fritter_40 (the PlaylistName of
// 12.61's Playlist_Fritter_Lower, 2 teams of 20) with image cdn2.unrealengine.com/12br-in-game-fritter-playlisttile-modetile-2-1024x512-
// 171460839.jpg, display_name "The Device", violator "Event Over" (the dump is of the page after the show), no description.
// Fetched from Epic's CDN 2026-12-20 (owner's standing OK): 200, image/jpeg, 1024x512, 31,440 bytes; its name has no hash, so it is
// kept as 12BR_In-Game_Fritter_PlaylistTile_ModeTile-2-1024x512-<its SHA-1>. 🟡 The violator during the show isn't recorded:
// Core gives Astronomical's "LIVE EVENT".
const playlistImages1261Build = 13498980;
const epicPlaylistImagesFrom1261 = {
  Playlist_Fritter_40: `${tiles}/12BR_In-Game_Fritter_PlaylistTile_ModeTile-2-1024x512-7018ebb7618041fdd21160e03e150f92cd8226dc.jpg`
};
const playlistViolatorsFrom1261 = { Playlist_Fritter_40: "LIVE EVENT" };
const playlistTextsFrom1261 = { Playlist_Fritter_40: { display_name: "The Device" } };
// Chapter 2 Season 3's page (13.00, CL-13649278): the Wayback Machine's capture of fortnitecontent-website-prod07's pages/fortnite-game
// of 2020-07-15 (lastModified 2020-07-14, playlistinformation's 2020-07-11; 176 entries) gives the default modes and Trios Season 13's
// launch tiles (cdn2.unrealengine.com/13br-bplaunch-in-game-modetile-solo, -duos, -squad and -trios) and both One Shot playlists the
// Summer Splash tile (13br-summersplash-ltm-oneshot-motd); its other tiles for playlists 13.00 has are Season 12's (above). Fetched
// from Epic's CDN 2026-12-21 (owner's standing OK): 200, image/jpeg, 1024x512, 43,665, 55,665, 77,619, 57,191 and 132,474 bytes;
// their names have no hash, so each is kept as 13BR_<name>-1024x512-<its SHA-1>.
const playlistImages1300Build = 13649278;
const season13LaunchTile = (mode, hash) => `${tiles}/13BR_BPLaunch_In-Game_ModeTile_${mode}-1024x512-${hash}.jpg`;
const oneShotSeason13Tile = `${tiles}/13BR_SummerSplash_LTM_OneShot_MOTD-1024x512-80b6eb29936d05441e80031659fb32b1865b6b6e.jpg`;
const epicPlaylistImagesFrom1300 = {
  Playlist_DefaultSolo: season13LaunchTile("Solo", "595744b94ff3c61525537e64a8b217cefef45033"),
  Playlist_DefaultDuo: season13LaunchTile("Duos", "b118a3b004d52ee74ce83633cd7352d6d04ef933"),
  Playlist_DefaultSquad: season13LaunchTile("Squad", "512b51f87ce4e7ef613adc15863cc535eef52a80"),
  Playlist_Trios: season13LaunchTile("Trios", "4d2b2366d83939ef292848d9d984da648572052d"),
  Playlist_Low_Solo: oneShotSeason13Tile,
  Playlist_Low_Duos: oneShotSeason13Tile,
  Playlist_Low_Squads: oneShotSeason13Tile
};
// 13.20 (CL-13777676): Unvaulted's Duos keep the tile they always had, and 13.20's renamed
// Squads of Blitz and Close Encounters keep their modes' tiles, Season 11's (above), and Sniper Shootout's its own.
const playlistImages1320Build = 13777676;
const epicPlaylistImagesFrom1320 = {
  Playlist_Blitz_Squads: blitzSeason11Tile,
  Playlist_Close_Squads: closeEncountersSeason11Tile,
  Playlist_Snipers_Squads: sniperTile
};
// 13.30 (CL-13884634): Payback!'s new Duos (Playlist_RespawnPB_Duos) take its Squads' tile, which the capture has as Rumble's
// (Playlist_Respawn_Squads, BR06_ModeTile_TDM). 🟡 Epic's page after 21 July 2020 isn't in the Wayback Machine.
const playlistImages1330Build = 13884634;
const epicPlaylistImagesFrom1330 = { Playlist_RespawnPB_Duos: teamRumbleTile };
// 13.40 (CL-14113327): the tiles its new modes have on a copy of Epic's page of 16 October 2020, in a public repository (Summer Splash's, and Buckle Up!'s
// of Season 14). Fetched from Epic's CDN 2026-12-24 (200, image/jpeg, 1024x512), each kept under its SHA-1. 🟡 Epic's page of 13.40's own days isn't
// recorded; a mode's team sizes the page doesn't name take the tile of those it does.
const playlistImages1340Build = 14113327;
const epicPlaylistImagesFrom1340 = {
  ...sameTile(`${tiles}/13BR_SummerSplash_LTM_KnockoutShuffle_MOTD-1024x512-2fc868dc8f9eb0c42986134020f43f30c9aba538.jpg`, "Mira_Squads", "Mira_Duos", "Mira_Trios"),
  ...sameTile(`${tiles}/13BR_SummerSplash_LTM_KnockoutAirRaid_MOTD-1024x512-7ecab1bc386c87d5aac177ef2be73fea9723bb27.jpg`, "Antares_Squads", "Antares_Duos"),
  ...sameTile(`${tiles}/13BR_SummerSplash_LTM_TankBattle_MOTD-1024x512-ba0b1a6cd2d569927cdaee51be5e424640f17458.jpg`, "Tank_Solo", "Tank_Duos"),
  ...sameTile(`${tiles}/13BR_SummerSplash_LTM_RagsToRiches_MOTD-1024x512-662689f92df3b9802bfe705f22ce2a801b05449e.jpg`, "Titanium_Solo", "Titanium_Duos", "Titanium_Squads"),
  ...sameTile(`${tiles}/13BR_SummerSplash_LTM_FishingFrenzy_MOTD-1024x512-177ca3ed1930a9ce40d36ea7ca62d450944750e4.jpg`, "Polaris_Solo"),
  ...sameTile(`${tiles}/14BR_TiltedTaxi_MOTD-1024x512-843b836b6b55c279d4acf175ae4ee820ab2352ff.jpg`, "Nitrogen_Solo", "Nitrogen12_Duos", "Nitrogen12_Trios", "Nitrogen14_Duos")
};
// Chapter 2 Season 4's page (14.00, CL-14211474): a copy of Epic's pages/fortnite-game from the season, in a public repository, gives the
// default modes and Trios Season 14's launch tiles (14br-launch-modetiles-solo, -duos, -squad and -trios). Fetched from Epic's CDN
// (cdn2.unrealengine.com) 2026-12-24: 200, image/jpeg, 1024x512, 46,185, 64,372, 72,329 and 57,476 bytes, each kept under its SHA-1.
const playlistImages1400Build = 14211474;
const season14LaunchTile = (mode, hash) => `${tiles}/14BR_Launch_ModeTiles_${mode}-1024x512-${hash}.jpg`;
const epicPlaylistImagesFrom1400 = {
  Playlist_DefaultSolo: season14LaunchTile("Solo", "b0b74cd6fcedbdc5953710b5d539739eb889fd00"),
  Playlist_DefaultDuo: season14LaunchTile("Duos", "9688562ddba9e945664d550d900db056442e015c"),
  Playlist_DefaultSquad: season14LaunchTile("Squad", "9cfc1972cbb39b37619024cb48a9a7d807a0338f"),
  Playlist_Trios: season14LaunchTile("Trios", "b9ce6f8e7493074c148d9df2cda134a6a176afe0")
};
// 14.10 (CL-14312695): the Marvel modes' and Team Rumble's tiles of a copy of Epic's page of 16 October 2020, in a public repository. Fetched from Epic's
// CDN 2026-12-24 (200, image/jpeg, 1024x512), each kept under its SHA-1. 🟡 The page has no Knockout in Squads: it takes the Duos' tile.
const playlistImages1410Build = 14312695;
const epicPlaylistImagesFrom1410 = {
  Playlist_Cobalt_HT_Duos: `${tiles}/14BR_MarvelKnockout_Mystique_LTM_Tile-1024x512-faf584441186ee0e99949230239c7c34cc0a6191.jpg`,
  Playlist_Cobalt_HT_Trios: `${tiles}/14BR_MarvelKnockout_Wolverine_LTM_Tile-1024x512-ba3236ef5aa581260814231fe2275b89b8ee3972.jpg`,
  Playlist_Cobalt_HT_Squads: `${tiles}/14BR_MarvelKnockout_Mystique_LTM_Tile-1024x512-faf584441186ee0e99949230239c7c34cc0a6191.jpg`,
  Playlist_Hightower: `${tiles}/Marvel_Standoff-1024x512-b2620c9d3282d8f817c5b0960683619a0fa6ac70.jpg`,
  Playlist_Hightower_12: `${tiles}/Marvel_Standoff-1024x512-b2620c9d3282d8f817c5b0960683619a0fa6ac70.jpg`,
  Playlist_Respawn_24: `${tiles}/Team_Rumble-1024x512-da2554c164f5c860d4e5740d60f23d06ebb52bf7.jpg`
};
// 14.20 (CL-14354056): Marvel Takeover's tile, from the same copy of Epic's page (one picture under two names there), fetched from Epic's CDN 2026-12-25
// (200, image/jpeg, 1024x512). Team Rumble's variants have Team Rumble's: the copy names none for them.
const playlistImages1420Build = 14354056;
const marvelTakeoverTile = `${tiles}/14BR_MarvelTakeoverLTM_PlaylistTile-1024x512-c0415453293a56fa36327e0f063b8da34332a969.jpg`;
const epicPlaylistImagesFrom1420 = { Playlist_HighTower_Hydro: marvelTakeoverTile, Playlist_HighTower_Hydro_12v12: marvelTakeoverTile,
  ...Object.fromEntries(["Low", "SolidGold", "Unvaulted", "Vamp"].map((variant) => [`Playlist_Respawn_24_${variant}`, epicPlaylistImagesFrom1410.Playlist_Respawn_24])) };
// 14.30 (CL-14456520): Rally Royale's tile, from the same page of 16 October 2020 (its Solo_16 and Duos_16; the other sizes take it too), fetched from Epic's CDN
// 2026-12-25 (200, image/jpeg, 1024x512), kept under its SHA-1. 🟡 Takeover without the Marvel powers has none there: Marvel Takeover's.
const playlistImages1430Build = 14456520;
const rallyRoyaleTile = `${tiles}/14BR_RallyRoyaleLTM_PlaylistTile-1024x512-ec31b0a2a71ebef5d7f763a41ee0f437fa92bc50.jpg`;
const epicPlaylistImagesFrom1430 = { Playlist_Hydrogen: marvelTakeoverTile, Playlist_Hydrogen8v8: marvelTakeoverTile,
  ...Object.fromEntries(["Solo", "Duos", "Squads"].flatMap((size) => [size, `${size}_16`]).map((size) => [`Playlist_Argon_HighTower_${size}`, rallyRoyaleTile])) };
// 14.40 (CL-14550713): Fortnitemares: Midas' Revenge's three tiles, named by a copy of Epic's page from the event in a public repository, fetched from Epic's
// CDN 2026-12-25 (200, image/jpeg, 1024x512), each kept under its SHA-1.
const playlistImages1440Build = 14550713;
const epicPlaylistImagesFrom1440 = {
  Playlist_ArsenicCore_Solo: `${tiles}/14BR_Fortnitemares_Solo-1024x512-59545b77c2516d9cf2855ddad495b5cf363edce8.jpg`,
  Playlist_ArsenicCore_Duos: `${tiles}/14BR_Fortnitemares_Duos-1024x512-2eb9fb581c9e87acb74910a87114d73a075c1b94.jpg`,
  Playlist_ArsenicCore_Squads: `${tiles}/14BR_Fortnitemares_Squad-1024x512-d2a6ad83cb9baddd5515af383476d9718eae5ac7.jpg`
};
// The mode's fog playlists (events/ltms.js midasRevengeVariants, #598) have the same tiles, by their size. Epic's page (the Wayback Machine's capture of
// 8 November 2020) names them for the _MaxFog playlists alone: 14br-fortnitemares-solo-1024x512-326832464, -duos-1024x512-326842571 and
// -squad-1024x512-326850231, checked on Epic's CDN 2026-12-26 to be these files; it has no texts for them and no Fortnitemares tile for Battle Lab.
// The assets are all named "Fortnitemares", and Battle Lab's "Battle Lab", so each has a name here (🟡 Core's words).
const playlistTextsFrom1440 = {
  Playlist_BattleLab_Fortnitemares_MinFog: { display_name: "Battle Lab: Thin Fog" },
  Playlist_BattleLab_Fortnitemares_MedFog: { display_name: "Battle Lab: Fortnitemares" },
  Playlist_BattleLab_Fortnitemares_MaxFog: { display_name: "Battle Lab: Thick Fog" }
};
for (const size of ["Solo", "Duos", "Squads"]) {
  for (const [fog, text] of [["MinFog", "Thin Fog"], ["MaxFog", "Thick Fog"]]) {
    epicPlaylistImagesFrom1440[`Playlist_ArsenicCore_${size}_${fog}`] = epicPlaylistImagesFrom1440[`Playlist_ArsenicCore_${size}`];
    playlistTextsFrom1440[`Playlist_ArsenicCore_${size}_${fog}`] = { display_name: `Fortnitemares: ${text}` };
  }
}
// 14.60 (CL-14786821): The Devourer of Worlds (events/galactus.js). The Wayback Machine's capture of Epic's page of 12 December 2020 (its playlistinformation of
// 1 December, the event's day) has the tile, the violator, the name and the description. Fetched from Epic's CDN 2026-12-26 (galactus-is-here-1024x512-615573933.jpg:
// 200, image/jpeg, 1024x512, 156,166 bytes), kept under its SHA-1.
const playlistImages1460Build = 14786821;
const epicPlaylistImagesFrom1460 = { Playlist_Junior_32: `${tiles}/14BR_Galactus_Is_Here-1024x512-eaaafab10925f7a6d7be8c8075cd05d301583ac3.jpg` };
const playlistViolatorsFrom1460 = { Playlist_Junior_32: "LIVE EVENT" };
const playlistTextsFrom1460 = { Playlist_Junior_32: { display_name: "THE DEVOURER OF WORLDS", description: "Defend the Island to save all Reality!" } };
// Chapter 2 Season 5's page (15.00, CL-14835335), the same capture: Season 15's launch tiles (15br-launch-modetiles-solo, -duos, -squad and -trios) and
// Team Rumble's. Fetched from Epic's CDN 2026-12-26 (200, image/jpeg, 1024x512), each kept under its SHA-1.
const playlistImages1500Build = 14835335;
const epicPlaylistImagesFrom1500 = {
  Playlist_DefaultSolo: `${tiles}/15BR_Launch_ModeTiles_Solo-1024x512-c6425e9ea8aa2339a48e7d45267c4ccaa3ab3427.jpg`,
  Playlist_DefaultDuo: `${tiles}/15BR_Launch_ModeTiles_Duos-1024x512-b4bc0856997692494632e2d995e4db9d8d9db186.jpg`,
  Playlist_DefaultSquad: `${tiles}/15BR_Launch_ModeTiles_Squad-1024x512-20fe58ad619d03e16668ec3cfd7d2480c4da4e5b.jpg`,
  Playlist_Trios: `${tiles}/15BR_Launch_ModeTiles_Trios-1024x512-11fd4178f6f989e2fa15320b04f684f1dedf25fa.jpg`,
  Playlist_Respawn_24: `${tiles}/15BR_Team_Rumble-1024x512-da2554c164f5c860d4e5740d60f23d06ebb52bf7.jpg`
};
// 15.10 (CL-14937640 and CL-15014719): the tiles of Snowdown Shuffle, its modes and The Spy Within's seven maps, from the Wayback Machine's capture of Epic's
// page of 7 November 2021, which still has them. Fetched from Epic's CDN 2026-12-22 (200, image/jpeg, 1024x512), each kept under its SHA-1. 🟡 Shockwave's
// is a tile of Season 16, and Score Royale's Season 5's. The maps' text is Core's, with the creators Epic's page names.
const playlistImages1510Build = 14937640;
const snowdownTile = `${tiles}/15BR_Snowdown_Rotating-1024x512-40397fa23779be5f34230fec92c07ab13aa14658.jpg`;
const snowdownAirRoyaleTile = `${tiles}/15BR_Snowdown_AirRoyale-1024x512-448b1fccdad60f91fdc177d9831508deba524702.jpg`;
const pickaxeFrenzyTile = `${tiles}/15BR_Snowdown_PickaxeFrenzy-1024x512-54998706e17e571cb964606dfdca84989398ae66.jpg`;
const shockwaveTile = `${tiles}/16BR_Shockwave-1024x512-f559ce85adf9a1f4a7d994f6f56aa8fbf36105ce.jpg`;
const catch1110Tile = `${tiles}/11BR_Catch_LTM_ModeTile_1024x512-1024x512-c082fbf692a53d713da02592e9de69faeefd587c.jpg`;
const tiltedTaxiTile = `${tiles}/14BR_TiltedTaxi_MOTD-1024x512-843b836b6b55c279d4acf175ae4ee820ab2352ff.jpg`;
const spyWithinCreators = { "Gold": "DolphinDom, Bunni_, and KKSlider", "Shopper": "Ritual, MackJack, and Snownymous", "Gilded": "DolphinDom, Bunni_, KKSlider, Wert, Ritual, MackJack, Snownymous, jstKamui, and Blanky", "Santa": "DolphinDom, Bunni_, and KKSlider", "Steam": "Wert", "Crystal": "DolphinDom, Bunni_, KKSlider, Wert, Ritual, MackJack, Snownymous, jstKamui, and Blanky", "Midas": "Blanky, jstKamui" };
const epicPlaylistImagesFrom1510 = {
  ...Object.fromEntries(["Solo", "Duos", "Squads"].flatMap((size) => [[`Playlist_WinterArena_${size}`, snowdownTile], [`Playlist_Argon_${size}`, rallyRoyaleTile],
    [`Playlist_Goose_${size}_16`, snowdownAirRoyaleTile], [`Playlist_Nickel_Evergreen_${size}`, pickaxeFrenzyTile], [`Playlist_PhosphorusWipeout_${size}`, shockwaveTile],
    [`Playlist_Nitrogen12_${size}`, tiltedTaxiTile]])),
  Playlist_Argon_Duos_SP: rallyRoyaleTile, Playlist_Goose_Duos_16_SP: snowdownAirRoyaleTile, Playlist_Goose_Duos_12_SP: snowdownAirRoyaleTile, Playlist_Goose_Duos_24_SP: snowdownAirRoyaleTile, Playlist_Nickel_Evergreen_Duos_SP: pickaxeFrenzyTile,
  Playlist_PhosphorusWipeout_Duos_SP: shockwaveTile, Playlist_Nitrogen12_Duos_SP: tiltedTaxiTile, Playlist_Toss_Duos_SP: catch1110Tile,
  Playlist_Score_Duos_SP: `${tiles}/BR05_ScoreRoyale-1024x512-e5b2a9be5f745d82d629ece103ba1ac9e12b126c.jpg`,
  Playlist_Creative_LTM_Spy_Gold: `${tiles}/15CM_SpyWithin_goldmansion-1024x512-2d1464773ede45acde62e45e658d64e6d886d38a.jpg`,
  Playlist_Creative_LTM_Spy_Shopper: `${tiles}/15CM_SpyWithin_shoppersdelight-1024x512-ec8f2e7c773ec1eccb378dda07a8744331201af0.jpg`,
  Playlist_Creative_LTM_Spy_Gilded: `${tiles}/15CM_SpyWithin_gildedgalaxy-1024x512-8c3822fa961b023be51345af2f6446e67a42b01f.jpg`,
  Playlist_Creative_LTM_Spy_Santa: `${tiles}/15CM_SpyWithin_holidayworkshop-1024x512-cbec07b5df449f34b908f260dba926a3daa5662b.jpg`,
  Playlist_Creative_LTM_Spy_Steam: `${tiles}/15CM_SpyWithin_steamboat-1024x512-bc22901ca53fa469e5dc9302ea98aecf53b3d95c.jpg`,
  Playlist_Creative_LTM_Spy_Crystal: `${tiles}/15CM_SpyWithin_midnightcity-1024x512-26b2f6021e46d07e85a5e88e67629addaafc56b2.jpg`,
  Playlist_Creative_LTM_Spy_Midas: `${tiles}/15CM_SpyWithin_midasmuseum-1024x512-4d0f98258d1844bc6928d7c636f87b9a83b9037d.jpg`,
};
const playlistViolatorsFrom1510 = { Playlist_WinterArena_Duos: "DUOS",
  ...Object.fromEntries(Object.keys(spyWithinCreators).map((map) => [`Playlist_Creative_LTM_Spy_${map}`, "COMMUNITY CREATION"])) };
const playlistTextsFrom1510 = Object.fromEntries(Object.entries(spyWithinCreators).map(([map, creators]) => [`Playlist_Creative_LTM_Spy_${map}`,
  { description: `Created by: ${creators}\n\nFind the Spies among you and vote them off, or complete the objectives before they eliminate you.` }]));
// 15.20 (CL-15070882): The Floor Is Lava's (Playlist_Melt_*) names and text are its assets' without their "[PH]"; 🟡 the tile is the mode's of 8.20.
const playlistImages1520Build = 15070882;
const meltPlaylists = ["Playlist_Melt_Solo", "Playlist_Melt_Duos", "Playlist_Melt_Squads"];
const epicPlaylistImagesFrom1520 = Object.fromEntries(meltPlaylists.map((name) => [name, floorIsLavaTile]));
const playlistTextsFrom1520 = Object.fromEntries(meltPlaylists.map((name) => [name, { display_name: "The Floor Is Lava",
  description: "Dangerous lava rises gradually from the lowest parts of the map. Quickly loot, gather materials, and then start building up to stay away from the lava!" }]));
// 15.30 (CL-15341163): Mando's Bounty's, NFL Rumble's and Team Rumble's variants' tiles, as Epic's own playlistinformation page still names them (its content
// service, read 2026-12-30; on it Mando's Bounty has the violator "NEW" and Siphon the Team Rumble tile), fetched from Epic's CDN the same day (200, image/jpeg,
// 1024x512; the four Mando's Bounty addresses are one picture), each kept under its SHA-1.
const playlistImages1530Build = 15341163;
const mandosBountyPlaylists = ["Solo", "Duos", "Trios", "Squads"].map((size) => `Playlist_Vendetta_${size}`);
const epicPlaylistImagesFrom1530 = {
  ...Object.fromEntries(mandosBountyPlaylists.map((name) => [name, `${tiles}/15BR_MandoLTM_Social_PlaylistTile-1024x512-d5c9b7128dddde3aca6440476955e4cb3ccd0789.jpg`])),
  Playlist_Omaha: `${tiles}/15BR_NFL_SB55_Playlist_Tile-1024x512-cc7e3bad0f3c81117c633a38326ded3710b367a3.jpg`,
  Playlist_Respawn_24_Low: `${tiles}/Rumble_One_Shot-1024x512-80b6eb29936d05441e80031659fb32b1865b6b6e.jpg`,
  Playlist_Respawn_24_SolidGold: `${tiles}/11BR_Solid_Gold_Playlist_Tile_1025x512-1024x512-ea1253854e55ed01f3d6e012ecfa373cc1b38d37.jpg`,
  Playlist_Respawn_24_Unvaulted: `${tiles}/14BR_Unvaulted_LTM_MOTD-1024x512-e0247faab6440435f273d4253898cde10b815859.jpg`,
  Playlist_Melt_Trios: floorIsLavaTile,
  Playlist_Respawn_Vamp_Solo: siphonTile, Playlist_Respawn_Vamp_Duos: siphonTile
};
const playlistViolatorsFrom1530 = Object.fromEntries(mandosBountyPlaylists.map((name) => [name, "NEW"]));
// 15.50 (CL-15526472): Bodyguard's, Comeback's and the twelve Creative LTMs' tiles, as Epic's own playlistinformation page still names them (read 2026-12-30), fetched
// from Epic's CDN the same day (200, 1024x512), each kept under its SHA-1. Heavy Metal and Classic Loot have their earlier tiles on it, The Floor Is Lava: Disarmed
// that mode's.
const playlistImages1550Build = 15526472;
const creativeTiles1550 = {
    "200LevelRun": `${tiles}/15CM_200LevelDefaultDeathrun-1024x512-cac35f26463a14b69570855488c008188d2b7642.jpg`,
    BIOSZWTrio: `${tiles}/15CM_BIOSZoneWars-1024x512-f35bb4580fe643d13501da98dfc7bd64a6e2f63f.jpg`,
    CageFGG: `${tiles}/15CM_Fireball-1024x512-e09f7997cfd2263633c94e61cd27332bcfde032c.png`,
    Containment: `${tiles}/15CM_Containment-1024x512-d6860bd0b0dcf84f106f5ac7c3a91ddbe89a32d7.png`,
    FinestYTReal2v2: `${tiles}/15CM_FinestRealistic2v2-1024x512-762ff35c639e0eff7f9e906ebe4bbba0295b0918.jpg`,
    FortniteJB: `${tiles}/15CM_PrisonBreakout-1024x512-a373c17ebf53baef6b3f0405d785ce7bf366a725.jpg`,
    GoGoated3v3: `${tiles}/15CM_GoGoated-1024x512-515be563d63bfe0dd15c6bfa1e3650ca6318d392.png`,
    JDuth100: `${tiles}/15CM_JDuth100Level-1024x512-d602bffe16671e66ec30ebf2c5d8bd0d40443971.jpg`,
    Pararoyale: `${tiles}/15CM_Pararoyale-1024x512-64cdab7e39126dfa479ec3ecc451667351865850.png`,
    SurvivalSim: `${tiles}/15CM_SurvivalSimulator-1024x512-45b412fad33383082cd4082947d7aae232b7996e.png`,
    Tycoon: `${tiles}/15CM_MillionaireTycoon-1024x512-5a660fd5be8f5d7ccf5f42c94394172257e5cb98.png`,
    WallWars: `${tiles}/15CM_WallWars-1024x512-899fc053ade4ec1cf66bb4ae8939b14f7bcf785a.png`
};
const epicPlaylistImagesFrom1550 = {
  ...Object.fromEntries(["Duos", "Trios", "Squads"].map((size) => [`Playlist_Bodyguard_${size}`, `${tiles}/15BR_Bodyguard_LTM_PlaylistTile-1024x512-851040f3e10a59b50d9fe940616b336454f8a5b2.jpg`])),
  ...Object.fromEntries(["Solo", "Duos", "Trios", "Squads"].flatMap((size) => [[`Playlist_Rebirth_${size}`, `${tiles}/15BR_ComebackLTM_ModeTile-1024x512-266f5d65d00017f565a1fc6c8caafb221c1526d1.jpg`],
    [`Playlist_MeltDisarmed_${size}`, floorIsLavaTile]])),
  ...Object.fromEntries(["Solo", "Duos", "Squads"].map((size) => [`Playlist_Heavy_${size}`, heavyMetalTile])),
  ...Object.fromEntries(Object.entries(creativeTiles1550).map(([suffix, tile]) => [`Playlist_Creative_LTM_${suffix}`, tile]))
};
const playlistViolatorsFrom1550 = Object.fromEntries(Object.keys(creativeTiles1550).map((suffix) => [`Playlist_Creative_LTM_${suffix}`, "COMMUNITY CREATION"]));
// 16.00 (CL-15685441): the Zero Crisis Finale's and the three Creative LTMs' tiles, as Epic's own playlistinformation page still names them (read 2026-12-31, when the
// finale had the violator LEAVING SOON), fetched from Epic's CDN the same day (200, 1024x512), each kept under its SHA-1. That page has a later season's
// Solo, Duos, Trios and Squads tiles: Season 6's are the project's own copies of them, the middle of each at 500x500, put on a 1024x512 tile with its background carried
// on to both sides (the mode menu shows a tile's middle).
const playlistImages1600Build = 15685441;
const epicPlaylistImagesFrom1600 = {
  Playlist_DefaultSolo: `${tiles}/16BR_ModeTiles_Solo-1024x512-2a4eac5921cfd5666e4fa7a993cdf8d37cb7df77.jpg`,
  Playlist_DefaultDuo: `${tiles}/16BR_ModeTiles_Duos-1024x512-e395e29e6062cb927b24c589014f85621f9dcfdf.jpg`,
  Playlist_DefaultSquad: `${tiles}/16BR_ModeTiles_Squads-1024x512-6cf2d2dc5ad4e3ba33eed26acc3733f619348234.jpg`,
  Playlist_Trios: `${tiles}/16BR_ModeTiles_Trios-1024x512-261e893829aceee64d8fa2c1580a0a5b3cf23f3c.jpg`,
  Playlist_Yogurt: `${tiles}/16BR_YogurtEvent_PlaylistTile-1024x512-7b21cd35971c2772107157be75517b8b83aa9706.png`,
  Playlist_Creative_LTM_CM: `${tiles}/16CM_LaraCroftManor-1024x512-3338d3b9ea65f09f5ae5d3e08f5fe4be2fa3ecd0.jpg`,
  Playlist_Creative_LTM_GVP: `${tiles}/CommunityCLTM_GreenVsPurpleGoGoated-1024x512-b929e0560ded29a31bbfc31bf2735b66a771b8d3.jpg`,
  Playlist_Creative_LTM_MIG8v8: `${tiles}/MIG8v8-1024x512-d23b68e295cf1bbad4095782e6c424ba4621d92c.png`
};
const playlistViolatorsFrom1600 = Object.fromEntries(["CM", "GVP", "MIG8v8"].map((suffix) => [`Playlist_Creative_LTM_${suffix}`, "COMMUNITY CREATION"]));
// 16.10 (CL-15913292): its six Creative LTMs' tiles, as the same page names them (read 2027-01-01) and fetched from Epic's CDN the same day (200). Color
// Switch's is 3840x2160 and the Survival Simulator's 1920x960 there: the middle of each, scaled to 1024x512. Each is kept under its file's SHA-1.
const playlistImages1610Build = 15913292;
const creativeTiles1610 = {
  PiratesOF: `${tiles}/CommunityCLTM_Fortilla-1024x512-9568779f35b9e6d452808cc2dfc18b83a47f59a6.png`,
  AdvancedRVB: `${tiles}/CommunityCLTM_RedVsBlue-1024x512-45d9345cbcae43ef26e50804dba6916677183a30.jpg`,
  ColorSwitch: `${tiles}/CommunityCLTM_ColourSwitch-1024x512-3329c4e7f425f0673d87698989600d23b31b17ad.jpg`,
  SurvivalSimDesert: `${tiles}/CommunityCLTM_SurvivalSimulatorDesert-1024x512-df18eb5b6608c7952e935ffa912a6f3c6a301f15.jpg`,
  PRO2: `${tiles}/CommunityCLTM_Pro2-1024x512-1a308cbca1c4d5812380aa3bc3debe60f79d837d.png`,
  ZWPlacement: `${tiles}/CommunityCLTM_ZoneWars-1024x512-9ac1750e22f254e87a2b038d167c886312ac8ebe.jpg`
};
const epicPlaylistImagesFrom1610 = {
  ...Object.fromEntries(["PhosphorusWipeout_Trios", "Phosphorus_Solo", "Phosphorus_Duos", "Phosphorus_Squads"].map((name) => [`Playlist_${name}`, shockwaveTile])),
  ...Object.fromEntries(Object.entries(creativeTiles1610).map(([suffix, tile]) => [`Playlist_Creative_LTM_${suffix}`, tile]))
};
const playlistViolatorsFrom1610 = Object.fromEntries(Object.keys(creativeTiles1610).map((suffix) => [`Playlist_Creative_LTM_${suffix}`, "COMMUNITY CREATION"]));
// 16.20 (CL-15987165): Team Up! Aloy & Lara's and its eight Creative LTMs' tiles, as the same page names them (read and fetched from Epic's CDN 2027-01-01, 200). Lockdown's
// is 2151x1076 there, scaled to 1024x512. The page's violator for Lava: Capture the Flag is "12v12!", which its playlist (two teams of 8) doesn't bear out.
const playlistImages1620Build = 15987165;
const creativeTiles1620 = {
  LavaCTF: `${tiles}/CommunityCLTM_Fireball-1024x512-e09f7997cfd2263633c94e61cd27332bcfde032c.png`,
  LockdownHorde: `${tiles}/CommunityCLTM_LockdownHordeSurvival-1024x512-940fb95c363746616789f9548cd33a3c186bd1f2.jpg`,
  NE30ZW: `${tiles}/CommunityCLTM_NickEh30-1024x512-38b7b370681c9fd05b1e724c4354bca5c8c9268c.jpg`,
  OVB100GG: `${tiles}/CommunityCLTM_OrangeVsBlue-1024x512-029430763b175bbd122bf6f496ca74ea717b01d1.jpg`,
  PropHuntInfinite: `${tiles}/CommunityCLTM_PropHuntInfinite-1024x512-c58cc260df6982525a642605d6ce05e27c302e9a.jpg`,
  RVBRumble: `${tiles}/CommunityCLTM_RedVsBlueRumble-1024x512-180f392c08c65f49f3c9c2a24ec132ff538e0d4d.jpg`,
  RVBXS: `${tiles}/CommunityCLTM_RedVsBlueXS-1024x512-ddc81f5163ee0cc9e4ce01e81943d98dbed789db.jpg`,
  TheHoleFFA: `${tiles}/CommunityCLTM_TheHoleFFA-1024x512-c257be2c0304f5d762ed4a55b546d6ed12b30257.png`
};
const epicPlaylistImagesFrom1620 = {
  Playlist_LeadAlloy_Duos: `${tiles}/16BR_AloyLara_ModeTile-1024x512-2e25a43622b47086d5321423bbe020292e5b2748.jpg`,
  ...Object.fromEntries(Object.entries(creativeTiles1620).map(([suffix, tile]) => [`Playlist_Creative_LTM_${suffix}`, tile]))
};
const playlistViolatorsFrom1620 = { ...Object.fromEntries(Object.keys(creativeTiles1620).map((suffix) => [`Playlist_Creative_LTM_${suffix}`, "COMMUNITY CREATION"])),
  Playlist_Creative_LTM_TheHoleFFA: "SOCIAL FFA" };
// 16.30 (CL-16163563): The Floor Restores' and its four Creative LTMs' tiles, as the same page names them (read and fetched from Epic's CDN 2027-01-02, 200), each under its
// SHA-1. Freaky Flights' is 2151x1076 there, scaled to 1024x512. Ground Game's, Fog of War's and Arsenal's squads share their mode's.
const playlistImages1630Build = 16163563;
const creativeTiles1630 = {
  FreakyFlights: `${tiles}/CommunityCLTM_FreakyFlights-1024x512-be24a15391a3ccf538fa0ebc6dfce53d122afbc0.jpg`,
  GoCrazyArena: `${tiles}/16CM_NeymarJrPuma_ModeTile-1024x512-8147b6be164faa1e967ce019a7cf235b4d4d2527.jpg`,
  ProFFAArena: `${tiles}/16CM_ProFFAArena_ModeTile-1024x512-2df75ca18ff5278bfb7fed072ee97ca6b4fd28e6.jpg`,
  ShadowVsGhost: `${tiles}/CommunityCLTM_ShadowsVsGhosts-1024x512-6b1f23f60ecee9dcf33ab6563207fb6cf89a6b38.jpg`
};
const epicPlaylistImagesFrom1630 = {
  ...Object.fromEntries(["Solo", "Duos", "Squads"].map((size) => [`Playlist_Fluoride_${size}`, `${tiles}/FloorRestores-1024x512-a4f8456d2d413437469500a599822ab6e9d3a527.jpg`])),
  ...Object.fromEntries(["Solo", "Duos", "Trios", "Squads"].map((size) => [`Playlist_Ground_${size}`, groundGameTile])),
  Playlist_Sneaky_Squads: sneakySilencersTile,
  Playlist_Gungame_Reverse_Squads: arsenalTile,
  ...Object.fromEntries(Object.entries(creativeTiles1630).map(([suffix, tile]) => [`Playlist_Creative_LTM_${suffix}`, tile]))
};
const playlistViolatorsFrom1630 = Object.fromEntries(Object.keys(creativeTiles1630).map((suffix) => [`Playlist_Creative_LTM_${suffix}`, "COMMUNITY CREATION"]));
// 16.40 (CL-16218553): Impossible Escape's and its seven Creative LTMs' tiles, as the same page names them (read and fetched from Epic's CDN 2027-01-02, 200), each under its SHA-1.
// The Deathrun's is 1920x960 there, scaled to 1024x512. The modes that are back share their earlier tiles.
const playlistImages1640Build = 16218553;
const creativeTiles1640 = {
  SpyTycoon: `${tiles}/CommunityCLTM_SpyTycoon-1024x512-b3df58df9054ca0d8e3359a608127c0bb5114652.jpg`,
  Outbreak: `${tiles}/CommunityCLTM_Outbreak-1024x512-97a84d636e552b948d19699fd6db9876b4282510.png`,
  SurviveTheCity: `${tiles}/CommunityCLTM_SurviveTheCity-1024x512-c87cb89adb9aa8f2a081862f4d15d94ce62e992c.png`,
  "222DeathRun": `${tiles}/CommunityCLTM_222LevelDefaultDeathrun-1024x512-fa491c47f7b8977285c4ab79e5a79b3d9bc7572d.jpg`,
  ProRVB: `${tiles}/CommunityCLTM_ProRedVsBlue-1024x512-6239b8ddb77be7c9e3875f4f7ec79613d30a77f0.jpg`,
  NewRVB2: `${tiles}/CommunityCLTM_RedVsBlue2-1024x512-3dbb61ab2a3e370c2e7192d2f74be51fffbfc696.jpg`,
  PrimalRumble: `${tiles}/CommunityCLTM_PrimalRumble-1024x512-27e650968a8f443f4c4b8edf36ed293818d8c0d6.png`
};
const epicPlaylistImagesFrom1640 = {
  ...Object.fromEntries(["PE", "PP"].map((mode) => [`Playlist_Daybreak_${mode}_Squads`, `${tiles}/16BR_ImpossibleEscape_MOTD-1024x512-e94918f2d4236ca1cb2940dd9b547c6e2eed9f6c.jpg`])),
  Playlist_Toss_Trios: catch1110Tile,
  Playlist_Nickel_Evergreen_Trios: pickaxeFrenzyTile,
  ...Object.fromEntries(Object.entries(creativeTiles1640).map(([suffix, tile]) => [`Playlist_Creative_LTM_${suffix}`, tile]))
};
const playlistViolatorsFrom1640 = { ...Object.fromEntries(Object.keys(creativeTiles1640).map((suffix) => [`Playlist_Creative_LTM_${suffix}`, "COMMUNITY CREATION"])),
  Playlist_Daybreak_PE_Squads: "WIN A LOADING SCREEN!", Playlist_Daybreak_PP_Squads: "WIN AN UMBRELLA!" };
// 9.40's and 9.41's Final Showdown (events/ltms.js finalShowdown): Epic's page of 29 October 2019 still names 09BR_RobotFight_ModeTile
// and the violator "LIVE EVENT!" for Playlist_Music_Highest, _Higher, _Med and _Low. On Epic's CDN, checked 2026-12-26: 200, image/jpeg,
// 100,867 bytes, the hash in its name the file's SHA-1.
const playlistImages940Build = 7315705;
const epicPlaylistImagesFrom940 = { Playlist_Music_Highest: `${tiles}/09BR_RobotFight_ModeTile-1024x512-2a5383ab45d733d276100a14092da01c5db66fb7.jpg` };

// A host can turn a mode on on any build whose paks have its playlist, not only on those Epic ran it on (events/ltms.js heldLtmOn), so
// a mode the build's own tables have no tile for takes the first one a later page has (#591). The live events' tables stay out: their
// Playlist_Music_* are another event on each build.
const laterPages = [epicPlaylistImagesFromLaterPage, epicPlaylistImagesFrom1200, epicPlaylistImagesFrom1250, epicPlaylistImagesFrom1260,
  epicPlaylistImagesFrom1300, epicPlaylistImagesFrom1320, epicPlaylistImagesFrom1330, epicPlaylistImagesFrom1340, epicPlaylistImagesFrom1410,
  epicPlaylistImagesFrom1420, epicPlaylistImagesFrom1430, epicPlaylistImagesFrom1440, epicPlaylistImagesFrom1530, epicPlaylistImagesFrom1550, epicPlaylistImagesFrom1600, epicPlaylistImagesFrom1610, epicPlaylistImagesFrom1620, epicPlaylistImagesFrom1630, epicPlaylistImagesFrom1640];
// Nor on a build whose own asset of that name is another mode (12.50's Playlist_Infiltration is Operation: Grotto).
const laterTileOf = (playlistName, changelist) => (ltms.some((ltm) => ltm.playlistName === playlistName && ltm.otherModeOn
  && changelistOf(changelist) >= ltm.otherModeOn[0] && changelistOf(changelist) <= ltm.otherModeOn[1]) ? undefined
  : laterPages.find((page) => page[playlistName])?.[playlistName]);
// 🟡 Modes no page or capture has a tile for show the build's own Solo, Duos, Trios or Squads tile by their team size (Sky Supply and Impact never
// ran, 6.10's glider redeploy modes are the default ones, 7.30's Party at Pleasant Park and 8.51's Unvaulting are squads, and
// 15.50's Super Knockback was a cup's), and a Creative playlist shows Creative's.
const defaultModeTileOf = {
  ...Object.fromEntries(["Playlist_GRD_Solo", "Playlist_SkySupply", "Playlist_Impact_Solo", "Playlist_ShowdownTournament_Builder_Solo_Test"].map((name) => [name, "Playlist_DefaultSolo"])),
  ...Object.fromEntries(["Playlist_GRD_Duos", "Playlist_SkySupply_Duos", "Playlist_Impact_Duos", "Playlist_ShowdownTournament_Builder_Duos_Test"].map((name) => [name, "Playlist_DefaultDuo"])),
  Playlist_ShowdownTournament_Builder_Trios_Test: "Playlist_Trios",
  ...Object.fromEntries(["Playlist_GRD_Squads", "Playlist_SkySupply_Squads", "Playlist_Impact_Squads", "Playlist_Music_Highest", "Playlist_ShowdownTournament_Builder_Squads_Test"].map((name) => [name, "Playlist_DefaultSquad"]))
};
const standInTileOf = (playlistName, changelist) => (defaultModeTileOf[playlistName] ? epicPlaylistImageOf(defaultModeTileOf[playlistName], changelist)
  : playlistName.startsWith("Playlist_Creative_") ? creativeTile : null);

// The display_name and description Epic's page gave a playlist on a build's page ({} for none).
const playlistTextsOf = (playlistName, changelist) =>
  (changelistOf(changelist) >= playlistImages1520Build ? playlistTextsFrom1520[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1510Build ? playlistTextsFrom1510[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1460Build ? playlistTextsFrom1460[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1440Build ? playlistTextsFrom1440[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1261Build ? playlistTextsFrom1261[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1250Build ? playlistTextsFrom1250[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1241Build ? playlistTextsFrom1241[playlistName] : undefined) ?? {};
// Epic's picture of a playlist on a build's page (any build's for none): its path on this backend (playlistImagePath). null only for
// the tournaments' and the Arena's playlists, whose tile is tournamentinformation's, and The Device's before 12.61.
export const epicPlaylistImageOf = (playlistName, changelist = undefined) =>
  (changelistOf(changelist) >= playlistImages1640Build ? epicPlaylistImagesFrom1640[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1630Build ? epicPlaylistImagesFrom1630[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1620Build ? epicPlaylistImagesFrom1620[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1610Build ? epicPlaylistImagesFrom1610[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1600Build ? epicPlaylistImagesFrom1600[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1550Build ? epicPlaylistImagesFrom1550[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1530Build ? epicPlaylistImagesFrom1530[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1520Build ? epicPlaylistImagesFrom1520[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1510Build ? epicPlaylistImagesFrom1510[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1500Build ? epicPlaylistImagesFrom1500[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1460Build ? epicPlaylistImagesFrom1460[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1440Build ? epicPlaylistImagesFrom1440[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1430Build ? epicPlaylistImagesFrom1430[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1420Build ? epicPlaylistImagesFrom1420[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1410Build ? epicPlaylistImagesFrom1410[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1400Build ? epicPlaylistImagesFrom1400[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1340Build ? epicPlaylistImagesFrom1340[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1330Build ? epicPlaylistImagesFrom1330[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1320Build ? epicPlaylistImagesFrom1320[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1300Build ? epicPlaylistImagesFrom1300[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1261Build ? epicPlaylistImagesFrom1261[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1260Build ? epicPlaylistImagesFrom1260[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1250Build ? epicPlaylistImagesFrom1250[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1241Build ? epicPlaylistImagesFrom1241[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1200Build ? epicPlaylistImagesFrom1200[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1100Build ? epicPlaylistImagesFrom1100[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1000Build ? epicPlaylistImagesFrom1000[playlistName] ?? epicPlaylistImagesFromLaterPage[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages940Build ? epicPlaylistImagesFrom940[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages900Build ? epicPlaylistImagesSeason9[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages800Build && changelistOf(changelist) < playlistImages900Build
    ? epicPlaylistImagesSeason8[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages710Build ? epicPlaylistImagesFrom710[playlistName] : undefined) ?? epicPlaylistImages[playlistName]
  ?? epicPlaylistImagesFrom1510[playlistName] ?? epicPlaylistImagesFrom1520[playlistName] ?? laterTileOf(playlistName, changelist) ?? standInTileOf(playlistName, changelist);

// The border Epic's page gave a playlist's tile (playlistinformation special_border, 5.40 on): The Getaway's High Stakes one.
export const playlistBorders = {
  Playlist_Bling_Squads: "HighStakes",
  Playlist_Bling_Duos: "HighStakes",
  Playlist_Bling_Solo: "HighStakes"
};

// The violator (the tile's corner banner, playlistinformation violator) Epic's page gave a playlist. Epic's page of 13 October
// 2019 (the capture in theEndTile's comment) lists three entries: Playlist_Music_High with The End's picture alone, Playlist_Crucible_Solo's tile
// and Playlist_Music_High again with Season 9's RobotFight tile and violator "LIVE EVENT!"; Core serves one entry with The End's picture and
// that violator. 12.41's page gives it Astronomical's "LIVE EVENT" instead (playlistViolatorsFrom1241).
export const playlistViolators = {
  Playlist_Music_High: "LIVE EVENT!",
  // The 7 December 2019 page, in Spanish: "CREACIÓN DE LA COMUNIDAD". 🟡 The English words.
  Playlist_Creative_Hyena_G: "COMMUNITY CREATED"
};
const violatorOf = (playlistName, changelist) =>
  (changelistOf(changelist) >= playlistImages1640Build ? playlistViolatorsFrom1640[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1630Build ? playlistViolatorsFrom1630[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1620Build ? playlistViolatorsFrom1620[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1610Build ? playlistViolatorsFrom1610[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1600Build ? playlistViolatorsFrom1600[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1550Build ? playlistViolatorsFrom1550[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1530Build ? playlistViolatorsFrom1530[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1510Build ? playlistViolatorsFrom1510[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1460Build ? playlistViolatorsFrom1460[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1261Build ? playlistViolatorsFrom1261[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1241Build ? playlistViolatorsFrom1241[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages1200Build ? playlistViolatorsFrom1200[playlistName] : undefined)
  ?? (changelistOf(changelist) >= playlistImages940Build && epicPlaylistImagesFrom940[playlistName] ? "LIVE EVENT!" : undefined) ?? playlistViolators[playlistName];

const defaultModes = [
  { playlistName: "Playlist_DefaultSolo", name: "Solo" },
  { playlistName: "Playlist_DefaultDuo", name: "Duos" },
  { playlistName: "Playlist_DefaultSquad", name: "Squads" }
];

// Every playlist a build that reads playlistimages or playlistinformation may list: the default modes and every LTM with a
// PlaylistName (events/ltms.js), each once, as {playlistName, name, epic} (epic: Epic's picture, or null). No build range
// leaves one out (owner, 2026-12-11): any LTM can be turned on on any build, and the client takes only the entries whose
// playlistname its own playlists have.
export const playlistImageModes = (changelist = undefined) => {
  const seen = new Set();
  return [...defaultModes, ...ltms.filter((ltm) => ltm.playlistName)
    .map((ltm) => ({ playlistName: ltm.playlistName, name: ltm.name }))]
    .filter(({ playlistName }) => !seen.has(playlistName) && seen.add(playlistName))
    .map((mode) => ({ ...mode, epic: epicPlaylistImageOf(mode.playlistName, changelist) }));
};

const changelistOf = (changelist) => (/^\d+$/.test(changelist ?? "") ? Number(changelist) : NaN);
export const readsPlaylistImages = (changelist) =>
  changelistOf(changelist) >= playlistImagesBuild && changelistOf(changelist) < playlistInformationBuild;
export const readsPlaylistInformation = (changelist) => changelistOf(changelist) >= playlistInformationBuild;

// The host's picture of a playlist when it has one, else Epic's: the URL the client is handed (an upload or Epic's tile under
// origin).
export function playlistImageOf(playlistName, custom = {}, origin = undefined, changelist = undefined) {
  const own = custom?.[playlistName];
  if (typeof own === "string" && own) return newsImageUrl(own, origin);
  const epic = epicPlaylistImageOf(playlistName, changelist);
  return epic ? `${origin ?? ""}${epic}` : "";
}

// Serves the tiles (pages.js). Only playlist-images/'s own files are served; each name carries its file's hash, so it never changes.
const playlistImageFiles = new Set(fs.readdirSync(playlistImageDir).filter((name) => /\.(png|jpg)$/.test(name)));
export function servePlaylistImage(req, res) {
  const name = String(req.params.name ?? "");
  if (!playlistImageFiles.has(name)) return res.status(404).end();
  res.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "image/jpeg");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(fs.readFileSync(path.join(playlistImageDir, name)));
}

// The content page's playlistimages section for the requesting build (4.0 to 5.30), or undefined for one that doesn't
// read it.
export function playlistImagesFor(changelist, custom = {}, origin = undefined) {
  if (!readsPlaylistImages(changelist)) return undefined;
  const images = playlistImageModes(changelist)
    .map(({ playlistName }) => ({ image: playlistImageOf(playlistName, custom, origin), _type: "PlaylistImageEntry", playlistname: playlistName }))
    .filter((entry) => entry.image);
  return {
    _title: "playlistimages",
    playlistimages: { images, _type: "PlaylistImageList" },
    _activeDate: "2018-05-01T00:00:00.000Z",
    lastModified: "2026-11-11T12:00:00.000Z",
    _locale: "en-US"
  };
}

// The content page's playlistinformation section for the requesting build (5.40 on), or undefined for one that doesn't
// read it: Epic's shape, each playlist with a picture as {image, playlist_name, special_border, _type} (and Epic's violator,
// display_name and description where its page gave them).
export function playlistInformationFor(changelist, custom = {}, origin = undefined) {
  if (!readsPlaylistInformation(changelist)) return undefined;
  const playlists = [...playlistImageModes(changelist),
    ...(changelistOf(changelist) >= knockoutBuild ? knockoutCopies.map((name) => ({ playlistName: `Playlist_${name}` })) : [])]
    .map(({ playlistName }) => ({ image: playlistImageOf(playlistName, custom, origin, changelist), playlist_name: playlistName,
      ...playlistTextsOf(playlistName, changelist),
      ...(violatorOf(playlistName, changelist) ? { violator: violatorOf(playlistName, changelist) } : {}),
      special_border: playlistBorders[playlistName] ?? "None", _type: "FortPlaylistInfo" }))
    .filter((entry) => entry.image);
  return {
    frontend_matchmaking_header_style: "None",
    _title: "playlistinformation",
    frontend_matchmaking_header_text: "",
    playlist_info: { _type: "Playlist Information", playlists },
    _noIndex: false,
    _activeDate: "2018-04-25T15:05:39.956Z",
    lastModified: "2026-11-11T12:00:00.000Z",
    _locale: "en-US"
  };
}
