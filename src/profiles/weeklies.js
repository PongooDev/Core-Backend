import { currentBuild } from "../builds/context.js";
import { weekOf } from "../events/mythicstormking.js";
import { removeQuests } from "../events/quests.js";
import { getObjectiveStat } from "../gamedata/homebase.js";
import { getQuest, questIds } from "../gamedata/quests.js";
import { perBuild } from "../gamedata/read.js";
import { mainZones } from "../world/theaters.js";
import { elderBuild, elderGate } from "../world/twinepeaks.js";
import { grant } from "./progress.js";
import { findQuestItem, isDone, questIdOf } from "./quests.js";

// Save the World's weekly quest (9.00, CL-6337466, the first build with Quests/WeeklyQuest): "(Weekly) Complete Mission Alerts", 10
// Mission Alerts at the player's level. Epic's 9.00 design chat: it comes with the first Daily Login reward after the patch, and its
// difficulty suits the player's campaign progress. Nothing in the data grants it, so the quest login does.
// WeeklyQuest_Tiered_CompleteMissionAlerts_T01 to _T25 differ in their stat's "Zone.Difficulty >=n": T01 to T20 are the difficulties of the
// main theaters' twenty zones (1, 3, 5, 7, 10, 12 ... 40), T21 to T25 those of 108 to 140 power.
// 🟡 Which one Epic's servers chose isn't recorded: the hardest zone the player's storm shields opened, so no higher than T20 (the layout
// has only a few tiles over 100 power, too few for ten alerts a week). 🟡 A week starts Thursday 00:00 UTC, as the Storm King's
// (events/mythicstormking.js), and last week's unfinished one goes; one done but not yet claimed keeps its reward and its place.

// 14.20's second weekly: "Weekly_Elder_MissionAlerts_*" (Quests/WeeklyQuest/Weekly_ElderQuests), ten Mission Alerts in a 160 power zone
// (Zone.Difficulty >= 52; world/twinepeaks.js) for one Supercharger or Core RE-PERK!. The build has five, one a reward, and Epic's issue
// tracker says one is chosen as the week's reward, by weights that aren't recorded: 🟡 Core takes them in turn, the same for everyone.
const elderQuests = ["weaponsupercharge", "herosupercharge", "survivorsupercharge", "trapsupercharge", "gameplayreperk"]
  .map((reward) => `weekly_elder_missionalerts_${reward}`);
const isElder = (questId) => questId.startsWith("weekly_elder_missionalerts_");
export function elderWeeklyQuest(profile, now) {
  if (Number(currentBuild()) < elderBuild) return undefined;
  const defense = findQuestItem(profile, elderGate);
  if (!defense || !isDone(profile.items[defense])) return undefined;
  const quests = elderQuests.filter((questId) => getQuest(questId));
  return quests[weekOf(now) % quests.length];
}

const isWeekly = (questId) => /^weeklyquest_tiered_completemissionalerts_t\d+$/.test(questId);

const tiers = perBuild(() => questIds().filter(isWeekly).map((questId) => {
  const condition = getObjectiveStat(getQuest(questId).objectives?.[0]?.stat)?.condition ?? "";
  return { questId, difficulty: Number(/^Zone\.Difficulty\s*>=\s*(\d+)$/i.exec(condition)?.[1] ?? NaN) };
}).filter(({ difficulty }) => Number.isFinite(difficulty)).sort((a, b) => a.difficulty - b.difficulty));

export function weeklyAlertQuest(profile) {
  const opened = mainZones().filter(({ questId }) => {
    const itemId = findQuestItem(profile, questId);
    return itemId && isDone(profile.items[itemId]);
  });
  const hardest = Math.max(0, ...opened.map(({ difficulty }) => difficulty));
  return tiers().filter(({ difficulty }) => difficulty <= hardest).at(-1)?.questId;
}

export function refreshWeeklyQuest(session, now = new Date()) {
  if (!tiers().length) return;
  giveWeekly(session, now, "coreWeeklyQuestWeek", isWeekly, weeklyAlertQuest);
  giveWeekly(session, now, "coreElderQuestWeek", isElder, elderWeeklyQuest);
}

function giveWeekly(session, now, weekKey, isOfKind, choose) {
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  if (profile[weekKey] === weekOf(now)) return;
  const questId = choose(profile, now);
  if (!questId) return;
  const held = Object.values(profile.items).filter((item) => isOfKind(questIdOf(item) ?? ""));
  if (held.some((item) => item.attributes.quest_state === "Completed")) return;
  removeQuests(tracker, (item) => isOfKind(questIdOf(item) ?? ""));
  grant(session, `Quest:${questId}`, 1);
  profile[weekKey] = weekOf(now);
}
