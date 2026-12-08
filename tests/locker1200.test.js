import { test } from "node:test";
import assert from "node:assert/strict";
import { startBackend, send, userLogin } from "./helpers.js";

// CoreV2 #1002: 12.00's (CL-11556442) locker. Its client has no EquipBattleRoyaleCustomization: it reads the athena stats
// loadouts and active_loadout_index for its CosmeticLocker item (UFortCosmeticLockerItem: locker_slots_data, the banner,
// the name) and equips with SetCosmeticLockerSlot(s). Without one the lobby pedestal stayed empty.
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const v1200 = agentOf("12.00", "11556442");
const v1150 = agentOf("11.50", "11265652");

const client = (port, player, agent) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, body: response.body, profile: response.body?.profileChanges?.[0]?.profile };
};
const query = async (run) => (await run("QueryProfile")).profile;
const lockerOf = (profile) => {
  const id = profile.stats.attributes.loadouts?.[profile.stats.attributes.active_loadout_index];
  return id && { id, ...profile.items[id] };
};
const ownedOf = (profile, type) => Object.keys(profile.items).filter((id) => id.toLowerCase().startsWith(`${type.toLowerCase()}:`));

test("12.00's locker: the account's CosmeticLocker item is its active loadout and follows SetCosmeticLockerSlot(s), the banner and the name", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Locker1200");
    const run = client(backend.port, player, v1200);
    let profile = await query(run);
    let locker = lockerOf(profile);
    assert.ok(locker, "loadouts names a locker");
    assert.equal(locker.templateId, "CosmeticLocker:cosmeticlocker_athena");
    assert.equal(profile.stats.attributes.active_loadout_index, 0);
    const { slots } = locker.attributes.locker_slots_data;
    assert.deepEqual(Object.keys(slots).sort(), ["Backpack", "Character", "Dance", "Glider", "ItemWrap", "LoadingScreen", "MusicPack", "Pickaxe", "SkyDiveContrail"]);
    assert.equal(slots.Dance.items.length, 6);
    assert.equal(slots.ItemWrap.items.length, 7);
    assert.deepEqual(slots.Glider.items, [profile.stats.attributes.favorite_glider]);

    // A pickaxe and an emote the account holds, in their slots (the emote in the third).
    const [pickaxe] = ownedOf(profile, "AthenaPickaxe");
    const [dance] = ownedOf(profile, "AthenaDance");
    assert.ok(pickaxe && dance, "starter cosmetics");
    assert.equal((await run("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Pickaxe", itemToSlot: pickaxe, slotIndex: 0, variantUpdates: [] })).status, 200);
    assert.equal((await run("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Dance", itemToSlot: dance, slotIndex: 2, variantUpdates: [] })).status, 200);
    profile = await query(run);
    locker = lockerOf(profile);
    assert.deepEqual(locker.attributes.locker_slots_data.slots.Pickaxe.items, [pickaxe]);
    assert.equal(locker.attributes.locker_slots_data.slots.Dance.items[2], dance);
    assert.equal(profile.stats.attributes.favorite_pickaxe, pickaxe, "the favorite_* stats the gameserver reads follow");
    assert.equal(profile.stats.attributes.favorite_dance[2], dance);

    // Several at once; one bad slot refuses them all.
    const bad = await run("SetCosmeticLockerSlots", { lockerItem: locker.id, loadoutData: [{ slotName: "Dance", itemToSlot: "", indexWithinSlot: 2 }, { slotName: "Nope", itemToSlot: "" }] });
    assert.equal(bad.status, 400);
    assert.equal((await run("SetCosmeticLockerSlots", { lockerItem: locker.id, loadoutData: [{ slotName: "Dance", itemToSlot: "", indexWithinSlot: 2 }] })).status, 200);
    profile = await query(run);
    assert.equal(lockerOf(profile).attributes.locker_slots_data.slots.Dance.items[2], "");

    // An item the account lacks, the wrong type, or another locker is refused.
    assert.equal((await run("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Character", itemToSlot: "AthenaCharacter:cid_nope", slotIndex: 0 })).body.errorCode, "errors.com.epicgames.fortnite.item_not_found");
    assert.equal((await run("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Character", itemToSlot: pickaxe, slotIndex: 0 })).status, 400);
    assert.equal((await run("SetCosmeticLockerSlot", { lockerItem: "nope", category: "Pickaxe", itemToSlot: pickaxe, slotIndex: 0 })).body.errorCode, "errors.com.epicgames.fortnite.item_not_found");

    // The banner (both profiles keep it) and the name.
    const icon = profile.stats.attributes.banner_icon;
    const color = profile.stats.attributes.banner_color;
    assert.equal((await run("SetCosmeticLockerBanner", { lockerItem: locker.id, bannerIconTemplateName: icon, bannerColorTemplateName: color })).status, 200);
    assert.equal((await run("SetCosmeticLockerBanner", { lockerItem: locker.id, bannerIconTemplateName: "NotABanner", bannerColorTemplateName: color })).body.errorCode, "errors.com.epicgames.fortnite.item_not_found");
    assert.equal((await run("SetCosmeticLockerName", { lockerItem: locker.id, name: "Mine" })).status, 200);
    assert.equal((await run("SetActiveLoadoutIndex", { index: 0 })).status, 200);
    assert.equal((await run("SetActiveLoadoutIndex", { index: 1 })).status, 400);
    profile = await query(run);
    locker = lockerOf(profile);
    assert.equal(locker.attributes.locker_name, "Mine");
    assert.equal(locker.attributes.banner_icon_template, icon);
    assert.equal(locker.attributes.banner_color_template, color);

    // 11.50 (EquipBattleRoyaleCustomization's last build) isn't sent the item; equipping there shows in 12.00's locker.
    const old = client(backend.port, player, v1150);
    const oldProfile = await query(old);
    assert.equal(Object.values(oldProfile.items).some(({ templateId }) => templateId === "CosmeticLocker:cosmeticlocker_athena"), false);
    assert.equal((await old("EquipBattleRoyaleCustomization", { slotName: "Dance", itemToSlot: dance, indexWithinSlot: 4 })).status, 200);
    assert.equal(lockerOf(await query(run)).attributes.locker_slots_data.slots.Dance.items[4], dance);
  } finally {
    backend.close();
  }
});
