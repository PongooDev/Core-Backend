import { inBuild } from "../builds/context.js";
import { certBuild, servedBuild, versionOf } from "../builds/detect.js";
import { withEventsHeld } from "../events/events.js";
import { getQuest, questChildren, questName, startingQuests } from "../gamedata/quests.js";
import { perBuild } from "../gamedata/read.js";
import { claimQuest, completeQuest, grant, skipTutorial } from "../profiles/progress.js";
import { isDone, questIdOf, tutorialCompleted } from "../profiles/quests.js";
import { theaterGateQuests } from "../world/theaters.js";

// Save the World's main quests for one account (Core-Backend #581): the quest line of the build the account last played,
// in the order the game gives it out, for the panel to give, complete and complete up to.

const arcs = ["Stonewood", "Plankerton", "Canny Valley", "Twine Peaks"];
const arcOfPrefix = { stonewoodquest: 0, plankertonquest: 1, cannyvalleyquest: 2, cannyvalley: 2, twinepeaksquest: 3 };
const ownArc = (questId) => {
  const defense = /^outpostquest_t([1-4])_l\d+$/.exec(questId);
  return defense ? Number(defense[1]) - 1 : arcOfPrefix[questId.split("_")[0]];
};

// The Launch the Rocket quest that opens the next zone (Core-Backend #582). The zone's lock names it, but later builds have
// Plankerton's and Canny Valley's as Optional: the story has PlankertonQuest_ and CannyValleyQuest_LaunchTheRocket ("Time to
// Blast Off": "Complete Blasting Off") beside them, and 5.10's to 6.30's Canny Valley, whose story stops earlier, nothing.
const opensZone = (questId) => theaterGateQuests.includes(questId);

// The quests the player sees as main ones: Task, not Epic's hidden or deprecated ones, nor the two that hand out dailies.
const isMain = (questId) => {
  const { type, hidden, deprecated } = getQuest(questId);
  return (type === "Task" || opensZone(questId)) && !hidden && !deprecated && !/^dailyquest(pack|trigger)$/.test(questId);
};

// The quest line from the starting quests through what each claim grants, nearest first: index is a quest's place in it
// and parent the quest that gives it first. A quest named after no zone (ReactiveQuest_*, HomeBaseQuest_*) belongs to
// the zone of the quest that gives it. Main quests the build's line no longer reaches (6.30 left some of Stonewood's
// behind) aren't in it. A later zone opens while the one before it still goes on, so the list goes zone by zone,
// each ending with the quest that opens the next.
const line = perBuild(() => {
  const found = new Map();
  const pending = startingQuests().map((questId) => ({ questId, parent: null, arc: 0 }));
  for (const { questId, parent, arc } of pending) {
    if (found.has(questId)) continue;
    const place = { index: found.size, parent, arc: ownArc(questId) ?? arc };
    found.set(questId, place);
    for (const child of questChildren(questId)) if (!found.has(child)) pending.push({ questId: child, parent: questId, arc: place.arc });
  }
  const main = [...found.keys()].filter(isMain).sort((a, b) => found.get(a).arc - found.get(b).arc || opensZone(a) - opensZone(b)
    || found.get(a).index - found.get(b).index);
  return { found, main };
});

// The build whose quest line an account's list shows: the one it last played, else Cert's.
export const mainQuestBuild = (account) => (versionOf(servedBuild(account.lastBuild)) ? servedBuild(account.lastBuild) : certBuild);

const heldQuests = (profile) => new Map(Object.entries(profile?.items ?? {})
  .filter(([, item]) => questIdOf(item)).map(([itemId, item]) => [questIdOf(item), { itemId, item }]));

// {build, version, quests: [{questId, name, arc, state, choice}]}: state is null for a quest the account doesn't hold;
// choice says that its reward is one the player picks.
export function mainQuests(account, profile) {
  const build = mainQuestBuild(account);
  return inBuild(build, () => {
    const { found, main } = line();
    const held = heldQuests(profile);
    return {
      build, version: versionOf(build),
      quests: main.map((questId) => ({
        questId, name: questName(questId) ?? null, arc: arcs[found.get(questId).arc],
        state: held.get(questId)?.item.attributes.quest_state ?? null, choice: Boolean(getQuest(questId).selectableRewards?.length)
      }))
    };
  });
}

// The quests a quest's objectives ask to have completed: TwinePeaksQuest_Outpost_L2's is OutpostQuest_T4_L2, the storm shield
// defense itself, which opens the zone.
const askedFor = (questId) => getQuest(questId).objectives
  .filter(({ itemEvent, item }) => itemEvent === "HasCompletedQuest" && /^quest:/i.test(item ?? ""))
  .map(({ item }) => item.slice("quest:".length).toLowerCase()).filter(getQuest);

// Completes and claims a quest as the game does, given first if the account lacks it, after the quests it asks for, also when
// it is done itself and they aren't (#582). One with a reward to pick stays Completed: the player picks it in the game, and
// claiming it here would lose it. Returns whether a state moved.
function finish(session, questId) {
  let moved = false;
  for (const asked of askedFor(questId)) moved = finish(session, asked) || moved;
  return finishOne(session, questId) || moved;
}

function finishOne(session, questId) {
  const { items } = session.profile("profile0").profile;
  const find = () => Object.keys(items).find((itemId) => questIdOf(items[itemId]) === questId);
  const stateNow = () => items[find()]?.attributes.quest_state ?? null;
  const before = stateNow();
  if (before === "Claimed") return false;
  if (!before) grant(session, `Quest:${questId}`, 1);
  const itemId = find();
  if (!itemId) return false;
  if (!isDone(items[itemId])) completeQuest(session, itemId);
  if (stateNow() === "Completed" && !getQuest(questId).selectableRewards?.length) claimQuest(session, itemId);
  return stateNow() !== before;
}

// The quests "complete everything up to here" finishes, in the line's order: every main quest above questId in the list,
// the zones before its own too, and for each of them the quests that lead to it from the start (hidden ones among them)
// and the ones it asks for. The last one's own way there wouldn't do: 13.20's storm shield defenses lead to Twine Peaks past nearly all of Plankerton.
function upTo(questId) {
  const { found, main } = line();
  const wanted = new Set();
  const want = (id) => {
    for (let step = id; found.has(step) && !wanted.has(step); step = found.get(step).parent) {
      wanted.add(step);
      askedFor(step).forEach(want);
    }
  };
  main.slice(0, main.indexOf(questId) + 1).forEach(want);
  return [...wanted].sort((a, b) => found.get(a).index - found.get(b).index);
}

// How long one request works on completeTo, in ms: the whole line takes seconds on the one thread every player shares.
const workMs = 500;

// action: give | complete | completeTo. Returns {changed, left, total}, the main quests it gave or finished, and of all the
// quests completeTo goes through (hidden ones too) those it hasn't come to yet, or {error}. completeTo again goes on with
// them. A request ends only after a quest whose state moved, and the next one passes over it, so left always gets smaller.
// The events are read once for all of it (events.js withEventsHeld, which the panel's requests don't have): every quest
// granted asks which events are over, and 13.20's four quests up to StonewoodQuest_Filler_1_D2 took 80 s of CPU without.
export function changeMainQuest(session, account, questId, action) {
  return withEventsHeld(() => inBuild(mainQuestBuild(account), () => {
    const id = String(questId ?? "").toLowerCase();
    const { main } = line();
    if (!main.includes(id)) return { error: `${questId} isn't one of ${versionOf(mainQuestBuild(account))}'s main quests` };
    if (action === "give") return { changed: grant(session, `Quest:${id}`, 1).length, left: 0, total: 1 };
    if (action === "complete") return { changed: finish(session, id) ? 1 : 0, left: 0, total: 1 };
    if (action !== "completeTo") return { error: `Unknown quest action ${action}` };
    const until = performance.now() + workMs;
    // The main quests start where the tutorial ends.
    if (!tutorialCompleted(session.profile("profile0").profile)) skipTutorial(session);
    const steps = upTo(id);
    const total = steps.length;
    let changed = 0;
    while (steps.length) {
      const step = steps.shift();
      if (!finish(session, step)) continue;
      if (main.includes(step)) changed += 1;
      if (performance.now() >= until) break;
    }
    return { changed, left: steps.length, total };
  }));
}
