import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { activeEventFlags, blockbuster2018Phase1, blockbuster2020, configureEvents, deadpoolYachtCalendarEvent, dungeonsFlag, lobbySeason11, lobbySeason12,
  lobbySeason13, lobbyStwSeason12, partyRoyaleStageCalendarEvent, season12 } from "../src/events/events.js";
import { eventQuestLine } from "../src/events/quests.js";
import { floodWaterStates, waterLevelNow } from "../src/events/floodwater.js";
import { giantWhirlpoolEvent, giantWhirlpoolStates } from "../src/events/whirlpool.js";
import { ltmOn, ltms } from "../src/events/ltms.js";
import { update1260PluginSection } from "../src/events/update1260.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaDailyIds, athenaRewardGraphs, athenaSeason, dailyWeight, getAthenaQuest, seasonLevels } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, dailyRuntimeOptions, maxSeasonLevel, quickChallengesCardTemplateId, refreshAthenaDailies,
  rerollAthenaDaily } from "../src/profiles/athena.js";
import { unlockedGiftBoxOf } from "../src/profiles/giftboxes.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { mapDiscoveryQuests } from "../src/profiles/mapdiscovery.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { hasSeasonHistory, seasonMoment } from "../src/store/itemshop.js";
import { arenaEventId, arenaSeasonOf, createArenaStore } from "../src/tournaments/arena.js";
import { epicSeasonEvents, epicSeasonImageFiles, epicSeasonImagePath } from "../src/tournaments/epicseason.js";
import { enteredWindowOf } from "../src/tournaments/eventsservice.js";
import { matchPoints, scoringOf } from "../src/tournaments/store.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";

// Fortnite 13.00 (CL-13649278, Update v13.00, 17 June 2020), Chapter 2 Season 3's first build, on its own data
// (gamedata/13649278).
const v1300 = "13649278";
const v1320 = "13777676";
const v1261 = "13498980";
const at = (iso) => new Date(iso);
const lower = (id) => id.toLowerCase();
const season13 = (dated = {}) => ({ mode: "auto", seasonStarts: { 13: "2020-06-17" }, datedFlags: sanitizeDatedFlags(dated) });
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
const water = (iso, config = season13(), build = v1300) => withConfig(config, () => waterLevelNow(at(iso), build));
const waterEvents = (iso, config = season13(), build = v1300) =>
  withConfig(config, () => (floodWaterStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());

test("13.00 is CL-13649278 on its own data, Chapter 2 Season 3's XP-only Battle Pass", () => {
  assert.equal(versionOf(v1300), "13.00");
  assert.deepEqual(allowedBuildList(["13.00"]), [v1300]);
  assert.equal(dataBuild(v1300), v1300);
  assert.equal(dataBuild(v1261), v1261, "12.61 keeps its own data");
  assert.equal(releasedOn(v1300), Date.UTC(2020, 5, 17));
  assert.match(seasonName(13), /^Chapter 2 Season 3/);
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  const season = inBuild(v1300, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels, season.numSeasonLevels, season.xpOnlySeason], [13, "BRSeason13", 100, 1000, true]);
  assert.equal(season.battlePassOfferId, "3C1777684B7D65BECE90F28BB05CB4AF");
  assert.equal(season.battlePassLevelOfferId, "C677E22244C444256A79ACA0C59BAE7D");
  assert.equal(inBuild(v1261, athenaSeason).seasonNumber, 12, "12.61's season is as it was");
  assert.equal(inBuild(v1300, maxSeasonLevel), 1000);
  assert.ok(hasSeasonHistory(13));
  const offers = inBuild(v1300, () => battlePassOffers());
  assert.deepEqual(offers.map(({ offerId, battlePass, storefront }) => [offerId, battlePass, storefront]), [
    ["3C1777684B7D65BECE90F28BB05CB4AF", "pass", "BRSeason13"],
    ["core_br_season13_battlebundle", "bundle", "BRSeason13"],
    ["C677E22244C444256A79ACA0C59BAE7D", "tier", "BRSeason13"]
  ]);
});

test("13.00's Battle Pass: Ocean, Fade and the Build-A-Brella at tier 1, Eternal Knight at 100; S13BattlePassGB's wrap; the map's discovery", () => {
  const season = inBuild(v1300, athenaSeason);
  const tier = (level) => season.bookPaidRewards.find((entry) => entry.level === level).rewards.map(({ templateId }) => lower(templateId));
  for (const id of ["athenacharacter:cid_771_athena_commando_f_oceanrider", "athenacharacter:cid_777_athena_commando_m_racerzero",
    "rewardeventgraphpurchasetoken:s13_umbrellaselections_purchasetoken", "challengebundleschedule:season13_buildabrella_schedule"]) {
    assert.ok(tier(1).includes(id), id);
  }
  assert.ok(tier(100).includes("athenacharacter:cid_767_athena_commando_f_blackknight"));
  assert.ok(inBuild(v1300, athenaRewardGraphs).s13_umbrellaselections, "the Build-A-Brella's graph");
  assert.equal(inBuild(v1300, athenaChallengeSchedules).season13_buildabrella_schedule.eventName, lobbySeason13);
  assert.ok(Object.keys(inBuild(v1300, athenaCosmetics)).map(lower).includes("athenacharacter:cid_764_athena_commando_f_loofah"));
  assert.equal(unlockedGiftBoxOf("GiftBoxUnlock:S13BattlePassGB"), "GiftBox:GB_S13_Gifter");
  assert.deepEqual(mapDiscoveryQuests[13], ["quest_s11_discover_namedlocations", "quest_s11_discover_landmarks"]);
});

test("Blockbuster and Dungeons go on from 12.61 to 13.00: a finished quest stays finished, nothing is paid twice", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1300-"));
  try {
    const store = createProfileStore(dir);
    const on = (build, run) => inBuild(build, () => run(openSession(store, "a1300000000000000000000000000002")));
    withConfig({ mode: "auto" }, () => {
      const line = inBuild(v1261, () => new Set([...eventQuestLine(blockbuster2020), ...eventQuestLine(dungeonsFlag)]));
      const session = on(v1261, (opened) => opened);
      const items = () => session.profile("profile0").profile.items;
      const login = (build) => inBuild(build, () => clientQuestLogin({ session, notifications: [], profileId: "profile0" }));
      const quests = () => Object.fromEntries(Object.entries(items()).map(([itemId, item]) => [item.templateId.toLowerCase().replace("quest:", ""), itemId, item])
        .filter(([questId]) => line.has(questId)).sort().map(([questId, itemId, item]) => [questId, `${itemId} ${item.attributes.quest_state}`]));
      const instances = () => Object.values(items()).filter((item) => line.has(item.templateId.toLowerCase().replace("quest:", ""))).length;
      const paid = () => Object.values(items()).filter((item) => /^(accountresource|currency|hero|schematic|cardpack):/i.test(item.templateId))
        .map((item) => `${item.templateId.toLowerCase()} ${item.quantity}`).sort();

      login(v1261);
      const begun = Object.keys(quests());
      assert.ok(begun.length > 10, `${begun.length} quests begun`);
      const finished = [begun.find((questId) => questId.startsWith("blockbusterquest_")), begun.find((questId) => questId.startsWith("starlightquest_"))];
      for (const item of Object.values(items())) {
        if (finished.includes(item.templateId.toLowerCase().replace("quest:", ""))) item.attributes.quest_state = "Claimed";
      }
      login(v1261);
      const before = quests();
      const paidBefore = paid();
      for (const questId of finished) assert.match(before[questId], / Claimed$/, questId);

      login(v1300);
      assert.deepEqual(quests(), before, "13.00 is the same run");
      assert.deepEqual(paid(), paidBefore);

      // An account that was on a build without the events (13.20, or 13.00 before Core ran them there) lost its unfinished quests.
      login(v1320);
      assert.deepEqual(Object.keys(quests()), [...finished].sort());
      login(v1300);
      const back = quests();
      assert.deepEqual(Object.keys(back), Object.keys(before), "the unfinished ones come back");
      for (const questId of finished) assert.equal(back[questId], before[questId], questId);
      assert.equal(instances(), Object.keys(back).length, "one of each");
      login(v1300);
      assert.deepEqual(quests(), back);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("13.00's flags, playlists, modes, intro and Arena: Season 12's own end with 12.61, the Kingsman stays vaulted", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1300);
    for (const flag of [lobbySeason11, lobbySeason13, lobbyStwSeason12, partyRoyaleStageCalendarEvent]) assert.ok(flags.includes(flag), flag);
    for (const flag of [lobbySeason12, season12, deadpoolYachtCalendarEvent]) assert.ok(!flags.includes(flag), flag);
    for (const flag of [blockbuster2018Phase1, dungeonsFlag]) {
      assert.ok(inBuild(v1300, () => activeEventFlags(v1300)).includes(flag), `${flag}: Epic extended Dungeons and Blockbuster to 30 June 2020`);
      assert.ok(!activeEventFlags(v1320).includes(flag), `${flag}: over by 13.20`);
    }
    assert.ok(!activeEventFlags(v1261).includes(lobbySeason13));
  });
  assert.ok(apolloIntroBuilds.includes(Number(v1300)));
  const held = buildPlaylists[v1300];
  assert.equal(Object.keys(held).length, 74);
  for (const name of ["Playlist_Blitz_Solo", "Playlist_Toss_Squads", "Playlist_Snipers", "Playlist_Gungame_Reverse"]) assert.ok(!(name in held), name);
  assert.deepEqual(held.Playlist_Papaya, buildPlaylists[v1261].Playlist_Papaya);
  for (const id of ["teamRumbleSeason13", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "partyRoyale", "tournamentS13Trios"]) {
    assert.ok(inRange(ltm(id).builds, v1300), id);
  }
  for (const id of ["teamRumbleSeason12", "operationDropzone", "operationPayload", "operationInfiltration", "tournamentS12Solo", "theDevice"]) {
    assert.ok(!inRange(ltm(id).builds, v1300), id);
  }
  const settings = { matchmakingModes: {} };
  assert.equal(ltmOn("partyRoyale", v1300, settings, at("2020-07-01T12:00:00Z")), true);
  assert.equal(ltmOn("teamRumbleSeason13", v1300, settings, at("2020-07-01T12:00:00Z")), true);
  assert.match(update1260PluginSection(v1300), /\+DisabledPlugins=Mantis/);
  assert.equal(arenaSeasonOf(v1300), 13);
  assert.equal(arenaSeasonOf(v1261), 12);
  assert.equal(arenaEventId("Squads", 13), "epicgames_Arena_S13_Squads");
  for (const card of ["season11Lobby", "partyRoyaleStage1250"]) assert.equal(eventCard(card).ranges.at(-1)[1], 14354056, card);
  assert.deepEqual(eventCard("season13").flags, [lobbySeason13, lobbyStwSeason12]);
});

test("13.00's Compete tab: Epic's Season 13 open events on their days, with their points", () => {
  const events = epicSeasonEvents(v1300, at("2026-12-21T12:00:00Z"), null, { matchmakingModes: {} });
  assert.deepEqual(events.map(({ id, playlist }) => [id, playlist]), [...[1, 2, 3, 4].map((n) => [`epicgames_s13_fncs_qual${n}_large`, "tournamentS13Solo"]),
    ["epicgames_s13_cc_champion", "tournamentS13Trios"], ["epicgames_s13_cc_contender", "tournamentS13Trios"], ["epicgames_s13_platformcup_pc", "tournamentS13Solo"],
    ["epicgames_s13_dailycc_trios", "tournamentS13Trios"], ["epicgames_s13_daily_hypecup", "tournamentS13Trios"], ["epicgames_s13_daily_hypecup_solo", "tournamentS13Solo"],
    ["epicgames_s13_hypenite_solo1", "tournamentS13Solo"]]);
  const event = (id, now = "2026-12-21T12:00:00Z") => epicSeasonEvents(v1300, at(now), null, { matchmakingModes: {} }).find((own) => own.id === `epicgames_s13_${id}`);
  // The replay's day of a window: 21 December 2026 stands for a day of July 2020.
  const offset = at("2026-12-21T12:00:00Z").getTime() - seasonMoment(at("2026-12-21T12:00:00Z"), null, 13).getTime();
  const days = (id, now) => (event(id, now)?.windows ?? []).map(({ startsAt }) => new Date(Date.parse(startsAt) - offset).toISOString().slice(0, 10));
  assert.deepEqual([1, 2, 3, 4].flatMap((n) => days(`fncs_qual${n}_large`)), ["2020-08-01", "2020-08-02", "2020-08-08", "2020-08-09"]);
  assert.deepEqual(event("fncs_qual1_large").epic.requireAllTokens, ["ARENA_S13_Division8"]);
  assert.deepEqual(event("cc_contender").epic.requireAllTokens, ["ARENA_S13_Division5"]);
  assert.match(event("cc_contender").epic.images.posterFront, /^13BR_Competitive_In-Game_Cashcup_Contender_Poster_Front-750x1080-e99f61ff/);
  for (const { epic, display } of events) {
    assert.ok(display.long_format_title.length > 0, epic.entryId);
    for (const file of Object.values(epic.images)) assert.ok(epicSeasonImageFiles.has(file) && fs.existsSync(epicSeasonImagePath(file)), file);
  }
  assert.equal(days("daily_hypecup").at(-1), "2020-07-24", "the Trios Hype Cup's last day");
  assert.equal(days("daily_hypecup_solo")[0], "2020-07-25", "then the Solo one");
  const points = (id, place, kills) => matchPoints(scoringOf(event(id)), { place, kills });
  assert.deepEqual([[1, 25], [5, 3], [75, 0], [76, 1]].map(([place, kills]) => points("fncs_qual1_large", place, kills)), [34, 12, 1, 1], "at most 20 elimination points");
  assert.deepEqual([[1, 0], [8, 2], [25, 0], [26, 0]].map(([place, kills]) => points("cc_contender", place, kills)), [14, 7, 1, 0]);
  assert.deepEqual([[1, 0], [30, 25]].map(([place, kills]) => points("dailycc_trios", place, kills)), [35, 26]);
  // A Wednesday's Trios match is entered for the cup of the player's league.
  const wednesday = new Date(at("2020-07-22T12:00:00Z").getTime() + offset);
  const entered = (division) => enteredWindowOf("player", 58085, v1300, wednesday, null, "Fortnite", { get: () => ({ hype: 0, division, matches: [] }) })?.eventId;
  assert.deepEqual([0, 4, 7].map(entered), ["epicgames_s13_daily_hypecup", "epicgames_s13_cc_contender", "epicgames_s13_cc_champion"]);
  assert.ok(!epicSeasonEvents(v1261, at("2026-12-21T12:00:00Z"), null, { matchmakingModes: {} }).some(({ id }) => id.startsWith("epicgames_s13_")));
});

test("13.00: a match scores in the one cup its team is entered for, by its highest league or the leader's pick; 12.21's too", async () => {
  const backend = await startBackend();
  try {
    const [champion, second, third, open] = await Promise.all(["CupLeader", "CupMateA", "CupMateB", "CupOpen"].map((name) => userLogin(backend.port, name)));
    const arena = createArenaStore(backend.dataDir);
    for (const season of [12, 13]) arena.set(champion.accountId, 6000, season);
    // A Wednesday's cups, all running now.
    const windows = [{ startsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(), endsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() }];
    for (const id of ["s13_cc_champion", "s13_cc_contender", "s13_dailycc_trios", "s13_daily_hypecup", "s12_fncs_week1_large", "s12_dailycup_duos"]) {
      const changed = await post(backend.port, `/admin/api/epic-events/${id}/override`, undefined, { windows });
      assert.equal(changed.status, 200, JSON.stringify(changed.body));
    }
    const serverToken = await dedicatedServerToken(backend.port);
    const ask = (version, build, method, urlPath, token, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers: { Authorization: `bearer ${token}`,
        "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19042.1.768.64bit`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    const team = [champion, second, third];
    // A 13.00 ticket's party is the party service's (services/matchmaking/ticket.js ticketParty).
    const connection = ({ accountId }) => ({ id: `${accountId}@prod.ol.epicgames.com/V2:Fortnite:WIN::1`, meta: {} });
    const party = (await ask("13.00", v1300, "POST", "/party/api/v1/Fortnite/parties", champion.token, { config: { join_confirmation: false, joinability: "OPEN", max_size: 16 },
      join_info: { connection: connection(champion), meta: {} }, meta: {} })).body;
    for (const mate of [second, third]) {
      const joined = await ask("13.00", v1300, "POST", `/party/api/v1/Fortnite/parties/${party.id}/members/${mate.accountId}/join`, mate.token, { connection: connection(mate), meta: {} });
      assert.equal(joined.body.status, "JOINED", JSON.stringify(joined.body));
    }
    const queue = async (player, named = "") => {
      const ticket = await ask("13.00", v1300, "GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}`
        + `?partyPlayerIds=${team.map(({ accountId }) => accountId).join(",")}&bucketId=${v1300}:0:NAE:playlist_showdowntournament_trios&player.platform=Windows`
        + (named ? `&player.option.tournamentId=${named}` : ""), player.token);
      assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
    };
    const enter = async (player, sessionMatchId) => (await ask("13.00", v1300, "POST", "/fortnite/api/game/v2/battleroyale/matchentered", serverToken,
      { playlistId: 58085, accountId: player.accountId, build: Number(v1300), sessionId: "s", sessionMatchId })).body.eventId;
    const report = async (version, build, playlistId, matchId, players, sessionMatchId) => {
      const recorded = await ask(version, build, "POST", "/fortnite/api/game/v2/battleroyale/recordresults", serverToken,
        { playlistId, matchId, sessionId: "s", sessionMatchId, results: players.map(({ accountId }) => ({ accountId, place: 1, kills: 1, secondsAlive: 900 })) });
      assert.equal(recorded.status, 200, JSON.stringify(recorded.body));
    };
    const scoredIn = async (player, matchId) => {
      const { events } = (await ask("13.00", v1300, "GET", `/api/v1/events/Fortnite/download/${player.accountId}?region=NAE&platform=Windows`, player.token)).body;
      assert.ok(events.length);
      const { builtInPlayers } = JSON.parse(fs.readFileSync(path.join(backend.dataDir, "tournaments.json"), "utf8"));
      return Object.entries(builtInPlayers).filter(([, players]) => players[player.accountId]?.matches.some((match) => match.matchId === matchId)).map(([id]) => id).sort();
    };
    const matchId = (n) => String(n).padStart(32, "0");

    // A trio of one Champion League player and two of the Open League: the Champion Cash Cup, for all three.
    for (const player of team) await queue(player);
    for (const player of team) assert.equal(await enter(player), "epicgames_s13_cc_champion");
    await report("13.00", v1300, 58085, matchId(1), team);
    for (const player of team) assert.deepEqual(await scoredIn(player, matchId(1)), ["epicgames_s13_cc_champion"]);

    // The leader picks another cup of the day in the Compete tab.
    await queue(champion, "epicgames_s13_dailycc_trios");
    for (const player of [second, third]) await queue(player, "epicgames_s13_daily_hypecup");
    for (const player of team) assert.equal(await enter(player), "epicgames_s13_dailycc_trios");
    await report("13.00", v1300, 58085, matchId(2), team);
    for (const player of team) assert.deepEqual(await scoredIn(player, matchId(2)), ["epicgames_s13_dailycc_trios"]);

    // A player with neither a ticket nor an entry (the backend restarted): the first cup of their own league.
    await report("13.00", v1300, 58085, matchId(3), [open]);
    assert.deepEqual(await scoredIn(open, matchId(3)), ["epicgames_s13_daily_hypecup"]);

    // An Open League player leads: the team's highest league counts still.
    for (const player of [second, champion, third]) await queue(player);
    for (const player of team) assert.equal(await enter(player), "epicgames_s13_cc_champion");

    // Their last match's result, once the team is in the next cup's match.
    for (const player of team) assert.equal(await enter(player, matchId(6)), "epicgames_s13_cc_champion");
    await queue(champion, "epicgames_s13_dailycc_trios");
    for (const player of team) assert.equal(await enter(player, matchId(7)), "epicgames_s13_dailycc_trios");
    await report("13.00", v1300, 58085, matchId(6), team, matchId(6));
    await report("13.00", v1300, 58085, matchId(7), team, matchId(7));
    assert.deepEqual([await scoredIn(third, matchId(6)), await scoredIn(third, matchId(7))], [["epicgames_s13_cc_champion"], ["epicgames_s13_dailycc_trios"]]);

    // Season 12's the same, here by the report's team alone.
    await report("12.21", "12353830", 58083, matchId(4), [champion, second]);
    for (const player of [champion, second]) assert.deepEqual(await scoredIn(player, matchId(4)), ["epicgames_s12_fncs_week1_large"]);
    await report("12.21", "12353830", 58083, matchId(5), [second, third]);
    for (const player of [second, third]) assert.deepEqual(await scoredIn(player, matchId(5)), ["epicgames_s12_dailycup_duos"]);
  } finally {
    await backend.close();
  }
});

test("13.00's flood: the highest water (WL7) at launch, then WL6 to WL0 on Epic's days, one level at a time", () => {
  assert.deepEqual(datedEvent("floodWater1300").steps.map(({ id }) => id), ["wl6", "wl5", "wl4", "wl3", "wl2", "wl1", "wl0"]);
  assert.equal(water("2020-06-17T12:00:00Z"), 7, "launch");
  assert.deepEqual(waterEvents("2020-06-30T12:00:00Z"), ["WL7"], "an event too: the map's places hold only during theirs");
  const launch = withConfig(season13(), () => floodWaterStates(at("2020-06-20T12:00:00Z"), v1300));
  assert.equal(launch[0].events[0].activeUntil, "2020-07-01T14:00:00.000Z", "until the first drop");
  assert.deepEqual(launch.map(({ events }) => events.map(({ eventType }) => eventType).join()), ["WL7", "WL6", "WL5", "WL4", "WL3", "WL2", "WL1", "WL0"]);
  assert.equal(water("2020-07-01T15:00:00Z"), 6);
  assert.equal(water("2020-07-12T12:00:00Z"), 5);
  assert.equal(water("2020-07-19T12:00:00Z"), 4);
  assert.equal(water("2020-07-25T12:00:00Z"), 3);
  assert.equal(water("2020-07-28T12:00:00Z"), 2);
  assert.equal(water("2020-07-31T12:00:00Z"), 1);
  assert.equal(water("2020-08-20T12:00:00Z"), 0);
  for (const iso of ["2020-07-01T15:00:00Z", "2020-07-24T15:00:00Z", "2020-08-01T15:00:00Z"]) assert.equal(waterEvents(iso).length, 1, iso);
  const wl6 = withConfig(season13(), () => floodWaterStates(at("2020-07-05T12:00:00Z"), v1300))[0].events[0];
  assert.deepEqual([wl6.eventType, wl6.activeSince, wl6.activeUntil], ["WL6", "2020-07-01T14:00:00.000Z", "2020-07-11T14:00:00.000Z"]);
  assert.deepEqual(waterEvents("2020-07-12T12:00:00Z", season13(), v1261), [], "12.61 has no flood");
  assert.equal(water("2020-08-20T12:00:00Z", season13({ floodWater1300: { mode: "off" } })), 7, "off: the island stays flooded");
  assert.deepEqual(waterEvents("2020-08-20T12:00:00Z", season13({ floodWater1300: { mode: "off" } })), ["WL7"]);
  assert.deepEqual(waterEvents("2020-08-20T12:00:00Z", { ...season13(), mode: "off" }), ["WL7"], "no events at all: the island is flooded still");
  assert.deepEqual(waterEvents("2020-08-20T12:00:00Z", { ...season13(), mode: "custom", customFlags: ["WL3"] }), [], "the admin's own level");
  const schedule = shiftedDatedSchedule(datedEvent("floodWater1300"), { startAt: "2026-12-21T10:00:00.000Z" });
  const custom = season13({ floodWater1300: { mode: "custom", schedule } });
  assert.equal(water("2026-12-21T09:59:00Z", custom), 7);
  assert.deepEqual(waterEvents("2026-12-21T09:59:00Z", custom), ["WL7"]);
  assert.equal(water("2026-12-21T10:01:00Z", custom), 6, "the first drop at the admin's time");
  const card = eventCard("floodWater1300");
  assert.deepEqual([card.ranges, card.key], [[[13649278, 13884634]], "wl6"]);
});

test("13.00's Giant Whirlpool: WHPL1 from the launch to Coral Castle's day (WL0, 1 August), the admin's times, off", () => {
  const on = (iso, config = season13(), build = v1300) =>
    withConfig(config, () => (giantWhirlpoolStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType));
  assert.equal(giantWhirlpoolEvent, "WHPL1");
  assert.deepEqual(on("2020-06-17T12:00:00Z"), ["WHPL1"], "the launch");
  assert.deepEqual(on("2020-07-31T12:00:00Z"), ["WHPL1"]);
  assert.deepEqual(on("2020-08-01T15:00:00Z"), [], "Coral Castle's day");
  assert.deepEqual(on("2020-06-20T12:00:00Z", season13(), v1261), [], "12.61 has no Giant Whirlpool");
  assert.deepEqual(on("2020-06-20T12:00:00Z", season13({ giantWhirlpool1300: { mode: "off" } })), []);
  const whpl = withConfig(season13(), () => giantWhirlpoolStates(at("2020-06-20T12:00:00Z"), v1300))[0].events[0];
  assert.deepEqual([whpl.activeSince, whpl.activeUntil], ["2020-06-17T00:00:00.000Z", "2020-08-01T14:00:00.000Z"]);
  const card = eventCard("giantWhirlpool1300");
  assert.deepEqual([card.ranges, card.key, card.flags], [[[13649278, 13884634]], "whirlpool", ["WHPL1"]]);
});

test("13.00's lobby background and mode tiles: Epic's Season 13 page (its dynamicbackgrounds, the launch and Summer Splash tiles)", () => {
  const stages = dynamicBackgroundsFor(v1300, at("2026-12-21T00:00:00Z")).backgrounds.backgrounds.map(({ key, stage }) => [key, stage]);
  assert.deepEqual(stages, [["lobby", "season13"], ["vault", "season13"]]);
  assert.deepEqual([dynamicBackgroundsFor(v1300)._activeDate, dynamicBackgroundsFor(v1300).lastModified], ["2019-08-21T15:59:59.342Z", "2020-06-17T06:30:03.608Z"]);
  assert.match(epicPlaylistImageOf("Playlist_DefaultSolo", v1300), /13BR_BPLaunch_In-Game_ModeTile_Solo-1024x512-595744b9/);
  assert.match(epicPlaylistImageOf("Playlist_Low_Duos", v1300), /13BR_SummerSplash_LTM_OneShot_MOTD/);
  assert.match(epicPlaylistImageOf("Playlist_DefaultSolo", v1261), /12BR_Launch_ModeTiles_Solo/, "12.61 keeps Season 12's");
  assert.match(epicPlaylistImageOf("Playlist_Papaya", v1300), /EN_12PR_In-Game_Launch_ModeTile/);
});

test("a 13.00 client's timeline (LobbySeason13, the launch's flood), content pages and DefaultGame.ini hotfix answer", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Flood1300");
    const headers = { "User-Agent": "game=Fortnite, engine=UE4, build=++Fortnite+Release-13.00-CL-13649278", Authorization: `bearer ${player.token}` };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const states = timeline.body.channels["client-events"].states;
    const now = states[0].activeEvents.map(({ eventType }) => eventType);
    assert.ok(now.includes(lobbySeason13));
    assert.ok(!now.some((name) => /^WL[0-6]$/.test(name)), "the season's first served day is its launch: the island flooded at WL7");
    assert.ok(now.includes("WL7"));
    assert.ok(states[0].state.activeEventFlags.includes("WL7"));
    assert.ok(states.some(({ activeEvents }) => activeEvents.some(({ eventType }) => eventType === "WL6")), "WL6 comes next");
    assert.ok(now.includes("WHPL1"), "the launch's Giant Whirlpool");
    const ini = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini", headers });
    assert.ok(String(ini.body).includes("[/Script/FortniteGame.FortGameFeaturePluginManager]\r\n+DisabledPlugins=Mantis\r\n"));
    assert.ok(String(ini.body).includes("+CurveTable=/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData;RowUpdate;Default.Lager.Enable;0;1\r\n"), "the Loot Sharks on");
    const pages = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game", headers });
    assert.equal(pages.status, 200);
    assert.ok(JSON.stringify(pages.body).includes("\"season13\""));
  } finally {
    backend.close();
  }
});

test("the Loot Sharks' living world is hotfixed on for 13.00 to 13.40 alone", () => {
  const row = [{ table: "/Game/Athena/Balance/DataTables/AthenaGameData.AthenaGameData", row: "Default.Lager.Enable", column: "0", value: 1 }];
  assert.deepEqual(livingWorldRows(v1300), row);
  assert.deepEqual(livingWorldRows(13777676), row);
  assert.deepEqual(livingWorldRows(13884634), row);
  assert.deepEqual(livingWorldRows(14113327), row);
  assert.deepEqual(livingWorldRows(v1261), [], "12.61 has no Lager plugin");
});

// 13.00's Quick Challenges (AthenaSeason13's RepeatableDailiesCard).
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1300-"));
  try {
    const store = createProfileStore(dir);
    return inBuild(build, () => run(openSession(store, "a1300000000000000000000000000001"), store));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const itemsOf = (session) => session.profile("athena").profile.items;
const statsOf = (session) => session.profile("athena").profile.stats.attributes;
const quickOf = (session, state = "Active") => Object.entries(itemsOf(session))
  .filter(([, item]) => item.templateId.startsWith("Quest:quest_s13_repeatable_") && item.attributes.quest_state === state);
const scalarsOf = (session) => quickOf(session).map(([, item]) => item.attributes.xp_reward_scalar);
const day = (n, time = "12:00:00") => at(`2026-12-${String(n).padStart(2, "0")}T${time}Z`);
const seasonXpOf = (session) => (seasonLevels().find((row) => row.level === (statsOf(session).level ?? 1))?.xpTotal ?? 0) + (statsOf(session).xp ?? 0);
const finish = (session, [, item]) => {
  const { objectives } = getAthenaQuest(item.templateId.split(":")[1]);
  advanceAthenaObjectives(session, objectives.map(({ name, count }) => ({ statName: name, count })));
};

test("13.00's Quick Challenges: 40 Quest_S13_Repeatable_* at 14,000 XP, five open at once, a tenth for a refilled one", () => {
  inBuild(v1300, () => {
    const pool = athenaDailyIds().filter((id) => dailyWeight(id) > 0);
    assert.equal(pool.length, 40);
    for (const id of pool) {
      assert.match(id, /^quest_s13_repeatable_/);
      assert.deepEqual(getAthenaQuest(id).rewards, [{ quantity: 14000, templateId: "AccountResource:athenaseasonalxp" }], id);
    }
    assert.deepEqual(athenaSeason().repeatableDailies, { fillCount: 5, reducedXpReward: 0.1, replacedRestedXp: 12600 });
    assert.ok(athenaSeason().removedAtSeasonEnd.includes(quickChallengesCardTemplateId), "the card's id is the season's own");
  });
  assert.deepEqual(dailyRuntimeOptions(v1300), ["bShowAthenaDailyQuests=true"]);
  assert.equal(inBuild(v1261, athenaSeason).repeatableDailies, undefined);
});

test("A 13.00 quest login opens five Quick Challenges and the card, once, on a profile that had none", () => withSession(v1300, (session) => {
  athenaQuestLogin(session);
  const first = quickOf(session).map(([itemId]) => itemId);
  assert.equal(first.length, 5);
  assert.equal(new Set(quickOf(session).map(([, item]) => item.templateId)).size, 5);
  assert.deepEqual(scalarsOf(session), [1, 1, 1, 1, 1]);
  const cards = () => Object.values(itemsOf(session)).filter(({ templateId }) => templateId === quickChallengesCardTemplateId);
  assert.equal(cards().length, 1);
  assert.equal(cards()[0].attributes.card_season_num, 13);
  assert.equal(statsOf(session).rested_xp ?? 0, 0, "nothing was missed yet");
  athenaQuestLogin(session);
  assert.deepEqual(quickOf(session).map(([itemId]) => itemId), first);
  assert.equal(cards().length, 1);
}));

test("A done Quick Challenge pays its XP once and is refilled at once by another at a tenth of the XP", () => withSession(v1300, (session) => {
  refreshAthenaDailies(session, day(1));
  const [done] = quickOf(session);
  let before = seasonXpOf(session);
  finish(session, done);
  assert.equal(itemsOf(session)[done[0]].attributes.quest_state, "Claimed");
  assert.equal(seasonXpOf(session) - before, 14000);
  assert.equal(quickOf(session).length, 5);
  assert.ok(quickOf(session).every(([, item]) => item.templateId !== done[1].templateId));
  assert.deepEqual(scalarsOf(session).sort(), [0.1, 1, 1, 1, 1]);
  finish(session, done);
  assert.equal(seasonXpOf(session) - before, 14000, "once");
  before = seasonXpOf(session);
  finish(session, quickOf(session).find(([, item]) => item.attributes.xp_reward_scalar === 0.1));
  assert.equal(seasonXpOf(session) - before, 1400);
  assert.deepEqual(scalarsOf(session).sort(), [0.1, 1, 1, 1, 1]);
  refreshAthenaDailies(session, day(1, "12:30:00"));
  assert.equal(quickOf(session, "Claimed").length, 0, "the done ones go at the next quest login");
  assert.equal(quickOf(session).length, 5);
}));

test("The next day five fresh Quick Challenges replace the open ones, each fresh one missed leaving 12,600 Supercharged XP", () => withSession(v1300, (session) => {
  refreshAthenaDailies(session, day(1));
  finish(session, quickOf(session)[0]);
  const old = quickOf(session).map(([itemId]) => itemId);
  refreshAthenaDailies(session, day(2));
  assert.deepEqual(scalarsOf(session), [1, 1, 1, 1, 1]);
  assert.ok(old.every((itemId) => !itemsOf(session)[itemId]));
  assert.equal(statsOf(session).rested_xp, 4 * 12600, "the refilled one leaves none");
  refreshAthenaDailies(session, day(3));
  assert.equal(statsOf(session).rested_xp, 112500, "up to RestedXpMaxAccrue");
}));

test("A Quick Challenge is replaced once a day by FortRerollDailyQuest and keeps its share of the XP", () => withSession(v1300, (session) => {
  refreshAthenaDailies(session, day(1));
  finish(session, quickOf(session)[0]);
  const [refilledId] = quickOf(session).find(([, item]) => item.attributes.xp_reward_scalar === 0.1);
  const notifications = [];
  rerollAthenaDaily(session, refilledId, notifications);
  assert.equal(itemsOf(session)[notifications[0].newQuestId].attributes.xp_reward_scalar, 0.1);
  assert.equal(quickOf(session).length, 5);
  assert.throws(() => rerollAthenaDaily(session, quickOf(session)[0][0], []), /rerolls left today/);
}));

test("An account that played 12.61's daily challenges today gets 13.00's five at its next quest login, the others put aside", () =>
  withSession(v1261, (session) => {
    athenaQuestLogin(session);
    const dailies = () => Object.values(itemsOf(session)).filter(({ templateId }) => /^quest:quest_s12_daily_/i.test(templateId)).length;
    assert.equal(dailies(), 3);
    inBuild(v1300, () => athenaQuestLogin(session));
    assert.equal(quickOf(session).length, 5);
    assert.equal(dailies(), 0);
    assert.equal(statsOf(session).rested_xp ?? 0, 0);
  }));

// Seen in a real profile after a 13.00 match: 7 Legacies, 28 punches and 4 whole cards read 8, 29 and 5.
test("A punch card's tiers count a token once, also when it completes one of them", () => withSession(v1300, (session) => {
  athenaQuestLogin(session);
  const tokens = (id) => Object.values(itemsOf(session)).filter(({ templateId }) => lower(templateId) === id).reduce((sum, { quantity }) => sum + quantity, 0);
  const openTiers = (card) => Object.values(itemsOf(session))
    .filter(({ templateId, attributes }) => lower(templateId).startsWith(`quest:quest_s13_punchcard_${card}_`) && attributes.quest_state === "Active")
    .map(({ attributes }) => attributes[`completion_quest_s13_punchcard_${card}`]);
  const finishFirst = (pattern) => finish(session, Object.entries(itemsOf(session)).find(([, item]) => pattern.test(item.templateId) && item.attributes.quest_state === "Active"));
  const agree = (card, token) => {
    const counts = openTiers(card);
    assert.ok(counts.length);
    for (const count of counts) assert.equal(count, tokens(token), card);
  };
  for (let n = 0; n < 7; n++) finishFirst(/quest_s13_feat_/i);
  assert.equal(tokens("token:athena_s13_featcompletion_token"), 7);
  assert.equal(openTiers("achievements").length, 4, "the 5th closed the first tier");
  agree("achievements", "token:athena_s13_featcompletion_token");
  for (let n = 0; n < 30; n++) finishFirst(/quest_s13_punchcard_(elim|search|damage|shakedowns|thankdriver)/i);
  assert.ok(tokens("token:athena_s13_punchcardpunch_token") > 25);
  assert.ok(tokens("token:athena_s13_punchcardcompletion_token") >= 3);
  agree("punchcardpunches", "token:athena_s13_punchcardpunch_token");
  agree("punchcardcompletions", "token:athena_s13_punchcardcompletion_token");
}));

// Epic's ObjectiveCompletionCount: Weapon Specialist lists all seven weapons and is done at 2 to 6 of them.
test("The Weapon Specialist Legacies are done at their own number of weapons, in one match", () => {
  for (const [build, prefix] of [
    [v1261, "quest_s12_feat_accolade_weaponspecialist_samematch_"],
    [v1300, "quest_s13_feat_accolade_weaponspecialist__samematch_"],
    [v1320, "quest_s13_feat_accolade_weaponspecialist__samematch_"],
  ]) {
    withSession(build, (session) => {
      athenaQuestLogin(session);
      const feat = (tier) => `${prefix}${tier}`;
      for (let tier = 2; tier <= 6; tier++) assert.equal(getAthenaQuest(feat(tier)).objectiveCompletionCount, tier);
      const names = getAthenaQuest(feat(2)).objectives.map(({ name }) => name);
      assert.equal(names.length, 7);
      // A finished Legacy leaves the profile's items.
      const done = () => !Object.values(itemsOf(session)).some(({ templateId }) => lower(templateId) === `quest:${feat(2)}`);
      advanceAthenaObjectives(session, [{ statName: names[0], count: 1 }]);
      assert.ok(!done(), "one weapon");
      advanceAthenaObjectives(session, names.slice(0, 2).map((statName) => ({ statName, count: 1 })));
      assert.ok(done(), "two weapons");
    });
  }
});

test("Coral Castle: the text hotfix fills the paks' <CARL> on 13.00 and 13.20, in all three places and every language", () => {
  const filled = (build) => textHotfixSection(build).split("\r\n").filter((line) => line.startsWith("+TextReplacements="));
  const keys = (build) => filled(build).map((line) => /Key="([0-9A-F]{32})",NativeString="<CARL>"/.exec(line)?.[1]);
  const shared = ["39CE7A06494D9992D69EBB9721BF618B", "E5E050404A42DE6CA7A8BFA5EB489455"];
  assert.deepEqual(keys(13649278), [...shared, "7760D95D4C562484D4A473AF738A36FC"]);
  assert.deepEqual(keys(13777676), [...shared, "17D885ED4F60C1F57EC3DFA03816F6E8"]);
  for (const line of [...filled(13649278), ...filled(13777676)]) assert.equal(line.match(/"CORAL CASTLE"/g).length, 15);
  assert.equal(textHotfixSection(13498980), "", "12.61 has no Coral Castle");
});
