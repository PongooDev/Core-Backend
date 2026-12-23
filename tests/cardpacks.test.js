import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { bannerIds } from "../src/gamedata/banners.js";
import { getCardPack, itemIds } from "../src/gamedata/items.js";
import { dataBuilds, readGameData } from "../src/gamedata/read.js";
import { rollContents, rollOptions, upgradedPack } from "../src/cardpacks/contents.js";
import { post, startBackend, userLogin } from "./helpers.js";

const items = new Set(Object.keys(readGameData("items", {})).map((id) => id.toLowerCase()));
const command = (accountId, name) => `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=profile0&rvn=-1`;

async function account(backend) {
  const login = await userLogin(backend.port, "CoreTest");
  const run = (name, body) => post(backend.port, command(login.accountId, name), login.token, body);
  const give = (templateId, quantity = 1) => post(backend.port, `/admin/api/accounts/${login.accountId}/grant`, undefined, { templateId, quantity });
  const profile = async () => (await run("QueryProfile", {})).body.profileChanges[0].profile;
  const find = async (templateId) => Object.entries((await profile()).items).find(([, item]) => item.templateId === templateId);
  return { ...login, run, give, profile, find };
}

test("the packs players can get roll real items, and the descriptions decide what kind", () => {
  const roll = (id) => rollContents(id).map((item) => item.templateId);
  for (const id of ["CardPack:cardpack_bronze", "CardPack:cardpack_worker_vr", "CardPack:cardpack_defender_r", "CardPack:cardpack_trapwalldarts_uc",
    "CardPack:cardpack_custom_firecracker_r", "CardPack:cardpack_event_founders", "CardPack:zcp_heroxp_t01", "CardPack:zcp_reagent_c_t02_high"]) {
    const rolled = roll(id);
    assert.ok(rolled.length > 0, id);
    for (const templateId of rolled) assert.ok(items.has(templateId.toLowerCase()), `${id} -> ${templateId}`);
  }
  assert.match(roll("CardPack:cardpack_worker_vr")[0], /^Worker:worker.*_vr_t01$/);
  assert.match(roll("CardPack:cardpack_trapwalldarts_uc")[0], /^Schematic:sid_wall_darts_/);
  assert.match(roll("CardPack:cardpack_custom_firecracker_r")[0], /firecracker/);
  assert.deepEqual(rollContents("CardPack:zcp_heroxp_t01"), [{ templateId: "AccountResource:heroxp", quantity: 100 }]);
  assert.deepEqual(rollContents("CardPack:zcp_reagent_c_t02_high"), [{ templateId: "AccountResource:reagent_c_t02", quantity: 2 }]);
  assert.deepEqual(roll("CardPack:cardpack_founders_banners_t01"),
    ["FounderTier1Banner1", "FounderTier1Banner2", "FounderTier1Banner3", "FounderTier1Banner4"].map((row) => `HomebaseBannerIcon:${row}`));
  const options = rollOptions("CardPack:cardpack_choice_hero_r");
  assert.equal(options.length, 2);
  for (const option of options) assert.match(option.itemType, /^Hero:hid_.*_r_t01$/);
});

test("OpenCardPack takes the pack, grants what it held and reports it for the llama store", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    await user.give("CardPack:cardpack_bronze");
    const [packId, pack] = await user.find("CardPack:cardpack_bronze");
    assert.equal(pack.attributes.pack_source, "Store");

    // A roll past the upgrade chances keeps the llama bronze.
    const random = Math.random;
    Math.random = () => 0.99;
    let opened;
    try {
      opened = await user.run("OpenCardPack", { cardPackItemId: packId, selectionIdx: 0 });
    } finally {
      Math.random = random;
    }
    assert.equal(opened.status, 200);
    const [notification] = opened.body.notifications;
    assert.deepEqual([notification.type, notification.primary, notification.lootGranted.tierGroupName, notification.displayLevel], ["cardPackResult", true, "CardPack_Bronze", 0]);
    const after = await user.profile();
    assert.equal(after.items[packId], undefined);
    assert.ok(notification.lootGranted.items.length > 0);
    for (const loot of notification.lootGranted.items) {
      if (loot.itemProfile === "profile0") assert.equal(after.items[loot.itemGuid].templateId, loot.itemType);
    }

    assert.equal((await user.run("OpenCardPack", { cardPackItemId: packId, selectionIdx: 0 })).status, 400);
  } finally {
    backend.close();
  }
});

test("store llamas can turn silver or gold, from the silver and gold llama definitions that ship", () => {
  const upgrade = (templateId, roll) => upgradedPack(templateId, roll).templateId;
  assert.equal(upgrade("CardPack:cardpack_bronze", 0.99), "CardPack:cardpack_bronze");
  assert.equal(upgrade("CardPack:cardpack_bronze", 0.1), "CardPack:cardpack_silver");
  assert.equal(upgrade("CardPack:cardpack_bronze", 0.01), "CardPack:cardpack_gold");
  assert.equal(upgrade("CardPack:cardpack_bronze_melee", 0.01), "CardPack:cardpack_gold_melee");
  assert.equal(upgrade("CardPack:cardpack_bronze_personnel", 0.1), "CardPack:cardpack_silver_personnel");
  assert.equal(upgrade("CardPack:cardpack_event_2017_winter_1", 0.01), "CardPack:cardpack_gold");
  // The Mini Reward Llama only has a silver version.
  assert.equal(upgrade("CardPack:cardpack_basic", 0.01), "CardPack:cardpack_basic_silver");
  assert.equal(upgrade("CardPack:cardpack_basic", 0.99), "CardPack:cardpack_basic");
  assert.equal(upgrade("CardPack:cardpack_worker_vr", 0.01), "CardPack:cardpack_worker_vr");

  for (const id of ["CardPack:cardpack_silver", "CardPack:cardpack_gold", "CardPack:cardpack_silver_melee", "CardPack:cardpack_basic_silver"]) {
    const rolled = rollContents(id);
    assert.ok(rolled.length >= 3, id);
    for (const item of rolled) assert.ok(items.has(item.templateId.toLowerCase()), `${id} -> ${item.templateId}`);
  }
  // Six items and the gold llama's Founder's Coins.
  assert.equal(rollContents("CardPack:cardpack_gold").length, 7);
});

test("a gold Upgrade Llama reports displayLevel 2 and the gold group, and still counts as the llama opened", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    await user.give("Quest:homebaseonboardingafteroutpost");
    await user.give("CardPack:cardpack_bronze");
    await user.give("CardPack:cardpack_basic");
    const [bronzeId] = await user.find("CardPack:cardpack_bronze");
    const [basicId] = await user.find("CardPack:cardpack_basic");

    const random = Math.random;
    Math.random = () => 0.01;
    let gold;
    let silver;
    try {
      gold = await user.run("OpenCardPack", { cardPackItemId: bronzeId, selectionIdx: 0 });
      silver = await user.run("OpenCardPack", { cardPackItemId: basicId, selectionIdx: 0 });
    } finally {
      Math.random = random;
    }
    const [goldResult] = gold.body.notifications;
    assert.deepEqual([goldResult.displayLevel, goldResult.lootGranted.tierGroupName, goldResult.lootGranted.items.length], [2, "CardPack_Gold", 7]);
    assert.deepEqual(goldResult.lootGranted.items.filter((item) => item.itemType === "AccountResource:eventcurrency_founders").map((item) => item.quantity), [20]);
    const [silverResult] = silver.body.notifications;
    assert.deepEqual([silverResult.displayLevel, silverResult.lootGranted.tierGroupName], [1, "CardPack_Basic_Silver"]);

    const quest = Object.values(await user.profile().then((profile) => profile.items))
      .find((item) => item.templateId === "Quest:homebaseonboardingafteroutpost");
    assert.equal(quest.attributes.completion_open_card_pack, 1);
  } finally {
    backend.close();
  }
});

test("ten llamas opened at once (13.40) each roll their own, may turn gold, and leave the eleventh", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    await user.give("CardPack:cardpack_bronze", 11);
    const llamas = async () => Object.entries((await user.profile()).items).filter(([, item]) => item.templateId === "CardPack:cardpack_bronze").map(([id]) => id);
    const held = await llamas();
    assert.equal(held.length, 11, "one item a llama, which the client counts and sends");

    const random = Math.random;
    Math.random = () => 0.01;
    let opened;
    try {
      opened = await user.run("OpenCardPackBatch", { cardPackItemIds: held.slice(0, 10) });
    } finally {
      Math.random = random;
    }
    assert.equal(opened.status, 200);
    assert.equal(opened.body.notifications.length, 1);
    const [result] = opened.body.notifications;
    assert.deepEqual([result.type, result.displayLevel, result.lootGranted.items.length], ["cardPackResult", 2, 70]);
    assert.deepEqual(await llamas(), held.slice(10));
    // The same request again: none of the ten is there any more.
    assert.equal((await user.run("OpenCardPackBatch", { cardPackItemIds: held.slice(0, 10) })).status, 400);
    assert.deepEqual(await llamas(), held.slice(10));
  } finally {
    backend.close();
  }
});

test("a choice pack gives the option picked", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    await user.give("CardPack:cardpack_choice_hero_r");
    const [packId, pack] = await user.find("CardPack:cardpack_choice_hero_r");
    assert.equal(pack.attributes.options.length, 2);

    assert.equal((await user.run("OpenCardPack", { cardPackItemId: packId, selectionIdx: 5 })).status, 400);
    const opened = await user.run("OpenCardPack", { cardPackItemId: packId, selectionIdx: 1 });
    const [loot] = opened.body.notifications[0].lootGranted.items;
    assert.equal(loot.itemType, pack.attributes.options[1].itemType);
    assert.equal((await user.profile()).items[loot.itemGuid].templateId, loot.itemType);
  } finally {
    backend.close();
  }
});

test("the rewards screen opens several packs at once, and packs granted before pack_source get one", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    await user.give("CardPack:zcp_heroxp_t01", 2);
    const packs = Object.entries((await user.profile()).items).filter(([, item]) => item.templateId === "CardPack:zcp_heroxp_t01").map(([id]) => id);
    const batch = await user.run("OpenCardPackBatch", { cardPackItemIds: [...packs, "missing"] });
    assert.equal(batch.status, 200);
    assert.deepEqual(batch.body.notifications[0].lootGranted.items.map((item) => [item.itemType, item.quantity]),
      [["AccountResource:heroxp", 100], ["AccountResource:heroxp", 100]]);

    const file = path.join(backend.dataDir, "accounts", user.accountId, "profiles", "profile0.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    saved.items["old-pack"] = { templateId: "CardPack:cardpack_choice_all_r", attributes: { level: 1 }, quantity: 1 };
    fs.writeFileSync(file, JSON.stringify(saved));
    const old = (await user.profile()).items["old-pack"];
    assert.equal(old.attributes.pack_source, "Store");
    assert.equal(old.attributes.options.length, 2);
  } finally {
    backend.close();
  }
});

// Core-Backend #40: the llama store reads an opened pack's cardPackResult, and with no items in it shows "Oh no! Your
// pack didn't contain anything" (FortStoreContext's OpenCardPack callback, 1.2 sub_142C1CA80 / Cert sub_2C21850).
test("a Founders Banners pack whose banners the account already has opens to those banners (#40)", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    const packTemplate = "CardPack:cardpack_founders_banners_t01";
    await user.give(packTemplate, 2);
    const packs = Object.entries((await user.profile()).items).filter(([, item]) => item.templateId === packTemplate).map(([id]) => id);
    assert.equal(packs.length, 2);

    const first = await user.run("OpenCardPack", { cardPackItemId: packs[0], selectionIdx: 0 });
    const banners = first.body.notifications[0].lootGranted.items;
    assert.deepEqual(banners.map((loot) => loot.itemType),
      ["FounderTier1Banner1", "FounderTier1Banner2", "FounderTier1Banner3", "FounderTier1Banner4"].map((row) => `HomebaseBannerIcon:${row}`));

    // A banner is owned once, so the second pack adds none: it reports the banners the account holds.
    const second = await user.run("OpenCardPack", { cardPackItemId: packs[1], selectionIdx: 0 });
    assert.equal(second.status, 200);
    const [result] = second.body.notifications;
    assert.equal(result.type, "cardPackResult");
    assert.deepEqual(result.lootGranted.items.map((loot) => [loot.itemType, loot.itemGuid, loot.itemProfile, loot.quantity]),
      banners.map((loot) => [loot.itemType, loot.itemGuid, "profile0", 1]));
    const after = await user.profile();
    assert.equal(after.items[packs[1]], undefined, "the pack is used up");
    assert.equal(Object.values(after.items).filter((item) => item.templateId.startsWith("HomebaseBannerIcon:FounderTier1")).length, 4);
  } finally {
    backend.close();
  }
});

test("a pack that gives nothing is refused and kept, opened alone or with the mission rewards (#40)", async () => {
  const backend = await startBackend();
  try {
    const user = await account(backend);
    // Accounts are shared by builds: a choice pack rolled where its options' template exists, opened on a build without it.
    await user.give("CardPack:cardpack_choice_hero_r");
    const [packId] = await user.find("CardPack:cardpack_choice_hero_r");
    const file = path.join(backend.dataDir, "accounts", user.accountId, "profiles", "profile0.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const option of saved.items[packId].attributes.options) option.itemType = "Hero:hid_no_such_hero_r_t01";
    fs.writeFileSync(file, JSON.stringify(saved));

    const opened = await user.run("OpenCardPack", { cardPackItemId: packId, selectionIdx: 0 });
    assert.equal(opened.status, 400);
    assert.equal(opened.body.errorCode, "errors.com.epicgames.fortnite.card_pack_empty");
    assert.ok((await user.profile()).items[packId], "the pack is kept");

    for (const cardPackItemIds of [[packId], ["missing"], [packId, "missing"]]) {
      const batch = await user.run("OpenCardPackBatch", { cardPackItemIds });
      assert.equal(batch.status, 400, JSON.stringify(cardPackItemIds));
    }
    assert.ok((await user.profile()).items[packId], "the pack is still kept");

    // With a pack that does open, the batch reports that one and keeps the other.
    await user.give("CardPack:zcp_heroxp_t01");
    const [heroXpPack] = await user.find("CardPack:zcp_heroxp_t01");
    const batch = await user.run("OpenCardPackBatch", { cardPackItemIds: [packId, heroXpPack] });
    assert.equal(batch.status, 200);
    assert.deepEqual(batch.body.notifications[0].lootGranted.items.map((item) => [item.itemType, item.quantity]), [["AccountResource:heroxp", 100]]);
    const after = await user.profile();
    assert.ok(after.items[packId]);
    assert.equal(after.items[heroXpPack], undefined);
  } finally {
    backend.close();
  }
});

test("a banner pack gives its banner, on every build that has the pack", () => {
  const rows = {
    stormzone_banners_stonewood: "SurvivalBannerStonewoodComplete", winter_banner_hard: "SurvivalBannerHolidayHard",
    storm2018_banner_med: "SurvivalBannerStorm2018Med", horde_banner_2018_twinepeaks: "HordeBanner2018TwinePeaks",
    winter2018_banner_iciclecluster: "Winter2018IcicleCluster", winter2018_banner_wave30endgame: "Winter2018Wave30Complete",
    achievement_banner_gognome: "AchievementGoGnome"
  };
  const seen = new Set();
  for (const build of dataBuilds) inBuild(build, () => {
    const banners = new Set(bannerIds());
    for (const id of itemIds().filter((templateId) => /^cardpack:.*_banner/i.test(templateId))) {
      const rolled = rollContents(id);
      assert.ok(rolled.length > 0 && rolled.every(({ templateId }) => banners.has(templateId)), `${build} ${id} -> ${JSON.stringify(rolled)}`);
      const row = rows[id.toLowerCase().replace("cardpack:cardpack_", "")];
      if (!row) continue;
      assert.deepEqual(rolled, [{ templateId: `HomebaseBannerIcon:${row}`, quantity: 1 }]);
      seen.add(row);
    }
  });
  assert.equal(seen.size, Object.keys(rows).length);
});

test("9.30 on: Wargames Rewards hold their zone's reward, as 9.00's", () => {
  const rewards = () => [1, 2, 3, 4].map((zone) => rollContents(`CardPack:zcp_ironcity_t0${zone}`));
  const on900 = inBuild("6337466", rewards);
  assert.ok(on900.every((items) => items.length > 0));
  for (const build of ["7095426", "7315705", "9603448", "13884634"]) assert.deepEqual(inBuild(build, rewards), on900, build);
});

test("the Legendary Troll Stash holds eight items, one of them Legendary, not one schematic", () => {
  for (const build of ["4497486", "9603448", "13884634"]) inBuild(build, () => {
    for (const id of ["CardPack:cardpack_jackpot", "CardPack:cardpack_jackpot_collectionbook"]) {
      const rolled = rollContents(id);
      assert.equal(rolled.length, 8, `${build} ${id}`);
      assert.ok(rolled.some(({ templateId }) => /_sr_/.test(templateId)));
    }
  });
});

test("a ticket llama holds a weapon or hero of its own event, Epic or Legendary", () => {
  const last = (build, name, count = 1) => inBuild(build, () => Array.from({ length: 40 }, () => rollContents(`CardPack:cardpack_event_${name}`).slice(-count).map(({ templateId }) => templateId)));
  const sets = [
    ["3807424", "2017_winter", /vacuumtube|hid_[a-z]+_013_/], ["3889387", "2018_spring", /dragon|hid_[a-z]+_014_/],
    ["4000805", "2018_storm", /neonglow|hid_[a-z]+_015_/], ["4039451", "2018_blockbuster", /military|hid_[a-z]+_016_/],
    ["4214610", "2018_roadtrip", /flintlock|hid_[a-z]+_017_/], ["9603448", "2019_season11_ww", /flintlock|hid_[a-z]+_017_/]
  ];
  for (const [build, name, set] of sets) for (const [templateId] of last(build, name)) {
    assert.match(templateId, set, name);
    assert.match(templateId, /_(vr|sr)_/, name);
  }
  for (const [hero, survivor] of last("4497486", "2018_halloween", 2)) {
    assert.match(hero, /^Hero:hid_.*hw_(vr|sr)_t01$/);
    assert.match(survivor, /^Worker:worker_?halloween/);
  }
});

test("a Birthday Llama holds a weapon and a hero of its year, one of them Legendary", () => {
  const birthday = (build, name) => inBuild(build, () => Array.from({ length: 40 }, () => rollContents(`CardPack:cardpack_event_${name}`).slice(-2).map(({ templateId }) => templateId)));
  const first = birthday("4240749", "2018_anniversary");
  const second = birthday("7315705", "2019_anniversary");
  for (const [weapon, hero] of [...first, ...second]) {
    assert.match(weapon, /^Schematic:/);
    assert.match(hero, /^Hero:/);
    assert.ok([weapon, hero].every((templateId) => /_(vr|sr)_/.test(templateId)) && [weapon, hero].some((templateId) => /_sr_/.test(templateId)));
  }
  assert.ok(!second.flat().some((templateId) => /vacuumtube|dragon|neonglow|scavenger|hydraulic/.test(templateId)), "no first year item");
});

test("a pack named after an item gives that item", () => {
  const gives = [
    ["3807424", "sniper_standard_winter_sr", "Schematic:sid_sniper_standard_winter_sr_ore_t01"], ["3807424", "launcher_grenade_winter_sr", "Schematic:sid_launcher_grenade_winter_sr_ore_t01"],
    ["3889387", "dragon_assault_auto_sr", "Schematic:sid_assault_dragon_sr_ore_t01"], ["3889387", "dragon_shotgun_standard_sr", "Schematic:sid_shotgun_dragon_sr_ore_t01"],
    ["3889387", "dragon_sniper_scope_sr", "Schematic:sid_sniper_dragon_sr_ore_t01"], ["3889387", "spring_defendermelee_sr", "Defender:did_defendermelee_basic_f_sr_t01"],
    ["4000805", "assault_neonglow_sr", "Schematic:sid_assault_neonglow_sr_ore_t01"], ["4039451", "sniper_crossbow_military_sr", "Schematic:sid_sniper_crossbow_military_sr_ore_t01"],
    ["4039451", "pistol_handcannon_de_military_sr", "Schematic:sid_pistol_handcannon_de_sr_ore_t01"], ["4214610", "defendershotgun_basic_f_vr", "Defender:did_defendershotgun_basic_f_vr_t01"],
    ["4214610", "trap_ceiling_falling_vr", "Schematic:sid_ceiling_falling_vr_t01"], ["4214610", "trap_floor_freeze_vr", "Schematic:sid_floor_freeze_vr_t01"]
  ];
  for (const [build, pack, templateId] of gives) assert.deepEqual(inBuild(build, () => rollContents(`CardPack:cardpack_${pack}`)), [{ templateId, quantity: 1 }], pack);
  inBuild("4214610", () => {
    for (let roll = 0; roll < 20; roll++) {
      assert.match(rollContents("CardPack:cardpack_event_scavenger_melee_vr")[0].templateId, /^Schematic:sid_(edged|blunt|piercing)_.*scavenger_vr_/);
      assert.match(rollContents("CardPack:cardpack_event_scavenger_ranged_vr")[0].templateId, /^Schematic:sid_(assault|shotgun|pistol|sniper|launcher)_.*scavenger_vr_/);
    }
  });
});

test("People and Weapon Llamas hold people and weapons, as many as they say", () => {
  const items = (id) => rollContents(id).filter(({ templateId }) => !templateId.startsWith("AccountResource:"));
  for (const build of ["3807424", "4214610", "13884634"]) inBuild(build, () => {
    for (const [id, kind] of [["personnel_reward", /^(Worker|Hero|Defender):/], ["weapons_reward", /^Schematic:sid_(?!wall|floor|ceiling)/]]) {
      const count = Number(/at least (\d+)/i.exec(getCardPack(`CardPack:cardpack_bronze_${id}`).description)?.[1] ?? 4);
      const rolled = items(`CardPack:cardpack_bronze_${id}`);
      assert.equal(rolled.length, count, `${build} ${id}`);
      for (const { templateId } of rolled) assert.match(templateId, kind);
    }
  });
});

test("trap and people expeditions bring traps and survivors home", () => {
  for (const build of ["3870737", "7315705"]) inBuild(build, () => {
    const roll = (name) => rollContents(`CardPack:zcp_expedition_${name}`);
    for (const name of ["traprun_short_t01", "traprun_medium_t03", "traprun_long_t04"]) {
      assert.equal(roll(name).length, 3, name);
      for (const { templateId } of roll(name)) assert.match(templateId, new RegExp(`^Trap:tid_.*_${name.slice(-3)}$`, "i"));
    }
    assert.deepEqual([roll("peoplerun_short_t00").length, roll("peoplerun_medium_t00").length], [1, 2]);
    assert.match(roll("peoplerun_short_t00")[0].templateId, /^Worker:/);
  });
});

test("13.20's Gold Cache holds Gold", () => {
  for (const build of ["13777676", "13884634"]) inBuild(build, () => assert.deepEqual(rollContents("CardPack:cardpack_cache_gold").map(({ templateId }) => templateId), ["AccountResource:eventcurrency_scaling"]));
});
