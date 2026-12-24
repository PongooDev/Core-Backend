import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getAthenaQuest } from "../src/gamedata/athena.js";
import { advanceAthenaObjectives, athenaQuestLogin, settleCreativePlaytime } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Creative's playtime quests (12.00 on): given anew each day, and their medals' XP, which the gameserver reports as each is
// earned (recordresults' xpOnly).
const v740 = "5046157", v1131 = "10800459", v1200 = "11556442", v1340 = "14113327", v1400 = "14211474";
const dayMs = 24 * 60 * 60 * 1000;
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-playtime-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1400000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const held = (session) => Object.entries(session.profile("athena").profile.items).filter(([, { templateId }]) => /quest_br_creative_playtimetracker_/i.test(templateId));
const minutesOf = ([, { attributes }]) => Object.entries(attributes).find(([name]) => name.startsWith("completion_"))[1];

test("12.00's, 13.40's and 14.00's quest login gives the five playtime quests, 11.31's none", () => {
  for (const build of [v1200, v1340, v1400]) {
    withSession(build, (session) => {
      athenaQuestLogin(session);
      const quests = held(session).map(([, { templateId }]) => templateId.split(":")[1]).sort();
      assert.equal(quests.length, 5, build);
      assert.deepEqual(quests.map((id) => getAthenaQuest(id).objectives[0].count), [15, 30, 45, 60, 75], build);
      assert.ok(held(session).every(([, { attributes }]) => attributes.sent_new_notification === true), "not announced");
      athenaQuestLogin(session);
      assert.equal(held(session).length, 5, "not given twice");
    });
  }
  withSession(v1131, (session) => {
    athenaQuestLogin(session);
    assert.equal(held(session).length, 0);
    assert.equal(session.profile("athena").profile.coreCreativePlaytimeDay, undefined);
  });
});

test("the minutes stay within the day, done quests stay done, and the next day starts all five over", () => {
  withSession(v1400, (session) => {
    const now = Date.now();
    settleCreativePlaytime(session, now);
    const minutes = (count) => advanceAthenaObjectives(session, held(session).map(([, { templateId }]) => ({ statName: getAthenaQuest(templateId.split(":")[1]).objectives[0].name, count })));
    minutes(15);
    settleCreativePlaytime(session, now);
    assert.deepEqual(held(session).map(minutesOf), Array(5).fill(15));
    assert.deepEqual(held(session).map(([, { attributes }]) => attributes.quest_state === "Active"), [false, true, true, true, true]);
    settleCreativePlaytime(session, now + dayMs);
    assert.deepEqual(held(session).map(minutesOf), Array(5).fill(0));
    assert.ok(held(session).every(([, { attributes }]) => attributes.quest_state === "Active"));
  });
});

test("a Creative medal's XP is paid once: not for the report sent again, nor for the medal earned again that day; no stats, no answer", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Playtime1400");
    const headers = { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-14.00-CL-${v1400}`, "Content-Type": "application/json" };
    const go = (urlPath, body, token = player.token) => send({ host: "127.0.0.1", port: backend.port, method: "POST", path: urlPath,
      headers: { ...headers, Authorization: `bearer ${token}` } }, JSON.stringify(body));
    const dedicated = await dedicatedServerToken(backend.port);
    // A player whose first read of the day is the gameserver's has the quests too.
    const read = await go(`/fortnite/api/game/v2/profile/${player.accountId}/dedicated_server/QueryProfile?profileId=athena&rvn=-1`, {}, dedicated);
    assert.equal(read.status, 200);
    assert.equal(Object.values(read.body.profileChanges[0].profile.items).filter(({ templateId }) => /playtimetracker/i.test(templateId)).length, 5);

    const athena = async () => (await go(`/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, {})).body.profileChanges[0].profile;
    const xpOf = ({ stats: { attributes } }) => [attributes.level ?? 1, attributes.xp ?? 0];
    const medal = async (matchId, index, extra = {}) => {
      const report = await go("/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 35, matchId, results: [{ accountId: player.accountId, xpOnly: true,
        accoladeXp: 6300, restedXp: 0, accolades: [{ templateId: `Accolades:AccoladeId_Medal_Creative_Playtime_${index}`, count: 1, medal: false }], ...extra }] }, dedicated);
      assert.equal(report.status, 200);
      assert.deepEqual(report.body?.results ?? [], [], "no match to answer for");
      return xpOf(await athena());
    };
    const before = xpOf(await athena());
    const first = await medal("playtime-a", 0);
    assert.notDeepEqual(first, before);
    assert.equal(first[0] === before[0] ? first[1] - before[1] : 6300, 6300);
    assert.deepEqual(await medal("playtime-a", 0), first, "the same report again");
    assert.deepEqual(await medal("playtime-b", 0), first, "the same medal from another server");
    assert.notDeepEqual(await medal("playtime-c", 1), first, "the next medal");
    const last = xpOf(await athena());
    assert.deepEqual(await medal("playtime-d", 2, { accoladeXp: 0 }), last, "no XP, nothing");
    assert.deepEqual(await medal("", 3), last, "no id, nothing");
    const stats = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `/fortnite/api/statsv2/account/${player.accountId}`,
      headers: { ...headers, Authorization: `bearer ${player.token}` } });
    assert.ok(!JSON.stringify(stats.body?.stats ?? {}).includes("matchesplayed"), "no match in the stats");
  } finally {
    backend.close();
  }
});

test("a 7.40 client isn't sent the playtime quests, nor Season 13's secret ones; back on 14.00 both are there with their progress", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Playtime740");
    const command = async (name, version, build, token = player.token, kind = "client", body = {}) => {
      const answer = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `/fortnite/api/game/v2/profile/${player.accountId}/${kind}/${name}?profileId=athena&rvn=-1`,
        headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${build}`, "Content-Type": "application/json", Authorization: `bearer ${token}` } }, JSON.stringify(body));
      assert.equal(answer.status, 200, `${name} on ${version}`);
      return answer.body;
    };
    const theirs = /playtimetracker_|athenaquest_(cb_|aa[0-9])/i;
    const quests = async (version, build) => Object.fromEntries(Object.entries((await command("QueryProfile", version, build)).profileChanges[0].profile.items)
      .filter(([, { templateId }]) => theirs.test(templateId)));
    await command("ClientQuestLogin", "14.00", v1400);
    const given = Object.values(await quests("14.00", v1400)).map(({ templateId }) => templateId);
    assert.equal(given.filter((id) => /playtimetracker_/.test(id)).length, 5);
    assert.equal(given.filter((id) => /athenaquest_/.test(id)).length, 7);
    const statName = inBuild(v1400, () => getAthenaQuest("quest_br_creative_playtimetracker_4").objectives[0].name);
    await command("UpdateQuests", "14.00", v1400, await dedicatedServerToken(backend.port), "dedicated_server", { advance: [{ statName, count: 20, timestampOffset: 0 }] });
    const before = await quests("14.00", v1400);
    assert.ok(Object.values(before).some(({ attributes }) => attributes[`completion_${statName}`] === 20), "20 minutes counted");
    const login = await command("ClientQuestLogin", "7.40", v740);
    assert.ok(!theirs.test(JSON.stringify(login)), "nor in the login's answer");
    assert.deepEqual(await quests("7.40", v740), {});
    await command("ClientQuestLogin", "14.00", v1400);
    assert.deepEqual(await quests("14.00", v1400), before);
  } finally {
    backend.close();
  }
});
