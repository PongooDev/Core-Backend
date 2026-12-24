import { currentBuild } from "../../../builds/context.js";
import { athenaCosmetics } from "../../../gamedata/athena.js";
import { getItem } from "../../../gamedata/items.js";
import { log } from "../../../log.js";
import { grantCosmetic, isLentCosmetic } from "../../../profiles/athena.js";
import { giveGiftBox } from "../../../profiles/giftboxes.js";
import { heldTemplates } from "../../../profiles/items.js";
import { grant } from "../../../profiles/progress.js";

// ClaimMfaEnabled {bClaimForStw} (UFortMcpProfileCommonCore's, Core-Backend #328 and #330): the reward for turning on
// two-factor authentication. Update v6.00: "Enabling Multi-Factor Authentication on your Epic account will now grant the
// following rewards in Save the World: 50 Armory Slots, 10 Backpack Slots, 1 Legendary Troll Stash Llama".
//
// 6.00 (IDA 13340, CL-4395664's exe) asks for it itself. Its UFortAsyncAction_CheckForStwMfaReward (Activate,
// sub_2D51E90; the 21.40 PDB's UFortGameStateComponent_FrontEndFlowSTW::CheckForStWMfaReward), run as Save the World's
// front end loads, reads common_core's mfa_enabled (sub_10CFD70) and campaign's mfa_reward_claimed (sub_10CFB30) and,
// when the first is true and the second isn't, sends ClaimMfaEnabled (FName at qword_539F5E8) to common_core with
// bClaimForStw true (sub_14D80A0), then reports whether it succeeded. Core counts every account's 2FA as on (#310), so every 6.00
// player sends it on entering Save the World; Core didn't know the command, and the front end showed "Unknown command
// ClaimMfaEnabled" (errors.com.epicgames.fortnite.operation_not_found, #330) each time. 5.30's and 5.41's exes have the
// command without the parameter and read no campaign mfa_reward_claimed: the Save the World reward is 6.00's.
//
// The reward, given once per account into campaign (Core's profile0, profiles/common.js), with campaign's
// mfa_reward_claimed set so the client stops asking:
// - 50 Token:AccountInventoryBonus ("Armory Slot": "Increases the number of Heroes, Schematics, Survivors, and Defenders
//   that can be stored in your Armory"; DefaultGameData's AccountInventoryBonusToken) and 10 Token:WorldInventoryBonus
//   ("Backpack Slot", WorldInventoryBonusToken), FortTokenTypes with no stack limit whose quantity the client adds to
//   the vault's and the backpack's limits (UFortHomebaseManager GetNumAccountInventoryBonusTokens and
//   GetNumWorldInventoryBonusTokens in the PDB; Core's profiles/vault.js vaultLimit and backpackLimit count them too);
// - CardPack_Jackpot, the "Legendary Troll Stash Llama", unopened, for the llama store to open (pack_source Store).
//   🟡 GB_MfaReward, the 2FA gift box, is Battle Royale's (RestrictToSubgame Athena), so none comes with it.
//
// 12.60's to 14.00's exes still have the action, so later seasons claim it the same way. A claim already made answers with
// nothing changed, so the front end's check passes either way.
export const stwMfaRewardBuild = 4395664;
export const stwMfaRewards = [
  { templateId: "Token:accountinventorybonus", quantity: 50 },
  { templateId: "Token:worldinventorybonus", quantity: 10 },
  { templateId: "CardPack:cardpack_jackpot", quantity: 1 }
];

export const stwMfaRewardOffered = () => Number(currentBuild()) >= stwMfaRewardBuild;

// Gives the Save the World reward, if the account hasn't had it. Returns what was granted.
export function claimStwMfaReward(session) {
  if (!stwMfaRewardOffered()) return [];
  const tracker = session.profile("profile0");
  if (tracker.profile.stats.attributes.mfa_reward_claimed === true) return [];
  const granted = stwMfaRewards.filter(({ templateId }) => getItem(templateId))
    .flatMap(({ templateId, quantity }) => grant(session, templateId, quantity));
  tracker.setStat("mfa_reward_claimed", true);
  return granted;
}

// Battle Royale's reward, the Boogie Down emote. Epic announced the offer on 23 August 2018, the day of 5.30 (CL-4305896), whose
// lobby asks for 2FA; its help page still names the emote. The data has it from 4.4.2, but nothing gave it before.
//
// No client claims it from Core: athena's mfa_reward_claimed stays true (profiles/defaults.js), so none offers 2FA, which Core
// doesn't have (#310). So the backend gives it at the Battle Royale quest login, to every account since each counts
// as having 2FA, once: noted in the athena profile's coreMigrations (never sent), so one the panel takes away stays away. An
// account that has it of its own keeps it as it is; a full locker's lent copy becomes the player's.
//
// It comes in Epic's box for it, GiftBox:GB_MfaReward (14.00's: RestrictToSubgame Athena, "EPIC GAMES", "Thanks for making your
// account more secure!"). 🟡 The box from 6.00, the first build whose files are known to hold it (5028bc29): 5.30 to 5.41 get the
// emote alone, as a client keeps a box it has no definition for as a null one.
const mfaRewardBuild = 4305896;
const mfaRewardBoxBuild = 4395664;
export const mfaReward = "AthenaDance:eid_boogiedown";
export const mfaRewardGiftBox = "GiftBox:GB_MfaReward";
const mfaRewardNote = "gift.BoogieDown";

export function giveMfaReward(session) {
  const build = Number(currentBuild());
  if (build < mfaRewardBuild || !athenaCosmetics()[mfaReward]) return;
  const athena = session.profile("athena");
  const { profile } = athena;
  if ((profile.coreMigrations ?? []).includes(mfaRewardNote)) return;
  profile.coreMigrations = [...(profile.coreMigrations ?? []), mfaRewardNote];
  athena.noted = true;
  const heldId = heldTemplates(profile).get(mfaReward.toLowerCase());
  if (heldId && !isLentCosmetic(profile, mfaReward)) return;
  // grantCosmetic makes a lent copy the player's own and then returns nothing.
  const given = grantCosmetic(session, mfaReward) ?? (heldId ? { profileId: "athena", itemId: heldId, templateId: mfaReward, quantity: 1 } : null);
  if (!given) return;
  log("Battle Royale", `${session.accountId} got the 2FA reward ${mfaReward}`);
  if (build >= mfaRewardBoxBuild) giveGiftBox(session, mfaRewardGiftBox, [given]);
}

export function claimMfaEnabled({ req, session }) {
  if (req.body?.bClaimForStw === true) claimStwMfaReward(session);
  else giveMfaReward(session);
}
