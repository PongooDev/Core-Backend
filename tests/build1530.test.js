import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { arena1521Rows } from "../src/events/arena1521.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents } from "../src/events/events.js";
import { legendaryQuestFlagsNow, legendaryQuestLootRows } from "../src/events/legendaryquests.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { hasLtm, ltmOn, ltms, playlistFirstWinRewards } from "../src/events/ltms.js";
import { competitiveCosmeticsLines } from "../src/events/update1530.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { toBuildPaths } from "../src/gamedata/world.js";
import { awardVictory, setUpAthena } from "../src/profiles/athena.js";
import { brokenChallenges, challengeWeekCount } from "../src/profiles/challenges.js";
import { changeTemplate, fullProfile, trackChanges, visibleChanges } from "../src/profiles/changes.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { rollWorkerAttributes } from "../src/profiles/workers.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.30 (CL-15341163, Update v15.30, 2 February 2021).
const v1530 = "15341163";
const v1521 = "15083856";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
const userAgent = `Fortnite/++Fortnite+Release-15.30-CL-${v1530} Windows/10.0.19041.1.256.64bit`;
const bounty = ["mandosBountySolo", "mandosBountyDuos", "mandosBountyTrios", "mandosBountySquads"];
const season = { mode: "auto", seasonStarts: { 15: "2020-12-02" } };

test("15.30 is known, with the season's builds and cards and every playlist 15.21 has", () => {
  assert.equal(versionOf(v1530), "15.30");
  assert.equal(new Date(releasedOn(v1530)).toISOString().slice(0, 10), "2021-02-02");
  assert.equal(getBuild({ get: () => userAgent }), v1530);
  assert.equal(battleBusGroupOf(v1530).id, "build1500");
  const held = (build) => ltms.filter(({ id }) => hasLtm(id, build)).map(({ id }) => id);
  const now = held(v1530);
  assert.deepEqual(held(v1521).filter((id) => !now.includes(id)), ["foodFight", "foodFight12", "siphonDuos", "foodFight16", "nflRumble", "foodFightDeepFried", "operationInfiltration"],
    "NFL Rumble has its own dates and picture on 15.30, and the others' playlists are not in its files");
  for (const id of [...bounty, "nflRumble2021"]) assert.ok(now.includes(id) && !held(v1521).includes(id), id);
  for (const card of ["season15", "mandalorian", "frostnite2020", "season11Lobby", "partyRoyaleStage1250", "legendaryQuests1530"]) assert.ok(eventCard(card).ranges.some(([first, last]) => first <= Number(v1530) && Number(v1530) <= last), card);
});

test("Mando's Bounty is on from 2 to 9 February and NFL Rumble from the 4th, each with Epic's own tile", () => {
  const on = (id, iso) => withEvents(season, () => inBuild(v1530, () => ltmOn(id, v1530, { ltmOriginalDates: true }, at(iso))));
  for (const id of bounty) assert.deepEqual(["2021-02-02T12:00:00Z", "2021-02-02T15:00:00Z", "2021-02-09T13:00:00Z", "2021-02-09T15:00:00Z"].map((iso) => on(id, iso)), [false, true, true, false], id);
  assert.deepEqual(["2021-02-03T15:00:00Z", "2021-02-05T00:00:00Z", "2021-02-10T00:00:00Z"].map((iso) => on("nflRumble2021", iso)), [false, true, false]);
  for (const size of ["Solo", "Duos", "Trios", "Squads"]) assert.match(epicPlaylistImageOf(`Playlist_Vendetta_${size}`, v1530), /MandoLTM/);
  assert.match(epicPlaylistImageOf("Playlist_Omaha", v1530), /NFL_SB55/);
  assert.doesNotMatch(epicPlaylistImageOf("Playlist_Omaha", v1521) ?? "", /NFL_SB55/);
});

test("a win in Mando's Bounty gives the Beskar Umbrella, once; a win elsewhere doesn't", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-build1530-"));
  try {
    inBuild(v1530, () => {
      const umbrella = "AthenaGlider:umbrella_vendetta";
      assert.ok(athenaCosmetics()[umbrella]);
      const playlist = ltms.find(({ id }) => id === "mandosBountyTrios").playlistId;
      assert.deepEqual(playlistFirstWinRewards(playlist), [umbrella]);
      assert.deepEqual(playlistFirstWinRewards(2), []);
      const session = openSession(createProfileStore(dir), "winner");
      setUpAthena(session);
      const held = () => Object.values(session.profile("athena").profile.items).filter(({ templateId }) => templateId.toLowerCase() === umbrella.toLowerCase()).length;
      const before = held();
      awardVictory(session, 2, true);
      assert.deepEqual([before, held()], [0, 0]);
      awardVictory(session, playlist, false);
      awardVictory(session, playlist, false);
      assert.equal(held(), 1);
    });
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test("15.30 has its own game data: eleven weeks of Epic and Legendary Quests", () => {
  inBuild(v1530, () => {
    assert.equal(dataBuild(v1530), v1530);
    assert.equal(challengeWeekCount(), 11);
  });
  assert.deepEqual(brokenChallenges.filter(({ builds }) => builds.includes(v1530)).map(({ quest }) => quest), ["quest_s15_milestone_complete_lquest_q05"]);
  withEvents(season, () => {
    const week = (iso) => legendaryQuestFlagsNow(at(iso), v1530).filter((name) => name.startsWith("EventFlag."));
    assert.deepEqual(week("2021-02-05T00:00:00Z"), ["EventFlag.LTQ_S15_Legendary_Week_10"]);
    assert.deepEqual(week("2021-02-12T00:00:00Z"), ["EventFlag.LTQ_S15_Legendary_Week_11"]);
    // Week 11's crossbow is in chests and floor loot that week only.
    const crossbow = (iso, build = v1530) => legendaryQuestLootRows(build, at(iso)).map(({ row, value }) => [row, value]);
    assert.deepEqual(crossbow("2021-02-12T00:00:00Z"), [["WorldList.AthenaLoot.Weapon.Crossbow.04", 1], ["Loot_AthenaFloorLoot_07", 0.2], ["Loot_AthenaTreasure_05", 0.14]]);
    assert.deepEqual(crossbow("2021-02-05T00:00:00Z"), []);
    assert.deepEqual(crossbow("2021-02-12T00:00:00Z", v1521), []);
  });
});

test("Save the World's map keeps its answers, with the packages 15.30 moved to its plugin named there", () => {
  const zone = "/Game/World/ZoneThemes/AD/BP_ZT_AD_Lakeside.BP_ZT_AD_Lakeside_C";
  const moved = JSON.stringify(inBuild(v1530, () => toBuildPaths({ zone })));
  assert.match(moved, /"\/SaveTheWorld\/World\/ZoneThemes\//i);
  assert.deepEqual(inBuild(v1521, () => toBuildPaths({ zone })), { zone });
  // A survivor's portrait too, the profile keeping the old name.
  const survivor = { templateId: "Worker:workerbasic_sr_t01", quantity: 1, attributes: inBuild(v1530, () => rollWorkerAttributes("Worker:workerbasic_sr_t01")) };
  assert.match(survivor.attributes.portrait, /^\/Game\/UI\/Icons\//);
  const sent = (build) => inBuild(build, () => fullProfile({ stats: {}, items: { one: survivor } })).items.one.attributes.portrait;
  assert.deepEqual([sent(v1521), sent(v1530)], [survivor.attributes.portrait, survivor.attributes.portrait.replace("/Game/", "/SaveTheWorld/")]);
  // As a change too, each still known by its template: without it the views of profile0 leave the item out.
  const tracker = trackChanges({ items: {}, stats: { attributes: {} } });
  tracker.addItem("one", survivor);
  tracker.addItem("two", { templateId: "Currency:mtxgiveaway", quantity: 1, attributes: {} });
  const changes = inBuild(v1530, () => visibleChanges(tracker.changes));
  assert.deepEqual(changes.map(changeTemplate), ["Worker:workerbasic_sr_t01", "Currency:mtxgiveaway"]);
  assert.match(changes[0].item.attributes.portrait, /^\/SaveTheWorld\//);
});

test("the Boundless outfits are out of competitive modes on 15.30 alone; Arena's loot needs no hotfix there", () => {
  const section = competitiveCosmeticsLines(v1530).join();
  const ids = [...section.matchAll(/"([^"]+)"/g)].map(([, id]) => id);
  assert.equal(ids.length, 10);
  inBuild(v1530, () => { const known = new Set(Object.keys(athenaCosmetics()).map((id) => id.toLowerCase())); for (const id of ids) assert.ok(known.has(id.toLowerCase()), id); });
  assert.deepEqual(competitiveCosmeticsLines(v1521), []);
  assert.deepEqual(arena1521Rows(v1530), []);
  assert.deepEqual([livingWorldRows(v1521).length > 0, livingWorldRows(v1530).length > 0], [false, true], "the IO Guards' switch is off in 15.30's data");
});

test("a 15.30 client logs in on a fresh backend: every request of its start is answered, on the day the build came out", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "Player1530");
    const request = async (method, path, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const answer = await send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      assert.ok(answer.status < 300, `${method} ${path}: ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
      return answer.body;
    };
    const mcp = (command, profile) => request("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, {});
    await request("GET", `/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-15.30-CL-${v1530}-Windows`)}`);
    const timeline = await request("GET", "/fortnite/api/calendar/v1/timeline");
    const { state, activeEvents } = timeline.channels["client-events"].states[0];
    assert.equal(state.seasonNumber, 15);
    assert.ok(activeEvents.some(({ eventType }) => eventType === "NewFire1"), "the Mandalorian");
    for (const [command, profile] of [["QueryProfile", "common_core"], ["ClientQuestLogin", "athena"], ["ClientQuestLogin", "campaign"], ["QueryProfile", "creative"],
      ["QueryProfile", "collections"], ["QueryProfile", "theater0"]]) assert.ok((await mcp(command, profile)).profileChanges.length, `${command} ${profile}`);
    const { storefronts } = await request("GET", "/fortnite/api/storefront/v2/catalog");
    assert.ok(storefronts.find(({ name }) => name === "BRWeeklyStorefront").catalogEntries.length > 0);
    const page = await request("GET", "/content/api/pages/fortnite-game");
    assert.ok(page.battleroyalenewsv2 && page.radiostations !== null);
    const game = String(await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini"));
    assert.match(game, /CosmeticsBlacklistedByHotfixInCompetitive=\("AthenaCharacter:CID_855_/);
    assert.equal(game.split("[/Script/FortniteGame.FortGameInstance]").length, 2, "one section");
    await request("GET", "/fortnite/api/storefront/v2/keychain?numKeysDownloaded=0");
  } finally {
    backend.close();
  }
});
