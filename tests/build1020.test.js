import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { dustyDepotLab, oakCalendarEvent, urgentMission4CalendarEvent, urgentMission5CalendarEvent, urgentMission6CalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, blockSlab, configureEvents, lobbySeason10, s10Oak, season10Phase2, urgentMission1, urgentMission4, urgentMission5,
  urgentMission6 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { hitTheRoadEventQuests, hitTheRoadWeekNow, radLlama } from "../src/events/hittheroad.js";
import { longRoadHomeEventQuests } from "../src/events/longroadhome.js";
import { hasLtm, isHeldLtm, ltmOn } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { pandora1020FlagsNow, pandora1020States, riftZonesStates, urgentMissionsStates } from "../src/events/seasonx.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { buildGameData, dataBuild } from "../src/gamedata/read.js";
import { lobbyFor } from "../src/services/content/pages.js";
import { findOffer, storefronts } from "../src/store/catalog.js";
import { eventStorefront, weeklyStorefront } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { hitTheRoadTheater, longRoadHomeGenerator } from "../src/world/hittheroad.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { grantStwPickaxeQuests } from "../src/profiles/stwpickaxes.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 10.20 (CL-8456527, Content Update v10.20, 3 September 2019) on its own data (gamedata/8456527): Fortnite X
// Mayhem's Welcome to Pandora challenges, two more Urgent Missions (Catastrophic, The Return), the Block's 10.20 builds,
// Save the World's The Long Road Home, the Rad Llama, Carbide, the Hot Mix Pistol, Hit the Road's weeks 5 and 6, the Save
// the World pickaxes for Battle Royale, and the Season X shop's later cosmetics.
const v1020 = "8456527";
const v1010 = "7955722";
const v1000 = "7704164";
const userAgent1020 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.20-CL-8456527";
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

test("10.20 is CL-8456527 on its own data, Season X's Battle Pass as 10.10's", () => {
  assert.equal(versionOf(v1020), "10.20");
  assert.deepEqual(allowedBuildList(["10.20"]), [v1020]);
  assert.equal(dataBuild(v1020), v1020);
  assert.equal(dataBuild(v1010), v1010, "10.10 keeps its own data");
  assert.equal(releasedOn(v1020), Date.UTC(2019, 8, 3));
  assert.equal(seasonName(10), "Season X (10.00 – 10.40)");
  const season = inBuild(v1020, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [10, "BRSeason10", 100]);
  assert.deepEqual(season.bookPaidRewards, inBuild(v1010, athenaSeason).bookPaidRewards, "AthenaSeason10's tiers are 10.10's");
  // 10.20's data drops the placeholder T06 schematics (608 of them) and adds the Boombox set and the Rad heroes.
  const items = buildGameData(v1020, "items", {});
  assert.equal(items["Schematic:sid_assault_auto_sr_ore_t06"], undefined);
  assert.ok(buildGameData(v1010, "items", {})["Schematic:sid_assault_auto_sr_ore_t06"]);
  assert.equal(items["Schematic:sid_pistol_boombox_sr_ore_t01"]?.class, "FortSchematicItemDefinition");
  assert.equal(items["Hero:hid_commando_myth03_sr_t01"]?.name, "Carbide");
});

test("10.20's cosmetics: the Psycho Bandit set, Rogue Spider Knight and the Save the World pickaxes; 10.10 has none of them", () => {
  for (const [id, name] of [["AthenaCharacter:cid_515_athena_commando_m_barbequelarry", "Psycho Bandit"],
    ["AthenaBackpack:petcarrier_013_bbqlarry", "Claptrap"], ["AthenaItemWrap:wrap_132_barbequelarry", "Mayhem"],
    ["AthenaPickaxe:pickaxe_id_stw001_tier_1", null]]) {
    const cosmetic = inBuild(v1020, athenaCosmetics)[id];
    assert.ok(cosmetic, id);
    if (name) assert.equal(cosmetic.name.trim(), name, id);
  }
  assert.equal(inBuild(v1010, athenaCosmetics)["AthenaCharacter:cid_515_athena_commando_m_barbequelarry"], undefined);
});

test("10.20's Urgent Missions: 10.10's four, Catastrophic from 29 August and The Return from 5 to 11 September", () => {
  inBuild(v1020, () => {
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week05.eventName, urgentMission5);
    assert.equal(athenaChallengeSchedules().schedule_br_s10_daily_week06.eventName, urgentMission6);
    assert.deepEqual(athenaChallengeBundles().questbundle_br_s10_daily_week06.quests.map(({ unlockValue }) => unlockValue ?? 0), [0, 1, 2, 3, 4, 5, 6]);
  });
  assert.equal(inBuild(v1010, athenaChallengeSchedules).schedule_br_s10_daily_week05, undefined);
  withConfig(seasonX, () => {
    const types = (iso, build = v1020) => typesOf(inBuild(build, () => urgentMissionsStates(at(iso))));
    assert.deepEqual(types("2019-08-02T12:00:00Z"), [urgentMission1, "CalendarEvent_Season10_UrgentMission_1"]);
    assert.deepEqual(types("2019-08-25T12:00:00Z"), [urgentMission4, urgentMission4CalendarEvent]);
    assert.deepEqual(types("2019-08-30T12:00:00Z"), [urgentMission5, urgentMission5CalendarEvent], "Junk Storm ends as Catastrophic starts");
    assert.deepEqual(types("2019-09-08T12:00:00Z"), [urgentMission6, urgentMission6CalendarEvent]);
    assert.deepEqual(types("2019-09-12T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-29T12:00:00Z"), [urgentMission5, urgentMission5CalendarEvent]);
    assert.deepEqual(types("2019-08-29T12:00:00Z", v1010), [urgentMission4, urgentMission4CalendarEvent], "10.10 as it was: Junk Storm to its own end");
    assert.equal(inBuild(v1020, () => eventDaysOf(urgentMission5, at("2019-08-31T12:00:00Z"))), 2);
    assert.equal(inBuild(v1020, () => eventDaysOf(urgentMission6, at("2019-09-05T12:00:00Z"))), 0);
  });
  assert.deepEqual(season4Flag(urgentMission1).builds, [7658179, 9380822]);
  assert.deepEqual(season4Flag(urgentMission5).builds, [8456527, 9380822]);
  assert.deepEqual(eventCard("urgentMissions1020").ranges, [[8456527, 8456527]]);
});

test("10.20's Welcome to Pandora challenges: Season10_Schedule_Event_Oak from 27 August to 10 September", () => {
  inBuild(v1020, () => {
    const schedule = athenaChallengeSchedules().season10_schedule_event_oak;
    assert.equal(schedule.eventName, s10Oak);
    assert.equal(athenaChallengeBundles().questbundle_event_oak.quests.length, 6);
    assert.equal(athenaChallengeBundles().questbundle_event_oak.completionSteps[0].rewards[0].templateId, "AthenaItemWrap:wrap_132_barbequelarry");
  });
  withConfig(seasonX, () => {
    const types = (iso, build = v1020) => typesOf(inBuild(build, () => pandora1020States(at(iso))));
    assert.deepEqual(types("2019-08-26T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-28T12:00:00Z"), [s10Oak, oakCalendarEvent]);
    assert.deepEqual(types("2019-09-10T23:00:00Z"), [s10Oak, oakCalendarEvent]);
    assert.deepEqual(types("2019-09-11T12:00:00Z"), []);
    assert.deepEqual(types("2019-08-28T12:00:00Z", v1010), [], "10.10 hasn't them");
  });
  withConfig({ ...seasonX, season4Flags: { overrides: { [s10Oak]: "off" } } }, () => {
    assert.deepEqual(inBuild(v1020, () => pandora1020FlagsNow(at("2019-08-28T12:00:00Z"))), [], "switched off, never");
  });
  assert.deepEqual(season4Flag(s10Oak).builds, [8456527, 9380822]);
  assert.deepEqual(eventCard("pandora1020").ranges, [[8456527, 9380822]]);
});

test("10.20's lobby is Season X's", () => {
  assert.ok(activeEventFlags(v1020).includes(lobbySeason10));
  assert.deepEqual(eventCard("seasonXLobby").ranges, [[7658179, 9380822]]);
  assert.equal(lobbyFor(v1020)?.stage, "seasonx");
});

test("10.20's map: only the lab's fourth stage has a calendar name (Retail Row and Pandora are the map's own)", () => {
  withConfig(seasonX, () => {
    const types = (iso, build = v1020) => typesOf(inBuild(build, () => riftZonesStates(at(iso)))).sort();
    assert.deepEqual(types("2019-08-01T00:00:00Z"), [dustyDepotLab(4)]);
    assert.deepEqual(types("2019-09-05T12:00:00Z"), [dustyDepotLab(4)]);
    assert.deepEqual(types("2019-09-05T12:00:00Z", v1010), [dustyDepotLab(4), "RBVA"].sort(), "10.10 as it was");
  });
});

test("10.20's Block: Ironclad City, then Modern Hotel from 3 September", () => {
  assert.equal(blockEventOf(v1020)?.id, "block1020");
  assert.equal(blockEventOf(v1010)?.id, "block1010");
  withConfig(seasonX, () => {
    for (const [day, slab] of [["08-01", 1], ["09-02", 1], ["09-03", 2], ["10-10", 2]]) {
      assert.deepEqual(typesOf(inBuild(v1020, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
});

test("10.20's modes: 10.10's run on, Score Royale is no longer held", () => {
  for (const id of ["teamRumbleSeasonX", "creative", "playgroundV2", "arsenalSeasonX", "swordFightSeasonXSquads", "swordFightSeasonXDuos"]) {
    assert.equal(hasLtm(id, v1020), true, id);
  }
  assert.equal(ltmOn("swordFightSeasonXDuos", v1020, { ltmOriginalDates: true }, at("2019-08-16T12:00:00Z")), true);
  assert.equal(isHeldLtm("fiftyFiftySeason9", v1020), true);
  assert.equal(buildPlaylists[v1020].Playlist_Score_Solo, undefined);
  assert.ok(buildPlaylists[v1010].Playlist_Score_Solo, "10.10 keeps it");
  assert.equal(Object.keys(buildPlaylists[v1020]).length, Object.keys(buildPlaylists[v1010]).length - 3);
});

test("the Season X shop gives 10.20 its later cosmetics, and 10.10 only its own", () => {
  const config = { mode: "fnbr", seasonStarts: { 10: "2019-08-01" } };
  const ids = (build, iso) => {
    const offers = inBuild(build, () => itemShopOffers(at(iso), config));
    return [...offers.BRWeeklyStorefront, ...offers.BRDailyStorefront].map(({ templateId }) => templateId);
  };
  // Vulture (Raptor Black Ops) is only in 10.20's data.
  const vulture = "AthenaCharacter:cid_519_athena_commando_m_raptorblackops";
  // 1 September 2019's shop (the wiki's) featured Vulture.
  const day = "2019-09-01";
  assert.ok(ids(v1020, `${day}T10:00:00Z`).includes(vulture), JSON.stringify(ids(v1020, `${day}T10:00:00Z`)));
  assert.equal(ids(v1010, `${day}T10:00:00Z`).includes(vulture), false);
});

test("Save the World on 10.20: Hit the Road's weeks 5 and 6, its new quests, the Rad Llama, Carbide and the Hot Mix Pistol", () => {
  withConfig(seasonX, () => {
    inBuild(v1020, () => {
      assert.equal(hitTheRoadWeekNow(at("2019-08-30T12:00:00Z")).phase, 5);
      const quests = hitTheRoadEventQuests(at("2019-08-30T12:00:00Z"));
      for (const questId of ["maydayquest_2019_complete_quinn2", "maydayquest_2019_trucktravel", "maydayquest_2019_strangelands"]) {
        assert.ok(quests.includes(questId), questId);
      }
      assert.ok(hitTheRoadEventQuests(at("2019-09-06T12:00:00Z")).includes("maydayquest_2019_complete_crackshot2"));
      assert.equal(getQuest("maydayquest_2019_trucktravel").rewards[0].templateId, "Schematic:sid_wall_speaker_vr_t01");
      assert.ok(entries(at("2019-09-06T12:00:00Z"), weeklyStorefront).some(([templateId, price]) => templateId === "Schematic:sid_pistol_boombox_sr_ore_t01" && price === 1680));
      assert.ok(!entries(at("2019-08-30T12:00:00Z"), weeklyStorefront).some(([templateId]) => templateId === "Schematic:sid_pistol_boombox_sr_ore_t01"));
      assert.ok(entries(at("2019-08-30T12:00:00Z"), eventStorefront).some(([templateId, price]) => templateId === "Hero:hid_commando_myth03_sr_t01" && price === 3200));
      const llama = findOffer("core_event_season10_llama");
      assert.deepEqual([llama?.templateId, llama?.price], [radLlama, 500]);
      const rad = rollContents(radLlama).map(({ templateId }) => templateId);
      assert.ok(rad.some((id) => /boombox|_rad/.test(id)), JSON.stringify(rad));
    });
    inBuild(v1010, () => {
      assert.equal(hitTheRoadEventQuests(at("2019-08-30T12:00:00Z")).includes("maydayquest_2019_trucktravel"), false);
      assert.ok(!entries(at("2019-09-06T12:00:00Z"), weeklyStorefront).some(([templateId]) => templateId === "Schematic:sid_pistol_boombox_sr_ore_t01"));
      assert.ok(!entries(at("2019-08-30T12:00:00Z"), eventStorefront).some(([templateId]) => templateId === "Hero:hid_commando_myth03_sr_t01"));
      assert.equal(findOffer("core_event_season10_llama"), undefined, "10.10's pack is a placeholder");
    });
  });
});

test("10.20's The Long Road Home: EventFlag.Season10.Phase2, its first quest and the landmark row of the Hit the Road theater", () => {
  assert.ok(activeEventFlags(v1020).includes(season10Phase2));
  assert.equal(activeEventFlags(v1010).includes(season10Phase2), false);
  inBuild(v1020, () => {
    assert.deepEqual(longRoadHomeEventQuests(), ["s10_landmark_quest_a1"]);
    const theater = hitTheRoadTheater();
    const landmarks = theater.fixedMissions.filter(({ missionGenerator }) => missionGenerator === longRoadHomeGenerator);
    assert.equal(landmarks.length, 8);
    assert.deepEqual(landmarks.map(({ tierGroupName }) => tierGroupName), ["T01", "T02", "T03", "T04", "T05", "T06", "T07", "T08"].map((tier) => `Mission_Select_Mayday_${tier}`));
    assert.equal(theater.data.tiles.length, 16);
  });
  inBuild(v1010, () => {
    assert.deepEqual(longRoadHomeEventQuests(), []);
    assert.equal(hitTheRoadTheater().fixedMissions.some(({ missionGenerator }) => missionGenerator === longRoadHomeGenerator), false);
  });
  assert.deepEqual(eventCard("longRoadHome").ranges, [[8456527, 9380822]]);
});

test("10.20's Save the World pickaxes: quest login gives the chain, a player past Stonewood's first defense gets the pickaxes in Battle Royale", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "StwPickaxes1020");
    const headers = { "User-Agent": userAgent1020, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const mcp = (command, profileId, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST", headers,
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1` }, JSON.stringify(body));
    const login = await mcp("ClientQuestLogin", "campaign");
    assert.equal(login.status, 200, JSON.stringify(login.body));
    const campaign = (await mcp("QueryProfile", "campaign")).body.profileChanges[0].profile;
    const quest = Object.values(campaign.items).find((item) => item.templateId === "Quest:pickaxequest_stw001_tier_1");
    assert.ok(quest, "the chain's first quest");
    assert.equal(quest.attributes.quest_state, "Active", "a new account hasn't done Stonewood's first defense");
  } finally {
    await backend.close();
  }
});

test("10.20's Save the World pickaxes: an account past Stonewood's first defense and gate gets their pickaxes in its locker; 10.10 doesn't", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-stwpickaxes-"));
  try {
    const run = (build) => inBuild(build, () => {
      const session = openSession(createProfileStore(dir), `${build}0123456789abcdef0123456789`.slice(0, 32));
      const account = session.profile("profile0");
      for (const questId of ["outpostquest_t1_l1", "stonewoodquest_closegate_d1"]) {
        account.addItem(`done-${questId}`, { templateId: `Quest:${questId}`, attributes: { quest_state: "Claimed" }, quantity: 1 });
      }
      grantStwPickaxeQuests(session, grant);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase())
        .filter((templateId) => templateId.startsWith("athenapickaxe:pickaxe_id_stw"));
    });
    assert.deepEqual(run(v1020).sort(), ["athenapickaxe:pickaxe_id_stw001_tier_1", "athenapickaxe:pickaxe_id_stw007_basic"]);
    assert.deepEqual(run(v1010), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("10.20 answers PartyUserNotifications' undelivered count", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "PartyCount1020");
    const headers = { "User-Agent": userAgent1020, Authorization: `bearer ${player.token}` };
    const counted = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers,
      path: `/party/api/v1/Fortnite/user/${player.accountId}/notifications/undelivered/count` });
    assert.equal(counted.status, 200);
    assert.deepEqual(counted.body, { invites: 0, pings: 0 });
    const server = await dedicatedServerToken(backend.port);
    const other = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers: { ...headers, Authorization: `bearer ${server}` },
      path: `/party/api/v1/Fortnite/user/${player.accountId}/notifications/undelivered/count` });
    assert.equal(other.status, 403);
  } finally {
    await backend.close();
  }
});

test("10.20 answers a timeline with Season X's lobby", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonX1020");
    const headers = { "User-Agent": userAgent1020, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline", headers });
    assert.equal(timeline.status, 200);
    const names = timeline.body.channels["client-events"].states.flatMap(({ activeEvents }) => activeEvents.map(({ eventType }) => eventType));
    assert.ok(names.includes(lobbySeason10), JSON.stringify(names));
  } finally {
    await backend.close();
  }
});
