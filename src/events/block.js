import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig } from "./events.js";

// Season 7's The Block (PongooDev/CoreV2#476): the slab that landed on Risky Reels and showed a community-built Creative
// island each update. It isn't downloaded from Epic's island storage: every build it shows is a level in the paks, placed
// by the map's own blueprints, and the calendar's client-events channel picks which. How the two builds play it (FModel,
// each build's paks):
// - Athena_Terrain streams Athena_POI_Foundations (always loaded), whose level Blueprint and BP_SlabScripting_2
//   (Athena/Prototype/Blueprints/Slab/BP_SlabScripting, replicated, always relevant) run it. On the server
//   BP_SlabScripting watches its calendar names with a FortAsyncAction_CalendarEventWatcher each; the first one active
//   (OnEventActive) sets SlabPOIChanged, and only the first (LevelStateSetup): a match keeps the Block it started with.
//   OnRep_SlabPOIChanged then tells the level Blueprint (bound at its BeginPlay, or called at once when the value came
//   first), which acts only with authority.
// - 7.00 (CL-4629139) watches R0 and R1 from BeginPlay. R0 sets 0: LevelShouldBeHidden(false), and the level Blueprint's
//   HideLevel turns Risky Reels' plot on (LF_Athena_POI_25x30_2, Athena_POI_DriveIn_001, Dynamic_StartDisabled:
//   ABuildingFoundation::SetDynamicFoundationEnabled(true), which CoreV2 restores from 6.20). R1 sets 1:
//   LevelShouldBeHidden(true), and HideLevel's SpawnSlabBP spawns BP_SlabMesh (the slab, at 110336, 35726, -570) and two
//   BP_BlockSign (all replicated). 7.00 has none of the community builds. With neither event on, neither Risky Reels nor
//   the slab is there: an empty crater (CoreV2#476's report).
// - 7.10 (CL-4667333) watches slab1 to slab4 once the match's playlist has loaded (the game state's OnCurrentPlaylistLoaded),
//   unless its HotfixSlabDisabled (AthenaGameData Default.Slab.Disabled, 0 in its paks) reads 1. slabN sets N - 1 and
//   LoadSlabPOI turns plot SLAB_N on (each an LF_Athena_POI_25x25, Dynamic_StartDisabled, streaming Athena/Maps/Block/
//   7_10's level): SLAB_1 Block_25x25_Grimy_Greens, SLAB_2 _Risky_Runways, SLAB_3 _Risky_Market (Mysterious Markets),
//   SLAB_4 _Risky_FFA (DM Arena), in the order the Fortnite Wiki dates them. Disabled turns SLAB_BLANK on
//   (Athena/Maps/Block/POI_Block_Blank: the slab and its signs) and watches nothing. With no slab event and the switch off,
//   no plot: the empty crater again. 7.10's paks no longer have Risky Reels.
// - 7.20 (CL-4727874) the same way with two: SLAB_1 streams Athena/Maps/Block/7_20's Block_25x25_LoomingLlama, SLAB_2
//   Block_25x25_OmegaPyramid (Athena_POI_Foundations' plots), BP_SlabScripting watching slab1 and slab2. 7.20's paks no
//   longer have 7.10's four.
// - 7.30 (CL-4834550) the same way, BP_SlabScripting watching slab1, slab2 and slab3: SLAB_1 streams Athena/Maps/Block/
//   7_30's Block_25x25_CoLLAMAsseum, SLAB_2 Block_25x25_StreetFestival, SLAB_3 POI_Block_Blank (the blank Block, which
//   Epic didn't show in 7.30: not served). 7.30's paks no longer have 7.20's two.
// - 7.40 (CL-5046157) the same way: SLAB_1 streams Athena/Maps/Block/7_30's Block_25x25_OilyOaks ("Oily Oaks",
//   MrSlickWillyz), SLAB_2 7_40's Block_25x25_ColossalCompound ("Colossal Compound", Aril_lian1), SLAB_3 POI_Block_Blank
//   (not served). 7.40's paks no longer have 7.30's two.
// - 8.00 (CL-5203069) the same way (CoreV2 #550): SLAB_1 streams Athena/Maps/Block/8_00's Block_25x25_CrypticCastle
//   ("Cryptic Castle", HellraiserGaming), SLAB_2 Block_25x25_TurtleTemple ("Turtle Temple", BOTIMUS-PRIME), SLAB_3
//   POI_Block_Blank (not served). 8.00's paks no longer have 7.40's two. Without a slab name its crater stays empty.
// - 8.20 (CL-5625478) the same way: SLAB_1 streams Athena/Maps/Block/8_20's Block_25x25_TropicalTreetops ("Tropical
//   Treetops", GingerJay91), SLAB_2 Block_25x25_MysteriousMansion ("Mysterious Mansion", FurryNenja), SLAB_3
//   POI_Block_Blank (not served); BP_SlabScripting still watches slab1 to slab3. 8.20's paks no longer have 8.00's two.
// - 8.30 (CL-5793395) the same way: SLAB_1 streams Athena/Maps/Block/8_30's Block_25x25_LlamaSphinx ("Llama Sphinx",
//   Prudiz), SLAB_2 Block_25x25_CordialCourtyard ("Cordial Courtyard", GonzoTheWizard), SLAB_3 POI_Block_Blank (not
//   served); BP_SlabScripting watches slab1 to slab3 as 8.20's. 8.30's paks no longer have 8.20's two.
// - 8.40 (CL-6005771): 8.30's Block exactly (the same two 8_30 levels on the same slabs, the same BP_SlabScripting), so it
//   plays block830's dates, the Fortnite Wiki's Cordial Courtyard from its own day, 17 April.
// - 8.50 (CL-6058028) the same way: SLAB_1 streams Athena/Maps/Block/8_50's Block_25x25_TrickyTracks ("Tricky Tracks",
//   Callum5tewart), SLAB_2 Block_25x25_AlienSanctuary ("Alien Sanctuary", Pr0Spartaner). 8.50's paks no longer have 8.30's
//   two (they keep 8_10's Harmony Hotel, which no slab streams).
// - 8.51 (CL-6165369): 8.50's Block exactly (the same two 8_50 levels, Harmony Hotel kept), so it plays block850's dates.
// - 9.00 (CL-6337466) the same way: SLAB_1 streams Athena/Maps/Block/9_00's Block_25x25_ModernMansion (MakaMakes_YT), SLAB_2
//   Block_25x25_CustomCarCarpet (Rallred84); BP_SlabScripting watches slab1 to slab3. 9.00's paks no longer have 8.50's two.
// - 9.01 (CL-6428087): 9.00's Block exactly (the same two 9_00 levels), so it plays block900's dates.
// - 9.10 (CL-6639283) the same way: SLAB_1 streams Athena/Maps/Block/9_10's Block_25x25_SwashBucklingSeas (TheBoneRattler),
//   SLAB_2 Block_25x25_SaltyScorpion (Josh822382); BP_SlabScripting watches slab1 to slab3. 9.10's paks no longer have 9.00's
//   two. CL-6573057 (Update v9.10, no paks here) plays its dates too.
// - 9.20 (CL-6822798) the same way: SLAB_1 streams Athena/Maps/Block/9_20's Block_25x25_Firebase_Omega (DrDoofenschmerz),
//   SLAB_2 Block_25x25_Mythical_Mayhem (TeamFusion), SLAB_3 the blank Block; BP_SlabScripting (the same Blueprint) watches
//   slab1 to slab3. 9.20's paks no longer have 9.10's two. 9.21 (CL-6922310) has the same three levels: it plays 9.20's.
// - 9.30 (CL-7095426, CoreV2 #729): Athena_POI_Foundations' SLAB_1 to SLAB_4 reference Looming Llama, Harmony Hotel,
//   Tricky Tracks and Omega Pyramid. BP_SlabScripting reads HotfixSlabDisabled at level 0: the coefficient is 1 but its
//   AthenaGameData row Default.Slab.Disabled is 0, so the Blueprint watches slab1 to slab4.
// - 9.40 (CL-7315705): SLAB_1 Cordial Courtyard, SLAB_2 Llama Sphinx (both Athena/Maps/Block/8_30's), SLAB_3 and SLAB_4 the
//   blank Block; it plays block940's dates.
// - 9.41 (CL-7609292): 9.40's Block exactly (the same SLAB_1 to SLAB_4 and SLAB_BLANK in its Athena_POI_Foundations, the
//   same BP_SlabScripting), so it plays block940's dates.
// - 10.00 (CL-7704164): SLAB_1 Tasty Tropics, SLAB_2 Dome Town (Athena/Maps/Block/10_00's), SLAB_3 and SLAB_4 the blank
//   Block; it plays block1000's dates, and CL-7658179 (Update v10.00, no paks here) too.
// - 10.10 (CL-7955722): SLAB_1 Rallred Valley (BobbyMcSwanson), SLAB_2 Magmatic Metallurgy (Feralidragon), both
//   Athena/Maps/Block/10_10's, SLAB_3 and SLAB_4 the blank Block; it plays block1010's dates.
// - 10.20 (CL-8456527): SLAB_1 Ironclad City (FiveWalnut), SLAB_2 Modern Hotel (EagleBro277), both Athena/Maps/Block/10_20's,
//   SLAB_3 and SLAB_4 the blank Block; it plays block1020's dates.
// - 10.30 (CL-8569414): SLAB_1 Seventeen Hundred (MrSlickWillyz), SLAB_2 Athena Temple (legendary-chuan-qi), both
//   Athena/Maps/Block/10_30's, SLAB_3 and SLAB_4 the blank Block; it plays block1030's dates.
// - 10.31 (CL-8723043): 10.30's (its Athena_POI_Foundations' slabs stream the same levels, and its paks have no other
//   Block level), on block1030's dates: Athena Temple went up on Update v10.31's day.
// - 10.40 (CL-9380822): SLAB_1 Deadly Arena (Athena/Maps/Block/10_40's Block_25x25_Athena_DeadlyArena, Sunday's "Pandora
//   Themed Block"), SLAB_2 to SLAB_4 the blank Block; it plays block1040's dates.
// So this serves each build its own names by Epic's dates on Season 7's replay (events/datedflags.js block700 and
// block710, block720, block730, block740, block800, block820, block830, block850, block900, block910, block920, block930, block940, block1000, block1010, block1020, block1030 and block1040; the admin panel's cards set custom times). 7.10's blank Block isn't served: a Core gameserver loads its
// match's playlist before it takes the hotfix (7.00's: the playlist's data at frame 393, the hotfix at 506, the calendar
// at 526), so a Default.Slab.Disabled row would come after BP_SlabScripting had read it; and 7.10 shipped with Grimy Greens
// up, so its dates start with it. The calendar comes after both builds' watchers are made, and a match keeps what it
// started with, so a change shows from the next match. It is the map, not an event: served whatever the Seasonal Events
// switch and the event mode say, and never off.
export const block700Build = 4629139;
export const block710Build = 4667333;
export const block720Build = 4727874;
export const block730Build = 4834550;
export const block740Build = 5046157;
export const block800Build = 5203069;
export const block820Build = 5625478;
export const block830Build = 5793395;
export const block840Build = 6005771;
export const block850Build = 6058028;
export const block851Build = 6165369;
export const block900Build = 6337466;
export const block901Build = 6428087;
export const block9100Build = 6573057;
export const block910Build = 6639283;
export const block920Build = 6822798;
export const block921Build = 6922310;
export const block930Build = 7095426;
export const block940Build = 7315705;
export const block941Build = 7609292;
export const block10000Build = 7658179;
export const block1000Build = 7704164;
export const block1010Build = 7955722;
export const block1020Build = 8456527;
export const block1030Build = 8569414;
export const block1031Build = 8723043;
export const block1040Build = 9380822;
const blockEvents = { [block700Build]: "block700", [block710Build]: "block710", [block720Build]: "block720", [block730Build]: "block730",
  [block740Build]: "block740", [block800Build]: "block800", [block820Build]: "block820",
  [block830Build]: "block830", [block840Build]: "block830",
  [block850Build]: "block850", [block851Build]: "block850", [block900Build]: "block900", [block901Build]: "block900",
  [block9100Build]: "block910", [block910Build]: "block910", [block920Build]: "block920", [block921Build]: "block920",
  [block930Build]: "block930", [block940Build]: "block940", [block941Build]: "block940",
  [block10000Build]: "block1000", [block1000Build]: "block1000", [block1010Build]: "block1010",
  [block1020Build]: "block1020", [block1030Build]: "block1030", [block1031Build]: "block1030",
  [block1040Build]: "block1040" };

export const block700Event = datedEvent("block700");
export const block710Event = datedEvent("block710");
export const block720Event = datedEvent("block720");
export const block730Event = datedEvent("block730");
export const block740Event = datedEvent("block740");
export const block800Event = datedEvent("block800");
export const block820Event = datedEvent("block820");
export const block830Event = datedEvent("block830");
export const block850Event = datedEvent("block850");
export const block900Event = datedEvent("block900");
export const block910Event = datedEvent("block910");
export const block920Event = datedEvent("block920");
// The build's own (null: a build without BP_SlabScripting's calendar names).
export const blockEventOf = (changelist = currentBuild()) => datedEvent(blockEvents[Number(changelist)]) ?? null;

// The build's Block as calendar events in parts [{validFrom (ms), events: [{eventType, activeSince, activeUntil}]}], from
// the part that holds now on (the next changes), as events/distantfog.js's.
export function blockStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  const event = blockEventOf(changelist);
  if (!event) return [];
  const nowMs = now.getTime();
  const windows = datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season).getTime());
  return datedParts(windows, nowMs, event.parts);
}
