import { athenaCosmetics } from "../gamedata/athena.js";
import { defaultSeasonPrices, sanitizeSeasonPrices, sanitizeSeasonTwo } from "./season2.js";

export const defaultMilestones = [
  { templateId: "AthenaGlider:glider_id_001", name: "Aerial Assault One", type: "Glider", seasonLevel: 5, price: 500 },
  { templateId: "AthenaCharacter:cid_017_athena_commando_m", name: "Aerial Assault Trooper", type: "Outfit", seasonLevel: 15, price: 1200 },
  { templateId: "AthenaCharacter:cid_028_athena_commando_f", name: "Renegade Raider", type: "Outfit", seasonLevel: 20, price: 1200 },
  { templateId: "AthenaPickaxe:pickaxe_lockjaw", name: "Raider's Revenge", type: "Pickaxe", seasonLevel: 35, price: 1500 }
];

export const defaultBattlePass = {
  season: 1,
  levelRequirementsEnabled: true,
  xpMultiplier: 1.0,
  maxSeasonLevel: 100,
  milestones: [
    { templateId: "AthenaGlider:glider_id_001", seasonLevel: 5, price: 500 },
    { templateId: "AthenaCharacter:cid_017_athena_commando_m", seasonLevel: 15, price: 1200 },
    { templateId: "AthenaCharacter:cid_028_athena_commando_f", seasonLevel: 20, price: 1200 },
    { templateId: "AthenaPickaxe:pickaxe_lockjaw", seasonLevel: 35, price: 1500 }
  ]
};

export function sanitizeBattlePass(input, current = defaultBattlePass) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return JSON.parse(JSON.stringify(current));
  const result = JSON.parse(JSON.stringify(current));

  result.season = 1;

  if (typeof input.levelRequirementsEnabled === "boolean") {
    result.levelRequirementsEnabled = input.levelRequirementsEnabled;
  }

  if (input.xpMultiplier !== undefined) {
    const num = Number(input.xpMultiplier);
    if (!isNaN(num) && num >= 0.1 && num <= 10.0) {
      result.xpMultiplier = Math.round(num * 100) / 100;
    }
  }

  if (input.maxSeasonLevel !== undefined) {
    const num = Number(input.maxSeasonLevel);
    if (Number.isInteger(num) && num >= 10 && num <= 1000) {
      result.maxSeasonLevel = num;
    }
  }

  // Season 2's Battle Pass prices (1.11, battlepass/season2.js).
  if (input.season2 !== undefined) result.season2 = sanitizeSeasonTwo(input.season2, result.season2);
  // Season 3's (3.0).
  if (input.season3 !== undefined) result.season3 = sanitizeSeasonPrices(input.season3, result.season3, defaultSeasonPrices[3]);
  // Season 4's (4.0).
  if (input.season4 !== undefined) result.season4 = sanitizeSeasonPrices(input.season4, result.season4, defaultSeasonPrices[4]);
  // Season 5's (5.0).
  if (input.season5 !== undefined) result.season5 = sanitizeSeasonPrices(input.season5, result.season5, defaultSeasonPrices[5]);
  // Season 6's (6.00).
  if (input.season6 !== undefined) result.season6 = sanitizeSeasonPrices(input.season6, result.season6, defaultSeasonPrices[6]);
  // Season 7's (7.00).
  if (input.season7 !== undefined) result.season7 = sanitizeSeasonPrices(input.season7, result.season7, defaultSeasonPrices[7]);
  // Season 8's (8.00).
  if (input.season8 !== undefined) result.season8 = sanitizeSeasonPrices(input.season8, result.season8, defaultSeasonPrices[8]);
  // Season 9's (9.00).
  if (input.season9 !== undefined) result.season9 = sanitizeSeasonPrices(input.season9, result.season9, defaultSeasonPrices[9]);
  // Season X's (10.00).
  if (input.season10 !== undefined) result.season10 = sanitizeSeasonPrices(input.season10, result.season10, defaultSeasonPrices[10]);
  // Chapter 2 Season 1's (11.00).
  if (input.season11 !== undefined) result.season11 = sanitizeSeasonPrices(input.season11, result.season11, defaultSeasonPrices[11]);
  // Chapter 2 Season 2's (12.00).
  if (input.season12 !== undefined) result.season12 = sanitizeSeasonPrices(input.season12, result.season12, defaultSeasonPrices[12]);
  // Chapter 2 Season 3's (13.00).
  if (input.season13 !== undefined) result.season13 = sanitizeSeasonPrices(input.season13, result.season13, defaultSeasonPrices[13]);
  // Chapter 2 Season 4's (14.00).
  if (input.season14 !== undefined) result.season14 = sanitizeSeasonPrices(input.season14, result.season14, defaultSeasonPrices[14]);
  // Chapter 2 Season 5's (15.00).
  if (input.season15 !== undefined) result.season15 = sanitizeSeasonPrices(input.season15, result.season15, defaultSeasonPrices[15]);
  // Chapter 2 Season 6's (16.00).
  if (input.season16 !== undefined) result.season16 = sanitizeSeasonPrices(input.season16, result.season16, defaultSeasonPrices[16]);

  if (Array.isArray(input.milestones)) {
    const sanitized = [];
    const seen = new Set();
    const maxLvl = result.maxSeasonLevel ?? 100;

    for (const item of input.milestones) {
      if (!item || typeof item !== "object") continue;
      const templateId = typeof item.templateId === "string" ? item.templateId.trim() : "";
      if (!templateId || !templateId.toLowerCase().startsWith("athena") || seen.has(templateId.toLowerCase())) continue;

      const seasonLevel = Number(item.seasonLevel ?? item.level ?? 1);
      const price = Number(item.price ?? 0);

      sanitized.push({
        templateId,
        seasonLevel: Number.isInteger(seasonLevel) ? Math.max(1, Math.min(maxLvl, seasonLevel)) : 1,
        price: Number.isInteger(price) ? Math.max(0, Math.min(100000, price)) : 0
      });
      seen.add(templateId.toLowerCase());
    }

    if (sanitized.length > 0) {
      result.milestones = sanitized;
    }
  }

  return result;
}

let battlepassConfigProvider = null;

export function configureBattlePass(provider) {
  battlepassConfigProvider = typeof provider === "function" ? provider : () => provider;
}

export function currentBattlePassConfig() {
  return (battlepassConfigProvider ? battlepassConfigProvider() : null) ?? defaultBattlePass;
}

export function enrichedMilestones(config = currentBattlePassConfig()) {
  const cosmetics = athenaCosmetics();
  const milestones = Array.isArray(config.milestones) && config.milestones.length > 0
    ? config.milestones
    : defaultBattlePass.milestones;

  return milestones.map((m) => {
    const cosmetic = cosmetics[m.templateId] || {};
    const defaultMeta = defaultMilestones.find((d) => d.templateId.toLowerCase() === m.templateId.toLowerCase());
    const type = cosmetic.type || defaultMeta?.type || m.templateId.split(":")[0].replace("Athena", "") || "Item";
    const name = defaultMeta?.name || (cosmetic.name ? cosmetic.name.trim() : m.templateId.split(":")[1]);
    const rarity = cosmetic.rarity || "Rare";

    return {
      templateId: m.templateId,
      name,
      type,
      rarity,
      seasonLevel: m.seasonLevel,
      price: m.price,
      unlockedLevel: config.levelRequirementsEnabled === false ? 1 : m.seasonLevel
    };
  });
}
