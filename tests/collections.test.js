import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { isKnownProfile } from "../src/profiles/ids.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 13.00's (CL-13649278) collections profile (profiles/ids.js): its lobby load sends QueryProfile?profileId=collections.
const v1300 = "13649278";
const v1261 = "13498980";
const agentOf = (build, version) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.26100.1.256.64bit`;
const query = (port, player, rvn = -1, agent = agentOf(v1300, "13.00")) => send({
  host: "127.0.0.1", port, method: "POST",
  path: `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=collections&rvn=${rvn}`,
  headers: { "User-Agent": agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" }
}, "{}");
const profileFile = (backend, player) => path.join(backend.dataDir, "accounts", player.accountId, "profiles", "collections.json");

test("collections is a profile from 13.00 on, and no earlier build's", () => {
  assert.equal(inBuild(v1300, () => isKnownProfile("collections")), true);
  assert.equal(inBuild(v1261, () => isKnownProfile("collections")), false, "12.61 never asks for it");
  assert.equal(inBuild("3532353", () => isKnownProfile("collections")), false);
  assert.equal(inBuild(v1300, () => isKnownProfile("athena")), true, "13.00's other profiles are as they were");
  assert.equal(inBuild(v1300, () => isKnownProfile("creative")), true);
});

test("a 13.00 lobby's first collections query makes the account's empty profile, then answers by revision", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Fisher1300");
    const first = await query(backend.port, player);
    assert.equal(first.status, 200);
    assert.equal(first.body.profileId, "collections");
    assert.equal(first.body.profileRevision, 1);
    assert.equal(first.body.profileCommandRevision, 0);
    const [change] = first.body.profileChanges;
    assert.equal(change.changeType, "fullProfileUpdate");
    assert.deepEqual(change.profile.items, {}, "an account that has caught nothing has an empty collection");
    assert.deepEqual(change.profile.stats.attributes, {});
    assert.ok(fs.existsSync(profileFile(backend, player)), "kept like the account's other profiles");

    const again = await query(backend.port, player, first.body.profileRevision);
    assert.equal(again.status, 200);
    assert.equal(again.body.profileRevision, 1);
    assert.deepEqual(again.body.profileChanges, [], "a client at the profile's revision gets no changes");
  } finally {
    backend.close();
  }
});

test("13.00's collections query answers the fish the account's profile holds", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Angler1300");
    const first = await query(backend.port, player);
    assert.equal(first.status, 200);
    // A collected fish as UFortMcpCollectionBase keeps it: templateId "CollectableFish:<key>", collected entries
    // FFortMcpCollectedItemProperties {variantTag, contextTags, properties} with the record's length.
    const file = profileFile(backend, player);
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    const fish = {
      templateId: "CollectableFish:Fish_FlopperPurple",
      attributes: { collected: [{ variantTag: "Item.Variant.Fish.Purple", contextTags: [], properties: { length: 31.5 } }] },
      quantity: 1
    };
    stored.items["2b7a3cf0-5d1e-4c1b-9f3e-0a6d2c8e4f11"] = fish;
    stored.rvn += 1;
    stored.commandRevision += 1;
    fs.writeFileSync(file, JSON.stringify(stored));
    const later = new Date(Date.now() + 5000);
    fs.utimesSync(file, later, later);

    const behind = await query(backend.port, player, first.body.profileRevision);
    assert.equal(behind.status, 200);
    assert.equal(behind.body.profileRevision, 2);
    const [change] = behind.body.profileChanges;
    assert.equal(change.changeType, "fullProfileUpdate", "a client behind the profile gets it whole");
    assert.deepEqual(Object.values(change.profile.items), [fish]);

    const current = await query(backend.port, player, 2);
    assert.deepEqual(current.body.profileChanges, []);
  } finally {
    backend.close();
  }
});

test("12.61's request for a collections profile is still refused, and makes none", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Fisher1261");
    const answer = await query(backend.port, player, -1, agentOf(v1261, "12.61"));
    assert.equal(answer.status, 400);
    assert.equal(answer.body.errorCode, "errors.com.epicgames.modules.profiles.invalid_profile_id");
    assert.ok(!fs.existsSync(profileFile(backend, player)));
  } finally {
    backend.close();
  }
});
