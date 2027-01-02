import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { releasedOn } from "../builds/detect.js";
import { McpError } from "../errors.js";
import { log } from "../log.js";
import { offersUnreleasedPlot, unreleasedPlots } from "../gamedata/creativeplots.js";
import { nextReplayOf, seasonMoment } from "../store/itemshop.js";
import { creativeProfileBuild } from "./ids.js";

// 7.00's (CL-4629139) Creative islands (PongooDev/CoreV2#471), UFortMcpProfileCreative's profile, creative.
//
// A player's islands are its CreativePlot items (EFortItemType::CreativePlot, UFortCreativeRealEstatePlotItem, whose MCP
// template's static profile type is "creative"): 7.00's paks have six FortCreativeRealEstatePlotItemDefinitions under
// /Game/Playgrounds/Items/Plots (the asset manager's "CreativePlot" primary asset type, DefaultGame.ini). Temperate_Medium is
// a player's island: "Island {islandIndex}", BasePlayset PID_Playset_60x60_Composed, 65 x 65, no InitialSaveFileName.
// Temperate_Small is a 30 x 30 test island (PID_Playset_30x30_1, InitialCreativeTestIsland30_2), and Featured_Temperate_Medium1
// to 4 ("Featured Island N", PID_Playset_60x60_Featured, InitialSaveFileName FeaturedIslandN.island, bNeverPersisted) the hub's
// featured islands, which are no player's item. The item's attributes are islandIndex (an int, the {islandIndex} of its
// name, so "Island 1" to "Island 4") and islandName (the client's item loader 0x1027140 reads both; 0x10135B0 formats the
// display name with islandIndex); its id is the island's file name on the DSS (services/dss/dss.js: 0xF475F0 formats
// "%s.island" from the item, 0xF476E0 "islands/personal/<owner>/<that>").
// Update v7.00: "Battle Pass owners will start with 4 islands to allow for different creations. On December 13, all players
// will receive 4 islands." and "Battle Pass owners will have early access to their own Creative island for one week, then
// all players will receive islands on December 13, 2018." So an account gets its four islands once it has Season 7's Battle
// Pass, or once Season 7's replay (store/itemshop.js seasonMoment, the item shop's clock: day 1 is 6 December 2018) has
// reached 13 December; they are never taken away (the replay starts the season over every 84 days, and a player keeps what
// they built). The same rule gates Creative's matchmaking (services/matchmaking/ticket.js).
//
// The profile's stats (names from 7.00's exe): creative_plot_permissions, FFortCreativePlotPermissionData {Permission
// (EFortCreativePlotPermission Private | Public), WhiteList (account ids)}, which UFortMcpProfileCreative reads from its
// stats into the struct (0x1132C70, JSON to UStruct, cached at +0x1D0 by the profile revision: 0x1144510, 0x11640D0), the
// island owner's choice of who may build on their island; and last_used_plot, the island the player last loaded (the
// string sits with the profile's other names; its reader was a server's, stripped from the client). Prefabs (Playset items,
// FortPlaysetItemDefinition, /Game/Playsets/PID_*) aren't the profile's: 7.00's Creative inventory lists them from its item
// list data table (UFortCreativeItemListPanelData's ItemListTable, FFortCreativeItemListData rows), so nobody needs them as
// items.
export const plotTemplateId = "CreativePlot:temperate_medium";
export const plotCount = 4;
export const allIslandsDay = Date.parse("2018-12-13T00:00:00Z");
const creativeSeason = 7;
const isPlot = (item) => String(item?.templateId ?? "").toLowerCase().startsWith("creativeplot:");

export const hasCreative = (build = currentBuild()) => Number(build) >= creativeProfileBuild;

// Whether the account has Season 7's Battle Pass: its athena profile's book_purchased in Season 7, or Season 7's record
// kept aside while it plays another season (profiles/seasons.js coreSeasons). Looked at without making an athena profile.
export function ownsCreativeBattlePass(session) {
  if (!session.hasProfile("athena")) return false;
  const { profile } = session.profile("athena");
  const { attributes } = profile.stats;
  if (attributes.season_num === creativeSeason && attributes.book_purchased === true) return true;
  return profile.coreSeasons?.[creativeSeason]?.book_purchased === true;
}

// Whether everyone has islands now: Season 7's replay is at or past 13 December 2018.
export const islandsForEveryone = (now = new Date()) => seasonMoment(now, null, creativeSeason).getTime() >= allIslandsDay;

// The admin panel's Creative early access switch (settings creativeEarlyAccess, Core-Backend #410): on (the default),
// a build Epic shipped during the early access week follows Epic's dates; off, it has no early access.
let earlyAccessSetting = () => true;
export function configureCreativeEarlyAccess(provider) {
  earlyAccessSetting = typeof provider === "function" ? provider : () => provider !== false;
}

// Whether the build had Update v7.00's early access (Core-Backend #410): only a build Epic released before 13 December
// 2018, which is 7.00 (6 December). 7.10 came out on 18 December, after everyone had islands, and Season 8 never had it,
// so their lobbies never show the notice (the client locks the tile by the calendar season's book_purchased, so a Season
// 8 player without Season 8's Battle Pass saw it while Season 7's replay was before 13 December).
const earlyAccessBuild = (build) => {
  const released = releasedOn(String(build));
  return hasCreative(build) && released !== null && released < allIslandsDay;
};

// Whether the build is in early access now: its own, the panel's switch on, and Season 7's replay before 13 December.
export const inCreativeEarlyAccess = (build = currentBuild(), now = new Date()) =>
  earlyAccessBuild(build) && earlyAccessSetting() !== false && !islandsForEveryone(now);

// Whether the account may have islands and play Creative now (Update v7.00's early access).
export const creativeEntitled = (session, now = new Date(), build = currentBuild()) =>
  ownsCreativeBattlePass(session) || !inCreativeEarlyAccess(build, now);

// The lobby's own early access notice (Core-Backend #379). 7.00's Creative server list (UFortCreativeServersView) shows its
// "Start a server" tile (CreativeServerOptionsTile, InitServerInfo) locked, its LimitedAccessServerContent ("Available on
// {Date}." and "Upgrade your Battle Pass to get early access now!") in place of CreateServerContent, while
// UFortGlobalUIContext::IsCreativeModeAccessLimited (exec 0x32784E0 -> 0x2F7BCE0) says so: UFortGlobals'
// bEnableCreativeModeLimitedAccess (+0x6E) is set, and the player's athena profile doesn't have book_purchased (0xC57AD0,
// the name from 0xD17B0) in the calendar's season (0xC59D60: its season_num against the calendar's SeasonNumber), nor, with
// bEnableCreativeModeLimitedAccessForFounders (+0x6F), their common_core Token:founderspack_1. The date is
// GetCreativeModeLimitedAccessEndTime (0x2F6BA10): UFortGlobals' CreativeModeLimitedAccessEndTime (+0x70), an FString read
// by FDateTime::ParseIso8601 (0x17B0080). All three are Config and none is set by 7.00's shipped DefaultGame.ini: Epic's
// hotfix turned them on. So the lobby hotfix (services/fortnite/cloudstorage.js) gives 7.00 on the three while Season 7's
// replay is before 13 December: limited access on, founders not let in (Update v7.00 names Battle Pass owners only), and the
// end time the moment the replay reaches 13 December on the host's clock (the replay's own date is 2018's; the tile shows
// when it opens here). From 13 December, on builds Epic shipped after it (7.10 and Season 8) and with the admin panel's
// switch off it turns limited access off (inCreativeEarlyAccess). The client asks for the hotfix at start-up and again on
// coming back to the lobby and before matchmaking, so the tile opens on the next of those. The matchmaking refusal stays
// behind it (services/matchmaking/ticket.js).
export function creativeAccessGlobals(build, now = new Date()) {
  if (!hasCreative(build)) return [];
  if (!inCreativeEarlyAccess(build, now)) return ["bEnableCreativeModeLimitedAccess=false"];
  const opens = nextReplayOf(allIslandsDay, now, null, creativeSeason);
  return ["bEnableCreativeModeLimitedAccess=true", "bEnableCreativeModeLimitedAccessForFounders=false",
    `CreativeModeLimitedAccessEndTime=${opens.toISOString()}`];
}

// Early access goes by the party's leader (Core-Backend #375). Update v7.00 gave Battle Pass owners "early access to their
// own Creative island", and Epic let players without the pass play on an owner's server: a party's Creative match is its
// leader's, so its other players may follow a leader who may play. 7.00's client asks for a ticket per player, its leader's
// first (the leader's client starts matchmaking and the others' follow it), each naming the whole party (partyPlayerIds);
// nothing in a ticket says who leads. So the first Creative ticket of a party is its leader's: when that player may play,
// the party's other players' tickets that come within `followMs` pass as their guests. A new round starts when the window
// has passed or the same leader asks again; a party whose first ticket was refused lets nobody in as a guest.
export function creativePartyHosts({ followMs = 60_000, now = () => Date.now() } = {}) {
  const rounds = new Map();
  const keyOf = (party) => [...new Set(party)].sort().join(",");
  return {
    // The leader a guest follows (their account id), or null; `entitled` is whether accountId may play themself.
    ticket(accountId, party, entitled) {
      const at = now();
      for (const [key, round] of rounds) if (at - round.at > followMs) rounds.delete(key);
      if (party.length < 2 || !party.includes(accountId)) return null;
      const key = keyOf(party);
      const round = rounds.get(key);
      // A refused first ticket gives way to a player who may play: should a member's ticket ever come before their
      // leader's, the leader's still opens the round. (A leader without the pass can't start Creative from 7.00's lobby:
      // its "Start a server" tile is locked for them, Core-Backend #379.)
      if (!round || round.leader === accountId || (entitled && !round.entitled)) {
        rounds.set(key, { leader: accountId, entitled, at });
        return null;
      }
      return round.entitled ? round.leader : null;
    }
  };
}

// Season 7's replay date now ("YYYY-MM-DD"), and how many days are left until 13 December 2018 on it (0 once there).
export const creativeReplayDay = (now = new Date()) => seasonMoment(now, null, creativeSeason).toISOString().slice(0, 10);
export const daysUntilIslandsForEveryone = (now = new Date()) =>
  Math.max(0, Math.ceil((allIslandsDay - seasonMoment(now, null, creativeSeason).getTime()) / 86_400_000));

// The early access refusal (Core-Backend #375): what the player was refused for and how they get in. 7.00's client has no
// text of its own for a refused ticket but its "Weird. We couldn't connect to the match.", so this is the backend console's
// and the error's message.
export function earlyAccessMessage(now = new Date()) {
  const days = daysUntilIslandsForEveryone(now);
  return `Creative is in early access for Season 7 Battle Pass owners until 13 December 2018 (Update v7.00), and Season 7's ` +
    `replay is on ${creativeReplayDay(now)}, ${days} day${days === 1 ? "" : "s"} before it. Buy the Season 7 Battle Pass in the ` +
    "lobby's Battle Pass tab, play in a party whose leader has it, or wait until the replay reaches 13 December; a host " +
    "can move it there with the admin panel's " +
    "Season 7 events page, Season start (day 1), set at least 7 days back, or turn off Creative early access on its Creative page";
}

export const plotsOf = (profile) => Object.entries(profile.items).filter(([, item]) => isPlot(item));

// 7.10's (CL-4667333) islands: Update v7.10's "A cold front brings in 4 new Winter themed Islands you can select from the
// player Rift on the starter island" and "Players now have 2 total 'The Block' Islands instead of 1" (Update v7.01's "The
// Block: New 5th Island to build on"). 7.10's paks add two plot definitions under /Game/Playgrounds/Items/Plots:
// Arctic_Medium ("Arctic Island {islandIndex}", BasePlayset PID_Playset_60x60_Composed_Arctic, 65 x 65) and
// TheBlock_Season7 ("The Block {islandIndex}", PID_Temp_Island_Flat_60x60_001, 65 x 65, SortIndex 3; Temperate_Medium's is
// 1). So a 7.10 request gives an entitled account four Arctic islands and two Blocks beside its four islands, numbered
// each from 1. 7.00's data has neither definition, so a 7.00 request gives only the four, and a 7.00 client isn't sent the
// six an account got on 7.10 (gamedata/templates.js, as any template its data lacks); they wait for a 7.10 client.
const arcticPlotTemplateId = "CreativePlot:arctic_medium";
const blockPlotTemplateId = "CreativePlot:theblock_season7";
const plotSetsBuild = 4667333;
// 7.20's (CL-4727874) Frosty Fortress: Update v7.20's "A brand new arctic island debuts in Creative ... A new selectable
// arctic island with structures already placed on it. This island is ready for games to be played right away!" 7.20's
// paks add Arctic_Competitive_Medium1 ("Frosty Fortress {islandIndex}", BasePlayset
// PID_Playset_60x60_Composed_Arctic_Competitive, 65 x 65). So a 7.20 request gives an entitled account one beside the
// others (🟡 how many Epic gave isn't in the notes: one, as the definition's own number says), and an earlier client isn't
// sent it.
const frostyFortressPlotTemplateId = "CreativePlot:arctic_competitive_medium1";
const frostyFortressBuild = 4727874;
// Season 8's islands (PongooDev/CoreV2#645), each a FortCreativeRealEstatePlotItemDefinition under
// /Game/Playgrounds/Items/Plots in 8.30's and 8.51's paks. Update v8.10's "New Islands: Sandbar Island ... Volcano Island":
// Sandbar_Large ("Sandbar Island {islandIndex}", PID_Playset_105x105_Composed_Sandbar, 105 x 105) and Volcano_Large
// ("Volcano Island {islandIndex}", PID_Playset_60x60_Composed_Volcano, 65 x 65); Content Update v8.11's "Black Glass Island":
// BlackGlass_Medium (PID_Playset_60x60_Composed_BlackGlass, 65 x 65). No 8.10 or 8.11 build is supported, so they come from
// 8.20 (CL-5625478), the first after 8.00 (whose notes add no island). Update v8.30's "Added new Tropical Island" and
// "Added new Rivers Edge Island ... using the new Military set": Tropical_Medium (PID_Playset_60x60_Composed_Tropical) and
// Military_Medium ("Rivers Edge Island {islandIndex}", PID_Playset_60x60_Composed_Military), from 8.30 (CL-5793395).
// Razor_Medium (PID_Playset_60x60_Composed_Razor) is in 8.30's paks too but was never released: no patch note adds it, its
// DisplayName is still Arctic Island's, and Update v10.10's list of the islands available doesn't name it; so no account
// gets one. 🟡 How many of each Epic gave isn't in the notes: one, as for the Frosty Fortress.
const sandbarPlotTemplateId = "CreativePlot:sandbar_large";
const volcanoPlotTemplateId = "CreativePlot:volcano_large";
const blackGlassPlotTemplateId = "CreativePlot:blackglass_medium";
const season8IslandsBuild = 5625478;
const tropicalPlotTemplateId = "CreativePlot:tropical_medium";
const riversEdgePlotTemplateId = "CreativePlot:military_medium";
const tropicalIslandsBuild = 5793395;
// Update v9.00's "Added Meadow Island - a 105x105 tiles flat, grass island": FlatGrass_Large ("Meadow Island {islandIndex}",
// PID_Playset_105x105_Composed_FlatGrass, 105 x 105), new in 9.00's (CL-6337466) paks; 9.01's and 9.10's add no other plot.
// One, as for Season 8's.
const meadowPlotTemplateId = "CreativePlot:flatgrass_large";
const meadowIslandBuild = 6337466;
// Update v9.20's "New Canyon Island: A desert themed canyon with a river cutting through": Desert_Large ("Canyon Island",
// PID_Playset_105x105_Composed_Desert, 105 x 105, bIsAvailableToUsers), new in 9.20's (CL-6822798) paks. One, as for
// Meadow. 9.20's paks also add Loki_Large ("Prop Hunt Farm"), which no update note names: not given.
const canyonPlotTemplateId = "CreativePlot:desert_large";
const canyonIslandBuild = 6822798;
// A player's island types: the plot definition, how many of it an account gets (the island limit of that type), the first
// build that has it, and its display name without the {islandIndex} (the definitions' own names, above).
export const playerPlotTypes = [
  { templateId: plotTemplateId, count: plotCount, firstBuild: creativeProfileBuild, name: "Island" },
  { templateId: arcticPlotTemplateId, count: 4, firstBuild: plotSetsBuild, name: "Arctic Island" },
  { templateId: blockPlotTemplateId, count: 2, firstBuild: plotSetsBuild, name: "The Block" },
  { templateId: frostyFortressPlotTemplateId, count: 1, firstBuild: frostyFortressBuild, name: "Frosty Fortress" },
  { templateId: sandbarPlotTemplateId, count: 1, firstBuild: season8IslandsBuild, name: "Sandbar Island" },
  { templateId: volcanoPlotTemplateId, count: 1, firstBuild: season8IslandsBuild, name: "Volcano Island" },
  { templateId: blackGlassPlotTemplateId, count: 1, firstBuild: season8IslandsBuild, name: "Black Glass Island" },
  { templateId: tropicalPlotTemplateId, count: 1, firstBuild: tropicalIslandsBuild, name: "Tropical Island" },
  { templateId: riversEdgePlotTemplateId, count: 1, firstBuild: tropicalIslandsBuild, name: "Rivers Edge Island" },
  { templateId: meadowPlotTemplateId, count: 1, firstBuild: meadowIslandBuild, name: "Meadow Island" },
  { templateId: canyonPlotTemplateId, count: 1, firstBuild: canyonIslandBuild, name: "Canyon Island" },
  // 10.10's (CL-7955722) own: only made with the Island Select's Create (CreateNewIsland, below), never given.
  { templateId: "CreativePlot:icelake_large", count: 0, firstBuild: 7955722, name: "Ice Lake Island" },
  { templateId: "CreativePlot:desert_large_02", count: 0, firstBuild: 7955722, name: "Wasteland Island" },
  { templateId: "CreativePlot:volcano_large_02", count: 0, firstBuild: 7955722, name: "Caldera Island" },
  { templateId: "CreativePlot:kevin_large", count: 0, firstBuild: 7955722, name: "Kevin Floating Island" },
  { templateId: "CreativePlot:flatgrid_large", count: 0, firstBuild: 7955722, name: "Grid Island" },
  // Update v10.20's "Arid Island - A desert themed canyon with high peaks and jagged rocks": Pandora_Large ("Arid Island
  // {islandIndex}", PID_Playset_105x105_Composed_Pandora, 105 x 105, bIsAvailableToUsers), new in 10.20's (CL-8456527) paks;
  // made with the Island Select's Create as 10.10's.
  { templateId: "CreativePlot:pandora_large", count: 0, firstBuild: 8456527, name: "Arid Island" },
  // 11.00's Island Select (Creative_CreateIsland_UI's IslandTemplateDefinitions, CL-9603448's paks) adds TheHub_01 ("Grassy
  // Hill Hub {islandIndex}", PID_Playset_60x60_Composed_Hub, 65 x 65) and FlatGrass_LargeV2 ("Shoreline Island
  // {islandIndex}", PID_Playset_105x105_Composed_FlatGrassV2, 105 x 105), both bIsAvailableToUsers. Lagoon_Large, S11_Hub_01
  // and Loki_Large_02-04 are in the paks but not in its list.
  { templateId: "CreativePlot:thehub_01", count: 0, firstBuild: 9562734, lastBuild: 16163563, name: "Grassy Hill Hub" },
  { templateId: "CreativePlot:flatgrass_largev2", count: 0, firstBuild: 9562734, name: "Shoreline Island" },
  // 12.00's Island Select (Creative_CreateIsland_UI's IslandTemplateDefinitions, CL-11556442's paks) adds five, all
  // bIsAvailableToUsers: SandBar_LargeV2 ("Archipelago Island {islandIndex}", PID_Playset_105x105_Composed_SandBarV2),
  // Escape_Large ("Horseshoe Island {islandIndex}", PID_Playset_105x105_Composed_Escape), Shark_Large ("The Shark",
  // PID_Playset_105x105_Shark_Island, 105 x 215), TheHub_FlatGrid ("Flat Grid Hub {islandIndex}") and TheHub_FloatingIsland
  // ("Floating Island Hub {islandIndex}"), both 65 x 65 hubs (PongooDev/CoreV2#1009). 🟡 From 12.00: the 11.10-11.50 lists
  // weren't read (no FModel instance of them); the reporter names them as 12.00's.
  { templateId: "CreativePlot:sandbar_largev2", count: 0, firstBuild: 11556442, name: "Archipelago Island" },
  { templateId: "CreativePlot:escape_large", count: 0, firstBuild: 11556442, name: "Horseshoe Island" },
  { templateId: "CreativePlot:shark_large", count: 0, firstBuild: 11556442, name: "The Shark" },
  { templateId: "CreativePlot:thehub_flatgrid", count: 0, firstBuild: 11556442, lastBuild: 16163563, name: "Flat Grid Hub" },
  { templateId: "CreativePlot:thehub_floatingisland", count: 0, firstBuild: 11556442, lastBuild: 16163563, name: "Floating Island Hub" },
  // 13.30's Island Select (the same list, CL-13884634's paks) has one more, Arena_Large_01, "Arena Island {islandIndex}" there and "Fortilla
  // Island {islandIndex}" from 13.40 (CL-14113327), which adds Arena_Large_02 beside it ("Debris Island {islandIndex}"). The client shows its own
  // build's names and pictures. Their playset is PID_Playset_105x105_Arena_01_Island (_02_), whose level is in each build's paks: 13.30's
  // Arena_Fortilla2_P, 13.40's Fortilla_Island_105x105_P. 13.00's and 13.20's paks have neither island, playset nor level. 🟡 12.10's to 12.61's weren't read.
  { templateId: "CreativePlot:arena_large_01", count: 0, firstBuild: 13884634, name: "Fortilla Island" },
  { templateId: "CreativePlot:arena_large_02", count: 0, firstBuild: 14113327, name: "Debris Island" },
  // 15.50's Island Select (the same list, CL-15526472's paks; 15.30's has none of them) adds the Large Islands, FlatGrid_Giant ("Large Grid Island
  // {islandIndex}") and Oasis_Giant ("Oasis Island {islandIndex}"), 151 x 151, the XL island with the Spatial Thermometer's beta, 235 x 235, and two hubs, 65 x 65.
  { templateId: "CreativePlot:flatgrid_giant", count: 0, firstBuild: 15526472, name: "Large Grid Island" },
  { templateId: "CreativePlot:oasis_giant", count: 0, firstBuild: 15526472, name: "Oasis Island" },
  { templateId: "CreativePlot:flatgridbetathermometer_xl", count: 0, firstBuild: 15526472, lastBuild: 15526472, name: "[Beta] Spatial Thermometer - XL Grid Island" },
  { templateId: "CreativePlot:thehub_flatgrid_02", count: 0, firstBuild: 15526472, name: "Flat Grid Hub V2" },
  { templateId: "CreativePlot:thehub_floatingisland_02", count: 0, firstBuild: 15526472, name: "Floating Island Hub V2" },
  // 16.00's Island Select (CL-15685441's paks) has FlatGrid_Giant_BetaThermometerV2 ("BETA - Thermometer 2.0 - Large Grid Island {islandIndex}",
  // 151 x 151) in place of the XL one, whose item definition is gone from its paks (lastBuild, above); its other 30 are 15.50's.
  // 16.10's (CL-15913292) list is a table, DT_IslandTemplateDefinitions: the other 30, without the Thermometer 2.0 island, whose item its paks keep. Its
  // rows FlatGrid_XL, Mountain_XL and Mountain_XL_02 name items its paks don't have.
  // 16.40's (CL-16218553) table is without the three older hubs (TheHub_01, _FlatGrid and _FloatingIsland; lastBuild, above), as Update v16.40 says; their items are
  // still in its paks, so an island made of one stays.
  { templateId: "CreativePlot:flatgrid_giant_betathermometerv2", count: 0, firstBuild: 15685441, lastBuild: 15685441, name: "BETA - Thermometer 2.0 - Large Grid Island" }
];
// The island type of a plot template id (any case), or null.
export const playerPlotType = (templateId) => playerPlotTypes.find((type) => type.templateId.toLowerCase() === String(templateId ?? "").toLowerCase()) ?? null;
const plotSets = (build = currentBuild()) => playerPlotTypes.filter((type) => type.templateId === plotTemplateId || Number(build) >= type.firstBuild);

// Update v10.10's (CL-7955722) Island Select: "Create up to 50 islands", from the sixteen island types it lists (Temperate,
// Meadow, Arctic, Frosty Fortress, Ice Lake, Canyon, Wasteland, Tropical, Rivers Edge, Volcano, Sandbar, Caldera, Kevin
// Floating, Black Glass, Grid and The Block: the sixteen FortCreativeRealEstatePlotItemDefinitions of 10.10's
// /Game/Playgrounds/Items/Plots with bIsAvailableToUsers and a player island's {islandIndex} name; Razor_Medium, Loki_*,
// Temperate_Small and the Featured ones aren't), and its Deleted Islands tab. 10.10's server sends the commands itself:
// AFortPlayerControllerAthena's MakeNewCreativePlot_Implementation (0x12A0D90), DestroyCreativePlot_ (0x1293720) and
// RestoreCreativePlot_ (0x12AB490) are intact and send UFortMcpProfileCreative's CreateNewIsland {templateId} (wrapper
// 0x1E95200, NAME_CreateNewIsland), DeleteIsland {plotItemId} (0x1E954E0) and RestoreDeletedIsland {plotItemId} (0x1E96550)
// on McpDedicatedServerCommandUrl, then ClientBroadcastOn*CreativePlotFinished. The limit is the server's: its
// IsAtPlotLimit (0x129FEB0) reads the profile's max_island_plots stat (0x189CAC0, 1 when the stat is missing) into the
// replicated MaxPlotCount and counts the CreativePlot items whose deleted_at is FDateTime::MaxValue (missing or null:
// the item template's deleted_at, 0x17513A0, and the item loader 0x1743F30). A deleted island is its item with deleted_at
// set; it is restored with deleted_at removed.
// 🟡 "Once you have 50 islands and 5 deleted islands, the oldest deleted islands are permanently lost each time you create
// a new island": at most 55 plots are kept, and a create that would make more first loses the oldest deleted ones. The
// notes' "can be recovered for a limited time" gives no length: 30 days here, after which a deleted island is lost the
// next time the profile is opened.
export const islandSelectBuild = 7955722;
export const maxIslandPlots = 50;
export const maxDeletedIslands = 5;
export const deletedIslandDays = 30;
export const hasIslandSelect = (build = currentBuild()) => Number(build) >= islandSelectBuild;
export const isDeletedPlot = (item) => typeof item?.attributes?.deleted_at === "string" && item.attributes.deleted_at !== "";
// Lowest island number free among the account's islands of a type (deleted ones keep theirs).
export const freeIslandIndex = (profile, templateId) => {
  const used = new Set(plotsOf(profile).filter(([, item]) => String(item.templateId).toLowerCase() === templateId.toLowerCase())
    .map(([, item]) => Number(item.attributes?.islandIndex)));
  let index = 1;
  while (used.has(index)) index++;
  return index;
};
// The host's extra islands (gamedata/creativeplots.js), of no released type: they count for no limit of the player's own.
const isExtraPlot = (item) => !playerPlotType(item.templateId);

// The deleted islands that are lost now: past deletedIslandDays, then the oldest beyond what `room` leaves (the plots kept
// at most, less any about to be made). Each goes from the profile and onLost({plotItemId, item}) removes its files.
export function loseDeletedIslands(tracker, { now = new Date(), room = maxIslandPlots + maxDeletedIslands, onLost = () => {}, accountId = "" } = {}) {
  const plots = plotsOf(tracker.profile).filter(([, item]) => !isExtraPlot(item));
  const deleted = plots.filter(([, item]) => isDeletedPlot(item))
    .sort(([, a], [, b]) => String(a.attributes.deleted_at).localeCompare(String(b.attributes.deleted_at)));
  const expired = deleted.filter(([, item]) => now.getTime() - Date.parse(item.attributes.deleted_at) > deletedIslandDays * 86_400_000);
  const lost = new Set(expired.map(([plotItemId]) => plotItemId));
  for (const [plotItemId] of deleted) {
    if (plots.length - lost.size <= room) break;
    lost.add(plotItemId);
  }
  for (const plotItemId of lost) {
    const item = tracker.profile.items[plotItemId];
    tracker.removeItem(plotItemId);
    if (tracker.profile.stats.attributes.last_used_plot === plotItemId) tracker.removeStat("last_used_plot");
    onLost({ plotItemId, item });
    log("Creative", `${accountId || "An account"}'s deleted island ${plotItemId} (${item.templateId}) is lost for good`);
  }
  return lost.size;
}

// One of each extra island the host's switch offers on this build; returns how many it offers. One the player deleted isn't
// given again (it can be restored).
function settleExtraIslands(tracker, accountId) {
  const offered = unreleasedPlots();
  const held = new Set(plotsOf(tracker.profile).map(([, item]) => String(item.templateId).toLowerCase()));
  const missing = offered.filter((templateId) => !held.has(templateId.toLowerCase()));
  for (const templateId of missing) {
    tracker.addItem(crypto.randomUUID(), { templateId, attributes: { islandIndex: 1, item_seen: false }, quantity: 1 });
  }
  if (missing.length) log("Creative", `${accountId}: ${missing.length} unreleased island${missing.length === 1 ? "" : "s"} given (the admin panel's switch)`);
  return offered.length;
}

// The account's islands, once it is entitled, on 7.00 and later: four, from 7.10 four Arctic islands and two Blocks, from
// 7.20 a Frosty Fortress, from 8.20 a Sandbar, a Volcano and a Black Glass island, from 8.30 a Tropical and a Rivers Edge
// island, from 9.00 a Meadow island, and from 9.20 a Canyon island. From 10.10 the player makes their own (above): the
// profile gets max_island_plots, keeps the islands it has, loses its expired deleted ones (onLost, loseDeletedIslands),
// and 🟡 an account with no island at all gets one Island to start from.
// Returns how many were given.
export function settleCreativePlots(session, now = new Date(), { onLost } = {}) {
  if (!hasCreative() || !creativeEntitled(session, now)) return 0;
  const tracker = session.profile("creative");
  if (hasIslandSelect()) {
    // The gameserver counts every island it is sent against max_island_plots, so the host's extra ones raise it.
    const extras = settleExtraIslands(tracker, session.accountId);
    if (tracker.profile.stats.attributes.max_island_plots !== maxIslandPlots + extras) tracker.setStat("max_island_plots", maxIslandPlots + extras);
    loseDeletedIslands(tracker, { now, onLost, accountId: session.accountId });
    if (plotsOf(tracker.profile).some(([, item]) => !isExtraPlot(item))) return 0;
    tracker.addItem(crypto.randomUUID(), { templateId: plotTemplateId, attributes: { islandIndex: 1, item_seen: false }, quantity: 1 });
    log("Creative", `${session.accountId}: their first Creative island given (10.10's Island Select makes the others)`);
    return 1;
  }
  let given = 0;
  for (const { templateId, count } of plotSets()) {
    const have = plotsOf(tracker.profile).filter(([, item]) => String(item.templateId).toLowerCase() === templateId.toLowerCase());
    const used = new Set(have.map(([, item]) => item.attributes?.islandIndex));
    let added = 0;
    for (let index = 1; have.length + added < count && index <= count * 2; index++) {
      if (used.has(index)) continue;
      tracker.addItem(crypto.randomUUID(), { templateId, attributes: { islandIndex: index, islandName: "", item_seen: false }, quantity: 1 });
      added++;
    }
    given += added;
  }
  if (given) log("Creative", `${session.accountId}: ${given} Creative island${given === 1 ? "" : "s"} given (${ownsCreativeBattlePass(session) ? "Season 7 Battle Pass" : "no early access now"})`);
  return given;
}

// The plot item of the account's creative profile with that id, or null.
export function plotItem(profile, plotItemId) {
  const item = profile.items[String(plotItemId ?? "")];
  return isPlot(item) ? item : null;
}

const plotNotFound = (plotItemId) => new McpError("errors.com.epicgames.fortnite.item_not_found", `Item ${plotItemId} not found`, [String(plotItemId)]);

// SetLastUsedCreativePlot {plotItemId} (dedicated server; 7.00's sender sub_C65E80 through its wrapper 0x15B6A40): the
// island the player last loaded.
export function setLastUsedPlot({ req, tracker }) {
  const plotItemId = String(req.body?.plotItemId ?? "");
  if (!plotItem(tracker.profile, plotItemId)) throw plotNotFound(plotItemId);
  if (tracker.profile.stats.attributes.last_used_plot !== plotItemId) tracker.setStat("last_used_plot", plotItemId);
  // 10.10's item loader reads last_used_date (the Island Select's FCreativeIslandData LastLoadedDate); 🟡 set here, where
  // the server reports the load.
  if (hasIslandSelect()) tracker.setItemAttribute(plotItemId, "last_used_date", new Date().toISOString());
}

// ModifyCreativePlotPermissions {permission, accountIds} (dedicated server; sub_C97DA0 through 0x15B5410): who may build on
// the owner's island. The request's EFortCreativePlotPermission comes as its name ("Private", "Public") or its value
// (0, 1); the stat keeps the struct's own field names, as JSON to UStruct reads them (case-insensitively).
const permissionNames = ["Private", "Public"];
const accountIdPattern = /^[0-9a-f]{32}$/i;
const maxWhiteList = 100;
export function permissionOf(value) {
  if (typeof value === "number") return permissionNames[value] ?? null;
  const name = String(value ?? "").replace(/^EFortCreativePlotPermission::/, "");
  return permissionNames.find((known) => known.toLowerCase() === name.toLowerCase()) ?? null;
}
// 7.30 (CL-4834550) keeps the permissions per island: the command gains the island ({plotItemId, permission,
// accountIds}; UFortMcpProfileCreative::ModifyCreativePlotPermissions, 7.30 to 11.00's SDKs) and the plot item gains
// PermissionData, which the item loader reads from its "permissions" attribute as the same struct (10.40 0x16DF540: a
// JSON object to FFortCreativePlotPermissionData). Kept in the stat, the island's choice never reached its item, so the
// island settings showed the old one again and the island reloaded with it (PongooDev/CoreV2#874).
export const plotPermissionsBuild = 4834550;
export function modifyPlotPermissions({ req, tracker }) {
  const permission = permissionOf(req.body?.permission);
  if (!permission) {
    throw new McpError("errors.com.epicgames.validation.validation_failed", `Invalid permission ${JSON.stringify(req.body?.permission ?? null)}`);
  }
  const given = Array.isArray(req.body?.accountIds) ? req.body.accountIds : [];
  const whiteList = [...new Set(given.map(String).filter((id) => accountIdPattern.test(id)))].slice(0, maxWhiteList);
  if (Number(currentBuild()) < plotPermissionsBuild) {
    tracker.setStat("creative_plot_permissions", { permission, whiteList });
    return;
  }
  const plotItemId = String(req.body?.plotItemId ?? "");
  if (!plotItem(tracker.profile, plotItemId)) throw plotNotFound(plotItemId);
  tracker.setItemAttribute(plotItemId, "permissions", { permission, whiteList });
}
// SetCreativePlotMetadata {plotItemId, locale, title, tagline, youtubeVideoId, introduction} (dedicated server; 7.40,
// CL-5046157: the island menu's Description tab, through AFortPlayerControllerAthena::UpdateCreativePlotData, whose body
// Core's gameserver restores; PongooDev/CoreV2#545): the island's description, in the plot item's attributes the client's
// item loader (0x118B0A0) reads into IslandInfoLocale, IslandTitle, IslandTagline, YoutubeVideoId and IslandIntroduction.
// The game's _Validate (0xDB4340) has checked the lengths the player sent (a title of 3 to 40, an introduction up to
// 1024, a locale up to 10), which are the limits here; the tagline and video are the plot's own, which the server sends
// back unchanged.
const metadataLimits = { locale: [0, 10], title: [3, 40], tagline: [0, 1024], youtubeVideoId: [0, 64], introduction: [0, 1024] };
// On builds with island tags (in 14.50 to 15.30) the command also has descriptionTags: the tag
// names My Island's Description tab picked (AFortPlayerControllerAthena::UpdateCreativeIslandDescriptionTags, intact: only
// for the player's own island), which the item loader (15.21 0x28B9500) reads from the attribute of the same name. That
// command carries the island's own title, "" for one never named, so a title that doesn't change is always taken.
const metadataAttributes = { locale: "locale", title: "title", tagline: "tagline", youtubeVideoId: "youtube_video_id", introduction: "introduction" };
// An island's tags as they are kept: names, each once. A name is the game's own text ("Hide & Seek", "Difficulty: Easy", even
// "Economy " with its space), so nothing is trimmed; the game drops any that its CreativeIslandDescriptionTagsWhitelist lacks.
const maxDescriptionTags = 16;
export const descriptionTagsOf = (value) => [...new Set((Array.isArray(value) ? value : [])
  .filter((tag) => typeof tag === "string" && /^[^"\\\u0000-\u001f\u007f]{1,64}$/.test(tag)))].slice(0, maxDescriptionTags);
export function setPlotMetadata({ req, tracker }) {
  const plotItemId = String(req.body?.plotItemId ?? "");
  const plot = plotItem(tracker.profile, plotItemId);
  if (!plot) throw plotNotFound(plotItemId);
  const values = {};
  for (const [field, [min, max]] of Object.entries(metadataLimits)) {
    const value = String(req.body?.[field] ?? "");
    const unchanged = value === String(plot.attributes?.[metadataAttributes[field]] ?? "");
    if (!unchanged && (value.length < min || value.length > max)) {
      throw new McpError("errors.com.epicgames.validation.validation_failed", `${field} is ${min} to ${max} characters`, [field]);
    }
    values[metadataAttributes[field]] = value;
  }
  for (const [attribute, value] of Object.entries(values)) {
    if (plot.attributes?.[attribute] !== value) tracker.setItemAttribute(plotItemId, attribute, value);
  }
  if (Array.isArray(req.body?.descriptionTags)) {
    const tags = descriptionTagsOf(req.body.descriptionTags);
    if (JSON.stringify(tags) !== JSON.stringify(plot.attributes?.descriptionTags ?? [])) tracker.setItemAttribute(plotItemId, "descriptionTags", tags);
  }
}
// The profile's third command, SetCreativePlotIslandName {plotItemId, islandName} (client), has no sender in 7.00 (only its
// FName's initialiser references it: services/mcp/commands/index.js), so it stays unknown and islandName stays "".

// 10.10's Island Select commands (dedicated server; see islandSelectBuild). onLost removes a lost island's files.
const islandRefused = (code, message, vars = []) => new McpError(`errors.com.epicgames.fortnite.${code}`, message, vars);
// Without the extra ones that aren't sent now (the switch off, or another build's).
export const activePlots = (profile) => plotsOf(profile).filter(([, item]) => !isDeletedPlot(item) && (!isExtraPlot(item) || offersUnreleasedPlot(item.templateId)));
export const maxPlotsOf = (profile) => Number(profile.stats.attributes.max_island_plots ?? 1);
// A plot template id as the server sends it (UFortCreativeRealEstatePlotItemDefinition's template id, "CreativePlot:<name>",
// or the bare name), if it is a player island type of this build.
export function createdPlotType(templateId, build = currentBuild()) {
  // A link's islandType may be the definition's object path (/Game/Playgrounds/Items/Plots/Desert_Large.Desert_Large).
  const name = String(templateId ?? "").replace(/^CreativePlot:/i, "").replace(/^.*[/.]/, "");
  const type = playerPlotType(`CreativePlot:${name}`);
  return type && Number(build) >= type.firstBuild && Number(build) <= (type.lastBuild ?? Infinity) ? type : null;
}

// 10.20 (CL-8456527) gives CreateNewIsland a locale and title ({templateId, locale, title}) and adds Update v10.20's
// "Duplicate" button ("Added 'Duplicate' button to the Game Creation menu to allow players to create a quick duplicate of an
// existing island"): DuplicateIsland {islandId, locale, newTitle}, and CreateNewIslandFromLinkCode {linkCode, locale,
// title}, AFortPlayerControllerAthena's DuplicateCreativePlot and MakeNewCreativePlotFromLinkCode (10.20's SDK, with
// ClientBroadcastOnDuplicateCreativePlotFinished). A title of 3 to 40 characters (SetCreativePlotMetadata's limits) is the
// new island's title, else it keeps its type's name.
const titleAttributes = (locale, title) => {
  const cleanTitle = String(title ?? "").trim();
  const cleanLocale = String(locale ?? "").trim();
  return { ...(cleanTitle.length >= metadataLimits.title[0] && cleanTitle.length <= metadataLimits.title[1] ? { title: cleanTitle } : {}),
    ...(cleanTitle && cleanLocale && cleanLocale.length <= metadataLimits.locale[1] ? { locale: cleanLocale } : {}) };
};

// A new island of a type within the limit: its item (numbered after the account's others of the type), or a refusal.
function makeIsland(tracker, session, type, attributes, { onLost } = {}) {
  const active = activePlots(tracker.profile).length;
  if (active >= maxPlotsOf(tracker.profile)) {
    throw islandRefused("island_limit_reached", `Too many islands (${active} of ${maxPlotsOf(tracker.profile)})`, [String(maxPlotsOf(tracker.profile)), String(active)]);
  }
  loseDeletedIslands(tracker, { room: maxIslandPlots + maxDeletedIslands - 1, onLost, accountId: session?.accountId });
  const plotItemId = crypto.randomUUID();
  const islandIndex = freeIslandIndex(tracker.profile, type.templateId);
  // 🟡 last_used_date now: 10.10's Island Select loads the list's first island after a create, and Core's server lists the
  // islands by last use (PongooDev/CoreV2 LoadCreativePlots), so the new one is first and loads into the player's rift.
  tracker.addItem(plotItemId, { templateId: type.templateId, attributes: { islandIndex, item_seen: false, last_used_date: new Date().toISOString(), ...attributes }, quantity: 1 });
  return { plotItemId, islandIndex };
}

// CreateNewIsland {templateId[, locale, title]}: a new, empty island of that type.
export function createNewIsland({ req, tracker, session }, { onLost } = {}) {
  const type = createdPlotType(req.body?.templateId);
  if (!type) throw islandRefused("item_not_found", `${String(req.body?.templateId ?? "")} isn't an island type`, [String(req.body?.templateId ?? "")]);
  const { plotItemId, islandIndex } = makeIsland(tracker, session, type, titleAttributes(req.body?.locale, req.body?.title), { onLost });
  log("Creative", `${session?.accountId ?? ""} made ${type.name} ${islandIndex} (${plotItemId})`);
}

// DuplicateIsland {islandId, locale, newTitle}: a new island of the same type with a copy of the island's save
// (copySave({from, to}), services/dss/dss.js copyIslandSave) and its description, under the new title.
export function duplicateIsland({ req, tracker, session }, { onLost, copySave = () => {} } = {}) {
  const sourceId = String(req.body?.islandId ?? "");
  const source = plotItem(tracker.profile, sourceId);
  if (!source) throw plotNotFound(sourceId);
  if (isDeletedPlot(source)) throw islandRefused("island_already_deleted", `Island ${sourceId} is deleted`, [sourceId]);
  const type = createdPlotType(source.templateId);
  if (!type) throw islandRefused("item_not_found", `${source.templateId} isn't an island type`, [String(source.templateId)]);
  const copied = Object.fromEntries(["tagline", "youtube_video_id", "introduction"].filter((name) => typeof source.attributes?.[name] === "string")
    .map((name) => [name, source.attributes[name]]));
  if (Array.isArray(source.attributes?.descriptionTags)) copied.descriptionTags = [...source.attributes.descriptionTags];
  const { plotItemId, islandIndex } = makeIsland(tracker, session, type, { ...copied, ...titleAttributes(req.body?.locale, req.body?.newTitle) }, { onLost });
  copySave({ from: sourceId, to: plotItemId });
  log("Creative", `${session?.accountId ?? ""} duplicated their island ${sourceId} as ${type.name} ${islandIndex} (${plotItemId})`);
}

// CreateNewIslandFromLinkCode {linkCode, locale, title}: a new island of the published island's type with a copy of the
// version its code serves (findLink(code): the code's link; storeSave({to, link}) writes its file as the island's).
export function createNewIslandFromLinkCode({ req, tracker, session }, { onLost, findLink = () => null, storeSave = () => {} } = {}) {
  const code = String(req.body?.linkCode ?? "");
  const link = findLink(code);
  if (!link) throw islandRefused("item_not_found", `No island has the code ${code}`, [code]);
  const type = createdPlotType(link.islandType);
  if (!type) throw islandRefused("item_not_found", `${link.islandType} isn't an island type of this build`, [String(link.islandType)]);
  const { plotItemId, islandIndex } = makeIsland(tracker, session, type, titleAttributes(req.body?.locale, req.body?.title), { onLost });
  storeSave({ to: plotItemId, link });
  log("Creative", `${session?.accountId ?? ""} made ${type.name} ${islandIndex} (${plotItemId}) from the code ${code}`);
}

// DeleteIsland {plotItemId}: the island goes to the Deleted Islands tab.
export function deleteIsland({ req, tracker, session }) {
  const plotItemId = String(req.body?.plotItemId ?? "");
  const plot = plotItem(tracker.profile, plotItemId);
  if (!plot) throw plotNotFound(plotItemId);
  if (isDeletedPlot(plot)) throw islandRefused("island_already_deleted", `Island ${plotItemId} is already deleted`, [plotItemId]);
  tracker.setItemAttribute(plotItemId, "deleted_at", new Date().toISOString());
  log("Creative", `${session?.accountId ?? ""} deleted their island ${plotItemId}`);
}

// RestoreDeletedIsland {plotItemId}: a deleted island back, within the limit.
export function restoreDeletedIsland({ req, tracker, session }) {
  const plotItemId = String(req.body?.plotItemId ?? "");
  const plot = plotItem(tracker.profile, plotItemId);
  if (!plot) throw plotNotFound(plotItemId);
  if (!isDeletedPlot(plot)) throw islandRefused("island_not_deleted", `Island ${plotItemId} is not deleted`, [plotItemId]);
  const active = activePlots(tracker.profile).length;
  if (active >= maxPlotsOf(tracker.profile)) {
    throw islandRefused("island_limit_reached", `Too many islands (${active} of ${maxPlotsOf(tracker.profile)})`, [String(maxPlotsOf(tracker.profile)), String(active)]);
  }
  tracker.removeItemAttribute(plotItemId, "deleted_at");
  log("Creative", `${session?.accountId ?? ""} restored their island ${plotItemId}`);
}

// UpdatePlotPublishInfo {plotItemId, linkCode, linkVersion} (7.40's FName, CL-5046157; 10.10's item loader reads
// island_code, last_published_version and last_published_date): the island's code and version after the server's publish.
// Re-publishing keeps the code (services/links/islands.js), so the item gets the same code with a new version.
export function updatePlotPublishInfo({ req, tracker }) {
  const plotItemId = String(req.body?.plotItemId ?? "");
  if (!plotItem(tracker.profile, plotItemId)) throw plotNotFound(plotItemId);
  const linkCode = String(req.body?.linkCode ?? "").slice(0, 32);
  const linkVersion = Number.isInteger(req.body?.linkVersion) ? req.body.linkVersion : Number.parseInt(req.body?.linkVersion, 10) || 0;
  setPublishInfo(tracker, plotItemId, linkCode, linkVersion);
}
export function setPublishInfo(tracker, plotItemId, linkCode, linkVersion, now = new Date()) {
  tracker.setItemAttribute(plotItemId, "island_code", linkCode);
  tracker.setItemAttribute(plotItemId, "last_published_version", linkVersion);
  tracker.setItemAttribute(plotItemId, "last_published_date", now.toISOString());
}
