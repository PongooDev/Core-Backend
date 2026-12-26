import { inBuild } from "../builds/context.js";
import { certBuild, versionOf } from "../builds/detect.js";
import { athenaCosmetics } from "../gamedata/athena.js";
import { kept } from "../gamedata/kept.js";
import { buildGameData, dataBuilds, overlay } from "../gamedata/read.js";
import { cosmeticRarity, cosmeticType, cosmeticTypeOrder } from "../store/itemshop.js";

// How the panel names, groups and colours items. Names are the game's DisplayName where it has one; rarity comes from
// the name (_c … _sr) first because this build's Rarity properties are placeholders for many items.
const rarityCodes = ["c", "uc", "r", "vr", "sr"];
const rarityOfProperty = { Handmade: "c", Ordinary: "uc", Sturdy: "r", Quality: "vr", Fine: "sr", Elegant: "sr", Masterwork: "sr", Epic: "sr", Badass: "sr", Legendary: "sr" };

export const categories = [
  ["heroes", "Heroes"], ["schematics", "Schematics"], ["survivors", "Survivors"], ["leads", "Lead survivors"],
  ["defenders", "Defenders"], ["llamas", "Llamas"], ["vouchers", "Vouchers"], ["resources", "Resources"],
  ["consumables", "Consumables"], ["transform", "Transform keys"], ["expeditions", "Expeditions"],
  ["stormshields", "Storm shields"], ["skilltree", "Skill tree"], ["banners", "Banners"], ["quests", "Quests"],
  ["world", "Backpack and storage"], ["other", "Other"]
];

function category(type, name) {
  switch (type) {
    case "hero": return "heroes";
    case "schematic": return "schematics";
    case "worker": return name.startsWith("manager") ? "leads" : "survivors";
    case "defender": return "defenders";
    case "cardpack": return "llamas";
    case "accountresource": return name.startsWith("voucher_") ? "vouchers" : "resources";
    case "currency": case "token": case "quota": return "resources";
    case "consumableaccountitem": case "buff": case "buffcredit": return "consumables";
    case "conversioncontrol": return "transform";
    case "expedition": return "expeditions";
    case "outpost": case "deployablebasecloudsave": return "stormshields";
    case "homebasenode": return "skilltree";
    case "homebasebannericon": case "homebasebannercolor": return "banners";
    case "quest": return "quests";
    case "worlditem": case "weapon": case "ingredient": case "trap": case "ammo": case "gadget": case "badge": case "food":
    case "buildingpiece": case "editool": case "backpackpickup": case "deco": case "missionitem": case "worldresource":
      return "world";
    default: return "other";
  }
}

const skipWords = new Set(["sid", "hid", "did", "wid", "cid", "aid", "ore", "crystal", "t00", "cardpack", "zcp"]);
const prettify = (name) => name.split("_")
  .filter((word) => word && !skipWords.has(word) && !rarityCodes.includes(word) && !/^t\d\d$/.test(word))
  .map((word) => word[0].toUpperCase() + word.slice(1)).join(" ") || name;

// What the panel asks of every build's game data, gathered once (Core-Backend #580): infos (an item's rarity, maxLevel,
// maxStackSize, profile and neverPersisted, lower-cased id -> from Cert's data, else the newest build's that has it), names
// (its DisplayName, else its card pack's, in the same order) and templates (templateIndex). The items themselves aren't
// kept: every build's were about 1 GB, and reading them all for one nameless item, on the first account view after a
// start, held the backend's one thread for half a minute.
let index;
const byNumber = (a, b) => Number(a) - Number(b);
// Display names as the game shows them: some DisplayNames end in spaces ("Grave Digger  ").
const named = (name) => (typeof name === "string" && name.trim()) || undefined;

// Yields after each file read, so prepareTemplateIndex can let requests in between. A later start takes it from the data folder
// (gamedata/kept.js), an item's builds there as the first and last place of each run of them in all the builds, oldest first.
const indexFiles = ["items", "cardpacks", "quests", "homebasenodes", "banners"];
export function indexOfKept({ infos, names, templates }) {
  const all = [...dataBuilds].sort(byNumber);
  if (![infos, names, templates].every((list) => Array.isArray(list) && list.length)) throw new Error("The kept item names aren't whole");
  return { infos: new Map(infos), names: new Map(names), templates: new Map(templates.map(([key, templateId, build, runs]) =>
    [key, { templateId, builds: runs.flatMap(([first, last]) => all.slice(first, last + 1)), build }])) };
}
function* gatherIndex() {
  const all = [...dataBuilds].sort(byNumber);
  const { value, keep } = kept("admin-index", indexFiles, indexOfKept);
  if (value) {
    index = value;
    return;
  }
  const infos = new Map();
  const names = new Map();
  const templates = new Map();
  const cert = new Map();
  // A build's entries of a file (of its fields, when named): Cert's with the build's merge patch (gamedata/patch.js), an
  // entry's own fields only one level deep, which is all that is read here.
  const read = (build, name, ...fields) => {
    if (!cert.has(name)) cert.set(name, buildGameData(certBuild, name, {}));
    const patch = overlay(build, name);
    const merged = (base, change) => {
      if (change === undefined) return base ?? {};
      if (change === null) return {};
      const entries = { ...base };
      for (const [key, value] of Object.entries(change)) {
        if (value === null) delete entries[key];
        else entries[key] = entries[key] && typeof value === "object" ? { ...entries[key], ...value } : value;
      }
      return entries;
    };
    if (!fields.length) return merged(cert.get(name), patch);
    return fields.map((field) => merged(cert.get(name)[field], patch === null ? null : patch?.[field]));
  };
  // Oldest first, so the newest build's stays; Cert's is put over them at the end.
  let certInfos;
  let certNames;
  for (const build of all) {
    const found = new Map();
    const foundNames = new Map();
    const add = (templateId) => found.set(templateId.toLowerCase(), templateId);
    const items = Object.entries(read(build, "items"));
    yield;
    for (const [templateId, displayName] of Object.entries(read(build, "cardpacks")).map(([id, pack]) => [id, named(pack.displayName)])) {
      if (displayName) foundNames.set(templateId.toLowerCase(), displayName);
    }
    const buildInfos = build === certBuild ? (certInfos = new Map()) : infos;
    for (const [templateId, { name, rarity, maxLevel, maxStackSize, profile, neverPersisted }] of items) {
      add(templateId);
      buildInfos.set(templateId.toLowerCase(), { rarity, maxLevel, maxStackSize, profile, neverPersisted });
      if (named(name)) foundNames.set(templateId.toLowerCase(), named(name));
    }
    if (build === certBuild) certNames = foundNames;
    else for (const [id, name] of foundNames) names.set(id, name);
    yield;
    const quests = read(build, "quests");
    for (const id of Object.keys(quests)) if (quests[id.toLowerCase()]) add(`Quest:${id}`);
    const [nodes] = read(build, "homebasenodes", "nodes");
    for (const id of Object.keys(nodes)) add(`HomebaseNode:${id.toLowerCase()}`);
    const [icons, colors] = read(build, "banners", "icons", "colors");
    for (const row of Object.keys(icons)) add(`HomebaseBannerIcon:${row}`);
    for (const row of Object.keys(colors)) add(`HomebaseBannerColor:${row}`);
    for (const [key, templateId] of found) {
      if (!templates.has(key)) templates.set(key, { templateId, builds: [] });
      templates.get(key).builds.push(build);
    }
    yield;
  }
  for (const [id, info] of certInfos) infos.set(id, info);
  for (const [id, name] of certNames) names.set(id, name);
  for (const entry of templates.values()) entry.build = entry.builds.includes(certBuild) ? certBuild : entry.builds.at(-1);
  index = { infos, names, templates };
  const place = new Map(all.map((build, at) => [build, at]));
  const runsOf = (builds) => builds.map((build) => place.get(build)).reduce((runs, at) => {
    if (runs.at(-1)?.[1] === at - 1) runs.at(-1)[1] = at;
    else runs.push([at, at]);
    return runs;
  }, []);
  keep({ infos: [...infos], names: [...names], templates: [...templates].map(([key, { templateId, build, builds }]) => [key, templateId, build, runsOf(builds)]) });
}

// One file more. A file that can't be read throws here, to whoever asked; a generator that threw is finished, so the next
// call starts afresh.
let gathering;
function gatherOn() {
  gathering ??= gatherIndex();
  try {
    if (gathering.next().done && !index) throw new Error("The builds' item names were not all read");
  } catch (error) {
    gathering = undefined;
    throw error;
  }
  if (index) gathering = undefined;
}

// The index; what prepareTemplateIndex hasn't read yet is read now.
function everyBuild() {
  while (!index) gatherOn();
  return index;
}

export const templateIndexReady = () => index !== undefined;
let preparing;
// Gathers the index a file per event loop turn: once the backend listens (main.js), and before an admin request that
// comes earlier is answered (admin/routes.js).
export function prepareTemplateIndex() {
  preparing ??= (async () => {
    while (!index) {
      gatherOn();
      await new Promise((resolve) => setImmediate(resolve));
    }
  })().finally(() => (preparing = undefined));
  return preparing;
}

// The panel's requests name no build, so they read Cert's data (builds/context.js), which hasn't the items later builds
// added: 1.8's Skull Trooper Jonesy (Hero:hid_commando_gunheadshothw_vr_t01) showed as "Commando Gunheadshothw" (issue
// #76). An item is described from Cert's data when it has it, else from the newest build's that does, so items Cert
// knows keep their names and later ones get theirs.
const itemOf = (templateId) => everyBuild().infos.get(templateId.toLowerCase());
const gameName = (templateId) => everyBuild().names.get(templateId.toLowerCase());
let cosmeticNames;
function cosmeticName(templateId) {
  if (!cosmeticNames) {
    cosmeticNames = new Map();
    for (const build of [...dataBuilds.filter((build) => build !== certBuild).sort(byNumber), certBuild]) {
      for (const [id, cosmetic] of Object.entries(inBuild(build, athenaCosmetics))) {
        if (named(cosmetic.name)) cosmeticNames.set(id.toLowerCase(), named(cosmetic.name));
      }
    }
  }
  return cosmeticNames.get(templateId.toLowerCase());
}

// A schematic has no DisplayName of its own (1.8's only ones, the Jack-O-Launcher's, are its weapon's): the game shows
// the name of what it crafts, its Result. In 1.8's paks all but 2 of the 2,135 schematics craft the item named like
// them (SID_X → WID_X or TID_X, Ammo_X → AmmoDataX, SID_AmmoDataRockets, Gadget_X); SID_OB_Assault_Auto_T03 (a common
// assault rifle) and SID_Floor_Track (a gadget) keep a name made from theirs.
function craftedName(name) {
  const rest = name.replace(/^(sid|wid|tid)_/, "");
  return [`Weapon:wid_${rest}`, `Trap:tid_${rest}`, `Ammo:ammodata${rest.replace(/^ammo_/, "")}`, `Ammo:${rest}`, `Gadget:${rest}`]
    .map(gameName).find(Boolean);
}

// One description per template: an account view describes every item, and a big profile holds thousands of copies.
const described = new Map();
export function describeItem(templateId) {
  const key = String(templateId);
  if (!described.has(key)) described.set(key, describe(key));
  return described.get(key);
}

// Items the game keeps one per unit (MaxStackSize 1 account items: heroes, schematics, survivors, defenders, llamas,
// expeditions...): a grant of n makes n profile items. Skill tree nodes, banners and quests are owned once whatever
// the quantity, so they aren't.
export function isSingleItem(templateId) {
  const type = String(templateId).split(":")[0].toLowerCase();
  if (type === "quest" || type === "homebasenode" || type === "homebasebannericon" || type === "homebasebannercolor") return false;
  const info = itemOf(templateId);
  return info?.profile === "profile" && info.maxStackSize === 1;
}

function describe(templateId) {
  const [rawType, rawName = ""] = String(templateId).split(":");
  const type = rawType.toLowerCase();
  const name = rawName.toLowerCase();
  const info = itemOf(templateId);
  const tokens = name.split("_");
  const rarity = [...tokens].reverse().find((token) => rarityCodes.includes(token)) ?? rarityOfProperty[info?.rarity] ?? "c";
  const tier = Number(tokens.find((token) => /^t\d\d$/.test(token))?.slice(1) ?? 0);
  const displayName = gameName(templateId) ?? (type === "schematic" ? craftedName(name) : undefined)
    ?? (type.startsWith("athena") ? cosmeticName(templateId) : undefined)
    ?? (type === "quest" ? `Quest: ${prettify(name)}`
      : type === "homebasebannericon" ? `Banner icon ${rawName}`
      : type === "homebasebannercolor" ? `Banner colour ${rawName}`
      : type === "homebasenode" ? `Skill tree node ${rawName}`
      : prettify(name));
  return { templateId, name: displayName, category: category(type, name), rarity, tier, maxLevel: info?.maxLevel ?? null, single: isSingleItem(templateId) };
}

// Every template some data build's game data has that the panel can give: items, quests, skill tree nodes, banners,
// lower-cased id -> {templateId, build, builds}. Accounts are shared by every build, so the panel gives what any build
// knows (Core-Backend #109: 1.8's Fortnitemares heroes, Hazard the 13th and Marine Corps Ramirez, weren't in Give, which
// read Cert's data only). builds are the data builds that have it, oldest first; build is the one whose data a grant of
// it uses: Cert's when Cert has it, as before, else the newest build's that has it (the order describeItem reads them
// in). Made on first use.
const templateIndex = () => everyBuild().templates;

// {templateId (as its build's data spells it), build, builds} for a template some build's data has, else undefined.
export const knownTemplate = (templateId) => templateIndex().get(String(templateId).toLowerCase());

// The builds that have a template, as the panel's chip says it: null when every build does, "1.8+" for 1.8 onwards,
// "1.1–1.7.2" for a range that stops before the newest, else the versions one by one.
function buildsLabel(builds) {
  const all = [...dataBuilds].sort(byNumber);
  if (builds.length === all.length) return null;
  const first = all.indexOf(builds[0]);
  const contiguous = builds.every((build, index) => all[first + index] === build);
  const name = (build) => versionOf(build) ?? build;
  if (!contiguous) return builds.map(name).join(", ");
  if (builds.at(-1) === all.at(-1)) return `${name(builds[0])}+`;
  return builds.length === 1 ? name(builds[0]) : `${name(builds[0])}–${name(builds.at(-1))}`;
}

// What the panel's Give section shows for a template: its description and the builds that have it.
export const catalogEntry = (templateId) => {
  const known = knownTemplate(templateId);
  return { ...describeItem(known?.templateId ?? templateId), builds: known ? buildsLabel(known.builds) : null };
};

let worldTypes;
// Whether a template type is the world inventory's (theater0): some build's data keeps items of it there, or the panel
// files it with them.
export function isWorldType(type) {
  worldTypes ??= new Set([...templateIndex().values()]
    .filter(({ templateId }) => itemOf(templateId)?.profile === "theater")
    .map(({ templateId }) => templateId.split(":")[0].toLowerCase()));
  const lower = String(type).toLowerCase();
  return worldTypes.has(lower) || category(lower, "") === "world";
}

let catalog;
// Everything the panel can give: every build's items (not the never-persisted ones, in the build a grant would use),
// quests, skill tree nodes and banners.
function allTemplates() {
  catalog ??= [...templateIndex().values()]
    .filter(({ templateId }) => !itemOf(templateId)?.neverPersisted)
    .map(({ templateId }) => catalogEntry(templateId));
  return catalog;
}

export function searchCatalog(query = "", categoryKey = "", limit = 60) {
  const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  return allTemplates()
    .filter((entry) => !categoryKey || entry.category === categoryKey)
    .filter((entry) => words.every((word) => entry.templateId.toLowerCase().includes(word) || entry.name.toLowerCase().includes(word)))
    .slice(0, limit);
}

// Battle Royale's cosmetics as the panel's cosmetic picker shows them (Core-Backend #108): the name, type and rarity in
// the data of the build being served (run it inBuild), sorted in the locker's order of types, then by name.
export function describeCosmetics(templateIds) {
  const cosmetics = athenaCosmetics();
  return templateIds.map((templateId) => {
    const cosmetic = cosmetics[templateId];
    const { code, label } = cosmeticRarity(cosmetic?.rarity);
    return { templateId, name: named(cosmetic?.name) ?? prettify(templateId.split(":")[1]?.toLowerCase() ?? templateId),
      type: cosmeticType(cosmetic?.class, templateId), rarity: label, rarityCode: code };
  }).sort((a, b) => typeRank(a.type) - typeRank(b.type) || a.name.localeCompare(b.name) || a.templateId.localeCompare(b.templateId));
}
const typeRank = (type) => (cosmeticTypeOrder.includes(type) ? cosmeticTypeOrder.indexOf(type) : cosmeticTypeOrder.length);

// The balances the panel edits directly. V-Bucks are spread over four currencies; setting them leaves one Giveaway
// stack, which the store spends like the others.
export const currencies = [
  { key: "vbucks", label: "V-Bucks", templates: ["Currency:mtxcomplimentary", "Currency:mtxgiveaway", "Currency:mtxpurchasebonus", "Currency:mtxpurchased"], setAs: "Currency:mtxgiveaway" },
  { key: "skillPoints", label: "Skill points", templates: ["Token:homebasepoints"] },
  { key: "researchPoints", label: "Research points", templates: ["Token:collectionresource_nodegatetoken01"] },
  { key: "heroXp", label: "Hero XP", templates: ["AccountResource:heroxp"] },
  { key: "survivorXp", label: "Survivor XP", templates: ["AccountResource:personnelxp"] },
  { key: "schematicXp", label: "Schematic XP", templates: ["AccountResource:schematicxp"] },
  { key: "boostXp", label: "Boost XP", templates: ["Token:xpboost"] },
  { key: "miniLlamaVouchers", label: "Mini Reward Llama vouchers", templates: ["AccountResource:voucher_basicpack"] },
  { key: "upgradeLlamaVouchers", label: "Upgrade Llama vouchers", templates: ["AccountResource:voucher_cardpack_bronze"] },
  { key: "peopleReagents", label: "Training manuals", templates: ["AccountResource:reagent_people"] }
];

export const stormShields = ["Outpost:outpostcore_pve_01", "Outpost:outpostcore_pve_02", "Outpost:outpostcore_pve_03", "Outpost:outpostcore_pve_04"];
