import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { servedBuild } from "../builds/detect.js";
import { hasLtm, ltms } from "../events/ltms.js";
import { arenaWindowHoursOf, showsArena } from "./arena.js";
import { epicSeasonEvents, epicSeasonImageFiles, epicSeasonImagePath } from "./epicseason.js";
import { arenaTileFiles } from "./arena.js";
import { newsImageUrl } from "../services/content/images.js";
import { payoutLines, rewardTableOf } from "./payouts.js";
import { matchPoints, matchWindowOf, runningWindowOf, scoringOf, statusOf, windowsOf } from "./store.js";

// 6.10's in-game tournaments (CL-4464155, CL-4476098 and CL-4480234; Update v6.10, 16 October 2018): "A new 'Events' tab
// has been added along with several in-game tournaments ... Each tournament has a series of scheduled dates and times
// that the competition will be run. A carousel of all upcoming competitions and times will be available for browsing ...
// Compete over the course of several hours to earn points by eliminating multiple opponents or surviving against the
// competition ... Score enough points during any scheduled event session and you'll earn a golden pin for that
// tournament!" In the game the feature is Showdown: UFortTournamentManager, the Showdown front end
// (UI/Frontend/Showdown) and the three Showdown playlists (events/ltms.js).
//
// What CL-4480234's client does (its exe, read in IDA, and its shipped config; addresses are the dump's):
// - The tab. UFortRuntimeOptions' constructor (0x13C7880) sets bEnableShowdown, which 6.02's left clear, so 6.10 shows the
//   Events tab as shipped (EFortUIFeature::ShowShowdown, 0x2E37520). With that option clear the tab is hidden and nothing
//   is asked.
// - The list. Each time the Battle Royale front end is built and the last answer has expired (never kept after a failed
//   one; ShowdownTournamentCacheExpirationHours, 10, after a good one), the tournament manager (0x11B71F0) sends
//   FortMcpUtils' GetEventTournamentAndHistoryUrl, GET /api/game/v2/events/tournamentandhistory/<accountId>/<regionId>/
//   <platformName> (the matchmaking region's id, "NONE" without one, and the literal "WindowsClient"), and reads the
//   answer into FShowdownEventDownload by its property names, in any case (0x10F0EF0): {eventTournaments: [{tournamentId,
//   regions, platformGroups, displayDataId, announcementTime, beginTime, endTime, eventWindows: [{eventWindowId,
//   countdownBeginTime, beginTime, endTime, bIsTBD, eventData: {playlistId, scoringRules: [{trackedStat, mathRule,
//   rewardTiers: [{keyValue, pointsEarned}]}], rewardTable: [{pointsEarned, mcpTokenRewards}]}}]}], eventWindowHistories:
//   [{tournamentId, eventWindowId, matchIds, teammateIds, payload: {pointsEarned, pointBreakdown: {<stat>:<key>:
//   {timesAchieved, pointsEarned}}}}]}. Times are ISO 8601 strings. An answer that isn't such an object, or any other
//   status, leaves the tab without tournaments and is asked again at the next lobby; nothing blocks.
// - A tile is made for every tournament whose announcementTime has passed (0x304DD30); the client reads neither regions
//   nor platformGroups (Epic's service filtered by the URL's two). Its texts, colours, pictures and pin score come from
//   the content page's tournamentinformation.tournament_info.tournaments entry whose tournament_display_id is the
//   tournament's displayDataId (0x2E4B870, 0x3079990); without one the tile is bare.
// - Pictures and colours (Core-Backend #336). The entry's reader (0x2E497A0) takes every field as a string:
//   tournament_display_id, title_line_1, title_line_2, schedule_info, poster_front_image, poster_back_image,
//   flavor_description, details_description, short_format_title, long_format_title, pin_score_requirement (a number),
//   pin_earned_text, base_color, primary_color, secondary_color, highlight_color, title_color, shadow_color,
//   background_left_color, background_right_color, background_text_color, poster_fade_color, playlist_tile_image and
//   loading_screen_image. UFortShowdownDetailView::SetTournament (0x3079990) copies the texts into its
//   FFortTournamentDisplayInfo and each colour through FColor::FromHex ("RRGGBB" or "RRGGBBAA", "#" optional; anything
//   else, a missing one too, is FColor(0, 0, 0, 0): fully transparent) and FLinearColor's sRGB conversion. It hands each
//   picture to one of its four UEpicCMSImage widgets (sub_397270): Image_PosterFront, Image_PosterBack,
//   Image_LoadingScreen, Image_PlaylistTile. An empty URL is skipped and the widget keeps its brush, which is Slate's
//   default: a plain white box. A URL is fetched by the CMS image cache (0x38D1A0): http://, https:// or file://, anything
//   else refused ("Unknown image URL protocol"), saved under the URL's last path segment (FPaths::GetCleanFilename,
//   0x1717790) and read from that file from then on, decoded by ImageWrapper (PNG or JPEG; "Invalid image format"
//   otherwise) and refused when width x height x 4 is over 10,000,000 bytes (0x38C0F0). A picture that fails stays the
//   white box too. Where each shows (the blueprints in UI/Frontend/Showdown, 6.10 and 6.20 alike):
//   - poster_front_image: ShowdownTournamentPosterFront, the Events tab's tile (ShowdownTournamentTile's
//     ShowdownDetailView_Poster), the details screen's poster (ShowdownTournamentDetails' TournamentPosterFront) and the
//     tournament's loading screen (ShowdownLoading). Its titles are title_color, its date base_color.
//   - poster_back_image: ShowdownTournamentPosterBack, the details screen's EVENT DETAILS side; titles title_color,
//     flavor and dates base_color, long title primary_color, each date entry base_color and highlight_color
//     (TournamentDateEntry), an ended one shadow_color.
//   - playlist_tile_image: ShowdownLobbyViolator, the box above SOLO / PLAY in the lobby (a 400x200 brush); its title is
//     primary_color, its box and tail shadow_color, its border highlight_color.
//   - loading_screen_image: no blueprint binds Image_LoadingScreen.
//   - The details screen: background_left_color and background_right_color (ShowdownTournamentScreen's Image_BG),
//     poster_fade_color (Image_PosterFade), background_text_color (the big title behind); the lobby's panel
//     (ShowdownLobbyPanel): primary_color, shadow_color and highlight_color.
//   So with no picture and no colour the tile, the poster, the EVENT DETAILS side and the lobby box were white and their
//   texts invisible. Core serves a colour for each and a picture for each slot a blueprint shows: the admin's (an upload
//   or a URL, the Tournaments tab) or its own (showdownImageSlots).
// - States (0x3060750): a window is live from its beginTime to its endTime, and "participating" once a history names it.
//   The lists of live and upcoming tournaments are made once, when the answer arrives (0x1183240), by the tournaments' own
//   beginTime and endTime, and matchmaking looks only at the live ones: so a tournament here begins when it is announced,
//   and its window carries the event's start.
// - The current event (Core-Backend #336). UFortTournamentManager's current event (0x118AFD0) is worked out on demand: of
//   every window of every tournament, the one not yet ended (now <= endTime) that begins first, begun or not. "Now" is the
//   client's clock put right by the MCP's server time (0x1192DA0). Everything in the lobby hangs off that one window:
//   - UFortGameInstance::GetPlaylistAccess (0xE7EFA0) asks the manager (0x11A05C0) last: the playlist the current event's
//     window names is turned on and shown (bEnabled and bVisibleWhenDisabled set), whatever FrontEndPlaylistData says, but
//     only for an entry FrontEndPlaylistData has (the shipped DefaultGame.ini and the hotfix list the three Showdown
//     playlists, off). Only one tournament playlist is on at a time: an event that began earlier and hasn't ended (one
//     with no end, say) keeps another event's playlist off until it ends.
//   - The Play widget keeps its own list of the lobby's playlists (0x2EA8670 -> 0xF2F490, FPlaylistFrontEndData), made
//     again only when the manager broadcasts (it binds three of its delegates, 0x2EAB6F0) or the party changes. The mode
//     select's "This tournament is not currently active. Check the Events tab for the schedule!"
//     (AthenaMatchmakingOptionsDisplay_v2, UpdateMatchmakingButtonsBP's PlaylistIsDisabled with bIsTournamentPlaylist,
//     0x2EC3F50) is that list not having the playlist turned on.
//   - The lobby's Showdown state (EFortLobbyType 3, which shows ShowdownLobbyViolator above PLAY and ShowdownLobbyPanel)
//     is set by the same refresh (0x2EBB350) while the current window's countdownBeginTime <= now < endTime and
//     bEnableShowdown is set.
//   - Matchmaking (0x1192A80, from StartMatchmaking) takes a live tournament's window for the playlist with
//     beginTime <= now < endTime at the moment PLAY is pressed.
//   The manager's broadcasts: the list's answer (0x11AF310, delegate +64), a window history's answer (0x11AEF80, +64), and
//   two one-shot FTimerManager timers set with each list (0x11C0D50): one at the current window's end (+88) and one at the
//   next window's beginning (+112). Both timers take the time left's seconds part (FTimespan::GetSeconds, 0 to 59), not its
//   total, so they fire within a minute of the list, not at the window's edges; neither repeats. So the lobby's state
//   is what it was at the last list or history answer. The XMPP message com.epicgames.tournaments.complete
//   (UFortTournamentManager::HandleXmppReceived, 0x11A2450) asks again, ShowdownXmppRefreshRateInSeconds (10, the
//   constructor's, 0x13C7880; 6.10 ships no DefaultRuntimeOptions.ini) after it arrives, while bEnableShowdownXmppNotify
//   (on) is: the current window's history when there is a current event (0x11B6130 -> 0x11B6F30), else the whole list.
//   What Core does about it: the window's countdownBeginTime is the event's announcement, so the lobby is in its Showdown
//   state from the first list that holds the event; the list is never kept (ShowdownTournamentCacheExpirationHours=0), so
//   each lobby asks again; and the backend sends that XMPP message to every online player of a build with the tab when an
//   event is made, ended, deleted or given pictures, and at each event's start and end (createShowdownRefresh), so the
//   lobby follows the window without a restart.
// - Playing. The window's eventData.playlistId is a playlist's name, one of Playlist_Showdown_Solo, _Duos and _Squads
//   (0x11A7750). The lobby turns that playlist on by itself while it is the current event's (UFortGameInstance::
//   GetPlaylistAccess, 0xE7EFA0), as long as FrontEndPlaylistData still lists it, and the Play button waits for the
//   window's beginTime and a full party (bEnforceFullSquadInUI). UFortMatchmakingV2::StartMatchmaking (0x10DDA70) then adds
//   two attributes to the ticket request, player.option.tournamentId and player.option.windowId, the tournament's and the
//   window's ids as they were served (services/matchmaking/ticket.js), and nothing else new: the bucket is the playlist's
//   as ever.
// - Scores. The client knows two tracked stats, PLACEMENT_STAT_INDEX and TEAM_ELIMS_STAT_INDEX (0x3063430), and never
//   reads mathRule. Each reward tier is a line of the rules ("Victory Royale" / "Reach Top N", "N Eliminations") and, in a
//   match, a points alert the moment the team's placement or elimination count equals its keyValue (0x304BDF0,
//   0x3072420): tiers add up. A window's score is the payload.pointsEarned of the history whose eventWindowId is the
//   window's and whose teammateIds are the party's members (0x1192530); the results summary splits pointBreakdown's keys
//   at ":" (0x3060070). The pin is unlocked once that score reaches the content entry's pin_score_requirement.
// - The match HUD (#427; 6.20 CL-4497486, 6.21 CL-4526925 the same; read in the exe and the paks). A tier reached adds
//   its pointsEarned to the window's local history (UFortTournamentManager, 6.20 0x1201A00, 6.10 0x11C5930) and calls
//   the alert's ScorePointAlert(RuleLookup "Eliminations" or "Placement", TotalScore = the tier's keyValue, PointDelta =
//   its pointsEarned) (6.20 0x31CDA80). The playlist's ShowdownScoringHUD (UI/Frontend/Showdown) shows "+{PointDelta}
//   POINTS" with the rule's line, then calls its ShowdownScoringHUD_Progress's AddCurrentMatchPoint, which adds 1 to
//   CurrentMatchPoints, whatever PointDelta is. That widget's number, next to the health bar, is CurrentMatchPoints plus
//   PreviousMatchPoints, the window's score (GetCurrentEventScore) when it was made, and its RefreshDataBP does nothing:
//   so the running total is right only when every tier is worth 1 point, as Epic's in-game tournaments' were (the
//   inGameOctober2018 ruleset, tournaments/store.js). A tier worth more shows its own "+N POINTS" and counts in the window's
//   score and the leaderboard, but adds 1 to the running total until the next match.
// - After a match the game server tells each player (the client RPC ClientNotifyTournamentStatsFinal, 0xC7A560), whose
//   client then sends an XMPP message of type com.epicgames.tournaments.complete to its party; on receiving one
//   (UFortTournamentManager::HandleXmppReceived, 0x11A2450) a client asks GetEventWindowHistoryUrl, GET /api/game/v2/
//   events/eventwindowhistory/<accountId>/<eventWindowId>, a JSON array of that window's histories (0x10F1AC0), and puts
//   them in place of the ones it had.
// - The game server's own report, ReportTournamentStatsUrl (POST /api/game/v2/events/reporttournamentstats, an
//   FMcpTournamentStats: tournamentId, eventWindowId, teamAccountIds, matchId, numTeamEliminations, finalTeamPlacement),
//   has no caller left in the client's exe (the dedicated server's code is compiled out of it).
// - A tournament of several windows (Core-Backend #364; "Each tournament has a series of scheduled dates and times"). The
//   screens take a window each (UFortShowdownDetailView::SetTournament(TournamentId, EventId); read in 6.31's paks,
//   UI/Frontend/Showdown, and the SDKs of 6.10 to 6.31, whose FShowdownTournament, FShowdownEventWindow and
//   FPlayerEventHistory are the same; 6.31's FShowdownEventData adds MatchCap):
//   - The EVENT DETAILS side (ShowdownTournamentPosterBack's EventPopulateEventWindowData) lists GetTournamentEvents, every
//     window's id in the order served, a TournamentDateEntry each: the window's begin date and "{StartTime} - {EndTime}",
//     struck through in shadow_color once its state (GetEventState) is CompletedParticipated or CompletedNotPartipated. One
//     column up to 7 windows, two past that (DateRowMax 8). Its MetaDate line is schedule_info; GetTournamentDateText is
//     the tournament's own beginTime to endTime, by month.
//   - TournamentEventWindowDetails shows one window: its date and times, and GetEventResultsSummary (that window's
//     history: TOTAL POINTS against the pin score, matches, Victory Royales, placement and elimination points). So the
//     game keeps each window's score apart, as Epic's sessions were ("Score enough points during any scheduled event
//     session and you'll earn a golden pin"): the tournament's pin is its best window's (GetTournamentBestPinState and
//     GetTournamentBestScore, by their names; not read in the exe), and the match HUD's running total starts from the
//     current window's score (GetCurrentEventScore).
//   - The current event, the lobby's Showdown state, matchmaking and the two timers (above) already go by window: the
//     next window's countdown, its playlist turned on, PLAY waiting for its beginTime. Between two windows a ticket names
//     none live and is refused as not active.
// - Season 7 (Core-Backend #383; 7.00 CL-4629139's exe in IDA and its paks, the SDKs of 7.00, 7.10 and 7.20): the same
//   Events tab. 7.00's exe still has FortMcpUtils' GetEventTournamentAndHistoryUrl and GetEventWindowHistoryUrl and reads
//   FShowdownEventDownload; FShowdownTournament, FShowdownEventWindow and FShowdownEventData are 6.31's in all three SDKs, and
//   FShowdownTournamentData, the content entry, has 6.10's fields. Nothing of eligibility is there: no tokens,
//   eligibilityRequirements, requireAllTokens, requireAnyTokens, scoreLocations or eventTemplates in 7.00's exe (they are the
//   later events service's, /api/v1/events/Fortnite/download, which 7.00 doesn't ask for), and EFortShowdownEventState
//   (7.20's: FutureTBD, FutureScheduled, FutureNext, LiveParticipating, LiveNotParticipating, CompletedParticipated,
//   CompletedNotPartipated, Cancelled) has no qualified state. A finalist's "you qualify" was Epic's service answering them
//   a list with the finals in it, which nobody else's had (an invite-only event, store.js validateQualifier). Season 7's
//   posters are 6.10's: the line under a tile's title is schedule_info (tournamentInformationFor).
// - 7.30 (CL-4834550) and 7.40 (CL-5046157) ask Epic's events service for the same tournaments
//   (tournaments/eventsservice.js): the same events as tournaments, windows and scores in its own shape, the same content
//   page entries (7.40's reader, 0x314AE30, adds style_info_id to 6.10's fields), the same Showdown playlists, ticket
//   attributes and points alerts. 7.30 still has FortMcpUtils' URLs, but its UseEventsService is on as shipped.
//
// What Core serves. Epic's tournaments (their names, days, scoring and art) were its services' data, and none of it is in
// the build's files, so there is no schedule to replay. The tournaments are the admin panel's own (tournaments/store.js,
// its Tournaments tab; Epic's Winter Royale of 2018 is one the panel makes from its recorded rules, times and texts,
// tournaments/winterroyale.js, #383): an event made on one of the three Showdown playlists is listed in the Events tab of
// the builds that have the playlist, as a tournament of its event windows (eventWindowsOf: by default one, its start and end, from
// its creation until it is ended when it has none, served as it always was; or the admin's times, #364, each a window
// with the same rules), with the event's scoring as reward tiers, its name and rules as the tile's texts, and each player's
// points from the matches the game server reports (services/fortnite/battleroyale.js recordresults, by the playlist), a
// history for each window they played in. The event's leaderboard and prizes count every window (tournaments/store.js). With
// no such event the list is empty, which is what a 6.10 lobby gets by default: the tab is there, as shipped, with no
// tournament on it. Epic's pictures were on its CDN, not in the build: an event shows the admin's pictures (the Winter
// Royale's are Epic's, still on that CDN), or Core's own, made from the build's own textures (showdownImageSlots). Its
// texts and colours are Core's, or the admin's over them (event.display, #383). The event's prizes (Core-Backend #361,
// tournaments/payouts.js): its points prizes as the window's rewardTable, which no screen shows, and every prize in the
// EVENT DETAILS text, which does; Core gives them. Not served, for want of Epic's data: regions or platforms (every
// player is offered every event, but an invite-only one: #383).
export const showdownBuild = 4464155;
// 7.30 (CL-4834550) and later ask Epic's events service in place of FortMcpUtils' event URLs (tournaments/eventsservice.js):
// 7.30 because its UseEventsService is on as shipped, 7.40 because it has no other way.
export const eventsServiceBuild = 4834550;
export const tournamentsCompleteMessage = "com.epicgames.tournaments.complete";
export const placementStat = "PLACEMENT_STAT_INDEX";
export const eliminationsStat = "TEAM_ELIMS_STAT_INDEX";
// An event that gives points for each elimination gives them for each one, where the client wants a tier for every count
// that scores: one tier per elimination up to this many. A match's eliminations past it still score (the last tier's
// history entry holds them), but have no alert of their own in the match. An event's elimination steps (#427) are a tier
// each, at their own count.
export const maxEliminationTiers = 20;
// The first build served one tier for every elimination, {keyValue: 1, pointsEarned, multiplicative: true} (Core-Backend #622):
// 12.00. What the exes do with a tier's multiplicative (image bases 8.51 0xffff8008a5240000, 11.31 0xffff8008900f0000,
// 12.00 0xffff80088eba0000, 15.21 0xffff800901fe0000, 16.00 0x7ff7ac390000):
// - 8.51's tier reader has it already (0xffff8008a561aebc; 16.00 0x7ff7ad8ae6e4: keyValue, pointsEarned, multiplicative).
// - The rules screen makes a line of every tier. To 11.31 it takes 99 tiers as one "EachElimination" line and 49 as one every two,
//   and never looks at the flag (8.51 0xffff8008a689abd1, 11.31 0xffff800891e5b532). From 12.00 that count is gone: a tier with the
//   flag is "EachElimination", any other an "Eliminations" line of its own (12.00 0xffff800890c09fcc, 15.21 0xffff800904b21800,
//   16.00 0x7ff7b0cbe580). 12.21, 12.40, 12.61, 13.40, 14.40 and 15.30 are as 12.00; 11.40 and 11.50 weren't read and stay with tiers.
// - The points alert in a match: a tier with the flag earns pointsEarned x the eliminations since the last alert, whatever its
//   keyValue; any other once, as its count is reached (12.00 0xffff800890bcee66, 15.21 0xffff800904b2cad0, 16.00 0x7ff7b0cc48e0).
// - The results add up the pointBreakdown's pointsEarned by stat and read a tier's key and timesAchieved for the placement only
//   (15.21 0xffff800907e9ca90, 16.00 0x7ff7b29e4878).
export const multiplicativeTierBuild = 11556442;
export const hasMultiplicativeTiers = (build) => Number(build) >= multiplicativeTierBuild;
// How long an ended event stays in the Events tab, as a completed tournament.
const listedAfterEndMs = 14 * 24 * 60 * 60 * 1000;
// The end of an event without one: FDateTime's last day.
const noEnd = "9999-12-31T23:59:59.000Z";

// The pictures Core serves where the admin set none (Core-Backend #336). No tournament art of Epic's is in the build's
// files, so these are made from the build's own textures (6.10's paks, CL-4480234; 6.20's hold the same two). They are
// this folder's files, served at showdownImagePath, each named with its content's hash: the client's image cache keeps a
// picture by its URL's last path segment for good, so a changed picture needs a new name.
// - Showdown_PosterFront: Season 6's loading screen key art (UI/Foundation/Textures/LoadingScreens/Fort_Load_Season6,
//   2048x1024 DXT1), its middle 711x1024 (Calamity, Dire and Dusk), in the poster's shape (the tile is about 0.69 wide to
//   1 high).
// - Showdown_PosterBack: the same, darkened to 35% and blurred, behind the back's texts.
// - Showdown_PlaylistTile: the mode select's default tile picture (UI/Foundation/Textures/Tiles/
//   T_Athena_Tile_Matchmaking_Default, 1024x512 DXT1), what the game shows for a playlist that has no picture of its own.
// JPEGs, each well under the cache's 10,000,000-byte limit. loading_screen_image has no default: no screen shows it.
export const showdownImagePath = "/content/api/tournament-images";
const imageDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "images");
export const showdownImageSlots = [
  { key: "posterFront", field: "poster_front_image", label: "Poster: the Events tab's tile, the details screen and the loading screen", size: "711x1024",
    file: "Showdown_PosterFront-711x1024-480eb7bf0acb.jpg" },
  { key: "posterBack", field: "poster_back_image", label: "Poster's back: EVENT DETAILS", size: "711x1024", file: "Showdown_PosterBack-711x1024-ddb7525cbc63.jpg" },
  { key: "playlistTile", field: "playlist_tile_image", label: "Lobby box above PLAY", size: "1024x512", file: "Showdown_PlaylistTile-1024x512-a9101d96df4c.jpg" },
  { key: "loadingScreen", field: "loading_screen_image", label: "Loading screen picture (no 6.10 or 6.20 screen shows it)", size: "1920x1080", file: null }
];
// The colours every event is served (FColor::FromHex's "RRGGBB"): white titles and dates on the posters, Fortnite's
// yellow for the lobby box's title, borders and the panel's button, and the purples of Season 6's key art for the boxes,
// the details screen's background and the fade under its poster.
export const showdownColors = {
  base_color: "FFFFFF",
  primary_color: "F7FF19",
  secondary_color: "9D4DFF",
  highlight_color: "F7FF19",
  title_color: "FFFFFF",
  shadow_color: "2A1052",
  background_left_color: "1B0A3C",
  background_right_color: "5B23B4",
  background_text_color: "7B3FE4",
  poster_fade_color: "1B0A3C"
};

// Serves Core's own pictures (pages.js). Only the slots' files are served, and Epic's of tournaments/epicseason.js and of
// the Arena's tiles (tournaments/arena.js arenaTileFiles, #556), both in images/epic.
export function serveShowdownImage(req, res) {
  const name = String(req.params.name ?? "");
  const slot = showdownImageSlots.find((entry) => entry.file && entry.file === name);
  const epic = epicSeasonImageFiles.has(name) || arenaTileFiles.has(name);
  if (!slot && !epic) return res.status(404).end();
  // Epic's Online Open back posters (Seasons 8 and 9, #535) are PNGs.
  res.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "image/jpeg");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(fs.readFileSync(epic ? epicSeasonImagePath(name) : path.join(imageDir, slot.file)));
}

// A slot's picture for an event: the admin's (an upload, served on origin, or another site's URL as it is), else Core's
// own on origin, else "" (no picture).
export function showdownImageUrl(event, slot, origin) {
  const epic = event?.epic?.images?.[slot.key];
  if (epic) return `${origin ?? ""}${showdownImagePath}/${epic}`;
  const value = event?.images?.[slot.key];
  if (value) return newsImageUrl(value, origin);
  return slot.file ? `${origin ?? ""}${showdownImagePath}/${slot.file}` : "";
}
// The pictures the admin set on any event (the image hosts' tunnel and the uploads kept: services/content).
export const customShowdownImages = (store = storeProvider()) => (store?.list?.() ?? []).flatMap((event) => Object.values(event.images ?? {})).filter(Boolean);

// The tournament store, for work that has none at hand (the hotfix files, the content page).
let storeProvider = () => null;
export function configureShowdown(provider) {
  storeProvider = typeof provider === "function" ? provider : () => provider;
}

const showdownLtms = ltms.filter((ltm) => ltm.tournament);
// The Showdown playlist an event plays on (events/ltms.js's entry), or null for an event of another playlist.
export const showdownPlaylistOf = (event) => showdownLtms.find((ltm) => ltm.id === event?.playlist) ?? null;
export const isShowdownPlaylist = (playlistId) => showdownLtms.some((ltm) => ltm.playlistId === Number(playlistId));
// Whether a build has the Events tab.
export const hasShowdown = (build) => Number(build) >= showdownBuild && showdownLtms.some((ltm) => hasLtm(ltm.id, build));

const endOf = (event) => event.endedAt ?? event.endsAt ?? null;
// The events a build's Events tab lists now: those of a Showdown playlist the build has, until two weeks after their end,
// oldest first. With an account (a player's own list, #383): only the invite-only events they're invited to
// (tournaments/store.js validateQualifier), as Epic's service answered each account its own tournaments. Epic's own events
// of the build's season come with them (tournaments/epicseason.js, Core-Backend #517).
export function showdownEvents(build, now = new Date(), store = storeProvider(), accountId = null) {
  if (!hasShowdown(build)) return [];
  return [...(store?.list() ?? []).filter((event) => {
    const ltm = showdownPlaylistOf(event);
    const end = endOf(event);
    return ltm && hasLtm(ltm.id, build) && (!end || Date.parse(end) + listedAfterEndMs > now.getTime())
      && (accountId === null || (store.isInvited?.(event, accountId, now) ?? true));
  }), ...epicSeasonEvents(build, now, store)].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// An event's ids as the client is given them: the tournament's is the event's, and so is its own window's (each window the
// admin added has its own, tournaments/store.js).
export const tournamentIdOf = (event) => event.id;
// An event's windows as the client is given them, in order: [{id, beginTime, endTime}], each from its start (the event's
// creation without one) to its end (never without one). An event the admin ended: its one window ends then, as it always
// did; of several (#364), the one running then ends then (one already over keeps its end) and those not begun by then are
// left out, never having run (the first is always kept).
export function eventWindowsOf(event) {
  const windows = windowsOf(event);
  const ended = event.endedAt ? Date.parse(event.endedAt) : null;
  const shown = ended === null ? windows : windows.filter((window, index) => !index || Date.parse(window.startsAt ?? event.createdAt) < ended);
  return shown.map((window) => ({
    id: window.id,
    beginTime: window.startsAt ?? event.createdAt,
    endTime: ended === null ? window.endsAt ?? noEnd
      : windows.length > 1 && window.endsAt && Date.parse(window.endsAt) <= ended ? window.endsAt : event.endedAt
  }));
}

// An event's scoring as the client's reward tiers. Placement: the event's table gives a place the points of the first
// bracket it is within; a tier is earned the moment the team is that high, so each bracket's tier holds what it adds to
// the bracket below it (a team that ends in a bracket has passed every one below). Eliminations: a tier for each one
// (points an elimination) and one for each step (eliminationPoints), a count that is both holding both's points (the
// client's alert takes the first tier of a count). For a build with multiplicative tiers (above) the points an elimination are
// one tier, before the steps.
export function showdownTiers(event, build = null) {
  const rules = scoringOf(event);
  const brackets = [...rules.placementPoints].sort((a, b) => a[0] - b[0]);
  const placement = brackets.map(([upTo, points], index) => ({ keyValue: upTo, pointsEarned: points - (brackets[index + 1]?.[1] ?? 0) }));
  const perElimination = rules.pointsPerElimination > 0 ? rules.pointsPerElimination : 0;
  const steps = new Map(rules.eliminationPoints ?? []);
  if (hasMultiplicativeTiers(build)) {
    return { placement, eliminations: [...(perElimination ? [{ keyValue: 1, pointsEarned: perElimination, multiplicative: true }] : []),
      ...[...steps].sort((a, b) => a[0] - b[0]).map(([keyValue, pointsEarned]) => ({ keyValue, pointsEarned }))] };
  }
  const counts = new Set([...(perElimination ? Array.from({ length: maxEliminationTiers }, (_, index) => index + 1) : []), ...steps.keys()]);
  const eliminations = [...counts].sort((a, b) => a - b)
    .map((keyValue) => ({ keyValue, pointsEarned: (keyValue <= maxEliminationTiers ? perElimination : 0) + (steps.get(keyValue) ?? 0) }));
  return { placement, eliminations };
}
const scoringRulesOf = (event) => {
  const { placement, eliminations } = showdownTiers(event);
  return [{ trackedStat: placementStat, rewardTiers: placement },
    ...(eliminations.length ? [{ trackedStat: eliminationsStat, rewardTiers: eliminations }] : [])];
};

// The tournament as FShowdownTournament. It begins when it is announced (the client's live list, above); its window has
// the event's own start. The window's countdown begins with the announcement too (Core-Backend #336): the lobby is in its
// Showdown state (the box above PLAY counting down to the start, then to the end) from countdownBeginTime, worked out only
// when the lobby refreshes (above), so a countdown from the start itself would want a refresh at that moment. Each window
// (#364) counts down from the announcement the same way: between two, the lobby counts down to the next. The tournament
// ends with its last window; every window has the event's rules and prizes.
export function tournamentOf(event) {
  const ltm = showdownPlaylistOf(event);
  const windows = eventWindowsOf(event);
  const eventData = { playlistId: ltm.playlistName, scoringRules: scoringRulesOf(event), rewardTable: rewardTableOf(event) };
  return {
    tournamentId: tournamentIdOf(event),
    regions: [],
    platformGroups: [],
    displayDataId: tournamentIdOf(event),
    announcementTime: event.createdAt,
    beginTime: event.createdAt,
    endTime: windows.at(-1).endTime,
    eventWindows: windows.map((window) => ({
      eventWindowId: window.id,
      countdownBeginTime: Date.parse(event.createdAt) < Date.parse(window.beginTime) ? event.createdAt : window.beginTime,
      beginTime: window.beginTime,
      endTime: window.endTime,
      bIsTBD: false,
      eventData
    }))
  };
}

// The team a player played a match with, themselves among them, sorted: the accounts a history (and 7.40's score) names.
export const teamOf = (accountId, match) => [...new Set([accountId, ...(Array.isArray(match.team) ? match.team : [])])].sort();

// A player's histories in an event (FPlayerEventHistory), one for each window and team they played it with (alone:
// themselves): the matches' ids, the team, and the points with what they were for, "<stat>:<tier's key>" by how often the
// tier was earned (a multiplicative one by each elimination). A window's histories hold only its own matches (#364): the game
// shows each window's score.
export function historiesOf(event, accountId, build = null) {
  const matches = event.players?.[accountId]?.matches ?? [];
  if (!matches.length) return [];
  const rules = scoringOf(event);
  const { placement, eliminations } = showdownTiers(event, build);
  const windowIds = new Set(eventWindowsOf(event).map(({ id }) => id));
  const teams = new Map();
  for (const match of matches) {
    const windowId = matchWindowOf(event, match);
    if (!windowIds.has(windowId)) continue;
    const team = teamOf(accountId, match);
    const key = `${windowId}|${team.join(",")}`;
    const history = teams.get(key) ?? { windowId, team, matchIds: [], points: 0, breakdown: {} };
    teams.set(key, history);
    history.matchIds.push(match.matchId ?? `${event.id}-${history.matchIds.length + 1}`);
    const add = (stat, tier, points, times = 1) => {
      const entry = (history.breakdown[`${stat}:${tier.keyValue}`] ??= { timesAchieved: 0, pointsEarned: 0 });
      entry.timesAchieved += times;
      entry.pointsEarned += points;
    };
    for (const tier of placement) if (match.place <= tier.keyValue) add(placementStat, tier, tier.pointsEarned);
    const earned = eliminations.filter((tier) => match.kills >= tier.keyValue);
    if (hasMultiplicativeTiers(build)) {
      for (const tier of earned) add(eliminationsStat, tier, tier.pointsEarned * (tier.multiplicative ? match.kills : 1), tier.multiplicative ? match.kills : 1);
    } else {
      earned.forEach((tier, index) => add(eliminationsStat, tier, tier.pointsEarned
        + (index === earned.length - 1 ? rules.pointsPerElimination * Math.max(0, match.kills - maxEliminationTiers) : 0)));
    }
    history.points += matchPoints(rules, match);
  }
  return [...teams.values()].map(({ windowId, team, matchIds, points, breakdown }) => ({
    tournamentId: tournamentIdOf(event),
    eventWindowId: windowId,
    matchIds,
    teammateIds: team,
    payload: { pointsEarned: points, pointBreakdown: breakdown }
  }));
}

// GetEventTournamentAndHistoryUrl's answer for a player on a build: the events open to everyone and the invite-only ones
// they're invited to (#383).
export function tournamentAndHistory(accountId, build, now = new Date(), store = storeProvider()) {
  const events = showdownEvents(build, now, store, accountId);
  return { eventTournaments: events.map(tournamentOf), eventWindowHistories: events.flatMap((event) => historiesOf(event, accountId)) };
}

// GetEventWindowHistoryUrl's answer: the player's histories in one window, or null for a window the build doesn't offer
// them.
export function eventWindowHistory(accountId, eventWindowId, build, now = new Date(), store = storeProvider()) {
  const event = showdownEvents(build, now, store, accountId).find((own) => eventWindowsOf(own).some(({ id }) => id === eventWindowId));
  return event ? historiesOf(event, accountId).filter((history) => history.eventWindowId === eventWindowId) : null;
}

const day = (iso) => new Date(iso).toISOString().slice(0, 16).replace("T", " ");
// What an event's rules read as, for its tile.
function rulesText(event) {
  const rules = scoringOf(event);
  const counted = rules.countedMatches ? `Your first ${rules.countedMatches} matches count.` : "";
  const elims = rules.pointsPerElimination > 0 ? ` and ${rules.pointsPerElimination} for each elimination` : "";
  const steps = (rules.eliminationPoints ?? []).length
    ? `, ${rules.eliminationPoints.map(([count, points]) => `${points} at ${count} eliminations`).join(", ")}` : "";
  const prizes = payoutLines(event);
  // An event of several times (#364): the game scores each session on its own, the leaderboard and prizes all of them.
  const sessions = eventWindowsOf(event).length;
  const across = sessions > 1 ? ` ${sessions} sessions: each one's points show on their own, and the leaderboard and prizes add them all up.` : "";
  return `Points for placement${elims}${steps}. ${counted}${across}${prizes.length ? ` Prizes: ${prizes.join("; ")}.` : ""}`.replace(/\s+/g, " ").trim();
}
// The content page's tournamentinformation for a build (services/content/pages.js): an entry for each listed event,
// keyed by its displayDataId, with its texts, the colours (showdownColors) and its pictures (showdownImageUrl; origin is
// where the client reached the page, for the backend's own pictures). Undefined for a build without the Events tab.
// The admin's texts and colours (event.display, #383: Epic's own for the Winter Royale, tournaments/winterroyale.js) go
// over Core's, field by field. Where 7.00's posters show them (CL-4629139, UI/Frontend/Showdown, as 6.10's): the Events
// tab's tile and the details screen's poster (ShowdownTournamentPosterFront's RefreshDataBP) show title_line_1 and
// title_line_2 in upper case in title_color and, under them, schedule_info in upper case in base_color (Epic's Winter
// Royale: "$1,000,000 in Prizes"; a Pop-Up Cup's: its day or its mode); the EVENT DETAILS side (ShowdownTournamentPosterBack)
// shows the title lines, schedule_info as its MetaDate, flavor_description, short_format_title in upper case as its
// MetaTitle ("Qualifying Sessions") and long_format_title as its DateText. The page is the same for every player: an
// invite-only event's entry is there for everyone, and only the invited have its tile (tournamentAndHistory).
export function tournamentInformationFor(build, now = new Date(), store = storeProvider(), origin = undefined) {
  if (!hasShowdown(build)) return undefined;
  const tournaments = showdownEvents(build, now, store).map((event) => {
    const ltm = showdownPlaylistOf(event);
    // The whole span; an event of several times (#364) says how many (EVENT DETAILS lists each).
    const windows = eventWindowsOf(event);
    const { beginTime } = windows[0];
    const { endTime } = windows.at(-1);
    const until = `${endTime === noEnd ? "until it is ended" : `to ${day(endTime)} UTC`}${windows.length > 1 ? `, ${windows.length} sessions` : ""}`;
    // 6.20's Fortnitemares ones (Playlist_Deimos_SoloShow, _DuoShow, _SquadShow) are named the Showdown ones' way.
    // 6.30 and 6.31's Pop-Up Cup playlists are Playlist_ShowdownAlt_Solo, _Duos and _Squads (events/ltms.js): their
    // mode is the suffix too, not the whole playlist name (Core-Backend #357). 7.20's Ice Storm ones are
    // Playlist_Deimos_Solo_WinterShow, _Duo_ and _Squad_.
    // Season 8's are Playlist_ShowdownTournament_Solo, _Duos and _Squads (#421).
    const mode = ltm.playlistName.replace(/^Playlist_Showdown(?:Alt|Tournament)?_/, "")
      .replace(/^Playlist_Deimos_(Solo|Duo|Squad)_?(?:Winter)?Show$/, (whole, size) => ({ Solo: "Solo", Duo: "Duos", Squad: "Squads" })[size]);
    const pinned = Number.isInteger(event.pinScore);
    const { pin_earned_text: pinEarnedText, ...display } = event.display ?? {};
    return {
      tournament_display_id: tournamentIdOf(event),
      title_line_1: event.name,
      title_line_2: mode,
      schedule_info: `${day(beginTime)} UTC ${until}`,
      flavor_description: `${mode} tournament on Соrе, discord.gg/coreuni`,
      details_description: rulesText(event),
      short_format_title: event.name,
      long_format_title: `${event.name} (${mode})`,
      ...(pinned ? { pin_score_requirement: event.pinScore, pin_earned_text: pinEarnedText ?? "Pin earned!" } : {}),
      ...showdownColors,
      ...display,
      ...Object.fromEntries(showdownImageSlots.map((slot) => [slot.field, showdownImageUrl(event, slot, origin)]).filter(([, url]) => url)),
      _type: "Tournament Display Info"
    };
  });
  return {
    _title: "tournamentinformation",
    tournament_info: { _type: "Tournaments Info", tournaments },
    _noIndex: false,
    _activeDate: "2018-10-16T08:00:00.000Z",
    lastModified: new Date(Math.max(Date.parse("2026-11-13T00:00:00.000Z"),
      ...showdownEvents(build, now, store).map((event) => Math.max(Date.parse(event.endedAt ?? event.createdAt), event.imagesSetAt ? Date.parse(event.imagesSetAt) : 0,
      event.payoutsSetAt ? Date.parse(event.payoutsSetAt) : 0, event.windowsSetAt ? Date.parse(event.windowsSetAt) : 0,
      event.displaySetAt ? Date.parse(event.displaySetAt) : 0)))).toISOString(),
    _locale: "en-US"
  };
}

// The pictures of the listed events' entries, for the content page's _images_ (the CMS cache keeps those files).
export const showdownImagesFor = (build, now = new Date(), store = storeProvider(), origin = undefined) => (hasShowdown(build)
  ? showdownEvents(build, now, store).flatMap((event) => showdownImageSlots.map((slot) => showdownImageUrl(event, slot, origin))).filter(Boolean)
  : []);

// The event the build's client treats as current (UFortTournamentManager 0x118AFD0, above): of the listed events' windows
// not yet ended, the one that begins first (the first listed on a tie). Its playlist is the one tournament playlist the
// lobby turns on. null when there is none.
export function currentShowdownEvent(build, now = new Date(), store = storeProvider()) {
  let current = null;
  let begins = Infinity;
  for (const event of showdownEvents(build, now, store)) {
    for (const { beginTime, endTime } of eventWindowsOf(event)) {
      if (now.getTime() > Date.parse(endTime)) continue;
      if (Date.parse(beginTime) < begins) {
        current = event;
        begins = Date.parse(beginTime);
      }
    }
  }
  return current;
}

// A ticket for a Showdown playlist (services/matchmaking/ticket.js): the running event it queues for, or the refusal as
// Epic's service named it (the client has a text for each: 0x2EB3550). tournamentId and windowId are the ticket's
// player.option.tournamentId and player.option.windowId ("" when the client sent none: it found no live tournament, as
// before the lobby has the list). partySize is the ticket's party. Of an event of several times (#364), the window named
// must be the one running. accountIds: the party's players (#383): an invite-only event takes a ticket only when every one
// of them is invited, and is otherwise one that doesn't exist for them, as it isn't in their list: 7.00's lobby has a
// text for six tournament codes (UFortAthenaMatchmakingWidget::OnMatchmakingError, CL-4629139 0x30305A0:
// invalid_tournament_id, invalid_event_window_id, event_window_time_invalid, wrong_number_of_event_players,
// event_region_invalid, event_platform_invalid), none for eligibility.
export function showdownTicket({ playlistId, tournamentId = "", windowId = "", partySize, build, accountIds = [] }, now = new Date(), store = storeProvider()) {
  const refuse = (code, message) => ({ error: { code: `errors.com.epicgames.fortnite.${code}`, message } });
  const party = [...new Set(accountIds.filter(Boolean))];
  const events = showdownEvents(build, now, store).filter((event) => event.playlistId === Number(playlistId))
    .filter((event) => party.every((accountId) => store.isInvited?.(event, accountId, now) ?? true));
  const named = tournamentId ? events.find((event) => tournamentIdOf(event) === tournamentId) : null;
  if (tournamentId && !named) return refuse("invalid_tournament_id", "Tournament does not exist.");
  if (named && windowId && !eventWindowsOf(named).some(({ id }) => id === windowId)) return refuse("invalid_event_window_id", `Tournament ${tournamentId} has no event window ${windowId}.`);
  const event = named ?? events.find((own) => statusOf(own, now) === "running");
  if (!event || statusOf(event, now) !== "running") return refuse("event_window_time_invalid", "Sorry, this tournament is not currently active.");
  if (named && windowId && runningWindowOf(event, now)?.id !== windowId) return refuse("event_window_time_invalid", "Sorry, this tournament is not currently active.");
  const ltm = showdownPlaylistOf(event);
  // The party its playlist takes, from the entry's own teams ("100 Teams × 4", events/ltms.js): one place for it, so a new
  // season's playlists need no entry here beyond their own (Core-Backend #487).
  const teamSize = Number(/×\s*(\d+)/.exec(ltm.teams ?? "")?.[1] ?? 0);
  if (partySize !== teamSize) return refuse("wrong_number_of_event_players", "You need to be in a full party for this tournament.");
  return { event };
}

// The FortRuntimeOptions lines of the hotfix (services/fortnite/cloudstorage.js) for a build with the Events tab.
// - ShowdownTournamentCacheExpirationHours=0, so that the lobby asks for the list each time it is built instead of
//   keeping one for ten hours (the constructor's, 0x13C7880): an event made, started or ended in the panel shows at the
//   player's next lobby, and the client's live list (above) is fresh when its window opens. Served whether or not an event
//   is listed (Core-Backend #336): the hotfix comes once, when the game starts, and an empty list kept for ten hours hid
//   an event made after that until the game restarted.
// - With the admin's "Hide the Events tab while it has no tournament" on (settings hideEmptyEventsTab, off by default)
//   and no event listed: bEnableShowdown=false, the option 6.02 shipped with, which hides the tab and asks nothing
//   (🟡 read in the exe, 0x2E37520 and 0x11A6100; not seen in a running client), in place of the line above.
// - 7.30 and 7.40 (eventsServiceBuild) need nothing more. Their tournament details offer a window's leaderboard
//   (UFortShowdownDetailView::IsEventLeaderboardAvailable, 7.40 0x33A2B00) only with bEnableEventLeaderboards, which
//   UFortRuntimeOptions' constructor turns on (+0xC8 and +0xC9 set together: 7.30 0x15C2BC0 at 0x15C2D1C, 7.40 0x15D14E0
//   at 0x15D1640; 7.30's shipped config files don't set it); 7.20's leaves it off (0x1582720). The cache line matters as much: 7.40's
//   frontend (UFortUIStateWidget_Frontend's construct, 0x33D2C70 -> 0x135F3D0) and 7.30's download (0x1353D10) keep the
//   events for ShowdownTournamentCacheExpirationHours.
// - 8.20 (CL-5625478) and later: MaximumEventLengthHoursForCallout (Core-Backend #425). 8.20's lobby box above the mode
//   select (AthenaMatchmakingPlay's ShowdownLobbyViolator, shown for the widget's NewModeStyleOverride 3) is no longer the
//   current event's, as 6.10's: UFortAthenaMatchmakingWidget (0x3312BE0) sets style 3 and HighPriorityEventId only for the
//   tournament manager's callout window (0x14B0060), live (countdownBeginTime <= now < endTime) with bEnableShowdown. The
//   callout is, of every window not in CancelledEvents and not "locked", whose endTime hasn't passed and whose length
//   (endTime - beginTime) is under MaximumEventLengthHoursForCallout hours, the one that begins first. An event without an
//   end runs to FDateTime's last day, longer than any such limit, so it never had the box. 🟡 The limit served is the
//   Arena windows' length less an hour (tournaments/arena.js arenaWindowHoursOf, the build's season's: Season 9's begin
//   later, #442): every admin event's window qualifies, as every running event had the box on 6.10 to 7.40, and the
//   Arena's (#420), which begin first, never do.
const calloutLengthBuild = 5625478;
export function showdownRuntimeOptions(build, settingsValue, now = new Date(), store = storeProvider()) {
  if (!hasShowdown(build)) return [];
  // 8.20 to 9.10 keep it on: their Arena (tournaments/arena.js, #420) is a division event of the same manager, and the
  // Events tab lists no division event (8.20 CL-5625478 0x34B4F80).
  if (!showdownEvents(build, now, store).length && settingsValue?.hideEmptyEventsTab === true && !showsArena(build, settingsValue)) return ["bEnableShowdown=false"];
  return ["ShowdownTournamentCacheExpirationHours=0", ...(Number(build) >= calloutLengthBuild ? [`MaximumEventLengthHoursForCallout=${arenaWindowHoursOf(build) - 1}`] : [])];
}

// Keeps the lobbies of the builds with the Events tab in step with the events (Core-Backend #336). The client's tournament
// manager asks for its list or its current window's history again ShowdownXmppRefreshRateInSeconds (10) after the XMPP
// message com.epicgames.tournaments.complete (above), and every answer refreshes the lobby: the playlist turned on, its
// Showdown state, the box above PLAY. Its own timers can't do it (they fire within a minute of each list). So the backend
// sends that message to every online player whose last request came from such a build:
// - changed(): when an event is made, ended, deleted, given pictures or given new times (admin/routes.js);
// - at each listed event's window's start and end (each of its times, #364), with one engine timer (setTimeout) for the
//   next of those moments, set again after it fires and after each change. A timer longer than setTimeout allows is cut
//   short and only sets the next one.
// xmpp: the XMPP service (onlineAccounts, notify); accounts: the account store (lastBuild).
const maxTimerMs = 2 ** 31 - 1;
// The players' clocks are put right by the MCP's server time, but not to the millisecond: the message goes a second late.
const edgeMarginMs = 1000;
export function createShowdownRefresh({ store, xmpp, accounts, now = () => new Date(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null;
  const notifyAll = () => {
    let sent = 0;
    for (const { accountId } of xmpp?.onlineAccounts?.() ?? []) {
      const build = servedBuild(accounts?.get?.(accountId)?.lastBuild);
      if (!build || !hasShowdown(build)) continue;
      xmpp.notify(accountId, tournamentsCompleteMessage, {});
      sent += 1;
    }
    return sent;
  };
  // The next start or end, after at, of a window of an event any build lists (an in-game event not ended), as epoch ms,
  // or null.
  const nextEdge = (at) => {
    const edges = (store?.list?.() ?? []).filter((event) => showdownPlaylistOf(event) && !event.endedAt)
      .flatMap((event) => windowsOf(event).flatMap((window) => [window.startsAt, window.endsAt])).filter(Boolean).map(Date.parse).filter((time) => time > at);
    return edges.length ? Math.min(...edges) : null;
  };
  const schedule = () => {
    if (timer) clearTimer(timer);
    timer = null;
    const at = now().getTime();
    const edge = nextEdge(at);
    if (edge === null) return null;
    const delay = edge + edgeMarginMs - at;
    const crosses = delay <= maxTimerMs;
    timer = setTimer(() => {
      timer = null;
      if (crosses) notifyAll();
      schedule();
    }, Math.min(delay, maxTimerMs));
    timer?.unref?.();
    return edge;
  };
  return {
    // An event changed: every lobby asks again, and the next edge is worked out again.
    changed() {
      const sent = notifyAll();
      schedule();
      return sent;
    },
    schedule,
    notifyAll,
    stop() {
      if (timer) clearTimer(timer);
      timer = null;
    }
  };
}
