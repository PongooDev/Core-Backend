import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents, isEventActive, newBeginningsVentureFlag, redWillowsEveFlag, valorFlag, winterfestVentureFlag } from "../src/events/events.js";
import { shiftedDatedSchedule, datedEvent } from "../src/events/datedflags.js";
import { hunterPortalStates } from "../src/events/hunterportals.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hasLtm, ltmOn, ltms } from "../src/events/ltms.js";
import { asyncInterpolationBuilds } from "../src/events/update1520.js";
import { rapidFireSmgRows } from "../src/events/update1550.js";
import { newBeginningsVentureQuests, valorQuests, venturesLookRows, venturesSeasonNow } from "../src/events/ventures.js";
import { athenaChallengeBundles, athenaCosmetics, getAthenaQuest } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { brokenChallenges, challengeWeekCount, ownedStyleSchedule } from "../src/profiles/challenges.js";
import { playerPlotTypes } from "../src/profiles/creative.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { crewSets } from "../src/store/crewsets.js";
import { findRealMoneyOffer } from "../src/store/currency.js";
import { season15EventItems } from "../src/store/eventstore.js";
import { zeroPointStates } from "../src/events/zeropoint.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.50 (CL-15526472, Update v15.50, 2 March 2021).
const v1550 = "15526472";
const v1530 = "15341163";
const v1521 = "15083856";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const userAgent = `Fortnite/++Fortnite+Release-15.50-CL-${v1550} Windows/10.0.19041.1.256.64bit`;
const season = { mode: "auto", seasonStarts: { 15: "2020-12-02" } };

test("15.50 is known, with its own game data and the season's cards", () => {
  assert.equal(versionOf(v1550), "15.50");
  assert.equal(new Date(releasedOn(v1550)).toISOString().slice(0, 10), "2021-03-02");
  assert.equal(getBuild({ get: () => userAgent }), v1550);
  assert.equal(battleBusGroupOf(v1550).id, "build1500");
  inBuild(v1550, () => assert.equal(dataBuild(v1550), v1550));
  for (const card of ["season15", "mandalorian", "season11Lobby", "partyRoyaleStage1250", "legendaryQuests1550", "hunterPortals1550", "zeroPoint1550", "venturesNewBeginnings", "valor"]) assert.equal(eventCard(card).ranges.at(-1)[1], ({ season11Lobby: 16163563, partyRoyaleStage1250: 16163563, venturesNewBeginnings: 15685441 })[card] ?? Number(v1550), card);
  assert.ok(asyncInterpolationBuilds.includes(Number(v1550)));
  assert.equal(livingWorldRows(v1550).length, 1);
});

test("the Rapid Fire SMG is in floor loot and chests on 15.50 alone, in the default table and the default modes' own copy", () => {
  for (const build of ["15014719", v1521, v1530]) assert.deepEqual(rapidFireSmgRows(build), [], build);
  const rows = rapidFireSmgRows(v1550);
  assert.equal(rows.length, 18);
  assert.ok(rows.every(({ row, column, value }) => /^WorldList\.(AthenaLoot\.Weapon\.(High)?SMG|ApolloLoot\.Weapon\.SMG)\.\d\d$/.test(row) && column === "Weight" && value > 0));
});

test("the hunters' portals open on their days, those each build's island has", () => withEvents(season, () => {
  const names = (build, iso) => (hunterPortalStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType);
  assert.deepEqual(names(v1550, "2020-12-05T00:00:00Z"), []);
  assert.deepEqual(names(v1550, "2021-02-17T20:00:00Z"), ["WPICK02", "CPICK02", "NPICK02", "TPICK02", "MPICK02", "SKPICK01"]);
  assert.deepEqual(names(v1550, "2021-03-07T00:00:00Z"), ["W", "C", "N", "T", "M", "SK", "K", "SF"].map((code) => `${code}PICK02`));
  assert.deepEqual(names(v1530, "2021-03-07T00:00:00Z"), ["W", "C", "N", "T", "M"].map((code) => `${code}PICK02`));
  assert.deepEqual(names(v1521, "2021-01-20T20:00:00Z"), ["WPICK02", "CPICK02", "NPICK02", "TPICK01"]);
  assert.deepEqual(names("14835335", "2021-03-07T00:00:00Z"), []);
  const [{ events: [opening] }] = hunterPortalStates(at("2020-12-12T20:00:00Z"), v1550);
  assert.deepEqual([opening.eventType, opening.activeSince, opening.activeUntil], ["WPICK01", "2020-12-12T14:00:00.000Z", "2020-12-13T14:00:00.000Z"]);
}));

test("the Zero Point destabilizes from 15.50's day to the season's end, on 15.50 alone, with its real start and end", () => {
  const events = (iso, build = v1550) => zeroPointStates(at(iso), build)[0]?.events ?? [];
  const whole = [{ eventType: "DZP", activeSince: "2021-03-02T14:00:00.000Z", activeUntil: "2021-03-16T00:00:00.000Z" }];
  withEvents(season, () => {
    assert.deepEqual(events("2021-03-02T13:59:00Z"), []);
    for (const iso of ["2021-03-02T14:00:00Z", "2021-03-10T00:00:00Z", "2021-03-15T23:00:00Z"]) assert.deepEqual(events(iso), whole, iso);
    for (const build of [v1521, v1530, "15685441"]) assert.deepEqual(events("2021-03-10T00:00:00Z", build), [], build);
  });
  // A host today: the season's replay has it with the same length, wherever it is.
  withEvents({ mode: "auto", seasonStarts: { 15: "2027-01-01" } }, () => {
    const [{ activeSince, activeUntil }] = events("2027-04-08T00:00:00Z");
    assert.deepEqual([activeSince, activeUntil], ["2027-04-01T14:00:00.000Z", "2027-04-15T00:00:00.000Z"]);
  });
  // An admin's start keeps an end as far off.
  const schedule = shiftedDatedSchedule(datedEvent("zeroPoint1550"), { startAt: "2027-01-02T14:00:00.000Z" });
  assert.deepEqual(schedule, [{ step: "destabilizing", startAt: "2027-01-02T14:00:00.000Z", endAt: "2027-01-16T00:00:00.000Z" }]);
  withEvents({ ...season, datedFlags: { zeroPoint1550: { mode: "custom", schedule } } }, () =>
    assert.deepEqual(events("2027-01-05T00:00:00Z"), [{ eventType: "DZP", activeSince: schedule[0].startAt, activeUntil: schedule[0].endAt }]));
  withEvents({ ...season, datedFlags: { zeroPoint1550: { mode: "off" } } }, () => assert.deepEqual(events("2021-03-10T00:00:00Z"), []));
});

test("Heavy Metal, Classic Loot and Bodyguard are on one after the other, each with its tile", () => {
  const modes = { heavyMetal: ["heavyMetalSoloSeason15", "2021-03-03T15:00:00Z"], classicLoot: ["classicLootSolo", "2021-03-09T15:00:00Z"], bodyguard: ["bodyguardDuos", "2021-03-13T15:00:00Z"] };
  const on = (id, iso) => withEvents(season, () => inBuild(v1550, () => ltmOn(id, v1550, { ltmOriginalDates: true, matchmakingModes: Object.fromEntries(Object.values(modes).map(([mode]) => [mode, true])) }, at(iso))));
  for (const [id] of Object.values(modes)) {
    assert.ok(hasLtm(id, v1550) && !hasLtm(id, v1530), id);
    assert.deepEqual(Object.values(modes).map(([, iso]) => on(id, iso)), Object.values(modes).map(([other]) => other === id), id);
    assert.match(epicPlaylistImageOf(ltms.find((ltm) => ltm.id === id).playlistName, v1550), /^(https:\/\/cdn2\.unrealengine\.com|\/content\/api\/playlist-images)\//);
  }
});

test("Super Knockback is a host's switch of 15.50 alone, on the playlists that need no tournament", () => {
  const sizes = { Solo: [1278, 1], Duos: [1276, 2], Trios: [1282, 3], Squads: [1280, 4] };
  for (const [size, [playlistId, players]] of Object.entries(sizes)) {
    const id = `superKnockback${size}`;
    const ltm = ltms.find((entry) => entry.id === id);
    assert.deepEqual([ltm.playlistName, ltm.playlistId, ltm.playlistTeams.maxTeamSize, ltm.tournament], [`Playlist_ShowdownTournament_Builder_${size}_Test`, playlistId, players, undefined]);
    assert.deepEqual([v1530, v1550, "15685441"].map((build) => hasLtm(id, build)), [false, true, false], id);
    withEvents(season, () => inBuild(v1550, () => {
      assert.equal(ltmOn(id, v1550, {}, at("2021-03-03T18:00:00Z")), false);
      assert.equal(ltmOn(id, v1550, { matchmakingModes: { [id]: true } }, at("2021-03-03T18:00:00Z")), true);
    }));
  }
});

test("every mode's Original dates can be read: a day or a time of day (13.20's Summer Splash and 14.40's Midas' Revenge were never on)", () => {
  const splash = (id, build, iso) => withEvents({ mode: "auto", seasonStarts: { 13: "2020-06-17", 14: "2020-08-27" } }, () => inBuild(build, () => ltmOn(id, build, { ltmOriginalDates: true }, at(iso))));
  assert.equal(ltms.flatMap(({ original }) => original ?? []).flatMap(({ start, end }) => [start, end]).filter((bound) => typeof bound === "string" && !/^\d{4}-\d\d-\d\d(T\d\d:\d\d:\d\dZ)?$/.test(bound)).length, 0);
  assert.deepEqual(["2020-07-06T13:00:00Z", "2020-07-07T00:00:00Z", "2020-07-08T15:00:00Z"].map((iso) => splash("fogOfWarSummerSplash", "13777676", iso)), [false, true, false]);
  assert.deepEqual(["2020-10-21T13:00:00Z", "2020-10-22T00:00:00Z"].map((iso) => splash("midasRevengeSquads", "14550713", iso)), [false, true]);
});

test("all fifteen weeks of Epic and Legendary Quests are finished", () => {
  inBuild(v1550, () => assert.equal(challengeWeekCount(), 15));
  assert.deepEqual(brokenChallenges.filter(({ builds }) => builds.includes(v1550)), []);
  withEvents(season, () => {
    const week = (iso) => legendaryQuestFlagsNow(at(iso), v1550).filter((name) => name.startsWith("EventFlag."));
    assert.deepEqual(week("2021-03-03T00:00:00Z"), ["EventFlag.LTQ_S15_Legendary_Week_13"]);
    assert.deepEqual(week("2021-03-12T00:00:00Z"), ["EventFlag.LTQ_S15_Legendary_Week_15"]);
  });
});

test("the Golden Touch Quest Pack and March's Crew set have what the files have", () => {
  const pack = findRealMoneyOffer("core_bundle_br_goldentouch");
  const crew = crewSets.find(({ month }) => month === "2021-03");
  const held = (build) => inBuild(build, () => { const known = new Set(Object.keys(athenaCosmetics()).map((id) => id.toLowerCase())); return [...pack.cosmetics, ...crew.cosmetics].filter((id) => known.has(id.toLowerCase())).length; });
  assert.deepEqual([held(v1530), held(v1550)], [0, 7]);
  assert.equal(ownedStyleSchedule("BundleSchedule_Styles_CatBurglar"), true);
  inBuild(v1550, () => {
    const quests = athenaChallengeBundles().questbundle_s15_catburglar.quests.map(({ quest }) => getAthenaQuest(quest));
    assert.equal(quests.flatMap(({ rewards }) => rewards).reduce((sum, { quantity }) => sum + quantity, 0), 1500);
  });
});

test("Mild Meadows is 15.30's and 15.50's Venture, the winter 15.21's; Valor is 15.50's alone", () => withEvents(season, () => {
  const now = (build) => inBuild(build, () => [venturesSeasonNow()?.name, ...[winterfestVentureFlag, redWillowsEveFlag, newBeginningsVentureFlag, valorFlag].map((flag) => isEventActive(flag))]);
  assert.deepEqual(now(v1521), ["Winterfest", true, true, false, false]);
  assert.deepEqual(now(v1530), ["NewBeginnings", false, false, true, false]);
  assert.deepEqual(now(v1550), ["NewBeginnings", false, false, true, true]);
  for (const build of [v1530, v1550]) inBuild(build, () => {
    for (const quest of newBeginningsVentureQuests) assert.ok(getQuest(quest), quest);
    assert.ok(getItem("GameplayModifier:gm_phoenix_escalation"));
  });
  inBuild(v1550, () => { for (const quest of valorQuests) assert.ok(getQuest(quest), quest); });
  assert.deepEqual([v1521, v1530, v1550].map((build) => inBuild(build, () => venturesLookRows(build).map(({ table }) => table.split("/")[1]))), [[], ["Game"], ["SaveTheWorld"]]);
}));

test("the Event Store's Mild Meadows items and Creative's Large Islands are in the data", () => {
  for (const { templateId, fromBuild } of season15EventItems.filter(({ fromBuild }) => fromBuild >= Number(v1530))) assert.ok(inBuild(String(fromBuild), () => getItem(templateId)), templateId);
  assert.deepEqual(playerPlotTypes.filter(({ firstBuild }) => firstBuild === Number(v1550)).map(({ templateId }) => templateId.split(":")[1]),
    ["flatgrid_giant", "oasis_giant", "flatgridbetathermometer_xl", "thehub_flatgrid_02", "thehub_floatingisland_02"]);
});

test("a 15.50 client logs in on a fresh backend: every request of its start is answered", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "Player1550");
    const request = async (method, path, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const answer = await send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      assert.ok(answer.status < 300, `${method} ${path}: ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
      return answer.body;
    };
    const mcp = (command, profile) => request("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, {});
    await request("GET", `/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-15.50-CL-${v1550}-Windows`)}`);
    const timeline = await request("GET", "/fortnite/api/calendar/v1/timeline");
    assert.equal(timeline.channels["client-events"].states[0].state.seasonNumber, 15);
    for (const [command, profile] of [["QueryProfile", "common_core"], ["ClientQuestLogin", "athena"], ["ClientQuestLogin", "campaign"], ["QueryProfile", "creative"],
      ["QueryProfile", "collections"], ["QueryProfile", "theater0"]]) assert.ok((await mcp(command, profile)).profileChanges.length, `${command} ${profile}`);
    const { storefronts } = await request("GET", "/fortnite/api/storefront/v2/catalog");
    assert.ok(storefronts.find(({ name }) => name === "BRWeeklyStorefront").catalogEntries.length > 0);
    const world = await request("GET", "/fortnite/api/game/v2/world/info");
    const meadows = world.theaters.find(({ uniqueId }) => uniqueId === "25D86CC64F0F3EE1831CFD9B2DF6D68C");
    assert.equal(meadows.displayName.en, "Mild Meadows");
    assert.equal(new Set(meadows.tiles.map(({ zoneTheme }) => zoneTheme).filter((theme) => /ZT_The/.test(theme))).size, 5);
    const game = String(await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini"));
    assert.match(game, /PhoenixSeasonDisplayInfoMap;RowUpdate;5;EventFlagName;EventFlag\.Phoenix\.NewBeginnings/);
    const smg = game.split(/\r?\n/).filter((line) => /SMG/.test(line));
    assert.equal(smg.length, 18);
    assert.equal(smg[0], "+DataTable=/Game/Items/Datatables/AthenaLootPackages_Client;RowUpdate;WorldList.AthenaLoot.Weapon.SMG.28;Weight;1");
    assert.equal(smg[9], "+DataTable=/Game/Athena/Playlists/AthenaCompositeLP;RowUpdate;WorldList.AthenaLoot.Weapon.SMG.28;Weight;1");
  } finally { await backend.close(); }
});
