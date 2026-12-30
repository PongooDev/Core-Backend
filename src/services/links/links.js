import fs from "node:fs";
import path from "node:path";
import express from "express";
import { requireAuth, requireDedicatedServer } from "../../accounts/auth.js";
import { isDedicatedServerToken } from "../../accounts/clients.js";
import { sendError } from "../../errors.js";
import { log } from "../../log.js";
import { descriptionTagsOf, plotItem } from "../../profiles/creative.js";
import { enabledCreators } from "../../store/creators.js";
import { readIslandSave } from "../dss/dss.js";
import { isLoopback } from "../../network.js";
import { newsImageOrigin, newsImageUrl } from "../content/images.js";
import { islandLinkType, linkJson, maxTagline, maxTitle, normalizeMnemonic, youtubeVideoIdOf } from "./islands.js";
import { createLinkChoices, linkPlaylistFor, playlistLinkJson, playlistLinkOf } from "./playlistlinks.js";
import { currentBuild } from "../../builds/context.js";

// The links service (OnlineSubsystemMcp.OnlineLinksServiceMcp: ServiceName "links", Namespace fn, Prod's
// links-public-service-live.ol.epicgames.com; 7.00's DefaultEngine.ini), new in 7.00 (CL-4629139) for Creative: its exe
// names /api/`namespace/mnemonic/`mnemonic (QueryLinkByMnemonicUrl, an island code), /api/`namespace/author/`accountid
// (QueryLinksByAccountUrl, a player's published islands; CreateLinkUrl, publishing one, a POST) and
// /api/`namespace/author/`accountid/mnemonic/`mnemonic (UpdateLinkUrl, a PUT: "UpdateLink Mnemonic=%s Type=%s"), each
// under the service's /links (LogOnlineLinks: "Querying links AccountId=%s"; 7.10 CL-4667333's defaults, 0x481C60).
// 6.31's exe names none of them.
//
// From 7.10 (PongooDev/CoreV2#488) the links are published islands (services/links/islands.js): a code answers its link,
// an author their active links, and CreateLink publishes an island, which only an enabled Support-A-Creator creator may
// (Epic's errors.com.epicgames.links.creator_name_required, which 7.10's CreateLink answer turns into "no_creator_name",
// 0x4A0390). 7.10's client never creates a link itself: its publish is the server's RPC (PublishMyCurrentCreativePlot),
// whose stripped half Core's gameserver restores, sending CreateLink for the player with the DedicatedServer client.
// The body is Epic's link (linkType, metadata title/tagline/locale/islandType); 🟡 Core's server adds metadata
// _sourcePath, the player's island file on the DSS (islands/personal/<owner>/<plot>.island), whose last save becomes the
// published copy here, as the game's own publish uploaded the island to its public path.

// Who may publish (PongooDev/Core-Backend#482): an enabled creator with an account, their creator code the link's
// creatorName; or an account the admin panel lets publish (settings creativePublishAccounts: 🟡 Core's whitelist, as the
// client's UFortRuntimeOptions::PublishingEnabledForWhitelistedAccounts names Epic's), whose links name its display name.
// {accountId, code (null for the whitelist), source "creator" or "admin"}, or null.
export function publisherOf(accountId, settingsValue) {
  const creator = enabledCreators(settingsValue).find((entry) => entry.accountId === accountId);
  if (creator) return { accountId, code: creator.code, source: "creator" };
  const id = String(accountId ?? "").toLowerCase();
  return (settingsValue?.creativePublishAccounts ?? []).includes(id) ? { accountId, code: null, source: "admin" } : null;
}

const sourcePattern = /^islands\/personal\/([0-9a-f]{32})\/([A-Za-z0-9-]{1,64})\.island$/i;

export function linksRoutes({ tokens, settings, profiles, islandLinks, dataDir, accounts, network, parties = null, linkChoices = createLinkChoices() }) {
  const router = express.Router();
  // A link's picture as the requester downloads it (islands.js linkImageOf, PongooDev/CoreV2#1087): another site's as it
  // is, an admin upload under the address the requester reached this backend on (as the news pictures are). A game server
  // on this PC asks at a loopback address, and its link's ImageUrl goes on to its players (FCreativeLoadedLinkData,
  // replicated to the rift): with remote access on they get the admin's publicAddress instead, as the portal's links do.
  const imageOriginOf = (req) => {
    const origin = newsImageOrigin(req);
    const net = network?.settings?.() ?? {};
    const host = String(req?.headers?.host ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
    if (!isDedicatedServerToken(req.session) || !net.remoteAccess || !net.publicAddress || !(isLoopback(host) || host === "localhost")) return origin;
    const port = network?.listening?.port || req.socket?.localPort;
    return `${req.protocol === "https" ? "https" : "http"}://${net.publicAddress}${port ? `:${port}` : ""}`;
  };
  const imageUrlFor = (req) => {
    const origin = imageOriginOf(req);
    return (value) => newsImageUrl(value, origin);
  };
  const settingsValue = () => settings?.get?.();
  // The name a publisher's links carry: their creator code, else their display name.
  const creatorNameOf = (publisher) => publisher?.code ?? accounts?.get?.(publisher?.accountId)?.displayName ?? null;
  const noLink = (res, mnemonic) => sendError(res, 404, "errors.com.epicgames.links.no_active_version", `Sorry, the link ${mnemonic} could not be found`, [String(mnemonic)]);
  // The link with its author's Support-A-Creator code as it is now, "" for an author without one (the admin lets them publish).
  // The builds read metadata's supportCode whenever it is there, and only a link without it falls back to creatorName
  // (10.40 0xFFFF8008963EBF10, 12.00 0xFFFF80089345CFC0): a display name shown as a code nobody can support.
  const islandLinkJson = (link, version, imageUrl) =>
    linkJson({ ...link, supportCode: enabledCreators(settingsValue()).find((entry) => entry.accountId === link.accountId)?.code ?? "" }, version, imageUrl);
  const activeLink = (mnemonic) => {
    const link = islandLinks?.get(mnemonic);
    return link && link.active !== false && fs.existsSync(islandLinks.fileOf(link)) ? link : null;
  };
  const self = (req, res, accountId) => {
    if (req.session.accountId === accountId || isDedicatedServerToken(req.session)) return true;
    sendError(res, 403, "errors.com.epicgames.common.missing_permission", `This token can't act for ${accountId}`);
    return false;
  };

  router.get("/links/api/:namespace/mnemonic/:mnemonic", requireAuth(tokens), (req, res) => {
    const link = activeLink(req.params.mnemonic);
    // The game's own playlist codes (12.50's Party Royale bus, playlistlinks.js). A player's client asks with the player's
    // token (14.00 UFortLinkDataManager::QueryLinkDataByCode 0xFFFF80099B7436A0 passes an empty user, for which the MCP
    // request 0xFFFF80099A1164E0 takes the first signed-in one), once in each queue and with no cache, for the title of its
    // matchmaking panel: the mode its ticket was given, else the one its party would be.
    const player = link || isDedicatedServerToken(req.session) ? null : req.session.accountId;
    const playlist = player ? linkChoices.of(req.params.mnemonic, player) ?? linkPlaylistFor(req.params.mnemonic,
      { size: parties?.of(player)?.members.length ?? 1, build: Number(currentBuild()) || null, settingsValue: settingsValue() }) : null;
    const playlistLink = link ? null : playlistLinkOf(req.params.mnemonic, playlist);
    if (playlistLink) return res.json(playlistLinkJson(playlistLink, Number(currentBuild()) || null));
    if (!link) return noLink(res, req.params.mnemonic);
    res.json(islandLinkJson(link, islandLinks.servedVersion(link, req.query.v), imageUrlFor(req)));
  });

  router.get("/links/api/:namespace/author/:accountId", requireAuth(tokens), (req, res) => {
    res.json((islandLinks?.byAuthor(req.params.accountId) ?? []).filter((link) => activeLink(link.mnemonic)).map((link) => islandLinkJson(link, islandLinks.servedVersion(link), imageUrlFor(req))));
  });

  // CreateLink: the server's publish of the player's island.
  router.post("/links/api/:namespace/author/:accountId", requireAuth(tokens), (req, res) => {
    const { accountId } = req.params;
    if (!self(req, res, accountId)) return;
    const publisher = publisherOf(accountId, settingsValue());
    if (!publisher || !creatorNameOf(publisher)) {
      return sendError(res, 403, "errors.com.epicgames.links.creator_name_required", "Publishing an island needs a Support-A-Creator code or the admin's leave to publish");
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const metadata = body.metadata && typeof body.metadata === "object" ? body.metadata : {};
    if ((body.linkType ?? islandLinkType) !== islandLinkType) {
      return sendError(res, 400, "errors.com.epicgames.links.invalid_link_type", `Only ${islandLinkType} links can be made`);
    }
    const source = sourcePattern.exec(String(metadata._sourcePath ?? ""));
    const owner = source?.[1]?.toLowerCase();
    const plot = owner === accountId && profiles?.exists?.(owner, "creative") ? plotItem(profiles.load(owner, "creative"), source[2]) : null;
    if (!plot) return sendError(res, 400, "errors.com.epicgames.links.invalid_source", "The island to publish isn't one of the author's");
    const contents = readIslandSave(dataDir, { owner, plotItemId: source[2] });
    if (!contents) return sendError(res, 404, "errors.com.epicgames.links.island_not_saved", "The island has no save to publish yet");
    const title = String(metadata.title ?? "").trim();
    if (title.length < 3 || title.length > maxTitle) {
      return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", `An island's title is 3 to ${maxTitle} characters`);
    }
    // The publish menu's video (FCreativePublishOptions::UserYoutubeVideoId, which Core's server sends as
    // youtube_video_id), else the one the island's description holds (SetCreativePlotMetadata's youtube_video_id).
    const youtubeVideoId = youtubeVideoIdOf(metadata.youtube_video_id) || youtubeVideoIdOf(plot.attributes?.youtube_video_id);
    const givenTags = descriptionTagsOf(body.descriptionTags);
    const link = islandLinks.publish({
      accountId, creatorName: creatorNameOf(publisher), plotItemId: source[2], islandType: String(metadata.islandType || plot.templateId),
      title, tagline: String(metadata.tagline ?? "").slice(0, maxTagline), locale: String(metadata.locale ?? ""), youtubeVideoId,
      // The publish sends no introduction: the plot has the one its owner wrote.
      introduction: metadata.introduction ?? plot.attributes?.introduction,
      // The publish menu's tags (FCreativePublishOptions::DescriptionTags), else the plot's own.
      descriptionTags: givenTags.length ? givenTags : descriptionTagsOf(plot.attributes?.descriptionTags), contents
    });
    res.json(islandLinkJson(link, link.version, imageUrlFor(req)));
  });

  // UpdateLink: the author's (or the server's) new title or tagline for a published island.
  router.put("/links/api/:namespace/author/:accountId/mnemonic/:mnemonic", requireAuth(tokens), (req, res) => {
    const { accountId } = req.params;
    if (!self(req, res, accountId)) return;
    const link = islandLinks?.get(req.params.mnemonic);
    if (!link || link.accountId !== accountId) return noLink(res, req.params.mnemonic);
    const metadata = req.body?.metadata && typeof req.body.metadata === "object" ? req.body.metadata : {};
    const youtubeVideoId = typeof metadata.youtube_video_id === "string" ? metadata.youtube_video_id : undefined;
    res.json(islandLinkJson(islandLinks.update(link.mnemonic, { title: metadata.title, tagline: metadata.tagline, youtubeVideoId }), undefined, imageUrlFor(req)));
  });
  router.all("/links/api/:namespace/author/:accountId/mnemonic/:mnemonic", requireAuth(tokens), (req, res) => {
    sendError(res, 405, "errors.com.epicgames.common.method_not_allowed", `${req.method} isn't a links service operation`);
  });

  // 🟡 Core's own: whether the account may publish, which the gameserver asks as the player's MCP profiles are set up
  // (AFortPlayerControllerAthena::bIsAllowedToPublish; the server code that set it is stripped). The island menu shows
  // Publish for it with UFortRuntimeOptions' PublishingEnabledForWhitelistedAccounts (the hotfix, islands.js): 7.10's
  // row at 0x308BA3B; 10.40's (CL-9380822) and 11.00's (CL-9603448) UFortCreativePublishOptions::NativeConstruct
  // (0xFFFF8008964562A0, 0x7FF6FC1F62E0) pick Switcher_IslandPublish's Publish box for both, otherwise, with the
  // CreativePublishOptions.bShowCreativeFAQWhenPublishDisabled cvar's default 1, the HowToPublish box (its "Click For More
  // Info" button opens Epic's Creative FAQ). allowed: an enabled creator with an account, or an account the admin panel
  // lets publish (publisherOf); creatorName: the name their links carry.
  router.get("/core/api/creative/publishing/:accountId", requireAuth(tokens), (req, res) => {
    if (!self(req, res, req.params.accountId)) return;
    const publisher = publisherOf(req.params.accountId, settingsValue());
    const creatorName = publisher ? creatorNameOf(publisher) : null;
    res.json({ accountId: req.params.accountId, allowed: Boolean(creatorName), creatorName, source: creatorName ? publisher.source : null });
  });

  // 🟡 Core's own: the featured codes in rift order (the hotfix's CuratedLinkCodes), which Core's gameserver asks for as
  // it starts. A 7.10 server reads the array as the hub's island spaces begin play (UFortLevelSaveComponent's BeginPlay,
  // 0xF5E610), which on Core's servers is before their hotfix arrives (a headless 7.10 Creative server: the featured
  // spaces' "Attempting to load playset plot for restricted plot" a second before it asked for
  // DefaultRuntimeOptions.ini), so the gameserver sets the array itself (PongooDev/CoreV2#488).
  router.get("/core/api/creative/featured", requireAuth(tokens), (req, res) => {
    res.json({ codes: islandLinks?.activeFeatured?.() ?? [] });
  });

  // 7.10's (CL-4667333) island favorites, the featured rift's island code screen's (UFortCreativeIslandLinkScreen: "Get
  // Favorites failed: %s"). Its shipped DefaultGame.ini adds FortMcpUtils' IslandFavoritesUrl="/api/game/v2/creative/favorites"
  // (7.00's has none), on the fortnite service; its exe (IDA 13338) sends:
  // - GET <url>/<accountId>?limit=<n> (0x11CC010, "%s/%s?limit=%d"), read as an object (0x11A98D0: "Error listing island
  //   favorites: %s" otherwise) of {results: [{linkData: the link's object, sortDate}], hasMore} (the serializers 0x11DC6E0,
  //   0x11DC9B0);
  // - PUT <url>/<accountId>/<mnemonic> (0x11AFD90, "%s/%s/%s"), a code made a favorite.
  // A favorite is a published island's code (#488), kept per account, newest first; one that is no longer published drops
  // out of the list. Only the account itself, or a game server, asks.
  const favorites = "/fortnite/api/game/v2/creative/favorites/:accountId";
  const favoritesFile = (accountId) => path.join(dataDir, "accounts", accountId, "creative", "favorites.json");
  const readFavorites = (accountId) => {
    try {
      const list = JSON.parse(fs.readFileSync(favoritesFile(accountId), "utf8"));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  const writeFavorites = (accountId, list) => {
    fs.mkdirSync(path.dirname(favoritesFile(accountId)), { recursive: true });
    fs.writeFileSync(favoritesFile(accountId), JSON.stringify(list.slice(0, 100)));
  };
  const accountIdPattern = /^[0-9a-f]{32}$/i;
  router.get(favorites, requireAuth(tokens), (req, res) => {
    if (!self(req, res, req.params.accountId) || !accountIdPattern.test(req.params.accountId)) return res.headersSent || res.json({ results: [], hasMore: false });
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 100));
    // The week's suggested island leads the list (#488: Epic's code screen featured an island; 7.10's screen lists only
    // what this answer holds, so the suggestion comes as its first entry), then the player's own favorites.
    const week = islandLinks?.suggested?.();
    const entries = readFavorites(req.params.accountId);
    if (week?.suggested) entries.unshift({ mnemonic: week.suggested, sortDate: week.periodStart });
    const seen = new Set();
    const results = entries.filter((entry) => !seen.has(entry.mnemonic) && seen.add(entry.mnemonic))
      .map((entry) => ({ link: activeLink(entry.mnemonic), sortDate: entry.sortDate }))
      .filter((entry) => entry.link).map((entry) => ({ linkData: islandLinkJson(entry.link, islandLinks.servedVersion(entry.link), imageUrlFor(req)), sortDate: entry.sortDate }));
    res.json({ results: results.slice(0, limit), hasMore: results.length > limit });
  });
  router.put(`${favorites}/:mnemonic`, requireAuth(tokens), (req, res) => {
    if (!self(req, res, req.params.accountId)) return;
    const link = activeLink(req.params.mnemonic);
    if (!link || !accountIdPattern.test(req.params.accountId)) return noLink(res, req.params.mnemonic);
    const list = readFavorites(req.params.accountId).filter((entry) => entry.mnemonic !== link.mnemonic);
    writeFavorites(req.params.accountId, [{ mnemonic: link.mnemonic, sortDate: new Date().toISOString() }, ...list]);
    log("Creative", `${req.params.accountId} favorited the island ${link.mnemonic}`);
    res.status(204).end();
  });
  router.delete(`${favorites}/:mnemonic`, requireAuth(tokens), (req, res) => {
    if (!self(req, res, req.params.accountId)) return;
    const code = normalizeMnemonic(req.params.mnemonic);
    if (accountIdPattern.test(req.params.accountId)) {
      writeFavorites(req.params.accountId, readFavorites(req.params.accountId).filter((entry) => entry.mnemonic !== code));
    }
    res.status(204).end();
  });
  // 8.20's (CL-5625478) island history, the island code screen's "recent" list (UFortCreativeIslandLinkScreen: "Island
  // History List"), on FortMcpUtils' island url, the favorites' (IDA 13337):
  // - GET <url>/history/<accountId>?limit=<n> (0x144CB90, the favorites' request with "history"), read as the favorites
  //   are: {results: [{linkData, sortDate}], hasMore} (0x14597E0);
  // - DELETE <url>/history/<accountId>/<mnemonic> (0x1457770: "Error removing island history '%s': %s").
  // Nothing in 8.20's client or server adds to it: Epic's service learned the play server side, and the build keeps
  // only that call's "history" and "%s/%s/%s/%s" strings, unreferenced. 🟡 So Core's gameserver reports it
  // (POST /core/api/creative/history/<accountId>/<mnemonic>, DedicatedServer client only) as a player arrives on a
  // published island (PongooDev/Core-Backend#414). Kept per account next to the favorites: newest first, one entry per
  // code, at most 100; a code no longer published drops out of the answer.
  const history = "/fortnite/api/game/v2/creative/history/:accountId";
  const historyFile = (accountId) => path.join(dataDir, "accounts", accountId, "creative", "history.json");
  const readHistory = (accountId) => {
    try {
      const list = JSON.parse(fs.readFileSync(historyFile(accountId), "utf8"));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  const writeHistory = (accountId, list) => {
    fs.mkdirSync(path.dirname(historyFile(accountId)), { recursive: true });
    fs.writeFileSync(historyFile(accountId), JSON.stringify(list.slice(0, 100)));
  };
  router.get(history, requireAuth(tokens), (req, res) => {
    if (!self(req, res, req.params.accountId) || !accountIdPattern.test(req.params.accountId)) return res.headersSent || res.json({ results: [], hasMore: false });
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 100));
    const results = readHistory(req.params.accountId)
      .map((entry) => ({ link: activeLink(entry.mnemonic), sortDate: entry.sortDate }))
      .filter((entry) => entry.link).map((entry) => ({ linkData: islandLinkJson(entry.link, islandLinks.servedVersion(entry.link), imageUrlFor(req)), sortDate: entry.sortDate }));
    res.json({ results: results.slice(0, limit), hasMore: results.length > limit });
  });
  router.delete(`${history}/:mnemonic`, requireAuth(tokens), (req, res) => {
    if (!self(req, res, req.params.accountId)) return;
    const code = normalizeMnemonic(req.params.mnemonic);
    if (accountIdPattern.test(req.params.accountId)) {
      writeHistory(req.params.accountId, readHistory(req.params.accountId).filter((entry) => entry.mnemonic !== code));
    }
    res.status(204).end();
  });
  router.post("/core/api/creative/history/:accountId/:mnemonic", requireAuth(tokens), requireDedicatedServer, (req, res) => {
    const link = activeLink(req.params.mnemonic);
    if (!link || !accountIdPattern.test(req.params.accountId)) return noLink(res, req.params.mnemonic);
    const list = readHistory(req.params.accountId).filter((entry) => entry.mnemonic !== link.mnemonic);
    writeHistory(req.params.accountId, [{ mnemonic: link.mnemonic, sortDate: new Date().toISOString() }, ...list]);
    log("Creative", `${req.params.accountId} played the island ${link.mnemonic}`);
    res.status(204).end();
  });
  return router;
}
