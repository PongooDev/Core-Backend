import { perBuild, readGameData } from "./read.js";

const questRewardIds = (rewards) => rewards
  .filter((reward) => reward.templateId.toLowerCase().startsWith("quest:"))
  .map((reward) => reward.templateId.slice("quest:".length).toLowerCase());

// "Loot Llamas", the store tutorial: outpostquest_t1_l1 grants it to 5.0. From 5.10's data (CL-4240749) no quest does, it
// gives nothing, and the founders quests no longer wait for it: Epic retired it without its Deprecated mark. It isn't a
// starting quest then (profiles/lootllamas.js).
export const lootLlamasQuest = "homebaseonboardingafteroutpost";

const data = perBuild((read) => {
  const quests = read("quests", {});
  const granted = new Set(
    Object.values(quests).flatMap((quest) => questRewardIds([
      ...(quest.rewards ?? []),
      ...(quest.hiddenRewards ?? []),
      ...(quest.selectableRewards ?? []).flat()
    ]))
  );
  const starting = Object.entries(quests)
    .filter(([id, quest]) => quest.type === "Onboarding" && !quest.deprecated && !quest.prerequisiteQuest && !granted.has(id) && id !== lootLlamasQuest)
    .map(([id]) => id);
  // The quest line: the quests each quest's claim grants (its Rewards and HiddenRewards that are quests the build has;
  // reward choices are left out, as which one the player took isn't kept), and the quests that grant each one.
  const children = new Map();
  const parents = new Map();
  for (const [id, quest] of Object.entries(quests)) {
    const next = [...new Set(questRewardIds([...(quest.rewards ?? []), ...(quest.hiddenRewards ?? [])]))].filter((child) => quests[child]);
    children.set(id, next);
    for (const child of next) parents.set(child, [...(parents.get(child) ?? []), id]);
  }
  return { quests, starting, children, parents };
});

// How many of a quest's objectives finish it: its ObjectiveCompletionCount (3.0's Land at different named locations, 10 of 18; 5.0's
// HordeQuest_Hidden_0-7, one of their two, a Storm Shield Defense or a Horde progression quest), and never more than it has. 6.00 to
// 6.02's Dance on top of a Clock Tower has one objective and asks for 7, 6.00's and 6.01's doorbells one and 5, 6.20's Fortnitemares
// visits one and 5, 4.4's rings one and 10; a later update corrected each. The game takes a quest whose objectives are all met as
// completed whatever the count says: the quest manager's own-quest update (13.20 0xffff80087eef55a0, "%s updated their own quest
// %s") compares GetNumObjectivesComplete with the number of objectives. 🟡 What Epic's service did with such a count isn't recorded.
export const objectivesNeeded = (quest) => Math.min(quest.objectiveCompletionCount ?? quest.objectives.length, quest.objectives.length);

// The onboarding quests a new account starts with (no quest grants them, none comes first).
export function startingQuests() {
  return data().starting;
}

export function getQuest(id) {
  return data().quests[id.toLowerCase()];
}

export function questIds() {
  return Object.keys(data().quests);
}

// The quests a quest's claim grants, and the quests whose claim grants it, in the requesting build's data.
export const questChildren = (id) => data().children.get(String(id).toLowerCase()) ?? [];
export const questParents = (id) => data().parents.get(String(id).toLowerCase()) ?? [];

// A quest's name as the game shows it (its DisplayName), for the admin panel (Core-Backend #216): gamedata/questnames.json
// (tools/questnames), 3.0's names, else 2.5's, and 13.30's for the main quests newer than those; the same for every build. Some are Epic's own hidden ones ("(Hidden)
// Onboarding"); 1.7.2's Halloween scavenger quests have none.
const questNames = readGameData("questnames", {});
export const questName = (id) => questNames[String(id).toLowerCase()]?.trim() || undefined;
