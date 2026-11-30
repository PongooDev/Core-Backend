import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { birthday941CalendarEvent, datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";
import { onBuild, season4Flag, season4Overrides } from "./season4flags.js";

// Fortnite's 2nd Birthday in Battle Royale (9.41, CL-7609292), with the World Cup Battle Bus. Update v9.41: "Birthday
// Presents ... Can be found from Floor loot, Chests, Vending Machines, Supply Drops, and Llamas", "Birthday Cake ... Found
// around various POIs ... Grants 5 Health and 5 Shield", "The Birthday Cakes and Birthday Presents will be available on July
// 25th"; the Fortnite Wiki's 2nd Birthday Challenges, "available from July 25th 2019 to July 31st 2019". 9.40's and 9.41's
// paks have:
// - Athena/Items/ChallengeBundleSchedules/Events/Schedule_Birthday2019_BR (ChallengeCategory.Event, EventName
//   EventFlag.Anniversary2019_BR, CalendarEventName CalendarEvent_Anniversary2019_BR), whose one bundle,
//   QuestBundle_Birthday2019_BR, gives its four challenges with it: 10 matches (the Frosted wrap), a dance at 10 different
//   Birthday Cakes (B-Day Beats), 500 opponents outlasted (the This Many spray), 50 health or shield from cake (the Birthday
//   Cupcake emoticon); all four for the Birthday Slice pickaxe (Pickaxe_ID_233_Birthday2019).
// - EventFlag.Anniversary2019_BR in the POI levels with the cakes (Athena_POI_CommunityPark_003, _FarmStead_HW_001,
//   _Junkyard_001, _Lake_004, _Mine_001, _Village_001 among them). The Birthday Presents aren't in Balance/
//   ItemsForEventMapping (9.41's has EventFlag.Jetpack only), so their loot is the game server's, not a flag served here.
// - Items/Events/Athena's BR_Decor_BirthdayBus_2nd (BBID_BirthdayBus2nd, EventFlag.BirthdayBattleBus2nd) and BR_Decor_WorldCupBus
//   (BBID_WorldCupBus, EventFlag.WorldCupBattleBus), AthenaSeasonalDecorEvents' Battle Bus overrides.
// Epic switched them on from the calendar with Update v9.41 (23 July) and its 25 July hotfix, so 9.40 (17 to 23 July) never
// had them; they are 9.41's. The schedule is given at the quest login while its flag is served (profiles/athena.js
// settleEventSchedules), and the calendar serves the flags on their dates (events/datedflags.js birthday941), the admin's
// times, or off; each flag's switch serves it always or never (events/season4flags.js). The birthday bus flies while
// Anniversary2019_BR is served, by its dates, times or switch, and the World Cup bus otherwise (events/battlebus.js).
export const birthday941Event = datedEvent("birthday941");
export const birthday941Build = 7609292;

export function birthday941States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const entry = season4Flag(birthday941Event.flag);
  if (!entry || !onBuild(entry, changelist) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const { off, on } = season4Overrides(changelist, config);
  const nowMs = now.getTime();
  const windows = datedWindows(birthday941Event, datedSettings(config).birthday941, nowMs,
    seasonMoment(now, null, birthday941Event.season).getTime());
  return datedParts(windows, nowMs, birthday941Event.parts, new Set([...off, ...on]));
}

// The flags served now by their dates (none outside them), for the quest login's event schedules.
export const birthday941FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (birthday941States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

export { birthday941CalendarEvent };
