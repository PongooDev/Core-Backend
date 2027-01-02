import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inBuild } from "../src/builds/context.js";
import { certBuild, getBuild } from "../src/builds/detect.js";
import { starterBanners } from "../src/gamedata/banners.js";
import { getItem, itemIds } from "../src/gamedata/items.js";
import { getQuest, questIds, startingQuests } from "../src/gamedata/quests.js";
import { activeBuild, buildGameData, certOnlyReads, dataBuild, dataBuilds } from "../src/gamedata/read.js";
import { isForeignTemplate, templateTable } from "../src/gamedata/templates.js";
import { upgradeData } from "../src/gamedata/upgrades.js";
import { fullProfile, trackChanges, visibleChanges } from "../src/profiles/changes.js";
import { isLimited } from "../src/profiles/vault.js";
import { certUserAgent, post, send, startBackend, userLogin } from "./helpers.js";

const build12 = "3541083";
const agent12 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-Cert-CL-3541083";
const gamedata = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "gamedata");

test("the build is the changelist a request's User-Agent names; builds without their own data get the closest earlier build's", () => {
  const agent = (value) => ({ get: () => value });
  assert.equal(getBuild(agent(agent12)), build12);
  assert.equal(getBuild(agent("game=FortniteGame, engine=UE4, version=4.16.0-3541083+++Fortnite+Release-Cert, platform=Windows")), build12);
  // 3.2's default HTTP User-Agent (UE 4.20, "%s/%s %s/%s") has the engine version alone (#231).
  assert.equal(getBuild(agent("Fortnite/4.20.0-3935073+++Fortnite+Release-3.2 Windows/10.0.17134.1.256.64bit")), "3935073");
  assert.equal(getBuild(agent("Fortnite/4.20.0-3942182+++Fortnite+Release-3.3 Windows/10.0.17134.1.256.64bit")), "3942182");
  assert.equal(getBuild(agent("Fortnite/4.20.0-4000805+++Fortnite+Release-3.5 Windows/10.0.17134.1.256.64bit")), "4000805");
  assert.equal(getBuild(agent("Fortnite/Windows")), "unknown");
  assert.deepEqual(dataBuilds, [certBuild, build12, "3700114", "3724489", "3729133", "3741772", "3757339", "3775276", "3790078", "3807424", "3825894", "3841827", "3847564", "3858292", "3870737", "3889387", "3901517", "3915963", "3935073", "3942182", "4000805", "4019403", "4039451", "4053532", "4072250", "4132537", "4166199", "4214610", "4240749", "4288479", "4305896", "4352937", "4363240", "4402180", "4424678", "4461277", "4480234", "4497486", "4526925", "4543176", "4573096", "4573279", "4629139", "4667333", "4727874", "4834550", "5046157", "5203069", "5625478", "5793395", "6005771", "6058028", "6165369", "6337466", "6428087", "6639283", "6822798", "6922310", "7095426", "7315705", "7609292", "7704164", "7955722", "8456527", "8569414", "8723043", "9380822", "9603448", "9728272", "9901083", "10082788", "10297577", "10481509", "10708866", "10800459", "11039906", "11265652", "11556442", "11883027", "12353830", "12624643", "12837456", "12905909", "13137020", "13315662", "13498980", "13649278", "13777676", "13884634", "14113327", "14211474", "14312695", "14354056", "14456520", "14550713", "14643651", "14786821", "14835335", "15014719", "15070882", "15083856", "15341163", "15526472", "15685441", "15913292", "15987165", "16163563", "16218553"]);
  assert.equal(dataBuild(build12), build12);
  for (const other of [certBuild, "unknown", "3500000", undefined]) assert.equal(dataBuild(other), certBuild);
  // A build without its own data takes the closest earlier one's: a 3.4 (between 3.3 and 3.5.1) would play on 3.3's, 1.7.3 on
  // 1.7.2's.
  assert.equal(dataBuild("3724489"), "3724489");
  assert.equal(dataBuild("3729133"), "3729133");
  assert.equal(dataBuild("3741772"), "3741772");
  assert.equal(dataBuild("3757339"), "3757339");
  assert.equal(dataBuild("3775276"), "3775276");
  assert.equal(dataBuild("3790078"), "3790078");
  assert.equal(dataBuild("3807424"), "3807424");
  assert.equal(dataBuild("3825894"), "3825894");
  assert.equal(dataBuild("3841827"), "3841827");
  assert.equal(dataBuild("3847564"), "3847564");
  assert.equal(dataBuild("3858292"), "3858292");
  assert.equal(dataBuild("3870737"), "3870737");
  assert.equal(dataBuild("3889387"), "3889387");
  assert.equal(dataBuild("3901517"), "3901517");
  assert.equal(dataBuild("3935073"), "3935073");
  assert.equal(dataBuild("3942182"), "3942182");
  assert.equal(dataBuild("3950000"), "3942182");
  assert.equal(dataBuild("4000805"), "4000805");
  assert.equal(dataBuild("4010000"), "4000805");
  assert.equal(dataBuild("4019403"), "4019403");
  assert.equal(dataBuild("4030000"), "4019403");
  assert.equal(dataBuild("4039451"), "4039451");
  assert.equal(dataBuild("4050000"), "4039451");
  assert.equal(dataBuild("3710000"), "3700114");
  assert.equal(dataBuild("3600000"), build12);
  assert.equal(activeBuild(), certBuild, "outside a request");
  assert.equal(inBuild(build12, activeBuild), build12);
  assert.equal(inBuild("unknown", activeBuild), certBuild);
});

test("1.2's data is Cert's with its overlay: the Founder's rare laser sword, pickaxes, Twitch quest 7, banners", () => {
  assert.deepEqual(fs.readdirSync(path.join(gamedata, build12)).sort(), ["banners.json", "items.json", "quests.json", "upgrades.json"]);
  const both = (read) => [read(), inBuild(build12, read)];
  const ore = "Schematic:sid_edged_sword_medium_laser_founders_r_ore_t01";

  // Cert's rare sword evolves with the very rare one's recipes (into the very rare sword); 1.2 has rare recipes.
  assert.deepEqual(both(() => getItem(ore).conversions),
    [["Evolve.SID.Edged.Sword.Medium.Laser.Founders.VR.Ore.T02"], ["Evolve.SID.Edged.Sword.Medium.Laser.Founders.R.Ore.T02"]]);
  assert.deepEqual(both(() => getItem("Schematic:sid_edged_sword_medium_laser_founders_r_crystal_t04").conversions),
    [["Evolve.SID.Edged.Sword.Medium.Laser.Founders.VR.Crystal.T05"], undefined]);
  assert.deepEqual(both(() => upgradeData().recipes["Evolve.SID.Edged.Sword.Medium.Laser.Founders.R.Ore.T02"]?.results),
    [undefined, [{ quantity: 1, templateId: "Schematic:sid_edged_sword_medium_laser_founders_r_ore_t02" }]]);
  assert.ok(inBuild(build12, () => upgradeData().recipes["Evolve.SID.Edged.Sword.Medium.Laser.Founders.VR.Ore.T02"]));

  // 1.2's pickaxes don't count toward the backpack (bInventorySizeLimited false on the asset).
  assert.deepEqual(both(() => isLimited({ templateId: "Weapon:wid_harvest_pickaxe_c_t01" })), [true, false]);
  assert.deepEqual(both(() => isLimited({ templateId: "Weapon:wid_assault_auto_c_ore_t01" })), [true, true]);

  // Twitch quest 7 counts BluGlo collected instead of a stat; its objective keeps its name (completion_<name>).
  const [certQuest, quest12] = both(() => getQuest("twitchquest_reactive_7").objectives[0]);
  assert.deepEqual([certQuest.name, certQuest.stat, certQuest.item], ["quest_reactive_twitch_7", "quest_reactive_twitch_7", undefined]);
  assert.deepEqual([quest12.name, quest12.stat, quest12.item, quest12.itemEvent],
    ["quest_reactive_twitch_7", undefined, "FortMissionInfo:blugloworlditemdata", "Collect"]);

  // Four Other banners became Special; the starter (Standard) banners are the same.
  assert.deepEqual([certBuild, build12].map((build) => buildGameData(build, "banners").icons.OtherBanner28), ["Other", "Special"]);
  assert.deepEqual(...both(starterBanners));

  // The same templates, so a shared account holds nothing either build lacks.
  assert.deepEqual(...both(itemIds));
  assert.deepEqual(...both(questIds));
  assert.deepEqual(...both(startingQuests));
  assert.equal(inBuild(build12, () => isForeignTemplate(ore)), false);
});

test("every file a build overlays is read per build, never as Cert's alone", async () => {
  await import("../src/app.js");
  const overlaid = dataBuilds.filter((build) => build !== certBuild)
    .flatMap((build) => fs.readdirSync(path.join(gamedata, build)).map((file) => path.basename(file, ".json")));
  assert.ok(overlaid.length);
  for (const name of overlaid) {
    assert.ok(fs.existsSync(path.join(gamedata, `${name}.json`)), `${name} overlays a Cert file`);
    assert.ok(!certOnlyReads.has(name), `${name}.json is read with readGameData; read it through perBuild`);
  }
});

test("items whose template only another build has are left out of what a client is sent, and kept", () => {
  const table = templateTable();
  table.add("a", new Set(["x", "y"]));
  table.add("b", new Set(["x", "z"]));
  const foreignOf = (build) => ["x", "y", "z", "nobody's"].filter((id) => table.isForeign(build, id));
  assert.deepEqual([foreignOf("a"), foreignOf("b"), foreignOf("no data build")], [["z"], ["y"], []]);

  const hidden = (templateId) => templateId === "Hero:only_elsewhere";
  const profile = {
    version: "core", wipeNumber: 1, stats: { attributes: { level: 3 } },
    items: { kept: { templateId: "Hero:everywhere", attributes: {}, quantity: 1 }, gone: { templateId: "Hero:only_elsewhere", attributes: {}, quantity: 1 } }
  };
  assert.deepEqual(Object.keys(fullProfile(profile, hidden).items), ["kept"]);
  assert.deepEqual(Object.keys(profile.items), ["kept", "gone"]);

  const tracker = trackChanges(profile);
  tracker.setItemAttribute("gone", "level", 2);
  tracker.setItemAttribute("kept", "level", 2);
  tracker.setStat("level", 4);
  // An evolution keeps the item id: the client loses the old template's item and never sees the new one.
  tracker.removeItem("kept");
  tracker.addItem("kept", { templateId: "Hero:only_elsewhere", attributes: {}, quantity: 1 });
  tracker.removeItem("gone");
  assert.deepEqual(visibleChanges(tracker.changes, hidden).map(({ changeType, itemId, name }) => [changeType, itemId ?? name]),
    [["itemAttrChanged", "kept"], ["statModified", "level"], ["itemRemoved", "kept"]]);
  assert.equal(visibleChanges(tracker.changes).length, tracker.changes.length, "no real template is foreign");
});

// The same account, played on Cert and on 1.2.
async function sharedAccount(backend) {
  const login = await userLogin(backend.port, "BothBuilds");
  const give = (templateId, quantity = 1) => post(backend.port, `/admin/api/accounts/${login.accountId}/grant`, undefined, { templateId, quantity });
  const run = (agent, name, body = {}) => send({
    host: "127.0.0.1", port: backend.port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${login.accountId}/client/${name}?profileId=profile0&rvn=-1`,
    headers: { "User-Agent": agent, Authorization: `bearer ${login.token}`, "Content-Type": "application/json" }
  }, JSON.stringify(body));
  const profile = async (agent) => (await run(agent, "QueryProfile")).body.profileChanges[0].profile;
  const ids = async (templateId) => Object.entries((await profile(certUserAgent)).items)
    .filter(([, item]) => item.templateId === templateId).map(([itemId]) => itemId);
  const amount = async (templateId) => Object.values((await profile(certUserAgent)).items)
    .filter((item) => item.templateId === templateId).reduce((sum, item) => sum + item.quantity, 0);
  return { give, run, profile, ids, amount };
}

test("a 1.2 client evolves the Founder's rare laser sword with 1.2's recipe, a Cert client with Cert's", async () => {
  const backend = await startBackend();
  try {
    const account = await sharedAccount(backend);
    const ore = "Schematic:sid_edged_sword_medium_laser_founders_r_ore_t01";
    await account.give(ore, 2);
    await account.give("AccountResource:schematicxp", 100000);
    await account.give("AccountResource:reagent_c_t01", 100);
    await account.give("AccountResource:reagent_weapons", 10);
    await account.give("HomebaseNode:t2_main_180921fb0"); // Evolution.Schematic.Weapons.Melee.Swords.Tier2a
    const [first, second] = await account.ids(ore);
    // An item evolves at its tier's top level.
    for (const targetItemId of [first, second]) {
      for (let level = 1; level < 10; level++) assert.equal((await account.run(certUserAgent, "UpgradeItem", { targetItemId })).status, 200);
    }
    const schematicXp = await account.amount("AccountResource:schematicxp");

    const evolved12 = await account.run(agent12, "ConvertItem", { targetItemId: first, conversionIndex: 0 });
    assert.equal(evolved12.status, 200);
    const evolvedCert = await account.run(certUserAgent, "ConvertItem", { targetItemId: second, conversionIndex: 0 });
    assert.equal(evolvedCert.status, 200);
    assert.deepEqual(await account.ids("Schematic:sid_edged_sword_medium_laser_founders_r_ore_t02"), [first]);
    assert.deepEqual(await account.ids("Schematic:sid_edged_sword_medium_laser_founders_vr_ore_t02"), [second]);
    // 1.2's recipe: 1500 schematic XP, 10 reagent_c_t01, 1 reagent_weapons; Cert's very rare one: 2000, 15, 2.
    assert.equal(await account.amount("AccountResource:schematicxp"), schematicXp - 1500 - 2000);
    assert.equal(await account.amount("AccountResource:reagent_c_t01"), 100 - 10 - 15);
    assert.equal(await account.amount("AccountResource:reagent_weapons"), 10 - 1 - 2);

    // The rare crystal sword evolves no further on 1.2; Cert still offers its (locked) recipe.
    await account.give("Schematic:sid_edged_sword_medium_laser_founders_r_crystal_t04");
    const [crystal] = await account.ids("Schematic:sid_edged_sword_medium_laser_founders_r_crystal_t04");
    const none = await account.run(agent12, "ConvertItem", { targetItemId: crystal, conversionIndex: 0 });
    assert.equal(none.status, 400);
    assert.match(none.body.errorMessage, /has no evolution 0/);
    const locked = await account.run(certUserAgent, "ConvertItem", { targetItemId: crystal, conversionIndex: 0 });
    assert.equal(locked.status, 400);
    assert.match(locked.body.errorMessage, /Swords\.Tier2a\.3a\.4a\.5a/);

    // Both builds load the whole profile.
    const [onCert, on12] = [await account.profile(certUserAgent), await account.profile(agent12)];
    assert.deepEqual(Object.keys(on12.items).sort(), Object.keys(onCert.items).sort());
  } finally {
    backend.close();
  }
});

test("a build's overlay holds every file its data differs from Cert's in, so a new build never falls back to Cert's", () => {
  // Overlays apply to Cert's data, not the build before's: 1.8.1's first overlay held only the files 1.8.1 changed, and
  // every other file (Fortnitemares' quests, Hexsylvania's world, the Halloween llama) went back to Cert's (#102).
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "gamedata");
  const builds = dataBuilds.filter((build) => build !== certBuild).sort((a, b) => Number(a) - Number(b));
  for (let i = 1; i < builds.length; i++) {
    const files = (build) => new Set(fs.readdirSync(path.join(dir, build)).filter((file) => file.endsWith(".json")));
    const later = files(builds[i]);
    for (const file of files(builds[i - 1])) assert.ok(later.has(file), `gamedata/${builds[i]} has no ${file}, which ${builds[i - 1]} has`);
  }
  // 1.8.1 plays on 1.8's data but for what its patch changed.
  const changed = ["athena", "fabricator", "homebasenodes", "items", "objectivestats", "transmog"];
  for (const file of fs.readdirSync(path.join(dir, "3724489")).map((file) => file.replace(/\.json$/, ""))) {
    if (!changed.includes(file)) assert.deepEqual(buildGameData("3729133", file, null), buildGameData("3724489", file, null), file);
  }
  assert.equal(buildGameData("3729133", "athena", {}).quests.athenadaily_playmatches.objectives[0].count, 5);
});
