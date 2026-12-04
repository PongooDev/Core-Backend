import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { activeEventFlags, configureEvents, halloween2019, lobbySeason11, lteFortnitemares2019, ltmHyena } from "../src/events/events.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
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
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    assert.equal((await go("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).status, 200);
    const page = (await go("GET", "/content/api/pages/fortnite-game")).body;
    assert.deepEqual(page.dynamicbackgrounds.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "STWSpecialEventStoreFront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    for (const route of [`/friends/api/v1/${player.accountId}/summary`, `/friends/api/v1/${player.accountId}/blocklist`,
      `/friends/api/v1/${player.accountId}/recent/Fortnite`, `/friends/api/v1/${player.accountId}/settings`,
      `/presence/api/v1/Fortnite/${player.accountId}/last-online`]) assert.equal((await go("GET", route)).status, 200, route);
    assert.throws(() => backend.unknownLog(v1120), "no request went unanswered");
  } finally {
    backend.close();
  }
});
