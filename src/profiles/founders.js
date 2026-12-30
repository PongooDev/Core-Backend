import { currentBuild, isOnTheServer } from "../builds/context.js";
import { getItem } from "../gamedata/items.js";
import { getQuest } from "../gamedata/quests.js";
import { log } from "../log.js";
import { findItem } from "./items.js";
import { grant } from "./progress.js";
import { findQuestItem } from "./quests.js";

// The founder's pack (Core-Backend #31). Everyone who played this build bought one (it was paid early access), and
// Epic's services fulfilled it by granting the edition's founders quest: the Standard Edition's is
// FoundersQuest_GetRewards_0_1 ("Standard Edition Rewards!", "Thank you for being a Founder! Complete the Loot Llamas
// Store Tutorial to collect your rewards!"), done once HomebaseOnboardingAfterOutpost is. Its rewards are the Founders
// Banners: Standard pack and 7 FoundersPackDailyRewardToken, which open the founder's daily reward schedule
// (DailyFoundersRewards): an Upgrade Llama a day with the Founder's Llama (CardPack_Event_Founders) on every seventh,
// granted by ClaimLoginReward as a "Schedule" pack the llama store opens. The higher editions' quests
// (GetRewards_1_2 … 4_5, each needing the one before) and their hero bundles add to it; Core gives the Standard Edition,
// and the admin panel can raise an account's edition (Core-Backend #32, setFoundersEdition below).
// Token:FoundersPack_1 ("FOUNDERS PACK 1") records the edition (🟡 inferred: nothing in the client reads it).
// Without the token the daily rewards panel shows the Founder's Llama under "FOUNDERS PACK REWARDS" with
// "BUY A FOUNDERS PACK FOR MORE DAILY REWARDS" (DailyRewardsMissingFoundersPack), which nobody could then get.
export const foundersMigration = "foundersPack";

// The editions in the game's order: Token:FoundersPack_<n> and the quest FoundersQuest_GetRewards_<n-1>_<n>
// ("<name> Edition Rewards!"; the DA_FoundersPack_<from>_<to> upgrade offers' T-Founders-Tile-<name> tiles). Each quest
// needs the one before (HasCompletedQuest), so an edition's quests all complete with the store tutorial, one after
// another, and each gives only what its edition adds (21 / 14 / 42 / 42 more founder's daily reward tokens …).
// Limited adds one hero bundle of the player's choice (DA_FoundersPack_3_4 / _1_4: "Exclusive Legendary Heroes 2",
// "Exclusive Epic Weapon 1" = FoundersQuest_ChooseHeroBundle, a bundle being "Two Legendary <class> Heroes and one
// upgradeable <weapon>"); Ultimate the other three (DA_FoundersPack_4_5: 6 heroes, 3 weapons =
// FoundersQuest_HeroBundle_No<chosen class>), or all four for an account that never chose
// (FoundersQuest_HeroBundle_NoChoice). 🟡 Which hero-bundle quest Epic granted on which purchase is inferred from these
// counts; the tokens are given one per edition (🟡 nothing reads them).
export const foundersEditions = [
  { edition: 1, name: "Standard", token: "Token:founderspack_1", quest: "foundersquest_getrewards_0_1" },
  { edition: 2, name: "Deluxe", token: "Token:founderspack_2", quest: "foundersquest_getrewards_1_2" },
  { edition: 3, name: "Super Deluxe", token: "Token:founderspack_3", quest: "foundersquest_getrewards_2_3" },
  { edition: 4, name: "Limited", token: "Token:founderspack_4", quest: "foundersquest_getrewards_3_4" },
  { edition: 5, name: "Ultimate", token: "Token:founderspack_5", quest: "foundersquest_getrewards_4_5" }
];
export const foundersEdition = { token: foundersEditions[0].token, quest: `Quest:${foundersEditions[0].quest}` };
const limited = 4;
const ultimate = 5;
export const chooseHeroBundle = "foundersquest_chooseherobundle";
// FoundersQuest_ChooseHeroBundle's SelectableRewards, in order: CardPack_Founders_<class>_Bundle.
export const heroBundleClasses = ["constructor", "ninja", "outlander", "soldier"];
const allHeroBundles = "foundersquest_herobundle_nochoice";
const otherHeroBundles = (chosen) => `foundersquest_herobundle_no${chosen}`;

// From 1.7.2 Save the World is behind an access token, which came with the founder's pack: DefaultGame.ini's
// SubGameAccess gives Campaign LimitedAccess and Athena OpenAccess, and DefaultGameData's SubGameInfo names
// Token:CampaignAccess as Campaign's AccessToken. Without it the front end only offers "The Save The World PvE campaign
// is in paid Early Access" and its Learn More. Builds before 1.7.2 have no such item, so it is given wherever the
// requesting build has one (a build without it hides it as a foreign template).
export const campaignAccessToken = "Token:campaignaccess";
const campaignAccessMissing = (profile) => Boolean(getItem(campaignAccessToken)) && !findItem(profile, campaignAccessToken);

export const foundersNeedSetUp = (profile, settings = {}) => {
  const allow = typeof settings.defaultFoundersAccess === "function"
    ? settings.defaultFoundersAccess()
    : Boolean(settings.defaultFoundersAccess);
  if (!allow) return false;
  return !(profile.coreMigrations ?? []).includes(foundersMigration) || campaignAccessMissing(profile);
};

// Once per profile0: new accounts with their starting quests, older ones when they next load.
export function setUpFounders(session) {
  const allow = typeof session.settings?.defaultFoundersAccess === "function"
    ? session.settings.defaultFoundersAccess()
    : Boolean(session.settings?.defaultFoundersAccess);
  // Off (defaultFoundersAccess, Core-Backend #126): nothing is given, and nothing is noted either, so turning it back on
  // gives every account the Standard Edition and campaign access alike, not just the access to those made meanwhile.
  if (!allow) return;
  const { profile } = session.profile("profile0");
  if (campaignAccessMissing(profile)) grant(session, campaignAccessToken, 1);
  if ((profile.coreMigrations ?? []).includes(foundersMigration)) return;
  // Held before Core's default first came by: someone gave this account its Standard Edition (13.20's upgrade, below).
  if (findItem(profile, foundersEdition.token)) profile.coreFounders = { ...profile.coreFounders, standardOwned: true };
  for (const templateId of [foundersEdition.token, foundersEdition.quest]) {
    if (!findItem(profile, templateId)) grant(session, templateId, 1);
  }
  profile.coreMigrations = [...(profile.coreMigrations ?? []), foundersMigration];
}

// Whether the account owns Save the World: a founder's pack edition, or campaign access (the token that came with one;
// the admin panel's rewards give it alone). Battle Royale's founders glide on the Founder's Glider and win the Founder's
// Umbrella instead of the Glider and The Umbrella (Core-Backend #84, profiles/athena.js).
export const ownsSaveTheWorld = (profile) => foundersEditionOf(profile) >= 1 || Boolean(findItem(profile, campaignAccessToken));

// Founders chat's gate: the Founder's pack's own Token:founderchatunlock (a hidden reward of foundersquest_getrewards_2_3),
// which 6.20's and 12.00's UFortChatManager look for in common_core before asking for rooms, or Save the World owned
// (a founder's pack or campaign access: Core's accounts can be given those without the founders quests).
export const founderChatUnlockToken = "Token:founderchatunlock";
export const hasFounderChat = (profile) => ownsSaveTheWorld(profile) || Boolean(findItem(profile, founderChatUnlockToken));

// Save the World's quests and daily rewards from 9.40 (CL-7315705; 9.30's still pay V-Bucks themselves) pay
// AccountResource:Currency_MtxSwap ("V-Bucks Voucher", a FortConditionalResourceItemDefinition: "Turns into V-Bucks if you have a
// Founders account, or X-Ray Tickets if you have a free account"), whose test is CanEarnMtx (Token:receivemtxcurrency, "This premium
// account is able to earn VBucks instead of X-Ray Llamas"). It is no item of its own, so it is granted as what it turns into, on every
// build whose data has the tickets. An account earns V-Bucks with that token or a founder's pack edition; campaign access alone, or a
// pack of the Pack Series (below), pays X-Ray Tickets. Quests claimed on 9.40 to 13.00 while Core paid nothing for it aren't made up for.
export const packSeriesBuild = 13777676;
const mtxSwap = "accountresource:currency_mtxswap";
const xrayTickets = "AccountResource:currency_xrayllama";
const receiveMtxToken = "Token:receivemtxcurrency";
export const canEarnMtx = (profile) => foundersEditionOf(profile) >= 1 || Boolean(findItem(profile, receiveMtxToken));
export const isMtxSwap = (templateId) => String(templateId).toLowerCase() === mtxSwap && Boolean(getItem(xrayTickets));
export function swapCurrencyOf(session, templateId, quantity) {
  if (!isMtxSwap(templateId)) return null;
  const earnsMtx = canEarnMtx(session.profile("profile0").profile);
  log("Items", `${session.accountId}'s V-Bucks Voucher paid ${quantity} ${earnsMtx ? "V-Bucks" : "X-Ray Tickets"}`);
  return earnsMtx ? "Currency:mtxgiveaway" : xrayTickets;
}

// The client picks what it shows for the voucher by the token alone, in MainMcpProfile (campaign), never by the edition (13.20
// 0x2A04C60 counts Token:receivemtxcurrency, read by the conditional item's 0x25072D0), so a founder without it sees X-Ray
// Tickets. Nothing in the game's data grants it: Epic's service did. Core gives it to an account with a founder's edition, once
// (coreMigrations), when it loads on a build that has the token (9.40 and later); older ones aren't sent it (gamedata/templates.js).
export const receiveMtxMigration = "founderReceiveMtx";
export const receiveMtxNeedsSetUp = (profile) => !(profile.coreMigrations ?? []).includes(receiveMtxMigration)
  && Boolean(getItem(receiveMtxToken)) && foundersEditionOf(profile) >= 1;
export function setUpReceiveMtx(session) {
  const { profile } = session.profile("profile0");
  if (!receiveMtxNeedsSetUp(profile)) return;
  if (!findItem(profile, receiveMtxToken)) {
    grant(session, receiveMtxToken, 1);
    log("Profiles", `${session.accountId} given ${receiveMtxToken}: a founder earns V-Bucks`);
  }
  profile.coreMigrations = [...(profile.coreMigrations ?? []), receiveMtxMigration];
}

// 13.20's (CL-13777676) Metal Team Leader Pack, the first of the Pack Series, which sold Save the World from its end of early access
// (store/currency.js): campaign access and STWStarterBundle01_GetRewards ("Metal Team Leader Pack Rewards!"), which after the first
// Storm Shield Defense pays the hero, the Papa Bear, the Battle Royale outfit and back bling, and the four Metal Team Leader
// Challenges (1, 3, 5 and 7 daily quests: 1,000 V-Bucks, 500 X-Ray Tickets, an Upgrade and a Troll Stash Llama ticket).
export const metalTeamLeaderPackQuest = "Quest:stwstarterbundle01_getrewards";
// The second, the Samurai Scrapper Pack: STWStarterBundle02_GetRewards ("Samurai Scrapper Challenges", in the data from 13.40, CL-14113327),
// the same with its own hero, the Scrapper Spear and four challenges (1,000 V-Bucks and 1,000 X-Ray Tickets). Its quest doesn't pay the Battle
// Royale outfit and back bling as the first's does, so the offer gives them (store/currency.js).
export const samuraiScrapperPackQuest = "Quest:stwstarterbundle02_getrewards";
export const samuraiScrapperPackBuild = 14113327;
// The third, the Powerhouse Pack: STWStarterBundle03_GetRewards, the same with the Powerhouse hero, the Lectro Shock Rifle and its four challenges
// (1,000 V-Bucks and 1,000 X-Ray Tickets). In the data from 14.50, sold from 14.60 (CL-14786821), the first with its store art.
export const powerhousePackQuest = "Quest:stwstarterbundle03_getrewards";
export const powerhousePackBuild = 14786821;
// The fourth, the Machinist Mina Pack: STWStarterBundle04_GetRewards, the same with the Machinist Mina hero, the Zap-O-Max wall trap and its four challenges
// (1,000 V-Bucks and 1,000 X-Ray Tickets). In the data from 15.10, sold from 15.20 (CL-15070882), the first with its store art.
export const machinistMinaPackQuest = "Quest:stwstarterbundle04_getrewards";
export const machinistMinaPackBuild = 15070882;
export const hasPackSeriesPack = (profile, quest) => Boolean(findItem(profile, quest));
export function givePackSeriesPack(session, quest) {
  const { profile } = session.profile("profile0");
  const granted = [];
  if (campaignAccessMissing(profile)) granted.push(...grant(session, campaignAccessToken, 1));
  if (!findItem(profile, quest)) granted.push(...grant(session, quest, 1));
  return granted;
}

// The highest edition whose token the account holds (0 for none).
export function foundersEditionOf(profile) {
  return Math.max(0, ...foundersEditions.filter(({ token }) => findItem(profile, token)).map(({ edition }) => edition));
}

// ClaimQuestReward of the Limited hero bundle: the class chosen, which decides Ultimate's bundles. Kept on the saved
// profile only (coreFounders; the client is never sent it).
export function noteHeroBundleChoice(profile, selectedIndex) {
  const chosen = heroBundleClasses[selectedIndex];
  if (chosen) profile.coreFounders = { ...profile.coreFounders, heroBundle: chosen };
}

// The class chosen in a claimed FoundersQuest_ChooseHeroBundle: as noted at the claim, else the one bundle still
// unopened in the account.
function chosenHeroBundle(profile) {
  if (profile.coreFounders?.heroBundle) return profile.coreFounders.heroBundle;
  const unopened = heroBundleClasses.filter((chosen) => findItem(profile, `CardPack:cardpack_founders_${chosen}_bundle`));
  return unopened.length === 1 ? unopened[0] : null;
}

// Raises the account's edition to `edition` (1-5): every edition in between gets its token and its rewards quest, Limited
// its hero bundle choice and Ultimate the remaining bundles, all granted as the game's quests are (they complete with
// the store tutorial and the player claims them). Nothing the account has is taken away, so an edition can't be lowered.
// Returns { error } without changing anything, or { granted: [templateIds] }.
export function setFoundersEdition(session, edition) {
  const tracker = session.profile("profile0");
  const { profile } = tracker;
  const target = foundersEditions.find((entry) => entry.edition === edition);
  if (!target) return { error: `The edition must be one of ${foundersEditions.map(({ edition: n, name }) => `${n} (${name})`).join(", ")}` };
  const current = foundersEditionOf(profile);
  if (edition < current) {
    return { error: `The account already has the ${foundersEditions[current - 1].name} Edition; an edition can't be lowered (what it gave stays)` };
  }

  // Ultimate's bundles follow the Limited choice: the other three once one was chosen, all four before.
  let bundles = null;
  let unclaimedChoice = null;
  if (edition === ultimate && current < ultimate) {
    const chooseId = findQuestItem(profile, chooseHeroBundle);
    if (chooseId && profile.items[chooseId].attributes.quest_state === "Claimed") {
      const chosen = chosenHeroBundle(profile);
      if (!chosen) {
        return { error: "The Limited Edition's hero bundle was claimed, but Core can't tell which class was chosen; open or remove its bundle first" };
      }
      bundles = otherHeroBundles(chosen);
    } else {
      // Not chosen yet: the four bundles replace the choice, which gave nothing so far.
      bundles = allHeroBundles;
      unclaimedChoice = chooseId ?? null;
    }
  }

  const granted = [];
  const give = (templateId) => {
    grant(session, templateId, 1);
    granted.push(templateId);
  };
  if (campaignAccessMissing(profile)) give(campaignAccessToken);
  for (const step of foundersEditions.slice(current, edition)) {
    if (!findItem(profile, step.token)) give(step.token);
    if (!findQuestItem(profile, step.quest)) give(`Quest:${step.quest}`);
  }
  if (edition === limited && current < limited && !findQuestItem(profile, chooseHeroBundle)) give(`Quest:${chooseHeroBundle}`);
  if (unclaimedChoice) tracker.removeItem(unclaimedChoice);
  if (bundles && !findQuestItem(profile, bundles)) give(`Quest:${bundles}`);
  return { granted };
}

// 5.0 (CL-4204761, CL-4214610; Update v5.00's notes, Core-Backend #300): "Friend codes have been removed from Founders packs
// and replaced with Legendary Troll Stash Llama tokens", and "Existing founders will receive tokens based on their founders
// level". 5.0's data has the swap: its FoundersQuest_GetRewards_2_3 and _3_4 give 5 AccountResource:Voucher_CardPack_Jackpot
// ("Legendary Troll Stash Llama Token", which the llama store turns into CardPack_Jackpot, store/catalog.js) and _4_5 10,
// where earlier builds' gave 1, 1 and 2 ConsumableAccountItem:FoundersFriendCode; DA_FoundersPack_2_4's details list
// "Legendary Troll Stash Llama +10" (Super Deluxe's 5 and Limited's 5). So a founder's quests claimed from 5.0 give the
// tokens themselves, and the first time an account loads on 5.0 or later, each edition quest it claimed before (which gave
// friend codes) gives its tokens now, as 5.0's data has them: Super Deluxe 5, Limited 10, Ultimate 20 in all. Once
// (coreMigrations). Friend codes already issued or held stay.
export const trollStashToken = "AccountResource:voucher_cardpack_jackpot";
export const foundersTokensBuild = 4204761;
export const foundersTokensMigration = "foundersTrollStash";
const trollStashOf = (questId) => (getQuest(questId)?.rewards ?? [])
  .filter(({ templateId }) => templateId.toLowerCase() === trollStashToken.toLowerCase()).reduce((sum, { quantity }) => sum + quantity, 0);

export const foundersTokensNeedSetUp = (profile) => Number(currentBuild()) >= foundersTokensBuild
  && !(profile.coreMigrations ?? []).includes(foundersTokensMigration);

// Gives an existing founder its tokens, once. Returns how many.
export function setUpFoundersTokens(session) {
  const { profile } = session.profile("profile0");
  if (!foundersTokensNeedSetUp(profile) || !getItem(trollStashToken)) return 0;
  let tokens = 0;
  for (const step of foundersEditions) {
    const questId = findItem(profile, step.token) ? findQuestItem(profile, step.quest) : null;
    // An edition quest not claimed yet gives its tokens itself when claimed on this build.
    if (questId && profile.items[questId].attributes?.quest_state === "Claimed") tokens += trollStashOf(step.quest);
  }
  if (tokens > 0) grant(session, trollStashToken, tokens);
  profile.coreMigrations = [...(profile.coreMigrations ?? []), foundersTokensMigration];
  return tokens;
}

// 13.20's (CL-13777676) free upgrade for existing founders. Its patch notes: paid Founders have their Founder's Pack upgraded to the
// next level with all of that pack's rewards, and Ultimate Edition owners get the Metal Team Leader Pack and 8,000 V-Bucks. The first
// time an account is loaded for a client or match server of 13.20 or later (not for a purchase page, code or prize), the edition it
// owns goes up by one, with the quests of that build's data (setFoundersEdition). An account that owns none then is settled as well,
// so an edition it gets later isn't raised.
// 🟡 Whose edition counts as owned: Core's default gives everyone the Standard Edition and nothing more, so a higher one was bought
// or given to that account and counts, whether from the Store tab (Super Deluxe and Limited, the only ones it sells and records, in
// in_app_purchases), a redeem code or the admin panel. A Standard Edition counts only if the account had it before the default came
// by (standardOwned, or no foundersMigration); one that Core's default gave doesn't.
export const founderUpgradeMigration = "founderUpgrade1320";
export const founderUpgradeVBucks = 8000;
function ownedEdition(profile) {
  const edition = foundersEditionOf(profile);
  const fromDefault = (profile.coreMigrations ?? []).includes(foundersMigration) && !profile.coreFounders?.standardOwned;
  return edition === 1 && fromDefault ? 0 : edition;
}

// Limited's upgrade follows its hero bundle choice, so it waits until that is claimed (setFoundersEdition would take the unclaimed
// choice away) and for as long as Core can't tell which class it was.
function awaitsHeroBundle(profile) {
  const chooseId = foundersEditionOf(profile) === limited ? findQuestItem(profile, chooseHeroBundle) : null;
  return Boolean(chooseId) && (profile.items[chooseId].attributes.quest_state !== "Claimed" || !chosenHeroBundle(profile));
}

// Accounts whose upgrade setFoundersEdition refused since the backend started: tried again after a restart, not on every load.
const refusedUpgrades = new Set();

export const founderUpgradeNeedsSetUp = (profile) => Number(currentBuild()) >= packSeriesBuild && !isOnTheServer()
  && !(profile.coreMigrations ?? []).includes(founderUpgradeMigration)
  && !refusedUpgrades.has(profile.accountId)
  && !(profile.coreFounders?.upgradeFrom === limited && awaitsHeroBundle(profile));

// Once per account: the note is saved in the same write of profile0 as what it gives (json-file.js writeJson).
export function setUpFounderUpgrade(session) {
  const { profile } = session.profile("profile0");
  if (!founderUpgradeNeedsSetUp(profile)) return;
  // The edition it had when first seen, which an upgrade that waited still starts from.
  const from = profile.coreFounders?.upgradeFrom ?? ownedEdition(profile);
  if (from > 0) profile.coreFounders = { ...profile.coreFounders, upgradeFrom: from };
  const name = foundersEditions[from - 1]?.name;
  if (from === limited && awaitsHeroBundle(profile)) {
    log("Profiles", `${session.accountId}: 13.20's founder upgrade from ${name} waits for its hero bundle choice`);
    return;
  }
  let granted = [];
  if (from === ultimate) {
    granted = [...givePackSeriesPack(session, metalTeamLeaderPackQuest), ...grant(session, "Currency:mtxgiveaway", founderUpgradeVBucks)]
      .map(({ templateId, quantity }) => `${quantity} ${templateId}`);
  } else if (from > 0 && foundersEditionOf(profile) === from) {
    const result = setFoundersEdition(session, from + 1);
    // It refuses before it changes anything. This runs while the profile loads, so the load goes on without the upgrade, which
    // stays due (no founderUpgradeMigration).
    if (result.error) {
      refusedUpgrades.add(session.accountId);
      log("Profiles", `${session.accountId}: 13.20's founder upgrade from ${name} gave nothing: ${result.error}`);
      return;
    }
    granted = result.granted;
  }
  profile.coreMigrations = [...(profile.coreMigrations ?? []), founderUpgradeMigration];
  if (granted.length) log("Profiles", `${session.accountId}: 13.20's founder upgrade from ${name} gave ${granted.join(", ")}`);
}
