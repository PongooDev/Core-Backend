import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { doorToDarknessEventQuests, season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { hexsylvaniaVentureFlag } from "../src/events/ventures.js";
import { questIdOf } from "../src/profiles/quests.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { getDifficulty } from "../src/gamedata/world.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { worldInfo } from "../src/world/theaters.js";
import { venturesId } from "../src/world/ventures.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Save the World on 14.20 (CL-14354056), Epic's Homebase Status Report of 23 September 2020: The Door to Darkness again, and the Husk
// Grinder, Dirge Song, JONESEE-BOT and the Grave Digger in the Event Store.
const v1420 = "14354056";
const v1410 = "14312695";
const v1400 = "14211474";
const v1101 = "9728272";
const willow = "Hero:hid_outlander_031_halloweenoutlander_sr_t01";
const line = ["s11_landmark_quest_e1", "s11_fetch_quest_e2", "s11_destroy_quest_e3", "s11_gathercollect_quest_e4", "s11_fetch_quest_e5", "s11_destroy_quest_e6",
  "s11_fetch_quest_e7", "s11_landmark_quest_e8"];

const withSession = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-door1420-"));
  try {
    return run(openSession(createProfileStore(dir), "guest"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const profileOf = (session) => session.profile("profile0").profile;
const amountOf = (session, templateId) => Object.values(profileOf(session).items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
  .reduce((sum, { quantity }) => sum + quantity, 0);
const stateOf = (session, questId) => profileOf(session).items[findQuestItem(profileOf(session), questId)]?.attributes.quest_state;
const login = (session, build) => inBuild(build, () => clientQuestLogin({ session, notifications: [], profileId: "profile0" }));
const finish = (session, build, questId) => inBuild(build, () => {
  const itemId = findQuestItem(profileOf(session), questId);
  assert.ok(itemId, `${questId} is held`);
  if (stateOf(session, questId) === "Active") completeQuest(session, itemId);
  if (stateOf(session, questId) === "Completed") claimQuest(session, itemId);
});
const unlockVentures = (session, build) => {
  if (!stateOf(session, "outpostquest_t1_l3")) inBuild(build, () => grant(session, "Quest:outpostquest_t1_l3", 1));
  finish(session, build, "outpostquest_t1_l3");
  login(session, build);
};
const lineStates = (session) => Object.fromEntries(line.map((questId) => [questId, stateOf(session, questId)]).filter(([, state]) => state));
const venture = (build, iso) => inBuild(build, () => {
  const info = worldInfo(new Date(iso));
  const index = info.theaters.findIndex(({ uniqueId }) => uniqueId === venturesId);
  return { theater: info.theaters[index], missions: info.missions[index].availableMissions };
});
const nameOf = ({ missionGenerator }) => missionGenerator.split(".").pop().replace(/^MissionGen_|_C$/g, "");

test("14.20 serves the quest pages' flag, 14.10 doesn't", () => {
  assert.ok(activeEventFlags(v1420).includes(season11Fortnitemares1));
  assert.ok(!activeEventFlags(v1410).includes(season11Fortnitemares1));
  assert.deepEqual(eventCard("doorToDarkness2020").ranges, [[14354056, 14643651]]);
});

test("the quest line comes with Ventures and runs from Night 1 to one Willow, paying Candy and Gold", () => withSession((session) => {
  login(session, v1420);
  assert.deepEqual(lineStates(session), {});
  unlockVentures(session, v1420);
  assert.deepEqual(lineStates(session), { [line[0]]: "Active" });
  const [candy, gold] = ["AccountResource:eventcurrency_candy", "AccountResource:eventcurrency_scaling"].map((templateId) => amountOf(session, templateId));
  for (const questId of line) finish(session, v1420, questId);
  assert.equal(amountOf(session, "AccountResource:eventcurrency_candy") - candy, 1500);
  assert.equal(amountOf(session, "AccountResource:eventcurrency_scaling") - gold, 200);
  assert.equal(amountOf(session, willow), 1);
  login(session, v1420);
  assert.equal(amountOf(session, willow), 1);
  assert.deepEqual(new Set(Object.values(lineStates(session))), new Set(["Claimed"]));
}));

test("whoever finished it on 11.01 keeps it finished with the one Willow; a broken-off line goes on where it stopped", () => {
  withSession((session) => {
    login(session, v1101);
    for (const questId of line) finish(session, v1101, questId);
    assert.equal(amountOf(session, willow), 1);
    unlockVentures(session, v1420);
    assert.equal(amountOf(session, willow), 1);
    assert.deepEqual(new Set(Object.values(lineStates(session))), new Set(["Claimed"]));
    assert.equal(Object.values(profileOf(session).items).filter((item) => line.includes(questIdOf(item))).length, 8);
  });
  withSession((session) => {
    login(session, v1101);
    for (const questId of line.slice(0, 3)) finish(session, v1101, questId);
    login(session, "14113327"); // 13.40 doesn't run it: the open quest goes.
    assert.equal(stateOf(session, line[3]), undefined);
    unlockVentures(session, v1420);
    assert.deepEqual(lineStates(session), { [line[0]]: "Claimed", [line[1]]: "Claimed", [line[2]]: "Claimed", [line[3]]: "Active" });
  });
});

test("the Venture's lowest zone has the line's three missions every day on 14.20, and 14.10 has none", () => {
  for (const day of ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-09"]) {
    const { theater, missions } = venture(v1420, `${day}T12:00:00Z`);
    const linked = missions.filter(({ tileIndex }) => theater.tiles[tileIndex].linkedQuests.length);
    assert.deepEqual(linked.map(nameOf), ["Day1", "SurviveTheNight", "Day18257"]);
    assert.deepEqual(linked.map(({ tileIndex }) => theater.tiles[tileIndex].zoneTheme.split(".").pop()),
      ["BP_ZT_TRV_HauntedHotel_C", "BP_ZT_TRV_HauntedHotel_Replay_C", "BP_ZT_TRV_HauntedHotel_Aged_C"]);
    assert.deepEqual(linked.map(({ tileIndex }) => theater.tiles[tileIndex].linkedQuests.length), [1, 6, 1]);
    inBuild(v1420, () => {
      const lowest = Math.min(...missions.map(({ missionDifficultyInfo }) => getDifficulty(missionDifficultyInfo.rowName).difficulty));
      for (const { missionDifficultyInfo } of linked) assert.equal(getDifficulty(missionDifficultyInfo.rowName).difficulty, lowest);
    });
    assert.ok(venture(v1410, `${day}T12:00:00Z`).missions.every((mission) => !/^Day/.test(nameOf(mission))));
  }
});

test("an admin's custom flag runs the line as the build's own does: 11.01's at the login, 14.20's with the Venture and its missions", () => {
  configureEvents({ mode: "custom", customFlags: [season11Fortnitemares1, hexsylvaniaVentureFlag] });
  try {
    for (const build of [v1101, "10481509", "14113327", v1410]) assert.deepEqual(inBuild(build, () => doorToDarknessEventQuests()), [line[0]], build);
    withSession((session) => {
      login(session, v1420);
      assert.deepEqual(lineStates(session), {});
      unlockVentures(session, v1420);
      assert.deepEqual(lineStates(session), { [line[0]]: "Active" });
    });
    const { theater, missions } = venture(v1420, "2026-12-24T12:00:00Z");
    assert.equal(missions.filter(({ tileIndex }) => theater.tiles[tileIndex].linkedQuests.length).length, 3);
    configureEvents({ mode: "custom", customFlags: [] });
    assert.deepEqual(inBuild(v1101, () => doorToDarknessEventQuests()), []);
  } finally {
    configureEvents(null);
  }
});

const huskGrinder = "Schematic:sid_edged_axe_blackmetal_sr_ore_t01";
const dirgeSong = "Schematic:sid_pistol_singleburst_blackmetal_sr_ore_t01";
const jonesee = "Hero:hid_commando_032_halloweensoldier_sr_t01";
const graveDigger = "Schematic:sid_assault_auto_halloween_sr_ore_t01";

test("the Event Store: two Black Metal weapons with 14.20, JONESEE-BOT from 3 October 00:00 UTC, the Grave Digger from the 10th", () => {
  configureEvents({ mode: "auto", seasonStarts: { 14: "2020-08-27" } });
  try {
    const offered = (build, iso) => inBuild(build, () => eventStoreOffers(new Date(iso))[eventStorefront].map(({ templateId }) => templateId)
      .filter((templateId) => [huskGrinder, dirgeSong, jonesee, graveDigger].includes(templateId)));
    assert.deepEqual(offered(v1420, "2020-08-27T12:00:00Z"), [huskGrinder, dirgeSong]);
    assert.deepEqual(offered(v1420, "2020-10-02T23:59:00Z"), [huskGrinder, dirgeSong]);
    assert.deepEqual(offered(v1420, "2020-10-03T00:00:00Z"), [huskGrinder, dirgeSong, jonesee]);
    assert.deepEqual(offered(v1420, "2020-10-09T23:59:00Z"), [huskGrinder, dirgeSong, jonesee]);
    assert.deepEqual(offered(v1420, "2020-10-10T00:00:00Z"), [huskGrinder, dirgeSong, jonesee, graveDigger]);
    for (const build of [v1400, v1410]) assert.deepEqual(offered(build, "2020-10-20T12:00:00Z"), [], build);
    const others = inBuild(v1420, () => eventStoreOffers(new Date("2020-10-20T12:00:00Z"))[eventStorefront].map(({ templateId }) => templateId));
    for (const templateId of ["Hero:hid_ninja_018_sr_t01", "Schematic:sid_edged_sword_blackmetal_sr_ore_t01"]) assert.ok(others.includes(templateId), templateId);
  } finally {
    configureEvents(null);
  }
});

test("a 14.20 client gets the four in its catalog's Event Store and buys one for Gold", async () => {
  const start = new Date(Date.now() - (Date.parse("2020-10-11") - Date.parse("2020-08-27"))).toISOString().slice(0, 10);
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "Shopper1420");
    configureEvents({ mode: "auto", seasonStarts: { 14: start } });
    const headers = { "User-Agent": "Fortnite/++Fortnite+Release-14.20-CL-14354056 Windows/10.0.26100.1.256.64bit", Authorization: `bearer ${token}` };
    const command = (name, profileId, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1` }, JSON.stringify(body));
    const catalog = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/storefront/v2/catalog", headers });
    const { catalogEntries } = catalog.body.storefronts.find(({ name }) => name === eventStorefront);
    const entryOf = (templateId) => catalogEntries.find(({ itemGrants }) => itemGrants.some((item) => item.templateId === templateId));
    assert.deepEqual([huskGrinder, dirgeSong, jonesee, graveDigger].map((templateId) => entryOf(templateId)?.prices[0].finalPrice), [1680, 1680, 2800, 1680]);

    await command("ClientQuestLogin", "campaign");
    const store = createProfileStore(backend.dataDir);
    const session = openSession(store, accountId);
    inBuild(v1420, () => {
      grant(session, "AccountResource:eventcurrency_scaling", 5000);
      session.commit();
    });
    const { offerId, prices: [price] } = entryOf(huskGrinder);
    const buy = () => command("PurchaseCatalogEntry", "common_core", { offerId, purchaseQuantity: 1, currency: price.currencyType, currencySubType: price.currencySubType, expectedTotalPrice: price.finalPrice, gameContext: "" });
    const bought = await buy();
    assert.equal(bought.status, 200, JSON.stringify(bought.body));
    const campaign = await command("QueryProfile", "campaign");
    const items = Object.values(campaign.body.profileChanges[0].profile.items);
    assert.ok(items.some(({ templateId }) => templateId.toLowerCase() === huskGrinder.toLowerCase()));
    assert.notEqual((await buy()).status, 200, "one of each");
  } finally {
    configureEvents(null);
    backend.close();
  }
});
