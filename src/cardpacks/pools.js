import { isReleased } from "../gamedata/heroreleases.js";
import { perBuild } from "../gamedata/read.js";

// Loot pools for card packs, built from the requesting build's item data. Rarity and tier come from the names
// (_c/_uc/_r/_vr/_sr, _t01-_t06): this build's Rarity properties are placeholders (most schematics say Sturdy whatever
// their name says).
export const rarities = ["c", "uc", "r", "vr", "sr"];

function describe(templateId) {
  const [type, name] = templateId.split(":");
  const tokens = name.split("_");
  const rarity = [...tokens].reverse().find((token) => rarities.includes(token));
  const tier = Number(tokens.find((token) => /^t\d\d$/.test(token))?.slice(1) ?? 0);
  return { templateId, type: type.toLowerCase(), tokens, rarity, tier };
}

// The Vindertech weapons' token (SID_Assault_Auto_VT_SR_Ore_T01: the weapon's words, VT, rarity, material, tier).
const vindertech = "vt";

const tagged = (tags, prefix) => tags.find((tag) => tag.toLowerCase().startsWith(prefix))?.toLowerCase().slice(prefix.length).split(".")[0];

const data = perBuild((read) => {
  const items = read("items", {});
  const characters = new Map(Object.entries(read("characters", {})).map(([id, character]) => [id.toLowerCase(), character]));
  // Kinds a pack can ask for, each with the sub-kinds pack names use (hero_commando, manager_doctor, ranged_pistol...).
  const entries = [];
  for (const templateId of Object.keys(items)) {
    const item = describe(templateId);
    // Founders, test and tutorial items only come from their own packs, the Halloween event's (the "Husk"
    // survivors, WorkerHalloween) from its event, and the Mutant Storms' Vindertech weapons (SID_*_VT_*, "limited time
    // Vindertech weapon") from the Vindertech packs; tier 0 items are tutorial versions.
    if (item.tokens.some((token) => ["founders", "test", "tutorial", vindertech].includes(token) || token.includes("halloween")) || item.tier === 0 || !item.rarity) continue;
    const tags = characters.get(templateId.toLowerCase())?.tags ?? items[templateId].tags ?? [];

    if (item.type === "hero") entries.push({ ...item, kind: "hero", sub: tagged(tags, "homebase.class.is") });
    else if (item.type === "worker" && tagged(tags, "homebase.manager.is")) entries.push({ ...item, kind: "manager", sub: tagged(tags, "homebase.manager.is") });
    else if (item.type === "worker") entries.push({ ...item, kind: "worker" });
    else if (item.type === "defender") entries.push({ ...item, kind: "defender", sub: tagged(tags, "npc.charactertype.survivor.defender.") });
    else if (item.type === "schematic") {
      const ranged = tagged(tags, "weapon.ranged.");
      const melee = tagged(tags, "weapon.melee.");
      if (ranged) entries.push({ ...item, kind: "ranged", sub: ranged });
      else if (melee) entries.push({ ...item, kind: "melee", sub: item.tokens[2] });
      else if (tagged(tags, "trap.")) entries.push({ ...item, kind: "trap", sub: tagged(tags, "trap.") });
    }
  }
  const ids = Object.keys(items);
  return { ids, lowerIds: new Set(ids.map((id) => id.toLowerCase())), entries, kinds: new Set([...entries.map((entry) => entry.kind), ...Object.keys(kindAliases)]) };
});

// Pack names say "survivor" for workers, "weapon" for ranged (its description: "One random ranged weapon schematic"),
// "assault" for assault rifle defenders, and "commando" for soldiers.
const kindAliases = { survivor: ["worker"], weapon: ["ranged"], schematic: ["ranged", "melee", "trap"], all: ["hero", "worker", "manager", "defender", "ranged", "melee", "trap"] };
const subAliases = { defender: { assault: "assaultrifle" }, ranged: { launcher: "heavy", explosive: "heavy" } };

// The rarities to try for a wanted one: itself, then rarer, then more common.
const rarityOrder = (rarity) => [rarity, ...rarities.slice(rarities.indexOf(rarity) + 1), ...rarities.slice(0, rarities.indexOf(rarity)).reverse()];

// Every item of the wanted kind and sub-kind at a rarity (or the nearest rarity there is), at the lowest tier there is
// (a fresh account's level).
export function pool(kind, sub, rarity) {
  const kinds = kindAliases[kind] ?? [kind];
  const wantedSub = sub && (subAliases[kind]?.[sub] ?? sub);
  const ofKind = data().entries.filter((entry) => kinds.includes(entry.kind) && (!wantedSub || entry.sub === wantedSub) && isReleased(entry.templateId));
  for (const wanted of rarityOrder(rarities.includes(rarity) ? rarity : "r")) {
    const matching = ofKind.filter((entry) => entry.rarity === wanted);
    if (!matching.length) continue;
    const lowest = Math.min(...matching.map((entry) => entry.tier));
    return matching.filter((entry) => entry.tier === lowest).map((entry) => entry.templateId);
  }
  return [];
}

export const isKnownKind = (kind) => data().kinds.has(kind);

// Items of any of these kinds whose name holds every word (melee + axe, ranged + launcher + pumpkin, hero + ninja), at
// a rarity (or the nearest there is) and its lowest tier.
export function poolMatching(kinds, words, rarity) {
  const matching = data().entries.filter((entry) => kinds.includes(entry.kind) && words.every((word) => entry.tokens.includes(word)) && isReleased(entry.templateId));
  for (const wanted of rarityOrder(rarities.includes(rarity) ? rarity : "r")) {
    const atRarity = matching.filter((entry) => entry.rarity === wanted);
    if (!atRarity.length) continue;
    const lowest = Math.min(...atRarity.map((entry) => entry.tier));
    return atRarity.filter((entry) => entry.tier === lowest).map((entry) => entry.templateId);
  }
  return [];
}

// Named packs (starter, quest, custom): the schematics whose name holds every word of the pack's name.
export function namedSchematics(words, rarity, { founders = false } = {}) {
  const matches = data().ids.map(describe).filter((item) => item.type === "schematic" && item.tier > 0 &&
    founders === item.tokens.includes("founders") && words.every((word) => item.tokens.includes(word)));
  for (const wanted of rarityOrder(rarity)) {
    const atRarity = matches.filter((item) => item.rarity === wanted);
    if (atRarity.length) {
      const lowest = Math.min(...atRarity.map((item) => item.tier));
      return atRarity.filter((item) => item.tier === lowest).map((item) => item.templateId);
    }
  }
  return [];
}

export const hasItem = (templateId) => data().lowerIds.has(templateId.toLowerCase());

// The Halloween event's survivors and heroes at a rarity (or the nearest there is), lowest tier: the survivors named
// Halloween (WorkerHalloween_*, 1.8's Worker_Halloween_<husk kind>_*, kept out of the other pools above) and the heroes
// whose variant ends in HW (HID_Commando_007HW_SR_T01; the Fortnitemares quests' heroes).
export function halloweenPool(kind, rarity) {
  const matching = data().ids.map(describe).filter((item) => item.tier > 0 && item.rarity && (kind === "worker"
    ? item.type === "worker" && item.tokens.some((token) => token.includes("halloween"))
    : item.type === "hero" && item.tokens.slice(1, -2).some((token) => token.endsWith("hw"))));
  for (const wanted of rarityOrder(rarities.includes(rarity) ? rarity : "r")) {
    const atRarity = matching.filter((item) => item.rarity === wanted);
    if (!atRarity.length) continue;
    const lowest = Math.min(...atRarity.map((item) => item.tier));
    return atRarity.filter((item) => item.tier === lowest).map((item) => item.templateId);
  }
  return [];
}

// The first storms' items, the Storm Llama's (CardPack_Event_FirstStorm, cardpacks/contents.js) at a rarity (or the
// nearest there is), lowest tier: kind "schematic", the Hydraulic weapons (SID_<weapon>_Hydraulic_<rarity>_Ore_T01-T06:
// the Hydraulic sword, launcher, pistol, sniper and assault drum, and the Hydra, SID_Assault_Hydra_SR, tagged
// Weapon.Hydraulic as they are); kind "hero", the Storm Zone heroes. No shipped data names those; they are the heroes the
// First Storm's update brought (1.7.2's data has them, Cert's and 1.2's don't): Centurion Hawk, Raider Headhunter,
// Machinist Harper, BASE Hype, Deadly Blade Crash, Energy Thief Mari, Trailblaster A.C. and Gunblazer Southie (🟡).
const stormZoneHeroes = ["commando_009_m", "commando_011", "constructor_011", "constructor_rushbase_f", "ninja_010_f", "ninja_011",
  "outlander_010_m", "outlander_011"];
export function stormZonePool(kind, rarity) {
  const matching = data().ids.map(describe).filter((item) => item.tier > 0 && item.rarity && (kind === "hero"
    ? item.type === "hero" && stormZoneHeroes.includes(item.tokens.slice(1, -2).join("_"))
    : item.type === "schematic" && (item.tokens.includes("hydraulic") || item.tokens.includes("hydra"))));
  for (const wanted of rarityOrder(rarities.includes(rarity) ? rarity : "vr")) {
    const atRarity = matching.filter((item) => item.rarity === wanted);
    if (!atRarity.length) continue;
    const lowest = Math.min(...atRarity.map((item) => item.tier));
    return atRarity.filter((item) => item.tier === lowest).map((item) => item.templateId);
  }
  return [];
}

// The Mutant Storms' Vindertech weapon schematics (1.9.1: SID_<weapon>_VT_<VR|SR>_<Ore|Crystal>_T01-T06, the Vindertech
// Pulse Rifle, Rocket Hammer, Axe, Sword, Repeater, Burst Pistol, Blaster, Scattergun and Sniper Rifle and their
// Legendary versions) at a rarity (or the nearest there is), lowest tier. words, when given, is the weapon exactly
// (assault, auto; pistol, handcannon, which is not pistol, handcannon, semi): a Vindertech pack's own weapon.
export function vindertechSchematics(rarity, words) {
  const matching = data().ids.map(describe).filter((item) => {
    if (item.type !== "schematic" || item.tier === 0 || !item.rarity) return false;
    const at = item.tokens.indexOf(vindertech);
    if (at < 2 || item.tokens[at + 1] !== item.rarity) return false;
    const weapon = item.tokens.slice(1, at);
    return !words || (weapon.length === words.length && weapon.every((word, index) => word === words[index]));
  });
  for (const wanted of rarityOrder(rarities.includes(rarity) ? rarity : "vr")) {
    const atRarity = matching.filter((item) => item.rarity === wanted);
    if (!atRarity.length) continue;
    const lowest = Math.min(...atRarity.map((item) => item.tier));
    return atRarity.filter((item) => item.tier === lowest).map((item) => item.templateId);
  }
  return [];
}
