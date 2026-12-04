import { currentBuild } from "../builds/context.js";
import { outWithBuild } from "../builds/detect.js";
import { getQuest } from "../gamedata/quests.js";
import { grant } from "../profiles/progress.js";
import { findQuestItem } from "../profiles/quests.js";
import { seasonMoment, withoutSeasonStartRecording } from "../store/itemshop.js";
import { currentEventsConfig, hexsylvania2019, isEventActive, scheduleEventFlags, season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4,
  stormKingLandmark } from "./events.js";
import { removeQuests } from "./quests.js";

export { hexsylvania2019, season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4, stormKingLandmark };

// Save the World's Fortnitemares 2019 on 11.10 (CL-9901083, Update v11.10, 29 October 2019), beside 11.01's The Door to
// Darkness (events/doortodarkness.js, EventFlag.Season11.Fortnitemares.Quests.Phase1). Each is a callout of 11.10's quest map
// (UI/Frontend/QuestMap/QuestMap2, EventCalloutQuestFlag) with its pages' QuestEventFlag the same:
// - WOLFY BUSINESS (Season11BQuestData, Phase2), Update v11.10's "Fortnitemares Questline - Therewolf": seven quests
//   (Quests/Events/Halloween2019/Season_11B, category LTE_Season11B) from S11_Fetch_Quest_B1 ("Where Wolf?") to
//   S11_Fetch_Quest_B7 ("Get Packing");
// - BLADEY ACRES (Season11CQuestData, Phase3), Content Update v11.10's "Summer Camp": S11_Destroy_Quest_C1 to
//   S11_ReactiveKill_Quest_C7, the sixth paying the Brood Slicer;
// - MATCH MAKER (Season11DQuestData, Phase4), the week after's: S11_GatherCollect_Quest_D1 to S11_Fetch_Quest_D7, the sixth
//   paying "Arleen" Izza. 11.11 (12 November) is the build Epic ran it on; 11.10's paks have all of it;
// - KING OF MONSTERS (Season11StormKingQuestData, EventFlag.StormKing.Landmark), Update v11.10's "Storm King breaks out of Canny
//   Valley! He's back.. And in training": the Storm King's missions (world/stormking.js) and their daily quest.
// Each line's quests grant the next as a hidden reward and nothing in the data grants the first, so the quest login does.
// Where they are played is world/hauntedhotel.js's.
//
// "Get Packing" pays in 11.10's QuestRewards a choice of four Fortnitemares heroes (Bloodfinder A.C., Catstructor Penny, Skull
// Ranger Ramirez, Swift Shuriken Llamurai), and its quest map page (Season11BCosmetics) shows those four cards, so that is
// what it gives. The Fortnite Wiki has Dire as its reward since 30 October 2019, but that is the later Hexsylvania venture's: it
// also has Raven as Bury the Hatchet's since 6 November 2019, which in 11.10's data pays the Brood Slicer, while Epic's Beats
// of the Week of 12 November 2019 has Raven in the Event Store. Dire (Update v11.10's "Dire Returns") is the Event Store's
// (store/eventstore.js), as in 2018.
//
// The days, on Season 11's replay (store/itemshop.js seasonMoment): the Wolfy line and the Storm King are 11.10's own, so on
// from its start (null); Bladey Acres and Match Maker with the week's store, Epic's Beats of the Week of 5 and 12 November 2019:
// 6 and 13 November, 7 PM ET. 11.11 (CL-10082788, 13 November) came with Bladey Acres running and Match Maker that evening, so all
// four are on there from its start (outWithBuild). They left in v11.30 (Homebase Status Report, 26 November 2019), after both.
export const hexsylvania2019Phases = [
  { flag: season11Fortnitemares2, from: null },
  { flag: stormKingLandmark, from: null },
  { flag: season11Fortnitemares3, from: "2019-11-07T00:00:00.000Z" },
  { flag: season11Fortnitemares4, from: "2019-11-14T00:00:00.000Z" }
];

// The events config's hexsylvania2019 (the admin panel's card): "dates" (the default), "on" (every line at once) or "off".
export const hexsylvania2019Modes = ["dates", "on", "off"];
export const defaultHexsylvania2019 = "dates";
export const sanitizeHexsylvania2019 = (value, current = defaultHexsylvania2019) =>
  (typeof value === "string" && hexsylvania2019Modes.includes(value.trim().toLowerCase()) ? value.trim().toLowerCase() : current);

// Reading the clock never starts the replay (as Spring 2019's chapters).
export function hexsylvania2019FlagServed(flag, now = new Date(), config = currentEventsConfig()) {
  const phase = hexsylvania2019Phases.find((candidate) => candidate.flag === flag);
  const mode = sanitizeHexsylvania2019(config?.hexsylvania2019);
  if (!phase || mode === "off") return false;
  return mode === "on" || phase.from === null || outWithBuild(currentBuild(), phase.from)
    || withoutSeasonStartRecording(() => seasonMoment(now, null, 11)).getTime() >= Date.parse(phase.from);
}
scheduleEventFlags(hexsylvania2019, (flag) => hexsylvania2019FlagServed(flag));

export const wolfyBusinessQuests = ["s11_fetch_quest_b1"];
export const bladeyAcresQuests = ["s11_destroy_quest_c1"];
export const matchMakerQuests = ["s11_gathercollect_quest_d1"];
const lines = [[season11Fortnitemares2, wolfyBusinessQuests], [season11Fortnitemares3, bladeyAcresQuests], [season11Fortnitemares4, matchMakerQuests]];

export const hexsylvania2019EventQuests = () => lines.flatMap(([flag, quests]) => (isEventActive(flag) ? quests : [])).filter((questId) => getQuest(questId));

// The Storm King's daily quest ("Kingslayer", StormKing_Daily_Landmark_Bossfight, category StormKingDailies "Storm King: Daily
// Challenges": 250 Candy and 100 Gold for any Storm King mission, Stat.Mission.Primary.Landmark.BossFight), one a UTC day as Hit
// the Road's (events/hittheroad.js): the day before's goes, unless it is done and its reward still waits.
export const stormKingDaily = "stormking_daily_landmark_bossfight";
export function refreshStormKingDaily(session, now = new Date()) {
  if (!isEventActive(stormKingLandmark) || !getQuest(stormKingDaily)) return;
  const tracker = session.profile("profile0");
  const day = now.toISOString().slice(0, 10);
  const held = findQuestItem(tracker.profile, stormKingDaily);
  if (held && ((tracker.profile.coreStormKingDay ?? "") === day || tracker.profile.items[held].attributes.quest_state === "Completed")) return;
  if (held) removeQuests(tracker, (item) => item.templateId.toLowerCase() === `quest:${stormKingDaily}`);
  grant(session, `Quest:${stormKingDaily}`, 1);
  tracker.profile.coreStormKingDay = day;
}

// 11.10's llama (store/catalog.js, cardpacks/contents.js): "Fortnitemares Llama: Contains old fan favorites and a new weapon
// set! Cost 500 event tickets. (Note: This replaces the Wild West Llama)" (Update v11.10), CardPack_Event_2019_Season11, for the
// season's tickets, Candy.
export const fortnitemaresLlama2019 = "CardPack:cardpack_event_2019_season11";
export const fortnitemaresLlama2019Price = 500;
