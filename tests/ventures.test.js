import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { activeEventFlags, configureEvents } from "../src/events/events.js";
import { venturesFlag, venturesQuests, venturesTheaterProfile } from "../src/events/ventures.js";
import { getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { promoteItem, recycleXpRefund, upgradeItem } from "../src/profiles/upgrades.js";
import { settleVentures, ventureLevelOf, ventureXpOfPack } from "../src/profiles/ventures.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { promoteItemCommand } from "../src/services/mcp/commands/Upgrades.js";
import { eventStoreEnds, eventStoreInstanceNow, eventStoreOffers, eventStorefront, season13EventItems } from "../src/store/eventstore.js";
import { isVentures, venturesId } from "../src/world/ventures.js";
import { worldInfo } from "../src/world/theaters.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Save the World's Ventures on 13.30 (CL-13884634): the Blasted Badlands season, from its unlock to the hero Dennis.
const v1330 = "13884634";
const v1320 = "13777676";
const v1340 = "14113327";
const v1400 = "14211474";
const season = JSON.parse(fs.readFileSync(new URL("../gamedata/ventures.json", import.meta.url), "utf8")).RoadTrip;
const dennis = "hero:hid_ninja_040_dennis_sr_t01";
const xp = "AccountResource:phoenixxp";

const withSession = (run, build = v1330) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-ventures-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "venturer")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const itemsOf = (session, profileId = "profile0") => Object.values(session.profile(profileId).profile.items);
const amountOf = (session, templateId, profileId) => itemsOf(session, profileId)
  .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).reduce((sum, { quantity }) => sum + quantity, 0);
const complete = (session, questId) => {
  const { profile } = session.profile("profile0");
  const itemId = findQuestItem(profile, questId);
  assert.ok(itemId, `${questId} is held`);
  completeQuest(session, itemId);
  // One with a reward the client can show waits for its claim.
  if (profile.items[itemId].attributes.quest_state === "Completed") claimQuest(session, itemId);
};
const holds = (session, questId) => Boolean(findQuestItem(session.profile("profile0").profile, questId));
const unlock = (session) => {
  grant(session, "Quest:outpostquest_t1_l3", 1);
  complete(session, "outpostquest_t1_l3");
  settleVentures(session, grant);
};

test("the Blasted Badlands theater opens with 13.30: every zone with four solo missions' kinds and a group one, Seasonal XP and the Rage Meter", () => {
  inBuild(v1330, () => {
    assert.ok(activeEventFlags(v1330).includes(venturesFlag));
    const info = worldInfo(new Date());
    const index = info.theaters.findIndex(({ uniqueId }) => uniqueId === venturesId);
    const theater = info.theaters[index];
    assert.ok(isVentures(theater.uniqueId));
    assert.equal(theater.theaterSlot, 2);
    assert.match(theater.runtimeInfo.requirements.questDefinition, /OutpostQuest_T1_L3/i);
    const { availableMissions } = info.missions[index];
    const zones = new Set();
    for (const mission of availableMissions) {
      const row = mission.missionDifficultyInfo.rowName;
      const [, group, zone] = /^Theater_Phoenix_(Group_)?Zone(\d\d)$/.exec(row);
      zones.add(zone);
      const rewards = mission.missionRewards.items.map(({ itemType }) => itemType.toLowerCase());
      assert.ok(rewards.some((itemType) => itemType.startsWith("cardpack:zcp_phoenixxp_t")), `${row}: ${rewards}`);
      assert.ok(mission.missionModifiers.items.some(({ itemType }) => /gm_phoenix_ragemeter/i.test(itemType)), row);
      if (group) assert.ok(availableMissions.some((other) => other.missionDifficultyInfo.rowName === `Theater_Phoenix_Zone${zone}`));
    }
    assert.equal(zones.size, 13);
    assert.ok(info.missionAlerts[index].availableMissionAlerts.length >= 13);
  });
  inBuild(v1320, () => {
    assert.ok(!activeEventFlags(v1320).includes(venturesFlag));
    assert.ok(!worldInfo(new Date()).theaters.some(({ uniqueId }) => isVentures(uniqueId)));
  });
  assert.deepEqual(eventCard("ventures").ranges, [[13884634, 14211474]]);
});

test("Stonewood's third Storm Shield Defense opens Ventures: the hidden tutorial and the first quest of each chain", () => withSession((session) => {
  settleVentures(session, grant);
  for (const questId of venturesQuests) assert.ok(!holds(session, questId), questId);
  unlock(session);
  assert.ok(holds(session, "phoenixquest_tutorial_theater"));
  for (const questId of venturesQuests) assert.ok(holds(session, questId), questId);
  const before = itemsOf(session).length;
  settleVentures(session, grant);
  assert.equal(itemsOf(session).length, before, "given once");
}));

test("a mission's Seasonal XP reaches a level: its rewards, its power and the client's notice", () => withSession((session) => {
  unlock(session);
  const second = season.levels[1];
  assert.equal(ventureLevelOf(season, 0), 1);
  assert.equal(ventureLevelOf(season, second.totalRequiredXp - 1), 1);
  assert.equal(ventureLevelOf(season, second.totalRequiredXp), 2);
  const [{ templateId, quantity }] = rollContents("CardPack:zcp_phoenixxp_t01");
  assert.equal(templateId.toLowerCase(), xp.toLowerCase());
  assert.equal(quantity, ventureXpOfPack(1));

  grant(session, "AccountResource:phoenixxp_reward", second.totalRequiredXp - 1);
  assert.equal(amountOf(session, "AccountResource:phoenixxp_reward"), 0, "the quests' XP is the same XP");
  assert.equal(session.notices.length, 0);
  grant(session, templateId, 1);
  assert.equal(amountOf(session, xp), second.totalRequiredXp);
  assert.deepEqual(session.notices.map(({ type, level }) => [type, level]), [["phoenixLevelUp", 2]]);
  assert.equal(session.notices[0].loot.items.length, second.rewards.length);
  for (const { templateId: power, quantity: amount } of second.hiddenRewards) assert.ok(amountOf(session, power) >= amount, power);
}));

test("every venture level's rewards exist on 13.30, and the ten past level 50 come round again", () => withSession((session) => {
  unlock(session);
  const last = season.levels.at(-1);
  grant(session, xp, last.totalRequiredXp);
  assert.deepEqual(session.notices.map(({ level }) => level), Array.from({ length: 49 }, (_, index) => index + 2));
  for (const { level, loot } of session.notices) assert.equal(loot.items.length, season.levels[level - 1].rewards.length, `level ${level}`);
  for (const fort of ["fortitude", "offense", "resistance", "technology"]) assert.ok(amountOf(session, `Stat:${fort}_phoenix`) > 0, fort);
  session.notices.length = 0;
  grant(session, xp, season.postMaxXpRequired * 11);
  assert.deepEqual(session.notices.map(({ level }) => level), Array.from({ length: 11 }, (_, index) => index + 51));
  assert.deepEqual(session.notices[10].loot.items.map(({ itemType }) => itemType), session.notices[0].loot.items.map(({ itemType }) => itemType));
}));

test("13.40's level table adds the hero loadout's tutorials and four team perks to five levels, which 13.30's hasn't", () => {
  const added = ["Quest:tutorial_loadout_support1", "Quest:tutorial_loadout_support2", "Quest:tutorial_loadout_teamperkandsupport3", "Quest:tutorial_loadout_support4",
    "Quest:tutorial_loadout_support5", "TeamPerk:tpid_dimmak", "TeamPerk:tpid_keepout", "TeamPerk:tpid_longarmofthelaw", "TeamPerk:tpid_recycling"];
  for (const [build, given] of [[v1330, []], [v1340, added]]) withSession((session) => {
    unlock(session);
    const before = added.filter((templateId) => amountOf(session, templateId) > 0);
    assert.deepEqual(before, []);
    grant(session, xp, season.levels[11].totalRequiredXp);
    assert.deepEqual(added.filter((templateId) => amountOf(session, templateId) > 0), given, build);
    assert.deepEqual(session.notices.map(({ loot }) => loot.items.length), season.levels.slice(1, 12).map(({ rewards }) => rewards.length), "they aren't shown");
  }, build);
  // Stonewood's own quests give the same ones: an account that has them gets no second.
  withSession((session) => {
    unlock(session);
    for (const templateId of added) grant(session, templateId, 1);
    grant(session, xp, season.levels[11].totalRequiredXp);
    assert.deepEqual(added.map((templateId) => itemsOf(session).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).length), added.map(() => 1));
  }, v1340);
});

test("Imposter! leads to the hero Dennis and on to its end; the season's chains pay Venture XP to their twelfth", () => withSession((session) => {
  unlock(session);
  const chain = (first) => {
    const done = [];
    for (let questId = first; questId;) {
      complete(session, questId);
      done.push(questId);
      const { rewards = [], hiddenRewards = [] } = getQuest(questId);
      questId = [...rewards, ...hiddenRewards].map(({ templateId }) => templateId.toLowerCase()).find((templateId) => templateId.startsWith("quest:"))?.slice("quest:".length);
      if (/_a[1-7]$/.test(done.at(-1))) assert.equal(amountOf(session, dennis), 0, "Dennis is the eighth's");
    }
    return done;
  };
  assert.equal(chain("phoenix_gathercollect_quest_a1").length, 15);
  assert.equal(amountOf(session, dennis), 1);
  for (const first of venturesQuests.slice(1)) {
    const before = amountOf(session, xp);
    assert.equal(chain(first).length, 12, first);
    assert.ok(amountOf(session, xp) > before, first);
  }
}));

test("another season starts without the last one's XP, power and backpack, and leaves the rest; the same season keeps them", () => withSession((session) => {
  unlock(session);
  grant(session, xp, season.levels[9].totalRequiredXp);
  session.profile(venturesTheaterProfile).addItem("wood", { templateId: "WorldItem:wooditemdata", attributes: {}, quantity: 50 });
  settleVentures(session, grant);
  assert.equal(amountOf(session, xp), season.levels[9].totalRequiredXp);
  for (const id of ["profile0", venturesTheaterProfile]) session.profile(id).profile.coreVentureSeason = "NewBeginnings";
  settleVentures(session, grant);
  assert.equal(amountOf(session, xp), 0);
  assert.ok(!itemsOf(session).some(({ templateId }) => /^stat:\w+_phoenix$/i.test(templateId)));
  assert.equal(amountOf(session, "WorldItem:wooditemdata", venturesTheaterProfile), 0);
  assert.ok(holds(session, "outpostquest_t1_l3"));
  assert.equal(session.profile("profile0").profile.coreVentureSeason, "RoadTrip");
}));

test("13.40 and 14.00 play the same season: going there and back, twice, keeps the XP, the power and the backpack", () => withSession((session) => {
  const login = (build) => inBuild(build, () => clientQuestLogin({ session, notifications: [], profileId: "profile0" }));
  const held = () => [amountOf(session, xp), amountOf(session, "Stat:fortitude_phoenix"), amountOf(session, "WorldItem:wooditemdata", venturesTheaterProfile),
    session.profile("profile0").profile.coreVentureSeason];
  login(v1340);
  unlock(session);
  grant(session, xp, season.levels[9].totalRequiredXp);
  session.profile(venturesTheaterProfile).addItem("wood", { templateId: "WorldItem:wooditemdata", attributes: {}, quantity: 50 });
  const before = held();
  assert.ok(before[1] > 0);
  assert.equal(before[3], "RoadTrip");
  for (const build of [v1400, v1340, v1400, v1340]) {
    login(build);
    assert.deepEqual(held(), before, build);
  }
  inBuild(v1400, () => grant(session, xp, season.levels[10].totalRequiredXp - season.levels[9].totalRequiredXp));
  assert.equal(session.notices.at(-1).level, 11, "14.00 goes on from there");
}, v1340));

test("a Supercharger takes a level 50 hero to 60 in five steps of two", () => withSession((session) => {
  const evolved = dennis.replace("_t01", "_t05");
  grant(session, evolved, 1);
  const tracker = session.profile("profile0");
  const id = Object.keys(tracker.profile.items).find((key) => tracker.profile.items[key].templateId.toLowerCase() === evolved);
  grant(session, "AccountResource:heroxp", 100000000);
  grant(session, "AccountResource:reagent_people", 100000);
  grant(session, "AccountResource:reagent_promotion_heroes", 4);
  assert.throws(() => promoteItem(session, id), /level/, "below its highest level");
  tracker.setItemAttribute(id, "level", 50);
  for (let step = 1; step <= 4; step++) {
    promoteItem(session, id);
    assert.equal(tracker.profile.items[id].attributes.level, 50 + 2 * step);
  }
  assert.throws(() => promoteItem(session, id), undefined, "no Supercharger left");
  grant(session, "AccountResource:reagent_promotion_heroes", 2);
  promoteItem(session, id);
  assert.equal(tracker.profile.items[id].attributes.level, 60);
  assert.throws(() => promoteItem(session, id), /5 promotions/);
}));

test("14.00 promotes a hero in the collection book: the level goes to the book's hero, the cost comes from the account", () => withSession((session) => {
  const book = session.profile("collection_book_people0");
  book.addItem("slotted", { templateId: dennis.replace("_t01", "_t05"), attributes: { level: 50 }, quantity: 1 });
  grant(session, "AccountResource:heroxp", 100000000);
  grant(session, "AccountResource:reagent_people", 100000);
  grant(session, "AccountResource:reagent_promotion_heroes", 1);
  const promote = (profileId) => promoteItemCommand({ req: { body: { targetItemId: "slotted" } }, session, profileId });
  assert.throws(() => promote("profile0"), /not found/);
  promote("collection_book_people0");
  assert.equal(book.profile.items.slotted.attributes.level, 52);
  assert.throws(() => promote("collection_book_people0"), /reagent_promotion_heroes/, "the Supercharger is spent");
}, v1400));

test("an account that finished Stonewood's third defense on an earlier build has Ventures at its first login on 13.30", () => withSession((session) => {
  const login = () => clientQuestLogin({ session, notifications: [], profileId: "profile0" });
  for (const build of ["12870710", v1320]) inBuild(build, () => {
    login();
    if (!holds(session, "outpostquest_t1_l3")) grant(session, "Quest:outpostquest_t1_l3", 1);
    const { profile } = session.profile("profile0");
    if (profile.items[findQuestItem(profile, "outpostquest_t1_l3")].attributes.quest_state === "Active") complete(session, "outpostquest_t1_l3");
    login();
    for (const questId of ["phoenixquest_tutorial_theater", ...venturesQuests]) assert.ok(!holds(session, questId), `${questId} on ${build}`);
  });
  login();
  for (const questId of ["phoenixquest_tutorial_theater", ...venturesQuests]) assert.ok(holds(session, questId), questId);
  const theater = worldInfo(new Date()).theaters.find(({ uniqueId }) => isVentures(uniqueId));
  const unlock = theater.runtimeInfo.requirements.questDefinition.split(".").pop().toLowerCase();
  const { profile } = session.profile("profile0");
  assert.equal(profile.items[findQuestItem(profile, unlock)].attributes.quest_state, "Claimed", "what the theater asks for");
}));

test("an item promoted past level 50 stays what it is on the builds before 13.30, and gives its XP back there", () => withSession((session) => {
  const tracker = session.profile("profile0");
  const id = "promoted";
  tracker.addItem(id, { templateId: "Hero:hid_commando_grenadegun_sr_t05", attributes: { level: 60 }, quantity: 1 });
  for (const build of ["12870710", "13498980", v1320, v1330]) inBuild(build, () => {
    clientQuestLogin({ session, notifications: [], profileId: "profile0" });
    assert.equal(tracker.profile.items[id].attributes.level, 60, build);
    assert.throws(() => upgradeItem(session, id), /highest level/, build);
    assert.ok(recycleXpRefund(tracker.profile.items[id]).quantity >= 372500, `${build}: at least a level 50 hero's`);
  });
  assert.equal(recycleXpRefund(tracker.profile.items[id]).quantity, 590000);
}));

test("over the wire: the zone's backpack is theater2, saved for the next login; a won mission pays Seasonal XP, and its alert's claim tells the client the levels reached", async () => {
  const backend = await startBackend();
  const agent = `game=Fortnite, engine=UE4, build=++Fortnite+Release-13.30-CL-${v1330}`;
  try {
    const { accountId, token } = await userLogin(backend.port, "Venturer");
    const dedicated = await dedicatedServerToken(backend.port);
    const request = (kind, bearer) => (command, profileId, body = {}) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${accountId}/${kind}/${command}?profileId=${profileId}&rvn=-1`,
      headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${bearer}` } }, JSON.stringify(body));
    const server = request("dedicated_server", dedicated);
    const client = request("client", token);
    const profileOf = async (profileId) => (await server("QueryProfile", profileId)).body.profileChanges[0].profile;

    const starters = ({ items }) => Object.values(items).filter(({ templateId }) => /_c_ore_t00$|^ammo:/i.test(templateId))
      .map(({ templateId, quantity, attributes }) => [templateId.split(":")[1].toLowerCase(), quantity, attributes.durability]).sort();
    const given = starters(await profileOf(venturesTheaterProfile));
    assert.deepEqual(given, [["ammodatabulletslight", 222, undefined], ["ammodatabulletsmedium", 102, undefined], ["wid_assault_auto_c_ore_t00", 1, 125],
      ["wid_assault_semiauto_c_ore_t00", 1, 125], ["wid_edged_sword_medium_c_ore_t00", 1, 125], ["wid_pistol_semiauto_c_ore_t00", 1, 125]]);
    assert.equal(starters(await profileOf("theater0")).length, 0, "Stonewood's backpack gets none");
    assert.equal((await server("LockProfiles", venturesTheaterProfile)).status, 200);
    assert.equal((await server("InitializeTheater", venturesTheaterProfile)).status, 200);
    const empty = { baseCommandRevision: 0, addRequests: [], removeRequests: [], changeQuantityRequests: [], changeAttributesRequests: [], changeStatRequests: [] };
    const saved = await server("BatchUpdatePlayer", venturesTheaterProfile, { outpostItemUpdate: empty, questObjectiveUpdates: [], theaterItemUpdate: { ...empty,
      addRequests: [{ itemId: "0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9", templateId: "WorldItem:wooditemdata", quantity: 40, attributes: { level: 1 } }] } });
    assert.equal(saved.status, 200);
    assert.equal((await server("UnlockProfiles", venturesTheaterProfile)).status, 200);
    const wood = ({ items }) => Object.values(items).filter(({ templateId }) => /wooditemdata/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);
    const venture = await profileOf(venturesTheaterProfile);
    assert.equal(wood(venture), 40);
    assert.deepEqual(starters(venture), given, "the first zone keeps them");
    assert.equal(venture.stats.attributes.player_loadout.bPlayerIsNew, false);
    assert.equal(wood(await profileOf("theater0")), 0, "the other theaters' backpack is another");

    assert.equal((await client("ClientQuestLogin", "campaign")).status, 200);
    assert.ok(!Object.keys((await client("QueryProfile", "campaign")).body.profileChanges[0].profile).some((key) => /^core/.test(key)), "Core's notes stay here");

    // A won Venture mission with an alert: its Seasonal XP pack, and the alert's for the claim.
    const info = (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/game/v2/world/info",
      headers: { "User-Agent": agent, Authorization: `bearer ${token}` } })).body;
    const missionAlert = info.missionAlerts.find(({ theaterId }) => theaterId === venturesId).availableMissionAlerts.at(-1);
    const mission = info.missions.find(({ theaterId }) => theaterId === venturesId).availableMissions.find(({ tileIndex }) => tileIndex === missionAlert.tileIndex);
    const host = await userLogin(backend.port, "CoreServer1");
    const zone = { worldId: "", theaterId: venturesId, theaterMissionId: mission.missionGuid, theaterMissionAlertId: missionAlert.missionAlertGuid, zoneThemeClass: "" };
    const registered = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/fortnite/api/matchmaking/session",
      headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${host.token}` } }, JSON.stringify({
      ownerId: host.accountId, ownerName: "CoreServer1", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777, maxPublicPlayers: 4,
      maxPrivatePlayers: 0, buildUniqueId: v1330, attributes: { ZONEINSTANCEID_s: JSON.stringify(zone), GAMEMODE_s: "FORTPVE" } }));
    const ended = await server("EndPrimaryMission", "campaign", { matchmakingSessionId: registered.body.id, missionName: "m", missionStatus: "Succeeded", advance: [] });
    assert.equal(ended.status, 200);
    const after = (await client("QueryProfile", "campaign")).body.profileChanges[0].profile;
    const held = Object.values(after.items).find(({ templateId }) => /cardpack:zcp_phoenixxp/i.test(templateId));
    assert.match(held.attributes.pack_source, /^Mission/);
    const xpOf = ({ items }) => Object.values(items).find(({ templateId }) => templateId.toLowerCase() === xp.toLowerCase())?.quantity ?? 0;
    assert.ok(after.stats.attributes.mission_alert_redemption_record.pendingMissionAlertRewards.items.some(({ itemType }) => /zcp_phoenixxp/i.test(itemType)));
    const claimed = await client("ClaimMissionAlertRewards", "campaign");
    assert.equal(claimed.status, 200);
    const levels = claimed.body.notifications.filter(({ type }) => type === "phoenixLevelUp");
    assert.equal(levels[0].level, 2);
    assert.equal(levels[0].loot.items.length, season.levels[1].rewards.length);
    assert.ok(xpOf((await client("QueryProfile", "campaign")).body.profileChanges[0].profile) > xpOf(after), "the alert's Venture XP");
  } finally {
    backend.close();
  }
});

test("13.00's to 13.40's Event Store is Season 13's, each item from its day in Epic's reports and only where the build has it; 12.61's stays as it was", () => {
  const at = (build, iso, run) => {
    configureEvents({ mode: "auto", seasonStarts: { 12: "2020-02-20", 13: "2020-06-17" } });
    try {
      return inBuild(build, () => run(new Date(iso)));
    } finally {
      configureEvents(null);
    }
  };
  const offered = (build, iso) => at(build, iso, (now) => eventStoreOffers(now)[eventStorefront].map(({ templateId }) => templateId.toLowerCase()));
  inBuild(v1330, () => season13EventItems.forEach(({ templateId }) => assert.ok(getItem(templateId), `${templateId} is in 13.30's data`)));
  const luna = "hero:hid_ninja_029_dinoninja_sr_t01";
  const jess = "hero:hid_outlander_zoneharvest_blockbuster_sr_t01";
  const halloween = "hero:hid_commando_032_halloweensoldier_sr_t01";
  assert.equal(offered(v1330, "2020-07-22T12:00:00Z").length, 8, "the 6.17 and 6.30 reports' items");
  assert.ok(!offered(v1330, "2020-07-24T12:00:00Z").includes(luna));
  assert.ok(offered(v1330, "2020-07-25T12:00:00Z").includes(luna), "Paleo Luna, 24 July 8 PM ET");
  assert.ok(!offered(v1330, "2020-07-31T12:00:00Z").includes(jess));
  const august = offered(v1330, "2020-08-01T12:00:00Z");
  assert.equal(august.length, 10, "Archaeolo-Jess, 31 July 8 PM ET");
  assert.ok(!offered(v1330, "2020-07-22T12:00:00Z").includes(halloween), "no Season 11 hero in July");
  assert.equal(at(v1330, "2020-07-22T12:00:00Z", eventStoreInstanceNow), "Season13.STWSpecialEventStoreFront");
  assert.equal(at(v1330, "2020-07-22T12:00:00Z", eventStoreEnds).stwEventStoreEnd.toISOString(), "2020-08-27T00:00:00.000Z");
  assert.deepEqual(offered(v1320, "2020-08-01T12:00:00Z"), august, "13.20 has all ten");
  const added = (build, day) => offered(build, day).filter((id) => !august.includes(id));
  const [dennisJr, pound, ramirez, sledgehammer] = ["hero:hid_constructor_029_radstoryconstructor_sr_t01", "schematic:sid_blunt_hammer_boombox_sr_ore_t01",
    "hero:hid_commando_011_f_v1_roadtrip_sr_t01", "hero:hid_commando_gunheadshot_m_v1_roadtrip_sr_t01"];
  assert.deepEqual(["2020-08-07", "2020-08-08", "2020-08-15", "2020-08-22"].map((day) => added(v1340, `${day}T12:00:00Z`)),
    [[], [dennisJr, pound], [dennisJr, pound, ramirez], [dennisJr, pound, ramirez, sledgehammer]], "the 8.5 and 8.18 reports' items, on 13.40");
  assert.deepEqual(added(v1330, "2020-08-22T12:00:00Z"), [], "13.30 has their data, but had left when they came");
  const v1300 = "13649278";
  const lacking = inBuild(v1300, () => season13EventItems.filter(({ templateId, fromBuild }) => !fromBuild && !getItem(templateId)).map(({ templateId }) => templateId.toLowerCase()));
  assert.deepEqual(lacking, ["hero:hid_commando_039_pajama_party_sr_t01", "hero:hid_ninja_039_dino_ninja_sr_t01"]);
  assert.deepEqual(offered(v1300, "2020-08-01T12:00:00Z"), august.filter((id) => !lacking.includes(id)));
  assert.equal(at("13498980", "2020-06-01T12:00:00Z", eventStoreInstanceNow), "Season12.STWSpecialEventStoreFront");
});

test("a Venture backpack's starter weapons come once, with the backpack: not again when they are gone, nor to one made before", () => {
  const isStarter = ({ templateId }) => /_c_ore_t00$/i.test(templateId);
  const reopened = (build, change, play = () => {}) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-ventures-"));
    try {
      inBuild(build, () => {
        const session = openSession(createProfileStore(dir), "venturer");
        change(session.profile(venturesTheaterProfile));
        session.commit();
      });
      return inBuild(v1330, () => {
        const session = openSession(createProfileStore(dir), "venturer");
        play(session);
        session.commit();
        return itemsOf(openSession(createProfileStore(dir), "venturer"), venturesTheaterProfile);
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
  const login = (session) => {
    unlock(session);
    grant(session, xp, season.levels[1].totalRequiredXp);
  };
  assert.equal(reopened(v1330, () => {}, login).filter(isStarter).length, 4, "a login and a level leave the four");
  const emptied = (tracker) => Object.keys(tracker.profile.items).forEach((itemId) => tracker.removeItem(itemId));
  assert.equal(reopened(v1330, emptied).length, 0, "an emptied backpack stays empty");
  assert.equal(reopened(v1320, () => {}).length, 0, "no season, no weapons, and none for a backpack that was there");
});
