import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { currentBuild } from "../../builds/context.js";
import { notFound, sendError } from "../../errors.js";
import { log } from "../../log.js";
import { createDemand, mergeDemand } from "../../matchmaking/demand.js";
import { regionAllowsAddress, regionName, regionOf } from "../../matchmaking/regions.js";
import { managesSession, sessionJson, sessionSummary } from "../../matchmaking/sessions.js";
import { allowsHosting, defaultHostingIps, hostingHint, isLoopback, normalizeAddress, requestAddress } from "../../network.js";

// OnlineSubsystemMcp's session API, with the verbs the Cert build sends (FOnlineSessionMcp, Session-Plan §5): servers
// create (POST), update (PUT), heartbeat every 30 s, start, stop (POST), register and unregister players (POST /
// DELETE /players) and destroy (DELETE) their sessions; the client finds an empty server with matchMakingRequest
// (GAMEMODE_s FORTEMPTY), reads one session or a friend's (GET), joins and invites (POST) and fetches the
// connection's encryption key. Other verbs fall through to the unknown route log.
//
// A Core gameserver binds its game port 35 to 70 s before it registers its session (its first tick stalls for most of
// that, then it logs in, checks the hotfix and opens its beacon), and the launcher calls it ready at the bind, so a
// client that starts a mission while the servers are still starting finds no empty server. The tutorial's automatic matchmaking gives up after a few empty answers ("Matchmaking canceled", Retry then
// works: Core-Backend #11). So a search for an empty server that finds none waits for one to register or free up, up to
// emptyServerWaitMs, and is answered as soon as one does. The Cert client's HTTP requests time out after HttpTimeout
// (300 s by default, FHttpModule 0x185B670), well beyond that.
export const defaultEmptyServerWaitMs = 30_000;

// EMPTYONLY searches (the client's "Finding Empty Server") are the ones that send maxCurrentPlayers, as 0 (writer
// sub_380C0E0); a search for an existing session to join is answered at once.
const wantsEmptyServer = (search) => search?.maxCurrentPlayers === 0;

// Gameservers on other PCs (Core-Backend #125): only this PC and the admin panel's Trusted Hosting IPs register sessions,
// by requestAddress (the connection's own, or the one a proxy on this PC names), and another PC changes only the sessions it registered.
const hostingIps = (settings) => settings?.get?.().allowedHostingIps ?? defaultHostingIps;
function notHosting(res, req, what, logged = true) {
  if (logged) log("Matchmaking", `Refused to ${what} for ${requestAddress(req)}: ${hostingHint(requestAddress(req))}`);
  sendError(res, 403, "errors.com.epicgames.common.missing_permission",
    `This IP address can't ${what}: add it to the admin panel's Trusted Hosting IPs to host from it`);
}

// Each region's hosting IPs (Core-Backend #227): a session whose REGION_s is a region with IPs listed (admin panel,
// Matchmaking, Server Regions) is only registered, or moved to that region, from one of them.
const regionIps = (settings) => settings?.get?.().regionHostingIps ?? {};
const regionRefused = (settings, body, address) => {
  const region = body?.attributes?.REGION_s;
  return region !== undefined && !regionAllowsAddress(region, address, regionIps(settings)) ? regionOf(region) : null;
};
export function notRegionHost(res, address, region, what) {
  log("Matchmaking", `Refused to ${what} for ${normalizeAddress(address)} in ${region}: not one of ${region}'s hosting IPs (admin panel, Matchmaking, Server Regions)`);
  sendError(res, 403, "errors.com.epicgames.common.missing_permission",
    `This IP address can't host for ${region}: add it to ${region}'s hosting IPs in the admin panel's Server Regions to host from it`);
}

export function sessionRoutes({ tokens, sessions, matchmaker, network, settings, emptyServerWaitMs = defaultEmptyServerWaitMs, demand = createDemand() }) {
  const router = express.Router();
  const base = "/fortnite/api/matchmaking/session";
  const auth = requireAuth(tokens);
  const withSession = (handler) => (req, res) => {
    const session = sessions.get(req.params.sessionId);
    if (!session) return notFound(res, req.originalUrl);
    handler(session, req, res);
  };
  // The server's own calls: update, heartbeat, start, stop, players, end.
  const asHost = (handler) => withSession((session, req, res) => {
    if (!managesSession(session, req, hostingIps(settings))) return notHosting(res, req, `change session ${session.id}`);
    handler(session, req, res);
  });

  // The Cert server's create body has no serverAddress (only with -UseLocalIPs), so it is where the request came from.
  // A server on another PC is always where its request came from.
  router.post(base, auth, (req, res) => {
    const address = requestAddress(req);
    if (!allowsHosting(address, hostingIps(settings))) return notHosting(res, req, "register a game session");
    const refusedRegion = regionRefused(settings, req.body, address);
    if (refusedRegion) return notRegionHost(res, address, refusedRegion, "register a game session");
    const remoteHost = !isLoopback(address);
    const session = sessions.create(req.body, address, req.session.accountId, { remoteHost, build: currentBuild() });
    log("Matchmaking", `Session ${session.id} created by ${session.ownerName || session.ownerId || "a server"} at ${session.serverAddress}:${session.serverPort}` +
      (remoteHost ? ` (hosted on another PC, ${regionName(regionOf(session.attributes?.REGION_s))})` : ""));
    res.json(sessionJson(session, req, network));
  });

  router.post(`${base}/matchMakingRequest`, auth, (req, res) => {
    const answer = (found) => {
      // A region with no server is searched for in every region (sessions.regionFallback).
      const fallback = found.length > 0 && sessions.regionFallback(req.body);
      if (fallback) log("Matchmaking", `No server is registered for ${regionName(fallback.region)}: found ${found.length} in other regions`);
      res.json(found.map((session) => sessionJson(session, req, network)));
    };
    const found = sessions.search(req.body);
    if (found.length > 0 && wantsEmptyServer(req.body)) demand.found(currentBuild());
    if (found.length > 0 || !wantsEmptyServer(req.body)) return answer(found);
    // No empty server for the client's build: the launcher may move an idle one over (Core-Launcher #18).
    const searched = demand.searching(currentBuild());
    if (!(emptyServerWaitMs > 0)) {
      searched(false);
      return answer(found);
    }

    const started = Date.now();
    let waiting = true;
    const finish = (result) => {
      if (!waiting) return;
      waiting = false;
      clearTimeout(timer);
      stopWatching();
      searched(Boolean(result?.length));
      if (!result) return; // The client gave up (cancelled matchmaking or closed the connection).
      const waited = ((Date.now() - started) / 1000).toFixed(1);
      log("Matchmaking", result.length > 0
        ? `Found an empty server after ${waited} s of waiting for one`
        : `No empty server came up within ${waited} s`);
      answer(result);
    };
    // Run from another server's request and from a timer: a search that fails there ends as one that found nothing.
    const searchAgain = () => {
      try {
        return sessions.search(req.body);
      } catch (error) {
        log("Matchmaking", `A waiting search failed: ${error.message}`);
        return [];
      }
    };
    const stopWatching = sessions.watch(() => {
      const now = searchAgain();
      if (now.length > 0) finish(now);
    });
    const timer = setTimeout(() => finish(searchAgain()), emptyServerWaitMs);
    res.on("close", () => finish());
  });

  // The game's rejoin check (URejoinCheck, CoreV2 #510): the sessions the account may rejoin
  // (matchmaking/sessions.js rejoinable): one whose server stopped heartbeating or whose match ended isn't offered.
  // The console says so once a session and account (the lobby checks again on each return to it).
  const told = new Set();
  router.get(`${base}/findPlayer/:accountId`, auth, (req, res) => {
    const withheld = (session, reason) => {
      const key = `${req.params.accountId}|${session.id}|${session.ended}`;
      if (told.has(key)) return;
      if (told.size >= 1000) told.clear();
      told.add(key);
      log("Matchmaking", `Not offering ${req.params.accountId} a rejoin into session ${session.id}: ${reason}`);
    };
    res.json(sessions.rejoinable(req.params.accountId, withheld).map((session) => sessionJson(session, req, network)));
  });

  // UpdateInternetSession: PUT, or POST for a FULL update (the whole session; FOnlineSessionMcp's update task picks the
  // verb by its full flag, 8.40 0x662090 "Sending %sUpdateInternetSession"), which 8.40's servers send once the zone has
  // loaded (Core-Backend #429: its 404s in the backend log).
  const updateSession = asHost((session, req, res) => {
    // The session's server is where it was registered from (sourceAddress), whoever sends the update.
    const refused = regionRefused(settings, req.body, session.sourceAddress ?? requestAddress(req));
    if (refused) return notRegionHost(res, session.sourceAddress ?? requestAddress(req), refused, `move session ${session.id}`);
    res.json(sessionJson(sessions.update(session.id, req.body), req, network));
  });
  router.route(`${base}/:sessionId`)
    .get(auth, withSession((session, req, res) => res.json(sessionJson(session, req, network))))
    .put(auth, updateSession)
    .post(auth, updateSession)
    .delete(auth, asHost((session, req, res) => {
      sessions.remove(session.id);
      log("Matchmaking", `Session ${session.id} ended`);
      res.status(204).end();
    }));

  router.post(`${base}/:sessionId/heartbeat`, auth, asHost((session, req, res) => {
    sessions.heartbeat(session.id);
    res.status(204).end();
  }));

  for (const [action, started] of [["start", true], ["stop", false]]) {
    router.post(`${base}/:sessionId/${action}`, auth, asHost((session, req, res) => {
      sessions.setStarted(session.id, started);
      res.status(204).end();
    }));
  }

  // Both replies are parsed as a JSON object (RegisterPlayers sub_37F95E0, UnregisterPlayers sub_3807C30); RegisterPlayers
  // also needs publicPlayers and privatePlayers in it, or "Invalid response payload=" fails the task and the server
  // drops the player, and the server reads openPublicPlayers and openPrivatePlayers from it too ("Field
  // openPrivatePlayers was not found" otherwise). So both answer with the session's lists and open slots after the change.
  const playerLists = (session) => ({
    publicPlayers: [...session.publicPlayers], privatePlayers: [...session.privatePlayers],
    openPublicPlayers: session.openPublicPlayers, openPrivatePlayers: session.openPrivatePlayers
  });
  router.route(`${base}/:sessionId/players`)
    .post(auth, asHost((session, req, res) => res.json(playerLists(sessions.addPlayers(session.id, req.body)))))
    .delete(auth, asHost((session, req, res) => res.json(playerLists(sessions.removePlayers(session.id, req.body)))));

  for (const action of ["join", "invite"]) {
    router.post(`${base}/:sessionId/${action}`, auth, withSession((session, req, res) => res.status(204).end()));
  }

  // The client (for itself) and the server (for each joining player) fetch the same key. Whoever has one counts as on
  // the session (sessions.js sessionMembers), so nobody else asks for a player's. An id in capitals or with dashes is
  // the same account's. A refusal is logged once for an account and session, however often its game asks again.
  const keyRefusals = new WeakMap();
  router.get("/fortnite/api/game/v2/matchmaking/account/:accountId/session/:sessionId", auth, withSession((session, req, res) => {
    const plain = req.params.accountId.replaceAll("-", "").toLowerCase();
    const accountId = /^[0-9a-f]{32}$/.test(plain) ? plain : req.params.accountId;
    if (req.session.accountId !== accountId && !managesSession(session, req, hostingIps(settings))) {
      const refused = keyRefusals.get(session) ?? new Set();
      keyRefusals.set(session, refused);
      const first = !refused.has(req.session.accountId);
      refused.add(req.session.accountId);
      return notHosting(res, req, `fetch another player's key for session ${session.id} (build ${currentBuild() ?? "unknown"})`, first);
    }
    res.json({ accountId: req.params.accountId, sessionId: session.id, key: sessions.key(session.id, accountId) });
  }));

  // Core's: the launcher reads which servers are busy (owner = the server slot's account, players, game mode). A launcher
  // hosting on a Trusted Hosting IP may read it too.
  router.get("/core/api/sessions", (req, res) => {
    if (!allowsHosting(requestAddress(req), hostingIps(settings))) return notHosting(res, req, "list the game sessions");
    res.json(sessions.list().map(sessionSummary));
  });

  // Core's (Core-Launcher #18): the builds whose players wait for a server none of the running ones can take, [{ build:
  // its changelist, mode: "battleRoyale" or "saveTheWorld", players }], most wanted first. A launcher with an idle server moves it to the first of them it has
  // (Settings, Servers, "Switch idle servers"). Read by the same PCs as the session listing.
  router.get("/core/api/demand", (req, res) => {
    if (!allowsHosting(requestAddress(req), hostingIps(settings))) return notHosting(res, req, "list the builds waiting for a server");
    res.json(mergeDemand(matchmaker?.waitingBuilds?.() ?? [], demand.list()));
  });

  return router;
}
