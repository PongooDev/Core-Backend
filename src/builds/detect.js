// Cert (CL-3532353, "1.1") is the build Core-Backend's game data comes from and the default for every other build
// (src/gamedata/read.js); 1.2 (CL-3541083) has its own differences in gamedata/3541083.
export const certBuild = "3532353";

// The Fortnite version players call each build Core knows (as Core-Launcher's KnownBuilds), for what the client shows.
export const buildVersions = { 3532353: "1.1", 3541083: "1.2", 3700114: "1.7.2", 3724489: "1.8", 3729133: "1.8.1", 3741772: "1.8.2", 3757339: "1.9", 3775276: "1.9.1", 3790078: "1.10", 3807424: "1.11", 3825894: "2.1", 3841827: "2.2", 3847564: "2.3", 3858292: "2.4", 3870737: "2.4.2", 3889387: "2.5", 3901517: "3.0", 3915963: "3.1", 3917250: "3.1.1", 3935073: "3.2", 3942182: "3.3", 4000805: "3.5.1", 4008490: "3.5.2", 4019403: "3.6", 4039451: "4.0", 4053532: "4.1", 4072250: "4.2", 4117433: "4.4.0", 4127312: "4.4.1", 4132537: "4.4.2", 4159770: "4.5.0", 4166199: "4.5", 4204761: "5.0.0", 4214610: "5.0", 4225813: "5.10.0", 4240749: "5.10", 4288479: "5.21", 4305896: "5.30", 4352937: "5.40", 4363240: "5.41", 4395664: "6.00.0", 4402180: "6.00", 4417689: "6.01.0", 4424678: "6.01", 4442095: "6.02.0", 4461277: "6.02", 4464155: "6.10.0", 4476098: "6.10.1", 4480234: "6.10", 4497486: "6.20", 4526925: "6.21", 4543176: "6.22", 4573096: "6.30", 4573279: "6.31", 4629139: "7.00", 4667333: "7.10", 4727874: "7.20", 4834550: "7.30", 5046157: "7.40", 5203069: "8.00", 5625478: "8.20", 5793395: "8.30", 6005771: "8.40", 6058028: "8.50", 6165369: "8.51", 6337466: "9.00", 6428087: "9.01", 6573057: "9.10", 6639283: "9.10", 6822798: "9.20", 6922310: "9.21", 7095426: "9.30", 7315705: "9.40", 7609292: "9.41", 7658179: "10.00", 7704164: "10.00", 7955722: "10.10", 8456527: "10.20", 8569414: "10.30", 8723043: "10.31", 9380822: "10.40", 9562734: "11.00", 9603448: "11.00", 9728272: "11.01", 9901083: "11.10", 10082788: "11.11", 10297577: "11.20", 10481509: "11.21", 10708866: "11.30", 10800459: "11.31", 11039906: "11.40", 11265652: "11.50", 11556442: "12.00", 11883027: "12.10", 12353830: "12.21", 12493283: "12.30", 12624643: "12.30", 12837456: "12.40", 12905909: "12.41", 13137020: "12.50", 13315662: "12.60", 13498980: "12.61", 13649278: "13.00", 13777676: "13.20", 13884634: "13.30", 14113327: "13.40", 14211474: "14.00", 14312695: "14.10", 14354056: "14.20", 14456520: "14.30", 14550713: "14.40", 14643651: "14.50", 14786821: "14.60", 14835335: "15.00", 14937640: "15.10", 15014719: "15.10", 15070882: "15.20", 15083856: "15.21", 15341163: "15.30", 15526472: "15.50", 15685441: "16.00", 15913292: "16.10", 15987165: "16.20", 16163563: "16.30", 16218553: "16.40" };

// A console's build of a version: a build of its own, with its own changelist and name ("4.1 PS4"), that is answered in
// everything as PC's build of the version (servedAs). The next one Core-PS4 supports is one more line here. Not in
// buildVersions: what is worked out from that list (the newest build, an event's dates) goes by PC's numbers.
export const consoleBuilds = {
  4052178: { platform: "PS4", servedAs: "4053532" } // 4.1
};

// The changelist whose data a build is answered with: PC's for a console's, any other's own.
export const servedBuild = (changelist) => consoleBuilds[changelist]?.servedAs ?? changelist;

export const versionOf = (changelist) => (consoleBuilds[changelist]
  ? `${buildVersions[servedBuild(changelist)]} ${consoleBuilds[changelist].platform}` : buildVersions[changelist] ?? null);

// The day Epic released a build (UTC, ms): the Update's day the version's comments below give, for the builds Core has
// recorded it for (Season 6's), null for the rest. A dated offer (store/currency.js) is on sale at once on a build released
// on or after its start day, whatever day its season's replay stands at, as such a build was never played before it.
export const buildReleases = {
  4395664: Date.UTC(2018, 8, 27), 4402180: Date.UTC(2018, 8, 27), 4417689: Date.UTC(2018, 9, 3), 4424678: Date.UTC(2018, 9, 3),
  4442095: Date.UTC(2018, 9, 10), 4461277: Date.UTC(2018, 9, 10), 4464155: Date.UTC(2018, 9, 16), 4476098: Date.UTC(2018, 9, 16),
  4480234: Date.UTC(2018, 9, 16), 4497486: Date.UTC(2018, 9, 24), 4526925: Date.UTC(2018, 10, 1), 4543176: Date.UTC(2018, 10, 6),
  4573096: Date.UTC(2018, 10, 14), 4573279: Date.UTC(2018, 10, 27), 4629139: Date.UTC(2018, 11, 6), 4667333: Date.UTC(2018, 11, 18),
  4727874: Date.UTC(2019, 0, 15), 4834550: Date.UTC(2019, 0, 29), 5046157: Date.UTC(2019, 1, 14), 5203069: Date.UTC(2019, 1, 28),
  5625478: Date.UTC(2019, 2, 27), 5793395: Date.UTC(2019, 3, 10), 6005771: Date.UTC(2019, 3, 17), 6058028: Date.UTC(2019, 3, 25),
  6165369: Date.UTC(2019, 4, 1), 6337466: Date.UTC(2019, 4, 9), 6428087: Date.UTC(2019, 4, 15),
  6573057: Date.UTC(2019, 4, 22), 6639283: Date.UTC(2019, 4, 29), 6822798: Date.UTC(2019, 5, 6), 6922310: Date.UTC(2019, 5, 12), 7095426: Date.UTC(2019, 5, 18),
  7315705: Date.UTC(2019, 6, 17), 7609292: Date.UTC(2019, 6, 23), 7658179: Date.UTC(2019, 7, 1), 7704164: Date.UTC(2019, 7, 6),
  7955722: Date.UTC(2019, 7, 20), 8456527: Date.UTC(2019, 8, 3), 8569414: Date.UTC(2019, 8, 11),
  8723043: Date.UTC(2019, 8, 18), 9380822: Date.UTC(2019, 8, 25), 9562734: Date.UTC(2019, 9, 15), 9603448: Date.UTC(2019, 9, 15), 9728272: Date.UTC(2019, 9, 22), 9901083: Date.UTC(2019, 9, 29),
  10082788: Date.UTC(2019, 10, 13), 10297577: Date.UTC(2019, 10, 20), 10481509: Date.UTC(2019, 11, 4), 10708866: Date.UTC(2019, 11, 10), 10800459: Date.UTC(2019, 11, 18),
  11039906: Date.UTC(2020, 0, 14), 11265652: Date.UTC(2020, 1, 5), 11556442: Date.UTC(2020, 1, 20), 11883027: Date.UTC(2020, 2, 3), 12353830: Date.UTC(2020, 2, 24), 12493283: Date.UTC(2020, 2, 31), 12624643: Date.UTC(2020, 2, 31),
  12837456: Date.UTC(2020, 3, 15), 12905909: Date.UTC(2020, 3, 21), 13137020: Date.UTC(2020, 3, 29), 13315662: Date.UTC(2020, 4, 20), 13498980: Date.UTC(2020, 4, 26),
  13649278: Date.UTC(2020, 5, 17), 13777676: Date.UTC(2020, 5, 30), 13884634: Date.UTC(2020, 6, 21), 14113327: Date.UTC(2020, 7, 5),
  14211474: Date.UTC(2020, 7, 27), 14312695: Date.UTC(2020, 8, 10), 14354056: Date.UTC(2020, 8, 23), 14456520: Date.UTC(2020, 9, 13), 14550713: Date.UTC(2020, 9, 21), 14643651: Date.UTC(2020, 10, 3), 14786821: Date.UTC(2020, 10, 18),
  14835335: Date.UTC(2020, 11, 2), 14937640: Date.UTC(2020, 11, 15), 15014719: Date.UTC(2020, 11, 15), 15070882: Date.UTC(2021, 0, 13), 15083856: Date.UTC(2021, 0, 20), 15341163: Date.UTC(2021, 1, 2), 15526472: Date.UTC(2021, 2, 2), 15685441: Date.UTC(2021, 2, 16), 15913292: Date.UTC(2021, 2, 30), 15987165: Date.UTC(2021, 3, 13), 16163563: Date.UTC(2021, 3, 27), 16218553: Date.UTC(2021, 4, 11)
};
export const releasedOn = (changelist) => buildReleases[changelist] ?? null;
// Whether a moment had come on the build's release day (to the end of it in the United States, where Epic's evening changes of
// 7 PM ET, 00:00 UTC, fall on the day before): what began then was never missing on the build.
export const outWithBuild = (changelist, moment) => releasedOn(changelist) !== null && releasedOn(changelist) + 24 * 60 * 60 * 1000 >= Date.parse(moment);

// The builds with Battle Royale's athena profile and locker: 1.8 (CL-3724489) and later, oldest first.
export const battleRoyaleBuilds = Object.keys(buildVersions).filter((changelist) => Number(changelist) >= 3724489)
  .sort((a, b) => Number(a) - Number(b));

// Battle Royale's seasons by the versions Epic shipped in them (Core-Backend #156): Season 1 was 1.8 to 1.10 here (its
// athena profile's first build to its last), Season 2 1.11 (14 December 2017) to 2.5 (13 February 2018; 3.0 began Season
// 3 on 22 February). This names a season's whole range, not the builds Core plays: of Season 2, Core knows 1.11, 2.1, 2.2,
// 2.3, 2.4, 2.4.2 and 2.5 (buildVersions), Season 2's last. 2.5's data has an AthenaSeason3 ahead of its season, a copy
// of AthenaSeason2's tables, which the extractor passes over (tools/extractor), so its season is AthenaSeason2's.
// Season 3 was 3.0 (22 February 2018) to 3.6 (Season 4 began with 4.0 on 1 May): of it, Core knows 3.0, whose
// AthenaSeason3 has its own curves (Athena_Season3_XP and _BP), so it is the season's, and 3.1 (28 February 2018), whose
// AthenaSeason3 is 3.0's (the same levels and Battle Pass; its weekly challenges gain a tenth week), to 3.5.1 (CL-4000805,
// ++Fortnite+Release-3.5, 11 April 2018), whose AthenaSeason3 is still 3.0's, and 3.5.2 (CL-4008490, the content update of
// 19 April 2018), whose paks give the extractor 3.5.1's data byte for byte, so it plays on gamedata/4000805, and 3.6 (CL-4019403,
// ++Fortnite+Release-3.6, 24 April 2018, the season's last update), whose AthenaSeason3 is still 3.0's and whose own data
// is gamedata/4019403. Core knows no 3.4 (no 3.4 build is at hand):
// a 3.4 client would play on 3.3's data, the closest earlier build that has its own (src/gamedata/read.js).
// Season 4 began with 4.0 (CL-4039451, ++Fortnite+Release-4.0, 1 May 2018): its AthenaSeason4 has its own curves and
// Battle Pass (100 tiers, the BRSeason4 storefront), and its data is gamedata/4039451. 4.1 (CL-4053532,
// ++Fortnite+Release-4.1, 8 May 2018) keeps 4.0's AthenaSeason4, and its data is gamedata/4053532. 4.2 (CL-4072250,
// ++Fortnite+Release-4.2, 16 May 2018) keeps it too, and its data is gamedata/4072250. Core knows no 4.3 (no 4.3 build is
// at hand, as 3.4). 4.4.0 (CL-4117433, ++Fortnite+Release-4.4, Update v4.40, 12 June 2018), 4.4.1 (CL-4127312,
// ++Fortnite+Release-4.4, Update v4.4.1, 14 June 2018) and 4.4.2 (CL-4132537, ++Fortnite+Release-4.4.x, Content Update
// v4.40, 19 June 2018) keep it too; 4.4.2's data is gamedata/4132537, and 4.4.0 and 4.4.1, whose paks Core has no copy of,
// play on it (src/gamedata/read.js laterData). 4.5 (++Fortnite+Release-4.5, Update v4.50, 27 June 2018) is two builds,
// CL-4159770 (its paks say 4.5.0, so it is "4.5.0" here) and CL-4166199 ("4.5"); both keep AthenaSeason4. 4.5's data is
// gamedata/4166199 (a Battle Royale only archive), and CL-4159770, whose paks Core has no copy of, plays on it.
// Season 5 began with 5.0 (++Fortnite+Release-5.0, UE 4.21, Update v5.00, 12 July 2018), two builds both called v5.00:
// CL-4204761, the launch build, whose paks Core has no copy of ("5.0.0" here, as 4.5's earlier build is "4.5.0"), and
// CL-4214610 ("5.0", the exe's own build string, ++Fortnite+Release-5.0-CL-4214610; its paks are dated 17 July, Content
// Update v5.00's day, and Core-ServerAssets calls its pak 5.0.1). Its AthenaSeason5 has its own curves and Battle Pass
// (100 tiers, the BRSeason5 storefront); its data is gamedata/4214610 (a Battle Royale only archive), and CL-4204761
// plays on it (src/gamedata/read.js laterData). 5.10 (++Fortnite+Release-5.10, UE 4.21, Update v5.10, 24 July 2018, the
// Birthday update) is two builds, both v5.10: CL-4225813, the update's own, whose paks Core has no copy of ("5.10.0" here,
// as 5.0's earlier build is "5.0.0"), and CL-4240749 ("5.10", the exe's own build string, ++Fortnite+Release-5.10-CL-4240749;
// two of its paks are dated 31 July, Content Update v5.10's day). Both keep AthenaSeason5; 5.10's data is gamedata/4240749
// (a Battle Royale only archive), and CL-4225813 plays on it. 5.21 (CL-4288479, ++Fortnite+Release-5.21, UE 4.21, Update
// v5.21, 15 August 2018) is the one build Core knows of 5.20 and 5.21: Core has no 5.20 (Update v5.20, 7 August 2018), so
// 5.21 carries 5.20's changes too. It keeps AthenaSeason5; its data is gamedata/4288479 (a full install, Save the World's
// tile maps with it). 5.30 (CL-4305896, ++Fortnite+Release-5.30, UE 4.21, Update v5.30, 23 August 2018; its paks are dated
// 23 August) is Update v5.30's build. Content Update v5.30's (28 August) Shockwave Grenade, Solid Gold, Weekly Horde
// Challenge 4, Bladestorm Enforcer and Redline Ramirez are in its paks already, so it stands for both. It keeps
// AthenaSeason5; its data is gamedata/4305896 (a full install, Save the World with it). 5.40 (CL-4352937,
// ++Fortnite+Release-5.40, UE 4.21, Update v5.40, 6 September 2018; its paks are dated 22 September) is Update v5.40's
// build: Content Update v5.40's (11 September) Wraith, Field Agent Rio and Weekly Horde Challenge 6 and Update v5.41's (18
// September) Port-a-Fortress, Spiky Stadium (Spike Arena) and Weekly Horde Challenge 7 are in its paks already. It keeps
// AthenaSeason5; its data is gamedata/4352937 (Save the World with it, but most mission infos cooked server-only, as
// 3.6's). 5.41 (CL-4363240, ++Fortnite+Release-5.41, UE 4.21, Update v5.41, 18 September 2018, the season's last update:
// Update v6.00 began Season 6 on 27 September) is Update v5.41's build. It keeps AthenaSeason5; its data is
// gamedata/4363240 (a full install, Save the World with every mission info: 5.40's server-only ones are back in its paks).
// Season 6 began with 6.00 (++Fortnite+Release-6.00, UE 4.21, Update v6.00, 27 September 2018, "Darkness Rises"), two
// builds both called v6.00: CL-4395664, the earlier, whose paks Core has no copy of ("6.00.0" here, as 5.10's earlier build
// is "5.10.0"), and CL-4402180 ("6.00", the owner's build). Its AthenaSeason6 has its own Battle Pass (100 tiers, the
// BRSeason6 storefront; Season 5's level and tier curves, unchanged); its data is gamedata/4402180 (a full install, Save
// the World with it), and CL-4395664 plays on it (src/gamedata/read.js laterData). 6.01 (++Fortnite+Release-6.01, UE 4.21,
// Update v6.01, 3 October 2018: the Chiller and Playground's custom options) is two builds too, both called v6.01:
// CL-4417689, the earlier, whose paks Core has no copy of ("6.01.0" here), and CL-4424678 ("6.01", the owner's build; its
// paks are dated 3 October). Both keep AthenaSeason6; 6.01's data is gamedata/4424678 (a full install, Save the World with
// it), and CL-4417689 plays on it. 6.02 (++Fortnite+Release-6.02, UE 4.21, Update v6.02, 10 October 2018: Disco Domination,
// the Quad Launcher, the Skull Trooper's return) is two builds as well, both called v6.02: CL-4442095, the earlier, whose
// paks Core has no copy of ("6.02.0" here), and CL-4461277 ("6.02", the owner's build; its exe was built on 12 October and
// its paks are dated 13 October). Both keep AthenaSeason6; 6.02's data is gamedata/4461277 (a full install, Save the World
// with it), and CL-4442095 plays on it. 6.10 (++Fortnite+Release-6.10, UE 4.21, Update v6.10, 16 October 2018: the Quadcrasher
// and the in-game tournaments' Events tab) is three builds, all called v6.10: CL-4464155 ("6.10.0" here) and CL-4476098
// ("6.10.1"), whose paks Core has no copy of, and CL-4480234 ("6.10", the owner's build; its paks are dated 20 October).
// All keep AthenaSeason6; 6.10's data is gamedata/4480234 (a full install, Save the World with it), and the two earlier
// builds play on it. 6.20 (++Fortnite+Release-6.20, UE 4.21, Update v6.20, 24 October 2018: Fortnitemares, the Six
// Shooter, the Cube Monsters) is one build, CL-4497486 (its paks are dated 24 October), whose data is gamedata/4497486 (a
// full install, Save the World with it). It keeps AthenaSeason6. 6.21 (++Fortnite+Release-6.21, UE 4.21, Update v6.21, 1
// November 2018: the Balloons, Fortnitemares' last days and the Butterfly) is one build, CL-4526925 (its paks are dated 1
// November), whose data is gamedata/4526925. Its install has pakchunk0 and its s1 to s5 only (no pakchunk1, pakchunk1_s1 or
// language paks): Save the World's account data (heroes, schematics, quests, the world's zone themes and generators) is in
// them, its mission maps and tiles (Maps/Tiles, Maps/5x5, Missions/Primary's levels) are not. It keeps AthenaSeason6.
// 6.22 (++Fortnite+Release-6.22, UE 4.21, Update v6.22, 6 November 2018: the Heavy Assault Rifle, Team Terror, the NFL
// outfits and Fortnitemares Part 2 in Save the World) is one build, CL-4543176 (its paks are dated 6 November), whose data
// is gamedata/4543176 (a full install again: pakchunk1 and pakchunk1_s1, Save the World's mission maps and tiles, and the
// language paks are back). It keeps AthenaSeason6.
// 6.30 (++Fortnite+Release-6.30, UE 4.21, Update v6.30, 14 November 2018: Food Fight, the Mounted Turret and Save the
// World's new front end; Content Update v6.30, 20 November: Wild West and the Dynamite) is CL-4573096, whose files are
// dated 19 November, the Content Update's eve, with Wild West's playlists and the Dynamite in its paks: the one build
// both of 6.30's dates are served by here. Its data is gamedata/4573096. Its install has pakchunk0 and its s1 to s6 and
// two keyed paks, pakchunk1000 and 1001 (the backend's keychain has their keys): no pakchunk1 (Save the World's mission
// maps and tiles) and no language paks. It keeps AthenaSeason6.
// 6.31 (++Fortnite+Release-6.31, UE 4.21, Update v6.31, 27 November 2018: Team Rumble, the Epic and Legendary Pump
// Shotgun, Canny Valley Act 2) is CL-4573279, whose data is gamedata/4573279 (6.30's but for its own Battle Royale and Save
// the World additions). A full install again: pakchunk0 and its s1 to s6, pakchunk1 and pakchunk1_s1, the language paks 2,
// 5, 7, 8 and 9, and the keyed pakchunk1000 (the backend's keychain has its key); no pakchunk1001. It keeps AthenaSeason6.
// Season 7 began with 7.00 (++Fortnite+Release-7.00, CL-4629139, Update v7.00, 6 December 2018, "You Better Watch Out": the
// iceberg, the X-4 Stormwing, Wraps and Creative's early access), the first UE 4.22 build Core knows (its FEngineVersion
// is 4.22, and its curve tables are 4.22's: tools/extractor). Its AthenaSeason7 has its own Battle Pass (100 tiers, the
// BRSeason7 storefront; Season 6's tier curve and its own level curve); its data is gamedata/4629139 (a full install, Save
// the World with it: pakchunk0 and its s1 to s6, pakchunk1 and pakchunk1_s1, the language paks 2, 5, 7, 8 and 9, and the
// keyed pakchunk1000 and 1001, both on keys the backend's keychain has).
// 7.10 (++Fortnite+Release-7.10, CL-4667333, UE 4.22, Update v7.10, 18 December 2018: the 14 Days of Fortnite, Frostnite,
// Down Tier Crafting, Creative's winter islands; Update v7.01's Infinity Blade and island codes with it, 7.01 being a
// build Core has no copy of) keeps AthenaSeason7; its data is gamedata/4667333. Its install has pakchunk0 and its s1 to s7,
// pakchunk1 and pakchunk1_s1 and the keyed pakchunk1000 to 1015, all but pakchunk1000 on keys the backend's keychain has;
// no language paks.
// 7.20 (++Fortnite+Release-7.20, CL-4727874, UE 4.22, Update v7.20, 15 January 2019: the Scoped Revolver, Glider
// Redeploy as an item, One Shot, the Ice Storm and its challenges, Creative's Frosty Fortress, Save the World's Item Reset)
// keeps AthenaSeason7; its data is gamedata/4727874. Its install has pakchunk0 and its s1 to s7 and the keyed pakchunk1000
// to 1005, all but pakchunk1001 and 1003 on keys the backend's keychain has; no pakchunk1 and no language paks.
// 7.30 (++Fortnite+Release-7.30, CL-4834550, UE 4.22, Update v7.30, 29 January 2019: the Chiller Grenade, the Prisoner,
// Marshmello's Showtime at Pleasant Park, the Architect Pop-Up Cup) keeps AthenaSeason7; its data is gamedata/4834550. A
// full install again: pakchunk0 and its s1 to s7, pakchunk1 and pakchunk1_s1, the language paks 2, 5, 7, 8 and 9, and the
// keyed pakchunk1000 to 1008, all but pakchunk1000, 1003 and 1006 on keys the backend's keychain has.
// 7.40 (++Fortnite+Release-7.40, CL-5046157, UE 4.22, Update v7.40, 14 February 2019: Share the Love's Overtime Challenges,
// the Infantry Rifle, the earthquakes before Season 8, the Block's Oily Oaks; Content Update v7.40's Driftboard, Driftin' and
// Catch!), the last build of Season 7, keeps AthenaSeason7; its data is gamedata/5046157. A full install: pakchunk0 and its
// s1 to s7, pakchunk1 and pakchunk1_s1, the language paks 2, 5, 7, 8 and 9, and the keyed pakchunk1000 to 1004, all but
// pakchunk1000, 1001 and 1002 on keys the backend's keychain has.
// Season 8 began with 8.00 (++Fortnite+Release-8.00, CL-5203069, UE 4.22, Update v8.00, 28 February 2019: "X Marks the Spot",
// the volcano and its vents, Lazy Lagoon and Sunny Steps, the Season 8 Battle Pass and its Discovery challenges). Its
// AthenaSeason8 has its own Battle Pass (100 tiers, the BRSeason8 storefront; Season 7's tier curve and its own level
// curve); its data is gamedata/5203069. Its install has pakchunk0 and its s1 to s8, pakchunk1 and pakchunk1_s1, the
// language paks 2, 5, 7, 8 and 9, and the keyed pakchunk1000 to 1002, their keys in the backend's keychain but for 1000
// and 1002.
// 8.20 (++Fortnite+Release-8.20, CL-5625478, UE 4.22, Update v8.20, 27 March 2019: Floor is Lava, the Poison Dart Trap,
// the foraged Bananas, Coconuts and Peppers, Arena; its paks also carry 8.01's Buried Treasure, 8.10's Baller and the
// Getaway, 8.11's Flint-Knock Pistol and Content Update v8.20's Boom Bow) keeps AthenaSeason8; its data is
// gamedata/5625478. Its install has pakchunk0 and its s1 to s8, pakchunk1 and pakchunk1_s1, the language paks and the
// keyed pakchunk1000 to 1002, the keychain having pakchunk1000's key only.
// 8.30 (++Fortnite+Release-8.30, CL-5793395, UE 4.23 as FModel reads its paks, Update v8.30, 10 April 2019 by the Fortnite
// Wiki (8.40 is 17 April): Reboot Vans, Buccaneer's Bounty and its challenges, the Block's Llama Sphinx) keeps
// AthenaSeason8; its data is gamedata/5793395. Its install has pakchunk10 and its s1 to s8, pakchunk11 and pakchunk11_s1
// (8.30 renumbers chunks 0 and 1), the language paks and the keyed pakchunk1000 to 1004, the keychain having all but 1001.
// 8.40 (++Fortnite+Release-8.40, CL-6005771, UE 4.23, Update v8.40, 17 April 2019 by the Fortnite Wiki: Air Royale, Food
// Fight: Deep Fried, the Epic and Legendary Infantry Rifle, the Egg Launcher) keeps AthenaSeason8; its data is
// gamedata/6005771. Its install is 8.30's layout with the keyed pakchunk1000 to 1009, the keychain having all but 1002.
// 8.50 (++Fortnite+Release-8.50, CL-6058028, UE 4.23, Update v8.50, 25 April 2019 by the Fortnite Wiki: Endgame, the
// Endgame Challenges, Cottontail Eagle Eye) keeps AthenaSeason8; its data is gamedata/6058028. Its install is 8.40's layout
// with the keyed pakchunk1000 to 1011, the keychain having all but 1003.
// 8.51 (++Fortnite+Release-8.51, CL-6165369, UE 4.23, built 30 April 2019; Update v8.51, 1 May 2019 by the Fortnite Wiki's
// Season 8 page and the Duet's Weekly Store day, 🟡 its Update v8.51 page says 2 May: the Shadow Bomb, the Diner prefabs, the
// Unvaulting) keeps AthenaSeason8; its data is gamedata/6165369. Its install is 8.50's layout with the keyed pakchunk1000
// to 1009, the keychain having all but 1002.
// Season 9 began with 9.00 (++Fortnite+Release-9.00, CL-6337466, UE 4.23, Update v9.00, 9 May 2019: Neo Tilted and Mega
// Mall, the Sky Platforms and Slipstreams, Fortbytes, the Season 9 Battle Pass). Its AthenaSeason9 has its own Battle Pass
// (100 tiers, the BRSeason9 storefront); its data is gamedata/6337466. Its install is 8.51's layout with only the keyed
// pakchunk1000 to 1002, the keychain having pakchunk1002's key only.
// 9.01 (++Fortnite+Release-9.01, CL-6428087, UE 4.23, Update v9.01, 15 May 2019: the Tactical Assault Rifle, Wick's Bounty
// and its challenges, John Wick, Save the World's Mist Pods Wargame and Prehistoric Izza) keeps AthenaSeason9; its data is
// gamedata/6428087. Its install is 9.00's layout with only the keyed pakchunk1000 and 1001, the keychain having 1001's key.
// 9.10 (++Fortnite+Release-9.10, UE 4.23) is two builds, both "9.10": CL-6573057, Update v9.10's (22 May 2019: Hot Spots and
// Loot Carriers, the Downtown Drop LTM and its challenges, the Hang Time set, Save the World's Space Rocks and Rex Jonesy),
// whose paks Core has no copy of, and CL-6639283, Content Update v9.10's (29 May 2019: the Burst SMG, Hexed and Fossil
// Southie). Both keep AthenaSeason9; CL-6639283's data is gamedata/6639283, and CL-6573057 plays on it (src/gamedata/read.js
// laterData). CL-6639283's install is 9.01's layout with the keyed pakchunk1000 to 1009, the keychain having all but 1005.
// 9.20 (++Fortnite+Release-9.20, CL-6822798, UE 4.23, Update v9.20, 6 June 2019 by the Fortnite Wiki: the Storm Flip, Sword
// Fight, Save the World's Invasion Wargame, Beyond the Stellar Horizon and the Sci-Fi Llama) keeps AthenaSeason9; its data
// is gamedata/6822798. Its install is 9.10's layout with the keyed pakchunk1000 to 1016, the keychain having all but 1008
// and 1012.
// 9.21 (++Fortnite+Release-9.21, CL-6922310, UE 4.23, Update v9.21, 12 June 2019 by the Fortnite Wiki: the Proximity Grenade
// Launcher, Horde Rush and its challenges, Save the World's Quantum Countdown Wargame and the Plasmatron 9000) keeps
// AthenaSeason9; its data is gamedata/6922310. Its install is 9.20's layout with the keyed pakchunk1000 to 1013, the
// keychain having all but 1007 and 1010.
// 9.30 (++Fortnite+Release-9.30, CL-7095426, UE 4.23, Update v9.30, 18 June 2019 by the Fortnite Wiki: the Chug Splash,
// Creative's Prop-O-Matic, Save the World's Storm Shield Endurance; its paks also hold its content updates' 14 Days of
// Summer and their modes, Shortcut and Meltdown) keeps AthenaSeason9; its data is gamedata/7095426. Its install is 9.21's
// layout with the keyed pakchunk1000 to 1027, the keychain having all but 1011.
// 9.40 (++Fortnite+Release-9.40, CL-7315705, UE 4.23, Update v9.40, 17 July 2019 by the Fortnite Wiki: the Epic and
// Legendary Tactical Shotgun, the career flags, Creative's Ball Spawner, Save the World's 2nd Birthday) keeps AthenaSeason9;
// its data is gamedata/7315705. Its install (windows-9.40, FortniteGame at its top) has the keyed pakchunk1000 to 1007, the
// keychain having all but 1002.
// 9.41 (++Fortnite+Release-9.41, CL-7609292, UE 4.23, Update v9.41, 23 July 2019 by the Fortnite Wiki: the Storm Scout
// Sniper Rifle, the Birthday Cake and Presents, the Season 9 Overtime Challenges, Creative's Movie Set prefabs and the Prop
// Hunt LTM, Save the World's Pulsar 9000) keeps AthenaSeason9; its data is gamedata/7609292. Its install has the keyed
// pakchunk1000 to 1005, the keychain having all but 1001.
// Season X began with 10.00 (++Fortnite+Release-10.00, UE 4.23), two builds, both "10.00": CL-7658179, Update v10.00's (1
// August 2019: the B.R.U.T.E., the Rift Zones and Dusty Depot, the Missions, the Season X Battle Pass and its gifting,
// Save the World's Hit the Road and Locker), whose paks Core has no copy of, and CL-7704164, Content Update v10.00's (6
// August: the Automatic Sniper Rifle, Tilted Town, Creative's Viking Village). Its AthenaSeason10 has its own Battle Pass
// (100 tiers, the BRSeason10 storefront); CL-7704164's data is gamedata/7704164, and CL-7658179 plays on it
// (src/gamedata/read.js laterData). CL-7704164's install (windows-10.00, FortniteGame at its top) has the keyed
// pakchunk1000 to 1003, the keychain having all but 1000. 10.10 (CL-7955722, ++Fortnite+Release-10.10) is Content Update
// v10.10's (20 August 2019: the Junk Rift, WID_Athena_JollyRascal, the Glitched Consumables, Athena_Foraged_Glitch, and
// Creative's Dusty Depot prefabs are all in its paks; Update v10.10's of 14 August, Retail Row's Rift Zone and the World
// Run LTM, is in them too); its data is gamedata/7955722. Its install has the keyed pakchunk1000 to 1007, the keychain
// having all but 1002. 10.20 (CL-8456527, ++Fortnite+Release-10.20) is Content Update v10.20's (3 September 2019): its exe
// was built on 3 September (its __DATE__), and its paks have Update v10.20's of 27 August (the Shield Bubble, Pandora's
// Welcome to Pandora challenges, Save the World's The Long Road Home and Rad Llama) and the Content Update's Hot Mix Pistol
// and Crackshot's second Hit the Road week; 🟡 Update v10.20.2 (4 September, loot changes) may be the same build. Its data
// is gamedata/8456527. Its install has the keyed pakchunk1000 to 1008, the keychain having all but 1003.
// 10.30 (CL-8569414, ++Fortnite+Release-10.30) is Update v10.30's (11 September 2019: Moisty Palms' and Greasy Grove's Rift
// Zones, the Summer Slurp Urgent Missions, A Meteoric Rise, Save the World's Penny Hits the Road Part 2 and Field Agent Rio);
// its data is gamedata/8569414. Its install has the keyed pakchunk1000 to 1016, the keychain having all but 1002, 1005, 1010
// and 1014. 10.31 (CL-8723043, ++Fortnite+Release-10.31) is Update v10.31's (18 September 2019: Fortnite X Batman's
// Welcome to Gotham City Challenges, the Gothic Urgent Missions, the Batman Grapnel Gun and Explosive Batarang, Save the
// World's Deciblaster week); its data is gamedata/8723043. Its install has the keyed pakchunk1000 to 1011, the keychain
// having all but 1001, 1003, 1006 and 1009. 10.40 (CL-9380822, ++Fortnite+Release-10.40) is Update v10.40's (25 September
// 2019: Starry Suburbs, The Combine, the Zone Wars LTMs and Challenges, the last weeks' Urgent Missions, Out of Time, The
// End's countdown, rocket and event, Chapter 1's last; Save the World's Timeless and Quinn's last Hit the Road week); its
// data is gamedata/9380822. Its install has the keyed pakchunk1000 to 1004 and 1007, the keychain having all but 1001.
// Chapter 2 Season 1 (Season 11) began with 11.00 (++Fortnite+Release-11.00, UE 4.24, Update v11.00, 15 October 2019: the
// new island, swimming, fishing and the Motorboat, the Upgrade Bench, the Bandage Bazooka, the XP-only Battle Pass and the
// Medals), two builds, both "11.00": CL-9603448, whose data is gamedata/9603448, and CL-9562734, whose paks Core has no copy
// of and which plays on it (src/gamedata/read.js laterData). Its AthenaSeason11 is XP only (bXpOnlySeason): 100 tiers on the
// season levels' own curve, levels on to 1,000 (Athena_Season11_ExtendedXP), rested XP, the BRSeason11 storefront.
// CL-9603448's install (FortniteGame at its top) has the keyed pakchunk1000 to 1004, the keychain having all of them.
// 11.01 (++Fortnite+Release-11.01, CL-9728272, Update v11.01, 22 October 2019: the Slurpy Swamp fix, the Battle Pass preview
// screen; Save the World's Haunted Hotel, The Door to Darkness, Willow and the Grave Digger's return) is the season's second;
// its data is gamedata/9728272. Its install has the keyed pakchunk1000 to 1006, the keychain having all of them. 11.10
// followed on 29 October 2019 with Fortnitemares.
// 11.10 (++Fortnite+Release-11.10, CL-9901083, Update v11.10, 29 October 2019, and its content update of 5 November) is the
// season's third, Fortnitemares 2019's: the Storm King, the Isle of the Storm, Gun Fright and the Halloween Combine; Save the
// World's Therewolf, Dire and the Fortnitemares Llama. Its data is gamedata/9901083. Its install has the keyed pakchunk1000
// to 1005, the keychain having all of them.
// 11.11 (++Fortnite+Release-11.11, CL-10082788, Update v11.11, 13 November 2019) is the season's fourth, after Fortnitemares: Eye
// Land back in place of the Isle of the Storm, the Scoped Assault Rifle's and Grenades' changes, and from 15 November the first
// of Star Wars (the ship in the sky, the Imperial Stormtrooper). Its data is gamedata/10082788. Its install has the keyed
// pakchunk1000 to 1003, the keychain having all of them.
// 11.20 (++Fortnite+Release-11.20, CL-10297577, Update v11.20, 20 November 2019) is the season's fifth: Battle Royale's daily
// challenges again, the Harpoon Gun in Creative; Save the World's Dungeons, the Mythic Storm King and the Battle Breakers quests.
// Its data is gamedata/10297577. Its install (FortniteGame at its top) has the keyed pakchunk1000 and 1001, the keychain having
// both.
// 11.21 (++Fortnite+Release-11.21, CL-10481509, Update v11.21, 4 December 2019) is the season's sixth and last: the Risky Reels
// works before the Star Wars event and the live stream's voice switched on (bLiveStreamVoiceEnabled); Ruby's second style, the
// Mythic Storm King quests counted at the mission's end. Its data is gamedata/10481509. Its install has the keyed pakchunk1000
// and 1001, the keychain having both. 11.30 followed on 10 December.
// 11.30 (++Fortnite+Release-11.30, CL-10708866, Update v11.30, 10 December 2019; the Fortnite Wiki's infobox says the 12th) is
// Chapter 2 Season 1's seventh: the snow on the island's south-east, the Star Wars event at Risky Reels on 14 December (Galileo,
// events/galileo2019.js) and its challenges, the Winterfest 2019 challenges and XP coins in its data; Save the World's Frostnite
// returns with Holly Jolly Ransom. Its data is gamedata/10708866. Its install has the keyed pakchunk1000 to 1020; the keychain has
// all but 1009, 1011, 1013, 1014, 1017 and 1019 (cosmetics Epic's keychain served later), which the extractor can't read.
// 11.31 (++Fortnite+Release-11.31, CL-10800459, Update v11.31, 18 December 2019) is the season's eighth: Winterfest 2019
// (the Winterfest Lodge's presents, events/winterfest2019.js, its challenges and XP coins), Battle Lab, and Save the World's
// Frosty Turf week of Frostnite. Its data is gamedata/10800459. Its install has the keyed pakchunk1000 to 1018; the keychain has
// all but 1008, 1010, 1012, 1013 and 1017, which the extractor can't read.
// 11.40 (++Fortnite+Release-11.40, CL-11039906, Update v11.40, 14 January 2020) is the season's ninth: sidegrading at the
// Upgrade Bench, the season's extra weekly challenges (MissionBundle_S11_OT2 to OT4), Save the World's Misfit Toys
// (events/misfittoys.js) and Frostnite's last three weeks. Its data is gamedata/11039906. Its install (no Engine/Build/Build.version:
// the extractor takes "4.24.0-11039906+++Fortnite+Release-11.40") has the keyed pakchunk1000 to 1002, all three in the keychain.
// 11.50 (++Fortnite+Release-11.50, CL-11265652, Update v11.50, 5 February 2020) is the season's tenth and last: Love and War
// (events/loveandwar.js: Search and Destroy, Creative's Sourdropper islands, and its challenges) and Save the World's Love Ranger
// Jonesy and Heartbreaker Crossbow in the Event Store (store/eventstore.js). Its data is gamedata/11265652. Its install (no
// Engine/Build/Build.version: the extractor takes "4.24.0-11265652+++Fortnite+Release-11.50") has the keyed pakchunk1000 alone, in
// the keychain.
// Chapter 2 Season 2 (Season 12, "Top Secret") began with 12.00 (++Fortnite+Release-12.00, CL-11556442, Update v12.00, 20 February
// 2020: the agencies and henchmen, disguises, the Agent's Choice styles and the gold styles past level 100). Its AthenaSeason12 is
// XP only, as 11.00's (100 tiers, levels on to 1,000 on Athena_Season12_ExtendedXP). Its data is gamedata/11556442. Its install
// (no Engine/Build/Build.version: the extractor takes "4.25.0-11556442+++Fortnite+Release-12.00", UE 4.25, pak version 10) has
// the keyed pakchunk1000 and 1001, both in the keychain.
// 12.10 (++Fortnite+Release-12.10, CL-11883027, Update v12.10, 3 March 2020) is the season's second: Deadpool's weeks go on,
// proximity mines and Llamas in Battle Royale, and Save the World's heroes wear the Battle Royale locker (the locker commands
// move from UFortMcpProfileAthena to UFortMcpProfileSubgame, profiles/cosmeticlocker.js). Its data is gamedata/11883027. Its
// install (the extractor takes "4.25.0-11883027+++Fortnite+Release-12.10") has the keyed pakchunk1000 to 1003, all in the
// keychain; from it UFortItemDefinition::MaxStackSize is an FScalableFloat (tools/extractor MaxStackSize).
// 12.21 (++Fortnite+Release-12.21, CL-12353830, Update v12.21, 24 March 2020) is the season's third Core has (12.20, CL-12236980,
// 17 March 2020, isn't kept): v12.20's Spy Games (EventFlag.LTE_SpyGames, events/ltms.js), saved locker loadouts
// (profiles/cosmeticlocker.js) and helicopters, v12.21's Awaken Oro challenges (EventFlag.LTE_Oro, events/events.js). Its data is
// gamedata/12353830; its install (the extractor takes "4.25.0-12353830+++Fortnite+Release-12.21") has the keyed pakchunk1000 and
// 1001, both in the keychain.
// 12.30 (++Fortnite+Release-12.30, CL-12624643, Update v12.30, 31 March 2020): Spy Games' tech to level 33 (PTID_SpyTeam_01/_02
// LevelCaps 26, 33 with EventFlag.LTE_TechRelease_12.30_HF), the Crash Pad (WID_Athena_AppleSun) and Kingsman umbrella, Deadpool's
// yacht week and Agent Peely's challenges, and Save the World's Dungeons again (3 April) with the core llama's bows. Its data is
// gamedata/12624643; its install (the extractor takes "4.25.0-12624643+++Fortnite+Release-12.30") has the keyed pakchunk1000 to
// 1004, all in the keychain. Its AthenaSeason12 holds BattlePassOfferIds / BattlePassLevelOfferIDs arrays (tools/extractor).
// 12.30 is two builds, both "12.30": CL-12624643 and the earlier CL-12493283 (Core-Launcher #32, supported on the owner's approval
// with CL-12624643's data), whose paks Core has no copy of and which plays on gamedata/12624643 (src/gamedata/read.js laterData);
// its release day is taken to be Update v12.30's (🟡 not recorded). Where 12.30 is gated by changelist, its ranges start at CL-12493283.
// 12.40 (++Fortnite+Release-12.40, CL-12837456, Update v12.40, 15 April 2020): The Shark's prison, Spy Games' tech to level 40
// (PTID_SpyTeam_01/_02 LevelCaps 40, no flag), and Save the World's Blockbuster again (EventFlag.Blockbuster2018, events/events.js).
// Its data is gamedata/12837456; its install (the extractor takes "4.25.0-12837456+++Fortnite+Release-12.40") has the keyed
// pakchunk1000 to 1005, all in the keychain.
// 12.41 (++Fortnite+Release-12.41, CL-12905909, Update v12.41, 21 April 2020): Travis Scott's Astronomical (code name Jerky, the
// CycloneJerky GameFeature plugin: events/astronomical.js), the Travis Scott and Rue sets. Its data is gamedata/12905909; its
// install (the extractor takes "4.25.0-12905909+++Fortnite+Release-12.41") has the keyed pakchunk1000, in the keychain.
// 12.50 (++Fortnite+Release-12.50, CL-13137020, Update v12.50, 29 April 2020): Party Royale (Playlist_Papaya, events/ltms.js) and
// Spy Games' Operation: Payload (Playlist_Uranium_P). Its data is gamedata/13137020; its install (the extractor takes
// "4.25.0-13137020+++Fortnite+Release-12.50") ships no Build.version.
// 12.60 (++Fortnite+Release-12.60, CL-13315662, Update v12.60, 20 May 2020): Spy Games' Operation: Infiltration (Playlist_Infiltration,
// events/ltms.js) and the Storm the Agency challenges, whose schedule is in its paks (they went live with Update v12.61, 26 May 2020,
// events/stormtheagency.js). Its data is gamedata/13315662; its install (the extractor takes "4.25.0-13315662+++Fortnite+Release-12.60")
// ships no Build.version.
// 12.61 (++Fortnite+Release-12.61, CL-13498980, Update v12.61, 26 May 2020): the day Storm the Agency's challenges went live
// (events/stormtheagency.js; the schedule, bundle and quests were already in 12.60's paks). Its data is gamedata/13498980; its
// install (the extractor takes "4.25.0-13498980+++Fortnite+Release-12.61") has the keyed pakchunk1000 to 1005, all in the keychain,
// and ships no Build.version.
// Chapter 2 Season 3 (Season 13, "Splash Down") began with 13.00 (++Fortnite+Release-13.00, CL-13649278, Update v13.00, 17 June
// 2020: the flooded island, whose water went down in steps over the season, events/floodwater.js). Its AthenaSeason13 is XP only
// (100 tiers, levels on to 1,000), with the Build-A-Brella (s13_umbrellaselections). Its data is gamedata/13649278. Its install (no
// Engine/Build/Build.version: the extractor takes "4.26.0-13649278+++Fortnite+Release-13.00", UE 4.26, pak version 10) has the keyed
// pakchunk1000 to 1013, all in the keychain but pakchunk1008.
// 13.20 (++Fortnite+Release-13.20, CL-13777676, Update v13.20, 30 June 2020) keeps the season. Its data is gamedata/13777676; its
// install (the extractor takes "4.26.0-13777676+++Fortnite+Release-13.20") has 13.00's keyed paks, pakchunk1008 again the one not
// in the keychain, and ships no Build.version. Core knows no 13.10 (no 13.10 build is at hand).
// 13.30 (++Fortnite+Release-13.30, CL-13884634, Update v13.30, 21 July 2020) keeps the season. Its data is gamedata/13884634; its
// install (the extractor takes "4.26.0-13884634+++Fortnite+Release-13.30") ships no Build.version either.
// 13.40 (++Fortnite+Release-13.40, CL-14113327, Update v13.40 "Joy Ride", 5 August 2020: the cars) keeps the season. Its data is
// gamedata/14113327; its install (the extractor takes "4.26.0-14113327+++Fortnite+Release-13.40") ships no Build.version either.
// Chapter 2 Season 4 (Season 14, "Nexus War") began with 14.00 (++Fortnite+Release-14.00, CL-14211474, Update v14.00, 27 August 2020:
// Marvel's heroes and their mythics, Doom's Domain, Stark Industries). Its AthenaSeason14 is XP only (100 tiers, levels on to 1,000), as
// 13.00's. Its data is gamedata/14211474; its install (the extractor takes "4.26.0-14211474+++Fortnite+Release-14.00") ships no
// Build.version either; its keyed pakchunk1000 to 1008 are all in the keychain.
// 14.10 (++Fortnite+Release-14.10, CL-14312695, Update v14.10, 10 September 2020: Stark Industries, the Quinjets, Marvel Knockout)
// keeps the season. Its data is gamedata/14312695.
// 14.20 (++Fortnite+Release-14.20, CL-14354056, Update v14.20, 23 September 2020: Wolverine, Marvel Takeover, the 3rd Birthday) keeps the
// season. Its data is gamedata/14354056.
// 14.30 (++Fortnite+Release-14.30, CL-14456520, Update v14.30, 13 October 2020: Rally Royale, the Daredevil Cup, the Battle Bus Tony Stark
// improved for good) keeps the season. Its data is gamedata/14456520.
// 14.40 (++Fortnite+Release-14.40, CL-14550713, Update v14.40, 21 October 2020: Fortnitemares: Midas' Revenge) keeps the season. Its data is
// gamedata/14550713. Its packages lie in IoStore containers (.utoc, .ucas) without property names (tools/extractor).
// 14.50 (++Fortnite+Release-14.50, CL-14643651, Update v14.50, 3 November 2020: Fortnitemares is over, the Stark Jetpacks) keeps the season. Its data
// is gamedata/14643651, its containers are 14.40's kind.
// 14.60 (++Fortnite+Release-14.60, CL-14786821, Update v14.60, 18 November 2020: the season's last, with its event) keeps the season. Its data is
// gamedata/14786821.
// Chapter 2 Season 5 (Season 15, "Zero Point") began with 15.00 (++Fortnite+Release-15.00, CL-14835335, Update v15.00, 2 December 2020: the
// characters, bars, bounties and the Zero Point). Its data is gamedata/14835335; its containers are 14.40's kind.
// 15.10 (++Fortnite+Release-15.10, Update v15.10, 15 December 2020: Operation: Snowdown) keeps the season. It has two builds: CL-15014719, whose
// data is gamedata/15014719, and the earlier CL-14937640, which plays on that data (gamedata/read.js laterData).
// 15.20 (++Fortnite+Release-15.20, CL-15070882, Update v15.20, 13 January 2021) keeps the season.
// 15.21 (++Fortnite+Release-15.21, CL-15083856, Update v15.21, 20 January 2021: the Predator at Stealthy Stronghold) keeps the season. Its exe was
// compiled on 14 January 2021, and its Jungle Hunter quests 4 to 9 open on day 51 of the season, 20 January. Its data is gamedata/15083856.
// 15.30 (++Fortnite+Release-15.30, CL-15341163, Update v15.30, 2 February 2021: Mando's Bounty) keeps the season. It is the second 15.30 of the
// platforms (Xbox had CL-15306522), its exe linked on 6 February 2021; the update's day is the build's. Its data is gamedata/15341163.
// 15.50 (++Fortnite+Release-15.50, CL-15526472, Update v15.50, 2 March 2021) keeps the season and is its last update: Season 6 began on 16 March 2021.
// Its data is gamedata/15526472. 15.40 is not one of Core's builds.
// Chapter 2 Season 6 (Season 16, "Primal") began with 16.00 (++Fortnite+Release-16.00, CL-15685441, Update v16.00, 16 March 2021: the Zero Crisis
// Finale, crafting, the wildlife and the Spire). Its data is gamedata/15685441.
// 16.10 (++Fortnite+Release-16.10, CL-15913292, Update v16.10, 30 March 2021: the raptors, the Spire quests' next part, Spring Breakout and Save the
// World's Scurvy Shoals). Its data is gamedata/15913292.
// 16.20 (++Fortnite+Release-16.20, CL-15987165, Update v16.20, 13 April 2021: the off-road tires, Weeks 5 and 6, the Spire quests' last part but the finale's, and
// Save the World's Robo-Ray). Its data is gamedata/15987165.
// 16.30 (++Fortnite+Release-16.30, CL-16163563, Update v16.30, 27 April 2021: Neymar Jr's quests, the Spire quests' finale, Weeks 7 to 10, The Floor Restores).
// Its data is gamedata/16163563.
// 16.40 (++Fortnite+Release-16.40, CL-16218553, Update v16.40, 11 May 2021: Orelia and the tribute to Lara Croft, Weeks 11 and 12, Impossible Escape). Its data is
// gamedata/16218553.
export const battleRoyaleSeasons = [
  { season: 1, firstVersion: "1.8", lastVersion: "1.10" },
  { season: 2, firstVersion: "1.11", lastVersion: "2.5" },
  { season: 3, firstVersion: "3.0", lastVersion: "3.6" },
  { season: 4, firstVersion: "4.0", lastVersion: "4.5" },
  { season: 5, firstVersion: "5.0", lastVersion: "5.41" },
  { season: 6, firstVersion: "6.00", lastVersion: "6.31" },
  { season: 7, firstVersion: "7.00", lastVersion: "7.40" },
  { season: 8, firstVersion: "8.00", lastVersion: "8.51" },
  { season: 9, firstVersion: "9.00", lastVersion: "9.41" },
  { season: 10, firstVersion: "10.00", lastVersion: "10.40" },
  { season: 11, firstVersion: "11.00", lastVersion: "11.50" },
  { season: 12, firstVersion: "12.00", lastVersion: "12.61" },
  { season: 13, firstVersion: "13.00", lastVersion: "13.40" },
  { season: 14, firstVersion: "14.00", lastVersion: "14.60" },
  { season: 15, firstVersion: "15.00", lastVersion: "15.50" },
  { season: 16, firstVersion: "16.00", lastVersion: "16.40" }
];
// "Season 2 (1.11 – 2.5)", "1.11 – 2.5"; a season of one version Core knows, "Season 4 (4.0)".
export const seasonVersions = (season) => {
  const known = battleRoyaleSeasons.find((entry) => entry.season === Number(season));
  if (!known) return "";
  return known.firstVersion === known.lastVersion ? known.firstVersion : `${known.firstVersion} – ${known.lastVersion}`;
};
// Season 10 is Epic's "Season X" (Update v10.00: "Season X - Battle Pass"), Season 11 its "Chapter 2 - Season 1", Season 12
// its "Chapter 2 - Season 2", Season 13 its "Chapter 2 - Season 3", Season 14 its "Chapter 2 - Season 4", Season 15 its "Chapter 2 - Season 5", Season 16 its "Chapter 2 - Season 6".
const seasonTitles = { 10: "Season X", 11: "Chapter 2 Season 1", 12: "Chapter 2 Season 2", 13: "Chapter 2 Season 3",
  14: "Chapter 2 Season 4", 15: "Chapter 2 Season 5", 16: "Chapter 2 Season 6" };
export const seasonName = (season) => `${seasonTitles[Number(season)] ?? `Season ${season}`} (${seasonVersions(season)})`;

// The changelist a request's User-Agent names: "build=++Fortnite+Release-Cert-CL-3541083" (services, the gameserver
// too) or "version=4.16.0-3541083+++Fortnite+Release-Cert" (CMS, datarouter). 3.2 (UE 4.20's default HTTP User-Agent,
// "%s/%s %s/%s": project, build version, platform, OS) names it by the engine version alone, "Fortnite/4.20.0-3935073
// +++Fortnite+Release-3.2 Windows/10.0.17134.1.256.64bit", with neither "CL-" nor "version=" (Core-Backend #231: the
// news and login message read "Core", the build unknown).
//
// A console's build of a version has its own changelist: 4.1 is CL-4052178 on PS4 (its log: "4.20.0-4052178+++Fortnite+
// Release-4.1"; User-Agent "Fortnite/++Fortnite+Release-4.1-CL-4052178 PS4/") and CL-4053532 on PC. It is answered as
// PC's: by its own number it is before 4.1, so it had no Infinity Gauntlet and its news was named "CL-4052178".
//
// 14.20's exe and requests name CL-14354056 ("++Fortnite+Release-14.20-CL-14354056", 0x7263ED8, 20 September 2020), and that is its number
// here. 14384759 is the one its install's folder and the public build lists carry: read as the same build, here alone.
//
// PS4 4.1's request for the content page (LogEpicCMS) names no build in its User-Agent, and it is the client's first, so
// its address has named none either. Core-PS4 writes that page's address into the game's config and names the build there:
// "/content/api/pages/fortnite-game?build=CL-4052178". Read only where the User-Agent names none.
const otherNumbers = { 14384759: "14354056" };

// The build itself, a console's by its own number: what is kept about a player or written to a log.
export function ownBuild(req) {
  const agent = req.get("user-agent") ?? "";
  const match = /CL-(\d+)/.exec(agent) ?? /version=\d+\.\d+\.\d+-(\d+)/.exec(agent) ?? /\/\d+\.\d+\.\d+-(\d+)\+\+\+/.exec(agent)
    ?? /^CL-(\d+)$/.exec(req.query?.build ?? "");
  return match ? otherNumbers[match[1]] ?? match[1] : "unknown";
}

export const getBuild = (req) => servedBuild(ownBuild(req));

// The builds a request may come from: the one it names, else those its address named in the last hour (a game server of
// another build can run beside the player's game). The media player's requests name none: 13.40's (CL-14113327) blurl
// request (0x25543E0) sets the User-Agent to "X-UnrealEngine-Agent".
const namedForMs = 60 * 60 * 1000;
const addressesKept = 1000;
export function createClientBuilds(addressOf, now = Date.now) {
  const named = new Map();
  return (req) => {
    const build = getBuild(req);
    const address = addressOf(req);
    const builds = named.get(address) ?? new Map();
    if (build === "unknown") return [...builds].filter(([, at]) => now() - at < namedForMs).map(([changelist]) => changelist);
    builds.set(build, now());
    // The address heard from longest ago is the first to go.
    named.delete(address);
    named.set(address, builds);
    if (named.size > addressesKept) named.delete(named.keys().next().value);
    return [build];
  };
}
