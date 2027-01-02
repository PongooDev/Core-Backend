import crypto from "node:crypto";
import { currentBuild, inBuild } from "../builds/context.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaSeason, athenaTransientQuests, getAthenaQuest } from "../gamedata/athena.js";
import { log } from "../log.js";
import { seasonHistoryStart, seasonMoment } from "../store/itemshop.js";
import { eventDaysOf } from "../events/fourteendays.js";
import { lobbySeason12, lobbySeason13, season12 } from "../events/events.js";
import { season12ReleaseDays } from "../events/season12.js";
import { season13EventStart } from "../events/season13.js";
import { giveGiftBox } from "./giftboxes.js";
import { findItem } from "./items.js";
import { isOriginalOwner } from "./origins.js";
import { grantVariantToken, missingVariantTokens } from "./variants.js";

// Season 3's challenges (3.0, CL-3901517): the Battle Pass's weekly challenges and the tier challenges, in challenge
// bundles (tools/extractor: athena.json challengeSchedules, challengeBundles). AthenaSeason3's tier rewards grant the
// schedules: ChallengeBundleSchedule:Season3_Challenge_Schedule with the Battle Pass (tier 1), Season3_Tier_2_Schedule
// at free tier 2 and Season3_Tier_100_Schedule at tier 100. A schedule (UFortChallengeBundleScheduleDefinition) unlocks
// its bundles by its entries' UnlockType: OnScheduleGranted at once, DaysSinceEventStart (Week 2 to 9, 7 to 56 days)
// once that many days of the season have passed. 3.1 (CL-3915963) adds Week 10 (S3_Week10_QuestBundle, 63 days: 26
// April on the replay) and a sixth quest to Week 9 (topUpBundle); its other weeks are 3.0's. A bundle (UFortChallengeBundleItemDefinition) brings its quests
// (AthenaChallengeBundleQuest, bGrantWithBundle) and, once CompletionThreshold of them are done, its CompletionRewards
// (4,000 season XP a week; Tier 100's the Carbide glider, Glider_ID_017_Assassin).
//
// As Epic's athena profile kept them (the 3.0 client reads the schedule's granted_bundles and unlock_epoch):
// - ChallengeBundleSchedule:<id> {unlock_epoch, max_level_bonus, level, item_seen, xp, favorite, granted_bundles: [the
//   bundles' item ids]};
// - ChallengeBundle:<id> {has_unlock_by_completion, num_quests_completed, level, grantedquestinstanceids: [the quests'
//   item ids], item_seen, max_allowed_bundle_level, num_granted_bundle_quests, max_level_bonus,
//   challenge_bundle_schedule_id, num_progress_quests_completed, xp, favorite};
// - each quest's challenge_bundle_id, its bundle's item id.
// Days count on Season 3's replay (store/itemshop.js seasonMoment: day 1 is 22 February 2018), and unlock_epoch is the
// replay's day 1, so the challenges tab's "unlocks in" countdowns read as the replay's, unless the admin picks other
// unlock dates (#219, weekPlan). A bundle once given stays when the
// replay starts over. The quests are done as Epic's were, their Battle Stars paid at once (athena.js completeQuest).
const dayMs = 24 * 60 * 60 * 1000;
const typeOf = (templateId) => String(templateId).split(":")[0].toLowerCase();
const idOf = (templateId) => String(templateId).split(":")[1]?.toLowerCase();

const heldOf = (profile, type) => Object.entries(profile.items).filter(([, item]) => typeOf(item.templateId) === type);
const heldSchedule = (profile, scheduleId) => heldOf(profile, "challengebundleschedule").find(([, item]) => idOf(item.templateId) === scheduleId);
const heldBundle = (profile, bundleId) => heldOf(profile, "challengebundle").find(([, item]) => idOf(item.templateId) === bundleId);

// How many days into the season its replay is now, and the replay's day 1 (the client's unlock_epoch).
// Season 12 stands at least on the build's own release day (events/season12.js season12ReleaseDays: 12.10's day 12), as
// its Deadpool and Maya quests' days do, so the calendar's seasonBegin, which the client counts its weeks from, and the
// weeks given agree with those quests (CoreV2 #1050). The replay's day 1 moves back whole days until the replay passes it.
function replayDays(now) {
  const season = athenaSeason()?.seasonNumber ?? 1;
  let into = seasonMoment(now, null, season).getTime() - seasonHistoryStart(season);
  const released = season === 12 ? season12ReleaseDays() : null;
  if (released !== null && Math.floor(into / dayMs) < released) into += (released - Math.floor(into / dayMs)) * dayMs;
  return { days: Math.max(0, Math.floor(into / dayMs)), epoch: new Date(now.getTime() - into).toISOString() };
}

// The season's start for the client's countdowns to the locked weeks (Core-Backend #207): the calendar's client-events
// state's seasonBegin (FFortClientEventsState::SeasonBegin, +0x158). 3.0's challenges tab shows a week that isn't in the
// profile yet as UFortChallengeBundleInfo::IsUnlocked's (0x26E0410) "Unlocks in {0}" (FortChallengeBundleInfo_
// TimeLeftBeforeUnlock): its DaysSinceEventStart UnlockValue in days less the time since SeasonBegin (0x9AE190: the
// calendar's now less SeasonBegin), so without one every week read "Unlocks in" nothing. By the original dates it is the
// replay's day 1: Season 3 began on 22 February 2018 and its weeks unlocked on the Thursdays after (Week 2 on 1 March to
// Week 9 on 19 April, 3.0's Season3_Challenge_Schedule's 7 to 56 days), so on the replay each week shows the day it came
// out. The admin's other unlock modes move it (weekPlan). The schedules' unlock_epoch is the same. Null for a build
// without challenge schedules.
export const challengeSeasonBegin = (now = new Date()) => (Object.keys(athenaChallengeSchedules()).length ? weekPlan(now).begin : null);

// The admin panel's weekly challenge settings (Core-Backend #207, #219), settings challengeUnlock.season<N>:
// - mode "original": each week on its day of the season's replay (the schedule's DaysSinceEventStart);
// - mode "interval": Week 1 on startDate ("YYYY-MM-DD") at startTime ("HH:MM", UTC, 00:00 by default), each next week intervalDays later;
// - mode "manual": the first manualWeeks weeks, now;
// - weeksAvailable: the weeks past it stay locked whatever the mode.
// "Unlock all weeks now" is manual with every week. Before #219 it was settings challengesAllUnlocked, still read for a
// season without settings of its own. A player gets the weeks at their next login (settleChallengeSchedules).
let settingsProvider = () => undefined;
export function configureChallenges(provider) {
  settingsProvider = typeof provider === "function" ? provider : () => provider;
}
export const challengeModes = ["original", "interval", "manual"];

// Challenges that cannot be completed on the builds that give them, which the admin panel can complete for players
// (Core-Backend #269, settings completeBrokenChallenges, off by default). ONLY challenges that were reported and checked
// to be impossible to complete belong here, each with its issue and the builds it is broken on:
// - Quest_BR_Watch_Replay, "Watch a Match Replay" (Season 4 week 3): its objective battlepass_athena_watch_replay counts
//   the stat revive_athena_player, a placeholder row (a RevivePlayer stat), and no client code reports a watched replay,
//   so watching one never moves it (reviving a teammate does). In 4.0 and 4.1 (week 3 gives it); 4.2 keeps the
//   definition but no bundle gives it.
// - Quest_BR_Visit_ScavengerHunt_StormCircles, "Visit the center of different Storm Circles in a single match" (Season 4
//   week 4): in 4.0 and 4.1 its objective counts visit_location_animal_building_crab, the crab building visit borrowed as
//   a placeholder, and the storm circle item it asks for does not exist in those builds. 4.2 counts its own stat,
//   touch_scavengerhunt_stormcircles, so it is not listed.
// - Quest_BR_Score_Goals, "Score a goal on different pitches" (Season 4 week 7, Core-Backend #287): in 4.0, 4.1 and 4.2
//   it has one objective, battlepass_athena_score_goals_01 (count 1), on the placeholder stat revive_athena_player (a
//   RevivePlayer row, context Athena.Playlist), while its ObjectiveCompletionCount is 5 (gamedata/
//   quests.js objectivesNeeded), so only reviving a teammate does it. No goal is reported: the builds' SDKs have no soccer
//   class and the pitches' quest stats came with a later build.
// 4.4 (CL-4132537; 4.4.0 and 4.4.1 play on its data) fixes the ones its bundles still give, so none is listed for it:
// - Score a goal on different pitches (week 7) has seven objectives, one per pitch (battlepass_athena_score_goals_01 to
//   07, on the Custom stats scoregoal_location_pitch_01 to 07), five of them to complete: the pitches' own stats, which
//   the gameserver reports, as 4.4's notes' soccer stadium and balls came with them.
// - Minigun or Light Machine Gun Eliminations (week 5): its stat row now wants Weapon.Ranged.Minigun or
//   Weapon.Ranged.LMG, which 4.4's WID_Assault_LMG_Athena_* (Weapon.Ranged.Minigun) and WID_Assault_LMGSAW_Athena_*
//   (Weapon.Ranged.LMG) carry. Minigun Eliminations' row wants Weapon.Ranged.Minigun too; Damage with a Minigun's still
//   wants Weapon.Ranged.Heavy.Minigun, which no 4.4 item carries, but no 4.4 bundle gives either of those two.
// - Watch a Match Replay is in no 4.4 bundle, and the Storm Circles visit counts its own stat, as on 4.2.
// 4.5 (CL-4166199; CL-4159770 plays on its data) lists none either. Its weeks 9 and 10 are revised and count their own
// stats: Ride a Shopping Cart now counts use_vehicle_shoppingcart (4.4's counted the vending machines' interact row), Visit
// different craters in a single match the nine visit_location_meteor_crater rows (4.4's the taco shops'), and the new
// mountain summits visit (quest_br_visit_namedlocations_singlematch) its own visit rows; Pass through rings
// (quest_br_skydive_rings) now needs all 20 of its rings (no ObjectiveCompletionCount). None is tied to a placeholder.
// 5.0 (CL-4214610; CL-4204761 plays on its data), checked: of Season 5's 70 weekly challenges one is unfinished in its paks,
// Quest_BR_Destroy_SpecificTargets (week 3's, a Battle Pass one): its name and objective read "TBD" and its objective counts
// visit_location_animal_building_crab, the crab building visit borrowed as a placeholder (as 4.0's Storm Circles one,
// CoreV2 #299), so nothing about it says what to destroy and no target of its own exists in 5.0. Its week came on 26 July,
// with 5.10. The rest count their own stats: the Custom ones (open_supply_llama, scorebasket_location_basket_01 to 10,
// touch_flamingrings_vehicle, use_item_riftportal, scorehole_location_green_01 to 07, complete_timed_trial_01 to 07,
// use_scavengerhunt_danceoff) are the gameserver's to report, and Minigun or Light Machine Gun Eliminations (week 6)
// wants Weapon.Ranged.Minigun or Weapon.Ranged.LMG, which 5.0's LMGs carry, as on 4.4.
export const brokenChallenges = [
  { quest: "quest_br_watch_replay", title: "Watch a Match Replay", issue: "Core-Backend #269", url: "https://github.com/PongooDev/Core-Backend/issues/269",
    builds: ["4039451", "4053532"], reason: "Its objective is tied to the placeholder stat revive_athena_player and no client code reports a watched replay." },
  { quest: "quest_br_visit_scavengerhunt_stormcircles", title: "Visit the center of different Storm Circles in a single match", issue: "CoreV2 #299",
    url: "https://github.com/PongooDev/CoreV2/issues/299", builds: ["4039451", "4053532"],
    reason: "Its objective uses the borrowed stat visit_location_animal_building_crab and the item it asks for does not exist in the build." },
  // 4.2 (CL-4072250), CoreV2 #318: the stat rows of AthenaObjectiveStatTable want Weapon.Ranged.Heavy.Minigun (the LMG one
  // also accepts Weapon.Ranged.Heavy.LMG) among the killing weapon's tags, and the build's Minigun and LMG items
  // (WID_Assault_LMG_Athena_*, WID_Assault_LMGSAW_Athena_*) carry only Gameplay.DamageSource.Weapon, Weapon.Ranged.Assault and
  // a Bacchus.Shoot.* tag, so the stats never count.
  { quest: "quest_br_eliminate_weapon_minigunlmg", title: "Minigun or Light Machine Gun Eliminations", issue: "CoreV2 #318",
    url: "https://github.com/PongooDev/CoreV2/issues/318", builds: ["4072250"],
    reason: "Its stat row killingblow_athena_player_minigunLMG needs the tag Weapon.Ranged.Heavy.Minigun or Weapon.Ranged.Heavy.LMG and no item in the build carries either." },
  { quest: "quest_br_eliminate_weapon_minigun", title: "Minigun Eliminations", issue: "CoreV2 #318",
    url: "https://github.com/PongooDev/CoreV2/issues/318", builds: ["4072250"],
    reason: "Its stat row killingblow_athena_player_minigun needs the tag Weapon.Ranged.Heavy.Minigun and no item in the build carries it." },
  { quest: "quest_br_damage_minigun", title: "Damage with a Minigun", issue: "CoreV2 #318",
    url: "https://github.com/PongooDev/CoreV2/issues/318", builds: ["4072250"],
    reason: "Its stat row damage_athena_player_with_minigun needs the tag Weapon.Ranged.Heavy.Minigun and no item in the build carries it." },
  { quest: "quest_br_score_goals", title: "Score a goal on different pitches", issue: "Core-Backend #287",
    url: "https://github.com/PongooDev/Core-Backend/issues/287", builds: ["4039451", "4053532", "4072250"],
    reason: "Its one objective is tied to the placeholder stat revive_athena_player, and nothing reports a goal." },
  { quest: "quest_br_destroy_specifictargets", title: "Destroy specific targets (TBD)", issue: "CoreV2 #299", url: "https://github.com/PongooDev/CoreV2/issues/299",
    builds: ["4204761", "4214610"], reason: "It is unfinished in 5.0's paks: its name and objective read TBD and the objective uses the borrowed stat visit_location_animal_building_crab." },
  // 6.20 (CL-4497486), Fortnitemares Part 4: damage_athena_deimos_monsterspawner wants a DamageDone.Deimos.Spawner damage
  // record, and nothing in 6.20's code or data makes one (the pawn's RecordDamage only fills its five built-in groups, and
  // building damage is recorded only for pieces a player placed). 6.21 (CL-4526925) fixed it in its code and game data
  // (CoreV2 40dcb906 has the details), so only 6.20 is listed.
  { quest: "quest_fnm_damage_monsterspawners", title: "Deal damage to Cube Fragments", issue: "CoreV2 40dcb906",
    url: "https://github.com/PongooDev/CoreV2/commit/40dcb906", builds: ["4497486"],
    reason: "Its stat damage_athena_deimos_monsterspawner needs a DamageDone.Deimos.Spawner damage record, which nothing in 6.20 creates; 6.21 fixed it." },
  // 11.10 (CL-9901083): 8-Ball's, Remedy's and Sorana's last Alter Ego stages (Quest_S11_AlterEgo_05C, _04C, _06C) all counted
  // generic_custom_chain_01, a Custom row without a tag, until each had its own: Remedy's from 11.10, 8-Ball's from 11.11, Sorana's from
  // 11.20. Only 8-Ball's can be reached before that: it takes six finished missions, which 11.10 has; Remedy's five and Sorana's seven are more
  // than 11.00 and 11.11 have.
  { quest: "quest_s11_alterego_05c", title: "8-Ball's last Alter Ego challenge", builds: ["9901083"],
    reason: "It counts the placeholder stat generic_custom_chain_01, which nothing sends; 11.11 gave it a stat of its own." },
  // 13.30 (CL-13884634): no map, Athena Blueprint or code of the build names these two objectives' tags. 13.40's cars, whose Blueprints
  // aren't in its paks, are what is gassed up; four of Week 7's five blue coins are placed. No one opened an issue.
  { quest: "quest_s13_w6_q04", title: "Gas up a Vehicle at Catty Corner", builds: ["13884634"],
    reason: "It counts Athena.Quests.Fuelup, which nothing in 13.30 sends: the cars it is for came with 13.40." },
  { quest: "quest_s13_w7_xpcoins_blue", title: "Collect Blue XP Coins (Week 7)", builds: ["13884634"],
    reason: "It needs five coins and 13.30's island has four: Athena.Quests.ItemCollect.XPCoin.Blue.w07.01 is placed nowhere." },
  // 13.40 (CL-14113327): the quest tags of the coins placed in the client's levels (BP_ItemCollection_*), against the coin objectives.
  // The green and gold ones below were placed on 13.30. 🟡 Read from the paks only: a coin a server-only asset spawned wouldn't show there.
  { quest: "quest_s13_w7_xpcoins_blue", title: "Collect Blue XP Coins (Week 7)", builds: ["14113327"],
    reason: "It needs five coins and 13.40's own map places four: Athena.Quests.ItemCollect.XPCoin.Blue.w07.01 is placed nowhere." },
  { quest: "quest_s13_w5_xpcoins_green", title: "Collect Green XP Coins (Week 5)", builds: ["14113327"],
    reason: "It needs four coins and 13.40's own map places three: Athena.Quests.ItemCollect.XPCoin.Green.w05.03 is placed nowhere." },
  { quest: "quest_s13_w6_xpcoins_gold", title: "Collect Gold XP Coins (Week 6)", builds: ["14113327"],
    reason: "13.40's own map places none of its three coins." },
  { quest: "quest_s13_w7_xpcoins_gold", title: "Collect Gold XP Coins (Week 7)", builds: ["14113327"],
    reason: "13.40's own map places none of its three coins." },
  // 15.00 (CL-14835335) finishes two of Season 5's fifteen weeks and three of its weeks of Legendary Quests (lastFinishedWeek), so it gives 23 Epic
  // quests (14 weekly, the Mandalorian's 9) and 15 Legendary ones for goals of up to 80 and 60. Only one other Epic quest comes, Longshot's match quest
  // (Quest_Transient_Longshot_VR_Q01, a headshot from 150 m), and it counts each time it is done: it can carry an Epic goal on, by dozens of matches.
  ...[["quest_s15_milestone_complete_equest_q03", 25], ["quest_s15_milestone_complete_equest_q04", 50], ["quest_s15_milestone_complete_equest_q05", 75],
    ["quest_s15_style_alternatestyles_03_q02", 26], ["quest_s15_style_alternatestyles_04_q01", 33], ["quest_s15_style_alternatestyles_05_q02", 40],
    ["quest_s15_style_alternatestyles_06_q01", 45], ["quest_s15_style_alternatestyles_07_q02", 52], ["quest_s15_style_alternatestyles_08_q01", 59],
    ["quest_s15_style_alternatestyles_09_q02", 66], ["quest_s15_style_alternatestyles_10_q01", 73], ["quest_s15_style_alternatestyles_11_q02", 80]
  ].map(([quest, goal]) => ({ quest, title: `Complete Epic Quests (${goal})`, builds: ["14835335"],
    reason: "15.00 has two of the season's fifteen weeks: 23 Epic quests, and past them only Longshot's match quest, again and again." })),
  ...[["quest_s15_milestone_complete_lquest_q03", 20], ["quest_s15_milestone_complete_lquest_q04", 40], ["quest_s15_milestone_complete_lquest_q05", 60]
  ].map(([quest, goal]) => ({ quest, title: `Complete Legendary Quests (${goal})`, builds: ["14835335"],
    reason: "15.00 has three weeks of Legendary Quests, 15 quests, and no other Legendary one." })),
  // 15.10 (CL-14937640 and CL-15014719) finishes six weeks of each: 54 Epic quests (42 weekly, the Mandalorian's 9, Snowdown's 2, Wakanda Forever's) and
  // 30 Legendary ones.
  ...[["quest_s15_milestone_complete_equest_q05", 75], ["quest_s15_style_alternatestyles_08_q01", 59], ["quest_s15_style_alternatestyles_09_q02", 66],
    ["quest_s15_style_alternatestyles_10_q01", 73], ["quest_s15_style_alternatestyles_11_q02", 80]
  ].map(([quest, goal]) => ({ quest, title: `Complete Epic Quests (${goal})`, builds: ["14937640", "15014719"],
    reason: "15.10 has six of the season's fifteen weeks: 54 Epic quests, and past them only a match's own, again and again." })),
  ...[["quest_s15_milestone_complete_lquest_q04", 40], ["quest_s15_milestone_complete_lquest_q05", 60]
  ].map(([quest, goal]) => ({ quest, title: `Complete Legendary Quests (${goal})`, builds: ["14937640", "15014719"],
    reason: "15.10 has six weeks of Legendary Quests, 30 quests, and no other Legendary one." })),
  // 15.20 (CL-15070882) finishes seven: 64 Epic quests at most (49 weekly, the Mandalorian's 9, the Predator's first 3, and Snowdown's 2 and Wakanda
  // Forever's for a player who did them on 15.10) and 35 Legendary ones.
  ...[["quest_s15_milestone_complete_equest_q05", 75], ["quest_s15_style_alternatestyles_09_q02", 66], ["quest_s15_style_alternatestyles_10_q01", 73],
    ["quest_s15_style_alternatestyles_11_q02", 80]
  ].map(([quest, goal]) => ({ quest, title: `Complete Epic Quests (${goal})`, builds: ["15070882"],
    reason: "15.20 has seven of the season's fifteen weeks: 64 Epic quests at most, and past them only a match's own, again and again." })),
  ...[["quest_s15_milestone_complete_lquest_q04", 40], ["quest_s15_milestone_complete_lquest_q05", 60]
  ].map(([quest, goal]) => ({ quest, title: `Complete Legendary Quests (${goal})`, builds: ["15070882"],
    reason: "15.20 has seven weeks of Legendary Quests, 35 quests, and no other Legendary one." })),
  // 15.21 (CL-15083856) finishes nine and the Predator's nine quests: 81 Epic quests (63 weekly, the Mandalorian's 9, the Predator's 9), enough for every
  // goal, and 45 Legendary ones.
  { quest: "quest_s15_milestone_complete_lquest_q05", title: "Complete Legendary Quests (60)", builds: ["15083856"],
    reason: "15.21 has nine weeks of Legendary Quests, 45 quests, and no other Legendary one." },
  // 15.30 (CL-15341163) finishes eleven: 95 Epic quests and 55 Legendary ones.
  { quest: "quest_s15_milestone_complete_lquest_q05", title: "Complete Legendary Quests (60)", builds: ["15341163"],
    reason: "15.30 has eleven weeks of Legendary Quests, 55 quests, and no other Legendary one." }
];
export const completeBrokenChallenges = (settingsValue = settingsProvider()) => settingsValue?.completeBrokenChallenges === true;
// The list entry for a challenge on a build, when it is one of the broken ones there.
export const brokenChallengeOf = (questId, build) => brokenChallenges.find((entry) => entry.quest === String(questId).toLowerCase() && entry.builds.includes(String(build)));

const bySeasonDays = (entry) => entry.unlockType === "DaysSinceEventStart";
// 12.00's (CL-11556442) EChallengeBundleScheduleUnlockType::Manually: a bundle its schedule lists but doesn't give. A quest's
// reward gives it (ChallengeBundle:<id>, grantRewardBundle): Season12_Donut_Schedule's Weeks 2 to 6, 8 and 9 come from the
// week before's last quest (Quest_S12_Donut_W1_B gives QuestBundle_S12_Donut_W2), Season12_ABChallenges_Schedule's Ghost and
// Shadow bundles from the character's grant quest (Quest_AB_Skulldude_Grant: 18 of Brutus's tokens, MissionBundle_S12_AB_
// Skulldude). No earlier build's data has the type.
const manually = (entry) => entry.unlockType === "Manually";
// The season's weekly schedule unlocks by days and names no event. 6.20's (CL-4497486) Schedule_Fortnitemares unlocks its
// Parts 2 to 4 by days too (DaysSinceEventStart 32, 34 and 36) but is an event's (EventName EventFlag.LTM_Fortnitemares),
// and sorts before the season's: it isn't the weeks the admin panel's challenge settings move (eventPlan).
const isWeekly = (schedule) => schedule.bundles.some(bySeasonDays) && !schedule.eventName;

// An event's challenges that unlock by days (Core-Backend #345): 6.20's and 6.21's Schedule_Fortnitemares, the
// Fortnitemares Challenges, Part 1 given with the schedule (OnScheduleGranted) and Parts 2 to 4 at DaysSinceEventStart 32,
// 34 and 36. How 6.20's challenges tab shows a part that isn't in the profile yet: UFortChallengeBundleInfo's lock reason
// (0x2E2B5F0) for a DaysSinceEventStart entry is TimeLeftBeforeUnlock with its UnlockValue in days, and the page's
// ChallengeBundleLockedReasonDisplay formats it (FormatLockedReason, 0x2E22540) with ChallengeBundlePage's
// GetAthenaEventTime, UFortDateTimeLibrary::GetTimeSinceAthenaSeasonStart: "Unlocks in {0}" for the days less the time
// since the calendar's seasonBegin, and "Unlocking Soon" once under 13 hours are left (a FTimespan of 13 hours,
// 0x575D120) or the time has passed. So the game counts the parts from the season's start, as the weeks, and a part
// stays "Unlocking Soon" until the profile has it. The admin panel's event challenge settings (settings
// eventChallengeUnlock.<schedule>):
// - mode "original": each part on its day of the season's replay, the files' days (Schedule_Fortnitemares: 26, 28 and
//   30 October on Season 6's replay, whose days count from 24 September). With the weekly challenges on their
//   original dates the calendar's seasonBegin is the day those count from too (weekClock), so the tab counts down to those
//   days. Parts 2 to 4 came out on 26, 28 and 30 October (Fortnite Insider, Dexerto).
//   With the weeks on another mode the calendar's seasonBegin moves (weekPlan), so the tab's countdown to a part doesn't
//   match its day and can read "Unlocking Soon" early;
// - mode "manual": the first manualParts parts, now (the ones given with the schedule always); "Unlock all parts now" is
//   manual with every part.
// A player gets them at their next login (settleChallengeSchedules), as the weeks.
const isEventByDays = (schedule) => Boolean(schedule?.eventName) && schedule.bundles.some(bySeasonDays);
export const eventChallengeModes = ["original", "manual"];
// The schedules of the requesting build's data that are an event's and unlock by days (Schedule_Fortnitemares), but not one
// whose id names another season: 13.00 to 14.30 still have Season12_Donut_Schedule, which only Season 12's pass gives and
// whose flag, EventFlag.LobbySeason12, ends with 12.61 (events/events.js). 7.x keeps Schedule_Fortnitemares: its flag can be
// switched on there (events/season4flags.js).
const ofAnotherSeason = (id) => {
  const [, season] = /^season(\d+)_/i.exec(id) ?? [];
  return season !== undefined && Number(season) !== athenaSeason()?.seasonNumber;
};
export const eventDaySchedules = () => Object.entries(athenaChallengeSchedules() ?? {})
  .filter(([id, schedule]) => isEventByDays(schedule) && !ofAnotherSeason(id)).map(([id]) => id);
// A schedule's parts in order: the ones given with it first, then the rest by their days.
function eventParts(schedule) {
  const given = schedule.bundles.filter((entry) => !bySeasonDays(entry) && !manually(entry));
  const byDays = schedule.bundles.filter(bySeasonDays).sort((a, b) => a.unlockValue - b.unlockValue);
  return [...given, ...byDays];
}
// The settings of an event schedule, filled in and held to its parts.
export function eventChallengeUnlock(scheduleId, settingsValue = settingsProvider()) {
  const schedule = (athenaChallengeSchedules() ?? {})[String(scheduleId).toLowerCase()];
  const parts = schedule ? eventParts(schedule) : [];
  const given = parts.filter((entry) => !bySeasonDays(entry)).length;
  const saved = settingsValue?.eventChallengeUnlock?.[String(scheduleId).toLowerCase()] ?? {};
  return {
    mode: eventChallengeModes.includes(saved.mode) ? saved.mode : "original",
    manualParts: whole(saved.manualParts, given, parts.length, parts.length),
    totalParts: parts.length,
    givenParts: given
  };
}
// An event schedule's name for the admin panel. 6.20's CategoryID is a word (Fortnitemares); 12.00 and later have the tag
// ChallengeCategory.Event there, so theirs is the schedule's own DisplayName, which the extractor doesn't write (read in
// 14.20's paks, CL-14354056). The client is sent the schedule's id alone and shows its own name.
const eventScheduleNames = { season12_donut_schedule: "Deadpool Challenges" };
const eventScheduleName = (id, category) => eventScheduleNames[id]
  ?? (category && !category.startsWith("ChallengeCategory.") ? `${category} Challenges` : "Event Challenges");
// Which parts of an event schedule are unlocked now and when each unlocks on the replay (null: no date, manual).
export function eventPlan(scheduleId, now = new Date(), settingsValue = settingsProvider()) {
  const id = String(scheduleId).toLowerCase();
  const schedule = (athenaChallengeSchedules() ?? {})[id];
  const settings = eventChallengeUnlock(id, settingsValue);
  if (!schedule) return { schedule: id, eventName: null, ...settings, parts: [] };
  const { days, epoch } = seasonClocked(schedule.eventName) ? seasonClockDays(now, settingsValue) : weekClock(now);
  const parts = eventParts(schedule).map((entry, index) => {
    const dated = bySeasonDays(entry);
    const unlocked = !dated || (settings.mode === "manual" ? index < settings.manualParts : days >= entry.unlockValue);
    const at = dated && settings.mode === "original" ? new Date(Date.parse(epoch) + entry.unlockValue * dayMs).toISOString() : null;
    return { part: index + 1, bundle: entry.bundle, unlocked, unlocksAt: at, days: dated ? entry.unlockValue : 0 };
  });
  return { schedule: id, eventName: schedule.eventName, category: schedule.category ?? null, name: eventScheduleName(id, schedule.category), ...settings, parts };
}
// Season 12's own event (events/season12.js: EventFlag.Season12, 12.21's EventFlag.LobbySeason12), the CalendarEventTag of
// Season12_Donut_Schedule (Deadpool) and BundleSchedule_Styles_Paperdoll (Maya), runs on the season's clock: the client counts
// the Deadpool weeks from the calendar's seasonBegin (12.10's UDonutChallengeScreen 0x4C29B30 lists DonutBundles up to
// FloorToInt(days since SeasonBegin / 7), 0x1871190), and Epic's calendar ran the event from the season's first day. So its
// DaysSinceEventStart bundles (eventPlan) and DaysFromEventStart quests (dayUnlocked) count the days since the seasonBegin
// Core sends (weekPlan's begin), which the admin's weekly settings move. On the original dates those are weekClock's
// (the replay's day, at least the build's release day, and three more). Core-Backend #566: 12.30 (CL-12624643) gives
// QuestBundle_S12_Donut_W7 by date (DaysSinceEventStart 42; 12.00 to 12.21: 46), its Quest_S12_Donut_W7_A at
// DaysFromEventStart 46, and Quest_S12_Donut_W6_B only the hidden QuestBundle_S12_Donut_W7_Dummy; with the weeks unlocked
// (manual) the Deadpool screen read "Week 7" while Week 7 waited for its day 42.
const seasonClocked = (eventName) => [season12, lobbySeason12].some((flag) => flag.toLowerCase() === String(eventName ?? "").toLowerCase());
function seasonClockDays(now, settingsValue = settingsProvider()) {
  const epoch = weekPlan(now, settingsValue).begin;
  return { days: Math.max(0, Math.floor((now.getTime() - Date.parse(epoch)) / dayMs)), epoch };
}
// The days an event schedule's event has had (events/fourteendays.js eventDaysOf; null while the build doesn't serve it).
// Season 13's (events/season13.js, the Build-A-Brella's) follow the admin's weekly settings the same, and on the original
// dates stand at least on the build's release day. They stop at the build's last finished week (lastFinishedWeek), as the later
// ones are stand-ins like the weeks': 13.00's Quest_S13_BuildABrella_07 to _10 and 13.20's _10 count to 1 (later 50 and 500).
// The admin's weeksAvailable stops them the same.
const eventDaysOn = (eventName, now) => {
  const days = eventDaysOf(eventName, now);
  const start = days === null ? null : seasonEventStart(eventName, now);
  return start === null ? days : Math.floor((now.getTime() - start) / dayMs);
};
// When a season's own event began (ms) by the clock its challenges are given on; null for any other event, or one the build doesn't
// serve. The calendar sends it as the event's activeSince (services/fortnite/calendar.js), because the client counts a challenge's
// DaysFromEventStart from there: the time since the start of the bundle's CalendarEventTag, or of the season for a bundle without
// one (13.40 0x22223C0, 12.61 0x1C9BCE0; the time itself 13.40 0x1F015D0). Without an activeSince the event began in year 1: the
// Build-A-Brella screen's "unlocks in" (0x56D04D0, the days less that time, not held above 0) read some -739,000 days, and the
// challenges tab (0x22224A0, held above 0) showed no time at all (Core-Backend #593). Never in the future: an event yet to begin.
export function seasonEventStart(eventName, now = new Date()) {
  const season13 = String(eventName).toLowerCase() === lobbySeason13.toLowerCase();
  if ((!season13 && !seasonClocked(eventName)) || eventDaysOf(eventName, now) === null) return null;
  const { mode, weeksAvailable, totalWeeks } = challengeUnlock(undefined, now);
  const start = Math.min(now.getTime(), season13 && mode === "original" ? season13EventStart(now) : Date.parse(weekPlan(now).begin));
  if (!season13 || (!lastFinishedWeek[Number(currentBuild())] && weeksAvailable >= totalWeeks)) return start;
  // Held at the last week's day, so the next challenge reads the days between them from today, as a locked week does in the manual mode.
  const lastDay = weeklyEntries()[weeksAvailable - 1].unlockValue;
  return Math.max(start, Math.floor(now.getTime() / dayMs) * dayMs - lastDay * dayMs);
}

// The season's weekly schedule's weeks (Season3_Challenge_Schedule: the one unlocking by days), Week 1 first: each
// DaysSinceEventStart entry is a week, and the entries given with the schedule (OnScheduleGranted) are Week 1 together.
// Season 3's has one such entry, S3_Week1_QuestBundle. Season 4's (4.0, CL-4039451) has three: QuestBundle_S4_Cumulative
// and QuestBundle_S4_ProgressiveA before QuestBundle_S4_Week_001, so counting entries made 12 weeks of its 10 and put
// Week 1 third (Core-Backend #266). A week is {bundle: its own bundle (the last of Week 1's), bundles, unlockType,
// unlockValue}.
// 12.00 (CL-11556442) has two: Season12_Mission_Schedule and the XP coins' Season12_Schedule_Event_CoinCollect, both Week 1
// with the schedule and Week 2 to 10 at 10 to 73 days. The weeks are the season's (AthenaSeason12's
// ChallengeSchedulesAlwaysShown names the missions'); any other weekly schedule follows them week for week (weekOfEntry).
const mainWeeklySchedule = () => {
  const schedules = athenaChallengeSchedules() ?? {};
  const shown = (athenaSeason()?.challengeSchedulesAlwaysShown ?? []).map((id) => String(id).toLowerCase());
  return shown.map((id) => schedules[id]).find((schedule) => schedule && isWeekly(schedule)) ?? Object.values(schedules).find(isWeekly);
};
function weeklyEntriesOf(schedule) {
  if (!schedule) return [];
  const given = schedule.bundles.filter((entry) => !bySeasonDays(entry) && !manually(entry));
  const byDays = schedule.bundles.filter(bySeasonDays).sort((a, b) => a.unlockValue - b.unlockValue);
  const first = given.length ? [{ ...given[given.length - 1], unlockValue: 0, bundles: given.map((entry) => entry.bundle) }] : [];
  return [...first, ...byDays.map((entry) => ({ ...entry, bundles: [entry.bundle] }))];
}
// The last week a build has finished. The paks of a season's earlier updates hold the later weeks as stand-ins: every quest reads
// "[PH] Placeholder" and counts Athena.Quests.Blank, which nothing sends (FModel), and Epic's next update came before their day.
// They are neither given nor listed. athena.json keeps neither the text nor the tag. 13.30 (CL-13884634): MissionBundle_S13_Week_08 to
// _10, and with them the coins' week 8, weeks 1's and 2's again. 13.00 (CL-13649278): from Week 3 on, with Aquaman's third to fifth (QuestBundle_S13_SandCastle_03 to _05);
// 13.20 (CL-13777676): from Week 6 on. 13.40 (CL-14113327) finishes all ten, and the coins' week 8.
// 14.00 (CL-14211474): from Week 3 on (Week 4 has one real quest), and Wolverine's from the third on (Quest_S14_Wasabi_Q03 to _Q09b).
// 14.10 (CL-14312695) finishes Weeks 3 to 5 and Wolverine's third and fourth; his fifth, of Week 5's days, is a stand-in still (standInBundles).
// 14.20 (CL-14354056) finishes Weeks 6 and 7 and the rest of Wolverine's; its Weeks 8 to 10 are stand-ins.
// 14.30 (CL-14456520) finishes Week 8; two of Week 9's quests and all of Week 10's are stand-ins.
// 14.40 (CL-14550713) finishes both.
// 14.50 (CL-14643651) adds Weeks 11 to 14, XP Xtravaganza, and finishes 11 and 12: three of Week 13's six quests are stand-ins, and Week 14 comes after it.
// 14.60 (CL-14786821) finishes both.
// 15.00 (CL-14835335): Weeks 1 and 2, the rest are stand-ins. 15.10 (CL-14937640 and CL-15014719) finishes Weeks 3 to 6.
// 15.20 (CL-15070882) finishes Week 7 and the Predator's first three quests, of its days; Weeks 8 to 15 are stand-ins (a few of Week 9's quests are real), and so
// are the Predator's other six.
// 15.21 (CL-15083856) finishes Weeks 8 and 9, with their XP coins and Legendary Quests, and the Predator's other six; Weeks 10 to 15 are stand-ins.
// 15.30 (CL-15341163) finishes Weeks 10 and 11 (Valentine's Day); Weeks 12 to 15 are stand-ins (one of Week 13's quests is real).
// 15.50 (CL-15526472) finishes all fifteen.
// 16.00 (CL-15685441) finishes Weeks 1 to 4; Weeks 5 to 15 are one stand-in quest each. 16.10 (CL-15913292) finishes none more: Weeks 5 and 6 have all
// seven Epic and five Legendary quests, each "[PH]" still. 16.20 (CL-15987165) finishes both; Weeks 7 to 15 are "[PH]".
// 16.30 (CL-16163563) finishes Weeks 7 to 10; Weeks 11 to 15 are one stand-in quest each.
// 16.40 (CL-16218553) finishes Weeks 11 and 12, the season's last; Weeks 13 to 15 are stand-ins.
// Chapter 2 Season 1 (Week 1 has two entries, 01a and 01b, so Week 2 is the third): 11.00's and 11.01's Weeks 3 to 8 are one quest each, which
// wants a Token:wip_quest_token that nothing gives. 11.10 and 11.11 (29 October 2019) finish Weeks 3 to 5; their Weeks 7 and 8 want the token
// still. Their Week 6 can't be finished either: eight of its eleven quests have no stat to count (the shotgun's, the pistol's and the hidden
// letter's have one). Nine of the eleven have the name of one of Week 4's objectives (questobj_s11_w04_*), so Week 4's progress, sent by name, moves
// them by mistake. 11.20 (20 November) has the week for real, two days before its day.
// Season 10: 10.30's and 10.31's Week 9 (MissionBundle_S10_09) lists fourteen quests the paks don't have; 10.40 has them, three days before its day.
const lastFinishedWeek = { 8569414: 8, 8723043: 8, 9562734: 3, 9603448: 3, 9728272: 3, 9901083: 6, 10082788: 6,
  13649278: 2, 13777676: 5, 13884634: 7, 14211474: 2, 14312695: 5, 14354056: 7, 14456520: 8, 14550713: 10, 14643651: 12, 14786821: 14, 14835335: 2, 14937640: 6, 15014719: 6, 15070882: 7, 15083856: 9, 15341163: 11, 15526472: 15,
  15685441: 4, 15913292: 4, 15987165: 6, 16163563: 10, 16218553: 12 };
const standInBundles = { 14312695: ["questbundle_s14_wasabi_05"] };
// Season 12's stand-ins do show in the data: every quest of the week counts the stat "blank" (Athena.Quests.Blank). 12.00 (CL-11556442) has
// them from Week 3 on, 12.10 (CL-11883027) from Week 5, 12.21 (CL-12353830) from Week 7, 12.30 (CL-12624643) Weeks 9 and 10; each time the
// next update came before their day. The plan keeps their places: the XP coins' weeks, which are finished, follow the missions' by number.
const isStandInWeek = (bundleId) => {
  if (standInBundles[Number(currentBuild())]?.includes(bundleId)) return true;
  const quests = athenaChallengeBundles()[bundleId]?.quests ?? [];
  return quests.length > 0 && quests.every(({ quest }) => getAthenaQuest(quest)?.objectives.every(({ stat }) => stat === "blank"));
};
const weeklyEntries = () => weeklyEntriesOf(mainWeeklySchedule()).slice(0, lastFinishedWeek[Number(currentBuild())]);
// The week (0 for Week 1) a weekly schedule's bundle is, -1 for none.
// 14.00 (CL-14211474) gives Wolverine's weeks a schedule each, with one bundle by the season's days (Season14_Wasabi_Schedule_02 to _09: 10 to
// 38 days): with no entry of its own for Week 1, a schedule's bundle is the week of the season's schedule that has its days.
// 15.20 (CL-15070882) has schedules that begin in the season's middle: the XP coins' first is Week 7's (Season15_Schedule_Event_CoinCollect, given with
// the schedule, its UnlockValue 45), and the Predator's nine (Season15_Nightmare_Schedule_01 to _09) come on days 44 and 51, a day before Weeks 7
// and 8 (45 and 52). Their first bundle is the first week from its days on, and the rest follow it.
const weekOfEntry = (schedule, bundle) => {
  const entries = weeklyEntriesOf(schedule);
  const index = entries.findIndex((week) => week.bundles.includes(bundle));
  if (index < 0) return index;
  const season = weeklyEntriesOf(mainWeeklySchedule());
  if (schedule.bundles.every(bySeasonDays)) {
    const week = season.findIndex((entry) => bySeasonDays(entry) && entry.unlockValue === entries[index].unlockValue);
    if (week >= 0) return week;
  }
  const firstDay = Math.min(...schedule.bundles.filter((entry) => !manually(entry)).map(({ unlockValue }) => unlockValue ?? 0));
  if (!(firstDay > season[1]?.unlockValue)) return index;
  const first = season.findIndex((entry) => entry.unlockValue >= firstDay);
  return first < 0 ? index : first + index;
};
// A bundle whose own day comes before its week's (15.20's Predator, above) opens on it, on the season's own days.
const openOnItsDay = (schedule, entry, plan, now) => plan.mode === "original" && bySeasonDays(entry) && weekOfEntry(schedule, entry.bundle) < Math.min(plan.weeksAvailable, plan.weeks.length)
  && now.getTime() >= Date.parse(plan.begin) + entry.unlockValue * dayMs;
export const challengeWeekCount = () => weeklyEntries().length;

const dateOnly = (value) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : null);
const whole = (value, low, high, fallback) => (Number.isInteger(value) ? Math.min(high, Math.max(low, value)) : fallback);
// The interval mode's start time of day, "HH:MM" (UTC), 00:00 when not set (Core-Backend #380).
export const timeOnly = (value) => (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null);

// The running season's settings, filled in and held to its weeks.
export function challengeUnlock(settingsValue = settingsProvider(), now = new Date()) {
  const total = challengeWeekCount();
  const saved = settingsValue?.challengeUnlock?.[`season${athenaSeason()?.seasonNumber ?? 1}`];
  const base = saved ?? (settingsValue?.challengesAllUnlocked === true ? { mode: "manual", manualWeeks: total } : {});
  return {
    mode: challengeModes.includes(base.mode) ? base.mode : "original",
    startDate: dateOnly(base.startDate) ?? replayDays(now).epoch.slice(0, 10),
    startTime: timeOnly(base.startTime) ?? "00:00",
    intervalDays: whole(base.intervalDays, 1, 60, 7),
    manualWeeks: whole(base.manualWeeks, 0, total, total),
    weeksAvailable: whole(base.weeksAvailable, 1, Math.max(1, total), total),
    totalWeeks: total
  };
}
export const challengesAllUnlocked = (settingsValue = settingsProvider()) => {
  const settings = challengeUnlock(settingsValue);
  return settings.mode === "manual" && settings.manualWeeks >= settings.totalWeeks && settings.weeksAvailable >= settings.totalWeeks;
};

// Which weeks are unlocked now, when each unlocks (null: no date), and the seasonBegin the client counts down from.
// The client puts a week at seasonBegin plus its UnlockValue (7 days a week), so seasonBegin is set for the next locked
// week to read right: by the original dates and every 7 days that is every week; any other interval gets the next week
// right and the weeks after it read 7 days apart; manual has no dates, its next locked week reads a week from today.
// changes: when seasonBegin next moves, for the calendar's cacheExpire.
// Season 13's weeks count from 14 June 2020, three days before its first (17 June, the replay's day 1): Epic's weeks came on Thursdays,
// Week 5 (32 days) on 16 July (Fortnite Insider), and Week 4 (25) was out on 9 July (Upcomer). On the original dates only the weeks and the seasonBegin the
// client counts down to them from move; the season's own days (replayDays) stay.
// Season 14's the same: AthenaSeason14's SeasonStartCalendarOffsetDays is 3, as AthenaSeason13's, so Week 2 (10 days) comes on Thursday 3 September.
// Season 15's is two: Week 1 comes with its schedule and Week 2 (10 days) on Thursday 10 December, the season's first day being a Wednesday (its
// SeasonStartCalendarOffsetDays says 3; Epic's news page of 12 December 2020 has the second week).
// Season 16's is one: it began on a Tuesday (16 March 2021), and Week 2 (10 days) came on Thursday 25 March.
// Seasons 5 to 12 count from one to three days before their first too. Day numbers of theirs and the days the press has them on: 5's 8 on
// 19 July 2018; 6's 17 on 11 October, and Fortnitemares' 32 on 26 October; 7's 9 on 13 December; 8's 9 on 7 March 2019; 9's 9 on 16 May;
// 10's 9 on 8 August; 11's 3 on 17 October, 52 on 5 December and 87 on 9 January; 12's 10 on 27 February 2020
// (AthenaSeason12's SeasonStartCalendarOffsetDays is 3 too, 14.00's paks). Seasons 3 and 4 count from their first day.
const weekClockLead = { 5: 1, 6: 3, 7: 2, 8: 2, 9: 2, 10: 2, 11: 1, 12: 3, 13: 3, 14: 3, 15: 2, 16: 1 };
function weekClock(now) {
  const { days, epoch } = replayDays(now);
  const lead = weekClockLead[athenaSeason()?.seasonNumber] ?? 0;
  return { days: days + lead, epoch: new Date(Date.parse(epoch) - lead * dayMs).toISOString() };
}
export function weekPlan(now = new Date(), settingsValue = settingsProvider()) {
  const settings = challengeUnlock(settingsValue, now);
  const entries = weeklyEntries();
  const season = replayDays(now);
  const { days, epoch } = weekClock(now);
  const valueOf = (i) => (entries[i] && bySeasonDays(entries[i]) ? entries[i].unlockValue : 0);
  const start = Date.parse(`${settings.startDate}T${settings.startTime}:00Z`);
  const today = Math.floor(now.getTime() / dayMs) * dayMs;
  const weeks = entries.map((entry, i) => {
    const at = i >= settings.weeksAvailable ? null
      : settings.mode === "original" ? (bySeasonDays(entry) ? Date.parse(epoch) + valueOf(i) * dayMs : Date.parse(season.epoch))
        : settings.mode === "interval" ? start + i * settings.intervalDays * dayMs : null;
    const open = i < settings.weeksAvailable && (settings.mode === "manual" ? i < settings.manualWeeks
      : settings.mode === "interval" ? now.getTime() >= at : !bySeasonDays(entry) || days >= entry.unlockValue);
    return { week: i + 1, bundle: entry.bundle, bundles: entry.bundles, unlocked: open, unlocksAt: at === null ? null : new Date(at).toISOString(),
      ...(entry.bundles.every(isStandInWeek) ? { unfinished: true } : {}) };
  });
  const next = weeks.findIndex((week) => !week.unlocked && week.week <= settings.weeksAvailable);
  let begin = epoch;
  if (settings.mode === "interval") {
    const anchor = next >= 0 ? next : Math.max(0, Math.min(settings.weeksAvailable, entries.length) - 1);
    begin = new Date(start + anchor * settings.intervalDays * dayMs - valueOf(anchor) * dayMs).toISOString();
  } else if (settings.mode === "manual") {
    begin = new Date(next >= 0 ? today + 7 * dayMs - valueOf(next) * dayMs : today - valueOf(entries.length - 1) * dayMs).toISOString();
  }
  const changes = next < 0 || settings.mode === "original" ? null
    : settings.mode === "interval" ? new Date(weeks[next].unlocksAt) : new Date(today + dayMs);
  return { ...settings, weeks, begin, changes };
}

// The weeks a draft of the season's settings (the admin panel's form, not saved yet) would have (Core-Backend #380): the
// plan weekPlan makes with the draft over the saved settings, so the panel's table is the backend's own calculation.
export function previewPlan(draft, now = new Date(), settingsValue = settingsProvider()) {
  const key = `season${athenaSeason()?.seasonNumber ?? 1}`;
  return weekPlan(now, { ...settingsValue, challengesAllUnlocked: false, challengeUnlock: { ...settingsValue?.challengeUnlock, [key]: draft } });
}

// 5.0's (CL-4214610, Season 5) weekly challenges are "split into two sections, free and Battle Pass. The first 3
// challenges will be available for free while the last 4 are only available if you own the Battle Pass": each week's
// bundle (QuestBundle_S5_Week_<n>, in Season5_Free_Schedule, which every player gets) marks its last four
// RequiresBattlePass (athena.json requiresBattlePass). A player without the pass gets the first three; buying it gives
// the rest of every week held (topUpBundle, at the purchase's settle and every login).
// 7.10's (CL-4667333) event bundle quests that come DaysFromEventStart (QuestBundle_14DaysOfFortnite's thirteen after its
// first: the extractor's unlockType and unlockValue) are given once their schedule's event has run that many days
// (events/fourteendays.js eventDaysOf), at the first quest login after, and stay given; 7.20's QuestBundle_WinterDeimos (the
// Ice Storm Challenges: two more each day for five days) the same. No other build's data has one.
const dayUnlocked = ({ unlockType, unlockValue }, eventName, now) => unlockType === "DaysFromEventStart"
  && (eventDaysOn(eventName, now) ?? -1) >= unlockValue;
// 10.00's (CL-7704164) Missions (Season10_Mission_Schedule's MissionBundle_S10_*): a quest of the bundle comes once
// UnlockValue of its quests are done (ChallengesCompletedToUnlock: MissionBundle_S10_01A's fourth at one, its fifth at two),
// or once the bundle has levelled up UnlockValue times (BundleLevelup: the prestige quests). bundleItem is the held
// bundle's item (num_quests_completed, level), none for a bundle being given (nothing done, level 0).
const progressUnlocked = ({ unlockType, unlockValue }, bundleItem) => (unlockType === "ChallengesCompletedToUnlock"
  ? (bundleItem?.attributes.num_quests_completed ?? 0) >= unlockValue
  : unlockType === "BundleLevelup" && (bundleItem?.attributes.level ?? 0) >= unlockValue);
const unlocksByProgress = (bundleId) => (athenaChallengeBundles()[bundleId]?.quests ?? [])
  .some(({ unlockType }) => unlockType === "ChallengesCompletedToUnlock" || unlockType === "BundleLevelup");
const givesQuest = (tracker, entry, eventName = null, now = new Date(), bundleItem = null) => (entry.grantWithBundle
  || dayUnlocked(entry, eventName, now) || progressUnlocked(entry, bundleItem))
  && Boolean(getAthenaQuest(entry.quest)) && (!entry.requiresBattlePass || tracker.profile.stats.attributes.book_purchased === true);
// The event a held schedule item's schedule runs with (its eventName), or null.
const scheduleEventOf = (profile, scheduleItemId) => {
  const item = scheduleItemId && profile.items[scheduleItemId];
  return (item && athenaChallengeSchedules()?.[idOf(item.templateId)]?.eventName) ?? null;
};

// 11.00's (CL-9603448, Chapter 2 Season 1) Feats, the Career screen's timeline (UAthenaCareerScreen, ListView_FeatTimeline;
// shown while UFortRuntimeOptions' bShowFeatsOnClient, +0x927, holds, which its constructor 0x7ff6fa325390 sets): every
// player gets Season11_Feat_BundleSchedule (AthenaSeason11's SeasonGrantsToEveryone) and its Season11_Feat_Bundle, 42
// FortFeatItemDefinition quests ("Your Time to Shine": Won a Solo match during Season 1). The bundle's gameplay tags say
// how the MCP keeps them: ChallengeBundle.Token.Store.CompletionTimes and ChallengeBundle.Operation.DeleteQuestsOnCompletion.
// A feat done is kept in the bundle's progress token, ChallengeBundleCompletionToken:ChallengeBundleProgressTracker
// (UFortChallengeBundleProgressToken {bundle_template, completion_bits, completion_times}), at its place in the bundle's
// CareerQuestBitShifts (athena.json careerQuests), and its quest item goes. The timeline (0x7ff6fc0a3210) lists, for each
// bundle the profile holds, every quest whose completion_times entry (0x7ff6f9aaca00: the token whose BundleItemDef is
// the bundle, the quest's index in CareerQuestBitShifts) is above 0, as that many minutes after 1 January 1970.
// 🟡 Core's where the client doesn't say: the feats are given with the bundle whatever their QuestUnlockType (35 are
// Manually, which nothing else grants, and the gameserver's quest manager only advances quests the profile holds), a
// feat recorded in the token isn't given again, completion_bits is a bit per index in int32 words (bit i % 32 of word
// i / 32), completion_times holds an entry for every index, and bundle_template is the bundle's template id.
const careerTokenTemplate = "ChallengeBundleCompletionToken:challengebundleprogresstracker";
const careerToken = (profile, bundleId) => heldOf(profile, "challengebundlecompletiontoken")
  .find(([, item]) => String(item.attributes.bundle_template ?? "").toLowerCase() === `challengebundle:${bundleId}`);
const careerIndex = (bundleId, questId) => (athenaChallengeBundles()?.[bundleId]?.careerQuests ?? []).indexOf(String(questId).toLowerCase());
export function careerQuestDone(profile, bundleId, questId) {
  const index = careerIndex(bundleId, questId);
  const bits = careerToken(profile, bundleId)?.[1].attributes.completion_bits ?? [];
  return index >= 0 && ((bits[index >> 5] ?? 0) & (1 << (index & 31))) !== 0;
}
const givesCareerQuest = (tracker, bundleId, entry) => careerIndex(bundleId, entry.quest) >= 0 && Boolean(getAthenaQuest(entry.quest))
  && !careerQuestDone(tracker.profile, bundleId, entry.quest);

// The token's index is the quest's place in CareerQuestBitShifts as the game loads the bundle, and with Core's server
// assets pak (pakchunkCoreServerAssets-WindowsClient_P.pak, which the client and gameserver both mount and which wins over
// the build's paks) 11.00 CL-9603448 loads its 43-entry Season11_Feat_Bundle, Feat_Season11_HideDumpster at 12. The
// build's own pakchunk10_s2 copy has 42 entries without it, and Core's data read that one until this was found: a token
// it wrote has 42 entries, each feat from Feat_Season11_DestroyHollyHedges on one place early (Feat_Season11_EatFlopper
// at 24, which the timeline showed as 24's Feat_Season11_EatFlooper, "Slurpfish contain..."). Such a token's entries move
// up past the quest that data lacked.
// 11.01 (CL-9728272) has the 42 without it everywhere, its own paks and Core's server assets pak alike, and 11.10 (CL-9901083)
// those 42 with ten more behind them, HideDumpster at 47 (its paks' bundle and the server assets pak's are the same). So an
// account's token changes layout with the build it plays on: its entries move by their quests' names to the build's places,
// and the time of a feat the build lacks is kept beside the profile (coreCareerFeats, Core's, never sent) for when it comes
// back to one that has it. The layout a token is in is told by its length, which each of these builds has its own of.
const careerLayoutBuilds = { season11_feat_bundle: ["9603448", "9728272", "9901083"] };
const careerQuestsOn = (build, bundleId) => inBuild(build, () => athenaChallengeBundles()?.[bundleId]?.careerQuests ?? []);
function settleCareerToken(tracker, bundleId) {
  const { profile } = tracker;
  const token = careerToken(profile, bundleId);
  const careerQuests = athenaChallengeBundles()?.[bundleId]?.careerQuests ?? [];
  if (!token || !careerQuests.length) return;
  const [tokenId, { attributes }] = token;
  const held = attributes.completion_times ?? [];
  if (held.length === careerQuests.length) return;
  const heldQuests = (careerLayoutBuilds[bundleId] ?? []).map((build) => careerQuestsOn(build, bundleId)).find(({ length }) => length === held.length);
  if (!heldQuests) return;
  const kept = { ...profile.coreCareerFeats };
  const entries = new Map(heldQuests.map((quest, index) => [quest, { time: held[index], done: ((attributes.completion_bits?.[index >> 5] ?? 0) & (1 << (index & 31))) !== 0 }]));
  for (const [quest, { time }] of entries) if (time > 0 && !careerQuests.includes(quest)) kept[quest] = time;
  if (Object.keys(kept).length) profile.coreCareerFeats = kept;
  const moved = careerQuests.map((quest) => entries.get(quest) ?? { time: kept[quest] ?? 0, done: (kept[quest] ?? 0) > 0 });
  const bits = Array(Math.ceil(careerQuests.length / 32)).fill(0);
  moved.forEach(({ done }, index) => {
    if (done) bits[index >> 5] = (bits[index >> 5] | (1 << (index & 31))) | 0;
  });
  tracker.setItemAttribute(tokenId, "completion_bits", bits);
  tracker.setItemAttribute(tokenId, "completion_times", moved.map(({ time }) => time));
}
export function settleCareerTokens(session) {
  const tracker = session.profile("athena");
  for (const bundleId of Object.keys(careerLayoutBuilds)) settleCareerToken(tracker, bundleId);
}

// The DefaultRuntimeOptions hotfix's line for the Career screen's feats ([/Script/FortniteGame.FortRuntimeOptions]), for a
// build whose data has a bundle that keeps completion times: bShowFeatsOnClient, which picks the feat timeline over the
// older career layout (0x7ff6fc022830: ListView_FeatTimeline filled and ShowFeats(true, ...) while it holds). 🟡 The
// constructor sets it true; whether 11.00's shipped config turns it off isn't checked, so the hotfix says true.
export const featRuntimeOptions = (changelist) => (inBuild(String(changelist), () => Object.values(athenaChallengeBundles() ?? {})
  .some((bundle) => bundle.storeCompletionTimes)) ? ["bShowFeatsOnClient=true"] : []);

// A quest of a bundle that keeps completion times, done (athena.js completeQuest): the token records it and, for a bundle
// that deletes its quests on completion, the quest item goes and the bundle no longer lists it. The bundle's count is the
// token's. False for any other quest.
export function recordCareerQuest(session, questItemId, now = new Date()) {
  const tracker = session.profile("athena");
  const questItem = tracker.profile.items[questItemId];
  const bundleItemId = questItem?.attributes.challenge_bundle_id;
  const bundleItem = bundleItemId && tracker.profile.items[bundleItemId];
  const bundleId = bundleItem && idOf(bundleItem.templateId);
  const bundle = bundleId && athenaChallengeBundles()?.[bundleId];
  const index = bundle?.storeCompletionTimes ? careerIndex(bundleId, idOf(questItem.templateId)) : -1;
  if (index < 0) return false;
  settleCareerToken(tracker, bundleId);
  const count = bundle.careerQuests.length;
  let token = careerToken(tracker.profile, bundleId);
  if (!token) {
    const tokenId = crypto.randomUUID();
    tracker.addItem(tokenId, {
      templateId: careerTokenTemplate,
      attributes: { bundle_template: `ChallengeBundle:${bundleId}`, completion_bits: Array(Math.ceil(count / 32)).fill(0), completion_times: Array(count).fill(0) },
      quantity: 1
    });
    token = [tokenId, tracker.profile.items[tokenId]];
  }
  const [tokenId, { attributes }] = token;
  const bits = Array.from({ length: Math.ceil(count / 32) }, (_, word) => attributes.completion_bits?.[word] ?? 0);
  // From 14.00 a feat done keeps its quest, which every quest login settles again (athena.js settleFinishedChallenges).
  const doneBefore = bundle.careerQuests.filter((_, at) => (bits[at >> 5] & (1 << (at & 31))) !== 0).length;
  if (!bundle.deleteQuestsOnCompletion && (bits[index >> 5] & (1 << (index & 31))) !== 0 && attributes.completion_times?.[index] > 0
    && bundleItem.attributes.num_quests_completed === doneBefore && bundleItem.attributes.num_progress_quests_completed === doneBefore) return true;
  bits[index >> 5] = (bits[index >> 5] | (1 << (index & 31))) | 0;
  const times = Array.from({ length: count }, (_, at) => attributes.completion_times?.[at] ?? 0);
  if (!(times[index] > 0)) times[index] = Math.floor(now.getTime() / 60_000);
  tracker.setItemAttribute(tokenId, "completion_bits", bits);
  tracker.setItemAttribute(tokenId, "completion_times", times);
  const done = bundle.careerQuests.filter((_, at) => (bits[at >> 5] & (1 << (at & 31))) !== 0).length;
  tracker.setItemAttribute(bundleItemId, "num_quests_completed", done);
  tracker.setItemAttribute(bundleItemId, "num_progress_quests_completed", done);
  if (bundle.deleteQuestsOnCompletion) {
    const listed = (bundleItem.attributes.grantedquestinstanceids ?? []).filter((id) => id !== questItemId);
    tracker.setItemAttribute(bundleItemId, "grantedquestinstanceids", listed);
    tracker.setItemAttribute(bundleItemId, "num_granted_bundle_quests", listed.length);
    tracker.removeItem(questItemId);
  }
  log("Battle Royale", `${session.accountId} completed the feat ${idOf(questItem.templateId)} (${done} of ${count} in ${bundleId})`);
  return true;
}

// One quest item per quest definition (CoreV2 #433). The game keeps a player's quests by their definition: the quest
// manager's GetQuestWithDefinition returns the one quest of a definition, and the progress the gameserver shows the client
// (AFortPlayerController::UpdatedObjectiveStats, 6.20's setter 0x129BDD0) is keyed by the quest's definition and the
// objective's BackendName. The client's InitQuests (6.20 0x12FB140, run by OnRep_UpdatedObjectiveStats 0x15BB820) gives
// that count to every quest item of the definition (0x12FA8D0 reads it through 0x1254230) and announces each item whose
// count moved, one popup after the other. Several bundles in the paks name the same quest, the later weeks' placeholders
// of builds made before those weeks were written (6.20's Week 7 and Week 8 both Quest_BR_Eliminate_Weapon_Shotgun, 6.21's
// Weeks 6 to 8, 4.0's Week 5, 7 and 9 Quest_BR_Use_Jetpack). Given an item each, a player holding both weeks saw "Eliminate
// opponents with a Shotgun" go 1 to 2, leave the screen, and go 1 to 2 again: the other week's item. So a bundle naming a
// quest the player already holds lists that item (grantedquestinstanceids) instead of a second one; the quest keeps the
// bundle it came with (challenge_bundle_id), and every bundle listing it counts it once it is done (countBundleQuest).
const heldQuest = (profile, questId) => heldOf(profile, "quest").find(([, item]) => idOf(item.templateId) === String(questId).toLowerCase());

function grantBundle(session, scheduleItemId, bundleId, athena) {
  const tracker = session.profile("athena");
  const bundle = athenaChallengeBundles()[bundleId];
  if (!bundle) return null;
  const bundleItemId = crypto.randomUUID();
  const questIds = [];
  const eventName = scheduleEventOf(tracker.profile, scheduleItemId);
  for (const entry of bundle.quests) {
    const { quest } = entry;
    if (bundle.storeCompletionTimes ? !givesCareerQuest(tracker, bundleId, entry) : !givesQuest(tracker, entry, eventName)) continue;
    const held = heldQuest(tracker.profile, quest);
    if (held) {
      if (!questIds.includes(held[0])) questIds.push(held[0]);
      continue;
    }
    const questItemId = athena.grantAthenaQuest(tracker, quest);
    if (!questItemId) continue;
    if (entry.startActive === false) tracker.setItemAttribute(questItemId, "quest_state", "Inactive");
    tracker.setItemAttribute(questItemId, "challenge_bundle_id", bundleItemId);
    tracker.setItemAttribute(questItemId, "challenge_linked_quest_given", "");
    tracker.setItemAttribute(questItemId, "challenge_linked_quest_parent", "");
    questIds.push(questItemId);
  }
  tracker.addItem(bundleItemId, {
    templateId: `ChallengeBundle:${bundleId}`,
    attributes: {
      has_unlock_by_completion: false, num_quests_completed: 0, level: 0, grantedquestinstanceids: questIds, item_seen: false,
      max_allowed_bundle_level: 0, num_granted_bundle_quests: questIds.length, max_level_bonus: 0,
      challenge_bundle_schedule_id: scheduleItemId, num_progress_quests_completed: 0, xp: 0, favorite: false
    },
    quantity: 1
  });
  log("Battle Royale", `${session.accountId} got the challenges ${bundleId} (${questIds.length} quests)`);
  return bundleItemId;
}

// A bundle given on an earlier build whose data had fewer of its quests gets the ones the requesting build's data adds
// (🟡 Core's: 3.1, CL-3915963, adds Quest_BR_Damage_Enemy_Buildings to S3_Week9_QuestBundle, which 3.0 gave with five
// quests; a 3.1 player who had week 9 on 3.0 gets the sixth at their next login). Quests the bundle held stay.
function topUpBundle(session, bundleItemId, bundleId, athena) {
  const tracker = session.profile("athena");
  const bundle = athenaChallengeBundles()[bundleId];
  const bundleItem = tracker.profile.items[bundleItemId];
  if (!bundle || !bundleItem) return;
  const questIds = [...(bundleItem.attributes.grantedquestinstanceids ?? [])];
  const heldQuests = new Set(questIds.map((id) => idOf(tracker.profile.items[id]?.templateId)).filter(Boolean));
  const added = [];
  const eventName = scheduleEventOf(tracker.profile, bundleItem.attributes.challenge_bundle_schedule_id);
  for (const entry of bundle.quests) {
    const { quest } = entry;
    if (heldQuests.has(quest)) continue;
    if (bundle.storeCompletionTimes ? !givesCareerQuest(tracker, bundleId, entry) : !givesQuest(tracker, entry, eventName, new Date(), bundleItem)) continue;
    const held = heldQuest(tracker.profile, quest);
    if (held) {
      heldQuests.add(quest);
      if (!questIds.includes(held[0]) && !added.includes(held[0])) added.push(held[0]);
      continue;
    }
    const questItemId = athena.grantAthenaQuest(tracker, quest);
    if (!questItemId) continue;
    if (entry.startActive === false) tracker.setItemAttribute(questItemId, "quest_state", "Inactive");
    tracker.setItemAttribute(questItemId, "challenge_bundle_id", bundleItemId);
    tracker.setItemAttribute(questItemId, "challenge_linked_quest_given", "");
    tracker.setItemAttribute(questItemId, "challenge_linked_quest_parent", "");
    added.push(questItemId);
  }
  if (!added.length) return;
  tracker.setItemAttribute(bundleItemId, "grantedquestinstanceids", [...questIds, ...added]);
  tracker.setItemAttribute(bundleItemId, "num_granted_bundle_quests", questIds.length + added.length);
  log("Battle Royale", `${session.accountId} got ${added.length} more of ${bundleId}'s challenges`);
}

// A profile given a quest twice before (CoreV2 #433: a later week's bundle naming a quest an earlier week's gave) keeps
// one item of it: the one furthest on (Claimed, then Completed, then the most progress, then the oldest), which the
// bundles that listed the others list instead. The gameserver advanced every item of a quest together (UpdateQuests,
// athena.js advanceAthenaObjectives), so the one kept has the progress the others had.
const stateRank = { Claimed: 3, Completed: 2, Active: 1 };
const progressOf = (item) => Object.entries(item.attributes ?? {})
  .reduce((sum, [name, value]) => sum + (name.startsWith("completion_") && Number.isFinite(value) ? value : 0), 0);
function furtherOn([, a], [, b]) {
  return (stateRank[a.attributes?.quest_state] ?? 0) - (stateRank[b.attributes?.quest_state] ?? 0) || progressOf(a) - progressOf(b)
    || String(b.attributes?.creation_time ?? "").localeCompare(String(a.attributes?.creation_time ?? ""));
}

export function mergeDuplicateQuests(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const byQuest = new Map();
  for (const held of heldOf(profile, "quest")) {
    const questId = idOf(held[1].templateId);
    byQuest.set(questId, [...(byQuest.get(questId) ?? []), held]);
  }
  for (const [questId, held] of byQuest) {
    if (held.length < 2) continue;
    const [keep] = [...held].sort((a, b) => furtherOn(b, a))[0];
    const merged = new Set(held.map(([itemId]) => itemId).filter((itemId) => itemId !== keep));
    for (const [bundleItemId, bundleItem] of heldOf(profile, "challengebundle")) {
      const questIds = bundleItem.attributes.grantedquestinstanceids ?? [];
      if (!questIds.some((itemId) => merged.has(itemId))) continue;
      tracker.setItemAttribute(bundleItemId, "grantedquestinstanceids", [...new Set(questIds.map((itemId) => (merged.has(itemId) ? keep : itemId)))]);
    }
    for (const itemId of merged) tracker.removeItem(itemId);
    log("Battle Royale", `${session.accountId} held ${questId} ${held.length} times: one item of it is kept, ${keep}`);
  }
}

// A Manually bundle held without the quest that gives it collected: the schedule gave it before Core knew the type (12.00's
// bring-up, 5d324a8, gave every Deadpool week and every Ghost and Shadow bundle at once). It goes, with its quests no other
// held bundle lists and that aren't done; the quest's reward gives it again (grantRewardBundle). A quest of a match is never held:
// the mark it pays with the bundle is (16.10's Spire quest 10, athena.js giveTransientRewards).
function settleUnearnedBundles(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const schedules = athenaChallengeSchedules() ?? {};
  const isManually = (bundleId) => Object.values(schedules).some((schedule) => schedule.bundles.some((entry) => entry.bundle === bundleId && manually(entry)));
  const gives = ({ rewards = [] }, bundleId) => rewards.some(({ templateId }) => String(templateId).toLowerCase() === `challengebundle:${bundleId}`);
  const earnedInMatch = (bundleId) => athenaTransientQuests().some((quest) => gives(quest, bundleId)
    && quest.rewards.some(({ templateId }) => /^Token:/i.test(templateId) && findItem(profile, templateId)));
  const earned = (bundleId) => earnedInMatch(bundleId) || heldOf(profile, "quest").some(([, item]) => item.attributes.quest_state === "Claimed"
    && gives(getAthenaQuest(idOf(item.templateId)) ?? {}, bundleId));
  for (const [bundleItemId, bundleItem] of heldOf(profile, "challengebundle")) {
    const bundleId = idOf(bundleItem.templateId);
    if (!isManually(bundleId) || earned(bundleId)) continue;
    takeBackBundle(tracker, bundleItemId);
    log("Battle Royale", `${session.accountId} held ${bundleId} without the quest that gives it: taken back`);
  }
}

// A held bundle's quests that no other held bundle lists.
function ownQuests(profile, bundleItemId) {
  const listedElsewhere = new Set(heldOf(profile, "challengebundle").filter(([id]) => id !== bundleItemId)
    .flatMap(([, other]) => other.attributes.grantedquestinstanceids ?? []));
  return (profile.items[bundleItemId].attributes.grantedquestinstanceids ?? []).filter((id) => profile.items[id] && !listedElsewhere.has(id));
}

// Takes a held bundle back, with its own quests that aren't done.
function takeBackBundle(tracker, bundleItemId) {
  const { profile } = tracker;
  for (const questItemId of ownQuests(profile, bundleItemId)) {
    if (!["Completed", "Claimed"].includes(profile.items[questItemId].attributes.quest_state)) tracker.removeItem(questItemId);
  }
  tracker.removeItem(bundleItemId);
  for (const [scheduleItemId, scheduleItem] of heldOf(profile, "challengebundleschedule")) {
    const granted = scheduleItem.attributes.granted_bundles ?? [];
    if (granted.includes(bundleItemId)) tracker.setItemAttribute(scheduleItemId, "granted_bundles", granted.filter((id) => id !== bundleItemId));
  }
}

// The bundles of the weekly schedules' weeks the build hasn't finished (lastFinishedWeek, isStandInWeek), or of the ones it has.
function weekBundles(unfinished) {
  const last = lastFinishedWeek[Number(currentBuild())] ?? Infinity;
  return new Set(Object.values(athenaChallengeSchedules() ?? {}).filter(isWeekly)
    .flatMap((schedule) => weeklyEntriesOf(schedule).flatMap(({ bundles }) => bundles
      .filter((id) => (weekOfEntry(schedule, id) >= last || isStandInWeek(id)) === unfinished))));
}

// A quest only an unfinished week lists. Its placeholder counts to 1, so a later build's progress on it (13.20's 2 of Week 3's 7
// chests, on 13.00) isn't the quest done.
export function inUnfinishedWeek(questId) {
  const lists = (bundles) => [...bundles].some((id) => (athenaChallengeBundles()[id]?.quests ?? []).some(({ quest }) => quest === questId));
  return lists(weekBundles(true)) && !lists(weekBundles(false));
}

// An unfinished week the player already holds goes, unless one of its quests is done or has progress: the season's
// later build has the week for real under the same ids (13.00's Week 3 is 13.20's), on the same profile, and gives it again there.
function settleUnfinishedWeeks(session) {
  const unfinished = weekBundles(true);
  if (!unfinished.size) return;
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const started = ({ attributes }) => attributes.quest_state !== "Active"
    || Object.entries(attributes).some(([key, value]) => key.startsWith("completion_") && value > 0);
  for (const [bundleItemId, bundleItem] of heldOf(profile, "challengebundle")) {
    const bundleId = idOf(bundleItem.templateId);
    if (!unfinished.has(bundleId) || ownQuests(profile, bundleItemId).some((id) => started(profile.items[id]))) continue;
    takeBackBundle(tracker, bundleItemId);
    log("Battle Royale", `${session.accountId} held ${bundleId}, a week this build hasn't finished: taken back`);
  }
}

// Gives the schedules' bundles that have unlocked (the weekly schedule's by the admin's settings, weekPlan; an event's that
// unlock by days by its own, eventPlan), and keeps
// their unlock_epoch on the calendar's seasonBegin. Quests held twice are merged first (mergeDuplicateQuests).
export function settleChallengeSchedules(session, athena, now = new Date()) {
  const tracker = session.profile("athena");
  mergeDuplicateQuests(session);
  settleCareerTokens(session);
  settleUnearnedBundles(session);
  settleUnfinishedWeeks(session);
  settleChoiceQuests(session);
  linkStagedQuests(session, athena);
  const plan = weekPlan(now);
  for (const [scheduleItemId] of heldOf(tracker.profile, "challengebundleschedule")) settleSchedule(session, scheduleItemId, athena, now, plan);
}

// One held schedule's bundles that have unlocked.
function settleSchedule(session, scheduleItemId, athena, now, plan = weekPlan(now)) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[scheduleItemId];
  const scheduleId = idOf(item.templateId);
  const schedule = athenaChallengeSchedules()[scheduleId];
  if (!schedule) return;
  const eventOpen = (bundle) => eventPlan(scheduleId, now).parts.find((part) => part.bundle === bundle)?.unlocked === true;
  if (item.attributes.unlock_epoch !== plan.begin) tracker.setItemAttribute(scheduleItemId, "unlock_epoch", plan.begin);
  const granted = [...(item.attributes.granted_bundles ?? [])];
  for (const entry of schedule.bundles) {
    const open = manually(entry) ? false : isWeekly(schedule) ? plan.weeks[weekOfEntry(schedule, entry.bundle)]?.unlocked === true || openOnItsDay(schedule, entry, plan, now)
      : isEventByDays(schedule) ? eventOpen(entry.bundle) : !bySeasonDays(entry);
    const held = heldBundle(tracker.profile, entry.bundle);
    if (held) topUpBundle(session, held[0], entry.bundle, athena);
    if (!open || held || isStandInWeek(entry.bundle)) continue;
    const bundleItemId = grantBundle(session, scheduleItemId, entry.bundle, athena);
    if (bundleItemId) granted.push(bundleItemId);
  }
  if (granted.length !== (item.attributes.granted_bundles ?? []).length) tracker.setItemAttribute(scheduleItemId, "granted_bundles", granted);
}

// A bundle's quests marked bStartActive false (athena.json startActive: false) are a choice: given Inactive (EFortQuestState
// 0), and the player makes one Active. 12.00 (CL-11556442): MissionBundle_S12_AB_Skulldude, Brutus's Final GHOST Mission
// (quest_AB_skulldude_ego, his Stage2 style) and Final SHADOW Mission (quest_AB_skulldude_alter, Stage3); the client's
// faction screen (USpatialMissionActivation, Button_ActivateMission) asks for one with ToggleQuestActiveState, and
// "Change the final mission" for the other. CID_692 is VariantUnlockType ExclusiveChoice: one of the two styles.
const choiceQuestsOf = (profile, bundleItemId) => {
  const bundleItem = profile.items[bundleItemId];
  const bundle = bundleItem && athenaChallengeBundles()[idOf(bundleItem.templateId)];
  const choices = new Set((bundle?.quests ?? []).filter((entry) => entry.startActive === false).map(({ quest }) => quest));
  return (bundleItem?.attributes.grantedquestinstanceids ?? []).filter((id) => choices.has(idOf(profile.items[id]?.templateId)));
};
const doneStates = ["Completed", "Claimed"];

// The choice's quests a bundle gave Active before Core knew startActive (all of them Active, none done) go back to Inactive.
function settleChoiceQuests(session) {
  const tracker = session.profile("athena");
  for (const [bundleItemId, item] of heldOf(tracker.profile, "challengebundle")) {
    const choices = choiceQuestsOf(tracker.profile, bundleItemId);
    if (choices.length < 2 || !choices.every((id) => tracker.profile.items[id].attributes.quest_state === "Active")) continue;
    for (const id of choices) tracker.setItemAttribute(id, "quest_state", "Inactive");
    log("Battle Royale", `${session.accountId}: ${idOf(item.templateId)}'s ${choices.length} choice quests are Inactive until one is picked`);
  }
}

// 12.00's UFortMcpProfileAthena::ToggleQuestActiveState {questIds} (the 12.00 SDK's FortMcpProfileAthena_ToggleQuestActiveState):
// each quest named, an athena quest item id (or its Quest:<id> template), goes Active if Inactive and Inactive if Active; a
// done one stays. The state is read before any change, so a request naming both quests of a choice swaps them. 🟡 Core's,
// the client's call site wasn't traced: a quest of a choice made Active makes the choice's other Active quests Inactive,
// and none is made Active once another of its choice is done (ExclusiveChoice). Returns the unknown ids.
export function toggleQuestActiveState(session, questIds) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const resolve = (id) => {
    if (Object.hasOwn(profile.items, id) && typeOf(profile.items[id].templateId) === "quest") return id;
    const questId = String(id).includes(":") ? (typeOf(id) === "quest" ? idOf(id) : null) : String(id).toLowerCase();
    return questId ? heldQuest(profile, questId)?.[0] ?? null : null;
  };
  const resolved = questIds.map((id) => [id, resolve(id)]);
  const missing = resolved.filter(([, itemId]) => !itemId).map(([id]) => id);
  if (missing.length) return missing;
  const targets = new Map();
  for (const [, itemId] of resolved) {
    const state = profile.items[itemId].attributes.quest_state;
    if (state === "Active") targets.set(itemId, "Inactive");
    else if (state === "Inactive") targets.set(itemId, "Active");
  }
  for (const [itemId, state] of targets) {
    if (state !== "Active") continue;
    const bundleItemId = profile.items[itemId].attributes.challenge_bundle_id;
    const siblings = choiceQuestsOf(profile, bundleItemId).filter((id) => id !== itemId);
    if (siblings.some((id) => doneStates.includes(profile.items[id].attributes.quest_state))) {
      targets.delete(itemId);
      continue;
    }
    for (const id of siblings) if (profile.items[id].attributes.quest_state === "Active") targets.set(id, "Inactive");
  }
  const now = new Date().toISOString();
  for (const [itemId, state] of targets) {
    if (profile.items[itemId].attributes.quest_state === state) continue;
    tracker.setItemAttribute(itemId, "quest_state", state);
    tracker.setItemAttribute(itemId, "last_state_change_time", now);
    log("Battle Royale", `${session.accountId}: ${idOf(profile.items[itemId].templateId)} is ${state}`);
  }
  return [];
}

// A quest's ChallengeBundle:<id> reward (athena.js claimAthenaQuest, a Manually bundle above): the bundle, once, in the held
// schedule that lists it, which then lists it among its granted_bundles. 🟡 One whose schedule the player doesn't hold (a
// Deadpool week of a pass bought later) waits: the schedule's grant gives it no Manually bundle, so the reward is lost as it
// would be with no schedule item to file it under; the quest that gives it is the schedule's own anyway.
export function grantRewardBundle(session, templateId, athena) {
  const bundleId = idOf(templateId);
  const tracker = session.profile("athena");
  if (!athenaChallengeBundles()[bundleId] || heldBundle(tracker.profile, bundleId)) return null;
  const schedules = athenaChallengeSchedules() ?? {};
  const held = heldOf(tracker.profile, "challengebundleschedule")
    .find(([, item]) => schedules[idOf(item.templateId)]?.bundles.some((entry) => entry.bundle === bundleId));
  if (!held) {
    log("Battle Royale", `${session.accountId} earned ${bundleId}, whose schedule they don't hold`);
    return null;
  }
  const [scheduleItemId, scheduleItem] = held;
  const bundleItemId = grantBundle(session, scheduleItemId, bundleId, athena);
  if (bundleItemId) tracker.setItemAttribute(scheduleItemId, "granted_bundles", [...(scheduleItem.attributes.granted_bundles ?? []), bundleItemId]);
  return bundleItemId;
}

// A season reward ChallengeBundleSchedule:<id> (profiles/seasons.js): the schedule, once, and the bundles it unlocks now.
// Only its own: Season 14's pass gives 39 schedules at once, and settling all that are held after each took the whole
// backend's time for four seconds, in which the player pressed Buy again.
export function grantChallengeSchedule(session, templateId, athena, now = new Date()) {
  const scheduleId = idOf(templateId);
  const tracker = session.profile("athena");
  if (!athenaChallengeSchedules()[scheduleId] || heldSchedule(tracker.profile, scheduleId)) return;
  const scheduleItemId = crypto.randomUUID();
  tracker.addItem(scheduleItemId, {
    templateId: `ChallengeBundleSchedule:${scheduleId}`,
    attributes: { unlock_epoch: now.toISOString(), max_level_bonus: 0, level: 1, item_seen: false, xp: 0, favorite: false, granted_bundles: [] },
    quantity: 1
  });
  log("Battle Royale", `${session.accountId} got the challenge schedule ${scheduleId}`);
  settleSchedule(session, scheduleItemId, athena, now);
}

// A schedule taken back with its bundles and their quests that aren't done (an update's Removals, profiles/athena.js settleMidSeasonUpdates).
// Returns whether one was held.
export function takeBackSchedule(session, templateId) {
  const tracker = session.profile("athena");
  const held = heldSchedule(tracker.profile, idOf(templateId));
  if (!held) return false;
  for (const bundleItemId of [...(held[1].attributes.granted_bundles ?? [])]) if (tracker.profile.items[bundleItemId]) takeBackBundle(tracker, bundleItemId);
  tracker.removeItem(held[0]);
  log("Battle Royale", `${session.accountId}: ${idOf(templateId)} is taken back`);
  return true;
}

// An outfit's own challenges (athena.json's challengeSchedules of category "Styles", tools/extractor): a schedule no
// season's pass gives, whose one bundle comes with it (OnScheduleGranted) and earns the outfit something more.
// - BundleSchedule_Styles_SkullTrooper, 6.02's (CL-4461277): "Skull Trooper Challenges", "Earn additional styles for
//   Skull Trooper". The Fortnite Wiki: "available from October 10th 2018 for anyone who has purchased the Skull Trooper
//   Outfit ... rewarded players with the Ghost Portal Back Bling", and Epic's post of that day: "Patch v6.02 is available
//   now with a return from beyond the grave! The Skull Squad Gear is available now. Complete challenges to earn the
//   Ghost Portal Back Bling." Its bundle, QuestBundle_Styles_SkullTrooper, has five challenges (complete 7 daily
//   challenges, play 50 matches, 14 matches with an elimination, search 10 chests and deal 1,000 damage in a single
//   match) and gives BID_105_GhostPortal when all five are done.
// - BundleSchedule_Styles_Tomatohead (5.30's, in 6.02's data too): "Tomatohead Challenges", the wiki's "available since
//   August 23rd 2018 for anyone who has purchased the Tomatohead Outfit", three challenges for the Crown style
//   (VTID_032_Tomatohead_Crown). Only a build whose data has the schedule gives it: 5.30's to 6.00's overlays were made
//   before the extractor kept these, so there it starts with 6.01, extracted again for #334 (🟡 until those builds are
//   extracted again).
// Nothing in the game's files ties a schedule to its outfit (Epic's servers gave it with the purchase, and to those who
// already owned the outfit), so the outfits are named here. A player whose locker holds the outfit gets its schedule at
// the quest login, once; the challenges tab then lists it. It is no season's (profiles/seasons.js retires only what a
// pass gives), so it stays.
// The styles for "original owners who bought Skull Trooper in 2017", the outfit's Purple Glow and the Ghost Portal's
// purple, are originalOwnerStyles' below; the Green Glow and the blue and green portals are unlocked for everyone, as the
// data has them.
// 🟡 Not sent: GiftBox:GB_SkullTrooperStyleChallenge and GB_TomatoHeadStyleChallenge, the boxes that announced the
// challenges (the first's header, ItemReceivedSkullTrooperStyleChallenge: "HE'S BACK!", "SKULL TROOPER CHALLENGES
// AVAILABLE!", "Complete the Skull Trooper challenges to unlock the Ghost Portal Back Bling!"). Only the asset registry
// names them: no schedule, bundle or reward does, and what Epic's servers listed in one isn't in the client. The reward's
// own box is the one its bundle names, GB_ChallengeComplete (giveBundleRewards), and the schedules go once done
// (settleCompletedSchedules).
// 6.20 (CL-4497486) gives each its own CategoryID, "Styles_SkullTrooper" and "Styles_Tomatohead" (the schedules, bundles
// and quests are 6.10's otherwise).
// 7.40 (CL-5046157) adds three, each the same shape (one bundle given with the schedule, CleanUpOnBundleCompletion):
// - BundleSchedule_Styles_SkullBrite, Skully's (CID_341_Athena_Commando_F_SkullBrite; Epic's post of 14 February 2019: "the
//   Skully Outfit, with challenges for an unlockable style"): play 25 matches, outlast 1,000 opponents, earn 20,000 season
//   XP; all three give the Heart style (VTID_095_SkullBrite_StyleB) and the Skully Satchel's (VTID_118).
// - BundleSchedule_Styles_IceQueen, The Ice Queen's (CID_330, 7.20's outfit): outlast 1,000, 5,000 and 10,000 opponents,
//   each a style of the outfit, its back bling's and (the pickaxe's tokens, VTID_122 to 124, are given by none) the
//   completion banner.
// - BundleSchedule_Styles_CupidDark, the Fallen Love Ranger's (CID_343_Athena_Commando_M_CupidDark, "Love hurts.", sold from
//   15 February 2019 as the Fallen Love Ranger Pack: "the outfit, backbling, and V-Buck Challenges", "earn up to 2,000
//   V-Bucks"): complete 1, 3, 5, 7, 10 and 14 daily challenges for 100 to 500 V-Bucks each, 2,000 in all. 7.30's data
//   already has it (not the outfit).
// 8.30 (CL-5793395) adds BundleSchedule_Styles_RedSuitGuy, "Inferno Challenges", "Additional challenges for Inferno."
// (CID_370_Athena_Commando_M_EvilSuit, new in 8.30's data): complete 1, 3, 5 and 7 daily challenges for 100 to 400
// V-Bucks, 10 for the Crimson Scythe pickaxe (Pickaxe_ID_177_EvilSuit) and 14 for the Burnmark wrap (Wrap_037_EvilSuit2).
// Season 8's builds tag these ChallengeCategory.Style instead of a CategoryID (the extractor writes the tag), which the
// seasons' progressive schedules share, so only the schedules named below are given as an outfit's. 8.00's and 8.20's
// overlays predate the extractor reading the tag and have none of these schedules.
// 8.40 (CL-6005771) adds Season8_Ruin_Schedule, the Ruin Challenges (ChallengeCategory.Style, in AthenaSeason8's
// ChallengeSchedulesAlwaysShown): destroy trees, rocks and cars, damage structures, outlast, complete daily challenges
// (each RequiresBattlePass), 3 for Ruin's Dying Light back bling (BID_242_FurnaceFace) and all 6 for the Dread pickaxe
// (Pickaxe_ID_187_FurnaceFace). 8.40's Quest_BR_S8_Cumulative_Complete_WeeklyChallenges_01, which gives Ruin
// (CID_378_Athena_Commando_M_FurnaceFace) for 55 weekly challenges, gives the schedule beside it (8.30's gave a mystery
// token there), so it comes with Ruin from 8.40 on; given here as an outfit's, Ruin's owners from an earlier build get it
// too, as the Fortnite Wiki has the challenges "for all Battle Pass owners who unlocked Ruin" (🟡 from 28 April 2019 there;
// here from 8.40's first day). 8.40's BundleSchedule_Styles_SpaceBunny is Gemini's (CID_389), an outfit Epic never released
// (the wiki: scrapped and recycled into Astro Assassin), so no one is given it.
// 9.10 (CL-6639283, Update v9.10's Hang Time set) adds BundleSchedule_Styles_Vigilante_Male, Grind's (CID_424_Athena_Commando_M
// _Vigilante: play a Creative game, change 100 tiles' color, collect basketballs; all 3 for his VTID_229 style), and
// BundleSchedule_Styles_Painter, Clutch's (CID_423_Athena_Commando_F_Painter: collect 100 coins and shoes, play a game; all
// 3 for VTID_232), both ChallengeCategory.Style: the notes' "a challenge pack unique to the set".
// 9.20 (CL-6822798) adds BundleSchedule_Styles_NeonLines, Breakpoint's (CID_429_Athena_Commando_F_NeonLines: four
// "complete daily challenges" quests for her styles), ChallengeCategory.Style.
// 10.30 (CL-8569414) adds BundleSchedule_Styles_PeelyMech, "P-1000 Challenges", "Additional challenges for P-1000."
// (CID_534_Athena_Commando_M_PeelyMech; Athena/Items/Quests/RMT: five "complete daily challenges" quests, 100 V-Bucks each),
// ChallengeCategory.Style.
// 10.40 (CL-9380822) adds BundleSchedule_Styles_FrostMysteryMale, Hot Zone's (CID_501_Athena_Commando_M_FrostMystery: play
// Creative games, build and shotgun damage in Creative; all three for VTID_356), and _FrostMysteryFemale, Danger Zone's
// (CID_542_Athena_Commando_F_CarbideFrostMystery: play Creative games, assault rifle damage and healing in Creative; all three
// for VTID_355), the Zone Wars outfits' challenges, both ChallengeCategory.Style, CleanUpOnBundleCompletion.
// 12.10 (CL-11883027) adds BundleSchedule_Styles_AgentFishstick, "Contract Giller Challenges", "Additional challenges for Contract
// Giller." (CID_722_Athena_Commando_M_TeriyakiFishAssassin, new in 12.10's data; Athena/Items/Quests/RMT: four "complete daily
// challenges" quests, 1, 3, 5 and 7 for 100 to 400 V-Bucks), ChallengeCategory.Style, CleanUpOnBundleCompletion.
export const isStylesCategory = (category) => category === "Styles" || category === "ChallengeCategory.Style" || String(category ?? "").startsWith("Styles_");
export const styleSchedules = {
  bundleschedule_styles_tomatohead: "AthenaCharacter:cid_109_athena_commando_m_pizza",
  bundleschedule_styles_skulltrooper: "AthenaCharacter:cid_030_athena_commando_m_halloween",
  bundleschedule_styles_skullbrite: "AthenaCharacter:cid_341_athena_commando_f_skullbrite",
  bundleschedule_styles_icequeen: "AthenaCharacter:cid_330_athena_commando_f_icequeen",
  bundleschedule_styles_cupiddark: "AthenaCharacter:cid_343_athena_commando_m_cupiddark",
  bundleschedule_styles_redsuitguy: "AthenaCharacter:cid_370_athena_commando_m_evilsuit",
  season8_ruin_schedule: "AthenaCharacter:cid_378_athena_commando_m_furnaceface",
  bundleschedule_styles_vigilante_male: "AthenaCharacter:cid_424_athena_commando_m_vigilante",
  bundleschedule_styles_painter: "AthenaCharacter:cid_423_athena_commando_f_painter",
  bundleschedule_styles_neonlines: "AthenaCharacter:cid_429_athena_commando_f_neonlines",
  bundleschedule_styles_peelymech: "AthenaCharacter:cid_534_athena_commando_m_peelymech",
  bundleschedule_styles_frostmysterymale: "AthenaCharacter:cid_501_athena_commando_m_frostmystery",
  bundleschedule_styles_frostmysteryfemale: "AthenaCharacter:cid_542_athena_commando_f_carbidefrostmystery",
  // 11.10's Wrath Challenges, the Cryptic Curse Bundle's (store/itemshop.js shopBundles). The schedule names EventFlag.LTM_Hyena too, but
  // only the outfit's owners get it (ownedStyleSchedule, athena.js settleEventSchedules).
  bundleschedule_styles_phantom: "AthenaCharacter:cid_599_athena_commando_m_phantom",
  bundleschedule_styles_agentfishstick: "AthenaCharacter:cid_722_athena_commando_m_teriyakifishassassin",
  // 15.50's, the Golden Touch Quest Pack's (store/currency.js): 6, 12, 18, 24 and 30 daily quests for 100 to 500 V-Bucks.
  bundleschedule_styles_catburglar: "AthenaCharacter:cid_a_034_athena_commando_f_catburglar",
  // 13.40's, the Derby Dynamo Challenge Pack's (store/currency.js).
  bundleschedule_styles_triplescoop: "AthenaCharacter:cid_833_athena_commando_f_triplescoop"
};
export const ownedStyleSchedule = (scheduleId) => Object.hasOwn(styleSchedules, String(scheduleId).toLowerCase());
export function settleStyleSchedules(session, athena, now = new Date()) {
  const schedules = athenaChallengeSchedules() ?? {};
  const tracker = session.profile("athena");
  for (const [scheduleId, outfit] of Object.entries(styleSchedules)) {
    if (!isStylesCategory(schedules[scheduleId]?.category) || heldSchedule(tracker.profile, scheduleId)) continue;
    // Done and cleaned up (settleCompletedSchedules): they don't start over.
    if (scheduleCleanedUp(tracker.profile, scheduleId)) continue;
    if (findItem(tracker.profile, outfit)) grantChallengeSchedule(session, `ChallengeBundleSchedule:${scheduleId}`, athena, now);
  }
}

// The styles of an outfit's original owners (Core-Backend #335): the Skull Trooper's Purple Glow and the Ghost Portal's
// purple, "for original owners who bought Skull Trooper in 2017".
// What 6.02's (CL-4461277) files say:
// - CosmeticVariantToken:VTID_052_Skull_Trooper_RedFlames, "Purple Glow Skull Trooper", is CID_030_Athena_Commando_M_
//   Halloween's channel ClothingColor, option Mat1 ("PURPLE GLOW", its picture T-Variant-M-Grave-OG-Variant), and
//   VTID_053_Ghost_Portal__RedFlames, "Purple Glow Ghost Portal", is BID_105_GhostPortal's channel Particle, option
//   Particle1 ("PURPLE"). Both options are bStartUnlocked false and bHideIfNotOwned true, with no UnlockRequirements text:
//   by the flag's name, a locker that doesn't own one doesn't list it. (Mat2, "GREEN GLOW", and Particle2, "GREEN", start
//   unlocked.)
// - Nothing read gives either token: none of the 429 Battle Royale quests' rewards (shown, hidden or their rewards table's
//   rows), none of the completion rewards of the bundles the extractor keeps (Season 6's, the outfits', High Stakes' and
//   Season 5's two that outlast it) and no tier of AthenaSeason6 names them. The paks' other 39 bundles are Season 3's to
//   5's weeks, the Birthday's and SocialPlay's by their names, and weren't opened.
// - The Skull Trooper Challenges are one schedule with one bundle of five quests, each given with the bundle, and one
//   completion step (every quest, CompletionCount -1) with one reward, the back bling. There is no second bundle, quest
//   or stage for the purple portal, and none that only some players get: of the 57 bundles, 18 schedules and the quests
//   of Athena/Items/Quests/Styles in the paks, the only ones of the Skull Trooper are these.
// So who got the tokens was Epic's service's, from when the outfit was bought, and the rule here is 🟡 Core's reading of
// what players saw (the reporter's words on #335, and the Fortnite Wiki's "original owners"):
// - the Purple Glow is the outfit's original owners': an account whose Skull Trooper was bought from the item shop of a
//   Season 1 build (1.8 to 1.10: the shop's replay of 30 October to 13 December 2017, the outfit's first release), as
//   profiles/origins.js notes purchases, or one an admin marked;
// - the purple portal is theirs once they have done the Skull Trooper Challenges (the schedule: its bundle's five, which
//   give the back bling); nobody else gets it, and no challenge is added or shown for it, as the files have none.
// Everyone else's stay locked (hidden, as the options say): a Skull Trooper bought in a later season's shop, given by the
// panel or held from before purchases were noted is a later owner's. The admin panel's full locker and styles window
// give them as they give any style.
// 🟡 No gift box announces them: the tokens ask for one (bCreateGiftbox) and name none, and what box Epic's service made
// isn't in the client. The styles are owned on their items, which is what the locker reads.
const skullTrooper = "AthenaCharacter:cid_030_athena_commando_m_halloween";
export const originalOwnerStyles = [
  { token: "CosmeticVariantToken:vtid_052_skull_trooper_redflames", outfit: skullTrooper, season: 1 },
  { token: "CosmeticVariantToken:vtid_053_ghost_portal__redflames", outfit: skullTrooper, season: 1, schedule: "bundleschedule_styles_skulltrooper" }
];
// Whether an outfit has styles for its original owners (the admin panel's mark).
export const hasOriginalOwnerStyles = (templateId) => originalOwnerStyles.some(({ outfit }) => outfit.toLowerCase() === String(templateId).toLowerCase());

// Every challenge of a schedule done: cleaned up since (settleCompletedSchedules), or each of its bundles held with all
// its quests done.
function scheduleDone(profile, scheduleId) {
  if (scheduleCleanedUp(profile, scheduleId)) return true;
  const schedule = (athenaChallengeSchedules() ?? {})[scheduleId];
  if (!schedule?.bundles.length) return false;
  return schedule.bundles.every((entry) => {
    const held = heldBundle(profile, entry.bundle);
    return Boolean(held) && bundleDone({ profile }, held[1]);
  });
}

// The tokens the rule gives this profile, whether or not the requesting build's data has them.
export const originalOwnerTokens = (profile) => originalOwnerStyles
  .filter(({ outfit, season, schedule }) => isOriginalOwner(profile, outfit, season) && (!schedule || scheduleDone(profile, schedule)))
  .map(({ token }) => token);

// Those the locker lacks, given: at the athena profile's setup (a login) and when a bundle's last challenge is done, so
// the back bling comes with its purple.
export function settleOriginalOwnerStyles(session) {
  const { profile } = session.profile("athena");
  for (const tokenId of missingVariantTokens(profile, originalOwnerTokens(profile))) {
    log("Battle Royale", `${session.accountId}: ${tokenId}, an original owner's style`);
    grantVariantToken(session, tokenId);
  }
}

// CleanUpOnBundleCompletion (athena.json's schedules' cleanUpOnBundleCompletion, tools/extractor): a schedule that goes
// once its bundle is completed. The client only writes the flag into the schedule's MCP template (6.02, CL-4461277,
// 0xD8D730: static_cleanup_on_bundle_completion, beside static_bundle_list and static_event_name) and reads it nowhere
// else, so the cleaning up was Epic's service's. In 6.02's files seven schedules have it, each with one bundle given
// with the schedule: the outfits' own (BundleSchedule_Styles_SkullTrooper and _Tomatohead), Season 5's and 6's
// ProgressiveA and B (Drift's and Ragnarok's, Calamity's and Dire's) and High Stakes' Schedule_LTM_Heist; the weekly
// schedules, which the season's end takes, don't.
// 🟡 What the service removed isn't in the client. Core takes the schedule out with its bundles and their quests once
// every quest of every bundle of it is done (a bundle's rewards may come before that: Calamity's harvesting tool at five
// of eight), at the quest login, so the lobby the player comes back to no longer lists challenges that are all done.
// What the challenges gave stays (the locker's items and styles are no quest's). The schedule is noted
// (profile.coreCleanedUpSchedules, Core's, never sent) so the ones given at the quest login, the outfits' and the
// events', aren't given again; a Battle Pass tier gives its schedule once anyway (profiles/seasons.js). Only a build
// whose data has the flag cleans up: overlays made before the extractor kept it (6.00's and earlier) leave theirs.
// The flag is what lets a schedule outlast its season: Season 5's ProgressiveA and B aren't among what AthenaSeason5's
// end takes (profiles/seasons.js keptPast, Core-Backend #334), so in Season 6 a pass owner still has Drift's and
// Ragnarok's until their five stages are done, and then they go this way, on 6.01 and 6.02.
export const scheduleCleanedUp = (profile, scheduleId) => (profile.coreCleanedUpSchedules ?? []).includes(String(scheduleId).toLowerCase());

function bundleDone(tracker, bundleItem) {
  const bundle = athenaChallengeBundles()[idOf(bundleItem.templateId)];
  if (!bundle) return false;
  const questIds = bundleItem.attributes.grantedquestinstanceids ?? [];
  const held = questIds.map((id) => tracker.profile.items[id]).filter(Boolean);
  // Every quest the bundle gives this player is held (none still to come from newer data, topUpBundle, or on a later day of
  // its event: 7.10's DaysFromEventStart) and done.
  const given = new Set(held.map((quest) => idOf(quest.templateId)));
  return bundle.quests.filter((entry) => givesQuest(tracker, entry) || entry.unlockType === "DaysFromEventStart").every(({ quest }) => given.has(quest))
    && held.length > 0 && held.every((quest) => ["Completed", "Claimed"].includes(quest.attributes.quest_state));
}

// CoreV2 #1115: a schedule the season's ChallengeSchedulesAlwaysShown lists stays once done. The challenges tab lists those
// whether or not the profile holds them, and one the profile doesn't hold reads as not yet given: 9.41's (CL-7609292)
// Season9_BunkerMan_Schedule, AthenaSeason9's tier 23 reward, showed "Unlocks at Battle Pass Tier 23" and 0% at tier 58
// once its two Fortbyte challenges (30 and 40 Token:AthenaFortbyte, HasAccumulatedItem) were done and it was cleaned up,
// which a player already holding 40 Fortbytes at tier 23 hit at the next quest login. Every always-shown schedule with
// CleanUpOnBundleCompletion is such an outfit's: 7.00's and 7.10's Season7_ProgressiveA_Schedule, 8.20's to 8.51's
// Season8_Shiny_Schedule and (8.40 on) Season8_Ruin_Schedule, 9.00's to 9.41's Season9_Paid_Schedule (Rox and Sentinel),
// BunkerMan, BountyHunter, BattleSuit, StormTracker, Masako and (9.30 on) Architect, and 10.00's to 10.40's seven
// Season10_*_Schedule. 🟡 The service's own cleanup isn't in the client; Core keeps these, as the tab can show them done.
const alwaysShown = (scheduleId) => (athenaSeason()?.challengeSchedulesAlwaysShown ?? []).some((id) => String(id).toLowerCase() === scheduleId);

// An always-shown schedule cleaned up before #1115 comes back done at the quest login: the schedule, its bundles and their
// quests (and the stages they led to, Sentinel's tier 99 one) Claimed at their counts, nothing paid again (what they gave
// is held), and the note of its cleanup goes.
function restoreShownSchedules(session, athena, now) {
  const schedules = athenaChallengeSchedules() ?? {};
  const tracker = session.profile("athena");
  const { profile } = tracker;
  for (const scheduleId of profile.coreCleanedUpSchedules ?? []) {
    const schedule = schedules[scheduleId];
    if (!schedule?.bundles.length || !alwaysShown(scheduleId) || heldSchedule(profile, scheduleId)) continue;
    const scheduleItemId = crypto.randomUUID();
    const granted = [];
    tracker.addItem(scheduleItemId, {
      templateId: `ChallengeBundleSchedule:${scheduleId}`,
      attributes: { unlock_epoch: now.toISOString(), max_level_bonus: 0, level: 1, item_seen: true, xp: 0, favorite: false, granted_bundles: [] },
      quantity: 1
    });
    for (const { bundle: bundleId } of schedule.bundles) {
      const bundle = athenaChallengeBundles()[bundleId];
      if (!bundle || heldBundle(profile, bundleId)) continue;
      const bundleItemId = crypto.randomUUID();
      const questIds = [];
      const restore = (questId, parentItemId) => {
        const quest = getAthenaQuest(questId);
        if (!quest || heldQuest(profile, questId)) return;
        const questItemId = athena.grantAthenaQuest(tracker, questId);
        if (!questItemId) return;
        for (const objective of quest.objectives) tracker.setItemAttribute(questItemId, `completion_${objective.name}`, objective.count);
        tracker.setItemAttribute(questItemId, "quest_state", "Claimed");
        tracker.setItemAttribute(questItemId, "item_seen", true);
        tracker.setItemAttribute(questItemId, "challenge_bundle_id", bundleItemId);
        tracker.setItemAttribute(questItemId, "challenge_linked_quest_given", "");
        tracker.setItemAttribute(questItemId, "challenge_linked_quest_parent", parentItemId ?? "");
        if (parentItemId) tracker.setItemAttribute(parentItemId, "challenge_linked_quest_given", questItemId);
        questIds.push(questItemId);
        for (const { templateId } of quest.rewards ?? []) if (typeOf(templateId) === "quest") restore(idOf(templateId), questItemId);
      };
      for (const { quest } of bundle.quests) restore(quest, null);
      tracker.addItem(bundleItemId, {
        templateId: `ChallengeBundle:${bundleId}`,
        attributes: {
          has_unlock_by_completion: false, num_quests_completed: questIds.length, level: 0, grantedquestinstanceids: questIds, item_seen: true,
          max_allowed_bundle_level: 0, num_granted_bundle_quests: questIds.length, max_level_bonus: 0,
          challenge_bundle_schedule_id: scheduleItemId, num_progress_quests_completed: questIds.length, xp: 0, favorite: false
        },
        quantity: 1
      });
      granted.push(bundleItemId);
    }
    tracker.setItemAttribute(scheduleItemId, "granted_bundles", granted);
    profile.coreCleanedUpSchedules = profile.coreCleanedUpSchedules.filter((id) => id !== scheduleId);
    log("Battle Royale", `${session.accountId}: ${scheduleId}, cleaned up done, is back done (the challenges tab always shows it, CoreV2 #1115)`);
  }
}

// Season 14's Battle Pass page (UBattlePassRewardPagedTrack, UBattlePassRewardChallenges, new in 14.00) reads a cleaned-up
// bundle's completion from its progress token (CoreV2 #1223). 14.10 (CL-14312695): the track's Wolverine, weekly style and
// foil rewards (AthenaSeason14's AdditionalBookSchedule, each a schedule) read as earned only while the profile holds a
// ChallengeBundleCompletionToken for the bundle and no longer the bundle itself (0x59FF8B0, the token found by 0x2B277B0;
// 14.00's 0x2A83240; 14.20, CL-14354056, the same: 0x5A7DDC0 and 0x2B909C0). Without the token the reward stays locked, and its challenges (0x5A0F460), whose quests are gone too,
// read "???" (HiddenChallengeText). The outfits' Awakening Challenges use the same widget. The page reads the token's
// presence alone; 🟡 completion_bits is every bit of the bundle's CareerQuestBitShifts, its quests each followed by its
// stages in all 141 of 14.10's Season14 bundles, and completion_times stays empty, as no tag of these bundles asks for it.
// Schedules cleaned up before #1223 get theirs at the next quest login.
const firstTokenSeason = 14;
const withStages = (questId) => [questId, ...(getAthenaQuest(questId)?.rewards ?? [])
  .filter(({ templateId }) => typeOf(templateId) === "quest").flatMap(({ templateId }) => withStages(idOf(templateId)))];
function settleCompletionTokens(session) {
  const season = athenaSeason();
  if (!(season?.seasonNumber >= firstTokenSeason)) return;
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const ofPass = new Set((season.bookPaidRewards ?? []).flatMap(({ rewards }) => rewards)
    .filter(({ templateId }) => typeOf(templateId) === "challengebundleschedule").map(({ templateId }) => idOf(templateId)));
  for (const scheduleId of profile.coreCleanedUpSchedules ?? []) {
    if (!ofPass.has(scheduleId) || heldSchedule(profile, scheduleId)) continue;
    for (const { bundle: bundleId } of athenaChallengeSchedules()[scheduleId]?.bundles ?? []) {
      if (careerToken(profile, bundleId) || heldBundle(profile, bundleId)) continue;
      const quests = (athenaChallengeBundles()[bundleId]?.quests ?? []).flatMap(({ quest }) => withStages(quest));
      const bits = Array(Math.ceil(quests.length / 32)).fill(0);
      quests.forEach((_, index) => { bits[index >> 5] |= 1 << (index & 31); });
      tracker.addItem(crypto.randomUUID(), {
        templateId: careerTokenTemplate,
        attributes: { bundle_template: `ChallengeBundle:${bundleId}`, completion_bits: bits, completion_times: [] },
        quantity: 1
      });
    }
  }
}

// The admin panel's Battle Pass reset (battlepass/reset.js): the schedules' challenges start over, so their being done is forgotten.
export function forgetCompletedSchedules(tracker, scheduleIds) {
  const { profile } = tracker;
  for (const scheduleId of scheduleIds) {
    for (const { bundle: bundleId } of athenaChallengeSchedules()?.[scheduleId]?.bundles ?? []) {
      const token = careerToken(profile, bundleId);
      if (token) tracker.removeItem(token[0]);
    }
  }
  if (profile.coreCleanedUpSchedules) profile.coreCleanedUpSchedules = profile.coreCleanedUpSchedules.filter((id) => !scheduleIds.has(id));
}

export function settleCompletedSchedules(session, athena, now = new Date()) {
  const schedules = athenaChallengeSchedules() ?? {};
  const tracker = session.profile("athena");
  const { profile } = tracker;
  restoreShownSchedules(session, athena, now);
  for (const [scheduleItemId, item] of heldOf(profile, "challengebundleschedule")) {
    const scheduleId = idOf(item.templateId);
    const schedule = schedules[scheduleId];
    if (!schedule?.cleanUpOnBundleCompletion || alwaysShown(scheduleId)) continue;
    const bundles = schedule.bundles.map((entry) => heldBundle(profile, entry.bundle));
    if (!bundles.length || !bundles.every((held) => held && bundleDone(tracker, held[1]))) continue;
    let quests = 0;
    for (const [bundleItemId, bundleItem] of bundles) {
      for (const questItemId of bundleItem.attributes.grantedquestinstanceids ?? []) {
        if (!profile.items[questItemId]) continue;
        tracker.removeItem(questItemId);
        quests += 1;
      }
      tracker.removeItem(bundleItemId);
    }
    tracker.removeItem(scheduleItemId);
    profile.coreCleanedUpSchedules = [...new Set([...(profile.coreCleanedUpSchedules ?? []), scheduleId])];
    log("Battle Royale", `${session.accountId} completed ${scheduleId}: the schedule, its ${bundles.length === 1 ? "bundle" : `${bundles.length} bundles`} and ${quests} challenges are cleaned up`);
  }
  settleCompletionTokens(session);
}

// A staged challenge ("Stage 1 of 5", Quest_BR_Land_Chain_03a to _03e): each stage's rewards name the next stage's quest
// (Quest:quest_br_land_chain_03b), which the claim of the stage gives (athena.js claimAthenaQuest). The bundle lists the
// first stage only (QuestInfos) and counts the challenge once, when its last stage is done (countBundle).
const nextStageOf = (questItem) => getAthenaQuest(idOf(questItem?.templateId) ?? "")?.rewards?.find(({ templateId }) => typeOf(templateId) === "quest");

// The next stage of a challenge given with its bundle: the stage's quest item takes the bundle's challenge_bundle_id and
// the bundle lists it (grantedquestinstanceids), as Epic's profile kept a linked quest (challenge_linked_quest_parent on
// the stage, challenge_linked_quest_given on the one before). Without the bundle's id the challenges tab keeps showing the
// stage done and never the next one. A stage held already (given before this link was made) is linked, not given twice.
// Both links are item ids, not template ids (CoreV2 #709): the challenges tab finds a bundle's quests by
// UFortChallengeBundleDefinition's GetQuests (6.21 0xE0CA30), which takes each QuestInfos entry's granted quest and follows
// its challenge_linked_quest_given (UFortQuestItem +0x188) through the quest manager's lookup by item id (0x13084B0, the
// one GrantedQuestInstanceIds go through), and shows the last stage it reaches. A template id there finds nothing, so the
// tab stayed on stage 1, done. GetChallengeChainRewardInfo walks challenge_linked_quest_parent back the same way.
export function grantLinkedQuest(tracker, parentItemId, questId, grantQuest) {
  const parent = tracker.profile.items[parentItemId];
  const held = heldQuest(tracker.profile, questId);
  const itemId = held?.[0] ?? grantQuest(tracker, questId);
  if (!itemId || !parent) return itemId;
  linkStage(tracker, parentItemId, itemId);
  return itemId;
}

function linkStage(tracker, parentItemId, itemId) {
  const parent = tracker.profile.items[parentItemId];
  const stage = tracker.profile.items[itemId];
  const bundleItemId = parent?.attributes.challenge_bundle_id;
  const bundleItem = bundleItemId && tracker.profile.items[bundleItemId];
  if (!stage || !bundleItem) return;
  if (!stage.attributes.challenge_bundle_id) tracker.setItemAttribute(itemId, "challenge_bundle_id", bundleItemId);
  tracker.setItemAttribute(itemId, "challenge_linked_quest_given", stage.attributes.challenge_linked_quest_given ?? "");
  tracker.setItemAttribute(itemId, "challenge_linked_quest_parent", parentItemId);
  tracker.setItemAttribute(parentItemId, "challenge_linked_quest_given", itemId);
  const listed = bundleItem.attributes.grantedquestinstanceids ?? [];
  if (listed.includes(itemId)) return;
  tracker.setItemAttribute(bundleItemId, "grantedquestinstanceids", [...listed, itemId]);
  tracker.setItemAttribute(bundleItemId, "num_granted_bundle_quests", listed.length + 1);
}

// A player who collected a stage before the link was made holds the next stage outside its bundle, or (a claim that
// stopped half way) not at all, or linked by template id (before #709): it is linked, or given and linked, at the quest
// login (settleChallengeSchedules).
function linkStagedQuests(session, athena) {
  const tracker = session.profile("athena");
  for (const [parentItemId, parent] of heldOf(tracker.profile, "quest")) {
    if (!parent.attributes.challenge_bundle_id || parent.attributes.quest_state !== "Claimed") continue;
    const next = nextStageOf(parent);
    const bundleItem = next && tracker.profile.items[parent.attributes.challenge_bundle_id];
    if (!bundleItem) continue;
    const questId = idOf(next.templateId);
    const held = heldQuest(tracker.profile, questId);
    if (!held) {
      grantLinkedQuest(tracker, parentItemId, questId, athena.grantAthenaQuest);
      log("Battle Royale", `${session.accountId}: ${idOf(parent.templateId)} was collected without ${questId}, which is given now`);
    } else if (!(bundleItem.attributes.grantedquestinstanceids ?? []).includes(held[0]) || !held[1].attributes.challenge_bundle_id
      || parent.attributes.challenge_linked_quest_given !== held[0] || held[1].attributes.challenge_linked_quest_parent !== parentItemId) {
      linkStage(tracker, parentItemId, held[0]);
    }
  }
}

// A bundle's quest done (athena.js completeQuest): the bundle counts it, and gives its CompletionRewards the time the
// count reaches its CompletionThreshold. giveReward pays a reward (profiles/seasons.js). From 5.0 (CL-4214610) a bundle's
// rewards come in steps (BundleCompletionRewards, athena.json completionSteps): each step pays the time the count
// reaches its count, and a count of -1 when every quest of the bundle is done. A Season 5 week gives a weekly challenge
// token (Token:AthenaBattlePass_WeeklyChallenge_Token) for each challenge, 5,000 season XP at four, and at all seven the
// weekly bundle token (Token:AthenaBattlePass_WeeklyBundle_Token) the Road Trip challenges count
// (Quest_BR_S5_Cumulative_CollectTokens_01 to _07, one to seven weeks done).
// A quest two bundles list (CoreV2 #433, mergeDuplicateQuests) counts in each, a staged one too: its later stages are the first bundle's
// alone (linkStage), the other lists only its first (6.02's Quest_BR_Interact_Chests_QuestChain_01_A, Weeks 3 and 7). athena (athena.js's season functions) gives
// the quests the new count unlocks (a Mission's ChallengesCompletedToUnlock, progressUnlocked) at once.
export function countBundleQuest(session, questItemId, giveReward, athena = null) {
  const tracker = session.profile("athena");
  const bundleItemId = tracker.profile.items[questItemId]?.attributes.challenge_bundle_id;
  const stages = [];
  for (let id = questItemId; tracker.profile.items[id] && !stages.includes(id);) {
    stages.push(id);
    id = tracker.profile.items[id].attributes.challenge_linked_quest_parent;
  }
  const listing = heldOf(tracker.profile, "challengebundle")
    .filter(([itemId, item]) => itemId !== bundleItemId && (item.attributes.grantedquestinstanceids ?? []).some((id) => stages.includes(id)))
    .map(([itemId]) => itemId);
  return [bundleItemId, ...listing].filter(Boolean).flatMap((itemId) => {
    const given = countBundle(session, itemId, giveReward);
    const item = tracker.profile.items[itemId];
    if (athena && item && unlocksByProgress(idOf(item.templateId))) topUpBundle(session, itemId, idOf(item.templateId), athena);
    return given;
  });
}

// 10.00's (CL-7704164) UFortMcpProfileAthena::ChallengeBundleLevelUp {bundleIdToLevel} (the 10.00 SDK's
// FortMcpProfileAthena_ChallengeBundleLevelUp; the one MCP function 10.00 adds to 9.41's): a Mission's prestige. The
// client offers it while UFortChallengeBundleItem::CanLevelUpBundle (CL-7658179 0x1D38C10, its exec) holds, the
// item's Level (UFortAccountItem +0xB8, the attribute level) below its max_allowed_bundle_level (+0x100), which the
// bundle's BundleCompletionRewards step marked bBundlePrestige raises (countBundle, a Mission's seventh challenge). The
// level up gives the bundle's BundleLevelup quests (topUpBundle). 🟡 Epic's error for a bundle that can't level up isn't
// recorded: Core answers errors.com.epicgames.fortnite.item_not_found for no bundle, invalid_parameter for one at its
// max.
export function levelUpChallengeBundle(session, bundleItemId, athena) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[bundleItemId];
  if (!item || typeOf(item.templateId) !== "challengebundle") return { error: "item_not_found" };
  const level = item.attributes.level ?? 0;
  if (level >= (item.attributes.max_allowed_bundle_level ?? 0)) return { error: "invalid_parameter" };
  tracker.setItemAttribute(bundleItemId, "level", level + 1);
  log("Battle Royale", `${session.accountId} levelled ${idOf(item.templateId)} up to ${level + 1}`);
  topUpBundle(session, bundleItemId, idOf(item.templateId), athena);
  return { level: level + 1 };
}

// A bundle's challenge is done when its last stage is (CoreV2 #709): the challenges tab shows a staged challenge at the
// stage its links reach (linkStage), "Stage 2 of 3" until the last one is done, and the bundle's count (GetAchievedCount,
// 6.21 0xE077A0: num_progress_quests_completed of QuestInfos.Num()) is the bundle's "complete all" too. A stage whose next
// stage isn't given yet (collected later) isn't the end of its challenge; one leading to a quest the data lacks is.
function isChainDone(profile, itemId) {
  const seen = new Set();
  for (let id = itemId; id && !seen.has(id);) {
    seen.add(id);
    const item = profile.items[id];
    if (!["Completed", "Claimed"].includes(item?.attributes.quest_state)) return false;
    const next = nextStageOf(item);
    if (!next || !getAthenaQuest(idOf(next.templateId))) return true;
    const linked = item.attributes.challenge_linked_quest_given;
    id = profile.items[linked] ? linked : heldQuest(profile, idOf(next.templateId))?.[0];
  }
  return false;
}

// The weeks a season's later update finished list quests the build's own paks lack, so not all of a week can be done on it: 6.21's Week 7
// (6 of 7 quests), 6.30's Week 10 (2), 7.20's Week 10 (2), 8.20's Week 7 (5), 8.30's and 8.40's Week 10 (3). A step that asks for
// more than the build has is reached once all it has are done (🟡 Epic's players had the finished build by the week's day), without
// its weekly challenge token, which is one challenge's. On the season's next build, whose week is whole (the rest, or others: none of 6.31's seven is one of 6.30's two), the step then gives that token alone:
// the bundle's early_completion_steps (Core's own attribute) has the counts of the steps given so.
const weeklyChallengeToken = "token:athenabattlepass_weeklychallenge_token";
function reachedSteps(tracker, bundleItemId, bundle, before, done) {
  const total = bundle.quests.length;
  const held = bundle.quests.filter(({ quest }) => getAthenaQuest(quest)).length;
  const early = tracker.profile.items[bundleItemId].attributes.early_completion_steps ?? [];
  const isChallengeToken = ({ templateId }) => String(templateId).toLowerCase() === weeklyChallengeToken;
  const reached = [];
  const givenEarly = [];
  for (const step of bundle.completionSteps) {
    const needed = step.count < 0 ? total : step.count;
    if (before < needed && done >= needed) {
      reached.push(early.includes(step.count) ? { ...step, prestige: false, rewards: step.rewards.filter(isChallengeToken) } : step);
    } else if (needed > held && needed <= total && before < held && done >= held && !early.includes(step.count)) {
      const rewards = step.rewards.filter((reward) => !isChallengeToken(reward));
      if (!rewards.length) continue;
      reached.push({ ...step, rewards });
      givenEarly.push(step.count);
    }
  }
  if (givenEarly.length) tracker.setItemAttribute(bundleItemId, "early_completion_steps", [...early, ...givenEarly]);
  return reached;
}

function countBundle(session, bundleItemId, giveReward) {
  const tracker = session.profile("athena");
  const bundleItem = bundleItemId && tracker.profile.items[bundleItemId];
  if (!bundleItem) return [];
  const bundle = athenaChallengeBundles()[idOf(bundleItem.templateId)];
  const before = bundleItem.attributes.num_quests_completed ?? 0;
  // A count made before #709 took a staged challenge at its first stage; it isn't taken back, so its rewards aren't paid
  // again when the last stage is done.
  const done = Math.max(before, (bundleItem.attributes.grantedquestinstanceids ?? [])
    .filter((id) => !tracker.profile.items[id]?.attributes.challenge_linked_quest_parent && isChainDone(tracker.profile, id)).length);
  if (done === before) return [];
  tracker.setItemAttribute(bundleItemId, "num_quests_completed", done);
  tracker.setItemAttribute(bundleItemId, "num_progress_quests_completed", done);
  const bundleId = idOf(bundleItem.templateId);
  if (bundle?.completionSteps) {
    const reached = reachedSteps(tracker, bundleItemId, bundle, before, done);
    if (reached.length) log("Battle Royale", `${session.accountId} completed ${done} of ${bundleId}'s challenges`);
    // 10.00's bBundlePrestige step (extractor: prestige) lets the bundle level up once more (levelUpChallengeBundle).
    const prestige = reached.filter((step) => step.prestige).length;
    if (prestige) tracker.setItemAttribute(bundleItemId, "max_allowed_bundle_level", (bundleItem.attributes.max_allowed_bundle_level ?? 0) + prestige);
    return giveBundleRewards(session, bundleId, reached.flatMap(({ rewards }) => rewards), giveReward);
  }
  if (!bundle || before >= bundle.completionThreshold || done < bundle.completionThreshold) return [];
  log("Battle Royale", `${session.accountId} completed ${bundle.completionThreshold} of ${bundleId}'s challenges`);
  return giveBundleRewards(session, bundleId, bundle.completionRewards, giveReward);
}

// A bundle's rewards given, the ones that name a gift box (FAthenaRewardItemReference's GiftBoxToUse, athena.json's
// giftBox) shown in it. 6.02's (CL-4461277) files name GB_ChallengeComplete for the Ghost Portal of the Skull Trooper
// Challenges and Tomatohead's Crown, for Calamity's and Dire's rewards and for each Season 6 week's season XP at four
// challenges (the weeks' tokens, hidden rewards, name none); its header, ItemReceivedChallengeCompleteHeader, reads "You
// have received a reward for completing the {Bundle Name} {Number}Challenge" from the bundle the box's param
// HeaderTemplateId names (the bundle definition's ShortName and ShortNameNumber: "Skull Trooper", "Week" and "1"), so
// the box carries its bundle's template id there. Season XP and Battle Stars are no item: the box lists the resource, as
// the promise box does its Battle Stars. A reward that gave nothing new (a cosmetic already owned) isn't listed, and a
// box with nothing to list isn't sent. Only a build whose data names the box sends one: overlays made before the
// extractor kept it (6.00's and earlier) give their bundles' rewards without one, as before.
function giveBundleRewards(session, bundleId, rewards, giveReward) {
  const given = [];
  const boxes = new Map();
  for (const reward of rewards) {
    const loot = giveReward(session, reward);
    given.push(...loot);
    if (!reward.giftBox) continue;
    const shown = loot.length || typeOf(reward.templateId) !== "accountresource" ? loot
      : [{ profileId: "athena", itemId: reward.templateId, templateId: reward.templateId, quantity: reward.quantity }];
    boxes.set(reward.giftBox, [...(boxes.get(reward.giftBox) ?? []), ...shown]);
  }
  for (const [templateId, loot] of boxes) giveGiftBox(session, templateId, loot, { HeaderTemplateId: `ChallengeBundle:${bundleId}` });
  // A reward an original owner's style waits for (the Ghost Portal's purple, Core-Backend #335) comes with that style.
  settleOriginalOwnerStyles(session);
  return given;
}

