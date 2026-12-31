import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { getItem } from "../src/gamedata/items.js";
import { findOffer, storefronts } from "../src/store/catalog.js";
import { dailyCoins, eventStoreOffers } from "../src/store/eventstore.js";
import { eventCurrencyOf } from "../src/events/eventtickets.js";
import { seasonMoment } from "../src/store/itemshop.js";

// The Weekly Store's featured item by the day of the season's replay, as Epic's notes date them (store/eventstore.js weeklyFeaturedByBuild).
const weeks = {
  4132537: [4, { "2018-05-20": "explosive_launcher_military", "2018-06-02": "assault_military_surgical", "2018-06-15": "sniper_military" }],
  4166199: [4, { "2018-06-15": "sniper_military", "2018-06-29": "assault_military_auto", "2018-07-06": "pistol_firecracker" }],
  4214610: [5, { "2018-07-14": null, "2018-07-20": "assault_autodrum" }],
  4240749: [5, { "2018-07-20": "assault_autodrum", "2018-08-03": "sniper_flintlock_scope" }],
  4667333: [7, { "2019-01-02": "pistol_silenced_christmas", "2019-01-04": "assault_winter", "2019-01-11": "explosive_rocket_winter", "2019-01-20": null }],
  4727874: [7, { "2019-01-02": "pistol_silenced_christmas", "2019-01-04": "assault_winter", "2019-01-11": "explosive_rocket_winter", "2019-01-20": null }],
  4834550: [7, { "2019-01-20": null, "2019-02-01": "explosive_medieval", "2019-02-10": null }],
  5046157: [7, { "2019-02-01": "explosive_medieval", "2019-02-15": "sniper_medieval", "2019-02-22": "shotgun_dragon_drum" }],
  5203069: [8, { "2019-03-02": "sniper_crossbow", "2019-03-08": "hid_commando_013_stpatricks_f_v2", "2019-03-22": null }],
  5625478: [8, { "2019-03-15": "hid_outlander_013_stpatricks", "2019-03-22": "hid_commando_013_stpatricks_m", "2019-03-30": null, "2019-04-05": "explosive_steampunk", "2019-04-20": null }],
  5793395: [8, { "2019-04-05": "explosive_steampunk", "2019-04-12": "shotgun_steampunk", "2019-04-20": null }],
  6005771: [8, { "2019-04-12": "shotgun_steampunk", "2019-04-20": "launcher_grenade_easter", "2019-04-26": null }],
  6058028: [8, { "2019-04-26": "launcher_flintlock", "2019-05-03": null }],
  6165369: [8, { "2019-04-26": "launcher_flintlock", "2019-05-03": "assault_steampunk_drum" }],
  6337466: [9, { "2019-05-12": "piercing_spear_steampunk", "2019-05-18": null }],
  6639283: [9, { "2019-05-25": null }],
  7095426: [9, { "2019-07-05": "hid_commando_guntough_f_4thjuly", "2019-07-12": "explosive_retroscifi", "2019-07-19": null }],
  7609292: [9, { "2019-07-12": "explosive_retroscifi", "2019-07-19": null, "2019-07-26": "shotgun_retroscifi" }],
  9380822: [10, { "2019-09-27": "shotgun_boombox_drum", "2019-10-04": "blunt_hammer_boombox", "2019-10-11": "blunt_shovel_halloween" }]
};
// Every week-dated weapon above: outside its week the featured slot holds none of them.
const dated = new Set(Object.values(weeks).flatMap(([, days]) => Object.values(days)).filter(Boolean));
const start = Date.now();
const momentOn = (day, season) => {
  for (let i = 0; i < 160; i += 1) {
    const at = new Date(start + i * 24 * 60 * 60 * 1000);
    if (seasonMoment(at, null, season).toISOString().slice(0, 10) === day) return at;
  }
  throw new Error(`${day} is not in Season ${season}'s replay`);
};
const nameOf = ({ templateId }) => templateId.split(":")[1].replace(/^sid_/, "").replace(/_sr(_ore)?_t01$/, "");

test("each Season 4 to 10 build features the week's own weapon", () => {
  for (const [build, [season, days]] of Object.entries(weeks)) inBuild(build, () => {
    for (const [day, name] of Object.entries(days)) {
      const [first] = eventStoreOffers(momentOn(day, season)).STWRotationalEventStorefront;
      if (!name) assert.ok(!dated.has(nameOf(first)), `${build} ${day}: ${nameOf(first)}`);
      else assert.deepEqual([nameOf(first), first.price, first.eventLimit], [name, name.startsWith("hid_") ? 2800 : 1680, 1], `${build} ${day}`);
    }
  });
});

test("Season 7's Christmas weapons are out of the weekly store in Seasons 8 and 9", () => {
  for (const build of ["5203069", "5625478", "5793395", "6005771", "6058028", "6165369", "6337466", "6428087", "6639283"]) inBuild(build, () => {
    for (let day = 0; day < 80; day += 1) {
      const offers = eventStoreOffers(new Date(start + day * 24 * 60 * 60 * 1000)).STWRotationalEventStorefront;
      assert.ok(!offers.some(({ templateId }) => /winter|christmas|bbgun/.test(templateId)), `${build} day ${day}`);
    }
  });
});

test("the Ice King joins the Event Store on 17 January of Season 7's replay, from 7.20", () => {
  const iceKing = "Hero:hid_constructor_023_sr_t01";
  const price = (build, day) => inBuild(build, () => eventStoreOffers(momentOn(day, 7)).STWSpecialEventStoreFront.find(({ templateId }) => templateId === iceKing)?.price);
  assert.equal(inBuild("4727874", () => getItem(iceKing)).name, "The Ice King");
  assert.deepEqual([price("4727874", "2019-01-15"), price("4727874", "2019-01-18"), price("4667333", "2019-01-18")], [undefined, 2800, undefined]);
});

test("4.4.2 on sells Diecast Jonesy and Chromium Ramirez, and 4.0 and 4.1 no Military weapon before its update", () => {
  const ids = (build) => inBuild(build, () => eventStoreOffers(new Date(start)).STWSpecialEventStoreFront.map(({ templateId }) => templateId));
  for (const sex of ["m", "f"]) for (const build of ["4132537", "4166199"]) assert.ok(ids(build).includes(`Hero:hid_commando_015_${sex}_v1_blockbuster_sr_t01`), build);
  for (const build of ["4039451", "4053532"]) for (const name of ["explosive_launcher_military", "assault_military_surgical", "sniper_military", "assault_military_auto"]) {
    assert.ok(!ids(build).includes(`Schematic:sid_${name}_sr_ore_t01`), `${build} ${name}`);
  }
});

test("a week of two features both: Four Leaf Wildcat, Sir Lancelot and Dragon's Fist beside the first", () => {
  const pair = (build, season, day) => inBuild(build, () => eventStoreOffers(momentOn(day, season)).STWRotationalEventStorefront.slice(0, 2).map(nameOf));
  assert.deepEqual(pair("5625478", 8, "2019-03-15"), ["hid_outlander_013_stpatricks", "hid_commando_013_stpatricks_f_v1"]);
  assert.deepEqual(pair("5625478", 8, "2019-03-22"), ["hid_commando_013_stpatricks_m", "piercing_spear_medieval"]);
  assert.deepEqual(pair("5046157", 7, "2019-02-15"), ["sniper_medieval", "blunt_hammer_heavy_dragon"]);
});

test("Season 7's Mythic heroes come on their own days, for 3,200 Gold", () => {
  const sold = (build, day) => inBuild(build, () => eventStoreOffers(momentOn(day, 7)).STWSpecialEventStoreFront.filter(({ price }) => price === 3200).map(({ templateId }) => getItem(templateId).name));
  assert.deepEqual(sold("4727874", "2019-01-22"), []);
  assert.deepEqual(sold("4727874", "2019-02-10"), ["Lynx Kassandra"]);
  assert.deepEqual(sold("4834550", "2019-01-25"), ["Lynx Kassandra"]);
  assert.deepEqual(sold("5046157", "2019-02-15"), ["Lynx Kassandra", "Subzero Zenith", "Wukong"]);
});

test("Flux: five Epic and ten Rare a week before 4.3's notes, with five Legendary on Season 4's, ten, twenty and ten Legendary after", () => {
  const limits = (build) => inBuild(build, () => {
    const weekly = eventStoreOffers(new Date(start)).STWRotationalEventStorefront;
    return ["vr", "r", "sr"].map((rarity) => weekly.filter(({ templateId }) => templateId === `AccountResource:reagent_evolverarity_${rarity}`).map(({ eventLimit }) => eventLimit));
  });
  for (const build of ["3807424", "4019403"]) assert.deepEqual(limits(build), [[5], [10], []], build);
  for (const build of ["4039451", "4053532", "4072250"]) assert.deepEqual(limits(build), [[5], [10], [5]], build);
  for (const build of ["4117433", "4166199", "4214610", "5046157", "7609292"]) assert.deepEqual(limits(build), [[10], [20], [10]], build);
});

test("8.00 ends Daily Coins: its weekly legendary weapon and trap cost 1,680 Gold", () => {
  const offers = (build) => inBuild(build, () => eventStoreOffers(new Date(start)).STWRotationalEventStorefront);
  const forCoins = (build) => offers(build).filter(({ currencySubType }) => currencySubType === dailyCoins);
  assert.deepEqual(forCoins("5046157").map(({ price }) => price), [700, 700]);
  for (const build of ["5203069", "6337466", "7704164"]) {
    assert.deepEqual(forCoins(build), [], build);
    assert.ok(offers(build).some(({ templateId, price }) => /sid_(wall|floor|ceiling)_\w+_sr_t01/.test(templateId) && price === 1680), build);
    assert.equal(new Set(offers(build).map(({ offerId }) => offerId)).size, offers(build).length, build);
  }
});

test("Founder's Coins buy a Founder's Llama only before Update v1.5", () => {
  const sold = (build) => inBuild(build, () => Boolean(findOffer("core_event_founders_llama")));
  assert.deepEqual(["3541083", "3700114", "3807424", "4053532"].map(sold), [true, false, false, false]);
});

// Epic's Homebase Status Reports of 15 December 2020 and 21 January 2021 (store/eventstore.js season15EventItems).
test("Season 15's store has its reports' items, each from its day", () => {
  const sold = (build, day, templateId) => inBuild(build, () => eventStoreOffers(momentOn(day, 15)).STWSpecialEventStoreFront.find((offer) => offer.templateId === templateId)?.price);
  const added = [["14937640", "2020-12-26", "Schematic:sid_explosive_rocket_winter_sr_ore_t01", 1680], ["14937640", "2021-01-02", "Hero:hid_ninja_034_toymonkey_sr_t01", 2800],
    ["14937640", "2021-01-09", "Hero:hid_ninja_020_sr_t01", 2800], ["15083856", "2021-01-25", "Hero:hid_commando_014_wukong_sr_t01", 3200],
    ["15083856", "2021-01-25", "Schematic:sid_blunt_hammer_heavy_dragon_sr_ore_t01", 1680]];
  for (const [build, from, templateId, price] of added) {
    const before = new Date(Date.parse(from) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    assert.deepEqual([sold(build, before, templateId), sold(build, from, templateId)], [undefined, price], templateId);
  }
});

test("the llamas for event tickets leave with their events: the Wild West Llama with 11.10, the Fortnitemares Llama for Mild Meadows' Lunar Llama", () => {
  const llamas = (build) => inBuild(build, () => storefronts({ items: {} }).find(({ name }) => name === "CardPackStoreGameplay").catalogEntries.map(({ offerId }) => offerId));
  assert.ok(llamas("9562734").includes("core_event_wildwest2019_llama"));
  for (const build of ["9901083", "10708866", "11556442", "14786821", "15685441"]) assert.ok(!llamas(build).includes("core_event_wildwest2019_llama"), build);
  for (const build of ["15341163", "15526472", "15685441"]) {
    assert.ok(llamas(build).includes("core_event_lunar2021_llama") && !llamas(build).includes("core_event_fortnitemares2020_llama"), build);
    assert.equal(inBuild(build, () => eventCurrencyOf("AccountResource:Campaign_Event_Currency")), "AccountResource:eventcurrency_lunar", build);
  }
  assert.ok(!llamas("15083856").includes("core_event_lunar2021_llama"));
});
