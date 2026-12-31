import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusEvents } from "../src/events/battlebus.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { eventPlaylistLock } from "../src/events/eventplaylists.js";
import { configureEvents, starkBattleBus, starkBattleBus3 } from "../src/events/events.js";
import { galactusEventOn, galactusEventStates, galactusRuntimeOptions } from "../src/events/galactus.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hasLtm, ltmOn, ltms } from "../src/events/ltms.js";
import { galactusCountdownStates, galactusSkyStates, marvelLandmarkStates, starkBusStates } from "../src/events/nexuswar.js";
import { athenaChallengeBundles, athenaCosmetics } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { configureChallenges } from "../src/profiles/challenges.js";
import { switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { motdWebsiteBuilds } from "../src/services/content/pages.js";
import { hasPartyRoyaleScreens } from "../src/services/content/partyroyale.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { stationProgramme } from "../src/services/content/radiostations.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 14.60 (CL-14786821, Update v14.60, 18 November 2020), the last build of Chapter 2 Season 4, with its live event.
const v1460 = "14786821";
const v1450 = "14643651";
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

test("14.60 is a build of Chapter 2 Season 4", () => {
  assert.equal(getBuild({ get: () => "Fortnite/++Fortnite+Release-14.60-CL-14786821 Windows/10.0.26100.1.256.64bit" }), v1460);
  assert.equal(versionOf(v1460), "14.60");
  assert.equal(new Date(releasedOn(v1460)).toISOString().slice(0, 10), "2020-11-18");
  assert.equal(arenaSeasonOf(v1460), 14);
  assert.deepEqual(Object.keys(buildPlaylists[v1450]).filter((name) => !buildPlaylists[v1460][name]), Object.keys(buildPlaylists[v1450]).filter((name) => name === "Playlist_Crucible_Solo"));
  assert.ok(motdWebsiteBuilds.has(Number(v1460)) && hasPartyRoyaleScreens(v1460) && stationProgramme("DGeVaWdcXtfpbAaP", [v1460]));
});

test("14.60 has 14.50's modes and the event's, and nothing of Midas' Revenge or the Halloween Combine, whose playlists it lost", () => {
  const on = (build) => ltms.filter(({ id }) => hasLtm(id, build)).map(({ id }) => id);
  assert.deepEqual(on(v1460).filter((id) => id !== "galactusEvent"), on(v1450).filter((id) => !/^midasRevenge/.test(id) && id !== "theCombineHalloween"));
  const { playlistName, playlistId, playlistTeams } = ltms.find(({ id }) => id === "galactusEvent");
  assert.deepEqual([playlistName, playlistId, playlistTeams], ["Playlist_Junior_32", 322, { maxTeamCount: 2, maxTeamSize: 24, maxSquadSize: 4 }]);
  assert.match(epicPlaylistImageOf("Playlist_Junior_32", v1460), /14BR_Galactus_Is_Here-1024x512-eaaafab10925f7a6d7be8c8075cd05d301583ac3\.jpg$/, "Epic's tile of 1 December 2020");
});

test("the live event is off until the host turns it on; the countdown runs without it", () => withEvents(replay(), () => {
  for (const iso of ["2020-11-25T12:00:00Z", "2020-12-01T20:45:00Z", "2020-12-01T21:05:00Z"]) {
    assert.deepEqual(galactusEventStates(at(iso), v1460), [], iso);
    assert.equal(eventPlaylistLock(v1460, {}, at(iso)), null, iso);
    assert.equal(ltmOn("galactusEvent", v1460, {}, at(iso)), false, iso);
  }
  assert.equal(galactusEventOn(v1460), false);
  const running = galactusCountdownStates(at("2020-11-25T12:00:00Z"), v1460);
  assert.deepEqual(names(running), ["FSE01", "JSE02"]);
  for (const { activeUntil } of running[0].events) assert.equal(new Date(activeUntil).toISOString(), "2020-12-01T21:00:00.000Z");
  assert.deepEqual([names(galactusCountdownStates(at("2020-11-20T12:00:00Z"), v1460)), names(galactusCountdownStates(at("2020-12-01T21:30:00Z"), v1460))], [[], []]);
  assert.deepEqual(names(galactusCountdownStates(at("2020-11-25T12:00:00Z"), v1450)), ["JSE02"], "14.50's as before");
}));

test("on Epic's dates: the countdown, the last 30 minutes with the event's playlist alone, the show for 10 minutes", () => withEvents(replay({ galactusEvent1460: { mode: "dates" } }), () => {
  const during = (iso) => [names(galactusEventStates(at(iso), v1460)), eventPlaylistLock(v1460, {}, at(iso))?.ltm ?? null, ltmOn("galactusEvent", v1460, {}, at(iso)), ltmOn("marvelKnockoutDuos", v1460, {}, at(iso))];
  assert.deepEqual(during("2020-11-25T12:00:00Z"), [["FSE01", "JSE02"], null, false, true]);
  assert.deepEqual(during("2020-12-01T20:45:00Z"), [["CVD1", "FSE01", "JSE02"], "galactusEvent", true, false]);
  assert.deepEqual(during("2020-12-01T21:05:00Z"), [["JSE01CN"], "galactusEvent", true, false]);
  assert.deepEqual(during("2020-12-01T21:09:00Z"), [["JSE01CN"], null, false, true], "nobody new for its last seconds");
  assert.deepEqual(during("2020-12-01T21:11:00Z"), [[], null, false, true]);
  assert.deepEqual(galactusCountdownStates(at("2020-11-25T12:00:00Z"), v1460), [], "one countdown at a time");
  // The lead-up acts on the time to its end, a late joiner on the time since the show's start.
  const events = (iso) => Object.fromEntries(galactusEventStates(at(iso), v1460)[0].events.map((event) => [event.eventType, event]));
  assert.equal(new Date(events("2020-12-01T20:45:00Z").CVD1.activeUntil).toISOString(), "2020-12-01T21:00:00.000Z");
  assert.equal(new Date(events("2020-12-01T21:05:00Z").JSE01CN.activeSince).toISOString(), "2020-12-01T21:00:00.000Z");
  assert.deepEqual(galactusEventStates(at("2020-12-01T21:05:00Z"), v1450), [], "14.60's alone");
}));

test("Start in 5 minutes has its countdown and lead-up on at once, Start now the show itself", () => {
  assert.deepEqual(eventCard("galactusEvent1460").ranges, [[14786821, 14786821]]);
  const now = at("2026-12-26T12:00:00Z");
  const started = scheduleEventPatch({ event: "galactusEvent1460", mode: "now" }, replay(), now).patch;
  withEvents({ ...replay(), datedFlags: sanitizeDatedFlags(started.datedFlags) }, () => {
    assert.deepEqual(names(galactusEventStates(now, v1460)), ["JSE01CN"]);
    assert.equal(eventPlaylistLock(v1460, {}, now)?.ltm, "galactusEvent");
  });
  const { patch } = scheduleEventPatch({ event: "galactusEvent1460", mode: "soon" }, replay(), now);
  withEvents({ ...replay(), datedFlags: sanitizeDatedFlags(patch.datedFlags) }, () => {
    assert.deepEqual(names(galactusEventStates(now, v1460)), ["CVD1", "FSE01", "JSE02"]);
    assert.equal(eventPlaylistLock(v1460, {}, now)?.ltm, "galactusEvent");
    assert.deepEqual(names(galactusEventStates(at("2026-12-26T12:06:00Z"), v1460)), ["JSE01CN"]);
    assert.deepEqual(names(galactusEventStates(at("2026-12-26T12:16:00Z"), v1460)), []);
  });
});

test("the screen after the show: its option from the countdown to an hour after the show, on 14.60 alone, and nothing that reaches other players", () => {
  const off = ["bShouldAllowNightNightMode=false"];
  const options = (iso) => galactusRuntimeOptions(v1460, at(iso));
  withEvents(replay(), () => assert.deepEqual(options("2020-12-01T21:05:00Z"), off, "the event is off by default"));
  withEvents(replay({ galactusEvent1460: { mode: "dates" } }), () => {
    const on = ["bShouldAllowNightNightMode=true", "RockyRidgeStart=2020.12.02-05.00.00"];
    assert.deepEqual(options("2020-11-20T12:00:00Z"), off, "before the countdown");
    for (const iso of ["2020-11-25T12:00:00Z", "2020-12-01T20:59:59Z", "2020-12-01T21:09:30Z", "2020-12-01T22:09:59Z"]) assert.deepEqual(options(iso), on, iso);
    assert.deepEqual(options("2020-12-01T22:10:00Z"), off, "over");
    assert.deepEqual(galactusRuntimeOptions(v1450, at("2020-12-01T21:05:00Z")), [], "14.50 has the widget too, and doesn't get it");
  });
  withEvents({ ...replay({ galactusEvent1460: { mode: "dates" } }), mode: "off" }, () => assert.deepEqual(options("2020-12-01T21:05:00Z"), off, "all events off"));
  const { patch } = scheduleEventPatch({ event: "galactusEvent1460", mode: "soon" }, replay(), at("2026-12-26T12:00:00Z"));
  withEvents({ ...replay(), datedFlags: sanitizeDatedFlags(patch.datedFlags) }, () => {
    for (const iso of ["2026-12-26T12:00:00Z", "2026-12-26T12:14:00Z", "2026-12-26T13:14:59Z"]) {
      assert.deepEqual(options(iso), ["bShouldAllowNightNightMode=true", "RockyRidgeStart=2026.12.26-20.05.00"], iso);
    }
    assert.deepEqual(options("2026-12-26T13:15:00Z"), off, "over");
  });
});

test("the hotfix carries the screen's option to a 14.60 client", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Devourer1460");
    const file = async (build, version) => String((await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini",
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.256.64bit`, Authorization: `bearer ${player.token}` } })).body).split("\r\n");
    assert.ok((await file(v1460, "14.60")).includes("bShouldAllowNightNightMode=false"));
    assert.ok(!(await file(v1450, "14.50")).some((line) => /NightNight|RockyRidge/.test(line)));
    assert.ok(!(await file(v1460, "14.60")).some((line) => /NightNightModeEventName|GoNightNight|MeshRockyRidge/.test(line)));
  } finally {
    backend.close();
  }
});

test("Galactus in 14.60's sky has names of its own, the landmarks stay", () => withEvents(replay(), () => {
  assert.deepEqual([names(galactusSkyStates(at("2020-11-20T12:00:00Z"), v1460)), names(galactusSkyStates(at("2020-12-01T21:30:00Z"), v1460))], [["SPJ03"], ["SPJ04"]]);
  assert.deepEqual(names(marvelLandmarkStates(at("2020-11-20T12:00:00Z"), v1460)), ["LS_POST"]);
}));

test("the Battle Bus: the first stage, the third from its day with the one on the helipad, or the host's choice", () => {
  const types = (events, config = replay()) => withEvents(config, () => battleBusEvents(events, v1460, config).map(({ eventType }) => eventType).sort());
  const third = ["BBMS3", starkBattleBus3];
  withEvents(replay(), () => {
    assert.deepEqual(names(starkBusStates(at("2020-11-20T12:00:00Z"), v1460)), []);
    assert.deepEqual(names(starkBusStates(at("2020-11-22T12:00:00Z"), v1460)), third);
  });
  const dated = third.map((eventType) => ({ eventType }));
  assert.deepEqual(types([]), [starkBattleBus]);
  assert.deepEqual(types(dated), third);
  assert.deepEqual(types([], { ...replay(), battleBus: { build1460: "stark3" } }), third);
  assert.deepEqual(types(dated, { ...replay(), battleBus: { build1460: "stark" } }), [starkBattleBus]);
});

test("two Quinjet Patrol Sites on 14.60 alone", () => {
  const quinjets = (build) => livingWorldRows(build).filter(({ row }) => row === "Default.Quinnjet.SpawnAmount").map(({ value }) => value);
  assert.deepEqual([quinjets(v1460), quinjets(v1450)], [[2], []]);
  assert.equal(livingWorldRows(v1460).find(({ row }) => row === "Default.Lager.Enable").value, 1);
});

test("a login on 14.60 gives Weeks 1 to 14 from its own data and the Downfall secret", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1460-"));
  try {
    configureChallenges(() => ({ challengesAllUnlocked: true }));
    const items = withEvents(replay(), () => inBuild(v1460, () => {
      assert.equal(dataBuild(v1460), v1460);
      assert.ok(athenaCosmetics()["AthenaCharacter:cid_934_athena_commando_m_vertigo"] && athenaChallengeBundles().missionbundle_s14_week_14);
      const session = openSession(createProfileStore(dir), "first1460");
      switchSeason(session);
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
    }));
    const weeks = items.map((id) => /^challengebundle:missionbundle_s14_week_(\d+)$/.exec(id)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
    assert.deepEqual(weeks, Array.from({ length: 14 }, (_, index) => index + 1));
    assert.deepEqual(items.filter((id) => id.startsWith("quest:athenaquest_df_")), ["quest:athenaquest_df_gbgf1"]);
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("14.60's shop has Venom, Heart-Stopper and Harvest's Bounty on their days", () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const prices = (build, date, id) => inBuild(build, () => Object.values(itemShopOffers(at(`${date}T12:00:00Z`), config)).flat()
    .filter((offer) => offer?.templateId === id).map(({ price }) => price).sort((a, b) => a - b));
  for (const [date, id, expected] of [["2020-11-21", "AthenaCharacter:cid_934_athena_commando_m_vertigo", [2000]], ["2020-11-23", "AthenaCharacter:cid_957_athena_commando_f_ponytail", [1200]],
    ["2020-11-25", "AthenaCharacter:cid_959_athena_commando_m_corny", [1200, 2000]]]) {
    assert.deepEqual([prices(v1460, date, id), prices(v1450, date, id)], [expected, []], id);
  }
});
