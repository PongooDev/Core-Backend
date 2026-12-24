import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows, galileoShowAt, shiftedDatedSchedule } from "./datedflags.js";
import { currentEventsConfig, galileoCrashes, galileoShow, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// 11.21's (CL-10481509) works at Risky Reels before the Star Wars event (Galileo). Apollo_POI_Foundations' one
// BP_CalendarDynamicPOISelect (Athena/Prototype/Blueprints/CalendarProps) asks GetCalendarEventInformation for each key of its
// New map, GalRisky_001 to _003, on the gameserver as the playlist is ready, and turns on the first one active
// (LF_Athena_POI_25x25_Gal_001 to _003, each streaming Apollo_POI_Risky_Gal_00N) in place of LF_Athena_POI_25x25_Risky. So a
// match keeps what it started with, and one stage is served at a time. The posters (Apollo_Galileo_Wall_Poster, in all three
// and in the default POI) watch GALP and show while it is active. What each stage holds, from its level: _001 cars blocking the
// lot (Update v11.21, 4 December 2019), _002 the trucks in with the crane and backhoes moving the cars (6 December), _003 the
// cars gone, two rings of cones, an excavator and containers (8 December); the posters came on 7 December. The calendar serves
// them on those days of Chapter 2 Season 1's replay, the admin's times, or not at all (events/datedflags.js galileo1121); the
// switches always or never (events/season4flags.js). 11.20's paks have none of it.
export const galileoEvent = datedEvent("galileo1121");
// 11.30's (CL-10708866) Star Wars event (Galileo, Update v11.30: "Made preparations for the Star Wars: The Rise of Skywalker live
// event at Risky Reels on December 14"). Apollo_POI_Foundations' BP_CalendarDynamicPOI_Gal_001 now defaults to
// LF_Athena_POI_25x25_Risky_Gal_Fnl2 (Apollo_POI_RiskyGalileo_Final: the drive-in finished, the hologram counting down) and tries
// Risky_001 (LF_Athena_POI_25x25_Risky, Risky Reels as it was) before Gal_004 (Apollo_POI_Risky_Gal_004, the event's day); the
// five BP_CalendarPOI_Galileo_Ferry select Gal_Crashes (the TIE fighter crash sites with their fire) before Gal_Crashes_NoFX, which
// isn't served (🟡 no source says when the fires went out). All are asked as the playlist is ready, so a match keeps what it
// started with. The calendar serves them on Epic's days of Chapter 2 Season 1's replay (events/datedflags.js galileo1130), the
// admin's times or not at all; the switches always or never (events/season4flags.js). The Star Wars Challenges
// (Season11_Schedule_Event_Galileo, EventFlag.LTE_Galileo) and their feats (EventFlag.LTE_Galileo_Feats) are served on their
// dates the same way (galileoChallenges1130), and granted while on (profiles/athena.js settleEventSchedules).
export const galileo1130Event = datedEvent("galileo1130");
export const galileoChallenges1130Event = datedEvent("galileoChallenges1130");

function statesOf(event, now, changelist, config, followsShow = false) {
  const entry = season4Flag(event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const momentNowMs = seasonMoment(now, null, event.season).getTime();
  const setting = (followsShow && showMovedBy(config, nowMs)?.(event)) || datedSettings(config)[event.id];
  const windows = datedWindows(event, setting, nowMs, momentNowMs);
  return datedParts(windows, nowMs, event.parts, new Set([...off, ...on]));
}

// Epic's 14 December 2019 came as one day: the drive-in finished that morning, the show at 19:00 UTC, then the TIE fighter
// crash sites (Apollo_Galileo_Spawners, an additional level of the default Solo, Duos and Squads: its BP_Galileo_Spawner
// sends out the First Order stormtroopers when Gal_Crashes or Gal_Crashes_NoFX is on as it begins play), the Star Wars
// Challenges and their feats, and Risky Reels back the next day (Core-Backend #495). So when the admin moves the show
// (galileoLive1130 on Custom: Start now or a time), galileo1130 and galileoChallenges1130 on Epic's dates follow it at Epic's
// spacing from the show's start; on their own Custom or Off they keep the admin's choice. Returns, for an event, the custom
// setting that moves it so, or null.
function showMovedBy(config, nowMs) {
  const live = datedSettings(config).galileoLive1130;
  if (live.mode !== "custom") return null;
  const show = datedWindows(galileoLive1130Event, live, nowMs, nowMs).find(({ eventType, since }) => eventType === galileoShow && Number.isFinite(since));
  return show ? (event) => {
    if (datedSettings(config)[event.id].mode !== "dates") return null;
    const anchor = event.steps.find(({ id }) => id === event.anchor);
    const schedule = shiftedDatedSchedule(event, { startAt: new Date(anchor.start + anchor.lead + show.since - galileoShowAt).toISOString() });
    return schedule && { mode: "custom", schedule };
  } : null;
}

export const galileoStates = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  statesOf(galileoEvent, now, changelist, config);
export const galileo1130States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  statesOf(galileo1130Event, now, changelist, config, true);
export const galileoChallenges1130States = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  statesOf(galileoChallenges1130Event, now, changelist, config, true);

// The live event, Live at Risky Reels (14 December 2019, 2 PM ET): Geoff Keighley and J.J. Abrams on the drive-in's stage, two
// polls, an exclusive clip of The Rise of Skywalker, the TIE fighters' attack and the lightsabers. How 11.30 plays it:
// BP_GalileoLoader streams Galileo_scripting on a mesh Edge server whose playlist has Athena.Playlist.Galileo
// (Playlist_Music_High, _Higher, _Lower, _Lowest), and its BP_Galileo_Script times the lead-up from GALCD (the time of day, the
// event mutator 120 s before its end) and plays each phase the mesh's Root sets, which Epic's operator moved on by hand.
// CoreV2's FCoreGalileoMeshRoot is that Root on each match: it watches GAL and steps the script through the show from GAL's
// start. So the backend's half is the calendar: GALCD and GAL with their activeSince and activeUntil (events/datedflags.js
// galileoLive1130), on Epic's day of Chapter 2 Season 1's replay, the admin's times or off, with the event's playlist alone in
// the lobby from 30 minutes before the show to its end (events/eventplaylists.js, events/ltms.js galileoLive). A running
// match fetches the calendar within 5 seconds of a change (CoreV2's AFortGameModeAthena::AskEventCalendarRevision), so a
// "Start now" plays the show in the matches already running on the event's playlist.
export const galileoLive1130Event = datedEvent("galileoLive1130");
export const galileoLiveBuild = 10708866;

export function galileoLive1130States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== galileoLiveBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(galileoLive1130Event, datedSettings(config).galileoLive1130, nowMs,
    seasonMoment(now, null, galileoLive1130Event.season).getTime());
  return datedParts(windows, nowMs, galileoLive1130Event.parts);
}

// Star Wars Day 2020 (3 to 6 May, events/datedflags.js starWarsDay1250) on 12.50, the build of those days: the lightsabers
// dropped again and the Star Wars Challenges and feats were open again, without XP (Digital Trends, Fortnite Insider). 12.50 ships
// their schedules, quests (none gives XP) and weapons (gamedata/13137020). A player who has them from 11.30 keeps their progress.
export const starWarsDayEvent = datedEvent("starWarsDay1250");
const starWarsDayBuild = 13137020;
export function starWarsDayStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== starWarsDayBuild || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(starWarsDayEvent, datedSettings(config)[starWarsDayEvent.id], nowMs, seasonMoment(now, null, starWarsDayEvent.season).getTime());
  return datedParts(windows, nowMs, starWarsDayEvent.parts);
}

// The Star Wars Challenges' flags on now, for the athena profile's event schedules.
export const galileoChallengesFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  [...galileoChallenges1130States(now, changelist, config), ...starWarsDayStates(now, changelist, config)].slice(0, 1)
    .flatMap(({ events }) => events.map(({ eventType }) => eventType));

// The lightsabers in floor loot and chests from the show's end (14 December 2019: "they spawn randomly in chests and as floor
// loot"). 11.30's and 11.31's AthenaLootPackages_Client both ship them in the shotgun lists at weight 0 (Shotgun.24 to .27 for
// floor loot, HighShotgun.22 to .25 for chests: WID_Athena_Galileo_Lobster_Kayak, _Limo, _Moped, _Rocket, red, green, purple
// and blue), so Epic's hotfix set them. 🟡 Its weights aren't kept anywhere; Core gives each colour 0.016, the lists' own
// epic-rarity weight (HighShotgun's VR pump and tactical), so about 2% of floor shotguns and 6% of chest shotguns are a
// lightsaber (owner's call: rare). They follow the TIE fighter crash sites (galileo1130's Gal_Crashes, on its dates, the
// show's Start now or its switch). The First Order Blaster Rifle (WID_Galileo_Bun_Athena_UC, SMG.28, HighSMG.13 and the LTI
// lists) stays at 0: it came only from the crash sites' stormtroopers.
const galileoLootBuilds = [galileoLiveBuild, 10800459];
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lightsaberRows = ["AthenaLoot.Weapon.Shotgun.24", "AthenaLoot.Weapon.Shotgun.25", "AthenaLoot.Weapon.Shotgun.26",
  "AthenaLoot.Weapon.Shotgun.27", "AthenaLoot.Weapon.HighShotgun.22", "AthenaLoot.Weapon.HighShotgun.23",
  "AthenaLoot.Weapon.HighShotgun.24", "AthenaLoot.Weapon.HighShotgun.25"];
const lightsaberWeight = 0.016;
export function galileoLootRows(changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) {
  if (!galileoLootBuilds.includes(Number(changelist))) return [];
  const crashes = (galileo1130States(now, changelist, config)[0]?.events ?? []).some(({ eventType }) => eventType === galileoCrashes)
    || season4Overrides(changelist, config).on.includes(galileoCrashes);
  return crashes ? lightsaberRows.map((row) => ({ table: lootPackages, row: `WorldList.${row}`, column: "Weight", value: lightsaberWeight, dataTable: true }))
    : [];
}

// The lightsabers on Star Wars Day, for the gameserver (services/fortnite/cloudstorage.js [HotfixedLootWeights]). 12.50's loot table
// hasn't been read and 13.00 has the Charge Shotgun in 11.30's rows, so Core finds the rows by their item in the same two lists: a
// table without them gives nothing. The item is a part of its definition's name without underscores
// (WID_Athena_Galileo_Lobster_Kayak). Solo, Duos and Squads roll from AthenaCompositeLP, which holds its own copy of the rows.
const starWarsDayTables = [lootPackages, "/Game/Athena/Playlists/AthenaCompositeLP.AthenaCompositeLP"];
export function starWarsDayLootWeights(changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) {
  if (!starWarsDayStates(now, changelist, config)[0]?.events.length) return [];
  return starWarsDayTables.flatMap((table) => ["Shotgun", "HighShotgun"].flatMap((list) => ["Kayak", "Limo", "Moped", "Rocket"]
    .map((name) => ({ table, list: `WorldList.AthenaLoot.Weapon.${list}`, item: `GalileoLobster${name}`, weight: lightsaberWeight }))));
}
