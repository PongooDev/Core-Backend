import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { activeEventFlags, currentEventsConfig, seasonalEventsOn } from "./events.js";

// Season 15's Legendary Quests, one set a week for that week only (Season15_Schedule_Legendary_Week_01 to _15: OnScheduleGranted, CalendarEventTag
// EventFlag.LTQ_S15_Legendary_Week_<nn>, CalendarEventName CalendarEvent_Season15_Legendary_Week_<nn>), each five stages of one count. 15.00
// (CL-14835335) finishes Weeks 1 to 3 (bounties, damage with Legendary weapons, eliminations from a vehicle); the rest are stand-ins. Epic's news
// page of 12 December 2020 has Week 2's, so Week 1 began on Thursday 3 December. 15.10 (CL-14937640 and CL-15014719) finishes Weeks 4 to 6 too, and 15.20 (CL-15070882) Week 7
// (damage to players in vehicles). 15.21 (CL-15083856) finishes Weeks 8 and 9 (fish eaten, opponents shaken down). 15.30 (CL-15341163) finishes Weeks 10 and 11 (furniture
// destroyed, damage with the Valentine's crossbow), 15.50 (CL-15526472) the last four.
// Chapter 2 Season 6's (Season16_Schedule_Legendary_Week_01 to _12, EventFlag.LTQ_S16_Legendary_Week_<nn>) work the same: 16.00 (CL-15685441) finishes Weeks 1 to 4, and has no eggs for Week 3 (datedflags.js); 16.10 (CL-15913292) has them, and no week more. 16.20 (CL-15987165) finishes Weeks 5 and 6, 16.30 (CL-16163563) Weeks 7 to 10, 16.40 (CL-16218553) Weeks 11 and 12. The schedule is given at
// the quest login while its flag is served (profiles/athena.js settleEventSchedules).
const legendaryQuests1510 = datedEvent("legendaryQuests1510");
const legendaryQuestEvents = { 14835335: datedEvent("legendaryQuests1500"), 14937640: legendaryQuests1510, 15014719: legendaryQuests1510, 15070882: datedEvent("legendaryQuests1520"),
  15083856: datedEvent("legendaryQuests1521"), 15341163: datedEvent("legendaryQuests1530"), 15526472: datedEvent("legendaryQuests1550"),
  15685441: datedEvent("legendaryQuests1600"), 15913292: datedEvent("legendaryQuests1610"), 15987165: datedEvent("legendaryQuests1620"),
  16163563: datedEvent("legendaryQuests1630"), 16218553: datedEvent("legendaryQuests1640") };

export function legendaryQuestStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const legendaryQuestsEvent = legendaryQuestEvents[Number(changelist)];
  if (!legendaryQuestsEvent || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(legendaryQuestsEvent, datedSettings(config)[legendaryQuestsEvent.id], nowMs, seasonMoment(now, null, legendaryQuestsEvent.season, changelist).getTime());
  return datedParts(windows, nowMs, legendaryQuestsEvent.parts);
}

// The flags on now, for the athena profile's event schedules.
export const legendaryQuestFlagsNow = (now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) =>
  (legendaryQuestStates(now, changelist, config)[0]?.events ?? []).map(({ eventType }) => eventType);

// Week 11's (11 to 17 February 2021) asks for damage with the Valentine's crossbow alone (Item.Weapon.Ranged.Bow.Valentine), which 15.30 and 15.50 ship
// at weight 0: its row in the crossbows' list and the list's own in chests and floor loot (the same in both builds). Epic put it in both beside the quest (press,
// 11 February 2021; 15.40's notes vault it again on the 16th), so nobody could do the quest without it. 🟡 The weights Epic's hotfix set aren't
// kept anywhere: Core gives the crossbows the snipers' of the same lists. A game server takes them when it starts. The lines for the parents reach the composites
// Solo, Duos and Squads roll from (AthenaCompositeLP, AthenaCompositeLTD), loaded or not: HotfixRowUpdate ends with the table's OnDataTableChanged (15.30 0x1138B40, 15.50
// 0x132BF10), where a loaded composite has UCompositeDataTable::OnParentTablesUpdated (15.30 0x4DDBFB0), which copies its parents' rows again.
const week11Flag = "EventFlag.LTQ_S15_Legendary_Week_11";
const lootPackages = "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client";
const lootTiers = "/Game/Items/Datatables/AthenaLootTierData_Client.AthenaLootTierData_Client";
export const legendaryQuestLootRows = (changelist = currentBuild(), now = new Date(), config = currentEventsConfig()) =>
  ([15341163, 15526472].includes(Number(changelist)) && [...legendaryQuestFlagsNow(now, changelist, config), ...activeEventFlags(changelist)].includes(week11Flag)
    ? [[lootPackages, "WorldList.AthenaLoot.Weapon.Crossbow.04", 1], [lootTiers, "Loot_AthenaFloorLoot_07", 0.2], [lootTiers, "Loot_AthenaTreasure_05", 0.14]]
      .map(([table, row, value]) => ({ table, row, column: "Weight", value, dataTable: true })) : []);
