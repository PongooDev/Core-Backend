import { currentBuild } from "../builds/context.js";
import { anniversary2019BR, birthdayBattleBus, birthdayBattleBus2nd, birthdayBattleBus3rd, starkBattleBus, starkBattleBus2, starkBattleBus3, currentEventsConfig, eventsActiveUntil, halloweenBattleBus, holidayDecor710,
  seasonalEventsOn, winterBattleBus, worldCupBattleBus } from "./events.js";
import { helipadBus3Event } from "./datedflags.js";
import { season4Overrides } from "./season4flags.js";

// The Battle Bus a match flies (Core-Backend #458). An event bus is an AthenaSeasonalDecorEvent (Items/Events/Athena's
// BR_Decor_*Bus) with a BattleBusOverride (its BBID_ item), on while its RequiredEventTag is among the calendar's
// client-events flags; with none on the match flies the standard bus (BBID_DefaultBus). Only one override flies, so the
// admin panel's Battle Bus card for a build picks one: Epic's dates (the build's own flags, the default), the standard bus,
// or one of the event buses the build's paks hold (the flag scans of events/events.js and events/season4flags.js):
// - 1.11 and 2.1: BR_Decor_WinterBus (EventFlag.WinterBattleBus, Winterfest 2017's);
// - 5.10 to 6.00: BR_Decor_BirthdayBus (EventFlag.BirthdayBattleBus, 5.10's 1st Birthday; 6.01's paks drop it);
// - 6.20 to 7.40: BR_Decor_HalloweenBus (EventFlag.HalloweenBattleBus, 6.20's and 6.21's Fortnitemares), and on 7.00 1.11's
//   EventFlag.WinterBattleBus again, on 7.10 BR_Decor_WinterBus under TopSecret (events/holidaydecor.js: the same flag
//   turns BR_Decor_SupplyDropHoliday on, so the holiday supply drops go with it);
// - 9.41: BR_Decor_WorldCupBus (EventFlag.WorldCupBattleBus) and BR_Decor_BirthdayBus_2nd (EventFlag.BirthdayBattleBus2nd);
// - 14.20: BR_Decor_BirthdayBus_3rd (EventFlag.BirthdayBattleBus3rd), served with the 3rd Birthday (events/birthday1420.js), and BR_Decor_BusUpgrade1
//   (EventFlag.BusUpgrade1), served from 10 October 2020 (events/datedflags.js starkHangar1420);
// - 14.30 to 14.50: the same two. The improved bus flies on all of it: its hangar and its Helicarrier have that bus built in.
// - 14.50 also has BR_Decor_BusUpgrade2 (EventFlag.BusUpgrade2), the bus's second stage. Nothing else in 14.50 shows it (Apollo_7x12_SLC_Hangar_b still has
//   the first), so it is only the admin's choice;
// - 14.60 has all three. Its Helicarrier shows the first on the helipad, and the third during BBMS3 (events/datedflags.js starkBus1460, from its day); the
//   one that flies goes with it. The second stays the admin's choice;
// - 14.20 to 14.60 also hold BR_Decor_HalloweenBus (EventFlag.HalloweenBattleBus, BBID_HalloweenBus with B_BattleBus_Halloween and the Fortnitemares
//   bus music). No record of it flying at Fortnitemares 2020 was found (the improved bus was on by then), so no date serves it: the admin's choice (#600).
// - 15.00 has 14.60's assets. Season 5 starts with the standard bus again, the rest are the admin's choice.
// Applied to the calendar's client-events (services/fortnite/calendar.js), in the Automatic mode with the seasonal events
// on, as the switches are (events/season4flags.js).
const standard = { id: "standard", label: "The standard Battle Bus", flag: null };
const winter = { id: "winter", label: "The holiday Battle Bus (BR_Decor_WinterBus)", flag: winterBattleBus };
const birthday = { id: "birthday", label: "The birthday Battle Bus (BR_Decor_BirthdayBus)", flag: birthdayBattleBus };
const halloween = { id: "halloween", label: "The Halloween Battle Bus (BR_Decor_HalloweenBus)", flag: halloweenBattleBus };
const holiday710 = { id: "holiday", label: "The holiday Battle Bus and supply drops (BR_Decor_WinterBus)", flag: holidayDecor710 };
const worldCup = { id: "worldCup", label: "The World Cup Battle Bus (BR_Decor_WorldCupBus)", flag: worldCupBattleBus };
const birthday2nd = { id: "birthday2nd", label: "The 2nd Birthday Battle Bus (BR_Decor_BirthdayBus_2nd)", flag: birthdayBattleBus2nd };
const stark = { id: "stark", label: "Tony Stark's Battle Bus (BR_Decor_BusUpgrade1)", flag: starkBattleBus };
const stark2 = { id: "stark2", label: "Tony Stark's Battle Bus, second stage (BR_Decor_BusUpgrade2)", flag: starkBattleBus2 };
// with: what else the calendar has on with it.
const stark3 = { id: "stark3", label: "Tony Stark's Battle Bus, third stage (BR_Decor_BusUpgrade3)", flag: starkBattleBus3, with: [helipadBus3Event] };
const birthday3rd = { id: "birthday3rd", label: "The 3rd Birthday Battle Bus (BR_Decor_BirthdayBus_3rd)", flag: birthdayBattleBus3rd };

// 9.41's own: the World Cup bus from Update v9.41 (23 July 2019) and the birthday bus with the 2nd Birthday (Epic switched
// EventFlag.BirthdayBattleBus2nd on with EventFlag.Anniversary2019_BR in the 25 July hotfix, events/birthday941.js), so the
// birthday bus flies while the birthday's flag is served (its dates, the admin's times or its switch) and the World Cup bus
// otherwise. 🟡 Epic's days for the buses aren't recorded; each bus's own switch still turns it on or off.
function epicBus941(events, changelist, config) {
  const { on, off } = season4Overrides(changelist, config);
  const birthdayOn = on.includes(birthdayBattleBus2nd)
    || (!off.includes(birthdayBattleBus2nd) && events.some(({ eventType }) => eventType === anniversary2019BR));
  if (birthdayOn) {
    const since = events.find(({ eventType }) => eventType === anniversary2019BR);
    const rest = events.filter(({ eventType }) => eventType !== worldCupBattleBus && eventType !== birthdayBattleBus2nd);
    return [...rest, since ? { ...since, eventType: birthdayBattleBus2nd } : { eventType: birthdayBattleBus2nd, activeUntil: eventsActiveUntil }];
  }
  const rest = events.filter(({ eventType }) => eventType !== birthdayBattleBus2nd && eventType !== worldCupBattleBus);
  return off.includes(worldCupBattleBus) ? rest : [...rest, { eventType: worldCupBattleBus, activeUntil: eventsActiveUntil }];
}

// 14.30's to 14.60's: the improved bus, unless its own switch turns it off; 14.60's third stage in its place from its day.
function epicBus1430(events, changelist, config) {
  if (season4Overrides(changelist, config).off.includes(starkBattleBus) || events.some(({ eventType }) => [starkBattleBus, starkBattleBus3].includes(eventType))) return events;
  return [...events, { eventType: starkBattleBus, activeUntil: eventsActiveUntil }];
}

// Each card's builds (inclusive changelist ranges), its buses and the events config's battleBus key.
export const battleBusGroups = [
  { id: "winter2017", ranges: [[3807424, 3825894]], buses: [standard, winter] },
  { id: "birthday2018", ranges: [[4225813, 4402180]], buses: [standard, birthday] },
  { id: "season6", ranges: [[4497486, 4573279]], buses: [standard, halloween] },
  { id: "build700", ranges: [[4629139, 4629139]], buses: [standard, halloween, winter] },
  { id: "build710", ranges: [[4667333, 4667333]], buses: [standard, halloween, holiday710] },
  { id: "season7", ranges: [[4727874, 5046157]], buses: [standard, halloween] },
  { id: "build941", ranges: [[7609292, 7609292]], buses: [standard, worldCup, birthday2nd], epic: epicBus941 },
  { id: "build1420", ranges: [[14354056, 14354056]], buses: [standard, stark, birthday3rd, halloween] },
  { id: "build1430", ranges: [[14456520, 14550713]], buses: [standard, stark, birthday3rd, halloween], epic: epicBus1430 },
  { id: "build1450", ranges: [[14643651, 14643651]], buses: [standard, stark, stark2, birthday3rd, halloween], epic: epicBus1430 },
  { id: "build1460", ranges: [[14786821, 14786821]], buses: [standard, stark, stark2, stark3, birthday3rd, halloween], epic: epicBus1430 },
  { id: "build1500", ranges: [[14835335, 15913292]], buses: [standard, stark, stark2, stark3, birthday3rd, halloween] }
];

export const battleBusGroupOf = (changelist) => {
  const number = Number(changelist);
  return Number.isInteger(number) ? battleBusGroups.find(({ ranges }) => ranges.some(([first, last]) => number >= first && number <= last)) : undefined;
};
export const battleBusModes = (group) => ["dates", ...group.buses.map(({ id }) => id)];

// The events config's battleBus: {group id: "dates" | a bus id of that group}; "dates" or null removes the group's.
export const defaultBattleBus = {};
export function sanitizeBattleBus(value, current = defaultBattleBus) {
  const result = {};
  for (const [id, choice] of Object.entries(current && typeof current === "object" ? current : {})) {
    const group = battleBusGroups.find((entry) => entry.id === id);
    if (group && choice !== "dates" && battleBusModes(group).includes(choice)) result[id] = choice;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const [id, choice] of Object.entries(value)) {
    const group = battleBusGroups.find((entry) => entry.id === id);
    if (!group) continue;
    if (choice === "dates" || choice === null) delete result[id];
    else if (battleBusModes(group).includes(choice)) result[id] = choice;
  }
  return result;
}

export const battleBusChoice = (group, config = currentEventsConfig()) => sanitizeBattleBus(config?.battleBus)[group.id] ?? "dates";

// The calendar's events ([{eventType, activeUntil, activeSince?}]) with the build's Battle Bus: unchanged on a build without
// a card, outside the Automatic mode or with the seasonal events off.
export function battleBusEvents(events, changelist = currentBuild(), config = currentEventsConfig()) {
  const group = battleBusGroupOf(changelist);
  if (!group || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return events;
  const choice = battleBusChoice(group, config);
  if (choice === "dates") return group.epic ? group.epic(events, changelist, config) : events;
  const flagsOf = (bus) => [bus?.flag, ...(bus?.with ?? [])].filter(Boolean);
  const flags = group.buses.flatMap(flagsOf);
  const rest = events.filter(({ eventType }) => !flags.includes(eventType));
  const bus = group.buses.find(({ id }) => id === choice);
  return [...rest, ...flagsOf(bus).map((eventType) => ({ eventType, activeUntil: eventsActiveUntil }))];
}
