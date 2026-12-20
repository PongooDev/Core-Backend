import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { astronomicalChallengesFlagsNow } from "../src/events/astronomical.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, stormTheAgencyCalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockbuster2018Phase1, configureEvents, deadpoolYachtCalendarEvent, lobbySeason11, lobbySeason12,
  partyRoyaleStageCalendarEvent, partyRoyaleStageSince } from "../src/events/events.js";
import { inOriginalWindow, ltmFrontEndPlaylists, ltmOn, ltms } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { lteStormTheAgency, stormTheAgencyFlagsNow, stormTheAgencyStates } from "../src/events/stormtheagency.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { contentPage } from "../src/services/content/pages.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { eventStoreOffers, eventStorefront, weeklyStorefront } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 12.60 (CL-13315662, Update v12.60, 20 May 2020), Operation: Infiltration and Storm the Agency, on its own data
// (gamedata/13315662).
const v1260 = "13315662";
const v1250 = "13137020";
const at = (iso) => new Date(iso);
const lower = (id) => id.toLowerCase();
const season12 = (dated = {}) => ({ mode: "auto", seasonStarts: { 12: "2020-02-20" }, datedFlags: sanitizeDatedFlags(dated) });
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const inRange = ([first, last], build) => Number(first) <= Number(build) && Number(build) <= Number(last);
const ltm = (id) => ltms.find((entry) => entry.id === id);

test("12.60 is CL-13315662 on its own data, Chapter 2 Season 2's last build, with 12.50's Battle Pass", () => {
  assert.equal(versionOf(v1260), "12.60");
  assert.deepEqual(allowedBuildList(["12.60"]), [v1260]);
  assert.equal(dataBuild(v1260), v1260);
  assert.equal(dataBuild(v1250), v1250, "12.50 keeps its own data");
  assert.equal(releasedOn(v1260), Date.UTC(2020, 4, 20));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.60)");
  assert.deepEqual(inBuild(v1260, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]),
    inBuild(v1250, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]));
  const cosmetics = inBuild(v1260, () => Object.keys(athenaCosmetics()).map(lower));
  for (const id of ["athenacharacter:cid_747_athena_commando_m_badegg", "athenaglider:glider_id_208_badeggmale",
    "athenacharacter:cid_764_athena_commando_f_loofah"]) assert.ok(cosmetics.includes(id), id);
  assert.ok(!inBuild(v1250, () => Object.keys(athenaCosmetics()).map(lower)).includes("athenaglider:glider_id_208_badeggmale"));
});

test("12.60 carries 12.50's lobbies, Save the World events, playlists, the Chapter 2 intro and the Astronomical challenges", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1260);
    for (const flag of [lobbySeason11, lobbySeason12, deadpoolYachtCalendarEvent, blockbuster2018Phase1, partyRoyaleStageCalendarEvent]) {
      assert.ok(flags.includes(flag), flag);
    }
  });
  assert.equal(partyRoyaleStageSince(v1260), "2020-05-20T00:00:00.000Z");
  assert.equal(partyRoyaleStageSince(v1250), "2020-04-29T00:00:00.000Z", "12.50's stays its own");
  assert.ok(apolloIntroBuilds.includes(Number(v1260)));
  assert.deepEqual(buildPlaylists[v1260], buildPlaylists[v1250]);
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout",
    "operationKnockoutDuos", "operationPayload", "partyRoyale", "tournamentS12Solo"]) {
    assert.ok(inRange(ltm(id).builds, v1260), id);
  }
  for (const card of ["season11Lobby", "season12", "deadpoolYacht1230", "partyRoyaleStage1250", "donutShop", "dungeons2020", "blockbuster2020",
    "spyGames1221", "astronomicalChallenges1241"]) {
    assert.equal(eventCard(card).ranges.at(-1)[1], Number(v1260), card);
  }
  assert.deepEqual(withConfig(season12(), () => astronomicalChallengesFlagsNow(at("2020-05-21T12:00:00Z"), v1260).sort()),
    ["CalendarEvent_Season12_JerkyChallenges", "EventFlag.LTE_JerkyChallenges"]);
});

test("Storm the Agency on 12.60: its challenges' flags from 26 May 2020 to the season's end, not on 12.50", () => {
  const on = (iso, config = season12(), build = v1260) =>
    withConfig(config, () => (stormTheAgencyStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const all = [lteStormTheAgency, stormTheAgencyCalendarEvent].sort();
  assert.equal(lteStormTheAgency, "EventFlag.LTE_StormTheAgency");
  assert.equal(stormTheAgencyCalendarEvent, "CalendarEvent_Season12_StormTheAgency");
  assert.deepEqual(on("2020-05-26T12:59:00Z"), []);
  assert.deepEqual(on("2020-05-26T13:00:00Z"), all);
  assert.deepEqual(on("2020-06-16T12:00:00Z"), all);
  assert.deepEqual(on("2020-05-27T00:00:00Z", season12(), v1250), [], "12.50's paks have no Storm the Agency");
  assert.deepEqual(on("2020-05-27T00:00:00Z", season12({ stormTheAgency1260: { mode: "off" } })), []);
  assert.deepEqual(withConfig(season12(), () => stormTheAgencyFlagsNow(at("2020-05-30T00:00:00Z"), v1260)).sort(), all);
  assert.equal(datedEvent("stormTheAgency1260").challenges, "Season12_Schedule_Event_StormTheAgency");
  assert.ok(season4Flag(lteStormTheAgency));
  assert.deepEqual(eventCard("stormTheAgency1260").ranges, [[13315662, 13315662]]);
  const schedule = inBuild(v1260, athenaChallengeSchedules).season12_schedule_event_stormtheagency;
  assert.equal(schedule.eventName, lteStormTheAgency);
  assert.deepEqual(schedule.bundles.map(({ bundle }) => bundle), ["questbundle_event_s12_stormtheagency"]);
});

// Season 12's replay set so that the real clock stands at a day of Epic's season.
const onReplay = (iso, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2020-02-20T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 12: new Date(start).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1260-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1260000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("12.60's quest login gives the Storm the Agency challenges from 26 May", () => {
  const held = (session) => Object.values(session.profile("athena").profile.items).map(({ templateId }) => lower(templateId));
  const schedule = "challengebundleschedule:season12_schedule_event_stormtheagency";
  onReplay("2020-05-28T12:00:00Z", () => withSession(v1260, (session) => {
    athenaQuestLogin(session);
    const items = held(session);
    for (const id of [schedule, "quest:quest_s12_sta_landagency", "quest:quest_s12_sta_swimhatches"]) assert.ok(items.includes(id), id);
  }));
  onReplay("2020-05-22T12:00:00Z", () => withSession(v1260, (session) => {
    athenaQuestLogin(session);
    assert.ok(!held(session).includes(schedule), "Storm the Agency waits for 26 May");
  }));
});

test("12.60's Operation: Infiltration: the asset's id and teams, on by default, from 20 May 2020; Payload's dates stay 12.50's", () => {
  const infiltration = ltm("operationInfiltration");
  assert.deepEqual([infiltration.playlistName, infiltration.playlistId, infiltration.playlistTag, infiltration.builds, infiltration.playlistTeams],
    ["Playlist_Infiltration", 1089, "Athena.Playlist.Spygames", [13315662, 13315662], { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 4 }]);
  const settings = { matchmakingModes: {} };
  for (const id of ["operationInfiltration", "partyRoyale"]) assert.equal(ltmOn(id, v1260, settings, at("2020-05-21T12:00:00Z")), true, id);
  for (const modes of [{}, { operationInfiltration: true }]) {
    assert.equal(ltmOn("operationInfiltration", v1250, { matchmakingModes: modes }, at("2020-05-21T12:00:00Z")), false, "12.50's Playlist_Infiltration is Grotto");
    assert.ok(!ltmFrontEndPlaylists(v1250, { matchmakingModes: modes }).some((entry) => entry.name === "Playlist_Infiltration"));
  }
  assert.equal(ltmOn("operationInfiltration", "12905909", { matchmakingModes: { operationInfiltration: true } }), true, "offered elsewhere when on");
  const listed = ltmFrontEndPlaylists(v1260, settings, at("2020-05-21T12:00:00Z"));
  for (const name of ["Playlist_Infiltration", "Playlist_Papaya"]) assert.equal(listed.find((entry) => entry.name === name)?.enabled, true, name);
  withConfig(season12(), () => {
    const dated = { ltmOriginalDates: true, matchmakingModes: {} };
    assert.equal(inOriginalWindow("operationInfiltration", v1260, at("2020-05-19T12:00:00Z"), dated), false);
    assert.equal(inOriginalWindow("operationInfiltration", v1260, at("2020-05-21T12:00:00Z"), dated), true);
    assert.equal(inOriginalWindow("partyRoyale", v1260, at("2020-05-21T12:00:00Z"), dated), true);
    assert.equal(ltmOn("operationPayload", v1260, dated, at("2020-05-21T12:00:00Z")), false, "Infiltration takes Payload's place on 12.60");
    assert.equal(ltmOn("operationPayload", v1250, dated, at("2020-05-21T12:00:00Z")), true, "12.50 keeps Payload");
  });
});

test("12.60's Operation: Infiltration card has Epic's tile; 12.50's Playlist_Infiltration (Grotto) has none", () => {
  const imageOn = (build, name) => contentPage(undefined, undefined, build).playlistinformation.playlist_info.playlists
    .find(({ playlist_name: playlistName }) => playlistName === name)?.image;
  assert.match(imageOn(v1260, "Playlist_Infiltration"), /\/12BR_Infiltration_PlaylistTile-1024x512-795e414e6a7e6b050d19c3ef3f226ae0ece00875\.jpg$/);
  assert.equal(imageOn(v1250, "Playlist_Infiltration"), undefined, "12.50's page had no Infiltration");
  // 12.50's tiles carry on.
  assert.match(imageOn(v1260, "Playlist_Papaya"), /\/EN_12PR_In-Game_Launch_ModeTile-1024x512-/);
  assert.match(imageOn(v1260, "Playlist_Uranium_P"), /\/12BR_Payload_PlaylistTile_1024x512-1024x512-/);
});

test("a 12.60 client's timeline serves GalPromo since 12.60's day", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Agency1260");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.60-CL-13315662", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    for (const { activeEvents } of timeline.body.channels["client-events"].states) {
      assert.equal(activeEvents.find(({ eventType }) => eventType === partyRoyaleStageCalendarEvent)?.activeSince, "2020-05-20T00:00:00.000Z");
    }
  } finally {
    backend.close();
  }
});

test("12.60's item shop history has Renegade Shadow's pack on 27 and 28 May 2020", () => {
  const history = JSON.parse(fs.readFileSync(new URL("../src/store/itemshop-season12.json", import.meta.url), "utf8"));
  assert.match(history.source, /12\.60 \(CL-13315662\) added 5 offers/);
  const days = history.days.filter((day) => Object.values(day).filter(Array.isArray).flat()
    .some(([templateId]) => templateId === "AthenaCharacter:cid_747_athena_commando_m_badegg")).map(({ date }) => date);
  assert.deepEqual(days, ["2020-05-27", "2020-05-28"]);
});

// Update v12.60's Kingsman vault (events/update1260.js): 12.60's DefaultGame.ini hotfix disables the Mantis game-feature plugin,
// whose loot is the Kingsman's; 12.50, where the Kingsman was live, keeps it.
test("12.60's DefaultGame.ini hotfix disables the Mantis plugin (the Kingsman vaulted); 12.50's doesn't", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Kingsman1260");
    const ini = async (version, cl) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
      headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`, Authorization: `bearer ${player.token}` } })).body;
    const section = "[/Script/FortniteGame.FortGameFeaturePluginManager]\r\n+DisabledPlugins=Mantis\r\n";
    assert.ok(String(await ini("12.60", v1260)).includes(section));
    assert.ok(!String(await ini("12.50", v1250)).includes("DisabledPlugins"));
  } finally {
    backend.close();
  }
});

// Epic's Homebase Status Reports of 31 March to 12 May 2020: each build's Event Store items from its own report on, to the store's end.
test("Save the World's stores from 12.30 to 12.60: the Easter and pirate heroes of the 3.31, 4.15, 4.29 and 5.12 reports, each from its own build", () => {
  const offered = (build, iso, storefront = eventStorefront) => withConfig(season12(),
    () => inBuild(build, () => eventStoreOffers(at(iso)))[storefront].map(({ templateId }) => lower(templateId)));
  const [v1230Early, v1230, v1240, v1241, v1221] = ["12493283", "12624643", "12837456", "12905909", "12353830"];
  const penny = "hero:hid_constructor_plasmadamage_easter_sr_t01";
  const raider = "hero:hid_commando_011_m_easter_sr_t01";
  const eagleEye = "hero:hid_outlander_026_bunnyoutlander_sr_t01";
  const hare = "hero:hid_ninja_027_bunnyninja_sr_t01";
  const eggLauncher = "schematic:sid_launcher_grenade_easter_sr_ore_t01";
  const luna = "hero:hid_commando_028_bunnybrawler_sr_t01";
  const blakebeard = "hero:hid_constructor_025_progressivepirateconstructor_sr_t01";
  const powderKeg = "schematic:sid_sniper_flintlock_bow_sr_ore_t01";
  const buccaneer = "hero:hid_commando_040_pirate_br_sr_t01";
  const hybrid = "hero:hid_ninja_026_reddragonninja_sr_t01";
  const seaWolf = "hero:hid_commando_041_pirate_02_br_sr_t01";
  const bundlebuss = "schematic:sid_assault_flintlock_sr_ore_t01";
  const freebooter = "hero:hid_ninja_038_male_ninja_pirate_sr_t01";
  const knightfire = "schematic:sid_sniper_medieval_bow_sr_ore_t01";

  assert.deepEqual(offered(v1230, "2020-04-03T12:00:00Z").length, 8, "12.00's to 12.21's items until 4 April");
  assert.deepEqual(offered(v1230, "2020-04-04T12:00:00Z"), [penny]);
  assert.deepEqual(offered(v1230Early, "2020-04-04T12:00:00Z"), [penny], "12.30's earlier CL plays on its data");
  assert.deepEqual(offered(v1221, "2020-04-04T12:00:00Z"), [], "12.21 has none of 12.30's");
  assert.deepEqual(offered(v1230, "2020-04-11T12:00:00Z"), [penny, raider, eagleEye]);
  assert.ok(offered(v1230, "2020-04-02T12:00:00Z", weeklyStorefront).includes(knightfire), "the 3.31 report's Knightfire week");
  assert.ok(!offered(v1230, "2020-04-09T12:00:00Z", weeklyStorefront).includes(knightfire));
  assert.ok(!offered(v1221, "2020-04-02T12:00:00Z", weeklyStorefront).includes(knightfire));
  assert.deepEqual(offered(v1230, "2020-04-18T12:00:00Z"), [penny, raider, eagleEye], "12.30 doesn't get 12.40's");
  assert.deepEqual(offered(v1240, "2020-04-18T12:00:00Z"), [penny, raider, eagleEye, hare, eggLauncher]);
  assert.deepEqual(offered(v1240, "2020-04-25T12:00:00Z"), [penny, raider, eagleEye, hare, eggLauncher], "Luna is 12.41's");
  assert.deepEqual(offered(v1241, "2020-04-25T12:00:00Z"), [penny, raider, eagleEye, hare, eggLauncher, luna]);
  const easter = [penny, raider, eagleEye, hare, eggLauncher, luna];
  assert.deepEqual(offered(v1241, "2020-05-16T12:00:00Z"), easter, "12.41 doesn't get 12.50's");
  assert.deepEqual(offered(v1250, "2020-05-02T12:00:00Z"), [...easter, blakebeard, powderKeg]);
  assert.deepEqual(offered(v1250, "2020-05-09T12:00:00Z"), [...easter, blakebeard, powderKeg, buccaneer]);
  assert.deepEqual(offered(v1250, "2020-05-16T12:00:00Z"), [...easter, blakebeard, powderKeg, buccaneer, hybrid]);
  assert.deepEqual(offered(v1250, "2020-05-30T12:00:00Z"), [...easter, blakebeard, powderKeg, buccaneer, hybrid], "12.50 doesn't get 12.60's");
  assert.deepEqual(offered(v1260, "2020-05-23T12:00:00Z"), [...easter, blakebeard, powderKeg, buccaneer, hybrid, seaWolf, bundlebuss]);
  assert.deepEqual(offered(v1260, "2020-06-16T12:00:00Z"), [...easter, blakebeard, powderKeg, buccaneer, hybrid, seaWolf, bundlebuss, freebooter],
    "all to the store's end, 17 June");
  const prices = withConfig(season12(), () => inBuild(v1260, () => eventStoreOffers(at("2020-06-16T12:00:00Z")))[eventStorefront]);
  const priceOf = (id) => prices.find(({ templateId }) => lower(templateId) === id).price;
  assert.deepEqual([priceOf(blakebeard), priceOf(seaWolf), priceOf(bundlebuss)], [3200, 2800, 1680], "a Mythic hero, a legendary hero, a legendary schematic");
});
