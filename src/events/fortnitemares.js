import { pageId, specialBookPages } from "../collectionbook/pages.js";
import { getQuest } from "../gamedata/quests.js";
import { fortnitemares, fortnitemares2020, fortnitemaresPhase2, hexsylvania2019, isEventActive } from "./events.js";
import { mutantStorms2018EventQuests, mutantStormsEventQuests } from "./mutantstorms.js";
import { springBookPages, springEventQuests } from "./spring2018.js";
import { blockbusterEventQuests } from "./blockbuster2018.js";
import { roadTripEventQuests } from "./roadtrip2018.js";
import { birthdayEventQuests } from "./birthday2018.js";
import { birthday2019EventQuests } from "./birthday2019.js";
import { birthday2020EventQuests } from "./birthday2020.js";
import { hitTheRoadEventQuests } from "./hittheroad.js";
import { hordeBashEventQuests } from "./hordebash.js";
import { roboRayEventQuests } from "./roboray.js";
import { doorToDarknessEventQuests, season11IntroQuests } from "./doortodarkness.js";
import { dungeonsEventQuests } from "./dungeons.js";
import { hexsylvania2019EventQuests } from "./hexsylvania2019.js";
import { battleBreakersEventQuests } from "./mythicstormking.js";
import { longRoadHomeEventQuests, timelessEventQuests } from "./longroadhome.js";
import { cramSessionEventQuests } from "./cramsession2018.js";
import { frostniteEventQuests } from "./frostnite2018.js";
import { frostnite2019EventQuests } from "./frostnite2019.js";
import { hollyJollyRansomEventQuests } from "./hollyjollyransom.js";
import { misfitToysEventQuests } from "./misfittoys.js";
import { season12EventQuests } from "./season12quests.js";
import { yarrrsReturnEventQuests } from "./yarrrsreturn.js";
import { spring2019EventQuests } from "./spring2019.js";
import { stormEventQuests } from "./storm2018.js";
import { talesOfBeyondEventQuests } from "./talesofbeyond.js";
import { fourteenDaysSummerQuests } from "./fourteendayssummer.js";
import { wargamesEventQuests } from "./wargames.js";
import { winterBookPages, winterEventQuests } from "./winter2017.js";

// Fortnitemares (Halloween 2017, 1.8): what the event gives on top of its flag (events/events.js).

// The event's quests nothing in the game data grants (Epic's servers handed them out while the event ran), granted at
// quest login while the event runs, for builds whose data has them:
// - HalloweenQuest_2017_Opener ("Hёxin'", 250 Candy): its hidden rewards start every other event quest, the chain the
//   front end's event pages show (Halloween_QuestMapWidget's HalloweenMapPage_01-05: the Opener, TtS_Intro, then the
//   Hexsylvania reactive quests);
// - HalloweenQuest_2017_Hidden_WatchVideo: HBOnboardingFlow plays the Hexsylvania movie (Announce_HexsylvaniaCine)
//   while this quest is in progress and completes it through its client objective;
// - HalloweenQuest_2017_EpicHeroes and _LegendaryHeroes: an Epic and a Legendary Fortnitemares hero to choose, for
//   finishing the Hex Files and Fetch 5 quests;
// - HalloweenQuest_2017_CompleteMissions_<n> ("Vlad World": 30 Hexsylvania missions in a 5+ ... 32+ zone, the
//   ZoneHarvest Fortnitemares hero): 14 variants, one per difficulty, of which Epic gave each player one. Core gives
//   the first, 5+ (🟡: how Epic chose the variant was its server's).
export const fortnitemaresQuests = [
  "halloweenquest_2017_opener",
  "halloweenquest_2017_hidden_watchvideo",
  "halloweenquest_2017_epicheroes",
  "halloweenquest_2017_legendaryheroes",
  "halloweenquest_2017_completemissions_1"
];

// Part 2 ("Vlad Moon Rising") starts with HalloweenQuest_2017_Hidden_3, done once Destroy 5 and 6 are (HasCompletedQuest),
// whose hidden reward is Fetch 3 and so the rest: the Candy Corn LMG (Fetch 6), KillVlad's Sanguine Dusk and Fetch 5's hero to
// choose. 1.8's to 1.9.1's GatherCollect 2 grants it; from 6.20 (CL-4497486) to 6.31 (CL-4573279) no quest does, so Epic's
// servers gave it with Part 2 (Update v6.22: "Fortnitemares Part 2 quests are now available!"), whose flag Core serves from 6.22.
export const fortnitemaresPart2Quests = ["halloweenquest_2017_hidden_3"];

export const candy = "AccountResource:eventcurrency_candy";

// The requesting build's event quests, when the event runs there (and the Mutant Storms' and their 2.3 return's,
// events/mutantstorms.js, Survive the Holidays', events/winter2017.js, Spring It On!'s, events/spring2018.js, and Into the
// Storm's, events/storm2018.js, Blockbuster's, events/blockbuster2018.js, Road Trip's, events/roadtrip2018.js, the
// Birthday's, events/birthday2018.js, Cram Session's, events/cramsession2018.js, Frostnite's, events/frostnite2018.js, and
// 9.00's Wargames', events/wargames.js, Tales of Beyond's, events/talesofbeyond.js, 9.30's 14 Days of Summer's,
// events/fourteendayssummer.js, 9.40's 2nd Birthday's, events/birthday2019.js, 10.00's Hit the Road's,
// events/hittheroad.js, 10.20's The Long Road Home's and 10.40's Timeless', events/longroadhome.js, 11.01's The
// Door to Darkness', events/doortodarkness.js, 11.10's Wolfy Business', Bladey Acres' and Match Maker's,
// events/hexsylvania2019.js, 11.20's Dungeons', events/dungeons.js, Battle Breakers', events/mythicstormking.js, and 11.30's Holly
// Jolly Ransom's and Frostnite's, events/hollyjollyransom.js and events/frostnite2019.js, 11.40's Misfit Toys', events/misfittoys.js,
// 13.20's Yarrr's Return's, events/yarrrsreturn.js, Season 12's, events/season12quests.js, and 13.30's 3rd Birthday's,
// events/birthday2020.js; 1.7.2's Horde Bash's, events/hordebash.js, and 16.20's Robo-Ray's, events/roboray.js).
export function eventQuests() {
  const fortnitemaresParts = [...fortnitemaresQuests, ...(isEventActive(fortnitemaresPhase2) ? fortnitemaresPart2Quests : [])];
  // 2020's starts with the Ventures (events/fortnitemares2020.js).
  return [...(isEventActive(fortnitemares) && !isEventActive(fortnitemares2020) ? fortnitemaresParts.filter((questId) => getQuest(questId)) : []), ...mutantStormsEventQuests(),
    ...winterEventQuests(), ...mutantStorms2018EventQuests(), ...springEventQuests(), ...stormEventQuests(),
    ...blockbusterEventQuests(), ...roadTripEventQuests(), ...birthdayEventQuests(), ...cramSessionEventQuests(), ...frostniteEventQuests(),
    ...spring2019EventQuests(), ...wargamesEventQuests(), ...talesOfBeyondEventQuests(), ...fourteenDaysSummerQuests(),
    ...birthday2019EventQuests(), ...hitTheRoadEventQuests(), ...longRoadHomeEventQuests(), ...timelessEventQuests(),
    ...season11IntroQuests(), ...doorToDarknessEventQuests(), ...hexsylvania2019EventQuests(), ...dungeonsEventQuests(), ...battleBreakersEventQuests(),
    ...hollyJollyRansomEventQuests(), ...frostnite2019EventQuests(), ...misfitToysEventQuests(), ...yarrrsReturnEventQuests(),
    ...season12EventQuests(), ...birthday2020EventQuests(), ...hordeBashEventQuests(), ...roboRayEventQuests()];
}

// The event's collection book pages, the "Fortnitemares Items" category (CollectionCategoryTable Halloween2017): its
// heroes (Skull Trooper Jonesy, Marine Corpse Ramirez...) and its survivors (the Monster 'Cosplayer' packs' husks,
// trolls...), whose Super Rare section gives the Jack-O-Launcher.
// The client lists a page only once its book profile holds the page item (collectionbook/pages.js; 1.8's
// UFortCollectionBookPage init sub_4F7260 reads the row named by the item and nothing else), and nothing in 1.8's data
// grants these: homebaseonboarding's hidden rewards unlock the 32 standard pages only, and no quest, card pack or
// book reward names a PageSpecial_* page. 🟡 Epic's servers gave them while the event ran; Core gives them to every
// book profile of a build that runs the event (profiles/setup.js), when the book first loads there.
// 11.10's Fortnitemares (events/hexsylvania2019.js) gives them too: Update v11.10's "Jack-O-Launcher returns! Collect all the
// Costume Party Survivors to unlock this returning launcher!" is the survivors page's last section,
// section_Workers_Halloween2017_SuperRare (the Legendary Lobber, Smasher and Troll), whose reward is the launcher's pack
// (CardPack_Ranged_Launcher_Halloween_SR, cardpacks/contents.js).
export const fortnitemaresPages = ["PageSpecial_Halloween2017_Heroes", "PageSpecial_Halloween2017_Workers"];

// The requesting build's special pages: Fortnitemares' when the event runs there, and Survive the Holidays'
// (events/winter2017.js) and the rest nothing grants (collectionbook/pages.js) wherever the data has them, and Luck of the
// Storm's (events/spring2018.js) while it runs.
export function eventBookPages() {
  return [...new Set([...(isEventActive(fortnitemares) || isEventActive(hexsylvania2019) ? fortnitemaresPages.map(pageId).filter(Boolean) : []),
    ...winterBookPages(), ...springBookPages(), ...specialBookPages()])];
}
