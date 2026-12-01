import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { activeEventFlags, configureEvents, lobbySeason10, lobbySeason11 } from "../src/events/events.js";
import { ltms } from "../src/events/ltms.js";
import { athenaCosmetics, athenaSeason, seasonLevels } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { addSeasonXp, athenaQuestLogin, maxSeasonLevel, seasonRewardFunctions } from "../src/profiles/athena.js";
import { buyTiers } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { hasSeasonHistory } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.00 (Update v11.00, 15 October 2019), Chapter 2 Season 1: CL-9603448 on its own data (gamedata/9603448) and
// CL-9562734, whose paks Core has no copy of, on it.
const v1100 = "9603448";
const v1100Early = "9562734";
const v1040 = "9380822";
const userAgent1100 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.00-CL-9603448";
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1100-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1100000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("11.00 is CL-9603448 on its own data, CL-9562734 on it, Chapter 2 Season 1's XP-only Battle Pass", () => {
  assert.equal(versionOf(v1100), "11.00");
  assert.equal(versionOf(v1100Early), "11.00");
  assert.deepEqual(allowedBuildList(["11.00"]).sort(), [v1100Early, v1100]);
  assert.equal(dataBuild(v1100), v1100);
  assert.equal(dataBuild(v1100Early), v1100, "CL-9562734 plays on CL-9603448's data, not 10.40's");
  assert.equal(dataBuild(v1040), v1040, "10.40 keeps its own data");
  assert.equal(releasedOn(v1100), Date.UTC(2019, 9, 15));
  assert.equal(seasonName(11), "Chapter 2 Season 1 (11.00)");
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1100, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels, season.numSeasonLevels], [11, "BRSeason11", 100, 100]);
  assert.equal(season.xpOnlySeason, true);
  assert.deepEqual(season.seasonRewards, [], "no Battle Stars");
  assert.equal(season.battlePassOfferId, "571D433C47E98F020EF099894CAF3B6A");
  assert.equal(season.battlePassLevelOfferId, "70DBDA11425B10AF7A005D82DB54BC59");
  assert.deepEqual(season.restedXp, { dailyGrant: 0, maxAccrue: 55540, multiplier: 3.75 });
  assert.deepEqual([season.punchCard.xp[4], season.punchCard.restedXp[0]], [{ punch: 5, value: 4000 }, { punch: 1, value: 2777 }]);
  assert.equal(inBuild(v1040, athenaSeason).xpOnlySeason, undefined, "10.40's season is as it was");
  assert.ok(hasSeasonHistory(11));
});

test("11.00's cosmetics: the Battle Pass's Turk and Journey and Fusion, which 10.40 hasn't", () => {
  const season = inBuild(v1100, athenaSeason);
  const tier = (level) => season.bookPaidRewards.find((entry) => entry.level === level).rewards.map(({ templateId }) => templateId.toLowerCase());
  const tierOne = tier(1);
  assert.ok(tierOne.includes("challengebundleschedule:season11_alterego_schedule"), JSON.stringify(tierOne));
  const cosmetics = inBuild(v1100, athenaCosmetics);
  const outfits = tierOne.filter((id) => id.startsWith("athenacharacter:"));
  assert.equal(outfits.length, 2);
  for (const id of outfits) {
    const key = Object.keys(cosmetics).find((name) => name.toLowerCase() === id);
    assert.ok(key, id);
    assert.equal(Object.hasOwn(inBuild(v1040, athenaCosmetics), key), false, `${id} is new in 11.00`);
  }
  assert.ok(tier(100).includes("challengebundleschedule:season11_unfused_schedule"));
});

test("11.00's season levels go on past 100 on the extended curve, the tier follows the level up to 100", () => {
  const levels = inBuild(v1100, seasonLevels);
  assert.deepEqual(levels.slice(0, 2).map(({ level, xpToNextLevel, xpTotal }) => [level, xpToNextLevel, xpTotal]), [[1, 10000, 0], [2, 20000, 10000]]);
  const hundred = levels.find(({ level }) => level === 100);
  assert.deepEqual([hundred.xpToNextLevel, hundred.xpTotal], [50000, 7640000]);
  assert.equal(inBuild(v1100, maxSeasonLevel), 1000);
  assert.equal(inBuild(v1040, maxSeasonLevel), 100, "10.40 stops at 100");
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    const stats = () => session.profile("athena").profile.stats.attributes;
    assert.deepEqual([stats().season_num, stats().rested_xp, stats().xp_overflow], [11, 0, 0]);
    addSeasonXp(session, 35000);
    assert.deepEqual([stats().level, stats().xp, stats().book_level, stats().book_xp], [3, 5000, 3, 5000]);
    addSeasonXp(session, 7640000);
    assert.deepEqual([stats().level, stats().xp, stats().book_level, stats().book_xp], [100, 35000, 100, 0]);
  });
  withSession(v1100, (session) => {
    athenaQuestLogin(session);
    addSeasonXp(session, 15000);
    buyTiers(session, 2, seasonRewardFunctions());
    const { level, xp, book_level: tier } = session.profile("athena").profile.stats.attributes;
    assert.deepEqual([level, xp, tier], [4, 5000, 4], "a level bought is a season level, its XP kept");
  });
  withSession(v1040, (session) => {
    athenaQuestLogin(session);
    const { season_num: season, rested_xp: rested } = session.profile("athena").profile.stats.attributes;
    assert.deepEqual([season, rested], [10, undefined], "10.40 has no rested XP");
  });
});

test("11.00's Battle Pass offers: the pass on AthenaSeason11's own BattlePassOfferId, levels on its BattlePassLevelOfferID", () => {
  const offers = inBuild(v1100, () => battlePassOffers());
  assert.deepEqual(offers.map(({ offerId, battlePass, storefront }) => [offerId, battlePass, storefront]), [
    ["571D433C47E98F020EF099894CAF3B6A", "pass", "BRSeason11"],
    ["core_br_season11_battlebundle", "bundle", "BRSeason11"],
    ["70DBDA11425B10AF7A005D82DB54BC59", "tier", "BRSeason11"]
  ]);
  assert.equal(inBuild(v1040, () => battlePassOffers())[0].offerId, "core_br_season10_battlepass", "10.40's pass is as it was");
});

test("11.00's lobby: EventFlag.LobbySeason11 and the season11 stage, Team Rumble, Playground and Creative", () => {
  configureEvents({ mode: "auto" });
  try {
    for (const build of [v1100, v1100Early]) {
      const flags = activeEventFlags(build);
      assert.ok(flags.includes(lobbySeason11), JSON.stringify(flags));
      assert.equal(flags.includes(lobbySeason10), false);
    }
    assert.equal(activeEventFlags(v1040).includes(lobbySeason11), false);
  } finally {
    configureEvents(null);
  }
  assert.deepEqual(dynamicBackgroundsFor(v1100).backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
  assert.equal(dynamicBackgroundsFor(v1040).backgrounds.backgrounds[0].stage, "seasonx");
  const on = (id, build) => {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    return Number(first) <= Number(build) && Number(build) <= Number(last);
  };
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative"]) assert.ok(on(id, v1100) && on(id, v1100Early), id);
  assert.equal(on("teamRumbleSeasonX", v1100), false);
  assert.equal(on("teamRumbleSeason11", v1040), false);
});

test("11.00 answers its login: the timeline, the content page, the catalog and the athena profile", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ChapterTwo1100");
    const headers = { "User-Agent": userAgent1100, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const timeline = await go("GET", "/fortnite/api/calendar/v1/timeline");
    assert.equal(timeline.status, 200);
    const { state, activeEvents } = timeline.body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    assert.ok(activeEvents.some(({ eventType }) => eventType === lobbySeason11));
    const page = await go("GET", "/content/api/pages/fortnite-game");
    assert.equal(page.status, 200);
    assert.equal(page.body.dynamicbackgrounds.backgrounds.backgrounds[0].stage, "season11");
    const catalog = await go("GET", "/fortnite/api/storefront/v2/catalog");
    assert.equal(catalog.status, 200);
    const names = catalog.body.storefronts.map(({ name }) => name);
    assert.ok(names.includes("BRSeason11") && names.includes("BRDailyStorefront") && names.includes("BRWeeklyStorefront"), JSON.stringify(names));
    const login = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(login.status, 200);
    const { attributes } = login.body.profileChanges[0].profile.stats;
    assert.deepEqual([attributes.season_num, attributes.level, attributes.book_level, attributes.rested_xp], [11, 1, 1, 0]);
    const items = Object.values(login.body.profileChanges[0].profile.items).map(({ templateId }) => templateId.toLowerCase());
    assert.ok(items.includes("challengebundleschedule:season11_mission_schedule"), JSON.stringify(items));
    assert.throws(() => backend.unknownLog(v1100), "no request went unanswered");
  } finally {
    backend.close();
  }
});
