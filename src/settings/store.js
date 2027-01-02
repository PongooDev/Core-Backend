import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson } from "../json-file.js";
import { defaultHostingIps, hostingIp, hostingIps } from "../network.js";
import { maxMaintenanceMessage } from "../services/lightswitch/maintenance.js";
import { battlePassRewardsValue } from "../battlepass/rewards.js";
import { defaultBattlePass, sanitizeBattlePass } from "../battlepass/season1.js";
import { defaultContentUpdates, sanitizeContentUpdates } from "../events/contentupdates.js";
import { ownItemsValue } from "../events/creativeownitems.js";
import { defaultMeteorStrikePhase, sanitizeMeteorStrike } from "../events/meteorstrike.js";
import { defaultIceKingSnow, sanitizeIceKingSnow } from "../events/icestorm.js";
import { defaultMandalorianPlace, sanitizeMandalorianPlace } from "../events/mandalorian.js";
import { defaultSiphon, sanitizeSiphon } from "../events/siphon.js";
import { defaultSpring2019, sanitizeSpring2019 } from "../events/spring2019.js";
import { defaultHexsylvania2019, sanitizeHexsylvania2019 } from "../events/hexsylvania2019.js";
import { defaultDonutShop, sanitizeDonutShop } from "../events/donutshop.js";
import { defaultFortbytes, sanitizeFortbytes } from "../events/fortbytes.js";
import { defaultTheEndBlackHole } from "../events/theend.js";
import { defaultBattleBus, sanitizeBattleBus } from "../events/battlebus.js";
import { defaultRocketLaunch, sanitizeRocketLaunch } from "../events/rocketlaunch.js";
import { defaultSeason4Flags, sanitizeSeason4Flags } from "../events/season4flags.js";
import { defaultDatedFlags, sanitizeDatedFlags } from "../events/datedflags.js";
import { defaultStormDestruction, sanitizeStormDestruction } from "../events/stormdestruction.js";
import { defaultPayoutPercent, payoutPercentValue, sanitizeCreatorNames, sanitizeCreators, sanitizePublishAccounts, withLegacyNames } from "../store/creators.js";
import { changeCommunityVoteOutfits, communityVoteModeValue, communityVoteOutfitsValue, defaultCommunityVoteMode, loadCommunityVoteOutfits } from "../store/communityvotes.js";
import { crewMonthValue } from "../store/crewsets.js";
import { buildReplayIds } from "../store/itemshop.js";
import { storeCurrencyValue } from "../store/regionprices.js";
import { defaultGiftingDailyLimit, defaultGiftingFriendDays, giftingDailyLimitValue, giftingFriendDaysValue } from "../store/gifting.js";
import { apolloIntroModeValue, defaultApolloIntro } from "../events/apollointro.js";
import { defaultZeroCrisisIntro, zeroCrisisModeValue } from "../events/zerocrisis.js";
import { regionPingServers } from "../matchmaking/qos.js";
import { regionHostingIps, regionList, serverRegionCodes } from "../matchmaking/regions.js";
import { customMatchServers } from "../matchmaking/custom-servers.js";
import { serverModeRules } from "../matchmaking/server-modes.js";
import { allowedBuildList } from "../builds/allowed.js";
import { defaultBotModes, sanitizeBotFillLobby, sanitizeBotModeCounts, sanitizeBotModes } from "../matchmaking/botmodes.js";
import { botSkillValue, customMmrMax, defaultBotLevel, defaultBotSkill, hardMmr } from "../stats/mmr.js";
import { battleRoyaleSeasons } from "../builds/detect.js";
import { creativeIslandLtms, ltmIds } from "../events/ltms.js";
import { creativeVideosValue } from "../services/content/creativevideos.js";
import { defaultPartyRoyaleShows, loadPartyRoyaleShows, partyRoyaleShowsValue } from "../services/content/partyroyale.js";
import { loadRadioMusic, radioMusicValue } from "../services/content/radiostations.js";

// The Battle Royale modes a region's server limits (serverLimits) hold from the start, each 0 (no limit). The panel's other
// modes (events/ltms.js ltmIds) are kept there once a host gives them a limit.
const limitModes = ["solo", "duo", "squad", "fiftyFifty", "shootingTest", "highExplosives", "sneakySilencers", "sniperShootout",
  "speedyStorm", "takeToTheSkies", "lotsaLoot", "blitz", "fiveByTwenty", "highJump", "useItOrLoseIt", "steadyStorm", "solidGold", "skySupply", "shotguns",
  "blitzSolo", "blitzDuo"];
const noLimits = () => Object.fromEntries(limitModes.map((mode) => [mode, 0]));

// 3.5.1's (CL-4000805) own LTMs (events/ltms.js), whose switches the matchmaking modes keep beside the others'.
const playlistAssetLtms = ["fiftyFiftyV2", "highExplosivesSolo", "highExplosivesSquads", "sniperShootoutSolo", "sniperShootoutDuos",
  "sniperShootoutSquads", "skySupplyDuos", "skySupplySquads", "solidGoldSolo", "impactSolo", "impactDuos", "impactSquads",
  // 4.1's (CL-4053532) Infinity Gauntlet, its new mode, on there whatever its switch.
  "infinityGauntlet",
  // Season 4's modes of 4.2 on (Core-Backend #258): 4.2's (CL-4072250) Solo Showdown, Close Encounters (Squads, Solo, Duos)
  // and Solid Gold v2 Duos; the later ones for when Core has those builds.
  "soloShowdown", "closeEncounters", "closeEncountersSolo", "closeEncountersDuos", "solidGoldDuos", "blitzV2", "sniperShootoutV3",
  "teamsOf20V2", "playground",
  // 4.4's (CL-4117433 to CL-4132537): 50v50 v3 (PongooDev/CoreV2#328) and Sniper Shootout v3's Solo and Duos (#327; its
  // Squads is sniperShootoutV3 above).
  "fiftyFiftyV3", "sniperShootoutV3Solo", "sniperShootoutV3Duos",
  // 4.4.2's Final Fight: Teams of 20 (#325); 4.5's Final Fight: Teams of 12.
  "finalFight", "finalFightTeams12",
  // 5.0's (CL-4204761, CL-4214610) 50v50; 5.10's Playground and Fly Explosives (Squads, Solo, Duos); 5.21's Steady Storm,
  // Soaring 50's and Sniper Shootout v4; 5.30's Score Royale (Solo, Duos, Squads), Solid Gold (Squads, Solo, Duos) and 50v50
  // Solid Gold.
  // 5.40's Getaway (Squads, Duos, Solo) and Close Encounters (Squads, Solo, Duos); 5.41's Soaring Solos (Solo, Duos, Squads).
  "fiftyFiftySeason5", "playgroundV2", "flyExplosives", "flyExplosivesSolo", "flyExplosivesDuos",
  "steadyStormSolo", "steadyStormDuos", "steadyStormSquads", "soaring50s", "sniperShootoutV4", "sniperShootoutV4Solo", "sniperShootoutV4Duos",
  "scoreRoyaleSolo", "scoreRoyaleDuos", "scoreRoyaleSquads", "solidGoldSeason5", "solidGoldSeason5Solo", "solidGoldSeason5Duos", "fiftyFiftySolidGold",
  "getaway", "getawayDuos", "getawaySolo", "closeEncountersSeason5", "closeEncountersSeason5Solo", "closeEncountersSeason5Duos",
  "soaringSolos", "soaringDuos", "soaringSquads",
  // 6.00's (CL-4395664, CL-4402180) 50v50, 6.01's too, and 6.01's (CL-4417689, CL-4424678) Disco Domination.
  "fiftyFiftySeason6", "discoDomination",
  // 6.02's (CL-4442095, CL-4461277) Disco Domination, its new mode, the 32 a side one, High Explosives and Steady Storm.
  "discoDomination602", "discoDomination32", "highExplosivesSeason6Solo", "highExplosivesSeason6Squads",
  "steadyStormSeason6Solo", "steadyStormSeason6Duos", "steadyStormSeason6Squads",
  // 6.10's (CL-4464155, CL-4476098, CL-4480234) two more Disco Dominations, Blitz! v2 and the defaults with glider redeploy.
  "discoDomination40", "discoDominationAlt", "blitzSeason6Solo", "blitzSeason6Duos", "blitzSeason6Squads",
  "gliderRedeploySolo", "gliderRedeployDuos", "gliderRedeploySquads",
  // 6.20's (CL-4497486) Fortnitemares (Solo, Duos, Squads) and two more Disco Dominations.
  "fortnitemares2018Solo", "fortnitemares2018Duos", "fortnitemares2018Squads", "discoDomination40Alt", "discoDomination32Alt",
  // 6.22's (CL-4543176) Team Terror.
  "teamTerror",
  // 6.30's (CL-4573096) Food Fight (24 and 12 a side), Wild West (Solo, Duos, Squads) and Disco Domination (32 v 32, Alt).
  "foodFight", "foodFight12", "wildWestSolo", "wildWestDuos", "wildWestSquads", "discoDomination32Alt630",
  // 6.31's (CL-4573279) Team Rumble.
  "teamRumble",
  // 7.00's (CL-4629139) 50v50, Close Encounters (Squads, Solo, Duos), High Explosives (Solo, Squads), Unvaulted (Squads,
  // Solo, Duos), Siphon (Solo, Duos, Squads), Sniper Shootout (Duos, Solo, Squads) and Soaring Solos, Duos and Squads.
  "fiftyFiftySeason7", "closeEncountersSeason7Squads", "closeEncountersSeason7Solo", "closeEncountersSeason7Duos",
  "highExplosivesSeason7Solo", "highExplosivesSeason7Squads", "unvaultedSquads", "unvaultedSolo", "unvaultedDuos",
  "siphonSolo", "siphonDuos", "siphonSquads", "sniperShootoutSeason7Duos", "sniperShootoutSeason7Solo", "sniperShootoutSeason7Squads",
  "soaringSeason7Solo", "soaringSeason7Duos", "soaringSeason7Squads",
  // 7.10's (CL-4667333) 14 Days of Fortnite modes.
  "teamsOf33", "unvaultedSquads710", "siphonSolo710", "teamTerror710", "barebonesSquads", "slideSolo", "holidayDisco",
  "sniperShootoutDuos710", "solidGoldSquads710", "scoreRoyaleDuos710", "foodFight16", "groundGameSquads", "sneakySilencersSolo710",
  "closeEncounters50s", "wildWestSquads710", "steadyStormSolo710", "highExplosives50s", "highExplosivesSquads710", "oneShotSquads",
  // 7.20's (CL-4727874): One Shot, the Ice Storm's modes and Content Update v7.20's Sniper Shootout.
  "oneShotSquads720", "iceStormSolo", "iceStormDuos", "iceStormSquads", "sniperShootoutSolo720", "sniperShootoutDuos720", "sniperShootoutSquads720",
  // 7.30's (CL-4834550): Party at Pleasant Park, NFL Rumble and Content Update v7.30's Wild West Duos.
  "partyAtPleasantPark", "nflRumble", "wildWestDuos730",
  // 7.40's (CL-5046157): Love Shot, Sword Fight, Catch! and Content Update v7.40's Driftin'.
  "loveShotDuos", "loveShotSolo", "loveShotSquads", "swordFightSquads", "swordFightSolo", "swordFightDuos", "catchSolo", "catchDuos",
  "catchSquads", "driftin", "driftin40", "driftin20s",
  // Season 8's (8.00 to 8.51; Core-Backend's admin panel dropped the switches of ones not listed here): 50v50, Close Encounters,
  // Team Rumble, Fly Explosives, One Shot, Solid Gold, Classic, Slide, the Getaway, Floor is Lava, Sniper Shootout, Going Green,
  // 8.40's Air Royale (Duos) and Food Fight: Deep Fried, 8.50's Endgame (its 40, 48 and 64 player playlists) and 8.51's
  // Unvaulting.
  "fiftyFiftySeason8", "closeEncountersSeason8Squads", "teamRumbleSeason8", "flyExplosivesSeason8Squads", "oneShotSeason8Squads",
  "solidGoldSeason8Squads", "classicSeason8Squads", "slideSeason8Duos", "getawaySeason8Squads", "getawaySeason8Duos",
  "floorIsLavaSquads", "floorIsLavaDuos", "floorIsLavaSolo", "sniperShootoutSeason8Duos", "sniperShootoutSeason8Squads", "goingGreenSquads",
  "airRoyaleDuos", "foodFightDeepFried", "endgame", "endgame48", "endgame64", "unvaulting",
  // Season 8's Arena (8.20 to 8.51, Core-Backend #423, tournaments/arena.js): its Solo and Duos tiles in the mode select;
  // Season X's Trios (10.00 on, #462); Chapter 2 Season 1's Squads (11.00, #479); Chapter 2 Season 6's Duos and Trios (16.00).
  "arenaSolo", "arenaDuos", "arenaTrios", "arenaSquads", "arenaDuosSeason16", "arenaTriosSeason16",
  // 9.00's (CL-6337466) 50v50 and Update v9.00's rotation: Trios, Solid Gold and One Shot; 9.01's Wick's Bounty; 9.10's
  // rotations (Sniper Shootout, Unvaulted, Close Encounters) and Team Rumble; 9.20's Sword Fight; 9.21's Horde Rush; 9.30's
  // 14 Days of Summer modes and Content Update v9.30 #3's rotation.
  "fiftyFiftySeason9", "triosSeason9", "solidGoldSeason9Squads", "oneShotSeason9Squads", "wicksBountySquads", "wicksBountyDuos",
  "wicksBountySolo", "sniperShootoutSeason9Duos", "unvaultedSeason9Squads", "closeEncountersSeason9Squads", "teamRumbleSeason9",
  "swordFightSeason9Squads", "swordFightSeason9Solo", "swordFightSeason9Duos", "hordeRush",
  "teamSplashdown", "tagSquads", "tagSolo", "useWithCareDuos", "teamRumbleSiphon", "buildersParadiseSquads", "loadoutSwapSquads",
  "headshotsDuos", "heavyMetalSquads", "powerUpSolo", "strategicStructuresSquads", "teamRumbleLava", "leaveNoneBehindDuos", "rumbleSquads",
  "stormChasers", "tankBattleSquads",
  // 9.40's and 9.41's Final Showdown, the live event's playlist, off by default (events/ltms.js).
  "finalShowdown",
  "highExplosivesSeason9Squads", "sneakySilencersSeason9Solo", "classicSeason9Squads", "catchSeason9Squads", "blitzSeason9Squads",
  // 10.00's (CL-7704164) Team Rumble and Arsenal.
  "teamRumbleSeasonX", "arsenalSeasonX",
  // 10.10's (CL-7955722) Sword Fight.
  "swordFightSeasonXSquads", "swordFightSeasonXDuos",
  // 10.40's (CL-9380822) The Combine and The End (its live event's playlist, on there as 8.51's Unvaulting).
  "theCombine", "theEnd",
  // 11.30's (CL-10708866) Live at Risky Reels, the live event's playlist (events/galileo2019.js).
  "galileoLive",
  // 12.41's (CL-12905909) Travis Scott's Astronomical, the live event's playlist (events/astronomical.js).
  "astronomical",
  // 11.00's (CL-9603448), 12.00's (CL-11556442), 13.00's (CL-13649278), 14.00's (CL-14211474), 15.00's and 16.00's Team Rumble.
  "teamRumbleSeason11", "teamRumbleSeason12", "teamRumbleSeason13", "teamRumbleSeason14", "teamRumbleSeason15", "teamRumbleSeason16",
  // 13.20's (CL-13777676) Summer Splash, off by default as every rotation (events/ltms.js).
  "fogOfWarSummerSplash", "highExplosivesSummerSplash", "closeEncountersSummerSplashDuos", "closeEncountersSummerSplashSquads",
  "sniperShootoutSummerSplashSolo", "sniperShootoutSummerSplashDuos", "unvaultedSummerSplashDuos", "unvaultedSummerSplashSquads", "blitzSummerSplash",
  // 13.30's (CL-13884634) second wave of it.
  "paybackSummerSplashDuos", "paybackSummerSplashSquads", "oneShotSummerSplashSolo", "oneShotSummerSplashDuos", "catchSummerSplashDuos", "catchSummerSplashSquads",
  // 13.40's (CL-14113327).
  "arsenalSummerSplash",
  "knockoutShuffleSquads", "knockoutShuffleDuos", "knockoutAirRaidSquads", "knockoutAirRaidDuos",
  "tankBattleSeason13Solo", "tankBattleSeason13Duos", "tankBattleSeason13Squads", "fishingFrenzySolo",
  "ragsToRichesSolo", "ragsToRichesDuos", "ragsToRichesSquads",
  "joyRideSolo", "joyRideDuos12", "joyRideDuos14", "joyRideTrios",
  // 14.10's (CL-14312695) and 14.20's (CL-14354056) Marvel modes.
  "marvelKnockoutDuos", "marvelKnockoutTrios", "marvelKnockoutSquads", "marvelStandoff", "marvelStandoff12", "marvelTakeover12", "marvelTakeover",
  // 14.30's (CL-14456520) Rally Royale and Takeover.
  "rallyRoyaleSolo", "rallyRoyaleDuos", "rallyRoyaleSquads", "rallyRoyaleSolo24", "rallyRoyaleDuos24", "rallyRoyaleSquads24", "takeover12", "takeover8",
  // 14.40's (CL-14550713) Fortnitemares.
  "midasRevengeSolo", "midasRevengeDuos", "midasRevengeSquads",
  // 14.40's fog playlists of the mode, and Battle Lab's Fortnitemares ones, off by default (#598).
  "midasRevengeSoloThinFog", "midasRevengeSoloThickFog",
  "midasRevengeDuosThinFog", "midasRevengeDuosThickFog",
  "midasRevengeSquadsThinFog", "midasRevengeSquadsThickFog",
  "battleLabFortnitemaresThinFog", "battleLabFortnitemares", "battleLabFortnitemaresThickFog",
  // 14.50's (CL-14643651) Score Royale.
  "scoreRoyaleSoloSeason14", "scoreRoyaleDuosSeason14", "scoreRoyaleSquadsSeason14",
  // 15.10's (CL-15014719) Snowdown Shuffle and its modes, and The Spy Within.
  "snowdownShuffleDuos", "snowdownShuffleSolo", "snowdownShuffleSquads",
  "shockwaveSolo", "shockwaveSquads", "airRoyaleSolo16", "airRoyaleDuos16", "airRoyaleSquads16", "pickaxeFrenzySolo", "pickaxeFrenzyDuos", "pickaxeFrenzySquads",
  "rallyRoyaleSoloSeason15", "rallyRoyaleDuosSeason15", "rallyRoyaleSquadsSeason15", "tiltedTaxisSolo12", "tiltedTaxisSquads12",
  "creativeSpyWithinGold", "creativeSpyWithinShopper", "creativeSpyWithinGilded", "creativeSpyWithinSanta", "creativeSpyWithinSteam",
  "creativeSpyWithinCrystal", "creativeSpyWithinMidas",
  // 15.20's (CL-15070882): The Floor Is Lava, Knockout: Shuffle's Trios and the Creative LTMs.
  "floorIsLavaSoloSeason15", "floorIsLavaDuosSeason15", "floorIsLavaSquadsSeason15", "knockoutShuffleTrios",
  "creativeLtm1V1BF", "creativeLtm2XZoneWars", "creativeLtmBoltBash", "creativeLtmClixBF", "creativeLtmLoadoutWarfare", "creativeLtmMystery", "creativeLtmOneShot",
  "creativeLtmPRO100", "creativeLtmSkydock", "creativeLtmTumble", "creativeLtmWaterpark", "creativeLtmZWBF", "creativeLtmZodiacGG", "creativeLtmZoneWarsP",
  // 15.30's (CL-15341163): Mando's Bounty, NFL Rumble, Team Rumble's variants, Siphon and The Floor Is Lava's Trios.
  "mandosBountySolo", "mandosBountyDuos", "mandosBountyTrios", "mandosBountySquads", "nflRumble2021",
  "teamRumbleOneShotSeason15", "teamRumbleSolidGoldSeason15", "teamRumbleUnvaultedSeason15", "teamRumbleSiphonSeason15",
  "siphonRumbleSolo", "siphonRumbleDuos", "floorIsLavaTriosSeason15",
  // 15.50's (CL-15526472): Bodyguard, Heavy Metal, Classic Loot, Comeback, The Floor Is Lava: Disarmed, Super Knockback and the Creative LTMs.
  "bodyguardDuos", "bodyguardTrios", "bodyguardSquads", "heavyMetalSoloSeason15", "heavyMetalDuosSeason15", "heavyMetalSquadsSeason15", "classicLootSolo", "classicLootDuos", "classicLootSquads",
  "comebackSolo", "comebackDuos", "comebackTrios", "comebackSquads", "floorIsLavaDisarmedSolo", "floorIsLavaDisarmedDuos", "floorIsLavaDisarmedTrios", "floorIsLavaDisarmedSquads",
  "superKnockbackSolo", "superKnockbackDuos", "superKnockbackTrios", "superKnockbackSquads",
  "creativeLtm200LevelRun", "creativeLtmBIOSZWTrio", "creativeLtmCageFGG", "creativeLtmContainment", "creativeLtmFinestYTReal2v2", "creativeLtmFortniteJB", "creativeLtmGoGoated3v3",
  "creativeLtmJDuth100", "creativeLtmPararoyale", "creativeLtmSurvivalSim", "creativeLtmTycoon", "creativeLtmWallWars",
  // 16.00's (CL-15685441) Creative LTMs.
  "creativeLtmCM", "creativeLtmGVP", "creativeLtmMIG8v8",
  // 16.10's (CL-15913292): Bodyguard, The Floor Is Lava and Shockwave again, and its Creative LTMs.
  "bodyguardDuosSeason16", "bodyguardTriosSeason16", "bodyguardSquadsSeason16", "floorIsLavaSoloSeason16", "floorIsLavaDuosSeason16",
  "floorIsLavaTriosSeason16", "floorIsLavaSquadsSeason16", "floorIsLavaDisarmedSoloSeason16", "floorIsLavaDisarmedDuosSeason16",
  "floorIsLavaDisarmedTriosSeason16", "floorIsLavaDisarmedSquadsSeason16", "shockwaveSoloSeason16", "shockwaveDuosSeason16", "shockwaveTriosSeason16",
  "shockwaveSquadsSeason16", "creativeLtmAdvancedRVB", "creativeLtmColorSwitch", "creativeLtmPRO2", "creativeLtmPiratesOF",
  "creativeLtmSurvivalSimDesert", "creativeLtmZWPlacement",
  // 16.20's (CL-15987165): Team Up! Aloy & Lara, Comeback and Arsenal again, and its Creative LTMs.
  "teamUpAloyLara", "comebackSoloSeason16", "comebackDuosSeason16", "comebackTriosSeason16", "comebackSquadsSeason16", "arsenalSeason16",
  "creativeLtmLavaCTF", "creativeLtmLockdownHorde", "creativeLtmNE30ZW", "creativeLtmOVB100GG", "creativeLtmPropHuntInfinite", "creativeLtmRVBRumble",
  "creativeLtmRVBXS", "creativeLtmTheHoleFFA",
  // 16.30's (CL-16163563): The Floor Restores, its other modes and its Creative LTMs.
  "floorRestoresSolo", "floorRestoresDuos", "floorRestoresSquads",
  "groundGameSoloSeason16", "groundGameDuosSeason16", "groundGameTriosSeason16", "groundGameSquadsSeason16",
  "oneShotSoloSeason16", "oneShotDuosSeason16", "oneShotSquadsSeason16", "fogOfWarSquadsSeason16", "arsenalSquadsSeason16",
  "mandosBountySoloSeason16", "mandosBountyDuosSeason16", "mandosBountyTriosSeason16", "mandosBountySquadsSeason16",
  "bodyguardDuos1630", "bodyguardTrios1630", "bodyguardSquads1630",
  "floorIsLavaSolo1630", "floorIsLavaDuos1630", "floorIsLavaTrios1630", "floorIsLavaSquads1630",
  "floorIsLavaDisarmedSolo1630", "floorIsLavaDisarmedDuos1630", "floorIsLavaDisarmedTrios1630", "floorIsLavaDisarmedSquads1630",
  "shockwaveSolo1630", "shockwaveDuos1630", "shockwaveTrios1630", "shockwaveSquads1630",
  "creativeLtmFreakyFlights", "creativeLtmGoCrazyArena", "creativeLtmProFFAArena", "creativeLtmShadowVsGhost",
  // 16.40's (CL-16218553): Impossible Escape, the modes that are back and its Creative LTMs.
  "impossibleEscapePvE", "impossibleEscapePvP", "floorRestoresSolo1640", "floorRestoresDuos1640", "floorRestoresSquads1640",
  "heavyMetalSolo1640", "heavyMetalDuos1640", "heavyMetalSquads1640", "ragsToRichesSolo1640", "ragsToRichesDuos1640", "ragsToRichesSquads1640",
  "throwdownSolo1640", "throwdownDuos1640", "throwdownTrios1640", "throwdownSquads1640", "pickaxeFrenzySolo1640", "pickaxeFrenzyDuos1640", "pickaxeFrenzyTrios1640", "pickaxeFrenzySquads1640",
  "midasRevengeSolo1640", "midasRevengeDuos1640", "midasRevengeSquads1640",
  "creativeLtm222DeathRun", "creativeLtmNewRVB2", "creativeLtmOutbreak", "creativeLtmPrimalRumble", "creativeLtmProRVB", "creativeLtmSpyTycoon", "creativeLtmSurviveTheCity",
  // 14.20's variants of Team Rumble.
  "teamRumbleOneShotSeason14", "teamRumbleSolidGoldSeason14", "teamRumbleUnvaultedSeason14", "teamRumbleSiphonSeason14",
  // 11.10's (CL-9901083) Storm King and Halloween Combine.
  "stormKing", "theCombineHalloween",
  // 10.20's (CL-8456527) to 11.11's guided tutorial, off by default (PongooDev/CoreV2#912).
  "tutorial",
  // 11.31's (CL-10800459) Battle Lab, off by default until a Core gameserver runs it (events/ltms.js).
  "battleLab",
  // 11.31's Winterfest 2019 modes, off by default; by their days with Original dates on (events/ltms.js).
  "arsenalWinterfest1131", "groundGameWinterfest1131", "oneShotWinterfest1131", "highExplosivesWinterfest1131", "solidGoldWinterfest1131",
  "sniperShootoutWinterfest1131", "siphonWinterfest1131", "wicksBountyWinterfest1131", "solidGoldDuosWinterfest1131",
  // 12.21's (CL-12353830) Spy Games Operations, Dropzone and Knockout.
  "operationDropzone", "operationKnockout",
  // 12.40's (CL-12837456) Knockout in duos.
  "operationKnockoutDuos",
  // 12.50's (CL-13137020) Operation: Payload and Party Royale.
  "operationPayload", "partyRoyale",
  // 12.60's (CL-13315662) Operation: Infiltration.
  "operationInfiltration",
  // 12.61's (CL-13498980) The Device, the live event's playlist (events/thedevice.js).
  "theDevice", "galactusEvent",
  // 10.40's and 11.10's Creative island LTMs (Core-Backend #466), off by default and offered only with an island code.
  ...creativeIslandLtms.map(({ id }) => id)];
// Rally Royale's two came with events/ltms.js's defaultOn but without this list's, so files saved at revision 1 hold them
// off without anyone's choice: turned on once at revision 2. An admin's own off from then looks the same in the file.
const rallyRoyaleDefaults = ["rallyRoyaleSolo", "rallyRoyaleDuos"];
// The ones on by default (events/ltms.js defaultOn, Core-Backend #314): Season 5's 50v50 and 5.10's to 5.30's Playground,
// which those builds' shipped lobbies offer. A settings file from before them (matchmakingModesRevision under 1) kept them
// off only because that was the default, so they are turned on once.
// 5.40's Getaway (Squads, Duos), 5.41's Soaring Solos, 6.00's 50v50 and 6.02's Disco Domination are on by default from the
// start: a settings file without its key takes the default. So are 6.20's Fortnitemares and 6.22's Team Terror (a server
// owner's request: "enable the playlist by default"), 6.30's Food Fight and Wild West, the modes 6.30 shipped with, 6.31's Team Rumble,
// and 7.00's 50v50 (its shipped lobby's) and Close Encounters (Update v7.01's mode, whose playlists 7.00's paks have).
// 7.00's Creative has no switch: always on (events/ltms.js alwaysOn, Core-Backend #375). 7.10's 14 Days of Fortnite modes
// are on by default too, and 7.20's One Shot, Ice Storm and Sniper Shootout, 7.30's Party at Pleasant Park, NFL Rumble
// and Wild West Duos, and 7.40's Love Shot (Duos), Sword Fight (Squads), Catch! and Driftin'.
const defaultOnPlaylistLtms = ["fiftyFiftySeason5", "playgroundV2", "getaway", "getawayDuos", "soaringSolos", "fiftyFiftySeason6", "discoDomination602",
  "fortnitemares2018Solo", "fortnitemares2018Duos", "fortnitemares2018Squads", "teamTerror",
  "foodFight", "wildWestSolo", "wildWestDuos", "wildWestSquads", "teamRumble",
  "fiftyFiftySeason7", "closeEncountersSeason7Squads", "closeEncountersSeason7Solo", "closeEncountersSeason7Duos",
  "teamsOf33", "unvaultedSquads710", "siphonSolo710", "teamTerror710", "barebonesSquads", "slideSolo", "holidayDisco",
  "sniperShootoutDuos710", "solidGoldSquads710", "scoreRoyaleDuos710", "foodFight16", "groundGameSquads", "sneakySilencersSolo710",
  "closeEncounters50s", "wildWestSquads710", "steadyStormSolo710", "highExplosives50s", "highExplosivesSquads710", "oneShotSquads",
  // 7.20's (CL-4727874): One Shot, the Ice Storm's modes and Content Update v7.20's Sniper Shootout.
  "oneShotSquads720", "iceStormSolo", "iceStormDuos", "iceStormSquads", "sniperShootoutSolo720", "sniperShootoutDuos720", "sniperShootoutSquads720",
  // 7.30's (CL-4834550): Party at Pleasant Park, NFL Rumble and Content Update v7.30's Wild West Duos.
  "partyAtPleasantPark", "nflRumble", "wildWestDuos730",
  // 7.40's (CL-5046157): Love Shot (Duos), Sword Fight (Squads), Catch! and Content Update v7.40's Driftin'.
  "loveShotDuos", "swordFightSquads", "catchSolo", "catchDuos", "catchSquads", "driftin",
  // 8.00's 50v50, the mode its shipped lobby offers, and 8.51's Unvaulting, the event's playlist (as Party at Pleasant Park).
  "fiftyFiftySeason8", "unvaulting",
  // 10.40's The End, the live event's playlist, as 8.51's Unvaulting.
  "theEnd",
  // 11.30's Live at Risky Reels, 12.41's Astronomical and 12.61's The Device, the same.
  "galileoLive", "astronomical", "theDevice", "galactusEvent",
  // 9.00's 50v50, the mode its shipped lobby offers, 9.21's Horde Rush, the update's event playlist, and 9.30's 14 Days of
  // Summer modes, as 7.10's 14 Days of Fortnite's.
  "fiftyFiftySeason9", "hordeRush",
  "teamSplashdown", "tagSquads", "tagSolo", "useWithCareDuos", "teamRumbleSiphon", "buildersParadiseSquads", "loadoutSwapSquads",
  "headshotsDuos", "heavyMetalSquads", "powerUpSolo", "strategicStructuresSquads", "teamRumbleLava", "leaveNoneBehindDuos", "rumbleSquads",
  "stormChasers", "tankBattleSquads",
  // 10.00's Team Rumble, the large team mode its shipped lobby offers.
  "teamRumbleSeasonX",
  // 11.00's, 12.00's, 13.00's, 14.00's, 15.00's and 16.00's Team Rumble, as 10.00's beside Solo, Duos and Squads in their shipped lobbies.
  "teamRumbleSeason11", "teamRumbleSeason12", "teamRumbleSeason13", "teamRumbleSeason14", "teamRumbleSeason15", "teamRumbleSeason16",
  // 14.40's Fortnitemares: Midas' Revenge, the update's mode.
  "midasRevengeSolo", "midasRevengeDuos", "midasRevengeSquads",
  // 15.10's Snowdown Shuffle, its event's mode.
  "snowdownShuffleDuos",
  // 15.30's Mando's Bounty, the update's mode, and NFL Rumble, its Super Bowl one.
  "mandosBountySolo", "mandosBountyDuos", "mandosBountyTrios", "mandosBountySquads", "nflRumble2021",
  // 15.50's Bodyguard, the update's mode.
  "bodyguardDuos", "bodyguardTrios", "bodyguardSquads",
  // 16.20's Team Up! Aloy & Lara and 16.30's The Floor Restores, each update's mode.
  "teamUpAloyLara", "floorRestoresSolo", "floorRestoresDuos", "floorRestoresSquads",
  // 11.10's Fortnitemares modes.
  "stormKing", "theCombineHalloween",
  // 12.21's Spy Games Operations, the update's event playlists.
  "operationDropzone", "operationKnockout", "operationKnockoutDuos",
  // 12.50's Operation: Payload, the same, and Party Royale, a default playlist of 12.50's shipped lobby.
  "operationPayload", "partyRoyale",
  // 12.60's Operation: Infiltration, the same.
  "operationInfiltration",
  // 14.10's Marvel Knockout, the update's mode.
  "marvelKnockoutDuos", "marvelKnockoutTrios",
  // 14.30's Rally Royale, the update's mode, in the sizes Epic listed.
  ...rallyRoyaleDefaults,
  // The Arena's tiles (Core-Backend #423, #462, #479): shown until an admin hides one.
  "arenaSolo", "arenaDuos", "arenaTrios", "arenaSquads", "arenaDuosSeason16", "arenaTriosSeason16"];
export const matchmakingModesRevision = 2;
// The End's black hole is off by default (Core-Backend #568: players stuck in its lobby didn't know where to turn it off).
// A settings file from before that (theEndBlackHoleRevision under 1) had it on only because that was the default, so it is
// turned off once; an admin who turns it on again afterwards keeps it. Off also gives the players already in it their
// lobby back: the client keeps the black hole only through its own saved UserPreferredFrontend, which the hotfix's
// RockyRidgeFlags no longer matches once it is off (events/theend.js theEndRuntimeOptions); the backend holds no
// per-player state for it.
export const theEndBlackHoleRevision = 1;
// The Hype each Arena division takes to leave, cumulative (Core-Backend #423, tournaments/arena.js): Divisions I to VI; the
// Champion League (VII) has no next division. 🟡 Core's guesses from community records of Season 8 (#420).
export const defaultArenaDivisionHype = [25, 75, 125, 175, 225, 300];
export const maxArenaDivisionHype = 1_000_000;
// Six whole numbers from 1, each above the one before; else the current ones (null for a caller that wants to know).
// The Arena's scoring (Core-Backend #423, tournaments/arena.js), each Solo's and Duos' own placements: a match's Hype is the
// Victory Royale's points for a win, plus each "top N" tier's points for placing N or better, plus the points of each team
// elimination, less the bus fare of the division held (Division 1 to 7). 🟡 Core's numbers from community records (#420).
export const defaultArenaScoring = {
  victoryPoints: { Solo: 3, Duos: 3 },
  placements: { Solo: [[5, 2], [15, 2], [25, 3]], Duos: [[3, 2], [7, 2], [12, 3]] },
  eliminationPoints: 1,
  busFares: [0, 0, 0, 2, 4, 6, 8]
};
export const maxArenaPoints = 1000;
const arenaPointsOk = (value) => Number.isInteger(value) && value >= 0 && value <= maxArenaPoints;
// The scoring as a whole, or the current one (null for a caller that wants to know) when any part is unsound: points whole
// numbers 0 to 1000, three top-N tiers a mode with N from 2 to 100 rising, seven bus fares.
export function arenaScoringValue(input, current = defaultArenaScoring) {
  const fallback = () => (current === null ? null : JSON.parse(JSON.stringify(current)));
  if (!input || typeof input !== "object" || Array.isArray(input)) return fallback();
  const modes = Object.keys(defaultArenaScoring.victoryPoints);
  const fares = input.busFares;
  if (!arenaPointsOk(input.eliminationPoints) || !Array.isArray(fares) || fares.length !== defaultArenaScoring.busFares.length || !fares.every(arenaPointsOk)) return fallback();
  const result = { victoryPoints: {}, placements: {}, eliminationPoints: input.eliminationPoints, busFares: [...fares] };
  for (const mode of modes) {
    const tiers = input.placements?.[mode];
    if (!arenaPointsOk(input.victoryPoints?.[mode]) || !Array.isArray(tiers) || tiers.length !== defaultArenaScoring.placements[mode].length) return fallback();
    for (const [index, tier] of tiers.entries()) {
      if (!Array.isArray(tier) || tier.length !== 2 || !Number.isInteger(tier[0]) || tier[0] < 2 || tier[0] > 100 || !arenaPointsOk(tier[1])
        || (index > 0 && tier[0] <= tiers[index - 1][0])) return fallback();
    }
    result.victoryPoints[mode] = input.victoryPoints[mode];
    result.placements[mode] = tiers.map(([upTo, points]) => [upTo, points]);
  }
  return result;
}
export function arenaDivisionHypeValue(input, current = defaultArenaDivisionHype) {
  const fallback = () => (current === null ? null : [...current]);
  if (!Array.isArray(input) || input.length !== defaultArenaDivisionHype.length) return fallback();
  const numbers = input.map((value) => (typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN));
  const sound = numbers.every((value, index) => Number.isInteger(value) && value >= 1 && value <= maxArenaDivisionHype && (index === 0 || value > numbers[index - 1]));
  return sound ? numbers : fallback();
}
// Close Encounters' original date (Core-Backend #258, events/ltms.js): the whole of 25 May 2018, or one hour of it (0 to 23,
// on the season replay's clock), as Epic ran it.
export function closeEncountersValue(input, current = { wholeDay: true, hour: 0 }) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ...current };
  const hour = Number(input.hour);
  return { wholeDay: typeof input.wholeDay === "boolean" ? input.wholeDay : current.wholeDay !== false,
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : current.hour ?? 0 };
}

// Every Battle Royale season's start, unset. Each season Core knows has one (builds/detect.js): a season left out was never
// kept, so a season anchored to its first served day (Season 4 on 4.0, until this) started again on every day it was
// asked about, its shop stuck on its first day and its featured countdown at the whole season (72 days).
const defaultSeasonStarts = () => Object.fromEntries(battleRoyaleSeasons.map(({ season }) => [String(season), null]));

const defaults = {
  requirePassword: false,
  allowRegistration: true,
  // Whether the portal and the admin panel show cosmetics' pictures, loaded from fortnite-api.com (portal/images.js; #249).
  showItemImages: true,
  allowAutoRegistration: true,
  // The admin panel's "Require hardware ID" (Core-Backend #390, accounts/bans.js): on, a player's login is refused unless
  // Core's launcher sent its machine id with it or the account has one from an earlier launcher login. Off by default, so
  // older launchers and players without the launcher still log in.
  requireHardwareId: false,
  // The admin panel's "Require Core Launcher 2.0" (accounts/launchers.js): a player's sign-in from an older Core launcher is refused.
  requireNewLauncher: true,
  sidebarWidth: 240,
  // Whether the seasonal events (events/events.js) run on the builds that shipped them (the admin panel's switch).
  seasonalEvents: true,
  // V-Bucks for Battle Royale matches (Core-Backend #100, #124, services/fortnite/battleroyale.js): off unless turned on,
  // then battleRoyaleRewards' amounts for each of solo, duos, squads and 50v50 (rewardModes): perKill for each kill, perWin
  // for a win (place 1) and placements, [{top, vbucks}], of which a place gets the best one it is within, not their
  // sum. Nothing by default.
  battleRoyaleVbucks: false,
  battleRoyaleRewards: null,
  // The Store tab's V-Bucks packs (Core-Backend #223, store/currency.js): a simulated real-money purchase that gives the
  // pack's V-Bucks for free. On by default: the issue asked for them, and the admin panel can already give any amount.
  vbuckPacks: true,
  // Fortnite's own Vivox voice chat against Core's emulator (vivox/service.js): 5.10 to 14.40 are pointed at it by the
  // DefaultGame.ini hotfix, and the lobby's voice token routes answer them. On by default; off, every build keeps what it
  // had before (5.10 to 14.40 their shipped Vivox address, which doesn't answer).
  vivoxVoice: true,
  // Item shop gifting (store/gifting.js): on for the builds that shipped it (6.31 and later), and the days a receiver must
  // have been the sender's friend, Epic's 2 by default.
  gifting: true,
  giftingFriendDays: defaultGiftingFriendDays,
  // The gifts a player can send in 24 hours (Core-Backend #594): "epic" for Epic's own, a number, or "none" for no limit.
  giftingDailyLimit: defaultGiftingDailyLimit,
  // Battle Pass gifting (Core-Backend #386), off by default: Epic opened it with Season X. Original dates: each kind only
  // on Epic's dates (store/gifting.js), off by default.
  giftingBattlePass: false,
  // Gifts to yourself (Core-Backend #589, store/gifting.js), off by default, as Epic had it.
  giftingYourself: false,
  // The currency of the Store tab's real-money prices (store/currency.js): "auto" follows the player's region.
  storeCurrency: "auto",
  // Fortnite Crew's set (store/crewsets.js): "calendar", the month of the season's replay, or a set's month ("2020-12").
  crewMonth: "calendar",
  giftingOriginalDates: false,
  // How those offers are paid (Core-Backend #248, services/fortnite/purchase.js): "free", the purchase page's Complete purchase
  // button, or "code", a purchase code (store/purchasecodes.js) the page asks for and the admin panel hands out.
  purchaseMode: "free",
  // The item shop's Community Choice (store/communityvotes.js communityVoteModes): on Epic's dates, all through every season, or off.
  communityVote: defaultCommunityVoteMode,
  // The host's own outfits for it, with when they were picked (store/communityvotes.js); update takes [[templateId, price]], null for none.
  communityVoteOutfits: [],
  // Storm Shield structure limits (Core-Backend #115, services/fortnite/structurelimit.js): how many player-built
  // pieces and traps a Storm Shield holds before building is refused (its game state's MaxPlayerStructures, 3000 in
  // the game). structureLimit is every Storm Shield's (null: the game's own), and structureLimits holds a Storm
  // Shield's own (stonewood, plankerton, cannyValley, twinePeaks), which wins over it. CoreV2's gameserver asks for its
  // Storm Shield's when the zone loads and again while it runs.
  structureLimit: null,
  structureLimits: {},
  // Who may use cheats on a Core gameserver (CoreV2 #138, services/fortnite/cheats.js): "everyone" (every player, as
  // since CoreV2 #65), "admins" (only the accounts in cheatAccounts, by account id or display name) or "off". The
  // gameserver asks for each player before it runs their "cheat" command, and again every 30 seconds.
  cheats: "everyone",
  cheatAccounts: [],
  // Maintenance (Core-Backend #620, services/lightswitch/maintenance.js): off. until: an ISO time shown to players; it ends nothing by
  // itself. endMatches: whether players in a match are signed out too.
  maintenance: { enabled: false, message: "", until: null, endMatches: false },
  // The login queue (Core-Backend #620, services/fortnite/loginqueue.js): off. With maxPlayers online, further players wait in the game's queue.
  loginQueue: { enabled: false, maxPlayers: 100 },
  // Who gets in during maintenance and past the queue (accounts/always.js): accounts by id or display name, and the backend's own PC.
  alwaysAllowed: { accounts: [], thisPc: true },
  // Support-A-Creator's creators (store/creators.js, Core-Backend #349): each {id, accountId, code, enabled, added}, the
  // codes 6.02 and later players may enter in the item shop's Support a Creator. None by default, which leaves the
  // feature off, as the game ships it. A creator is paid creatorPayoutPercent of what a supporter spends in the item shop
  // (store/creatorpayouts.js), and with creatorTwitchPrimePacks on an enabled creator is given Twitch Prime Packs #1 and #2
  // (profiles/athena.js). Settings of before #349 kept creatorNames, which become creators without an account.
  creators: [],
  creatorPayoutPercent: defaultPayoutPercent,
  creatorTwitchPrimePacks: true,
  // Creative island publishing (PongooDev/Core-Backend#482, services/links/links.js publisherOf): the account ids the
  // admin panel lets publish in game without a Support-A-Creator code (an enabled creator with an account may anyway).
  creativePublishAccounts: [],
  // 6.10's Events tab (tournaments/showdown.js): hide it while no in-game tournament is listed. Off by default, which
  // leaves the tab as the game ships it.
  hideEmptyEventsTab: false,
  // The admin panel's changes to Epic's season events (Core-Backend #557, tournaments/epicseason.js): {<entry id>: {enabled,
  // offsetHours, windows}}, Epic's own days for every event without one.
  epicEventOverrides: {},
  // The switch for all of Epic's season events at once (Core-Backend #561, tournaments/epicseason.js epicSeasonEvents): off lists
  // none of them in the game, whatever the per-event changes above say.
  epicSeasonEventsEnabled: true,
  // Battle Royale's matchmaking waits (Core-Backend #122, matchmaking/service.js and services/matchmaking/warmup.js):
  // how long a match forming on a free gameserver takes in more parties before it is assigned (the ETA the queue counts
  // down), how long the warmup island lasts before the bus leaves on a CoreV2 gameserver (null: the game's own), and
  // whether a match takes more parties during its warmup (late joining, CoreV2's gameserver opening it). And whether a
  // player whose region has no server at all plays in another region (Core-Backend #121) or waits for one of theirs
  // (#123: off, matchmaking/service.js and the session search, matchmaking/sessions.js). The warmup is 120 s by default
  // (CoreV2 #256): the gameserver brings player bots in one at a time, at most one every 0.5 s, up to 20 s before the
  // bus, so a full lobby of 99 bots needs about 50 s of it once the first player is on the island, with room to spare.
  // A settings file keeps the length it saved (null too: the game's).
  matchmakingGatherSeconds: 10,
  warmupSeconds: 120,
  lateJoin: false,
  regionFallback: true,
  // Battle Royale player bots (CoreV2 #233): Core's backport of Epic's player bots, for builds without native ones (every
  // build before 8.30). Off by default. fillPlayerTeams ("Fill players' teams with bots") puts bots in the empty places on
  // the teams of players whose party fills, in duos and squads; unlike forcePlayerAIs it isn't tied to the backport.
  // modes: the game modes they play in (Core-Backend #352, matchmaking/botmodes.js), every one by default; fillLobby: the
  // modes whose lobbies bots fill to the match's size, none by default. noCustomMatchBots ("No bots in custom matchmaking
  // matches", #352): a match with a custom matchmaking key plays without the panel's bots; on by default. skill: Bot skill,
  // how good Epic's own bots of 11.00 on are (stats/mmr.js botSkills), and Core's up to 10.40 while level is its default (botLevel).
  bots: { forcePlayerAIs: false, count: 0, level: defaultBotLevel, startingHealth: 100, startingShield: 0, eliminationsCountForQuests: true, botFightChance: 30, fillPlayerTeams: false,
    modes: defaultBotModes(), modeCounts: {}, fillLobby: {}, noCustomMatchBots: true, skill: defaultBotSkill, mmr: hardMmr },
  // 1.7.2 to 2.4.2's match start countdown (Core-Backend #160, matchmaking/service.js showsMatchStart): while a match
  // forms, the matchmaking panel shows "Match starting in 0:25... / Players Connected: 4", as Epic's service had it.
  matchStartCountdown: true,
  // The seconds the countdown adds for a forming match's players to reach the island from Play (#167): 0 to 120.
  matchStartBufferSeconds: 25,
  // Season 3's Twitch Prime pack (Core-Backend #229, profiles/athena.js twitchPrimeCosmetics): the Sub Commander outfit and
  // the Slipstream glider, given to a player whose athena profile loads on a 3.x build. Off by default.
  twitchPrimePack: false,
  // Built-in emotes with any outfit (Core-Backend #586, profiles/athena.js builtInEmotes). Off by default.
  builtInEmotes: false,
  // Emotes, gliders and pickaxes tied to an outfit or a win, without that (#586, events/exclusiveitems.js). Off by default.
  exclusiveItems: false,
  // The Creative islands a build has but doesn't list (#586, gamedata/creativeplots.js). Off by default.
  unreleasedIslands: false,
  // The items and island settings Creative hides or doesn't list (#610, events/creativeinventory.js). Off by default.
  hiddenCreativeItems: false,
  // Battle Royale's and Save the World's weapons in the Creative inventory (#612, events/creativeweapons.js). Off by default.
  creativeWeapons: false,
  // The host's own items in the Creative inventory (#612, events/creativeownitems.js): names, at most maxOwnItems.
  creativeItems: [],
  // The host's own Battle Pass rewards by season (Core-Backend #586, battlepass/rewards.js). None by default.
  battlePassRewards: {},
  // Extra packs (Core-Backend #563, store/currency.js): a season's packs and bundles offered on later builds, { offerId: true }
  // for each one the admin panel switched on. None by default.
  extraPacks: {},
  // 11.00's Chapter 2 intro (events/apollointro.js): "once" per account (Epic's), "always" or "off".
  chapterTwoIntro: defaultApolloIntro,
  // 16.00's Zero Crisis Finale before the first lobby (events/zerocrisis.js): "once" per account (Epic's), "always" or "off".
  zeroCrisisIntro: defaultZeroCrisisIntro,
  // Chapter 2's Supercharged XP (11.00+, profiles/athena.js superchargedXp): on, as Epic had it. multiplier, maxAccrue
  // and medalXp null are the season's own (AthenaSeason11 RestedXpMultiplier 3.75, RestedXpMaxAccrue 55,540,
  // DailyPunchCard PunchCardRestXp 2,777 a punch).
  superchargedXp: { enabled: true, multiplier: null, maxAccrue: null, medalXp: null },
  // 7.00's Creative early access (Core-Backend #410, profiles/creative.js inCreativeEarlyAccess): on, Epic's dates.
  creativeEarlyAccess: true,
  // 13.40's car radio (services/content/radiostations.js): Radio Yonder and Power Play play Epic's older streams.
  radioOlderStreams: true,
  // The host's own music on its stations: { <station's id>: file or address } (Core-Backend #606).
  radioMusic: {},
  // What Party Royale's screens show on 12.50 to 15.10 (services/content/partyroyale.js): their own programmes.
  partyRoyaleShows: defaultPartyRoyaleShows,
  // The host's own videos for Creative's TV: [{ id, video }] (services/content/creativevideos.js).
  creativeVideos: [],
  // The server regions (Core-Backend #142, matchmaking/regions.js servedRegions): a server whose region (its -McpRegion)
  // is one of these takes the players of all of them, each match still in its own region. [] (or one region): every
  // server takes only its own region's. A single region's code, as a string, is taken as that one region.
  serverRegions: [],
  // Trusted Hosting IPs (Core-Backend #125, network.js allowsHosting): other PCs whose gameservers may host for this
  // backend, each an IP address. This PC (loopback) always may; nobody else unless listed.
  allowedHostingIps: defaultHostingIps,
  // Each region's hosting IPs (Core-Backend #227, matchmaking/regions.js regionAllowsAddress): { EU: ["203.0.113.0/24"] },
  // the IPs and CIDR ranges a gameserver hosting for the region must come from. A region left out takes any IP.
  regionHostingIps: {},
  // Each region's QoS ping servers (Core-Backend #123, matchmaking/qos.js): { EU: ["203.0.113.5", "ping.example.org:22222"] },
  // what the client pings for the region instead of Epic's (gone) ones, so its Auto region and its first pick are the
  // region with the lowest ping. A region left out keeps the pak's.
  regionPingServers: {},
  // Custom matchmaking servers (#227, matchmaking/custom-servers.js): [{ address, keys, accounts }], gameservers kept for
  // custom matchmaking keys' matches and never used for public ones. customMatchFallback: whether a custom match with
  // servers of its own plays on a public server when none of its own is free (off: it waits for one).
  customMatchServers: [],
  customMatchFallback: false,
  // Server game modes (#227, matchmaking/server-modes.js): [{ address, port, modes }], the game modes the gameservers at an
  // IP or range (and game port, null for any) host. A server no rule names hosts any mode.
  serverGameModes: [],
  // Whether a custom matchmaking key's match (#186) counts for nothing beyond its stats: no challenge progress, no season
  // XP and no Battle Royale V-Bucks (services/fortnite/battleroyale.js, services/mcp/commands/server.js), as Epic's
  // custom matches gave none. On by default; off, a custom match counts as a public one does.
  customMatchNoRewards: true,
  // The builds that may use this backend (Core-Backend #164, builds/allowed.js): null for all of them, else their
  // changelists and "other" for builds Core doesn't know. A refused build's version check answers HARD_UPDATE, and its
  // logins and matchmaking tickets are refused; gameservers are exempt.
  allowedBuilds: null,
  defaultFoundersAccess: true,
  // Admin from other devices (Core-Backend #134, admin/local.js createAdminGate): off, the admin panel answers only this PC.
  // On, a device an admin credential allows may sign in. Only this PC can switch it.
  remoteAdmin: false,
  // Full customizable events configuration (Core-Backend #66, #129, events/events.js)
  events: {
    mode: "auto", // "auto" | "force_fortnitemares" | "force_mutantstorms" | "force_winter2017" | "custom" | "off"
    customFlags: [],
    hexsylvaniaGates: "standard", // "standard" | "open"
    candyMultiplier: 1.0,
    stormAlertQuota: 10,
    stormTicketMultiplier: 1.0,
    candyPerLlama: 500,
    autoConvertCandy: true,
    snowflakePerLlama: 1000,
    autoConvertStormTickets: true,
    rotationHour: 0,
    weeklyDurationDays: 7,
    customSeasonEnd: null,
    // Each season's replay start, its day 1 ("YYYY-MM-DD", store/itemshop.js seasonStart): Season 2's is set the first
    // day the backend serves it, and Season 3's and 4's; null is the default start.
    seasonStarts: defaultSeasonStarts(),
    // The seasons whose start the host set himself, and the day the backend first served a build with a replay start of its own
    // ({"15.10": "YYYY-MM-DD"}, store/itemshop.js buildReplays). A new season start, or none, starts its season's builds again.
    seasonStartsSet: [],
    buildStarts: {},
    calendarCacheMinutes: 60,
    // Season 2's content updates (events/contentupdates.js): "season" by their dates on its replay, or "all"; and
    // per-update "on" / "off" overrides.
    contentUpdates: defaultContentUpdates,
    // 3.6's Season 3 finale (events/meteorstrike.js): "none", "broadcast", "meteors" or "impact".
    meteorStrike: defaultMeteorStrikePhase,
    // 7.20's Ice Storm snow (events/icestorm.js): "event" (SP by the Ice King's storm), "none" or "full".
    iceKingSnow: defaultIceKingSnow,
    // 15.00's Mandalorian (events/mandalorian.js): "razorCrest", "camp2" to "camp5" or "off".
    mandalorian: defaultMandalorianPlace,
    unvaultedItem: "vote",
    // 7.40 to 8.20's siphon and material changes in Solo, Duos and Squads (events/siphon.js, PongooDev/CoreV2#557): "build"
    // (as Epic ran each build), "on" or "off".
    siphon: defaultSiphon,
    // 8.00's and 8.20's Save the World Spring 2019, Love Storm and Yarrr! (events/spring2019.js, Core-Backend #408): "dates"
    // (each chapter from its update's day on Season 8's replay), "on" or "off".
    spring2019: defaultSpring2019,
    // 11.10's Save the World Fortnitemares (events/hexsylvania2019.js): "dates" (Epic's days on Season 11's replay), "on" or "off".
    hexsylvania2019: defaultHexsylvania2019,
    // 12.30 to 12.41's Deadpool shop takeover (events/donutshop.js, Core-Backend #572): "off" or "on".
    donutShop: defaultDonutShop,
    // 9.00's to 9.41's Fortbytes (events/fortbytes.js, Core-Backend #456): "dates" (each on its day of Season 9's replay) or
    // "all" (every one at the next quest login).
    fortbytes: defaultFortbytes,
    // 10.40's black hole after The End (events/theend.js theEndBlackHoleWindow, PongooDev/CoreV2#810): "on" or "off"; off by
    // default (Core-Backend #568), see theEndBlackHoleRevision.
    theEndBlackHole: defaultTheEndBlackHole,
    // The Battle Bus per build (events/battlebus.js, Core-Backend #458): {card group: a bus}; a group not listed follows
    // Epic's dates.
    battleBus: defaultBattleBus,
    // 4.5's rocket launch, Blast Off (events/rocketlaunch.js): its mode ("off", "dates": Epic's on the replay, "custom": its
    // launch time), the time and the countdown.
    rocketLaunch: defaultRocketLaunch,
    // Season 4's event flags (events/season4flags.js, Core-Backend #296): the admin's "on" / "off" per flag over a build's
    // own, and the rifts of July 2018: "off", "launch" (after the rocket launch) or "dates" (Epic's, on the replay).
    season4Flags: defaultSeason4Flags,
    // Season 5's dated event-flag events (events/datedflags.js, Core-Backend #311): 5.21's Tomato Town rift, 5.30's
    // Cube and 5.40's High Stakes, each "dates" (Epic's, on the replay), "custom" (the admin's own times per step) or "off";
    // and 5.10's Birthday Challenges (Core-Backend #316), those or "build" (as the build serves them, the default).
    datedFlags: defaultDatedFlags,
    // 5.40's Storm Destruction (events/stormdestruction.js, PongooDev/CoreV2#395): "dates" (Epic's, on the replay), "always"
    // or "off", and the share of matches (0 to 100) the gameserver gives it while it is on.
    stormDestruction: defaultStormDestruction
  },
  battlepass: defaultBattlePass,
  matchmakingModes: {
    solo: true,
    duo: true,
    squad: true,
    fiftyFifty: true,
    // The event queues' limited-time modes (events/ltms.js; Shooting Test #1, events/shootingtest.js): off until an admin
    // turns them on.
    shootingTest: false,
    highExplosives: false,
    sneakySilencers: false,
    sniperShootout: false,
    // The event queues Epic never ran in Seasons 1 and 2 (Core-Backend #191), off too.
    speedyStorm: false,
    takeToTheSkies: false,
    lotsaLoot: false,
    blitz: false,
    // 3.0's new playlists (Season 3), off too.
    fiveByTwenty: false,
    highJump: false,
    useItOrLoseIt: false,
    steadyStorm: false,
    solidGold: false,
    skySupply: false,
    shotguns: false,
    // 3.1's Blitz children (Blitz Solo and Duo), off too.
    blitzSolo: false,
    blitzDuo: false,
    // 3.5.1's own playlists (FortPlaylistAthena assets), off too but 50v50 v2, 3.5.1's and 3.5.2's new mode, on there whatever
    // its switch.
    ...Object.fromEntries(playlistAssetLtms.map((id) => [id, defaultOnPlaylistLtms.includes(id)]))
  },
  // The Hype each Arena division takes to leave (Core-Backend #423, tournaments/arena.js).
  arenaDivisionHype: defaultArenaDivisionHype,
  arenaScoring: defaultArenaScoring,
  // The LTMs' original dates (Core-Backend #190, events/ltms.js): on, each runs only in its original window on the
  // season's replay and on the builds Epic ran it on, whatever matchmakingModes says of it.
  ltmOriginalDates: false,
  // "All game modes" (events/ltms.js allGameModesOn): on, every default mode and LTM is on for every build,
  // over matchmakingModes and ltmOriginalDates, which stay as saved.
  allGameModes: false,
  // Close Encounters with Original dates on (Core-Backend #258): its whole day, or the hour of it chosen.
  ltmCloseEncounters: { wholeDay: true, hour: 0 },
  // 6.20's and 6.21's Fortnitemares Solo, Duos and Squads in the default modes' place while they're on (Core-Backend #348,
  // events/ltms.js defaultReplacements), as Epic's lobby had them; off, the defaults stay beside them.
  fortnitemaresReplacesDefaults: true,
  // With Original dates on, Fortnitemares Duos' and Squads' launch-day outage on 6.20, 11:15 to 15:15 UTC on 24 October
  // 2018 (Core-Backend #367, events/ltms.js fortnitemaresOutage): off, they run their whole window.
  fortnitemaresOutage: false,
  // A live event with its own playlist (Core-Backend #436, events/eventplaylists.js): its playlist alone in the lobby from
  // shortly before it to its end, as Epic's was; off, the lobby keeps every mode.
  lockEventPlaylists: true,
  // Season 3's weekly challenges all at once (Core-Backend #207, profiles/challenges.js), not a week at a time on the
  // season's replay.
  challengesAllUnlocked: false,
  // How each season's weekly challenges unlock (Core-Backend #219, profiles/challenges.js challengeUnlock), by season:
  // {season3: {mode: "original" | "interval" | "manual", startDate, intervalDays, manualWeeks, weeksAvailable}}. A
  // season without one keeps its original dates (or challengesAllUnlocked).
  challengeUnlock: {},
  // How an event's challenges unlock (Core-Backend #345, profiles/challenges.js eventChallengeUnlock), by its schedule:
  // {schedule_fortnitemares: {mode: "original" | "manual", manualParts}}. One without settings keeps its original days.
  eventChallengeUnlock: {},
  // Complete the challenges that cannot be completed on the build (Core-Backend #269, profiles/challenges.js
  // brokenChallenges), off by default.
  completeBrokenChallenges: false,
  // Each of the admin panel's regions (matchmaking/regions.js serverRegionCodes): NA's count all of North America, NAE's
  // and NAW's their own (Core-Backend #123).
  serverLimits: Object.fromEntries(serverRegionCodes.map((region) => [region, noLimits()]))
};

export const defaultMatchmakingModes = defaults.matchmakingModes;
export const defaultServerLimits = defaults.serverLimits;
export const defaultWarmupSeconds = defaults.warmupSeconds;
// The default bots as an update (the Matchmaking tab's Reset Defaults): every mode's own count cleared (null) and its
// lobby filling off (false), as an update keeps the counts and fills it doesn't name.
export const defaultBots = () => ({ ...defaults.bots, modes: defaultBotModes(), modeCounts: Object.fromEntries(Object.keys(defaultBotModes()).map((id) => [id, null])),
  fillLobby: Object.fromEntries(Object.keys(defaultBotModes()).map((id) => [id, false])) });

export function sanitizeMatchmakingModes(input, current = defaultMatchmakingModes) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return JSON.parse(JSON.stringify(current));
  return {
    solo: typeof input.solo === "boolean" ? input.solo : (current.solo !== false),
    duo: typeof input.duo === "boolean" ? input.duo : (current.duo !== false),
    squad: typeof input.squad === "boolean" ? input.squad : (current.squad !== false),
    fiftyFifty: typeof input.fiftyFifty === "boolean" ? input.fiftyFifty : (current.fiftyFifty !== false),
    shootingTest: typeof input.shootingTest === "boolean" ? input.shootingTest : (current.shootingTest === true),
    highExplosives: typeof input.highExplosives === "boolean" ? input.highExplosives : (current.highExplosives === true),
    sneakySilencers: typeof input.sneakySilencers === "boolean" ? input.sneakySilencers : (current.sneakySilencers === true),
    sniperShootout: typeof input.sniperShootout === "boolean" ? input.sniperShootout : (current.sniperShootout === true),
    ...Object.fromEntries(["speedyStorm", "takeToTheSkies", "lotsaLoot", "blitz", "fiveByTwenty", "highJump", "useItOrLoseIt", "steadyStorm", "solidGold",
      "skySupply", "shotguns", "blitzSolo", "blitzDuo", ...playlistAssetLtms].map((id) =>
      [id, typeof input[id] === "boolean" ? input[id] : defaultOnPlaylistLtms.includes(id) ? current[id] !== false : current[id] === true]))
  };
}

export function sanitizeServerLimits(input, current = defaultServerLimits) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return JSON.parse(JSON.stringify(current));
  const result = JSON.parse(JSON.stringify(current));
  for (const r of serverRegionCodes) {
    if (input[r] && typeof input[r] === "object" && !Array.isArray(input[r])) {
      result[r] = result[r] || noLimits();
      for (const m of new Set([...limitModes, ...ltmIds])) {
        if (input[r][m] !== undefined) {
          const val = Number(input[r][m]);
          const limit = (Number.isInteger(val) && val >= 0 && val <= 1000) ? val : 0;
          if (limit > 0 || result[r][m] !== undefined) result[r][m] = limit;
        }
      }
    }
  }
  return result;
}

export const defaultEvents = defaults.events;

export const eventModes = ["auto", "force_fortnitemares", "force_mutantstorms", "force_winter2017", "custom", "off"];

// Events settings the host saved over before: a season start he changed is his own, one he took away starts again when it is next served.
function withSeasonStartsSet(events, before) {
  const changed = Object.keys(events.seasonStarts ?? {}).filter((season) => events.seasonStarts[season] !== (before.seasonStarts?.[season] ?? null));
  return { ...events,
    seasonStartsSet: [...(events.seasonStartsSet ?? []).filter((season) => !changed.includes(season)), ...changed.filter((season) => events.seasonStarts[season])],
    buildStarts: Object.fromEntries(Object.entries(events.buildStarts ?? {}).filter(([id]) => !changed.includes(String(buildReplayIds[id])))) };
}

function sanitizeEvents(input, current = defaults.events) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return JSON.parse(JSON.stringify(current));
  const result = JSON.parse(JSON.stringify(current));

  if (typeof input.mode === "string" && eventModes.includes(input.mode.trim().toLowerCase())) {
    result.mode = input.mode.trim().toLowerCase();
  }

  if (Array.isArray(input.customFlags)) {
    const seen = new Set();
    const flags = [];
    for (const flag of input.customFlags) {
      const trimmed = typeof flag === "string" ? flag.trim() : "";
      if (trimmed && trimmed.length <= 64 && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        flags.push(trimmed);
      }
    }
    result.customFlags = flags;
  }

  if (typeof input.hexsylvaniaGates === "string") {
    const gateMode = input.hexsylvaniaGates.trim().toLowerCase();
    if (gateMode === "standard" || gateMode === "open") result.hexsylvaniaGates = gateMode;
  }

  if (input.candyMultiplier !== undefined) {
    const num = Number(input.candyMultiplier);
    if (!isNaN(num) && num >= 0.1 && num <= 10.0) result.candyMultiplier = Math.round(num * 100) / 100;
  }

  if (input.stormAlertQuota !== undefined) {
    const num = Number(input.stormAlertQuota);
    if (Number.isInteger(num) && num >= 1 && num <= 999) result.stormAlertQuota = num;
  }

  if (input.stormTicketMultiplier !== undefined) {
    const num = Number(input.stormTicketMultiplier);
    if (!isNaN(num) && num >= 0.1 && num <= 10.0) result.stormTicketMultiplier = Math.round(num * 100) / 100;
  }

  if (input.candyPerLlama !== undefined) {
    const num = Number(input.candyPerLlama);
    if (Number.isInteger(num) && num >= 100 && num <= 5000) result.candyPerLlama = num;
  }

  if (typeof input.autoConvertCandy === "boolean") {
    result.autoConvertCandy = input.autoConvertCandy;
  }

  if (input.snowflakePerLlama !== undefined) {
    const num = Number(input.snowflakePerLlama);
    if (Number.isInteger(num) && num >= 100 && num <= 5000) result.snowflakePerLlama = num;
  }

  if (typeof input.autoConvertStormTickets === "boolean") {
    result.autoConvertStormTickets = input.autoConvertStormTickets;
  }

  if (input.rotationHour !== undefined) {
    const num = Number(input.rotationHour);
    if (Number.isInteger(num) && num >= 0 && num <= 23) result.rotationHour = num;
  }

  if (input.weeklyDurationDays !== undefined) {
    const num = Number(input.weeklyDurationDays);
    if (Number.isInteger(num) && num >= 1 && num <= 30) result.weeklyDurationDays = num;
  }

  if (input.customSeasonEnd !== undefined) {
    if (input.customSeasonEnd === null || input.customSeasonEnd === "") {
      result.customSeasonEnd = null;
    } else if (typeof input.customSeasonEnd === "string") {
      const parsed = Date.parse(input.customSeasonEnd);
      if (!isNaN(parsed)) result.customSeasonEnd = new Date(parsed).toISOString();
    }
  }

  if (input.seasonStarts && typeof input.seasonStarts === "object" && !Array.isArray(input.seasonStarts)) {
    result.seasonStarts = { ...defaultSeasonStarts(), ...(result.seasonStarts ?? {}) };
    for (const season of Object.keys(defaultSeasonStarts())) {
      const value = input.seasonStarts[season];
      if (value === null || value === "") result.seasonStarts[season] = null;
      else if (typeof value === "string" && !isNaN(Date.parse(value))) result.seasonStarts[season] = new Date(Date.parse(value)).toISOString().slice(0, 10);
    }
  }

  if (Array.isArray(input.seasonStartsSet)) result.seasonStartsSet = input.seasonStartsSet.map(String).filter((season) => result.seasonStarts?.[season]);
  if (input.buildStarts && typeof input.buildStarts === "object" && !Array.isArray(input.buildStarts)) {
    result.buildStarts = { ...result.buildStarts, ...Object.fromEntries(Object.entries(input.buildStarts)
      .filter(([id, day]) => Object.hasOwn(buildReplayIds, id) && typeof day === "string" && !isNaN(Date.parse(day)))
      .map(([id, day]) => [id, new Date(Date.parse(day)).toISOString().slice(0, 10)])) };
  }

  if (input.contentUpdates !== undefined) {
    result.contentUpdates = sanitizeContentUpdates(input.contentUpdates, result.contentUpdates ?? defaultContentUpdates);
  }

  if (input.calendarCacheMinutes !== undefined) {
    const num = Number(input.calendarCacheMinutes);
    if (Number.isInteger(num) && num >= 5 && num <= 120) result.calendarCacheMinutes = num;
  }

  if (input.meteorStrike !== undefined) result.meteorStrike = sanitizeMeteorStrike(input.meteorStrike, result.meteorStrike ?? defaultMeteorStrikePhase);
  if (input.mandalorian !== undefined) result.mandalorian = sanitizeMandalorianPlace(input.mandalorian, result.mandalorian ?? defaultMandalorianPlace);
  if (input.iceKingSnow !== undefined) result.iceKingSnow = sanitizeIceKingSnow(input.iceKingSnow, result.iceKingSnow ?? defaultIceKingSnow);
  // 8.51's Unvaulting's item (events/unvaulting.js unvaultedItems): "vote" (the servers' vote) or one of the pillars' names.
  if (input.unvaultedItem !== undefined) result.unvaultedItem = ["vote", "GW.Tac", "GW.Grappler", "GW.DrumGun", "GW.Bouncer", "Plane", "GW.Sword"].includes(input.unvaultedItem)
    ? input.unvaultedItem : (result.unvaultedItem ?? "vote");
  if (input.siphon !== undefined) result.siphon = sanitizeSiphon(input.siphon, result.siphon ?? defaultSiphon);
  if (input.spring2019 !== undefined) result.spring2019 = sanitizeSpring2019(input.spring2019, result.spring2019 ?? defaultSpring2019);
  if (input.hexsylvania2019 !== undefined) result.hexsylvania2019 = sanitizeHexsylvania2019(input.hexsylvania2019, result.hexsylvania2019 ?? defaultHexsylvania2019);
  if (input.donutShop !== undefined) result.donutShop = sanitizeDonutShop(input.donutShop, result.donutShop ?? defaultDonutShop);
  if (input.fortbytes !== undefined) result.fortbytes = sanitizeFortbytes(input.fortbytes, result.fortbytes ?? defaultFortbytes);
  if (input.theEndBlackHole !== undefined) result.theEndBlackHole = ["on", "off"].includes(input.theEndBlackHole) ? input.theEndBlackHole : (result.theEndBlackHole ?? defaultTheEndBlackHole);
  if (input.battleBus !== undefined) result.battleBus = sanitizeBattleBus(input.battleBus, result.battleBus ?? defaultBattleBus);
  if (input.rocketLaunch !== undefined) result.rocketLaunch = sanitizeRocketLaunch(input.rocketLaunch, result.rocketLaunch ?? defaultRocketLaunch);
  if (input.season4Flags !== undefined) result.season4Flags = sanitizeSeason4Flags(input.season4Flags, result.season4Flags ?? defaultSeason4Flags);
  if (input.datedFlags !== undefined) result.datedFlags = sanitizeDatedFlags(input.datedFlags, result.datedFlags ?? defaultDatedFlags);
  if (input.stormDestruction !== undefined) result.stormDestruction = sanitizeStormDestruction(input.stormDestruction, result.stormDestruction ?? defaultStormDestruction);

  return result;
}

// Who may cheat: the modes, and how long one entry of cheatAccounts may be.
export const cheatModes = ["everyone", "admins", "off"];
const maxCheatAccount = 64;
const cheatMode = (value) => (typeof value === "string" && cheatModes.includes(value.trim().toLowerCase()) ? value.trim().toLowerCase() : undefined);

// cheatAccounts: account ids or display names, trimmed, without blanks or the same one twice (in any case); undefined
// when it isn't a list.
function cheatAccounts(list) {
  if (!Array.isArray(list)) return undefined;
  const seen = new Set();
  const result = [];
  for (const entry of list) {
    const name = typeof entry === "string" ? entry.trim() : "";
    if (!name || name.length > maxCheatAccount || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    result.push(name);
  }
  return result;
}

// What was sent of maintenance and alwaysAllowed over what is kept; anything of the wrong kind leaves the kept one.
const bool = (value, kept) => (typeof value === "boolean" ? value : kept);
function maintenanceValue(value, kept) {
  if (!value || typeof value !== "object") return { ...kept };
  const end = value.until === null || value.until === "" ? null : typeof value.until === "string" && Number.isFinite(Date.parse(value.until)) ? new Date(value.until).toISOString() : kept.until;
  return { enabled: bool(value.enabled, kept.enabled), message: typeof value.message === "string" ? value.message.trim().slice(0, maxMaintenanceMessage) : kept.message,
    until: end, endMatches: bool(value.endMatches, kept.endMatches) };
}
export const maxQueuePlayers = 10_000;
export const isQueueMax = (value) => Number.isInteger(value) && value >= 1 && value <= maxQueuePlayers;
const loginQueueValue = (value, kept) => ({ enabled: bool(value?.enabled, kept.enabled), maxPlayers: isQueueMax(value?.maxPlayers) ? value.maxPlayers : kept.maxPlayers });
export const maxAlwaysAllowed = 200;
const alwaysAllowedValue = (value, kept) => ({ accounts: [...(cheatAccounts(value?.accounts) ?? kept.accounts)].slice(0, maxAlwaysAllowed), thisPc: bool(value?.thisPc, kept.thisPc) });

// The Storm Shields by their outpost item (UFortZoneTheme CloudSaveItemDefinition, OutpostCore_PvE_01..04).
export const stormShields = {
  stonewood: "Outpost:outpostcore_pve_01",
  plankerton: "Outpost:outpostcore_pve_02",
  cannyValley: "Outpost:outpostcore_pve_03",
  twinePeaks: "Outpost:outpostcore_pve_04"
};

// A structure limit: a whole number from 1 to maxStructureLimit, null for none (blank clears it), or undefined for
// anything else.
export const maxStructureLimit = 100000;
// challengeUnlock's seasons (Core-Backend #219): each given season's settings over its current ones. The weeks are held
// to the season's own count where they're used (profiles/challenges.js challengeUnlock).
const challengeModeNames = ["original", "interval", "manual"];
function challengeUnlockValue(input, current = {}) {
  if (!input || typeof input !== "object") return current;
  const result = { ...current };
  for (const [key, value] of Object.entries(input)) {
    if (!/^season\d+$/.test(key) || !value || typeof value !== "object") continue;
    const entry = { ...(current[key] ?? {}) };
    if (challengeModeNames.includes(value.mode)) entry.mode = value.mode;
    if (typeof value.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.startDate) && !Number.isNaN(Date.parse(`${value.startDate}T00:00:00Z`))) entry.startDate = value.startDate;
    if (typeof value.startTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.startTime)) entry.startTime = value.startTime;
    const whole = (name, low, high) => {
      const num = Number(value[name]);
      if (value[name] !== undefined && value[name] !== null && Number.isInteger(num) && num >= low && num <= high) entry[name] = num;
    };
    whole("intervalDays", 1, 60);
    whole("manualWeeks", 0, 52);
    whole("weeksAvailable", 1, 52);
    result[key] = entry;
  }
  return result;
}

// eventChallengeUnlock's schedules (Core-Backend #345): each given schedule's settings over its current ones. The parts are
// held to the schedule's own count where they're used (profiles/challenges.js eventChallengeUnlock).
const eventChallengeModeNames = ["original", "manual"];
function eventChallengeUnlockValue(input, current = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return current;
  const result = { ...current };
  for (const [key, value] of Object.entries(input)) {
    if (!/^[a-z0-9_]{1,64}$/.test(key) || !value || typeof value !== "object") continue;
    const entry = { ...(current[key] ?? {}) };
    if (eventChallengeModeNames.includes(value.mode)) entry.mode = value.mode;
    const parts = Number(value.manualParts);
    if (value.manualParts !== undefined && value.manualParts !== null && Number.isInteger(parts) && parts >= 0 && parts <= 52) entry.manualParts = parts;
    result[key] = entry;
  }
  return result;
}

// The mode select tiles' pictures (Core-Backend #260, services/content/playlistimages.js): {playlistName: image}, each a
// non-empty string the admin route checked (an http(s) URL or an upload). undefined when there are none.
function playlistImageMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([playlistName, image]) => /^Playlist_\w{1,64}$/.test(playlistName)
    && typeof image === "string" && image.trim() && image.length <= 2048).map(([playlistName, image]) => [playlistName, image.trim()]);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

// The lobby news (the old single {title, body, image}, or Core-Backend #542's list of {title, body, image, adspace}) and
// the Creative lobby's news (#543), as services/content/pages.js newsEntries reads them. undefined when there are none.
const maxNewsEntries = 10;
const newsEntryOf = (entry) => ({ title: String(entry.title ?? "").slice(0, 512), body: String(entry.body ?? "").slice(0, 4096),
  image: String(entry.image ?? "").slice(0, 2048), adspace: String(entry.adspace ?? "").slice(0, 64) });
function newsEntryList(value) {
  if (!Array.isArray(value)) return undefined;
  const list = value.filter((entry) => entry && typeof entry === "object").slice(0, maxNewsEntries).map(newsEntryOf)
    .filter(({ title, body, image }) => title || body || image);
  return list.length ? list : undefined;
}
function battleRoyaleNewsValue(value) {
  if (Array.isArray(value)) return newsEntryList(value);
  if (!value || typeof value !== "object") return undefined;
  return { title: String(value.title ?? ""), body: String(value.body ?? ""), image: String(value.image ?? "") };
}
// The lobby notice (#256) and its region-only entries (#541: {region, title, body}, region a matchmaking region id).
function lobbyNoticeValue(value) {
  const regionMessages = (Array.isArray(value.regionMessages) ? value.regionMessages : []).filter((entry) => entry && typeof entry === "object")
    .map((entry) => ({ region: String(entry.region ?? "").trim().toUpperCase(), title: String(entry.title ?? "").slice(0, 512),
      body: String(entry.body ?? "").slice(0, 4096) }))
    .filter(({ region, title, body }) => /^[A-Z]{2,8}$/.test(region) && (title || body)).slice(0, 16);
  return { enabled: value.enabled === true, title: String(value.title ?? ""), body: String(value.body ?? ""),
    ...(regionMessages.length ? { regionMessages } : {}) };
}

// The Creative lobby's featured creations (Core-Backend #453, admin/creative.js): the content page's creativeFeatures ads.
const creativeFeatureKeys = ["header", "sub_header", "description", "creator_name", "island_code", "ad_type", "image"];
function creativeFeatureList(value) {
  if (!Array.isArray(value)) return undefined;
  const list = value.filter((entry) => entry && typeof entry === "object").slice(0, 20)
    .map((entry) => Object.fromEntries(creativeFeatureKeys.map((key) => [key, String(entry[key] ?? "").slice(0, key === "image" ? 2048 : 512)])));
  return list.length ? list : undefined;
}

// 10.40's Creative island LTMs' codes (Core-Backend #466, admin/creative.js): {<PlaylistName>: [island codes]}, the
// hotfix's PlaylistCuratedContent (services/links/islands.js).
function creativeLtmIslandMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([playlistName, codes]) => /^Playlist_Creative_\w{1,64}$/.test(playlistName) && Array.isArray(codes))
    .map(([playlistName, codes]) => [playlistName, codes.filter((code) => typeof code === "string" && /^\d{4}-\d{4}-\d{4}$/.test(code)).slice(0, 16)])
    .filter(([, codes]) => codes.length);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

// The Creative hub's featured island (PongooDev/CoreV2#853, services/links/islands.js playlistCuratedHub): a code, or none.
function creativeHubCode(value) {
  return typeof value === "string" && /^\d{4}-\d{4}-\d{4}$/.test(value) ? value : undefined;
}

// { offerId: true } of the extra packs switched on; a given { offerId: boolean } changes those it names, null clears them all.
function extraPacksValue(value, current) {
  if (value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) return current;
  const next = { ...current };
  for (const [offerId, on] of Object.entries(value)) {
    if (!/^core_[a-z0-9_]+$/.test(offerId) || typeof on !== "boolean") continue;
    if (on) next[offerId] = true;
    else delete next[offerId];
  }
  return next;
}

function structureLimitValue(value) {
  if (value === null || (typeof value === "string" && !value.trim())) return null;
  const limit = typeof value === "string" ? Number(value) : value;
  return Number.isInteger(limit) && limit >= 1 && limit <= maxStructureLimit ? limit : undefined;
}

// The Storm Shields' own limits in limits, over current: a valid one is set, null or blank removes it, anything else
// (or a name that isn't a Storm Shield) is ignored.
function structureLimits(limits, current = {}) {
  const result = { ...current };
  if (!limits || typeof limits !== "object" || Array.isArray(limits)) return result;
  for (const name of Object.keys(stormShields)) {
    if (!(name in limits)) continue;
    const limit = structureLimitValue(limits[name]);
    if (limit === null) delete result[name];
    else if (limit !== undefined) result[name] = limit;
  }
  return result;
}

// The matchmaking waits: a gather time from 0 to maxGatherSeconds, a warmup from minWarmupSeconds to maxWarmupSeconds
// or null for the game's own (blank clears it), undefined for anything else.
export const maxGatherSeconds = 300;
export const minWarmupSeconds = 10;
export const maxWarmupSeconds = 1800;
function gatherSeconds(value) {
  const seconds = typeof value === "string" && value.trim() ? Number(value) : value;
  return Number.isInteger(seconds) && seconds >= 0 && seconds <= maxGatherSeconds ? seconds : undefined;
}
// The admin panel's sidebar width (#283), in CSS pixels: a finite number, rounded and kept from 64 (collapsed to icons)
// to 420, or undefined for anything else.
export const minSidebarWidth = 64;
export const maxSidebarWidth = 420;
export function sidebarWidthValue(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(Math.max(Math.round(value), minSidebarWidth), maxSidebarWidth) : undefined;
}
// Supercharged XP (11.00+): each field on its own, an invalid one keeping its previous value; null is the season's.
export const maxSuperchargedMultiplier = 20;
export const maxSuperchargedXp = 10000000;
export function superchargedXpValue(value, base = defaults.superchargedXp) {
  const given = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const field = (name, valid) => {
    if (!Object.hasOwn(given, name)) return base?.[name] ?? null;
    const raw = typeof given[name] === "string" && given[name].trim() ? Number(given[name]) : given[name];
    if (raw === null || raw === "") return null;
    return valid(raw) ? raw : base?.[name] ?? null;
  };
  return {
    enabled: typeof given.enabled === "boolean" ? given.enabled : base?.enabled !== false,
    multiplier: field("multiplier", (number) => typeof number === "number" && Number.isFinite(number) && number >= 1 && number <= maxSuperchargedMultiplier),
    maxAccrue: field("maxAccrue", (number) => Number.isInteger(number) && number >= 0 && number <= maxSuperchargedXp),
    medalXp: field("medalXp", (number) => Number.isInteger(number) && number >= 0 && number <= maxSuperchargedXp)
  };
}
export const maxMatchStartBufferSeconds = 120;
function matchStartBufferValue(value) {
  const seconds = typeof value === "string" && value.trim() ? Number(value) : value;
  return Number.isInteger(seconds) && seconds >= 0 && seconds <= maxMatchStartBufferSeconds ? seconds : undefined;
}
// The player bots (CoreV2 #233): each field on its own, an invalid one keeping its previous value (base).
function botInteger(value, min, max, base) {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return Number.isInteger(number) && number >= min && number <= max ? number : base;
}
function botsValue(value, base) {
  const given = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    forcePlayerAIs: typeof given.forcePlayerAIs === "boolean" ? given.forcePlayerAIs : base.forcePlayerAIs,
    count: botInteger(given.count, 0, 100, base.count),
    level: botInteger(given.level, 1, 10, base.level),
    startingHealth: botInteger(given.startingHealth, 1, 100, base.startingHealth),
    startingShield: botInteger(given.startingShield, 0, 100, base.startingShield),
    eliminationsCountForQuests: typeof given.eliminationsCountForQuests === "boolean" ? given.eliminationsCountForQuests : base.eliminationsCountForQuests,
    // The percent chance a bot takes on another bot it sees (CoreV2 #233); the gameserver doubles it late in a match.
    botFightChance: botInteger(given.botFightChance, 0, 100, base.botFightChance),
    // Bots on the teams of players whose party fills (CoreV2 #233), on or off whatever forcePlayerAIs is.
    fillPlayerTeams: typeof given.fillPlayerTeams === "boolean" ? given.fillPlayerTeams : base.fillPlayerTeams,
    // The game modes they play in (Core-Backend #352), each switch on its own: a settings file from before them, and a
    // mode added since, take the base's (every mode on by default).
    modes: sanitizeBotModes(given.modes, base.modes),
    // Each mode's own count (#352), none by default: the shared count.
    modeCounts: sanitizeBotModeCounts(given.modeCounts, base.modeCounts),
    // The modes whose lobbies bots fill (#352), none by default.
    fillLobby: sanitizeBotFillLobby(given.fillLobby, base.fillLobby),
    // No bots in custom matchmaking matches (#352), on unless turned off.
    noCustomMatchBots: typeof given.noCustomMatchBots === "boolean" ? given.noCustomMatchBots : base.noCustomMatchBots !== false,
    skill: botSkillValue(given.skill, base.skill),
    // Bot skill "custom": the MMR every match's bots are picked by.
    mmr: botInteger(given.mmr, 0, customMmrMax, base.mmr ?? hardMmr)
  };
}
function warmupSecondsValue(value) {
  if (value === null || (typeof value === "string" && !value.trim())) return null;
  const seconds = typeof value === "string" ? Number(value) : value;
  return Number.isInteger(seconds) && seconds >= minWarmupSeconds && seconds <= maxWarmupSeconds ? seconds : undefined;
}

// A reward amount: a whole number of V-Bucks from 0 to maxReward, or undefined for anything else.
export const maxReward = 100000;
function rewardAmount(value) {
  const amount = typeof value === "string" && value.trim() ? Number(value) : value;
  return Number.isInteger(amount) && amount >= 0 && amount <= maxReward ? amount : undefined;
}

// The Battle Royale modes that pay V-Bucks, by their playlist: the stats' main playlists (stats/store.js) and 1.10's
// 50v50 (events/fiftyfifty.js), whose two teams place 1st and 2nd; and every limited-time mode together (ltms, null: any
// playlist of events/ltms.js, services/fortnite/battleroyale.js rewardModeOf). A placement tier is "top"
// places 1 to maxPlacementTop, at most maxPlacementTiers of them a mode.
export const rewardModes = { solo: 2, duos: 10, squads: 9, fiftyFifty: 11, ltms: null };
export const maxPlacementTop = 100;
export const maxPlacementTiers = 10;
const noRewards = () => Object.fromEntries(Object.keys(rewardModes).map((mode) => [mode, { perKill: 0, perWin: 0, placements: [] }]));

// A mode's placement tiers: whole places and amounts, one tier a place (the last given wins), from the best place
// down, without the ones that pay nothing; undefined when it isn't a list or anything in it is out of range, so a
// mistyped tier doesn't quietly drop.
function placementTiers(list) {
  if (!Array.isArray(list) || list.length > maxPlacementTiers) return undefined;
  const tiers = new Map();
  for (const tier of list) {
    const top = typeof tier?.top === "string" && tier.top.trim() ? Number(tier.top) : tier?.top;
    const vbucks = rewardAmount(tier?.vbucks);
    if (!Number.isInteger(top) || top < 1 || top > maxPlacementTop || vbucks === undefined) return undefined;
    tiers.set(top, vbucks);
  }
  return [...tiers].filter(([, vbucks]) => vbucks > 0).sort(([a], [b]) => a - b).map(([top, vbucks]) => ({ top, vbucks }));
}

// battleRoyaleRewards' amounts over current: each mode's perKill, perWin and placements are set when valid and kept
// otherwise.
function battleRoyaleRewards(rewards, current = noRewards()) {
  const result = JSON.parse(JSON.stringify(current));
  if (!rewards || typeof rewards !== "object" || Array.isArray(rewards)) return result;
  for (const mode of Object.keys(rewardModes)) {
    const given = rewards[mode];
    if (!given || typeof given !== "object") continue;
    for (const key of ["perKill", "perWin"]) result[mode][key] = rewardAmount(given[key]) ?? result[mode][key];
    result[mode].placements = placementTiers(given.placements) ?? result[mode].placements;
  }
  return result;
}

// #100's amounts, one kill and win amount for every playlist (vbucksPerKill, vbucksPerWin), as the same for each mode but
// the LTMs (they paid nothing under #124):
// what a settings.json from before #124 that had them on, or a config.json that still names them, means.
function legacyRewards(source, current) {
  const amounts = {};
  for (const [key, name] of [["vbucksPerKill", "perKill"], ["vbucksPerWin", "perWin"]]) {
    const amount = rewardAmount(source[key]);
    if (amount !== undefined) amounts[name] = amount;
  }
  return Object.keys(amounts).length
    ? battleRoyaleRewards(Object.fromEntries(Object.keys(rewardModes).filter((mode) => mode !== "ltms").map((mode) => [mode, amounts])), current)
    : current;
}


// An admin's changes to Epic's season events, as saved (Core-Backend #557): the admin route checks each one fully
// (tournaments/epicseason.js validateEpicEventOverride); this keeps only that shape, dropping empty ones.
const epicEventOverrideHours = 24 * 30;
const isoTime = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));
export function sanitizeEpicEventOverrides(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result = {};
  for (const [entryId, override] of Object.entries(input)) {
    if (!/^[a-z0-9_]{1,64}$/.test(entryId) || !override || typeof override !== "object" || Array.isArray(override)) continue;
    const kept = {};
    if (typeof override.enabled === "boolean") kept.enabled = override.enabled;
    if (Number.isInteger(override.offsetHours) && override.offsetHours !== 0 && Math.abs(override.offsetHours) <= epicEventOverrideHours) kept.offsetHours = override.offsetHours;
    if (Array.isArray(override.windows) && override.windows.length && override.windows.length <= 16
      && override.windows.every((window) => isoTime(window?.startsAt) && isoTime(window?.endsAt))) {
      kept.windows = override.windows.map(({ startsAt, endsAt }) => ({ startsAt, endsAt }));
    }
    if (Object.keys(kept).length) result[entryId] = kept;
  }
  return result;
}

export function createSettingsStore(dataDir) {
  const file = dataDir && path.join(dataDir, "settings.json");
  const settings = {
    ...defaults,
    allowedHostingIps: [...defaults.allowedHostingIps],
    battleRoyaleRewards: noRewards(),
    events: JSON.parse(JSON.stringify(defaults.events)),
    battlepass: JSON.parse(JSON.stringify(defaults.battlepass)),
    matchmakingModes: JSON.parse(JSON.stringify(defaults.matchmakingModes)),
    matchmakingModesRevision,
    theEndBlackHoleRevision,
    arenaDivisionHype: [...defaultArenaDivisionHype],
    arenaScoring: arenaScoringValue(defaultArenaScoring),
    serverLimits: JSON.parse(JSON.stringify(defaults.serverLimits)),
    bots: { ...defaults.bots, modes: defaultBotModes(), modeCounts: {}, fillLobby: {}, noCustomMatchBots: true, skill: defaultBotSkill, mmr: hardMmr },
    creators: [],
    creativePublishAccounts: []
  };

  if (file && fs.existsSync(file)) {
    // A file that can't be read stops the start and says so (json-file.js), as the accounts' do: the defaults in its place would be
    // saved over the host's own settings with the first season a player opens (recordSeasonStart).
    const loaded = readJson(file, { without: "move it away to start with the default settings" });
    try {
      Object.assign(settings, loaded);
      if (typeof loaded.battleRoyaleVbucks !== "boolean") settings.battleRoyaleVbucks = defaults.battleRoyaleVbucks;
      if (typeof loaded.battleRoyaleNewsEnabled === "boolean") settings.battleRoyaleNewsEnabled = loaded.battleRoyaleNewsEnabled;
      if (typeof loaded.loginMessageEnabled === "boolean") settings.loginMessageEnabled = loaded.loginMessageEnabled;
      if (typeof loaded.defaultFoundersAccess === "boolean") settings.defaultFoundersAccess = loaded.defaultFoundersAccess;
      if (typeof loaded.remoteAdmin === "boolean") settings.remoteAdmin = loaded.remoteAdmin;
      if (typeof loaded.ltmOriginalDates !== "boolean") settings.ltmOriginalDates = defaults.ltmOriginalDates;
      if (typeof loaded.allGameModes !== "boolean") settings.allGameModes = defaults.allGameModes;
      settings.ltmCloseEncounters = closeEncountersValue(loaded.ltmCloseEncounters, defaults.ltmCloseEncounters);
      settings.sidebarWidth = sidebarWidthValue(loaded.sidebarWidth) ?? defaults.sidebarWidth;
      if (typeof loaded.challengesAllUnlocked !== "boolean") settings.challengesAllUnlocked = defaults.challengesAllUnlocked;
      settings.challengeUnlock = challengeUnlockValue(loaded.challengeUnlock, {});
      settings.eventChallengeUnlock = eventChallengeUnlockValue(loaded.eventChallengeUnlock, {});
      settings.fortnitemaresReplacesDefaults = loaded.fortnitemaresReplacesDefaults !== false;
      settings.fortnitemaresOutage = loaded.fortnitemaresOutage === true;
      settings.lockEventPlaylists = loaded.lockEventPlaylists !== false;
      settings.completeBrokenChallenges = loaded.completeBrokenChallenges === true;
      if (loaded.matchmakingModes && typeof loaded.matchmakingModes === "object") {
        settings.matchmakingModes = sanitizeMatchmakingModes(loaded.matchmakingModes, defaults.matchmakingModes);
        const revision = Number(loaded.matchmakingModesRevision) || 0;
        if (revision < 1) for (const id of defaultOnPlaylistLtms) settings.matchmakingModes[id] = true;
        if (revision < 2) for (const id of rallyRoyaleDefaults) settings.matchmakingModes[id] = true;
      }
      settings.matchmakingModesRevision = matchmakingModesRevision;
      settings.arenaDivisionHype = arenaDivisionHypeValue(loaded.arenaDivisionHype);
      settings.arenaScoring = arenaScoringValue(loaded.arenaScoring);
      if (loaded.serverLimits && typeof loaded.serverLimits === "object") {
        settings.serverLimits = sanitizeServerLimits(loaded.serverLimits, defaults.serverLimits);
      }
      // Before #124 the amounts were #100's, which kept paying only where they were turned on.
      settings.battleRoyaleRewards = loaded.battleRoyaleRewards && typeof loaded.battleRoyaleRewards === "object"
        ? battleRoyaleRewards(loaded.battleRoyaleRewards)
        : loaded.battleRoyaleVbucks === true ? legacyRewards(loaded, noRewards()) : noRewards();
      delete settings.vbucksPerKill;
      delete settings.vbucksPerWin;
      settings.structureLimit = structureLimitValue(loaded.structureLimit) ?? null;
      settings.structureLimits = structureLimits(loaded.structureLimits);
      settings.cheats = cheatMode(loaded.cheats) ?? defaults.cheats;
      settings.cheatAccounts = cheatAccounts(loaded.cheatAccounts) ?? [];
      settings.maintenance = maintenanceValue(loaded.maintenance, defaults.maintenance);
      settings.loginQueue = loginQueueValue(loaded.loginQueue, defaults.loginQueue);
      settings.alwaysAllowed = alwaysAllowedValue(loaded.alwaysAllowed, defaults.alwaysAllowed);
      settings.creators = sanitizeCreators(loaded.creators) ?? withLegacyNames([], sanitizeCreatorNames(loaded.creatorNames) ?? []);
      delete settings.creatorNames;
      settings.creativePublishAccounts = sanitizePublishAccounts(loaded.creativePublishAccounts) ?? [];
      settings.creatorPayoutPercent = payoutPercentValue(loaded.creatorPayoutPercent) ?? defaultPayoutPercent;
      settings.creatorTwitchPrimePacks = loaded.creatorTwitchPrimePacks !== false;
      settings.hideEmptyEventsTab = loaded.hideEmptyEventsTab === true;
      settings.epicEventOverrides = sanitizeEpicEventOverrides(loaded.epicEventOverrides);
      settings.epicSeasonEventsEnabled = loaded.epicSeasonEventsEnabled !== false;
      settings.matchmakingGatherSeconds = gatherSeconds(loaded.matchmakingGatherSeconds) ?? defaults.matchmakingGatherSeconds;
      // A blank (null) length saved stays the game's; one missing or out of range is the default.
      const warmup = warmupSecondsValue(loaded.warmupSeconds);
      settings.warmupSeconds = warmup === undefined ? defaults.warmupSeconds : warmup;
      settings.lateJoin = loaded.lateJoin === true;
      settings.bots = botsValue(loaded.bots, defaults.bots);
      settings.regionFallback = loaded.regionFallback !== false;
      settings.vbuckPacks = loaded.vbuckPacks !== false;
      settings.vivoxVoice = loaded.vivoxVoice !== false;
      settings.gifting = loaded.gifting !== false;
      settings.giftingBattlePass = loaded.giftingBattlePass === true;
      settings.giftingYourself = loaded.giftingYourself === true;
      settings.storeCurrency = storeCurrencyValue(loaded.storeCurrency) ?? "auto";
      settings.crewMonth = crewMonthValue(loaded.crewMonth) ?? "calendar";
      settings.giftingOriginalDates = loaded.giftingOriginalDates === true;
      settings.giftingFriendDays = giftingFriendDaysValue(loaded.giftingFriendDays) ?? defaultGiftingFriendDays;
      settings.giftingDailyLimit = giftingDailyLimitValue(loaded.giftingDailyLimit) ?? defaultGiftingDailyLimit;
      settings.purchaseMode = loaded.purchaseMode === "code" ? "code" : "free";
      settings.communityVote = communityVoteModeValue(loaded.communityVote) ?? defaultCommunityVoteMode;
      settings.communityVoteOutfits = loadCommunityVoteOutfits(loaded.communityVoteOutfits);
      settings.twitchPrimePack = loaded.twitchPrimePack === true;
      settings.builtInEmotes = loaded.builtInEmotes === true;
      settings.exclusiveItems = loaded.exclusiveItems === true;
      settings.unreleasedIslands = loaded.unreleasedIslands === true;
      settings.hiddenCreativeItems = loaded.hiddenCreativeItems === true;
      settings.creativeWeapons = loaded.creativeWeapons === true;
      settings.creativeItems = ownItemsValue(loaded.creativeItems) ?? [];
      settings.battlePassRewards = battlePassRewardsValue(loaded.battlePassRewards);
      settings.extraPacks = extraPacksValue(loaded.extraPacks, {});
      settings.chapterTwoIntro = apolloIntroModeValue(loaded.chapterTwoIntro) ?? defaultApolloIntro;
      // "off" was the default at first and was saved with everything else, so it only counts as the host's own choice with the mark update() sets.
      settings.zeroCrisisIntro = (loaded.zeroCrisisIntro === "off" && loaded.zeroCrisisIntroChosen !== true ? null : zeroCrisisModeValue(loaded.zeroCrisisIntro)) ?? defaultZeroCrisisIntro;
      settings.superchargedXp = superchargedXpValue(loaded.superchargedXp);
      settings.creativeEarlyAccess = loaded.creativeEarlyAccess !== false;
      settings.radioOlderStreams = loaded.radioOlderStreams !== false;
      settings.radioMusic = loadRadioMusic(loaded.radioMusic);
      settings.partyRoyaleShows = loadPartyRoyaleShows(loaded.partyRoyaleShows);
      settings.creativeVideos = creativeVideosValue(loaded.creativeVideos) ?? [];
      settings.matchStartCountdown = loaded.matchStartCountdown !== false;
      settings.matchStartBufferSeconds = matchStartBufferValue(loaded.matchStartBufferSeconds) ?? defaults.matchStartBufferSeconds;
      settings.serverRegions = regionList(loaded.serverRegions ?? loaded.serverRegion) ?? [];
      delete settings.serverRegion;
      settings.allowedHostingIps = hostingIps(loaded.allowedHostingIps) ?? [...defaults.allowedHostingIps];
      settings.regionHostingIps = regionHostingIps(loaded.regionHostingIps) ?? {};
      settings.regionPingServers = regionPingServers(loaded.regionPingServers) ?? {};
      settings.customMatchServers = customMatchServers(loaded.customMatchServers) ?? [];
      settings.customMatchFallback = loaded.customMatchFallback === true;
      settings.serverGameModes = serverModeRules(loaded.serverGameModes) ?? [];
      settings.customMatchNoRewards = loaded.customMatchNoRewards !== false;
      settings.allowedBuilds = allowedBuildList(loaded.allowedBuilds) ?? null;
      const loadedNews = battleRoyaleNewsValue(loaded.battleRoyaleNews);
      if (loadedNews) settings.battleRoyaleNews = loadedNews;
      const loadedCreativeNews = newsEntryList(loaded.creativeNews);
      if (loadedCreativeNews) settings.creativeNews = loadedCreativeNews;
      const loadedPlaylistImages = playlistImageMap(loaded.playlistImages);
      if (loadedPlaylistImages) settings.playlistImages = loadedPlaylistImages;
      const loadedCreativeFeatures = creativeFeatureList(loaded.creativeFeatures);
      if (loadedCreativeFeatures) settings.creativeFeatures = loadedCreativeFeatures;
      const loadedCreativeLtmIslands = creativeLtmIslandMap(loaded.creativeLtmIslands);
      if (loadedCreativeLtmIslands) settings.creativeLtmIslands = loadedCreativeLtmIslands;
      const loadedCreativeHub = creativeHubCode(loaded.creativeFeaturedHub);
      if (loadedCreativeHub) settings.creativeFeaturedHub = loadedCreativeHub;
      if (loaded.lobbyNotice && typeof loaded.lobbyNotice === "object") settings.lobbyNotice = lobbyNoticeValue(loaded.lobbyNotice);
      if (loaded.loginMessage && typeof loaded.loginMessage === "object") {
        settings.loginMessage = {
          title: String(loaded.loginMessage.title ?? ""),
          body: String(loaded.loginMessage.body ?? "")
        };
      }
      if (loaded.subgameSelect && typeof loaded.subgameSelect === "object") {
        const stw = loaded.subgameSelect.saveTheWorld && typeof loaded.subgameSelect.saveTheWorld === "object" ? {
          title: String(loaded.subgameSelect.saveTheWorld.title ?? ""),
          body: String(loaded.subgameSelect.saveTheWorld.body ?? "")
        } : undefined;
        const br = loaded.subgameSelect.battleRoyale && typeof loaded.subgameSelect.battleRoyale === "object" ? {
          title: String(loaded.subgameSelect.battleRoyale.title ?? ""),
          body: String(loaded.subgameSelect.battleRoyale.body ?? "")
        } : undefined;
        if (stw || br) settings.subgameSelect = { saveTheWorld: stw, battleRoyale: br };
      }
      if (loaded.itemShop && typeof loaded.itemShop === "object") {
        settings.itemShop = {
          mode: ["fnbr", "random", "custom"].includes(loaded.itemShop.mode) ? loaded.itemShop.mode : "fnbr",
          rotationHour: Number.isInteger(loaded.itemShop.rotationHour) && loaded.itemShop.rotationHour >= 0 && loaded.itemShop.rotationHour <= 23 ? loaded.itemShop.rotationHour : 0,
          weeklyDurationDays: Number.isInteger(loaded.itemShop.weeklyDurationDays) && loaded.itemShop.weeklyDurationDays >= 1 && loaded.itemShop.weeklyDurationDays <= 30 ? loaded.itemShop.weeklyDurationDays : 7,
          custom: loaded.itemShop.custom && typeof loaded.itemShop.custom === "object" ? {
            featured: Array.isArray(loaded.itemShop.custom.featured) ? loaded.itemShop.custom.featured : [],
            daily: Array.isArray(loaded.itemShop.custom.daily) ? loaded.itemShop.custom.daily : []
          } : undefined,
          random: loaded.itemShop.random && typeof loaded.itemShop.random === "object" ? {
            seed: String(loaded.itemShop.random.seed ?? "core_shop_seed_0"),
            rerolledAt: loaded.itemShop.random.rerolledAt ? String(loaded.itemShop.random.rerolledAt) : undefined
          } : undefined
        };
      }
      settings.events = sanitizeEvents(loaded.events, defaults.events);
      if (!(Number(loaded.theEndBlackHoleRevision) >= 1)) settings.events.theEndBlackHole = "off";
      settings.theEndBlackHoleRevision = theEndBlackHoleRevision;
      settings.battlepass = sanitizeBattlePass(loaded.battlepass, defaults.battlepass);
      if (loaded.seasonalEvents === false && !loaded.events?.mode) {
        settings.events.mode = "off";
      }
    } catch (error) {
      console.error(`${file} holds a value that can't be used (${error.message}): what comes after it has its default`);
    }
  }

  // The Events page and the Item Shop page both have the rotation hour and the weekly length; the shop, the calendar and the season
  // clock read the shop's (store/itemshop.js). The two are kept the same, whichever page changes them.
  const defaultShop = () => ({ mode: "fnbr", rotationHour: defaults.events.rotationHour, weeklyDurationDays: defaults.events.weeklyDurationDays });
  const shopTimesOf = ({ rotationHour, weeklyDurationDays }) => ({ rotationHour, weeklyDurationDays });
  const eventsFollowShop = () => {
    settings.events = { ...settings.events, ...shopTimesOf(settings.itemShop ?? defaultShop()) };
  };
  const shopFollowsEvents = () => {
    settings.itemShop = { ...(settings.itemShop ?? defaultShop()), ...shopTimesOf(settings.events) };
  };
  if (settings.itemShop) eventsFollowShop();
  else if (settings.events.rotationHour !== defaults.events.rotationHour || settings.events.weeklyDurationDays !== defaults.events.weeklyDurationDays) shopFollowsEvents();

  function save() {
    if (file) writeJson(file, settings);
  }

  return {
    get() {
      return {
        ...settings,
        defaultFoundersAccess: settings.defaultFoundersAccess !== false,
        remoteAdmin: settings.remoteAdmin === true,
        allowedHostingIps: [...(settings.allowedHostingIps ?? defaults.allowedHostingIps)],
        regionHostingIps: JSON.parse(JSON.stringify(settings.regionHostingIps ?? {})),
        regionPingServers: JSON.parse(JSON.stringify(settings.regionPingServers ?? {})),
        customMatchServers: JSON.parse(JSON.stringify(settings.customMatchServers ?? [])),
        customMatchFallback: settings.customMatchFallback === true,
        serverGameModes: JSON.parse(JSON.stringify(settings.serverGameModes ?? [])),
        customMatchNoRewards: settings.customMatchNoRewards !== false,
        allowedBuilds: settings.allowedBuilds ? [...settings.allowedBuilds] : null,
        structureLimits: { ...settings.structureLimits },
        battleRoyaleRewards: JSON.parse(JSON.stringify(settings.battleRoyaleRewards)),
        cheatAccounts: [...settings.cheatAccounts],
        maintenance: { ...settings.maintenance },
        loginQueue: { ...settings.loginQueue },
        alwaysAllowed: { ...settings.alwaysAllowed, accounts: [...settings.alwaysAllowed.accounts] },
        creators: (settings.creators ?? []).map((creator) => ({ ...creator })),
        creativePublishAccounts: [...(settings.creativePublishAccounts ?? [])],
        epicEventOverrides: JSON.parse(JSON.stringify(settings.epicEventOverrides ?? {})),
        epicSeasonEventsEnabled: settings.epicSeasonEventsEnabled !== false,
        battleRoyaleNewsEnabled: typeof settings.battleRoyaleNewsEnabled === "boolean" ? settings.battleRoyaleNewsEnabled : undefined,
        battleRoyaleNews: settings.battleRoyaleNews ? JSON.parse(JSON.stringify(settings.battleRoyaleNews)) : undefined,
        creativeNews: settings.creativeNews ? settings.creativeNews.map((entry) => ({ ...entry })) : undefined,
        loginMessage: settings.loginMessage ? { ...settings.loginMessage } : undefined,
        lobbyNotice: settings.lobbyNotice ? JSON.parse(JSON.stringify(settings.lobbyNotice)) : undefined,
        playlistImages: settings.playlistImages ? { ...settings.playlistImages } : undefined,
        creativeFeatures: settings.creativeFeatures ? settings.creativeFeatures.map((entry) => ({ ...entry })) : undefined,
        creativeLtmIslands: settings.creativeLtmIslands ? JSON.parse(JSON.stringify(settings.creativeLtmIslands)) : undefined,
        creativeFeaturedHub: settings.creativeFeaturedHub ?? undefined,
        subgameSelect: settings.subgameSelect ? JSON.parse(JSON.stringify(settings.subgameSelect)) : undefined,
        communityVoteOutfits: structuredClone(settings.communityVoteOutfits ?? []),
        itemShop: settings.itemShop ? JSON.parse(JSON.stringify(settings.itemShop)) : { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7 },
        events: JSON.parse(JSON.stringify(settings.events ?? defaults.events)),
        battlepass: JSON.parse(JSON.stringify(settings.battlepass ?? defaults.battlepass)),
        battlePassRewards: structuredClone(settings.battlePassRewards ?? {}),
        challengeUnlock: JSON.parse(JSON.stringify(settings.challengeUnlock ?? {})),
        eventChallengeUnlock: JSON.parse(JSON.stringify(settings.eventChallengeUnlock ?? {}))
      };
    },

    update(partial = {}) {
      if (typeof partial.requirePassword === "boolean") settings.requirePassword = partial.requirePassword;
      if (typeof partial.allowRegistration === "boolean") settings.allowRegistration = partial.allowRegistration;
      if (typeof partial.showItemImages === "boolean") settings.showItemImages = partial.showItemImages;
      if (typeof partial.allowAutoRegistration === "boolean") settings.allowAutoRegistration = partial.allowAutoRegistration;
      if (typeof partial.requireHardwareId === "boolean") settings.requireHardwareId = partial.requireHardwareId;
      if (typeof partial.requireNewLauncher === "boolean") settings.requireNewLauncher = partial.requireNewLauncher;
      if (partial.battlepass && typeof partial.battlepass === "object") {
        settings.battlepass = sanitizeBattlePass(partial.battlepass, settings.battlepass ?? defaults.battlepass);
      }
      if (partial.events && typeof partial.events === "object") {
        const { seasonStartsSet, buildStarts, ...input } = partial.events;
        settings.events = withSeasonStartsSet(sanitizeEvents(input, settings.events ?? defaults.events), settings.events ?? defaults.events);
        settings.seasonalEvents = settings.events.mode !== "off";
        if (partial.events.rotationHour !== undefined || partial.events.weeklyDurationDays !== undefined) shopFollowsEvents();
      }
      if (typeof partial.seasonalEvents === "boolean") {
        settings.seasonalEvents = partial.seasonalEvents;
        if (!partial.events) {
          settings.events = settings.events ?? JSON.parse(JSON.stringify(defaults.events));
          if (partial.seasonalEvents === false && settings.events.mode !== "off") settings.events.mode = "off";
          else if (partial.seasonalEvents === true && settings.events.mode === "off") settings.events.mode = "auto";
        }
      }
      if (typeof partial.defaultFoundersAccess === "boolean") {
        settings.defaultFoundersAccess = partial.defaultFoundersAccess;
      } else if (partial.defaultFoundersAccess === null) {
        delete settings.defaultFoundersAccess;
      }
      if (typeof partial.battleRoyaleVbucks === "boolean") settings.battleRoyaleVbucks = partial.battleRoyaleVbucks;
      if (typeof partial.remoteAdmin === "boolean") settings.remoteAdmin = partial.remoteAdmin;
      if (typeof partial.battleRoyaleNewsEnabled === "boolean") {
        settings.battleRoyaleNewsEnabled = partial.battleRoyaleNewsEnabled;
      } else if (partial.battleRoyaleNewsEnabled === null) {
        delete settings.battleRoyaleNewsEnabled;
      }
      if (typeof partial.loginMessageEnabled === "boolean") {
        settings.loginMessageEnabled = partial.loginMessageEnabled;
      } else if (partial.loginMessageEnabled === null) {
        delete settings.loginMessageEnabled;
      }
      if (sidebarWidthValue(partial.sidebarWidth) !== undefined) {
        settings.sidebarWidth = sidebarWidthValue(partial.sidebarWidth);
      } else if (partial.sidebarWidth === null) {
        settings.sidebarWidth = defaults.sidebarWidth;
      }
      settings.battleRoyaleRewards = battleRoyaleRewards(partial.battleRoyaleRewards, legacyRewards(partial, settings.battleRoyaleRewards));
      const structureLimit = structureLimitValue(partial.structureLimit);
      if (partial.structureLimit !== undefined && structureLimit !== undefined) settings.structureLimit = structureLimit;
      settings.structureLimits = structureLimits(partial.structureLimits, settings.structureLimits);
      settings.cheats = cheatMode(partial.cheats) ?? settings.cheats;
      settings.cheatAccounts = cheatAccounts(partial.cheatAccounts) ?? settings.cheatAccounts;
      settings.maintenance = maintenanceValue(partial.maintenance, settings.maintenance);
      settings.loginQueue = loginQueueValue(partial.loginQueue, settings.loginQueue);
      settings.alwaysAllowed = alwaysAllowedValue(partial.alwaysAllowed, settings.alwaysAllowed);
      if (partial.creators !== undefined) settings.creators = sanitizeCreators(partial.creators) ?? settings.creators ?? [];
      settings.creativePublishAccounts = sanitizePublishAccounts(partial.creativePublishAccounts) ?? settings.creativePublishAccounts ?? [];
      // The old way (config.json's creatorNames, scripts): the creators without an account become these names.
      const legacyNames = sanitizeCreatorNames(partial.creatorNames);
      if (legacyNames) settings.creators = withLegacyNames(settings.creators, legacyNames);
      const payout = payoutPercentValue(partial.creatorPayoutPercent);
      if (payout !== undefined) settings.creatorPayoutPercent = payout;
      if (typeof partial.creatorTwitchPrimePacks === "boolean") settings.creatorTwitchPrimePacks = partial.creatorTwitchPrimePacks;
      if (typeof partial.hideEmptyEventsTab === "boolean") settings.hideEmptyEventsTab = partial.hideEmptyEventsTab;
      if (partial.epicEventOverrides !== undefined) settings.epicEventOverrides = sanitizeEpicEventOverrides(partial.epicEventOverrides);
      if (typeof partial.epicSeasonEventsEnabled === "boolean") settings.epicSeasonEventsEnabled = partial.epicSeasonEventsEnabled;
      settings.matchmakingGatherSeconds = gatherSeconds(partial.matchmakingGatherSeconds) ?? settings.matchmakingGatherSeconds;
      const warmup = warmupSecondsValue(partial.warmupSeconds);
      if (partial.warmupSeconds !== undefined && warmup !== undefined) settings.warmupSeconds = warmup;
      if (typeof partial.lateJoin === "boolean") settings.lateJoin = partial.lateJoin;
      if (partial.bots !== undefined) settings.bots = botsValue(partial.bots, settings.bots);
      if (typeof partial.ltmOriginalDates === "boolean") settings.ltmOriginalDates = partial.ltmOriginalDates;
      if (typeof partial.allGameModes === "boolean") settings.allGameModes = partial.allGameModes;
      if (partial.ltmCloseEncounters !== undefined) settings.ltmCloseEncounters = closeEncountersValue(partial.ltmCloseEncounters, settings.ltmCloseEncounters);
      if (typeof partial.challengesAllUnlocked === "boolean") settings.challengesAllUnlocked = partial.challengesAllUnlocked;
      settings.challengeUnlock = challengeUnlockValue(partial.challengeUnlock, settings.challengeUnlock ?? {});
      settings.eventChallengeUnlock = eventChallengeUnlockValue(partial.eventChallengeUnlock, settings.eventChallengeUnlock ?? {});
      if (typeof partial.fortnitemaresReplacesDefaults === "boolean") settings.fortnitemaresReplacesDefaults = partial.fortnitemaresReplacesDefaults;
      if (typeof partial.fortnitemaresOutage === "boolean") settings.fortnitemaresOutage = partial.fortnitemaresOutage;
      if (typeof partial.lockEventPlaylists === "boolean") settings.lockEventPlaylists = partial.lockEventPlaylists;
      if (typeof partial.completeBrokenChallenges === "boolean") settings.completeBrokenChallenges = partial.completeBrokenChallenges;
      if (typeof partial.regionFallback === "boolean") settings.regionFallback = partial.regionFallback;
      if (typeof partial.vbuckPacks === "boolean") settings.vbuckPacks = partial.vbuckPacks;
      if (typeof partial.vivoxVoice === "boolean") settings.vivoxVoice = partial.vivoxVoice;
      if (typeof partial.gifting === "boolean") settings.gifting = partial.gifting;
      if (typeof partial.giftingBattlePass === "boolean") settings.giftingBattlePass = partial.giftingBattlePass;
      if (typeof partial.giftingYourself === "boolean") settings.giftingYourself = partial.giftingYourself;
      if (storeCurrencyValue(partial.storeCurrency)) settings.storeCurrency = partial.storeCurrency;
      if (crewMonthValue(partial.crewMonth)) settings.crewMonth = partial.crewMonth;
      if (typeof partial.giftingOriginalDates === "boolean") settings.giftingOriginalDates = partial.giftingOriginalDates;
      if (giftingFriendDaysValue(partial.giftingFriendDays) !== undefined) settings.giftingFriendDays = giftingFriendDaysValue(partial.giftingFriendDays);
      settings.giftingDailyLimit = giftingDailyLimitValue(partial.giftingDailyLimit) ?? settings.giftingDailyLimit ?? defaultGiftingDailyLimit;
      if (partial.purchaseMode === "free" || partial.purchaseMode === "code") settings.purchaseMode = partial.purchaseMode;
      const voteOutfits = partial.communityVoteOutfits === undefined ? undefined : communityVoteOutfitsValue(partial.communityVoteOutfits);
      const voteSwitchedOn = partial.communityVote === "on" && settings.communityVote !== "on";
      if (voteOutfits || voteSwitchedOn) settings.communityVoteOutfits = changeCommunityVoteOutfits(settings.communityVoteOutfits, voteOutfits && structuredClone(voteOutfits), voteSwitchedOn);
      if (communityVoteModeValue(partial.communityVote)) settings.communityVote = partial.communityVote;
      if (typeof partial.twitchPrimePack === "boolean") settings.twitchPrimePack = partial.twitchPrimePack;
      if (typeof partial.builtInEmotes === "boolean") settings.builtInEmotes = partial.builtInEmotes;
      if (typeof partial.exclusiveItems === "boolean") settings.exclusiveItems = partial.exclusiveItems;
      if (typeof partial.unreleasedIslands === "boolean") settings.unreleasedIslands = partial.unreleasedIslands;
      if (typeof partial.hiddenCreativeItems === "boolean") settings.hiddenCreativeItems = partial.hiddenCreativeItems;
      if (typeof partial.creativeWeapons === "boolean") settings.creativeWeapons = partial.creativeWeapons;
      settings.creativeItems = ownItemsValue(partial.creativeItems) ?? settings.creativeItems ?? [];
      if (partial.battlePassRewards !== undefined) settings.battlePassRewards = battlePassRewardsValue(partial.battlePassRewards, settings.battlePassRewards);
      if (partial.extraPacks !== undefined) settings.extraPacks = extraPacksValue(partial.extraPacks, settings.extraPacks ?? {});
      settings.chapterTwoIntro = apolloIntroModeValue(partial.chapterTwoIntro) ?? settings.chapterTwoIntro ?? defaultApolloIntro;
      if (zeroCrisisModeValue(partial.zeroCrisisIntro)) settings.zeroCrisisIntroChosen = true;
      settings.zeroCrisisIntro = zeroCrisisModeValue(partial.zeroCrisisIntro) ?? settings.zeroCrisisIntro ?? defaultZeroCrisisIntro;
      if (partial.superchargedXp !== undefined) settings.superchargedXp = superchargedXpValue(partial.superchargedXp, settings.superchargedXp);
      if (typeof partial.creativeEarlyAccess === "boolean") settings.creativeEarlyAccess = partial.creativeEarlyAccess;
      if (typeof partial.radioOlderStreams === "boolean") settings.radioOlderStreams = partial.radioOlderStreams;
      if (partial.radioMusic !== undefined) settings.radioMusic = radioMusicValue(partial.radioMusic, settings.radioMusic) ?? settings.radioMusic;
      if (partial.partyRoyaleShows !== undefined) settings.partyRoyaleShows = partyRoyaleShowsValue(partial.partyRoyaleShows, settings.partyRoyaleShows) ?? settings.partyRoyaleShows;
      if (partial.creativeVideos !== undefined) settings.creativeVideos = creativeVideosValue(partial.creativeVideos) ?? settings.creativeVideos;
      if (typeof partial.matchStartCountdown === "boolean") settings.matchStartCountdown = partial.matchStartCountdown;
      settings.matchStartBufferSeconds = matchStartBufferValue(partial.matchStartBufferSeconds) ?? settings.matchStartBufferSeconds;
      settings.serverRegions = regionList(partial.serverRegions ?? partial.serverRegion) ?? settings.serverRegions;
      if (partial.matchmakingModes && typeof partial.matchmakingModes === "object") {
        settings.matchmakingModes = sanitizeMatchmakingModes(partial.matchmakingModes, settings.matchmakingModes);
      }
      if (partial.arenaScoring !== undefined) settings.arenaScoring = arenaScoringValue(partial.arenaScoring, settings.arenaScoring);
      if (partial.arenaDivisionHype !== undefined) settings.arenaDivisionHype = arenaDivisionHypeValue(partial.arenaDivisionHype, settings.arenaDivisionHype);
      if (partial.serverLimits && typeof partial.serverLimits === "object") {
        settings.serverLimits = sanitizeServerLimits(partial.serverLimits, settings.serverLimits);
      }
      settings.allowedHostingIps = hostingIps(partial.allowedHostingIps) ?? settings.allowedHostingIps;
      settings.regionHostingIps = regionHostingIps(partial.regionHostingIps) ?? settings.regionHostingIps;
      settings.regionPingServers = regionPingServers(partial.regionPingServers) ?? settings.regionPingServers;
      settings.customMatchServers = customMatchServers(partial.customMatchServers) ?? settings.customMatchServers;
      if (typeof partial.customMatchFallback === "boolean") settings.customMatchFallback = partial.customMatchFallback;
      settings.serverGameModes = serverModeRules(partial.serverGameModes) ?? settings.serverGameModes;
      if (typeof partial.customMatchNoRewards === "boolean") settings.customMatchNoRewards = partial.customMatchNoRewards;
      const builds = allowedBuildList(partial.allowedBuilds);
      if (partial.allowedBuilds !== undefined && builds !== undefined) settings.allowedBuilds = builds;
      if (partial.battleRoyaleNews && typeof partial.battleRoyaleNews === "object") {
        const news = battleRoyaleNewsValue(partial.battleRoyaleNews);
        if (news) settings.battleRoyaleNews = news;
        else delete settings.battleRoyaleNews;
      } else if (partial.battleRoyaleNews === null) {
        delete settings.battleRoyaleNews;
      }
      if (partial.creativeNews !== undefined) {
        const news = newsEntryList(partial.creativeNews);
        if (news) settings.creativeNews = news;
        else delete settings.creativeNews;
      }
      if (partial.playlistImages === null) {
        delete settings.playlistImages;
      } else if (partial.playlistImages !== undefined) {
        const images = playlistImageMap(partial.playlistImages);
        if (images) settings.playlistImages = images;
        else delete settings.playlistImages;
      }
      if (partial.creativeFeatures !== undefined) {
        const features = creativeFeatureList(partial.creativeFeatures);
        if (features) settings.creativeFeatures = features;
        else delete settings.creativeFeatures;
      }
      if (partial.creativeLtmIslands !== undefined) {
        const islands = creativeLtmIslandMap(partial.creativeLtmIslands);
        if (islands) settings.creativeLtmIslands = islands;
        else delete settings.creativeLtmIslands;
      }
      if (partial.creativeFeaturedHub !== undefined) {
        const hub = creativeHubCode(partial.creativeFeaturedHub);
        if (hub) settings.creativeFeaturedHub = hub;
        else delete settings.creativeFeaturedHub;
      }
      if (partial.lobbyNotice && typeof partial.lobbyNotice === "object") {
        settings.lobbyNotice = lobbyNoticeValue(partial.lobbyNotice);
      } else if (partial.lobbyNotice === null) {
        delete settings.lobbyNotice;
      }
      if (partial.loginMessage && typeof partial.loginMessage === "object") {
        settings.loginMessage = {
          title: String(partial.loginMessage.title ?? ""),
          body: String(partial.loginMessage.body ?? "")
        };
      } else if (partial.loginMessage === null) {
        delete settings.loginMessage;
      }
      if (partial.subgameSelect && typeof partial.subgameSelect === "object") {
        const currentSub = settings.subgameSelect ?? {};
        const stw = partial.subgameSelect.saveTheWorld !== undefined
          ? (partial.subgameSelect.saveTheWorld && typeof partial.subgameSelect.saveTheWorld === "object" ? {
            title: String(partial.subgameSelect.saveTheWorld.title ?? ""),
            body: String(partial.subgameSelect.saveTheWorld.body ?? "")
          } : undefined)
          : currentSub.saveTheWorld;
        const br = partial.subgameSelect.battleRoyale !== undefined
          ? (partial.subgameSelect.battleRoyale && typeof partial.subgameSelect.battleRoyale === "object" ? {
            title: String(partial.subgameSelect.battleRoyale.title ?? ""),
            body: String(partial.subgameSelect.battleRoyale.body ?? "")
          } : undefined)
          : currentSub.battleRoyale;
        if (stw || br) {
          settings.subgameSelect = { saveTheWorld: stw, battleRoyale: br };
        } else {
          delete settings.subgameSelect;
        }
      } else if (partial.subgameSelect === null) {
        delete settings.subgameSelect;
      }
      if (partial.itemShop && typeof partial.itemShop === "object") {
        const currentShop = settings.itemShop ?? { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7 };
        const mode = ["fnbr", "random", "custom"].includes(partial.itemShop.mode) ? partial.itemShop.mode : currentShop.mode;
        const rotationHour = partial.itemShop.rotationHour !== undefined
          ? (Number.isInteger(Number(partial.itemShop.rotationHour)) && Number(partial.itemShop.rotationHour) >= 0 && Number(partial.itemShop.rotationHour) <= 23 ? Number(partial.itemShop.rotationHour) : 0)
          : (currentShop.rotationHour ?? 0);
        const weeklyDurationDays = partial.itemShop.weeklyDurationDays !== undefined
          ? (Number.isInteger(Number(partial.itemShop.weeklyDurationDays)) && Number(partial.itemShop.weeklyDurationDays) >= 1 && Number(partial.itemShop.weeklyDurationDays) <= 30 ? Number(partial.itemShop.weeklyDurationDays) : 7)
          : (currentShop.weeklyDurationDays ?? 7);

        settings.itemShop = {
          mode,
          rotationHour,
          weeklyDurationDays,
          custom: partial.itemShop.custom !== undefined ? (partial.itemShop.custom ? {
            featured: Array.isArray(partial.itemShop.custom.featured) ? partial.itemShop.custom.featured : [],
            daily: Array.isArray(partial.itemShop.custom.daily) ? partial.itemShop.custom.daily : []
          } : undefined) : currentShop.custom,
          random: partial.itemShop.random !== undefined ? (partial.itemShop.random ? {
            seed: String(partial.itemShop.random.seed ?? "core_shop_seed_0"),
            rerolledAt: partial.itemShop.random.rerolledAt ? String(partial.itemShop.random.rerolledAt) : new Date().toISOString()
          } : undefined) : currentShop.random
        };
        eventsFollowShop();
      } else if (partial.itemShop === null) {
        delete settings.itemShop;
        eventsFollowShop();
      }
      save();
      return this.get();
    },

    // Adds one IP address to the Trusted Hosting IPs; anything else (or a full list) changes nothing.
    addHostingIp(ip) {
      const address = hostingIp(ip);
      if (!address) return this.get();
      settings.allowedHostingIps = hostingIps([...(settings.allowedHostingIps ?? defaults.allowedHostingIps), address]);
      save();
      return this.get();
    },

    removeHostingIp(ip) {
      if (typeof ip !== "string") return this.get();
      const address = hostingIp(ip) ?? ip.trim();
      settings.allowedHostingIps = (settings.allowedHostingIps ?? defaults.allowedHostingIps).filter((item) => item !== address);
      save();
      return this.get();
    },

    // Keeps the day a season's replay started (store/itemshop.js seasonStart), touching nothing else in events.
    recordSeasonStart(season, date) {
      const events = settings.events ?? JSON.parse(JSON.stringify(defaults.events));
      settings.events = { ...events, seasonStarts: sanitizeEvents({ seasonStarts: { [season]: date } }, events).seasonStarts };
      save();
    },

    // Keeps the day a build with a replay start of its own was first served, the same way.
    recordBuildStart(id, date) {
      const events = settings.events ?? JSON.parse(JSON.stringify(defaults.events));
      settings.events = { ...events, buildStarts: sanitizeEvents({ buildStarts: { [id]: date } }, events).buildStarts };
      save();
    }
  };
}
