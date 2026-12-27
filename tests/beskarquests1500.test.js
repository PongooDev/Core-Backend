import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { atMoment, dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// 15.00's (CL-14835335) Beskar Quests, one a Battle Pass outfit's tier, each with a piece of the Mandalorian's armour.
const agent = "Fortnite/++Fortnite+Release-15.00-CL-14835335 Windows/10.0.19041.1.256.64bit";
const call = (port, method, path, token, body) => {
  const text = body === undefined ? undefined : JSON.stringify(body);
  return send({ host: "127.0.0.1", port, method, path, headers: { "User-Agent": agent, ...(token ? { Authorization: `bearer ${token}` } : {}),
    ...(text === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }) } }, text);
};

test("the Beskar Quests count the bars a match reports and a Legendary Quest done, and give the armour", () => atMoment("2020-12-02T23:00:00Z", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const player = await userLogin(port, "Beskar1500");
    const server = await dedicatedServerToken(port);
    const mcp = (token, side, command, profileId, body = {}) =>
      call(port, "POST", `/fortnite/api/game/v2/profile/${player.accountId}/${side}/${command}?profileId=${profileId}&rvn=-1`, token, body);
    const athena = async () => (await mcp(player.token, "client", "QueryProfile", "athena")).body.profileChanges[0].profile;
    const quest = (profile, id) => Object.values(profile.items).find(({ templateId }) => templateId.toLowerCase() === `quest:${id}`)?.attributes;
    const advance = async (statName, count) => assert.equal((await mcp(server, "dedicated_server", "UpdateQuests", "athena", { advance: [{ statName, count }] })).status, 200);

    await mcp(player.token, "client", "ClientQuestLogin", "athena");
    // The Legendary Quests come on the season's second day.
    mock.timers.setTime(Date.parse("2020-12-03T01:00:00Z"));
    await call(port, "POST", `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity: 1000 });
    await mcp(player.token, "client", "PurchaseCatalogEntry", "common_core",
      { offerId: "73EBC6CE41D5BDB460059EB324D07A00", purchaseQuantity: 1, currency: "MtxCurrency", currencySubType: "", expectedTotalPrice: 950, gameContext: "" });
    assert.equal(quest(await athena(), "quest_s15_cosmos_q03b"), undefined);
    await call(port, "POST", `/admin/api/accounts/${player.accountId}/battle-royale-level`, undefined, { level: 100 });
    await mcp(player.token, "client", "ClientQuestLogin", "athena");

    await advance("Quest_S15_Cosmos_Q03b_obj0", 38);
    assert.equal(quest(await athena(), "quest_s15_cosmos_q03b").completion_quest_s15_cosmos_q03b_obj0, 38);
    await advance("Quest_S15_Cosmos_Q03b_obj0", 470);
    const { variants } = Object.values((await athena()).items).find(({ templateId }) => templateId.toLowerCase() === "athenacharacter:cid_960_athena_commando_m_cosmos").attributes;
    assert.equal(quest(await athena(), "quest_s15_cosmos_q03b").quest_state, "Claimed");
    assert.ok(variants.length, "the thigh's style");

    assert.equal(quest(await athena(), "quest_s15_cosmos_q07b").completion_quest_s15_cosmos_q07b_obj0, 0);
    await advance("quest_s15_w1_sr_q01", 5);
    const after = await athena();
    assert.equal(quest(after, "quest_s15_w1_sr_q02a").quest_state, "Claimed");
    assert.equal(quest(after, "quest_s15_cosmos_q07b").quest_state, "Claimed");
    assert.equal(quest(after, "quest_s15_cosmos_q09_cumulative").completion_quest_s15_cosmos_q09_cumulative_obj0, 2);
  } finally {
    backend.close();
  }
}));
