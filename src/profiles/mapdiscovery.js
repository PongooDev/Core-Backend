import { profileSeason } from "./seasons.js";

// Chapter 2's map discovery (11.00, Season 11) is kept in the athena profile as two challenge quests: each map POI's
// FortPoi_DiscoverableComponent names its quest (QuestPartOf) and objective stat row, and the gameserver's
// FortControllerComponent_MapDiscoverability (11.00 0x1273450) lists a POI as discovered when that objective is complete.
// Quest_S11_W01a_01 "Discover Named Locations" (s11_w01a_01_visit_location_*), Quest_S11_W01a_03 "Discover Landmarks"
// (s11_w01a_03_visit_landmark_*). Nothing else holds it: no stat, no other item.
export const mapDiscoveryQuests = {
  11: ["quest_s11_w01a_01", "quest_s11_w01a_03"]
};

export const mapDiscoverySeasons = () => Object.keys(mapDiscoveryQuests).map(Number);

const questItems = (athena, season) => Object.entries(athena?.items ?? {})
  .filter(([, item]) => (mapDiscoveryQuests[season] ?? []).includes(item.templateId.toLowerCase().replace(/^quest:/, "")));

const discoveredObjectives = (item) => Object.entries(item.attributes)
  .filter(([key, value]) => key.startsWith("completion_") && value > 0).map(([key]) => key);

// What the admin panel shows: the profile's season's discovery and how many places it holds.
export function mapDiscoveryState(athena) {
  if (!athena) return null;
  const season = profileSeason(athena);
  if (!mapDiscoveryQuests[season]) return null;
  return { season, discovered: questItems(athena, season).reduce((sum, [, item]) => sum + discoveredObjectives(item).length, 0) };
}

// The season's map back to fully fogged: every discovery objective to 0 and its quest Active again, so the gameserver's
// quest manager listens for the visits again. 🟡 Core's choice: a quest that was completed pays its XP again when it
// completes again (a testing tool; Epic had no reset).
export function resetMapDiscovery(session, season) {
  const tracker = session.profile("athena");
  let objectives = 0;
  const quests = questItems(tracker.profile, season);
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
