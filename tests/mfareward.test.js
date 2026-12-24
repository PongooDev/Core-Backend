import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { grantFullLocker, removeFullLocker, removeLockerCosmetic } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { mfaReward, mfaRewardGiftBox } from "../src/services/mcp/commands/ClaimMfaEnabled.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { send, startBackend, userLogin } from "./helpers.js";

// The 2FA reward of Battle Royale, Boogie Down (services/mcp/commands/ClaimMfaEnabled.js): every account's, once, from 5.30, in
// Epic's gift box from 6.00.
const v521 = "4288479";
const v530 = "4305896";
const v541 = "4363240";
const v600 = "4402180";
const v941 = "7609292";
const v1400 = "14211474";
const note = "gift.BoogieDown";

function world(fn) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-mfareward-"));
  try {
    return fn((build, accountId, run, settings = {}) => inBuild(build, () => {
      const session = openSession(createProfileStore(dataDir, settings), accountId);
      run(session);
      session.commit();
    }));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
const login = (session) => clientQuestLogin({ session, notifications: [], profileId: "athena" });
const athenaOf = (session) => session.profile("athena").profile;
const emotes = (session) => Object.entries(athenaOf(session).items).filter(([, { templateId }]) => templateId.toLowerCase() === mfaReward.toLowerCase());
const boxes = (session) => Object.values(session.profile("profile0").profile.items).filter(({ templateId }) => templateId === mfaRewardGiftBox);
const notes = (session) => athenaOf(session).coreMigrations.filter((entry) => entry === note).length;

test("a login gives Boogie Down from 5.30 on, once, in Epic's box from 6.00 on", () => world((on) => {
  for (const [build, emote, box] of [[v521, 0, 0], [v530, 1, 0], [v541, 1, 0], [v600, 1, 1], [v941, 1, 1], [v1400, 1, 1]]) {
    for (let visit = 0; visit < 3; visit += 1) on(build, `new${build}`, (session) => {
      login(session);
      login(session);
      assert.deepEqual([emotes(session).length, boxes(session).length, notes(session)], [emote, box, emote], build);
      if (box) assert.equal(boxes(session)[0].attributes.lootList[0].itemGuid, emotes(session)[0][0]);
      // What the clients read about 2FA is as before.
      assert.equal(session.profile("profile0").profile.stats.attributes.mfa_enabled, true);
      assert.equal(athenaOf(session).stats.attributes.mfa_reward_claimed, true);
    });
  }
}));

test("an account of an earlier season gets it at its first login from 5.30 on, and no second one on later seasons", () => world((on) => {
  on("3724489", "old", login);
  on(v521, "old", (session) => {
    login(session);
    assert.equal(emotes(session).length, 0);
  });
  for (const build of [v530, v600, v1400, v530]) on(build, "old", (session) => {
    login(session);
    assert.deepEqual([emotes(session).length, boxes(session).length], [1, 0], build);
  });
}));

test("an account that has it of its own keeps it as it is, without a box", () => world((on) => {
  let before;
  on(v600, "owner", (session) => {
    login(session);
    // As an account from before the reward, or a profile brought from elsewhere: the emote, without the note or the box.
    const account = session.profile("profile0");
    for (const [itemId, { templateId }] of Object.entries(account.profile.items)) if (templateId === mfaRewardGiftBox) account.removeItem(itemId);
    athenaOf(session).coreMigrations = athenaOf(session).coreMigrations.filter((entry) => entry !== note);
    before = JSON.stringify(emotes(session));
    login(session);
    assert.equal(JSON.stringify(emotes(session)), before);
    assert.deepEqual([boxes(session).length, notes(session)], [0, 1]);
  });
}));

test("one the panel takes away stays away", () => world((on) => on(v600, "taken", (session) => {
  login(session);
  removeLockerCosmetic(session, mfaReward);
  login(session);
  assert.equal(emotes(session).length, 0);
})));

test("the full locker's lent copy becomes the player's own and stays when the locker goes, given by the settings or the panel", () => world((on) => {
  on(v600, "settings", (session) => {
    assert.equal(emotes(session).length, 1);
    login(session);
    assert.deepEqual([emotes(session).length, boxes(session).length], [1, 1]);
  }, { giveAllCosmetics: true });
  on(v600, "settings", (session) => {
    login(session);
    assert.deepEqual([emotes(session).length, boxes(session).length], [1, 1]);
  });
  on(v600, "panel", (session) => {
    grantFullLocker(session);
    assert.equal(emotes(session).length, 1);
    login(session);
    removeFullLocker(session);
    login(session);
    assert.deepEqual([emotes(session).length, boxes(session).length], [1, 1]);
  });
}));

test("over HTTP: 6.00's login brings the emote and the box in one answer; ClaimMfaEnabled {bClaimForStw: false} gives no second", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreBoogie");
    const mcp = async (command, profileId, body = {}) => {
      const text = JSON.stringify(body);
      const answer = await send({ host: "127.0.0.1", port: backend.port, method: "POST",
        path: `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
        headers: { "User-Agent": "Fortnite/++Fortnite+Release-6.00-CL-4402180 Windows/10.0.19045.1.256.64bit", Authorization: `bearer ${token}`,
          "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      return answer.body;
    };
    const itemsOf = async (profileId) => Object.values((await mcp("QueryProfile", profileId)).profileChanges[0].profile.items).map(({ templateId }) => templateId.toLowerCase());
    const answer = JSON.stringify(await mcp("ClientQuestLogin", "athena")).toLowerCase();
    assert.ok(answer.includes("eid_boogiedown") && answer.includes("gb_mfareward"));
    await mcp("ClaimMfaEnabled", "common_core", { bClaimForStw: false });
    assert.equal((await itemsOf("athena")).filter((id) => id === mfaReward.toLowerCase()).length, 1);
    assert.equal((await itemsOf("common_core")).filter((id) => id === mfaRewardGiftBox.toLowerCase()).length, 1);
    assert.ok(!(await itemsOf("campaign")).includes("cardpack:cardpack_jackpot"));
  } finally {
    backend.close();
  }
});
