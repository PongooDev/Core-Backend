import { currentBuild } from "../builds/context.js";
import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { dungeonsAutumn2020, dungeonsSpring2021, fortnitemares2020, frostnite2019, hollyJollyRansom, isEventActive, newBeginningsVentureFlag, wargamesFlag } from "./events.js";
import { candy } from "./fortnitemares.js";
import { springTickets } from "./spring2019.js";
import { snowflakeTickets } from "./winter2017.js";

// From 12.00 (CL-11556442) Save the World's event quests pay AccountResource:Campaign_Event_Currency, which no item definition
// is: Epic's service paid the season's event tickets for it. 12.30's (CL-12624643) Dungeons pay it, and the Pirate Llama
// they lead to costs 500 Adventure Tickets (the Fortnite Wiki's v12.30), so on 12.30 it is Adventure Tickets
// (AccountResource:EventCurrency_Adventure). 12.00 to 12.21 pay Lunar Tickets, which both llamas of those builds cost (store/catalog.js).
const campaignEventCurrency = "accountresource:campaign_event_currency";
const adventureTickets = "AccountResource:eventcurrency_adventure";
const lunarTickets = "AccountResource:eventcurrency_lunar";
const lunarTicketsBuild = 11556442;
const adventureTicketsBuild = 12493283; // 12.30's earlier CL (Core-Launcher #32), on CL-12624643's data
// From 13.20 (CL-13777676) it is Hit the Road Tickets: Hit the Road's own quests pay it there, and the Rad Llama of Epic's report of
// 30 June 2020 costs 500 of them (events/hittheroad.js). 🟡 Yarrr's Return pays the same before Hit the Road opens. On 14.00 it is Candy
// from the Dungeons' day (events/dungeons.js): Epic's report of 3 September 2020 has them pay it,
// and the Fortnitemares quest line and Hexsylvania's venture levels (14.10). 🟡 While 14.60's winter events run it is Snowflake Tickets, 2019's for the
// same quests: they buy its Holiday Llama (store/catalog.js).
// 🟡 With Mild Meadows (15.30 on) it is Lunar Tickets again: they buy the Lunar Llama its report of 21 January 2021 brings back.
const winterTicketsBuild = 14786821;
const winterRuns = () => Number(currentBuild()) >= winterTicketsBuild && (isEventActive(hollyJollyRansom) || isEventActive(frostnite2019));
// 16.10's Dungeons, Blockbuster and Yarrr!: 🟡 Adventure Tickets, as 12.30's Dungeons and 12.40's Blockbuster, which buy the Pirate Llama Epic's report
// of 30 March 2021 names beside Yarrr!.
const springRuns = () => isEventActive(dungeonsSpring2021) && getItem(adventureTickets);
const roadTicketsBuild = 13777676;
const roadTickets = "AccountResource:eventcurrency_roadtrip";
const campaignTickets = () => (springRuns() ? adventureTickets : isEventActive(newBeginningsVentureFlag) && getItem(lunarTickets) ? lunarTickets : winterRuns() && getItem(snowflakeTickets) ? snowflakeTickets : (isEventActive(dungeonsAutumn2020) || isEventActive(fortnitemares2020)) && getItem(candy) ? candy : Number(currentBuild()) >= roadTicketsBuild && getItem(roadTickets) ? roadTickets
  : Number(currentBuild()) >= adventureTicketsBuild && getItem(adventureTickets) ? adventureTickets
    : Number(currentBuild()) >= lunarTicketsBuild && getItem(lunarTickets) ? lunarTickets : null);

// From 12.30 the Wargames quests pay EventDependentItem:EDI_Wargames_EventCurrency (FortEventDependentItemDefinition): the campaign's event
// currency (TargetReplacementItem) while EventFlag.Outpost is on the calendar (RequiredEventTag), else nothing.
const wargamesEventCurrency = "eventdependentitem:edi_wargames_eventcurrency";
export const isEndedEventItem = (templateId) => String(templateId).toLowerCase() === wargamesEventCurrency && !isEventActive(wargamesFlag);

// What a reward's event currency is granted as; null for any other item.
export const eventCurrencyOf = (templateId) => ([campaignEventCurrency, wargamesEventCurrency].includes(String(templateId).toLowerCase()) ? campaignTickets() : null);

// The season's event tickets, for the alerts that give them (world/theaters.js): those of the build's weekly alert quest (profiles/weeklies.js:
// Summer Tickets in Season 9, Hit the Road's in Season X, Candy and from 11.30 Snowflake Tickets in Season 11, then the campaign's);
// Season 8, before that quest, has Spring Tickets (Update v8.00).
export function seasonTickets() {
  const quest = getQuest("weeklyquest_tiered_completemissionalerts_t01");
  const rewards = [...(quest?.rewards ?? []), ...(quest?.selectableRewards ?? []).flat()].map(({ templateId }) => eventCurrencyOf(templateId) ?? templateId);
  return rewards.find((templateId) => /:eventcurrency_(?!scaling)/i.test(templateId)) ?? springTickets;
}
