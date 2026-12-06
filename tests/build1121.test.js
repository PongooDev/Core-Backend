import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { galileoStates } from "../src/events/galileo2019.js";
import { activeEventFlags, configureEvents, galileoPosters, galileoRisky, halloween2019, lobbySeason11, lteFortnitemares2019, ltmHyena } from "../src/events/events.js";
import { update1120Rows } from "../src/events/update1120.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics, athenaDailyIds, athenaSeason, dailyWeight, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { dailyRuntimeOptions } from "../src/profiles/athena.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.21 (CL-10481509, Update v11.21, 4 December 2019), Chapter 2 Season 1's last build, on its own data
// (gamedata/10481509).
const v1121 = "10481509";
const v1120 = "10297577";
const userAgent1121 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.21-CL-10481509";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("11.21 is CL-10481509 on its own data, Chapter 2 Season 1's Battle Pass, feats and dailies as 11.20's", () => {
  assert.equal(versionOf(v1121), "11.21");
  assert.deepEqual(allowedBuildList(["11.21"]), [v1121]);
  assert.equal(dataBuild(v1121), v1121);
  assert.equal(dataBuild(v1120), v1120, "11.20 keeps its own data");
  assert.equal(releasedOn(v1121), Date.UTC(2019, 11, 4));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard, athenaSeason().restedXp]);
  assert.deepEqual(pass(v1121), pass(v1120));
  const dailies = (build) => inBuild(build, () => athenaDailyIds().filter((id) => dailyWeight(id) > 0));
  assert.deepEqual(dailies(v1121), dailies(v1120));
  assert.deepEqual(dailyRuntimeOptions(v1121), ["bShowAthenaDailyQuests=true"]);
});

test("11.21's data: no new cosmetic, Ruby's second style, 15 Missions for the Mission feat", () => {
  const now = inBuild(v1121, athenaCosmetics);
  const before = inBuild(v1120, athenaCosmetics);
  assert.deepEqual(Object.keys(now).filter((id) => !before[id]), []);
  const ruby = "AthenaCharacter:cid_310_athena_commando_f_streetgoth";
  assert.equal(before[ruby].variants, undefined);
  assert.ok(now[ruby].variants?.length > 0, "Ruby has styles on 11.21");
  const count = (build) => inBuild(build, () => getAthenaQuest("feat_season11_completeallmissions").objectives[0].count);
  assert.deepEqual([v1120, v1121].map(count), [9, 15]);
  const feats = (build) => inBuild(build, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual(feats(v1121), feats(v1120));
});

test("11.21 keeps 11.20's lobby, intro, Door to Darkness, Team Rumble, Playground, Creative, tutorial and Arena", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1121);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(flags.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(flags.includes(flag), false, flag);
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1121, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "tutorial", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1121) && Number(v1121) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1121), 11);
  assert.deepEqual(buildPlaylists[v1121], buildPlaylists[v1120]);
});

test("11.21's paks keep the Tactical Shotgun's 2.25 headshots, so Update v11.20's hotfix row stays on it", () => {
  assert.deepEqual(update1120Rows(v1121), update1120Rows(v1120));
  assert.equal(update1120Rows(v1121).length, 5);
});

test("11.21 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles, the world", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "RiskyReels1121");
    const headers = { "User-Agent": userAgent1121, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    const active = activeEvents.map(({ eventType }) => eventType);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(active.includes(flag), flag);
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true", "bShowAthenaDailyQuests=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    assert.ok(String((await go("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).body).includes("Shotgun_SemiAuto_Athena_C_Ore_T03;DamageZone_Critical;2"));
    const page = (await go("GET", "/content/api/pages/fortnite-game")).body;
    assert.deepEqual(page.dynamicbackgrounds.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    assert.throws(() => backend.unknownLog(v1121), "no request went unanswered");
  } finally {
    backend.close();
  }
});

const at = (iso) => new Date(iso);
const season11 = (dated = {}, more = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, datedFlags: sanitizeDatedFlags(dated), ...more });

test("The Risky Reels works on 11.21: one stage at a time from 4 December 2019, the posters from the 7th, by the admin's times or not at all", () => {
  const on = (iso, config, build = v1121) => withConfig(config, () => (galileoStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  assert.deepEqual(galileoRisky, ["GalRisky_001", "GalRisky_002", "GalRisky_003"], "BP_CalendarDynamicPOISelect's keys");
  assert.equal(galileoPosters, "GALP", "Apollo_Galileo_Wall_Poster's CalendarEventName");
  assert.deepEqual(on("2019-12-04T13:59:00Z", season11()), []);
  assert.deepEqual(on("2019-12-04T14:00:00Z", season11()), ["GalRisky_001"]);
  assert.deepEqual(on("2019-12-06T14:00:00Z", season11()), ["GalRisky_002"]);
  assert.deepEqual(on("2019-12-07T15:00:00Z", season11()), ["GALP", "GalRisky_002"]);
  assert.deepEqual(on("2019-12-08T15:00:00Z", season11()), ["GALP", "GalRisky_003"]);
  assert.deepEqual(on("2019-12-08T15:00:00Z", season11(), v1120), [], "11.20's paks have none of it");
  assert.deepEqual(on("2019-12-08T15:00:00Z", season11({ galileo1121: { mode: "off" } })), []);
  const custom = season11({ galileo1121: { mode: "custom", schedule: [{ step: "dig", startAt: "2026-12-04T10:00:00.000Z", endAt: null }] } });
  assert.deepEqual([on("2026-12-04T09:59:00Z", custom), on("2026-12-04T10:00:00Z", custom)], [[], ["GalRisky_003"]]);
});
