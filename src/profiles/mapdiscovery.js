import { getAthenaQuest } from "../gamedata/athena.js";
import { changeTemplate } from "./changes.js";
import { profileSeason } from "./seasons.js";

// Chapter 2's map discovery (11.00, Season 11) is kept in the athena profile as two hidden quests:
// Quest_S11_Discover_NamedLocations (visit_location_*) and Quest_S11_Discover_Landmarks (visit_landmark_*). Each map
// POI's FortPoi_DiscoverableComponent names one of them (QuestPartOf, Apollo_LocationVolumes in 11.00 CL-9603448) and
// its objective stat row (Handle), and the gameserver's FortControllerComponent_MapDiscoverability (11.00 0x1273450)
// lists a POI as discovered when that quest's objective for the row is complete. Both are bHidden, GrantToProfileType
// athena, in no challenge bundle: every player holds them from the season's start.
//
// The week 1 challenges Quest_S11_W01a_01 "Discover Named Locations" and Quest_S11_W01a_03 "Discover Landmarks" listen to
// the same stat rows, so a visit counts in both; the map reads only the hidden pair. Before these were granted only the
// challenges counted, so a profile that lacks the hidden pair gets it with the visits its challenges already hold.
// 12.00's (CL-11556442) AthenaSeason12 grants the same two to everyone again (SeasonGrantsToEveryone), with no week 1 discovery
// challenge beside them.
export const mapDiscoveryQuests = {
  11: ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"],
  12: ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"],
  // 13.00's (CL-13649278) AthenaSeason13 grants the same two to everyone again.
  13: ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"],
  // 14.00's (CL-14211474) AthenaSeason14 the same.
  14: ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"],
  // 15.00's (CL-14835335) AthenaSeason15 the same.
  15: ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"],
  // 16.00's (CL-15685441), 16.10's (CL-15913292) and 16.20's (CL-15987165) AthenaSeason16 the same.
  16: ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"]
};

const mapDiscoveryChallenges = {
  11: ["quest_s11_w01a_01", "quest_s11_w01a_03"]
};

export const mapDiscoverySeasons = () => Object.keys(mapDiscoveryQuests).map(Number);

const questIdOf = (item) => item.templateId.toLowerCase().replace(/^quest:/, "");

const questItems = (athena, questIds) => Object.entries(athena?.items ?? {})
  .filter(([, item]) => item.templateId.toLowerCase().startsWith("quest:") && questIds.includes(questIdOf(item)));

const discoveredObjectives = (item) => Object.entries(item.attributes)
  .filter(([key, value]) => key.startsWith("completion_") && value > 0).map(([key]) => key);

// What the admin panel shows: the profile's season's discovery and how many places it holds.
export function mapDiscoveryState(athena) {
  if (!athena) return null;
  const season = profileSeason(athena);
  if (!mapDiscoveryQuests[season]) return null;
  return { season, discovered: questItems(athena, mapDiscoveryQuests[season]).reduce((sum, [, item]) => sum + discoveredObjectives(item).length, 0) };
}

// At the quest login: the season's hidden discovery quests, granted once, with each objective whose stat a held
// discovery challenge has already completed.
export function settleMapDiscovery(session, grantQuest, questOf = getAthenaQuest) {
  const tracker = session.profile("athena");
  const season = profileSeason(tracker.profile);
  const questIds = mapDiscoveryQuests[season] ?? [];
  const visitedStats = new Set();
  for (const [, item] of questItems(tracker.profile, mapDiscoveryChallenges[season] ?? [])) {
    for (const objective of questOf(questIdOf(item))?.objectives ?? []) {
      if ((item.attributes[`completion_${objective.name}`] ?? 0) >= objective.count) visitedStats.add(objective.stat);
    }
  }
  const granted = [];
  for (const questId of questIds) {
    const quest = questOf(questId);
    if (!quest || questItems(tracker.profile, [questId]).length) continue;
    const itemId = grantQuest(tracker, questId);
    if (!itemId) continue;
    let carried = 0;
    for (const objective of quest.objectives) {
      if (!visitedStats.has(objective.stat)) continue;
      tracker.setItemAttribute(itemId, `completion_${objective.name}`, objective.count);
      ++carried;
    }
    granted.push({ questId, carried });
  }
  return granted;
}

// At the client's own quest login: one of the season's discovery quests is sent again as it stands when the login changed no
// quest. The client's UFortControllerComponent_MapDiscoverability fogs the map and takes a live discovery only once the
// quest manager has loaded (14.40 CL-14550713 0x1FE24C0 reads its +0x9FC), and InitQuests (0x2C1F150) sets that only from
// the manager's profile-changed handler (0x2C22C60, 13.00's 0x2885810), for a change that names a Quest item. The manager
// binds to athena after the profile has loaded (UFortRegisteredPlayerInfo::BindToPlayerController 0x271ED30), and a full
// update only names items that differ, so a login without a quest change left the first match of a session without grey
// and with "???" on the places it visited (#599). An itemAttrChanged always names its item (0x14156D0).
// 🟡 What Epic's login changed isn't known: this is a best guess. 13.00 to 14.60, the builds whose handler was compared, and 🟡 15.00 to 16.00.
const waitsForQuestChange = (changelist) => Number(changelist) >= 13649278 && Number(changelist) <= 16163563;

export function sendMapDiscoveryQuest(session, changelist) {
  if (!waitsForQuestChange(changelist)) return;
  const tracker = session.profile("athena");
  if (tracker.changes.some((change) => changeTemplate(change)?.toLowerCase().startsWith("quest:"))) return;
  const [held] = questItems(tracker.profile, mapDiscoveryQuests[profileSeason(tracker.profile)] ?? []);
  if (!held) return;
  const [itemId, { attributes }] = held;
  tracker.setItemAttribute(itemId, "last_state_change_time", attributes.last_state_change_time ?? new Date().toISOString());
}

// The season's map back to fully fogged: every discovery objective to 0 and its quest Active again, the week 1
// discovery challenges too, so the gameserver's quest manager listens for the visits again. 🟡 Core's choice: a
// challenge that was completed pays its XP again when it completes again (a testing tool; Epic had no reset).
export function resetMapDiscovery(session, season) {
  const tracker = session.profile("athena");
  let objectives = 0;
  const quests = questItems(tracker.profile, [...(mapDiscoveryQuests[season] ?? []), ...(mapDiscoveryChallenges[season] ?? [])]);
  const now = new Date().toISOString();
  for (const [itemId, item] of quests) {
    for (const key of discoveredObjectives(item)) {
      tracker.setItemAttribute(itemId, key, 0);
      ++objectives;
    }
    if (item.attributes.quest_state !== "Active") {
      tracker.setItemAttribute(itemId, "quest_state", "Active");
      tracker.setItemAttribute(itemId, "last_state_change_time", now);
    }
  }
  return { season, quests: quests.length, objectives };
}
