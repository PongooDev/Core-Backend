import { datedEvent, datedModesOf, shiftedDatedSchedule, validDatedSchedule } from "../events/datedflags.js";
import { season4Flag, season4Settings, spacedOdditySchedule } from "../events/season4flags.js";
import { battleBusChoice, battleBusGroups } from "../events/battlebus.js";
import { defaultTheEndBlackHole, theEndBlackHoleWindow, theEndBuild } from "../events/theend.js";

// The admin panel's Events page, in plain words (Core-Backend #351): each event as players know it, the builds it is on, its
// state now ("on now", "scheduled", "off", "follows Epic's dates") and one control (Off, Epic's dates, Custom start/end, Start
// now). It is a view over the stores the events already have (events config rocketLaunch, season4Flags.oddities,
// datedFlags, stormDestruction, contentUpdates, meteorStrike and the event mode), so their own routes and saved settings are
// unchanged; scheduleEventPatch turns the one control into those stores' settings.

// Each event: kind "build" (it runs on its builds by itself, as Epic ran it; the event mode above them switches it), or one
// with a schedule of its own. ranges are the changelists players see it on (the "what players see now" line).
export const eventCards = [
  { id: "hordeBash2017", kind: "build", seasons: [1], name: "Horde Bash (Challenge the Horde)", builds: "1.7.2", ranges: [[3700114, 3700114]],
    about: "Save the World's first Challenge the Horde: the horde map and Skill Tree, Scavenger Tickets, the Scavenger Choice Llama and its quests.", flags: ["EventFlag.Horde"] },
  { id: "fortnitemares2017", kind: "build", seasons: [1], name: "Fortnitemares 2017", builds: "1.8 – 1.9", ranges: [[3724489, 3757339]], force: "force_fortnitemares",
    about: "Save the World's Halloween: Hexsylvania, Candy, the Fortnitemares Llama and its quests.", flags: ["EventFlag.Fortnitemares"] },
  { id: "mutantStorms", kind: "build", seasons: [1, 2], name: "Mutant Storms", builds: "1.9.1 – 1.10, 2.3 – 2.4.2", ranges: [[3775276, 3790078], [3847564, 3870737]],
    force: "force_mutantstorms", about: "Save the World's storm mission alerts with Storm Tickets, the Vindertech (1.9.1 – 1.10) or Hydraulic (2.3 – 2.4.2) quests and llamas.",
    flags: ["EventFlag.Vindertech", "EventFlag.ActiveStorms", "EventFlag.ActiveMiniBosses"] },
  { id: "winter2017", kind: "build", seasons: [2], name: "Survive the Holidays (Winterfest 2017)", builds: "1.11 – 2.2", ranges: [[3807424, 3841827]], force: "force_winter2017",
    about: "Mini-Boss alerts, Snowflake Tickets and Holiday Survival Llamas; in Battle Royale (1.11 – 2.1) the winter lobby, the holiday Battle Bus and gift supply drops.",
    flags: ["EventFlag.Winter2017", "EventFlag.PassiveStorms", "EventFlag.LobbyWinterDecor", "EventFlag.WinterBattleBus", "EventFlag.SupplyDropGift"] },
  { id: "spring2018", kind: "build", seasons: [2, 3], name: "Spring It On!", builds: "2.5 – 3.3", ranges: [[3889387, 3942182]],
    about: "Valentine's and Lunar New Year quests, Firecracker Tickets and the Spring Llama; Brave Beginnings from 3.1, Luck of the Storm on 3.3.",
    flags: ["EventFlag.Spring2018Valentines", "EventFlag.Spring2018Phase1", "EventFlag.Spring2018Phase2", "EventFlag.Spring2018Phase3", "EventFlag.PassiveStorms", "EventFlag.PassiveMiniBosses"] },
  { id: "contentUpdates", kind: "contentUpdates", seasons: [2], name: "Season 2 loot updates", builds: "1.11 – 2.4", ranges: [[3807424, 3858292]],
    about: "Epic's loot hotfixes of Season 2 (new and vaulted items). A gameserver takes them when it starts.", flags: [] },
  { id: "storm2018", kind: "build", seasons: [3], name: "Into the Storm", builds: "3.5.1 – 3.6", ranges: [[4000805, 4019403]],
    about: "Survive the Storm's return, Mutant Storm alerts with Storm Tickets and the Into the Storm Llama; the Encore from 3.5.2.",
    flags: ["EventFlag.Storm2018Phase1", "EventFlag.Storm2018Phase2", "EventFlag.SurviveTheStorm", "EventFlag.ActiveStorms", "EventFlag.PassiveMiniBosses"] },
  { id: "meteorStrike", kind: "choice", seasons: [3], name: "Meteor shower (Season 3's finale)", builds: "3.6", ranges: [[4019403, 4019403]],
    about: "How far the comet's meteor shower has gone. Restart the game and the server after a change.", flags: [] },
  { id: "blockbuster2018", kind: "build", seasons: [4], name: "Blockbuster", builds: "4.0 – 4.5", ranges: [[4039451, 4166199]],
    about: "Save the World's Blockbuster quest line (Parts 1 to 4), Mini-Boss alerts with Blockbuster Tickets, the Blockbuster Llama; the Season 4 lobby.",
    flags: ["EventFlag.Blockbuster2018Phase1", "EventFlag.Blockbuster2018Phase2", "EventFlag.Blockbuster2018Phase3", "EventFlag.Blockbuster2018Phase4", "EventFlag.ActiveMiniBosses", "EventFlag.PassiveStorms", "EventFlag.LobbySeason4"] },
  { id: "rocket", kind: "rocket", seasons: [4], name: "Rocket launch (Blast Off)", builds: "4.5", ranges: [[4159770, 4166199]], startLabel: "Launches at",
    about: "The villain lair's rocket counts down, launches, cracks the sky and leaves the lair gone. Matches running then play it.",
    flags: ["EventFlag.BR_S4_Geode_Countdown", "EventFlag.BR_S4_Geode_Begin", "EventFlag.BR_S4_Geode_Over", "EventFlag.BR_S4_Rift_Growth"] },
  { id: "oddities", kind: "oddities", seasons: [4], name: "Rifts of July (objects vanish and appear)", builds: "4.5", ranges: [[4159770, 4166199]],
    startLabel: "First rift forms", endLabel: "Last object rifted",
    about: "Eight rifts take the map's objects away (the Durrr Burger head, the Tomato Head …) or bring new ones in, one a day.",
    flags: ["EventFlag.BR_S4_Oddity_01_Tell … _08_Tell", "EventFlag.BR_S4_Oddity_01_Event … _08_Event"] },
  { id: "roadTrip2018", kind: "build", seasons: [5], name: "Road Trip and Challenge the Horde", builds: "5.0 – 5.41", ranges: [[4204761, 4363240]],
    about: "Save the World's Road Trip quests, Road Trip Tickets and llama, and Challenge the Horde; the Season 5 lobby.",
    flags: ["EventFlag.RoadTrip2018", "EventFlag.Horde", "EventFlag.LobbySeason5"] },
  { id: "birthday", kind: "dated", dated: "birthday", seasons: [5], name: "Birthday Challenges (Fortnite's 1st Birthday)", builds: "5.10 – 5.21", ranges: [[4225813, 4288479]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "The Birthday Challenges (a back bling, emoticon and spray), the birthday Battle Bus and supply drops, and Save the World's Birthday quests and llama." },
  { id: "tomatoRift", kind: "dated", dated: "tomatoRift", seasons: [5], name: "Tomato Town's rift", builds: "5.21", ranges: [[4288479, 4288479]],
    key: "tell", endStep: "event", startLabel: "Rift forms", endLabel: "Stone tomato head appears",
    about: "A rift forms over Uncle Pete's Pizza Pit, then spits out a stone tomato head." },
  { id: "cube", kind: "dated", dated: "cube", seasons: [5], name: "The Cube (Kevin)", builds: "5.30 – 5.41", ranges: [[4305896, 4363240]],
    key: "spawn", endStep: "lake", nowLeadSeconds: 30, startLabel: "The Cube appears", endLabel: "It sinks into Loot Lake",
    about: "The purple crack and its lightning (5.30), the Cube appearing, rolling to its seven runes and sinking into Loot Lake (5.40 – 5.41)." },
  { id: "highStakes", kind: "dated", dated: "highStakes", seasons: [5], name: "High Stakes", builds: "5.40 – 5.41", ranges: [[4352937, 4363240]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "The High Stakes Challenges (play The Getaway, damage Jewel carriers, pick up Jewels)." },
  { id: "stormDestruction", kind: "storm", seasons: [5], name: "Storm Destruction (the storm destroys builds)", builds: "5.40 – 5.41", ranges: [[4352937, 4363240]],
    about: "The storm's edge flashes and destroys structures in the last four circles. Restart the game and the server after a change.", flags: ["Athena.bMegaStormEnabled (hotfix)"] },
  { id: "cramSession2018", kind: "build", seasons: [6], name: "Cram Session", builds: "6.00 – 6.10", ranges: [[4395664, 4480234]],
    about: "Save the World's Season 6 mini-event: Mini-Boss alerts with Gold, its quest lines and Weekly Store weapons; the Season 6 lobby.",
    flags: ["EventFlag.ActiveMiniBosses", "EventFlag.PassiveStorms", "EventFlag.LobbySeason6"] },
  // Its flags are served to 6.20 too, but 6.20's island scripting watches POI0, POI1 and the crack instead (events/events.js).
  { id: "island", kind: "dated", dated: "island", seasons: [6], name: "Floating island", builds: "6.00 – 6.10", ranges: [[4395664, 4480234]],
    key: "lake", endStep: "home", startLabel: "Rises over Loot Lake", endLabel: "Back over Loot Lake",
    about: "The island over Loot Lake floats to the seven runes the Cube lifted and back. Needs the build's server-assets pak." },
  // 6.30's: the same BP_Distant_Fog with its own two events and the snowstorm without the iceberg (events/distantfog.js).
  { id: "distantFog630", kind: "dated", dated: "distantFog630", seasons: [6], name: "The Ice King's snowstorm", builds: "6.30", ranges: [[4573096, 4573096]],
    key: "approach", endStep: "overlap", startLabel: "The snowstorm drifts in", endLabel: "It reaches 6.30's end point",
    about: "The snowstorm the iceberg comes in, in the distance off the island's south-west: 6.30's BP_Distant_Fog slides its fog bank along a spline while BR_S6_Approach_01 is active (its progress is the event's own) and BR_S6_Approach_02 holds it at 6.30's end point; with neither on it is hidden. 6.30's backdrop has the fog but no iceberg (that is 6.31's). 🟡 Epic's hours aren't recorded: the approach runs from Update v6.30's day (14 November 2018) to Update v6.31's (27 November), then it holds at the end point to Season 6's end." },
  // 6.31's alone: its Athena_Background has BP_Distant_Fog's SM_Iceberg, which the two events slide in (events/distantfog.js).
  { id: "distantFog", kind: "dated", dated: "distantFog", seasons: [6], name: "The Ice King's iceberg", builds: "6.31", ranges: [[4573279, 4573279]],
    key: "approach", endStep: "overlap", startLabel: "The iceberg drifts in", endLabel: "It reaches the island",
    about: "The iceberg in the distance off the island's south-west, at the end of Season 6: BP_Distant_Fog slides its SM_Iceberg along a spline while BR_S6_Approach_03 is active (its progress is the event's own), and BR_S6_Approach_Overlap puts it at 6.31's end point at once. 6.31 is the only build whose backdrop has the iceberg. 🟡 Epic's hours aren't recorded: the approach runs from Update v6.31's day (27 November 2018) to 5 December, the overlap the last day before Season 7." },
  { id: "fortnitemares2018", kind: "build", seasons: [6], name: "Fortnitemares 2018", builds: "6.20 – 6.31", ranges: [[4497486, 4573279]],
    about: "The Cube Monsters' modes, the Fortnitemares Challenges, the Halloween lobby and Battle Bus; Save the World's Fortnitemares Part 1 (Hexsylvania, Candy), and on 6.22 to 6.31 Part 2 (Battle Royale's Fortnitemares is over there: its challenges stay).",
    flags: ["EventFlag.Fortnitemares", "EventFlag.FortnitemaresPhase1", "EventFlag.FortnitemaresPhase2 (6.22 – 6.31)", "EventFlag.ActiveMiniBosses", "EventFlag.LTM_Fortnitemares", "EventFlag.LobbySeason6Halloween (6.20, 6.21)", "EventFlag.HalloweenBattleBus (6.20, 6.21)", "POI0 (6.20, 6.21)", "POI1 (6.22)", "EventFlag.LTM_LilKevin (6.21 – 6.31)", "EventFlag.Fortnitemares_Part4 (6.21)"] },
  // 6.21's Fortnitemares island decor (events/holidaydecor.js): HW_01 to HW_08 on their dates.
  { id: "fortnitemaresDecor", kind: "dated", dated: "fortnitemaresDecor", seasons: [6], name: "Fortnitemares' island decor", builds: "6.21", ranges: [[4526925, 4526925]],
    key: "decor", endOfKey: true, startLabel: "The decor starts", endLabel: "The decor ends",
    about: "Battle Royale's Halloween decor on the island: ghosts, jack-o'-lanterns, gravestones, haunted houses, witches and webs in Tilted Towers, Pleasant Park, Lazy Links, Paradise Palms, Retail Row, Risky Reels, Junk Junction, Leaky Lake, Flush Factory and the buildings around them. The Fortnitemares Challenges' Destroy a Ghost Decoration in different Named Locations needs them. From 26 October 2018 to the Butterfly (4 November, 1 PM ET); the Fortnitemares Challenges' switch on brings them always. The decor appears in a running match once it starts. 🟡 Epic's own times aren't recorded.",
    flags: ["HW_01", "HW_02", "HW_03", "HW_04", "HW_05", "HW_06", "HW_07", "HW_08"] },
  { id: "butterfly", kind: "dated", dated: "butterfly", seasons: [6], name: "The Butterfly (the Cube's end)", builds: "6.21", ranges: [[4526925, 4526925]],
    key: "butterfly", startLabel: "The Butterfly happens",
    about: "The Cube cracks and drains into the lake, then bursts: every player in a match goes to the In-Between and back. Matches running then play it. Fortnitemares' modes end with it and Solo, Duos and Squads come back; Before the event puts the map back as it was, the Fortnitemares modes with it." },
  // 7.00's (events/events.js): Save the World's Season 7 Warmup.
  { id: "season7Warmup2018", kind: "build", seasons: [7], name: "Season 7 Warmup", builds: "7.00 – 7.40", ranges: [[4629139, 5046157]],
    about: "Save the World's start of Season 7: Mutant Storm alerts with Snowflake Tickets (10 a day), Mini-Boss alerts back to normal (no tickets), the Frostbite in the Weekly Store, Airheart in the Event Store and, on 7.00, the Legendary Troll Stash Llama for 1,000 tickets; the Season 7 lobby.",
    flags: ["EventFlag.ActiveStorms", "EventFlag.PassiveMiniBosses", "EventFlag.LobbySeason7"] },
  // The Block (events/block.js): the map's, so `always`: served with the seasonal events off or another event mode, and
  // never off (that leaves an empty crater no build showed).
  { id: "block700", kind: "dated", dated: "block700", seasons: [7], name: "The Block", builds: "7.00", ranges: [[4629139, 4629139]], always: true,
    key: "block", startLabel: "The Block lands",
    about: "The slab that crushed Risky Reels. 7.00 shows Risky Reels until the Block lands (The Game Awards 2018, 7 December 01:30 UTC on Season 7's replay), then the blank Block with its signs; 7.00 has none of the community builds. A match keeps what it started with, so a change shows from the next match. 🟡 Epic's minute isn't recorded: the show's start." },
  { id: "block710", kind: "dated", dated: "block710", seasons: [7], name: "The Block's community builds", builds: "7.10", ranges: [[4667333, 4667333]], always: true,
    key: "slab1", endStep: "slab4", startLabel: "Grimy Greens goes up", endLabel: "DM Arena goes up",
    about: "7.10's four community-built islands on the Block, each a level in its paks: Grimy Greens (KAANCITAK; 7.10 shipped with it on 18 December, so it is up from the replay's first day), Risky Runways (AKE, 23 December), Mysterious Markets (Bludriv, 30 December), DM Arena (KojackNumber2, 8 January, on to the season's end). A match keeps the one it started with, so a change shows from the next match; with none on (a custom schedule's gap) the Block is empty. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  // 7.10's (events/fourteendays.js, events/events.js): the 14 Days of Fortnite's challenges on their dates, and Frostnite.
  { id: "fourteenDays", kind: "dated", dated: "fourteenDays", seasons: [7], name: "The 14 Days of Fortnite", builds: "7.10", ranges: [[4667333, 4667333]],
    key: "challenges", endStep: "extended", startLabel: "Challenges start", endLabel: "Extension ends",
    about: "The 14 Days of Fortnite challenges: the first at the start, one more each day for thirteen days, a gift each and the 14 Days ribbon for all fourteen (from 19 December 2018, 9 AM ET, to 2 January, and back for 7 to 14 January). Its modes are the Battle Royale game modes' (Original dates).",
    flags: ["EventFlag.LTM_14DaysOfFortnite", "CalendarEvent_Season7_14DaysOfFortnite"] },
  // 7.10's holiday decor (events/holidaydecor.js): the Winter Bus and the holiday supply drops on their dates.
  { id: "holidayDecor", kind: "dated", dated: "holidayDecor", seasons: [7], name: "The holiday Battle Bus, supply drops and decor", builds: "7.10", ranges: [[4667333, 4667333]],
    key: "decor", endOfKey: true, startLabel: "The decor starts", endLabel: "The decor ends",
    about: "Battle Royale's festive Winter Bus (with its Christmas music), the holiday supply drops and the island's decor (string lights, wreaths, llama lawn ornaments, snowflakes, Christmas trees and the giant candy canes the 14 Days' challenges visit), from the 14 Days of Fortnite's start (19 December 2018, 9 AM ET) to 15 January 2019. The 14 Days' switch on brings the island's decor too. The lobby is Season 7's own snowy one, which 7.10 always shows. A match takes the bus and supply drops it starts with, and the decor appears in a running match once it starts. 🟡 Epic's end isn't recorded.",
    flags: ["TopSecret", "HLDY_01", "HLDY_02", "HLDY_03", "HLDY_04", "HLDY_05", "HLDY_06", "HLDY_07"] },
  { id: "frostnite2018", kind: "build", seasons: [7], name: "Frostnite", builds: "7.10 – 7.40", ranges: [[4667333, 5046157]],
    about: "Save the World's Frostnite: the quest map's Frostnite page, its theater on the world map (the Endless missions at every Frostnite difficulty, each week's challenge from Slip Out on, its own backpack), its WinterQuest_2018 quests, the Winter Llama for Snowflake Tickets and Cloaked Shadow in the Event Store.",
    flags: ["EventFlag.Frostnite"] },
  // 7.20's (events/block.js, events/icestorm.js): the Block's two builds, and the Ice Storm Challenges on their dates.
  { id: "block720", kind: "dated", dated: "block720", seasons: [7], name: "The Block's community builds", builds: "7.20", ranges: [[4727874, 4727874]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Looming Llama goes up", endLabel: "Omega Pyramid goes up",
    about: "7.20's two community-built islands on the Block, each a level in its paks: Looming Llama (Stormhawk; 7.20 shipped with it on 15 January, so it is up from the replay's first day) and Omega Pyramid (Directingpete, Content Update v7.20, 22 January, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  { id: "iceStorm", kind: "dated", dated: "iceStorm", seasons: [7], name: "The Ice Storm Challenges", builds: "7.20", ranges: [[4727874, 4727874]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "The Ice Storm Challenges: three at the start, two more each day for five days (destroy the Ice Legion), the Blue Metallic wrap for six and the Winter's Thorn glider for all (from the Ice Storm, 19 January 2019, 11 AM PST, to 28 January). Its modes, the Ice Storm's Solo, Duos and Squads, are the Battle Royale game modes' (Original dates). 🟡 The end is the wiki's last day.",
    flags: ["EventFlag.LTM_WinterDeimos", "CalendarEvent_Season7_WinterDeimos"] },
  // 7.20's Ice King (events/icestorm.js): held before the event by default, started by the admin (Core-Backend #354), and its
  // snow (7.20's two states, SP's). Two ways to start it (CoreV2 #490): Start now plays the storm 30 seconds on in the
  // matches running (already on their playlist, so the default modes' get no Ice Legion), and Start in 5 minutes
  // (soonLeadSeconds) gives the time to queue a match, which then is the Ice Storm's (events/ltms.js iceStormMatchBucket)
  // and gets the Ice Legion after the storm. A match's playlist is set when it is assigned, so no admin change can give a
  // running default match the Ice Legion's missions.
  { id: "iceKing", kind: "dated", dated: "iceKing", seasons: [7], name: "The Ice King's Ice Storm", builds: "7.20", ranges: [[4727874, 4727874]],
    key: "storm", nowLeadSeconds: 30, soonLeadSeconds: 300, soonLabel: "Start in 5 minutes", startLabel: "The Ice Storm starts",
    nowConfirm: "Start the Ice Storm in 30 seconds? The matches running now play it, but they started on the normal Solo, Duos and Squads, so no Ice Fiends come to them. For the Ice Fiends, use Start in 5 minutes and then start a new match.",
    soonConfirm: "Start the Ice Storm in 5 minutes? Start a Solo, Duos or Squads match after this: it runs as the Ice Storm's mode, plays the storm, and the Ice Fiends and Brutes come right after it. A match already running plays the storm without them.",
    about: "The ice sphere over Polar Peak, the Ice King in it, the TVs' weather warning and countdown, the sphere's 24-hour clock, then the storm: the Ice King breaks out, the storm pauses, a blizzard covers the island in snow and the Ice Legion comes. To see the storm and the Ice Fiends: press Start in 5 minutes, then start a Solo, Duos or Squads match and stay alive until about 2 minutes after the storm. Matches started in the half hour before the storm are the Ice Storm's (the lobby still shows Solo, Duos and Squads), and only those get the Ice Legion (7.20's own rule: the Ice Legion's spawners are in the Ice Storm playlists). Start now plays the storm 30 seconds later in the match you're already in, without the Ice Legion: that match started on the normal playlist. Custom picks the storm's time yourself (the same rule: start the match after setting it). A match that starts after the storm starts under snow, without the storm, on the Ice Storm modes with the Ice Legion. To play the storm again, set Before the event first. 🟡 Epic's hours before the storm aren't recorded." },
  { id: "iceKingSnow", kind: "choice", choice: "iceKingSnow", seasons: [7], name: "The Ice Storm's snow", builds: "7.20", ranges: [[4727874, 4727874]],
    about: "The island's snow on 7.20. 7.20 has two snow states (no stages in between: the melting came with later updates): Season 7's own snow, and the whole island under snow after the storm. Follows the storm by default. A match keeps the snow it started with; the storm itself spreads the snow over the island in the matches running then." },
  // 7.30's (events/block.js, events/icestorm.js, events/festivus.js): the Block's two builds, the Ice Storm's snow melting,
  // Showtime and its challenges on their dates.
  { id: "block730", kind: "dated", dated: "block730", seasons: [7], name: "The Block's community builds", builds: "7.30", ranges: [[4834550, 4834550]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "CoLLAMAsseum goes up", endLabel: "Streat Festival goes up",
    about: "7.30's two community-built islands on the Block, each a level in its paks: CoLLAMAsseum (Zarbot; 7.30 shipped with it on 29 January, so it is up from the replay's first day) and Streat Festival (NIBLL, the wiki's Lunar Street Festival, 5 February, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  { id: "iceStormMelt", kind: "dated", dated: "iceStormMelt", seasons: [7], name: "The Ice Storm's snow melting", builds: "7.30", ranges: [[4834550, 4834550]],
    key: "melt", startLabel: "The snow starts melting", endLabel: "The snow is gone",
    about: "The island's snow on 7.30: under the Ice Storm's snow as 7.30 shipped (from the replay's first day to Update v7.30's day, 29 January), then melting to Season 7's own snow by 1 February (the Fortnite Wiki's \"The snow melted\"). A match keeps the snow it started with: the further into the melt it starts, the less snow. Off leaves Season 7's own snow. 7.30 has no Ice King: its paks no longer have the sphere's or the storm's levels. 🟡 The days', no hours (00:00 UTC).",
    flags: ["SP", "SP1"] },
  { id: "festivus", kind: "dated", dated: "festivus", seasons: [7], name: "Showtime (Marshmello's concert)", builds: "7.30", ranges: [[4834550, 4834550]],
    key: "show", startLabel: "The show starts",
    about: "The stage on Pleasant Park's field from Update v7.30's day (29 January) to the encore, the countdown to each show, and the two ten-minute shows (2 February 2019, 11 AM and 11 PM PST). The concert itself plays only in Party at Pleasant Park, the Battle Royale game mode of its own (Original dates); every other match has the stage from its start. A match keeps the field it started with. 🟡 The stage's hours aren't recorded (00:00 UTC on the 29th).",
    flags: ["FLevel", "F0", "F1"] },
  { id: "showtime", kind: "dated", dated: "showtime", seasons: [7], name: "The Showtime Challenges", builds: "7.30", ranges: [[4834550, 4834550]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "The Showtime Challenges: search a Showtime poster (Mello Made It Right) at the start, and from the next day visit the Showtime venue (Keep It Mello) and use Keep It Mello at Trucker's Oasis, the Ice Cream Parlor and Frozen Lake (Marshy Smasher); the Showtime banner for all three (from 30 January to 2 February 2019). 🟡 The wiki's days, 00:00 UTC.",
    flags: ["EventFlag.LTE_Festivus", "CalendarEvent_Season7_Festivus"] },
  // 7.40's (events/block.js, events/overtime.js, events/s8leadup.js): the Block's two builds, the Overtime Challenges and
  // the lead-up to Season 8 (its tremors on 7.30 too) on their dates.
  { id: "block740", kind: "dated", dated: "block740", seasons: [7], name: "The Block's community builds", builds: "7.40", ranges: [[5046157, 5046157]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Oily Oaks goes up", endLabel: "Colossal Compound goes up",
    about: "7.40's two community-built islands on the Block, each a level in its paks: Oily Oaks (MrSlickWillyz; 7.40 shipped with it on 14 February, so it is up from the replay's first day) and Colossal Compound (Aril_lian1, Content Update v7.40, 19 February, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  { id: "overtime", kind: "dated", dated: "overtime", seasons: [7], name: "The Overtime Challenges", builds: "7.40", ranges: [[5046157, 5046157]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Share the Love's Overtime Challenges: four free ones at the start and more on the 3rd, 6th and 9th day; 13 of them give the Season 8 Battle Pass token and the Overtime banner, some the Valentine wrap, the True Form and Season 7 loading screens and the Vines contrail; Battle Pass owners also get Powder's, Trog's and Onesie's styles (Battle Pass tiers 47, 71 and 87, then 5, 10 and 15 free challenges). From Update v7.40's day, 14 February 2019, to the season's end (the Fortnite Wiki's 14 to 28 February). 🟡 00:00 UTC. On a Season 8 build (8.00 to 8.51) the token becomes Season 8's, and the Battle Pass tab's Claim button gives the Season 8 Battle Pass for it.",
    flags: ["EventFlag.LTE_S7_OverTime", "CalendarEvent_Season7_OverTime"] },
  { id: "earthquakes", kind: "dated", dated: "earthquakes", seasons: [7], name: "The earthquakes (Season 8's lead-up)", builds: "7.30 – 7.40", ranges: [[4834550, 5046157]],
    // The first crack and a tremor at the time (datedflags.js, the cracks' lead). 7.40 reads the cracks as a match starts, so
    // watching the first one open takes a match that starts before it: Start in 10 minutes.
    key: "cracks", nowLeadSeconds: 30, soonLeadSeconds: 600, soonLabel: "Start in 10 minutes", startLabel: "The first crack opens (7.30: a tremor)",
    nowConfirm: "Start the earthquakes in 30 seconds? The matches running now feel a tremor then. On 7.40 they keep the ground they started with: the first crack is there from the next match. To watch it open, use Start in 10 minutes and then start a new match.",
    soonConfirm: "Start the earthquakes in 10 minutes? A 7.40 match that starts before then feels the tremor and sees the first crack open, southwest of Tomato Temple; a 7.30 match feels the tremor.",
    about: "The Prisoner's earthquakes. Tremors shake the island from Content Update v7.30's day (5 February 2019; 7.30 and 7.40). On 7.40 the ground then cracks open crack by crack at Epic's hours: the first two on 14 February (southwest of Tomato Temple and of the Block, Lazy Bridge partly falling in), then one or two a day, the 26th through Tilted Towers on 27 February, bringing down its News HQ; after that every crack stays open. A match keeps the cracks it started with and opens the next at its hour. Custom picks when the first crack opens, with a tremor; the other 25 follow at Epic's spacing over 13 days, so a time 14 days ago has every crack open from the next match. The 50 tremors are hours apart, as in the build, so most matches have none. 🟡 The cracking's start, 12 February 09:00 UTC, is the one that puts the cracks on the wiki's days at the hours Epic's 2026 replay showed; the tremors' days have no hours (00:00 UTC).",
    flags: ["EQ", "EQ2", "EQH"] },
  { id: "s8Heat", kind: "dated", dated: "s8Heat", seasons: [7], name: "The Wailing Woods drying up", builds: "7.40", ranges: [[5046157, 5046157]],
    key: "heat", endStep: "burnt", startLabel: "The woods start drying", endLabel: "The woods are burnt brown",
    about: "The heat before the volcano: the Wailing Woods' grass browns from 24 February 2019 (the west first) and the forest, the Block and parts of Tomato Temple and Lonely Lodge are all brown by 27 February, to the season's end. A match keeps the colour it started with. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC).",
    flags: ["HP", "HP1"] },
  // 7.40 to 8.20's (events/siphon.js, PongooDev/CoreV2#557): not an event flag, AthenaGameData and AthenaResourceRates rows.
  { id: "siphon", kind: "choice", choice: "siphon", seasons: [7, 8], name: "Siphon and material changes (Solo, Duos, Squads)", builds: "7.40 – 8.20", ranges: [[5046157, 5625478]], always: true,
    about: "Update v7.40's Pop-up Cup rules in the core modes: 50 health or shield and 50 of each material per elimination, a 500 cap on each material and 40% more from harvesting. On in 7.40 and 8.00, as Epic ran them; Update v8.20 took it out of the core modes (Arena kept it), so 8.20 has it off. Restart the game and the server after a change. On 8.20 off leaves its paks' 500 cap and the materials dropped on elimination, which no hotfix row can take out of the core modes alone.",
    flags: ["AthenaGameData Default.Siphon.* (hotfix)"] },
  // 8.00's (events/events.js): Season 8's lobby; its other new flag, EventFlag.Spring2019, is Save the World's (the
  // spring2019 card).
  // 8.00's Block (events/block.js): its two builds on their dates.
  { id: "block800", kind: "dated", dated: "block800", seasons: [8], name: "The Block's community builds", builds: "8.00", ranges: [[5203069, 5203069]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Cryptic Castle goes up", endLabel: "Turtle Temple goes up",
    about: "8.00's two community-built islands on the Block, each a level in its paks: Cryptic Castle (HellraiserGaming; 8.00 shipped with it on 28 February 2019, so it is up from the replay's first day) and Turtle Temple (BOTIMUS-PRIME, v8.01, 6 March, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  // 8.20's Block (events/block.js): its two builds on their dates, Tropical Treetops coming back after the Mansion's day.
  { id: "block820", kind: "dated", dated: "block820", seasons: [8], name: "The Block's community builds (8.20)", builds: "8.20", ranges: [[5625478, 5625478]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Tropical Treetops goes up", endLabel: "Mysterious Mansion goes up",
    about: "8.20's two community-built islands on the Block, each a level in its paks: Tropical Treetops (GingerJay91; Update v8.20, 27 March 2019; 8.20 came out mid-season, so it is up from the replay's first day) and Mysterious Mansion (FurryNenja, 2 April, which Epic quickly took down for Tropical Treetops again: back from 3 April to the season's end). Harmony Hotel is in 8.20's paks too, but no slab streams it, so it can't be shown. A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC); how long the Mansion stood isn't recorded." },
  // 8.30's Block (events/block.js): Llama Sphinx, then Cordial Courtyard on 8.40's day (both in 8.30's paks); 8.40's is 8.30's.
  { id: "block830", kind: "dated", dated: "block830", seasons: [8], name: "The Block's community builds (8.30, 8.40)", builds: "8.30 – 8.40", ranges: [[5793395, 6005771]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Llama Sphinx goes up", endLabel: "Cordial Courtyard goes up",
    about: "8.30's two community-built islands on the Block, each a level in its paks: Llama Sphinx (Prudiz; Update v8.30, 10 April 2019; 8.30 came out mid-season, so it is up from the replay's first day) and Cordial Courtyard (GonzoTheWizard, 17 April, Update v8.40's day, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  // 9.00's Block (events/block.js): Modern Mansion, then Custom Car Carpet on 9.01's day (both in 9.00's paks); 9.01's is 9.00's.
  { id: "block900", kind: "dated", dated: "block900", seasons: [9], name: "The Block's community builds (9.00, 9.01)", builds: "9.00 – 9.01", ranges: [[6337466, 6428087]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Modern Mansion goes up", endLabel: "Custom Car Carpet goes up",
    about: "9.00's two community-built islands on the Block, each a level in its paks: Maka's Modern Mansion (MakaMakes_YT; Update v9.00, 9 May 2019, Season 9's first day) and Custom Car Carpet (Rallred84, 15 May, Update v9.01's day, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  // 9.10's Block (events/block.js): Swash-buckling Seas, then Salty Scorpion (both in CL-6639283's paks).
  { id: "block910", kind: "dated", dated: "block910", seasons: [9], name: "The Block's community builds (9.10)", builds: "9.10", ranges: [[6573057, 6639283]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Swash-buckling Seas goes up", endLabel: "Salty Scorpion goes up",
    about: "9.10's two community-built islands on the Block, each a level in its paks: Swash-buckling Seas (TheBoneRattler; Update v9.10, 22 May 2019; 9.10 came out mid-season, so it is up from the replay's first day) and Salty Scorpion (Josh822382, 28 May, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC); Update v9.10's own build (CL-6573057) has no paks here and plays Content Update v9.10's." },
  // 9.20's Block (events/block.js): Firebase Omega, then Mythical Mayhem (both in 9.20's paks); 9.21's is 9.20's.
  { id: "block920", kind: "dated", dated: "block920", seasons: [9], name: "The Block's community builds (9.20, 9.21)", builds: "9.20 – 9.21", ranges: [[6822798, 6922310]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Firebase Omega goes up", endLabel: "Mythical Mayhem goes up",
    about: "9.20's two community-built islands on the Block, each a level in its paks: Firebase Omega (DrDoofenschmerz; Update v9.20, 6 June 2019; 9.20 came out mid-season, so it is up from the replay's first day) and Mythical Mayhem (TeamFusion, 12 June, Update v9.21's day, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  { id: "block930", kind: "dated", dated: "block930", seasons: [9], name: "The Block's community builds (9.30)", builds: "9.30", ranges: [[7095426, 7095426]], always: true,
    key: "slab1", endStep: "slab4", startLabel: "Looming Llama goes up", endLabel: "Omega Pyramid goes up",
    about: "Looming Llama returned on 18 June 2019 and appears from the start of the season replay. Harmony Hotel follows on 25 June, Tricky Tracks on 2 July and Omega Pyramid on 9 July. Each match keeps the level selected when it starts. 🟡 Changes use 00:00 UTC on the recorded dates." },
  // 9.30's map (events/season9map.js): Pressure Plant's construction site and mech stages, and Mega Mall's portals.
  { id: "map930", kind: "dated", dated: "map930", seasons: [9], name: "Pressure Plant's mech and Mega Mall's portals", builds: "9.30", ranges: [[7095426, 7095426]], always: true,
    key: "site", endStep: "stage8", startLabel: "The construction site opens", endLabel: "The mech's last stage",
    about: "9.30's map changes the calendar picks in Athena_POI_Foundations: Pressure Plant's construction site over the crater with its elevator (TOB01 and TOB0, Content Update v9.30's 25 June 2019), the mech built a stage at a time (TOB2 on 2 July, TOB3 on 4 July, then every two days to TOB8, its left forearm, on 14 July), and Mega Mall's Upside Down portals for Stranger Things 3 (STP, 3 to 17 July). A match keeps what it started with. 🟡 00:00 UTC on the recorded days.",
    flags: ["TOB01", "TOB0", "TOB2 to TOB8", "STP"] },
  // 9.40's Block (events/block.js): Cordial Courtyard, then Llama Sphinx (both in 9.40's paks); 9.41's is 9.40's.
  { id: "block940", kind: "dated", dated: "block940", seasons: [9], name: "The Block's community builds (9.40, 9.41)", builds: "9.40 – 9.41", ranges: [[7315705, 7609292]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Cordial Courtyard goes up", endLabel: "Llama Sphinx goes up",
    about: "9.40's two community-built islands on the Block, each a level in its paks: Cordial Courtyard (GonzoTheWizard; brought back with Update v9.40, 17 July 2019; 9.40 came out mid-season, so it is up from the replay's first day) and Llama Sphinx (Prudiz, 24 July, Update v9.41's day, on to the season's end). Each match keeps the level selected when it starts. 🟡 Changes use 00:00 UTC on the recorded dates." },
  // 8.50's Block (events/block.js): Tricky Tracks, then Alien Sanctuary on 8.51's day (both in 8.50's paks); 8.51's is 8.50's.
  { id: "block850", kind: "dated", dated: "block850", seasons: [8], name: "The Block's community builds (8.50, 8.51)", builds: "8.50 – 8.51", ranges: [[6058028, 6165369]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Tricky Tracks goes up", endLabel: "Alien Sanctuary goes up",
    about: "8.50's two community-built islands on the Block, each a level in its paks: Tricky Tracks (Callum5tewart; Update v8.50, 25 April 2019; 8.50 came out mid-season, so it is up from the replay's first day) and Alien Sanctuary (Pr0Spartaner, 2 May, Update v8.51's day, on to the season's end). A match keeps the one it started with, so a change shows from the next match. 🟡 The Fortnite Wiki's days, no hours (00:00 UTC)." },
  // 8.20's High Stakes Challenges (events/highstakes2019.js); 8.30's to 8.51's paks have them too.
  { id: "highStakes2019", kind: "dated", dated: "highStakes2019", seasons: [8], name: "High Stakes (Season 8)", builds: "8.20 – 8.51", ranges: [[5625478, 6165369]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Season 8's High Stakes Challenges, with the Getaway back (Schedule_LTM_Heist_V2: play and win the Getaway, use a Grappler; the Heist back bling and its styles), 14 to 19 March 2019 by the Fortnite Wiki. 8.20 came out on 27 March, after them, so on Season 8's replay they run before 8.20's day; the admin's times or the switch serve them whenever. 🟡 00:00 UTC, to the last day's end.",
    flags: ["EventFlag.LTM_HighStakes", "CalendarEvent_Season8_HighStakes"] },
  // 8.30's Buccaneer's Bounty Challenges (events/buccaneersbounty.js); 8.40's to 8.51's paks have them too.
  { id: "buccaneersBounty", kind: "dated", dated: "buccaneersBounty", seasons: [8], name: "Buccaneer's Bounty", builds: "8.30 – 8.51", ranges: [[5793395, 6165369]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v8.30's Buccaneer's Bounty Challenges (Schedule_PirateParty): visit pirate camps for the Plunder glider, then one more each day: Buried Treasure for the Pirate Parrot spray, top 10s in squads with a friend, and be the cannonball; all four give the Boobytrapped emote. 10 to 16 April 2019 by the Fortnite Wiki; the day's mode is the Battle Royale Game Modes list's. 🟡 00:00 UTC, to the last day's end.",
    flags: ["EventFlag.LTE_BootyBay", "CalendarEvent_Season8_BootyBay"] },
  // 8.40's Air Royale Challenges (events/airroyale.js); 8.50's and 8.51's paks have them too.
  { id: "airRoyale", kind: "dated", dated: "airRoyale", seasons: [8], name: "Air Royale Challenges", builds: "8.40 – 8.51", ranges: [[6005771, 6165369]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v8.40's Air Royale Challenges (Schedule_LTM_Goose): play Air Royale, deal damage to Stormwings with SMGs, pistols and assault rifles, collect sky chests, destroy Stormwings, outlast, place top 5; three at the start and three more on the third and fifth days, for the Callsign Skull, Falcon and Wolf wraps, and Callsign Hornet for all nine. 17 to 24 April 2019 by the Fortnite Wiki; the mode itself is events/ltms.js's Air Royale. 🟡 00:00 UTC, to the last day's end.",
    flags: ["EventFlag.LTM_Goose", "CalendarEvent_Season8_AirRoyale"] },
  // 8.50's Endgame Challenges (events/endgame.js); 8.51's paks have them too.
  { id: "endgame", kind: "dated", dated: "endgame", seasons: [8], name: "Endgame Challenges", builds: "8.50 – 8.51", ranges: [[6058028, 6165369]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v8.50's Endgame Challenges (Schedule_LTM_Ashton): deal damage hovering with Iron Man's Repulsors, collect Infinity Stones and play Endgame at the start, then three more on each of the third, fifth and seventh days (Stormbreaker throws, the Chitauri Jetpack, eliminations in different matches, Captain America's Shield, the Chitauri Laser Rifle and Energy Launcher, Hawkeye's grapple, wins as the Chitauri or Thanos and as the heroes); the banners, sprays, emoticons and the Assemble loading screen, and any 10 for the Avengers Quinjet glider. 25 April to 5 May 2019 by the Fortnite Wiki; the mode itself is events/ltms.js's Endgame. 🟡 00:00 UTC, to the last day's end.",
    flags: ["EventFlag.LTM_Ashton", "CalendarEvent_Season8_Ashton"] },
  // 8.51's Season 8 Overtime Challenges (events/extracredit.js) and the Unvaulting (events/unvaulting.js).
  { id: "extraCredit", kind: "dated", dated: "extraCredit", seasons: [8], name: "Season 8 Overtime Challenges", builds: "8.51", ranges: [[6165369, 6165369]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Season 8's Overtime Challenges (Season8_ExtraCredit_Schedule): collect coins in featured Creative islands and place top 10 in squads with a friend at the start, then two more on each of the third and fifth days (damage, top 15 in duos with a friend, outlast, top 25 in solo), and the Battle Pass's three two-stage ones (tiers 23, 71 and 87, then 2, 4 and 6 free ones) for Sidewinder's, Ember's and Master Key's new styles; any 6 for the Season 8 loading screen. 3 to 8 May 2019 by the Fortnite Wiki. 🟡 00:00 UTC, to the last day's end.",
    flags: ["EventFlag.LTE_S8_ExtraCredit", "CalendarEvent_Season8_ExtraCredit"] },
  { id: "unvaulting", kind: "dated", dated: "unvaulting", seasons: [8], name: "The Unvaulting (live event)", builds: "8.51", ranges: [[6165369, 6165369]],
    key: "event", startLabel: "The Vault opens",
    about: "Season 8's live event, 4 May 2019 at 2 PM ET (18:00 UTC): the fifth rune's hologram (30 April) and the rune over the volcano (1 May), the 24-hour countdown over the Vault, the sky above it streamed in for the event's half hour, the event (the Vault opens, every player votes by pickaxing a crystal, the volcano erupts) and the island after it (the ash sky; Retail Row, Polar Peak and Tilted Towers hit) to the season's end. Every Battle Royale match running then plays it, not Creative or Playground; the Unvaulting playlist is events/ltms.js's. The vote's winner and its loot are the game server's, not the calendar's (Epic's chose the Drum Gun). Start now or a time on the event's step plays it then, the steps before it at Epic's spacing: a time a few minutes ahead lets running matches show the countdown's end. Off leaves the island as it was before. 🟡 The rune days' hours (00:00 UTC), the sky level's half hour and the event's 10 minutes aren't recorded.",
    flags: ["GWW5", "GW5", "GWS1", "GWLevel", "GWS0", "PGW"] },
  { id: "unvaultedItem", kind: "choice", choice: "unvaultedItem", seasons: [8], name: "The Unvaulting's unvaulted item", builds: "8.51", ranges: [[6165369, 6165369]],
    about: "What the island has unvaulted after the Unvaulting, in every 8.51 match from the event's end on: its loot weight goes on the match's chests, floor loot and supply drops (Planes: every Stormwing spawner spawns its plane). By default the first 8.51 game server whose vote ends reports its winner and every later match takes it; until one has, Epic's own result, the Drum Gun. Pick an item to set it yourself. During the event each match still plays its own vote." },
  // 8.00's to 8.51's Save the World Spring 2019 (events/spring2019.js, Core-Backend #408).
  { id: "spring2019", kind: "choice", choice: "spring2019", seasons: [8], name: "Love Storm and Yarrr! (Save the World)", builds: "8.00 – 8.51", ranges: [[5203069, 6165369]],
    about: "Save the World's spring event of 2019 on the quest map's event pages. Love Storm (Update v8.00, 28 February 2019): the LoveQuest_2019 line with its trebuchet landmark, on 8.00 to 8.51. Yarrr! (Update v8.20, 27 March 2019): the PirateQuest_2019 line with the Pirate Cove and Walk the Plank landmarks, Corsair, Jack's Revenge and Blakebeard the Blackhearted, on 8.20 to 8.51; 8.40 adds Bunny Brawler Luna and Dashing Hare Ken to the Event Store (17 April), 8.50 Cottontail Eagle Eye and Miss Bunny Penny (25 April). The quests pay Spring Tickets and Gold; each landmark mission is on a tile in every campaign theater that only a player holding its quest sees. Epic's dates follow Season 8's replay, so Yarrr! is on from its 27 March to the season's end. 🟡 No hours (00:00 UTC) and no recorded end (both run to the season's end).",
    flags: ["EventFlag.Spring2019", "EventFlag.Spring2019.Phase1", "EventFlag.Spring2019.Phase2 (8.20 – 8.51)"] },
  { id: "season8Lobby", kind: "build", seasons: [8], name: "Season 8 lobby", builds: "8.00 – 8.51", ranges: [[5203069, 6165369]],
    about: "Battle Royale's Season 8 lobby: EventFlag.LobbySeason8 turns on the lobby background takeover (Items/Events/Shared/LobbyBG_Season8), which puts the frontend's lobby in Maps/UI/Frontend_Lobby_Season8_B; without the flag the lobby has no background at all. 8.00 to 8.51 carry no other Battle Royale lobby flag.",
    flags: ["EventFlag.LobbySeason8"] },
  // 9.00's (events/events.js): Season 9's lobby, which is also the Fortbytes' event (events/fortbytes.js).
  { id: "season9Lobby", kind: "build", seasons: [9], name: "Season 9 lobby and Fortbytes", builds: "9.00 – 9.41", ranges: [[6337466, 7609292]],
    about: "Battle Royale's Season 9 lobby: EventFlag.LobbySeason9 turns on the lobby background takeover (Items/Events/Shared/LobbyBG_Season9). It is also the event of the Battle Pass's Fortbytes (Season9_Fortbyte_Schedule): each Fortbyte unlocks its set number of days after the flag's start, Season 9's first day on its replay.",
    flags: ["EventFlag.LobbySeason9"] },
  // 9.00's to 9.41's Fortbytes (events/fortbytes.js, Core-Backend #456): Epic's days, or every day come at once.
  { id: "fortbytes", kind: "choice", choice: "fortbytes", seasons: [9], name: "Fortbytes", builds: "9.00 – 9.41", ranges: [[6337466, 7609292]],
    about: "The Battle Pass's 100 Fortbyte challenges (Season9_Fortbyte_Schedule). Epic's days: 18 on Season 9's first day and the rest each on its own day of Season 9's replay (42 of them only from day 100, past the season's end, as 9.00's paks have them). All unlocked: every Fortbyte challenge is given at the player's next login, with the same rewards, Fortbyte count and Neo Tubes contrail for all 100. Needs the Battle Pass and the Season 9 lobby's flag (the Automatic event mode); the tier Fortbytes still need their tier. Challenges already given stay when switched back.",
    flags: ["EventFlag.LobbySeason9"] },
  // 9.01's Wick's Bounty Challenges (events/wicksbounty.js).
  { id: "wicksBounty", kind: "dated", dated: "wicksBounty", seasons: [9], name: "Wick's Bounty Challenges", builds: "9.01 – 9.41", ranges: [[6428087, 7609292]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v9.01's Wick's Bounty Challenges (Schedule_LTM_Wax), all six from the start: win a match of Wick's Bounty for the One Shot umbrella, play 5 matches for the Boogeyman wrap, collect 120 gold tokens, 20 in a single match, and deal 500 damage with shotguns and with assault rifles (500 XP each); any 5 for the Gold Token back bling. From 16 May 2019, the mode's first day, by the Fortnite Wiki; the mode itself is events/ltms.js's Wick's Bounty. 🟡 The wiki's end (19 May) is before Epic's 20 May post still promoting them: to the end of 21 May, 00:00 UTC.",
    flags: ["EventFlag.LTM_Wax", "CalendarEvent_Season9_Wax"] },
  // 9.10's Downtown Drop Challenges (events/downtowndrop.js).
  { id: "downtownDrop", kind: "dated", dated: "downtownDrop", seasons: [9], name: "Downtown Drop Challenges", builds: "9.10 – 9.41", ranges: [[6573057, 7609292]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v9.10's Downtown Drop Challenges (BundleSchedule_Event_VigilanteBoard, Fortnite x Jordan): 13 challenges in the Downtown Drop LTM's island, two from the start and the rest a day at a time; any 1 for the Back Board back bling, each for a spray or a Back Board style, all 13 for its Sweaty style. From 22 May to 4 June 2019 by the Fortnite Wiki. Core doesn't serve the LTM (its island was the creators' published island, not in the paks), so the challenges show but can't be done. 🟡 00:00 UTC.",
    flags: ["EventFlag.LTM_Vigilante", "CalendarEvent_Season9_Vigilante"] },
  // 9.21's Horde Rush Challenges (events/horderush.js).
  { id: "hordeRush", kind: "dated", dated: "hordeRush", seasons: [9], name: "Horde Rush Challenges", builds: "9.21 – 9.41", ranges: [[6922310, 7609292]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v9.21's Horde Rush Challenges (Schedule_LTM_Mash), all from the start: eliminate members of the Horde with headshots (the Never Surrender loading screen), Poison Fiends or Explosive Brutes from 5 m away, collect score multipliers, damage Spawn Obelisks, Gold Brutes, win without being eliminated and four team-score stages (500 XP each, the stages 100 to 500); all 7 for the Fiend wrap. From 13 to 19 June 2019 by the Fortnite Wiki, the mode's days; the mode itself is events/ltms.js's Horde Rush. 🟡 00:00 UTC, to the end of 19 June.",
    flags: ["EventFlag.LTM_Mash", "CalendarEvent_Season9_Mash"] },
  // 9.30's 14 Days of Summer (events/fourteendayssummer.js).
  { id: "fourteenDaysSummer", kind: "dated", dated: "fourteenDaysSummer", seasons: [9], name: "14 Days of Summer", builds: "9.30 – 9.41", ranges: [[7095426, 7609292]],
    key: "challenges", endOfKey: true, startLabel: "Event starts", endLabel: "Event ends",
    about: "Content Update v9.30's 14 Days of Summer: Battle Royale's 14 Days of Summer Challenges (Schedule_14DaysOfSummer), one from the start and one more each day, all 14 for the Banana Smoothie back bling; a weapon unvaulted for a day each day (EventFlag.Unvaulting.Day1 to Day14: the Light Machine Gun, Quad Launcher, Burst Assault Rifle, Crossbow, Heavy Shotgun, Scoped Revolver, Compact SMG, Thermal Scoped AR, Six Shooter, Bottle Rockets, Double Barrel Shotgun, Tactical SMG, Bolt-Action Sniper and Suppressed AR), each day's flag also putting the huge rubber ducky at that day's spot on the river, and from the fifteenth day its last spot (14DoSFinalDuckSpot); Save the World's summer quests, one a day for Summer Tickets (the tenth, Light Fireworks, for Stars and Stripes Jonesy), all 14 for the Boom Bow. Its modes are in the Matchmaking tab. From 25 June 2019, 13:00 UTC (the notes' 9 AM Eastern) to the end of 15 July by the Fortnite Wiki.",
    flags: ["EventFlag.LTM_14DaysOfSummer", "CalendarEvent_Season9_14DaysOfSummer", "EventFlag.Unvaulting.Day1 to Day14", "14DoSFinalDuckSpot"] },
  // 9.40's Jetpack (events/jetpack940.js).
  { id: "jetpack940", kind: "dated", dated: "jetpack940", seasons: [9], name: "The Jetpack's return", builds: "9.40", ranges: [[7315705, 7315705]],
    key: "jetpack", endOfKey: true, startLabel: "Jetpacks in the loot", endLabel: "Jetpacks vaulted",
    about: "The Jetpack back in Battle Royale's loot (Balance/ItemsForEventMapping's EventFlag.Jetpack): the Fortnite Wiki's \"July 20th 2019: Temporarily unvaulted\" after The Final Showdown (its end, 2:05 PM ET), vaulted again with Update v9.41 on 23 July. 🟡 00:00 UTC on the 23rd.",
    flags: ["EventFlag.Jetpack"] },
  // 9.41's Season 9 Overtime Challenges (events/overtime941.js).
  { id: "overtime941", kind: "dated", dated: "overtime941", seasons: [9], name: "Season 9 Overtime Challenges", builds: "9.41", ranges: [[7609292, 7609292]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "Update v9.41's Overtime Challenges (Season9_OT_Schedule): the Battle Pass's three two-stage ones (tiers 23, 71 and 87, then 3, 6 and 9 free Overtime challenges) for Bunker Jonesy's, Stratus's and Masako's styles, assists with a friend, shotgun damage and a visit to Polar Peak, Loot Lake and Pressure Plant at the start, three more on each of the fourth and seventh days; the Ready to Fight, Quest for the Cup and Season 9 loading screens; all 12 for 15,000 XP. 23 to 31 July 2019 by the Fortnite Wiki. 🟡 00:00 UTC, to the season's end.",
    flags: ["EventFlag.LTE_S9_Overtime", "CalendarEvent_Season9_Overtime"] },
  // 9.41's 2nd Birthday (events/birthday941.js; its bus: events/battlebus.js).
  { id: "birthday941", kind: "dated", dated: "birthday941", seasons: [9], name: "Fortnite's 2nd Birthday", builds: "9.41", ranges: [[7609292, 7609292]],
    key: "birthday", endOfKey: true, startLabel: "Birthday starts", endLabel: "Birthday ends",
    about: "The 2nd Birthday: its four challenges (Schedule_Birthday2019_BR: play 10 matches, dance at 10 Birthday Cakes, outlast 500 opponents, gain 50 health or shield from cake; all four for the Birthday Slice pickaxe), the Birthday Cakes around the island and the birthday Battle Bus, from 25 July 2019 to the season's end (the Fortnite Wiki's 25 to 31 July). Whenever the birthday is on (its dates, Custom, Start now, or the Anniversary2019_BR switch) the birthday bus flies; otherwise 9.41 flies the World Cup Battle Bus. The 9.41 Battle Bus card picks another. 🟡 00:00 UTC.",
    flags: ["EventFlag.Anniversary2019_BR", "CalendarEvent_Anniversary2019_BR", "EventFlag.BirthdayBattleBus2nd"] },
  // 9.40's and 9.41's Final Showdown (events/finalshowdown.js).
  { id: "finalShowdown", kind: "dated", dated: "finalShowdown", seasons: [9], name: "The Final Showdown (live event)", builds: "9.40 – 9.41", ranges: [[7315705, 7609292]],
    key: "event", startLabel: "The fight starts",
    about: "Season 9's live event. It ran on 9.40, on 20 July 2019 at 18:00 UTC (2 PM ET): the sky platforms' countdown from Update v9.40, the lead-up (in its last 30 minutes the final circle over Pressure Plant and the evening sky, then everyone invincible, weapons and HUDs off), the fight's level streamed in, the fight (the Cattus mech against the Doggus monster, 5 minutes) and the island after it to the season's end. Every Battle Royale match running then plays it, not Creative or Playground. On Epic's dates 9.41 always shows the island after the fight (it came out on 23 July, after the event), whatever the steps below say. To watch the event on 9.40 or 9.41, press Start now (or set a time on the fight's step): it plays the steps before it at Epic's spacing, and a time a few minutes ahead lets running matches show the countdown's end. Off leaves the island as it was before. 🟡 The countdown's first day (00:00 UTC on 17 July) and the level's half hour aren't recorded.",
    flags: ["CDTime", "CVD1", "CVDL", "CVD0", "PCVD"] },
  // Save the World's mission alerts from 8.00 (events/events.js mutantStormSeason and miniBossSeason).
  { id: "missionAlertSeasons", kind: "build", seasons: [8, 9, 11, 12, 13, 14, 15, 16], name: "Mutant Storm and Mini-Boss alerts (Save the World)", builds: "8.00 – 16.00",
    ranges: [[5203069, 7609292], [9562734, 16218553]],
    about: "Save the World's timed mission alerts: in Seasons 8 and 13 the Mutant Storms are numerous and give the season's event tickets beside a few Mini-Bosses, in Seasons 9, 11, 12 and 14 to 16 the Mini-Bosses do beside a few storms. Mini-Boss alerts are the ones that pay V-Bucks. Season X's are Hit the Road's. Epic's notes and reports name Seasons 8, 9 and 12; 🟡 the other seasons and every ticket amount are Core's choice.",
    flags: ["EventFlag.ActiveStorms", "EventFlag.PassiveMiniBosses", "EventFlag.ActiveMiniBosses", "EventFlag.PassiveStorms"] },
  // 9.00's Save the World Wargames (events/wargames.js, PongooDev/CoreV2#655).
  { id: "wargames", kind: "build", seasons: [9], name: "Wargames (Save the World)", builds: "9.00 – 9.41", ranges: [[6337466, 7609292]],
    about: "Save the World's Wargames: the Storm Shield computer's simulations (Torn Apart, Hot Spots, Denied, Safety Zone, from 9.01 Mist Pods, from 9.10 Space Rocks, from Content Update v9.10's build Hexed, from 9.20 Invasion, from 9.21 Quantum Countdown, and from 9.30 Shortcut and Meltdown) and its nine challenges (the hotfix's bEnableIronCity), the quest map's Wargames callout, the Boot Camp, simulation and challenge quests and their repeatables, and a Daily Challenge quest a day in each zone whose first Storm Shield Defense is done, up to 4. Its rewards are Event Tickets, Gold, the simulations' banners and each zone's Wargames Rewards pack.",
    flags: ["EventFlag.Outpost"] },
  { id: "wargames2020", kind: "build", seasons: [12], name: "Wargames return (Save the World)", builds: "12.00 – 12.30", ranges: [[11556442, 12624643]],
    about: "Major Oswald's drills of February and March 2020: 9.00's Wargames again, with two more simulations a week on Season 12's replay: Mist Pods and Space Rocks from 27 February, Hexed and Invasion from 5 March, Quantum Countdown and Shortcut from 12 March, Meltdown and Double Trouble from 19 March, each with its quests and Daily Challenges. The quests pay the season's event tickets, and start over once for an account that played Season 9's. On 12.30 until the Dungeons, 4 April. 🟡 The first week's four are Core's choice.",
    flags: ["EventFlag.Outpost"] },
  { id: "wargames2021", kind: "build", seasons: [15, 16], name: "Wargames, spring 2021 (Save the World)", builds: "15.30 – 16.00", ranges: [[15341163, 15685441]],
    about: "Major Oswald's drills with the Mild Meadows Ventures: 9.00's Wargames again, with a simulation more a week on the season's replay: Mist Pods from 1 February 2021, Space Rocks from the 8th, Hexed from the 15th, Invasion from the 22nd, Quantum Countdown from the 28th, Shortcut from 7 March, Meltdown from the 14th and Double Trouble from the 21st, each with its quests and Daily Challenges. The quests start over once for an account that played an earlier run.",
    flags: ["EventFlag.Outpost"] },
  { id: "cramSession2020", kind: "build", seasons: [12], name: "Cram Session returns (Save the World)", builds: "12.21 – 12.30", ranges: [[12353830, 12624643]],
    about: "Epic's mini-event of 17 March to 3 April 2020: Mini-Boss alerts with two XP, evolution or perk rewards and event tickets, and the four quest lines of ten stages. The lines start over once for an account that played 2018's. On 12.30 until 4 April on Season 12's replay.",
    flags: ["EventFlag.ActiveMiniBosses"] },
  { id: "cramSessionAutumn2020", kind: "build", seasons: [14, 15], name: "Cram Session, autumn 2020 (Save the World)", builds: "14.30 – 15.50", ranges: [[14456520, 15526472]],
    about: "Epic's mini-event of 30 October to 20 November 2020, on those days of Season 14's replay: Mini-Boss alerts with two XP, evolution or perk rewards and event tickets, and the four quest lines of ten stages, which start over once for an account that played an earlier one.",
    flags: ["EventFlag.ActiveMiniBosses"] },
  { id: "cramSession2021", kind: "build", seasons: [15, 16], name: "Cram Session, spring 2021 (Save the World)", builds: "15.50 – 16.00", ranges: [[15526472, 15685441]],
    about: "Epic's mini-event of 13 March to 3 April 2021, on 15.50 from that day of Season 15's replay and on 16.00 all the time: Mini-Boss alerts with two XP, evolution or perk rewards and event tickets, and the four quest lines of ten stages, which start over once for an account that played an earlier one.",
    flags: ["EventFlag.ActiveMiniBosses"] },
  // 9.00's Save the World Tales of Beyond (events/talesofbeyond.js, Core-Backend #435).
  { id: "talesOfBeyond", kind: "build", seasons: [9], name: "Tales of Beyond (Save the World)", builds: "9.00 – 9.41", ranges: [[6337466, 7609292]],
    about: "Save the World's Season 9 quest line on the quest map's Tales of Beyond pages: Lok has gone missing. 15 quests from Lok Out, each opening the next, paying Summer Tickets and Gold, with the Paleo Luna hero on the ninth. Summer Tickets buy the Military Llama (500) in the Loot tab while this or Wargames is on; from 9.01 the Event Store sells Prehistoric Izza (2,800 Gold) while this is on, from 9.10 Rex Jonesy and on Content Update v9.10's build Fossil Southie (2,800 each). Wargames has its own callout beside it. 9.00's quest map has no Spring 2019 pages, so Love Storm and Yarrr! (the pirate line) end with 8.51. On 9.20 the Sci-Fi Llama (500 Summer Tickets) takes the Military Llama's place, the Event Store adds the Tar Pit trap (600 Gold) and the Weekly Store has Archeolo-Jess from 6 to 13 June; 9.20's paks no longer name EventFlag.Season9. On 9.21 the Weekly Store has the Plasmatron 9000 from 13 to 20 June. 🟡 Epic's days aren't recorded: on for all of 9.00 to 9.21.",
    flags: ["EventFlag.Season9", "EventFlag.Season9.Phase1"] },
  // 9.20's Save the World Beyond the Stellar Horizon (events/talesofbeyond.js).
  { id: "stellarHorizon", kind: "build", seasons: [9], name: "Beyond the Stellar Horizon (Save the World)", builds: "9.20 – 9.41", ranges: [[6822798, 7609292]],
    about: "Update v9.20's Save the World quest line on the quest map's Beyond the Stellar Horizon pages: the VSS Gallant takes flight once more. 15 quests from S9_Fetch_Quest_B1, each opening the next, paying Summer Tickets and Gold, with the Mythic outlander Azalea Clark on the fourteenth. Summer Tickets buy the Sci-Fi Llama (500) in the Loot tab while this, Tales of Beyond or Wargames is on. Tales of Beyond runs beside it. 🟡 Epic's days aren't recorded: on for all of 9.20 and 9.21.",
    flags: ["EventFlag.Season9.Phase2"] },
  // The Battle Bus per build (events/battlebus.js, Core-Backend #458): Epic's dates or one of the buses the build's paks hold.
  { id: "battleBus2", kind: "choice", choice: "battleBus", group: "winter2017", seasons: [2], name: "Battle Bus", builds: "1.11 – 2.1", ranges: [[3807424, 3825894]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the holiday Battle Bus all through Winterfest 2017 (Survive the Holidays). Restart the game server after a change.",
    flags: ["EventFlag.WinterBattleBus"] },
  { id: "battleBus5", kind: "choice", choice: "battleBus", group: "birthday2018", seasons: [5, 6], name: "Battle Bus", builds: "5.10 – 6.00", ranges: [[4225813, 4402180]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the birthday Battle Bus on 5.10 (Fortnite's 1st Birthday), the standard bus on 5.21 to 6.00, whose paks still hold the birthday one (or the BirthdayBattleBus switch). Restart the game server after a change.",
    flags: ["EventFlag.BirthdayBattleBus"] },
  { id: "battleBus6", kind: "choice", choice: "battleBus", group: "season6", seasons: [6], name: "Battle Bus", builds: "6.20 – 6.31", ranges: [[4497486, 4573279]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the Halloween Battle Bus on 6.20 and 6.21 (Fortnitemares 2018), the standard bus on 6.22 to 6.31 (or the HalloweenBattleBus switch). Restart the game server after a change.",
    flags: ["EventFlag.HalloweenBattleBus"] },
  { id: "battleBus700", kind: "choice", choice: "battleBus", group: "build700", seasons: [7], name: "Battle Bus", builds: "7.00", ranges: [[4629139, 4629139]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the standard bus (or the HalloweenBattleBus and WinterBattleBus switches); 7.00's paks hold the Halloween and the holiday buses. Restart the game server after a change.",
    flags: ["EventFlag.HalloweenBattleBus", "EventFlag.WinterBattleBus"] },
  { id: "battleBus710", kind: "choice", choice: "battleBus", group: "build710", seasons: [7], name: "Battle Bus", builds: "7.10", ranges: [[4667333, 4667333]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the holiday Battle Bus with the holiday decor (its card's dates), the standard bus otherwise. The holiday bus's flag (TopSecret) also turns on the holiday supply drops, so they come and go with it. Restart the game server after a change.",
    flags: ["EventFlag.HalloweenBattleBus", "TopSecret"] },
  { id: "battleBus7", kind: "choice", choice: "battleBus", group: "season7", seasons: [7], name: "Battle Bus", builds: "7.20 – 7.40", ranges: [[4727874, 5046157]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the standard bus (or the HalloweenBattleBus switch); these builds' paks still hold the Halloween bus. Restart the game server after a change.",
    flags: ["EventFlag.HalloweenBattleBus"] },
  { id: "battleBus941", kind: "choice", choice: "battleBus", group: "build941", seasons: [9], name: "Battle Bus", builds: "9.41", ranges: [[7609292, 7609292]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the 2nd Birthday Battle Bus while the 2nd Birthday is on (its card or the Anniversary2019_BR switch), the World Cup Battle Bus otherwise (Update v9.41's). Restart the game server after a change.",
    flags: ["EventFlag.WorldCupBattleBus", "EventFlag.BirthdayBattleBus2nd"] },
  { id: "battleBus1420", kind: "choice", choice: "battleBus", group: "build1420", seasons: [14], name: "Battle Bus", builds: "14.20", ranges: [[14354056, 14354056]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the 3rd Birthday Battle Bus while the 3rd Birthday is on (its card), the bus Tony Stark improved from 10 October 2020 (its card), the standard bus otherwise. The Halloween Battle Bus is in the build too, but no date serves it: it flies only when chosen here. Restart the game server after a change.",
    flags: ["EventFlag.BusUpgrade1", "EventFlag.BirthdayBattleBus3rd", "EventFlag.HalloweenBattleBus"] },
  { id: "battleBus1430", kind: "choice", choice: "battleBus", group: "build1430", seasons: [14], name: "Battle Bus", builds: "14.30 – 14.40", ranges: [[14456520, 14550713]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the bus Tony Stark improved, which 14.30 and 14.40 have for good. The Halloween Battle Bus is in the build too, but no date serves it: it flies only when chosen here. Restart the game server after a change.",
    flags: ["EventFlag.BusUpgrade1", "EventFlag.BirthdayBattleBus3rd", "EventFlag.HalloweenBattleBus"] },
  { id: "battleBus1450", kind: "choice", choice: "battleBus", group: "build1450", seasons: [14], name: "Battle Bus", builds: "14.50", ranges: [[14643651, 14643651]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the bus Tony Stark improved, which 14.30 and later have for good. Its second stage is in the build too, but Epic's day for it isn't known. The Halloween Battle Bus is in the build too, but no date serves it: it flies only when chosen here. Restart the game server after a change.",
    flags: ["EventFlag.BusUpgrade1", "EventFlag.BusUpgrade2", "EventFlag.BirthdayBattleBus3rd", "EventFlag.HalloweenBattleBus"] },
  { id: "battleBus1460", kind: "choice", choice: "battleBus", group: "build1460", seasons: [14], name: "Battle Bus", builds: "14.60", ranges: [[14786821, 14786821]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the bus Tony Stark improved, and its third stage from its day (its own card). The third stage also changes the bus on the Helicarrier's helipad. The second stage and the Halloween Battle Bus are in the build too, but no date serves them: they fly only when chosen here. Restart the game server after a change.",
    flags: ["EventFlag.BusUpgrade1", "EventFlag.BusUpgrade2", "EventFlag.BusUpgrade3", "BBMS3", "EventFlag.BirthdayBattleBus3rd", "EventFlag.HalloweenBattleBus"] },
  // 15.00's Mandalorian (events/mandalorian.js).
  { id: "mandalorian", kind: "choice", choice: "mandalorian", seasons: [15], name: "The Mandalorian (Battle Royale)", builds: "15.00 – 15.50", ranges: [[14835335, 15526472]],
    about: "The Mandalorian on the island, on by default: he walks around his ship, the Razor Crest, and drops the Amban Sniper Rifle and his Jetpack when he is eliminated. 15.00's map also has four later camps for him, with his campfire; he is only ever at one place, and the camps he left stay behind burnt out. Off takes him off the island. Restart the game server after a change.",
    flags: ["NewFire1", "NewFire2", "NewFire3", "NewFire4", "NewFire5", "OldFire1", "OldFire2", "OldFire3", "OldFire4"] },
  { id: "battleBus1500", kind: "choice", choice: "battleBus", group: "build1500", seasons: [15, 16], name: "Battle Bus", builds: "15.00 – 16.40", ranges: [[14835335, 16218553]],
    about: "The Battle Bus Battle Royale matches fly. Epic's dates: the standard one. Season 4's three stages by Tony Stark, the 3rd Birthday's and the Halloween Battle Bus are in the build too, but no date serves them: they fly only when chosen here. Restart the game server after a change.",
    flags: ["EventFlag.BusUpgrade1", "EventFlag.BusUpgrade2", "EventFlag.BusUpgrade3", "EventFlag.BirthdayBattleBus3rd", "EventFlag.HalloweenBattleBus"] },
  // 10.00's Season X lobby (events/events.js).
  { id: "seasonXLobby", kind: "build", seasons: [10], name: "Season X lobby", builds: "10.00 – 10.40", ranges: [[7658179, 9380822]],
    about: "Battle Royale's Season X lobby: EventFlag.LobbySeason10 turns on the lobby background takeover (Items/Events/Shared/LobbyBG_Season10).",
    flags: ["EventFlag.LobbySeason10"] },
  // 10.00's Save the World Hit the Road (events/hittheroad.js, PongooDev/CoreV2#773).
  { id: "hitTheRoad", kind: "build", seasons: [10], name: "Hit the Road (Save the World)", builds: "10.00 – 10.40", ranges: [[7658179, 9380822]],
    about: "Save the World's Season X event: the Hit the Road theater on the world map, a zone for each difficulty from 15 to 140 power, open to every player (power levels, not Storm Shield Defenses), each with its Hit the Road mission every day: escort the hover-truck to the radio station through four random objectives, starting without your gear. Its rewards are the zone's Hit the Road Rewards pack and Hit the Road Tickets for each objective won. The quest map's Hit the Road callout and the event's quests: the daily Hit the Road, Ultimate Guide, Eliminate Mist Monsters, Loot Chests, the two flawless runs (banners) and the repeatable Epic Mixtape (cassette tapes), and each week's escort quest (Quinn in week 1, Crackshot in week 2, on 10.10 Penny and Cloaked Star in weeks 3 and 4, on 10.20 Quinn's and Crackshot's second runs in weeks 5 and 6, on 10.30 Penny's and Cloaked Star's in weeks 7 and 8, on 10.40 Quinn's last and Beatbot's (the Hit the Road loading screen) in weeks 9 and 10); from 10.20 also Strange Lands (a choice of two Mythic heroes; 10.30's \"Limited Edition\", three runs) and Well-Traveled (2,500 m in the truck: the Sound Wall trap). The week's escort is the mission's own: Quinn, Crackshot, Penny, Cloaked Star, then their second runs, Quinn's last and Beatbot, a week each from 1 August 2019 on Season X's replay. Hit the Road Tickets buy the Legendary Troll Stash Llama (1,000) and from 10.20 the Rad Llama (500: the Totally Rad heroes and Boombox weapons) in the Loot tab, and Mutant Storm alerts (more of them, with fewer Mini-Boss alerts) pay them too. The Event Store sells The Cloaked Star (3,200 Gold), from 10.10 Thunder Thora (2,800) from 10.20 Carbide (3,200) and on 10.30 Field Agent Rio (3,200); the Weekly Store has the Typewriter from 8 to 15 August (from CL-7704164), from 10.10 the V6 Launcher from 22 to 29 August from 10.20 the Hot Mix Pistol from 5 to 12 September, from 10.31 the Deciblaster from 19 to 26 September and on 10.40 the Staccato Shotto from 26 September to 3 October. 🟡 The theater's layout, the rewards' amounts, the prices and the weeks' 00:00 UTC Thursdays are Core's.",
    flags: ["EventFlag.Mayday", "EventFlag.Mayday.Quests.Phase1", "EventFlag.ActiveStorms", "EventFlag.PassiveMiniBosses"] },
  // 13.20's Save the World: Hit the Road of 2020 (events/hittheroad.js) and Yarrr's Return (events/yarrrsreturn.js).
  { id: "hitTheRoad2020", kind: "build", seasons: [13, 14], name: "Hit the Road returns (Save the World)", builds: "13.20 – 14.00", ranges: [[13777676, 14211474]],
    about: "Hit the Road's return in the summer of 2020, with weekly modifiers: the Hit the Road theater on the world map, its quests and each week's escort, from 3 July 2020, 8 PM ET, of Chapter 2 Season 3's replay, a week each (Quinn, Crackshot, Penny, Cloaked Star, then their second runs). Each week's modifiers are the mission's own, two or more stacked from the fifth week. It pays Hit the Road Tickets, which buy the Rad Llama (500). The quest line starts over once for an account that played 2019's. 🟡 The theater's layout, the objectives' tickets and the Rad Llama's first day are Core's; the last two weeks fall on 14.00's days, whose replay starts in the eighth.",
    flags: ["EventFlag.Mayday (from 4 July 2020, 00:00 UTC)", "EventFlag.Mayday.Quests.Phase1"] },
  // 14.20's (events/doortodarkness.js doorToDarkness2020).
  { id: "doorToDarkness2020", kind: "build", seasons: [14], name: "The Door to Darkness (Save the World, 14.20 – 14.50)", builds: "14.20 – 14.50", ranges: [[14354056, 14643651]],
    about: "The Haunted Hotel quest line of 2019 again, on the quest map's The Door to Darkness pages: eight quests from Night 1 to The Door To Darkness, paying Candy, Gold and at the end the Legendary Outlander Willow. Its three missions are in the lowest zone of the Hexsylvania Venture, so it opens with the Ventures (Stonewood's third Storm Shield Defense). Whoever finished it on 11.01 to 11.21 keeps it finished. Off, unfinished quests go and the missions close.",
    flags: ["EventFlag.Season11.Fortnitemares.Quests.Phase1"] },
  { id: "yarrrsReturn", kind: "build", seasons: [13, 14, 15, 16], name: "Yarrr's Return (Save the World)", builds: "13.20 – 16.40", ranges: [[13777676, 16218553]],
    about: "Update v13.20's Save the World questline: Blakebeard's ghost haunts Homebase. Eleven quests on the quest map's Yarrr's Return pages, from a landmark mission on the tropical island, each opening the next, paying Hit the Road Tickets and Gold, with the Legendary hero Director Riggs on the tenth. 🟡 Epic's last day isn't recorded: on from 13.20 on; the landmark's place on the map is Core's.",
    flags: ["EventFlag.YarrrTwo"] },
  // 13.30's to 14.00's Save the World Ventures (events/ventures.js).
  { id: "ventures", kind: "build", seasons: [13, 14], name: "Ventures: Blasted Badlands (Save the World)", builds: "13.30 – 14.00", ranges: [[13884634, 14211474]],
    about: "Ventures' first season: the Blasted Badlands theater, open from Stonewood's third Storm Shield Defense, with zones from 3 to 140 power, the Rage Meter and a backpack of its own. Missions, alerts and the season's quests pay Venture XP; each of the 50 venture levels gives a reward and power in the zone. The Imposter! questline pays the Legendary hero Dennis. Epic opened it on 27 July 2020, 8 PM ET, to 3 September; here it is on for all of 13.30 to 14.00. 🟡 The zones' missions, the alerts and the XP a mission pays are Core's: Epic's service had them.",
    flags: ["EventFlag.Phoenix.RoadTrip"] },
  // 14.10's: the second season and the Fortnitemares quest line played in it (events/fortnitemares2020.js).
  { id: "venturesHexsylvania", kind: "build", seasons: [14], name: "Ventures: Hexsylvania (Save the World)", builds: "14.10 – 14.50", ranges: [[14312695, 14643651]],
    about: "Ventures' second season: the Hexsylvania theater on the haunted forest and hotel maps, with zones from 3 to 140 power, the Short Range modifier, Trap the Storm and Survive the Night. A new season starts at venture level 1 with an empty backpack and the starter weapons; the last season's level, power and backpack are kept and come back on its builds. Five season chains of twelve quests and 50 venture levels, with Superchargers from level 25. Epic opened it on 10 September 2020 and ended it with Fortnitemares; here it is on for all of 14.10. 🟡 The zones' missions, the alerts and the XP a mission pays are Core's.",
    flags: ["EventFlag.Phoenix.Fortnitemares"] },
  { id: "fortnitemares2020", kind: "build", seasons: [14], name: "Fortnitemares 2020 (Save the World)", builds: "14.10 – 14.50", ranges: [[14312695, 14643651]],
    about: "The Fortnitemares quest line's return, played in the Hexsylvania Venture from Stonewood's third Storm Shield Defense on: from Explore the Mist and the first Trap the Storm to Vlad Moonrise, who gives Sanguine Dusk, and two heroes to choose. It pays Candy (500 for a Fortnitemares Llama) and Gold. The line starts over once for an account that did an earlier year's. The Event Store sells Plague Doctor Igor (2,800 Gold). 🟡 Both parts are open at once.",
    flags: ["EventFlag.Fortnitemares", "EventFlag.FortnitemaresPhase1", "EventFlag.FortnitemaresPhase2"] },
  // 14.30's (events/fortnitemares2020.js clipsNightmare).
  { id: "clipsNightmare", kind: "build", seasons: [14], name: "Clip's Nightmare (Save the World)", builds: "14.30 – 14.50", ranges: [[14456520, 14643651]],
    about: "Clip, the gunsmith, is haunted by a figure from her past: nine quests in the Hexsylvania Venture on the quest map's Clip's Nightmare page, each opening the next, paying Candy and Gold and at the end the Legendary Outlander Clip. It opens with the Ventures (Stonewood's third Storm Shield Defense). Epic opened it on 16 October 2020, 8 PM ET; 🟡 here it is on for all of 14.30 and 14.40. Off, unfinished quests go.",
    flags: ["EventFlag.Phoenix.Fortnitemares.Clip"] },
  // 14.60's winter (events/ventures.js, events/hollyjollyransom.js, events/frostnite2019.js).
  { id: "venturesWinterfest", kind: "build", seasons: [14, 15], name: "Ventures: Winterfest (Save the World)", builds: "14.60 – 15.21", ranges: [[14786821, 15083856]],
    about: "Ventures' third season, Flannel Falls: a lakeside theater with zones from 3 to 140 power and the Super Heroic modifiers, one for each class (Soldiers' headshots, Constructors' building, Ninjas' abilities and eliminations, Outlanders' fragments), against husks that resist more. A new season starts at venture level 1 with an empty backpack and the starter weapons; the last season's level, power and backpack are kept and come back on its builds. Five season chains of twelve quests and 50 venture levels, which take less XP than the last season's. Epic opened it on 20 November 2020, 7 PM ET; 🟡 here it is on for all of 14.60, and Hexsylvania with the Fortnitemares quests is over. 🟡 The zones' map, missions, alerts and the XP a mission pays are Core's.",
    flags: ["EventFlag.Phoenix.Winterfest"] },
  // 15.20's (events/ventures.js redWillowsEve).
  { id: "redWillowsEve", kind: "build", seasons: [15], name: "Red Willow's Eve (Save the World)", builds: "15.20 – 15.21", ranges: [[15070882, 15083856]],
    about: "Help Ray with an antidote for the holidays: ten quests in the winter Venture on the quest map's Red Willow's Eve page, each opening the next, paying event tickets and Gold and at the end the Legendary Outlander Red Willow. It opens with the Ventures (Stonewood's third Storm Shield Defense). 🟡 It is on for all of 15.20 and 15.21; Epic's hour isn't recorded. Off, unfinished quests go.",
    flags: ["EventFlag.Phoenix.Winterfest.GhostOfChristmas"] },
  // 15.30's (events/ventures.js).
  { id: "venturesNewBeginnings", kind: "build", seasons: [15, 16], name: "Ventures: Mild Meadows (Save the World)", builds: "15.30 – 16.00", ranges: [[15341163, 15685441]],
    about: "Ventures' fourth season, Mild Meadows: green zones from 3 to 140 power with the Escalation modifier, more damage with every elimination of a streak, up to double. A new season starts at venture level 1 with an empty backpack and the starter weapons; the last season's level, power and backpack are kept and come back on its builds. Five season chains of twelve quests and 50 venture levels, as the winter's. It opens with Stonewood's third Storm Shield Defense. Epic ran it from 24 January to 3 April 2021, 7 PM ET. 🟡 The zones' map, missions, alerts and the XP a mission pays are Core's.",
    flags: ["EventFlag.Phoenix.NewBeginnings"] },
  // 16.10's (events/ventures.js).
  { id: "venturesAdventure", kind: "build", seasons: [16], name: "Ventures: Scurvy Shoals (Save the World)", builds: "16.10 – 16.40", ranges: [[15913292, 16218553]],
    about: "Ventures' fifth season, Scurvy Shoals: tropical islands from 3 to 140 power with the Super Husks modifiers (faster melee husks that slow players, more projectiles from the ranged ones, tougher Husky Husks and Smashers). A new season starts at venture level 1 with an empty backpack and the starter weapons; the last season's level, power and backpack are kept and come back on its builds. Five season chains of twelve quests and 50 venture levels. It opens with Stonewood's third Storm Shield Defense. Epic ran it from 3 April to 19 June 2021, 8 PM ET; 🟡 here it is on for all of 16.10 and 16.20.",
    flags: ["EventFlag.Phoenix.Adventure"] },
  { id: "pirates2021", kind: "build", seasons: [16], name: "Yarrr!, Blockbuster and the Dungeons (Save the World)", builds: "16.10 – 16.40", ranges: [[15913292, 16218553]],
    about: "The quest lines beside Scurvy Shoals: 2019's Yarrr! (the Pirate Cove and Walk the Plank landmarks, Blakebeard the Blackhearted), Blockbuster (Carbide and The Cloaked Star) and the Dungeons (Swamp Knight, Mermonster Ken). Yarrr! and Blockbuster start over once for an account that played an earlier run. 🟡 They pay Adventure Tickets, and the Pirate Llama costs 500 of them. Epic had them to 19 June 2021; 🟡 here they are on for all of 16.10 and 16.20.",
    flags: ["EventFlag.Spring2019.Phase2", "EventFlag.Starlight", "EventFlag.Blockbuster2018", "EventFlag.Blockbuster2018Phase1", "EventFlag.Blockbuster2018Phase2", "EventFlag.Blockbuster2018Phase3", "EventFlag.Blockbuster2018Phase4"] },
  // 16.20's (events/roboray.js).
  { id: "roboRay", kind: "build", seasons: [16], name: "Robo-Ray's quests (Save the World)", builds: "16.20 – 16.40", ranges: [[15987165, 16218553]],
    about: "Three quests with Robo-Ray: collect five movies, deactivate five surveillance cameras and eliminate 100 husks, for Re-Perks, evolution materials, People and Hero XP. Epic ran them from 16 April 2021, 8 PM ET; 🟡 here they are on for all of 16.20 to 16.40.",
    flags: ["RoboRay2021"] },
  // 15.50's (events/ventures.js valor).
  { id: "valor", kind: "build", seasons: [15], name: "Valor (Save the World)", builds: "15.50", ranges: [[15526472, 15526472]],
    about: "Major Oswald has lost his cool; help him rediscover his inner soldier: seven quests in the Mild Meadows Venture on the quest map's Valor page, each opening the next, paying event tickets and Gold and at the end the Legendary Soldier Major Oswald. It opens with the Ventures (Stonewood's third Storm Shield Defense). It was live from 27 February 2021, so it is on for all of 15.50. Off, unfinished quests go.",
    flags: ["EventFlag.Phoenix.NewBeginnings.SpringTraining"] },
  { id: "hollyJollyRansom2020", kind: "build", seasons: [14, 15], name: "Holly Jolly Ransom (Save the World)", builds: "14.60 – 15.50", ranges: [[14786821, 15526472]],
    about: "The questline of 2019 again: rescue Crackshot, from the Kidnapped landmark to the Protect the Presents missions, in Crackshot's Neighborhood on the world map. The quests pay Snowflake Tickets and at the end Crackshot himself; the tickets buy the Holiday Llama (a Toy weapon or Holiday hero). Whoever finished it on 11.30 to 11.50 keeps it finished. Epic opened it on 20 November 2020, 7 PM ET; 🟡 here it is on for all of 14.60. 🟡 The theater's layout and the llama's price are Core's.",
    flags: ["EventFlag.Season11.WinterFest.Quests.Phase1"] },
  { id: "frostnite2020", kind: "build", seasons: [14, 15], name: "Frostnite 2020 (Save the World)", builds: "14.60 – 15.50", ranges: [[14786821, 15526472]],
    about: "Frostnite again: survive the endless winter with the starting gear, 20 waves, in Frostnite's place on the world map, with its season, elite, repeatable and daily quests. They pay Snowflake Tickets and Gold, the Ice King, the Paper Shredder, a Sentry Gunner Krampus, a loading screen and music. Of the weekly challenges Epic's report names Frosty Turf alone, for the hero Tank, from 27 November 2020, 7 PM ET. 🟡 Here Frostnite and Frosty Turf are on for all of 14.60.",
    flags: ["EventFlag.Season11.Frostnite"] },
  // 10.20's Save the World The Long Road Home (events/longroadhome.js).
  { id: "longRoadHome", kind: "build", seasons: [10], name: "The Long Road Home (Save the World)", builds: "10.20 – 10.40", ranges: [[8456527, 9380822]],
    about: "Update v10.20's Save the World quest line on the quest map's The Long Road Home pages: \"Discover the possible future fates of Ray, Lars, Dennis, and even Ned\". 15 quests from S10_Landmark_Quest_A1 (the Meteor landmark, MissionInfo_DD_Landmark, a mission of its own on a row of the Hit the Road theater at each Hit the Road power level), each opening the next, paying Hit the Road Tickets and Gold, with a choice of a Boombox weapon on the seventh and the Mythic constructor Dennis Jr. on the fifteenth. 🟡 Epic's days aren't recorded: on for all of 10.20 to 10.40; the landmark's place on the map is Core's.",
    flags: ["EventFlag.Season10.Phase2"] },
  // 10.40's Save the World Timeless (events/longroadhome.js).
  { id: "timeless", kind: "build", seasons: [10], name: "Timeless (Save the World)", builds: "10.40", ranges: [[9380822, 9380822]],
    about: "Update v10.40's Save the World mini quest line on the quest map's Timeless page: \"Time is broken! Join Director Riggs in a race against... well not time, because we broke that.\" Three quests from You Broke Time (S10_Fetch_Quest_B1: find 4 Vindertech Holo-kiosks in any zone), each opening the next, paying Hit the Road Tickets and Gold. 🟡 Epic's days aren't recorded: on for all of 10.40.",
    flags: ["EventFlag.Season10.Phase3"] },
  // 10.00's Block (events/block.js): Tasty Tropics, then Dome Town on Content Update v10.00's day (both in 10.00's paks).
  { id: "block1000", kind: "dated", dated: "block1000", seasons: [10], name: "The Block's community builds (10.00)", builds: "10.00", ranges: [[7658179, 7704164]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Tasty Tropics goes up", endLabel: "Dome Town goes up",
    about: "10.00's two community-built islands on the Block, each a level in its paks: Tasty Tropics (W4term2lon; Update v10.00, 1 August 2019, Season X's first day) and Dome Town (Okyt, 6 August, Content Update v10.00's day, on to the season's end). Each match keeps the level selected when it starts. 🟡 Changes use 00:00 UTC on the wiki's days." },
  // 10.00's Urgent Missions (events/seasonx.js).
  { id: "urgentMissions1000", kind: "dated", dated: "urgentMissions1000", seasons: [10], name: "Urgent Missions", builds: "10.00", ranges: [[7658179, 7704164]],
    key: "mission1", endStep: "mission2", startLabel: "B.R.U.T.E. Squad starts", endLabel: "Shootout At Sundown starts",
    about: "Season X's two Urgent Missions, each a week: B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01, 2 to 8 August 2019) and Shootout At Sundown (Schedule_BR_S10_Daily_Week02, 8 to 15 August), a quest more each day, all seven for their loading screens.",
    flags: ["EventFlag.Season10_UrgentMission_1", "CalendarEvent_Season10_UrgentMission_1", "EventFlag.Season10_UrgentMission_2", "CalendarEvent_Season10_UrgentMission_2"] },
  // 10.00's map (events/seasonx.js): Dusty Depot's lab and Tilted Town.
  { id: "riftZones1000", kind: "dated", dated: "riftZones1000", seasons: [10], name: "Dusty Depot's lab and Tilted Town", builds: "10.00", ranges: [[7658179, 7704164]], always: true,
    key: "tiltedTown", endOfKey: true, startLabel: "Tilted Town appears", endLabel: "Tilted Town leaves",
    about: "Season X's map changes the calendar picks in Athena_POI_Foundations: Dusty Depot's grey warehouse becomes a lab in four stages (VLB_1 on 4 August 2019, VLB_2 on 6 August, VLB_3 on 8 August, VLB_4 on 14 August) and Neo Tilted becomes Tilted Town, the Wild West Rift Zone (RBWW, from Content Update v10.00's 6 August to 21 September). A match keeps what it started with. 🟡 00:00 UTC on the wiki's days." },
  // 10.10's Block (events/block.js): Rallred Valley, then Magmatic Metallurgy on Content Update v10.10's day.
  { id: "block1010", kind: "dated", dated: "block1010", seasons: [10], name: "The Block's community builds (10.10)", builds: "10.10", ranges: [[7955722, 7955722]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Rallred Valley goes up", endLabel: "Magmatic Metallurgy goes up",
    about: "10.10's two community-built islands on the Block, each a level in its paks: Rallred Valley (BobbyMcSwanson; Update v10.10, 14 August 2019, up from the replay's first day as 10.10 came mid-season) and Magmatic Metallurgy (Feralidragon, 20 August, Content Update v10.10's day, on to the season's end). Each match keeps the level selected when it starts. 🟡 Changes use 00:00 UTC on the wiki's days." },
  // 10.10's Urgent Missions (events/seasonx.js): 10.00's two and two more.
  { id: "urgentMissions1010", kind: "dated", dated: "urgentMissions1010", seasons: [10], name: "Urgent Missions", builds: "10.10", ranges: [[7955722, 7955722]],
    key: "mission1", endStep: "mission4", startLabel: "B.R.U.T.E. Squad starts", endLabel: "Junk Storm starts",
    about: "Season X's Urgent Missions in 10.10, each a week: B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01, 2 to 8 August 2019), Shootout At Sundown (Week02, 8 to 15 August), The Leftovers (Week03, 15 to 22 August) and Junk Storm (Week04, 22 to 29 August), a quest more each day, all seven for their loading screens.",
    flags: ["EventFlag.Season10_UrgentMission_1", "CalendarEvent_Season10_UrgentMission_1", "EventFlag.Season10_UrgentMission_2", "CalendarEvent_Season10_UrgentMission_2",
      "EventFlag.Season10_UrgentMission_3", "CalendarEvent_Season10_UrgentMission_3", "EventFlag.Season10_UrgentMission_4", "CalendarEvent_Season10_UrgentMission_4"] },
  // 10.20's Block (events/block.js): Ironclad City, then Modern Hotel on Content Update v10.20's day.
  { id: "block1020", kind: "dated", dated: "block1020", seasons: [10], name: "The Block's community builds (10.20)", builds: "10.20", ranges: [[8456527, 8456527]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Ironclad City goes up", endLabel: "Modern Hotel goes up",
    about: "10.20's two community-built islands on the Block, each a level in its paks: Ironclad City (FiveWalnut; Update v10.20, 27 August 2019, up from the replay's first day as 10.20 came mid-season) and Modern Hotel (EagleBro277, 3 September, Content Update v10.20's day, on to the season's end). Each match keeps the level selected when it starts. 🟡 Changes use 00:00 UTC on the wiki's days." },
  // 10.20's Urgent Missions (events/seasonx.js): 10.10's four and two more.
  { id: "urgentMissions1020", kind: "dated", dated: "urgentMissions1020", seasons: [10], name: "Urgent Missions", builds: "10.20", ranges: [[8456527, 8456527]],
    key: "mission1", endStep: "mission6", startLabel: "B.R.U.T.E. Squad starts", endLabel: "The Return starts",
    about: "Season X's Urgent Missions in 10.20, each a week: B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01, 2 to 8 August 2019), Shootout At Sundown (Week02, 8 to 15 August), The Leftovers (Week03, 15 to 22 August), Junk Storm (Week04, 22 to 29 August), Catastrophic (Week05, 29 August to 4 September) and The Return (Week06, 5 to 11 September), a quest more each day, all seven for their loading screens.",
    flags: ["EventFlag.Season10_UrgentMission_1", "CalendarEvent_Season10_UrgentMission_1", "EventFlag.Season10_UrgentMission_2", "CalendarEvent_Season10_UrgentMission_2",
      "EventFlag.Season10_UrgentMission_3", "CalendarEvent_Season10_UrgentMission_3", "EventFlag.Season10_UrgentMission_4", "CalendarEvent_Season10_UrgentMission_4",
      "EventFlag.Season10_UrgentMission_5", "CalendarEvent_Season10_UrgentMission_5", "EventFlag.Season10_UrgentMission_6", "CalendarEvent_Season10_UrgentMission_6"] },
  // 10.20's Welcome to Pandora challenges (events/seasonx.js).
  { id: "pandora1020", kind: "dated", dated: "pandora1020", seasons: [10], name: "Welcome to Pandora", builds: "10.20 – 10.40", ranges: [[8456527, 9380822]],
    key: "pandora", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end",
    about: "Fortnite X Mayhem's Welcome to Pandora Challenges (Season10_Schedule_Event_Oak): collect Cash, eliminate opponents, search chests and gain shields in Pandora, find Claptrap's eye, search Vault Symbols; all six for the Mayhem wrap, with the Psycho and Crunk Bunny sprays and the Vault banner on the way, from 27 August to 10 September 2019 (the Fortnite Wiki's). Pandora's Rift Zone itself is 10.20's map. 🟡 00:00 UTC.",
    flags: ["EventFlag.S10_Oak", "CalendarEvent_Season10_Oak"] },
  // 10.20's map (events/seasonx.js): Dusty Depot's lab.
  { id: "riftZones1020", kind: "dated", dated: "riftZones1020", seasons: [10], name: "Dusty Depot's lab", builds: "10.20", ranges: [[8456527, 8456527]], always: true,
    key: "lab4", endOfKey: true, startLabel: "The lab appears", endLabel: "The lab leaves",
    about: "10.20's map change the calendar picks in Athena_POI_Foundations: Dusty Depot's lab at its fourth stage (VLB_4), up from the replay's first day as on 10.10. Retail Row, Tilted Town and Pandora are 10.20's map itself, with no calendar name. A match keeps what it started with." },
  // 10.30's Block (events/block.js): Seventeen Hundred, then Athena Temple on Update v10.31's day; 10.31's is the same.
  { id: "block1030", kind: "dated", dated: "block1030", seasons: [10], name: "The Block's community builds (10.30, 10.31)", builds: "10.30, 10.31", ranges: [[8569414, 8723043]], always: true,
    key: "slab1", endStep: "slab2", startLabel: "Seventeen Hundred goes up", endLabel: "Athena Temple goes up",
    about: "10.30's two community-built islands on the Block, each a level in its paks: Seventeen Hundred (MrSlickWillyz; Update v10.30, 11 September 2019, up from the replay's first day as 10.30 came mid-season) and Athena Temple (legendary-chuan-qi, 18 September, Update v10.31's day, on to the season's end). Each match keeps the level selected when it starts. 🟡 Changes use 00:00 UTC on the wiki's days." },
  // 10.30's Urgent Missions (events/seasonx.js): 10.20's six and one more.
  { id: "urgentMissions1030", kind: "dated", dated: "urgentMissions1030", seasons: [10], name: "Urgent Missions", builds: "10.30", ranges: [[8569414, 8569414]],
    key: "mission1", endStep: "mission7", startLabel: "B.R.U.T.E. Squad starts", endLabel: "Summer Slurp starts",
    about: "Season X's Urgent Missions in 10.30, each a week: B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01, 2 to 8 August 2019), Shootout At Sundown (Week02, 8 to 15 August), The Leftovers (Week03, 15 to 22 August), Junk Storm (Week04, 22 to 29 August), Catastrophic (Week05, 29 August to 4 September), The Return (Week06, 5 to 11 September) and Summer Slurp (Week07, 12 to 18 September), a quest more each day, all seven for their loading screens.",
    flags: ["EventFlag.Season10_UrgentMission_1", "CalendarEvent_Season10_UrgentMission_1", "EventFlag.Season10_UrgentMission_2", "CalendarEvent_Season10_UrgentMission_2",
      "EventFlag.Season10_UrgentMission_3", "CalendarEvent_Season10_UrgentMission_3", "EventFlag.Season10_UrgentMission_4", "CalendarEvent_Season10_UrgentMission_4",
      "EventFlag.Season10_UrgentMission_5", "CalendarEvent_Season10_UrgentMission_5", "EventFlag.Season10_UrgentMission_6", "CalendarEvent_Season10_UrgentMission_6",
      "EventFlag.Season10_UrgentMission_7", "CalendarEvent_Season10_UrgentMission_7"] },
  // 10.30's A Meteoric Rise (events/seasonx.js), on 10.31 and 10.40 too.
  { id: "mystery1030", kind: "dated", dated: "mystery1030", seasons: [10], name: "A Meteoric Rise", builds: "10.30 – 10.40", ranges: [[8569414, 9380822]],
    key: "mystery", endOfKey: true, startLabel: "The missions start", endLabel: "The missions end",
    about: "Season X's Mystery Mission (Season10_Schedule_MysteryMission), for Battle Pass owners only: destroy structures with Junk Rifts, visit Rift Zones, eliminate and search in them, place top 10 after landing in one, consume Glitched Foraged Items, and touch the giant glowing cube, enter the rift over Loot Lake and search a landing pod; the Star Surge back bling at four and The Scientist outfit at seven, from 14 September 2019 to the season's end (the Fortnite Wiki's).",
    flags: ["EventFlag.S10_Mystery", "CalendarEvent_Season10_Mystery"] },
  // 10.31's Urgent Missions (events/seasonx.js): 10.30's seven and one more.
  { id: "urgentMissions1031", kind: "dated", dated: "urgentMissions1031", seasons: [10], name: "Urgent Missions", builds: "10.31", ranges: [[8723043, 8723043]],
    key: "mission1", endStep: "mission8", startLabel: "B.R.U.T.E. Squad starts", endLabel: "Gothic starts",
    about: "Season X's Urgent Missions in 10.31, each a week: B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01, 2 to 8 August 2019), Shootout At Sundown (Week02, 8 to 15 August), The Leftovers (Week03, 15 to 22 August), Junk Storm (Week04, 22 to 29 August), Catastrophic (Week05, 29 August to 4 September), The Return (Week06, 5 to 11 September), Summer Slurp (Week07, 12 to 18 September) and Gothic (Week08, 19 to 25 September), a quest more each day, each for its loading screen.",
    flags: ["EventFlag.Season10_UrgentMission_1", "CalendarEvent_Season10_UrgentMission_1", "EventFlag.Season10_UrgentMission_2", "CalendarEvent_Season10_UrgentMission_2",
      "EventFlag.Season10_UrgentMission_3", "CalendarEvent_Season10_UrgentMission_3", "EventFlag.Season10_UrgentMission_4", "CalendarEvent_Season10_UrgentMission_4",
      "EventFlag.Season10_UrgentMission_5", "CalendarEvent_Season10_UrgentMission_5", "EventFlag.Season10_UrgentMission_6", "CalendarEvent_Season10_UrgentMission_6",
      "EventFlag.Season10_UrgentMission_7", "CalendarEvent_Season10_UrgentMission_7", "EventFlag.Season10_UrgentMission_8", "CalendarEvent_Season10_UrgentMission_8"] },
  // 10.30's map (events/seasonx.js): the floating island.
  { id: "riftZones1030", kind: "dated", dated: "riftZones1030", seasons: [10], name: "The floating island", builds: "10.30", ranges: [[8569414, 8569414]], always: true,
    key: "island", endOfKey: true, startLabel: "The island appears", endLabel: "The island leaves",
    about: "Season 6's floating island back over the map (BP_NewIslandScripting, RBFI), placed along its loop by how much of its window has run when a match starts: Epic's dates, the Fortnite Wiki's 3 September 2019 (northwest of Fatal Fields) round to its start by 13 October; 🟡 3 September to 15 October 00:00 UTC. A match keeps where it started it." },
  // 10.31's map (events/seasonx.js): Gotham City and the floating island.
  { id: "riftZones1031", kind: "dated", dated: "riftZones1031", seasons: [10], name: "Gotham City and the floating island", builds: "10.31", ranges: [[8723043, 8723043]], always: true,
    key: "gotham", endOfKey: true, startLabel: "Gotham City appears", endLabel: "Gotham City leaves",
    about: "10.31's map change the calendar picks in Athena_POI_Foundations: Gotham City, Fortnite X Batman's Rift Zone, over Tilted Town (RBBMS: LF_Athena_POI_50x53_RBBM). Epic's dates: from 21 September 2019 to the season's end. And Season 6's floating island on its loop over the map (RBFI, as on 10.30: 3 September to 15 October 2019). A match keeps what it started with." },
  // 10.31's Welcome to Gotham City challenges (events/seasonx.js).
  { id: "blackMonday1031", kind: "dated", dated: "blackMonday1031", seasons: [10], name: "Welcome to Gotham City", builds: "10.31, 10.40", ranges: [[8723043, 9380822]],
    key: "gotham", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end",
    about: "Fortnite X Batman's Welcome to Gotham City Challenges (Season10_Schedule_Event_BlackMonday): deal damage with Explosive Batarangs, light Bat Signals, use the Batman Grapnel Gun, defuse Joker gas canisters; The Bat And The Cat loading screen at two, the Bat banner and The Bat spray at four, the Catwing glider at all six. Epic's dates: 21 to 30 September 2019. While it runs on 10.31, the lobby and the shop take the \"blackmonday\" backgrounds (10.40 keeps Epic's own of 25 September). While it runs the Batman Grapnel Gun and the Explosive Batarang are in floor loot, chests and supply drops: restart the game server after turning it on or off. 10.40 here is Season X's last build, from after the challenges ended: its island is reported to have no Bat Signals or Joker gas canisters, so three of the six challenges (the Bat Signals, the canisters, and the one that needs a Bat Signal in a single match) can only be done on 10.31.",
    flags: ["EventFlag.LTE_BlackMonday", "CalendarEvent_Season10_BlackMonday"] },
  // 10.40's Block (events/block.js): Deadly Arena.
  { id: "block1040", kind: "dated", dated: "block1040", seasons: [10], name: "The Block's community build (10.40)", builds: "10.40", ranges: [[9380822, 9380822]], always: true,
    key: "slab1", endOfKey: true, startLabel: "Deadly Arena goes up", endLabel: "Deadly Arena comes down",
    about: "10.40's community-built island on the Block, a level in its paks: Deadly Arena (Sunday's Pandora-themed Block; Update v10.40, 25 September 2019, up from the replay's first day as 10.40 came mid-season), on to the season's end. Each match keeps the level selected when it starts." },
  // 10.40's Urgent Missions (events/seasonx.js): 10.31's eight and two more.
  { id: "urgentMissions1040", kind: "dated", dated: "urgentMissions1040", seasons: [10], name: "Urgent Missions", builds: "10.40", ranges: [[9380822, 9380822]],
    key: "mission1", endStep: "mission10", startLabel: "B.R.U.T.E. Squad starts", endLabel: "Last Stop starts",
    about: "Season X's ten Urgent Missions in 10.40, each a week: B.R.U.T.E. Squad (Schedule_BR_S10_Daily_Week01, 2 to 8 August 2019), Shootout At Sundown (Week02), The Leftovers (Week03), Junk Storm (Week04), Catastrophic (Week05), The Return (Week06), Summer Slurp (Week07), Gothic (Week08, 19 to 25 September), Ready or not... (Week09, 26 September to 2 October) and Last Stop (Week10, 3 October to the season's end), a quest more each day, each for its loading screen.",
    flags: ["EventFlag.Season10_UrgentMission_1", "CalendarEvent_Season10_UrgentMission_1", "EventFlag.Season10_UrgentMission_2", "CalendarEvent_Season10_UrgentMission_2",
      "EventFlag.Season10_UrgentMission_3", "CalendarEvent_Season10_UrgentMission_3", "EventFlag.Season10_UrgentMission_4", "CalendarEvent_Season10_UrgentMission_4",
      "EventFlag.Season10_UrgentMission_5", "CalendarEvent_Season10_UrgentMission_5", "EventFlag.Season10_UrgentMission_6", "CalendarEvent_Season10_UrgentMission_6",
      "EventFlag.Season10_UrgentMission_7", "CalendarEvent_Season10_UrgentMission_7", "EventFlag.Season10_UrgentMission_8", "CalendarEvent_Season10_UrgentMission_8",
      "EventFlag.Season10_UrgentMission_9", "CalendarEvent_Season10_UrgentMission_9", "EventFlag.Season10_UrgentMission_10", "CalendarEvent_Season10_UrgentMission_10"] },
  // 11.00's Chapter 2 Season 1 lobby (events/events.js).
  { id: "season11Lobby", kind: "build", seasons: [11, 12, 13, 14, 15, 16], name: "Chapter 2 Season 1 lobby", builds: "11.00 (both CLs) – 16.40", ranges: [[9562734, 16218553]],
    about: "Battle Royale's Chapter 2 Season 1 lobby: EventFlag.LobbySeason11 turns on the lobby background takeover (Items/Events/Shared/LobbyBG_Season11), Battle Royale's on Maps/UI/Frontend_Lobby_Background and Save the World's on Frontend_Lobby_StW_Season11. 12.00 to 14.00 keep it for Battle Royale (their lobby has no backplate of its own; 13.00's shows Chapter 2 Season 3's through the content pages' season13 stage). The Chapter 2 intro (a new account's first launch) is the Gameplay settings' Chapter 2 Intro, not an event.",
    flags: ["EventFlag.LobbySeason11"] },
  // 12.00's Chapter 2 Season 2 (events/events.js lobbySeason12, season12).
  { id: "season12", kind: "build", seasons: [12], name: "Chapter 2 Season 2", builds: "12.00 – 12.61", ranges: [[11556442, 13498980]],
    about: "Chapter 2 Season 2's own flags: EventFlag.LobbySeason12 turns on Save the World's Season 2 lobby (Items/Events/StW/LobbyBG_Season12_STW), and EventFlag.Season12 is the season's tag on the Deadpool challenges (Season12_Donut_Schedule) and Maya's styles (BundleSchedule_Styles_Paperdoll). 12.21 has no EventFlag.Season12: both schedules name EventFlag.LobbySeason12 there. 12.30 moves Save the World's lobby to EventFlag.LobbyStW.Season12 and adds Agent Peely's spy license and Deadpool's yacht challenge under EventFlag.LobbySeason12 (days 43 and 46 of the season). 12.40 keeps 12.30's.",
    flags: ["EventFlag.LobbySeason12", "EventFlag.Season12", "EventFlag.LobbyStW.Season12"] },
  // 13.00's Chapter 2 Season 3 (events/events.js lobbySeason13, lobbyStwSeason12).
  { id: "season13", kind: "build", seasons: [13], name: "Chapter 2 Season 3", builds: "13.00 – 13.40", ranges: [[13649278, 14113327]],
    about: "Chapter 2 Season 3's own flag: EventFlag.LobbySeason13 is the season's tag on the Build-A-Brella challenges (Season13_BuildABrella_Schedule), the only place 13.00's to 13.40's paks name it. They have no Season 3 lobby of its own: Battle Royale keeps the Chapter 2 Season 1 lobby card's, and Save the World keeps Season 2's (EventFlag.LobbyStW.Season12, LobbyBG_Season12_STW, 🟡 the newest its paks have). Season 2's own events end with 12.61; 🟡 so do Save the World's Dungeons and Blockbuster, though 13.00's data keeps their quests.",
    flags: ["EventFlag.LobbySeason13", "EventFlag.LobbyStW.Season12"] },
  // Chapter 2 Season 4 (events/events.js lobbyStwSeason12).
  { id: "season14", kind: "build", seasons: [14], name: "Chapter 2 Season 4 (Save the World's lobby)", builds: "14.00 – 14.60", ranges: [[14211474, 14786821]],
    about: "Save the World keeps Chapter 2 Season 2's lobby (EventFlag.LobbyStW.Season12, LobbyBG_Season12_STW), the newest 14.00's and 14.10's paks have. Battle Royale's is the Chapter 2 Season 1 lobby card's.",
    flags: ["EventFlag.LobbyStW.Season12"] },
  // 15.00's Chapter 2 Season 5.
  { id: "season15", kind: "build", seasons: [15], name: "Chapter 2 Season 5 (Save the World's lobby)", builds: "15.00 – 15.50", ranges: [[14835335, 15526472]],
    about: "Save the World keeps Chapter 2 Season 2's lobby (EventFlag.LobbyStW.Season12, LobbyBG_Season12_STW), the newest 15.00's paks have. Battle Royale's is the season's own picture, sent with the content pages.",
    flags: ["EventFlag.LobbyStW.Season12"] },
  // 16.00's Chapter 2 Season 6.
  { id: "season16", kind: "build", seasons: [16], name: "Chapter 2 Season 6 (Save the World's lobby)", builds: "16.00 – 16.40", ranges: [[15685441, 16218553]],
    about: "Save the World keeps Chapter 2 Season 2's lobby (EventFlag.LobbyStW.Season12, LobbyBG_Season12_STW). Battle Royale's is the season's own picture, sent with the content pages.",
    flags: ["EventFlag.LobbyStW.Season12"] },
  // 11.01's Save the World The Door to Darkness (events/doortodarkness.js).
  { id: "doorToDarkness", kind: "build", seasons: [11], name: "The Door to Darkness (Save the World)", builds: "11.01 – 11.21", ranges: [[9728272, 10481509]],
    about: "Update v11.01's Haunted Hotel quest line on the quest map's The Door to Darkness pages: eight quests from Night 1 (S11_Landmark_Quest_E1) to The Door To Darkness (S11_Landmark_Quest_E8), each opening the next, paying Candy and Gold, with the Legendary Outlander Willow on the last. Its missions, Night 1, Survive the Night and The Door To Darkness, are in Hexsylvania at seven power levels, 15 to 100. Candy buys the Wild West Llama. Epic had it from 23 October 2019 to v11.30: on for all of 11.01 to 11.20. 🟡 The theater's layout is Core's.",
    flags: ["EventFlag.Season11.Fortnitemares.Quests.Phase1"] },
  // 11.10's Save the World Fortnitemares (events/hexsylvania2019.js).
  { id: "hexsylvania2019", kind: "choice", choice: "hexsylvania2019", seasons: [11], name: "Fortnitemares 2019 (Save the World)", builds: "11.10 – 11.21", ranges: [[9901083, 10481509]],
    about: "Save the World's Fortnitemares of 2019 on the quest map's event pages. Wolfy Business (Update v11.10, 29 October 2019): the Therewolf line, seven quests in Hexsylvania's forests and swamps, its last a choice of four Fortnitemares heroes. The Storm King in training: his own place on the world map, ten power levels from 19 to 116, with a daily quest for 250 Candy and 100 Gold. Bladey Acres (6 November): the Summer Camp line with Shady Acres and the Brood Slicer. Match Maker (13 November, Epic's on 11.11): Penny's line with Arleen. Candy buys the Fortnitemares Llama in place of the Wild West Llama. On Epic's dates the first two are on from 11.10's start and the others from their week of Season 11's replay, all four on from 11.11's start, which came in that week; On runs all of them at once. 🟡 The theaters' layouts are Core's.",
    flags: ["EventFlag.Season11.Fortnitemares.Quests.Phase2", "EventFlag.StormKing.Landmark", "EventFlag.Season11.Fortnitemares.Quests.Phase3 (from 7 November, 00:00 UTC)",
      "EventFlag.Season11.Fortnitemares.Quests.Phase4 (from 14 November, 00:00 UTC)"] },
  // 11.20's Dungeons (events/dungeons.js).
  { id: "dungeons2019", kind: "build", seasons: [11], name: "Dungeons (Save the World)", builds: "11.20 – 11.50", ranges: [[10297577, 11265652]],
    about: "Update v11.20's Dungeons: a pin of their own on the world map with The Crypts, Inferno, The Grotto and The Labyrinth at ten power levels from 1 to 140. Each opens with the one before it. Runs start with limited gear and pay a Dungeon Rewards pack, Gold for the coins and Candy. Quests for each dungeon (Swamp Knight, a Black Metal weapon, Mermonster Ken, the Husk Grinder), for the traps, rifts and mimics, and a daily one. On for all of 11.20. The Mythic Storm King's weekly quests and Twine Peaks' 140 zones are 11.20's own, not an event's. 🟡 The theater's layout is Core's.",
    flags: ["EventFlag.Starlight"] },
  // 11.30's to 11.50's Holly Jolly Ransom and Frostnite (events/hollyjollyransom.js, events/frostnite2019.js).
  { id: "hollyJollyRansom", kind: "build", seasons: [11], name: "Holly Jolly Ransom (Save the World)", builds: "11.30 – 11.50", ranges: [[10708866, 11265652]],
    about: "Update v11.30's Holly Jolly Ransom: rescue Crackshot, from the Kidnapped landmark to the Protect the Presents missions, in Crackshot's Neighborhood, a place of its own on the world map with nine power levels. The quests pay Snowflake Tickets and Gold; the tickets buy the Winter Llama (a Toy weapon or Holiday Hero). The Snowball Launcher is the weekly store's item from 12 to 18 December. On from 12 December on Season 11's replay. 🟡 The theater's layout and the llama's price are Core's.",
    flags: ["EventFlag.Season11.WinterFest.Quests.Phase1 (from 12 December, 00:00 UTC)"] },
  { id: "seasonsHauntings", kind: "build", seasons: [11], name: "Season's Hauntings (Save the World)", builds: "11.31 – 11.50", ranges: [[10800459, 11265652]],
    about: "The questline of 11.31's first content update (Epic's Homebase Status Report of 25 December 2019): seven quests from No Sleep 'Til... (S11_Fetch_Quest_G1), each opening the next, with We Wish You a Merry Fright Maze as a third mission of Crackshot's Neighborhood. They pay Snowflake Tickets and Gold, and the last the Shark Attack! launcher. On from 26 December 2019 on Season 11's replay, beside Holly Jolly Ransom. 🟡 The maze's zones are Core's choice.",
    flags: ["EventFlag.Season11.WinterFest.Quests.Phase2 (from 26 December, 00:00 UTC)"] },
  { id: "frostnite2019", kind: "build", seasons: [11], name: "Frostnite 2019 (Save the World)", builds: "11.30 – 11.50", ranges: [[10708866, 11265652]],
    about: "Frostnite returns: survive the endless winter with the starting gear, 20 waves, in Frostnite's place on the world map. Its season, elite, repeatable and daily quests pay Snowflake Tickets and Gold. The weekly challenges Frosty Turf (19 December), Merry Melee, New Wave Holiday, Superheated, Special Delivery, Top It Off and Final Frost follow a week apart; 11.30's and 11.31's data have no quests for the last three, 11.40's and 11.50's have all seven. On from 12 December on Season 11's replay.",
    flags: ["EventFlag.Season11.Frostnite (from 12 December, 00:00 UTC)"] },
  // 11.30's to 11.50's XP coins (events/events.js coinCollectXP).
  { id: "xpCoins1130", kind: "build", seasons: [11], name: "XP coins (Battle Royale)", builds: "11.30 – 11.50", ranges: [[10708866, 11265652]],
    about: "Update v11.30's XP coins: 64 coins on the island (Apollo_ItemCollect), each its own quest of Season11_Schedule_Event_CoinCollect, collected by touching it for its XP. Without the flag each coin removes itself as the match starts. On for all of 11.30 to 11.50, as Epic had them to the season's end.",
    flags: ["EventFlag.LTE_CoinCollectXP", "CalendarEvent_Season11_CoinCollectXP"] },
  // 12.21's faction level cap (events/events.js techRelease1220).
  { id: "techRelease1221", kind: "build", seasons: [12], name: "Spy Games faction levels 11 to 18 (Battle Royale)", builds: "12.21", ranges: [[12353830, 12353830]],
    about: "Update v12.20's hotfix that raised the Spy Games factions' level cap (GHOST and SHADOW, PTID_SpyTeam_01 and _02's LevelCaps) from 10 to 18, as Epic had it on all of 12.21; the data holds tech for levels 1 to 18. Off, the factions stop at level 10.",
    flags: ["EventFlag.LTE_TechRelease_12.20_HF", "CalendarEvent_FactionLTM_MaxLevel"] },
  // 12.30's faction level cap (events/events.js techRelease1230).
  { id: "techRelease1230", kind: "build", seasons: [12], name: "Spy Games faction levels 27 to 33 (Battle Royale)", builds: "12.30", ranges: [[12493283, 12624643]],
    about: "Update v12.30's hotfix flag that raises the Spy Games factions' level cap (GHOST and SHADOW, PTID_SpyTeam_01 and _02's LevelCaps) from 26 to 33. 🟡 The hotfix's day isn't recorded: on for all of 12.30, as 12.21's. Off, the factions stop at level 26.",
    flags: ["EventFlag.LTE_TechRelease_12.30_HF", "CalendarEvent_FactionLTM_MaxLevel"] },
  // 12.30's Deadpool on The Yacht (events/events.js deadpoolYacht1230).
  { id: "deadpoolYacht1230", kind: "build", seasons: [12], name: "Deadpool on The Yacht, Meowscles at the Box Factory (Battle Royale)", builds: "12.30 – 12.61", ranges: [[12493283, 13498980]],
    about: "Update v12.30's change to the henchmen: Deadpool and his henchmen hold The Yacht (Apollo_POI_MANG_HDP) and Meowscles' henchmen the Box Factory (Apollo_POI_MANG_HMW), as Epic had it from 12.30 to the season's end. Off, Meowscles stays on The Yacht as in 12.21 and the Box Factory has no henchmen.",
    flags: ["DPY01"] },
  // 12.50's Party Royale main stage (events/events.js partyRoyaleStage1250).
  { id: "partyRoyaleStage1250", kind: "build", seasons: [12, 13, 14, 15, 16], name: "Party Royale main stage video", builds: "12.50 – 16.40", ranges: [[13137020, 16218553]],
    about: "The calendar event the Party Royale main stage's screen waits for: while it is on, the screen plays the build's own stream (with its sound) for everyone on the island. 🟡 Epic's days for it in 12.50 and 12.60 aren't recorded, so it is on for all of both; Epic's live shows sent from their own servers can't be played. Off, the stage screen stays dark.",
    flags: ["GalPromo"] },
  // 12.30's Deadpool shop takeover (events/donutshop.js, Core-Backend #572): the content page's vault background.
  { id: "deadpoolTakeover1230", kind: "dated", dated: "deadpoolTakeover1230", seasons: [12], name: "Deadpool's takeover", builds: "12.30", ranges: [[12493283, 12624643]],
    key: "takeover", endOfKey: true, startLabel: "The takeover starts", endLabel: "The takeover ends",
    about: "Deadpool's takeover, 3 to 10 April of Chapter 2 Season 2's replay: the Battle Bus and the supply drops in his red and black with his balloon, and his backdrop in the item shop. The Yacht is his on every 12.30 to 12.61 match. 🟡 Epic told no end; the news of the day said about a week." },
  { id: "donutShop", kind: "choice", choice: "donutShop", seasons: [12], name: "Deadpool's item shop takeover", builds: "12.30 – 12.61", ranges: [[12493283, 13498980]], always: true,
    about: "Deadpool takes over the item shop: its backdrop becomes his, and the first time a player opens the shop he knocks on the screen and drops the item cards in on a rope. The game plays the animation once per player (a setting saved on the player's PC); after that the shop keeps his backdrop. The lobby keeps the season's. Turn it on or off and the game picks it up at its next content refresh. On 12.30 it also comes with Deadpool's takeover (the card above); otherwise it is off unless turned on here.",
    flags: ["dynamicbackgrounds: vault stage FullDonut"] },
  // 12.30's Dungeons (events/dungeons.js).
  { id: "dungeons2020", kind: "build", seasons: [12, 13], name: "Dungeons (Save the World, 12.30 – 13.00)", builds: "12.30 – 13.00", ranges: [[12493283, 13649278]],
    about: "The Dungeons return on 3 April 2020 of Chapter 2 Season 2's replay: their pin on the world map with The Crypts, Inferno, The Grotto and The Labyrinth, their quests, paying Adventure Tickets and Gold, and the Pirate Llama in the store for 500 Adventure Tickets. 🟡 The hour is Core's (00:00 UTC); the melee and timed runs aren't in Core's theater. 🟡 On all of 12.40 too: no source found says they left when Blockbuster came back.",
    flags: ["EventFlag.Starlight (from 3 April 2020, 00:00 UTC)"] },
  // 14.00's and 14.10's Dungeons (events/dungeons.js dungeonsAutumn2020).
  { id: "dungeonsAutumn2020", kind: "build", seasons: [14, 15, 16], name: "Dungeons (Save the World, 14.00)", builds: "14.00 – 16.00", ranges: [[14211474, 15685441]],
    about: "The Dungeons return on 4 September 2020, 8 PM ET, of Chapter 2 Season 4's replay: their pin on the world map with The Crypts, Inferno, The Grotto and The Labyrinth, their quests, paying Candy and Gold, and the Fortnitemares Llama in the store for 500 Candy. 🟡 On to the season's end; the melee and timed runs aren't in Core's theater.",
    flags: ["EventFlag.Starlight (from 5 September 2020, 00:00 UTC)"] },
  // 12.40's Blockbuster (events/events.js blockbuster2020).
  { id: "blockbuster2020", kind: "build", seasons: [12, 13], name: "Blockbuster returns (Save the World)", builds: "12.40 – 13.00", ranges: [[12837456, 13649278]],
    about: "Update v12.40 brings back the Blockbuster quest line: all four parts on the quest map at once, from the comet to Ray's rescue, paying Adventure Tickets and Gold, with the Mythic Soldier Carbide (The Suit landmark) and the Mythic Ninja The Cloaked Star (the rescue) as its heroes, and Blockbuster's Save the World lobby. The quest line starts over once for an account that played 2018's. 2018's Blockbuster Tickets, llama and Mini-Boss alerts don't come back. 🟡 Epic's unlock days for the later parts aren't recorded.",
    flags: ["EventFlag.Blockbuster2018", "EventFlag.Blockbuster2018Phase1", "EventFlag.Blockbuster2018Phase2", "EventFlag.Blockbuster2018Phase3", "EventFlag.Blockbuster2018Phase4", "EventFlag.LobbyStW.Blockbuster"] },
  // 11.40's Misfit Toys (events/misfittoys.js), kept by 11.50.
  { id: "misfitToys", kind: "build", seasons: [11], name: "Misfit Toys (Save the World)", builds: "11.40 – 11.50", ranges: [[11039906, 11265652]],
    about: "Update v11.40's Misfit Toys: help Homebase quell the misfit toy uprising, seven quests on the quest map's two Misfit Toys pages from Day Of The Living Ted (S11_RescueHero_Quest_H1) to S11_ReactiveFetch_Quest_H7, each opening the next, played in any mission. They pay Snowflake Tickets and Gold, and the sixth the Legendary toy Outlander Jilly Teacup. On from 14 January 2020 on Season 11's replay, beside Holly Jolly Ransom.",
    flags: ["EventFlag.Season11.WinterFest.Quests.Phase3 (from 14 January 2020, 00:00 UTC)"] },
  // Season 12's Save the World quest lines (events/season12quests.js) and 13.30's 3rd Birthday (events/birthday2020.js).
  { id: "noDancing", kind: "build", seasons: [12], name: "No Dancing (Save the World)", builds: "12.00 – 12.61", ranges: [[11556442, 13498980]],
    about: "Update v12.00's No Dancing: seven quests on the quest map from S12_GatherCollect_Quest_A1 to S12_ReactiveKill_Quest_A7, each opening the next, played in any mission. They pay event tickets and Gold, and the sixth the Legendary Ninja Stoneheart Farrah. When Epic ended it isn't known: Core keeps it to the season's end.",
    flags: ["EventFlag.Season12.NoDancing.Quests"] },
  { id: "hardKnox", kind: "build", seasons: [12], name: "School of Hard Knox (Save the World)", builds: "12.21 – 12.61", ranges: [[12353830, 13498980]],
    about: "Epic's quest line of 17 March 2020: seven quests on the quest map from S12_Fetch_Quest_B1 to S12_BuildRadar_Quest_B7, each opening the next, played in any mission. They pay event tickets and Gold, and the last the Legendary Constructor Gold Knox. When Epic ended it isn't known: Core keeps it to the season's end.",
    flags: ["EventFlag.Season12.Spies.Quests"] },
  { id: "birthday2020", kind: "build", seasons: [13], name: "3rd Birthday (Save the World)", builds: "13.30 – 13.40", ranges: [[13884634, 14113327]],
    about: "Save the World's 3rd Birthday of July 2020: 30 Cake Sploders in successful missions for the Legendary Constructor Birthday Brigade Penny, and birthday cakes for event tickets, over and over. It runs with 13.30.",
    flags: [] },
  // 11.10's Fortnitemares 2019 (events/fortnitemares2019.js).
  { id: "fortnitemares2019", kind: "dated", dated: "fortnitemares2019", seasons: [11], name: "Fortnitemares 2019 (Battle Royale)", builds: "11.10", ranges: [[9901083, 9901083]],
    key: "fortnitemares", endOfKey: true, startLabel: "Fortnitemares starts", endLabel: "Fortnitemares ends", buildText: "As the build ran it: on in 11.10 all along",
    about: "Battle Royale's Fortnitemares of 29 October to 5 November 2019: the corrupted sky over the Isle of the Storm with its fiends and brutes, haunted furniture, decorations, zombies that jump out of cars, fridges and tents, the Pumpkin Launcher in the Rocket Launcher's place, the Fortnitemares lobby and shop backgrounds, and the Welcome to Fortnitemares Challenges (XP, the King's Wrath spray, the Storm King banner, the Storm Sail umbrella and The Final Reckoning loading screen). Without it the island keeps its Isle of the Storm, quiet. The Storm King and The Combine have their own switches under Game Modes. A running match keeps what it started with; restart the game server for the fiends and the loot." },
  { id: "creativeCurse2019", kind: "dated", dated: "creativeCurse2019", seasons: [11], name: "Creative Curse Challenges", builds: "11.10", ranges: [[9901083, 9901083]],
    key: "curse", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end", buildText: "As the build ran it: on in 11.10 all along",
    about: "Creative's Fortnitemares challenges (BundleSchedule_Event_Hyena), seventeen of them in Gun Fright, Retribution, Mansion of Power and the Fortnitemares featured islands, for XP, the Spreading Chaos spray and the Back Board's styles. Epic's dates: 29 October to 5 November 2019. They need those islands: creators' islands, offered once an imported island's code is set for them (Creative page)." },
  { id: "harpoonGun1110", kind: "dated", dated: "harpoonGun1110", seasons: [11], name: "Harpoon Gun (Content Update v11.10)", builds: "11.10", ranges: [[9901083, 9901083]],
    key: "harpoon", startLabel: "The Harpoon Gun arrives",
    about: "The Harpoon Gun in chests, supply drops and floor loot, as Content Update v11.10 put it in on 5 November 2019 of Chapter 2 Season 1's replay. Before it, 11.10 has it in fishing barrels alone. Restart the game server after a change." },
  // 11.11's Star Wars ship (events/starwars2019.js).
  { id: "starWarsShip1111", kind: "dated", dated: "starWarsShip1111", seasons: [11], name: "The Star Wars ship", builds: "11.11", ranges: [[10082788, 10082788]],
    key: "ship", startLabel: "The ship appears",
    about: "Update v11.11's imperial ship, the first of Fortnite X Star Wars: from 15 November 2019 of Chapter 2 Season 1's replay it hangs far off in the sky, on its way to the island. The map asks for it as a match starts, so a running match keeps what it started with." },
  // 11.21's Risky Reels works (events/galileo2019.js).
  { id: "galileo1121", kind: "dated", dated: "galileo1121", seasons: [11], name: "The Risky Reels works", builds: "11.21", ranges: [[10481509, 10481509]],
    key: "trucks", startLabel: "The trucks arrive",
    about: "Update v11.21's works at Risky Reels before the Star Wars event: from 4 December 2019 of Chapter 2 Season 1's replay trucks and cars block the drive-in, on the 6th the trucks are in and move the cars, on the 8th the cars are gone and an excavator digs inside rings of cones; the event's posters from the 7th. The map picks the stage as a match starts, so a running match keeps what it started with." },
  // 11.30's Star Wars event at Risky Reels and the Star Wars Challenges (events/galileo2019.js), kept by 11.31.
  { id: "galileo1130", kind: "dated", dated: "galileo1130", seasons: [11], name: "The Star Wars event's Risky Reels", builds: "11.30 – 11.31", ranges: [[10708866, 10800459]],
    key: "finished", startLabel: "Risky Reels is finished",
    about: "Update v11.30's Risky Reels around the Star Wars: The Rise of Skywalker event of 14 December 2019 of Chapter 2 Season 1's replay: until then the drive-in is finished with the event's countdown, on the 14th its pads are built and lit, after the event the five TIE fighter crash sites burn across the island, and from the 15th Risky Reels is back as it was. The map picks them as a match starts, so a running match keeps what it started with. The live event itself is its own card (Live at Risky Reels): when that one runs on your times (Start now or Custom), this card on Epic's dates follows the show at Epic's spacing." },
  { id: "galileoLive1130", kind: "dated", dated: "galileoLive1130", seasons: [11], name: "Live at Risky Reels (live event)", builds: "11.30", ranges: [[10708866, 10708866]],
    key: "event", startLabel: "The show starts",
    about: "The Star Wars: The Rise of Skywalker live event at Risky Reels, on 14 December 2019 at 19:00 UTC (2 PM ET) of Chapter 2 Season 1's replay: the lead-up from the morning (night falls over the drive-in, in its last two minutes the event mutator), then the show (the intro, the polls on the stage's screens, the clip's slot, the TIE fighters' attack and the ship's takeoff, then lightsabers for everyone). The lobby offers the event's playlist alone from 30 minutes before the show to its end. Set the show's start a few minutes ahead (or Start now) to play it: matches on the event's playlist take the change within seconds. The show only plays in a match of the event's playlist (Live at Risky Reels, the only mode in the lobby from 30 minutes before): set the start about 5 minutes ahead, wait for the lobby to show it, queue it and land; a Solo, Duos or Squads match plays no show. From the show's end, as on Epic's day, the TIE fighter crash sites with their First Order stormtroopers, the Star Wars Challenges and their feats follow it (the Star Wars event's Risky Reels and Star Wars Challenges cards, while on Epic's dates), in matches that start afterwards, on every mode. Not played: the hosts (Epic's were players on its mesh's root) and the film clip, which each client streamed from Epic.",
    flags: ["GALCD", "GAL"] },
  { id: "galileoChallenges1130", kind: "dated", dated: "galileoChallenges1130", seasons: [11], name: "Star Wars Challenges", builds: "11.30 – 11.31", ranges: [[10708866, 10800459]],
    key: "challenges", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end",
    about: "The Star Wars Challenges of 14 to 23 December 2019: lightsaber damage and blocks, the TIE fighter crash sites, First Order Stormtroopers and blasters, for the Jedi Order banner, the First Order back bling and the Jedi Training emote, and the Star Wars feats." },
  // 11.31's Winterfest 2019 (events/winterfest2019.js).
  { id: "winterfest1131", kind: "dated", dated: "winterfest1131", seasons: [11], name: "Winterfest 2019", builds: "11.31", ranges: [[10800459, 10800459]],
    key: "lodge", endOfKey: true, startLabel: "Winterfest starts", endLabel: "Winterfest ends",
    about: "Winterfest 2019, 18 December 2019 to 7 January 2020 of Chapter 2 Season 1's replay: the Winterfest Lodge in the lobby with its tree and 14 presents (a new one to open each day; missed days wait until the end), the Winterfest Challenges from Crackshot's stocking (one more each day), the Winter Bus and the holiday supply drops; and the island's snow, falling from 10 December, deep from Christmas Day and melted by 14 January. 🟡 The Lodge's hours are Core's (14:00 UTC), the snow's its blueprint's own test dates." },
  // 12.21's Spy Games and Awaken Oro (events/spygames.js, events/oro.js).
  { id: "spyGames1221", kind: "dated", dated: "spyGames1221", seasons: [12], name: "Spy Games", builds: "12.21 – 12.61", ranges: [[12353830, 13498980]],
    key: "spyGames", endOfKey: true, startLabel: "Spy Games starts", endLabel: "Spy Games ends",
    about: "Spy Games, 17 March 2020 to the end of Chapter 2 Season 2's replay: the Spy Games challenges (win an Operation, deal damage and eliminate players in Operations). The Operations themselves are LTMs (Operation: Dropzone, then Operation: Knockout, then on 12.40 both, Knockout in duos too, Operation: Payload on 12.50, Operation: Infiltration on 12.60), on by Original dates in these days. 🟡 The start's hour is Core's (14:00 UTC)." },
  { id: "oro1221", kind: "dated", dated: "oro1221", seasons: [12], name: "Awaken Oro", builds: "12.21 – 12.30", ranges: [[12353830, 12624643]],
    key: "oro", endOfKey: true, startLabel: "The Oro challenges start", endLabel: "The Oro challenges end",
    about: "Awaken Oro, 25 to 31 March 2020 of Chapter 2 Season 2's replay: free challenges for Oro's Gilded Crowbar wrap (two challenges) and pickaxe (all of them). 🟡 The start's hour is Core's (13:00 UTC, the end's)." },
  // 12.60's and 12.61's Storm the Agency (events/stormtheagency.js).
  { id: "stormTheAgency1260", kind: "dated", dated: "stormTheAgency1260", seasons: [12], name: "Storm the Agency", builds: "12.60 – 12.61", ranges: [[13315662, 13498980]],
    key: "stormTheAgency", endOfKey: true, startLabel: "The Storm the Agency challenges start", endLabel: "The Storm the Agency challenges end",
    about: "Storm the Agency, from 26 May 2020 (Epic's post, the day of Update v12.61) to the end of Chapter 2 Season 2's replay: free challenges (land at The Agency, survive storm circles, open faction chests at three Spy Bases, swim over The Agency's hatches, eliminate henchmen at three Safe Houses) for the Shadow Stalker glider. 12.60's paks already hold them. 🟡 The start's hour is Core's (13:00 UTC, as Oro's); no source gives their end." },
  // 13.00's flood going down (events/floodwater.js).
  { id: "floodWater1300", kind: "dated", dated: "floodWater1300", seasons: [13], name: "The flood going down (Battle Royale)", builds: "13.00 – 13.30", ranges: [[13649278, 13884634]],
    key: "wl6", startLabel: "The water starts going down",
    about: "Chapter 2 Season 3's flood: a match's server sets the island's water from the calendar (Apollo_WaterSetup asks for WL6 to WL0 and takes the first one on; with none it floods the island at its highest, WL7, which Core serves too: the map names and fogs The Fortilla, Rickety Rig and the flooded Weeping Woods only while it is on). On Epic's days of the season's replay the water is at its highest from the launch (17 June 2020), then one level lower on 1 July (WL6, Update v13.20's day), 11 July (WL5), 18 July (WL4), 24 July (WL3), 27 July (WL2), 30 July (WL1) and 1 August (WL0, to the season's end; the Fortnite Wiki's water levels). 🟡 The drops' hour, 14:00 UTC, is Core's. Off, the island stays flooded at its highest. A match sets its water once, when it starts, from the level the calendar has then; a running match keeps its water when the level changes.",
    flags: ["WL7", "WL6", "WL5", "WL4", "WL3", "WL2", "WL1", "WL0"] },
  // 13.00's Giant Whirlpool (events/whirlpool.js).
  { id: "giantWhirlpool1300", kind: "dated", dated: "giantWhirlpool1300", seasons: [13], name: "The Giant Whirlpool (Battle Royale)", builds: "13.00 – 13.30",
    ranges: [[13649278, 13884634]], key: "whirlpool", endOfKey: true, startLabel: "The Giant Whirlpool comes", endLabel: "The Giant Whirlpool goes",
    about: "Chapter 2 Season 3's Giant Whirlpool in the north-west of the island: a match's server streams it (Apollo_POI_Whirlpool, its big whirlpool that pulls swimmers in and launches them) only while the WHPL1 event is on. On Epic's days of the season's replay it is there from the launch to 1 August, when Coral Castle took its place.",
    flags: ["WHPL1"] },
  // 13.40's lead-up to Nexus War (events/nexuswar.js).
  { id: "nexusWarTeasers1340", kind: "dated", dated: "nexusWarTeasers1340", seasons: [13], name: "The lead-up to Nexus War (Battle Royale)", builds: "13.40",
    ranges: [[14113327, 14113327]], key: "rift", endOfKey: true, startLabel: "The rift opens", endLabel: "The rift closes",
    about: "The last days of Chapter 2 Season 3: a rift in the sky over Catty Corner (TR1) and the Bifrost's marks on the hill east of Weeping Woods (SM1). On the season's replay the rift comes on 22 August 2020 and the marks on 26 August, both to the season's end. 🟡 The hours are Core's. The crater of Thor's hammer (TC1, 24 August) isn't served: its level isn't in the build's readable paks.",
    flags: ["TR1", "SM1"] },
  // 14.00's Marvel landmarks (events/nexuswar.js).
  { id: "marvelLandmarks1400", kind: "dated", dated: "marvelLandmarks1400", seasons: [14], name: "The Marvel landmarks (Battle Royale)", builds: "14.00",
    ranges: [[14211474, 14211474]], key: "truck", startLabel: "The first landmark arrives",
    about: "Four Marvel places that came to the island one by one in Chapter 2 Season 4's first weeks, each with two rifts beside it. On the season's replay: the Trask Transport Truck on 29 August 2020, Ant Manor on 31 August, Panther's Prowl on 1 September and The Collection on 6 September, all to the season's end. 🟡 The hour, 14:00 UTC, is Core's. Until a landmark is there its place is empty, and the week 2 challenge with Ant Manor's dog toys can't be done. Off, none of them comes.",
    flags: ["LS_PRE", "LS0", "LS1", "LS2", "LS3", "RLS0", "RLS1", "RLS2", "RLS3"] },
  // 14.00's Stark rift beacons (events/nexuswar.js).
  { id: "starkBeacons1400", kind: "dated", dated: "starkBeacons1400", seasons: [14], name: "The Stark rift beacons (Battle Royale)", builds: "14.00",
    ranges: [[14211474, 14211474]], key: "lit", startLabel: "The beacons light up",
    about: "Fifteen beacons in a ring around Frenzy Farm, in four stages, each in place of the one before: they light up and hum (HSS0), beams join them and a bubble begins to form (HSS1), the bubble grows, with its own sounds and four rifts inside (HSS2), and it is complete (HSS3). On the season's replay: 31 August 2020, 3 September, 6 September and 8 September. 🟡 The last two days and the hour, 14:00 UTC, are Core's. Epic's bubble ended on 10 September, when Stark Industries landed there with Update v14.10; 14.00 doesn't have Stark Industries, so the bubble stays to the season's end. A match takes its stage when it starts: a change comes with the next match. HSS1 and HSS2 grow from their own start to their own end, so give them an end near by. Off, the beacons stand there dark.",
    flags: ["HSS0", "HSS1", "HSS2", "HSS3"] },
  // 14.50's countdown to the season's event (events/nexuswar.js).
  { id: "galactusCountdown1450", kind: "dated", dated: "galactusCountdown1450", seasons: [14], name: "The countdown to Galactus (Battle Royale)", builds: "14.50",
    ranges: [[14643651, 14643651]], key: "countdown", endOfKey: true, startLabel: "The countdown starts", endLabel: "The countdown reaches zero",
    about: "The countdown to the season's event (JSE02). On the season's replay it starts on 21 November 2020, when players first saw it, and reaches zero on 1 December, 21:00 UTC. 🟡 The first day's hour, 14:00 UTC, is Core's. Only the countdown: Core has no Galactus event.",
    flags: ["JSE02"] },
  // 14.60's countdown, event and third bus (events/nexuswar.js, events/galactus.js).
  { id: "galactusCountdown1460", kind: "dated", dated: "galactusCountdown1460", seasons: [14], name: "The countdown to Galactus (Battle Royale)", builds: "14.60",
    ranges: [[14786821, 14786821]], key: "countdown", endOfKey: true, startLabel: "The countdown starts", endLabel: "The countdown reaches zero",
    about: "The countdown to the season's event, on the island (JSE02) and in the lobby (FSE01). On the season's replay it starts on 21 November 2020, when players first saw it, and reaches zero on 1 December, 21:00 UTC. 🟡 The first day's hour, 14:00 UTC, and the lobby's days are Core's. Only the countdown: the event is its own card, and while that is on, the countdown runs to its start instead of this one's.",
    flags: ["JSE02", "FSE01"] },
  { id: "galactusEvent1460", kind: "dated", dated: "galactusEvent1460", seasons: [14], name: "The Devourer of Worlds (live event)", builds: "14.60", ranges: [[14786821, 14786821]],
    key: "show", soonLeadSeconds: 300, soonLabel: "Start in 5 minutes",
    nowConfirm: "Start The Devourer of Worlds right now? It plays at once in matches already on the event's playlist. A match joined after this comes in partway. To see all of it, use Start in 5 minutes and queue the event.",
    soonConfirm: "Start The Devourer of Worlds in 5 minutes? The lobby offers the event's playlist at once: queue it and land before the show starts.",
    startLabel: "The show starts",
    about: "Chapter 2 Season 4's live event against Galactus. Off until you turn it on. Epic's one show was on 1 December 2020, 21:00 UTC (4 PM ET). While it is on, the island and the lobby count down to its start (JSE02, FSE01), its lead-up runs in the last 30 minutes (CVD1), and then the show (JSE01CN). The lobby offers the event's playlist alone from 30 minutes before the show to 500 seconds into it, after which a new player would only see its end. The show only plays in a match of that playlist (The Devourer of Worlds, 2 teams of 24, 32 players to start) on a game server that can run the event: set the start about 5 minutes ahead (or Start in 5 minutes, which does), wait for the lobby to show it and queue it. 🟡 The show's end is Core's: 10 minutes after its start (the sequence runs 9 minutes 10 seconds). The video that ended Epic's event isn't served. After the show its players get Epic's \"To be Continued...\" screen instead of the lobby. Its Exit closes the game, and starting the game again opens the usual lobby.",
    flags: ["JSE02", "FSE01", "CVD1", "JSE01CN"] },
  { id: "starkBus1460", kind: "dated", dated: "starkBus1460", seasons: [14], name: "The Battle Bus's third stage (Battle Royale)", builds: "14.60", ranges: [[14786821, 14786821]],
    key: "ready", startLabel: "The third stage is ready",
    about: "The Battle Bus with Tony Stark's last changes, on the Helicarrier's helipad and in the air, in place of the first stage. 🟡 Epic's day isn't known: Core has the countdown's, 21 November 2020, 14:00 UTC, of the season's replay, to the season's end. The Battle Bus card can choose another bus.",
    flags: ["BBMS3", "EventFlag.BusUpgrade3"] },
  // 14.10's whiteboards at Stark Industries (events/nexuswar.js).
  { id: "starkWhiteboards1410", kind: "dated", dated: "starkWhiteboards1410", seasons: [14], name: "Tony Stark's whiteboards (Battle Royale)", builds: "14.10 – 14.20",
    ranges: [[14312695, 14354056]], key: "first", startLabel: "The first whiteboards go up",
    about: "Whiteboards in Stark Industries' workshop: two from the update's day, 10 September 2020 (SL_01), and two more with the Battle Bus drawn on them from 23 September (SL_02), all to the season's end. 🟡 Both days are Core's best guess from reports of the time, and so is the hour, 14:00 UTC. A match takes them when it starts: a change comes with the next match. Off, the workshop has none.",
    flags: ["SL_01", "SL_02"] },
  // 14.20's 3rd Birthday (events/birthday1420.js).
  { id: "birthday1420", kind: "dated", dated: "birthday1420", seasons: [14], name: "Fortnite's 3rd Birthday", builds: "14.20", ranges: [[14354056, 14354056]],
    key: "birthday", endOfKey: true, startLabel: "Birthday starts", endLabel: "Birthday ends",
    about: "The 3rd Birthday, from 26 September to 1 October 2020: its four challenges (play 10 matches, dance at 10 different cakes, outlast 500 opponents, gain health or shield from cake; all four for the Cake! back bling), ten cakes around the island with slices to eat, the birthday Battle Bus, and the Take The Cake emote for logging in. 🟡 The hours are Core's. Restart the game server after a change: it takes the slices when it starts. The 14.20 Battle Bus card picks another bus.",
    flags: ["EventFlag.Anniversary2020_BR", "CalendarEvent_Anniversary2020_BR", "BE01", "EventFlag.BirthdayBattleBus3rd"] },
  // 15.00's Legendary Quests (events/legendaryquests.js).
  { id: "legendaryQuests1500", kind: "dated", dated: "legendaryQuests1500", seasons: [15], name: "Legendary Quests", builds: "15.00", ranges: [[14835335, 14835335]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 5's Legendary Quests, a set of five a week that lasts that week only: complete bounties from 3 December 2020, damage with Legendary weapons from the 10th, eliminations from a vehicle from the 17th to the 24th (55,000 XP for the first stage). 15.00 has no later week finished. A player gets the week's quests at their next login.",
    flags: ["EventFlag.LTQ_S15_Legendary_Week_01", "EventFlag.LTQ_S15_Legendary_Week_02", "EventFlag.LTQ_S15_Legendary_Week_03"] },
  { id: "legendaryQuests1510", kind: "dated", dated: "legendaryQuests1510", seasons: [15], name: "Legendary Quests", builds: "15.10", ranges: [[14937640, 15014719]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 5's Legendary Quests, a set of five a week that lasts that week only, six of them from 3 December 2020 to 13 January 2021 (55,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6].map((week) => `EventFlag.LTQ_S15_Legendary_Week_0${week}`) },
  { id: "legendaryQuests1520", kind: "dated", dated: "legendaryQuests1520", seasons: [15], name: "Legendary Quests", builds: "15.20", ranges: [[15070882, 15070882]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 5's Legendary Quests, a set of five a week that lasts that week only, seven of them from 3 December 2020 to 20 January 2021: the seventh, from 14 January, is damage to players in vehicles (55,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6, 7].map((week) => `EventFlag.LTQ_S15_Legendary_Week_0${week}`) },
  { id: "legendaryQuests1521", kind: "dated", dated: "legendaryQuests1521", seasons: [15], name: "Legendary Quests", builds: "15.21", ranges: [[15083856, 15083856]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 5's Legendary Quests, a set of five a week that lasts that week only, nine of them from 3 December 2020 to 3 February 2021: the eighth, from 21 January, is fish eaten, the ninth, from 28 January, opponents shaken down (55,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((week) => `EventFlag.LTQ_S15_Legendary_Week_0${week}`) },
  { id: "legendaryQuests1530", kind: "dated", dated: "legendaryQuests1530", seasons: [15], name: "Legendary Quests", builds: "15.30", ranges: [[15341163, 15341163]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 5's Legendary Quests, a set of five a week that lasts that week only, eleven of them from 3 December 2020 to 17 February 2021: the tenth, from 4 February, is sofas, beds and chairs destroyed, the eleventh, from 11 February, damage with the Valentine's crossbow, which is in chests and floor loot that week (a match server takes it when it starts; 🟡 how often is Core's) (55,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((week) => `EventFlag.LTQ_S15_Legendary_Week_${String(week).padStart(2, "0")}`) },
  { id: "legendaryQuests1550", kind: "dated", dated: "legendaryQuests1550", seasons: [15], name: "Legendary Quests", builds: "15.50", ranges: [[15526472, 15526472]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 5's Legendary Quests, a set of five a week that lasts that week only, all fifteen of them from 3 December 2020 to the season's end: the twelfth, from 18 February 2021, is opponents hit within 10 seconds of Zero Point Dashing, the thirteenth structures built, the fourteenth, from 4 March, damage from more than 50 meters away and the last duels with characters (55,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((week) => `EventFlag.LTQ_S15_Legendary_Week_${String(week).padStart(2, "0")}`) },
  // The hunters' portals (events/hunterportals.js).
  { id: "hunterPortals1520", kind: "dated", dated: "hunterPortals1520", seasons: [15], name: "The hunters' portals (Battle Royale)", builds: "15.20, 15.21", ranges: [[15070882, 15083856]],
    key: "wombatOpening", startLabel: "The first portal starts to open",
    about: "Portals to the hunters' worlds stand on the island: The Walking Dead's from 12 December 2020, Captain Marvel's from the 19th, the Predator's from 19 January 2021 and the Terminator's from the 20th. Each opens over a day and stays to the season's end. The days are the Fortnite Wiki's map log's; 🟡 the hours, and how long a portal takes to open, are Core's. A match shows a portal as far open as it was when the match's server started.",
    flags: ["WPICK01", "WPICK02", "CPICK01", "CPICK02", "NPICK01", "NPICK02", "TPICK01", "TPICK02"] },
  { id: "hunterPortals1530", kind: "dated", dated: "hunterPortals1530", seasons: [15], name: "The hunters' portals (Battle Royale)", builds: "15.30", ranges: [[15341163, 15341163]],
    key: "wombatOpening", startLabel: "The first portal starts to open",
    about: "Portals to the hunters' worlds stand on the island: The Walking Dead's from 12 December 2020, Captain Marvel's from the 19th, the Predator's from 19 January 2021, the Terminator's from the 20th and Tron's from 10 February. Each opens over a day and stays to the season's end. The days are the Fortnite Wiki's map log's; 🟡 the hours, and how long a portal takes to open, are Core's. A match shows a portal as far open as it was when the match's server started.",
    flags: ["WPICK01", "WPICK02", "CPICK01", "CPICK02", "NPICK01", "NPICK02", "TPICK01", "TPICK02", "MPICK01", "MPICK02"] },
  { id: "legendaryQuests1600", kind: "dated", dated: "legendaryQuests1600", seasons: [16], name: "Legendary Quests", builds: "16.00", ranges: [[15685441, 15685441]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 6's Legendary Quests, a set of five a week that lasts that week only: items crafted from 18 March 2021, damage with bows from the 25th, colored eggs foraged from 1 April and damage with Primal weapons from the 8th (35,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4].map((week) => `EventFlag.LTQ_S16_Legendary_Week_0${week}`) },
  { id: "legendaryQuests1610", kind: "dated", dated: "legendaryQuests1610", seasons: [16], name: "Legendary Quests", builds: "16.10", ranges: [[15913292, 15913292]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 6's Legendary Quests, a set of five a week that lasts that week only: items crafted from 18 March 2021, damage with bows from the 25th, Bouncy Eggs foraged from 1 April (the first also gives Webster's pickaxe, Tactical Quaxes) and damage with Primal weapons from the 8th (35,000 XP for the first stage). A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4].map((week) => `EventFlag.LTQ_S16_Legendary_Week_0${week}`) },
  { id: "legendaryQuests1620", kind: "dated", dated: "legendaryQuests1620", seasons: [16], name: "Legendary Quests", builds: "16.20", ranges: [[15987165, 15987165]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 6's Legendary Quests, a set of five a week that lasts that week only, from 18 March 2021: 16.10's four, then gold bars from 15 April and damage with Makeshift weapons from the 22nd. A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6].map((week) => `EventFlag.LTQ_S16_Legendary_Week_0${week}`) },
  { id: "legendaryQuests1630", kind: "dated", dated: "legendaryQuests1630", seasons: [16], name: "Legendary Quests", builds: "16.30", ranges: [[16163563, 16163563]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 6's Legendary Quests, a set of five a week that lasts that week only, from 18 March 2021: 16.20's six, then damage from 29 April, structures destroyed with fire from 6 May, fish caught from the 13th and time in the air from the 20th. A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((week) => `EventFlag.LTQ_S16_Legendary_Week_${String(week).padStart(2, "0")}`) },
  { id: "legendaryQuests1640", kind: "dated", dated: "legendaryQuests1640", seasons: [16], name: "Legendary Quests", builds: "16.40", ranges: [[16218553, 16218553]],
    key: "week1", startLabel: "Week 1's quests start",
    about: "Season 6's Legendary Quests, a set of five a week that lasts that week only, from 18 March 2021: 16.30's ten, then damage with dual pistols from 27 May and gold bars spent from 3 June. A player gets the week's quests at their next login.",
    flags: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((week) => `EventFlag.LTQ_S16_Legendary_Week_${String(week).padStart(2, "0")}`) },
  // 16.20's hotfix (events/update1620.js).
  { id: "weaponHotfix1620", kind: "dated", dated: "weaponHotfix1620", seasons: [16], name: "The weapon changes of 15 April (Battle Royale)", builds: "16.20", ranges: [[15987165, 15987165]],
    key: "hotfix", startLabel: "The changes start",
    about: "Epic's hotfix two days after Update v16.20: more damage and a higher fire rate for the Primal Pistol, faster SMGs, steadier Makeshift Rifles and Revolvers, bows with 2.5x headshots and faster arrows, a faster Recycler, twice the crafting parts on the floor, and Primal and classic weapons as common as Makeshift ones. The amounts are those of 16.30's own files; 🟡 only the Revolvers' shares are Core's. A game server takes it when it starts.",
    flags: ["WeaponHotfix20210415"] },
  // 16.30's hotfixes (events/update1630.js).
  { id: "mayHotfix1630", kind: "dated", dated: "mayHotfix1630", seasons: [16], name: "The loot changes of 3 May (Battle Royale)", builds: "16.30", ranges: [[16163563, 16163563]],
    key: "hotfix", startLabel: "The changes start",
    about: "Epic's hotfix six days after Update v16.30: the Tactical Shotgun and the Infantry Rifle are back, twice the crafting parts on the floor, more Mechanical Parts from vehicles, and better loot from fishing, supply drops and bunker chests. 🟡 Epic gave next to no numbers: the weapons' shares and how much better the loot is are Core's. A game server takes it when it starts.",
    flags: ["LootHotfix20210503"] },
  { id: "wildWeek1_1630", kind: "dated", dated: "wildWeek1_1630", seasons: [16], name: "Wild Week 1: Fighting Fire with Fire (Battle Royale)", builds: "16.30 – 16.40", ranges: [[16163563, 16218553]],
    key: "week", startLabel: "The week starts",
    about: "From 6 to 13 May 2021: Flare Guns, more Firefly Jars and Primal Flame Bows, and a fire that spreads faster and hurts more. 🟡 Epic gave no numbers: how much more is Core's. A game server takes it when it starts, and has the week's loot until it restarts.",
    flags: ["WildWeek20210506"] },
  // 16.40's (events/update1640.js).
  { id: "wildWeek2_1640", kind: "dated", dated: "wildWeek2_1640", seasons: [16], name: "Wild Week 2: Fish Fiesta (Battle Royale)", builds: "16.40", ranges: [[16218553, 16218553]],
    key: "week", startLabel: "The week starts",
    about: "From 13 to 20 May 2021: more fishing spots with more catches each, Rare or better weapons from them, no ammo on the hook, and more Vendetta Floppers, rare fish and Pro Fishing Rods. 🟡 How many more of the last three is Core's. A game server takes it when it starts, and has the week's loot until it restarts.",
    flags: ["WildWeek20210513"] },
  { id: "impossibleEscape1640", kind: "dated", dated: "impossibleEscape1640", seasons: [16], name: "Impossible Escape's challenge (Battle Royale)", builds: "16.40", ranges: [[16218553, 16218553]],
    key: "mode", endOfKey: true, startLabel: "Impossible Escape starts", endLabel: "Impossible Escape ends",
    about: "Escape once in Impossible Escape's PvE mode for the loading screen Impossible Odds, from 18 to 25 May 2021. The modes themselves are switched on the Matchmaking page; the challenge also comes while the host has one of them on.",
    flags: ["EventFlag.LTM_Daybreak", "CalendarEvent_Season16_Daybreak"] },
  // 16.10's events (events/update1610.js).
  { id: "spireQuests1610", kind: "dated", dated: "spireQuests1610", seasons: [16], name: "The Spire quests (Battle Royale)", builds: "16.10 – 16.40", ranges: [[15913292, 16218553]],
    key: "quests", startLabel: "The Spire quests start",
    about: "The quest line about the Spire from 30 March 2021, to the season's end: complete Uncommon or rarer quests, find Tarana and do what she, the thief and Raz ask for. Characters give the next quest in the match. 16.10 has it up to the crystals at the Spire, 16.20 up to the duel with Jonesy The First. 16.30 ends it: what the characters know of Raz, and the fight with Glyph Master Raz.",
    flags: ["EventFlag.Event_Spire_Challenges", "CalendarEvent_Season16_Spire_Challenge"] },
  { id: "springBreakout1610", kind: "dated", dated: "springBreakout1610", seasons: [16], name: "Spring Breakout (Battle Royale)", builds: "16.10 – 16.20", ranges: [[15913292, 15987165]],
    key: "eggs", endOfKey: true, startLabel: "Spring Breakout starts", endLabel: "Spring Breakout ends",
    about: "The Bouncy Eggs on the island, the Egg Launcher in the loot and Webster at Gas N' Grub, from 1 to 8 April 2021. 🟡 How often the Egg Launcher comes, and the hours, are Core's. A game server takes it when it starts.",
    flags: ["SpringBreakout2021"] },
  { id: "movingCircles1610", kind: "dated", dated: "movingCircles1610", seasons: [16], name: "Moving storm circles (Battle Royale)", builds: "16.10 – 16.20", ranges: [[15913292, 15987165]],
    key: "week", endOfKey: true, startLabel: "The circles start to move", endLabel: "The circles stop moving",
    about: "The last two storm circles move away from the one before, for a week from 30 March 2021, in non-competitive modes. 🟡 How far they move is from 16.30's data, which has them again; whether that week had the same isn't known. A game server takes it when it starts.",
    flags: ["MovingStormCircles2021"] },
  { id: "fortified1610", kind: "dated", dated: "fortified1610", seasons: [16], name: "The fortified towns (Battle Royale)", builds: "16.10 – 16.40", ranges: [[15913292, 16218553]],
    key: "misty", startLabel: "Misty Meadows is fortified",
    about: "Misty Meadows, Sweaty Sands and Retail Row get wooden fortifications one after the other in the first weeks of April 2021, to the season's end. 🟡 The days are Core's.",
    flags: ["FTF01", "FTF02", "FTF03"] },
  { id: "hunterPortals1550", kind: "dated", dated: "hunterPortals1550", seasons: [15], name: "The hunters' portals (Battle Royale)", builds: "15.50", ranges: [[15526472, 15526472]],
    key: "wombatOpening", startLabel: "The first portal starts to open",
    about: "Portals to the hunters' worlds stand on the island: The Walking Dead's from 12 December 2020, Captain Marvel's from the 19th, the Predator's from 19 January 2021, the Terminator's from the 20th, Tron's from 10 February, Street Fighter's from the 17th, Alien's from the 24th and Ant-Man's from 5 March. Each opens over a day and stays to the season's end. The days are the Fortnite Wiki's map log's; 🟡 the hours, and how long a portal takes to open, are Core's. A match shows a portal as far open as it was when the match's server started.",
    flags: ["WPICK01", "WPICK02", "CPICK01", "CPICK02", "NPICK01", "NPICK02", "TPICK01", "TPICK02", "MPICK01", "MPICK02", "SKPICK01", "SKPICK02", "KPICK01", "KPICK02", "SFPICK01", "SFPICK02"] },
  { id: "zeroPoint1550", kind: "dated", dated: "zeroPoint1550", seasons: [15], name: "The Zero Point destabilizing (Battle Royale)", builds: "15.50", ranges: [[15526472, 15526472]],
    key: "destabilizing", endOfKey: true, startLabel: "The Zero Point starts to destabilize", endLabel: "The event ends",
    about: "The Zero Point's last stage, purple, sending out a pulse every so often, from Update v15.50 on 2 March 2021 to the season's end. 🟡 The event's name isn't read from the game's files, only from two other lists of its events, so a player has to confirm the look and the pulses in a match. The pulses came faster towards the end (every two minutes, every minute by 12 March); the game may take that from how far the event has gone, so keep the real start and end. 🟡 The hours are Core's.",
    flags: ["DZP"] },
  // 15.10's events (events/snowdown.js).
  { id: "operationSnowdown1510", kind: "dated", dated: "operationSnowdown1510", seasons: [15], name: "Operation: Snowdown (Battle Royale)", builds: "15.10", ranges: [[14937640, 15014719]],
    key: "snowdown", startLabel: "Operation: Snowdown starts",
    about: "18 December 2020 to 5 January 2021, 9 AM ET: fourteen quests, two from the start and one more a day from the second day to the thirteenth, each with a cosmetic, with the outfits Snowmando for nine and Frost Squad for twelve; the five Snowmando outposts with their Snowmando bosses, the holiday trees and decorated buildings, the lobby's and the item shop's winter backgrounds, the Winter Bus and the holiday supply drops. The south-east (Lazy Lake, Retail Row, Catty Corner, Misty Meadows) is under snow from 15 December, the update's day, and melts in the week after the event. 🟡 The melting's days, that the bus and drops flew, and that the trees all came with the event's first day, are Core's best guess. A match takes the island's part when it starts, and the bus once the game server restarts. Snowdown Shuffle has its own switches under Matchmaking.",
    flags: ["EventFlag.Event_OperationSnowdown", "CalendarEvent_Season15_OperationSnowdown", "HE01", "HE02", "WSL2", "WSL3", "Wtr20Tree2", "Wtr20Tree3", "Wtr20Dec1", "Wtr20Dec2", "TopSecret (holiday decor)", "dynamicbackgrounds: stages season15xmas, XmasStore2020"] },
  { id: "wakandaForever1510", kind: "dated", dated: "wakandaForever1510", seasons: [15], name: "Wakanda Forever quests (Battle Royale)", builds: "15.10", ranges: [[14937640, 15014719]],
    key: "quests", endOfKey: true, startLabel: "Quests start", endLabel: "Quests end",
    about: "Three quests (play 10 matches, outlast 500 opponents, play 5 Duos or Squads matches with friends) for the Wakanda Forever emote, 21 December 2020 to 12 January 2021. 🟡 The hours are Core's.",
    flags: ["EventFlag.Event_PlumRetro", "CalendarEvent_Season15_PlumRetro"] },
  { id: "newYear2021", kind: "dated", dated: "newYear2021", seasons: [15], name: "New Year's Eve (Battle Royale)", builds: "15.10", ranges: [[14937640, 15014719]],
    key: "newYear", endOfKey: true, startLabel: "New Year's Eve starts", endLabel: "New Year's Eve ends",
    about: "The New Year's countdown over the island, with fireworks and a dance at each full hour counted back from the end, for every time zone's midnight: 31 December 2020, 09:00 UTC, to 1 January 2021, 12:00 UTC. 🟡 Epic's times aren't recorded. End it on a full hour for fireworks on the hour.",
    flags: ["NYE"] },
  // 14.40's Fortnitemares: Midas' Revenge (events/midasrevenge.js).
  { id: "midasRevenge1440", kind: "dated", dated: "midasRevenge1440", seasons: [14], name: "Fortnitemares: Midas' Revenge (challenges)", builds: "14.40", ranges: [[14550713, 14550713]],
    key: "challenges", endOfKey: true, startLabel: "Challenges start", endLabel: "Challenges end",
    about: "The Fortnitemares challenges, from 21 October to 3 November 2020: nine, three from the start, three more after three days and three after six, for XP, the Shadow Cat Burglar's wrap, a pickaxe and a back bling. The Ghostbusters' car stands under a sheet in a barn at Camp Cod and the lobby has its Fortnitemares background as long, and Midas' Revenge is the mode screen's top row, the regular modes below it. 🟡 The hours, and the day the car goes, are Core's. The mode has its own switches under Matchmaking.",
    flags: ["EventFlag.LTE_Fortnitemares_2020", "CalendarEvent_Season14_Fortnitemares2020", "YRK1", "dynamicbackgrounds: stage halloween2020"] },
  // 14.20's hangar at Stark Industries (events/nexuswar.js).
  { id: "starkHangar1420", kind: "dated", dated: "starkHangar1420", seasons: [14], name: "Tony Stark's Battle Bus (Battle Royale)", builds: "14.20", ranges: [[14354056, 14354056]],
    key: "building", startLabel: "The bus goes on the lift",
    about: "Tony Stark improves the Battle Bus. From the update's day, 23 September 2020, the bus stands on the lift in Stark Industries' hangar, and without its balloon in the Helicarrier's lobby; from 10 October the improved bus stands in both and flies in every match. 🟡 The Helicarrier's part and the hours are Core's. Restart the game server after a change.",
    flags: ["SH01", "HC_01", "SH02", "HC_02", "EventFlag.BusUpgrade1"] },
  // 14.20's Boost Pad (events/nexuswar.js).
  { id: "llamaRama2020", kind: "dated", dated: "llamaRama2020", seasons: [14], name: "The Boost Pad (Battle Royale)", builds: "14.20", ranges: [[14354056, 14354056]],
    key: "boostPad", endOfKey: true, startLabel: "The Boost Pad arrives", endLabel: "Fancy View returns",
    about: "A house with posters of the Turbo car stands in place of Fancy View's, as the landmark Boost Pad. 🟡 Core takes it to be Llama-Rama's, the Rocket League event of 26 September to 12 October 2020; the game's files don't say, and the hours are Core's.",
    flags: ["TE01"] },
  // 14.00's and 14.10's Galactus in the sky (events/nexuswar.js).
  { id: "galactusSky1400", kind: "dated", dated: "galactusSky1400", seasons: [14], name: "Galactus in the sky (Battle Royale)", builds: "14.00 – 14.20",
    ranges: [[14211474, 14354056]], key: "coming", startLabel: "The light appears",
    about: "A small light in the sky that grows as Galactus comes closer (SPJ01), then stays at its largest (SPJ02). On the season's replay it appears on 13 October 2020, when players first saw it (Update v14.30), and grows until the season's event on 1 December, 21:00 UTC. 🟡 The first day's hour, 14:00 UTC, is Core's. These builds only have the light, not Galactus' figure. Off, the sky is empty.",
    flags: ["SPJ01", "SPJ02"] },
  // 14.30's Galactus (events/datedflags.js galactusSky1430).
  { id: "galactusSky1430", kind: "dated", dated: "galactusSky1430", seasons: [14], name: "Galactus in the sky (Battle Royale)", builds: "14.30 – 14.50",
    ranges: [[14456520, 14643651]], key: "coming", startLabel: "Galactus appears",
    about: "Galactus in the sky, growing as he comes closer (SPJ02), then at his largest (SPJ03). On the season's replay he appears on 13 October 2020, the update's day, and grows until the season's event on 1 December, 21:00 UTC. 🟡 The first day's hour, 14:00 UTC, is Core's. Off, the sky is empty.",
    flags: ["SPJ02", "SPJ03"] },
  { id: "galactusSky1460", kind: "dated", dated: "galactusSky1460", seasons: [14], name: "Galactus in the sky (Battle Royale)", builds: "14.60",
    ranges: [[14786821, 14786821]], key: "coming", startLabel: "Galactus appears",
    about: "Galactus in the sky, growing as he comes closer (SPJ03), then at his largest (SPJ04). On the season's replay he appears on 13 October 2020 (Update v14.30) and grows until the season's event on 1 December, 21:00 UTC. 🟡 The first day's hour, 14:00 UTC, is Core's. Off, the sky is empty.",
    flags: ["SPJ03", "SPJ04"] },
  // 12.61's The Device and the lobby's lead-up to it, which 12.60 has too (events/thedevice.js).
  { id: "theDevice1261", kind: "dated", dated: "theDevice1261", seasons: [12], name: "The Device (live event)", builds: "12.60 – 12.61", ranges: [[13315662, 13498980]],
    key: "show", soonLeadSeconds: 300, soonLabel: "Start in 5 minutes",
    nowConfirm: "Start The Device right now? It plays at once in matches already on the event's playlist. A match joined after this comes in partway. To see all of it, use Start in 5 minutes and queue the event.",
    soonConfirm: "Start The Device in 5 minutes? The lobby offers the event's playlist at once: queue it and land before the show starts.",
    startLabel: "The show starts",
    about: "The Device at The Agency, Epic's one show of 15 June 2020 of Chapter 2 Season 2's replay (18:00 UTC, 2 PM ET): from 20 May The Agency's hologram, Midas' desk and the Play tab count down to it; the lead-up (in its last 150 seconds the event mutator), then the show (FSCN01 starts it). The lobby offers the event's playlist alone from 30 minutes before the show to its end. Set the start a few minutes ahead (or Start in 5 minutes) to play it: matches on the event's playlist take the change within seconds. The show only plays in a match of the event's playlist (The Device, the only mode in the lobby from 30 minutes before): set the start about 5 minutes ahead, wait for the lobby to show it, queue it and land; a Solo, Duos or Squads match plays no show. The show is 485.5 s (BP_Fritter_Script); the event's playlist and lock end with it, the event's level 108 s later (🟡 the bus's 48 s and the 60 s back to the menu). Start now plays it at once; Start in 5 minutes gives time to queue and land first (🟡 5 minutes is Core's choice); FKD, the hologram's key delivery, isn't served. From the show's end AgnSwp_PE puts the destroyed Agency on every playlist (12.61's BP_Calendar_Agency), to the season's end. In the lobby (12.60 and 12.61): the red cables' three phases (FEC01 from 8 May in the Battle Pass tab, FEC02 from 17 May, FEC03 from 19 May in the Play tab and Midas' room; they stay), the Doomsday device in Midas' room charging up through four stages (FLA01, from the first cables to the show) and spent after it (FLA02). From the show's end every match but the event's has the water storm (FSGA01, which the match's server reads), and with the destroyed Agency its disguise booths and faction chests are Shadow's (🟡 Core's reconstruction: a hotfix of AthenaGameData's Default.FactionPOI.Agency to 0, from the owner's memory; no record of Epic's was found; a gameserver takes it when it starts). 🟡 The countdowns' start (20 May), phase 2's day and the device's window are Core's. On 12.60 only the lobby's part and the countdown are served (no Fritter playlist, no Agency swap).",
    flags: ["FEC01", "FEC02", "FEC03", "FLA01", "FCD01", "FLCD01", "FLL01", "FCH01", "FSCN01", "AgnSwp_PE", "FLA02", "FSGA01", "AthenaGameData Default.FactionPOI.Agency (hotfix)"] },
  // 12.41's Travis Scott's Astronomical and its challenges (events/astronomical.js).
  { id: "astronomical1241", kind: "dated", dated: "astronomical1241", seasons: [12], name: "Travis Scott's Astronomical (live event)", builds: "12.41", ranges: [[12905909, 12905909]],
    key: "show1", soonLeadSeconds: 300, soonLabel: "Start in 5 minutes",
    nowConfirm: "Start Travis Scott's Astronomical right now? It plays at once in matches already on the event's playlist. A match joined after this comes in partway. To see all of it, use Start in 5 minutes and queue the event.",
    soonConfirm: "Start Travis Scott's Astronomical in 5 minutes? The lobby offers the event's playlist at once: queue it and land before the show starts.",
    startLabel: "The first show starts",
    about: "Travis Scott's Astronomical on the stage north of Sweaty Sands, Epic's five shows of 23 to 25 April 2020 of Chapter 2 Season 2's replay (23 April 23:00 UTC, 24 April 14:00, 25 April 04:00, 15:00 and 22:00): from 21 April the stage's hologram counts down to the next show; each show's lead-up (in its last two minutes the event mutator), then the show (JCDCN01 starts it; a late joiner sees it from where it is). The lobby offers the event's playlist alone from 30 minutes before each show to its end. Set the first show's start a few minutes ahead (or Start in 5 minutes) to play it: matches on the event's playlist take the change within seconds, and the other four follow at Epic's spacing (turn the card Off after the show to skip them). The show only plays in a match of the event's playlist (Travis Scott's Astronomical, the only mode in the lobby from 30 minutes before): set the start about 5 minutes ahead, wait for the lobby to show it, queue it and land; a Solo, Duos or Squads match plays no show. Start now plays the first show at once; Start in 5 minutes gives time to queue and land, and for the show's level and its last two minutes' lead-up before it (🟡 5 minutes is Core's choice). 🟡 A show's end is Core's (10 minutes, the show's sequence runs 9 minutes 49 seconds). Not given: the attendees' glider and loading screens, which Epic granted afterwards.",
    flags: ["JS01", "JS02", "JS03", "JH01", "JCD01", "JCD02", "JCD03", "JCD04", "JCD05", "JLL", "JCH01", "JCH02", "JCH03", "JCH04", "JCH05", "JCDCN01"] },
  { id: "astronomicalChallenges1241", kind: "dated", dated: "astronomicalChallenges1241", seasons: [12], name: "Astronomical challenges", builds: "12.41 – 12.61", ranges: [[12905909, 13498980]],
    key: "challenges", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end",
    about: "The Astronomical challenges, from 21 April 2020 (Update v12.41) to the end of Chapter 2 Season 2's replay: dance at The Yacht or Apres Ski, bounce off five Astro heads (the Astro Antidote spray) and visit the stage north of Sweaty Sands, for the Rage emote. 🟡 The start's hour is Core's (14:00 UTC); no source gives their end." },
  { id: "starWarsDay1250", kind: "dated", dated: "starWarsDay1250", seasons: [12], name: "Star Wars Day", builds: "12.50", ranges: [[13137020, 13137020]],
    key: "sabers", endOfKey: true, startLabel: "Star Wars Day starts", endLabel: "Star Wars Day ends",
    about: "Star Wars Day 2020, 3 to 6 May of Chapter 2 Season 2's replay: lightsabers in chests and floor loot again, and the Star Wars Challenges and feats of 11.30 open again. Set the times before a match starts: a match reads its loot as it starts. 🟡 The hours are Core's; Epic told no end." },
  // 11.50's Love and War (events/loveandwar.js).
  { id: "loveAndWar1150", kind: "dated", dated: "loveAndWar1150", seasons: [11], name: "Love and War", builds: "11.50", ranges: [[11265652, 11265652]],
    key: "loveAndWar", endOfKey: true, startLabel: "Love and War starts", endLabel: "Love and War ends",
    about: "Love and War, 5 to 17 February 2020 of Chapter 2 Season 1's replay: the Search and Destroy challenges (seven at the start, two more each day for four days) for the Love and War loading screens, banners and sprays, and with five Love or five War tokens the Back Board's Love or War style. Search and Destroy itself is two creators' islands (Creative page: set an imported island's code for each), on by Original dates in these days. 🟡 The hours are Core's (14:00 UTC)." },
  // 11.50's lead-up to Season 2 (events/goldlodge1150.js): the map's, so `always`.
  { id: "goldLodge1150", kind: "dated", dated: "goldLodge1150", seasons: [11], name: "The Lodge turns to gold", builds: "11.50", ranges: [[11265652, 11265652]], always: true,
    key: "phase2", endStep: "phase5", startLabel: "The Lodge starts turning to gold", endLabel: "All of it is gold",
    about: "The lead-up to Chapter 2 Season 2 on the middle island: Apollo_POI_Foundations swaps the Lodge's furniture by calendar name, a phase at a time (GP2 to GP5). Phase 2 leaves a file on the Lodge's table and turns the first pieces to gold; by phase 5 every piece is gold, to the season's end. A match takes the phase active as it starts, and a newer one as it becomes active. 🟡 Epic's days per phase aren't recorded: Core serves one a day from 16 February 2020 (the Season 2 teasers' start), 14:00 UTC." },
  // 10.40's map (events/seasonx.js): the rocket and the floating island.
  { id: "riftZones1040", kind: "dated", dated: "riftZones1040", seasons: [10], name: "The rocket and the floating island", builds: "10.40", ranges: [[9380822, 9380822]], always: true,
    key: "rocket", endOfKey: true, startLabel: "The rocket is in the warehouse", endLabel: "The rocket is gone",
    about: "10.40's map changes the calendar picks in Athena_POI_Foundations: the finished rocket in Dusty Depot's grey warehouse (RKT_Final: Athena_Warehouse_001_5x9_Rkt_a), up from the replay's first day as 10.40 came with it, to The End's end; and Season 6's floating island on its loop over the map (RBFI: 3 September to 15 October 2019). Gotham City, Starry Suburbs and the rest are 10.40's map itself. A match keeps what it started with." },
  // 10.40's Out of Time and Zone Wars challenges (events/seasonx.js).
  { id: "overtime1040", kind: "dated", dated: "overtime1040", seasons: [10], name: "Out of Time", builds: "10.40", ranges: [[9380822, 9380822]],
    key: "overtime", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end",
    about: "Season X's Out of Time Challenges (Season10_OT_Schedule): Battle Pass tiers 47, 70 and 87 (Battle Pass owners) for Y0ND3R's, Sparkle Supreme's and Eternal Voyager's new styles, the Visitor's recordings (two a day for three days), damage, outlast and chests; all six free ones for the Season X loading screen. Epic's dates: 8 October 2019 to the season's end.",
    flags: ["EventFlag.LTE_S10_Overtime", "CalendarEvent_Season10_Overtime"] },
  { id: "zoneWars1040", kind: "dated", dated: "zoneWars1040", seasons: [10], name: "Zone Wars Challenges", builds: "10.40", ranges: [[9380822, 9380822]],
    key: "zoneWars", endOfKey: true, startLabel: "The challenges start", endLabel: "The challenges end",
    about: "The Zone Wars Challenges (BundleSchedule_Event_ZebraWallet): play Zone Wars matches, eliminations, assault rifle and shotgun damage, healing and building in Zone Wars; all six for the Starcrest Shift back bling and its style. Epic's dates: 27 September (8 AM ET) to 6 October 2019. The Zone Wars LTMs themselves are the creators' islands: on 10.40 they are offered once an imported island's code is set for them (Creative page).",
    flags: ["EventFlag.LTM_ZebraWallet", "CalendarEvent_Season10_ZebraWallet"] },
  // 10.40's The End (events/theend.js).
  { id: "theEnd", kind: "dated", dated: "theEnd", seasons: [10], name: "The End (live event)", builds: "10.40", ranges: [[9380822, 9380822]],
    key: "event", startLabel: "The rocket launches",
    about: "Season X's and Chapter 1's last live event. It ran on 10.40, on 13 October 2019 at 18:00 UTC (2 PM ET): the eight-day countdown over the rocket from 5 October, Dusty Depot's klaxons from 10 October, the lead-up (in its last 30 minutes the final circle over the Zero Point and the night sky, then everyone invincible, weapons and HUDs off), the event's level streamed in, and the event: the rocket launches, the Seven come out of the rifts, the meteor is driven into the Zero Point (5 minutes 15 seconds). The lobby offers The End's playlist alone from its last 30 minutes to its end, and the news leads with \"The End Is Near\" in its last day. Epic's dates fall 18 hours into the next lap of Season X's replay, the season being 73 days. Set the event's start a few minutes ahead (or Start now) to play it: running matches take the change within seconds, and a match that joins more than 255 s into the event goes back to the lobby. Then the black hole, as Epic's servers had it until Chapter 2: the event's players are sent into it as it ends, and the lobby shows only it, with no mode to play. On Epic's dates it lasts to 15 October 2019 on the replay; on your times (or Start now) until you turn it off. Players who were at the end keep it at their next launch until it is off. The black hole is off by default: turn it on below to play it as Epic did.",
    blackHole: true,
    flags: ["NN1", "RKT_WRHS_Final", "NNL", "NN0"] },
  // 10.10's map (events/seasonx.js): Dusty Depot's lab and Retail Row's Rift Zone.
  { id: "riftZones1010", kind: "dated", dated: "riftZones1010", seasons: [10], name: "Dusty Depot's lab and Retail Row", builds: "10.10", ranges: [[7955722, 7955722]], always: true,
    key: "retailRow", endOfKey: true, startLabel: "Retail Row appears", endLabel: "Retail Row leaves",
    about: "10.10's map changes the calendar picks in Athena_POI_Foundations: Dusty Depot's lab at its fourth stage (VLB_4) and Mega Mall becomes Retail Row, the Fiends' Rift Zone (RBVA), both Update v10.10's (14 August 2019), so up from the replay's first day as 10.10 came mid-season, on to the season's end. Tilted Town is 10.10's map itself, with no calendar name. A match keeps what it started with." }
];
export const eventCard = (id) => eventCards.find((card) => card.id === id);

const modeLabels = { off: "Off", before: "Before the event", dates: "Epic's dates", custom: "Custom", build: "As the build ran it", launch: "After the rocket launch", always: "Always on",
  season: "Epic's dates", all: "All on" };
export const meteorStrikePhases = [["none", "Comet only"], ["broadcast", "TVs show static"], ["meteors", "Meteors"], ["impact", "Meteors at their most"]];
export const iceKingSnowPhases = [["event", "Follows the storm"], ["none", "Season 7's own snow"], ["full", "Island under snow"]];
export const mandalorianPhases = [["razorCrest", "At the Razor Crest"], ["camp2", "At his second camp"], ["camp3", "At his third camp"],
  ["camp4", "At his fourth camp"], ["camp5", "At his fifth camp"], ["off", "Off"]];
export const siphonPhases = [["build", "As Epic ran it"], ["on", "On"], ["off", "Off"]];
export const spring2019Phases = [["dates", "Epic's dates"], ["on", "On"], ["off", "Off"]];
export const hexsylvania2019Phases = [["dates", "Epic's dates"], ["on", "On"], ["off", "Off"]];
export const donutShopPhases = [["off", "Off"], ["on", "On"]];
export const fortbytesPhases = [["dates", "Epic's dates"], ["all", "All unlocked"]];
export const unvaultedItemPhases = [["vote", "The servers' vote (the Drum Gun until one reports)"], ["GW.DrumGun", "Drum Gun"], ["GW.Tac", "Tactical SMG"],
  ["GW.Grappler", "Grappler"], ["GW.Bouncer", "Bouncer"], ["GW.Sword", "Infinity Blade"], ["Plane", "Planes"]];
// The choice cards' settings: the events config's key, its phases and its default.
const choices = { meteorStrike: { phases: meteorStrikePhases, fallback: "meteors" }, iceKingSnow: { phases: iceKingSnowPhases, fallback: "event" },
  mandalorian: { phases: mandalorianPhases, fallback: "razorCrest" }, siphon: { phases: siphonPhases, fallback: "build" }, spring2019: { phases: spring2019Phases, fallback: "dates" },
  hexsylvania2019: { phases: hexsylvania2019Phases, fallback: "dates" }, donutShop: { phases: donutShopPhases, fallback: "off" },
  unvaultedItem: { phases: unvaultedItemPhases, fallback: "vote" }, fortbytes: { phases: fortbytesPhases, fallback: "dates" } };
// The Battle Bus cards' phases are their group's buses (events/battlebus.js), kept per group in the events config's battleBus.
const busGroupOf = (card) => battleBusGroups.find(({ id }) => id === card.group);
const choiceOf = (card) => (card.choice === "battleBus"
  ? { phases: [["dates", "Epic's dates"], ...busGroupOf(card).buses.map(({ id, label }) => [id, label])], fallback: "dates" }
  : choices[card.choice ?? "meteorStrike"]);
const choiceValue = (card, config) => (card.choice === "battleBus" ? battleBusChoice(busGroupOf(card), config) : config[card.choice ?? "meteorStrike"]);
const eventModeNames = { force_fortnitemares: "forces Fortnitemares 2017", force_mutantstorms: "forces the Mutant Storms", force_winter2017: "forces Survive the Holidays",
  custom: "serves only the flags listed under Advanced" };

const ms = (iso) => (iso ? Date.parse(iso) : null);
const onAt = (window, now) => Boolean(window) && ms(window.startAt) <= now && (window.endAt === null || now < ms(window.endAt));

// A schedule of steps ([{label, startAt, endAt}], null endAt: stays on) as plain words at nowMs: the step on now (the last
// that is), the next to start, or over.
function stepsState(steps, now) {
  const on = steps.filter((step) => onAt(step, now));
  const next = steps.filter((step) => step.startAt && ms(step.startAt) > now).sort((a, b) => ms(a.startAt) - ms(b.startAt))[0];
  if (on.length) {
    const current = on.at(-1);
    return { tone: "on", nowLabel: current.label, text: `On now: ${current.label}${next ? `. Next: ${next.label}, {at}` : ""}`, at: next?.startAt ?? null };
  }
  if (next) return { tone: "scheduled", text: `Scheduled: ${next.label}, {at}`, at: next.startAt };
  const ends = steps.filter((step) => step.endAt).map((step) => step.endAt).sort();
  return { tone: "over", text: steps.length ? "Over: ended {at}" : "Nothing scheduled", at: ends.at(-1) ?? null };
}

// When a step shows: its flag's start and its lead (events/datedflags.js step).
const shownAt = (step, startAt) => (startAt && step?.lead ? new Date(Date.parse(startAt) + step.lead).toISOString() : startAt);

const datesPrefix = (state) => ({ ...state, tone: state.tone === "on" ? "on" : "dates", text: `Follows Epic's dates. ${state.text}` });

// Each event's state now, from the stores' own status views (the overview's): rocket (events/rocketlaunch.js
// rocketLaunchStatus), dated (events/datedflags.js datedFlagsStatus), season4 (events/oddities.js season4FlagsStatus), storm
// (events/stormdestruction.js stormDestructionStatus), the events config and whether the seasonal events run at all.
export function eventSchedules({ now = new Date(), config = {}, seasonalEvents = true, rocket, dated, season4, storm, links = {} }) {
  const nowMs = now.getTime();
  const mode = config.mode ?? "auto";
  const blocked = !seasonalEvents ? "Off: the Seasonal Events switch (Settings) is off" : mode === "off" ? "Off: the event mode is All off" : null;
  const datedById = Object.fromEntries((dated?.events ?? []).map((event) => [event.id, event]));

  const stateOf = (card) => {
    if (card.kind === "build") {
      if (mode === "auto") return { tone: "dates", nowLabel: "on", text: `Follows Epic's: runs on ${card.builds} by itself` };
      if (card.force === mode) return { tone: "on", nowLabel: "forced on", text: "On now: forced on every build by the event mode" };
      return { tone: "off", text: `Not running: the event mode ${eventModeNames[mode] ?? mode}` };
    }
    if (card.kind === "contentUpdates") {
      const updates = config.contentUpdates?.mode ?? "season";
      return updates === "all" ? { tone: "on", nowLabel: "all on", text: "On now: every update" } : { tone: "dates", text: "Follows Epic's dates on Season 2's replay" };
    }
    if (card.kind === "choice") {
      const { phases, fallback } = choiceOf(card);
      const key = card.choice ?? "meteorStrike";
      const phase = phases.find(([id]) => id === (choiceValue(card, config) ?? fallback)) ?? phases.find(([id]) => id === fallback);
      if (key === "battleBus") {
        return phase[0] === "dates" ? { tone: "dates", text: "Follows Epic's dates: the bus the build's events fly" }
          : { tone: "on", nowLabel: phase[1].toLowerCase(), text: `On now: ${phase[1]}, whatever the events` };
      }
      if (key === "mandalorian") {
        return phase[0] === "off" ? { tone: "off", text: "Off: he isn't on the island" } : { tone: "on", nowLabel: "on", text: `On now: ${phase[1].toLowerCase()}` };
      }
      if (key === "siphon") {
        return phase[0] === "build" ? { tone: "dates", nowLabel: "on", onRanges: [[5046157, 5203069]], text: "Follows Epic's: on in 7.40 and 8.00, off in 8.20 (Update v8.20 took it out of the core modes)" }
          : phase[0] === "on" ? { tone: "on", nowLabel: "on", text: "On now: on 7.40, 8.00 and 8.20" } : { tone: "off", text: "Off" };
      }
      if (key === "spring2019") {
        if (phase[0] === "off") return { tone: "off", text: "Off" };
        if (phase[0] === "on") return { tone: "on", nowLabel: "on", text: "On now: Love Storm on 8.00 and 8.20, Yarrr! on 8.20" };
        return { tone: "dates", nowLabel: "on", text: "Follows Epic's dates on Season 8's replay: Love Storm all season (8.00 and 8.20), Yarrr! from 27 March (8.20)" };
      }
      if (key === "hexsylvania2019") {
        if (phase[0] === "off") return { tone: "off", text: "Off" };
        if (phase[0] === "on") return { tone: "on", nowLabel: "on", text: "On now: Wolfy Business, the Storm King, Bladey Acres and Match Maker on 11.10 and 11.11" };
        return { tone: "dates", nowLabel: "on", text: "Follows Epic's dates on Season 11's replay: Wolfy Business and the Storm King all along, Bladey Acres from 7 November, Match Maker from 14 November; all four on 11.11" };
      }
      if (key === "donutShop") {
        return phase[0] === "on" ? { tone: "on", nowLabel: "on", text: "On now: the Deadpool shop on 12.30 to 12.41" } : { tone: "off", text: "Off: the season's own shop" };
      }
      if (key === "fortbytes") {
        return phase[0] === "all" ? { tone: "on", nowLabel: "all unlocked", text: "On now: every Fortbyte challenge at the next login" }
          : { tone: "dates", nowLabel: "on", text: "Follows Epic's dates: each Fortbyte on its day of Season 9's replay" };
      }
      if (key === "unvaultedItem") {
        return phase[0] === "vote" ? { tone: "dates", text: "Follows the vote: the first 8.51 server's winner, the Drum Gun until one reports" }
          : { tone: "on", nowLabel: phase[1].toLowerCase(), text: `On now: ${phase[1]}, whatever the vote` };
      }
      if (key === "iceKingSnow") {
        return phase[0] === "event" ? { tone: "dates", text: "Follows the storm: Season 7's own snow before it, the island under snow after it" }
          : { tone: "on", nowLabel: phase[1].toLowerCase(), text: `On now: ${phase[1]}, whatever the storm` };
      }
      return { tone: phase[0] === "none" ? "off" : "on", nowLabel: phase[1].toLowerCase(), text: `On now: ${phase[1]}` };
    }
    if (card.kind === "storm") {
      if (!storm || storm.mode === "off" || storm.percent === 0) return { tone: "off", text: "Off" };
      if (storm.mode === "always") return { tone: "on", nowLabel: `${storm.percent}% of matches`, text: `On now: in ${storm.percent}% of 5.40 and 5.41 matches` };
      return storm.inDates ? { tone: "on", nowLabel: `${storm.percent}% of matches`, text: `Follows Epic's dates. On now: in ${storm.percent}% of 5.40 matches` }
        : { tone: "dates", text: "Follows Epic's dates (7 September on Season 5's replay, 5.40 only): off now" };
    }
    if (card.kind === "rocket") {
      const r = rocket ?? { mode: "off", phase: "unscheduled" };
      const prefix = r.mode === "dates" ? (state) => datesPrefix(state) : (state) => state;
      if (r.mode === "off") return { tone: "off", text: "Off: the rocket waits in its lair" };
      if (r.phase === "scheduled") return prefix({ tone: "scheduled", text: "Scheduled: launches {at}", at: r.launch });
      if (r.phase === "countdown") return prefix({ tone: "on", nowLabel: "counting down", text: "On now: counting down to the launch, {at}", at: r.launch });
      if (r.phase === "launching") return prefix({ tone: "on", nowLabel: "launching", text: "On now: the rocket is launching" });
      if (r.phase === "rift") return prefix({ tone: "on", nowLabel: "launched, the sky's crack grows", text: "On now: launched, the sky's crack grows until {at}", at: r.riftEnd });
      if (r.phase === "over") return prefix({ tone: "over", nowLabel: "launched", text: "Over: launched {at}", at: r.launch });
      return { tone: "off", text: "Off" };
    }
    if (card.kind === "oddities") {
      const s4 = season4 ?? { oddities: "off", rifts: [] };
      if (s4.oddities === "off") return { tone: "off", text: "Off: no rifts (switch them one by one under Advanced)" };
      if (mode !== "auto") return { tone: "off", text: "Paused: runs in the Automatic event mode only" };
      const rifts = s4.rifts.filter((rift) => rift.tellAt);
      if (!rifts.length) return { tone: "off", text: s4.oddities === "launch" ? "Waits for the rocket launch" : "Nothing scheduled" };
      const forming = rifts.find((rift) => ms(rift.tellAt) <= nowMs && nowMs < ms(rift.eventAt));
      const done = rifts.filter((rift) => ms(rift.eventAt) <= nowMs).length;
      const next = rifts.flatMap((rift) => [{ label: `rift ${rift.number} forms`, at: rift.tellAt }, { label: `rift ${rift.number} strikes`, at: rift.eventAt }])
        .filter(({ at }) => ms(at) > nowMs).sort((a, b) => ms(a.at) - ms(b.at))[0];
      const then = next ? `. Next: ${next.label}, {at}` : "";
      const result = forming ? { tone: "on", nowLabel: `rift ${forming.number} forming`, text: `On now: rift ${forming.number} is forming (${done} of ${rifts.length} struck)${then}`, at: next?.at ?? null }
        : done && next ? { tone: "on", nowLabel: `${done} of ${rifts.length} rifts struck`, text: `On now: ${done} of ${rifts.length} rifts struck${then}`, at: next.at }
        : next ? { tone: "scheduled", text: `Scheduled: ${next.label}, {at}`, at: next.at }
        : { tone: "over", text: "Over: every rift has struck" };
      return s4.oddities === "dates" ? datesPrefix(result) : s4.oddities === "launch" ? { ...result, text: `After the rocket launch. ${result.text}` } : result;
    }
    // A dated event (events/datedflags.js).
    const event = datedById[card.dated];
    if (!event) return { tone: "off", text: "Off" };
    // A challenge schedule's flag switched by hand is served always or never, whatever the card's times (events/season4flags.js,
    // CoreV2 #1197).
    const own = datedEvent(card.dated);
    const switched = mode === "auto" && own.challenges && own.steps.length === 1 ? season4Settings(config).overrides[season4Flag(own.flag)?.flag] : undefined;
    if (switched === "on") return { tone: "on", nowLabel: "on", text: `On now: ${own.flag} is switched On in the flag switches, whatever the times here` };
    if (switched === "off") return { tone: "off", text: `Off: ${own.flag} is switched Off in the flag switches, whatever the times here (set it to Automatic to follow them)` };
    if (event.mode === "off") {
      return { tone: "off", text: card.id === "butterfly" ? "Off: 6.21 keeps Fortnitemares' Cube Monsters' days (POI0) on; the Butterfly plays only by the flag switches under Advanced" : "Off" };
    }
    if (event.mode === "build" && card.buildText) {
      return mode === "auto" ? { tone: "on", nowLabel: "on", text: card.buildText } : { tone: "off", text: "Paused: runs in the Automatic event mode only" };
    }
    if (event.mode === "build") return { tone: "dates", nowLabel: "on", onRanges: [[4225813, 4240749]], text: "As the build ran it: on in 5.10 (counting down to 7 August on Season 5's replay), off in 5.21" };
    if (mode !== "auto" && !card.always) return { tone: "off", text: "Paused: runs in the Automatic event mode only" };
    // The Butterfly held before the event (Core-Backend #354): the map's pre-event state, with 6.21's Fortnitemares modes.
    if (event.mode === "before") {
      if (card.id === "iceKing") {
        return { tone: "on", nowLabel: "before the event", text: "On now: before the event: the ice sphere over Polar Peak and the normal Solo, Duos and Squads; the storm waits for Start now, a time or Epic's dates" };
      }
      return { tone: "on", nowLabel: "before the event", text: "On now: the map before the event (Fortnitemares' Cube Monsters' days, POI0), and the Fortnitemares modes back with it; the Butterfly doesn't play" };
    }
    const state = stepsState(event.steps.map((step) => ({ label: step.label, ...(step.current ?? { startAt: null, endAt: null }) }))
      .map((step, index) => ({ ...step, startAt: shownAt(datedEvent(card.dated).steps[index], step.startAt) })).filter((step) => step.startAt), nowMs);
    // The End's black hole (events/theend.js): its window holds once the event is over.
    const blackHole = card.blackHole ? theEndBlackHoleWindow(now, theEndBuild, config) : null;
    if (blackHole && state.tone !== "on") {
      return { tone: "on", nowLabel: "the black hole", text: Number.isFinite(blackHole.until) ? "On now: the black hole after the event, until {at}" : "On now: the black hole after the event, until it is turned off",
        at: Number.isFinite(blackHole.until) ? new Date(blackHole.until).toISOString() : null };
    }
    if (card.id === "finalShowdown" && event.mode === "dates") {
      // On Epic's dates 9.41 is always served PCVD (events/finalshowdown.js), whatever the 9.40 steps say.
      const result = datesPrefix(state);
      const after = "9.41 shows the island after the fight (Start now plays the event on 9.40 and 9.41)";
      return state.tone === "on" ? { ...result, text: `${result.text}. On 9.41: ${after}` }
        : { ...result, text: `${result.text}. On 9.41: ${after}`, nowLabel: "the island after the fight", onRanges: [[7609292, 7609292]] };
    }
    return event.mode === "dates" ? datesPrefix(state) : state;
  };

  // The control's modes and the custom pickers' times now.
  const controlOf = (card) => {
    if (card.kind === "build") return { modes: [] };
    if (card.kind === "contentUpdates") return { mode: config.contentUpdates?.mode ?? "season", modes: ["season", "all"] };
    if (card.kind === "choice") {
      const { phases, fallback } = choiceOf(card);
      return { mode: choiceValue(card, config) ?? fallback, modes: phases.map(([id]) => id), labels: Object.fromEntries(phases) };
    }
    if (card.kind === "storm") return { mode: storm?.mode ?? "dates", modes: ["off", "dates", "always"], percent: storm?.percent ?? 10 };
    if (card.kind === "rocket") {
      return { mode: rocket?.mode ?? "off", modes: ["off", "dates", "custom"], now: true, startAt: rocket?.launch ?? rocket?.at ?? null, countdownHours: rocket?.countdownHours ?? 48,
        original: rocket?.original ?? null };
    }
    if (card.kind === "oddities") {
      const rifts = (season4?.rifts ?? []).filter((rift) => rift.tellAt);
      return { mode: season4?.oddities ?? "off", modes: ["off", "dates", "launch", "custom"], now: true, startAt: rifts[0]?.tellAt ?? null, endAt: rifts.at(-1)?.eventAt ?? null };
    }
    const event = datedById[card.dated];
    const own = datedEvent(card.dated);
    const key = event?.steps.find((step) => step.step === card.key);
    const endRef = card.endOfKey ? key : card.endStep ? event?.steps.find((step) => step.step === card.endStep) : null;
    const shown = (step) => step?.current ?? step?.custom ?? step?.dates ?? null;
    return { mode: event?.mode ?? "off", modes: event?.modes ?? ["off", "dates", "custom"], now: true, startAt: shownAt(own?.steps.find(({ id }) => id === card.key), shown(key)?.startAt ?? null),
      endAt: card.endOfKey ? shown(key)?.endAt ?? null : card.endStep ? shown(endRef)?.startAt ?? null : null, steps: own?.steps.length ?? 0 };
  };

  return eventCards.map((card) => {
    const control = controlOf(card);
    const state = blocked && card.kind !== "contentUpdates" && !card.always ? { tone: "off", text: blocked } : stateOf(card);
    return {
      id: card.id, kind: card.kind, name: card.name, builds: card.builds, seasons: card.seasons, about: card.about, ranges: card.ranges,
      flags: card.flags ?? datedEvent(card.dated)?.steps.flatMap((step) => step.flags).filter((flag, index, all) => all.indexOf(flag) === index) ?? [],
      startLabel: card.startLabel ?? null, endLabel: card.endOfKey || card.endStep || card.kind === "oddities" ? card.endLabel : null,
      ...control, modeLabels: Object.fromEntries((control.modes ?? []).map((id) => [id, control.labels?.[id] ?? modeLabels[id] ?? id])),
      // Start now's confirmation when the card has its own, and a second button from soonLeadSeconds on (the Ice King's, the live shows').
      nowConfirm: card.nowConfirm ?? null,
      blackHole: card.blackHole ? (config.theEndBlackHole ?? defaultTheEndBlackHole) : null,
      soon: control.now && card.soonLeadSeconds ? { seconds: card.soonLeadSeconds, label: card.soonLabel, confirm: card.soonConfirm ?? null } : null,
      state, links: links[card.id] ?? []
    };
  });
}

// What players on each build see now: the events on now there, in plain words ("No event" without one).
export function buildsNow(builds, cards, storm) {
  return builds.map(({ version, cl }) => {
    const on = cards.filter((card) => (card.state.onRanges ?? card.ranges).some(([first, last]) => cl >= first && cl <= last))
      .filter((card) => card.kind === "storm" ? storm?.builds?.[cl] === true : card.state.nowLabel)
      .map((card) => (card.kind === "build" || card.state.nowLabel === "on" ? card.name : `${card.name}: ${card.state.nowLabel}`));
    return { version, cl, sees: on.length ? on.join(" · ") : "No event: the base game" };
  });
}

// The one control as the stores' settings: {event, mode, startAt?, endAt?, countdownHours?, percent?} to an events config
// patch ({rocketLaunch}, {season4Flags}, {datedFlags}, {stormDestruction}, {contentUpdates}, {meteorStrike} or {iceKingSnow}),
// or {error}.
// "now" is the custom mode from now (the key moment now, or nowLeadSeconds on), and "soon" from soonLeadSeconds on for a
// card that has it (the Ice King's and the live shows' Start in 5 minutes). The current events config fills a custom mode chosen without
// times with the ones it has.
export function scheduleEventPatch(body, config = {}, now = new Date()) {
  const card = eventCard(body?.event);
  if (!card || card.kind === "build") return { error: `event must be one of ${eventCards.filter(({ kind }) => kind !== "build").map(({ id }) => id).join(", ")}` };
  // The End's black hole after the event (events/theend.js): {event: "theEnd", blackHole: "on" | "off"}, without a mode.
  if (card.blackHole && body.blackHole !== undefined && body.mode === undefined) {
    return ["on", "off"].includes(body.blackHole) ? { patch: { theEndBlackHole: body.blackHole } } : { error: "blackHole must be on or off" };
  }
  const modes = card.kind === "rocket" ? ["off", "dates", "custom", "now"] : card.kind === "oddities" ? ["off", "dates", "launch", "custom", "now"]
    : card.kind === "storm" ? ["off", "dates", "always"] : card.kind === "contentUpdates" ? ["season", "all"] : card.kind === "choice" ? choiceOf(card).phases.map(([id]) => id)
    : [...datedModesOf(datedEvent(card.dated)), "now", ...(card.soonLeadSeconds ? ["soon"] : [])];
  const mode = body.mode;
  if (!modes.includes(mode)) return { error: `mode must be ${modes.join(", ")}` };
  const time = (value) => (value === undefined || value === null || value === "" ? null : typeof value === "string" && !Number.isNaN(Date.parse(value)) ? Date.parse(value) : NaN);
  const fromNow = mode === "now" || mode === "soon";
  const start = fromNow ? now.getTime() + ((mode === "soon" ? card.soonLeadSeconds : card.nowLeadSeconds) ?? 0) * 1000 : time(body.startAt);
  const end = fromNow ? null : time(body.endAt);
  if (Number.isNaN(start) || Number.isNaN(end)) return { error: "startAt and endAt must be dates and times" };
  if (start !== null && end !== null && end <= start) return { error: "The end must be after the start" };
  const iso = (value) => new Date(value).toISOString();

  if (card.kind === "contentUpdates") return { patch: { contentUpdates: { mode } } };
  if (card.kind === "choice" && card.choice === "battleBus") return { patch: { battleBus: { [card.group]: mode } } };
  if (card.kind === "choice") return { patch: { [card.choice ?? "meteorStrike"]: mode } };
  if (card.kind === "storm") {
    const percent = body.percent === undefined ? undefined : Number(body.percent);
    if (percent !== undefined && !(Number.isInteger(percent) && percent >= 0 && percent <= 100)) return { error: "percent must be 0 to 100" };
    return { patch: { stormDestruction: { mode, ...(percent === undefined ? {} : { percent }) } } };
  }
  if (card.kind === "rocket") {
    const hours = body.countdownHours === undefined ? {} : { countdownHours: body.countdownHours };
    if (mode === "off" || mode === "dates") return { patch: { rocketLaunch: { mode, ...hours } } };
    if (start === null) return config.rocketLaunch?.at ? { patch: { rocketLaunch: { mode: "custom", ...hours } } } : { error: "Pick the launch time" };
    return { patch: { rocketLaunch: { mode: "custom", at: iso(start), ...hours } } };
  }
  if (card.kind === "oddities") {
    if (mode !== "custom" && mode !== "now") return { patch: { season4Flags: { oddities: mode } } };
    if (start === null) return config.season4Flags?.schedule?.length ? { patch: { season4Flags: { oddities: "custom" } } } : { error: "Pick when the first rift forms" };
    // Eight rifts a spacing apart, each object going a spacing after its rift forms: the last object at start + 8 spacings.
    const spacingHours = end === null ? 24 : (end - start) / 8 / 3600000;
    const schedule = spacedOdditySchedule({ startAt: iso(start), spacingHours, warningHours: spacingHours });
    if (!schedule) return { error: "The rifts' times must be at most 30 days apart" };
    return { patch: { season4Flags: { oddities: "custom", schedule } } };
  }
  // A dated event: Epic's steps from its key moment, stretched or squeezed to the end when one is given.
  const event = datedEvent(card.dated);
  if (mode !== "custom" && !fromNow) return { patch: { datedFlags: { [event.id]: { mode } } } };
  if (start === null) {
    return validDatedSchedule(event, config.datedFlags?.[event.id]?.schedule ?? [])?.length ? { patch: { datedFlags: { [event.id]: { mode: "custom" } } } }
      : { error: `Pick when ${card.startLabel.toLowerCase()}` };
  }
  const key = event.steps.find(({ id }) => id === card.key);
  const endRef = card.endOfKey ? key.end : card.endStep ? event.steps.find(({ id }) => id === card.endStep).start : null;
  if (end !== null && endRef === null) return { error: `${card.name} takes a start time only` };
  const scale = end === null ? 1 : (end - start) / (endRef - key.start);
  const schedule = shiftedDatedSchedule(event, { startAt: iso(start), step: card.key, scale });
  if (!schedule) return { error: "That end is too near or too far from the start (from a thousandth to ten times Epic's length)" };
  return { patch: { datedFlags: { [event.id]: { mode: "custom", schedule } } } };
}
