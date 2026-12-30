import { test } from "node:test";
import assert from "node:assert/strict";
import { battlePassRewardsValue, withChanges } from "../src/battlepass/rewards.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #586: the host's own Battle Pass rewards (battlepass/rewards.js).
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const agent30 = agentOf("3.0", "3901517");
const agent36 = agentOf("3.6", "4019403");
const agent1460 = agentOf("14.60", "14786821");
const mission = "AthenaCharacter:cid_080_athena_commando_m_space";
const knight = "AthenaCharacter:cid_035_athena_commando_m_medieval";

function command(port, { accountId, token }, name, profileId, body = {}, agent = agent30) {
  const text = JSON.stringify(body);
  return send({
    host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }
  }, text);
}
const profileOf = async (port, player, profileId, agent) => [(await command(port, player, "QueryProfile", profileId, {}, agent)).body]
  .flatMap((body) => [body, ...(body.multiUpdate ?? [])]).find((update) => update.profileId === profileId).profileChanges[0].profile;
const held = (profile, templateId) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).length;
const buyBundle = async (port, player, offerId, agent) => {
  await profileOf(port, player, "athena", agent);
  await post(port, `/admin/api/accounts/${player.accountId}/currency`, undefined, { key: "vbucks", quantity: 5000 });
  const bought = await command(port, player, "PurchaseCatalogEntry", "profile0", { offerId, purchaseQuantity: 1, currency: "MtxCurrency", expectedPrice: 2800 }, agent);
  assert.equal(bought.status, 200, JSON.stringify(bought.body));
  return bought.body;
};
const setReward = (port, body) => post(port, "/admin/api/battlepass/rewards", undefined, body);
const bundle3 = "core_br_season3_battlebundle";

test("the changes replace a tier's reward or add one, and the setting keeps only what has their shape", () => {
  const schedule = [{ level: 1, rewards: [{ templateId: "AthenaDance:a", quantity: 1 }, { templateId: "Quest:q", quantity: 1 }] }];
  assert.equal(withChanges(schedule, "free", undefined), schedule);
  assert.equal(withChanges(schedule, "free", { "paid:1": { "+": "AthenaDance:b" } }), schedule);
  const changed = withChanges(schedule, "free", { "free:1": { "athenadance:a": "AthenaDance:b", "quest:q": "AthenaDance:c" }, "free:3": { "+": "AthenaDance:d" } });
  assert.deepEqual(changed.map(({ level, rewards }) => [level, rewards.map(({ templateId }) => templateId)]),
    [[1, ["AthenaDance:b", "Quest:q"]], [3, ["AthenaDance:d"]]]);
  const saved = battlePassRewardsValue({ 3: { "free:1": { "+": "AthenaDance:b", "quest:q": "AthenaDance:c" }, "both:1": { "+": "AthenaDance:b" }, "paid:2": { "+": "Currency:mtx" } }, x: {} });
  assert.deepEqual(saved, { 3: { "free:1": { "+": "AthenaDance:b" } } });
  assert.deepEqual(battlePassRewardsValue({ 3: {} }, saved), {});
  assert.deepEqual(battlePassRewardsValue("no", saved), saved);
});

test("a tier gives the host's reward once, a tier reached before the change keeps Epic's, and the reset takes back what was given", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const before = await userLogin(port, "TierBefore");
    await buyBundle(port, before, bundle3);
    assert.equal(held(await profileOf(port, before, "athena"), mission), 1);

    const plain = (await get(port, "/admin/api/battlepass/overview?season=3")).body;
    assert.equal(plain.changedRewards, 0);
    assert.ok(plain.tiers[0].paid.find(({ templateId }) => templateId === mission).canChange);
    assert.ok(plain.tiers[0].paid.filter(({ templateId }) => /^ChallengeBundleSchedule:/i.test(templateId)).every(({ canChange }) => !canChange));

    // Only what a host may choose.
    const change = { season: 3, track: "paid", tier: 1, reward: mission, templateId: knight };
    for (const [bad, message] of [[{ season: 1 }, /season must be/], [{ track: "all" }, /track must be/], [{ tier: 101 }, /tier must be/], [{ tier: "1" }, /tier must be/],
      [{ reward: "AthenaDance:none" }, /can be changed/], [{ reward: "ChallengeBundleSchedule:season3_challenge_schedule" }, /can be changed/],
      [{ templateId: "AthenaCharacter:nobody" }, /no cosmetic/], [{ templateId: "Currency:mtxpurchased" }, /no cosmetic/],
      [{ templateId: "AthenaPickaxe:defaultpickaxe" }, /no cosmetic/], [{ templateId: undefined }, /no cosmetic/]]) {
      const refused = await setReward(port, { ...change, ...bad });
      assert.equal(refused.status, 400, JSON.stringify(bad));
      assert.match(refused.body.errorMessage, message);
    }
    const done = await setReward(port, change);
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.changedRewards, 1);
    const shown = done.body.tiers[0].paid.find(({ epic }) => epic);
    assert.deepEqual([shown.templateId, shown.epic, shown.epicName], [knight, mission.toLowerCase(), "Mission Specialist"]);
    // One cosmetic, one tier.
    assert.match((await setReward(port, { ...change, track: "free", tier: 5, reward: "+" })).body.errorMessage, /Tier 1 already gives/);
    const { cosmetics } = (await get(port, "/admin/api/battlepass/cosmetics?season=3")).body;
    const extra = cosmetics.find(({ templateId, type }) => type === "Glider" && !done.body.tiers.some(({ free, paid }) => [...free, ...paid].some((r) => r.templateId === templateId))).templateId;
    assert.equal((await setReward(port, { ...change, track: "free", tier: 5, reward: "+", templateId: extra })).body.changedRewards, 2);

    // Reached before: nothing more, nothing less.
    let profile = await profileOf(port, before, "athena");
    assert.deepEqual([held(profile, mission), held(profile, knight), held(profile, extra)], [1, 0, 0]);

    // A new account, whose tiers come after it. The unlock screen lists the host's.
    const after = await userLogin(port, "TierAfter");
    const bought = await buyBundle(port, after, bundle3);
    const loot = bought.notifications[0].lootResult.items.map(({ itemType }) => itemType);
    assert.ok(loot.includes(knight) && loot.includes(extra) && !loot.includes(mission));
    profile = await profileOf(port, after, "athena");
    assert.deepEqual([held(profile, mission), held(profile, knight), held(profile, extra)], [0, 1, 1]);
    // The challenges of the same tier still came.
    assert.ok(Object.values(profile.items).some(({ templateId }) => /^ChallengeBundleSchedule:season3_challenge_schedule$/i.test(templateId)));
    // The game is sent nothing of Core's notes, on another build of the season either.
    assert.equal(JSON.stringify(await profileOf(port, after, "athena", agent36)).includes("coreSeasonRewards"), false);

    // Epic's again: accounts keep theirs, and the reset takes back what each was given.
    assert.equal((await setReward(port, { season: 3, original: true })).body.changedRewards, 0);
    profile = await profileOf(port, after, "athena");
    assert.deepEqual([held(profile, mission), held(profile, knight)], [0, 1]);
    assert.equal((await post(port, `/admin/api/accounts/${after.accountId}/battle-pass/reset`, undefined, { season: 3 })).status, 200);
    profile = await profileOf(port, after, "athena");
    assert.deepEqual([held(profile, mission), held(profile, knight), held(profile, extra)], [0, 0, 0]);
  } finally {
    backend.close();
  }
});

test("another season's changes leave a Season 14 pass alone, and its own reach a level bought after them", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const { tiers } = (await get(port, "/admin/api/battlepass/overview?season=14")).body;
    const contrail = tiers[1].free[0];
    assert.equal((await setReward(port, { season: 3, track: "free", tier: 2, reward: "+", templateId: knight })).status, 200);
    assert.equal((await setReward(port, { season: 14, track: "free", tier: 2, reward: contrail.templateId, templateId: knight })).status, 200);
    const player = await userLogin(port, "Tier14");
    await profileOf(port, player, "athena", agent1460);
    assert.equal((await post(port, `/admin/api/accounts/${player.accountId}/battle-royale-level`, undefined, { level: 3 })).status, 200);
    const profile = await profileOf(port, player, "athena", agent1460);
    assert.deepEqual([held(profile, knight), held(profile, contrail.templateId)], [1, 0]);
  } finally {
    backend.close();
  }
});
