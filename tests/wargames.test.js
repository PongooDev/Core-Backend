import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { cramSession2018, cramSession2020 } from "../src/events/cramsession2018.js";
import { activeEventFlags, configureEvents, isEventActive } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { refreshWargamesDailies, wargameBadgeRewards, wargames, wargames2020, wargamesDailyQuests, wargamesFlag, wargamesGlobals } from "../src/events/wargames.js";
import { grantBadgeRewards } from "../src/profiles/badges.js";
import { advanceObjective, grant } from "../src/profiles/progress.js";
import { grantQuest, questIdOf } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { worldInfo } from "../src/world/theaters.js";

// Save the World's Wargames (9.00, CL-6337466, PongooDev/CoreV2#655): the event's flag and hotfix switch, its quests, the
// Daily Challenge slots by unlocked zone, and the simulation's rewards.
const v900 = "6337466";
const v851 = "6165369";
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-wargames-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "wargamer")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const questIds = (session) => Object.values(session.profile("profile0").profile.items).map(questIdOf).filter(Boolean);
const wargamesQuestIds = (session) => questIds(session).filter((id) => /^wargames?_/.test(id));
const dailies = (session) => questIds(session).filter((id) => id.startsWith("wargames_dailyquest_")).sort();
function claim(session, questId) {
  const tracker = session.profile("profile0");
  const itemId = grantQuest(tracker, questId);
  tracker.profile.items[itemId].attributes.quest_state = "Claimed";
}

test("9.00 runs Wargames: EventFlag.Outpost and the hotfix's bEnableIronCity; 8.51 neither", () => {
  assert.ok(inBuild(v900, () => activeEventFlags()).includes(wargamesFlag));
  assert.ok(inBuild(v900, () => isEventActive(wargames)));
  assert.deepEqual(wargamesGlobals(v900), ["bEnableIronCity=true"]);
  assert.ok(!inBuild(v851, () => activeEventFlags()).includes(wargamesFlag));
  assert.deepEqual(wargamesGlobals(v851), []);
  assert.deepEqual(eventCard("wargames").flags, [wargamesFlag]);
});

test("9.00's quest login gives the Boot Camp, simulation, challenge and visibility quests, without Pods", () => {
  withSession(v900, (session) => {
    clientQuestLogin({ session, notifications: [], profileId: "profile0" });
    const held = wargamesQuestIds(session);
    for (const id of ["wargame_quest_firstopen", "wargames_quest_play_wargame", "wargames_quest_play_challenge", "wargames_quest_host_wargames",
      "wargames_quest_assist_wargames", "wargames_quest_wargame_tornado", "wargames_quest_wargame_lava", "wargames_quest_wargame_anomaly",
      "wargames_quest_wargame_generators", "wargames_quest_challenge_fog", "wargames_quest_challenge_swarm", "wargames_visibilityquest_wargame_tornado",
      "wargames_visibilityquest_challenge_headgames"]) {
      assert.ok(held.includes(id), id);
    }
    assert.equal(held.filter((id) => id.startsWith("wargames_visibilityquest_")).length, 13, "4 simulations and 9 challenges");
    assert.equal(held.filter((id) => id.includes("pods")).length, 0, "Pods isn't in 9.00's shipped IronCityWargameTagList");
    assert.equal(held.filter((id) => id.endsWith("_repeatable")).length, 0, "the repeatables come from the Boot Camp's rewards");
    assert.deepEqual(dailies(session), [], "no zone's first Storm Shield Defense done yet");
  });
  withSession(v851, (session) => {
    clientQuestLogin({ session, notifications: [], profileId: "profile0" });
    assert.deepEqual(wargamesQuestIds(session), []);
  });
});

test("9.00+: the quest login gives the storm shield computer's two first-time messages, once, and opening its tab ends one", () => {
  const firstOpen = (session) => Object.values(session.profile("profile0").profile.items).filter((item) => /^outpostquest_firstopen_/.test(questIdOf(item) ?? ""));
  const login = (session) => clientQuestLogin({ session, notifications: [], profileId: "profile0" });
  for (const build of [v900, "9380822", "13498980", "13777676", "13884634"]) {
    withSession(build, (session) => {
      login(session);
      assert.deepEqual(firstOpen(session).map(questIdOf).sort(), ["outpostquest_firstopen_endless", "outpostquest_firstopen_ssd"], build);
      assert.ok(firstOpen(session).every((item) => item.attributes.quest_state === "Active"), build);
      // BP_PlayerControllerOutpost ServerUpdateFirstOpen's SendCustomStatEvent.
      advanceObjective(session, "complete_ssd_firstopen", 1);
      login(session);
      const states = Object.fromEntries(firstOpen(session).map((item) => [questIdOf(item), item.attributes.quest_state]));
      assert.equal(Object.keys(states).length, 2, build);
      assert.notEqual(states.outpostquest_firstopen_ssd, "Active", build);
      assert.equal(states.outpostquest_firstopen_endless, "Active", build);
    });
  }
  withSession(v851, (session) => {
    login(session);
    assert.deepEqual(firstOpen(session), []);
  });
});

test("a Daily Challenge a day for each zone whose first Storm Shield Defense is done, up to 4, replaced the next day", () => {
  withSession(v900, (session) => {
    const day1 = new Date("2019-05-10T12:00:00.000Z");
    claim(session, "outpostquest_t1_l1");
    refreshWargamesDailies(session, day1);
    assert.equal(dailies(session).length, 1);
    assert.match(dailies(session)[0], /^wargames_dailyquest_(anomaly|generators|lava|tornado)_with_[a-z]+_stonewood$/);
    const first = dailies(session);
    refreshWargamesDailies(session, new Date("2019-05-10T20:00:00.000Z"));
    assert.deepEqual(dailies(session), first, "the same day keeps the day's daily");
    // A zone unlocked later in the day gets its slot then.
    for (const theater of [2, 3, 4]) claim(session, `outpostquest_t${theater}_l1`);
    refreshWargamesDailies(session, new Date("2019-05-10T21:00:00.000Z"));
    assert.equal(dailies(session).length, 4);
    assert.ok(dailies(session).includes(first[0]));
    assert.deepEqual(dailies(session).map((id) => id.split("_").pop()).sort(), ["canny", "plankerton", "stonewood", "twine"]);
    // The next UTC day draws four new ones in place of the day before's.
    refreshWargamesDailies(session, new Date("2019-05-11T00:30:00.000Z"));
    assert.equal(dailies(session).length, 4);
    assert.ok(dailies(session).every((id) => !id.includes("pods")));
    assert.equal(session.profile("profile0").profile.coreWargamesDay, "2019-05-11");
  });
});

// Season 12's replay set so that the real clock stands at a day of Epic's season.
const onSeason12 = (day, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.round((Date.parse(day) - Date.parse("2020-02-20")) / dayMs);
  configureItemShop({ mode: "fnbr", seasonStarts: { 12: new Date((Math.floor(Date.now() / dayMs) - days) * dayMs).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};

test("Season 12's Wargames: two more simulations a week to Double Trouble, until the Dungeons on 12.30", () => {
  const added = (build, day) => onSeason12(day, () => inBuild(build, () => eventQuests().flatMap((id) => /^wargames_quest_wargame_([a-z]+)$/.exec(id)?.[1] ?? [])
    .filter((name) => !["anomaly", "generators", "lava", "tornado"].includes(name)).sort()));
  assert.deepEqual(added("11556442", "2020-02-21"), []);
  assert.deepEqual(added("11556442", "2020-02-27"), ["meteor", "pods"]);
  assert.deepEqual(added("11883027", "2020-03-05"), ["meteor", "pods", "saucer", "tiki"]);
  assert.equal(added("12353830", "2020-03-19").length, 8);
  assert.ok(added("12624643", "2020-04-02").includes("riotcity"));
  onSeason12("2020-02-21", () => inBuild("11556442", () => {
    assert.ok(isEventActive(wargames2020) && !isEventActive(wargames), "not Season 9's, whose llamas it would sell");
    assert.equal(wargamesDailyQuests("canny").length, 12);
    assert.deepEqual(wargamesGlobals("11556442"), ["bEnableIronCity=true"]);
  }));
  onSeason12("2020-04-04", () => inBuild("12624643", () => assert.ok(!activeEventFlags().includes(wargamesFlag))));
  onSeason12("2020-04-02", () => inBuild("12837456", () => assert.ok(!activeEventFlags().includes(wargamesFlag))));
});

test("12.30's Wargames quests pay the season's tickets while the event runs, and nothing after", () => {
  const tickets = (day) => onSeason12(day, () => withSession("12624643", (session) => grant(session, "EventDependentItem:edi_wargames_eventcurrency", 100)
    .map(({ templateId, quantity }) => [templateId, quantity])));
  assert.deepEqual(tickets("2020-04-02"), [["AccountResource:eventcurrency_adventure", 100]]);
  assert.deepEqual(tickets("2020-04-05"), []);
});

test("Cram Session's second run, 12.21 to 4 April: the four quest lines, and Mini-Boss alerts with tickets and no V-Bucks", () => {
  const lines = ["autumnquest_explorezones_1", "autumnquest_killhusks_1", "autumnquest_safes_1", "autumnquest_treasurechests_1"];
  const given = (build, day) => onSeason12(day, () => inBuild(build, () => eventQuests().filter((id) => /^(autumn|generic)quest_/.test(id)).sort()));
  assert.deepEqual(given("12353830", "2020-03-20"), lines);
  assert.deepEqual(given("12624643", "2020-04-02"), lines);
  for (const [build, day] of [["11883027", "2020-03-05"], ["12624643", "2020-04-05"], ["12837456", "2020-04-02"]]) assert.deepEqual(given(build, day), [], build);
  const items = (day) => onSeason12(day, () => inBuild("12624643", () => worldInfo().missionAlerts.flatMap(({ availableMissionAlerts }) => availableMissionAlerts)
    .filter(({ categoryName }) => categoryName === "MiniBossCategory").flatMap(({ missionAlertRewards }) => missionAlertRewards.items.map(({ itemType }) => itemType))));
  assert.ok(items("2020-04-02").includes("AccountResource:eventcurrency_adventure"));
  assert.ok(!items("2020-04-02").some((id) => id.includes("zcp_mtx_") || id.includes("eventcurrency_scaling")));
  assert.ok(items("2020-04-05").some((id) => id.includes("zcp_mtx_")), "the season's own Mini-Boss alerts are back");
  onSeason12("2020-03-20", () => inBuild("12353830", () => assert.ok(isEventActive(cramSession2020) && !isEventActive(cramSession2018))));
});

test("a simulation's badge gives its zone's Wargames Rewards pack, the challenge's badge one more", () => {
  assert.deepEqual(wargameBadgeRewards([{ templateId: "WorldItem:IronCityMissionBadge03", count: 1 }]), [{ templateId: "CardPack:zcp_ironcity_t01", quantity: 1 }]);
  assert.deepEqual(wargameBadgeRewards([{ templateId: "WorldItem:IronCityMissionBadge12", count: 1 }, { templateId: "WorldItem:IronCityChallengeBadge", count: 1 }]),
    [{ templateId: "CardPack:zcp_ironcity_t03", quantity: 2 }]);
  assert.deepEqual(wargameBadgeRewards([{ templateId: "WorldItem:IronCityMissionBadge25", count: 1 }]), [{ templateId: "CardPack:zcp_ironcity_t04", quantity: 1 }]);
  assert.deepEqual(wargameBadgeRewards([{ templateId: "WorldItem:IronCityChallengeBadge", count: 1 }]), [], "no simulation badge, no zone");
  withSession(v900, (session) => {
    const granted = grantBadgeRewards(session, [{ templateId: "WorldItem:IronCityMissionBadge07", count: 1 }]);
    assert.deepEqual(granted.map(({ templateId, quantity }) => [templateId.toLowerCase(), quantity]), [["cardpack:zcp_ironcity_t02", 1]]);
  });
});

test("the Wargames packs: each simulation's banner, and each zone's rewards", () => {
  inBuild(v900, () => {
    for (const [simulation, banner] of [["tornado", "WargamesTornado"], ["lava", "WargamesLava"], ["anomaly", "WargamesAnomaly"], ["generators", "WargamesGenerators"]]) {
      assert.deepEqual(rollContents(`CardPack:cardpack_wargames_banner_${simulation}`), [{ templateId: `HomebaseBannerIcon:${banner}`, quantity: 1 }]);
    }
    assert.deepEqual(rollContents("CardPack:zcp_ironcity_t01"), [{ templateId: "AccountResource:heroxp", quantity: 200 }]);
    assert.deepEqual(rollContents("CardPack:zcp_ironcity_t04").map(({ templateId }) => templateId),
      ["AccountResource:reagent_alteration_upgrade_vr", "AccountResource:reagent_alteration_upgrade_sr"]);
  });
});
