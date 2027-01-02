import { inBuild } from "../builds/context.js";
import { versionOf } from "../builds/detect.js";
import { getItem } from "../gamedata/items.js";
import { buildGameData, dataBuilds, perBuild } from "../gamedata/read.js";
import { betaItems } from "./creativebeta.js";
import { ammoRow, isCarried, pluginItems } from "./creativeweapons.js";

// The host's own items in the Creative inventory (Core-Backend #612, the admin panel's list creativeItems, empty by default).
// creativeinventory.js makes the rows; only names of the build's own data get one, spelled as the data does.
//
// A row works when the asset manager knows its primary asset id: the asset's own type, in a folder DefaultGame.ini scans for that
// type. That rule names every row of 15.21's table a headless server couldn't find, and no other. items.json has the scanned weapons,
// traps, ammunition and world items; creativeassets.json (tools/extractor) what it lacks: the gadgets (AGID_), the Consumable ones,
// the item that places each playset (PID_), the weapons and traps of the three classes items.json leaves out (Core-Backend #621: the
// pickaxes held in both hands (dual wield) from 10.30 on, the Spiky Stadium grenade from 9.30 on, the context traps), and Unknown, what the files have but the
// game can't find: items of items.json whose type isn't known, and items outside the scanned folders. 🟡 11.11 to 12.61 have only
// the Consumable ones and Unknown (no file list of theirs was read), and theirs are typed as 15.21's to 16.00's assets are, as every row of the thirty tables is.
// Creative's own game feature plugins (CRD_, CRG_, CRP_: single devices, galleries and prefabs, 15.10 on) have their playsets in
// Playsets too: each plugin's GameFeatureData scans their items' folder (🟡 up to 15.50 by 16.00's pairs, whose files those builds have).
// 16.30 (CL-16163563) has no such items left: its rows name the playsets themselves (Playset:PID_), PlaysetItems here.
// The other game feature plugins' own are creativeweapons.js pluginItems. Single props (PPID_, FortPlaysetPropItemDefinition) are left out:
// they are no FortWorldItemDefinition, and the gameserver's ServerGiveCreativeItem gives nothing else.
// Every FortWorldItemDefinition's type a player can carry, so that a name of the files is taken or its refusal explained (#621; Save the
// World's hero gadgets, what a gadget places, keycards, crafting materials). Of 16.00 to 16.30 (with LeftOut) the whole cooked asset registry was read;
// earlier builds' lists may miss a name. MultiItem is 16.30's Unstable Bow. 🟡 No Gadget, Deco or Ingredient was tried in a game.
// The asset manager takes only assets of the scanned type itself (UAssetManager::ScanPathsForPrimaryAssets, 🟡 by the engine's source), so the plugin Bodyguard's
// two pistols are in Unknown: its GameFeatureData names their folder for WeaponRanged, and they are of the type Weapon (🟡 15.50's by
// the reporter's files and 16.10's GameFeatureData). LeftOut: vehicles, and the items of the plugins the extractor leaves out.
const itemKinds = ["Weapon", "Trap", "Ammo", "WorldItem", "Deco", "Gadget", "Ingredient"];
const pluginKinds = [...itemKinds, "MultiItem"];
const assets = perBuild((read) => {
  const data = read("creativeassets", {});
  const named = (names = []) => new Map(names.map((name) => [name.toLowerCase(), name]));
  const plugins = pluginItems();
  const ofPlugins = (wanted) => plugins.filter(({ type }) => type === wanted).map(({ name }) => name);
  return data.Consumable && {
    AthenaGadget: named([...(data.AthenaGadget ?? []), ...ofPlugins("AthenaGadget")]),
    Consumable: named([...data.Consumable, ...ofPlugins("Consumable"), ...Object.values(data.Playsets ?? {})]),
    plugins: new Map(plugins.filter(({ type }) => pluginKinds.includes(type)).map((item) => [item.name.toLowerCase(), item])),
    scanned: new Map(itemKinds.flatMap((type) => (data[type] ?? []).map((name) => [name.toLowerCase(), { type, name }]))),
    placed: new Map(Object.entries(data.Playsets ?? {}).map(([playset, name]) => [name.toLowerCase(), playset])),
    playsets: new Map(Object.entries(data.Playsets ?? {}).map(([playset, name]) => [playset.toLowerCase(), name])),
    playsetItems: named(data.PlaysetItems),
    unknown: new Set(data.Unknown ?? []),
    leftOut: data.LeftOut && new Set(data.LeftOut)
  };
});

export const maxOwnItems = 200;

// "WID_X", "Weapon:WID_X", "/Game/Folder/WID_X.WID_X" or "FortWeaponRangedItemDefinition'/Game/Folder/WID_X.WID_X'" as WID_X; undefined
// for anything else. The + is in a few of the game's own names.
export function ownItemName(text) {
  if (typeof text !== "string" || text.length > 400) return undefined;
  const [, name] = /^(?:\w{1,80}:|(?:\w{1,80}')?\/[\w/+-]{1,250}\/)?(\w[\w+]{2,79})(?:\.[\w+]{1,80})?'?$/.exec(text.trim()) ?? [];
  return name;
}

// A list as it is saved: each name once, whatever its capitals. undefined for a list with anything that isn't a name, or too long a one.
export function ownItemsValue(list) {
  if (!Array.isArray(list) || list.length > maxOwnItems) return undefined;
  const names = list.map(ownItemName);
  return names.includes(undefined) ? undefined : [...new Map(names.map((name) => [name.toLowerCase(), name]).reverse()).values()].reverse();
}

const placedCategory = (name) => (/_Devices?_/i.test(name) ? "Devices" : /Gallery|_Props_|ShootingTargets|_G$/i.test(name) ? "Gallery" : "Prefabs");

// For the build of the request (inBuild): { type, category, name, count } of an item the game can find, or undefined. rows: the build's own.
export function ownItem(text, rows) {
  const known = assets();
  const id = text.toLowerCase();
  if (!known || known.unknown.has(id)) return undefined;
  if (known.playsetItems.has(id)) return { type: "Playset", category: placedCategory(id), name: known.playsetItems.get(id), count: 1 };
  const placed = known.playsets.get(id) ?? known.Consumable.get(id);
  // GrenadeDevice_Inst_DamageVolume and 16.00's PGID_ items have no PlaysetGrenade in their names, but a playset.
  const playset = known.placed.get(placed?.toLowerCase());
  if (placed && (playset || /_PlaysetGrenade_Instance_/i.test(placed))) return { type: "Consumable", category: placedCategory(/^CP_|_PlaysetGrenade_Instance_/i.test(placed) ? placed : playset), name: placed, count: 1 };
  if (placed) return { type: "Consumable", category: "Consumables", name: placed, count: 1 };
  if (known.AthenaGadget.has(id)) return { type: "AthenaGadget", category: "Consumables", name: known.AthenaGadget.get(id), count: 1 };
  if (known.plugins.has(id)) return known.plugins.get(id);
  if (known.scanned.has(id)) {
    const { type, name } = known.scanned.get(id);
    return type === "Trap" ? { type, category: "Devices", name, count: 5 }
      : { type, category: type === "Weapon" && !/_Grenade$/i.test(name) ? "Weapons" : "Consumables", name, count: 1 };
  }
  const type = itemKinds.find((kind) => getItem(`${kind}:${id}`));
  if (!type) return undefined;
  const item = getItem(`${type}:${id}`);
  if (type === "Weapon") return { type, category: isCarried(id, item) ? "Consumables" : "Weapons", name: id, count: 1 };
  if (type === "Trap") return { type, category: "Devices", name: id, count: 5 };
  if (type === "Deco" || type === "Gadget") return { type, category: "Consumables", name: id, count: 1 };
  // As many as the build's rows of ammunition and of materials give, and no more than a stack.
  const alike = Object.values(rows).find(({ ItemPrimaryAssetId: { PrimaryAssetType, PrimaryAssetName } }) => (type === "Ammo"
    ? PrimaryAssetName.toLowerCase() === ammoRow(id) : ["FortResourceItemDefinition", "FortIngredientItemDefinition"].includes(item.class) && PrimaryAssetType.Name === "WorldItem"));
  return { type, category: "Consumables", name: id, count: Math.max(1, Math.min(alike?.Count ?? 1, item.maxStackSize ?? 1)) };
}

// The panel's: which versions have each name. Every build's data is read once for it, a build at a time so that requests are answered
// in between, and only the names are kept.
let versions = null;
async function readVersions() {
  const byName = new Map();
  const listed = new Map();
  const unscanned = new Map();
  const leftOut = new Set();
  const whole = new Set();
  const builds = [];
  const add = (to, name, at) => {
    const id = name.toLowerCase();
    if (!to.has(id)) to.set(id, new Set());
    to.get(id).add(at);
  };
  for (const build of dataBuilds) {
    if (!inBuild(build, assets)) continue;
    await new Promise((done) => setImmediate(done));
    // 11.20 to 11.31 have no table, so no rows, and a range doesn't go over them.
    const at = builds.push(versionOf(build) ?? build) - 1;
    const rows = buildGameData(build, "athena", {}).creativeInventory?.rows;
    if (!rows) continue;
    await new Promise((done) => setImmediate(done));
    const known = inBuild(build, assets);
    for (const id of Object.keys(buildGameData(build, "items", {}))) {
      const [kind, name] = id.split(":");
      if (itemKinds.includes(kind) && !known.unknown.has(name.toLowerCase())) add(byName, name, at);
    }
    for (const id of known.unknown) add(unscanned, id, at);
    if (known.leftOut) whole.add(at);
    for (const id of known.leftOut ?? []) leftOut.add(id);
    for (const names of [known.AthenaGadget, known.Consumable, known.playsets, known.playsetItems, known.plugins, known.scanned]) for (const id of names.keys()) add(byName, id, at);
    const shown = new Set(Object.values(rows).filter(({ bIncluded }) => bIncluded).map(({ ItemPrimaryAssetId }) => ItemPrimaryAssetId.PrimaryAssetName.toLowerCase()));
    // An included row the menu hides all the same is the host's to add (creativebeta.js).
    for (const id of betaItems(build)) if (shown.delete(id)) add(byName, id, at);
    for (const id of shown) add(listed, id, at);
    for (const [playset, name] of known.playsets) if (shown.has(name.toLowerCase())) add(listed, playset, at);
  }
  return { byName, listed, unscanned, leftOut, whole, builds };
}

// "11.11, 13.00 – 16.00": neighbours in the list of supported versions as one range.
function ranges(at, builds) {
  const groups = [];
  for (const index of [...at].sort((a, b) => a - b)) {
    if (groups.at(-1)?.at(-1) === index - 1) groups.at(-1).push(index);
    else groups.push([index]);
  }
  return groups.map((group) => (group.length === 1 ? builds[group[0]] : `${builds[group[0]]} – ${builds[group.at(-1)]}`)).join(", ");
}

// Why no version can add a name: a single prop, something of the locker, a vehicle or an item of a plugin that is left out, an item the
// files have but the game can't find by its id, or a name in none of the lists.
function reasonOf(id, unscanned, leftOut) {
  if (id.startsWith("ppid_")) return "prop";
  if (/^(cid|bid|eid|lsid|glider|pickaxe|trails|musicpack|spid|wrap)_/.test(id)) return "cosmetic";
  if (leftOut.has(id)) return "leftOut";
  return unscanned.has(id) ? "unscanned" : "unknown";
}

// [{ name, versions, listed, reason, files, whole }]: the versions it is added on, and those whose Creative lists it anyway, "" for none;
// reason only for a name that has neither, with the versions whose files have it (unscanned) or whose lists are whole (unknown).
export async function ownItemVersions(names) {
  versions ??= readVersions().catch((error) => {
    versions = null;
    throw error;
  });
  const { byName, listed, unscanned, leftOut, whole, builds } = await versions;
  return names.map((name) => {
    const id = name.toLowerCase();
    const already = listed.get(id) ?? new Set();
    const added = [...(byName.get(id) ?? [])].filter((at) => !already.has(at));
    const where = { name, versions: ranges(added, builds), listed: ranges(already, builds) };
    if (added.length || already.size) return where;
    const reason = reasonOf(id, unscanned, leftOut);
    return { ...where, reason, ...(reason === "unscanned" ? { files: ranges(unscanned.get(id), builds) } : reason === "unknown" ? { whole: ranges(whole, builds) } : {}) };
  });
}
