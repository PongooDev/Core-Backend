import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { budRows } from "../src/events/bud.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hitTheRoadWeekNow } from "../src/events/hittheroad.js";
import { ltmOn, ltms } from "../src/events/ltms.js";
import { update1260PluginSection } from "../src/events/update1260.js";
import { playlistTeamsOf } from "../src/matchmaking/service.js";
import { getItem } from "../src/gamedata/items.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreEnds, eventStoreInstanceNow, eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { seasonHistoryStart, seasonMoment, seasonReplayDays } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { worldInfo } from "../src/world/theaters.js";

// Fortnite 14.00 (CL-14211474, Update v14.00, 27 August 2020), Chapter 2 Season 4.
const v1400 = "14211474";
const v1340 = "14113327";
// 14.10, the season's last build Core has: what 14.00 serves goes on to it.
const v1410 = "14312695";
const v1420 = "14354056";
const v1430 = "14456520";
const v1460 = "14786821"; // Season 4's last

test("14.00 is the first build of Chapter 2 Season 4", () => {
  assert.equal(versionOf(v1400), "14.00");
  assert.equal(new Date(releasedOn(v1400)).toISOString().slice(0, 10), "2020-08-27");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00 – 14.60)");
  assert.deepEqual([arenaSeasonOf(v1340), arenaSeasonOf(v1400)], [13, 14]);
});

test("Season 4's replay is its own 97 days, from 27 August to 1 December 2020", () => {
  assert.deepEqual([seasonHistoryStart(14), seasonReplayDays(14)], [Date.parse("2020-08-27T00:00:00Z"), 97]);
  const config = { mode: "original", seasonStarts: { 14: "2026-12-24" } };
  for (const [now, then] of [["2026-12-24", "2020-08-27"], ["2027-03-30", "2020-12-01"], ["2027-03-31", "2020-08-27"]]) {
    assert.equal(seasonMoment(new Date(`${now}T12:00:00Z`), config, 14).toISOString().slice(0, 10), then, now);
  }
});

test("14.00 has 13.40's playlists; its modes are on, 13.40's summer ones aren't", () => {
  for (const [name, row] of Object.entries(buildPlaylists[v1340])) assert.deepEqual(buildPlaylists[v1400][name], row, name);
  assert.deepEqual(buildPlaylists[v1400].Playlist_Wax_Solo, [1002, 72, 1, 1]);
  const settings = { matchmakingModes: {} };
  for (const id of ["teamRumbleSeason14", "creative", "partyRoyale"]) assert.equal(ltmOn(id, v1400, settings), true, id);
  const lastBuildOf = (id) => ltms.find((entry) => entry.id === id).builds[1];
  // Chapter 2 Season 6's Arena (16.00) has no Squads.
  const last = { arenaSquads: 15526472, tournamentS14Trios: Number(v1460) };
  for (const id of ["arenaSolo", "arenaSquads", "tournamentS14Trios", "tutorial", "battleLab"]) assert.equal(lastBuildOf(id), last[id] ?? 16163563, id);
  for (const id of ["teamRumbleSeason13", "tournamentS13Solo", "arsenalSummerSplash", "blitzSummerSplash"]) assert.equal(lastBuildOf(id), Number(v1340), id);
  assert.equal(ltmOn("teamRumbleSeason14", v1340, { matchmakingModes: { teamRumbleSeason14: true } }), false);
  assert.equal(playlistTeamsOf(`${v1400}:0:NA:280`, v1400)?.maxTeamSize, 20);
});

test("14.00 keeps the lobbies, the Loot Sharks and the vaulted Kingsman, and drops Season 13's own events", () => {
  const flags = (build) => inBuild(build, () => activeEventFlags(build)).map((flag) => flag.toLowerCase());
  const [now, before] = [flags(v1400), flags(v1340)];
  for (const flag of ["eventflag.lobbyseason11", "eventflag.lobbystw.season12", "galpromo"]) assert.ok(now.includes(flag) && before.includes(flag), flag);
  assert.ok(before.includes("eventflag.lobbyseason13") && !now.includes("eventflag.lobbyseason13"));
  assert.deepEqual(livingWorldRows(v1400), [{ table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.Lager.Enable", column: "0", value: 1 }]);
  assert.deepEqual(livingWorldRows(v1400), livingWorldRows(v1340));
  assert.match(update1260PluginSection(v1400), /Mantis/);
});

test("Bud the Mushroom is on for 12.61 and 14.00 to 14.20 alone", () => {
  const row = [{ table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.Bud.SpawnManager.MaxSpawnCount", column: "0", value: 1 }];
  for (const build of ["13498980", v1400, v1410, v1420, v1430, "14550713", "14643651", v1460]) assert.deepEqual(budRows(build), row, build);
  for (const build of ["13315662", "13649278", "13777676", "13884634", v1340]) assert.deepEqual(budRows(build), [], build);
});

// Save the World on a day of Season 4's replay.
const onDay = (day, run) => {
  configureEvents({ mode: "auto", seasonStarts: { 14: new Date(Date.now() - (Date.parse(day) - Date.parse("2020-08-27"))).toISOString().slice(0, 10) } });
  try {
    return inBuild(v1400, run);
  } finally {
    configureEvents(null);
  }
};

test("14.00's Save the World goes on with the summer's Hit the Road, Yarrr's Return and Blasted Badlands, and the Dungeons come on 5 September", () => {
  const seen = (day) => onDay(day, () => ({ flags: activeEventFlags(v1400), week: hitTheRoadWeekNow().phase, llama: findOffer("core_event_fortnitemares2020_llama"),
    theaters: worldInfo(new Date()).theaters.map(({ displayName }) => displayName.en) }));
  const summer = seen("2020-08-27");
  for (const flag of ["EventFlag.Mayday", "EventFlag.Mayday.Quests.Phase8", "EventFlag.YarrrTwo", "EventFlag.Phoenix.RoadTrip"]) assert.ok(summer.flags.includes(flag), flag);
  for (const name of ["Hit the Road", "Blasted Badlands"]) assert.ok(summer.theaters.includes(name), name);
  assert.deepEqual(["2020-08-27", "2020-08-29", "2020-09-05"].map((day) => seen(day).week), [8, 9, 10], "Epic's 18 August report: Cloaked Star, then Quinn");

  for (const [day, open] of [["2020-08-27", false], ["2020-09-04", false], ["2020-09-05", true], ["2020-11-30", true]]) {
    const { flags, theaters, llama } = seen(day);
    assert.deepEqual([flags.includes("EventFlag.Starlight"), theaters.includes("Dungeons"), Boolean(llama)], [open, open, open], day);
    assert.ok(!flags.includes("EventFlag.Fortnitemares") && !flags.includes("EventFlag.Phoenix.Fortnitemares"), day);
    if (llama) assert.deepEqual([llama.templateId, llama.price, llama.currencySubType], ["CardPack:cardpack_event_persistent_fortnitemares", 500, "AccountResource:eventcurrency_candy"]);
  }
  assert.ok(!inBuild(v1340, () => activeEventFlags(v1340)).includes("EventFlag.Starlight"));
  for (const [id, last] of Object.entries({ ventures: v1400, hitTheRoad2020: v1400, yarrrsReturn: "16163563", dungeonsAutumn2020: "15685441" })) assert.equal(eventCard(id).ranges.at(-1)[1], Number(last), id);
});

test("14.00's Fortnitemares Llama always has a Fortnitemares weapon or hero, Epic or better, and a survivor", () => inBuild(v1400, () => {
  for (let roll = 0; roll < 30; roll++) {
    const items = rollContents("CardPack:cardpack_event_persistent_fortnitemares").map(({ templateId }) => templateId.toLowerCase());
    for (const templateId of items) assert.ok(getItem(templateId), templateId);
    assert.match(items.at(-1), /^worker:.*halloween/);
    assert.match(items.at(-2), /^(hero|schematic):.*_(vr|sr)_/);
  }
}));

test("14.00's Event Store keeps the summer's items to their last day and gets September's on theirs", () => {
  const offered = (day) => onDay(day, () => eventStoreOffers()[eventStorefront].map(({ templateId }) => templateId.toLowerCase()));
  const [hotMix, ragnarok, igor, blackBlade] = ["schematic:sid_pistol_boombox_sr_ore_t01", "hero:hid_outlander_myth02_sr_t01", "hero:hid_ninja_018_sr_t01", "schematic:sid_edged_sword_blackmetal_sr_ore_t01"];
  const [ramirez, jess] = ["hero:hid_commando_011_f_v1_roadtrip_sr_t01", "hero:hid_outlander_zoneharvest_blockbuster_sr_t01"];
  for (const [day, there] of [["2020-08-28", [ramirez]], ["2020-08-29", [ramirez, hotMix]], ["2020-09-04", [ramirez, hotMix]], ["2020-09-05", [ragnarok]], ["2020-09-12", [ragnarok, igor]],
    ["2020-09-19", [ragnarok, igor, blackBlade]]]) {
    const items = offered(day);
    assert.deepEqual([ramirez, hotMix, ragnarok, igor, blackBlade].filter((templateId) => items.includes(templateId)), there, day);
    assert.ok(items.includes(jess), day);
  }
  onDay("2020-09-19", () => {
    assert.equal(eventStoreInstanceNow(), "Season14.STWSpecialEventStoreFront");
    assert.equal(Math.ceil((eventStoreEnds().stwEventStoreEnd.getTime() - Date.now()) / 86_400_000), 74, "to 2 December");
  });
});

test("14.00's event quests pay Hit the Road Tickets, and Candy from the Dungeons' day", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-build1400-"));
  const paid = (day) => onDay(day, () => grant(openSession(createProfileStore(dir), "delver"), "AccountResource:campaign_event_currency", 250).map(({ templateId }) => templateId.toLowerCase()));
  try {
    assert.deepEqual(["2020-09-04", "2020-09-05"].map(paid), [["accountresource:eventcurrency_roadtrip"], ["accountresource:eventcurrency_candy"]]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
