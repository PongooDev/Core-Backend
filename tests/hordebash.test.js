import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { rollContents, rollOptions } from "../src/cardpacks/contents.js";
import { activeEventFlags, configureEvents, hasEventEnded, hordeBash, isEventActive, roadTrip2018 } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { hordeBashQuests, scavengerLlama, scavengerTickets } from "../src/events/hordebash.js";
import { eventQuestLine } from "../src/events/quests.js";
import { hordePoints } from "../src/events/roadtrip2018.js";
import { getItem } from "../src/gamedata/items.js";
import { storefronts } from "../src/store/catalog.js";
import { hordeBashZones, hordeId } from "../src/world/horde.js";
import { worldInfo } from "../src/world/theaters.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 1.7.2's Horde Bash, the first Challenge the Horde (events/hordebash.js, world/horde.js).
const v172 = "3700114";
const v18 = "3724489";
const v50 = "4214610";
const now = new Date("2026-11-09T12:00:00Z");
const horde = (changelist) => inBuild(changelist, () => {
  const info = worldInfo(now);
  const index = info.theaters.findIndex((theater) => theater.uniqueId === hordeId);
  return index < 0 ? null : { theater: info.theaters[index], missions: info.missions[index].availableMissions, alerts: info.missionAlerts[index].availableMissionAlerts };
});
const versions = { [v172]: "Release-Cert", [v18]: "Release-Live", [v50]: "Release-5.0" };
const profileIdOf = (changelist) => (changelist === v50 ? "campaign" : "profile0");
function mcp(changelist, port, { accountId, token }, name, body = {}) {
  const text = JSON.stringify(body);
  return send({
    host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileIdOf(changelist)}&rvn=-1`,
    headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+${versions[changelist]}-CL-${changelist}`, Authorization: `bearer ${token}`,
      "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }
  }, text);
}
const fullProfile = (response) => response.body.profileChanges.find((change) => change.changeType === "fullProfileUpdate").profile;
const query = async (changelist, port, player) => fullProfile(await mcp(changelist, port, player, "QueryProfile"));
const questsOf = (profile) => Object.fromEntries(Object.entries(profile.items).filter(([, item]) => item.templateId.startsWith("Quest:"))
  .map(([itemId, item]) => [item.templateId.slice(6).toLowerCase(), { itemId, state: item.attributes.quest_state }]));
const amount = (profile, templateId) => Object.values(profile.items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
  .reduce((sum, item) => sum + item.quantity, 0);
function editProfile(backend, accountId, edit) {
  const file = path.join(backend.dataDir, "accounts", accountId, "profiles", "profile0.json");
  const profile = JSON.parse(fs.readFileSync(file, "utf8"));
  edit(profile);
  fs.writeFileSync(file, JSON.stringify(profile));
}

test("1.7.2 runs Horde Bash: EventFlag.Horde and its quests; 1.8 doesn't, and 5.0's Road Trip isn't it", () => {
  assert.deepEqual(activeEventFlags(v172), ["EventFlag.Horde"]);
  assert.ok(isEventActive(hordeBash, v172) && !isEventActive(roadTrip2018, v172));
  assert.ok(!isEventActive(hordeBash, v18) && hasEventEnded(hordeBash, v18));
  assert.ok(!isEventActive(hordeBash, v50) && isEventActive("EventFlag.Horde", v50));
  assert.deepEqual(inBuild(v172, eventQuests), hordeBashQuests, "every one is in 1.7.2's data");
  const line = inBuild(v172, () => eventQuestLine(hordeBash));
  assert.equal([...line].filter((questId) => questId.startsWith("hordequest_")).length, 29);
  assert.ok(line.has("hordequest_progression_twine_13") && line.has("scavengerquest_killhusks_10"));
  configureEvents({ mode: "off" });
  try {
    assert.deepEqual(inBuild(v172, eventQuests), []);
    assert.equal(horde(v172), null);
  } finally {
    configureEvents(null);
  }
});

test("1.7.2's Challenge the Horde: Fort Setup and fourteen zones from 5 to 76 power, behind the Storm Shield Defenses", () => {
  assert.equal(horde(v18), null);
  const { theater, missions, alerts } = horde(v172);
  assert.equal(theater.runtimeInfo.requirements.questDefinition, "/Game/Quests/Outpost/OutpostQuest_T1_L3.OutpostQuest_T1_L3");
  assert.equal(missions.length, 15);
  assert.ok(missions[0].missionGenerator.endsWith("MissionGen_BuildTheBase_C"));
  assert.ok(missions.slice(1).every((mission) => mission.missionGenerator.endsWith("MissionGen_ChallengeTheHorde_C")));
  assert.deepEqual(missions.slice(1).map((mission) => mission.missionDifficultyInfo.rowName), hordeBashZones.map(({ rowName }) => rowName));
  assert.equal(new Set(theater.tiles.map((tile) => tile.zoneTheme)).size, 15);
  assert.equal(new Set(theater.tiles.map((tile) => `${tile.xCoordinate},${tile.yCoordinate}`)).size, theater.tiles.length, "a hex each");
  // 1.7.1: Plankerton's third defense opens Stonewood's zones and Plankerton's first three.
  assert.deepEqual(theater.regions.slice(1, 8).map(({ requirements }) => requirements.questDefinition?.split(".").at(-1)),
    [undefined, undefined, undefined, "OutpostQuest_T2_L1", "OutpostQuest_T2_L2", "OutpostQuest_T2_L3", "OutpostQuest_T2_L4"]);

  assert.equal(alerts.length, 14);
  assert.ok(alerts.every((alert) => alert.categoryName === "HordeCategory"));
  const rewards = (index) => alerts.find((alert) => alert.tileIndex === missions[index].tileIndex).missionAlertRewards.items;
  assert.deepEqual(rewards(1), [{ itemType: scavengerTickets, quantity: 50 }, { itemType: hordePoints(1), quantity: 2 }]);
  assert.deepEqual(rewards(14), [{ itemType: scavengerTickets, quantity: 320 }, { itemType: hordePoints(4), quantity: 2 }]);
  inBuild(v172, () => {
    for (const { itemType } of missions.flatMap((mission) => mission.missionRewards.items)) assert.ok(getItem(itemType), itemType);
  });
});

test("the Scavenger Choice Llama sells for 1,000 Scavenger Tickets on 1.7.2 and gives a choice of the event's weapons or heroes", () => {
  const offer = (changelist) => inBuild(changelist, () => storefronts(null, now)).flatMap((storefront) => storefront.catalogEntries)
    .find((entry) => entry.itemGrants?.[0]?.templateId === scavengerLlama);
  assert.deepEqual([offer(v172).prices[0].currencySubType, offer(v172).prices[0].finalPrice], [scavengerTickets, 1000]);
  assert.equal(offer(v18), undefined);
  inBuild(v172, () => {
    for (let roll = 0; roll < 40; roll++) {
      const contents = rollContents(scavengerLlama);
      assert.ok(contents.length > 1);
      assert.equal(contents.filter(({ templateId }) => /^CardPack:cardpack_choice_(hero_)?scavenger_(vr|sr)$/.test(templateId)).length, 1);
    }
    for (const rarity of ["vr", "sr"]) {
      const seen = { weapon: new Set(), hero: new Set() };
      for (let roll = 0; roll < 200; roll++) {
        for (const [kind, pack] of [["weapon", "cardpack_choice_scavenger"], ["hero", "cardpack_choice_hero_scavenger"]]) {
          const options = rollOptions(`CardPack:${pack}_${rarity}`).map(({ itemType }) => itemType);
          assert.equal(new Set(options).size, 2, pack);
          for (const option of options) seen[kind].add(option);
        }
      }
      assert.equal(seen.weapon.size, 9, "nine Scavenger weapons");
      assert.ok([...seen.weapon].every((id) => id.includes("scavenger") && id.includes(`_${rarity}_`)));
      assert.equal(seen.hero.size, 4, "the four Scavenger heroes");
      assert.ok([...seen.hero].every((id) => /^Hero:hid_[a-z]+_011_/.test(id)));
    }
  });
});

test("a 1.7.2 player gets Horde Bash's quests, 1.8 turns the unspent tickets into llamas once, and 5.0 starts the horde quests over", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "HordeBash172");
    assert.equal((await mcp(v172, backend.port, player, "ClientQuestLogin")).status, 200);
    const quests = questsOf(await query(v172, backend.port, player));
    for (const questId of hordeBashQuests) assert.equal(quests[questId]?.state, "Active", questId);

    editProfile(backend, player.accountId, (profile) => {
      profile.items[quests.hordequest_hordeunlock.itemId].attributes.quest_state = "Completed";
      profile.items.tickets = { templateId: scavengerTickets, attributes: {}, quantity: 2400 };
    });
    const claimed = fullProfile(await mcp(v172, backend.port, player, "ClaimQuestReward", { questId: quests.hordequest_hordeunlock.itemId, selectedRewardIndex: -1 }));
    assert.equal(amount(claimed, scavengerTickets), 2500, "Trouble On the Horizon's 100 tickets");
    assert.equal(questsOf(claimed).hordequest_buildbase?.state, "Active");

    // 1.8: the event is over. Two llamas, the 500 left are lost, the unfinished quests go.
    await mcp(v18, backend.port, player, "ClientQuestLogin");
    const after = await query(v18, backend.port, player);
    assert.deepEqual([amount(after, scavengerTickets), amount(after, scavengerLlama)], [0, 2]);
    assert.ok(!Object.keys(questsOf(after)).some((questId) => questId.startsWith("scavengerquest_") || questId === "hordequest_buildbase"));
    assert.equal(questsOf(after).hordequest_hordeunlock.state, "Claimed");

    // 5.0's Road Trip has the same horde quests, from the start, once.
    await mcp(v50, backend.port, player, "ClientQuestLogin");
    const roadTrip = questsOf(await query(v50, backend.port, player));
    assert.equal(roadTrip.hordequest_hordeunlock.state, "Active");
    await mcp(v50, backend.port, player, "ClientQuestLogin");
    assert.equal(questsOf(await query(v50, backend.port, player)).hordequest_hordeunlock.itemId, roadTrip.hordequest_hordeunlock.itemId);
  } finally {
    backend.close();
  }
});

test("a player who did 5.0's horde quests first keeps them through 1.7.2 and back", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "RoadTripFirst");
    await mcp(v50, backend.port, player, "ClientQuestLogin");
    const { hordequest_hordeunlock: first } = questsOf(await query(v50, backend.port, player));
    editProfile(backend, player.accountId, (profile) => {
      profile.items[first.itemId].attributes.quest_state = "Claimed";
    });
    await mcp(v172, backend.port, player, "ClientQuestLogin");
    await mcp(v50, backend.port, player, "ClientQuestLogin");
    const { hordequest_hordeunlock: later } = questsOf(await query(v50, backend.port, player));
    assert.deepEqual(later, { itemId: first.itemId, state: "Claimed" });
  } finally {
    backend.close();
  }
});
