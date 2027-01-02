import { activateConsumable } from "./ActivateConsumable.js";
import { convertLegacyAlterations, respecAlteration, upgradeAlteration } from "./Alterations.js";
import { applyVote } from "./ApplyVote.js";
import { assignWorkerToSquad } from "./AssignWorkerToSquad.js";
import { assignWorkerToSquadBatch } from "./AssignWorkerToSquadBatch.js";
import { bulkEquipBattleRoyaleCustomization } from "./BulkEquipBattleRoyaleCustomization.js";
import { challengeBundleLevelUp } from "./ChallengeBundleLevelUp.js";
import { claimCollectedResources } from "./ClaimCollectedResources.js";
import { claimDifficultyIncreaseRewards } from "./ClaimDifficultyIncreaseRewards.js";
import { claimImportFriendsReward } from "./ClaimImportFriendsReward.js";
import { claimLoginReward } from "./ClaimLoginReward.js";
import { claimMfaEnabled } from "./ClaimMfaEnabled.js";
import { cancelOrResumeSubscription, claimSubscriptionRewards } from "./Subscriptions.js";
import { claimMissionAlertRewards } from "./ClaimMissionAlertRewards.js";
import { claimQuestReward } from "./ClaimQuestReward.js";
import { craftWorldItem } from "./CraftWorldItem.js";
import { createOrUpgradeOutpostItem } from "./CreateOrUpgradeOutpostItem.js";
import { destroyWorldItems } from "./DestroyWorldItems.js";
import { disassembleWorldItems } from "./DisassembleWorldItems.js";
import { equipBattleRoyaleCustomization } from "./EquipBattleRoyaleCustomization.js";
import { clientQuestLoginFromClient } from "./ClientQuestLogin.js";
import { claimCollectionBookPageRewards, claimCollectionBookRewards, convertSlottedItem, researchItemFromCollectionBook, slotItemInCollectionBook, unslotItemFromCollectionBook, upgradeSlottedItem } from "./CollectionBook.js";
import { fortRerollDailyQuest } from "./FortRerollDailyQuest.js";
import { getMcpTimeForLogin } from "./GetMcpTimeForLogin.js";
import { giftCatalogEntry } from "./GiftCatalogEntry.js";
import { assignGadgetToLoadoutCommand, assignHeroToLoadoutCommand, assignTeamPerkToLoadoutCommand, clearHeroLoadoutCommand, setActiveHeroLoadoutCommand, setLoadoutNameCommand } from "./HeroLoadouts.js";
import { incrementNamedCounterStat } from "./IncrementNamedCounterStat.js";
import { issueFriendCode } from "./IssueFriendCode.js";
import { setHeroModeLoadout, setModeLoadout } from "./Loadouts.js";
import { markCollectedItemsSeen } from "./MarkCollectedItemsSeen.js";
import { markItemSeen } from "./MarkItemSeen.js";
import { markNewQuestNotificationSent } from "./MarkNewQuestNotificationSent.js";
import { modifyQuickbar } from "./ModifyQuickbar.js";
import { openCardPack } from "./OpenCardPack.js";
import { openCardPackBatch } from "./OpenCardPackBatch.js";
import { purchaseCatalogEntry } from "./PurchaseCatalogEntry.js";
import { purchaseHomebaseNode } from "./PurchaseHomebaseNode.js";
import { purchaseOrUpgradeHomebaseNode } from "./PurchaseOrUpgradeHomebaseNode.js";
import { purchaseResearchStatUpgrade } from "./PurchaseResearchStatUpgrade.js";
import { queryProfile } from "./QueryProfile.js";
import { refundMtxPurchase } from "./RefundMtxPurchase.js";
import { abandonExpeditionCommand, collectExpeditionCommand, refreshExpeditions, startExpeditionCommand } from "./RefreshExpeditions.js";
import { requestEventFlags } from "./RequestEventFlags.js";
import { respecResearch } from "./RespecResearch.js";
import { respecUpgrades } from "./RespecUpgrades.js";
import { setAffiliateName } from "./SetAffiliateName.js";
import { setBansViewed } from "./SetBansViewed.js";
import { removeGiftBox } from "./RemoveGiftBox.js";
import { setBattleRoyaleBanner } from "./SetBattleRoyaleBanner.js";
import { copyCosmeticLoadout, deleteCosmeticLoadout, setActiveLoadoutIndex, setCosmeticLockerBanner, setCosmeticLockerName, setCosmeticLockerSlot, setCosmeticLockerSlots,
  setRandomCosmeticLoadout, setRandomCosmeticLoadoutFlag } from "./CosmeticLocker.js";
import { setCompetitiveRegion } from "./SetCompetitiveRegion.js";
import { setContextTutorialInformation } from "./SetContextTutorialInformation.js";
import { setDefaultHeroSquad } from "./SetDefaultHeroSquad.js";
import { setGameplayStats } from "./SetGameplayStats.js";
import { setHeroCosmeticVariants } from "./SetHeroCosmeticVariants.js";
import { setHomebaseBanner } from "./SetHomebaseBanner.js";
import { setHomebaseMeta } from "./SetHomebaseMeta.js";
import { setForcedIntroPlayed } from "./SetForcedIntroPlayed.js";
import { setIntroGamePlayed } from "./SetIntroGamePlayed.js";
import { setHomebaseName } from "./SetHomebaseName.js";
import { setHardcoreModifier } from "./SetHardcoreModifier.js";
import { setItemFavoriteStatus, setItemFavoriteStatusBatch } from "./SetItemFavoriteStatus.js";
import { setMtxPlatform } from "./SetMtxPlatform.js";
import { setPartyAssistQuest } from "./SetPartyAssistQuest.js";
import { setPinnedQuests } from "./SetPinnedQuests.js";
import { setReceiveGiftsEnabled } from "./SetReceiveGiftsEnabled.js";
import { setRewardGraphConfig } from "./SetRewardGraphConfig.js";
import { toggleQuestActiveState } from "./ToggleQuestActiveState.js";
import { skipTutorial } from "./SkipTutorial.js";
import { storageTransfer } from "./StorageTransfer.js";
import { transmogItem } from "./TransmogItem.js";
import { unassignAllSquads } from "./UnassignAllSquads.js";
import { unlockRewardNode } from "./UnlockRewardNode.js";
import { requestRestedStateIncrease } from "./RequestRestedStateIncrease.js";
import { updateQuestClientObjectives } from "./UpdateQuestClientObjectives.js";
import { verifyRealMoneyPurchase } from "./VerifyRealMoneyPurchase.js";
import { convertItemCommand, promoteItemCommand, recycleItemBatchCommand, recycleItemCommand, upgradeItemBulkCommand, upgradeItemCommand, upgradeItemRarityCommand } from "./Upgrades.js";
import { populatePrerolledOffers } from "../../../store/preroll.js";

// Client commands the builds register (their SDKs list the UFunction) that Core doesn't answer, because no player can
// send them and what Epic's service did with them isn't in the client. A command's generated wrapper reads a static FName
// made from its name (FindFunctionChecked + ProcessEvent); where nothing but the FName's initialiser references it, the
// linker dropped the wrapper and no code in that exe can send the command. Read in the exes of 27 builds from 1.1 to
// 6.02 (CL-4461277: the FNames at 0x5388A88 to 0x5388BC0; 6.01's read the same):
// - UnloadWarehouse {resourceTypes}, UnslotAllWorkers {buildingIds}, UpdateBuildingLevelAndRating {buildingId,
//   lastBuildingLevel, lastBuildingRating} (in 1.1 already, for homebase buildings no shipped profile has): no wrapper in
//   any of them.
// - EquipCampaignCustomization {slotName, itemToSlot, indexWithinSlot} (in 3.0, CL-3901517, and not in 2.2; 2.3 to 2.5
//   weren't read): no wrapper in any of them.
// - EquipCharCosmetic {characterId, cosmeticId, typeId} (in 1.1 already): 1.1's one sender is the cheat manager's
//   McpEquipCharCosmetic; the wrapper stays to 4.0 and is gone from 4.2.
// - ApplyAlteration {targetItemId, alterationItemId} (in 1.1 already): sent by UFortMcpContext::ApplyAlteration (6.02
//   0x10712D0, Blueprint callable, with the ids of a UFortAlterableItem and a UFortAlterationItem) and, to 4.0, by a
//   second caller, in 1.1 the cheat manager's McpApplyAlteration. No file of 6.02's paks names the function (13 of its 14
//   paks; pakchunk1000's key is unknown), so no Blueprint there calls it, and it takes an Alteration account item, which
//   nothing gives: Core's perks are ids on their schematic (profiles/alterations.js), and 4.2's Perk Recombobulator has
//   its own commands (Alterations.js). Which slot it filled and what it used up was the service's.
// - SetCreativePlotIslandName {plotItemId, islandName} (7.00's, CL-4629139, UFortMcpProfileCreative): only its FName's
//   initialiser (0x138EC0) references the FName (0x56F88B0); no wrapper in 7.00.
// - RefundItem {targetItemId} (7.20's, CL-4727874, UFortMcpProfileCampaign; Update v7.20's Item Reset: "Eligible items
//   (e.g., heroes and schematics that have been updated) can be reset back to level 1 from the inspect screen"): sent by
//   UFortMcpContext::RefundItem (0x16E05D0, Blueprint callable, through 0x12A5FB0) only for an item whose
//   IsRefundable (vslot 0x4A0) says so: the item's MCP attribute refundable (UFortHero's Refundable, 0x1D8; the
//   heroes' and schematics' MCP templates write it, and refund_legacy_item, false: 0x110C050, 0x119F1D0). Which items
//   Epic tagged "eligible for a reset" (those whose definitions it rebalanced: v7.10's Damage Resistance to Armor perks,
//   the Six Feet Under shovel) and what each refunded was its service's; Core sets no item refundable, so the inspect
//   screen offers no reset.
// - ClearHeroLoadout (7.30's, CL-4834550, UFortMcpProfileCampaign, beside SetActiveHeroLoadout): the new Hero Loadout's
//   (Content Update v7.30: "Most Heroes will become unique once the new Hero Loadout launches"), behind UFortGlobals'
//   bEnableHeroLoadoutSystem, which 7.30's DefaultGame.ini doesn't set (false) and Core's hotfix doesn't either, so 7.30
//   keeps the old squads screen (🟡 read from the switch, not from the commands' callers). 8.00 launches the Hero Loadout:
//   it and the other loadout commands are answered there (HeroLoadouts.js) and still refused on 7.30 and 7.40.
// - CreateNewIsland {templateId}, DeleteIsland {plotItemId}, RestoreDeletedIsland {plotItemId} and UpdatePlotPublishInfo
//   {plotItemId, linkCode, linkVersion} (7.40's, CL-5046157, UFortMcpProfileCreative, dedicated server commands): only
//   their FNames' initialisers (0x148B40 to 0x148C00) reference the FNames (0x5A39E40 to 0x5A39E70); no wrapper in 7.40,
//   so no code there sends them. Their sibling SetCreativePlotMetadata (in SetCreativePlotIslandName's place) has no
//   wrapper either, but Core's gameserver sends it from its restored UpdateCreativePlotData (server.js).
//   10.10 (CL-7955722) has the wrappers and its server sends the first three (MakeNewCreativePlot_Implementation 0x12A0D90
//   and the others are intact), so they are answered as server commands there (server.js, profiles/creative.js);
//   Core's gameserver sends UpdatePlotPublishInfo after its publish.
//   10.20 (CL-8456527) adds DuplicateIsland {islandId, locale, newTitle} and CreateNewIslandFromLinkCode {linkCode, locale,
//   title} (wrappers 0x1ECEB20 and 0x1ECE120; DuplicateCreativePlot_Implementation 0x12A1010 sends the first, then
//   OnDuplicateCreativePlotComplete 0x12AE910 only reports the result, so the copy of the island's save is the backend's),
//   and CreateNewIsland's locale and title: server commands there too. Its UFortMcpProfileAthena::SetCosmeticLockerSlot
//   (wrapper 0x1EC1C70) is sent only for a profile whose cosmetic_locker_item_id stat names a CosmeticLocker item
//   (0x1273D30); the athena profile has none, so the locker sends EquipBattleRoyaleCustomization (0x1EC1380) as before.
//   10.30 (CL-8569414) adds UFortMcpProfileAthena::SetCosmeticLockerBanner (wrapper 0x1EEECC0), which the banner screen
//   (0x129C860) sends only when the same CosmeticLocker item getter (0x1286640) finds one; the athena profile has none, so
//   10.30's banner screen sends SetBattleRoyaleBanner (0x1EEEAF0) as before.
//   10.31 (CL-8723043) has 10.30's UFortMcpProfile* functions (its SDK's 130, the same names), so no new command.
//   10.40 (CL-9380822) has them too (its SDK's 130, the same names): no new command.
//   11.20 (CL-10297577) adds SetHeroCosmeticVariants, answered (SetHeroCosmeticVariants.js). Save the World's wraps need no command of
//   their own: its heroes' cosmetics are Battle Royale's loadout while bEnableCosmeticLockerInSTW holds, which its constructor sets
//   (0x1F1F6F0), so the locker equips them with EquipBattleRoyaleCustomization, and CampaignSlotMetadata maps the wrap slots.
//   12.00 (CL-11556442) adds SetRewardGraphConfig, answered (SetRewardGraphConfig.js: Maya's picks, Core-Backend #503), and
//   ToggleQuestActiveState, answered (ToggleQuestActiveState.js: Brutus's Final GHOST or SHADOW Mission picked).
//   12.00 drops EquipBattleRoyaleCustomization and SetBattleRoyaleBanner: its locker sends SetCosmeticLockerSlot(s),
//   SetCosmeticLockerBanner, SetCosmeticLockerName and SetActiveLoadoutIndex on the CosmeticLocker item the athena stat
//   loadouts names, answered (CosmeticLocker.js, CoreV2 #1002).
//   12.10 (CL-11883027) moves those five to UFortMcpProfileSubgame, so campaign sends them too (profiles/cosmeticlocker.js) and
//   adds no other command. ApplyVote {offerId} (UFortMcpProfileAthena, sent by a vote request, 0x...121C0150) is answered
//   (ApplyVote.js, the item shop's Community Choice). Its client commands that no Core player can send (12.10's exe, imagebase 0xffff80090d810000):
//   - ExchangeGiftToken (UFortMcpProfileAthena): sent from a confirm modal (0x...12575EF0) on AthenaProfile for a gift token
//     athena holds; Core gives none.
//   - CompletePlayerSurvey {surveyId} (UFortMcpProfileCommonCore): sent by the CMS tracker ("CMSTracker: Marking survey
//     completed", 0x...12558720) for a survey from the CMS content; Core's content has no surveys.
//   - DeleteBattleLabIsland (UFortMcpProfileCreative): the Battle Lab server browser's reset ("Resetting Battle Lab island",
//     0x...120D5D40) of the creative profile's Battle Lab file, which only CreateNewBattleLabFile (dedicated server) makes;
//     Core's backend makes none (events/ltms.js).
//   12.21 (CL-12353830; Core has no 12.20) adds Update v12.20's saved locker loadouts, UFortMcpProfileSubgame's
//   CopyCosmeticLoadout, DeleteCosmeticLoadout and SetRandomCosmeticLoadout (CosmeticLocker.js, profiles/cosmeticlocker.js), and
//   UFortMcpProfileCampaign::UpgradeItemBulk (Upgrades.js), all answered. Its other new ones aren't a client's:
//   OverrideMissionRewardLootLevel and OverrideMissionRewardLootTierGroup (FDedicatedServerUrlContext, Save the World's
//   servers) and McpProfileSys' DeleteProfile and DeleteAllProfiles (developer commands).
//   13.00 (CL-13649278) adds the collections profile (profiles/ids.js) and its UFortMcpProfileCollections::AddToCollection
//   {properties, contextTags, variant, category} and BulkUpdateCollections {items: [FFortMcpCollectionsBulkUpdateEntry
//   {properties, contextTags, variant, category}]}: only their FNames' initialisers (0xFFFF8008C8CADD70, 0xFFFF8008C8CADD90)
//   reference the FNames (0xFFFF8008D0F378B8, 0xFFFF8008D0F378C0); no wrapper in 13.00, so no code there sends them.
//   13.20 (CL-13777676) drops SetActiveLoadoutIndex, has SetRandomCosmeticLoadoutFlag {random} in SetRandomCosmeticLoadout's place,
//   DeleteCosmeticLoadout's leaveNullSlot and SetCosmeticLockerSlot's optLockerUseCountOverride, all answered (CosmeticLocker.js,
//   profiles/cosmeticlocker.js). AddToCollection gains underlyingType and seenState there and still has no sender (only
//   0x...7CC51F00 and 0x...7CC51F20 reference the two FNames).
//   16.30 (CL-16163563) renames UFortMcpProfileAthena's ExchangeBattleStarsForBattlePassOffer, ExchangeGameCurrencyForBattlePassOffer there, and its offers take a
//   currency of their own (FAthenaBattlePassOfferPriceRow). Neither build sends it: Season 16's pass has levels, and no season data or price table of 16.30's has an offer.
//   CompletePlayerSurvey as in 12.10: 16.30's survey questions are SingleChoice, MultipleChoice and Rating (before: MultipleChoice, MultipleSelection, FreeFormText), which
//   matters once Core's content has one.
// Each is told "Unknown command" (errors.com.epicgames.fortnite.operation_not_found, HTTP 400) and logged with the
// build's unknown requests, as before.
export const clientCommands = {
  AbandonExpedition: abandonExpeditionCommand,
  ActivateConsumable: activateConsumable,
  ApplyVote: applyVote,
  AssignGadgetToLoadout: assignGadgetToLoadoutCommand,
  AssignHeroToLoadout: assignHeroToLoadoutCommand,
  AssignTeamPerkToLoadout: assignTeamPerkToLoadoutCommand,
  AssignWorkerToSquad: assignWorkerToSquad,
  AssignWorkerToSquadBatch: assignWorkerToSquadBatch,
  BulkEquipBattleRoyaleCustomization: bulkEquipBattleRoyaleCustomization,
  CancelOrResumeSubscription: cancelOrResumeSubscription,
  ChallengeBundleLevelUp: challengeBundleLevelUp,
  ClaimCollectionBookPageRewards: claimCollectionBookPageRewards,
  ClaimCollectionBookRewards: claimCollectionBookRewards,
  ClaimCollectedResources: claimCollectedResources,
  ClaimDifficultyIncreaseRewards: claimDifficultyIncreaseRewards,
  ClaimImportFriendsReward: claimImportFriendsReward,
  ClaimLoginReward: claimLoginReward,
  ClaimMfaEnabled: claimMfaEnabled,
  ClaimSubscriptionRewards: claimSubscriptionRewards,
  ClaimMissionAlertRewards: claimMissionAlertRewards,
  ClaimQuestReward: claimQuestReward,
  ClearHeroLoadout: clearHeroLoadoutCommand,
  ClientQuestLogin: clientQuestLoginFromClient,
  CollectExpedition: collectExpeditionCommand,
  ConvertItem: convertItemCommand,
  ConvertLegacyAlterations: convertLegacyAlterations,
  ConvertSlottedItem: convertSlottedItem,
  CopyCosmeticLoadout: copyCosmeticLoadout,
  CraftWorldItem: craftWorldItem,
  CreateOrUpgradeOutpostItem: createOrUpgradeOutpostItem,
  DeleteCosmeticLoadout: deleteCosmeticLoadout,
  DestroyWorldItems: destroyWorldItems,
  DisassembleWorldItems: disassembleWorldItems,
  EquipBattleRoyaleCustomization: equipBattleRoyaleCustomization,
  FortRerollDailyQuest: fortRerollDailyQuest,
  GetMcpTimeForLogin: getMcpTimeForLogin,
  GiftCatalogEntry: giftCatalogEntry,
  IncrementNamedCounterStat: incrementNamedCounterStat,
  IssueFriendCode: issueFriendCode,
  MarkCollectedItemsSeen: markCollectedItemsSeen,
  MarkItemSeen: markItemSeen,
  MarkNewQuestNotificationSent: markNewQuestNotificationSent,
  ModifyQuickbar: modifyQuickbar,
  OpenCardPack: openCardPack,
  OpenCardPackBatch: openCardPackBatch,
  // 7.00's (CL-4629139) UFortMcpProfileCampaign::PopulatePrerolledOffers (no parameters): the X-RAY page asks for its
  // offers' rolls (store/preroll.js). Builds without X-Ray offers get the profile as it is.
  PopulatePrerolledOffers: ({ session }) => populatePrerolledOffers(session.profile("profile0")),
  PromoteItem: promoteItemCommand,
  PurchaseCatalogEntry: purchaseCatalogEntry,
  PurchaseHomebaseNode: purchaseHomebaseNode,
  PurchaseOrUpgradeHomebaseNode: purchaseOrUpgradeHomebaseNode,
  PurchaseResearchStatUpgrade: purchaseResearchStatUpgrade,
  QueryProfile: queryProfile,
  RecycleItem: recycleItemCommand,
  RecycleItemBatch: recycleItemBatchCommand,
  RefreshExpeditions: refreshExpeditions,
  RefundMtxPurchase: refundMtxPurchase,
  ResearchItemFromCollectionBook: researchItemFromCollectionBook,
  RespecAlteration: respecAlteration,
  RespecResearch: respecResearch,
  RespecUpgrades: respecUpgrades,
  RemoveGiftBox: removeGiftBox,
  RequestEventFlags: requestEventFlags,
  RequestRestedStateIncrease: requestRestedStateIncrease,
  SetActiveHeroLoadout: setActiveHeroLoadoutCommand,
  SetActiveLoadoutIndex: setActiveLoadoutIndex,
  SetAffiliateName: setAffiliateName,
  SetBansViewed: setBansViewed,
  SetMatchmakingBansViewed: setBansViewed,
  SetBattleRoyaleBanner: setBattleRoyaleBanner,
  SetCompetitiveRegion: setCompetitiveRegion,
  SetCosmeticLockerBanner: setCosmeticLockerBanner,
  SetCosmeticLockerName: setCosmeticLockerName,
  SetCosmeticLockerSlot: setCosmeticLockerSlot,
  SetCosmeticLockerSlots: setCosmeticLockerSlots,
  SetContextTutorialInformation: setContextTutorialInformation,
  SetDefaultHeroSquad: setDefaultHeroSquad,
  SetGameplayStats: setGameplayStats,
  SetHardcoreModifier: setHardcoreModifier,
  SetHeroModeLoadout: setHeroModeLoadout,
  SetHeroCosmeticVariants: setHeroCosmeticVariants,
  SetHomebaseBanner: setHomebaseBanner,
  SetHomebaseMeta: setHomebaseMeta,
  SetHomebaseName: setHomebaseName,
  SetForcedIntroPlayed: setForcedIntroPlayed,
  SetIntroGamePlayed: setIntroGamePlayed,
  SetItemFavoriteStatus: setItemFavoriteStatus,
  SetItemFavoriteStatusBatch: setItemFavoriteStatusBatch,
  SetLoadoutName: setLoadoutNameCommand,
  SetModeLoadout: setModeLoadout,
  SetMtxPlatform: setMtxPlatform,
  SetPartyAssistQuest: setPartyAssistQuest,
  SetPinnedQuests: setPinnedQuests,
  SetRandomCosmeticLoadout: setRandomCosmeticLoadout,
  SetRandomCosmeticLoadoutFlag: setRandomCosmeticLoadoutFlag,
  SetReceiveGiftsEnabled: setReceiveGiftsEnabled,
  SetRewardGraphConfig: setRewardGraphConfig,
  SkipTutorial: skipTutorial,
  // Twitch broadcaster links aren't kept.
  TwitchUpdateBroadcasterRegistration: () => {},
  SlotItemInCollectionBook: slotItemInCollectionBook,
  StartExpedition: startExpeditionCommand,
  StorageTransfer: storageTransfer,
  ToggleQuestActiveState: toggleQuestActiveState,
  TransmogItem: transmogItem,
  UnassignAllSquads: unassignAllSquads,
  UnslotItemFromCollectionBook: unslotItemFromCollectionBook,
  UnlockRewardNode: unlockRewardNode,
  UpdateQuestClientObjectives: updateQuestClientObjectives,
  UpgradeAlteration: upgradeAlteration,
  UpgradeItem: upgradeItemCommand,
  UpgradeItemBulk: upgradeItemBulkCommand,
  UpgradeItemRarity: upgradeItemRarityCommand,
  UpgradeSlottedItem: upgradeSlottedItem,
  VerifyRealMoneyPurchase: verifyRealMoneyPurchase
};

export const adminCommands = {
  DevSkipTutorial: skipTutorial
};
