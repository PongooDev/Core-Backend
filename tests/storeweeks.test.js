import { test } from "node:test";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { getItem } from "../src/gamedata/items.js";
import { eventStoreOffers } from "../src/store/eventstore.js";
import { seasonMoment } from "../src/store/itemshop.js";

// The Weekly Store's featured item by the day of the season's replay, as Epic's notes date them (store/eventstore.js weeklyFeaturedByBuild).
const weeks = {
  4132537: [4, { "2018-05-20": "explosive_launcher_military", "2018-06-02": "assault_military_surgical", "2018-06-15": "sniper_military" }],
  4166199: [4, { "2018-06-15": "sniper_military", "2018-06-29": "assault_military_auto", "2018-07-06": "pistol_firecracker" }],
  4214610: [5, { "2018-07-14": null, "2018-07-20": "assault_autodrum" }],
  4240749: [5, { "2018-07-20": "assault_autodrum", "2018-08-03": "sniper_flintlock_scope" }],
  4727874: [7, { "2019-01-02": "pistol_silenced_christmas", "2019-01-20": null }],
  4834550: [7, { "2019-01-20": null, "2019-02-01": "explosive_medieval", "2019-02-10": null }],
  5046157: [7, { "2019-02-01": "explosive_medieval", "2019-02-15": "sniper_medieval", "2019-02-22": "shotgun_dragon_drum" }],
  5203069: [8, { "2019-03-02": "sniper_crossbow", "2019-03-22": null }],
  5625478: [8, { "2019-03-22": "piercing_spear_medieval", "2019-03-30": null, "2019-04-05": "explosive_steampunk", "2019-04-20": null }],
  5793395: [8, { "2019-04-05": "explosive_steampunk", "2019-04-12": "shotgun_steampunk", "2019-04-20": null }],
  6005771: [8, { "2019-04-12": "shotgun_steampunk", "2019-04-20": "launcher_grenade_easter" }],
  6058028: [8, { "2019-04-26": "launcher_flintlock", "2019-05-03": null }],
  6165369: [8, { "2019-04-26": "launcher_flintlock", "2019-05-03": "assault_steampunk_drum" }]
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
const nameOf = ({ templateId }) => templateId.split(":")[1].replace(/^sid_|_sr_ore_t01$/g, "");

test("each Season 4 to 8 build features the week's own weapon", () => {
  for (const [build, [season, days]] of Object.entries(weeks)) inBuild(build, () => {
    for (const [day, name] of Object.entries(days)) {
      const [first] = eventStoreOffers(momentOn(day, season)).STWRotationalEventStorefront;
      if (!name) assert.ok(!dated.has(nameOf(first)), `${build} ${day}: ${nameOf(first)}`);
      else assert.deepEqual([nameOf(first), first.price, first.eventLimit], [name, 1680, 1], `${build} ${day}`);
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
