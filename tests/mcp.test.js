import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { trackChanges } from "../src/profiles/changes.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

const command = (accountId, name, profileId, rvn = -1) =>
  `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=${rvn}`;

test("QueryProfile returns an FProfileUpdate with a full profile the client can parse", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");
    const response = await post(backend.port, command(accountId, "QueryProfile", "profile0"), token, {});

    assert.equal(response.status, 200);
    const update = response.body;
    assert.equal(update.profileId, "profile0");
    assert.equal(update.profileRevision, 1);
    assert.equal(update.profileChangesBaseRevision, 1);
    assert.equal(update.profileCommandRevision, 0);
    assert.ok(Date.parse(update.serverTime));

    const [change] = update.profileChanges;
    assert.equal(change.changeType, "fullProfileUpdate");
    assert.equal(typeof change.profile.version, "string");
    assert.equal(typeof change.profile.wipeNumber, "number");
    assert.equal(change.profile.stats.attributes.level, 1);
    const templateIds = Object.values(change.profile.items).map((item) => item.templateId);
    assert.deepEqual(templateIds.filter((templateId) => !templateId.startsWith("HomebaseBanner")), ["HomebaseNode:startnode_commandcenter", "Quota:restxp", "Quest:homebaseonboarding", "Token:founderspack_1", "Quest:foundersquest_getrewards_0_1", "Schematic:sid_assault_auto_c_ore_t00", "Schematic:sid_assault_semiauto_c_ore_t00", "Schematic:sid_pistol_semiauto_c_ore_t00", "Schematic:sid_edged_sword_medium_c_ore_t00", "Schematic:ammo_bulletsmedium", "Schematic:ammo_bulletslight", "Schematic:ammo_shells", "Schematic:ammo_bulletsheavy", "Hero:hid_commando_grenadegun_uc_t01"]);
    assert.equal(templateIds.length, 1 + 31 + 21 + 1 + 2 + 2 + 4 + 4,
      "the start node, the starter banners, rest XP, the starting quest and hero, the founder's pack, the tutorial and ammo schematics");

    assert.ok(fs.existsSync(path.join(backend.dataDir, "accounts", accountId, "profiles", "profile0.json")));

    const current = await post(backend.port, command(accountId, "QueryProfile", "profile0", 1), token, {});
    assert.deepEqual(current.body.profileChanges, []);
  } finally {
    backend.close();
  }
});

// The rvn a client sends: its profileRevision up to 12.21, its profileCommandRevision from 12.40 (profiles/session.js).
test("a client whose profile is current gets only the changes, on the revision its build sends", async () => {
  const backend = await startBackend();
  try {
    const builds = [["8.51-CL-6165369", "profileRevision"], ["12.21-CL-12353830", "profileRevision"],
      ["12.40-CL-12837456", "profileCommandRevision"], ["12.61-CL-13498980", "profileCommandRevision"], ["14.40-CL-14550713", "profileCommandRevision"]];
    for (const [build, revision] of builds) {
      const { token, accountId } = await userLogin(backend.port, `Rvn${build.replace(/\W/g, "")}`);
      const go = async (name, profileId, rvn, body = {}) => {
        const response = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: command(accountId, name, profileId, rvn),
          headers: { "User-Agent": `Fortnite/++Fortnite+Release-${build} Windows/10.0.19045.1.256.64bit`, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
        assert.equal(response.status, 200, `${build} ${name}`);
        return response.body;
      };
      const isFull = (update) => update.profileChanges.some(({ changeType }) => changeType === "fullProfileUpdate");
      for (const profileId of ["athena", "common_core", "campaign"]) {
        const first = await go("QueryProfile", profileId, -1);
        assert.ok(isFull(first), `${build} ${profileId}`);
        assert.deepEqual((await go("QueryProfile", profileId, first[revision])).profileChanges, [], `${build} ${profileId}`);
        assert.ok(isFull(await go("QueryProfile", profileId, first[revision] - 1)), `${build} ${profileId}: a client that is behind`);
      }
      const athena = await go("QueryProfile", "athena", -1);
      const [itemId] = Object.entries(athena.profileChanges[0].profile.items).find(([, { templateId }]) => /^Athena/.test(templateId));
      const marked = await go("SetItemFavoriteStatus", "athena", athena[revision], { targetItemId: itemId, bFavorite: true });
      assert.deepEqual(marked.profileChanges.map(({ changeType, itemId: id, attributeName }) => [changeType, id, attributeName]), [["itemAttrChanged", itemId, "favorite"]], build);
      assert.equal(marked.profileChangesBaseRevision, athena.profileRevision, build);
      assert.equal(marked.profileRevision, athena.profileRevision + 1, build);
      assert.equal(marked.profileCommandRevision, athena.profileCommandRevision + 1, build);

      // Items the store adds as it loads the profile count on both revisions: the client gets the whole profile.
      const file = path.join(backend.dataDir, "accounts", accountId, "profiles", "athena.json");
      const stored = JSON.parse(fs.readFileSync(file, "utf8"));
      const starter = Object.keys(stored.items).filter((id) => /^AthenaPickaxe:defaultpickaxe$/i.test(stored.items[id].templateId));
      assert.ok(starter.length, build);
      for (const id of starter) delete stored.items[id];
      fs.writeFileSync(file, JSON.stringify(stored));
      assert.ok(isFull(await go("QueryProfile", "athena", marked[revision])), `${build}: the starter pickaxe came back`);
    }
  } finally {
    backend.close();
  }
});

test("known profile ids are accepted and unknown ones refused", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");
    for (const profileId of ["collection_book_people0", "collection_book_schematics0", "theater0", "outpost0"]) {
      assert.equal((await post(backend.port, command(accountId, "QueryProfile", profileId), token, {})).status, 200);
    }
    assert.equal((await post(backend.port, command(accountId, "QueryProfile", "common_core"), token, {})).status, 400);
    assert.ok(backend.unknownLog("3532353").some((entry) => entry.kind === "profile" && entry.query.profileId === "common_core"));
  } finally {
    backend.close();
  }
});

test("unknown commands are logged and other accounts' profiles are refused", async () => {
  const backend = await startBackend();
  try {
    const me = await userLogin(backend.port, "CoreTest");
    const other = await userLogin(backend.port, "Other");

    const unknown = await post(backend.port, command(me.accountId, "SomethingNew", "profile0"), me.token, { a: 1 });
    assert.equal(unknown.status, 400);
    const logged = backend.unknownLog("3532353").find((entry) => entry.kind === "mcp");
    assert.match(logged.url, /SomethingNew/);
    assert.deepEqual(logged.body, { a: 1 });

    assert.equal((await post(backend.port, command(other.accountId, "QueryProfile", "profile0"), me.token, {})).status, 403);
  } finally {
    backend.close();
  }
});

test("the change tracker records the delta shapes the client applies", () => {
  const profile = { stats: { attributes: {} }, items: {} };
  const tracker = trackChanges(profile);
  tracker.addItem("a", { templateId: "Currency:Test", attributes: {}, quantity: 1 });
  tracker.setQuantity("a", 5);
  tracker.setItemAttribute("a", "level", 2);
  tracker.setStat("level", 3);
  tracker.removeItem("a");

  assert.deepEqual(tracker.changes.map((change) => change.changeType),
    ["itemAdded", "itemQuantityChanged", "itemAttrChanged", "statModified", "itemRemoved"]);
  assert.deepEqual(tracker.changes[2], { changeType: "itemAttrChanged", itemId: "a", attributeName: "level", attributeValue: 2 });
  assert.deepEqual(tracker.changes[3], { changeType: "statModified", name: "level", value: 3 });
  assert.deepEqual(profile, { stats: { attributes: { level: 3 } }, items: {} });
});
