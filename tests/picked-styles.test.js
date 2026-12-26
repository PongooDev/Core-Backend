import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { grantCosmetic } from "../src/profiles/athena.js";
import { pickedStyle } from "../src/profiles/pickedstyles.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #601: the styles a player sets instead of picking from a list (profiles/pickedstyles.js), as the clients send
// them: the locker's variantUpdates with owned [], a channel never touched as "RichColor.".
const red = "RichColor.3F80000000000000000000003F800000";
const blue = "RichColor.00000000000000003F8000003F800000";
const pulse = "AthenaPickaxe:pickaxe_id_463_elastic1h";
const hunter = "AthenaCharacter:cid_855_athena_commando_m_elastic";
const cape = "AthenaBackpack:bid_609_elasticcape";
const corrupted = "AthenaCharacter:cid_852_athena_commando_f_blackwidowcorrupt";
const maya = "AthenaCharacter:cid_695_athena_commando_f_desertopscamo";
const brella = "AthenaGlider:umbrella_buildabrella";
const soccer = "AthenaCharacter:cid_144_athena_commando_m_soccerdudea";

const clientOf = (backend, player, version, cl) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port: backend.port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=-1`,
    headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`,
      "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  assert.equal(response.status, 200, command);
  return response.body.profileChanges?.[0]?.profile;
};
const itemOf = (profile, templateId) => Object.entries(profile.items).find(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
const activeOf = (profile, templateId) => Object.fromEntries((itemOf(profile, templateId)[1].attributes.variants ?? []).map(({ channel, active }) => [channel, active]));
const update = (channel, active) => ({ channel, active, owned: [] });

// A backend whose player holds templateIds, given in the build.
async function holding(name, cl, templateIds) {
  const backend = await startBackend();
  const player = await userLogin(backend.port, name);
  return backend.restart({ beforeStart: () => inBuild(cl, () => {
    const session = openSession(createProfileStore(backend.dataDir), player.accountId);
    for (const templateId of templateIds) grantCosmetic(session, templateId, { force: true });
    session.commit();
  }) });
}

for (const [version, cl] of [["14.30", "14456520"], ["14.40", "14550713"], ["14.50", "14643651"], ["14.60", "14786821"]]) {
  test(`${version}: Phantasmic Pulse, a Boundless hero and the Emoticape keep their colours and sticker`, async () => {
    let backend = await holding("Boundless", cl, [pulse, hunter, cape, corrupted]);
    try {
      let run = clientOf(backend, await userLogin(backend.port, "Boundless"), version, cl);
      let profile = await run("QueryProfile");
      const equip = async (category, templateId, variantUpdates) => run("SetCosmeticLockerSlot", { lockerItem: profile.stats.attributes.loadouts[0], category,
        itemToSlot: itemOf(profile, templateId)[0], slotIndex: 0, variantUpdates, optLockerUseCountOverride: -1 });
      assert.deepEqual(activeOf(profile, pulse), { Mesh: "Mat1" }, "nothing picked, no colour entry: the client shows the asset's own");

      await equip("Pickaxe", pulse, [update("Mesh", "Mat2"), update("RichColor3", red), update("RichColor4", "RichColor.")]);
      await equip("Character", hunter, [update("Hair", "Stage4"), update("RichColor", red), update("RichColor6", blue),
        update("Numeric", "ItemTexture.AthenaDance:Emoji_S14_Elastic_Taco")]);
      await equip("Backpack", cape, [update("RichColor3", blue), update("Numeric", "ItemTexture.None")]);
      await equip("Character", corrupted, [update("Corruption", "FloatSlider.72.5000")]);

      const check = (held, when) => {
        assert.deepEqual(activeOf(held, pulse), { Mesh: "Mat2", RichColor3: red }, when);
        const suit = activeOf(held, hunter);
        assert.deepEqual([suit.Hair, suit.RichColor, suit.RichColor2, suit.RichColor6, suit.Numeric],
          ["Stage4", red, undefined, blue, "ItemTexture.AthenaDance:Emoji_S14_Elastic_Taco"], when);
        const back = activeOf(held, cape);
        assert.deepEqual([back.RichColor3, back.Numeric], [blue, "ItemTexture.None"], when);
        assert.equal(activeOf(held, corrupted).Corruption, "FloatSlider.72.5000", when);
      };
      profile = await run("QueryProfile");
      check(profile, "right after");
      assert.deepEqual(itemOf(profile, pulse)[1].attributes.variants.find(({ channel }) => channel === "RichColor3").owned, ["RichColor"]);
      backend = await backend.restart();
      run = clientOf(backend, await userLogin(backend.port, "Boundless"), version, cl);
      profile = await run("QueryProfile");
      check(profile, "after a new start and login");

      // Equipped again without styles, or with a value that isn't one: kept. Another colour takes its place.
      await equip("Pickaxe", pulse, []);
      await equip("Pickaxe", pulse, [update("RichColor3", "RichColor.nope"), update("RichColor2", blue), update("Mesh", "Mat9")]);
      await equip("Character", hunter, [update("Numeric", "ItemTexture.AthenaDance:eid_nosuchthing")]);
      profile = await run("QueryProfile");
      assert.deepEqual(activeOf(profile, pulse), { Mesh: "Mat2", RichColor3: red });
      assert.equal(activeOf(profile, hunter).Numeric, "ItemTexture.AthenaDance:Emoji_S14_Elastic_Taco");
      await equip("Pickaxe", pulse, [update("Mesh", "Mat3"), update("RichColor3", blue), update("RichColor4", red)]);
      assert.deepEqual(activeOf(await run("QueryProfile"), pulse), { Mesh: "Mat3", RichColor3: blue, RichColor4: red });
    } finally {
      await backend.close();
    }
  });
}

test("5.41 and 14.60: a soccer outfit keeps its jersey number", async () => {
  for (const [version, cl] of [["5.41", "4363240"], ["14.60", "14786821"]]) {
    const backend = await holding("Jersey", cl, [soccer]);
    try {
      const run = clientOf(backend, await userLogin(backend.port, "Jersey"), version, cl);
      let profile = await run("QueryProfile");
      const [itemId] = itemOf(profile, soccer);
      const equip = (variantUpdates) => (version === "5.41"
        ? run("EquipBattleRoyaleCustomization", { slotName: "Character", itemToSlot: itemId, indexWithinSlot: 0, variantUpdates })
        : run("SetCosmeticLockerSlot", { lockerItem: profile.stats.attributes.loadouts[0], category: "Character", itemToSlot: itemId, slotIndex: 0, variantUpdates }));
      await equip([update("Numeric", "Numeric.7")]);
      await equip([update("Numeric", "Numeric.100")]);
      profile = await run("QueryProfile");
      assert.deepEqual(itemOf(profile, soccer)[1].attributes.variants.find(({ channel }) => channel === "Numeric"),
        { channel: "Numeric", active: "Numeric.7", owned: ["Numeric.0.99"] }, version);
    } finally {
      await backend.close();
    }
  }
});

test("14.60: which cosmetics have such a channel; Maya's and the Build-A-Brella's colours stay their reward graphs'", () => inBuild("14786821", () => {
  const cosmetics = athenaCosmetics();
  const taking = (channel, active) => Object.keys(cosmetics).filter((id) => pickedStyle(id, cosmetics[id], update(channel, active)));
  assert.equal(taking("Numeric", "Numeric.10").length, 34);
  assert.equal(taking("Corruption", "FloatSlider.50.0000").length, 6);
  assert.equal(taking("RichColor", red).length, 10);
  assert.equal(taking("RichColor3", red).length, 12);
  assert.equal(taking("Numeric", "ItemTexture.None").length, 12);
  for (const id of [maya, brella]) for (const channel of ["RichColor", "RichColor2"]) assert.equal(pickedStyle(id, cosmetics[id], update(channel, red)), undefined);
  // A later build's data names its own.
  assert.deepEqual(pickedStyle("AthenaCharacter:cid_later", { pickedVariants: { RichColor2: "RichColor" } }, update("RichColor2", red)),
    { channel: "RichColor2", active: red, owned: ["RichColor"] });
}));
