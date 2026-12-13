import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { birthday2019EventQuests } from "../src/events/birthday2019.js";
import { birthday941CalendarEvent, birthday941FlagsNow, birthday941States } from "../src/events/birthday941.js";
import { battleBusEvents, battleBusGroupOf } from "../src/events/battlebus.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { activeEventFlags, anniversary2019BR, birthdayBattleBus2nd, blockSlab, configureEvents, jetpackFlag, lobbySeason9, lteS9Overtime, ltm14DaysOfSummer, ltmMash,
  worldCupBattleBus } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { jetpack940States } from "../src/events/jetpack940.js";
import { hasLtm } from "../src/events/ltms.js";
import { overtime941CalendarEvent, overtime941Day, overtime941FlagsNow, overtime941States } from "../src/events/overtime941.js";
import { season4Flag } from "../src/events/season4flags.js";
import { season9Phase1, season9Phase2 } from "../src/events/talesofbeyond.js";
import { wargamesFlag } from "../src/events/wargames.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { advanceAthenaObjectives, athenaQuestLogin, grantAthenaQuest, seasonRewardFunctions, setUpAthena } from "../src/profiles/athena.js";
import { addBookXp, buildOfSeason, buyBattlePass, buyTiers } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { storefronts } from "../src/store/catalog.js";
import { weeklyStorefront } from "../src/store/eventstore.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 9.41 (CL-7609292, Update v9.41, 23 July 2019), Season 9's last build, on its own data (gamedata/7609292): the
// Season 9 Overtime Challenges, the 2nd Birthday and the World Cup and birthday Battle Buses (events/battlebus.js), 9.40's Block, Save the World's
// Pulsar 9000. (The Final Showdown's calendar, 9.40's and 9.41's, is events/finalshowdown.js's, with its own test file.)
const v941 = "7609292";
const v940 = "7315705";
const v930 = "7095426";
const userAgent941 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-9.41-CL-7609292";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const season9 = { mode: "auto", seasonStarts: { 9: "2019-05-09" } };
const typesOf = (states) => states[0]?.events.map(({ eventType }) => eventType) ?? [];

test("9.41 is known as 9.41 on its own data, Season 9's newest", () => {
  assert.equal(versionOf(v941), "9.41");
  assert.equal(allowedBuildList(["9.41"]).join(), v941);
  assert.equal(dataBuild(v941), v941);
  assert.equal(dataBuild(v940), v940, "9.40 keeps its own data");
  assert.equal(dataBuild("7700000"), v941);
  assert.equal(releasedOn(v941), Date.UTC(2019, 6, 23));
  assert.equal(buildOfSeason(9), v941);
  assert.equal(seasonName(9), "Season 9 (9.00 – 9.41)");
  const season = inBuild(v941, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [9, "BRSeason9", 100]);
});

test("9.41's data is 9.40's but the Neon Lines quests, which count the daily challenge token as it comes (Acquire)", () => {
  assert.deepEqual(Object.keys(inBuild(v941, athenaCosmetics)), Object.keys(inBuild(v940, athenaCosmetics)));
  const objective = (build) => inBuild(build, () => getAthenaQuest("quest_br_neonlines_complete_daily_challenges_04").objectives[0]);
  assert.deepEqual([objective(v941).itemEvent, objective(v941).count], ["Acquire", 7]);
  assert.equal(objective(v940).itemEvent, "HasAccumulatedItem");
});

test("Season 9's events and modes run on to 9.41; the Jetpack is 9.40's", () => {
  const flags = activeEventFlags(v941);
  for (const flag of [lobbySeason9, wargamesFlag, season9Phase1, season9Phase2]) assert.ok(flags.includes(flag), flag);
  for (const flag of [lteS9Overtime, anniversary2019BR, birthdayBattleBus2nd, worldCupBattleBus, jetpackFlag]) {
    assert.equal(flags.includes(flag), false, `${flag}: only by its dates`);
  }
  for (const id of ["season9Lobby", "wargames", "talesOfBeyond"]) assert.deepEqual(eventCard(id).ranges, [[6337466, 7609292]], id);
  assert.deepEqual(season4Flag(ltmMash).builds, [6922310, 7609292]);
  assert.deepEqual(season4Flag(ltm14DaysOfSummer).builds, [7095426, 7609292]);
  assert.deepEqual(season4Flag(jetpackFlag).builds, [7315705, 7315705]);
  withConfig(season9, () => {
    assert.deepEqual(inBuild(v941, () => jetpack940States(at("2019-07-21T12:00:00Z"))), [], "vaulted again with Update v9.41");
  });
  for (const id of ["fiftyFiftySeason9", "teamRumbleSeason9", "hordeRush", "arenaSolo", "tournamentS9Solo", "creative", "useWithCareDuos"]) {
    assert.equal(hasLtm(id, v941), true, id);
  }
  assert.equal(hasLtm("teamSplashdown", v941), false);
  assert.deepEqual(buildPlaylists[v941], buildPlaylists[v940]);
  withConfig(season9, () => {
    assert.deepEqual(inBuild(v941, birthday2019EventQuests), ["anniversaryquest_2019_kill_cake_sploders", "anniversaryquest_2019_complete_cake_repeatable"],
      "Save the World's 2nd Birthday runs to 1 August");
  });
});

test("the Season 9 Overtime Challenges: 23 to 31 July on 9.41, three more on the fourth and seventh days; never on 9.40", () => {
  inBuild(v941, () => {
    const schedule = athenaChallengeSchedules().season9_ot_schedule;
    assert.deepEqual([schedule.eventName, schedule.category], [lteS9Overtime, "ChallengeCategory.Event"]);
    const bundle = athenaChallengeBundles().questbundle_s9_overtime;
    assert.deepEqual(bundle.quests.filter(({ unlockType }) => unlockType === "DaysFromEventStart").map(({ unlockValue }) => unlockValue), [3, 3, 3, 6, 6, 6]);
  });
  withConfig(season9, () => {
    const types = (iso, build = v941) => typesOf(inBuild(build, () => overtime941States(at(iso))));
    assert.deepEqual(types("2019-07-22T23:00:00Z"), []);
    assert.deepEqual(types("2019-07-23T00:00:00Z"), [lteS9Overtime, overtime941CalendarEvent]);
    assert.deepEqual(types("2019-07-31T23:00:00Z"), [lteS9Overtime, overtime941CalendarEvent]);
    assert.deepEqual(types("2019-07-23T12:00:00Z", v940), [], "9.40 never had them");
    assert.equal(inBuild(v941, () => overtime941Day(at("2019-07-26T12:00:00Z"))), 3);
    assert.equal(inBuild(v941, () => eventDaysOf(lteS9Overtime, at("2019-07-29T12:00:00Z"))), 6);
  });
  withConfig({ ...season9, season4Flags: { overrides: { [lteS9Overtime]: "on" } } }, () => {
    assert.ok(activeEventFlags(v941).includes(lteS9Overtime), "switched on, always served");
  });
  withConfig({ ...season9, datedFlags: { overtime941: { mode: "off" } } }, () => {
    assert.deepEqual(inBuild(v941, () => overtime941FlagsNow(at("2019-07-25T12:00:00Z"))), []);
  });
  assert.deepEqual(season4Flag(lteS9Overtime).builds, [7609292, 7609292]);
  assert.deepEqual(eventCard("overtime941").ranges, [[7609292, 7609292]]);
});

test("the 2nd Birthday on 9.41: the challenges, cakes and birthday bus from 25 July", () => {
  inBuild(v941, () => {
    const schedule = athenaChallengeSchedules().schedule_birthday2019_br;
    assert.deepEqual([schedule.eventName, schedule.category], [anniversary2019BR, "ChallengeCategory.Event"]);
    assert.deepEqual(athenaChallengeBundles().questbundle_birthday2019_br.completionSteps[0].rewards[0].templateId, "AthenaPickaxe:pickaxe_id_233_birthday2019");
  });
  withConfig(season9, () => {
    const types = (iso, build = v941) => typesOf(inBuild(build, () => birthday941States(at(iso)))).sort();
    assert.deepEqual(types("2019-07-24T12:00:00Z"), []);
    assert.deepEqual(types("2019-07-26T12:00:00Z"), [anniversary2019BR, birthday941CalendarEvent, birthdayBattleBus2nd].sort());
    assert.deepEqual(types("2019-07-26T12:00:00Z", v940), []);
    const challenges = inBuild(v941, () => birthday941States(at("2019-07-26T12:00:00Z")))[0].events.find(({ eventType }) => eventType === anniversary2019BR);
    assert.equal(challenges.activeUntil, "2019-08-01T00:00:00.000Z", "the challenges tab counts down to the season's end");
  });
  withConfig({ ...season9, season4Flags: { overrides: { [anniversary2019BR]: "off" } } }, () => {
    assert.deepEqual(inBuild(v941, () => birthday941FlagsNow(at("2019-07-26T12:00:00Z"))).sort(), [birthday941CalendarEvent, birthdayBattleBus2nd].sort(),
      "switched off, the challenges' flag isn't served by its dates");
  });
  assert.deepEqual(eventCard("birthday941").ranges, [[7609292, 7609292]]);
});

test("9.41's Battle Bus (#458): the birthday bus with the 2nd Birthday's flag, the World Cup bus otherwise, or the admin's", () => {
  const bus = (events, config = season9) => withConfig(config, () => inBuild(v941, () => battleBusEvents(events)))
    .map(({ eventType }) => eventType).filter((type) => type === worldCupBattleBus || type === birthdayBattleBus2nd);
  const birthday = { eventType: anniversary2019BR, activeSince: "2019-07-25T00:00:00.000Z", activeUntil: "2019-08-01T00:00:00.000Z" };
  assert.deepEqual(bus([]), [worldCupBattleBus], "without the birthday the World Cup bus flies");
  assert.deepEqual(bus([birthday]), [birthdayBattleBus2nd], "the birthday's flag brings its bus");
  assert.deepEqual(bus([birthday, { eventType: birthdayBattleBus2nd, activeUntil: birthday.activeUntil }]), [birthdayBattleBus2nd]);
  assert.deepEqual(bus([{ eventType: birthdayBattleBus2nd, activeUntil: "9999-12-31T23:59:59.999Z" }]), [worldCupBattleBus],
    "the birthday bus goes with the birthday's flag, not by itself");
  const timed = withConfig(season9, () => inBuild(v941, () => battleBusEvents([birthday]))).find(({ eventType }) => eventType === birthdayBattleBus2nd);
  assert.deepEqual([timed.activeSince, timed.activeUntil], [birthday.activeSince, birthday.activeUntil], "the bus runs for the birthday's times");
  const switched = (overrides) => ({ ...season9, season4Flags: { overrides } });
  assert.deepEqual(bus([], switched({ [birthdayBattleBus2nd]: "on" })), [birthdayBattleBus2nd]);
  assert.deepEqual(bus([birthday], switched({ [birthdayBattleBus2nd]: "off" })), [worldCupBattleBus]);
  assert.deepEqual(bus([], switched({ [worldCupBattleBus]: "off" })), [], "the World Cup bus switched off: the standard bus");
  assert.deepEqual(bus([birthday], { ...season9, battleBus: { build941: "worldCup" } }), [worldCupBattleBus]);
  assert.deepEqual(bus([], { ...season9, battleBus: { build941: "birthday2nd" } }), [birthdayBattleBus2nd]);
  assert.deepEqual(bus([birthday], { ...season9, battleBus: { build941: "standard" } }), []);
  assert.deepEqual(withConfig({ ...season9, battleBus: { build941: "standard" } }, () => inBuild(v941, () => battleBusEvents([birthday]))), [birthday],
    "the challenges stay");
  assert.deepEqual(withConfig(season9, () => inBuild(v940, () => battleBusEvents([]))), [], "9.40 flies the standard bus");
  assert.deepEqual(battleBusGroupOf(v941).buses.map(({ id }) => id), ["standard", "worldCup", "birthday2nd"]);
});

test("9.41's calendar flies the World Cup bus, the birthday bus with the birthday, and the admin panel's Battle Bus", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "BattleBus941");
    const flags = async () => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": userAgent941, Authorization: `bearer ${token}` } })).body.channels["client-events"].states[0].state.activeEventFlags;
    const buses = async () => (await flags()).filter((flag) => flag === worldCupBattleBus || flag === birthdayBattleBus2nd);
    const schedule = (body) => post(backend.port, "/admin/api/events/schedule", undefined, body);
    assert.equal((await schedule({ event: "birthday941", mode: "off" })).status, 200);
    assert.deepEqual(await buses(), [worldCupBattleBus], "the birthday off: the World Cup bus");
    assert.equal((await schedule({ event: "birthday941", mode: "now" })).status, 200);
    assert.ok((await flags()).includes(anniversary2019BR));
    assert.deepEqual(await buses(), [birthdayBattleBus2nd], "the birthday on: its bus");
    assert.equal((await schedule({ event: "battleBus941", mode: "worldCup" })).status, 200);
    assert.deepEqual(await buses(), [worldCupBattleBus], "the admin's bus over the birthday's");
    assert.ok((await flags()).includes(anniversary2019BR), "the challenges stay");
    const standard = await schedule({ event: "battleBus941", mode: "standard" });
    assert.equal(standard.status, 200);
    assert.deepEqual(await buses(), []);
    const card = standard.body.schedules.find(({ id }) => id === "battleBus941");
    assert.deepEqual([card.kind, card.mode, card.modes], ["choice", "standard", ["dates", "standard", "worldCup", "birthday2nd"]]);
    assert.equal((await schedule({ event: "battleBus941", mode: "halloween" })).status, 400, "only 9.41's buses");
  } finally {
    await backend.close();
  }
});

test("9.41's Block is 9.40's: Cordial Courtyard, then Llama Sphinx from 24 July", () => {
  assert.equal(blockEventOf(v941)?.id, "block940");
  withConfig(season9, () => {
    for (const [day, slab] of [["07-23", 1], ["07-24", 2], ["07-31", 2]]) {
      assert.deepEqual(typesOf(inBuild(v941, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
});

test("9.41's Weekly Store: the Pulsar 9000 from 25 July; 9.40's has none that week", () => {
  const offers = (build, now) => (inBuild(build, () => storefronts(null, at(now))).find(({ name }) => name === weeklyStorefront)?.catalogEntries ?? [])
    .map(({ itemGrants, prices }) => [itemGrants[0].templateId, prices[0].finalPrice]);
  const pulsar = "Schematic:sid_shotgun_retroscifi_sr_ore_t01";
  withConfig(season9, () => {
    assert.equal(offers(v941, "2019-07-24T12:00:00Z").some(([id]) => id === pulsar), false);
    assert.deepEqual(offers(v941, "2019-07-26T12:00:00Z").filter(([id]) => id === pulsar), [[pulsar, 1680]]);
    assert.equal(offers(v940, "2019-07-26T12:00:00Z").some(([id]) => id === pulsar), false, "9.40's Weekly Store is as it was");
    assert.ok(offers(v941, "2019-06-15T12:00:00Z").some(([id]) => id === "Schematic:sid_pistol_retroscifi_sr_ore_t01"), "9.21's week on the replay");
  });
});

test("9.41's timeline answers over HTTP with Season 9's lobby", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Showdown941");
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": userAgent941, Authorization: `bearer ${player.token}` } });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason9), JSON.stringify(names));
  } finally {
    backend.close();
  }
});

test("9.41's event challenge tiles count down to the season's end, not year 9999, for events served for good (#493)", async () => {
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "Dates941");
    const events = async () => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": userAgent941, Authorization: `bearer ${token}` } })).body.channels["client-events"].states[0];
    assert.equal((await post(backend.port, "/admin/api/events/flags", null, { flag: "EventFlag.LTM_Wax", state: "on" })).status, 200);
    const state = await events();
    const until = (name) => state.activeEvents.find(({ eventType }) => eventType === name)?.activeUntil;
    assert.ok(state.state.seasonEnd && !state.state.seasonEnd.startsWith("9999"), state.state.seasonEnd);
    assert.equal(until("EventFlag.LTM_Wax"), state.state.seasonEnd, "Wick's Bounty's schedule tag, switched on");
    assert.equal(until(lobbySeason9), state.state.seasonEnd, "the Fortbytes' schedule tag, the build's own");
    assert.equal(until(worldCupBattleBus) ?? until(birthdayBattleBus2nd), "9999-12-31T23:59:59.999Z", "no schedule names the bus");
  } finally {
    await backend.close();
  }
});

// CoreV2 #1115: Bunker Jonesy's challenges (Season9_BunkerMan_Schedule, AthenaSeason9's tier 23 reward: 30 and 40
// Fortbytes) stay once done, as AthenaSeason9's ChallengeSchedulesAlwaysShown lists them; cleaned up, the tab read
// "Unlocks at Battle Pass Tier 23" past tier 23. One cleaned up before comes back done, paying nothing again.
const withSession941 = (name, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-941-"));
  try {
    return withConfig({ mode: "auto", seasonStarts: { 9: new Date().toISOString().slice(0, 10) } },
      () => inBuild(v941, () => run(openSession(createProfileStore(dir), name))));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const itemsOf = (session, templateId) => Object.entries(session.profile("athena").profile.items)
  .filter(([, item]) => item.templateId.toLowerCase() === templateId.toLowerCase());
const stateOf = (session, questId) => itemsOf(session, `Quest:${questId}`)[0]?.[1].attributes.quest_state;
const bunkerSchedule = "ChallengeBundleSchedule:season9_bunkerman_schedule";
const bunkerQuests = ["quest_br_s9_bunkerjonesy_collectglyphs_01", "quest_br_s9_bunkerjonesy_collectglyphs_02"];
const fortbytePass = (session, fortbytes) => {
  setUpAthena(session);
  buyBattlePass(session, seasonRewardFunctions());
  athenaQuestLogin(session);
  session.profile("athena").addItem("fortbytes", { templateId: "Token:athenafortbyte", attributes: { item_seen: false }, quantity: fortbytes });
  athenaQuestLogin(session);
};
const assertBunkerDone = (session, message) => {
  assert.equal(itemsOf(session, bunkerSchedule).length, 1, `${message}: the schedule is held`);
  const [[bundleItemId, bundle]] = itemsOf(session, "ChallengeBundle:questbundle_s9_bunkerman");
  assert.equal(bundle.attributes.num_quests_completed, 2, message);
  assert.deepEqual(itemsOf(session, bunkerSchedule)[0][1].attributes.granted_bundles, [bundleItemId], message);
  for (const questId of bunkerQuests) assert.equal(stateOf(session, questId), "Claimed", `${message}: ${questId}`);
  for (const id of ["AthenaBackpack:bid_266_bunkerman", "CosmeticVariantToken:vtid_216_bunkerman_1h_pickaxeb"]) assert.equal(itemsOf(session, id).length, 1, `${message}: ${id}`);
  assert.equal((session.profile("athena").profile.coreCleanedUpSchedules ?? []).includes("season9_bunkerman_schedule"), false, message);
};

test("9.41: 40 Fortbytes held before tier 23 (bought tiers or Battle Stars) finish Bunker Jonesy's challenges, which stay listed", () => {
  assert.ok(inBuild(v941, athenaSeason).challengeSchedulesAlwaysShown.map((id) => id.toLowerCase()).includes("season9_bunkerman_schedule"));
  assert.equal(inBuild(v941, athenaChallengeSchedules).season9_bunkerman_schedule.cleanUpOnBundleCompletion, true);
  withSession941("bunker941tiers", (session) => {
    fortbytePass(session, 45);
    assert.equal(itemsOf(session, bunkerSchedule).length, 0, "before tier 23");
    buyTiers(session, 25, seasonRewardFunctions());
    assertBunkerDone(session, "tier 26 bought");
    athenaQuestLogin(session);
    assertBunkerDone(session, "the next quest login keeps it");
  });
  withSession941("bunker941stars", (session) => {
    fortbytePass(session, 30);
    addBookXp(session, 22 * 10, seasonRewardFunctions());
    assert.equal(session.profile("athena").profile.stats.attributes.book_level, 23);
    assert.equal(stateOf(session, bunkerQuests[0]), "Claimed", "30 Fortbytes");
    assert.equal(stateOf(session, bunkerQuests[1]), "Active", "40 waits");
    session.profile("athena").setQuantity("fortbytes", 40);
    athenaQuestLogin(session);
    assertBunkerDone(session, "the 40th Fortbyte");
  });
});

test("9.41: Bunker Jonesy's and Sentinel's challenges cleaned up before #1115 come back done at the quest login, nothing paid twice", () => {
  withSession941("bunker941repair", (session) => {
    fortbytePass(session, 45);
    buyTiers(session, 98, seasonRewardFunctions());
    athenaQuestLogin(session);
    assert.equal(stateOf(session, "quest_br_s9_rooster_collectglyphs_01_b"), "Claimed", "Sentinel's tier 99 stage");
    // What the old cleanup left: the schedules, their bundles and quests gone, the cleanup noted.
    const tracker = session.profile("athena");
    const { profile } = tracker;
    const gone = ["season9_bunkerman_schedule"];
    for (const [itemId, item] of Object.entries(profile.items)) {
      if (/^(challengebundleschedule:season9_bunkerman_schedule|challengebundle:questbundle_s9_bunkerman|quest:quest_br_s9_bunkerjonesy_)/i.test(item.templateId)) tracker.removeItem(itemId);
    }
    profile.coreCleanedUpSchedules = gone;
    const held = Object.keys(profile.items).length;
    const boxes = Object.values(session.profile("common_core").profile.items).filter(({ templateId }) => /^giftbox:/i.test(templateId)).length;
    athenaQuestLogin(session);
    assertBunkerDone(session, "restored");
    assert.equal(Object.keys(profile.items).length, held + 4, "the schedule, its bundle and two quests");
    assert.equal(Object.values(session.profile("common_core").profile.items).filter(({ templateId }) => /^giftbox:/i.test(templateId)).length, boxes, "no gift box");
    const restored = itemsOf(session, `Quest:${bunkerQuests[1]}`)[0][1].attributes;
    assert.equal(restored.completion_athena_battlepass_bunkerjonesy_collectglyphs_02, 40);
    // Sentinel's bundle (Season9_Paid_Schedule) comes back with its tier 99 stage linked to the 10 Fortbytes one.
    for (const [itemId, item] of Object.entries(profile.items)) {
      if (/^(challengebundleschedule:season9_paid_schedule|challengebundle:questbundle_s9_(rooster|strawberrypilot)$|quest:quest_br_s9_(rooster|strawberrypilot)_)/i.test(item.templateId)) tracker.removeItem(itemId);
    }
    profile.coreCleanedUpSchedules = ["season9_paid_schedule"];
    athenaQuestLogin(session);
    const [[firstId, first]] = itemsOf(session, "Quest:quest_br_s9_rooster_collectglyphs_01_a");
    const [[stageId, stage]] = itemsOf(session, "Quest:quest_br_s9_rooster_collectglyphs_01_b");
    assert.deepEqual([first.attributes.quest_state, stage.attributes.quest_state], ["Claimed", "Claimed"]);
    assert.deepEqual([first.attributes.challenge_linked_quest_given, stage.attributes.challenge_linked_quest_parent], [stageId, firstId]);
    const [[, rooster]] = itemsOf(session, "ChallengeBundle:questbundle_s9_rooster");
    assert.deepEqual(rooster.attributes.grantedquestinstanceids.length, 3);
    assert.ok(rooster.attributes.grantedquestinstanceids.includes(stageId));
    assert.equal(itemsOf(session, "AthenaBackpack:bid_261_rooster").length, 1);
    assert.deepEqual(profile.coreCleanedUpSchedules, []);
  });
});

// CoreV2 #1118: 90 Fortbytes (Quest_BR_S9_Cumulative_Collect_Glyphs) give Singularity and her challenges'
// schedule (Season9_Architect_Schedule: 95 and 100 Fortbytes), which the tab lists locked until held. The claim gave the
// outfit and dropped the schedule; a profile that collected it before gets the schedule at the quest login.
const architectSchedule = "ChallengeBundleSchedule:season9_architect_schedule";
const architectQuests = ["quest_br_architect_fortbyte_a", "quest_br_architect_fortbyte_b"];
test("9.41: 90 Fortbytes give Singularity's challenges, which count the Fortbytes held", () => {
  assert.ok(inBuild(v941, athenaSeason).challengeSchedulesAlwaysShown.map((id) => id.toLowerCase()).includes("season9_architect_schedule"));
  assert.ok(inBuild(v941, () => getAthenaQuest("quest_br_s9_cumulative_collect_glyphs")).rewards
    .some(({ templateId }) => templateId.toLowerCase() === architectSchedule.toLowerCase()));
  withSession941("architect941", (session) => {
    fortbytePass(session, 89);
    assert.equal(stateOf(session, "quest_br_s9_cumulative_collect_glyphs"), "Active", "89 Fortbytes");
    assert.equal(itemsOf(session, architectSchedule).length, 0, "locked at 89");
    session.profile("athena").setQuantity("fortbytes", 96);
    athenaQuestLogin(session);
    assert.equal(stateOf(session, "quest_br_s9_cumulative_collect_glyphs"), "Claimed");
    assert.equal(itemsOf(session, "AthenaCharacter:cid_469_athena_commando_f_battlesuit").length, 1, "Singularity");
    assert.equal(itemsOf(session, architectSchedule).length, 1, "her challenges' schedule");
    const [[bundleItemId]] = itemsOf(session, "ChallengeBundle:questbundle_s9_architect");
    assert.deepEqual(itemsOf(session, architectSchedule)[0][1].attributes.granted_bundles, [bundleItemId]);
    assert.equal(stateOf(session, architectQuests[0]), "Claimed", "95 of the 96 Fortbytes held");
    assert.equal(stateOf(session, architectQuests[1]), "Active", "100 waits");
    session.profile("athena").setQuantity("fortbytes", 100);
    athenaQuestLogin(session);
    assert.equal(stateOf(session, architectQuests[1]), "Claimed", "the 100th Fortbyte");
    assert.equal(itemsOf(session, architectSchedule).length, 1, "kept, as the tab always lists it");
  });
});

test("9.41: Singularity's schedule, dropped when 90 Fortbytes were collected before #1118, is given at the quest login once", () => {
  withSession941("architect941repair", (session) => {
    fortbytePass(session, 90);
    const tracker = session.profile("athena");
    const { profile } = tracker;
    // What the old claim left: the quest Claimed and Singularity held, no schedule, bundle or quests.
    for (const [itemId, item] of Object.entries(profile.items)) {
      if (/^(challengebundleschedule:season9_architect_schedule|challengebundle:questbundle_s9_architect|quest:quest_br_architect_)/i.test(item.templateId)) tracker.removeItem(itemId);
    }
    assert.equal(stateOf(session, "quest_br_s9_cumulative_collect_glyphs"), "Claimed");
    athenaQuestLogin(session);
    assert.equal(itemsOf(session, architectSchedule).length, 1);
    for (const questId of architectQuests) assert.equal(stateOf(session, questId), "Active", questId);
    athenaQuestLogin(session);
    assert.equal(itemsOf(session, architectSchedule).length, 1, "once");
    assert.equal(itemsOf(session, "ChallengeBundle:questbundle_s9_architect").length, 1, "once");
    assert.equal(itemsOf(session, "AthenaCharacter:cid_469_athena_commando_f_battlesuit").length, 1, "Singularity once");
  });
  withSession941("architect941cleaned", (session) => {
    fortbytePass(session, 90);
    const tracker = session.profile("athena");
    for (const [itemId, item] of Object.entries(tracker.profile.items)) {
      if (/^(challengebundleschedule:season9_architect_schedule|challengebundle:questbundle_s9_architect|quest:quest_br_architect_)/i.test(item.templateId)) tracker.removeItem(itemId);
    }
    // Done and cleaned up: it comes back done (#1115), not as new challenges.
    tracker.profile.coreCleanedUpSchedules = ["season9_architect_schedule"];
    athenaQuestLogin(session);
    for (const questId of architectQuests) assert.equal(stateOf(session, questId), "Claimed", questId);
  });
});

// CoreV2 #1114: "Search a chest, use a vending machine, and a campfire in a single match" (week 7) held one objective done
// from before, which the gameserver's quest manager then skipped in every match, so no match reached 3 of 3 and it stayed
// at 1/3. A single-match challenge keeps progress only from the save that completes it, and one left with progress is
// cleared at the quest login.
test("9.41: a single-match challenge counts only an update that completes it, and kept progress is cleared at the quest login", () => {
  withSession941("singlematch941", (session) => {
    const questId = "quest_br_interact_chest_vendingmachine_campfire_singlematch";
    assert.equal(getAthenaQuest(questId).singleMatch, true);
    const tracker = session.profile("athena");
    const itemId = grantAthenaQuest(tracker, questId);
    const item = () => tracker.profile.items[itemId];
    const chest = "battlepass_interact_athena_chest_vend_camp_single_match_chest";
    // A match's partial progress is left out.
    advanceAthenaObjectives(session, [{ statName: chest, count: 1 }, { statName: "s9_ot_damage_athena_player_smg", count: 57 }]);
    assert.equal(item().attributes[`completion_${chest}`], 0);
    // What the reporter's profile held: the chest done, the quest Active. The quest login clears it.
    tracker.setItemAttribute(itemId, `completion_${chest}`, 1);
    athenaQuestLogin(session);
    assert.equal(item().attributes.quest_state, "Active");
    assert.equal(item().attributes[`completion_${chest}`], 0);
    // The match that does all three completes it.
    advanceAthenaObjectives(session, [{ statName: chest, count: 2 }, { statName: "interact_athena_vendingmachine", count: 1 }, { statName: "HEAL_PLAYER_HEALTH_ANYCAMPFIRE", count: 1 }]);
    assert.notEqual(item()?.attributes.quest_state ?? "Claimed", "Active");
  });
});

// Core-Backend #567: the lobby's "+120% XP BOOST" is athena's season_match_boost. The admin panel's Token:athenaseasonxpboost
// and Token:athenaseasonfriendxpboost go to those stats, as a Battle Pass tier gives them, and the Battle Royale section sets
// them exactly; a boost token an older panel left as a profile0 item (which the game never read) goes when they are set.
test("9.41: the admin panel's XP boosts are the athena stats the lobby shows (#567)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-941-boost-"));
  const admin = (port, urlPath, body) => (body === undefined ? get(port, `/admin/api${urlPath}`) : post(port, `/admin/api${urlPath}`, undefined, body));
  const athenaOf = async (port, { accountId, token }) => {
    const answer = await send({ host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=athena&rvn=-1`,
      headers: { "User-Agent": userAgent941, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}");
    return answer.body.profileChanges[0].profile;
  };
  const boostItems = (session) => Object.values(session.profile("profile0").profile.items).filter((item) => /^token:athenaseason(friend)?xpboost$/i.test(item.templateId));
  let backend = await startBackend({ dataDir });
  try {
    const player = await userLogin(backend.port, "Boost941");
    assert.equal((await athenaOf(backend.port, player)).stats.attributes.season_num, 9);

    assert.equal((await admin(backend.port, `/accounts/${player.accountId}/grant`, { templateId: "Token:athenaseasonxpboost", quantity: 40 })).status, 200);
    assert.equal((await admin(backend.port, `/accounts/${player.accountId}/grant`, { templateId: "Token:AthenaSeasonFriendXpBoost", quantity: 15 })).status, 200);
    let athena = await athenaOf(backend.port, player);
    assert.deepEqual([athena.stats.attributes.season_match_boost, athena.stats.attributes.season_friend_match_boost], [40, 15]);
    const details = await admin(backend.port, `/accounts/${player.accountId}`);
    assert.deepEqual([details.body.battleRoyale.matchBoost, details.body.battleRoyale.friendMatchBoost], [40, 15]);
    backend.close();
    await new Promise((resolve) => setTimeout(resolve, 600));
    inBuild(v941, () => {
      const session = openSession(createProfileStore(dataDir), player.accountId);
      assert.equal(boostItems(session).length, 0, "no boost token is held as an item");
      session.profile("profile0").addItem("stray-boost", { templateId: "Token:athenaseasonxpboost", attributes: {}, quantity: 800 });
      session.commit();
    });
    backend = await startBackend({ dataDir });

    const set = await admin(backend.port, `/accounts/${player.accountId}/battle-royale-boosts`, { matchBoost: 800, friendMatchBoost: 60 });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    assert.deepEqual([set.body.battleRoyale.matchBoost, set.body.battleRoyale.friendMatchBoost], [800, 60]);
    athena = await athenaOf(backend.port, player);
    assert.deepEqual([athena.stats.attributes.season_match_boost, athena.stats.attributes.season_friend_match_boost], [800, 60]);
    // One of the two alone leaves the other.
    assert.equal((await admin(backend.port, `/accounts/${player.accountId}/battle-royale-boosts`, { matchBoost: 0 })).status, 200);
    athena = await athenaOf(backend.port, player);
    assert.deepEqual([athena.stats.attributes.season_match_boost, athena.stats.attributes.season_friend_match_boost], [0, 60]);
    for (const body of [{}, { matchBoost: -1 }, { friendMatchBoost: 1.5 }]) {
      assert.equal((await admin(backend.port, `/accounts/${player.accountId}/battle-royale-boosts`, body)).status, 400, JSON.stringify(body));
    }
    backend.close();
    await new Promise((resolve) => setTimeout(resolve, 600));
    inBuild(v941, () => assert.equal(boostItems(openSession(createProfileStore(dataDir), player.accountId)).length, 0, "the stray token is gone"));
    backend = null;
  } finally {
    backend?.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
