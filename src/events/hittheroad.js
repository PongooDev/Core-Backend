import { currentBuild } from "../builds/context.js";
import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { findQuestItem } from "../profiles/quests.js";
import { grant } from "../profiles/progress.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { hitTheRoad, hitTheRoad2020, hitTheRoadFlag, hitTheRoadPhase, isEventActive, scheduleEventFlags } from "./events.js";
import { removeQuests } from "./quests.js";

export { hitTheRoad, hitTheRoad2020, hitTheRoadFlag, hitTheRoadPhase };

// Save the World's Hit the Road (10.00: Update v10.00, CL-7658179, 1 August 2019, and CL-7704164, which both play on;
// 10.10, CL-7955722; 10.20, CL-8456527; 10.30, CL-8569414; 10.31, CL-8723043; 10.40, CL-9380822; PongooDev/CoreV2#773), Season X's event, code name Mayday. Update v10.00: "Grab three other players
// and help Quinn get to the Radio Station to spin her Song of the Summer in this road trip adventure ... If the vehicle
// loses all of its health the road trip ends, but players earn rewards based on the number of objectives completed. You
// start the trip without your gear or supplies ... Unlike previous events, Hit the Road uses Power Levels instead of
// Storm Shield Defense progress to match players to the correct difficulty ... New event quests have also been added to
// give players a chance to earn even more Hit the Road tickets. Search everything you can for cassette tapes, helping
// Lars craft the perfect summer mix tape, and earning some Hit the Road event tickets."
// What the build ships and the backend serves:
// - the mission, MissionGen_Mayday (MissionInfo_Mayday, Mission_Mayday, Maps/Zones/Events/Mayday2018/Zone_Mayday_2018), in
//   a theater of its own (world/hittheroad.js), with its zones' Hit the Road Rewards packs (ZCP_Mayday_T01-T08,
//   cardpacks/contents.js) and the objectives' badges' tickets (maydayBadgeTickets);
// - the quest map's "Hit the Road" callout (QuestMap2's Season10AQuestData and QuestMapScreen: EventCalloutQuestFlag
//   EventFlag.Mayday);
// - the week's escort, EventFlag.Mayday.Quests.Phase1 to 10: Mission_Mayday's SetupWeeklyCharacter takes the first flag
//   of its WeeklyCharacterEventStringMap the seasonal event manager has active (IsEventFlagActive) as its CharacterSelect
//   (MaydayCharacters_List): Phase1 Quinn, 2 Crackshot, 3 Penny, 4 Cloaked Star, 5 Quinn Two, 6 Crackshot Final, 7 Penny
//   Final, 8 Cloaked Star Two, 9 Quinn Final, 10 Beatbot, the Fortnite Wiki's Hit the Road weeks 1 to 10 ("Escort Quinn",
//   "Escort Crackshot" ... "Escort Beat Bot", "Week N Only");
// - the event's quests (Quests/Events/Mayday2019, category LTR_Mayday2019), which nothing in the data grants.
// Its tickets are Road Trip's (AccountResource:EventCurrency_RoadTrip, renamed "Hit the Road Tickets" in 10.00's data).

export const hitTheRoadTickets = "AccountResource:eventcurrency_roadtrip";

// What the tickets buy (store/catalog.js): Update v10.00's "Legendary Troll Stash Event Llama is available. Cost: 1000 Hit
// the Road Tickets. Llamas now contain Cyberpunk Heroes and Vacuum Tube Weapon Schematics": CardPack_Jackpot_Event
// ("Legendary Troll Stash Llama", "Contains at least 8 definitely-not-stolen items", cardpacks/contents.js).
export const trollStashEventLlama = "CardPack:cardpack_jackpot_event";
export const trollStashEventLlamaPrice = 1000;
// 10.20's (CL-8456527) Rad Llama (CardPack_Event_2019_Season10, 10.10's "(TEMP) Placeholder Llama" named): Update v10.20's
// "The Rad Llama is now available! Contains 4 new Totally Rad Heroes and 5 Boombox Weapons. Cost: 500 Hit the Road Tickets"
// (cardpacks/contents.js).
export const radLlama = "CardPack:cardpack_event_2019_season10";
export const radLlamaPrice = 500;
export const radLlamaBuild = 8456527;

// Each phase's week on Season X's replay (store/itemshop.js seasonMoment): the season's first day, 1 August 2019, and a
// week each after it, the last to the season's end. 🟡 00:00 UTC on Thursdays (Epic's weekly 8 PM ET); the wiki gives the
// weeks' order, not their days.
export const hitTheRoadWeeks = Array.from({ length: 10 }, (_, index) => ({
  phase: index + 1, flag: hitTheRoadPhase(index + 1), from: Date.UTC(2019, 7, 1 + 7 * index) }));

// Hit the Road of 2020 (13.20, CL-13777676). Epic's Homebase Status Report of 30 June 2020: it "returns with weekly modifiers", one
// for each driver's first week and two stacked in the second rotation (hitTheRoadModifiers below). The weeks are the reports' (30 June, 21 July): Quinn from 3 July, 8 PM ET, Crackshot from the 10th, Penny the
// 17th, Cloaked Star the 24th, Quinn again the 31st, so a week each in 2019's order. 🟡 The ninth and tenth fall after Season 13's
// replay (27 August), on 14.00, whose own replay starts on that day in the eighth: Epic's report of 18 August has Cloaked Star's second
// run from 21 August and Quinn's third from the 28th. 🟡 No source gives its last day. Not served before 3 July on the replay.
export const hitTheRoad2020Build = 13777676;
export const hitTheRoadWeeks2020 = Array.from({ length: 10 }, (_, index) => ({
  phase: index + 1, flag: hitTheRoadPhase(index + 1), from: Date.UTC(2020, 6, 4 + 7 * index) }));
const isRun2020 = (changelist) => Number(changelist) >= hitTheRoad2020Build;
const season14Build = 14211474;

// Whether the requesting build runs 2019's Hit the Road (its llama, Event Store and storm alerts weren't 2020's).
export const hitTheRoad2019Active = () => !isRun2020(currentBuild()) && isEventActive(hitTheRoadFlag);

// Each week's modifiers: MaydayCharacterModifierData's row for its flag, the player's and the enemies'. 13.00's Mission_Mayday
// applied the row itself (ApplyPlayerModifiers on each pawn, EnemyModifiers in OnEncounterEnemySpawned); 13.20's calls neither
// any more and nothing else reads the table, and its paks add mission modifier icons (T-Icon-Modifier-Pos-Low-Gravity,
// T-Icon-Modifier-Super-Heroic). So they are served as the mission's own MissionModifiers, shown on its tile and registered
// by the zone from its details' ZoneModifiers (services/fortnite/world.js). 🟡 Inferred: no source shows Epic's reply. The rows'
// ValidPawnClasses (knockback and the health increases only on some husks) can't be said there; the items' own rules apply.
const modifiersByPhase = [
  ["gm_player_shieldbuff"],
  ["gm_player_onshielddestroyed_aoe"],
  ["gm_lowg", "gm_enemy_ondmgdealt_knockback"],
  ["gm_player_meleeswingspeed_buff", "gm_enemy_ricochet"],
  ["gm_player_shieldbuff", "gm_enemy_maxhealthincrease_minor"],
  ["gm_player_onshielddestroyed_aoe", "gm_enemy_hideonminimap", "gm_basehusk_ondeath_explode"],
  ["gm_player_lowgravity", "gm_enemy_ondmgdealt_knockback", "gm_enemy_knockbackresist"],
  ["gm_player_ondmgdealt_lifeleech", "gm_player_meleeswingspeed_buff", "gm_enemy_ondmgreceived_speedbuff", "gm_enemy_ricochet_major"],
  ["gm_player_shieldbuff", "gm_enemy_maxhealthincrease_major", "gm_enemy_ondeath_areaheal"],
  ["gm_player_shieldbuff", "gm_player_ondmgdealt_lifeleech", "gm_enemy_ondmgdealt_knockback", "gm_enemy_ondmgreceived_speedbuff",
    "gm_enemy_maxhealthincrease_minor"]
];
export function hitTheRoadModifiers(now = new Date()) {
  if (!isRun2020(currentBuild())) return [];
  return modifiersByPhase[hitTheRoadWeekNow(now).phase - 1].map((name) => `GameplayModifier:${name}`).filter((templateId) => getItem(templateId));
}

// The week the season's replay (Season X's, on 13.20 Season 13's, on 14.00 Season 14's) stands in now, the first before it starts. Reading the clock never
// starts the replay (as Spring 2019's chapters).
const replayMoment = (now, changelist) => withoutSeasonStartRecording(() => seasonMoment(now, null, Number(changelist) >= season14Build ? 14 : isRun2020(changelist) ? 13 : 10)).getTime();
export function hitTheRoadWeekNow(now = new Date(), changelist = currentBuild()) {
  const weeks = isRun2020(changelist) ? hitTheRoadWeeks2020 : hitTheRoadWeeks;
  const moment = replayMoment(now, changelist);
  return [...weeks].reverse().find(({ from }) => moment >= from) ?? weeks[0];
}

// Whether one of the events.js rows of Hit the Road is served now: each phase in its week, the others (EventFlag.Mayday and
// the alerts' flags) all along.
export const hitTheRoadFlagServed = (flag, now = new Date(), changelist = currentBuild()) =>
  !(isRun2020(changelist) && replayMoment(now, changelist) < hitTheRoadWeeks2020[0].from)
  && (!hitTheRoadWeeks.some((week) => week.flag === flag) || hitTheRoadWeekNow(now, changelist).flag === flag);
for (const name of [hitTheRoad, hitTheRoad2020]) scheduleEventFlags(name, (flag, changelist) => hitTheRoadFlagServed(flag, new Date(), changelist));

// The event's quests, given at quest login while it runs (the wiki's "General Quests ... available until the end of the
// Season"): the daily "Hit the Road" (maydayquest_2019_daily_complete, refreshHitTheRoadDaily), "Ultimate Guide" (every
// objective once), Eliminate Mist Monsters, Loot Chests, the two flawless runs (no damage to the vehicle, the second at
// Endgame difficulty: their banners) and the repeatable Epic Mixtape (25 cassette tapes, MaydayQuest_2019_Cassette, its
// hidden reward itself again).
// 10.20 (CL-8456527) adds two more: Update v10.20's "New Sound Wall Trap is available via the new Hit the Road Quest,
// 'Well-Traveled'" (MaydayQuest_2019_TruckTravel: 2,500 in the truck, Schematic:SID_Wall_Speaker_VR_T01) and
// MaydayQuest_2019_StrangeLands (a custom Hit the Road stat in a won mission; a choice of Mythic Ninja_Myth03 or
// Outlander_Myth02).
// 10.30 (CL-8569414) asks three won missions for StrangeLands instead of one: Update v10.30's "a special new quest to 'Hit
// the Road' courtesy of Lars and his love of all things musical", and its Ragnarok (Outlander_Myth02) and Bladestorm
// Enforcer (Ninja_Myth03) "Available from completing the 'Limited Edition' quest", the quest's two choices.
export const hitTheRoadQuests = [
  "maydayquest_2019_completesubmissions",
  "maydayquest_2019_killmistmonsters",
  "maydayquest_2019_lootchests",
  "maydayquest_2019_novehicledamage",
  "maydayquest_2019_novehicledamage_endgame",
  "maydayquest_2019_collectcasettes_repeatable",
  "maydayquest_2019_trucktravel",
  "maydayquest_2019_strangelands"
];
export const hitTheRoadDaily = "maydayquest_2019_daily_complete";

// The weekly escort quests (Quests/Events/Mayday2019/Weekly), each "Week N Only", by the character its stat names:
// MaydayQuest_2019_Complete_Week1 (complete_quinn1) in week 1, _Week4 (complete_crackshot1, Crackshot's first week, the
// wiki's week 2), 10.10's _Complete_Penny1 and _CloakedStar1 in weeks 3 and 4, and 10.20's _Complete_Quinn2 and
// _Crackshot2 in weeks 5 and 6 (Update v10.20's "Part 2 available starting August 28 at 8:00 PM Eastern Time", Content
// Update v10.20's "help Crackshot make his way to the Radio Station again"), and 10.30's _Complete_Penny2 and
// _CloakedStar2 in weeks 7 and 8 (Update v10.30's "Penny Hits the Road Part 2: This week, help Penny make her way to the
// Radio Station"), and 10.40's _Complete_Quinn3 and _Beatbot in weeks 9 and 10 (Update v10.40's "Quinn Hits the Road for the
// last time! This week, help Quinn make her last trek through the Strangelands en route to the Radio Station"; Beatbot's
// three runs pay the Hit the Road loading screen, LSID_STW001_HitTheRoad). Earlier builds' data has neither quest.
export const hitTheRoadWeeklyQuests = [
  { phase: 1, questId: "maydayquest_2019_complete_week1" },
  { phase: 2, questId: "maydayquest_2019_complete_week4" },
  { phase: 3, questId: "maydayquest_2019_complete_penny1" },
  { phase: 4, questId: "maydayquest_2019_complete_cloakedstar1" },
  { phase: 5, questId: "maydayquest_2019_complete_quinn2" },
  { phase: 6, questId: "maydayquest_2019_complete_crackshot2" },
  { phase: 7, questId: "maydayquest_2019_complete_penny2" },
  { phase: 8, questId: "maydayquest_2019_complete_cloakedstar2" },
  { phase: 9, questId: "maydayquest_2019_complete_quinn3" },
  { phase: 10, questId: "maydayquest_2019_complete_beatbot" }
];

export function hitTheRoadEventQuests(now = new Date()) {
  if (!isEventActive(hitTheRoadFlag)) return [];
  const { phase } = hitTheRoadWeekNow(now);
  return [...hitTheRoadQuests, ...hitTheRoadWeeklyQuests.filter((week) => week.phase === phase).map(({ questId }) => questId)]
    .filter((questId) => getQuest(questId));
}

// The daily quest, one a UTC day: the day before's goes, finished or not, and the day's is given (🟡 the wiki's "Hit the
// Road (Daily)"; its quest is an Optional one, so Epic's servers handed out each day's).
export function refreshHitTheRoadDaily(session, now = new Date()) {
  if (!isEventActive(hitTheRoadFlag) || !getQuest(hitTheRoadDaily)) return;
  const tracker = session.profile("profile0");
  const day = now.toISOString().slice(0, 10);
  const held = findQuestItem(tracker.profile, hitTheRoadDaily);
  if (held && (tracker.profile.coreHitTheRoadDay ?? "") === day) return;
  if (held) removeQuests(tracker, (item) => item.templateId.toLowerCase() === `quest:${hitTheRoadDaily}`);
  grant(session, `Quest:${hitTheRoadDaily}`, 1);
  tracker.profile.coreHitTheRoadDay = day;
}

// The objectives' badges (WorldItem:Mayday_Badge_*, "Hit the Road - Bridge Out Completed" ... "Radio Station Completed",
// the mission's GrantRewardBadge as each objective and the final defense are won), the notes' "rewards based on the
// number of objectives completed". No badge carries a reward in the data (Epic's servers gave them), so Core's (🟡):
// ticketsPerObjective Hit the Road Tickets for each objective and twice that for reaching the radio station.
export const ticketsPerObjective = 50;
const isMaydayBadge = (templateId) => /^worlditem:mayday_badge_[a-z]+$/i.test(templateId ?? "");
export function maydayBadgeTickets(templateId, count) {
  if (!isMaydayBadge(templateId) || !getItem(hitTheRoadTickets)) return [];
  const each = /_radiostation$/i.test(templateId) ? 2 * ticketsPerObjective : ticketsPerObjective;
  return [{ templateId: hitTheRoadTickets, quantity: each * count }];
}
