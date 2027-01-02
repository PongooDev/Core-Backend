import { test } from "node:test";
import assert from "node:assert/strict";
import { get, post, startBackend, userLogin } from "./helpers.js";

const admin = (backend, urlPath, body) => (body === undefined
  ? get(backend.port, `/admin/api${urlPath}`)
  : post(backend.port, `/admin/api${urlPath}`, undefined, body));

test("admin matchmaking tab: navigation, overview, gamemode toggles, server limits, timings, and rewards", async () => {
  const backend = await startBackend();

  try {
    // 1. GET /admin serves HTML with Matchmaking replacing Sessions in the sidebar
    const panelHtml = await get(backend.port, "/admin");
    assert.equal(panelHtml.status, 200);
    assert.ok(panelHtml.body.includes('href="#/matchmaking"'));
    assert.ok(panelHtml.body.includes('data-view="matchmaking"'));
    assert.ok(panelHtml.body.includes("Matchmaking"));
    // Old sessions nav link replaced
    assert.ok(!panelHtml.body.includes('data-view="sessions"><svg'));
    // Dashboard links to matchmaking
    assert.ok(panelHtml.body.includes('href: "#/matchmaking", class: "muted", text: "Manage →"'));

    // 2. GET /admin/api/matchmaking/overview returns default modes, limits, timing, and playlists
    const overviewRes = await admin(backend, "/matchmaking/overview");
    assert.equal(overviewRes.status, 200);
    const ov = overviewRes.body;

    // Modes default to all true
    assert.deepEqual(ov.modes, { solo: true, duo: true, squad: true, fiftyFifty: true, shootingTest: false, highExplosives: false, sneakySilencers: false, sniperShootout: false,
      speedyStorm: false, takeToTheSkies: false, lotsaLoot: false, blitz: false, fiveByTwenty: false, highJump: false, useItOrLoseIt: false, steadyStorm: false,
      solidGold: false, skySupply: false, shotguns: false, blitzSolo: false, blitzDuo: false, fiftyFiftyV2: false, highExplosivesSolo: false,
      highExplosivesSquads: false, sniperShootoutSolo: false, sniperShootoutDuos: false, sniperShootoutSquads: false, skySupplyDuos: false,
      skySupplySquads: false, solidGoldSolo: false, impactSolo: false, impactDuos: false, impactSquads: false, infinityGauntlet: false,
      soloShowdown: false, closeEncounters: false, closeEncountersSolo: false, closeEncountersDuos: false, solidGoldDuos: false, blitzV2: false, sniperShootoutV3: false, teamsOf20V2: false, playground: false, fiftyFiftyV3: false, sniperShootoutV3Solo: false, sniperShootoutV3Duos: false, finalFight: false, finalFightTeams12: false, fiftyFiftySeason5: true,
      playgroundV2: true, flyExplosives: false, flyExplosivesSolo: false, flyExplosivesDuos: false, steadyStormSolo: false, steadyStormDuos: false,
      steadyStormSquads: false, soaring50s: false, sniperShootoutV4: false, sniperShootoutV4Solo: false, sniperShootoutV4Duos: false,
      scoreRoyaleSolo: false, scoreRoyaleDuos: false, scoreRoyaleSquads: false, solidGoldSeason5: false, solidGoldSeason5Solo: false,
      solidGoldSeason5Duos: false, fiftyFiftySolidGold: false, getaway: true, getawayDuos: true, getawaySolo: false, closeEncountersSeason5: false,
      closeEncountersSeason5Solo: false, closeEncountersSeason5Duos: false, soaringSolos: true, soaringDuos: false, soaringSquads: false,
      fiftyFiftySeason6: true, discoDomination: false, discoDomination602: true, discoDomination32: false, highExplosivesSeason6Solo: false,
      highExplosivesSeason6Squads: false, steadyStormSeason6Solo: false, steadyStormSeason6Duos: false, steadyStormSeason6Squads: false,
      discoDomination40: false, discoDominationAlt: false, blitzSeason6Solo: false, blitzSeason6Duos: false, blitzSeason6Squads: false,
      gliderRedeploySolo: false, gliderRedeployDuos: false, gliderRedeploySquads: false,
      fortnitemares2018Solo: true, fortnitemares2018Duos: true, fortnitemares2018Squads: true, discoDomination40Alt: false, discoDomination32Alt: false, teamTerror: true,
      foodFight: true, foodFight12: false, wildWestSolo: true, wildWestDuos: true, wildWestSquads: true, discoDomination32Alt630: false,
      teamRumble: true, fiftyFiftySeason7: true, closeEncountersSeason7Squads: true, closeEncountersSeason7Solo: true, closeEncountersSeason7Duos: true,
      highExplosivesSeason7Solo: false, highExplosivesSeason7Squads: false, unvaultedSquads: false, unvaultedSolo: false, unvaultedDuos: false,
      siphonSolo: false, siphonDuos: false, siphonSquads: false, sniperShootoutSeason7Duos: false, sniperShootoutSeason7Solo: false,
      sniperShootoutSeason7Squads: false, soaringSeason7Solo: false, soaringSeason7Duos: false, soaringSeason7Squads: false,
      // 7.10's 14 Days of Fortnite modes, on by default.
      teamsOf33: true, unvaultedSquads710: true, siphonSolo710: true, teamTerror710: true, barebonesSquads: true, slideSolo: true, holidayDisco: true,
      sniperShootoutDuos710: true, solidGoldSquads710: true, scoreRoyaleDuos710: true, foodFight16: true, groundGameSquads: true, sneakySilencersSolo710: true,
      closeEncounters50s: true, wildWestSquads710: true, steadyStormSolo710: true, highExplosives50s: true, highExplosivesSquads710: true, oneShotSquads: true,
      // 7.20's One Shot, Ice Storm and Sniper Shootout, on by default.
      oneShotSquads720: true, iceStormSolo: true, iceStormDuos: true, iceStormSquads: true, sniperShootoutSolo720: true, sniperShootoutDuos720: true,
      sniperShootoutSquads720: true,
      // 7.30's Party at Pleasant Park, NFL Rumble and Wild West Duos, on by default.
      partyAtPleasantPark: true, nflRumble: true, wildWestDuos730: true,
      // 7.40's Love Shot (Duos), Sword Fight (Squads), Catch! and Driftin', on by default; their other playlists by their switches.
      loveShotDuos: true, loveShotSolo: false, loveShotSquads: false, swordFightSquads: true, swordFightSolo: false, swordFightDuos: false,
      catchSolo: true, catchDuos: true, catchSquads: true, driftin: true, driftin40: false, driftin20s: false, fiftyFiftySeason8: true, closeEncountersSeason8Squads: false, teamRumbleSeason8: false, flyExplosivesSeason8Squads: false, oneShotSeason8Squads: false, solidGoldSeason8Squads: false, classicSeason8Squads: false, slideSeason8Duos: false, getawaySeason8Squads: false, getawaySeason8Duos: false, floorIsLavaSquads: false, floorIsLavaDuos: false, floorIsLavaSolo: false, sniperShootoutSeason8Duos: false, sniperShootoutSeason8Squads: false, goingGreenSquads: false, airRoyaleDuos: false, foodFightDeepFried: false, endgame: false, endgame48: false, endgame64: false, unvaulting: true, arenaSolo: true, arenaDuos: true, arenaTrios: true, arenaSquads: true, arenaDuosSeason16: true, arenaTriosSeason16: true, fiftyFiftySeason9: true, triosSeason9: false, fogOfWarSummerSplash: false, highExplosivesSummerSplash: false, closeEncountersSummerSplashDuos: false, closeEncountersSummerSplashSquads: false, sniperShootoutSummerSplashSolo: false, sniperShootoutSummerSplashDuos: false, unvaultedSummerSplashDuos: false, unvaultedSummerSplashSquads: false, blitzSummerSplash: false, paybackSummerSplashDuos: false, paybackSummerSplashSquads: false, oneShotSummerSplashSolo: false, oneShotSummerSplashDuos: false, catchSummerSplashDuos: false, catchSummerSplashSquads: false, arsenalSummerSplash: false, knockoutShuffleSquads: false, knockoutShuffleDuos: false, knockoutAirRaidSquads: false, knockoutAirRaidDuos: false, tankBattleSeason13Solo: false, tankBattleSeason13Duos: false, tankBattleSeason13Squads: false, fishingFrenzySolo: false, ragsToRichesSolo: false, ragsToRichesDuos: false, ragsToRichesSquads: false, joyRideSolo: false, joyRideDuos12: false, joyRideDuos14: false, joyRideTrios: false, marvelKnockoutDuos: true, marvelKnockoutTrios: true, marvelKnockoutSquads: false, marvelStandoff: false, marvelStandoff12: false, marvelTakeover12: false, marvelTakeover: false, teamRumbleOneShotSeason14: false, teamRumbleSolidGoldSeason14: false, teamRumbleUnvaultedSeason14: false, teamRumbleSiphonSeason14: false, rallyRoyaleSolo: true, rallyRoyaleDuos: true, rallyRoyaleSquads: false, rallyRoyaleSolo24: false, rallyRoyaleDuos24: false, rallyRoyaleSquads24: false, takeover12: false, takeover8: false, midasRevengeSolo: true, midasRevengeDuos: true, midasRevengeSquads: true, midasRevengeSoloThinFog: false, midasRevengeSoloThickFog: false, midasRevengeDuosThinFog: false, midasRevengeDuosThickFog: false, midasRevengeSquadsThinFog: false, midasRevengeSquadsThickFog: false, battleLabFortnitemaresThinFog: false, battleLabFortnitemares: false, battleLabFortnitemaresThickFog: false, scoreRoyaleSoloSeason14: false, scoreRoyaleDuosSeason14: false, scoreRoyaleSquadsSeason14: false, tutorial: false, battleLab: false, arsenalWinterfest1131: false, groundGameWinterfest1131: false, oneShotWinterfest1131: false, highExplosivesWinterfest1131: false, solidGoldWinterfest1131: false, sniperShootoutWinterfest1131: false, siphonWinterfest1131: false, wicksBountyWinterfest1131: false, solidGoldDuosWinterfest1131: false, operationDropzone: true, operationKnockout: true, operationKnockoutDuos: true, operationPayload: true, partyRoyale: true, operationInfiltration: true, solidGoldSeason9Squads: false, oneShotSeason9Squads: false, wicksBountySquads: false, wicksBountyDuos: false, wicksBountySolo: false, sniperShootoutSeason9Duos: false, unvaultedSeason9Squads: false, closeEncountersSeason9Squads: false, teamRumbleSeason9: false, teamRumbleSeasonX: true, teamRumbleSeason11: true, teamRumbleSeason12: true, teamRumbleSeason13: true, teamRumbleSeason14: true, teamRumbleSeason15: true, stormKing: true, theCombineHalloween: true, arsenalSeasonX: false, swordFightSeasonXSquads: false, swordFightSeasonXDuos: false, swordFightSeason9Squads: false, swordFightSeason9Solo: false, swordFightSeason9Duos: false, hordeRush: true, teamSplashdown: true, tagSquads: true, tagSolo: true, useWithCareDuos: true, teamRumbleSiphon: true, buildersParadiseSquads: true, loadoutSwapSquads: true, headshotsDuos: true, heavyMetalSquads: true, powerUpSolo: true, strategicStructuresSquads: true, teamRumbleLava: true, leaveNoneBehindDuos: true, rumbleSquads: true, stormChasers: true, tankBattleSquads: true, finalShowdown: false, highExplosivesSeason9Squads: false, sneakySilencersSeason9Solo: false, classicSeason9Squads: false, catchSeason9Squads: false, blitzSeason9Squads: false, theCombine: false, theEnd: true, galileoLive: true, astronomical: true, theDevice: true, galactusEvent: true,
      // 15.30's Mando's Bounty and NFL Rumble, and its other modes by their switches.
      mandosBountySolo: true, mandosBountyDuos: true, mandosBountyTrios: true, mandosBountySquads: true, nflRumble2021: true, teamRumbleOneShotSeason15: false, teamRumbleSolidGoldSeason15: false, teamRumbleUnvaultedSeason15: false, teamRumbleSiphonSeason15: false, siphonRumbleSolo: false, siphonRumbleDuos: false, floorIsLavaTriosSeason15: false,
      // 16.40's modes, all the host's.
      impossibleEscapePvE: false, impossibleEscapePvP: false, floorRestoresSolo1640: false, floorRestoresDuos1640: false, floorRestoresSquads1640: false, heavyMetalSolo1640: false,
      heavyMetalDuos1640: false, heavyMetalSquads1640: false, ragsToRichesSolo1640: false, ragsToRichesDuos1640: false, ragsToRichesSquads1640: false, throwdownSolo1640: false,
      throwdownDuos1640: false, throwdownTrios1640: false, throwdownSquads1640: false, pickaxeFrenzySolo1640: false, pickaxeFrenzyDuos1640: false, pickaxeFrenzyTrios1640: false,
      pickaxeFrenzySquads1640: false, midasRevengeSolo1640: false, midasRevengeDuos1640: false, midasRevengeSquads1640: false, creativeLtm222DeathRun: false,
      creativeLtmNewRVB2: false, creativeLtmOutbreak: false, creativeLtmPrimalRumble: false, creativeLtmProRVB: false, creativeLtmSpyTycoon: false,
      creativeLtmSurviveTheCity: false,
      // 16.30's The Floor Restores, on by default, and its other modes by their switches.
      floorRestoresSolo: true, floorRestoresDuos: true, floorRestoresSquads: true,
      groundGameSoloSeason16: false, groundGameDuosSeason16: false, groundGameTriosSeason16: false, groundGameSquadsSeason16: false, oneShotSoloSeason16: false, oneShotDuosSeason16: false,
      oneShotSquadsSeason16: false, fogOfWarSquadsSeason16: false, arsenalSquadsSeason16: false, mandosBountySoloSeason16: false, mandosBountyDuosSeason16: false, mandosBountyTriosSeason16: false,
      mandosBountySquadsSeason16: false, bodyguardDuos1630: false, bodyguardTrios1630: false, bodyguardSquads1630: false, floorIsLavaSolo1630: false, floorIsLavaDuos1630: false,
      floorIsLavaTrios1630: false, floorIsLavaSquads1630: false, floorIsLavaDisarmedSolo1630: false, floorIsLavaDisarmedDuos1630: false, floorIsLavaDisarmedTrios1630: false, floorIsLavaDisarmedSquads1630: false,
      shockwaveSolo1630: false, shockwaveDuos1630: false, shockwaveTrios1630: false, shockwaveSquads1630: false, creativeLtmFreakyFlights: false, creativeLtmGoCrazyArena: false,
      creativeLtmProFFAArena: false, creativeLtmShadowVsGhost: false,
      // 16.20's Team Up! Aloy & Lara, on by default, and its Comeback, Arsenal and Creative LTMs by their switches.
      teamUpAloyLara: true, comebackSoloSeason16: false, comebackDuosSeason16: false, comebackTriosSeason16: false, comebackSquadsSeason16: false, arsenalSeason16: false,
      creativeLtmLavaCTF: false, creativeLtmLockdownHorde: false, creativeLtmNE30ZW: false, creativeLtmOVB100GG: false, creativeLtmPropHuntInfinite: false, creativeLtmRVBRumble: false,
      creativeLtmRVBXS: false, creativeLtmTheHoleFFA: false,
      // 16.10's Bodyguard, The Floor Is Lava, Shockwave and Creative LTMs by their switches.
      bodyguardDuosSeason16: false, bodyguardTriosSeason16: false, bodyguardSquadsSeason16: false, floorIsLavaSoloSeason16: false,
      floorIsLavaDuosSeason16: false, floorIsLavaTriosSeason16: false, floorIsLavaSquadsSeason16: false, floorIsLavaDisarmedSoloSeason16: false,
      floorIsLavaDisarmedDuosSeason16: false, floorIsLavaDisarmedTriosSeason16: false, floorIsLavaDisarmedSquadsSeason16: false, shockwaveSoloSeason16: false,
      shockwaveDuosSeason16: false, shockwaveTriosSeason16: false, shockwaveSquadsSeason16: false, creativeLtmAdvancedRVB: false,
      creativeLtmColorSwitch: false, creativeLtmPRO2: false, creativeLtmPiratesOF: false, creativeLtmSurvivalSimDesert: false,
      creativeLtmZWPlacement: false,
      // 16.00's Team Rumble, and its Creative LTMs by their switches.
      teamRumbleSeason16: true, creativeLtmCM: false, creativeLtmGVP: false, creativeLtmMIG8v8: false,
      // 15.50's Bodyguard, and its other modes by their switches.
      bodyguardDuos: true, bodyguardTrios: true, bodyguardSquads: true, heavyMetalSoloSeason15: false, heavyMetalDuosSeason15: false, heavyMetalSquadsSeason15: false, classicLootSolo: false, classicLootDuos: false, classicLootSquads: false, comebackSolo: false, comebackDuos: false, comebackTrios: false, comebackSquads: false, floorIsLavaDisarmedSolo: false, floorIsLavaDisarmedDuos: false, floorIsLavaDisarmedTrios: false, floorIsLavaDisarmedSquads: false, superKnockbackSolo: false, superKnockbackDuos: false, superKnockbackTrios: false, superKnockbackSquads: false, creativeLtm200LevelRun: false, creativeLtmBIOSZWTrio: false, creativeLtmCageFGG: false, creativeLtmContainment: false, creativeLtmFinestYTReal2v2: false, creativeLtmFortniteJB: false, creativeLtmGoGoated3v3: false, creativeLtmJDuth100: false, creativeLtmPararoyale: false, creativeLtmSurvivalSim: false, creativeLtmTycoon: false, creativeLtmWallWars: false,
      // 15.20's The Floor Is Lava, Knockout: Shuffle's Trios and Creative LTMs, by their switches.
      floorIsLavaSquadsSeason15: false, floorIsLavaDuosSeason15: false, floorIsLavaSoloSeason15: false, knockoutShuffleTrios: false, creativeLtm1V1BF: false, creativeLtm2XZoneWars: false,
      creativeLtmBoltBash: false, creativeLtmClixBF: false, creativeLtmLoadoutWarfare: false, creativeLtmMystery: false, creativeLtmOneShot: false, creativeLtmPRO100: false,
      creativeLtmSkydock: false, creativeLtmTumble: false, creativeLtmWaterpark: false, creativeLtmZWBF: false, creativeLtmZodiacGG: false, creativeLtmZoneWarsP: false,
      snowdownShuffleDuos: true, snowdownShuffleSolo: false, snowdownShuffleSquads: false, shockwaveSolo: false, shockwaveSquads: false, airRoyaleSolo16: false, airRoyaleDuos16: false, airRoyaleSquads16: false, pickaxeFrenzySolo: false, pickaxeFrenzyDuos: false, pickaxeFrenzySquads: false, rallyRoyaleSoloSeason15: false, rallyRoyaleDuosSeason15: false, rallyRoyaleSquadsSeason15: false, tiltedTaxisSolo12: false, tiltedTaxisSquads12: false, creativeSpyWithinGold: false, creativeSpyWithinShopper: false, creativeSpyWithinGilded: false, creativeSpyWithinSanta: false, creativeSpyWithinSteam: false, creativeSpyWithinCrystal: false, creativeSpyWithinMidas: false,
      creativeGunFright: false, creativeRetribution: false, creativeMansionOfPower: false, creativeBeachAssault: false, creativeEchoPoint: false, creativeKnockTown: false, creativeVertigo: false, creativePropHunt: false, creativePuppyHugs40: false, creativeDowntownDrop: false, creativeJunkyardJuke: false, creativeWorldRun16: false, creativeSkyStationShowdown: false, creativeWorldRun32: false, creativeWorldRun8: false, creativeZoneWarsColosseum: false, creativeZoneWarsColosseumSolo: false, creativeZoneWarsDesertSolo: false, creativeZoneWarsDesert: false, creativeZoneWarsDownhillRiver: false, creativeZoneWarsDownhillRiverSolo: false, creativeZoneWarsVortex: false, creativeZoneWarsVortexSolo: false, creativeZoneWarsRandom: false, creativeZoneWarsRandomSolo: false, creativeFreeForAll: false, creativeTeamBattle16: false, creativeTeamBattle: false, creativeTeamBattleV2: false, creative16Player2v14: false, creative16Player8v8: false, creative16PlayerCoop: false, creative16PlayerFfa: false, creative40PlayerFfa: false, creative8SquadBattle: false, creative8SquadBattle3: false, creativeSolo1: false, creativeSolo2: false, creativeSolo3: false, creativeSquad1: false, creative4PlayerFfa1: false, creative4PlayerFfa2: false, creativeMap16: false, creativeMap40: false, creativeMap60: false, creativeMap100: false, creativeSearchAndDestroy: false, creativeSearchAndDestroy2: false });

    // 21 Battle Royale playlists: the 4 canonical ones, Shooting Test #1, the other event queues (#190), 3.0's new ones
    // and 3.1's Blitz Solo and Duo, 3.5.1's own twelve, 4.1's Infinity Gauntlet and the nine of 4.2 on (#258: 4.2's Close Encounters in three, its Solid
    // Gold v2 Duos) and 4.4's 50v50 v3 (PongooDev/CoreV2#328) and Sniper Shootout v3's Solo and Duos (#327) and
    // 4.4.2's Final Fight (#325), 4.5's Final Fight: Teams of 12, 5.0's 50v50, 5.10's Playground and Fly Explosives and
    // 5.21's Steady Storm, Soaring 50's and Sniper Shootout v4, and 5.30's Score Royale, Solid Gold and 50v50 Solid Gold,
    // and 5.40's Getaway and Close Encounters, and 5.41's Soaring Solos (Solo, Duos, Squads), and 6.00's 50v50, and 6.01's
    // Disco Domination, and 6.02's seven (Disco Domination, its 32 a side one, High Explosives and Steady Storm), and
    // 6.10's eight (two more Disco Dominations, Blitz! v2 and the defaults with glider redeploy; its three tournament
    // playlists are the Tournaments tab's, not modes), and 6.20's five (Fortnitemares' three and two more Disco Dominations;
    // its three tournament playlists the Tournaments tab's too), and 6.22's Team Terror, and 6.30's six (Food Fight's two, Wild
    // West's three and Disco Domination (32 v 32, Alt) back; its three tournament playlists the Tournaments tab's too), and
    // 6.31's Team Rumble, and 7.00's eighteen (50v50, Close Encounters' three, High Explosives' two, Unvaulted's, Siphon's,
    // Sniper Shootout's and Soaring's three each), and 7.10's nineteen (the 14 Days of Fortnite's), and 7.20's seven (One
    // Shot, the Ice Storm's three and Sniper Shootout's three; its three tournament playlists the Tournaments tab's), and
    // 7.30's three (Party at Pleasant Park, NFL Rumble, Wild West Duos), 7.40's twelve (Love Shot's, Sword Fight's,
    // Catch!'s and Driftin's three each), and 8.00's seven (Season 8's 50v50, Close Encounters, Team Rumble, Fly Explosives,
    // One Shot, Solid Gold and Classic), and 8.20's nine (Slide, the Getaway's two, Floor is Lava's three, Sniper
    // Shootout's two and Going Green), and 8.40's two (Air Royale's duos and Food Fight: Deep Fried), and 8.50's three (Endgame's), and 8.51's one (the Unvaulting), and 9.00's four (Season 9's 50v50, Trios, Solid Gold and One Shot), and 9.01's three (Wick's Bounty's), and 9.10's four (Sniper Shootout, Unvaulted, Close Encounters, Team Rumble), and 9.20's three (Sword Fight's), and 9.21's one (Horde Rush), and 9.30's twenty-one (the 14 Days of Summer's sixteen and Content Update v9.30 #3's five). 7.00's Creative is a
    // game mode always on, with no switch (#375).
    assert.equal(ov.playlists.length, 566, "16.40 adds Impossible Escape (PvE and PvP), The Floor Restores, Heavy Metal, Rags to Riches and Midas' Revenge (three each), Throwdown! and Pickaxe Frenzy (four each) and seven Creative LTMs, 16.30 adds The Floor Restores (three), Ground Game (four), One Shot (three), Fog of War, Arsenal (Squads), Mando's Bounty (four), Bodyguard (three), The Floor Is Lava (four) and its Disarmed (four), Shockwave (four) and four Creative LTMs, 16.20 adds Team Up! Aloy & Lara, Comeback (four), Arsenal and eight Creative LTMs, 16.10 adds Bodyguard (three), The Floor Is Lava (four) and its Disarmed (four), Shockwave (four) and six Creative LTMs, 16.00 adds Team Rumble (Chapter 2 Season 6), the Arena's Duos and Trios and three Creative LTMs, 15.50 adds Bodyguard (three), Heavy Metal (three), Classic Loot (three), Comeback (four), The Floor Is Lava: Disarmed (four), Super Knockback (four) and twelve Creative LTMs, 15.30 adds Mando's Bounty (four), NFL Rumble, Team Rumble's variants (four), Siphon (two) and The Floor Is Lava's Trios, 15.20 adds The Floor Is Lava (three), Knockout: Shuffle's Trios and fourteen Creative LTMs, 15.10 adds Snowdown Shuffle with its modes and The Spy Within, 15.00 adds its Team Rumble, 14.60 adds the live event's, 14.50 adds Score Royale (three), 14.40 adds Fortnitemares: Midas' Revenge (three, and its six fog playlists and Battle Lab's three, #598), 14.30 adds Rally Royale (six) and Takeover (two), 14.20 adds Marvel Takeover (two) and Team Rumble's variants (four), 14.10 adds Marvel Knockout (three) and Marvel Standoff (two), 14.00 adds Team Rumble (Chapter 2 Season 4), 13.40 adds Buckle Up! (four), Rags to Riches (three), Tank Battle and Fishing Frenzy (four), Knockout: Shuffle and Air Raid (four) and Arsenal, 13.30 adds the Summer Splash's second wave (six), 13.20 adds the Summer Splash's nine, 13.00 adds Team Rumble (Chapter 2 Season 3), 12.61 adds The Device, 12.60 adds Operation: Infiltration, 12.50 adds Party Royale and Operation: Payload, 12.41 adds Travis Scott's Astronomical, 12.40 adds Knockout Duos, 12.21 adds the Spy Games Operations, Dropzone and Knockout, 12.00 adds Team Rumble (Chapter 2 Season 2), 11.50 adds Search and Destroy's two Creative islands, 11.31 adds Battle Lab and Winterfest's nine modes, 11.30 adds Live at Risky Reels, 10.20 to 11.11 have the Tutorial, 11.10 adds the Storm King, The Combine (Halloween) and three Creative island modes, 11.00 adds Team Rumble (Chapter 2 Season 1) and the Arena's Squads (#479), 10.40 adds The Combine, The End and its 43 Creative island modes (#466), 9.40 adds the Final Showdown (#591), 10.00 adds Team Rumble (Season X), Arsenal (Season X) and the Arena's Trios, 10.10 Sword Fight's Squads and Duos (Season X)");
    assert.equal(ov.playlists.some((p) => p.id === "creative"), false);
    assert.equal(ov.ltms.originalDates, false);
    // Every LTM is listed once, and in the lobby's order (events/playlistorder.js, #591): the lasting modes, then each mode's versions together.
    const listedIds = ov.ltms.list.map((ltm) => ltm.id);
    assert.equal(listedIds[0], "playground");
    const rags = listedIds.indexOf("ragsToRichesSolo");
    assert.deepEqual(listedIds.slice(rags, rags + 6), ["ragsToRichesSolo", "ragsToRichesSolo1640", "ragsToRichesDuos", "ragsToRichesDuos1640", "ragsToRichesSquads", "ragsToRichesSquads1640"]);
    assert.deepEqual([...listedIds].sort(), ["fiftyFifty",
      "impossibleEscapePvE", "impossibleEscapePvP", "floorRestoresSolo1640", "floorRestoresDuos1640", "floorRestoresSquads1640", "heavyMetalSolo1640", "heavyMetalDuos1640",
      "heavyMetalSquads1640", "ragsToRichesSolo1640", "ragsToRichesDuos1640", "ragsToRichesSquads1640", "throwdownSolo1640", "throwdownDuos1640", "throwdownTrios1640",
      "throwdownSquads1640", "pickaxeFrenzySolo1640", "pickaxeFrenzyDuos1640", "pickaxeFrenzyTrios1640", "pickaxeFrenzySquads1640", "midasRevengeSolo1640", "midasRevengeDuos1640",
      "midasRevengeSquads1640", "creativeLtm222DeathRun", "creativeLtmNewRVB2", "creativeLtmOutbreak", "creativeLtmPrimalRumble", "creativeLtmProRVB", "creativeLtmSpyTycoon",
      "creativeLtmSurviveTheCity",
      "floorRestoresSolo", "floorRestoresDuos", "floorRestoresSquads", "groundGameSoloSeason16", "groundGameDuosSeason16", "groundGameTriosSeason16",
      "groundGameSquadsSeason16", "oneShotSoloSeason16", "oneShotDuosSeason16", "oneShotSquadsSeason16", "fogOfWarSquadsSeason16", "arsenalSquadsSeason16",
      "mandosBountySoloSeason16", "mandosBountyDuosSeason16", "mandosBountyTriosSeason16", "mandosBountySquadsSeason16", "bodyguardDuos1630", "bodyguardTrios1630",
      "bodyguardSquads1630", "floorIsLavaSolo1630", "floorIsLavaDuos1630", "floorIsLavaTrios1630", "floorIsLavaSquads1630", "floorIsLavaDisarmedSolo1630",
      "floorIsLavaDisarmedDuos1630", "floorIsLavaDisarmedTrios1630", "floorIsLavaDisarmedSquads1630", "shockwaveSolo1630", "shockwaveDuos1630", "shockwaveTrios1630",
      "shockwaveSquads1630", "creativeLtmFreakyFlights", "creativeLtmGoCrazyArena", "creativeLtmProFFAArena", "creativeLtmShadowVsGhost",
      "teamUpAloyLara", "comebackSoloSeason16", "comebackDuosSeason16", "comebackTriosSeason16", "comebackSquadsSeason16", "arsenalSeason16", "creativeLtmLavaCTF",
      "creativeLtmLockdownHorde", "creativeLtmNE30ZW", "creativeLtmOVB100GG", "creativeLtmPropHuntInfinite", "creativeLtmRVBRumble", "creativeLtmRVBXS", "creativeLtmTheHoleFFA",
      "highExplosives", "sneakySilencers", "sniperShootout", "shootingTest",
      "speedyStorm", "takeToTheSkies", "lotsaLoot", "blitz", "fiveByTwenty", "highJump", "useItOrLoseIt", "steadyStorm", "solidGold", "skySupply", "shotguns", "blitzSolo", "blitzDuo",
      "fiftyFiftyV2", "highExplosivesSolo", "highExplosivesSquads", "sniperShootoutSolo", "sniperShootoutDuos", "sniperShootoutSquads", "skySupplyDuos",
      "skySupplySquads", "solidGoldSolo", "impactSolo", "impactDuos", "impactSquads", "infinityGauntlet", "soloShowdown", "closeEncounters",
      "closeEncountersSolo", "closeEncountersDuos", "solidGoldDuos", "blitzV2", "sniperShootoutV3", "teamsOf20V2", "playground", "fiftyFiftyV3", "sniperShootoutV3Solo", "sniperShootoutV3Duos", "finalFight", "finalFightTeams12", "fiftyFiftySeason5",
      "playgroundV2", "flyExplosives", "flyExplosivesSolo", "flyExplosivesDuos", "steadyStormSolo", "steadyStormDuos", "steadyStormSquads",
      "soaring50s", "sniperShootoutV4", "sniperShootoutV4Solo", "sniperShootoutV4Duos", "scoreRoyaleSolo", "scoreRoyaleDuos", "scoreRoyaleSquads",
      "solidGoldSeason5", "solidGoldSeason5Solo", "solidGoldSeason5Duos", "fiftyFiftySolidGold", "getaway", "getawayDuos", "getawaySolo",
      "closeEncountersSeason5", "closeEncountersSeason5Solo", "closeEncountersSeason5Duos", "soaringSolos", "soaringDuos", "soaringSquads",
      "fiftyFiftySeason6", "discoDomination", "discoDomination602", "discoDomination32", "highExplosivesSeason6Solo", "highExplosivesSeason6Squads",
      "steadyStormSeason6Solo", "steadyStormSeason6Duos", "steadyStormSeason6Squads", "discoDomination40", "discoDominationAlt",
      "blitzSeason6Solo", "blitzSeason6Duos", "blitzSeason6Squads", "gliderRedeploySolo", "gliderRedeployDuos", "gliderRedeploySquads",
      "fortnitemares2018Solo", "fortnitemares2018Duos", "fortnitemares2018Squads", "discoDomination40Alt", "discoDomination32Alt", "teamTerror",
      "foodFight", "foodFight12", "wildWestSolo", "wildWestDuos", "wildWestSquads", "discoDomination32Alt630", "teamRumble",
      "fiftyFiftySeason7", "closeEncountersSeason7Squads", "closeEncountersSeason7Solo", "closeEncountersSeason7Duos",
      "highExplosivesSeason7Solo", "highExplosivesSeason7Squads", "unvaultedSquads", "unvaultedSolo", "unvaultedDuos",
      "siphonSolo", "siphonDuos", "siphonSquads", "sniperShootoutSeason7Duos", "sniperShootoutSeason7Solo", "sniperShootoutSeason7Squads",
      "soaringSeason7Solo", "soaringSeason7Duos", "soaringSeason7Squads",
      "teamsOf33", "unvaultedSquads710", "siphonSolo710", "teamTerror710", "barebonesSquads", "slideSolo", "holidayDisco", "sniperShootoutDuos710",
      "solidGoldSquads710", "scoreRoyaleDuos710", "foodFight16", "groundGameSquads", "sneakySilencersSolo710", "closeEncounters50s", "wildWestSquads710",
      "steadyStormSolo710", "highExplosives50s", "highExplosivesSquads710", "oneShotSquads",
      "oneShotSquads720", "iceStormSolo", "iceStormDuos", "iceStormSquads", "sniperShootoutSolo720", "sniperShootoutDuos720", "sniperShootoutSquads720",
      "partyAtPleasantPark", "nflRumble", "wildWestDuos730",
      "loveShotDuos", "loveShotSolo", "loveShotSquads", "swordFightSquads", "swordFightSolo", "swordFightDuos", "catchSolo", "catchDuos",
      "catchSquads", "driftin", "driftin40", "driftin20s",
      "fiftyFiftySeason8", "closeEncountersSeason8Squads", "teamRumbleSeason8", "flyExplosivesSeason8Squads", "oneShotSeason8Squads",
      "solidGoldSeason8Squads", "classicSeason8Squads", "slideSeason8Duos", "getawaySeason8Squads", "getawaySeason8Duos",
      "floorIsLavaSquads", "floorIsLavaDuos", "floorIsLavaSolo", "sniperShootoutSeason8Duos", "sniperShootoutSeason8Squads", "goingGreenSquads",
      "mandosBountySolo", "mandosBountyDuos", "mandosBountyTrios", "mandosBountySquads", "nflRumble2021", "teamRumbleOneShotSeason15", "teamRumbleSolidGoldSeason15", "teamRumbleUnvaultedSeason15", "teamRumbleSiphonSeason15", "siphonRumbleSolo", "siphonRumbleDuos", "floorIsLavaTriosSeason15",
      "bodyguardDuosSeason16", "bodyguardTriosSeason16", "bodyguardSquadsSeason16", "floorIsLavaSoloSeason16", "floorIsLavaDuosSeason16", "floorIsLavaTriosSeason16", "floorIsLavaSquadsSeason16", "floorIsLavaDisarmedSoloSeason16", "floorIsLavaDisarmedDuosSeason16", "floorIsLavaDisarmedTriosSeason16", "floorIsLavaDisarmedSquadsSeason16", "shockwaveSoloSeason16", "shockwaveDuosSeason16", "shockwaveTriosSeason16", "shockwaveSquadsSeason16", "creativeLtmAdvancedRVB", "creativeLtmColorSwitch", "creativeLtmPRO2", "creativeLtmPiratesOF", "creativeLtmSurvivalSimDesert", "creativeLtmZWPlacement",
      "bodyguardDuos", "bodyguardTrios", "bodyguardSquads", "heavyMetalSoloSeason15", "heavyMetalDuosSeason15", "heavyMetalSquadsSeason15", "classicLootSolo", "classicLootDuos", "classicLootSquads", "comebackSolo", "comebackDuos", "comebackTrios", "comebackSquads", "floorIsLavaDisarmedSolo", "floorIsLavaDisarmedDuos", "floorIsLavaDisarmedTrios", "floorIsLavaDisarmedSquads", "superKnockbackSolo", "superKnockbackDuos", "superKnockbackTrios", "superKnockbackSquads", "creativeLtm200LevelRun", "creativeLtmBIOSZWTrio", "creativeLtmCageFGG", "creativeLtmContainment", "creativeLtmFinestYTReal2v2", "creativeLtmFortniteJB", "creativeLtmGoGoated3v3", "creativeLtmJDuth100", "creativeLtmPararoyale", "creativeLtmSurvivalSim", "creativeLtmTycoon", "creativeLtmWallWars",
      "floorIsLavaSquadsSeason15", "floorIsLavaDuosSeason15", "floorIsLavaSoloSeason15", "knockoutShuffleTrios", "creativeLtm1V1BF", "creativeLtm2XZoneWars",
      "creativeLtmBoltBash", "creativeLtmClixBF", "creativeLtmLoadoutWarfare", "creativeLtmMystery", "creativeLtmOneShot", "creativeLtmPRO100",
      "creativeLtmSkydock", "creativeLtmTumble", "creativeLtmWaterpark", "creativeLtmZWBF", "creativeLtmZodiacGG", "creativeLtmZoneWarsP",
      "snowdownShuffleDuos", "snowdownShuffleSolo", "snowdownShuffleSquads", "shockwaveSolo", "shockwaveSquads", "airRoyaleSolo16", "airRoyaleDuos16", "airRoyaleSquads16", "pickaxeFrenzySolo", "pickaxeFrenzyDuos", "pickaxeFrenzySquads", "rallyRoyaleSoloSeason15", "rallyRoyaleDuosSeason15", "rallyRoyaleSquadsSeason15", "tiltedTaxisSolo12", "tiltedTaxisSquads12", "creativeSpyWithinGold", "creativeSpyWithinShopper", "creativeSpyWithinGilded", "creativeSpyWithinSanta", "creativeSpyWithinSteam", "creativeSpyWithinCrystal", "creativeSpyWithinMidas",
      "airRoyaleDuos", "foodFightDeepFried", "endgame", "endgame48", "endgame64", "unvaulting", "fiftyFiftySeason9", "triosSeason9", "solidGoldSeason9Squads", "oneShotSeason9Squads", "wicksBountySquads", "wicksBountyDuos", "wicksBountySolo", "sniperShootoutSeason9Duos", "unvaultedSeason9Squads", "closeEncountersSeason9Squads", "teamRumbleSeason9", "teamRumbleSeasonX", "arsenalSeasonX", "swordFightSeasonXSquads", "swordFightSeasonXDuos", "theCombine", "theEnd", "galileoLive", "astronomical", "theDevice", "galactusEvent",
      "creativeLtmCM", "creativeLtmGVP", "creativeLtmMIG8v8", "teamRumbleSeason16", "creativeBeachAssault", "creativeEchoPoint", "creativeKnockTown", "creativeVertigo", "creativePropHunt", "creativePuppyHugs40", "creativeDowntownDrop", "creativeJunkyardJuke", "creativeWorldRun16", "creativeSkyStationShowdown", "creativeWorldRun32", "creativeWorldRun8", "creativeZoneWarsColosseum", "creativeZoneWarsColosseumSolo", "creativeZoneWarsDesertSolo", "creativeZoneWarsDesert", "creativeZoneWarsDownhillRiver", "creativeZoneWarsDownhillRiverSolo", "creativeZoneWarsVortex", "creativeZoneWarsVortexSolo", "creativeZoneWarsRandom", "creativeZoneWarsRandomSolo", "creativeFreeForAll", "creativeTeamBattle16", "creativeTeamBattle", "creativeTeamBattleV2", "creative16Player2v14", "creative16Player8v8", "creative16PlayerCoop", "creative16PlayerFfa", "creative40PlayerFfa", "creative8SquadBattle", "creative8SquadBattle3", "creativeSolo1", "creativeSolo2", "creativeSolo3", "creativeSquad1", "creative4PlayerFfa1", "creative4PlayerFfa2", "creativeMap16", "creativeMap40", "creativeMap60", "creativeMap100", "creativeGunFright", "creativeRetribution", "creativeMansionOfPower", "creativeSearchAndDestroy", "creativeSearchAndDestroy2", "stormKing", "theCombineHalloween", "teamRumbleSeason11", "teamRumbleSeason12", "teamRumbleSeason13", "teamRumbleSeason14", "teamRumbleSeason15", "fogOfWarSummerSplash", "highExplosivesSummerSplash", "closeEncountersSummerSplashDuos", "closeEncountersSummerSplashSquads", "sniperShootoutSummerSplashSolo", "sniperShootoutSummerSplashDuos", "unvaultedSummerSplashDuos", "unvaultedSummerSplashSquads", "blitzSummerSplash", "operationDropzone", "operationKnockout", "operationKnockoutDuos", "operationPayload", "operationInfiltration",
      "swordFightSeason9Squads", "swordFightSeason9Solo", "swordFightSeason9Duos", "hordeRush", "teamSplashdown", "tagSquads", "tagSolo", "useWithCareDuos", "teamRumbleSiphon", "buildersParadiseSquads", "loadoutSwapSquads", "headshotsDuos", "heavyMetalSquads", "powerUpSolo", "strategicStructuresSquads", "teamRumbleLava", "leaveNoneBehindDuos", "rumbleSquads", "stormChasers", "tankBattleSquads", "finalShowdown", "highExplosivesSeason9Squads", "sneakySilencersSeason9Solo", "classicSeason9Squads", "catchSeason9Squads", "blitzSeason9Squads", "arenaSolo", "arenaDuos", "arenaTrios", "arenaSquads", "arenaDuosSeason16", "arenaTriosSeason16", "tutorial", "battleLab", "partyRoyale", "arsenalWinterfest1131", "groundGameWinterfest1131", "oneShotWinterfest1131", "highExplosivesWinterfest1131", "solidGoldWinterfest1131", "sniperShootoutWinterfest1131", "siphonWinterfest1131", "wicksBountyWinterfest1131", "solidGoldDuosWinterfest1131", "paybackSummerSplashDuos", "paybackSummerSplashSquads", "oneShotSummerSplashSolo", "oneShotSummerSplashDuos", "catchSummerSplashDuos", "catchSummerSplashSquads", "arsenalSummerSplash", "knockoutShuffleSquads", "knockoutShuffleDuos", "knockoutAirRaidSquads", "knockoutAirRaidDuos", "tankBattleSeason13Solo", "tankBattleSeason13Duos", "tankBattleSeason13Squads", "fishingFrenzySolo", "ragsToRichesSolo", "ragsToRichesDuos", "ragsToRichesSquads", "joyRideSolo", "joyRideDuos12", "joyRideDuos14", "joyRideTrios", "marvelKnockoutDuos", "marvelKnockoutTrios", "marvelKnockoutSquads", "marvelStandoff", "marvelStandoff12", "marvelTakeover12", "marvelTakeover", "teamRumbleOneShotSeason14", "teamRumbleSolidGoldSeason14", "teamRumbleUnvaultedSeason14", "teamRumbleSiphonSeason14", "rallyRoyaleSolo", "rallyRoyaleDuos", "rallyRoyaleSquads", "rallyRoyaleSolo24", "rallyRoyaleDuos24", "rallyRoyaleSquads24", "takeover12", "takeover8", "midasRevengeSolo", "midasRevengeDuos", "midasRevengeSquads", "midasRevengeSoloThinFog", "midasRevengeSoloThickFog", "midasRevengeDuosThinFog", "midasRevengeDuosThickFog", "midasRevengeSquadsThinFog", "midasRevengeSquadsThickFog", "battleLabFortnitemaresThinFog", "battleLabFortnitemares", "battleLabFortnitemaresThickFog", "scoreRoyaleSoloSeason14", "scoreRoyaleDuosSeason14", "scoreRoyaleSquadsSeason14"].sort());
    assert.equal(ov.playlists.find((p) => p.id === "fiftyFiftyV2").code, "Playlist_50v50");
    // #257: each LTM's playlist asset and teams, and the 3.5.1 lobby's name for the ones kept from 3.0 and 3.1.
    const pl = (id) => ov.playlists.find((p) => p.id === id);
    assert.equal(pl("sniperShootoutDuos").code, "Playlist_Snipers_Duos");
    assert.deepEqual([pl("sniperShootoutDuos").teamCount, pl("sniperShootoutDuos").teamSize], [100, 2]);
    assert.deepEqual([pl("highExplosivesSolo").teamSize, pl("solidGoldSolo").teamSize], [1, 1]);
    assert.deepEqual([pl("fiftyFiftyV2").teamCount, pl("fiftyFiftyV2").teamSize, pl("fiftyFiftyV2").squadSize], [2, 50, 4]);
    assert.equal(pl("solidGold").code, "AthenaEvent27 / Playlist_SolidGold_Squads");
    assert.equal(pl("solidGold").name, "Solid Gold / Solid Gold v2 (Squads)");
    assert.equal(pl("blitz").code, "AthenaEvent8 / Playlist_Blitz_Squad");
    assert.equal(pl("blitzDuo").name, "Blitz (Duo) / Blitz! (Duos)");
    assert.deepEqual([pl("blitzDuo").teamSize, pl("blitzSolo").teamSize], [2, 1]);
    assert.deepEqual([pl("fiveByTwenty").teamCount, pl("fiveByTwenty").teamSize], [5, 20]);
    assert.equal(ov.ltms.list.find((ltm) => ltm.id === "fiveByTwenty").name351, "Teams of 20");
    assert.ok(panelHtml.body.includes("l.name351 ? `${l.name} / ${l.name351}` : l.name"));
    const soloPl = ov.playlists.find((p) => p.id === "solo");
    assert.ok(soloPl);
    assert.equal(soloPl.playlistId, 2);
    assert.equal(soloPl.code, "Playlist_DefaultSolo");
    assert.equal(soloPl.enabled, true);

    const duoPl = ov.playlists.find((p) => p.id === "duo");
    assert.ok(duoPl);
    assert.equal(duoPl.playlistId, 10);
    assert.equal(duoPl.code, "Playlist_DefaultDuo");

    const squadPl = ov.playlists.find((p) => p.id === "squad");
    assert.ok(squadPl);
    assert.equal(squadPl.playlistId, 9);
    assert.equal(squadPl.code, "Playlist_DefaultSquad");

    const fiftyPl = ov.playlists.find((p) => p.id === "fiftyFifty");
    assert.ok(fiftyPl);
    assert.equal(fiftyPl.playlistId, 11);
    assert.equal(fiftyPl.code, "Playlist_50v50");

    // Timing defaults
    assert.equal(ov.timing.gatherSeconds, 10);
    assert.equal(ov.timing.warmupSeconds, 120);
    assert.equal(ov.timing.lateJoin, false);
    assert.equal(ov.timing.regionFallback, true);
    assert.equal(ov.timing.matchStartCountdown, true);
    assert.equal(ov.timing.matchStartBufferSeconds, 25);

    // Regional server limits default to 0 (unlimited)
    assert.ok(ov.serverLimits);
    for (const r of ["NA", "EU", "OCE", "BR", "ASIA"]) {
      assert.deepEqual(ov.serverLimits[r], { solo: 0, duo: 0, squad: 0, fiftyFifty: 0, shootingTest: 0, highExplosives: 0, sneakySilencers: 0, sniperShootout: 0,
        speedyStorm: 0, takeToTheSkies: 0, lotsaLoot: 0, blitz: 0, fiveByTwenty: 0, highJump: 0, useItOrLoseIt: 0, steadyStorm: 0, solidGold: 0, skySupply: 0, shotguns: 0, blitzSolo: 0, blitzDuo: 0 });
    }

    // Sessions array is returned
    assert.ok(Array.isArray(ov.sessions));

    // 3. User login to test player ticket route
    const { accountId, token } = await userLogin(backend.port, "MatchmakingTester");

    // Initially Solo (playlist 2) is enabled, ticket succeeds
    const soloTicketRes = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${accountId}?bucketId=858118782:0:NA:2`, token);
    assert.equal(soloTicketRes.status, 200);

    // 4. POST /admin/api/matchmaking/config: Toggle Solo OFF, configure server limit, update timing
    const updateRes = await admin(backend, "/matchmaking/config", {
      modes: { solo: false, duo: true, squad: true, fiftyFifty: true },
      serverLimits: {
        NA: { solo: 2, duo: 5, squad: 5, fiftyFifty: 1 }
      },
      timing: {
        gatherSeconds: 25,
        warmupSeconds: 60,
        lateJoin: true,
        regionFallback: false,
        matchStartCountdown: false,
        matchStartBufferSeconds: 30
      },
      rewards: {
        enabled: true,
        modes: {
          solo: { perKill: 50, perWin: 300, placements: [{ top: 10, vbucks: 200 }] }
        }
      }
    });

    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.success, true);
    assert.equal(updateRes.body.modes.solo, false);
    assert.equal(updateRes.body.serverLimits.NA.solo, 2);
    assert.equal(updateRes.body.timing.gatherSeconds, 25);
    assert.equal(updateRes.body.timing.warmupSeconds, 60);
    assert.equal(updateRes.body.timing.lateJoin, true);
    assert.equal(updateRes.body.timing.regionFallback, false);
    assert.equal(updateRes.body.timing.matchStartCountdown, false);
    assert.equal(updateRes.body.timing.matchStartBufferSeconds, 30);
    // Out of range (0 to 120) leaves it as it was.
    const badBuffer = await admin(backend, "/matchmaking/config", { timing: { matchStartBufferSeconds: 500 } });
    assert.equal(badBuffer.body.timing.matchStartBufferSeconds, 30);
    assert.equal(updateRes.body.rewards.enabled, true);

    // 5. Player ticket for disabled Solo mode is rejected with error 400
    const soloDisabledRes = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${accountId}?bucketId=858118782:0:NA:2`, token);
    assert.equal(soloDisabledRes.status, 400);
    assert.equal(soloDisabledRes.body.errorCode, "errors.com.epicgames.fortnite.matchmaking_disabled");

    // Duos (playlist 10) is still enabled and succeeds
    const duoEnabledRes = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${accountId}?bucketId=858118782:0:NA:10`, token);
    assert.equal(duoEnabledRes.status, 200);

    // 6. Calendar timeline reflects disabled Duos in client-matchmaking
    await admin(backend, "/matchmaking/config", {
      modes: { solo: true, duo: false, squad: true, fiftyFifty: false }
    });

    const timelineRes = await get(backend.port, "/fortnite/api/calendar/v1/timeline", token);
    assert.equal(timelineRes.status, 200);
    const mmChannel = timelineRes.body.channels["client-matchmaking"];
    assert.ok(mmChannel, "client-matchmaking channel should be present when duos/50v50 customized");
    const naState = mmChannel.states[0].state.region["NA"];
    assert.equal(naState.bDuosEnabled, false);
    assert.equal(naState.bFiftyFiftyEnabled, false);

    // 7. POST /admin/api/matchmaking/actions/reset-defaults restores all defaults
    const resetRes = await admin(backend, "/matchmaking/actions/reset-defaults", {});
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.success, true);
    assert.deepEqual(resetRes.body.modes, { solo: true, duo: true, squad: true, fiftyFifty: true, shootingTest: false, highExplosives: false, sneakySilencers: false, sniperShootout: false,
      speedyStorm: false, takeToTheSkies: false, lotsaLoot: false, blitz: false, fiveByTwenty: false, highJump: false, useItOrLoseIt: false, steadyStorm: false,
      solidGold: false, skySupply: false, shotguns: false, blitzSolo: false, blitzDuo: false, fiftyFiftyV2: false, highExplosivesSolo: false,
      highExplosivesSquads: false, sniperShootoutSolo: false, sniperShootoutDuos: false, sniperShootoutSquads: false, skySupplyDuos: false,
      skySupplySquads: false, solidGoldSolo: false, impactSolo: false, impactDuos: false, impactSquads: false, infinityGauntlet: false,
      soloShowdown: false, closeEncounters: false, closeEncountersSolo: false, closeEncountersDuos: false, solidGoldDuos: false, blitzV2: false, sniperShootoutV3: false, teamsOf20V2: false, playground: false, fiftyFiftyV3: false, sniperShootoutV3Solo: false, sniperShootoutV3Duos: false, finalFight: false, finalFightTeams12: false, fiftyFiftySeason5: true,
      playgroundV2: true, flyExplosives: false, flyExplosivesSolo: false, flyExplosivesDuos: false, steadyStormSolo: false, steadyStormDuos: false,
      steadyStormSquads: false, soaring50s: false, sniperShootoutV4: false, sniperShootoutV4Solo: false, sniperShootoutV4Duos: false,
      scoreRoyaleSolo: false, scoreRoyaleDuos: false, scoreRoyaleSquads: false, solidGoldSeason5: false, solidGoldSeason5Solo: false,
      solidGoldSeason5Duos: false, fiftyFiftySolidGold: false, getaway: true, getawayDuos: true, getawaySolo: false, closeEncountersSeason5: false,
      closeEncountersSeason5Solo: false, closeEncountersSeason5Duos: false, soaringSolos: true, soaringDuos: false, soaringSquads: false,
      fiftyFiftySeason6: true, discoDomination: false, discoDomination602: true, discoDomination32: false, highExplosivesSeason6Solo: false,
      highExplosivesSeason6Squads: false, steadyStormSeason6Solo: false, steadyStormSeason6Duos: false, steadyStormSeason6Squads: false,
      discoDomination40: false, discoDominationAlt: false, blitzSeason6Solo: false, blitzSeason6Duos: false, blitzSeason6Squads: false,
      gliderRedeploySolo: false, gliderRedeployDuos: false, gliderRedeploySquads: false,
      fortnitemares2018Solo: true, fortnitemares2018Duos: true, fortnitemares2018Squads: true, discoDomination40Alt: false, discoDomination32Alt: false, teamTerror: true,
      foodFight: true, foodFight12: false, wildWestSolo: true, wildWestDuos: true, wildWestSquads: true, discoDomination32Alt630: false,
      teamRumble: true, fiftyFiftySeason7: true, closeEncountersSeason7Squads: true, closeEncountersSeason7Solo: true, closeEncountersSeason7Duos: true,
      highExplosivesSeason7Solo: false, highExplosivesSeason7Squads: false, unvaultedSquads: false, unvaultedSolo: false, unvaultedDuos: false,
      siphonSolo: false, siphonDuos: false, siphonSquads: false, sniperShootoutSeason7Duos: false, sniperShootoutSeason7Solo: false,
      sniperShootoutSeason7Squads: false, soaringSeason7Solo: false, soaringSeason7Duos: false, soaringSeason7Squads: false,
      // 7.10's 14 Days of Fortnite modes, on by default.
      teamsOf33: true, unvaultedSquads710: true, siphonSolo710: true, teamTerror710: true, barebonesSquads: true, slideSolo: true, holidayDisco: true,
      sniperShootoutDuos710: true, solidGoldSquads710: true, scoreRoyaleDuos710: true, foodFight16: true, groundGameSquads: true, sneakySilencersSolo710: true,
      closeEncounters50s: true, wildWestSquads710: true, steadyStormSolo710: true, highExplosives50s: true, highExplosivesSquads710: true, oneShotSquads: true,
      // 7.20's One Shot, Ice Storm and Sniper Shootout, on by default.
      oneShotSquads720: true, iceStormSolo: true, iceStormDuos: true, iceStormSquads: true, sniperShootoutSolo720: true, sniperShootoutDuos720: true,
      sniperShootoutSquads720: true,
      // 7.30's Party at Pleasant Park, NFL Rumble and Wild West Duos, on by default.
      partyAtPleasantPark: true, nflRumble: true, wildWestDuos730: true,
      // 7.40's Love Shot (Duos), Sword Fight (Squads), Catch! and Driftin', on by default; their other playlists by their switches.
      loveShotDuos: true, loveShotSolo: false, loveShotSquads: false, swordFightSquads: true, swordFightSolo: false, swordFightDuos: false,
      catchSolo: true, catchDuos: true, catchSquads: true, driftin: true, driftin40: false, driftin20s: false, fiftyFiftySeason8: true, closeEncountersSeason8Squads: false, teamRumbleSeason8: false, flyExplosivesSeason8Squads: false, oneShotSeason8Squads: false, solidGoldSeason8Squads: false, classicSeason8Squads: false, slideSeason8Duos: false, getawaySeason8Squads: false, getawaySeason8Duos: false, floorIsLavaSquads: false, floorIsLavaDuos: false, floorIsLavaSolo: false, sniperShootoutSeason8Duos: false, sniperShootoutSeason8Squads: false, goingGreenSquads: false, airRoyaleDuos: false, foodFightDeepFried: false, endgame: false, endgame48: false, endgame64: false, unvaulting: true, arenaSolo: true, arenaDuos: true, arenaTrios: true, arenaSquads: true, arenaDuosSeason16: true, arenaTriosSeason16: true, fiftyFiftySeason9: true, triosSeason9: false, fogOfWarSummerSplash: false, highExplosivesSummerSplash: false, closeEncountersSummerSplashDuos: false, closeEncountersSummerSplashSquads: false, sniperShootoutSummerSplashSolo: false, sniperShootoutSummerSplashDuos: false, unvaultedSummerSplashDuos: false, unvaultedSummerSplashSquads: false, blitzSummerSplash: false, paybackSummerSplashDuos: false, paybackSummerSplashSquads: false, oneShotSummerSplashSolo: false, oneShotSummerSplashDuos: false, catchSummerSplashDuos: false, catchSummerSplashSquads: false, arsenalSummerSplash: false, knockoutShuffleSquads: false, knockoutShuffleDuos: false, knockoutAirRaidSquads: false, knockoutAirRaidDuos: false, tankBattleSeason13Solo: false, tankBattleSeason13Duos: false, tankBattleSeason13Squads: false, fishingFrenzySolo: false, ragsToRichesSolo: false, ragsToRichesDuos: false, ragsToRichesSquads: false, joyRideSolo: false, joyRideDuos12: false, joyRideDuos14: false, joyRideTrios: false, marvelKnockoutDuos: true, marvelKnockoutTrios: true, marvelKnockoutSquads: false, marvelStandoff: false, marvelStandoff12: false, marvelTakeover12: false, marvelTakeover: false, teamRumbleOneShotSeason14: false, teamRumbleSolidGoldSeason14: false, teamRumbleUnvaultedSeason14: false, teamRumbleSiphonSeason14: false, rallyRoyaleSolo: true, rallyRoyaleDuos: true, rallyRoyaleSquads: false, rallyRoyaleSolo24: false, rallyRoyaleDuos24: false, rallyRoyaleSquads24: false, takeover12: false, takeover8: false, midasRevengeSolo: true, midasRevengeDuos: true, midasRevengeSquads: true, midasRevengeSoloThinFog: false, midasRevengeSoloThickFog: false, midasRevengeDuosThinFog: false, midasRevengeDuosThickFog: false, midasRevengeSquadsThinFog: false, midasRevengeSquadsThickFog: false, battleLabFortnitemaresThinFog: false, battleLabFortnitemares: false, battleLabFortnitemaresThickFog: false, scoreRoyaleSoloSeason14: false, scoreRoyaleDuosSeason14: false, scoreRoyaleSquadsSeason14: false, tutorial: false, battleLab: false, arsenalWinterfest1131: false, groundGameWinterfest1131: false, oneShotWinterfest1131: false, highExplosivesWinterfest1131: false, solidGoldWinterfest1131: false, sniperShootoutWinterfest1131: false, siphonWinterfest1131: false, wicksBountyWinterfest1131: false, solidGoldDuosWinterfest1131: false, operationDropzone: true, operationKnockout: true, operationKnockoutDuos: true, operationPayload: true, partyRoyale: true, operationInfiltration: true, solidGoldSeason9Squads: false, oneShotSeason9Squads: false, wicksBountySquads: false, wicksBountyDuos: false, wicksBountySolo: false, sniperShootoutSeason9Duos: false, unvaultedSeason9Squads: false, closeEncountersSeason9Squads: false, teamRumbleSeason9: false, teamRumbleSeasonX: true, teamRumbleSeason11: true, teamRumbleSeason12: true, teamRumbleSeason13: true, teamRumbleSeason14: true, teamRumbleSeason15: true, stormKing: true, theCombineHalloween: true, arsenalSeasonX: false, swordFightSeasonXSquads: false, swordFightSeasonXDuos: false, swordFightSeason9Squads: false, swordFightSeason9Solo: false, swordFightSeason9Duos: false, hordeRush: true, teamSplashdown: true, tagSquads: true, tagSolo: true, useWithCareDuos: true, teamRumbleSiphon: true, buildersParadiseSquads: true, loadoutSwapSquads: true, headshotsDuos: true, heavyMetalSquads: true, powerUpSolo: true, strategicStructuresSquads: true, teamRumbleLava: true, leaveNoneBehindDuos: true, rumbleSquads: true, stormChasers: true, tankBattleSquads: true, finalShowdown: false, highExplosivesSeason9Squads: false, sneakySilencersSeason9Solo: false, classicSeason9Squads: false, catchSeason9Squads: false, blitzSeason9Squads: false, theCombine: false, theEnd: true, galileoLive: true, astronomical: true, theDevice: true, galactusEvent: true,
      // 15.30's Mando's Bounty and NFL Rumble, and its other modes by their switches.
      mandosBountySolo: true, mandosBountyDuos: true, mandosBountyTrios: true, mandosBountySquads: true, nflRumble2021: true, teamRumbleOneShotSeason15: false, teamRumbleSolidGoldSeason15: false, teamRumbleUnvaultedSeason15: false, teamRumbleSiphonSeason15: false, siphonRumbleSolo: false, siphonRumbleDuos: false, floorIsLavaTriosSeason15: false,
      // 16.40's modes, all the host's.
      impossibleEscapePvE: false, impossibleEscapePvP: false, floorRestoresSolo1640: false, floorRestoresDuos1640: false, floorRestoresSquads1640: false, heavyMetalSolo1640: false,
      heavyMetalDuos1640: false, heavyMetalSquads1640: false, ragsToRichesSolo1640: false, ragsToRichesDuos1640: false, ragsToRichesSquads1640: false, throwdownSolo1640: false,
      throwdownDuos1640: false, throwdownTrios1640: false, throwdownSquads1640: false, pickaxeFrenzySolo1640: false, pickaxeFrenzyDuos1640: false, pickaxeFrenzyTrios1640: false,
      pickaxeFrenzySquads1640: false, midasRevengeSolo1640: false, midasRevengeDuos1640: false, midasRevengeSquads1640: false, creativeLtm222DeathRun: false,
      creativeLtmNewRVB2: false, creativeLtmOutbreak: false, creativeLtmPrimalRumble: false, creativeLtmProRVB: false, creativeLtmSpyTycoon: false,
      creativeLtmSurviveTheCity: false,
      // 16.30's The Floor Restores, on by default, and its other modes by their switches.
      floorRestoresSolo: true, floorRestoresDuos: true, floorRestoresSquads: true,
      groundGameSoloSeason16: false, groundGameDuosSeason16: false, groundGameTriosSeason16: false, groundGameSquadsSeason16: false, oneShotSoloSeason16: false, oneShotDuosSeason16: false,
      oneShotSquadsSeason16: false, fogOfWarSquadsSeason16: false, arsenalSquadsSeason16: false, mandosBountySoloSeason16: false, mandosBountyDuosSeason16: false, mandosBountyTriosSeason16: false,
      mandosBountySquadsSeason16: false, bodyguardDuos1630: false, bodyguardTrios1630: false, bodyguardSquads1630: false, floorIsLavaSolo1630: false, floorIsLavaDuos1630: false,
      floorIsLavaTrios1630: false, floorIsLavaSquads1630: false, floorIsLavaDisarmedSolo1630: false, floorIsLavaDisarmedDuos1630: false, floorIsLavaDisarmedTrios1630: false, floorIsLavaDisarmedSquads1630: false,
      shockwaveSolo1630: false, shockwaveDuos1630: false, shockwaveTrios1630: false, shockwaveSquads1630: false, creativeLtmFreakyFlights: false, creativeLtmGoCrazyArena: false,
      creativeLtmProFFAArena: false, creativeLtmShadowVsGhost: false,
      // 16.20's Team Up! Aloy & Lara, on by default, and its Comeback, Arsenal and Creative LTMs by their switches.
      teamUpAloyLara: true, comebackSoloSeason16: false, comebackDuosSeason16: false, comebackTriosSeason16: false, comebackSquadsSeason16: false, arsenalSeason16: false,
      creativeLtmLavaCTF: false, creativeLtmLockdownHorde: false, creativeLtmNE30ZW: false, creativeLtmOVB100GG: false, creativeLtmPropHuntInfinite: false, creativeLtmRVBRumble: false,
      creativeLtmRVBXS: false, creativeLtmTheHoleFFA: false,
      // 16.10's Bodyguard, The Floor Is Lava, Shockwave and Creative LTMs by their switches.
      bodyguardDuosSeason16: false, bodyguardTriosSeason16: false, bodyguardSquadsSeason16: false, floorIsLavaSoloSeason16: false,
      floorIsLavaDuosSeason16: false, floorIsLavaTriosSeason16: false, floorIsLavaSquadsSeason16: false, floorIsLavaDisarmedSoloSeason16: false,
      floorIsLavaDisarmedDuosSeason16: false, floorIsLavaDisarmedTriosSeason16: false, floorIsLavaDisarmedSquadsSeason16: false, shockwaveSoloSeason16: false,
      shockwaveDuosSeason16: false, shockwaveTriosSeason16: false, shockwaveSquadsSeason16: false, creativeLtmAdvancedRVB: false,
      creativeLtmColorSwitch: false, creativeLtmPRO2: false, creativeLtmPiratesOF: false, creativeLtmSurvivalSimDesert: false,
      creativeLtmZWPlacement: false,
      // 16.00's Team Rumble, and its Creative LTMs by their switches.
      teamRumbleSeason16: true, creativeLtmCM: false, creativeLtmGVP: false, creativeLtmMIG8v8: false,
      // 15.50's Bodyguard, and its other modes by their switches.
      bodyguardDuos: true, bodyguardTrios: true, bodyguardSquads: true, heavyMetalSoloSeason15: false, heavyMetalDuosSeason15: false, heavyMetalSquadsSeason15: false, classicLootSolo: false, classicLootDuos: false, classicLootSquads: false, comebackSolo: false, comebackDuos: false, comebackTrios: false, comebackSquads: false, floorIsLavaDisarmedSolo: false, floorIsLavaDisarmedDuos: false, floorIsLavaDisarmedTrios: false, floorIsLavaDisarmedSquads: false, superKnockbackSolo: false, superKnockbackDuos: false, superKnockbackTrios: false, superKnockbackSquads: false, creativeLtm200LevelRun: false, creativeLtmBIOSZWTrio: false, creativeLtmCageFGG: false, creativeLtmContainment: false, creativeLtmFinestYTReal2v2: false, creativeLtmFortniteJB: false, creativeLtmGoGoated3v3: false, creativeLtmJDuth100: false, creativeLtmPararoyale: false, creativeLtmSurvivalSim: false, creativeLtmTycoon: false, creativeLtmWallWars: false,
      // 15.20's The Floor Is Lava, Knockout: Shuffle's Trios and Creative LTMs, by their switches.
      floorIsLavaSquadsSeason15: false, floorIsLavaDuosSeason15: false, floorIsLavaSoloSeason15: false, knockoutShuffleTrios: false, creativeLtm1V1BF: false, creativeLtm2XZoneWars: false,
      creativeLtmBoltBash: false, creativeLtmClixBF: false, creativeLtmLoadoutWarfare: false, creativeLtmMystery: false, creativeLtmOneShot: false, creativeLtmPRO100: false,
      creativeLtmSkydock: false, creativeLtmTumble: false, creativeLtmWaterpark: false, creativeLtmZWBF: false, creativeLtmZodiacGG: false, creativeLtmZoneWarsP: false,
      snowdownShuffleDuos: true, snowdownShuffleSolo: false, snowdownShuffleSquads: false, shockwaveSolo: false, shockwaveSquads: false, airRoyaleSolo16: false, airRoyaleDuos16: false, airRoyaleSquads16: false, pickaxeFrenzySolo: false, pickaxeFrenzyDuos: false, pickaxeFrenzySquads: false, rallyRoyaleSoloSeason15: false, rallyRoyaleDuosSeason15: false, rallyRoyaleSquadsSeason15: false, tiltedTaxisSolo12: false, tiltedTaxisSquads12: false, creativeSpyWithinGold: false, creativeSpyWithinShopper: false, creativeSpyWithinGilded: false, creativeSpyWithinSanta: false, creativeSpyWithinSteam: false, creativeSpyWithinCrystal: false, creativeSpyWithinMidas: false,
      creativeGunFright: false, creativeRetribution: false, creativeMansionOfPower: false, creativeBeachAssault: false, creativeEchoPoint: false, creativeKnockTown: false, creativeVertigo: false, creativePropHunt: false, creativePuppyHugs40: false, creativeDowntownDrop: false, creativeJunkyardJuke: false, creativeWorldRun16: false, creativeSkyStationShowdown: false, creativeWorldRun32: false, creativeWorldRun8: false, creativeZoneWarsColosseum: false, creativeZoneWarsColosseumSolo: false, creativeZoneWarsDesertSolo: false, creativeZoneWarsDesert: false, creativeZoneWarsDownhillRiver: false, creativeZoneWarsDownhillRiverSolo: false, creativeZoneWarsVortex: false, creativeZoneWarsVortexSolo: false, creativeZoneWarsRandom: false, creativeZoneWarsRandomSolo: false, creativeFreeForAll: false, creativeTeamBattle16: false, creativeTeamBattle: false, creativeTeamBattleV2: false, creative16Player2v14: false, creative16Player8v8: false, creative16PlayerCoop: false, creative16PlayerFfa: false, creative40PlayerFfa: false, creative8SquadBattle: false, creative8SquadBattle3: false, creativeSolo1: false, creativeSolo2: false, creativeSolo3: false, creativeSquad1: false, creative4PlayerFfa1: false, creative4PlayerFfa2: false, creativeMap16: false, creativeMap40: false, creativeMap60: false, creativeMap100: false, creativeSearchAndDestroy: false, creativeSearchAndDestroy2: false });
    assert.equal(resetRes.body.timing.gatherSeconds, 10);
    assert.equal(resetRes.body.timing.warmupSeconds, 120);
    assert.equal(resetRes.body.timing.lateJoin, false);
    assert.equal(resetRes.body.timing.regionFallback, true);
    assert.equal(resetRes.body.timing.matchStartCountdown, true);
    assert.equal(resetRes.body.timing.matchStartBufferSeconds, 25);
    assert.equal(resetRes.body.serverLimits.NA.solo, 0);

    // Re-verify Solo ticket succeeds after reset
    const soloRestoredRes = await get(backend.port, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${accountId}?bucketId=858118782:0:NA:2`, token);
    assert.equal(soloRestoredRes.status, 200);
  } finally {
    backend.close();
  }
});

test("the player bots settings: defaults, sanitizing, the config round-trip and reset (CoreV2 #233)", async () => {
  const backend = await startBackend();
  try {
    const defaults = { forcePlayerAIs: false, count: 0, level: 5, startingHealth: 100, startingShield: 0, eliminationsCountForQuests: true, botFightChance: 30, fillPlayerTeams: false, skill: "auto", mmr: 1600 };
    // The game modes they play in (#352) are their own test (bot-modes.test.js): every one on here.
    const plain = ({ modes, modeCounts, fillLobby, noCustomMatchBots, ...rest }) => {
      assert.equal(noCustomMatchBots, true, "no bots in custom matches by default (#352)");
      assert.deepEqual(modeCounts, {}, "no mode has a count of its own");
      assert.deepEqual(fillLobby, {}, "no mode fills its lobby");
      assert.ok(modes && Object.values(modes).every((on) => on === true), "every mode keeps its bots");
      return rest;
    };
    assert.deepEqual(plain((await admin(backend, "/matchmaking/overview")).body.bots), defaults);

    let res = await admin(backend, "/matchmaking/config", { bots: { forcePlayerAIs: true, count: 40, level: 8, startingHealth: 50, startingShield: 25, eliminationsCountForQuests: false, botFightChance: 45, fillPlayerTeams: true, skill: "veryHard", mmr: 1950 } });
    assert.equal(res.status, 200);
    assert.deepEqual(plain(res.body.bots), { forcePlayerAIs: true, count: 40, level: 8, startingHealth: 50, startingShield: 25, eliminationsCountForQuests: false, botFightChance: 45, fillPlayerTeams: true, skill: "veryHard", mmr: 1950 });
    assert.deepEqual((await admin(backend, "/matchmaking/overview")).body.bots, res.body.bots);

    // Invalid fields keep their value; a partial update merges.
    res = await admin(backend, "/matchmaking/config", { bots: { count: 101, level: 0, startingHealth: 0, startingShield: -1, forcePlayerAIs: "yes", eliminationsCountForQuests: 1, botFightChance: 101, fillPlayerTeams: "yes", skill: "easy", mmr: 2201 } });
    assert.deepEqual(plain(res.body.bots), { forcePlayerAIs: true, count: 40, level: 8, startingHealth: 50, startingShield: 25, eliminationsCountForQuests: false, botFightChance: 45, fillPlayerTeams: true, skill: "veryHard", mmr: 1950 });
    res = await admin(backend, "/matchmaking/config", { bots: { count: 12, level: 1.5 } });
    assert.deepEqual(plain(res.body.bots), { forcePlayerAIs: true, count: 12, level: 8, startingHealth: 50, startingShield: 25, eliminationsCountForQuests: false, botFightChance: 45, fillPlayerTeams: true, skill: "veryHard", mmr: 1950 });
    // The bounds are inclusive.
    res = await admin(backend, "/matchmaking/config", { bots: { count: 100, level: 10, startingHealth: 1, startingShield: 100, botFightChance: 100 } });
    assert.deepEqual([res.body.bots.count, res.body.bots.level, res.body.bots.startingHealth, res.body.bots.startingShield, res.body.bots.botFightChance], [100, 10, 1, 100, 100]);
    res = await admin(backend, "/matchmaking/config", { bots: { botFightChance: 0 } });
    assert.equal(res.body.bots.botFightChance, 0);
    // Fill players' teams is its own switch: off, Force player AIs stays on.
    res = await admin(backend, "/matchmaking/config", { bots: { fillPlayerTeams: false } });
    assert.deepEqual([res.body.bots.fillPlayerTeams, res.body.bots.forcePlayerAIs], [false, true]);

    res = await admin(backend, "/matchmaking/actions/reset-defaults", {});
    assert.deepEqual(plain(res.body.bots), defaults);
  } finally {
    backend.close();
  }
});

test("every LTM the matchmaking tab lists has a name and readable windows, and its switch toggles (8.40's Air Royale, 8.50's Endgame)", async () => {
  const backend = await startBackend();

  try {
    const { body: ov } = await admin(backend, "/matchmaking/overview");
    for (const ltm of ov.ltms.list) {
      const where = `${ltm.id}`;
      assert.ok(ltm.name, `${where} has a name`);
      // A switch the settings do not keep (settings/store.js playlistAssetLtms) is dropped on save: it cannot be turned on.
      assert.ok(Object.hasOwn(ov.modes, ltm.id), `${where} has a stored switch`);
      // The panel prints each window's builds as "on <builds>"; a build Core has no version name for read "undefined".
      for (const window of ltm.windows) assert.doesNotMatch(window.builds, /undefined/, `${where}'s window builds`);
      // No build range is listed (owner, 2026-12-11): every LTM can be turned on on every build.
      assert.equal(ltm.builds, undefined, `${where} lists no builds`);
    }
    const airRoyale = ov.ltms.list.find((ltm) => ltm.id === "airRoyaleDuos");
    assert.equal(airRoyale.windows[0].builds, "8.40 to 8.51");
    assert.equal(airRoyale.windows[0].start, "2019-04-17");
    const endgame = ov.ltms.list.find((ltm) => ltm.id === "endgame");
    assert.deepEqual([endgame.windows[0].builds, endgame.windows[0].start], ["8.50 to 8.51", "2019-04-25"]);
    for (const id of ["airRoyaleDuos", "foodFightDeepFried", "endgame"]) {
      const listed = ov.playlists.find((p) => p.id === id);
      assert.ok(listed.name && listed.code, `${id} is in the playlists with a name`);
      assert.equal(listed.enabled, false);
      const on = await admin(backend, "/matchmaking/config", { modes: { [id]: true } });
      assert.equal(on.status, 200);
      assert.equal(on.body.modes[id], true);
      assert.equal((await admin(backend, "/matchmaking/overview")).body.playlists.find((p) => p.id === id).enabled, true);
      const off = await admin(backend, "/matchmaking/config", { modes: { [id]: false } });
      assert.equal(off.body.modes[id], false);
    }
  } finally {
    backend.close();
  }
});
