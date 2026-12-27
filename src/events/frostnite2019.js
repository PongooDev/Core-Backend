import { currentBuild } from "../builds/context.js";
import { getQuest } from "../gamedata/quests.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { frostnite2019, isEventActive, scheduleEventFlags, season11Frostnite } from "./events.js";
import { hollyJollyRansomFrom, onSeason11Replay } from "./hollyjollyransom.js";

export { frostnite2019, season11Frostnite };

// Save the World's Frostnite of 2019 (11.30, CL-10708866, Update v11.30's "Frostnite Returns!": "Survive as long as you can with only
// your basic starting weapons, schematics, and wits ... Be on the lookout for weekly challenges in the coming weeks!"). 11.30's
// QuestMap2 has Season11FrostniteQuestData's "FROSTNITE" callout (EventCalloutQuestFlag EventFlag.Season11.Frostnite, shown once
// OutpostQuest_T1_L3 is done, no pages). The mission, its zone and its difficulties are 7.10's (MissionGen_Endless on
// BP_ZT_Endless_Winter, Theater_Endless_*), so it is played in Frostnite's theater (world/frostnite.js), with its own backpack and
// wave badges as in 2018 (events/frostnite2018.js); the waves are 20 now (the Fortnite Wiki: "Total number of waves reduced from 30
// to 20"), which is the mission's own data. Its quests are Quests/Events/Holdfast2019 (Holdfast is the event's code name): nothing in
// the data grants them, so the quest login does while the flag is served:
// - HoldfastRegular: the season's (Burner Fuel, Furnace Maintenance, Cold Hard Cache, Mist of the North, Survival Basics, Winter
//   Survival, Polar Survival, Cold Traps), the elite ones (Krampus Krazies, United We Stay Warm, Frost Knight) and the repeatable
//   ones (A Taste of the Cold, Ice Picker, Pathfinder), which grant themselves again as a hidden reward;
// - its dailies, DailyPool1 and DailyPool2 (type DailyQuest): the daily quest system rolls them as it rolls every DailyQuest of
//   the build (profiles/dailies.js), while the event runs (🟡 how Epic's servers picked them isn't recorded);
// - the weekly challenges' (frostnite2019Weeks), each from its week.
// The Fortnite Wiki: back on 12 December 2019 with Holly Jolly Ransom (events/hollyjollyransom.js), on the same day here.
// 14.60 (CL-14786821) runs it again (Epic's Homebase Status Report of 18 November 2020: from 20 November, 7 PM ET), its quests paying the campaign's
// event tickets and the same heroes and more; 🟡 for the whole build, as the winter's other events (events/events.js). A finished quest stays finished.
scheduleEventFlags(frostnite2019, () => onSeason11Replay(hollyJollyRansomFrom));

export const frostnite2019Quests = [
  ...["burner", "furnacemaint", "loot", "misty", "survive_15", "survive_30", "survive_45", "trapcraft"].map((name) => `s11_holdfastquest_season_${name}`),
  ...["cramps", "group", "knight"].map((name) => `s11_holdfastquest_seasonelite_${name}`),
  ...["ice", "pathfinder", "taste"].map((name) => `s11_holdfastquest_repeat_${name}`)
];
export const frostnite2019Dailies = [...["burner", "construct", "cramp", "ice"].map((name) => `s11_holdfastquest_d1_${name}`),
  ...["constructor", "ninja", "outlander", "soldier"].map((name) => `s11_holdfastquest_d2_${name}`)];

// The weekly challenges, in the Fortnite Wiki's order (Frostnite Quests: Frosty Turf, Merry Melee, New Wave Holiday, Superheated,
// Special Delivery, Top It Off, Final Frost), each a challenge mission of 11.30's (MissionGen_Endless_Challenge_*: Special
// Delivery's is _Runway) and its quests (the 30-minute one grants its 45-minute one as a hidden reward). Update v11.31: "Overcome
// the Frosty Turf challenge ... Available on December 19th at 1AM ET" (06:00 UTC); Update v11.40 (14 January 2020) announces
// Special Delivery. 🟡 The other weeks follow a week apart from Frosty Turf's day and hour (Special Delivery's lands on 16
// January, after v11.40's notes). As 2018's (events/frostnite2018.js), a build runs a week once Season 11's replay is past its
// day and its data has both the week's mission and its quests, the newest such week at a time: 11.30's and 11.31's data have the
// quests of the first four, so they keep Superheated on from 9 January; 11.40's (CL-11039906) has all seven (Quests/Events/
// Holdfast2019/SpecialDelivery, TopItOff, FinalFrost: Deliver_*, Soup_*, Legend_*). Final Frost's are Legend_15 (on its own),
// Legend_30 (granting Legend_45) and Legend_Elite.
export const frostnite2019Weeks = [
  { week: 1, from: "2019-12-19T06:00:00.000Z", name: "Frosty Turf", generator: "MissionGen_Endless_Challenge_FrostyTurf",
    quests: ["s11_holdfastquest_frosty_30", "s11_holdfastquest_frosty_traps", "s11_holdfastquest_frosty_elite"] },
  { week: 2, from: "2019-12-26T06:00:00.000Z", name: "Merry Melee", generator: "MissionGen_Endless_Challenge_MerryMelee",
    quests: ["s11_holdfastquest_merry_30", "s11_holdfastquest_merry_craft", "s11_holdfastquest_merry_elite"] },
  { week: 3, from: "2020-01-02T06:00:00.000Z", name: "New Wave Holiday", generator: "MissionGen_Endless_Challenge_NewWaveHoliday",
    quests: ["s11_holdfastquest_waves_30", "s11_holdfastquest_waves_target", "s11_holdfastquest_waves_elite"] },
  { week: 4, from: "2020-01-09T06:00:00.000Z", name: "Superheated", generator: "MissionGen_Endless_Challenge_Superheated",
    quests: ["s11_holdfastquest_superhot_30", "s11_holdfastquest_superhot_build", "s11_holdfastquest_superhot_elite"] },
  { week: 5, from: "2020-01-16T06:00:00.000Z", name: "Special Delivery", generator: "MissionGen_Endless_Challenge_Runway",
    quests: ["s11_holdfastquest_deliver_30", "s11_holdfastquest_deliver_bluglo", "s11_holdfastquest_deliver_elite"] },
  { week: 6, from: "2020-01-23T06:00:00.000Z", name: "Top It Off", generator: "MissionGen_Endless_Challenge_TopItOff2",
    quests: ["s11_holdfastquest_soup_30", "s11_holdfastquest_soup_deposit", "s11_holdfastquest_soup_elite"] },
  { week: 7, from: "2020-01-30T06:00:00.000Z", name: "Final Frost", generator: "MissionGen_Endless_Challenge_FinalFrost",
    quests: ["s11_holdfastquest_legend_15", "s11_holdfastquest_legend_30", "s11_holdfastquest_legend_elite"] }
];

// The week the requesting build runs now (null before the first), of those its world data has the mission of
// (hasGenerator: world/frostnite.js passes its data's check).
// 2020's report names one, Frosty Turf from 27 November, 7 PM ET, and 14.60's season ended four days after: 🟡 14.60 has it for the whole build.
const frostyTurfAloneBuild = 14786821;
// 15.00 (CL-14835335): the report of 2 December 2020 has Merry Melee from 4 December and New Wave Holiday from 11 December, 7 PM ET, on Season 15's
// replay; Frosty Turf until then. The report of 15 December (Update v15.10) goes on: Superheated,
// Special Delivery, Top It Off and Final Frost from 18 and 25 December and 1 and 8 January, for 15.10 (CL-14937640 and CL-15014719).
const frostnite2020Build = 14835335;
const frostnite1510Build = 14937640;
const frostnite2020Weeks = [["2020-11-28T00:00:00.000Z", 1], ["2020-12-05T00:00:00.000Z", 2], ["2020-12-12T00:00:00.000Z", 3]];
const frostnite1510Weeks = [...frostnite2020Weeks, ["2020-12-19T00:00:00.000Z", 4], ["2020-12-26T00:00:00.000Z", 5], ["2021-01-02T00:00:00.000Z", 6], ["2021-01-09T00:00:00.000Z", 7]];
function frostnite2020WeekNow(now, hasGenerator) {
  const moment = withoutSeasonStartRecording(() => seasonMoment(now, null, 15)).getTime();
  const weeks = Number(currentBuild()) >= frostnite1510Build ? frostnite1510Weeks : frostnite2020Weeks;
  const [, week] = weeks.findLast(([from]) => moment >= Date.parse(from)) ?? weeks[0];
  return frostnite2019Weeks.find((entry) => entry.week === week && entry.quests.every((questId) => getQuest(questId)) && hasGenerator(entry.generator)) ?? null;
}
export function frostnite2019WeekNow(now = new Date(), hasGenerator = () => true) {
  if (Number(currentBuild()) >= frostnite2020Build) return frostnite2020WeekNow(now, hasGenerator);
  if (Number(currentBuild()) >= frostyTurfAloneBuild) return frostnite2019Weeks.slice(0, 1).find(({ generator, quests }) => quests.every((questId) => getQuest(questId)) && hasGenerator(generator)) ?? null;
  const moment = withoutSeasonStartRecording(() => seasonMoment(now, null, 11)).getTime();
  return [...frostnite2019Weeks].reverse().find(({ from, generator, quests }) => moment >= Date.parse(from) && quests.length
    && quests.every((questId) => getQuest(questId)) && hasGenerator(generator)) ?? null;
}

// Every quest of the event, for its quest line (events/quests.js): what it grants and, once it ends, takes back.
export const frostnite2019LineQuests = [...frostnite2019Quests, ...frostnite2019Dailies, ...frostnite2019Weeks.flatMap(({ quests }) => quests)];

// The requesting build's Frostnite quests, when the event runs there: with the week's challenge quests. A past week's stay until
// the event ends, as 2018's.
export function frostnite2019EventQuests(now = new Date()) {
  if (!isEventActive(season11Frostnite)) return [];
  const week = frostnite2019WeekNow(now);
  return [...frostnite2019Quests, ...(week?.quests ?? [])].filter((questId) => getQuest(questId));
}
