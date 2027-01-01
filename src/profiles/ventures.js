import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { venturesEventQuests, venturesSeasonNow, venturesTheaterProfile } from "../events/ventures.js";
import { getItem } from "../gamedata/items.js";
import { perBuild } from "../gamedata/read.js";
import { log } from "../log.js";
import { findItem, grantItem, lootEntry } from "./items.js";

// A Venture season's level track (13.30, events/ventures.js). The level isn't kept anywhere: the client works it out of the
// account's AccountResource:PhoenixXP (UGameDataSTW::ComputeCurrentPhoenixLevel, 0x2A25760) on PhoenixLevelRewardsTable, whose
// TotalRequiredXP is the season's whole XP up to the level. What a level pays is the row's visible and hidden rewards: the hidden
// ones hold the Stat:<fort>_phoenix and _team_phoenix items that are the player's power in a Venture zone. Past the last level every
// PostMaxPhoenixLevelXpRequired XP pays the next of PostMaxPhoenixLevelRewardsTable's ten rows, over and over.
// gamedata/ventures.json has those tables by season (RoadTrip's from 13.30's paks, Fortnitemares' from 14.10's, Winterfest's from 14.60's and NewBeginnings' and Adventure's (16.10's is the same) from 15.50's, whose one table has all
// their seasons' rows and whose PhoenixEventOverlevelXPPerLevel gives each the 200,000 past the last level); addedRewards are the hidden rewards a later build's table adds to a level's,
// by the build: 13.40's (14.00's is the same) has the hero loadout's five tutorials and four team perks.
const xpItem = "AccountResource:phoenixxp";
const rewardItem = "accountresource:phoenixxp_reward";
const seasons = perBuild((read) => read("ventures", {}));
const currentSeason = () => {
  const name = venturesSeasonNow()?.name;
  const season = seasons()[name];
  return season ? { name, ...season } : undefined;
};

export const isVentureXp = (templateId) => [xpItem.toLowerCase(), rewardItem].includes(String(templateId).toLowerCase()) && Boolean(getItem(xpItem));

const heldXp = (profile) => profile.items[findItem(profile, xpItem)]?.quantity ?? 0;

export function ventureLevelOf(season, xp) {
  const max = season.levels[season.levels.length - 1];
  if (xp >= max.totalRequiredXp) return max.level + Math.floor((xp - max.totalRequiredXp) / season.postMaxXpRequired);
  return season.levels.filter(({ totalRequiredXp }) => xp >= totalRequiredXp).length;
}

function rewardsAt(season, level) {
  const row = season.levels[level - 1];
  if (row) {
    const added = Object.entries(season.addedRewards ?? {}).flatMap(([from, levels]) => (Number(currentBuild()) >= Number(from) ? levels[level] ?? [] : []));
    return { shown: row.rewards, hidden: [...row.hiddenRewards, ...added] };
  }
  return { shown: season.postMax[(level - season.levels.length - 1) % season.postMax.length], hidden: [] };
}

// The XP one of a mission's Seasonal XP packs holds (ZCP_PhoenixXP_T<nn>; its loot table is Epic's server's, so 🟡 Core's): a 24th
// of the XP between the two levels its difficulty is for, 2n - 1 and 2n. A won mission pays the pack once a level of its chest,
// four as a rule, so a level takes about six missions without its alerts and quests.
export function ventureXpOfPack(tier) {
  const levels = (currentSeason() ?? Object.values(seasons())[0])?.levels;
  if (!levels) return 0;
  const from = levels[Math.min(2 * tier - 2, levels.length - 2)];
  const to = levels[Math.min(2 * tier - 1, levels.length - 1)];
  return Math.max(10, Math.round((to.totalRequiredXp - from.totalRequiredXp) / 24 / 5) * 5);
}

// Venture XP, whichever of its two items a reward names (PhoenixXP_Reward is what the quests pay), with the levels it reaches.
// grant is progress.js's. Each level is told to the client as FFortPhoenixLevelUpNotification {level, loot} ("phoenixLevelUp",
// AFortPlayerControllerFrontEnd 0x2B52CD0).
export function grantVentureXp(session, quantity, options, grant) {
  const season = currentSeason();
  if (!season) {
    log("Items", `${session.accountId} wasn't given ${quantity} Venture XP: no Venture season runs`);
    return [];
  }
  const tracker = session.profile("profile0");
  const before = ventureLevelOf(season, heldXp(tracker.profile));
  const granted = grantItem(session, xpItem, quantity, options);
  const after = ventureLevelOf(season, heldXp(tracker.profile));
  for (let level = before + 1; level <= after; level++) {
    const { shown, hidden } = rewardsAt(season, level);
    const give = (rewards) => rewards.flatMap((reward) => grant(session, reward.templateId, reward.quantity, { packSource: "LevelUp" }));
    const items = give(shown);
    give(hidden);
    session.notices.push({ type: "phoenixLevelUp", primary: false, level, loot: { tierGroupName: "", items: items.map(lootEntry) } });
    log("Items", `${session.accountId} reached venture level ${level}`);
  }
  return granted;
}

// What a season's Venture backpack (theater2) starts with, given when the profile is first made (profiles/store.js) and when the account
// starts another season (settleVentures): Epic's Homebase
// Status Report of 21 July 2020 says players start with a set of starter weapons, but doesn't name them, and 13.30's paks have no
// such list (the Venture loot tables, PhoenixLootTierData_Client and PhoenixLootPackages_Client, didn't ship). 🟡 Core's guess: the
// data's only weapons that disassemble by a "Starter" recipe (Disassemble.*.Starter.T01), its four of tier 0, and for each gun its
// own ammo up to its MaxSpareAmmo (RangedWeapons): 102 light for the Vigilante and 120 for the Breacher, 102 medium for the Predator.
const starterItems = [
  { templateId: "Weapon:wid_edged_sword_medium_c_ore_t00", quantity: 1 },
  { templateId: "Weapon:wid_pistol_semiauto_c_ore_t00", quantity: 1 },
  { templateId: "Weapon:wid_assault_auto_c_ore_t00", quantity: 1 },
  { templateId: "Weapon:wid_assault_semiauto_c_ore_t00", quantity: 1 },
  { templateId: "Ammo:ammodatabulletslight", quantity: 222 },
  { templateId: "Ammo:ammodatabulletsmedium", quantity: 102 }];
const starterWeapons = () => Object.fromEntries(starterItems.flatMap(({ templateId, quantity }) => {
  const info = getItem(templateId);
  if (!info || info.neverPersisted) return [];
  // A weapon's level and full durability, as a crafted one's (CraftWorldItem.js).
  const attributes = info.maxDurability !== undefined ? { level: 1, durability: info.maxDurability } : {};
  return [[crypto.randomUUID(), { templateId, attributes, quantity }]];
}));
export function addStarterWeapons(profile) {
  const season = profile.profileId === venturesTheaterProfile ? currentSeason() : null;
  if (!season) return;
  Object.assign(profile.items, starterWeapons());
  profile.coreVentureSeason = season.name;
}

// Another season's start: what the profile holds of the one it leaves waits in coreVentureSeasons (season name to items, Core's, never sent, as
// profiles/collections.js coreCollections), and what it left in this one comes back. fresh is what a season never played starts with. The copy
// is in the profile the items leave, so both are saved at once.
function changeSeason(tracker, season, left, isSeasons, fresh = () => ({})) {
  const { profile } = tracker;
  const held = Object.fromEntries(Object.entries(profile.items).filter(([, item]) => isSeasons(item)));
  const kept = { ...profile.coreVentureSeasons, [left]: held };
  const own = kept[season] ?? fresh();
  delete kept[season];
  profile.coreVentureSeasons = kept;
  for (const itemId of Object.keys(held)) tracker.removeItem(itemId);
  for (const [itemId, item] of Object.entries(own)) tracker.addItem(itemId, item);
}

const isSeasonItem = ({ templateId }) => templateId.toLowerCase() === xpItem.toLowerCase() || /^stat:\w+_phoenix$/i.test(templateId);

// A season's start for the account, at its quest login: "Venture levels and backpack inventory reset at the start of each season". The XP, the
// power (profile0) and the backpack (theater2) are the season's; both profiles note theirs (coreVentureSeason, Core's, never sent; a backpack from before
// it did is the account's season's). Epic's players never came back to a season, but one of Core's may play 14.10 today and 13.40
// tomorrow, so each season keeps its own (changeSeason). A build without a season leaves them. Then the season's first quests.
export function settleVentures(session, grant) {
  const season = currentSeason();
  if (!season) return;
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  const played = profile.coreVentureSeason;
  if (session.hasProfile(venturesTheaterProfile)) {
    const theater = session.profile(venturesTheaterProfile);
    const left = theater.profile.coreVentureSeason ?? played;
    if (left && left !== season.name) changeSeason(theater, season.name, left, () => true, starterWeapons);
    if (theater.profile.coreVentureSeason !== season.name) {
      theater.profile.coreVentureSeason = season.name;
      theater.noted = true;
    }
  }
  if (played !== season.name) {
    if (played) {
      changeSeason(tracker, season.name, played, isSeasonItem);
      log("Items", `${session.accountId}: from venture season ${played} to ${season.name}, level ${ventureLevelOf(season, heldXp(profile))}`);
    }
    profile.coreVentureSeason = season.name;
    tracker.noted = true;
  }
  for (const questId of venturesEventQuests(profile)) grant(session, `Quest:${questId}`, 1);
}
