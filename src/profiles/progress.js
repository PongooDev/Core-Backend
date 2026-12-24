import { currentBuild } from "../builds/context.js";
import { bookLevel } from "../collectionbook/book.js";
import { dungeonsAutumn2020, isDungeonsDaily } from "../events/dungeons.js";
import { isEventActive } from "../events/events.js";
import { candy } from "../events/fortnitemares.js";
import { isHandedOut, removeQuests } from "../events/quests.js";
import { slottedItems } from "../collectionbook/pages.js";
import { getObjectiveStat } from "../gamedata/homebase.js";
import { getCharacter, getItem } from "../gamedata/items.js";
import { getQuest, objectivesNeeded, startingQuests } from "../gamedata/quests.js";
import { isMtxSwap, swapCurrencyOf } from "./founders.js";
import { consumedInto } from "./friendcodes.js";
import { giveTeamPerks } from "./heroloadouts.js";
import { grantItem } from "./items.js";
import { expandStormShield } from "./outposts.js";
import { grantQuest, isDone, questIdOf } from "./quests.js";
import { changesResearch, updatingCollectors } from "../research/collector.js";
import { stwCosmeticReward } from "./stwpickaxes.js";
import { grantVentureXp, isVentureXp } from "./ventures.js";

const typeOf = (templateId) => templateId.split(":")[0].toLowerCase();
const sameId = (a, b) => a.toLowerCase() === b.toLowerCase();

function setState(tracker, itemId, state) {
  tracker.setItemAttribute(itemId, "quest_state", state);
  tracker.setItemAttribute(itemId, "last_state_change_time", new Date().toISOString());
}

// A quest is met when as many of its objectives are as it needs (objectivesNeeded).
function objectivesMet(item, quest) {
  const met = quest.objectives.filter((objective) => (item.attributes[`completion_${objective.name}`] ?? 0) >= objective.count).length;
  return met >= objectivesNeeded(quest);
}

// The client's rewards screen only offers a claim for quests with a reward it can show; the rest are claimed at once. The V-Bucks
// Voucher is one it can show (founders.js), though it is no item: from 9.40 it is all that some 120 quests pay.
function hasVisibleRewards(quest) {
  const visible = (reward) => typeOf(reward.templateId) !== "quest" && Boolean(getItem(reward.templateId) || isMtxSwap(reward.templateId));
  return (quest.rewards ?? []).some(visible) || (quest.selectableRewards ?? []).some((group) => group.some(visible));
}

function activeQuests(tracker) {
  return Object.entries(tracker.profile.items)
    .filter(([, item]) => item.attributes.quest_state === "Active" && getQuest(questIdOf(item) ?? ""))
    .map(([itemId, item]) => ({ itemId, item, quest: getQuest(questIdOf(item)) }));
}

// Returns how much the objective went up. complete: false leaves a quest whose objectives are now met active.
function setObjective(session, itemId, objective, value, { complete = true } = {}) {
  const tracker = session.profile("profile0");
  const item = tracker.profile.items[itemId];
  if (item?.attributes.quest_state !== "Active") return 0;
  const key = `completion_${objective.name}`;
  const before = item.attributes[key] ?? 0;
  const clamped = Math.max(0, Math.min(value, objective.count));
  if (item.attributes[key] !== clamped) tracker.setItemAttribute(itemId, key, clamped);
  const quest = getQuest(questIdOf(item));
  if (complete && objectivesMet(item, quest)) completeQuest(session, itemId);
  return clamped - before;
}

export function completeQuest(session, itemId) {
  const tracker = session.profile("profile0");
  const item = tracker.profile.items[itemId];
  const questId = questIdOf(item);
  const quest = getQuest(questId);
  if (isDone(item)) return;

  for (const objective of quest.objectives) {
    const key = `completion_${objective.name}`;
    if (item.attributes[key] !== objective.count) tracker.setItemAttribute(itemId, key, objective.count);
  }
  setState(tracker, itemId, "Completed");
  if (quest.expandsStormShield) expandStormShield(session, questId);
  if (!hasVisibleRewards(quest)) claimQuest(session, itemId);

  itemEvent(session, ["HasCompletedQuest", "QuestComplete"], `Quest:${questId}`, 1);
  questCompleteStat(session, questId);
}

// The objectives counted by a stat row of type QuestComplete, whose TemplateId is the quest (first in 11.20, "Complete 3 Daily
// Dungeon quests": events/dungeons.js).
function questCompleteStat(session, questId) {
  const tracker = session.profile("profile0");
  for (const { itemId, item, quest } of activeQuests(tracker)) {
    for (const objective of quest.objectives) {
      const stat = objective.stat && getObjectiveStat(objective.stat);
      if (stat?.type !== "QuestComplete" || !stat.templateId) continue;
      // Any daily quest ("Quest", condition "Item HasTag Quest.Daily": 13.20's Metal Team Leader Challenges).
      if (/^quest$/i.test(stat.templateId) && stat.condition === "Item HasTag Quest.Daily") {
        if (getQuest(questId)?.type === "DailyQuest") setObjective(session, itemId, objective, (item.attributes[`completion_${objective.name}`] ?? 0) + 1);
        continue;
      }
      const wanted = stat.templateId.split(":")[1]?.toLowerCase();
      if (wanted !== questId && !(isDungeonsDaily(wanted) && isDungeonsDaily(questId))) continue;
      setObjective(session, itemId, objective, (item.attributes[`completion_${objective.name}`] ?? 0) + 1);
    }
  }
}

// A quest to do again and again: a TransientQuest (EFortQuestType) with itself among its hidden rewards, from 1.7.2 to 14.00, all the
// *_Repeatable ones among them. None has an ExpirationDuration: the claim itself brings it back. An account holds a quest once
// (profiles/quests.js grantQuest), so its claimed item leaves the quest log for the new one. 🟡 Only while the build gives the quest
// (isHandedOut): once its event is over, the claimed one stays.
const repeatsItself = (questId) => {
  const quest = getQuest(questId);
  return quest?.type === "TransientQuest" && (quest.hiddenRewards ?? []).some(({ templateId }) => sameId(templateId, `Quest:${questId}`))
    && isHandedOut(questId);
};

// Those an account claimed before Core gave them again start over at the quest login.
export function restartRepeatingQuests(session) {
  const tracker = session.profile("profile0");
  const claimed = Object.values(tracker.profile.items).filter((item) => item.attributes?.quest_state === "Claimed" && repeatsItself(questIdOf(item) ?? ""));
  for (const item of claimed) {
    removeQuests(tracker, (held) => held === item);
    grant(session, item.templateId, 1);
  }
}

// Grants rewards, the chosen reward group and hidden rewards. Returns what the rewards screen shows.
export function claimQuest(session, itemId, selectedIndex = -1) {
  const tracker = session.profile("profile0");
  const item = tracker.profile.items[itemId];
  const quest = getQuest(questIdOf(item));
  setState(tracker, itemId, "Claimed");

  const shown = [];
  const options = { packSource: "Quest" };
  for (const reward of [...(quest.rewards ?? []), ...(quest.selectableRewards?.[selectedIndex] ?? [])]) {
    shown.push(...grant(session, reward.templateId, reward.quantity, options).filter((entry) => typeOf(entry.templateId) !== "quest"));
  }
  if (repeatsItself(questIdOf(item))) removeQuests(tracker, (held) => held.templateId === item.templateId && held.attributes.quest_state === "Claimed");
  for (const reward of quest.hiddenRewards ?? []) grant(session, reward.templateId, reward.quantity, options);
  return shown;
}

// Every grant goes through here so quests that wait on acquiring an item, or a newly granted quest that is
// already satisfied, move on in the same command.
// From 12.00 (CL-11556442) Save the World's event quests pay AccountResource:Campaign_Event_Currency, which no item definition
// is: Epic's service paid the season's event tickets for it. 12.30's (CL-12624643) Dungeons pay it, and the Pirate Llama
// they lead to costs 500 Adventure Tickets (the Fortnite Wiki's v12.30), so on 12.30 it is Adventure Tickets
// (AccountResource:EventCurrency_Adventure). 12.00 to 12.21 pay Lunar Tickets, which both llamas of those builds cost (store/catalog.js).
const campaignEventCurrency = "accountresource:campaign_event_currency";
const adventureTickets = "AccountResource:eventcurrency_adventure";
const lunarTickets = "AccountResource:eventcurrency_lunar";
const lunarTicketsBuild = 11556442;
const adventureTicketsBuild = 12493283; // 12.30's earlier CL (Core-Launcher #32), on CL-12624643's data
// From 13.20 (CL-13777676) it is Hit the Road Tickets: Hit the Road's own quests pay it there, and the Rad Llama of Epic's report of
// 30 June 2020 costs 500 of them (events/hittheroad.js). 🟡 Yarrr's Return pays the same before Hit the Road opens. On 14.00 it is Candy
// from the Dungeons' day (events/dungeons.js): Epic's report of 3 September 2020 has them pay it.
const roadTicketsBuild = 13777676;
const roadTickets = "AccountResource:eventcurrency_roadtrip";
const seasonTickets = () => (isEventActive(dungeonsAutumn2020) && getItem(candy) ? candy : Number(currentBuild()) >= roadTicketsBuild && getItem(roadTickets) ? roadTickets
  : Number(currentBuild()) >= adventureTicketsBuild && getItem(adventureTickets) ? adventureTickets
    : Number(currentBuild()) >= lunarTicketsBuild && getItem(lunarTickets) ? lunarTickets : null);
const eventCurrencyOf = (templateId) => (String(templateId).toLowerCase() === campaignEventCurrency ? seasonTickets() : null);

export function grant(session, templateId, quantity, options = {}) {
  // An automatically consumed item turns into what it gives as it is granted (profiles/friendcodes.js).
  templateId = consumedInto(templateId) ?? eventCurrencyOf(templateId) ?? swapCurrencyOf(session, templateId, quantity) ?? templateId;
  // 13.30's Venture XP pays the venture levels it reaches (profiles/ventures.js).
  if (isVentureXp(templateId)) return grantVentureXp(session, quantity, options, grant);
  // From 10.20 a Battle Royale cosmetic reward goes to the athena profile (profiles/stwpickaxes.js).
  const cosmetic = stwCosmeticReward(session, templateId);
  if (cosmetic) return cosmetic;
  // A node or buff that changes the research collector's rate banks what it gathered first (research/collector.js).
  const granted = changesResearch(templateId)
    ? updatingCollectors(session, () => grantItem(session, templateId, quantity, options))
    : grantItem(session, templateId, quantity, options);
  // A grant of single items (survivors, heroes, schematics...) has one entry per item. Once no active quest's Acquire
  // objective for the template can still move, the rest of its entries would change nothing, so they skip the scan of
  // every quest (which made a big grant take time in the square of its size: 10,000 survivors took 21 s, #34).
  let acquiring = null;
  for (const entry of granted) {
    if (entry.profileId !== "profile0") continue;
    if (typeOf(entry.templateId) === "quest") refreshQuest(session, entry.itemId);
    else if (acquiring === null || !sameId(acquiring.templateId, entry.templateId) || acquiring.wanted) {
      itemEvent(session, ["Acquire", "HasItem"], entry.templateId, entry.quantity);
      acquiring = { templateId: entry.templateId, wanted: wantsAcquire(session.profile("profile0"), entry.templateId) };
    }
  }
  if (granted.some((entry) => entry.profileId === "profile0" && typeOf(entry.templateId) !== "quest")) refreshHeldItems(session);
  // From 8.00 some heroes come with a team perk (profiles/heroloadouts.js).
  if (granted.some((entry) => typeOf(entry.templateId) === "hero")) giveTeamPerks(session);
  return granted;
}

// Whether an active quest has an Acquire objective for templateId that hasn't reached its count.
function wantsAcquire(tracker, templateId) {
  return activeQuests(tracker).some(({ item, quest }) => quest.objectives.some((objective) => (objective.itemEvent === "Acquire" || objective.itemEvent === "HasItem")
    && objective.item && sameId(objective.item, templateId) && (item.attributes[`completion_${objective.name}`] ?? 0) < objective.count));
}

export function itemEvent(session, events, templateId, count) {
  const tracker = session.profile("profile0");
  for (const { itemId, item, quest } of activeQuests(tracker)) {
    for (const objective of quest.objectives) {
      if (!events.includes(objective.itemEvent) || !objective.item || !sameId(objective.item, templateId)) continue;
      setObjective(session, itemId, objective, (item.attributes[`completion_${objective.name}`] ?? 0) + count);
    }
  }
}

// packSource: what an opened card pack came from, for a row that asks for it ("Pack.Source == ItemCache": 4.2's open_caches, the only
// row of any build with such a condition; open_any_cardpack counts every pack).
export function statEvent(session, type, templateId, count, packSource) {
  const tracker = session.profile("profile0");
  for (const { itemId, item, quest } of activeQuests(tracker)) {
    for (const objective of quest.objectives) {
      const stat = objective.stat && getObjectiveStat(objective.stat);
      if (stat?.type !== type || (stat.templateId && !sameId(stat.templateId, typeOf(templateId)))) continue;
      const wantedSource = /Pack\.Source == (\w+)/.exec(stat.condition)?.[1];
      if (wantedSource && wantedSource !== packSource) continue;
      setObjective(session, itemId, objective, (item.attributes[`completion_${objective.name}`] ?? 0) + count);
    }
  }
}

// held (a primary mission's progress, see missions.js): objectives with requirePrimaryMissionCompletion
// (bRequirePrimaryMissionCompletion, "... in successful missions") count at once and note what they added there, and
// a quest with such progress waits for the mission's end to complete.
export function advanceObjective(session, statName, count, held = null) {
  const tracker = session.profile("profile0");
  for (const { itemId, item, quest } of activeQuests(tracker)) {
    const objective = quest.objectives.find((candidate) => candidate.name === statName.toLowerCase());
    if (!objective) continue;
    const value = (item.attributes[`completion_${objective.name}`] ?? 0) + count;
    if (!held || (!objective.requirePrimaryMissionCompletion && !held.holds(itemId))) {
      setObjective(session, itemId, objective, value);
      continue;
    }
    const added = setObjective(session, itemId, objective, value, { complete: false });
    if (objective.requirePrimaryMissionCompletion && added > 0) held.add(itemId, objective.name, added);
  }
}

// A won primary mission: the quests its progress went to complete once their objectives are met.
export function applyHeldProgress(session, held) {
  const tracker = session.profile("profile0");
  for (const itemId of new Set(held.entries().map((entry) => entry.itemId))) {
    const item = tracker.profile.items[itemId];
    const quest = item?.attributes.quest_state === "Active" && getQuest(questIdOf(item) ?? "");
    if (quest && objectivesMet(item, quest)) completeQuest(session, itemId);
  }
}

// A failed, abandoned or never ended primary mission: what its progress added comes off the quests still active.
export function revertHeldProgress(session, held) {
  const tracker = session.profile("profile0");
  for (const { itemId, name, count } of held.entries()) {
    const item = tracker.profile.items[itemId];
    const objective = item && getQuest(questIdOf(item) ?? "")?.objectives.find((candidate) => candidate.name === name);
    if (objective) setObjective(session, itemId, objective, (item.attributes[`completion_${name}`] ?? 0) - count, { complete: false });
  }
}

// Gameplay tags match themselves and their children, case-insensitively.
export function hasTag(tags, wanted) {
  const target = wanted.toLowerCase();
  return tags.some((tag) => tag.toLowerCase() === target || tag.toLowerCase().startsWith(`${target}.`));
}

// ObjectiveStatTable conditions: "Squad.Id == x", "Squad.Slot == n", "Item HasTag t", "Item.Level >= n", joined by && and ||.
// (Item.Rarity and Item.Tier only appear on Craft stats, which the gameserver counts.)
const compare = { "==": (a, b) => a === b, "!=": (a, b) => a !== b, ">=": (a, b) => a >= b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, "<": (a, b) => a < b };

function conditionHolds(condition, item, tags) {
  if (!condition.trim()) return true;
  return condition.split("||").some((either) => either.split("&&").every((term) => {
    const text = term.trim();
    let match = text.match(/^Squad\.Id\s*==\s*(\S+)$/i);
    if (match) return sameId(item.attributes.squad_id ?? "", match[1]);
    match = text.match(/^Squad\.Slot\s*==\s*(-?\d+)$/i);
    if (match) return item.attributes.squad_slot_idx === Number(match[1]);
    match = text.match(/^Item\s+HasTag\s+(\S+)$/i);
    if (match) return hasTag(tags, match[1]);
    match = text.match(/^Item\.Level\s*(==|!=|>=|<=|>|<)\s*(\d+)$/i);
    if (match) return compare[match[1]](item.attributes.level ?? 1, Number(match[2]));
    return false;
  }));
}

// Whether an account item is what a stat row is about: its TemplateId (the item type), TargetTags and Condition.
// The TemplateId <any-item> (collection_slot_any_item) matches every item.
function statMatches(stat, item) {
  if (stat.templateId && stat.templateId !== "<any-item>" && typeOf(item.templateId) !== stat.templateId.toLowerCase()) return false;
  const tags = getCharacter(item.templateId)?.tags ?? getItem(item.templateId)?.tags ?? [];
  return (!stat.targetTags || hasTag(tags, stat.targetTags)) && conditionHolds(stat.condition, item, tags);
}

function assignedCount(profile, stat) {
  return Object.values(profile.items).filter((item) => item.attributes.squad_id && statMatches(stat, item)).length;
}

// HasItem: matching items held. HasUpgraded: matching items held that have been levelled at least once.
function heldCount(profile, stat) {
  const upgraded = stat.type === "HasUpgraded";
  return Object.values(profile.items).filter((item) => (!upgraded || (item.attributes.level ?? 1) > 1) && statMatches(stat, item)).length;
}

const heldStats = { HasAssignedWorker: assignedCount, HasItem: heldCount, HasUpgraded: heldCount };

// The collection book's objectives (collectionbook/book.js), worked out from the book profiles: the objective
// collectionbook_levelup (no stat, no item event: Epic's MCP knew it by its backend name) is the book level reached,
// and a SlotInCollection stat counts the matching items slotted.
const levelUpObjective = "collectionbook_levelup";

function bookProgress(session, objective) {
  if (objective.name === levelUpObjective) return bookLevel(session);
  const stat = objective.stat && getObjectiveStat(objective.stat);
  if (stat?.type !== "SlotInCollection") return undefined;
  return [...slottedItems(session).values()].filter(({ item }) => statMatches(stat, item)).length;
}

// Objectives that describe what the player holds rather than events: owning an item (Acquire), a finished quest
// (HasCompletedQuest / QuestComplete), a character assigned somewhere (HasAssignedWorker), a matching item held
// (HasItem) or levelled (HasUpgraded), and the collection book. Undefined for event objectives.
function stateProgress(session, objective) {
  const { profile } = session.profile("profile0");
  const book = bookProgress(session, objective);
  if (book !== undefined) return book;
  // HasItem naming an item (no stat): that item held, as 4.x's HeroQuest_Ninja_1 (HomebaseNode:T1_Main_8991222D1) and 5.0's
  // HordeQuest_HordeUnlock (HomebaseNode:T1_Horde_99587FCCD, the Horde Skill Tree's first node) ask.
  if ((objective.itemEvent === "Acquire" || (objective.itemEvent === "HasItem" && !objective.stat)) && objective.item) {
    return Object.values(profile.items).filter((item) => sameId(item.templateId, objective.item)).reduce((sum, item) => sum + item.quantity, 0);
  }
  if ((objective.itemEvent === "HasCompletedQuest" || objective.itemEvent === "QuestComplete") && objective.item) {
    return Object.values(profile.items).some((item) => sameId(item.templateId, objective.item) && isDone(item)) ? 1 : 0;
  }
  const stat = objective.stat && getObjectiveStat(objective.stat);
  return heldStats[stat?.type]?.(profile, stat);
}

// 🟡 State objectives only ever go up: what the player holds is counted when the quest is granted and whenever it could
// have changed, and progress already made stays. The client shows a quest one Stage at a time (CurrentStage = the
// lowest Stage with an objective short of its count, sub_79E200), so taking progress back (a hero sent on an
// expedition or swapped out of the lead slot) would put an earlier stage back on screen: issue #23's "Assign a
// Constructor to your Primary Hero Squad 0/1".
function refreshQuest(session, itemId) {
  const tracker = session.profile("profile0");
  const item = tracker.profile.items[itemId];
  if (item?.attributes.quest_state !== "Active") return;
  for (const objective of getQuest(questIdOf(item)).objectives) {
    const value = stateProgress(session, objective);
    const current = tracker.profile.items[itemId].attributes[`completion_${objective.name}`] ?? 0;
    if (value !== undefined && value > current) setObjective(session, itemId, objective, value);
  }
}

// Re-counts every active quest's state objectives after squads, items or the book changed, and at quest login, so
// quests already active when the account got there catch up.
export function refreshHeldItems(session) {
  for (const { itemId } of activeQuests(session.profile("profile0"))) refreshQuest(session, itemId);
}

// UpgradeItem / ConvertItem / UpgradeItemRarity (and the collection book's UpgradeSlottedItem / ConvertSlottedItem) on
// an account item: each Upgrade and HasUpgraded stat (HasConverted; UpgradeRarity and HasUpgradedRarity) the item
// matches after the change counts once, as do objectives with the Upgrade (Convert, UpgradeRarity) item event naming
// the item's template. 4.2's RespecAlteration and UpgradeAlteration count the AlterationRespec and AlterationUpgrade
// stats (EFortQuestObjectiveStatEvent 43, 44: the Perk Recombobulator's tutorial quests, Challenge_ReplaceAlteration's
// alteration_respec and Challenge_UpgradeAlteration's alteration_upgrade, <any-item>).
export function itemChanged(session, change, item, templateId = item.templateId) {
  const tracker = session.profile("profile0");
  const types = { Upgrade: ["Upgrade", "HasUpgraded"], UpgradeRarity: ["UpgradeRarity", "HasUpgradedRarity"],
    AlterationRespec: ["AlterationRespec"], AlterationUpgrade: ["AlterationUpgrade"] }[change] ?? ["HasConverted"];
  for (const { itemId, item: questItem, quest } of activeQuests(tracker)) {
    for (const objective of quest.objectives) {
      const stat = objective.stat && getObjectiveStat(objective.stat);
      if (!stat || !types.includes(stat.type) || !statMatches(stat, item)) continue;
      setObjective(session, itemId, objective, (questItem.attributes[`completion_${objective.name}`] ?? 0) + 1);
    }
  }
  itemEvent(session, [change], templateId, 1);
  refreshHeldItems(session);
}

// Completes and claims every Onboarding quest, following the chain each one grants, which is what the client checks.
export function skipTutorial(session) {
  const tracker = session.profile("profile0");
  for (const questId of startingQuests()) {
    const itemId = grantQuest(tracker, questId);
    if (itemId) refreshQuest(session, itemId);
  }

  for (;;) {
    const next = Object.keys(tracker.profile.items).find((itemId) => {
      const item = tracker.profile.items[itemId];
      return getQuest(questIdOf(item) ?? "")?.type === "Onboarding" && item.attributes.quest_state !== "Claimed";
    });
    if (!next) return;
    if (!isDone(tracker.profile.items[next])) completeQuest(session, next);
    if (tracker.profile.items[next].attributes.quest_state === "Completed") claimQuest(session, next);
  }
}
