import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { grant } from "../profiles/progress.js";
import { findQuestItem, isDone } from "../profiles/quests.js";
import { removeQuests } from "./quests.js";

// The Mythic Storm King (11.20, CL-10297577, Update v11.20), from then on a part of Twine Peaks: no event flag names him.
// - "King Me" (STW_StormKingHard_KingMe, two Mini-Bosses in a 140+ zone) is a hidden reward of Twine Peaks' fifth Storm Shield Defense
//   in 11.20's data, so the quest line gives it (profiles/questline.js), and leads to the first fight (STW_StormKingHard_FirstTakedown);
// - each week then has one of seven tasks in 140+ zones (STW_StormKingHard_Weekly_001 to _007, "(Weekly) Scions of the Storm King"),
//   which pays perk resources and the fight, STW_StormKingHard_Weekly_Showdown;
// - Mission_DUDEBRO's GrantCache gives the fight's winners the Storm King Cache (WorldItem:Cache_StormKing_UR_Pickup), whose Mythic
//   Cache holds one of the five Mythic weapons (cardpacks/contents.js).
// The tile he is on, and the 140 zones, are world/twinepeaks.js's.
// The week's task: 🟡 the seven in turn, the same for everyone, from Thursday 00:00 UTC (Epic's weekly 7 PM ET). Last week's goes with its
// fight, done or not. 11.20's quests name a pool (QuestPool weeklystormkinghardroll_01) whose table was Epic's servers'.
const kingMe = "stw_stormkinghard_kingme";
export const firstTakedown = "stw_stormkinghard_firsttakedown";
export const weeklyShowdown = "stw_stormkinghard_weekly_showdown";
export const stormKingWeeklies = [1, 2, 3, 4, 5, 6, 7].map((n) => `stw_stormkinghard_weekly_00${n}`);
// 1 January 1970 was a Thursday.
export const weekOf = (now) => Math.floor(now.getTime() / 604_800_000);
export const stormKingWeekly = (now = new Date()) => stormKingWeeklies[weekOf(now) % stormKingWeeklies.length];

export function refreshMythicStormKing(session, now = new Date()) {
  if (!getQuest(weeklyShowdown)) return;
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  const started = findQuestItem(profile, kingMe);
  if (!started || !isDone(profile.items[started]) || profile.coreStormKingWeek === weekOf(now)) return;
  const weekly = new Set([...stormKingWeeklies, weeklyShowdown]);
  removeQuests(tracker, ({ templateId }) => weekly.has(String(templateId).split(":")[1]?.toLowerCase()));
  grant(session, `Quest:${stormKingWeekly(now)}`, 1);
  profile.coreStormKingWeek = weekOf(now);
}

// The Battle Breakers crossover (Update v11.20): its arcade cabinets in Save the World's zones (BBPromo_2019, spawned for whoever has
// the hidden BBPromoQuest_2019_Reactive_HiddenSpawner) with Kyle's and Jess's quests, which nothing in the data grants. 11.11 has the
// quests but not Razor, so they come with 11.20. They pay heroes in Battle Breakers ("Log into Battle Breakers to collect this hero!"),
// and Razor (Hero:HID_Ninja_028_Razor_SR) was what playing that game gave in this one. 🟡 Core has no Battle Breakers: she comes once both
// quests are done.
const razor = "Hero:hid_ninja_028_razor_sr_t01";
export const battleBreakersQuests = ["bbpromoquest_2019_reactive_hiddenspawner", "bbpromoquest_2019_reactive_kylecabinet", "bbpromoquest_2019_reactive_jesscabinet"];
export const battleBreakersEventQuests = () => (getItem(razor) ? battleBreakersQuests.filter((questId) => getQuest(questId)) : []);
export function settleBattleBreakers(session) {
  if (!getItem(razor)) return;
  const { profile } = session.profile("profile0");
  const done = battleBreakersQuests.slice(1).every((questId) => {
    const held = findQuestItem(profile, questId);
    return held && isDone(profile.items[held]);
  });
  if (!done || profile.coreRazorGiven) return;
  profile.coreRazorGiven = true;
  grant(session, razor, 1);
}
