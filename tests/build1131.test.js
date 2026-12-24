import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard, eventSchedules } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags } from "../src/events/datedflags.js";
import { activeEventFlags, configureEvents, dungeonsFlag, holidayDeco, lobbySeason11, lteCoinCollectXP, lteGalileo, lteWinterfest, lteWinterfest2019,
  winterfestTree } from "../src/events/events.js";
import { frostnite2019WeekNow, season11Frostnite } from "../src/events/frostnite2019.js";
import { galileo1130States, galileoChallengesFlagsNow, galileoLootRows } from "../src/events/galileo2019.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { season11WinterFest1, season11WinterFest2 } from "../src/events/hollyjollyransom.js";
import { eventQuestLine } from "../src/events/quests.js";
import { hasLtm, ltmOn, ltms } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { winterfestFlagsNow, winterfestStates } from "../src/events/winterfest2019.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaObjectiveStat, athenaRewardGraphs, athenaSeason } from "../src/gamedata/athena.js";
import { grantAthenaQuest, recordMatchProgress } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dataBuild } from "../src/gamedata/read.js";
import { trackChanges } from "../src/profiles/changes.js";
import { rewardKeysLeft, settleRewardGraphs } from "../src/profiles/rewardgraphs.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { playlistTeamsOf, teamsOfPlaylist } from "../src/matchmaking/service.js";
import { crackshotId, merryHellMazeGenerator } from "../src/world/crackshot.js";
import { landmarkMissions } from "../src/world/landmarks.js";
import { missionObjectives, questPath } from "../src/world/quests.js";
import { worldInfo } from "../src/world/theaters.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.31 (CL-10800459, Update v11.31, 18 December 2019), Chapter 2 Season 1's eighth build, on its own data
// (gamedata/10800459).
const v1131 = "10800459";
const v1130 = "10708866";
const userAgent1131 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.31-CL-10800459";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const at = (iso) => new Date(iso);
const season11 = (dated = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, datedFlags: sanitizeDatedFlags(dated) });

test("11.31 is CL-10800459 on its own data, Chapter 2 Season 1's Battle Pass as 11.30's", () => {
  assert.equal(versionOf(v1131), "11.31");
  assert.deepEqual(allowedBuildList(["11.31"]), [v1131]);
  assert.equal(dataBuild(v1131), v1131);
  assert.equal(dataBuild(v1130), v1130, "11.30 keeps its own data");
  assert.equal(releasedOn(v1131), Date.UTC(2019, 11, 18));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard]);
  assert.deepEqual(pass(v1131), pass(v1130));
  const added = Object.keys(inBuild(v1131, athenaCosmetics)).filter((id) => !inBuild(v1130, athenaCosmetics)[id]);
  assert.deepEqual(added.sort(), ["AthenaDance:eid_bannerflagwave", "AthenaGlider:glider_id_189_galileozeppelinfemale_353ic"]);
  const schedules = inBuild(v1131, athenaChallengeSchedules);
  assert.equal(schedules.season11_schedule_event_winterfest.eventName, lteWinterfest2019);
  assert.equal(schedules.season11_schedule_event_coincollect.eventName, lteCoinCollectXP);
});

test("11.31's Winterfest Lodge graph: 14 presents behind ERG.Node.A.1, a key a day to 14, each in GB_WinterfestReward", () => {
  const graph = inBuild(v1131, athenaRewardGraphs).winterfest;
  assert.deepEqual(inBuild(v1130, athenaRewardGraphs), {}, "11.30's data has none");
  assert.deepEqual([graph.eventFlag, graph.rewardKeysInternally, graph.rewardKeyInitialCount, graph.rewardKeyMaxCount], [lteWinterfest, true, 1, 14]);
  assert.equal(graph.nodes.length, 14);
  const node = (id) => graph.nodes.find(({ node: name }) => name === id);
  assert.deepEqual(node("ERG.Node.A.2").parentNodes, ["ERG.Node.A.1"]);
  assert.deepEqual(node("ERG.Node.B.1").parentNodes, []);
  assert.deepEqual(node("ERG.Node.A.1").rewards.map(({ templateId, giftBox }) => [templateId.toLowerCase(), giftBox]),
    [["athenacharacter:cid_645_athena_commando_f_wolly", "GiftBox:gb_winterfestreward"]]);
  const epoch = "2019-12-18T14:00:00.000Z";
  const keys = (iso, used = 0) => rewardKeysLeft(graph, { unlock_epoch: epoch, unlock_keys_used: used }, Date.parse(iso));
  assert.deepEqual([keys("2019-12-18T13:00:00Z"), keys("2019-12-18T15:00:00Z"), keys("2019-12-20T15:00:00Z"), keys("2019-12-20T15:00:00Z", 2), keys("2020-02-01T00:00:00Z")],
    [0, 1, 3, 1, 14]);
});

test("11.31's Lodge keys: the graph's key token holds every key unlocked so far, topped up a day at a time (#501)", () => inBuild(v1131, () => {
  const profile = { items: {}, stats: { attributes: {} } };
  const session = { accountId: "lodge", profile: () => trackChanges(profile) };
  const flags = { [lteWinterfest.toLowerCase()]: "2019-12-18T14:00:00.000Z" };
  const token = () => Object.values(profile.items).find(({ templateId }) => templateId === "Token:athenawinterfest_key");
  settleRewardGraphs(session, flags, Date.parse("2019-12-18T15:00:00Z"));
  assert.ok(profile.items["AthenaRewardGraph:winterfest"]);
  assert.equal(token().quantity, 1);
  settleRewardGraphs(session, flags, Date.parse("2019-12-21T15:00:00Z"));
  assert.equal(token().quantity, 4);
  settleRewardGraphs(session, flags, Date.parse("2020-02-01T00:00:00Z"));
  assert.equal(token().quantity, 14);
  assert.equal(Object.values(profile.items).filter(({ templateId }) => templateId === "Token:athenawinterfest_key").length, 1);
}));

test("Winterfest 2019 on 11.31: the Lodge, its tree, the decor and the challenges from 18 December 2019 to 7 January 2020", () => {
  const on = (iso, config = season11(), build = v1131) => withConfig(config, () => (winterfestStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const all = [lteWinterfest, "CalendarEvent_Season11_WinterFest", winterfestTree, holidayDeco, lteWinterfest2019, "CalendarEvent_Season11_Winterfest2019",
    "TopSecret"].sort();
  // The island's snow (BP_ApolloSnowSetup's calendar events) around it: falling from 10 December, deep from Christmas Day,
  // melted by 14 January.
  const snow = (...flags) => [...all, ...flags].sort();
  const unvault = (day) => `EventFlag.Unvaulting.Day${day}`;
  assert.deepEqual(on("2019-12-09T12:00:00Z"), []);
  assert.deepEqual(on("2019-12-11T12:00:00Z"), ["WP1"]);
  assert.deepEqual(on("2019-12-18T13:00:00Z"), ["WP1", "WSL0"]);
  assert.deepEqual(on("2019-12-18T14:00:00Z"), snow("WP1", "WSL0", unvault(2)));
  assert.deepEqual(on("2019-12-22T12:00:00Z"), snow("WSFX2", "WSL0", unvault(5)));
  assert.deepEqual(on("2019-12-24T20:00:00Z"), snow("WSFX2", "WSL1", unvault(8)));
  assert.deepEqual(on("2019-12-25T12:00:00Z"), snow("WSL2", unvault(8)));
  assert.deepEqual(on("2019-12-30T12:00:00Z"), snow("WSFX3F", "WSL2", unvault(13)));
  assert.deepEqual(on("2020-01-07T13:00:00Z"), snow("WSL3"));
  assert.deepEqual(on("2020-01-07T14:00:00Z"), ["WSL3"]);
  assert.deepEqual(on("2020-01-14T04:00:00Z"), []);
  const deepening = withConfig(season11(), () => winterfestStates(at("2019-12-24T20:00:00Z"), v1131)[0].events.find(({ eventType }) => eventType === "WSL1"));
  assert.deepEqual([deepening.activeSince, deepening.activeUntil], ["2019-12-24T16:00:00.000Z", "2019-12-25T04:00:00.000Z"], "WSL1's ramp runs over its window");
  assert.deepEqual(on("2019-12-20T00:00:00Z", season11(), v1130), [], "11.30's paks have no Lodge");
  assert.deepEqual(on("2019-12-20T00:00:00Z", season11({ winterfest1131: { mode: "off" } })), []);
  const flags = withConfig(season11(), () => winterfestFlagsNow(at("2019-12-20T00:00:00Z"), v1131));
  assert.equal(flags[lteWinterfest.toLowerCase()], "2019-12-18T14:00:00.000Z");
  // A switch turned on serves its flag outside the dates, and another 11.31 switch (the crash sites) leaves Winterfest's
  // alone: the athena login and the fireplace read these.
  const switched = (overrides) => withConfig({ ...season11(), season4Flags: { overrides } }, () => winterfestFlagsNow(at("2020-02-01T00:00:00Z"), v1131));
  assert.deepEqual(switched({ [lteWinterfest2019]: "on", [lteWinterfest]: "on" }),
    { [lteWinterfest2019.toLowerCase()]: "2019-12-18T14:00:00.000Z", [lteWinterfest.toLowerCase()]: "2019-12-18T14:00:00.000Z" });
  assert.deepEqual(switched({ "EventFlag.Gal_Crashes": "on" }), {});
  assert.equal(datedEvent("winterfest1131").challenges, "Season11_Schedule_Event_Winterfest");
  assert.deepEqual(eventCard("winterfest1131").ranges, [[10800459, 10800459]]);
  assert.ok(season4Flag(winterfestTree));
});

test("11.31's lobby and shop background: Winterfest's winter19 while the Lodge is served, Season 11's otherwise (#984)", () => {
  const stage = (iso, config = season11(), build = v1131) => withConfig(config, () => {
    const section = dynamicBackgroundsFor(build, at(iso));
    return [...section.backgrounds.backgrounds.map(({ stage: own }) => own), section.lastModified];
  });
  const winter = ["winter19", "winter19", "2026-12-07T00:00:00.000Z"];
  assert.deepEqual(stage("2019-12-18T13:00:00Z").slice(0, 2), ["season11", "season11"]);
  assert.deepEqual(stage("2019-12-18T14:00:00Z"), winter);
  assert.deepEqual(stage("2020-01-06T12:00:00Z"), winter);
  assert.deepEqual(stage("2020-01-07T14:00:00Z").slice(0, 2), ["season11", "season11"]);
  assert.deepEqual(stage("2019-12-20T00:00:00Z", season11({ winterfest1131: { mode: "off" } })).slice(0, 2), ["season11", "season11"]);
  assert.deepEqual(stage("2020-02-01T00:00:00Z", { ...season11(), season4Flags: { overrides: { [lteWinterfest]: "on" } } }), winter);
  assert.deepEqual(stage("2019-12-20T00:00:00Z", season11(), v1130).slice(0, 2), ["season11", "season11"], "11.30 has no Winterfest");
});

test("Winterfest's unvaulted weapon of the day: EventFlag.Unvaulting.Day2 to Day20, 18 December 2019 to 6 January 2020", () => {
  const unvaults = (iso, config = season11(), build = v1131) => withConfig(config, () => (winterfestStates(at(iso), build)[0]?.events ?? [])
    .filter(({ eventType }) => eventType.startsWith("EventFlag.Unvaulting.")));
  assert.deepEqual(unvaults("2019-12-17T20:00:00Z"), [], "Day1 (17 December) came before the event");
  for (let day = 2; day <= 20; day += 1) {
    const since = new Date(Date.parse("2019-12-18T14:00:00Z") + (day - 2) * 86400000);
    const served = unvaults(new Date(since.getTime() + 3600000).toISOString());
    assert.deepEqual(served.map(({ eventType, activeSince, activeUntil }) => [eventType, activeSince, activeUntil]),
      [[`EventFlag.Unvaulting.Day${day}`, since.toISOString(), new Date(since.getTime() + 86400000).toISOString()]], `Day${day}`);
  }
  assert.deepEqual(unvaults("2020-01-06T15:00:00Z"), [], "Day21 (6 January) isn't served");
  assert.deepEqual(unvaults("2019-12-20T00:00:00Z", season11(), v1130), [], "11.30 has no Winterfest");
  assert.deepEqual(unvaults("2019-12-20T00:00:00Z", season11({ winterfest1131: { mode: "off" } })), []);
});

test("Winterfest's LTMs on 11.31, a mode a day by Original dates, off otherwise; their teams the 11.31 assets'", () => {
  const days = [["arsenalWinterfest1131", [1, 7]], ["groundGameWinterfest1131", [2, 9]], ["oneShotWinterfest1131", [3, 12]],
    ["highExplosivesWinterfest1131", [4, 16]], ["solidGoldWinterfest1131", [5, 13]], ["sniperShootoutWinterfest1131", [6, 14]],
    ["siphonWinterfest1131", [8, 15]], ["wicksBountyWinterfest1131", [10, 11]], ["solidGoldDuosWinterfest1131", [17, 18, 19]]];
  const on = (id, day, settings = { ltmOriginalDates: true }, build = v1131) => withConfig(season11(), () => inBuild(build, () =>
    ltmOn(id, build, settings, new Date(Date.parse("2019-12-18T15:00:00Z") + (day - 1) * 86400000))));
  for (const [id, own] of days) {
    assert.equal(hasLtm(id, v1130), false, id);
    for (let day = 0; day <= 20; day += 1) assert.equal(on(id, day), own.includes(day), `${id} day ${day}`);
    assert.equal(on(id, own[0], {}), false, `${id}: off without Original dates`);
    assert.equal(on(id, 30, { matchmakingModes: { [id]: true } }), true, `${id}: the admin's switch`);
  }
  // Each day has its one mode.
  for (let day = 1; day <= 19; day += 1) assert.equal(days.filter(([id]) => on(id, day)).length, 1, `day ${day}`);
  assert.deepEqual(teamsOfPlaylist(999, v1131), { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 }, "Arsenal: 16 players on 11.31");
  assert.deepEqual(playlistTeamsOf("10800459:0:NAE:playlist_wax_squads", v1131), { maxTeamCount: 72, maxTeamSize: 4, maxSquadSize: 4 });
  assert.deepEqual(teamsOfPlaylist(251, v1131), { maxTeamCount: 100, maxTeamSize: 2, maxSquadSize: 2 });
  assert.equal(teamsOfPlaylist(6635, v1131), null, "Battle Lab is party only");
});

test("11.31 keeps 11.30's lobby, intro, Dungeons, Holly Jolly Ransom, Frostnite, the Star Wars map and challenges; Battle Lab off until switched on", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1131);
    for (const flag of [lobbySeason11, dungeonsFlag]) assert.ok(flags.includes(flag), flag);
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1131, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "creative", "tutorial", "arenaSolo", "arenaSquads", "battleLab"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1131) && Number(v1131) <= last, id);
  }
  const playground = ltms.find((ltm) => ltm.id === "playgroundV2").builds;
  assert.ok(playground[1] < Number(v1131), "Update v11.31 moved Playground into Creative");
  const battleLab = ltms.find((ltm) => ltm.id === "battleLab");
  assert.deepEqual([battleLab.playlistId, battleLab.playlistName, battleLab.defaultOn, battleLab.newIn], [6635, "Playlist_BattleLab", undefined, undefined]);
  assert.deepEqual(buildPlaylists[v1131].Playlist_Gungame_Reverse, [999, 16, 1, 1]);
  const gal = withConfig(season11(), () => (galileo1130States(at("2019-12-20T12:00:00Z"), v1131)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  assert.deepEqual(gal, ["Gal_Crashes", "Risky_001"]);
  assert.ok(withConfig(season11(), () => galileoChallengesFlagsNow(at("2019-12-20T12:00:00Z"), v1131)).includes(lteGalileo));
  for (const id of ["hollyJollyRansom", "frostnite2019", "galileo1130", "galileoChallenges1130", "season11Lobby", "dungeons2019"]) {
    assert.ok(eventSchedules({}).find((card) => card.id === id).ranges.some(([from, to]) => from <= Number(v1131) && Number(v1131) <= to), id);
  }
});

// Season 11's replay set so that the real clock stands at a day of Epic's season.
const onReplay = (iso, run) => {
  // seasonStarts keeps only the day (seasonStart): a UTC-midnight start puts the clock on the day of `iso` at the real time of day.
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2019-10-15T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 11: new Date(start).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};

test("Save the World's holidays carry to 11.31: Holly Jolly Ransom and Frostnite with Frosty Turf", () => {
  onReplay("2019-12-20T12:00:00Z", () => inBuild(v1131, () => {
    const flags = activeEventFlags(v1131);
    for (const flag of [season11WinterFest1, season11Frostnite]) assert.ok(flags.includes(flag), flag);
    assert.equal(frostnite2019WeekNow().name, "Frosty Turf");
  }));
});

test("Season's Hauntings from 26 December: G1 at quest login, its line to the Shark Attack! launcher, the maze in Crackshot's Neighborhood", () => {
  const place = () => {
    const world = worldInfo();
    const index = world.theaters.findIndex(({ uniqueId }) => uniqueId === crackshotId);
    return { tiles: world.theaters[index].tiles, missions: world.missions[index].availableMissions };
  };
  const mazes = () => place().missions.filter(({ missionGenerator }) => missionGenerator === merryHellMazeGenerator);
  onReplay("2019-12-25T12:00:00Z", () => inBuild(v1131, () => {
    assert.ok(!activeEventFlags(v1131).includes(season11WinterFest2));
    assert.ok(!eventQuests().includes("s11_fetch_quest_g1"));
    assert.deepEqual([place().tiles.length, mazes().length], [18, 0]);
  }));
  onReplay("2019-12-26T12:00:00Z", () => {
    inBuild(v1131, () => {
      for (const flag of [season11WinterFest1, season11WinterFest2]) assert.ok(activeEventFlags(v1131).includes(flag), flag);
      assert.ok(eventQuests().includes("s11_fetch_quest_g1"));
      for (const questId of ["s11_landmark_quest_g6", "s11_fetch_quest_g7"]) assert.ok(eventQuestLine(season11WinterFest2).has(questId), questId);
      assert.deepEqual([place().tiles.length, mazes().length], [27, 9]);
      assert.ok(place().tiles.some(({ linkedQuests }) => linkedQuests.some(({ questDefinition }) => /S11_Landmark_Quest_G6/i.test(questDefinition))));
    });
    assert.ok(!activeEventFlags("10708866").includes(season11WinterFest2), "11.30 came before the content update");
  });
});

test("11.31's Lodge: the graph at quest login, a present a day with UnlockRewardNode, the fireplace's Supercharged XP", async () => {
  const backend = await startBackend();
  try {
    {
      // Start now on the Winterfest card: the Lodge's first day, one key.
      assert.equal((await post(backend.port, "/admin/api/events/schedule", null, { event: "winterfest1131", mode: "now" })).status, 200);
      const player = await userLogin(backend.port, "Crackshot1131");
      const headers = { "User-Agent": userAgent1131, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
      const mcp = (command, profileId, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`, headers }, JSON.stringify(body));
      const { state, activeEvents } = (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers })).body
        .channels["client-events"].states[0];
      assert.equal(state.seasonNumber, 11);
      for (const flag of [lteWinterfest, winterfestTree, lteWinterfest2019]) assert.ok(activeEvents.some(({ eventType }) => eventType === flag), flag);
      const login = await mcp("ClientQuestLogin", "athena");
      const items = () => login.body.profileChanges[0].profile.items;
      const graph = Object.entries(items()).find(([, item]) => item.templateId === "AthenaRewardGraph:winterfest");
      assert.ok(graph, "the Lodge's graph");
      assert.deepEqual([graph[1].attributes.reward_nodes_claimed, graph[1].attributes.unlock_keys_used], [[], 0]);
      // The client opens a present only while Token:athenawinterfest_key's quantity less unlock_keys_used covers it (#501).
      const keyTokens = (profileItems) => Object.values(profileItems).filter(({ templateId }) => templateId.toLowerCase() === "token:athenawinterfest_key");
      assert.deepEqual(keyTokens(items()).map(({ quantity }) => quantity), [1], "the first day's key");
      assert.ok(Object.values(items()).some(({ templateId }) => templateId.toLowerCase() === "challengebundleschedule:season11_schedule_event_winterfest"));
      assert.equal((await mcp("UnlockRewardNode", "athena", { rewardGraphId: graph[0], nodeId: "ERG.Node.A.2" })).status, 400, "A.2 needs A.1");
      const first = await mcp("UnlockRewardNode", "athena", { rewardGraphId: graph[0], nodeId: "ERG.Node.A.1" });
      assert.equal(first.status, 200);
      assert.equal((await mcp("UnlockRewardNode", "athena", { rewardGraphId: graph[0], nodeId: "ERG.Node.A.1" })).status, 400, "already open");
      assert.equal((await mcp("UnlockRewardNode", "athena", { rewardGraphId: graph[0], nodeId: "ERG.Node.B.1" })).status, 400, "tomorrow's key");
      const athena = (await mcp("QueryProfile", "athena")).body.profileChanges[0].profile;
      assert.deepEqual([athena.items[graph[0]].attributes.reward_nodes_claimed, athena.items[graph[0]].attributes.unlock_keys_used], [["ERG.Node.A.1"], 1]);
      assert.deepEqual(keyTokens(athena.items).map(({ quantity }) => quantity), [1], "opening uses the key, the token keeps the count");
      const owned = Object.values(athena.items).map(({ templateId }) => templateId.toLowerCase());
      assert.ok(owned.includes("athenacharacter:cid_645_athena_commando_f_wolly"));
      const core = (await mcp("QueryProfile", "common_core")).body.profileChanges[0].profile;
      const boxes = Object.values(core.items).filter(({ templateId }) => templateId.toLowerCase() === "giftbox:gb_winterfestreward");
      assert.equal(boxes.length, 1);
      assert.equal(boxes[0].attributes.params.winterfestGift, "true");
      // The fireplace: what it asks for, at most 5,000 a 15 s step.
      const rested = async () => (await mcp("QueryProfile", "athena")).body.profileChanges[0].profile.stats.attributes.rested_xp ?? 0;
      const before = await rested();
      await mcp("RequestRestedStateIncrease", "athena", { timeToCompensateFor: 15, restedXpGenAccumulated: 1000 });
      assert.equal(await rested(), before + 1000);
      await mcp("RequestRestedStateIncrease", "athena", { timeToCompensateFor: 15, restedXpGenAccumulated: 999999 });
      assert.equal(await rested(), Math.min(before + 6000, 55540));
    }
    assert.throws(() => backend.unknownLog(v1131), "no request went unanswered");
  } finally {
    backend.close();
  }
});

test("11.31's loot tables still have the lightsabers at weight 0, so they get 11.30's rows with the crash sites", () => {
  const rows = (iso, config) => withConfig(config, () => galileoLootRows(v1131, at(iso)).map(({ row, value }) => [row, value]));
  assert.equal(rows("2019-12-20T12:00:00Z", season11()).length, 8);
  assert.deepEqual(rows("2019-12-20T12:00:00Z", season11())[0], ["WorldList.AthenaLoot.Weapon.Shotgun.24", 0.016]);
  assert.deepEqual(rows("2019-12-20T12:00:00Z", season11({ galileo1130: { mode: "off" } })), []);
});

// 11.30 to 11.50's data was extracted before the extractor read the tag containers that replaced the rows' tag strings in
// 11.30, so every objective stat row had lost its tags: "Eliminate opponents" (killingblow_athena_player, which the
// gameserver holds back for the match's results) was counted by nobody, and a duo win completed the solo, squad and Team
// Rumble wins too (Core-Backend #520, #529). The rows' tags are the neighbouring extractions' (11.21's, else 12.00's).
test("11.30 to 11.50's objective stat rows keep their tags: Eliminate opponents counts from the results, a duo win only the duo's", () => {
  for (const build of [v1130, v1131, "11039906", "11265652"]) {
    const row = inBuild(build, () => athenaObjectiveStat("killingblow_athena_player"));
    assert.deepEqual([row?.type, row?.sourceTags, row?.targetTags, row?.contextTags], ["Kill", "Homebase.Class", "Homebase.Class", "Athena.Playlist"], build);
    assert.equal(inBuild(build, () => athenaObjectiveStat("win_athena_solo"))?.contextTags, "Athena.Playlist.Solo", build);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-q1131-"));
  try {
    inBuild(v1131, () => {
      const session = openSession(createProfileStore(dir), "a1131000000000000000000000000520");
      const athena = session.profile("athena");
      const stretch = grantAthenaQuest(athena, "quest_s11_stretchgoals_elim_03");
      const daily = grantAthenaQuest(athena, "quest_s11_daily_elim");
      const soloWin = grantAthenaQuest(athena, "feat_season11_winsolos");
      const duoWin = grantAthenaQuest(athena, "feat_season11_winduos");
      recordMatchProgress(session, 10, { place: 1, kills: 4, maxTeamSize: 2 });
      recordMatchProgress(session, 10, { place: 7, kills: 3, maxTeamSize: 2 });
      const attributes = (id) => athena.profile.items[id].attributes;
      assert.equal(attributes(stretch).completion_quest_s11_stretchgoals_elim_03, 7);
      assert.equal(attributes(daily).completion_quest_s11_daily_elim, 5);
      assert.equal(attributes(duoWin).completion_feat_s11_winduos, 1);
      assert.equal(attributes(soloWin).completion_feat_s11_winsolos ?? 0, 0);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// Save the World's rows (objectivestats.json) had lost theirs too: no quest's Complete objective named its mission, so
// the landmark quests (Canny Valley's checked here) had no tile on the map to be done on.
test("11.30 to 11.50's Save the World stat rows keep their tags: the landmark quests are on the map, as on 11.21", () => {
  const landmarksOf = (build) => inBuild(build, () => {
    const placed = new Set(worldInfo(new Date("2026-11-14T12:00:00Z")).theaters.flatMap(({ tiles }) => tiles)
      .map(({ requirements }) => requirements?.activeQuestDefinition).filter(Boolean));
    return landmarkMissions.map(({ questId }) => questId).filter((questId) => placed.has(questPath(questId)));
  });
  const before = landmarksOf("10481509");
  assert.ok(before.includes("cannyvalley_landmark_highnoon"));
  for (const build of [v1130, v1131, "11039906", "11265652"]) {
    const [objective] = inBuild(build, () => missionObjectives("cannyvalley_landmark_highnoon"));
    assert.deepEqual([objective?.missionTag, objective?.minimumDifficulty], ["Stat.Mission.Primary.Landmark.FightTheGunslinger", 24], build);
    assert.deepEqual(landmarksOf(build), before, build);
  }
});
