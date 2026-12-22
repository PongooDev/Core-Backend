import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { getQuest } from "../src/gamedata/quests.js";
import { recentLogs } from "../src/log.js";
import { setFoundersEdition } from "../src/profiles/founders.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Save the World's V-Bucks for founders: the V-Bucks Voucher (Currency_MtxSwap) and the token the client shows it by.
const v930 = "7095426";
const v940 = "7315705";
const v1300 = "13649278";
const v1320 = "13777676";
const voucher = "AccountResource:currency_mtxswap";
const vbucks = "Currency:mtxgiveaway";
const tickets = "AccountResource:currency_xrayllama";
const receiveMtx = "Token:receivemtxcurrency";

const withStore = (run, settings) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-founders-"));
  try {
    return run(createProfileStore(dir, settings), dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const amountIn = (profile, templateId) => Object.values(profile.items)
  .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).reduce((sum, item) => sum + item.quantity, 0);
const amountOf = (session, templateId) => amountIn(session.profile("profile0").profile, templateId);
const logged = (after, text) => recentLogs(after, 2000).map(({ message }) => message).filter((message) => message.includes(text));
const lastLog = () => recentLogs().at(-1)?.seq ?? 0;

// A player's own requests, from the given build.
const agentOf = (build) => `game=FortniteGame, engine=UE4, build=++Fortnite+Release-1.0-CL-${build}`;
const mcp = (backend, { accountId, token }, build, name, body = {}, profileId = "campaign") => send({ host: "127.0.0.1", port: backend.port, method: "POST",
  path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
  headers: { "User-Agent": agentOf(build), Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, JSON.stringify(body));
const profileFile = (backend, accountId) => path.join(backend.dataDir, "accounts", accountId, "profiles", "profile0.json");
const saved = (backend, accountId) => JSON.parse(fs.readFileSync(profileFile(backend, accountId), "utf8"));

test("the V-Bucks Voucher from 9.40: V-Bucks for a founder's edition, X-Ray Tickets for campaign access alone, on every build that pays it", () => withStore((store) => {
  const paid = (build, account, token) => inBuild(build, () => {
    const session = openSession(store, account);
    grant(session, token, 1);
    const after = lastLog();
    const granted = grant(session, voucher, 50).map(({ templateId, quantity }) => [templateId, quantity]);
    return [granted, logged(after, "V-Bucks Voucher").length];
  });
  for (const build of [v940, "9603448", "11556442", "13498980", v1300, v1320]) {
    for (const edition of [1, 2, 3, 4, 5]) assert.deepEqual(paid(build, `f${edition}-${build}`, `Token:founderspack_${edition}`), [[[vbucks, 50]], 1], `${build}, edition ${edition}`);
    assert.deepEqual(paid(build, `access-${build}`, "Token:campaignaccess"), [[[tickets, 50]], 1], build);
  }
  // 9.30's quests pay V-Bucks themselves; it knows neither the voucher nor the tickets.
  assert.deepEqual(inBuild(v930, () => getQuest("cannyvalleyquest_outpost_l2").rewards[0]), { quantity: 100, templateId: vbucks });
  assert.deepEqual(paid(v930, "f930", "Token:founderspack_1"), [[], 0]);
}));

test("a quest's voucher is paid once, claimed twice at the same time, after a restart and from another build", async () => {
  let backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "VoucherTest");
    await mcp(backend, player, v1300, "QueryProfile");
    // A Storm Shield Defense's quest, done and waiting for its claim.
    const file = profileFile(backend, player.accountId);
    const profile = saved(backend, player.accountId);
    profile.items["outpost-quest"] = { templateId: "Quest:cannyvalleyquest_outpost_l2", quantity: 1, attributes: { quest_state: "Completed" } };
    fs.writeFileSync(file, JSON.stringify(profile));
    const before = amountIn(profile, vbucks);

    const claim = (build) => mcp(backend, player, build, "ClaimQuestReward", { questId: "outpost-quest", selectedRewardIndex: -1 });
    const answers = await Promise.all([claim(v1300), claim(v1300), claim(v940)]);
    assert.deepEqual(answers.map(({ status }) => status), [200, 200, 200]);
    const shown = answers.map(({ body }) => body.notifications[0].loot.items.filter(({ itemType }) => itemType === vbucks).map(({ quantity }) => quantity));
    assert.deepEqual(shown.flat(), [100], "one claim shows the V-Bucks");
    assert.equal(amountIn(saved(backend, player.accountId), vbucks), before + 100);

    backend = await backend.restart();
    assert.equal((await claim(v1320)).status, 200);
    assert.equal(amountIn(saved(backend, player.accountId), vbucks), before + 100);
    assert.equal(amountIn(saved(backend, player.accountId), tickets), 0);
  } finally {
    backend.close();
  }
});

test("a founder of any edition is given Token:receivemtxcurrency once, on the first build that has it", () => withStore((store) => {
  for (const edition of [1, 2, 3, 4, 5]) {
    const accountId = `edition${edition}`;
    inBuild("4214610", () => {
      const session = openSession(store, accountId);
      assert.ok(setFoundersEdition(session, edition).granted);
      session.commit();
    });
    inBuild(v930, () => assert.equal(amountOf(openSession(store, accountId), receiveMtx), 0, "9.30 has no such token"));
    const after = lastLog();
    for (const build of [v940, v1300, v940, v1320]) inBuild(build, () => assert.equal(amountOf(openSession(store, accountId), receiveMtx), 1, build));
    assert.equal(logged(after, receiveMtx).length, 1, "logged once");
  }
  // Campaign access alone: X-Ray Tickets, so no token; it comes with an edition later.
  inBuild(v1300, () => {
    const session = openSession(store, "access");
    grant(session, "Token:campaignaccess", 1);
    session.commit();
    assert.equal(amountOf(openSession(store, "access"), receiveMtx), 0);
    const raised = openSession(store, "access");
    setFoundersEdition(raised, 1);
    raised.commit();
    assert.equal(amountOf(openSession(store, "access"), receiveMtx), 1);
    // Once: taken away by the host, it stays away.
    const taken = openSession(store, "access");
    const tracker = taken.profile("profile0");
    tracker.removeItem(Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id].templateId === receiveMtx));
    taken.commit();
    assert.equal(amountOf(openSession(store, "access"), receiveMtx), 0);
  });
}));

test("two logins at once and a restart leave one token, in campaign, and older builds aren't sent it", async () => {
  let backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "TokenTest");
    await mcp(backend, player, v930, "QueryProfile");
    assert.equal(amountIn(saved(backend, player.accountId), receiveMtx), 0);
    const answers = await Promise.all([mcp(backend, player, v1300, "QueryProfile"), mcp(backend, player, v1300, "QueryProfile", {}, "common_core"),
      mcp(backend, player, v940, "QueryProfile")]);
    const held = answers.map(({ body }) => amountIn(body.profileChanges[0].profile, receiveMtx));
    assert.deepEqual(held, [1, 0, 1], "campaign has it, where the client looks, common_core hasn't");
    backend = await backend.restart();
    assert.equal(amountIn((await mcp(backend, player, v1320, "QueryProfile")).body.profileChanges[0].profile, receiveMtx), 1);
    for (const build of [v930, "4214610"]) {
      const { profile } = (await mcp(backend, player, build, "QueryProfile")).body.profileChanges[0];
      assert.equal(amountIn(profile, receiveMtx), 0, build);
    }
    assert.equal(amountIn(saved(backend, player.accountId), receiveMtx), 1);
  } finally {
    backend.close();
  }
});
