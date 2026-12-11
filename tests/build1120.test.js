import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { activeEventFlags, configureEvents, halloween2019, lobbySeason11, lteFortnitemares2019, ltmHyena } from "../src/events/events.js";
import { lootHotfixSection } from "../src/events/contentupdates.js";
import { creativeInventoryTables } from "../src/events/creativeinventory.js";
import { fortnitemares2019Rows } from "../src/events/fortnitemares2019.js";
import { starWarsShipStates } from "../src/events/starwars2019.js";
import { update1120Rows } from "../src/events/update1120.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics, athenaDailyIds, athenaSeason, dailyWeight, getAthenaQuest, seasonLevels } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { advanceAthenaObjectives, athenaQuestLogin, dailyRuntimeOptions, grantAthenaQuest, recordMatchProgress, refreshAthenaDailies, rerollAthenaDaily } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.20 (CL-10297577, Update v11.20, 20 November 2019), Chapter 2 Season 1's fifth build, on its own data
// (gamedata/10297577).
const v1120 = "10297577";
const v1111 = "10082788";
const userAgent1120 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.20-CL-10297577";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("11.20 is CL-10297577 on its own data, Chapter 2 Season 1's Battle Pass and feats as 11.11's", () => {
  assert.equal(versionOf(v1120), "11.20");
  assert.deepEqual(allowedBuildList(["11.20"]), [v1120]);
  assert.equal(dataBuild(v1120), v1120);
  assert.equal(dataBuild(v1111), v1111, "11.11 keeps its own data");
  assert.equal(releasedOn(v1120), Date.UTC(2019, 10, 20));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard, athenaSeason().restedXp]);
  assert.deepEqual(pass(v1120), pass(v1111));
  const feats = (build) => inBuild(build, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual(feats(v1120), feats(v1111));
});

test("11.20's data: 54 cosmetics, the Missions of weeks 6 to 8 at 52,000 XP, Alter Ego's last", () => {
  const now = inBuild(v1120, athenaCosmetics);
  const before = inBuild(v1111, athenaCosmetics);
  const added = Object.keys(now).filter((id) => !before[id]);
  assert.equal(added.length, 54);
  for (const id of ["AthenaCharacter:cid_587_athena_commando_m_devilrock", "AthenaCharacter:cid_615_athena_commando_f_bane", "AthenaCharacter:cid_620_athena_commando_l_bigchuggus",
    "AthenaLoadingScreen:lsid_stw002_stormking", "AthenaMusicPack:musicpack_stw001_starlight"]) assert.ok(added.includes(id), id);
  const xp = (build, quest) => inBuild(build, () => getAthenaQuest(quest).rewards[0].quantity);
  assert.deepEqual([v1111, v1120].map((build) => xp(build, "quest_s11_w06_01")), [14000, 52000]);
  assert.deepEqual([v1111, v1120].map((build) => inBuild(build, () => athenaChallengeBundles().missionbundle_s11_week_07.quests.length)), [1, 11]);
});

test("11.20 keeps 11.11's lobby, intro, Team Rumble, Playground, Creative and Arena; Fortnitemares is over", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1120);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(flags.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(flags.includes(flag), false, flag);
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1120, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "tutorial", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1120) && Number(v1120) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1120), 11);
  assert.deepEqual(buildPlaylists[v1120], buildPlaylists[v1111]);
});

const at = (iso) => new Date(iso);
const season11 = (more = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, ...more });

test("11.20's item shop: its new outfits with their back blings, the Vertex and Harbinger Bundles beside their items", () => {
  const offers = (iso, build) => withConfig(season11(), () => inBuild(build, () => Object.values(itemShopOffers(at(iso), { mode: "history" })).flat()));
  const chuggus = offers("2019-11-22T12:00:00Z", v1120).find(({ templateId }) => /cid_620_/.test(templateId));
  assert.deepEqual([chuggus.title, chuggus.price, chuggus.itemGrants.map(({ templateId }) => templateId)],
    ["Big Chuggus", 1500, ["AthenaCharacter:cid_620_athena_commando_l_bigchuggus", "AthenaBackpack:bid_416_bigchuggus"]]);
  assert.equal(offers("2019-11-22T12:00:00Z", v1111).some(({ templateId }) => /cid_620_/.test(templateId)), false);
  for (const [iso, key, title, size] of [["2019-11-30T12:00:00Z", "speedyred", "Vertex Bundle", 4], ["2019-12-02T12:00:00Z", "valkyrie", "Harbinger Bundle", 3]]) {
    const bundle = offers(iso, v1120).find(({ offerId }) => offerId === `core_br_bundle_${key}`);
    assert.deepEqual([bundle.title, bundle.price, bundle.itemGrants.length], [title, 2000, size]);
    assert.equal(offers(iso, v1111).some(({ offerId }) => offerId === `core_br_bundle_${key}`), false);
  }
});

test("11.20 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles, the world, the friends", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Dungeons1120");
    const headers = { "User-Agent": userAgent1120, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    const active = activeEvents.map(({ eventType }) => eventType);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(active.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(active.includes(flag), false, flag);
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true", "bShowAthenaDailyQuests=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    assert.ok(String((await go("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).body).includes("Shotgun_SemiAuto_Athena_C_Ore_T03;DamageZone_Critical;2"));
    const page = (await go("GET", "/content/api/pages/fortnite-game")).body;
    assert.deepEqual(page.dynamicbackgrounds.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "STWSpecialEventStoreFront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    const [dailyId] = Object.entries(athena.body.profileChanges[0].profile.items).find(([, { templateId }]) => /^quest:quest_s11_daily_/i.test(templateId));
    const reroll = () => go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/FortRerollDailyQuest?profileId=athena&rvn=-1`, { questId: dailyId });
    const rerolled = await reroll();
    assert.equal(rerolled.status, 200);
    assert.ok(/^quest:quest_s11_daily_/i.test(rerolled.body.profileChanges[0].profile.items[rerolled.body.notifications[0].newQuestId].templateId));
    assert.notEqual((await reroll()).status, 200, "once a day");
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    for (const route of [`/friends/api/v1/${player.accountId}/summary`, `/friends/api/v1/${player.accountId}/blocklist`,
      `/friends/api/v1/${player.accountId}/recent/Fortnite`, `/friends/api/v1/${player.accountId}/settings`,
      `/presence/api/v1/Fortnite/${player.accountId}/last-online`]) assert.equal((await go("GET", route)).status, 200, route);
    assert.equal((await go("GET", `/socialban/api/public/v1/${player.accountId}`)).status, 204);
    assert.equal((await go("POST", `/socialban/api/public/v1/${player.accountId}/ban/ack`)).status, 204);
    assert.throws(() => backend.unknownLog(v1120), "no request went unanswered");
  } finally {
    backend.close();
  }
});

test("11.20's hotfix: the Tactical Shotgun's headshots as the Pump's; its loot, Creative's list and the sky are the paks' own", () => {
  const rows = update1120Rows(v1120);
  assert.deepEqual([rows.length, new Set(rows.map(({ value, column }) => `${column} ${value}`))], [5, new Set(["DamageZone_Critical 2"])]);
  for (const build of [v1111, "9901083"]) assert.deepEqual(update1120Rows(build), []);
  withConfig(season11(), () => {
    assert.deepEqual(fortnitemares2019Rows(v1120, at("2019-11-21T00:00:00Z")), []);
    assert.deepEqual(starWarsShipStates(at("2019-11-21T00:00:00Z"), v1120), [], "its paks have no ship");
  });
  assert.deepEqual(creativeInventoryTables(v1120), []);
  const section = lootHotfixSection(new Date(), null, [], rows, v1120);
  assert.ok(section.includes("+DataTable=/Game/Athena/Items/Weapons/AthenaRangedWeapons.AthenaRangedWeapons;RowUpdate;Shotgun_SemiAuto_Athena_SR_Ore_T03;DamageZone_Critical;2"));
});

const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1120-"));
  try {
    const store = createProfileStore(dir);
    return inBuild(build, () => run(openSession(store, "a1120000000000000000000000000001"), store));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const athenaOf = (session) => session.profile("athena");
const dailiesOf = (session) => Object.entries(athenaOf(session).profile.items).filter(([, item]) => /^quest:(quest_s11_daily_|athenadaily)/i.test(item.templateId));
const dailyNames = (session) => dailiesOf(session).map(([, item]) => item.templateId.split(":")[1]);
const statsOf = (session) => athenaOf(session).profile.stats.attributes;
const day = (n, time = "12:00:00") => at(`2026-12-${String(n).padStart(2, "0")}T${time}Z`);
const giveDaily = (session, questId) => {
  refreshAthenaDailies(session, day(1));
  for (const [itemId] of dailiesOf(session)) athenaOf(session).removeItem(itemId);
  return grantAthenaQuest(athenaOf(session), questId);
};

test("11.20's daily challenges: 52 of its own at 12,500 XP, the older ones never, and the Challenges screen's Daily tab on", () => {
  inBuild(v1120, () => {
    const pool = athenaDailyIds().filter((id) => dailyWeight(id) > 0);
    assert.equal(pool.length, 52);
    for (const id of pool) {
      assert.match(id, /^quest_s11_daily_/);
      assert.deepEqual(getAthenaQuest(id).rewards, [{ quantity: 12500, templateId: "AccountResource:athenaseasonalxp" }], id);
    }
  });
  assert.deepEqual(dailyRuntimeOptions(v1120), ["bShowAthenaDailyQuests=true"]);
  for (const build of [v1111, "9603448", "9380822", "3724489"]) assert.deepEqual(dailyRuntimeOptions(build), [], build);
});

test("11.20 deals three daily challenges a day, new ones at midnight UTC, the first login too; 11.11 gives none", () => withSession(v1120, (session) => {
  const held = (now) => {
    refreshAthenaDailies(session, now);
    const names = dailyNames(session);
    assert.equal(new Set(names).size, names.length, "no repeat of one that is held");
    assert.ok(names.every((name) => name.startsWith("quest_s11_daily_")));
    return names;
  };
  const first = held(day(1, "23:59:00"));
  assert.equal(first.length, 3);
  assert.deepEqual(held(day(1, "23:59:59")), first, "once a day");
  const firstIds = dailiesOf(session).map(([itemId]) => itemId);
  assert.equal(held(day(2, "00:00:01")).length, 3);
  assert.ok(firstIds.every((itemId) => !athenaOf(session).profile.items[itemId]), "yesterday's open ones replaced");
  assert.equal(held(day(4)).length, 3, "never a fourth");
  assert.equal(athenaOf(session).profile.stats.attributes.quest_manager.dailyQuestRerolls, 1);
}));

test("An 11.20 board dealt one a day is topped up to three the same day; a collected one still holds its slot", () => withSession(v1120, (session) => {
  refreshAthenaDailies(session, day(1));
  const [[firstId], [secondId]] = dailiesOf(session);
  athenaOf(session).removeItem(firstId);
  athenaOf(session).profile.items[secondId].attributes.quest_state = "Claimed";
  refreshAthenaDailies(session, day(1, "18:00:00"));
  assert.equal(dailiesOf(session).length, 3);
  assert.equal(athenaOf(session).profile.items[secondId].attributes.quest_state, "Claimed");
}));

test("A done 11.20 daily challenge not yet collected keeps its slot the next day", () => withSession(v1120, (session) => {
  refreshAthenaDailies(session, day(1));
  const [[doneId, done]] = dailiesOf(session);
  done.attributes.quest_state = "Completed";
  refreshAthenaDailies(session, day(2));
  assert.equal(dailiesOf(session).length, 3);
  assert.ok(athenaOf(session).profile.items[doneId]);
}));

test("11.11's quest login gives no daily challenge", () => withSession(v1111, (session) => {
  athenaQuestLogin(session);
  assert.deepEqual(dailiesOf(session), []);
}));

test("11.20's daily challenge can be replaced once a day: FortRerollDailyQuest with its item id, the new one's id back", () => withSession(v1120, (session) => {
  refreshAthenaDailies(session, day(1));
  const [[oldId, old], [otherId]] = dailiesOf(session);
  const notifications = [];
  rerollAthenaDaily(session, oldId, notifications);
  assert.equal(dailiesOf(session).length, 3);
  assert.equal(athenaOf(session).profile.items[oldId], undefined);
  const [{ type, primary, newQuestId }] = notifications;
  assert.deepEqual([type, primary], ["dailyQuestReroll", true]);
  const replacement = athenaOf(session).profile.items[newQuestId];
  assert.ok(replacement && replacement.templateId !== old.templateId && replacement.attributes.quest_state === "Active");
  assert.equal(statsOf(session).quest_manager.dailyQuestRerolls, 0);
  assert.throws(() => rerollAthenaDaily(session, otherId, []), /rerolls left today/);
  assert.throws(() => rerollAthenaDaily(session, newQuestId, []), /rerolls left today/);
  refreshAthenaDailies(session, day(3));
  assert.equal(statsOf(session).quest_manager.dailyQuestRerolls, 1);
  rerollAthenaDaily(session, dailiesOf(session)[0][0], []);
  assert.equal(dailiesOf(session).length, 3);
}));

test("11.20's daily challenge moves with the match, pays its XP when done and leaves its place the next day", () => withSession(v1120, (session) => {
  const itemId = giveDaily(session, "quest_s11_daily_catchfish");
  const item = () => athenaOf(session).profile.items[itemId];
  const before = statsOf(session).xp ?? 0;
  const level = statsOf(session).level ?? 1;
  advanceAthenaObjectives(session, [{ statName: "Quest_S11_Daily_CatchFish", count: 3 }]);
  assert.deepEqual([item().attributes.completion_quest_s11_daily_catchfish, item().attributes.quest_state], [3, "Active"]);
  assert.equal(statsOf(session).xp ?? 0, before);
  advanceAthenaObjectives(session, [{ statName: "Quest_S11_Daily_CatchFish", count: 9 }]);
  assert.deepEqual([item().attributes.completion_quest_s11_daily_catchfish, item().attributes.quest_state], [7, "Claimed"]);
  const total = () => inBuild(v1120, () => (seasonLevels().find((row) => row.level === statsOf(session).level)?.xpTotal ?? 0) + statsOf(session).xp);
  assert.equal(total() - before, 12500, `12,500 XP from level ${level}`);
  advanceAthenaObjectives(session, [{ statName: "Quest_S11_Daily_CatchFish", count: 7 }]);
  assert.equal(total() - before, 12500, "once");
  assert.throws(() => rerollAthenaDaily(session, itemId, []), /No open daily challenge/);
  refreshAthenaDailies(session, day(1, "20:00:00"));
  assert.ok(item(), "shown as done for the rest of the day");
  refreshAthenaDailies(session, day(2));
  assert.equal(item(), undefined);
  assert.equal(dailiesOf(session).length, 3);
}));

test("11.20's daily challenges the match's result counts: matches played, placements, eliminations", () => withSession(v1120, (session) => {
  const run = (questId, results) => {
    const itemId = giveDaily(session, questId);
    for (const result of results) recordMatchProgress(session, 2, { place: 50, kills: 0, maxTeamSize: 1, ...result });
    return athenaOf(session).profile.items[itemId].attributes;
  };
  assert.equal(run("quest_s11_daily_playmatches", [{}, {}]).completion_quest_s11_daily_playmatches, 2);
  assert.equal(run("quest_s11_daily_playmatches", [{}, {}, {}]).quest_state, "Claimed");
  assert.equal(run("quest_s11_daily_placement_soloduo", [{ place: 11 }, { place: 3, maxTeamSize: 4 }]).quest_state, "Active");
  assert.equal(run("quest_s11_daily_placement_soloduo", [{ place: 10 }]).quest_state, "Claimed");
  assert.equal(run("quest_s11_daily_elim", [{ kills: 2 }, { kills: 2 }]).completion_quest_s11_daily_elim, 4);
  // The row has no place in its condition in this build's data (AthenaObjectiveStatTable).
  assert.equal(run("quest_s11_daily_placement_solosquad", [{ place: 40 }]).quest_state, "Claimed");
}));

test("An account that plays 10.40 and 11.20 has each season's daily challenges, day and reroll apart", () => withSession("9380822", (session, store) => {
  refreshAthenaDailies(session, day(1));
  const old = dailyNames(session);
  assert.ok(old.length === 1 && old[0].startsWith("athenadaily"));
  rerollAthenaDaily(session, dailiesOf(session)[0][0], []);
  const kept = dailyNames(session);
  inBuild(v1120, () => {
    refreshAthenaDailies(session, day(1));
    const own = dailyNames(session);
    assert.ok(own.length === 3 && own.every((name) => name.startsWith("quest_s11_daily_")), "its own the same day, the other's aside");
    assert.equal(statsOf(session).quest_manager.dailyQuestRerolls, 1);
  });
  refreshAthenaDailies(session, day(1, "20:00:00"));
  assert.ok(dailyNames(session).includes(kept[0]));
  assert.equal(statsOf(session).quest_manager.dailyQuestRerolls, 0);
}));
