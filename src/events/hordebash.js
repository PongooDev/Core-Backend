import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { currentEventsConfig, hasEventEnded, hordeBash, isEventActive } from "./events.js";

export { hordeBash };

// Horde Bash (1.7, October 2017), Save the World's first run of Challenge the Horde. Its sources are Epic's posts "Horde Bash Update -
// 1.7 Patch Notes", "1.7.1 Patch Notes" and "The Fortnitemares Update Arrives This Week" (20 October 2017), and 1.7.2's own data
// (CL-3700114), the one build Core has of it. It opened on 5 October and left on 26 October 2017 at 4 AM ET, with 1.8.
// - The horde theater and its alerts are world/horde.js's; what an alert gives is hordeBashAlertRewards.
// - Scavenger Tickets (EventCurrency_Scavenger) come from the event's quests and the Horde alerts, and buy the Scavenger Choice Llama
//   (CardPack_Event_Scavenger), 1,000 of them in the Loot tab (store/catalog.js, cardpacks/contents.js).
export const scavengerTickets = "AccountResource:eventcurrency_scavenger";
export const scavengerLlama = "CardPack:cardpack_event_scavenger";
export const scavengerLlamaPrice = 1000;

// The event's quests nothing in 1.7.2's data grants (Epic's servers handed them out), granted at quest login while it runs:
// - HordeQuest_HordeUnlock (the Horde Skill Tree's first node, T1_Horde_99587FCCD), whose hidden rewards lead to HordeQuest_BuildBase and
//   the 27 HordeQuest_Progression ones, Stonewood_1 to Twine_13 (the notes: 25+ quests), a Scavenger weapon to choose at
//   Stonewood_4, a Legendary Scavenger hero at Canny_5.
// - The Scavenger quests (the notes: 20+): Die, Husks, Die! (ten stages), Perpetual Storms (it grants itself again), the four Mission
//   Alert! ones (an Epic Scavenger hero each), the collection book's two, the Scavenger weapons' two, the expeditions' and the llama's.
// - ReactiveQuest_Scavenger_1 (Post Apocalyptic Warfare), which leads to Scavenged Parts and its Scavenger weapon to choose. (Best guess:
//   named and paid for as the event's, but no source says when Epic gave it.)
// Not given: ScavengerQuest_ExploreZone, _Safes and _TreasureChests 1 to 10 and _CompleteAllStages, which have no title in 1.7.2's
// data: the notes name none of them.
export const hordeBashQuests = [
  "hordequest_hordeunlock",
  "scavengerquest_killhusks_1",
  "scavengerquest_completestormzones",
  "scavengerquest_missionalert_soldier",
  "scavengerquest_missionalert_constructor",
  "scavengerquest_missionalert_ninja",
  "scavengerquest_missionalert_outlander",
  "scavengerquest_levelup_scavenger",
  "scavengerquest_levelup_collection_1",
  "scavengerquest_completeexpeditions",
  "scavengerquest_purchasellama",
  "reactivequest_scavenger_1"
];

export const hordeBashEventQuests = () => (isEventActive(hordeBash) ? hordeBashQuests.filter((questId) => getQuest(questId)) : []);

// The notes: a finished Horde Challenge gives Scavenger Tickets and Horde Skill Points up to six times every 24 hours (HordeCategory's
// quota of 6, repeatable, in 1.7.2's MissionAlertCategories), more tickets for a harder zone. No shipped table has the
// amounts (🟡 Core's): 10 tickets a tile difficulty, as the Storm Tickets that buy a 1,000 ticket llama (world/theaters.js
// stormTicketsFor), so 50 in the first zone and 320 in the last, and two of the zone's points, as 5.0's alerts.
export const hordeBashTicketsFor = (difficulty) => 10 * Math.max(1, difficulty ?? 1);

// At the event's end every 1,000 unspent Scavenger Tickets became a Scavenger Llama in the loot tab, and what was left under 1,000 was
// lost (the post of 20 October 2017): so on the first build past the event an account loads on
// (events/leftovers.js).
export const scavengerConversion = {
  run: "HordeBash2017",
  due: () => currentEventsConfig()?.autoConvertCandy !== false && hasEventEnded(hordeBash) && !isEventActive(hordeBash),
  options: () => ({ currency: scavengerTickets, perLlama: scavengerLlamaPrice, llama: scavengerLlama, label: "Scavenger Tickets",
    llamaName: "Scavenger Choice Llama" })
};

// Whether the requesting build's horde is Horde Bash's: its data has Scavenger Tickets and not yet Road Trip's.
export const hasHordeBashRewards = () => Boolean(getItem(scavengerTickets)) && !getItem("AccountResource:eventcurrency_roadtrip");
