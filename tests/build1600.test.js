import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents, cramSession2021, cramSessionAutumn2020, isEventActive, wargames2021 } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hasLtm, ltmFrontEndPlaylists, ltmOn } from "../src/events/ltms.js";
import { asyncInterpolationBuilds } from "../src/events/update1520.js";
import { keepsForcedIntroPlayed, zeroCrisisRuntimeOptions } from "../src/events/zerocrisis.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { dataBuild } from "../src/gamedata/read.js";
import { playlistTeamsOf } from "../src/matchmaking/service.js";
import { challengeWeekCount, weekPlan } from "../src/profiles/challenges.js";
import { eventStoreEnds, eventStoreInstanceNow, eventStoreOffers, eventStorefront, season16EventItems } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { arenaEvents, arenaMatchPoints, arenaTileFiles, arenaTournamentInformation } from "../src/tournaments/arena.js";
import { createdPlotType, playerPlotTypes } from "../src/profiles/creative.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";
import { createSettingsStore } from "../src/settings/store.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";

// Fortnite 16.00 (CL-15685441, Update v16.00, 16 March 2021), the first of Chapter 2 Season 6.
const v1600 = "15685441";
const v1550 = "15526472";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const userAgent = `Fortnite/++Fortnite+Release-16.00-CL-${v1600} Windows/10.0.19041.1.256.64bit`;
const season = { mode: "auto", seasonStarts: { 15: "2020-12-02", 16: "2021-03-16" } };
const clientOf = (backend, { token, accountId }) => {
  const request = async (method, path, body) => {
    const text = body === undefined ? undefined : JSON.stringify(body);
    return send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
      ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
  };
  return { request, mcp: (command, profile, body = {}) => request("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, body) };
};

test("16.00 is known, with its own game data, Season 6 and its Battle Pass", () => {
  assert.equal(versionOf(v1600), "16.00");
  assert.equal(new Date(releasedOn(v1600)).toISOString().slice(0, 10), "2021-03-16");
  assert.equal(getBuild({ get: () => userAgent }), v1600);
  assert.equal(battleBusGroupOf(v1600).id, "build1500");
  assert.ok(asyncInterpolationBuilds.includes(Number(v1600)));
  // The one row of the wildlife, the Guardians and the characters that 16.00's files have at 0.
  assert.deepEqual(livingWorldRows(v1600).map(({ row, value }) => [row, value]), [["Default.Lager.Enable", 1]]);
  assert.equal(eventCard("legendaryQuests1600").ranges.at(-1)[1], Number(v1600));
  inBuild(v1600, () => {
    assert.equal(dataBuild(v1600), v1600);
    assert.equal(athenaSeason().seasonNumber, 16);
    assert.equal(athenaSeason().battlePassOfferId, "7A973F444663B3A522172FAE32751346");
    const held = new Set(Object.keys(athenaCosmetics()).map((id) => id.toLowerCase()));
    assert.ok([...held].some((id) => id.endsWith(":umbrella_season_16")));
  });
  inBuild(v1550, () => assert.equal(athenaSeason().seasonNumber, 15));
});

test("Weeks 1 to 4 are finished; Week 2 comes on Thursday 25 March", () => {
  inBuild(v1600, () => {
    assert.equal(challengeWeekCount(), 4);
    for (const week of ["01", "02", "03", "04"]) for (const { quest } of athenaChallengeBundles()[`missionbundle_s16_week_${week}`].quests) assert.ok(getAthenaQuest(quest), quest);
  });
  withEvents(season, () => {
    const open = (iso) => inBuild(v1600, () => weekPlan(at(iso)).weeks.filter(({ unlocked }) => unlocked).length);
    assert.deepEqual(["2021-03-16T12:00:00Z", "2021-03-24T12:00:00Z", "2021-03-25T12:00:00Z"].map(open), [1, 1, 2]);
    const week = (iso, build = v1600) => legendaryQuestFlagsNow(at(iso), build).filter((name) => name.startsWith("EventFlag."));
    assert.deepEqual(week("2021-03-17T12:00:00Z"), []);
    assert.deepEqual(week("2021-03-18T12:00:00Z"), ["EventFlag.LTQ_S16_Legendary_Week_01"]);
    // Week 3's asks for colored eggs, which 16.00 doesn't have.
    assert.deepEqual(week("2021-04-03T12:00:00Z"), []);
    assert.deepEqual(week("2021-04-10T12:00:00Z"), ["EventFlag.LTQ_S16_Legendary_Week_04"]);
    assert.deepEqual(week("2021-03-12T00:00:00Z", v1550), ["EventFlag.LTQ_S15_Legendary_Week_15"]);
  });
});

test("the modes are those 16.00's files have: Bodyguard went with 15.50, Season 6's Team Rumble is new", () => {
  assert.ok(hasLtm("bodyguardDuos", v1550) && !hasLtm("bodyguardDuos", v1600) && !ltmOn("bodyguardDuos", v1600, {}));
  assert.ok(hasLtm("teamRumbleSeason16", v1600) && !hasLtm("teamRumbleSeason16", v1550));
  assert.ok(ltmOn("teamRumbleSeason16", v1600, {}));
});

async function nextOf(connection, name) {
  let message;
  do message = JSON.parse(await connection.next()); while (message.name !== name);
  return message.payload;
}

const wholeFilms = "bSkipToEndGameplayIntroOutroVideos=false";
test("the Zero Crisis Finale is on by default while a server for it runs, and on 16.00 alone", () => {
  const listed = (build, settings) => ltmFrontEndPlaylists(build, settings).find(({ name }) => name === "Playlist_Yogurt");
  assert.deepEqual(zeroCrisisRuntimeOptions(v1600, {}), ["bShouldAllowForcedIntro=true", "ForcedIntroName=Yogurt", wholeFilms]);
  assert.deepEqual(zeroCrisisRuntimeOptions(v1600, {}, false), ["bShouldAllowForcedIntro=false", wholeFilms]);
  assert.deepEqual(zeroCrisisRuntimeOptions(v1600, { zeroCrisisIntro: "off" }), ["bShouldAllowForcedIntro=false", wholeFilms]);
  assert.deepEqual(zeroCrisisRuntimeOptions(v1600, { zeroCrisisIntro: "once" }), ["bShouldAllowForcedIntro=true", "ForcedIntroName=Yogurt", wholeFilms]);
  assert.deepEqual(zeroCrisisRuntimeOptions(v1550, { zeroCrisisIntro: "once" }), []);
  assert.equal(listed(v1600, {}).enabled, true);
  assert.equal(listed(v1600, { zeroCrisisIntro: "off" }).enabled, false);
  assert.equal(listed(v1600, { zeroCrisisIntro: "once" }).enabled, true);
  assert.equal(listed(v1600, { ltmMode: "all", zeroCrisisIntro: "off" }).enabled, false, "All game modes doesn't turn it on");
  assert.equal(listed(v1550, { zeroCrisisIntro: "once" }), undefined);
  assert.equal(keepsForcedIntroPlayed({ zeroCrisisIntro: "always" }), false);
  assert.deepEqual(playlistTeamsOf(`${v1600}:0:NAE:playlist_yogurt`, v1600), { maxTeamCount: 48, maxTeamSize: 1, maxSquadSize: 1 });
  assert.deepEqual(playlistTeamsOf("14786821:0:NAE:playlist_junior_32", "14786821"), { maxTeamCount: 2, maxTeamSize: 24, maxSquadSize: 4 });
});

test("an off saved when it was the default gives way to the new one, and the host's own off stays", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-finale-"));
  const file = path.join(dir, "settings.json");
  try {
    fs.writeFileSync(file, JSON.stringify({ zeroCrisisIntro: "off" }));
    const settings = createSettingsStore(dir);
    assert.equal(settings.get().zeroCrisisIntro, "once");
    settings.update({ zeroCrisisIntro: "off" });
    assert.equal(createSettingsStore(dir).get().zeroCrisisIntro, "off");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a first launch plays the finale: the hotfix, the ticket, and SetForcedIntroPlayed ends it until the admin's replay", async () => {
  const backend = await startBackend();
  const connections = [];
  try {
    const player = await userLogin(backend.port, "Player1600Intro");
    const { request, mcp } = clientOf(backend, player);
    const runtimeOptions = async () => String((await request("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini")).body);
    const hash = async () => (await request("GET", "/fortnite/api/cloudstorage/system")).body.find(({ filename }) => filename === "DefaultRuntimeOptions.ini").hash;
    const host = async (name, buckets) => {
      const account = await userLogin(backend.port, name);
      const as = clientOf(backend, account).request;
      const session = (await as("POST", "/fortnite/api/matchmaking/session", { ownerId: account.accountId, ownerName: name, serverName: name, serverAddress: "127.0.0.1",
        serverPort: 7777, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: v1600, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" } })).body;
      const answer = await as("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?${buckets}&minPlayers=1&maxPlayers=100`);
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      const connection = await matchmakingClient(backend.port, authorizationOf(answer.body));
      connections.push(connection);
      await nextOf(connection, "Registered");
      return connection;
    };
    // No server for it, then only an ordinary one: the lobby.
    assert.match(await runtimeOptions(), /bShouldAllowForcedIntro=false/);
    await host("Ordinary1600", "bucketIds=15555257:*:NA:**&excludedBucketIds=15555257:*:NA:playlist_yogurt:**");
    assert.match(await runtimeOptions(), /bShouldAllowForcedIntro=false/);
    const without = await hash();
    const finale = await host("Finale1600", "bucketIds=15555257:*:NA:playlist_yogurt:**");
    assert.match(await runtimeOptions(), /bShouldAllowForcedIntro=true\r\nForcedIntroName=Yogurt\r\nbSkipToEndGameplayIntroOutroVideos=false/);
    assert.notEqual(await hash(), without);
    assert.match(String((await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).body),
      /\+FrontEndPlaylistData=\(PlaylistName=Playlist_Yogurt, PlaylistAccess=\(bEnabled=true, bIsDefaultPlaylist=false, bInvisibleWhenEnabled=true\)\)/);
    const ticket = await request("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}&bucketId=${v1600}:0:NAE:playlist_yogurt&player.platform=Windows&player.subregions=VA&player.option.crossplayOptOut=false&party.WIN=true&input.KBM=true`);
    assert.equal(ticket.status, 200, JSON.stringify(ticket.body));

    const seen = async () => (await mcp("QueryProfile", "common_core")).body.profileChanges[0].profile.stats.attributes.forced_intro_played;
    assert.equal(await seen(), undefined);
    assert.equal((await mcp("SetForcedIntroPlayed", "common_core", { forcedIntroName: "Nothing" })).status, 400);
    assert.equal((await mcp("SetForcedIntroPlayed", "common_core", { forcedIntroName: "Yogurt" })).status, 200);
    assert.equal(await seen(), "Yogurt");
    assert.equal((await get(backend.port, `/admin/api/accounts/${player.accountId}`)).body.zeroCrisisPlayed, true);
    assert.equal((await post(backend.port, `/admin/api/accounts/${player.accountId}/zero-crisis/reset`, undefined, {})).body.zeroCrisisPlayed, false);
    assert.equal(await seen(), "");

    await post(backend.port, "/admin/api/settings", undefined, { zeroCrisisIntro: "always" });
    await mcp("SetForcedIntroPlayed", "common_core", { forcedIntroName: "Yogurt" });
    assert.equal(await seen(), undefined);

    await post(backend.port, "/admin/api/settings", undefined, { zeroCrisisIntro: "off" });
    assert.match(await runtimeOptions(), /bShouldAllowForcedIntro=false/);
    await post(backend.port, "/admin/api/settings", undefined, { zeroCrisisIntro: "once" });
    assert.match(await runtimeOptions(), /bShouldAllowForcedIntro=true/);
    finale.close();
    for (let i = 0; i < 40 && /bShouldAllowForcedIntro=true/.test(await runtimeOptions()); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.match(await runtimeOptions(), /bShouldAllowForcedIntro=false/);
  } finally {
    for (const connection of connections) connection.close();
    await backend.close();
  }
});

const onSeason16 = (day, run) => {
  configureItemShop({ mode: "fnbr", seasonStarts: { 16: "2021-03-16" } });
  mock.timers.enable({ apis: ["Date"], now: Date.parse(day) });
  try { return inBuild(v1600, run); } finally { mock.timers.reset(); configureItemShop(null); }
};

test("Save the World's Event Store has the Wildcats of Epic's report, each from its day, to the season's end", () => {
  const wildcats = (day) => onSeason16(day, () => season16EventItems.filter(({ fromBuild }) => fromBuild === Number(v1600)).map(({ templateId }) => {
    assert.ok(getItem(templateId), templateId);
    return eventStoreOffers()[eventStorefront].some((offer) => offer.templateId.toLowerCase() === templateId.toLowerCase());
  }));
  assert.deepEqual(wildcats("2021-03-20T12:00:00Z"), [false, false]);
  assert.deepEqual(wildcats("2021-03-21T12:00:00Z"), [true, false]);
  assert.deepEqual(wildcats("2021-03-28T12:00:00Z"), [true, true]);
  assert.deepEqual(wildcats("2021-05-28T12:00:00Z"), [true, true]);
  onSeason16("2021-03-28T00:00:00Z", () => {
    assert.equal(eventStoreEnds().stwEventStoreEnd.toISOString(), "2021-06-08T00:00:00.000Z");
    assert.equal(eventStoreInstanceNow(), "Season16.STWSpecialEventStoreFront");
  });
});

test("Cram Session and Wargames run, with Double Trouble from 20 March, 8 PM ET", () => {
  const simulations = (day) => onSeason16(day, () => eventQuests().flatMap((id) => /^wargames_quest_wargame_([a-z]+)$/.exec(id)?.[1] ?? []));
  assert.deepEqual([simulations("2021-03-20T12:00:00Z").length, simulations("2021-03-21T12:00:00Z").length], [11, 12]);
  assert.ok(simulations("2021-03-21T12:00:00Z").includes("riotcity"));
  onSeason16("2021-03-17T12:00:00Z", () => {
    assert.ok(isEventActive(cramSession2021) && isEventActive(wargames2021) && !isEventActive(cramSessionAutumn2020));
    assert.equal(eventQuests().filter((id) => /^autumnquest_/.test(id)).length, 4);
  });
  const on1550 = (day) => { configureItemShop({ mode: "fnbr", seasonStarts: { 15: "2020-12-02" } }); mock.timers.enable({ apis: ["Date"], now: Date.parse(day) });
    try { return inBuild(v1550, () => [isEventActive(cramSession2021), isEventActive(wargames2021)]); } finally { mock.timers.reset(); configureItemShop(null); } };
  assert.deepEqual([on1550("2021-03-10T12:00:00Z"), on1550("2021-03-14T12:00:00Z")], [[false, true], [true, true]]);
  assert.ok(!inBuild("15083856", () => isEventActive(wargames2021)));
});

test("the shop's new pictures are only named on builds whose files have them", () => {
  const { from, assets, cosmetics } = JSON.parse(fs.readFileSync(new URL("../src/store/newdisplayassets.json", import.meta.url), "utf8"));
  const pictures = new Set([...Object.values(assets), ...Object.values(cosmetics)]);
  for (const name of Object.values(from).flat()) assert.ok(pictures.has(name), name);
  assert.ok(from[v1600].includes("DAv2_BR_Season16_BattlePass"));
});

test("a 16.00 client logs in on a fresh backend: every request of its start is answered", async () => {
  const backend = await startBackend();
  try {
    const { request: ask, mcp } = clientOf(backend, await userLogin(backend.port, "Player1600"));
    const request = async (method, path, body) => {
      const answer = await ask(method, path, body);
      assert.ok(answer.status < 300, `${method} ${path}: ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
      return answer.body;
    };
    await request("GET", `/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-16.00-CL-${v1600}-Windows`)}`);
    const timeline = await request("GET", "/fortnite/api/calendar/v1/timeline");
    assert.equal(timeline.channels["client-events"].states[0].state.seasonNumber, 16);
    for (const [command, profile] of [["QueryProfile", "common_core"], ["ClientQuestLogin", "athena"], ["ClientQuestLogin", "campaign"], ["QueryProfile", "creative"],
      ["QueryProfile", "collections"], ["QueryProfile", "theater0"]]) assert.ok((await mcp(command, profile)).body.profileChanges.length, `${command} ${profile}`);
    const { storefronts } = await request("GET", "/fortnite/api/storefront/v2/catalog");
    assert.ok(storefronts.find(({ name }) => name === "BRWeeklyStorefront").catalogEntries.length > 0);
    assert.ok(storefronts.find(({ name }) => name === "BRSeason16").catalogEntries.length >= 2);
    const world = await request("GET", "/fortnite/api/game/v2/world/info");
    assert.ok(world.theaters.some(({ displayName }) => displayName.en === "Mild Meadows"));
    assert.match(String(await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")), /PhoenixSeasonDisplayInfoMap;RowUpdate;5;EventFlagName;EventFlag\.Phoenix\.NewBeginnings/);
  } finally { await backend.close(); }
});

test("16.00's Arena is Season 6's: Solo, Duos and Trios with their points and bus fares; 15.50 keeps Solo and Squads", () => {
  const { events, templates } = arenaEvents(v1600, { gameId: "Fortnite" }, {});
  assert.deepEqual(events.map(({ eventId }) => eventId), ["Solo", "Duos", "Trios"].map((mode) => `epicgames_Arena_S16_${mode}`));
  for (const { eventWindows } of events) {
    assert.deepEqual(eventWindows.map(({ metadata }) => metadata.ThresholdToAdvanceDivision).slice(0, 9), [250, 500, 1000, 1500, 2500, 4000, 6000, 12000, 16000]);
    assert.deepEqual(eventWindows.map(({ eventTemplateId }) => templates.find((template) => template.eventTemplateId === eventTemplateId).scoringRules
      .find(({ trackedStat }) => trackedStat === "MATCH_PLAYED_STAT")?.rewardTiers[0].pointsEarned ?? 0), [0, 0, 0, -10, -20, -30, -40, -60, -60, -70]);
  }
  const points = (mode, place) => arenaMatchPoints(mode, 0, { place, teamKills: 1 }, {}, 16);
  assert.deepEqual([points("Solo", 1), points("Solo", 25), points("Duos", 1), points("Duos", 7), points("Duos", 12), points("Duos", 13), points("Trios", 1), points("Trios", 8)],
    [200, 80, 190, 100, 70, 10, 187, 67]);
  for (const { playlist_tile_image: tile } of arenaTournamentInformation(v1600, "", {})) {
    assert.ok(arenaTileFiles.has(tile.split("/").at(-1)) && fs.existsSync(new URL(`../src/tournaments/images/epic/${tile.split("/").at(-1)}`, import.meta.url)), tile);
  }
  assert.deepEqual(arenaEvents(v1550, { gameId: "Fortnite" }, {}).events.map(({ eventId }) => eventId), ["epicgames_Arena_S15_Solo", "epicgames_Arena_S15_Squads"]);
});

test("16.00's Island Select has the Thermometer 2.0 island in place of 15.50's XL one", () => {
  const xl = "CreativePlot:flatgridbetathermometer_xl";
  const large = "CreativePlot:flatgrid_giant_betathermometerv2";
  const makes = (build) => [xl, large].map((id) => Boolean(createdPlotType(id, build)));
  const hides = (build) => inBuild(build, () => [xl, large].map((id) => isForeignTemplate(id)));
  assert.deepEqual([makes("15341163"), makes(v1550), makes(v1600)], [[false, false], [true, false], [false, true]]);
  assert.deepEqual([hides("15341163"), hides(v1550), hides(v1600)], [[true, true], [false, true], [true, false]]);
  assert.equal(playerPlotTypes.filter(({ templateId }) => createdPlotType(templateId, v1600)).length, 31);
});
