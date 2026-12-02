import { test } from "node:test";
import assert from "node:assert/strict";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Chapter 2's map discovery (profiles/mapdiscovery.js): the gameserver's UpdateQuests completes Quest_S11_W01a_01/03's
// visit objectives, which is what 11.00's map reveals; the admin panel's reset fogs them again.
const userAgent1100 = "Fortnite/++Fortnite+Release-11.00-CL-9603448 Windows/10.0.19045.1.256.64bit";
const discoveryQuests = ["quest:quest_s11_w01a_01", "quest:quest_s11_w01a_03"];

test("the panel resets an 11.00 player's map discovery: the Discover objectives back to 0 and the quests Active", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "MapDiscovery");
    const serverToken = await dedicatedServerToken(backend.port);
    const go = (token, route, command, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/${route}/${command}?profileId=athena&rvn=-1`,
      headers: { "User-Agent": userAgent1100, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
    const discovery = async () => Object.values((await go(player.token, "client", "QueryProfile")).body.profileChanges[0].profile.items)
      .filter(({ templateId }) => discoveryQuests.includes(templateId.toLowerCase()));

    assert.equal((await go(player.token, "client", "ClientQuestLogin")).status, 200);
    assert.equal((await discovery()).length, 2, "Season 11 gives both Discover quests");
    assert.equal((await go(serverToken, "dedicated_server", "QueryProfile")).status, 200);
    const update = await go(serverToken, "dedicated_server", "UpdateQuests",
      { advance: [{ statName: "s11_w01a_01_visit_location_powerplant", count: 1 }, { statName: "s11_w01a_03_visit_landmark_lighthouse", count: 1 }] });
    assert.equal(update.status, 200);
    const found = await discovery();
    assert.equal(found.find(({ templateId }) => /_01$/i.test(templateId)).attributes.completion_s11_w01a_01_visit_location_powerplant, 1);
    assert.equal(found.find(({ templateId }) => /_03$/i.test(templateId)).attributes.completion_s11_w01a_03_visit_landmark_lighthouse, 1);

    const details = await get(backend.port, `/admin/api/accounts/${player.accountId}`);
    assert.deepEqual(details.body.battleRoyale.mapDiscovery, { season: 11, discovered: 2 });

    const reset = await post(backend.port, `/admin/api/accounts/${player.accountId}/map-discovery/reset`, undefined, {});
    assert.equal(reset.status, 200);
    assert.deepEqual(reset.body.mapDiscoveryReset, { season: 11, quests: 2, objectives: 2 });
    assert.deepEqual(reset.body.battleRoyale.mapDiscovery, { season: 11, discovered: 0 });
    for (const quest of await discovery()) {
      assert.equal(quest.attributes.quest_state, "Active", quest.templateId);
      assert.equal(Object.entries(quest.attributes).some(([key, value]) => key.startsWith("completion_") && value > 0), false, quest.templateId);
    }

    // A season without map discovery is refused.
    assert.equal((await post(backend.port, `/admin/api/accounts/${player.accountId}/map-discovery/reset`, undefined, { season: 10 })).status, 400);
  } finally {
    backend.close();
  }
});

test("the panel has the map discovery reset", async () => {
  const backend = await startBackend();
  try {
    const page = String((await get(backend.port, "/admin")).body);
    assert.match(page, /Reset map discovery/);
    assert.match(page, /map-discovery\/reset/);
  } finally {
    backend.close();
  }
});
