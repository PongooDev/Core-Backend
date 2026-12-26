import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { buildVersions, releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, oroCalendarEvent, sanitizeDatedFlags, spyGamesCalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, configureEvents, lobbySeason11, lobbySeason12, season12 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { ltms } from "../src/events/ltms.js";
import { lteOro, oroFlagsNow, oroStates } from "../src/events/oro.js";
import { season4Flag } from "../src/events/season4flags.js";
import { lteSpyGames, spyGamesStates } from "../src/events/spygames.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason, seasonLevels } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { upgradeData } from "../src/gamedata/upgrades.js";
import { addSeasonXp, athenaNeedsSetUp, athenaQuestLogin, recordMatchProgress, setUpAthena } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { researchCurve } from "../src/research/stats.js";
import { eventStoreOffers, eventStorefront, weeklyStorefront } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 12.21 (CL-12353830, Update v12.21, 24 March 2020), Chapter 2 Season 2's build after Update v12.20's Spy Games, on its
// own data (gamedata/12353830).
const v1221 = "12353830";
const v1210 = "11883027";
const lower = (id) => id.toLowerCase();
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const season12Config = (dated = {}) => ({ mode: "auto", seasonStarts: { 12: "2020-02-20" }, datedFlags: sanitizeDatedFlags(dated) });

test("12.21 is CL-12353830 on its own data, still Chapter 2 Season 2, with its new cosmetics", () => {
  assert.equal(versionOf(v1221), "12.21");
  assert.deepEqual(allowedBuildList(["12.21"]), [v1221]);
  assert.equal(dataBuild(v1221), v1221);
  assert.equal(dataBuild(v1210), v1210, "12.10 keeps its own data");
  assert.equal(releasedOn(v1221), Date.UTC(2020, 2, 24));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  const season = inBuild(v1221, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [12, "BRSeason12", 100]);
  assert.deepEqual(inBuild(v1221, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards]),
    inBuild(v1210, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards]), "the Battle Pass is 12.10's");
  const cosmetics = Object.keys(inBuild(v1221, athenaCosmetics)).map(lower);
  const older = Object.keys(inBuild(v1210, athenaCosmetics)).map(lower);
  assert.ok(cosmetics.includes("athenacharacter:cid_725_athena_commando_f_agentx"));
  assert.ok(!older.includes("athenacharacter:cid_725_athena_commando_f_agentx"), "Envoy isn't 12.10's");
  assert.ok(cosmetics.includes("athenapickaxe:pickaxe_id_350_thegoldenskeleton"), "Oro's pickaxe (12.10's paks have it already)");
  const schedules = inBuild(v1221, athenaChallengeSchedules);
  assert.equal(schedules.schedule_ltm_s12_spygames.eventName, lteSpyGames);
  assert.equal(schedules.season12_schedule_event_oro.eventName, lteOro);
  assert.equal(schedules.season12_donut_schedule.eventName, lobbySeason12, "12.21 tags Deadpool's schedule with the lobby's flag");
});

test("12.21's lobby flags: LobbySeason11 and LobbySeason12, no Season12; the Deadpool days counted by LobbySeason12", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1221);
    for (const flag of [lobbySeason11, lobbySeason12]) assert.ok(flags.includes(flag), flag);
    assert.ok(!flags.includes(season12), "12.21's paks have no EventFlag.Season12");
    assert.ok(activeEventFlags(v1210).includes(season12), "12.10 keeps it");
  });
  const day = (build, flag) => withConfig(season12Config(), () => inBuild(build, () => eventDaysOf(flag, at("2020-03-25T12:00:00Z"))));
  assert.equal(day(v1221, lobbySeason12), 34);
  assert.equal(day(v1210, season12), 34);
  assert.equal(day(v1221, season12), null);
});

test("12.21's playlists: 12.10's, the Chapter 2 intro, Season 2's modes and the Spy Games Operations by their days", () => {
  assert.ok(apolloIntroBuilds.includes(Number(v1221)));
  assert.deepEqual(buildPlaylists[v1221], buildPlaylists[v1210]);
  const ltm = (id) => ltms.find((entry) => entry.id === id);
  const on = (id, build) => {
    const [first, last] = ltm(id).builds;
    return Number(first) <= Number(build) && Number(build) <= Number(last);
  };
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout"]) {
    assert.ok(on(id, v1221), id);
  }
  assert.ok(!on("operationDropzone", v1210) && !on("operationKnockout", v1210), "12.10 has no Operations");
  assert.deepEqual([ltm("operationDropzone").playlistName, ltm("operationDropzone").playlistId], ["Playlist_Rumble_Op", 280]);
  assert.deepEqual(ltm("operationKnockout").playlistTeams, { maxTeamCount: 16, maxTeamSize: 4, maxSquadSize: 4 });
  assert.deepEqual(ltm("teamRumbleSeason12").playlistTeams, { maxTeamCount: 2, maxTeamSize: 20, maxSquadSize: 4 });
});

test("Spy Games on 12.21: its challenges' flags from 17 March 2020 to the season's end; the admin card and switch", () => {
  const on = (iso, config = season12Config(), build = v1221) =>
    withConfig(config, () => (spyGamesStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const all = [lteSpyGames, spyGamesCalendarEvent].sort();
  assert.deepEqual(on("2020-03-17T13:00:00Z"), []);
  assert.deepEqual(on("2020-03-17T14:00:00Z"), all);
  assert.deepEqual(on("2020-06-16T12:00:00Z"), all);
  assert.deepEqual(on("2020-03-20T00:00:00Z", season12Config(), v1210), [], "12.10 has no Spy Games");
  assert.deepEqual(on("2020-03-20T00:00:00Z", season12Config({ spyGames1221: { mode: "off" } })), []);
  assert.equal(datedEvent("spyGames1221").challenges, "Schedule_LTM_S12_SpyGames");
  assert.ok(season4Flag(lteSpyGames));
  assert.deepEqual(eventCard("spyGames1221").ranges, [[12353830, 13498980]], "12.30 to 12.61 keep Spy Games");
});

test("Awaken Oro on 12.21: its challenges' flags from 25 to 31 March 2020", () => {
  const on = (iso, config = season12Config()) =>
    withConfig(config, () => (oroStates(at(iso), v1221)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const all = [lteOro, oroCalendarEvent].sort();
  assert.deepEqual(on("2020-03-25T12:00:00Z"), []);
  assert.deepEqual(on("2020-03-25T13:00:00Z"), all);
  assert.deepEqual(on("2020-03-31T12:59:00Z"), all);
  assert.deepEqual(on("2020-03-31T13:00:00Z"), []);
  assert.deepEqual(withConfig(season12Config(), () => oroFlagsNow(at("2020-03-28T00:00:00Z"), v1221)).sort(), all);
  assert.deepEqual(eventCard("oro1221").ranges, [[12353830, 12624643]], "12.30 keeps the Oro data");
});

// Season 12's replay set so that the real clock stands at a day of Epic's season.
const onReplay = (iso, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2020-02-20T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 12: new Date(start).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1221-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1221000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("12.21's quest login gives the Spy Games and Oro challenges in their days", () => {
  const held = (session) => Object.values(session.profile("athena").profile.items).map(({ templateId }) => lower(templateId));
  onReplay("2020-03-28T12:00:00Z", () => withSession(v1221, (session) => {
    athenaQuestLogin(session);
    const items = held(session);
    for (const id of ["challengebundleschedule:schedule_ltm_s12_spygames", "quest:quest_operation_winmatch",
      "challengebundleschedule:season12_schedule_event_oro"]) assert.ok(items.includes(id), id);
  }));
  onReplay("2020-03-20T12:00:00Z", () => withSession(v1221, (session) => {
    athenaQuestLogin(session);
    const items = held(session);
    assert.ok(items.includes("challengebundleschedule:schedule_ltm_s12_spygames"));
    assert.ok(!items.includes("challengebundleschedule:season12_schedule_event_oro"), "Oro waits for 25 March");
  }));
});

// CoreV2 #1079: Spy Games' "Win a match in Operation matches" (win_match_operation, AthenaRank "Athena.Rank == 1") and
// "Eliminate Players in Operation matches" (eliminate_players_operation, Kill) ask for Athena.Playlist.Spygames, counted from
// the match results. Operation: Dropzone's id is Team Rumble's (280), so they count by the context tags CoreV2 reports.
test("12.21's Operation challenges count a Dropzone match by the report's context tags, not Team Rumble's shared id", () => {
  const progress = (session) => {
    const items = Object.values(session.profile("athena").profile.items);
    const of = (templateId, name) => items.find((item) => lower(item.templateId) === templateId)?.attributes[`completion_${name}`] ?? 0;
    return [of("quest:quest_operation_winmatch", "quest_operation_winmatch_obj"), of("quest:quest_operation_eliminateplayers", "quest_operation_eliminateplayers_obj")];
  };
  onReplay("2020-03-28T12:00:00Z", () => withSession(v1221, (session) => {
    athenaQuestLogin(session);
    recordMatchProgress(session, 280, { place: 1, kills: 3, maxTeamSize: 16 });
    assert.deepEqual(progress(session), [0, 0], "the id alone is Team Rumble's");
    recordMatchProgress(session, 280, { place: 1, kills: 2, maxTeamSize: 16, contextTags: ["Athena.Playlist.TeamRumble", "Athena.Playlist"] });
    assert.deepEqual(progress(session), [0, 0], "a Team Rumble match");
    recordMatchProgress(session, 280, { place: 2, kills: 4, maxTeamSize: 16, contextTags: ["Athena.Playlist.Spygames", "Athena.Playlist"] });
    assert.deepEqual(progress(session), [0, 4], "a lost Dropzone match counts its eliminations");
    recordMatchProgress(session, 280, { place: 1, kills: 1, maxTeamSize: 16, contextTags: ["Athena.Playlist.Spygames", "Athena.Playlist"] });
    assert.deepEqual(progress(session), [1, 5], "and a won one the win");
    recordMatchProgress(session, 24524, { place: 3, kills: 2, maxTeamSize: 4 });
    assert.deepEqual(progress(session), [1, 7], "Knockout's own id is Spy Games'");
  }));
});

test("Save the World's stores on 12.21: the Ausfeger in the Weekly Store from 19 March, Four Leaf Wildcat from 21 March to 4 April", () => {
  const offered = (build, iso, storefronts = [eventStorefront, weeklyStorefront]) => withConfig(season12Config(), () => {
    const offers = inBuild(build, () => eventStoreOffers(new Date(iso)));
    return storefronts.flatMap((name) => offers[name]).map(({ templateId, itemGrants }) => lower(templateId ?? itemGrants[0].templateId));
  });
  const sniper = "schematic:sid_sniper_fleming_sr_ore_t01";
  const wildcat = "hero:hid_commando_013_stpatricks_f_v1_sr_t01";
  assert.ok(!offered(v1221, "2020-03-18T12:00:00Z").includes(sniper));
  assert.ok(offered(v1221, "2020-03-20T12:00:00Z", [weeklyStorefront]).includes(sniper));
  assert.ok(!offered(v1221, "2020-03-27T12:00:00Z").includes(sniper));
  assert.ok(!offered(v1221, "2020-03-20T12:00:00Z").includes(wildcat));
  assert.ok(offered(v1221, "2020-03-22T12:00:00Z", [eventStorefront]).includes(wildcat));
  assert.ok(!offered(v1221, "2020-04-05T12:00:00Z").includes(wildcat));
  assert.ok(!offered(v1210, "2020-03-22T12:00:00Z").includes(wildcat), "12.10's store is as it was");
  const highland = "hero:hid_commando_013_stpatricks_f_v2_sr_t01";
  const potshot = "schematic:sid_explosive_fleming_sr_ore_t01";
  assert.ok(!offered(v1221, "2020-03-27T12:00:00Z").includes(highland));
  assert.ok(offered(v1221, "2020-03-28T12:00:00Z", [eventStorefront]).includes(highland), "the v12.20 Content Update's Highland Warrior Wildcat");
  assert.ok(!offered(v1221, "2020-04-04T12:00:00Z").includes(highland));
  assert.ok(!offered(v1210, "2020-03-28T12:00:00Z").includes(highland));
  assert.ok(!offered(v1221, "2020-03-25T12:00:00Z").includes(potshot));
  assert.ok(offered(v1221, "2020-03-26T12:00:00Z", [weeklyStorefront]).includes(potshot), "the v12.20 Content Update's Potshot");
  assert.ok(!offered(v1221, "2020-03-26T12:00:00Z").includes(sniper));
  assert.ok(!offered(v1221, "2020-04-02T12:00:00Z").includes(potshot));
  assert.ok(!offered(v1210, "2020-03-26T12:00:00Z").includes(potshot));
});

// 12.21's saved loadouts (UFortMcpProfileSubgame): loadouts[0] is the locker the player wears, saved ones follow it.
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const client = (port, player, agent, profileId) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, body: response.body, profile: response.body?.profileChanges?.[0]?.profile };
};

test("12.21's saved loadouts: CopyCosmeticLoadout saves and wears, SetActiveLoadoutIndex wears, DeleteCosmeticLoadout, SetRandomCosmeticLoadout", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Loadouts1221");
    const athena = client(backend.port, player, agentOf("12.21", v1221), "athena");
    let profile = (await athena("QueryProfile")).profile;
    const lockerId = profile.stats.attributes.loadouts[0];
    assert.equal(profile.items[lockerId].templateId, "CosmeticLocker:cosmeticlocker_athena");
    assert.equal(profile.stats.attributes.active_loadout_index, 0);
    // The new-preset button reads the locker last_applied_loadout names (Core-Backend #539).
    assert.equal(profile.stats.attributes.last_applied_loadout, lockerId);
    const dances = Object.keys(profile.items).filter((id) => id.toLowerCase().startsWith("athenadance:"));
    const firstDance = profile.items[lockerId].attributes.locker_slots_data.slots.Dance.items[0];

    // Save the locker as loadout 1, named.
    const saved = await athena("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex: 1, optNewNameForTarget: "Saved" });
    assert.equal(saved.status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.stats.attributes.loadouts.length, 2);
    const savedId = profile.stats.attributes.loadouts[1];
    assert.equal(profile.items[savedId].attributes.locker_name, "Saved");
    assert.equal(profile.items[savedId].attributes.locker_slots_data.slots.Dance.items[0], firstDance);
    // The preset grid renames a saved loadout by its own id (Core-Backend #560); the worn locker keeps its name.
    const renamed = await athena("SetCosmeticLockerName", { lockerItem: savedId, name: "Renamed" });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.profileRevision, (await athena("QueryProfile")).body.profileRevision, "the rename is the profile's revision");
    assert.ok(renamed.body.profileRevision > saved.body.profileRevision, "the rename is a new revision");
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.items[savedId].attributes.locker_name, "Renamed");
    assert.equal(profile.items[lockerId].attributes.locker_name, "");
    assert.equal((await athena("SetCosmeticLockerName", { lockerItem: "a015e52b-3e99-4b57-8a12-d2e585f63810", name: "X" })).body.errorCode,
      "errors.com.epicgames.fortnite.item_not_found");

    // Change the worn locker, then wear loadout 1 again: the locker and the favorite stats are the saved ones.
    const other = dances.find((id) => id !== firstDance) ?? "";
    assert.equal((await athena("SetCosmeticLockerSlot", { lockerItem: lockerId, category: "Dance", itemToSlot: other, slotIndex: 0, variantUpdates: [] })).status, 200);
    assert.equal((await athena("SetActiveLoadoutIndex", { index: 1 })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.items[lockerId].attributes.locker_slots_data.slots.Dance.items[0], firstDance);
    assert.equal(profile.stats.attributes.favorite_dance[0], firstDance);
    assert.equal(profile.stats.attributes.last_applied_loadout, savedId);
    assert.equal(profile.stats.attributes.active_loadout_index, 0);

    // Random needs two loadouts to pick from; with them it wears one and marks the profile "random".
    assert.equal((await athena("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex: 2 })).status, 200);
    assert.equal((await athena("SetRandomCosmeticLoadout")).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.stats.attributes.last_applied_loadout, "random");

    // Delete loadout 1: gone, and the locker (0) can't be deleted.
    assert.equal((await athena("DeleteCosmeticLoadout", { index: 1, fallbackLoadoutIndex: 0 })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.equal(profile.stats.attributes.loadouts.length, 2);
    assert.ok(!profile.items[savedId]);
    assert.notEqual((await athena("DeleteCosmeticLoadout", { index: 0, fallbackLoadoutIndex: 0 })).status, 200);
    // With one loadout left "random" has nothing to pick from: the locker is the last applied one again.
    assert.equal((await athena("DeleteCosmeticLoadout", { index: 1, fallbackLoadoutIndex: 0 })).status, 200);
    profile = (await athena("QueryProfile")).profile;
    assert.deepEqual(profile.stats.attributes.loadouts, [lockerId]);
    assert.equal(profile.stats.attributes.last_applied_loadout, lockerId);
    assert.notEqual((await athena("CopyCosmeticLoadout", { sourceIndex: 5, targetIndex: 1 })).status, 200);

    // 12.10's client has none of these commands.
    const older = await userLogin(backend.port, "Loadouts1210");
    const old = client(backend.port, older, agentOf("12.10", v1210), "athena");
    assert.equal((await old("QueryProfile")).profile.stats.attributes.last_applied_loadout, undefined, "12.10 has no last_applied_loadout");
    const refused = await old("CopyCosmeticLoadout", { sourceIndex: 0, targetIndex: 1 });
    assert.equal(refused.body.errorCode, "errors.com.epicgames.fortnite.operation_not_found");
  } finally {
    backend.close();
  }
});

// CoreV2 #1236: the client's own body, desiredTier "no_tier" and recipe -1, was refused.
test("UpgradeItemBulk levels an item to the level asked for at once, or changes nothing", async () => {
  const backend = await startBackend();
  try {
    const login = await userLogin(backend.port, "Bulk1221");
    const command = client(backend.port, login, agentOf("12.21", v1221), "campaign");
    const give = (templateId, quantity = 1) => post(backend.port, `/admin/api/accounts/${login.accountId}/grant`, undefined, { templateId, quantity });
    const profile = async () => (await command("QueryProfile")).profile;
    const find = async (templateId) => Object.entries((await profile()).items).find(([, item]) => item.templateId === templateId);
    await give("Hero:hid_constructor_rushbase_uc_t01");
    await give("AccountResource:heroxp", 2000);
    const [heroId] = await find("Hero:hid_constructor_rushbase_uc_t01");
    // Uncommon costs 150 a level: levels 1 to 4 cost 150 + 300 + 450 + 600.
    const bulk = (body) => command("UpgradeItemBulk", { targetItemId: heroId, desiredTier: "no_tier", conversionRecipeIndexChoice: -1, ...body });
    assert.equal((await bulk({ desiredLevel: 5 })).status, 200);
    assert.equal((await find("Hero:hid_constructor_rushbase_uc_t01"))[1].attributes.level, 5);
    assert.equal((await find("AccountResource:heroxp"))[1].quantity, 500);
    // Level 9 would cost 750 + 900 + 1050 + 1200: refused whole, nothing spent.
    assert.equal((await bulk({ desiredLevel: 9 })).status, 400);
    assert.equal((await find("Hero:hid_constructor_rushbase_uc_t01"))[1].attributes.level, 5);
    assert.equal((await find("AccountResource:heroxp"))[1].quantity, 500);
  } finally {
    backend.close();
  }
});

// From 12.21 a curve table keeps only the keys a straight line between them can't give (tools/extractor's Curves).
test("no build's level costs, ratings or research costs have a hole between two levels", () => {
  for (const build of Object.keys(buildVersions)) inBuild(build, () => {
    const { levelCosts, recycleXp, ratings } = upgradeData();
    const research = ["fortitude", "offense", "resistance", "technology"].map((stat) => [stat, researchCurve(`${stat}_cost`) ?? []]);
    for (const [row, values] of [levelCosts, recycleXp, ratings].flatMap((rows) => Object.entries(rows)).concat(research)) {
      assert.ok(values.slice(1).every((value) => value > 0), `${versionOf(build)}'s ${row}: ${values}`);
    }
  });
});

// Core-Backend #530: Season 12's level is the season's, but 12.00's curve (level 4: 80,000 XP) isn't 12.10's and 12.21's
// (level 4: 40,000), so 12.00's level 4 with 50,475 XP read "-10,475 xp to level 5" on 12.21. 12.21 moves it on, by its curve.
test("12.21 levels on the XP a 12.00 season level holds past 12.21's bar; 12.00 reads it as it was", () => {
  const v1200 = "11556442";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1221-"));
  const accountId = "a1221000000000000000000000000530";
  const stats = (session) => session.profile("athena").profile.stats.attributes;
  try {
    const store = createProfileStore(dir);
    const xpTo = (build, level) => inBuild(build, () => seasonLevels().find((entry) => entry.level === level).xpTotal);
    assert.equal(xpTo(v1200, 5) - xpTo(v1200, 4), 80000);
    assert.equal(xpTo(v1221, 5) - xpTo(v1221, 4), 40000);
    inBuild(v1200, () => {
      const session = openSession(store, accountId);
      setUpAthena(session);
      addSeasonXp(session, xpTo(v1200, 4) + 50475);
      assert.deepEqual([stats(session).level, stats(session).xp], [4, 50475]);
      assert.equal(athenaNeedsSetUp(session.profile("athena").profile), false, "12.00's own bar holds it");
      session.commit();
    });
    inBuild(v1221, () => {
      const session = openSession(store, accountId);
      // The profile is set up as it opens (profiles/setup.js), so the level has moved on already.
      assert.deepEqual([stats(session).level, stats(session).xp, stats(session).book_level, stats(session).book_xp], [5, 10475, 5, 10475]);
      assert.equal(athenaNeedsSetUp(session.profile("athena").profile), false);
      session.commit();
    });
    inBuild(v1200, () => {
      const session = openSession(store, accountId);
      setUpAthena(session);
      assert.deepEqual([stats(session).level, stats(session).xp], [5, 10475], "12.00 keeps the level 12.21 reached");
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
