import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inBuild } from "../src/builds/context.js";
import { bookData, specialBookPages } from "../src/collectionbook/pages.js";
import { eventBookPages } from "../src/events/fortnitemares.js";
import { buildGameData } from "../src/gamedata/read.js";
import { send, startBackend, userLogin } from "./helpers.js";

// The special collection book pages nothing grants: Hydraulic, Scavenger, the Storm Zone heroes, Vindertech and
// Lunar New Year's, each on every build whose data has it.
const builds = { "1.7.2": "3700114", "1.8": "3724489", "1.9": "3757339", "1.11": "3807424", "2.4.2": "3870737", "2.5": "3889387" };
const route = ({ accountId }, command, profileId) => `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profileId}&rvn=-1`;
function as(changelist, port, urlPath, token, body) {
  const text = JSON.stringify(body);
  const headers = { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-${changelist}`, Authorization: `bearer ${token}`,
    "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) };
  return send({ host: "127.0.0.1", port, method: "POST", path: urlPath, headers }, text);
}
const page = (id) => `CollectionBookPage:${id}`;
const stormZone = ["PageSpecial_Hydraulic", "PageSpecial_Hydraulic_Crystal", "PageSpecial_Scavenger", "PageSpecial_Scavenger_Crystal"];
const vindertech = ["PageSpecial_Weapons_Melee_StormZone2", "PageSpecial_Weapons_Melee_StormZone2_Crystal",
  "PageSpecial_Weapons_Ranged_StormZone2", "PageSpecial_Weapons_Ranged_StormZone2_Crystal"];
const lunarWeapons = ["PageSpecial_Weapons_ChineseNewYear2018", "PageSpecial_Weapons_Crystal_ChineseNewYear2018"];
const heroes = ["PageSpecial_Scavenger_Heroes", "PageSpecial_StormZone_Heroes"];
const expected = {
  "1.7.2": { schematics: stormZone, people: heroes },
  "1.8": { schematics: stormZone, people: heroes },
  "1.9": { schematics: [...stormZone, ...vindertech], people: heroes },
  "1.11": { schematics: [...stormZone, ...vindertech], people: heroes },
  "2.4.2": { schematics: [...stormZone, ...vindertech], people: heroes },
  "2.5": { schematics: [...stormZone, ...vindertech, ...lunarWeapons], people: ["PageSpecial_ChineseNewYear2018_Heroes", ...heroes] }
};

test("each build's book gets the special pages its data has and nothing grants, once", async () => {
  const backend = await startBackend();
  try {
    const query = async (changelist, player, profileId) =>
      (await as(changelist, backend.port, route(player, "QueryProfile", profileId), player.token, {})).body.profileChanges[0].profile;
    // The special pages besides the event ones (Fortnitemares', Survive the Holidays').
    const pages = (profile) => Object.values(profile.items).map((item) => item.templateId)
      .filter((templateId) => templateId.startsWith("CollectionBookPage:PageSpecial_") && !/Halloween2017|Winter2017/.test(templateId)).sort();

    for (const [build, { schematics, people }] of Object.entries(expected)) {
      const player = await userLogin(backend.port, `SpecialPages${build}`);
      assert.deepEqual(pages(await query(builds[build], player, "collection_book_schematics0")), schematics.map(page).sort(), build);
      assert.deepEqual(pages(await query(builds[build], player, "collection_book_people0")), people.map(page).sort(), build);
      // Loading the book again adds nothing.
      assert.deepEqual(pages(await query(builds[build], player, "collection_book_schematics0")), schematics.map(page).sort(), build);
    }
  } finally {
    backend.close();
  }
});

test("from 5.0 every page of a build's book can be had: from onboarding, with its event, or as a special page", () => {
  const builds = fs.readdirSync(new URL("../gamedata", import.meta.url)).filter((name) => Number(name) >= 4214610);
  assert.ok(builds.length > 40);
  for (const build of builds) {
    const quests = JSON.stringify(buildGameData(build, "quests", {})).toLowerCase();
    inBuild(build, () => {
      const given = specialBookPages();
      const missing = Object.keys(bookData().pages).filter((id) => !given.includes(id) && !quests.includes(`"collectionbookpage:${id.toLowerCase()}"`));
      // The test page, and the event pages before 11.20.
      assert.deepEqual(missing.filter((id) => !/^test_|^PageSpecial_(Halloween2017_|SpringItOn2018_People)/.test(id)), [], build);
      assert.ok(given.every((id) => !quests.includes(`"collectionbookpage:${id.toLowerCase()}"`)), build);
    });
  }
  const pages = (build) => inBuild(build, eventBookPages);
  assert.deepEqual(pages("4166199").filter((id) => !pages("4214610").includes(id)), [], "5.0 keeps 4.5's");
  for (const id of ["PageSpecial_RoadTrip2018_Heroes", "PageSpecial_RoadTrip2018_Weapons", "PageSpecial_RoadTrip2018_Weapons_Crystal"]) {
    assert.equal(pages("4166199").includes(id), false, id);
    assert.ok(pages("4214610").includes(id), id);
  }
  assert.ok(pages("4497486").includes("PageSpecial_RatRod_Weapons"));
  assert.ok(pages("6005771").includes("PageSpecial_Weapons_Neon") && pages("6005771").includes("PageSpecial_Weapons_VinderTech"));
  assert.equal(pages("4629139").includes("PageSpecial_Halloween2017_Heroes"), false, "with its event only");
});

test("a book that has pages already gets the missing ones on its next load, without a login: none twice, nothing taken", async () => {
  let backend = await startBackend();
  try {
    const books = ["collection_book_schematics0", "collection_book_people0"];
    const player = await userLogin(backend.port, "SpecialPagesLater");
    const load = async (changelist) => Object.assign({}, ...await Promise.all(books.map(async (profileId) =>
      (await as(changelist, backend.port, route(player, "QueryProfile", profileId), player.token, {})).body.profileChanges[0].profile.items)));
    const templates = (items) => Object.values(items).map(({ templateId }) => templateId.toLowerCase());
    const unlocked = (changelist) => inBuild(changelist, () => eventBookPages().map((id) => page(id).toLowerCase()));
    let before = {};
    // 4.5, 5.0 (Road Trip), 6.20 (the Rat Rod), 9.41 (the retro sci-fi weapons and heroes), 14.00: one account, one token.
    for (const changelist of ["4166199", "4214610", "4497486", "7609292", "14211474"]) {
      const items = await load(changelist);
      for (const [itemId, item] of Object.entries(before)) assert.deepEqual(items[itemId], item, `${changelist} keeps ${item.templateId}`);
      assert.equal(new Set(templates(items)).size, templates(items).length, `${changelist}: no page twice`);
      assert.ok(unlocked(changelist).every((id) => templates(items).includes(id)), changelist);
      assert.ok(Object.keys(items).length > Object.keys(before).length, `${changelist} adds its own`);
      assert.deepEqual(await load(changelist), items, `${changelist}: loading again changes nothing`);
      before = items;
    }

    // An account of a build whose book lacked a few of its pages (14.00's retro sci-fi heroes and SMGs before Core gave them).
    const late = Object.entries(before).filter(([, { templateId }]) => /RetroSciFi_Heroes|SMGs_Weapons/i.test(templateId));
    assert.ok(late.length >= 2);
    backend = await backend.restart({ beforeStart: () => {
      for (const name of fs.readdirSync(backend.dataDir, { recursive: true }).filter((file) => /collection_book_\w+\.json$/.test(file))) {
        const file = `${backend.dataDir}/${name}`;
        const profile = JSON.parse(fs.readFileSync(file, "utf8"));
        for (const [itemId] of late) delete profile.items[itemId];
        fs.writeFileSync(file, JSON.stringify(profile));
      }
    } });
    const items = await load("14211474");
    for (const [itemId, item] of Object.entries(before)) if (!late.some(([id]) => id === itemId)) assert.deepEqual(items[itemId], item);
    assert.deepEqual(templates(items).sort(), templates(before).sort());
    assert.ok(late.every(([itemId]) => !items[itemId]), "they were gone, and came back as new items");
  } finally {
    backend.close();
  }
});
