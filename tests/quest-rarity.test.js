import { test } from "node:test";
import assert from "node:assert/strict";
import { send, startBackend, userLogin } from "./helpers.js";

// 15.00's quest items carry their rarity (Core-Backend #603, profiles/questrarity.js).
const agent = (version, build) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.256.64bit`;

async function questsOn(version, build) {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Rarity");
    const mcp = async (command, body = {}, rvn = -1) => (await send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=${rvn}`,
      headers: { "User-Agent": agent(version, build), Authorization: `bearer ${player.token}`, "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(JSON.stringify(body)) } }, JSON.stringify(body))).body;
    const before = await mcp("QueryProfile");
    const login = await mcp("ClientQuestLogin", {}, before.profileCommandRevision);
    const added = login.profileChanges.filter(({ changeType, item }) => changeType === "itemAdded" && item.templateId.startsWith("Quest:")).map(({ item }) => item);
    const { items } = (await mcp("QueryProfile")).profileChanges[0].profile;
    return { added, held: Object.values(items).filter(({ templateId }) => templateId.startsWith("Quest:")), others: Object.values(items).filter(({ templateId }) => !templateId.startsWith("Quest:")) };
  } finally {
    backend.close();
  }
}

test("each of 15.00's quests goes out with its definition's rarity, when it is given and in the whole profile", async () => {
  const { added, held, others } = await questsOn("15.00", "14835335");
  const rarityOf = (items, pattern) => [...new Set(items.filter(({ templateId }) => pattern.test(templateId)).map(({ attributes }) => attributes.quest_rarity))];
  assert.ok(added.length, "the login's own changes");
  for (const items of [added, held]) {
    assert.deepEqual(rarityOf(items, /_w\d+_vr_q/), ["epic"]);
    assert.deepEqual(rarityOf(items, /_milestone_/), ["rare"], "every stage of a Milestone");
  }
  assert.ok(held.every(({ attributes }) => ["common", "uncommon", "rare", "epic", "legendary"].includes(attributes.quest_rarity)));
  assert.ok(held.some(({ attributes }) => attributes.quest_rarity === "uncommon"));
  assert.ok(others.every(({ attributes }) => !("quest_rarity" in attributes)));
});

test("an earlier build's quests have no quest_rarity", async () => {
  const { held } = await questsOn("14.60", "14786821");
  assert.ok(held.length && held.every(({ attributes }) => !("quest_rarity" in attributes)));
});
