import { getQuest } from "../gamedata/quests.js";
import { isEventActive, misfitToys, scheduleEventFlags, season11WinterFest3 } from "./events.js";
import { onSeason11Replay } from "./hollyjollyransom.js";

export { misfitToys, season11WinterFest3 };

// Save the World's Misfit Toys (11.40, CL-11039906, Update v11.40: "A band of misfit toys are on the loose and they're out for
// vengeance. Help Homebase quell the misfit toy uprising, and unlock Jilly Teacup, the new toy Outlander"). 11.40's QuestMap2 has
// Season11HQuestData's "MISFIT TOYS" callout and Season11HQuestMap's two pages (MisfitToys01, MisfitToys02), all
// EventFlag.Season11.WinterFest.Quests.Phase3, and the quests (Quests/Events/Winter2019/Season_11H, category LTE_Season11H):
// S11_RescueHero_Quest_H1 ("Day Of The Living Ted") to S11_ReactiveFetch_Quest_H7, each granting the next as a hidden reward.
// They pay Snowflake Tickets (EventCurrency_Snowballs) and Gold, and H6 Jilly Teacup (hid_outlander_032_toyoutlander_sr_t01) with
// the Holiday Cheer team perk. Nothing in the data grants the first, so the quest login gives it while the flag is served. The
// quests are reactive ones of any zone (bCanProgressInZone, "Find him in the storm"), so no theater of their own is placed.
// S11_ProtectSurvivor_Quest_H1 is in no page and nothing grants it: not given. The Fortnite Wiki (Misfit Toys): released 14
// January 2020, v11.40's day, on Season 11's replay; Holly Jolly Ransom stays (the Frozen Fjords venture season's questlines).
// 11.50 (CL-11265652) keeps them: its quests and world data are 11.40's.
export const misfitToysFrom = "2020-01-14T00:00:00.000Z";
scheduleEventFlags(misfitToys, () => onSeason11Replay(misfitToysFrom));

export const misfitToysQuests = ["s11_rescuehero_quest_h1"];
export const misfitToysEventQuests = () => (isEventActive(season11WinterFest3) ? misfitToysQuests.filter((questId) => getQuest(questId)) : []);
