import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { allowsBuild, buildName, buildNotAllowed } from "../../builds/allowed.js";
import { currentBuild } from "../../builds/context.js";
import { ownBuild, versionOf } from "../../builds/detect.js";
import { notFound, sendError } from "../../errors.js";
import { hasLtm, isHeldLtm, ltmEventLock, ltmModes, ltmOfBucketPlaylist, ltmOn, shuffleTakes } from "../../events/ltms.js";
import { log } from "../../log.js";
import { creativeEntitled, creativePartyHosts, earlyAccessMessage, settleCreativePlots } from "../../profiles/creative.js";
import { openSession } from "../../profiles/session.js";
import { notifyProfiles } from "../mcp/profile.js";
import { regionAllowsAddress, regionOf } from "../../matchmaking/regions.js";
import { customMatchOptionsOf, customMatchOptionsText, parseBucket, serverRegion } from "../../matchmaking/service.js";
import { managesSession } from "../../matchmaking/sessions.js";
import { defaultHostingIps, httpsProxied, requestAddress, viaHttpProxy } from "../../network.js";
import { arenaSeasonOf, arenaTicket } from "../../tournaments/arena.js";
import { showdownTicket, tournamentIdOf } from "../../tournaments/showdown.js";
import { notRegionHost } from "./sessions.js";
import { bucketForLinkCode, createLinkChoices, linkPlaylistFor, portalDirectPlaylist, playlistLinkOf } from "../links/playlistlinks.js";
import { isPortalPlaylist, normalizeMnemonic, queuePortalIsland, queuedPortalIsland } from "../links/islands.js";

// Battle Royale's matchmaking tickets (src/matchmaking/service.js): a player's (MatchmakingServiceClient::ObtainTicket
// 0x3AB6C40) and a gameserver's session's (MatchmakingServiceDedicatedServer ObtainTicket 0x3ABD0B0, sent through the
// MCP service with the server's token). Their serviceUrl is this backend, whose WebSocket upgrades with an
// Epic-Signed ticket are the matchmaking service's. Behind a TLS-terminating reverse proxy (X-Forwarded-Proto: https,
// Core #197) it is wss:// on the host the client used, which the proxy hands back to this backend's WebSocket. A request
// the game's -httpproxy carried names the host the game asked for (api.example.org in Core-Backend #261), which the
// WebSocket, outside the proxy, looks up itself ("Lws(Error): getaddrinfo failed", FailedToConnectToMMS): it is ws:// on
// the address and port the connection came in on (network.js directHost).
const customKeyLength = { min: 4, max: 16 };

// The builds whose parties are the party service's (services/party/parties.js): 8.30's ini is the first with
// bUsePartySystemV2. A party of an earlier build lives in XMPP rooms alone, so its ticket's own list is all there is.
const firstPartyServiceBuild = 5793395;
// A match's players: more than any build's party.
const maxTicketParty = 100;
// Whether a ticket is one of those builds': by its client's build, or by the build its bucket queues for (the bucket's
// first field, a changelist from 5.x on; before that a network checksum, which buildVersions doesn't name).
const usesPartyService = (build, bucketId) => Number(build) >= firstPartyServiceBuild
  || (versionOf(bucketId.split(":")[0]) !== null && Number(bucketId.split(":")[0]) >= firstPartyServiceBuild);

// The players of a ticket's partyPlayerIds, each once. Where the party service has the parties, only those in the
// asking player's own party there, and that player always: alone without a party.
export function ticketParty(named, { accountId, bucketId, build, parties }) {
  let ids = [...new Set(named)];
  if (ids.length && parties && usesPartyService(build, bucketId)) {
    const members = new Set(parties.of(accountId)?.members.map((member) => member.account_id));
    ids = ids.filter((id) => id === accountId || members.has(id));
    if (!ids.includes(accountId)) ids.unshift(accountId);
  }
  return ids.slice(0, maxTicketParty);
}

export function ticketRoutes({ tokens, accounts, sessions, matchmaker, settings, network, tournaments, tournamentEntries, arena, profiles, stomp, parties = null,
  linkChoices = createLinkChoices(), maintenance = null }) {
  const router = express.Router();
  const base = "/fortnite/api/game/v2/matchmakingservice/ticket";
  const serviceUrl = (req) => {
    const proxied = httpsProxied(req);
    if (proxied) return `wss://${proxied.host}`;
    if (viaHttpProxy(req) && network) return `ws://${network.directHost(req)}`;
    return `${req.socket.encrypted ? "wss" : "ws"}://${req.get("host")}`;
  };
  const list = (value) => String(value ?? "").split(",").filter(Boolean);
  // Which party's Creative ticket its leader asked for, so its other players may follow them in early access (#375).
  const creativeParties = creativePartyHosts();

  router.get(`${base}/player/:accountId`, requireAuth(tokens), (req, res) => {
    const { accountId } = req.params;
    if (req.session.accountId !== accountId) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", `Can't matchmake for ${accountId}`);
    }
    // The admin panel's allowed builds (Core-Backend #164), behind the version check and the login: a player still in
    // the game when their build stopped being allowed can't queue. A gameserver's session ticket (below) is exempt.
    const allowedBuilds = settings?.get?.().allowedBuilds ?? null;
    if (!allowsBuild(allowedBuilds, currentBuild())) {
      log("Matchmaking", `Refused ${accountId}'s ticket on Fortnite ${buildName(ownBuild(req))}: not an allowed build (admin panel, Settings)`);
      return buildNotAllowed(res, allowedBuilds, ownBuild(req));
    }
    // Maintenance (Core-Backend #620): a player the lightswitch hasn't signed out of the lobby yet.
    if (maintenance?.refusesMatch(accounts?.get?.(accountId), requestAddress(req))) {
      log("Matchmaking", `Refused ${accountId}'s ticket: maintenance is on (admin panel, Settings)`);
      return sendError(res, 400, "errors.com.epicgames.fortnite.matchmaking_disabled", "Matchmaking is disabled during maintenance");
    }
    // A ticket by link code (12.50's StartMatchmakingByLinkCode: the Party Royale bus; 12.30's Matchmaking Portal for a
    // published island) names NoPlaylist and the code in player.option.creative.islandCode; the code's playlist is the
    // match's (services/links/playlistlinks.js), and the code itself rides the ticket to AssignMatch.
    const islandCode = String(req.query["player.option.creative.islandCode"] ?? "");
    const settingsValue = settings?.get?.();
    const askedBucket = String(req.query.bucketId ?? "");
    const named = new Set(list(req.query.partyPlayerIds));
    const partyPlayerIds = ticketParty([...named], { accountId, bucketId: askedBucket, build: currentBuild(), parties });
    if ([...named].some((id) => !partyPlayerIds.includes(id))) {
      log("Matchmaking", `A ticket from Fortnite ${buildName(ownBuild(req))} names a party of ${named.size}, ${partyPlayerIds.length} counted: the rest aren't in the player's party here`);
    }
    // The bus's code for parties of up to four is the mode that fits the party just counted (Core-Backend #584).
    let linkPlaylist = null;
    if (playlistLinkOf(islandCode)) {
      const party = partyPlayerIds.length ? partyPlayerIds : [accountId];
      const build = Number(currentBuild()) || null;
      const customKey = String(req.query["player.option.customKey"] ?? "") || null;
      linkPlaylist = linkChoices.choose(islandCode, accountId, party, () => linkPlaylistFor(islandCode, { size: party.length, build, settingsValue,
        hasServer: (playlist) => matchmaker.hasServerFor({ bucketId: bucketForLinkCode(askedBucket, islandCode, playlist), accountId, partyPlayerIds: party, customKey, build }) }));
    }
    const bucketId = islandCode ? bucketForLinkCode(askedBucket, islandCode, linkPlaylist) : askedBucket;
    // A published island's portal ticket (not a playlist code). Before 12.60 the destination is queued for Map_16's
    // PlaylistCuratedContent (islands.js queuePortalIsland), so a server started after this ticket loads that island
    // directly (DirectMatch volume), not the hub. The admin's settings are left as they are. A server already running
    // read its hotfix at start and keeps the code it had.
    const portalCode = islandCode && !playlistLinkOf(islandCode) ? normalizeMnemonic(islandCode) : null;
    const portalDirect = Boolean(portalCode && isPortalPlaylist(parseBucket(bucketId).playlistName));
    if (portalDirect && bucketId.includes(portalDirectPlaylist) && queuedPortalIsland() !== portalCode) {
      queuePortalIsland(portalCode);
      log("Matchmaking", `Portal island ${portalCode} queued for ${portalDirectPlaylist} (PlaylistCuratedContent): a server started after this ticket reads it from its hotfix`);
    }
    const bucket = parseBucket(bucketId);
    const { playlistId } = bucket;
    // By the playlist's name where the bucket names one: 7.00's Creative and Playground share PlaylistId 35.
    const ltm = ltmOfBucketPlaylist(bucket);
    const mode = { 2: "solo", 10: "duo", 9: "squad" }[playlistId] ?? ltm?.id;
    const modes = ltmModes(currentBuild(), settingsValue);
    // The event queues' LTMs (Shooting Test #1, Sniper Shootout, ...) queue only while the build's lobby offers them
    // (events/ltms.js): off unless turned on, by hand or by their original dates. 50v50 stays on unless turned off.
    // 6.10's in-game tournaments (tournaments/showdown.js): a Showdown playlist is no lobby mode, so its ticket is taken
    // while a tournament event of it runs, for a full party. The client names the event with player.option.tournamentId
    // and player.option.windowId (UFortMatchmakingV2::StartMatchmaking, CL-4480234 0x10DDA70) when its Events tab has it
    // live; a refusal carries the code Epic's service gave, which the lobby has a text for ("Sorry, this tournament is
    // not currently active.", "You need to be in a full party for this tournament."). The match is an ordinary one of
    // the playlist: the event's points come from its results (services/fortnite/battleroyale.js). An invite-only event
    // (Core-Backend #383) takes the party only when each of its players is invited.
    // A live event with its own playlist (Core-Backend #436, events/eventplaylists.js): its playlist alone until the event
    // ends, the tournaments, the Arena and Creative too refused.
    const lock = ltmEventLock(currentBuild(), settingsValue);
    if (lock && ltm?.id !== lock.ltm) {
      log("Matchmaking", lock.blackHole ? `Refused ${accountId}'s ticket for bucket ${bucketId}: the black hole after The End offers no match ` +
        `(admin panel, Events, The End)` : `Refused ${accountId}'s ticket for bucket ${bucketId}: only ${lock.ltm} is offered until ` +
        `${new Date(lock.until).toISOString()} (admin panel, Matchmaking, Live events offer only their playlist)`);
      return sendError(res, 400, "errors.com.epicgames.fortnite.matchmaking_disabled", `Matchmaking for ${mode ?? playlistId} is currently disabled`);
    }
    let tournamentEvent = null;
    if (ltm?.tournament) {
      const { event, error } = showdownTicket({ playlistId, tournamentId: String(req.query["player.option.tournamentId"] ?? ""),
        windowId: String(req.query["player.option.windowId"] ?? ""), partySize: partyPlayerIds.length || 1, build: currentBuild(),
        accountIds: [accountId, ...partyPlayerIds] }, new Date(), tournaments);
      if (error) {
        log("Matchmaking", `Refused ${accountId}'s ticket for bucket ${bucketId}: ${error.message} (${error.code}; admin panel, Tournaments)`);
        return sendError(res, 400, error.code, error.message);
      }
      tournamentEvent = event;
      tournamentEntries?.ticketed(accountId, partyPlayerIds, playlistId,
        req.query["player.option.tournamentId"] ? tournamentIdOf(event) : null);
    }
    // Season 8's and 9's Arena (Core-Backend #420, #442, tournaments/arena.js): the client names the Arena event and the
    // division window its tournament manager picked; the window must be one the player holds in the build's season, the
    // party full. 🟡 One queue for every
    // division: Epic matched by Hype, widening the gap the longer a ticket waited until any player would do (the playlists'
    // PriorityRatingExpansion, RatingDelta -1 after 1200 s), and Core's player counts are always past that.
    let arenaDivision = null;
    if (ltm?.arena) {
      const ticketed = arenaTicket({ playlistId, tournamentId: String(req.query["player.option.tournamentId"] ?? ""),
        windowId: String(req.query["player.option.windowId"] ?? ""), partySize: partyPlayerIds.length || 1, build: currentBuild(),
        record: arena?.get?.(accountId, arenaSeasonOf(currentBuild())), settingsValue });
      if (ticketed.error) {
        log("Matchmaking", `Refused ${accountId}'s Arena ticket for bucket ${bucketId}: ${ticketed.error.message} (${ticketed.error.code})`);
        return sendError(res, 400, ticketed.error.code, ticketed.error.message);
      }
      arenaDivision = ticketed.rank;
    }
    // 6.21's Fortnitemares modes follow the Leaky Lake's state (Core-Backend #354, events/ltms.js untilButterfly), as the
    // lobby lists them, and 7.20's Ice Storm modes the island's state from its storm (fromIceStorm, Core-Backend #354).
    // 7.00's Creative is always on (#375): a matchmaking setting saved for it before changes nothing. An earlier season's
    // playlist the build's paks hold (#440), or any LTM of other builds (no build range gates a playlist, owner 2026-12-11),
    // is on only by its switch (events/ltms.js heldLtmOn).
    // 15.10's Snowdown Shuffle queues for one of its modes, whatever that mode's own switch says.
    const off = portalDirect || tournamentEvent || arenaDivision !== null || ltm?.alwaysOn || shuffleTakes(bucket.playlistName, currentBuild(), settingsValue) ? false
      : ltm && (!ltm.defaultOn || ltm.eventOnly || ltm.untilButterfly || ltm.fromIceStorm || isHeldLtm(ltm.id, currentBuild()) || !hasLtm(ltm.id, currentBuild()))
        ? !ltmOn(ltm.id, currentBuild(), settingsValue)
      : modes && modes[mode] === false;
    if (mode && off) {
      // The client shows this refusal (ObtainTicket's unexpected status, FailedToObtainTicket) as "Weird. We couldn't
      // connect to the match." (EMatchmakingErrorV2::FailedToContactGameServices, 5.30), so the console names it
      // (Core-Backend #313).
      log("Matchmaking", `Refused ${accountId}'s ticket for bucket ${bucketId}: ${ltm?.name ?? mode} is off ` +
        "(admin panel, Matchmaking, Battle Royale game modes; or outside its original dates while Original dates is on; " +
        "6.21's Fortnitemares modes: after the Butterfly; 7.20's Ice Storm modes: before the Ice Storm; 12.61's The Device and 14.60's The Devourer of Worlds: outside their show, Events page)");
      return sendError(res, 400, "errors.com.epicgames.fortnite.matchmaking_disabled", `Matchmaking for ${mode} is currently disabled`);
    }
    // 7.00's Creative (PongooDev/CoreV2#471, profiles/creative.js): Update v7.00's early access, Battle Pass owners only
    // until 13 December 2018 on Season 7's replay, then everyone. It goes by the party's leader (#375): Epic let players
    // without the Battle Pass play on an owner's server, and a party's match is its leader's. Each of a party's players asks
    // for their own ticket, the leader's first (their client starts matchmaking; the others follow), so a player who may
    // not play is let in as a guest when their party's leader, who may, has just asked for this party's ticket
    // (profiles/creative.js creativePartyHosts). No response of Epic's for a refusal is known, and 7.00's client shows any
    // refused ticket as "Weird. We couldn't connect to the match." (it has texts only for its tournament, ban and custom
    // key codes), so the backend console says who was refused, why and how to get in (Core-Backend #375). A player who
    // may play gets their islands here at the latest, before their server asks; a guest gets none, as on Epic's.
    if (ltm?.id === "creative" && profiles) {
      const session = openSession(profiles, accountId);
      const entitled = creativeEntitled(session);
      const host = creativeParties.ticket(accountId, partyPlayerIds.length ? partyPlayerIds : [accountId], entitled);
      const name = (id) => accounts?.get?.(id)?.displayName ?? id;
      if (!entitled && !host) {
        const message = earlyAccessMessage();
        log("Matchmaking", `Refused ${name(accountId)}'s Creative ticket: ${message}`);
        return sendError(res, 400, "errors.com.epicgames.fortnite.matchmaking_disabled", message);
      }
      if (!entitled) {
        log("Matchmaking", `${name(accountId)} plays Creative in early access as a guest of their party's leader ${name(host)}, who has the Season 7 Battle Pass`);
      } else if (settleCreativePlots(session)) {
        session.commit();
        notifyProfiles({ stomp }, session);
      }
    }
    // player.option.fillTeam: the party leader's client sends "false" for Squads with Squad Fill on No Fill
    // (FFortPartyRepState::bSquadFill) and "true" otherwise (1.7.2 0x2E68050, 1.8 0x2EACF10); the other members' tickets
    // leave it out. From 4.4 it sends only "true", for Fill, and nothing for No Fill (matchmaking/service.js
    // fillTeamTrueOnlyBuild, CoreV2 #377).
    const fill = req.query["player.option.fillTeam"];
    // player.option.customKey: the lobby's custom matchmaking key (Core-Backend #186, matchmaking/service.js), sent only
    // when it isn't empty. Epic's ticket service refused a key outside 4 to 16 characters with invalid_custom_match_key,
    // which the lobby shows as "Custom matchmaking key must be between 4 and 16 characters long." (2.4 0x20DFD40).
    const customKey = String(req.query["player.option.customKey"] ?? "");
    if (customKey && (customKey.length < customKeyLength.min || customKey.length > customKeyLength.max)) {
      return sendError(res, 400, "errors.com.epicgames.fortnite.invalid_custom_match_key",
        `Custom matchmaking key must be between ${customKeyLength.min} and ${customKeyLength.max} characters long.`);
    }
    const party = partyPlayerIds.length ? partyPlayerIds : [accountId];
    const { ticket, response } = matchmaker.playerTicket({
      accountId,
      partyPlayerIds: party,
      bucketId,
      platform: String(req.query["player.platform"] ?? ""),
      fillTeam: fill === "true" ? true : fill === "false" ? false : null,
      customKey: customKey || null,
      // Whether the party may open a key: one of its players has the admin panel's Custom Matchmaking permission.
      customKeyHost: Boolean(customKey) && party.some((id) => accounts?.get(id)?.customMatchmaking === true),
      // player.option.custom_match_option.*: the party leader's Playground custom options (6.01, matchmaking/service.js),
      // which its match's server gets with AssignMatch.
      customMatchOptions: customMatchOptionsOf(req.query),
      // The link code queued by, for AssignMatch (matchmaking/service.js); null for an ordinary ticket.
      islandCode: islandCode || null,
      // The client's build (its User-Agent's changelist): 1.7.2 to 2.4.2's show the match start countdown (#160).
      build: Number(currentBuild()) || null,
      serviceUrl: serviceUrl(req)
    });
    const fills = ticket.fillTeam === null ? "" : ticket.fillTeam ? ", fill" : ", no fill";
    const keyed = ticket.customKey ? `, custom key ${ticket.customKey}${ticket.customKeyHost ? "" : " (not allowed to open it)"}` : "";
    const optioned = ticket.customMatchOptions ? `, custom options ${customMatchOptionsText(ticket.customMatchOptions)}` : "";
    const evented = tournamentEvent ? `, tournament event ${tournamentEvent.name} (${tournamentIdOf(tournamentEvent)})`
      : arenaDivision !== null ? `, Arena division ${arenaDivision + 1}` : "";
    log("Matchmaking", `Ticket for ${accountId}, party of ${ticket.partyPlayerIds.length}${fills}, bucket ${ticket.bucketId}${keyed}${optioned}${evented}`);
    res.json(response);
  });

  // ?bucketIds=<netcl>:0:<region>:*,<netcl>:0:<region>:*:*:*&minPlayers=1&maxPlayers=<the session's MaxPlayers>
  router.get(`${base}/session/:sessionId`, requireAuth(tokens), (req, res) => {
    const session = sessions.get(req.params.sessionId);
    if (!session) return notFound(res, req.originalUrl);
    // Only the PC hosting it: this one, or the Trusted Hosting IP that registered it (Core-Backend #125).
    if (!managesSession(session, req, settings?.get?.().allowedHostingIps ?? defaultHostingIps)) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", `Session ${session.id} isn't hosted from this IP address`);
    }
    // The server asks through the MCP service with its client credentials token (no account), or its own account's.
    if (req.session.accountId && session.hostAccountId && session.hostAccountId !== req.session.accountId) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", `Session ${session.id} isn't this server's`);
    }
    // Its region's hosting IPs (Core-Backend #227): a server registers for its region (-McpRegion) from one of them only.
    const bucketIds = list(req.query.bucketIds);
    const region = serverRegion(bucketIds);
    const address = session.sourceAddress ?? requestAddress(req);
    if (region !== null && !regionAllowsAddress(region, address, settings?.get?.().regionHostingIps ?? {})) {
      return notRegionHost(res, address, regionOf(region), `register session ${session.id} for matchmaking`);
    }
    const maxPlayers = Number(req.query.maxPlayers);
    const { response } = matchmaker.sessionTicket({
      sessionId: session.id,
      accountId: req.session.accountId,
      bucketIds,
      // The playlists it won't take (AFortGameMode's PlaylistsToExclude, "*:*:*:<playlist>:**").
      excludedBucketIds: list(req.query.excludedBucketIds),
      // 12.00 on: "true" for a server whose match is in its warmup, "false" for a free one.
      backfill: req.query.backfill === "true",
      maxPlayers: Number.isInteger(maxPlayers) && maxPlayers > 0 ? maxPlayers : session.maxPublicPlayers,
      // The server's build (its User-Agent's changelist), which decides AssignMatch's bucket format.
      build: currentBuild() ?? null,
      serviceUrl: serviceUrl(req)
    });
    res.json(response);
  });

  return router;
}
