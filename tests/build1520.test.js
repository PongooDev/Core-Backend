import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents } from "../src/events/events.js";
import { hasLtm, ltms } from "../src/events/ltms.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { events1510FlagsNow } from "../src/events/snowdown.js";
import { update1520EngineSection } from "../src/events/update1520.js";
import { redWillowsEveEventQuests, redWillowsEveQuests } from "../src/events/ventures.js";
import { athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { brokenChallenges, challengeWeekCount } from "../src/profiles/challenges.js";
import { buyBattlePass, buyTiers } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { foundersOffers, starterKitsOffers } from "../src/store/currency.js";
import { sectionMetaInfo } from "../src/store/shopsections.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.20 (CL-15070882, Update v15.20, 13 January 2021).
const v1520 = "15070882";
const v1510 = "15014719";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
// Season 15's replay on its own days.
const onItsDays = (run) => withEvents({ mode: "auto", seasonStarts: { 15: "2020-12-02" } }, run);
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-build1520-"));
  try { return run(createProfileStore(dir)); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
};
const userAgent = `Fortnite/++Fortnite+Release-15.20-CL-${v1520} Windows/10.0.19041.1.256.64bit`;

test("15.20 is known, with the season's builds and cards", () => {
  assert.equal(versionOf(v1520), "15.20");
  assert.equal(new Date(releasedOn(v1520)).toISOString().slice(0, 10), "2021-01-13");
  assert.equal(getBuild({ get: () => userAgent }), v1520);
  assert.equal(battleBusGroupOf(v1520).id, "build1500");
  for (const id of ["teamRumbleSeason15", "tournamentS15Solo", "arenaSolo", "creative", "battleLab", "partyRoyale"]) assert.equal(hasLtm(id, v1520), true, id);
  for (const id of ["snowdownShuffleDuos", "shuffleTiltedTaxisDuos"]) assert.deepEqual([hasLtm(id, v1520), hasLtm(id, v1510)], [false, true], id);
  for (const card of ["season15", "mandalorian", "frostnite2020", "season11Lobby", "partyRoyaleStage1250"]) assert.ok(eventCard(card).ranges.some(([first, last]) => first <= Number(v1520) && Number(v1520) <= last), card);
  assert.equal(eventCard("operationSnowdown1510").ranges.at(-1)[1], Number(v1510));
  configureEvents({ mode: "auto", seasonStarts: { 15: "2020-12-02" } });
  try {
    assert.deepEqual(events1510FlagsNow(new Date("2020-12-20T00:00:00Z"), v1520), [], "Operation: Snowdown is over");
  } finally {
    configureEvents(null);
  }
});

test("15.20 has its own game data: seven weeks, its broken challenges and Week 7's Legendary Quest", () => {
  inBuild(v1520, () => {
    assert.equal(dataBuild(v1520), v1520);
    assert.equal(challengeWeekCount(), 7);
    for (const { quest } of brokenChallenges.filter(({ builds }) => builds.includes(v1520))) assert.ok(getAthenaQuest(quest), quest);
  });
  assert.equal(brokenChallenges.filter(({ builds }) => builds.includes(v1520)).length, 6);
  onItsDays(() => {
    const week = (iso, build) => legendaryQuestFlagsNow(at(iso), build).filter((name) => name.startsWith("EventFlag."));
    assert.deepEqual(week("2021-01-15T00:00:00Z", v1520), ["EventFlag.LTQ_S15_Legendary_Week_07"]);
  });
});

test("the update in the season's middle puts the Predator's schedules in the mystery ones' place for the pass, and gives everyone the XP coins'", () => withStore((store) => {
  const known = new Set();
  const heldOn = (build, account, pass) => inBuild(build, () => {
    const session = openSession(store, account);
    if (!known.has(account)) {
      known.add(account);
      setUpAthena(session);
      if (pass) {
        buyBattlePass(session, seasonRewardFunctions());
        buyTiers(session, 1, seasonRewardFunctions());
      }
    }
    athenaQuestLogin(session);
    session.commit();
    return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase())
      .filter((id) => /^challengebundleschedule:season15_(mystery|nightmare|schedule_event_coincollect)/.test(id)).map((id) => id.split("season15_")[1].split("_")[0]);
  });
  const count = (names) => ({ mystery: names.filter((name) => name === "mystery").length, nightmare: names.filter((name) => name === "nightmare").length, coins: names.filter((name) => name === "schedule").length });
  assert.equal(inBuild(v1520, () => athenaSeason().midSeasonUpdates.length), 2);
  assert.deepEqual(count(heldOn(v1510, "holder", true)), { mystery: 9, nightmare: 0, coins: 0 });
  assert.deepEqual(count(heldOn(v1520, "holder", true)), { mystery: 0, nightmare: 9, coins: 1 });
  assert.equal(count(heldOn(v1510, "holder", true)).mystery, 9, "back on the earlier build, where they are the pass's");
  assert.deepEqual(count(heldOn(v1520, "free", false)), { mystery: 0, nightmare: 0, coins: 1 });
}));

test("the Predator's first three open on the update's day, Week 7 and its XP coins a day later, and no stand-in week does", () => {
  const openOn = (seasonDay) => withStore((store) => {
    const start = new Date(Date.now() - (seasonDay - 1) * 86400000).toISOString().slice(0, 10);
    return withEvents({ mode: "auto", seasonStarts: { 15: start } }, () => inBuild(v1520, () => {
      const session = openSession(store, "days");
      setUpAthena(session);
      buyBattlePass(session, seasonRewardFunctions());
      buyTiers(session, 1, seasonRewardFunctions());
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase())
        .filter((id) => /^challengebundle:.*(nightmare|coincollect|mission.*week_0[7-9])/.test(id)).map((id) => id.split(":")[1]).sort();
    }));
  });
  const predator = ["questbundle_s15_nightmare_01", "questbundle_s15_nightmare_02", "questbundle_s15_nightmare_03"];
  assert.deepEqual([openOn(42), openOn(43)], [[], predator]);
  const week7 = ["missionbundle_s15_week_07", "questbundle_event_s15_coincollectxp_week_07", ...predator];
  assert.deepEqual([openOn(44), openOn(52)], [week7, week7], "Week 8 is a stand-in");
});

test("Red Willow's Eve is 15.20's", () => {
  inBuild(v1520, () => {
    for (const quest of redWillowsEveQuests) assert.ok(getQuest(quest), quest);
    assert.deepEqual(redWillowsEveEventQuests({ items: {} }), [], "not before the Ventures are unlocked");
  });
  inBuild(v1510, () => assert.equal(getQuest(redWillowsEveQuests[0]), undefined));
});

test("the Machinist Mina Pack takes the Powerhouse Pack's place on 25 January, 7 PM ET, 15.20 alone", () => onItsDays(() => {
  const packs = (build, iso) => inBuild(build, () => [...foundersOffers("buyer", { items: {} }, at(iso)), ...starterKitsOffers("buyer", { items: {} }, at(iso))]
    .map(({ offerId }) => offerId).filter((id) => /^core_stw_(powerhouse|machinistmina)$/.test(id)));
  assert.deepEqual([...new Set(packs(v1520, "2021-01-25T23:00:00Z"))], ["core_stw_powerhouse"]);
  assert.deepEqual([...new Set(packs(v1520, "2021-01-26T01:00:00Z"))], ["core_stw_machinistmina"]);
  assert.deepEqual([...new Set(packs(v1510, "2021-01-26T01:00:00Z"))], ["core_stw_powerhouse"]);
}));

test("15.20's new playlists are a host's switches, and the ones gone from its paks aren't offered", () => {
  for (const id of ["floorIsLavaSoloSeason15", "floorIsLavaDuosSeason15", "floorIsLavaSquadsSeason15", "knockoutShuffleTrios", "creativeLtmBoltBash"]) {
    assert.deepEqual([hasLtm(id, v1520), hasLtm(id, v1510)], [true, false], id);
    const { defaultOn, playlistName } = ltms.find((ltm) => ltm.id === id);
    assert.ok(!defaultOn && epicPlaylistImageOf(playlistName, v1520), id);
  }
  for (const id of ["shockwaveSolo", "airRoyaleDuos16", "tiltedTaxisSquads12", "creativeSpyWithinGold"]) assert.ok(hasLtm(id, v1520), id);
  for (const id of ["rallyRoyaleSoloSeason15", "shuffleShockwaveDuos"]) assert.ok(!hasLtm(id, v1520), id);
});

test("a tile picture 15.20 added is not named to 15.10", () => {
  const picture = (build) => inBuild(build, () => JSON.stringify(sectionMetaInfo("BRWeeklyStorefront", { offerId: "one", templateId: "AthenaCharacter:CID_994_Athena_Commando_M_Lexa", prices: [] })));
  assert.match(picture(v1520), /DAv2_CID_994_M_Lexa/);
  assert.doesNotMatch(picture(v1510), /DAv2_CID_994_M_Lexa/);
});

test("a 15.20 client logs in on a fresh backend: every request of its start is answered, on the day the build came out", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "Player1520");
    const request = async (method, path, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const answer = await send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      assert.ok(answer.status < 300, `${method} ${path}: ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
      return answer.body;
    };
    const mcp = (command, profile) => request("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, {});
    await request("GET", `/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-15.20-CL-${v1520}-Windows`)}`);
    const timeline = await request("GET", "/fortnite/api/calendar/v1/timeline");
    const { state, activeEvents } = timeline.channels["client-events"].states[0];
    assert.equal(state.seasonNumber, 15);
    assert.ok(activeEvents.some(({ eventType }) => eventType === "NewFire1"), "the Mandalorian");
    for (const [command, profile] of [["QueryProfile", "common_core"], ["ClientQuestLogin", "athena"], ["ClientQuestLogin", "campaign"], ["QueryProfile", "creative"],
      ["QueryProfile", "collections"], ["QueryProfile", "theater0"]]) assert.ok((await mcp(command, profile)).profileChanges.length, `${command} ${profile}`);
    const { storefronts } = await request("GET", "/fortnite/api/storefront/v2/catalog");
    assert.ok(storefronts.find(({ name }) => name === "BRWeeklyStorefront").catalogEntries.length > 0);
    const page = await request("GET", "/content/api/pages/fortnite-game");
    assert.ok(page.battleroyalenewsv2 && page.radiostations !== null);
    await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini");
    await request("GET", "/fortnite/api/storefront/v2/keychain?numKeysDownloaded=0");
  } finally {
    backend.close();
  }
});

test("15.20 and 15.21 get 15.10's p.UseAsyncInterpolation back, so a motorboat doesn't bounce on the water", async () => {
  for (const build of [v1520, "15083856", "15341163", "15526472", "15685441", "15913292", "15987165", "16163563", "16218553"]) assert.equal(update1520EngineSection(build), "[ConsoleVariables]\r\np.UseAsyncInterpolation=0\r\n", build);
  for (const build of [v1510, "4352937", null]) assert.equal(update1520EngineSection(build), "", String(build));
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "Boatswain");
    const answer = await fetch(`http://127.0.0.1:${backend.port}/fortnite/api/cloudstorage/system/DefaultEngine.ini`,
      { headers: { Authorization: `bearer ${token}`, "User-Agent": userAgent } });
    const ini = await answer.text();
    assert.ok(ini.split("\r\n").includes("p.UseAsyncInterpolation=0"), ini);
  } finally {
    backend.close();
  }
});
