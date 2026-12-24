import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// Deadpool's item shop takeover (codename Donut; Core-Backend #572), 12.30 (CL-12493283) to 12.41. The shop's backdrop actor,
// Frontend_BG_Main's BP_Frontend_ShopBG (/Game/Athena/UI/Frontend/Art, its CMSDirector the ADynamicBackgroundDirector with the
// Vault key), switches on the vault entry's stage of the content page's dynamicbackgrounds section (services/content/pages.js
// dynamicBackgroundsFor). 12.41's has "FullDonut" and "DonutBG" (raw bytecode: its SwitchString's cases next to blackmonday,
// fortnitemares, Galileo, GalileoLite, winter19 and Cyclone): both put M_DonutStore_Inst on the backdrop, and on entering the
// shop, while ADynamicBackgroundDirector::GetHasDonutShopSequenceBeenSeen is false, they show Deadpool (CP_Athena_Body_M_Donut),
// his rope and lights, call OnDonutSequenceInitiated and play Donut_itemshop_knock_CMM and Donut_itemshop_itemcards_CMM
// (s12_Donut_ItemShop), which UAthenaItemShopScreen (12.41 0x7FF7C2066CB0 binds BPPlayDonutAnimation) answers with
// ItemShopScreen's DonutDrop. "FullDonut" alone also calls TryForceSetupDonutStore when the shop opens before the backdrop
// is set up, so it is the full takeover and the one served. The sequence plays once per player: MarkDonutSequenceSeen sets
// UFortGameUserSettings::bHasSeenDonutShopSequence (+0x27C, 12.41 GetHasDonutShopSequenceBeenSeen 0x7FF7C2665BE0 reads it), a
// local setting. The director's Donut functions and that setting are first in 12.30's SDK (not 12.21's).
// 🟡 Epic's stage isn't in a capture read here (the Wayback Machine was offline). It comes with the takeover's days on 12.30 (below); on
// every 12.30 to 12.61 shop it is an admin choice, off by default.
export const donutShopFirstBuild = 12493283;
export const donutShopSeason = 12;
export const donutShopStage = "FullDonut";
export const donutShopModes = ["off", "on"];
export const defaultDonutShop = "off";
export const sanitizeDonutShop = (value, current = defaultDonutShop) =>
  (typeof value === "string" && donutShopModes.includes(value.trim().toLowerCase()) ? value.trim().toLowerCase() : current);

// Deadpool's takeover of Battle Royale, from 3 April 2020 on 12.30 (events/datedflags.js deadpoolTakeover1230): the Battle Bus
// (BR_Decor_DonutBus, its BattleBusOverride BBID_DonutBus) and the supply drops (BR_Decor_SupplyDropDonut) in red and black with his
// balloon, and his backdrop in the item shop. The Yacht is the build's (events/events.js deadpoolYachtCalendarEvent).
export const donutFlag = "EventFlag.Donut";
export const donutBattleBus = "EventFlag.DonutBattleBus";
export const deadpoolTakeoverEvent = datedEvent("deadpoolTakeover1230");
// 12.30's two CLs: 12.40 came out after those days.
const deadpoolTakeoverBuilds = new Set([12493283, 12624643]);
export function deadpoolTakeoverStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (!deadpoolTakeoverBuilds.has(Number(changelist)) || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  const windows = datedWindows(deadpoolTakeoverEvent, datedSettings(config)[deadpoolTakeoverEvent.id], nowMs,
    seasonMoment(now, null, deadpoolTakeoverEvent.season).getTime());
  return datedParts(windows, nowMs, deadpoolTakeoverEvent.parts);
}

export const donutShopOn = (config = currentEventsConfig(), changelist = currentBuild(), now = new Date()) =>
  sanitizeDonutShop(config?.donutShop) === "on" || Boolean(deadpoolTakeoverStates(now, changelist, config)[0]?.events.length);
