import express from "express";
import { isDedicatedServerToken } from "../../accounts/clients.js";
import { requireAuth } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";
import { stormDestructionPercent } from "../../events/stormdestruction.js";
import { matchIdIn, sessionIdIn, sourceOf } from "../../matchmaking/sessions.js";
import { botModeFor, botsInMode, matchBots, noBotsInCustomMatch } from "../../matchmaking/botmodes.js";
import { botLevel } from "../../stats/mmr.js";

// Core's: a CoreV2 Battle Royale gameserver's warmup (Core-Backend #122, the admin panel's Matchmaking settings).
//   POST /fortnite/api/game/v2/matchmakingservice/warmup
//   {phase: "Setup"|"Warmup"|"Aircraft"|..., accountIds: [the players connected], secondsLeft: <the warmup's>,
//    playlistId, playlistName, sessionId, sessionMatchId, allowBackfill, joinInProgress, playlistMaxPlayers}
//   -> {warmupSeconds, lateJoin, sessionId, open, maxPlayers, parties: [[accountId]], noFill: [accountId], bots,
//       botsMode: {id, enabled}, stormDestructionPercent[, takenBotNames]}
// allowBackfill (optional): the playlist's bAllowBackfill, with which the server takes players back once the bus has left
// (matchmaking/sessions.js busHasLeft).
// joinInProgress (optional): the match runs without a warmup and its playlist lets players join it all along (bSkipWarmup and
// bAllowJoinInProgress: Party Royale's), up to playlistMaxPlayers. It is then open whatever its phase and the panel's late joining,
// for no more than the server's own players, with nobody left in it too, and the server reports every 5 s.
// botNames (CoreV2 #446, optional): the names the server's player bots may take this match. The answer's takenBotNames
// is those a registered account has as its display name, compared without case as accounts are, so no bot plays under a
// player's name; it is there only when the report has botNames (a server from before it sends none and gets none), and
// costs a lookup per name (at most maxBotNames), not a list of every account.
// sessionId and sessionMatchId: the server's game session and its own id of the match, by which the match's later reports are told from
// another server's or the next match's (matchmaking/sessions.js sourceOf); without them the match is found by its players.
// The server asks from its world's start, every 30 seconds until its warmup begins, then every second until the bus
// leaves, and once more after. warmupSeconds (null: the game's own) is how long its warmup lasts: the game mode's
// WarmupCountdownDuration, which the game has from its config and no match option sets (1.9's OnGivenMatchAssignment
// 0x42D2B0 reads only match.option.warmupRequiredPlayerCount). With lateJoin on and the phase Warmup, the matchmaking
// service sends parties queuing for the match's bucket to it (open), up to maxPlayers, and parties lists the ones it
// sent, for the server to give each party one team. noFill is the match's players whose party doesn't fill (the party
// leader's player.option.fillTeam false): in a team of several squads (Teams of 20, CoreV2 #242) the server puts a late
// player who fills in a squad of players with room, and one who doesn't in a squad of their own. The match is found by
// its players (matchmaking/service.js). A Playground match (Core-Backend #299) is its party's alone: never open, lateJoin
// false, maxPlayers its party's size; its bots still follow the panel ("Fill players' teams with bots" fills the party's
// team unless the party plays without fill).
// bots (CoreV2 #233) is the player bots to add, {count, level, health, shield, quests, fights, teams, noFill}, when the
// admin panel's Force player AIs is on and its count is above 0, or its "Fill players' teams with bots" is on, else null.
// count is the bots on teams of their own (0 with Force player AIs off): the match's mode's own count when the panel
// sets one (Core-Backend #352, bots.modeCounts), else the shared one, the requested one as is: the gameserver applies
// the cap itself (bots = min(count, match capacity - connected players - bots on players' teams), re-checked before the
// bus leaves). In a mode whose "Fill the lobby with bots" is on (#352, bots.fillLobby), count is 100 with Force player AIs
// off or on: the gameserver's cap fills the places the match's players leave, to the playlist's most players, in whole
// teams, and takes bots out again as players join (matchmaking/botmodes.js botsForMode). teams: whether bots fill the empty places on players' teams in duos and squads; noFill: the match's
// players whose party doesn't fill (the party leader's player.option.fillTeam false), whose teams get none.
// A match of a tournament playlist (Core-Backend #282) plays with its running event's own bots when it has them: on with
// the event's count, or off (tournaments/store.js effectiveBots); the Matchmaking tab's otherwise, and for a report the
// service can't place in a match yet (no players connected: the gameserver brings no bots in before one is).
// A match with a custom matchmaking key plays without the Matchmaking tab's bots while its "No bots in custom matchmaking
// matches" (bots.noCustomMatchBots) is on, its default (#352): bots null, botsMode.enabled false; a tournament event's own
// bots stay, and a match without a key is unchanged.
// The Matchmaking tab's bots play only in the game modes it has them on in (Core-Backend #352, matchmaking/botmodes.js):
// in one that is off, bots is null. The match's mode is its playlist's: the matchmaking service's for a match it placed,
// else the one the gameserver reports (playlistId, the game mode's CurrentPlaylistId, or from 5.30 playlistName, its
// CurrentPlaylistName; a gameserver from before #352 sends neither), so a server is told before its first player is
// placed. botsMode is that mode ({id: the panel's mode id, enabled: whether its bots play there}), or null when the
// playlist isn't known yet; a gameserver from before #352 ignores it.
// stormDestructionPercent (PongooDev/CoreV2#395, events/stormdestruction.js) is the events config's share of matches
// (0 to 100) that get 5.40's Storm Destruction: the gameserver rolls each match against it once, while the build's
// Athena.bMegaStormEnabled (the hotfix's switch) is on, and turns the switch off for a match that doesn't get it.
// matchEndsIn (optional): the match is over and the server sends the players still connected (accountIds) to the lobby in so many seconds
// (EndGameKickPlayersDelay_IGMM), or restarts once they are gone. Said once, by a server whose next match's players may connect before
// it is ready: those who queue from the end screen can then be sent to its next session (matchmaking/service.js handOver).
//   -> {handsOver}
// resultsOnce: this backend counts a player's match once however often its report (recordresults, with its matchId) comes, so
// the server may send one again whose answer it didn't get.
// progressOnce: the same for a match's catches and challenge progress (BulkUpdateCollections and UpdateQuests, profiles/matchreports.js).
// Only the DedicatedServer client (CoreV2's requests) or a gameserver account hosting a session may ask.
const maxAccountIds = 200;

const maxBotNames = 256;

// EAthenaGamePhase after the warmup: the match takes nobody more.
const startedPhases = ["Aircraft", "SafeZones", "EndGame"];

// The reported bot names a registered account has as its display name (CoreV2 #446).
export function takenBotNames(accounts, names) {
  if (!Array.isArray(names)) return undefined;
  return [...new Set(names.filter((name) => typeof name === "string" && name.length > 0 && name.length <= 64).slice(0, maxBotNames))]
    .filter((name) => accounts?.findByName?.(name) !== undefined);
}

export function warmupRoutes({ tokens, sessions, settings, matchmaker, tournaments, accounts }) {
  const router = express.Router();

  router.post("/fortnite/api/game/v2/matchmakingservice/warmup", requireAuth(tokens), (req, res) => {
    if (!isDedicatedServerToken(req.session) && !sessions.hostedBy(req.session.accountId).length) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Only a gameserver reports its warmup");
    }
    const current = settings.get();
    const accountIds = [...new Set((Array.isArray(req.body?.accountIds) ? req.body.accountIds : [])
      .filter((id) => typeof id === "string" && id.length > 0 && id.length <= 64))].slice(0, maxAccountIds);
    const secondsLeft = Number(req.body?.secondsLeft);
    const lateJoin = current.lateJoin === true;
    const open = lateJoin && req.body?.phase === "Warmup" && Number.isFinite(secondsLeft) && secondsLeft > 0;
    const started = startedPhases.includes(req.body?.phase);
    const source = sourceOf(sessions, req);
    const matchEndsIn = Number(req.body?.matchEndsIn);
    if (req.body?.phase === "EndGame" && Number.isFinite(matchEndsIn)) {
      return res.json({ handsOver: Boolean(source?.session && matchmaker.matchEnded({ sessionId: source.session.id, accountIds, secondsLeft: Math.min(matchEndsIn, 3600) })) });
    }
    const room = Number(req.body?.playlistMaxPlayers);
    const joinInProgress = req.body?.joinInProgress === true && source?.session && Number.isInteger(room) && room > 0 ? room : null;
    const match = (accountIds.length || joinInProgress) && (!source || source.session) ? matchmaker.warmup({ accountIds, open, secondsLeft, started, joinInProgress,
      allowBackfill: typeof req.body?.allowBackfill === "boolean" ? req.body.allowBackfill : null, sessionId: source?.session?.id ?? null }) : null;
    if (accountIds.length && source?.session && sessionIdIn(req) && matchIdIn(req)) {
      const { id, hostBuild, maxPublicPlayers, maxPrivatePlayers, customKey } = source.session;
      sessions.noteMatch(matchIdIn(req), { sessionId: id, build: hostBuild, playlistName: match?.playlistName ?? null, customKey: match ? customKey ?? null : null,
        mmr: match ? matchmaker.matchMmrOf?.(null, id) ?? null : null, room: maxPublicPlayers + maxPrivatePlayers, started });
    }
    const assigned = match ? null : matchmaker.assignedTo?.(source?.session?.id) ?? null;
    const event = match?.playlistId !== null && match?.playlistId !== undefined ? tournaments?.botsFor?.(match.playlistId) ?? null : null;
    const reported = Number(req.body?.playlistId);
    // On the match's build (its bucket's changelist), else the request's: CoreV2's own requests name none ("Core V2"),
    // so a playlist that is several modes (Playground's 35) takes the one of them the panel has bots off in (#352).
    // By the match's playlist name where its bucket names one (7.00's Creative and Playground are both 35).
    const mode = botModeFor(current.bots, match?.playlistName ?? match?.playlistId ?? (Number.isInteger(reported) && reported > 0 ? reported
      : typeof req.body?.playlistName === "string" && req.body.playlistName.length <= 128 ? req.body.playlistName : null), match?.build ?? undefined);
    // The match's custom matchmaking key (#186, the session's), for "No bots in custom matchmaking matches" (#352).
    const session = match?.sessionId ? sessions.get(match.sessionId) : null;
    const customKey = session?.customKey ?? null;
    const bots = matchBots(current.bots, event, mode, customKey);
    const forced = bots?.forcePlayerAIs === true && bots.count > 0;
    const teams = bots?.fillPlayerTeams === true;
    res.json({
      // The tutorial's lessons start in its warmup and go on past it: the panel's longer warmup isn't for it (PongooDev/CoreV2#912).
      warmupSeconds: mode === "tutorial" ? null : current.warmupSeconds ?? null,
      // A Playground match (Core-Backend #299) is its party's alone: no late joining, so the gameserver's countdown
      // shortens once the party is in, as with late joining off.
      lateJoin: lateJoin && match?.partyOnly !== true,
      sessionId: match?.sessionId ?? null,
      open: match?.open ?? false,
      maxPlayers: match?.maxPlayers ?? null,
      parties: match?.parties ?? assigned?.parties ?? [],
      // The match's assigned squads, the server's squad 1 first: a player whose place was dropped before they joined gets it back.
      squads: match?.squads ?? assigned?.squads ?? [],
      noFill: match?.noFill ?? [],
      bots: forced || teams
        ? { count: forced ? bots.count : 0, level: botLevel(bots, (source?.session ?? session)?.hostBuild), health: bots.startingHealth, shield: bots.startingShield, quests: bots.eliminationsCountForQuests,
          fights: bots.botFightChance ?? 30, teams, noFill: match?.noFill ?? [] }
        : null,
      botsMode: mode === null ? null : { id: mode, enabled: event ? true : !noBotsInCustomMatch(current.bots, customKey) && botsInMode(current.bots, mode) },
      stormDestructionPercent: stormDestructionPercent(current.events),
      takenBotNames: takenBotNames(accounts, req.body?.botNames),
      resultsOnce: true,
      progressOnce: true
    });
  });

  return router;
}
