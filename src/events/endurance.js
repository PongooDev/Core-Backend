import { log } from "../log.js";
import { grant } from "../profiles/progress.js";

// Save the World's Storm Shield Endurance (30 waves, from each zone's tenth defense: OutpostQuest_T<t>_L10 gives the zone's
// Endless and EnduranceWave30Theater0<t> quests). The run's end grants the badge of the last wave completed
// (WorldItem:EnduranceMode_Badge_Wave_01-30, Mission_Outpost's GetEnduranceRewardBadgeBasedOnWave), also when a later wave
// was lost, and the badge itself carries no reward. Epic's gameserver set the mission's reward override tag "Endurance"
// and the wave as its loot level (AFortGameStateZone::SetMissionRewardOverrideTag and SetMissionRewardLootLevelOverride,
// both stripped), and the RewardOverrides table picks Endurance_Select_Theater1-4 by the storm shield's difficulty row
// (Theater_Start_Outpost1, Theater_Normal_Outpost1, Theater_Hard_Outpost1, Theater_Nightmare_Outpost1). That loot tier
// group is Epic's server data; the client has an "Endurance Rewards" pack per zone (CardPack:ZCP_Endurance_T01-T04), so
// a run gives its zone's pack, one for every five waves begun (🟡 the count is Core's). The storm shield mission's own
// rewards stay as they are, where Epic's override took their place.
// Every player the gameserver ends the mission for is paid, a helper in another player's storm shield too, as Epic paid
// all its players: the zone is the played storm shield's, not the player's own.
const zoneOfRow = { start: 1, normal: 2, hard: 3, nightmare: 4 };
const wavesPerPack = 5;

// The last wave the earned badges name, 0 without an Endurance badge.
function lastWave(earnedBadgeData) {
  const waves = (Array.isArray(earnedBadgeData) ? earnedBadgeData : []).filter((badge) => badge?.count > 0)
    .map(({ templateId }) => Number(/^worlditem:endurancemode_badge_wave_(\d\d)$/i.exec(String(templateId ?? ""))?.[1] ?? 0));
  return Math.min(Math.max(0, ...waves), 30);
}

export function enduranceBadgeRewards(earnedBadgeData, difficultyRowName) {
  const zone = zoneOfRow[/^theater_([a-z]+)_outpost\d+$/i.exec(String(difficultyRowName ?? ""))?.[1].toLowerCase()];
  const wave = lastWave(earnedBadgeData);
  return zone && wave ? [{ templateId: `CardPack:zcp_endurance_t0${zone}`, quantity: Math.ceil(wave / wavesPerPack) }] : [];
}

// One payment a game session, kept in the profile: a mission end sent again, also after the player rejoined or the backend
// restarted, gives nothing more. mission is the session's (null when the session isn't known any more).
export function grantEnduranceRewards(session, earnedBadgeData, sessionId, mission) {
  const wave = lastWave(earnedBadgeData);
  if (!wave) return;
  const { profile } = session.profile("profile0");
  const [reward] = enduranceBadgeRewards(earnedBadgeData, mission?.missionDifficultyInfo?.rowName);
  if (!reward) {
    log("MCP", `Endurance wave ${wave}: no storm shield mission found for session ${sessionId}, no rewards`);
    return;
  }
  if (profile.coreEndurancePaid === sessionId) {
    log("MCP", `Endurance wave ${wave}: session ${sessionId} was paid already`);
    return;
  }
  profile.coreEndurancePaid = sessionId;
  grant(session, reward.templateId, reward.quantity, { packSource: "Mission" });
  log("MCP", `Endurance wave ${wave}: ${reward.templateId} x${reward.quantity}`);
}
