import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { athenaPlayerPerks } from "../src/gamedata/athena.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 12.20's Spy Games factions (Core-Backend #518): the athena profile holds the build's two PlayerTech items, whose level 1
// is the lobby's starter tech, and the faction choice is the favorite one.
const v1221 = "12353830";
const v1210 = "11883027";
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const client = (port, player, agent) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, profile: response.body?.profileChanges?.[0]?.profile };
};
const factionItems = (profile) => Object.entries(profile.items).filter(([, item]) => item.templateId.toLowerCase().startsWith("playertech:"));

test("12.21's data has the two Spy Games factions; 12.10's none", () => {
  assert.deepEqual(Object.keys(inBuild(v1221, athenaPlayerPerks)).sort(), ["PlayerTech:ptid_spyteam_01", "PlayerTech:ptid_spyteam_02"]);
  assert.equal(inBuild(v1221, athenaPlayerPerks)["PlayerTech:ptid_spyteam_02"].name, "SHADOW");
  assert.deepEqual(inBuild(v1210, athenaPlayerPerks), {});
});

test("12.21's athena gets both faction items at level 1, unseen, no faction; choosing one and marking them seen sticks", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Factions1221");
    const athena = client(backend.port, player, agentOf("12.21", v1221));
    let profile = (await athena("QueryProfile")).profile;
    const items = factionItems(profile);
    assert.deepEqual(items.map(([, item]) => item.templateId).sort(), ["PlayerTech:ptid_spyteam_01", "PlayerTech:ptid_spyteam_02"]);
    for (const [, item] of items) {
      assert.equal(item.attributes.level, 1, "level 1: the starter tech");
      assert.equal(item.attributes.favorite, 0);
      assert.equal(item.attributes.item_seen, 0);
    }

    // The faction screen sets the chosen one's favorite (and clears the other's); the HQ computer marks them seen.
    const shadow = items.find(([, item]) => item.templateId.endsWith("_02"))[0];
    const ghost = items.find(([, item]) => item.templateId.endsWith("_01"))[0];
    assert.equal((await athena("SetItemFavoriteStatus", { targetItemId: shadow, bFavorite: true })).status, 200);
    assert.equal((await athena("SetItemFavoriteStatus", { targetItemId: ghost, bFavorite: false })).status, 200);
    assert.equal((await athena("MarkItemSeen", { itemIds: [shadow, ghost] })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.items[shadow].attributes.favorite, 1);
    assert.equal(profile.items[ghost].attributes.favorite, 0);
    assert.equal(profile.items[shadow].attributes.item_seen, 1);
    assert.equal(factionItems(profile).length, 2, "not given twice");

    // 12.10's data has no factions: its athena gets none, and the same account's are kept from its client.
    const older = await userLogin(backend.port, "Factions1210");
    const old = client(backend.port, older, agentOf("12.10", v1210));
    assert.equal(factionItems((await old("QueryProfile")).profile).length, 0);
    const same = client(backend.port, player, agentOf("12.10", v1210));
    assert.equal(factionItems((await same("QueryProfile")).profile).length, 0);
    assert.equal(factionItems((await athena("QueryProfile")).profile).length, 2, "the profile keeps them");
  } finally {
    backend.close();
  }
});
