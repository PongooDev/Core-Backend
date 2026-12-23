import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { changeMainQuest, mainQuests } from "../src/admin/mainquests.js";
import { onTheServer } from "../src/builds/context.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { get, post, startBackend, userLogin } from "./helpers.js";

// Core-Backend #581: Save the World's main quests of the build an account last played, in order, to give, complete and
// complete up to.
const admin = (backend, path, body) => (body === undefined ? get(backend.port, `/admin/api${path}`) : post(backend.port, `/admin/api${path}`, undefined, body));

test("1.1: the main quests are listed in order, given, completed and completed up to one", async () => {
  const backend = await startBackend();
  try {
    const accountId = (await userLogin(backend.port, "MainQuests")).accountId;
    const route = `/accounts/${accountId}/main-quests`;
    const list = async () => (await admin(backend, route)).body;
    const zone = (quests, arc) => quests.filter((quest) => quest.arc === arc);

    const before = await list();
    assert.equal(before.version, "1.1");
    assert.ok(before.quests.length > 200);
    assert.deepEqual([...new Set(before.quests.map((quest) => quest.arc))], ["Stonewood", "Plankerton", "Canny Valley", "Twine Peaks"]);
    assert.ok(before.quests.every((quest) => quest.name), "every main quest has its name");
    assert.ok(!before.quests.some((quest) => /^dailyquest/.test(quest.questId)));
    const ids = before.quests.map((quest) => quest.questId);
    assert.ok(ids.indexOf("outpostquest_t1_l2") < ids.indexOf("outpostquest_t1_l6") && ids.indexOf("outpostquest_t1_l6") < ids.indexOf("outpostquest_t2_l1"));
    assert.deepEqual(await list(), before, "showing the list changes nothing");

    for (const body of [{ questId: "no_such_quest", action: "give" }, { questId: "dailyquestpack", action: "give" }, { questId: "outpostquest_t1_l2", action: "remove" }, {}]) {
      assert.equal((await admin(backend, route, body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await admin(backend, "/accounts/nobody/main-quests")).status, 404);

    // completeTo does a part per request: asked until nothing is left, as the panel does.
    const act = async (questId, action) => {
      for (let changed = 0, left = Infinity; ;) {
        const { body } = await admin(backend, route, { questId, action });
        changed += body.mainQuestsChanged;
        if (!body.mainQuestsLeft) return { ...body, mainQuestsChanged: changed };
        assert.ok(body.mainQuestsLeft < left, "each request gets further");
        left = body.mainQuestsLeft;
      }
    };
    const stateOf = async (questId) => (await list()).quests.find((quest) => quest.questId === questId).state;
    assert.equal((await act("outpostquest_t1_l2", "give")).mainQuestsChanged, 1);
    assert.equal(await stateOf("outpostquest_t1_l2"), "Active");
    assert.equal((await act("outpostquest_t1_l2", "complete")).mainQuestsChanged, 1);
    assert.equal(await stateOf("outpostquest_t1_l2"), "Claimed");

    // Up to Plankerton's first defense: Stonewood is gone through, what follows is given and not done.
    const first = await act("outpostquest_t2_l1", "completeTo");
    assert.equal(first.tutorialCompleted, true);
    assert.ok(!("mainQuests" in first), "the overview doesn't carry the list");
    const held = first.quests.map((quest) => quest.questId);
    assert.equal(new Set(held).size, held.length, "no quest twice");
    const after = (await list()).quests;
    assert.equal(after.find((quest) => quest.questId === "outpostquest_t1_l6").state, "Claimed");
    const later = zone(after, "Plankerton").filter((quest) => quest.questId !== "outpostquest_t2_l1");
    assert.ok(later.some((quest) => quest.state === "Active") && !later.some((quest) => quest.state === "Claimed"));

    // The whole zone. A quest whose reward the player picks waits for them, and the line goes on.
    await act(zone(after, "Plankerton").at(-1).questId, "completeTo");
    for (const quest of zone((await list()).quests, "Plankerton")) {
      assert.equal(quest.state, quest.choice ? "Completed" : "Claimed", quest.questId);
    }
  } finally {
    backend.close();
  }
});

// Without the routes: the account they answer with reads every build's data, which a new process pays for.
test("13.20: the list is that build's own quest line, and a zone is completed in it", () => onTheServer(() => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-mainquests-"));
  try {
    const account = { id: "0123456789abcdef0123456789abcdef", lastBuild: "13777676" };
    const session = openSession(createProfileStore(dataDir), account.id);
    const list = () => mainQuests(account, session.profile("profile0").profile);
    const { version, quests } = list();
    assert.equal(version, "13.20");
    assert.ok(quests.every((quest) => quest.name), "every main quest has its name");
    assert.equal(quests.find((quest) => quest.questId === "stonewoodquest_landmark_buildoff")?.arc, "Stonewood", "6.30's Stonewood");
    assert.ok(!quests.some((quest) => quest.questId === "stonewoodquest_treasuredfriends"), "a quest the line no longer reaches");

    const stonewood = () => list().quests.filter((quest) => quest.arc === "Stonewood");
    const complete = (questId) => {
      let total = 0;
      for (let left = Infinity; left > 0;) {
        const done = changeMainQuest(session, account, questId, "completeTo");
        assert.ok(done.left < left, "each request gets further");
        total += done.changed;
        left = done.left;
      }
      return total;
    };
    assert.ok(complete(stonewood().at(-1).questId) > 0);
    for (const quest of stonewood()) assert.equal(quest.state, quest.choice ? "Completed" : "Claimed", quest.questId);
    assert.equal(list().quests.find((quest) => quest.questId === "outpostquest_t2_l1").state, "Active", "the next zone opens");
    assert.equal(complete(stonewood().at(-1).questId), 0, "nothing is done twice");

    // The storm shield defenses lead to Twine Peaks past most of Plankerton: the zones in between are completed too.
    complete("outpostquest_t4_l1");
    for (const quest of list().quests.filter(({ arc }) => arc === "Plankerton" || arc === "Canny Valley")) {
      assert.equal(quest.state, quest.choice ? "Completed" : "Claimed", quest.questId);
    }
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}));
