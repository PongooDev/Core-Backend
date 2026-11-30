import { currentBuild } from "../builds/context.js";
import { getQuest } from "../gamedata/quests.js";
import { grantCosmetic } from "./athena.js";

// Save the World's pickaxes as Battle Royale cosmetics (10.20, CL-8456527). Update v10.20: "Players will now be granted
// each Pickaxe they've earned through playing Save the World for use as a cosmetic in every game mode. Log in to Save the
// World to unlock them." 10.20's Quests/Pickaxes are a chain nothing in the data grants, each quest's reward an
// AthenaPickaxe (Athena/Items/Cosmetics/Pickaxes' Pickaxe_ID_STW001_Tier_1 to _STW007_Basic) and its hidden reward the next:
// PickaxeQuest_STW001_Tier_1 (Stonewood's first Storm Shield Defense, HasCompletedQuest OutpostQuest_T1_L1),
// _STW007_Basic (Stonewood's "close the gate", StonewoodQuest_CloseGate_D1), then _STW002_Tier_3 to _STW006_Tier_7 (the
// Pickaxe Upgrade node, HomebaseNode:SkillTree_Pickaxe, at levels 1, 2, 4, 6 and 8). The chain's first quest is given at
// Save the World's quest login, as Epic's servers did; a quest whose step the account is already past completes at once
// (profiles/progress.js refreshQuest), and its pickaxe goes to the athena profile (stwCosmeticReward).
export const stwPickaxesBuild = 8456527;
export const stwPickaxeQuests = ["pickaxequest_stw001_tier_1"];

export const hasStwPickaxes = (build = currentBuild()) => Number(build) >= stwPickaxesBuild;

export function grantStwPickaxeQuests(session, grant) {
  if (!hasStwPickaxes()) return;
  for (const questId of stwPickaxeQuests) if (getQuest(questId)) grant(session, `Quest:${questId}`, 1);
}

// A Save the World reward that is a Battle Royale cosmetic (the pickaxe quests' AthenaPickaxe), from 10.20: the athena
// profile's locker gets it, as Epic's MCP gave it. Returns the grant entries, or null when the reward isn't one (earlier
// builds log it as an item with no data, as before).
export function stwCosmeticReward(session, templateId) {
  if (!hasStwPickaxes() || !/^athena[a-z]+:/i.test(String(templateId ?? ""))) return null;
  const granted = grantCosmetic(session, templateId);
  return granted ? [granted] : [];
}
