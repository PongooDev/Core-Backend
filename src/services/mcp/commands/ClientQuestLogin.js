import { currentBuild } from "../../../builds/context.js";
import { activeEventFlags } from "../../../events/events.js";
import { eventQuests } from "../../../events/fortnitemares.js";
import { settleFounderHeroes2018 } from "../../../events/fortnitemares2018.js";
import { doorToDarkness2020EventQuests } from "../../../events/doortodarkness.js";
import { clipsNightmareEventQuests, fortnitemares2020EventQuests } from "../../../events/fortnitemares2020.js";
import { convertEventLeftovers } from "../../../events/leftovers.js";
import { eventQuestsToRestore, removeEndedEventQuests, startEventRuns } from "../../../events/quests.js";
import { refreshHitTheRoadDaily } from "../../../events/hittheroad.js";
import { refreshDungeonsDaily } from "../../../events/dungeons.js";
import { giveCuddleHearts } from "../../../events/sharethelove.js";
import { refreshStormKingDaily } from "../../../events/hexsylvania2019.js";
import { refreshMythicStormKing, settleBattleBreakers } from "../../../events/mythicstormking.js";
import { refreshWargamesDailies } from "../../../events/wargames.js";
import { startingQuests } from "../../../gamedata/quests.js";
import { athenaQuestLogin } from "../../../profiles/athena.js";
import { refreshDailyQuests } from "../../../profiles/dailies.js";
import { stormShieldFirstOpenQuests } from "../../../profiles/outposts.js";
import { sendMapDiscoveryQuest } from "../../../profiles/mapdiscovery.js";
import { grant, refreshHeldItems, restartRepeatingQuests, revertHeldProgress } from "../../../profiles/progress.js";
import { settleQuestLine } from "../../../profiles/questline.js";
import { grantStwPickaxeQuests } from "../../../profiles/stwpickaxes.js";
import { refreshWeeklyQuest } from "../../../profiles/weeklies.js";
import { settleVentures } from "../../../profiles/ventures.js";
import { redWillowsEveEventQuests, valorEventQuests } from "../../../events/ventures.js";
import { giveMissedBackBlings } from "../../../store/refunds.js";
import { giveCrewPack, settleCrewMembership } from "../../../store/currency.js";
import { giveMfaReward } from "./ClaimMfaEnabled.js";
import { eventFlagsNotification } from "./RequestEventFlags.js";

// The client may send this several times a session and logs out after 5 failed retries, so it must always succeed.
// Objectives about what the account holds are re-counted, so quests already active catch up with it (e.g. a collection
// book levelled before Core credited collectionbook_levelup).
//
// 1.8 learns the event flags here: its quest manager sends ClientQuestLogin (sub_87EF70 → sub_86AFE0) with sub_87F0E0
// as the completion, which reads the response's primary notification as FFortEventFlagsNotification (sub_87F710:
// JsonObjectToUStruct, then ActiveEventFlags +0x1C0 and OnActiveEventFlagsChanged) and only then schedules
// RequestEventFlags (sub_88C060, the command's only sender) for refreshTime. Without it the client never asks for the
// flags, so a build that runs an event gets them in this response; the others' responses are as before. 1.7.2 does the same:
// its ClientQuestLogin's completion (sub_7FF74EF0DDC0) and its RequestEventFlags's go through one reader (sub_7FF74EF0E3F0).
//
// An ended event's unfinished quests leave the quest log here and in QueryProfile (events/quests.js, Core-Backend #127),
// and one that runs again gives back the quests it took. A later run of an event (6.20's Fortnitemares after 2017's) starts
// its quest line over, once per account and run, before the event's starting quests are granted (events/quests.js
// startEventRuns, #347). An ended event's unspent tickets become its llamas, once
// (events/leftovers.js, #129, #174).
//
// The quest line is settled with the build's data (profiles/questline.js, #368): a quest a claimed quest now grants is
// given, or claimed when the player is already past it, and the claimed quests' unlocks the account lacks are given (from
// 6.30 in a gift box). That brings 3.0's Hoverboard questline to an account past Stonewood's SSD 5 (#210), 4.2's Perk
// Recombobulator quest from Plankerton's SSD 2 with the RE-PERK! the defense now gives (#270), and 6.30's squad slots,
// Transformation, Research and the quests it put ahead of where a player was.
//
// On athena (1.8's Battle Royale quest log), its daily challenges (profiles/athena.js) and the back blings of outfits bought
// without them (store/refunds.js giveMissedBackBlings) and the 2FA emote (ClaimMfaEnabled.js giveMfaReward), with the event flags all
// the same in case that quest manager is the one asking.
export function clientQuestLogin({ session, notifications, profileId }) {
  if (profileId === "athena") {
    athenaQuestLogin(session);
    giveMissedBackBlings(session);
    giveCuddleHearts(session);
    giveMfaReward(session);
    settleCrewMembership(session);
  } else {
    startEventRuns(session);
    removeEndedEventQuests(session);
    convertEventLeftovers(session);
    for (const questId of [...startingQuests(), ...stormShieldFirstOpenQuests(), ...eventQuests()]) grant(session, `Quest:${questId}`, 1);
    for (const questId of eventQuestsToRestore(session.profile("profile0").profile)) grant(session, `Quest:${questId}`, 1);
    restartRepeatingQuests(session);
    settleQuestLine(session);
    // 13.30's Ventures: a season's start and its first quests (profiles/ventures.js), once the settled quest line has its unlock.
    settleVentures(session, grant);
    // 14.10's Fortnitemares, 14.20's The Door to Darkness, 14.30's Clip's Nightmare and 15.20's Red Willow's Eve, played in the season's zone (events/fortnitemares2020.js, doortodarkness.js,
    // ventures.js).
    const { profile } = session.profile("profile0");
    for (const questId of [...fortnitemares2020EventQuests(profile), ...doorToDarkness2020EventQuests(profile), ...clipsNightmareEventQuests(profile), ...redWillowsEveEventQuests(profile), ...valorEventQuests(profile)]) grant(session, `Quest:${questId}`, 1);
    // 6.20's Fortnitemares: a founder's two heroes (events/fortnitemares2018.js).
    settleFounderHeroes2018(session, grant);
    refreshDailyQuests(session);
    // 9.00's weekly Mission Alerts quest (profiles/weeklies.js).
    refreshWeeklyQuest(session);
    // 9.00's Wargames Daily Challenges, a slot per unlocked zone (events/wargames.js).
    refreshWargamesDailies(session);
    // 10.00's Hit the Road daily quest (events/hittheroad.js).
    refreshHitTheRoadDaily(session);
    // 11.10's Storm King daily quest (events/hexsylvania2019.js).
    refreshStormKingDaily(session);
    // 11.20's Dungeons daily quest, the Mythic Storm King's week and the Battle Breakers hero (events/dungeons.js, mythicstormking.js).
    refreshDungeonsDaily(session);
    refreshMythicStormKing(session);
    settleBattleBreakers(session);
    // 10.20's Save the World pickaxes for Battle Royale (profiles/stwpickaxes.js).
    grantStwPickaxeQuests(session, grant);
    refreshHeldItems(session);
  }
  if (activeEventFlags().length) notifications.push(eventFlagsNotification());
}

// The client's own ClientQuestLogin (the gameserver's ServerQuestLogin is clientQuestLogin): back in the lobby, a Save the
// World primary mission the gameserver started for the player's progress and never ended (the player left the game,
// profiles/missions.js heldOrStart) loses what its "in successful missions" progress added (Core-Backend #290).
export function clientQuestLoginFromClient(args) {
  if (args.profileId !== "athena") {
    for (const abandoned of args.context?.primaryMissions?.abandon(args.req.params.accountId) ?? []) revertHeldProgress(args.session, abandoned);
  }
  clientQuestLogin(args);
  // A Fortnite Crew member's new Crew Pack, on each return to the lobby (Core-Backend #609).
  if (args.profileId === "athena") giveCrewPack(args.session, args.context?.settings?.get?.());
  // 13.00's map waits for a quest change (profiles/mapdiscovery.js).
  if (args.profileId === "athena") sendMapDiscoveryQuest(args.session, currentBuild());
}
