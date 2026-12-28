import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { birthday2019EventQuests, birthday2019Llama } from "../src/events/birthday2019.js";
import { blockEventOf, blockStates } from "../src/events/block.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { activeEventFlags, blockSlab, configureEvents, jetpackFlag, lobbySeason9, ltm14DaysOfSummer, ltmMash, ltmVigilante, ltmWax,
  unvaultingDay } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { jetpack940States } from "../src/events/jetpack940.js";
import { hasLtm } from "../src/events/ltms.js";
import { season4Flag } from "../src/events/season4flags.js";
import { season9Phase1, season9Phase2 } from "../src/events/talesofbeyond.js";
import { wargamesFlag } from "../src/events/wargames.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getCardPack, getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { buildOfSeason } from "../src/profiles/seasons.js";
import { storefronts } from "../src/store/catalog.js";
import { eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { giftEligibility, receiverErrors } from "../src/store/gifting.js";
import { configureItemShop, itemShopOffers, seasonOfBuild } from "../src/store/itemshop.js";
import { subgroupToken } from "../src/tournaments/eventsservice.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 9.40 (CL-7315705, Update v9.40, 17 July 2019), Season 9, on its own data (gamedata/7315705): the Tactical
// Shotgun, the career flags, the Jetpack after The Final Showdown, the Block's Cordial Courtyard and Llama Sphinx, and Save
// the World's 2nd Birthday (its quests, the 2nd Year Birthday Llama, 8-Bit Demo).
const v940 = "7315705";
const v930 = "7095426";
const userAgent940 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-9.40-CL-7315705";
const userAgent930 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-9.30-CL-7095426";
const userAgent1000 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-10.0-CL-7704164";
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const season9 = { mode: "auto", seasonStarts: { 9: "2019-05-09" } };
const typesOf = (states) => states[0]?.events.map(({ eventType }) => eventType) ?? [];

test("9.40 is known as 9.40 on its own data", () => {
  assert.equal(versionOf(v940), "9.40");
  assert.equal(allowedBuildList(["9.40"]).join(), v940);
  assert.equal(dataBuild(v940), v940);
  assert.equal(dataBuild(v930), v930, "9.30 keeps its own data");
  assert.equal(dataBuild("7400000"), v940);
  assert.equal(releasedOn(v940), Date.UTC(2019, 6, 17));
  assert.equal(buildOfSeason(9), "7609292", "9.41 is Season 9's newest");
  assert.equal(seasonName(9), "Season 9 (9.00 – 9.41)");
  const season = inBuild(v940, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [9, "BRSeason9", 100]);
  assert.equal(inBuild(v940, seasonOfBuild), 9);
});

test("9.40's data: 58 more cosmetics, the Tactical Shotgun, the 2nd Birthday's quests and llama", () => {
  const [c940, c930] = [inBuild(v940, athenaCosmetics), inBuild(v930, athenaCosmetics)];
  assert.equal(Object.keys(c940).length, Object.keys(c930).length + 58);
  assert.ok(Object.keys(c930).every((id) => Object.hasOwn(c940, id)));
  assert.ok(Object.hasOwn(c940, "AthenaCharacter:cid_475_athena_commando_m_multibot"), "Mecha Team Leader");
  inBuild(v940, () => {
    assert.ok(getItem("Weapon:wid_shotgun_highsemiauto_athena_vr_ore_t03"), "the Epic Tactical Shotgun");
    assert.ok(getQuest("anniversaryquest_2019_kill_cake_sploders"));
    assert.equal(getCardPack(birthday2019Llama).displayName, "2nd Year Birthday Llama");
    // Update v9.41's, already in 9.40's paks (not served, events/events.js).
    assert.ok(athenaChallengeSchedules().season9_ot_schedule);
    assert.ok(athenaChallengeSchedules().schedule_birthday2019_br);
  });
  assert.equal(inBuild(v930, () => getQuest("anniversaryquest_2019_kill_cake_sploders")), undefined);
});

test("Season 9's events run on to 9.40; Update v9.41's Overtime and Birthday flags aren't served", () => {
  const flags = activeEventFlags(v940);
  for (const flag of [lobbySeason9, wargamesFlag, season9Phase1, season9Phase2]) assert.ok(flags.includes(flag), flag);
  for (const flag of ["EventFlag.LTE_S9_Overtime", "EventFlag.Anniversary2019_BR", "EventFlag.BirthdayBattleBus2nd", "EventFlag.WorldCupBattleBus", jetpackFlag]) {
    assert.equal(flags.includes(flag), false, flag);
  }
  for (const id of ["season9Lobby", "wargames", "talesOfBeyond"]) assert.deepEqual(eventCard(id).ranges, [[6337466, 7609292]], id);
  assert.deepEqual(eventCard("stellarHorizon").ranges, [[6822798, 7609292]]);
  assert.deepEqual(season4Flag(ltmWax).builds, [6428087, 7609292]);
  assert.deepEqual(season4Flag(ltmVigilante).builds, [6573057, 7609292]);
  assert.deepEqual(season4Flag(ltmMash).builds, [6922310, 7609292]);
  assert.deepEqual(season4Flag(ltm14DaysOfSummer).builds, [7095426, 7609292]);
  assert.deepEqual(season4Flag(unvaultingDay(3)).builds, [7095426, 7609292]);
  for (const id of ["fiftyFiftySeason9", "teamRumbleSeason9", "swordFightSeason9Squads", "hordeRush", "arenaSolo", "tournamentS9Solo", "creative",
    "useWithCareDuos", "classicSeason9Squads"]) {
    assert.equal(hasLtm(id, v940), true, id);
  }
  for (const id of ["teamSplashdown", "tagSquads", "tagSolo", "powerUpSolo", "stormChasers"]) {
    assert.deepEqual([hasLtm(id, v940), hasLtm(id, v930)], [false, true], `${id}: its playlist isn't in 9.40's paks`);
  }
  assert.deepEqual(buildPlaylists[v940], buildPlaylists[v930]);
});

test("the Jetpack in the loot from The Final Showdown to Update v9.41, on 9.40 only", () => {
  withConfig(season9, () => {
    assert.deepEqual(typesOf(inBuild(v940, () => jetpack940States(at("2019-07-20T18:00:00Z")))).includes(jetpackFlag), false);
    assert.deepEqual(typesOf(inBuild(v940, () => jetpack940States(at("2019-07-20T18:10:00Z")))), [jetpackFlag]);
    assert.deepEqual(typesOf(inBuild(v940, () => jetpack940States(at("2019-07-22T23:00:00Z")))), [jetpackFlag]);
    assert.deepEqual(typesOf(inBuild(v940, () => jetpack940States(at("2019-07-23T00:10:00Z")))), []);
    assert.deepEqual(inBuild(v930, () => jetpack940States(at("2019-07-21T12:00:00Z"))), [], "9.30 has no Jetpack flag");
  });
  assert.deepEqual(season4Flag(jetpackFlag).builds, [7315705, 7315705]);
  assert.deepEqual(eventCard("jetpack940").ranges, [[7315705, 7315705]]);
});

test("9.40's Block: Cordial Courtyard, then Llama Sphinx from 24 July", () => {
  assert.equal(blockEventOf(v940)?.id, "block940");
  assert.equal(blockEventOf(v930)?.id, "block930");
  withConfig(season9, () => {
    for (const [day, slab] of [["05-09", 1], ["07-17", 1], ["07-23", 1], ["07-24", 2], ["07-31", 2]]) {
      assert.deepEqual(typesOf(inBuild(v940, () => blockStates(at(`2019-${day}T00:00:00Z`)))), [blockSlab(slab)], day);
    }
  });
});

test("Save the World's 2nd Birthday: its two quests, the 2nd Year Birthday Llama for 1,000 Summer Tickets and 8-Bit Demo", () => {
  withConfig(season9, () => {
    assert.deepEqual(inBuild(v940, birthday2019EventQuests), ["anniversaryquest_2019_kill_cake_sploders", "anniversaryquest_2019_complete_cake_repeatable"]);
    assert.ok(inBuild(v940, eventQuests).includes("anniversaryquest_2019_complete_cake_repeatable"));
    assert.deepEqual(inBuild(v930, birthday2019EventQuests), []);
    const llama = (build) => inBuild(build, () => storefronts(null)).flatMap(({ catalogEntries }) => catalogEntries)
      .find(({ offerId }) => offerId === "core_event_birthday2019_llama");
    assert.deepEqual([llama(v940).prices[0].currencySubType, llama(v940).prices[0].finalPrice], ["AccountResource:eventcurrency_summer", 1000]);
    assert.equal(llama(v930), undefined);
    const demo = "Hero:hid_constructor_016_m_v1_blockbuster_sr_t01";
    const heroes = (build) => inBuild(build, () => eventStoreOffers(at("2019-07-18T12:00:00Z"))[eventStorefront]).map(({ templateId }) => templateId);
    assert.ok(heroes(v940).includes(demo));
    assert.equal(heroes(v930).includes(demo), false);
  });
});

test("9.40's shop: Season 9's history with its cosmetics in, Mecha Team Leader on 19 July; 9.30 never shows him", () => {
  const shopConfig = { mode: "fnbr", rotationHour: 0, seasonStarts: { 9: "2019-05-09" } };
  configureItemShop(() => shopConfig);
  try {
    const mecha = "AthenaCharacter:cid_475_athena_commando_m_multibot";
    const history = JSON.parse(fs.readFileSync(new URL("../src/store/itemshop-season9.json", import.meta.url), "utf8")).days;
    const day = history.find(({ featured, daily }) => [...featured, ...daily].some(([templateId]) => templateId === mecha));
    assert.equal(day.date, "2019-07-19");
    const offersOn = (build) => inBuild(build, () => {
      const shop = itemShopOffers(at(`${day.date}T12:00:00Z`), shopConfig);
      return [...shop.BRWeeklyStorefront, ...shop.BRDailyStorefront].map(({ templateId }) => templateId);
    });
    assert.ok(offersOn(v940).includes(mecha));
    assert.equal(offersOn(v930).includes(mecha), false);
  } finally {
    configureItemShop(null);
  }
});

test("9.40's gift recipient check: 404 for no Fortnite account, the gift's refusal, else the offer", () => {
  const offer = { offerId: "o", athena: true, currencyType: "MtxCurrency", templateId: "AthenaCharacter:cid_x", price: 800 };
  const receiver = (owned = false, athena = true) => ({ hasProfile: (id) => athena && id === "athena", profile: (id) => ({ profile: id === "athena"
    ? { items: owned ? { a: { templateId: "AthenaCharacter:cid_x" } } : {}, stats: { attributes: {} } } : { items: {}, stats: { attributes: {} } } }) });
  const friends = (daysAgo) => ({ get: () => ({ status: "ACCEPTED", created: new Date(Date.now() - daysAgo * 86400000).toISOString() }) });
  inBuild(v940, () => {
    assert.deepEqual(giftEligibility({ senderId: "s", receiverId: "r", receiver: null, friends: friends(3), offer, settingsValue: {} }), { status: 404 });
    assert.deepEqual(giftEligibility({ senderId: "s", receiverId: "r", receiver: receiver(false, false), friends: friends(3), offer, settingsValue: {} }),
      { status: 404 });
    assert.deepEqual(giftEligibility({ senderId: "s", receiverId: "r", receiver: receiver(), friends: friends(1), offer, settingsValue: {} }),
      { status: 400, code: "errors.com.epicgames.fortnite.gift_recipient_is_not_eligible_friend" });
    const ok = giftEligibility({ senderId: "s", receiverId: "r", receiver: receiver(), friends: friends(3), offer, settingsValue: {} });
    assert.equal(ok.status, 200);
    assert.deepEqual([ok.body.price.finalPrice, ok.body.items[0].itemType], [800, "AthenaCharacter:cid_x"]);
    assert.equal(giftEligibility({ senderId: "s", receiverId: "r", receiver: receiver(), friends: friends(3), offer, settingsValue: { gifting: false } }), null);
  });
  // From Season X the client words the module's code.
  for (const build of ["9380822", "15014719"]) {
    assert.deepEqual(inBuild(build, () => giftEligibility({ senderId: "s", receiverId: "r", receiver: receiver(), friends: friends(1), offer, settingsValue: {} })),
      { status: 400, code: "errors.com.epicgames.modules.gamesubcatalog.gift_recipient_is_not_eligible_friend" });
  }
});

test("9.40's endpoints: the career flag's setSubgroup and the team tokens, the gift check, a party member's disconnect", async () => {
  const backend = await startBackend();
  try {
    const one = await userLogin(backend.port, "Flag940One");
    const two = await userLogin(backend.port, "Flag940Two");
    const call = (method, path, token, userAgent = userAgent940, body) => send({ host: "127.0.0.1", port: backend.port, method, path,
      headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) } },
    body ? JSON.stringify(body) : undefined);

    const set = await call("POST", `/fortnite/api/game/v2/events/v2/setSubgroup/${one.accountId}`, one.token, userAgent940,
      { subgroupName: "GeoIdentity", subgroupValue: "US" });
    assert.equal(set.status, 204);
    assert.equal((await call("POST", `/fortnite/api/game/v2/events/v2/setSubgroup/${two.accountId}`, one.token, userAgent940,
      { subgroupName: "GeoIdentity", subgroupValue: "US" })).status, 403, "only one's own");
    assert.equal((await call("POST", `/fortnite/api/game/v2/events/v2/setSubgroup/${one.accountId}`, one.token, userAgent940,
      { subgroupName: "GeoIdentity", subgroupValue: "" })).status, 400);
    const flag = subgroupToken("GeoIdentity", "US");
    assert.equal(flag, "GroupIdentity_GeoIdentity_US");
    const player = await call("GET", `/api/v1/players/Fortnite/${one.accountId}`, one.token);
    assert.ok(player.body.tokens.includes(flag), JSON.stringify(player.body));
    const team = await call("GET", `/api/v1/players/Fortnite/tokens?teamAccountIds=${one.accountId},${two.accountId}`, one.token);
    assert.equal(team.status, 200);
    assert.deepEqual(team.body.accounts.map(({ accountId, tokens }) => [accountId, tokens.includes(flag)]),
      [[one.accountId, true], [two.accountId, false]]);
    const old = await call("GET", `/api/v1/players/Fortnite/${one.accountId}`, one.token, userAgent930);
    assert.equal(old.body.tokens.includes(flag), false, "9.30 has no flags");
    // Season X's stats page still reads the flag token (Core-Backend #460), beside its Arena tokens (#462).
    const seasonX = await call("GET", `/api/v1/players/Fortnite/${one.accountId}`, one.token, userAgent1000);
    assert.ok(seasonX.body.tokens.includes(flag), JSON.stringify(seasonX.body));
    const seasonXTeam = await call("GET", `/api/v1/players/Fortnite/tokens?teamAccountIds=${one.accountId}`, one.token, userAgent1000);
    assert.deepEqual(seasonXTeam.body.accounts, [{ accountId: one.accountId, tokens: [flag] }]);

    const unknown = await call("GET", "/fortnite/api/storefront/v2/gift/check_eligibility/recipient/nobody940/offer/core_x", one.token);
    assert.equal(unknown.status, 400, "an offer that isn't in the store");

    const party = (await post(backend.port, "/party/api/v1/Fortnite/parties", one.token,
      { join_info: { connection: { id: "one@prod", meta: {} }, meta: {} }, config: { joinability: "OPEN" } })).body;
    assert.equal((await post(backend.port, `/party/api/v1/Fortnite/parties/${party.id}/members/${one.accountId}/join`, two.token,
      { connection: { id: "two@prod", meta: {} }, meta: {} })).status, 200);
    const disconnect = await post(backend.port, `/party/api/v1/Fortnite/parties/${party.id}/members/${two.accountId}/disconnect`, two.token,
      { id: "two@prod", update: { "urn:epic:conn:type_s": "game" }, delete: [] });
    assert.equal(disconnect.status, 204);
    const member = (await get(backend.port, `/party/api/v1/Fortnite/parties/${party.id}`, one.token)).body.members
      .find(({ account_id }) => account_id === two.accountId);
    assert.ok(member.connections[0].disconnected_at, "kept, disconnected");
    assert.equal(member.connections[0].meta["urn:epic:conn:type_s"], "game");
    assert.equal((await post(backend.port, `/party/api/v1/Fortnite/parties/${party.id}/members/${two.accountId}/disconnect`, one.token, {})).status, 403);
    await post(backend.port, `/party/api/v1/Fortnite/parties/${party.id}/members/${one.accountId}/join`, two.token, { connection: { id: "two@prod", meta: {} }, meta: {} });
    const back = (await get(backend.port, `/party/api/v1/Fortnite/parties/${party.id}`, one.token)).body.members
      .find(({ account_id }) => account_id === two.accountId);
    assert.equal(back.connections[0].disconnected_at, undefined, "back on a new connection");
  } finally {
    backend.close();
  }
});
