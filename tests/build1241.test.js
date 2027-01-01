import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { astronomicalChallengesFlagsNow, astronomicalChallengesStates, astronomicalStates } from "../src/events/astronomical.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { eventPlaylistLock } from "../src/events/eventplaylists.js";
import { activeEventFlags, blockbuster2018Phase1, configureEvents, deadpoolYachtCalendarEvent, lobbySeason11, lobbySeason12 } from "../src/events/events.js";
import { ltmModes, ltms } from "../src/events/ltms.js";
import { athenaChallengeSchedules, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { contentPage } from "../src/services/content/pages.js";
import { servePlaylistImage } from "../src/services/content/playlistimages.js";

// Fortnite 12.41 (CL-12905909, Update v12.41, 21 April 2020), Travis Scott's Astronomical, on its own data (gamedata/12905909).
const v1241 = "12905909";
const v1240 = "12837456";
const at = (iso) => new Date(iso);
const season12 = (dated = {}, extra = {}) => ({ mode: "auto", seasonStarts: { 12: "2020-02-20" }, datedFlags: sanitizeDatedFlags(dated), ...extra });
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const inRange = ([first, last], build) => Number(first) <= Number(build) && Number(build) <= Number(last);
const types = (iso, config = season12(), build = v1241) =>
  withConfig(config, () => (astronomicalStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());

test("12.41 is CL-12905909 on its own data, still Chapter 2 Season 2, with 12.40's Battle Pass", () => {
  assert.equal(versionOf(v1241), "12.41");
  assert.deepEqual(allowedBuildList(["12.41"]), [v1241]);
  assert.equal(dataBuild(v1241), v1241);
  assert.equal(dataBuild(v1240), v1240, "12.40 keeps its own data");
  assert.equal(releasedOn(v1241), Date.UTC(2020, 3, 21));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  assert.deepEqual(inBuild(v1241, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]),
    inBuild(v1240, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]));
  assert.equal(inBuild(v1241, athenaChallengeSchedules).season12_jerky_schedule.eventName, "EventFlag.LTE_JerkyChallenges");
  assert.equal(inBuild(v1240, athenaChallengeSchedules).season12_jerky_schedule, undefined);
});

test("12.41 carries 12.40's lobbies, Blockbuster, playlists and the Chapter 2 intro", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1241);
    for (const flag of [lobbySeason11, lobbySeason12, deadpoolYachtCalendarEvent, blockbuster2018Phase1]) assert.ok(flags.includes(flag), flag);
  });
  assert.ok(apolloIntroBuilds.includes(Number(v1241)));
  assert.deepEqual(buildPlaylists[v1241], buildPlaylists[v1240]);
  const ltm = (id) => ltms.find((entry) => entry.id === id);
  for (const id of ["teamRumbleSeason12", "arenaSolo", "creative", "battleLab", "operationDropzone", "operationKnockout", "operationKnockoutDuos"]) {
    assert.ok(inRange(ltm(id).builds, v1241), id);
  }
  for (const card of ["season11Lobby", "season12", "deadpoolYacht1230", "dungeons2020", "blockbuster2020", "spyGames1221"]) {
    assert.equal(eventCard(card).ranges.at(-1)[1], ({ season11Lobby: 15987165, dungeons2020: 13649278, blockbuster2020: 13649278 })[card] ?? 13498980, card,
      "12.50 to 12.61 carry them on (the lobby to 14.00, Save the World's two events to 13.00)");
  }
});

test("Astronomical on 12.41: Epic's five shows, the hologram's countdowns, JLL from 30 minutes before each, JCDCN01 plays each show", () => {
  assert.deepEqual(datedEvent("astronomical1241").steps.filter(({ id }) => id.startsWith("show")).map(({ id }) => id),
    ["show1", "show2", "show3", "show4", "show5"]);
  assert.deepEqual(types("2020-04-21T12:00:00Z"), []);
  assert.deepEqual(types("2020-04-22T12:00:00Z"), ["JCD01", "JH01", "JS01"]);
  assert.deepEqual(types("2020-04-23T22:40:00Z"), ["JCD01", "JH01", "JLL", "JS03"]);
  assert.deepEqual(types("2020-04-23T23:05:00Z"), ["JCDCN01", "JCH01", "JH01", "JLL", "JS03"]);
  assert.deepEqual(types("2020-04-24T08:00:00Z"), ["JCD01", "JCD02", "JH01", "JS03"]);
  assert.deepEqual(types("2020-04-24T14:05:00Z"), ["JCDCN01", "JCH01", "JCH02", "JH01", "JLL", "JS03"]);
  assert.deepEqual(types("2020-04-25T22:05:00Z"), ["JCDCN01", "JCH01", "JCH05", "JH01", "JLL", "JS03"]);
  assert.deepEqual(types("2020-04-25T22:10:00Z"), ["JH01", "JS03"], "the stage and the heads stay");
  assert.deepEqual(types("2020-04-23T23:05:00Z", season12(), v1240), [], "12.40 hasn't it");
  assert.deepEqual(types("2020-04-23T23:05:00Z", season12({ astronomical1241: { mode: "off" } })), []);
  const show = withConfig(season12(), () => astronomicalStates(at("2020-04-23T23:05:00Z"), v1241))[0].events.find(({ eventType }) => eventType === "JCDCN01");
  assert.deepEqual([show.activeSince, show.activeUntil], ["2020-04-23T23:00:00.000Z", "2020-04-23T23:10:00.000Z"],
    "BP_Jerky_Scripting's StartEvent times a late join from JCDCN01's start; LastSecondToJoin is 500 s");
  const lead = withConfig(season12(), () => astronomicalStates(at("2020-04-23T22:55:00Z"), v1241))[0].events.find(({ eventType }) => eventType === "JCD01");
  assert.equal(lead.activeUntil, "2020-04-23T23:00:00.000Z", "the lead-up ends at the show's start");
  const card = eventCard("astronomical1241");
  assert.deepEqual([card.ranges, card.key, card.nowLeadSeconds, card.soonLeadSeconds], [[[12905909, 12905909]], "show1", undefined, 300]);
});

test("Astronomical's stage and Astro heads on 12.41: one JS phase at a time, JS03 (the finished stage) through the shows, JH01 the heads (CoreV2 #1142, #1151)", () => {
  const stage = (iso, config = season12()) => types(iso, config).filter((type) => /^J[SH]0/.test(type));
  assert.deepEqual(stage("2020-04-21T12:00:00Z"), []);
  assert.deepEqual(stage("2020-04-21T15:00:00Z"), ["JH01", "JS01"]);
  assert.deepEqual(stage("2020-04-22T15:00:00Z"), ["JH01", "JS02"], "BP_CalendarDynamicPOISelect loads the first name on: never two");
  assert.deepEqual(stage("2020-04-23T15:00:00Z"), ["JH01", "JS03"]);
  assert.deepEqual(stage("2020-06-01T12:00:00Z"), ["JH01", "JS03"]);
  assert.deepEqual(types("2020-04-23T15:00:00Z", season12(), v1240), [], "12.40 hasn't it");
  const schedule = shiftedDatedSchedule(datedEvent("astronomical1241"), { startAt: "2026-12-14T20:00:00.000Z" });
  assert.deepEqual(stage("2026-12-14T19:59:00Z", season12({ astronomical1241: { mode: "custom", schedule } })), ["JH01", "JS03"],
    "Start now: the stage is up before the show, whose sequence turns it off and on");
});

test("Astronomical's playlist alone in the lobby around each show; Start now moves the shows", () => {
  withConfig(season12(), () => {
    assert.equal(eventPlaylistLock(v1241, {}, at("2020-04-23T22:20:00Z")), null);
    assert.equal(eventPlaylistLock(v1241, {}, at("2020-04-23T22:31:00Z"))?.ltm, "astronomical");
    assert.equal(eventPlaylistLock(v1241, {}, at("2020-04-23T23:09:00Z"))?.ltm, "astronomical");
    assert.equal(eventPlaylistLock(v1241, {}, at("2020-04-24T08:00:00Z")), null, "between shows the lobby is as before");
    assert.equal(eventPlaylistLock(v1240, {}, at("2020-04-23T23:05:00Z")), null);
  });
  const astronomical = ltms.find(({ id }) => id === "astronomical");
  assert.deepEqual([astronomical.playlistName, astronomical.playlistId, astronomical.builds], ["Playlist_Music_High", 323, [12905909, 12905909]]);
  const schedule = shiftedDatedSchedule(datedEvent("astronomical1241"), { startAt: "2026-12-14T20:00:00.000Z" });
  const live = season12({ astronomical1241: { mode: "custom", schedule } });
  assert.deepEqual(types("2026-12-14T19:58:00Z", live), ["JCD01", "JH01", "JLL", "JS03"]);
  assert.deepEqual(types("2026-12-14T20:01:00Z", live), ["JCDCN01", "JCH01", "JH01", "JLL", "JS03"]);
  assert.deepEqual(types("2026-12-14T20:11:00Z", live), ["JCD01", "JCD02", "JH01", "JS03"], "after the show, the countdown to the next");
  withConfig(live, () => {
    assert.equal(eventPlaylistLock(v1241, {}, at("2026-12-14T19:31:00Z"))?.ltm, "astronomical");
    const modes = ltmModes(v1241, { matchmakingModes: { solo: true } }, at("2026-12-14T20:01:00Z"));
    assert.deepEqual([modes.astronomical, modes.solo], [true, false]);
  });
});

test("The Astronomical challenges on 12.41 from 21 April 2020 to the season's end, by dates or the switch", () => {
  const flags = (iso, config = season12(), build = v1241) => withConfig(config, () => astronomicalChallengesFlagsNow(at(iso), build).sort());
  const both = ["CalendarEvent_Season12_JerkyChallenges", "EventFlag.LTE_JerkyChallenges"];
  assert.deepEqual(flags("2020-04-21T12:00:00Z"), []);
  assert.deepEqual(flags("2020-04-22T12:00:00Z"), both);
  assert.deepEqual(flags("2020-06-10T12:00:00Z"), both);
  assert.deepEqual(flags("2020-04-22T12:00:00Z", season12(), v1240), [], "12.40's paks have none");
  assert.deepEqual(flags("2020-04-22T12:00:00Z", season12({ astronomicalChallenges1241: { mode: "off" } })), []);
  assert.deepEqual(withConfig(season12({}, { season4Flags: { overrides: { "EventFlag.LTE_JerkyChallenges": "off" } } }),
    () => (astronomicalChallengesStates(at("2020-04-22T12:00:00Z"), v1241)[0]?.events ?? []).map(({ eventType }) => eventType)), ["CalendarEvent_Season12_JerkyChallenges"],
    "the switch off takes the schedule's own flag away");
});

test("12.41's lobby card for Astronomical is Epic's page's: its tile, LIVE EVENT, Travis Scott's Astronomical and its description (Core-Backend #569)", () => {
  const entry = (build, name = "Playlist_Music_High") => contentPage(undefined, undefined, build).playlistinformation.playlist_info.playlists
    .find(({ playlist_name: playlistName }) => playlistName === name);
  const astronomical = entry(v1241);
  assert.match(astronomical.image, /\/content\/api\/playlist-images\/12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0\.jpg$/);
  assert.equal(astronomical.violator, "LIVE EVENT");
  assert.equal(astronomical.display_name, "Travis Scott’s Astronomical", "12.41's own UIDisplayName is the code name Jerky");
  assert.equal(astronomical.description, "Drop into Sweaty Sands for the ride of your life. (Photosensitivity Warning)");
  assert.equal(astronomical.special_border, "None");
  const earlier = entry(v1240);
  assert.match(earlier.image, /10BR_In-Game_Farewell_ModeTile-1024x512/, "12.40 keeps the page it had");
  assert.equal(earlier.violator, "LIVE EVENT!");
  assert.equal(earlier.display_name, undefined);
  assert.equal(entry("9380822").display_name, undefined, "10.40's The End keeps its card");
  let status = 200;
  let body;
  servePlaylistImage({ params: { name: "12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0.jpg" } },
    { setHeader() {}, status(code) { status = code; return this; }, end() {}, send(data) { body = data; } });
  assert.equal(status, 200);
  assert.equal(body.length, 144965, "the tile is served from the backend");
});
