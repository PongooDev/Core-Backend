import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { outWithBuild } from "../builds/detect.js";
import { getQuest, questIds } from "../gamedata/quests.js";
import { grant } from "../profiles/progress.js";
import { findQuestItem, isDone, questIdOf } from "../profiles/quests.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { beforeDungeons2020 } from "./dungeons.js";
import { isEventActive, scheduleEventFlags, wargames, wargames2020, wargames2021, wargamesFlag } from "./events.js";
import { removeQuests } from "./quests.js";

export { wargames, wargames2020, wargames2021, wargamesFlag };

// Save the World's Wargames (9.00, CL-6337466, PongooDev/CoreV2#655). Update v9.00: "Revisit your Storm Shield bases and
// test your defenses against some destructive and challenging simulations", "apply one of nine new challenge modifiers
// for some bonus rewards", the Boot Camp quests, a one-time quest per simulation ("Event Tickets and a unique banner")
// and per challenge ("Event Tickets"), repeatable quests, and the Daily Challenge quests ("a Simulation / Challenge
// combination in a specific zone", "a Wargames Daily Challenge slot associated with that zone for a total of 4 per day",
// "Event Tickets and Gold").
//
// A Wargame isn't a world info mission: 9.00's FFortAvailableMissionData has no field for one. The player plays their
// Storm Shield (MissionGen_TheOutpost_PvE_0n) and picks a simulation and a challenge at its computer
// (UI/InGame/Outpost/IronCityContent), so the gameserver has the choice in the match. The backend's part:
// - UFortGlobals' bEnableIronCity (GetIronCityEnabled, 9.00 0xFFFF8008253DB430 reads +0x5D; only Blueprints call it):
//   9.00's shipped DefaultGame.ini sets the simulations and challenges ([/Script/FortniteGame.FortGlobals]
//   +IronCityWargameTagList, which IronCityMission_Parent's IsUnlocked checks each one's MissionTags against) but never
//   bEnableIronCity, so the hotfix turns it on (🟡: Epic's hotfix isn't kept; the shipped list is left as it is);
// - the event's flag, EventFlag.Outpost (QuestMapData's "WARGAMES" callout);
// - the quests, which nothing in 9.00's data grants (Epic's servers handed them out), given at quest login while the
//   event runs;
// - each day's Daily Challenge quests (refreshWargamesDailies);
// - the simulation's rewards for its badges (wargameBadgeRewards), and the packs' contents (cardpacks/contents.js).

// The simulations 9.00's shipped IronCityWargameTagList turns on, by the name their quests use: "Torn Apart"
// (Stat.Mission.IronCity.MidlandHusknado), "Hot Spots" (Eruption), "Denied" (Anomaly) and "Safety Zone" (Generators),
// the notes' "The first four". Pods (Stat.Mission.IronCity.Pods) has quests and a banner in 9.00's paks but isn't in the
// list, so its computer entry stays off and its quests aren't given. All nine challenges are in the list.
// 9.01 (CL-6428087): Update v9.01's "New Wargames simulation: Mist Pods" ("more chances for Event Tickets, a new player
// banner, and more variety to the Daily Quests"). 9.01's shipped DefaultGame.ini still lists 9.00's four, and its Pods
// quests, banner and daily quests are 9.00's, so 🟡 Epic's hotfix turned it on (not kept): the hotfix adds
// Stat.Mission.IronCity.Pods to the list on 9.01, and its quests and dailies are given with the other simulations'.
// 9.10: Update v9.10's "New Wargames simulation: Space Rocks" (meteors on the base; WargamesMissionConfigData_Wargame_Meteor's
// tag is Stat.Mission.IronCity.MStorm) and Content Update v9.10's "Hexed" (cursed heroes cleanse it at statues;
// _Wargame_Tiki's Stat.Mission.IronCity.Tiki), each with a banner (CardPack_Wargames_Banner_Meteor, _Tiki), simulation and
// challenge quests and 12 dailies, all new in CL-6639283's data. Its shipped list has Pods and MStorm (as
// Stat.Mission.Ironcity.*) but not Tiki, so the hotfix adds Tiki there. CL-6573057 (Update v9.10, no paks here) plays on
// that data but came out before Hexed: Tiki's quests and dailies aren't given on it, and 🟡 its shipped list isn't known,
// so its hotfix adds MStorm (and Pods) too. A "+" line adds only a tag the list doesn't already have.
// 9.20 (CL-6822798): Update v9.20's "New Wargames simulation: Invasion" ("A UFO invades the sky above your Storm Shield";
// WargamesMissionConfigData_Wargame_Saucer, Stat.Mission.IronCity.Saucer; CardPack_Wargames_Banner_Saucer), "Available in
// Wargames on June 5 at 8 PM Eastern Time", 9.20's first day on UTC: its quests and 12 dailies are new in 9.20's data, and
// 9.20's shipped list has it (with Pods, MStorm and Tiki). 9.20's paks also hold Update v9.21's Quantum Countdown
// (Wargame_Telebomb, Stat.Mission.IronCity.TeleBomb, not in the shipped list), whose quests and dailies wait for 9.21.
// 9.21 (CL-6922310): Update v9.21's "New Wargames simulation: Quantum Countdown" ("an unstable bomb is teleporting around
// your base"): its quests and dailies are 9.20's data, and 9.21's shipped list is still 9.20's (no TeleBomb), so the
// hotfix adds it there.
// 9.30 (CL-7095426): its shipped list adds TeleBomb, and its data three more simulations, each with a banner, prerequisite
// and simulation quests and 12 dailies: Content Update v9.30's "New Wargames Simulation: Shortcut" (25 June 2019: "Strange
// doors are appearing near the enemy spawners"; WargamesMissionConfigData_Wargame_Tprifts, Stat.Mission.IronCity.TpRifts),
// Content Update v9.30 #2's "New Wargames simulation: Meltdown" (2 July: "your Storm Shield has gone critical and is
// emitting a growing radiation field"; _Wargame_Overload, Stat.Mission.IronCity.AntiShield) and RiotCity
// (Stat.Mission.IronCity.RiotCity), which no 9.30 note names: not given. Shortcut and Meltdown are added by the hotfix for
// all of 9.30 (🟡 a Wargame is on for its build, not its day).
const simulations = ["anomaly", "generators", "lava", "tornado"];
// Each later simulation by its quests' name, its tag and the first build that runs it.
const laterSimulations = [
  { name: "pods", tag: "Stat.Mission.IronCity.Pods", build: 6428087 },
  { name: "meteor", tag: "Stat.Mission.IronCity.MStorm", build: 6573057 },
  { name: "tiki", tag: "Stat.Mission.IronCity.Tiki", build: 6639283 },
  { name: "saucer", tag: "Stat.Mission.IronCity.Saucer", build: 6822798 },
  { name: "telebomb", tag: "Stat.Mission.IronCity.TeleBomb", build: 6922310 },
  { name: "tprifts", tag: "Stat.Mission.IronCity.TpRifts", build: 7095426 },
  { name: "overload", tag: "Stat.Mission.IronCity.AntiShield", build: 7095426 },
  // "Double Trouble" (IronCityInfo_RiotCity's MissionName), Season 12's (below).
  { name: "riotcity", tag: "Stat.Mission.IronCity.RiotCity", build: 11556442 }
];
// 12.00 (CL-11556442): "Major Oswald's drills return" (Epic's Homebase Status Report of 20 February 2020, its text on devtrackers.gg), with
// QuestMap2's Season12WargamesQuestData callout (EventFlag.Outpost). Its quests are Season 9's, paying the season's tickets
// (events/eventtickets.js). Epic's reports to 17 March name two simulations a week, "this week's" quests, reset on Wednesdays at 7 PM ET
// (8 PM from 11 March: 00:00 UTC either way): each one's quests, its place on the computer's list with them, come with its week and
// stay. 🟡 The first week's aren't named: 9.00's first four. 🟡 It runs until the Dungeons, as the season's other events
// (beforeDungeons2020). It is Wargames' second run, so its quests start over once (events/quests.js startEventRuns).
const weeks2020 = { pods: "2020-02-27", meteor: "2020-02-27", tiki: "2020-03-05", saucer: "2020-03-05", telebomb: "2020-03-12", tprifts: "2020-03-12",
  overload: "2020-03-19", riotcity: "2020-03-19" };
scheduleEventFlags(wargames2020, () => beforeDungeons2020());
const outIn2020 = (name) => outWithBuild(currentBuild(), weeks2020[name])
  || withoutSeasonStartRecording(() => seasonMoment(new Date(), null, 12)).getTime() >= Date.parse(weeks2020[name]);
export const mistPodsBuild = 6428087;
export const spaceRocksBuild = 6573057;
export const hexedBuild = 6639283;
export const invasionBuild = 6822798;
// Mild Meadows' (events/ventures.js), so from 15.30 (CL-15341163): "Major Oswald's Wargames drills are back" from 24 January 2021 (Epic's Homebase Status
// Report of 21 January), a simulation more a week by it and those of 3 and 16 February and 2 and 16 March, 7 PM ET (8 PM from 14 March): 00:00 UTC. It is
// their third run. 🟡 The days before the first are 9.00's four again, and 16.00 (CL-15685441) runs it for the whole build, as Mild Meadows.
const weeks2021 = { pods: "2021-02-01", meteor: "2021-02-08", tiki: "2021-02-15", saucer: "2021-02-22", telebomb: "2021-02-28", tprifts: "2021-03-07",
  overload: "2021-03-14", riotcity: "2021-03-21" };
const outIn2021 = (name) => outWithBuild(currentBuild(), weeks2021[name])
  || withoutSeasonStartRecording(() => seasonMoment(new Date(), null, Number(currentBuild()) >= 15685441 ? 16 : 15)).getTime() >= Date.parse(weeks2021[name]);
const isOn = ({ name, build }, changelist) => Number(changelist) >= build && (!isEventActive(wargames2020, changelist) || outIn2020(name))
  && (!isEventActive(wargames2021, changelist) || outIn2021(name));
const laterOn = (changelist = currentBuild()) => laterSimulations.filter((simulation) => isOn(simulation, changelist));
const laterOff = (changelist = currentBuild()) => laterSimulations.filter((simulation) => !isOn(simulation, changelist));
const simulationsOn = () => [...simulations, ...laterOn().map(({ name }) => name)];
const ofSimulation = (questId, name) => new RegExp(`(^|_)${name}(_|$)`).test(questId);
const zones = ["stonewood", "plankerton", "canny", "twine"];

// Quests/Outpost/Wargames: Wargame_Quest_FirstOpen (the computer's first opening, its Claim conversation), the hidden
// visibility quests (Visibility/*: the computer lists a simulation or challenge while its IronCityMission's
// VisibilityQuest is held, GetQuestWithDefinition) and the Boot Camp (BootCamp/*). Their repeatables come from the
// Boot Camp quests' hidden rewards.
const isWargamesQuest = (questId) => questId === "wargame_quest_firstopen" || /^wargames_(visibilityquest|quest)_/.test(questId);
export function wargamesQuests(off = laterOff()) {
  return questIds().filter((questId) => isWargamesQuest(questId) && !questId.endsWith("_repeatable")
    && !off.some(({ name }) => ofSimulation(questId, name)) && !getQuest(questId).deprecated);
}

// Daily/<Zone>/Wargames_DailyQuest_<Sim>_With_<Challenge>_<Zone>: 15 a zone, each with its MissionConfigMetadata
// (Stat.Mission.IronCity, Stat.Mission.IronCity.Challenge, Activities.ConfigData.<Zone>), which the computer reads to
// show the zone's daily (IronCityContent, BP_PlayerController_Outpost WargamesDailyQuests). A later simulation's are left out
// before its build (laterSimulations).
const dailyPattern = /^wargames_dailyquest_([a-z]+)_with_[a-z]+_([a-z]+)$/;
const isWargamesDaily = (questId) => dailyPattern.test(questId);
export function wargamesDailyQuests(zone) {
  return questIds().filter((questId) => {
    const match = dailyPattern.exec(questId);
    return match && simulationsOn().includes(match[1]) && (zone === undefined || match[2] === zone);
  });
}

// The quest line events/quests.js takes out when the event ends: the Boot Camp's and every daily, whatever the week (it is kept per build).
export const wargamesLineQuests = () => [...wargamesQuests(laterSimulations.filter(({ build }) => Number(currentBuild()) < build)), ...questIds().filter(isWargamesDaily)];

export const wargamesEventQuests = () => (isEventActive(wargamesFlag) ? wargamesQuests() : []);

// A zone's daily slot opens with the zone's first Storm Shield Defense (OutpostQuest_T<n>_L1), the storm shield whose
// computer shows that zone's daily (IronCityContent GetOutpostTheaterTag: outpost 0 Stonewood to 3 Twine Peaks); the
// computer's Wargames button itself waits for OutpostQuest_T1_L1. 🟡 Epic's servers chose the dailies: one a zone, drawn
// at random from the zone's, at the first quest login of each UTC day, replacing the day before's.
export function unlockedWargamesZones(profile) {
  return zones.filter((zone, index) => {
    const itemId = findQuestItem(profile, `outpostquest_t${index + 1}_l1`);
    return itemId && isDone(profile.items[itemId]);
  });
}

export function refreshWargamesDailies(session, now = new Date()) {
  if (!isEventActive(wargamesFlag)) return;
  const tracker = session.profile("profile0");
  const day = now.toISOString().slice(0, 10);
  const unlocked = unlockedWargamesZones(tracker.profile);
  const held = Object.values(tracker.profile.items).map(questIdOf).filter((questId) => questId && isWargamesDaily(questId));
  const heldZones = new Set(held.map((questId) => dailyPattern.exec(questId)[2]));
  if ((tracker.profile.coreWargamesDay ?? "") === day && unlocked.every((zone) => heldZones.has(zone))) return;
  if ((tracker.profile.coreWargamesDay ?? "") !== day) {
    removeQuests(tracker, (item) => isWargamesDaily(questIdOf(item) ?? ""));
    heldZones.clear();
  }
  for (const zone of unlocked) {
    if (heldZones.has(zone)) continue;
    const choices = wargamesDailyQuests(zone);
    if (choices.length) grant(session, `Quest:${choices[crypto.randomInt(choices.length)]}`, 1);
  }
  tracker.profile.coreWargamesDay = day;
}

// What the simulation's badges give (EndMatch's earnedBadgeData, profiles/badges.js). WorldItem:IronCityMissionBadge01-25
// ("Wargames Simulation Completed!") is the IronCityDifficultyTable row the simulation ran at (RewardBadgeTag
// MissionReward.Badge.IronCity.Mission.T01-T25), whose MissionRewards is WarGames_Select_Theater1 for T01-T05, 2 for
// T06-T10, 3 for T11-T15 and 4 for T16-T25. That loot tier group is Epic's server data; the client has a "Wargames
// Rewards" pack per zone, CardPack:ZCP_IronCity_T01-T04 ("A crate of Stonewood Wargames rewards!" ... Twine Peaks), so
// a simulation gives its zone's pack, and the challenge badge (WorldItem:IronCityChallengeBadge, "Wargames Challenge
// Completed!", the notes' "bonus rewards") one more of it (🟡 Core's: one pack each).
export const wargameZoneOfBadge = (badge) => {
  const tier = Number(/^worlditem:ironcitymissionbadge(\d\d)$/i.exec(String(badge ?? ""))?.[1]);
  return tier >= 1 && tier <= 25 ? (tier <= 5 ? 1 : tier <= 10 ? 2 : tier <= 15 ? 3 : 4) : 0;
};
export const wargameRewardPack = (zone) => `CardPack:zcp_ironcity_t0${zone}`;

export function wargameBadgeRewards(earnedBadgeData) {
  const badges = Array.isArray(earnedBadgeData) ? earnedBadgeData : [];
  const zone = Math.max(0, ...badges.filter(({ count }) => count > 0).map(({ templateId }) => wargameZoneOfBadge(templateId)));
  if (!zone) return [];
  const challenge = badges.some(({ templateId, count }) => /^worlditem:ironcitychallengebadge$/i.test(String(templateId ?? "")) && count > 0);
  return [{ templateId: wargameRewardPack(zone), quantity: challenge ? 2 : 1 }];
}

// The hotfix's UFortGlobals lines while the event runs on a build that has it: the switch, and the later simulations its
// build runs (from 9.01 Mist Pods, from 9.10 Space Rocks, on Content Update v9.10's build Hexed, from 9.20 Invasion, from 9.21
// Quantum Countdown, from 9.30 Shortcut and Meltdown).
export const wargamesGlobals = (changelist) => (isEventActive(wargamesFlag, changelist)
  ? ["bEnableIronCity=true", ...laterOn(changelist).map(({ tag }) => `+IronCityWargameTagList=${tag}`)] : []);
