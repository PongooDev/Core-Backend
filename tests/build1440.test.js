import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusEvents } from "../src/events/battlebus.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents, starkBattleBus } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hasLtm, ltmOn, ltmPlaylistTag, ltms } from "../src/events/ltms.js";
import { midasRevengeFlagsNow } from "../src/events/midasrevenge.js";
import { galactusSkyStates, marvelLandmarkStates } from "../src/events/nexuswar.js";
import { dynamicBackgroundsFor, motdWebsiteBuilds } from "../src/services/content/pages.js";
import { hasPartyRoyaleScreens } from "../src/services/content/partyroyale.js";
import { epicPlaylistImageOf, playlistInformationFor } from "../src/services/content/playlistimages.js";
import { stationProgramme } from "../src/services/content/radiostations.js";
import { eventCard } from "../src/admin/eventschedules.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { tournamentPlaylists } from "../src/tournaments/store.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaVariantTokens, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { configureChallenges } from "../src/profiles/challenges.js";
import { switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { itemShopOffers } from "../src/store/itemshop.js";

// Fortnite 14.40 (CL-14550713, Update v14.40, 21 October 2020), Chapter 2 Season 4: Fortnitemares: Midas' Revenge.
const v1440 = "14550713";
const v1430 = "14456520";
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
const names = (states) => (states[0]?.events ?? []).map(({ eventType }) => eventType).sort();

test("14.40 is a build of Chapter 2 Season 4", () => {
  assert.equal(getBuild({ get: () => "Fortnite/++Fortnite+Release-14.40-CL-14550713 Windows/10.0.26100.1.256.64bit" }), v1440);
  assert.equal(versionOf(v1440), "14.40");
  assert.equal(new Date(releasedOn(v1440)).toISOString().slice(0, 10), "2020-10-21");
  assert.equal(arenaSeasonOf(v1440), 14);
  assert.deepEqual({ ...buildPlaylists[v1440], Playlist_Goose_Duos: [301, 16, 2, 2] }, buildPlaylists[v1430]);
  assert.ok(motdWebsiteBuilds.has(Number(v1440)));
});

test("Fortnitemares: Midas' Revenge is on by default in its three sizes, on 14.40 alone, with Epic's tiles", () => {
  for (const [size, playlistId, team] of [["Solo", 1065, 1], ["Duos", 1066, 2], ["Squads", 1067, 4]]) {
    const own = ltm(`midasRevenge${size}`);
    assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams.maxTeamSize, own.defaultOn], [`Playlist_ArsenicCore_${size}`, playlistId, team, true], size);
    assert.deepEqual([hasLtm(own.id, v1440), hasLtm(own.id, v1430)], [true, false], size);
    assert.match(epicPlaylistImageOf(own.playlistName, v1440), /14BR_Fortnitemares_/, size);
  }
  assert.ok(!ltms.some(({ playlistName }) => /DONOTUSE|MinFog_MaxFog|Bots_ArsenicCore/.test(playlistName ?? "")));
});

test("Midas' Revenge's fog playlists and Battle Lab's Fortnitemares ones are a host's switches on 14.40 and 14.50, each with a name and a tile (Core-Backend #598)", () => {
  const variants = [];
  for (const [index, size, team] of [[0, "Solo", 1], [1, "Duos", 2], [2, "Squads", 4]]) {
    for (const [fog, id, firstId, title] of [["MinFog", "ThinFog", 1165, "Thin Fog"], ["MaxFog", "ThickFog", 1265, "Thick Fog"]]) {
      const own = ltm(`midasRevenge${size}${id}`);
      variants.push(own);
      assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams], [`Playlist_ArsenicCore_${size}_${fog}`, firstId + index, { maxTeamCount: 100 / team, maxTeamSize: team, maxSquadSize: team }], own.id);
      for (const build of [v1440, "14643651"]) {
        assert.equal(ltmPlaylistTag(own.playlistId, build), "Athena.Playlist.ArsenicCore", own.id);
        const entry = playlistInformationFor(build).playlist_info.playlists.find(({ playlist_name: name }) => name === own.playlistName);
        assert.deepEqual([entry.display_name, entry.image], [`Fortnitemares: ${title}`, epicPlaylistImageOf(`Playlist_ArsenicCore_${size}`, build)], own.id);
      }
    }
  }
  for (const [id, fog, playlistId] of [["ThinFog", "MinFog", 6655], ["", "MedFog", 6645], ["ThickFog", "MaxFog", 6665]]) {
    const own = ltm(`battleLabFortnitemares${id}`);
    variants.push(own);
    assert.deepEqual([own.playlistName, own.playlistId, own.partyOnly, own.rewardless], [`Playlist_BattleLab_Fortnitemares_${fog}`, playlistId, true, true]);
    assert.equal(epicPlaylistImageOf(own.playlistName, v1440), epicPlaylistImageOf("Playlist_BattleLab", v1440));
  }
  assert.equal(new Set(variants.map(({ name }) => name)).size, 9, "a host can tell them apart");
  for (const { id } of variants) {
    for (const build of [v1440, "14643651"]) assert.deepEqual([ltmOn(id, build, {}), ltmOn(id, build, { matchmakingModes: { [id]: true } })], [false, true], id);
  }
});

test("14.40 keeps 14.30's modes but Team Rumble's four variants and Air Royale, which its paks have lost", () => {
  const on = (build) => ltms.filter(({ id }) => hasLtm(id, build)).map(({ id }) => id).filter((id) => !/^midasRevenge|^battleLabFortnitemares|^tournamentS14KnockoutDuos$/.test(id));
  const gone = ["teamRumbleOneShotSeason14", "teamRumbleSolidGoldSeason14", "teamRumbleUnvaultedSeason14", "teamRumbleSiphonSeason14", "airRoyaleDuos"];
  assert.deepEqual(on(v1430).filter((id) => !on(v1440).includes(id)).sort(), [...gone].sort());
  assert.deepEqual(on(v1440).filter((id) => !on(v1430).includes(id)), []);
  assert.deepEqual(tournamentPlaylists.find(({ id }) => id === "tournamentS14KnockoutDuos")?.playlistId, 1778);
});

test("the Fortnitemares challenges' flags are on from 21 October to 3 November, or at the host's choice", () => {
  const flags = (iso, build = v1440) => inBuild(build, () => midasRevengeFlagsNow(at(iso))).sort();
  const both = ["CalendarEvent_Season14_Fortnitemares2020", "EventFlag.LTE_Fortnitemares_2020", "YRK1"];
  withEvents(replay(), () => {
    assert.deepEqual(flags("2020-10-21T12:00:00Z"), []);
    assert.deepEqual([flags("2020-10-21T15:00:00Z"), flags("2020-11-03T12:00:00Z")], [both, both]);
    assert.deepEqual(flags("2020-11-04T12:00:00Z"), []);
    assert.deepEqual(flags("2020-10-25T12:00:00Z", v1430), []);
    const days = (iso) => inBuild(v1440, () => eventDaysOf("EventFlag.LTE_Fortnitemares_2020", at(iso)));
    assert.deepEqual([days("2020-10-21T15:00:00Z"), days("2020-10-24T15:00:00Z"), days("2020-10-27T15:00:00Z"), days("2020-11-05T15:00:00Z")], [0, 3, 6, null]);
  });
  withEvents(replay({ midasRevenge1440: { mode: "off" } }), () => assert.deepEqual(flags("2020-10-25T12:00:00Z"), []));
  assert.deepEqual(eventCard("midasRevenge1440").ranges, [[14550713, 14550713]]);
});

test("the lobby has its Fortnitemares background while the event's flag is served (Core-Backend #596)", () => {
  const lobby = (iso, build = v1440) => dynamicBackgroundsFor(build, at(iso)).backgrounds.backgrounds.find(({ key }) => key === "lobby").stage;
  const during = "2020-10-25T12:00:00Z";
  withEvents(replay(), () => {
    assert.deepEqual(["2020-10-21T12:00:00Z", "2020-10-21T15:00:00Z", "2020-11-03T12:00:00Z", "2020-11-04T12:00:00Z"].map((iso) => lobby(iso)),
      ["season14", "halloween2020", "halloween2020", "season14"]);
    assert.deepEqual([v1430, "14643651"].map((build) => lobby(during, build)), ["season14", "season14"], "the other builds keep the season's");
    assert.notEqual(dynamicBackgroundsFor(v1440, at(during)).lastModified, dynamicBackgroundsFor(v1440, at("2020-11-04T12:00:00Z")).lastModified,
      "the director re-reads the section when the stage changes");
  });
  withEvents(replay({ midasRevenge1440: { mode: "off" } }), () => assert.equal(lobby(during), "season14"));
  withEvents(replay({ midasRevenge1440: { mode: "custom", schedule: [{ step: "challenges", startAt: "2026-12-26T06:00:00.000Z" }] } }), () =>
    assert.deepEqual([lobby("2026-12-26T05:00:00Z"), lobby("2026-12-26T06:30:00Z")], ["season14", "halloween2020"]));
  withEvents({ mode: "off" }, () => assert.equal(lobby(during), "season14"));
  withEvents({ mode: "custom", customFlags: ["EventFlag.LTE_Fortnitemares_2020"] }, () =>
    assert.deepEqual([v1440, "14643651", v1430].map((build) => lobby("2026-12-26T06:30:00Z", build)), ["halloween2020", "halloween2020", "season14"]));
});

test("14.30's improved bus, landmarks, Galactus, radio and Party Royale go on", () => withEvents(replay(), () => {
  assert.deepEqual(battleBusEvents([], v1440, replay()).map(({ eventType }) => eventType), [starkBattleBus]);
  assert.deepEqual(names(marvelLandmarkStates(at("2020-10-25T12:00:00Z"), v1440)), ["LS_POST"]);
  assert.deepEqual([names(galactusSkyStates(at("2020-10-25T12:00:00Z"), v1440)), names(galactusSkyStates(at("2020-12-01T21:30:00Z"), v1440))], [["SPJ02"], ["SPJ03"]]);
  assert.ok(stationProgramme("DGeVaWdcXtfpbAaP", [v1440]));
  assert.ok(hasPartyRoyaleScreens(v1440));
}));

test("14.40 plays from its own data, its packages' names as the older builds'", () => inBuild(v1440, () => {
  assert.equal(dataBuild(v1440), v1440);
  const cosmetics = athenaCosmetics();
  for (const id of ["AthenaCharacter:cid_919_athena_commando_f_babayaga", "AthenaBackpack:bid_640_elfattackmale", "AthenaLoadingScreen:lsid_259_midasrevenge"]) assert.ok(cosmetics[id], id);
  assert.equal(cosmetics["AthenaCharacter:cid_919_athena_commando_f_babayaga"].name, "Baba Yaga");
  assert.equal(athenaChallengeSchedules().season14_schedule_event_fortnightmares.eventName, "EventFlag.LTE_Fortnitemares_2020");
  assert.equal(athenaChallengeBundles().questbundle_event_s14_fortnightmares_01.quests.length, 9);
  // Three of the nine pay an item and their table's XP.
  const paid = (n) => getAthenaQuest(`quest_s14_fortnightmares_q0${n}`).rewards.map(({ templateId }) => templateId);
  for (const [n, item] of [[2, "AthenaLoadingScreen:lsid_259_midasrevenge"], [5, "AthenaDance:emoji_s14_fortnitemares2020"], [8, "AthenaDance:spid_230_fortnitemares"]]) {
    assert.deepEqual(paid(n), [item, "AccountResource:athenaseasonalxp"]);
  }
}));

test("Jack Gourdon's, Boxer's, Boxy's and Bushranger's new styles start unlocked in the assets, Party Trooper's second doesn't", () => inBuild(v1440, () => {
  const tokens = athenaVariantTokens();
  const starts = (id) => {
    const { cosmetic, channel, variant } = tokens[`CosmeticVariantToken:${id}`];
    return athenaCosmetics()[cosmetic].variants.find((entry) => entry.channel === channel).unlocked.includes(variant);
  };
  for (const id of ["vtid_796_pumpkinsuit_styleb", "vtid_797_pumpkinsuit_stylec", "vtid_798_cardboardcrew_male_styleb", "vtid_799_cardboardcrew_female_styleb", "vtid_801_weepingwoods_stylec"]) assert.ok(starts(id), id);
  assert.equal(starts("vtid_800_partytrooper_styleb"), false);
}));

test("Weeks 9 and 10, the Fortnitemares challenges by their days and the three Downfall secrets are given on 14.40", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1440-"));
  const loginAt = (account, config) => withEvents(config, () => inBuild(v1440, () => {
    const session = openSession(createProfileStore(dir), account);
    switchSeason(session);
    athenaQuestLogin(session);
    return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
  }));
  const startedDaysAgo = (days) => ({ midasRevenge1440: { mode: "custom", schedule: [{ step: "challenges", startAt: new Date(Date.now() - days * 86400000 - 3600000).toISOString(), endAt: new Date(Date.now() + 86400000).toISOString() }] } });
  const nightmares = (items) => items.filter((id) => id.startsWith("quest:quest_s14_fortnightmares_")).map((id) => Number(id.slice(-1))).sort();
  try {
    configureChallenges(() => ({ challengesAllUnlocked: true }));
    const first = loginAt("first1440", replay(startedDaysAgo(0)));
    for (const week of ["09", "10"]) assert.ok(first.includes(`challengebundle:missionbundle_s14_week_${week}`), week);
    assert.deepEqual(first.filter((id) => id.startsWith("quest:athenaquest_df_")).sort(), ["quest:athenaquest_df_gl1", "quest:athenaquest_df_gl2", "quest:athenaquest_df_gl3"]);
    assert.deepEqual(nightmares(first), [1, 2, 3]);
    assert.deepEqual(nightmares(loginAt("fourth1440", replay(startedDaysAgo(3)))), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(nightmares(loginAt("seventh1440", replay(startedDaysAgo(6)))), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual(nightmares(loginAt("off1440", replay({ midasRevenge1440: { mode: "off" } }))), []);
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("14.40's shop has the Ghostbusters and Baba Yaga with Auric on their days, 14.30's doesn't", () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const all = (build, date, id) => inBuild(build, () => Object.values(itemShopOffers(at(`${date}T12:00:00Z`), config)).flat().filter((offer) => offer?.templateId === id));
  const find = (...args) => all(...args)[0];
  const babaYaga = "AthenaCharacter:cid_919_athena_commando_f_babayaga";
  const offer = find(v1440, "2020-10-26", babaYaga);
  assert.equal(offer.price, 1200);
  assert.ok(offer.itemGrants.some(({ templateId }) => templateId === "AthenaBackpack:bid_639_babayaga"));
  assert.equal(find(v1430, "2020-10-26", babaYaga), undefined);
  // The Ghostbusters Crew bundle and the outfit alone.
  assert.deepEqual(all(v1440, "2020-10-25", "AthenaCharacter:cid_905_athena_commando_m_york").map(({ price }) => price).sort((a, b) => a - b), [800, 2000]);
});
