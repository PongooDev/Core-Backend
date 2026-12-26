import { test } from "node:test";
import assert from "node:assert/strict";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";
import { settleMapDiscovery } from "../src/profiles/mapdiscovery.js";

// Chapter 2's map discovery (profiles/mapdiscovery.js): 11.00's map reveals the objectives of the hidden
// Quest_S11_Discover_NamedLocations/Landmarks, which the quest login grants; the gameserver's UpdateQuests completes them
// (and the week 1 challenges that share their stats); the admin panel's reset fogs them again.
const userAgent1100 = "Fortnite/++Fortnite+Release-11.00-CL-9603448 Windows/10.0.19045.1.256.64bit";
const discoveryQuests = ["quest:quest_s11_discover_namedlocations", "quest:quest_s11_discover_landmarks"];
const challengeQuests = ["quest:quest_s11_w01a_01", "quest:quest_s11_w01a_03"];

test("the panel resets an 11.00 player's map discovery: the Discover objectives back to 0 and the quests Active", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "MapDiscovery");
    const serverToken = await dedicatedServerToken(backend.port);
    const go = (token, route, command, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/${route}/${command}?profileId=athena&rvn=-1`,
      headers: { "User-Agent": userAgent1100, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
    const held = async (ids) => Object.values((await go(player.token, "client", "QueryProfile")).body.profileChanges[0].profile.items)
      .filter(({ templateId }) => ids.includes(templateId.toLowerCase()));
    const discovery = () => held(discoveryQuests);

    assert.equal((await go(player.token, "client", "ClientQuestLogin")).status, 200);
    assert.equal((await discovery()).length, 2, "Season 11 gives both hidden Discover quests");
    assert.equal((await held(challengeQuests)).length, 2, "and both week 1 discovery challenges");
    assert.equal((await go(serverToken, "dedicated_server", "QueryProfile")).status, 200);
    const update = await go(serverToken, "dedicated_server", "UpdateQuests",
      { advance: [{ statName: "visit_location_powerplant", count: 1 }, { statName: "visit_landmark_lighthouse", count: 1 }] });
    assert.equal(update.status, 200);
    const found = await discovery();
    assert.equal(found.find(({ templateId }) => /namedlocations$/i.test(templateId)).attributes.completion_visit_location_powerplant, 1);
    assert.equal(found.find(({ templateId }) => /landmarks$/i.test(templateId)).attributes.completion_visit_landmark_lighthouse, 1);

    const details = await get(backend.port, `/admin/api/accounts/${player.accountId}`);
    assert.deepEqual(details.body.battleRoyale.mapDiscovery, { season: 11, discovered: 2 });

    const reset = await post(backend.port, `/admin/api/accounts/${player.accountId}/map-discovery/reset`, undefined, {});
    assert.equal(reset.status, 200);
    assert.deepEqual(reset.body.mapDiscoveryReset, { season: 11, quests: 4, objectives: 2 });
    assert.deepEqual(reset.body.battleRoyale.mapDiscovery, { season: 11, discovered: 0 });
    for (const quest of await held([...discoveryQuests, ...challengeQuests])) {
      assert.equal(quest.attributes.quest_state, "Active", quest.templateId);
      assert.equal(Object.entries(quest.attributes).some(([key, value]) => key.startsWith("completion_") && value > 0), false, quest.templateId);
    }

    // A season without map discovery is refused.
    assert.equal((await post(backend.port, `/admin/api/accounts/${player.accountId}/map-discovery/reset`, undefined, { season: 10 })).status, 400);
  } finally {
    backend.close();
  }
});

// The requests of a 14.40 start (FortniteGame.log, #599), each with the rvn the client sends: the last profileCommandRevision
// from 12.40, the last profileRevision before.
test("13.00 to 14.50: every client quest login changes a quest, which the map's discovery waits for", async () => {
  const backend = await startBackend();
  try {
    const logins = async (name, build, revision = "profileCommandRevision") => {
      const player = await userLogin(backend.port, name);
      const go = async (command, rvn) => (await send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=${rvn}`,
        headers: { "User-Agent": `Fortnite/++Fortnite+Release-${build} Windows/10.0.19045.1.256.64bit`, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" } }, "{}")).body;
      await go("ClientQuestLogin", -1);
      const before = await go("QueryProfile", -1);
      const login = await go("ClientQuestLogin", before[revision]);
      const hardcore = await go("SetHardcoreModifier", login[revision]);
      const after = await go("QueryProfile", -1);
      return { before, login, hardcore, after };
    };
    for (const [name, build] of [["Fog1300", "13.00-CL-13649278"], ["Fog1440", "14.40-CL-14550713"], ["Fog1450", "14.50-CL-14643651"], ["Fog1460", "14.60-CL-14786821"]]) {
      const { before, login, hardcore, after } = await logins(name, build);
      assert.equal(before.profileCommandRevision, before.profileRevision - 1, build);
      const { items } = before.profileChanges[0].profile;
      assert.equal(login.profileChanges.length, 1, build);
      const [change] = login.profileChanges;
      assert.equal(change.changeType, "itemAttrChanged", build);
      assert.match(items[change.itemId].templateId, /^Quest:quest_s11_discover_/i, build);
      assert.equal(change.attributeValue, items[change.itemId].attributes[change.attributeName], build);
      assert.equal(login.profileRevision, before.profileRevision + 1, `${build}: the client skips a response at its own revision`);
      assert.equal(login.profileChangesBaseRevision, before.profileRevision, build);
      assert.ok(hardcore.profileChanges.every(({ changeType }) => changeType !== "fullProfileUpdate"), build);
      assert.deepEqual(after.profileChanges[0].profile.items, items, `${build}: nothing in the profile differs`);
    }
    // Other builds' logins are as before.
    assert.deepEqual((await logins("Fog1100", "11.00-CL-9603448", "profileRevision")).login.profileChanges, []);
  } finally {
    backend.close();
  }
});

test("an 11.00 profile without the hidden Discover quests gets them with the places its week 1 challenges hold", () => {
  const objective = (name, stat) => ({ name, stat, count: 1 });
  const quests = {
    quest_s11_w01a_01: { objectives: [objective("s11_w01a_01_visit_location_saltysprings", "visit_apollo_location_saltysprings"), objective("s11_w01a_01_visit_location_powerplant", "visit_apollo_location_powerplant")] },
    quest_s11_w01a_03: { objectives: [objective("s11_w01a_03_visit_landmark_powerdam", "visit_landmark_powerdam")] },
    quest_s11_discover_namedlocations: { objectives: [objective("visit_location_saltysprings", "visit_apollo_location_saltysprings"), objective("visit_location_powerplant", "visit_apollo_location_powerplant")] },
    quest_s11_discover_landmarks: { objectives: [objective("visit_landmark_powerdam", "visit_landmark_powerdam"), objective("visit_landmark_chair", "visit_landmark_chair")] }
  };
  const profile = { stats: { attributes: { season_num: 11 } }, items: {
    a: { templateId: "Quest:quest_s11_w01a_01", attributes: { quest_state: "Active", "completion_s11_w01a_01_visit_location_saltysprings": 1, "completion_s11_w01a_01_visit_location_powerplant": 0 } },
    b: { templateId: "Quest:quest_s11_w01a_03", attributes: { quest_state: "Active", "completion_s11_w01a_03_visit_landmark_powerdam": 1 } }
  } };
  const tracker = { profile, setItemAttribute: (itemId, key, value) => { profile.items[itemId].attributes[key] = value; } };
  const session = { profile: () => tracker };
  let next = 0;
  const grant = (grantTracker, questId) => {
    const itemId = `granted${next++}`;
    const attributes = { quest_state: "Active" };
    for (const { name } of quests[questId].objectives) attributes[`completion_${name}`] = 0;
    grantTracker.profile.items[itemId] = { templateId: `Quest:${questId}`, attributes };
    return itemId;
  };
  const questOf = (questId) => quests[questId];

  assert.deepEqual(settleMapDiscovery(session, grant, questOf),
    [{ questId: "quest_s11_discover_namedlocations", carried: 1 }, { questId: "quest_s11_discover_landmarks", carried: 1 }]);
  assert.deepEqual(profile.items.granted0.attributes, { quest_state: "Active", completion_visit_location_saltysprings: 1, completion_visit_location_powerplant: 0 });
  assert.deepEqual(profile.items.granted1.attributes, { quest_state: "Active", completion_visit_landmark_powerdam: 1, completion_visit_landmark_chair: 0 });
  // Held already: granted once.
  assert.deepEqual(settleMapDiscovery(session, grant, questOf), []);
  // A season without map discovery gets nothing.
  profile.stats.attributes.season_num = 10;
  delete profile.items.granted0;
  assert.deepEqual(settleMapDiscovery(session, grant, questOf), []);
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
