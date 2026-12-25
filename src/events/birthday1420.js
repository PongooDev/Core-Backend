import { currentBuild } from "../builds/context.js";
import { athenaCosmetics } from "../gamedata/athena.js";
import { log } from "../log.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// Fortnite's 3rd Birthday in Battle Royale (14.20, CL-14354056), 26 September to 1 October 2020 (Epic's post of 26 September; the last day by the
// press). 14.20's paks have:
// - Schedule_Birthday2020_BR (CalendarEventTag EventFlag.Anniversary2020_BR, CalendarEventName CalendarEvent_Anniversary2020_BR), whose
//   QuestBundle_Birthday2020_BR gives its four challenges with it: 10 matches (the 3rd Birthday spray), a dance at 10 different cakes (the Cakey wrap),
//   500 opponents outlasted (an emoticon), health or shield from cake (XP); all four for the Cake! back bling (BID_618_Birthday03).
// - BR_Decor_BirthdayBus_3rd (BBID_BirthdayBus3rd, EventFlag.BirthdayBattleBus3rd).
// - Ten cakes, a BP_CalendarProps_BDay_* in each of ten places' levels, on while the calendar event BE01 is; the dance's volumes stand there always.
// - The slices beside them, BP_BGACSpawner_BDay_* rolling Loot_ForagedItem_TempEvent. AthenaLootTierData_Client ships that with the empty row _01 at weight 1
//   and the slices' _02 at 0, so no slice comes. 🟡 Epic's hotfix is taken to have swapped them for the birthday, as the challenge needs the slices.
// No level names the Birthday Presents, and their loot rows are at 0: none are served.
// The calendar serves the flags on their dates (events/datedflags.js birthday1420), the admin's times, or not at all; the schedule is given at the quest
// login while its flag is on (profiles/athena.js settleEventSchedules).
export const birthday1420Event = datedEvent("birthday1420");
export const birthday1420Build = 14354056;

export function birthday1420States(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== birthday1420Build || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(birthday1420Event, datedSettings(config)[birthday1420Event.id], nowMs, seasonMoment(now, null, birthday1420Event.season).getTime());
  return datedParts(windows, nowMs, birthday1420Event.parts);
}

// The flags on now, for the athena profile's event schedules.
export const birthday1420FlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (birthday1420States(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// The slices' loot rows while the birthday is on. A game server takes them when it starts.
const lootTiers = "/Game/Items/Datatables/AthenaLootTierData_Client.AthenaLootTierData_Client";
export const birthday1420LootRows = (changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) =>
  (birthday1420FlagsNow(now, changelist, config).length
    ? [["Loot_ForagedItem_TempEvent_01", 0], ["Loot_ForagedItem_TempEvent_02", 1]].map(([row, value]) => ({ table: lootTiers, row, column: "Weight", value, dataTable: true })) : []);

// Take The Cake, for logging in during the birthday (Epic's post), once: noted in the athena profile's coreMigrations (never sent), so one the panel
// takes away stays away.
export const birthdayEmote = "AthenaDance:eid_happybirthday";
const birthdayEmoteNote = "gift.TakeTheCake";
export function giveBirthdayEmote(session, grantCosmetic, now = new Date()) {
  if (!birthday1420FlagsNow(now).length || !athenaCosmetics()[birthdayEmote]) return;
  const athena = session.profile("athena");
  const { profile } = athena;
  if ((profile.coreMigrations ?? []).includes(birthdayEmoteNote)) return;
  profile.coreMigrations = [...(profile.coreMigrations ?? []), birthdayEmoteNote];
  athena.noted = true;
  if (grantCosmetic(session, birthdayEmote)) log("Events", `${session.accountId} got ${birthdayEmote} for logging in during the 3rd Birthday`);
}
