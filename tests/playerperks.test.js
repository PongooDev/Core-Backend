import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { activeEventFlags, configureEvents, factionLtmMaxLevelCalendarEvent, lteTechRelease1220HF } from "../src/events/events.js";
import { athenaPlayerPerks } from "../src/gamedata/athena.js";
import { addFactionXp, playerPerksNeedSettling, settlePlayerPerks } from "../src/profiles/playerperks.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 12.20's Spy Games factions (Core-Backend #518): the athena profile holds the build's two PlayerTech items, whose level 1
// is the lobby's starter tech, and the faction choice is the favorite one.
const v1221 = "12353830";
const v1210 = "11883027";
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const client = (port, player, agent) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, profile: response.body?.profileChanges?.[0]?.profile };
};
const factionItems = (profile) => Object.entries(profile.items).filter(([, item]) => item.templateId.toLowerCase().startsWith("playertech:"));

test("12.21's data has the two Spy Games factions; 12.10's none", () => {
  assert.deepEqual(Object.keys(inBuild(v1221, athenaPlayerPerks)).sort(), ["PlayerTech:ptid_spyteam_01", "PlayerTech:ptid_spyteam_02"]);
  assert.equal(inBuild(v1221, athenaPlayerPerks)["PlayerTech:ptid_spyteam_02"].name, "SHADOW");
  assert.deepEqual(inBuild(v1210, athenaPlayerPerks), {});
});

test("12.21's athena gets both faction items at level 1, unseen, no faction; choosing one and marking them seen sticks", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Factions1221");
    const athena = client(backend.port, player, agentOf("12.21", v1221));
    let profile = (await athena("QueryProfile")).profile;
    const items = factionItems(profile);
    assert.deepEqual(items.map(([, item]) => item.templateId).sort(), ["PlayerTech:ptid_spyteam_01", "PlayerTech:ptid_spyteam_02"]);
    for (const [, item] of items) {
      assert.equal(item.attributes.level, 1, "level 1: the starter tech");
      assert.equal(item.attributes.favorite, 0);
      assert.equal(item.attributes.item_seen, 0);
    }

    // The faction screen sets the chosen one's favorite (and clears the other's); the HQ computer marks them seen.
    const shadow = items.find(([, item]) => item.templateId.endsWith("_02"))[0];
    const ghost = items.find(([, item]) => item.templateId.endsWith("_01"))[0];
    assert.equal((await athena("SetItemFavoriteStatus", { targetItemId: shadow, bFavorite: true })).status, 200);
    assert.equal((await athena("SetItemFavoriteStatus", { targetItemId: ghost, bFavorite: false })).status, 200);
    assert.equal((await athena("MarkItemSeen", { itemIds: [shadow, ghost] })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.items[shadow].attributes.favorite, 1);
    assert.equal(profile.items[ghost].attributes.favorite, 0);
    assert.equal(profile.items[shadow].attributes.item_seen, 1);
    assert.equal(factionItems(profile).length, 2, "not given twice");

    // 12.10's data has no factions: its athena gets none, and the same account's are kept from its client.
    const older = await userLogin(backend.port, "Factions1210");
    const old = client(backend.port, older, agentOf("12.10", v1210));
    assert.equal(factionItems((await old("QueryProfile")).profile).length, 0);
    const same = client(backend.port, player, agentOf("12.10", v1210));
    assert.equal(factionItems((await same("QueryProfile")).profile).length, 0);
    assert.equal(factionItems((await athena("QueryProfile")).profile).length, 2, "the profile keeps them");
  } finally {
    backend.close();
  }
});

// A match's faction XP (CoreV2's recordresults accolades' secondaryXp): the chosen faction's item levels on
// Athena_Season12_Intel (5 XP a level) up to LevelCaps' 10, or 18 while EventFlag.LTE_TechRelease_12.20_HF is served (12.21 serves it).
test("12.21's faction XP levels the chosen faction, five XP a level, up to level 18", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-perks-"));
  try {
    inBuild(v1221, () => {
      const session = openSession(createProfileStore(dir), "a1221000000000000000000000000001");
      const tracker = session.profile("athena");
      if (playerPerksNeedSettling(tracker.profile)) settlePlayerPerks(tracker);
      const faction = (suffix) => Object.entries(tracker.profile.items).find(([, item]) => item.templateId.toLowerCase().endsWith(suffix));
      const win = (count) => ({ templateId: "Accolades:AccoladeID_CobaltRoundWin", count, medal: false,
        secondaryXp: [{ type: "Accolade.Metadata.SecondaryXp.Faction", xp: 1 }] });
      assert.equal(addFactionXp(session, [win(3)]), 0, "no faction chosen: nothing");
      const [shadowId] = faction("_02");
      tracker.setItemAttribute(shadowId, "favorite", 1);
      assert.equal(addFactionXp(session, [win(3), { templateId: "Accolades:x", count: 9, medal: false }]), 3);
      assert.deepEqual([faction("_02")[1].attributes.level, faction("_02")[1].attributes.xp, faction("_02")[1].attributes.earned_xp], [1, 3, 3]);
      assert.equal(addFactionXp(session, [win(4)]), 4);
      assert.deepEqual([faction("_02")[1].attributes.level, faction("_02")[1].attributes.xp, faction("_02")[1].attributes.previous_level], [2, 2, 1]);
      assert.equal(faction("_02")[1].attributes.earned_xp, 2, "earned_xp is what is left into level 2, not the 7 earned (CoreV2 #1100)");
      // CoreV2 #1100's match: 3 XP into level 1, 3 more: level 2 with 1 towards level 3.
      const [ghostId] = faction("_01");
      tracker.setItemAttribute(shadowId, "favorite", 0);
      tracker.setItemAttribute(ghostId, "favorite", 1);
      addFactionXp(session, [win(3)]);
      addFactionXp(session, [win(1), { ...win(1), templateId: "Accolades:AccoladeId_SearchSupplyDrop_Infiltration" }, { ...win(1), templateId: "Accolades:AccoladeID_InfiltrationWin" }]);
      assert.deepEqual(["level", "xp", "earned_xp", "previous_level"].map((key) => faction("_01")[1].attributes[key]), [2, 1, 1, 1]);
      tracker.setItemAttribute(ghostId, "favorite", 0);
      tracker.setItemAttribute(shadowId, "favorite", 1);
      addFactionXp(session, [win(500)]);
      assert.equal(faction("_02")[1].attributes.level, 18, "LevelCaps' 18 under EventFlag.LTE_TechRelease_12.20_HF");
      assert.equal(faction("_01")[1].attributes.level, 2, "the other faction keeps its level");
      assert.equal(addFactionXp(session, [{ ...win(2), secondaryXp: [{ type: "Accolade.Metadata.SecondaryXp.Other", xp: 1 }] }]), 0);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// A faction item saved with earned_xp over all its levels (998b41c8's) is settled to the XP into its level, which the
// tech screen and CacheRoundStartInfo read (CoreV2 #1100).
test("12.21's athena settles a faction item's earned_xp to the XP into its level", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-perks-"));
  try {
    inBuild(v1221, () => {
      const session = openSession(createProfileStore(dir), "a1221000000000000000000000000003");
      const tracker = session.profile("athena");
      settlePlayerPerks(tracker);
      assert.equal(playerPerksNeedSettling(tracker.profile), false);
      const [id, item] = Object.entries(tracker.profile.items).find(([, entry]) => entry.templateId.toLowerCase().endsWith("_01"));
      tracker.setItemAttribute(id, "level", 2);
      tracker.setItemAttribute(id, "xp", 1);
      tracker.setItemAttribute(id, "earned_xp", 6);
      assert.equal(playerPerksNeedSettling(tracker.profile), true);
      settlePlayerPerks(tracker);
      assert.deepEqual([item.attributes.level, item.attributes.xp, item.attributes.earned_xp], [2, 1, 1]);
      assert.equal(playerPerksNeedSettling(tracker.profile), false);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// 12.21 serves the cap's flag and calendar event (Update v12.20's hotfix); the admin switch takes it off, so the cap is 10.
test("12.21 serves EventFlag.LTE_TechRelease_12.20_HF; 12.10 doesn't; off, the faction stops at level 10", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-perks-"));
  try {
    assert.deepEqual([lteTechRelease1220HF, factionLtmMaxLevelCalendarEvent].filter((flag) => activeEventFlags(v1221).includes(flag)),
      [lteTechRelease1220HF, factionLtmMaxLevelCalendarEvent]);
    assert.ok(!activeEventFlags(v1210).includes(lteTechRelease1220HF));
    configureEvents({ mode: "auto", season4Flags: { overrides: { [lteTechRelease1220HF]: "off" } } });
    inBuild(v1221, () => {
      const session = openSession(createProfileStore(dir), "a1221000000000000000000000000002");
      const tracker = session.profile("athena");
      if (playerPerksNeedSettling(tracker.profile)) settlePlayerPerks(tracker);
      const [id, item] = Object.entries(tracker.profile.items).find(([, entry]) => entry.templateId.toLowerCase().endsWith("_01"));
      tracker.setItemAttribute(id, "favorite", 1);
      addFactionXp(session, [{ templateId: "Accolades:AccoladeID_CobaltRoundWin", count: 500, medal: false,
        secondaryXp: [{ type: "Accolade.Metadata.SecondaryXp.Faction", xp: 1 }] }]);
      assert.equal(item.attributes.level, 10);
    });
  } finally {
    configureEvents(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
