import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { activeEventFlags, configureEvents, lobbySeason11, lobbySeason12, season12 } from "../src/events/events.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { eventStoreOffers, eventStorefront, weeklyStorefront } from "../src/store/eventstore.js";
import { hasSeasonHistory } from "../src/store/itemshop.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { dedicatedServerToken, startBackend, send, userLogin } from "./helpers.js";

// Fortnite 12.10 (CL-11883027, Update v12.10, 3 March 2020), Chapter 2 Season 2's second build, on its own data
// (gamedata/11883027).
const v1210 = "11883027";
const v1200 = "11556442";
const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1210-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1210000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const lower = (id) => id.toLowerCase();

test("12.10 is CL-11883027 on its own data, still Chapter 2 Season 2", () => {
  assert.equal(versionOf(v1210), "12.10");
  assert.deepEqual(allowedBuildList(["12.10"]), [v1210]);
  assert.equal(dataBuild(v1210), v1210);
  assert.equal(dataBuild(v1200), v1200, "12.00 keeps its own data");
  assert.equal(releasedOn(v1210), Date.UTC(2020, 2, 3));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.60)");
  const season = inBuild(v1210, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels, season.numSeasonLevels], [12, "BRSeason12", 100, 1000]);
  assert.equal(season.battlePassOfferId, inBuild(v1200, athenaSeason).battlePassOfferId);
  assert.ok(hasSeasonHistory(12));
  // The build's new cosmetics, and the data's stack size, an FScalableFloat from 12.10 (tools/extractor MaxStackSize).
  const cosmetics = Object.keys(inBuild(v1210, athenaCosmetics)).map(lower);
  for (const id of ["athenacharacter:cid_715_athena_commando_f_twindark", "athenacharacter:cid_722_athena_commando_m_teriyakifishassassin"]) {
    assert.ok(cosmetics.includes(id), id);
    assert.ok(!Object.keys(inBuild(v1200, athenaCosmetics)).map(lower).includes(id), `${id} isn't 12.00's`);
  }
  assert.equal(inBuild(v1210, () => getItem("Hero:hid_commando_013_stpatricks_m_sr_t01"))?.maxStackSize, 1);
});

test("12.10's lobby, flags and playlists: 12.00's (LobbySeason11, LobbySeason12, Season12; the same playlists)", () => {
  configureEvents({ mode: "auto" });
  try {
    const flags = activeEventFlags(v1210);
    for (const flag of [lobbySeason11, lobbySeason12, season12]) assert.ok(flags.includes(flag), flag);
  } finally {
    configureEvents(null);
  }
  assert.ok(apolloIntroBuilds.includes(Number(v1210)));
  assert.deepEqual(buildPlaylists[v1210], buildPlaylists[v1200]);
  const on = (id, build) => {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    return Number(first) <= Number(build) && Number(build) <= Number(last);
  };
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab"]) {
    assert.ok(on(id, v1210), id);
    assert.ok(on(id, v1200), `${id} on 12.00 still`);
  }
  assert.equal(arenaSeasonOf(v1210), 12);
});

test("12.10's Contract Giller Challenges: given to Contract Giller's owners only", () => {
  const scheduleId = "bundleschedule_styles_agentfishstick";
  assert.equal(inBuild(v1210, athenaChallengeSchedules)[scheduleId].category, "ChallengeCategory.Style");
  const held = (session) => Object.values(session.profile("athena").profile.items).map(({ templateId }) => lower(templateId));
  withSession(v1210, (session) => {
    athenaQuestLogin(session);
    assert.ok(!held(session).includes(`challengebundleschedule:${scheduleId}`));
    session.profile("athena").addItem("AthenaCharacter:cid_722_athena_commando_m_teriyakifishassassin",
      { templateId: "AthenaCharacter:cid_722_athena_commando_m_teriyakifishassassin", attributes: { item_seen: true, variants: [] }, quantity: 1 });
    athenaQuestLogin(session);
    const items = held(session);
    assert.ok(items.includes(`challengebundleschedule:${scheduleId}`));
    for (let n = 1; n <= 4; n += 1) assert.ok(items.includes(`quest:quest_br_agentfishstick_complete_daily_challenges_0${n}`), `quest ${n}`);
  });
});

test("Save the World's stores on 12.10: the Cloudbreaker (5 to 12 March) and the Instigator (12 to 19 March) in the Weekly Store, Battle Hound Jonesy and Staredown Southie in the Event Store to 4 April", () => {
  const offered = (build, iso, storefronts = [eventStorefront, weeklyStorefront]) => {
    configureEvents({ mode: "auto", seasonStarts: { 12: "2020-02-20" } });
    try {
      const offers = inBuild(build, () => eventStoreOffers(new Date(iso)));
      return storefronts.flatMap((name) => offers[name]).map(({ templateId, itemGrants }) => lower(templateId ?? itemGrants[0].templateId));
    } finally {
      configureEvents(null);
    }
  };
  const bow = "schematic:sid_sniper_steampunk_bow_sr_ore_t01";
  const jonesy = "hero:hid_commando_013_stpatricks_m_sr_t01";
  assert.ok(!offered(v1210, "2020-03-04T12:00:00Z").includes(bow));
  assert.ok(offered(v1210, "2020-03-06T12:00:00Z").includes(bow));
  assert.ok(!offered(v1210, "2020-03-06T12:00:00Z").includes(jonesy));
  assert.ok(offered(v1210, "2020-03-08T12:00:00Z").includes(jonesy));
  assert.ok(!offered(v1210, "2020-03-12T12:00:00Z").includes(bow));
  assert.ok(offered(v1210, "2020-04-03T12:00:00Z").includes(jonesy));
  assert.ok(!offered(v1210, "2020-04-04T12:00:00Z").includes(jonesy));
  assert.ok(!offered(v1200, "2020-03-08T12:00:00Z").includes(jonesy), "12.00's store doesn't get 12.10's hero");
  assert.ok(offered(v1210, "2020-03-06T12:00:00Z", [weeklyStorefront]).includes(bow), "the bow is the Weekly Store's");
  assert.ok(!offered(v1210, "2020-03-06T12:00:00Z", [eventStorefront]).includes(bow));
  assert.ok(offered(v1210, "2020-03-08T12:00:00Z", [eventStorefront]).includes(jonesy), "the hero is the Event Store's");
  const southie = "hero:hid_outlander_013_stpatricks_sr_t01";
  const instigator = "schematic:sid_sniper_fleming_bow_sr_ore_t01";
  assert.ok(!offered(v1210, "2020-03-13T12:00:00Z").includes(southie));
  assert.ok(offered(v1210, "2020-03-14T12:00:00Z", [eventStorefront]).includes(southie), "the 3.11 report's Staredown Southie");
  assert.ok(offered(v1210, "2020-04-03T12:00:00Z").includes(southie));
  assert.ok(!offered(v1210, "2020-04-04T12:00:00Z").includes(southie));
  assert.ok(!offered(v1200, "2020-03-14T12:00:00Z").includes(southie));
  assert.ok(!offered(v1210, "2020-03-11T12:00:00Z").includes(instigator));
  assert.ok(offered(v1210, "2020-03-12T12:00:00Z", [weeklyStorefront]).includes(instigator), "the 3.11 report's Instigator");
  assert.ok(!offered(v1210, "2020-03-12T12:00:00Z").includes(bow), "one week each");
  assert.ok(!offered(v1210, "2020-03-19T12:00:00Z").includes(instigator));
  assert.ok(!offered(v1200, "2020-03-12T12:00:00Z").includes(instigator));
});

test("Save the World's stores on 12.00: Season 12's own from the 2.20 and 2.26 reports, not Season 11's", () => {
  const offered = (build, iso) => {
    configureEvents({ mode: "auto", seasonStarts: { 12: "2020-02-20" } });
    try {
      const offers = inBuild(build, () => eventStoreOffers(new Date(iso)));
      return { event: offers[eventStorefront].map(({ templateId, itemGrants }) => lower(templateId ?? itemGrants[0].templateId)),
        prices: Object.fromEntries(offers[eventStorefront].map((offer) => [lower(offer.templateId), offer.price])) };
    } finally {
      configureEvents(null);
    }
  };
  const hawk = "hero:hid_commando_035_caped_valentine_sr_t01";
  const loveSong = "schematic:sid_sniper_valentine_bow_sr_ore_t01";
  const lynx = "hero:hid_ninja_023_sr_t01";
  const fallen = "hero:hid_commando_026_sr_t01";
  assert.deepEqual(offered(v1200, "2020-02-21T12:00:00Z").event, [], "nothing between Season 11's end and the 2.20 report's 21 February");
  assert.deepEqual(offered(v1200, "2020-02-22T12:00:00Z").event, [hawk, loveSong]);
  const march = offered(v1200, "2020-03-01T12:00:00Z");
  assert.deepEqual(march.event, [hawk, loveSong, lynx, fallen]);
  assert.deepEqual(march.prices, { [hawk]: 2800, [loveSong]: 1680, [lynx]: 3200, [fallen]: 2800 });
  assert.ok(!march.event.includes("hero:hid_commando_032_halloweensoldier_sr_t01"), "Season 11's list has ended");
  assert.deepEqual(offered(v1210, "2020-03-01T12:00:00Z").event, [hawk, loveSong, lynx, fallen], "later builds keep 12.00's");
  assert.deepEqual(offered(v1200, "2020-04-04T12:00:00Z").event, [], "all end on 4 April");
});

// 12.10's locker commands are UFortMcpProfileSubgame's: on campaign they change Save the World's own locker
// (CosmeticLocker:cosmeticlocker_stw, campaign's stat loadouts), whose slots take the account's athena items.
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const client = (port, player, agent, profileId) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, body: response.body, profile: response.body?.profileChanges?.[0]?.profile };
};
const lockerOf = (profile) => {
  const id = profile.stats.attributes.loadouts?.[profile.stats.attributes.active_loadout_index];
  return id && { id, ...profile.items[id] };
};

test("12.10's Save the World locker: campaign's CosmeticLocker_StW, from the Battle Royale loadout, follows SetCosmeticLockerSlot", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Locker1210");
    const athena = client(backend.port, player, agentOf("12.10", v1210), "athena");
    const campaign = client(backend.port, player, agentOf("12.10", v1210), "campaign");
    const br = (await athena("QueryProfile")).profile;
    let stw = (await campaign("QueryProfile")).profile;
    let locker = lockerOf(stw);
    assert.ok(locker, "campaign's loadouts name a locker");
    assert.equal(locker.templateId, "CosmeticLocker:cosmeticlocker_stw");
    const { slots } = locker.attributes.locker_slots_data;
    assert.deepEqual(Object.keys(slots).sort(), ["Backpack", "Character", "Dance", "ItemWrap", "LoadingScreen", "MusicPack", "Pickaxe"]);
    assert.equal(slots.Dance.items.length, 6);
    assert.equal(slots.ItemWrap.items.length, 8);
    assert.deepEqual(slots.Pickaxe.items, [br.stats.attributes.favorite_pickaxe], "started from the Battle Royale loadout");
    const brLocker = lockerOf(br);
    assert.equal(brLocker.templateId, "CosmeticLocker:cosmeticlocker_athena", "athena keeps its own");

    const dance = Object.keys(br.items).find((id) => id.toLowerCase().startsWith("athenadance:"));
    assert.equal((await campaign("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Dance", itemToSlot: dance, slotIndex: 3, variantUpdates: [] })).status, 200);
    assert.equal((await campaign("SetCosmeticLockerSlots", { lockerItem: locker.id, loadoutData: [{ slotName: "Character", itemToSlot: "", indexWithinSlot: 0 }] })).status, 200);
    stw = (await campaign("QueryProfile")).profile;
    locker = lockerOf(stw);
    assert.equal(locker.attributes.locker_slots_data.slots.Dance.items[3], dance);
    assert.deepEqual(locker.attributes.locker_slots_data.slots.Character.items, [""], "a blank outfit slot");
    const after = (await athena("QueryProfile")).profile;
    assert.deepEqual(after.stats.attributes.favorite_dance, br.stats.attributes.favorite_dance, "the Battle Royale loadout is untouched");

    // Refused: an item the account lacks, a Battle Royale-only slot, athena's locker named on campaign.
    assert.equal((await campaign("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Character", itemToSlot: "AthenaCharacter:cid_nope" })).body.errorCode, "errors.com.epicgames.fortnite.item_not_found");
    assert.equal((await campaign("SetCosmeticLockerSlot", { lockerItem: locker.id, category: "Glider", itemToSlot: "" })).status, 400);
    assert.equal((await campaign("SetCosmeticLockerSlot", { lockerItem: brLocker.id, category: "Dance", itemToSlot: dance })).body.errorCode, "errors.com.epicgames.fortnite.item_not_found");
    assert.equal((await campaign("SetCosmeticLockerName", { lockerItem: locker.id, name: "Homebase" })).status, 200);
    assert.equal(lockerOf((await campaign("QueryProfile")).profile).attributes.locker_name, "Homebase");

    // The gameserver's read of campaign has the locker too, for a player whose client never queried campaign.
    const fresh = await userLogin(backend.port, "Locker1210Server");
    const dedicated = await dedicatedServerToken(backend.port);
    const served = await send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${fresh.accountId}/dedicated_server/QueryProfile?profileId=campaign&rvn=-1`,
      headers: { "User-Agent": agentOf("12.10", v1210), "Content-Type": "application/json", Authorization: `bearer ${dedicated}` } }, "{}");
    assert.equal(served.status, 200, JSON.stringify(served.body));
    assert.equal(lockerOf(served.body.profileChanges[0].profile)?.templateId, "CosmeticLocker:cosmeticlocker_stw");

    // 12.00's campaign has no locker of its own.
    const other = await userLogin(backend.port, "Locker1200Stw");
    const old = (await client(backend.port, other, agentOf("12.00", v1200), "campaign")("QueryProfile")).profile;
    assert.ok(!Object.values(old.items).some(({ templateId }) => templateId === "CosmeticLocker:cosmeticlocker_stw"));
  } finally {
    backend.close();
  }
});
