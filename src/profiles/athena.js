import crypto from "node:crypto";
import { inBuild } from "../builds/context.js";
import { McpError } from "../errors.js";
import { activeEventFlags, lteWinterfest } from "../events/events.js";
import { highStakesFlagsNow } from "../events/highstakes.js";
import { fourteenDaysFlagsNow } from "../events/fourteendays.js";
import { iceStormFlagsNow } from "../events/icestorm.js";
import { showtimeFlagsNow } from "../events/festivus.js";
import { overtimeFlagsNow } from "../events/overtime.js";
import { highStakes2019FlagsNow } from "../events/highstakes2019.js";
import { buccaneersBountyFlagsNow } from "../events/buccaneersbounty.js";
import { airRoyaleFlagsNow } from "../events/airroyale.js";
import { endgameFlagsNow } from "../events/endgame.js";
import { wicksBountyFlagsNow } from "../events/wicksbounty.js";
import { downtownDropFlagsNow } from "../events/downtowndrop.js";
import { hordeRushFlagsNow } from "../events/horderush.js";
import { fourteenDaysSummerFlagsNow } from "../events/fourteendayssummer.js";
import { extraCreditFlagsNow } from "../events/extracredit.js";
import { overtime941FlagsNow } from "../events/overtime941.js";
import { birthday941FlagsNow } from "../events/birthday941.js";
import { birthday1420FlagsNow, giveBirthdayEmote } from "../events/birthday1420.js";
import { legendaryQuestFlagsNow } from "../events/legendaryquests.js";
import { midasRevengeFlagsNow } from "../events/midasrevenge.js";
import { events1510FlagsNow } from "../events/snowdown.js";
import { spireQuestFlagsNow } from "../events/update1610.js";
import { fortnitemares2019FlagsNow } from "../events/fortnitemares2019.js";
import { galileoChallengesFlagsNow } from "../events/galileo2019.js";
import { winterfestFlagsNow } from "../events/winterfest2019.js";
import { loveAndWarFlagsNow } from "../events/loveandwar.js";
import { spyGamesFlagsNow } from "../events/spygames.js";
import { oroFlagsNow } from "../events/oro.js";
import { astronomicalChallengesFlagsNow } from "../events/astronomical.js";
import { stormTheAgencyFlagsNow } from "../events/stormtheagency.js";
import { grantRewardGraph, purchaseRewardGraph, settleRewardGraphColours, settleRewardGraphs } from "./rewardgraphs.js";
import { blackMonday1031FlagsNow, mystery1030FlagsNow, mysterySchedule, overtime1040FlagsNow, pandora1020FlagsNow, urgentMissionsFlagsNow,
  zoneWars1040FlagsNow } from "../events/seasonx.js";
import { birthdayChallengeFlagsNow } from "../events/birthday2018.js";
import { athenaEventQuestsOf } from "../events/fiftyfifty.js";
import { grantMakeGoodCosmetics } from "../events/makegood2018.js";
import { impossibleEscapeFlagsNow } from "../events/update1640.js";
import { allPlaylistFirstWinRewards, eventTagOfPlaylist, ltmPlaylistTag, playlistFirstWinRewards } from "../events/ltms.js";
import { currentBuild } from "../builds/context.js";
import { athenaBattlePassDailyIds, athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaCreativePlaytimeIds, athenaDailyIds, athenaObjectiveStat, athenaSeason, athenaVariantTokens, dailyWeight,
  getAthenaQuest, heldItemsOf, isHeldCountedItem, isSeasonDaily, isStyleQuest, seasonDailyIds, seasonLevels, splitOffBackpacks } from "../gamedata/athena.js";
import { bannerIds, bannerTemplateId } from "../gamedata/banners.js";
import { builtInEmotesOf, isBuiltInEmote } from "../gamedata/builtinemotes.js";
import { getQuest, objectivesNeeded } from "../gamedata/quests.js";
import { dataBuilds } from "../gamedata/read.js";
import { isRedirectTarget } from "../gamedata/templates.js";
import { log } from "../log.js";
import { seasonMoment } from "../store/itemshop.js";
import { placements } from "../stats/store.js";
import { defaultBanner } from "./defaults.js";
import { battlePassGiftBox, giveGiftBox, giftBoxProfile, heldGiftBoxes, makeGoodGiftBox, moveAthenaGiftBoxes, newCollectionItemText, showsVictoryRoyaleGiftBox,
  victoryRoyaleGiftBox } from "./giftboxes.js";
import { cosmeticLockerNeedsSettling, settleCosmeticLocker } from "./cosmeticlocker.js";
import { playerPerksNeedSettling, settlePlayerPerks } from "./playerperks.js";
import { findItem, heldTemplates } from "./items.js";
import { earnedBesides, forgetOrigin, noteEarned } from "./origins.js";
import { grant } from "./progress.js";
import { announcesVariantToken, applyHeldVariantTokens, applyVariantUpdates, defaultVariants, grantDefaultVariants, grantMissingVariantTokens, grantPanelVariantToken,
  grantVariantToken, heldVariantTokenItem, holdEarnedVariantTokens, itemsMissingVariants, missingVariantTokens, ownsTokenStyle, takeBackVariantToken, takeStyles,
  unheldVariantTokens, variantTokenGiftBox } from "./variants.js";
import { ownedStyleSchedule, brokenChallengeOf, completeBrokenChallenges, countBundleQuest, grantLinkedQuest, grantChallengeSchedule as grantSchedule, inUnfinishedWeek, originalOwnerStyles, originalOwnerTokens,
  challengeSeasonBegin, recordCareerQuest, scheduleCleanedUp, settleChallengeSchedules, settleCompletedSchedules, settleOriginalOwnerStyles, settleStyleSchedules, grantRewardBundle, takeBackSchedule } from "./challenges.js";
import { accountLevelOf, addBookXp, giveSeasonReward, givenVariantTokens, grantAccessToken, isBattleStars, itemSeason, namesAthenaBuild, profileSeason, seasonNeedsSwitch,
  seasonNumber, settleFreeBattlePassToken, settleSeasonPromise, settleSeasonRewards, settleWinStats, switchSeason, winStatsNeedSettling } from "./seasons.js";
import { mapDiscoveryQuests, settleMapDiscovery } from "./mapdiscovery.js";
import { questRarityOf } from "./questrarity.js";

// Battle Royale's profile from 1.8, athena (UFortMcpProfileAthena, a quest profile): its cosmetics, the loadout the
// locker equips, the banner, the season level and the daily challenges.

// The locker's slots (EAthenaCustomizationCategory, in its order) -> the item type a slot takes and the stat the
// loadout reads it from (1.8's sub_41B610: the item id in favorite_<slot>, "" for the slot's default). The loadout has
// no consumable emote; Core keeps one equipped there all the same (🟡).
const slots = {
  Glider: ["AthenaGlider", "favorite_glider"],
  Pickaxe: ["AthenaPickaxe", "favorite_pickaxe"],
  Hat: ["AthenaHat", "favorite_hat"],
  Backpack: ["AthenaBackpack", "favorite_backpack"],
  Character: ["AthenaCharacter", "favorite_character"],
  LoadingScreen: ["AthenaLoadingScreen", "favorite_loadingscreen"],
  BattleBus: ["AthenaBattleBus", "favorite_battlebus"],
  Dance: ["AthenaDance", "favorite_dance"],
  ConsumableEmote: ["AthenaConsumableEmote", "favorite_consumableemote"],
  VictoryPose: ["AthenaVictoryPose", "favorite_victorypose"],
  // 3.0's (CL-3901517) contrails (EAthenaCustomizationCategory::SkyDiveContrail, favorite_skydivecontrail).
  SkyDiveContrail: ["AthenaSkyDiveContrail", "favorite_skydivecontrail"],
  // 6.00's (CL-4402180) lobby music (EAthenaCustomizationCategory::MusicPack, AthenaMusicPack:*, favorite_musicpack:
  // Update v6.00's "Players will now have an option in the Locker to select their preferred music choice"). Its pets are
  // back blings (AthenaBackpack:PetCarrier_*, UAthenaPetCarrierItemDefinition), so they go in the Backpack slot.
  MusicPack: ["AthenaMusicPack", "favorite_musicpack"],
  // 7.00's (CL-4629139) Wraps (EAthenaCustomizationCategory::ItemWrap, AthenaItemWrap:*, favorite_itemwraps: wrapSlots below).
  ItemWrap: ["AthenaItemWrap", "favorite_itemwraps"]
};
const slotOrder = ["None", ...Object.keys(slots)];

// The slots whose "" the game doesn't fill in: an empty glider reaches clients as a null CustomizationLoadout glider,
// and their pawn's parachute setup (1.8's sub_43D4A0, reading the glider's mesh) crashed the game on loading into a
// match (Core-Backend #74). They hold the build's default item instead, as Epic's accounts did.
const slotDefaults = { Glider: "AthenaGlider:DefaultGlider", Pickaxe: "AthenaPickaxe:DefaultPickaxe" };

// A slot's default item in this profile (its id, as the profile spells it), if the build has one.
function defaultItemId(profile, slot) {
  const templateId = slotDefaults[slot];
  return templateId ? Object.keys(profile.items).find((id) => id.toLowerCase() === templateId.toLowerCase()) ?? "" : "";
}

const emptyDefaultSlots = (profile) => Object.keys(slotDefaults)
  .filter((slot) => !profile.stats.attributes[slots[slot][1]] && defaultItemId(profile, slot));

// The enum comes as its name; its full name or its value are taken too. The wrap slots are only a build's with wraps.
function slotOf(value) {
  const name = typeof value === "number" ? slotOrder[value] : String(value ?? "").split("::").pop();
  return Object.keys(slots).find((slot) => slot.toLowerCase() === name?.toLowerCase() && (slot !== "ItemWrap" || hasWrapSlots()));
}

const typeOf = (templateId) => templateId.split(":")[0].toLowerCase();

// What the locker holds (Core-Backend #77): each cosmetic under its template id as item id, as Epic's athena profiles
// kept them. A new account starts with the build's starter cosmetics; the rest are bought in the item shop
// (store/itemshop.js), earned (season level chase rewards, victory umbrellas) or, when the host turns giveAllCosmetics on
// (config.json), all given at once.
// The starters: the default glider and pickaxe the empty slots hold (above); AthenaGameData's FallbackDance
// (EID_DanceMoves); the default loading screen and battle bus; and for an account that owns Save the World (a founder,
// settings.ownsSaveTheWorld, profiles/founders.js) the Founder's Glider in place of the Glider, as 1.7.2's winners answer
// had a founder_glider type for founders (services/fortnite/battleroyale.js), which 1.8 made this item (Core-Backend
// #84). The default glider stays everyone's: it is what an empty glider slot holds.
const starters = ["AthenaGlider:defaultglider", "AthenaPickaxe:defaultpickaxe", "AthenaDance:eid_dancemoves",
  "AthenaLoadingScreen:lsid_defaultbg", "AthenaBattleBus:bbid_defaultbus"];
// From 5.10 (CL-4225813) a founder's locker also holds Warpaint and Rose Team Leader and their back blings (Update v5.10:
// "Added cosmetic items for Battle Royale to all Founder's Packs. All current and new founders have been granted the
// following: Warpaint Outfit, Warpaint Backbling, Rose Team Leader Outfit, Rose Team Leader Backbling"; CID_095 and CID_096
// _Founder, BID_032_FounderMale "Pursuit" and BID_033_FounderFemale "Skirmish", in every build's data from 3.2, sold nowhere).
const founderCosmeticsBuild = 4225813;
const founderStarters510 = ["AthenaCharacter:cid_095_athena_commando_m_founder", "AthenaCharacter:cid_096_athena_commando_f_founder",
  "AthenaBackpack:bid_032_foundermale", "AthenaBackpack:bid_033_founderfemale"];
// From 10.00 (CL-7658179, CL-7704164; Core-Backend #573) a founder's locker also holds Ride the Pony: 10.00's
// FoundersQuest_GetRewards_0_1 adds AthenaDance:EID_RideThePony_Athena (and the Founder's Glider) to its rewards, which
// 9.41's (CL-7609292) lacks, and Epic's Save the World locker blog of 31 July 2019 offered it to anyone without it who
// became a founder. Read from the build's own founders quest, so every build from 10.00 has it and none before.
const rideThePony = "AthenaDance:eid_ridethepony_athena";
const standardFoundersQuest = "foundersquest_getrewards_0_1";
const foundersQuestGivesRideThePony = () => (getQuest(standardFoundersQuest)?.rewards ?? [])
  .some(({ templateId }) => sameId(templateId, rideThePony));
const founderStarterIds = () => ["AthenaGlider:founderglider", ...(Number(currentBuild()) >= founderCosmeticsBuild ? founderStarters510 : []),
  ...(foundersQuestGivesRideThePony() ? [rideThePony] : [])];
const ownsSaveTheWorld = (accountId, settings = {}) => settings.ownsSaveTheWorld?.(accountId) === true;

// Cosmetics in the game data that are never locker items:
// - AthenaGameData's RandomCharacters, CID_001-008 (the "Recruit" outfits): an empty character slot plays one of them at
//   random, and they're never items one can pick (Core-Backend #77). A character slot holding one goes back to "".
// - Duo_Umbrella ("Duo Victory Umbrella.") and Squad_Umbrella ("Squad Victory Umbrella."), Core-Backend #84: Epic never
//   gave them, every win in every mode gave The Umbrella (Solo_Umbrella, below), and later builds' paks dropped both
//   assets (the report; 1.8 is the last build Core has). 1.8's still have their descriptions unlocalized (no text
//   namespace, where Solo_Umbrella's has its package's). A glider slot holding one goes back to the default glider.
// - What the data shows Epic never gave (Core-Backend #161), in any build's data (neverGiven, below).
// A locker that holds one loses it; nothing gives one.
const randomCharacters = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `AthenaCharacter:cid_00${n}_athena_commando_${n <= 4 ? "f" : "m"}_default`);
const unusedUmbrellas = ["AthenaGlider:duo_umbrella", "AthenaGlider:squad_umbrella"];
// - 6.00's MusicPack_000_Default (its display name still "TBD"): the lobby music an empty music slot plays, which no tier,
//   offer or quest gives.
const defaultMusicPack = "AthenaMusicPack:musicpack_000_default";
const notLockerItems = [...randomCharacters, ...unusedUmbrellas, defaultMusicPack];

// The cosmetics whose definition says they were never anyone's (Core-Backend #161):
// - a consumable emote (AthenaConsumableEmoteItemDefinition): an item with a count that playing it uses up, not a
//   cosmetic. The only one, Cert's EID_GunShow ("GUN SHOW"), is in every build's data and was never given; 1.11's and
//   2.1's emote wheel shows a held one in its own slot, as "GUN SHOW (x1)".
// - a placeholder (its display name "Placeholder"): 1.11's and 2.1's Emoji_Placeholder, the stand-in emoticon.
// - one the game never saves to a profile (bNeverPersisted, the data's neverPersisted): 11.00's synced emotes' halves,
//   EID_HiFive_Sync and _SyncOwned, EID_GoatDance_Sync and _Sync_Owned, which the owned emote's GAB_GroupEmoteRequest
//   plays on both players once a partner joins (CoreV2's AFortPlayerPawn::PlayGroupEmote); the locker holds only
//   EID_HiFive and EID_GoatDance. 11.11 (CL-10082788) has five outfits' built-in emotes so too (EID_LasagnaFlex, _MechPeely,
//   _PeelyBones, _SuckerPunch, _SwitchTheWitch), which the earlier builds' data keeps in the locker: they stay locker items, and
//   11.11 alone is neither given nor sent them (lockerCosmetics, gamedata/templates.js).
const neverGiven = (cosmetic) => cosmetic?.class === "AthenaConsumableEmoteItemDefinition"
  || String(cosmetic?.name ?? "").trim().toLowerCase() === "placeholder";
// Their template ids in any build's data, lower-cased: a profile is shared by every build. Never persisted only from 11.11 on
// (builtInEmotesBuild) is a built-in emote the builds before it keep in the locker. Made on first use.
const builtInEmotesBuild = 10082788;
let neverGivenIds;
const neverGivenTemplate = (templateId) => {
  if (!neverGivenIds) {
    const persisted = new Set();
    neverGivenIds = new Set();
    for (const build of dataBuilds) {
      for (const [templateId, cosmetic] of inBuild(build, () => Object.entries(athenaCosmetics()))) {
        const id = templateId.toLowerCase();
        if (neverGiven(cosmetic) || (cosmetic?.neverPersisted && !(Number(build) >= builtInEmotesBuild && persisted.has(id)))) neverGivenIds.add(id);
        else persisted.add(id);
      }
    }
  }
  return neverGivenIds.has(String(templateId).toLowerCase());
};
// Locker items the shop never sold (Core-Backend #95): the tiered umbrellas and the preseason gliders.
const notShopGliders = ["AthenaGlider:umbrella_bronze", "AthenaGlider:umbrella_silver", "AthenaGlider:umbrella_gold",
  "AthenaGlider:umbrella_platinum", "AthenaGlider:preseasonglider", "AthenaGlider:preseasonglider_elite"];
// The contrail an empty slot plays (3.0's data on): no name or icon, and Cosmetics.Source.DefaultItem in 11.01's asset.
const defaultContrail = "AthenaSkyDiveContrail:defaultcontrail";
// What no shop can sell, the host's own custom one included (store/itemshop.js, CoreV2 #902): the starters, which every
// locker holds (setUpAthena), the default contrail, and 11.00's "Recruit" outfits (CID_556 to _563, RebirthDefaultA to D),
// Chapter 2's stand-ins for an empty character slot as CID_001 to _008 were Chapter 1's.
export const isStockCosmetic = (templateId) => [...starters, defaultContrail].some((id) => sameId(id, String(templateId)))
  || /_rebirthdefault[a-z]$/i.test(String(templateId));
// - The locker's Random entries (CID_Random, BID_Random, Glider_Random, Pickaxe_Random, LSID_Random, Trails_Random; 3.5.1's
//   data on): the client makes its own local item for each (CoreV2 #306). A profile item of one crashed 4.1 on loading
//   into a match: the client's sub_A515B0 walks UFortGameData::RandomItemPickers, sub_DFE810 returns null for a picker
//   the profile already holds as an item, and it reads +0x98 of that null (at +0xA5161C, CoreV2 #298). The full locker
//   gave them. A locker that holds one loses the item; a slot holding the id keeps it (the Random entry, #278).
const isRandomSelectorId = (templateId) => /^athena[a-z]+:[a-z]+_random$/i.test(String(templateId ?? ""));
const isLockerItem = (templateId) => !notLockerItems.some((id) => id.toLowerCase() === String(templateId).toLowerCase())
  && !neverGivenTemplate(templateId) && !isRandomSelectorId(templateId);
const heldNonLockerItems = (profile) => Object.entries(profile.items)
  .filter(([, item]) => !isLockerItem(item.templateId) && !builtInEmotes(profile)[item.templateId.toLowerCase()]).map(([itemId]) => itemId);
// The build's locker cosmetics, as its game data spells them.
// A redirect's new id (gamedata/templates.js assetIdRedirects: 7.30's Jumpshot and Triple Threat) isn't one of them: the
// old id, which the earlier builds' data has, is the same outfit there.
export const lockerCosmetics = () => Object.keys(athenaCosmetics())
  .filter((id) => isLockerItem(id) && !athenaCosmetics()[id]?.neverPersisted && !isRedirectTarget(id));

// The build's template id for one of its cosmetics, as its game data spells it; undefined if it has none.
function cosmeticId(templateId) {
  const wanted = String(templateId).toLowerCase();
  return Object.keys(athenaCosmetics()).find((id) => id.toLowerCase() === wanted);
}

// The build's template id for one of its locker cosmetics; undefined if its data has none or it is never a locker item.
export function lockerCosmeticId(templateId) {
  const id = cosmeticId(templateId);
  return id && isLockerItem(id) && !athenaCosmetics()[id]?.neverPersisted ? id : undefined;
}

// What the admin panel gives by hand (Core-Backend #624): the locker cosmetics and the built-in emotes, which no shop, pass or full
// locker has. The list is the switch's (gamedata/builtinemotes.js).
const isGivenBuiltInEmote = (id) => Boolean(athenaCosmetics()[id]?.neverPersisted) && isBuiltInEmote(id);
export const giveableCosmetics = () => [...lockerCosmetics(), ...Object.keys(athenaCosmetics()).filter(isGivenBuiltInEmote)];
export function giveableCosmeticId(templateId) {
  const id = cosmeticId(templateId);
  return id && isGivenBuiltInEmote(id) ? id : lockerCosmeticId(templateId);
}

// The account's starters; without an account, everyone's and the founders' alike.
const starterIds = (profile, settings) => [...starters, ...(!profile || ownsSaveTheWorld(profile.accountId, settings) ? founderStarterIds() : [])]
  .map(cosmeticId).filter(Boolean);
const sameId = (a, b) => a.toLowerCase() === b.toLowerCase();
const migrated = (profile, name) => (profile.coreMigrations ?? []).includes(name);

// The victory umbrellas (Core-Backend #84, #157): a win in a main mode (solo, duo or squad, stats/store.js isMainPlaylist;
// or a playlist in a default's place, events/ltms.js takesDefaultsPlace; not another limited-time playlist) gives The Umbrella (Solo_Umbrella, "The fabled victory umbrella."), for an account's first
// win in any season, and a first win in a season from Season 2 gives that season's own umbrella too: Season 2's Snowflake
// (Umbrella_Snowflake, in 1.11's and 2.1's data). Season 1 has none beyond The Umbrella, and a season's umbrella isn't
// earned in another season. An account that owns Save the World also gets the Founder's Umbrella ("Founder's exclusive!")
// for a win in any season. 1.7.2's winners answer has one glider a player: "founder_umbrella" for such an account's win,
// "umbrella" for anyone else's (services/fortnite/battleroyale.js, umbrellaTypeOf); the locker's umbrellas come the next
// time the account's athena profile loads. 1.8 has no winners question (none of 1.7.2's battleroyale/winners or recordwin
// strings are left): its umbrella is a glider item the locker equips. An umbrella already in a locker stays.
const victoryUmbrella = "AthenaGlider:solo_umbrella";
// From Season 3 a season's own is its AthenaSeason<n> SeasonFirstWinRewards (gamedata season.firstWinRewards), from
// every build's data: Season 3's Paper Parasol (Umbrella_PaperParasol), Season 4's Umbrella_Season_04 ("Wet Paint"),
// Season 5's Umbrella_Season_05, Season 6's Umbrella_Season_06 ("Webrella"), Season 7's Umbrella_Season_07
// ("Snowfall"), Season 8's Umbrella_Season_08 (8.00's to 8.30's AthenaSeason8), and so on for every season Core has a
// build of. Season 2's AthenaSeason2 has no SeasonFirstWinRewards; its Snowflake was given by name.
const season2VictoryUmbrella = "AthenaGlider:umbrella_snowflake";
let firstWinRewardsBySeason;
const seasonVictoryUmbrellas = () => {
  if (!firstWinRewardsBySeason) {
    firstWinRewardsBySeason = new Map([[2, [season2VictoryUmbrella]]]);
    for (const build of dataBuilds) inBuild(build, () => {
      const season = athenaSeason();
      const rewards = (season?.firstWinRewards ?? []).map((reward) => reward?.templateId)
        .filter((templateId) => typeof templateId === "string" && templateId.toLowerCase().startsWith("athena"));
      if (!season?.seasonNumber || !rewards.length) return;
      const known = firstWinRewardsBySeason.get(season.seasonNumber) ?? [];
      firstWinRewardsBySeason.set(season.seasonNumber, [...known, ...rewards.filter((id) => !known.some((other) => sameId(other, id)))]);
    });
  }
  return firstWinRewardsBySeason;
};
const founderVictoryUmbrella = "AthenaGlider:founderumbrella";
const victoryUmbrellas = () => [victoryUmbrella, ...[...seasonVictoryUmbrellas().values()].flat(), founderVictoryUmbrella];
const victoryUmbrellasOf = (accountId, settings, season) => [victoryUmbrella, ...(seasonVictoryUmbrellas().get(Number(season)) ?? []),
  ownsSaveTheWorld(accountId, settings) ? founderVictoryUmbrella : undefined].filter(Boolean);

// Non-shop items: cosmetics that are given at start, earned in-game (season chase rewards, victory umbrellas),
// or never locker items (Recruit defaults, unused umbrellas). They are never sold in the item shop (Core-Backend #69).
export const chaseRewardIds = () => seasonLevels().filter((entry) => entry.chaseReward).map((entry) => entry.chaseReward);

// The Battle Pass's cosmetics (from 1.11's Season 2, profiles/seasons.js): earned, never sold, in every season's shop
// (Core-Backend #222). Every season's, from every build's data (a 3.1 shop must not sell Season 2's Black Knight, which
// 3.1's data still has but whose AthenaSeason3 no longer lists): the season's tier rewards, free and paid
// (BookXpScheduleFree / BookXpSchedulePaid), its level rewards (SeasonXpScheduleFree), its first-win rewards and its
// challenge bundles' completion rewards (3.0's s3_tier_100_questbundle gives High Octane). Made on first use.
let battlePassIds;
const seasonCosmetics = () => {
  const season = athenaSeason();
  const bundles = Object.values(athenaChallengeBundles() ?? {}).map((bundle) => ({ rewards: bundle.completionRewards ?? [] }));
  return [...(season?.bookFreeRewards ?? []), ...(season?.bookPaidRewards ?? []), ...(season?.seasonRewards ?? []),
    { rewards: season?.firstWinRewards ?? [] }, ...bundles]
    .flatMap(({ rewards }) => (rewards ?? []).map((reward) => reward?.templateId)).filter((templateId) => typeof templateId === "string")
    .filter((templateId) => templateId.toLowerCase().startsWith("athena"));
};
export const battlePassCosmeticIds = () => {
  battlePassIds ??= [...new Map(dataBuilds.flatMap((build) => inBuild(build, seasonCosmetics))
    .map((templateId) => [templateId.toLowerCase(), templateId])).values()];
  return battlePassIds;
};

export const nonShopCosmeticIds = () => [
  ...starters,
  ...battlePassCosmeticIds(),
  "AthenaGlider:founderglider", ...founderStarters510, ponyUp,
  ...chaseRewardIds(),
  ...victoryUmbrellas(),
  ...unusedUmbrellas,
  ...allPlaylistFirstWinRewards(),
  ...notShopGliders,
  defaultContrail,
  ...randomCharacters
];

export const isNonShopCosmetic = (templateId) => typeof templateId === "string"
  && nonShopCosmeticIds().some((id) => sameId(id, templateId));

// The cosmetics the player has earned: the chase rewards of the season levels reached and, for each season with a
// recorded win in solo, duo or squad (settings.wonSeasons, the stats: 1.7.2's recordwin; 1.8's own wins give theirs when
// the gameserver reports them, services/fortnite/battleroyale.js), the victory umbrellas a win in that season gives.
function earnedCosmetics(profile, settings) {
  const level = profile.stats.attributes.level ?? 1;
  const rewards = seasonLevels().filter((entry) => entry.level <= level && entry.chaseReward).map((entry) => entry.chaseReward);
  const umbrellas = (settings.wonSeasons?.(profile.accountId) ?? []).flatMap((season) => victoryUmbrellasOf(profile.accountId, settings, season));
  const ofModes = (settings.wonPlaylists?.(profile.accountId) ?? []).flatMap(playlistFirstWinRewards);
  return [...new Set([...rewards, ...umbrellas, ...ofModes].map(cosmeticId).filter(Boolean))];
}

// profile.coreBlanketCosmetics (Core's, never sent to the client) lists what giveAllCosmetics put in the locker that the
// player hasn't bought or earned since; with the setting off they leave it. Profiles made before #77, when every account
// got every cosmetic, had nothing to buy or earn them with (the item shop came with #77, and earned cosmetics were already
// held), so everything they held beyond the starters counts as that blanket grant and goes, apart from what the player
// had earned by then (the level 25 Mako, the umbrellas of recorded wins): once, migration athenaLocker.
const blanket = (profile) => profile.coreBlanketCosmetics ?? [];
function missing(profile, templateIds) {
  const held = heldTemplates(profile);
  return templateIds.filter((templateId) => !held.has(templateId.toLowerCase()));
}

// The back blings 3.0 split off outfits the locker holds (Core-Backend #203, gamedata/athena.js splitOffBackpacks), which
// Epic gave the outfits' owners: those the locker lacks. However the outfit came (bought on an older build too).
const missingSplitBackpacks = (profile) => missing(profile, [...new Set(Object.values(profile.items)
  .filter((item) => typeOf(item.templateId) === "athenacharacter")
  .flatMap((item) => splitOffBackpacks(item.templateId)))]);

// Season 3's Twitch Prime pack (Core-Backend #229, the admin panel's setting twitchPrimePack): Twitch Prime Pack #1's Sub
// Commander outfit and Slipstream glider, given on a Season 3 build (3.0 and later) when the host turns it on. Its four
// sprays (#1, the fuzzball, the llama and the skull) aren't in 3.0's or 3.1's paks (no SPID assets), so they are left
// out. Given if missing, and not taken back when the setting goes off. [] when it is off or the build isn't Season 3's.
const twitchPrimePack = ["AthenaCharacter:cid_085_athena_commando_m_twitch", "AthenaGlider:glider_id_018_twitch"];
export const twitchPrimeCosmetics = (settings = {}) => namesAthenaBuild() && seasonNumber() === 3 && settings.twitchPrimePack?.() === true
  ? twitchPrimePack.map(cosmeticId).filter(Boolean) : [];

// Support-A-Creator's Twitch Prime packs (Core-Backend #349, the admin panel's creatorTwitchPrimePacks, on by default):
// an account whose creator code is enabled is given Twitch Prime Pack #1 (Havoc, Sub Commander, Backup Plan, Slipstream,
// Instigator) and Pack #2 (Trailblazer, True North, Tenderizer, Freestylin'), as far as the build's cosmetics have them:
// 3.0's paks hold Havoc, Sub Commander and its back bling, and the Slipstream; Instigator comes with 3.5; all nine from 4.0
// (the game data's names). Given if missing, and kept when the code is disabled. [] for anyone else.
const creatorTwitchPrimePacks = [
  "AthenaCharacter:CID_089_Athena_Commando_M_RetroGrey", "AthenaCharacter:CID_085_Athena_Commando_M_Twitch",
  "AthenaBackpack:BID_029_RetroGrey", "AthenaGlider:Glider_ID_018_Twitch", "AthenaPickaxe:Pickaxe_ID_039_TacticalBlack",
  "AthenaCharacter:CID_114_Athena_Commando_F_TacticalWoodland", "AthenaBackpack:BID_049_TacticalWoodland",
  "AthenaPickaxe:Pickaxe_ID_044_TacticalUrbanHammer", "AthenaDance:EID_HipHop01"
];
export const creatorPackCosmetics = (profile, settings = {}) => namesAthenaBuild() && settings.creatorTwitchPrimePacks?.(profile.accountId) === true
  ? creatorTwitchPrimePacks.map(cosmeticId).filter(Boolean) : [];

// Pony Up (Core-Backend #573): Season X's AthenaDance:EID_RideThePonyTwo ("Pony Up", in the data from 10.00, CL-7704164;
// 9.41's has none) went to the players who had earned Ride the Pony (EID_RideThePony_Athena), Season 2's Battle Pass
// emote, which until then nothing else gave; Epic's 10.00 founders got Ride the Pony instead (founderStarterIds above)
// and not Pony Up. Checked once, the first time the athena profile is set up on a build whose data has Pony Up, before the
// founder's Ride the Pony is given, and noted (coreMigrations ponyUp, Core's, never sent), so a Ride the Pony a founder
// gets on 10.00 never brings Pony Up later. A Ride the Pony that only the full locker (giveAllCosmetics) put there doesn't
// count. The emote comes in Epic's own gift box, GiftBox:GB_MakeGood with Reward.GenericGift3's "A new item for your
// collection. Enjoy!" (profiles/giftboxes.js makeGoodGiftBox), in the data of every build that has Pony Up (10.00 on); a
// build that shows no gift boxes (none has Pony Up) keeps the locker grant alone.
const ponyUp = "AthenaDance:eid_ridetheponytwo";
const ponyUpMigration = "ponyUp";
const ponyUpNeedsSettling = (profile) => Boolean(cosmeticId(ponyUp)) && !migrated(profile, ponyUpMigration);
function settlePonyUp(session) {
  const { profile } = session.profile("athena");
  if (!ponyUpNeedsSettling(profile)) return;
  profile.coreMigrations = [...(profile.coreMigrations ?? []), ponyUpMigration];
  const earned = findItem(profile, rideThePony) && !blanket(profile).some((held) => sameId(held, rideThePony));
  const granted = earned ? grantCosmetic(session, ponyUp) : null;
  if (granted) giveGiftBox(session, makeGoodGiftBox, [granted], { assetString: newCollectionItemText });
}

// Built-in emotes with any outfit (Core-Backend #586, the admin panel's switch builtInEmotes, off by default): the emotes the
// outfits, pickaxes and pets an account owns bring (gamedata/builtinemotes.js) are in its locker too, so they go in an emote slot whatever is worn.
// Nothing else keeps them to the outfit: the locker takes any emote the account holds (lockerSlotItem), CoreV2's
// ServerPlayEmoteItem plays the emote it is asked for, and the client loads a profile's emote without asking for its
// bNeverPersisted (15.30 0x28FBDE0). Not seen in a client yet: that its locker lists one.
// profile.coreBuiltInEmotes (Core's, never sent): {<emote, lower-cased>: whether the locker got it from here}; false is one the
// account holds anyway, as a locker item of the builds before 11.11, which from 11.11 on is only sent while it is listed here
// (profiles/changes.js). They leave with the switch or the outfit, and are the builds' whose data has them. "given" is one the admin
// panel gave by itself (grantCosmetic's builtIn): it needs neither the switch nor the outfit, and stays until it is removed.
const builtInEmotes = (profile) => profile.coreBuiltInEmotes ?? {};
const lentBuiltInEmotes = (profile) => Object.keys(builtInEmotes(profile)).filter((id) => builtInEmotes(profile)[id] === true);
const ownedBuiltInEmotes = (profile, settings) => (settings.builtInEmotes?.() === true
  ? [...new Set(Object.values(profile.items).flatMap(({ templateId }) => builtInEmotesOf(templateId)))] : []);
const comingBuiltInEmotes = (profile, settings) => ownedBuiltInEmotes(profile, settings).filter((id) => !(Object.hasOwn(builtInEmotes(profile), id) && findItem(profile, id)) && cosmeticId(id));
function leavingBuiltInEmotes(profile, settings) {
  const listed = Object.keys(builtInEmotes(profile)).filter((id) => builtInEmotes(profile)[id] !== "given");
  if (!listed.length) return listed;
  const owned = ownedBuiltInEmotes(profile, settings);
  return listed.filter((id) => !owned.includes(id));
}
function settleBuiltInEmotes(tracker, settings) {
  const { profile } = tracker;
  if (!leavingBuiltInEmotes(profile, settings).length && !comingBuiltInEmotes(profile, settings).length) return;
  for (const id of leavingBuiltInEmotes(profile, settings)) {
    const itemId = profile.coreBuiltInEmotes[id] && findItem(profile, id);
    if (itemId) removeCosmetic(tracker, itemId);
    delete profile.coreBuiltInEmotes[id];
  }
  for (const id of comingBuiltInEmotes(profile, settings)) {
    const lent = !findItem(profile, id);
    if (lent) addCosmetic(tracker, cosmeticId(id), true);
    profile.coreBuiltInEmotes = { ...profile.coreBuiltInEmotes, [id]: lent };
  }
  if (profile.coreBuiltInEmotes && !Object.keys(profile.coreBuiltInEmotes).length) delete profile.coreBuiltInEmotes;
  tracker.noted = true;
}

export function athenaNeedsSetUp(profile, settings = {}) {
  return !migrated(profile, "athenaLocker") || !migrated(profile, freeStylesMigration) || ponyUpNeedsSettling(profile) || missing(profile, starterIds(profile, settings)).length > 0
    || missingSplitBackpacks(profile).length > 0
    || missing(profile, twitchPrimeCosmetics(settings)).length > 0
    || missing(profile, creatorPackCosmetics(profile, settings)).length > 0
    || missing(profile, earnedCosmetics(profile, settings)).length > 0
    || (settings.giveAllCosmetics ? missing(profile, lockerCosmetics()).length > 0 : blanket(profile).length > 0)
    || leavingBuiltInEmotes(profile, settings).length > 0 || comingBuiltInEmotes(profile, settings).length > 0
    || emptyDefaultSlots(profile).length > 0 || heldNonLockerItems(profile).length > 0
    || seasonNeedsSwitch(profile) || danceSlotsNeedSettling(profile) || randomSlotsNeedSettling(profile) || heldGiftBoxes(profile).length > 0
    || itemsMissingVariants(profile).length > 0 || missingVariantTokens(profile, givenVariantTokens(profile)).length > 0
    || missingVariantTokens(profile, originalOwnerTokens(profile)).length > 0 || cosmeticLockerNeedsSettling(profile)
    || unheldVariantTokens(profile, earnedVariantTokens(profile)).length > 0 || playerPerksNeedSettling(profile)
    || seasonLevelNeedsSettling(profile) || winStatsNeedSettling(profile, settings);
}

// The style tokens the challenges collected (Claimed) and the season's tiers reached have given, for their items
// (profiles/variants.js holdVariantToken, Core-Backend #516).
const earnedVariantTokens = (profile) => [...givenVariantTokens(profile), ...Object.values(profile.items)
  .filter((item) => item.attributes?.quest_state === "Claimed")
  .flatMap((item) => (athenaQuestOf(item)?.rewards ?? []).map(({ templateId }) => templateId))
  .filter((templateId) => typeOf(templateId) === "cosmeticvarianttoken")];

// A cosmetic with styles (4.0's Carbide and Omega, profiles/variants.js) comes with its variants at their defaults.
function addCosmetic(tracker, templateId, seen) {
  const variants = defaultVariants(templateId);
  tracker.addItem(templateId, { templateId, attributes: { level: 1, item_seen: seen ? 1 : 0, favorite: 0, ...(variants.length ? { variants } : {}) },
    quantity: 1 });
}

// A cosmetic the player now owns for good (bought or earned): added if the locker lacks it, and no longer the blanket
// grant's if that gave it. Returns the grant ({profileId, itemId, templateId, quantity}), or null when the player
// already had it or the build has no such locker cosmetic. force (the admin panel's give by id, Core-Backend #109) gives
// a template no build's data has as it is spelled; builtIn (the panel's too) gives a built-in emote by itself.
export function grantCosmetic(session, templateId, { force = false, builtIn = false } = {}) {
  const id = cosmeticId(templateId) ?? (force ? String(templateId) : undefined);
  if (builtIn && id && isGivenBuiltInEmote(id)) return grantBuiltInEmote(session, id);
  if (!id || !isLockerItem(id)) return null;
  const tracker = session.profile("athena");
  const { profile } = tracker;
  if (blanket(profile).some((held) => sameId(held, id))) profile.coreBlanketCosmetics = blanket(profile).filter((held) => !sameId(held, id));
  if (adminGranted(profile).some((held) => sameId(held, id))) profile.coreGrantedCosmetics = adminGranted(profile).filter((held) => !sameId(held, id));
  if (lentBuiltInEmotes(profile).includes(id.toLowerCase())) profile.coreBuiltInEmotes = { ...profile.coreBuiltInEmotes, [id.toLowerCase()]: false };
  if (findItem(profile, id)) {
    noteEarned(tracker, id);
    return null;
  }
  addCosmetic(tracker, id, false);
  log("Battle Royale", `${session.accountId} got ${id}`);
  // An outfit whose back bling 3.0 made an item of its own brings that back bling (Core-Backend #203).
  for (const backpack of splitOffBackpacks(id)) grantCosmetic(session, backpack);
  // Styles won before the cosmetic came (profiles/variants.js).
  applyHeldVariantTokens(session);
  return { profileId: "athena", itemId: id, templateId: id, quantity: 1 };
}

function grantBuiltInEmote(session, id) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const had = builtInEmotes(profile)[id.toLowerCase()] === "given" && findItem(profile, id);
  profile.coreBuiltInEmotes = { ...profile.coreBuiltInEmotes, [id.toLowerCase()]: "given" };
  tracker.noted = true;
  if (had) return null;
  if (!findItem(profile, id)) addCosmetic(tracker, id, false);
  log("Battle Royale", `${session.accountId} got ${id} from the admin panel`);
  return { profileId: "athena", itemId: id, templateId: id, quantity: 1 };
}

// An emote the player holds from a build that keeps it in the locker isn't theirs on one where it is built in, until it is listed.
export const holdsOnBuild = (profile, templateId) => !isGivenBuiltInEmote(cosmeticId(templateId)) || Boolean(profile && Object.hasOwn(builtInEmotes(profile), templateId.toLowerCase()));
export const ownsCosmetic = (session, templateId) => Boolean(findItem(session.profile("athena").profile, templateId)) && holdsOnBuild(session.profile("athena").profile, templateId);
// Whether the player's copy is only lent: giveAllCosmetics' or the admin panel's full locker's, which goes when they do.
export const isLentCosmetic = (profile, templateId) => [...blanket(profile), ...adminGranted(profile), ...lentBuiltInEmotes(profile)].some((held) => sameId(held, templateId));

// A slot holding an item that leaves the locker goes back to its default (the default glider and pickaxe, "" elsewhere:
// slotDefaults).
function removeCosmetic(tracker, itemId) {
  // Where it came from goes with it (profiles/origins.js): given again, it is a later copy. So do the full locker's
  // styles on it, which are no longer there to take back.
  const leaving = tracker.profile.items[itemId]?.templateId;
  if (leaving) {
    forgetOrigin(tracker.profile, leaving);
    if (adminStyles(tracker.profile).length) {
      tracker.profile.coreGrantedStyles = adminStyles(tracker.profile)
        .filter((tokenId) => !sameId(String(everyStyleToken().get(tokenId)?.cosmetic), leaving));
    }
  }
  tracker.removeItem(itemId);
  for (const [slot, [, stat]] of Object.entries(slots)) {
    const held = tracker.profile.stats.attributes[stat];
    if (Array.isArray(held)) {
      if (held.some((id) => sameId(String(id ?? ""), itemId))) tracker.setStat(stat, held.map((id) => (sameId(String(id ?? ""), itemId) ? "" : id)));
    } else if (sameId(String(held ?? ""), itemId)) tracker.setStat(stat, defaultItemId(tracker.profile, slot));
  }
  // 1.11's other five emote slots, waiting while a 1.8 to 1.10 build has the profile (settleDanceSlots), don't bring it back.
  const { profile } = tracker;
  if (Array.isArray(profile.coreDances)) profile.coreDances = profile.coreDances.map((id) => (sameId(String(id ?? ""), itemId) ? "" : id));
}

// A held item that is never a locker item leaves (removeCosmetic), but a Random entry's leaves the slots holding its id:
// that is the Random entry, which the client resolves without the item (#278, CoreV2 #306).
function removeNonLockerItem(tracker, itemId) {
  if (isRandomSelectorId(tracker.profile.items[itemId]?.templateId)) tracker.removeItem(itemId);
  else removeCosmetic(tracker, itemId);
}

// A purchase's cosmetic leaving the locker by its item id or template id (3.6's returns, store/refunds.js): whether it
// was there. One the player has earned since stays, as theirs without the purchase.
export function returnCosmeticItem(session, idOrTemplate) {
  const tracker = session.profile("athena");
  const itemId = tracker.profile.items[idOrTemplate] ? idOrTemplate : findItem(tracker.profile, idOrTemplate);
  if (!itemId) return false;
  const { templateId } = tracker.profile.items[itemId];
  if (earnedBesides(tracker.profile, templateId)) {
    forgetOrigin(tracker.profile, templateId);
    tracker.noted = true;
    return true;
  }
  removeCosmetic(tracker, itemId);
  return true;
}

// Why a cosmetic the panel would take out of a locker stays (Core-Backend #159): the starters and what the player has
// earned (season level rewards reached, victory umbrellas of recorded wins) are given back the next time the profile is
// set up, so taking them is refused. null for one that can go.
function keptCosmeticReason(profile, settings, templateId) {
  if (starterIds(profile, settings).some((id) => sameId(id, templateId))) return "a starter cosmetic every account is given back";
  if (Object.values(profile.items).some((item) => typeOf(item.templateId) === "athenacharacter"
    && splitOffBackpacks(item.templateId).some((id) => sameId(id, templateId)))) return "the back bling of an outfit the account owns";
  if (ownedBuiltInEmotes(profile, settings).some((id) => sameId(id, templateId))) return "a built-in emote of an outfit the account owns";
  if (!earnedCosmetics(profile, settings).some((id) => sameId(id, templateId))) return null;
  return chaseRewardIds().some((id) => sameId(id, templateId)) ? "a season level reward the account has reached" : "a victory umbrella of a recorded win";
}

// The admin panel's Remove selected (Core-Backend #159): a cosmetic leaves the locker, with what it held (its attributes
// and variants are the item's), and the slots showing it go back to their default as when the full locker is taken back
// (removeCosmetic). It is no longer the panel's or the blanket grant's to take back either. Returns { removed: true },
// { kept: reason } for one that would come back, or { removed: false } for one the account doesn't own.
export function removeLockerCosmetic(session, templateId) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const itemId = findItem(profile, templateId);
  if (!itemId) return { removed: false };
  const kept = keptCosmeticReason(profile, session.settings ?? {}, profile.items[itemId].templateId);
  if (kept) return { kept };
  removeCosmetic(tracker, itemId);
  profile.coreBlanketCosmetics = blanket(profile).filter((held) => !sameId(held, templateId));
  profile.coreGrantedCosmetics = adminGranted(profile).filter((held) => !sameId(held, templateId));
  if (profile.coreBuiltInEmotes) delete profile.coreBuiltInEmotes[templateId.toLowerCase()];
  log("Battle Royale", `${session.accountId} lost ${templateId} from the admin panel`);
  return { removed: true };
}

export function setUpAthena(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const { settings = {} } = session;
  if (!migrated(profile, "athenaLocker")) {
    const held = Object.values(profile.items).map((item) => item.templateId)
      .filter((templateId) => cosmeticId(templateId) && !starterIds().some((id) => sameId(id, templateId)));
    profile.coreBlanketCosmetics = [...new Set([...blanket(profile), ...held])];
    profile.coreMigrations = [...(profile.coreMigrations ?? []), "athenaLocker"];
  }
  // Before the starters, which give a founder Ride the Pony from 10.00.
  settlePonyUp(session);
  for (const templateId of missing(profile, starterIds(profile, settings))) addCosmetic(tracker, templateId, true);
  for (const templateId of earnedCosmetics(profile, settings)) grantCosmetic(session, templateId);
  for (const itemId of heldNonLockerItems(profile)) removeNonLockerItem(tracker, itemId);
  for (const templateId of missingSplitBackpacks(profile)) grantCosmetic(session, templateId);
  for (const templateId of twitchPrimeCosmetics(settings)) grantCosmetic(session, templateId);
  for (const templateId of creatorPackCosmetics(profile, settings)) grantCosmetic(session, templateId);
  if (settings.giveAllCosmetics) {
    const given = missing(profile, lockerCosmetics());
    for (const templateId of given) addCosmetic(tracker, templateId, true);
    profile.coreBlanketCosmetics = [...blanket(profile), ...given];
  } else if (blanket(profile).length) {
    log("Battle Royale", `${session.accountId}: ${blanket(profile).length} cosmetics given to everyone leave the locker`);
    for (const templateId of blanket(profile)) {
      const itemId = findItem(profile, templateId);
      if (itemId) removeCosmetic(tracker, itemId);
    }
    profile.coreBlanketCosmetics = [];
  }
  settleBuiltInEmotes(tracker, settings);
  for (const slot of emptyDefaultSlots(profile)) {
    tracker.setStat(slots[slot][1], defaultItemId(profile, slot));
  }
  if (seasonNeedsSwitch(profile)) switchSeason(session);
  if (seasonLevelNeedsSettling(profile)) settleSeasonLevel(session);
  settleWinStats(session);
  if (danceSlotsNeedSettling(profile)) settleDanceSlots(tracker);
  if (wrapSlotsNeedSettling(profile)) settleWrapSlots(tracker);
  if (randomSlotsNeedSettling(profile)) settleRandomSlots(tracker);
  settleFreeStyles(session);
  // The styles owned cosmetics come with, for items that lack them (profiles/variants.js, Core-Backend #259).
  grantDefaultVariants(session);
  // The styles of the season's tiers already reached (6.00's pets, Core-Backend #332), which went nowhere before.
  grantMissingVariantTokens(session, givenVariantTokens(profile));
  // The items of the style tokens earned before athena held them (Core-Backend #516).
  holdEarnedVariantTokens(session, earnedVariantTokens(profile));
  // The styles of an outfit's original owners (the Skull Trooper's Purple Glow, Core-Backend #335; profiles/challenges.js).
  settleOriginalOwnerStyles(session);
  // Gift boxes are profile0's (profiles/giftboxes.js, Core-Backend #212).
  moveAthenaGiftBoxes(session);
  // 12.00's locker item, equal to the slots settled above (profiles/cosmeticlocker.js).
  settleCosmeticLocker(tracker);
  // 12.20's Spy Games factions, whose starter tech the lobby shows (profiles/playerperks.js, Core-Backend #518).
  settlePlayerPerks(tracker);
}

// The full locker (Core-Backend #97), from the admin panel: every locker cosmetic and every banner the account lacks.
// Accounts are shared by every build, so it is what any build's data has (a build's client isn't sent templates only
// other builds have, gamedata/templates.js). profile.coreGrantedCosmetics (athena) and coreGrantedBanners (profile0), Core's
// and never sent to the client, list what it gave that the player hasn't bought or earned since, so it can be taken back
// (removeFullLocker). What giveAllCosmetics gave counts as the panel's from then on: it stays when the host turns that off.
const adminGranted = (profile) => profile.coreGrantedCosmetics ?? [];
const adminBanners = (profile) => profile.coreGrantedBanners ?? [];

// ids(): a build's template ids. Every data build's, each once (as the first build to have it spells it). Kept from the
// first call on, as the game data never changes while the backend runs.
const everyBuildIds = new Map();
function inEveryBuild(ids) {
  if (everyBuildIds.has(ids)) return everyBuildIds.get(ids);
  const found = new Map();
  for (const build of dataBuilds) {
    for (const id of inBuild(build, ids)) if (!found.has(id.toLowerCase())) found.set(id.toLowerCase(), id);
  }
  everyBuildIds.set(ids, [...found.values()]);
  return everyBuildIds.get(ids);
}

// The full locker's styles (Core-Backend #335): every style of its cosmetics that isn't owned with the cosmetic, which is
// every style a CosmeticVariantToken of some build's data unlocks (profiles/variants.js defaultVariants): Carbide's and
// Omega's stages (4.0), Drift's and Ragnarok's, Tomatohead's Crown, the pets' colours, Calamity's and Dire's, the Skull Trooper's Purple Glow and the Ghost Portal's purple (6.02).
// Accounts are shared by every build, so it is every build's tokens, each as the newest build that has it names it. A
// build without styles (before 4.0) has no token and adds nothing; an item's variants are the item's whichever build
// asks, as they have been since #259 (a 1.8 client is sent the Skull Trooper with the styles a 6.02 login or this gave
// it, an attribute it doesn't read). Made on first use. A token whose style its cosmetic starts with unlocked
// (bStartUnlocked) gates nothing and isn't one: 7.00's (CL-4629139) Lynx's Scratchmark has all four of its Emissive styles
// unlocked from the start, beside its three tokens (VTID_076 to _078); no earlier build's data has such a token.
let styleTokens;
const startsUnlocked = (token) => (athenaCosmetics()[token.cosmetic]?.variants ?? [])
  .some((entry) => entry.channel === token.channel && (entry.unlocked ?? []).includes(token.variant));
function everyStyleToken() {
  if (!styleTokens) {
    styleTokens = new Map();
    for (const build of [...dataBuilds].sort((a, b) => Number(a) - Number(b))) {
      inBuild(build, () => {
        for (const [id, token] of Object.entries(athenaVariantTokens() ?? {})) {
          if (!startsUnlocked(token)) styleTokens.set(id.toLowerCase(), { ...token, build });
        }
      });
    }
  }
  return styleTokens;
}

// The locked styles cosmetics came with until 14.20 (profiles/variants.js defaultVariants), taken off the items once, for every
// build's cosmetics at once as accounts are shared. A style that starts unlocked or has a token in any build's data stays:
// the player may have earned it. Once only, so a style an admin adds by hand afterwards stays too.
const freeStylesMigration = "freeStyles";
let freeStyles;
function everyFreeStyle() {
  if (!freeStyles) {
    const locked = new Map();
    const given = new Set([...everyStyleToken().values()].map((token) => `${token.cosmetic}|${token.channel}.${token.variant}`.toLowerCase()));
    for (const build of dataBuilds) {
      inBuild(build, () => {
        for (const [id, cosmetic] of Object.entries(athenaCosmetics())) {
          for (const { channel, default: active, options = [], unlocked = [] } of cosmetic?.variants ?? []) {
            for (const option of [active, ...unlocked]) given.add(`${id}|${channel}.${option}`.toLowerCase());
            for (const option of options) locked.set(`${id}|${channel}.${option}`.toLowerCase(), [id.toLowerCase(), `${channel}.${option}`]);
          }
        }
      });
    }
    freeStyles = new Map();
    for (const [key, [id, style]] of locked) {
      if (!given.has(key)) freeStyles.set(id, (freeStyles.get(id) ?? new Set()).add(style));
    }
  }
  return freeStyles;
}
function settleFreeStyles(session) {
  const { profile } = session.profile("athena");
  if (migrated(profile, freeStylesMigration)) return;
  profile.coreMigrations = [...(profile.coreMigrations ?? []), freeStylesMigration];
  if (Object.values(profile.items).some((item) => Array.isArray(item.attributes?.variants))) takeStyles(session, everyFreeStyle());
}

const adminStyles = (profile) => profile.coreGrantedStyles ?? [];

// The panel's count of what the full locker holds and what the account has of it. Reads the profiles as saved.
export function fullLockerState(athena, account) {
  const cosmetics = inEveryBuild(lockerCosmetics);
  const banners = inEveryBuild(bannerIds);
  const owned = (profile, ids) => (profile ? ids.length - missing(profile, ids).length : 0);
  const given = new Set(cosmetics.map((id) => id.toLowerCase()));
  const styles = [...everyStyleToken().values()].filter((token) => given.has(String(token.cosmetic).toLowerCase()));
  const held = athena ? heldTemplates(athena) : new Map();
  const ownsStyle = (token) => ownsTokenStyle(athena, token, held.get(String(token.cosmetic).toLowerCase()) ?? null);
  return {
    cosmetics: { owned: owned(athena, cosmetics), total: cosmetics.length },
    banners: { owned: owned(account, banners), total: banners.length },
    styles: { owned: styles.filter(ownsStyle).length, total: styles.length },
    granted: (athena ? adminGranted(athena).length + adminStyles(athena).length : 0) + (account ? adminBanners(account).length : 0)
  };
}

// The full locker's styles given: each on the cosmetic the locker holds, those it lacks, noted as the panel's
// (profile.coreGrantedStyles, profiles/variants.js) so Remove granted takes them back. A style the player earns later (a
// challenge's or a tier's token) is theirs from then on. Returns how many were added.
export function grantLockerStyles(session) {
  let styles = 0;
  for (const [tokenId, { build }] of everyStyleToken()) {
    if (inBuild(build, () => grantPanelVariantToken(session, tokenId))) styles += 1;
  }
  if (styles) log("Battle Royale", `${session.accountId} was given the full locker's styles: ${styles}`);
  return styles;
}

// The admin panel's original owner mark changed (Core-Backend #335, profiles/origins.js): the styles the rule now gives
// (profiles/challenges.js originalOwnerStyles) come at once, each as the newest build that has its token names it, and
// those it no longer gives go, unless the full locker gave them. Returns the tokens given and taken.
export function settleOriginalOwnerMark(session) {
  const { profile } = session.profile("athena");
  const result = { given: [], taken: [] };
  for (const { token } of originalOwnerStyles) {
    const id = token.toLowerCase();
    const build = everyStyleToken().get(id)?.build;
    if (!build) continue;
    inBuild(build, () => {
      if (originalOwnerTokens(profile).some((earned) => earned.toLowerCase() === id)) {
        if (missingVariantTokens(profile, [id]).length && grantVariantToken(session, id)) result.given.push(token);
      } else if (!adminStyles(profile).includes(id) && takeBackVariantToken(session, id)) result.taken.push(token);
    });
  }
  return result;
}

// Takes back the styles grantLockerStyles gave, off the cosmetics still in the locker, except what the player has earned
// besides: a tier's style of the season's rewards reached, an original owner's (they would come back at the next login).
// A cosmetic showing a style that goes shows its default. Returns how many were removed.
export function removeLockerStyles(session) {
  const { profile } = session.profile("athena");
  let styles = 0;
  for (const tokenId of adminStyles(profile)) {
    const build = everyStyleToken().get(tokenId)?.build;
    if (!build) continue;
    const taken = inBuild(build, () => {
      const earned = [...givenVariantTokens(profile), ...originalOwnerTokens(profile)].some((id) => id.toLowerCase() === tokenId);
      return !earned && takeBackVariantToken(session, tokenId);
    });
    if (taken) styles += 1;
  }
  profile.coreGrantedStyles = [];
  if (styles) log("Battle Royale", `${session.accountId}'s full locker styles were taken back: ${styles}`);
  return styles;
}

// The panel's cosmetics of templateIds that the account lacks, noted as the panel's (coreGrantedCosmetics) for Remove
// granted to take back; what the blanket grant gave becomes the panel's. Returns how many were added.
export function grantPanelCosmetics(session, templateIds) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  let cosmetics = 0;
  const given = [];
  const inLocker = heldTemplates(profile);
  for (const templateId of templateIds) {
    const fromBlanket = blanket(profile).some((held) => sameId(held, templateId));
    const held = inLocker.has(templateId.toLowerCase());
    if (held && !fromBlanket) continue;
    if (fromBlanket) profile.coreBlanketCosmetics = blanket(profile).filter((id) => !sameId(id, templateId));
    if (!held) {
      addCosmetic(tracker, templateId, true);
      inLocker.set(templateId.toLowerCase(), templateId);
      cosmetics += 1;
    }
    given.push(templateId);
  }
  profile.coreGrantedCosmetics = [...adminGranted(profile), ...given];
  return cosmetics;
}

// The item shop's cosmetics (Core-Backend #163), of what it sold ({history, custom}, store/itemshop.js soldCosmeticIds):
// those that are locker cosmetics in any build's data, as the full locker counts them (an account is shared by every
// build; a consumable emote or a placeholder never is, #161), less what no build's shop sells (nonShopCosmeticIds in each
// build's season: starters, Battle Pass rewards, victory umbrellas, season level rewards). A season level reward the
// histories show sold stays, as it was Epic's sale: Season 2's shop sold Season 1's level 24 reward, the Warthog.
// Each once, as the first build to have it spells it.
export function shopLockerCosmetics({ history = [], custom = [] }) {
  const lower = (ids) => new Set(ids.map((id) => String(id).toLowerCase()));
  const recorded = lower(history);
  const levelRewards = lower(dataBuilds.flatMap((build) => inBuild(build, chaseRewardIds)));
  const notSold = lower(dataBuilds.flatMap((build) => inBuild(build, nonShopCosmeticIds)));
  // Nor what the host's custom shop sells beyond them (CoreV2 #902): event and limited-time rewards, of the data's Handmade
  // rarity in the newest build that has them.
  const rarities = new Map(dataBuilds.flatMap((build) => inBuild(build, () => Object.entries(athenaCosmetics())))
    .map(([id, { rarity }]) => [id.toLowerCase(), rarity]));
  const listed = new Set([...lower(custom)].filter((id) => rarities.get(id) !== "Handmade"));
  const sold = (id) => (recorded.has(id) || listed.has(id))
    && (!notSold.has(id) || (recorded.has(id) && levelRewards.has(id)));
  return inEveryBuild(lockerCosmetics).filter((id) => sold(id.toLowerCase()));
}

// The admin panel's Give all item shop cosmetics (Core-Backend #163): every shop cosmetic (shopLockerCosmetics) the
// account lacks, given as the full locker gives, so Remove granted takes them back. Returns how many were added, how many
// the account already owned, and how many the shop sold.
export function grantShopCosmetics(session, soldIds) {
  const cosmetics = shopLockerCosmetics(soldIds);
  const granted = grantPanelCosmetics(session, cosmetics);
  log("Battle Royale", `${session.accountId} was given the item shop's cosmetics: ${granted} of ${cosmetics.length}`);
  return { granted, alreadyOwned: cosmetics.length - granted, total: cosmetics.length };
}

// Returns how many cosmetics and banners were added.
export function grantFullLocker(session) {
  const cosmetics = grantPanelCosmetics(session, inEveryBuild(lockerCosmetics));

  const account = session.profile("profile0");
  const banners = missing(account.profile, inEveryBuild(bannerIds));
  for (const templateId of banners) account.addItem(crypto.randomUUID(), { templateId, attributes: { item_seen: 1 }, quantity: 1 });
  account.profile.coreGrantedBanners = [...adminBanners(account.profile), ...banners];
  log("Battle Royale", `${session.accountId} was given the full locker: ${cosmetics} cosmetics and ${banners.length} banners`);
  return { cosmetics, banners: banners.length };
}

// Takes back what grantFullLocker gave and the player hasn't bought or earned since. Slots and banners showing an item
// that goes get their default. Returns how many cosmetics and banners were removed.
export function removeFullLocker(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const keep = [...starterIds(), ...earnedCosmetics(profile, session.settings ?? {})];
  let cosmetics = 0;
  for (const templateId of adminGranted(profile)) {
    const itemId = findItem(profile, templateId);
    if (!itemId || keep.some((id) => sameId(id, templateId))) continue;
    removeCosmetic(tracker, itemId);
    cosmetics += 1;
  }
  // What is never a locker item goes too, however it came (Core-Backend #161: the full locker gave EID_GunShow).
  for (const itemId of heldNonLockerItems(profile)) {
    removeNonLockerItem(tracker, itemId);
    cosmetics += 1;
  }
  profile.coreGrantedCosmetics = [];

  const account = session.profile("profile0");
  const removed = [];
  for (const templateId of adminBanners(account.profile)) {
    const itemId = findItem(account.profile, templateId);
    if (!itemId) continue;
    account.removeItem(itemId);
    removed.push(templateId.split(":")[1].toLowerCase());
  }
  account.profile.coreGrantedBanners = [];
  const gone = (row) => removed.includes(String(row ?? "").toLowerCase());
  const { attributes } = tracker.profile.stats;
  if (gone(attributes.banner_icon)) tracker.setStat("banner_icon", defaultBanner.bannerIconId);
  if (gone(attributes.banner_color)) tracker.setStat("banner_color", defaultBanner.bannerColorId);
  const homebase = account.profile.stats.attributes.homebase;
  if (homebase && (gone(homebase.bannerIconId) || gone(homebase.bannerColorId))) {
    account.setStat("homebase", { ...homebase,
      bannerIconId: gone(homebase.bannerIconId) ? defaultBanner.bannerIconId : homebase.bannerIconId,
      bannerColorId: gone(homebase.bannerColorId) ? defaultBanner.bannerColorId : homebase.bannerColorId });
  }
  // A season level reward banner the full locker gave first is the player's again.
  settleChaseRewards(session);
  log("Battle Royale", `${session.accountId}'s full locker was taken back: ${cosmetics} cosmetics and ${removed.length} banners`);
  return { cosmetics, banners: removed.length };
}

// A win in solo, duo or squad (1.8's on, reported by the gameserver), run in the match's build: the victory umbrellas a
// win in its season gives, those the player lacks. From 5.21 they also come in a GB_VictoryRoyale box (profiles/giftboxes.js,
// Core-Backend #373), the lobby's "You earned a Victory Royale!" screen the player sees on coming back from the match.
// A mode with FirstWinRewards of its own (events/ltms.js playlistFirstWinRewards: Mando's Bounty's Beskar Umbrella) gives those; mainMode: whether the win
// counts for the season's. playlistId: the mode's PlaylistId, or its name where two modes share one.
export function awardVictory(session, playlistId = undefined, mainMode = true) {
  const granted = [...(mainMode ? victoryUmbrellasOf(session.accountId, session.settings, seasonNumber()) : []), ...playlistFirstWinRewards(playlistId)]
    .map((templateId) => grantCosmetic(session, templateId)).filter(Boolean);
  if (granted.length && showsVictoryRoyaleGiftBox()) giveGiftBox(session, victoryRoyaleGiftBox, granted);
  return granted;
}

// The glider 1.7.2's winners answer gives a player (services/fortnite/battleroyale.js, Core-Backend #84): "umbrella" for
// a win in solo, duo or squad, "founder_umbrella" for one by an account that owns Save the World, "founder_glider" for
// such an account without a win, and nothing (the stock glider) for anyone else.
export function umbrellaTypeOf(accountId, hasWon, settings) {
  const founder = ownsSaveTheWorld(accountId, settings);
  if (hasWon) return founder ? "founder_umbrella" : "umbrella";
  return founder ? "founder_glider" : null;
}

// From 1.11 (CL-3807424; 2.1 to 3.0 too) the locker has six emote slots (Emote 1 to Emote 6): EquipBattleRoyaleCustomization's indexWithinSlot
// (UFortMcpProfileAthena::EquipBattleRoyaleCustomization(SlotName, ItemToSlot, indexWithinSlot)) names the one, and the
// loadout's emotes are a list (FFortAthenaLoadout Dances, a TArray<UAthenaDanceItemDefinition*>), so favorite_dance is
// the six emotes' ids, "" for an empty slot, as Epic's athena profiles kept it from Season 2 on. 1.8 to 1.10 keep the one
// emote as a string; their slot is the first. Accounts are shared by every build, so while such a build has the profile
// the other five wait in profile.coreDances (Core's, never sent) and come back with 1.11 (Core-Backend #145: an emote
// equipped in 1.11 didn't stay, the profile giving its client a string where it reads a list). Only a request naming a
// build settles it (the admin panel's and CoreV2's name none).
const firstDanceSlotsBuild = 3807424;
export const danceSlotCount = 6;
const hasDanceSlots = () => Number(currentBuild()) >= firstDanceSlotsBuild;

function danceSlotsNeedSettling(profile) {
  if (!namesAthenaBuild()) return false;
  const dances = profile.stats.attributes.favorite_dance;
  return hasDanceSlots() ? !Array.isArray(dances) || dances.length !== danceSlotCount : Array.isArray(dances);
}

function settleDanceSlots(tracker) {
  const { profile } = tracker;
  const dances = profile.stats.attributes.favorite_dance;
  if (hasDanceSlots()) {
    const kept = Array.isArray(dances) ? dances : [typeof dances === "string" ? dances : "", ...(profile.coreDances ?? []).slice(1)];
    tracker.setStat("favorite_dance", Array.from({ length: danceSlotCount }, (_, index) => (typeof kept[index] === "string" ? kept[index] : "")));
    delete profile.coreDances;
  } else {
    profile.coreDances = dances;
    tracker.setStat("favorite_dance", typeof dances[0] === "string" ? dances[0] : "");
  }
}

// The locker's wraps (Core-Backend's 7.00 bring-up): 7.00 (CL-4629139) adds Wraps (UAthenaItemWrapDefinition, Update
// v7.00: "Level up your Battle Pass to unlock different Wraps, then equip them in your locker to items like vehicles,
// shotguns, rifles and more"; its Battle Pass gives six, AthenaItemWrap:Wrap_001 to _006, and Wrap_Random is its Random
// entry). The loadout's wraps are a list (FFortAthenaLoadout ItemWraps, a TArray<UAthenaItemWrapDefinition*>, 7.00's SDK),
// one per locker wrap slot (the slots ItemWrapSlotMetadata's FortItemWrapMappingData lists: vehicles, assault rifles,
// shotguns...), and the athena profile keeps them in favorite_itemwraps (the stat UFortMcpProfileAthena reads, 7.00's
// sub_D2CB0's FString), seven ids, "" for an empty slot, as other backends' Season 7 profiles keep it (LawinServer's
// athena.json: seven). EquipBattleRoyaleCustomization's indexWithinSlot names the slot; -1 is every slot (the locker's
// apply-to-all, as those backends take it). Builds before 7.00 have no wraps: their profile doesn't get the stat, and
// their requests know no ItemWrap slot (as before).
const firstWrapsBuild = 4629139;
export const wrapSlotCount = 7;
const hasWrapSlots = () => Number(currentBuild()) >= firstWrapsBuild;

function wrapSlotsNeedSettling(profile) {
  if (!namesAthenaBuild() || !hasWrapSlots()) return false;
  const wraps = profile.stats.attributes.favorite_itemwraps;
  return !Array.isArray(wraps) || wraps.length !== wrapSlotCount || wraps.some((id) => typeof id !== "string");
}

function settleWrapSlots(tracker) {
  const wraps = tracker.profile.stats.attributes.favorite_itemwraps;
  const kept = Array.isArray(wraps) ? wraps : [];
  tracker.setStat("favorite_itemwraps", Array.from({ length: wrapSlotCount }, (_, index) => (typeof kept[index] === "string" ? kept[index] : "")));
}

// The locker's Random entries (Core-Backend #278): from 4.0 (CL-4039451) the client has random customization selectors
// (UFortKismetLibrary::IsItemDefRandomCustomizationSelector; its data's CID_Random, BID_Random, Glider_Random,
// Pickaxe_Random, LSID_Random and Trails_Random, "Random Outfit" and so on). They are never profile items: the client
// makes a local item for each under its template id (4.2's sub_A3D5F0, through sub_E1C8A0) and equips it by that id, so
// EquipBattleRoyaleCustomization's itemToSlot is e.g. "AthenaCharacter:cid_random". Epic's MCP kept it in the slot as it
// came, and the client picks at match time: building the loadout from the slots (sub_A3BB00), a random selector becomes
// one of the account's items of that kind, a favorite first if any (sub_A33F70 and its eight siblings, one per kind).
// 3.5.1 to 3.6 have the item definitions but no selectors, and older builds neither; on those a slot holding one would
// load a null cosmetic (a null glider crashed 1.8, Core-Backend #74), so while such a build has the profile the slot
// holds its default and the random id waits in profile.coreRandomSlots (Core's, never sent), coming back with 4.0 unless
// the slot was changed meanwhile.
const firstRandomSelectorsBuild = 4039451;
const hasRandomSelectors = () => Number(currentBuild()) >= firstRandomSelectorsBuild;
// The build's random selector for a slot's type, as its data spells it; undefined if the build has none.
function randomSelectorId(templateId, type) {
  if (!hasRandomSelectors() || !isRandomSelectorId(templateId)) return undefined;
  const id = cosmeticId(templateId);
  return id && typeOf(id) === type.toLowerCase() ? id : undefined;
}

const heldRandomSlots = (profile) => Object.entries(slots)
  .filter(([, [, stat]]) => isRandomSelectorId(profile.stats.attributes[stat]));

function randomSlotsNeedSettling(profile) {
  if (!namesAthenaBuild()) return false;
  return hasRandomSelectors() ? profile.coreRandomSlots !== undefined : heldRandomSlots(profile).length > 0;
}

function settleRandomSlots(tracker) {
  const { profile } = tracker;
  if (hasRandomSelectors()) {
    for (const [stat, { random, held }] of Object.entries(profile.coreRandomSlots ?? {})) {
      const slot = Object.keys(slots).find((name) => slots[name][1] === stat);
      if (slot && (profile.stats.attributes[stat] ?? "") === held && randomSelectorId(random, slots[slot][0])) tracker.setStat(stat, random);
    }
    delete profile.coreRandomSlots;
    return;
  }
  const waiting = { ...(profile.coreRandomSlots ?? {}) };
  for (const [slot, [, stat]] of heldRandomSlots(profile)) {
    const held = defaultItemId(profile, slot);
    waiting[stat] = { random: profile.stats.attributes[stat], held };
    tracker.setStat(stat, held);
  }
  profile.coreRandomSlots = waiting;
}

// The athena item a locker slot takes, as the profile spells its id: one of the player's of the slot's type, a random
// selector, or for "" the slot's default ("" itself with blank, a slot Save the World's locker may leave empty: 12.10's
// CosmeticLocker_StW bCanBeBlank, profiles/cosmeticlocker.js).
export function lockerSlotItem(session, slotName, itemToSlot, { blank = false } = {}) {
  const tracker = session.profile("athena");
  const slot = slotOf(slotName);
  if (!slot) throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `No locker slot ${slotName}`);
  const [type, stat] = slots[slot];
  let itemId = typeof itemToSlot === "string" ? itemToSlot : "";
  if (!itemId && blank) return { slot, stat, itemId };
  itemId ||= defaultItemId(tracker.profile, slot);
  const random = itemId && !findItem(tracker.profile, itemId) ? randomSelectorId(itemId, type) : undefined;
  if (random) itemId = random;
  else if (itemId) {
    itemId = Object.keys(tracker.profile.items).find((id) => id.toLowerCase() === itemId.toLowerCase());
    const item = itemId && tracker.profile.items[itemId];
    if (!item) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No item ${itemToSlot}`);
    if (typeOf(item.templateId) !== type.toLowerCase()) {
      throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", `${item.templateId} doesn't go in the ${slot} slot`);
    }
  }
  return { slot, stat, itemId };
}

// EquipBattleRoyaleCustomization {slotName, itemToSlot, indexWithinSlot}: an item of the slot's type, or "" for its
// default; in 1.11's emote slots, at indexWithinSlot (0 to 5; another index is the first slot). From 4.0 (CL-4039451) it
// also carries variantUpdates [{channel, active, owned}], the style the locker picked (profiles/variants.js).
export function equipCustomization(session, slotName, itemToSlot, indexWithinSlot = 0, variantUpdates = []) {
  const tracker = session.profile("athena");
  const { slot, stat, itemId } = lockerSlotItem(session, slotName, itemToSlot);
  if (slot === "ItemWrap" && wrapSlotsNeedSettling(tracker.profile)) settleWrapSlots(tracker);
  const held = tracker.profile.stats.attributes[stat];
  if (Array.isArray(held)) {
    // A wrap for every slot at once (indexWithinSlot -1).
    const all = slot === "ItemWrap" && Number(indexWithinSlot) === -1;
    const index = Number.isInteger(indexWithinSlot) && indexWithinSlot >= 0 && indexWithinSlot < held.length ? indexWithinSlot : 0;
    if (held.some((id, at) => (all || at === index) && id !== itemId)) tracker.setStat(stat, held.map((id, at) => (all || at === index ? itemId : id)));
  } else if (held !== itemId) tracker.setStat(stat, itemId);
  applyVariantUpdates(session, itemId, variantUpdates);
}

// The season level. The lobby (1.8's sub_707030) shows level, xp against the level's XpToNextLevel (so xp is the XP
// into the level, as in profile0) and accountLevel. A level's chase reward (ChaseRewardTemplateId: the BRSeason01
// banner at 10, the Mako glider at 25) is the player's once they reach it. accountLevel was Epic's count of levels over
// every season: in Season 1 the level (🟡), in 1.11's Season 2 the level and past_seasons' levels (profiles/seasons.js).
// XP past the last level's bar is dropped. In Season 2 each level reached gives its Battle Stars, and they the Battle
// Pass's tiers (settleSeasonRewards).
export function addSeasonXp(session, amount) {
  if (!seasonLevels().length || !(amount > 0)) return;
  const gained = Math.floor(amount);
  applySeasonLevel(session, seasonLevelOf(session.profile("athena").profile.stats.attributes, gained), gained);
}

// The level and the XP into it that the profile's level and xp, plus amount, come to on the build's SeasonXpCurve.
function seasonLevelOf(attributes, amount = 0) {
  const levels = seasonLevels();
  const last = levels[levels.length - 1];
  const top = maxSeasonLevel();
  let level = Math.min(Math.max(1, attributes.level ?? 1), top);
  let xp = (attributes.xp ?? 0) + amount;
  for (let row = levels.find((entry) => entry.level === level); row && level < top && xp >= row.xpToNextLevel;
    row = levels.find((entry) => entry.level === level)) {
    xp -= row.xpToNextLevel;
    level += 1;
  }
  // Season 2's last level (NumSeasonLevels, 100) is one past its XP table's last row, and keeps no XP.
  if (athenaSeason()) {
    if (level >= top) xp = 0;
  } else if (level === last.level) xp = Math.min(xp, last.xpToNextLevel);
  return { level, xp };
}

// Builds of one season can level it on different curves, and the profile is the season's, whichever build last added
// to it: 12.00's (CL-11556442) Athena_Season12 curve takes 80,000 XP at level 4, 12.10's and 12.21's 40,000, so a level
// 4 with 50,475 XP from 12.00 read on 12.21 as "-10,475 XP to level 5" until XP was added again (Core-Backend #530).
// The build's own curve moves the level on with the XP it holds, as the next XP Epic's service added would have.
export function seasonLevelNeedsSettling(profile) {
  if (!namesAthenaBuild() || profileSeason(profile) !== seasonNumber() || !seasonLevels().length) return false;
  const { attributes } = profile.stats;
  return seasonLevelOf(attributes).level > (attributes.level ?? 1);
}
function settleSeasonLevel(session) {
  const { attributes } = session.profile("athena").profile.stats;
  log("Battle Royale", `${session.accountId}: season level ${attributes.level ?? 1} holds ${attributes.xp ?? 0} XP, past this build's bar for it`);
  applySeasonLevel(session, seasonLevelOf(attributes));
}

function applySeasonLevel(session, { level, xp }, gained = 0) {
  const tracker = session.profile("athena");
  const { attributes } = tracker.profile.stats;
  if (attributes.xp !== xp) tracker.setStat("xp", xp);
  if (attributes.level !== level) {
    log("Battle Royale", `${session.accountId} reached season level ${level}`);
    tracker.setStat("level", level);
  }
  const accountLevel = accountLevelOf(tracker.profile, level);
  if (attributes.accountLevel !== accountLevel) tracker.setStat("accountLevel", accountLevel);
  settleXpOnlyBook(tracker);
  if (gained > 0) gainedXpObjectives(session, gained);
  settleChaseRewards(session);
  settleSeasonRewards(session, seasonFunctions);
  settleLevelObjectives(session);
}

// An XP-only season (11.00's AthenaSeason11, bXpOnlySeason) has no Battle Stars: its BookXpCurve is its SeasonXpCurve
// (Athena_Season11_XP for both), so the tier is the season level up to NumBookLevels, with the same XP into it, and the
// last tier keeps none. 🟡 Epic's profile kept book_level and book_xp beside level and xp in Chapter 2 (11.00's
// UFortMcpProfileAthena still reads both); that they moved together is Core's reading of the shared curve.
export function settleXpOnlyBook(tracker) {
  const season = athenaSeason();
  if (!season?.xpOnlySeason) return;
  const { attributes } = tracker.profile.stats;
  const level = attributes.level ?? 1;
  const tier = Math.min(level, season.numBookLevels);
  const bookXp = tier >= season.numBookLevels ? 0 : attributes.xp ?? 0;
  if (attributes.book_level !== tier) tracker.setStat("book_level", tier);
  if (attributes.book_xp !== bookXp) tracker.setStat("book_xp", bookXp);
}

// The season level an admin sets (Core-Backend #106): the start of that level (no XP into it) and its chase rewards up to
// it. Going down takes nothing back, as XP only ever moved the level up. The level a 1.8 lobby can show, 1 to the last
// season level.
// An XP-only season (11.00) goes on past NumSeasonLevels to one past its extended curve's last row (gamedata/athena.js).
export const maxSeasonLevel = () => {
  const season = athenaSeason();
  const lastRow = () => seasonLevels().reduce((max, entry) => Math.max(max, entry.level), 1);
  if (season?.xpOnlySeason) return Math.max(season.numSeasonLevels, lastRow() + 1);
  return season?.numSeasonLevels ?? lastRow();
};
export function setSeasonLevel(session, level) {
  const tracker = session.profile("athena");
  const { attributes } = tracker.profile.stats;
  if (attributes.level !== level) tracker.setStat("level", level);
  if (attributes.xp !== 0) tracker.setStat("xp", 0);
  const accountLevel = accountLevelOf(tracker.profile, level);
  if (attributes.accountLevel !== accountLevel) tracker.setStat("accountLevel", accountLevel);
  settleXpOnlyBook(tracker);
  log("Battle Royale", `${session.accountId} set to season level ${level} from the admin panel`);
  settleChaseRewards(session);
  settleSeasonRewards(session, seasonFunctions);
}

// What profiles/seasons.js gives season rewards with.
const seasonFunctions = { addSeasonXp, settleXpOnlyBook, grantCosmetic, grantAthenaQuest, settleBattlePassDaily, acquireAthenaToken, settleHeldObjectives,
  settleChallengeSchedules: (session) => settleChallengeSchedules(session, seasonFunctions),
  grantRewardBundle: (session, templateId) => grantRewardBundle(session, templateId, seasonFunctions), purchaseRewardGraph,
  // A schedule a tier gives (6.00's progressive ones at the pass's tier 1) counts the tokens already held at once.
  grantChallengeSchedule: (session, templateId) => {
    grantSchedule(session, templateId, seasonFunctions);
    settleHeldItemObjectives(session);
  } };
export const seasonRewardFunctions = () => seasonFunctions;

// The chase rewards of the levels reached that the player lacks: banners go to profile0, where the banner editor finds
// them, cosmetics to the locker. One the build's data doesn't have waits for a build that has it.
export function settleChaseRewards(session) {
  const level = session.profile("athena").profile.stats.attributes.level ?? 1;
  for (const { chaseReward } of seasonLevels().filter((entry) => entry.level <= level && entry.chaseReward)) {
    const banner = bannerTemplateId(chaseReward);
    if (banner && !findItem(session.profile("profile0").profile, banner)) grant(session, banner, 1);
    else if (!banner) grantCosmetic(session, chaseReward);
  }
}

// What a match is worth (🟡 Core's: 1.8's server reports no XP and the formula was Epic's backend's): 5 per minute
// alive, 50 per elimination, 300 for a win, 100 within the playlist's first placement (solo top 10, duo top 5, squad
// top 3) and 50 within its second (top 25, 12, 6).
export function matchXp(playlistId, result) {
  return matchXpAwards(playlistId, result).reduce((sum, { xp }) => sum + xp, 0);
}

// The ERewardSource an FAthenaAwardGroup names (its RewardSource), numbered as the match's build numbers it: the enum
// gives no values, so each is its place in the build's own list. 1.8 to 1.10 end at FirstWin (6); 1.11 adds SeasonLevelUp
// and BookLevelUp after it; 5.0 puts FirstRevive and AdditionalRevives before Placement, which moves Placement from 4 to 6
// and FirstWin from 6 to 8 (BookLevelUp's number before 5.0). Read from the 3.0 to 6.31 SDKs, the UEnums' FEnumeratorParam
// tables in 1.10, 1.11, 2.1, 2.2, 2.3, 2.4, 2.4.2 and 2.5, the name and value pairs 1.8.2's UEnum is built with
// (TEXT("ERewardSource::FirstWin") with 6), and 1.8's and 1.9.1's names, 1.8.2's in the same order (Core-Backend #373).
// 5.0's launch build CL-4204761, of which Core has no copy, is taken to be 5.0's (CL-4214610's) as the same release.
const rewardSourceLists = [
  // 11.00 adds MatchXP after BookLevelUp (CL-9603448's SDK; CL-9562734 taken to be the same release).
  { firstBuild: 9562734, names: ["Invalid", "MinutesPlayed", "FirstKill", "TeamKills", "FirstRevive", "AdditionalRevives", "Placement", "Medals", "FirstWin", "SeasonLevelUp", "BookLevelUp", "MatchXP"] },
  { firstBuild: 4204761, names: ["Invalid", "MinutesPlayed", "FirstKill", "TeamKills", "FirstRevive", "AdditionalRevives", "Placement", "Medals", "FirstWin", "SeasonLevelUp", "BookLevelUp"] },
  { firstBuild: 3807424, names: ["Invalid", "MinutesPlayed", "FirstKill", "TeamKills", "Placement", "Medals", "FirstWin", "SeasonLevelUp", "BookLevelUp"] },
  { firstBuild: 0, names: ["Invalid", "MinutesPlayed", "FirstKill", "TeamKills", "Placement", "Medals", "FirstWin"] }
].map(({ firstBuild, names }) => ({ firstBuild, sources: Object.fromEntries(names.map((name, value) => [name, value])) }));
export const rewardSources = () => (rewardSourceLists.find(({ firstBuild }) => Number(currentBuild()) >= firstBuild) ?? rewardSourceLists.at(-1)).sources;

// The same XP by what earned it, as the end-of-match screen lists it (1.11's FAthenaAwardGroup, ERewardSource in the
// build's numbers): MinutesPlayed "Survival Time", TeamKills "Kills" and Placement, each with its XP; the ones that
// earned none are left out.
// FirstWin carries a victory's newly granted umbrellas as items instead of XP (Core-Backend #373).
export function matchXpAwards(playlistId, { place, kills, secondsAlive }) {
  const [first, second] = placements[playlistId] ?? [];
  const placement = place === 1 ? 300 : place <= first ? 100 : place <= second ? 50 : 0;
  const sources = rewardSources();
  return [
    { rewardSource: sources.MinutesPlayed, xp: Math.floor(secondsAlive / 60) * 5 },
    { rewardSource: sources.TeamKills, xp: kills * 50 },
    { rewardSource: sources.Placement, xp: placement }
  ].filter(({ xp }) => xp > 0);
}

// 11.00's daily punch card (Chapter 2's medals): the athena item MedalsPunchCard:dailypunchcard (UFortMedalsPunchCardItem,
// the exe's attribute names medal_punch_list and days_since_season_start_grant) keeps the medals that punched it today,
// one punch each, up to the card's punches (punchCardPunches). The n-th punch gives the XP and rested XP its curves have
// at n (PunchCardXpRewards, PunchCardRestXp: punchCurveValue), the rested XP up to the season's RestedXpMaxAccrue.
// The medals are the match's accolades the gameserver reports with medal: true (EFortAccoladeType::Medal), each count
// times. 🟡 A medal's higher tier (Silver after Bronze) is a punch of its own, as the report counts each tier the player
// still holds.
// How the 11.00 client reads the card (CL-9562734 RVAs):
// - medal_punch_list is the card's slots, one per punch: the item's MedalPunchData (+0xF8) gets an entry per list entry
//   (RVA 0x15962A0, its accolade for an entry longer than "", else none), and the card is complete when every entry has
//   an accolade (RVA 0x15925B0), so an empty list read "Punchcard Complete!" and gave the HUD no slot to place a medal
//   in (RVA 0x158E4F0 takes the first entry without one). The list holds one "" per punch not made yet.
// - the lobby's countdown (UAthenaPunchCard::UpdateTimers, RVA 0x3B8A530) runs to the calendar's client-events
//   SeasonBegin (FFortClientEventsState +0x160) plus days_since_season_start_grant + 1 days, so the day is counted from
//   the seasonBegin the calendar serves (profiles/challenges.js challengeSeasonBegin; the UTC day where it has none).
//   Counted from 11.00's release (2019) it ran 2,604 days past the replay's seasonBegin.
// The admin's challenge unlock modes move seasonBegin by whole days (manual: every day), so the card's day is kept as the
// moment it began (profile.corePunchCardDay, Core's, never sent to the client): a new day once that moment is a day past.
export const punchCardTemplateId = "MedalsPunchCard:dailypunchcard";

// The card's punches: UFortMedalsPunchCardItemDefinition::NumPunches (gamedata season.punchCard.punches). No build's
// DailyPunchCard sets it, so it is the class default, 10 (12.41's constructor 0x7FF7BF186FE0 sets +0x310 to 10). Gamedata
// extracted before the extractor wrote it: the curve's last key, the last punch. Its key count isn't the card's size:
// 12.21's curve (AthenaXPPunchCard, RCIM_Linear) has keys at punches 1, 4, 5, 6, 9 and 10 only, and a six-slot list was
// full, so the lobby read "Punchcard Complete!" after six medals while the match's card showed six of ten (CoreV2 #1139).
export function punchCardPunches(card) {
  if (Number.isInteger(card?.punches) && card.punches > 0) return card.punches;
  const keys = Array.isArray(card?.xp) ? card.xp : [];
  return keys.reduce((last, key) => Math.max(last, Number(key?.punch) || 0), 0);
}

// A punch's value on one of the card's curves (FScalableFloat on a SimpleCurves table: FRichCurve::Eval, linear between
// keys, constant before the first and after the last).
export function punchCurveValue(keys, punch) {
  const sorted = (Array.isArray(keys) ? keys : []).filter((key) => Number.isFinite(key?.punch) && Number.isFinite(key?.value)).sort((a, b) => a.punch - b.punch);
  if (!sorted.length) return 0;
  if (punch <= sorted[0].punch) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (punch >= last.punch) return last.value;
  const next = sorted.findIndex((key) => key.punch >= punch);
  const [from, to] = [sorted[next - 1], sorted[next]];
  return Math.round(from.value + (to.value - from.value) * ((punch - from.punch) / (to.punch - from.punch)));
}
const dayMs = 24 * 60 * 60 * 1000;

function punchCardDay(now) {
  const begin = Date.parse(challengeSeasonBegin(new Date(now)) ?? 0) || 0;
  const days = Math.floor((now - begin) / dayMs);
  return { days, start: begin + days * dayMs };
}

// Today's punch card, held from the quest login on (settleDailyPunchCard): the match HUD's punch card (UAthenaPunchCard,
// 11.00 0x7FF6FC082860) places a medal only on the athena item MedalsPunchCard:dailypunchcard (CoreV2 #837). A new day's
// card has every slot "".
function dailyPunchCard(session, now, punches) {
  const tracker = session.profile("athena");
  const { days, start } = punchCardDay(now);
  const empty = Array(punches).fill("");
  let [itemId, item] = Object.entries(tracker.profile.items).find(([, entry]) => entry.templateId === punchCardTemplateId) ?? [];
  if (!itemId) {
    itemId = crypto.randomUUID();
    item = { templateId: punchCardTemplateId, attributes: { medal_punch_list: empty, days_since_season_start_grant: days }, quantity: 1 };
    tracker.addItem(itemId, item);
    tracker.profile.corePunchCardDay = start;
    return { tracker, itemId, list: [...empty] };
  }
  const newDay = tracker.profile.corePunchCardDay !== start;
  const held = Array.isArray(item.attributes.medal_punch_list) ? item.attributes.medal_punch_list : [];
  const list = newDay ? [...empty] : [...held.filter((entry) => typeof entry === "string" && entry.length > 0).slice(0, punches), ...empty].slice(0, punches);
  tracker.profile.corePunchCardDay = start;
  if (held.length !== list.length || held.some((entry, index) => entry !== list[index])) tracker.setItemAttribute(itemId, "medal_punch_list", list);
  if (item.attributes.days_since_season_start_grant !== days) tracker.setItemAttribute(itemId, "days_since_season_start_grant", days);
  return { tracker, itemId, list };
}

// Also when the gameserver reads a player's athena (dedicated_server QueryProfile): CoreV2 turns a once-a-day medal off
// for the match while that profile's card holds it, so a card from an earlier day must start over first.
export function settleDailyPunchCard(session, now = Date.now()) {
  const punches = punchCardPunches(athenaSeason()?.punchCard);
  if (punches) dailyPunchCard(session, now, punches);
}

// An accolade the account earns once a day (CoreV2 reports oncePerDay and its xp: UFortAccoladeItemDefinition::
// bOnlyAllowOncePerDay, 11.00's AccoladeId_FirstMatchOfDay) is left out of a match's accolades once today's punch card
// already holds it: no punch, and its XP comes off the match's accolade XP (returned as xp).
export function takeOutTodaysOnceADayAccolades(session, accolades, now = Date.now()) {
  const list = Array.isArray(accolades) ? accolades : [];
  const punches = punchCardPunches(athenaSeason()?.punchCard);
  if (!punches || !list.some((accolade) => accolade?.oncePerDay === true)) return { accolades: list, xp: 0 };
  const held = new Set(dailyPunchCard(session, now, punches).list.filter((entry) => entry.length > 0).map((entry) => entry.toLowerCase()));
  let xp = 0;
  const kept = list.filter((accolade) => {
    const today = accolade?.oncePerDay === true && typeof accolade.templateId === "string" && held.has(accolade.templateId.toLowerCase());
    if (today) xp += Math.max(Number(accolade.xp) || 0, 0) * Math.max(Number(accolade.count) || 0, 0);
    return !today;
  });
  return { accolades: kept, xp };
}

export function punchMedals(session, accolades, now = Date.now()) {
  const card = athenaSeason()?.punchCard;
  const punches = punchCardPunches(card);
  const result = { xp: 0, restedXp: 0, punched: [] };
  const medals = (Array.isArray(accolades) ? accolades : []).filter((accolade) => accolade?.medal === true && typeof accolade.templateId === "string");
  if (!punches || !medals.length) return result;
  const { tracker, itemId, list } = dailyPunchCard(session, now, punches);
  for (const medal of medals) {
    for (let index = 0; index < Math.min(Number(medal.count) || 0, punches); index++) {
      const slot = list.indexOf("");
      if (slot < 0) break;
      list[slot] = medal.templateId;
      result.xp += punchCurveValue(card.xp, slot + 1);
      result.restedXp += punchCurveValue(card.restedXp, slot + 1);
      result.punched.push(medal.templateId);
    }
  }
  if (result.punched.length) tracker.setItemAttribute(itemId, "medal_punch_list", list);
  const supercharged = superchargedXpRules();
  if (!supercharged) result.restedXp = 0;
  else if (supercharged.medalXp !== null) result.restedXp = supercharged.medalXp * result.punched.length;
  if (result.restedXp > 0) {
    const { attributes } = tracker.profile.stats;
    const { maxAccrue } = supercharged;
    const rested = Math.min((attributes.rested_xp ?? 0) + result.restedXp, maxAccrue > 0 ? maxAccrue : Number.MAX_SAFE_INTEGER);
    if (rested !== attributes.rested_xp) tracker.setStat("rested_xp", rested);
  }
  return result;
}

// Chapter 2's Supercharged XP (11.00, the athena stat rested_xp): AthenaSeason11 has RestedXpDailyGrant 0,
// RestedXpMaxAccrue 55,540 and RestedXpMultiplier 3.75, so it comes only from the daily punch card's medals (PunchCardRestXp
// 2,777 a punch, ten a day: two days' punches fill it) and boosts the XP earned while some is left. 11.00's
// UFortMcpProfileAthena::GetSeasonRestedXp (CL-9562734 RVA 0x1329440) reads rested_xp only while season_num is the
// season; in a match UFortPlayerControllerAthenaXPComponent::InitRestedXp (RVA 0x13946E0) sets the replicated RestXP that
// the HUD's XP bar and feed show (UpdateRestXP, FXPEventInfo RestedValuePortion), and EndBattleRoyaleGame reports the
// RestedXPAccum the match used. 11.00 names no other rested stat (rested_xp_mult, rested_xp_exchange... are later
// seasons'). 🟡 The client's copy has no XP event code to show how the multiplier applied; Core reads it as
// RestedXpMultiplier times the XP earned, the part past the XP earned (x 2.75) taken from rested_xp until it runs out.
// The admin panel (settings superchargedXp) turns it off or sets the multiplier, the most it holds and each medal's.
let superchargedSetting = () => undefined;
export function configureSuperchargedXp(provider) {
  superchargedSetting = typeof provider === "function" ? provider : () => provider;
}
function superchargedXpRules() {
  const restedXp = athenaSeason()?.restedXp;
  if (!(restedXp?.multiplier > 0)) return null;
  const setting = superchargedSetting() ?? {};
  if (setting.enabled === false) return null;
  return {
    multiplier: setting.multiplier ?? restedXp.multiplier,
    maxAccrue: setting.maxAccrue ?? restedXp.maxAccrue ?? 0,
    medalXp: setting.medalXp ?? null
  };
}

// Adds Supercharged XP up to the most the season holds; returns what was added.
function addRestedXp(tracker, xp) {
  const supercharged = superchargedXpRules();
  if (!supercharged || !(xp > 0)) return 0;
  const held = tracker.profile.stats.attributes.rested_xp ?? 0;
  const rested = Math.max(held, Math.min(held + xp, supercharged.maxAccrue > 0 ? supercharged.maxAccrue : Number.MAX_SAFE_INTEGER));
  if (rested !== held) tracker.setStat("rested_xp", rested);
  return rested - held;
}

// UFortMcpProfileAthena::RequestRestedStateIncrease {timeToCompensateFor, restedXpGenAccumulated} (new in 11.30's SDK): 11.31's
// Winterfest Lodge fireplace (UFortGameStateComponent_EventLevel::NotifyRestedXpGenAmount) asks for the Supercharged XP it
// built up while the player stayed in the Lodge, the wiki's "10, 20, 100, 1000, 5000 Supercharged XP every 15 seconds" as the fire
// grows, and timeToCompensateFor the seconds it covers. It goes to rested_xp up to RestedXpMaxAccrue, as the medals' does.
// 🟡 Epic's checks weren't traced: Core grants it only while the Lodge's flag is served (events/winterfest2019.js) and at most
// the fire's top rate (5,000 every 15 s, one step at least) over the seconds asked for.
const fireplaceXpPerStep = 5000;
const fireplaceStepSeconds = 15;
export function requestRestedStateIncrease(session, timeToCompensateFor, restedXpGenAccumulated) {
  const rules = superchargedXpRules();
  const asked = Math.floor(Number(restedXpGenAccumulated));
  if (!rules || !(asked > 0) || !winterfestFlagsNow()[lteWinterfest.toLowerCase()]) return 0;
  const seconds = Math.max(0, Math.floor(Number(timeToCompensateFor)) || 0);
  const granted = Math.min(asked, fireplaceXpPerStep * Math.max(1, Math.ceil(seconds / fireplaceStepSeconds)));
  const tracker = session.profile("athena");
  const current = tracker.profile.stats.attributes.rested_xp ?? 0;
  const rested = Math.max(current, Math.min(current + granted, rules.maxAccrue > 0 ? rules.maxAccrue : Number.MAX_SAFE_INTEGER));
  if (rested !== current) tracker.setStat("rested_xp", rested);
  return rested - current;
}

// The bonus a match's reported restedXp is worth: EndBattleRoyaleGame's RestedXPAccum, the Supercharged XP the server's XP events
// took at the season's multiplier. The server gives none for an accolade tagged Accolade.Metadata.NoRestedXPContribution (13.00's
// discoveries, AccoladeId_032 and _033), which the match's XP total can't tell. The admin's multiplier and the match's XP
// multiplier scale it; leftOutXp is the XP of accolades the account already had today.
export function matchRestedXp(restedXp, { xpMultiplier = 1, leftOutXp = 0 } = {}) {
  const rules = superchargedXpRules();
  if (!rules) return 0;
  const extra = Math.max(0, rules.multiplier - 1);
  const seasonExtra = athenaSeason().restedXp.multiplier - 1;
  const ratio = seasonExtra > 0 ? extra / seasonExtra : 0;
  return Math.max(0, Math.floor((restedXp * ratio - leftOutXp * extra) * xpMultiplier));
}

// The Supercharged XP the XP earned takes (and the profile loses), each part in turn: [bonus of parts[0], ...]. A part is XP, or
// { bonus } when the bonus itself is known (matchRestedXp). available is what the match began with (InitRestedXp's), so the
// rested XP its own medals give waits for the next match.
export const superchargedXpOf = (session) => superchargedXpRules() ? Math.max(0, session.profile("athena").profile.stats.attributes.rested_xp ?? 0) : 0;
export function superchargeXp(session, parts, available = superchargedXpOf(session)) {
  const rules = superchargedXpRules();
  const tracker = session.profile("athena");
  const { attributes } = tracker.profile.stats;
  if (!rules || !Object.hasOwn(attributes, "rested_xp")) return parts.map(() => 0);
  let left = Math.min(Math.max(0, available), Math.max(0, attributes.rested_xp ?? 0));
  const bonuses = parts.map((part) => {
    const bonus = Math.min(left, part?.bonus ?? Math.floor(Math.max(0, part) * Math.max(0, rules.multiplier - 1)));
    left -= bonus;
    return bonus;
  });
  const used = bonuses.reduce((total, bonus) => total + bonus, 0);
  if (used > 0) tracker.setStat("rested_xp", attributes.rested_xp - used);
  return bonuses;
}

// Supercharged XP off: an account's is cleared at its next login, so the XP bar shows none.
function settleSuperchargedXp(session) {
  const { attributes } = session.profile("athena").profile.stats;
  if (athenaSeason()?.restedXp && !superchargedXpRules() && attributes.rested_xp) session.profile("athena").setStat("rested_xp", 0);
}

// Quests (the daily challenges): quest items in athena, as in profile0 (quest_state, completion_<objective>).
const questIdOf = (item) => (typeOf(item.templateId) === "quest" ? item.templateId.split(":")[1].toLowerCase() : undefined);
const athenaQuestOf = (item) => getAthenaQuest(questIdOf(item) ?? "");

function activeQuests(tracker) {
  return Object.entries(tracker.profile.items)
    .filter(([, item]) => item.attributes.quest_state === "Active" && athenaQuestOf(item))
    .map(([itemId, item]) => ({ itemId, item, quest: athenaQuestOf(item) }));
}

export function grantAthenaQuest(tracker, questId, { announced = false } = {}) {
  const quest = getAthenaQuest(questId);
  if (!quest) return null;
  const now = new Date().toISOString();
  const attributes = { quest_state: "Active", creation_time: now, last_state_change_time: now, sent_new_notification: announced };
  for (const objective of quest.objectives) attributes[`completion_${objective.name}`] = 0;
  const itemId = crypto.randomUUID();
  tracker.addItem(itemId, { templateId: `Quest:${questId.toLowerCase()}`, attributes, quantity: 1 });
  return itemId;
}

// A challenge done waits, Completed, for the lobby's Collect Rewards (Core-Backend #114): its XP is held back until the
// player collects it. Every build with Battle Royale's daily challenges has that button: 1.8, 1.8.1 and 1.8.2 all pack
// Athena/UI/DailyQuests/DailyQuestsPanel, and 1.7.2 has no athena profile (services/mcp/profile.js) and no
// EFortQuestType::AthenaDailyQuest, so no build is paid at once any more.
//
// DailyQuestsPanel_C::OnQuestsUpdated lists the athena quest manager's quests of EFortQuestType 0xB (AthenaDailyQuest)
// that are Active (EFortQuestState 1) or Completed (2), with the objectives' counts (the checkmark), skips Claimed (3)
// ones, and shows ClaimButton while one is Completed. The button calls ClaimNextCompletedQuestReward(0xB) (1.8.2
// sub_871C00: the Completed quest of that type first in its order), which sends ClaimQuestReward {questId: the item id,
// selectedRewardIndex: -1} for the athena profile (sub_871D10 → sub_871E70 → sub_9F7920, command qword_664D410 =
// "ClaimQuestReward"). Once it succeeds (sub_88FDF0: OnQuestRewardClaimed) the panel claims the next one, until none is
// Completed (OnNoQuestRewardsToClaim); a failed claim ends it too. claimAthenaQuest pays it and makes it Claimed, which
// the panel hides; the next day's refresh clears it.
function completeQuest(session, itemId) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[itemId];
  const quest = athenaQuestOf(item);
  for (const objective of quest.objectives) {
    if (item.attributes[`completion_${objective.name}`] !== objective.count) tracker.setItemAttribute(itemId, `completion_${objective.name}`, objective.count);
  }
  tracker.setItemAttribute(itemId, "quest_state", "Completed");
  tracker.setItemAttribute(itemId, "last_state_change_time", new Date().toISOString());
  // Season 3's challenges (AthenaChallengeBundleQuest, profiles/challenges.js) have no Collect Rewards: 3.0's challenges
  // tab lists their bundles' quests and no claim, so their Battle Stars are paid as they complete, and their bundle
  // counts them.
  // 4.0's hidden challenges (bHidden: Quest_BR_S4W<n>_Cumulative_CompleteAll, done when a week's challenges are, and the
  // cumulative challenges' hidden Quest_BR_S4_Cumulative_Quest<n>) are never shown, so they settle the same way.
  // 11.00's Feats (FortFeatItemDefinition, extractor feat) have no Collect Rewards either: the Career screen shows them from
  // their bundle's progress token, which takes them once done (profiles/challenges.js recordCareerQuest).
  // 12.00's season grants (AthenaSeason12 SeasonGrantsToEveryone: Quest_AB_*_Grant, type Athena, shown nowhere) the same:
  // Brutus's gives his Ghost and Shadow bundle once his 18 tokens are in, which no button collects.
  if (["AthenaChallengeBundleQuest", "AthenaTransientQuest"].includes(quest.type) || quest.hidden || quest.feat || isSeasonGrant(questIdOf(item))) {
    log("Battle Royale", `${session.accountId} completed the challenge ${questIdOf(item)}`);
    claimAthenaQuest(session, itemId);
    giveQuestGiftBox(session, itemId);
    countBundleQuest(session, itemId, (rewardSession, reward) => giveSeasonReward(rewardSession, reward, seasonFunctions), seasonFunctions);
    itemObjectives(session, "HasCompletedQuest", `Quest:${questIdOf(item)}`, 1);
    settleHeldObjectives(session);
    recordCareerQuest(session, itemId);
    return;
  }
  itemObjectives(session, "HasCompletedQuest", `Quest:${questIdOf(item)}`, 1);
  // 11.20's dailies: Chapter 2's Challenges screen has no Collect Rewards, so 🟡 their XP comes as they are done, as its Missions'.
  if (quest.type === "AthenaDailyQuest" && (isSeasonDaily(questIdOf(item)) || quickChallengesCard())) {
    log("Battle Royale", `${session.accountId} completed the daily challenge ${questIdOf(item)}`);
    claimAthenaQuest(session, itemId);
    refillQuickChallenges(session);
    return;
  }
  log("Battle Royale", `${session.accountId} completed ${questIdOf(item)}, waiting for Collect Rewards`);
  collectEarlierRewards(session, itemId, quest);
}

// 2.1 (CL-3825894): "Daily challenge rewards are automatically collected if another challenge is completed in the same
// category. For instance, if you complete a Battle Pass daily challenge but do not "collect" the reward, the reward will
// automatically be collected upon completing the next Battle Pass daily challenge." 2.1's panel is 1.11's: its
// DailyQuestsPanel lists the challenges by EFortQuestType in three categories (AthenaDailyQuest 0xB in DailyQuestList,
// AthenaEvent 0xC in EventQuestList, AthenaBattlePassQuest 0xD in BattlePassList) and claims only from its button, so the
// collecting was Epic's servers': a challenge completing in 2.1 or later collects the Completed ones of its category
// before it, which then show as Claimed. The one just completed waits for Collect Rewards as before.
const autoCollectBuild = 3825894;
const collectedCategories = ["AthenaDailyQuest", "AthenaEvent", "AthenaBattlePassQuest"];
function collectEarlierRewards(session, itemId, quest) {
  if (!(Number(currentBuild()) >= autoCollectBuild) || !collectedCategories.includes(quest.type)) return;
  const tracker = session.profile("athena");
  for (const [otherId, other] of Object.entries(tracker.profile.items)) {
    if (otherId === itemId || other.attributes.quest_state !== "Completed" || athenaQuestOf(other)?.type !== quest.type) continue;
    log("Battle Royale", `${session.accountId}: ${questIdOf(other)} collected on completing ${questIdOf(tracker.profile.items[itemId])} (2.1)`);
    claimAthenaQuest(session, otherId);
  }
}

// 7.10's (CL-4667333) 14 Days of Fortnite challenges each name the gift box their rewards come in (QuestBundle_14DaysOfFortnite's
// QuestInfos' GiftBoxToUse, GB_14DaysofFortnite: its header widget ItemReceived14DaysPresent, Battle Royale's only): the
// bundle's entry for the quest carries it (athena.json giftBox), and the quest's rewards the player now holds (the day's
// cosmetic) are shown in it, as a bundle's completion rewards are in theirs (profiles/challenges.js giveBundleRewards), the
// box's HeaderTemplateId the bundle. No earlier build's bundle names a quest's own box.
// The day's present token (Token:AthenaToken_BR14DaysPresent_S/M/L/XL, a shown reward that stands for the day's reward on
// the challenge before it is done) is held but not listed: Epic's box showed only the cosmetic (CoreV2 #697, footage of
// day 1's GG Ornament). No objective counts the presents.
const unlistedQuestBoxRewards = /^token:athenatoken_br14dayspresent_/i;
function giveQuestGiftBox(session, questItemId) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[questItemId];
  const bundleItem = tracker.profile.items[item?.attributes?.challenge_bundle_id ?? ""];
  const bundle = bundleItem && athenaChallengeBundles()?.[String(bundleItem.templateId).split(":")[1]?.toLowerCase()];
  const giftBox = bundle?.quests.find((entry) => entry.quest === questIdOf(item))?.giftBox;
  if (!giftBox) return;
  const loot = (athenaQuestOf(item)?.rewards ?? []).filter(({ templateId }) => !unlistedQuestBoxRewards.test(templateId)).map(({ templateId, quantity }) => {
    const held = findItem(tracker.profile, templateId);
    return held ? { profileId: "athena", itemId: held, templateId: tracker.profile.items[held].templateId, quantity } : null;
  }).filter(Boolean);
  giveGiftBox(session, giftBox, loot, { HeaderTemplateId: bundleItem.templateId });
}

// ClaimQuestReward on athena: a Completed challenge's rewards, its XP (AthenaSeasonalXP) to the season level and any
// quest it leads to. The Archive's Battle Bucks were never given. One already Claimed gives nothing more.
export function claimAthenaQuest(session, itemId) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[itemId];
  const quest = item && athenaQuestOf(item);
  if (!quest) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No challenge ${itemId}`);
  if (item.attributes.quest_state === "Claimed") return;
  if (item.attributes.quest_state !== "Completed") {
    throw new McpError("errors.com.epicgames.fortnite.quest_not_completed", `Challenge ${itemId} is ${item.attributes.quest_state}`);
  }
  // The Season 7 challenges collected before #381 are paid first, so this one isn't counted among them.
  settleUnpaidBattleStars(session);
  tracker.setItemAttribute(itemId, "quest_state", "Claimed");
  tracker.setItemAttribute(itemId, "last_state_change_time", new Date().toISOString());
  log("Battle Royale", `${session.accountId} collected ${questIdOf(item)}`);
  // 11.10's Dark Reflections challenges give a style of a back bling they also give, hidden, to whoever lacks it
  // (Quest_Hyena_Complete_3_Quests_G: VTID_398 and BID_278_VigilanteBoard): the cosmetic first, as a style needs its item.
  if ((quest.rewards ?? []).some(({ templateId }) => typeOf(templateId) === "cosmeticvarianttoken")) {
    for (const { templateId } of quest.hiddenRewards ?? []) if (typeOf(templateId).startsWith("athena")) grantCosmetic(session, templateId);
  }
  const announced = [];
  for (const { templateId, quantity } of quest.rewards ?? []) {
    // 13.00's quest items scale it by xp_reward_scalar, as its client shows it (0xFFFF8008CAEBFA00): a refilled Quick Challenge.
    if (templateId.toLowerCase() === "accountresource:athenaseasonalxp") addSeasonXp(session, Math.round(quantity * (item.attributes.xp_reward_scalar ?? 1)));
    // Battle Stars (1.11's challenges give 5 or 10; AthenaBattleStar from 7.00, profiles/seasons.js isBattleStars).
    else if (isBattleStars(templateId)) giveChallengeStars(session, quantity);
    else if (typeOf(templateId) === "quest") grantLinkedQuest(tracker, itemId, templateId.split(":")[1], grantAthenaQuest);
    // 4.0's (CL-4039451) challenge rewards: Carbide's and Omega's styles (CosmeticVariantToken, profiles/variants.js), the
    // cumulative challenges' loading screens (and any cosmetic) to the locker, and the weekly challenge token
    // (Token:AthenaBattlePass_S4_WeeklyChallenge_Token, "S4 Weekly Challege Token", a week's CompleteAll reward), which the
    // athena profile holds and the cumulative challenges count (ItemEvent Acquire: Quest_BR_S4_Cumulative_CollectTokens_01
    // to _07, one to seven tokens).
    else if (typeOf(templateId) === "cosmeticvarianttoken") {
      if (grantVariantToken(session, templateId) && announcesVariantToken(templateId)) announced.push(templateId);
    } else if (typeOf(templateId) === "itemaccesstoken") grantAccessToken(session, templateId);
    else if (typeOf(templateId).startsWith("athena")) grantCosmetic(session, templateId);
    else if (typeOf(templateId) === "token") acquireAthenaToken(session, templateId, quantity);
    // 12.00's Manually bundles (profiles/challenges.js grantRewardBundle): Quest_S12_Donut_W1_B gives the next Deadpool week,
    // Quest_AB_Skulldude_Grant Brutus's Ghost and Shadow choice.
    else if (typeOf(templateId) === "challengebundle") grantRewardBundle(session, templateId, seasonFunctions);
    // A challenge's schedule (CoreV2 #1118): 9.30's to 9.41's (CL-7095426 to CL-7609292) Quest_BR_S9_Cumulative_Collect_Glyphs
    // (90 Token:AthenaFortbyte, HasAccumulatedItem) gives Singularity (CID_469_Athena_Commando_F_BattleSuit) and
    // ChallengeBundleSchedule:Season9_Architect_Schedule, her 95 and 100 Fortbyte challenges, which AthenaSeason9's
    // ChallengeSchedulesAlwaysShown lists, locked until held; 8.40's (CL-6005771) Quest_BR_S8_Cumulative_Complete_
    // WeeklyChallenges_01 gives Ruin and Season8_Ruin_Schedule the same way.
    else if (typeOf(templateId) === "challengebundleschedule") grantSchedule(session, templateId, seasonFunctions);
    // 11.10's Storm King banner (Quest_FNM_S11_Revives_DadBro: BannerToken_006_StormKing).
    else if (bannerTemplateId(templateId)) grantQuestBanner(session, templateId, questIdOf(item));
  }
  // 6.02's (CL-4461277) daily challenges each give, hidden, a daily challenge token (the quests' rewards table:
  // Token:Athena_DailyChallenge_Token, Hidden), which the Skull Trooper Challenges' "Complete daily challenges" counts
  // (Quest_BR_Styles_SkullTrooper_Complete_Daily_Challenges: ItemEvent Acquire of that token, 7). The token has no item
  // definition in the client's paks (no such asset in 6.02's 337,735 files), so Epic's servers counted it without the
  // client ever holding it: here too it is counted and no item is added.
  // A hidden token that an objective counts as held is held in athena, as a shown one is: 7.40's Overtime and 8.51's Extra
  // Credit challenge tokens (Token:athena_s7overtime_challenge_token, Token:athena_s8extracredit_challenge_token, FortTokenType
  // items in their paks), which the tier quests' second stages count (Quest_BR_S7_Overtime_CompleteQuests_ChainTest_02, 5;
  // Quest_BR_S8_ExtraCredit_CompleteQuests_ChainTest_01b, 2; HasItem).
  // A hidden cosmetic goes to the locker as a shown one does (CoreV2 #1112): 8.00's (CL-5203069) to 9.x's cumulative
  // challenges Quest_BR_S8_Cumulative_CollectTokens_001 to _010 and Quest_BR_S9_Cumulative_CollectTokens_001 to _010 (one
  // to ten weekly bundle tokens, HasAccumulatedItem) give the week's loading screen hidden (LSID_107_S8Cumulative01 to
  // LSID_116, LSID_131_S9Cumulative01 to LSID_140) and Token:Athena_Fake_Cumulative_LS_<n> shown, the token the client's
  // "unlocked" screen shows; 11.11's (CL-10082788) Quest_BR_Damage_Weapons_Different_AllTypes gives EID_TakeTheElf
  // hidden. Season 4's to 7's cumulative loading screens were shown rewards. The claim gave only a hidden banner, so these
  // completed and the locker never had them.
  giveHiddenTokens(session, quest);
  giveRarityToken(session, quest, questIdOf(item));
  for (const { templateId } of quest.hiddenRewards ?? []) {
    if (typeOf(templateId) === "token") continue;
    if (isHiddenCosmetic(templateId)) { if (!ownsCosmetic(session, templateId)) grantCosmetic(session, templateId); }
    else grantQuestBanner(session, templateId, questIdOf(item));
  }
  // Brutus's Final GHOST or SHADOW Mission (12.10): its styles' "Brutus (Shadow)" screen in the lobby (profiles/variants.js
  // variantTokenGiftBox), the outfit's token first, as the quest lists it.
  if (announced.length) {
    giveGiftBox(session, variantTokenGiftBox, announced.map((templateId) => {
      const tokenItemId = heldVariantTokenItem(tracker.profile, templateId);
      return { profileId: "athena", itemId: tokenItemId, templateId: tracker.profile.items[tokenItemId].templateId, quantity: 1 };
    }));
  }
  // The stage it leads to (Sentinel's tier 99 one after his 10 Fortbytes) counts the tier and what is held at once.
  settleHeldObjectives(session);
}

function giveHiddenTokens(session, quest) {
  for (const { templateId, quantity } of quest.hiddenRewards ?? []) {
    if (typeOf(templateId) !== "token") continue;
    if (isHeldCountedItem(templateId)) acquireAthenaToken(session, templateId, quantity);
    else itemObjectives(session, "Acquire", templateId, quantity);
  }
}

// Season 15's Milestones "Complete Common/Uncommon/Rare/Epic/Legendary Quests" (Quest_S15_Milestone_Complete_CQuest to _LQuest) count
// Token:Athena_S15_Quest_Completed_<rarity>, which no quest gives as a reward: Epic's servers gave it by the finished quest's rarity
// (UFortQuestItemDefinition's new bAthenaGrantRarityToken, set on no asset, so its default holds). 🟡 Which quests counted is Core's reading: the
// weekly and Legendary quests, the day's, a match's and the Milestones; not the Feats or the Battle Pass's own (its styles', which name no rarity; the Mandalorian's armor quests are Epic and count).
// The Battle Pass tab's Epic Quest Rewards (Quest_S15_Style_AlternateStyles_00 to _11, 5 to 80 "Complete Epic Quests", CoreV2 #1245) count the Epic token
// held instead (HasAccumulatedItem), so it goes to athena.
const rarityQuestTypes = ["AthenaChallengeBundleQuest", "AthenaDailyQuest", "AthenaTransientQuest"];
// Season 16's (16.00, CL-15685441) are Token:Athena_Quest_Completed_<rarity>, counted as acquired (Quest_S16_Milestone_Complete_*, and 16.10's Spire quests,
// whose one row takes Uncommon to Legendary) or held (Quest_S16_Style_AlternateStyles_*).
const rarityTokens = { 15: "Token:Athena_S15_Quest_Completed_", 16: "Token:Athena_Quest_Completed_" };
function rarityTokenOf(quest, questId) {
  const token = rarityTokens[athenaSeason()?.seasonNumber];
  if (!token || quest.feat || quest.hidden || !rarityQuestTypes.includes(quest.type)) return null;
  if (!quest.rarity && isStyleQuest(questId)) return null;
  return `${token}${questRarityOf(quest)}`;
}
function giveRarityToken(session, quest, questId) {
  const token = rarityTokenOf(quest, questId);
  if (!token) return;
  const moved = [];
  for (const { itemId, quest: counting } of activeQuests(session.profile("athena"))) {
    for (const objective of counting.objectives) {
      const stat = athenaObjectiveStat(objective.stat ?? "");
      if (stat?.type !== "NumGameplayEvents" || stat.templateId?.toLowerCase() !== token.toLowerCase()) continue;
      moveProgress(session, itemId, objective, 1);
      moved.push(itemId);
    }
  }
  for (const itemId of moved) completeIfDone(session, itemId);
  if (isHeldCountedItem(token)) acquireAthenaToken(session, token, 1);
  else itemObjectives(session, "Acquire", token, 1);
}

// The Epic tokens of quests done before athena held them, topped up at the quest login: as many as the season's Milestone counted, which saw a
// match's quests too, or the Claimed quests of that rarity the profile holds, whichever is more.
function settleRarityTokens(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const season = athenaSeason()?.seasonNumber;
  if (!rarityTokens[season] || profileSeason(profile) !== season) return;
  const claimed = new Map();
  const counted = new Map();
  for (const item of Object.values(profile.items)) {
    const quest = typeOf(item.templateId) === "quest" && athenaQuestOf(item);
    if (!quest || itemSeason(profile, item) !== season) continue;
    const isDone = ["Completed", "Claimed"].includes(item.attributes?.quest_state);
    const token = isDone && rarityTokenOf(quest, questIdOf(item));
    if (token && isHeldCountedItem(token)) claimed.set(token, (claimed.get(token) ?? 0) + 1);
    for (const { name, stat, count } of quest.objectives) {
      const row = athenaObjectiveStat(stat ?? "");
      if (!["NumGameplayEvents", "Acquire"].includes(row?.type) || !row.templateId || !isHeldCountedItem(row.templateId)) continue;
      counted.set(row.templateId, Math.max(counted.get(row.templateId) ?? 0, isDone ? count : item.attributes?.[`completion_${name}`] ?? 0));
    }
  }
  const held = heldQuantities(profile);
  for (const token of new Set([...claimed.keys(), ...counted.keys()])) {
    const missing = Math.max(claimed.get(token) ?? 0, counted.get(token) ?? 0) - (held.get(token.toLowerCase()) ?? 0);
    if (missing > 0) acquireAthenaToken(session, token, missing);
  }
}

// A banner a challenge gives hidden (the quests' rewards table, Hidden): the secret banners of the loading screens.
// From 5.30 (CL-4305896) Road Trip's weeks 8 and 9 lead to Quest_BR_S5_Cumulative_Quest8 and _Quest9 (hidden, done by
// the interact the gameserver reports, interact_athena_s5_cumulative_quest_08 and _09), whose only reward is
// HomebaseBannerIcon:BRSeason05Crown and BRSeason05Glyph; 6.00's (CL-4402180) Hunting Party has them on its even weeks,
// Quest_BR_S6_Cumulative_Quest2 (BRSeason06Werewolf) and _Quest4, _6, _8 and _10 (still BRSeason05Crown in 6.00's to
// 6.02's files, as the data is given). The claim paid only a hidden reward that was a token (6.02's daily challenge
// token), so these quests completed and gave nothing. A banner goes to profile0, where the banner editor finds it
// (common_core from 3.5), once; other hidden rewards are left as they were.
function grantQuestBanner(session, templateId, questId) {
  const banner = bannerTemplateId(templateId);
  if (!banner || findItem(session.profile("profile0").profile, banner)) return;
  grant(session, banner, 1);
  log("Battle Royale", `${session.accountId} got the banner ${banner}, ${questId}'s reward`);
}

// The held-counted tokens of challenges collected before their hidden ones were held (claimAthenaQuest): what the Claimed
// quests the profile holds gave of such a token, shown and hidden, tops up what athena holds, at the quest login. Shown
// tokens and bundle steps' were always held, so this adds only what hidden rewards never gave.
function settleHiddenTokens(session) {
  const tracker = session.profile("athena");
  const given = new Map();
  for (const item of Object.values(tracker.profile.items)) {
    const quest = item.attributes?.quest_state === "Claimed" && athenaQuestOf(item);
    for (const { templateId, quantity } of quest ? [...(quest.rewards ?? []), ...(quest.hiddenRewards ?? [])] : []) {
      const id = templateId.toLowerCase();
      if (typeOf(id) === "token" && isHeldCountedItem(id)) given.set(id, { templateId, quantity: (given.get(id)?.quantity ?? 0) + quantity });
    }
  }
  for (const [id, { templateId, quantity }] of given) {
    const held = Object.values(tracker.profile.items).filter((item) => item.templateId.toLowerCase() === id)
      .reduce((sum, item) => sum + (item.quantity ?? 0), 0);
    if (held < quantity) acquireAthenaToken(session, templateId, quantity - held);
  }
}

// A quest the season grants everyone that counts a token's Acquire (12.00's Quest_AB_Skulldude_Grant: 18
// Token:AthenaBattlePass_SkullDudeBundle_Token, one each step of a MissionBundle_S12_Week_* bundle, "Complete at least 18 of
// Brutus' Briefing Challenges") was held from the season's start on Epic's servers, so it counted every one of the season's
// tokens. A profile that did briefings before Core gave the quest or held the token (12.00's first overlays) catches up at
// the quest login: the held bundles' completion steps reached top the token up (counted as acquired), and the quest counts
// what is held.
// So does a quest that counts the Acquire of a token only one bundle's completion step gives (CoreV2 #1119): 9.00's
// (CL-6337466) Quest_BR_S9_Fortbyte_11 to _20, "Completing 6 challenges from Week 1" to "Week 10", count 1
// Token:Fortbyte_WeeklyChallengesComplete_Week1 to _Week10, which QuestBundle_S9_Week_001 to _010 give at 6 challenges
// done (their second count-6 BundleCompletionRewards step). On Epic's servers each Fortbyte was held before its week
// opened (9.41's Season9_Free_Schedule opens Week 2 on day 9 and Week 3 on day 16; Season9_Fortbyte_Schedule gives
// Fortbyte 12 on day 0 and 13 on day 16), so the token always counted. On Core a week done before its Fortbyte was held
// (the Fortbytes come with the Battle Pass and need the LobbySeason9 event, events/fortbytes.js) or before the step was
// paid never counted, and the Fortbyte stayed at 0/1. Tokens many bundles give (the weekly challenge and bundle tokens,
// the daily challenge token) are counted as they come, as before.
const singleStepTokensCache = new WeakMap();
function singleBundleStepTokens() {
  const bundles = athenaChallengeBundles() ?? {};
  if (singleStepTokensCache.has(bundles)) return singleStepTokensCache.get(bundles);
  const givers = new Map();
  for (const [bundleId, bundle] of Object.entries(bundles)) {
    for (const { rewards } of bundle.completionSteps ?? []) {
      for (const { templateId } of rewards ?? []) {
        const id = templateId.toLowerCase();
        if (typeOf(id) === "token") givers.set(id, (givers.get(id) ?? new Set()).add(bundleId));
      }
    }
  }
  const tokens = new Set([...givers].filter(([, ids]) => ids.size === 1).map(([id]) => id));
  singleStepTokensCache.set(bundles, tokens);
  return tokens;
}

function settleSeasonGrantTokens(session) {
  const tracker = session.profile("athena");
  const counted = new Map();
  const stepTokens = singleBundleStepTokens();
  for (const { itemId, item, quest } of activeQuests(tracker)) {
    const seasonGrant = isSeasonGrant(questIdOf(item));
    for (const objective of quest.objectives) {
      if (objective.itemEvent !== "Acquire" || typeOf(objective.item ?? "") !== "token") continue;
      if (!seasonGrant && !stepTokens.has(objective.item.toLowerCase())) continue;
      counted.set(objective.item.toLowerCase(), [...(counted.get(objective.item.toLowerCase()) ?? []), { itemId, objective }]);
    }
  }
  if (!counted.size) return;
  const heldCount = (id) => Object.values(tracker.profile.items).filter((item) => item.templateId.toLowerCase() === id)
    .reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  const stepped = new Map();
  for (const item of Object.values(tracker.profile.items)) {
    const bundle = typeOf(item.templateId) === "challengebundle" && athenaChallengeBundles()?.[item.templateId.split(":")[1]?.toLowerCase()];
    if (!bundle?.completionSteps) continue;
    const done = item.attributes?.num_quests_completed ?? 0;
    for (const { count, rewards } of bundle.completionSteps) {
      if (count < 0 ? done < bundle.quests.length : done < count) continue;
      for (const { templateId, quantity } of rewards ?? []) {
        const id = templateId.toLowerCase();
        if (counted.has(id)) stepped.set(id, { templateId, quantity: (stepped.get(id)?.quantity ?? 0) + (quantity ?? 1) });
      }
    }
  }
  for (const [id, { templateId, quantity }] of stepped) {
    const held = heldCount(id);
    if (held < quantity) acquireAthenaToken(session, templateId, quantity - held);
  }
  for (const [id, entries] of counted) {
    const held = heldCount(id);
    for (const { itemId, objective } of entries) {
      const count = Math.min(held, objective.count) - (tracker.profile.items[itemId]?.attributes[`completion_${objective.name}`] ?? 0);
      if (count > 0 && tracker.profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, count);
    }
  }
}

// The schedules of challenges collected before a challenge's schedule was given (claimAthenaQuest, CoreV2 #1118): a Claimed
// challenge the profile holds gives the schedule it names, at the quest login, unless the profile holds it or it was done
// and cleaned up (profiles/challenges.js). Only in the profile's own season: another season's challenges are kept aside.
function settleQuestSchedules(session) {
  const { profile } = session.profile("athena");
  if (profileSeason(profile) !== athenaSeason()?.seasonNumber) return;
  for (const item of Object.values(profile.items)) {
    if (item.attributes?.quest_state !== "Claimed") continue;
    for (const { templateId } of athenaQuestOf(item)?.rewards ?? []) {
      if (typeOf(templateId) !== "challengebundleschedule" || scheduleCleanedUp(profile, templateId.split(":")[1])) continue;
      if (findItem(profile, templateId)) continue;
      log("Battle Royale", `${session.accountId}: ${templateId}, ${questIdOf(item)}'s reward, given (CoreV2 #1118)`);
      seasonFunctions.grantChallengeSchedule(session, templateId);
    }
  }
}

// A hidden reward that is a locker cosmetic (AthenaLoadingScreen, AthenaDance, AthenaBackpack...); a CosmeticVariantToken
// is not one.
const isHiddenCosmetic = (templateId) => typeOf(templateId).startsWith("athena");

// The hidden banners and cosmetics of challenges collected before they were given (above): a Claimed challenge the profile
// holds gives the banner or cosmetic it names to an account that lacks it, at the quest login.
function settleHiddenBanners(session) {
  for (const item of Object.values(session.profile("athena").profile.items)) {
    if (item.attributes?.quest_state !== "Claimed") continue;
    for (const { templateId } of athenaQuestOf(item)?.hiddenRewards ?? []) {
      if (isHiddenCosmetic(templateId)) { if (!ownsCosmetic(session, templateId)) grantCosmetic(session, templateId); }
      else if (typeOf(templateId) !== "token") grantQuestBanner(session, templateId, questIdOf(item));
    }
  }
}

// 4.0's (CL-4039451) notes: "New this season: Completing challenges after reaching tier 100 in the Battle Pass will grant
// you 100 Seasonal XP per star." So from Season 4 a challenge's Battle Stars, once the Battle Pass is at its last tier,
// are 100 season XP each; 0 before Season 4 or below the last tier (the stars then go to the tiers, profiles/seasons.js).
const overflowStarXpSeason = 4;
const xpPerOverflowStar = 100;
const overflowStarXp = (profile) => ((athenaSeason()?.seasonNumber ?? 0) >= overflowStarXpSeason && athenaSeason().numBookLevels > 0
  && (profile.stats.attributes.book_level ?? 1) >= athenaSeason().numBookLevels ? xpPerOverflowStar : 0);

// A challenge's Battle Stars: to the Battle Pass (profiles/seasons.js), or past its last tier season XP (overflowStarXp).
function giveChallengeStars(session, quantity) {
  const { profile } = session.profile("athena");
  if (overflowStarXp(profile)) addSeasonXp(session, quantity * overflowStarXp(profile));
  else addBookXp(session, quantity, seasonFunctions);
}

// Core-Backend #381: Season 7's Battle Stars (AccountResource:AthenaBattleStar, profiles/seasons.js isBattleStars) went
// astray before Core knew them. A season level's stars were granted to profile0 as an item, which Epic's profile never
// held, and listed in the GB_BattlePass box as cards; a challenge's were never given. They are paid once, the first time
// the profile is in Season 7 on a Season 7 build: the stars that item holds go to the pass as a level's do (the item goes,
// and its cards with it from a box not yet opened), and each of Season 7's challenges the profile holds Claimed pays its
// stars as a challenge does. The tiers they reach give their rewards in a GB_BattlePass box, as a match's do. Only the
// challenges of Season 7's own schedules count (itemSeason): 7.00's data gives the earlier seasons' quests it still holds
// (the dailies, Season 4's to 6's hidden cumulative quests) AthenaBattleStar too, and a daily collected on 6.31 the same
// day was paid then, so a Season 7 daily collected before the fix stays unpaid (🟡 a day's 5 stars at most each). A
// bundle cleaned up since (profiles/challenges.js) is no longer held, nor are its stars paid. coreMigrations notes it
// (Core's, never sent), and a claim runs it first (claimAthenaQuest), so a challenge collected since is never paid twice.
const unpaidStarSeason = 7;
const unpaidStarMigration = "season7BattleStars";
const strayBattleStars = "AccountResource:athenabattlestar";
function settleUnpaidBattleStars(session) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  if (migrated(profile, unpaidStarMigration) || athenaSeason()?.seasonNumber !== unpaidStarSeason || profileSeason(profile) !== unpaidStarSeason) return;
  profile.coreMigrations = [...(profile.coreMigrations ?? []), unpaidStarMigration];
  let levelStars = 0;
  if (session.hasProfile(giftBoxProfile)) {
    const account = session.profile(giftBoxProfile);
    const stray = Object.entries(account.profile.items).filter(([, item]) => sameId(item.templateId, strayBattleStars));
    const strayIds = new Set(stray.map(([itemId]) => itemId));
    for (const [itemId, item] of stray) {
      levelStars += item.quantity ?? 0;
      account.removeItem(itemId);
    }
    for (const [boxId, box] of strayIds.size ? heldGiftBoxes(account.profile) : []) {
      if (!sameId(box.templateId, battlePassGiftBox)) continue;
      const lootList = (box.attributes.lootList ?? []).filter((loot) => !strayIds.has(loot.itemGuid));
      if (lootList.length === (box.attributes.lootList ?? []).length) continue;
      if (lootList.length) account.setItemAttribute(boxId, "lootList", lootList);
      else account.removeItem(boxId);
    }
  }
  const challengeStars = Object.values(profile.items)
    .filter((item) => item.attributes?.quest_state === "Claimed" && itemSeason(profile, item) === unpaidStarSeason)
    .map((item) => (athenaQuestOf(item)?.rewards ?? []).filter(({ templateId }) => isBattleStars(templateId)).reduce((sum, { quantity }) => sum + quantity, 0))
    .filter((stars) => stars > 0);
  if (!levelStars && !challengeStars.length) return;
  if (levelStars > 0) addBookXp(session, levelStars, seasonFunctions);
  for (const stars of challengeStars) giveChallengeStars(session, stars);
  log("Battle Royale", `${session.accountId}: Season 7's unpaid Battle Stars paid (#381): ${levelStars} from season levels,`
    + ` ${challengeStars.reduce((sum, stars) => sum + stars, 0)} from ${challengeStars.length} challenges`);
}

// A token an athena challenge gives (4.0's weekly challenge token): held in the athena profile, its count in one item, and
// counted by the challenges that wait for it (Acquire).
function acquireAthenaToken(session, templateId, quantity) {
  const tracker = session.profile("athena");
  const itemId = Object.keys(tracker.profile.items).find((id) => tracker.profile.items[id].templateId.toLowerCase() === templateId.toLowerCase());
  if (itemId) tracker.setQuantity(itemId, (tracker.profile.items[itemId].quantity ?? 0) + quantity);
  else tracker.addItem(crypto.randomUUID(), { templateId, attributes: { item_seen: false }, quantity });
  log("Battle Royale", `${session.accountId} got ${quantity} ${templateId}`);
  itemObjectives(session, "Acquire", templateId, quantity);
  // HasAccumulatedItem counts what comes in while the challenge is open too, so one a season keeps past its end (6.00's
  // Calamity and Dire on 7.00, profiles/seasons.js keptPast) counts on after the season-end tokens went aside (CoreV2 #954).
  itemObjectives(session, "HasAccumulatedItem", templateId, quantity);
  settleHeldItemObjectives(session);
}

// What a profile holds of each template id, in lower case.
function heldQuantities(profile) {
  const held = new Map();
  for (const { templateId, quantity } of Object.values(profile.items)) {
    const id = templateId.toLowerCase();
    held.set(id, (held.get(id) ?? 0) + (quantity ?? 0));
  }
  return held;
}

// Objectives that count an item held (ItemEvent HasItem, Core-Backend #332): 6.00's Calamity and Dire colours
// (Quest_BR_S6_Complete_WeeklyChallenges_ProgressiveA_01 to _03, 10, 25 and 50 weekly challenges; _ProgressiveB_, 20, 40
// and 60: Token:AthenaBattlePass_WeeklyChallenge_Token, one a weekly challenge, their colours' tokens VTID_046 to _048 and
// VTID_039, _040 and _040_Color3) and Season 5's and 6's Road Trip and Hunting Party 8 and 9 (the weekly bundle token):
// the count athena holds, up to the objective's, so the tokens held before the challenge came count too.
// From 7.00 (CL-4629139) those quests, and the later seasons' like them, name HasAccumulatedItem instead (gamedata/athena.js
// heldItemEvents): Season 7's and 8's outfit styles and cumulative mystery outfits (weekly challenge tokens), and 9.00's
// (CL-6337466) Rox, Sentinel, Vendetta, Bunker Jonesy, Luxe, Masako and Stormtracker unlocks (Token:AthenaFortbyte, 5 to 90;
// weekly challenge tokens, 10 to 65) and Quest_BR_S9_Cumulative_CollectTokens_001 to _010 (the weekly bundle token, 1 to
// 10). 🟡 Those tokens are never spent, so what athena holds is what was accumulated.
// A cosmetic's Acquire is counted the same, not as it comes in: Season 14's Quest_Style_WasabiB_Q01, Wolverine's classic style, counts
// CID_841, which his sixth challenge's bundle gives (from 14.20, CL-14354056) and an account may have had before. Not a copy that is only lent.
const countedHeldItems = (objective, profile) => {
  const { itemEvent, item } = objective;
  if (item && itemEvent === "Acquire" && typeOf(item).startsWith("athena") && !isLentCosmetic(profile, item)) return [item.toLowerCase()];
  return heldItemsOf(objective);
};
function settleHeldItemObjectives(session) {
  const tracker = session.profile("athena");
  // Counted once for all the objectives (a full locker holds thousands of items), and again once one of them moved: a
  // challenge done gives items of its own.
  let held = null;
  for (const { itemId, quest } of activeQuests(tracker)) {
    for (const objective of quest.objectives) {
      const items = countedHeldItems(objective, tracker.profile);
      if (!items.length) continue;
      held ??= heldQuantities(tracker.profile);
      const count = Math.min(items.reduce((sum, id) => sum + (held.get(id) ?? 0), 0), objective.count) - (tracker.profile.items[itemId]?.attributes[`completion_${objective.name}`] ?? 0);
      if (count > 0 && tracker.profile.items[itemId]?.attributes.quest_state === "Active") {
        addProgress(session, itemId, objective, count);
        held = null;
      }
    }
  }
}

// Objectives that count an item event (4.0: Acquire of a token, HasCompletedQuest of a challenge) on the open challenges.
// All of them move before any completes: a completed one settles the counts of the items held (settleHeldItemObjectives),
// which a challenge not yet moved would then have the same token added to again. 13.00's punch cards count one token with
// up to six tiers at once, so the 5th Legacy left the later tiers at 6.
// 15.00's (CL-14835335) Quest_S15_Cosmos_Q07b, "Complete a Legendary Quest", names its tokens in its stat row instead (Acquire, any of
// Token:athena_sr_s15_w01 to _w15, which the week's Legendary Quests give hidden).
const countsItemEvent = ({ itemEvent, item, stat }, event, templateId) => {
  if (item) return itemEvent === event && item.toLowerCase() === templateId.toLowerCase();
  const row = stat && athenaObjectiveStat(stat);
  return row?.type === event && (row.templateId ?? "").toLowerCase().split(",").some((id) => id.trim() === templateId.toLowerCase());
};
function itemObjectives(session, event, templateId, count) {
  const moved = [];
  for (const { itemId, quest } of activeQuests(session.profile("athena"))) {
    for (const objective of quest.objectives.filter((candidate) => countsItemEvent(candidate, event, templateId))) {
      moveProgress(session, itemId, objective, count);
      moved.push(itemId);
    }
  }
  for (const itemId of moved) completeIfDone(session, itemId);
}

function addProgress(session, itemId, objective, count) {
  moveProgress(session, itemId, objective, count);
  completeIfDone(session, itemId);
}

function moveProgress(session, itemId, objective, count) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[itemId];
  const key = `completion_${objective.name}`;
  const value = Math.min((item.attributes[key] ?? 0) + count, objective.count);
  if (item.attributes[key] !== value) {
    tracker.setItemAttribute(itemId, key, value);
    // Logged so a challenge that never moves (Core-Backend #92's "Search Chests" at 0/5 after a match) shows whether
    // its progress reached the backend at all.
    log("Battle Royale", `${session.accountId}: ${questIdOf(item)} ${objective.name} ${value}/${objective.count}`);
  }
}

function completeIfDone(session, itemId) {
  const item = session.profile("athena").profile.items[itemId];
  // A challenge that completed before this one may have taken it out of the profile (a Legacy's bundle).
  if (item?.attributes.quest_state !== "Active") return;
  const quest = athenaQuestOf(item);
  const done = quest.objectives.filter((other) => (item.attributes[`completion_${other.name}`] ?? 0) >= other.count).length;
  if (done >= objectivesNeeded(quest)) completeQuest(session, itemId);
}

// Objectives that count the season level (3.0's Quest_BR_LevelUp_SeasonLevel_25 and _50: ItemEvent
// HasLeveledUpAthenaSeason, "Reach Season Level 25"): the level reached, up to the count.
function settleLevelObjectives(session) {
  const level = session.profile("athena").profile.stats.attributes.level ?? 1;
  for (const { itemId, item, quest } of activeQuests(session.profile("athena"))) {
    for (const objective of quest.objectives.filter((candidate) => candidate.itemEvent === "HasLeveledUpAthenaSeason")) {
      const count = Math.min(level, objective.count) - (item.attributes[`completion_${objective.name}`] ?? 0);
      if (count > 0 && session.profile("athena").profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, count);
    }
  }
}

// Objectives that count the Battle Pass tier (ItemEvent HasLeveledUpBattlePass, first in 7.40's data, CL-5046157): 7.40's
// Overtime Quest_BR_S7_Overtime_CompleteQuests_ChainTest_01, _03 and _05 (tiers 47, 71 and 87, each leading to the stage
// that gives the Snowboarder's, Yeti's and Durrr Burger PJs' style; still in 8.x's and 9.00's data), 8.50's and 8.51's
// Extra Credit Quest_BR_S8_ExtraCredit_CompleteQuests_ChainTest_01a, _02a and _03a (tiers 23, 71 and 87: Medusa, Fire Elf
// and Master Key, then their style stages), 9.00's (CL-6337466) Fortbytes Quest_BR_S9_Fortbyte_06 to _10, "Awarded at
// Battle Pass Tier 20" to "100" (the Fortbyte's number is its quest's Weight: _07, tier 40, is #25), and Sentinel's
// Quest_BR_S9_Rooster_CollectGlyphs_01_B (tier 99). The tier reached (book_level), up to the count, however it was
// reached: Battle Stars, bought tiers or the bundle's 25.
function settleBattlePassLevelObjectives(session) {
  const tier = session.profile("athena").profile.stats.attributes.book_level ?? 1;
  for (const { itemId, item, quest } of activeQuests(session.profile("athena"))) {
    for (const objective of quest.objectives.filter((candidate) => candidate.itemEvent === "HasLeveledUpBattlePass")) {
      const count = Math.min(tier, objective.count) - (item.attributes[`completion_${objective.name}`] ?? 0);
      if (count > 0 && session.profile("athena").profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, count);
    }
  }
}

// The objectives that count what the profile holds rather than an event (the Battle Pass tier, the season level, the items
// held), whenever they can have moved: the tier (profiles/seasons.js settleSeasonRewards), a token, a quest collected or
// given (the stage it leads to), and at quest login, so a quest that comes past its count completes. The season level is
// held too: 12.00's (CL-11556442) Golden Agent styles (MissionBundle_S12_Superlevel's quest_style_superlevel_* quests,
// HasLeveledUpAthenaSeason to levels 100 and on, RequiresBattlePass) are given when the pass is bought, which may be long
// past their level, and complete at once rather than at the next XP or quest login.
function settleHeldObjectives(session) {
  settleLevelObjectives(session);
  settleBattlePassLevelObjectives(session);
  settleHeldItemObjectives(session);
}

// Objectives that count the season XP gained (5.0's progressive challenges, Core-Backend #307: Drift's and Ragnarok's
// Quest_BR_S5_Gain_SeasonXP_ProgressiveA/B_01 to _05, ItemEvent HasGainedAthenaSeasonXp, 10,000 to 500,000 XP): each
// award's XP, from when the challenge is open (Ragnarok's open at tier 100), and past the last season level too, as the
// XP is gained even where the level keeps none of it. Season 4's Carbide and Omega count the level instead
// (settleLevelObjectives). 6.00's (CL-4402180) Calamity and Dire (Quest_BR_S6_Gain_SeasonXP_ProgressiveA/B_01 to _05,
// "athena_season_xp_gained", 20,000 to 250,000 XP, their stages' tokens VTID_041 to _045 and VTID_037, _038 and _049 to
// _051) name the event GainAthenaSeasonXp, counted the same (Core-Backend #332).
const gainedXpEvents = ["HasGainedAthenaSeasonXp", "GainAthenaSeasonXp"];
function gainedXpObjectives(session, amount) {
  if (!(amount > 0)) return;
  for (const { itemId, quest } of activeQuests(session.profile("athena"))) {
    for (const objective of quest.objectives.filter((candidate) => gainedXpEvents.includes(candidate.itemEvent))) {
      if (session.profile("athena").profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, amount);
    }
  }
}

// Objectives Core counts from the match results the gameserver reports (battleroyale/recordresults): the placement
// ones (AthenaRank: "play matches", "top 25 in solo") and eliminations with any weapon. The gameserver's quest manager
// counts the rest (eliminations by weapon, chests and ammo boxes opened, players outlived) and sends them with
// UpdateQuests; those two kinds are left out of what it sends, so a match counts once (🟡).
// The playlists' tags (PvPTags rows Athena.Playlist.Solo, .Duo, .Squad and 1.10's .FiftyFifty, which 50v50's
// complete_athena_50v50 asks for), and from 1.11 the event queues', Athena.Playlist.Event.<N> for the playlist of queue
// AthenaEvent<N> (15 Event.1, 13 .2, 14 .3, 17 .4, 12 .5, 16 .6, 18 .7, 19 .8: events/ltms.js eventQueueOfPlaylist), which
// the LTMs' complete_athena_event_<N> ask for (Core-Backend #195); 3.5.1's playlists are tagged by their own PlaylistId
// (events/ltms.js eventTagOfPlaylist). An LTM whose stats name its playlist asset's own tag (GameplayTagContainer:
// 8.40's Air Royale, Athena.Playlist.Goose.Duos, for complete_athena_goose; 8.50's Endgame, Athena.Playlist.Ashton, for
// complete_athena_ashton and the win rows) is counted by that tag on its builds (events/ltms.js ltmPlaylistTag), which the
// Athena.Playlist rows match too.
// (Looked up when a match is recorded: events/ltms.js imports this module's importers, so it isn't there at load.)
const playlistTags = { 2: "athena.playlist.solo", 10: "athena.playlist.duo", 9: "athena.playlist.squad", 11: "athena.playlist.fiftyfifty" };
const playlistTagOf = (playlistId) => playlistTags[playlistId] ?? ltmPlaylistTag(playlistId)?.toLowerCase()
  ?? (eventTagOfPlaylist(playlistId) ? `athena.playlist.event.${eventTagOfPlaylist(playlistId)}` : "athena.playlist");
const tagMatches = (tags, tag) => !tags || tags.toLowerCase().split(",").map((one) => one.trim())
  .every((wanted) => tag === wanted || tag.startsWith(`${wanted}.`));
// CoreV2's report also names the match's own quest context (contextTags: the game mode's GameContextTags, which every
// stat event of the match carries, CoreV2 #1079), and then a row counts when each of its context tags is one of them or a
// parent of one, as the server's matcher has it (FGameplayTagContainer::HasAll). Two playlists can share an id: 12.21's
// Operation: Dropzone (Playlist_Rumble_Op, Athena.Playlist.Spygames) and Team Rumble (Playlist_Respawn_24) are both 280, so
// the id named Team Rumble's tag and Spy Games' win_match_operation and eliminate_players_operation never moved.
const contextTagsOf = (contextTags) => (Array.isArray(contextTags)
  ? contextTags.filter((one) => typeof one === "string" && one.trim()).slice(0, 200).map((one) => one.trim().toLowerCase()) : []);
const contextMatches = (tags, context) => !tags || tags.toLowerCase().split(",").map((one) => one.trim()).filter(Boolean)
  .every((wanted) => context.some((tag) => tag === wanted || tag.startsWith(`${wanted}.`)));

const onlyPlayers = (tags) => (tags ?? "").split(",").map((one) => one.trim().toLowerCase()).filter(Boolean).join(",") === "homebase.class";
// A Creative match (7.00+, Playlist_PlaygroundV2, whose context tag is Athena.Creative) has no place, so it reports no
// results: its AthenaRank rows (complete_athena_creative_mode, 7.10's "Start or join a Creative server") come from the
// gameserver's UpdateQuests as the player leaves the server (CoreV2 #676).
const creativeContext = (row) => (row.contextTags ?? "").trim().toLowerCase() === "athena.creative";
function countedFromResults(stat) {
  const row = stat && athenaObjectiveStat(stat);
  // A kill row with a condition is a kill somewhere (3.0's challenges: "Source.Tags HasTag Athena.Location.POI.FatalFields
  // || ..."), which the match results can't tell, so the gameserver counts it. The results' kills are players: a row whose
  // target isn't one (6.20's Fortnitemares Cube Monsters, killingblow_athena_deimos_monster, _fiend and _brute: target
  // NPC.CharacterType) is the gameserver's too, which sends its kills with UpdateQuests.
  return (row?.type === "AthenaRank" && !creativeContext(row)) || (row?.type === "Kill" && onlyPlayers(row.sourceTags) && onlyPlayers(row.targetTags) && !row.condition);
}

// An AthenaRank row's condition: the match's place (Athena.Rank <=25) or, from 2.2's "Play matches with a friend"
// (AthenaDaily_Friend's complete_athena_friend, SquadFriend.Count > 0), how many of the player's friends were in their
// squad (squadFriends, battleroyale/recordresults), or from 3.0's "Play matches with at least 1 elimination"
// (complete_athena_with_a_killingblow, Athena.Kills >= 1) the player's eliminations. 3.0's server builds the same
// variables for a condition (0xE6EE10: Athena.Rank, Athena.Kills and SquadFriend.Count from the player state's Place,
// KillScore and friends in the squad). 11.00's rows join several with && (Feat_Season11_WinSoloManyElims's
// win_solo_10_kills "Athena.Rank == 1 && Athena.Kills >= 10"; Unfused_03's complete_athena_duo_or_squad_top_5
// "Athena.Rank <= 5 && Athena.MaxTeamSize >1 && Athena.MaxTeamSize <5", context Athena.Playlist, so the playlist's
// MaxTeamSize tells a duo or squad from a solo), each of which has to hold; a variable Core has no value for holds.
// 9.30's "thank the Bus Driver and finish top 20" (thank_fds_location_bus_driver_and_top20) also has "Source.Tags HasTag
// Gameplay.Action.Player.ThankBusDriver", which CoreV2 reports among the player's source tags when they thanked: without
// it (or from an older CoreV2) the place alone doesn't count. Any other tag clause holds, as CoreV2 may not report its tag:
// of the placement rows of every build's data only 11.10's play_creative_hyena_* have one.
const conditionTags = ["gameplay.action.player.thankbusdriver"];
const conditionValues = { "athena.rank": "place", "athena.kills": "kills", "squadfriend.count": "squadFriends", "athena.maxteamsize": "maxTeamSize" };
const comparisons = { "<=": (a, b) => a <= b, "==": (a, b) => a === b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, ">": (a, b) => a > b };
function clauseMet(clause, values) {
  const wanted = /^\s*Source\.Tags\s+HasTag\s+([\w.]+)\s*$/i.exec(clause)?.[1].toLowerCase();
  if (conditionTags.includes(wanted)) return contextMatches(wanted, values.sourceTags ?? []);
  const match = /([A-Za-z.]+)\s*(<=|==|>=|<|>)\s*(\d+)/.exec(clause);
  const key = match && conditionValues[match[1].toLowerCase()];
  if (!key || values[key] === undefined || values[key] === null) return true;
  return comparisons[match[2]](values[key], Number(match[3]));
}
export function conditionMet(condition, values) {
  const text = String(condition ?? "").trim();
  if (!text) return true;
  return text.split("||").some((either) => either.split("&&").every((clause) => clauseMet(clause, values)));
}

// 8.50's Endgame wins of each side (win_athena_ashton_side_a, source Athena.LTM.Ashton.Hero; _side_b,
// Athena.LTM.Ashton.Villain) name the winner's side by a source tag, which a place alone doesn't tell, so CoreV2 reports
// each player's side ("hero" or "villain") and a row naming a side counts only that side's players. A result without
// one (an older CoreV2) counts neither.
const sideTags = { "athena.ltm.ashton.hero": "hero", "athena.ltm.ashton.villain": "villain" };
function sideMatches(sourceTags, side) {
  const sides = (sourceTags ?? "").toLowerCase().split(",").map((one) => sideTags[one.trim()]).filter(Boolean);
  return sides.length === 0 || sides.includes(side);
}

// A placement row can ask for something of the player besides the place, by its source tags: 14.00's "win as Doctor Doom"
// (quest_awakenings_hightowerdate_q04: the outfit's Cosmetics.QuestsMetaData.Awakening.HightowerDate) and "win with a
// friend" (quest_s14_punchcard_winwithfriend: Quest.Metadata.PlayedWithSquadFriend, whom the backend knows itself).
// 12.50's "place top 10 after landing at Dirty Docks" (Granted.Athena.Quest.Landed.DirtyDocks) asks for a quest ability's
// tag, whose effect lasts the match (GE_Quest_TagCarrier: Infinite, with Gameplay.Effect.PersistOnDeath).
// CoreV2 reports each player's source tags with every Cosmetics tag of their outfit; a report without one (an older CoreV2,
// an outfit it couldn't read) leaves these rows counting by the place. So do the PC Bang bundles', 11.00's
// Athena.HardcoreModifier and 10.30's "land in a Rift Zone and finish top 10" (Athena.Quests.RiftZones.LandedInZone, which
// CoreV2 doesn't report: 🟡 whether the zones give the pawn the tags its ability checks isn't known).
const reportedTags = ["cosmetics.questsmetadata.", "granted.athena.quest."];
const playedWithFriendTag = "quest.metadata.playedwithsquadfriend";
function sourceMatches(sourceTags, reported, squadFriends) {
  const asked = (sourceTags ?? "").split(",").map((one) => one.trim().toLowerCase());
  if (asked.includes(playedWithFriendTag) && !(squadFriends > 0)) return false;
  const needed = asked.filter((one) => reportedTags.some((prefix) => one.startsWith(prefix)));
  return !reported.some((tag) => tag.startsWith("cosmetics.")) || contextMatches(needed.join(","), reported);
}

// 3.0's "in a single match" challenges (singleMatch, bAthenaMustCompleteInSingleMatch: "Eliminate 5 players in a single
// match") keep a match's progress only when the match completes them: the server's quest manager clears the rest
// (UFortQuestManager::UpdateStatsForSingleMatchQuests, 3.0 0xED1EC0, before its progress is saved). The gameserver holds
// theirs back the same way (CoreV2), and those counted from the match results here count only a match that reaches the
// objective's count.
export function recordMatchProgress(session, playlistId, { place, kills, squadFriends = 0, side = null, maxTeamSize = null, contextTags = null, sourceTags = null,
  playlistTag = null }) {
  const context = contextTagsOf(contextTags);
  const reported = contextTagsOf(sourceTags);
  const tag = context.length ? null : playlistTag?.toLowerCase() ?? playlistTagOf(playlistId);
  const inContext = (row) => (context.length ? contextMatches(row.contextTags, context) : tagMatches(row.contextTags, tag));
  for (const { itemId, quest } of activeQuests(session.profile("athena"))) {
    for (const objective of quest.objectives) {
      const row = countedFromResults(objective.stat) && athenaObjectiveStat(objective.stat);
      if (!row || !inContext(row) || !sideMatches(row.sourceTags, side) || !sourceMatches(row.sourceTags, reported, squadFriends)) continue;
      let count = row.type === "AthenaRank" ? (conditionMet(row.condition, { place, kills, squadFriends, maxTeamSize, sourceTags: reported }) ? 1 : 0) : kills;
      if (quest.singleMatch && count < objective.count) count = 0;
      // A once-a-match challenge (oncePerMatch, bAthenaUpdateObjectiveOncePerMatch: 11.00's Quest_S11_W01a_07 "Eliminations
      // in different matches", Unfused_06) moves one a match, however many eliminations the match had, as the server's
      // quest manager moves it once (CoreV2's SendStatEvent). Data extracted before the extractor kept the flag lacks it.
      if (quest.oncePerMatch) count = Math.min(count, 1);
      if (count > 0 && session.profile("athena").profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, count);
    }
  }
}

// A single-match challenge (singleMatch) keeps a match's progress only when the match completes it: the server's quest
// manager clears the rest before its progress is saved (UFortQuestManager::UpdateStatsForSingleMatchQuests, 3.0 0xED1EC0,
// which counts only the match's own pending counts), so its objectives are all 0 until it completes. Progress kept
// short of that fills an objective that the next match's quest manager then skips as done, and the match can't reach
// the count the quest needs: CoreV2 #1114's 9.41 "Search a chest, use a vending machine, and a campfire in a single
// match" stayed at 1/3, held back at 2 of 3 in every match. 🟡 Core keeps that state from arising: an UpdateQuests that
// leaves one incomplete is left out (CoreV2's gameserver sends a single-match challenge's progress only in the save that
// completes it), and one found with progress is cleared at the quest login (settleSingleMatchChallenges).
function incompleteSingleMatch(quest, updates) {
  if (!quest.singleMatch) return false;
  const counts = new Map();
  for (const { statName, count } of updates) {
    if (typeof statName === "string" && Number.isInteger(count) && count > 0) counts.set(statName.toLowerCase(), (counts.get(statName.toLowerCase()) ?? 0) + count);
  }
  const done = quest.objectives.filter((objective) => (counts.get(objective.name) ?? 0) >= objective.count).length;
  return done < objectivesNeeded(quest);
}

// UpdateQuests (and EndBattleRoyaleGame's Advance) from the gameserver: [{statName, count}], statName an objective's
// BackendName.
export function advanceAthenaObjectives(session, updates) {
  const list = Array.isArray(updates) ? updates : [];
  const leftOut = new Set();
  for (const { statName, count } of list) {
    if (typeof statName !== "string" || !Number.isInteger(count) || count <= 0) continue;
    let held = false;
    for (const { itemId, item, quest } of activeQuests(session.profile("athena"))) {
      const objective = quest.objectives.find((candidate) => candidate.name === statName.toLowerCase());
      if (!objective) continue;
      held = true;
      if (countedFromResults(objective.stat)) continue;
      if (incompleteSingleMatch(quest, list)) {
        if (!leftOut.has(itemId)) log("Battle Royale", `${session.accountId}: ${questIdOf(item)} is a single-match challenge this update doesn't complete, its progress is left out`);
        leftOut.add(itemId);
        continue;
      }
      if (session.profile("athena").profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, count);
    }
    // The server's quest manager only sends objectives of quests its copy of the profile has open, so one no open
    // challenge here has is a copy out of step with the backend's.
    if (!held) log("Battle Royale", `${session.accountId}: the gameserver advanced ${statName} by ${count}, which no open challenge has`);
  }
}

// The quests a match gave (EFortQuestType::AthenaTransientQuest: 15.00's characters and bounty boards, UFortControllerComponent_TransientQuests),
// from the gameserver: UFortMcpProfileAthena::EndBattleRoyaleGameV2's grantedTransientQuests [{templateId, objectives: [{statName, count}],
// expirationTime, creationTime}]. They never are profile items and the server pays their bars; one done counts here for what its hidden token
// counts (Token:athena_s15_transientchallenge_token) and for its rarity. The same quest can be done more than once in a match (a bounty).
// 16.10's (CL-15913292) Spire quests 4 to 10 pay XP, a mark (Token:Athena_S16_Tower_Token_Q<n>, by which the characters know what to give next) and the next bundle:
// account things, which come from here, once. 7pre and 9pre, "Complete Uncommon or Rarer Quests", can't be done in a match: 🟡 they become profile items.
const isMark = ({ templateId }) => typeOf(templateId) === "token";
const isProfileCounted = (quest) => quest.objectives.every(({ stat }) => athenaObjectiveStat(stat ?? "")?.type === "Acquire");
function giveTransientRewards(session, quest) {
  for (const { templateId, quantity } of quest.rewards) {
    if (isMark({ templateId })) acquireAthenaToken(session, templateId, quantity);
    else if (templateId.toLowerCase() === "accountresource:athenaseasonalxp") addSeasonXp(session, quantity);
    else if (typeOf(templateId) === "challengebundle") grantRewardBundle(session, templateId, seasonFunctions);
  }
}
const maxTransientQuests = 100;
export function countTransientQuests(session, granted) {
  for (const { templateId, objectives } of (Array.isArray(granted) ? granted : []).slice(0, maxTransientQuests).filter(Boolean)) {
    const questId = String(templateId ?? "").replace(/^Quest:/i, "").toLowerCase();
    const quest = getAthenaQuest(questId);
    if (quest?.type !== "AthenaTransientQuest") {
      log("Battle Royale", `${session.accountId}: ${templateId}, given in a match, is no quest of the build's matches`);
      continue;
    }
    const marks = (quest.rewards ?? []).filter(isMark);
    if (marks.length && marks.every(({ templateId: mark }) => findItem(session.profile("athena").profile, mark))) continue;
    if (marks.length && isProfileCounted(quest)) {
      if (!findItem(session.profile("athena").profile, `Quest:${questId}`)) grantAthenaQuest(session.profile("athena"), questId);
      continue;
    }
    const counts = new Map((Array.isArray(objectives) ? objectives : []).map((entry) => [String(entry?.statName).toLowerCase(), entry?.count]));
    if (quest.objectives.filter(({ name, count }) => counts.get(name) >= count).length < objectivesNeeded(quest)) continue;
    log("Battle Royale", `${session.accountId} completed ${questId} in a match`);
    if (marks.length) giveTransientRewards(session, quest);
    giveHiddenTokens(session, quest);
    giveRarityToken(session, quest, questId);
    settleHeldObjectives(session);
  }
}

// UFortMcpProfileSubgame::UpdateQuestClientObjectives {advance: [{statName, count, timestampOffset}]} on athena: the
// client's own quest manager credits a Client-type objective (its stat row's EFortQuestObjectiveStatEvent::Client) and
// sends the objective's BackendName. 12.00's Deadpool letter (BP_Donut_Discoverable in the lobby's Deadpool room) calls
// UFortQuestManager::SendClientStatEvent with QuestStatRow donut_w1_startquest; the manager (12.00 RVA 0x21D57D0, "Quest
// listening to client stat") sends quest_s12_donut_w1_a to its profile with McpClientCommandUrl. Only Client rows are
// taken: every other row is the gameserver's (UpdateQuests), which a client can't claim for itself.
export function advanceAthenaClientObjectives(session, updates) {
  for (const { statName, count } of Array.isArray(updates) ? updates : []) {
    if (typeof statName !== "string" || !Number.isInteger(count) || count <= 0) continue;
    for (const { itemId, quest } of activeQuests(session.profile("athena"))) {
      const objective = quest.objectives.find((candidate) => candidate.name === statName.toLowerCase());
      if (!objective || athenaObjectiveStat(objective.stat ?? "")?.type !== "Client") continue;
      if (session.profile("athena").profile.items[itemId]?.attributes.quest_state === "Active") addProgress(session, itemId, objective, count);
    }
  }
}

// Daily challenges, as Core gives STW's (profiles/dailies.js): 1.8's Athena_DailyQuestTrigger and its quest pack name
// none, Epic chose them on its servers. The pack's limits are the game's: UFortGameData::QuestPackInfos
// (Balance/DefaultGameData) has athenaDailyQuestInfo {DefaultQuestPack Athena_DailyQuestPack, MaxActiveDailyQuests 3,
// MaxRerollsPerDay 1}. On the first quest login of each UTC day, claimed dailies are cleared, one new daily (one the
// player doesn't hold, by the quests' weights) is added for every day since the last quest login while fewer than 3
// are held, so a player away for three days finds three waiting (Core-Backend #92: Seasons 1 and 2 gave one a day and
// kept them up to the cap), and the daily reroll is restored. A done daily stays: Completed, holding its slot, until it
// is collected (Core-Backend #114), then Claimed until that next day. The quest manager doesn't listen for a Completed or
// Claimed quest's objectives (EFortQuestState 2 and 3 skipped in SendStatEventWithTags, 0x890AB7), so it can't be done
// twice.
const maxOpen = 3;
const rerollsPerDay = 1;
const utcDay = (time) => Math.floor(time / 86_400_000);
const heldDailies = (tracker) => Object.entries(tracker.profile.items)
  .filter(([, item]) => athenaQuestOf(item)?.type === "AthenaDailyQuest");

function newDaily(tracker, held = heldDailies(tracker), ids = dailyPool()?.ids ?? []) {
  const heldIds = new Set(held.map(([, item]) => questIdOf(item)));
  const choices = ids.filter((id) => !heldIds.has(id) && dailyWeight(id) > 0);
  const total = choices.reduce((sum, id) => sum + dailyWeight(id), 0);
  let roll = (crypto.randomInt(1_000_000) / 1_000_000) * total;
  const chosen = choices.find((id) => (roll -= dailyWeight(id)) < 0) ?? choices[choices.length - 1];
  return chosen ? grantAthenaQuest(tracker, chosen) : null;
}

// Chapter 2 replaced the daily challenges with the medals' daily punch card: 11.00 (CL-9603448) has no
// Athena/UI/DailyQuests/DailyQuestsPanel, only its textures and DailyQuestRewardInfo, though the daily quest assets still
// ship. A season with a punch card (AthenaSeason's DailyPunchCard, gamedata season.punchCard) gets no dailies but its own.
//
// 11.20 (CL-10297577, Update v11.20: "Daily Challenges are back") is the first with its own: 52 AthenaDailyQuestDefinitions
// Quest_S11_Daily_* (Athena/Items/Quests/DailyQuests/Quests, 12,500 XP each by AthenaChallengeRewardS11Daily), the seventeen before
// them all at weight 0. Its Challenges screen lists them under Daily (UAthenaChallengeScreen, 0x3D29400) while UFortRuntimeOptions'
// bShowAthenaDailyQuests holds, which its constructor (0x1F1F6F0) sets and the hotfix keeps (dailyRuntimeOptions). The limits are still athenaDailyQuestInfo's (three, one
// reroll a day), the replacement still FortRerollDailyQuest with the item's id (UFortQuestManager::RerollDailyQuest, 0x1CDB590), and
// the rerolls left quest_manager's dailyQuestRerolls.
// Chapter 2's own dailies are dealt as a full board (Core-Backend #546: 12.00 showed two of three): Update v11.20 brought back
// "three challenges per day", randomized each day, so each UTC day's first quest login drops the open and collected ones and
// deals new ones up to athenaDailyQuestInfo's MaxActiveDailyQuests 3, the first login too. A done one the player hasn't
// collected keeps its slot (MaxUnclaimedQuests 1). Epic chose them on its servers; the build's data has only the limits, so
// the day's refresh rule is the patch notes' (best guess), Chapter 1's "one a day, kept up to three" stays for its pool.
// A pool is a season's own or the one every earlier season shares. An account that plays builds of both keeps each pool's
// dailies, day and reroll apart: the other's wait in profile.coreDailyPools (Core's, never sent; a season's own quests are put
// aside with its challenges, profiles/seasons.js).
function dailyPool() {
  const season = athenaSeason();
  if (!season?.punchCard) return { name: "classic", ids: athenaDailyIds() };
  const ids = seasonDailyIds();
  return ids.length ? { name: `season${season.seasonNumber}`, ids } : null;
}
export const dailyRuntimeOptions = (build) => inBuild(String(build), () => (athenaSeason()?.punchCard && dailyPool() ? ["bShowAthenaDailyQuests=true"] : []));

// 13.00's (CL-13649278) Quick Challenges are its dailies. AthenaSeason13 names a RepeatableDailiesCard, an athena item of its own
// (EFortItemType::RepeatableDailiesCard), and what UFortRepeatableDailiesCardItemDefinition writes for Epic's backend
// (0xFFFF8008CA708A60) are its rules, gamedata season.repeatableDailies: granter_quest_pack athena_dailyquestpack, fill_count 5,
// reduced_xp_reward 0.1 (RepeatableDrip_XP_Divisor) and replaced_rested_xp_value 12,600 (RestXP_PerMissedFresh). So five are open
// at once; a day's fresh ones pay their 14,000 XP (FreshRepeatable_XP), the ones that refill the card a tenth, and a fresh one
// still open when the next day's replace it leaves its Supercharged XP. The client's list (UAthenaMiniChallenges, from
// UFortMcpProfileAthena's at 0xFFFF8008CA41AFE0) is every open quest of type AthenaDailyQuest, with a fresh one's art at
// xp_reward_scalar 1 or more, and its XP times that scalar.
// 🟡 Best guesses, as the data has the values but not the moments: a done one is refilled at once ("Repeatable"); the card's day is
// the punch card's (both have days_since_season_start_grant); days with no quest login add nothing more (the asset leaves
// ReplacedRestedXpValueScalarForMissedDays unset).
// 13.20's card has a DateOverrides entry (gamedata dateOverrides): "Set off fireworks around Lazy Lake" (weight 0, so never drawn)
// from 2 to 6 July 2020, 13:00 UTC, on the season's replay. 🟡 It takes one of the day's fresh places.
export const quickChallengesCardTemplateId = "RepeatableDailiesCard:repeatabledailiescard";
const quickChallengesCard = () => athenaSeason()?.repeatableDailies;
const freshXpScalar = 1;
const openDailies = (tracker) => heldDailies(tracker).filter(([, item]) => item.attributes.quest_state === "Active");

// Opens Quick Challenges up to the card's fill count. The held ones, done ones too, aren't dealt again until the next quest login.
function fillQuickChallenges(tracker, xpScalar) {
  while (openDailies(tracker).length < quickChallengesCard().fillCount) {
    const itemId = newDaily(tracker);
    if (!itemId) return;
    tracker.setItemAttribute(itemId, "xp_reward_scalar", xpScalar);
  }
}

function dealDateOverrides(tracker, now) {
  const overrides = quickChallengesCard().dateOverrides ?? [];
  if (!overrides.length) return;
  const moment = seasonMoment(now, null, athenaSeason().seasonNumber).getTime();
  const heldIds = new Set(heldDailies(tracker).map(([, item]) => questIdOf(item)));
  for (const { quest, start, end } of overrides) {
    if (moment < Date.parse(start) || moment >= Date.parse(end) || heldIds.has(quest)) continue;
    const itemId = grantAthenaQuest(tracker, quest);
    if (itemId) tracker.setItemAttribute(itemId, "xp_reward_scalar", freshXpScalar);
  }
}

function refillQuickChallenges(session) {
  if (quickChallengesCard()) fillQuickChallenges(session.profile("athena"), quickChallengesCard().reducedXpReward);
}

function refreshQuickChallenges(session, now) {
  const tracker = session.profile("athena");
  const card = quickChallengesCard();
  const manager = tracker.profile.stats.attributes.quest_manager ?? {};
  const { days, start } = punchCardDay(now.getTime());
  const last = Date.parse(manager.dailyLoginInterval ?? "");
  const newDay = Number.isNaN(last) || last < start;
  let missed = 0;
  for (const [itemId, item] of heldDailies(tracker)) {
    const state = item.attributes.quest_state;
    if (newDay && state === "Active" && item.attributes.xp_reward_scalar >= freshXpScalar) missed++;
    if (state === "Claimed" || (newDay && state === "Active")) tracker.removeItem(itemId);
  }
  if (newDay) dealDateOverrides(tracker, now);
  fillQuickChallenges(tracker, newDay ? freshXpScalar : card.reducedXpReward);
  const [cardId, held] = Object.entries(tracker.profile.items).find(([, item]) => item.templateId === quickChallengesCardTemplateId) ?? [];
  const attributes = { days_since_season_start_grant: days, card_season_num: athenaSeason().seasonNumber };
  if (!cardId) tracker.addItem(crypto.randomUUID(), { templateId: quickChallengesCardTemplateId, attributes, quantity: 1 });
  else for (const [name, value] of Object.entries(attributes)) if (held.attributes[name] !== value) tracker.setItemAttribute(cardId, name, value);
  if (!newDay) return;
  const restedXp = addRestedXp(tracker, missed * card.replacedRestedXp);
  if (restedXp) log("Battle Royale", `${session.accountId}: ${missed} Quick Challenges left open yesterday gave ${restedXp} Supercharged XP`);
  tracker.setStat("quest_manager", { ...manager, dailyLoginInterval: now.toISOString(), dailyQuestRerolls: rerollsPerDay });
}

function settleDailyPool(tracker, pool) {
  const { profile } = tracker;
  const owner = profile.coreDailyPool ?? "classic";
  if (owner === pool.name) return;
  const others = heldDailies(tracker).filter(([, item]) => !pool.ids.includes(questIdOf(item)));
  const pools = profile.coreDailyPools ??= {};
  pools[owner] = { manager: profile.stats.attributes.quest_manager, items: Object.fromEntries(others) };
  for (const [itemId] of others) tracker.removeItem(itemId);
  const { manager, items = {} } = pools[pool.name] ?? {};
  for (const [itemId, item] of Object.entries(items)) tracker.addItem(itemId, item);
  delete pools[pool.name];
  profile.coreDailyPool = pool.name;
  tracker.setStat("quest_manager", manager ?? {});
}

export function refreshAthenaDailies(session, now = new Date()) {
  const pool = dailyPool();
  if (!pool) return;
  const tracker = session.profile("athena");
  settleDailyPool(tracker, pool);
  if (quickChallengesCard()) return refreshQuickChallenges(session, now);
  const manager = tracker.profile.stats.attributes.quest_manager ?? {};
  const last = Date.parse(manager.dailyLoginInterval ?? "");
  const days = Number.isNaN(last) ? 1 : utcDay(now.getTime()) - utcDay(last);
  const dealsFullBoard = pool.name !== "classic";
  // A board dealt one a day before #546 is topped up the same day; a collected daily still holds its slot until tomorrow.
  if (days <= 0 && dealsFullBoard) {
    while (heldDailies(tracker).length < maxOpen && newDaily(tracker));
  }
  if (days <= 0) return;
  for (const [itemId, item] of heldDailies(tracker)) {
    const state = item.attributes.quest_state;
    if (state === "Claimed" || (dealsFullBoard && state === "Active")) tracker.removeItem(itemId);
  }
  for (let day = 0; (dealsFullBoard || day < days) && heldDailies(tracker).length < maxOpen; day++) {
    if (!newDaily(tracker)) break;
  }
  tracker.setStat("quest_manager", { ...manager, dailyLoginInterval: now.toISOString(), dailyQuestRerolls: rerollsPerDay });
}

// FortRerollDailyQuest {questId} on athena: an open daily for another, once a day. A Battle Pass daily is rerolled from
// its own pack, once a day too.
export function rerollAthenaDaily(session, itemId, notifications) {
  const tracker = session.profile("athena");
  const item = typeof itemId === "string" && tracker.profile.items[itemId];
  const type = item && athenaQuestOf(item)?.type;
  if (type === "AthenaBattlePassQuest" && item.attributes.quest_state === "Active") return rerollBattlePassDaily(session, itemId, notifications);
  if (!item || type !== "AthenaDailyQuest" || item.attributes.quest_state !== "Active") {
    throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No open daily challenge ${itemId}`);
  }
  const manager = tracker.profile.stats.attributes.quest_manager ?? {};
  if (!(manager.dailyQuestRerolls > 0)) throw new McpError("errors.com.epicgames.fortnite.no_rerolls_remaining", "No daily challenge rerolls left today");
  const newQuestId = newDaily(tracker);
  if (!newQuestId) throw new McpError("errors.com.epicgames.fortnite.item_not_found", "No other daily challenge to give");
  if (item.attributes.xp_reward_scalar !== undefined) tracker.setItemAttribute(newQuestId, "xp_reward_scalar", item.attributes.xp_reward_scalar);
  tracker.removeItem(itemId);
  tracker.setStat("quest_manager", { ...manager, dailyQuestRerolls: manager.dailyQuestRerolls - 1 });
  notifications.push({ type: "dailyQuestReroll", primary: true, newQuestId });
}

// The Battle Pass's daily challenge (Season 2, 1.11 and 2.1; Core-Backend #156): "Extra Battle Pass Daily Challenge", one
// of the pass's tier 1 rewards. Tier 1's Battle Pass rewards give Quest:athena_battlepass_questtrigger
// (profiles/seasons.js), whose reward is the hidden Athena_BattlePass_QuestPack, which is
// UFortGameData::QuestPackInfos' athenaBattlePassQuestInfo {DefaultQuestPack Athena_BattlePass_QuestPack,
// MaxActiveDailyQuests 1, MaxRerollsPerDay 1, DaysToKeepCompletedQuests 2, MaxUnclaimedQuests 1}: one challenge of
// EFortQuestType::AthenaBattlePassQuest (0xD) a day, chosen by the quests' weights from Athena/Items/Quests/BattlePass
// (category BR_BattlePass, "Play Matches" 0/7, 500 XP and 5 Battle Stars each). 1.11's DailyQuestsPanel lists those in
// BattlePassList, apart from the daily challenges, under the yellow "BATTLE PASS" header with the tier, as the issue's
// screenshot shows. As with the other dailies, on the first quest login of each UTC day a collected (Claimed) one goes and
// a new one comes while none is held; a done one keeps its slot until it is collected. The day and the reroll are kept
// in profile.coreBattlePassDaily (Core's, never sent): the athena profile's quest_manager has one reroll count, the daily
// challenges'. A build without the quests (1.8 to 1.10) or a player without the trigger gets none.
const battlePassTrigger = "athena_battlepass_questtrigger";
const heldBattlePassDailies = (tracker) => Object.entries(tracker.profile.items)
  .filter(([, item]) => athenaQuestOf(item)?.type === "AthenaBattlePassQuest");
// Season 3 (3.0) has weekly challenges in its place (profiles/challenges.js): its pass gives no trigger, and a Season 2
// trigger still in the profile brings no daily there.
const ownsBattlePassChallenges = (tracker) => Boolean(getAthenaQuest(battlePassTrigger)) && !athenaSeason()?.challengeSchedulesAlwaysShown
  && Object.values(tracker.profile.items).some((item) => questIdOf(item) === battlePassTrigger);

export function settleBattlePassDaily(session, now = new Date()) {
  const tracker = session.profile("athena");
  if (!ownsBattlePassChallenges(tracker) || !athenaBattlePassDailyIds().length) return;
  const today = utcDay(now.getTime());
  const state = tracker.profile.coreBattlePassDaily ?? {};
  if (state.day === today) return;
  for (const [itemId, item] of heldBattlePassDailies(tracker)) {
    if (item.attributes.quest_state === "Claimed") tracker.removeItem(itemId);
  }
  if (!heldBattlePassDailies(tracker).length) {
    const itemId = newDaily(tracker, heldBattlePassDailies(tracker), athenaBattlePassDailyIds());
    if (itemId) log("Battle Royale", `${session.accountId} got the Battle Pass daily challenge ${questIdOf(tracker.profile.items[itemId])}`);
  }
  tracker.profile.coreBattlePassDaily = { day: today, rerolls: rerollsPerDay };
}

function rerollBattlePassDaily(session, itemId, notifications) {
  const tracker = session.profile("athena");
  const state = tracker.profile.coreBattlePassDaily ?? {};
  if (!(state.rerolls > 0)) throw new McpError("errors.com.epicgames.fortnite.no_rerolls_remaining", "No Battle Pass challenge rerolls left today");
  const newQuestId = newDaily(tracker, heldBattlePassDailies(tracker), athenaBattlePassDailyIds());
  if (!newQuestId) throw new McpError("errors.com.epicgames.fortnite.item_not_found", "No other Battle Pass challenge to give");
  tracker.removeItem(itemId);
  tracker.profile.coreBattlePassDaily = { ...state, rerolls: state.rerolls - 1 };
  notifications.push({ type: "dailyQuestReroll", primary: true, newQuestId });
}

// 12.00's (CL-11556442) Creative playtime quests: 15, 30, 45, 60 and 75 minutes in Creative (TimeElapsed, one a minute, context
// Athena.Creative or Athena.Playground). They name no reward: their ability (GA_CreativePlaytimeTracker) sends the gameserver's
// quest manager an event as each is done, whose accolade (AccoladeId_Medal_Creative_Playtime_<n>) has the XP. No schedule,
// bundle or season grant names them, so every player gets all five, side by side, as one count runs through them.
// 🟡 Each day anew: no data says so, but their stat row is creative_playtime_daily_medal up to 13.30 (13.40 and 14.00 hold it
// in the objective). The day is the punch card's, the day the medals go by. Also as the gameserver reads the profile, for a
// player who comes to Creative on a day with no quest login yet. Handed out as announced already: they have no name to show, and
// 14.00's data keeps their announcement back itself (bSuppressQuestGrantedEvent, which 13.40's doesn't have).
export function settleCreativePlaytime(session, now = Date.now()) {
  const ids = athenaCreativePlaytimeIds();
  if (!ids.length) return;
  const tracker = session.profile("athena");
  const { start } = punchCardDay(now);
  const newDay = !(tracker.profile.coreCreativePlaytimeDay >= start);
  const held = new Set();
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    const questId = questIdOf(item);
    if (!ids.includes(questId)) continue;
    if (newDay) tracker.removeItem(itemId);
    else held.add(questId);
  }
  for (const questId of ids) if (!held.has(questId)) grantAthenaQuest(tracker, questId, { announced: true });
  if (newDay) tracker.profile.coreCreativePlaytimeDay = start;
}

// The Battle Royale event quests (events/fiftyfifty.js) of the events the build runs, which the player gets once, and
// those of the events it doesn't, which leave the quest log unless done (Completed or Claimed), as Save the World's do
// (events/quests.js, Core-Backend #127).
function settleAthenaEventQuests(session) {
  const tracker = session.profile("athena");
  const held = (questId) => Object.entries(tracker.profile.items).filter(([, item]) => questIdOf(item) === questId);
  for (const questId of athenaEventQuestsOf({ running: false })) {
    for (const [itemId, item] of held(questId)) {
      if (item.attributes.quest_state === "Active") tracker.removeItem(itemId);
    }
  }
  for (const questId of athenaEventQuestsOf({ running: true })) {
    if (!held(questId).length && grantAthenaQuest(tracker, questId)) log("Battle Royale", `${session.accountId} got the event challenge ${questId}`);
  }
}

// The secret quests of Season 13's island (Quests/DiscoverableQuests, hidden from the challenges tab): 13.20's Coral Buddies' Wood Age,
// 13.30's Stone Age (the pyramid, then the three sphinxes) and Ancient Astronaut (find the ship, its three parts, install them, launch).
// Their actors on the island show themselves and send their event only to a player who holds the quest (Athena_HasQuest; a
// ConsolidatedQuestComponent's Show response), and no schedule, bundle or season grant names them, so every player gets them once.
// 🟡 All at once: a quest line can be done in one match, and the ship's actors ask for the stage before themselves. Left out:
// AthenaQuest_InteractableCoconuts ("WIP") and AthenaQuest_AA_Attackers, whose objective names no tag, so any other challenge's event
// would finish it.
const discoverableQuests = ["athenaquest_cb_wood_1", "athenaquest_cb_stone_1", "athenaquest_cb_stone_2", "athenaquest_aa1", "athenaquest_aa2",
  "athenaquest_aa3", "athenaquest_aa4",
  // Season 14's Downfall: the billboards (The Event of the Year) from 14.10 (CL-14312695) on, the paperboy, the map and the five traps from 14.20 (CL-14354056).
  "athenaquest_df_bb1", "athenaquest_df_ls1", "athenaquest_df_ls2", "athenaquest_df_ls3"];
// The gnomes' stage (The GNOM Talk) stands on 14.10 alone (Apollo_3x3_DF_BB_Stage, AthenaQuestActor_DF_BB2_Stage); 14.20 keeps the quest without it.
// 14.30 (CL-14456520) has taken every actor of these Downfall quests off the island; it has the graffiti (Most Wanted, AthenaQuestActor_DF_GL1_Graffiti,
// in five places). Cleanse Tanks and Escape? (athenaquest_df_gl2, _gl3) have no actor in it yet.
// 14.40 (CL-14550713) has theirs, the two tanks and the launch in Slurpy Swamp's factory (Apollo_16x16_SwampFactory_a), and the graffiti at Stark
// Industries; the older ones' are gone still.
// 14.50 (CL-14643651) has taken all of them away and has one new: Grave mistake (AthenaQuestActor_DF_DbGF_Statue, on Apollo_Terrain_Sub_C6), as has 14.60 (CL-14786821). 15.00 (CL-14835335) has none.
const discoverableQuestsOn = { 14312695: ["athenaquest_df_bb2"], 14456520: ["athenaquest_df_gl1"],
  14550713: ["athenaquest_df_gl1", "athenaquest_df_gl2", "athenaquest_df_gl3"], 14643651: ["athenaquest_df_gbgf1"], 14786821: ["athenaquest_df_gbgf1"] };
const downfallGoneBuilds = new Set([14456520, 14550713, 14643651, 14786821, 14835335, 14937640, 15014719, 15070882, 15083856, 15341163, 15526472, 15685441, 15913292, 15987165, 16163563, 16218553]);
const discoverableQuestsOf = (build) => (downfallGoneBuilds.has(build) ? discoverableQuests.filter((id) => !id.startsWith("athenaquest_df_")) : discoverableQuests);
function settleDiscoverableQuests(session) {
  const tracker = session.profile("athena");
  const held = new Set(Object.values(tracker.profile.items).map(questIdOf));
  for (const questId of [...discoverableQuestsOf(Number(currentBuild())), ...(discoverableQuestsOn[Number(currentBuild())] ?? [])]) {
    if (!held.has(questId) && grantAthenaQuest(tracker, questId)) log("Battle Royale", `${session.accountId} got the secret quest ${questId}`);
  }
}

// The admin panel's option to complete the challenges that cannot be completed on this build (Core-Backend #269,
// profiles/challenges.js brokenChallenges): with it on, each open one is completed as any done challenge is, so its
// Battle Stars are paid and its bundle counts it, once (only an Active challenge is completed).
function settleBrokenChallenges(session) {
  if (!completeBrokenChallenges()) return;
  for (const { itemId, item } of activeQuests(session.profile("athena"))) {
    if (!brokenChallengeOf(questIdOf(item), currentBuild())) continue;
    log("Battle Royale", `${session.accountId}: ${questIdOf(item)} cannot be completed on this build, completed for them`);
    completeQuest(session, itemId);
  }
}

const isSeasonGrant = (questId) => (athenaSeason()?.grantsToEveryone ?? []).some(({ templateId }) => templateId.toLowerCase() === `quest:${questId}`);

// What the season gives every player (5.0's AthenaSeason5 SeasonGrantsToEveryone: Season5_Free_Schedule, the free
// weekly challenges, which no tier gives), once, in the profile's own season.
// 12.00's (CL-11556442) also names quests and a reward graph: Quest_AB_Skulldude_Grant, _TNTina_, _AdventureGirl_,
// _Meowscles_ and _Midas_Grant (18 of the character's tokens from the weekly missions; Brutus's gives his Ghost and Shadow
// bundle, the others' name no reward in 12.00's paks), the hidden Quest_Secret_CatchFlopper, _CatchFlopperEffective and
// _CatchFlopperSmall, and AthenaRewardGraph:S12_HeroSelections (Maya's, profiles/rewardgraphs.js). A quest is given once: one
// held in any state isn't given again. The map discovery quests are profiles/mapdiscovery.js's, which carries progress over.
function settleSeasonGrants(session) {
  const season = athenaSeason();
  const tracker = session.profile("athena");
  if (!season?.grantsToEveryone || profileSeason(tracker.profile) !== season.seasonNumber) return;
  const discovery = new Set(mapDiscoveryQuests[season.seasonNumber] ?? []);
  for (const { templateId } of season.grantsToEveryone) {
    const type = typeOf(templateId);
    if (type === "challengebundleschedule") grantSchedule(session, templateId, seasonFunctions);
    else if (type === "athenarewardgraph") grantRewardGraph(session, templateId);
    // 14.00's (CL-14211474) three AthenaBattlePass_*_Tab_Fake, which open the Battle Pass's Wolverine, weekly and foil tabs.
    else if (type === "token") { if (!findItem(tracker.profile, templateId)) acquireAthenaToken(session, templateId, 1); }
    else if (type === "quest") {
      const questId = templateId.split(":")[1].toLowerCase();
      if (discovery.has(questId) || Object.values(tracker.profile.items).some((item) => questIdOf(item) === questId)) continue;
      if (grantAthenaQuest(tracker, questId)) log("Battle Royale", `${session.accountId} got the season's quest ${questId}`);
    }
  }
}

// What an update in the season's middle gives and takes back (UAthenaSeasonItemDefinition's MidSeasonUpdates, athena.json season.midSeasonUpdates),
// for the players who began the season before it. 15.20's (CL-15070882): with the Battle Pass the Predator's nine schedules
// (Season15_Nightmare_Schedule_01 to _09, tier 2's rewards from this build on) come in place of the nine mystery ones, and everyone gets the XP
// coins' (Season15_Schedule_Event_CoinCollect), which nothing else gives. The mystery ones come back on an earlier build of the season
// (profile.coreMidSeasonRemoved): there they are still the pass's. 16.40's (CL-16218553) is a hidden quest for the Battle Pass's owners, Lara Croft's gold style for the
// tribute (quest_s16_tribute_q01), which level 1's paid rewards give whoever buys the pass from then on. A quest is given once, as settleSeasonGrants's.
function settleMidSeasonUpdates(session) {
  const season = athenaSeason();
  const tracker = session.profile("athena");
  const { profile } = tracker;
  if (!season || profileSeason(profile) !== season.seasonNumber) return;
  const { attributes } = profile.stats;
  const removedHere = new Set();
  for (const { seasonLevel, bookLevel, seasonPurchased, grants, removals } of season.midSeasonUpdates ?? []) {
    for (const templateId of removals) removedHere.add(templateId.toLowerCase());
    if ((attributes.level ?? 1) < seasonLevel || (attributes.book_level ?? 1) < bookLevel || (seasonPurchased && attributes.book_purchased !== true)) continue;
    for (const templateId of removals) {
      if (typeOf(templateId) !== "challengebundleschedule" || !takeBackSchedule(session, templateId)) continue;
      profile.coreMidSeasonRemoved = [...new Set([...(profile.coreMidSeasonRemoved ?? []), templateId])];
    }
    for (const { templateId } of grants) {
      if (typeOf(templateId) === "challengebundleschedule" && !scheduleCleanedUp(profile, templateId.split(":")[1])) grantSchedule(session, templateId, seasonFunctions);
      if (typeOf(templateId) !== "quest") continue;
      const questId = templateId.split(":")[1].toLowerCase();
      if (Object.values(profile.items).some((item) => questIdOf(item) === questId)) continue;
      if (grantAthenaQuest(tracker, questId)) log("Battle Royale", `${session.accountId} got the update's quest ${questId}`);
    }
  }
  const back = (profile.coreMidSeasonRemoved ?? []).filter((templateId) => !removedHere.has(templateId.toLowerCase()) && athenaChallengeSchedules()?.[templateId.split(":")[1].toLowerCase()]);
  if (!back.length) return;
  for (const templateId of back) grantSchedule(session, templateId, seasonFunctions);
  profile.coreMidSeasonRemoved = profile.coreMidSeasonRemoved.filter((templateId) => !back.includes(templateId));
}

// An event's challenges (5.10's Schedule_Birthday2018_BR, the Birthday Challenges: "Complete three birthday event
// challenges to unlock a new emote, spray, and Backbling"): a schedule naming an event flag (its EventName,
// EventFlag.Anniversary2018_BR) is given once, at the quest login, while the requesting build serves that flag
// (events/events.js birthday2018); nothing else grants it (Epic's servers did). Once given it stays. 5.40's
// Schedule_LTM_Heist (the High Stakes Challenges, EventFlag.LTM_Heist) the same while its dates serve the flag
// (events/highstakes.js), and the Birthday Challenges' on the admin panel's times (events/birthday2018.js, Core-Backend #316);
// 7.10's Schedule_14DaysOfFortnite (EventFlag.LTM_14DaysOfFortnite) while its dates serve it (events/fourteendays.js), and
// 7.20's Schedule_WinterDeimos (EventFlag.LTM_WinterDeimos, the Ice Storm Challenges) while its dates do (events/icestorm.js),
// 7.30's Schedule_Festivus (EventFlag.LTE_Festivus, the Showtime Challenges) while its dates do (events/festivus.js), and
// 7.40's Season7_OT_Schedule (EventFlag.LTE_S7_OverTime, the Overtime Challenges) while its dates do (events/overtime.js),
// 8.20's Schedule_LTM_Heist_V2 (EventFlag.LTM_HighStakes) while its dates do (events/highstakes2019.js), and 8.30's
// Schedule_PirateParty (EventFlag.LTE_BootyBay) while its dates do (events/buccaneersbounty.js), and 8.40's
// Schedule_LTM_Goose (EventFlag.LTM_Goose, the Air Royale Challenges) while its dates do (events/airroyale.js), and 8.50's
// Schedule_LTM_Ashton (EventFlag.LTM_Ashton, the Endgame Challenges) while its dates do (events/endgame.js), and 8.51's
// Season8_ExtraCredit_Schedule (EventFlag.LTE_S8_ExtraCredit, the Season 8 Overtime Challenges) while its dates do
// (events/extracredit.js), 9.01's Schedule_LTM_Wax (EventFlag.LTM_Wax, the Wick's Bounty Challenges) while its dates do
// (events/wicksbounty.js), and 9.10's BundleSchedule_Event_VigilanteBoard (EventFlag.LTM_Vigilante, the Downtown Drop
// Challenges) while its dates do (events/downtowndrop.js), and 9.21's Schedule_LTM_Mash (EventFlag.LTM_Mash, the Horde Rush
// Challenges) while its dates do (events/horderush.js), and 9.30's Schedule_14DaysOfSummer (EventFlag.LTM_14DaysOfSummer)
// while its dates do (events/fourteendayssummer.js), and 9.41's Season9_OT_Schedule (EventFlag.LTE_S9_Overtime, the Season 9
// Overtime Challenges) and Schedule_Birthday2019_BR (EventFlag.Anniversary2019_BR, the 2nd Birthday Challenges) while their
// dates do (events/overtime941.js, events/birthday941.js), and 10.00's Schedule_BR_S10_Daily_Week01 and _Week02 (the
// Urgent Missions, EventFlag.Season10_UrgentMission_1 and _2; 10.10's to 10.31's later weeks too) while theirs do (events/seasonx.js),
// and 10.20's Season10_Schedule_Event_Oak (EventFlag.S10_Oak, the Welcome to Pandora Challenges) while its dates do, and
// 10.30's Season10_Schedule_MysteryMission (EventFlag.S10_Mystery, A Meteoric Rise) while its dates do, to Battle Pass
// owners only ("for all Battle Pass owners"; no Battle Pass reward names it), and 10.31's
// Season10_Schedule_Event_BlackMonday (EventFlag.LTE_BlackMonday, the Welcome to Gotham City Challenges) while its dates do,
// and 10.40's Season10_OT_Schedule (EventFlag.LTE_S10_Overtime, Out of Time) and BundleSchedule_Event_ZebraWallet
// (EventFlag.LTM_ZebraWallet, the Zone Wars Challenges) while theirs do, and 11.10's Season11_Schedule_Event_Fortnitemares and
// BundleSchedule_Event_Hyena (events/fortnitemares2019.js), and 11.31's Season11_Schedule_Event_Winterfest and _CoinCollect
// (events/winterfest2019.js), and 11.50's BundleSchedule_Event_Sourdropper (events/loveandwar.js), and 12.21's
// Schedule_LTM_S12_SpyGames (events/spygames.js) and Season12_Schedule_Event_Oro (events/oro.js), and 12.41's Season12_Jerky_Schedule
// (events/astronomical.js), and 12.60's Season12_Schedule_Event_StormTheAgency (events/stormtheagency.js). An outfit's own challenges that name an event's flag (the Wrath
// Challenges) are its owners' alone. A schedule the season's Battle Pass gives isn't one: 9.00's Season9_Fortbyte_Schedule names
// EventFlag.LobbySeason9 only for its quests' DaysFromEventStart (events/fortbytes.js), and AthenaSeason9's tier 1 paid
// rewards give it, so only Battle Pass owners have the Fortbytes (Update v9.00: "available to Battle Pass owners").
const battlePassSchedules = () => new Set([...(athenaSeason()?.bookPaidRewards ?? []), ...(athenaSeason()?.bookFreeRewards ?? [])]
  .flatMap(({ rewards }) => rewards ?? []).map(({ templateId }) => templateId.toLowerCase())
  .filter((templateId) => typeOf(templateId) === "challengebundleschedule").map((templateId) => templateId.split(":")[1]));
function settleEventSchedules(session) {
  const schedules = athenaChallengeSchedules() ?? {};
  const fromBattlePass = battlePassSchedules();
  const event = Object.keys(schedules).filter((id) => schedules[id].eventName && !fromBattlePass.has(id.toLowerCase()) && !ownedStyleSchedule(id));
  if (!event.length) return;
  const flags = [...activeEventFlags(), ...highStakesFlagsNow(), ...birthdayChallengeFlagsNow(), ...fourteenDaysFlagsNow(), ...iceStormFlagsNow(), ...showtimeFlagsNow(), ...overtimeFlagsNow(), ...highStakes2019FlagsNow(), ...buccaneersBountyFlagsNow(), ...airRoyaleFlagsNow(), ...endgameFlagsNow(), ...extraCreditFlagsNow(), ...wicksBountyFlagsNow(), ...downtownDropFlagsNow(), ...hordeRushFlagsNow(), ...fourteenDaysSummerFlagsNow(), ...overtime941FlagsNow(), ...birthday941FlagsNow(), ...urgentMissionsFlagsNow(), ...pandora1020FlagsNow(), ...mystery1030FlagsNow(), ...blackMonday1031FlagsNow(), ...overtime1040FlagsNow(), ...zoneWars1040FlagsNow(), ...fortnitemares2019FlagsNow(), ...galileoChallengesFlagsNow(), ...Object.keys(winterfestFlagsNow()), ...loveAndWarFlagsNow(), ...spyGamesFlagsNow(), ...oroFlagsNow(), ...astronomicalChallengesFlagsNow(), ...stormTheAgencyFlagsNow(), ...birthday1420FlagsNow(), ...midasRevengeFlagsNow(), ...legendaryQuestFlagsNow(), ...events1510FlagsNow(), ...spireQuestFlagsNow(), ...impossibleEscapeFlagsNow()].map((flag) => flag.toLowerCase());
  const { profile } = session.profile("athena");
  for (const id of event) {
    // One completed and cleaned up (profiles/challenges.js settleCompletedSchedules) doesn't start over while its event runs.
    if (scheduleCleanedUp(profile, id)) continue;
    if (id.toLowerCase() === mysterySchedule && profile.stats.attributes.book_purchased !== true) continue;
    if (flags.includes(schedules[id].eventName.toLowerCase())) grantSchedule(session, `ChallengeBundleSchedule:${id}`, seasonFunctions);
  }
}

// ClientQuestLogin / ServerQuestLogin on athena.
// A challenge of a bundle (AthenaChallengeBundleQuest) has no Collect Rewards: it is collected as it completes
// (completeQuest). One whose objectives are all met and that is still Active, or Completed and not collected (a request
// that stopped between the two), shows its count full and never gives the next stage; it is finished at the quest login.
function settleFinishedChallenges(session) {
  const tracker = session.profile("athena");
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    const quest = typeOf(item.templateId) === "quest" && athenaQuestOf(item);
    if (!quest || (quest.type !== "AthenaChallengeBundleQuest" && !quest.feat) || !quest.objectives.length) continue;
    const state = item.attributes.quest_state;
    const met = quest.objectives.filter((objective) => (item.attributes[`completion_${objective.name}`] ?? 0) >= objective.count).length
      >= objectivesNeeded(quest);
    if (state === "Active" && met && !inUnfinishedWeek(questIdOf(item))) {
      log("Battle Royale", `${session.accountId}: ${questIdOf(item)} has its objectives met and is finished now`);
      completeQuest(session, itemId);
    } else if (state === "Completed") {
      log("Battle Royale", `${session.accountId}: ${questIdOf(item)} was completed and not collected, which is done now`);
      claimAthenaQuest(session, itemId);
      giveQuestGiftBox(session, itemId);
      countBundleQuest(session, itemId, (rewardSession, reward) => giveSeasonReward(rewardSession, reward, seasonFunctions), seasonFunctions);
      recordCareerQuest(session, itemId);
    } else if (state === "Claimed" && quest.feat) {
      recordCareerQuest(session, itemId);
    }
  }
}

// A quest that only waits for its day (16.10's Quest_S16_Tower_Q01, "Unlocks 3/30": its stat's source is Athena.Quests.Blank, which nothing sends) and leads to
// another is done as its bundle gives it.
function settleDayQuests(session) {
  for (const { itemId, quest } of activeQuests(session.profile("athena"))) {
    if (quest.objectives.length && quest.objectives.every(({ stat }) => athenaObjectiveStat(stat ?? "")?.sourceTags === "Athena.Quests.Blank")
      && (quest.rewards ?? []).some(({ templateId }) => typeOf(templateId) === "quest")) completeQuest(session, itemId);
  }
}

// An open single-match challenge holds no progress (incompleteSingleMatch): what one holds was kept short of completing
// it, and its objectives are cleared at the quest login so the next match can count them all (CoreV2 #1114).
function settleSingleMatchChallenges(session) {
  const tracker = session.profile("athena");
  for (const { itemId, item, quest } of activeQuests(tracker)) {
    if (!quest.singleMatch) continue;
    const kept = quest.objectives.filter((objective) => (item.attributes[`completion_${objective.name}`] ?? 0) > 0);
    if (!kept.length) continue;
    for (const objective of kept) tracker.setItemAttribute(itemId, `completion_${objective.name}`, 0);
    log("Battle Royale", `${session.accountId}: ${questIdOf(item)} is a single-match challenge that kept progress short of completing, cleared`);
  }
}

// Chapter 2's hidden map discovery quests (profiles/mapdiscovery.js).
function settleMapDiscoveryQuests(session) {
  for (const { questId, carried } of settleMapDiscovery(session, grantAthenaQuest)) {
    log("Battle Royale", `${session.accountId}: ${questId} granted (map discovery), ${carried} places carried over from the discovery challenges`);
  }
}

export function athenaQuestLogin(session) {
  refreshAthenaDailies(session);
  settleBattlePassDaily(session);
  settleSeasonGrants(session);
  settleMidSeasonUpdates(session);
  settleCompletedSchedules(session, seasonFunctions);
  settleEventSchedules(session);
  settleRewardGraphs(session, winterfestFlagsNow());
  settleRewardGraphColours(session);
  settleStyleSchedules(session, seasonFunctions);
  settleChallengeSchedules(session, seasonFunctions);
  settleMapDiscoveryQuests(session);
  settleDayQuests(session);
  settleFinishedChallenges(session);
  settleSingleMatchChallenges(session);
  settleBrokenChallenges(session);
  settleLevelObjectives(session);
  settleHiddenTokens(session);
  settleRarityTokens(session);
  settleSeasonGrantTokens(session);
  settleHeldObjectives(session);
  settleAthenaEventQuests(session);
  settleDiscoverableQuests(session);
  settleChaseRewards(session);
  settleHiddenBanners(session);
  settleQuestSchedules(session);
  settleUnpaidBattleStars(session);
  // 2.4.0's Battle Stars and 3.5.1's Back Bling (events/makegood2018.js), into the season the profile plays.
  if (athenaSeason() && profileSeason(session.profile("athena").profile) === athenaSeason().seasonNumber) {
    grantMakeGoodCosmetics(session, { addStars: (stars) => addBookXp(session, stars, seasonFunctions), grantCosmetic });
  }
  giveBirthdayEmote(session, grantCosmetic);
  settleSeasonPromise(session, seasonFunctions);
  settleFreeBattlePassToken(session, seasonFunctions);
  settleDailyPunchCard(session);
  settleCreativePlaytime(session);
  settleSuperchargedXp(session);
}
