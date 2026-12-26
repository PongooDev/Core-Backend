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
import { hasLtm, ltmOn, ltms } from "../src/events/ltms.js";
import { midasRevengeFlagsNow } from "../src/events/midasrevenge.js";
import { galactusCountdownStates, galactusSkyStates, marvelLandmarkStates } from "../src/events/nexuswar.js";
import { motdWebsiteBuilds } from "../src/services/content/pages.js";
import { hasPartyRoyaleScreens } from "../src/services/content/partyroyale.js";
import { stationProgramme } from "../src/services/content/radiostations.js";
import { eventCard } from "../src/admin/eventschedules.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { getItem } from "../src/gamedata/items.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { configureChallenges } from "../src/profiles/challenges.js";
import { switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { season14EventItems } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { tournamentPlaylists } from "../src/tournaments/store.js";

// Fortnite 14.50 (CL-14643651, Update v14.50, 3 November 2020), Chapter 2 Season 4 after Fortnitemares.
const v1450 = "14643651";
const v1440 = "14550713";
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

test("14.50 is a build of Chapter 2 Season 4", () => {
  assert.equal(getBuild({ get: () => "Fortnite/++Fortnite+Release-14.50-CL-14643651 Windows/10.0.26100.1.256.64bit" }), v1450);
  assert.equal(versionOf(v1450), "14.50");
  assert.equal(new Date(releasedOn(v1450)).toISOString().slice(0, 10), "2020-11-03");
  assert.equal(arenaSeasonOf(v1450), 14);
  assert.deepEqual(buildPlaylists[v1450], buildPlaylists[v1440]);
  assert.ok(motdWebsiteBuilds.has(Number(v1450)));
});

test("Fortnitemares is over on 14.50: 14.40's modes without Midas' Revenge, and none of its flags on any day", () => {
  const on = (build) => ltms.filter(({ id }) => hasLtm(id, build)).map(({ id }) => id);
  const added = ["tournamentS14PickaxeFrenzy", "scoreRoyaleSoloSeason14", "scoreRoyaleDuosSeason14", "scoreRoyaleSquadsSeason14"];
  assert.deepEqual(on(v1450).filter((id) => !added.includes(id)), on(v1440).filter((id) => !/^midasRevenge(Solo|Duos|Squads)$/.test(id)));
  for (const [size, playlistId, teamSize] of [["Solo", 101, 1], ["Duos", 102, 2], ["Squads", 100, 4]]) {
    const id = `scoreRoyale${size}Season14`;
    const own = ltms.find((ltm) => ltm.id === id);
    assert.deepEqual([own.playlistName, own.playlistId, own.playlistTeams.maxTeamSize], [`Playlist_Score_${size}`, playlistId, teamSize], id);
    assert.deepEqual([ltmOn(id, v1450, {}), ltmOn(id, v1450, { matchmakingModes: { [id]: true } })], [false, true], "a host's switch");
  }
  // Lachlan's Pickaxe Frenzy is a cup's playlist: never a lobby mode, a host's tournament can have it.
  const frenzy = tournamentPlaylists.find(({ id }) => id === "tournamentS14PickaxeFrenzy");
  assert.deepEqual([frenzy.playlistId, frenzy.builds.map(String), frenzy.inGame], [1086, [v1450, "14786821"], true]);
  assert.equal(ltmOn("tournamentS14PickaxeFrenzy", v1450, { allGameModes: true }), false);
  // The settings store saves each default as a switch.
  const saved = { matchmakingModes: { midasRevengeSolo: true, midasRevengeDuos: true, midasRevengeSquads: true } };
  for (const id of Object.keys(saved.matchmakingModes)) {
    assert.deepEqual([ltmOn(id, v1440, saved), ltmOn(id, v1450, saved), ltmOn(id, v1450, { ...saved, allGameModes: true })], [true, false, true], id);
  }
  withEvents(replay(), () => {
    for (const day of ["2020-10-25", "2020-11-03", "2020-11-20"]) assert.deepEqual(inBuild(v1450, () => midasRevengeFlagsNow(at(`${day}T12:00:00Z`))), [], day);
  });
});

test("the countdown to Galactus runs from 21 November to the season's event, on 14.50 alone", () => {
  const countdown = (iso, build = v1450) => galactusCountdownStates(at(iso), build);
  withEvents(replay(), () => {
    assert.deepEqual(names(countdown("2020-11-20T12:00:00Z")), []);
    const running = countdown("2020-11-25T12:00:00Z");
    assert.deepEqual(names(running), ["JSE02"]);
    assert.equal(new Date(running[0].events[0].activeUntil).toISOString(), "2020-12-01T21:00:00.000Z");
    assert.deepEqual(names(countdown("2020-12-01T21:30:00Z")), []);
    assert.deepEqual(countdown("2020-11-25T12:00:00Z", v1440), []);
  });
  withEvents(replay({ galactusCountdown1450: { mode: "off" } }), () => assert.deepEqual(names(countdown("2020-11-25T12:00:00Z")), []));
  assert.deepEqual(eventCard("galactusCountdown1450").ranges, [[14643651, 14643651]]);
});

test("14.40's bus, landmarks, Galactus, radio and Party Royale go on; the bus's second stage is the host's choice", () => withEvents(replay(), () => {
  const buses = (config) => battleBusEvents([], v1450, config).map(({ eventType }) => eventType);
  assert.deepEqual(buses(replay()), [starkBattleBus]);
  assert.deepEqual(eventCard("battleBus1450").ranges, [[14643651, 14643651]]);
  assert.deepEqual(names(marvelLandmarkStates(at("2020-11-05T12:00:00Z"), v1450)), ["LS_POST"]);
  assert.deepEqual([names(galactusSkyStates(at("2020-11-05T12:00:00Z"), v1450)), names(galactusSkyStates(at("2020-12-01T21:30:00Z"), v1450))], [["SPJ02"], ["SPJ03"]]);
  assert.ok(stationProgramme("DGeVaWdcXtfpbAaP", [v1450]));
  assert.ok(hasPartyRoyaleScreens(v1450));
}));

test("14.50 plays from its own data, with Weeks 11 to 14 of XP Xtravaganza and the Event Store's two weapons", () => inBuild(v1450, () => {
  assert.equal(dataBuild(v1450), v1450);
  for (const id of ["AthenaCharacter:cid_927_athena_commando_m_nauticalpajamas", "AthenaCharacter:cid_921_athena_commando_f_parcelpetal"]) assert.ok(athenaCosmetics()[id], id);
  assert.ok(athenaChallengeSchedules().season14_mission_schedule);
  for (const week of [11, 12, 13, 14]) assert.ok(athenaChallengeBundles()[`missionbundle_s14_week_${week}`], `Week ${week}`);
  const added = season14EventItems.filter(({ fromBuild }) => fromBuild === Number(v1450));
  assert.deepEqual(added.map(({ templateId, from }) => [templateId, Boolean(getItem(templateId)), from.slice(0, 10)]),
    [["Schematic:sid_assault_lmg_halloween_sr_ore_t01", true, "2020-11-07"], ["Schematic:sid_explosive_blackmetal_sr_ore_t01", true, "2020-11-14"]]);
}));

test("a login on 14.50 gives Weeks 1 to 12, the new Downfall secret and no Fortnitemares challenge", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1450-"));
  try {
    configureChallenges(() => ({ challengesAllUnlocked: true }));
    const items = withEvents(replay(), () => inBuild(v1450, () => {
      const session = openSession(createProfileStore(dir), "first1450");
      switchSeason(session);
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
    }));
    const weeks = items.map((id) => /^challengebundle:missionbundle_s14_week_(\d+)$/.exec(id)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
    assert.deepEqual(weeks, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.deepEqual(items.filter((id) => id.includes("fortnightmares")), []);
    assert.deepEqual(items.filter((id) => id.startsWith("quest:athenaquest_df_")), ["quest:athenaquest_df_gbgf1"]);
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("14.50's shop has the first defaults, Ghost Rider, Lachlan and the Snow Suit on their days, and the Throwback Axe for nothing", () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const prices = (build, date, id) => inBuild(build, () => Object.values(itemShopOffers(at(`${date}T12:00:00Z`), config)).flat()
    .filter((offer) => offer?.templateId === id).map(({ price }) => price).sort((a, b) => a - b));
  for (const [date, id, expected] of [["2020-11-05", "AthenaCharacter:cid_883_athena_commando_m_chonejonesy", [800, 2000]], ["2020-11-05", "AthenaCharacter:cid_884_athena_commando_f_choneramirez", [800, 2000]],
    ["2020-11-08", "AthenaCharacter:cid_924_athena_commando_m_embers", [1500, 2600]], ["2020-11-13", "AthenaCharacter:cid_891_athena_commando_m_lunchbox", [1500, 2200]],
    ["2020-11-15", "AthenaCharacter:cid_925_athena_commando_f_tapdance", [1500, 2200]], ["2020-11-20", "AthenaPickaxe:pickaxe_id_475_chonepickaxe", [0]]]) {
    assert.deepEqual([prices(v1450, date, id), prices(v1440, date, id)], [expected, []], id);
  }
});
