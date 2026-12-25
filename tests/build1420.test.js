import { test } from "node:test";
import assert from "node:assert/strict";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { inBuild } from "../src/builds/context.js";
import { battleBusEvents } from "../src/events/battlebus.js";
import { birthday1420FlagsNow, birthday1420LootRows } from "../src/events/birthday1420.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { birthdayBattleBus3rd, configureEvents, starkBattleBus } from "../src/events/events.js";
import { hasLtm, ltms, ltmTeamsOn } from "../src/events/ltms.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";

// Fortnite 14.20 (CL-14384759, Update v14.20, 23 September 2020), Chapter 2 Season 4.
const v1420 = "14384759";
const v1410 = "14312695";
const v1400 = "14211474";
const ltm = (id) => ltms.find((entry) => entry.id === id);

test("14.20 is a build of Chapter 2 Season 4", () => {
  assert.equal(versionOf(v1420), "14.20");
  assert.equal(new Date(releasedOn(v1420)).toISOString().slice(0, 10), "2020-09-23");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00 – 14.20)");
  assert.equal(arenaSeasonOf(v1420), 14);
});

test("14.20 has 14.10's playlists and Air Royale's Duos again", () => {
  assert.deepEqual(buildPlaylists[v1420], { ...buildPlaylists[v1410], Playlist_Goose_Duos: buildPlaylists[v1400].Playlist_Goose_Duos });
  assert.equal(ltmTeamsOn(ltm("teamRumbleSeason14"), v1420).maxTeamSize, 16);
});

test("Marvel Takeover is 14.20's alone, 8 v 8 and 12 v 12, with Epic's tile", () => {
  for (const [id, playlistName, playlistId, size] of [["marvelTakeover12", "Playlist_HighTower_Hydro_12v12", 891, 12], ["marvelTakeover", "Playlist_HighTower_Hydro", 898, 8]]) {
    const own = ltm(id);
    assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams.maxTeamCount, own.playlistTeams.maxTeamSize], [playlistName, playlistId, 2, size]);
    assert.deepEqual([hasLtm(id, v1420), hasLtm(id, v1410)], [true, false], id);
    assert.match(epicPlaylistImageOf(playlistName, v1420), /MarvelTakeover/, id);
    assert.equal(epicPlaylistImageOf(playlistName, v1410), null, id);
  }
});

test("14.20 names the Marvel landmarks itself and keeps the Loot Sharks' row", () => {
  assert.equal(textHotfixSection(v1420), "");
  assert.deepEqual(livingWorldRows(v1420), livingWorldRows(v1410));
});

const at = (iso) => new Date(iso);
const replay = (extra = {}) => ({ mode: "auto", seasonStarts: { 14: "2020-08-27" }, datedFlags: sanitizeDatedFlags(extra) });
const withEvents = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("the 3rd Birthday is on from 26 September to 1 October, on 14.20 alone", () => withEvents(replay(), () => {
  const flags = (iso, build = v1420) => inBuild(build, () => birthday1420FlagsNow(at(iso))).sort();
  const all = ["BE01", "CalendarEvent_Anniversary2020_BR", "EventFlag.Anniversary2020_BR", "EventFlag.BirthdayBattleBus3rd"];
  for (const iso of ["2020-09-26T15:00:00Z", "2020-10-01T23:00:00Z"]) assert.deepEqual(flags(iso), all, iso);
  for (const iso of ["2020-09-26T12:00:00Z", "2020-10-02T01:00:00Z"]) assert.deepEqual(flags(iso), [], iso);
  assert.deepEqual(flags("2020-09-28T12:00:00Z", v1410), []);
  // The slices' loot goes with it.
  const rows = (iso) => inBuild(v1420, () => birthday1420LootRows(v1420, at(iso))).map(({ row, value }) => [row, value]);
  assert.deepEqual(rows("2020-09-28T12:00:00Z"), [["Loot_ForagedItem_TempEvent_01", 0], ["Loot_ForagedItem_TempEvent_02", 1]]);
  assert.deepEqual(rows("2020-10-05T12:00:00Z"), []);
}));

test("turned off, the 3rd Birthday serves nothing", () => withEvents(replay({ birthday1420: { mode: "off" } }), () =>
  assert.deepEqual(inBuild(v1420, () => birthday1420FlagsNow(at("2020-09-28T12:00:00Z"))), [])));

test("14.20's Battle Bus is the birthday's by its dates, or the host's choice", () => withEvents(replay(), () => {
  const birthday = [{ eventType: birthdayBattleBus3rd, activeUntil: "2020-10-02T00:00:00.000Z" }];
  const buses = (choice) => battleBusEvents(birthday, v1420, { ...replay(), battleBus: choice ? { build1420: choice } : {} }).map(({ eventType }) => eventType);
  assert.deepEqual(buses(), [birthdayBattleBus3rd]);
  assert.deepEqual(buses("stark"), [starkBattleBus]);
  assert.deepEqual(buses("standard"), []);
}));

test("14.20 has Team Rumble's four variants, a host's switch each", () => {
  for (const [id, name, playlistId] of [["teamRumbleOneShotSeason14", "Low", 10040], ["teamRumbleSolidGoldSeason14", "SolidGold", 10043], ["teamRumbleUnvaultedSeason14", "Unvaulted", 10046], ["teamRumbleSiphonSeason14", "Vamp", 10049]]) {
    const ltm = ltms.find((entry) => entry.id === id);
    assert.deepEqual([ltm.playlistName, ltm.playlistId, ltm.defaultOn ?? false], [`Playlist_Respawn_24_${name}`, playlistId, false]);
    assert.ok(hasLtm(id, v1420) && !hasLtm(id, v1410), id);
    assert.equal(epicPlaylistImageOf(ltm.playlistName, v1420), epicPlaylistImageOf("Playlist_Respawn_24", v1420));
  }
});
