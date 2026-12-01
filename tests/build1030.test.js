import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { mysteryCalendarEvent, oakCalendarEvent, urgentMission6CalendarEvent, urgentMission7CalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockSlab, configureEvents, lobbySeason10, s10Mystery, s10Oak, season10Phase2, urgentMission1, urgentMission6,
  urgentMission7 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hitTheRoadEventQuests, hitTheRoadWeekNow } from "../src/events/hittheroad.js";
import { longRoadHomeEventQuests } from "../src/events/longroadhome.js";
import { hasLtm, isHeldLtm } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { mystery1030States, mysterySchedule, pandora1020States, riftZonesStates, urgentMissionsStates } from "../src/events/seasonx.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { styleSchedules } from "../src/profiles/challenges.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { contentPage, dynamicBackgroundsFor, lobbyFor } from "../src/services/content/pages.js";
import { findRealMoneyOffer, isOffered } from "../src/store/currency.js";
import { storefronts } from "../src/store/catalog.js";
import { eventStorefront } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 10.30 (CL-8569414, Update v10.30, 11 September 2019) on its own data (gamedata/8569414): the Summer Slurp
// Urgent Missions, A Meteoric Rise for Battle Pass owners, the Block's 10.30 builds, the dynamic backgrounds' Season X
// lobby, Penny's and Cloaked Star's second Hit the Road weeks, Field Agent Rio, the P-1000 Challenges, the social ban
// service, and the Season X shop's later cosmetics.
const v1030 = "8569414";
const v1020 = "8456527";
const userAgent1030 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.30-CL-8569414";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const seasonX = { mode: "auto", seasonStarts: { 10: "2019-08-01" } };
const typesOf = (states) => states[0]?.events.map(({ eventType }) => eventType) ?? [];
const entries = (now, name) => storefronts(null, now).find((storefront) => storefront.name === name).catalogEntries
  .map((entry) => [entry.itemGrants[0].templateId, entry.prices[0].finalPrice]);

test("10.30 is CL-8569414 on its own data, Season X's Battle Pass as 10.20's", () => {
  assert.equal(versionOf(v1030), "10.30");
  assert.deepEqual(allowedBuildList(["10.30"]), [v1030]);
  assert.equal(dataBuild(v1030), v1030);
  assert.equal(dataBuild(v1020), v1020, "10.20 keeps its own data");
  assert.equal(releasedOn(v1030), Date.UTC(2019, 8, 11));
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1030, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [10, "BRSeason10", 100]);
  assert.deepEqual(season.bookPaidRewards, inBuild(v1020, athenaSeason).bookPaidRewards, "AthenaSeason10's tiers are 10.20's");
});

test("10.30's cosmetics: Guaco, Sizzle Sgt., The Scientist and P-1000; 10.20 has none of them", () => {
  for (const [id, name] of [["AthenaCharacter:cid_538_athena_commando_m_taco", "Guaco"],
    ["AthenaCharacter:cid_536_athena_commando_f_durrburgerworker", "Sizzle Sgt."],
    ["AthenaCharacter:cid_540_athena_commando_m_meteormanremix", null], ["AthenaCharacter:cid_534_athena_commando_m_peelymech", null]]) {
    const cosmetic = inBuild(v1030, athenaCosmetics)[id];
    assert.ok(cosmetic, id);
    if (name) assert.equal(cosmetic.name.trim(), name, id);
    assert.equal(inBuild(v1020, athenaCosmetics)[id], undefined, id);
  }
});

test("10.30's Urgent Missions: 10.20's six and Summer Slurp from 12 to 18 September", () => {
  inBuild(v1030, () => {
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week07.eventName, urgentMission7);
    assert.deepEqual(athenaChallengeBundles().questbundle_br_s10_daily_week07.quests.map(({ unlockValue }) => unlockValue ?? 0), [0, 1, 2, 3, 4, 5, 6]);
  });
  assert.equal(inBuild(v1020, athenaChallengeSchedules).schedule_br_s10_daily_week07, undefined);
  withConfig(seasonX, () => {
    const types = (iso, build = v1030) => typesOf(inBuild(build, () => urgentMissionsStates(at(iso))));
    assert.deepEqual(types("2019-08-02T12:00:00Z"), [urgentMission1, "CalendarEvent_Season10_UrgentMission_1"]);
    assert.deepEqual(types("2019-09-08T12:00:00Z"), [urgentMission6, urgentMission6CalendarEvent]);
    assert.deepEqual(types("2019-09-12T12:00:00Z"), [urgentMission7, urgentMission7CalendarEvent], "The Return ends as Summer Slurp starts");
    assert.deepEqual(types("2019-09-18T23:00:00Z"), [urgentMission7, urgentMission7CalendarEvent]);
    assert.deepEqual(types("2019-09-19T12:00:00Z"), []);
    assert.deepEqual(types("2019-09-12T12:00:00Z", v1020), [], "10.20 as it was");
    assert.equal(inBuild(v1030, () => eventDaysOf(urgentMission7, at("2019-09-15T12:00:00Z"))), 3);
  });
  assert.deepEqual(season4Flag(urgentMission7).builds, [8569414, 9380822]);
  assert.deepEqual(season4Flag(urgentMission1).builds, [7658179, 9380822]);
  assert.deepEqual(eventCard("urgentMissions1030").ranges, [[8569414, 8569414]]);
  assert.deepEqual(eventCard("urgentMissions1020").ranges, [[8456527, 8456527]]);
});

test("10.30's A Meteoric Rise: from 14 September, given at the quest login to Battle Pass owners only", () => {
  inBuild(v1030, () => {
    const schedule = athenaChallengeSchedules()[mysterySchedule];
    assert.equal(schedule.eventName, s10Mystery);
    const bundle = athenaChallengeBundles().missionbundle_s10_mystery;
    assert.equal(bundle.quests.length, 7);
    assert.equal(bundle.completionSteps.at(-1).rewards[0].templateId, "AthenaCharacter:cid_540_athena_commando_m_meteormanremix");
  });
  withConfig(seasonX, () => {
    const types = (iso, build = v1030) => typesOf(inBuild(build, () => mystery1030States(at(iso))));
    assert.deepEqual(types("2019-09-13T12:00:00Z"), []);
    assert.deepEqual(types("2019-09-14T12:00:00Z"), [s10Mystery, mysteryCalendarEvent]);
    assert.deepEqual(types("2019-10-12T12:00:00Z"), [s10Mystery, mysteryCalendarEvent]);
    assert.deepEqual(types("2019-09-14T12:00:00Z", v1020), [], "10.20 hasn't it");
  });
  assert.deepEqual(eventCard("mystery1030").ranges, [[8569414, 9380822]]);

  // The replay's lap stands at 20 September today.
  const start = new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-mystery1030-"));
  try {
    const login = (accountId, battlePass) => withConfig({ mode: "auto", seasonStarts: { 10: start } }, () => inBuild(v1030, () => {
      const session = openSession(createProfileStore(dir), accountId);
      session.profile("athena").profile.stats.attributes.book_purchased = battlePass;
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
    }));
    assert.ok(login("a0300000000000000000000000000001", true).includes(`challengebundleschedule:${mysterySchedule}`));
    assert.equal(login("a0300000000000000000000000000002", false).includes(`challengebundleschedule:${mysterySchedule}`), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("10.30 keeps the Welcome to Pandora Challenges on their dates", () => {
  withConfig(seasonX, () => {
    const types = (iso) => typesOf(inBuild(v1030, () => pandora1020States(at(iso))));
    assert.deepEqual(types("2019-08-28T12:00:00Z"), [s10Oak, oakCalendarEvent]);
    assert.deepEqual(types("2019-09-11T12:00:00Z"), []);
  });
  assert.deepEqual(season4Flag(s10Oak).builds, [8456527, 9380822]);
});

test("10.30's lobby: Season X's flag, and the stage from the dynamic backgrounds section instead of the lobby one", () => {
  assert.ok(activeEventFlags(v1030).includes(lobbySeason10));
  assert.equal(lobbyFor(v1030), null);
  assert.equal(lobbyFor(v1020)?.stage, "seasonx", "10.20 keeps its lobby section");
  assert.equal(dynamicBackgroundsFor(v1020), null);
  const section = dynamicBackgroundsFor(v1030);
  assert.deepEqual(section.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "seasonx"], ["vault", "seasonx"]]);
  assert.ok(section.lastModified);
  const page = contentPage(undefined, undefined, v1030);
  assert.ok(page.dynamicbackgrounds);
  assert.equal(page.lobby, undefined);
  assert.equal(contentPage(undefined, undefined, v1020).dynamicbackgrounds, undefined);
});

test("10.30's map: only the floating island (the lab's stages are the map's own, the rocket isn't dated)", () => {
  withConfig(seasonX, () => {
    // BP_NewIslandScripting reads RBFI: Season 6's floating island on its loop from 3 September (10.40's work).
    assert.deepEqual(typesOf(inBuild(v1030, () => riftZonesStates(at("2019-09-20T12:00:00Z")))), ["RBFI"]);
    assert.deepEqual(typesOf(inBuild(v1030, () => riftZonesStates(at("2019-09-01T12:00:00Z")))), []);
  });
});

test("10.30's Block: Seventeen Hundred, then Athena Temple from 18 September", () => {
  assert.equal(blockEventOf(v1030)?.id, "block1030");
  assert.equal(blockEventOf(v1020)?.id, "block1020");
  withConfig(seasonX, () => {
    for (const [day, slab] of [["08-01", 1], ["09-17", 1], ["09-18", 2], ["10-10", 2]]) {
      assert.deepEqual(typesOf(inBuild(v1030, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
});

test("10.30's modes: 10.20's run on and its held playlists are 10.20's", () => {
  for (const id of ["teamRumbleSeasonX", "creative", "playgroundV2", "arsenalSeasonX", "swordFightSeasonXSquads", "swordFightSeasonXDuos"]) {
    assert.equal(hasLtm(id, v1030), true, id);
  }
  assert.equal(isHeldLtm("fiftyFiftySeason9", v1030), true);
  assert.deepEqual(buildPlaylists[v1030], buildPlaylists[v1020]);
});

test("the Season X shop gives 10.30 its later cosmetics, and 10.20 only its own", () => {
  const config = { mode: "fnbr", seasonStarts: { 10: "2019-08-01" } };
  const ids = (build, iso) => {
    const offers = inBuild(build, () => itemShopOffers(at(iso), config));
    return [...offers.BRWeeklyStorefront, ...offers.BRDailyStorefront].map(({ templateId }) => templateId);
  };
  // 12 September 2019's shop (the wiki's) had Guaco.
  const guaco = "AthenaCharacter:cid_538_athena_commando_m_taco";
  assert.ok(ids(v1030, "2019-09-12T10:00:00Z").includes(guaco), JSON.stringify(ids(v1030, "2019-09-12T10:00:00Z")));
  assert.equal(ids(v1020, "2019-09-12T10:00:00Z").includes(guaco), false);
});

test("10.30 offers The Red Strike Pack, both of its cosmetics in its data", () => {
  const redStrike = findRealMoneyOffer("core_starter_br_s10");
  assert.equal(inBuild(v1030, () => isOffered(redStrike)), true);
  assert.equal(inBuild(v1030, () => isOffered(findRealMoneyOffer("core_starter_br_s9"))), false);
});

test("P-1000's style challenges go to its owners", () => {
  assert.equal(styleSchedules.bundleschedule_styles_peelymech, "AthenaCharacter:cid_534_athena_commando_m_peelymech");
  assert.equal(inBuild(v1030, athenaChallengeSchedules).bundleschedule_styles_peelymech.category, "ChallengeCategory.Style");
});

test("Save the World on 10.30: Penny's and Cloaked Star's second runs in weeks 7 and 8, Limited Edition's three runs, Field Agent Rio", () => {
  withConfig(seasonX, () => {
    inBuild(v1030, () => {
      assert.equal(hitTheRoadWeekNow(at("2019-09-13T12:00:00Z")).phase, 7);
      assert.ok(hitTheRoadEventQuests(at("2019-09-13T12:00:00Z")).includes("maydayquest_2019_complete_penny2"));
      assert.ok(hitTheRoadEventQuests(at("2019-09-20T12:00:00Z")).includes("maydayquest_2019_complete_cloakedstar2"));
      assert.equal(getQuest("maydayquest_2019_strangelands").objectives[0].count, 3);
      assert.deepEqual(longRoadHomeEventQuests(), ["s10_landmark_quest_a1"]);
      assert.ok(entries(at("2019-09-13T12:00:00Z"), eventStorefront).some(([templateId, price]) => templateId === "Hero:hid_outlander_myth03_sr_t01" && price === 3200));
    });
    inBuild(v1020, () => {
      assert.equal(hitTheRoadEventQuests(at("2019-09-13T12:00:00Z")).includes("maydayquest_2019_complete_penny2"), false, "10.20's data hasn't it");
      assert.equal(getQuest("maydayquest_2019_strangelands").objectives[0].count, 1);
      assert.ok(!entries(at("2019-09-13T12:00:00Z"), eventStorefront).some(([templateId]) => templateId === "Hero:hid_outlander_myth03_sr_t01"));
    });
  });
  assert.ok(activeEventFlags(v1030).includes(season10Phase2));
  assert.deepEqual(eventCard("hitTheRoad").ranges, [[7658179, 9380822]]);
});

test("10.30 answers the social ban service: no ban", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SocialBan1030");
    const headers = { "User-Agent": userAgent1030, Authorization: `bearer ${player.token}` };
    const ban = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers,
      path: `/socialban/api/public/v1/${player.accountId}/ban` });
    assert.equal(ban.status, 204);
  } finally {
    await backend.close();
  }
});

test("10.30 answers a timeline and a content page with Season X's lobby", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonX1030");
    const headers = { "User-Agent": userAgent1030, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason10), JSON.stringify(names));
    const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game", headers });
    assert.equal(page.status, 200);
    assert.equal(page.body.dynamicbackgrounds?.backgrounds.backgrounds[0].stage, "seasonx");
  } finally {
    await backend.close();
  }
});
