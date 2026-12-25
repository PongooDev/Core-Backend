import express from "express";
import { dedicatedServerClient, isDedicatedServerToken } from "../../accounts/clients.js";
import { requireAuth } from "../../accounts/auth.js";
import { isServerAccountName } from "../../accounts/password.js";
import { sendError } from "../../errors.js";
import { playlistNameOfId } from "../../events/ltms.js";
import { athenaSeason } from "../../gamedata/athena.js";
import { collectionStats, isCollectionStat } from "../../profiles/collections.js";
import { profileSeason, seasonNumber } from "../../profiles/seasons.js";
import { isTimeStat, windowEnd, windows } from "../../stats/store.js";
import { allowsHosting, defaultHostingIps, requestAddress } from "../../network.js";
import { inSlices } from "../../slices.js";

// The playlists Battle Royale's stats screen shows (Balance/DataTables/LeaderboardStats: "<stat>_pc_m0_p<n>"): solo,
// duo and squad. The client's platform is always pc.
const playlists = [2, 10, 9];

// Battle Royale's stats screen (1.7.2: bAthenaStatsFrontendEnabled) asks for a player's lifetime stats (window alltime,
// the screen's only one: 1.7.2 0x2D6C28D, 1.8 0x2DDF4B9 into QueryPlayerStats 0x772F20, the same GET and the same
// LeaderboardStats rows; a daily, weekly or monthly window has what those days added), a list of {name,
// value, window, ownerType}: br_placetop1 (Wins), br_placetop<n>, br_kills, br_matchesplayed, br_minutesplayed
// ("Time Played") and br_score (the lobby leaderboards' Score tab, LeaderboardAndStatUIData GameplayStat.BR.Score), each
// "_pc_m0_p<playlist>", from what Core recorded
// (src/stats/store.js; a stat it hasn't is absent, 0). The screen's "Last Updated" is GameplayStat.BR.LastModified
// (br_lastmodified_*, Unix seconds; "Never" when missing): when the playlist was last recorded. A playlist never played
// has none, so the screen says "Never", as Epic's stats service had nothing to send for it (#52's "now" dates from before
// Core recorded any stats). A window other than alltime keeps no time of its own: its playlists take the career's.
//
// The names carry the platform played on: pc, ps4 or xb1 (4.1's Balance/DataTables/LeaderboardStats has the 24 of each), and
// a client reads its own: PS4 4.1 asks its boards for br_score_ps4_m0_p9. Core records matches without the platform
// (🟡), so every platform is answered the same stats under its own names.
const statPlatformOf = (req) => (/ PS4\//.test(req.get("user-agent") ?? "") ? "ps4" : "pc");

export function statsRoutes({ tokens, stats, accounts, settings, profiles, privacy }) {
  const router = express.Router();
  // Whether an account is on the public boards: not one whose player turned them off in the game's settings
  // (optOutOfPublicLeaderboards, services/fortnite/privacy.js). A group board asked for by its accounts (the player's friends)
  // still ranks them: 🟡 only the setting's name says which boards it is about.
  const isPublic = (accountId) => !privacy.optedOutOfLeaderboards(accountId);

  router.get("/fortnite/api/stats/accountId/:accountId/bulk/window/:window", requireAuth(tokens), (req, res) => {
    const { window } = req.params;
    const recorded = windows.includes(window) ? stats.windowed(req.params.accountId, window) : {};
    const career = window === "alltime" ? recorded : stats.windowed(req.params.accountId, "alltime");
    const platform = statPlatformOf(req);
    const entry = (playlist, name, value) => ({ name: `br_${name}_${platform}_m0_p${playlist}`, value, window, ownerType: 1 });

    const ids = [...new Set([...playlists, ...Object.keys(recorded).map(Number)])];
    res.json(ids.flatMap((playlist) => {
      const { secondsplayed, lastmodified, ...counts } = recorded[playlist] ?? {};
      const last = recorded[playlist] ? lastmodified ?? career[playlist]?.lastmodified : undefined;
      return [
        ...Object.entries(counts).map(([name, value]) => entry(playlist, name, value)),
        ...(secondsplayed === undefined ? [] : [entry(playlist, "minutesplayed", Math.floor(secondsplayed / 60))]),
        ...(last === undefined ? [] : [entry(playlist, "lastmodified", last)])
      ];
    }));
  });

  // The leaderboards rank the season of the build asking (Core-Backend #151): 1.11's Season 2 its own matches, from
  // nothing, and 1.8 to 1.10's Season 1 theirs (src/stats/store.js), as each season's level is its own
  // (profiles/seasons.js). The stats screen's are the career's.
  // A playlist's players in the season on this backend: the accounts with a match recorded in it, on the public boards.
  // Every account's stats are read for it and the boards below, in slices (slices.js).
  const playedIn = async (playlistId, season) => (await inSlices(accounts.list(),
    ({ id }) => (stats.played(id, playlistId, season) && isPublic(id) ? id : null))).filter(Boolean);

  // 1.8's Battle Royale lobby asks for the player's leaderboard cohort, the accounts its group leaderboards rank them
  // among ({accountId, cohortAccounts, expiresAt, playlist}, read by 1.8 sub_74DAD0, 1.11 0x76F3B1 with expiresAt at
  // +0x68; playlist "pc_m0_p<id>"). Epic's were about 100 players like them; Core's (🟡) are the player and up to 99
  // others who played the playlist here this season, the most matches first. The client keeps a cohort until it
  // expires, and the leaderboard screen's "Leaderboards reset in" counts down to then (🟡: Core's cohort of an hour
  // showed "49 Minutes", Core-Backend #151), so it expires when the weekly window starts again, as the week it ranks.
  router.get("/fortnite/api/game/v2/leaderboards/cohort/:accountId", requireAuth(tokens), async (req, res) => {
    const { accountId } = req.params;
    const playlist = String(req.query.playlist ?? "");
    const playlistId = /_p(\d+)$/.exec(playlist)?.[1];
    const season = seasonNumber();
    const others = playlistId ? (await playedIn(playlistId, season)).filter((id) => id !== accountId) : [];
    const matches = new Map(await inSlices(others, (id) => [id, stats.stat(id, playlistId, "matchesplayed", "alltime", new Date(), season)]));
    others.sort((a, b) => matches.get(b) - matches.get(a));
    const expiresAt = windowEnd("weekly").toISOString();
    res.json({ accountId, cohortAccounts: [accountId, ...others.slice(0, 99)], expiresAt, playlist });
  });

  // 1.8's leaderboards (FortMcpUtils 0x771040, POST /api/leaderboards/type/`typeId/stat/`leaderboardName/window/
  // `windowId?ownertype=1). A group board's body is the accounts to rank, a JSON array of ids (the cohort; the friends
  // filter's list 🟡); a global one pages with &pageNumber=&itemsPerPage=. The answer (sub_74E120) is {statName,
  // statWindow, entries: [{accountId, value, rank}]}, from what Core recorded (src/stats/store.js) in the window: a
  // stat named as on the stats screen, br_<stat>_pc_m0_p<playlist>. A group ranks every account asked for that exists,
  // 0 when it has nothing (asked for none, the player's cohort); a global board ranks those with more than 0. Each
  // entry's rank is its place on the board, 1, 2, 3 down the list (🟡: Epic's boards were sorted lists; a rank shared by
  // equal values put a board of 0s all at rank 1, Core-Backend #151), equal values in account order.
  const leaderboard = async (req, res) => {
    const { type, stat: statName, window } = req.params;
    const [, stat, playlistId] = /^br_([a-z0-9]+)_(?:pc|ps4|xb1)_m0_p(\d+)$/.exec(statName) ?? [];
    if (!windows.includes(window)) return res.json({ statName, statWindow: window, entries: [] });
    const season = seasonNumber();
    const asked = Array.isArray(req.body) ? req.body : Array.isArray(req.body?.accountIds) ? req.body.accountIds : [];
    const group = asked.length ? asked : [req.session.accountId, ...(playlistId ? await playedIn(playlistId, season) : [])];
    const ids = type === "group"
      ? [...new Set(group.filter((id) => typeof id === "string" && accounts.get(id)))]
      : accounts.list().map(({ id }) => id);
    const now = new Date();
    let entries = stat ? await inSlices(ids, (accountId) => ({ accountId, value: stats.stat(accountId, playlistId, stat, window, now, season) })) : [];
    if (type !== "group") {
      const ranked = await inSlices(entries, ({ accountId, value }) => value > 0 && isPublic(accountId));
      entries = entries.filter((_, index) => ranked[index]);
    }
    entries.sort((a, b) => b.value - a.value || a.accountId.localeCompare(b.accountId));
    entries.forEach((entry, index) => { entry.rank = index + 1; });
    if (type !== "group") {
      const page = Math.max(0, Number.parseInt(req.query.pageNumber, 10) || 0);
      const size = Math.min(Math.max(1, Number.parseInt(req.query.itemsPerPage, 10) || 50), 1000);
      entries = entries.slice(page * size, (page + 1) * size);
    }
    res.json({ statName, statWindow: window, entries });
  };
  router.post("/fortnite/api/leaderboards/type/:type/stat/:stat/window/:window", requireAuth(tokens), leaderboard);
  router.get("/fortnite/api/leaderboards/type/:type/stat/:stat/window/:window", requireAuth(tokens), leaderboard);

  // 7.40 (CL-5046157) and 8.00 (CL-5203069) ask for stats v2 as well as the pre-v2 screen above: the live backend's
  // unknown-route logs have GET /fortnite/api/statsv2/account/<id> and POST /fortnite/api/statsv2/query with
  // {owners, stats: ["br_score_keyboardmouse_m0_playlist_defaultsolo"]}. Epic's StatsProxy UserStats answer is
  // {startTime, endTime, stats: {<stat>: <value>}, accountId} (the example in FortniteEndpointsDocumentation's
  // StatsProxyService/Stats/UserStats.md, whose names have the input type and the playlist's name instead of pc/p<id>),
  // and the query answers one such object per owner. Core records each playlist's career stats (src/stats/store.js) by
  // PlaylistId, each named here by its playlist's PlaylistName, lowercased (playlist_defaultsolo; an LTM's the requesting
  // build's, events/ltms.js playlistNameOfId); a playlist Core has no name for, or an input type it has no record of, is
  // left out, which the client reads as 0 like the pre-v2 screen's absent stat. The clients ask for the all-time window (0 and
  // 9223372036854775807); Core's store keeps days, not arbitrary ranges, so a custom window is answered with the career.
  // 8.20's stats screen (UAthenaStatsScreenBase, Core-Backend #415) keys each stat "GameplayStat." + its name with "_"
  // made "." (0xBA6C60), its Solo, Duo and Squad tabs sum their playlists' (SoloPlaylistNames...: 0x31D3500), and its
  // LTM tab every stat of the kind whose name has none of LTM_ExclusionPlaylistNames (0x31D53C0), so an LTM's matches
  // reach that tab only under their own playlist's name.
  const allTimeEnd = 9223372036854775807;
  // 12.60 (CL-13315662) asks the same three routes of Epic's stats proxy service itself: its DefaultEngine.ini's
  // [OnlineSubsystemMcp.OnlineStatsMcp] gains BasePath="statsproxy" (Prod Domain statsproxy-public-service-live.ol.
  // epicgames.com; QuerySingleUserStatsUrl /api/statsv2/account/`AccountId, QueryMultipleUserStatsUrl /api/statsv2/query,
  // QueryLeaderboardUrl /api/statsv2/leaderboards/`LeaderboardName), so its requests are /statsproxy/api/statsv2/...
  // (the owner's 12.60 lobby: "Sorry the resource /statsproxy/api/statsv2/query could not be found"). Both are answered.
  const statsV2Route = (route) => [`/fortnite/api/statsv2${route}`, `/statsproxy/api/statsv2${route}`];

  // 11.20's Battle Pass screen's friend leaderboard (Core-Backend #488): its FQueryBookLeaderboardTask asks stats v2
  // for s<season>_social_bp_level of each friend ("Querying StatsV2 CohortLeaderboards ... on leaderboard
  // s11_social_bp_level"), Epic's stat of the account's Battle Pass tier in that season. FOnlineStatsMcp's query
  // serializer (11.20 CL-10297577 0x641790) puts owners and stats in the body, and QueryStats (0x62ABE0) refuses an
  // empty stats list ("No stats specified"), so the names asked for are the stat names. The answer's stats were empty
  // for every friend, and the screen showed only the player. The tier is the athena profile's book_level, the stat the
  // client's own Battle Pass shows (profiles/seasons.js); a profile in another season keeps the season's record in
  // coreSeasons (book_level beside the season's level and xp), and an account with no profile has no tier there, as
  // Epic's stat was absent for it (the client then shows no row).
  // The stat is the tier times 100 plus the percent into the next tier, not the tier: the screen's row
  // (UFortBattlePassScreen's leaderboard, 11.20 sub_FFFF80094CB03310) draws (int)(value * 0.01) as the level and the
  // rest as the progress bar, as the player's own row draws book_level and book_xp / GetXpToNextLevel(book) (the
  // BookXpCurve row; 0.5 when the row has none). A bare tier, 27, drew level 0 (Core-Backend #488).
  const socialBookLevel = /^s(\d+)_social_bp_level$/;
  function socialBookLevelValue(record, season) {
    // A whole tier from 1 (profiles/seasons.js): a stored 0 or a string from an old profile still answers a tier.
    const stored = Math.trunc(Number(record.book_level));
    const tier = Number.isFinite(stored) ? Math.max(stored, 1) : 1;
    // The curve is the requesting build's season's; another season's tier is answered without its progress.
    const curve = athenaSeason();
    const row = curve?.seasonNumber === season ? curve.bookLevels?.find((entry) => entry.level === tier) : undefined;
    const xp = Number(record.book_xp);
    const percent = row?.xpToNextLevel > 0 && xp > 0 ? Math.min(99, Math.floor((100 * xp) / row.xpToNextLevel)) : 0;
    return tier * 100 + percent;
  }

  // The recorded career stats in v2 names, and the ones the gameservers uploaded, limited to the names asked for when
  // requested is given.
  function statsV2(accountId, requested = null) {
    const recorded = stats.playlists(accountId);
    const answer = {};
    const added = new Set();
    for (const [statName, value] of Object.entries(stats.ingested(accountId))) {
      if (!requested || requested.includes(statName)) answer[statName] = value;
    }
    for (const [playlistId, counts] of Object.entries(recorded)) {
      const playlistName = playlistNameOfId(playlistId);
      if (!playlistName) continue;
      for (const [name, value] of Object.entries(counts)) {
        const statName = `br_${name === "secondsplayed" ? "minutesplayed" : name}_keyboardmouse_m0_${playlistName}`;
        if (requested && !requested.includes(statName)) continue;
        const shown = name === "secondsplayed" ? Math.floor(value / 60) : value;
        // A playlist can have matches under its id and under its name (events/ltms.js sharedIdLtmOf): both count.
        answer[statName] = !added.has(statName) ? shown : name === "lastmodified" ? Math.max(answer[statName], shown) : answer[statName] + shown;
        added.add(statName);
      }
    }
    const socialNames = requested?.filter((name) => socialBookLevel.test(name)) ?? [];
    // read, not load: answering another player's tier must not add this build's starting items to the profile.
    const athena = socialNames.length ? profiles.read(accountId, "athena") : null;
    if (athena) {
      for (const statName of socialNames) {
        const season = Number(socialBookLevel.exec(statName)[1]);
        const record = profileSeason(athena) === season ? athena.stats.attributes : athena.coreSeasons?.[season];
        if (record) answer[statName] = socialBookLevelValue(record, season);
      }
    }
    const fishNames = requested?.filter(isCollectionStat) ?? [];
    if (fishNames.length) Object.assign(answer, collectionStats(profiles.read(accountId, "collections"), fishNames));
    return answer;
  }

  function timeOf(value, fallback) {
    const time = Number(value);
    return Number.isFinite(time) ? time : fallback;
  }

  router.get(statsV2Route("/account/:accountId"), requireAuth(tokens), (req, res) => {
    if (!accounts.get(req.params.accountId)) {
      return sendError(res, 404, "errors.com.epicgames.account.account_not_found", `Sorry, we couldn't find an account for ${req.params.accountId}`);
    }
    res.json({
      startTime: timeOf(req.query.startTime, 0),
      endTime: timeOf(req.query.endTime, allTimeEnd),
      stats: statsV2(req.params.accountId),
      accountId: req.params.accountId
    });
  });

  router.post(statsV2Route("/query"), requireAuth(tokens), (req, res) => {
    const owners = Array.isArray(req.body?.owners) ? req.body.owners.filter((id) => typeof id === "string") : [];
    const requested = Array.isArray(req.body?.stats) ? req.body.stats.filter((name) => typeof name === "string") : null;
    const startTime = timeOf(req.body?.startDate ?? req.body?.startTime, 0);
    const endTime = timeOf(req.body?.endDate ?? req.body?.endTime, allTimeEnd);
    res.json(owners.map((accountId) => ({
      startTime,
      endTime,
      stats: accounts.get(accountId) ? statsV2(accountId, requested) : {},
      accountId
    })));
  });

  // 8.00's leaderboard Global Wins tab (Core-Backend #402) asks GET /fortnite/api/statsv2/leaderboards/<stat>
  // (br_placetop1_keyboardmouse_m0_playlist_defaultsolo/duo/squad). Epic's answer (FortniteEndpointsDocumentation
  // StatsProxyService/Stats/Leaderboard.md) is {entries: [{account, value}], maxSize: 1000}, the best first. Core's is
  // the accounts with more than 0 of the stat in their career, the same values the query above answers. A course time
  // (The Combine's crucible_time*, 10.40+: its global leaderboard, crucible_timeoverall_<input>_m0_playlist_crucible_solo)
  // ranks the fastest first.
  router.get(statsV2Route("/leaderboards/:leaderboardName"), requireAuth(tokens), async (req, res) => {
    const { leaderboardName } = req.params;
    const maxSize = 1000;
    const order = isTimeStat(leaderboardName) ? -1 : 1;
    const ranked = await inSlices(accounts.list(), ({ id }) => {
      const value = statsV2(id, [leaderboardName])[leaderboardName] ?? 0;
      return value > 0 && isPublic(id) ? { account: id, value } : null;
    });
    const entries = ranked.filter(Boolean)
      .sort((a, b) => order * (b.value - a.value) || a.account.localeCompare(b.account))
      .slice(0, maxSize);
    res.json({ entries, maxSize });
  });

  // Epic's stats ingestion service (FOnlineStatsIngestionServiceMcp; 9.21 UpdateStats 0x5393F0, IOnlineStats'
  // UpdateStats 0x53A480), host statsingestion-public-service-live.ol.epicgames.com with no service path (CoreV2 #723's
  // server log). 9.20 to 9.30's gameservers upload (with the credential below): AFortAthenaMutator_Mash::
  // ReportLocalPlayerStats (0x11BECF0) each Horde Rush player's score as PlayerStatsNames[0]
  // (mash_bestscore_gamepad_m0_playlist_mash_squads, MashMutator's default), and AFortAthenaMutator_Crucible::
  // ReportCrucibleStatsRaw (0x11BE2E0) a Blueprint's TMap<FString, int64>. The body (0x5393F0) is
  // {timestamp, appId, stats: [{ownerId, stats: {<stat>: number}}]}, POSTed to /api/stats/<appId> ("fortnite"); the
  // answer's body is never read (0x53A750 logs only the result), so 🟡 Core answers 204. Stats v2 above then answers
  // the uploaded stats by name. From 10.40 The Combine's server uploads each improved course time the same way
  // (AFortAthenaMutator_Crucible::UploadStats, 11.00 CL-9562734 0x14324F0, after TriggerCourseFinish) for the account
  // RegisterParticipant (0x1426E70) recorded, which also reads the times back through statsv2/query for the course's
  // best times.
  // The upload goes out with the server's "Client" credential, not "DedicatedServer": 9.30 0x640240 looks up the
  // literal "Client" (initializer 0xE3170) in the service's permissions and 0x65A5C0 queues the request on that
  // client's token (CoreV2 #730's host log, Core-Backend #450: 403 missing_permission). Epic's servers had their own
  // client there; a Core server's is the game's, so 🟡 its client_credentials token counts only when the upload comes
  // from this PC or a Trusted Hosting IP, the addresses allowed to take the DedicatedServer token or log in as
  // CoreServer{n}. A player's own token is still refused.
  const isGameserver = (req) => isDedicatedServerToken(req.session)
    || (!req.session.accountId && allowsHosting(requestAddress(req), settings?.get?.().allowedHostingIps ?? defaultHostingIps))
    || isServerAccountName(accounts.get(req.session.accountId)?.displayName);
  const requireGameserver = (req, res, next) => isGameserver(req) ? next() : sendError(res, 403, "errors.com.epicgames.common.missing_permission",
    `stats ingestion needs a gameserver's client_credentials token (DedicatedServer client ${dedicatedServerClient.id}, or the game client from a Trusted Hosting IP)`);

  router.post("/api/stats/:appId", requireAuth(tokens), requireGameserver, (req, res) => {
    const uploads = Array.isArray(req.body?.stats) ? req.body.stats : [];
    for (const upload of uploads) {
      const ownerId = upload?.ownerId;
      if (typeof ownerId !== "string" || !accounts.get(ownerId) || !upload.stats || typeof upload.stats !== "object") continue;
      const numbers = Object.fromEntries(Object.entries(upload.stats).filter(([, value]) => typeof value === "number" && Number.isFinite(value)));
      if (Object.keys(numbers).length) stats.ingest(ownerId, numbers);
    }
    res.status(204).end();
  });

  return router;
}
