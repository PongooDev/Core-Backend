import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents } from "../src/events/events.js";
import { datedEvent, shiftedDatedSchedule } from "../src/events/datedflags.js";
import { frostnite2019WeekNow } from "../src/events/frostnite2019.js";
import { legendaryQuestFlagsNow } from "../src/events/legendaryquests.js";
import { hasLtm, ltmFrontEndPlaylists, ltmOn, ltms, shuffleMatchBucket, shuffleTakes } from "../src/events/ltms.js";
import { events1510FlagsNow, newYear2021States, snowdownDay, snowdownLootRows, snowdownStates } from "../src/events/snowdown.js";
import { athenaCosmetics, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { brokenChallenges, challengeWeekCount } from "../src/profiles/challenges.js";
import { questRarityOf } from "../src/profiles/questrarity.js";
import { contentPage, dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { starterKitsOffers } from "../src/store/currency.js";
import { epicBundleData, itemShopOffers } from "../src/store/itemshop.js";
import { layOutTiles, sectionMetaInfo } from "../src/store/shopsections.js";
import { season15EventItems } from "../src/store/eventstore.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.10 (CL-15014719 and the earlier CL-14937640, Update v15.10, 15 December 2020): Operation: Snowdown.
const v1510 = "15014719";
const first1510 = "14937640";
const v1500 = "14835335";
const at = (iso) => new Date(iso);
const withEvents = (config, run) => {
  configureEvents(config);
  try { return run(); } finally { configureEvents(null); }
};
// Season 15's replay on its own days.
const onItsDays = (run) => withEvents({ mode: "auto", seasonStarts: { 15: "2020-12-02" } }, run);

test("both of 15.10's builds are known, on its game data, with the season's builds, cards and weeks", () => {
  for (const build of [first1510, v1510]) {
    assert.equal(versionOf(build), "15.10");
    assert.equal(new Date(releasedOn(build)).toISOString().slice(0, 10), "2020-12-15");
    inBuild(build, () => {
      assert.equal(dataBuild(build), v1510);
      assert.ok(Object.keys(athenaCosmetics()).some((id) => /cid_969_athena_commando_m_snowmanfashion$/i.test(id)));
      assert.equal(challengeWeekCount(), 6);
    });
    assert.equal(battleBusGroupOf(build).id, "build1500");
    for (const id of ["teamRumbleSeason15", "tournamentS15Solo", "snowdownShuffleDuos"]) assert.equal(hasLtm(id, build), true, id);
    assert.equal(brokenChallenges.filter(({ builds }) => builds.includes(build)).length, 7);
  }
  assert.equal(getBuild({ get: () => `Fortnite/++Fortnite+Release-15.10-CL-${v1510} Windows/10.0.19041.1.256.64bit` }), v1510);
  for (const card of ["season15", "mandalorian", "frostnite2020", "season11Lobby", "partyRoyaleStage1250"]) assert.equal(eventCard(card).ranges.at(-1)[1] >= Number(v1510), true, card);
});

test("Operation: Snowdown runs on Epic's days: its quests' schedule, the outposts, the backgrounds, the loot and a quest a day", () => onItsDays(() => {
  const flags = (iso, build = v1510) => events1510FlagsNow(at(iso), build);
  assert.deepEqual(flags("2020-12-18T13:59:00Z"), ["WSL2"]);
  assert.ok(flags("2020-12-18T14:01:00Z").includes("EventFlag.Event_OperationSnowdown"));
  for (const flag of ["HE01", "HE02", "Wtr20Tree2", "Wtr20Dec2", "TopSecret"]) assert.ok(flags("2020-12-20T00:00:00Z", first1510).includes(flag), flag);
  assert.ok(!flags("2020-12-20T00:00:00Z").includes("EventFlag.Event_PlumRetro"));
  assert.ok(flags("2020-12-22T00:00:00Z").includes("EventFlag.Event_PlumRetro"));
  assert.deepEqual(flags("2021-01-05T14:01:00Z"), ["WSL3", "EventFlag.Event_PlumRetro", "CalendarEvent_Season15_PlumRetro"]);
  assert.deepEqual(flags("2020-12-20T00:00:00Z", v1500), [], "15.00 has none of it");
  assert.equal(snowdownStates(at("2020-12-20T00:00:00Z"), v1510)[0].events[0].activeUntil, "2021-01-05T14:00:00.000Z");
  assert.deepEqual(["2020-12-18T15:00:00Z", "2020-12-19T15:00:00Z", "2020-12-30T15:00:00Z", "2021-01-06T00:00:00Z"].map((iso) => snowdownDay(at(iso), v1510)), [0, 1, 12, null]);
  const stages = (iso, build = v1510) => dynamicBackgroundsFor(build, at(iso)).backgrounds.backgrounds.map(({ key, stage }) => `${key} ${stage}`);
  assert.deepEqual(stages("2020-12-20T00:00:00Z"), ["lobby season15xmas", "vault XmasStore2020"]);
  assert.deepEqual(stages("2020-12-17T00:00:00Z"), ["lobby season15", "vault default"]);
  assert.deepEqual(stages("2020-12-20T00:00:00Z", v1500), ["lobby season15", "vault default"]);
  assert.equal(snowdownLootRows(v1510, at("2020-12-20T00:00:00Z")).length, 7);
  assert.deepEqual(snowdownLootRows(v1510, at("2020-12-16T00:00:00Z")), []);
  assert.deepEqual(newYear2021States(at("2020-12-31T12:00:00Z"), v1510)[0].events.map(({ eventType, activeUntil }) => [eventType, activeUntil]), [["NYE", "2021-01-01T12:00:00.000Z"]]);
}));

test("the south-east is under snow from the update's day, whole through Operation: Snowdown, and melts after it", () => {
  const snow = (iso, build = v1510) => (snowdownStates(at(iso), build)[0]?.events ?? []).filter(({ eventType }) => eventType.startsWith("WSL"));
  const names = (...args) => snow(...args).map(({ eventType }) => eventType);
  onItsDays(() => {
    for (const iso of ["2020-12-15T10:00:00Z", "2020-12-18T14:01:00Z", "2021-01-05T13:59:00Z"]) assert.deepEqual(names(iso), ["WSL2"], iso);
    // The Blueprint melts it by the event's own window.
    assert.deepEqual(snow("2021-01-08T00:00:00Z", first1510), [{ eventType: "WSL3", activeSince: "2021-01-05T14:00:00.000Z", activeUntil: "2021-01-12T14:00:00.000Z" }]);
    assert.deepEqual(names("2021-01-12T14:01:00Z"), []);
    assert.deepEqual(names("2020-12-20T00:00:00Z", v1500), []);
  });
  // A host's own time, and one saved before the snow had steps.
  const custom = (schedule) => withEvents({ mode: "auto", datedFlags: { operationSnowdown1510: { mode: "custom", schedule } } }, () => names("2026-12-27T20:00:00Z"));
  assert.deepEqual(custom(shiftedDatedSchedule(datedEvent("operationSnowdown1510"), { startAt: "2026-12-27T19:51:00.000Z" })), ["WSL2"]);
  assert.deepEqual(custom([{ step: "snowdown", startAt: "2026-12-27T19:51:00.000Z", endAt: "2027-01-14T19:51:00.000Z" }]), ["WSL2"]);
});

test("15.10's Legendary Quests go on to Week 6 and Frostnite to Final Frost, 15.00's as before", () => onItsDays(() => {
  const week = (iso, build) => legendaryQuestFlagsNow(at(iso), build).filter((name) => name.startsWith("EventFlag."));
  assert.deepEqual(week("2021-01-08T00:00:00Z", v1510), ["EventFlag.LTQ_S15_Legendary_Week_06"]);
  assert.deepEqual(week("2021-01-08T00:00:00Z", v1500), []);
  assert.deepEqual(week("2020-12-04T00:00:00Z", v1500), ["EventFlag.LTQ_S15_Legendary_Week_01"]);
  const mission = (iso, build) => inBuild(build, () => frostnite2019WeekNow(at(iso))?.week);
  assert.deepEqual(["2020-12-13T00:00:00Z", "2020-12-20T00:00:00Z", "2021-01-10T00:00:00Z"].map((iso) => mission(iso, v1510)), [3, 4, 7]);
  assert.equal(mission("2021-01-10T00:00:00Z", v1500), 3);
}));

test("Snowdown Shuffle is offered, and its modes' tickets are taken without the lobby's list disabling one", () => {
  const settings = {};
  assert.equal(ltmOn("snowdownShuffleDuos", v1510, settings), true);
  assert.equal(ltmOn("snowdownShuffleDuos", v1500, settings), false);
  const listed = new Map(ltmFrontEndPlaylists(v1510, settings).map(({ name, enabled }) => [name, enabled]));
  assert.equal(listed.get("Playlist_WinterArena_Duos"), true);
  for (const name of ["Goose_Duos_16_SP", "Nickel_Evergreen_Duos_SP", "Argon_Duos_SP", "Nitrogen12_Duos_SP", "Score_Duos_SP", "Toss_Duos_SP", "PhosphorusWipeout_Duos_SP"]) {
    assert.equal(listed.has(`Playlist_${name}`), false, name);
    assert.equal(shuffleTakes(`playlist_${name.toLowerCase()}`, v1510, settings), true, name);
  }
  for (const name of ["Goose_Duos_12_SP", "Goose_Duos_24_SP"]) {
    assert.equal(listed.get(`Playlist_${name}`), false, name);
    assert.equal(shuffleTakes(`Playlist_${name}`, v1510, settings), false, name);
  }
  const off = { matchmakingModes: { snowdownShuffleDuos: false, snowdownShuffleSolo: true } };
  assert.equal(shuffleTakes("Playlist_Argon_Duos_SP", v1510, off), false);
  assert.equal(shuffleTakes("Playlist_Argon_Solo", v1510, off), true);
  const solo = new Map(ltmFrontEndPlaylists(v1510, off).map(({ name, enabled }) => [name, enabled]));
  assert.equal(solo.has("Playlist_Argon_Solo"), false);
  assert.equal(solo.get("Playlist_Argon_Duos_SP"), false);
  assert.equal(solo.has("Playlist_PhosphorusWipeout_Solo"), false);
  assert.equal(shuffleTakes("Playlist_PhosphorusWipeout_Solo", v1510, off), true);
  for (const pick of [0, 0.5, 0.999]) assert.match(shuffleMatchBucket("15014719:0:NAE:playlist_winterarena_duos", pick), /_sp$/);
  assert.equal(shuffleMatchBucket("15014719:0:NAE:playlist_defaultsolo"), "15014719:0:NAE:playlist_defaultsolo");
  for (const ltm of ltms.filter(({ id }) => id.startsWith("snowdownShuffle") || id.startsWith("creativeSpyWithin"))) assert.ok(epicPlaylistImageOf(ltm.playlistName, v1510), ltm.id);
});

test("The Spy Within needs a host's island, and its quests come with one", () => onItsDays(() => {
  assert.equal(ltmOn("creativeSpyWithinGold", v1510, { matchmakingModes: { creativeSpyWithinGold: true } }), false);
  assert.equal(ltmOn("creativeSpyWithinGold", v1510, { matchmakingModes: { creativeSpyWithinGold: true }, creativeLtmIslands: { Playlist_Creative_LTM_Spy_Gold: ["1234-5678-9012"] } }), true);
  assert.ok(!events1510FlagsNow(at("2020-12-20T00:00:00Z"), v1510).includes("EventFlag.Event_HiddenRole"));
}));

test("a quest's rarity has today's name whichever the data uses", () => {
  assert.deepEqual([v1500, v1510].map((build) => inBuild(build, () => ["quest_s15_w1_sr_q02a", "quest_s15_w1_vr_q01"].map((id) => getAthenaQuest(id)).filter(Boolean).map(questRarityOf)))
    .flat().filter((name) => !["Common", "Uncommon", "Rare", "Epic", "Legendary"].includes(name)), []);
  assert.equal(questRarityOf({ rarity: "Quality" }), "Epic");
  assert.equal(questRarityOf({}), "Uncommon");
});

test("15.10's client reads its own gold bars, and nobody else's", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const player = await userLogin(port, "SnowBars");
    const other = await userLogin(port, "SnowOther");
    const server = await dedicatedServerToken(port);
    const agent = { "User-Agent": `Fortnite/++Fortnite+Release-15.10-CL-${v1510} Windows/10.0.19041.1.256.64bit` };
    const text = JSON.stringify({ updates: { "/globalcash": 120 } });
    const saved = await send({ host: "127.0.0.1", port, method: "POST", path: `/api/inventory/v1/${player.accountId}/stash/update`,
      headers: { ...agent, Authorization: `bearer ${server}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } }, text);
    assert.equal(saved.status, 200);
    const read = (token) => send({ host: "127.0.0.1", port, method: "GET", path: `/fortnite/api/game/v2/br-inventory/account/${player.accountId}`, headers: { ...agent, Authorization: `bearer ${token}` } });
    assert.deepEqual((await read(player.token)).body, { stash: { globalcash: 120 } });
    assert.equal((await read(other.token)).status, 403);
  } finally {
    backend.close();
  }
});

test("15.10's packs come on their days, and its bundles and event store items are in its data", () => {
  const sold = (build, iso) => onItsDays(() => inBuild(build, () => starterKitsOffers("acc", { stats: { attributes: {} }, items: {} }, at(iso)).map(({ offerId }) => offerId)));
  const packs = ["core_bundle_br_polarlegends", "core_bundle_br_royaltywarriors", "core_bundle_br_frostlegends"];
  const on = (build, iso) => packs.map((id) => sold(build, iso).includes(id));
  assert.deepEqual(on(v1510, "2020-12-17T12:00:00Z"), [true, false, false]);
  assert.deepEqual(on(v1510, "2020-12-23T12:00:00Z"), [true, true, false]);
  assert.deepEqual(on(v1510, "2020-12-26T12:00:00Z"), [true, true, true]);
  assert.deepEqual(on(v1510, "2021-01-07T12:00:00Z"), [false, true, true]);
  assert.deepEqual(on(v1500, "2020-12-26T12:00:00Z"), [true, false, false], "15.00 has neither pack");
  inBuild(v1510, () => {
    const ids = new Set(Object.keys(athenaCosmetics()).map((id) => id.toLowerCase()));
    for (const name of ["survivorsinarms", "gleamteam", "edgefactor"]) {
      const { items } = epicBundleData.bundles[name];
      for (const id of items) assert.ok(ids.has(id.toLowerCase()), `${name} ${id}`);
    }
  });
  assert.deepEqual(season15EventItems.filter(({ fromBuild }) => fromBuild === 14937640).map(({ from }) => from), ["2020-12-19T00:00:00.000Z", "2020-12-19T00:00:00.000Z",
    "2020-12-26T00:00:00.000Z", "2021-01-02T00:00:00.000Z", "2021-01-09T00:00:00.000Z"]);
});

test("15.10's car radio has its four stations from the content page, 15.00's from its own paks", () => {
  const stationsOf = (changelist) => contentPage(undefined, undefined, changelist).radioStations;
  for (const changelist of ["14937640", "15014719"]) {
    const { stations } = stationsOf(changelist).radioStationList;
    assert.deepEqual(stations.map(({ resourceID, title }) => [resourceID, title]),
      [["DGeVaWdcXtfpbAaP", "Party Royale"], ["GEviYjIhzVVzJufW", "Radio Yonder"], ["BXrDueZkosvNvxtx", "Beat Box"], ["PcQCHxHkBsmjSneR", "Power Play"]]);
    assert.ok(stations.every(({ stationImage }) => stationImage.startsWith("https://cdn2.unrealengine.com/s13-radio-")));
  }
  for (const changelist of ["14835335", "14113327", undefined]) assert.equal(stationsOf(changelist), undefined);
});

test("15.10's item shop has its sections on the content page and each offer in one, 15.00's neither", async () => {
  const backend = await startBackend();
  try {
    const user = await userLogin(backend.port, "ShopSections");
    const get = async (version, build, path) => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path,
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`, Authorization: `bearer ${user.token}` } })).body;
    const metaOf = (offer, name) => offer.metaInfo.find(({ key }) => key === name)?.value;
    const shopOf = async (version, build) => ({
      page: await get(version, build, "/content/api/pages/fortnite-game"),
      state: (await get(version, build, "/fortnite/api/calendar/v1/timeline")).channels["client-events"].states[0].state,
      storefronts: (await get(version, build, "/fortnite/api/storefront/v2/catalog")).storefronts
    });
    for (const build of [first1510, v1510]) {
      const { page, state, storefronts } = await shopOf("15.10", build);
      const listed = page.shopSections.sectionList.sections.map(({ sectionId }) => sectionId);
      const row = (name) => storefronts.find((storefront) => storefront.name === name)?.catalogEntries ?? [];
      for (const [name, sectionId] of [["BRWeeklyStorefront", "Featured"], ["BRDailyStorefront", "Daily"]]) {
        assert.ok(row(name).length, name);
        for (const offer of row(name)) {
          assert.equal(metaOf(offer, "SectionId"), sectionId, offer.offerId);
          assert.match(metaOf(offer, "TileSize"), /^(Small|Normal)$/);
        }
      }
      // The row as the client fills it: a Small tile alone in its column is only at the row's end.
      for (const name of ["BRWeeklyStorefront", "BRDailyStorefront"]) {
        const sizes = row(name).toSorted((one, other) => (one.categories[0] ?? "").localeCompare(other.categories[0] ?? "") || other.sortPriority - one.sortPriority)
          .map((offer) => metaOf(offer, "TileSize"));
        const columns = sizes.join(" ").replaceAll("Small Small", "Pair");
        assert.ok(!/Small Normal/.test(columns), `${name}: ${columns}`);
      }
      for (const offer of row("BRStarterKits").filter(({ prices }) => prices.some(({ currencyType }) => currencyType === "RealMoney"))) {
        // Without a picture the tile draws the old asset's (Core-Launcher #35); the paks have none for the Powerhouse Pack.
        const pictured = offer.title !== "Powerhouse Pack";
        if (!metaOf(offer, "IsSubscription")) assert.equal(metaOf(offer, "TileSize"), pictured ? "DoubleWide" : "Normal", offer.title);
        assert.equal(Boolean(metaOf(offer, "NewDisplayAssetPath")), pictured, offer.title);
      }
      const crew = storefronts.flatMap(({ catalogEntries }) => catalogEntries).find((offer) => metaOf(offer, "IsSubscription") === "true");
      if (row("BRStarterKits").length) assert.deepEqual(row("BRStarterKits").map(({ title }) => title).filter((title) => /Powerhouse|Metal Team|Samurai|Machinist/.test(title)), ["Powerhouse Pack"]);
      const chief = row("BRWeeklyStorefront").find(({ offerId }) => offerId === "core_br_bundle_masterchief");
      if (chief) assert.match(metaOf(chief, "NewDisplayAssetPath"), /DAv2_CID_971_M_Jupiter/);
      assert.equal(Boolean(crew), row("BRStarterKits").length > 0);
      if (crew) assert.equal(metaOf(crew, "TileSize"), "TripleWide");
      const placed = storefronts.flatMap(({ catalogEntries }) => catalogEntries).map((offer) => metaOf(offer, "SectionId")).filter(Boolean);
      assert.ok(placed.includes("Battlepass"));
      // The pass's holder has the 25 levels there, with the paks' tile (Core-Backend #605).
      const levels = row("BRSeason15").find((offer) => metaOf(offer, "IsLevelBundle") === "true");
      assert.deepEqual([metaOf(levels, "SectionId"), levels.prices[0].finalPrice, levels.prices[0].regularPrice], ["Battlepass", 1850, 3750]);
      assert.match(metaOf(levels, "NewDisplayAssetPath"), /DAv2_BR_BattlePass_Tiers25Levels/);
      // A click on the pass opens its purchase screen; the levels' details page needs an item (0x597FD80).
      const pass = row("BRSeason15").find(({ devName }) => devName === "BR.Season15.BattlePass.01");
      assert.deepEqual([metaOf(pass, "SectionId"), metaOf(pass, "ShouldShowBattlePassPurchase")], ["Battlepass", "true"]);
      assert.equal(metaOf(levels, "ShouldShowBattlePassPurchase"), undefined);
      assert.deepEqual([levels.title, levels.itemGrants], ["", [{ templateId: "Token:AthenaBattlePassTier", quantity: 1 }]]);
      assert.ok(placed.every((sectionId) => listed.includes(sectionId)));
      assert.equal(state.sectionStoreEnds.Daily, state.dailyStoreEnd);
      assert.equal(state.sectionStoreEnds.Featured, state.weeklyStoreEnd);
    }
    const old = await shopOf("15.00", v1500);
    assert.equal(old.page.shopSections, undefined);
    assert.equal(old.state.sectionStoreEnds, undefined);
    assert.ok(old.storefronts.flatMap(({ catalogEntries }) => catalogEntries)
      .every((offer) => !["SectionId", "TileSize", "NewDisplayAssetPath", "ShouldShowBattlePassPurchase"].some((name) => metaOf(offer, name))));
  } finally { await backend.close(); }
});

test("no day of Season 15's shop has a half-empty column before a row's end on 15.10 (Core-Backend #605)", () => inBuild(v1510, () => {
  let alone = 0;
  for (let day = 0; day < 90; ++day) {
    const now = new Date(Date.parse("2020-12-02T12:00:00Z") + day * 86400000);
    for (const [name, offers] of Object.entries(itemShopOffers(now, { mode: "fnbr", seasonStarts: { 15: "2020-12-02" } }))) {
      const laidOut = layOutTiles(offers);
      assert.deepEqual(laidOut.map(({ offerId }) => offerId).sort(), offers.map(({ offerId }) => offerId).sort());
      // The client's order: by category, then as listed.
      const columns = laidOut.toSorted((one, other) => (one.category ?? "").localeCompare(other.category ?? ""))
        .map((offer) => sectionMetaInfo(name, offer).find(({ key }) => key === "TileSize").value).join(" ").replaceAll("Small Small", "Pair");
      assert.ok(!/Small (Normal|Pair)/.test(columns), `day ${day + 1}, ${name}: ${columns}`);
      if (/Small$/.test(columns)) ++alone;
    }
  }
  assert.ok(alone > 0);
}));
