import { test } from "node:test";
import assert from "node:assert/strict";
import { builtInEmotesOf, isBuiltInEmote } from "../src/gamedata/builtinemotes.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #586: the outfits' built-in emotes with any outfit (gamedata/builtinemotes.js, profiles/athena.js).
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const agent1010 = agentOf("10.10", "7955722");
const agent1460 = agentOf("14.60", "14786821");
const photographer = "AthenaCharacter:cid_690_athena_commando_f_photographer";
const photo = "AthenaDance:eid_photographer";
const brutus = "AthenaCharacter:cid_475_athena_commando_m_multibot";
const punch = "AthenaDance:eid_suckerpunch";

function command(port, { accountId, token }, name, body = {}, agent = agent1460) {
  const text = JSON.stringify(body);
  return send({
    host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=athena&rvn=-1`,
    headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }
  }, text);
}
const athena = async (port, player, agent) => {
  const { body } = await command(port, player, "QueryProfile", {}, agent);
  return [body, ...(body.multiUpdate ?? [])].find((update) => update.profileId === "athena").profileChanges[0].profile;
};
const holds = (profile, templateId) => Object.values(profile.items).some((item) => item.templateId.toLowerCase() === templateId.toLowerCase());
const wear = (port, player, itemToSlot, agent) => command(port, player, "EquipBattleRoyaleCustomization", { slotName: "Dance", itemToSlot, indexWithinSlot: 0 }, agent);

test("an outfit's built-in emotes are its definition's", () => {
  assert.deepEqual(builtInEmotesOf("AthenaCharacter:CID_690_Athena_Commando_F_Photographer"), [photo.toLowerCase()]);
  assert.deepEqual(builtInEmotesOf("AthenaCharacter:constructor"), []);
  assert.deepEqual(builtInEmotesOf(undefined), []);
  assert.ok(isBuiltInEmote(photo) && !isBuiltInEmote("AthenaDance:eid_dancemoves"));
});

test("the switch puts an owned outfit's emote in the locker, and takes back only what it gave", async () => {
  const backend = await startBackend();
  const { port } = backend;
  const flip = async (builtInEmotes) => assert.equal((await post(port, "/admin/api/settings", undefined, { builtInEmotes })).status, 200);
  const grant = (player, templateId) => post(port, `/admin/api/accounts/${player.accountId}/cosmetics/grant`, undefined, { build: "14786821", templateIds: [templateId] });
  try {
    const player = await userLogin(port, "Photographer");
    const other = await userLogin(port, "NoOutfit");
    await athena(port, player);
    assert.equal((await grant(player, photographer)).status, 200);

    // Off, as every backend starts: the emote is the outfit's alone.
    assert.equal((await get(port, "/admin/api/settings")).body.builtInEmotes, false);
    assert.equal(holds(await athena(port, player), photo), false);
    assert.notEqual((await wear(port, player, photo)).status, 200);

    await flip(true);
    assert.equal(holds(await athena(port, player), photo), true);
    assert.equal(JSON.stringify(await athena(port, player)).includes("coreBuiltInEmotes"), false);
    assert.equal(holds(await athena(port, other), photo), false);
    assert.equal((await wear(port, player, photo)).status, 200);
    assert.ok((await athena(port, player)).stats.attributes.favorite_dance.some((id) => id.toLowerCase() === photo.toLowerCase()));
    assert.notEqual((await wear(port, other, photo)).status, 200);
    // A build without the emote isn't sent it, and doesn't lose it.
    assert.equal(holds(await athena(port, player, agent1010), photo), false);
    assert.equal(holds(await athena(port, player), photo), true);

    await flip(false);
    const back = await athena(port, player);
    assert.equal(holds(back, photo), false);
    assert.equal(holds(back, photographer), true);
    assert.equal(back.stats.attributes.favorite_dance.some((id) => id.toLowerCase() === photo.toLowerCase()), false);
  } finally {
    backend.close();
  }
});

test("an emote the player has from a build that kept it in the locker stays theirs", async () => {
  const backend = await startBackend();
  const { port } = backend;
  const flip = (builtInEmotes) => post(port, "/admin/api/settings", undefined, { builtInEmotes });
  try {
    const player = await userLogin(port, "Puncher");
    await athena(port, player, agent1010);
    for (const templateId of [brutus, punch]) {
      const text = JSON.stringify({ build: "7955722", templateIds: [templateId] });
      const given = await send({ host: "127.0.0.1", port, method: "POST", path: `/admin/api/accounts/${player.accountId}/cosmetics/grant`,
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
      assert.equal(given.status, 200, JSON.stringify(given.body));
    }
    assert.equal(holds(await athena(port, player, agent1010), punch), true);
    assert.equal(holds(await athena(port, player), punch), false);
    await flip(true);
    assert.equal(holds(await athena(port, player), punch), true);
    await flip(false);
    assert.equal(holds(await athena(port, player), punch), false);
    assert.equal(holds(await athena(port, player, agent1010), punch), true);
  } finally {
    backend.close();
  }
});
