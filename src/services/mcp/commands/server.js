import crypto from "node:crypto";
import { currentBuild } from "../../../builds/context.js";
import { McpError } from "../../../errors.js";
import { log } from "../../../log.js";
import { getDifficulty } from "../../../gamedata/world.js";
import { completeMissionAlert } from "../../../profiles/alerts.js";
import { addDifficultyIncreaseRewards } from "../../../profiles/difficultyincrease.js";
import { advanceAthenaObjectives, countTransientQuests, settleCreativePlaytime, settleDailyPunchCard } from "../../../profiles/athena.js";
import { recordCatches } from "../../../profiles/collections.js";
import { isNewAdvance, isNewCatchReport, sentAt } from "../../../profiles/matchreports.js";
import { settleStwCosmeticLocker } from "../../../profiles/cosmeticlocker.js";
import { clearEndedFrostniteRun, noteFrostniteRunEnded } from "../../../events/frostnite2018.js";
import { createNewIsland, createNewIslandFromLinkCode, deleteIsland, duplicateIsland, modifyPlotPermissions, restoreDeletedIsland, setLastUsedPlot, setPlotMetadata,
  updatePlotPublishInfo } from "../../../profiles/creative.js";
import { copyIslandSave, removeIslandFiles, storePublishedCopy } from "../../dss/dss.js";
import { grantEnduranceRewards } from "../../../events/endurance.js";
import { grantBadgeRewards } from "../../../profiles/badges.js";
import { grantItemCacheRewards } from "../../../profiles/itemcaches.js";
import { abortDisintegration, depositPostResources, disintegrateItems, fabricateItem } from "../../../profiles/fabricator.js";
import { advanceObjective, applyHeldProgress, grant, revertHeldProgress } from "../../../profiles/progress.js";
import { heldProgress } from "../../../profiles/missions.js";
import { createDeployableBase, saveDeployableBase, saveOutpost, updateOutpostCore, updateTierProgression } from "../../../profiles/outposts.js";
import { earnScore, noXpEarned } from "../../../profiles/xp.js";
import { atDifficulty, findMission, missionLootLevel, missionPackSource, missionRewardQuantity } from "../../../world/theaters.js";
import { isFrostnite } from "../../../world/frostnite.js";
import { isDungeons } from "../../../world/dungeons.js";
import { isHitTheRoad } from "../../../world/hittheroad.js";
import { clientQuestLogin } from "./ClientQuestLogin.js";
import { customKeyOf, knownSessionId, matchIdIn, rewardlessMatch, sessionIdIn, sourceOf } from "../../../matchmaking/sessions.js";

// Commands the gameserver sends for its players (POST .../profile/{accountId}/dedicated_server/{command}), from the
// SDK's FDedicatedServerUrlContext functions. Parameters are the UFunction's with the first letter lowered.

// Quest progress the server saw: [{statName, count}] (FFortQuestObjectiveCompletion). In a primary mission, progress
// that needs the mission won counts at once and is noted for its EndPrimaryMission (profiles/missions.js).
function advance(session, updates, held = null) {
  for (const { statName, count } of Array.isArray(updates) ? updates : []) {
    if (typeof statName === "string" && Number.isInteger(count) && count > 0) advanceObjective(session, statName, count, held);
  }
}

// The game session a Save the World request comes from, for what is kept by it (profiles/missions.js, profiles/scores.js), or null for one
// that names none or one that was never here (sessions.js sourceOf). named: the session it saves (matchmakingSessionId), if it does.
const savedFrom = (context, req, named = null) => knownSessionId(context.sessions, named || sessionIdIn(req));

// Whether a player's Battle Royale quest progress is skipped as their match is a custom matchmaking key's (#186,
// matchmaking/sessions.js rewardlessMatch); logged when it is.
function customMatchSkips(context, req, command, at = Date.now()) {
  const { accountId } = req.params;
  const source = sourceOf(context.sessions, req);
  if (!rewardlessMatch(context.sessions, context.settings?.get?.(), accountId, at, currentBuild(), source)) return false;
  log("MCP", `${command} for ${accountId}: a custom match (key ${customKeyOf(context.sessions, accountId, at, currentBuild(), source)}), no challenge progress`);
  return true;
}

// The mission a game session is playing: the server's ZONEINSTANCEID_s attribute is FFortZoneInstanceInfo
// {worldId, theaterId, theaterMissionId, theaterMissionAlertId, zoneThemeClass} as JSON.
export function sessionMission(sessions, sessionId) {
  const session = sessionId && sessions.get(sessionId);
  const raw = session?.attributes?.ZONEINSTANCEID_s;
  if (!raw) return null;
  try {
    const zone = typeof raw === "string" ? JSON.parse(raw) : raw;
    return findMission(zone.theaterMissionId, new Date(), zone.theaterMissionAlertId);
  } catch {
    return null;
  }
}

// That mission at the difficulty its zone is played at (the session's zoneDifficulty).
function playedMission(sessions, sessionId) {
  const mission = sessionMission(sessions, sessionId);
  return mission && atDifficulty(mission, sessions.get(sessionId)?.zoneDifficulty);
}

// The played mission's difficulty row Difficulty, which conns the players' Commander XP (profiles/xp.js xpConningRate).
function playedDifficulty(sessions, sessionId) {
  const rowName = playedMission(sessions, sessionId)?.missionDifficultyInfo?.rowName;
  return rowName ? getDifficulty(rowName)?.difficulty : undefined;
}

// FMcpProfileChangeRequest {baseCommandRevision, addRequests, removeRequests, changeQuantityRequests,
// changeAttributesRequests, changeStatRequests} applied to a world profile (theater0 for the player's backpack and
// storage, outpost0 for the storm shield). The server writes item ids as FGuid text (%08X-%04X-..., upper case) while
// Core's are lower case, so ids match whatever their case. An add for an item that's already there replaces it, a
// remove or change for one that isn't is skipped, and a null attribute value removes the attribute. Returns counts
// for the log.
function findItemId(tracker, itemId) {
  if (typeof itemId !== "string" || !itemId) return undefined;
  if (tracker.profile.items[itemId]) return itemId;
  const wanted = itemId.toLowerCase();
  return Object.keys(tracker.profile.items).find((id) => id.toLowerCase() === wanted);
}

function applyChanges(tracker, request) {
  const counts = { added: 0, replaced: 0, removed: 0, quantities: 0, attributes: 0, stats: 0, skipped: 0 };
  if (!request || typeof request !== "object") return counts;
  for (const { itemId, templateId, quantity, attributes } of request.addRequests ?? []) {
    if (typeof templateId !== "string" || !templateId) { counts.skipped++; continue; }
    const item = { templateId, attributes: attributes && typeof attributes === "object" ? attributes : {}, quantity: Number.isInteger(quantity) ? quantity : 1 };
    const existing = findItemId(tracker, itemId);
    if (existing) {
      tracker.removeItem(existing);
      tracker.addItem(existing, item);
      counts.replaced++;
    } else {
      tracker.addItem(typeof itemId === "string" && itemId ? itemId : crypto.randomUUID(), item);
      counts.added++;
    }
  }
  for (const { itemId } of request.removeRequests ?? []) {
    const id = findItemId(tracker, itemId);
    if (!id) { counts.skipped++; continue; }
    tracker.removeItem(id);
    counts.removed++;
  }
  for (const { itemId, deltaQuantity } of request.changeQuantityRequests ?? []) {
    const id = findItemId(tracker, itemId);
    if (!id || !Number.isInteger(deltaQuantity)) { counts.skipped++; continue; }
    const quantity = tracker.profile.items[id].quantity + deltaQuantity;
    if (quantity > 0) tracker.setQuantity(id, quantity);
    else tracker.removeItem(id);
    counts.quantities++;
  }
  for (const { itemId, attributes } of request.changeAttributesRequests ?? []) {
    const id = findItemId(tracker, itemId);
    if (!id || !attributes || typeof attributes !== "object") { counts.skipped++; continue; }
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null) {
        if (name in tracker.profile.items[id].attributes) tracker.removeItemAttribute(id, name);
      } else tracker.setItemAttribute(id, name, value);
    }
    counts.attributes++;
  }
  for (const { statName, statValue } of request.changeStatRequests ?? []) {
    if (typeof statName !== "string" || !statName) { counts.skipped++; continue; }
    tracker.setStat(statName, statValue);
    counts.stats++;
  }
  return counts;
}

function describeChanges(profileId, counts, request) {
  const added = (request?.addRequests ?? []).map((add) => `${add?.templateId}×${add?.quantity ?? 1}`).slice(0, 12).join(", ");
  return `${profileId} +${counts.added} replaced ${counts.replaced} -${counts.removed} qty ${counts.quantities} attrs ${counts.attributes} stats ${counts.stats}`
    + (counts.skipped ? ` skipped ${counts.skipped}` : "") + (added ? ` [${added}]` : "");
}

// The save's baseCommandRevision when it isn't the profile's commandRevision, for the log: the change is applied all the
// same (BatchUpdatePlayers also asks for it again, see isOutdated). The server builds a save against its cached copy
// (13.20 UMcpProfile::BuildProfileChanges 0x14755A0, quantities as deltas), so one built on an older revision may repeat
// changes a save whose answer was lost already made. The server refreshes and retries a save answered with a
// revision_outdated error (BatchUpdatePlayer_Completed 0x2A07480).
function describeRevision({ profile }, request) {
  const base = request?.baseCommandRevision;
  return Number.isInteger(base) && base !== profile.commandRevision ? ` (base revision ${base}, profile at ${profile.commandRevision})` : "";
}

// Whether a player's part of BatchUpdatePlayers was built on another revision than their theater profile's, once per
// revision and server: a server that doesn't read the profiles again keeps saving as before. Only from 13.20, whose handling of the
// refusal was read (BatchUpdatePlayer_Completed 0x2A07480; seen on 14.20).
const firstRereadingBuild = 13777676;
const refusedOn = new Map();

function isOutdated(update, accountId, sessionFor, server) {
  const base = update?.theaterItemUpdate?.baseCommandRevision;
  if (Number(currentBuild()) < firstRereadingBuild || !Number.isInteger(base) || base < 0) return false;
  const profileId = `theater${Number.isInteger(update.theaterNum) ? update.theaterNum : 0}`;
  const revision = sessionFor(accountId)?.profile(profileId).profile.commandRevision;
  const key = `${accountId} ${profileId} ${server}`;
  if (revision === undefined || revision === base || refusedOn.get(key) === base) return false;
  refusedOn.set(key, base);
  return true;
}

// One player's part of a world save: its theater and outpost item changes and its quest progress.
function updatePlayer(command, accountId, session, theaterTracker, outpostTracker, update, context, sessionId) {
  const theaterRevision = describeRevision(theaterTracker, update?.theaterItemUpdate);
  const outpostRevision = describeRevision(outpostTracker, update?.outpostItemUpdate);
  const theater = applyChanges(theaterTracker, update?.theaterItemUpdate);
  const outpost = applyChanges(outpostTracker, update?.outpostItemUpdate);
  const quests = Array.isArray(update?.questObjectiveUpdates) ? update.questObjectiveUpdates.length : 0;
  advance(session, update?.questObjectiveUpdates, context.primaryMissions.heldOrStart(accountId, sessionId));
  log("MCP", `${command} for ${accountId}: ${describeChanges(theaterTracker.profile.profileId, theater, update?.theaterItemUpdate)}${theaterRevision}; `
    + `${describeChanges(outpostTracker.profile.profileId, outpost, update?.outpostItemUpdate)}${outpostRevision}; quest updates ${quests}`);
}

// An FUniqueNetIdRepl as the server's JSON writes it: the id's string.
function netIdString(netId) {
  return typeof netId === "string" ? netId : typeof netId?.id === "string" ? netId.id : "";
}

const accepted = () => {};

function lockWorldProfiles({ req, session }) {
  const cleared = clearEndedFrostniteRun(session);
  if (cleared) log("MCP", `${req.params.command}: ${req.params.accountId}'s Frostnite backpack emptied after their last run (${cleared} items)`);
}

// For the part of a batch that mustn't undo the rest: a refusal is logged instead.
function keepGoing(command, run) {
  try {
    run();
  } catch (error) {
    if (!(error instanceof McpError)) throw error;
    log("MCP", `${command}: ${error.message}, skipped`);
  }
}

// A finished mission for one player (EndPrimaryMission, and each of EndMatch's entries): its quest progress, and when it
// succeeded the mission's rewards (see EndPrimaryMission below).
function endPrimaryMission(command, session, accountId, body, context) {
  const { advance: updates, missionStatus, matchmakingSessionId, missionName, earnedBadgeData, earnedItemCaches, numMissionPoints, difficultyIncreaseTier } = body;
  const held = context.primaryMissions.end(accountId, matchmakingSessionId, knownSessionId(context.sessions, matchmakingSessionId)) ?? heldProgress();
  advance(session, updates, held);
  grantBadgeRewards(session, earnedBadgeData);
  grantEnduranceRewards(session, earnedBadgeData, matchmakingSessionId, sessionMission(context.sessions, matchmakingSessionId));
  grantItemCacheRewards(session, earnedItemCaches);
  // A Frostnite run's end, won or lost: the next run starts with an empty backpack (events/frostnite2018.js). Hit the
  // Road's road trips (10.00, world/hittheroad.js) keep their gear in the same backpack, theater1, and
  // 11.20's Dungeons (world/dungeons.js) too.
  const playedTheater = playedMission(context.sessions, matchmakingSessionId)?.theaterId;
  if (isFrostnite(playedTheater) || isHitTheRoad(playedTheater) || isDungeons(playedTheater)) noteFrostniteRunEnded(session);
  if (!/succeeded$/i.test(String(missionStatus ?? ""))) {
    revertHeldProgress(session, held);
    return;
  }
  applyHeldProgress(session, held);
  const mission = playedMission(context.sessions, matchmakingSessionId);
  if (!mission) {
    log("MCP", `${command}: no mission found for session ${matchmakingSessionId} (${missionName}), no rewards`);
    return;
  }
  const lootLevel = missionLootLevel(Number(numMissionPoints));
  const packSource = missionPackSource(Number(numMissionPoints));
  log("MCP", `${command}: ${missionName} rewards at loot level ${lootLevel} (${Number(numMissionPoints) || 0} mission points)`);
  for (const { itemType, quantity } of mission.missionRewards.items) grant(session, itemType, missionRewardQuantity(itemType, quantity, lootLevel), { packSource });
  if (mission.missionAlert) completeMissionAlert(session, mission.theaterId, mission.missionAlert);
  const raised = addDifficultyIncreaseRewards(session, Number(difficultyIncreaseTier), mission.missionRewards);
  if (raised) {
    log("MCP", `${command}: difficulty increase tier ${raised.difficultyIncreaseTier} rewards pending (${raised.difficultyIncreaseMissionRewards.items
      .map(({ itemType, quantity }) => `${itemType} x${quantity}`).join(", ") || "none"})`);
  }
}

// A player's score as EarnScore gives it: the earnScore notification and a levelUp for each level gained. No score still
// gets an earnScore with no XP, which finalizes the player's results screen.
function scoreNotifications(session, totalScore, criticalMatch, difficulty) {
  if (!Number.isFinite(totalScore) || totalScore <= 0) return [{ type: "earnScore", primary: false, ...noXpEarned }];
  const { baseXPEarned, bonusXPEarned, boostXPEarned, boostXPMissed, restXPEarned, groupBoostXPEarned, levels } = earnScore(session, totalScore, { criticalMatch, difficulty });
  return [{ type: "earnScore", primary: false, baseXPEarned, bonusXPEarned, boostXPEarned, boostXPMissed, restXPEarned, groupBoostXPEarned },
    ...levels.map((level) => ({ type: "levelUp", primary: false, level }))];
}

// The world save's part of an EndMatch entry, when the server filled it in: theater and storm shield item changes (as
// BatchUpdatePlayers' are), the storm shield core's buildings and the deployable base's build saves.
function hasChanges(request) {
  return Boolean(request && ["addRequests", "removeRequests", "changeQuantityRequests", "changeAttributesRequests", "changeStatRequests"]
    .some((name) => Array.isArray(request[name]) && request[name].length > 0));
}

function saveWorld(session, accountId, entry) {
  if (hasChanges(entry.theaterItemUpdate) || hasChanges(entry.outpostItemUpdate)) {
    const theater = session.profile(`theater${Number.isInteger(entry.theaterNum) ? entry.theaterNum : 0}`);
    const outpost = session.profile(`outpost${Number.isInteger(entry.outpostNum) ? entry.outpostNum : 0}`);
    log("MCP", `EndMatch save for ${accountId}: ${describeChanges(theater.profile.profileId, applyChanges(theater, entry.theaterItemUpdate), entry.theaterItemUpdate)}; `
      + `${describeChanges(outpost.profile.profileId, applyChanges(outpost, entry.outpostItemUpdate), entry.outpostItemUpdate)}`);
  }
  if (typeof entry.outpostId === "string" && entry.outpostId) keepGoing("EndMatch", () => saveOutpost(session, entry.outpostId, entry.outpostInfo, entry.cloudSaveInfo));
  if (typeof entry.deployableBaseItemId === "string" && entry.deployableBaseItemId) {
    keepGoing("EndMatch", () => saveDeployableBase(session, entry.deployableBaseItemId, entry.cloudSaveInfo));
  }
}

// The gameserver's read of a player's profile. From 11.00 its athena copy holds today's daily punch card, which the
// server's XP events read for a once-a-day medal (CoreV2 FortQuestManager.cpp IsOnceADayAccoladeEarnedToday, #890).
// From 12.10 its campaign copy holds the Save the World locker (profiles/cosmeticlocker.js) even for a player whose client
// never queried campaign since: the server's AFortPlayerController::GetAthenaLoadoutWithOverridesInternal (0x...0F9E1450 in
// 12.10's exe) dresses a Save the World hero from MainMcpProfile's cached loadout, the locker campaign's stat loadouts name.
function queryServerProfile(context) {
  lockWorldProfiles(context);
  if (context.profileId === "athena") {
    settleDailyPunchCard(context.session);
    settleCreativePlaytime(context.session);
  }
  if (context.profileId === "profile0") settleStwCosmeticLocker(context.session);
}

const advanceMatchQuests = (session, body) => {
  advanceAthenaObjectives(session, body?.advance);
  countTransientQuests(session, body?.grantedTransientQuests);
};

export const serverCommands = {
  // The gameserver reads and locks a player's world profiles when it registers them (profiles/locks.js); a Frostnite run
  // that ended leaves its backpack (theater1) to be emptied at the first of the two (events/frostnite2018.js).
  QueryProfile: queryServerProfile,

  // The fish a match's players caught (profiles/collections.js).
  AddToCollection: (args) => recordCatches(args, [args.req.body]),
  BulkUpdateCollections(args) {
    if (args.profileId === "collections" && !isNewCatchReport(args.tracker, args.req.body?.reportId)) {
      return log("MCP", `${args.req.params.accountId}'s catches of report ${args.req.body.reportId} were counted already`);
    }
    recordCatches(args, args.req.body?.items);
  },

  // The server holds a player's world profiles while they are in its zone.
  LockProfiles: lockWorldProfiles,
  UnlockProfiles: accepted,
  LockProfileForWrite: lockWorldProfiles,
  UnlockProfileForWrite: accepted,
  // 7.00's (CL-4629139) Creative servers' UFortMcpProfileCreative commands (PongooDev/CoreV2#471, profiles/creative.js):
  // SetLastUsedCreativePlot {plotItemId} (sent from sub_C65E80 through its wrapper 0x15B6A40), the island a player last
  // loaded (stat last_used_plot), and ModifyCreativePlotPermissions {permission, accountIds} (sub_C97DA0, 0x15B5410), who
  // may build on the owner's island (stat creative_plot_permissions, FFortCreativePlotPermissionData {permission, whiteList}).
  SetLastUsedCreativePlot: setLastUsedPlot,
  ModifyCreativePlotPermissions: modifyPlotPermissions,
  // 7.40's (CL-5046157) SetCreativePlotMetadata, an island's title and description (PongooDev/CoreV2#545).
  SetCreativePlotMetadata: setPlotMetadata,
  // 10.10's (CL-7955722) Island Select (profiles/creative.js islandSelectBuild): the server's MakeNewCreativePlot,
  // DestroyCreativePlot and RestoreCreativePlot send these; UpdatePlotPublishInfo is Core's gameserver's after a publish.
  CreateNewIsland: (args) => createNewIsland(args, { onLost: ({ plotItemId }) => removeIslandFiles(args.context.dataDir, { owner: args.session.accountId, plotItemId }) }),
  DeleteIsland: deleteIsland,
  RestoreDeletedIsland: restoreDeletedIsland,
  UpdatePlotPublishInfo: updatePlotPublishInfo,
  // 10.20's (CL-8456527) Duplicate button: the server's DuplicateCreativePlot and MakeNewCreativePlotFromLinkCode send these.
  DuplicateIsland: (args) => duplicateIsland(args, { onLost: ({ plotItemId }) => removeIslandFiles(args.context.dataDir, { owner: args.session.accountId, plotItemId }),
    copySave: ({ from, to }) => copyIslandSave(args.context.dataDir, args.session.accountId, from, to) }),
  CreateNewIslandFromLinkCode: (args) => createNewIslandFromLinkCode(args, {
    onLost: ({ plotItemId }) => removeIslandFiles(args.context.dataDir, { owner: args.session.accountId, plotItemId }),
    findLink: (code) => {
      const link = args.context.islandLinks?.get(code);
      return link && link.active !== false ? link : null;
    },
    storeSave: ({ to, link }) => {
      const version = args.context.islandLinks.servedVersion(link);
      storePublishedCopy(args.context.dataDir, args.session.accountId, to, args.context.islandLinks.publicFile(link.accountId, link.mnemonic, version), { ...link, version });
    } }),
  // A player's first time in a theater: the server sends it while theater0's player_loadout still says bPlayerIsNew, and
  // won't save that profile until it doesn't (UFortMcpProfileWorld::IsSafeToSave checks CachedPlayerLoadout).
  InitializeTheater({ tracker, profileId }) {
    if (!profileId.startsWith("theater")) return;
    const loadout = tracker.profile.stats.attributes.player_loadout ?? {};
    if (loadout.bPlayerIsNew === false) return;
    tracker.setStat("player_loadout", { ...loadout, bPlayerIsNew: false });
  },
  // AFortGameStateZone::SetZoneDifficultyInfoAndUpdateGameDifficulty, when a zone that has a difficulty row is given
  // another (Mission_Outpost does for each storm shield leg): {matchmakingSessionId, difficulty (the
  // GameDifficultyGrowthBounds row name)}. The session's zone plays on at that row.
  ModifyMission({ req, context }) {
    const { matchmakingSessionId, difficulty } = req.body ?? {};
    const rowName = String(difficulty ?? "");
    if (!getDifficulty(rowName)) {
      log("MCP", `ModifyMission: no difficulty ${rowName || "(none)"}, skipped`);
      return;
    }
    if (!context.sessions.setZoneDifficulty(String(matchmakingSessionId ?? ""), rowName)) {
      log("MCP", `ModifyMission: no session ${matchmakingSessionId}, skipped`);
      return;
    }
    log("MCP", `ModifyMission: session ${matchmakingSessionId} plays at ${rowName}`);
  },
  // The storm shield fabricator and P.O.S.T. (profiles/fabricator.js), on the player's theater0. The Cert server's senders
  // were stripped; CoreV2 restores them from AFortPlayerControllerOutpost's Server RPCs.
  DisintegrateItems({ req, tracker, profileId }) {
    const goo = disintegrateItems(tracker, profileId, req.body?.itemsToDisintegrateIds, req.body?.itemCountsToDisintegrate);
    log("MCP", `DisintegrateItems for ${req.params.accountId}: ${goo} quantum goo to process`);
  },

  AbortDisintegration({ tracker, profileId }) {
    abortDisintegration(tracker, profileId);
  },

  FabricateItem({ req, session, tracker, profileId }) {
    fabricateItem(session, tracker, profileId, req.body?.templateId);
    log("MCP", `FabricateItem for ${req.params.accountId}: ${req.body?.templateId}`);
  },

  DepositPostResources({ req, tracker, profileId }) {
    depositPostResources(tracker, profileId, req.body?.itemsToDepositIds, req.body?.itemCountsToDeposit);
  },

  ServerQuestLogin: clientQuestLogin,

  // On athena, 1.8's Battle Royale challenges (profiles/athena.js); the objectives Core counts from the match results
  // are skipped there.
  // A custom matchmaking key's match (Core-Backend #186) advances none of them while the admin panel's "Custom matches give
  // no challenge progress or rewards" is on (its default), as Epic's custom matches gave no challenge progress.
  // One that comes again (sentSecondsAgo) counts once (profiles/matchreports.js).
  UpdateQuests({ req, session, context, profileId }) {
    if (profileId === "athena") {
      // Before the custom match rule: a repeat can come after the match's session, which names the key, is gone.
      if (!isNewAdvance(session.profile("athena"), req.body, Date.now(), { sessionId: sessionIdIn(req), matchId: matchIdIn(req) })) return log("MCP", `${req.params.accountId}'s challenge progress of that match was counted already`);
      return customMatchSkips(context, req, "UpdateQuests", sentAt(req.body?.sentSecondsAgo)) || advanceMatchQuests(session, req.body);
    }
    advance(session, req.body?.advance, context.primaryMissions.heldOrStart(req.params.accountId, savedFrom(context, req)));
  },

  // UFortMcpProfileAthena::EndBattleRoyaleGame {advance, matchType, minutesAlive, personalKills, teamKills, placement,
  // medals}: a player's match as the 1.8 server would report it. 1.8's code never sends it (no wrapper calls it: its FName,
  // 0x662E1A0, is only referenced where it is made), so the match's stats and XP come from Core's recordresults
  // (services/fortnite/battleroyale.js) and only its quest progress counts here.
  EndBattleRoyaleGame({ req, session, context, profileId }) {
    log("MCP", `EndBattleRoyaleGame for ${req.params.accountId}: ${JSON.stringify({ ...req.body, advance: undefined })}`);
    if (profileId === "athena" && !customMatchSkips(context, req, "EndBattleRoyaleGame")) advanceAthenaObjectives(session, req.body?.advance);
  },

  // 15.00's (CL-14835335) name for it, with grantedTransientQuests: the quests characters and bounty boards gave in the match. Core's server sends
  // that list with UpdateQuests.
  EndBattleRoyaleGameV2({ req, session, context, profileId }) {
    log("MCP", `EndBattleRoyaleGameV2 for ${req.params.accountId}: ${JSON.stringify({ ...req.body, advance: undefined })}`);
    if (profileId === "athena" && !customMatchSkips(context, req, "EndBattleRoyaleGameV2")) advanceMatchQuests(session, req.body);
  },

  // UFortMcpProfileAthena::ReportConsumableUsed {usedQuantity, itemType}: Battle Royale's consumables aren't kept in a
  // profile.
  ReportConsumableUsed: accepted,

  // UFortQuestManager's SendStartPrimaryMission (sub_7B3910): the progress from before the mission, then the mission
  // starts (the quest manager's bPrimaryMissionStarted, +0x20A). A mission that never ended loses its progress.
  StartPrimaryMission({ req, session, context }) {
    advance(session, req.body?.advance);
    // Progress the server sent before the start (held by heldOrStart, Core-Backend #290) is the progress from before the
    // mission, which counts.
    const { before, unended } = context.primaryMissions.start(req.params.accountId, savedFrom(context, req, req.body?.matchmakingSessionId));
    if (before) applyHeldProgress(session, before);
    for (const held of unended) revertHeldProgress(session, held);
  },

  // A finished mission: its quest progress, and when it succeeded (EFortMissionStatus Succeeded) the mission's rewards
  // from world info, at the difficulty the session played, as card packs the after-mission rewards screen opens
  // (pack_source "Mission_<points>", missionPackSource). A mission alert on it (the zone's theaterMissionAlertId) puts the alert's rewards in the
  // player's pending mission alert rewards.
  // numMissionPoints is the sum of the player's badges' MissionPoints (BadgeScoring, capped at the mission info's
  // MaxMissionPoints), not score: account XP comes from EarnScore's totalScore. The server's earnScore handler is what
  // sets the player state's bIsExperienceFinalized, which the results screen waits for before it reads the XP once.
  // CoreV2 sends EarnScore first: the player it went through got the XP notification in its response (CoreV2 #34), and
  // every other player's comes in this response (held by EarnScore, profiles/scores.js). A player EarnScore didn't
  // score still gets one here with no XP, so their results screen finishes too.
  // earnedBadgeData ([{templateId, count}], FFortQuestEarnedBadgeData) are the badges the player earned, whatever the
  // mission's status; their reward packs (survivor badges: "Rescued Survivor") join the mission's (profiles/badges.js).
  // The reward chest's level (missionLootLevel, from numMissionPoints) multiplies the mission's rewards 🟡: how Epic scaled
  // them by chest level was its MCP's loot tier data, which ships in no build (missionRewardQuantity), so a level 4 chest gives four times a level 1's
  // (Core-Backend #53); from 4.2 a storm shield defense's Mini Llamas go by its zone (missionRewardQuantity, #273).
  // difficultyIncreaseTier (3.0's EndPrimaryMission; the BluGlo Difficulty Pylon's AFortGameStateZone
  // DifficultyIncreaseRewardTier, 0 when it wasn't used) puts that tier's rewards in the player's pending difficulty
  // increase rewards when the mission succeeded (profiles/difficultyincrease.js).
  // earnedItemCaches (4.0: [templateId], the item caches the player picked up, whatever the mission's status) give
  // their caches' card packs, which the frontend claims (pack_source "ItemCache", profiles/itemcaches.js).
  EndPrimaryMission({ req, session, context, notifications }) {
    if (!context.heldScores?.hasEarnScore(req.params.accountId, savedFrom(context, req, req.body?.matchmakingSessionId))) notifications.push({ type: "earnScore", primary: false, ...noXpEarned });
    endPrimaryMission("EndPrimaryMission", session, req.params.accountId, req.body ?? {}, context);
  },

  // 5.21's UFortMcpProfileCampaign::EndMatch, which replaced EndPrimaryMission and EarnScore's send:
  // {playersAndMatchEndData, matchmakingSessionId, missionName, missionStatus, difficultyIncreaseTier}. Each entry
  // (FAccountIdAndMatchEndData) is one player's EndPrimaryMission {accountId, advance, earnedBadgeData, earnedItemCaches,
  // numMissionPoints} plus their EarnScore {totalScore, bCriticalMatchBonus}, and the world save's fields (theaterNum,
  // theaterItemUpdate, outpostNum, outpostItemUpdate, outpostId, outpostInfo, deployableBaseItemId, cloudSaveInfo,
  // lockCode), applied when the server filled them in. The player's XP comes first, as EarnScore came before
  // EndPrimaryMission: the server's earnScore handler finalizes the player on the first one it gets. A response's
  // notifications reach only the player whose profile sent the command, so another player's are held for their next
  // gameserver response (profiles/scores.js); CoreV2 sends each player's entry through their own profile.
  EndMatch({ req, session, sessionFor, context, notifications }) {
    const { matchmakingSessionId, missionName, missionStatus, difficultyIncreaseTier } = req.body ?? {};
    const difficulty = playedDifficulty(context.sessions, matchmakingSessionId);
    for (const entry of Array.isArray(req.body?.playersAndMatchEndData) ? req.body.playersAndMatchEndData : []) {
      const accountId = netIdString(entry?.accountId);
      const player = accountId && sessionFor(accountId);
      if (!player) {
        log("MCP", `EndMatch: unknown account ${accountId || "(none)"}, skipped`);
        continue;
      }
      const earned = scoreNotifications(player, entry.totalScore, entry.bCriticalMatchBonus === true, difficulty);
      if (player === session) notifications.push(...earned);
      else context.heldScores?.hold(accountId, earned, savedFrom(context, req, matchmakingSessionId));
      log("MCP", `EndMatch for ${accountId}: ${missionName} ${missionStatus}, total score ${Number(entry.totalScore) || 0} (${earned[0].baseXPEarned} base XP)`
        + (player === session ? "" : ", XP in their next gameserver response"));
      endPrimaryMission("EndMatch", player, accountId, { ...entry, matchmakingSessionId, missionName, missionStatus, difficultyIncreaseTier }, context);
      saveWorld(player, accountId, entry);
    }
    context.heldScores?.scored(matchmakingSessionId);
  },

  // 5.40's (CL-4352937; 5.30's SDK has no such function) UFortMcpProfileCampaign::FailsafeSaveMissionResults
  // {playerScoreData, matchmakingSessionId, missionName, missionStatus, difficultyIncreaseTier}: one player's mission
  // results, saved as they leave the server when nothing had saved them. playerScoreData is the player's
  // UFortRegisteredPlayerInfo::EndZoneScoreAndAwards (FEndZoneScoreAndAwards {bResultsPendingSave, totalScore,
  // bCriticalMatchBonus, earnedBadgeData, earnedItemCaches, numMissionPoints}): an EndMatch entry's score and awards,
  // without its quest progress and world save. Who sends it (6.02, CL-4461277):
  // - UFortRegisteredPlayerInfo::StartUnregistration (0xF05550) and ProfileUnlockRequest_Completed (0xF00060), for a
  //   player whose bResultsPendingSave (+0x298) is still set, save the results first (0xF05290, UnregistrationStatus
  //   UnregistrationWaitingForScoreSave): on the player's own campaign profile (AccountProfile, +0xE8), answered by
  //   HandleFallbackSavePlayerResultsComplete (0xEF8B60), which clears bResultsPendingSave on success, logs "Unable to
  //   save player results" otherwise, and goes on unregistering the player either way. OnUnregisterFailsafeTimerExpired
  //   (0xEFD5B0) sends it once more, unanswered, while the flag is still set.
  // - Both calls (0xF0532F, 0xEFD637) go to the shipped exe's empty stub (0x29E340) and the profile's wrapper is gone
  //   (its name's FName, 0x5388B10, has no reader), as EndMatch's is. CoreV2 restores neither call and, ending missions
  //   with its own EndMatch, never sets bResultsPendingSave, so no Core gameserver sends this yet; one that did was told
  //   "Unknown command FailsafeSaveMissionResults" (errors.com.epicgames.fortnite.operation_not_found), which the game
  //   takes as results not saved.
  // The player is given what their EndMatch entry would have: the score's XP and the mission's end (endPrimaryMission:
  // badges, item caches, and the mission's rewards when it succeeded). The game sends it only for results still pending,
  // so results EndMatch or EndPrimaryMission already saved for that game session aren't given twice (🟡 Core's guard:
  // Epic's service isn't in the client).
  FailsafeSaveMissionResults({ req, session, context, notifications }) {
    const { playerScoreData, matchmakingSessionId, missionName, missionStatus, difficultyIncreaseTier } = req.body ?? {};
    const accountId = req.params.accountId;
    if (context.primaryMissions.savedFor(accountId, matchmakingSessionId)) {
      log("MCP", `FailsafeSaveMissionResults for ${accountId}: ${missionName}'s results were saved already, skipped`);
      return;
    }
    const results = playerScoreData && typeof playerScoreData === "object" ? playerScoreData : {};
    const earned = scoreNotifications(session, results.totalScore, results.bCriticalMatchBonus === true,
      playedDifficulty(context.sessions, matchmakingSessionId));
    notifications.push(...earned);
    log("MCP", `FailsafeSaveMissionResults for ${accountId}: ${missionName} ${missionStatus}, total score ${Number(results.totalScore) || 0} (${earned[0].baseXPEarned} base XP)`);
    endPrimaryMission("FailsafeSaveMissionResults", session, accountId, { earnedBadgeData: results.earnedBadgeData, earnedItemCaches: results.earnedItemCaches,
      numMissionPoints: results.numMissionPoints, matchmakingSessionId, missionName, missionStatus, difficultyIncreaseTier }, context);
  },

  // One call for every player in the match: [{accountId, totalScore, bCriticalMatchBonus}] (FAccountIdAndScore).
  // Each player gets the XP once, here. AFortGameMode's sender (sub_4EBCB0) scores each player as the change in the
  // players' TotalScore stats times GroupScoreRates[players - 1]; in the Cert binary its per-player check is stripped,
  // so the gameserver has to send it. A response's notifications only reach the player whose profile it answers
  // (0x3903DB0), so the caller's earnScore and levelUp notifications go in this response and every other player's wait
  // for that player's next dedicated_server response, their EndPrimaryMission (profiles/scores.js).
  EarnScore({ req, sessionFor, session, notifications, context }) {
    const difficulty = playedDifficulty(context.sessions, req.body?.matchmakingSessionId);
    for (const { accountId, totalScore, bCriticalMatchBonus } of Array.isArray(req.body?.playersAndScores) ? req.body.playersAndScores : []) {
      const target = typeof accountId === "string" && sessionFor(accountId);
      if (!target || !Number.isFinite(totalScore) || totalScore <= 0) continue;
      const { baseXPEarned, bonusXPEarned, boostXPEarned, boostXPMissed, restXPEarned, groupBoostXPEarned, levels } =
        earnScore(target, totalScore, { criticalMatch: bCriticalMatchBonus === true, difficulty });
      const earned = [{ type: "earnScore", primary: false, baseXPEarned, bonusXPEarned, boostXPEarned, boostXPMissed,
        restXPEarned, groupBoostXPEarned }, ...levels.map((level) => ({ type: "levelUp", primary: false, level }))];
      if (target === session) notifications.push(...earned);
      else {
        context.heldScores?.hold(accountId, earned, savedFrom(context, req, req.body?.matchmakingSessionId));
        log("MCP", `EarnScore: ${accountId}'s XP (${baseXPEarned} base) goes in their next gameserver response`);
      }
    }
    context.heldScores?.scored(req.body?.matchmakingSessionId);
  },

  // Items used up in the zone: parallel lists of item ids and counts.
  ConsumeItems({ req, tracker }) {
    const ids = req.body?.itemsToConsumeIds ?? [];
    const counts = req.body?.itemCountsToConsume ?? [];
    ids.forEach((itemId, index) => {
      const item = tracker.profile.items[itemId];
      const count = counts[index];
      if (!item || !Number.isInteger(count) || count <= 0) return;
      if (item.quantity > count) tracker.setQuantity(itemId, item.quantity - count);
      else tracker.removeItem(itemId);
    });
  },

  // The player's world inventory as the server left it (theater0), the storm shield's (outpost0), and quest progress.
  BatchUpdatePlayer({ req, session, tracker, profileId, context }) {
    if (!profileId.startsWith("theater")) throw new McpError("errors.com.epicgames.modules.profiles.invalid_command", "BatchUpdatePlayer is a theater profile command");
    updatePlayer(req.params.command, req.params.accountId, session, tracker, session.profile("outpost0"), req.body, context, savedFrom(context, req));
  },

  // 1.10's save, for every player the server writes at once (UFortMcpProfileWorld::BatchUpdatePlayers, which replaced
  // BatchUpdatePlayer): {updates: [FFortBatchUpdatePlayer_Update {accountId, theaterNum, theaterItemUpdate, outpostNum,
  // outpostItemUpdate, questObjectiveUpdates}]}, sent through one player's theater profile.
  //
  // The server builds each player's part against its cached copy of their profile (UMcpProfile::BuildProfileChanges, 21.40
  // 0x1430AFC20), and the answer renews the copy of the player it was sent through alone. The others' next save is built on
  // the copy they joined with: its quantities are differences from that, taken off or added a second time, and an item found
  // since and gone again is in no list of removals. revision_outdated is the game's way out: the server reads every player's
  // profiles again and sends the save once more (UFortMcpProfileWorld::BatchUpdatePlayer_Completed, up to three times). The
  // refused save's items are kept, so that nothing is lost should the second save not come: that one is built on what is kept.
  // Its quest progress isn't, as the server puts it back in its queue (UFortQuestManager::HandleQuestUpdate).
  BatchUpdatePlayers(context, saveMore) {
    const { req, profileId, sessionFor } = context;
    if (!profileId.startsWith("theater")) throw new McpError("errors.com.epicgames.modules.profiles.invalid_command", "BatchUpdatePlayers is a theater profile command");
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    const outdated = updates.filter((update) => isOutdated(update, netIdString(update?.accountId) || req.params.accountId, sessionFor, sessionIdIn(req) ?? req.session.token));
    for (const sent of updates) {
      const update = outdated.length ? { ...sent, questObjectiveUpdates: [] } : sent;
      const accountId = netIdString(update?.accountId) || req.params.accountId;
      const player = sessionFor(accountId);
      if (!player) {
        log("MCP", `${req.params.command}: unknown account ${accountId}, skipped`);
        continue;
      }
      const theaterNum = Number.isInteger(update.theaterNum) ? update.theaterNum : 0;
      const outpostNum = Number.isInteger(update.outpostNum) ? update.outpostNum : 0;
      updatePlayer(req.params.command, accountId, player, player.profile(`theater${theaterNum}`), player.profile(`outpost${outpostNum}`), update, context.context, savedFrom(context.context, req));
    }
    saveMore?.();
    if (outdated.length) {
      log("MCP", `${req.params.command}: ${outdated.length} of ${updates.length} players' saves were built on an old revision, the server reads the profiles again`);
      throw Object.assign(new McpError("errors.com.epicgames.modules.profiles.revision_outdated", "The save was built on an old revision of the profile"), { keepsChanges: true });
    }
  },

  // BatchUpdatePlayers from a storm shield, with the core's buildings and build saves: {updates, outpostId, outpostInfo,
  // cloudSaveInfo}. The core is the requesting player's.
  BatchUpdatePlayers_Outpost(context) {
    const { outpostId, outpostInfo, cloudSaveInfo } = context.req.body ?? {};
    serverCommands.BatchUpdatePlayers(context, () => keepGoing("BatchUpdatePlayers_Outpost", () => saveOutpost(context.session, outpostId, outpostInfo, cloudSaveInfo)));
  },

  // BatchUpdatePlayers with each deployable base's build saves: {updates, deployableBaseUpdates:
  // [FFortBatchUpdatePlayer_DeployableBaseUpdate {accountId, deployableBaseItemId, cloudSaveInfo}]}.
  BatchUpdatePlayers_DeployableBase(context) {
    const { req, sessionFor } = context;
    serverCommands.BatchUpdatePlayers(context, () => {
      for (const update of Array.isArray(req.body?.deployableBaseUpdates) ? req.body.deployableBaseUpdates : []) {
        const player = sessionFor(netIdString(update?.accountId) || req.params.accountId);
        if (player) keepGoing("BatchUpdatePlayers_DeployableBase", () => saveDeployableBase(player, update.deployableBaseItemId, update.cloudSaveInfo));
      }
    });
  },

  // The same from a storm shield, with the core's buildings and build saves: {outpostId, outpostInfo, cloudSaveInfo}.
  // An unknown core is logged and skipped, so the player's inventory changes still land.
  BatchUpdatePlayerOutpost(context) {
    serverCommands.BatchUpdatePlayer(context);
    const { outpostId, outpostInfo, cloudSaveInfo } = context.req.body ?? {};
    keepGoing("BatchUpdatePlayerOutpost", () => saveOutpost(context.session, outpostId, outpostInfo, cloudSaveInfo));
  },

  // A storm shield's placed buildings and who may edit it (FFortOutpostCoreInfo), on profile0's core item.
  UpdateOutpostCore({ req, session }) {
    updateOutpostCore(session, req.body?.coreId, req.body?.coreInfo);
  },

  CreateDeployableBaseItem({ req, session }) {
    createDeployableBase(session, req.body?.templateId);
  },

  UpdateDeployableBaseTierProgression({ req, session }) {
    const { deployableBaseItemId, progressionLayoutGuid, tierDefeated } = req.body ?? {};
    updateTierProgression(session, deployableBaseItemId, progressionLayoutGuid, tierDefeated);
  },

  // BatchUpdatePlayer's work plus the deployable base's build saves: {deployableBaseItemId, cloudSaveInfo}.
  BatchUpdatePlayerDeployableBase(context) {
    serverCommands.BatchUpdatePlayer(context);
    const { deployableBaseItemId, cloudSaveInfo } = context.req.body ?? {};
    keepGoing("BatchUpdatePlayerDeployableBase", () => saveDeployableBase(context.session, deployableBaseItemId, cloudSaveInfo));
  }
};

// 4.x clients (4.2 at least) ask for a party member's common_public and campaign with QueryPublicProfile rather than
// QueryProfile (CoreV2 #322); both read the other player's profile the same way.
export const publicCommands = { QueryProfile: accepted, QueryPublicProfile: accepted };
