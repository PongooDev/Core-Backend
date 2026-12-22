import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getItem } from "../src/gamedata/items.js";
import { activeAlterations, allPerks, alterationSlots, perkChoices, perkSection, setPerk, convertLegacy, convertedAlterations, hasAlterationData, hasLegacyAlterations,
  respecOptions, rollAlterations, upgradeRecipe } from "../src/profiles/alterations.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// 4.2's Perk Recombobulator (Core-Backend #270).
const v41 = "4053532";
const v42 = "4072250";
const rifle = "Schematic:sid_assault_auto_vr_ore_t01";
const at42 = (fn) => inBuild(v42, fn);

test("4.2's perk tables give a schematic its crafted weapon's loadout; 4.1 has none", () => {
  assert.equal(inBuild(v41, () => hasAlterationData()), false);
  assert.equal(inBuild(v41, () => alterationSlots(rifle)), undefined);
  const slots = at42(() => alterationSlots(rifle));
  assert.deepEqual(slots.map((slot) => [slot.slotDefinition, slot.unlockLevel, slot.unlockRarity, slot.respeccable]), [
    ["Slot.Att.Ranged.Damage.A", 5, "Handmade", true], ["Slot.Att.Ranged.Handling", 10, "Ordinary", true],
    ["Slot.Att.Elemental", 15, "Sturdy", true], ["Slot.Att.Ranged.Damage.B", 15, "Sturdy", true],
    ["Slot.Att.Conditional.A", 20, "Quality", true], ["Slot.Gameplay.Generic", 25, "Fine", false]]);
  // The elemental slot's respec costs 1,500 RE-PERK!; an element perk adds its own resource.
  assert.deepEqual(slots[2].respecCosts, [{ quantity: 1500, templateId: "AccountResource:reagent_alteration_generic" }]);
  assert.deepEqual(at42(() => getItem("Alteration:aid_ele_fire_t01")).respecCosts, [{ quantity: 1200, templateId: "AccountResource:reagent_alteration_ele_fire" }]);
  // Every rolled perk is one the slot's group holds.
  const rolled = at42(() => rollAlterations(rifle));
  assert.equal(rolled.length, 6);
  rolled.forEach((alteration, i) => assert.ok(Object.values(slots[i].group).flat().some((entry) => entry.alteration === alteration), alteration));
});

test("respec options, upgrade recipes and the working perks follow 4.2's client", () => {
  const item = { templateId: rifle, attributes: { level: 16, alterations: ["Alteration:aid_att_damage_t01", "Alteration:aid_att_magazinesize_t02",
    "Alteration:aid_ele_fire_t02", "Alteration:aid_att_critdamage_t03", "Alteration:aid_conditional_slowed_dmgbonus_t03", "Alteration:aid_g_weapon_stun_v2"] } };
  at42(() => {
    // Slot 0: the group's other Common perks at the slot's 1,000 RE-PERK!.
    const options = respecOptions(item, 0);
    assert.deepEqual(options.map((option) => option.alteration), ["Alteration:aid_att_critchance_t01", "Alteration:aid_att_critdamage_t01", "Alteration:aid_att_firerate_ranged_t01"]);
    assert.deepEqual(options[0].costs, [{ quantity: 1000, templateId: "AccountResource:reagent_alteration_generic" }]);
    // Slot 2, the element: Uncommon water costs 1,500 RE-PERK! and its FROST-UP!.
    const water = respecOptions(item, 2).find((option) => option.alteration === "Alteration:aid_ele_water_t02");
    assert.deepEqual(water.costs.map((cost) => cost.templateId), ["AccountResource:reagent_alteration_generic", "AccountResource:reagent_alteration_ele_water"]);
    // The gameplay slot isn't respeccable.
    assert.deepEqual(respecOptions(item, 5), []);
    assert.deepEqual(upgradeRecipe(item, 1).costs, [{ quantity: 65, templateId: "AccountResource:reagent_alteration_generic" },
      { quantity: 150, templateId: "AccountResource:reagent_alteration_upgrade_r" }]);
    assert.equal(upgradeRecipe(item, 1).results[0].templateId, "Alteration:aid_att_magazinesize_t03");
    // A level 16 Epic rifle: slots up to 15 work (the Epic schematic meets the Rare ones).
    assert.deepEqual(activeAlterations(item), item.attributes.alterations.slice(0, 4));
  });
});

test("a legacy schematic converts through the migration mapping", () => {
  const legacy = { templateId: rifle, attributes: { alterations: ["Alteration:AID_Att_Ranged_Damage_Alt1", "Alteration:AID_Att_Ranged_CritChance"] } };
  at42(() => {
    assert.equal(hasLegacyAlterations(legacy), true);
    assert.equal(hasLegacyAlterations({ templateId: rifle, attributes: { alterations: rollAlterations(rifle) } }), false);
    const converted = convertedAlterations(legacy);
    assert.equal(converted.length, 6);
    assert.equal(converted[0], "Alteration:aid_att_damage_t02");
    assert.ok(converted.includes("Alteration:aid_att_critchance_t01"));
    assert.ok(converted.every(Boolean));
    const items = { s: structuredClone(legacy) };
    const tracker = { profile: { items }, setItemAttribute: (itemId, name, value) => { items[itemId].attributes[name] = value; } };
    convertLegacy(tracker, "s");
    assert.deepEqual(items.s.attributes.legacy_alterations, legacy.attributes.alterations);
    assert.equal(hasLegacyAlterations(items.s), false);
    assert.throws(() => convertLegacy(tracker, "s"), /no legacy perks/);
  });
  assert.equal(inBuild(v41, () => hasLegacyAlterations(legacy)), false);
});

test("4.2: schematics get perks, and RespecAlteration and UpgradeAlteration change them (#270)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PerkPlayer");
    const give = (templateId, quantity = 1) => post(backend.port, `/admin/api/accounts/${player.accountId}/grant`, undefined, { templateId, quantity });
    const run = async (name, body, changelist = v42, label = "4.2") => {
      const text = JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${name}?profileId=campaign&rvn=-1`, headers: {
          "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${label}-CL-${changelist}`, Authorization: `bearer ${player.token}`,
          "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
    };
    const amount = (items, templateId) => Object.values(items).filter((item) => item.templateId === templateId).reduce((sum, item) => sum + item.quantity, 0);
    // A schematic granted outside 4.2 has no perks; 4.2's profile query gives it a perk per slot.
    await give(rifle);
    const before = (await run("QueryProfile", {}, v41, "4.1")).body.profileChanges[0].profile.items;
    const itemId = Object.keys(before).find((id) => before[id].templateId === rifle);
    assert.equal(before[itemId].attributes.alterations, undefined);
    let items = (await run("QueryProfile", {})).body.profileChanges[0].profile.items;
    assert.equal(items[itemId].attributes.alterations.length, 6);
    assert.deepEqual(items[itemId].attributes.legacy_alterations, []);
    // 4.1 refuses the commands.
    assert.equal((await run("UpgradeAlteration", { targetItemId: itemId, alterationSlot: 0 }, v41, "4.1")).status, 400);

    // Slot 0 unlocks at level 5.
    const option = inBuild(v42, () => respecOptions(items[itemId], 0))[0];
    await give("AccountResource:reagent_alteration_generic", 1200);
    let refused = await run("RespecAlteration", { targetItemId: itemId, alterationSlot: 0, alterationId: option.alteration });
    assert.equal(refused.status, 400);
    assert.match(refused.body.errorMessage, /locked/);
    await give("AccountResource:schematicxp", 100000);
    for (let i = 0; i < 4; i++) assert.equal((await run("UpgradeItem", { targetItemId: itemId })).status, 200);
    // Not a choice of the slot: refused.
    refused = await run("RespecAlteration", { targetItemId: itemId, alterationSlot: 0, alterationId: "Alteration:aid_g_weapon_stun_v2" });
    assert.equal(refused.status, 400);
    let response = await run("RespecAlteration", { targetItemId: itemId, alterationSlot: 0, alterationId: option.alteration });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    items = response.body.profileChanges[0].profile.items;
    assert.equal(items[itemId].attributes.alterations[0], option.alteration);
    assert.equal(amount(items, "AccountResource:reagent_alteration_generic"), 200);

    // Upgrading it needs its recipe's RE-PERK! and PERK-UP!.
    const recipe = inBuild(v42, () => upgradeRecipe(items[itemId], 0));
    refused = await run("UpgradeAlteration", { targetItemId: itemId, alterationSlot: 0 });
    assert.equal(refused.status, 400);
    for (const cost of recipe.costs) await give(cost.templateId, cost.quantity);
    response = await run("UpgradeAlteration", { targetItemId: itemId, alterationSlot: "0" });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    items = response.body.profileChanges[0].profile.items;
    assert.equal(items[itemId].attributes.alterations[0], recipe.results[0].templateId);
    assert.equal(amount(items, "AccountResource:reagent_alteration_generic"), 200);
    // Slot 9 doesn't exist.
    assert.equal((await run("UpgradeAlteration", { targetItemId: itemId, alterationSlot: 9 })).status, 400);
  } finally {
    backend.close();
  }
});

test("4.2: a Plankerton SSD 2 claimed before 4.2 gives its RE-PERK! with the missed Recombobulator quest", async () => {
  const { settleQuestLine } = await import("../src/profiles/questline.js");
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-reperk-"));
  try {
    const store = createProfileStore(dataDir);
    inBuild(v41, () => {
      const session = openSession(store, "reperk41");
      grant(session, "Quest:outpostquest_t2_l2", 1);
      const itemId = findQuestItem(session.profile("profile0").profile, "outpostquest_t2_l2");
      completeQuest(session, itemId);
      claimQuest(session, itemId);
      session.commit();
    });
    at42(() => {
      const session = openSession(store, "reperk41");
      const { profile } = session.profile("profile0");
      const amount = () => Object.values(profile.items).filter((item) => item.templateId === "AccountResource:reagent_alteration_generic")
        .reduce((sum, item) => sum + item.quantity, 0);
      const before = amount();
      assert.ok(settleQuestLine(session).granted.includes("challenge_replacealteration"));
      assert.equal(profile.items[findQuestItem(profile, "challenge_replacealteration")].attributes.quest_state, "Active");
      assert.equal(amount() - before, 1200);
      // Once: the quest is held from then on.
      assert.deepEqual(settleQuestLine(session), { claimed: [], granted: [], unlocks: [] });
      assert.equal(amount() - before, 1200);
    });
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// Core-Backend #288: the admin panel sets a schematic's perk to any the Perk Recombobulator allows in that slot.
test("the admin panel lists a schematic's perk choices and sets a slot to one of them, refusing any other", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PerkAdmin");
    const admin = (path, body) => (body === undefined ? send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `/admin/api${path}` })
      : post(backend.port, `/admin/api${path}`, undefined, body));
    assert.equal((await admin(`/accounts/${player.accountId}/grant`, { templateId: rifle, quantity: 1 })).status, 200);
    const account = (await admin(`/accounts/${player.accountId}`)).body;
    const { itemId } = account.items.find((item) => item.templateId === rifle);

    const perks = (await admin(`/accounts/${player.accountId}/items/${itemId}/perks`)).body;
    assert.equal(perks.slots.length, at42(() => alterationSlots(rifle)).length);
    const slot = perks.slots.find((candidate) => candidate.respeccable && candidate.choices.length > 1);
    assert.ok(slot.choices.every((choice) => choice.name && choice.rarity));
    const rarities = new Set(slot.choices.map((choice) => choice.rarity));
    assert.ok(rarities.size > 1, "every rarity's perks");
    const pick = slot.choices.find((choice) => choice.alteration !== slot.current?.alteration);

    const set = await admin(`/accounts/${player.accountId}/items/perks`, { itemId, slot: slot.index, alteration: pick.alteration });
    assert.equal(set.status, 200);
    const after = (await admin(`/accounts/${player.accountId}/items/${itemId}/perks`)).body;
    assert.equal(after.slots[slot.index].current.alteration, pick.alteration);

    const refused = await admin(`/accounts/${player.accountId}/items/perks`, { itemId, slot: slot.index, alteration: "Alteration:aid_not_a_perk" });
    assert.equal(refused.status, 400);
    assert.equal((await admin(`/accounts/${player.accountId}/items/perks`, { itemId, slot: 99, alteration: pick.alteration })).status, 400);
    const hero = account.items.find((item) => /^hero:/i.test(item.templateId));
    assert.equal((await admin(`/accounts/${player.accountId}/items/${hero.itemId}/perks`)).status, 400);
  } finally {
    backend.close();
  }
});

// Core-Backend #293: the admin panel can put any perk on any slot, in sections, and the loadout's single-perk slots are the game's.
test("perks are sectioned by type, and an admin may set any perk the build has on any slot (#293)", async () => {
  assert.equal(perkSection("Alteration:aid_att_damage_t03"), "Damage");
  assert.equal(perkSection("Alteration:aid_att_critchance_t01"), "Crit");
  assert.equal(perkSection("Alteration:aid_att_firerate_ranged_t02"), "Fire rate");
  assert.equal(perkSection("Alteration:aid_att_reloadspeed_ranged_t02"), "Reload");
  assert.equal(perkSection("Alteration:aid_att_magazinesize_t02"), "Ammo");
  assert.equal(perkSection("Alteration:aid_ele_fire_t01"), "Element");
  assert.equal(perkSection("Alteration:aid_g_weapon_stun_v2"), "Gameplay");

  const all = at42(() => allPerks());
  assert.ok(all.length > 100 && all.some((id) => /aid_ele_fire_t01/i.test(id)));
  assert.ok(at42(() => all.every((id) => getItem(id))));

  // The rifle's loadout holds a single perk line in a slot that can't be respecced (the game's own rule, 4.2's data).
  const item = { templateId: rifle, attributes: { level: 1, alterations: at42(() => rollAlterations(rifle)), legacy_alterations: [] } };
  const slots = at42(() => perkChoices(item));
  const fixed = slots.find((slot) => !slot.respeccable);
  assert.ok(fixed);
  const fire = all.find((id) => /aid_ele_fire_t01/i.test(id));
  assert.ok(!fixed.choices.some((id) => id.toLowerCase() === fire.toLowerCase()));

  const tracker = { profile: { items: { r: item } }, setItemAttribute(id, name, value) { this.profile.items[id].attributes[name] = value; } };
  at42(() => {
    assert.match(setPerk(tracker, "r", fixed.index, fire), /allows/);
    assert.equal(setPerk(tracker, "r", fixed.index, fire, { any: true }), undefined);
    assert.equal(item.attributes.alterations[fixed.index].toLowerCase(), fire.toLowerCase());
    assert.match(setPerk(tracker, "r", fixed.index, "Alteration:aid_not_a_perk", { any: true }), /isn't a perk/);
  });
});

test("the admin panel's perk list has every perk with a section, and POST any sets one on any slot (#293)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PerkAnyAdmin");
    const admin = (path, body) => (body === undefined ? send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `/admin/api${path}` })
      : post(backend.port, `/admin/api${path}`, undefined, body));
    assert.equal((await admin(`/accounts/${player.accountId}/grant`, { templateId: rifle, quantity: 1 })).status, 200);
    const { itemId } = (await admin(`/accounts/${player.accountId}`)).body.items.find((item) => item.templateId === rifle);
    const perks = (await admin(`/accounts/${player.accountId}/items/${itemId}/perks`)).body;
    assert.ok(perks.allChoices.length > 100);
    assert.ok(perks.allChoices.every((choice) => choice.section && choice.name));
    assert.ok(perks.slots.every((slot) => slot.choices.every((choice) => choice.section)));
    const fire = perks.allChoices.find((choice) => /aid_ele_fire_t01/i.test(choice.alteration));
    // A slot whose own perks don't have it: from 13.30 on no slot of this rifle is upgrade only.
    const fixed = perks.slots.find((slot) => !slot.choices.some((choice) => choice.alteration === fire.alteration));
    const url = `/accounts/${player.accountId}/items/perks`;
    assert.equal((await admin(url, { itemId, slot: fixed.index, alteration: fire.alteration })).status, 400);
    assert.equal((await admin(url, { itemId, slot: fixed.index, alteration: fire.alteration, any: "yes" })).status, 400);
    assert.equal((await admin(url, { itemId, slot: fixed.index, alteration: "Alteration:aid_not_a_perk", any: true })).status, 400);
    assert.equal((await admin(url, { itemId, slot: fixed.index, alteration: fire.alteration, any: true })).status, 200);
    const after = (await admin(`/accounts/${player.accountId}/items/${itemId}/perks`)).body;
    assert.equal(after.slots[fixed.index].current.alteration.toLowerCase(), fire.alteration.toLowerCase());
  } finally {
    backend.close();
  }
});
