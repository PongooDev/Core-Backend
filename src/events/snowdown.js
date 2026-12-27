import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, hiddenRoleCalendarEvent, hiddenRoleFlag, operationSnowdownFlag } from "./datedflags.js";
import { activeEventFlags, currentEventsConfig, seasonalEventsOn } from "./events.js";
import { ltmOn } from "./ltms.js";

// 15.10's (CL-14937640 and CL-15014719) events, December 2020 and January 2021:
// - Operation: Snowdown (Epic's news: 18 December 2020 to 5 January 2021, 9 AM ET). Season15_Schedule_Event_OperationSnowdown (CalendarEventTag
//   EventFlag.Event_OperationSnowdown) gives two quests at once and one a day from the second day on (DaysFromEventStart 1 to 12), and two outfits for nine
//   and twelve of them. Apollo_POI_Foundations' BP_CalendarDynamicPOISelect actors put up the Snowmando outposts (HE01 four of them and, in
//   Apollo_Terrain_LevelOverlay_Islanders, the snowmen's patrols; HE02 the fifth), the holiday trees (Wtr20Tree2, Wtr20Tree3) and the decorated
//   buildings (Wtr20Dec1, Wtr20Dec2). Its quests ask for all five outposts' doors and for five of the trees.
// - The snow in the south-east: BP_ApolloSnowSetup (Apollo_Terrain_LS_Parent) reads the calendar on the server alone, once, when the match starts
//   (FortAsyncAction_AuthorityMatchReady, off AFortGameModeZone::HandleMatchHasStarted), and replicates its SnowAmount; the client draws the ground, the map and
//   the places' names from it. WSL1 raises it over the event's window, WSL2 is all of it, WSL3 lowers it, none is 0: snow on the mountain tops only. 15.10 reads
//   none of 11.31's other names (WSL0, WP1, WSFX2, WSFX3F), and keeps the snow to 89000 units round (-94848, 84352).
// - Wakanda Forever (Season15_Schedule_Event_PlumRetro): three quests for the Wakanda Forever emote.
// - New Year's Eve (NYE): BP_NewYearTimer's countdown and fireworks at each full hour before the event's end, for every time zone's midnight.
// - The Spy Within (Season15_Schedule_Event_HiddenRole): its quests count matches of its seven Creative playlists, whose islands came from Epic's
//   service and aren't in the build, so it has no date: it is served while one of those modes is on (events/ltms.js creativeIslandLtms1510).
// The dated ones are served on their dates (events/datedflags.js), at the admin's times, or not at all.
export const snowdownEvent = datedEvent("operationSnowdown1510");
export const wakandaForeverEvent = datedEvent("wakandaForever1510");
export const newYear2021Event = datedEvent("newYear2021");
const builds1510 = [14937640, 15014719];
const dayMs = 24 * 60 * 60 * 1000;
const spyWithinModes = ["Gold", "Shopper", "Gilded", "Santa", "Steam", "Crystal", "Midas"].map((map) => `creativeSpyWithin${map}`);

const statesOf = (event) => (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) => {
  if (!builds1510.includes(Number(changelist)) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season, changelist).getTime());
  return datedParts(windows, nowMs, event.parts);
};
export const snowdownStates = statesOf(snowdownEvent);
export const wakandaForeverStates = statesOf(wakandaForeverEvent);
export const newYear2021States = statesOf(newYear2021Event);
export function spyWithinStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!builds1510.includes(Number(changelist)) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto"
    || !spyWithinModes.some((id) => ltmOn(id, changelist, undefined, now))) return [];
  const windows = [hiddenRoleFlag, hiddenRoleCalendarEvent].map((eventType) => ({ eventType, since: snowdownEvent.steps[0].start, until: Infinity }));
  return datedParts(windows, now.getTime(), 1);
}

const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
// The flags on now, for the athena profile's event schedules.
export const events1510FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  [snowdownStates, wakandaForeverStates, spyWithinStates].flatMap((states) => flagsOf(states(now, changelist, config)));

// Whether Operation: Snowdown is served, by its dates, the admin's times or the Custom event mode's list: the lobby and the item shop have its
// backgrounds then (services/content/pages.js).
export const snowdownServed = (changelist = currentBuild(), now = new Date()) => builds1510.includes(Number(changelist))
  && [...flagsOf(snowdownStates(now, changelist)), ...activeEventFlags(changelist)].some((name) => name.toLowerCase() === operationSnowdownFlag.toLowerCase());

// Three of its items have weight 0 in every list of 15.10's AthenaLootPackages_Client, so nobody would find them: the Sneaky Snowmando
// (AGID_SneakySnowmanV3) and the Snowy Flopper (WID_Athena_Flopper_Snowman), which its quests 11 and 9 ask for, and Presents! (Athena_HolidayGiftBox).
// 🟡 Epic's hotfix isn't recorded, so that it raised them, and to what, is Core's guess: the other floppers' 0.25, and the Shockwave Grenade's weight in the
// same list for the other two. The tables read from 13.00 to 15.00 have these items and their older versions (AGID_SneakySnowmanV2, AGID_CoolCarpet) at 0 too.
// No list is for water in the snow: the flopper has the island's own, not Slurpy Swamp's (FlopperSwampHigh). A game server takes them when it starts.
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const snowdownWeights = { "AthenaConsumables.66": 0.25, "AthenaConsumables.67": 0.25, "AthenaHighConsumables.73": 0.25, "AthenaSupplyDropConsumables.59": 0.4,
  "AthenaSupplyDropConsumables.60": 0.4, "FlopperHigh.Consumables.11": 0.25, "FlopperHigh.Pro.Consumable.13": 0.25 };
export const snowdownLootRows = (changelist = currentBuild(), now = new Date()) => (snowdownServed(changelist, now)
  ? Object.entries(snowdownWeights).map(([row, value]) => ({ table: lootPackages, row: `WorldList.${row}`, column: "Weight", value, dataTable: true })) : []);

// How many whole days Snowdown has run, for its quests that unlock DaysFromEventStart (as events/midasrevenge.js midasRevengeDay): null while it is off.
export function snowdownDay(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!flagsOf(snowdownStates(now, changelist, config)).includes(operationSnowdownFlag)) return null;
  const setting = datedSettings(config)[snowdownEvent.id];
  const [own] = snowdownEvent.steps;
  const start = setting.mode === "custom" ? Date.parse(setting.schedule.find(({ step }) => step === own.id)?.startAt ?? "") : null;
  const days = Math.floor((start === null ? seasonMoment(now, null, snowdownEvent.season, changelist).getTime() - own.start : now.getTime() - start) / dayMs);
  return Number.isFinite(days) && days >= 0 ? days : null;
}
