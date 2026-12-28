import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { battleRoyaleSeasons, versionOf } from "../builds/detect.js";
import { log } from "../log.js";

// The collections profile (profiles/ids.js), which 14.00 (CL-14211474) shows as the Fishing Collection (Athena/Collections/CollectionsData,
// CollectionDataFishing: 40 fish by EntryTag). An item is a species, templateId "CollectableFish:<species>", the species the middle part of
// the fish's tag (Fish.Flopper.Orange: "CollectableFish:Flopper"); its attribute collected lists the kinds caught, FFortMcpCollectedItemProperties
// {variantTag, contextTags, properties {length, weight}, seenState, count}. The gameserver records a catch with BulkUpdateCollections {items:
// [{category, variant, contextTags, properties, seenState, count}]} or AddToCollection (one, at the top level): the client has both names
// (0x6AB960, 0x6AB980) and no code that sends them. 🟡 The merge is Core's: count adds up, the longest catch keeps its length, weight and tags.
// A count of 0 is a kind only looked at in the match (MarkCollectionItemSeen, a player controller's function, 0x6FA5630): its seenState alone is
// taken. 14.00's client names no command of its own that marks a kind seen in the lobby, only the two above; 15.00's has one (markCollectedSeen).
const fishCategory = "CollectableFish";
const seenStates = ["Unknown", "New", "Known", "NewlyCollected", "Collected", "NewBest", "NewRecord", "NewLocation", "NewlyCompleted", "Complete"];
// 15.00 (CL-14835335) adds the characters met (CollectionDataCharacter, 40 of them), UFortMcpCollectableCharacter::AddToPlayerCollection (0x28F7610)
// and SavePlayerQuestUpdate (0x2918F40): templateId and variantTag as a fish's, from the character's tag (0x28F0680: its last part the kind, the
// one before it the species, so AISpawnerData.Type.Tandem.Guide is a kind of CollectableCharacter:Tandem), contextTags the places it was met,
// added to the ones held, and properties {questsGiven, questsCompleted}, totals. The server sends it as it does a fish.
const characterCategory = "CollectableCharacter";
const characterTag = /^AISpawnerData\.Type\.(\w{1,40})\.\w{1,60}$/i;

// A kind's state once looked at: 15.10's (CL-15014719) MarkSeen of a fish (0x299C820: New to Known, any other to Collected) and of a character
// (0x299C7F0: New to Known, NewLocation to Collected, NewlyCompleted to Complete). 0x299CC70 asks only for one not seen yet (seenAlready).
const seenAlready = new Set(["Unknown", "Known", "Collected", "Complete"]);
const seenStateOf = (state) => (seenAlready.has(state) ? state : state === "New" ? "Known" : state === "NewlyCompleted" ? "Complete" : "Collected");

// What a request may hold: a fish tag (Fish.<species>.<kind>) and its species' template id, and numbers and lists no match comes near; and the
// kinds a season's collection may (14.00 has 40).
const fishTag = /^Fish\.(\w{1,40})\.[\w.]{1,60}$/i;
const limits = { catches: 200, kinds: 200, count: 1000, size: 10000, tags: 32, tagLength: 128 };
const sizeOf = (value) => (Number.isFinite(value) && value > 0 && value <= limits.size ? value : null);

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const collectedOf = (item) => (Array.isArray(item?.attributes?.collected) ? item.attributes.collected : []);

const kindsHeld = (profile) => Object.values(profile.items).reduce((sum, item) => sum + collectedOf(item).length, 0);

// The season whose collection a build shows: its friends' bests are asked for by season (collectionStats).
export const collectionSeasonOf = (changelist = currentBuild()) => {
  const major = Number.parseInt(versionOf(changelist), 10);
  return battleRoyaleSeasons.findLast(({ firstVersion }) => Number.parseInt(firstVersion, 10) <= major)?.season ?? null;
};

// Each season has a collection of its own. The profile holds the one of the season the account plays; the others wait in
// coreCollections (Core's, never sent), so 13.40 and 14.00 each find theirs.
export function settleCollections(session, season = collectionSeasonOf()) {
  const tracker = session.profile("collections");
  const { profile } = tracker;
  const held = profile.coreCollectionSeason;
  if (held === season) return;
  profile.coreCollectionSeason = season;
  tracker.noted = true;
  if (held === undefined) return;
  const kept = { ...profile.coreCollections, [held]: { ...profile.items } };
  const own = kept[season] ?? {};
  delete kept[season];
  profile.coreCollections = kept;
  for (const itemId of Object.keys(profile.items)) tracker.removeItem(itemId);
  for (const [itemId, item] of Object.entries(own)) tracker.addItem(itemId, item);
}

const contextTagsOf = (entry) => (Array.isArray(entry.contextTags) ? entry.contextTags
  .filter((tag) => typeof tag === "string" && tag.length <= limits.tagLength).slice(0, limits.tags) : []);

function characterOf(entry, variantTag) {
  const templateId = `${characterCategory}:${characterTag.exec(variantTag)[1]}`;
  const count = entry.count ?? 1;
  const total = (value) => (Number.isInteger(value) && value > 0 ? Math.min(value, limits.count) : 0);
  if (!same(entry.category, templateId) || !Number.isInteger(count) || count < 0 || count > limits.count) return null;
  return { templateId, count, character: true, seenState: seenStates.find((state) => same(state, entry.seenState)),
    kind: { variantTag, contextTags: contextTagsOf(entry),
      properties: { questsGiven: total(entry.properties?.questsGiven), questsCompleted: total(entry.properties?.questsCompleted) } } };
}

// A character met again: its new places are added, and its quest totals never go down.
function metAgain(before, kind) {
  const held = before.contextTags ?? [];
  const added = kind.contextTags.filter((tag) => !held.some((own) => same(own, tag)));
  const higher = (name) => Math.max(Number(before.properties?.[name] ?? 0), kind.properties[name]);
  return { newPlace: added.length > 0, entry: { ...before, contextTags: [...held, ...added].slice(0, limits.tags),
    properties: { questsGiven: higher("questsGiven"), questsCompleted: higher("questsCompleted") } } };
}

function catchOf(entry) {
  const variant = String(entry?.variant ?? "");
  if (characterTag.test(variant)) return characterOf(entry, variant);
  const [, species] = fishTag.exec(variant) ?? [];
  const templateId = `${fishCategory}:${species}`;
  const length = sizeOf(entry?.properties?.length);
  const weight = sizeOf(entry?.properties?.weight);
  const count = entry?.count ?? 1;
  if (!species || !same(entry.category, templateId) || length === null || !Number.isInteger(count) || count < 0 || count > limits.count) return null;
  return {
    templateId,
    count,
    seenState: seenStates.find((state) => same(state, entry.seenState)),
    kind: {
      variantTag: variant,
      contextTags: contextTagsOf(entry),
      properties: { length, ...(weight === null ? {} : { weight }) }
    }
  };
}

// MarkCollectedItemsSeen's variants, [{category, variant}]: a kind is found by its tag, which names its species too.
export function markCollectedSeen(tracker, variants) {
  const tags = (Array.isArray(variants) ? variants.slice(0, limits.kinds) : []).map((entry) => entry?.variant).filter((tag) => typeof tag === "string" && tag);
  const looked = (kind) => tags.some((tag) => same(tag, kind.variantTag)) && !seenAlready.has(kind.seenState);
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    const collected = collectedOf(item);
    if (collected.some(looked)) tracker.setItemAttribute(itemId, "collected", collected.map((kind) => (looked(kind) ? { ...kind, seenState: seenStateOf(kind.seenState) } : kind)));
  }
}

export function recordCatches({ session, tracker, profileId }, entries) {
  if (profileId !== "collections") return;
  for (const entry of Array.isArray(entries) ? entries.slice(0, limits.catches) : []) {
    const caught = catchOf(entry);
    if (!caught) {
      log("MCP", `A catch of ${session.accountId}'s left out: ${JSON.stringify(entry)?.slice(0, 200)}`);
      continue;
    }
    const { templateId, count, seenState, kind, character } = caught;
    const [itemId, item] = Object.entries(tracker.profile.items).find(([, held]) => same(held.templateId, templateId)) ?? [];
    const collected = collectedOf(item);
    const before = collected.find(({ variantTag }) => same(variantTag, kind.variantTag));
    if (!before && (count === 0 || kindsHeld(tracker.profile) >= limits.kinds)) continue;
    const again = character && before ? metAgain(before, kind) : null;
    const best = !before || (!again && count > 0 && kind.properties.length > Number(before.properties?.length ?? 0));
    const after = {
      ...(again?.entry ?? (best ? kind : before)),
      variantTag: before?.variantTag ?? kind.variantTag,
      // A character first met is at a new place, not newly collected (15.10 0x29ABCE0; a fish's 0x29ABD50), a state its MarkSeen leaves alone.
      seenState: seenState ?? (!before ? (character ? "NewLocation" : "NewlyCollected") : best ? "NewBest" : again?.newPlace ? "NewLocation" : before.seenState ?? "Collected"),
      count: (before?.count ?? 0) + count
    };
    if (!item) tracker.addItem(crypto.randomUUID(), { templateId, attributes: { collected: [after] }, quantity: 1 });
    else tracker.setItemAttribute(itemId, "collected", before ? collected.map((held) => (held === before ? after : held)) : [...collected, after]);
  }
}

// The DefaultRuntimeOptions hotfix's line for a catch's popup (UAthenaCollectionItemToast), 14.00 (CL-14211474) and later: the client first asks
// for the friends' bests of the collection, and for an account without a friend its popup shows once in a match and never again
// (PongooDev/CoreV2#1237: "Querying collection stats for 0 friends"). 14.40 (CL-14550713): UFortCollectionsTaskManager::StartQuery (0x290A020)
// queues a stats task, whose StartTask (0x290AB20) answers "done" at once for an empty friends list, and FFortCollectionsTaskBase::Start
// (0x2909D40; 21.40's is the same) then leaves it as the manager's ActiveTask, so StartNextPendingTask (0x2909F50) starts no later one and
// their popups wait forever. Epic's own switch, bDisableCollectionStatsDownload (+0x32D), has StartQuery answer without a task. There is
// nothing to download then; with a friend it stays off, as shipped, and the popup and the Collection's screen show the friends' bests.
// The client's first check of the hotfix is before its login, with the client's token (0xFC8570), so of no account: true, then the lobby's
// check, the player's own, brings the account's value. Both values are written out, so that a change of either kind reaches the client.
const collectionStatsBuild = 14211474;
export const collectionRuntimeOptions = (changelist, hasFriends) => (Number(changelist) >= collectionStatsBuild
  ? [`bDisableCollectionStatsDownload=${!hasFriends}`] : []);

// The friends' bests the 14.00 screen asks stats v2 for: br_{type}_{category}_{variant}_{metric}_s{season} (0x5B4C00, filled in 0x2773BC0:
// type "collection_fish", the species, the kind's last tag part, "length", "14"), the length in thousandths.
const fishStat = /^br_collection_fish_(.+)_length_s(\d+)$/i;
export const isCollectionStat = (name) => fishStat.test(name);
export function collectionStats(profile, names) {
  const answer = {};
  for (const name of names) {
    const [, fish, season] = fishStat.exec(name) ?? [];
    const items = !profile || !fish ? {} : Number(season) === profile.coreCollectionSeason ? profile.items : profile.coreCollections?.[season] ?? {};
    for (const item of Object.values(items)) {
      const species = item.templateId.split(":")[1];
      const kind = collectedOf(item).find(({ variantTag }) => same(`${species}_${String(variantTag).split(".").slice(2).join(".")}`, fish));
      if (kind) answer[name] = Math.round(Number(kind.properties?.length) * 1000);
    }
  }
  return answer;
}
