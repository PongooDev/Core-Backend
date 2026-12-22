import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild, onTheServer } from "../src/builds/context.js";
import { getQuest } from "../src/gamedata/quests.js";
import { recentLogs } from "../src/log.js";
import { founderUpgradeMigration, foundersEditionOf, foundersEditions, setFoundersEdition } from "../src/profiles/founders.js";
import { claimQuestReward } from "../src/services/mcp/commands/ClaimQuestReward.js";
import { findQuestItem, grantQuest } from "../src/profiles/quests.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findRealMoneyOffer, foundersOffers, grantRealMoneyOffer, offerBlocked } from "../src/store/currency.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Save the World's V-Bucks for founders: the V-Bucks Voucher (Currency_MtxSwap) the token the client shows it by, and
// 13.20's free upgrade for existing founders.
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

test("a quest that pays only the voucher waits for its claim, as it does on 9.30 for its V-Bucks", () => withStore((store) => {
  for (const build of [v930, v940, "9603448", v1300, v1320]) {
    inBuild(build, () => {
      const session = openSession(store, `claim-${build}`);
      grant(session, "Token:founderspack_1", 1);
      const { profile } = session.profile("profile0");
      const before = amountOf(session, vbucks);
      const itemId = grantQuest(session.profile("profile0"), "challenge_holdthedoor_1") ?? findQuestItem(profile, "challenge_holdthedoor_1");
      completeQuest(session, itemId);
      assert.equal(profile.items[itemId].attributes.quest_state, "Completed", build);
      assert.equal(amountOf(session, vbucks), before, `${build}: nothing before the claim`);
      const shown = claimQuest(session, itemId).map(({ templateId, quantity }) => [templateId, quantity]);
      assert.deepEqual(shown, [[vbucks, 50]], `${build}: the rewards screen shows them`);
      assert.equal(profile.items[itemId].attributes.quest_state, "Claimed");
      assert.equal(amountOf(session, vbucks), before + 50);
    });
  }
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

// An account of 5.0's day with the given edition, its store tutorial's Storm Shield Defense done. Core's default gives the Standard
// Edition where the store's settings have it on.
const v50 = "4214610";
const byDefault = { defaultFoundersAccess: true };
function founder(store, accountId, edition, { chosen } = {}) {
  inBuild(v50, () => {
    const session = openSession(store, accountId);
    if (edition > 0) {
      const raised = setFoundersEdition(session, edition);
      assert.ok(raised.granted, raised.error);
    }
    const tracker = session.profile("profile0");
    if (chosen !== undefined) {
      const questId = findQuestItem(tracker.profile, "foundersquest_chooseherobundle");
      tracker.setItemAttribute(questId, "quest_state", "Completed");
      claimQuestReward({ req: { body: { questId, selectedRewardIndex: chosen } }, session, notifications: [], profileId: "profile0" });
    }
    session.commit();
  });
}
const contents = (profile) => Object.values(profile.items).map(({ templateId, quantity }) => `${templateId.toLowerCase()} ${quantity}`).sort();
const load = (store, accountId, build = v1320) => inBuild(build, () => structuredClone(openSession(store, accountId).profile("profile0").profile));
const read = (store, accountId) => store.read(accountId, "profile0");
const packQuest = "Quest:stwstarterbundle01_getrewards";

test("13.20's founder upgrade: each edition goes up by one, Ultimate gets the pack and 8,000 V-Bucks, once, nothing taken", () => withStore((store) => {
  const cases = [
    { accountId: "default", edition: 0, to: 1, quests: [], pack: 0, mtx: 0 },
    { accountId: "deluxe", edition: 2, to: 3, quests: ["2_3"], pack: 0, mtx: 0 },
    { accountId: "superdeluxe", edition: 3, to: 4, quests: ["3_4"], choice: true, pack: 0, mtx: 0 },
    { accountId: "limited", edition: 4, chosen: 1, to: 5, quests: ["4_5"], bundles: "foundersquest_herobundle_noninja", pack: 0, mtx: 0 },
    { accountId: "ultimate", edition: 5, to: 5, quests: [], pack: 1, mtx: 8000 }
  ];
  for (const { accountId, edition, chosen, to, quests, choice, bundles, pack, mtx } of cases) {
    founder(store, accountId, edition, { chosen });
    // Nothing on 13.00.
    const before = load(store, accountId, v1300);
    assert.equal(foundersEditionOf(before), Math.max(edition, 1), accountId);
    const after = lastLog();
    const upgraded = load(store, accountId);
    assert.equal(foundersEditionOf(upgraded), to, accountId);
    for (const quest of quests) assert.ok(findQuestItem(upgraded, `foundersquest_getrewards_${quest}`), `${accountId} ${quest}`);
    if (choice) assert.ok(findQuestItem(upgraded, "foundersquest_chooseherobundle"));
    if (bundles) assert.ok(findQuestItem(upgraded, bundles));
    assert.equal(amountIn(upgraded, packQuest), pack, accountId);
    assert.equal(amountIn(upgraded, vbucks) - amountIn(before, vbucks), mtx, accountId);
    for (const [itemId, item] of Object.entries(before.items)) {
      assert.ok(upgraded.items[itemId]?.quantity >= item.quantity, `${accountId} keeps ${item.templateId}`);
    }
    assert.equal(logged(after, "founder upgrade").length, edition ? 1 : 0, accountId);
    // Once, whatever build comes next.
    for (const build of [v1320, v1300, v50, v1320]) load(store, accountId, build);
    assert.deepEqual(contents(read(store, accountId)), contents(upgraded), `${accountId}: once`);
    assert.equal(logged(after, "founder upgrade").length, edition ? 1 : 0, accountId);
  }
}, byDefault));

test("a Standard Edition is upgraded only when the account had it before Core's default, which leaves no way to be paid twice", () => {
  // The host gives nobody a founder's pack: a Standard Edition is that account's own.
  withStore((store) => {
    founder(store, "given", 1);
    founder(store, "none", 0);
    assert.equal(foundersEditionOf(load(store, "given")), 2);
    assert.equal(foundersEditionOf(load(store, "none")), 0);
    // An edition given after 13.20 settled the account isn't raised.
    founder(store, "none", 2);
    assert.equal(foundersEditionOf(load(store, "none")), 2);
    // The default switched on later, on an older build, doesn't hide that the Standard Edition was the account's own.
    founder(store, "switched", 1);
    store.settings.defaultFoundersAccess = true;
    const noted = load(store, "switched", v1300);
    assert.ok(noted.coreMigrations.includes("foundersPack"));
    assert.equal(foundersEditionOf(load(store, "switched")), 2);
    assert.equal(foundersEditionOf(load(store, "switched")), 2);
  }, { defaultFoundersAccess: false });
});

test("Limited's upgrade waits for the hero bundle choice, then gives the other three; it is never Ultimate's pack", () => withStore((store) => {
  founder(store, "waiting", 4);
  const after = lastLog();
  const waiting = load(store, "waiting");
  assert.equal(foundersEditionOf(waiting), 4);
  assert.ok(findQuestItem(waiting, "foundersquest_chooseherobundle"), "the choice stays");
  load(store, "waiting");
  assert.equal(logged(after, "waits for its hero bundle").length, 1, "said once");
  // Chosen on an older build; the next 13.20 load upgrades.
  founder(store, "waiting", 4, { chosen: 3 });
  const upgraded = load(store, "waiting");
  assert.equal(foundersEditionOf(upgraded), 5);
  assert.ok(findQuestItem(upgraded, "foundersquest_herobundle_nosoldier"));
  assert.equal(amountIn(upgraded, packQuest), 0);
  assert.deepEqual(contents(load(store, "waiting")), contents(upgraded));

  // Raised to Ultimate by the host while it waited: it was Limited on the day, so nothing more.
  founder(store, "raised", 4);
  load(store, "raised");
  founder(store, "raised", 5);
  const raised = load(store, "raised");
  assert.equal(amountIn(raised, packQuest) + amountIn(raised, vbucks), 0);
  assert.ok(raised.coreMigrations.includes(founderUpgradeMigration));
}, byDefault));

test("an edition bought in the Store tab counts; a purchase page, code or prize on 13.20's data upgrades nobody by itself", () => withStore((store) => {
  founder(store, "buyer", 0);
  const session = openSession(store, "buyer");
  grantRealMoneyOffer(session, findRealMoneyOffer("core_founders_1_3"));
  session.commit();
  const shown = inBuild(v1320, () => onTheServer(() => openSession(store, "buyer").profile("profile0").profile));
  assert.equal(foundersEditionOf(shown), 3);
  assert.equal(foundersEditionOf(load(store, "buyer")), 4);

  // An Ultimate founder who bought the pack already gets the V-Bucks alone; one who was given it isn't sold it.
  founder(store, "owner", 5);
  const bought = openSession(store, "owner");
  grantRealMoneyOffer(bought, findRealMoneyOffer("core_stw_metalteamleader"));
  bought.commit();
  const owner = load(store, "owner");
  assert.deepEqual([amountIn(owner, packQuest), amountIn(owner, vbucks)], [1, 8000]);
  founder(store, "ultimate", 5);
  const sold = (profile) => inBuild(v1320, () => foundersOffers("ultimate", profile).map(({ offerId }) => offerId));
  assert.deepEqual(sold(load(store, "ultimate", v1300)), ["core_stw_metalteamleader"]);
  const ultimate = load(store, "ultimate");
  assert.deepEqual(sold(ultimate), []);
  assert.match(offerBlocked(findRealMoneyOffer("core_stw_metalteamleader"), ultimate), /already has/);
}, byDefault));

test("a stop while the upgrade is being saved leaves the account as it was, and the next load gives it once", () => withStore((store, dir) => {
  founder(store, "stopped", 5);
  // Stopped between writing the upgraded profile's temporary file and putting it in place.
  const rename = fs.renameSync;
  let stopped = 0;
  fs.renameSync = (from, to) => {
    if (fs.readFileSync(from, "utf8").includes(founderUpgradeMigration)) {
      stopped += 1;
      throw new Error("stopped");
    }
    rename(from, to);
  };
  try {
    assert.throws(() => load(store, "stopped"), /stopped/);
  } finally {
    fs.renameSync = rename;
  }
  assert.equal(stopped, 1, "while the upgrade itself was being saved");
  // A new process: nothing in memory.
  const restarted = createProfileStore(dir, byDefault);
  assert.equal(amountIn(read(restarted, "stopped"), vbucks), 0);
  assert.ok(!read(restarted, "stopped").coreMigrations.includes(founderUpgradeMigration));
  const upgraded = load(restarted, "stopped");
  assert.deepEqual([amountIn(upgraded, packQuest), amountIn(upgraded, vbucks)], [1, 8000]);
  assert.deepEqual(contents(load(createProfileStore(dir, byDefault), "stopped")), contents(upgraded));
}, byDefault));

test("an upgrade setFoundersEdition refuses gives nothing and lets the account log in, with one log line and no more writes", () => withStore((store, dir) => {
  founder(store, "refused", 4, { chosen: 1 });
  const before = contents(load(store, "refused", v1300));
  const after = lastLog();
  // Without its target edition the raise is refused, as any other refusal is.
  const taken = foundersEditions.pop();
  try {
    const shown = load(store, "refused");
    assert.deepEqual(contents(shown), before, "nothing half given");
    assert.ok(!shown.coreMigrations.includes(founderUpgradeMigration));
    const file = path.join(dir, "accounts", "refused", "profiles", "profile0.json");
    const kept = [fs.readFileSync(file, "utf8"), fs.statSync(file).mtimeMs];
    for (const build of [v1320, v1320, v1300, v1320]) load(store, "refused", build);
    assert.deepEqual([fs.readFileSync(file, "utf8"), fs.statSync(file).mtimeMs], kept, "not written again");
    assert.equal(logged(after, "gave nothing").length, 1);
  } finally {
    foundersEditions.push(taken);
  }
}, byDefault));

test("over HTTP: logins at once, a restart and older builds, for an Ultimate and a default Standard account", async () => {
  let backend = await startBackend();
  try {
    const [ultimate, standard] = [await userLogin(backend.port, "UltimateTest"), await userLogin(backend.port, "StandardTest")];
    for (const player of [ultimate, standard]) await mcp(backend, player, v1300, "QueryProfile");
    const file = profileFile(backend, ultimate.accountId);
    const profile = saved(backend, ultimate.accountId);
    for (const step of foundersEditions.slice(1)) profile.items[`token-${step.edition}`] = { templateId: step.token, quantity: 1, attributes: {} };
    fs.writeFileSync(file, JSON.stringify(profile));
    const state = (player) => {
      const now = saved(backend, player.accountId);
      return [foundersEditionOf(now), amountIn(now, packQuest), amountIn(now, vbucks)];
    };

    await mcp(backend, ultimate, v1300, "QueryProfile");
    assert.deepEqual(state(ultimate), [5, 0, 0], "nothing on 13.00");
    const answers = await Promise.all([ultimate, ultimate, standard, standard, ultimate].map((player, index) =>
      mcp(backend, player, v1320, "QueryProfile", {}, index % 2 ? "common_core" : "campaign")));
    assert.ok(answers.every(({ status }) => status === 200));
    assert.deepEqual([state(ultimate), state(standard)], [[5, 1, 8000], [1, 0, 0]]);
    backend = await backend.restart();
    await Promise.all([v1320, v1300, v1320].map((build) => mcp(backend, ultimate, build, "QueryProfile")));
    assert.deepEqual([state(ultimate), state(standard)], [[5, 1, 8000], [1, 0, 0]]);

    // Builds that don't know the pack aren't sent its quest; 13.00, whose data has it, is.
    const sent = async (build) => amountIn((await mcp(backend, ultimate, build, "QueryProfile")).body.profileChanges[0].profile, packQuest);
    assert.deepEqual([await sent("13498980"), await sent(v940), await sent(v1300)], [0, 0, 1]);
  } finally {
    backend.close();
  }
});
