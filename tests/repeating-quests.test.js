import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getQuest, questIds } from "../src/gamedata/quests.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Quests to do again and again (a TransientQuest that grants itself): profiles/progress.js repeatsItself.
const agents = { "3700114": "game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-3700114",
  "4000805": "game=Fortnite, engine=UE4, build=++Fortnite+Release-3.5-CL-4000805",
  "4214610": "game=FortniteGame, engine=UE4, build=++Fortnite+Release-5.00-CL-4214610",
  "4402180": "game=FortniteGame, engine=UE4, build=++Fortnite+Release-6.00-CL-4402180",
  "5046157": "game=FortniteGame, engine=UE4, build=++Fortnite+Release-7.40-CL-5046157",
  "13498980": "game=FortniteGame, engine=UE4, build=++Fortnite+Release-12.61-CL-13498980",
  "14113327": "game=FortniteGame, engine=UE4, build=++Fortnite+Release-13.40-CL-14113327",
  "14211474": "game=FortniteGame, engine=UE4, build=++Fortnite+Release-14.00-CL-14211474" };

function mcp(build, port, { accountId, token }, name, body = {}) {
  const text = JSON.stringify(body);
  const profileId = Number(build) >= 4000805 ? "campaign" : "profile0"; // 3.5 split it
  return send({
    host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agents[build], Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }
  }, text);
}
const fileOf = (backend, accountId) => path.join(backend.dataDir, "accounts", accountId, "profiles", "profile0.json");
const read = (backend, accountId) => JSON.parse(fs.readFileSync(fileOf(backend, accountId), "utf8"));
const held = (backend, accountId, questId) => Object.entries(read(backend, accountId).items).filter(([, item]) => item.templateId.toLowerCase() === `quest:${questId}`);
// The account's quest in a state, given one if it has none.
function put(backend, build, accountId, questId, state) {
  const profile = read(backend, accountId);
  const itemId = held(backend, accountId, questId)[0]?.[0] ?? `test-${questId}`;
  const attributes = { quest_state: state, last_state_change_time: new Date().toISOString(), sent_new_notification: true };
  for (const { name, count } of inBuild(build, () => getQuest(questId)).objectives) attributes[`completion_${name}`] = state === "Active" ? 0 : count;
  profile.items[itemId] = { templateId: `Quest:${questId}`, attributes, quantity: 1 };
  fs.writeFileSync(fileOf(backend, accountId), JSON.stringify(profile));
  return itemId;
}

test("a quest that grants itself to do again is a TransientQuest with no expiry and a count that starts at nothing", () => {
  for (const build of Object.keys(agents)) {
    inBuild(build, () => {
      const repeating = questIds().filter((questId) => getQuest(questId).type === "TransientQuest"
        && (getQuest(questId).hiddenRewards ?? []).some(({ templateId }) => templateId.toLowerCase() === `quest:${questId}`));
      assert.ok(repeating.length, build);
      for (const questId of repeating) {
        const quest = getQuest(questId);
        assert.equal(quest.expirationDuration, undefined, questId);
        assert.ok(quest.objectives.length && quest.objectives.every(({ itemEvent, count }) => !itemEvent && count > 0), questId);
        assert.ok(quest.rewards?.length || quest.selectableRewards?.length, questId);
      }
    });
  }
});

// The builds that hand one out: 1.7.2's Horde Bash, 3.5.1's Into the Storm, 5.0's Road Trip, 6.00's Cram Session, 12.61's Blockbuster, 13.40's Birthday and 14.00's Hit the Road (its Starlight ones wait for the Dungeons' day).
for (const [build, questId] of [["3700114", "scavengerquest_completestormzones"], ["4000805", "stormquest_2018_completestormzones_repeatable"], ["4402180", "genericquest_killfirehusks_repeatable"],
  ["4214610", "genericquest_completestormzones_repeatable"], ["13498980", "blockbusterquest_2018_killminibosses_repeatable"], ["14113327", "anniversaryquest_2019_complete_cake_repeatable"],
  ["14211474", "maydayquest_2019_collectcasettes_repeatable"]]) {
  test(`${build}: ${questId} starts over each time it is claimed, not before`, async () => {
    const backend = await startBackend();
    try {
      const player = await userLogin(backend.port, `Repeat${build}`);
      const { accountId } = player;
      const login = await mcp(build, backend.port, player, "ClientQuestLogin");
      assert.equal(login.status, 200, JSON.stringify(login.body));
      const seen = new Set();
      for (let time = 1; time <= 3; time++) {
        const [[itemId, item], ...more] = held(backend, accountId, questId);
        assert.equal(more.length, 0, "one at a time");
        assert.equal(item.attributes.quest_state, "Active");
        for (const [key, value] of Object.entries(item.attributes)) if (key.startsWith("completion_")) assert.equal(value, 0, key);
        assert.ok(!seen.has(itemId));
        seen.add(itemId);

        // Active or completed, a login leaves it as it is.
        await mcp(build, backend.port, player, "ClientQuestLogin");
        assert.equal(held(backend, accountId, questId)[0][0], itemId);
        put(backend, build, accountId, questId, "Completed");
        await mcp(build, backend.port, player, "ClientQuestLogin");
        assert.deepEqual(held(backend, accountId, questId).map(([id, { attributes }]) => [id, attributes.quest_state]), [[itemId, "Completed"]]);

        assert.equal((await mcp(build, backend.port, player, "ClaimQuestReward", { questId: itemId, selectedRewardIndex: 0 })).status, 200);
      }

      // Claimed before Core gave it again: the next quest login does, once.
      const stuck = put(backend, build, accountId, questId, "Claimed");
      await mcp(build, backend.port, player, "ClientQuestLogin");
      const [[again, { attributes }]] = held(backend, accountId, questId);
      assert.notEqual(again, stuck);
      assert.equal(attributes.quest_state, "Active");
      await mcp(build, backend.port, player, "ClientQuestLogin");
      assert.deepEqual(held(backend, accountId, questId).map(([id]) => id), [again]);
    } finally {
      backend.close();
    }
  });
}

// 7.40 and 13.40 run no Blockbuster, and 13.40 is past 11.20's Dungeons.
for (const [build, questId] of [["5046157", "blockbusterquest_2018_killfirehusks_repeatable"],
  ["5046157", "genericquest_killfirehusks_repeatable"], ["13498980", "anniversaryquest_2019_complete_cake_repeatable"],
  ["14113327", "blockbusterquest_2018_killfirehusks_repeatable"], ["14113327", "starlightquest_kill_minibosses"]]) {
  test(`${build}: ${questId}, which it doesn't give, stays claimed`, async () => {
    const backend = await startBackend();
    try {
      const player = await userLogin(backend.port, `Over${build}`);
      await mcp(build, backend.port, player, "ClientQuestLogin");
      const itemId = put(backend, build, player.accountId, questId, "Completed");
      assert.equal((await mcp(build, backend.port, player, "ClaimQuestReward", { questId: itemId, selectedRewardIndex: 0 })).status, 200);
      await mcp(build, backend.port, player, "ClientQuestLogin");
      assert.deepEqual(held(backend, player.accountId, questId).map(([id, { attributes }]) => [id, attributes.quest_state]), [[itemId, "Claimed"]]);
    } finally {
      backend.close();
    }
  });
}
