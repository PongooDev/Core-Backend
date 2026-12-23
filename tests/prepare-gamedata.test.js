import { test } from "node:test";
import assert from "node:assert/strict";
import { describeItem, knownTemplate, prepareTemplateIndex, templateIndexReady } from "../src/admin/describe.js";
import { prepareGameData } from "../src/gamedata/prepare.js";
import { dataBuilds } from "../src/gamedata/read.js";
import { get, post, startBackend, userLogin } from "./helpers.js";

// Core-Backend #580: a profile request in a fresh backend's first seconds read what was left of every build's data itself,
// and the admin panel's first account view read every build's items, both holding the backend's one thread for half a
// minute on a busy PC. Both wait now, with other requests answered meanwhile.
test("a profile and an account view asked for right after start wait for the game data, and nobody else does", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EarlyBird");
    const order = [];
    const preparing = prepareGameData().then(prepareTemplateIndex).then(() => order.push("prepared"));
    const profile = post(backend.port, `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=profile0&rvn=-1`, player.token, {})
      .then((answer) => (order.push("profile"), answer));
    assert.equal((await get(backend.port, "/core/api/status")).status, 200);
    order.push("status");
    assert.equal((await profile).status, 200);
    assert.ok(!templateIndexReady(), "a profile doesn't wait for the panel's names");
    const account = get(backend.port, `/admin/api/accounts/${player.accountId}`).then((answer) => (order.push("account"), answer));
    assert.equal((await get(backend.port, "/core/api/status")).status, 200);
    order.push("status");
    assert.equal((await account).status, 200);
    await preparing;
    assert.deepEqual(order.filter((name) => name !== "prepared"), ["status", "profile", "status", "account"]);
  } finally {
    backend.close();
  }
});

test("the panel's index names an item from Cert's data first and lists each build that has it once", async () => {
  await prepareTemplateIndex();
  // From 6.30 a skill tree node is an item of the data too, which counted its build twice.
  const { builds } = knownTemplate("HomebaseNode:StartNode_CommandCenter");
  assert.deepEqual(builds, [...dataBuilds].sort((a, b) => Number(a) - Number(b)));
  // Not in Cert's data (issue #76): 1.8's Skull Trooper Jonesy keeps the later build's name.
  assert.notEqual(describeItem("Hero:hid_commando_gunheadshothw_vr_t01").name, "Commando Gunheadshothw");
  assert.equal(knownTemplate("Token:no_such_item"), undefined);
});
