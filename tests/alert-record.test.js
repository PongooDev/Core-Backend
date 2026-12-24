import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { alertsRemaining, completeMissionAlert, emptyAlertRecord } from "../src/profiles/alerts.js";
import { fullProfile, trackChanges, visibleChanges } from "../src/profiles/changes.js";
import { worldInfo } from "../src/world/theaters.js";
import { send, startBackend, userLogin } from "./helpers.js";

// CoreV2 #1212: Save the World's map hung on 1.7.2 because its claim record named a category the client's enum lacks (profiles/changes.js).
const name = "mission_alert_redemption_record";
// EFortMissionAlertCategory by build: 1.7.2's exe, 1.8.2 to 1.9.1's SDKs; 1.10, 1.11 and 2.1 by their tables.
const enums = {
  "3700114": ["General", "Horde", "Storm", "StormLow"],
  "3724489": ["General", "Halloween", "Horde", "Storm", "StormLow"],
  "3775276": ["General", "Halloween", "Horde", "Storm", "StormLow"],
  "3790078": ["General", "Halloween", "Horde", "Storm", "StormLow"],
  "3807424": ["General", "Halloween", "Horde", "MiniBoss", "Storm", "StormLow", "Survival3Day", "Survival7Day"],
  "3825894": ["General", "Halloween", "Horde", "MiniBoss", "Storm", "StormLow", "Survival3Day", "Survival7Day"]
};
const keys = (record) => Object.keys(record.lastClaimTimesMap).sort();
const profileWith = (record) => ({ version: "", wipeNumber: 1, stats: { attributes: { level: 5, [name]: record } }, items: {} });

test("a new claim record has the build's own categories", () => {
  for (const [build, names] of Object.entries(enums)) assert.deepEqual(inBuild(build, () => keys(emptyAlertRecord())), names, build);
});

test("each build is sent the claims of its own categories, whole and as a change; the saved record keeps them all", () => {
  const saved = inBuild("3807424", emptyAlertRecord);
  saved.lastClaimTimesMap.StormLow.missionAlertGUIDs[0] = "done";
  saved.lastClaimTimesMap.MiniBoss.missionAlertGUIDs[0] = "boss";
  const before = structuredClone(saved);
  for (const [build, names] of Object.entries(enums)) {
    inBuild(build, () => {
      const profile = profileWith(saved);
      const sent = fullProfile(profile).stats.attributes;
      assert.deepEqual(keys(sent[name]), names, build);
      assert.equal(sent.level, 5);
      assert.equal(sent[name].lastClaimTimesMap.StormLow.missionAlertGUIDs[0], "done");
      assert.deepEqual(sent[name].pendingMissionAlertRewards, saved.pendingMissionAlertRewards);

      const tracker = trackChanges(profile);
      tracker.setStat(name, saved);
      tracker.setStat("level", 6);
      const [change, other] = visibleChanges(tracker.changes);
      assert.deepEqual(keys(change.value), names, build);
      assert.deepEqual(other, { changeType: "statModified", name: "level", value: 6 });
      assert.equal(profile.stats.attributes[name], saved);
    });
  }
  assert.deepEqual(saved, before);
});

test("builds without the enum, and a record they can read as it is, are sent it untouched", () => {
  const saved = inBuild("3807424", emptyAlertRecord);
  for (const build of ["3541083", "3841827", "4402180", "5046157", "13498980", "14113327"]) {
    inBuild(build, () => {
      const profile = profileWith(saved);
      assert.equal(fullProfile(profile).stats, profile.stats, build);
    });
  }
  inBuild("3700114", () => {
    const profile = profileWith(emptyAlertRecord());
    assert.equal(fullProfile(profile).stats, profile.stats);
    assert.equal(fullProfile({ ...profile, stats: { attributes: {} } }).stats.attributes[name], undefined);
  });
});

test("1.7.2: an account whose record has Halloween and MiniBoss is sent neither, by its client's or the gameserver's commands", async () => {
  const agent = "game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-3700114";
  const backend = await startBackend();
  try {
    const { accountId, token } = await userLogin(backend.port, "AlertRecord");
    const mcp = async (command, body = {}) => {
      const text = JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=profile0&rvn=-1`,
        headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
    };
    const sent = (response) => response.body.profileChanges.find(({ changeType }) => changeType === "fullProfileUpdate").profile.stats.attributes[name];
    assert.deepEqual(keys(sent(await mcp("QueryProfile"))), enums["3700114"]);

    const file = path.join(backend.dataDir, "accounts", accountId, "profiles", "profile0.json");
    const profile = JSON.parse(fs.readFileSync(file, "utf8"));
    profile.stats.attributes[name] = inBuild("3807424", emptyAlertRecord);
    fs.writeFileSync(file, JSON.stringify(profile));
    for (const command of ["QueryProfile", "ClientQuestLogin"]) assert.deepEqual(keys(sent(await mcp(command))), enums["3700114"], command);
    assert.deepEqual(keys(JSON.parse(fs.readFileSync(file, "utf8")).stats.attributes[name]), enums["3807424"]);
  } finally {
    backend.close();
  }

  // Every category the map's alerts ask the record for is in it.
  inBuild("3700114", () => {
    const record = emptyAlertRecord();
    const alerts = worldInfo(new Date("2026-12-24T12:00:00Z")).missionAlerts.flatMap(({ availableMissionAlerts }) => availableMissionAlerts);
    assert.ok(alerts.some(({ categoryName }) => categoryName === "StormLowCategory"));
    for (const { categoryName } of alerts) assert.ok(alertsRemaining(record, new Date("2026-12-24T12:00:00Z"), categoryName) > 0, categoryName);
  });
});

test("1.7.2's Horde claims: six a day of the same alert, sent under Horde with the build's own categories only", () => {
  inBuild("3700114", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const horde = worldInfo(now).missionAlerts.flatMap(({ theaterId, availableMissionAlerts }) => availableMissionAlerts.map((alert) => ({ theaterId, alert })))
      .find(({ alert }) => alert.categoryName === "HordeCategory");
    assert.ok(horde, "Horde Bash's map has them");
    // An account that has also played 1.11, whose record has Halloween and MiniBoss.
    const profile = profileWith(inBuild("3807424", emptyAlertRecord));
    const tracker = trackChanges(profile);
    const session = { profile: () => tracker };
    for (let claim = 1; claim <= 6; claim++) assert.equal(completeMissionAlert(session, horde.theaterId, horde.alert, now), true, `claim ${claim}`);
    assert.equal(completeMissionAlert(session, horde.theaterId, horde.alert, now), false, "a seventh");

    const sent = fullProfile(profile).stats.attributes[name];
    assert.deepEqual(keys(sent), enums["3700114"]);
    assert.deepEqual(sent.lastClaimTimesMap.Horde.missionAlertGUIDs, Array(6).fill(horde.alert.missionAlertGuid));
    for (const change of visibleChanges(tracker.changes)) assert.deepEqual(keys(change.value), enums["3700114"]);
    assert.equal(alertsRemaining(sent, now, "HordeCategory"), 0);
    assert.equal(alertsRemaining(sent, now, "StormLowCategory"), 4);
    assert.equal(alertsRemaining(sent, new Date("2026-12-25T12:00:01Z"), "HordeCategory"), 6);
  });
});
