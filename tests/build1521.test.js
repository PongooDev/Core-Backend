import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { arena1521Rows } from "../src/events/arena1521.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents } from "../src/events/events.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { hasLtm, ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { brokenChallenges, challengeWeekCount } from "../src/profiles/challenges.js";
import { buyBattlePass, buyTiers } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.21 (CL-15083856, Update v15.21, 20 January 2021).
const v1521 = "15083856";
const v1520 = "15070882";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-build1521-"));
  try { return run(createProfileStore(dir)); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
};
const userAgent = `Fortnite/++Fortnite+Release-15.21-CL-${v1521} Windows/10.0.19041.1.256.64bit`;

test("15.21 is known, with the season's builds and cards and every playlist 15.20 has", () => {
  assert.equal(versionOf(v1521), "15.21");
  assert.equal(new Date(releasedOn(v1521)).toISOString().slice(0, 10), "2021-01-20");
  assert.equal(getBuild({ get: () => userAgent }), v1521);
  assert.equal(battleBusGroupOf(v1521).id, "build1500");
  const held = (build) => ltms.filter(({ id }) => hasLtm(id, build)).map(({ id }) => id);
  assert.deepEqual(held(v1521), held(v1520));
  for (const card of ["season15", "mandalorian", "frostnite2020", "season11Lobby", "partyRoyaleStage1250"]) assert.ok(eventCard(card).ranges.at(-1)[1] >= Number(v1521), card);
  assert.equal(eventCard("legendaryQuests1521").ranges.at(-1)[1], Number(v1521));
});

test("15.21 has its own game data: nine weeks, one challenge out of reach and the Legendary Quests of Weeks 8 and 9", () => {
  inBuild(v1521, () => {
    assert.equal(dataBuild(v1521), v1521);
    assert.equal(challengeWeekCount(), 9);
  });
  assert.deepEqual(brokenChallenges.filter(({ builds }) => builds.includes(v1521)).map(({ quest }) => quest), ["quest_s15_milestone_complete_lquest_q05"]);
  withEvents({ mode: "auto", seasonStarts: { 15: "2020-12-02" } }, () => {
    const week = (iso, build) => legendaryQuestFlagsNow(at(iso), build).filter((name) => name.startsWith("EventFlag."));
    assert.deepEqual(week("2021-01-22T00:00:00Z", v1521), ["EventFlag.LTQ_S15_Legendary_Week_08"]);
    assert.deepEqual(week("2021-01-29T00:00:00Z", v1521), ["EventFlag.LTQ_S15_Legendary_Week_09"]);
  });
});

test("the Jungle Hunter's six quests are real on 15.21, with the Predator's set as their rewards", () => {
  const rewards = (build) => inBuild(build, () => [4, 5, 6, 7, 8, 9].map((q) => JSON.stringify(athenaChallengeBundles()[`questbundle_s15_nightmare_0${q}`].completionSteps).toLowerCase()));
  const items = ["lsid_270", "cid_991", "bid_688", "emote_nightmare", "pickaxe_id_540", "wrap_319"];
  for (const [i, quest] of rewards(v1521).entries()) assert.match(quest, new RegExp(items[i]), `q0${i + 4}`);
  for (const [i, quest] of rewards(v1520).entries()) assert.doesNotMatch(quest, new RegExp(items[i]), `15.20's q0${i + 4}`);
  const cosmetics = (build) => Object.keys(inBuild(build, athenaCosmetics)).map((id) => id.toLowerCase());
  const held = cosmetics(v1521);
  // The seventh's is the outfit's built-in emote, by its access token.
  for (const item of [...items.filter((id) => id !== "emote_nightmare"), "eid_nightmare_ms3aq", "cid_a_009"]) assert.ok(held.some((id) => id.includes(item)), item);
});

test("the quests of 20 January and after open on their days", () => {
  const openOn = (seasonDay) => withStore((store) => {
    const start = new Date(Date.now() - (seasonDay - 1) * 86400000).toISOString().slice(0, 10);
    return withEvents({ mode: "auto", seasonStarts: { 15: start } }, () => inBuild(v1521, () => {
      const session = openSession(store, "days");
      setUpAthena(session);
      buyBattlePass(session, seasonRewardFunctions());
      buyTiers(session, 1, seasonRewardFunctions());
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase())
        .filter((id) => /^challengebundle:.*(nightmare|coincollect|mission.*week_(0[89]|1))/.test(id)).map((id) => id.split(":")[1]).sort();
    }));
  });
  const predator = (count) => Array.from({ length: count }, (_, i) => `questbundle_s15_nightmare_0${i + 1}`);
  assert.deepEqual(openOn(49).filter((id) => id.includes("nightmare")), predator(3));
  assert.deepEqual(openOn(50).filter((id) => id.includes("nightmare")), predator(9), "20 January");
  assert.ok(!openOn(50).includes("missionbundle_s15_week_08") && openOn(51).includes("missionbundle_s15_week_08"), "21 January");
  assert.ok(!openOn(57).includes("missionbundle_s15_week_09") && openOn(58).includes("missionbundle_s15_week_09"), "28 January");
  assert.ok(!openOn(65).includes("missionbundle_s15_week_10"), "Week 10 is a stand-in");
});

test("Shockwave Grenades and Rift Fish are out of Arena's loot on 15.21 alone, and no other mode's table is touched", () => {
  assert.equal(arena1521Rows(v1521).length, 18);
  assert.deepEqual(arena1521Rows(v1520), []);
  for (const { table, column, value } of arena1521Rows(v1521)) assert.ok(/\/Showdown\/(Tournament\/)?AthenaCompositeLP_Showdown\./.test(table) && column === "Weight" && value === 0);
});

test("a 15.21 client logs in on a fresh backend: every request of its start is answered, on the day the build came out", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "Player1521");
    const request = async (method, path, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const answer = await send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      assert.ok(answer.status < 300, `${method} ${path}: ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
      return answer.body;
    };
    const mcp = (command, profile) => request("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, {});
    await request("GET", `/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-15.21-CL-${v1521}-Windows`)}`);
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
    const game = String(await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini"));
    assert.match(game, /\+DataTable=\/Game\/Athena\/Playlists\/Showdown\/AthenaCompositeLP_Showdown;RowUpdate;WorldList\.AthenaConsumables\.18;Weight;0/);
    await request("GET", "/fortnite/api/storefront/v2/keychain?numKeysDownloaded=0");
  } finally {
    backend.close();
  }
});
