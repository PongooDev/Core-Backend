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
import { buildOfSeason } from "../src/profiles/seasons.js";
import { storefronts } from "../src/store/catalog.js";
import { weeklyStorefront } from "../src/store/eventstore.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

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
