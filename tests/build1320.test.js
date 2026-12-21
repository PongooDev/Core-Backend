import { test } from "node:test";
import assert from "node:assert/strict";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 13.20 (CL-13777676, Update v13.20, 30 June 2020), Chapter 2 Season 3.
const v1320 = "13777676";
const v1300 = "13649278";

const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const client = (port, player, agent, profileId) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, body: response.body, profile: response.body?.profileChanges?.[0]?.profile };
};

test("13.20's saved loadouts: a deleted one leaves an empty slot, SetRandomCosmeticLoadoutFlag, the locker's use count; 13.00 reads the same account", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Loadouts1320");
    const athena = client(backend.port, player, agentOf("13.20", v1320), "athena");
    const older = client(backend.port, player, agentOf("13.00", v1300), "athena");
    const stats = async (from = athena) => (await from("QueryProfile")).profile.stats.attributes;
    const [lockerId] = (await stats()).loadouts;
    assert.equal((await stats()).use_random_loadout, false);
    for (const targetIndex of [1, 2, 3]) {
      assert.equal((await athena("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex, optNewNameForTarget: `Saved ${targetIndex}` })).status, 200);
    }
    const [, first, second, third] = (await stats()).loadouts;

    // The preset grid's delete: the others keep their slots, and the slot takes a new loadout.
    assert.equal((await athena("DeleteCosmeticLoadout", { index: 2, fallbackLoadoutIndex: 0, leaveNullSlot: true })).status, 200);
    assert.deepEqual((await stats()).loadouts, [lockerId, first, null, third]);
    assert.notEqual((await athena("CopyCosmeticLoadout", { sourceIndex: 2, targetIndex: 0 })).status, 200, "an empty slot is not worn");
    assert.notEqual((await athena("DeleteCosmeticLoadout", { index: 2, fallbackLoadoutIndex: 0, leaveNullSlot: true })).status, 200);
    assert.equal((await athena("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex: 2, optNewNameForTarget: "Again" })).status, 200);
    let profile = (await athena("QueryProfile")).profile;
    const again = profile.stats.attributes.loadouts[2];
    assert.ok(typeof again === "string" && again !== second);
    assert.equal(profile.items[again].attributes.locker_name, "Again");

    // The random pick is a flag of its own; last_applied_loadout stays an item id.
    assert.equal((await athena("SetRandomCosmeticLoadoutFlag", { random: true })).status, 200);
    assert.equal((await stats()).use_random_loadout, true);
    assert.equal((await stats()).last_applied_loadout, first, "the least used saved loadout is worn");
    assert.notEqual((await athena("SetRandomCosmeticLoadoutFlag", {})).status, 200, "random is required");
    // 13.00 names the same choice "random" in last_applied_loadout, and its list has no empty slot.
    assert.equal((await stats(older)).last_applied_loadout, "random");
    assert.equal((await stats()).use_random_loadout, true, "back on 13.20 the choice is kept");
    assert.equal((await athena("SetRandomCosmeticLoadoutFlag", { random: false })).status, 200);
    assert.equal((await stats()).use_random_loadout, false);
    assert.ok((await stats()).loadouts.includes((await stats()).last_applied_loadout));

    // The edited locker counts as the loadout it was; -1 leaves it.
    const slot = { lockerItem: lockerId, category: "Dance", itemToSlot: "", slotIndex: 1, variantUpdates: [] };
    assert.equal((await athena("SetCosmeticLockerSlot", { ...slot, optLockerUseCountOverride: 4 })).status, 200);
    assert.equal((await athena("QueryProfile")).profile.items[lockerId].attributes.use_count, 4);
    assert.equal((await athena("SetCosmeticLockerSlot", { ...slot, optLockerUseCountOverride: -1 })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.items[lockerId].attributes.use_count, 4);

    // 13.00's delete closes the list up.
    assert.equal((await older("DeleteCosmeticLoadout", { index: 1, fallbackLoadoutIndex: 0 })).status, 200);
    assert.deepEqual((await stats(older)).loadouts, [lockerId, again, third]);
  } finally {
    backend.close();
  }
});
