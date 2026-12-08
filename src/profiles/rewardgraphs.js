import crypto from "node:crypto";
import { McpError } from "../errors.js";
import { athenaRewardGraphs } from "../gamedata/athena.js";
import { log } from "../log.js";
import { giveGiftBox } from "./giftboxes.js";

// The reward graphs (UAthenaRewardEventGraph, Athena/Items/RewardGraph; gamedata/athena.js athenaRewardGraphs), 11.31's
// (CL-10800459) Winterfest Lodge: 14 presents under the tree (ERG.Node.A.1 to A.11, B.1, C.1, D.1), each opened with a key.
// The account holds the graph as one athena item, AthenaRewardGraph:<asset> (EFortItemType::AthenaRewardGraph), whose
// attributes are UAthenaRewardEventGraphItem's (11.31 SDK): reward_nodes_claimed (the node tags opened), unlock_epoch (when
// its keys start), unlock_keys_used, player_random_seed (the wrapping's random looks, CosmeticRandomnes),
// reward_graph_purchased and reward_graph_purchased_timestamp (a PurchaseToken's graph; Winterfest names none).
// The keys are the RewardKey token (Token:athenawinterfest_key) in the graph's own profile: 11.31's client opens a present
// only while that token's quantity less unlock_keys_used covers the node's KeyCount (CanClaimNode, IDB 0x7FF6BA59A6C0, under
// UFortGameStateComponent_EventLevel::TryToClaimRewardGraphNode 0x7FF6BA123D10), else it sends no UnlockRewardNode at all
// (Core-Backend#501). So the token's quantity is every key unlocked so far and opening a present only adds to
// unlock_keys_used. Winterfest's graph unlocks its keys itself (bRewardKeysInternally, no quest gives the token):
// RewardKeyInitialCount (1) on the epoch's day and one more each day to RewardKeyMaxCount (14), the wiki's "Every day for 14
// days, you may unwrap a new Present ... If you miss any days, simply come back before January 7". 🟡 The service topped the
// token up as the days came; Core does it at the athena quest login and before a present opens, a key a whole day after
// unlock_epoch, its reading of those fields.
// The graph is given while its event flag (CalendarEventType, EventFlag.LTE_WinterFest) is served, at the athena quest login
// (profiles/athena.js), with unlock_epoch the flag's activeSince. 🟡 Epic's service granted it then too (no client command asks
// for it); it stays after the event, its presents no longer opened.
const dayMs = 24 * 60 * 60 * 1000;
export const rewardGraphTemplateId = (name) => `AthenaRewardGraph:${name}`;
const graphNameOf = (templateId) => String(templateId).split(":")[1]?.toLowerCase();
const isRewardGraph = (templateId) => String(templateId).split(":")[0].toLowerCase() === "athenarewardgraph";

// The build's graphs whose event flag is in flags ({eventType: activeSince}), as [name, graph, activeSince].
const graphsOn = (flags) => Object.entries(athenaRewardGraphs())
  .map(([name, graph]) => [name, graph, flags[String(graph.eventFlag).toLowerCase()]]).filter(([, , since]) => since);

// Gives each graph whose flag is on and the account lacks, and tops up its keys. flags: {lower-case event flag: its
// activeSince (ISO)}.
export function settleRewardGraphs(session, flags, nowMs = Date.now()) {
  const tracker = session.profile("athena");
  for (const [name, graph, since] of graphsOn(flags)) {
    const templateId = rewardGraphTemplateId(name);
    const held = Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id].templateId.toLowerCase() === templateId.toLowerCase());
    if (held) {
      settleRewardKeys(session, graph, tracker.profile.items[held].attributes, nowMs);
      continue;
    }
    tracker.addItem(templateId, {
      templateId,
      attributes: { reward_nodes_claimed: [], unlock_epoch: since, unlock_keys_used: 0, player_random_seed: crypto.randomInt(0, 2 ** 31 - 1),
        reward_graph_purchased: false, reward_graph_purchased_timestamp: 0, item_seen: false },
      quantity: 1
    });
    log("Battle Royale", `${session.accountId} got the reward graph ${templateId} (keys from ${since})`);
    settleRewardKeys(session, graph, tracker.profile.items[templateId].attributes, nowMs);
  }
}

// The keys an internally keyed graph (bRewardKeysInternally) has unlocked at nowMs: the initial count on its epoch's day and
// one more each whole day after, to the maximum.
export function rewardKeysUnlocked(graph, attributes, nowMs = Date.now()) {
  const epoch = Date.parse(attributes.unlock_epoch ?? "");
  if (!graph.rewardKeysInternally || !Number.isFinite(epoch) || nowMs < epoch) return 0;
  return Math.min(graph.rewardKeyMaxCount, graph.rewardKeyInitialCount + Math.floor((nowMs - epoch) / dayMs));
}

const keyItemOf = (profile, graph) => graph.rewardKey && Object.keys(profile.items)
  .find((id) => profile.items[id].templateId.toLowerCase() === graph.rewardKey.toLowerCase());

// Raises the graph's RewardKey token to the keys unlocked by now (never lowers it).
function settleRewardKeys(session, graph, attributes, nowMs) {
  if (!graph.rewardKey) return;
  const tracker = session.profile("athena");
  const unlocked = rewardKeysUnlocked(graph, attributes, nowMs);
  const itemId = keyItemOf(tracker.profile, graph);
  const quantity = itemId ? tracker.profile.items[itemId].quantity ?? 0 : 0;
  if (unlocked <= quantity) return;
  if (itemId) tracker.setQuantity(itemId, unlocked);
  else tracker.addItem(crypto.randomUUID(), { templateId: graph.rewardKey, attributes: {}, quantity: unlocked });
  log("Battle Royale", `${session.accountId} has ${unlocked} ${graph.rewardKey} now`);
}

// The keys a graph item has to open presents with at nowMs, as the client counts them: those unlocked less those used.
export function rewardKeysLeft(graph, attributes, nowMs = Date.now()) {
  return Math.max(0, rewardKeysUnlocked(graph, attributes, nowMs) - (attributes.unlock_keys_used ?? 0));
}

const refuse = (message, vars = []) => { throw new McpError("errors.com.epicgames.fortnite.item_consumption_failed", message, vars); };

// UFortMcpProfileAthena::UnlockRewardNode {nodeId, rewardGraphId} (11.30's and 11.31's SDK; the Lodge's
// UFortGameStateComponent_EventLevel::TryToClaimRewardGraphNode): opens a present. rewardGraphId is the graph's item id (its
// template id, as athena items go). The node needs its parents opened, its day reached (DaysFromEventStartToUnlock) and
// MinKeyCountToUnlock keys; it uses KeyCount of them, joins reward_nodes_claimed, and its rewards come in their gift box
// (GB_WinterfestReward with its format data, winterfestGift "true", the box the Lodge shows them in). give: the season's
// reward function (profiles/seasons.js giveSeasonReward), which puts cosmetics in the locker and banners in profile0.
// 🟡 The refusals' error code is Core's choice: item_not_found for a graph or node the profile or data lacks, as
// ClaimQuestReward's; item_consumption_failed for one not openable yet.
export function unlockRewardNode(session, graphItemId, nodeId, give, nowMs = Date.now()) {
  const tracker = session.profile("athena");
  const itemId = Object.hasOwn(tracker.profile.items, graphItemId) ? graphItemId
    : Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id].templateId.toLowerCase() === String(graphItemId).toLowerCase());
  const item = itemId && tracker.profile.items[itemId];
  const graph = item && isRewardGraph(item.templateId) ? athenaRewardGraphs()[graphNameOf(item.templateId)] : undefined;
  if (!graph) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No reward graph ${graphItemId}`, [String(graphItemId)]);
  const node = graph.nodes.find((entry) => entry.node.toLowerCase() === String(nodeId).toLowerCase());
  if (!node) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No node ${nodeId} in ${item.templateId}`, [String(nodeId)]);
  const claimed = item.attributes.reward_nodes_claimed ?? [];
  const has = (tag) => claimed.some((held) => held.toLowerCase() === tag.toLowerCase());
  if (has(node.node)) refuse(`${node.node} is already open`, [node.node]);
  if (!node.parentNodes.every(has)) refuse(`${node.node} needs ${node.parentNodes.join(", ")} open first`, [node.node]);
  const epoch = Date.parse(item.attributes.unlock_epoch ?? "");
  if (nowMs < epoch + node.daysFromEventStartToUnlock * dayMs) refuse(`${node.node} isn't open yet`, [node.node]);
  settleRewardKeys(session, graph, item.attributes, nowMs);
  const keyItem = keyItemOf(tracker.profile, graph);
  const keys = Math.max(0, (keyItem ? tracker.profile.items[keyItem].quantity ?? 0 : 0) - (item.attributes.unlock_keys_used ?? 0));
  if (keys < Math.max(node.keyCount, node.minKeyCountToUnlock)) refuse(`No key left for ${node.node} (${keys})`, [node.node]);

  tracker.setItemAttribute(itemId, "unlock_keys_used", (item.attributes.unlock_keys_used ?? 0) + node.keyCount);
  tracker.setItemAttribute(itemId, "reward_nodes_claimed", [...claimed, node.node]);
  const boxes = new Map();
  for (const reward of node.rewards) {
    const loot = give(session, reward);
    const key = reward.giftBox ?? "";
    if (!boxes.has(key)) boxes.set(key, { params: reward.giftBoxParams ?? {}, loot: [] });
    boxes.get(key).loot.push(...loot);
  }
  for (const [giftBox, { params, loot }] of boxes) if (giftBox) giveGiftBox(session, giftBox, loot, params);
  log("Battle Royale", `${session.accountId} opened ${node.node} of ${item.templateId}`);
}
