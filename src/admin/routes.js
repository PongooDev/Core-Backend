import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isBookPage } from "../collectionbook/book.js";
import { bannerTemplateId } from "../gamedata/banners.js";
import { notFound, sendError } from "../errors.js";
import { DamagedJsonError } from "../json-file.js";
import { getNode } from "../gamedata/homebase.js";
import { getItem } from "../gamedata/items.js";
import { getQuest, questName } from "../gamedata/quests.js";
import { athenaCosmetics, athenaSeason, getAthenaQuest } from "../gamedata/athena.js";
import { dataBuilds, readGameData } from "../gamedata/read.js";
import { log, recentLogs } from "../log.js";
import { sessionSummary } from "../matchmaking/sessions.js";
import { defaultHostingIps, hostingIp, httpsProxied, invalidIpRanges, lanAddresses, maxHostingIps, maxIpRanges } from "../network.js";
import { botSkillValue, hardMmr } from "../stats/mmr.js";
import { sanitizeBotFillLobby, sanitizeBotModeCounts, sanitizeBotModes } from "../matchmaking/botmodes.js";
import { coreCommit, coreVersion } from "../version.js";
import { customServerProblem, maxCustomServers } from "../matchmaking/custom-servers.js";
import { maxServerModeRules, serverModeLabel, serverModeOptions, serverModeRuleProblem, serverModesOf } from "../matchmaking/server-modes.js";
import { invalidPingServers, maxPingServers } from "../matchmaking/qos.js";
import { regionLabels, regionList, serverRegionCodes } from "../matchmaking/regions.js";
import { alertsRemaining, clearedAlertRecord, emptyAlertRecord, withQuotaSlots } from "../profiles/alerts.js";
import { fullLockerState, giveableCosmeticId, giveableCosmetics, grantCosmetic, grantFullLocker, grantLockerStyles, grantShopCosmetics, holdsOnBuild, isStockCosmetic, lockerCosmeticId, lockerCosmetics, maxSeasonLevel, ownsCosmetic, removeFullLocker,
  removeLockerCosmetic, removeLockerStyles, setSeasonLevel, settleOriginalOwnerMark } from "../profiles/athena.js";
import { levelRest, restBalance, restValue } from "../profiles/boosts.js";
import { hasOriginalOwnerStyles, originalOwnerStyles, originalOwnerTokens } from "../profiles/challenges.js";
import { foundersEditionOf, foundersEditions, setFoundersEdition } from "../profiles/founders.js";
import { findItem, grantItem, grantPlainItem, worldStacksNeeded } from "../profiles/items.js";
import { allPerks, hasAlterationData, perkChoices, perkSection, setPerk } from "../profiles/alterations.js";
import { claimQuest, completeQuest, grant, skipTutorial } from "../profiles/progress.js";
import { isOriginalOwner, markOriginalOwner, markedOriginalOwner, shopBuildOf, shopSeasonOf } from "../profiles/origins.js";
import { createOutpost, storedCloudSaveProfile } from "../profiles/outposts.js";
import { questIdOf, tutorialCompleted } from "../profiles/quests.js";
import { introGamePlayedStat } from "../events/apollointro.js";
import { forcedIntroPlayedStat } from "../events/zerocrisis.js";
import { mapDiscoverySeasons, mapDiscoveryState, resetMapDiscovery } from "../profiles/mapdiscovery.js";
import { openSession } from "../profiles/session.js";
import { inSlices } from "../slices.js";
import { dataStyleChannels, editItemStyles, heldItemId, maxStyleChannels, maxStyleOptions, styledCosmeticIds, styleTag } from "../profiles/variants.js";
import { backpackState, inOverflow, vaultState, worldStackCap } from "../profiles/vault.js";
import { maxLevel, xpForLevel } from "../profiles/xp.js";
import { notifyProfiles } from "../services/mcp/profile.js";
import { catalogEntry, categories, currencies, describeCosmetics, describeItem, isSingleItem, isWorldType, knownTemplate, prepareTemplateIndex,
  searchCatalog, stormShields, templateIndexReady } from "./describe.js";
import { createAdminGate } from "./local.js";
import { areas, defaultRole, hideFromRole, hideInLog, ownerRole } from "./roles.js";
import { createServerLogs } from "./serverlogs.js";
import { clearSessionCookie, extractAdminToken } from "./auth.js";
import { createRateLimiter, getClientIp } from "../services/portal/ratelimit.js";
import {
  defaultBattleRoyaleNews, defaultLoginMessage, defaultSubgameSelect, isDefaultBattleRoyaleNews, isDefaultLoginMessage, lobbyNoticeRegions, maxNewsEntries,
  maxNoticeRegions, newsEntries
} from "../services/content/pages.js";
import { maxNewsImageBytes, maxNewsImagePixels, newsImageSizes, newsImageValue, pruneNewsImages, saveNewsImage } from "../services/content/images.js";
import { playlistImageModes } from "../services/content/playlistimages.js";
import { maxMaintenanceMessage } from "../services/lightswitch/maintenance.js";
import { maxOwnItems, ownItemName, ownItemsValue, ownItemVersions } from "../events/creativeownitems.js";
import { creativeVideosProblem, creativeVideosValue, epicVideoEntry, epicVideoId } from "../services/content/creativevideos.js";
import { epicVideoThere, videoAddressProblem } from "../proxy.js";
import { checkMusicFile, checkPartyRoyaleVideo, musicFiles, partyRoyaleScreens, partyRoyaleShowsValue, partyRoyaleVideos } from "../services/content/partyroyale.js";
import { radioMusicValue, radioStations } from "../services/content/radiostations.js";
import { inBuild, onTheServer } from "../builds/context.js";
import { allowedBuildList, otherBuilds } from "../builds/allowed.js";
import { battleRoyaleBuilds, battleRoyaleSeasons, buildVersions, certBuild, seasonName, seasonVersions, versionOf } from "../builds/detect.js";
import { contentUpdateStates, defaultContentUpdates } from "../events/contentupdates.js";
import { buildReplayClocks, bundleLimits, cosmeticRarity, cosmeticType, customShopBundles, customShopCosmetics, customShopItemId, dynamicBundleBuild, epicBundles, generateRandomShop, hasBuildReplay, itemShopOffers, nextRotation, onSeasonPage, seasonEnd, seasonMoment, seasonOfBuild, seasonStart, shopDay, soldCosmeticIds, specialStorefront, weeklyStoreEnd, withoutSeasonStartRecording } from "../store/itemshop.js";
import { activeEventFlags, fortnitemares, mutantStorms, withEventsHeld } from "../events/events.js";
import { season4FlagsStatus } from "../events/oddities.js";
import { tomatoRiftStates } from "../events/tomatorift.js";
import { cubeStates } from "../events/cube.js";
import { highStakesStates } from "../events/highstakes.js";
import { islandStates } from "../events/island.js";
import { datedEvent, datedEvents, datedFlagsStatus, datedModesOf, datedMoveSchedule, datedRollSchedule, datedSchedulePatch, datedSettings, datedSinkSchedule,
  datedSpawnSchedule, defaultDatedMode, minSinkLeadSeconds, minSpawnLeadSeconds, sinkLeadSeconds, spawnLeadSeconds } from "../events/datedflags.js";
import { birthdayChallengeStates } from "../events/birthday2018.js";
import { odditiesModes, odditySchedulePatch, season4Flag } from "../events/season4flags.js";
import { convertLeftoverCandy } from "../events/candyllamas.js";
import { ltmIds, ltmSchedule, replacesDefaultsOn } from "../events/ltms.js";
import { launchSequenceSeconds, rocketLaunchStatus, sanitizeRocketLaunch } from "../events/rocketlaunch.js";
import { eventCards, buildsNow, eventSchedules, scheduleEventPatch } from "./eventschedules.js";
import { changeMainQuest, mainQuests } from "./mainquests.js";
import { stormDestructionStatus } from "../events/stormdestruction.js";
import { playlistTeamsOf } from "../matchmaking/service.js";
import { convertLeftoverStormTickets } from "../events/stormllamas.js";
import { arenaDivisionHypeValue, arenaScoringValue, defaultArenaDivisionHype, defaultArenaScoring, maxArenaPoints, defaultBots, defaultEvents, defaultMatchmakingModes, defaultServerLimits, defaultWarmupSeconds, maxAlwaysAllowed, maxArenaDivisionHype, isQueueMax, maxQueuePlayers, maxSidebarWidth, minSidebarWidth, sidebarWidthValue } from "../settings/store.js";
import { calendarCacheMinutes } from "../services/fortnite/calendar.js";
import { defaultBattlePass, enrichedMilestones } from "../battlepass/season1.js";
import { bundleTiers, seasonPassConfig, seasonTiers, tierPrice } from "../battlepass/season2.js";
import { battlePassSeasons, resetBattlePass } from "../battlepass/reset.js";
import { addedReward, isReplaceable, rewardTracks, tierKey, withChanges } from "../battlepass/rewards.js";
import { addSeasonBoost, buildOfSeason, givenVariantTokens, inProfileSeason, profileSeason, seasonBoostStat, seasonBoostTemplateIds } from "../profiles/seasons.js";
import { brokenChallenges, challengeModes, challengesAllUnlocked, challengeWeekCount, completeBrokenChallenges, eventChallengeModes, eventDaySchedules, eventPlan,
  previewPlan, timeOnly, weekPlan } from "../profiles/challenges.js";

import { isServerAccountName, validatePassword } from "../accounts/password.js";
import { banTypes, banUntil, checkBanAddress, isActiveBan, maxBanHours, untilText } from "../accounts/bans.js";
import { EmailError } from "../accounts/store.js";
import { rewardItem } from "../friendcodes/rewards.js";
import { communityVoteOutfitsValue, communityVoteStatus, defaultCommunityVoteMode, maxCommunityVoteOutfits, pickedOutfitsState } from "../store/communityvotes.js";
import { creatorCodePattern, creatorList, creatorNames, maxCreators, payoutPercent, payoutPercentValue } from "../store/creators.js";
import { crewMonthValue, crewSetNow, crewSets } from "../store/crewsets.js";
import { extraPackBuilds, extraPacks } from "../store/currency.js";
import { defaultGiftingDailyLimit, giftingDailyLimitValue, giftingFriendDays, giftingStateOf, maxGiftingDailyLimit } from "../store/gifting.js";
import { showItemImages } from "../services/portal/images.js";
import { defaultInGameRuleset, defaultRuleset, displayColorFields, displayTextFields, leaderboardOf, matchesInWindow, maxQualifierPlaces, maxWindows,
  rulesets, scoringOf, statusOf, tournamentPlaylists, windowsOf } from "../tournaments/store.js";
import { currentShowdownEvent, customShowdownImages, showdownBuild, showdownColors, showdownImagePath, showdownImageSlots } from "../tournaments/showdown.js";
import { arenaLtms, arenaSeason, arenaSeasons, hasFixedArena, seasonScoringOf, seasonThresholdsOf } from "../tournaments/arena.js";
import { payEvent, payoutLines, settleEvent, unknownPayoutItems } from "../tournaments/payouts.js";
import { createWinterRoyale, winterRoyaleFirstDay, winterRoyaleRegions } from "../tournaments/winterroyale.js";
import { epicEventCatalog, epicSeasonEventsBySeason, isEpicEventEntry, maxEpicOffsetHours, validateEpicEventOverride } from "../tournaments/epicseason.js";
import { createPinStore, localOwner, maxPins, pinValue } from "./pins.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const panel = path.join(here, "panel.html");
const root = path.join(here, "..", "..");
const startedAt = new Date().toISOString();
const profileIds = ["profile0", "metadata", "theater0", "outpost0", "collection_book_people0", "collection_book_schematics0"];

// The most single items (heroes, survivors, schematics, defenders, llamas...; describe.js isSingleItem) one grant may
// make: each unit is a profile item of its own, which the game's vault counts one by one (its limit starts at 200,
// profiles/vault.js) and every login downloads in full (#34). The panel asks before granting more than
// singleGrantConfirm of them.
export const singleGrantCap = 500;
// Most quests one grant-quests request gives.
export const maxQuestGrant = 5000;
export const singleGrantConfirm = 10;

const categoryOrder = (key) => categories.findIndex(([category]) => category === key);
const invalid = (res, message) => sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", message);

// What is wrong with a sent maintenance, loginQueue or alwaysAllowed (settings/store.js), or null.
function accessProblem({ maintenance, loginQueue, alwaysAllowed } = {}) {
  const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const notSwitch = (value) => value !== undefined && typeof value !== "boolean";
  if (maintenance !== undefined) {
    if (!isObject(maintenance) || notSwitch(maintenance.enabled) || notSwitch(maintenance.endMatches)) return "maintenance must be { enabled, message, until, endMatches }";
    const { message, until } = maintenance;
    if (message !== undefined && (typeof message !== "string" || message.trim().length > maxMaintenanceMessage)) return `The maintenance message must be text of at most ${maxMaintenanceMessage} characters`;
    if (until !== undefined && until !== null && (typeof until !== "string" || (until && !Number.isFinite(Date.parse(until))))) return "The end of the maintenance must be a date and time, or null";
  }
  if (loginQueue !== undefined) {
    if (!isObject(loginQueue) || notSwitch(loginQueue.enabled)) return "loginQueue must be { enabled, maxPlayers }";
    if (loginQueue.maxPlayers !== undefined && !isQueueMax(loginQueue.maxPlayers)) return `The most players online must be a whole number from 1 to ${maxQueuePlayers}`;
  }
  if (alwaysAllowed !== undefined) {
    const list = isObject(alwaysAllowed) ? alwaysAllowed.accounts ?? [] : null;
    if (!Array.isArray(list) || notSwitch(alwaysAllowed.thisPc) || list.length > maxAlwaysAllowed || !list.every((name) => typeof name === "string" && name.length <= 64)) {
      return `alwaysAllowed must be { accounts, thisPc } with at most ${maxAlwaysAllowed} account ids or display names`;
    }
  }
  return null;
}
const sum = (profile, templates) => Object.values(profile?.items ?? {})
  .filter((item) => templates.some((templateId) => templateId.toLowerCase() === item.templateId.toLowerCase()))
  .reduce((total, item) => total + item.quantity, 0);
// What 5.10 (CL-4240749) serves now: its flags and the Birthday Challenges' on the admin's times (events/birthday2018.js).
const served510 = (now) => inBuild("4240749", () => [...activeEventFlags(),
  ...(birthdayChallengeStates(now)[0]?.events ?? []).map(({ eventType }) => eventType)]);
// What 5.21 (CL-4288479) serves now: its flags, Tomato Town's rift by its dates (events/tomatorift.js) and the Birthday
// Challenges' on the admin's times.
const served521 = (now) => inBuild("4288479", () => [...activeEventFlags(),
  ...[...(tomatoRiftStates(now)[0]?.events ?? []), ...(birthdayChallengeStates(now)[0]?.events ?? [])].map(({ eventType }) => eventType)]);
// What 5.30 (CL-4305896) serves now: its flags and the Cube's by its dates (events/cube.js).
const served530 = (now) => inBuild("4305896", () => [...activeEventFlags(),
  ...(cubeStates(now)[0]?.events ?? []).map(({ eventType }) => eventType)]);
// What 5.40 (CL-4352937) serves now: its flags, the Cube's and High Stakes' by their dates (events/cube.js, events/highstakes.js).
const served540 = (now) => inBuild("4352937", () => [...activeEventFlags(),
  ...[...(cubeStates(now)[0]?.events ?? []), ...(highStakesStates(now)[0]?.events ?? [])].map(({ eventType }) => eventType)]);
// What 6.00 (CL-4402180) serves now: its flags and the floating island's by its dates (events/island.js). 6.01 and 6.02
// serve the same ones (their paks drop only BirthdayBattleBus, which none serves by itself), and 6.10 too, but back over
// Loot Lake, where it is served its own BR_S6_Island_Rune8 (events/island.js).
const served600 = (now) => inBuild("4402180", () => [...activeEventFlags(),
  ...(islandStates(now)[0]?.events ?? []).map(({ eventType }) => eventType)]);

// Each build the admin panel's Events page lists, with the event it shipped with (its own, as Epic ran it).
const eventBuilds = [
  { version: "1.7.2", cl: 3532353, event: "Base Campaign" },
  { version: "1.8 – 1.9", cl: 3724489, event: "Fortnitemares" },
  { version: "1.9.1", cl: 3775276, event: "Mutant Storms" },
  { version: "1.10", cl: 3790078, event: "Mutant Storms" },
  { version: "1.11", cl: 3807424, event: "Survive the Holidays" },
  { version: "2.1", cl: 3825894, event: "Survive the Holidays" },
  { version: "2.2", cl: 3841827, event: "Survive the Holidays" },
  { version: "2.3", cl: 3847564, event: "Mutant Storms" },
  { version: "2.4", cl: 3858292, event: "Mutant Storms" },
  { version: "2.4.2", cl: 3870737, event: "Mutant Storms" },
  { version: "2.5", cl: 3889387, event: "Spring It On!" },
  { version: "3.0", cl: 3901517, event: "Spring It On!" },
  { version: "3.1", cl: 3915963, event: "Spring It On!" },
  { version: "3.1.1", cl: 3917250, event: "Spring It On!" },
  { version: "3.2", cl: 3935073, event: "Spring It On!" },
  { version: "3.3", cl: 3942182, event: "Spring It On!" },
  { version: "3.5.1", cl: 4000805, event: "Into the Storm" },
  { version: "3.5.2", cl: 4008490, event: "Into the Storm" },
  { version: "3.6", cl: 4019403, event: "Into the Storm" },
  { version: "4.0", cl: 4039451, event: "Blockbuster" },
  { version: "4.1", cl: 4053532, event: "Blockbuster" },
  { version: "4.2", cl: 4072250, event: "Blockbuster" },
  { version: "4.4.0", cl: 4117433, event: "Blockbuster" },
  { version: "4.4.1", cl: 4127312, event: "Blockbuster" },
  { version: "4.4.2", cl: 4132537, event: "Blockbuster" },
  { version: "4.5.0", cl: 4159770, event: "Blockbuster" },
  { version: "4.5", cl: 4166199, event: "Blockbuster" },
  { version: "5.0.0", cl: 4204761, event: "Season 5" },
  { version: "5.0", cl: 4214610, event: "Season 5" },
  { version: "5.10.0", cl: 4225813, event: "Birthday" },
  { version: "5.10", cl: 4240749, event: "Birthday" },
  { version: "5.21", cl: 4288479, event: "Season 5" },
  { version: "5.30", cl: 4305896, event: "Season 5" },
  { version: "5.40", cl: 4352937, event: "High Stakes" },
  { version: "5.41", cl: 4363240, event: "Season 5" },
  { version: "6.00.0", cl: 4395664, event: "Cram Session" },
  { version: "6.00", cl: 4402180, event: "Cram Session" },
  { version: "6.01.0", cl: 4417689, event: "Cram Session" },
  { version: "6.01", cl: 4424678, event: "Cram Session" },
  { version: "6.02.0", cl: 4442095, event: "Cram Session" },
  { version: "6.02", cl: 4461277, event: "Cram Session" },
  { version: "6.10.0", cl: 4464155, event: "Cram Session" },
  { version: "6.10.1", cl: 4476098, event: "Cram Session" },
  { version: "6.10", cl: 4480234, event: "Cram Session" },
  { version: "6.20", cl: 4497486, event: "Fortnitemares" },
  { version: "6.21", cl: 4526925, event: "Fortnitemares" },
  { version: "6.22", cl: 4543176, event: "Fortnitemares" },
  { version: "6.30", cl: 4573096, event: "Fortnitemares" },
  { version: "6.31", cl: 4573279, event: "Fortnitemares" },
  { version: "7.00", cl: 4629139, event: "Season 7 Warmup" },
  { version: "7.10", cl: 4667333, event: "14 Days of Fortnite, Frostnite" },
  { version: "7.20", cl: 4727874, event: "Ice Storm, Frostnite" },
  { version: "7.30", cl: 4834550, event: "Showtime, Frostnite" },
  { version: "7.40", cl: 5046157, event: "Share the Love's Overtime, the earthquakes, Frostnite" },
  { version: "8.00", cl: 5203069, event: "Season 8 lobby" },
  { version: "8.20", cl: 5625478, event: "Season 8 lobby, High Stakes" },
  { version: "8.30", cl: 5793395, event: "Season 8 lobby, Buccaneer's Bounty" },
  { version: "8.40", cl: 6005771, event: "Season 8 lobby, Air Royale" },
  { version: "8.50", cl: 6058028, event: "Season 8 lobby, Endgame" },
  { version: "8.51", cl: 6165369, event: "Season 8 lobby, Endgame, the Unvaulting" },
  { version: "9.00", cl: 6337466, event: "Season 9 lobby, the Fortbytes" },
  { version: "9.01", cl: 6428087, event: "Season 9 lobby, the Fortbytes, Wick's Bounty" },
  { version: "9.10", cl: 6573057, event: "Season 9 lobby, the Fortbytes, Downtown Drop's challenges" },
  { version: "9.10", cl: 6639283, event: "Season 9 lobby, the Fortbytes, Downtown Drop's challenges" },
  { version: "9.20", cl: 6822798, event: "Season 9 lobby, the Fortbytes, Beyond the Stellar Horizon" },
  { version: "9.21", cl: 6922310, event: "Season 9 lobby, the Fortbytes, Beyond the Stellar Horizon, Horde Rush's challenges" },
  { version: "9.30", cl: 7095426, event: "Season 9 lobby, the Fortbytes, Beyond the Stellar Horizon, the 14 Days of Summer" },
  { version: "9.40", cl: 7315705, event: "Season 9 lobby, the Fortbytes, Beyond the Stellar Horizon, the Jetpack, the 2nd Birthday" },
  { version: "9.41", cl: 7609292, event: "Season 9 lobby, the Fortbytes, Beyond the Stellar Horizon, the Overtime Challenges, the 2nd Birthday" },
  { version: "10.00", cl: 7658179, event: "Season X lobby, the Urgent Missions, Dusty Depot's lab" },
  { version: "10.00", cl: 7704164, event: "Season X lobby, the Urgent Missions, Dusty Depot's lab, Tilted Town" },
  { version: "10.10", cl: 7955722, event: "Season X lobby, the Urgent Missions, Dusty Depot's lab, Retail Row" },
  { version: "10.20", cl: 8456527, event: "Season X lobby, the Urgent Missions, Welcome to Pandora, Dusty Depot's lab, The Long Road Home" },
  { version: "10.30", cl: 8569414, event: "Season X lobby, the Urgent Missions, A Meteoric Rise, The Long Road Home" },
  { version: "10.31", cl: 8723043, event: "Season X lobby, the Urgent Missions, A Meteoric Rise, Welcome to Gotham City, The Long Road Home" },
  { version: "10.40", cl: 9380822, event: "The End, Season X lobby, the Urgent Missions, Out of Time, Zone Wars, A Meteoric Rise, The Long Road Home, Timeless" },
  { version: "11.00", cl: 9562734, event: "Chapter 2 Season 1 lobby, the Career feats, Team Rumble" },
  { version: "11.00", cl: 9603448, event: "Chapter 2 Season 1 lobby, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.01", cl: 9728272, event: "Chapter 2 Season 1 lobby, The Door to Darkness, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.10", cl: 9901083, event: "Fortnitemares 2019, the Storm King, The Combine, Creative Curse, Chapter 2 Season 1 lobby, The Door to Darkness, Fortnitemares 2019 in Save the World, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.11", cl: 10082788, event: "The Star Wars ship, Chapter 2 Season 1 lobby, The Door to Darkness, Fortnitemares 2019 in Save the World, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.20", cl: 10297577, event: "Dungeons, Daily Challenges, the Mythic Storm King, Chapter 2 Season 1 lobby, The Door to Darkness, Fortnitemares 2019 in Save the World, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.21", cl: 10481509, event: "The Risky Reels works, Dungeons, Daily Challenges, the Mythic Storm King, Chapter 2 Season 1 lobby, The Door to Darkness, Fortnitemares 2019 in Save the World, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.30", cl: 10708866, event: "The Star Wars event's Risky Reels, the Star Wars Challenges, Dungeons, Daily Challenges, the Mythic Storm King, Chapter 2 Season 1 lobby, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.31", cl: 10800459, event: "Winterfest 2019, the Star Wars event's Risky Reels, the Star Wars Challenges, Dungeons, Holly Jolly Ransom, Frostnite 2019, Daily Challenges, the Mythic Storm King, Chapter 2 Season 1 lobby, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.40", cl: 11039906, event: "Misfit Toys, Holly Jolly Ransom, Frostnite 2019, Dungeons, Daily Challenges, the Mythic Storm King, Chapter 2 Season 1 lobby, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "11.50", cl: 11265652, event: "Love and War, Search and Destroy, Misfit Toys, Holly Jolly Ransom, Frostnite 2019, Dungeons, Daily Challenges, the Mythic Storm King, Chapter 2 Season 1 lobby, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "12.00", cl: 11556442, event: "Chapter 2 Season 2 (the Golden Agent styles, the Deadpool challenges), Chapter 2 Season 1 lobby, Save the World's Season 2 lobby, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "12.10", cl: 11883027, event: "Chapter 2 Season 2 (the Golden Agent styles, the Deadpool challenges), Chapter 2 Season 1 lobby, Save the World's Season 2 lobby and Battle Royale locker, the Chapter 2 intro (Settings), the Career feats, Team Rumble" },
  { version: "12.21", cl: 12353830, event: "Spy Games (Operation: Dropzone, Operation: Knockout and their challenges), Awaken Oro, Chapter 2 Season 2 (the Deadpool challenges), Chapter 2 Season 1 lobby, Save the World's Season 2 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.30", cl: 12493283, event: "Spy Games (Operation: Knockout and its challenges, faction levels to 33), Dungeons (from 3 April) and the Pirate Llama, Chapter 2 Season 2 (the Deadpool challenges, Agent Peely's spy license), Chapter 2 Season 1 lobby, Save the World's Season 2 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.30", cl: 12624643, event: "Spy Games (Operation: Knockout and its challenges, faction levels to 33), Dungeons (from 3 April) and the Pirate Llama, Chapter 2 Season 2 (the Deadpool challenges, Agent Peely's spy license), Chapter 2 Season 1 lobby, Save the World's Season 2 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.40", cl: 12837456, event: "Blockbuster returns in Save the World (Carbide, The Cloaked Star), Spy Games (Operation: Dropzone, Operation: Knockout in squads and duos, their challenges, faction levels to 40), Dungeons and the Pirate Llama, Chapter 2 Season 2 (the Deadpool challenges), Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.41", cl: 12905909, event: "Travis Scott's Astronomical (the live event, Start now on the Events page) and the Astronomical challenges, Blockbuster in Save the World (Carbide, The Cloaked Star), Spy Games (Operation: Dropzone, Operation: Knockout in squads and duos, their challenges, faction levels to 40), Dungeons and the Pirate Llama, Chapter 2 Season 2 (the Deadpool challenges), Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.50", cl: 13137020, event: "Party Royale, Spy Games (Operation: Payload, the Spy Games challenges), the Location Domination challenges (from 3 May), the Astronomical challenges, Blockbuster in Save the World (Carbide, The Cloaked Star), Dungeons and the Pirate Llama (with Buccaneer Ramirez and the Flintlock and Neon bows), Chapter 2 Season 2 (the Deadpool challenges), Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.60", cl: 13315662, event: "Spy Games (Operation: Infiltration, the Spy Games challenges), Storm the Agency (from 26 May), the lobby's lead-up to The Device (the cables, the Doomsday device in Midas' room, the countdowns), Party Royale, the Astronomical challenges, Blockbuster in Save the World (Carbide, The Cloaked Star), Dungeons and the Pirate Llama, Chapter 2 Season 2 (the Deadpool challenges), Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "12.61", cl: 13498980, event: "The Device (the live event at The Agency, Start now on the Events page; the lobby's cables, the Doomsday device in Midas' room and the countdowns before it, the destroyed Agency and the spent device after it), Storm the Agency, Spy Games (Operation: Infiltration, the Spy Games challenges), Party Royale, the Astronomical challenges, Blockbuster in Save the World (Carbide, The Cloaked Star), Dungeons and the Pirate Llama (with Diecast Jonesy, Chromium Ramirez and the Bowler), Chapter 2 Season 2 (the Deadpool challenges), Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "13.00", cl: 13649278, event: "Chapter 2 Season 3 (the flood going down, the Build-A-Brella), Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "13.20", cl: 13777676, event: "Save the World's Yarrr's Return and Hit the Road with weekly modifiers, Chapter 2 Season 3 (the flood going down, the Build-A-Brella), Summer Splash's limited-time modes, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "13.30", cl: 13884634, event: "Save the World's Yarrr's Return and Hit the Road with weekly modifiers, Chapter 2 Season 3 (the flood going down, the Build-A-Brella), Summer Splash's limited-time modes (Payback!, One Shot and Catch! too), Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "13.40", cl: 14113327, event: "Save the World's Yarrr's Return and Hit the Road with weekly modifiers, Chapter 2 Season 3 (the flood gone and Coral Castle up, the Build-A-Brella), Summer Splash's limited-time modes (Arsenal, One Shot, Payback! and Catch! too), Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.00", cl: 14211474, event: "Save the World's Ventures, Hit the Road and Yarrr's Return, the Dungeons (from 5 September), Chapter 2 Season 4, Nexus War, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.10", cl: 14312695, event: "Save the World's Hexsylvania Venture with Fortnitemares (Sanguine Dusk, Plague Doctor Igor), Yarrr's Return, the Dungeons, Chapter 2 Season 4, Nexus War, Marvel Knockout, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.20", cl: 14354056, event: "Save the World's Hexsylvania Venture with Fortnitemares (Sanguine Dusk, Plague Doctor Igor), The Door to Darkness, Yarrr's Return, the Dungeons, Chapter 2 Season 4, Nexus War, Marvel Knockout, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.30", cl: 14456520, event: "Rally Royale (Solo and Duos), Save the World's Hexsylvania Venture with Fortnitemares, The Door to Darkness, Yarrr's Return, the Dungeons, Chapter 2 Season 4, Nexus War, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.40", cl: 14550713, event: "Fortnitemares: Midas' Revenge, Marvel Knockout, Party Royale, Chapter 2 Season 4, Nexus War, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.50", cl: 14643651, event: "Save the World's Hexsylvania Venture with Fortnitemares, Cram Session, The Door to Darkness, Yarrr's Return, the Dungeons, Chapter 2 Season 4, Nexus War, the countdown to Galactus, XP Xtravaganza, Marvel Knockout, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "14.60", cl: 14786821, event: "Save the World's Winterfest Venture, Holly Jolly Ransom, Frostnite, Cram Session, Yarrr's Return, the Dungeons, Chapter 2 Season 4, Nexus War, the countdown to Galactus (its live event, The Devourer of Worlds, off until the host turns it on), XP Xtravaganza, Marvel Knockout, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "15.00", cl: 14835335, event: "Chapter 2 Season 5 (the Mandalorian, bars and bounties), the Legendary Quests, Save the World's Winterfest Venture, Holly Jolly Ransom, Frostnite, Yarrr's Return, the Dungeons, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "15.10", cl: 15014719, event: "Chapter 2 Season 5 (the Mandalorian, bars and bounties), Operation: Snowdown with Snowdown Shuffle, Wakanda Forever, New Year's Eve, the Legendary Quests, Save the World's Winterfest Venture, Holly Jolly Ransom, Frostnite, Yarrr's Return, the Dungeons, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "15.20", cl: 15070882, event: "Chapter 2 Season 5 (the Mandalorian, bars and bounties), Save the World's Winterfest Venture, Holly Jolly Ransom, Frostnite, Yarrr's Return, the Dungeons, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "15.21", cl: 15083856, event: "Chapter 2 Season 5 (the Mandalorian, bars and bounties), the Jungle Hunter quests, the Legendary Quests, Save the World's Winterfest Venture, Holly Jolly Ransom, Frostnite, Yarrr's Return, the Dungeons, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "15.30", cl: 15341163, event: "Chapter 2 Season 5 (the Mandalorian, bars and bounties), Mando's Bounty, the Jungle Hunter quests, the Legendary Quests, Save the World's Mild Meadows Venture, Holly Jolly Ransom, Frostnite, Yarrr's Return, the Dungeons, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "15.50", cl: 15526472, event: "Chapter 2 Season 5 (the Mandalorian, bars and bounties), Bodyguard, Heavy Metal and Classic Loot, the Jungle Hunter quests, the Legendary Quests, Save the World's Mild Meadows Venture, Holly Jolly Ransom, Frostnite, Yarrr's Return, the Dungeons, Party Royale, Chapter 2 Season 1 lobby, saved locker loadouts, the Chapter 2 intro (Settings), Team Rumble" },
  { version: "16.00", cl: 15685441, event: "Chapter 2 Season 6 (crafting, the wildlife and the Spire), the Zero Crisis Finale, Save the World's Mild Meadows Venture, the Cram Session, Yarrr's Return, the Dungeons, Party Royale" },
  { version: "16.10", cl: 15913292, event: "Chapter 2 Season 6 (the raptors, the Spire quests), Spring Breakout, the Zero Crisis Finale, Save the World's Scurvy Shoals Venture, Yarrr!, Blockbuster, the Dungeons, Party Royale" },
  { version: "16.20", cl: 15987165, event: "Chapter 2 Season 6 (the off-road tires, the Spire quests), Team Up! Aloy & Lara, the Zero Crisis Finale, Save the World's Scurvy Shoals Venture, Robo-Ray, Yarrr!, Blockbuster, the Dungeons, Party Royale" },
  { version: "16.30", cl: 16163563, event: "Chapter 2 Season 6 (Neymar Jr's quests, the Spire quests' finale), The Floor Restores, Wild Week 1, the Zero Crisis Finale, Save the World's Scurvy Shoals Venture, Robo-Ray, Yarrr!, Blockbuster, the Dungeons, Party Royale" },
  { version: "16.40", cl: 16218553, event: "Chapter 2 Season 6 (Orelia and the tribute to Lara Croft), Wild Weeks 1 and 2, Impossible Escape, the Zero Crisis Finale, Save the World's Scurvy Shoals Venture, Robo-Ray, Yarrr!, Blockbuster, the Dungeons, Party Royale" }
];

// Season 5's dated event-flag events (events/datedflags.js, Core-Backend #311) and Season 6's floating island as the admin
// panel shows them: each step's times by Epic's dates on its season's replay lap now, the admin's own and the ones served now.
const datedStatus = (now, config) => withoutSeasonStartRecording(() => datedFlagsStatus(now.getTime(),
  (season, event) => seasonMoment(now, null, season, eventCards.find((card) => card.dated === event.id)?.ranges?.[0]?.[0]).getTime(), config));

export function adminRoutes(context) {
  const { accounts, bans, profiles, tokens, sessions, matchmaker, xmpp, stomp, settings, network, dataDir, resetTokens, reports, adminAuth, adminHosts } = context;
  const router = express.Router();
  router.use("/admin", createAdminGate({ adminAuth, settings, adminHosts }));
  // The panel's gives, resets and conversions read the build whose data has what they touch; none is the player's own
  // client, so the profiles they open keep their season (builds/context.js onTheServer).
  router.use("/admin", (req, res, next) => onTheServer(next));
  // An account's page and the catalog name items by every build's data (describe.js). Asked for before that is read, they
  // wait for it while the backend goes on answering everyone else.
  router.use(["/admin/api/accounts/:accountId", "/admin/api/catalog"], (req, res, next) => {
    if (templateIndexReady()) return next();
    prepareTemplateIndex().then(() => next(), next);
  });
  // Sign-in attempts from another device, on top of auth.js's per-credential lockout (this PC is exempt).
  const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, message: "Too many sign-in attempts. Please wait a few minutes." });

  const loadIfExists = (accountId, profileId) => (profiles.exists(accountId, profileId) ? profiles.load(accountId, profileId) : null);
  const online = (accountId) => xmpp?.isOnline(accountId) ?? false;
  const sessionsOf = (accountId) => sessions.list()
    .filter((session) => [...session.publicPlayers, ...session.privatePlayers].includes(accountId) || session.ownerId === accountId)
    .map(sessionSummary);

  // What the accounts list shows of an account's profile0, kept until the file changes: loading every account's profile at
  // each opening held the backend's one thread for 6 s with 500 accounts (Core-Backend #580).
  const profileSummaries = new Map();
  function profileSummary(accountId) {
    const stamp = profiles.stamp(accountId, "profile0");
    const kept = profileSummaries.get(accountId);
    if (kept && stamp !== null && kept.stamp === stamp) return kept.summary;
    let profile = null;
    try {
      profile = loadIfExists(accountId, "profile0");
    } catch (error) {
      // One damaged file doesn't keep the dashboard and the list of every other player from opening.
      if (!(error instanceof DamagedJsonError)) throw error;
      profileSummaries.delete(accountId);
      return { level: null, vbucks: 0, tutorialCompleted: false, chapterTwoIntroPlayed: false, zeroCrisisPlayed: false, damaged: error.message };
    }
    const found = {
      level: profile?.stats.attributes.level ?? null,
      vbucks: profile ? sum(profile, currencies[0].templates) : 0,
      tutorialCompleted: profile ? tutorialCompleted(profile) : false,
      // 11.00's Chapter 2 intro seen (events/apollointro.js).
      chapterTwoIntroPlayed: profile?.stats.attributes[introGamePlayedStat] === true,
      // 16.00's Zero Crisis Finale seen (events/zerocrisis.js).
      zeroCrisisPlayed: Boolean(profile?.stats.attributes[forcedIntroPlayedStat])
    };
    // The load itself may have written the profile (its upgrades), so its stamp is taken after it.
    if (profile) profileSummaries.set(accountId, { stamp: profiles.stamp(accountId, "profile0"), summary: found });
    else profileSummaries.delete(accountId);
    return found;
  }

  // The accounts' summaries; an account deleted meanwhile is left out.
  const summaries = async (list) => (await inSlices(list, (account) => (accounts.get(account.id) ? summary(account) : null))).filter(Boolean);

  function summary(account) {
    return {
      id: account.id,
      displayName: account.displayName,
      email: account.email ?? null,
      // The player's own email (#120), which they sign in with; email is the <name>@core.com the game sees.
      contactEmail: account.contactEmail ?? null,
      created: account.created,
      lastLogin: account.lastLogin ?? null,
      // "PC", "PS4" or "PS4 Pro" (accounts/platforms.js); null until the player signs in from the game again.
      platform: account.platform ?? null,
      ...profileSummary(account.id),
      online: online(account.id),
      banned: isActiveBan(account.banned) ? account.banned : null,
      // The Custom Matchmaking permission (#186): the player's party may open a custom matchmaking key.
      customMatchmaking: account.customMatchmaking === true,
      // Parental controls (services/contentcontrols/users.js); the PIN's hash is never sent.
      contentControls: account.contentControls ? {
        enabled: Boolean(account.contentControls.enabled),
        pinGatedPurchasingEnabled: Boolean(account.contentControls.pinGatedPurchasingEnabled),
        ageGate: account.contentControls.ageGate ?? 0,
        rules: account.contentControls.rules ?? {}
      } : null,
      hasPassword: Boolean(account.password),
      isServer: isServerAccountName(account.displayName)
    };
  }

  const inventory = (profile) => Object.entries(profile?.items ?? {})
    .filter(([, item]) => !questIdOf(item))
    .map(([itemId, item]) => ({
      itemId, ...describeItem(item.templateId), quantity: item.quantity, level: item.attributes.level ?? null,
      favorite: Boolean(item.attributes.favorite), squad: item.attributes.squad_id || null, packSource: item.attributes.pack_source ?? null,
      overflow: inOverflow(item)
    }))
    .sort((a, b) => categoryOrder(a.category) - categoryOrder(b.category) || a.name.localeCompare(b.name));

  function details(account) {
    const profile = loadIfExists(account.id, "profile0");
    const stats = profile?.stats.attributes ?? {};
    const level = stats.level ?? 1;
    // Every quest profile0 holds, whatever its state: the tutorial's (Onboarding) and the completed and claimed ones too,
    // which stay in the profile (Core-Backend #216; only a claimed daily quest leaves it, at the next day's rollover, as
    // Epic's did). Its name is the game's (gamedata questnames), its date the last state change (quest_state's
    // last_state_change_time: for a Completed or Claimed quest, when it got there).
    const stateOrder = { Active: 0, Completed: 1, Claimed: 2 };
    const quests = Object.entries(profile?.items ?? {})
      .filter(([, item]) => questIdOf(item))
      .map(([itemId, item]) => {
        const questId = questIdOf(item);
        const quest = getQuest(questId);
        const objectives = (quest?.objectives ?? []).map(({ name, count }) => ({ name, count, progress: item.attributes[`completion_${name}`] ?? 0 }));
        return {
          itemId, questId, name: questName(questId) ?? null, type: quest?.type ?? null, state: item.attributes.quest_state,
          tutorial: quest?.type === "Onboarding", hidden: quest?.hidden === true, stateChanged: item.attributes.last_state_change_time ?? null,
          objectives
        };
      })
      .sort((a, b) => Number(b.tutorial) - Number(a.tutorial) || (stateOrder[a.state] ?? 3) - (stateOrder[b.state] ?? 3)
        || (a.name ?? a.questId).localeCompare(b.name ?? b.questId));
    const record = stats.mission_alert_redemption_record;
    const restItem = profile && Object.values(profile.items).find((item) => item.templateId.toLowerCase() === "quota:restxp");
    const items = inventory(profile);
    const worldItems = inventory(loadIfExists(account.id, "theater0"));
    // profile0's up to 1.2, metadata's from 1.7.2 (profiles/outposts.js).
    const shieldProfile = loadIfExists(account.id, storedCloudSaveProfile((profileId) => profiles.exists(account.id, profileId), (profileId) => profiles.load(account.id, profileId)));

    return {
      ...summary(account),
      homebaseName: stats.homebase?.townName ?? "",
      xp: stats.xp ?? 0,
      maxLevel: maxLevel(),
      xpForLevel: level < maxLevel() ? xpForLevel(level) : null,
      currencies: currencies.map(({ key, label, templates }) => ({ key, label, quantity: sum(profile, templates) })),
      restXp: restItem ? { value: restValue(restItem.attributes), max: restItem.attributes.max_quota ?? 0 } : null,
      missionAlerts: record ? { remaining: alertsRemaining(withQuotaSlots(record)), pending: record.pendingMissionAlertRewards?.items?.length ?? 0 } : null,
      stormShields: stormShields.map((templateId) => {
        const itemId = shieldProfile && findItem(shieldProfile, templateId);
        const info = getItem(templateId);
        return { templateId, name: info?.name ?? templateId, level: itemId ? shieldProfile.items[itemId].attributes.level ?? 0 : null, maxLevel: info?.maxLevel ?? 10 };
      }),
      // The founder's pack edition (profiles/founders.js): the highest Token:FoundersPack_<n> held.
      founders: { edition: profile ? foundersEditionOf(profile) : null, editions: foundersEditions.map(({ edition, name }) => ({ edition, name })) },
      quests,
      items,
      worldItems,
      // The vault ("Inventory n / limit" in the game) and the backpack: what counts toward each limit.
      vault: profile ? vaultState(profile) : null,
      backpack: profile ? backpackState(loadIfExists(account.id, "theater0") ?? { items: {} }, profile) : null,
      storage: inventory(loadIfExists(account.id, "outpost0")),
      // The book profiles' slotted items; their page items are the unlocked pages.
      collectionBook: [...inventory(loadIfExists(account.id, "collection_book_people0")), ...inventory(loadIfExists(account.id, "collection_book_schematics0"))]
        .filter((item) => !item.templateId.toLowerCase().startsWith("collectionbookpage:")),
      // Battle Royale's full locker (profiles/athena.js): what the account holds of every cosmetic and banner.
      locker: fullLockerState(loadIfExists(account.id, "athena"), profile),
      // Battle Royale's season level (profiles/athena.js), once the account has an athena profile.
      battleRoyale: battleRoyaleLevel(loadIfExists(account.id, "athena")),
      sessions: sessionsOf(account.id),
      profiles: profiles.ids(account.id),
      // What an IP or hardware ban from the player page bans (Core-Backend #390): the address of the account's last login or
      // token request, and when Core's launcher last sent its machine's id (the salted hash's start only).
      lastAddress: account.lastAddress ?? null,
      hardware: account.hardware?.hash ? { hash: account.hardware.hash.slice(0, 12), at: account.hardware.at ?? null } : null
    };
  }

  // A ban as the admin panel lists it (#390): the account bans from the accounts, the IP and hardware bans from bans.json.
  const accountBanEntry = (account) => ({ id: `account:${account.id}`, type: "account", value: account.displayName, accountId: account.id,
    displayName: account.displayName, reason: account.banned.reason ?? "", at: account.banned.at ?? null, until: account.banned.until ?? null });
  const banEntry = (ban) => ({ ...ban, value: ban.type === "hardware" ? `${ban.value.slice(0, 12)}…` : ban.value });
  function activeBans() {
    const now = Date.now();
    return [...accounts.list().filter((account) => isActiveBan(account.banned, now)).map(accountBanEntry), ...(bans?.list(now) ?? []).map(banEntry)]
      .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
  }
  // The bans that touch an account: its own, its last address's, its machine's, and the ones made from its page.
  function bansOf(account) {
    const hash = account.hardware?.hash ?? null;
    const own = (bans?.list() ?? []).filter((ban) => ban.accountId === account.id || (ban.type === "ip" && ban.value === account.lastAddress)
      || (ban.type === "hardware" && ban.value === hash));
    return [...(isActiveBan(account.banned) ? [accountBanEntry(account)] : []), ...own.map(banEntry)];
  }
  // Logs out every player account an IP or hardware ban now refuses (their next refresh is refused with the ban).
  function kickBanned(type, value) {
    for (const other of accounts.list()) {
      if (isServerAccountName(other.displayName)) continue;
      if ((type === "ip" && other.lastAddress === value) || (type === "hardware" && other.hardware?.hash === value)) kick(other);
    }
  }

  // The season the profile is in (1.11's Season 2 with its Battle Pass, profiles/seasons.js), with that season's cap.
  function battleRoyaleLevel(athena) {
    const attributes = athena?.stats?.attributes;
    if (!attributes) return null;
    return {
      level: attributes.level ?? 1, xp: attributes.xp ?? 0, maxLevel: inProfileSeason(athena, maxSeasonLevel), season: profileSeason(athena),
      // athena's accountLevel, what the game calls the account level (Arena's minimumAccountLevel check, Core-Backend
      // #545): the season levels of every season played, so setting the season level moves it. Save the World's
      // Commander level (profile0's level, the overview's) is another stat that Battle Royale never reads (#544).
      accountLevel: attributes.accountLevel ?? attributes.level ?? 1,
      ...(profileSeason(athena) > 1 ? { bookLevel: attributes.book_level ?? 1, bookXp: attributes.book_xp ?? 0, bookPurchased: attributes.book_purchased === true,
        // The Battle Pass's XP boosts, in percent (Core-Backend #567, profiles/seasons.js seasonBoostStat).
        matchBoost: attributes.season_match_boost ?? 0, friendMatchBoost: attributes.season_friend_match_boost ?? 0 } : {}),
      // Each season's Battle Pass, for its reset (Core-Backend #201): the profile's season's from its stats, the others'
      // from their records, and the V-Bucks paid Core for it that a reset refunds.
      battlePasses: battlePassSeasons().map((season) => {
        const record = season === profileSeason(athena) ? attributes : athena.coreSeasons?.[season] ?? {};
        const paid = Object.values(athena.coreBattlePassSpend?.[String(season)] ?? {}).reduce((sum, amount) => sum + amount, 0);
        return { season, tier: record.book_level ?? 1, purchased: record.book_purchased === true, paid };
      }),
      // Chapter 2's map discovery (profiles/mapdiscovery.js), in a season that has it.
      ...(mapDiscoveryState(athena) ? { mapDiscovery: mapDiscoveryState(athena) } : {})
    };
  }

  // Runs a change on an account's profiles and answers with its new details. A player in the game gets the change as
  // MCP profile notifications on STOMP, as with the gameserver's commands (services/mcp/profile.js). The events are read
  // once for it, as for a game request (events/events.js holdEvents): each quest given asks which events are over, up to
  // 20 s a quest on 13.20. No handler changes the events' settings.
  function change(handler) {
    return (req, res) => withEventsHeld(() => {
      const account = accounts.get(req.params.accountId);
      if (!account) return notFound(res, req.originalUrl);
      const session = openSession(profiles, account.id);
      const result = handler({ req, res, account, session });
      if (res.headersSent) return;
      session.commit();
      notifyProfiles(context, session);
      res.json({ ...details(account), ...(result && typeof result === "object" ? result : {}) });
    });
  }

  function kick(account) {
    tokens.revokeAccount(account.id);
    xmpp?.kick(account.id);
    stomp?.kick(account.id);
  }

  let cachedPanel = null;
  let cachedEtag = null;
  const getPanelHtml = () => {
    if (!cachedPanel || process.env.NODE_ENV === "development") {
      cachedPanel = fs.readFileSync(panel);
      cachedEtag = `"${crypto.createHash("md5").update(cachedPanel).digest("hex")}"`;
    }
    return { content: cachedPanel, etag: cachedEtag };
  };

  router.get("/admin", (req, res) => {
    const { content, etag } = getPanelHtml();
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("ETag", etag);
    // req.fresh also takes a list of ETags or a weak one (W/"..."), which browsers send back.
    if (req.fresh) {
      return res.status(304).end();
    }
    res.type("html").send(content);
  });
  // Core PS up to v1.05's first tests opened a page of its own here; it gets the panel too.
  router.get("/admin/console", (req, res) => res.redirect(302, "/admin"));
  // Browsers ask for this on any page; the panel has its own icon.
  router.get("/favicon.ico", (req, res) => res.status(204).end());

  // Admin sign-in (Core-Backend #134). createAdminGate (local.js) has already let the request in: this PC always, and
  // another device only with remote admin on and, past these sign-in routes, a session.
  const remoteAdminOn = () => settings?.get?.().remoteAdmin === true && Boolean(adminAuth?.hasUsers());
  // This PC and the owner's credential read everything; a role, what roles.js leaves in.
  const readsAll = (req) => Boolean(req.adminLocal) || req.adminUser?.role === ownerRole;
  const localOnly = (req, res) => {
    if (req.adminLocal) return false;
    sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Admin credentials are managed on the backend's own PC");
    return true;
  };

  router.get("/admin/api/auth/me", (req, res) => {
    const local = Boolean(req.adminLocal);
    const signedIn = Boolean(req.adminSession);
    res.json({
      authenticated: local || signedIn,
      requireAuth: !local && !signedIn,
      hasUsers: adminAuth ? adminAuth.hasUsers() : false,
      remoteAdmin: remoteAdminOn(),
      isLoopback: local,
      user: signedIn ? (readsAll(req) ? req.adminUser : hideFromRole(req.adminUser)) : (local ? { username: "Local", isLocal: true } : null),
      // What a signed-in device may do (roles.js); null for this PC, which may do everything.
      role: !local && signedIn ? adminAuth.roleOf(adminAuth.getUserById(req.adminSession.userId)) : null,
      // A visitor may sign in with a password alone.
      passwordOnly: Boolean(adminAuth?.sharedUser()),
      // A cookie came but its session is gone (signed out elsewhere, password changed, or older than a day).
      sessionExpired: !local && !signedIn && Boolean(extractAdminToken(req))
    });
  });

  router.post("/admin/api/auth/login", loginLimiter, async (req, res) => {
    const { username = "", password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string" || !password || (!username.trim() && !adminAuth?.sharedUser())) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "Username and password are required");
    }
    if (!adminAuth) {
      return sendError(res, 500, "errors.com.epicgames.common.server_error", "Admin auth not configured");
    }
    const result = await adminAuth.verifyCredentials(username, password, getClientIp(req));
    if (!result.success) {
      if (result.lockedOut) {
        res.setHeader("Retry-After", String(result.retryAfter || 900));
        return res.status(429).json({
          errorCode: "errors.com.epicgames.common.throttled",
          errorMessage: result.error,
          retryAfter: result.retryAfter
        });
      }
      return res.status(401).json({
        errorCode: "errors.com.epicgames.common.authentication.authentication_failed",
        errorMessage: result.error,
        ipMismatch: Boolean(result.ipMismatch)
      });
    }
    // A new token on every sign-in, and the one the browser came with (if any) ends: no session fixation.
    const previous = extractAdminToken(req);
    if (previous) adminAuth.revokeSession(previous);
    const session = adminAuth.issueSession(result.user, req.socket.remoteAddress);
    res.setHeader("Set-Cookie", session.cookie);
    res.json({ success: true, token: session.token, user: result.user });
  });

  // Signs this session's credential out everywhere; the shared one, which several visitors use, only here. Only a valid session can do that: who to sign out is never taken
  // from the body, or anyone who reaches the sign-in page could end every admin's sessions.
  router.post("/admin/api/auth/logout", (req, res) => {
    const token = extractAdminToken(req);
    if (adminAuth && token) {
      if (req.adminSession?.userId && !req.adminUser?.shared) adminAuth.revokeUserSessions(req.adminSession.userId);
      adminAuth.revokeSession(token);
    }
    res.setHeader("Set-Cookie", clearSessionCookie());
    res.json({ success: true });
  });

  // Admin credentials: listed to any admin, changed only on this PC (a signed-in device may change its own password).
  // A role sees only its own.
  router.get("/admin/api/admin-users", (req, res) => {
    const all = req.adminLocal || req.adminRole?.id === ownerRole;
    res.json({ users: (adminAuth?.listUsers() ?? []).filter((user) => all || user.id === req.adminSession?.userId), roles: all ? adminAuth?.listRoles() ?? [] : [], areas });
  });

  // This PC's change to the credentials or roles, and what went wrong.
  const onThisPc = (work) => async (req, res) => {
    if (localOnly(req, res)) return;
    if (!adminAuth) return sendError(res, 500, "errors.com.epicgames.common.server_error", "Admin auth not configured");
    try {
      res.json(await work(req));
    } catch (error) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", error.message);
    }
  };
  const roleList = () => ({ roles: adminAuth.listRoles(), areas });
  router.post("/admin/api/admin-users/:id/role", onThisPc((req) => ({ user: adminAuth.setUserRole(req.params.id, req.body?.role) })));
  router.get("/admin/api/admin-roles", onThisPc(roleList));
  router.post("/admin/api/admin-roles", onThisPc((req) => ({ role: adminAuth.saveRole({ name: req.body?.name, areas: req.body?.areas }), ...roleList() })));
  router.post("/admin/api/admin-roles/:id", onThisPc((req) => ({ role: adminAuth.saveRole({ id: req.params.id, name: req.body?.name, areas: req.body?.areas }), ...roleList() })));
  router.delete("/admin/api/admin-roles/:id", onThisPc((req) => {
    adminAuth.deleteRole(req.params.id);
    return roleList();
  }));

  // Core Launcher's Remote admin panel: on or off, and the one password (with its role) a host gives out.
  const remoteAdminState = (req) => {
    const shared = adminAuth.sharedUser();
    const net = network?.settings?.() ?? {};
    return {
      on: remoteAdminOn(), hasPassword: Boolean(shared), role: shared?.role ?? defaultRole, ...roleList(),
      // Off, the backend drops every other device before the panel's own gate (network.js).
      remoteAccess: net.remoteAccess === true, publicAddress: net.publicAddress ?? "", lanAddresses: lanAddresses(), port: req.socket.localPort, path: "/admin"
    };
  };
  router.get("/admin/api/remote-admin", onThisPc(remoteAdminState));
  router.post("/admin/api/remote-admin", onThisPc(async (req) => {
    const { on, password, role } = req.body ?? {};
    if (on !== undefined && typeof on !== "boolean") throw new Error("on must be true or false");
    if (password !== undefined || role !== undefined) await adminAuth.setShared({ password, role });
    if (on === true && !adminAuth.hasUsers()) throw new Error("Set a password first");
    if (on !== undefined) settings.update({ remoteAdmin: on });
    return remoteAdminState(req);
  }));

  router.post("/admin/api/admin-users", async (req, res) => {
    if (localOnly(req, res)) return;
    if (!adminAuth) return sendError(res, 500, "errors.com.epicgames.common.server_error", "Admin auth not configured");
    try {
      const { username, password, allowedIp, role } = req.body ?? {};
      if (allowedIp !== undefined && allowedIp !== null && typeof allowedIp !== "string") throw new Error("Invalid IP address format");
      if (role === ownerRole) throw new Error("Pick one of the roles");
      const user = await adminAuth.addUser({ username, password, allowedIp, role });
      // A credential alone doesn't open the admin to other devices: remoteAdmin stays as the owner set it.
      res.status(201).json({ success: true, user });
    } catch (error) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", error.message);
    }
  });

  router.post("/admin/api/admin-users/:id/password", async (req, res) => {
    if (!req.adminLocal && req.adminSession?.userId !== req.params.id) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Another credential's password is changed on the backend's own PC");
    }
    if (!req.adminLocal && req.adminUser?.shared) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "This password is shared: only the PC that hosts Core can change it");
    }
    if (!adminAuth) return sendError(res, 500, "errors.com.epicgames.common.server_error", "Admin auth not configured");
    try {
      const { newPassword } = req.body ?? {};
      await adminAuth.updatePassword(req.params.id, newPassword);
      res.json({ success: true });
    } catch (error) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", error.message);
    }
  });

  router.post("/admin/api/admin-users/:id/ip", (req, res) => {
    if (localOnly(req, res)) return;
    if (!adminAuth) return sendError(res, 500, "errors.com.epicgames.common.server_error", "Admin auth not configured");
    try {
      const { allowedIp } = req.body ?? {};
      if (allowedIp !== undefined && allowedIp !== null && typeof allowedIp !== "string") throw new Error("Invalid IP address format");
      const user = adminAuth.updateAllowedIp(req.params.id, allowedIp);
      res.json({ success: true, user });
    } catch (error) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", error.message);
    }
  });

  router.delete("/admin/api/admin-users/:id", (req, res) => {
    if (localOnly(req, res)) return;
    if (!adminAuth) return sendError(res, 500, "errors.com.epicgames.common.server_error", "Admin auth not configured");
    try {
      const deleted = adminAuth.deleteUser(req.params.id);
      pins.forget(req.params.id);
      res.json(deleted);
    } catch (error) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", error.message);
    }
  });

  // The Dashboard's pinned settings (pins.js), the signed-in credential's own or this PC's. The overview carries them too,
  // so the panel asks for nothing more.
  const pins = createPinStore(dataDir);
  const pinOwner = (req) => req.adminSession?.userId ?? localOwner;
  const pinIds = (ids) => Array.isArray(ids) && ids.length > 0 && ids.length <= maxPins * 2 && ids.every((id) => typeof id === "string");

  router.get("/admin/api/pins", (req, res) => res.json({ pins: pins.list(pinOwner(req)) }));

  router.post("/admin/api/pins", (req, res) => {
    const pin = pinValue(req.body);
    if (!pin) return invalid(res, "A pin needs a page of the panel, the setting's key and its title");
    const list = pins.add(pinOwner(req), pin);
    if (!list) return invalid(res, `At most ${maxPins} settings can be pinned`);
    res.json({ pins: list });
  });

  router.post("/admin/api/pins/remove", (req, res) => {
    if (!pinIds(req.body?.ids)) return invalid(res, "ids must list the pins to remove");
    res.json({ pins: pins.remove(pinOwner(req), req.body.ids) });
  });

  router.post("/admin/api/pins/order", (req, res) => {
    if (!pinIds(req.body?.ids)) return invalid(res, "ids must list the pins in their new order");
    res.json({ pins: pins.order(pinOwner(req), req.body.ids) });
  });

  // Core's gameservers sign in as accounts too (CoreServer{n}, CoreServer-<PC>-{n}): they aren't players, so the panel's
  // counts, online list, recent logins and account list leave them out (Core-Backend #137).
  const isPlayer = (account) => !isServerAccountName(account.displayName);

  router.get("/admin/api/overview", async (req, res) => {
    const list = accounts.list().filter(isPlayer);
    res.json({
      // The running code's identity (../version.js reads both once at startup): a launcher install that lost its
      // package.json or a release without .git answers null, and the panel shows what it has.
      version: coreVersion, commit: coreCommit,
      startedAt,
      uptimeSeconds: Math.round(process.uptime()),
      node: process.version,
      port: req.socket.localPort,
      dataDir,
      pins: pins.list(pinOwner(req)),
      accounts: list.length,
      banned: list.filter((account) => isActiveBan(account.banned)).length,
      online: (xmpp?.onlineAccounts() ?? []).map(({ accountId, resources }) => ({ accountId, displayName: accounts.get(accountId)?.displayName ?? accountId, resources }))
        .filter(({ displayName }) => !isServerAccountName(displayName)),
      sessions: sessions.list().map(sessionSummary),
      recentLogins: await summaries(list.filter((account) => account.lastLogin).sort((a, b) => b.lastLogin.localeCompare(a.lastLogin)).slice(0, 8))
    });
  });

  router.get("/admin/api/accounts", async (req, res) => {
    const query = String(req.query.search ?? "").trim().toLowerCase();
    const list = await summaries(accounts.list()
      .filter(isPlayer)
      .filter((account) => !query || account.displayName.toLowerCase().includes(query) || account.id.includes(query)
        || (readsAll(req) && account.contactEmail?.includes(query))));
    list.sort((a, b) => (b.lastLogin ?? b.created).localeCompare(a.lastLogin ?? a.created));
    res.json(list);
  });

  router.get("/admin/api/accounts/:accountId", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    res.json(details(account));
  });

  router.get("/admin/api/catalog", (req, res) => {
    res.json({ categories, items: searchCatalog(req.query.search, req.query.category, Math.min(Number(req.query.limit) || 60, 500)), singleGrantCap, singleGrantConfirm });
  });

  // The template ids of a filtered list (?search=, ?category=, the catalog's own filter), for a "select all" past the page the
  // panel shows. At most maxQuestGrant of them; total is how many match.
  router.get("/admin/api/catalog/ids", (req, res) => {
    const all = searchCatalog(req.query.search, req.query.category, Infinity);
    res.json({ total: all.length, templateIds: all.slice(0, maxQuestGrant).map((entry) => entry.templateId) });
  });

  // Kept for scripts: every template id the panel can give.
  router.get("/admin/api/items", (req, res) => {
    res.json(searchCatalog("", "", Infinity).map((entry) => entry.templateId).sort());
  });

  // Give by id (Core-Backend #109): what a template id the admin typed is. A Battle Royale cosmetic is the newest build's
  // with Battle Royale that has it (it goes to the locker); anything else is known when some build's data has it.
  // A template no build has is given only with force, as a plain item in the profile its type belongs in.
  const templatePattern = /^[A-Za-z][A-Za-z0-9_]*:[^\s:]+$/;
  const malformed = (res, templateId) => invalid(res, `${templateId ? `"${templateId}"` : "An empty id"} isn't a template id: write it as Type:name, e.g. Hero:hid_constructor_007hw_sr_t01`);
  const isCosmeticType = (type) => type.toLowerCase().startsWith("athena");
  // The newest build with Battle Royale whose locker has the cosmetic, and its id as that build spells it.
  const lockerCosmeticOf = (templateId) => [...battleRoyaleBuilds].reverse()
    .map((build) => ({ build, templateId: inBuild(build, () => giveableCosmeticId(templateId)) })).find((found) => found.templateId);
  const anyCosmetic = (templateId) => battleRoyaleBuilds.some((build) => inBuild(build, () => Object.keys(athenaCosmetics())
    .some((id) => id.toLowerCase() === templateId.toLowerCase())));
  const forcedProfileId = (type) => (isCosmeticType(type) ? "athena" : isWorldType(type) ? "theater0" : "profile0");
  // Collection book pages, from Cert's data when it has the page, else the newest build's that has it.
  const pageBuild = (name) => [certBuild, ...dataBuilds.filter((build) => build !== certBuild).sort((a, b) => Number(b) - Number(a))]
    .find((build) => inBuild(build, () => isBookPage(name)));

  // ?templateId=: whether a grant knows the template ({known, item}: its catalog entry), or where force would put it
  // ({known: false, profileId}). The panel asks before giving a template no build has.
  router.get("/admin/api/catalog/lookup", (req, res) => {
    const templateId = String(req.query.templateId ?? "").trim();
    if (!templatePattern.test(templateId)) return malformed(res, templateId);
    const [type, name] = templateId.split(":");
    const other = (item) => res.json({ known: true, item: { templateId, name: templateId, category: "other", single: false, builds: null, ...item } });
    if (isCosmeticType(type)) {
      const cosmetic = lockerCosmeticOf(templateId);
      if (cosmetic) {
        const [described] = inBuild(cosmetic.build, () => describeCosmetics([cosmetic.templateId]));
        const first = battleRoyaleBuilds.find((build) => inBuild(build, () => giveableCosmeticId(templateId)));
        return other({ templateId: cosmetic.templateId, name: described.name, builds: `${versionOf(first)}+` });
      }
      if (anyCosmetic(templateId)) return other({});
    } else if (type.toLowerCase() === "collectionbookpage") {
      if (pageBuild(name)) return other({ name: `Collection book page ${name}` });
      return invalid(res, `Unknown collection book page ${name}`);
    } else if (knownTemplate(templateId)) {
      return res.json({ known: true, item: catalogEntry(templateId) });
    }
    res.json({ known: false, templateId, profileId: forcedProfileId(type) });
  });

  // Gives an item the normal way, so quests that wait on it move on too. {templateId, quantity, force}: any template some
  // build's data has, checked and given with that build's data (describe.js knownTemplate); with force, one none has.
  router.post("/admin/api/accounts/:accountId/grant", change(({ req, res, session }) => {
    const templateId = String(req.body?.templateId ?? "").trim();
    const quantity = Number(req.body?.quantity ?? 1);
    const force = req.body?.force === true;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1_000_000) return invalid(res, "Quantity must be 1 to 1000000");
    return giveTemplate(session, res, templateId, quantity, force);
  }));

  // Gives one template the normal way (the /grant route's work, which the quest grant below runs for each quest): answers
  // {granted} or, after sending the refusal itself, nothing.
  function giveTemplate(session, res, templateId, quantity, force) {
    if (!templatePattern.test(templateId)) return malformed(res, templateId);
    const [type, name] = templateId.split(":");
    const unknown = () => invalid(res, `Unknown item ${templateId}: no build's game data has it, so the game may not know it. Give it with force to add it anyway`);

    if (isCosmeticType(type)) {
      const cosmetic = lockerCosmeticOf(templateId);
      if (!cosmetic && anyCosmetic(templateId)) return invalid(res, `${templateId} is never a locker item`);
      if (!cosmetic && !force) return unknown();
      const given = inBuild(cosmetic?.build ?? battleRoyaleBuilds.at(-1), () => grantCosmetic(session, cosmetic?.templateId ?? templateId, { force: !cosmetic, builtIn: true }));
      return { granted: given ? 1 : 0 };
    }
    // The Battle Pass's XP boost tokens add to the athena stats the game reads, as a Battle Pass tier gives them (#567).
    if (seasonBoostStat(templateId)) {
      const athena = loadIfExists(session.accountId, "athena");
      if (!athena) return invalid(res, "The account has no Battle Royale profile yet: it's made when they first play Battle Royale");
      if (profileSeason(athena) < 2) return invalid(res, "Season 1 has no Battle Pass XP boosts: the profile is in Season 1");
      addSeasonBoost(session, templateId, quantity);
      return { granted: 1 };
    }
    if (type.toLowerCase() === "collectionbookpage") {
      const build = pageBuild(name);
      if (!build) return invalid(res, `Unknown collection book page ${name}`);
      return inBuild(build, () => ({ granted: grant(session, templateId, quantity).length }));
    }

    const known = knownTemplate(templateId);
    if (!known) {
      if (!force) return unknown();
      const profileId = forcedProfileId(type);
      if (profileId === "theater0" && Object.keys(session.profile("theater0").profile.items).length >= worldStackCap) {
        return invalid(res, `The backpack already holds ${worldStackCap} stacks, the most it can`);
      }
      return { granted: 1, forced: grantPlainItem(session, profileId, templateId, quantity) };
    }
    // The checks and the grant read the data of the build a grant of it uses (Cert's when Cert has it).
    return inBuild(known.build, () => {
      const info = getItem(known.templateId);
      if (isSingleItem(known.templateId) && quantity > singleGrantCap) {
        return invalid(res, `${describeItem(known.templateId).name} is kept one per item: give at most ${singleGrantCap} at a time`);
      }
      // bNeverPersisted items (ability ammo, quest pickups) only exist in a zone; the game never saves one to a profile.
      if (info?.neverPersisted) return invalid(res, `${known.templateId} only exists in a zone and is never kept in a profile`);
      // The world inventory holds at most 512 stacks (profiles/vault.js); past that the game keeps nothing.
      if (info?.profile === "theater") {
        const theater = session.profile("theater0").profile;
        const needed = worldStacksNeeded(theater, known.templateId, quantity);
        const stacks = Object.keys(theater.items).length;
        if (stacks + needed > worldStackCap) return invalid(res, `That needs ${needed} new backpack stacks; the backpack holds ${stacks} of at most ${worldStackCap}`);
      }
      return { granted: grant(session, known.templateId, quantity).length };
    });
  }

  // Quests to give several at once (Core-Backend, CoreV2 #494): {templateIds: ["Quest:...", ...]}, each given as /grant
  // gives one (quests start active, one the account holds is left as it is, a quest waiting on another moves on). Every id
  // is checked first, so one that's wrong gives nothing. GET /admin/api/catalog/ids names the ids of a filtered list.
  router.post("/admin/api/accounts/:accountId/grant-quests", change(({ req, res, session }) => {
    const requested = [...new Set((Array.isArray(req.body?.templateIds) ? req.body.templateIds : [])
      .map((templateId) => (typeof templateId === "string" ? templateId.trim() : "")).filter(Boolean))];
    if (!requested.length || requested.length > maxQuestGrant) return invalid(res, `Pick 1 to ${maxQuestGrant} quests to give`);
    const notQuests = requested.filter((templateId) => !templatePattern.test(templateId) || templateId.split(":")[0].toLowerCase() !== "quest");
    if (notQuests.length) return invalid(res, `${notQuests.slice(0, 5).join(", ")} ${notQuests.length === 1 ? "isn't" : "aren't"} quests (Quest:name)`);
    const unknown = requested.filter((templateId) => !knownTemplate(templateId));
    if (unknown.length) return invalid(res, `No build's game data has ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? ` and ${unknown.length - 5} more` : ""}`);
    const held = new Set(Object.values(session.profile("profile0").profile.items).map((item) => item.templateId.toLowerCase()));
    let granted = 0;
    let alreadyHeld = 0;
    let notGiven = 0;
    for (const templateId of requested) {
      if (held.has(templateId.toLowerCase())) { alreadyHeld++; continue; }
      const result = giveTemplate(session, res, templateId, 1, false);
      if (res.headersSent) return;
      if (result?.granted) granted++; else notGiven++;
    }
    return { questGrant: { requested: requested.length, granted, alreadyHeld, notGiven } };
  }));

  // {key, quantity}: sets one of the panel's balances (V-Bucks, skill points…) to exactly quantity.
  router.post("/admin/api/accounts/:accountId/currency", change(({ req, res, session }) => {
    const currency = currencies.find((entry) => entry.key === req.body?.key);
    const quantity = Number(req.body?.quantity);
    if (!currency) return invalid(res, `Unknown balance ${req.body?.key}`);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1_000_000_000) return invalid(res, "The amount must be 0 to 1000000000");
    const tracker = session.profile("profile0");
    for (const [itemId, item] of Object.entries(tracker.profile.items)) {
      if (currency.templates.some((templateId) => templateId.toLowerCase() === item.templateId.toLowerCase())) tracker.removeItem(itemId);
    }
    if (quantity > 0) grantItem(session, currency.setAs ?? currency.templates[0], quantity);
  }));

  // {level}: the account level, at its start (no XP into it); rest XP takes the level's cap and rate.
  router.post("/admin/api/accounts/:accountId/level", change(({ req, res, session }) => {
    const level = Number(req.body?.level);
    if (!Number.isInteger(level) || level < 1 || level > maxLevel()) return invalid(res, `The level must be 1 to ${maxLevel()}`);
    const tracker = session.profile("profile0");
    tracker.setStat("level", level);
    tracker.setStat("xp", 0);
    levelRest(session, level);
  }));

  // {profileId, itemId, quantity?, level?}
  router.post("/admin/api/accounts/:accountId/items/update", change(({ req, res, session }) => {
    const { profileId = "profile0", itemId, quantity, level } = req.body ?? {};
    if (!profileIds.includes(profileId)) return invalid(res, `Unknown profile ${profileId}`);
    const tracker = session.profile(profileId);
    const item = tracker.profile.items[itemId];
    if (!item) return invalid(res, `No item ${itemId}`);
    if (quantity !== undefined) {
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1_000_000_000) return invalid(res, "The quantity must be 0 to 1000000000");
      if (quantity === 0) return void tracker.removeItem(itemId);
      tracker.setQuantity(itemId, quantity);
    }
    if (level !== undefined) {
      const cap = describeItem(item.templateId).maxLevel ?? 50;
      if (!Number.isInteger(level) || level < 0 || level > cap) return invalid(res, `The level must be 0 to ${cap}`);
      tracker.setItemAttribute(itemId, "level", level);
    }
  }));

  // A weapon or trap schematic's perks (Core-Backend #288): its slots, each with its perk and the perks the Perk
  // Recombobulator allows there (profiles/alterations.js perkChoices), read with the newest build that has the perk tables
  // (4.2's). POST {itemId, slot, alteration} sets one slot's perk to one of those.
  const perkBuild = () => Object.keys(buildVersions).findLast((build) => /^\d+$/.test(build) && inBuild(build, hasAlterationData));
  const perkRarities = { Handmade: "Common", Ordinary: "Uncommon", Sturdy: "Rare", Quality: "Epic", Fine: "Legendary" };
  const describePerk = (alteration) => {
    const info = alteration ? getItem(alteration) : undefined;
    return { alteration, name: info?.name ?? alteration, rarity: perkRarities[info?.rarity] ?? info?.rarity ?? "", section: perkSection(alteration) };
  };
  router.get("/admin/api/accounts/:accountId/items/:itemId/perks", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    const build = perkBuild();
    if (!build) return invalid(res, "No build Core knows has perk tables");
    const item = openSession(profiles, account.id).profile("profile0").profile.items[req.params.itemId];
    if (!item) return invalid(res, `No item ${req.params.itemId}`);
    const slots = inBuild(build, () => perkChoices(item)?.map((slot) => ({
      ...slot, current: slot.current ? describePerk(slot.current) : null, choices: slot.choices.map(describePerk)
    })));
    if (!slots) return invalid(res, `${describeItem(item.templateId).name} has no perks`);
    // allChoices: every perk of the build, for "all perks" (the admin may override the loadout's rules, #293).
    const allChoices = inBuild(build, () => allPerks().map(describePerk));
    res.json({ itemId: req.params.itemId, templateId: item.templateId, name: describeItem(item.templateId).name, level: item.attributes?.level ?? 1, slots, allChoices });
  });

  router.post("/admin/api/accounts/:accountId/items/perks", change(({ req, res, session }) => {
    const { itemId, slot, alteration, any = false } = req.body ?? {};
    if (typeof itemId !== "string" || typeof alteration !== "string") return invalid(res, "Choose an item and a perk");
    const build = perkBuild();
    if (!build) return invalid(res, "No build Core knows has perk tables");
    const error = inBuild(build, () => setPerk(session.profile("profile0"), itemId, slot, alteration, { any: any === true }));
    if (error) return invalid(res, error);
  }));

  // {profileId, itemId}
  router.post("/admin/api/accounts/:accountId/items/remove", change(({ req, res, session }) => {
    const { profileId = "profile0", itemId } = req.body ?? {};
    if (!profileIds.includes(profileId)) return invalid(res, `Unknown profile ${profileId}`);
    const tracker = session.profile(profileId);
    if (!tracker.profile.items[itemId]) return invalid(res, `No item ${itemId}`);
    tracker.removeItem(itemId);
  }));

  // {profileId, templateId, keep = 0}: removes the copies of a template past the first keep, for an account given too
  // many (#34). Items in a squad stay (the game would find an empty slot); favourites go after the rest, and items in
  // the vault's overflow first. Answers with removed and kept counts.
  router.post("/admin/api/accounts/:accountId/items/remove-template", change(({ req, res, session }) => {
    const { profileId = "profile0", templateId, keep = 0 } = req.body ?? {};
    if (!profileIds.includes(profileId)) return invalid(res, `Unknown profile ${profileId}`);
    if (typeof templateId !== "string" || !templateId) return invalid(res, "Choose a template");
    if (!Number.isInteger(keep) || keep < 0) return invalid(res, "keep must be 0 or more");
    const tracker = session.profile(profileId);
    const copies = Object.entries(tracker.profile.items)
      .filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase() && !questIdOf(item));
    if (!copies.length) return invalid(res, `No ${templateId} in ${profileId}`);
    const rank = ([, item]) => (item.attributes?.squad_id ? 3 : item.attributes?.favorite ? 2 : inOverflow(item) ? 0 : 1);
    // Kept first: squad members, favourites, then the oldest (profile order), overflow last.
    const order = copies.map((entry, index) => ({ entry, index })).sort((a, b) => rank(b.entry) - rank(a.entry) || a.index - b.index);
    const removable = order.slice(keep).filter(({ entry }) => !entry[1].attributes?.squad_id);
    for (const { entry: [itemId] } of removable) tracker.removeItem(itemId);
    return { removed: removable.length, kept: copies.length - removable.length };
  }));

  // {itemId, action: complete | claim}. A quest is moved on the way the game moves it. There's no taking one out: the
  // game never does, and the quest line hangs on each one (Core-Backend #368: a removed quest stopped what came after it).
  router.post("/admin/api/accounts/:accountId/quests", change(({ req, res, session }) => {
    const { itemId, action } = req.body ?? {};
    const tracker = session.profile("profile0");
    const item = tracker.profile.items[itemId];
    if (!item || !questIdOf(item)) return invalid(res, `No quest ${itemId}`);
    if (action === "complete") {
      if (item.attributes.quest_state === "Active") completeQuest(session, itemId);
    } else if (action === "claim") {
      if (item.attributes.quest_state === "Active") completeQuest(session, itemId);
      if (tracker.profile.items[itemId]?.attributes.quest_state === "Completed") claimQuest(session, itemId);
    } else {
      return invalid(res, `Unknown quest action ${action}`);
    }
  }));

  // Save the World's main quests (mainquests.js), asked for when the panel shows them; {questId, action: give | complete |
  // completeTo} answers with the account, mainQuestsChanged (how many main quests it gave or finished) and mainQuestsLeft of
  // mainQuestsTotal (what completeTo hasn't come to: ask again until it is 0).
  router.get("/admin/api/accounts/:accountId/main-quests", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    res.json(mainQuests(account, loadIfExists(account.id, "profile0")));
  });
  router.post("/admin/api/accounts/:accountId/main-quests", change(({ req, res, session, account }) => {
    const { changed, left, total, error } = changeMainQuest(session, account, req.body?.questId, req.body?.action);
    if (error) return invalid(res, error);
    return { mainQuestsChanged: changed, mainQuestsLeft: left, mainQuestsTotal: total };
  }));

  // {templateId, level}: a storm shield's core, made if the player has none yet; its level counts defenses won.
  router.post("/admin/api/accounts/:accountId/storm-shield", change(({ req, res, session, account }) => {
    const { templateId, level } = req.body ?? {};
    const info = getItem(String(templateId ?? ""));
    if (info?.class !== "FortOutpostItemDefinition") return invalid(res, `No storm shield ${templateId}`);
    if (!Number.isInteger(level) || level < (info.minLevel ?? 0) || level > (info.maxLevel ?? 10)) {
      return invalid(res, `The level must be ${info.minLevel ?? 0} to ${info.maxLevel ?? 10}`);
    }
    const tracker = session.profile(storedCloudSaveProfile((profileId) => session.hasProfile(profileId), (profileId) => session.profile(profileId).profile));
    createOutpost(session, account.id, info.templateId, tracker);
    tracker.setItemAttribute(findItem(tracker.profile, info.templateId), "level", level);
  }));

  // {edition: 1-5}: raises the account's founder's pack edition (Standard, Deluxe, Super Deluxe, Limited, Ultimate) with
  // each missing edition's rewards quest, and the hero bundles of Limited and Ultimate; an edition can't be lowered.
  router.post("/admin/api/accounts/:accountId/founders", change(({ req, res, session }) => {
    const { error, granted } = setFoundersEdition(session, Number(req.body?.edition));
    if (error) return invalid(res, error);
    return { granted };
  }));

  // Battle Royale's full locker (Core-Backend #97): every cosmetic and banner of any build that the account lacks, and
  // taking back what that gave. Answers with how many were given or taken. What only Core's bookkeeping noted (which
  // items the panel gave) is saved even when no item changed.
  const lockerChange = (run) => change(({ session }) => {
    const result = run(session);
    for (const profileId of ["athena", "profile0"]) profiles.save(session.profile(profileId).profile);
    return result;
  });
  // 🟡 Core's cap on a set XP boost; Epic's passes went to a few hundred percent at most.
  const maxSeasonBoost = 100_000;
  // {level}: Battle Royale's season level (Core-Backend #106), at its start, with its chase rewards.
  // The level is the season's the profile is in (profiles/seasons.js), its rewards that season's.
  router.post("/admin/api/accounts/:accountId/battle-royale-level", change(({ req, res, session, account }) => {
    const level = Number(req.body?.level);
    const athena = loadIfExists(account.id, "athena");
    if (!athena) return invalid(res, "The account has no Battle Royale profile yet: it's made when they first play Battle Royale");
    const top = inProfileSeason(athena, maxSeasonLevel);
    if (!Number.isInteger(level) || level < 1 || level > top) return invalid(res, `The season level must be 1 to ${top}`);
    inProfileSeason(athena, () => setSeasonLevel(session, level));
  }));
  // {matchBoost, friendMatchBoost}: the Battle Pass's XP boosts (percent) in the profile's season, set exactly (Core-Backend
  // #567); either may be left out. Boost tokens an older panel gave as profile0 items, which the game never read, go.
  router.post("/admin/api/accounts/:accountId/battle-royale-boosts", change(({ req, res, session, account }) => {
    const athena = loadIfExists(account.id, "athena");
    if (!athena) return invalid(res, "The account has no Battle Royale profile yet: it's made when they first play Battle Royale");
    if (profileSeason(athena) < 2) return invalid(res, "Season 1 has no Battle Pass XP boosts: the profile is in Season 1");
    const boosts = [["matchBoost", "season_match_boost"], ["friendMatchBoost", "season_friend_match_boost"]]
      .filter(([key]) => req.body?.[key] !== undefined && req.body?.[key] !== "").map(([key, stat]) => [stat, Number(req.body[key])]);
    if (!boosts.length) return invalid(res, "Give matchBoost or friendMatchBoost");
    if (boosts.some(([, value]) => !Number.isInteger(value) || value < 0 || value > maxSeasonBoost)) return invalid(res, `An XP boost must be 0 to ${maxSeasonBoost}%`);
    const tracker = session.profile("athena");
    for (const [stat, value] of boosts) tracker.setStat(stat, value);
    const stray = session.profile("profile0");
    for (const [itemId, item] of Object.entries(stray.profile.items)) {
      if (seasonBoostTemplateIds.includes(item.templateId.toLowerCase())) stray.removeItem(itemId);
    }
  }));
  // {season}: the season's Battle Pass back to before the player bought it (Core-Backend #201, battlepass/reset.js), the
  // profile's own season when none is named. Answers with what was taken back and refunded.
  router.post("/admin/api/accounts/:accountId/battle-pass/reset", change(({ req, res, session, account }) => {
    const athena = loadIfExists(account.id, "athena");
    if (!athena) return invalid(res, "The account has no Battle Royale profile yet: it's made when they first play Battle Royale");
    const season = req.body?.season === undefined || req.body?.season === "" ? profileSeason(athena) : Number(req.body.season);
    if (!battlePassSeasons().includes(season)) {
      return invalid(res, `Season ${req.body?.season ?? season} has no Battle Pass: pick one of ${battlePassSeasons().join(", ")}`);
    }
    const battlePassReset = resetBattlePass(session, season);
    // What only Core's bookkeeping holds (the season records, the rewards given, the purchases) is saved even when no item changed.
    for (const profileId of ["athena", "profile0"]) profiles.save(session.profile(profileId).profile);
    return { battlePassReset };
  }));
  // The full locker's styles too (Core-Backend #335): every style of its cosmetics, any build's, on the cosmetics the
  // account holds once the locker is given; Remove granted takes them off what stays in the locker.
  router.post("/admin/api/accounts/:accountId/locker/grant-all", lockerChange((session) => ({ granted: { ...grantFullLocker(session), styles: grantLockerStyles(session) } })));
  router.post("/admin/api/accounts/:accountId/locker/remove-granted", lockerChange((session) => ({ removed: { ...removeFullLocker(session), styles: removeLockerStyles(session) } })));

  // Battle Royale cosmetics one by one (Core-Backend #108): a build's locker cosmetics, of every type, with which the
  // account owns, and giving some of them. Profiles are shared by every build, so the panel names the build whose
  // cosmetics it shows and gives, one with Battle Royale (detect.js battleRoyaleBuilds), and a cosmetic that build's game
  // data hasn't is refused. The backend doesn't record which build a player last played, so the default is the newest.
  // A grant is for good, as a purchase is (profiles/athena.js grantCosmetic): the full locker's Remove granted keeps it.
  const cosmeticBuilds = battleRoyaleBuilds.map((build) => ({ build, version: versionOf(build) }));
  const cosmeticBuild = (value) => {
    const build = String(value ?? "").trim() || battleRoyaleBuilds.at(-1);
    return battleRoyaleBuilds.includes(build) ? build : null;
  };
  const notBattleRoyaleBuild = (res, value) => invalid(res, `${value} isn't a build with Battle Royale: pick one of ${cosmeticBuilds
    .map(({ build, version }) => `${build} (${version})`).join(", ")}`);

  // Whether a cosmetic has styles (Core-Backend #315), for the Styles button: the chosen build's data names them, or, as the
  // styles window does for a build without, the newest build that names them.
  const styledIdsOf = new Map();
  const hasStyles = (build, templateId) => [build, ...[...battleRoyaleBuilds].reverse().filter((other) => other !== build)].some((candidate) => {
    if (!styledIdsOf.has(candidate)) styledIdsOf.set(candidate, inBuild(candidate, styledCosmeticIds));
    return styledIdsOf.get(candidate).has(templateId.toLowerCase());
  });

  router.get("/admin/api/accounts/:accountId/cosmetics", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    const build = cosmeticBuild(req.query.build);
    if (!build) return notBattleRoyaleBuild(res, req.query.build);
    const athena = loadIfExists(account.id, "athena");
    const held = new Set(Object.values(athena?.items ?? {}).map((item) => item.templateId.toLowerCase()));
    const all = inBuild(build, () => describeCosmetics(giveableCosmetics())
      .map((cosmetic) => ({ ...cosmetic, owned: held.has(cosmetic.templateId.toLowerCase()) && holdsOnBuild(athena, cosmetic.templateId) })));
    const type = String(req.query.type ?? "");
    const words = String(req.query.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    // owned=true (the locker's Owned only, #283): only the cosmetics the account owns, so none past the limit are missed.
    const ownedOnly = req.query.owned === "true" || req.query.owned === "1";
    const matches = all.filter((cosmetic) => !type || cosmetic.type === type)
      .filter((cosmetic) => !ownedOnly || cosmetic.owned)
      .filter((cosmetic) => words.every((word) => [cosmetic.name, cosmetic.templateId, cosmetic.type, cosmetic.rarity].some((text) => text.toLowerCase().includes(word))));
    res.json({
      build, version: versionOf(build), builds: cosmeticBuilds, hasProfile: Boolean(athena),
      types: [...new Set(all.map((cosmetic) => cosmetic.type))],
      total: all.length, owned: all.filter((cosmetic) => cosmetic.owned).length, matches: matches.length,
      showItemImages: showItemImages(settings),
      items: matches.slice(0, Math.min(Number(req.query.limit) || 120, 1000)).map((cosmetic) => ({ ...cosmetic, hasStyles: hasStyles(build, cosmetic.templateId) }))
    });
  });

  // {build, templateIds}: gives the account those of the build's cosmetics it lacks; one it owns is left as it is.
  router.post("/admin/api/accounts/:accountId/cosmetics/grant", change(({ req, res, session }) => {
    const build = cosmeticBuild(req.body?.build);
    if (!build) return notBattleRoyaleBuild(res, req.body?.build);
    const version = versionOf(build);
    const requested = (Array.isArray(req.body?.templateIds) ? req.body.templateIds : [req.body?.templateId])
      .map((templateId) => (typeof templateId === "string" ? templateId.trim() : "")).filter(Boolean);
    if (!requested.length || requested.length > 1000) return invalid(res, "Pick 1 to 1000 cosmetics to give");
    const unknown = requested.filter((templateId) => !inBuild(build, () => giveableCosmeticId(templateId)));
    if (unknown.length) return invalid(res, `${version} has no locker cosmetic ${unknown.join(", ")}: give only cosmetics that build has`);
    return inBuild(build, () => {
      const granted = [];
      const alreadyOwned = [];
      for (const templateId of new Set(requested.map(giveableCosmeticId))) {
        if (ownsCosmetic(session, templateId)) alreadyOwned.push(templateId);
        else if (grantCosmetic(session, templateId, { builtIn: true })) granted.push(templateId);
      }
      return { cosmeticGrant: { build, version, granted, alreadyOwned } };
    });
  }));

  // Give all item shop cosmetics (Core-Backend #163): every cosmetic the item shop has sold (each season's history and the
  // custom shop's lists, store/itemshop.js soldCosmeticIds) that is a locker cosmetic in any build's data, as the full
  // locker gives (accounts are shared by every build), not the build picked above. Given as the full locker's are, so
  // Remove granted takes them back (Remove selected takes any one). What only Core's bookkeeping noted is saved even when
  // no item changed.
  router.post("/admin/api/accounts/:accountId/cosmetics/grant-shop", change(({ session }) => {
    const shopGrant = grantShopCosmetics(session, soldCosmeticIds(settings?.get?.()?.itemShop));
    profiles.save(session.profile("athena").profile);
    return { shopGrant };
  }));

  // {build, templateIds}: takes those of the build's cosmetics the account owns out of its locker (Core-Backend #159), the
  // slots showing one back to their default (profiles/athena.js removeLockerCosmetic). A starter or an earned cosmetic
  // would come back, so it stays and the answer says why; with giveAllCosmetics on every one would, so none is taken.
  router.post("/admin/api/accounts/:accountId/cosmetics/remove", change(({ req, res, session }) => {
    const build = cosmeticBuild(req.body?.build);
    if (!build) return notBattleRoyaleBuild(res, req.body?.build);
    const version = versionOf(build);
    const requested = (Array.isArray(req.body?.templateIds) ? req.body.templateIds : [req.body?.templateId])
      .map((templateId) => (typeof templateId === "string" ? templateId.trim() : "")).filter(Boolean);
    if (!requested.length || requested.length > 1000) return invalid(res, "Pick 1 to 1000 cosmetics to remove");
    const unknown = requested.filter((templateId) => !inBuild(build, () => giveableCosmeticId(templateId)));
    if (unknown.length) return invalid(res, `${version} has no locker cosmetic ${unknown.join(", ")}: remove only cosmetics that build has`);
    if (!session.hasProfile("athena")) return invalid(res, "The account has no Battle Royale profile yet, so it owns no cosmetics to remove");
    if (session.settings?.giveAllCosmetics) {
      return invalid(res, "giveAllCosmetics is on (config.json): every cosmetic is given back to every account, so none can be removed");
    }
    return inBuild(build, () => {
      const removed = [];
      const notOwned = [];
      const kept = [];
      for (const templateId of new Set(requested.map(giveableCosmeticId))) {
        const result = removeLockerCosmetic(session, templateId);
        if (result.removed) removed.push(templateId);
        else if (result.kept) kept.push({ templateId, reason: result.kept });
        else notOwned.push(templateId);
      }
      // What only Core's bookkeeping noted (the full locker's and the blanket grant's lists) is saved even when no item changed.
      profiles.save(session.profile("athena").profile);
      return { cosmeticRemoval: { build, version, removed, notOwned, kept } };
    });
  }));

  // A cosmetic's styles by hand (Core-Backend #305): the channels and owned options of an item the account holds, as the
  // locker's Edit Styles reads them (profiles/variants.js). The build's data names the channels of the cosmetics with
  // styles (4.0 on); the newest build that names them is used when the chosen build doesn't, and any other is typed in.
  const styledCosmetic = (build, value) => {
    const typed = String(value ?? "").trim();
    return { typed, templateId: (typed && inBuild(build, () => giveableCosmeticId(typed))) || typed };
  };
  const styleChannelsOf = (build, templateId) => {
    for (const candidate of [build, ...[...battleRoyaleBuilds].reverse().filter((other) => other !== build)]) {
      const channels = inBuild(candidate, () => dataStyleChannels(templateId));
      if (channels.length) return { channels, build: candidate, version: versionOf(candidate) };
    }
    return { channels: [], build: null, version: null };
  };
  // originalOwner (Core-Backend #335): for an outfit whose first buyers have styles of their own (the Skull Trooper,
  // profiles/challenges.js originalOwnerStyles), whether the account is one, and why: the build whose item shop sold it
  // (profiles/origins.js; none noted for a cosmetic bought before purchases were, or given) or the admin's mark.
  const originalOwnerOf = (athena, item) => {
    if (!item || !hasOriginalOwnerStyles(item.templateId)) return null;
    const { season } = originalOwnerStyles.find(({ outfit }) => outfit.toLowerCase() === item.templateId.toLowerCase());
    const shopBuild = shopBuildOf(athena, item.templateId);
    return {
      season, original: isOriginalOwner(athena, item.templateId, season), marked: markedOriginalOwner(athena, item.templateId),
      shopBuild, shopVersion: shopBuild ? versionOf(shopBuild) : null, shopSeason: shopSeasonOf(athena, item.templateId)
    };
  };
  const stylesPayload = (build, athena, templateId) => {
    const itemId = athena ? heldItemId(athena, templateId) : undefined;
    const item = itemId ? athena.items[itemId] : null;
    return {
      build, version: versionOf(build), templateId: item?.templateId ?? templateId, owned: Boolean(item),
      name: inBuild(build, () => describeCosmetics([item?.templateId ?? templateId]))[0]?.name ?? templateId,
      variants: Array.isArray(item?.attributes?.variants) ? item.attributes.variants : [],
      data: styleChannelsOf(build, item?.templateId ?? templateId),
      originalOwner: originalOwnerOf(athena, item)
    };
  };

  router.get("/admin/api/accounts/:accountId/cosmetics/styles", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    const build = cosmeticBuild(req.query.build);
    if (!build) return notBattleRoyaleBuild(res, req.query.build);
    const { typed, templateId } = styledCosmetic(build, req.query.templateId);
    if (!typed) return invalid(res, "Name the cosmetic, e.g. AthenaCharacter:CID_115_Athena_Commando_M_CarbideBlue");
    res.json(stylesPayload(build, loadIfExists(account.id, "athena"), templateId));
  });

  // {build, templateId, styles: [{channel, tags, active}], remove}: owns (or with remove, takes off) those styles on the
  // account's item of that cosmetic. The item's revision change reaches the client at its next QueryProfile, and a player
  // in the game at once (change: MCP profile notifications).
  router.post("/admin/api/accounts/:accountId/cosmetics/styles", change(({ req, res, session }) => {
    const build = cosmeticBuild(req.body?.build);
    if (!build) return notBattleRoyaleBuild(res, req.body?.build);
    const { typed, templateId } = styledCosmetic(build, req.body?.templateId);
    if (!typed) return invalid(res, "Name the cosmetic whose styles to change");
    if (!session.hasProfile("athena")) return invalid(res, "The account has no Battle Royale profile yet: give the cosmetic first");
    const itemId = heldItemId(session.profile("athena").profile, templateId);
    if (!itemId) return invalid(res, `${typed} isn't in the account's locker: give it first, then add its styles`);
    const asked = Array.isArray(req.body?.styles) ? req.body.styles : [];
    if (!asked.length || asked.length > maxStyleChannels) return invalid(res, `Give 1 to ${maxStyleChannels} style channels`);
    const styles = [];
    for (const entry of asked) {
      const channel = styleTag(entry?.channel);
      if (!channel) return invalid(res, `${entry?.channel ?? "(none)"} isn't a style channel: letters, digits, _ and -, e.g. Material or Progressive`);
      const list = Array.isArray(entry?.tags) ? entry.tags : String(entry?.tags ?? "").split(/[\s,]+/);
      const typedTags = list.map((tag) => String(tag ?? "").trim()).filter(Boolean);
      const tags = [...new Set(typedTags.map(styleTag))];
      if (!typedTags.length || tags.includes(null)) {
        return invalid(res, `${channel}: give the styles as tags of letters, digits, _ and -, e.g. Mat1, Mat2 or Stage1`);
      }
      if (tags.length > maxStyleOptions) return invalid(res, `${channel}: at most ${maxStyleOptions} styles a channel`);
      const active = entry?.active === undefined || entry?.active === "" ? undefined : styleTag(entry.active);
      if (active === null) return invalid(res, `${channel}: ${entry.active} isn't a style tag`);
      styles.push({ channel, tags, active });
    }
    const remove = req.body?.remove === true;
    // A style the season's tiers gave stays, as it would come back (Core-Backend #332); so does an original owner's (#335).
    const result = inBuild(build, () => editItemStyles(session, itemId, styles,
      { remove, earnedTokens: [...givenVariantTokens(session.profile("athena").profile), ...originalOwnerTokens(session.profile("athena").profile)] }));
    const athena = session.profile("athena").profile;
    return { styleChange: { ...result, remove, ...stylesPayload(build, athena, athena.items[itemId].templateId) } };
  }));

  // {build, templateId, original}: marks the account's item of an outfit as bought at its first release, or takes the
  // mark off (Core-Backend #335; off for every account until an admin sets it). For an account that bought the outfit
  // before purchases were noted, which nothing in its profile tells from a later owner. The styles the rule then gives
  // come at once, and the ones it no longer gives go (profiles/athena.js settleOriginalOwnerMark). What only Core's
  // bookkeeping holds is saved even when no item changed.
  router.post("/admin/api/accounts/:accountId/cosmetics/original-owner", change(({ req, res, session }) => {
    const build = cosmeticBuild(req.body?.build);
    if (!build) return notBattleRoyaleBuild(res, req.body?.build);
    const { typed, templateId } = styledCosmetic(build, req.body?.templateId);
    if (!typed) return invalid(res, "Name the outfit to mark");
    if (typeof req.body?.original !== "boolean") return invalid(res, "original must be true or false");
    if (!hasOriginalOwnerStyles(templateId)) return invalid(res, `${typed} has no styles for its original owners`);
    if (!session.hasProfile("athena")) return invalid(res, "The account has no Battle Royale profile yet: give the cosmetic first");
    const athena = session.profile("athena").profile;
    const itemId = heldItemId(athena, templateId);
    if (!itemId) return invalid(res, `${typed} isn't in the account's locker: give it first, then mark it`);
    const changed = markOriginalOwner(athena, athena.items[itemId].templateId, req.body.original);
    const styles = settleOriginalOwnerMark(session);
    profiles.save(athena);
    return { originalOwnerChange: { changed, ...styles, ...stylesPayload(build, athena, athena.items[itemId].templateId) } };
  }));

  router.post("/admin/api/accounts/:accountId/skip-tutorial", change(({ session }) => skipTutorial(session)));

  // 11.00's Chapter 2 intro plays again at the account's next launch (events/apollointro.js): common_core's
  // intro_game_played cleared.
  router.post("/admin/api/accounts/:accountId/chapter-two-intro/reset", change(({ session }) => {
    const tracker = session.profile("profile0");
    if (tracker.profile.stats.attributes[introGamePlayedStat] === true) tracker.setStat(introGamePlayedStat, false);
  }));

  // 16.00's Zero Crisis Finale plays again at the account's next launch (events/zerocrisis.js): common_core's forced_intro_played cleared.
  router.post("/admin/api/accounts/:accountId/zero-crisis/reset", change(({ session }) => {
    const tracker = session.profile("profile0");
    if (tracker.profile.stats.attributes[forcedIntroPlayedStat]) tracker.setStat(forcedIntroPlayedStat, "");
  }));

  // {season}: Chapter 2's map discovery fogged again (profiles/mapdiscovery.js), the profile's own season when none is
  // named. Answers with how many discovered places were cleared.
  router.post("/admin/api/accounts/:accountId/map-discovery/reset", change(({ req, res, session, account }) => {
    const athena = loadIfExists(account.id, "athena");
    if (!athena) return invalid(res, "The account has no Battle Royale profile yet: it's made when they first play Battle Royale");
    const season = req.body?.season === undefined || req.body?.season === "" ? profileSeason(athena) : Number(req.body.season);
    if (!mapDiscoverySeasons().includes(season)) {
      return invalid(res, `Season ${req.body?.season ?? season} has no map discovery: pick one of ${mapDiscoverySeasons().join(", ")}`);
    }
    return { mapDiscoveryReset: resetMapDiscovery(session, season) };
  }));

  // Today's mission alert quota back to full.
  router.post("/admin/api/accounts/:accountId/mission-alerts/reset", change(({ session }) => {
    const tracker = session.profile("profile0");
    const record = withQuotaSlots(tracker.profile.stats.attributes.mission_alert_redemption_record ?? emptyAlertRecord());
    // The per-category claims of 1.7.2 and later and 2.2's (profiles/alerts.js) too, whichever builds' shapes the record has.
    tracker.setStat("mission_alert_redemption_record", clearedAlertRecord(record));
  }));

  // Rest XP back to its cap.
  router.post("/admin/api/accounts/:accountId/rest-xp/refill", change(({ session }) => {
    restBalance(session);
    const tracker = session.profile("profile0");
    const itemId = findItem(tracker.profile, "Quota:restxp");
    const item = tracker.profile.items[itemId];
    tracker.setItemAttribute(itemId, "current_value", item.attributes.max_quota ?? 0);
    tracker.setItemAttribute(itemId, "last_mod_time", new Date().toISOString());
  }));

  // {profiles: [ids] | "all"}: the profiles start over from the defaults; the player is logged out so the game reloads.
  router.post("/admin/api/accounts/:accountId/reset", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    // "all" is every profile the account has: athena, collections, creative and the other theaters too.
    const everything = req.body?.profiles === "all";
    const wanted = everything ? profiles.ids(account.id) : req.body?.profiles;
    if (!everything && (!Array.isArray(wanted) || !wanted.length || !wanted.every((profileId) => profileIds.includes(profileId)))) {
      return invalid(res, `Choose profiles from ${profileIds.join(", ")} or "all"`);
    }
    kick(account);
    for (const profileId of wanted) profiles.remove(account.id, profileId);
    res.json(details(account));
  });

  // Logs the player out everywhere: tokens revoked, XMPP and STOMP closed. The game returns to the login screen.
  router.post("/admin/api/accounts/:accountId/kick", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    kick(account);
    res.json(details(account));
  });

  // {reason, type, hours, address, allowPrivate} (Core-Backend #390): bans the player's account (type "account", the
  // default, as before), the address they last logged in from or the one given (type "ip"), or the machine Core's launcher
  // last logged them in from (type "hardware"). hours: a timed ban's length (the panel's hours or days), none for a
  // permanent ban. A private (LAN or VPN) address needs allowPrivate; loopback and this PC's own addresses are refused
  // (accounts/bans.js checkBanAddress). Everyone the ban refuses is logged out.
  router.post("/admin/api/accounts/:accountId/ban", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    const type = req.body?.type ?? "account";
    if (!banTypes.includes(type)) return invalid(res, `type must be one of ${banTypes.join(", ")}`);
    const until = banUntil(req.body?.hours);
    if (until === undefined) return invalid(res, `hours must be a whole number from 1 to ${maxBanHours}, or empty for a permanent ban`);
    const reason = String(req.body?.reason ?? "").trim().slice(0, 200);
    const length = until ? untilText({ until }) : " permanently";

    if (type === "account") {
      // A permanent ban is saved as it always was, {reason, at}.
      accounts.setBan(account, { reason, at: new Date().toISOString(), ...(until ? { until } : {}) });
      kick(account);
      log("Core", `Banned the account ${account.displayName}${length}${reason ? `: ${reason}` : ""} (admin panel)`);
      return res.json(details(account));
    }
    if (!bans) return invalid(res, "This backend keeps no IP or hardware bans");
    if (isServerAccountName(account.displayName)) return invalid(res, "A gameserver account can only get an account ban");

    if (type === "ip") {
      const given = req.body?.address ?? account.lastAddress;
      if (!given) return invalid(res, `No address is recorded for ${account.displayName} yet (it is kept from their next login). Type the address to ban.`);
      const checked = checkBanAddress(given);
      if (checked.problem) return invalid(res, checked.problem);
      if (checked.warning && req.body?.allowPrivate !== true) {
        return sendError(res, 409, "errors.com.core.admin.private_address", `${checked.warning} Confirm to ban it anyway.`);
      }
      const ban = bans.add({ type, value: checked.address, reason, until, accountId: account.id, displayName: account.displayName });
      kickBanned("ip", checked.address);
      log("Core", `Banned the IP address ${checked.address} (${account.displayName}'s)${length}${reason ? `: ${reason}` : ""} (admin panel)`);
      return res.json({ ...details(account), ban: banEntry(ban), warning: checked.warning ?? null });
    }

    const hash = account.hardware?.hash;
    if (!hash) {
      return invalid(res, `No hardware ID is recorded for ${account.displayName}: they haven't logged in through a Core launcher that sends one (v1.0.74 or later).`);
    }
    const ban = bans.add({ type, value: hash, reason, until, accountId: account.id, displayName: account.displayName });
    kickBanned("hardware", hash);
    log("Core", `Banned the PC ${account.displayName} last logged in from (hardware ${hash.slice(0, 12)}…)${length}${reason ? `: ${reason}` : ""} (admin panel)`);
    res.json({ ...details(account), ban: banEntry(ban) });
  });

  // Whether an address may be IP banned, and the warning for a private one (#390), before the panel asks to confirm.
  router.get("/admin/api/bans/address", (req, res) => res.json(checkBanAddress(req.query.address)));

  // The bans in force (#390), every one or (accountId) those that touch one account.
  router.get("/admin/api/bans", (req, res) => {
    if (req.query.accountId === undefined) return res.json(activeBans());
    const account = accounts.get(String(req.query.accountId));
    if (!account) return notFound(res, req.originalUrl);
    res.json(bansOf(account));
  });

  // {id}: lifts a ban from the list ("account:<accountId>" for an account ban).
  router.post("/admin/api/bans/unban", (req, res) => {
    const id = String(req.body?.id ?? "");
    if (id.startsWith("account:")) {
      const account = accounts.get(id.slice("account:".length));
      if (!account?.banned) return notFound(res, req.originalUrl);
      accounts.setBan(account, null);
      log("Core", `Unbanned the account ${account.displayName} (admin panel)`);
      return res.json({ unbanned: id });
    }
    const ban = bans?.remove(id);
    if (!ban) return notFound(res, req.originalUrl);
    log("Core", `Lifted the ${ban.type === "ip" ? `IP ban of ${ban.value}` : `hardware ban of ${ban.value.slice(0, 12)}…`}${ban.displayName ? ` (${ban.displayName})` : ""} (admin panel)`);
    res.json({ unbanned: id });
  });

  // {allowed}: grants or takes back the Custom Matchmaking permission (Core-Backend #186, matchmaking/service.js).
  router.post("/admin/api/accounts/:accountId/custom-matchmaking", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (typeof req.body?.allowed !== "boolean") return invalid(res, "allowed must be true or false");
    accounts.setCustomMatchmaking(account, req.body.allowed);
    res.json(details(account));
  });

  // Clears the player's parental controls and PIN (a forgotten PIN): the account goes back to no controls.
  router.post("/admin/api/accounts/:accountId/content-controls/clear", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    accounts.setContentControls(account, null);
    res.json(details(account));
  });

  router.post("/admin/api/accounts/:accountId/unban", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (account.banned) log("Core", `Unbanned the account ${account.displayName} (admin panel)`);
    accounts.setBan(account, null);
    res.json(details(account));
  });

  // {confirm: displayName}: removes the account and everything saved for it.
  router.post("/admin/api/accounts/:accountId/delete", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (req.body?.confirm !== account.displayName) return invalid(res, `Type the account name (${account.displayName}) to confirm`);
    // Its friends see it go offline while its connections are still there: once closed, they have no friends to tell.
    for (const friend of context.friends?.accepted(account.id) ?? []) xmpp?.contactsChanged(account.id, friend, false);
    kick(account);
    const listedBy = context.friends?.forget(account.id) ?? [];
    accounts.remove(account);
    for (const friend of listedBy) xmpp?.notify(friend, "com.epicgames.friends.core.apiobjects.FriendRemoval", { accountId: account.id, reason: "DELETED" });
    res.json({ deleted: account.id });
  });

  // Admin password reset: sets or replaces the password for any player account.
  router.post("/admin/api/accounts/:accountId/password/reset", async (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    const newPassword = String(req.body?.newPassword ?? "").trim();
    const error = validatePassword(newPassword);
    if (error) return invalid(res, error);
    await accounts.setPassword(account, newPassword);
    kick(account);
    res.json(details(account));
  });

  // {email}: links the player's own email (#120), replacing any linked before; an empty one unlinks it.
  router.post("/admin/api/accounts/:accountId/email", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (isServerAccountName(account.displayName)) return invalid(res, "Dedicated server accounts don't sign in with an email");
    try {
      accounts.setContactEmail(account, String(req.body?.email ?? ""));
    } catch (error) {
      if (!(error instanceof EmailError)) throw error;
      return sendError(res, error.taken ? 409 : 400,
        error.taken ? "errors.com.epicgames.account.email_already_linked" : "errors.com.epicgames.common.invalid_parameter", error.message);
    }
    res.json(details(account));
  });

  function portalUrl(req) {
    const net = network?.settings?.() ?? {};
    const res = network?.resolution?.() ?? {};
    const port = network?.listening?.port || req.socket?.localPort || 5595;
    const protocol = req.protocol || "http";

    // Behind an https reverse proxy the portal is where the proxy serves it.
    const proxied = httpsProxied(req);
    if (proxied) return `https://${proxied.host}/register`;
    const publicHost = net.publicAddress ? (res.address || net.publicAddress) : (res.address || null);
    if (publicHost) {
      return `${protocol}://${publicHost}:${port}/register`;
    }
    return `${protocol}://${req.get("host")}/register`;
  }

  function resetPasswordUrl(req, token) {
    const net = network?.settings?.() ?? {};
    const res = network?.resolution?.() ?? {};
    const port = network?.listening?.port || req.socket?.localPort || 5595;
    const protocol = req.protocol || "http";

    const proxied = httpsProxied(req);
    if (proxied) return `https://${proxied.host}/reset-password?token=${token}`;
    const publicHost = net.publicAddress ? (res.address || net.publicAddress) : (res.address || null);
    if (publicHost) {
      return `${protocol}://${publicHost}:${port}/reset-password?token=${token}`;
    }
    return `${protocol}://${req.get("host")}/reset-password?token=${token}`;
  }

  // Admin generates a single-use, 24-hour Password Reset Link for an account
  router.post("/admin/api/accounts/:accountId/password-reset-link", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (!resetTokens?.createToken) return invalid(res, "Reset token service not available");
    const entry = resetTokens.createToken(account);
    res.json({
      success: true,
      token: entry.token,
      url: resetPasswordUrl(req, entry.token),
      expiresAt: entry.expiresAt
    });
  });

  // Trusted Hosting IPs (Core-Backend #125, network.js allowsHosting): the other PCs whose gameservers may host for this
  // backend, by the IP their connections come from.
  const getHostingIps = (req, res) => {
    const current = settings?.get?.() ?? {};
    res.json({ allowedHostingIps: current.allowedHostingIps ?? defaultHostingIps });
  };
  const addHostingIp = (req, res) => {
    const ip = String(req.body?.ip ?? "").trim();
    if (!ip) return invalid(res, "IP address is required");
    if (!hostingIp(ip)) return invalid(res, `${ip.slice(0, 64)} isn't an IP address (an IPv4 address such as 203.0.113.10, or an IPv6 address)`);
    if ((settings?.get?.().allowedHostingIps ?? []).length >= maxHostingIps) return invalid(res, `At most ${maxHostingIps} hosting IPs can be listed`);
    const updated = settings?.addHostingIp?.(ip) ?? settings?.get?.();
    res.json({ allowedHostingIps: updated.allowedHostingIps });
  };
  const removeHostingIp = (req, res) => {
    const ip = decodeURIComponent(req.params.ip).trim();
    const updated = settings?.removeHostingIp?.(ip) ?? settings?.get?.();
    res.json({ allowedHostingIps: updated.allowedHostingIps });
  };
  router.get("/admin/api/sessions/hosting-ips", getHostingIps);
  router.get("/admin/api/settings/hosting-ips", getHostingIps);
  router.post("/admin/api/sessions/hosting-ips", addHostingIp);
  router.post("/admin/api/settings/hosting-ips", addHostingIp);
  router.delete("/admin/api/sessions/hosting-ips/:ip", removeHostingIp);
  router.delete("/admin/api/settings/hosting-ips/:ip", removeHostingIp);

  // Every pack the Extra packs card lists (#563): its season, the known builds that can offer it (store/currency.js
  // extraPackBuilds, from each build's game data, which doesn't change while the backend runs) and whether it is on.
  const extraPackBuildsOf = new Map();
  const extraPackList = (on) => extraPacks().map((offer) => {
    if (!extraPackBuildsOf.has(offer.offerId)) extraPackBuildsOf.set(offer.offerId, extraPackBuilds(offer, Object.keys(buildVersions)));
    return {
      offerId: offer.offerId,
      title: offer.title,
      season: offer.season,
      seasonName: seasonName(offer.season),
      realMoney: offer.currencyCode === "USD",
      builds: extraPackBuildsOf.get(offer.offerId).map((changelist) => ({ changelist, version: buildVersions[changelist] })),
      enabled: on[offer.offerId] === true
    };
  });

  // The builds the Allowed Builds card offers (Core-Backend #164): Core's known ones, oldest first, then other builds.
  const knownBuilds = () => [...Object.entries(buildVersions).map(([changelist, version]) => ({ changelist, version })),
    { changelist: otherBuilds, version: null }];

  // Get current server settings
  router.get("/admin/api/settings", (req, res) => {
    const current = settings?.get?.() ?? {};
    const net = network?.settings?.() ?? {};
    const resInfo = network?.resolution?.() ?? {};
    res.json({
      ...current,
      knownBuilds: knownBuilds(),
      publicAddress: net.publicAddress ? (resInfo.address || net.publicAddress) : (resInfo.address || null),
      portalUrl: portalUrl(req),
      // The Vivox emulator's SIP port (vivox/service.js), null while it isn't running.
      vivoxSipPort: context.vivox?.sipPort?.() ?? null
    });
  });

  // How many players are online and how many wait for a place (services/fortnite/loginqueue.js).
  router.get("/admin/api/login-queue", (req, res) => res.json(context.loginQueue.status()));

  // What may play on Party Royale's screens: the build's programmes and the videos folder's files; and the car radio's stations and music.
  router.get("/admin/api/party-royale", (req, res) => {
    res.json({ screens: partyRoyaleScreens.map(({ id, name }) => ({ id, name })), shows: settings?.get?.().partyRoyaleShows ?? null, videos: partyRoyaleVideos(dataDir),
      stations: radioStations, music: musicFiles(dataDir) });
  });

  // One of Epic's videos for Creative's TV, from what the admin pasted (?text=, its id or a link to it): what the panel fills in, and whether Epic's CDN has it.
  router.get("/admin/api/party-royale/epic-video", async (req, res) => {
    const id = epicVideoId(req.query.text);
    if (!id) return invalid(res, "This is neither a video ID nor a link to Epic's video site");
    res.json({ ...epicVideoEntry(id), there: await epicVideoThere(id, context.config?.videoUpstream) });
  });

  // Why the game can't play a host's video, or null. An .m3u8's parts are files of their own.
  const videoProblem = async (video, check = checkPartyRoyaleVideo) => {
    if (!/^https?:/i.test(video)) return check(dataDir, video).problem;
    return /\.mp4$/.test(new URL(video).pathname) ? videoAddressProblem(video, context.config?.askVideoSite) : null;
  };

  // Update server settings
  router.post("/admin/api/settings", async (req, res) => {
    if (!settings?.update) return invalid(res, "Settings store not available");
    if (req.body?.remoteAdmin !== undefined) {
      // Opening the admin to other devices, or closing it, is this PC's call alone.
      if (!req.adminLocal) return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Remote admin is switched on the backend's own PC");
      if (typeof req.body.remoteAdmin !== "boolean") return invalid(res, "remoteAdmin must be true or false");
      if (req.body.remoteAdmin && !adminAuth?.hasUsers()) return invalid(res, "Add an admin credential before allowing admin from other devices");
    }
    const hosts = req.body?.allowedHostingIps;
    if (hosts !== undefined && (!Array.isArray(hosts) || hosts.length > maxHostingIps || !hosts.every(hostingIp))) {
      return invalid(res, `allowedHostingIps must be a list of at most ${maxHostingIps} IP addresses`);
    }
    if (req.body?.sidebarWidth !== undefined && req.body.sidebarWidth !== null && sidebarWidthValue(req.body.sidebarWidth) === undefined) {
      return invalid(res, `sidebarWidth must be null (the default) or a number of pixels, kept from ${minSidebarWidth} to ${maxSidebarWidth}`);
    }
    if (req.body?.allowedBuilds !== undefined && allowedBuildList(req.body.allowedBuilds) === undefined) {
      return invalid(res, "allowedBuilds must be null (every build) or a list of at least one build Core knows, by changelist or version, or \"other\"");
    }
    if (req.body?.creatorPayoutPercent !== undefined && payoutPercentValue(req.body.creatorPayoutPercent) === undefined) {
      return invalid(res, "creatorPayoutPercent must be a whole number from 0 to 100");
    }
    if (req.body?.creatorTwitchPrimePacks !== undefined && typeof req.body.creatorTwitchPrimePacks !== "boolean") {
      return invalid(res, "creatorTwitchPrimePacks must be true or false");
    }
    // Party Royale's screens (PongooDev/CoreV2#1162, services/content/partyroyale.js).
    if (req.body?.partyRoyaleShows !== undefined) {
      const shows = partyRoyaleShowsValue(req.body.partyRoyaleShows, settings.get().partyRoyaleShows);
      if (!shows) return invalid(res, "Pick a file of the videos folder, or give an http:// or https:// address on the internet that ends in .mp4 or .m3u8 (small letters)");
      for (const { id, name } of partyRoyaleScreens) {
        const { show, video } = req.body.partyRoyaleShows[id] === undefined || shows[id].show !== "video" ? {} : shows[id];
        const problem = show ? await videoProblem(video) : null;
        if (problem) return invalid(res, `${name}: ${problem}`);
      }
    }
    // The host's own music on the car radio (#606, services/content/radiostations.js).
    if (req.body?.radioMusic !== undefined) {
      if (!radioMusicValue(req.body.radioMusic)) return invalid(res, "Pick a file of the videos folder, or give an http:// or https:// address on the internet that ends in .mp4 or .m3u8 (small letters)");
      for (const [id, music] of Object.entries(radioMusicValue(req.body.radioMusic))) {
        const problem = await videoProblem(music, checkMusicFile);
        if (problem) return invalid(res, `${radioStations.find((station) => station.id === id).name}: ${problem}`);
      }
    }
    // Creative's TV (PongooDev/CoreV2#1226, services/content/creativevideos.js).
    if (req.body?.creativeVideos !== undefined) {
      const videos = creativeVideosValue(req.body.creativeVideos);
      if (!videos) {
        return invalid(res, creativeVideosProblem(req.body.creativeVideos));
      }
      // One whose file is gone since doesn't keep the others from being saved.
      const known = new Set((settings.get().creativeVideos ?? []).map(({ id, video }) => `${id} ${video}`));
      for (const { id, video } of videos.filter((entry) => !known.has(`${entry.id} ${entry.video}`))) {
        const problem = await videoProblem(video);
        if (problem) return invalid(res, `${id}: ${problem}`);
      }
    }
    // The host's own items in Creative (#612, events/creativeownitems.js).
    const ownItems = req.body?.creativeItems;
    if (ownItems !== undefined && !ownItemsValue(ownItems)) {
      const wrong = Array.isArray(ownItems) && ownItems.length <= maxOwnItems ? ownItems.find((name) => !ownItemName(name)) : undefined;
      return invalid(res, typeof wrong === "string" ? `"${wrong.slice(0, 80)}" isn't an item name. One looks like WID_Boss_Midas` : `creativeItems must be a list of at most ${maxOwnItems} item names`);
    }
    // The creators themselves change through /admin/api/creators.
    if (req.body?.creators !== undefined) return invalid(res, "Change the creators with /admin/api/creators");
    // Community Choice's outfits (store/communityvotes.js): what the custom shop can sell, spelled as the data does.
    let voteOutfits = req.body?.communityVoteOutfits;
    if (voteOutfits !== undefined && voteOutfits !== null) {
      if (!communityVoteOutfitsValue(voteOutfits)) {
        return invalid(res, `communityVoteOutfits must be null or up to ${maxCommunityVoteOutfits} different outfits, each [templateId, price] with a price from 1 to ${bundleLimits.maxPrice} V-Bucks`);
      }
      const unknown = voteOutfits.find(([id]) => !customShopItemId(id));
      if (unknown) return invalid(res, `The shop can't sell ${unknown[0].slice(0, 80)}`);
      voteOutfits = voteOutfits.map(([id, price]) => [customShopItemId(id), price]);
    }
    if (req.body?.giftingDailyLimit !== undefined && giftingDailyLimitValue(req.body.giftingDailyLimit) === undefined) {
      return invalid(res, `giftingDailyLimit must be "epic", "none" or a whole number from 1 to ${maxGiftingDailyLimit}`);
    }
    if (req.body?.crewMonth !== undefined && !crewMonthValue(req.body.crewMonth)) {
      return invalid(res, `crewMonth must be "calendar" or the month of a set: ${crewSets.map(({ month }) => month).join(", ")}`);
    }
    // Extra packs (#563): { offerId: true or false } of known packs, or null for none.
    const extra = req.body?.extraPacks;
    if (extra !== undefined && extra !== null) {
      const known = new Set(extraPacks().map(({ offerId }) => offerId));
      if (typeof extra !== "object" || Array.isArray(extra) || !Object.entries(extra).every(([offerId, on]) => known.has(offerId) && typeof on === "boolean")) {
        return invalid(res, "extraPacks must be null or { offerId: true or false } of the packs /admin/api/shop lists");
      }
    }
    const problem = accessProblem(req.body);
    if (problem) return invalid(res, problem);
    const before = settings.get().maintenance;
    const updated = settings.update({
      requirePassword: req.body?.requirePassword,
      allowRegistration: req.body?.allowRegistration,
      showItemImages: req.body?.showItemImages,
      allowAutoRegistration: req.body?.allowAutoRegistration,
      requireHardwareId: req.body?.requireHardwareId,
      requireNewLauncher: req.body?.requireNewLauncher,
      defaultFoundersAccess: req.body?.defaultFoundersAccess,
      remoteAdmin: req.body?.remoteAdmin,
      seasonalEvents: req.body?.seasonalEvents,
      battleRoyaleVbucks: req.body?.battleRoyaleVbucks,
      battleRoyaleRewards: req.body?.battleRoyaleRewards,
      structureLimit: req.body?.structureLimit,
      structureLimits: req.body?.structureLimits,
      cheats: req.body?.cheats,
      cheatAccounts: req.body?.cheatAccounts,
      maintenance: req.body?.maintenance,
      loginQueue: req.body?.loginQueue,
      alwaysAllowed: req.body?.alwaysAllowed,
      creatorNames: req.body?.creatorNames,
      creatorPayoutPercent: req.body?.creatorPayoutPercent,
      creatorTwitchPrimePacks: req.body?.creatorTwitchPrimePacks,
      hideEmptyEventsTab: req.body?.hideEmptyEventsTab,
      matchmakingGatherSeconds: req.body?.matchmakingGatherSeconds,
      warmupSeconds: req.body?.warmupSeconds,
      lateJoin: req.body?.lateJoin,
      bots: req.body?.bots,
      regionFallback: req.body?.regionFallback,
      vbuckPacks: req.body?.vbuckPacks,
      vivoxVoice: req.body?.vivoxVoice,
      gifting: req.body?.gifting,
      giftingFriendDays: req.body?.giftingFriendDays,
      giftingDailyLimit: req.body?.giftingDailyLimit,
      giftingBattlePass: req.body?.giftingBattlePass,
      giftingYourself: req.body?.giftingYourself,
      storeCurrency: req.body?.storeCurrency,
      crewMonth: req.body?.crewMonth,
      giftingOriginalDates: req.body?.giftingOriginalDates,
      purchaseMode: req.body?.purchaseMode,
      communityVote: req.body?.communityVote,
      communityVoteOutfits: voteOutfits,
      twitchPrimePack: req.body?.twitchPrimePack,
      builtInEmotes: req.body?.builtInEmotes,
      exclusiveItems: req.body?.exclusiveItems,
      unreleasedIslands: req.body?.unreleasedIslands,
      hiddenCreativeItems: req.body?.hiddenCreativeItems,
      creativeWeapons: req.body?.creativeWeapons,
      creativeItems: req.body?.creativeItems,
      extraPacks: req.body?.extraPacks,
      chapterTwoIntro: req.body?.chapterTwoIntro,
      zeroCrisisIntro: req.body?.zeroCrisisIntro,
      superchargedXp: req.body?.superchargedXp,
      creativeEarlyAccess: req.body?.creativeEarlyAccess,
      radioOlderStreams: req.body?.radioOlderStreams,
      radioMusic: req.body?.radioMusic,
      partyRoyaleShows: req.body?.partyRoyaleShows,
      creativeVideos: req.body?.creativeVideos,
      matchStartCountdown: req.body?.matchStartCountdown,
      matchStartBufferSeconds: req.body?.matchStartBufferSeconds,
      serverRegions: req.body?.serverRegions,
      allowedHostingIps: req.body?.allowedHostingIps,
      allowedBuilds: req.body?.allowedBuilds,
      sidebarWidth: req.body?.sidebarWidth
    });
    context.maintenance?.changed(before);
    const net = network?.settings?.() ?? {};
    const resInfo = network?.resolution?.() ?? {};
    res.json({
      ...updated,
      knownBuilds: knownBuilds(),
      publicAddress: net.publicAddress ? (resInfo.address || net.publicAddress) : (resInfo.address || null),
      portalUrl: portalUrl(req)
    });
  });

  // The host's own items in Creative (#612): the versions that have each.
  router.get("/admin/api/creative-items", async (req, res) => {
    res.json({ items: await ownItemVersions(settings.get().creativeItems ?? []), max: maxOwnItems });
  });

  function getNewsPayload() {
    const current = settings?.get?.() ?? {};
    const configNews = context.config?.battleRoyaleNews;
    const configLogin = context.config?.loginMessage;
    const configSubgame = context.config?.subgameSelect;
    // Core's default texts, today's or an earlier one, saved as if they were the host's, are shown as the default they are.
    const ownNews = newsEntries(current.battleRoyaleNews ?? configNews).every(isDefaultBattleRoyaleNews) ? null : current.battleRoyaleNews ?? configNews;
    const savedLogin = current.loginMessage ?? configLogin ?? null;
    const ownLogin = savedLogin && isDefaultLoginMessage(savedLogin) ? null : savedLogin;
    const battleRoyaleNewsEnabled = (typeof current.battleRoyaleNewsEnabled === "boolean")
      ? current.battleRoyaleNewsEnabled
      : (typeof context.config?.battleRoyaleNewsEnabled === "boolean"
        ? context.config.battleRoyaleNewsEnabled
        : (context.config?.battleRoyaleNews !== false));
    const loginMessageEnabled = (typeof current.loginMessageEnabled === "boolean")
      ? current.loginMessageEnabled
      : (typeof context.config?.loginMessageEnabled === "boolean"
        ? context.config.loginMessageEnabled
        : (context.config?.loginMessage !== false));

    return {
      battleRoyaleNewsEnabled,
      loginMessageEnabled,
      lobbyNotice: current.lobbyNotice ?? context.config?.lobbyNotice ?? { enabled: false, title: "", body: "" },
      // The region ids a region-only notice can name (#541): the client's UQosRegionManager::GetRegionId values.
      noticeRegions: serverRegionCodes,
      maxNoticeRegions,
      // The lobby news as entries (#542), whichever shape the settings keep, and the Creative lobby's news (#543).
      battleRoyaleNewsEntries: newsEntries(ownNews).map((entry) => (isDefaultBattleRoyaleNews(entry) ? { ...entry, ...defaultBattleRoyaleNews } : entry)),
      creativeNews: newsEntries(current.creativeNews ?? context.config?.creativeNews),
      maxNewsEntries,
      custom: {
        battleRoyaleNews: ownNews,
        loginMessage: ownLogin,
        subgameSelect: {
          saveTheWorld: current.subgameSelect?.saveTheWorld ?? configSubgame?.saveTheWorld ?? null,
          battleRoyale: current.subgameSelect?.battleRoyale ?? configSubgame?.battleRoyale ?? null
        }
      },
      defaults: {
        battleRoyaleNewsEnabled: true,
        loginMessageEnabled: true,
        battleRoyaleNews: defaultBattleRoyaleNews,
        loginMessage: defaultLoginMessage,
        subgameSelect: defaultSubgameSelect
      },
      battleRoyaleNews: ownNews ?? defaultBattleRoyaleNews,
      loginMessage: ownLogin ?? defaultLoginMessage,
      subgameSelect: current.subgameSelect ?? configSubgame ?? defaultSubgameSelect,
      // The mode select tiles' pictures (4.0+, #260): each playlist with Epic's picture and the host's own ("" for none).
      playlistImages: playlistImageModes().map((mode) => ({ ...mode, custom: customPlaylistImages(current)[mode.playlistName] ?? "" })),
      // How each build draws the news picture (#343), shown next to the upload, and the upload's limits.
      newsImageSizes,
      newsImageLimits: { maxBytes: maxNewsImageBytes, maxPixels: maxNewsImagePixels }
    };
  }

  const customPlaylistImages = (current) => current.playlistImages ?? context.config?.playlistImages ?? {};
  // Every upload the settings still use (the news picture and the playlists'), which pruning keeps.
  // The uploads still in use: the news picture, the mode select tiles' and the in-game events' pictures (#336).
  // The Creative lobby's featured creations' pictures (#453, admin/creative.js) too.
  const usedImages = (current) => [...newsEntries(current?.battleRoyaleNews).map((entry) => entry.image),
    ...newsEntries(current?.creativeNews).map((entry) => entry.image), ...Object.values(current?.playlistImages ?? {}),
    ...customShowdownImages(context.tournaments), ...(Array.isArray(current?.creativeFeatures) ? current.creativeFeatures : []).map((ad) => ad?.image),
    // The published islands' pictures (PongooDev/CoreV2#1087, admin/creative.js).
    ...(context.islandLinks?.list?.() ?? []).map((link) => link.imageUrl)];

  // In-game news, login messages, and mode select screen text
  router.get("/admin/api/news", (req, res) => {
    res.json(getNewsPayload());
  });

  // A requested season (?season=): one of the Battle Royale seasons, else Season 1.
  const requestedSeasonOf = (value) => battleRoyaleSeasons.find((entry) => String(entry.season) === String(value))?.season ?? 1;

  function getShopPayload(requestedSeason = 1) {
    const now = new Date();
    const config = settings?.get?.()?.itemShop ?? { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7 };
    const s = requestedSeasonOf(requestedSeason);
    // Season 3's shop as 3.6's data (its newest) sells it: 3.0's cosmetics, 3.1's, 3.2's (3.3 adds none), 3.4's, 3.5's and 3.6's;
    // Season 4's as 4.4.2's: 4.0's cosmetics, 4.1's Snap emote, 4.2's Hazard set, Venturion and the rest, and 4.3's and 4.4's
    // (Jumpshot, Scoundrel, the World Cup outfits, Omen, Fate...), now 4.5's (CL-4166199): 4.5's too (Vertex, Gumshoe,
    // Criterion, Oblivion...). Season 5's as 5.30's (CL-4305896): 5.0's cosmetics, 5.10's (Reef Ranger, Wreck Raider,
    // Maverick, Shade, Sun Tan Specialist, Archetype...), 5.20's and 5.21's (Beef Boss, Mullet Marauder, Overtaker,
    // Sushi Master, the P.A.N.D.A Team Leader...), 5.30's (Musha and Hime, Ravage, Backbone and Chopper...), 5.40's
    // (Wild Card, Field Surgeon, Hacivat, Stage Slayer...) and, now 5.41's (CL-4363240), 5.41's (Valkyrie, Nite Nite, Grill
    // Sergeant, Frostwing). Season 6's as 6.02's (CL-4461277): 6.00's cosmetics, 6.01's (Maximilian, Hay Man, Straw Ops,
    // Thunder Crash, Dark Glyph, Harvester, Field Wraith, T-Pose) and 6.02's (Dark Bomber, Skull Ranger, Plague, Scourge,
    // Hollowhead, Jack Gourdon, Bullseye, their tools, gliders and emotes), now as 6.10's (CL-4480234), with its own
    // (Moonrise, Spider Knight, Arachne, Web Breaker, Hatchling, Guan Yu, Guandao, Divine Dragon), now as 6.20's
    // (CL-4497486), with its own (store/itemshop.js: Deadfire, Sanctum, Dante, Rosa, Brainiac, Bunnymoon, Patch Patroller...),
    // now as 6.21's (CL-4526925), with its own (Shogun, Spooky Team Leader, Ruckus, Mayhem, Growler, Flapjackie, Yee-Haw!...),
    // now as 6.22's (CL-4543176), with its own (the NFL outfits, their referees, tools and glider, Spike It, Denied, A.X.E.),
    // now as 6.30's (CL-4573096), with its own (Castor, Elmira, Maki Master, Tender Defender, Taro, Nara, Riot, Night Slicer...),
    // now as 6.31's (CL-4573279), with its own (Mothmando, Lamp, Flutterbug, Scorecard, Phone It In). Season 7's as 7.40's
    // (CL-5046157): 7.00's, 7.10's (Krampus, Crackabella, Fishstick, DJ Bop, Sugarplum...), 7.20's (The Ice Queen, Malcore,
    // Jaeger, Fyra, Tech Ops, Volley Girl...), 7.30's (Marshmello, Firewalker, Kitbash, Sparkplug, Glowsticks...) and its own
    // (Skully, Heartbreaker, Lil Whip, Revolt, Rebel...). Season 8 and later: the season's newest data build
    // (profiles/seasons.js buildOfSeason), 8.40's for Season 8; without it the panel read Season 1's data and listed no offer.
    const build = { 1: "3724489", 2: "3807424", 3: "4019403", 4: "4166199", 5: "4363240", 6: "4573279", 7: "5046157" }[s] ?? buildOfSeason(s);
    // A season whose newest build has a replay start of its own shows that build's clock once it has been played.
    const onClock = (fn) => (hasBuildReplay(s) ? onSeasonPage(() => inBuild(build, fn)) : fn());
    const offers = onClock(() => inBuild(build, () => itemShopOffers(now, config, s)));
    const cosmetics = inBuild(build, () => customShopCosmetics());
    const bundles = inBuild(build, () => customShopBundles()).map((bundle) => ({ ...bundle, from: versionOf(String(bundle.firstBuild)) }));
    // What the season's clients make of a bundle (store/itemshop.js dynamicBundleBuild): "static" before 6.20, "dynamic" from it,
    // "mixed" for Season 6, which has both.
    const firstSeasonBuild = battleRoyaleBuilds.find((cl) => versionOf(cl) === battleRoyaleSeasons.find((entry) => entry.season === s)?.firstVersion);
    const bundleSupport = Number(build) < dynamicBundleBuild ? "static" : Number(firstSeasonBuild) < dynamicBundleBuild ? "mixed" : "dynamic";
    const currentDay = onClock(() => shopDay(now, config, s));
    // Without the day's bundle (store/itemshop.js dayBundles), whose entry is the outfit again. A custom shop started from the
    // day keeps it, as a bundle of its own.
    const dayFeatured = currentDay.featured.filter(([, , tile]) => !tile?.bundle);

    const mapOffer = (o) => {
      const match = cosmetics.find((c) => c.templateId.toLowerCase() === o.templateId.toLowerCase());
      let name = o.title || match?.name;
      let type = match?.type;
      let rarity = match?.rarity;
      let rarityCode = match?.rarityCode;
      if (!match) {
        const athenaMatch = inBuild(build, () => {
          const allAthena = athenaCosmetics();
          return Object.entries(allAthena).find(([id]) => id.toLowerCase() === o.templateId.toLowerCase())?.[1];
        });
        if (athenaMatch) {
          name = name || athenaMatch.name?.trim();
          type = type || cosmeticType(athenaMatch.class, o.templateId);
          const r = cosmeticRarity(athenaMatch.rarity);
          rarity = rarity || r.label;
          rarityCode = rarityCode || r.code;
        }
      }
      return {
        templateId: o.templateId,
        name: name || o.templateId,
        price: o.price,
        ...(o.bundleItems ? { bundleItems: o.itemGrants.map(({ templateId }) => templateId) } : {}),
        type: o.bundleItems ? "Bundle" : type ?? "Cosmetic",
        rarity: rarity ?? "Uncommon",
        rarityCode: rarityCode ?? "uc"
      };
    };

    return {
      season: s,
      seasonName: seasonName(s),
      mode: config.mode || "fnbr",
      rotationHour: config.rotationHour ?? 0,
      weeklyDurationDays: config.weeklyDurationDays ?? 7,
      // The Store tab's V-Bucks packs (store/currency.js), switched with /admin/api/settings.
      vbuckPacks: settings?.get?.()?.vbuckPacks !== false,
      // Extra packs (#563, store/currency.js), switched with /admin/api/settings { extraPacks: { offerId: true or false } }.
      extraPacks: extraPackList(settings?.get?.()?.extraPacks ?? {}),
      // 6.31's item shop gifting (store/gifting.js), switched with /admin/api/settings.
      gifting: settings?.get?.()?.gifting !== false,
      giftingFriendDays: giftingFriendDays(settings?.get?.() ?? {}),
      giftingDailyLimit: settings?.get?.()?.giftingDailyLimit ?? defaultGiftingDailyLimit,
      // Battle Pass gifting and Original dates (Core-Backend #386), and whether each kind is allowed now on the shown
      // season's builds (store/gifting.js).
      giftingBattlePass: settings?.get?.()?.giftingBattlePass === true,
      giftingYourself: settings?.get?.()?.giftingYourself === true,
      storeCurrency: settings?.get?.()?.storeCurrency ?? "auto",
      // Fortnite Crew's set (store/crewsets.js), switched with /admin/api/settings, and the one the shown season has now.
      crewMonth: settings?.get?.()?.crewMonth ?? "calendar",
      crewSets: crewSets.map(({ month, name }) => ({ month, name })),
      crewSetNow: onSeasonPage(() => inBuild(build, () => crewSetNow(now)?.name ?? null)),
      giftingOriginalDates: settings?.get?.()?.giftingOriginalDates === true,
      giftingNow: onSeasonPage(() => giftingStateOf(s, settings?.get?.() ?? {}, now)),
      purchaseMode: settings?.get?.()?.purchaseMode === "code" ? "code" : "free",
      // Community Choice (store/communityvotes.js), switched with /admin/api/settings, and the shown season's vote now.
      communityVote: settings?.get?.()?.communityVote ?? defaultCommunityVoteMode,
      communityVoteOutfits: settings?.get?.()?.communityVoteOutfits?.at(-1)?.outfits ?? [],
      communityVoteNow: onSeasonPage(() => inBuild(build, () => communityVoteStatus(now, config, s))),
      communityVoteOwn: onSeasonPage(() => inBuild(build, () => pickedOutfitsState(now, config, s))),
      // Support-A-Creator's enabled codes (store/creators.js), set with /admin/api/creators.
      creatorNames: creatorNames(settings?.get?.() ?? {}),
      currentShop: {
        featured: [...offers.BRWeeklyStorefront, ...(offers[specialStorefront] ?? [])].map(mapOffer),
        daily: offers.BRDailyStorefront.map(mapOffer)
      },
      history: {
        date: currentDay.date,
        featured: dayFeatured,
        daily: currentDay.daily
      },
      custom: config.custom ?? {
        featured: currentDay.featured,
        daily: currentDay.daily
      },
      random: config.random ?? null,
      nextRotation: nextRotation(now, config).toISOString(),
      weeklyStoreEnd: onClock(() => weeklyStoreEnd(now, config, s)).toISOString(),
      seasonEnd: onClock(() => seasonEnd(now, config, s)).toISOString(),
      availableCosmetics: cosmetics,
      availableBundles: bundles,
      // Every season's, for a listed one this season's builds don't have.
      bundleNames: Object.fromEntries(Object.entries(epicBundles).map(([key, { title }]) => [key, title])),
      bundleSupport,
      bundleLimits,
      showItemImages: showItemImages(settings)
    };
  }

  // The Events page's plain-words view (admin/eventschedules.js, Core-Backend #351): each event's state and control, from the
  // stores' own status views, and what each build's players see now. Fortnitemares 2018 links to its challenge parts
  // (Challenges, Core-Backend #345) and its modes' place in the mode select (Matchmaking, #348).
  function eventScheduleView(now, s) {
    const eventsConfig = s.events ?? defaultEvents;
    const storm = withoutSeasonStartRecording(() => stormDestructionStatus(now, eventsConfig));
    const fortnitemaresParts = withoutSeasonStartRecording(() => inBuild(buildOfSeason(6), () => eventDaySchedules().map((id) => eventPlan(id, now, s))))
      .find((plan) => plan.parts.length);
    const links = { fortnitemares2018: [
      ...(fortnitemaresParts ? [{ text: `Challenge parts: ${fortnitemaresParts.mode === "manual" ? "unlocked by hand" : "unlock on Epic's days"}, ${fortnitemaresParts.parts.filter((p) => p.unlocked).length} of ${fortnitemaresParts.totalParts} unlocked now`, href: "#/challenges/season6" }] : []),
      { text: `Fortnitemares modes take Solo's, Duos' and Squads' place: ${replacesDefaultsOn(s) ? "on" : "off"}`, href: "#/matchmaking" }
    ] };
    // The cards preview The End's black hole window, which reads Season X's start: a season not served yet isn't started by it.
    const schedules = withoutSeasonStartRecording(() => eventSchedules({
      now, config: eventsConfig, seasonalEvents: s.seasonalEvents !== false,
      rocket: withoutSeasonStartRecording(() => rocketLaunchStatus(now, eventsConfig)),
      dated: datedStatus(now, eventsConfig),
      season4: withoutSeasonStartRecording(() => season4FlagsStatus(now, eventsConfig)),
      storm, links
    }));
    return { schedules, buildsNow: buildsNow(eventBuilds, schedules, storm) };
  }

  router.get("/admin/api/events/overview", (req, res) => {
    const now = new Date();
    const s = settings?.get?.() ?? {};
    const eventsConfig = s.events ?? defaultEvents;
    const seasonalEventsEnabled = s.seasonalEvents !== false && eventsConfig.mode !== "off";
    const shopConfig = s.itemShop ?? { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7 };


    const sampleBuilds = eventBuilds.map((b) => ({
      ...b,
      flags: withoutSeasonStartRecording(() => inBuild(String(b.cl), () => activeEventFlags()))
    }));

    const weeklyEnd = weeklyStoreEnd(now, shopConfig);
    const reqSeason = requestedSeasonOf(req.query.season);
    const seasonEnds = seasonEnd(now, shopConfig, reqSeason);
    const dailyEnd = nextRotation(now, shopConfig);
    // Each season's replay: its day 1 and its end; a season not served yet shows as starting today.
    const seasonClocks = withoutSeasonStartRecording(() => Object.fromEntries(battleRoyaleSeasons.map(({ season }) => season).map((season) => [season, {
      start: new Date(seasonStart(season, now, shopConfig)).toISOString().slice(0, 10),
      started: Boolean(eventsConfig.seasonStarts?.[season]) || season === 1,
      end: seasonEnd(now, shopConfig, season).toISOString(),
      shopDay: shopDay(now, shopConfig, season).date,
      builds: buildReplayClocks(season, now, shopConfig)
    }])));

    // Season 2's content updates (events/contentupdates.js): each one's state on 1.11 and on 2.1, without starting the
    // season. 2.2 ships them in its own loot tables, so it takes none; 2.3 takes its own, the Chug Jug,
    // and 2.4 its own, the Minigun and the Suppressed Pistol's cut (its tables have the Chug Jug in). 2.4.2's tables have
    // 2.4's in and its paks lack its notes' Crossbow, and 2.5's tables have every one and the Crossbow in, so they take none. 3.5.2 takes Content Update v3.50's Light Machine Gun, which 3.6's tables have in.
    const contentUpdates = withoutSeasonStartRecording(() => ({
      config: eventsConfig.contentUpdates ?? defaultContentUpdates,
      seasonDate: inBuild("3807424", () => seasonMoment(now, shopConfig, 2).toISOString()),
      builds: [["1.11", "3807424"], ["2.1", "3825894"], ["2.3", "3847564"], ["2.4", "3858292"], ["3.5.2", "4008490"]].map(([version, cl]) => ({
        version, cl: Number(cl), updates: inBuild(cl, () => contentUpdateStates(now, eventsConfig.contentUpdates))
      }))
    }));

    res.json({
      season: reqSeason,
      seasonName: seasonName(reqSeason),
      availableSeasons,
      seasonalEvents: seasonalEventsEnabled,
      contentUpdates,
      activeFlags: activeEventFlags(),
      sampleBuilds,
      calendar: {
        weeklyStoreEnd: weeklyEnd.toISOString(),
        seasonEnd: seasonEnds.toISOString(),
        dailyStoreEnd: dailyEnd.toISOString(),
        seasons: seasonClocks,
        cacheIntervalMins: eventsConfig.calendarCacheMinutes ?? calendarCacheMinutes,
        currentTime: now.toISOString()
      },
      eventsConfig,
      rocketLaunch: withoutSeasonStartRecording(() => rocketLaunchStatus(now, eventsConfig)),
      // Every event in plain words, with its state now and its one control, and what players on each build see now
      // (admin/eventschedules.js, Core-Backend #351).
      ...eventScheduleView(now, s),
      // Season 4's event flags, grouped (events/season4flags.js, Core-Backend #296), with what 4.5, 5.0, 5.10, 5.21, 5.30, 5.40 and 6.00 serve now.
      season4Flags: withoutSeasonStartRecording(() => season4FlagsStatus(now, eventsConfig, inBuild("4166199", () => activeEventFlags()), inBuild("4214610", () => activeEventFlags()), served510(now), served521(now), served530(now), served540(now), served600(now))),
      datedFlags: datedStatus(now, eventsConfig),
      // 5.40's Storm Destruction (events/stormdestruction.js, PongooDev/CoreV2#395): its mode, share of matches and switch now.
      stormDestruction: withoutSeasonStartRecording(() => stormDestructionStatus(now, eventsConfig)),
      events: [
        {
          id: "hordebash2017",
          name: "Horde Bash",
          subtitle: "October 2017: the first Challenge the Horde, the Horde Skill Tree, and the Scavenger weapons and heroes",
          buildRange: "1.7.2 (CL 3700114)",
          flags: ["EventFlag.Horde"],
          theater: "Challenge the Horde (Fort Setup and fourteen zones, 5 to 76 power, opened by the Storm Shield Defenses)",
          theaterRegions: [],
          alertsQuota: "6 Horde mission alerts per day (repeatable)",
          currency: "Scavenger Tickets (AccountResource:eventcurrency_scavenger), Horde Points (Token:hordepointstier1-4)",
          llama: "Scavenger Choice Llama (CardPack_Event_Scavenger, 1000 Scavenger Tickets)",
          questsCount: 52,
          leftoverConversion: "Scavenger Tickets convert to Scavenger Choice Llamas (1 per 1000) on 1.8+ load"
        },
        {
          id: "fortnitemares",
          name: "Fortnitemares",
          subtitle: "Halloween 2017 Event",
          buildRange: "1.8 – 1.9 (CL 3724489 – 3757339), and 6.20 – 6.31 (CL 4497486 – 4573279, Fortnitemares 2018)",
          flags: ["EventFlag.Fortnitemares", "EventFlag.FortnitemaresPhase1 (6.20)", "EventFlag.ActiveMiniBosses (6.20, Candy)",
            "EventFlag.LTM_Fortnitemares (6.20, the Battle Royale challenges)", "EventFlag.LobbySeason6Halloween (6.20)", "EventFlag.HalloweenBattleBus (6.20)",
            "POI0 (6.20, 6.21: the Cube Monsters' days; 6.21's spawners need it)", "EventFlag.LTM_LilKevin (6.21 – 6.31, the Lil' Kev challenges)",
            "EventFlag.FortnitemaresPhase2 (6.22 – 6.31, Save the World's Part 2)", "POI1 (6.22, after the Butterfly)"],
          theater: "Hexsylvania",
          theaterZones: [
            { name: "Hexsylvania Start", power: "5+", gate: "None" },
            { name: "Hexsylvania Normal", power: "15+", gate: eventsConfig.hexsylvaniaGates === "open" ? "None (Open Access)" : "Launch the Rocket (Stonewood)" },
            { name: "Hexsylvania Hard", power: "23+", gate: eventsConfig.hexsylvaniaGates === "open" ? "None (Open Access)" : "Launch the Rocket (Plankerton)" },
            { name: "Hexsylvania Nightmare", power: "34+", gate: eventsConfig.hexsylvaniaGates === "open" ? "None (Open Access)" : "Launch the Rocket (Canny Valley)" }
          ],
          currency: "Candy (AccountResource:eventcurrency_candy)",
          llama: `Fortnitemares Llama (CardPack_Event_2017_Halloween; 6.20's CardPack_Event_2018_Halloween, ${eventsConfig.candyPerLlama ?? 500} Candy)`,
          eventStore: "6.20: Quickdraw Calamity (3,200 Gold) and Bloodfinder A.C. (2,800 Gold); 6.21 adds Dim Mak Igor (2,800 Gold); 6.22 adds Dire (3,200 Gold); founders get Skull Ranger Ramirez and Brainiac Jonesy",
          questsCount: 56,
          bookPages: ["Halloween2017_Heroes", "Halloween2017_Workers"]
        },
        {
          id: "mutantstorms",
          name: "Mutant Storms",
          subtitle: "Storm Category Mission Alerts & Vindertech",
          buildRange: "1.9.1 & 1.10 (CL 3775276 – 3790078), and 2.3 – 2.4.2 (CL 3847564 – 3870737)",
          flags: ["EventFlag.Vindertech (1.9.1)", "EventFlag.ActiveStorms (1.10, 2.3 – 2.4.2)", "EventFlag.ActiveMiniBosses (2.4, 2.4.2)"],
          theater: "Standard Zones with Storm Modifiers",
          alertsQuota: `${eventsConfig.stormAlertQuota ?? 10} storm category mission alerts per day`,
          currency: "Storm Tickets (AccountResource:eventcurrency_stormzone)",
          llama: "Vindertech Llama (1.9.1, 1.10); Storm Llama, Hydraulic weapons and storm heroes (2.3 – 2.4.2)",
          questsCount: 15,
          leftoverConversion: `${eventsConfig.candyPerLlama ?? 500} unspent Candy converts to 1 Fortnitemares Llama on 1.9.1+ load`
        },
        {
          id: "winter2017",
          name: "Survive the Holidays",
          subtitle: "Mini-Boss Mission Alerts & Holiday Survival",
          buildRange: "1.11 – 2.2 (CL 3807424 – 3841827)",
          flags: ["EventFlag.Winter2017", "EventFlag.PassiveStorms"],
          theater: "Survive the Storm, and Standard Zones with Mini-Boss Alerts",
          theaterZones: [
            { name: "Survive the Storm Start", power: "15", gate: "None" },
            { name: "Survive the Storm Normal", power: "40", gate: "Launch the Rocket (Stonewood)" },
            { name: "Survive the Storm Hard", power: "70", gate: "Launch the Rocket (Plankerton)" }
          ],
          alertsQuota: "10 Mini-Boss mission alerts, 3 Survive the Storm 3 Day and 1 7 Day alerts, and 4 storms (no tickets) per day",
          currency: "Snowflake Tickets (AccountResource:eventcurrency_snowballs)",
          llama: `Holiday Survival Llama (CardPack_Event_2017_Winter, ${eventsConfig.snowflakePerLlama ?? 1000} Snowflake Tickets)`,
          questsCount: 26,
          leftoverConversion: "1000 unspent Storm Tickets convert to 1 Vindertech Llama on 1.11+ load"
        },
        {
          id: "spring2018",
          name: "Spring It On!",
          subtitle: "Valentine's & Lunar New Year Quests, Passive Storms & Mini-Bosses; continues in 3.0 (Luck Explosion), 3.1 (Brave Beginnings), 3.2 and 3.3 (Luck of the Storm)",
          buildRange: "2.5 – 3.3 (CL 3889387 – 3942182)",
          flags: ["EventFlag.Spring2018Valentines", "EventFlag.Spring2018Phase1", "EventFlag.Spring2018Phase2 (3.1)", "EventFlag.Spring2018Phase3 (3.3)", "EventFlag.PassiveStorms", "EventFlag.PassiveMiniBosses"],
          theater: "Standard Zones with passive storm and Mini-Boss alerts",
          alertsQuota: "3 Mini-Boss (General) mission alerts and 4 storms (no tickets) per day",
          currency: "Firecracker Tickets (AccountResource:eventcurrency_spring), Spring It On! Gold in the Event Store",
          llama: "Spring Llama (CardPack_Event_2018_Spring, 1000 Firecracker Tickets)",
          questsCount: 19,
          leftoverConversion: "1000 unspent Storm Tickets convert to 1 Storm Llama, and up to 3000 Seasonal Gold to Firecracker Tickets (3 to 1), on 2.5 load"
        },
        {
          id: "storm2018",
          name: "Into the Storm",
          subtitle: "Into the Storm: Opening Act, Survive the Storm's return and active Mutant Storms; Spring It On!'s Event Store runs on; Into the Storm: Encore and the Mercury LMG in 3.5.2; the Noble Launcher in 3.6",
          buildRange: "3.5.1 – 3.6 (CL 4000805 – 4019403)",
          flags: ["EventFlag.Storm2018Phase1", "EventFlag.Storm2018Phase2 (3.5.2, 3.6)", "EventFlag.SurviveTheStorm", "EventFlag.ActiveStorms", "EventFlag.PassiveMiniBosses"],
          theater: "Standard Zones with Mutant Storm and Mini-Boss alerts, plus the Survive the Storm theater",
          theaterRegions: [
            { name: "Survive the Storm Start", power: "15", gate: "None" },
            { name: "Survive the Storm Normal", power: "40", gate: "Launch the Rocket (Stonewood)" },
            { name: "Survive the Storm Hard", power: "70", gate: "Launch the Rocket (Plankerton)" }
          ],
          alertsQuota: "10 Mutant Storms, 3 Survive the Storm 3 Day and 1 7 Day alerts, and 3 Mini-Boss (General) mission alerts per day",
          currency: "Storm Tickets (AccountResource:eventcurrency_stormzone), Spring It On! Gold in the Event Store",
          llama: "Into the Storm Llama (CardPack_Event_2018_Storm, 1000 Storm Tickets)",
          questsCount: 8,
          leftoverConversion: "Firecracker Tickets convert to Spring Llamas (1 per 1000, and 1 for what is left over) on 3.5.1, 3.5.2 or 3.6 load"
        },
        {
          id: "blockbuster2018",
          name: "Blockbuster",
          subtitle: "Blockbuster Part 1: Origin Story, active Mini-Boss alerts with Blockbuster Tickets, the Blockbuster Llama and Raven in the Event Store (and in the Weekly Store the HackSAW on 4.1, the Quad Launcher and the perk resources on 4.2); Parts 2 and 3 (A Hero Is Born, The Cloaked Star) on 4.4's quest map, Part 4 (The Finale) on 4.5's; the Season 4 lobby",
          buildRange: "4.0 – 4.5 (CL 4039451 – 4166199)",
          flags: ["EventFlag.Blockbuster2018Phase1", "EventFlag.ActiveMiniBosses", "EventFlag.PassiveStorms", "EventFlag.LobbySeason4"],
          theater: "Standard Zones with Mini-Boss and passive Mutant Storm alerts",
          theaterRegions: [],
          alertsQuota: "10 Mini-Boss mission alerts (50 to 120 Blockbuster Tickets) and 4 passive Mutant Storms per day",
          currency: "Blockbuster Tickets (AccountResource:eventcurrency_blockbuster), Gold (capped at 5000) in the Event Store",
          llama: "Blockbuster Llama (CardPack_Event_2018_Blockbuster, 500 Blockbuster Tickets)",
          questsCount: 3,
          leftoverConversion: "Storm Tickets convert to Into the Storm (Neon) Llamas (1 per 1000, and 1 for what is left over) on 4.0, 4.1 or 4.2 load"
        },
        {
          id: "roadtrip2018",
          name: "Road Trip",
          subtitle: "Challenge the Horde in the desert: nine Horde zones opened by Storm Shield Defense or Horde quest progression, Horde alerts with Road Trip Tickets and Horde Points, the Horde Skill Tree, the Horde progression quests (Wild West heroes, banners), the Road Trip Llama and the Event Store's Flintlock weapons; on 5.21 the Weekly Horde Challenge (Bullet Proof Husks) and Ragnarok and Machinist Thora in the Event Store; on 5.30 Weekly Horde Challenges 3 (Endurance) and 4 (Untrappable), the Bundlebuss in the Weekly Store and Bladestorm Enforcer in the Event Store; on 5.40 and 5.41 Weekly Horde Challenges 5 to 7 (Indestructible, No Shields, Unstoppable Husks), the Wraith and the Bowler in the Weekly Store and Harvester Fiona in the Event Store",
          buildRange: "5.0 – 5.41 (CL 4204761 – 4363240)",
          flags: ["EventFlag.RoadTrip2018", "EventFlag.Horde", "EventFlag.LobbySeason5"],
          theater: "Challenge the Horde (Fort Setup and nine zones, 9 to 76 power; on 5.21 four Weekly Horde Challenge zones, from 5.30 a Weekly Horde Challenge theater of its own)",
          theaterRegions: [],
          alertsQuota: "10 Horde mission alerts per day (repeatable)",
          currency: "Road Trip Tickets (AccountResource:eventcurrency_roadtrip), Horde Points (Token:hordepointstier1-4), Gold in the Event Store",
          llama: "Road Trip Llama (CardPack_Event_2018_RoadTrip, 500 Road Trip Tickets)",
          questsCount: 9
        },
        {
          id: "cramsession2018",
          name: "Cram Session",
          subtitle: "Season 6's mini-event: active Mini-Boss alerts (10 a day) giving two XP, evolution or perk packs and Gold, four ten-stage quest lines (Let's Explore, Treasure Hunter, Safecracking, The Air Itself is Filled with Husks) and the repeatable Mini-Boss quest, MEGA B.A.S.E. Kyle in the Event Store, the Ratatat and the Hydraulic Sledge in the Weekly Store, and on 6.01 the Lead Sled and the Obliterator from 4 October on the replay, on 6.02 the Noble Launcher and the Vindertech Disintegrator from 11 October, on 6.10 the Rat King and the Grave Digger from 18 October; the Season 6 lobby",
          buildRange: "6.00 – 6.10 (CL 4395664 – 4480234)",
          flags: ["EventFlag.ActiveMiniBosses", "EventFlag.PassiveStorms", "EventFlag.LobbySeason6"],
          theater: "Standard Zones with Mini-Boss and passive Mutant Storm alerts",
          theaterRegions: [],
          alertsQuota: "10 Mini-Boss mission alerts (Gold, two XP, evolution or perk packs) and 4 passive Mutant Storms per day",
          currency: "Gold (capped at 5000) in the Event Store",
          llama: "None",
          questsCount: 5
        },
        {
          id: "birthday2018",
          name: "Fortnite Birthday",
          subtitle: "#Fortnite1st: the Birthday Challenges (a back bling, emoticon and spray), the birthday Battle Bus and supply drops; in Save the World the Sploding Husks quest (Birthday Brigade Ramirez), the repeatable cake quest (Road Trip Tickets), the Birthday Llama and the Urban Assault Sledgehammer in the Event Store",
          buildRange: "5.10 (CL 4225813 – 4240749)",
          flags: ["EventFlag.Anniversary2018_BR", "EventFlag.BirthdayBattleBus", "EventFlag.SupplyDropBDay", "EventFlag.RoadTrip2018", "EventFlag.Horde", "EventFlag.LobbySeason5"],
          theater: "Standard Zones, with Road Trip's Challenge the Horde",
          theaterRegions: [],
          alertsQuota: "Road Trip's 10 Horde mission alerts per day",
          currency: "Road Trip Tickets (AccountResource:eventcurrency_roadtrip)",
          llama: "Birthday Llama (CardPack_Event_2018_Anniversary, 1,000 Road Trip Tickets)",
          questsCount: 2
        }
      ]
    });
  });

  router.post("/admin/api/events/config", (req, res) => {
    if (typeof req.body !== "object" || req.body === null) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "Invalid events configuration body");
    }
    const updated = settings.update({ events: req.body });
    res.json({ success: true, events: updated.events });
  });

  // 4.5's rocket launch (events/rocketlaunch.js), behind the admin gate like every /admin route: {action: "schedule", at
  // (an ISO time), countdownHours?}, {action: "now", inSeconds?} (the launch that many seconds from now: 0 starts the
  // launch sequence at once, a countdown of 600 plays the klaxons), {action: "dates"} (Epic's launch on Season 4's replay,
  // Core-Backend #351) or {action: "clear"} (no launch: the rocket waits).
  router.post("/admin/api/events/rocket", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const current = sanitizeRocketLaunch(settings?.get?.()?.events?.rocketLaunch);
    let next;
    if (body.action === "clear") next = { ...current, mode: "off", at: null };
    else if (body.action === "dates") next = { ...current, mode: "dates" };
    else if (body.action === "now") {
      const seconds = body.inSeconds === undefined ? 0 : Number(body.inSeconds);
      if (!Number.isFinite(seconds) || seconds < -launchSequenceSeconds || seconds > 7 * 86400) {
        return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "inSeconds must be a number of seconds up to a week");
      }
      next = { ...current, mode: "custom", at: new Date(Date.now() + seconds * 1000).toISOString() };
    } else if (body.action === "schedule") {
      if (typeof body.at !== "string" || Number.isNaN(Date.parse(body.at))) {
        return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "at must be a date and time");
      }
      next = sanitizeRocketLaunch({ mode: "custom", at: body.at, countdownHours: body.countdownHours }, current);
    } else {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "action must be schedule, now, dates or clear");
    }
    if (body.countdownHours !== undefined && body.action !== "schedule") next = sanitizeRocketLaunch({ countdownHours: body.countdownHours }, next);
    const updated = settings.update({ events: { rocketLaunch: next } });
    res.json({ success: true, rocketLaunch: withoutSeasonStartRecording(() => rocketLaunchStatus(new Date(), updated.events)) });
  });

  // The Events page's one control per event (Core-Backend #351, admin/eventschedules.js scheduleEventPatch): {event, mode:
  // "off" | "dates" | "custom" | "now" (and an event's own: the Ice King's "soon", the rifts' "launch", the Birthday Challenges' "build", Storm
  // Destruction's "always", the loot updates' "season" | "all", the meteor shower's phase), startAt?, endAt?, countdownHours?,
  // percent?}. It sets the stores the routes above set (rocketLaunch, season4Flags, datedFlags, stormDestruction,
  // contentUpdates, meteorStrike); the calendar revision follows the events config, so running servers refresh.
  router.post("/admin/api/events/schedule", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const now = new Date();
    const { patch, error } = scheduleEventPatch(body, settings.get()?.events ?? defaultEvents, now);
    if (error) return invalid(res, error);
    const updated = settings.update({ events: patch });
    res.json({ success: true, ...eventScheduleView(now, updated) });
  });

  // Season 4's event flags (events/season4flags.js): {flag, state: "on" | "off" | "auto"} switches one over what the builds
  // serve by themselves; {oddities: "off" | "launch" | "dates" | "custom"} schedules the rifts of July 2018; {schedule}
  // sets the custom mode's rift times (events/season4flags.js odditySchedulePatch: a start and spacing, or rift by rift;
  // null clears them) and switches to it. The calendar revision follows the events config, so running servers refresh.
  router.post("/admin/api/events/flags", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const patch = {};
    if (body.flag !== undefined) {
      const entry = season4Flag(body.flag);
      if (!entry) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", `${body.flag} isn't one of Season 4's flags`);
      if (entry.group.managedBy) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", `${entry.flag} follows the rocket launch's time`);
      if (!["on", "off", "auto"].includes(body.state)) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "state must be on, off or auto");
      patch.overrides = { [entry.flag]: body.state };
    }
    if (body.oddities !== undefined) {
      if (!odditiesModes.includes(body.oddities)) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", `oddities must be ${odditiesModes.join(", ")}`);
      patch.oddities = body.oddities;
    }
    if (body.schedule !== undefined) {
      const current = settings.get()?.events?.season4Flags?.schedule ?? [];
      const schedule = odditySchedulePatch(body.schedule, current);
      if (!schedule) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "schedule must be {startAt, spacingHours, warningHours} or [{number, tellAt, eventAt}] with each rift's tellAt no later than its eventAt");
      patch.schedule = schedule.length ? schedule : null;
      // Times set are times to use: the custom mode, unless the request names a mode.
      if (patch.oddities === undefined && schedule.length) patch.oddities = "custom";
    }
    if (!Object.keys(patch).length) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "Give a flag and its state, the oddities mode or the rifts' schedule");
    const updated = settings.update({ events: { season4Flags: patch } });
    res.json({ success: true, season4Flags: withoutSeasonStartRecording(() => season4FlagsStatus(new Date(), updated.events, inBuild("4166199", () => activeEventFlags()), inBuild("4214610", () => activeEventFlags()), served510(new Date()), served521(new Date()), served530(new Date()), served540(new Date()), served600(new Date()))) });
  });

  // Season 5's dated event-flag events (events/datedflags.js, Core-Backend #311), the event challenges (#316) and 6.00's
  // floating island: {event: "cube" | "island" | "tomatoRift" | "highStakes" | "birthday"} with {mode: "dates" | "custom" | "off" (the Birthday
  // Challenges also "build", their default)} and/or {schedule}: {startAt, step, scale} (every step at Epic's spacing from that
  // step's start, scale 1 Epic's, 0.5 twice as fast), [{step, startAt, endAt}] (those steps over the current times, or over
  // the replay's dates now when there are none; both null removes a step's; endAt null stays on), or null (clears them).
  // Times set are times to use: the custom mode, unless the request names a mode. The calendar revision follows the events
  // config, so running servers refresh.
  router.post("/admin/api/events/dated-flags", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const event = datedEvent(body.event);
    if (!event) return invalid(res, `event must be ${datedEvents.map(({ id }) => id).join(" or ")}`);
    if (body.mode === undefined && body.schedule === undefined) return invalid(res, "Give the mode or the schedule");
    if (body.mode !== undefined && !datedModesOf(event).includes(body.mode)) return invalid(res, `mode must be ${datedModesOf(event).join(", ")}`);
    const now = new Date();
    const current = datedSettings(settings.get()?.events)[event.id];
    const patch = {};
    if (body.mode !== undefined) patch.mode = body.mode;
    const status = datedStatus(now, settings.get()?.events).events.find(({ id }) => id === event.id);
    const seed = status.steps.map(({ step, dates }) => ({ step, ...dates }));
    if (body.schedule !== undefined) {
      const schedule = datedSchedulePatch(event, body.schedule, current.schedule, seed);
      if (!schedule) {
        return invalid(res, "schedule must be {startAt, step, scale} (scale 0.001 to 10) or [{step, startAt, endAt}] with known steps, each once, and each endAt null or after its startAt");
      }
      patch.schedule = schedule;
      if (patch.mode === undefined) patch.mode = schedule.length ? "custom" : current.mode === "custom" ? defaultDatedMode(event) : current.mode;
    }
    // The custom mode without times of its own starts from the replay's dates now.
    if (patch.mode === "custom" && !(patch.schedule ?? current.schedule).length) patch.schedule = seed;
    const updated = settings.update({ events: { datedFlags: { [event.id]: patch } } });
    res.json({ success: true, datedFlags: datedStatus(now, updated.events) });
  });

  // The Cube's roll (Core-Backend #322): {event: "cube"} rolls it to its next location now (its hill, the next rune or Loot
  // Lake, the sink a minute on) and holds it there, on the admin's own times (events/datedflags.js datedRollSchedule).
  // Running gameservers fetch the calendar within 5 seconds and the cube rolls there; "Back to Epic's dates" is the route
  // above.
  router.post("/admin/api/events/dated-flags/roll", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const event = datedEvent(body.event);
    if (!event?.locations) return invalid(res, `event must be ${datedEvents.filter(({ locations }) => locations).map(({ id }) => id).join(" or ")}`);
    const now = new Date();
    const status = datedStatus(now, settings.get()?.events).events.find(({ id }) => id === event.id);
    const schedule = datedRollSchedule(event, status.steps, now.getTime());
    if (!schedule) return invalid(res, `${event.name} is at its last location or rolling into it; go back to Epic's dates or set its times to start it again`);
    const updated = settings.update({ events: { datedFlags: { [event.id]: { mode: "custom", schedule } } } });
    const rolledTo = schedule.at(-1).step;
    res.json({ success: true, rolledTo, label: event.steps.find(({ id }) => id === rolledTo).label, datedFlags: datedStatus(now, updated.events) });
  });

  // The Cube's movement stages (Core-Backend #295): {event: "cube", to: "spawn" | "rune1" … "rune7" | "lake"} puts it at that
  // location now, from wherever it is, and holds it there (events/datedflags.js datedMoveSchedule): a running match rolls it
  // onto a rune and prints it; Loot Lake is the sink, a minute on (the route below's "now"). The floating island's
  // (PongooDev/CoreV2#401): {event: "island", to: "lake" | "rune1" … "rune7" | "home"}, that stop's flag alone from now; a
  // running 6.00 match puts the island there (events/island.js).
  router.post("/admin/api/events/dated-flags/move", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const event = datedEvent(body.event);
    if (!event?.locations) return invalid(res, `event must be ${datedEvents.filter(({ locations }) => locations).map(({ id }) => id).join(" or ")}`);
    if (!event.locations.includes(body.to)) return invalid(res, `to must be ${event.locations.join(", ")}`);
    const now = new Date();
    const status = datedStatus(now, settings.get()?.events).events.find(({ id }) => id === event.id);
    const schedule = datedMoveSchedule(event, status.steps, body.to, now.getTime());
    const updated = settings.update({ events: { datedFlags: { [event.id]: { mode: "custom", schedule } } } });
    const sinkAt = body.to === event.sink ? schedule.find(({ step }) => step === event.sink).startAt : null;
    res.json({ success: true, movedTo: body.to, label: event.stops[body.to], sinkAt, datedFlags: datedStatus(now, updated.events) });
  });

  // The Cube sinking into Loot Lake (Core-Backend #295): {event: "cube", inSeconds?} has it roll onto the water that many
  // seconds from now (60 by default; at least 30, for its last two rolls in a running match), {event: "cube", at} at that
  // time. Every step at Epic's spacing from it, on the admin's own times (events/datedflags.js datedSinkSchedule); 5.40's and
  // 5.41's matches whose leg to the lake turns on in its last 104th roll it in, sink it and turn the lake bouncy.
  router.post("/admin/api/events/dated-flags/sink", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const event = datedEvent(body.event);
    if (!event?.sink) return invalid(res, `event must be ${datedEvents.filter(({ sink }) => sink).map(({ id }) => id).join(" or ")}`);
    const now = new Date();
    let sinkAt;
    if (body.at !== undefined) {
      if (typeof body.at !== "string" || Number.isNaN(Date.parse(body.at))) return invalid(res, "at must be a date and time");
      sinkAt = Date.parse(body.at);
    } else {
      const seconds = body.inSeconds === undefined ? sinkLeadSeconds : Number(body.inSeconds);
      if (!Number.isFinite(seconds) || seconds < minSinkLeadSeconds || seconds > 7 * 86400) {
        return invalid(res, `inSeconds must be ${minSinkLeadSeconds} seconds to a week: the Cube's last two rolls into the lake take 25 seconds`);
      }
      sinkAt = now.getTime() + seconds * 1000;
    }
    const schedule = datedSinkSchedule(event, sinkAt);
    const updated = settings.update({ events: { datedFlags: { [event.id]: { mode: "custom", schedule } } } });
    res.json({ success: true, sinkAt: new Date(sinkAt).toISOString(), datedFlags: datedStatus(now, updated.events) });
  });

  // The Cube's appearing, the Crack Closure (Core-Backend #295): {event: "cube", inSeconds?} has it appear that many
  // seconds from now (30 by default; at least 25, as the final lightning bolt starts 20 seconds before), {event: "cube",
  // at} at that time. Every step at Epic's spacing from it, on the admin's own times (events/datedflags.js
  // datedSpawnSchedule); 5.30's matches play the strikes and the final bolt in the lightning's last hour and the Cube
  // appears at its end (events/cube.js). "Back to Epic's dates" is the route above.
  router.post("/admin/api/events/dated-flags/spawn", (req, res) => {
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const event = datedEvent(body.event);
    if (!event?.spawn) return invalid(res, `event must be ${datedEvents.filter(({ spawn }) => spawn).map(({ id }) => id).join(" or ")}`);
    const now = new Date();
    let spawnAt;
    if (body.at !== undefined) {
      if (typeof body.at !== "string" || Number.isNaN(Date.parse(body.at))) return invalid(res, "at must be a date and time");
      spawnAt = Date.parse(body.at);
    } else {
      const seconds = body.inSeconds === undefined ? spawnLeadSeconds : Number(body.inSeconds);
      if (!Number.isFinite(seconds) || seconds < minSpawnLeadSeconds || seconds > 7 * 86400) {
        return invalid(res, `inSeconds must be ${minSpawnLeadSeconds} seconds to a week: the final lightning bolt starts 20 seconds before the Cube appears`);
      }
      spawnAt = now.getTime() + seconds * 1000;
    }
    const schedule = datedSpawnSchedule(event, spawnAt);
    const updated = settings.update({ events: { datedFlags: { [event.id]: { mode: "custom", schedule } } } });
    res.json({ success: true, spawnAt: new Date(spawnAt).toISOString(), datedFlags: datedStatus(now, updated.events) });
  });

  // Runs change(session) on every account, each saved and sent to its client before the next, in slices (slices.js), with
  // the events as they were at the click. An account whose profile can't be read is passed over. Answers what the changes gave.
  const changeEveryAccount = (change) => withEventsHeld(() => inSlices(accounts.list(), (account) => {
    if (!accounts.get(account.id)) return null; // deleted meanwhile
    try {
      const session = openSession(profiles, account.id);
      const result = change(session);
      if (!result) return null;
      session.commit();
      notifyProfiles(context, session);
      return result;
    } catch {
      return null;
    }
  })).then((results) => results.filter(Boolean));

  // An event's tickets into llamas, for every account.
  async function convertEveryAccount(build, convert) {
    const converted = await inBuild(build, () => changeEveryAccount((session) => {
      const granted = convert(session, true);
      return granted?.length ? granted : null;
    }));
    return { convertedProfiles: converted.length, totalLlamasGranted: converted.flat().reduce((sum, item) => sum + (item.quantity ?? 1), 0) };
  }

  router.post("/admin/api/events/actions/convert-storm-tickets", async (req, res) => {
    res.json({ success: true, ...await convertEveryAccount("3807424", convertLeftoverStormTickets), ticketsPerLlama: 1000 });
  });

  router.post("/admin/api/events/actions/convert-candy", async (req, res) => {
    const perLlama = settings?.get?.().events?.candyPerLlama ?? 500;
    res.json({ success: true, ...await convertEveryAccount("3775276", convertLeftoverCandy), candyPerLlama: perLlama });
  });

  router.post("/admin/api/events/actions/reset-quotas", async (req, res) => {
    const reset = await changeEveryAccount((session) => {
      const tracker = session.profile("profile0");
      const record = withQuotaSlots(tracker.profile.stats?.attributes?.mission_alert_redemption_record ?? emptyAlertRecord());
      tracker.setStat("mission_alert_redemption_record", clearedAlertRecord(record));
      return true;
    });
    res.json({ success: true, resetProfiles: reset.length });
  });

  // ?season=2|3|4|5: Season 2's Battle Pass (1.11 and 2.1), Season 3's (3.0), Season 4's (4.0) or Season 5's (5.0), battlepass/season2.js: its prices and its tiers' rewards, from the
  // season's newest data (profiles/seasons.js buildOfSeason).
  // Each season's name by its versions (builds/detect.js battleRoyaleSeasons): Season 2 is 1.11 to 2.5, Season 3 is 3.0 to 3.6.
  const availableSeasons = battleRoyaleSeasons.map(({ season: id }) => ({ id, name: seasonName(id), range: seasonVersions(id), active: true }));
  router.get("/admin/api/battlepass/overview", (req, res) => {
    const s = settings?.get?.() ?? {};
    const bpConfig = s.battlepass ?? defaultBattlePass;
    const now = new Date();
    const shopConfig = s.itemShop ?? { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7 };
    const seasonEnds = (season) => onSeasonPage(() => seasonEnd(now, shopConfig, season).toISOString());

    const passSeason = requestedSeasonOf(req.query.season);
    if (passSeason >= 2) {
      // Looking at a season's page starts nothing.
      return res.json(onSeasonPage(() => inBuild(buildOfSeason(passSeason), () => ({
        season: passSeason,
        seasonName: seasonName(passSeason),
        availableSeasons,
        seasonEnd: seasonEnds(passSeason),
        config: { ...seasonPassConfig(passSeason), tierPrice, bundleTiers, xpMultiplier: bpConfig.xpMultiplier ?? 1 },
        ...passTiers(passSeason, s),
        // The season's weekly challenges (Core-Backend #207, #219, profiles/challenges.js): how they unlock and each week's
        // date, for a season with weekly bundles (Season 3; Season 2's were dailies and the pass).
        ...(challengeWeekCount() ? { challengesAllUnlocked: challengesAllUnlocked(s), challenges: onSeasonPage(() => weekPlan(now, s)) } : {}),
        // The season's event challenges that unlock by days (Core-Backend #345, Season 6's Fortnitemares Challenges): how
        // their parts unlock and each part's day.
        ...(eventDaySchedules().length ? { eventChallenges: withoutSeasonStartRecording(() => eventDaySchedules().map((id) => eventPlan(id, now, s))) } : {}),
        // The challenges that cannot be completed on the season's builds and the option to complete them (Core-Backend #269).
        ...(brokenOfSeason().length ? { brokenChallenges: { enabled: completeBrokenChallenges(s), list: brokenOfSeason() } } : {})
      }))));
    }
    res.json({
      season: 1,
      seasonName: seasonName(1),
      availableSeasons,
      seasonEnd: seasonEnds(1),
      config: bpConfig,
      milestones: enrichedMilestones(bpConfig)
    });
  });

  // A season's tiers with the host's own rewards (Core-Backend #586, battlepass/rewards.js) and how many those are (call inside inBuild).
  const passTiers = (season, value) => {
    const changes = value.battlePassRewards?.[season];
    return { tiers: seasonTiers(changes), changedRewards: Object.values(changes ?? {}).reduce((sum, rewards) => sum + Object.keys(rewards).length, 0) };
  };
  // The cosmetics a season's tiers can give: its newest build's, but for what every locker holds.
  const passCosmetics = () => lockerCosmetics().filter((templateId) => !isStockCosmetic(templateId));
  const passSeasonOf = (value) => (battlePassSeasons().includes(Number(value)) ? Number(value) : null);

  router.get("/admin/api/battlepass/cosmetics", (req, res) => {
    const season = passSeasonOf(req.query.season);
    if (!season) return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", `season must be one of ${battlePassSeasons().join(", ")}`);
    res.json({ season, showItemImages: showItemImages(settings), cosmetics: inBuild(buildOfSeason(season), () => describeCosmetics(passCosmetics())) });
  });

  // The host's own reward for a tier: {season, track: "free" | "paid", tier, reward: Epic's reward (its template id) or "+" for one
  // more, templateId: the cosmetic, or null for Epic's again}, or {season, original: true} for Epic's whole Battle Pass.
  router.post("/admin/api/battlepass/rewards", (req, res) => {
    const { season: asked, original, track, tier, reward, templateId } = req.body ?? {};
    const invalid = (message) => sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", message);
    const season = passSeasonOf(asked);
    if (!season) return invalid(`season must be one of ${battlePassSeasons().join(", ")}`);
    return inBuild(buildOfSeason(season), () => {
      const saved = (changes) => {
        const updated = settings.update({ battlePassRewards: { [season]: changes } });
        res.json({ success: true, ...passTiers(season, updated) });
      };
      if (original === true) return saved({});
      const pass = athenaSeason();
      if (!rewardTracks.includes(track)) return invalid(`track must be ${rewardTracks.join(" or ")}`);
      if (!Number.isInteger(tier) || tier < 1 || tier > pass.numBookLevels) return invalid(`tier must be 1 to ${pass.numBookLevels}`);
      const schedules = { free: pass.bookFreeRewards, paid: pass.bookPaidRewards };
      const epic = String(reward ?? "").toLowerCase();
      if (epic !== addedReward && !(isReplaceable(epic)
        && schedules[track].some((entry) => entry.level === tier && entry.rewards.some((given) => given.templateId.toLowerCase() === epic)))) {
        return invalid(`${seasonName(season)}'s tier ${tier} has no reward ${reward} that can be changed`);
      }
      const changes = structuredClone(settings.get().battlePassRewards?.[season] ?? {});
      const key = tierKey(track, tier);
      if (changes[key]) delete changes[key][epic];
      if (templateId === null) {
        const elsewhere = Object.entries(changes).find(([, rewards]) => Object.values(rewards).some((id) => id.toLowerCase() === epic));
        if (elsewhere) return invalid(`Tier ${elsewhere[0].split(":")[1]} gives that reward now: change that tier first`);
      }
      if (templateId !== null) {
        const cosmetic = lockerCosmeticId(String(templateId ?? ""));
        if (!cosmetic || isStockCosmetic(cosmetic)) return invalid(`${seasonName(season)}'s newest version has no cosmetic ${templateId} a tier can give`);
        // Held once, a cosmetic two tiers give would leave the second tier empty.
        const other = rewardTracks.flatMap((of) => withChanges(schedules[of], of, changes)
          .map((entry) => ({ ...entry, of }))).find((entry) => entry.rewards.some((given) => given.templateId.toLowerCase() === cosmetic.toLowerCase()));
        if (other) return invalid(`Tier ${other.level} already gives ${describeCosmetics([cosmetic])[0].name}`);
        changes[key] = { ...changes[key], [epic]: cosmetic };
      }
      return saved(changes);
    });
  });

  // The broken challenges (profiles/challenges.js brokenChallenges) the season's data holds (call inside inBuild).
  // An entry is the season's when one of its builds is of it (CoreV2 #318: 4.2's are listed on Season 4 only).
  const brokenOfSeason = () => {
    const season = seasonOfBuild();
    return brokenChallenges
      .filter((entry) => getAthenaQuest(entry.quest) && entry.builds.some((build) => inBuild(build, seasonOfBuild) === season))
      .map((entry) => ({ ...entry }));
  };

  // Complete the challenges that cannot be completed on the build (Core-Backend #269): {enabled}. A player gets them
  // completed at their next login.
  router.post("/admin/api/battlepass/broken-challenges", (req, res) => {
    if (typeof req.body?.enabled !== "boolean") {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "enabled must be true or false");
    }
    const updated = settings.update({ completeBrokenChallenges: req.body.enabled });
    res.json({ success: true, enabled: completeBrokenChallenges(updated), list: brokenChallenges });
  });

  router.post("/admin/api/battlepass/config", (req, res) => {
    if (typeof req.body !== "object" || req.body === null) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "Invalid battle pass configuration body");
    }
    const updated = settings.update({ battlepass: req.body });
    res.json({
      success: true,
      config: updated.battlepass,
      milestones: enrichedMilestones(updated.battlepass)
    });
  });

  // A season's weekly challenge settings from a request ({mode, startDate, startTime, intervalDays, manualWeeks,
  // weeksAvailable}; values may be strings, a query's), the saved entry or the reason it is refused (call inside inBuild).
  const challengeEntryOf = (body, total) => {
    if (!challengeModes.includes(body.mode)) return { error: `mode must be one of ${challengeModes.join(", ")}` };
    const entry = { mode: body.mode };
    if (body.mode === "interval") {
      if (typeof body.startDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.startDate) || Number.isNaN(Date.parse(`${body.startDate}T00:00:00Z`))) {
        return { error: "startDate must be a date, YYYY-MM-DD" };
      }
      entry.startDate = body.startDate;
      if (body.startTime !== undefined) {
        if (!timeOnly(body.startTime)) return { error: "startTime must be a time, HH:MM (UTC)" };
        entry.startTime = body.startTime;
      }
    }
    const whole = (name, low, high) => {
      if (body[name] === undefined) return true;
      const num = Number(body[name]);
      if (body[name] === "" || !Number.isInteger(num) || num < low || num > high) return false;
      entry[name] = num;
      return true;
    };
    if (!whole("intervalDays", 1, 60)) return { error: "intervalDays must be 1 to 60" };
    if (!whole("manualWeeks", 0, total)) return { error: `manualWeeks must be 0 to ${total}` };
    if (!whole("weeksAvailable", 1, total)) return { error: `weeksAvailable must be 1 to ${total}` };
    return { entry };
  };

  // The weeks a draft of a season's weekly challenge settings would have (Core-Backend #380), for the panel's table while
  // the form is edited: the query is the settings route's body ({season, mode, startDate, startTime, ...}). It is weekPlan's
  // own calculation, so the table and the backend agree. Nothing is saved.
  router.get("/admin/api/battlepass/challenges/preview", (req, res) => {
    const query = req.query ?? {};
    const season = requestedSeasonOf(query.season ?? 3);
    const invalid = (message) => sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", message);
    return inBuild(buildOfSeason(season), () => {
      const total = challengeWeekCount();
      if (!total) return invalid(`${seasonName(season)} has no weekly challenges`);
      const parsed = challengeEntryOf(query, total);
      if (parsed.error) return invalid(parsed.error);
      res.json({ now: new Date().toISOString(), challenges: onSeasonPage(() => previewPlan(parsed.entry, new Date(), settings?.get?.())) });
    });
  });

  // How a season's weekly challenges unlock (Core-Backend #207, #219, profiles/challenges.js): {season (default 3), mode
  // "original" | "interval" | "manual", startDate "YYYY-MM-DD", intervalDays 1-60, manualWeeks, weeksAvailable}, or
  // {allUnlocked}: true is "Unlock all weeks now" (manual, every week), false the original dates. A player gets the weeks
  // at their next login.
  router.post("/admin/api/battlepass/challenges", (req, res) => {
    const body = req.body ?? {};
    const season = requestedSeasonOf(body.season ?? 3);
    const invalid = (message) => sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", message);
    return inBuild(buildOfSeason(season), () => {
      const total = challengeWeekCount();
      if (!total) return invalid(`${seasonName(season)} has no weekly challenges`);
      let entry;
      if (body.allUnlocked !== undefined) {
        if (typeof body.allUnlocked !== "boolean") return invalid("allUnlocked must be true or false");
        entry = body.allUnlocked ? { mode: "manual", manualWeeks: total, weeksAvailable: total } : { mode: "original" };
      } else {
        const parsed = challengeEntryOf(body, total);
        if (parsed.error) return invalid(parsed.error);
        entry = parsed.entry;
      }
      const updated = settings.update({ challengesAllUnlocked: false, challengeUnlock: { [`season${season}`]: entry } });
      res.json({ success: true, challengesAllUnlocked: challengesAllUnlocked(updated), challenges: onSeasonPage(() => weekPlan(new Date(), updated)) });
    });
  });

  // How an event's challenges unlock (Core-Backend #345, profiles/challenges.js eventPlan): {season (default 6), schedule,
  // mode "original" | "manual", manualParts}, or {season, schedule, allUnlocked}: true is "Unlock all parts now" (manual,
  // every part), false the original days. A player gets the parts at their next login.
  router.post("/admin/api/battlepass/event-challenges", (req, res) => {
    const body = req.body ?? {};
    const season = requestedSeasonOf(body.season ?? 6);
    const invalid = (message) => sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", message);
    return inBuild(buildOfSeason(season), () => {
      const schedule = String(body.schedule ?? "").toLowerCase();
      if (!eventDaySchedules().includes(schedule)) return invalid(`${seasonName(season)} has no event challenges named ${body.schedule}`);
      const { totalParts, givenParts } = eventPlan(schedule, new Date(), settings?.get?.());
      let entry;
      if (body.allUnlocked !== undefined) {
        if (typeof body.allUnlocked !== "boolean") return invalid("allUnlocked must be true or false");
        entry = body.allUnlocked ? { mode: "manual", manualParts: totalParts } : { mode: "original" };
      } else {
        if (!eventChallengeModes.includes(body.mode)) return invalid(`mode must be one of ${eventChallengeModes.join(", ")}`);
        entry = { mode: body.mode };
        if (body.manualParts !== undefined) {
          const parts = Number(body.manualParts);
          if (!Number.isInteger(parts) || parts < givenParts || parts > totalParts) return invalid(`manualParts must be ${givenParts} to ${totalParts}`);
          entry.manualParts = parts;
        }
      }
      const updated = settings.update({ eventChallengeUnlock: { [schedule]: entry } });
      res.json({ success: true, eventChallenges: withoutSeasonStartRecording(() => eventDaySchedules().map((id) => eventPlan(id, new Date(), updated))) });
    });
  });

  router.post("/admin/api/battlepass/actions/reset-defaults", (req, res) => {
    const updated = settings.update({ battlepass: defaultBattlePass });
    res.json({
      success: true,
      config: updated.battlepass,
      milestones: enrichedMilestones(updated.battlepass)
    });
  });

  // The game modes a session's server hosts by the server game modes (#227, matchmaking/server-modes.js), by name, or null
  // for any: its IP is the one it registered from, its port its game port.
  function hostedModesOf(session) {
    return serverModesOf(session.sourceAddress, session.serverPort, settings?.get?.().serverGameModes ?? [])?.map(serverModeLabel) ?? null;
  }

  function getMatchmakingPayload() {
    const s = settings?.get?.() ?? {};
    const modes = s.matchmakingModes ?? defaultMatchmakingModes;
    const serverLimits = s.serverLimits ?? defaultServerLimits;
    const sessionList = (sessions?.list?.() ?? []).map((session) => ({ ...sessionSummary(session), hostedModes: hostedModesOf(session) }));
    // The LTMs by season, their original dates and whether those hold now (Core-Backend #190, #191).
    const schedule = withoutSeasonStartRecording(() => ltmSchedule(s, new Date()));

    const regions = serverRegionCodes;
    const modeKeys = ["solo", "duo", "squad", ...ltmIds];
    const serverCounts = {};
    for (const r of regions) {
      serverCounts[r] = Object.fromEntries(modeKeys.map((m) => [m, 0]));
      for (const m of modeKeys) {
        if (matchmaker?.activeServersCount) {
          serverCounts[r][m] = matchmaker.activeServersCount(r, m);
        }
      }
    }

    const playlists = [
      {
        id: "solo",
        name: "Solo",
        playlistId: 2,
        code: "Playlist_DefaultSolo",
        teamCount: 100,
        teamSize: 1,
        squadSize: 1,
        maxPlayers: 100,
        enabled: modes.solo !== false,
        description: "100 solo combatants drop into Battle Royale. Last player standing wins."
      },
      {
        id: "duo",
        name: "Duos",
        playlistId: 10,
        code: "Playlist_DefaultDuo",
        teamCount: 100,
        teamSize: 2,
        squadSize: 2,
        maxPlayers: 100,
        enabled: modes.duo !== false,
        description: "Teams of two drop into Battle Royale. Supports fill and no-fill squad options."
      },
      {
        id: "squad",
        name: "Squads",
        playlistId: 9,
        code: "Playlist_DefaultSquad",
        teamCount: 100,
        teamSize: 4,
        squadSize: 4,
        maxPlayers: 100,
        enabled: modes.squad !== false,
        description: "Squads of up to four players battle for the Victory Royale."
      },
      // The limited-time modes (events/ltms.js): 50v50, then the lobby's event queues.
      {
        id: "fiftyFifty",
        name: "50v50",
        playlistId: 11,
        code: "Playlist_50v50",
        teamCount: 2,
        teamSize: 50,
        squadSize: 4,
        maxPlayers: 100,
        enabled: modes.fiftyFifty !== false,
        description: "Limited-time mode from 1.10: two massive teams of 50 clash in an all-out war."
      },
      {
        id: "shootingTest",
        name: "Shooting Test #1",
        playlistId: 15,
        code: "AthenaEvent1",
        teamCount: 100,
        teamSize: 1,
        squadSize: 1,
        maxPlayers: 100,
        enabled: modes.shootingTest === true,
        description: "Limited-time mode of 2.4 to 2.5: weapon accuracy for a more precise aim (first-shot accuracy, less headshot damage, damage fall-off). Solo from 2.4.2, squads on 2.4. Off by default."
      },
      // The other event queues (Core-Backend #190, #191) and 3.5.1's playlists (#257), with their teams on the last build
      // that has them (the matchmaking's, playlistTeamsOf; 100 teams of 4 for one it doesn't know).
      ...schedule.list.filter((ltm) => ltm.id !== "fiftyFifty" && ltm.id !== "shootingTest").map((ltm) => {
        // 10.40's Creative island LTMs (#466) share PlaylistId 35: their own assets' teams.
        const teams = ltm.playlistTeams ?? playlistTeamsOf(`${ltm.lastBuild}:0:NA:${ltm.playlistId}`, ltm.lastBuild) ?? { maxTeamCount: 100, maxTeamSize: 4, maxSquadSize: 4 };
        return {
          id: ltm.id,
          name: ltm.name351 ? `${ltm.name} / ${ltm.name351}` : ltm.name,
          playlistId: ltm.playlistId,
          // Its event queue, and from 3.5.1 its playlist asset's PlaylistName (3.5.1's own playlists have only that).
          code: [ltm.queue && `AthenaEvent${ltm.queue}`, ltm.playlistName].filter(Boolean).join(" / "),
          teamCount: teams.maxTeamCount,
          teamSize: teams.maxTeamSize,
          squadSize: teams.maxSquadSize,
          maxPlayers: 100,
          enabled: modes[ltm.id] === true,
          description: `Limited-time mode: ${ltm.description} Off by default.`
        };
      })
    ];

    return {
      modes,
      serverLimits,
      serverCounts,
      serverRegions: s.serverRegions ?? [],
      // The panel's regions in its order, North America (NA) the group of NA-East and NA-West (matchmaking/regions.js, #123).
      regions: regions.map((code) => ({ code, label: regionLabels[code] })),
      // Each region's hosting IPs and the custom matchmaking servers (#227), their accounts with their names.
      regionHostingIps: s.regionHostingIps ?? {},
      // Each region's QoS ping servers, what the client's Auto region pings (#123, matchmaking/qos.js), and the UDP port
      // this backend answers them on (main.js; null when it doesn't).
      regionPingServers: s.regionPingServers ?? {},
      qosPingPort: network?.qosPing?.port ?? null,
      customMatchServers: (s.customMatchServers ?? []).map((entry) => ({ ...entry,
        accounts: entry.accounts.map((id) => ({ id, displayName: accounts.get(id)?.displayName ?? id })) })),
      customMatchFallback: s.customMatchFallback === true,
      customMatchNoRewards: s.customMatchNoRewards !== false,
      // The server game modes (#227): the rules, and the modes the panel offers for them ([{value, label, detail, group}]).
      serverGameModes: s.serverGameModes ?? [],
      serverGameModeOptions: serverModeOptions(),
      timing: {
        gatherSeconds: s.matchmakingGatherSeconds ?? 10,
        warmupSeconds: s.warmupSeconds ?? null,
        lateJoin: s.lateJoin === true,
        regionFallback: s.regionFallback !== false,
        matchStartCountdown: s.matchStartCountdown !== false,
        matchStartBufferSeconds: s.matchStartBufferSeconds ?? 25
      },
      // The player bots (CoreV2 #233), with the game modes they play in (#352: {<playlists' id>: boolean}, every one on
      // unless turned off).
      // modeCounts: each mode's own bot count, {<id>: 0 to 100}; a mode left out plays with the shared count. fillLobby:
      // the modes whose lobbies bots fill to the match's size, {<id>: true}.
      bots: { ...s.bots, modes: sanitizeBotModes(s.bots?.modes), modeCounts: sanitizeBotModeCounts(s.bots?.modeCounts),
        fillLobby: sanitizeBotFillLobby(s.bots?.fillLobby), noCustomMatchBots: s.bots?.noCustomMatchBots !== false,
        skill: botSkillValue(s.bots?.skill), mmr: s.bots?.mmr ?? hardMmr },
      rewards: {
        enabled: s.battleRoyaleVbucks === true,
        modes: s.battleRoyaleRewards ?? {}
      },
      playlists,
      ltms: schedule,
      // The players with the Custom Matchmaking permission (#186).
      customMatchmaking: accounts.list().filter((account) => account.customMatchmaking === true)
        .map(({ id, displayName }) => ({ id, displayName })).sort((a, b) => a.displayName.localeCompare(b.displayName)),
      sessions: sessionList
    };
  }

  router.get("/admin/api/matchmaking/overview", (req, res) => {
    res.json(getMatchmakingPayload());
  });

  router.post("/admin/api/matchmaking/config", (req, res) => {
    if (typeof req.body !== "object" || req.body === null) {
      return sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", "Invalid matchmaking configuration body");
    }
    const update = {};
    if (req.body.modes && typeof req.body.modes === "object") {
      update.matchmakingModes = req.body.modes;
    }
    if (req.body.serverLimits && typeof req.body.serverLimits === "object") {
      update.serverLimits = req.body.serverLimits;
    }
    if (req.body.serverRegions !== undefined) update.serverRegions = req.body.serverRegions;
    // Each region's hosting IPs (#227): { NA: ["203.0.113.0/24"] }, every entry an IP address or CIDR range.
    if (req.body.regionHostingIps !== undefined) {
      const value = req.body.regionHostingIps;
      if (!value || typeof value !== "object" || Array.isArray(value)) return invalid(res, "regionHostingIps must map regions to lists of IP addresses or CIDR ranges");
      for (const [region, list] of Object.entries(value)) {
        if (!regionList(region)?.length) return invalid(res, `Unknown region ${region}`);
        if (!Array.isArray(list)) return invalid(res, `${region}'s hosting IPs must be a list`);
        if (list.length > maxIpRanges) return invalid(res, `At most ${maxIpRanges} hosting IPs can be listed for ${region}`);
        const bad = invalidIpRanges(list);
        if (bad.length) return invalid(res, `Not an IP address or CIDR range (${region}): ${bad.map(String).join(", ")}`);
      }
      update.regionHostingIps = value;
    }
    // Each region's QoS ping servers (#123): { EU: ["203.0.113.5", "ping.example.org:22222"] }, IPv4 addresses or host names.
    if (req.body.regionPingServers !== undefined) {
      const value = req.body.regionPingServers;
      if (!value || typeof value !== "object" || Array.isArray(value)) return invalid(res, "regionPingServers must map regions to lists of ping servers");
      for (const [region, list] of Object.entries(value)) {
        if (!regionList(region)?.length) return invalid(res, `Unknown region ${region}`);
        if (!Array.isArray(list)) return invalid(res, `${region}'s ping servers must be a list`);
        if (list.length > maxPingServers) return invalid(res, `At most ${maxPingServers} ping servers can be listed for ${region}`);
        const bad = invalidPingServers(list);
        if (bad.length) return invalid(res, `Not an IPv4 address or host name, with an optional port (${region}): ${bad.map(String).join(", ")}`);
      }
      update.regionPingServers = value;
    }
    // The custom matchmaking servers (#227): [{ address, keys, accounts }], accounts by id or display name.
    if (req.body.customMatchServers !== undefined) {
      const list = req.body.customMatchServers;
      if (!Array.isArray(list)) return invalid(res, "customMatchServers must be a list");
      if (list.length > maxCustomServers) return invalid(res, `At most ${maxCustomServers} custom matchmaking servers can be listed`);
      const entries = [];
      for (const entry of list) {
        const problem = customServerProblem(entry);
        if (problem) return invalid(res, problem);
        const ids = [];
        for (const name of Array.isArray(entry?.accounts) ? entry.accounts : []) {
          const account = typeof name === "string" ? accounts.get(name) ?? accounts.findByName(name) : null;
          if (!account) return invalid(res, `No player named ${String(name)}`);
          ids.push(account.id);
        }
        entries.push({ address: typeof entry === "string" ? entry : entry.address, keys: Array.isArray(entry?.keys) ? entry.keys : [], accounts: ids });
      }
      update.customMatchServers = entries;
    }
    if (typeof req.body.customMatchFallback === "boolean") update.customMatchFallback = req.body.customMatchFallback;
    // The server game modes (#227): [{ address (an IP, IP:port or CIDR range), port (null for any), modes }].
    if (req.body.serverGameModes !== undefined) {
      const list = req.body.serverGameModes;
      if (!Array.isArray(list)) return invalid(res, "serverGameModes must be a list");
      if (list.length > maxServerModeRules) return invalid(res, `At most ${maxServerModeRules} server game mode rules can be listed`);
      for (const entry of list) {
        const problem = serverModeRuleProblem(entry);
        if (problem) return invalid(res, problem);
      }
      update.serverGameModes = list;
    }
    if (typeof req.body.customMatchNoRewards === "boolean") update.customMatchNoRewards = req.body.customMatchNoRewards;
    if (typeof req.body.ltmOriginalDates === "boolean") update.ltmOriginalDates = req.body.ltmOriginalDates;
    // Every game mode on for every build (events/ltms.js allGameModesOn), over the switches and Original dates.
    if (typeof req.body.allGameModes === "boolean") update.allGameModes = req.body.allGameModes;
    // 6.20's and 6.21's Fortnitemares modes in the default modes' place while on (#348, events/ltms.js defaultReplacements).
    if (typeof req.body.fortnitemaresReplacesDefaults === "boolean") update.fortnitemaresReplacesDefaults = req.body.fortnitemaresReplacesDefaults;
    // With Original dates, Fortnitemares Duos' and Squads' launch-day outage on 6.20 (#367, events/ltms.js fortnitemaresOutage).
    if (typeof req.body.fortnitemaresOutage === "boolean") update.fortnitemaresOutage = req.body.fortnitemaresOutage;
    // A live event with its own playlist offers it alone around the event (#436, events/eventplaylists.js).
    if (typeof req.body.lockEventPlaylists === "boolean") update.lockEventPlaylists = req.body.lockEventPlaylists;
    // Close Encounters' whole day or hour (Core-Backend #258): {wholeDay, hour 0 to 23}.
    if (req.body.ltmCloseEncounters && typeof req.body.ltmCloseEncounters === "object") update.ltmCloseEncounters = req.body.ltmCloseEncounters;
    if (req.body.timing && typeof req.body.timing === "object") {
      if (req.body.timing.gatherSeconds !== undefined) {
        const g = Number(req.body.timing.gatherSeconds);
        if (Number.isInteger(g) && g >= 0 && g <= 300) update.matchmakingGatherSeconds = g;
      }
      if (req.body.timing.warmupSeconds !== undefined) {
        if (req.body.timing.warmupSeconds === null || req.body.timing.warmupSeconds === "") {
          update.warmupSeconds = null;
        } else {
          const w = Number(req.body.timing.warmupSeconds);
          if (Number.isInteger(w) && w >= 10 && w <= 1800) update.warmupSeconds = w;
        }
      }
      if (typeof req.body.timing.lateJoin === "boolean") update.lateJoin = req.body.timing.lateJoin;
      if (typeof req.body.timing.regionFallback === "boolean") update.regionFallback = req.body.timing.regionFallback;
      if (typeof req.body.timing.matchStartCountdown === "boolean") update.matchStartCountdown = req.body.timing.matchStartCountdown;
      if (req.body.timing.matchStartBufferSeconds !== undefined) update.matchStartBufferSeconds = req.body.timing.matchStartBufferSeconds;
    }
    if (req.body.bots && typeof req.body.bots === "object") update.bots = req.body.bots;
    if (req.body.rewards && typeof req.body.rewards === "object") {
      if (typeof req.body.rewards.enabled === "boolean") update.battleRoyaleVbucks = req.body.rewards.enabled;
      if (req.body.rewards.modes && typeof req.body.rewards.modes === "object") {
        update.battleRoyaleRewards = req.body.rewards.modes;
      }
    }
    settings.update(update);
    res.json({ success: true, ...getMatchmakingPayload() });
  });

  router.post("/admin/api/matchmaking/actions/reset-defaults", (req, res) => {
    settings.update({
      matchmakingModes: defaultMatchmakingModes,
      ltmOriginalDates: false,
      allGameModes: false,
      ltmCloseEncounters: { wholeDay: true, hour: 0 },
      fortnitemaresReplacesDefaults: true,
      fortnitemaresOutage: false,
      lockEventPlaylists: true,
      serverLimits: defaultServerLimits,
      matchmakingGatherSeconds: 10,
      warmupSeconds: defaultWarmupSeconds,
      lateJoin: false,
      regionFallback: true,
      matchStartCountdown: true,
      matchStartBufferSeconds: 25,
      bots: defaultBots(),
      serverRegions: []
    });
    res.json({ success: true, ...getMatchmakingPayload() });
  });

  // Support-A-Creator (Core-Backend #349, store/creators.js): the accounts that are creators, each with a code of its own
  // that players enter in 6.02 and later's item shop, on or off; what they have been paid (store/creatorpayouts.js); the
  // payout's share and the Twitch Prime packs' switch (both /admin/api/settings). Codes are told apart in any case, as
  // the game compares them, and only these routes, behind the admin gate, make anyone a creator.
  const creatorPayouts = context.creatorPayouts;
  const nameOf = (accountId) => accounts.get(accountId)?.displayName ?? null;
  function creatorsView() {
    const value = settings.get();
    return {
      payoutPercent: payoutPercent(value),
      // What Epic paid its creators, for the panel's note.
      epicPayoutPercent: 5,
      twitchPrimePacks: value.creatorTwitchPrimePacks !== false,
      maxCreators,
      creators: creatorList(value).map((creator) => ({
        ...creator,
        displayName: creator.accountId ? nameOf(creator.accountId) : null,
        accountMissing: Boolean(creator.accountId && !accounts.get(creator.accountId)),
        totals: creator.accountId && creatorPayouts ? creatorPayouts.totals(creator.accountId) : null,
        recent: creator.accountId && creatorPayouts
          ? creatorPayouts.recent(creator.accountId, 5).map((entry) => ({ ...entry, buyerName: nameOf(entry.buyerAccountId) })) : []
      }))
    };
  }
  // The creator account a request names, by id or display name: {account} or {error}.
  function creatorAccount(value) {
    const typed = typeof value === "string" ? value.trim() : "";
    if (!typed) return { error: "Pick the account that gets the code" };
    const account = accounts.get(typed) ?? accounts.findByName(typed);
    if (!account || !isPlayer(account)) return { error: `No player account ${typed}` };
    return { account };
  }
  // A code a request gives, checked against the other creators (`except`, the one being changed): {code} or {error}.
  function creatorCode(value, list, except = null) {
    const code = typeof value === "string" ? value.trim() : "";
    if (!creatorCodePattern.test(code)) return { error: "A creator code is 3 to 32 letters, digits, spaces, _ . or -, starting with a letter or digit" };
    const taken = list.find((creator) => creator.id !== except && creator.code.toLowerCase() === code.toLowerCase());
    if (taken) return { error: `${taken.code} is already a creator code` };
    return { code };
  }
  const saveCreators = (list) => settings.update({ creators: list });

  router.get("/admin/api/creators", (req, res) => res.json(creatorsView()));

  // {account (id or display name), code, enabled (default true)}: a new creator.
  router.post("/admin/api/creators", (req, res) => {
    const list = creatorList(settings.get());
    if (list.length >= maxCreators) return invalid(res, `There can be at most ${maxCreators} creators`);
    const { account, error } = creatorAccount(req.body?.account ?? req.body?.accountId);
    if (error) return invalid(res, error);
    if (list.some((creator) => creator.accountId === account.id)) return invalid(res, `${account.displayName} is already a creator`);
    const code = creatorCode(req.body?.code, list);
    if (code.error) return invalid(res, code.error);
    if (req.body?.enabled !== undefined && typeof req.body.enabled !== "boolean") return invalid(res, "enabled must be true or false");
    saveCreators([...list, { id: crypto.randomUUID(), accountId: account.id, code: code.code, enabled: req.body?.enabled !== false, added: new Date().toISOString() }]);
    log("Support-A-Creator", `${account.displayName} (${account.id}) is a creator with code ${code.code}${req.body?.enabled === false ? ", disabled" : ""}`);
    res.json(creatorsView());
  });

  // {code?, enabled?, account?}: a creator's code, switch or account changes.
  router.post("/admin/api/creators/:id", (req, res) => {
    const list = creatorList(settings.get());
    const creator = list.find((entry) => entry.id === req.params.id);
    if (!creator) return notFound(res, req.originalUrl);
    const changed = { ...creator };
    if (req.body?.code !== undefined) {
      const code = creatorCode(req.body.code, list, creator.id);
      if (code.error) return invalid(res, code.error);
      changed.code = code.code;
    }
    if (req.body?.enabled !== undefined) {
      if (typeof req.body.enabled !== "boolean") return invalid(res, "enabled must be true or false");
      changed.enabled = req.body.enabled;
    }
    if (req.body?.account !== undefined || req.body?.accountId !== undefined) {
      const { account, error } = creatorAccount(req.body?.account ?? req.body?.accountId);
      if (error) return invalid(res, error);
      if (list.some((entry) => entry.id !== creator.id && entry.accountId === account.id)) return invalid(res, `${account.displayName} is already a creator`);
      changed.accountId = account.id;
    }
    saveCreators(list.map((entry) => (entry.id === creator.id ? changed : entry)));
    log("Support-A-Creator", `Creator ${changed.code} (${changed.accountId ?? "no account"}) is ${changed.enabled ? "enabled" : "disabled"}`);
    res.json(creatorsView());
  });

  router.delete("/admin/api/creators/:id", (req, res) => {
    const list = creatorList(settings.get());
    const creator = list.find((entry) => entry.id === req.params.id);
    if (!creator) return notFound(res, req.originalUrl);
    saveCreators(list.filter((entry) => entry.id !== creator.id));
    log("Support-A-Creator", `Creator code ${creator.code} removed`);
    res.json(creatorsView());
  });

  router.get("/admin/api/shop", (req, res) => {
    const s = requestedSeasonOf(req.query.season);
    res.json(getShopPayload(s));
  });

  router.post("/admin/api/shop", (req, res) => {
    if (!settings?.update) return invalid(res, "Settings store not available");
    const currentConfig = settings.get?.()?.itemShop ?? { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7 };
    const mode = ["fnbr", "random", "custom"].includes(req.body?.mode) ? req.body.mode : currentConfig.mode;
    const update = { mode };

    if (req.body?.rotationHour !== undefined) {
      const h = Number(req.body.rotationHour);
      if (Number.isInteger(h) && h >= 0 && h <= 23) update.rotationHour = h;
    }
    if (req.body?.weeklyDurationDays !== undefined) {
      const d = Number(req.body.weeklyDurationDays);
      if (Number.isInteger(d) && d >= 1 && d <= 30) update.weeklyDurationDays = d;
    }

    if (req.body?.custom && typeof req.body.custom === "object") {
      // A bundle (store/itemshop.js bundleOffer), Epic's by its key or the host's own, is refused when it is wrong: without its
      // bundle the entry would sell the first item at the bundle's price.
      const problems = [];
      const bundleIds = new Set();
      const bundleMeta = ({ bundle, own }, price) => {
        const epic = own ? null : Object.hasOwn(epicBundles, String(bundle)) && epicBundles[bundle];
        const name = own ? String(own.name ?? "").replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim() : epic?.title ?? "";
        const called = name || "A bundle";
        if (!own && !epic) return problems.push(`Core knows no Epic bundle named ${String(bundle).slice(0, 50)}`);
        if (!Number.isInteger(price) || price < 1 || price > bundleLimits.maxPrice) {
          return problems.push(`${called} needs a price from 1 to ${bundleLimits.maxPrice} V-Bucks`);
        }
        if (epic) {
          if (bundleIds.has(bundle)) return problems.push(`${name} is listed twice`);
          bundleIds.add(bundle);
          return { templateId: epic.items[0], meta: { bundle } };
        }
        if (!name || name.length > bundleLimits.name) return problems.push(`A bundle needs a name of up to ${bundleLimits.name} characters`);
        const asked = Array.isArray(own.items) ? own.items : [];
        if (asked.length > bundleLimits.maxItems) return problems.push(`${name} has more than ${bundleLimits.maxItems} items`);
        const items = asked.map((id) => (typeof id === "string" ? customShopItemId(id) : null));
        const unknown = items.findIndex((id) => !id);
        if (unknown >= 0) return problems.push(`${name} has an item the shop can't sell: ${String(asked[unknown]).slice(0, 80)}`);
        const unique = [...new Set(items)];
        if (unique.length < bundleLimits.minItems) return problems.push(`${name} needs ${bundleLimits.minItems} different items or more`);
        // The offer's id is the bundle's own, kept when the shop is saved again.
        const id = typeof own.id === "string" && /^[a-z0-9]{1,32}$/.test(own.id) && !bundleIds.has(`own:${own.id}`) ? own.id : crypto.randomBytes(6).toString("hex");
        bundleIds.add(`own:${id}`);
        return { templateId: unique[0], meta: { own: { id, name, items: unique } } };
      };
      const sanitizeList = (list) => {
        if (!Array.isArray(list)) return [];
        return list
          .filter((item) => Array.isArray(item) && typeof item[0] === "string" && item[0].trim())
          .map(([templateId, price, tile]) => {
            // A history day's tile ({tile, banner}, store/itemshop.js tileOf) carries over into a custom shop seeded from it.
            const kept = tile && typeof tile === "object" ? {
              ...(Math.floor(Number(tile.tile)) > 0 ? { tile: Math.floor(Number(tile.tile)) } : {}),
              ...(typeof tile.banner === "string" && /^[A-Za-z]+$/.test(tile.banner) ? { banner: tile.banner } : {})
            } : {};
            if (tile && typeof tile === "object" && (tile.bundle || tile.own)) {
              const bundle = bundleMeta(tile, Number(price));
              return typeof bundle === "object" ? [bundle.templateId, Number(price), { ...kept, ...bundle.meta }] : null;
            }
            const entry = [templateId.trim(), Math.max(0, Math.floor(Number(price) || 800))];
            return Object.keys(kept).length ? [...entry, kept] : entry;
          });
      };
      update.custom = {
        featured: sanitizeList(req.body.custom.featured),
        daily: sanitizeList(req.body.custom.daily)
      };
      if (problems.length) return invalid(res, problems[0]);
    }

    settings.update({ itemShop: update });
    const s = requestedSeasonOf(req.query.season || req.body?.season);
    res.json(getShopPayload(s));
  });

  router.post("/admin/api/shop/randomize", (req, res) => {
    if (!settings?.update) return invalid(res, "Settings store not available");
    const newSeed = crypto.randomBytes(4).toString("hex");
    settings.update({
      itemShop: {
        mode: "random",
        random: {
          seed: newSeed,
          rerolledAt: new Date().toISOString()
        }
      }
    });
    const s = requestedSeasonOf(req.query.season || req.body?.season);
    res.json(getShopPayload(s));
  });

  router.post("/admin/api/shop/reset", (req, res) => {
    if (!settings?.update) return invalid(res, "Settings store not available");
    settings.update({
      itemShop: {
        mode: "fnbr",
        rotationHour: 0,
        weeklyDurationDays: 7,
        custom: null,
        random: null
      }
    });
    const s = requestedSeasonOf(req.query.season || req.body?.season);
    res.json(getShopPayload(s));
  });

  // Redeem Codes & Rewards (Promotional & Friend Codes)
  router.get("/admin/api/codes", (req, res) => {
    if (!context.friendCodes?.list) return res.json([]);
    const folder = req.query.folder ? String(req.query.folder).trim() : null;
    const type = req.query.type ? String(req.query.type).trim() : null;
    if (type === "friend") {
      return res.json(context.friendCodes.listPlayerFriendCodes());
    }
    if (type === "promotional" || folder) {
      return res.json(context.friendCodes.listPromotionalCodes(folder));
    }
    res.json(context.friendCodes.list());
  });

  router.post("/admin/api/codes", (req, res) => {
    if (!context.friendCodes?.create) return invalid(res, "Friend codes store not available");
    // A code promises only items some build has, so redeeming it can give them all.
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const unknownItem = items.find((item) => item && typeof item.templateId === "string" && item.templateId.trim() && !rewardItem(item.templateId));
    if (unknownItem) return invalid(res, `Unknown item ${unknownItem.templateId}: no build's game data has it (a cosmetic must be a locker item)`);
    try {
      const created = context.friendCodes.create(req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      return invalid(res, err.message);
    }
  });

  router.delete("/admin/api/codes/:code", (req, res) => {
    if (!context.friendCodes?.delete) return invalid(res, "Friend codes store not available");
    const success = context.friendCodes.delete(req.params.code);
    if (!success) return notFound(res, `Code "${req.params.code}" not found`);
    res.json({ success: true, deleted: req.params.code });
  });

  // Tournaments (Core-Backend #263, tournaments/store.js): the tournament playlists, their events with each one's
  // leaderboard of points, and the admin's create, reset, end and delete; and an event's custom scoring (#280): its own
  // placement table and points an elimination, or back to its preset's.
  const tournamentView = (event) => ({ ...event, players: undefined, paid: undefined, status: statusOf(event), scoring: event.scoring ?? null,
    servers: event.servers ?? [], bots: event.bots ?? null,
    // Its times (#364, tournaments/store.js windowsOf): its own one, or the admin's, each with how it stands now and the
    // matches played in it (a time with matches can't be removed).
    windows: windowsOf(event).map((window) => {
      const now = Date.now();
      const status = event.endedAt || (window.endsAt && Date.parse(window.endsAt) <= now) ? "ended"
        : window.startsAt && Date.parse(window.startsAt) > now ? "scheduled" : "running";
      return { ...window, status, matches: matchesInWindow(event, window.id) };
    }),
    // Its prizes (#361, tournaments/payouts.js), as they read, and who was given which (account: [payoutKey]).
    payoutTable: event.payoutTable ?? [], payoutLines: payoutLines(event),
    paidPlayers: Object.fromEntries(Object.entries(event.paid ?? {}).map(([accountId, keys]) => [accountId, Object.keys(keys)])),
    effectiveScoring: (({ placementPoints, pointsPerElimination, eliminationPoints = [] }) => ({ placementPoints, pointsPerElimination,
      ...(eliminationPoints.length ? { eliminationPoints } : {}) }))(scoringOf(event)),
    playerCount: Object.keys(event.players ?? {}).length,
    // Its texts and colours in the game (#383, tournaments/store.js validateDisplay): the admin's, {} for Core's own.
    display: event.display ?? {},
    // Invite only (#383): {eventId, places, eventName (null when that event was deleted), invited: how many now}, or null.
    qualifier: event.qualifier ? { ...event.qualifier, eventName: context.tournaments.get(event.qualifier.eventId)?.name ?? null,
      invited: context.tournaments.invitedTo(event)?.size ?? 0 } : null,
    leaderboard: leaderboardOf(event, (accountId) => accounts.get(accountId)?.displayName ?? accountId) });
  const tournamentsPayload = () => ({
    // inGame: 6.10's Showdown playlists, whose events the client's Events tab lists (tournaments/showdown.js).
    playlists: tournamentPlaylists.map(({ id, name, playlistId, builds, seasons, teams, inGame }) => ({ id, name, playlistId, inGame, seasons, teams,
      versions: [...new Set(builds.map((build) => versionOf(build)))] })),
    // The Events tab hidden while it has no tournament (settings hideEmptyEventsTab, set with /admin/api/settings).
    hideEmptyEventsTab: context.settings?.get?.()?.hideEmptyEventsTab === true,
    // An in-game event's picture slots (#336), each with Core's own picture (a path on this backend) or none.
    imageSlots: showdownImageSlots.map(({ key, label, size, file }) => ({ key, label, size, default: file ? `${showdownImagePath}/${file}` : null })),
    // The event the game's lobby plays now (the client's current event, tournaments/showdown.js): one at a time.
    currentInGameEvent: currentShowdownEvent(showdownBuild, new Date(), context.tournaments)?.id ?? null,
    rulesets: Object.entries(rulesets).map(([id, ruleset]) => ({ id, ...ruleset })),
    // The preset a new event starts on (#427): Epic's in-game one on an in-game playlist, whose tiers are a point each as
    // the match HUD's running total counts them.
    defaultRulesets: { inGame: defaultInGameRuleset, other: defaultRuleset },
    // The most times an event can have (#364): as many as the game's EVENT DETAILS lists.
    maxWindows,
    // An in-game event's texts and colours (#383): the fields, and Core's own colours.
    displayFields: { texts: displayTextFields, colors: displayColorFields, defaultColors: showdownColors },
    maxQualifierPlaces,
    // Epic's Winter Royale of 2018 (#383, tournaments/winterroyale.js): its regions and Epic's own first day.
    winterRoyale: { regions: Object.entries(winterRoyaleRegions).map(([id, { name }]) => ({ id, name })), firstDay: winterRoyaleFirstDay },
    events: context.tournaments.list().map(tournamentView),
    // Epic's own events of Seasons 8 to 12 (#554, tournaments/epicseason.js), which the game's Compete tab lists on its
    // season's builds beside the admin's: those the replay's cycle lists now (a dated one until two weeks after its last
    // day, a weekly or daily one around the replay's day), with the builds its playlist is on (first and last), its times
    // and leaderboard. Core's, not the store's: the page shows them without edit controls.
    epicEvents: withoutSeasonStartRecording(() => epicSeasonEventsBySeason(new Date(), context.tournaments, settings.get?.())).map((event) => ({
      id: event.id, entryId: event.epic.entryId, name: event.name, season: event.season, playlist: event.playlist, playlistId: event.playlistId,
      // The admin's change (#557), null for Epic's own; enabled false: off on every build.
      override: event.epic.override ?? null, enabled: event.epic.override?.enabled !== false,
      title: [event.display.title_line_1, event.display.title_line_2].filter(Boolean).join(" "),
      versions: [...new Set(event.builds.map((build) => versionOf(build)))],
      requireAllTokens: event.epic.requireAllTokens, status: statusOf(event), createdAt: event.createdAt,
      windows: event.windows.map((window) => ({ ...window, status: Date.parse(window.endsAt) <= Date.now() ? "ended"
        : Date.parse(window.startsAt) > Date.now() ? "scheduled" : "running" })),
      effectiveScoring: (({ placementPoints, pointsPerElimination, eliminationPoints = [] }) => ({ placementPoints, pointsPerElimination,
        ...(eliminationPoints.length ? { eliminationPoints } : {}) }))(scoringOf(event)),
      playerCount: Object.keys(event.players ?? {}).length,
      leaderboard: leaderboardOf(event, (accountId) => accounts.get(accountId)?.displayName ?? accountId) })),
    // Every Epic event Core has, listed now or not, with Epic's days and the admin's change (#557): the editor's list.
    epicEventCatalog: epicEventCatalog(settings.get?.()),
    // The switch for all of Epic's season events (#561, settings epicSeasonEventsEnabled).
    epicSeasonEventsEnabled: settings.get?.()?.epicSeasonEventsEnabled !== false,
    maxEpicOffsetHours
  });
  // The game's lobbies ask again for their events (#336, tournaments/showdown.js createShowdownRefresh).
  // The prizes' timer follows the events' ends too (#361, tournaments/payouts.js createPayoutSettler).
  const tournamentsChanged = () => {
    context.showdownRefresh?.changed();
    context.payoutSettler?.schedule();
  };
  // A prize's items must be ones some build has (friendcodes/rewards.js rewardItem). Answers the refusal, or null.
  const unknownItemsError = (table) => {
    const unknown = unknownPayoutItems(table);
    return unknown.length ? `No build has ${[...new Set(unknown)].join(", ")}: a prize can't give it.` : null;
  };
  // The Arena tab (Core-Backend #423, tournaments/arena.js): a season's Arena players by Hype (Season 8's, or Season 9's or
  // Season X's or Season 11's with ?season=9, 10 or 11 or a body's season, #442, #462, #479), their reset, and the Hype each
  // division takes to leave (Seasons 8's and 9's setting; Season X's are Epic's v10.00 patch notes', fixed, as Season 11's).
  const leagues = (open, contender, champion) => [...Array(open).fill("Open League"), ...Array(contender).fill("Contender League"), ...Array(champion).fill("Champion League")];
  const arenaLeaguesOf = (season) => (hasFixedArena(season) ? leagues(4, 3, 3) : leagues(3, 3, 1));
  const arenaSeasonAsked = (req) => {
    const asked = Number(req.query?.season ?? req.body?.season ?? arenaSeason);
    return arenaSeasons.includes(asked) ? asked : null;
  };
  async function arenaPayload(season = arenaSeason) {
    const s = settings.get();
    const thresholds = seasonThresholdsOf(season, s);
    const arenaLeagues = arenaLeaguesOf(season);
    const players = (await context.arena.list(season)).map((record) => {
      const account = accounts.get(record.accountId);
      return { accountId: record.accountId, displayName: account?.displayName ?? record.accountId, hype: record.hype, division: record.division + 1,
        league: arenaLeagues[Math.min(record.division, arenaLeagues.length - 1)], matches: record.matches.length };
    }).sort((a, b) => b.hype - a.hype || b.division - a.division || a.displayName.localeCompare(b.displayName)).map((player, index) => ({ rank: index + 1, ...player }));
    return {
      divisions: thresholds.map((threshold, index) => ({ division: index + 1, league: arenaLeagues[index], hypeToLeave: index + 1 < thresholds.length ? threshold : null })),
      defaultHypeToLeave: defaultArenaDivisionHype,
      // The setting (Seasons 8's and 9's), whichever season is listed.
      hypeToLeave: arenaDivisionHypeValue(s.arenaDivisionHype),
      maxHypeToLeave: maxArenaDivisionHype,
      // Season X's and 11's divisions and scoring are fixed (tournaments/arena.js), not the settings below.
      fixed: hasFixedArena(season),
      ...(hasFixedArena(season) ? { seasonScoring: seasonScoringOf(season) } : {}),
      // The scoring (settings arenaScoring): victory points and top-N placement tiers for each mode, the points of an
      // elimination, and each division's bus fare.
      scoring: arenaScoringValue(s.arenaScoring),
      defaultScoring: defaultArenaScoring,
      maxPoints: maxArenaPoints,
      // The Arena's tiles by mode (matchmaking's switches, on by default), on the builds that have them.
      modes: arenaLtms.filter((ltm) => ltm.seasons.includes(season)).map((ltm) => ({ id: ltm.id, name: ltm.name, shown: s.matchmakingModes?.[ltm.id] !== false })),
      season,
      seasons: arenaSeasons,
      players
    };
  }
  router.get("/admin/api/arena", async (req, res) => {
    const season = arenaSeasonAsked(req);
    if (!season) return invalid(res, `season must be one of ${arenaSeasons.join(", ")}`);
    res.json(await arenaPayload(season));
  });
  // The Hype to leave Divisions I to VI: {hypeToLeave: [6 whole numbers, each above the one before]}, null for the defaults.
  router.post("/admin/api/arena/thresholds", async (req, res) => {
    const asked = req.body?.hypeToLeave === null ? defaultArenaDivisionHype : arenaDivisionHypeValue(req.body?.hypeToLeave, null);
    if (!asked) return invalid(res, `hypeToLeave must be ${defaultArenaDivisionHype.length} whole numbers from 1 to ${maxArenaDivisionHype}, each above the one before`);
    settings.update({ arenaDivisionHype: asked });
    log("Admin", `Arena Hype to leave each division set to ${asked.join(", ")}`);
    res.json({ success: true, ...await arenaPayload(arenaSeasonAsked(req) ?? arenaSeason) });
  });
  // The scoring: {scoring: {victoryPoints, placements, eliminationPoints, busFares}} (settings/store.js arenaScoring), null for the defaults.
  router.post("/admin/api/arena/scoring", async (req, res) => {
    const asked = req.body?.scoring === null ? defaultArenaScoring : arenaScoringValue(req.body?.scoring, null);
    if (!asked) return invalid(res, `Points are whole numbers from 0 to ${maxArenaPoints}, each mode has three top-N tiers (N from 2 to 100, rising) and the seven divisions each a bus fare`);
    settings.update({ arenaScoring: asked });
    log("Admin", "Arena scoring set");
    res.json({ success: true, ...await arenaPayload(arenaSeasonAsked(req) ?? arenaSeason) });
  });
  router.post("/admin/api/arena/accounts/:accountId/reset", async (req, res) => {
    const season = arenaSeasonAsked(req);
    if (!season) return invalid(res, `season must be one of ${arenaSeasons.join(", ")}`);
    if (!context.arena.reset(req.params.accountId, season)) return notFound(res, `No Season ${season} Arena record for ${req.params.accountId}`);
    log("Admin", `Season ${season} Arena Hype and division of ${req.params.accountId} reset`);
    res.json({ success: true, ...await arenaPayload(season) });
  });
  router.post("/admin/api/arena/reset", async (req, res) => {
    const season = arenaSeasonAsked(req);
    if (!season) return invalid(res, `season must be one of ${arenaSeasons.join(", ")}`);
    const reset = await context.arena.resetAll(season);
    log("Admin", `Season ${season} Arena Hype and division of every player reset (${reset})`);
    res.json({ success: true, reset, ...await arenaPayload(season) });
  });
  router.get("/admin/api/tournaments", (req, res) => res.json(tournamentsPayload()));
  // Changes one of Epic's season events (#557, tournaments/epicseason.js validateEpicEventOverride): body {enabled,
  // offsetHours, windows}, which replaces the event's change; DELETE puts Epic's own back. The lobbies ask again.
  // Turns all of Epic's season events on or off at once (#561): body {enabled}. The lobbies ask again.
  router.post("/admin/api/epic-events/enabled", (req, res) => {
    if (typeof req.body?.enabled !== "boolean") return invalid(res, "enabled must be true or false");
    settings.update({ epicSeasonEventsEnabled: req.body.enabled });
    log("Admin", `Epic's season events ${req.body.enabled ? "on" : "off"}`);
    tournamentsChanged();
    res.json(tournamentsPayload());
  });
  router.post("/admin/api/epic-events/:entryId/override", (req, res) => {
    const { entryId } = req.params;
    if (!isEpicEventEntry(entryId)) return notFound(res, `No Epic event ${entryId}`);
    let override;
    try {
      override = validateEpicEventOverride(req.body ?? {});
    } catch (err) {
      return invalid(res, err.message);
    }
    const overrides = { ...(settings.get?.()?.epicEventOverrides ?? {}) };
    if (Object.keys(override).length) overrides[entryId] = override;
    else delete overrides[entryId];
    settings.update({ epicEventOverrides: overrides });
    log("Admin", `Epic event ${entryId}: ${Object.keys(override).length ? JSON.stringify(override) : "Epic's own"}`);
    tournamentsChanged();
    res.json(tournamentsPayload());
  });
  router.delete("/admin/api/epic-events/:entryId/override", (req, res) => {
    const { entryId } = req.params;
    if (!isEpicEventEntry(entryId)) return notFound(res, `No Epic event ${entryId}`);
    const overrides = { ...(settings.get?.()?.epicEventOverrides ?? {}) };
    delete overrides[entryId];
    settings.update({ epicEventOverrides: overrides });
    log("Admin", `Epic event ${entryId}: Epic's own`);
    tournamentsChanged();
    res.json(tournamentsPayload());
  });
  router.post("/admin/api/tournaments", (req, res) => {
    try {
      const refused = unknownItemsError(req.body?.payoutTable);
      if (refused) return invalid(res, refused);
      const event = context.tournaments.create(req.body ?? {});
      log("Admin", `Tournament event ${event.name} (${event.id}) created`);
      tournamentsChanged();
      res.status(201).json({ event: tournamentView(event), ...tournamentsPayload() });
    } catch (err) {
      invalid(res, err.message);
    }
  });
  const tournamentAction = (action, verb) => async (req, res) => {
    const event = context.tournaments[action](req.params.id);
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}) ${verb}`);
    // An event ended gives its placement prizes (#361).
    if (action === "end") {
      await settleEvent(context, event.id);
      tournamentsChanged();
    }
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  };
  // An in-game event's pictures (#336): body {images: {posterFront, posterBack, playlistTile, loadingScreen}}, each an
  // http(s) URL or an upload from /admin/api/news/image, "" or null for Core's own; slots not sent stay as they are.
  router.post("/admin/api/tournaments/:id/images", (req, res) => {
    let event;
    try {
      event = context.tournaments.setImages(req.params.id, req.body?.images ?? {});
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    pruneNewsImages(dataDir, usedImages(settings.get?.()));
    log("Admin", `Tournament event ${event.name} (${event.id}) pictures: ${Object.keys(event.images ?? {}).join(", ") || "Core's own"}`);
    tournamentsChanged();
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  });
  router.get("/admin/api/tournaments/:id", (req, res) => {
    const event = context.tournaments.get(req.params.id);
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    res.json(tournamentView(event));
  });
  // Body {scoring: {placementPoints: [[upTo, points], ...], pointsPerElimination, eliminationPoints: [[eliminations,
  // points], ...] (optional)}}, or {scoring: null} for the preset's.
  router.post("/admin/api/tournaments/:id/scoring", (req, res) => {
    let event;
    try {
      event = context.tournaments.setScoring(req.params.id, req.body?.scoring ?? null);
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}) scoring ${event.scoring ? "set to custom points" : "reset to its preset's"}`);
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  });
  // An event's dedicated servers and bots (#282): body {servers: [IP or CIDR range], bots: null (the Matchmaking tab's)
  // or {enabled, count}}, either left as it is when not sent.
  router.post("/admin/api/tournaments/:id/settings", (req, res) => {
    let event;
    try {
      event = context.tournaments.configure(req.params.id, { servers: req.body?.servers, bots: req.body?.bots });
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}): ${event.servers.length ? `servers ${event.servers.join(", ")}` : "the normal server pool"}, `
      + (event.bots ? (event.bots.enabled ? `${event.bots.count} bots` : "no bots") : "the Matchmaking tab's bots"));
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  });
  // An event's prizes (#361): body {payoutTable: [{scoringType: "value" (points reached) or "rank" (final place), threshold,
  // vbucks, items: [templateId]}]}, [] or null for none (tournaments/store.js validatePayoutTable). The points prizes
  // already reached are given at once; an event already over gives its placement prizes too, if it hasn't yet.
  router.post("/admin/api/tournaments/:id/payouts", async (req, res) => {
    const refused = unknownItemsError(req.body?.payoutTable);
    if (refused) return invalid(res, refused);
    let event;
    try {
      event = context.tournaments.setPayoutTable(req.params.id, req.body?.payoutTable ?? null);
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}) prizes: ${payoutLines(event).join("; ") || "none"}`);
    if (event.payoutsSettledAt) await payEvent(context, event, { final: true });
    else if (!await settleEvent(context, event.id)) await payEvent(context, event);
    tournamentsChanged();
    res.json({ event: tournamentView(context.tournaments.get(event.id)), ...tournamentsPayload() });
  });
  // An event's times (#364, tournaments/store.js setWindows): body {windows: [{id (one it has; left out for a new one),
  // startsAt, endsAt}]}, the whole list: a time left out is removed (refused while it has matches). The lobbies ask
  // again, and the lobby refresh and the placement prizes' timer follow the new times.
  router.post("/admin/api/tournaments/:id/windows", (req, res) => {
    let event;
    try {
      event = context.tournaments.setWindows(req.params.id, req.body?.windows);
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}) times: ${windowsOf(event).map(({ startsAt, endsAt }) => `${startsAt ?? "its creation"} to ${endsAt ?? "its end"}`).join("; ")}`);
    tournamentsChanged();
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  });
  // An in-game event's texts and colours in the game (#383, tournaments/store.js validateDisplay): body {display:
  // {title_line_1, ..., base_color, ...}}, the whole set ({} or null for Core's own).
  router.post("/admin/api/tournaments/:id/display", (req, res) => {
    let event;
    try {
      event = context.tournaments.setDisplay(req.params.id, req.body?.display ?? null);
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}) texts and colours: ${Object.keys(event.display ?? {}).join(", ") || "Core's own"}`);
    tournamentsChanged();
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  });
  // Invite only (#383, tournaments/store.js validateQualifier): body {qualifier: {eventId, places}}, or {qualifier: null}
  // to open the event to everyone.
  router.post("/admin/api/tournaments/:id/qualifier", (req, res) => {
    let event;
    try {
      event = context.tournaments.setQualifier(req.params.id, req.body?.qualifier ?? null);
    } catch (err) {
      return invalid(res, err.message);
    }
    if (!event) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${event.name} (${event.id}): ${event.qualifier ? `invite only, the top ${event.qualifier.places} of ${event.qualifier.eventId}` : "open to everyone"}`);
    tournamentsChanged();
    res.json({ event: tournamentView(event), ...tournamentsPayload() });
  });
  // Epic's Winter Royale of 2018 (#383, tournaments/winterroyale.js): body {region: "NAE" or "EU", firstDay: "YYYY-MM-DD"
  // (the qualifiers' first day)}. Makes its qualifiers, finals and Grand Finals.
  router.post("/admin/api/tournament-presets/winter-royale-2018", (req, res) => {
    let made;
    try {
      made = createWinterRoyale(context.tournaments, { region: req.body?.region ?? "NAE", firstDay: req.body?.firstDay });
    } catch (err) {
      return invalid(res, err.message);
    }
    log("Admin", `Winter Royale made: ${Object.values(made).map((event) => `${event.name} (${event.id})`).join(", ")}`);
    tournamentsChanged();
    res.status(201).json({ events: Object.values(made).map(tournamentView), ...tournamentsPayload() });
  });
  router.post("/admin/api/tournaments/:id/reset", tournamentAction("reset", "reset"));
  router.post("/admin/api/tournaments/:id/end", tournamentAction("end", "ended"));
  router.delete("/admin/api/tournaments/:id", (req, res) => {
    if (!context.tournaments.remove(req.params.id)) return notFound(res, `No tournament event ${req.params.id}`);
    log("Admin", `Tournament event ${req.params.id} deleted`);
    pruneNewsImages(dataDir, usedImages(settings.get?.()));
    tournamentsChanged();
    res.json({ success: true, ...tournamentsPayload() });
  });

  // Purchase codes (Core-Backend #248, store/purchasecodes.js): what the Store tab's purchase page asks for while the
  // admin panel's purchaseMode is "code". The code's text is in the answer to its creation only.
  router.get("/admin/api/purchase-codes", (req, res) => res.json(context.purchaseCodes.list()));

  router.post("/admin/api/purchase-codes", (req, res) => {
    const count = req.body?.count === undefined ? 1 : Number(req.body.count);
    if (!Number.isInteger(count) || count < 1 || count > 100) return invalid(res, "Count must be a whole number from 1 to 100.");
    if (count > 1 && req.body?.code) return invalid(res, "Typed codes are made one at a time.");
    try {
      const created = Array.from({ length: count }, () => context.purchaseCodes.create(req.body ?? {}));
      res.status(201).json(count === 1 ? created[0] : { codes: created });
    } catch (err) {
      return invalid(res, err.message);
    }
  });

  router.post("/admin/api/purchase-codes/:id/revoke", (req, res) => {
    const revoked = context.purchaseCodes.revoke(req.params.id);
    if (!revoked) return notFound(res, "No such purchase code");
    res.json(revoked);
  });

  router.post("/admin/api/purchase-codes/:id/reactivate", (req, res) => {
    const reactivated = context.purchaseCodes.reactivate?.(req.params.id);
    if (!reactivated) return notFound(res, "No such purchase code");
    res.json(reactivated);
  });

  router.delete("/admin/api/purchase-codes/:id", (req, res) => {
    const deleted = context.purchaseCodes.delete?.(req.params.id);
    if (!deleted) return notFound(res, "No such purchase code");
    res.json({ ok: true, id: req.params.id });
  });

  // Code Folders
  router.get("/admin/api/code-folders", (req, res) => {
    if (!context.friendCodes?.listFolders) return res.json([]);
    res.json(context.friendCodes.listFolders());
  });

  router.post("/admin/api/code-folders", (req, res) => {
    if (!context.friendCodes?.createFolder) return invalid(res, "Friend codes store not available");
    try {
      const created = context.friendCodes.createFolder(req.body?.name, req.body?.slug);
      res.status(201).json(created);
    } catch (err) {
      return invalid(res, err.message);
    }
  });

  router.delete("/admin/api/code-folders/:slug", (req, res) => {
    if (!context.friendCodes?.deleteFolder) return invalid(res, "Friend codes store not available");
    try {
      const deleted = context.friendCodes.deleteFolder(req.params.slug);
      if (!deleted) return notFound(res, `Folder "${req.params.slug}" not found`);
      res.json({ success: true, deleted: req.params.slug });
    } catch (err) {
      return invalid(res, err.message);
    }
  });

  // Player Friend Codes
  router.get("/admin/api/accounts/:accountId/friend-codes", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (!context.friendCodes?.listForAccount) return res.json([]);
    res.json(context.friendCodes.listForAccount(account.id));
  });

  router.post("/admin/api/accounts/:accountId/friend-codes", (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account) return notFound(res, req.originalUrl);
    if (!context.friendCodes?.issue) return invalid(res, "Friend codes store not available");
    try {
      const codeType = req.body?.codeType || "CodeToken:founderfriendinvite";
      const issued = context.friendCodes.issue(account.id, codeType, "epic");
      const details = context.friendCodes.get(issued.code);
      res.status(201).json(details || issued);
    } catch (err) {
      return invalid(res, err.message);
    }
  });

  router.get("/admin/api/friend-codes", (req, res) => {
    if (!context.friendCodes?.listPlayerFriendCodes) return res.json([]);
    res.json(context.friendCodes.listPlayerFriendCodes());
  });

  function resolveReportedPlayer(report) {
    let reportedPlayer = report.reportedPlayer;
    if (!reportedPlayer && /^player\s*:\s*/i.test(report.subject ?? "")) {
      reportedPlayer = report.subject.replace(/^player\s*:\s*/i, "").trim();
    }
    let reportedAccountId = report.reportedAccountId;
    let reportedDisplayName = report.reportedDisplayName;
    if (reportedPlayer && !reportedAccountId && accounts) {
      const found = accounts.findByName?.(reportedPlayer) || accounts.get?.(reportedPlayer);
      if (found) {
        reportedAccountId = found.id;
        reportedDisplayName = found.displayName;
      }
    }
    return {
      ...report,
      reportedPlayer,
      reportedAccountId,
      reportedDisplayName
    };
  }

  // Player feedback and bug reports
  router.get("/admin/api/reports", async (req, res) => {
    const list = (await reports?.list?.() ?? []).map(resolveReportedPlayer);
    res.json(list);
  });

  router.get("/admin/api/reports/:id", (req, res) => {
    const report = reports?.get?.(req.params.id);
    if (!report) return notFound(res, req.originalUrl);
    // The form's email is the one the game knows, always the account's <name>@core.com (accounts/email.js). The host sees the
    // player's own linked email in its place, as on the player's page; looked up here, so reports from before are right too.
    const email = (readsAll(req) ? accounts?.get?.(report.accountId)?.contactEmail : null) ?? report.email;
    res.json({ ...resolveReportedPlayer(report), email });
  });

  router.delete("/admin/api/reports/:id", (req, res) => {
    const deleted = reports?.delete?.(req.params.id);
    if (!deleted) return notFound(res, req.originalUrl);
    res.json({ deleted: req.params.id });
  });

  router.get("/admin/api/reports/:id/attachment/:filename", (req, res) => {
    const filePath = reports?.attachmentPath?.(req.params.id, req.params.filename);
    if (!filePath) return notFound(res, req.originalUrl);
    res.setHeader("X-Content-Type-Options", "nosniff");
    const isImage = /\.(jpe?g|png|webp)$/i.test(path.basename(filePath));
    if (!isImage) {
      res.setHeader("Content-Disposition", `attachment; filename="${path.basename(filePath)}"`);
      res.setHeader("Content-Type", "application/octet-stream");
    }
    res.sendFile(filePath);
  });

  router.post("/admin/api/news", (req, res) => {
    if (!settings?.update) return invalid(res, "Settings store not available");
    const updates = {};
    if (typeof req.body?.battleRoyaleNewsEnabled === "boolean") {
      updates.battleRoyaleNewsEnabled = req.body.battleRoyaleNewsEnabled;
    } else if (req.body?.battleRoyaleNewsEnabled === null) {
      updates.battleRoyaleNewsEnabled = null;
    }
    // A list of entries (#542: {title, body, image, adspace}, the panel's news), each image an http(s) URL or an upload.
    const entryList = (value) => {
      const list = [];
      for (const entry of value.slice(0, maxNewsEntries)) {
        if (!entry || typeof entry !== "object") continue;
        const title = String(entry.title ?? "").trim();
        const body = String(entry.body ?? "").trim();
        const adspace = String(entry.adspace ?? "").trim().slice(0, 64);
        const image = newsImageValue(entry.image, dataDir);
        if (image === null) return null;
        if (title || body || image) list.push({ title, body, image, adspace });
      }
      return list.length ? list : undefined;
    };
    const imageError = "The image must be an http:// or https:// URL, or an uploaded image";
    if (req.body?.battleRoyaleNews !== undefined) {
      if (req.body.battleRoyaleNews === null) {
        updates.battleRoyaleNews = null;
      } else if (Array.isArray(req.body.battleRoyaleNews)) {
        const list = entryList(req.body.battleRoyaleNews);
        if (list === null) return invalid(res, imageError);
        updates.battleRoyaleNews = list?.every(isDefaultBattleRoyaleNews) ? null : list ?? null;
      } else if (typeof req.body.battleRoyaleNews === "object") {
        const title = String(req.body.battleRoyaleNews.title ?? "").trim();
        const body = String(req.body.battleRoyaleNews.body ?? "").trim();
        // The picture 1.9+ shows with the message (#215): an http(s) URL, or an upload from /admin/api/news/image.
        const image = newsImageValue(req.body.battleRoyaleNews.image, dataDir);
        if (image === null) return invalid(res, "The image must be an http:// or https:// URL, or an uploaded image");
        updates.battleRoyaleNews = isDefaultBattleRoyaleNews({ title, body, image }) ? null : { title, body, image };
      }
    }
    // The Creative lobby's news (#543): the same entries; null or [] clears it.
    if (req.body?.creativeNews !== undefined) {
      if (req.body.creativeNews === null) {
        updates.creativeNews = null;
      } else if (Array.isArray(req.body.creativeNews)) {
        const list = entryList(req.body.creativeNews);
        if (list === null) return invalid(res, imageError);
        updates.creativeNews = list ?? null;
      }
    }
    // The mode select tiles' pictures (#260): { playlistName: image }, each an http(s) URL or an upload from
    // /admin/api/news/image; "" or null puts Epic's picture back. Only the playlists the panel lists are taken.
    if (req.body?.playlistImages !== undefined) {
      if (req.body.playlistImages === null) {
        updates.playlistImages = null;
      } else if (typeof req.body.playlistImages === "object" && !Array.isArray(req.body.playlistImages)) {
        const known = new Set(playlistImageModes().map(({ playlistName }) => playlistName));
        const next = { ...(settings.get?.()?.playlistImages ?? {}) };
        for (const [playlistName, value] of Object.entries(req.body.playlistImages)) {
          if (!known.has(playlistName)) return invalid(res, `No mode has the playlist ${playlistName}`);
          const image = value === null ? "" : newsImageValue(value, dataDir);
          if (image === null) return invalid(res, "The image must be an http:// or https:// URL, or an uploaded image");
          if (image) next[playlistName] = image;
          else delete next[playlistName];
        }
        updates.playlistImages = Object.keys(next).length ? next : null;
      }
    }
    // The lobby's notice box (#256): { enabled, title, body, regionMessages: [{ region, title, body }] (#541) }; null clears it.
    // regionMessages left out keeps the saved ones.
    if (req.body?.lobbyNotice !== undefined) {
      if (req.body.lobbyNotice === null) {
        updates.lobbyNotice = null;
      } else if (typeof req.body.lobbyNotice === "object") {
        const title = String(req.body.lobbyNotice.title ?? "").trim();
        const body = String(req.body.lobbyNotice.body ?? "").trim();
        const sent = req.body.lobbyNotice.regionMessages;
        if (sent !== undefined && sent !== null && !Array.isArray(sent)) return invalid(res, "regionMessages must be a list");
        const bad = (Array.isArray(sent) ? sent : []).find((entry) => !/^[A-Za-z]{2,8}$/.test(String(entry?.region ?? "").trim())
          && (String(entry?.title ?? "").trim() || String(entry?.body ?? "").trim()));
        if (bad) return invalid(res, "Each region notice needs a region id such as NAE or EU");
        const regionMessages = lobbyNoticeRegions(sent === undefined ? settings.get?.()?.lobbyNotice?.regionMessages
          : (sent ?? []).map((entry) => ({ region: entry?.region, title: String(entry?.title ?? "").trim(), body: String(entry?.body ?? "").trim() })));
        updates.lobbyNotice = (title || body || regionMessages.length)
          ? { enabled: req.body.lobbyNotice.enabled === true, title, body, ...(regionMessages.length ? { regionMessages } : {}) } : null;
      }
    }
    if (typeof req.body?.loginMessageEnabled === "boolean") {
      updates.loginMessageEnabled = req.body.loginMessageEnabled;
    } else if (req.body?.loginMessageEnabled === null) {
      updates.loginMessageEnabled = null;
    }
    if (req.body?.loginMessage !== undefined) {
      if (req.body.loginMessage === null) {
        updates.loginMessage = null;
      } else if (typeof req.body.loginMessage === "object") {
        const title = String(req.body.loginMessage.title ?? "").trim();
        const body = String(req.body.loginMessage.body ?? "").trim();
        updates.loginMessage = (!title && !body) || isDefaultLoginMessage({ title, body }) ? null : { title, body };
      }
    }
    if (req.body?.subgameSelect !== undefined) {
      if (req.body.subgameSelect === null) {
        updates.subgameSelect = null;
      } else if (typeof req.body.subgameSelect === "object") {
        const currentSub = settings.get?.()?.subgameSelect ?? {};
        const sanitizeSection = (val) => {
          if (val === null) return null;
          if (typeof val === "object") {
            const title = String(val.title ?? "").trim();
            const body = String(val.body ?? "").trim();
            return (title || body) ? { title, body } : null;
          }
          return undefined;
        };

        const newStw = sanitizeSection(req.body.subgameSelect.saveTheWorld);
        const newBr = sanitizeSection(req.body.subgameSelect.battleRoyale);

        const stw = newStw !== undefined ? newStw : (currentSub.saveTheWorld ?? null);
        const br = newBr !== undefined ? newBr : (currentSub.battleRoyale ?? null);

        updates.subgameSelect = (stw || br) ? { saveTheWorld: stw, battleRoyale: br } : null;
      }
    }
    settings.update(updates);
    if (updates.battleRoyaleNews !== undefined || updates.creativeNews !== undefined || updates.playlistImages !== undefined) pruneNewsImages(dataDir, usedImages(settings.get?.()));
    res.json(getNewsPayload());
  });

  // Uploads a picture for the lobby news (#215) as JSON { data: base64 } (admin writes are JSON, admin/local.js), with
  // its own body limit (app.js leaves this path to it). Returns { image }, the value to save as battleRoyaleNews.image;
  // it is served at /content/api/news-images/ (services/content/images.js).
  router.post("/admin/api/news/image", express.json({ limit: Math.ceil(maxNewsImageBytes * 4 / 3) + 4096 }), (req, res) => {
    const text = String(req.body?.data ?? "").replace(/^data:image\/[a-z+.-]+;base64,/i, "");
    if (!text || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return invalid(res, "Send the image as base64 in data");
    const saved = saveNewsImage(dataDir, Buffer.from(text, "base64"));
    if (saved.error) return invalid(res, saved.error);
    res.json({ ...saved, maxBytes: maxNewsImageBytes, maxPixels: maxNewsImagePixels });
  });

  router.get("/admin/api/sessions", (req, res) => {
    const name = (accountId) => accounts.get(accountId)?.displayName ?? accountId;
    res.json(sessions.list().map((session) => ({ ...sessionSummary(session), hostedModes: hostedModesOf(session) })).map((session) => ({
      ...session,
      players: [...session.publicPlayers, ...session.privatePlayers].map((accountId) => ({ accountId, displayName: name(accountId) }))
    })));
  });

  // Ends a game session: it leaves matchmaking at once (the server finds out at its next heartbeat or update).
  router.post("/admin/api/sessions/:sessionId/end", (req, res) => {
    if (!sessions.get(req.params.sessionId)) return notFound(res, req.originalUrl);
    sessions.remove(req.params.sessionId);
    res.json({ ended: req.params.sessionId });
  });

  router.get("/admin/api/logs", (req, res) => {
    const lines = recentLogs(Number(req.query.after) || 0, Math.min(Number(req.query.limit) || 500, 2000));
    // Another device reads them without addresses, folders, ids and tokens (the owner's credential reads them whole).
    const hide = req.adminRole && req.adminRole.id !== ownerRole;
    res.json(hide ? lines.map((line) => ({ ...line, message: hideInLog(line.message) })) : lines);
  });

  // The gameservers' logs, from Core Launcher on this PC (serverlogs.js). Only this PC sends them.
  const serverLogs = createServerLogs();
  router.post("/admin/api/server-logs", (req, res, next) => (localOnly(req, res) ? undefined : next()), express.json({ limit: "4mb" }), (req, res) => {
    try {
      res.json(serverLogs.add(req.body?.servers));
    } catch (error) {
      sendError(res, 400, "errors.com.epicgames.common.invalid_parameter", error.message);
    }
  });
  router.get("/admin/api/server-logs", (req, res) => res.json(serverLogs.list()));
  router.get("/admin/api/server-logs/:id", (req, res) => {
    const lines = serverLogs.linesOf(Number(req.params.id), Number(req.query.after) || 0, Math.min(Number(req.query.limit) || 2000, 2000));
    if (!lines) return sendError(res, 404, "errors.com.epicgames.common.not_found", "No log of that server");
    const hide = req.adminRole && req.adminRole.id !== ownerRole;
    res.json(hide ? lines.map((line) => ({ ...line, text: hideInLog(line.text) })) : lines);
  });

  // The newest requests Core had no answer for (logs/unknown/<build>.jsonl). Each file is appended to, up to 20 MB
  // (log.js), so its newest are its last lines and only those are parsed.
  const shownUnknown = 100;
  router.get("/admin/api/unknown", async (req, res) => {
    const dir = path.join(dataDir, "logs", "unknown");
    const entries = [];
    for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).filter((file) => file.endsWith(".jsonl")) : []) {
      const lines = (await fs.promises.readFile(path.join(dir, name), "utf8")).split("\n");
      const newest = [];
      for (let at = lines.length - 1; at >= 0 && newest.length < shownUnknown; at--) {
        try {
          const entry = JSON.parse(lines[at]);
          if (entry) newest.push(entry);
        } catch {
          // An empty or broken line.
        }
      }
      entries.push(...newest.reverse());
    }
    entries.sort((a, b) => String(b.time).localeCompare(String(a.time)));
    const hide = req.adminRole && req.adminRole.id !== ownerRole ? hideInLog : (text) => text;
    res.json(entries.slice(0, shownUnknown).map(({ time, build, kind, method, host, path: urlPath, url }) => ({ time, build, kind, method,
      host: host && hide(host), path: urlPath && hide(urlPath), url: url && hide(url) })));
  });

  return router;
}
