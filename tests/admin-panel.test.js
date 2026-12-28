import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { clientToken, get, post, requestToken, startBackend, userLogin } from "./helpers.js";
import { botSkills } from "../src/stats/mmr.js";

const admin = (backend, path, body) => (body === undefined ? get(backend.port, `/admin/api${path}`) : post(backend.port, `/admin/api${path}`, undefined, body));
const profileOf = async (backend, player) => (await post(backend.port,
  `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=profile0&rvn=-1`, player.token, {})).body.profileChanges[0].profile;
const total = (profile, prefix) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase().startsWith(prefix.toLowerCase()))
  .reduce((sum, item) => sum + item.quantity, 0);

test("the panel searches accounts and edits balances, level, items, quests and storm shields", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PanelPlayer");
    await userLogin(backend.port, "SomeoneElse");
    await profileOf(backend, player);

    const found = (await admin(backend, "/accounts?search=panel")).body;
    assert.deepEqual(found.map((account) => account.displayName), ["PanelPlayer"]);

    // V-Bucks over several stacks become exactly the amount asked for.
    await admin(backend, `/accounts/${player.accountId}/grant`, { templateId: "Currency:mtxpurchased", quantity: 300 });
    let details = (await admin(backend, `/accounts/${player.accountId}/currency`, { key: "vbucks", quantity: 2500 })).body;
    assert.equal(details.currencies.find((currency) => currency.key === "vbucks").quantity, 2500);
    assert.equal(total(await profileOf(backend, player), "Currency:mtx"), 2500);
    details = (await admin(backend, `/accounts/${player.accountId}/currency`, { key: "skillPoints", quantity: 40 })).body;
    assert.equal(details.currencies.find((currency) => currency.key === "skillPoints").quantity, 40);
    assert.equal((await admin(backend, `/accounts/${player.accountId}/currency`, { key: "nope", quantity: 1 })).status, 400);

    details = (await admin(backend, `/accounts/${player.accountId}/level`, { level: 12 })).body;
    assert.deepEqual([details.level, details.xp, details.xpForLevel], [12, 0, 1000000]);
    assert.equal((await profileOf(backend, player)).stats.attributes.level, 12);
    assert.equal((await admin(backend, `/accounts/${player.accountId}/level`, { level: 9999 })).status, 400);

    // Items: give, level and count, remove.
    details = (await admin(backend, `/accounts/${player.accountId}/grant`, { templateId: "Hero:hid_commando_007_r_t01", quantity: 1 })).body;
    const hero = details.items.find((item) => item.templateId === "Hero:hid_commando_007_r_t01");
    assert.deepEqual([hero.name, hero.category, hero.rarity], ["Support Specialist Hawk", "heroes", "r"]);
    assert.equal((await admin(backend, `/accounts/${player.accountId}/items/update`, { profileId: "profile0", itemId: hero.itemId, level: 20 })).status, 400, "past the hero's max level");
    details = (await admin(backend, `/accounts/${player.accountId}/items/update`, { profileId: "profile0", itemId: hero.itemId, level: 5 })).body;
    assert.equal(details.items.find((item) => item.itemId === hero.itemId).level, 5);
    details = (await admin(backend, `/accounts/${player.accountId}/items/remove`, { profileId: "profile0", itemId: hero.itemId })).body;
    assert.equal(details.items.some((item) => item.itemId === hero.itemId), false);

    // Quests: complete and claim through the panel.
    details = (await admin(backend, `/accounts/${player.accountId}/grant`, { templateId: "Quest:outpostquest_t1_l2", quantity: 1 })).body;
    const quest = details.quests.find((entry) => entry.questId === "outpostquest_t1_l2");
    assert.equal(quest.state, "Active");
    details = (await admin(backend, `/accounts/${player.accountId}/quests`, { itemId: quest.itemId, action: "claim" })).body;
    assert.equal(details.quests.find((entry) => entry.itemId === quest.itemId).state, "Claimed");

    // Storm shields and today's quotas.
    details = (await admin(backend, `/accounts/${player.accountId}/storm-shield`, { templateId: "Outpost:outpostcore_pve_02", level: 4 })).body;
    assert.equal(details.stormShields.find((shield) => shield.templateId === "Outpost:outpostcore_pve_02").level, 4);
    assert.equal((await admin(backend, `/accounts/${player.accountId}/storm-shield`, { templateId: "Outpost:outpostcore_pve_02", level: 11 })).status, 400);
    details = (await admin(backend, `/accounts/${player.accountId}/mission-alerts/reset`, {})).body;
    assert.equal(details.missionAlerts.remaining, 3);
    details = (await admin(backend, `/accounts/${player.accountId}/rest-xp/refill`, {})).body;
    assert.equal(details.restXp.value, details.restXp.max);

    const catalog = (await admin(backend, "/catalog?search=hawk&category=heroes")).body;
    assert.ok(catalog.items.some((item) => item.templateId === "Hero:hid_commando_007_r_t01"));
    assert.ok(catalog.categories.some(([key]) => key === "vouchers"));
  } finally {
    backend.close();
  }
});

// Core-Backend #216: every quest the account holds, the tutorial's and the claimed ones too, by the game's name, with the
// date it was completed.
test("the panel lists every quest, the tutorial's and the claimed ones, by the game's name", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "QuestLister");
    await profileOf(backend, player);
    let details = (await admin(backend, `/accounts/${player.accountId}/grant`, { templateId: "Quest:outpostquest_t1_l2", quantity: 1 })).body;
    const tutorial = details.quests.filter((entry) => entry.tutorial);
    assert.ok(tutorial.length, "the tutorial's quests are listed");
    assert.ok(tutorial.every((entry) => entry.type === "Onboarding"));
    assert.equal(details.quests[0].tutorial, true, "tutorial quests first");
    const quest = details.quests.find((entry) => entry.questId === "outpostquest_t1_l2");
    assert.equal(quest.name, "Homebase Storm Shield Defense 2");
    assert.equal(quest.state, "Active");
    details = (await admin(backend, `/accounts/${player.accountId}/quests`, { itemId: quest.itemId, action: "claim" })).body;
    const claimed = details.quests.find((entry) => entry.itemId === quest.itemId);
    assert.equal(claimed.state, "Claimed");
    assert.ok(Math.abs(Date.parse(claimed.stateChanged) - Date.now()) < 60000, "claimed just now");
    // Skipping the tutorial keeps its quests, now done.
    details = (await admin(backend, `/accounts/${player.accountId}/skip-tutorial`, {})).body;
    assert.ok(details.quests.filter((entry) => entry.tutorial).every((entry) => ["Completed", "Claimed"].includes(entry.state)));
    assert.ok(details.quests.some((entry) => entry.questId === "homebaseonboarding" && entry.name === "(Hidden) Onboarding"));
  } finally {
    await backend.close();
  }
});

test("kick, ban, reset and delete control an account's access and progress", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Troublemaker");
    await profileOf(backend, player);
    await admin(backend, `/accounts/${player.accountId}/currency`, { key: "vbucks", quantity: 999 });

    await admin(backend, `/accounts/${player.accountId}/kick`, {});
    assert.equal((await get(backend.port, "/fortnite/api/game/v2/world/info", player.token)).status, 401, "kicked tokens stop working");

    const banned = (await admin(backend, `/accounts/${player.accountId}/ban`, { reason: "griefing" })).body;
    assert.equal(banned.banned.reason, "griefing");
    const refused = await requestToken(backend.port, { grant_type: "password", username: "Troublemaker", password: "x" });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.account.account_not_active");
    assert.match(refused.body.errorMessage, /griefing/);
    await admin(backend, `/accounts/${player.accountId}/unban`, {});
    const again = await userLogin(backend.port, "Troublemaker");
    assert.equal(again.accountId, player.accountId);

    // A reset starts the chosen profiles over.
    assert.equal((await admin(backend, `/accounts/${player.accountId}/reset`, { profiles: ["nope"] })).status, 400);
    await admin(backend, `/accounts/${player.accountId}/reset`, { profiles: ["profile0"] });
    const fresh = await userLogin(backend.port, "Troublemaker");
    assert.equal(total(await profileOf(backend, fresh), "Currency:mtx"), 0);

    // "all" takes the Battle Royale profile too.
    await post(backend.port, `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, fresh.token, {});
    assert.ok((await admin(backend, `/accounts/${player.accountId}`)).body.profiles.includes("athena"));
    const wiped = await admin(backend, `/accounts/${player.accountId}/reset`, { profiles: "all" });
    assert.deepEqual([wiped.status, wiped.body.profiles], [200, []]);

    // One player's damaged file leaves the dashboard and the player list open, and "all" makes the player whole again.
    const file = path.join(backend.dataDir, "accounts", player.accountId, "profiles", "profile0.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "\0".repeat(64));
    assert.equal((await admin(backend, "/overview")).status, 200);
    const listed = await admin(backend, "/accounts");
    assert.equal(listed.status, 200);
    assert.match(listed.body.find((account) => account.id === player.accountId).damaged, /profile0\.json is damaged/);
    assert.equal((await admin(backend, `/accounts/${player.accountId}/reset`, { profiles: "all" })).status, 200);
    assert.equal((await admin(backend, "/accounts")).body.find((account) => account.id === player.accountId).damaged, undefined);

    assert.equal((await admin(backend, `/accounts/${player.accountId}/delete`, { confirm: "wrong" })).status, 400);
    assert.equal((await admin(backend, `/accounts/${player.accountId}/delete`, { confirm: "Troublemaker" })).status, 200);
    assert.equal((await admin(backend, `/accounts/${player.accountId}`)).status, 404);
    const reborn = await userLogin(backend.port, "Troublemaker");
    assert.notEqual(reborn.accountId, player.accountId);
  } finally {
    backend.close();
  }
});

test("the panel shows the server: overview, game sessions to end, logs and unanswered requests", async () => {
  const backend = await startBackend();
  try {
    const server = await clientToken(backend.port);
    const { body: session } = await post(backend.port, "/fortnite/api/matchmaking/session", server, {
      ownerName: "CoreServer1", serverName: "CoreServer1", serverPort: 7777, maxPublicPlayers: 4, buildUniqueId: "595160781",
      attributes: { GAMEMODE_s: "FORTEMPTY", REGION_s: "NA", BEACONPORT_i: 15000 }
    });
    await get(backend.port, "/fortnite/api/does-not-exist");

    const overview = (await admin(backend, "/overview")).body;
    assert.equal(overview.sessions.length, 1);
    assert.equal(typeof overview.version, "string");
    assert.ok(overview.uptimeSeconds >= 0);

    const sessions = (await admin(backend, "/sessions")).body;
    assert.deepEqual(sessions.map(({ id, gameMode }) => ({ id, gameMode })), [{ id: session.id, gameMode: "FORTEMPTY" }]);
    assert.equal((await admin(backend, `/sessions/${session.id}/end`, {})).status, 200);
    assert.deepEqual((await admin(backend, "/sessions")).body, []);

    const logs = (await admin(backend, "/logs")).body;
    assert.ok(logs.some((line) => line.category === "Matchmaking" && line.message.includes(session.id)));
    const after = logs[logs.length - 1].seq;
    assert.ok((await admin(backend, `/logs?after=${after}`)).body.every((line) => line.seq > after));

    const unknown = (await admin(backend, "/unknown")).body;
    assert.ok(unknown.some((entry) => entry.path === "/fortnite/api/does-not-exist"));
    // The newest 100 of every build's file, the last lines of each, past a line cut short by a crash.
    for (const [build, second] of [["3807424", 0], ["4039451", 1]]) {
      fs.writeFileSync(path.join(backend.dataDir, "logs", "unknown", `${build}.jsonl`), `${Array.from({ length: 150 }, (_, index) => JSON.stringify({ kind: "route", build,
        time: new Date(Date.UTC(2099, 0, 1, 0, 0, index * 2 + second)).toISOString(), method: "GET", path: `/${index}` })).join("\n")}\n{"kind":"rou\n`);
    }
    const newest = (await admin(backend, "/unknown")).body;
    assert.deepEqual(newest.map(({ build, path: asked }) => `${build}${asked}`),
      Array.from({ length: 100 }, (_, index) => `${index % 2 ? "3807424" : "4039451"}/${149 - Math.floor(index / 2)}`));

    const page = await get(backend.port, "/admin");
    assert.match(page.body, /Core Admin/);
    assert.match(page.body, /href="#\/shop" data-view="shop"/);
    assert.match(page.body, /shop: showShop/);
  } finally {
    backend.close();
  }
});

test("the panel's sidebar width is kept from 64 to 420 pixels, refuses anything but a number, and null puts it back", async () => {
  const backend = await startBackend();
  try {
    assert.equal((await admin(backend, "/settings")).body.sidebarWidth, 240);
    assert.equal((await admin(backend, "/settings", { sidebarWidth: 200.6 })).body.sidebarWidth, 201);
    assert.equal((await admin(backend, "/settings", { sidebarWidth: 10 })).body.sidebarWidth, 64);
    assert.equal((await admin(backend, "/settings", { sidebarWidth: 9000 })).body.sidebarWidth, 420);
    for (const sidebarWidth of ["abc", "300", true, {}, []]) {
      assert.equal((await admin(backend, "/settings", { sidebarWidth })).status, 400, JSON.stringify(sidebarWidth));
    }
    assert.equal((await admin(backend, "/settings")).body.sidebarWidth, 420);
    assert.equal((await admin(backend, "/settings", { sidebarWidth: null })).body.sidebarWidth, 240);
  } finally {
    backend.close();
  }
});

test("the panel sidebar organizes navigation into groups with Season dropdown and collapses cleanly", async () => {
  const backend = await startBackend();
  try {
    const page = await get(backend.port, "/admin");
    const body = page.body;
    assert.match(body, /<div class="nav-group-title">Overview<\/div>/);
    assert.match(body, /<div class="nav-group-title">Players &amp; Community<\/div>/);
    assert.match(body, /<div class="nav-group-title">Game Operations<\/div>/);
    assert.match(body, /<div class="nav-group-title">Season:<\/div>/);
    assert.match(body, /<div class="nav-group-title">System &amp; Config<\/div>/);
    assert.match(body, /id="sidebar-season-select"/);
    assert.match(body, /<option value="1">Season 1<\/option>/);
    assert.match(body, /<option value="5">Season 5<\/option>/);
    assert.match(body, /initSidebarSeasonSelect/);
    assert.match(body, /syncSeasonDropdown/);
    assert.match(body, /html\[data-sidebar-collapsed="true"\] nav\.nav \.season-select-wrapper/);
  } finally {
    backend.close();
  }
});

test("Phase 3: Unified Season Workspace and Challenges view integration", async () => {
  const backend = await startBackend();
  try {
    const page = await get(backend.port, "/admin");
    const body = page.body;
    assert.match(body, /href="#\/challenges" data-view="challenges"/);
    assert.match(body, /href="#\/codes" data-view="codes"/);
    assert.match(body, /showCodes/);
    assert.match(body, /codes: showCodes/);
    assert.match(body, /showSeasons/);
    assert.match(body, /showChallenges/);
    assert.match(body, /challenges: showChallenges/);
    assert.match(body, /seasons: showSeasons/);
    assert.match(body, /Season Workspace/);
    assert.match(body, /const seasonBreadcrumb = \([^)]*\) => document\.createDocumentFragment\(\);/);
    const passScript = body.slice(body.indexOf("async function showSeasonPass"), body.indexOf("async function showBattlePass"));
    assert.ok(!passScript.includes("weeklyChallengesPanel"));
    assert.ok(!passScript.includes("brokenChallengesPanel"));
    const challengesScript = body.slice(body.indexOf("async function showChallenges"), body.indexOf("async function showSeasons"));
    assert.ok(!challengesScript.includes("🏆"));
    assert.ok(!challengesScript.includes("⭐"));
    const mmScript = body.slice(body.indexOf("async function showMatchmaking"), body.indexOf("async function showFriends"));
    assert.ok(!mmScript.includes("Every mode, by season"));
    assert.match(mmScript, /grid-template-columns:repeat\(auto-fill,\s*minmax\(min\(260px,\s*100%\),\s*1fr\)\)/);
    assert.match(mmScript, /\$\{availableCount\}\/\$\{totalSelected\}/);
    assert.match(mmScript, /Queue:\s*\$\{queueStatus\}/);
  } finally {
    backend.close();
  }
});

test("the reorganised panel keeps each LTM's original dates, the sidebar's season for them, Season 2's challenges and a link to the Season Workspace", async () => {
  const backend = await startBackend();
  try {
    const body = (await get(backend.port, "/admin")).body;
    assert.match(body, /href="#\/seasons" data-view="seasons"/);
    const mmScript = body.slice(body.indexOf("async function showMatchmaking"), body.indexOf("async function showFriends"));
    assert.match(mmScript, /let ltmSeason = seasonOf\(state\.activeSeason\)\.id;/);
    assert.match(mmScript, /state\.onActiveSeason = \(season\) =>/);
    assert.match(mmScript, /Original dates \(Season \$\{datesSeason\}\)/);
    assert.match(mmScript, /'s new mode: always on there/);
    const challengesScript = body.slice(body.indexOf("async function showChallenges"), body.indexOf("async function showSeasons"));
    assert.match(challengesScript, /\/admin\/api\/battlepass\/overview\?season=2/);
  } finally {
    backend.close();
  }
});

// The Dashboard's Essentials and the search (owner, 2026-12-20): the most used settings on the first screen, each on its own
// page's route, and a search that jumps to any setting.
test("the Dashboard's Essentials use each setting's own route, and the search finds the player bots", async () => {
  const backend = await startBackend();
  try {
    const body = (await get(backend.port, "/admin")).body;
    assert.match(body, /id="find-open"[^>]*aria-keyshortcuts="Control\+K \/"/);
    const dashboard = body.slice(body.indexOf("async function showDashboard"), body.indexOf("/* ---------- players ---------- */"));
    assert.match(dashboard, /essentialsPanel\(essentials, overview\)/);
    const essentials = body.slice(body.indexOf("async function loadEssentials"), body.indexOf("/* ---------- routing ---------- */"));
    for (const route of ["/admin/api/matchmaking/overview", "/admin/api/settings", "/admin/api/network"]) assert.ok(essentials.includes(`api("${route}")`), route);
    assert.match(essentials, /"\/admin\/api\/matchmaking\/config", \{ bots: \{ forcePlayerAIs: on \} \}/);
    assert.match(essentials, /"\/admin\/api\/matchmaking\/config", \{ bots: \{ count: value \} \}/);
    assert.match(essentials, /"\/admin\/api\/settings", \{ requirePassword: on \}/);
    assert.match(essentials, /"\/admin\/api\/network", \{ remoteAccess: on \}/);
    // Bot skill (Chapter 2): the same four choices on the Dashboard and first on the rules subtab.
    assert.match(essentials, /"\/admin\/api\/matchmaking\/config", \{ bots: \{ skill: value \} \}/);
    assert.match(body, /\[sectionBotSkill, sectionLimits, /);
    for (const value of Object.keys(botSkills)) assert.match(body, new RegExp(`\\["${value}", "${botSkills[value]}", "`));
    // The bots card the search and the Essentials jump to, on the subtab that now names it.
    const mmScript = body.slice(body.indexOf("async function showMatchmaking"), body.indexOf("async function showFriends"));
    assert.match(mmScript, /"data-find": "bots"/);
    assert.match(mmScript, /\["rules", "Player Bots & Server Rules"\]/);
    const find = body.slice(body.indexOf("const findIndex = ["), body.indexOf("function findMatches"));
    assert.match(find, /title: "Player bots \(Force player AIs\)", find: "bots", top: true, keys: "bots bot ai ais/);

    // A partial bots body from the Essentials changes only that field (settings/store.js botsValue).
    await admin(backend, "/matchmaking/config", { bots: { count: 30, level: 7 } });
    const res = await admin(backend, "/matchmaking/config", { bots: { forcePlayerAIs: true } });
    assert.deepEqual([res.body.bots.forcePlayerAIs, res.body.bots.count, res.body.bots.level], [true, 30, 7]);
    assert.equal((await admin(backend, "/matchmaking/overview")).body.bots.forcePlayerAIs, true);
  } finally {
    backend.close();
  }
});

test("player Creative tab spreads island cards and does not stringify HTMLElement array", async () => {
  const backend = await startBackend();
  try {
    const body = (await get(backend.port, "/admin")).body;
    assert.match(body, /\.\.\.player\.islands\.map\(islandCard\)/);
    assert.doesNotMatch(body, /holder\.replaceChildren\([^)]*player\.islands\.map\(islandCard\)\)/);
  } finally {
    backend.close();
  }
});

