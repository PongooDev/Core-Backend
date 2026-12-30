import { test } from "node:test";
import assert from "node:assert/strict";
import { post, send, startBackend, userLogin } from "./helpers.js";

const cert = "Fortnite/++Fortnite+Release-Cert-CL-3532353 Windows/10";
const build41 = "Fortnite/++Fortnite+Release-4.1-CL-4053532 PS4/5.05";
const packId = "CardPack:cardpack_founders_banners_t01";
const banners = [1, 2, 3, 4].map((n) => `HomebaseBannerIcon:FounderTier1Banner${n}`);

async function player(backend) {
  const login = await userLogin(backend.port, "CoreTest");
  const run = (agent, name, profileId, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${login.accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, Authorization: `bearer ${login.token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
  const items = async (agent, profileId) => Object.entries((await run(agent, "QueryProfile", profileId)).body.profileChanges[0].profile.items);
  const give = (templateId, quantity = 1) => post(backend.port, `/admin/api/accounts/${login.accountId}/grant`, undefined, { templateId, quantity });
  const skipTutorial = () => post(backend.port, `/admin/api/accounts/${login.accountId}/skip-tutorial`, undefined, {});
  return { run, items, give, skipTutorial };
}
const held = (items, pattern) => items.filter(([, item]) => pattern.test(item.templateId)).map(([, item]) => item.templateId).sort();

// 4.1's llama store finds an opened pack's items in campaign only, and banners are common_core's: "unable to view items",
// card_pack_load_failure (src/profiles/bannerpacks.js).
test("on 4.1 the founder's quest gives its banners, not a pack the llama store can't show", async () => {
  const backend = await startBackend();
  try {
    const user = await player(backend);
    await user.items(build41, "campaign");
    await user.skipTutorial();
    const [questId, quest] = (await user.items(build41, "campaign")).find(([, item]) => item.templateId.toLowerCase() === "quest:foundersquest_getrewards_0_1");
    assert.equal(quest.attributes.quest_state, "Completed");
    const claimed = await user.run(build41, "ClaimQuestReward", "campaign", { questId, selectedRewardIndex: 0 });
    assert.equal(claimed.status, 200);
    const loot = claimed.body.notifications.find(({ type }) => type === "questClaim").loot.items;
    const shown = loot.filter(({ itemType }) => itemType.startsWith("HomebaseBannerIcon:"));
    assert.deepEqual(shown.map(({ itemType, itemProfile }) => [itemType, itemProfile]), banners.map((id) => [id, "common_core"]));
    assert.ok(!loot.some(({ itemType }) => /^cardpack:/i.test(itemType)));
    assert.deepEqual(held(await user.items(build41, "campaign"), /founders_banners/i), []);
    const core = new Map(await user.items(build41, "common_core"));
    for (const { itemGuid, itemType } of shown) assert.equal(core.get(itemGuid).templateId, itemType);
  } finally {
    backend.close();
  }
});

test("a banner pack from before 3.5 stays a pack there and turns into its banners on 4.1", async () => {
  const backend = await startBackend();
  try {
    const user = await player(backend);
    await user.items(cert, "profile0");
    await user.give(packId, 2);
    assert.deepEqual(held(await user.items(cert, "profile0"), /founders_banners/i), [packId, packId]);

    assert.deepEqual(held(await user.items(build41, "campaign"), /founders_banners/i), []);
    assert.deepEqual(held(await user.items(build41, "common_core"), /^HomebaseBannerIcon:FounderTier1/), banners);
    // Again: nothing is given twice.
    assert.deepEqual(held(await user.items(build41, "common_core"), /^HomebaseBannerIcon:FounderTier1/), banners);
  } finally {
    backend.close();
  }
});
