import { currentBuild } from "../builds/context.js";
import { releasedOn } from "../builds/detect.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, impossibleEscapeCalendarEvent, impossibleEscapeFlag, wildWeek2Flag } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { ltmOn } from "./ltms.js";

// 16.40's (CL-16218553, 11 May 2021) dated changes. Its own files have the rest of the update: The Dub's services, the Marksman Six Shooter at Deadfire's, Orelia, 80% bunker
// chests and the changes of 3 May. Wild Week 1's last two days are events/update1630.js's.
export const update1640Build = 16218553;
const wildEvent = datedEvent("wildWeek2_1640");
const escapeEvent = datedEvent("impossibleEscape1640");

const served = (changelist, config) => Number(changelist) === update1640Build && seasonalEventsOn() && (config?.mode ?? "auto") === "auto";
const windowsOf = (event, now, changelist, config) => datedWindows(event, datedSettings(config)[event.id], now.getTime(), seasonMoment(now, null, event.season, changelist).getTime());
export const wildWeek2States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) => (served(changelist, config)
  ? datedParts(windowsOf(wildEvent, now, changelist, config), now.getTime(), wildEvent.parts) : []);
// Impossible Escape's flag opens its schedule (Schedule_LTM_Daybreak: escape once in the PvE mode for the loading screen Impossible Odds). On the mode's days, and while the
// host has one of its two modes on.
const escapeModes = ["impossibleEscapePvE", "impossibleEscapePvP"];
export function impossibleEscapeStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!served(changelist, config)) return [];
  const windows = escapeModes.some((id) => ltmOn(id, changelist, undefined, now))
    ? [impossibleEscapeFlag, impossibleEscapeCalendarEvent].map((eventType) => ({ eventType, since: releasedOn(changelist), until: Infinity }))
    : windowsOf(escapeEvent, now, changelist, config);
  return datedParts(windows, now.getTime(), escapeEvent.parts);
}
const flagsOf = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);
// The flags on now, for the athena profile's event schedules.
export const impossibleEscapeFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) => flagsOf(impossibleEscapeStates(now, changelist, config));

// Wild Week 2, Fish Fiesta, 13 to 20 May 2021 (Epic's notes): fishing spots usable 3 to 6 times instead of 1 to 3, 80% of them there, Rare or better weapons from them, no
// ammo from fishing, and the Vendetta Flopper, rare fish and the Pro Fishing Rod more often. It also ends Wild Week 1: the Flare Gun, Firefly Jars and Flame Bows go back
// to the files' own values, where 16.40 has them. 🟡 Epic gave no numbers for the last three: about four times as often, and half the plain Floppers, are Core's.
const gameData = "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData";
const primalPackages = "/PrimalGameplay/DataTables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const weights = (table, rows) => Object.entries(rows).map(([row, value]) => ({ table, row, column: "Weight", value, dataTable: true }));
const wildRows = [
  // Curve rows, over the playlist's own time axis: key 0 is the base game's.
  ...Object.entries({ MinSpawnPercent: 80, MinUsable: 3, MaxUsable: 6 }).map(([name, value]) => ({ table: gameData, row: `Default.FlopperSpawn.${name}`, column: "0", value })),
  // The only Uncommon weapons of the spots' lists (FlopperHigh), all four Primal; the Common and other Uncommon ones are at 0 already.
  ...weights(primalPackages, { "WorldList.FlopperHigh.Shell.03": 0, "WorldList.FlopperHigh.Light.03": 0, "WorldList.FlopperHigh.Medium.03": 0, "WorldList.FlopperHigh.Medium.09": 0 }),
  // The ammo that comes with a weapon from the water.
  ...weights(lootPackages, Object.fromEntries(["High", "Default"].flatMap((list) => ["Light", "Shell", "Medium"].map((ammo) => [`WorldPKG.Flopper${list}.${ammo}.02`, 0])))),
  ...weights(lootPackages, { "WorldList.FlopperHigh.Pro.Consumable.10": 0.1, "WorldList.FlopperSwampHigh.Pro.Consumable.10": 0.1,
    "WorldList.FlopperHigh.Consumables.02": 0.4, "WorldList.FlopperHigh.Pro.Consumable.02": 0.4, "WorldList.ApolloRodBox.04": 0.14 })];

// A game server takes them when it starts.
export const update1640Rows = (changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) => (
  flagsOf(wildWeek2States(now, changelist, config)).includes(wildWeek2Flag) ? wildRows : []);
