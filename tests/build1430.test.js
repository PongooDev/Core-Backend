import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { battleBusEvents } from "../src/events/battlebus.js";
import { birthday1420FlagsNow } from "../src/events/birthday1420.js";
import { budRows } from "../src/events/bud.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents, starkBattleBus } from "../src/events/events.js";
import { hasLtm, ltms, sharedIdLtmOf } from "../src/events/ltms.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hasPartyRoyaleScreens } from "../src/services/content/partyroyale.js";
import { stationProgramme } from "../src/services/content/radiostations.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { dataBuild } from "../src/gamedata/read.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { athenaCosmetics, getAthenaQuest } from "../src/gamedata/athena.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { challengeWeekCount, configureChallenges } from "../src/profiles/challenges.js";
import { switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { season14EventItems } from "../src/store/eventstore.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { createSettingsStore } from "../src/settings/store.js";
import { rulesets, tournamentPlaylists } from "../src/tournaments/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 14.30 (CL-14456520, Update v14.30, 13 October 2020), Chapter 2 Season 4.
const v1430 = "14456520";
const v1420 = "14354056";
const ltm = (id) => ltms.find((entry) => entry.id === id);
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

test("14.30 is a build of Chapter 2 Season 4", () => {
  assert.equal(getBuild({ get: () => "Fortnite/++Fortnite+Release-14.30-CL-14456520 Windows/10.0.26100.1.256.64bit" }), v1430);
  assert.equal(versionOf(v1430), "14.30");
  assert.equal(new Date(releasedOn(v1430)).toISOString().slice(0, 10), "2020-10-13");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00 – 14.50)");
  assert.equal(arenaSeasonOf(v1430), 14);
  assert.deepEqual(buildPlaylists[v1430], buildPlaylists[v1420]);
});

test("Rally Royale came with 14.30: Epic's 16 player Solo and Duos on, the others a host's switch, all with Epic's tile", () => {
  for (const [id, playlistName, playlistId, teams, size, on] of [["rallyRoyaleSolo", "Solo_16", 10212, 16, 1, true], ["rallyRoyaleDuos", "Duos_16", 10211, 8, 2, true],
    ["rallyRoyaleSquads", "Squads_16", 10213, 4, 4, false], ["rallyRoyaleSolo24", "Solo", 10112, 24, 1, false], ["rallyRoyaleDuos24", "Duos", 10111, 12, 2, false],
    ["rallyRoyaleSquads24", "Squads", 10113, 6, 4, false]]) {
    const own = ltm(id);
    assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams.maxTeamCount, own.playlistTeams.maxTeamSize, own.defaultOn ?? false],
      [`Playlist_Argon_HighTower_${playlistName}`, playlistId, teams, size, on], id);
    assert.deepEqual([hasLtm(id, v1430), hasLtm(id, v1420)], [true, false], id);
    assert.match(epicPlaylistImageOf(own.playlistName, v1430), /RallyRoyale/, id);
    assert.ok(epicPlaylistImageOf(own.playlistName, v1420), `${id}: a build before it has a picture too (Core-Backend #591)`);
  }
});

test("Takeover without the Marvel powers: the 8 v 8 is told from Rags to Riches Squads by name", () => {
  assert.equal(ltm("ragsToRichesSquads").playlistId, ltm("takeover8").playlistId);
  assert.equal(sharedIdLtmOf("Playlist_Hydrogen8v8")?.id, "takeover8");
  assert.equal(sharedIdLtmOf("Playlist_Titanium_Squads"), null);
  assert.deepEqual(["takeover8", "takeover12"].map((id) => [hasLtm(id, v1430), hasLtm(id, v1420), ltm(id).defaultOn ?? false]), [[true, false, false], [true, false, false]]);
});

test("a tournament can be the Daredevil Cup: Marvel Knockout in Trios, with its rules' points", () => {
  const playlist = tournamentPlaylists.find(({ id }) => id === "tournamentS14KnockoutTrios");
  assert.deepEqual([playlist.playlistId, playlist.builds.map(String), playlist.inGame], [1777, [v1430, "14643651"], true]);
  assert.deepEqual(rulesets.marvelKnockoutSeries2020.placementPoints, [[1, 25], [2, 10], [4, 5], [8, 3], [16, 1]]);
});

test("14.30 flies the improved bus on every day, or the host's choice, and has no birthday", () => withEvents(replay(), () => {
  const buses = (choice, build = v1430) => battleBusEvents([], build, { ...replay(), battleBus: choice ? { build1430: choice } : {} }).map(({ eventType }) => eventType);
  assert.deepEqual([buses(), buses("stark"), buses("standard"), buses(undefined, v1420)], [[starkBattleBus], [starkBattleBus], [], []]);
  assert.deepEqual(inBuild(v1430, () => birthday1420FlagsNow(at("2020-09-28T12:00:00Z"))), []);
}));

test("14.20's radio, Party Royale, Bud and living world go on", () => {
  assert.ok(stationProgramme("DGeVaWdcXtfpbAaP", [v1430]));
  assert.ok(hasPartyRoyaleScreens(v1430));
  assert.deepEqual([livingWorldRows(v1430), budRows(v1430)], [livingWorldRows(v1420), budRows(v1420)]);
});

test("the Event Store's new items of 13 October's report are 14.30's alone", () => {
  const own = season14EventItems.filter(({ fromBuild }) => fromBuild === Number(v1430));
  assert.deepEqual(own.map(({ templateId, from }) => [templateId.split(":")[1], from.slice(0, 10)]), [["hid_ninja_019_sr_t01", "2020-10-17"], ["sid_pistol_halloween_handcannon_sr_ore_t01", "2020-10-17"],
    ["hid_commando_myth02_sr_t01", "2020-10-24"], ["hid_outlander_zoneharvesthw_sr_t01", "2020-10-24"], ["hid_constructor_031_halloweenconstructor_sr_t01", "2020-10-31"],
    ["sid_edged_sword_halloween_sr_ore_t01", "2020-10-31"]]);
});

test("14.30 plays from its own data", () => inBuild(v1430, () => {
  assert.equal(dataBuild(v1430), v1430);
  const cosmetics = athenaCosmetics();
  for (const id of ["AthenaCharacter:cid_895_athena_commando_m_delisandwich", "AthenaMusicPack:musicpack_063_keydup"]) assert.ok(cosmetics[id], id);
  assert.equal(getAthenaQuest("quest_s14_w8_q01").objectives.length, 1);
  assert.ok(!cosmetics["AthenaDance:spid_027_dragonflies"], "Epic took the Dragonflies spray out");
}));

test("14.30's shop has Daredevil with Radar Senses on their days, and the Shadow Combo Cleavers sell from 14.00 on", () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const find = (build, date, id) => inBuild(build, () => itemShopOffers(new Date(`${date}T12:00:00Z`), config).BRWeeklyStorefront.find(({ templateId }) => templateId === id));
  const daredevil = "AthenaCharacter:cid_895_athena_commando_m_delisandwich";
  const offer = find(v1430, "2020-10-18", daredevil);
  assert.equal(offer.price, 1500);
  assert.ok(offer.itemGrants.some(({ templateId }) => templateId === "AthenaBackpack:bid_627_delisandwich"));
  assert.equal(find(v1420, "2020-10-18", daredevil), undefined);
  for (const build of ["14211474", "14312695", v1420, v1430]) assert.equal(find(build, "2020-09-18", "AthenaPickaxe:pickaxe_id_444_multibotstealth1h")?.price, 800, build);
});

test("Week 8 is given on 14.30, with the graffiti's secret quest and none of the older Downfall ones", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1430-"));
  try {
    withEvents(replay(), () => inBuild(v1430, () => {
      const session = openSession(createProfileStore(dir), "weeks1430");
      switchSeason(session);
      configureChallenges(() => ({ challengesAllUnlocked: true }));
      athenaQuestLogin(session);
      const items = Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
      assert.ok(items.includes("challengebundle:missionbundle_s14_week_08"));
      assert.ok(!items.includes("challengebundle:missionbundle_s14_week_09"));
      assert.deepEqual(items.filter((id) => id.startsWith("quest:athenaquest_df_")), ["quest:athenaquest_df_gl1"]);
    }));
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("14.30: Rally Royale's Solo and Duos are on by default, once also for a settings file that saved them off", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-1430-modes-"));
  const file = path.join(dataDir, "settings.json");
  const modesOf = (saved) => {
    fs.writeFileSync(file, JSON.stringify(saved));
    const { matchmakingModes } = createSettingsStore(dataDir).get();
    return ["rallyRoyaleSolo", "rallyRoyaleDuos", "rallyRoyaleSquads", "marvelKnockoutDuos"].map((id) => matchmakingModes[id]);
  };
  const off = { rallyRoyaleSolo: false, rallyRoyaleDuos: false, rallyRoyaleSquads: false, marvelKnockoutDuos: false };
  try {
    assert.deepEqual(modesOf({}), [true, true, false, true]);
    assert.deepEqual(modesOf({ matchmakingModesRevision: 1, matchmakingModes: off }), [true, true, false, false], "only these two");
    assert.deepEqual(modesOf({ matchmakingModesRevision: 2, matchmakingModes: off }), [false, false, false, false], "an admin's off stays");
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
