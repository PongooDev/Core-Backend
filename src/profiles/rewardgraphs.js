import crypto from "node:crypto";
import { McpError } from "../errors.js";
import { athenaRewardGraphs, athenaVariantTokens } from "../gamedata/athena.js";
import { log } from "../log.js";
import { giveGiftBox } from "./giftboxes.js";
import { applyVariantUpdates, defaultVariants, heldItemId, isRichColorChannel, isRichColorStyle, ownsTokenStyle, setRichColor, styleTag } from "./variants.js";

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

// 12.00's (CL-11556442) S12_HeroSelections, Maya's customization (AthenaSeason12's SeasonGrantsToEveryone gives
// AthenaRewardGraph:S12_HeroSelections, and its RemovedAtSeasonEnd takes it): 58 nodes in ten tiers (ERG.Node.Tier01.0 to
// Tier10.1), each a CosmeticVariantToken of CID_695_Athena_Commando_F_DesertOpsCamo's channels. The graph's RewardKey is a
// list (FRewardKeyData: Token:AthenaToken_BRS12_HeroSelection_01 to _10, each NodeTagMatchReq ERG.Node.Tier<n>, max 1) and
// each node names its tier's key (extractor requiredKey); BundleSchedule_Styles_Paperdoll's quests give the keys (Quest_S12_
// Styles1_Q01_Accolade_AR the first, the bundle's completion the tenth). 12.00's UAthenaRewardEventGraphItem has, besides
// 11.31's attributes, reward_keys: [{static_key_template_id, unlock_keys_used}] (FRewardKeyState; the exe's property names
// beside unlock_keys_used and player_state), so the keys are counted per key there. No flag gives it: it comes with the
// season (grantRewardGraph), unlock_epoch the grant's time, and the tier 1 Battle Pass reward
// RewardEventGraphPurchaseToken:S12_HeroSelections_PurchaseToken marks it bought (purchaseRewardGraph).
// player_state holds the screen's picks (setRewardGraphConfig below). 🟡 Each node's KeyCount and MinKeyCountToUnlock are 1
// and each key's max 1, so a key is used by the node it opens, as 11.31's are: a tier's opened option and its default (the
// .0 node, owned from the start) are what the player switches between.
const keyList = (graph) => graph.rewardKeys ?? [];
const keyStates = (graph) => keyList(graph).map(({ templateId }) => ({ static_key_template_id: templateId, unlock_keys_used: 0 }));
const newGraphAttributes = (graph, since) => ({ reward_nodes_claimed: [], unlock_epoch: since, unlock_keys_used: 0,
  ...(keyList(graph).length ? { reward_keys: keyStates(graph) } : {}), player_random_seed: crypto.randomInt(0, 2 ** 31 - 1),
  reward_graph_purchased: false, reward_graph_purchased_timestamp: 0, item_seen: false });
const heldGraph = (profile, templateId) => Object.keys(profile.items).find((id) => profile.items[id].templateId.toLowerCase() === templateId.toLowerCase());

export function grantRewardGraph(session, templateId, now = new Date()) {
  const tracker = session.profile("athena");
  const name = graphNameOf(templateId);
  const graph = athenaRewardGraphs()[name];
  if (!graph || heldGraph(tracker.profile, rewardGraphTemplateId(name))) return null;
  const itemTemplateId = rewardGraphTemplateId(name);
  tracker.addItem(itemTemplateId, { templateId: itemTemplateId, attributes: newGraphAttributes(graph, now.toISOString()), quantity: 1 });
  log("Battle Royale", `${session.accountId} got the reward graph ${itemTemplateId}`);
  return itemTemplateId;
}

// RewardEventGraphPurchaseToken:<graph>_PurchaseToken: the graph of that name bought (🟡 the token names its graph only by its
// own name; the graph's item, given now if missing, is what the client reads).
export function purchaseRewardGraph(session, templateId, nowMs = Date.now()) {
  const name = graphNameOf(templateId)?.replace(/_purchasetoken$/, "");
  if (!name || !athenaRewardGraphs()[name]) return;
  const tracker = session.profile("athena");
  const itemId = heldGraph(tracker.profile, rewardGraphTemplateId(name)) ?? grantRewardGraph(session, rewardGraphTemplateId(name), new Date(nowMs));
  if (!itemId || tracker.profile.items[itemId].attributes.reward_graph_purchased === true) return;
  tracker.setItemAttribute(itemId, "reward_graph_purchased", true);
  tracker.setItemAttribute(itemId, "reward_graph_purchased_timestamp", nowMs);
  log("Battle Royale", `${session.accountId} bought the reward graph ${rewardGraphTemplateId(name)}`);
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

// The build's CosmeticVariantToken of a node's reward ({cosmetic, channel, variant}), or undefined.
const tokenOf = (templateId) => {
  const tokens = athenaVariantTokens() ?? {};
  return tokens[Object.keys(tokens).find((id) => id.toLowerCase() === String(templateId).toLowerCase())];
};

// UFortMcpProfileAthena::UnlockRewardNode {nodeId, rewardGraphId} (11.30's and 11.31's SDK; the Lodge's
// UFortGameStateComponent_EventLevel::TryToClaimRewardGraphNode): opens a present. rewardGraphId is the graph's item id (its
// template id, as athena items go). The node needs its parents opened, its day reached (DaysFromEventStartToUnlock) and
// MinKeyCountToUnlock keys; it uses KeyCount of them, joins reward_nodes_claimed, and its rewards come in their gift box
// (GB_WinterfestReward with its format data, winterfestGift "true", the box the Lodge shows them in). give: the season's
// reward function (profiles/seasons.js giveSeasonReward), which puts cosmetics in the locker and banners in profile0.
// 🟡 The refusals' error code is Core's choice: item_not_found for a graph or node the profile or data lacks, as
// ClaimQuestReward's; item_consumption_failed for one not openable yet.
// The graph item rewardGraphId names (its item id, or its template id as athena items go) and the build's graph data.
function graphItemOf(tracker, graphItemId) {
  const itemId = Object.hasOwn(tracker.profile.items, graphItemId) ? graphItemId
    : Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id].templateId.toLowerCase() === String(graphItemId).toLowerCase());
  const item = itemId && tracker.profile.items[itemId];
  const graph = item && isRewardGraph(item.templateId) ? athenaRewardGraphs()[graphNameOf(item.templateId)] : undefined;
  if (!graph) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No reward graph ${graphItemId}`, [String(graphItemId)]);
  return { itemId, item, graph };
}

// 12.00 adds rewardCfg (UnlockRewardNode's third FString): the hex colour (%02X%02X%02X%02X of an FColor, R G B A) of a node
// whose screen entry is a colour picker (12.00 0x7FF6935A2DD0 sends it only when that entry's flag is set, else ""). No node
// of S12_HeroSelections has one (Maya's channels are all fixed styles). The Build-A-Brella's colour nodes (13.00 to 13.40,
// S13_UmbrellaSelections' Tier05 to Tier10) send the picked colour's 32 digits here (13.40 0x56A8390): 🟡 it becomes the
// umbrella's colour with the unlock, as the client asks for nothing more until the screen is left.
export function unlockRewardNode(session, graphItemId, nodeId, give, rewardCfg = "", nowMs = Date.now()) {
  const tracker = session.profile("athena");
  const { itemId, item, graph } = graphItemOf(tracker, graphItemId);
  const node = graph.nodes.find((entry) => entry.node.toLowerCase() === String(nodeId).toLowerCase());
  if (!node) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No node ${nodeId} in ${item.templateId}`, [String(nodeId)]);
  const claimed = item.attributes.reward_nodes_claimed ?? [];
  const has = (tag) => claimed.some((held) => held.toLowerCase() === tag.toLowerCase());
  if (has(node.node)) refuse(`${node.node} is already open`, [node.node]);
  if (!node.parentNodes.every(has)) refuse(`${node.node} needs ${node.parentNodes.join(", ")} open first`, [node.node]);
  const epoch = Date.parse(item.attributes.unlock_epoch ?? "");
  if (nowMs < epoch + node.daysFromEventStartToUnlock * dayMs) refuse(`${node.node} isn't open yet`, [node.node]);
  if (node.requiredKey) {
    // A list-keyed graph (12.00's): the node's own key, counted in its reward_keys entry.
    const states = item.attributes.reward_keys?.length ? item.attributes.reward_keys : keyStates(graph);
    const state = states.find((entry) => entry.static_key_template_id.toLowerCase() === node.requiredKey.toLowerCase())
      ?? { static_key_template_id: node.requiredKey, unlock_keys_used: 0 };
    const keyItem = Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id].templateId.toLowerCase() === node.requiredKey.toLowerCase());
    const keys = Math.max(0, (keyItem ? tracker.profile.items[keyItem].quantity ?? 0 : 0) - (state.unlock_keys_used ?? 0));
    if (keys < Math.max(node.keyCount, node.minKeyCountToUnlock)) refuse(`No ${node.requiredKey} left for ${node.node} (${keys})`, [node.node]);
    const used = { ...state, unlock_keys_used: (state.unlock_keys_used ?? 0) + node.keyCount };
    tracker.setItemAttribute(itemId, "reward_keys", [...states.filter((entry) => entry !== state), used]);
  } else {
    settleRewardKeys(session, graph, item.attributes, nowMs);
    const keyItem = keyItemOf(tracker.profile, graph);
    const keys = Math.max(0, (keyItem ? tracker.profile.items[keyItem].quantity ?? 0 : 0) - (item.attributes.unlock_keys_used ?? 0));
    if (keys < Math.max(node.keyCount, node.minKeyCountToUnlock)) refuse(`No key left for ${node.node} (${keys})`, [node.node]);
    tracker.setItemAttribute(itemId, "unlock_keys_used", (item.attributes.unlock_keys_used ?? 0) + node.keyCount);
  }
  tracker.setItemAttribute(itemId, "reward_nodes_claimed", [...claimed, node.node]);
  const boxes = new Map();
  for (const reward of node.rewards) {
    const loot = give(session, reward);
    const key = reward.giftBox ?? "";
    if (!boxes.has(key)) boxes.set(key, { params: reward.giftBoxParams ?? {}, loot: [] });
    boxes.get(key).loot.push(...loot);
  }
  for (const [giftBox, { params, loot }] of boxes) if (giftBox) giveGiftBox(session, giftBox, loot, params);
  const colour = `RichColor.${rewardCfg}`;
  for (const token of isRichColorStyle(colour) ? node.rewards.map((reward) => tokenOf(reward.templateId)) : []) {
    const cosmeticId = token && heldItemId(tracker.profile, token.cosmetic);
    if (cosmeticId) setRichColor(session, cosmeticId, token.channel, colour);
  }
  log("Battle Royale", `${session.accountId} opened ${node.node} of ${item.templateId}`);
}

// The held cosmetic the graph's nodes style (S12_HeroSelections: Maya, CID_695), by its rewards' variant tokens.
const graphCosmeticId = (profile, graph) => {
  for (const node of graph.nodes) {
    for (const reward of node.rewards) {
      const token = tokenOf(reward.templateId);
      const itemId = token && heldItemId(profile, token.cosmetic);
      if (itemId) return itemId;
    }
  }
  return undefined;
};

// UFortMcpProfileAthena::SetRewardGraphConfig {state, rewardGraphId} (12.00, CL-11556442; Core-Backend #503): Maya's screen
// saving the player's picks. On leaving it (12.00 0x7FF6935C5B70) the client lists, for every node whose
// CosmeticVariantToken's channel and style are the ones picked now, that node's NodeTag ("ERG.Node.Tier01.2"), and for a
// colour-picker entry "<channel tag>:<RRGGBBAA>"; it sends them only when they differ from the graph item's player_state
// (TArray<FString>, 0x7FF690968090 compares and copies them). Opening the screen again (0x7FF6935C6680) reads player_state
// back the same way: a node tag sets its token's style on its channel, "<channel>:<hex>" that channel's CustomData.
// Right after sending, the screen reloads the picks from the outfit item's variants (0x7FF6935CC1E0 -> 0x7FF690703040,
// the item's active styles) and previews them, and the locker and the match loadout read those same variants; nothing else
// in the client sends them for Maya, so the service set the item's active styles from the state. 🟡 That last step is
// read from the client's flow, not from Epic's service. A node's style must be owned (each node is bRequiredOwnership: the
// tier's .0 node is the outfit's default style, the others come from UnlockRewardNode with the tier's key) to be set or
// kept. A colour entry on the RichColor channel is also set on the outfit as its RichColor style, "RichColor.<hex>"
// (profiles/variants.js richColorChannel): the reload, the locker and the match loadout read Maya's colour from the item's
// variants as they read her other styles (12.30 0xFFFF80092027A3E0: CustomData from the "RichColor." entry), so the
// service carried it there as it did the node styles. The outfit is the one the graph's tokens style.
// The screen lets the player try on a style not opened yet, and the leave (12.21 CL-12353830, IDB
// 0xFFFF8009623D6D40, called by 0xFFFF8009623DF300 with no ownership test either) lists that tried-on node with the rest,
// then reloads the picks from the outfit's styles, dropping the try-on. 🟡 So Epic's service can't have refused the whole
// save for it (every try-on would end in an error, Core-Backend #536 "ERG.Node.Tier02.2's style Emissive3 isn't owned");
// Core skips a node whose style isn't owned: its channel keeps its style and the node stays out of player_state.
// The screen opens without the outfit too (the graph is SeasonGrantsToEveryone's, Maya the Battle Pass's tier 1), and
// 0x7FF6935C5B70 lists the picked nodes with no ownership test, so a player without the Battle Pass leaving it sends the
// ten .0 nodes (CoreV2 #1002, "ERG.Node.Tier01.0's style Color.014 isn't owned"). A default style needs no unlock, so it
// passes without the outfit; the picks are kept in player_state and set no styles (she comes with the defaults).
// The colour entry is "Cosmetics.Variant.Channel.RichColor:<hex>" (CID_695's FortCosmeticRichColorVariant, the
// Cosmetics.Variant.Property.RichColor tag). Up to 12.21 the hex is an FColor's 8 digits; 12.30 (CL-12624643) sends the
// FLinearColor's four floats as raw bits, "%08X%08X%08X%08X" (R G B A, 32 digits): the leave at 0xFFFF800923337EC0 and
// UFortCosmeticRichColorVariant's own "RichColor.%s" at 0xFFFF800920BDC180 (Core-Backend #565, refused as "isn't a node").
// The Build-A-Brella's colours are nodes: 13.00's (CL-13649278, 0x5449C40) to 13.40's (0x56CB890) leave writes a colour pick
// as "<node tag>:<32 digits>" ("ERG.Node.Tier08.0:3F80..."), the open (13.40 0x56CCB30) looks the part before the colon up as
// a node. The colour goes on the node's token's channel, one of the umbrella's six; the leave (13.40 0x56D3630) then reloads
// the picks from the umbrella item (0x22B9F00), as the locker and the match's loadout (0x229EA80, glider 0x22986D0) read it.
const colourEntry = /^[^:]+:(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{32})$/;
const maxStateEntries = 64;
export function setRewardGraphConfig(session, graphItemId, state) {
  if (!Array.isArray(state) || state.length > maxStateEntries || !state.every((entry) => typeof entry === "string" && entry.length <= 256)) {
    throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", "state isn't a list of node tags", ["state"]);
  }
  const tracker = session.profile("athena");
  const { itemId, item, graph } = graphItemOf(tracker, graphItemId);
  const picks = new Map();
  const kept = [];
  const skipped = [];
  const colours = [];
  for (const entry of state) {
    const isColour = colourEntry.test(entry);
    const [tag, hex] = isColour ? entry.split(":") : [entry];
    const node = graph.nodes.find((candidate) => candidate.node.toLowerCase() === tag.toLowerCase());
    if (!node) {
      if (!isColour) {
        throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `${entry} isn't a node of ${item.templateId}`, [entry]);
      }
      kept.push(entry);
      const channel = styleTag(tag);
      if (isRichColorChannel(channel)) colours.push([channel, `RichColor.${hex}`]);
      continue;
    }
    const styles = [];
    let owned = true;
    for (const reward of node.rewards) {
      const token = tokenOf(reward.templateId);
      if (!token) continue;
      const cosmeticId = heldItemId(tracker.profile, token.cosmetic);
      owned &&= defaultVariants(token.cosmetic).some((channel) => channel.channel === token.channel && channel.owned.includes(token.variant))
        || Boolean(cosmeticId && ownsTokenStyle(tracker.profile, token));
      const active = hex && isRichColorChannel(token.channel) ? `RichColor.${hex}` : token.variant;
      if (cosmeticId) styles.push([cosmeticId, { channel: token.channel, active }]);
    }
    if (!owned) {
      skipped.push(entry);
      continue;
    }
    kept.push(entry);
    for (const [cosmeticId, update] of styles) {
      if (!picks.has(cosmeticId)) picks.set(cosmeticId, []);
      picks.get(cosmeticId).push(update);
    }
  }
  tracker.setItemAttribute(itemId, "player_state", kept);
  for (const [cosmeticId, updates] of picks) applyVariantUpdates(session, cosmeticId, updates);
  const outfit = colours.length ? graphCosmeticId(tracker.profile, graph) : undefined;
  if (outfit) for (const [channel, colour] of colours) setRichColor(session, outfit, channel, colour);
  log("Battle Royale", `${session.accountId} set ${item.templateId}'s picks: ${kept.join(", ") || "none"}`
    + (skipped.length ? ` (not owned, left out: ${skipped.join(", ")})` : ""));
}

// Colours a Build-A-Brella save left in player_state alone, before Core put them on the umbrella: the client sends a save only
// when it differs from player_state, so they would stay off it. Only onto a channel that has no colour yet.
export function settleRewardGraphColours(session) {
  const tracker = session.profile("athena");
  for (const { templateId, attributes } of Object.values(tracker.profile.items)) {
    const nodes = isRewardGraph(templateId) ? athenaRewardGraphs()[graphNameOf(templateId)]?.nodes : undefined;
    if (!nodes || !Array.isArray(attributes.player_state)) continue;
    for (const entry of attributes.player_state.filter((held) => colourEntry.test(held))) {
      const [tag, hex] = entry.split(":");
      const node = nodes.find((candidate) => candidate.node.toLowerCase() === tag.toLowerCase());
      const token = node?.rewards.map((reward) => tokenOf(reward.templateId)).find((held) => isRichColorChannel(held?.channel));
      const cosmeticId = token && ownsTokenStyle(tracker.profile, token) ? heldItemId(tracker.profile, token.cosmetic) : undefined;
      const channel = cosmeticId && tracker.profile.items[cosmeticId].attributes.variants.find((held) => held.channel === token.channel);
      if (!channel || isRichColorStyle(channel.active)) continue;
      setRichColor(session, cosmeticId, token.channel, `RichColor.${hex}`);
      log("Battle Royale", `${session.accountId}: ${node.node}'s saved colour is on ${token.cosmetic} now`);
    }
  }
}
