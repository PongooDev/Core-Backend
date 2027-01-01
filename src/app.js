import express from "express";
import compression from "compression";
import { createAccountStore } from "./accounts/store.js";
import { createBanStore } from "./accounts/bans.js";
import { createPrivacyStore } from "./accounts/privacy.js";
import { createExchangeCodeStore } from "./accounts/exchange-codes.js";
import { createResetTokenStore } from "./accounts/reset-tokens.js";
import { createAlwaysAllowed } from "./accounts/always.js";
import { createOnlinePlayers } from "./accounts/online.js";
import { createSettingsStore } from "./settings/store.js";
import { createReportStore } from "./reports/store.js";
import { configureItemShop, configureSeasonStarts } from "./store/itemshop.js";
import { requestBuild } from "./builds/context.js";
import { createClientBuilds } from "./builds/detect.js";
import { configureEvents, holdEvents, releaseHeldEvents, seasonalEvents } from "./events/events.js";
import { configureLtms, takesDefaultsPlace } from "./events/ltms.js";
import { configureChallenges } from "./profiles/challenges.js";
import { affiliateRoutes, configureCreators, isEnabledCreator } from "./store/creators.js";
import { configureGifting } from "./store/gifting.js";
import { configureApolloIntro } from "./events/apollointro.js";
import { configureZeroCrisis } from "./events/zerocrisis.js";
import { configureCreativeEarlyAccess, plotItem } from "./profiles/creative.js";
import { battleRoyalePlot, configureUnreleasedIslands } from "./gamedata/creativeplots.js";
import { configureCreativeWeapons, configureHiddenCreativeItems, configureOwnCreativeItems } from "./events/creativeinventory.js";
import { configureSuperchargedXp } from "./profiles/athena.js";
import { configureCrewMonth } from "./store/crewsets.js";
import { configureExtraPacks } from "./store/currency.js";
import { createCreatorPayoutStore } from "./store/creatorpayouts.js";
import { configureBattlePass } from "./battlepass/season1.js";
import { createFriendStore } from "./friends/store.js";
import { createFriendCodeStore } from "./friendcodes/store.js";
import { configureCommunityVotes, createCommunityVoteStore } from "./store/communityvotes.js";
import { createPurchaseCodeStore } from "./store/purchasecodes.js";
import { createCheckouts } from "./store/checkouts.js";
import { createReceiptStore } from "./store/receipts.js";
import { createTournamentEntries } from "./tournaments/entries.js";
import { botsOn, createTournamentStore } from "./tournaments/store.js";
import { createArenaStore } from "./tournaments/arena.js";
import { configureArena } from "./tournaments/eventsservice.js";
import { botModeFor, matchBots } from "./matchmaking/botmodes.js";
import { botSkillValue } from "./stats/mmr.js";
import { configureShowdown, createShowdownRefresh, customShowdownImages } from "./tournaments/showdown.js";
import { createPayoutSettler } from "./tournaments/payouts.js";
import { eventRoutes } from "./services/fortnite/events.js";
import { eventsServiceRoutes } from "./services/events/events.js";
import { networkAdminRoutes } from "./admin/network.js";
import { adminRoutes } from "./admin/routes.js";
import { createTokenStore } from "./accounts/tokens.js";
import { createBotAccounts } from "./accounts/bots.js";
import { createProfileLocks } from "./profiles/locks.js";
import { createMailbox } from "./profiles/mailbox.js";
import { createPrimaryMissions } from "./profiles/missions.js";
import { createHeldScores } from "./profiles/scores.js";
import { ownsSaveTheWorld } from "./profiles/founders.js";
import { createProfileStore } from "./profiles/store.js";
import { requestLog, unknownRoute } from "./log.js";
import { createMatchmaker, parseBucket } from "./matchmaking/service.js";
import { createSessionStore } from "./matchmaking/sessions.js";
import { createStatsStore, isMainPlaylist } from "./stats/store.js";
import { createClientHosts, createNetwork, requestAddress } from "./network.js";
import { createConsoles } from "./accounts/platforms.js";
import { forwardImageRequests, forwardVideoRequests, originForm } from "./proxy.js";
import { epicVideoHosts, isImageHost } from "./services/content/imagehosts.js";
import { creativeVideoShow } from "./services/content/creativevideos.js";
import { partyRoyaleShow, partyRoyaleVideoFile } from "./services/content/partyroyale.js";
import { radioMusicShow } from "./services/content/radiostations.js";
import { ipDataRoutes } from "./services/ipdata/region.js";
import { oauthRoutes } from "./services/account/oauth.js";
import { publicAccountRoutes } from "./services/account/public.js";
import { portalRoutes } from "./services/portal/routes.js";
import { contentRoutes } from "./services/content/pages.js";
import { staticAssetsRoutes } from "./services/content/staticassets.js";
import { coreIslandRoutes, islandImportPath } from "./services/core/islands.js";
import { corePresenceRoutes } from "./services/core/presence.js";
import { coreStatusRoutes } from "./services/core/status.js";
import { coreTlsRoutes } from "./services/core/tls.js";
import { datarouterRoutes } from "./services/datarouter/data.js";
import { eulaRoutes } from "./services/eulatracking/agreements.js";
import { contentControlsRoutes } from "./services/contentcontrols/users.js";
import { socialBanRoutes } from "./services/socialban/bans.js";
import { accessRoutes } from "./services/fortnite/access.js";
import { assetDirectoryRoutes } from "./services/assets/directory.js";
import { distributionPointRoutes } from "./services/launcher/distributionpoints.js";
import { chatRoutes, chatWelcome, generalChatRooms } from "./services/fortnite/chat.js";
import { linksRoutes } from "./services/links/links.js";
import { createLinkChoices } from "./services/links/playlistlinks.js";
import { createIslandLinkStore } from "./services/links/islands.js";
import { creativeAdminRoutes } from "./admin/creative.js";
import { backupAdminRoutes, importPath as backupImportPath } from "./admin/backup.js";
import { createBackupService } from "./backup/service.js";
import { dssRoutes } from "./services/dss/dss.js";
import { battleRoyaleRoutes, recordResultsPath } from "./services/fortnite/battleroyale.js";
import { toxicityRoutes } from "./services/toxicity/filter.js";
import { feedbackRoutes } from "./services/fortnite/feedback.js";
import { statsRoutes } from "./services/fortnite/stats.js";
import { structureLimitRoutes } from "./services/fortnite/structurelimit.js";
import { cheatRoutes } from "./services/fortnite/cheats.js";
import { cloudStorageRoutes, userCloudStorageRoutes } from "./services/fortnite/cloudstorage.js";
import { friendCodeRoutes } from "./services/fortnite/friendcodes.js";
import { purchaseRoutes } from "./services/fortnite/purchase.js";
import { receiptRoutes } from "./services/fortnite/receipts.js";
import { storefrontRoutes } from "./services/fortnite/storefront.js";
import { twitchRoutes } from "./services/fortnite/twitch.js";
import { privacyRoutes } from "./services/fortnite/privacy.js";
import { versionRoutes } from "./services/fortnite/version.js";
import { calendarRoutes } from "./services/fortnite/calendar.js";
import { unvaultingRoutes } from "./services/fortnite/unvaulting.js";
import { createUnvaultingStore } from "./events/unvaulting.js";
import { waitForGameData } from "./gamedata/prepare.js";
import { waitingRoomRoutes } from "./services/fortnite/waitingroom.js";
import { worldRoutes } from "./services/fortnite/world.js";
import { friendsRoutes } from "./services/friends/lists.js";
import { userSearchRoutes } from "./services/usersearch/search.js";
import { createTransferRequests } from "./profiletransfer/requests.js";
import { isProfileUpload, profileTransferRoutes } from "./services/core/profiletransfer.js";
import { profileTransferAdminRoutes } from "./admin/profiletransfer.js";
import { createPartyStore, partyRoutes } from "./services/party/parties.js";
import { createLoginQueue } from "./services/fortnite/loginqueue.js";
import { createMaintenance } from "./services/lightswitch/maintenance.js";
import { lightswitchRoutes } from "./services/lightswitch/status.js";
import { channelsRoutes } from "./services/channels/settings.js";
import { sessionRoutes } from "./services/matchmaking/sessions.js";
import { ticketRoutes } from "./services/matchmaking/ticket.js";
import { warmupRoutes } from "./services/matchmaking/warmup.js";
import { profileRoutes } from "./services/mcp/profile.js";
import { replayRoutes } from "./services/replay/replays.js";
import { createStompService } from "./stomp/service.js";
import { createXmppService } from "./xmpp/service.js";
import { createLocalTls } from "./tls/service.js";
import { createAdminAuthStore } from "./admin/auth.js";
import { parseAdminHosts } from "./admin/local.js";
import { coreVivoxRoutes } from "./services/core/vivox.js";
import { coreBotRoutes } from "./services/core/bots.js";
import { inventoryRoutes } from "./services/inventory/inventory.js";
import { playerInventoryRoutes } from "./services/inventory/player.js";
import { voiceRoutes } from "./services/fortnite/voice.js";
import { createVivoxService } from "./vivox/service.js";
import { vivoxWebRoutes } from "./vivox/web.js";

// What the HTTP routes and the XMPP service share.
export function createContext(config) {
  const tokens = createTokenStore(config.dataDir);
  const accounts = createAccountStore(config.dataDir);
  // IP and hardware bans (Core-Backend #390); account bans stay on the accounts.
  const bans = createBanStore(config.dataDir);
  const settings = createSettingsStore(config.dataDir);
  const adminAuth = createAdminAuthStore(config.dataDir);
  configureItemShop(() => settings.get().itemShop);
  configureCommunityVotes({ mode: () => settings.get().communityVote, outfits: () => settings.get().communityVoteOutfits, store: createCommunityVoteStore(config.dataDir) });
  configureEvents(() => settings.get().events);
  configureLtms(() => settings.get());
  configureChallenges(() => settings.get());
  configureCreators(() => settings.get());
  configureGifting(() => settings.get());
  configureApolloIntro(() => settings.get());
  configureZeroCrisis(() => settings.get());
  configureCreativeEarlyAccess(() => settings.get().creativeEarlyAccess !== false);
  configureUnreleasedIslands(() => settings.get().unreleasedIslands === true);
  configureHiddenCreativeItems(() => settings.get().hiddenCreativeItems === true);
  configureCreativeWeapons(() => settings.get().creativeWeapons === true);
  configureOwnCreativeItems(() => settings.get().creativeItems ?? []);
  configureSuperchargedXp(() => settings.get().superchargedXp);
  configureExtraPacks(() => settings.get().extraPacks);
  configureCrewMonth(() => settings.get().crewMonth);
  configureSeasonStarts((season, date) => {
    settings.recordSeasonStart(season, date);
    releaseHeldEvents();
  }, (id, date) => {
    settings.recordBuildStart(id, date);
    releaseHeldEvents();
  });
  configureBattlePass(() => settings.get().battlepass);
  if (config.requirePassword !== undefined) settings.update({ requirePassword: config.requirePassword });
  if (config.allowRegistration !== undefined) settings.update({ allowRegistration: config.allowRegistration });
  if (config.allowAutoRegistration !== undefined) settings.update({ allowAutoRegistration: config.allowAutoRegistration });
  if (config.seasonalEvents !== undefined) settings.update({ seasonalEvents: config.seasonalEvents });
  for (const key of ["battleRoyaleVbucks", "battleRoyaleRewards", "vbucksPerKill", "vbucksPerWin", "structureLimit", "structureLimits", "cheats", "cheatAccounts", "maintenance", "loginQueue", "alwaysAllowed", "creatorNames", "creators", "creatorPayoutPercent", "creatorTwitchPrimePacks", "creativePublishAccounts", "hideEmptyEventsTab",
    "vivoxVoice", "matchmakingGatherSeconds", "warmupSeconds", "lateJoin", "bots", "regionFallback", "vbuckPacks", "crewMonth", "purchaseMode", "communityVote", "twitchPrimePack", "builtInEmotes", "exclusiveItems", "unreleasedIslands", "hiddenCreativeItems", "creativeWeapons", "creativeItems", "extraPacks", "superchargedXp", "creativeEarlyAccess", "radioOlderStreams", "radioMusic", "partyRoyaleShows", "matchStartCountdown", "matchStartBufferSeconds", "serverRegions", "allowedBuilds", "defaultFoundersAccess", "remoteAdmin", "events", "battlepass", "matchmakingModes", "ltmOriginalDates", "allGameModes", "ltmCloseEncounters", "fortnitemaresReplacesDefaults", "fortnitemaresOutage", "lockEventPlaylists", "serverLimits", "regionHostingIps", "regionPingServers", "customMatchServers", "customMatchFallback", "customMatchNoRewards", "serverGameModes", "gifting", "giftingFriendDays", "giftingDailyLimit", "giftingBattlePass", "giftingYourself", "giftingOriginalDates"]) {
    if (config[key] !== undefined) settings.update({ [key]: config[key] });
  }
  const friends = createFriendStore(config.dataDir);
  const network = createNetwork(config);
  // The admin panel's region fallback (Core-Backend #123): off, a player only plays in the region they picked.
  const regionFallback = () => settings.get().regionFallback !== false;
  // Its server regions (#142): a server in one of them takes all of their players.
  const serverRegions = () => settings.get().serverRegions ?? [];
  // Each region's hosting IPs and the custom matchmaking servers (#227).
  const regionHostingIps = () => settings.get().regionHostingIps ?? {};
  const customServers = () => settings.get().customMatchServers ?? [];
  // The server game modes (#227, matchmaking/server-modes.js): the modes each gameserver hosts, by its IP and game port.
  const serverModes = () => settings.get().serverGameModes ?? [];
  const sessions = createSessionStore({ regionFallback, serverRegions, regionHostingIps, customServers, serverModes, dataDir: config.dataDir });
  // The admin panel's tournament events (#263), whose dedicated servers and bots (#282) the matchmaking service follows.
  const tournaments = createTournamentStore(config.dataDir);
  configureShowdown(() => tournaments);
  // Season 8's and 9's Arena: each player's Hype and division in each season (Core-Backend #420, #442).
  const arena = createArenaStore(config.dataDir);
  configureArena(() => arena);
  const stats = createStatsStore(config.dataDir);
  const privacy = createPrivacyStore(config.dataDir);
  // The party service's parties, kept through a restart (services/party/parties.js).
  const parties = createPartyStore(config.dataDir);
  const reports = createReportStore(config.dataDir);
  const profiles = createProfileStore(config.dataDir, {
    giveAllCosmetics: config.giveAllCosmetics === true,
    defaultFoundersAccess: () => settings.get().defaultFoundersAccess === true,
    wonPlaylists: (accountId) => stats.wonPlaylists(accountId),
    wonSeasons: (accountId) => stats.wonSeasons(accountId, (playlistId) => isMainPlaylist(playlistId) || takesDefaultsPlace(playlistId)),
    // The admin panel's Twitch Prime pack for Season 3 players (Core-Backend #229, profiles/athena.js).
    twitchPrimePack: () => settings.get().twitchPrimePack === true,
    // Built-in emotes with any outfit (Core-Backend #586, profiles/athena.js).
    builtInEmotes: () => settings.get().builtInEmotes === true,
    // The host's own Battle Pass rewards (Core-Backend #586, battlepass/rewards.js).
    battlePassRewards: () => settings.get().battlePassRewards,
    // Support-A-Creator's Twitch Prime packs (Core-Backend #349, profiles/athena.js): whether the account is given them, an
    // enabled creator while the panel's switch is on.
    creatorTwitchPrimePacks: (accountId) => settings.get().creatorTwitchPrimePacks !== false && isEnabledCreator(accountId, settings.get()),
    // The account's wins and placements of each season, for past_seasons and lifetime_wins (profiles/seasons.js).
    seasonRecords: (accountId) => stats.seasonRecords(accountId),
    // Whether the account owns Save the World (Core-Backend #84): with defaultFoundersAccess on every profile0 is given
    // the founder's pack when it next loads (profiles/founders.js), so every account does; otherwise those holding one.
    ownsSaveTheWorld: (accountId) => settings.get().defaultFoundersAccess === true
      || (profiles.exists(accountId, "profile0") && ownsSaveTheWorld(profiles.load(accountId, "profile0")))
  });
  const captainOf = (accountId) => parties.of(accountId)?.members.find((member) => member.role === "CAPTAIN")?.account_id ?? null;
  const purchaseCodes = createPurchaseCodeStore(config.dataDir);
  const context = {
    accounts,
    bans,
    tokens,
    settings,
    // Which PS4 plays from an address (accounts/platforms.js).
    consoles: createConsoles(requestAddress),
    adminAuth,
    // Host names another device may open the admin panel by (admin/local.js parseAdminHosts, Core-Backend #500).
    adminHosts: parseAdminHosts(config.adminHosts),
    reports,
    resetTokens: createResetTokenStore(),
    exchangeCodes: createExchangeCodeStore(),
    friends,
    friendCodes: createFriendCodeStore(config.dataDir),
    purchaseCodes,
    checkouts: createCheckouts({ release: (id, accountId) => purchaseCodes.release(id, accountId) }),
    receipts: createReceiptStore(config.dataDir),
    // Support-A-Creator's payouts (Core-Backend #349).
    creatorPayouts: createCreatorPayoutStore(config.dataDir),
    // Published Creative islands and their codes (services/links/islands.js, PongooDev/CoreV2#488).
    islandLinks: createIslandLinkStore(config.dataDir),
    // What Party Royale's bus last queued each party for (services/links/playlistlinks.js, Core-Backend #584).
    linkChoices: createLinkChoices(),
    // 8.51's Unvaulting's winner (events/unvaulting.js, PongooDev/CoreV2#647).
    unvaulting: createUnvaultingStore(config.dataDir),
    // The admin panel's tournament events and their points (Core-Backend #263).
    tournaments,
    arena,
    tournamentEntries: createTournamentEntries({ tournaments, captainOf }),
    stats,
    privacy,
    profiles,
    mailbox: createMailbox(),
    // Players' requests to move their profile, waiting for the host (profiletransfer/requests.js).
    transferRequests: createTransferRequests(),
    locks: createProfileLocks(),
    primaryMissions: createPrimaryMissions(),
    heldScores: createHeldScores({ waitMs: config.earnScoreWaitMs }),
    sessions,
    parties,
    // config.matchmakingGatherMs (the tests') wins over the admin panel's gather time.
    matchmaker: createMatchmaker({ sessions, gatherMs: config.matchmakingGatherMs ?? (() => settings.get().matchmakingGatherSeconds * 1000),
      lateJoin: () => settings.get().lateJoin === true, regionFallback,
      matchStartCountdown: () => settings.get().matchStartCountdown !== false, warmupSeconds: () => settings.get().warmupSeconds ?? null,
      matchStartBuffer: () => settings.get().matchStartBufferSeconds,
      // Bots on, as the warmup answer sends them (services/matchmaking/warmup.js): for a bucket of a tournament playlist,
      // with its running event's own bots (#282), else the panel's in the bucket's mode (#352, matchmaking/botmodes.js).
      playerBots: (bucketId) => {
        const bucket = bucketId ? parseBucket(bucketId) : null;
        const playlistId = bucket ? bucket.playlistId : null;
        const mode = playlistId === null ? null : botModeFor(settings.get().bots, playlistId, bucket.netcl);
        return botsOn(matchBots(settings.get().bots, playlistId === null ? null : tournaments.botsFor(playlistId), mode));
      },
      serverRegions, serverLimits: () => settings.get().serverLimits, matchmakingModes: () => settings.get().matchmakingModes,
      regionHostingIps, customServers, customFallback: () => settings.get().customMatchFallback === true,
      tournamentServers: () => tournaments.runningServers(), serverModes,
      // The match's MMR is its players' average, by the panel's Bot skill (stats/mmr.js).
      mmrOf: (accountId, skill) => stats.mmr(accountId, skill),
      botSkill: () => botSkillValue(settings.get().bots?.skill),
      customMmr: () => settings.get().bots?.mmr,
      partyOf: (accountId) => parties.of(accountId)?.members.map((member) => member.account_id) ?? [],
      // Whether the leader of the player's party last used the Battle Royale island (profiles/creative.js).
      wantsBattleRoyaleIsland: (accountId) => {
        const profile = profiles.read(captainOf(accountId) ?? accountId, "creative");
        const plot = profile && plotItem(profile, profile.stats?.attributes?.last_used_plot);
        return String(plot?.templateId ?? "").toLowerCase() === battleRoyalePlot.toLowerCase();
      },
      partyMemberMs: config.matchmakingPartyMemberMs, quiet: config.requestLog === false }),
    network,
    // Fortnite's own Vivox voice chat against Core (vivox/service.js): 5.10 to 14.40, while the admin panel's switch is on.
    vivox: createVivoxService({ dataDir: config.dataDir, network, settings, config, accounts, tokens, quiet: config.requestLog === false }),
    // The bots the gameservers report, answered by the account service.
    botAccounts: createBotAccounts(),
    emptyServerWaitMs: config.emptyServerWaitMs,
    presenceWaitMs: config.presenceWaitMs,
    partyAbsenceGraceMs: config.partyAbsenceGraceMs,
    partyRestoreGraceMs: config.partyRestoreGraceMs,
    stomp: createStompService({ tokens, quiet: config.requestLog === false }),
    xmpp: createXmppService({
      tokens,
      contactsOf: (accountId) => friends.accepted(accountId),
      publicRooms: Object.values(generalChatRooms),
      welcome: chatWelcome,
      quiet: config.requestLog === false
    }),
    // The local https certificate (tls/service.js, Core-Backend #377), made when first needed.
    tls: createLocalTls(config.dataDir),
    dataDir: config.dataDir,
    // The data folder's backups and the automatic ones' timer (backup/service.js, started by createServer).
    backups: createBackupService(config.dataDir),
    config
  };
  context.always = createAlwaysAllowed(context);
  context.players = createOnlinePlayers(context);
  context.maintenance = createMaintenance({ ...context, kick: (account) => {
    tokens.revokeAccount(account.id);
    context.xmpp.kick(account.id);
    context.stomp.kick(account.id);
  } });
  context.loginQueue = createLoginQueue(context);
  return context;
}

export function createApp(config, context = createContext(config)) {

  const app = express();
  // Whatever NODE_ENV says: Express answers an unexpected error with its status text alone, and logs the whole error here.
  // Nothing else reads env after express() (the view cache is set in it, and Core renders no views).
  app.set("env", "production");
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Powered-By", "Core (discord.gg/coreuni)");
    next();
  });

  app.use(compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) return false;
      return compression.filter(req, res);
    }
  }));

  // A plain http:// picture the -httpproxy carried for an admin-set picture host goes to that site (Core-Backend #260;
  // the tournaments' pictures too, #336).
  app.use(forwardImageRequests((target) => isImageHost(target, context.settings?.get?.() ?? {}, config, customShowdownImages(context.tournaments))));
  // A video from Epic's video CDN that came here straight, not through the -httpproxy's tunnel, goes to Epic's CDN too (#494).
  const backendHosts = createClientHosts((req) => context.network?.clientAddress?.(req) ?? requestAddress(req));
  app.use(forwardVideoRequests(epicVideoHosts, config.videoUpstream, {
    olderStreams: () => context.settings?.get?.()?.radioOlderStreams !== false,
    buildsOf: createClientBuilds((req) => context.network?.clientAddress?.(req) ?? requestAddress(req)),
    backendOf: (req) => backendHosts(req) ?? context.network?.directHost?.(req) ?? req.headers.host,
    // What the admin panel put on Party Royale's screens (PongooDev/CoreV2#1162), the car radio (#606) and Creative's TV (PongooDev/CoreV2#1226).
    partyRoyale: {
      show: (vuid, builds, backend) => partyRoyaleShow(vuid, builds, context.settings?.get?.() ?? {}, config.dataDir, backend)
        ?? radioMusicShow(vuid, builds, context.settings?.get?.() ?? {}, config.dataDir, backend)
        ?? creativeVideoShow(vuid, builds, context.settings?.get?.() ?? {}, backend),
      file: (path) => partyRoyaleVideoFile(path, context.settings?.get?.() ?? {}, config.dataDir)
    }
  }));
  // The lobbies of 6.10+ follow the in-game events' starts and ends (tournaments/showdown.js, Core-Backend #336).
  if (context.tournaments && context.xmpp && !context.showdownRefresh) {
    context.showdownRefresh = createShowdownRefresh({ store: context.tournaments, xmpp: context.xmpp, accounts: context.accounts });
    context.showdownRefresh.schedule();
  }
  // The tournament events' placement prizes at their ends, and those of events that ended while the backend was down
  // (tournaments/payouts.js, Core-Backend #361).
  if (context.tournaments && context.profiles && !context.payoutSettler) {
    context.payoutSettler = createPayoutSettler(context);
    context.payoutSettler.schedule();
  }
  app.use(originForm);
  // The IP each request came from, through the reverse proxy only when the admin panel says the backend is behind one
  // (network.js clientAddress, Core-Backend #227).
  app.use((req, res, next) => {
    if (context.network?.clientAddress) req.clientAddress = context.network.clientAddress(req);
    next();
  });
  app.use(waitForGameData);
  // Everything a request does uses its build's game data (src/builds/context.js, src/gamedata/read.js).
  app.use(requestBuild);
  app.use(seasonalEvents(() => context.settings.get().seasonalEvents !== false));
  app.use(holdEvents);
  if (config.requestLog !== false) app.use(requestLog);
  app.use(userCloudStorageRoutes(context));
  app.use(replayRoutes(context));
  // 7.00's Creative islands on the DSS, its servers' sidecar requests (services/dss/dss.js), read raw before any body parser.
  app.use(dssRoutes(context));
  // 16.10's Creative saves (services/inventory/player.js), larger than the body parser below takes.
  app.use(playerInventoryRoutes(context));
  // The Vivox SDK's account web API (vivox/web.js), logged with its raw bodies, so also before the body parsers.
  if (context.vivox) app.use(vivoxWebRoutes(context));
  // The datarouter's telemetry batches, before the body parsers: it reads no body, and 12.00 (CL-11556442) sends some
  // that aren't JSON ({"To":} in a RecommendedChat.LoginJoinAttempt batch), which the parser refused with a 400.
  app.use(datarouterRoutes(context));
  // The admin panel's news image upload (#215) reads its larger body itself, after the admin gate (admin/routes.js).
  const json = express.json();
  // So does a gameserver's report of its match, after its token (services/fortnite/battleroyale.js).
  // So does the Creative island upload (admin/creative.js, PongooDev/CoreV2#488), and an island file's import, the
  // player's (services/core/islands.js) and the admin's (Core-Launcher #21).
  const ownBody = (url) => url === "/admin/api/news/image" || url === "/admin/api/server-logs" || url === islandImportPath || url === backupImportPath
    || url === recordResultsPath || isProfileUpload(url)
    || /^\/admin\/api\/accounts\/[^/]+\/creative\/([^/]+\/upload|import)$/.test(url);
  app.use((req, res, next) => (ownBody(req.path) ? next() : json(req, res, next)));
  app.use(express.urlencoded({ extended: false }));

  app.use(portalRoutes(context));
  app.use(oauthRoutes(context));
  app.use(publicAccountRoutes(context));
  app.use(lightswitchRoutes(context));
  app.use(contentRoutes(context, config));
  app.use(staticAssetsRoutes(config));
  app.use(versionRoutes(context));
  app.use(calendarRoutes(context));
  app.use(unvaultingRoutes(context));
  app.use(waitingRoomRoutes(context));
  app.use(cloudStorageRoutes(context));
  app.use(eulaRoutes(context));
  app.use(accessRoutes(context));
  app.use(distributionPointRoutes());
  // 15.10's data asset directory (services/assets/directory.js).
  app.use(assetDirectoryRoutes(context));
  app.use(profileRoutes(context));
  app.use(worldRoutes(context));
  app.use(structureLimitRoutes(context));
  app.use(cheatRoutes(context));
  app.use(receiptRoutes(context));
  app.use(sessionRoutes(context));
  app.use(ticketRoutes(context));
  app.use(warmupRoutes(context));
  app.use(storefrontRoutes(context));
  app.use(purchaseRoutes(context));
  app.use(chatRoutes(context));
  // The lobby's party voice tokens (services/fortnite/voice.js) and the gameservers' Vivox signing (services/core/vivox.js).
  app.use(voiceRoutes(context));
  app.use(coreVivoxRoutes(context));
  app.use(coreBotRoutes(context));
  app.use(inventoryRoutes(context));
  // 7.00's Creative island codes (services/links/links.js).
  app.use(linksRoutes(context));
  app.use(statsRoutes(context));
  app.use(feedbackRoutes(context));
  app.use(battleRoyaleRoutes(context));
  app.use(eventRoutes(context));
  // 7.40's Events tab: Epic's events service (services/events/events.js).
  app.use(eventsServiceRoutes(context));
  app.use(affiliateRoutes(context));
  app.use(friendCodeRoutes(context));
  app.use(twitchRoutes(context));
  app.use(privacyRoutes(context));
  app.use(contentControlsRoutes(context));
  app.use(toxicityRoutes(context));
  // 10.30's social ban service (services/socialban/bans.js).
  app.use(socialBanRoutes(context));
  app.use(friendsRoutes(context));
  // The IP data service's region check for region-locked videos (services/ipdata/region.js, CoreV2 #1154).
  app.use(ipDataRoutes());
  // 11.40's user search service (services/usersearch/search.js).
  app.use(userSearchRoutes(context));
  // 8.30's party service (services/party/parties.js): without it its login fails at "Failed To Create Party".
  app.use(partyRoutes(context));
  // 9.20's avatar settings (services/channels/settings.js).
  app.use(channelsRoutes(context));
  app.use(coreStatusRoutes(context));
  app.use(corePresenceRoutes(context));
  app.use(coreIslandRoutes(context));
  // Moving a player's profile between two backends, from Core-Launcher (profiletransfer/format.js).
  app.use(profileTransferRoutes(context));
  app.use(profileTransferAdminRoutes(context));
  app.use(coreTlsRoutes(context));
  app.use(networkAdminRoutes(context));
  // The admin panel's Creative tab and its players' islands (admin/creative.js, PongooDev/CoreV2#488).
  app.use(creativeAdminRoutes(context));
  app.use(backupAdminRoutes(context));
  app.use(adminRoutes(context));

  // The game asks Epic's launcher bucket for its launcher, Fortnite and default app icons
  // (launcher-resources.s3.amazonaws.com/launcher-resources/<version>/<app>/icon.png). Core has none to serve, and the
  // game goes on without them, so they get a quiet 404 instead of filling the unanswered requests (Core-Backend #107).
  app.get(/^\/launcher-resources\//, (req, res) => res.status(404).end());

  app.use(unknownRoute(config.dataDir));
  return app;
}
