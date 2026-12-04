import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { grant } from "../profiles/progress.js";
import { findQuestItem, isDone } from "../profiles/quests.js";
import { candy } from "./fortnitemares.js";
import { dungeonsFlag, isEventActive } from "./events.js";
import { removeQuests } from "./quests.js";

export { dungeonsFlag };

// Save the World's Dungeons (11.20, CL-10297577, Update v11.20, 20 November 2019), code name Starlight. 11.20 ships:
// - the four dungeons, MissionGen_Starlight_D1 ("The Crypts"), _D2 ("Inferno"), _D3 ("The Grotto") and _D4 ("The Labyrinth"), in a
//   theater of their own (world/dungeons.js), with their zones' Dungeon Rewards packs (ZCP_Starlight*, cardpacks/contents.js);
// - the quest map's DUNGEONS callout (Season11StarlightQuestData: EventCalloutQuestFlag EventFlag.Starlight, once
//   OutpostQuest_T1_L1 is done);
// - the quests (Quests/Events/Starlight, category LTE_Starlight): each dungeon's three (the first opens the next dungeon's first as a
//   hidden reward; the second pays Swamp Knight, a Black Metal weapon of three, Mermonster Ken and the Husk Grinder), the four classes',
//   the traps', rifts', crystals', mimics' and the repeatable urns' and Mini-Bosses', all four dungeons and all four at 140, the
//   dailies and "Complete 3, 6, 10 Daily Dungeon quests". Nothing in the data grants the first ones, so the quest login does.
// 11.11's data has the first two dungeons' half-made quests and no flag for them, and isn't served any.
// The keys are the run's own (never persisted); the coins come back as badges worth 12 Gold each (MissionBadge_Coins_01 to _25, "12
// Gold" to "300 Gold": ZCP_Starlight_Coins1 to 25), which the gameserver reports with the others (profiles/badges.js).
export const dungeonsQuests = [
  "starlightquest_complete_d1_a", "starlightquest_dungeoneer_soldier", "starlightquest_traptrial", "starlightquest_finitespawners",
  "starlightquest_destructiblespawners", "starlightquest_kill_mimics", "starlightquest_kill_minibosses", "starlightquest_destroy_urns",
  "starlightquest_complete_all", "starlightquest_complete_all_hard",
  "starlightquest_complete_dailies_1", "starlightquest_complete_dailies_2", "starlightquest_complete_dailies_3",
  ...[1, 2, 3, 4].map((n) => `starlightquest_complete_d${n}_hard_hidden`)
];
export const dungeonsEventQuests = () => (isEventActive(dungeonsFlag) ? dungeonsQuests.filter((questId) => getQuest(questId)) : []);

// The daily quest ("Note: This is a daily quest.", 200 Candy and 150 Gold), one a UTC day as the Storm King's: a dungeon a day in turn
// among those the player has opened (🟡 how Epic's servers chose isn't in the data). One that is done and not collected stays.
export const dungeonsDailies = [1, 2, 3, 4].map((n) => `starlightquest_daily_complete_d${n}`);
const opened = (profile, n) => {
  if (n === 1) return true;
  const before = findQuestItem(profile, `starlightquest_complete_d${n - 1}_a`);
  return Boolean(before) && isDone(profile.items[before]);
};
export function refreshDungeonsDaily(session, now = new Date()) {
  if (!isEventActive(dungeonsFlag) || !getQuest(dungeonsDailies[0])) return;
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  const day = now.toISOString().slice(0, 10);
  const held = Object.values(profile.items).filter(({ templateId }) => dungeonsDailies.includes(String(templateId).split(":")[1]?.toLowerCase()));
  if (held.some(({ attributes }) => attributes.quest_state === "Completed") || (held.length && profile.coreDungeonsDay === day)) return;
  removeQuests(tracker, ({ templateId }) => dungeonsDailies.includes(String(templateId).split(":")[1]?.toLowerCase()));
  const open = dungeonsDailies.filter((questId, index) => opened(profile, index + 1));
  grant(session, `Quest:${open[Math.floor(now.getTime() / 86_400_000) % open.length]}`, 1);
  profile.coreDungeonsDay = day;
}

// The rows of "Complete 3 Daily Dungeon quests" and the two after it (ObjectiveStatTable, QuestComplete) name the Crypts' daily alone;
// every dungeon's counts, as their text says (profiles/progress.js).
export const isDungeonsDaily = (questId) => dungeonsDailies.includes(String(questId).toLowerCase());

// The floors', boss's and keys' badges (WorldItem:Starlight_Badge_*: "Upper Floors Completed" ... "Dungeon Boss Defeated",
// "Keymaster Completed", "Speedrun") carry no reward in the data, so Core's (🟡), as Hit the Road's: 25 Candy each, the boss's twice.
export function dungeonsBadgeCandy(templateId, count) {
  const badge = /^worlditem:starlight_badge_([a-z]+)$/i.exec(templateId ?? "")?.[1]?.toLowerCase();
  return badge && getItem(candy) ? [{ templateId: candy, quantity: 25 * (badge === "dungeonboss" ? 2 : 1) * count }] : [];
}
