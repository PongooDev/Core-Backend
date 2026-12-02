import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { dustyDepotLab, tiltedTown, urgentMission1CalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockSlab, configureEvents, lobbySeason9, lobbySeason10, urgentMission1, urgentMission2 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hasLtm, isHeldLtm } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { riftZonesStates, urgentMissionsFlagsNow, urgentMissionsStates } from "../src/events/seasonx.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions } from "../src/profiles/athena.js";
import { configureChallenges, levelUpChallengeBundle } from "../src/profiles/challenges.js";
import { buildOfSeason, buyBattlePass, takeUpSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { lobbyFor } from "../src/services/content/pages.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 10.00, Season X's first build: CL-7704164 (Content Update v10.00, 6 August 2019) on its own data
// (gamedata/7704164), and CL-7658179 (Update v10.00, 1 August), which has no paks here, on CL-7704164's. Season X's Battle
// Pass and its Missions with their prestige (ChallengeBundleLevelUp), the Urgent Missions, the Season X lobby, Dusty
// Depot's lab and Tilted Town, the Block, Team Rumble and Arsenal, and Season X's default-mode tiles.
const v1000 = "7704164";
const v10000 = "7658179";
const v941 = "7609292";
const userAgent1000 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.00-CL-7704164";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const seasonX = { mode: "auto", seasonStarts: { 10: "2019-08-01" } };
const typesOf = (states) => states[0]?.events.map(({ eventType }) => eventType) ?? [];

test("10.00 is two builds, both 10.00, on CL-7704164's data: Season X", () => {
  assert.equal(versionOf(v1000), "10.00");
  assert.equal(versionOf(v10000), "10.00");
  assert.deepEqual(allowedBuildList(["10.00"]).sort(), [v10000, v1000]);
  assert.equal(dataBuild(v1000), v1000);
  assert.equal(dataBuild(v10000), v1000, "Update v10.00's build plays on the Content Update's data");
  assert.equal(dataBuild(v941), v941, "9.41 keeps its own data");
  assert.equal(releasedOn(v10000), Date.UTC(2019, 7, 1));
  assert.equal(releasedOn(v1000), Date.UTC(2019, 7, 6));
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  assert.equal(buildOfSeason(10), "9380822", "10.40 is Season X's newest data");
  for (const build of [v1000, v10000]) {
    const season = inBuild(build, athenaSeason);
    assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [10, "BRSeason10", 100]);
  }
});

test("Season X's Missions: their quests come as challenges are done, the prestige ones after a level up", () => {
  inBuild(v1000, () => {
    const bundle = athenaChallengeBundles().missionbundle_s10_01a;
    assert.deepEqual(bundle.quests.map(({ grantWithBundle, unlockType, unlockValue }) => (grantWithBundle ? "G" : `${unlockType[0]}${unlockValue}`)),
      ["G", "G", "G", "C1", "C2", "C3", "C4", "B1", "B1", "B1", "C8", "C9", "C10", "C11"]);
    assert.deepEqual(bundle.completionSteps.filter(({ prestige }) => prestige).map(({ count }) => count), [7]);
    assert.equal(athenaChallengeSchedules().season10_mission_schedule.bundles[2].unlockValue, 9);
  });
  configureChallenges({ challengeUnlock: { season10: { mode: "manual", manualWeeks: 10 } } });
  try {
    inBuild(v1000, () => {
      const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-missions-"));
      try {
        const session = openSession(createProfileStore(dataDir), "player");
        takeUpSeason(session);
        athenaQuestLogin(session);
        const items = () => session.profile("athena").profile.items;
        const held = (questId) => Object.entries(items()).find(([, item]) => item.templateId.toLowerCase() === `quest:${questId}`);
        const bundleItem = () => Object.entries(items()).find(([, item]) => item.templateId === "ChallengeBundle:missionbundle_s10_01a");
        assert.equal(bundleItem(), undefined, "the Missions are the Battle Pass's");
        buyBattlePass(session, seasonRewardFunctions());
        athenaQuestLogin(session);
        const quests = athenaChallengeBundles().missionbundle_s10_01a.quests.map(({ quest }) => quest);
        assert.ok(bundleItem(), "the Battle Pass gives Mission 1");
        assert.deepEqual(quests.map((quest) => Boolean(held(quest))), quests.map((_, index) => index < 3));
        const complete = (questId) => advanceAthenaObjectives(session,
          getAthenaQuest(questId).objectives.map(({ name, count }) => ({ statName: name, count })));
        complete(quests[0]);
        assert.ok(held(quests[3]), "one done: the fourth comes");
        assert.equal(held(quests[4]), undefined);
        for (const quest of quests.slice(1, 7)) complete(quest);
        assert.equal(bundleItem()[1].attributes.num_quests_completed, 7);
        assert.equal(bundleItem()[1].attributes.max_allowed_bundle_level, 1, "the seventh lets the bundle level up");
        assert.equal(held(quests[7]), undefined, "the prestige quests wait for the level up");
        assert.deepEqual(levelUpChallengeBundle(session, bundleItem()[0], seasonRewardFunctions()), { level: 1 });
        for (const quest of quests.slice(7, 10)) assert.ok(held(quest), quest);
        assert.equal(held(quests[10]), undefined);
        complete(quests[7]);
        assert.ok(held(quests[10]), "eight done: the next prestige quest comes");
        assert.deepEqual(levelUpChallengeBundle(session, bundleItem()[0], seasonRewardFunctions()), { error: "invalid_parameter" });
        assert.deepEqual(levelUpChallengeBundle(session, "nobundle", seasonRewardFunctions()), { error: "item_not_found" });
      } finally {
        fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
    });
  } finally {
    configureChallenges(undefined);
  }
});

test("10.00's lobby is Season X's; Season 9's lobby ends with 9.41", () => {
  for (const build of [v1000, v10000]) {
    const flags = activeEventFlags(build);
    assert.ok(flags.includes(lobbySeason10), build);
    assert.equal(flags.includes(lobbySeason9), false, build);
    assert.equal(flags.includes(urgentMission1), false, "only by its dates");
  }
  assert.equal(activeEventFlags(v941).includes(lobbySeason10), false);
  assert.deepEqual(eventCard("seasonXLobby").ranges, [[7658179, 9380822]]);
});

test("the Urgent Missions: B.R.U.T.E. Squad from 2 August, Shootout At Sundown from 8 to 15 August, a quest a day", () => {
  inBuild(v1000, () => {
    const schedule = athenaChallengeSchedules().schedule_br_s10_daily_week01;
    assert.equal(schedule.eventName, urgentMission1);
    assert.deepEqual(athenaChallengeBundles().questbundle_br_s10_daily_week01.quests.map(({ unlockValue }) => unlockValue ?? 0), [0, 1, 2, 3, 4, 5, 6]);
  });
  withConfig(seasonX, () => {
    const types = (iso, build = v1000) => typesOf(inBuild(build, () => urgentMissionsStates(at(iso))));
    assert.deepEqual(types("2019-08-01T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-02T12:00:00Z"), [urgentMission1, urgentMission1CalendarEvent]);
    assert.deepEqual(types("2019-08-10T12:00:00Z").filter((name) => name.startsWith("EventFlag.")), [urgentMission2]);
    assert.deepEqual(types("2019-08-16T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-02T12:00:00Z", v941), [], "9.41 has none");
    assert.equal(inBuild(v1000, () => eventDaysOf(urgentMission1, at("2019-08-05T12:00:00Z"))), 3);
    assert.equal(inBuild(v1000, () => eventDaysOf(urgentMission2, at("2019-08-10T12:00:00Z"))), 2);
  });
  withConfig({ ...seasonX, season4Flags: { overrides: { [urgentMission2]: "off" } } }, () => {
    assert.deepEqual(inBuild(v1000, () => urgentMissionsFlagsNow(at("2019-08-10T12:00:00Z"))), [], "switched off, never");
  });
  assert.deepEqual(season4Flag(urgentMission1).builds, [7658179, 9380822]);
});

test("Season X's map: Dusty Depot's lab stage by stage, Tilted Town from 6 August, on 10.00 only", () => {
  withConfig(seasonX, () => {
    const types = (iso, build = v1000) => typesOf(inBuild(build, () => riftZonesStates(at(iso)))).sort();
    assert.deepEqual(types("2019-08-02T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-05T12:00:00Z"), [dustyDepotLab(1)]);
    assert.deepEqual(types("2019-08-07T12:00:00Z"), [dustyDepotLab(2), tiltedTown].sort());
    assert.deepEqual(types("2019-08-20T12:00:00Z"), [dustyDepotLab(4), tiltedTown].sort());
    assert.deepEqual(types("2019-09-25T12:00:00Z"), [dustyDepotLab(4)]);
    assert.deepEqual(types("2019-08-07T12:00:00Z", v941), []);
  });
});

test("10.00's Block: Tasty Tropics, then Dome Town from 6 August", () => {
  assert.equal(blockEventOf(v1000)?.id, "block1000");
  assert.equal(blockEventOf(v10000)?.id, "block1000");
  withConfig(seasonX, () => {
    for (const [day, slab] of [["08-01", 1], ["08-05", 1], ["08-06", 2], ["10-10", 2]]) {
      assert.deepEqual(typesOf(inBuild(v1000, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
});

test("10.00's modes: Team Rumble in 50v50's place, Arsenal on the Content Update, Season 9's modes held", () => {
  for (const build of [v1000, v10000]) {
    for (const id of ["teamRumbleSeasonX", "creative", "playgroundV2"]) assert.equal(hasLtm(id, build), true, `${id} ${build}`);
  }
  assert.equal(hasLtm("arsenalSeasonX", v1000), true);
  assert.equal(hasLtm("arsenalSeasonX", v10000), false, "Arsenal came with Content Update v10.00");
  assert.equal(isHeldLtm("fiftyFiftySeason9", v1000), true, "50v50 left 10.00's lobby but its playlist stays");
  assert.equal(isHeldLtm("hordeRush", v1000), true);
  assert.equal(hasLtm("teamRumbleSeasonX", v941), false);
  assert.deepEqual(buildPlaylists[v10000], buildPlaylists[v1000]);
  assert.deepEqual(buildPlaylists[v1000].Playlist_50v50, [50, 2, 50, 4]);
});

test("Season X's own default-mode tiles on 10.00; 9.41 keeps Season 9's (#478: its launch Solo, BR_LobbyTileArt for Duos and Squads)", () => {
  for (const [playlist, tile] of [["Playlist_DefaultSolo", "10BR_Launch_ModeTiles_Solo"], ["Playlist_DefaultDuo", "10BR_Launch_ModeTiles_Duos"],
    ["Playlist_DefaultSquad", "10BR_Launch_ModeTiles_Squad"]]) {
    assert.ok(epicPlaylistImageOf(playlist, v1000).includes(`/playlistinformation/v94/${tile}-1024x512-`), playlist);
    assert.ok(epicPlaylistImageOf(playlist, v10000).includes(tile), playlist);
    assert.ok(epicPlaylistImageOf(playlist, v941).includes(playlist === "Playlist_DefaultSolo" ? "09BR_Launch_ModeTiles_Solo" : "BR_LobbyTileArt"), playlist);
  }
});

test("10.00 answers ChallengeBundleLevelUp, and its timeline has Season X's lobby", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonX1000");
    const headers = { "User-Agent": userAgent1000, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const answer = await send({ host: "127.0.0.1", port: backend.port, method: "POST", headers,
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/ChallengeBundleLevelUp?profileId=athena&rvn=-1` },
    JSON.stringify({ bundleIdToLevel: "nobundle" }));
    assert.equal(answer.body.errorCode, "errors.com.epicgames.fortnite.item_not_found");
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason10), JSON.stringify(names));
    // LobbyBG_Season10's Frontend_Lobby_Background takes its stage from the page's lobby section.
    const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game", headers });
    assert.equal(page.status, 200);
    assert.equal(page.body.lobby?.stage, "seasonx");
  } finally {
    backend.close();
  }
});

test("Season X's lobby stage on 10.00's two CLs to 10.20; 9.30 and 9.40 summer, 9.41 the World Cup (#453), none before 9.30", () => {
  for (const build of ["7658179", "7704164", "7955722", "8456527"]) assert.equal(lobbyFor(build)?.stage, "seasonx", build);
  for (const build of ["7095426", "7315705"]) assert.equal(lobbyFor(build)?.stage, "summer", build);
  assert.equal(lobbyFor("7609292")?.stage, "worldcup");
  for (const build of ["6922310", "6822798", "6337466", undefined]) assert.equal(lobbyFor(build), null, String(build));
  for (const build of ["7095426", "7609292", "7704164"]) {
    assert.equal(lobbyFor(build)._title, "lobby");
    assert.equal(lobbyFor(build).backgroundimage, undefined, build);
  }
});
