import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { buildVersions, releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { blockbusterEventQuests, blockbusterQuests } from "../src/events/blockbuster2018.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { activeEventFlags, blockbuster2018, blockbuster2018Callout, blockbuster2018Phase1, blockbuster2018Phase4, blockbuster2020, configureEvents,
  deadpoolYachtCalendarEvent, dungeons2020, isEventActive, lobbySeason11, lobbySeason12, lobbyStwBlockbuster, lobbyStwSeason12,
  lteTechRelease1230HF } from "../src/events/events.js";
import { eventQuestLine, startEventRuns } from "../src/events/quests.js";
import { hasLtm, ltms, playlistIdOfName, playlistNameOfId, resultRulesOf, sharedIdLtmOf } from "../src/events/ltms.js";
import { athenaPlayerPerks, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { getQuest } from "../src/gamedata/quests.js";
import { resultTeamsOf } from "../src/matchmaking/service.js";
import { mmrChange } from "../src/stats/mmr.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreInstanceNow } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 12.40 (CL-12837456, Update v12.40, 15 April 2020), Chapter 2 Season 2's last build, on its own data
// (gamedata/12837456).
const v1240 = "12837456";
const v1230 = "12624643";
const v40 = "4039451";
const v45 = "4166199";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const inRange = ([first, last], build) => Number(first) <= Number(build) && Number(build) <= Number(last);

test("12.40 is CL-12837456 on its own data, the last of Chapter 2 Season 2, selling 12.30's Battle Pass offers", () => {
  assert.equal(versionOf(v1240), "12.40");
  assert.deepEqual(allowedBuildList(["12.40"]), [v1240]);
  assert.equal(dataBuild(v1240), v1240);
  assert.equal(dataBuild(v1230), v1230, "12.30 keeps its own data");
  assert.equal(releasedOn(v1240), Date.UTC(2020, 3, 15));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  const season = inBuild(v1240, athenaSeason);
  assert.equal(season.seasonNumber, 12);
  assert.deepEqual([season.battlePassOfferId, season.battlePassLevelOfferId],
    inBuild(v1230, () => [athenaSeason().battlePassOfferId, athenaSeason().battlePassLevelOfferId]));
});

test("12.40's Spy Games factions reach 40 with no flag; 12.30's hotfix flag is gone", () => {
  const caps = (build) => inBuild(build, () => athenaPlayerPerks()["PlayerTech:ptid_spyteam_01"].levelCaps
    .map(({ levelCap, eventFlag }) => [levelCap, eventFlag || null]));
  assert.deepEqual(caps(v1240), [[40, null]]);
  assert.deepEqual(inBuild(v1240, () => athenaPlayerPerks()["PlayerTech:ptid_spyteam_02"].levelCaps.map(({ levelCap }) => levelCap)), [40]);
  withConfig({ mode: "auto" }, () => assert.ok(!activeEventFlags(v1240).includes(lteTechRelease1230HF)));
  assert.deepEqual(eventCard("spyGames1221").ranges, [[12353830, 13498980]]);
});

test("12.40's lobby flags: the season lobbies and DPY01 carry on; Save the World's Blockbuster returns", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1240);
    for (const flag of [lobbySeason11, lobbySeason12, lobbyStwSeason12, deadpoolYachtCalendarEvent, blockbuster2018Phase1, blockbuster2018Phase4,
      blockbuster2018Callout, lobbyStwBlockbuster]) assert.ok(flags.includes(flag), flag);
    const old = activeEventFlags(v1230);
    for (const flag of [blockbuster2018Phase1, blockbuster2018Callout, lobbyStwBlockbuster]) assert.ok(!old.includes(flag), `12.30 has no ${flag}`);
  });
  assert.deepEqual(eventCard("deadpoolYacht1230").ranges, [[12493283, 13498980]]);
  assert.deepEqual(eventCard("blockbuster2020").ranges, [[12837456, 13649278]]);
});

test("12.40's Blockbuster grants 4.0's starting quests, but not 2018's tickets, llama or Event Store", () => {
  withConfig({ mode: "auto" }, () => inBuild(v1240, () => {
    assert.equal(isEventActive(blockbuster2020), true);
    assert.equal(isEventActive(blockbuster2018), false, "2018's run is over");
    assert.deepEqual(blockbusterEventQuests(), blockbusterQuests.filter((questId) => getQuest(questId)));
    assert.ok(blockbusterEventQuests().length > 0);
    assert.equal(findOffer("core_event_blockbuster_llama"), undefined);
    assert.notEqual(eventStoreInstanceNow(), "Blockbuster2018.STWSpecialEventStoreFront");
    // The heroes the event gives: Carbide (Landmark_Suit) and The Cloaked Star (Reactive_Rescue).
    const line = eventQuestLine(blockbuster2020);
    assert.ok(line.size > 0 && line.has("blockbusterquest_2018_reactive_raysignal"), JSON.stringify([...line]));
  }));
  withConfig({ mode: "auto" }, () => inBuild(v1230, () => assert.deepEqual(blockbusterEventQuests(), [])));
});

test("12.40 starts 2018's Blockbuster line over once; 4.x builds never do", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1240-"));
  try {
    const store = createProfileStore(dir);
    const questItem = { templateId: "Quest:blockbusterquest_2018_reactive_raysignal", attributes: { quest_state: "Claimed" }, quantity: 1 };
    withConfig({ mode: "auto" }, () => {
      for (const build of [v40, v45]) {
        inBuild(build, () => {
          const session = openSession(store, "a1240000000000000000000000000001");
          session.profile("profile0").profile.items.old_raysignal = { ...questItem };
          assert.deepEqual(startEventRuns(session), [], build);
        });
      }
      inBuild(v1240, () => {
        const session = openSession(store, "a1240000000000000000000000000002");
        const tracker = session.profile("profile0");
        tracker.profile.items.old_raysignal = { ...questItem };
        assert.deepEqual(startEventRuns(session), ["old_raysignal"]);
        assert.ok(tracker.profile.coreMigrations.includes(`eventRun.${blockbuster2020}.${v1240}`));
        tracker.profile.items.new_raysignal = { ...questItem };
        assert.deepEqual(startEventRuns(session), [], "once a run");
      });
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("12.40's playlists: 12.11's held set and Gungame Reverse, Knockout Duos new, the Spy Games operations to 29 April", () => {
  assert.ok(apolloIntroBuilds.includes(Number(v1240)));
  assert.deepEqual(buildPlaylists[v1240].Playlist_Gungame_Reverse, [999, 16, 1, 1]);
  const ltm = (id) => ltms.find((entry) => entry.id === id);
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout",
    "tournamentS12Solo"]) assert.ok(inRange(ltm(id).builds, v1240), id);
  const duos = ltm("operationKnockoutDuos");
  assert.deepEqual([duos.playlistName, duos.builds], ["Playlist_Cobalt_Duos_P_Respawn", [Number(v1240), 13498980]]);
  assert.deepEqual(duos.playlistTeams, { maxTeamCount: 16, maxTeamSize: 2, maxSquadSize: 2 });
  for (const id of ["operationDropzone", "operationKnockout"]) {
    assert.ok(ltm(id).original.some(({ builds, start, end }) => builds[0] === Number(v1240) && start === "2020-04-15" && end === "2020-04-29"), id);
  }
});

// Season 12's replay set so that the real clock stands at a day of Epic's season.
const onReplay = (iso, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2020-02-20T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 12: new Date(start).toISOString() } });
  configureEvents({ mode: "auto", seasonStarts: { 12: new Date(start).toISOString() } });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};

test("12.40 keeps 12.30's Dungeons and the Pirate Llama for Adventure Tickets", () => {
  onReplay("2020-04-20T12:00:00Z", () => inBuild(v1240, () => {
    assert.ok(isEventActive(dungeons2020));
    assert.ok(activeEventFlags(v1240).includes("EventFlag.Starlight"));
    const llama = findOffer("core_event_pirate2020_llama");
    assert.deepEqual([llama?.price, llama?.currencySubType], [500, "AccountResource:eventcurrency_adventure"]);
  }));
  assert.deepEqual(eventCard("dungeons2020").ranges.at(-1)[1], 13649278, "to 13.00: Epic extended them to 30 June 2020");
});

// Where two playlists of a build have one id, all but one are recorded under their names (events/ltms.js sharedIdLtmOf). 35's Playground
// records nothing and its Creative reports no results.
test("on every build, only one of the playlists with an id is recorded under it", () => {
  const seen = new Set();
  for (const build of Object.keys(buildVersions)) {
    const byId = new Map();
    for (const { id, playlistName } of ltms.filter((entry) => entry.playlistName && hasLtm(entry.id, build))) {
      const playlistId = playlistIdOfName(playlistName, build);
      if (["Playlist_Playground", "Playlist_PlaygroundV2"].includes(playlistName)) continue;
      if (sharedIdLtmOf(playlistName)) seen.add(playlistName);
      else byId.set(playlistId, (byId.get(playlistId) ?? new Set()).add(playlistName));
      assert.ok((byId.get(playlistId)?.size ?? 0) <= 1, `${buildVersions[build]} ${id}: ${[...byId.get(playlistId) ?? []]}`);
    }
  }
  for (const name of ["Playlist_Rumble_Op", "Playlist_Cobalt_Duos_P_Respawn", "Playlist_Hightower", "Playlist_HighTower_Hydro_12v12", "Playlist_Steady_Solo",
    "Playlist_Slide_Duos", "Playlist_Creative_Hyena_G"]) assert.ok(seen.has(name), name);
});

test("a result's teams are its playlist's by name, and the id's without one", () => {
  const teams = (...args) => Object.values(resultTeamsOf(...args) ?? {}).join();
  for (const [name, id, build, named, byId] of [["Playlist_Cobalt_Squads_P_Respawn", 24524, v1240, "16,4,4", "16,4,4"], ["playlist_cobalt_duos_p_respawn", 24524, v1240, "16,2,2", "16,4,4"],
    ["Playlist_Cobalt_Duos_P_Respawn", 24524, "14312695", "16,2,2", "16,4,4"], ["Playlist_Infiltration", 1089, "14312695", "2,8,4", "2,8,4"], ["Playlist_Rumble_Op", 280, v1240, "2,16,4", "2,20,4"],
    ["Playlist_Creative_Hyena_M", 35, "10708866", "16,1,1", "4,4,4"], ["Playlist_DefaultDuo", 10, v1240, "100,2,2", "100,2,2"]]) {
    assert.deepEqual([teams(name, id, build), teams(null, id, build)], [named, byId], `${name} ${build}`);
  }
});

test("Knockout's squads and duos, both 24524, keep their own stats; a report without a name counts under the id as before", async () => {
  const backend = await startBackend();
  try {
    const server = await dedicatedServerToken(backend.port);
    const as = async (build, method, route, token, body) => (await send({ host: "127.0.0.1", port: backend.port, method, path: route, headers: {
      "User-Agent": `Fortnite/++Fortnite+Release-${versionOf(build)}-CL-${build} Windows/10.0.19045.1.256.64bit`, "Content-Type": "application/json", Authorization: `bearer ${token}` } },
      body ? JSON.stringify(body) : undefined)).body;
    const player = await userLogin(backend.port, "KnockoutPlayer");
    const report = (build, matchId, more) => as(build, "POST", "/fortnite/api/game/v2/battleroyale/recordresults", server, { playlistId: 24524, matchId, countWins: true, ...more,
      results: [{ accountId: player.accountId, place: 1, kills: 2, secondsAlive: 900 }] });
    const wins = async (build) => {
      const { stats } = await as(build, "GET", `/fortnite/api/statsv2/account/${player.accountId}`, player.token);
      return ["squads", "duos"].map((size) => stats[`br_placetop1_keyboardmouse_m0_playlist_cobalt_${size}_p_respawn`] ?? 0);
    };
    await report(v1240, "squads", { playlistName: "Playlist_Cobalt_Squads_P_Respawn" });
    assert.deepEqual(await wins(v1240), [1, 0]);
    await report(v1240, "duos", { playlistName: "Playlist_Cobalt_Duos_P_Respawn" });
    assert.deepEqual(await wins(v1240), [1, 1]);
    await report(v1240, "unnamed", {});
    assert.deepEqual(await wins(v1240), [2, 1], "the id alone is the squads', as before");
    assert.deepEqual(await wins("14312695"), [2, 1], "and on 14.10, whose paks still have both");
    assert.deepEqual(resultRulesOf(24524, "14312695", "Playlist_Cobalt_Duos_P_Respawn"), { unrecorded: false, rewardless: false, noStats: false });

    assert.equal((await post(backend.port, "/admin/api/matchmaking/config", undefined, { bots: { skill: "epic" } })).status, 200);
    const file = path.join(backend.dataDir, "accounts", player.accountId, "stats.json");
    const mmr = () => JSON.parse(fs.readFileSync(file, "utf8")).mmr.rating;
    const before = mmr();
    await as("14312695", "POST", "/fortnite/api/game/v2/battleroyale/recordresults", server, { playlistId: 24524, matchId: "infield", playlistName: "Playlist_Cobalt_Squads_P_Respawn",
      results: [{ accountId: player.accountId, place: 8, kills: 0, secondsAlive: 900 }] });
    assert.equal(mmr() - before, mmrChange({ rating: before, place: 8, teams: 16 }), "8th of 16 teams, not of 100");
    // Both are kept apart in the file, the unnamed one under the id.
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.deepEqual(Object.keys(saved.playlists).sort(), ["24524", "playlist_cobalt_duos_p_respawn"]);
    assert.equal(playlistNameOfId(24524, v1240), "playlist_cobalt_squads_p_respawn");
  } finally {
    await backend.close();
  }
});

test("Slide Duos' wins under its old id and under its name are added up", async () => {
  const v820 = "5625478";
  const backend = await startBackend();
  try {
    const server = await dedicatedServerToken(backend.port);
    const headers = (token) => ({ "User-Agent": `Fortnite/++Fortnite+Release-8.20-CL-${v820} Windows/10.0.19045.1.256.64bit`, "Content-Type": "application/json", Authorization: `bearer ${token}` });
    const player = await userLogin(backend.port, "SlidePlayer");
    for (const more of [{}, { playlistName: "Playlist_Slide_Duos" }]) {
      await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/game/v2/battleroyale/recordresults", headers: headers(server) },
        JSON.stringify({ playlistId: 161, matchId: `slide${Object.keys(more).length}`, countWins: true, ...more, results: [{ accountId: player.accountId, place: 1, kills: 0, secondsAlive: 60 }] }));
    }
    const statsOf = async ({ accountId }) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `/fortnite/api/statsv2/account/${accountId}`,
      headers: headers(player.token) })).body.stats;
    assert.equal((await statsOf(player)).br_placetop1_keyboardmouse_m0_playlist_slide_duos, 2);
    // The later time is the playlist's, whichever of the two has it.
    for (const [name, underId, underName] of [["SlideOld", 2000, 1000], ["SlideNew", 1000, 2000]]) {
      const other = await userLogin(backend.port, name);
      fs.writeFileSync(path.join(backend.dataDir, "accounts", other.accountId, "stats.json"), JSON.stringify({ playlists: {
        161: { placetop1: 1, kills: 3, matchesplayed: 4, secondsplayed: 120, score: 10, lastmodified: underId },
        playlist_slide_duos: { placetop1: 2, kills: 5, matchesplayed: 6, secondsplayed: 180, score: 20, lastmodified: underName } } }));
      const stats = await statsOf(other);
      assert.deepEqual(["placetop1", "kills", "matchesplayed", "minutesplayed", "score", "lastmodified"].map((stat) => stats[`br_${stat}_keyboardmouse_m0_playlist_slide_duos`]),
        [3, 8, 10, 5, 30, 2000], name);
    }
  } finally {
    await backend.close();
  }
});
