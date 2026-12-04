import { currentBuild } from "../builds/context.js";
import { nextReplayOf, seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, eventsActiveUntil, halloween2019, lteFortnitemares2019, ltmHyena, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// Fortnitemares 2019 in Battle Royale (11.10, CL-9901083, Update v11.10, 29 October to 5 November 2019).
//
// The island. 11.10's map is the event's own: the Isle of the Storm in place of Eye Land is in its levels. What the calendar
// turns on is one name, HW2019:
// - BP_Dadbro_Scripting (HWEventName): the corrupted sky, TODM_BR_s11_Fortnitemares_v2, as the match is ready, outside the Storm
//   King's playlist, unless HW2019Leadup was on first (which keeps the normal day; 🟡 Epic's own days for it aren't known, so it
//   isn't served);
// - BP_HauntedObject_Rework (HalloweenEvent): the floating haunted furniture;
// - BP_CalendarProps in about 80 building and POI levels, the decorations (Hey Boo!, gargoyles, pumpkins);
// - Apollo_StandardCar_01, _Cab_01, _Crossroad_01 and _Police, the dresser, refrigerator, porta potty, tent and the hiding props
//   (GetCalendarEventInformation): the Dead Ball zombies that jump out at players. A prop hides one with the chance
//   Default.ZigZag.PropSpawnWeight, which the paks have at 0, so the hotfix sets it (zombiePropChance).
// The calendar is asked on the gameserver as the match starts, so a change shows from the next match.
// The fiends and brutes of the isle aren't an event's: Solo, Duos and Squads have Mutator_FrogStalker, on while AthenaGameData's
// Default.FrogStalker.Enabled is 1, as 11.10's paks have it. The Pumpkin Launcher is in their loot tables in the Rocket Launcher's
// place. Epic's hotfixes took both out with the event, so while it isn't on the hotfix does (fortnitemares2019Rows, as 11.20's,
// CL-10328358's, loot tables have them). 11.11 (CL-10082788, 13 November) has the fiends out of its playlists, but its loot tables are
// still 11.10's here, the Pumpkin Launcher in and the Harpoon Gun out, while the Rocket Launcher was back by then (the Fortnite
// Wiki's season page: "Update v11.11 - November 13th 2019: Unvaulted Rocket Launcher, Vaulted ... Pumpkin Launcher") and the Harpoon
// Gun in since 5 November: the hotfix sets both there, all along.
//
// The challenges: Season11_Schedule_Event_Fortnitemares (CalendarEventTag EventFlag.LTE_Fortnitemares2019, CalendarEventName
// CalendarEvent_Season11_Fortnitemares2019), whose one bundle, QuestBundle_Event_S11_FNM, gives its six challenges with it: haunted
// furniture, a hideout, three chests (30,000 season XP each), and the Storm King's weak points (the King's Wrath spray), revives (his
// banner) and defeat (the Storm Sail umbrella); all six for The Final Reckoning loading screen. The schedule is given at the quest
// login while its flag is served (profiles/athena.js settleEventSchedules).
//
// Creative Curse: BundleSchedule_Event_Hyena (EventFlag.LTM_Hyena, CalendarEvent_Season11_Hyena), seventeen challenges in Gun Fright,
// Retribution, Mansion of Power (events/ltms.js) and the event's featured islands, some of them a day and two after its start, for XP,
// the Spreading Chaos spray and the Back Board's styles. The Wrath Challenges (BundleSchedule_Styles_Phantom) name the same flag, but
// are the Cryptic Curse Bundle's: the outfit brings them (profiles/challenges.js styleSchedules).
//
// The lobby and the shop show Fortnitemares' background while it is on (services/content/pages.js: "fortnitemares", which 11.10's
// Frontend_Lobby_Background and BP_Frontend_ShopBG add).
//
// Each runs on 11.10 as the build ran it, all along (the "build" mode, the default, as 6.20's and 6.21's Fortnitemares), on Epic's
// dates of Chapter 2 Season 1's replay, on the admin's own times, or not at all (events/datedflags.js fortnitemares2019 and
// creativeCurse2019); the flags' switches serve them always or never (events/season4flags.js).
export const fortnitemares2019Build = 9901083;
const afterFortnitemares2019Build = 10082788;
export const fortnitemares2019Event = datedEvent("fortnitemares2019");
export const creativeCurse2019Event = datedEvent("creativeCurse2019");
export const harpoonGun1110Event = datedEvent("harpoonGun1110");

// An event's calendar parts, its flag's switch taking its other names with it. While the build runs it all along, the challenges' two
// names (the schedule's CalendarEventTag and CalendarEventName, which the CHALLENGES header counts down to: 11.10 read
// "2,912,105D 7H 22M") end as Epic's did, the next time Season 11's replay stands there, as fortnitemares2018.js's. What the island
// watches (HW2019) keeps the never-ending end.
function statesOf(event, flag, now, changelist, config) {
  const entry = season4Flag(flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const [step] = event.steps;
  if (off.includes(flag)) return [];
  const setting = datedSettings(config)[event.id];
  if (setting.mode === "build" || on.includes(flag)) {
    const challengesUntil = nextReplayOf(step.end, now, null, event.season).toISOString();
    const events = step.flags.filter((name) => !off.includes(name)).map((eventType) =>
      ({ eventType, activeSince: new Date(step.start).toISOString(), activeUntil: eventType === halloween2019 ? eventsActiveUntil : challengesUntil }));
    return [{ validFrom: -Infinity, events }];
  }
  const nowMs = now.getTime();
  const windows = datedWindows(event, setting, nowMs, seasonMoment(now, null, event.season).getTime());
  return datedParts(windows, nowMs, event.parts, new Set([...off, ...on]));
}
const flagsNow = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType);

export const fortnitemares2019States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  statesOf(fortnitemares2019Event, lteFortnitemares2019, now, changelist, config);
export const creativeCurse2019States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  statesOf(creativeCurse2019Event, ltmHyena, now, changelist, config);
export const fortnitemares2019FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  [...flagsNow(fortnitemares2019States(now, changelist, config)), ...flagsNow(creativeCurse2019States(now, changelist, config))];

// How many whole days Creative Curse has run, for its challenges that unlock DaysFromEventStart: from its own start on the replay (the
// admin's in the custom mode), every day while the build or its switch serves it, null while nothing does.
export function creativeCurseDay(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!flagsNow(creativeCurse2019States(now, changelist, config)).includes(ltmHyena)) return null;
  const setting = datedSettings(config).creativeCurse2019;
  if (setting.mode === "build" || season4Overrides(changelist, config).on.includes(ltmHyena)) return Infinity;
  const [own] = creativeCurse2019Event.steps;
  const since = setting.mode === "custom" ? now.getTime() - Date.parse(setting.schedule.find(({ step }) => step === own.id)?.startAt ?? "")
    : seasonMoment(now, null, creativeCurse2019Event.season).getTime() - own.start;
  const days = Math.floor(since / 86400000);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

// The hotfix rows of 11.10's tables: [{table, row, column, value, dataTable}].
const gameData = "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData";
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const weight = (row, value) => ({ table: lootPackages, row: `WorldList.${row}`, column: "Weight", value, dataTable: true });
// The Pumpkin Launcher's rows and the Rocket Launcher's of the same rarity, with the weight they share: [pumpkin, rocket, weight].
const launcherRows = [["AthenaLoot.Weapon.HighRocket.07", "AthenaLoot.Weapon.HighRocket.02", 0.4],
  ["AthenaLoot.Weapon.HighRocket.08", "AthenaLoot.Weapon.HighRocket.03", 0.094], ["AthenaLoot.Weapon.HighRocket.09", "AthenaLoot.Weapon.HighRocket.04", 0.016],
  ["AthenaLoot.Weapon.HighRocket.10", "AthenaLoot.Weapon.HighRocket.05", 0.004], ["ApolloLoot.Weapon.Rocket.04", "ApolloLoot.Weapon.Rocket.01", 0.7],
  ["ApolloLoot.Weapon.Rocket.05", "ApolloLoot.Weapon.Rocket.02", 0.3], ["AthenaSupplyDrop.Weapon.Rocket.10", "AthenaSupplyDrop.Weapon.Rocket.02", 0.75],
  ["AthenaSupplyDrop.Weapon.Rocket.11", "AthenaSupplyDrop.Weapon.Rocket.03", 0.25]];
const rocketLauncherRows = () => launcherRows.flatMap(([pumpkin, rocket, value]) => [weight(pumpkin, 0), weight(rocket, value)]);
// Content Update v11.10 (5 November 2019): "Harpoon Gun ... Available from Chests, and Supply Drops and Floor Loot" (WID_Athena_HappyGhost).
// 11.10's tables have its rows at weight 0, outside fishing barrels; 11.20's have them at 0.3, which Epic's hotfix is taken to have set.
const harpoonRows = ["AthenaHighConsumables.53", "AthenaSupplyDropConsumables.48", "AthenaConsumables.43"];
export function harpoonGunOn(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== fortnitemares2019Build) return false;
  const nowMs = now.getTime();
  return datedWindows(harpoonGun1110Event, datedSettings(config).harpoonGun1110, nowMs, seasonMoment(now, null, harpoonGun1110Event.season).getTime())
    .some(({ since, until }) => nowMs >= since && nowMs < until);
}
// The share of those props, on the default playlists, that hide a zombie (RandomBoolWithWeight; BP_Deimos_PropSpawner leaves at 0).
// 🟡 Core's value: Epic's hotfix isn't kept anywhere, Update v11.10 only says "Soccer Zombies of the Dead Ball Set occasionally
// appear from random objects on the map".
const zombiePropChance = 0.1;
export function fortnitemares2019Rows(changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) {
  if (Number(changelist) === afterFortnitemares2019Build) return [...rocketLauncherRows(), ...harpoonRows.map((row) => weight(row, 0.3))];
  if (Number(changelist) !== fortnitemares2019Build) return [];
  const on = flagsNow(fortnitemares2019States(now, changelist, config)).includes(halloween2019);
  return [
    ...(on ? [{ table: gameData, row: "Default.ZigZag.PropSpawnWeight", column: "0", value: zombiePropChance }]
      : [{ table: gameData, row: "Default.FrogStalker.Enabled", column: "0", value: 0 },
      ...rocketLauncherRows(), weight("FrogStalker.Weapons.Rocket.01", 0)]),
    ...(harpoonGunOn(now, changelist, config) ? harpoonRows.map((row) => weight(row, 0.3)) : [])
  ];
}
