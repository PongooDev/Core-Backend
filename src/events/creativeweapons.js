import { getItem, itemIds } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";

// The Battle Royale and Save the World weapons, items and traps the Creative inventory has no row for (Core-Backend #612, the admin
// panel's switch creativeWeapons, off by default), from the build's own item data. creativeinventory.js makes the rows.
// The client's menu takes a row of any item its asset manager finds (15.21 UFortCreativeItemListPanelData::GetAssetsToLoadFromDataTable
// 0x5B9BB20: every bIncluded row, no limit) and finds the row of an item again by comparing ids (FindItemInListTable 0x5BBE940), so the
// row needs the item's own primary asset id. DefaultGame.ini scans Save the World's folders (/Game/Items/Weapons, /Game/Items/Traps)
// for the same types as Battle Royale's, so its items resolve there too: a headless 15.21 server (Battle Royale) found and loaded every row added here.

// That id's type is the item's ItemType, not its folder: items.json has every one of these as Weapon. The items the lists below take
// that are EFortItemType::Consumable, from 15.21's assets (🟡 the same on the other builds).
const consumables = new Set(["athena_chillbronco_vr", "athena_dishfries", "athena_silverblazer_v2_vr", "wid_athena_apple", "wid_athena_applesun",
  "wid_athena_applesun_r", "wid_athena_banana", "wid_athena_battleflopper", "wid_athena_bottomlesschugjug", "wid_athena_cabbage",
  "wid_athena_candycorn", "wid_athena_coconut", "wid_athena_corn", "wid_athena_dangergrape", "wid_athena_dangergrape_vr",
  "wid_athena_flopper_fireflopper", "wid_athena_flopper_hopflopper", "wid_athena_flopper_jellyfish", "wid_athena_flopper_rift",
  "wid_athena_flopper_shield", "wid_athena_flopper_snowman", "wid_athena_flopper_thermal", "wid_athena_flopper_zero",
  "wid_athena_frenchyedoc_jwfriendly", "wid_athena_frenchyedoc_jwunfriendly", "wid_athena_hopdrop", "wid_athena_jellybean",
  "wid_athena_mechanicflopper", "wid_athena_pepper", "wid_athena_peppermint", "wid_athena_shieldmushroom", "wid_athena_slurpmushroom",
  "wid_athena_thermaltaffy", "wid_athena_witchbroom"]);

// Left out: test items; and what no player holds as an item of its own: pickaxes, the weapons of vehicles, of a gadget (Creepin'
// Cardboard, Sneaky Snowman and Bandage Bazooka are AthenaGadgets) and of a mode (the flag, the phone, the bench), and two unfinished
// ones still called by their codenames (15.21's WID_TinStack is in Weapons/Prototype, its description "Proto: ", its icon the placeholder
// and its stats the Proximity Launcher's).
const testId = /test|debug|proto|tbd|placeholder|(^|_)(dev|wip)(_|$)/;
const testName = /\b(test|debug|tbd|placeholder)\b/i;
const notAnItem = new RegExp(["(^|_)harvest_", "^(ferret|meatball|shipcannon)_weapon", "^athena_(coolcarpet|sneakysnowmanv2)$", "^wid_athena_sneakysnowmanv3$",
  "^wid_(lotus_mustache|octopus_weapon|galileo_weapon|petrol_pump)$", "^wid_(flag_melee|creativetool|athena_wumba)$", "^wid_(tinstack|battlelab_elephantgarlic)$"].join("|"));

const rarities = ["Handmade", "Ordinary", "Sturdy", "Quality", "Fine", "Elegant", "Masterwork"];
const idOf = (templateId) => templateId.slice(templateId.indexOf(":") + 1).toLowerCase();
const sameWeapon = ({ name, rarity }) => `${(name ?? "").trim().toLowerCase()}|${rarity}`;
const family = (id) => id.replace(/_(c|uc|r|vr|sr|ur)(?=_|$)/, "");
const byWeapon = (a, b) => family(a.id).localeCompare(family(b.id), "en") || rarities.indexOf(a.item.rarity) - rarities.indexOf(b.item.rarity) || a.id.localeCompare(b.id, "en");
const usable = (id, item) => Boolean(item?.name?.trim()) && !testId.test(id) && !testName.test(item.name);

// What a player carries to use rather than to fire: Creative's Consumables.
export const isCarried = (id, { tags = [] }) => consumables.has(id)
  || (tags.some((tag) => /^(Item\.Consumable|Athena\.ItemAction)(\.|$)/i.test(tag)) && !tags.some((tag) => /^Item\.Weapon\./i.test(tag)));

// Battle Royale's: weapon items with its tags (Save the World's have none of them). One of each name and rarity, also against what
// Creative lists: the others are a boss's, a vault's or a mode's copy.
function battleRoyale(ids, listed) {
  const weapons = ids.filter((templateId) => templateId.startsWith("Weapon:")).map((templateId) => ({ id: idOf(templateId), item: getItem(templateId) }));
  const taken = new Set(weapons.filter(({ id }) => listed.has(id)).map(({ item }) => sameWeapon(item)));
  const found = [];
  for (const { id, item } of weapons.sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id, "en"))) {
    const tags = item.tags ?? [];
    if (listed.has(id) || !tags.some((tag) => /^(Rarity|Item\.(Weapon|Consumable))\./i.test(tag)) || !usable(id, item) || notAnItem.test(id) || taken.has(sameWeapon(item))) continue;
    taken.add(sameWeapon(item));
    found.push({ id, item, type: consumables.has(id) ? "Consumable" : "Weapon", category: isCarried(id, item) ? "Consumables" : "Weapons" });
  }
  return found.sort(byWeapon);
}

// Save the World's: what its schematics craft (Schematic:sid_<x> makes Weapon:wid_<x> or Trap:tid_<x>), which leaves out everything a
// player can't have. One of each weapon and rarity: the highest level's, of ore rather than crystal.
function saveTheWorld(ids, listed) {
  const best = new Map();
  for (const schematic of ids.filter((templateId) => templateId.startsWith("Schematic:sid_"))) {
    const made = schematic.slice("Schematic:sid_".length).toLowerCase();
    const [type, id] = [["Weapon", `wid_${made}`], ["Trap", `tid_${made}`]].find(([kind, name]) => getItem(`${kind}:${name}`)) ?? [];
    if (!type || listed.has(id) || made.includes("athena")) continue;
    const item = getItem(`${type}:${id}`);
    if (!usable(id, item)) continue;
    const [, weapon, material, level] = /^(.*?)(?:_(ore|crystal))?(?:_t(\d+))?$/.exec(id);
    const rank = Number(level ?? 0) * 2 + (material === "crystal" ? 0 : 1);
    const key = `${weapon}|${item.rarity}`;
    if (!best.has(key) || best.get(key).rank < rank) best.set(key, { id, item, type, category: type === "Trap" ? "Devices" : "Weapons", rank });
  }
  return [...best.values()].sort(byWeapon);
}

// The ammunition of Save the World's weapons (AmmoData of the ones above, 15.21's assets; 🟡 the same on the other builds): items of
// their own, not Battle Royale's of the same name, which are the ones Creative lists. like: the build's own row whose category and count
// it takes, which for the energy cells, in no row, is the bullets'. The type is Ammo for all of them (no ItemType of their own).
// Battle Royale's added weapons take what Creative lists, or a charge that comes with the weapon and no player picks up (hooks, paint,
// plungers, petrol, CO2, the crossbows' endless bolts); none takes AthenaAmmoDataEnergyCell.
const saveTheWorldAmmo = [
  { name: "AmmoDataBulletsLight", like: "AthenaAmmoDataBulletsLight" },
  { name: "AmmoDataBulletsMedium", like: "AthenaAmmoDataBulletsMedium" },
  { name: "AmmoDataBulletsHeavy", like: "AthenaAmmoDataBulletsHeavy" },
  { name: "AmmoDataShells", like: "AthenaAmmoDataShells" },
  { name: "AmmoDataExplosive", like: "AmmoDataRockets" },
  { name: "AmmoDataEnergyCell", like: "AthenaAmmoDataBulletsMedium" },
];

// The build's own row, lower case, that ammunition is listed like: any other's is the bullets'.
export const ammoRow = (id) => (saveTheWorldAmmo.find(({ name }) => name.toLowerCase() === id)?.like ?? "AthenaAmmoDataBulletsMedium").toLowerCase();

// For the build of the request: [{ type, name, like }].
export const unlistedAmmo = () => saveTheWorldAmmo.filter(({ name }) => getItem(`Ammo:${name}`)).map((ammo) => ({ type: "Ammo", ...ammo }));

// The items of the build's game feature plugins (creativeassets.json Plugins, by plugin and primary asset type; none are in items.json),
// [{ plugin, type, category, name, count }]: 14.00 to 14.60's HighTower (the Marvel powers), 15.00's CosmosGameplay (the
// Mandalorian's), 15.21's NightmareGameplay (the Predator's), 16.00's PrimalGameplay (Primal and Makeshift weapons, the bows).
// A plugin's GameFeatureData scans folders of its own. Client and server register every built-in plugin as they start, whatever the
// playlist (15.21 0x2849DB0), and that adds those folders to the asset manager (0x28591C0, 0x26336D0). Epic's table counts on it:
// 15.10's Player Reference device is only in the plugin CRD_PlayerRef. A headless 15.21 server had none of them in the second the
// hotfix came, and found and loaded every one a minute later. 🟡 The types up to 14.60 are read from the items' ItemType.
// Not in it: Mantis (the Kingsman, vaulted: update1260.js), EventMode, vehicles' weapons, placeholders. 16.00's Yogurt has the Zero
// Crisis Finale's WID_Yogurt_PortalDevice, which only acts on that event's portals (BP_PortalCloser): for a host's own list, not the switch.
const arrows = 12; // AthenaAmmoDataArrows' DropCount.
export const pluginItems = perBuild((read) => Object.entries(read("creativeassets", {}).Plugins ?? {}).flatMap(([plugin, types]) => Object.entries(types)
  .flatMap(([type, names]) => names.map((name) => ({ plugin, type, category: type === "Weapon" || type === "MultiItem" ? "Weapons" : "Consumables", name, count: type === "Ammo" ? arrows : 1 })))));

// Those a Battle Royale player finds. HighTower's others are Marvel Knockout's copies of the powers, for its own loadouts.
const found = {
  HighTower: /^WID_(HighTower_.*_CoreBR|Assault_Stark_Athena_.*)$/i,
  CosmosGameplay: /^WID_/i,
  NightmareGameplay: /^WID_Nightmare_Cloak$/i,
  PrimalGameplay: /^(WID_|AthenaAmmoData)/i
};
const unlistedPluginItems = (listed) => pluginItems().filter(({ plugin, name }) => found[plugin]?.test(name) && !listed.has(name.toLowerCase()))
  .map(({ type, category, name, count }) => ({ type, category, name, count }));

// For the build of the request (inBuild): [{ type, category, name, count }], in the order they are listed. listed: the lowercase names that have a row.
export function unlistedWeapons(listed) {
  const ids = itemIds();
  const own = (items) => items.map(({ id, type, category }) => ({ type, category, name: id }));
  return [...own(battleRoyale(ids, listed)), ...unlistedPluginItems(listed), ...own(saveTheWorld(ids, listed))];
}
