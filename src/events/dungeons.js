import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { grant } from "../profiles/progress.js";
import { findQuestItem, isDone } from "../profiles/quests.js";
import { candy } from "./fortnitemares.js";
import { currentBuild } from "../builds/context.js";
import { outWithBuild } from "../builds/detect.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { dungeons2020, dungeonsAutumn2020, dungeonsFlag, dungeonsSpring2021, isEventActive, scheduleEventFlags } from "./events.js";
import { removeQuests } from "./quests.js";

export { dungeons2020, dungeonsAutumn2020, dungeonsFlag, dungeonsSpring2021 };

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
// 12.30 (CL-12624643, Update v12.30, 31 March 2020): the Dungeons return on 3 April 2020 (the Fortnite Wiki's v12.30), with QuestMap2's
// StarlightQuestData callout (EventFlag.Starlight), 11.20's four dungeons and quests, and new to 12.30 a melee-only Crypts
// (MissionGen_Starlight_D1_Melee and _Melee_Timed, StarlightQuest_Complete_Melee_D1) and ZCP_StarlightPL5_T01, the 5-power
// Dungeon Rewards pack (world/dungeons.js). The quests pay AccountResource:Campaign_Event_Currency, the Adventure Tickets
// (profiles/progress.js), which buy the Pirate Llama (store/catalog.js). On from 3 April 2020 on Season 12's replay (🟡 the hour
// isn't recorded: 00:00 UTC) to the rest of 12.30, and on 12.40 (events/events.js). 🟡 The melee and timed runs aren't in Core's
// theater, as 11.30's timed ones.
export const dungeons2020From = "2020-04-03T00:00:00.000Z";
// 12.30's Pirate Llama (store/catalog.js, cardpacks/contents.js): CardPack_Event_Persistent_Pirate ("Guarantees at least one Epic or
// better limited time Flintlock weapon or Pirate hero!"), 500 Adventure Tickets (the Fortnite Wiki's v12.30), while the Dungeons run.
export const persistentPirateLlama = "CardPack:cardpack_event_persistent_pirate";
export const persistentPirateLlamaPrice = 500;
export const adventureTickets = "AccountResource:eventcurrency_adventure";
// From 12.30's earlier CL-12493283 (Core-Launcher #32), which plays on CL-12624643's data.
export const persistentPirateLlamaBuild = 12493283;
// Whether what ran until the Dungeons (Epic's reports of February and March 2020: "April 3 at 7PM ET", 8 PM in March's) still does: on the
// builds before 12.30 throughout, on 12.30 to 4 April, 00:00 UTC, on Season 12's replay.
const beforeDungeons2020End = "2020-04-04T00:00:00.000Z";
export const beforeDungeons2020 = () => Number(currentBuild()) < persistentPirateLlamaBuild
  || withoutSeasonStartRecording(() => seasonMoment(new Date(), null, 12)).getTime() < Date.parse(beforeDungeons2020End);
scheduleEventFlags(dungeons2020, () => outWithBuild(currentBuild(), dungeons2020From)
  || withoutSeasonStartRecording(() => seasonMoment(new Date(), null, 12)).getTime() >= Date.parse(dungeons2020From));
// On 14.00 (CL-14211474) they return with that year's Fortnitemares: Epic's Homebase Status Report of 3 September 2020 has them open on
// 4 September, 8 PM ET, paying Candy, and the Fortnitemares Llama with them (CardPack_Event_Persistent_Fortnitemares, 500 Candy). 🟡 On to
// the end of Season 14's replay (Epic's Fortnitemares ended on 20 November), and on 14.10 (CL-14312695), 14.20 (CL-14354056), 14.30 (CL-14456520) and 14.40 (CL-14550713), which came out after that day, throughout.
export const dungeonsAutumn2020From = "2020-09-05T00:00:00.000Z";
export const persistentFortnitemaresLlama = "CardPack:cardpack_event_persistent_fortnitemares";
export const persistentFortnitemaresLlamaPrice = 500;
scheduleEventFlags(dungeonsAutumn2020, () => outWithBuild(currentBuild(), dungeonsAutumn2020From)
  || withoutSeasonStartRecording(() => seasonMoment(new Date(), null, 14)).getTime() >= Date.parse(dungeonsAutumn2020From));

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
