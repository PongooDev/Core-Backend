import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getItem } from "../src/gamedata/items.js";
import { trackChanges } from "../src/profiles/changes.js";
import { grantItem } from "../src/profiles/items.js";
import { openSession } from "../src/profiles/session.js";
import { post, startBackend, userLogin } from "./helpers.js";

const theater = (accountId) => `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=theater0&rvn=-1`;

function memorySession() {
  const trackers = {};
  return {
    trackers,
    profile(profileId) {
      // profile0 owns the start node, which gives the backpack its first 50 slots (profiles/vault.js).
      const items = profileId === "profile0" ? { start: { templateId: "HomebaseNode:startnode_commandcenter", attributes: {}, quantity: 1 } } : {};
      trackers[profileId] ??= trackChanges({ profileId, stats: { attributes: {} }, items });
      return trackers[profileId];
    }
  };
}

test("world item templates carry their static max durability at level 0", () => {
  const maxDurability = (templateId) => getItem(templateId).maxDurability;
  assert.equal(maxDurability("Weapon:wid_pistol_semiauto_c_ore_t00"), 125, "Default_Ranged, Handmade");
  assert.equal(maxDurability("Weapon:wid_shotgun_standard_uc_ore_t01"), 125, "Default_Ranged, Ordinary");
  assert.equal(maxDurability("Weapon:wid_assault_auto_r_ore_t01"), 190, "Default_Ranged, Sturdy");
  assert.equal(maxDurability("Weapon:wid_launcher_rocket_r_ore_t01"), 9, "Ranged_NoAmmo_Explosive_Medium, Sturdy");
  assert.equal(maxDurability("Trap:tid_floor_spikes_r_t01"), 30, "TrapDurability_Medium, Sturdy");
  assert.equal(maxDurability("Weapon:wid_harvest_pickaxe_c_t01"), undefined, "bItemHasDurability false");
  assert.equal(maxDurability("Weapon:edittool"), undefined, "bItemHasDurability false");
  assert.equal(getItem("Ammo:ammodatabulletslight").maxDurability, undefined);
});

test("granted world items start at their template's max durability", () => {
  const session = memorySession();
  const granted = (templateId) => {
    const [{ profileId, itemId }] = grantItem(session, templateId, 1);
    return session.trackers[profileId].profile.items[itemId];
  };
  assert.deepEqual(granted("Weapon:wid_sniper_auto_uc_ore_t01").attributes, { durability: 125 });
  assert.deepEqual(granted("Weapon:wid_edged_sword_medium_r_ore_t01").attributes, { durability: 190 });
  assert.deepEqual(granted("Trap:tid_floor_spikes_r_t01").attributes, { durability: 30 });
  assert.deepEqual(granted("Weapon:wid_harvest_pickaxe_c_t01").attributes, {});
  assert.deepEqual(granted("Ammo:ammodatabulletslight").attributes, {});
  assert.deepEqual(Object.keys(session.trackers).sort(), ["profile0", "theater0"], "profile0 is only read, for the backpack's size");
  assert.deepEqual(session.trackers.profile0.changes, []);
});

test("an admin grant puts a weapon in theater0 with its durability", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "DurabilityGrant");
    const reply = await post(backend.port, `/admin/api/accounts/${accountId}/grant`, undefined, { templateId: "Weapon:wid_launcher_rocket_r_ore_t01", quantity: 1 });
    assert.equal(reply.status, 200);
    const { profile } = (await post(backend.port, theater(accountId), token, {})).body.profileChanges[0];
    const launchers = Object.values(profile.items).filter((item) => item.templateId === "Weapon:wid_launcher_rocket_r_ore_t01");
    assert.deepEqual(launchers.map((item) => item.attributes), [{ durability: 9 }]);
  } finally {
    backend.close();
  }
});

test("theater0 items saved without durability get their template's, once", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "DurabilityMigration");
    const file = path.join(backend.dataDir, "accounts", accountId, "profiles", "theater0.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({
      profileId: "theater0", accountId, rvn: 7, wipeNumber: 1, version: "core", commandRevision: 6,
      stats: { attributes: { player_loadout: { bPlayerIsNew: false, pinnedSchematicInstances: [], zonesCompleted: 1 } } },
      items: {
        shotgun: { templateId: "Weapon:wid_shotgun_standard_uc_ore_t01", quantity: 1, attributes: {} },
        sniper: { templateId: "Weapon:wid_sniper_auto_r_ore_t01", quantity: 1, attributes: { level: 1, loadedAmmo: 3 } },
        worn: { templateId: "Weapon:wid_assault_auto_r_ore_t01", quantity: 1, attributes: { durability: 42, level: 1 } },
        trap: { templateId: "Trap:tid_floor_spikes_r_t01", quantity: 2, attributes: {} },
        pickaxe: { templateId: "Weapon:wid_harvest_pickaxe_c_t01", quantity: 1, attributes: {} },
        wood: { templateId: "WorldItem:wooditemdata", quantity: 30, attributes: {} }
      }
    }));
    const query = async () => (await post(backend.port, theater(accountId), token, {})).body;

    const first = await query();
    assert.ok(first.profileRevision > 7);
    const { items } = first.profileChanges[0].profile;
    assert.deepEqual(items.shotgun.attributes, { durability: 125 });
    assert.deepEqual(items.sniper.attributes, { level: 1, loadedAmmo: 3, durability: 190 });
    assert.deepEqual(items.worn.attributes, { durability: 42, level: 1 }, "a worn weapon keeps its durability");
    assert.deepEqual(items.trap.attributes, { durability: 30 });
    assert.deepEqual(items.pickaxe.attributes, {});
    assert.deepEqual(items.wood.attributes, {});
    assert.equal(first.profileChanges[0].profile.coreMigrations, undefined, "Core's bookkeeping isn't sent to the client");
    assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).coreMigrations, ["worldStacks", "trackedDurabilityByBuild"]);

    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    saved.items.shotgun.attributes = {};
    fs.writeFileSync(file, JSON.stringify(saved));
    const second = await query();
    assert.equal(second.profileRevision, saved.rvn);
    assert.deepEqual(second.profileChanges[0].profile.items.shotgun.attributes, {}, "once only");
  } finally {
    backend.close();
  }
});

test("every theater's backpack and the storage give a weapon saved without a tracked durability its template's, once", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "UntrackedDurability");
    const folder = path.join(backend.dataDir, "accounts", accountId, "profiles");
    fs.mkdirSync(folder, { recursive: true });
    for (const profileId of ["theater0", "theater1", "theater2", "outpost0"]) {
      const file = path.join(folder, `${profileId}.json`);
      const rifle = (attributes) => ({ templateId: "Weapon:wid_assault_auto_r_ore_t01", quantity: 1, attributes });
      fs.writeFileSync(file, JSON.stringify({
        profileId, accountId, rvn: 7, wipeNumber: 1, version: "core", commandRevision: 6, coreMigrations: ["worldStacks", "itemDurability"],
        stats: { attributes: {} },
        items: { none: rifle({ level: 5 }), zero: rifle({ level: 5, durability: 0 }), one: rifle({ level: 5, durability: 1 }), worn: rifle({ level: 5, durability: 0.99999988 }), half: rifle({ level: 5, durability: 95.5 }) }
      }));
      const query = async () => {
        const url = `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=${profileId}&rvn=-1`;
        const { items } = (await post(backend.port, url, token, {})).body.profileChanges[0].profile;
        return Object.fromEntries(Object.entries(items).map(([itemId, item]) => [itemId, item.attributes.durability]));
      };
      assert.deepEqual(await query(), { none: 190, zero: 190, one: 190, worn: 0.99999988, half: 95.5 }, profileId);

      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      saved.items.one.attributes.durability = 1;
      fs.writeFileSync(file, JSON.stringify(saved));
      assert.equal((await query()).one, 1, `${profileId}: once only`);
    }
  } finally {
    backend.close();
  }
});

test("a weapon the build doesn't have waits for one that has it", () => {
  const weapon = "Weapon:wid_assault_autodrum_sr_crystal_t04";
  const profile = { profileId: "theater0", rvn: 1, commandRevision: 1, coreMigrations: ["worldStacks", "trackedDurability"], stats: { attributes: {} },
    items: { later: { templateId: weapon, quantity: 1, attributes: { durability: 1 } }, worn: { templateId: weapon, quantity: 1, attributes: { durability: 7.5 } } } };
  const profiles = { exists: () => true, load: () => structuredClone(profile), save: (saved) => Object.assign(profile, structuredClone(saved), { coreDurabilityWaits: saved.coreDurabilityWaits }) };
  const open = (build) => inBuild(build, () => openSession(profiles, "player").profile("theater0").profile.items);
  assert.equal(open("3889387").later.attributes.durability, 1, "2.5 has no such weapon");
  assert.deepEqual(profile.coreDurabilityWaits, ["later"]);
  const { max } = inBuild("9380822", () => ({ max: getItem(weapon).maxDurability }));
  assert.ok(max > 1);
  assert.equal(open("9380822").later.attributes.durability, max);
  assert.equal(profile.items.worn.attributes.durability, 7.5);
  assert.equal(profile.coreDurabilityWaits, undefined);
  profile.items.later.attributes.durability = 1;
  assert.equal(open("9380822").later.attributes.durability, 1, "once only");
});
