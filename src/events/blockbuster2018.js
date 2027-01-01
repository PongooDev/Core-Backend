import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { blockbuster2018, blockbuster2018Phase2, blockbuster2018Phase3, blockbuster2018Phase4, blockbuster2020, blockbuster2021, currentEventsConfig, hasEventEnded,
  isEventActive } from "./events.js";

export { blockbuster2018 };

// Blockbuster (4.0, CL-4039451; events.js blockbuster2018), Save the World's first Season 4 event: "Blockbuster Event -
// Part 1: Origin Story ... There are reports of a strange new husk lurking about harassing survivors and Ray has
// disappeared!", "Blockbuster Tickets can be found inside Upgrade and Daily Llamas, and earned by completing quests and
// defeating Miniboss mission alerts", "Blockbuster Llama is available in the Loot Tab ... Costs 500 Blockbuster Tickets",
// "Completing the first week of quests rewards a choice of one Legendary Ranged Weapon (Bald Eagle, Silenced Specter, or
// Crossbow)" and "Repeatable Quest to kill a miniboss that awards 50 Gold". Its tickets are
// AccountResource:EventCurrency_Blockbuster ("Blockbuster Tickets"), its gold AccountResource:EventCurrency_Scaling, which
// 4.0 renames "Gold" ("Gold no longer resets each season. Seasonal Gold has been renamed to Gold.") and caps at 5,000 (its
// MaxStackSize: "Gold caps at 5000").
export const blockbusterTickets = "AccountResource:eventcurrency_blockbuster";

// The Blockbuster Llama (CardPack_Event_2018_Blockbuster, "Guarantees at least one Epic or better limited time Military
// weapon or Hero!"), store/catalog.js.
export const blockbusterLlama = "CardPack:cardpack_event_2018_blockbuster";

// The event's quests nothing in 4.0's data grants (Epic's servers handed them out), granted at quest login while it runs:
// - Part 1's line, "Five quests and one Landmark Mission": Reactive_CometShards (11 comet shards, 250 tickets) leads to
//   Landmark_Comet (100 V-Bucks), then Reactive_Flyers, Reactive_Bees and Reactive_ChromeHuskData (250 tickets each),
//   and Reactive_RaySignal, the notes' choice of the Crossbow, the Bald Eagle or the Silenced Specter
//   (CardPack_Sniper_Crossbow / Pistol_HandCannon_DE / Assault_SMG_Silenced_Military_SR);
// - Hidden_WatchVideo counts the event's video (a hidden quest, no reward);
// - KillMiniBosses_Repeatable, the notes' repeatable Mini-Boss quest: 50 Gold, granting itself again.
// Hidden_EnableHusky waits for TestQuestBlockbuster2018 (100,000,000 Smasher kills, a test quest), so neither is given.
export const blockbusterQuests = [
  "blockbusterquest_2018_reactive_cometshards",
  "blockbusterquest_2018_hidden_watchvideo",
  "blockbusterquest_2018_killminibosses_repeatable"
];

// The later parts' first quests, which nothing in 4.4.2's and 4.5's data grants either, each handed out while its part's flag is on
// (4.4: Parts 2 and 3; 4.5: all). Which line is which part: the notes' and the heroes' (Landmark_Suit gives Carbide, Part 2's
// hero; Reactive_Rescue The Cloaked Star, Part 3's; Landmark_Meteor is the finale's), and 12.40's data, where each line's last
// quest grants the next line's first in this order (RaySignal Fans, Trodes Mayhem, PortaPottys Earthquakes).
// - Part 2: Hidden_1, done once Part 1's RaySignal is, whose hidden reward is Reactive_Fans;
// - Part 3: Reactive_Mayhem; Part 4: Reactive_Earthquakes. Neither asks for the part before (4.4.2's Trodes and PortaPottys end
//   their lines), so 🟡 a player gets both at once, as the parts opened by date.
// - Reactive_JulyFourth (4.5's data on: 11 in missions done, for both Stars and Stripes soldiers, HID_Commando_GunTough_M and
//   _F_4thJuly_SR, which nothing else in 4.5 gives): the other two Stars and Stripes heroes came to the Event Store on 4 July at
//   8pm ET (4.5's content update), so 🟡 the quest came with them. Core gives it from the build's first day, as 4.1's store week.
export const blockbusterPartQuests = [
  { flag: blockbuster2018Phase2, questId: "blockbusterquest_2018_hidden_1" },
  { flag: blockbuster2018Phase3, questId: "blockbusterquest_2018_reactive_mayhem" },
  { flag: blockbuster2018Phase4, questId: "blockbusterquest_2018_reactive_earthquakes" },
  { flag: blockbuster2018Phase4, questId: "blockbusterquest_2018_reactive_julyfourth" }
];

// The repeatable quests Update v4.20 (CL-4072250) adds with the Perk Recombobulator, for its materials: Fire, Nature and Water Husks (300 each, from
// Plankerton) pay 70 FIRE-UP!, AMP-UP! or FROST-UP!, 50 Mist Monsters and 10 caches 100 RE-PERK!, a Chrome Husky 25. Each grants itself again;
// nothing in 4.2's to 4.5's data grants the first. The notes name no event: 🟡 Core gives them with Blockbuster, whose names they carry, to
// 4.5, its last build. 5.0 has their Quests/Generic successors (events/cramsession2018.js); 12.40's Blockbuster is without them.
export const perkQuests2018 = ["killfirehusks", "killnaturehusks", "killwaterhusks", "killmistmonsters", "killchromehusky", "opencaches"]
  .map((name) => `blockbusterquest_2018_${name}_repeatable`);

// The requesting build's Blockbuster quests, when the event runs there: 4.0 to 4.5's run, or 12.40's (events/events.js
// blockbuster2020: the same starting quests in 12.40's data; Hidden_WatchVideo and KillMiniBosses_Repeatable are still there), whose
// one line needs no part's own start. 16.10's (blockbuster2021, Epic's Homebase Status Report of 30 March 2021) is 12.40's again.
export function blockbusterEventQuests() {
  const run2018 = isEventActive(blockbuster2018);
  if (!run2018 && !isEventActive(blockbuster2020) && !isEventActive(blockbuster2021)) return [];
  const parts = run2018 ? blockbusterPartQuests.filter(({ flag }) => isEventActive(flag)).map(({ questId }) => questId).concat(perkQuests2018) : [];
  return [...blockbusterQuests, ...parts].filter((questId) => getQuest(questId));
}

// "Miniboss Mission Alerts are more common during this event and award between 50 and 120 Blockbuster Tickets, scaled
// based on difficulty. These tickets are granted in addition to their normal rewards" (world/theaters.js): by the alert
// row's zone, Stonewood 50, Plankerton 70, Canny Valley 90, Twine Peaks 120 (🟡 Core's steps between the notes' ends).
const ticketsByZone = [50, 70, 90, 120];
export const miniBossTicketsFor = (zone) => ticketsByZone[Math.min(Math.max(zone, 1), ticketsByZone.length) - 1];

// "Blockbuster Tickets can be found inside Upgrade and Daily Llamas": an Upgrade Llama (CardPack_Bronze, one or ten)
// bought while the event runs also gives Blockbuster Tickets, 100 a llama (🟡 Core's, as 2.3's Storm Tickets and 2.5's
// Firecracker Tickets: Epic's loot tables held the amount; five llamas buy a Blockbuster Llama). Returns how many for
// count llamas, 0 for any other offer.
export const blockbusterTicketsPerUpgradeLlama = 100;
export function upgradeLlamaBlockbusterTickets(offer, count) {
  const upgradeLlama = offer.currencyType === "MtxCurrency" && offer.templateId.toLowerCase() === "cardpack:cardpack_bronze";
  return upgradeLlama && isEventActive(blockbuster2018) && getItem(blockbusterTickets) ? blockbusterTicketsPerUpgradeLlama * count : 0;
}

// Blockbuster ends with 5.0 (CL-4204761, CL-4214610; Update v5.00's notes: Blockbuster Tickets are converted to Blockbuster
// Llamas, one for every 500 tickets, plus one more for any leftover under 500, Core-Backend #300). So the first time an
// account loads on a build past Blockbuster (4.5's is its last, events/events.js) whose data still has the Blockbuster
// Llama, its tickets become unopened Blockbuster Llamas, one a 500 and one more for what is left over (roundUp, as Into the
// Storm's at 4.0), none lost (events/leftovers.js, which converts with roundUp: candyllamas.js imports this module through
// fortnitemares.js, so it can't be imported here). Not while the admin panel runs the event.
export const blockbusterTicketsPerLlama = 500;
export const blockbusterConversion = {
  run: "Blockbuster2018",
  due: () => currentEventsConfig()?.autoConvertCandy !== false && hasEventEnded(blockbuster2018) && !isEventActive(blockbuster2018),
  options: () => ({ currency: blockbusterTickets, perLlama: blockbusterTicketsPerLlama, llama: blockbusterLlama, label: "Blockbuster Tickets",
    llamaName: "Blockbuster Llama" }),
  roundUp: true
};
