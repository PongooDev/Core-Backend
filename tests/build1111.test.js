import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { activeEventFlags, configureEvents, halloween2019, lobbySeason11, lteFortnitemares2019, ltmHyena, starWarsShip } from "../src/events/events.js";
import { ltms } from "../src/events/ltms.js";
import { lootHotfixSection } from "../src/events/contentupdates.js";
import { creativeInventoryTables } from "../src/events/creativeinventory.js";
import { athenaChallengeBundles, athenaCosmetics, athenaCreativeInventory, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { dataBuild } from "../src/gamedata/read.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";
import { starWarsShipStates } from "../src/events/starwars2019.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { fortnitemares2019Rows } from "../src/events/fortnitemares2019.js";
import { hexsylvania2019EventQuests, season11Fortnitemares4 } from "../src/events/hexsylvania2019.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { isOffered, findRealMoneyOffer } from "../src/store/currency.js";
import { eventStoreOffers } from "../src/store/eventstore.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { teamsOfPlaylist } from "../src/matchmaking/service.js";
import { lockerCosmetics } from "../src/profiles/athena.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.11 (CL-10082788, Update v11.11, 13 November 2019), Chapter 2 Season 1's fourth build, on its own data
// (gamedata/10082788).
const v1111 = "10082788";
const v1110 = "9901083";
const userAgent1111 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.11-CL-10082788";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("11.11 is CL-10082788 on its own data, Chapter 2 Season 1's Battle Pass and feats as 11.10's", () => {
  assert.equal(versionOf(v1111), "11.11");
  assert.deepEqual(allowedBuildList(["11.11"]), [v1111]);
  assert.equal(dataBuild(v1111), v1111);
  assert.equal(dataBuild(v1110), v1110, "11.10 keeps its own data");
  assert.equal(releasedOn(v1111), Date.UTC(2019, 10, 13));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard, athenaSeason().restedXp]);
  assert.deepEqual(pass(v1111), pass(v1110));
  const feats = (build) => inBuild(build, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual(feats(v1111), feats(v1110));
});

test("11.11's data: the Imperial Stormtrooper and Space Groove, six Grenades a slot, the gas pumps' challenge", () => {
  const now = inBuild(v1111, athenaCosmetics);
  const before = inBuild(v1110, athenaCosmetics);
  assert.deepEqual(Object.keys(now).filter((id) => !before[id]), ["AthenaCharacter:cid_613_athena_commando_m_columbus_7y4qe", "AthenaMusicPack:musicpack_037_extraterrestrial"]);
  assert.deepEqual([v1110, v1111].map((build) => inBuild(build, () => getItem("Weapon:athena_grenade").maxStackSize)), [10, 6]);
  const pumps = (build) => inBuild(build, () => getAthenaQuest("quest_s11_w05_10").objectives[0]);
  assert.deepEqual([pumps(v1110).count, pumps(v1111).count, pumps(v1111).stat], [1, 3, "destroy_explosive_gaspump"]);
});

test("11.11 keeps 11.10's lobby, intro, Team Rumble, Playground, Creative and Arena; Fortnitemares and its modes are over", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1111);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(flags.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(flags.includes(flag), false, flag);
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1111, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1111) && Number(v1111) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1111), 11);
  assert.deepEqual(buildPlaylists[v1111], { ...buildPlaylists[v1110], Playlist_Crucible_Solo: [997, 1, 1, 1], Playlist_DADBRO_Squads: [1069, 1, 16, 4] });
  assert.deepEqual(teamsOfPlaylist(1069, v1111), { maxTeamCount: 1, maxTeamSize: 16, maxSquadSize: 4 });
});

test("11.11 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles, the world, the friends", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EyeLand1111");
    const headers = { "User-Agent": userAgent1111, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    const active = activeEvents.map(({ eventType }) => eventType);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(active.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(active.includes(flag), false, flag);
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    const game = String((await go("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini")).body).split("\r\n");
    for (const line of ["+DataTable=/Game/Items/Datatables/AthenaLootPackages_Client.AthenaLootPackages_Client;RowUpdate;WorldList.ApolloLoot.Weapon.Rocket.01;Weight;0.7",
      "[/Script/FortniteGame.FortTextHotfixConfig]"]) assert.ok(game.includes(line), line);
    assert.equal(game.filter((line) => line.startsWith("+DataTable=/Game/Playgrounds/VendingMachineData/CreativeItemDefList.CreativeItemDefList;TableUpdate;")).length, 1);
    const page = (await go("GET", "/content/api/pages/fortnite-game")).body;
    assert.deepEqual(page.dynamicbackgrounds.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "STWSpecialEventStoreFront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    for (const route of [`/friends/api/v1/${player.accountId}/summary`, `/friends/api/v1/${player.accountId}/blocklist`,
      `/friends/api/v1/${player.accountId}/recent/Fortnite`, `/friends/api/v1/${player.accountId}/settings`,
      `/presence/api/v1/Fortnite/${player.accountId}/last-online`]) assert.equal((await go("GET", route)).status, 200, route);
    assert.throws(() => backend.unknownLog(v1111), "no request went unanswered");
  } finally {
    backend.close();
  }
});

// Five outfits' built-in emotes are bNeverPersisted from 11.11 on: earlier builds keep them in the locker all accounts share.
test("11.11's built-in emotes: not in its locker, and kept for the builds before it", () => {
  const builtIn = ["eid_lasagnaflex", "eid_mechpeely", "eid_peelybones", "eid_suckerpunch", "eid_switchthewitch"].map((id) => `AthenaDance:${id}`);
  const locker = (build) => inBuild(build, lockerCosmetics);
  for (const id of builtIn) {
    assert.deepEqual([locker(v1110).includes(id), locker(v1111).includes(id)], [true, false], id);
    assert.deepEqual([v1110, v1111].map((build) => inBuild(build, () => isForeignTemplate(id))), [false, true], id);
  }
});

const at = (iso) => new Date(iso);
const season11 = (dated = {}, more = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, datedFlags: sanitizeDatedFlags(dated), ...more });

test("The Star Wars ship hangs over 11.11 from 15 November 2019, by the admin's times, its switch, or not at all", () => {
  const on = (iso, config, build = v1111) => withConfig(config, () => (starWarsShipStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType));
  assert.equal(starWarsShip, "COL_01", "Columbus_BP_Loader's CalendarEvent");
  assert.deepEqual(on("2019-11-15T13:59:00Z", season11()), []);
  for (const iso of ["2019-11-15T14:00:00Z", "2019-12-25T00:00:00Z"]) assert.deepEqual(on(iso, season11()), ["COL_01"], iso);
  assert.deepEqual(on("2019-11-16T00:00:00Z", season11(), v1110), []);
  assert.deepEqual(on("2019-11-16T00:00:00Z", season11({ starWarsShip1111: { mode: "off" } })), []);
  const custom = season11({ starWarsShip1111: { mode: "custom", schedule: [{ step: "ship", startAt: "2026-12-04T10:00:00.000Z", endAt: null }] } });
  assert.deepEqual([on("2026-12-04T09:59:00Z", custom), on("2026-12-04T10:00:00Z", custom)], [[], ["COL_01"]]);
});

// 11.11's loot tables still have the Pumpkin Launcher for the Rocket Launcher, and the Harpoon Gun at 0.
test("11.11's loot: the Rocket Launcher back and the Harpoon Gun in, whatever Fortnitemares' card says on 11.10", () => {
  for (const mode of ["build", "off"]) withConfig(season11({ fortnitemares2019: { mode } }), () => {
    const rows = Object.fromEntries(fortnitemares2019Rows(v1111, at("2019-10-20T00:00:00Z")).map(({ row, value }) => [row.replace("WorldList.", ""), value]));
    assert.deepEqual([rows["ApolloLoot.Weapon.Rocket.01"], rows["ApolloLoot.Weapon.Rocket.04"], rows["AthenaConsumables.43"]], [0.7, 0, 0.3]);
    assert.equal(Object.keys(rows).length, 19);
    for (const row of ["Default.ZigZag.PropSpawnWeight", "Default.FrogStalker.Enabled"]) assert.equal(row in rows, false, row);
  });
});

test("11.11's item shop: the Archetype Bundle on 14 November, the Imperial Stormtrooper in the second shop of 15 November", () => {
  const offers = (iso, build) => withConfig(season11(), () => inBuild(build, () => itemShopOffers(at(iso), { mode: "history" }).BRWeeklyStorefront));
  const bundle = offers("2019-11-14T12:00:00Z", v1111).find(({ offerId }) => offerId === "core_br_bundle_modernmilitary");
  assert.deepEqual([bundle.title, bundle.price, bundle.itemGrants.length], ["Archetype Bundle", 2200, 4]);
  const outfit = offers("2019-11-14T12:00:00Z", v1111).filter(({ templateId }) => /cid_182_/.test(templateId)).map(({ price }) => price);
  assert.deepEqual(outfit, [2200, 1500], "Archetype alone is still sold");
  assert.deepEqual(offers("2019-11-14T12:00:00Z", v1110).filter(({ templateId }) => /cid_182_/.test(templateId)).map(({ price }) => price), [1500]);
  const trooper = (iso, build) => offers(iso, build).find(({ templateId }) => /cid_613_/.test(templateId));
  assert.deepEqual([trooper("2019-11-15T12:00:00Z", v1111).title, trooper("2019-11-15T12:00:00Z", v1111).price], ["Imperial Stormtrooper", 1500]);
  for (const day of ["16", "17"]) assert.ok(trooper(`2019-11-${day}T12:00:00Z`, v1111), day);
  assert.equal(trooper("2019-11-14T12:00:00Z", v1111), undefined);
  assert.equal(trooper("2019-11-15T12:00:00Z", v1110), undefined);
  assert.ok(textHotfixSection(v1111).includes('Key="8AA886B74513D82F0F22D195673F7BE5",NativeString="Set_01_AA"'));
  assert.equal(textHotfixSection(v1110), "");
});

test("11.11's packs: The Wavebreaker Pack and the Darkfire Bundle, not The Final Reckoning Pack, which ended before it", () => {
  const sold = (build, iso) => withConfig(season11(), () => inBuild(build, () => ["core_starter_br_s11", "core_bundle_br_darkfire", "core_bundle_br_finalreckoning"]
    .map((id) => isOffered(findRealMoneyOffer(id), null, at(iso)))));
  assert.deepEqual(sold(v1111, "2019-10-16T12:00:00Z"), [true, true, false]);
  assert.deepEqual(sold(v1110, "2019-10-16T12:00:00Z"), [true, false, true], "11.10 as before");
});

test("Save the World on 11.11: Bladey Acres and Match Maker run from its start, with the Black Blade's week, Dusk and Raven", () => {
  const start = at("2019-10-16T12:00:00Z");
  const quests = (build) => withConfig(season11(), () => inBuild(build, () => { mock.timers.enable({ apis: ["Date"], now: start }); try { return hexsylvania2019EventQuests(); } finally { mock.timers.reset(); } }));
  assert.deepEqual(quests(v1111), ["s11_fetch_quest_b1", "s11_destroy_quest_c1", "s11_gathercollect_quest_d1"]);
  assert.deepEqual(quests(v1110), ["s11_fetch_quest_b1"]);
  withConfig(season11(), () => inBuild(v1111, () => {
    const ids = Object.values(eventStoreOffers(start)).flat().map(({ templateId, itemGrants }) => templateId ?? itemGrants[0].templateId);
    for (const id of ["Hero:hid_outlander_018_sr_t01", "Hero:hid_commando_myth02_sr_t01", "Schematic:sid_edged_sword_blackmetal_sr_ore_t01"]) assert.ok(ids.includes(id), id);
    assert.equal(ids.includes("Schematic:sid_assault_auto_halloween_sr_ore_t01"), false);
  }));
  withConfig(season11({}, { hexsylvania2019: "off" }), () => assert.equal(activeEventFlags(v1111).includes(season11Fortnitemares4), false));
});

test("11.11's Fortnitemares Llama: the Black Metal set without the Weekly Store's Black Blade", () => withConfig(season11(), () => inBuild(v1111, () => {
  for (let roll = 0; roll < 60; roll++) {
    // Its two guaranteed items, the last: the ordinary llama's before them can be any weapon of the build.
    const items = rollContents("CardPack:cardpack_event_2019_season11").slice(-2).map(({ templateId }) => templateId.toLowerCase());
    assert.equal(items.some((id) => id.includes("sid_edged_sword_blackmetal")), false);
  }
})));

// The whole table as a TableUpdate, 11.11's own rows with one of the empty ones filled (events/creativeinventory.js).
test("11.11's Creative inventory: the Legendary Tactical Submachine Gun in an empty row, every other row the paks' own", () => {
  const shipped = inBuild(v1111, athenaCreativeInventory);
  const [update] = creativeInventoryTables(v1111);
  assert.deepEqual([shipped.table, Object.keys(shipped.rows).length, update.rows.length],
    ["/Game/Playgrounds/VendingMachineData/CreativeItemDefList.CreativeItemDefList", 707, 707]);
  const line = lootHotfixSection(new Date(), null, [update], [], v1111).split("\r\n").find((one) => one.startsWith("+DataTable="));
  // UOnlineHotfixManager's reading: three tokens, the last a quoted string.
  const tokens = line.slice("+DataTable=".length).split(";");
  assert.deepEqual(tokens.slice(0, 2), [shipped.table, "TableUpdate"]);
  assert.equal(tokens.length, 3);
  const rows = JSON.parse(JSON.parse(tokens[2]));
  const changed = rows.filter(({ Name, ...row }) => JSON.stringify(row) !== JSON.stringify(shipped.rows[Name]));
  assert.deepEqual(changed, [{ Name: "694", Category: "ECreativeItemCategory::Weapons",
    ItemPrimaryAssetId: { PrimaryAssetType: { Name: "Weapon" }, PrimaryAssetName: "WID_Pistol_Scavenger_Athena_SR_Ore_T03" }, Count: 1, SortPriority: 524.5, bIncluded: true }]);
  assert.deepEqual(rows.map(({ Name }) => Name), Object.keys(shipped.rows), "in the table's order");
  // The menu's order, by SortPriority: after the Legendary Submachine Gun, as the Epic one after the Epic.
  const menu = rows.filter(({ bIncluded }) => bIncluded).sort((a, b) => a.SortPriority - b.SortPriority).map(({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName);
  assert.equal(menu[menu.indexOf("WID_Pistol_Scavenger_Athena_SR_Ore_T03") - 1], "WID_Athena_SMG_SR");
  for (const build of [v1110, "9728272", "8723043"]) assert.deepEqual(creativeInventoryTables(build), [], build);
});
