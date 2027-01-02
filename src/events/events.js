import { AsyncLocalStorage } from "node:async_hooks";
import { currentBuild } from "../builds/context.js";
import { buildVersions, releasedOn } from "../builds/detect.js";
import { season4Overrides } from "./season4flags.js";

// The seasonal events Core runs. A build runs the event its own update shipped, for as long as it is played: Epic
// switched events on and off from its servers (its event flags and calendar), so which builds run one is Core's choice.
//
// Fortnitemares (Halloween 2017) shipped with 1.8 (CL-3724489) and ran through its patches 1.8.1 (CL-3729133) and
// 1.8.2 (CL-3741772), and 1.9 (CL-3757339), whose notes extend it to 29 November. 1.9.1 (CL-3775276) ended it. Its content waits for EventFlag.Fortnitemares, the only event flag 1.8's paks add (1.7.2's are
// EventFlag.FirstStorm and EventFlag.Horde): the front end's "View Event" button and the event's quest pages
// (HomeScreenNextQuest UpdateButtonBasedOnEventStatus: BorderQuestMapToggle shows when the quest manager's
// IsEventFlagActive("EventFlag.Fortnitemares") or the player holds ProtoEnableQuest).
export const fortnitemares = "EventFlag.Fortnitemares";

// Horde Bash (events/hordebash.js), 1.7's Save the World event, 5 to 26 October 2017: 1.7.2 (CL-3700114) is its last build, as 1.8
// brought Fortnitemares in its place. Its flag is EventFlag.Horde (hordeFlag, below), which 1.7.2's Horde mission alert row and the
// Horde Skill Tree's page ask for, and which 5.0's Road Trip runs again; so the event has a name of its own.
export const hordeBash = "HordeBash";

// The Mutant Storms (events/mutantstorms.js) came back with 1.9.1 (CL-3775276), whose notes end Fortnitemares and
// return them; their content waits for EventFlag.Vindertech, the flag 1.9.1's StormCategory mission alerts require.
// 1.10 (CL-3790078) keeps them (its notes change how their alerts appear, world/theaters.js) under another flag: its
// StormCategory rows require EventFlag.ActiveStorms, and no 1.10 data names EventFlag.Vindertech. So the event is
// named apart from its flags (mutantStorms), each build running it under the flag its own data asks for.
export const mutantStorms = "MutantStorms";

// Battle Royale's 50v50 (events/fiftyfifty.js), the limited-time playlist 1.10 (CL-3790078) shipped: its
// BR_Playlist_50v50 (AthenaCustomPlaylistEvent, PlaylistId 11) requires EventFlag.BR.Allow50v50, and its quest
// (Athena/Items/Quests/Events/Winter2017_50v50) is the event's. 1.9 and 1.9.1 have the playlist's code but no asset or
// quest, and their DefaultGame.ini turns the queue off (UFortGameInstance bBattleRoyaleFiftyFiftyQueueEnabled=false);
// 1.10's turns it on and leaves the rest to the calendar (UFortGlobals b50v50CalenderEventEnabled=true). 1.11
// (CL-3807424) keeps its quest, and its notes fix 50v50's screen ("Improved visibility of the number of players remaining
// on each team in 50v50 mode"), so it runs there too.
export const fiftyFifty = "EventFlag.BR.Allow50v50";

// Survive the Holidays (events/winter2017.js), Save the World's winter event 1.11 (CL-3807424) shipped: "The Fortnite
// Guide to Holiday Survival is here!" Its content waits for EventFlag.Winter2017, the flag 1.11's MiniBossCategory and
// Survival3Day/7DayCategory mission alerts require. Its notes end the Mutant Storms ("With the end of the Mutant Storms
// event, every 1,000 unspent Storm Tickets will be converted to a storm llama", events/stormllamas.js) and keep storms on
// the map without tickets ("Note that while Mutant Storms are also present on the map to provide evolution materials,
// these do not reward event tickets", "You can now complete up to four Mutant Storms per day"): 1.11's StormLowCategory
// rows (quota 4) require EventFlag.PassiveStorms, its StormCategory rows still EventFlag.ActiveStorms, which it doesn't
// run.
export const winter2017 = "EventFlag.Winter2017";
export const passiveStorms = "EventFlag.PassiveStorms";

// Battle Royale's winter lobby (1.11, CL-3807424; Core-Backend #145: "Battle royal does not have the winter background").
// 1.11's LobbyBG_Winter (Items/Events/Shared, LobbyBackgroundTakeoverEvent) puts the lobby in Frontend_Lobby_Winter while
// its RequiredEventTag, EventFlag.LobbyWinterDecor, is on, as LobbyBG_Halloween did with EventFlag.LobbyHalloweenDecor;
// the seasonal event manager takes its flags from the calendar's client-events state (services/fortnite/calendar.js).
// The holiday Battle Bus (BR_Decor_WinterBus's EventFlag.WinterBattleBus) flew all through Season 2's Winterfest, as
// players' 1.11 matches show (CoreV2 #176); the gameserver takes its flags from the same calendar. Its supply drops came
// down gift-wrapped too (BR_Decor_SupplyDropGift's EventFlag.SupplyDropGift, CoreV2 #176). The last winter event,
// BR_Winter_CandyCaneGuns' EventFlag.BR.CandyCaneGuns, changes the match's weapons and is left off (🟡: nothing found
// says when Epic ran it).
export const lobbyWinterDecor = "EventFlag.LobbyWinterDecor";
export const winterBattleBus = "EventFlag.WinterBattleBus";
export const supplyDropGift = "EventFlag.SupplyDropGift";

// 2.1 (CL-3825894, 10 January 2018) keeps all of 1.11's events: its data has the same mission alerts, quests, event
// items and playlists, and its notes end none of them. The next update ended them: 2.2.0's notes end the Battle Royale
// Winter event on 18 January (and remove "the winter theme from the pre-game lobby"), and "The Save the World winter
// event has been extended until January 24".
//
// 2.2 (CL-3841827, 18 January 2018) so runs Save the World's half: Survive the Holidays (its MiniBoss and Survival
// alerts still require EventFlag.Winter2017, its Event Store and Holiday Survival Llamas are 1.11's) and the ticketless
// storms (its StormLowCategory rows still require EventFlag.PassiveStorms), but not Battle Royale's: no winter lobby,
// holiday Battle Bus or gift-wrapped supply drops ("Thank you all for being a part of our 2017 Battle Royale Winter
// event!"). 50v50 stays: 2.2's BR_Playlist_50v50 still waits for EventFlag.BR.Allow50v50, its quest
// (AthenaEvent_FiftyFifty_PlayMatches) is still there, and its notes end only the winter event.
// The Save the World home screen's winter "View Event" tile is this event's: 2.2's HomeScreenNextQuest
// (UpdateButtonBasedOnEventStatus) shows BorderQuestMapToggle while IsEventFlagActive("EventFlag.Winter2017") or the
// player holds ProtoEnableQuest, and the button opens Winter2017_QuestMapWidget (the event's quest map, with
// WinterEvent2017QuestMapTile's WinterQuest_2017 side quests). Survive the Holidays outlived 2.2: Epic's 2.3.0 notes
// (24 January 2018) say "The Save the World Winter event ends on January 25", so 2.2 showed the tile all its life.
//
// 2.3 (CL-3847564, 25 January 2018) ends Survive the Holidays: "The Save the World Winter event ends on January 25" and
// "As the snow from Survive the Holidays melts, the Mutant Storms return!" Its data is 2.2's (the same mission alert
// rows, quests, llamas and playlists: what changed was Epic's servers'), so the return is the storms its StormCategory
// rows wait for, EventFlag.ActiveStorms (1.10's flag), under an event of its own, mutantStorms2018
// (events/mutantstorms.js): "Hydraulic Weapons and Storm Zone Heroes have returned, and are available in the Storm
// Llamas", the first storms' Hydraulic quests and Storm Llama rather than 1.9.1's Vindertech ones. Survive the Holidays
// and its ticketless storms (EventFlag.PassiveStorms, "storms on the map without tickets" while no Mutant Storms ran)
// stop at 2.2 (🟡: 2.3's notes name no ticketless storms), so 2.3's Snowflake Tickets become Holiday Survival Llamas
// (events/winter2017.js). 50v50 stays: 2.3's BR_Playlist_50v50 and its quest are 2.2's, and its notes end no playlist.
//
// 2.4 (CL-3858292, 31 January 2018) runs the same storms: its notes end no event and start none (no Valentine's or
// Lunar New Year: those were 2.5's, and 2.4's data has no flag, quest or llama for them), and its data writes down what
// Epic's servers did on 2.3. Its StormCategory rows are 2.3's (EventFlag.ActiveStorms); its Mini-Boss rows
// (MiniBossCategory, MissionAlert_MiniBoss) wait for a flag of their own, EventFlag.ActiveMiniBosses, in place of
// EventFlag.Winter2017; and its storms have quests of their own (Quests/Events/MutantStorms2018, events/mutantstorms.js).
// So 2.4 runs mutantStorms2018 on both flags. Its General rows now carry the Mini-Boss modifier (MinibossTG) behind
// EventFlag.PassiveMiniBosses, but a General alert is no Mini-Boss one to the game (its category's tag is
// Stat.MissionAlert.General, not the Stat.MissionAlert.MiniBoss the Mini-Boss quest counts, nor MissionAlert.Visual.
// Miniboss), and 2.3's notes say the Mini-Boss alerts replaced the generic ones, so that flag stays off (🟡 Core's
// choice). 50v50 stays: 2.4's BR_Playlist_50v50 and quest are 2.3's, and its notes end no playlist.
//
// 2.4.2 (CL-3870737, 8 February 2018) runs on as 2.4 did: its notes end no event and start none ("For our Save the World
// fans, our new Valentines themed quest starts next week!": the Valentine's event is 2.5's, "Upcoming Releases: Patch
// 2.5.0 - Valentine's Event"), and its data keeps 2.4's flags (its StormCategory rows on EventFlag.ActiveStorms, its
// Mini-Boss rows on EventFlag.ActiveMiniBosses), the storms' quests and the 50v50 playlist. Its data already has the
// Valentine's quests (LoveQuest_2018_Reactive_*) and spring's (SpringQuest_2018_*), but no flag or quest line starts
// them, and its notes don't, so they stay off.
//
// 2.5 (CL-3889387, 13 February 2018) ends the storms and starts Spring It On! (events/spring2018.js): "Mutant Storm and
// Miniboss Mission Alerts are not tied to this event. Both have returned to their lower "passive" levels of activity, and
// neither awards event tickets. Up to 3 Mutant Storms in Stonewood, 10 in other locations. | Quota: 4 per day. Up to 3
// Miniboss Alerts in Stonewood, 6 in other locations. | Quota: 3 per day." Its alert rows are 2.4's: the passive storms
// are its StormLowCategory rows (EventFlag.PassiveStorms, quota 4), the passive Mini-Bosses its General rows, which
// carry the Mini-Boss modifier (MinibossTG) behind EventFlag.PassiveMiniBosses (quota 3); its StormCategory and
// MiniBossCategory rows (EventFlag.ActiveStorms, EventFlag.ActiveMiniBosses) stay off, so mutantStorms2018 ends with
// 2.4.2 and its Storm Tickets become Storm Llamas (events/stormllamas.js). Spring It On! runs on the flags 2.5's home
// screen and quest map look for (HomeScreenNextQuest UpdateButtonBasedOnEventStatus, Spring2018_QuestMapWidget
// RefreshPagesEnabled: IsEventFlagActive of EventFlag.Spring2018Valentines and EventFlag.Spring2018Phase1 to Phase4):
// the Valentine's phase and the first, Lunar New Year's (13 and 16 February; 🟡: Phase2 to Phase4 are left to the later
// updates, as nothing in 2.5's notes starts them). 50v50 stays: 2.5's BR_Playlist_50v50 and quest are 2.4.2's, and its
// notes end no playlist.
//
// 3.0 (CL-3901517, 21 February 2018) runs on as 2.5: its alert rows are 2.5's (the passive storms and Mini-Bosses), and
// Spring It On! continues: "'Spring It On!' event chapter, 'Luck Explosion' unlocks! Ring in the Lunar New Year with
// explosive new quests and activities. Get your Dragon Weapon of choice as the quest line reward." Its quest map
// (Spring2018_QuestMapWidget) shows Luck Explosion's pages (Spring2018_MapPage_02a and _02b) from EventFlag.Spring2018Phase1
// with Love Storm's, Brave Beginnings' from Phase2 (3.1's notes: "Spring it On! continues, adding new questline 'Brave
// Beginnings'"), Luck of the Storm's from Phase3 and The Dreaded Clusterhusk's from Phase4, so 3.0 runs
// EventFlag.Spring2018Valentines and Phase1, as 2.5 already did (Core ran Luck Explosion from 2.5, before its notes'
// 3.0). 3.0's data extends the chapter (Reactive_Fountains between the lanterns and the Firework Clusters, then
// EvolveDragonWeapon, KillHusksDragonWeapon and KillMistMonstersDragonWeapon), reached through the quests 2.5's line
// already grants. 50v50 ends with 2.5: 3.0's Athena_GameMode has no playlist class for playlist 11 (events/ltms.js).
//
// 3.1 (CL-3915963, 28 February 2018) runs on as 3.0 (its alert rows and categories are 3.0's) and adds Spring It On!'s
// next chapter: "'Spring it On!' continues, adding new questline 'Brave Beginnings'. ... Join the brave survivor on her
// mission to join in the battle against the storm as a defender." 3.1's Spring2018_QuestMapWidget (RefreshPagesEnabled)
// shows Brave Beginnings' pages (Spring2018_MapPage_03a, _03b, "Spring It On! - Brave Beginnings") from
// EventFlag.Spring2018Phase2, which also keeps Love Storm's and Luck Explosion's (pages 0 to 5), so 3.1 runs Phase2 too.
// Page 03a's first tile is SpringQuest_2018_Reactive_RescueVal, Val's line, which Core already grants from 2.5
// (events/spring2018.js; 🟡: before its notes' 3.1), so the chapter needs no new quest. Phase3 (Luck of the Storm) and
// Phase4 (The Dreaded Clusterhusk) stay off: nothing in 3.1's notes starts them.
export const mutantStorms2018 = "MutantStorms2018";
export const activeMiniBosses = "EventFlag.ActiveMiniBosses";
export const passiveMiniBosses = "EventFlag.PassiveMiniBosses";
export const spring2018 = "Spring2018";
export const spring2018Valentines = "EventFlag.Spring2018Valentines";
export const spring2018Phase1 = "EventFlag.Spring2018Phase1";
export const spring2018Phase2 = "EventFlag.Spring2018Phase2";
// 3.3 (CL-3942182, 15 March 2018): "Next chapter of Spring it On! unlocks - 'Luck of the Storm'." The quest map shows Luck of
// the Storm's pages from EventFlag.Spring2018Phase3 (3.0's RefreshPagesEnabled, with Phase1, Phase2 and Phase4), so 3.3 runs
// Phase3 too, and Spring It On! (Phase1, Phase2, the passive storms and Mini-Bosses, group missions) runs on as 3.2's. Its
// line starts at SpringQuest_2018_Reactive_PotsOfGold (events/spring2018.js), which leads through the clovers and the
// Leprechaun traps to the Pub quest (an Epic Leprechaun survivor and a choice of three Legendary St. Patrick's heroes, in
// 3.2's data already). Phase4 (The Dreaded Clusterhusk) stays off: nothing in 3.3's notes starts it.
export const spring2018Phase3 = "EventFlag.Spring2018Phase3";
// 3.2 (CL-3935073): "Every Group Mission now has a Mission Alert that awards Firecracker Tickets." 3.2's MissionAlerts
// adds MissionAlert_GroupMissionCategory_01-04 (category GroupMissionCategory, loot tier group MissionAlert_GroupMission,
// tile difficulty 5-11, 12-21, 22-31, 32-50), which require EventFlag.GroupMission; 3.1's data has no such row or flag
// (world/theaters.js places them).
export const groupMission = "EventFlag.GroupMission";

// 3.5.1 (CL-4000805, ++Fortnite+Release-3.5, 11 April 2018; Core has no 3.4) ends Spring It On! and runs Into the Storm.
// 3.4's notes closed Spring It On! ("'Spring It On!' comes to a close", The Three Husketeers), and 3.5's paks have no
// Spring2018_QuestMapWidget left: the home screen's event map is IntoTheStorm2018_QuestMapWidget, whose RefreshPagesEnabled
// shows "Into the Storm: Opening Act" (pages 1 to 3) from EventFlag.Storm2018Phase1 and "Into the Storm: Encore" (pages 4
// and 5) from EventFlag.Storm2018Phase2, and HomeScreenNextQuest's UpdateButtonBasedOnEventStatus shows "View Event" while
// either runs. 3.5's notes start the first: "New Questline: Into the Storm: Opening Act", so 3.5.1 runs Storm2018Phase1
// (Phase2, the Encore, was a later update's) and none of Spring It On!'s flags. Its other halves:
// - "Survive the Storm returns!": 3.5's Survival3DayCategory and Survival7DayCategory alert rows (quota 3 and 1, the notes'
//   "Three 3-Day Survivals" and "One 7-Day Survival per 24 hours") require EventFlag.SurviveTheStorm, where 1.11 to 3.3's
//   required EventFlag.Winter2017.
// - "Mutant Storms are more active during this event and award between 100 and 240 Storm Tickets ... Quota: 10 per 24
//   hours": the StormCategory rows (quota 10, EventFlag.ActiveStorms), not the passive StormLowCategory ones
//   (EventFlag.PassiveStorms, quota 4), which stop with 3.3.
// - "Opt-in difficulty boost and group missions do not award tickets during this event": EventFlag.GroupMission (the
//   Firecracker Ticket group mission alerts) stops with 3.3.
// The passive Mini-Bosses (General rows, EventFlag.PassiveMiniBosses) run on: 3.5's notes keep Mini-Boss alerts ("can no
// longer be selected if you have not unlocked the mission"). The event's quests, llama and book pages are
// events/storm2018.js's.
// 3.5.2 (CL-4008490, 19 April 2018) is that later update: Content Update v3.50's "Into the Storm: Encore (Save the World)
// Venture into the storm with Lars ... unlock your choice of one of the new Cyberpunk Heroes". Its paks hold 3.5.1's data
// (the Encore's quests, StormQuest_2018_Hidden_1 to Landmark_Observe, were in 3.5.1's already), so it runs all of 3.5.1's
// flags and Storm2018Phase2 too, which shows the event map's Encore pages.
// 3.6 (CL-4019403, 24 April 2018) runs on as 3.5.2: Into the Storm ran from 11 April to 1 May (the Fortnite Wiki's Into the
// Storm), and 3.6's paks name the same Save the World flags as 3.5.2's, no new one (every EventFlag.* in 3.6's paks:
// MissionAlerts' ActiveMiniBosses, ActiveStorms, Fortnitemares, GroupMission, Horde, PassiveMiniBosses, PassiveStorms and
// SurviveTheStorm; IntoTheStorm2018_QuestMapWidget's, its tile's and HomeScreenNextQuest's Storm2018Phase1 and Phase2;
// Items/Events' BR.Allow50v50, BR.CandyCaneGuns, BR.DisallowDuo/Solo/Squad, LobbyHalloweenDecor, LobbyWinterDecor and
// SupplyDropGift; CCNodePages' Horde. The exe names none: its strings are the manager's, ActiveEventFlags,
// IsEventFlagActive, EventFlagsForcedOn). Season 3's sky and map (the comet, the TVs' static, the meteors) wait for no
// flag: events/meteorstrike.js.
export const storm2018 = "Storm2018";
export const storm2018Phase1 = "EventFlag.Storm2018Phase1";
export const storm2018Phase2 = "EventFlag.Storm2018Phase2";
export const surviveTheStorm = "EventFlag.SurviveTheStorm";
export const activeStorms = "EventFlag.ActiveStorms";

// 4.0 (CL-4039451, 1 May 2018, Season 4) ends Into the Storm and runs Blockbuster (events/blockbuster2018.js): "Blockbuster
// Event - Part 1: Origin Story ... Join Spitfire and Lok as they investigate the comet". Every EventFlag.* in 4.0's paks (a
// byte scan of every uasset, umap, uexp and ini, the Athena umaps whole; the exe and the Dumper-7 SDK name none, only the
// manager's ActiveEventFlags, IsEventFlagActive, EventFlagsForcedOn/OffByHotfix):
// - Save the World: MissionAlerts' ActiveMiniBosses, ActiveStorms, Fortnitemares, GroupMission, Horde, PassiveMiniBosses,
//   PassiveStorms and SurviveTheStorm (3.6's rows, the same categories and quotas); CCNodePages' Horde; and, new,
//   Blockbuster2018Phase1, Phase2 and Phase3 (HomeScreenNextQuest's "View Event", EventQuestMapSideBarData and
//   Blockbuster2018_QuestMapWidget, which shows Part 1's page from Phase1 and Part 2's from Phase2; Phase3 only the side
//   bar). 3.6's Storm2018Phase1 and Phase2 are gone with IntoTheStorm2018_QuestMapWidget.
// - Battle Royale and the lobby: Items/Events' BR.Allow50v50, BR.CandyCaneGuns, BR.DisallowDuo/Solo/Squad, SupplyDropGift,
//   LobbyHalloweenDecor and LobbyWinterDecor (3.6's), and, new, LobbySeason4 (Items/Events/Shared/LobbyBG_Season4, a
//   LobbyBackgroundTakeoverEvent: the lobby in Maps/UI/Frontend_Lobby_Season4 while it is on).
// None drives Battle Royale's map: the comet crater and the Hop Rocks are 4.0's map itself (events/meteorstrike.js has
// what the hotfix rows do).
// So 4.0 runs Blockbuster2018Phase1 (Part 2, "A Hero Is Born", came with 30 May's update, the Fortnite Wiki's
// Blockbuster), the Season 4 lobby, and its notes' alerts: "Miniboss Mission Alerts are more common during this event and
// award between 50 and 120 Blockbuster Tickets ... Quota: 10 per day" (MiniBossCategory, EventFlag.ActiveMiniBosses,
// quota 10, in place of the passive General rows) and "Mutant Storm Mission Alerts have returned to normal levels and no
// longer reward event tickets" (StormLowCategory, EventFlag.PassiveStorms; 🟡 the data's quota is 4, the notes say 3).
// Survive the Storm (EventFlag.SurviveTheStorm) ends with Into the Storm.
// 4.1 (CL-4053532, 8 May 2018) runs on as 4.0: its notes ("Infinity Gauntlet Limited Time Mashup", the HackSAW in the
// Weekly Store) start no Save the World event or part, and its quests are 4.0's exactly (gamedata/4053532 changes no
// quest), so Blockbuster stays at Part 1. Every EventFlag.* in 4.1's paks (the same byte scan, 303,609 files): Items/Events'
// BR.Allow50v50, BR.CandyCaneGuns, BR.DisallowDuo/Solo/Squad, SupplyDropGift, LobbyHalloweenDecor, LobbyWinterDecor and
// LobbySeason4; CCNodePages' Horde; HomeScreenNextQuest's, EventQuestMapSideBarData's and Blockbuster2018_QuestMapWidget's
// Blockbuster2018Phase1, Phase2 and Phase3: 4.0's set, no new flag. The mission alert flags (ActiveMiniBosses,
// ActiveStorms, Fortnitemares, GroupMission, PassiveMiniBosses, PassiveStorms, SurviveTheStorm) are gone from the paks only
// because 4.1 cooks DefaultGameData's MissionAlerts out of the client (tools/extractor: its alert rows are 4.0's), and
// the backend still places those alerts, so they run on. So 4.1 serves 4.0's four: Blockbuster2018Phase1 (Phase2, Part 2
// "A Hero Is Born", is 30 May's, two updates on), ActiveMiniBosses, PassiveStorms and LobbySeason4. No flag drives
// Battle Royale's map (events/meteorstrike.js has 4.1's curve rows).
// 4.2 (CL-4072250, 16 May 2018) runs on as 4.1: Update v4.20's notes bring the Perk Recombobulator, its resources in the
// Event Store and the Quad Launcher in the Weekly Store (store/eventstore.js), Elemental Storm Mission Alerts
// (world/theaters.js) and repeatable perk quests, but start no Save the World event part (Blockbuster's Part 2, "A Hero
// Is Born", is 30 May's 4.3). Every EventFlag.* in 4.2's paks (the same byte scan, 305,034 files) is 4.1's set exactly:
// the five BR.* playlist and decor flags, SupplyDropGift, LobbyHalloweenDecor, LobbyWinterDecor, LobbySeason4, Horde and
// Blockbuster2018Phase1 to 3. So 4.2 serves 4.1's four: Blockbuster2018Phase1, ActiveMiniBosses, PassiveStorms and
// LobbySeason4. No flag drives Battle Royale's map (events/meteorstrike.js has 4.2's curve rows).
// 4.2 also runs EventFlag.GroupMission again (Core-Backend #277): its MissionAlerts rows are 4.0's (cooked out of the
// client), whose GroupMissionCategory rows (quota 10, repeatable) wait for that flag, and without it 4.2's group missions
// had no alert. Spring It On!'s Firecracker Tickets are long gone, so outside that event the alert pays the zone's
// evolution materials instead (world/theaters.js). The flag is the MissionAlerts table's, not the client's: no pak
// checks it.
// 4.4.0 (CL-4117433, 12 June 2018), 4.4.1 (CL-4127312, 14 June) and 4.4.2 (CL-4132537, 19 June; 4.4.2's data serves the
// other two, gamedata/read.js laterData): Update v4.40's notes open Save the World's "Blockbuster Part 3: The Cloaked
// Star", and Part 2, "A Hero Is Born", came with 4.3 (30 May, Update v4.30: "Blockbuster returns with part two"), which
// Core skips. Every EventFlag.* in 4.4.2's paks (the same byte scan, 211,927 files of its Battle Royale only archive): Items/
// Events' BR.CandyCaneGuns, SupplyDropGift, LobbyHalloweenDecor, LobbyWinterDecor and LobbySeason4; CCNodePages' Horde;
// Blockbuster2018_QuestMapWidget's, EventQuestMapSideBarData's and HomeScreenNextQuest's Blockbuster2018Phase1, Phase2 and
// Phase3, and EventQuestMapSideBarData's Phase4 (Part 4, 4.5's). 4.2's BR.Allow50v50 and BR.DisallowDuo/Solo/Squad are
// gone with their Items/Events assets. So 4.4 serves Blockbuster2018Phase1 to Phase3 (the quest map shows Part 1's page
// from Phase1 and Part 2's from Phase2; Phase3 is Part 3's), 4.2's group missions, ActiveMiniBosses and PassiveStorms
// (its MissionAlerts rows are still 4.0's, cooked out of the client), and LobbySeason4. No flag drives Battle Royale's
// map (events/meteorstrike.js has 4.4's curve rows).
// 4.5 (CL-4159770, 27 June 2018, and CL-4166199; CL-4166199's data serves both, gamedata/read.js laterData): Update
// v4.50's "Blockbuster Event Part 4 (Save the World): Discover how the quadrilogy ends in the finale of the Blockbuster
// event". Every EventFlag.* in CL-4166199's paks (the same byte scan, 215,808 files of its Battle Royale only archive):
// 4.4.2's (BR.CandyCaneGuns, SupplyDropGift, LobbyHalloweenDecor, LobbyWinterDecor, LobbySeason4, Horde, Blockbuster2018Phase1
// to Phase4, now on Blockbuster2018QuestMap's pages too) and Battle Royale's map's: BP_GeodeScripting's
// BR_S4_Geode_Begin, _Countdown and _Over and BP_Athena_Event_Components' BR_S4_Rift_Growth (the rocket launch, served
// from the calendar by its time: events/rocketlaunch.js), and Athena_OdditiesActors' BR_S4_Oddity_01 to _08 _Tell and
// _Event (the rifts of July 2018: events/season4flags.js, by the admin's choice). So 4.5 serves 4.4's flags and
// Blockbuster2018Phase4 (Part 4: The Finale).
// Every one of Season 4's flags is in events/season4flags.js's catalog, where the admin panel switches each on or off over
// what a build serves by itself (Core-Backend #296).
// 5.0 (CL-4204761, 12 July 2018, and CL-4214610; CL-4214610's data serves both, gamedata/read.js laterData), Season 5:
// "Blockbuster is over and the Road Trip event begins!" Every EventFlag.* in CL-4214610's paks (the same byte scan, 207,626
// files of its Battle Royale only archive): 4.5's Items/Events ones (BR.CandyCaneGuns, SupplyDropGift, LobbyHalloweenDecor,
// LobbyWinterDecor, LobbySeason4), CCNodePages' Horde, EventQuestMapSideBarData's Blockbuster2018Phase1 to Phase4, and,
// new, LobbySeason5 (Items/Events/Shared/LobbyBG_Season5: the lobby in Maps/UI/Frontend_Lobby_Season5) and RoadTrip2018
// (Save the World's Road Trip quest map: RoadTrip2018QuestMap, QuestMapScreen, EventQuestMapSideBarData). 4.5's rocket
// flags (BP_GeodeScripting's BR_S4_Geode_*) and Athena_OdditiesActors' BR_S4_Oddity_* are gone; BP_Athena_Event_Components
// still watches BR_S4_Rift_Growth (the sky's crack), but Season 5 began with the crack gone and rifts on the map, so 5.0
// isn't served it (events/rocketlaunch.js stays 4.5's). So 5.0 serves LobbySeason5, the one flag that changes Battle
// Royale's lobby, and 4.2's group missions and the ticketless storms (its MissionAlerts rows are still 4.0's, cooked out of
// the client). Blockbuster's flags and its Mini-Boss alerts end with 4.5.
// 5.0 also runs Road Trip (roadTrip2018, events/roadtrip2018.js, Core-Backend #298), Update v5.00's "Challenge the Horde is
// back!", on Epic's dates: from 5.0's release (12 July 2018), the build it shipped with. Its flags are RoadTrip2018 (the
// Road Trip quest map's pages) and Horde, which CCNodePages' Horde page (the Horde Skill Tree) and the HordeCategory
// MissionAlerts row (MissionAlert_HordeCategory_01, the Challenge the Horde alerts: world/horde.js) wait for. The event's
// quests, tickets, llama and Event Store go with RoadTrip2018, the horde theater and its alerts with Horde, so the admin
// panel switches each (events/season4flags.js).
// 5.10 (CL-4225813, 24 July 2018, and CL-4240749, Content Update v5.10's of 31 July; CL-4240749's data serves both,
// gamedata/read.js laterData), the Birthday update: "Celebrate #Fortnite1st with friends. Find birthday cake throughout
// the world and earn special cosmetics by completing challenges and quests in-game." Every EventFlag.* in CL-4240749's
// paks (the same byte scan, 236,598 files of its Battle Royale only archive): 5.0's, and, new, Anniversary2018_BR (the
// EventName of Schedule_Birthday2018_BR, the Birthday Challenges: profiles/athena.js), BirthdayBattleBus
// (Items/Events/Athena/BR_Decor_BirthdayBus: "The Battlebus and Supply Drops have been decorated to celebrate
// #Fortnite1st") and SupplyDropBDay (BR_Decor_SupplyDropBDay), served together as the Birthday event (birthday2018; Save
// the World's Birthday quests and llama go with it, events/birthday2018.js), and two of Battle Royale's map,
// BP_Athena_Event_Components' BR_S5_Rift_Shrink and DriveIn_Projector's BR_S5_RiskyReels_Event, which nothing dates
// (🟡), so 5.10 doesn't serve them by itself (events/season4flags.js switches them). The Fortnite Wiki's Fortnite 1st
// Birthday ran from 24 July to 7 August 2018, both modes, Update v5.20's day: so it is 5.10's two builds' own.
// 5.10 keeps 5.0's LobbySeason5, group missions, ticketless storms, Road Trip and Horde ("Birthday Llama ... Cost: 1,000
// Road Trip tickets"; "Gold reward doubled across all Horde reward tiers").
// 5.21 (CL-4288479, Update v5.21, 15 August 2018; Core has no 5.20, Update v5.20 of 7 August, so 5.21 stands for both).
// Every EventFlag.* in its paks (the same byte scan, 223,827 uasset, umap, uexp and ini files of its full install): 5.10's
// seventeen, and, new, Athena_GameplayActors' BR_S5_Oddity_Tomato_Tell and _Event, Tomato Town's rift (the Fortnite Wiki's
// Tomato Town: "A rift started forming on top of Uncle Pete's Pizza Pit" on 15 August, and on 19 August "The rift spits
// out a small stone tomato head statue", Prop_Tomato_Stone), served by those dates on Season 5's replay through the
// calendar (events/tomatorift.js). 5.21 keeps 5.10's LobbySeason5, group missions, ticketless storms, Road Trip and
// Horde (Update v5.20's and v5.21's Weekly Horde Challenges: world/horde.js). The Birthday ended with 5.10 (7 August,
// Update v5.20's day), so 5.21 doesn't serve its three flags by itself. The Cube ("Kevin") isn't 5.21's: the Fortnite
// Wiki's Crack Closure has its lightning strike from 23 August and the Cube appear on 24 August, both Update v5.30's,
// and 5.21's paks hold no cube; the sky's crack stays BR_S5_Rift_Shrink's, which nothing dates (🟡, by its switch).
// 5.30 (CL-4305896, Update v5.30, 23 August 2018). Every EventFlag.* in its paks (the same byte scan, 228,385 files of its
// full install): 5.21's less Anniversary2018_BR (Schedule_Birthday2018_BR is gone) and the Tomato Town rift's two (Update
// v5.30 made Tomato Town Tomato Temple), and, new, the Cube ("Kevin"): BP_Athena_Event_Components' BR_S5_Rift_Corrupt (the
// sky's crack turns purple) and BR_S5_Cube_Lightning (its lightning strikes the hill by Paradise Palms), and
// Athena/Prototype/Blueprints/Cube/CUBE's BR_S5_Cube_Lightning, _TurnOn (the cube appears), _StartMove, _MoveTo1 to _7
// (rolling to its seven runes), _Rune1 to _7 (printing each rune), _MoveToLake and _Lake (Loot Lake): served by the Fortnite
// Wiki's dates on Season 5's replay through the calendar (events/cube.js). 5.30 keeps LobbySeason5, group missions,
// ticketless storms, Road Trip and Horde (Update v5.30's Weekly Horde Challenge 3 and Content Update v5.30's 4:
// world/horde.js); the Birthday's battle bus and supply drop flags stay by switch only.
// 5.40 (CL-4352937, Update v5.40, 6 September 2018; Content Update v5.40's and Update v5.41's items are in its paks).
// Every EventFlag.* in its paks (the same byte scan, 185,685 of its 200,355 files; its pakchunk1000 is on a key of its own
// and isn't read): the Cube's rune legs and runes (CUBE's EventsToBindTo: _MoveTo1 to _8 with _Rune1 to _7; its eighth leg,
// BR_S5_Cube_MoveTo8, is 5.30's _MoveToLake, and Cube_Dest_Scripting's BR_S5_Cube_Destination its _Lake), _TurnOn and
// _StartMove, without 5.30's crack (BR_S5_Rift_Corrupt, BR_S5_Cube_Lightning: it closed on 24 August) or the sky's
// BR_S5_Rift_Shrink; and, new, EventFlag.LTM_Heist, the High Stakes event's (Schedule_LTM_Heist, the High Stakes
// Challenges, with the Getaway LTM: events/highstakes.js), served by its dates on Season 5's replay. Its paks no longer
// name the mission alert flags (ActiveMiniBosses ... GroupMission, PassiveStorms): its install has almost no mission infos
// (cooked server-only), and its alerts are 5.30's (the extractor's fifth argument), so they run on to 5.40 as 5.30's
// data has them, but for EventFlag.GroupMission: Update v5.40's "New Mega Alerts now show up on all group missions"
// (MegaAlertCategory, new in its MissionAlertCategories: gamedata/world.js, world/theaters.js; Core-Backend #317), and a
// tile carries one alert, so 5.40's group missions carry Mega Alerts in place of the group alerts. LobbySeason5, Road
// Trip and Horde (Update v5.40's Weekly Horde Challenge 5, Content Update v5.40's 6 and Update v5.41's 7: world/horde.js)
// run on too.
// 5.41 (CL-4363240, Update v5.41, 18 September 2018). Every EventFlag.* in its paks (the same byte scan, 232,519 of its
// 249,208 files: a full install, its pakchunk1000 again on a key of its own) is 5.40's, name for name: the Cube's legs,
// runes, _MoveTo8 and _Destination, and LTM_Heist. So the Cube and High Stakes run on 5.41 by their dates as on 5.40 (High
// Stakes ended with Update v5.41, 18 September: on Season 5's replay its window is before 5.41's, as the Cube's journey
// on 5.30 runs past it). Its mission infos are back in its paks, but its DefaultGameData still names no MissionAlerts: its
// alerts are 5.40's (5.30's rows), and its MissionAlertCategories keeps MegaAlertCategory, so its group missions carry
// Mega Alerts too. LobbySeason5, Road Trip and Horde (Update v5.41's Weekly Horde Challenge 7: world/horde.js) run on.
// 6.00 (CL-4395664 and CL-4402180, Update v6.00, 27 September 2018; CL-4402180's data serves both, gamedata/read.js
// laterData), Season 6, "Darkness Rises". Every EventFlag.* in CL-4402180's paks (the same byte scan, all 335,787 files of
// its full install, its pakchunk1000 and 1001 read with FModel's dynamic keys): 5.41's less LTM_Heist's and the lobby
// decor's (LobbyHalloweenDecor, LobbyWinterDecor, LobbySeason4), the Cube's legs and runes still in CUBE (and
// Cube_Dest_Scripting's _Destination), and, new, LobbySeason6 (Items/Events/Shared/LobbyBG_Season6: the lobby in
// Maps/UI/Frontend_Lobby_Season6) and Fortnitemares, FortnitemaresPhase1 and Phase2 (the quest map's Fortnitemares pages,
// Update v6.20's event). Its map's floating island (Athena/Prototype/Blueprints/Island/BP_IslandScripting, placed in
// Athena_POI_Foundations) has flags the client's paks don't name: on the server it loads the server-only
// BP_IslandServerOnly, whose EventBindings are the island's calendar events (EventFlag.BR_S6_Island_Rune0 to _Rune7 and
// _MoveTo1 to _MoveTo8), and it replicates the position the active one gives (IslandPosition, CubeletGrowthstage). The
// CL-4402180 client paks lack BP_IslandServerOnly; Core-ServerAssets' CL-4395664 pak has it. Those flags are served by
// Epic's Season 6 dates on Season 6's replay (events/island.js). Season 6 began with
// the Cube risen under the floating island over Leaky Lake, so the Cube's Season 5 flags and High Stakes end with 5.41
// (events/cube.js, events/highstakes.js), Road Trip and Challenge the Horde with Season 5 (roadTrip2018End, 🟡 the Horde's
// end: Update v6.00 names neither), and LobbySeason5 with LobbySeason6. 6.00 serves LobbySeason6 and the ticketless
// storms, and Save the World's Cram Session (events/cramsession2018.js): "Mini-Boss Mission Alerts are active, and up to 10
// can be completed per day", so EventFlag.ActiveMiniBosses (MiniBossCategory, quota 10). Its group missions keep 5.40's
// Mega Alerts (Update v6.00: "MEGA Alerts will now show the correct reward quantities"). Fortnitemares isn't 6.00's (24
// October, Update v6.20's day): by the admin's switch only.
// 6.01 (CL-4417689 and CL-4424678, Update v6.01, 3 October 2018; CL-4424678's data serves both). Every EventFlag.* in
// CL-4424678's paks (the same byte scan, all 336,321 files of its 15 paks; its pakchunk1000 and 1001, Dark Bomber and her
// back bling, read with their keys of the published keychain, store/keychain.json) is 6.00's scan, name for name, less
// BirthdayBattleBus (its Battle Bus item, BBID_BirthdayBus, is gone): the Cube's, Blockbuster's four, Fortnitemares' three,
// Horde, LTM_Heist (Schedule_LTM_Heist is still cooked, as in 6.00), LobbySeason5 and LobbySeason6, RoadTrip2018,
// SupplyDropBDay, SupplyDropGift, BR.CandyCaneGuns and Risky Reels'. Update v6.01 names no event of its own, and its
// Weekly Store runs "during Cram Session" still (store/eventstore.js), so 6.01 serves what 6.00 does: LobbySeason6, the
// ticketless storms and Cram Session's ActiveMiniBosses. Its floating island is 6.00's by the same flags (events/island.js,
// which has what 6.01's BP_IslandScripting changed).
// 6.02 (CL-4442095 and CL-4461277, Update v6.02, 10 October 2018; CL-4461277's data serves both). Every EventFlag.* in
// CL-4461277's paks (the same byte scan, all 337,735 files of the 13 paks that mount; its pakchunk1000 is on a key neither
// FModel's settings nor the published keychain has, and isn't read) is 6.01's scan, name for name: 34 names. Update v6.02
// names no event of its own ("Noble Launcher has returned to the Weekly Store" is Cram Session's Weekly Store still), so
// 6.02 serves what 6.01 does: LobbySeason6, the ticketless storms and Cram Session's ActiveMiniBosses, and the floating
// island by the same flags (events/island.js).
// 6.10 (CL-4464155, CL-4476098 and CL-4480234, Update v6.10, 16 October 2018; CL-4480234's data serves all three). Every
// EventFlag.* in CL-4480234's paks (the same byte scan, all 246,029 uasset, umap, uexp, ini and json files of its 8 paks,
// which all mount) is 6.02's scan, name for name: 34 names. Update v6.10 names no event flag of its own: its Save the World
// "Beta Storms" are a mission alert (MissionAlertCategories' new NewMissionIntroductionCategory, quota 5) whose alert rows
// aren't in the client's files (DefaultGameData still names no MissionAlerts), so none is generated, and Fortnitemares came
// with Update v6.20. So 6.10 serves what 6.02 does: LobbySeason6, the ticketless storms and Cram Session's
// ActiveMiniBosses, and the floating island, whose own BP_IslandServerOnly binds one more flag there, BR_S6_Island_Rune8
// (events/island.js).
// 6.20 (CL-4497486, Update v6.20, 24 October 2018: "Trick or Treat", Fortnitemares). Every EventFlag.* in its paks (the
// same byte scan, all 331,618 uasset, umap, uexp, ini and json files of its 14 paks; its pakchunk1000, Bunnymoon, read with
// its key of the published keychain) is 6.10's scan less BR.CandyCaneGuns (BR_Winter_CandyCaneGuns is gone) and three new
// ones, 36 names:
// - EventFlag.LTM_Fortnitemares: Athena/Items/ChallengeBundleSchedules/LTM/Schedule_FortNitemares's EventName, the
//   Fortnitemares Challenges (profiles/athena.js settleEventSchedules gives the schedule while the flag is served);
// - EventFlag.LobbySeason6Halloween: Items/Events/Shared/LobbyBG_Season6Halloween (Battle Royale's lobby
//   Frontend_Lobby_Season6_B, Save the World's Frontend_Lobby_Season6), EventPriority 3 over LobbySeason6's 2;
// - EventFlag.HalloweenBattleBus: Items/Events/Athena/BR_Decor_HalloweenBus, the Battle Bus as BBID_HalloweenBus.
// Save the World's Fortnitemares pages (QuestMapScreen's EventFlag.Fortnitemares, FortnitemaresQuestMap's and
// EventQuestMapSideBarData's FortnitemaresPhase1 and Phase2) are 6.00's flags still. Update v6.20: "Fortnitemares Part 1 is
// now available! ... Venture into the creepy lands of Hexsylvania and experience the 'Vlad Moon Rising' questline", and
// "Miniboss Mission Alerts have been returned to their normal reward amounts, and once again grant Event Tickets (Candy)
// instead of Gold": Hexsylvania's zone themes, generators and difficulties are back in its paks (6.10's had none), so 6.20
// runs Fortnitemares by its build (fortnitemares: Fortnitemares and FortnitemaresPhase1, Part 1; 🟡 Phase2 is Part 2,
// which the Fortnite Wiki's Fortnitemares 2018 has "released in two parts" after 6.20, so by the admin's switch only),
// ActiveMiniBosses with Candy (fortnitemares2018, world/theaters.js) and Cram Session is over (events/cramsession2018.js).
// Battle Royale's Fortnitemares (the Cube Monsters) is no calendar flag: the scan finds none in its Deimos content (the
// playlists' GameplayMod_DeimosAI, _DeimosMissions, _DeimosRiftDrop and _DeimosDifficulty* mutators, Athena/Deimos's rifts
// and AI director), which the Deimos playlists bring (events/ltms.js fortnitemares2018*). Its lobby, bus and challenges'
// flags are served by the build, with LobbySeason6 (the floating island, events/island.js, keeps 6.10's flags).
// 6.20's island scripting, now read whole: its BP_IslandServerOnly (Core-ServerAssets' CL-4497486 pak, installed beside
// 6.20's paks) lists EventBindings (the island's _MoveTo and _Rune flags), EventBinding1 ["POI0", "POI1"] and EventBinding2
// "EventFlag.BR_S6_Island_Crack", and 6.20's BP_IslandScripting watches only the last two: EventBinding1 with a
// FortAsyncAction_CalendarMultiEventWatcher, whose first event active in a match sets the Leaky Lake's state from its last
// digit (0: the Cube Monsters' days, IsDeimosActive, the house glowing at the Cube; 1: after the Cube), and EventBinding2,
// whose progress (TimeSinceBegin over its whole span) is the Cube's CrackProgress. So 6.20 serves POI0 by itself (the
// island exploded on 24 October, Fortnitemares' first day), and POI1 and the crack by their switches only.
//
// 6.21 (CL-4526925, Update v6.21, 1 November 2018: "Fortnitemares in Battle Royale ends on Sunday, November 4 at 1 PM
// Eastern Time ... be in-match at that time to witness the event"). Every EventFlag.* in its paks (the same byte scan, all
// 204,092 uasset, umap, uexp, ini and json files of its 6 paks; its install has no pakchunk1, and the same tool finds 6.20's
// 36 names in 6.20's 14) is 6.20's 36 and two new ones, 38 names:
// - EventFlag.LTM_LilKevin: Athena/Items/ChallengeBundleSchedules/LTM/Schedule_LTM_LilKevin's EventName, the Lil' Kev
//   challenges (QuestBundle_LTM_LilKevin: play 15 matches, earn 5,000 season XP, outlast 500 opponents; Lil' Kev,
//   BID_147_LilKev, in GB_FortnitemaresChallenges). The Fortnite Wiki's Lil' Kev quotes Epic's tweet of 4 November, the
//   Butterfly's day: "Login anytime before 1PM ET (6PM UTC) Nov 5 to unlock the Lil' Kev challenge pack";
// - EventFlag.Fortnitemares_Part4: BP_HauntedObject_Rework (Fortnitemares' haunted furniture) watches it with a
//   FortAsyncAction_CalendarEventWatcher whose handlers only keep the event's times and close a gate nothing reads.
// Two calendar names that aren't EventFlag.* matter more. 6.21's AFortMission_RiftSpawners (the Cube Monsters' spawners)
// gains RequiredEventFlag, and both Deimos missions (Deimos_Mission_RiftSpawners_Static and _Dynamic) name "POI0": when the
// mission starts, its native EvaluateEventCalendar (0x107D190) asks the game instance's seasonal event manager
// IsEventFlagActive (0x11B8FB0, what UFortSeasonalEventManager::execIsEventFlagActive calls) and, the flag off, clears
// bCalendarAllowsSpawning and shuts the spawners down (0x107C050: every ActiveRiftSpawnerData's encounter ended, the
// AssociatedSupplyDropIDs' SupplyDrop_Deimos stopped). So without POI0 a 6.21 Fortnitemares match has no Cube Monsters.
// 6.21's BP_IslandScripting keeps 6.20's two bindings, adds EventBinding3 (the Cube draining: EventFlag.BR_S6_Island_Drain,
// read from 6.21's server-only BP_IslandServerOnly in Core-ServerAssets' CL-4526925 pak with CUE4Parse) and plays the
// Butterfly: POI1 turning active in a match that began on POI0 runs BP_Butterfly's ButterflySequence (the Cube's flash, the
// In-Between, the Mutator_ButterflyEvent that Athena_GameMode now registers in every match as a core gameplay modifier, the
// DeimosShutoff mission event), and in POI0's last 30 minutes the storm heads for the Butterfly's place
// (Mutator.Butterfly.StormLocation). The admin panel can play it on its time, as Epic did (events/butterfly.js).
// 6.21 serves by itself 6.20's (Fortnitemares and FortnitemaresPhase1, ActiveMiniBosses with Candy, LTM_Fortnitemares,
// LobbySeason6Halloween, HalloweenBattleBus, POI0, PassiveStorms, LobbySeason6), Fortnitemares_Part4 and LTM_LilKevin; POI1,
// the crack and FortnitemaresPhase2 by their switches. FortnitemaresPhase2 stays a switch: 6.21's data holds Part 2's heroes
// (HID_Ninja_019, HID_Outlander_018) and the Candy Corn LMG (SID_Assault_LMG_Halloween), but no Part 2 quest (its
// quests.json is 6.20's but for three rewards), and Update v6.22 (6 November) is the one that says "Jump in and explore
// Fortnitemares Part 2". Epic's POI0 ended and POI1 began at the Butterfly, 4 November 18:00 UTC. By default Core serves POI0
// for as long as 6.21 runs, as its Fortnitemares modes are on by default, and the admin's switches play the Butterfly (POI0
// off and POI1 on, in a running match); the admin panel's Butterfly schedule (events/butterfly.js, off by default) plays it
// on Epic's dates or the admin's time instead, with the Cube's crack and drain before it.
//
// 6.22 (CL-4543176, Update v6.22, 6 November 2018: "Fortnitemares has come to an end in Battle Royale but the storyline
// continues in Save the World. Jump in and explore Fortnitemares Part 2"). Every EventFlag.* in its paks (the same byte
// scan, all 337,490 uasset, umap, uexp, ini and json files of its 13 paks, pakchunk1 and the language paks with them) is
// 6.21's 38 less Fortnitemares_Part4 (BP_HauntedObject_Rework is gone), 37 names, none new. Its BP_IslandScripting is
// 6.21's byte for byte (POI0 and POI1, the crack and the drain); its Cube Monsters' missions (Deimos_Mission_RiftSpawners_
// Static and _Dynamic) set no RequiredEventFlag, so Team Terror's spawners (events/ltms.js teamTerror) run without POI0.
// Its data gives Part 2 its rewards (HalloweenQuest_KillVlad: Sanguine Dusk, Hero:HID_Outlander_018; the fetch quests'
// Candy, the Candy Corn LMG's schematic and a choice of four Fortnitemares heroes), so 6.22 serves FortnitemaresPhase2 (the
// quest map's Part 2 page) by itself, with Part 1's Fortnitemares, FortnitemaresPhase1 and the Mini-Bosses with Candy; and,
// after the Butterfly, the Leaky Lake's POI1 (Epic's state from 4 November 18:00 UTC: a match begins after the Cube, and
// plays no Butterfly). Battle Royale's Fortnitemares is over: its lobby (LobbySeason6Halloween) and bus
// (HalloweenBattleBus) stop at 6.21 and are switches on 6.22, as POI0 is. 🟡 Its challenges (LTM_Fortnitemares, and 6.21's
// LTM_LilKevin) are served on: Update v6.22 doesn't end them, and Team Terror's tag (Athena.Playlist.Deimos.50) is under
// the Athena.Playlist.Deimos their stats count in. LobbySeason6 and PassiveStorms run on.
//
// 6.30 (CL-4573096, Update v6.30, 14 November 2018, and its Content Update of 20 November). Every EventFlag.* in its paks
// (the same byte scan, all 213,874 uasset, umap, uexp, ini and json files of its 9 paks, the two keyed ones with them) is
// 6.22's less EventFlag.Horde, 36 names, none new. Its client paks no longer have the island's scripting
// (Athena/Prototype/Blueprints/Island: BP_IslandScripting, the Butterfly): nothing in them watches POI0, POI1, the crack
// or the drain, so 6.30 serves none of them (🟡 its server-only pak, Core-ServerAssets' CL-4573096, wasn't read). Save
// the World's Fortnitemares is still in its data (Hexsylvania's four zone themes, its 62 quests, Part 2's rewards: its
// quest map watches Fortnitemares, FortnitemaresPhase1 and FortnitemaresPhase2) and Update v6.30 still fixes "Hexylvania
// Takers", so 6.30 serves 6.22's Fortnitemares flags, the Mini-Bosses with Candy and Battle Royale's two challenge
// schedules (🟡 the notes end none of them), LobbySeason6 and PassiveStorms.
//
// 6.31 (CL-4573279, Update v6.31, 27 November 2018). Every EventFlag.* in its paks (the same byte scan, all 372,486
// uasset, umap, uexp, ini and json files of its 15 paks, the keyed pakchunk1000 with them) is 6.30's, the same 36 names,
// none new and none gone. Its Save the World data keeps Fortnitemares (Hexsylvania's zone themes and quests, Part 2's
// rewards) and Update v6.31 ends none of it, so 6.31 serves 6.30's flags (🟡 Epic's end of Save the World's Fortnitemares
// isn't in the notes).
//
// 7.00 (CL-4629139, Update v7.00, 6 December 2018), Season 7. Every EventFlag.* in its paks (the same byte scan, all
// 407,616 uasset, umap, uexp and ini files of its 16 paks, the keyed pakchunk1000 and 1001 with them): 6.31's 36 names less
// none, and two more: EventFlag.LobbySeason7 (Items/Events/Shared/LobbyBG_Season7, a LobbyBackgroundTakeoverEvent of
// EventPriority 3 over LobbyBG_Season6's 2: Battle Royale's lobby is Maps/UI/Frontend_Lobby_Winter_BR and Save the World's
// Frontend_Lobby_Winter2018, the snowy Season 7 lobby of Core-Backend #383's screenshot; 7.10's and 7.20's paks list the same
// four LobbyBG assets, Season 5's to Season 7's, so it is the only Season 7 lobby there) and EventFlag.WinterBattleBus (1.11's
// holiday bus flag, back in the paks). Season 7 ends Season 6's events: 7.00 serves LobbySeason7 (LobbySeason6, Battle
// Royale's Fortnitemares and Lil' Kev challenges, PassiveStorms and Save the World's Fortnitemares and its Mini-Bosses with
// Candy end with 6.31; they still switch by hand, events/season4flags.js), and Save the World's "Season 7 Warmup":
// "Mutant Storm mission alerts are now more numerous, will grant Snowflake Tickets and additional Survivor/Hero/Schematic XP
// when completed, and have a quota of 10 per 24 hour period" (EventFlag.ActiveStorms, the StormCategory rows, quota 10, with
// Snowflake Tickets: world/theaters.js) and "Miniboss mission alerts have returned to normal. Fewer are available on the
// map, quota of 3 per 24 hours, no event tickets" (EventFlag.PassiveMiniBosses). Its Legendary Troll Stash Llama for 1,000
// Snowflake Tickets (CardPack_Jackpot_Winter2018_Tickets, new in its data; store/catalog.js) and the Event Store's Airheart
// (store/eventstore.js) are on sale. The Winter bus and the gift supply drops (SupplyDropGift) aren't 7.00's own (Content Update v7.10's holidays): by
// their switches only.
//
// 7.10 (CL-4667333, Update v7.10, 18 December 2018), Season 7. Every EventFlag.* in its paks (the same byte scan, all
// 320,285 uasset, umap, uexp and ini files its paks mount, the keyed pakchunk1001 to 1015 with them; pakchunk1000's key
// isn't in the keychain): 7.00's less EventFlag.Fortnitemares (Hexsylvania's quest map's) and EventFlag.WinterBattleBus
// (the Winter Bus is a locker item in 7.10, BBID_WinterBus), and two more: EventFlag.LTM_14DaysOfFortnite (the 14 Days
// of Fortnite challenges' schedule and bundle, Schedule_14DaysOfFortnite: events/fourteendays.js serves it on its dates)
// and EventFlag.Frostnite (Save the World's Frostnite: "Frostnite is a new experience in 7.10, testing player's
// survival in a long winter night", served by 7.10 itself). 7.10 keeps 7.00's LobbySeason7 and the Season 7 Warmup's
// alerts (🟡 Update v7.10 ends neither).
//
// 7.20 (CL-4727874, Update v7.20, 15 January 2019), Season 7. Every EventFlag.* in its paks (the same byte scan, the
// 249,959 uasset, umap, uexp and ini files its paks mount, the keyed pakchunk1000, 1002, 1004 and 1005 with them;
// pakchunk1001's and 1003's keys aren't in the keychain): 7.10's and one more, EventFlag.LTM_WinterDeimos (the Ice Storm
// Challenges' schedule and bundle, Schedule_WinterDeimos: events/icestorm.js serves it on its dates). 7.20 keeps 7.10's
// LobbySeason7, the Season 7 Warmup's alerts and Frostnite (Update v7.20's "Weekly Frostnite Challenge 3"; 🟡 it ends
// none of them); the 14 Days of Fortnite "has ended", by its switch only. Its Ice Storm modes are playlists, not flags
// (events/ltms.js).
//
// 7.30 (CL-4834550, Update v7.30, 29 January 2019), Season 7. Every EventFlag.* in its paks (the same byte scan, the
// 445,201 uasset, umap, uexp and ini files its paks mount, the keyed pakchunk1001, 1002, 1004, 1005, 1007 and 1008 with
// them; pakchunk1000's, 1003's and 1006's keys aren't in the keychain): 7.20's and one more, EventFlag.LTE_Festivus (the
// Showtime Challenges' schedule and bundle, Schedule_Festivus: events/festivus.js serves it on its dates). 7.30 keeps
// 7.20's LobbySeason7, the Season 7 Warmup's alerts and Frostnite (Content Update v7.30's "Weekly Frostnite Challenge 6";
// 🟡 Update v7.30 ends none of them); the 14 Days of Fortnite and the Ice Storm Challenges are its switches only.
//
// 7.40 (CL-5046157, Update v7.40, 14 February 2019), Season 7's last. Every EventFlag.* in its paks (the same byte scan,
// the 448,427 uasset, umap, uexp and ini files its paks mount, the keyed pakchunk1003 and 1004 with them; pakchunk1000's,
// 1001's and 1002's keys aren't in the keychain): 7.30's and one more, EventFlag.LTE_S7_OverTime (the Overtime Challenges'
// schedule and bundle, Season7_OT_Schedule: events/overtime.js serves it on its dates). 7.40 keeps 7.30's LobbySeason7, the
// Season 7 Warmup's alerts and Frostnite (Content Update v7.40's "Frostnite Weekly Challenge 8: Final Frost"; 🟡 Update
// v7.40 ends none of them); the 14 Days of Fortnite, the Ice Storm Challenges and the Showtime Challenges are its switches
// only. Its map's other events are plain calendar names (below): the Block's slab1 and slab2, the earthquakes' EQ, EQ2
// and EQH and the Wailing Woods' heat, HP and HP1 (events/s8leadup.js).
//
// 8.00 (CL-5203069, Update v8.00, 28 February 2019), Season 8's first. Every EventFlag.* in its paks (the same byte
// scan, the 498,353 files its paks mount; pakchunk1000's and 1002's keys aren't in the keychain): 7.40's and two more,
// EventFlag.LobbySeason8 (Items/Events/Shared/LobbyBG_Season8, the lobby background takeover that puts the frontend
// lobby in Maps/UI/Frontend_Lobby_Season8_B; without the flag the lobby has no background at all) and
// EventFlag.Spring2019 (Save the World's Spring 2019 quest map: QuestMap2's Spring2019QuestMap). 8.00 serves
// LobbySeason8, Spring 2019's Love Storm (events/spring2019.js) and nothing of 7.40's season: the Season 7 lobby, the
// Season 7 Warmup's alerts, Frostnite, the 14 Days of Fortnite, the Ice Storm and Showtime Challenges and the Overtime
// Challenges all end with 7.40 (their flags are still cooked into 8.00's paks, unused). Its map's plain calendar names
// are 7.40's (the Block's slabs, the earthquakes' EQ, EQ2 and EQH, the Wailing Woods' HP and HP1).
//
// 8.30 (CL-5793395, Update v8.30, 10 April 2019). Every EventFlag.* in its paks (the same byte scan, 509,020 files; the
// keychain opens all its keyed paks but 1001): 8.20's and one more, EventFlag.LTE_BootyBay, Buccaneer's Bounty's
// challenges (events/buccaneersbounty.js). It serves 8.20's: LobbySeason8, Spring 2019's Love Storm and Yarrr!, and High
// Stakes by its dates. Its Block watches slab1 to slab3 as 8.20's (events/block.js).
//
// 8.40 (CL-6005771, Update v8.40, 17 April 2019). Every EventFlag.* in its paks (the same byte scan, 515,808 files; the
// keychain opens all its keyed paks but 1002): 8.30's and two more, EventFlag.LTM_Goose, the Air Royale Challenges
// (events/airroyale.js), and EventFlag.BR_S5_RiskyReels_Event, which only a new Risky Reels poster deco names (the Block's
// Season 5 flag, not an 8.40 event; not served). It serves 8.30's: LobbySeason8, Spring 2019's Love Storm and Yarrr!, and
// High Stakes and Buccaneer's Bounty by their dates. Its Block is 8.30's (events/block.js).
//
// 8.50 (CL-6058028, Update v8.50, 25 April 2019). Every EventFlag.* in its paks (the same byte scan, 524,750 files; the
// keychain opens all its keyed paks, 1000 to 1011, but 1003): 8.40's and two more, EventFlag.LTM_Ashton, the Endgame
// Challenges (events/endgame.js), and EventFlag.LTE_S8_ExtraCredit, which no schedule names (Season8_ExtraCredit_Schedule,
// Season 8's Overtime Challenges of 3 to 8 May 2019, Update v8.51's days, names only CalendarEvent_Season8_ExtraCredit;
// not served). It serves 8.40's: LobbySeason8, Spring 2019's Love Storm and Yarrr!, and High Stakes, Buccaneer's Bounty
// and Air Royale by their dates. Its Block streams 8_50's two levels (events/block.js).
//
// 8.51 (CL-6165369, Update v8.51, 1 May 2019). Every EventFlag.* in its paks (the same byte scan, 522,988 files; the
// keychain opens all its keyed paks, 1000 to 1009, but 1002) is 8.50's, and so are its CalendarEvent_* names. It serves
// 8.50's: LobbySeason8, Spring 2019's Love Storm and Yarrr!, High Stakes, Buccaneer's Bounty, Air Royale and the Endgame
// Challenges by their dates, and the Season 8 Overtime Challenges (EventFlag.LTE_S8_ExtraCredit, events/extracredit.js),
// whose schedule 8.51 is the first to have when Season 8's replay reaches them. Its own event is the Unvaulting
// (events/unvaulting.js), whose names are plain ones (below). Its Block is 8.50's (events/block.js).
//
// 9.00 (CL-6337466, Update v9.00, 9 May 2019), Season 9's first. Every EventFlag.* and CalendarEvent_* in its paks (the
// same byte scan, 552,950 files; the keychain opens pakchunk1002, not 1000 or 1001) is 8.51's, less EventFlag.Spring2019,
// and six more: EventFlag.LobbySeason9 (Items/Events/Shared/LobbyBG_Season9, Season 9's lobby background; it is also the
// EventName of Season9_Fortbyte_Schedule, whose Fortbytes unlock DaysFromEventStart: events/fortbytes.js),
// EventFlag.LTM_Wax and CalendarEvent_Season9_Wax (Schedule_LTM_Wax, Wick's Bounty's challenges: Update v9.01's LTM, 16 May
// 2019, whose mode and reward cosmetics 9.00's paks don't have; served from 9.01, events/wicksbounty.js), and Save the World's EventFlag.Season9 and EventFlag.Season9.Phase1
// (QuestMapData's "TALES OF BEYOND" callout and QuestMap2's Season9AQuestMap, events/talesofbeyond.js), and EventFlag.Outpost
// (QuestMapData's Wargames callout, events/wargames.js). It serves LobbySeason9, Tales of Beyond's two flags,
// EventFlag.Outpost and nothing of Season 8's: its lobby, Spring 2019 (QuestMapData has no Spring2019QuestMap any more),
// the Season 8 challenges' events and the Unvaulting end with 8.51. Neo Tilted, Mega Mall and the Slipstreams are 9.00's map itself: no calendar name gates them.
//
// 9.01 (CL-6428087): its EventFlag.* and CalendarEvent_* names are 9.00's (events/wicksbounty.js serves LTM_Wax). 9.10
// (CL-6639283; CL-6573057 plays on its data): 9.01's 61 (the same byte scan, 559,480 files; the keychain opens all its keyed
// paks but pakchunk1005) and two more, EventFlag.LTM_Vigilante and CalendarEvent_Season9_Vigilante
// (BundleSchedule_Event_VigilanteBoard, the Downtown Drop Challenges: events/downtowndrop.js). Season 9's lobby, Wargames
// and Tales of Beyond run on; Hot Spots and their Loot Carriers are 9.10's map and playlists, no calendar name.
//
// 9.20 (CL-6822798, Update v9.20, 6 June 2019): 9.10's 63 (the same byte scan, 610,136 files; the keychain opens all its
// keyed paks but pakchunk1008 and 1012) less EventFlag.Season9, which its QuestMapScreen no longer names, and three more:
// EventFlag.Season9.Phase2 (QuestMap2's Season9BQuestMap and Season9SciFiQuestData, "BEYOND THE STELLAR HORIZON": Update
// v9.20's quest line, events/talesofbeyond.js), and EventFlag.LTM_Mash and CalendarEvent_Season9_Mash (Schedule_LTM_Mash,
// Horde Rush's challenges: Update v9.21's LTM, 13 June 2019 by the Fortnite Wiki, not 9.20's, so not served). Season 9's
// lobby, Wargames and Tales of Beyond run on; EventQuestMapSideBarData shows Tales of Beyond's row on Phase1 or Phase2.
//
// 9.21 (CL-6922310, Update v9.21, 12 June 2019): 9.20's 65 names, no more and none fewer (the same byte scan, 582,067
// files; the keychain opens all its keyed paks but pakchunk1007 and 1010). Season 9's lobby, Wargames, Tales of Beyond
// and Beyond the Stellar Horizon run on, and EventFlag.LTM_Mash and CalendarEvent_Season9_Mash (Schedule_LTM_Mash) are now
// the build's own: the Horde Rush Challenges, served by their dates (events/horderush.js).
//
// 9.30 (CL-7095426, Update v9.30, 18 June 2019): 9.21's 65 names (the same byte scan; the keychain opens all its keyed paks
// but pakchunk1011) and sixteen more, all its content updates' 14 Days of Summer (events/fourteendayssummer.js):
// EventFlag.LTM_14DaysOfSummer and CalendarEvent_Season9_14DaysOfSummer (Schedule_14DaysOfSummer and its bundle), and
// EventFlag.Unvaulting.Day1 to Day14 (Balance/ItemsForEventMapping: the day's unvaulted weapon in the loot, and a map
// sublevel each). Season 9's lobby, Wargames, Tales of Beyond and Beyond the Stellar Horizon run on.
//
// 9.40 (CL-7315705, Update v9.40, 17 July 2019): 9.30's 81 names (the same byte scan, 597,952 files; the keychain opens
// all its keyed paks but pakchunk1002) and seven more: EventFlag.Jetpack (Balance/ItemsForEventMapping: the Jetpack in the
// loot, the Fortnite Wiki's "July 20th 2019: Temporarily unvaulted ... after The Final Showdown", events/datedflags.js
// jetpack940), and Update v9.41's, which 9.40's paks already hold: EventFlag.LTE_S9_Overtime and
// CalendarEvent_Season9_Overtime (Season9_OT_Schedule, the wiki's "available from July 23rd 2019"),
// EventFlag.Anniversary2019_BR and CalendarEvent_Anniversary2019_BR (Schedule_Birthday2019_BR, "from July 25th 2019"),
// EventFlag.BirthdayBattleBus2nd and EventFlag.WorldCupBattleBus (Items/Events/Athena/BR_Decor_BirthdayBus_2nd and
// BR_Decor_WorldCupBus). Update v9.41 came out on 23 July 2019, so Epic served those on 9.41, not 9.40: they aren't
// served here (as 8.50 doesn't serve 8.51's Overtime Challenges, events/extracredit.js). Season 9's lobby, Wargames, Tales
// of Beyond and Beyond the Stellar Horizon run on, and Save the World's 2nd Birthday (birthday2019) is 9.40's own.
//
// 9.41 (CL-7609292, Update v9.41, 23 July 2019): 9.40's 88 names exactly (the same byte scan, 594,444 files; the keychain
// opens all its keyed paks but pakchunk1001). Epic served Update v9.41's four from it: the Season 9 Overtime Challenges
// (events/overtime941.js), the 2nd Birthday's challenges and cakes and the two Battle Bus decors (events/birthday941.js), on
// their dates; the Jetpack is vaulted again (9.40's alone). Season 9's lobby, Wargames, Tales of Beyond, Beyond the Stellar
// Horizon and Save the World's 2nd Birthday run on.
//
// 10.00 (CL-7704164, Content Update v10.00; CL-7658179, Update v10.00, plays on its data): 94 names (the same byte scan,
// 610,936 files; the keychain opens all its keyed paks but pakchunk1000): 9.41's 88 less Blockbuster2018Phase1 to 4,
// FortnitemaresPhase1 and 2, Outpost, RoadTrip2018 and Spring2019.Phase1 and 2, and 16 more: EventFlag.LobbySeason10
// (Items/Events/Shared/LobbyBG_Season10, Season X's lobby background, served on 10.00), the two Urgent Missions'
// EventFlag.Season10_UrgentMission_1 and _2 with their CalendarEvent_ names (events/seasonx.js), and Save the World's
// EventFlag.Mayday and Mayday.Quests.Phase1 to 10 (Hit the Road: QuestMap2's Season10AQuestData and Mission_Mayday's
// weekly escort, events/hittheroad.js, PongooDev/CoreV2#773). Season X's map names its own changes in
// Athena_POI_Foundations' BP_CalendarDynamicPOISelect actors (events/seasonx.js: Dusty Depot's VLB_1 to VLB_4, Tilted
// Town's RBWW) and the Block's slabs (events/block.js). Season 9's lobby and events end with 9.41.
//
// 10.10 (CL-7955722, Content Update v10.10): 98 names (the same byte scan, 615,831 files; the keychain opens all its keyed
// paks but pakchunk1002): 10.00's 94 and the two new Urgent Missions' EventFlag.Season10_UrgentMission_3 and _4 with their
// CalendarEvent_ names (The Leftovers and Junk Storm, events/seasonx.js). Its Athena_POI_Foundations drops Tilted Town's
// select (RBWW: Tilted Town is the map's own from 10.10) and adds Retail Row's Rift Zone (BP_CalendarDynamicPOISelect_0,
// RBVA); the lab's VLB_1 to VLB_4 are 10.00's. Season X's lobby and Hit the Road run on.
//
// 10.20 (CL-8456527, Content Update v10.20): 105 names (the same byte scan, 638,513 files; the keychain opens all its keyed
// paks but pakchunk1003): 10.10's 98, the Urgent Missions' EventFlag.Season10_UrgentMission_5 and _6 with their
// CalendarEvent_ names (Catastrophic and The Return, events/seasonx.js), EventFlag.S10_Oak with CalendarEvent_Season10_Oak
// (Fortnite X Mayhem's Welcome to Pandora challenges, Season10_Schedule_Event_Oak) and Save the World's
// EventFlag.Season10.Phase2 (QuestMap2's Season10BQuestData, "The Long Road Home", events/longroadhome.js). Its
// Athena_POI_Foundations keeps the lab's selects but drops Retail Row's (RBVA's foundation streams Athena_POI_REC_001_b
// itself: Retail Row is the map's own from 10.20, as Tilted Town from 10.10). Season X's lobby and Hit the Road run on.
//
// 10.30 (CL-8569414, Update v10.30): the same byte scan (641,115 files; the keychain opens all its keyed paks but
// pakchunk1002, 1005, 1010 and 1014) finds 10.20's names and four more: the Urgent Missions' EventFlag.Season10_UrgentMission_7
// with CalendarEvent_Season10_UrgentMission_7 (Summer Slurp, events/seasonx.js) and EventFlag.S10_Mystery with
// CalendarEvent_Season10_Mystery (A Meteoric Rise, Season10_Schedule_MysteryMission). Its Athena_POI_Foundations has
// no lab stage selects (Warehouse_S10's Int_e and Ext_c are the map's own) but one, BP_CalendarDynamicPOI_VLB_Rkt, whose
// RKT_Final turns on Athena_Warehouse_001_5x9_Rkt_a (StartDisabled); Moisty Palms and Greasy Grove have no calendar name.
// Season X's lobby, Hit the Road and The Long Road Home run on.
//
// 10.31 (CL-8723043, Update v10.31): the same byte scan (646,315 files; the keychain opens all its keyed paks but
// pakchunk1001, 1003, 1006 and 1009) finds 10.30's names and four more: the Urgent Missions' EventFlag.Season10_UrgentMission_8
// with CalendarEvent_Season10_UrgentMission_8 (Gothic) and EventFlag.LTE_BlackMonday with CalendarEvent_Season10_BlackMonday
// (Fortnite X Batman's Welcome to Gotham City Challenges, events/seasonx.js). Its Athena_POI_Foundations adds Gotham City's
// select, RBBMS (BP_CalendarDynamicPOISelect_2, over Tilted Town; events/seasonx.js riftZones1031), a name the byte scan
// doesn't list. Season X's lobby, Hit the Road and The Long Road Home run on.
//
// 10.40 (CL-9380822, Update v10.40): the same byte scan (693,716 files; the keychain opens all its keyed paks but
// pakchunk1001) finds 10.31's names and these: the Urgent Missions' EventFlag.Season10_UrgentMission_9 and _10 with their
// CalendarEvent_ names ("Ready or not..." and "Last Stop"), Out of Time's EventFlag.LTE_S10_Overtime with
// CalendarEvent_Season10_Overtime (Season10_OT_Schedule), the Zone Wars Challenges' EventFlag.LTM_ZebraWallet with
// CalendarEvent_Season10_ZebraWallet (BundleSchedule_Event_ZebraWallet), and Save the World's EventFlag.Season10.Phase3
// (QuestMap2's Season10CQuestData, "Timeless", events/longroadhome.js). Its Athena_POI_Foundations drops Gotham City's
// select (LF_Athena_POI_50x53_RBWW streams Athena_POI_City_BM_001 itself: Gotham City is the map's own), keeps the floating
// island's BP_NewIslandScripting (RBFI) and has The End's actors (events/theend.js), names the byte scan doesn't list:
// BP_NightNight_Scripting (NN1, NNL, NN0), BP_Generic_TimerManager (NN1), BP_NightNight_Countdown_Audio (RKT_WRHS_Final)
// and the rocket's two selects (RKT_Final, RKT_WRHS_Final). Season X's lobby, Hit the Road and The Long Road Home run on.
export const ltm14DaysOfFortnite = "EventFlag.LTM_14DaysOfFortnite";
export const ltmWinterDeimos = "EventFlag.LTM_WinterDeimos";
export const lteFestivus = "EventFlag.LTE_Festivus";
export const lteS7Overtime = "EventFlag.LTE_S7_OverTime";
// Save the World's Spring 2019 (events/spring2019.js): EventFlag.Spring2019 and Love Storm's Phase1 on 8.00 to 8.51,
// Yarrr!'s Phase2 on 8.20 to 8.51, each from its update's day on Season 8's replay.
export const spring2019 = "Spring2019";
export const spring2019Flag = "EventFlag.Spring2019";
export const spring2019Phase1 = "EventFlag.Spring2019.Phase1";
export const spring2019Phase2 = "EventFlag.Spring2019.Phase2";
// 8.20's Season 8 High Stakes Challenges (events/highstakes2019.js).
export const ltmHighStakes = "EventFlag.LTM_HighStakes";
// 8.30's Buccaneer's Bounty Challenges (events/buccaneersbounty.js).
export const lteBootyBay = "EventFlag.LTE_BootyBay";
// 8.40's Air Royale Challenges (events/airroyale.js).
export const ltmGoose = "EventFlag.LTM_Goose";
// 8.50's Endgame Challenges (events/endgame.js).
export const ltmAshton = "EventFlag.LTM_Ashton";
// 8.51's Season 8 Overtime Challenges (events/extracredit.js).
export const lteS8ExtraCredit = "EventFlag.LTE_S8_ExtraCredit";
// 9.01's Wick's Bounty Challenges (events/wicksbounty.js).
export const ltmWax = "EventFlag.LTM_Wax";
// 9.10's Downtown Drop Challenges (events/downtowndrop.js).
export const ltmVigilante = "EventFlag.LTM_Vigilante";
// 9.21's Horde Rush Challenges (events/horderush.js).
export const ltmMash = "EventFlag.LTM_Mash";
// 9.30's 14 Days of Summer (events/fourteendayssummer.js): its challenges' flag and each day's unvaulted weapon's.
export const ltm14DaysOfSummer = "EventFlag.LTM_14DaysOfSummer";
export const unvaultingDay = (day) => `EventFlag.Unvaulting.Day${day}`;
// 9.40's Jetpack in the loot (events/datedflags.js jetpack940).
export const jetpackFlag = "EventFlag.Jetpack";
// 9.40's Save the World 2nd Birthday (events/birthday2019.js).
export const birthday2019 = "Birthday2019";
// 13.30's Save the World 3rd Birthday (events/birthday2020.js).
export const birthday2020 = "Birthday2020";
// 9.41's Season 9 Overtime Challenges (events/overtime941.js): QuestBundle_S9_Overtime's CalendarEventTag.
export const lteS9Overtime = "EventFlag.LTE_S9_Overtime";
// 9.41's 2nd Birthday in Battle Royale (events/birthday941.js): Schedule_Birthday2019_BR's EventName, which the Birthday
// Cakes' POI levels and the Birthday Presents' loot also take, and the two Battle Bus decors (Items/Events/Athena's
// BR_Decor_BirthdayBus_2nd and BR_Decor_WorldCupBus).
export const anniversary2019BR = "EventFlag.Anniversary2019_BR";
export const birthdayBattleBus2nd = "EventFlag.BirthdayBattleBus2nd";
export const worldCupBattleBus = "EventFlag.WorldCupBattleBus";
// 14.20's 3rd Birthday (events/birthday1420.js): Schedule_Birthday2020_BR's CalendarEventTag and BR_Decor_BirthdayBus_3rd's; and BR_Decor_BusUpgrade1's,
// the bus Tony Stark improved (events/battlebus.js).
export const anniversary2020BR = "EventFlag.Anniversary2020_BR";
export const birthdayBattleBus3rd = "EventFlag.BirthdayBattleBus3rd";
// 14.40's Fortnitemares challenges (events/midasrevenge.js): Season14_Schedule_Event_Fortnightmares's CalendarEventTag.
export const fortnitemares2020BR = "EventFlag.LTE_Fortnitemares_2020";
export const starkBattleBus = "EventFlag.BusUpgrade1";
// 14.50's BR_Decor_BusUpgrade2's.
export const starkBattleBus2 = "EventFlag.BusUpgrade2";
// 14.60's BR_Decor_BusUpgrade3's.
export const starkBattleBus3 = "EventFlag.BusUpgrade3";
export const frostnite = "EventFlag.Frostnite";
export const frostnite2018 = "Frostnite2018";
export const blockbuster2018 = "Blockbuster2018";
export const blockbuster2018Phase1 = "EventFlag.Blockbuster2018Phase1";
export const blockbuster2018Phase2 = "EventFlag.Blockbuster2018Phase2";
export const blockbuster2018Phase3 = "EventFlag.Blockbuster2018Phase3";
export const blockbuster2018Phase4 = "EventFlag.Blockbuster2018Phase4";
// 12.40 (CL-12837456, Update v12.40, 15 April 2020) brings Blockbuster back (events/blockbuster2018.js): QuestMap2's new
// Blockbuster2018QuestData callout (EventCalloutQuestFlag EventFlag.Blockbuster2018, MI-Blockbuster-2020, shown once
// OutpostQuest_T1_L3 is done) over Blockbuster2018QuestMap's eleven pages (Phase1 to Phase4), and Items/Events/StW's
// LobbyBG_Blockbuster_StW (EventPriority 90, Frontend_Lobby_Season4) on EventFlag.LobbyStW.Blockbuster, which
// LobbyBG_Adventure_StW names as its DisallowedEventTag. Its flag scan has no other new event flag.
// The 2020 run is an event of its own name, so 2018's Blockbuster Tickets, llama, store and Mini-Boss alerts (keyed on
// blockbuster2018) stay 2018's; events/quests.js still counts it as Blockbuster's second run.
export const blockbuster2020 = "Blockbuster2020";
export const blockbuster2018Callout = "EventFlag.Blockbuster2018";
// 16.10's run of both pirates' and Blockbuster's lines and the Dungeons beside Scurvy Shoals (events/spring2019.js, events/dungeons.js).
export const blockbuster2021 = "Blockbuster2021";
export const yarrr2021 = "Yarrr2021";
export const dungeonsSpring2021 = "DungeonsSpring2021";
export const lobbyStwBlockbuster = "EventFlag.LobbyStW.Blockbuster";
export const lobbySeason4 = "EventFlag.LobbySeason4";
export const lobbySeason5 = "EventFlag.LobbySeason5";
export const lobbySeason6 = "EventFlag.LobbySeason6";
export const lobbySeason7 = "EventFlag.LobbySeason7";
// 7.10's holiday decor (CoreV2 #699, events/holidaydecor.js): the RequiredEventTag of Items/Events/Athena's BR_Decor_WinterBus
// (BattleBusOverride BBID_WinterBus, the Winter Bus: B_BattleBus_Winter2018 and the Xmas bus music) and BR_Decor_SupplyDropHoliday
// (SupplyDropOverride AthenaSupplyDrop_Holiday), both AthenaSeasonalDecorEvents, in 7.10's server-assets pak. 7.00's paks name
// EventFlag.WinterBattleBus instead; 7.10's name it nowhere and carry this plain name, as Epic's calendar served it.
export const holidayDecor710 = "TopSecret";
// 7.10's holiday decor on the island (events/holidaydecor.js): the calendar events its BP_CalendarProps watch, HLDY_01 to
// HLDY_07, each in the building and POI levels 7.10's client paks place it in (string lights, wreaths, llama lawn
// ornaments, snowflakes, Christmas trees, floor loot; HLDY_07's four Prop_Athena_Quest_CandyCane are the giant candy canes).
export const holidayDecorProps710 = ["HLDY_01", "HLDY_02", "HLDY_03", "HLDY_04", "HLDY_05", "HLDY_06", "HLDY_07"];
export const lobbySeason8 = "EventFlag.LobbySeason8";
export const lobbySeason9 = "EventFlag.LobbySeason9";
// 10.00's (CL-7704164) Season X lobby: Items/Events/Shared/LobbyBG_Season10's RequiredEventTag, the lobby background.
export const lobbySeason10 = "EventFlag.LobbySeason10";
// 11.00's (CL-9603448) Chapter 2 Season 1 lobby: Items/Events/Shared/LobbyBG_Season11's RequiredEventTag (EventPriority
// 15), Battle Royale's lobby on Maps/UI/Frontend_Lobby_Background and Save the World's on Frontend_Lobby_StW_Season11.
export const lobbySeason11 = "EventFlag.LobbySeason11";
// 12.00's (CL-11556442) Chapter 2 Season 2: Items/Events/StW/LobbyBG_Season12_STW's RequiredEventTag (EventPriority 16, Save
// the World's lobby Frontend_STW_Default_2020). Battle Royale's lobby is still LobbyBG_Season11's (Frontend_Lobby_Background's
// backplate materials end with Season11 and LoveAndWar), so 12.00 serves both. EventFlag.Season12 is the season's own tag:
// Season12_Donut_Schedule's and BundleSchedule_Styles_Paperdoll's CalendarEventTag (the Deadpool challenges, Maya's styles)
// and QuestBundle_S12_Donut_W4 to W6's.
export const lobbySeason12 = "EventFlag.LobbySeason12";
export const season12 = "EventFlag.Season12";
// 12.30 (CL-12624643) moves LobbyBG_Season12_STW to a tag of its own, EventFlag.LobbyStW.Season12 (its flag scan), and keeps
// EventFlag.LobbySeason12 on the Deadpool weeks (QuestBundle_S12_Donut_W5 to W9) and its two new schedules,
// Season12_Schedule_Event_PeelySpy ("Agent Peely's spy license", DaysFromEventStart 43) and Season12_DonutYachtChallenge_Schedule
// (Quest_S12_Donut_YachtChallenge, 46), both in AthenaSeason12's SeasonGrantsToEveryone. Its new EventFlag.Donut and
// EventFlag.DonutBattleBus (BR_Decor_SupplyDropDonut, BR_Decor_DonutBus: Deadpool's supply drops and bus) are served on the days of
// his takeover (events/donutshop.js).
export const lobbyStwSeason12 = "EventFlag.LobbyStW.Season12";
// 13.00's (CL-13649278) Chapter 2 Season 3: EventFlag.LobbySeason13 is Season13_BuildABrella_Schedule's CalendarEventTag (the
// Build-A-Brella challenges, QuestBundle_S13_BuildABrella), the one place 13.00's paks name it (its flag scan). It has no lobby
// background of its own: Battle Royale's lobby is still LobbyBG_Season11's Frontend_Lobby_Background, whose Chapter 2 backplate
// switch has a season13 stage (services/content/pages.js), and Save the World has no Season 13 lobby (LobbyBG_Season12_STW is its
// newest).
export const lobbySeason13 = "EventFlag.LobbySeason13";
// 10.00's Urgent Missions (events/seasonx.js): Athena/Items/ChallengeBundleSchedules/Season10/UrgentMissions'
// Schedule_BR_S10_Daily_Week01 and _Week02, each its bundle's CalendarEventTag with its CalendarEventName.
export const urgentMission1 = "EventFlag.Season10_UrgentMission_1";
export const urgentMission2 = "EventFlag.Season10_UrgentMission_2";
// 10.10's two more (Schedule_BR_S10_Daily_Week03 and _Week04).
export const urgentMission3 = "EventFlag.Season10_UrgentMission_3";
export const urgentMission4 = "EventFlag.Season10_UrgentMission_4";
// 10.20's two more (Schedule_BR_S10_Daily_Week05 and _Week06).
export const urgentMission5 = "EventFlag.Season10_UrgentMission_5";
export const urgentMission6 = "EventFlag.Season10_UrgentMission_6";
// 10.30's one more (Schedule_BR_S10_Daily_Week07).
export const urgentMission7 = "EventFlag.Season10_UrgentMission_7";
// 10.31's one more (Schedule_BR_S10_Daily_Week08).
export const urgentMission8 = "EventFlag.Season10_UrgentMission_8";
// 10.40's two more (Schedule_BR_S10_Daily_Week09 and _Week10).
export const urgentMission9 = "EventFlag.Season10_UrgentMission_9";
export const urgentMission10 = "EventFlag.Season10_UrgentMission_10";
// 10.40's Out of Time Challenges (events/seasonx.js): Season10_OT_Schedule's EventName, Season X's overtime.
export const lteS10Overtime = "EventFlag.LTE_S10_Overtime";
// 10.40's Zone Wars Challenges (events/seasonx.js): BundleSchedule_Event_ZebraWallet's EventName.
export const ltmZebraWallet = "EventFlag.LTM_ZebraWallet";
// 10.31's Welcome to Gotham City Challenges (events/seasonx.js): Season10_Schedule_Event_BlackMonday's EventName, Fortnite X
// Batman's.
export const lteBlackMonday = "EventFlag.LTE_BlackMonday";
// 10.30's A Meteoric Rise (events/seasonx.js): Season10_Schedule_MysteryMission's EventName.
export const s10Mystery = "EventFlag.S10_Mystery";
// 10.20's Welcome to Pandora challenges (events/seasonx.js): Season10_Schedule_Event_Oak's EventName, Fortnite X Mayhem's.
export const s10Oak = "EventFlag.S10_Oak";
// Save the World's Hit the Road (10.00, PongooDev/CoreV2#773, events/hittheroad.js): QuestMap2's Season10AQuestData
// callout (EventCalloutQuestFlag EventFlag.Mayday) and Mission_Mayday's weekly escort (EventFlag.Mayday.Quests.Phase<n>).
export const hitTheRoad = "HitTheRoad";
export const hitTheRoadFlag = "EventFlag.Mayday";
export const hitTheRoad2020 = "HitTheRoad2020";
export const hitTheRoadPhase = (phase) => `EventFlag.Mayday.Quests.Phase${phase}`;
// Save the World's The Long Road Home (10.20, events/longroadhome.js): QuestMap2's Season10BQuestData callout and
// Season10BQuestMap's pages (EventCalloutQuestFlag EventFlag.Season10.Phase2).
export const longRoadHome = "LongRoadHome";
export const season10Phase2 = "EventFlag.Season10.Phase2";
// Save the World's Timeless (10.40, events/longroadhome.js): QuestMap2's Season10CQuestData callout and Season10CQuestMap's
// page (EventCalloutQuestFlag EventFlag.Season10.Phase3).
export const timeless = "Timeless";
// 13.20's Yarrr's Return (events/yarrrsreturn.js): QuestMap2's Season13AQuestData callout and Season13AQuestMap's three pages.
// 13.30's Ventures and their first season, Blasted Badlands (events/ventures.js).
export const ventures = "Ventures";
export const venturesFlag = "EventFlag.Phoenix.RoadTrip";
// 14.10's season, Hexsylvania.
export const hexsylvaniaVentureFlag = "EventFlag.Phoenix.Fortnitemares";
// 14.60's, the third season.
export const winterfestVentureFlag = "EventFlag.Phoenix.Winterfest";
// 15.30's, the fourth.
export const newBeginningsVentureFlag = "EventFlag.Phoenix.NewBeginnings";
// 15.20's Red Willow's Eve (events/ventures.js): QuestMap2's Phoenix_Winter_QuestData callout (EventCalloutQuestFlag), on its three pages too.
export const redWillowsEve = "RedWillowsEve";
export const redWillowsEveFlag = "EventFlag.Phoenix.Winterfest.GhostOfChristmas";
// 15.50's Valor (events/ventures.js): Phoenix_Spring_QuestData's callout.
export const valor = "Valor";
// 16.10's, the fifth (Scurvy Shoals).
export const adventureVentureFlag = "EventFlag.Phoenix.Adventure";
// 16.20's Robo-Ray quests (events/roboray.js). The flag is Core's own name: no calendar event in the paks names them, only their category, LTE_Bot ("Event: Battle Ray-ale").
export const roboRay = "RoboRay";
export const roboRayFlag = "RoboRay2021";
export const valorFlag = "EventFlag.Phoenix.NewBeginnings.SpringTraining";
export const yarrrsReturn = "YarrrsReturn";
export const yarrrsReturnFlag = "EventFlag.YarrrTwo";
export const season10Phase3 = "EventFlag.Season10.Phase3";
// Save the World's The Door to Darkness (11.01, events/doortodarkness.js): QuestMap2's Season11EQuestData callout
// (EventCalloutQuestFlag) and Season11EQuestMap's three pages (QuestEventFlag). It is the only event flag 11.01's paks add;
// Battle Royale's Fortnitemares (the Storm King, its challenges) is 11.10's (below), and 11.01's paks have none of it.
export const doorToDarkness = "DoorToDarkness";
export const season11Fortnitemares1 = "EventFlag.Season11.Fortnitemares.Quests.Phase1";
// Its return on 14.20, on the same flag.
export const doorToDarkness2020 = "DoorToDarkness2020";
// 11.10's Save the World Fortnitemares (events/hexsylvania2019.js): the quest map's Wolfy Business, Bladey Acres and Match Maker
// callouts (Season11BQuestData to Season11DQuestData) and its Storm King one (Season11StormKingQuestData).
export const hexsylvania2019 = "Hexsylvania2019";
export const season11Fortnitemares2 = "EventFlag.Season11.Fortnitemares.Quests.Phase2";
export const season11Fortnitemares3 = "EventFlag.Season11.Fortnitemares.Quests.Phase3";
export const season11Fortnitemares4 = "EventFlag.Season11.Fortnitemares.Quests.Phase4";
export const stormKingLandmark = "EventFlag.StormKing.Landmark";
// 11.20's Dungeons (events/dungeons.js): Season11StarlightQuestData's EventCalloutQuestFlag.
export const dungeons2019 = "Dungeons2019";
export const dungeonsFlag = "EventFlag.Starlight";
// 12.30's Dungeons (events/dungeons.js): QuestMap2's StarlightQuestData callout, EventFlag.Starlight again, from 3 April 2020.
export const dungeons2020 = "Dungeons2020";
export const dungeonsAutumn2020 = "DungeonsAutumn2020";
// 11.30's Save the World winter (events/hollyjollyransom.js, events/frostnite2019.js): QuestMap2's Season11FQuestData callout and
// Season11FQuestMap's two pages (Holly Jolly Ransom), Season11GQuestData's (Season's Hauntings, 11.31's), and
// Season11FrostniteQuestData's Frostnite callout.
export const hollyJollyRansom = "HollyJollyRansom";
export const season11WinterFest1 = "EventFlag.Season11.WinterFest.Quests.Phase1";
export const seasonsHauntings = "SeasonsHauntings";
export const season11WinterFest2 = "EventFlag.Season11.WinterFest.Quests.Phase2";
// 11.40's Misfit Toys (events/misfittoys.js): QuestMap2's Season11HQuestData callout and Season11HQuestMap's two pages.
export const misfitToys = "MisfitToys";
// Season 12's Save the World quest lines (events/season12quests.js): QuestMap2's Season12AQuestData and Season12BQuestData callouts.
export const noDancing = "NoDancing";
export const season12NoDancing = "EventFlag.Season12.NoDancing.Quests";
export const hardKnox = "HardKnox";
export const season12Spies = "EventFlag.Season12.Spies.Quests";
export const season11WinterFest3 = "EventFlag.Season11.WinterFest.Quests.Phase3";
export const frostnite2019 = "Frostnite2019";
export const season11Frostnite = "EventFlag.Season11.Frostnite";
// 11.10's Fortnitemares 2019 in Battle Royale (events/fortnitemares2019.js): HW2019, the calendar name its map's scripts, haunted
// furniture, decorations and jump scares watch; Season11_Schedule_Event_Fortnitemares' and BundleSchedule_Event_Hyena's EventName.
export const halloween2019 = "HW2019";
export const lteFortnitemares2019 = "EventFlag.LTE_Fortnitemares2019";
export const ltmHyena = "EventFlag.LTM_Hyena";
// 11.11's Star Wars ship in the sky (events/starwars2019.js): Columbus_BP_Loader's CalendarEvent.
export const starWarsShip = "COL_01";
// 11.21's Risky Reels works (events/galileo2019.js): BP_CalendarDynamicPOISelect's keys, one POI stage each, and the posters'
// CalendarEventName (Apollo_Galileo_Wall_Poster).
export const galileoRisky = ["GalRisky_001", "GalRisky_002", "GalRisky_003"];
export const galileoPosters = "GALP";
// 11.30's Star Wars event at Risky Reels (events/galileo2019.js): BP_CalendarDynamicPOI_Gal_001's keys in the order it tries
// them (Risky_001, Risky Reels as it was; Gal_004, the finished stage of the event's day), the TIE fighter crash sites'
// (BP_CalendarPOI_Galileo_Ferry_1 to _5: Gal_Crashes, then Gal_Crashes_NoFX), and the Star Wars Challenges' and their feats'
// flags (Season11_Schedule_Event_Galileo, _Galileo_Feats).
export const galileoRiskyReels = "Risky_001";
export const galileoEventStage = "Gal_004";
export const galileoCrashes = "Gal_Crashes";
export const lteGalileo = "EventFlag.LTE_Galileo";
export const lteGalileoFeats = "EventFlag.LTE_Galileo_Feats";
// 11.30's live event, Live at Risky Reels (events/galileo2019.js): BP_Galileo_Script's lead-up (ServerShowPrep reads GALCD)
// and the show CoreV2's FCoreGalileoMeshRoot runs from (GAL, BP_Galileo_Loader's CalendarEvent).
export const galileoLeadUp = "GALCD";
export const galileoShow = "GAL";
// 11.31's Winterfest 2019 (events/winterfest2019.js): the Lodge and its presents (AthenaRewardGraph Winterfest's CalendarEventType,
// GSC_DynamicLevelStreaming), its tree (Frontend_CozyLodge), the frontend's holiday decor (BP_FrontendEventVisiblity), the
// Winterfest Challenges (Season11_Schedule_Event_Winterfest).
export const lteWinterfest = "EventFlag.LTE_WinterFest";
export const winterfestTree = "EventFlag.Winterfest.Tree";
export const holidayDeco = "EventFlag.HolidayDeco";
export const lteWinterfest2019 = "EventFlag.LTE_Winterfest2019";
// 11.31's Winter Bus and holiday supply drops (PongooDev/CoreV2#992): 11.31's Items/Events/Athena keeps 7.10's BR_Decor_WinterBus
// (BBID_WinterBus, B_BattleBus_Winter2018) and BR_Decor_SupplyDropHoliday (AthenaSupplyDrop_Holiday) with the same plain
// RequiredEventTag; v11.31 flew the Christmas bus through Winterfest 2019, so Epic's calendar served it then.
export const winterfestHolidayDecor1131 = holidayDecor710;
// 11.30's XP coins (PongooDev/CoreV2#986): Season11_Schedule_Event_CoinCollect's CalendarEventTag and CalendarEventName
// (QuestBundle_Event_S11_CoinCollectXP, Quest_BR_ItemCollect_Coin_SM_01 to _64, granted with the schedule). The coins
// (BP_ItemCollection_Touch in Apollo_ItemCollect, an always-loaded level of Apollo_Terrain) read the flag as the match's
// playlist is ready: 11.30's and 11.31's blueprint by GetCalendarEventInformation, destroying the coin when it is off;
// 11.40's and 11.50's QuestInteractableComponent by its CalendarEnableEvent. 11.00 to 11.21's paks have none of them.
export const coinCollectXP = "CoinCollectXP";
export const lteCoinCollectXP = "EventFlag.LTE_CoinCollectXP";
export const coinCollectXPCalendarEvent = "CalendarEvent_Season11_CoinCollectXP";
// 11.50's Love and War (events/loveandwar.js): BundleSchedule_Event_Sourdropper's CalendarEventTag, the Search and Destroy
// challenges (in 11.40's paks already, with the Pink Trooper's styles).
export const ltmSourdropper = "EventFlag.LTM_Sourdropper";
// 12.21's (CL-12353830) Spy Games (events/spygames.js): Schedule_LTM_S12_SpyGames' CalendarEventTag, the Spy Games
// challenges (QuestBundle_S12_SpyGames: win, damage and eliminate in an Operation), new in 12.21's paks.
export const lteSpyGames = "EventFlag.LTE_SpyGames";
// 12.21's Awaken Oro (events/oro.js): Season12_Schedule_Event_Oro's CalendarEventTag (QuestBundle_S12_Oro, Oro's Gilded
// Crowbar pickaxe and wrap), new in 12.21's paks.
export const lteOro = "EventFlag.LTE_Oro";
// 12.41's (CL-12905909) Travis Scott's Astronomical (events/astronomical.js), code name Jerky (the CycloneJerky GameFeature
// plugin). BP_Jerky_Loader loads JerkySequenceMap while JLL is on (inner servers load it anyway once the mesh network is ready).
// BP_Jerky_Scripting: JCD01 is the lead-up (the event mutator from its last 120 s, so its end is the show's start); JCH01, once the
// lead-up's timer is 0, runs only the pre-show triggers; JCDCN01's OnEventActive ("JERKY: Event started at: X seconds in.") calls
// StartEvent, the one calendar path that plays Jerky_Master (588.6 s), a late joiner from JCDCN01's TimeSinceBegin up to
// LastSecondToJoin (500 s). The stage's hologram (BP_Countdown_Child_Jerky) counts down on JCD01 to JCD05 and holds ("Beginning
// Soon") on JCH01 to JCH05, one pair a show. Season12_Jerky_Schedule's
// CalendarEventTag, EventFlag.LTE_JerkyChallenges, gives the Astronomical challenges (MissionBundle_S12_Jerky).
export const jerkyLevel = "JLL";
export const jerkyCountdown = (show) => `JCD0${show}`;
export const jerkyShow = (show) => `JCH0${show}`;
export const jerkyEvent = "JCDCN01";
export const lteJerkyChallenges = "EventFlag.LTE_JerkyChallenges";
// 12.61's (CL-13498980) The Device, code name Fritter (the Fritter GameFeature plugin, events/thedevice.js): BP_Fritter_Loader streams
// FritterSequenceLevel while FLL01 is on; BP_Fritter_Script ("Fritter: Playlist data ready. Binding to calendar events") watches
// FCD01 (the lead-up, LeadUpTime 150 s), FCH01 and FSCN01 (the show); The Agency's hologram (BP_Countdown_Child_Fritter, on
// Apollo_POI_Foundations) counts down on FCD01 and holds ("Fully Charged") on FCH01. Its KeyDeliveryCalendarEvent, FKD, isn't served
// (🟡 what it switches on the hologram isn't read).
export const fritterLevel = "FLL01";
export const fritterCountdown = "FCD01";
export const fritterHold = "FCH01";
export const fritterEvent = "FSCN01";
// After the show, BP_Calendar_Agency (12.61) streams the destroyed Agency (LF_Athena_POI_25x25_Agency_FT_b) on every playlist while
// AgnSwp_PE (or Agn_FT_b) is active, and keeps the intact one while neither is; nothing but the calendar drives it.
export const agencySwapAfterDevice = "AgnSwp_PE";
// The lobby's lead-up to The Device, in 12.60's and 12.61's paks alike:
// - FEC01, FEC02 and FEC03, the cables' three phases: FortNavigationVisibilityComponent CalendarEvents on the BP12 hoses
//   (BP_SplineMesh_BP12, S_RiftBeacon_HoseSpline) and cable clamps (S_CableClamp_BP12) in the Battle Pass room
//   (Frontend_BP12_Room_A_Scripting: FEC01 5 clamps and a hose, FEC02 3 clamps and a hose, FEC03 2 clamps and 3 hoses), FEC03 also in
//   the Play tab (Frontend_Lobby_Background: a hose and 2 clamps) and Midas' room (Frontend_BP12_Room_Midas_*: 2 hoses and the
//   device's 3 spotlights). An actor shows while each of its events is in the state it names. Phase 1's and phase 2's hoses are meant
//   to go off at phase 3, and the steam, sparks and a last clamp to come on, but they name "FEC03 - Phase 3", which isn't FEC03:
//   so the earlier phases stay on (each phase's flag stays on with the later ones) and the steam never shows, as Epic shipped it.
// - FLA01 and FLA02, the Doomsday device in Midas' room (B_Fritter_FrontEnd_FX, mesh S_DoomsdayDevice_BP12): on FLA01 turning on it
//   picks its stage by how far through FLA01's window the lobby is (TimeSpanRatio under 0.23 stage 1, 0.56 stage 2, 0.78 stage 3,
//   else 4: more energy on its prongs and core); FLA02 is stage 5, the aftermath (cracked glass; 12.61 adds its aftermath particle).
//   With neither, the device stands dark.
// - FLCD01, the Play tab's countdown (BP_Generic_TimerManager_Lobby in Frontend_Lobby_Background, MPC_Countdown); Midas' desk
//   counts FCD01 (BP_Generic_TimerManager in Frontend_BP12_Room_Midas_Art), as The Agency's hologram does.
export const lobbyCablePhase = (phase) => `FEC0${phase}`;
export const lobbyDeviceStages = "FLA01";
export const lobbyDeviceAftermath = "FLA02";
export const lobbyCountdown = "FLCD01";
// 12.61's water storm after The Device: SafeZoneIndicator (FortniteGame/Content/Athena/SafeZone, 12.61 only; 12.60's has no
// ocean) checks it on the dedicated server once the playlist is ready (PlaylistDataReadyAsync), when AthenaGameData's
// Default.Fritter.SpecialKnock.Default.Active is 1 and the playlist is neither Athena.Playlist.SpecialEvent nor Creative:
// GetCalendarEventInformation("FSGA01") active sets the replicated OceanActive, whose OnRep loads the S12 water wall materials
// (M_SafeZoneSphere_W, M_SafeZoneSphere_W_Outer), the water plane and foam and AmbientAudioBank_Fritter on the clients.
export const waterStormAfterDevice = "FSGA01";
// 12.60's (CL-13315662) Storm the Agency (events/stormtheagency.js): Season12_Schedule_Event_StormTheAgency's CalendarEventTag
// (QuestBundle_Event_S12_StormTheAgency, the Shadow Stalker glider at all five challenges), new in 12.60's paks.
export const lteStormTheAgency = "EventFlag.LTE_StormTheAgency";
// 12.21's faction level cap (CL-12353830): PTID_SpyTeam_01 and _02's LevelCaps are 10, or 18 (CalendarEvent_FactionLTM_MaxLevel,
// EventFlag.LTE_TechRelease_12.20_HF) while that event runs; their PlayerPerkLevels hold perks for levels 1 to 18 only. The "_HF" is
// Update v12.20's (17 March 2020) hotfix that opened levels 11 to 18, so it is on all of 12.21 (12.20's build isn't supported).
export const techRelease1220 = "TechRelease1220";
export const lteTechRelease1220HF = "EventFlag.LTE_TechRelease_12.20_HF";
export const factionLtmMaxLevelCalendarEvent = "CalendarEvent_FactionLTM_MaxLevel";
// 12.30's (CL-12624643): the caps are 26, or 33 with EventFlag.LTE_TechRelease_12.30_HF (12.20_HF is gone from its paks; the
// calendar event's name is the same). 🟡 Its hotfix's day isn't recorded: as 12.21's, it is taken to be on for all of 12.30.
export const techRelease1230 = "TechRelease1230";
export const lteTechRelease1230HF = "EventFlag.LTE_TechRelease_12.30_HF";
// 12.30's Deadpool on The Yacht (CL-12624643, the server-assets pak): the playlists' AdditionalLevelsServerOnly bring
// Apollo_POI_MANG_HDP (Deadpool, BP_MangPlayerPawn_Boss_HDP, and his henchmen on the yacht) and Apollo_POI_MANG_HMW (the
// Box Factory) beside 12.21's Apollo_POI_Yacht_001_MANG (Meowscles). Their BP_MANG_Spawners ask
// UFortKismetLibrary::GetCalendarEventInformation for DPY01 (CheckCalendarEvent): HDP's and HMW's spawn only while it is
// active, Yacht_001's only while it isn't (CalendarEventMustHaveThisAcivitySettingToSpawnHenchmen off). A plain name, no
// "EventFlag." prefix. Deadpool took the yacht with Update v12.30, so it is on for all of 12.30.
export const deadpoolYacht1230 = "DeadpoolYacht1230";
export const deadpoolYachtCalendarEvent = "DPY01";
// 12.50's Party Royale main stage (CL-13137020, PongooDev/CoreV2#1159): the stage screen (Apollo_Papaya's BP_VideoMeshTrigger
// "Papaya2") asks UFortKismetLibrary::GetCalendarEventInformation for GalPromo (CheckCalendarForTime, while AthenaGameData's
// Risky.ShouldPlayCalendarVideo is 1) and plays its stream only while that event is active; it checks once its match is
// ready, then every 10 seconds. A plain name. 🟡 Epic's 12.50 GalPromo timeline isn't recorded: on for all of 12.50, so the
// screen plays the build's own default stream; Epic's live shows from the mesh root (RootPlayVideo) aren't available.
export const partyRoyaleStage1250 = "PartyRoyaleStage1250";
export const partyRoyaleStageCalendarEvent = "GalPromo";
// GalPromo's activeSince. The screen times its plays from it: PlayVideoFromCalendar runs on a timer of
// (1 - Fraction(TimeSinceBegin's minutes / Risky.MinBetweenPlays (0.33))) * MinBetweenPlays * 60 seconds, and
// UKismetMathLibrary::Fraction (12.50 exec 0x46F5860) is A - (float)(int)A. Without an activeSince the event began in year
// 1, the quotient is over 2^31, the cast gives INT_MIN and the time is negative, so K2_SetTimerDelegate sets no timer and
// the screen never plays. On for all of 12.50 (above), so since the build's release.
export function partyRoyaleStageSince(changelist = currentBuild()) {
  const released = releasedOn(String(changelist));
  return released === null ? null : new Date(released).toISOString();
}
// Save the World's Wargames (9.00, PongooDev/CoreV2#655, events/wargames.js): QuestMapData's "WARGAMES" event callout
// (EventCalloutQuestFlag EventFlag.Outpost) and the event's quests.
export const wargames = "Wargames";
export const wargamesFlag = "EventFlag.Outpost";
// 12.00's run of them (events/wargames.js).
export const wargames2020 = "Wargames2020";
// Mild Meadows' (events/wargames.js).
export const wargames2021 = "Wargames2021";
// Save the World's Tales of Beyond (9.00, Core-Backend #435, events/talesofbeyond.js): QuestMapData's "TALES OF BEYOND"
// event callout and Season9AQuestMap's four pages (EventCalloutQuestFlag and every page's QuestEventFlag
// EventFlag.Season9.Phase1), with Season 9's own flag, as Spring 2019's.
export const talesOfBeyond = "TalesOfBeyond";
export const season9Flag = "EventFlag.Season9";
export const season9Phase1 = "EventFlag.Season9.Phase1";
// 9.20's Beyond the Stellar Horizon (events/talesofbeyond.js): Season9SciFiQuestData's callout and Season9BQuestMap's five
// pages, all EventFlag.Season9.Phase2.
export const stellarHorizon = "StellarHorizon";
export const season9Phase2 = "EventFlag.Season9.Phase2";
// 7.00's Save the World Season 7 Warmup (above): the Mutant Storms with Snowflake Tickets, the Mini-Bosses without tickets.
export const season7Warmup2018 = "Season7Warmup2018";
// 6.20's (above): Fortnitemares 2018, its Battle Royale challenges', lobby's and bus's flags and Save the World's quest map.
export const fortnitemares2018 = "Fortnitemares2018";
export const ltmFortnitemares = "EventFlag.LTM_Fortnitemares";
export const lobbySeason6Halloween = "EventFlag.LobbySeason6Halloween";
export const halloweenBattleBus = "EventFlag.HalloweenBattleBus";
export const fortnitemaresPhase1 = "EventFlag.FortnitemaresPhase1";
export const fortnitemaresPhase2 = "EventFlag.FortnitemaresPhase2";
// 14.10's Save the World Fortnitemares (events/fortnitemares2020.js): the same three flags, on the quest map's Fortnitemares pages.
export const fortnitemares2020 = "Fortnitemares2020";
// 14.30's Clip's Nightmare (events/fortnitemares2020.js): QuestMap2's Phoenix_Fall_QuestData callout (EventCalloutQuestFlag).
export const clipsNightmare = "ClipsNightmare";
export const clipsNightmareFlag = "EventFlag.Phoenix.Fortnitemares.Clip";
// 6.20's and 6.21's island scripting's calendar names (above): the Leaky Lake's state (POI0, the Cube Monsters' days; POI1,
// after the Butterfly) and the Cube's cracks; 6.21's Lil' Kev challenges and Fortnitemares' Part 4 flag.
export const islandPoi = (state) => `POI${state}`;
export const islandCrack = "EventFlag.BR_S6_Island_Crack";
// 6.21's third binding (BP_IslandServerOnly's EventBinding3): the Cube draining, a drip each hour (events/butterfly.js).
export const islandDrain = "EventFlag.BR_S6_Island_Drain";
export const ltmLilKevin = "EventFlag.LTM_LilKevin";
export const fortnitemaresPart4 = "EventFlag.Fortnitemares_Part4";
// 6.21's Fortnitemares decor on the island (CoreV2 #718, events/holidaydecor.js fortnitemaresDecorStates): the
// calendar events its BP_CalendarProps watch. 6.21's client map levels place 62 in 60 building and POI levels (among
// them Athena_POI_City_001, _CommunityPark_001, _GolfCourse_001, _DriveIn_001, _Junkyard_001, _Lake_002, _ToiletFactory_001,
// _Diner_001, _RVPark_001 and _RangerOutpost), 61 with an EventName HW_01 to HW_08 (one, in Athena_SUB_5x5_House_a, names
// none and stays empty) and its props (Halloween_Ghost_a to _c, jack-o'-lanterns, gravestones, haunted houses, witches,
// spiders, webs, candy buckets, fog machines); none is a BP_CalendarProps_Progressive, so no progress range matters. The
// ghosts (Building.Type.Prop.Athena.GhostDeco) are Quest_FNM_Destroy_ScavengerHunt_GhostDecos' targets: 139 of them under
// these eight names. A few more stand as plain actors in levels that need no event
// (Athena_POI_FarmStead_HW_002, the _FNM Farmstead barn and field, DurrrBurger_002, McGuffinsBooks).
export const fortnitemaresDecor621 = ["HW_01", "HW_02", "HW_03", "HW_04", "HW_05", "HW_06", "HW_07", "HW_08"];
// Save the World's mission alerts by season (theaters.js): one kind is numerous and gives the season's event tickets, the other passive.
export const mutantStormSeason = "MutantStormSeason";
export const miniBossSeason = "MiniBossSeason";
// 6.00's Save the World mini-event (events/cramsession2018.js).
export const cramSession2018 = "CramSession2018";
// Its second run, on 12.21 (events/cramsession2018.js).
export const cramSession2020 = "CramSession2020";
// Its third, from 30 October 2020 on 14.30.
export const cramSessionAutumn2020 = "CramSessionAutumn2020";
// And of 13 March to 3 April 2021.
export const cramSession2021 = "CramSession2021";
export const roadTrip2018 = "RoadTrip2018";
export const roadTrip2018Flag = "EventFlag.RoadTrip2018";
export const hordeFlag = "EventFlag.Horde";
export const birthday2018 = "Birthday2018";
export const anniversary2018BR = "EventFlag.Anniversary2018_BR";
export const birthdayBattleBus = "EventFlag.BirthdayBattleBus";
export const supplyDropBDay = "EventFlag.SupplyDropBDay";
export const tomatoRiftTell = "EventFlag.BR_S5_Oddity_Tomato_Tell";
export const tomatoRiftEvent = "EventFlag.BR_S5_Oddity_Tomato_Event";
// 5.30's Cube (events/cube.js).
export const riftCorrupt = "EventFlag.BR_S5_Rift_Corrupt";
export const cubeLightning = "EventFlag.BR_S5_Cube_Lightning";
export const cubeTurnOn = "EventFlag.BR_S5_Cube_TurnOn";
export const cubeStartMove = "EventFlag.BR_S5_Cube_StartMove";
export const cubeMoveTo = (rune) => `EventFlag.BR_S5_Cube_MoveTo${rune}`;
export const cubeRune = (rune) => `EventFlag.BR_S5_Cube_Rune${rune}`;
export const cubeMoveToLake = "EventFlag.BR_S5_Cube_MoveToLake";
export const cubeLake = "EventFlag.BR_S5_Cube_Lake";
// 5.40's: the Cube at Loot Lake (Cube_Dest_Scripting; its leg there is cubeMoveTo(8)), and the High Stakes event.
export const cubeDestination = "EventFlag.BR_S5_Cube_Destination";
// 6.00's floating island (BP_IslandServerOnly's EventBindings, events/island.js): rune 0 is Loot Lake.
export const islandRune = (stop) => `EventFlag.BR_S6_Island_Rune${stop}`;
export const islandMoveTo = (stop) => `EventFlag.BR_S6_Island_MoveTo${stop}`;
// 6.31's iceberg (BP_Distant_Fog's FogApproachEvent and FogApproachOverlapEvent, events/distantfog.js): the two names its
// defaults hold, plainly, with no "EventFlag." prefix, because it hands them to a CalendarEventWatcher as strings. 6.31 is
// the only build whose Athena_Background carries SM_Iceberg (6.30's has the floes and the fog, and no iceberg).
export const distantFogApproach = "BR_S6_Approach_03";
export const distantFogOverlap = "BR_S6_Approach_Overlap";
// 6.30's snowstorm: the same blueprint's two names in 6.30's paks (CL-4573096), its own and not 6.31's, so each build
// watches only its pair.
export const distantFogApproach630 = "BR_S6_Approach_01";
export const distantFogOverlap630 = "BR_S6_Approach_02";
// Season 7's The Block (BP_SlabScripting's calendar names, events/block.js): 7.00's R0 (Risky Reels stands) and R1 (the
// Block has landed on it), 7.10's slab1 to slab4 (its four community builds), 7.20's slab1 and slab2 (its two), 7.30's and 7.40's slab1 to slab3 (their two and the blank Block). Plain names with no "EventFlag." prefix:
// the blueprint hands them to a CalendarEventWatcher as strings.
export const blockRiskyReels = "R0";
export const blockLanded = "R1";
export const blockSlab = (number) => `slab${number}`;
// 7.20's Ice King and his Ice Storm (events/icestorm.js has how 7.20 plays it): the calendar names its blueprints hand to a
// CalendarEventWatcher or to UFortKismetLibrary::GetCalendarEventInformation as strings, plain, with no "EventFlag."
// prefix. BP_MooneyLoader (Athena_POI_Foundations) streams the event's levels: LoadLevel MooneyMap (the sphere over Polar
// Peak, the Ice King, BP_MooneyScripting), LoadSequence MooneySequenceMap (the storm's level sequence). BP_MooneyScripting:
// WDK the Ice King showing in the sphere, warning the TVs' weather warning, Countdown and R0 the TVs' countdown to the storm
// (R0 its last five minutes' correction; 7.00's Block used the same name, events/block.js, which 7.20's no longer watches),
// WD0 the sphere's clock (its last 24 hours less 12 minutes), WD1 the last 12 minutes, WD2 the storm itself. SP (storm
// past) is read at a match's start by BP_MooneyScripting (the Ice King's visuals hidden) and BP_SnowSetup (Athena_Terrain:
// the island under snow).
export const iceKingLoadLevel = "LoadLevel";
export const iceKingLoadSequence = "LoadSequence";
export const iceKingVisible = "WDK";
export const iceKingWarning = "warning";
export const iceKingCountdown = "Countdown";
export const iceKingCountdownCheck = "R0";
export const iceKingClock = "WD0";
export const iceKingLeadUp = "WD1";
export const iceKingStorm = "WD2";
export const iceKingStormPast = "SP";
// 7.30's BP_SnowSetup reads SP1 when SP isn't active: the island's storm snow melting, Snow_Amount 1 less SP1's progress
// (its TimeSpanRatio) at a match's start, Season 7's own snow once it is gone (events/icestorm.js iceStormMeltStates).
export const iceStormSnowMelt = "SP1";
// The Ice Legion's spawners (CoreV2 #490): the Ice Storm playlists' W_Deimos_Mission_RiftSpawners_Dynamic (Mutator_DeimosMissions_W)
// has RequiredEventFlag WDSPAWN, the only use of the name in 7.20's paks. AFortMission_RiftSpawners::EvaluateEventCalendar
// (7.20 0x11B0B60) turns the mission's spawners (the Ice Shards its supply drop SupplyDrop_Deimos brings) on while the
// calendar has it and off while it doesn't, again on each OnActiveEventsChanged. At the storm BP_MooneyScripting's
// DeimosTurnOn mission event turns them on (the mission's handler 0x11BD280 -> 0x11C5380), and the calendar has to have
// WDSPAWN from then on or its next change turns them off. Plain, like the event's other names.
export const iceKingIceLegion = "WDSPAWN";
// 7.30's Showtime, Marshmello's concert at Pleasant Park (events/festivus.js has how 7.30 plays it), plain names too:
// FLevel, read by Athena_POI_Foundations' level Blueprint at a match's start (Pleasant Park's field with the stage,
// PleasentParkFestivus, instead of PleasentParkDefault) and watched by BP_FestivusManager in the concert's playlists (its
// sub-level); F0, the countdown to the show (BP_FestivusManager shows it from 29 hours before F0's end); F1, the show.
export const festivusLevel = "FLevel";
export const festivusCountdown = "F0";
export const festivusShow = "F1";
// The lead-up to Season 8 (events/s8leadup.js has how 7.30 and 7.40 play it), plain names: BP_S8LeadupEvents (placed in
// Athena_SP_VFX, 7.30 and 7.40) watches EQ, the earthquakes' tremors spread over its span; 7.40's also reads EQ2 (the
// cracks, by the hours since it began) and EQH (every crack, after EQ2); 7.40's BP_SnowSetup reads HP1 (the Wailing Woods
// burnt through) and else HP (the heat spreading over its span).
export const s8Tremors = "EQ";
export const s8Cracks = "EQ2";
export const s8Cracked = "EQH";
export const s8Heat = "HP";
export const s8Burnt = "HP1";
// 8.51's Unvaulting (events/unvaulting.js has how 8.51 plays it), plain names: BP_SnowScripting (placed in
// Athena_POI_Foundations) watches GWS1 (the countdown to the vault opening, which ends at the event), GWS0 (the event, from
// its start), GWLevel (streams in Next2, the sky above the vault) and reads PGW (after the event: the volcano's ash sky);
// BP_CalendarDynamicPOISelect reads PGW for the eruption's three foundation swaps; BP_SnowAlwaysRelevant streams HappyMap
// (the fifth rune over the volcano) while GW5 is active, and the root's BP_SnowScripting watches GWW5 (its hologram).
export const unvaultingRuneWarmup = "GWW5";
export const unvaultingRune = "GW5";
export const unvaultingCountdown = "GWS1";
export const unvaultingLevel = "GWLevel";
export const unvaultingEvent = "GWS0";
export const unvaultingAfter = "PGW";
// The Final Showdown (9.40 and 9.41; events/finalshowdown.js has how they play it), plain names: Athena_POI_Foundations'
// BP_Generic_TimerManager watches CDTime (the sky platforms' countdown holograms), BP_CattusDoggus_Scripting watches CVD1 (the
// lead-up, which ends at the event), CVDL (streams in DoggusCattus, the fight's level) and CVD0 (the fight, from its start),
// and BP_CatFoundationManager reads PCVD (after the fight: Pressure Plant's foundations as the fight left them).
export const finalShowdownCountdown = "CDTime";
export const finalShowdownLeadUp = "CVD1";
export const finalShowdownLevel = "CVDL";
export const finalShowdownEvent = "CVD0";
export const finalShowdownAfter = "PCVD";
// The End (10.40, events/theend.js has how 10.40 plays it), plain names: Athena_POI_Foundations' BP_NightNight_Scripting
// watches NN1 (the lead-up, which ends at the event), NNL (streams in NightNightSequenceMap, the event's level) and NN0 (the
// event, from its start); BP_Generic_TimerManager counts NN1 down on the rocket's hologram (BP_Countdown_Child_NightNight);
// BP_NightNight_Countdown_Audio sounds Dusty Depot's klaxons while RKT_WRHS_Final runs and the launch warning when it
// ends; the rocket's selects put the finished rocket (RKT_Final: LF_Athena_POI_5x9_VLB_Rkt, Athena_Warehouse_001_5x9_Rkt_a)
// and the open warehouse (RKT_WRHS_Final: LF_Athena_POI_5x9_VLB_Ext_fnl over _Ext_d) on the map.
export const theEndLeadUp = "NN1";
export const theEndLevel = "NNL";
export const theEndEvent = "NN0";
export const theEndRocket = "RKT_Final";
export const theEndKlaxons = "RKT_WRHS_Final";
export const highStakes2018 = "HighStakes2018";
export const ltmHeist = "EventFlag.LTM_Heist";
const build40 = 4039451;
const build41 = 4053532;
const build42 = 4072250;
const build440 = 4117433;
const build442 = 4132537;
const build450 = 4159770;
const build45 = 4166199;
const build500 = 4204761;
const build50 = 4214610;
const build5100 = 4225813;
const build510 = 4240749;
const build521 = 4288479;
const build530 = 4305896;
const build541 = 4363240;
const build6000 = 4395664;
const build610 = 4480234;
const build620 = 4497486;
const build621 = 4526925;
const build622 = 4543176;
const build630 = 4573096;
const build631 = 4573279;
const build700 = 4629139;
const build710 = 4667333;
const build720 = 4727874;
const build730 = 4834550;
const build740 = 5046157;
const build800 = 5203069;
const build820 = 5625478;
const build850 = 6058028;
const build851 = 6165369;
const build900 = 6337466;
const build901 = 6428087;
const build910 = 6639283;
const build920 = 6822798;
const build921 = 6922310;
const build930 = 7095426;
const build940 = 7315705;
const build941 = 7609292;
const build10000 = 7658179;
const build1010 = 7955722;
const build1020 = 8456527;
const build1040 = 9380822;
const build11000 = 9562734;
const build1101 = 9728272;
const build1110 = 9901083;
const build1111 = 10082788;
const build1120 = 10297577;
const build1121 = 10481509;
const build1130 = 10708866;
const build1131 = 10800459;
const build1140 = 11039906;
const build1150 = 11265652;
const build1200 = 11556442;
const build1210 = 11883027;
const build1221 = 12353830;
// 12.30's earlier CL-12493283 (Core-Launcher #32) plays on CL-12624643's data, so 12.30's ranges start at it.
const build1230Earlier = 12493283;
const build1230 = 12624643;
const build1240 = 12837456;
// 12.41 (CL-12905909, Update v12.41, 21 April 2020) keeps 12.40's Save the World and lobbies (its data changes only by
// Astronomical's challenges and the Travis Scott and Rue sets), so 12.40's entries run on to it.
const build1241 = 12905909;
// 12.50 (CL-13137020, Update v12.50, 29 April 2020) keeps 12.41's flags (its EventFlag and CalendarEvent names are 12.41's), Save the
// World and lobbies, so 12.41's entries run on to it.
const build1250 = 13137020;
// 12.60 (CL-13315662, Update v12.60, 20 May 2020) keeps 12.50's flags: its Save the World quests and world data are 12.50's
// (gamedata/13315662), its paks keep LobbyBG_Season11, the Party Royale screen's GalPromo (BP_VideoMeshTrigger's bytecode) and the
// MANG spawners' calendar check (BP_MANG_Spawner CheckCalendarEvent), so 12.50's entries run on to it. Its one new flag is Storm the
// Agency's (above), served by its dates (events/stormtheagency.js).
const build1260 = 13315662;
// 12.61 (CL-13498980, Update v12.61, 26 May 2020) keeps 12.60's flags: its Save the World quests and world data are 12.60's
// (gamedata/13498980), its paks keep LobbyBG_Season11, BP_VideoMeshTrigger, BP_MANG_Spawner and Storm the Agency's schedule, so
// 12.60's entries run on to it.
const build1261 = 13498980;
// 13.00 (CL-13649278, Update v13.00, 17 June 2020, Chapter 2 Season 3): its Save the World quests are 12.61's (gamedata/13649278: the
// same quests but two changed and six Phoenix and starter-bundle ones added) and its paks keep LobbyBG_Season11, LobbyBG_Season12_STW
// and BP_VideoMeshTrigger, so those entries run on to it. Season 12's own (its tag and lobby flag, the Deadpool weeks, Spy Games, the
// MANG spawners' Deadpool, Storm the Agency, The Device) end with 12.61, as the season did. 12.30's Dungeons and 12.40's Blockbuster
// stay: the v13.00 notes (Fortnite Insider's reprint) extend both to 30 June 2020, 13.20's day, and 13.00's data keeps their quests.
// 🟡 A search summary of Epic's Homebase Status Reports of 5 and 17 June (not read) says the same, and that leftover Adventure Tickets
// became Spy Llamas on 17 June and Pirate Llamas on 30 June, which Core doesn't do. Its new flag is EventFlag.LobbySeason13 (above); its
// flood's water levels are dated (events/floodwater.js).
const build1300 = 13649278;
// 13.20 (CL-13777676, Update v13.20, 30 June 2020) keeps 13.00's flags, LobbyBG_Season11, LobbyBG_Season12_STW, BP_VideoMeshTrigger and
// Season13_BuildABrella_Schedule, so 13.00's entries run on to it. Its one new flag is EventFlag.YarrrTwo, Save the World's Yarrr's
// Return (events/yarrrsreturn.js). Hit the Road is back too (events/hittheroad.js), under a name of its own as Blockbuster is, so
// 2019's llama, Event Store and storm alerts stay 2019's. Ventures aren't in it: its paks have their difficulty rows
// (Theater_Phoenix_*) and level screens, but no season, quests, theater or event flag for them (Epic opened them on 27 July 2020).
const build1320 = 13777676;
// 13.30 (CL-13884634, Update v13.30, 21 July 2020) keeps them: LobbyBG_Season11, LobbyBG_Season12_STW, BP_VideoMeshTrigger and
// Season13_BuildABrella_Schedule are in its paks, and Hit the Road's modifiers and Yarrr's Return's pages are 13.20's (FModel; its
// callout, first quest and mission differ in texts and a sound alone), so 13.20's entries run on to it. 🟡 No source gives Yarrr's Return a last day.
const build1330 = 13884634;
// 13.40 (CL-14113327, Update v13.40, 5 August 2020) keeps them: LobbyBG_Season11, LobbyBG_Season12_STW, BP_VideoMeshTrigger,
// Season13_BuildABrella_Schedule and the Yarrr's Return pages are 13.30's (FModel, both builds compared), Ventures' season is still
// RoadTrip (Epic's had it to 3 September) and its data keeps both 3rd Birthday quests, so 13.30's entries run on to it.
const build1340 = 14113327;
// 14.00 (CL-14211474, Update v14.00, 27 August 2020), Chapter 2 Season 4's first: its paks keep LobbyBG_Season11 (Battle Royale's only
// season lobby), LobbyBG_Season12_STW (Save the World's newest) and BP_VideoMeshTrigger. Save the World's summer runs on: Hit the Road, Yarrr's
// Return's pages and Blasted Badlands (events/ventures.js), and from September the Dungeons (events/dungeons.js). Not served: the
// Fortnitemares questline (Epic's Homebase Status Report of 3 September 2020: 8 September), as three of the four mission kinds of
// its theater (world/hexsylvania.js: MissionGen_TRV_GateSingle, _TRV_DestroyTheEncampments, _EvacuateTheSurvivors_TRV) are gone from its paks.
const build1400 = 14211474;
// 14.10 (CL-14312695, Update v14.10, 10 September 2020) keeps the lobbies and Yarrr's Return: the nine LobbyBG_* assets, BP_VideoMeshTrigger, Yarrr's
// Return's assets and the calendar's event names are 14.00's (both builds' file lists compared).
const build1410 = 14312695;
// 14.20 (CL-14354056, Update v14.20, 23 September 2020) keeps 14.10's (both builds' file lists compared).
const build1420 = 14354056;
// 14.30 (CL-14456520, Update v14.30, 13 October 2020) keeps 14.20's but the birthday (both builds' file lists and calendar assets compared; its copy
// here lacks Save the World's largest pak, so that side is 🟡 14.20's).
const build1430 = 14456520;
// 14.40 (CL-14550713, Update v14.40, 21 October 2020) keeps the lobbies, Party Royale's stage and the seasonal decor (its calendar assets and island maps
// compared with 14.30's).
const build1440 = 14550713;
// 14.50 (CL-14643651, Update v14.50, 3 November 2020) keeps the same (its calendar assets, island and Party Royale maps compared with 14.40's).
const build1450 = 14643651;
// 14.60 (CL-14786821, Update v14.60, 18 November 2020) keeps the lobbies, Party Royale's stage, Cram Session, Yarrr's Return and the Dungeons (its
// calendar assets and file lists compared with 14.50's). Epic's Homebase Status Report of 18 November 2020 has the winter follow Fortnitemares two
// days later, 7 PM ET: Winterfest's Ventures season in Hexsylvania's place, Holly Jolly Ransom, Frostnite and the Holiday Llama. 🟡 So 14.60 has the
// winter for the whole build and nothing of Fortnitemares (the quest line, The Door to Darkness, Clip's Nightmare, all in Hexsylvania's theater).
const build1460 = 14786821;
// 15.00 (CL-14835335, Update v15.00, 2 December 2020), Chapter 2 Season 5's first, keeps the lobbies' assets (LobbyBG_Season11, LobbyBG_Season12_STW)
// and Party Royale's stage. Epic's Homebase Status Report of 2 December 2020 goes on with the winter: the Ventures season to 24 January 2021, Frostnite
// with new challenges from 4 and 11 December (events/frostnite2019.js). 🟡 So 15.00 has 14.60's Save the World events, for the whole build.
const build1500 = 14835335;
// 15.10 (CL-14937640 and CL-15014719, Update v15.10, 15 December 2020) keeps all of these: its paks have the lobbies, the Frostnite missions, the
// Winterfest Venture and BP_CalendarProvider still, and Homebase's report of 15 December goes on with Frostnite's weeks.
const build1510 = 15014719;
// 🟡 15.20 (CL-15070882, Update v15.20, 13 January 2021) too: its paks still have the lobbies, Party Royale's stage and BP_CalendarProvider. None of
// its packages listens to an event name 15.10's don't; the island's snow and winter decorations are gone, and so is the name Wtr20Dec2.
const build1520 = 15070882;
// 15.21 (CL-15083856, Update v15.21, 20 January 2021): 15.20's, its paks lose none of them.
const build1521 = 15083856;
// 15.30 (CL-15341163, Update v15.30, 2 February 2021): no event name of 15.21's is gone or new.
// The Ventures' next season, Mild Meadows, began on 24 January, between the two.
const build1530 = 15341163;
// 15.50 (CL-15526472, Update v15.50, 2 March 2021).
const build1550 = 15526472;
// 16.00 (CL-15685441, Update v16.00, 16 March 2021), Chapter 2 Season 6's first. Epic's Homebase Status Report of that day goes on with Mild Meadows and the
// Cram Session, both to 3 April 2021 (🟡 so 16.00 has them for the whole build), and with Wargames: Double Trouble from 20 March, 8 PM ET. It names no
// winter questline and no Valor, so those end with Season 15.
const build1600 = 15685441;
// 16.10 (CL-15913292, Update v16.10, 30 March 2021). Epic's Homebase Status Report of that day: Scurvy Shoals opens on 3 April, 8 PM ET, and ends on 19 June,
// as do the Dungeons', Blockbuster's and Yarrr's quests. 🟡 So 16.10, four days older, has them for the whole build: a Venture season that changed within
// a build would start every account's level over each time the replay comes round. Mild Meadows, Wargames and the Cram Session end with 16.00.
const build1610 = 15913292;
// 16.20 (CL-15987165, Update v16.20, 13 April 2021): all of 16.10's go on to 19 June, and Robo-Ray's quests (events/roboray.js) start on 16 April, 8 PM ET (Epic's Homebase
// Status Report of 13 April 2021). 🟡 They are on for the whole build, as Scurvy Shoals on 16.10.
const build1620 = 15987165;
// 16.30 (CL-16163563, Update v16.30, 27 April 2021) and 16.40 (CL-16218553, Update v16.40, 11 May 2021): all of 16.20's go on.
const build1640 = 16218553;
export const theMandalorian = "theMandalorian";
const mandalorianFlags = ["NewFire1", "NewFire2", "NewFire3", "NewFire4", "NewFire5", "OldFire1", "OldFire2", "OldFire3", "OldFire4"];

const events = [
  { name: hordeBash, flag: hordeFlag, firstBuild: 3700114, lastBuild: 3700114 },
  { name: fortnitemares, flag: fortnitemares, firstBuild: 3724489, lastBuild: 3757339 },
  // 6.20's and 6.21's Fortnitemares (above): Save the World's Part 1 (Hexsylvania, its quests and Candy,
  // events/fortnitemares.js), its Mini-Bosses with Candy, Battle Royale's challenges, lobby and bus, and the Leaky Lake's
  // POI0 (which 6.21's Cube Monsters' spawners need); 6.21's Part 4 flag and the Lil' Kev challenges. 6.22's: Save the
  // World's Part 2 (FortnitemaresPhase2) with Part 1's, the challenges, and the Leaky Lake after the Butterfly (POI1).
  // 6.30's: 6.22's but POI1 (its paks have no island scripting). 6.31's: 6.30's.
  { name: fortnitemares, flag: fortnitemares, firstBuild: build620, lastBuild: build631 },
  { name: fortnitemares, flag: fortnitemaresPhase1, firstBuild: build620, lastBuild: build631 },
  { name: fortnitemares, flag: fortnitemaresPhase2, firstBuild: build622, lastBuild: build631 },
  { name: fortnitemares2018, flag: activeMiniBosses, firstBuild: build620, lastBuild: build631 },
  { name: fortnitemares2018, flag: ltmFortnitemares, firstBuild: build620, lastBuild: build631 },
  { name: fortnitemares2018, flag: lobbySeason6Halloween, firstBuild: build620, lastBuild: build621 },
  { name: fortnitemares2018, flag: halloweenBattleBus, firstBuild: build620, lastBuild: build621 },
  { name: fortnitemares2018, flag: islandPoi(0), firstBuild: build620, lastBuild: build621 },
  { name: fortnitemares2018, flag: islandPoi(1), firstBuild: build622, lastBuild: build622 },
  { name: fortnitemares2018, flag: fortnitemaresPart4, firstBuild: build621, lastBuild: build621 },
  { name: fortnitemares2018, flag: ltmLilKevin, firstBuild: build621, lastBuild: build631 },
  { name: mutantStorms, flag: "EventFlag.Vindertech", firstBuild: 3775276, lastBuild: 3775276 },
  { name: mutantStorms, flag: "EventFlag.ActiveStorms", firstBuild: 3790078, lastBuild: 3790078 },
  { name: mutantStorms2018, flag: "EventFlag.ActiveStorms", firstBuild: 3847564, lastBuild: 3870737 },
  { name: mutantStorms2018, flag: activeMiniBosses, firstBuild: 3858292, lastBuild: 3870737 },
  { name: fiftyFifty, flag: fiftyFifty, firstBuild: 3790078, lastBuild: 3889387 },
  { name: winter2017, flag: winter2017, firstBuild: 3807424, lastBuild: 3841827 },
  { name: passiveStorms, flag: passiveStorms, firstBuild: 3807424, lastBuild: 3841827 },
  { name: passiveStorms, flag: passiveStorms, firstBuild: 3889387, lastBuild: 3942182 },
  { name: passiveMiniBosses, flag: passiveMiniBosses, firstBuild: 3889387, lastBuild: 3942182 },
  { name: spring2018, flag: spring2018Valentines, firstBuild: 3889387, lastBuild: 3942182 },
  { name: spring2018, flag: spring2018Phase1, firstBuild: 3889387, lastBuild: 3942182 },
  { name: spring2018, flag: spring2018Phase2, firstBuild: 3915963, lastBuild: 3942182 },
  { name: groupMission, flag: groupMission, firstBuild: 3935073, lastBuild: 3942182 },
  // 4.2's group mission alerts (Core-Backend #277, world/theaters.js), until 5.40's Mega Alerts take every group mission
  // (Core-Backend #317).
  { name: groupMission, flag: groupMission, firstBuild: build42, lastBuild: build530 },
  { name: spring2018, flag: spring2018Phase3, firstBuild: 3942182, lastBuild: 3942182 },
  { name: passiveMiniBosses, flag: passiveMiniBosses, firstBuild: 4000805, lastBuild: 4019403 },
  { name: storm2018, flag: activeStorms, firstBuild: 4000805, lastBuild: 4019403 },
  { name: storm2018, flag: surviveTheStorm, firstBuild: 4000805, lastBuild: 4019403 },
  { name: storm2018, flag: storm2018Phase1, firstBuild: 4000805, lastBuild: 4019403 },
  { name: storm2018, flag: storm2018Phase2, firstBuild: 4008490, lastBuild: 4019403 },
  { name: blockbuster2018, flag: blockbuster2018Phase1, firstBuild: build40, lastBuild: build45 },
  { name: blockbuster2018, flag: blockbuster2018Phase2, firstBuild: build440, lastBuild: build45 },
  { name: blockbuster2018, flag: blockbuster2018Phase3, firstBuild: build440, lastBuild: build45 },
  { name: blockbuster2018, flag: blockbuster2018Phase4, firstBuild: build450, lastBuild: build45 },
  { name: blockbuster2018, flag: activeMiniBosses, firstBuild: build40, lastBuild: build45 },
  // 12.40's Blockbuster (above), its second run: the questline came back with v12.40, its rewards the Mythic Soldier Carbide and
  // the Mythic Ninja The Cloaked Star (mein-mmo's v12.40 notes report). Its data's quests are 2018's, re-authored:
  // the tickets rewards pay AccountResource:Campaign_Event_Currency (Adventure Tickets from 12.30, profiles/progress.js),
  // Landmark_Suit gives Carbide (HID_Commando_Myth03) and Reactive_Rescue The Cloaked Star (HID_Ninja_Myth02). All four parts are
  // open at once (the quest map's pages name every Phase; 🟡 no source gives later unlock days). The Mini-Boss alerts' tickets
  // (ActiveMiniBosses) were 2018's alone. Blockbuster's second run, so its quest line starts over once (events/quests.js
  // startEventRuns, as Fortnitemares' 2018 run).
  ...[blockbuster2018Phase1, blockbuster2018Phase2, blockbuster2018Phase3, blockbuster2018Phase4, blockbuster2018Callout, lobbyStwBlockbuster]
    .map((flag) => ({ name: blockbuster2020, flag, firstBuild: build1240, lastBuild: build1300 })),
  { name: passiveStorms, flag: passiveStorms, firstBuild: build40, lastBuild: build631 },
  { name: lobbySeason4, flag: lobbySeason4, firstBuild: build40, lastBuild: build45 },
  { name: lobbySeason5, flag: lobbySeason5, firstBuild: build500, lastBuild: build541 },
  { name: lobbySeason6, flag: lobbySeason6, firstBuild: build6000, lastBuild: build631 },
  // 7.00's (above): the Season 7 lobby and Save the World's Season 7 Warmup; 7.10's to 7.40's too, and their Frostnite.
  { name: lobbySeason7, flag: lobbySeason7, firstBuild: build700, lastBuild: build740 },
  // 8.00's (above): Season 8's lobby background, the frontend's lobby map (LobbyBG_Season8); 8.20's to 8.51's too.
  { name: lobbySeason8, flag: lobbySeason8, firstBuild: build800, lastBuild: build851 },
  // 9.00's (above): Season 9's lobby background (LobbyBG_Season9), and the Fortbytes' event; 9.01's to 9.41's too.
  { name: lobbySeason9, flag: lobbySeason9, firstBuild: build900, lastBuild: build941 },
  // 9.00's Wargames (Update v9.00: "Introducing: Wargames!", events/wargames.js), on 9.01 to 9.41 too.
  { name: wargames, flag: wargamesFlag, firstBuild: build900, lastBuild: build941 },
  // Season 12's Wargames and Cram Session, to the Dungeons' day on 12.30 (events/wargames.js, events/cramsession2018.js).
  { name: wargames2020, flag: wargamesFlag, firstBuild: build1200, lastBuild: build1230 },
  { name: wargames2021, flag: wargamesFlag, firstBuild: build1530, lastBuild: build1600 },
  { name: cramSession2020, flag: activeMiniBosses, firstBuild: build1221, lastBuild: build1230 },
  // 9.00's Tales of Beyond (events/talesofbeyond.js), on 9.01 to 9.30 too; 9.20's paks no longer name EventFlag.Season9.
  { name: talesOfBeyond, flag: season9Flag, firstBuild: build900, lastBuild: build910 },
  { name: talesOfBeyond, flag: season9Phase1, firstBuild: build900, lastBuild: build941 },
  // 9.20's Beyond the Stellar Horizon (events/talesofbeyond.js), on 9.21 to 9.41 too.
  { name: stellarHorizon, flag: season9Phase2, firstBuild: build920, lastBuild: build941 },
  // 9.40's Save the World 2nd Birthday (events/birthday2019.js): its paks have no flag of its own, so it runs with Beyond
  // the Stellar Horizon's Phase2, the whole of 9.40 and 9.41 (Update v9.40's quests and llama, "starting July 16 and ending
  // on August 1", outlast both: 17 July to Season 10's 1 August).
  { name: birthday2019, flag: season9Phase2, firstBuild: build940, lastBuild: build941 },
  // 10.00's (above): Season X's lobby background (LobbyBG_Season10), on both of its builds (CL-7658179 on CL-7704164's data),
  // and on 10.10 to 10.40.
  { name: lobbySeason10, flag: lobbySeason10, firstBuild: build10000, lastBuild: build1040 },
  // 11.00's (above): Chapter 2 Season 1's lobby (LobbyBG_Season11), on both of its builds (CL-9562734 on CL-9603448's data),
  // and on 11.01 to 12.10 (11.30's LobbyBG_Winterpass, EventPriority 16, takes the same flag and the same lobby map). 12.10's paks
  // keep LobbyBG_Season11, LobbyBG_Season12_STW and Season 12's tag (its flag scan). Not served on 12.10, from its data: its new
  // Items/Events/StW lobbies (LobbyBG_Adventure_StW, _RoadTrip_StW, _Fortnitemares_StW, _Winterfest_StW, _NewBeginnings_StW, each a
  // LobbyBackgroundTakeoverEvent on EventFlag.LobbyStW.<name>) put back past seasons' lobbies (Frontend_Lobby_StW_Season8, _Season10,
  // _Season11, Frontend_Lobby_Winter2018, Frontend_Lobby_Winter_2020_C) for events Epic ran later (Fortnitemares, Winterfest);
  // March 2020 runs none of them, and at EventPriority 3 to 16 none outranks LobbySeason12's 16 anyway. MaydayQuestData
  // (QuestMap2, EventCalloutQuestFlag EventFlag.Mayday, "Hit the Road") is summer 2019's (served 10.00 to 10.40 below), not
  // March 2020's. Infiltration's two quests (quest_s12_feat_athenarank_infiltration, _disguise_infiltration) are hidden feats the
  // gameserver grants in that LTM's matches, and 12.10's paks have no Infiltration playlist, so nothing grants them, as on Epic's.
  // 12.21 (CL-12353830) too: its paks keep LobbyBG_Season11 and LobbyBG_Season12_STW (its flag scan). Not served on 12.21, from its
  // data: EventFlag.LTE_BvgQuests and LTE_TechRelease_12.20_HF name no
  // schedule or quest in its extraction.
  // 12.30 (CL-12624643) and 12.40 (CL-12837456) too: their paks keep LobbyBG_Season11. 13.00 (CL-13649278) too: its paks keep
  // LobbyBG_Season11 (EventPriority 15, Frontend_Lobby_Background) and have no other Battle Royale lobby.
  { name: lobbySeason11, flag: lobbySeason11, firstBuild: build11000, lastBuild: build1640 },
  // 12.00's (above): Chapter 2 Season 2's Save the World lobby and the season's tag. Season 11's Dungeons, Holly Jolly
  // Ransom, Misfit Toys and XP coins (the coins' Season11_Schedule_Event_CoinCollect; 12.00's are Season12_Schedule_Event_
  // CoinCollect, weekly by the season's days, no flag) end with 11.50, and 12.00's paks drop EventFlag.Season11.Frostnite.
  // 12.21's paks drop EventFlag.Season12 (its flag scan): Season12_Donut_Schedule and BundleSchedule_Styles_Paperdoll name
  // EventFlag.LobbySeason12 instead (events/season12.js), so Season12 ends with 12.10.
  { name: lobbySeason12, flag: lobbySeason12, firstBuild: build1200, lastBuild: build1261 },
  // 13.00's (above): the season's Build-A-Brella tag.
  { name: lobbySeason13, flag: lobbySeason13, firstBuild: build1300, lastBuild: build1340 },
  // 12.30's Save the World lobby (above), on 12.40 too (Blockbuster's, EventPriority 90, shows over it there). 🟡 On 13.00 too:
  // its paks have no Season 13 Save the World lobby, LobbyBG_Season12_STW is their newest.
  { name: lobbyStwSeason12, flag: lobbyStwSeason12, firstBuild: build1230Earlier, lastBuild: build1640 },
  // 12.21's faction level cap (above): on from Update v12.20's hotfix, so on all of 12.21; both the flag and its calendar event.
  { name: techRelease1220, flag: lteTechRelease1220HF, firstBuild: build1221, lastBuild: build1221 },
  { name: techRelease1220, flag: factionLtmMaxLevelCalendarEvent, firstBuild: build1221, lastBuild: build1221 },
  // 12.30's (above): levels 27 to 33.
  { name: techRelease1230, flag: lteTechRelease1230HF, firstBuild: build1230Earlier, lastBuild: build1230 },
  { name: techRelease1230, flag: factionLtmMaxLevelCalendarEvent, firstBuild: build1230Earlier, lastBuild: build1230 },
  // 12.30's Deadpool on The Yacht and Meowscles at the Box Factory (above). On 12.40 too: its flag scan keeps DPY01 (🟡 the
  // season's last build, Deadpool still on The Yacht); the calendar event matters only where the build's server assets have the MANG spawners (a plain name, harmless elsewhere).
  { name: deadpoolYacht1230, flag: deadpoolYachtCalendarEvent, firstBuild: build1230Earlier, lastBuild: build1261 },
  // 12.50's Party Royale main stage (above), on 12.60 too (its screen asks for the same GalPromo), and on 13.00 (its paks keep
  // BP_VideoMeshTrigger and AthenaGameData's Risky.ShouldPlayCalendarVideo at 1; Party Royale stayed in Chapter 2 Season 3).
  { name: partyRoyaleStage1250, flag: partyRoyaleStageCalendarEvent, firstBuild: build1250, lastBuild: build1640 },
  { name: season12, flag: season12, firstBuild: build1200, lastBuild: build1210 },
  // 11.01's The Door to Darkness (above), on 11.10 to 11.20 too (it left in v11.30).
  { name: doorToDarkness, flag: season11Fortnitemares1, firstBuild: build1101, lastBuild: build1121 },
  // 11.10's Save the World Fortnitemares (above), each flag on its days (events/hexsylvania2019.js); on 11.11 to 11.21 too (they left in v11.30,
  // Homebase Status Report, 26 November 2019, with The Door to Darkness).
  ...[season11Fortnitemares2, season11Fortnitemares3, season11Fortnitemares4, stormKingLandmark]
    .map((flag) => ({ name: hexsylvania2019, flag, firstBuild: build1110, lastBuild: build1121 })),
  // 11.20's Dungeons (above), on 11.21 to 11.50 too (11.30 adds the timed runs' quests, StarlightQuest_Complete_Timed_D1 to D4).
  { name: dungeons2019, flag: dungeonsFlag, firstBuild: build1120, lastBuild: build1150 },
  // 12.30's Dungeons (above), from their day (events/dungeons.js dungeons2020From). 🟡 On 12.40 too: its paks keep StarlightQuestData,
  // the Starlight quests and the Pirate Llama, and no source found says the Dungeons left with Blockbuster's return; so 12.40's
  // Adventure Tickets keep buying the Pirate Llama (store/catalog.js).
  { name: dungeons2020, flag: dungeonsFlag, firstBuild: build1230Earlier, lastBuild: build1300 },
  // 14.00's Dungeons, from their day (events/dungeons.js dungeonsAutumn2020From), and 14.10's: Epic's Fortnitemares ended on 20 November.
  { name: dungeonsAutumn2020, flag: dungeonsFlag, firstBuild: build1400, lastBuild: build1600 },
  // 11.30's Holly Jolly Ransom and Frostnite (above), each from its day (events/hollyjollyransom.js, events/frostnite2019.js); on
  // 11.31 to 11.50 too, whose paks keep their quests and callouts (11.31's Frosty Turf week is Frostnite's, events/frostnite2019.js;
  // 11.50's quests and world data are 11.40's).
  { name: hollyJollyRansom, flag: season11WinterFest1, firstBuild: build1130, lastBuild: build1150 },
  // Both again in 2020 on 14.60 (its comment above). Season's Hauntings and Misfit Toys aren't in the report.
  // 15.00's Mandalorian (events/mandalorian.js), at one of his places.
  ...mandalorianFlags.map((flag) => ({ name: theMandalorian, flag, firstBuild: build1500, lastBuild: build1550 })),
  { name: hollyJollyRansom, flag: season11WinterFest1, firstBuild: build1460, lastBuild: build1550 },
  { name: frostnite2019, flag: season11Frostnite, firstBuild: build1460, lastBuild: build1550 },
  // 11.31's Season's Hauntings, from its content update's day (events/hollyjollyransom.js).
  { name: seasonsHauntings, flag: season11WinterFest2, firstBuild: build1131, lastBuild: build1150 },
  { name: frostnite2019, flag: season11Frostnite, firstBuild: build1130, lastBuild: build1150 },
  // 11.30's XP coins (above): on from v11.30 to the season's end, so on all of 11.30 to 11.50 (each build's paks keep the
  // schedule, its 64 quests and the coins).
  { name: coinCollectXP, flag: lteCoinCollectXP, firstBuild: build1130, lastBuild: build1150 },
  { name: coinCollectXP, flag: coinCollectXPCalendarEvent, firstBuild: build1130, lastBuild: build1150 },
  // 11.40's Misfit Toys (above), from its day (events/misfittoys.js), on 11.50 too.
  { name: misfitToys, flag: season11WinterFest3, firstBuild: build1140, lastBuild: build1150 },
  // Season 12's No Dancing and School of Hard Knox (events/season12quests.js), each from the build that came out with it.
  { name: noDancing, flag: season12NoDancing, firstBuild: build1200, lastBuild: build1261 },
  { name: hardKnox, flag: season12Spies, firstBuild: build1221, lastBuild: build1261 },
  // 10.00's Save the World Hit the Road (events/hittheroad.js), on 10.10 to 10.40 too: EventFlag.Mayday all along, each
  // week's escort flag in its week of Season X's replay.
  { name: hitTheRoad, flag: hitTheRoadFlag, firstBuild: build10000, lastBuild: build1040 },
  ...Array.from({ length: 10 }, (_, index) => ({ name: hitTheRoad, flag: hitTheRoadPhase(index + 1), firstBuild: build10000, lastBuild: build1040 })),
  // 13.20's Hit the Road of 2020 (events/hittheroad.js), each flag from its evening of Season 13's replay, and Yarrr's Return.
  { name: hitTheRoad2020, flag: hitTheRoadFlag, firstBuild: build1320, lastBuild: build1400 },
  ...Array.from({ length: 10 }, (_, index) => ({ name: hitTheRoad2020, flag: hitTheRoadPhase(index + 1), firstBuild: build1320, lastBuild: build1400 })),
  { name: yarrrsReturn, flag: yarrrsReturnFlag, firstBuild: build1320, lastBuild: build1640 },
  { name: ventures, flag: venturesFlag, firstBuild: build1330, lastBuild: build1400 },
  // 14.10 came out as the season changed, and Hit the Road's last week ended (events/ventures.js, events/fortnitemares2020.js).
  { name: ventures, flag: hexsylvaniaVentureFlag, firstBuild: build1410, lastBuild: build1450 },
  { name: ventures, flag: winterfestVentureFlag, firstBuild: build1460, lastBuild: build1521 },
  { name: ventures, flag: newBeginningsVentureFlag, firstBuild: build1530, lastBuild: build1600 },
  { name: ventures, flag: adventureVentureFlag, firstBuild: build1610, lastBuild: build1640 },
  { name: yarrr2021, flag: spring2019Phase2, firstBuild: build1610, lastBuild: build1640 },
  { name: dungeonsSpring2021, flag: dungeonsFlag, firstBuild: build1610, lastBuild: build1640 },
  // 🟡 Without EventFlag.LobbyStW.Blockbuster: the line is one of three here.
  ...[blockbuster2018Phase1, blockbuster2018Phase2, blockbuster2018Phase3, blockbuster2018Phase4, blockbuster2018Callout]
    .map((flag) => ({ name: blockbuster2021, flag, firstBuild: build1610, lastBuild: build1640 })),
  { name: roboRay, flag: roboRayFlag, firstBuild: build1620, lastBuild: build1640 },
  { name: redWillowsEve, flag: redWillowsEveFlag, firstBuild: build1520, lastBuild: build1521 },
  { name: valor, flag: valorFlag, firstBuild: build1550, lastBuild: build1550 },
  ...[fortnitemares, fortnitemaresPhase1, fortnitemaresPhase2].map((flag) => ({ name: fortnitemares2020, flag, firstBuild: build1410, lastBuild: build1450 })),
  { name: doorToDarkness2020, flag: season11Fortnitemares1, firstBuild: build1420, lastBuild: build1450 },
  { name: clipsNightmare, flag: clipsNightmareFlag, firstBuild: build1430, lastBuild: build1450 },
  { name: cramSessionAutumn2020, flag: activeMiniBosses, firstBuild: build1430, lastBuild: build1550 },
  { name: cramSession2021, flag: activeMiniBosses, firstBuild: build1550, lastBuild: build1600 },
  // 13.30's 3rd Birthday (events/birthday2020.js): its paks have no flag of its own, so it runs with Ventures', as 9.40's with its season's.
  { name: birthday2020, flag: venturesFlag, firstBuild: build1330, lastBuild: build1340 },
  // 10.20's The Long Road Home (events/longroadhome.js), beside Hit the Road, on 10.30 to 10.40 too.
  { name: longRoadHome, flag: season10Phase2, firstBuild: build1020, lastBuild: build1040 },
  // 10.40's Timeless (events/longroadhome.js), beside them.
  { name: timeless, flag: season10Phase3, firstBuild: build1040, lastBuild: build1040 },
  // Update v10.00: "Mutant Storm Mission Alerts grant Hit the Road Tickets and are more numerous. Miniboss Mission Alerts no
  // longer grant Event Tickets and are less numerous": 10.00's StormCategory rows (MissionAlert_Storm) need
  // EventFlag.ActiveStorms and its Mini-Boss General rows EventFlag.PassiveMiniBosses, as 7.00's Season 7 Warmup's
  // (world/theaters.js: the storms' tickets and targets).
  { name: hitTheRoad, flag: activeStorms, firstBuild: build10000, lastBuild: build1040 },
  { name: hitTheRoad, flag: passiveMiniBosses, firstBuild: build10000, lastBuild: build1040 },
  // The other seasons' alerts from 8.00. Mutant Storms with tickets and passive Mini-Bosses: Season 8 (Update v8.00: "Mutant Storm mission
  // alerts now grant Spring Tickets"). Mini-Bosses with tickets and passive storms: Season 9 (Update v10.00: they "no longer grant Event
  // Tickets and are less numerous") and Season 12 (Epic's Homebase Status Report of 17 March 2020: they "continue to drop Tickets"). 🟡 No
  // source names the others: Seasons 11 and 14 have the Mini-Bosses, as 2018's Fortnitemares, and 13 the storms, as Season X's Hit the Road.
  ...[[mutantStormSeason, build800, build851], [miniBossSeason, build900, build941], [miniBossSeason, build11000, build1261],
    [mutantStormSeason, build1300, build1340], [miniBossSeason, build1400, build1640]].flatMap(([name, firstBuild, lastBuild]) =>
    (name === miniBossSeason ? [activeMiniBosses, passiveStorms] : [activeStorms, passiveMiniBosses]).map((flag) => ({ name, flag, firstBuild, lastBuild }))),
  { name: spring2019, flag: spring2019Flag, firstBuild: build800, lastBuild: build851 },
  { name: spring2019, flag: spring2019Phase1, firstBuild: build800, lastBuild: build851 },
  { name: spring2019, flag: spring2019Phase2, firstBuild: build820, lastBuild: build851 },
  { name: season7Warmup2018, flag: activeStorms, firstBuild: build700, lastBuild: build740 },
  { name: season7Warmup2018, flag: passiveMiniBosses, firstBuild: build700, lastBuild: build740 },
  { name: frostnite2018, flag: frostnite, firstBuild: build710, lastBuild: build740 },
  { name: cramSession2018, flag: activeMiniBosses, firstBuild: build6000, lastBuild: build610 },
  { name: roadTrip2018, flag: roadTrip2018Flag, firstBuild: build500, lastBuild: build541 },
  { name: hordeFlag, flag: hordeFlag, firstBuild: build500, lastBuild: build541 },
  { name: birthday2018, flag: anniversary2018BR, firstBuild: build5100, lastBuild: build510 },
  { name: birthday2018, flag: birthdayBattleBus, firstBuild: build5100, lastBuild: build510 },
  { name: birthday2018, flag: supplyDropBDay, firstBuild: build5100, lastBuild: build510 },
  { name: lobbyWinterDecor, flag: lobbyWinterDecor, firstBuild: 3807424, lastBuild: 3825894 },
  { name: winterBattleBus, flag: winterBattleBus, firstBuild: 3807424, lastBuild: 3825894 },
  { name: supplyDropGift, flag: supplyDropGift, firstBuild: 3807424, lastBuild: 3825894 }
];

const runsOn = (event, number) => number >= event.firstBuild && number <= event.lastBuild;

// The storms a build runs when the admin panel forces the Mutant Storms (or a custom EventFlag.ActiveStorms): 2.3's
// return (mutantStorms2018: the Hydraulic quests, the Storm Llama, the Mini-Bosses and the Event Store) from 2.3
// (CL-3847564), whose data has no Vindertech quests or llama, else 1.9.1's Vindertech storms (mutantStorms). From 2.4
// (CL-3858292) the Mini-Bosses have their flag too.
const storms2018Build = 3847564;
const miniBossFlagBuild = 3858292;
const forcedStorms = (changelist) => (Number(changelist) >= storms2018Build ? mutantStorms2018 : mutantStorms);
const forcedMiniBosses = (changelist) => Number(changelist) >= miniBossFlagBuild;

// The Birthday Challenges' modes that schedule its flag apart from the build (events/datedflags.js; "build" is the default).
const birthdayDatedModes = ["dates", "custom", "off"];
// 6.21's Butterfly on a schedule (events/butterfly.js; "off", its default, and "before" leave POI0 the build's own): POI0
// is then one of its steps, served until the Butterfly, not the build's own for good.
const butterflyScheduledModes = ["dates", "custom"];

// An event whose flags come on by date within its builds registers when each is served (events/spring2019.js): that
// module reads the season's replay clock (store/itemshop.js), whose imports lead back here, so it can't be imported here.
const flagSchedules = new Map();
export function scheduleEventFlags(name, served) {
  flagSchedules.set(name, served);
}
const inItsDays = (event, changelist) => flagSchedules.get(event.name)?.(event.flag, changelist) ?? true;

let eventsConfigProvider = null;

export function configureEvents(provider) {
  eventsConfigProvider = typeof provider === "function" ? provider : () => provider;
}

export function currentEventsConfig() {
  const held = heldEvents.getStore();
  if (held?.has(heldConfig)) return held.get(heldConfig);
  const config = (eventsConfigProvider ? eventsConfigProvider() : null) ?? { mode: "auto" };
  held?.set(heldConfig, config);
  return config;
}

// One computation's events config and event flags, read once (Core-Backend #428). The world info rolls every theater's
// missions and alerts and asks for event flags per alert row (gamedata/world.js missionAlertTier): read afresh, that was
// 128,000 settings copies and 12,000 flag lists on 8.40 (Spring 2019's chapters each read the season's clock), seconds
// of blocked event loop per world/info and twice that per world/validate, which held up every other request.
const heldEvents = new AsyncLocalStorage();
const heldConfig = Symbol("config");
export const withEventsHeld = (fn) => (heldEvents.getStore() ? fn() : heldEvents.run(new Map(), fn));
// A change to the config during the hold (a season's start recorded the day it is first served: app.js
// configureSeasonStarts) is read afresh from then on.
export const releaseHeldEvents = () => heldEvents.getStore()?.clear();
// Every game request reads them once too: a profile command asks per quest and per item granted (QueryProfile and
// ClientQuestLogin on an 8.40 campaign profile read them thousands of times). The admin panel, which changes them,
// reads them afresh.
export const holdEvents = (req, res, next) => (req.path.startsWith("/admin") ? next() : withEventsHeld(next));

// Whether the host runs the seasonal events (settings.seasonalEvents, the admin panel's Seasonal Events switch,
// Core-Backend #66), for everything a request does. Switched off, no build runs one: no event flags, quests, theater or
// event offers. Work that no request started runs them.
const eventsSetting = new AsyncLocalStorage();
export const seasonalEvents = (enabled) => (req, res, next) => eventsSetting.run(enabled(), next);

// Whether the seasonal events run for this request at all: the Seasonal Events switch and the events mode (not "off").
export const seasonalEventsOn = () => eventsSetting.getStore() !== false && currentEventsConfig()?.mode !== "off";

// The event flags the requesting build runs (none outside a request).
export function activeEventFlags(changelist = currentBuild()) {
  const held = heldEvents.getStore();
  if (!held) return eventFlagsOf(changelist);
  const key = `flags:${changelist}`;
  if (!held.has(key)) held.set(key, eventFlagsOf(changelist));
  return [...held.get(key)];
}

function eventFlagsOf(changelist) {
  if (eventsSetting.getStore() === false) return [];
  const config = currentEventsConfig();
  if (config?.mode === "off") return [];
  // Forcing a Save the World event leaves the build's Battle Royale 50v50 running (1.10 to 2.5).
  const fiftyFiftyFlags = Number.isInteger(Number(changelist)) && runsOn(events.find((event) => event.name === fiftyFifty), Number(changelist))
    ? [fiftyFifty] : [];
  if (config?.mode === "force_fortnitemares") return [fortnitemares, ...fiftyFiftyFlags];
  if (config?.mode === "force_mutantstorms") {
    const num = Number(changelist);
    if (num >= 3790078) return ["EventFlag.ActiveStorms", ...(forcedMiniBosses(num) ? [activeMiniBosses] : []), ...fiftyFiftyFlags];
    if (Number.isInteger(num)) return ["EventFlag.Vindertech"];
    return ["EventFlag.Vindertech", "EventFlag.ActiveStorms"];
  }
  if (config?.mode === "force_winter2017") {
    return [winter2017, passiveStorms, lobbyWinterDecor, winterBattleBus, supplyDropGift, ...fiftyFiftyFlags];
  }
  if (config?.mode === "custom") {
    return Array.isArray(config.customFlags) ? config.customFlags : [];
  }
  const number = Number(changelist);
  if (!Number.isInteger(number)) return [];
  // The Season 4 flags the admin panel switched on or off (events/season4flags.js), over the build's own.
  const { on, off } = season4Overrides(changelist, config);
  // The Birthday Challenges' flag on Epic's dates, the admin's own times or off (the admin panel's Event challenges,
  // Core-Backend #316: events/datedflags.js, events/birthday2018.js birthdayChallengeStates) isn't the build's own then.
  const birthdayDated = birthdayDatedModes.includes(config?.datedFlags?.birthday?.mode);
  const butterflyScheduled = number === build621 && butterflyScheduledModes.includes(config?.datedFlags?.butterfly?.mode);
  const own = events.filter((event) => runsOn(event, number) && !(birthdayDated && event.flag === anniversary2018BR)
    && !(butterflyScheduled && event.flag === islandPoi(0)) && inItsDays(event, number))
    .map((event) => event.flag);
  // 6.21's Butterfly held before the event (Core-Backend #354, events/butterfly.js): the map's pre-event state over the
  // switches, POI0 served and none of what comes after it.
  const butterflyHeld = number === build621 && config?.datedFlags?.butterfly?.mode === "before";
  const held = butterflyHeld ? [islandPoi(1), islandCrack, islandDrain] : [];
  return [...new Set([...own, ...on])].filter((flag) => !held.includes(flag) && !(off.includes(flag) && !(butterflyHeld && flag === islandPoi(0))));
}

// Whether the requesting build runs an event, by its name (fortnitemares, mutantStorms) or by an event flag (a mission
// alert row's RequiredEventFlag).
export function isEventActive(nameOrFlag, changelist = currentBuild()) {
  if (eventsSetting.getStore() === false) return false;
  const config = currentEventsConfig();
  if (config?.mode === "off") return false;
  if (nameOrFlag === fiftyFifty && (config?.mode === "force_fortnitemares" || config?.mode === "force_mutantstorms" || config?.mode === "force_winter2017")) {
    return activeEventFlags(changelist).includes(fiftyFifty);
  }
  if (config?.mode === "force_fortnitemares") {
    return nameOrFlag === fortnitemares || nameOrFlag === "EventFlag.Fortnitemares";
  }
  if (config?.mode === "force_mutantstorms") {
    return nameOrFlag === forcedStorms(changelist) || nameOrFlag === "EventFlag.Vindertech" || nameOrFlag === "EventFlag.ActiveStorms"
      || (nameOrFlag === activeMiniBosses && forcedMiniBosses(changelist));
  }
  if (config?.mode === "force_winter2017") {
    return nameOrFlag === winter2017 || nameOrFlag === "EventFlag.Winter2017"
      || nameOrFlag === passiveStorms || nameOrFlag === "EventFlag.PassiveStorms"
      || nameOrFlag === lobbyWinterDecor || nameOrFlag === "EventFlag.LobbyWinterDecor"
      || nameOrFlag === winterBattleBus || nameOrFlag === "EventFlag.WinterBattleBus"
      || nameOrFlag === supplyDropGift || nameOrFlag === "EventFlag.SupplyDropGift";
  }
  if (config?.mode === "custom") {
    const flags = Array.isArray(config.customFlags) ? config.customFlags : [];
    if (flags.includes(nameOrFlag)) return true;
    if (nameOrFlag === fortnitemares && flags.includes(fortnitemares)) return true;
    if (nameOrFlag === forcedStorms(changelist) && (flags.includes("EventFlag.Vindertech") || flags.includes("EventFlag.ActiveStorms"))) return true;
    return false;
  }
  const flags = activeEventFlags(changelist);
  // A flag served by the build (one the admin panel switched on among them) is active.
  if (flags.includes(nameOrFlag)) return true;
  // An event out of its days isn't on because another serves its flag (12.30's Cram Session, whose Mini-Bosses are the season's too).
  // Nor does the panel's switch for that flag bring it back: the flag is the other's on those days.
  const number = Number(changelist);
  return events.some((event) => flags.includes(event.flag) && runsOn(event, number) && (event.flag === nameOrFlag || (event.name === nameOrFlag
    && (inItsDays(event, number) || !events.some((other) => other.name !== event.name && other.flag === event.flag && runsOn(other, number) && inItsDays(other, number))))));
}

// Whether the requesting build comes after an event's last build: the event is over there for good (1.9.1's notes:
// "The Fortnitemares event has ended"), whatever the Seasonal Events switch says.
export function hasEventEnded(name, changelist = currentBuild()) {
  const config = currentEventsConfig();
  if (config?.mode === "force_fortnitemares" && (name === fortnitemares || name === "EventFlag.Fortnitemares")) return false;
  if (config?.mode === "force_winter2017" && (name === winter2017 || name === "EventFlag.Winter2017")) return false;
  const number = Number(changelist);
  const runs = events.filter((candidate) => candidate.name === name || candidate.flag === name);
  // An event that runs again later (Fortnitemares: 1.8 to 1.9, and 6.20) has ended on the builds between its runs, as it
  // had before the later run was known, and isn't over on a build that runs it.
  return runs.length > 0 && Number.isInteger(number) && runs.some((event) => number > event.lastBuild)
    && !runs.some((event) => runsOn(event, number));
}

// An event's runs, oldest first: its builds, with the ranges of its rows merged where they overlap or follow each other
// with no build Core knows between them (Spring It On!'s phases are one run, the Mutant Storms' 1.9.1 and 1.10 one), and
// split where builds that don't run it come between (Fortnitemares: 1.8 to 1.9 in 2017, then 6.20 and 6.21 in 2018).
export function eventRuns(name) {
  const ranges = events.filter((event) => event.name === name).map(({ firstBuild, lastBuild }) => ({ firstBuild, lastBuild }))
    .sort((a, b) => a.firstBuild - b.firstBuild);
  const known = Object.keys(buildVersions).map(Number);
  const runs = [];
  for (const range of ranges) {
    const last = runs.at(-1);
    if (last && !known.some((build) => build > last.lastBuild && build < range.firstBuild)) last.lastBuild = Math.max(last.lastBuild, range.lastBuild);
    else runs.push({ ...range });
  }
  return runs;
}

// The run of an event the requesting build belongs to: the last that began at or before it (a build after a run, or
// between two, that the admin panel makes run the event plays the run before it), the first for an earlier build.
export function eventRunOf(name, changelist = currentBuild()) {
  const runs = eventRuns(name);
  const number = Number(changelist);
  const begun = Number.isInteger(number) ? runs.filter((run) => run.firstBuild <= number) : [];
  return begun.at(-1) ?? runs[0];
}

// When the client is told an event ends: never, as far as Core goes (FDateTime's largest day).
export const eventsActiveUntil = "9999-12-31T23:59:59.999Z";
