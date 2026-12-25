import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { athenaNeedsSetUp, grantCosmetic, setUpAthena } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { applyVariantUpdates, defaultVariants, editItemStyles, itemsMissingVariants } from "../src/profiles/variants.js";

// Core-Backend #259: the styles an owned cosmetic comes with (profiles/variants.js). Those the asset starts unlocked;
// Carbide's and Omega's armour stages stay locked until the progressive challenges give their tokens.
const v40 = "4039451";
const v36 = "4019403";
const carbide = "AthenaCharacter:cid_115_athena_commando_m_carbideblue";
const omega = "AthenaCharacter:cid_116_athena_commando_m_carbideblack";

function withSession(build, name, run) {
  return inBuild(build, () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-styles-"));
    try {
      return run(openSession(createProfileStore(dataDir), name));
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
}

// An item as a profile from before 4.0's styles (or a build without them) holds it: no variants.
const plainItem = (templateId) => ({ templateId, attributes: { level: 1, item_seen: 1, favorite: 0 }, quantity: 1 });

test("a cosmetic comes with its ungated styles: Carbide's and Omega's Stage0, their stages left to the tokens", () => inBuild(v40, () => {
  for (const id of [carbide, omega]) assert.deepEqual(defaultVariants(id), [{ channel: "Progressive", active: "Stage0", owned: ["Stage0"] }]);
  assert.deepEqual(defaultVariants("AthenaCharacter:cid_001_athena_commando_f_default"), []);
}));

// 10.00's Spiked Satchel: only Mat1 is unlocked from the start (bStartUnlocked). Its tokens name Mat2 and Mat3, none Mat4.
test("a locked style without a token stays locked", () => inBuild("7704164", () => {
  assert.deepEqual(defaultVariants("AthenaBackpack:bid_320_rustlordremix"), [{ channel: "Material", active: "Mat1", owned: ["Mat1"] }]);
}));

// Waypoint, an item shop outfit: 7.40 alone has its second style locked, with nothing that unlocks it.
test("Waypoint comes with both styles on 7.40 as on 8.00", () => {
  for (const build of ["5203069", "5625478"]) {
    inBuild(build, () => assert.deepEqual(defaultVariants("AthenaCharacter:cid_290_athena_commando_f_bluebadass")
      .find(({ channel }) => channel === "Parts"), { channel: "Parts", active: "Stage1", owned: ["Stage1", "Stage2"] }));
  }
});

test("granting Carbide gives its default style", () => withSession(v40, "grant", (session) => {
  setUpAthena(session);
  grantCosmetic(session, carbide);
  assert.deepEqual(session.profile("athena").profile.items[carbide].attributes.variants, [{ channel: "Progressive", active: "Stage0", owned: ["Stage0"] }]);
}));

test("profile load: an owned Carbide without styles gets them, an earned stage and the active style are kept", () => withSession(v40, "migrate", (session) => {
  setUpAthena(session);
  const tracker = session.profile("athena");
  const { profile } = tracker;
  profile.items[carbide] = plainItem(carbide);
  profile.items[omega] = { ...plainItem(omega), attributes: { ...plainItem(omega).attributes,
    variants: [{ channel: "Progressive", active: "Stage3", owned: ["Stage1", "Stage2", "Stage3"] }] } };
  assert.deepEqual(itemsMissingVariants(profile).sort(), [carbide, omega]);
  assert.equal(athenaNeedsSetUp(profile, session.settings ?? {}), true);
  setUpAthena(session);
  assert.deepEqual(profile.items[carbide].attributes.variants, [{ channel: "Progressive", active: "Stage0", owned: ["Stage0"] }]);
  assert.deepEqual(profile.items[omega].attributes.variants, [{ channel: "Progressive", active: "Stage3", owned: ["Stage0", "Stage1", "Stage2", "Stage3"] }]);
  assert.deepEqual(itemsMissingVariants(profile), []);
  assert.equal(athenaNeedsSetUp(profile, session.settings ?? {}), false, "settled once");
}));

test("a build without styles leaves items as they are", () => withSession(v36, "nostyles", (session) => {
  setUpAthena(session);
  const { profile } = session.profile("athena");
  const itemId = Object.keys(athenaCosmetics()).find((id) => /^athenacharacter:cid_0[1-9]\d_athena_commando_/.test(id.toLowerCase()));
  profile.items[itemId] = plainItem(itemId);
  const before = structuredClone(profile.items[itemId]);
  assert.deepEqual(itemsMissingVariants(profile), []);
  setUpAthena(session);
  assert.deepEqual(profile.items[itemId], before);
  assert.equal(profile.items[itemId].attributes.variants, undefined);
}));

// Season 14's heroes: the look their built-in emote gives (Thor's BLUE, She-Hulk, the Iron Man SUIT) is a locked, hidden style no
// token unlocks, on the outfit and what is worn with it.
const thor = "AthenaCharacter:cid_845_athena_commando_m_hightowertapas";
const emoteLooks = [thor, "AthenaCharacter:cid_842_athena_commando_f_hightowerhoneydew", "AthenaCharacter:cid_843_athena_commando_m_hightowertomato_casual",
  "AthenaBackpack:bid_600_hightowertapas"];
for (const build of ["14211474", "14312695", "14354056"]) {
  test(`${build}: no Season 14 hero comes with a style the data locks`, () => withSession(build, `heroes${build}`, (session) => {
    setUpAthena(session);
    const heroes = Object.entries(athenaCosmetics()).filter(([id, cosmetic]) => /hightower/i.test(id) && cosmetic?.variants?.length);
    let given = 0;
    for (const [id, { variants }] of heroes) {
      // The built-in emotes are no locker items.
      if (!grantCosmetic(session, id)) continue;
      given += 1;
      const held = session.profile("athena").profile.items[id].attributes.variants;
      for (const { channel, default: active, unlocked } of variants) {
        const entry = held.find((candidate) => candidate.channel === channel);
        assert.equal(entry.active, active, id);
        assert.deepEqual([...entry.owned].sort(), [...new Set([active, ...unlocked])].sort(), `${id} ${channel}`);
      }
    }
    assert.ok(given > 10);
    for (const id of emoteLooks) {
      assert.deepEqual(session.profile("athena").profile.items[id].attributes.variants.find(({ channel }) => channel === "Progressive"),
        { channel: "Progressive", active: "Stage1", owned: ["Stage1"] });
    }
  }));
}

test("profile load, on any build: a look given for free goes once, earned styles stay, and the locker can't pick it", () => withSession("12905909", "thorfree", (session) => {
  const { profile } = session.profile("athena");
  profile.items[thor] = { ...plainItem(thor), attributes: { ...plainItem(thor).attributes, variants: [
    { channel: "Progressive", active: "Stage2", owned: ["Stage1", "Stage2"] }, { channel: "Material", active: "Mat3", owned: ["Mat1", "Mat3"] }] } };
  // As an account saved before.
  profile.coreMigrations = profile.coreMigrations.filter((name) => name !== "freeStyles");
  const wasSetUp = athenaNeedsSetUp(profile, session.settings ?? {});
  setUpAthena(session);
  assert.equal(wasSetUp, true);
  const kept = [{ channel: "Progressive", active: "Stage1", owned: ["Stage1"] }, { channel: "Material", active: "Mat3", owned: ["Mat1", "Mat3"] }];
  assert.deepEqual(profile.items[thor].attributes.variants, kept);
  inBuild("14354056", () => {
    setUpAthena(session);
    applyVariantUpdates(session, thor, [{ channel: "Progressive", active: "Stage2" }]);
    assert.deepEqual(profile.items[thor].attributes.variants, kept);
    // What an admin adds by hand afterwards stays.
    editItemStyles(session, thor, [{ channel: "Progressive", tags: ["Stage2"] }]);
    setUpAthena(session);
    assert.deepEqual(profile.items[thor].attributes.variants[0].owned, ["Stage1", "Stage2"]);
  });
}));
