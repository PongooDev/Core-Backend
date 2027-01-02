import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { astronomicalChallengesFlagsNow } from "../src/events/astronomical.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { eventPlaylistLock } from "../src/events/eventplaylists.js";
import { curveRowHotfixLine } from "../src/events/contentupdates.js";
import { activeEventFlags, blockbuster2018Phase1, configureEvents, deadpoolYachtCalendarEvent, lobbySeason11, lobbySeason12,
  partyRoyaleStageCalendarEvent } from "../src/events/events.js";
import { ltmFrontEndPlaylists, ltmModes, ltmOn, ltms } from "../src/events/ltms.js";
import { stormTheAgencyFlagsNow } from "../src/events/stormtheagency.js";
import { theDeviceRows, theDeviceStates } from "../src/events/thedevice.js";
import { update1260PluginSection } from "../src/events/update1260.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { contentPage } from "../src/services/content/pages.js";
import { eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 12.61 (CL-13498980, Update v12.61, 26 May 2020), Storm the Agency's day and The Device, on its own data
// (gamedata/13498980).
const v1261 = "13498980";
const v1260 = "13315662";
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
const types = (iso, config = season12(), build = v1261) =>
  withConfig(config, () => (theDeviceStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());

test("12.61 is CL-13498980 on its own data, Chapter 2 Season 2's last build, with 12.60's Battle Pass", () => {
  assert.equal(versionOf(v1261), "12.61");
  assert.deepEqual(allowedBuildList(["12.61"]), [v1261]);
  assert.equal(dataBuild(v1261), v1261);
  assert.equal(dataBuild(v1260), v1260, "12.60 keeps its own data");
  assert.equal(releasedOn(v1261), Date.UTC(2020, 4, 26));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  assert.deepEqual(inBuild(v1261, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]),
    inBuild(v1260, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]));
  const cosmetics = inBuild(v1261, () => Object.keys(athenaCosmetics()).map(lower));
  for (const id of ["athenacharacter:cid_750_athena_commando_m_hurricane", "athenadance:eid_artgiant",
    "athenacharacter:cid_756_athena_commando_m_jonesyagent", "athenaglider:glider_id_208_badeggmale"]) assert.ok(cosmetics.includes(id), id);
  assert.ok(!inBuild(v1260, () => Object.keys(athenaCosmetics()).map(lower)).includes("athenadance:eid_artgiant"));
});

test("12.61 carries 12.60's lobbies, Save the World events, playlists, LTMs, the intro, Storm the Agency and the Kingsman's vault", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1261);
    for (const flag of [lobbySeason11, lobbySeason12, deadpoolYachtCalendarEvent, blockbuster2018Phase1, partyRoyaleStageCalendarEvent]) {
      assert.ok(flags.includes(flag), flag);
    }
  });
  assert.ok(apolloIntroBuilds.includes(Number(v1261)));
  assert.deepEqual(buildPlaylists[v1261], buildPlaylists[v1260]);
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout",
    "operationKnockoutDuos", "operationPayload", "operationInfiltration", "partyRoyale", "tournamentS12Solo"]) {
    assert.ok(inRange(ltm(id).builds, v1261), id);
  }
  for (const card of ["season11Lobby", "season12", "deadpoolYacht1230", "partyRoyaleStage1250", "donutShop", "dungeons2020", "blockbuster2020",
    "spyGames1221", "astronomicalChallenges1241", "stormTheAgency1260"]) {
    assert.equal(eventCard(card).ranges.at(-1)[1], ({ season11Lobby: 16218553, partyRoyaleStage1250: 16218553, dungeons2020: 13649278, blockbuster2020: 13649278 })[card]
      ?? Number(v1261), card);
  }
  assert.deepEqual(withConfig(season12(), () => astronomicalChallengesFlagsNow(at("2020-05-27T12:00:00Z"), v1261).sort()),
    ["CalendarEvent_Season12_JerkyChallenges", "EventFlag.LTE_JerkyChallenges"]);
  assert.deepEqual(withConfig(season12(), () => stormTheAgencyFlagsNow(at("2020-05-27T12:00:00Z"), v1261).sort()),
    ["CalendarEvent_Season12_StormTheAgency", "EventFlag.LTE_StormTheAgency"]);
  assert.equal(inBuild(v1261, athenaChallengeSchedules).season12_schedule_event_stormtheagency.eventName, "EventFlag.LTE_StormTheAgency");
  const settings = { matchmakingModes: {} };
  for (const id of ["operationInfiltration", "partyRoyale"]) assert.equal(ltmOn(id, v1261, settings, at("2020-05-27T12:00:00Z")), true, id);
  assert.match(update1260PluginSection(v1261), /\+DisabledPlugins=Mantis/);
  assert.match(update1260PluginSection(v1260), /\+DisabledPlugins=Mantis/);
  assert.equal(update1260PluginSection("13137020"), "", "12.50 keeps the Kingsman");
});

test("The Device on 12.61: the lobby's cables, the device's stages and the countdowns before it, FSCN01 plays Epic's one show, AgnSwp_PE and FLA02 after", () => {
  assert.deepEqual(datedEvent("theDevice1261").steps.map(({ id }) => id), ["cables1", "cables2", "cables3", "stages", "countdown", "level", "show", "after"]);
  const cables = ["FEC01", "FEC02", "FEC03"];
  assert.deepEqual(types("2020-05-08T13:59:00Z"), []);
  assert.deepEqual(types("2020-05-10T12:00:00Z"), ["FEC01", "FLA01"], "the first cables in the Battle Pass tab, the device charging");
  assert.deepEqual(types("2020-05-18T12:00:00Z"), ["FEC01", "FEC02", "FLA01"]);
  assert.deepEqual(types("2020-05-19T15:00:00Z"), [...cables, "FLA01"], "phase 3: the Play tab and Midas' room");
  assert.deepEqual(types("2020-06-01T12:00:00Z"), ["FCD01", ...cables, "FLA01", "FLCD01"]);
  assert.deepEqual(types("2020-06-15T17:40:00Z"), ["FCD01", ...cables, "FLA01", "FLCD01", "FLL01"]);
  assert.deepEqual(types("2020-06-15T18:05:00Z"), ["FCH01", ...cables, "FLL01", "FSCN01"]);
  assert.deepEqual(types("2020-06-15T18:10:00Z"), ["AgnSwp_PE", ...cables, "FLA02", "FSGA01"], "the destroyed Agency and the spent device from the show's end");
  assert.deepEqual(types("2020-06-16T12:00:00Z"), ["AgnSwp_PE", ...cables, "FLA02", "FSGA01"], "the water storm (FSGA01) with them");
  // The device picks its stage from FLA01's window: from the first cables to the show.
  const stages = withConfig(season12(), () => theDeviceStates(at("2020-06-01T12:00:00Z"), v1261))[0].events.find(({ eventType }) => eventType === "FLA01");
  assert.deepEqual([stages.activeSince, stages.activeUntil], ["2020-05-08T14:00:00.000Z", "2020-06-15T18:00:00.000Z"]);
  // 12.60's paks have the lobby's part, not the event's (no Fritter plugin, no BP_Calendar_Agency).
  assert.deepEqual(types("2020-06-01T12:00:00Z", season12(), v1260), ["FCD01", ...cables, "FLA01", "FLCD01"]);
  assert.deepEqual(types("2020-06-15T18:05:00Z", season12(), v1260), cables, "12.60 hasn't the Fritter plugin");
  assert.deepEqual(types("2020-06-16T12:00:00Z", season12(), v1260), [...cables, "FLA02"]);
  assert.deepEqual(types("2020-06-01T12:00:00Z", season12(), "13137020"), [], "12.50 isn't served it");
  assert.deepEqual(types("2020-06-15T18:05:00Z", season12({ theDevice1261: { mode: "off" } })), []);
  const show = withConfig(season12(), () => theDeviceStates(at("2020-06-15T18:05:00Z"), v1261))[0].events.find(({ eventType }) => eventType === "FSCN01");
  assert.deepEqual([show.activeSince, show.activeUntil], ["2020-06-15T18:00:00.000Z", "2020-06-15T18:08:05.500Z"], "BP_Fritter_Script's 485.5 s");
  const level = withConfig(season12(), () => theDeviceStates(at("2020-06-15T18:05:00Z"), v1261))[0].events.find(({ eventType }) => eventType === "FLL01");
  assert.equal(level.activeUntil, "2020-06-15T18:09:53.500Z", "the bus's 48 s and the 60 s back to the menu on");
  const lead = withConfig(season12(), () => theDeviceStates(at("2020-06-15T17:55:00Z"), v1261))[0].events.find(({ eventType }) => eventType === "FCD01");
  assert.equal(lead.activeUntil, "2020-06-15T18:00:00.000Z", "the lead-up ends at the show's start");
  const card = eventCard("theDevice1261");
  assert.deepEqual([card.ranges, card.key], [[[13315662, 13498980]], "show"]);
});

test("The Device's playlist alone in the lobby from 30 minutes before the show; Start now moves it", () => {
  withConfig(season12(), () => {
    assert.equal(eventPlaylistLock(v1261, {}, at("2020-06-15T17:20:00Z")), null);
    assert.equal(eventPlaylistLock(v1261, {}, at("2020-06-15T17:31:00Z"))?.ltm, "theDevice");
    assert.equal(eventPlaylistLock(v1261, {}, at("2020-06-15T18:08:05Z"))?.ltm, "theDevice");
    assert.equal(eventPlaylistLock(v1261, {}, at("2020-06-15T18:08:06Z")), null, "the lock ends with the show's 485.5 s");
    // The event's playlist is offered only while its event runs: after the show the lobby lists the normal modes alone.
    const settings = { matchmakingModes: {} };
    assert.equal(ltmOn("theDevice", v1261, settings, at("2020-06-15T17:20:00Z")), false);
    assert.equal(ltmOn("theDevice", v1261, settings, at("2020-06-15T18:00:00Z")), true);
    assert.equal(ltmOn("theDevice", v1261, settings, at("2020-06-15T18:08:06Z")), false);
    assert.equal(ltmOn("theDevice", v1261, { ...settings, lockEventPlaylists: false }, at("2020-06-15T18:00:00Z")), true, "beside the others without the lock");
    assert.equal(ltmOn("theDevice", v1261, { ...settings, lockEventPlaylists: false }, at("2020-06-16T12:00:00Z")), false);
    assert.ok(!ltmFrontEndPlaylists(v1261, settings, at("2020-06-15T18:08:06Z")).some(({ name, enabled }) => name === "Playlist_Fritter_40" && enabled));
    assert.equal(eventPlaylistLock(v1260, {}, at("2020-06-15T18:05:00Z")), null);
  });
  const device = ltm("theDevice");
  assert.deepEqual([device.playlistName, device.playlistId, device.builds], ["Playlist_Fritter_40", 323, [13498980, 13498980]]);
  const schedule = shiftedDatedSchedule(datedEvent("theDevice1261"), { startAt: "2026-12-14T20:00:00.000Z" });
  const live = season12({ theDevice1261: { mode: "custom", schedule } });
  assert.deepEqual(types("2026-12-14T19:58:00Z", live), ["FCD01", "FEC01", "FEC02", "FEC03", "FLA01", "FLCD01", "FLL01"]);
  assert.deepEqual(types("2026-12-14T20:01:00Z", live), ["FCH01", "FEC01", "FEC02", "FEC03", "FLL01", "FSCN01"]);
  assert.deepEqual(types("2026-12-14T20:08:30Z", live), ["AgnSwp_PE", "FEC01", "FEC02", "FEC03", "FLA02", "FLL01", "FSGA01"], "the level stays for the show's match to end");
  assert.deepEqual(types("2026-12-14T20:11:00Z", live), ["AgnSwp_PE", "FEC01", "FEC02", "FEC03", "FLA02", "FSGA01"]);
  withConfig(live, () => {
    assert.equal(eventPlaylistLock(v1261, {}, at("2026-12-14T19:31:00Z"))?.ltm, "theDevice");
    const modes = ltmModes(v1261, { matchmakingModes: { solo: true } }, at("2026-12-14T20:01:00Z"));
    assert.deepEqual([modes.theDevice, modes.solo], [true, false]);
  });
});

test("12.61's lobby card for The Device is Epic's page's: its tile, LIVE EVENT and The Device", () => {
  const entry = (build, name) => contentPage(undefined, undefined, build).playlistinformation.playlist_info.playlists
    .find(({ playlist_name: playlistName }) => playlistName === name);
  const device = entry(v1261, "Playlist_Fritter_40");
  assert.match(device.image, /\/12BR_In-Game_Fritter_PlaylistTile_ModeTile-2-1024x512-7018ebb7618041fdd21160e03e150f92cd8226dc\.jpg$/);
  assert.equal(device.violator, "LIVE EVENT");
  assert.equal(device.display_name, "The Device");
  assert.equal(entry(v1260, "Playlist_Fritter_40"), undefined, "12.60 has no Fritter playlist");
  assert.match(entry(v1261, "Playlist_Infiltration").image, /\/12BR_Infiltration_PlaylistTile-1024x512-/, "12.60's tiles carry on");
});

test("12.61's item shop history adds the Toosie Slide and Cyclo", () => {
  const history = JSON.parse(fs.readFileSync(new URL("../src/store/itemshop-season12.json", import.meta.url), "utf8"));
  assert.match(history.source, /12\.61 \(CL-13498980\) added 5 offers/);
  const daysOf = (id) => history.days.filter((day) => Object.values(day).filter(Array.isArray).flat()
    .some(([templateId]) => templateId === id)).map(({ date }) => date);
  assert.deepEqual(daysOf("AthenaDance:eid_artgiant"), ["2020-05-30", "2020-05-31", "2020-06-01"]);
  assert.deepEqual(daysOf("AthenaCharacter:cid_750_athena_commando_m_hurricane"), ["2020-06-14", "2020-06-15"]);
});

// Epic's Homebase Status Report of 5 June 2020: Diecast Jonesy and Chromium Ramirez from 5 June 8 PM ET, the Bowler from 12 June.
test("Save the World's Event Store on 12.61: the 6.5 report's Diecast Jonesy, Chromium Ramirez and the Bowler, not on 12.60", () => {
  const offered = (build, iso) => withConfig(season12(),
    () => inBuild(build, () => eventStoreOffers(at(iso)))[eventStorefront].map(({ templateId }) => lower(templateId)));
  const diecast = "hero:hid_commando_015_m_v1_blockbuster_sr_t01";
  const chromium = "hero:hid_commando_015_f_v1_blockbuster_sr_t01";
  const bowler = "schematic:sid_launcher_flintlock_sr_ore_t01";
  const freebooter = "hero:hid_ninja_038_male_ninja_pirate_sr_t01";
  assert.ok(!offered(v1261, "2020-06-05T12:00:00Z").includes(diecast));
  const june6 = offered(v1261, "2020-06-06T12:00:00Z");
  for (const id of [freebooter, diecast, chromium]) assert.ok(june6.includes(id), id);
  assert.ok(!june6.includes(bowler), "the Bowler is from 13 June");
  assert.ok(offered(v1261, "2020-06-13T12:00:00Z").includes(bowler));
  const on1260 = offered(v1260, "2020-06-16T12:00:00Z");
  for (const id of [diecast, chromium, bowler]) assert.ok(!on1260.includes(id), `12.60 doesn't sell ${id}`);
  assert.ok(on1260.includes(freebooter));
  const prices = withConfig(season12(), () => inBuild(v1261, () => eventStoreOffers(at("2020-06-16T12:00:00Z")))[eventStorefront]);
  const priceOf = (id) => prices.find(({ templateId }) => lower(templateId) === id).price;
  assert.deepEqual([priceOf(diecast), priceOf(chromium), priceOf(bowler)], [2800, 2800, 1680]);
});

test("a 12.61 client's timeline, stats proxy route and DefaultGame.ini hotfix (the Kingsman vaulted) answer", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Device1261");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.61-CL-13498980", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const stats = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `/statsproxy/api/statsv2/account/${player.accountId}`, headers });
    assert.equal(stats.status, 200);
    const ini = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini", headers });
    assert.ok(String(ini.body).includes("[/Script/FortniteGame.FortGameFeaturePluginManager]\r\n+DisabledPlugins=Mantis\r\n"));
    assert.ok(String(ini.body).includes("+CurveTable=/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData;RowUpdate;Default.Bud.SpawnManager.MaxSpawnCount;0;1\r\n"), "Bud the Mushroom on");
  } finally {
    backend.close();
  }
});

test("a ticket for The Device's playlist is taken while its show is on and refused after it; Start now begins it at once, Start in 5 minutes after 5 minutes", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Device1261b");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.61-CL-13498980", Authorization: `bearer ${player.token}` };
    const ticket = (playlist) => send({ host: "127.0.0.1", port: backend.port, method: "GET", headers,
      path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=13498980:0:NAE:${playlist}&player.platform=Windows` });
    const disabled = "errors.com.epicgames.fortnite.matchmaking_disabled";
    let show;
    for (const [mode, seconds] of [["now", 0], ["soon", 300]]) {
      const before = Date.now();
      assert.equal((await post(backend.port, "/admin/api/events/schedule", null, { event: "theDevice1261", mode })).status, 200);
      const status = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/admin/api/events/overview" });
      show = status.body.datedFlags.events.find(({ id }) => id === "theDevice1261").schedule.find(({ step }) => step === "show");
      const lead = Date.parse(show.startAt) - before;
      assert.ok(lead >= seconds * 1000 - 1000 && lead <= seconds * 1000 + 10000, `${mode}: the show after ${lead} ms`);
    }
    assert.notEqual((await ticket("playlist_fritter_40")).body?.errorCode, disabled, "taken in the lock");
    // The lobby asks again for the timeline by the show's next boundary, so it hears of the show's end in time.
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers, path: "/fortnite/api/calendar/v1/timeline" });
    assert.ok(Date.parse(timeline.body.channels["client-events"].cacheExpire) <= Date.parse(show.startAt) + 485500, timeline.body.channels["client-events"].cacheExpire);
    assert.equal((await ticket("playlist_defaultsolo")).body?.errorCode, disabled, "the event's playlist alone");
    // The show 20 minutes ago: over (485.5 s), the lobby back to the normal modes.
    const past = new Date(Date.now() - 20 * 60000).toISOString();
    assert.equal((await post(backend.port, "/admin/api/events/schedule", null, { event: "theDevice1261", mode: "custom", startAt: past })).status, 200);
    const refused = await ticket("playlist_fritter_40");
    assert.deepEqual([refused.status, refused.body.errorCode], [400, disabled]);
    assert.notEqual((await ticket("playlist_defaultsolo")).body?.errorCode, disabled);
    const game = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers, path: "/fortnite/api/cloudstorage/system/DefaultGame.ini" });
    assert.ok(String(game.body).includes("+CurveTable=/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData;RowUpdate;Default.FactionPOI.Agency;0;0\r\n"),
      "the destroyed Agency's booths and chests Shadow's");
  } finally {
    backend.close();
  }
});

test("🟡 the destroyed Agency's booths and faction chests are Shadow's: Default.FactionPOI.Agency hotfixed to 0 while AgnSwp_PE is on, 12.61 only", () => {
  withConfig(season12(), () => {
    const row = [{ table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.FactionPOI.Agency", column: "0", value: 0 }];
    assert.deepEqual(theDeviceRows(v1261, at("2020-06-15T18:05:00Z")), [], "Ghost's before the show's end");
    assert.deepEqual(theDeviceRows(v1261, at("2020-06-15T18:08:06Z")), row);
    assert.deepEqual(theDeviceRows(v1261, at("2020-06-16T12:00:00Z")), row);
    assert.deepEqual(theDeviceRows(v1260, at("2020-06-16T12:00:00Z")), [], "12.60 has no destroyed Agency");
    assert.equal(curveRowHotfixLine(row[0]), "+CurveTable=/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData;RowUpdate;Default.FactionPOI.Agency;0;0");
  });
});
