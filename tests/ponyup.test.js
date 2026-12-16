import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { grantCosmetic, isNonShopCosmetic } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";

// Core-Backend #573: Season X's Pony Up for Season 2's Ride the Pony, and Ride the Pony for 10.00's founders.
const v25 = "3889387";
const v941 = "7609292";
const v1000 = "7704164";
const v10000 = "7658179";
const v1040 = "9380822";
const rideThePony = "AthenaDance:eid_ridethepony_athena";
const ponyUp = "AthenaDance:eid_ridetheponytwo";

const withStore = (run) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-ponyup-"));
  try {
    return run(dataDir);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const store = (dataDir, founder = false) => createProfileStore(dataDir, { ownsSaveTheWorld: () => founder });
const athena = (build, dataDir, accountId, founder) => inBuild(build, () => openSession(store(dataDir, founder), accountId).profile("athena").profile);
const holds = (profile, templateId) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).length;
// Ride the Pony earned on 2.5, as Season 2's Battle Pass gives it.
const earnOn25 = (dataDir, accountId, founder = false) => inBuild(v25, () => {
  const session = openSession(store(dataDir, founder), accountId);
  assert.ok(grantCosmetic(session, rideThePony));
  session.commit();
});

test("Season 2's Ride the Pony brings Pony Up the first time the account loads a 10.00 build, once", () => withStore((dataDir) => {
  earnOn25(dataDir, "s2");
  assert.equal(holds(athena(v941, dataDir, "s2"), ponyUp), 0, "9.41 has no Pony Up");
  assert.equal(holds(athena(v1000, dataDir, "s2"), ponyUp), 1);
  const again = athena(v1040, dataDir, "s2");
  assert.equal(holds(again, ponyUp), 1);
  assert.ok(again.coreMigrations.includes("ponyUp"));

  earnOn25(dataDir, "s2b");
  assert.equal(holds(athena(v10000, dataDir, "s2b"), ponyUp), 1, "Update v10.00's build plays on CL-7704164's data");
}));

test("10.00's founders get Ride the Pony but not Pony Up; 9.41's founders and other players get neither", () => withStore((dataDir) => {
  const founder941 = athena(v941, dataDir, "founder941", true);
  assert.equal(holds(founder941, rideThePony), 0, "9.41's founders quest doesn't give Ride the Pony");
  const founder = athena(v1000, dataDir, "founder", true);
  assert.equal(holds(founder, rideThePony), 1);
  assert.equal(holds(founder, ponyUp), 0);
  assert.equal(holds(athena(v1040, dataDir, "founder", true), ponyUp), 0, "the founder's Ride the Pony never brings Pony Up later");

  const player = athena(v1000, dataDir, "player", false);
  assert.equal(holds(player, rideThePony), 0);
  assert.equal(holds(player, ponyUp), 0);
}));

test("a founder who earned Ride the Pony in Season 2 gets Pony Up on 10.00", () => withStore((dataDir) => {
  earnOn25(dataDir, "both", true);
  const profile = athena(v1000, dataDir, "both", true);
  assert.equal(holds(profile, rideThePony), 1);
  assert.equal(holds(profile, ponyUp), 1);
}));

const giftBoxes = (build, dataDir, accountId) => inBuild(build, () => {
  const session = openSession(store(dataDir), accountId);
  session.profile("athena");
  return Object.values(session.profile("profile0").profile.items).filter((item) => item.templateId.toLowerCase().startsWith("giftbox:"));
});

test("Pony Up comes in Epic's GB_MakeGood box, \"A new item for your collection. Enjoy!\", once", () => withStore((dataDir) => {
  earnOn25(dataDir, "boxed");
  const [box, ...others] = giftBoxes(v1000, dataDir, "boxed");
  assert.equal(others.length, 0);
  assert.equal(box.templateId, "GiftBox:GB_MakeGood");
  assert.deepEqual(box.attributes.params, { assetString: "Reward.GenericGift3" });
  assert.equal(box.attributes.lootList.length, 1);
  assert.equal(box.attributes.lootList[0].itemType.toLowerCase(), ponyUp.toLowerCase());
  assert.equal(box.attributes.lootList[0].itemProfile, "athena");
  assert.equal(giftBoxes(v1040, dataDir, "boxed").length, 1, "a later build gives no second box");

  earnOn25(dataDir, "unboxed941");
  assert.equal(giftBoxes(v941, dataDir, "unboxed941").length, 0, "9.41 has no Pony Up, so no box");
}));

test("no box for players without Season 2's Ride the Pony, founders included", () => withStore((dataDir) => {
  assert.equal(giftBoxes(v1000, dataDir, "nobody").length, 0);
  inBuild(v1000, () => openSession(store(dataDir, true), "founderNoBox").profile("athena"));
  assert.equal(giftBoxes(v1000, dataDir, "founderNoBox").length, 0);
}));

test("Pony Up is never sold", () => inBuild(v1000, () => assert.ok(isNonShopCosmetic(ponyUp))));
