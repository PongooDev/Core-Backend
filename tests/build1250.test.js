import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { astronomicalChallengesFlagsNow, astronomicalStates } from "../src/events/astronomical.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { activeEventFlags, blockbuster2018Phase1, configureEvents, deadpoolYachtCalendarEvent, lobbySeason11, lobbySeason12,
  partyRoyaleStageCalendarEvent, partyRoyaleStageSince } from "../src/events/events.js";
import { galileoChallengesFlagsNow, galileoLootRows, starWarsDayLootWeights, starWarsDayStates } from "../src/events/galileo2019.js";
import { inOriginalWindow, ltmFrontEndPlaylists, ltmOn, ltms } from "../src/events/ltms.js";
import { athenaChallengeSchedules, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { noBotModes } from "../src/matchmaking/botmodes.js";
import { contentPage } from "../src/services/content/pages.js";
import { playlistInformationFor } from "../src/services/content/playlistimages.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 12.50 (CL-13137020, Update v12.50, 29 April 2020), Party Royale and Operation: Payload, on its own data (gamedata/13137020).
const v1250 = "13137020";
const v1241 = "12905909";
const at = (iso) => new Date(iso);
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

test("12.50 is CL-13137020 on its own data, with 12.41's Battle Pass", () => {
  assert.equal(versionOf(v1250), "12.50");
  assert.deepEqual(allowedBuildList(["12.50"]), [v1250]);
  assert.equal(dataBuild(v1250), v1250);
  assert.equal(dataBuild(v1241), v1241, "12.41 keeps its own data");
  assert.equal(releasedOn(v1250), Date.UTC(2020, 3, 29));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  assert.deepEqual(inBuild(v1250, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]),
    inBuild(v1241, () => [athenaSeason().seasonNumber, athenaSeason().battlePassOfferId]));
});

test("12.50's Location Domination weeks follow the season's ten (days 73 and 87), and 12.41 hasn't them", () => {
  const bundles = (build) => inBuild(build, athenaChallengeSchedules).season12_mission_schedule.bundles;
  const domination = bundles(v1250).filter(({ bundle }) => bundle.startsWith("missionbundle_s12_locationdomination"));
  assert.deepEqual(domination.map(({ bundle, unlockType, unlockValue }) => [bundle, unlockType, unlockValue]), [
    ["missionbundle_s12_locationdomination_01", "DaysSinceEventStart", 73],
    ["missionbundle_s12_locationdomination_02", "DaysSinceEventStart", 87]]);
  assert.equal(bundles(v1241).some(({ bundle }) => bundle.includes("locationdomination")), false);
});

test("12.50 carries 12.41's lobbies, Blockbuster, playlists, the Chapter 2 intro and the Astronomical challenges, not its show", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1250);
    for (const flag of [lobbySeason11, lobbySeason12, deadpoolYachtCalendarEvent, blockbuster2018Phase1]) assert.ok(flags.includes(flag), flag);
  });
  assert.ok(apolloIntroBuilds.includes(Number(v1250)));
  assert.deepEqual(buildPlaylists[v1250], buildPlaylists[v1241]);
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout",
    "operationKnockoutDuos", "tournamentS12Solo"]) {
    assert.ok(inRange(ltm(id).builds, v1250), id);
  }
  assert.equal(inRange(ltm("astronomical").builds, v1250), false, "BP_Jerky_Loader and BP_Jerky_Scripting are gone from 12.50's paks");
  for (const card of ["season11Lobby", "season12", "deadpoolYacht1230", "donutShop", "dungeons2020", "blockbuster2020", "spyGames1221",
    "astronomicalChallenges1241"]) {
    assert.ok(inRange(eventCard(card).ranges.at(-1), v1250), card);
  }
  assert.deepEqual(eventCard("astronomical1241").ranges, [[12905909, 12905909]]);
  assert.deepEqual(withConfig(season12(), () => astronomicalStates(at("2020-04-23T23:05:00Z"), v1250)), []);
  assert.deepEqual(withConfig(season12(), () => astronomicalChallengesFlagsNow(at("2020-05-01T12:00:00Z"), v1250).sort()),
    ["CalendarEvent_Season12_JerkyChallenges", "EventFlag.LTE_JerkyChallenges"]);
});

test("12.50's calendar has GalPromo (Party Royale's main stage screen plays while it is on); 12.41's doesn't", () => {
  withConfig({ mode: "auto" }, () => {
    assert.equal(partyRoyaleStageCalendarEvent, "GalPromo");
    assert.ok(activeEventFlags(v1250).includes(partyRoyaleStageCalendarEvent));
    assert.ok(!activeEventFlags(v1241).includes(partyRoyaleStageCalendarEvent));
  });
  assert.deepEqual(eventCard("partyRoyaleStage1250").ranges, [[13137020, 14643651]], "on to 14.50");
});

test("12.50's timeline serves GalPromo with an activeSince the stage screen can time its plays from", async () => {
  assert.equal(partyRoyaleStageSince(v1250), "2020-04-29T00:00:00.000Z");
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PartyRoyale1250");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.50-CL-13137020", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    for (const { activeEvents, state } of timeline.body.channels["client-events"].states) {
      const stage = activeEvents.find(({ eventType }) => eventType === partyRoyaleStageCalendarEvent);
      assert.equal(stage.activeSince, "2020-04-29T00:00:00.000Z");
      // The screen's Fraction(minutes since / 0.33) casts the quotient to int32: it has to fit.
      assert.ok((Date.now() - Date.parse(stage.activeSince)) / 60000 / 0.33 < 2 ** 31);
      // Season 12's own event began on the seasonBegin the weeks count from (profiles/challenges.js seasonEventStart); the other
      // always-on flags keep their shape.
      assert.equal(activeEvents.find(({ eventType }) => eventType === lobbySeason12).activeSince, state.seasonBegin);
      assert.ok(!("activeSince" in activeEvents.find(({ eventType }) => eventType === lobbySeason11)));
    }
  } finally {
    backend.close();
  }
});

test("12.50's Party Royale and Operation: Payload: the assets' ids and teams, on by default, in the lobby list, from 29 April 2020", () => {
  const party = ltm("partyRoyale");
  assert.deepEqual([party.playlistName, party.playlistId, party.builds, party.playlistTeams, party.limitedTime],
    ["Playlist_Papaya", 288, [13137020, 14643651], { maxTeamCount: 1, maxTeamSize: 48, maxSquadSize: 4 }, false]);
  const payload = ltm("operationPayload");
  assert.deepEqual([payload.playlistName, payload.playlistId, payload.playlistTag, payload.playlistTeams],
    ["Playlist_Uranium_P", 888, "Athena.Playlist.Spygames", { maxTeamCount: 2, maxTeamSize: 8, maxSquadSize: 4 }]);
  assert.ok(noBotModes.has("partyRoyale"), "Party Royale takes no player bots");
  const settings = { matchmakingModes: {} };
  for (const id of ["partyRoyale", "operationPayload"]) assert.equal(ltmOn(id, v1250, settings, at("2020-05-01T12:00:00Z")), true, id);
  const listed = ltmFrontEndPlaylists(v1250, settings, at("2020-05-01T12:00:00Z"));
  for (const name of ["Playlist_Papaya", "Playlist_Uranium_P"]) assert.equal(listed.find((entry) => entry.name === name)?.enabled, true, name);
  withConfig(season12(), () => {
    const dated = { ltmOriginalDates: true, matchmakingModes: {} };
    assert.equal(inOriginalWindow("operationPayload", v1250, at("2020-04-28T12:00:00Z"), dated), false);
    assert.equal(inOriginalWindow("operationPayload", v1250, at("2020-04-30T12:00:00Z"), dated), true);
    assert.equal(inOriginalWindow("partyRoyale", v1250, at("2020-05-08T12:00:00Z"), dated), true);
    assert.equal(ltmOn("operationKnockout", v1250, dated, at("2020-04-30T12:00:00Z")), false, "the 12.40 Operations end at Payload's day");
    assert.equal(ltmOn("operationPayload", v1250, dated, at("2020-04-30T12:00:00Z")), true);
  });
});

test("12.50's Party Royale and Payload cards have Epic's tiles, Party Royale's Epic's description", () => {
  const entry = (build, name) => playlistInformationFor(build, { [name]: "custom.png" }).playlist_info.playlists
    .find(({ playlist_name: playlistName }) => playlistName === name);
  const page = (build) => contentPage(undefined, undefined, build).playlistinformation.playlist_info.playlists;
  const imageOn = (build, name) => page(build).find(({ playlist_name: playlistName }) => playlistName === name)?.image;
  assert.match(imageOn(v1250, "Playlist_Papaya"), /\/EN_12PR_In-Game_Launch_ModeTile-1024x512-13cf734f07363d61f6fec3a2f5486a3550035c32\.jpg$/);
  assert.match(imageOn(v1250, "Playlist_Uranium_P"), /\/12BR_Payload_PlaylistTile_1024x512-1024x512-93cd224901b5d4d6585ed1170c700be4b4d2a5cf\.png$/);
  assert.equal(imageOn(v1241, "Playlist_Papaya"), imageOn(v1250, "Playlist_Papaya"), "12.41 has it too (Core-Backend #591)");
  assert.match(entry(v1250, "Playlist_Papaya").description, /^Welcome to Party Royale, a new experimental and evolving space\./);
  assert.equal(entry(v1241, "Playlist_Papaya").description, undefined, "12.41's page had no Party Royale");
});

test("12.50's Star Wars Day: 3 to 6 May, the Star Wars Challenges and feats without XP, the lightsabers' weights by item", () => {
  const flags = (iso, config = season12(), build = v1250) => withConfig(config, () => galileoChallengesFlagsNow(at(iso), build).sort());
  const weights = (iso, config = season12(), build = v1250) => withConfig(config, () => starWarsDayLootWeights(build, at(iso)));
  const on = ["CalendarEvent_Season11_Galileo", "CalendarEvent_Season11_Galileo_Feats", "EventFlag.LTE_Galileo", "EventFlag.LTE_Galileo_Feats"];
  assert.deepEqual(flags("2020-05-03T13:59:00Z"), []);
  assert.deepEqual(flags("2020-05-03T14:00:00Z"), on);
  assert.deepEqual(flags("2020-05-05T23:59:00Z"), on);
  assert.deepEqual(flags("2020-05-06T00:00:00Z"), []);
  assert.deepEqual(flags("2020-05-04T12:00:00Z", season12(), v1241), [], "12.50 was the build of those days");
  assert.deepEqual(flags("2020-05-04T12:00:00Z", season12({ starWarsDay1250: { mode: "off" } })), []);
  assert.deepEqual(weights("2020-05-01T12:00:00Z"), []);
  assert.deepEqual(weights("2020-05-04T12:00:00Z", season12(), v1241), []);
  const rows = weights("2020-05-04T12:00:00Z");
  assert.equal(rows.length, 16, "two tables, two lists, four colours");
  assert.deepEqual(rows[0], { table: "/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client",
    list: "WorldList.AthenaLoot.Weapon.Shotgun", item: "GalileoLobsterKayak", weight: 0.016 });
  assert.deepEqual(withConfig(season12(), () => galileoLootRows(v1250, at("2020-05-04T12:00:00Z"))), [], "no row by its number");
  const schedule = shiftedDatedSchedule(datedEvent("starWarsDay1250"), { startAt: "2026-12-06T20:00:00.000Z" });
  const custom = season12({ starWarsDay1250: { mode: "custom", schedule } });
  assert.deepEqual(flags("2026-12-06T19:59:00Z", custom), []);
  assert.deepEqual(flags("2026-12-06T20:01:00Z", custom), on, "the admin's times");
  assert.ok(withConfig(season12(), () => starWarsDayStates(at("2020-05-01T12:00:00Z"), v1250)).length > 0, "the timeline knows the change to come");
  assert.deepEqual(eventCard("starWarsDay1250").ranges, [[13137020, 13137020]]);
  inBuild(v1250, () => {
    const schedules = athenaChallengeSchedules();
    assert.equal(schedules.season11_schedule_event_galileo.eventName, "EventFlag.LTE_Galileo");
    assert.equal(schedules.season11_schedule_event_galileo_feats.eventName, "EventFlag.LTE_Galileo_Feats");
  });
});

test("12.50's Star Wars Day on a running backend: the challenges at the quest login, the weights for the gameserver alone", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Saber1250");
    const server = await userLogin(backend.port, "CoreServer1250");
    const ask = async (method, path, token, body) => (await send({ host: "127.0.0.1", port: backend.port, method, path, body,
      headers: { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.50-CL-13137020", Authorization: `bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}) } })).body;
    const gameIni = async (token) => String(await ask("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini", token));
    const day = 24 * 60 * 60 * 1000;
    const iso = (days) => new Date(Date.now() + days * day).toISOString();
    const quests = async () => {
      const { profileChanges } = await ask("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, player.token, "{}");
      return Object.values(profileChanges[0].profile.items).map(({ templateId }) => templateId.toLowerCase()).filter((id) => id.includes("galileo_dealdamage_lobster"));
    };
    await post(backend.port, "/admin/api/events/schedule", undefined, { event: "starWarsDay1250", mode: "off" });
    assert.deepEqual(await quests(), []);
    assert.ok(!(await gameIni(server.token)).includes("HotfixedLootWeights"));
    await post(backend.port, "/admin/api/events/schedule", undefined, { event: "starWarsDay1250", mode: "custom", startAt: iso(-1), endAt: iso(1) });
    assert.ok((await gameIni(server.token)).includes("+Weights=\"/Game/Athena/Playlists/AthenaCompositeLP.AthenaCompositeLP;WorldList.AthenaLoot.Weapon.HighShotgun;GalileoLobsterRocket;0.016\""));
    assert.ok(!(await gameIni(player.token)).includes("HotfixedLootWeights"));
    assert.deepEqual(await quests(), ["quest:quest_s11_galileo_dealdamage_lobster_stage_1"]);
  } finally {
    await backend.close();
  }
});
